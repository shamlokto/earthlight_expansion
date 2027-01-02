// Earthlight: Galactic Chronicles — Zoomable & Pannable 28-Node 5-Branch Tech Tree Modal
// Renders all 5 doctrinal branches (Capital, Energy, Carrier, Logistics, Command) × 6 columns
// with glowing SVG Bezier conduits, lane jump pills, wheel/button zoom, drag pan, and live 3D Ship Preview.
import { SHIP_TYPES, TECH_BRANCH_META, TECH_MAP, TECH_TREE } from './roster.js';
import { getPortraitUrl, getShipCardArtUrl, getShipPreviewDataUrl, getTechArtUrl } from './art_bridge.js';
import { mountShipTurntable, stopShipTurntable } from './ship_models3d.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const BRANCH_ORDER = ['capital', 'energy', 'carrier', 'logistics', 'command'];

// Stage geometry for 6 columns × 5 horizontal branch lanes
const STAGE_W = 1360;
const STAGE_H = 738;
const COL_X = [125, 338, 551, 764, 977, 1190];
const ROW_Y = [108, 240, 372, 504, 636];
const NODE_W = 186;
const NODE_H = 82;

const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.55;

function nodePos(t) {
  const col = t.col ?? Math.max(0, Math.min(5, (t.tier || 1) - 1));
  const row = t.row ?? (BRANCH_ORDER.indexOf(t.branch) >= 0 ? BRANCH_ORDER.indexOf(t.branch) : 0);
  return {
    x: COL_X[col] ?? COL_X[0],
    y: ROW_Y[row] ?? ROW_Y[0],
  };
}

export class TechTreeView {
  constructor(modalEl, handlers) {
    this.modal = modalEl;
    this.handlers = handlers; // { onStartResearch, onInspectShip, onClose }
    this.selectedTechId = TECH_TREE[0]?.id || 'kai_hull_refit';
    this.selectedShipId = null;
    this.isOpen = false;
    this.lastState = null;
    this.turntableMount = null;
    this.turntableHandle = null;

    // Interactive graph camera
    this.zoom = 0.85;
    this.panX = 0;
    this.panY = 0;
    this.dragState = null;
    this.suppressNodeClick = false;
    this.activeBranchJump = null;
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
    this.fitView();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modal.classList.add('hidden');
    if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
      this.turntableHandle = null;
    }
    this.handlers.onClose?.();
  }

  clampPan() {
    const vp = this.modal.querySelector('#ttViewport');
    const vw = vp?.clientWidth || 900;
    const vh = vp?.clientHeight || 560;
    const sw = STAGE_W * this.zoom;
    const sh = STAGE_H * this.zoom;
    const padX = Math.max(120, vw * 0.25);
    const padY = Math.max(100, vh * 0.25);
    const minX = Math.min(padX, vw - sw - padX);
    const maxX = Math.max(0, (vw - sw) * 0.5 + padX);
    const minY = Math.min(padY, vh - sh - padY);
    const maxY = Math.max(0, (vh - sh) * 0.5 + padY);
    if (sw <= vw - 24) {
      this.panX = (vw - sw) * 0.5;
    } else {
      this.panX = Math.max(minX, Math.min(maxX, this.panX));
    }
    if (sh <= vh - 24) {
      this.panY = (vh - sh) * 0.5;
    } else {
      this.panY = Math.max(minY, Math.min(maxY, this.panY));
    }
  }

  applyTransform() {
    const stage = this.modal.querySelector('#ttGraphStage');
    const lbl = this.modal.querySelector('#ttZoomLabel');
    if (stage) {
      this.clampPan();
      stage.style.transform = `translate(${this.panX.toFixed(1)}px, ${this.panY.toFixed(1)}px) scale(${this.zoom.toFixed(3)})`;
    }
    if (lbl) lbl.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  fitView() {
    const vp = this.modal.querySelector('#ttViewport');
    const vw = Math.max(320, vp?.clientWidth || 920);
    const vh = Math.max(260, vp?.clientHeight || 580);
    const fitZ = Math.min((vw - 24) / STAGE_W, (vh - 20) / STAGE_H);
    this.zoom = Math.max(MIN_ZOOM, Math.min(1.05, fitZ));
    this.panX = (vw - STAGE_W * this.zoom) * 0.5;
    this.panY = (vh - STAGE_H * this.zoom) * 0.5;
    this.applyTransform();
  }

  zoomAt(factor, clientX = null, clientY = null) {
    const vp = this.modal.querySelector('#ttViewport');
    const oldZ = this.zoom;
    const nextZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZ * factor));
    if (Math.abs(nextZ - oldZ) < 0.001) return;

    if (vp && clientX != null && clientY != null) {
      const r = vp.getBoundingClientRect();
      const vx = clientX - r.left;
      const vy = clientY - r.top;
      const sx = (vx - this.panX) / oldZ;
      const sy = (vy - this.panY) / oldZ;
      this.zoom = nextZ;
      this.panX = vx - sx * nextZ;
      this.panY = vy - sy * nextZ;
    } else if (vp) {
      const vx = vp.clientWidth * 0.5;
      const vy = vp.clientHeight * 0.5;
      const sx = (vx - this.panX) / oldZ;
      const sy = (vy - this.panY) / oldZ;
      this.zoom = nextZ;
      this.panX = vx - sx * nextZ;
      this.panY = vy - sy * nextZ;
    } else {
      this.zoom = nextZ;
    }
    this.applyTransform();
  }

  jumpToLane(branchId) {
    const rowIdx = BRANCH_ORDER.indexOf(branchId);
    if (rowIdx < 0) return;
    this.activeBranchJump = branchId;
    const vp = this.modal.querySelector('#ttViewport');
    if (!vp) return;
    this.zoom = Math.max(this.zoom, 0.92);
    this.panX = 16;
    const laneCenterY = ROW_Y[rowIdx];
    this.panY = vp.clientHeight * 0.5 - laneCenterY * this.zoom;
    this.applyTransform();
    this.modal.querySelectorAll('[data-tt-lane]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ttLane === branchId);
    });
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
      for (const reqId of (child.req || [])) {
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

    // Build 5 branch lane bands using TECH_BRANCH_META
    const laneBandsHtml = BRANCH_ORDER.map((bid, rowIdx) => {
      const meta = TECH_BRANCH_META?.[bid] || { label: bid.toUpperCase(), color: '#52d6ff', icon: '◈' };
      const top = ROW_Y[rowIdx] - 68;
      const countInBranch = TECH_TREE.filter((t) => (t.branch || 'capital') === bid).length;
      const doneInBranch = TECH_TREE.filter((t) => (t.branch || 'capital') === bid && unlockedSet.has(t.id)).length;
      return `
        <div class="tt-lane-band" style="top:${top}px; height:120px; border-color:${meta.color}44;">
          <span class="tt-lane-label" style="color:${meta.color}">${meta.icon || '◈'} ${escapeHtml(meta.label)} <small>(${doneInBranch}/${countInBranch})</small></span>
        </div>
      `;
    }).join('');

    // Lane jump pills for toolbar
    const laneJumpHtml = BRANCH_ORDER.map((bid) => {
      const meta = TECH_BRANCH_META?.[bid] || { label: bid, color: '#52d6ff', icon: '◈' };
      return `<button class="tt-lane-pill ${this.activeBranchJump === bid ? 'active' : ''}" data-tt-lane="${bid}" style="--lane-c:${meta.color};">${meta.icon || ''} ${escapeHtml(meta.label.split(' ')[0])}</button>`;
    }).join('');

    // Build all 28 interactive tech nodes
    const nodesHtml = TECH_TREE.map((t) => {
      const pos = nodePos(t);
      const unlocked = unlockedSet.has(t.id);
      const active = activeId === t.id;
      const reqsMet = (t.req || []).every((r) => unlockedSet.has(r));
      const ruessOk = !t.requiresRuess || state.ruessUnlocked;
      const avail = !unlocked && !active && reqsMet && ruessOk;
      const pct = active ? Math.min(100, Math.round((state.research.progress / t.cost) * 100)) : (unlocked ? 100 : 0);
      const stateCls = unlocked ? 'is-done' : (active ? 'is-active' : (avail ? 'is-avail' : 'is-locked'));
      const selCls = t.id === this.selectedTechId ? 'is-selected' : '';
      const branchMeta = TECH_BRANCH_META?.[t.branch] || { color: '#52d6ff' };
      const badge = unlocked
        ? 'DONE'
        : active
          ? `${pct}%`
          : (t.requiresRuess && !state.ruessUnlocked ? 'RUESS' : `${t.cost} RP`);

      return `
        <button class="tt-node ${stateCls} ${selCls} branch-${escapeHtml(t.branch || 'capital')}"
          data-tt-node="${escapeHtml(t.id)}"
          style="left:${pos.x - NODE_W / 2}px; top:${pos.y - NODE_H / 2}px; width:${NODE_W}px; height:${NODE_H}px; --node-accent:${branchMeta.color};">
          <div class="tt-node-flex">
            <img class="tt-node-art" src="${getTechArtUrl(t.id)}" alt="" onerror="this.onerror=null;this.src='art/fleet/tech/kai_hull_refit.webp'">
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

    // Inspector panel
    const sel = TECH_MAP[this.selectedTechId] || TECH_TREE[0];
    const selMeta = TECH_BRANCH_META?.[sel.branch] || { label: sel.branch || '', color: '#52d6ff', icon: '◈' };
    const selUnlocked = unlockedSet.has(sel.id);
    const selActive = activeId === sel.id;
    const selReqsMet = (sel.req || []).every((r) => unlockedSet.has(r));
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
            <img class="tt-caption-art" src="${getShipCardArtUrl(previewShip?.id)}" alt="${escapeHtml(previewShip?.name || '')}" onerror="this.onerror=null;this.src='${getShipPreviewDataUrl(previewShip?.artKey)}'">
            <div>
              <strong>${escapeHtml(previewShip?.name || '')}</strong>
              <span>${escapeHtml((previewShip?.class || '').toUpperCase())} · HP ${previewShip?.hp || 0} · ATK ${previewShip?.atk || 0} · RNG ${previewShip?.range || 0}</span>
            </div>
          </div>
          <button id="btnTtInspectDossier" class="mini-btn tt-dossier-btn" data-tt-dossier="${escapeHtml(previewShip?.id || '')}">📖 Open Ship Page</button>
        </div>
      `
      : `
        <div class="tt-doctrine-card">
          <img class="tt-doc-art" src="${getTechArtUrl(sel.id)}" alt="${escapeHtml(sel.name)}" onerror="this.onerror=null;this.src='art/fleet/tech/kai_hull_refit.webp'">
          <div>
            <strong>${escapeHtml(selMeta.label)} Breakthrough</strong>
            <p>${escapeHtml(sel.effectText)}</p>
          </div>
        </div>
      `;

    this.modal.innerHTML = `
      <div class="tt-shell">
        <header class="tt-header">
          <div class="tt-brand">
            <span class="eyebrow">EDEN COALITION · IMPERIAL R&amp;D DIRECTORATE · ${unlockedSet.size}/${TECH_TREE.length} RESEARCHED</span>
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
                <small>${state.ruessUnlocked ? '✓ 1.65× · Tier 5 Apex' : 'Locked (Turn 4+ Event)'}</small>
              </div>
            </div>
            <div class="tt-rp-pill">
              <span>OUTPUT</span>
              <strong>+${rpPerTurn} RP/t</strong>
            </div>
            <button id="btnCloseTechTree" class="secondary-btn compact-btn">✕ Close (T)</button>
          </div>
        </header>

        <div class="tt-toolbar">
          <div class="tt-lane-jumps">${laneJumpHtml}</div>
          <div class="tt-zoom-bar">
            <span class="tt-hint">Drag to pan · Scroll to zoom</span>
            <button id="btnTtZoomOut" class="mini-btn" title="Zoom Out Tech Tree">−</button>
            <span id="ttZoomLabel" class="map-z-lbl">${Math.round(this.zoom * 100)}%</span>
            <button id="btnTtZoomIn" class="mini-btn" title="Zoom In Tech Tree">+</button>
            <button id="btnTtZoomFit" class="mini-btn" title="Fit All 28 Nodes">Fit</button>
          </div>
        </div>

        <div class="tt-body">
          <div class="tt-viewport" id="ttViewport">
            <div class="tt-graph-stage" id="ttGraphStage" style="width:${STAGE_W}px; height:${STAGE_H}px;">
              ${laneBandsHtml}
              <svg class="tt-svg" width="${STAGE_W}" height="${STAGE_H}" viewBox="0 0 ${STAGE_W} ${STAGE_H}">
                ${conduits.join('')}
              </svg>
              <div class="tt-tier-labels">
                <span style="left:${COL_X[0]}px">TIER I</span>
                <span style="left:${COL_X[1]}px">TIER II</span>
                <span style="left:${COL_X[2]}px">TIER II–III</span>
                <span style="left:${COL_X[3]}px">TIER III–IV</span>
                <span style="left:${COL_X[4]}px">TIER IV–V</span>
                <span style="left:${COL_X[5]}px">TIER V · APEX</span>
              </div>
              ${nodesHtml}
            </div>
          </div>

          <aside class="tt-inspector">
            <div class="tt-ins-top">
              <span class="rank-pill" style="border-color:${selMeta.color}88;color:${selMeta.color};">TIER ${sel.tier} · ${escapeHtml((sel.branch || '').toUpperCase())}</span>
              <span class="tt-ins-cost">${sel.cost} RP</span>
            </div>
            <h3>${sel.icon || selMeta.icon || '◈'} ${escapeHtml(sel.name)}</h3>
            <p class="tt-ins-desc">${escapeHtml(sel.effectText)}</p>

            <div class="tt-ins-reqs">
              <div><strong>Prerequisites:</strong> ${(sel.req || []).length ? sel.req.map((r) => {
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
    this.modal.querySelector('#btnTtZoomOut')?.addEventListener('click', () => this.zoomAt(0.84));
    this.modal.querySelector('#btnTtZoomIn')?.addEventListener('click', () => this.zoomAt(1.18));
    this.modal.querySelector('#btnTtZoomFit')?.addEventListener('click', () => this.fitView());
    this.modal.querySelectorAll('[data-tt-lane]').forEach((btn) => {
      btn.addEventListener('click', () => this.jumpToLane(btn.dataset.ttLane));
    });

    this.modal.querySelectorAll('[data-tt-node]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        if (this.suppressNodeClick) {
          ev.preventDefault();
          return;
        }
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

    // Wire pan/zoom viewport interactions
    const vp = this.modal.querySelector('#ttViewport');
    if (vp) {
      vp.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        if (ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) >= Math.abs(ev.deltaX)) {
          const factor = ev.deltaY < 0 ? 1.12 : 0.89;
          this.zoomAt(factor, ev.clientX, ev.clientY);
        } else {
          this.panX -= ev.deltaX;
          this.panY -= ev.deltaY;
          this.applyTransform();
        }
      }, { passive: false });

      vp.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        this.dragState = {
          sx: ev.clientX,
          sy: ev.clientY,
          lastX: ev.clientX,
          lastY: ev.clientY,
          moved: false,
        };
        this.suppressNodeClick = false;
      });
      vp.addEventListener('pointermove', (ev) => {
        if (!this.dragState) return;
        const dx = ev.clientX - this.dragState.lastX;
        const dy = ev.clientY - this.dragState.lastY;
        if (Math.hypot(ev.clientX - this.dragState.sx, ev.clientY - this.dragState.sy) > 5) {
          this.dragState.moved = true;
          this.suppressNodeClick = true;
          vp.classList.add('is-dragging');
        }
        if (this.dragState.moved) {
          this.panX += dx;
          this.panY += dy;
          this.applyTransform();
        }
        this.dragState.lastX = ev.clientX;
        this.dragState.lastY = ev.clientY;
      });
      const endDrag = () => {
        if (!this.dragState) return;
        this.dragState = null;
        vp.classList.remove('is-dragging');
        if (this.suppressNodeClick) {
          setTimeout(() => { this.suppressNodeClick = false; }, 60);
        }
      };
      vp.addEventListener('pointerup', endDrag);
      vp.addEventListener('pointercancel', endDrag);
      vp.addEventListener('pointerleave', endDrag);
    }

    this.applyTransform();

    // Mount live 3D Ship Turntable Preview if tech unlocks a ship
    if (previewShip) {
      const mount = this.modal.querySelector('#ttTurntableMount');
      if (mount) {
        this.turntableMount = mount;
        this.turntableHandle = mountShipTurntable(mount, previewShip.id, previewShip.artKey, { interactive: true, zoom: true });
      }
    } else if (this.turntableMount) {
      stopShipTurntable(this.turntableMount);
      this.turntableMount = null;
      this.turntableHandle = null;
    }
  }
}
