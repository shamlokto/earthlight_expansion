// Earthlight: Galactic Chronicles — Field Guide & Visual Ship/Flagship Encyclopedia (#codexModal)
// Accessible from Title Launcher, Campaign Top Bar, and Tactical Battle Top Bar (H hotkey).
import {
  FORMATIONS,
  FORMATION_ORDER,
  SHIP_CLASS_META,
  SHIP_CLASS_ORDER,
  SHIP_TYPES,
  TECH_MAP,
} from './roster.js';
import { getShipCardArtUrl, getShipPreviewDataUrl } from './art_bridge.js';
import { mountShipTurntable, stopShipTurntable } from './ship_models3d.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STAT_MAX = {
  hp: 1600,
  shield: 450,
  atk: 150,
  range: 420,
  speed: 140,
};

const TABS = [
  { id: 'quickstart', icon: '🚀', label: 'Quick Start & Turn Loop' },
  { id: 'doctrine', icon: '🛡', label: 'Fleet Classes & Air-Wings' },
  { id: 'combat', icon: '⚔', label: '3D Combat & Controls' },
  { id: 'ships', icon: '📖', label: 'Ship & Flagship Encyclopedia' },
];

const BATTLESHIP_LADDER = ['tiamat_kai', 'nodens_kai', 'asura_kai', 'azoras', 'azoras_kai', 'nineveh'];

function shipSortOrder(a, b) {
  const ca = SHIP_CLASS_ORDER.indexOf(a.class);
  const cb = SHIP_CLASS_ORDER.indexOf(b.class);
  if (ca !== cb) return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
  if (Boolean(a.unique) !== Boolean(b.unique)) return a.unique ? -1 : 1;
  return (b.hp || 0) - (a.hp || 0);
}

function getAllCodexShips() {
  return Object.values(SHIP_TYPES)
    .filter((s) => s && s.id && s.name)
    .sort(shipSortOrder);
}

function getShipBadges(ship) {
  const badges = [];
  if (ship.unique) badges.push('<span class="cx-badge cx-badge-gold">★ UNIQUE FLAGSHIP</span>');
  if ((ship.hangarSlots || 0) > 0) badges.push(`<span class="cx-badge cx-badge-cyan">✈ ${ship.hangarSlots} HANGAR BAY${ship.hangarSlots === 1 ? '' : 'S'}</span>`);
  if ((ship.antiAirBonus || 0) > 1.01) badges.push(`<span class="cx-badge cx-badge-emerald">◎ AA ×${ship.antiAirBonus.toFixed(2)}</span>`);
  if (ship.aegis) badges.push('<span class="cx-badge cx-badge-violet">◈ AEGIS SHIELD</span>');
  if ((ship.repairRate || 0) > 0) badges.push(`<span class="cx-badge cx-badge-emerald">✚ REPAIR +${ship.repairRate}</span>`);
  if (ship.isFortressEntity) badges.push('<span class="cx-badge cx-badge-gold">⬡ FORTRESS</span>');
  if (ship.canEquipAce) badges.push('<span class="cx-badge cx-badge-violet">✦ ACE READY</span>');
  return badges.join('');
}

function renderStatBar(label, value, maxVal, color) {
  const num = Number(value) || 0;
  const pct = Math.max(4, Math.min(100, Math.round((num / maxVal) * 100)));
  return `
    <div class="cx-stat-row">
      <span class="cx-stat-lbl">${escapeHtml(label)}</span>
      <div class="cx-stat-track"><i style="width:${pct}%; background:${color};"></i></div>
      <b class="cx-stat-val">${num}</b>
    </div>
  `;
}

export class CodexView {
  constructor(modalEl, handlers = {}) {
    this.modal = modalEl;
    this.handlers = handlers; // { onClose }
    this.isOpen = false;
    this.activeTab = 'ships';
    this.classFilter = 'all';
    this.searchQuery = '';
    this.selectedShipId = 'flagship_magician';
    this.lastState = null;
    this.turntableMount = null;
  }

  open(state = null, tab = 'ships', focusShipId = null) {
    this.lastState = state;
    if (TABS.some((t) => t.id === tab)) this.activeTab = tab;
    if (focusShipId && SHIP_TYPES[focusShipId]) {
      this.selectedShipId = focusShipId;
      this.activeTab = 'ships';
      this.classFilter = 'all';
      this.searchQuery = '';
    } else if (!SHIP_TYPES[this.selectedShipId]) {
      const first = getAllCodexShips()[0];
      if (first) this.selectedShipId = first.id;
    }
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modal.classList.add('hidden');
    if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
    } else {
      stopShipTurntable();
    }
    this.handlers.onClose?.();
  }

  getFilteredShips() {
    const q = this.searchQuery.trim().toLowerCase();
    return getAllCodexShips().filter((s) => {
      if (this.classFilter !== 'all' && s.class !== this.classFilter) return false;
      if (!q) return true;
      const hay = `${s.name} ${s.id} ${s.code || ''} ${s.class || ''} ${s.role || ''} ${s.summary || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  render() {
    if (!this.isOpen || !this.modal) return;
    const tabsHtml = TABS.map((t) => `
      <button class="cx-tab ${this.activeTab === t.id ? 'active' : ''}" data-cx-tab="${t.id}">
        <span>${t.icon}</span> ${escapeHtml(t.label)}
      </button>
    `).join('');

    let bodyHtml = '';
    if (this.activeTab === 'quickstart') bodyHtml = this.renderQuickStart();
    else if (this.activeTab === 'doctrine') bodyHtml = this.renderDoctrine();
    else if (this.activeTab === 'combat') bodyHtml = this.renderCombat();
    else bodyHtml = this.renderShipsEncyclopedia();

    this.modal.innerHTML = `
      <div class="cx-shell" role="dialog" aria-modal="true" aria-label="Field Guide and Ship Encyclopedia">
        <header class="cx-header">
          <div class="cx-brand">
            <span class="eyebrow">EDEN COALITION · IMPERIAL ARCHIVES &amp; TACTICAL MANUAL</span>
            <h2>📘 FIELD GUIDE &amp; SHIP ENCYCLOPEDIA</h2>
          </div>
          <div class="cx-header-right">
            <span class="cx-hotkey-hint">Press <kbd>H</kbd> or <kbd>Esc</kbd> to close</span>
            <button id="btnCloseCodex" class="secondary-btn compact-btn">✕ Close</button>
          </div>
        </header>

        <nav class="cx-tabs" id="codexTabs">${tabsHtml}</nav>

        <div class="cx-body" id="codexBody">${bodyHtml}</div>
      </div>
    `;

    this.wireEvents();
  }

  renderQuickStart() {
    return `
      <div class="cx-guide-scroll">
        <div class="cx-hero-banner">
          <div>
            <h3>Commander’s Quick-Start Briefing</h3>
            <p>Earthlight: Galactic Chronicles blends <strong>grand strategy across 18 star sectors</strong> with <strong>live 3D fleet battles</strong>. Master this turn loop to liberate New Arcadia and stop Queen Vespera.</p>
          </div>
          <button class="primary-btn compact-btn" data-cx-jump="ships">Browse All Ships →</button>
        </div>

        <div class="cx-step-grid">
          <article class="cx-guide-card">
            <div class="cx-step-num">01</div>
            <h4>Economy &amp; Upkeep</h4>
            <ul>
              <li><strong>Credits (Cr):</strong> Funds ships, upgrades, pilot drills, diplomacy, and officer stipends.</li>
              <li><strong>Minerals (Min):</strong> Hull alloy mined from sectors like Ceres Belt Mine for warships &amp; shipyards.</li>
              <li><strong>Food &amp; Upkeep:</strong> Every fleet and division consumes Food per turn. Keep net agriculture green (assign <strong>Cmdr. Sato</strong> to Global Logistics for <strong>+50% Agri</strong>!).</li>
              <li><strong>Supply &amp; Crew:</strong> Low supply weakens combat fire; Crew populates every newly built hull.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">02</div>
            <h4>Orbital Shipyards &amp; Upgrades</h4>
            <ul>
              <li>Click any <strong>Eden-owned sector</strong> to upgrade its <strong>Shipyard</strong> (Lv.1→3 unlocks Cruisers, Battleships &amp; Dreadnoughts), Mining, Trade, or Agriculture.</li>
              <li>Use the <strong>Class Filter Tabs</strong> in the Orbital Shipyard to browse hulls, hover to preview live in 3D, and click <strong>📖 Full Dossier</strong> for deep lore &amp; stats.</li>
              <li>Unique Admiral Flagships live under the <strong>Flagships</strong> tab and can only be commissioned once per Admiral!</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">03</div>
            <h4>Carrier Hangars &amp; Air-Wings</h4>
            <ul>
              <li>Carriers and Flagships have dedicated <strong>Hangar Bays</strong> (<code>hangarSlots</code>). Build or pull <strong>Fighters &amp; HUs</strong> into each bay directly on the fleet card.</li>
              <li>Unloaded wings move cleanly to your <strong>Reserve Wings</strong> pool and can be reloaded free of charge onto any other Carrier!</li>
              <li>In battle, loaded wings physically launch as <strong>3D fighter sorties</strong> from the flight deck and return to re-arm.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">04</div>
            <h4>Pilot Training &amp; Aces</h4>
            <ul>
              <li>Untrained human pilots fight at <strong>30%</strong> efficiency — worse than <strong>AI Substitute Wings (50%)</strong>!</li>
              <li>Run <strong>Drill Pilots</strong> &amp; <strong>Flight Sim</strong> actions every turn: trained pilots surge up to <strong>220%+</strong> power!</li>
              <li>Equip named <strong>Fighter Aces</strong> on eligible Carriers &amp; Flagships for devastating strike multipliers.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">05</div>
            <h4>Marching &amp; Chokepoints</h4>
            <ul>
              <li>Select an Eden fleet on the star map (or fleet card) and click an adjacent highlighted green lane to march once per turn.</li>
              <li>The <strong>Main Corridor</strong> pushes through heavily fortified <strong>Titan Gate Fortress</strong>. The <strong>Southern Flank</strong> runs through <strong>Free Belt Syndicate</strong> space.</li>
              <li><strong>Double-click</strong> any sector (or click <em>Visit / Explore</em>) to enter the walkable colony &amp; farm RPG hub.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">06</div>
            <h4>Diplomacy, Earth &amp; Victory</h4>
            <ul>
              <li>Win over <strong>Archon Moraine</strong> (Syndicate) with Gifts, Trade Pacts (+40 Cr/t), Non-Aggression, or a Military Alliance to secure your flank.</li>
              <li>Guard <strong>Officer Loyalty</strong> against Queen Vespera’s defection temptations — grant stipends if loyalty drops below 60!</li>
              <li>Fund <strong>Planet Earth Reclamation</strong> projects, unlock <strong>Prof. Hal Ruess</strong> for Tier-3 Apex techs, capture <strong>New Arcadia</strong>, and defeat Vespera to win.</li>
            </ul>
          </article>
        </div>

        <div class="cx-tip-bar">
          <strong>Turn Loop Summary:</strong>
          <span>Upgrade Colony</span> → <span>Load Hangars &amp; Drill Pilots</span> → <span>Research Tech (T)</span> → <span>March Fleets</span> → <span>Next Turn / Engage Battle</span>
        </div>
      </div>
    `;
  }

  renderDoctrine() {
    const classCards = SHIP_CLASS_ORDER.map((cid) => {
      const meta = SHIP_CLASS_META[cid] || { label: cid, icon: '◈', desc: '', color: '#52d6ff' };
      const count = getAllCodexShips().filter((s) => s.class === cid).length;
      return `
        <div class="cx-class-card" style="--cls-accent:${meta.color};">
          <div class="cx-class-head">
            <span class="cx-class-icon">${meta.icon}</span>
            <div>
              <strong>${escapeHtml(meta.label)}</strong>
              <small>${count} hull${count === 1 ? '' : 's'}</small>
            </div>
            <button class="mini-btn" data-cx-filter-jump="${escapeHtml(cid)}">View</button>
          </div>
          <p>${escapeHtml(meta.desc)}</p>
        </div>
      `;
    }).join('');

    const ladderHtml = BATTLESHIP_LADDER.filter((id) => SHIP_TYPES[id]).map((id, idx) => {
      const s = SHIP_TYPES[id];
      const maxHp = 1000;
      const pct = Math.min(100, Math.round((s.hp / maxHp) * 100));
      return `
        <button class="cx-ladder-item" data-cx-inspect="${escapeHtml(id)}">
          <img src="${getShipCardArtUrl(id)}" alt="${escapeHtml(s.name)}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(s.artKey)}'">
          <div class="cx-ladder-meta">
            <strong>${idx + 1}. ${escapeHtml(s.name)}</strong>
            <small>HP ${s.hp} · SHD ${s.shield || 0} · ATK ${s.atk}${(s.hangarSlots || 0) > 0 ? ` · ${s.hangarSlots} Bays` : ''}</small>
            <div class="cx-stat-track"><i style="width:${pct}%;background:linear-gradient(90deg,#52d6ff,#f5cc6c);"></i></div>
          </div>
        </button>
      `;
    }).join('');

    return `
      <div class="cx-guide-scroll">
        <div class="cx-section-title">6-Class Fleet Taxonomy</div>
        <div class="cx-class-grid">${classCards}</div>

        <div class="cx-doctrine-split">
          <section class="cx-guide-card">
            <h4>Carrier Pilot Training Multiplier</h4>
            <p class="cx-sub">Air-wing power is calculated as <strong>Wing Base × Pilot Multiplier × Ace Bonus</strong>. Training your pilot pool transforms carriers into fleet-killers.</p>
            <div class="cx-mult-chart">
              <div class="cx-mult-row">
                <span>Untrained Human (0%)</span>
                <div class="cx-stat-track"><i style="width:14%;background:#ff6e8a;"></i></div>
                <b>30%</b>
              </div>
              <div class="cx-mult-row">
                <span>AI Substitute Wing</span>
                <div class="cx-stat-track"><i style="width:23%;background:#f0a838;"></i></div>
                <b>50%</b>
              </div>
              <div class="cx-mult-row">
                <span>Trained Human (60%)</span>
                <div class="cx-stat-track"><i style="width:62%;background:#52d6ff;"></i></div>
                <b>135%</b>
              </div>
              <div class="cx-mult-row">
                <span>Elite Pilot Pool (100%)</span>
                <div class="cx-stat-track"><i style="width:86%;background:#4ce69e;"></i></div>
                <b>190%</b>
              </div>
              <div class="cx-mult-row">
                <span>Elite + Named Ace</span>
                <div class="cx-stat-track"><i style="width:100%;background:linear-gradient(90deg,#c48bff,#f5cc6c);"></i></div>
                <b>220%+</b>
              </div>
            </div>
            <div class="cx-sub" style="margin-top:10px;">
              <strong>Anti-Air Counter:</strong> Equip <strong>Regulus Kai</strong> cruisers (<code>1.65×</code> AA) and <strong>Lobster Kai</strong> interceptors (<code>1.45×</code> AA) to shred enemy bomber/HU sorties before they reach your Flagship!
            </div>
          </section>

          <section class="cx-guide-card">
            <h4>Canonical Battleship Power Hierarchy</h4>
            <p class="cx-sub">Click any hull below to open its full side-by-side 3D &amp; anime artwork dossier:</p>
            <div class="cx-ladder">${ladderHtml}</div>
          </section>
        </div>

        <div class="cx-tip-bar">
          <strong>Unique Flagships Rule:</strong>
          Only <strong>1 copy</strong> of each Admiral’s signature Flagship (e.g. <em>Elysium Dawn</em>, <em>Vanguard Sovereign</em>, <em>Zephyr Valkyrie</em>, <em>Willowfall Ark</em>, <em>Imperial Bastion</em>) can exist. Switch to the <strong>Ship Encyclopedia</strong> tab to inspect all 7!
        </div>
      </div>
    `;
  }

  renderCombat() {
    const formCards = FORMATION_ORDER.map((fid, idx) => {
      const f = FORMATIONS[fid];
      return `
        <div class="cx-form-card">
          <div class="cx-form-top">
            <span class="cx-form-key"><kbd>${f.key || idx + 1}</kbd></span>
            <strong>${escapeHtml(f.name)}</strong>
          </div>
          <p>${escapeHtml(f.desc)}</p>
        </div>
      `;
    }).join('');

    return `
      <div class="cx-guide-scroll">
        <div class="cx-section-title">Formation Counter Triangle (Hotkeys <kbd>1</kbd>–<kbd>5</kbd>)</div>
        <div class="cx-form-grid">${formCards}</div>

        <div class="cx-doctrine-split">
          <section class="cx-guide-card">
            <h4>Flanking, Rear Armor &amp; Tactical Rules</h4>
            <ul>
              <li><strong>Front Arc:</strong> Full frontal armor &amp; shield mitigation. Hold the line against piercing charges.</li>
              <li><strong>Flank Strikes (~1.35×):</strong> Hitting a fleet’s broadside bypasses forward geometry and deals heavy morale shock.</li>
              <li><strong>Rear Strikes (~1.70×):</strong> Wrapping behind an enemy formation devastates hulls and rapidly drains morale.</li>
              <li><strong>Detach Wing (<kbd>E</kbd>):</strong> Split fast destroyers or strike wings off to flank or lure hostiles, then hit <strong><kbd>R</kbd> Rejoin</strong>.</li>
              <li><strong>Admiral Skill (<kbd>Q</kbd>):</strong> Command Points (CP) charge during combat. At full CP, trigger a dramatic cut-in buff/barrage!</li>
            </ul>
          </section>

          <section class="cx-guide-card">
            <h4>3D Camera &amp; Trackpad / Mouse Controls</h4>
            <div class="cx-controls-grid">
              <div><kbd>L-Click</kbd> Select fleet / Attack / Move</div>
              <div><kbd>R-Drag</kbd> Move &amp; set facing angle</div>
              <div><kbd>L-Drag</kbd> Smooth 360° 3D Orbit</div>
              <div><kbd>Z</kbd> / <kbd>X</kbd> Rotate camera ±45°</div>
              <div><kbd>WASD</kbd> / 2-Finger Scroll: Pan battlefield</div>
              <div>Pinch / <kbd>+</kbd> <kbd>−</kbd> Zoom in / out</div>
              <div><kbd>C</kbd> Cycle 3D camera pitch presets</div>
              <div><kbd>0</kbd> Reset / Fit all fleets</div>
              <div><kbd>F</kbd> Select all Eden fleets</div>
              <div><kbd>Space</kbd> Tactical Pause / Resume</div>
              <div><kbd>Tab</kbd> Cycle active Eden fleets</div>
              <div><kbd>H</kbd> Toggle Field Guide &amp; Codex</div>
            </div>
          </section>
        </div>

        <div class="cx-tip-bar">
          <strong>Formation Tip:</strong>
          Use <strong>Spindle</strong> to punch through <strong>Line</strong>; spread into <strong>Crescent</strong> to envelop <strong>Spindle</strong>; switch to <strong>Ring</strong> if surrounded or protecting Carriers.
        </div>
      </div>
    `;
  }

  renderShipsEncyclopedia() {
    const filtered = this.getFilteredShips();
    if (filtered.length > 0 && !filtered.some((s) => s.id === this.selectedShipId)) {
      this.selectedShipId = filtered[0].id;
    }
    const ship = SHIP_TYPES[this.selectedShipId] || filtered[0] || getAllCodexShips()[0];
    const clsMeta = SHIP_CLASS_META[ship.class] || { label: ship.class, icon: '◈', color: '#52d6ff' };

    const filterPills = [
      `<button class="cx-pill ${this.classFilter === 'all' ? 'active' : ''}" data-cx-filter="all">All (${getAllCodexShips().length})</button>`,
      ...SHIP_CLASS_ORDER.map((cid) => {
        const m = SHIP_CLASS_META[cid] || { label: cid, icon: '' };
        const cnt = getAllCodexShips().filter((s) => s.class === cid).length;
        return `<button class="cx-pill ${this.classFilter === cid ? 'active' : ''}" data-cx-filter="${cid}">${m.icon || ''} ${escapeHtml(m.label)} (${cnt})</button>`;
      }),
    ].join('');

    const listHtml = filtered.length === 0
      ? '<div class="cx-empty">No ships match your filter.</div>'
      : filtered.map((s) => {
        const active = s.id === ship.id;
        return `
          <button class="cx-ship-item ${active ? 'active' : ''} ${s.unique ? 'is-unique' : ''}" data-cx-ship="${escapeHtml(s.id)}">
            <img src="${getShipCardArtUrl(s.id)}" alt="${escapeHtml(s.name)}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(s.artKey)}'">
            <div class="cx-ship-item-info">
              <div class="cx-ship-item-top">
                <strong>${escapeHtml(s.name)}</strong>
                ${s.unique ? '<span class="cx-star" title="Unique Admiral Flagship">★</span>' : ''}
              </div>
              <small>${escapeHtml(s.code || s.id.toUpperCase())} · ${escapeHtml((s.class || '').toUpperCase())}${(s.hangarSlots || 0) > 0 ? ` · ${s.hangarSlots}✈` : ''}</small>
            </div>
          </button>
        `;
      }).join('');

    const armamentRows = Array.isArray(ship.armament) && ship.armament.length > 0
      ? ship.armament.map((w) => `
          <tr>
            <td><strong>${escapeHtml(w.name)}</strong></td>
            <td><span class="cx-mode-pill">${escapeHtml(w.mode || 'Beam')}</span></td>
            <td>${escapeHtml(w.power ?? '—')}</td>
            <td>${escapeHtml(w.range ?? '—')}</td>
          </tr>
        `).join('')
      : `
          <tr>
            <td><strong>${escapeHtml((ship.weapon || 'beam').toUpperCase())} Battery</strong></td>
            <td><span class="cx-mode-pill">${escapeHtml(ship.weapon || 'beam')}</span></td>
            <td>${ship.atk || 0}</td>
            <td>${ship.range || 0}</td>
          </tr>
        `;

    const costBlock = ship.unique
      ? `<span>Unique Admiral Flagship · Commission under <strong>Flagships</strong> tab (max 1)</span>`
      : ship.cost
        ? `<span>Build Cost: <strong>${ship.cost.credits} Cr</strong> · <strong>${ship.cost.minerals} Min</strong> · <strong>${ship.cost.crew} Crew</strong></span>
           <span>Shipyard Lv.<strong>${ship.reqShipyard || 1}</strong> · Tech: <strong>${escapeHtml(ship.reqTech ? (TECH_MAP[ship.reqTech]?.name || ship.reqTech) : 'None')}</strong></span>`
        : `<span>Faction / Special Unit (${escapeHtml(ship.role || '')})</span>`;

    return `
      <div class="cx-encyclo-toolbar">
        <div class="cx-filter-pills">${filterPills}</div>
        <input id="codexShipSearch" class="cx-search" type="search" placeholder="Search ships, codes, roles..." value="${escapeHtml(this.searchQuery)}">
      </div>

      <div class="cx-encyclo-layout">
        <aside class="cx-ship-list" id="codexShipList">${listHtml}</aside>

        <section class="cx-dossier" id="codexHeroDossier">
          <div class="cx-hero-visuals">
            <div class="cx-art-stage ${ship.unique ? 'is-unique' : ''}">
              <img id="codexHeroArt" src="${getShipCardArtUrl(ship.id)}" alt="${escapeHtml(ship.name)}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(ship.artKey)}'">
              <div class="cx-art-label">${escapeHtml(ship.code || ship.id.toUpperCase())} · ANIME ARCHIVE</div>
            </div>
            <div class="cx-3d-stage">
              <div id="codexTurntableMount" class="cx-turntable-mount"></div>
              <div class="cx-3d-hint">Drag to Orbit 360° · Scroll / Pinch to Zoom</div>
            </div>
          </div>

          <div class="cx-dossier-head">
            <div>
              <div class="cx-badge-row">
                <span class="cx-badge" style="border-color:${clsMeta.color};color:${clsMeta.color};">${clsMeta.icon || ''} ${escapeHtml(clsMeta.label.toUpperCase())}</span>
                <span class="cx-badge">${escapeHtml(ship.code || ship.id.toUpperCase())}</span>
                ${getShipBadges(ship)}
              </div>
              <h3>${escapeHtml(ship.name)}</h3>
              <p class="cx-summary">${escapeHtml(ship.summary || `${ship.role} vessel of the ${ship.class} class.`)}</p>
            </div>
            <div class="cx-cost-box">${costBlock}</div>
          </div>

          <div class="cx-dossier-grid">
            <div class="cx-dossier-card">
              <h4>Canonical Lore &amp; Design Notes</h4>
              <p>${escapeHtml(ship.lore || ship.summary || 'Field-service starship catalogued by Eden Naval Intelligence.')}</p>
              <div class="cx-tactics-box">
                <strong>💡 Tactics Tip:</strong> ${escapeHtml(ship.tactics || 'Pair with complementary fleet screening units and exploit enemy flanks.')}
              </div>
            </div>

            <div class="cx-dossier-card">
              <h4>Combat Specifications</h4>
              <div class="cx-stats-list">
                ${renderStatBar('HP', ship.hp, STAT_MAX.hp, 'linear-gradient(90deg,#3bd6ff,#79f7ff)')}
                ${renderStatBar('SHD', ship.shield || 0, STAT_MAX.shield, 'linear-gradient(90deg,#c48bff,#e0b8ff)')}
                ${renderStatBar('ATK', ship.atk, STAT_MAX.atk, 'linear-gradient(90deg,#ff6b8b,#ff9ebd)')}
                ${renderStatBar('RNG', ship.range, STAT_MAX.range, 'linear-gradient(90deg,#f5cc6c,#ffe7a3)')}
                ${renderStatBar('SPD', ship.speed, STAT_MAX.speed, 'linear-gradient(90deg,#4ce69e,#8effc8)')}
              </div>
              <div class="cx-mini-specs">
                <span>Ships/Div: <strong>${ship.shipsPerDiv || 1}</strong></span>
                <span>ROF: <strong>${ship.rof || 1}s</strong></span>
                ${(ship.hangarSlots || 0) > 0 ? `<span>Hangar Bays: <strong>${ship.hangarSlots}</strong> (Air ×${(ship.airWingPower || 1).toFixed(2)})</span>` : ''}
                ${(ship.wingPower || 0) > 0 ? `<span>Wing Power: <strong>${ship.wingPower.toFixed(2)}×</strong></span>` : ''}
              </div>
            </div>
          </div>

          <div class="cx-dossier-card">
            <h4>Armament &amp; Weapons Systems</h4>
            <table class="cx-armament-table">
              <thead>
                <tr><th>Weapon System</th><th>Mode</th><th>Power</th><th>Range</th></tr>
              </thead>
              <tbody>${armamentRows}</tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  wireEvents() {
    this.modal.querySelector('#btnCloseCodex')?.addEventListener('click', () => this.close());
    this.modal.addEventListener('click', (ev) => {
      if (ev.target === this.modal) this.close();
    });

    this.modal.querySelectorAll('[data-cx-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.cxTab;
        if (this.activeTab !== 'ships' && this.turntableMount) {
          stopShipTurntable(this.turntableMount);
          this.turntableMount = null;
        }
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.cxJump;
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-filter-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = 'ships';
        this.classFilter = btn.dataset.cxFilterJump;
        this.searchQuery = '';
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-inspect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = 'ships';
        this.classFilter = 'all';
        this.searchQuery = '';
        this.selectedShipId = btn.dataset.cxInspect;
        this.render();
      });
    });

    if (this.activeTab === 'ships') {
      this.modal.querySelectorAll('[data-cx-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.classFilter = btn.dataset.cxFilter;
          this.render();
        });
      });

      const searchEl = this.modal.querySelector('#codexShipSearch');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          const cursorPos = searchEl.selectionStart;
          this.searchQuery = searchEl.value;
          this.render();
          const nextSearch = this.modal.querySelector('#codexShipSearch');
          if (nextSearch) {
            nextSearch.focus();
            try { nextSearch.setSelectionRange(cursorPos, cursorPos); } catch {}
          }
        });
      }

      this.modal.querySelectorAll('[data-cx-ship]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedShipId = btn.dataset.cxShip;
          this.render();
        });
      });

      const ship = SHIP_TYPES[this.selectedShipId];
      const mount = this.modal.querySelector('#codexTurntableMount');
      if (ship && mount) {
        if (this.turntableMount && this.turntableMount !== mount) stopShipTurntable(this.turntableMount);
        this.turntableMount = mount;
        mountShipTurntable(mount, ship.id, ship.artKey, { interactive: true, zoom: true });
      }
    }
  }
}
