[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/GitGPT-jpg/tactics-game-entry-1214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/GitGPT-jpg/tactics-game-entry-1214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# Lanternfall Tactics

A turn-based tactics campaign on floating sky-islands at dusk. Five
lantern-bearers — Kael the blade, Mira the sky-archer, Soren the ember mage,
Lian the dawn mender, and Nia the gloam rogue — fight the Ashbound across three
missions: rout the shore raiders, capture the drowned shrine by holding it for
two turns, then face the Ash Warden at the last lantern.

Everything is original and self-contained: canvas-drawn terrain and unit
sprites, WebAudio-synthesised sound, no libraries, no network, no build step.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit the
printed URL). Mouse + keyboard.

- **Select** a lantern-bearer by clicking them or pressing **Tab**. Blue tiles
  are the movement range (terrain costs apply — forest and hills cost 2, the
  cloudsea is impassable, bridges cross it); the dashed line previews the path.
  After moving, the unit can still act; **Esc** undoes the move.
- **Attack** by clicking a red-ringed foe in range. Hover a foe first to see
  the forecast: damage, hit %, crit %, and the counterattack you would take.
  Bows strike at range 2–3 (never point-blank) and gain +1 range on skyhills.
- **Ability [1]** — every hero has a signature move on cooldown: Whirlwind
  (adjacent AoE + stun), Lantern Volley (ranged AoE), Ember Nova (3×3 blast
  that sets foes burning), Mending Light (heal + shield), Shadow Strike (dash
  to a foe and poison them). **Wait [2]**, **End Turn [E]**, **Help [H]**,
  **Mute [M]**, arrows/WASD + Enter for a keyboard cursor, right-click cancels.
- **Terrain matters**: lanternwood grants +25 evade, ruins +15, skyhills +10
  hit. Status effects — burn, poison, stun, shield — tick each phase.
- **Enemy AI** scores every reachable tile and action: it hunts wounded and
  fragile heroes, uses its own abilities, heals its allies, takes cover, and
  contests the shrine.
- **Boons**: after each mission choose 1 of 3 (vitality, damage, movement,
  faster cooldowns, starting shields, luck). The squad heals between missions.
  Finish the campaign for a score and an S/A/B/C grade.

## Layout

- `game/` — the playable static game (`index.html` + `src/*.js` modules).
- `main.ts` — copies `game/` and `screenshots/` into `$MAKEFUN_OUTPUT_DIR`
  and writes `dossier.json` via the vendored make.fun game library.
- `serve.ts` — a tiny static server for local play/screenshots.
- `screenshots/` — title, mid-battle, ability combat, and campaign victory
  (deterministic via `?shot=title|battle|combat|victory&seed=7`).
