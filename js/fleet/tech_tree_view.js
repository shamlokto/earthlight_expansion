// Earthlight: Galactic Chronicles — Dedicated Full-Screen Visual Branching Tech Tree Modal
// Renders a Stellaris / RTK8-style doctrinal tech graph with glowing SVG Bezier conduits
// and an inspector panel featuring a live rotating 3D Ship Turntable Preview.
import { SHIP_TYPES, TECH_MAP, TECH_TREE } from './roster.js';
import { getPortraitUrl, getShipCardArtUrl, getTechArtUrl } from './art_bridge.js';
import { mountShipTurntable, stopShipTurntable } from './ship_models3d.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const LANE_META = [
  { id: 'capital', label: 'CAPITAL HULLS & ENERGY', color: '#52d6ff', rowStart: 0, rowSpan: 2 },
  { id: 'carrier', label: 'CARRIER & ACE WARFARE', color: '#c48bff', rowStart: 2, rowSpan: 1 },
  { id: 'logistics', label: 'LOGISTICS & SHIPYARDS', color: '#4ce69e', rowStart: 3, rowSpan: 1 },
];

// Graph coordinates inside the 860 x 520 SVG canvas
const COL_X = [110, 330, 540, 745];
const ROW_Y = [90, 200, 320, 440];
const NODE_W = 176;
const NODE_H = 82;

function nodePos(t) {
  return {
    x: COL_X[t.col ?? Math.max(0, (t.tier || 1) - 1)] ?? 110,
    y: ROW_Y[t.row ?? 0] ?? 90,
  };
}

export class TechTreeView {
  constructor(modalEl, handlers) {
    this.modal = modalEl;
    this.handlers = handlers; // { onStartResearch, onClose }
    this.selectedTechId = TECH_TREE[0].id;
    this.selectedShipId = null;
    this.isOpen = false;
    this.lastState = null;
    this.turntableMount = null;
  }

  open(state, focusTechId = null) {
    this.lastState = state;
    if (focusTechId && TECH_MAP[focusTechId]) {
      this.selectedTechId = focusTechId;
    } else if (state?.research?.activeTechId) {
      this.selectedTechId = state.research.activeTechId;
    }
    this.selectedShipId = null;
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.render(state);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modal.classList.add('hidden');
    if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
    }
    this.handlers.onClose?.();
  }

  render(state) {
    this.lastState = state;
    if (!this.isOpen || !state) return;

    const edenCount = Object.values(state.sectors).filter((s) => s.owner === 'eden').length;
    const rpPerTurn = Math.round((28 + edenCount * 4 + (state.officers.tika ? 10 : 0)) * (state.ruessUnlocked ? 1.65 : 1.0));
    const unlockedSet = new Set(state.research.unlocked || []);
    const activeId = state.research.activeTechId;

    // Build SVG Bezier conduit paths connecting prerequisites -> children
    const conduits = [];
    for (const child of TECH_TREE) {
      const dst = nodePos(child);
      for (const reqId of child.req) {
        const parent = TECH_MAP[reqId];
        if (!parent) continue;
        const src = nodePos(parent);
        const x1 = src.x + NODE_W / 2;
        const y1 = src.y;
        const x2 = dst.x - NODE_W / 2;
        const y2 = dst.y;
        const cx = (x1 + x2) * 0.5;
        const isUnlocked = unlockedSet.has(reqId) && unlockedSet.has(child.id);
        const isActive = unlockedSet.has(reqId) && activeId === child.id;
        const isReady = unlockedSet.has(reqId) && (!child.requiresRuess || state.ruessUnlocked);
        const cls = isUnlocked ? 'conduit-done' : (isActive ? 'conduit-active' : (isReady ? 'conduit-ready' : 'conduit-locked'));
        conduits.push(`<path class="tt-conduit ${cls}" d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" />`);
      }
    }

    // Build interactive nodes
    const nodesHtml = TECH_TREE.map((t) => {
      const pos = nodePos(t);
      const unlocked = unlockedSet.has(t.id);
      const active = activeId === t.id;
      const reqsMet = t.req.every((r) => unlockedSet.has(r));
      const ruessOk = !t.requiresRuess || state.ruessUnlocked;
      const avail = !unlocked && !active && reqsMet && ruessOk;
      const pct = active ? Math.min(100, Math.round((state.research.progress / t.cost) * 100)) : (unlocked ? 100 : 0);
      const stateCls = unlocked ? 'is-done' : (active ? 'is-active' : (avail ? 'is-avail' : 'is-locked'));
      const selCls = t.id === this.selectedTechId ? 'is-selected' : '';
      const badge = unlocked
        ? 'UNLOCKED'
        : active
          ? `${pct}%`
          : (t.requiresRuess && !state.ruessUnlocked ? 'RUESS REQ' : `${t.cost} RP`);

      return `
        <button class="tt-node ${stateCls} ${selCls} branch-${escapeHtml(t.branch || 'capital')}"
          data-tt-node="${escapeHtml(t.id)}"
          style="left:${pos.x - NODE_W / 2}px; top:${pos.y - NODE_H / 2}px; width:${NODE_W}px; height:${NODE_H}px;">
          <div class="tt-node-flex">
            <img class="tt-node-art" src="${getTechArtUrl(t.id)}" alt="">
            <div class="tt-node-content">
              <div class="tt-node-top">
                <span class="tt-node-tier">T${t.tier}</span>
                <span class="tt-node-badge">${escapeHtml(badge)}</span>
              </div>
              <div class="tt-node-title">${escapeHtml(t.name)}</div>
              <div class="tt-node-bar"><i style="width:${pct}%"></i></div>
            </div>
          </div>
        </button>
      `;
    }).join('');

    // Lane header bands
    const laneBandsHtml = LANE_META.map((ln) => {
      const top = ln.rowStart === 0 ? 28 : (ln.rowStart === 2 ? 260 : 382);
      const h = ln.rowSpan === 2 ? 222 : 112;
      return `
        <div class="tt-lane-band" style="top:${top}px; height:${h}px; border-color:${ln.color}33;">
          <span class="tt-lane-label" style="color:${ln.color}">${escapeHtml(ln.label)}</span>
        </div>
      `;
    }).join('');

    // Inspector panel
    const sel = TECH_MAP[this.selectedTechId] || TECH_TREE[0];
    const selUnlocked = unlockedSet.has(sel.id);
    const selActive = activeId === sel.id;
    const selReqsMet = sel.req.every((r) => unlockedSet.has(r));
    const selRuessOk = !sel.requiresRuess || state.ruessUnlocked;
    const canStart = !selUnlocked && !selActive && selReqsMet && selRuessOk;

    const unlockShips = sel.unlocksShips || [];
    const previewShipId = (this.selectedShipId && unlockShips.includes(this.selectedShipId))
      ? this.selectedShipId
      : (unlockShips[0] || null);
    const previewShip = previewShipId ? SHIP_TYPES[previewShipId] : null;

    const shipPillsHtml = unlockShips.length > 0
      ? `
        <div class="tt-ship-pills">
          ${unlockShips.map((sid) => {
            const st = SHIP_TYPES[sid];
            return `<button class="mini-btn ${sid === previewShipId ? 'active-pill' : ''}" data-tt-ship="${escapeHtml(sid)}">${escapeHtml(st?.name || sid)}</button>`;
          }).join('')}
        </div>
        <div class="tt-turntable-box">
          <div id="ttTurntableMount" class="tt-turntable-mount"></div>
          <div class="tt-turntable-caption">
            <img class="tt-caption-art" src="${getShipCardArtUrl(previewShip?.id)}" alt="${escapeHtml(previewShip?.name || '')}">
            <div>
              <strong>${escapeHtml(previewShip?.name || '')}</strong>
              <span>${escapeHtml((previewShip?.class || '').toUpperCase())} · HP ${previewShip?.hp || 0} · ATK ${previewShip?.atk || 0} · RNG ${previewShip?.range || 0}</span>
            </div>
          </div>
          <button id="btnTtInspectDossier" class="mini-btn tt-dossier-btn" data-tt-dossier="${escapeHtml(previewShip?.id || '')}">📖 Inspect Dossier</button>
        </div>
      `
      : `
        <div class="tt-doctrine-card">
          <img class="tt-doc-art" src="${getTechArtUrl(sel.id)}" alt="${escapeHtml(sel.name)}">
          <div>
            <strong>Fleet-Wide Doctrine Breakthrough</strong>
            <p>${escapeHtml(sel.effectText)}</p>
          </div>
        </div>
      `;

    this.modal.innerHTML = `
      <div class="tt-shell">
        <header class="tt-header">
          <div class="tt-brand">
            <span class="eyebrow">EDEN COALITION · IMPERIAL R&amp;D DIRECTORATE</span>
            <h2>DOCTRINAL TECHNOLOGY TREE</h2>
          </div>
          <div class="tt-director-strip">
            <div class="tt-dir-chip">
              <img src="${getPortraitUrl('tika')}" alt="Tika Brandt">
              <div><strong>Tika Brandt</strong><small>Lead Engineer</small></div>
            </div>
            <div class="tt-dir-chip ${state.ruessUnlocked ? 'is-unlocked' : 'is-locked'}">
              <img src="${getPortraitUrl('ruess')}" alt="Prof. Hal Ruess">
              <div>
                <strong>Prof. Hal Ruess</strong>
                <small>${state.ruessUnlocked ? '✓ 1.65× Speed · Tier 3 Active' : 'Locked (Turn 4+ Event)'}</small>
              </div>
            </div>
            <div class="tt-rp-pill">
              <span>OUTPUT</span>
              <strong>+${rpPerTurn} RP/t</strong>
            </div>
            <button id="btnCloseTechTree" class="secondary-btn compact-btn">✕ Close (T)</button>
          </div>
        </header>

        <div class="tt-body">
          <div class="tt-graph-scroll">
            <div class="tt-graph-stage" style="width:860px; height:520px;">
              ${laneBandsHtml}
              <svg class="tt-svg" width="860" height="520" viewBox="0 0 860 520">
                ${conduits.join('')}
              </svg>
              <div class="tt-tier-labels">
                <span style="left:${COL_X[0]}px">TIER I · FOUNDATION</span>
                <span style="left:${COL_X[1]}px">TIER II · DOCTRINE</span>
                <span style="left:${COL_X[2]}px">TIER II · EXPANSION</span>
                <span style="left:${COL_X[3]}px">TIER III · APEX (RUESS)</span>
              </div>
              ${nodesHtml}
            </div>
          </div>

          <aside class="tt-inspector">
            <div class="tt-ins-top">
              <span class="rank-pill">TIER ${sel.tier} · ${escapeHtml((sel.branch || '').toUpperCase())}</span>
              <span class="tt-ins-cost">${sel.cost} RP</span>
            </div>
            <h3>${sel.icon || '◈'} ${escapeHtml(sel.name)}</h3>
            <p class="tt-ins-desc">${escapeHtml(sel.effectText)}</p>

            <div class="tt-ins-reqs">
              <div><strong>Prerequisites:</strong> ${sel.req.length ? sel.req.map((r) => {
                const ok = unlockedSet.has(r);
                return `<span class="${ok ? 'req-ok' : 'req-no'}">${ok ? '✓' : '○'} ${escapeHtml(TECH_MAP[r]?.name || r)}</span>`;
              }).join(' ') : '<span class="req-ok">✓ None (Available Turn 1)</span>'}</div>
              ${sel.requiresRuess ? `<div><strong>Trump Card Researcher:</strong> <span class="${state.ruessUnlocked ? 'req-ok' : 'req-no'}">${state.ruessUnlocked ? '✓ Prof. Hal Ruess Active' : '🔒 Requires Prof. Hal Ruess Unlock'}</span></div>` : ''}
            </div>

            ${shipPillsHtml}

            <div class="tt-ins-actions">
              ${selUnlocked
                ? '<div class="done-pill tt-big-pill">✓ TECHNOLOGY UNLOCKED</div>'
                : selActive
                  ? `<div class="active-pill tt-big-pill">RESEARCHING · ${state.research.progress}/${sel.cost} RP</div>`
                  : `<button id="btnTtStartResearch" class="primary-btn" ${canStart ? '' : 'disabled'}>START RESEARCH (${sel.cost} RP)</button>`}
            </div>
          </aside>
        </div>
      </div>
    `;

    // Wire events
    this.modal.querySelector('#btnCloseTechTree')?.addEventListener('click', () => this.close());
    this.modal.querySelectorAll('[data-tt-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTechId = btn.dataset.ttNode;
        this.selectedShipId = null;
        this.render(this.lastState);
      });
    });
    this.modal.querySelectorAll('[data-tt-ship]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedShipId = btn.dataset.ttShip;
        this.render(this.lastState);
      });
    });
    this.modal.querySelector('#btnTtStartResearch')?.addEventListener('click', () => {
      this.handlers.onStartResearch?.(sel.id);
    });
    this.modal.querySelector('#btnTtInspectDossier')?.addEventListener('click', () => {
      if (previewShip) this.handlers.onInspectShip?.(previewShip.id);
    });

    // Mount live 3D Ship Turntable Preview if tech unlocks a ship
    if (previewShip) {
      const mount = this.modal.querySelector('#ttTurntableMount');
      if (mount) {
        this.turntableMount = mount;
        mountShipTurntable(mount, previewShip.id, previewShip.artKey, { interactive: true, zoom: true });
      }
    } else if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
    }
  }
}
