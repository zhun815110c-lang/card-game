// render.js — draws the whole table from state, every time.
// Cards are DOM, not canvas: they lift, tilt and snap with CSS, and every
// value stays crisp and readable at thumbnail size.

import { ELEMENTS } from './cards.js';
import { planIntent } from './ai.js';

const ART_GLYPHS = {
  imp: '♟', hound: '♞', brute: '♜', phoenix: '♛', lance: '⚔', fire: '♨',
  sprite: '❀', thorn: '✿', giant: '♣', druid: '☘', spring: '♒', vine: '❧',
  eel: '∿', caller: '☾', reef: '♆', leviathan: '♓', wave: '≈', moon: '☽',
  keeper: '✦', comet: '☄', aegis: '⬡', starfall: '★',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function cardElement(card, opts = {}) {
  const element = ELEMENTS[card.element];
  const node = el('div', 'card');
  node.style.setProperty('--el', element.color);
  node.style.setProperty('--deep', element.deep);
  node.style.setProperty('--pale', element.pale);
  node.dataset.uid = card.uid;

  const shownCost = opts.displayCost ?? card.cost;
  const cost = el('div', 'cost' + (shownCost < card.cost ? ' discounted' : ''), String(shownCost));
  cost.title = shownCost < card.cost ? `Chain discount: ${card.cost} → ${shownCost}` : `${card.cost} energy`;
  node.append(cost);
  node.append(el('div', 'card-name', card.name));

  const art = el('div', 'art');
  art.append(el('span', 'glyph', ART_GLYPHS[card.art] || element.glyph));
  art.append(el('span', 'el-tag', `${element.glyph} ${element.name}`));
  node.append(art);

  node.append(el('div', 'card-text', card.text));

  const stats = el('div', 'stats');
  if (card.kind === 'creature') {
    stats.append(el('div', 'badge atk', String(card.atk)));
    const hp = el('div', 'badge hp' + (card.currentHp < card.maxHp ? ' wounded' : ''), String(card.currentHp));
    stats.append(hp);
  } else {
    stats.append(el('div', 'spell-tag', '✦ SPELL ✦'));
  }
  node.append(stats);
  return node;
}

function heroElement(side, hero, view) {
  const node = document.getElementById(`${side}-hero`);
  node.className = `hero ${side}`;
  if (view.targetableHeroes.has(side)) node.classList.add('targetable');
  if (view.hurtHeroes.has(side)) node.classList.add('hurt');
  node.replaceChildren();
  node.append(el('div', 'face', side === 'player' ? '🏮' : '👁'));
  node.append(el('div', 'hero-name', side === 'player' ? 'You, the Challenger' : 'The Lantern Keeper'));
  const life = el('div', 'life');
  life.append(el('span', 'heart', '♥ '), document.createTextNode(String(Math.max(0, hero.hp))));
  node.append(life);
  node.append(el('div', 'shield-line', hero.shield > 0 ? `⬡ shield ${hero.shield}` : ''));
  const energy = el('div', 'energy');
  for (let i = 0; i < hero.maxEnergy; i++) {
    energy.append(el('span', i < hero.energy ? '' : 'spent', '◆'));
  }
  energy.title = `${hero.energy}/${hero.maxEnergy} energy`;
  node.append(energy);
  node.onclick = () => view.onHero(side);
}

function boardElement(side, board, view) {
  const node = document.getElementById(`${side}-board`);
  node.replaceChildren();
  for (const creature of board) {
    const card = cardElement(creature);
    if (side === 'player' && view.phase === 'player' && creature.ready && !creature.attacked) card.classList.add('ready');
    if (creature.attacked || (side === 'player' && !creature.ready)) card.classList.add('exhausted');
    if (view.selectedAttackerUid === creature.uid) card.classList.add('attacker');
    if (view.targetableUids.has(creature.uid)) card.classList.add('targetable');
    if (view.buffTargetUids.has(creature.uid)) card.classList.add('buff-target');
    if (view.hurtUids.has(creature.uid)) card.classList.add('hurt');
    if (view.lastPlayedUid === creature.uid) card.classList.add('just-played');
    card.title = creature.tags.length ? creature.tags.join(' · ') : creature.name;
    card.onclick = (ev) => { ev.stopPropagation(); view.onBoardCard(side, creature.uid); };
    node.append(card);
  }
}

function handElements(state, view) {
  const enemyHand = document.getElementById('enemy-hand');
  enemyHand.replaceChildren();
  const n = state.enemy.hand.length;
  state.enemy.hand.forEach((_, i) => {
    const back = el('div', 'card-back', '✦');
    const tilt = n > 1 ? (i - (n - 1) / 2) * 4 : 0;
    back.style.transform = `rotate(${tilt}deg) translateY(${Math.abs(tilt) * 0.7}px)`;
    enemyHand.append(back);
  });

  const playerHand = document.getElementById('player-hand');
  playerHand.replaceChildren();
  const hand = state.player.hand;
  hand.forEach((card, i) => {
    const displayCost = view.costOf(card);
    const node = cardElement(card, { displayCost });
    const tilt = hand.length > 1 ? (i - (hand.length - 1) / 2) * 3.2 : 0;
    node.style.transform = `rotate(${tilt}deg) translateY(${Math.abs(tilt) * 1.1}px)`;
    if (displayCost > state.player.energy || view.phase !== 'player') node.classList.add('unaffordable');
    if (view.selectedHandUid === card.uid) node.classList.add('selected');
    node.onclick = (ev) => { ev.stopPropagation(); view.onHandCard(card.uid); };
    playerHand.append(node);
  });
}

export function renderTable(state, view) {
  heroElement('enemy', state.enemy, view);
  heroElement('player', state.player, view);
  boardElement('enemy', state.enemy.board, view);
  boardElement('player', state.player.board, view);
  handElements(state, view);

  document.getElementById('enemy-deck').textContent = String(state.enemy.deck.length);
  document.getElementById('player-deck').textContent = String(state.player.deck.length);

  const banner = document.getElementById('turn-banner');
  banner.textContent = view.phase === 'title' ? '🏮 Lantern Duel' : view.phase === 'over'
    ? (state.winner === 'player' ? '🏆 Victory' : 'The lantern goes out…')
    : view.phase === 'player' ? `Your turn · round ${state.turn}` : `Keeper's turn · round ${state.turn}`;
  banner.classList.toggle('enemy-turn', view.phase !== 'player');

  const intent = document.getElementById('intent');
  intent.innerHTML = '';
  const label = el('b', '', 'KEEPER INTENT  ');
  intent.append(label, document.createTextNode(planIntent(state)));

  document.getElementById('log').textContent = view.log;
  const endBtn = document.getElementById('end-turn');
  endBtn.disabled = view.phase !== 'player';
  endBtn.textContent = view.phase === 'player' ? 'End turn ⏎' : 'Keeper thinking…';
}

// Floating combat numbers over a board card or hero.
export function floatText(anchorEl, text, kind = 'dmg') {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const app = document.getElementById('app').getBoundingClientRect();
  const node = el('div', `floater ${kind}`, text);
  node.style.left = `${rect.left - app.left + rect.width / 2}px`;
  node.style.top = `${rect.top - app.top + rect.height / 3}px`;
  document.getElementById('floaters').append(node);
  setTimeout(() => node.remove(), 1100);
}

export function anchorFor(uid) {
  return document.querySelector(`.card[data-uid="${uid}"]`);
}
export function heroAnchor(side) {
  return document.getElementById(`${side}-hero`);
}
