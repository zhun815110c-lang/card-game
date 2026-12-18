// cards.js — the Lantern Duel card pool, elements and deck building.
// Four elements, told apart by colour AND shape: Ember burns Grove,
// Grove drinks Tide, Tide douses Ember. Star stands outside the wheel.

export const ELEMENTS = {
  ember: { name: 'Ember', glyph: '▲', beats: 'grove', color: '#e4572e', deep: '#7a2410', pale: '#ffd9c4' },
  grove: { name: 'Grove', glyph: '◆', beats: 'tide', color: '#3d9970', deep: '#14532d', pale: '#cdeedd' },
  tide: { name: 'Tide', glyph: '●', beats: 'ember', color: '#2e86e4', deep: '#123f6e', pale: '#cfe6ff' },
  star: { name: 'Star', glyph: '✦', beats: null, color: '#e8b33d', deep: '#7a5510', pale: '#ffefc2' },
};

// advantageBonus: extra damage when the attacker's element beats the defender's.
export function advantageBonus(attackerElement, defenderElement) {
  if (!attackerElement || !defenderElement) return 0;
  return ELEMENTS[attackerElement].beats === defenderElement ? 2 : 0;
}

// kind: 'creature' (cost / atk / hp / tags) or 'spell' (cost / effect).
// tags: swift = may attack the turn it is played; guard = enemies must
// attack it first; drain = heals its hero for the damage it deals;
// thorns = deals 1 back when attacked; surge = battlecry damage on play.
export const CARD_LIBRARY = [
  // --- Ember: fast, fragile, hits hard ---
  { id: 'cinder-imp', name: 'Cinder Imp', element: 'ember', kind: 'creature', cost: 1, atk: 2, hp: 1, tags: ['swift'], art: 'imp', text: 'Swift. First spark of the duel.' },
  { id: 'ash-hound', name: 'Ash Hound', element: 'ember', kind: 'creature', cost: 2, atk: 3, hp: 2, tags: [], art: 'hound', text: 'It fetches only trouble.' },
  { id: 'kiln-brute', name: 'Kiln Brute', element: 'ember', kind: 'creature', cost: 4, atk: 5, hp: 4, tags: [], art: 'brute', text: 'Fired twice, angry once.' },
  { id: 'phoenix-warden', name: 'Phoenix Warden', element: 'ember', kind: 'creature', cost: 6, atk: 6, hp: 6, tags: ['surge'], art: 'phoenix', text: 'Surge 2: deals 2 damage when played.' },
  { id: 'ember-lance', name: 'Ember Lance', element: 'ember', kind: 'spell', cost: 2, effect: 'damage', amount: 3, art: 'lance', text: 'Deal 3 damage to any target.' },
  { id: 'wildfire', name: 'Wildfire', element: 'ember', kind: 'spell', cost: 4, effect: 'sweep', amount: 2, art: 'fire', text: 'Deal 2 damage to all enemy creatures.' },

  // --- Grove: sturdy, growing, thorny ---
  { id: 'sprout-sprite', name: 'Sprout Sprite', element: 'grove', kind: 'creature', cost: 1, atk: 1, hp: 3, tags: [], art: 'sprite', text: 'Small roots, long memory.' },
  { id: 'thornback', name: 'Thornback', element: 'grove', kind: 'creature', cost: 3, atk: 2, hp: 5, tags: ['guard', 'thorns'], art: 'thorn', text: 'Guard. Thorns 1.' },
  { id: 'moss-giant', name: 'Moss Giant', element: 'grove', kind: 'creature', cost: 5, atk: 4, hp: 8, tags: ['guard'], art: 'giant', text: 'Guard. The forest, standing up.' },
  { id: 'bloom-druid', name: 'Bloom Druid', element: 'grove', kind: 'creature', cost: 3, atk: 3, hp: 3, tags: ['drain'], art: 'druid', text: 'Drain: its damage heals you.' },
  { id: 'second-spring', name: 'Second Spring', element: 'grove', kind: 'spell', cost: 2, effect: 'heal', amount: 6, art: 'spring', text: 'Restore 6 life to your hero.' },
  { id: 'overgrowth', name: 'Overgrowth', element: 'grove', kind: 'spell', cost: 3, effect: 'buff', amount: 2, art: 'vine', text: 'Give a friendly creature +2/+2.' },

  // --- Tide: slippery, draining, card advantage ---
  { id: 'ripple-eel', name: 'Ripple Eel', element: 'tide', kind: 'creature', cost: 1, atk: 2, hp: 2, tags: [], art: 'eel', text: 'You never hold it for long.' },
  { id: 'tidecaller', name: 'Tidecaller', element: 'tide', kind: 'creature', cost: 3, atk: 2, hp: 4, tags: ['drain'], art: 'caller', text: 'Drain: its damage heals you.' },
  { id: 'reef-sentinel', name: 'Reef Sentinel', element: 'tide', kind: 'creature', cost: 4, atk: 3, hp: 6, tags: ['guard'], art: 'reef', text: 'Guard. It has seen every storm.' },
  { id: 'deep-leviathan', name: 'Deep Leviathan', element: 'tide', kind: 'creature', cost: 7, atk: 8, hp: 8, tags: [], art: 'leviathan', text: 'The tide, all at once.' },
  { id: 'undertow', name: 'Undertow', element: 'tide', kind: 'spell', cost: 2, effect: 'damage', amount: 2, art: 'wave', text: 'Deal 2 damage. Draw a card.', draw: 1 },
  { id: 'moonlit-tide', name: 'Moonlit Tide', element: 'tide', kind: 'spell', cost: 3, effect: 'draw', amount: 2, art: 'moon', text: 'Draw 2 cards.' },

  // --- Star: rare, flexible, chain-friendly ---
  { id: 'lantern-keeper', name: 'Lantern Keeper', element: 'star', kind: 'creature', cost: 2, atk: 2, hp: 3, tags: [], art: 'keeper', text: 'Keeps the light. Keeps score.' },
  { id: 'comet-rider', name: 'Comet Rider', element: 'star', kind: 'creature', cost: 4, atk: 4, hp: 3, tags: ['swift'], art: 'comet', text: 'Swift. Arrives before the wish.' },
  { id: 'astral-aegis', name: 'Astral Aegis', element: 'star', kind: 'spell', cost: 2, effect: 'shield', amount: 5, art: 'aegis', text: 'Gain 5 shield. Shield blocks damage first.' },
  { id: 'starfall', name: 'Starfall', element: 'star', kind: 'spell', cost: 5, effect: 'damage', amount: 6, art: 'starfall', text: 'Deal 6 damage to any target.' },
];

const byId = new Map(CARD_LIBRARY.map((c) => [c.id, c]));
export function cardById(id) { return byId.get(id); }

// A 26-card deck: two copies of most cards, one of the biggest finishers,
// shuffled with a seeded RNG so screenshot states stay deterministic.
export function buildDeck(rng) {
  const ids = CARD_LIBRARY.map((c) => c.id);
  // Second copies of the cheap openers only: 22 + 4 = a tight 26-card deck,
  // so games reach the finishers and fatigue eventually matters.
  ids.push('cinder-imp', 'sprout-sprite', 'ripple-eel', 'lantern-keeper');
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uidCounter = 0;
export function instantiate(cardId) {
  const base = cardById(cardId);
  uidCounter += 1;
  return {
    ...base,
    uid: `${cardId}-${uidCounter}`,
    maxHp: base.hp || 0,
    currentHp: base.hp || 0,
    ready: false, // summoning sickness until its controller's next turn
    attacked: false,
  };
}
