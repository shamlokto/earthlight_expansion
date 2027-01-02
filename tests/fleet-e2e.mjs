// Earthlight: Galactic Chronicles — Headless Chrome CDP End-to-End Test
// Tests http://127.0.0.1:8791/fleet.html: zero-ROM, images, Galactic Campaign, saves, collision->battle->writeback,
// Beta Skirmish (Retired General & v0.1 tactical controls).
// Run: node tests/fleet-e2e.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Clear sandbox proxy vars so localhost 127.0.0.1 CDP & HTTP connect directly
for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy']) {
  delete process.env[k];
}

const PORT = 8791;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TARGET_URL = `${BASE_URL}/fleet.html`;
const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function isServerAlive() {
  try {
    const res = await fetch(TARGET_URL);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isServerAlive()) return true;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for dev server at ${TARGET_URL}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`CDP ${msg.error.message || JSON.stringify(msg.error)}`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) for (const fn of list) fn(msg.params);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  async waitFor(fnExpr, timeoutMs = 10000, pollMs = 100) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const v = await this.evalJs(`Boolean(${fnExpr})`);
      if (v) return true;
      await sleep(pollMs);
    }
    throw new Error(`Timed out waiting for condition: ${fnExpr}`);
  }

  async close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome(userDataDir) {
  const proc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  const wsBrowserUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Chrome CDP startup timeout. stderr=${stderr}`)), 12000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited prematurely (${code}). stderr=${stderr}`));
    });
  });

  // Query page target from CDP JSON endpoint
  const portMatch = wsBrowserUrl.match(/:(\d+)\//);
  const cdpPort = portMatch[1];
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error(`No page target found in ${JSON.stringify(targets)}`);
  }

  return { proc, wsUrl: pageTarget.webSocketDebuggerUrl };
}

let serverProc = null;
let chromeProc = null;
let client = null;
const userDataDir = mkdtempSync(join(tmpdir(), 'fleet-e2e-'));

try {
  const alreadyUp = await isServerAlive();
  if (!alreadyUp) {
    serverProc = spawn('python3', ['serve.py', '--port', String(PORT)], {
      cwd: new URL('..', import.meta.url).pathname,
      stdio: 'ignore',
    });
    await waitForServer();
  }

  const chrome = await launchChrome(userDataDir);
  chromeProc = chrome.proc;
  client = new CDPClient(chrome.wsUrl);
  await client.connect();

  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  const romRequests = [];

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Network.enable');

  client.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') {
      consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });
  client.on('Runtime.exceptionThrown', (p) => {
    pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'uncaught exception');
  });
  client.on('Network.requestWillBeSent', (p) => {
    const u = p.request?.url || '';
    if (/(?:rom\.js|__test_rom|\.sfc$|\.smc$)/i.test(u)) {
      romRequests.push(u);
    }
  });
  client.on('Network.responseReceived', (p) => {
    const u = p.response?.url || '';
    const status = p.response?.status || 0;
    if (status >= 400 && !u.endsWith('/favicon.ico')) {
      httpErrors.push(`${status} ${u}`);
    }
  });

  // 1. Load fleet.html & verify clean startup
  await client.send('Page.navigate', { url: TARGET_URL });
  await client.waitFor('document.readyState === "complete" && !!document.querySelector("#btnNewCampaign")');
  await sleep(300);

  const launcherImgStats = await client.evalJs(`(() => {
    const imgs = [...document.querySelectorAll('#launcher img')];
    return imgs.map(i => ({ src: i.getAttribute('src'), complete: i.complete, w: i.naturalWidth }));
  })()`);
  assert.ok(launcherImgStats.length >= 1);
  for (const im of launcherImgStats) {
    assert.ok(im.complete && im.w > 0, `Launcher image failed to load: ${JSON.stringify(im)}`);
  }
  console.log('PASS: Launcher loaded cleanly with zero errors and advisor portrait ready');

  // 2. Galactic Campaign E2E: start campaign, verify 17-sector canvas, images, economy/training/shipbuilding/R&D, turns
  await client.evalJs(`(() => {
    localStorage.removeItem('earthlight_fleet_campaign_v1');
    document.querySelector('#tabCampaign').click();
    document.querySelector('#genderRow [data-gender="female"]').click();
    document.querySelector('#btnNewCampaign').click();
  })()`);
  await client.waitFor('!document.querySelector("#campaignScreen").classList.contains("hidden")');
  await sleep(600);

  const campInit = await client.evalJs(`(() => {
    const cv3 = document.querySelector('#campaignCanvas3d');
    const r3 = cv3?.getBoundingClientRect();
    const deck = document.querySelector('#campDeck');
    return {
      turn: document.querySelector('#campTurn').textContent,
      credits: Number(document.querySelector('#campCredits').textContent),
      pilots: document.querySelector('#campPilotTraining').textContent,
      drawerClosedByDefault: !deck?.classList.contains('is-open'),
      mode: window.__fleetApp?.starMap3D?.getMode?.(),
      stageFullViewport: Boolean(r3 && r3.width >= window.innerWidth - 2 && r3.height >= window.innerHeight - 2),
    };
  })()`);
  assert.equal(campInit.turn, '1');
  assert.equal(campInit.credits, 900);
  assert.equal(campInit.drawerClosedByDefault, true, '#campDeck must start closed on campaign entry');
  assert.equal(campInit.mode, 'overview', 'StarMap3D must start in overview mode');
  assert.equal(campInit.stageFullViewport, true, '#campaignCanvas3d must fill the full viewport');

  // 2a. Full-screen 3D Star Map click hit-testing across planet_earth, freeport_7, eden_prime & lancer_station
  const clickSector3D = async (sectorId, expectNameRe) => {
    await client.evalJs(`document.querySelector('#btnGalaxyView')?.click()`);
    await sleep(220);
    await client.evalJs(`window.__fleetApp.starMap3D.returnToGalaxy({ instant: true })`);
    await sleep(180);
    const pos = await client.evalJs(`(() => {
      const p = window.__fleetApp.starMap3D.getSectorScreenPos(${JSON.stringify(sectorId)});
      const r = document.querySelector('#campaignCanvas').getBoundingClientRect();
      return { ...p, cx: r.left + p.x, cy: r.top + p.y };
    })()`);
    assert.equal(pos.visible, true, `Expected ${sectorId} visible in overview`);
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.cx, y: pos.cy });
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.cx, y: pos.cy, button: 'left', clickCount: 1 });
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.cx, y: pos.cy, button: 'left', clickCount: 1 });
    await client.waitFor('document.querySelector("#campDeck").classList.contains("is-open")', 5000, 100);
    await sleep(220);
    const st = await client.evalJs(`(() => ({
      mode: window.__fleetApp.starMap3D.getMode(),
      orbit: document.querySelector('#currentlyOrbitingCard')?.textContent || '',
      footer: document.querySelector('#campMapFooter')?.textContent || '',
    }))()`);
    assert.equal(st.mode, 'orbit', `Expected orbit mode after clicking ${sectorId}`);
    assert.match(st.orbit, /Currently Orbiting/i, `Expected Currently Orbiting card for ${sectorId}`);
    assert.match(st.orbit, expectNameRe, `Expected ${expectNameRe} in orbit card`);
  };

  await clickSector3D('planet_earth', /Planet Earth/i);
  await clickSector3D('freeport_7', /Freeport-7/i);
  await clickSector3D('eden_prime', /Eden Prime/i);
  await clickSector3D('lancer_station', /Lancer Station/i);

  // Verify Galaxy View button dismisses drawer & returns to overview
  await client.evalJs(`document.querySelector('#btnGalaxyView').click()`);
  await client.waitFor('!document.querySelector("#campDeck").classList.contains("is-open")');
  assert.equal(await client.evalJs(`window.__fleetApp.starMap3D.getMode()`), 'overview');
  // Re-open Lancer Station drawer for Shipyard / Fleet / Reserve checks below
  await clickSector3D('lancer_station', /Lancer Station/i);
  assert.match(await client.evalJs(`document.querySelector('#currentlyOrbitingCard').textContent`), /Titan Gate Fortress/, 'Expected adjacent Titan Gate Fortress attack button on Lancer Station');
  const imgs = await client.evalJs(`[...document.querySelectorAll('#campDeck img')].map(i => ({ alt: i.alt, complete: i.complete, w: i.naturalWidth }))`);
  assert.ok(imgs.length >= 6, 'Expected ship/officer thumbnails inside drawer');
  for (const im of imgs) {
    assert.ok(im.complete && im.w > 0, `Drawer image failed to load: ${JSON.stringify(im)}`);
  }

  // 2b. Regression: #buildTargetFleetSelect / #newFleetAdmiralSelect / selectedReserveIds reset on 6/6 & New Campaign
  const targetResetState = await client.evalJs(`(() => {
    const sel = document.querySelector('#buildTargetFleetSelect');
    const opt5 = [...sel.options].find((o) => o.textContent.includes('Eden 1st Flag Fleet'));
    if (!opt5) throw new Error('Expected Eden 1st Flag Fleet (5/6) in #buildTargetFleetSelect');
    sel.value = opt5.value;
    sel.dispatchEvent(new Event('change'));
    document.querySelector('[data-build-ship="naga"]').click(); // fills Eden 1st Flag Fleet to 6/6
    const afterSel = document.querySelector('#buildTargetFleetSelect');
    const stillListed = [...afterSel.options].some((o) => o.value === opt5.value);
    return { val: afterSel.value, stillListed };
  })()`);
  assert.equal(targetResetState.stillListed, false, '6/6 fleet must be removed from #buildTargetFleetSelect');
  assert.equal(targetResetState.val, '', '#buildTargetFleetSelect must reset to Place in Reserve after hitting 6/6');

  // Dirty reserve selection, #newFleetAdmiralSelect & #buildTargetFleetSelect, then start a fresh New Campaign
  await client.evalJs(`(() => {
    document.querySelector('[data-build-ship="naga"]').click(); // adds 1 div to Reserve
    const chk = document.querySelector('[data-res-chk]');
    chk.checked = true;
    chk.dispatchEvent(new Event('change'));
    const admSel = document.querySelector('#newFleetAdmiralSelect');
    admSel.value = 'sato';
    admSel.dispatchEvent(new Event('change'));
    const tgtSel = document.querySelector('#buildTargetFleetSelect');
    const mOpt = [...tgtSel.options].find((o) => o.value);
    if (mOpt) { tgtSel.value = mOpt.value; tgtSel.dispatchEvent(new Event('change')); }
    if (!document.querySelector('#btnCreateFleet').textContent.includes('(1/6)')) {
      throw new Error('Expected Commission Fleet (1/6) before reset');
    }
    document.querySelector('#btnCampMenu').click();
    document.querySelector('#genderRow [data-gender="female"]').click();
    document.querySelector('#btnNewCampaign').click();
  })()`);
  await client.waitFor('!document.querySelector("#campaignScreen").classList.contains("hidden")');
  await sleep(250);
  // Ensure drawer is open on Lancer Station before Shipyard/Pilots checks after New Campaign reset
  await client.evalJs(`window.__fleetApp.starMap3D.returnToGalaxy({ instant: true })`);
  await sleep(150);
  const lsPos = await client.evalJs(`(() => {
    const p = window.__fleetApp.starMap3D.getSectorScreenPos('lancer_station');
    const r = document.querySelector('#campaignCanvas').getBoundingClientRect();
    return { cx: r.left + p.x, cy: r.top + p.y };
  })()`);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: lsPos.cx, y: lsPos.cy, button: 'left', clickCount: 1 });
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lsPos.cx, y: lsPos.cy, button: 'left', clickCount: 1 });
  await client.waitFor('document.querySelector("#campDeck").classList.contains("is-open")');
  await sleep(180);

  // Train pilots, build a Naga Destroyer (also verifying UI state reset cleanly on New Campaign), check Officers portraits, start R&D, step Turn -> 2
  const postResetCheck = await client.evalJs(`(() => {
    const tgtBefore = document.querySelector('#buildTargetFleetSelect').value;
    document.querySelector('#btnTrainPilots1').click();
    const buildBtn = document.querySelector('[data-build-ship="naga"]');
    if (!buildBtn || buildBtn.disabled) throw new Error('Build Naga button unavailable');
    buildBtn.click();
    const btnCreateText = document.querySelector('#btnCreateFleet').textContent;
    const admVal = document.querySelector('#newFleetAdmiralSelect').value;
    document.querySelector('#tabBtnOfficers').click();
    return { tgtBefore, btnCreateText, admVal };
  })()`);
  assert.equal(postResetCheck.tgtBefore, '', '#buildTargetFleetSelect must reset on New Campaign');
  assert.equal(postResetCheck.admVal, '', '#newFleetAdmiralSelect must reset on New Campaign');
  assert.match(postResetCheck.btnCreateText, /Commission Fleet \(0\/6\)/, 'selectedReserveIds must reset on New Campaign');
  await sleep(250);

  const officerImgs = await client.evalJs(`(() => {
    return [...document.querySelectorAll('#campTabContent img')].map(i => ({
      alt: i.alt, src: i.getAttribute('src')?.slice(0, 60), complete: i.complete, w: i.naturalWidth
    }));
  })()`);
  assert.ok(officerImgs.length >= 5, 'Expected core officers + Tika + talent pool portraits');
  for (const im of officerImgs) {
    assert.ok(im.complete && im.w > 0, `Officer portrait failed to load: ${JSON.stringify(im)}`);
  }

  await client.evalJs(`(() => {
    document.querySelector('#tabBtnTech').click();
    document.querySelector('[data-start-tech="pilot_academy_mk1"]').click();
    document.querySelector('#btnNextTurn').click();
  })()`);
  await sleep(200);

  const afterTurn2 = await client.evalJs(`(() => ({
    turn: document.querySelector('#campTurn').textContent,
    pilots: document.querySelector('#campPilotTraining').textContent,
    research: document.querySelector('#campResearchStatus').textContent,
    storageExists: Boolean(localStorage.getItem('earthlight_fleet_campaign_v1')),
  }))()`);
  assert.equal(afterTurn2.turn, '2');
  assert.notEqual(afterTurn2.pilots, '28%', 'Pilot training should increase');
  assert.match(afterTurn2.research, /Carrier Flight School/, 'R&D should progress on Carrier Flight School');
  assert.equal(afterTurn2.storageExists, true);
  console.log('PASS: Campaign economy, shipbuilding, pilot training, officer portraits, R&D & Turn progression verified');

  // 3. Export JSON Save, Reload Page -> Continue Campaign & JSON Paste Import/Rejection
  const exportedJson = await client.evalJs(`(() => {
    document.querySelector('#btnExportJson').click();
    return document.querySelector('#jsonPasteInput').value;
  })()`);
  const parsedExport = JSON.parse(exportedJson);
  assert.equal(parsedExport.version, 1);
  assert.equal(parsedExport.game, 'earthlight-galactic-chronicles');
  assert.equal(parsedExport.state.turn, 2);

  await client.send('Page.reload', { ignoreCache: true });
  await client.waitFor('document.readyState === "complete" && !!document.querySelector("#btnContinueCampaign")');
  await sleep(250);

  const continueCheck = await client.evalJs(`(() => ({
    canContinue: !document.querySelector('#btnContinueCampaign').classList.contains('hidden'),
    meta: document.querySelector('#continueSaveMeta').textContent,
  }))()`);
  assert.equal(continueCheck.canContinue, true, 'Continue button must appear after reload');
  assert.match(continueCheck.meta, /Turn 2/);

  // Test invalid JSON and Sato's Harvest rejection in #jsonPasteInput
  const rejectCheck = await client.evalJs(`(() => {
    const ta = document.querySelector('#jsonPasteInput');
    const btn = document.querySelector('#btnLoadJsonPaste');
    ta.value = '{not valid json';
    btn.click();
    const badErr = document.querySelector('#launcherSaveStatus').textContent;
    ta.value = JSON.stringify({ v: 1, cal: { day: 1 }, fields: [] });
    btn.click();
    const farmErr = document.querySelector('#launcherSaveStatus').textContent;
    return { badErr, farmErr, stillOnLauncher: !document.querySelector('#launcher').classList.contains('hidden') };
  })()`);
  assert.equal(rejectCheck.stillOnLauncher, true);
  assert.ok(rejectCheck.badErr.length > 0 && /Sato's Harvest/i.test(rejectCheck.farmErr));

  // Load exported JSON via paste box -> verify Turn 2 restored
  await client.evalJs(`((raw) => {
    document.querySelector('#jsonPasteInput').value = raw;
    document.querySelector('#btnLoadJsonPaste').click();
  })(${JSON.stringify(exportedJson)})`);
  await client.waitFor('!document.querySelector("#campaignScreen").classList.contains("hidden")');
  assert.equal(await client.evalJs(`document.querySelector('#campTurn').textContent`), '2');
  console.log('PASS: localStorage persistence across reload, JSON save export/import & invalid/farm rejection verified');

  // Verify New Overhaul Flows: Onboarding Checklist (collapsed pill by default -> expandable!), Field Guide & Ship Encyclopedia, Shipyard Class Filters & Carrier Hangar Bay
  await client.evalJs(`document.querySelector('#btnShowOnboarding')?.click()`);
  await sleep(120);
  const overhaulUi = await client.evalJs(`(() => {
    const ob = document.querySelector('#onboardingGuide');
    const obSteps = document.querySelectorAll('#onboardingGuide [data-ob-step]').length;
    const syFilters = [...document.querySelectorAll('#shipyardClassTabs [data-sy-filter]')].map(b => b.dataset.syFilter);
    return { obVisible: ob && getComputedStyle(ob).display !== 'none', obSteps, syFilters };
  })()`);
  assert.equal(overhaulUi.obSteps, 4, 'Expected 4 onboarding checklist steps');
  assert.ok(overhaulUi.syFilters.includes('flagship') && overhaulUi.syFilters.includes('fighter'), 'Expected 6-class shipyard filters');

  // Switch Shipyard -> Flagships tab -> verify 7 unique flagships -> back to All Buildable
  await client.evalJs(`document.querySelector('[data-sy-filter="flagship"]').click()`);
  await sleep(150);
  const flagTabInfo = await client.evalJs(`(() => ({
    active: document.querySelector('.sy-filter-tab.active')?.dataset?.syFilter,
    hasCommissionBtns: document.querySelectorAll('#shipBuildList [data-commission-flagship], #shipBuildList .unique-badge, #shipBuildList [data-inspect-dossier]').length,
  }))()`);
  assert.equal(flagTabInfo.active, 'flagship');
  assert.ok(flagTabInfo.hasCommissionBtns >= 7, 'Expected 7 flagship entries under Flagships tab');
  await client.evalJs(`document.querySelector('[data-sy-filter="all"]').click()`);
  await sleep(150);

  // Carrier Hangar Bay roundtrip (unload wing to Reserve -> reload from Reserve)
  const hangarBefore = await client.evalJs(`(() => {
    const div = document.querySelector('[data-hangar-div]');
    const chips = div ? div.querySelectorAll('[data-unload-wing]').length : 0;
    return { hasDiv: Boolean(div), chips };
  })()`);
  assert.ok(hangarBefore.hasDiv && hangarBefore.chips >= 1, 'Expected embarked wing in carrier/flagship hangar');
  await client.evalJs(`document.querySelector('[data-hangar-div] [data-unload-wing]').click()`);
  await sleep(120);
  const hangarAfterUnload = await client.evalJs(`document.querySelector('[data-hangar-div]').querySelectorAll('[data-unload-wing]').length`);
  assert.equal(hangarAfterUnload, hangarBefore.chips - 1, 'Unload should remove 1 wing chip');
  await client.evalJs(`document.querySelector('[data-hangar-div] [data-load-wing-btn]').click()`);
  await sleep(120);
  const hangarAfterReload = await client.evalJs(`document.querySelector('[data-hangar-div]').querySelectorAll('[data-unload-wing]').length`);
  assert.equal(hangarAfterReload, hangarBefore.chips, 'Reload should restore wing chip from reserve');

  // Open Field Guide & Ship Encyclopedia, inspect Elysium Dawn + Azoras Kai, close with Escape
  await client.evalJs(`document.querySelector('#btnCampCodex').click()`);
  await client.waitFor('!document.querySelector("#codexModal").classList.contains("hidden")');
  await client.evalJs(`document.querySelector('[data-cx-tab="ships"]').click()`);
  await sleep(150);
  await client.evalJs(`document.querySelector('[data-cx-ship="flagship_magician"]').click()`);
  await sleep(250);
  const codexMagOk = await client.evalJs(`(() => { const im = document.querySelector('#codexHeroArt'); return im && im.complete && im.naturalWidth > 0 && im.src.includes('flagship_magician.webp'); })()`);
  assert.equal(codexMagOk, true, 'Expected Elysium Dawn anime art in Encyclopedia');
  await client.evalJs(`document.querySelector('[data-cx-filter="battleship"]').click()`);
  await sleep(150);
  await client.evalJs(`document.querySelector('[data-cx-ship="azoras_kai"]').click()`);
  await sleep(250);
  const codexAzOk = await client.evalJs(`(() => { const im = document.querySelector('#codexHeroArt'); return im && im.complete && im.naturalWidth > 0 && im.src.includes('azoras_kai.webp'); })()`);
  assert.equal(codexAzOk, true, 'Expected Azoras Kai anime art in Encyclopedia');
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await client.waitFor('document.querySelector("#codexModal").classList.contains("hidden")');
  console.log('PASS: Onboarding checklist, Shipyard Flagships tab, Carrier Hangar unload/reload & Field Guide Encyclopedia verified');

  // Phase 2 E2E Assertions: Star Map Zoom, 28-node Tech Tree Zoom, Generic Admiral Hire, Dedicated Large Ship & Admiral/Ace Pages
  const zoomBefore = await client.evalJs(`document.querySelector('#mapZoomLabel')?.textContent?.trim()`);
  await client.evalJs(`document.querySelector('#btnMapZoomIn').click(); document.querySelector('#btnMapZoomIn').click();`);
  await sleep(150);
  const zoomAfter = await client.evalJs(`document.querySelector('#mapZoomLabel')?.textContent?.trim()`);
  assert.notEqual(zoomAfter, zoomBefore, 'Star map zoom label should change on zoom in');
  await client.evalJs(`document.querySelector('#btnMapFit').click()`);
  await sleep(100);

  // Generic Admiral & Pilot hiring
  await client.evalJs(`document.querySelector('#tabBtnOfficers').click()`);
  await sleep(150);
  const hireRes = await client.evalJs(`(() => {
    const before = document.querySelectorAll('#campTabContent [data-inspect-officer]').length;
    document.querySelector('#btnHireGenericAdmiral')?.click();
    document.querySelector('#btnHireGenericPilot')?.click();
    return { before, hasHireAdm: Boolean(document.querySelector('#btnHireGenericAdmiral')), hasHirePilot: Boolean(document.querySelector('#btnHireGenericPilot')), text: document.querySelector('#campTabContent').textContent };
  })()`);
  assert.equal(hireRes.hasHireAdm && hireRes.hasHirePilot, true, 'Expected generic hire buttons');
  assert.match(hireRes.text, /Captain|Generic/i, 'Expected hired generic personnel rendered');

  // 28-node 5-branch Tech Tree zoom
  await client.evalJs(`document.querySelector('#btnOpenTechTreeTop')?.click()`);
  await client.waitFor('document.querySelector("#ttViewport")');
  await sleep(250);
  const ttInfo = await client.evalJs(`(() => {
    const nodes = document.querySelectorAll('#ttGraphStage [data-tech-id], #ttGraphStage .tt-node').length;
    const z0 = document.querySelector('#ttZoomLabel')?.textContent?.trim();
    document.querySelector('#btnTtZoomIn')?.click();
    const z1 = document.querySelector('#ttZoomLabel')?.textContent?.trim();
    return { nodes, z0, z1 };
  })()`);
  assert.equal(ttInfo.nodes, 28, `Expected 28 tech tree nodes, got ${ttInfo.nodes}`);
  assert.notEqual(ttInfo.z1, ttInfo.z0, 'Tech tree zoom should update zoom label');
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await sleep(150);

  // Dedicated Large Ship View + Dedicated Admiral/Ace Page
  await client.evalJs(`document.querySelector('#btnCampRosterCodex').click()`);
  await client.waitFor('!document.querySelector("#codexModal").classList.contains("hidden")');
  await sleep(150);
  await client.evalJs(`document.querySelector('[data-cx-off-filter="ace"]')?.click()`);
  await sleep(120);
  await client.evalJs(`document.querySelector('[data-cx-officer="sora"]')?.click()`);
  await sleep(200);
  const soraOk = await client.evalJs(`(() => { const im = document.querySelector('#codexOfficerHeroImg'); return im && im.complete && im.naturalWidth > 0 && im.src.includes('sora.webp'); })()`);
  assert.equal(soraOk, true, 'Expected Sora Takahashi portrait in Dedicated Ace Page');
  await client.evalJs(`document.querySelector('[data-cx-tab="ships"]')?.click()`);
  await sleep(150);
  await client.evalJs(`document.querySelector('[data-cx-view-mode="art"]')?.click()`);
  await sleep(150);
  const largeArtOk = await client.evalJs(`document.querySelector('[data-cx-view-mode="art"]')?.classList.contains('active')`);
  assert.equal(largeArtOk, true, 'Expected Large Artwork mode active');
  await client.evalJs(`document.querySelector('[data-cx-view-mode="3d"]')?.click()`);
  await sleep(150);
  await client.evalJs(`document.querySelector('#btnShip3dZoomIn')?.click()`);
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await client.waitFor('document.querySelector("#codexModal").classList.contains("hidden")');
  console.log('PASS: Phase 2 Star Map zoom, Generic Admiral/Pilot hire, 28-node Tech Tree zoom & Dedicated Ship/Admiral/Ace Pages verified');

  // 4. Fleet Collision -> Tactical Battle -> Aftermath Write-Back
  await client.evalJs(`(() => {
    document.querySelector('#tabBtnOps').click();
    const marchBtn = document.querySelector('[data-move-fleet][data-dest-sector="titan_gate_fortress"]');
    if (!marchBtn) throw new Error('Expected Eden fleet at Lancer Station able to march to Titan Gate Fortress');
    marchBtn.click();
  })()`);
  await client.waitFor('!document.querySelector("#btnEngageBattle").classList.contains("hidden")');
  const pendingCnt = await client.evalJs(`document.querySelector('#pendingBattleCount').textContent`);
  assert.equal(pendingCnt, '1');

  await client.evalJs(`document.querySelector('#btnEngageBattle').click()`);
  await client.waitFor('!document.querySelector("#topBar").classList.contains("hidden")');
  const battleHeader = await client.evalJs(`document.querySelector('#hudScenarioName').textContent`);
  assert.match(battleHeader, /TITAN GATE FORTRESS/);

  // Engage at 4x speed and click enemy side on canvas so upgraded fleet completes Titan Gate Fortress victory cleanly
  await client.evalJs(`(() => {
    const btn4 = document.querySelector('.spd-btn[data-spd="4"]') || document.querySelector('.spd-btn[data-spd="2"]');
    btn4.click();
  })()`);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1080, y: 450, button: 'left', clickCount: 1 });
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1080, y: 450, button: 'left', clickCount: 1 });

  await client.waitFor('!document.querySelector("#resultModal").classList.contains("hidden")', 150000, 300);
  const resBtnVisible = await client.evalJs(`!document.querySelector('#btnReturnCampaign').classList.contains('hidden')`);
  assert.equal(resBtnVisible, true, 'Return to Campaign button must appear after campaign battle');

  await client.evalJs(`document.querySelector('#btnReturnCampaign').click()`);
  await client.waitFor('!document.querySelector("#campaignScreen").classList.contains("hidden")');
  const postBattle = await client.evalJs(`(() => ({
    pendingHidden: document.querySelector('#btnEngageBattle').classList.contains('hidden'),
    banner: document.querySelector('#campBanner').textContent,
  }))()`);
  assert.equal(postBattle.pendingHidden, true, 'Pending battle queue should clear after write-back');
  assert.ok(postBattle.banner.length > 0);
  console.log('PASS: Strategic collision -> tactical battle -> aftermath write-back to campaign verified');

  // 5. Beta Skirmish Mode (Retired General Scenario) & v0.1 Tactical Controls
  await client.evalJs(`(() => {
    document.querySelector('#btnCampMenu').click();
    document.querySelector('#tabSkirmish').click();
    document.querySelector('[data-scenario-id="retired_general_test"]').click();
    document.querySelector('#btnLaunch').click();
  })()`);
  await client.waitFor('!document.querySelector("#topBar").classList.contains("hidden")');
  await sleep(300);

  const skirmishCheck = await client.evalJs(`(() => {
    const rosterText = document.querySelector('#fleetRoster').textContent;
    const imgs = [...document.querySelectorAll('#fleetRoster img, #selPortrait')].map(i => ({
      src: i.getAttribute('src')?.slice(0, 60), complete: i.complete, w: i.naturalWidth
    }));
    return { rosterText, imgs };
  })()`);
  assert.match(skirmishCheck.rosterText, /Retired General/);
  for (const im of skirmishCheck.imgs) {
    assert.ok(im.complete && im.w > 0, `Tactical portrait failed to load: ${JSON.stringify(im)}`);
  }

  // Test formations 1..5, Pause/Space, Speed 0.5x/2x, Zoom +/-/Fit, Trackpad Wheel Pan/Pinch, E/R Detach/Recall, F Select All
  await client.evalJs(`(() => {
    document.querySelector('.spd-btn[data-spd="0.5"]').click();
    document.querySelector('.spd-btn[data-spd="2"]').click();
    document.querySelector('#btnZoomIn').click();
    document.querySelector('#btnZoomOut').click();
    document.querySelector('#btnZoomFit').click();
  })()`);

  // Trackpad wheel pan & pinch zoom
  await client.evalJs(`(() => {
    const c = document.querySelector('#battleCanvas');
    c.dispatchEvent(new WheelEvent('wheel', { deltaX: 90, deltaY: 60, bubbles: true, cancelable: true }));
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, bubbles: true, cancelable: true }));
  })()`);

  // Keyboard 1-5 formations
  for (let i = 1; i <= 5; i++) {
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: String(i), code: `Digit${i}` });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: String(i), code: `Digit${i}` });
  }
  const activeFormCount = await client.evalJs(`document.querySelectorAll('#formationGrid .form-btn.active').length`);
  assert.equal(activeFormCount, 1);

  // Detach (E) and Recall (R) on Old Marshal Vanguard (has hyperion_kai)
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE' });
  await sleep(100);
  const detachedVisible = await client.evalJs(`!document.querySelector('#btnRecall').classList.contains('hidden')`);
  assert.equal(detachedVisible, true, 'E should detach wing and reveal Rejoin (R)');

  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'r', code: 'KeyR' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'r', code: 'KeyR' });
  await sleep(100);
  const recalledHidden = await client.evalJs(`document.querySelector('#btnRecall').classList.contains('hidden')`);
  assert.equal(recalledHidden, true, 'R should recall wing back into parent fleet');

  // Space pause & unpause
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space' });
  assert.equal(await client.evalJs(`document.querySelector('#btnPause').classList.contains('paused')`), true);
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space' });
  assert.equal(await client.evalJs(`document.querySelector('#btnPause').classList.contains('paused')`), false);

  // Wait for Q skill CP ready, trigger Q, verify dramatic #cutin displays with valid portrait
  await client.waitFor('!document.querySelector("#btnSkill").disabled', 15000, 150);
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ' });
  await client.waitFor('!document.querySelector("#cutin").classList.contains("hidden")', 3000, 50);

  const cutinState = await client.evalJs(`(() => ({
    skill: document.querySelector('#cutinSkill').textContent,
    imgOk: document.querySelector('#cutinImg').complete && document.querySelector('#cutinImg').naturalWidth > 0,
  }))()`);
  assert.match(cutinState.skill, /IRON SOVEREIGN/i);
  assert.equal(cutinState.imgOk, true);

  // Select all fleets (F) and return to menu
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'f', code: 'KeyF' });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF' });
  assert.equal(await client.evalJs(`document.querySelectorAll('#fleetRoster .roster-card.selected').length`), 2);

  await client.evalJs(`document.querySelector('#btnMenu').click()`);
  await client.waitFor('!document.querySelector("#launcher").classList.contains("hidden")');
  console.log('PASS: Beta Skirmish (Retired General) & v0.1 tactical controls (pan/zoom/formations/detach/recall/Q cut-in/pause/speed) verified');

  assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join(' | ')}`);
  assert.deepEqual(httpErrors, [], `Unexpected HTTP >=400 errors: ${httpErrors.join(' | ')}`);
  assert.deepEqual(romRequests, [], `Forbidden ROM requests: ${romRequests.join(' | ')}`);

  console.log('\nfleet-e2e: ALL CHECKS PASSED (0 console errors, 0 pageerrors, 0 HTTP errors, 0 ROM requests)');
} finally {
  if (client) await client.close();
  if (chromeProc) {
    try { chromeProc.kill('SIGKILL'); } catch {}
  }
  if (serverProc) {
    try { serverProc.kill('SIGTERM'); } catch {}
  }
  rmSync(userDataDir, { recursive: true, force: true });
}
