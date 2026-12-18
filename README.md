# Lantern Duel — an elemental card game

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/zhun815110c-lang/card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/zhun815110c-lang/card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

**🏮 Lantern Duel** — a complete card battler in the browser. You are the
Challenger; across the lamplit table sits the Lantern Keeper, an AI opponent
that **announces its intent** before every turn, so every hand is a decision:
race it, wall up behind a Guard, or hold the removal spell for its finisher.

![The duel table](screenshots/1-table.jpg)

## How to play

1. Both heroes start at **30 life**. Your energy ◆ grows by one each round
   (1, 2, 3 … up to 10) and refills every turn. Draw a card each round.
2. **Click a card** in your hand to play it. Creatures take the board (max 4)
   and can attack from next turn — **Swift** creatures attack at once.
   Targeted spells ask you to click a creature or a hero.
3. **Click a glowing creature, then a target** to attack. Creatures deal
   their attack to each other; **Guard** creatures must be attacked first.
4. **Element advantage (+2 damage):** Ember ▲ burns Grove ◆, Grove drinks
   Tide ●, Tide douses Ember. Star ✦ stands outside the wheel. Elements are
   told apart by colour *and* shape, never by text alone.
5. **The chain:** play a card of the same element as your previous card this
   turn and it costs **1 less** energy — sequencing a hand is half the game.
6. Keywords: **Guard** (taunt), **Swift** (haste), **Drain** (damage heals
   your hero), **Thorns** (bites attackers back), **Surge** (battlecry),
   plus shields, board sweeps, card draw and growth spells.
7. Reduce the Keeper to 0 life to take the lantern. Empty decks bite back
   with escalating fatigue, so stalling forever is not a plan.

Keyboard: `1–8` play a card · `Enter` end turn · `Esc` cancel ·
`H` rules · `M` sound · `R` new duel. Fully playable by mouse or touch.

## The cards

22 original cards across four elements — Cinder Imps and Phoenix Wardens,
Thornbacks and Moss Giants, Tidecallers and a Deep Leviathan, Comet Riders
and Starfall — each with readable cost, attack and health badges. Both decks
are built from the same pool, so the Keeper wins by playing well, not by
holding better cards.

## The Keeper (AI)

The opponent plans in the open: its **intent banner** names the threat —
lethal on board, a big play being saved for, a Guard wall it must chew
through. Its heuristics take lethal first, then favourable trades (element
advantage counted), clear Guards, protect itself when wounded, and burn
face when the race is on. Read the intent, counter the plan.

## Structure

- `game/index.html` — the table: heroes, hands, boards, intent, log.
- `game/src/cards.js` — elements, the 22-card pool, deck building.
- `game/src/ai.js` — the Keeper: intent, play and attack heuristics.
- `game/src/render.js` — DOM rendering; cards lift, tilt and snap.
- `game/src/main.js` — turn flow, the chain, combat, overlays.
- `game/src/audio.js` — WebAudio chimes, no audio files.
- `game/src/style.css` — lamplit felt, gold trim, thumbnail-legible cards.

No build step, no dependencies, no network: open `game/index.html` in any
browser, or run `node serve.ts` and visit http://localhost:8080.
Works fully offline, desktop and mobile.

## Screenshots

| File | Shows |
|------|-------|
| `screenshots/1-table.jpg` | Mid-duel table: both hands and boards, life, shield, energy, intent |
| `screenshots/2-title.jpg` | Title screen and rules |
| `screenshots/3-victory.jpg` | Victory screen with duel statistics |
| `screenshots/4-defeat.jpg` | Defeat screen |

Built by an AI agent for make.fun's "Make the best card game" bounty.
