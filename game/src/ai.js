// ai.js — the Keeper, Lantern Duel's opponent.
// It plans in the open: planIntent() names what it will do next turn, so
// the player can read it and counter — hold a Guard, save a removal spell,
// or race it. choosePlays / chooseAttacks then carry that plan out with
// simple, legible heuristics: lethal first, favourable trades second,
// face damage when the board is clear.

import { advantageBonus } from './cards.js';

function effectiveDamage(attacker, defenderElement) {
  return attacker.atk + advantageBonus(attacker.element, defenderElement);
}

// What the Keeper threatens next turn, in one readable line.
export function planIntent(state) {
  const foe = state.enemy;
  const ready = foe.board.filter((c) => c.ready && !c.attacked);
  const boardDamage = ready.reduce((sum, c) => sum + c.atk, 0);
  const guards = state.player.board.filter((c) => c.tags.includes('guard'));
  const burn = foe.hand
    .filter((c) => c.kind === 'spell' && c.effect === 'damage' && c.cost <= foe.maxEnergy + 1)
    .reduce((sum, c) => sum + c.amount, 0);
  const bigPlay = foe.hand
    .filter((c) => c.kind === 'creature' && c.cost <= foe.maxEnergy + 1)
    .sort((a, b) => b.cost - a.cost)[0];

  if (state.turn <= 1) return 'The Keeper is still lighting its lantern…';
  if (boardDamage + burn >= state.player.hp + state.player.shield && boardDamage > 0) {
    return `⚠ Lethal threat: ${boardDamage} on board${burn ? ` + ${burn} burn in hand` : ''}. Block or heal!`;
  }
  if (guards.length && boardDamage > 0) {
    return `Its ${ready.length} ready creature${ready.length === 1 ? '' : 's'} must chew through your Guard first.`;
  }
  if (boardDamage >= 6) return `It will swing for ${boardDamage} next turn unless you trade or Guard up.`;
  if (bigPlay && bigPlay.cost >= 5) return `It is saving energy for something big — ${bigPlay.cost} cost, ${bigPlay.element} element.`;
  if (foe.hp <= 10) return 'Wounded, the Keeper plays defensively and looks for Drain.';
  return 'It will develop its board and trade where the elements favour it.';
}

// Cards the Keeper plays this turn, in order, within its energy and board cap.
export function choosePlays(state) {
  const foe = state.enemy;
  let energy = foe.energy;
  let boardRoom = 4 - foe.board.length;
  const plays = [];
  const hand = [...foe.hand].sort((a, b) => playScore(state, b) - playScore(state, a));
  for (const card of hand) {
    if (card.cost > energy) continue;
    if (card.kind === 'creature' && boardRoom <= 0) continue;
    if (card.kind === 'spell' && !spellWorthCasting(state, card)) continue;
    plays.push(card);
    energy -= card.cost;
    if (card.kind === 'creature') boardRoom -= 1;
  }
  return plays;
}

function playScore(state, card) {
  let score = card.cost * 2;
  if (card.kind === 'creature') {
    score += card.atk + card.hp;
    if (card.tags.includes('guard') && state.enemy.hp <= 14) score += 4;
    if (card.tags.includes('drain') && state.enemy.hp <= 16) score += 3;
    if (card.tags.includes('swift')) score += 2;
  } else if (card.effect === 'damage') {
    score += card.amount; // removal or burn is always tempting
  } else if (card.effect === 'heal' || card.effect === 'shield') {
    score += state.enemy.hp <= 14 ? 7 : -3;
  } else if (card.effect === 'draw') {
    score += 4;
  }
  return score;
}

function spellWorthCasting(state, card) {
  if (card.effect === 'heal') return state.enemy.hp <= 20;
  if (card.effect === 'shield') return state.enemy.hp <= 18;
  if (card.effect === 'sweep') return state.player.board.length >= 2;
  if (card.effect === 'buff') return state.enemy.board.length > 0;
  return true;
}

// Where a Keeper spell points: kill the scariest creature it can, else face.
export function chooseSpellTarget(state, card) {
  if (card.effect === 'buff') {
    const own = [...state.enemy.board].sort((a, b) => b.atk - a.atk)[0];
    return own ? { side: 'enemy', uid: own.uid } : null;
  }
  if (card.effect !== 'damage') return null;
  const killable = state.player.board
    .filter((c) => c.currentHp <= card.amount + advantageBonus(card.element, c.element))
    .sort((a, b) => (b.atk + b.currentHp) - (a.atk + a.currentHp))[0];
  if (killable && (killable.atk >= 3 || state.player.hp > card.amount + 4)) {
    return { side: 'player', uid: killable.uid };
  }
  if (state.player.hp + state.player.shield <= card.amount) return { side: 'player-hero' };
  const threat = [...state.player.board].sort((a, b) => b.atk - a.atk)[0];
  if (threat && threat.atk >= 5) return { side: 'player', uid: threat.uid };
  return { side: 'player-hero' };
}

// One attack decision at a time, re-evaluated as the board changes.
// Returns { attackerUid, target: {side:'player',uid} | {side:'player-hero'} }.
export function chooseAttack(state) {
  const foe = state.enemy;
  const attackers = foe.board.filter((c) => c.ready && !c.attacked && c.atk > 0);
  if (!attackers.length) return null;
  const guards = state.player.board.filter((c) => c.tags.includes('guard'));
  const legal = guards.length ? guards : state.player.board;

  // Lethal: everything to the face.
  const totalFace = attackers.reduce((s, c) => s + c.atk, 0);
  if (!guards.length && totalFace >= state.player.hp + state.player.shield) {
    return { attackerUid: attackers[0].uid, target: { side: 'player-hero' } };
  }

  // Best favourable trade: kill a creature and survive, element bonus counted.
  let best = null;
  for (const attacker of attackers) {
    for (const defender of legal) {
      const dealt = effectiveDamage(attacker, defender.element);
      const taken = effectiveDamage(defender, attacker.element);
      const kills = dealt >= defender.currentHp;
      const survives = taken < attacker.currentHp;
      let value = -Infinity;
      if (kills && survives) value = defender.atk * 2 + defender.currentHp + 6;
      else if (kills && defender.atk >= attacker.atk + 2) value = defender.atk; // trade up
      else if (guards.length && kills) value = 4; // must clear the Guard anyway
      if (value > (best?.value ?? -Infinity)) {
        best = { value, attackerUid: attacker.uid, target: { side: 'player', uid: defender.uid } };
      }
    }
  }
  if (best && best.value > 0) return best;

  // No good trade: hit the Guard if forced, otherwise go face —
  // unless the player board is overwhelming and a chump block buys a turn.
  const attacker = [...attackers].sort((a, b) => b.atk - a.atk)[0];
  if (guards.length) {
    const guard = [...guards].sort((a, b) => a.currentHp - b.currentHp)[0];
    return { attackerUid: attacker.uid, target: { side: 'player', uid: guard.uid } };
  }
  return { attackerUid: attacker.uid, target: { side: 'player-hero' } };
}
