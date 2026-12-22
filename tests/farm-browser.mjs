// Sato's Harvest in a real browser (Playwright): what the rules tests cannot see, because it lives in the page.
// It serves the repository itself on a local port and needs Chromium, so it is not one of the five suites that
// tools/farm-test.sh runs before the site is built.   node tests/farm-browser.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as sim from '../js/farm/sim.js';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8794, BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0, checks = 0;
const check = (cond, what) => { checks++; if (!cond) failures++; console.log(`${cond ? 'pass' : 'FAIL'} ${what}`); };

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { await fetch(`${BASE}/farm.html`); break; } catch { await sleep(150); } }
const browser = await chromium.launch();
process.on('exit', () => { try { server.kill(); } catch { /* already gone */ } });
const SAVE = 'earthlight-farm-save-v1';

// A page on the title screen, in its own browser profile (so its own saves). `store` is put in localStorage first.
async function title(store = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript((kv) => { try { if (location.protocol.startsWith('http') && !sessionStorage.getItem('seeded')) { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } } catch { /* a page with no storage (about:blank) */ } }, store);
  await page.goto(`${BASE}/farm.html`);
  await page.waitForFunction(() => window.__farm && window.__farm.ui && !/Loading/.test(document.getElementById('loadInfo').textContent), null, { timeout: 90000 });
  return { ctx, page, errors };
}
const state = (page) => page.evaluate(() => { const f = window.__farm, w = document.getElementById('win'), box = w.querySelector('.fm-winbox').getBoundingClientRect();
  const top = w.hidden ? null : document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return { mode: f.mode, started: !!f.S, winOpen: !w.hidden, winOnTop: !!top && !!top.closest('#win'), titleShown: !document.getElementById('title').hidden, talking: f.ui.talking(), body: document.getElementById('winBody').textContent.slice(0, 4000) }; });
// A click as a player makes it: false if the thing cannot be clicked (hidden, or something lies over it).
const click = (page, sel) => page.click(sel, { timeout: 2500 }).then(() => true, () => false);
// Presses E through whatever is being said until the player can walk.
async function toPlay(page) { for (let i = 0; i < 400; i++) { const s = await page.evaluate(() => ({ m: window.__farm.mode, t: window.__farm.ui.talking(), c: !document.getElementById('choice').hidden, here: !!(window.__farm.map && window.__farm.me) && !window.__farm.busy }));
  if (s.m === 'play' && !s.t && s.here) return true; if (s.c) await page.click('#choice button'); else await page.keyboard.press('e'); await sleep(120); } return false; }

// ---------------------------------------------------------------- "How to play" on the title screen (2026-12-22)
// The title screen came later in the page than the window layer, so the help opened underneath it: the button seemed to do
// nothing. The window stayed open there, and covered the opening story of a farm started next.
{
  const { ctx, page, errors } = await title();
  await page.click('#bHelp'); await sleep(400);
  let s = await state(page);
  check(s.winOpen && s.winOnTop, `"How to play" opens a window the player can see (open ${s.winOpen}, on top ${s.winOnTop})`);
  check(/How to play/.test(s.body) && /Moving|Walk|WASD|arrow/i.test(s.body), 'and it holds the help pages');
  check(s.mode === 'title' && !s.started && s.titleShown, `the title screen is still the title screen behind it (mode ${s.mode}, a game started ${s.started})`);
  await page.keyboard.press('Escape'); await sleep(200); s = await state(page);
  check(!s.winOpen && s.titleShown && s.mode === 'title', 'Esc closes it');
  await page.click('#bHelp'); await sleep(200); const clicked = await click(page, '#winX'); await sleep(200); s = await state(page);
  check(clicked && !s.winOpen && s.titleShown, `and so does its close button (could be clicked ${clicked})`);
  if (s.winOpen) { await page.evaluate(() => window.__farm.ui.closeWin()); await sleep(100); }
  // Help left open, a farm started with the keyboard: the opening is not played under the help window.
  await page.click('#bHelp'); await sleep(200);
  await page.evaluate(() => { document.getElementById('bNew').click(); document.getElementById('bHeroSato').click(); });
  await page.waitForFunction(() => window.__farm.ui.talking(), null, { timeout: 60000 }); s = await state(page);
  check(!s.winOpen && !s.titleShown, `a farm started with the help still open: the opening is not hidden under it (window open ${s.winOpen})`);
  check(errors.length === 0, `no errors on the title screen (${errors.join(' | ')})`);
  await ctx.close();
}

// ---------------------------------------------------------------- the farm is saved when the page goes away (2026-12-22)
// The game was saved only each morning: a tab closed at four in the afternoon lost the day. Now the farm is saved when the
// page is hidden or closed, but only in free play on Eden (never on the title, in a conversation, or on a trip to the Old
// World, where a save outside a camp would drop the trip). A copy is kept from each morning ("Start today again" goes
// back to it, and a save that cannot be read falls back to it), and a stored farm is never replaced without asking.
const farm = (fn) => { const s = sim.newGame({ seed: 21 }); Object.assign(s.cal, { day: 5, minute: 600 }); Object.assign(s.player, { money: 1000, map: 'farm', x: 7.5, y: 8.4, dir: 1 }); sim.setFlag(s, 'sawMorning'); if (fn) fn(s); return sim.saveState(s); };
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 250) { const v = await fn(); if (v) return v; await sleep(250); } return fn(); };
const stored = (page, key = SAVE) => page.evaluate((k) => { const t = localStorage.getItem(k); if (t === null) return null; try { const s = JSON.parse(t); return { money: s.player.money, day: s.cal.day, minute: s.cal.minute, map: s.player.map, x: s.player.x, text: t.length }; } catch { return { broken: t }; } }, key);
const hide = (page) => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; });
const leave = (page) => page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const answer = (page, answers) => { const seen = []; page.on('dialog', async (d) => { seen.push(d.message()); if (answers.length ? answers.shift() : false) await d.accept(); else await d.dismiss(); }); return seen; };
const cont = async (page) => { await page.click('#bContinue'); return toPlay(page); };

{ // closing the page, or going to another tab, keeps the day
  const { ctx, page, errors } = await title({ [SAVE]: farm() });
  check(await cont(page), 'a stored farm continues');
  await page.evaluate(() => { window.__farm.S.player.money = 4321; }); await hide(page);
  let s = await stored(page); check(s && s.money === 4321, `going to another tab saves the farm as it stands (stored money ${s && s.money})`);
  await page.evaluate(() => { window.__farm.S.player.money = 5432; });
  await page.goto('about:blank'); await page.goto(`${BASE}/farm.html`); await page.waitForFunction(() => window.__farm && !/Loading/.test(document.getElementById('loadInfo').textContent), null, { timeout: 90000 });
  s = await stored(page); check(s && s.money === 5432, `leaving the page saves it too (stored money ${s && s.money})`);
  check(/5,432 cr/.test(await page.textContent('#contInfo')), 'and the title screen offers that farm');
  // In a conversation nothing is saved: a scene half played must not be what the farm comes back to.
  await cont(page); await page.evaluate(() => { window.__farm.S.player.money = 6543; window.__farm.ui.say([{ who: 'narrator', text: 'A test line.' }]); }); await sleep(300); await hide(page); await leave(page);
  s = await stored(page); check(s && s.money === 5432, `in a conversation the farm is not saved (stored money ${s && s.money})`);
  await toPlay(page); await hide(page); s = await stored(page); check(s && s.money === 6543, 'once it is over, it is');
  // On a trip to the Old World nothing is saved either: only a camp keeps a trip.
  await page.evaluate(() => { const f = window.__farm; f.S.player.money = 7654; f.sim.enterCity(f.S); f.go({ map: 'ruins' }); });
  await page.waitForFunction(() => window.__farm.map && window.__farm.map.id === 'ruins' && window.__farm.mode === 'play', null, { timeout: 120000 }); await sleep(500); await toPlay(page);
  await hide(page); await leave(page); s = await stored(page);
  check(s && s.money === 6543 && s.map !== 'ruins', `on a trip to the Old World the farm is not saved (stored money ${s && s.money}, map ${s && s.map})`);
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
}
{ // nothing is saved before there is a farm
  const { ctx, page, errors } = await title();
  await hide(page); await leave(page); check((await stored(page)) === null, 'on the title screen nothing is saved');
  await page.click('#bHelp'); await sleep(200); await hide(page); await leave(page); check((await stored(page)) === null, 'nor with How to play open');
  await page.keyboard.press('Escape'); await page.click('#bNew'); await page.click('#bHeroSato'); await page.waitForFunction(() => window.__farm.ui.talking(), null, { timeout: 60000 });
  await hide(page); await leave(page); check((await stored(page)) === null, 'nor during the opening story');
  check(await toPlay(page), 'the opening ends on the farm');
  const s = await until(() => stored(page)); check(s && s.day === 1, 'and then the new farm is saved, as before');
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
}
{ // the copy from the morning, and "Start today again"
  const { ctx, page, errors } = await title({ [SAVE]: farm() }); const asked = answer(page, [false, true]);
  await cont(page);
  check((await stored(page, SAVE + '-morning')) === null, 'before the first night there is no morning copy');
  await page.evaluate(() => { window.__farm.night(false); }); await sleep(1500);
  for (let i = 0; i < 200 && !(await page.evaluate(() => window.__farm.mode === 'play' && !window.__farm.ui.talking() && !window.__farm.ui.windowOpen())); i++) { await page.keyboard.press('e'); await sleep(250); if (await page.evaluate(() => window.__farm.ui.windowOpen())) await page.keyboard.press('Escape'); }
  const morning = await stored(page, SAVE + '-morning'), main = await stored(page);
  check(morning && main && morning.day === 6 && main.day === 6 && morning.money === main.money, `after the night there is one, the same as the morning's save (day ${morning && morning.day})`);
  await page.evaluate(() => { window.__farm.S.player.money = 99999; }); await hide(page);
  check((await stored(page)).money === 99999 && !!morning && (await stored(page, SAVE + '-morning')).money === morning.money, 'a save during the day leaves the morning copy alone');
  const again = async () => { await page.keyboard.press('Escape'); await sleep(300); await page.click('[data-tab="game"]'); await sleep(200); return click(page, '[data-act="again"]'); };
  check(await again(), 'the journal has a "Start today again" button'); await sleep(400);
  check(asked.length === 1 && /this morning/i.test(asked[0]) && (await page.evaluate(() => window.__farm.S.player.money)) === 99999 && (await stored(page)).money === 99999, `it asks first; "No" changes nothing (${asked[0]})`);
  await page.keyboard.press('Escape'); await sleep(200);
  if (await again()) await page.waitForFunction(() => window.__farm && !window.__farm.S && !/Loading/.test(document.getElementById('loadInfo').textContent), null, { timeout: 90000 }).catch(() => {});
  const back = await stored(page); check(back && morning && back.money === morning.money && back.day === 6 && back.minute === morning.minute, `"Yes" goes back to the morning (money ${back && back.money}, minute ${back && back.minute})`);
  check(!(await page.isHidden('#title')) && await cont(page) && (await page.evaluate(() => window.__farm.S.player.money)) === (morning && morning.money), 'and the farm continues from there');
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
}
{ // a save that cannot be read
  const { ctx, page, errors } = await title({ [SAVE]: '{"v":1,"cal":', [SAVE + '-morning']: farm((s) => { s.player.money = 2222; }) });
  check(!(await page.isHidden('#bContinue')) && /morning/i.test(await page.textContent('#contInfo')), `a farm that cannot be read: the title offers the copy from the morning, and says so (${await page.textContent('#contInfo')})`);
  check(await cont(page) && (await page.evaluate(() => window.__farm.S.player.money)) === 2222, 'and it continues from that copy');
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
}
{ // a stored farm is never replaced without asking
  const { ctx, page, errors } = await title({ [SAVE]: '{"v":1,"cal":' }); const asked = answer(page, [false, true]);
  check((await page.isHidden('#bContinue')) && /cannot be read/i.test(await page.textContent('#contInfo')), `a farm that cannot be read and has no copy: the title says so (${await page.textContent('#contInfo')})`);
  await page.click('#bNew'); await page.click('#bHeroSato'); await sleep(400);
  check(asked.length === 1 && /cannot/i.test(asked[0]) && !(await page.isHidden('#title')) && (await stored(page)).broken === '{"v":1,"cal":', `a new farm over it asks first; "No" leaves it there (${asked[0]})`);
  await page.click('#bHeroSato'); await page.waitForFunction(() => window.__farm.ui.talking(), null, { timeout: 60000 });
  check(asked.length === 2 && (await page.isHidden('#title')), '"Yes" starts the new farm');
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
}
{ // importing a save
  const file = (money) => ({ name: 'farm.json', mimeType: 'application/json', buffer: Buffer.from(farm((s) => { s.player.money = money; })) });
  const { ctx, page, errors } = await title({ [SAVE]: farm() }); const asked = answer(page, [false, true]);
  await page.setInputFiles('#fImport', file(3333)); await sleep(600);
  check(asked.length === 1 && /replace|take the place/i.test(asked[0]) && !(await page.isHidden('#title')) && (await page.evaluate(() => !window.__farm.S)) && (await stored(page)).money === 1000, `importing a save over a stored farm asks first; "No" leaves the farm alone (${asked[0]})`);
  await page.setInputFiles('#fImport', file(3334)); check(await toPlay(page), 'the same file can be chosen again'); await sleep(300);
  check(asked.length === 2 && (await page.evaluate(() => window.__farm.S.player.money)) === 3334, '"Yes" opens the imported farm');
  check(errors.length === 0, `no errors (${errors.join(' | ')})`);
  await ctx.close();
  const fresh = await title(); const asked2 = answer(fresh.page, []);
  await fresh.page.setInputFiles('#fImport', file(3335)); check(await toPlay(fresh.page) && asked2.length === 0 && (await fresh.page.evaluate(() => window.__farm.S.player.money)) === 3335, 'with nothing stored, a save is imported without a question');
  await fresh.page.setInputFiles('#fImport', { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') }).catch(() => {});
  await fresh.ctx.close();
  const bad = await title({ [SAVE]: farm() }); const asked3 = answer(bad.page, []);
  await bad.page.setInputFiles('#fImport', { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') }); await sleep(500);
  check(asked3.length === 0 && /not a Sato/.test(await bad.page.textContent('#loadInfo')) && (await stored(bad.page)).money === 1000, 'a file that is not a save is refused, and nothing is asked or replaced');
  await bad.ctx.close();
}

await browser.close(); server.kill();
console.log(failures ? `farm-browser: ${failures} of ${checks} checks FAILED` : `farm-browser: all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
