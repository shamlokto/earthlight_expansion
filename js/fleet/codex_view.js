// Earthlight: Galactic Chronicles — Near-Full-Screen Field Guide,
// Dedicated Large-Figure Ship Pages & Unique Admiral/Fighter Ace Profiles (#codexModal)
import {
  FORMATIONS,
  FORMATION_ORDER,
  ROSTER_CAPS,
  SHIP_CLASS_META,
  SHIP_CLASS_ORDER,
  SHIP_TYPES,
  TECH_MAP,
  getAllUniquePersonnel,
} from './roster.js';
import {
  getCutinArtUrl,
  getPortraitUrl,
  getShipCardArtUrl,
  getShipPreviewDataUrl,
} from './art_bridge.js';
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
  { id: 'quickstart', icon: '🚀', label: 'Quick Start' },
  { id: 'doctrine', icon: '🛡', label: 'Fleet Classes & Air-Wings' },
  { id: 'combat', icon: '⚔', label: '3D Combat & Controls' },
  { id: 'ships', icon: '📖', label: 'Ship & Flagship Encyclopedia' },
  { id: 'officers', icon: '🎖', label: 'Admirals & Fighter Aces' },
];

const BATTLESHIP_LADDER = ['tiamat_kai', 'nodens_kai', 'asura_kai', 'azoras', 'azoras_kai', 'nineveh'];

const OFFICER_FILTERS = [
  { id: 'all', label: 'All Unique' },
  { id: 'eden', label: 'Eden Admirals' },
  { id: 'ace', label: 'Fighter Aces' },
  { id: 'enemy', label: 'Chimera & Syndicate' },
  { id: 'research', label: 'R&D' },
];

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

function computeShipStrengthScore(s) {
  if (!s) return 0;
  const effHp = (s.hp || 0) + (s.shield || 0) * 1.45;
  const dps = ((s.atk || 0) / Math.max(0.4, s.rof || 1.5)) * (1 + Math.min(0.6, (s.range || 0) / 800));
  const hangar = (s.hangarSlots || 0) * 180 * Math.max(0.6, s.airWingPower || 1);
  const utility = (s.antiAirBonus > 1 ? 160 : 0) + (s.aegis ? 240 : 0) + ((s.repairRate || 0) * 10);
  const wing = s.class === 'fighter' ? ((s.wingPower || 1) * 520) : 0;
  return Math.round(effHp * 0.65 + dps * 18 + hangar + utility + wing + (s.speed || 0) * 2.2);
}

function getShipTier(score) {
  if (score >= 2800) return { tier: 'S+', color: '#f5cc6c' };
  if (score >= 2000) return { tier: 'S', color: '#79f7ff' };
  if (score >= 1350) return { tier: 'A', color: '#4ce69e' };
  if (score >= 850) return { tier: 'B', color: '#9ec4ff' };
  return { tier: 'C', color: '#b4c0d4' };
}

function getClassAvgScore(cls) {
  const list = getAllCodexShips().filter((s) => s.class === cls);
  if (!list.length) return 1000;
  return Math.round(list.reduce((acc, s) => acc + computeShipStrengthScore(s), 0) / list.length);
}

function computePersonRating(p) {
  if (p.stats) {
    const cmd = p.stats.cmd || 50;
    const tac = p.stats.tac || 50;
    const log = p.stats.log || 50;
    const ace = p.stats.ace || 50;
    const avg = Math.round(cmd * 0.34 + tac * 0.34 + log * 0.16 + ace * 0.16);
    const tier = avg >= 90 ? 'S+' : (avg >= 84 ? 'S' : (avg >= 76 ? 'A' : (avg >= 66 ? 'B' : 'C')));
    const color = avg >= 90 ? '#f5cc6c' : (avg >= 84 ? '#79f7ff' : (avg >= 76 ? '#4ce69e' : '#9ec4ff'));
    return { score: avg, tier, color };
  }
  const bonusPct = Math.round((p.aceBonus ?? p.aceProfile?.aceBonus ?? 0.15) * 100);
  const score = Math.min(99, 64 + Math.round(bonusPct * 1.45));
  const tier = bonusPct >= 22 ? 'S+' : (bonusPct >= 18 ? 'S' : (bonusPct >= 14 ? 'A' : 'B'));
  const color = bonusPct >= 22 ? '#f5cc6c' : (bonusPct >= 18 ? '#79f7ff' : '#4ce69e');
  return { score, tier, color };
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

function getSafeUniquePersonnel(gender = 'male') {
  try {
    const raw = typeof getAllUniquePersonnel === 'function' ? getAllUniquePersonnel(gender) : [];
    return Array.isArray(raw) ? raw.filter((p) => p && p.id && !p.isGeneric) : [];
  } catch {
    return [];
  }
}

function resolvePortraitSrc(p, fallbackKey = 'generic_admiral') {
  const pv = p?.portrait;
  if (typeof pv === 'string' && (pv.startsWith('art/') || pv.startsWith('data:') || pv.startsWith('http'))) {
    return pv;
  }
  return getPortraitUrl(pv || p?.id || fallbackKey);
}

function getPersonAceBonus(p) {
  return p?.aceBonus ?? p?.aceProfile?.aceBonus ?? 0;
}

function matchesOfficerFilter(p, filter) {
  if (filter === 'all') return true;
  if (filter === 'research') return p.kind === 'researcher' || p.category === 'research' || Boolean(p.isResearcher);
  if (filter === 'ace') return p.kind === 'ace' || p.kind === 'dual_use' || p.category === 'ace' || getPersonAceBonus(p) > 0;
  if (filter === 'enemy') return p.category === 'chimera' || p.category === 'syndicate' || p.faction === 'chimera' || p.faction === 'syndicate';
  if (filter === 'eden') return (p.category === 'eden' || p.faction === 'eden' || !p.faction) && p.kind !== 'researcher' && p.kind !== 'ace';
  return true;
}

function getPersonRoleLabel(p) {
  if (p.kind === 'dual_use' || p.isDualUse) return 'DUAL-USE ADMIRAL & ACE';
  if (p.kind === 'researcher' || p.category === 'research' || p.isResearcher) return 'R&D DIRECTOR';
  if (p.kind === 'ace' || p.category === 'ace' || (getPersonAceBonus(p) > 0 && !p.stats)) return 'UNIQUE FIGHTER ACE';
  return 'UNIQUE ADMIRAL';
}

function getPersonFactionLabel(p) {
  const f = (p.faction || 'eden').toLowerCase();
  if (f === 'chimera') return { label: 'CHIMERA ARMADA', color: '#ff4f86' };
  if (f === 'syndicate') return { label: 'FREE BELT SYNDICATE', color: '#f0a838' };
  return { label: 'EDEN COALITION', color: '#52d6ff' };
}

export class CodexView {
  constructor(modalEl, handlers = {}) {
    this.modal = modalEl;
    this.handlers = handlers; // { onClose }
    this.isOpen = false;
    this.activeTab = 'ships';

    // Ship Encyclopedia state
    this.classFilter = 'all';
    this.searchQuery = '';
    this.selectedShipId = 'flagship_magician';
    this.shipViewMode = 'split'; // 'art' | '3d' | 'split'
    this.shipArtZoom = 1; // 1 | 1.5 | 2
    this.shipListCollapsed = false;

    // Admirals & Fighter Aces state
    this.officerFilter = 'all';
    this.officerSearch = '';
    this.selectedOfficerId = 'player';
    this.officerShowCutin = false;
    this.officerListCollapsed = false;

    // Shared lightbox state
    this.lightboxUrl = null;
    this.lightboxTitle = '';

    this.lastState = null;
    this.turntableMount = null;
    this.turntableHandle = null;
  }

  open(state = null, tab = 'ships', focusId = null) {
    this.lastState = state;
    if (TABS.some((t) => t.id === tab)) this.activeTab = tab;

    if (this.activeTab === 'officers') {
      const list = getSafeUniquePersonnel(this.lastState?.playerGender || 'male');
      if (focusId && list.some((p) => p.id === focusId)) {
        this.selectedOfficerId = focusId;
        this.officerFilter = 'all';
        this.officerSearch = '';
        this.officerShowCutin = false;
      } else if (!list.some((p) => p.id === this.selectedOfficerId) && list[0]) {
        this.selectedOfficerId = list[0].id;
      }
    } else if (focusId && SHIP_TYPES[focusId]) {
      this.selectedShipId = focusId;
      this.activeTab = 'ships';
      this.classFilter = 'all';
      this.searchQuery = '';
      this.shipArtZoom = 1;
    } else if (!SHIP_TYPES[this.selectedShipId]) {
      const first = getAllCodexShips()[0];
      if (first) this.selectedShipId = first.id;
    }

    this.lightboxUrl = null;
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.lightboxUrl = null;
    this.modal.classList.add('hidden');
    this.stopLocalTurntable();
    this.handlers.onClose?.();
  }

  stopLocalTurntable() {
    if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
      this.turntableHandle = null;
    }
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

  getFilteredOfficers() {
    const q = this.officerSearch.trim().toLowerCase();
    return getSafeUniquePersonnel(this.lastState?.playerGender || 'male').filter((p) => {
      if (!matchesOfficerFilter(p, this.officerFilter)) return false;
      if (!q) return true;
      const hay = `${p.name || ''} ${p.id || ''} ${p.title || ''} ${p.rank || ''} ${p.specialty || ''} ${p.faction || ''}`.toLowerCase();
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
    else if (this.activeTab === 'officers') bodyHtml = this.renderOfficersTab();
    else bodyHtml = this.renderShipsEncyclopedia();

    const lightboxHtml = this.lightboxUrl
      ? `
        <div class="cx-lightbox" id="codexLightbox">
          <div class="cx-lightbox-inner">
            <div class="cx-lightbox-head">
              <strong>${escapeHtml(this.lightboxTitle)}</strong>
              <button id="btnCloseLightbox" class="secondary-btn compact-btn">✕ Close Zoom</button>
            </div>
            <img src="${this.lightboxUrl}" alt="${escapeHtml(this.lightboxTitle)}">
          </div>
        </div>
      `
      : '';

    this.modal.innerHTML = `
      <div class="cx-shell" role="dialog" aria-modal="true" aria-label="Field Guide, Ship Encyclopedia and Personnel Profiles">
        <header class="cx-header">
          <div class="cx-brand">
            <span class="eyebrow">EDEN COALITION · IMPERIAL ARCHIVES &amp; TACTICAL MANUAL</span>
            <h2>📘 FIELD GUIDE, SHIPS &amp; PERSONNEL CODEX</h2>
          </div>
          <div class="cx-header-right">
            <span class="cx-hotkey-hint">Press <kbd>H</kbd> or <kbd>Esc</kbd> to close</span>
            <button id="btnCloseCodex" class="secondary-btn compact-btn">✕ Close</button>
          </div>
        </header>

        <nav class="cx-tabs" id="codexTabs">${tabsHtml}</nav>

        <div class="cx-body" id="codexBody">${bodyHtml}</div>
        ${lightboxHtml}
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
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="primary-btn compact-btn" data-cx-jump="ships">Browse All Ships →</button>
            <button class="secondary-btn compact-btn" data-cx-jump="officers">Admirals &amp; Aces →</button>
          </div>
        </div>

        <div class="cx-step-grid">
          <article class="cx-guide-card">
            <div class="cx-step-num">01</div>
            <h4>Economy &amp; Upkeep</h4>
            <ul>
              <li><strong>Credits (Cr):</strong> Funds ships, upgrades, pilot drills, diplomacy, and officer stipends.</li>
              <li><strong>Minerals (Min):</strong> Hull alloy mined from sectors like Ceres Belt Mine for warships &amp; shipyards.</li>
              <li><strong>Food &amp; Upkeep:</strong> Every fleet and division consumes Food per turn. Assign <strong>Cmdr. Sato</strong> to Global Logistics for <strong>+50% Agri</strong>!</li>
              <li><strong>Supply &amp; Crew:</strong> Low supply weakens combat fire; Crew populates every newly built hull.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">02</div>
            <h4>Star Map Zoom &amp; Shipyards</h4>
            <ul>
              <li>Scroll to <strong>zoom the 18-sector star map</strong> (0.85×–2.6×) and drag to pan. At <strong>1.4×+</strong>, each node reveals live SY Lv, income yields, and garrison counts!</li>
              <li>Upgrade Eden-owned <strong>Shipyards</strong> (Lv.1→3) to unlock Cruisers, Battleships &amp; Dreadnoughts.</li>
              <li>Unique Admiral Flagships live under the <strong>Flagships</strong> tab and can only be commissioned once per Admiral!</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">03</div>
            <h4>Carrier Hangars &amp; Air-Wings</h4>
            <ul>
              <li>Carriers and Flagships have dedicated <strong>Hangar Bays</strong> (<code>hangarSlots</code>). Load <strong>Fighters &amp; HUs</strong> directly on the fleet card.</li>
              <li>Unloaded wings move cleanly to your <strong>Reserve Wings</strong> pool and reload free onto any other Carrier!</li>
              <li>In battle, loaded wings launch as live <strong>3D fighter sorties</strong> from the flight deck and return to re-arm.</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">04</div>
            <h4>Finite Unique Heroes vs. Generics</h4>
            <ul>
              <li><strong>Unique Admirals &amp; Fighter Aces</strong> are <strong>strictly finite</strong> (max 1 each) with huge stat leads, strong <code>Q</code> skills, and +16%–25% wing bonuses.</li>
              <li>Running low on commanders? Hire unlimited <strong>Generic Admirals</strong> (weak stats, 1-fleet cap) or <strong>Generic Pilots</strong> (+5% wing only).</li>
              <li>Click any portrait or <strong>📖 Profile</strong> button to open their giant full-page anime dossier!</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">05</div>
            <h4>28-Node 5-Branch Tech Tree</h4>
            <ul>
              <li>Open the <strong>Visual Tech Tree (<kbd>T</kbd>)</strong> to zoom &amp; pan across 5 doctrinal lanes: <strong>Capital</strong>, <strong>Energy</strong>, <strong>Carrier</strong>, <strong>Logistics</strong>, and <strong>Command</strong>.</li>
              <li>Unlock <strong>Prof. Hal Ruess</strong> by Turn 4+ to accelerate R&amp;D 1.65× and unlock <strong>Tier 5 Apex</strong> technologies!</li>
            </ul>
          </article>

          <article class="cx-guide-card">
            <div class="cx-step-num">06</div>
            <h4>Diplomacy, Earth &amp; Victory</h4>
            <ul>
              <li>Win over <strong>Archon Moraine</strong> (Syndicate) with Gifts, Trade Pacts (+40 Cr/t), Non-Aggression, or a Military Alliance.</li>
              <li>Guard <strong>Officer Loyalty</strong> against Queen Vespera’s defection temptations — grant stipends if loyalty drops below 60!</li>
              <li>Fund <strong>Planet Earth Reclamation</strong> projects, capture <strong>New Arcadia</strong>, and defeat Vespera to win.</li>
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
                <span>Elite + Unique Ace</span>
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
            <p class="cx-sub">Click any hull below to open its dedicated large-figure ship dossier:</p>
            <div class="cx-ladder">${ladderHtml}</div>
          </section>
        </div>

        <div class="cx-tip-bar">
          <strong>Unique Flagships Rule:</strong>
          Only <strong>1 copy</strong> of each Admiral’s signature Flagship (e.g. <em>Elysium Dawn</em>, <em>Vanguard Sovereign</em>, <em>Zephyr Valkyrie</em>, <em>Willowfall Ark</em>, <em>Imperial Bastion</em>) can exist.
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
    const shipIdx = filtered.findIndex((s) => s.id === ship.id);
    const clsMeta = SHIP_CLASS_META[ship.class] || { label: ship.class, icon: '◈', color: '#52d6ff' };
    const strengthScore = computeShipStrengthScore(ship);
    const tierInfo = getShipTier(strengthScore);
    const classAvg = getClassAvgScore(ship.class);
    const diffPct = classAvg > 0 ? Math.round(((strengthScore - classAvg) / classAvg) * 100) : 0;
    const artUrl = getShipCardArtUrl(ship.id);
    const fallbackUrl = getShipPreviewDataUrl(ship.artKey);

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

    const showArt = this.shipViewMode === 'art' || this.shipViewMode === 'split';
    const show3d = this.shipViewMode === '3d' || this.shipViewMode === 'split';

    const artControls = `
      <div class="cx-stage-controls">
        <button class="cx-ctrl-btn ${this.shipArtZoom === 1 ? 'active' : ''}" data-cx-art-zoom="1">1×</button>
        <button class="cx-ctrl-btn ${this.shipArtZoom === 1.5 ? 'active' : ''}" data-cx-art-zoom="1.5">1.5×</button>
        <button class="cx-ctrl-btn ${this.shipArtZoom === 2 ? 'active' : ''}" data-cx-art-zoom="2">2×</button>
        <button class="cx-ctrl-btn" id="btnShipLightbox" title="Zoom Full Lightbox">🔍 Full</button>
      </div>
    `;

    const tdControls = `
      <div class="cx-stage-controls">
        <button class="cx-ctrl-btn" id="btnShip3dZoomOut" title="Zoom Out 3D Model">−</button>
        <button class="cx-ctrl-btn" id="btnShip3dZoomIn" title="Zoom In 3D Model">+</button>
        <button class="cx-ctrl-btn" id="btnShip3dReset" title="Reset 360° View">↺ Reset 360°</button>
      </div>
    `;

    return `
      <div class="cx-encyclo-toolbar">
        <div class="cx-toolbar-left">
          <button id="btnToggleCodexShipList" class="mini-btn" title="Toggle Ship Roster Sidebar">${this.shipListCollapsed ? '☰ Show List' : '◀ Hide List'}</button>
          <div class="cx-filter-pills">${filterPills}</div>
        </div>
        <input id="codexShipSearch" class="cx-search" type="search" placeholder="Search ships, codes, roles..." value="${escapeHtml(this.searchQuery)}">
      </div>

      <div class="cx-encyclo-layout ${this.shipListCollapsed ? 'list-collapsed' : ''}">
        <aside class="cx-ship-list" id="codexShipList">${listHtml}</aside>

        <section class="cx-dossier cx-ship-page" id="codexHeroDossier">
          <div class="cx-page-topbar">
            <div class="cx-view-modes">
              <button class="cx-mode-btn ${this.shipViewMode === 'art' ? 'active' : ''}" data-cx-view-mode="art">🎨 Large Artwork</button>
              <button class="cx-mode-btn ${this.shipViewMode === '3d' ? 'active' : ''}" data-cx-view-mode="3d">🧊 Large 3D Model</button>
              <button class="cx-mode-btn ${this.shipViewMode === 'split' ? 'active' : ''}" data-cx-view-mode="split">◫ Split Art + 3D</button>
            </div>
            <div class="cx-nav-arrows">
              <button id="btnCodexPrevShip" class="mini-btn" ${filtered.length <= 1 ? 'disabled' : ''}>← Prev Ship</button>
              <span class="cx-nav-counter">${filtered.length ? `${shipIdx + 1}/${filtered.length}` : '0/0'}</span>
              <button id="btnCodexNextShip" class="mini-btn" ${filtered.length <= 1 ? 'disabled' : ''}>Next Ship →</button>
            </div>
          </div>

          <div class="cx-hero-visuals mode-${this.shipViewMode}">
            ${showArt ? `
              <div class="cx-art-stage ${ship.unique ? 'is-unique' : ''}">
                <div class="cx-art-scroll ${this.shipArtZoom > 1 ? 'is-zoomed' : ''}">
                  <img id="codexHeroArt" src="${artUrl}" alt="${escapeHtml(ship.name)}" style="transform:scale(${this.shipArtZoom});" onerror="this.onerror=null;this.src='${fallbackUrl}'">
                </div>
                <div class="cx-art-label">${escapeHtml(ship.code || ship.id.toUpperCase())} · ANIME ARCHIVE</div>
                ${artControls}
              </div>
            ` : ''}
            ${show3d ? `
              <div class="cx-3d-stage">
                <div id="codexTurntableMount" class="cx-turntable-mount"></div>
                <div class="cx-3d-hint">Drag to Orbit 360° · Scroll / Pinch to Zoom</div>
                ${tdControls}
              </div>
            ` : ''}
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
            <div class="cx-head-metrics">
              <div class="cx-rating-pill" style="border-color:${tierInfo.color};">
                <span class="cx-rating-lbl">COMBAT RATING</span>
                <strong style="color:${tierInfo.color};">${tierInfo.tier} · ${strengthScore}</strong>
                <small class="${diffPct >= 0 ? 'cx-pos' : 'cx-neg'}">${diffPct >= 0 ? '+' : ''}${diffPct}% vs ${escapeHtml(clsMeta.shortLabel || ship.class)} avg</small>
              </div>
              <div class="cx-cost-box">${costBlock}</div>
            </div>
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

  renderOfficersTab() {
    const gender = this.lastState?.playerGender || 'male';
    const all = getSafeUniquePersonnel(gender);
    const filtered = this.getFilteredOfficers();
    if (filtered.length > 0 && !filtered.some((p) => p.id === this.selectedOfficerId)) {
      this.selectedOfficerId = filtered[0].id;
    }
    const person = all.find((p) => p.id === this.selectedOfficerId) || filtered[0] || all[0];

    if (!person) {
      return '<div class="cx-empty">Personnel archive loading...</div>';
    }

    const pIdx = filtered.findIndex((p) => p.id === person.id);
    const roleLabel = getPersonRoleLabel(person);
    const fac = getPersonFactionLabel(person);
    const rating = computePersonRating(person);
    const portraitUrl = resolvePortraitSrc(person, person.kind === 'ace' ? 'generic_pilot' : 'generic_admiral');
    const hasCutin = Boolean(person.skill || person.stats);
    const displayImgUrl = this.officerShowCutin && hasCutin
      ? getCutinArtUrl(person.id, gender)
      : portraitUrl;

    const filterPills = OFFICER_FILTERS.map((f) => {
      const cnt = all.filter((p) => matchesOfficerFilter(p, f.id)).length;
      return `<button class="cx-pill ${this.officerFilter === f.id ? 'active' : ''}" data-cx-off-filter="${f.id}">${escapeHtml(f.label)} (${cnt})</button>`;
    }).join('');

    const listHtml = filtered.length === 0
      ? '<div class="cx-empty">No unique personnel match your filter.</div>'
      : filtered.map((p) => {
        const active = p.id === person.id;
        const pf = getPersonFactionLabel(p);
        const badgeTag = p.kind === 'dual_use' ? 'DUAL'
          : (p.kind === 'ace' ? 'ACE'
            : (p.kind === 'researcher' ? 'R&D' : 'ADM'));
        return `
          <button class="cx-ship-item cx-off-item ${active ? 'active' : ''}" data-cx-officer="${escapeHtml(p.id)}" style="border-left:3px solid ${pf.color};">
            <img class="cx-off-thumb" src="${resolvePortraitSrc(p, p.kind === 'ace' ? 'generic_pilot' : 'generic_admiral')}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null;this.src='${getPortraitUrl('generic_admiral')}'">
            <div class="cx-ship-item-info">
              <div class="cx-ship-item-top">
                <strong>${escapeHtml(p.name)}</strong>
                <span class="cx-role-mini">${badgeTag}</span>
              </div>
              <small>${escapeHtml(p.rank || p.title || pf.label)}</small>
            </div>
          </button>
        `;
      }).join('');

    const sigShip = person.signatureCraft ? SHIP_TYPES[person.signatureCraft] : null;
    const sigShipHtml = sigShip
      ? `
        <button class="cx-sig-ship-card" data-cx-inspect="${escapeHtml(sigShip.id)}">
          <img src="${getShipCardArtUrl(sigShip.id)}" alt="${escapeHtml(sigShip.name)}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(sigShip.artKey)}'">
          <div class="cx-sig-ship-meta">
            <span class="cx-sig-kicker">SIGNATURE ${sigShip.unique ? 'FLAGSHIP' : 'CRAFT'}</span>
            <strong>${escapeHtml(sigShip.name)}</strong>
            <small>${escapeHtml(sigShip.code || sigShip.id.toUpperCase())} · ${escapeHtml((sigShip.class || '').toUpperCase())}</small>
          </div>
          <span class="cx-sig-arrow">Inspect Ship Page →</span>
        </button>
      `
      : '';

    const statsHtml = person.stats
      ? `
        <div class="cx-stats-list">
          ${renderStatBar('CMD', person.stats.cmd, 100, 'linear-gradient(90deg,#3bd6ff,#79f7ff)')}
          ${renderStatBar('TAC', person.stats.tac, 100, 'linear-gradient(90deg,#f5cc6c,#ffe7a3)')}
          ${renderStatBar('LOG', person.stats.log, 100, 'linear-gradient(90deg,#4ce69e,#8effc8)')}
          ${renderStatBar('ACE', person.stats.ace, 100, 'linear-gradient(90deg,#c48bff,#e4c4ff)')}
        </div>
      `
      : `
        <div class="cx-ace-stats">
          <div class="cx-ace-stat-box">
            <span>WING BONUS</span>
            <strong>+${Math.round((getPersonAceBonus(person) || 0.16) * 100)}%</strong>
          </div>
          <div class="cx-ace-stat-box">
            <span>AVAILABILITY</span>
            <strong>MAX 1 (UNIQUE)</strong>
          </div>
          <div class="cx-ace-stat-box">
            <span>ROLE</span>
            <strong>${escapeHtml(person.role || person.aceProfile?.role || 'Strike Ace')}</strong>
          </div>
        </div>
      `;

    const pAceBonus = getPersonAceBonus(person);
    const skillOrAceHtml = person.skill
      ? `
        <div class="cx-dossier-card cx-skill-card">
          <h4>Signature Command Skill (<kbd>Q</kbd>)</h4>
          <div class="cx-skill-name">✦ ${escapeHtml(person.skill.name)} <small>(${person.skill.cost || 100} CP)</small></div>
          <p>${escapeHtml(person.skill.desc || person.skill.quote || 'Triggers a decisive tactical fleet surge during battle.')}</p>
        </div>
      `
      : pAceBonus > 0
        ? `
          <div class="cx-dossier-card cx-skill-card">
            <h4>Fighter Ace Combat Specialty</h4>
            <div class="cx-skill-name">✈ +${Math.round(pAceBonus * 100)}% Carrier Air-Wing Power</div>
            <p>${escapeHtml(person.specialty || person.aceProfile?.specialty || 'Assign to any eligible Carrier or Flagship to dramatically outperform standard +5% Generic Pilots.')}</p>
          </div>
        `
        : '';

    const strengthsList = Array.isArray(person.strengths) && person.strengths.length > 0
      ? person.strengths.map((st) => `<span class="cx-badge cx-badge-cyan">✦ ${escapeHtml(st)}</span>`).join('')
      : '';

    const caps = ROSTER_CAPS || {};
    const finiteNote = `Finite Unique Roster: <strong>${all.length}</strong> named legends (<strong>${caps.uniqueAdmiralsTotal || 27}</strong> Admirals, <strong>${caps.uniqueAcesTotal || 12}</strong> Fighter Aces, <strong>${caps.researchers || 2}</strong> R&amp;D). Standard Generic Admirals &amp; Generic Pilots (+5% wing) are unlimited and strictly weaker.`;

    return `
      <div class="cx-encyclo-toolbar">
        <div class="cx-toolbar-left">
          <button id="btnToggleCodexOfficerList" class="mini-btn">${this.officerListCollapsed ? '☰ Show List' : '◀ Hide List'}</button>
          <div class="cx-filter-pills">${filterPills}</div>
        </div>
        <input id="codexOfficerSearch" class="cx-search" type="search" placeholder="Search admirals, aces, ranks..." value="${escapeHtml(this.officerSearch)}">
      </div>

      <div class="cx-finite-banner">
        <span>★ ${finiteNote}</span>
      </div>

      <div class="cx-encyclo-layout ${this.officerListCollapsed ? 'list-collapsed' : ''}">
        <aside class="cx-ship-list" id="codexOfficerList">${listHtml}</aside>

        <section class="cx-officer-page" id="codexOfficerDossier">
          <div class="cx-officer-portrait-col">
            <img id="codexOfficerHeroImg" class="cx-officer-hero-img ${this.officerShowCutin ? 'is-cutin' : ''}" src="${displayImgUrl}" alt="${escapeHtml(person.name)}" onerror="this.onerror=null;this.src='${portraitUrl}'">
            <div class="cx-officer-img-overlay">
              <span class="cx-badge" style="border-color:${fac.color};color:${fac.color};">${escapeHtml(fac.label)}</span>
              <div class="cx-stage-controls-inline">
                ${hasCutin ? `<button id="btnToggleOfficerCutin" class="cx-ctrl-btn ${this.officerShowCutin ? 'active' : ''}">${this.officerShowCutin ? '🖼 Portrait' : '🎬 Cut-In'}</button>` : ''}
                <button id="btnOfficerLightbox" class="cx-ctrl-btn">🔍 Zoom Full</button>
              </div>
            </div>
          </div>

          <div class="cx-officer-info-col">
            <div class="cx-page-topbar">
              <div class="cx-badge-row">
                <span class="cx-badge cx-badge-gold">★ ${escapeHtml(roleLabel)}</span>
                ${person.rank ? `<span class="cx-badge">${escapeHtml(person.rank)}</span>` : ''}
              </div>
              <div class="cx-nav-arrows">
                <button id="btnCodexPrevOfficer" class="mini-btn" ${filtered.length <= 1 ? 'disabled' : ''}>← Prev</button>
                <span class="cx-nav-counter">${filtered.length ? `${pIdx + 1}/${filtered.length}` : '0/0'}</span>
                <button id="btnCodexNextOfficer" class="mini-btn" ${filtered.length <= 1 ? 'disabled' : ''}>Next →</button>
              </div>
            </div>

            <div class="cx-off-headline">
              <div>
                <h3>${escapeHtml(person.name)}</h3>
                <p class="cx-summary">${escapeHtml(person.title || person.specialty || roleLabel)}</p>
              </div>
              <div class="cx-rating-pill" style="border-color:${rating.color};">
                <span class="cx-rating-lbl">STRENGTH</span>
                <strong style="color:${rating.color};">${rating.tier} · ${rating.score}</strong>
              </div>
            </div>

            ${person.quote ? `<blockquote class="cx-quote">“${escapeHtml(person.quote)}”</blockquote>` : ''}

            <div class="cx-dossier-card">
              <h4>Biographical Dossier</h4>
              <p>${escapeHtml(person.bio || person.specialty || 'Key named commander recorded in Eden Coalition Archives.')}</p>
              ${strengthsList ? `<div class="cx-badge-row" style="margin-top:6px;">${strengthsList}</div>` : ''}
            </div>

            <div class="cx-dossier-card">
              <h4>${person.stats ? 'Command Ratings' : 'Air-Wing Ratings'}</h4>
              ${statsHtml}
            </div>

            ${skillOrAceHtml}
            ${sigShipHtml}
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

    const lb = this.modal.querySelector('#codexLightbox');
    if (lb) {
      lb.addEventListener('click', (ev) => {
        if (ev.target === lb) {
          this.lightboxUrl = null;
          this.render();
        }
      });
      this.modal.querySelector('#btnCloseLightbox')?.addEventListener('click', () => {
        this.lightboxUrl = null;
        this.render();
      });
    }

    this.modal.querySelectorAll('[data-cx-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.cxTab;
        if (this.activeTab !== 'ships') this.stopLocalTurntable();
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.cxJump;
        if (this.activeTab !== 'ships') this.stopLocalTurntable();
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-filter-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = 'ships';
        this.classFilter = btn.dataset.cxFilterJump;
        this.searchQuery = '';
        this.shipArtZoom = 1;
        this.render();
      });
    });

    this.modal.querySelectorAll('[data-cx-inspect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = 'ships';
        this.classFilter = 'all';
        this.searchQuery = '';
        this.shipArtZoom = 1;
        this.selectedShipId = btn.dataset.cxInspect;
        this.render();
      });
    });

    if (this.activeTab === 'ships') {
      const filtered = this.getFilteredShips();
      this.modal.querySelector('#btnToggleCodexShipList')?.addEventListener('click', () => {
        this.shipListCollapsed = !this.shipListCollapsed;
        this.render();
      });
      this.modal.querySelectorAll('[data-cx-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.classFilter = btn.dataset.cxFilter;
          this.render();
        });
      });
      this.modal.querySelectorAll('[data-cx-view-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.shipViewMode = btn.dataset.cxViewMode;
          this.stopLocalTurntable();
          this.render();
        });
      });
      this.modal.querySelectorAll('[data-cx-art-zoom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.shipArtZoom = Number(btn.dataset.cxArtZoom) || 1;
          this.render();
        });
      });
      this.modal.querySelector('#btnShipLightbox')?.addEventListener('click', () => {
        const s = SHIP_TYPES[this.selectedShipId];
        if (!s) return;
        this.lightboxUrl = getShipCardArtUrl(s.id);
        this.lightboxTitle = `${s.name} (${s.code || s.id.toUpperCase()})`;
        this.render();
      });
      this.modal.querySelector('#btnCodexPrevShip')?.addEventListener('click', () => {
        if (filtered.length <= 1) return;
        const i = filtered.findIndex((s) => s.id === this.selectedShipId);
        this.selectedShipId = filtered[(i - 1 + filtered.length) % filtered.length].id;
        this.shipArtZoom = 1;
        this.render();
      });
      this.modal.querySelector('#btnCodexNextShip')?.addEventListener('click', () => {
        if (filtered.length <= 1) return;
        const i = filtered.findIndex((s) => s.id === this.selectedShipId);
        this.selectedShipId = filtered[(i + 1) % filtered.length].id;
        this.shipArtZoom = 1;
        this.render();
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
          this.shipArtZoom = 1;
          this.render();
        });
      });

      const ship = SHIP_TYPES[this.selectedShipId];
      const mount = this.modal.querySelector('#codexTurntableMount');
      if (ship && mount && (this.shipViewMode === '3d' || this.shipViewMode === 'split')) {
        if (this.turntableMount && this.turntableMount !== mount) stopShipTurntable(this.turntableMount);
        this.turntableMount = mount;
        this.turntableHandle = mountShipTurntable(mount, ship.id, ship.artKey, {
          interactive: true,
          zoom: true,
          initialZoom: this.shipViewMode === '3d' ? 1.15 : 1.0,
        });
        this.modal.querySelector('#btnShip3dZoomIn')?.addEventListener('click', () => {
          this.turntableHandle?.zoomBy?.(1.25);
        });
        this.modal.querySelector('#btnShip3dZoomOut')?.addEventListener('click', () => {
          this.turntableHandle?.zoomBy?.(0.8);
        });
        this.modal.querySelector('#btnShip3dReset')?.addEventListener('click', () => {
          this.turntableHandle?.resetView?.();
        });
      } else {
        this.stopLocalTurntable();
      }
    } else if (this.activeTab === 'officers') {
      const filtered = this.getFilteredOfficers();
      this.modal.querySelector('#btnToggleCodexOfficerList')?.addEventListener('click', () => {
        this.officerListCollapsed = !this.officerListCollapsed;
        this.render();
      });
      this.modal.querySelectorAll('[data-cx-off-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.officerFilter = btn.dataset.cxOffFilter;
          this.render();
        });
      });
      this.modal.querySelectorAll('[data-cx-officer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedOfficerId = btn.dataset.cxOfficer;
          this.officerShowCutin = false;
          this.render();
        });
      });
      this.modal.querySelector('#btnToggleOfficerCutin')?.addEventListener('click', () => {
        this.officerShowCutin = !this.officerShowCutin;
        this.render();
      });
      this.modal.querySelector('#btnOfficerLightbox')?.addEventListener('click', () => {
        const gender = this.lastState?.playerGender || 'male';
        const p = getSafeUniquePersonnel(gender).find((x) => x.id === this.selectedOfficerId);
        if (!p) return;
        this.lightboxUrl = this.officerShowCutin ? getCutinArtUrl(p.id, gender) : resolvePortraitSrc(p, 'generic_admiral');
        this.lightboxTitle = `${p.name} — ${getPersonRoleLabel(p)}`;
        this.render();
      });
      this.modal.querySelector('#btnCodexPrevOfficer')?.addEventListener('click', () => {
        if (filtered.length <= 1) return;
        const i = filtered.findIndex((p) => p.id === this.selectedOfficerId);
        this.selectedOfficerId = filtered[(i - 1 + filtered.length) % filtered.length].id;
        this.officerShowCutin = false;
        this.render();
      });
      this.modal.querySelector('#btnCodexNextOfficer')?.addEventListener('click', () => {
        if (filtered.length <= 1) return;
        const i = filtered.findIndex((p) => p.id === this.selectedOfficerId);
        this.selectedOfficerId = filtered[(i + 1) % filtered.length].id;
        this.officerShowCutin = false;
        this.render();
      });
      const searchEl = this.modal.querySelector('#codexOfficerSearch');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          const cursorPos = searchEl.selectionStart;
          this.officerSearch = searchEl.value;
          this.render();
          const nextSearch = this.modal.querySelector('#codexOfficerSearch');
          if (nextSearch) {
            nextSearch.focus();
            try { nextSearch.setSelectionRange(cursorPos, cursorPos); } catch {}
          }
        });
      }
    }
  }
}
