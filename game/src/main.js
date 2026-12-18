// main.js — Lantern Duel game flow: turns, energy, the element chain,
// combat with advantage damage, and the Keeper's animated turn.
// Rules in one breath: 30 life each, energy grows by 1 each round,
// Ember ▲ burns Grove ◆, Grove drinks Tide ●, Tide douses Ember
// (+2 damage with advantage), and playing a card of the same element
// as your previous card this turn costs 1 less — the chain.

import { ELEMENTS, advantageBonus, buildDeck, instantiate, mulberry32 } from './cards.js';
import { chooseAttack, choosePlays, chooseSpellTarget } from './ai.js';
import { anchorFor, floatText, heroAnchor, renderTable } from './render.js';
import { isMuted, sfx, toggleMute } from './audio.js';

const BOARD_CAP = 4;
const HAND_CAP = 8;
const START_LIFE = 30;

let state;
let view;

function freshHero(deck) {
  return { hp: START_LIFE, shield: 0, energy: 0, maxEnergy: 0, hand: [], board: [], deck, fatigue: 0 };
}

function newGame(seed = (Math.random() * 1e9) | 0) {
  const rng = mulberry32(seed);
  state = {
    player: freshHero(buildDeck(rng)),
    enemy: freshHero(buildDeck(rng)),
    turn: 0,
    winner: null,
    stats: { damageDealt: 0, cardsPlayed: 0, creaturesSlain: 0 },
  };
  view = {
    phase: 'title', log: '', selectedHandUid: null, selectedAttackerUid: null,
    pendingSpellUid: null, lastPlayedUid: null, lastElement: null,
    hurtUids: new Set(), hurtHeroes: new Set(),
    targetableUids: new Set(), buffTargetUids: new Set(), targetableHeroes: new Set(),
    costOf, onHandCard, onBoardCard, onHero,
  };
  for (let i = 0; i < 4; i++) { drawCard(state.player, true); drawCard(state.enemy, true); }
  drawCard(state.player, true); // challenger draws one extra
}

function costOf(card) {
  const chained = view.lastElement && card.element === view.lastElement;
  return Math.max(0, card.cost - (chained ? 1 : 0));
}

function drawCard(hero, silent = false) {
  if (!hero.deck.length) {
    hero.fatigue += 1;
    damageHero(hero === state.player ? 'player' : 'enemy', hero.fatigue, 'fatigue');
    return null;
  }
  const card = instantiate(hero.deck.pop());
  if (hero.hand.length >= HAND_CAP) {
    if (!silent) setLog(`Hand full — ${card.name} burns away.`);
    return null;
  }
  hero.hand.push(card);
  return card;
}

function setLog(text) { view.log = text; }
function render() { renderTable(state, view); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function clearSelection() {
  view.selectedHandUid = null;
  view.selectedAttackerUid = null;
  view.pendingSpellUid = null;
  view.targetableUids.clear();
  view.buffTargetUids.clear();
  view.targetableHeroes.clear();
}

// ---------- damage & death ----------
function damageHero(side, amount, source = '') {
  const hero = state[side];
  const blocked = Math.min(hero.shield, amount);
  hero.shield -= blocked;
  hero.hp -= (amount - blocked);
  if (side === 'enemy') state.stats.damageDealt += amount - blocked;
  view.hurtHeroes.add(side);
  setTimeout(() => { view.hurtHeroes.delete(side); if (view.phase !== 'over') render(); }, 380);
  floatText(heroAnchor(side), blocked && amount - blocked === 0 ? `⬡ −${amount}` : `−${amount - blocked}`, 'dmg');
  if (source === 'fatigue') setLog(`No cards left — fatigue bites for ${amount}.`);
  checkWinner();
}

function damageCreature(side, creature, amount, attackerElement = null) {
  const bonus = advantageBonus(attackerElement, creature.element);
  const total = amount + bonus;
  creature.currentHp -= total;
  view.hurtUids.add(creature.uid);
  setTimeout(() => view.hurtUids.delete(creature.uid), 380);
  floatText(anchorFor(creature.uid), bonus ? `−${total} ▲` : `−${total}`, 'dmg');
  if (creature.currentHp <= 0) {
    const board = state[side].board;
    board.splice(board.indexOf(creature), 1);
    if (side === 'enemy') state.stats.creaturesSlain += 1;
    setLog(`${creature.name} is shattered.`);
  }
  return total;
}

function healHero(side, amount) {
  const hero = state[side];
  const healed = Math.min(amount, START_LIFE - hero.hp);
  hero.hp += healed;
  if (healed > 0) floatText(heroAnchor(side), `+${healed}`, 'heal');
}

function checkWinner() {
  if (state.winner) return;
  if (state.enemy.hp <= 0) endGame('player');
  else if (state.player.hp <= 0) endGame('enemy');
}

function endGame(winner) {
  state.winner = winner;
  view.phase = 'over';
  clearSelection();
  render();
  showEndOverlay();
  if (winner === 'player') sfx.win(); else sfx.lose();
}

// ---------- playing cards ----------
function onHandCard(uid) {
  if (view.phase !== 'player') return;
  const card = state.player.hand.find((c) => c.uid === uid);
  if (!card) return;
  if (costOf(card) > state.player.energy) {
    setLog(`Not enough energy for ${card.name} — it costs ${costOf(card)}◆.`);
    render();
    return;
  }
  if (card.kind === 'creature') {
    if (state.player.board.length >= BOARD_CAP) { setLog('Your board is full (4 creatures).'); render(); return; }
    playCreature('player', card);
  } else if (card.effect === 'damage' || card.effect === 'buff') {
    if (card.effect === 'buff' && !state.player.board.length) { setLog('No friendly creature to grow.'); render(); return; }
    clearSelection();
    view.selectedHandUid = uid;
    view.pendingSpellUid = uid;
    if (card.effect === 'damage') {
      state.enemy.board.forEach((c) => view.targetableUids.add(c.uid));
      view.targetableHeroes.add('enemy');
      setLog(`${card.name}: choose a target. ${ELEMENTS[card.element].glyph} advantage deals +2.`);
    } else {
      state.player.board.forEach((c) => view.buffTargetUids.add(c.uid));
      setLog(`${card.name}: choose a friendly creature to grow +2/+2.`);
    }
    render();
  } else {
    castSpell('player', card, null);
  }
}

function payAndRemove(side, card) {
  const hero = state[side];
  hero.energy -= side === 'player' ? costOf(card) : card.cost;
  hero.hand.splice(hero.hand.indexOf(card), 1);
  if (side === 'player') {
    state.stats.cardsPlayed += 1;
    view.lastElement = card.element;
  }
}

function playCreature(side, card) {
  payAndRemove(side, card);
  card.ready = card.tags.includes('swift');
  card.attacked = false;
  state[side].board.push(card);
  view.lastPlayedUid = card.uid;
  clearSelection();
  sfx.play();
  setLog(side === 'player'
    ? `${card.name} takes the table${card.ready ? ' — Swift, it may attack now!' : '.'} Chain: next ${ELEMENTS[card.element].name} card costs 1 less.`
    : `The Keeper plays ${card.name} (${card.atk}/${card.currentHp}).`);
  render();
  if (card.tags.includes('surge')) {
    const foeSide = side === 'player' ? 'enemy' : 'player';
    const victim = [...state[foeSide].board].sort((a, b) => a.currentHp - b.currentHp)[0];
    setTimeout(() => {
      if (victim && state[foeSide].board.includes(victim)) damageCreature(foeSide, victim, 2, card.element);
      else damageHero(foeSide, 2);
      sfx.spell();
      render();
    }, 420);
  }
}

function castSpell(side, card, target) {
  payAndRemove(side, card);
  clearSelection();
  sfx.spell();
  const foeSide = side === 'player' ? 'enemy' : 'player';
  const who = side === 'player' ? 'You cast' : 'The Keeper casts';
  switch (card.effect) {
    case 'damage': {
      if (target?.side === `${foeSide}-hero` || !target) {
        damageHero(foeSide, card.amount);
        setLog(`${who} ${card.name} — ${card.amount} to the ${foeSide === 'enemy' ? 'Keeper' : 'challenger'}!`);
      } else {
        const victim = state[foeSide].board.find((c) => c.uid === target.uid);
        if (victim) {
          const dealt = damageCreature(foeSide, victim, card.amount, card.element);
          setLog(`${who} ${card.name} on ${victim.name} for ${dealt}${dealt > card.amount ? ' (element advantage!)' : ''}.`);
        }
      }
      if (card.draw) { drawCard(state[side]); sfx.draw(); }
      break;
    }
    case 'sweep': {
      [...state[foeSide].board].forEach((c) => damageCreature(foeSide, c, card.amount, card.element));
      setLog(`${who} ${card.name} — flames wash over the whole board.`);
      break;
    }
    case 'heal': healHero(side, card.amount); sfx.heal(); setLog(`${who} ${card.name} and mend ${card.amount} life.`); break;
    case 'shield':
      state[side].shield += card.amount;
      floatText(heroAnchor(side), `⬡ +${card.amount}`, 'info');
      setLog(`${who} ${card.name} — a starlight shield rises.`);
      break;
    case 'draw':
      for (let i = 0; i < card.amount; i++) drawCard(state[side]);
      sfx.draw();
      setLog(`${who} ${card.name} and draw ${card.amount}.`);
      break;
    case 'buff': {
      const own = state[side].board.find((c) => c.uid === target?.uid) || state[side].board[0];
      if (own) {
        own.atk += card.amount; own.maxHp += card.amount; own.currentHp += card.amount;
        floatText(anchorFor(own.uid), `+${card.amount}/+${card.amount}`, 'heal');
        setLog(`${who} ${card.name} — ${own.name} grows to ${own.atk}/${own.currentHp}.`);
      }
      break;
    }
  }
  render();
}

// ---------- combat ----------
function onBoardCard(side, uid) {
  if (view.phase !== 'player') return;
  if (view.pendingSpellUid) {
    const card = state.player.hand.find((c) => c.uid === view.pendingSpellUid);
    if (card.effect === 'damage' && side === 'enemy') castSpell('player', card, { side: 'enemy', uid });
    else if (card.effect === 'buff' && side === 'player') castSpell('player', card, { side: 'player', uid });
    return;
  }
  if (side === 'player') {
    const creature = state.player.board.find((c) => c.uid === uid);
    if (!creature.ready || creature.attacked) {
      setLog(creature.attacked ? `${creature.name} has already attacked.` : `${creature.name} is still gathering itself — it attacks next turn.`);
      render();
      return;
    }
    clearSelection();
    view.selectedAttackerUid = uid;
    const guards = state.enemy.board.filter((c) => c.tags.includes('guard'));
    (guards.length ? guards : state.enemy.board).forEach((c) => view.targetableUids.add(c.uid));
    if (!guards.length) view.targetableHeroes.add('enemy');
    setLog(guards.length
      ? `${creature.name} must attack a Guard first.`
      : `${creature.name} readies — strike a creature or the Keeper. ${ELEMENTS[creature.element].glyph} advantage +2.`);
    render();
  } else if (view.selectedAttackerUid) {
    attack('player', view.selectedAttackerUid, { side: 'enemy', uid });
  }
}

function onHero(side) {
  if (view.phase !== 'player' || side !== 'enemy') return;
  if (view.pendingSpellUid) {
    const card = state.player.hand.find((c) => c.uid === view.pendingSpellUid);
    if (card.effect === 'damage') castSpell('player', card, { side: 'enemy-hero' });
    return;
  }
  if (view.selectedAttackerUid) {
    if (state.enemy.board.some((c) => c.tags.includes('guard'))) {
      setLog('A Guard blocks the way — deal with it first.');
      render();
      return;
    }
    attack('player', view.selectedAttackerUid, { side: 'enemy-hero' });
  }
}

function attack(side, attackerUid, target) {
  const foeSide = side === 'player' ? 'enemy' : 'player';
  const attacker = state[side].board.find((c) => c.uid === attackerUid);
  if (!attacker) return;
  attacker.attacked = true;
  clearSelection();
  sfx.hit();

  if (target.side === `${foeSide}-hero`) {
    damageHero(foeSide, attacker.atk);
    if (attacker.tags.includes('drain')) healHero(side, attacker.atk);
    setLog(`${attacker.name} strikes the ${foeSide === 'enemy' ? 'Keeper' : 'challenger'} for ${attacker.atk}!`);
  } else {
    const defender = state[foeSide].board.find((c) => c.uid === target.uid);
    if (!defender) { render(); return; }
    const dealt = damageCreature(foeSide, defender, attacker.atk, attacker.element);
    if (attacker.tags.includes('drain')) healHero(side, dealt);
    // The defender strikes back — if it survived, and through thorns either way.
    if (state[foeSide].board.includes(defender)) {
      damageCreature(side, attacker, defender.atk, defender.element);
    }
    if (defender.tags.includes('thorns') && state[side].board.includes(attacker)) {
      damageCreature(side, attacker, 1);
    }
    setLog(`${attacker.name} clashes with ${defender.name} — ${dealt} damage${dealt > attacker.atk ? ' with element advantage!' : '.'}`);
  }
  render();
}

// ---------- turn flow ----------
function startPlayerTurn() {
  state.turn += 1;
  const hero = state.player;
  hero.maxEnergy = Math.min(10, hero.maxEnergy + 1);
  hero.energy = hero.maxEnergy;
  hero.board.forEach((c) => { c.ready = true; c.attacked = false; });
  view.lastElement = null;
  view.phase = 'player';
  drawCard(hero);
  sfx.turn();
  setLog(`Round ${state.turn}. ${hero.energy}◆ energy — play cards, chain one element, then attack.`);
  render();
}

async function endTurn() {
  if (view.phase !== 'player') return;
  clearSelection();
  view.phase = 'enemy';
  setLog('The Keeper stirs…');
  render();
  await sleep(650);

  const foe = state.enemy;
  foe.maxEnergy = Math.min(10, foe.maxEnergy + 1);
  foe.energy = foe.maxEnergy;
  foe.board.forEach((c) => { c.ready = true; c.attacked = false; });
  drawCard(foe);
  render();
  await sleep(500);

  for (const card of choosePlays(state)) {
    if (state.winner) return;
    if (!foe.hand.includes(card)) continue;
    if (card.kind === 'creature') {
      if (foe.board.length >= BOARD_CAP) continue;
      playCreature('enemy', card);
    } else {
      castSpell('enemy', card, chooseSpellTarget(state, card));
    }
    await sleep(720);
  }

  for (let guard = 0; guard < 8; guard++) {
    if (state.winner) return;
    const move = chooseAttack(state);
    if (!move) break;
    attack('enemy', move.attackerUid, move.target);
    await sleep(720);
  }

  if (!state.winner) startPlayerTurn();
}

// ---------- overlays ----------
const overlay = () => document.getElementById('overlay');

function wheelChips() {
  return Object.values(ELEMENTS)
    .map((e) => `<span class="wheel-chip" style="background:${e.deep}">${e.glyph} ${e.name}</span>`)
    .join('<span style="align-self:center">›</span>');
}

function showTitle() {
  view.phase = 'title';
  overlay().className = 'show';
  overlay().innerHTML = `
    <div class="panel">
      <div class="lantern">🏮</div>
      <h1>LANTERN DUEL</h1>
      <div class="subtitle">An elemental card duel against the Lantern Keeper</div>
      <p>Both heroes start at <b>30 life</b>. Energy ◆ grows by one each round.
      Click a card in your hand to play it; click a glowing creature, then a target, to attack.</p>
      <div class="wheel">${wheelChips()}</div>
      <p><b>Element advantage:</b> Ember burns Grove, Grove drinks Tide, Tide douses Ember —
      advantaged attacks and spells deal <b>+2 damage</b>. Star stands outside the wheel.</p>
      <p><b>The chain:</b> play a card of the same element as your previous card this turn and it costs <b>1 less</b>.
      <b>Guard</b> must be attacked first · <b>Swift</b> attacks at once · <b>Drain</b> heals · <b>Thorns</b> bites back.
      The Keeper announces its intent above the table — read it, and counter.</p>
      <button class="big-btn" id="start-btn">Light the lantern — duel!</button>
      <div class="keys">Keys: 1–8 play a card · Enter end turn · Esc cancel · H rules · M sound · R new duel</div>
    </div>`;
  document.getElementById('start-btn').onclick = () => {
    overlay().className = '';
    overlay().innerHTML = '';
    startPlayerTurn();
  };
  render();
}

function showEndOverlay() {
  const won = state.winner === 'player';
  overlay().className = 'show';
  overlay().innerHTML = `
    <div class="panel">
      <div class="lantern">${won ? '🏆' : '🌑'}</div>
      <h2>${won ? 'VICTORY — THE LANTERN IS YOURS' : 'DEFEAT — THE LIGHT GOES OUT'}</h2>
      <div class="subtitle">${won
        ? 'The Keeper bows and hands you the flame.'
        : 'The Keeper keeps its lantern… this time.'}</div>
      <div class="score-line">Rounds <b>${state.turn}</b> · Damage dealt <b>${state.stats.damageDealt}</b> ·
      Creatures shattered <b>${state.stats.creaturesSlain}</b> · Cards played <b>${state.stats.cardsPlayed}</b></div>
      <p style="text-align:center">Life remaining — you <b>${Math.max(0, state.player.hp)}</b> ♥ · Keeper <b>${Math.max(0, state.enemy.hp)}</b> ♥</p>
      <button class="big-btn" id="again-btn">Duel again</button>
      <div class="keys">Press R for a fresh duel</div>
    </div>`;
  document.getElementById('again-btn').onclick = restart;
}

function restart() {
  overlay().className = '';
  overlay().innerHTML = '';
  newGame();
  showTitle();
}

// ---------- deterministic screenshot states (?shot=table|title|victory|defeat) ----------
function presetTable() {
  newGame(20261218);
  const P = state.player; const E = state.enemy;
  state.turn = 6;
  P.hp = 24; P.shield = 5; P.maxEnergy = 6; P.energy = 4;
  E.hp = 19; E.maxEnergy = 6; E.energy = 0;
  const put = (hero, id, hp, ready) => {
    const c = instantiate(id);
    if (hp) { c.currentHp = hp; }
    c.ready = ready; c.attacked = false;
    hero.board.push(c);
    return c;
  };
  put(E, 'thornback', 4, true);
  put(E, 'ash-hound', 2, true);
  put(E, 'tidecaller', 3, true);
  const brute = put(P, 'kiln-brute', 4, true);
  put(P, 'bloom-druid', 3, true);
  put(P, 'reef-sentinel', 5, false);
  P.hand = ['ember-lance', 'cinder-imp', 'moonlit-tide', 'comet-rider', 'second-spring'].map(instantiate);
  E.hand = ['wildfire', 'moss-giant', 'ripple-eel', 'astral-aegis', 'starfall'].map(instantiate);
  P.deck = P.deck.slice(0, 14);
  E.deck = E.deck.slice(0, 15);
  view.phase = 'player';
  view.lastElement = 'ember';
  view.selectedAttackerUid = brute.uid;
  view.targetableUids.add(E.board[0].uid); // the Guard must be attacked first
  state.stats = { damageDealt: 11, cardsPlayed: 7, creaturesSlain: 3 };
  setLog('Kiln Brute readies — the Thornback Guard blocks the Keeper. Ember ▲ burns Grove ◆ for +2!');
  render();
}

function boot() {
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'table') { presetTable(); return; }
  if (shot === 'victory' || shot === 'defeat') {
    presetTable();
    if (shot === 'victory') { state.enemy.hp = 0; state.player.hp = 14; }
    else { state.player.hp = 0; state.enemy.hp = 9; }
    state.winner = shot === 'victory' ? 'player' : 'enemy';
    view.phase = 'over';
    clearSelection();
    render();
    showEndOverlay();
    return;
  }
  newGame();
  showTitle();
}

// ---------- wiring ----------
document.getElementById('end-turn').onclick = endTurn;
document.getElementById('restart-btn').onclick = restart;
document.getElementById('help-btn').onclick = () => { if (view.phase !== 'over') showTitle(); };
document.getElementById('sound-btn').onclick = (ev) => {
  ev.target.textContent = toggleMute() ? '♪ Muted' : '♪ Sound';
};
document.getElementById('app').addEventListener('click', (ev) => {
  if (ev.target.id === 'app' || ev.target.classList.contains('board')) {
    clearSelection();
    render();
  }
});
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') endTurn();
  else if (ev.key === 'Escape') { clearSelection(); render(); }
  else if (ev.key.toLowerCase() === 'r') restart();
  else if (ev.key.toLowerCase() === 'h' && view.phase !== 'over') showTitle();
  else if (ev.key.toLowerCase() === 'm') document.getElementById('sound-btn').click();
  else if (/^[1-8]$/.test(ev.key) && view.phase === 'player') {
    const card = state.player.hand[Number(ev.key) - 1];
    if (card) onHandCard(card.uid);
  }
});

boot();
