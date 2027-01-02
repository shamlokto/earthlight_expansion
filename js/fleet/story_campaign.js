// Earthlight: Galactic Chronicles — 7-Chapter Interactive Visual-Novel Storyline Engine
// Reuses Sato's Harvest scene artwork (art/farm/scenes/*.webp) & character portraits.
import { getPortraitUrl } from './art_bridge.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const STORY_CHAPTERS = [
  {
    id: 'ch1_ashes',
    num: 1,
    title: 'Ashes of the Escape',
    subtitle: 'Dr. Vane’s Legacy & the Birth of Queen Vespera',
    backdrop: 'art/farm/scenes/intro1.webp',
    lines: [
      { speaker: 'Retired General', role: 'Commander-in-Chief Emeritus', portrait: 'general',
        text: 'When Dr. Vane fled Earth’s ruins, we thought the war had ended. We were wrong. Alone in the deep dark with his biological specimens, Vane grew lonely — and created an heir.' },
      { speaker: 'Queen Vespera', role: 'Sovereign of New Arcadia', portrait: 'proc_vespera',
        text: 'He wanted a daughter to keep him company while the stars turned cold. Instead, he made something smarter than him… and far less forgiving.' },
      { speaker: 'General Rell', role: 'First Fleet Commander', portrait: 'rell',
        text: 'She killed Vane, seized our sister colony New Arcadia, and now rules enslaved human worlds. Worse, her envoys tempt ambitious Coalition captains with wealth and fiefdoms.' },
      { speaker: 'Commander Moth', role: 'Ace Pilot & Destroyer Lead', portrait: 'moth',
        text: 'My destroyers and Kai wings are fueled and itching to fly. Give me an opening around Titan Gate Fortress, Commander, and I’ll slice straight through her flank!' },
      { speaker: 'Commander Sato', role: 'Eden Logistics & Supply', portrait: 'sato',
        text: 'And remember — Eden Prime, Willowfall, and the crews rebuilding Planet Earth are counting on us. Keep our granaries full and our pilots trained before sorting carriers.' },
    ],
    choices: [
      { id: 'vanguard', label: 'Reinforce the Vanguard Fleet (+120 Minerals, +40 Cr)', rewards: { minerals: 120, credits: 40 } },
      { id: 'granaries', label: 'Back Sato’s Supply Granaries (+150 Food, +10 Sato Bond)', rewards: { food: 150, satoBond: 10 } },
    ],
  },
  {
    id: 'ch2_earth',
    num: 2,
    title: 'Blue Shoots on Earth',
    subtitle: 'The Rebuilding of the Old World',
    backdrop: 'art/farm/scenes/descent.webp',
    lines: [
      { speaker: 'Tobias Venn', role: 'Earth Restoration Engineer', portrait: 'venn',
        text: 'Look down through the orbital mist, Commander! Where Ashfall once choked every basin, Mira’s seed vaults are finally taking root. Green shoots along the old canal!' },
      { speaker: 'Warden Ilse Marrow', role: 'Warden of Willowfall', portrait: 'marrow',
        text: 'If we get the Orbital Elevator running again, Earth won’t just be a memory we defend — she’ll feed our fleets and launch dreadnoughts from deep-gravity drydocks.' },
      { speaker: 'Dr. Haruto Mori', role: 'Fleet Medical Director', portrait: 'mori',
        text: 'Air quality is climbing fast. Every terraforming convoy we escort down gives our returning crews hope that there’s a home worth surviving for.' },
    ],
    choices: [
      { id: 'terraform', label: 'Dispatch Terraforming Convoys (+15% Earth Rebuild, +40 Food)', rewards: { earthProgress: 15, food: 40 } },
      { id: 'salvage', label: 'Salvage Pre-Collapse Alloys (+180 Minerals, +45 RP)', rewards: { minerals: 180, rp: 45 } },
    ],
  },
  {
    id: 'ch3_belt',
    num: 3,
    title: 'Crossroads of Freeport-7',
    subtitle: 'Archon Moraine & the Southern Flank',
    backdrop: 'art/farm/scenes/upperdeck.webp',
    lines: [
      { speaker: 'Archon Moraine', role: 'Free Belt Syndicate Sovereign', portrait: 'moraine',
        text: 'Eden sends fleets through the front gate while Vespera stares down the barrel. Smart commanders know the southern Belt bypasses Titan Gate altogether — for a price.' },
      { speaker: 'Vesna Kade', role: 'Radio Willowfall Envoy', portrait: 'vesna',
        text: 'I intercepted Chimera broadcast beacons hiding inside Freeport’s relay noise. Vespera isn’t just buying ships — she’s broadcasting honey-trap promises to our border captains.' },
      { speaker: 'Constable Aldo Fenn', role: 'Counter-Espionage Chief', portrait: 'fenn',
        text: 'Give me the clearance, Commander. Either we buy Moraine’s goodwill and turn the flank corridor green, or I trace every whisper back to its source.' },
    ],
    choices: [
      { id: 'trade', label: 'Sign Trade Overture (+18 Syndicate Rel, +120 Cr)', rewards: { syndicateRel: 18, credits: 120 } },
      { id: 'intel', label: 'Fund Fenn’s Counter-Intel (+2 CI Turns, +8 Loyalty All)', rewards: { counterIntel: 2, loyaltyAll: 8 } },
    ],
  },
  {
    id: 'ch4_ruess',
    num: 4,
    title: 'The Vault of Hal Ruess',
    subtitle: 'The Master Architect Returns',
    backdrop: 'art/farm/scenes/shop_workshop.webp',
    lines: [
      { speaker: 'Tika Brandt', role: 'Chief Fleet R&D Engineer', portrait: 'tika',
        text: 'Yui and I broke the seal on Ceres Belt’s deep vault. The schematics inside… it’s not just a faster frigate. It’s the Sovereign Celestial Kai blueprint!' },
      { speaker: 'Yui Hoshino', role: 'Lantern Ring Archivist', portrait: 'yui',
        text: 'Only one signature encrypts the Aegis lattice math. Professor Ruess left it waiting for the day Eden truly needed a miracle.' },
      { speaker: 'Prof. Hal Ruess', role: 'Director of Apex R&D', portrait: 'ruess',
        text: 'Hmph. I retired to drink tea and complain about Tika’s weld seams — not watch some deep-space chimera terrorize Willowfall. Clear a bench. Let’s build Hyperion Kai.' },
    ],
    choices: [
      { id: 'hyperion', label: 'Fast-Track Apex Prototype (+80 RP, +90 Cr)', rewards: { rp: 80, credits: 90 } },
      { id: 'yard', label: 'Refit Dockyard Tooling (+140 Minerals, +35 Crew)', rewards: { minerals: 140, crew: 35 } },
    ],
  },
  {
    id: 'ch5_temptation',
    num: 5,
    title: 'Shadows of Temptation',
    subtitle: 'Loyalty, Greed & the Enslaved Worlds',
    backdrop: 'art/farm/scenes/hall_memory.webp',
    lines: [
      { speaker: 'Constable Aldo Fenn', role: 'Counter-Espionage Chief', portrait: 'fenn',
        text: 'Three border officers received encrypted couriers from New Arcadia last night. Gold credits, holographic invitations, and deeds promising fiefdoms over captured human towns.' },
      { speaker: 'Pastor Ines Calloway', role: 'Second Dawn Church', portrait: 'calloway',
        text: 'Fear turns hungry hearts bitter faster than enemy beams. Bring the Coalition together under one lantern — remind them those people in New Arcadia are our kin.' },
      { speaker: 'Admiral Lyra', role: 'Evolved Tactician (Intercept)', portrait: 'proc_lyra',
        text: 'Not all of us under Vespera’s banner enjoy her cruelty. Show mercy to those who surrender… and you may find allies where you least expected them.' },
    ],
    choices: [
      { id: 'rally', label: 'Public Rally with Pastor Ines (+12 Loyalty All, +10 Morale)', rewards: { loyaltyAll: 12, moraleAll: 10 } },
      { id: 'sting', label: 'Covert Sting with Fenn (+25% Persuade, +2 CI Turns)', rewards: { persuadeBonus: 0.25, counterIntel: 2 } },
    ],
  },
  {
    id: 'ch6_arcadia',
    num: 6,
    title: 'Liberation of New Arcadia',
    subtitle: 'Sister Colonies Reunited',
    backdrop: 'art/farm/scenes/festival_lantern.webp',
    lines: [
      { speaker: 'Commander Sato', role: 'Eden Logistics & Supply', portrait: 'sato',
        text: 'Transport shuttles are touching down across the liberated domes! The colonists brought out hidden lanterns when they saw Eden’s colors above the ring.' },
      { speaker: 'General Rell', role: 'First Fleet Commander', portrait: 'rell',
        text: 'The Chimera garrisons didn’t expect our flanking maneuvers. One final fortress stands between us and Vespera’s throne world.' },
      { speaker: 'Tem Oduya', role: 'Dockyard Engineer', portrait: 'oduya',
        text: 'Hot soup is on for every freed family and tired pilot. Drink up, Commander — we finish this tomorrow!' },
    ],
    choices: [
      { id: 'relief', label: 'Share Harvest Relief (+10 Loyalty All, +10% Earth Rebuild)', rewards: { loyaltyAll: 10, earthProgress: 10 } },
      { id: 'push', label: 'Mobilize Freed Drydocks (+200 Credits, +160 Minerals)', rewards: { credits: 200, minerals: 160 } },
    ],
  },
  {
    id: 'ch7_chrysalis',
    num: 7,
    title: 'Throne of the Chrysalis',
    subtitle: 'Dawn Over Eden & the Blue Marble',
    backdrop: 'art/farm/scenes/festival_bloom.webp',
    lines: [
      { speaker: 'Queen Vespera', role: 'Defeated Sovereign', portrait: 'proc_vespera',
        text: 'Impossible… I calculated every vector! How could fragile humans outmaneuver perfection?' },
      { speaker: 'Retired General', role: 'Commander-in-Chief Emeritus', portrait: 'general',
        text: 'Because war isn’t just math in the dark, Vespera. It’s farmers feeding fleets, engineers refusing to quit, and pilots who care whether their wingman comes home.' },
      { speaker: 'Commander Sato', role: 'Eden’s Harvest', portrait: 'sato',
        text: 'From Willowfall’s canal to the green shoots of Earth and the lights of New Arcadia — the sky is open again, Commander. Let’s go home.' },
    ],
    choices: [
      { id: 'peace', label: 'Proclaim the Galactic Harvest Peace (+15% Earth Rebuild, +15 Morale)', rewards: { earthProgress: 15, moraleAll: 15 } },
    ],
  },
];

export const STORY_CHAPTER_MAP = Object.fromEntries(STORY_CHAPTERS.map((c) => [c.id, c]));

export class StoryModalView {
  constructor(modalEl, handlers) {
    this.modal = modalEl;
    this.handlers = handlers; // { onCompleteChapter }
    this.isOpen = false;
    this.activeChapter = null;
    this.lineIdx = 0;
    this.typedChars = 0;
    this.typeTimer = null;
    this.fullText = '';
    this.state = null;
  }

  open(state, chapterId = null) {
    this.state = state;
    const unlocked = state?.story?.unlockedChapters || ['ch1_ashes'];
    const done = new Set(state?.story?.completedChapters || []);
    let targetId = chapterId;
    if (!targetId) {
      targetId = unlocked.find((id) => !done.has(id)) || unlocked[unlocked.length - 1] || 'ch1_ashes';
    }
    const ch = STORY_CHAPTER_MAP[targetId] || STORY_CHAPTERS[0];
    this.activeChapter = ch;
    this.lineIdx = 0;
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.render();
  }

  close() {
    this.isOpen = false;
    clearInterval(this.typeTimer);
    this.modal.classList.add('hidden');
  }

  startTypewriter(text) {
    clearInterval(this.typeTimer);
    this.fullText = text;
    this.typedChars = 0;
    const textEl = this.modal.querySelector('#vnText');
    if (textEl) textEl.textContent = '';
    this.typeTimer = setInterval(() => {
      this.typedChars += 2;
      if (textEl) textEl.textContent = this.fullText.slice(0, this.typedChars);
      if (this.typedChars >= this.fullText.length) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
      }
    }, 18);
  }

  render() {
    const ch = this.activeChapter;
    if (!ch || !this.state) return;

    const alreadyDone = (this.state.story?.completedChapters || []).includes(ch.id);
    const line = ch.lines[Math.min(this.lineIdx, ch.lines.length - 1)];
    const isLast = this.lineIdx >= ch.lines.length - 1;
    const speakerName = line.speaker;
    const portraitUrl = getPortraitUrl(line.portrait);
    const unlocked = new Set(this.state.story?.unlockedChapters || ['ch1_ashes']);
    const done = new Set(this.state.story?.completedChapters || []);

    const tabsHtml = STORY_CHAPTERS.map((c) => {
      const ok = unlocked.has(c.id);
      const cls = c.id === ch.id ? 'active' : (done.has(c.id) ? 'done' : (!ok ? 'locked' : ''));
      return `<button class="vn-ch-tab ${cls}" data-vn-ch="${c.id}" ${ok ? '' : 'disabled'}>Ch.${c.num}</button>`;
    }).join('');

    const choicesHtml = isLast
      ? (alreadyDone
        ? `<div class="vn-done-row"><span class="done-pill">✓ Chapter Completed</span><button id="btnVnCloseDone" class="secondary-btn compact-btn">Close</button></div>`
        : `<div class="vn-choices">${ch.choices.map((c) => `
            <button class="primary-btn vn-choice-btn" data-vn-choice="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>
          `).join('')}</div>`)
      : `<button id="btnVnNext" class="primary-btn compact-btn">Continue ▸</button>`;

    this.modal.innerHTML = `
      <div class="vn-shell">
        <div class="vn-backdrop" style="background-image:url('${ch.backdrop}')"></div>
        <div class="vn-vignette"></div>

        <header class="vn-topbar">
          <div class="vn-ch-strip">${tabsHtml}</div>
          <div class="vn-meta">
            <span class="eyebrow">CHAPTER ${ch.num} · ${escapeHtml(ch.subtitle.toUpperCase())}</span>
            <strong>${escapeHtml(ch.title)}</strong>
          </div>
          <button id="btnVnClose" class="secondary-btn compact-btn">✕ Close</button>
        </header>

        <div class="vn-stage">
          <img class="vn-portrait" src="${portraitUrl}" alt="${escapeHtml(speakerName)}">
        </div>

        <div class="vn-dialogue-box" id="vnDialogueBox">
          <div class="vn-speaker-row">
            <strong class="vn-speaker">${escapeHtml(speakerName)}</strong>
            <span class="vn-role">${escapeHtml(line.role)}</span>
            <span class="vn-progress">${this.lineIdx + 1} / ${ch.lines.length}</span>
          </div>
          <p class="vn-text" id="vnText"></p>
          <div class="vn-footer">${choicesHtml}</div>
        </div>
      </div>
    `;

    this.startTypewriter(line.text);

    this.modal.querySelector('#btnVnClose')?.addEventListener('click', () => this.close());
    this.modal.querySelector('#btnVnCloseDone')?.addEventListener('click', () => this.close());
    this.modal.querySelectorAll('[data-vn-ch]').forEach((b) => {
      b.addEventListener('click', () => {
        this.open(this.state, b.dataset.vnCh);
      });
    });

    const advance = () => {
      if (this.typeTimer) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
        const textEl = this.modal.querySelector('#vnText');
        if (textEl) textEl.textContent = this.fullText;
        return;
      }
      if (!isLast) {
        this.lineIdx++;
        this.render();
      }
    };

    this.modal.querySelector('#btnVnNext')?.addEventListener('click', (e) => {
      e.stopPropagation();
      advance();
    });
    this.modal.querySelector('#vnDialogueBox')?.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      advance();
    });
    this.modal.querySelectorAll('[data-vn-choice]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = b.dataset.vnChoice;
        const choice = ch.choices.find((x) => x.id === cid);
        this.handlers.onCompleteChapter?.(ch.id, cid, choice?.rewards || {});
        this.close();
      });
    });
  }
}
