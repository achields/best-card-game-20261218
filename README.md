# TIDEBOUND — a card duel of the drowned sky

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/achields/best-card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/achields/best-card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Entry for [Make the best card game](https://make.fun/bounty/best-card-game-20261218-0000) on make.fun: a complete, original card game that plays offline in a desktop browser from static files — no network requests, no libraries, no image or audio files. Every illustration is procedural inline SVG and every sound is synthesised with WebAudio.

![The battle table: three sky-lanes, both heroes, both hands](screenshots/01-battle.jpg)

## The game

Four sky-courts duel over a drowned sky. **Ember** burns fast, **Tide** outlasts, **Thorn** grows an army from a seed, **Gloom** wins by whispers. Units deploy into **three lanes** — the West Wind, the Zenith and the East Wind — and fight the enemy across their own lane. Strike the rival hero when a lane is clear, fly over a held lane with **Skybound**, or hide behind a **Guard** wall. Win duels to climb the **Ashen Ladder**: a seven-duel roguelite expedition against eight named rivals, drafting a new card, a relic, a rest or a forge upgrade after every victory while your hero's health carries over.

### Systems

- **58 collectible cards** (12 per court + 10 neutral skyfarers): units, spells and charms, commons to legendaries, plus summoned tokens
- **9 keywords** — Guard, Rush, Venom, Aegis, Drain, Twinstrike, Skybound, Veiled, Kindle — plus **Surge** (on play) and **Echo** (on death) triggers, all resolved by one data-driven effect interpreter
- **Lane combat**: Guard walls, lane pressure, skybound face damage, fatigue, hand-limit burns, opening mulligan
- **4 hero powers**, one per court; mana curve to 10; armor; a Phoenix Down death-save
- **8 rival duelists** with hand-built decks and personalities (aggression, trade appetite, removal care) driving an **evaluating AI**: lethal checks, removal discipline, lane placement, trade pricing — never random plays
- **Roguelite expedition**: 7 duels, 1-of-3 spoil drafts, **12 relics**, forge upgrades that permanently grow deck cards, carried health, run chronicle stats; plus a Quick Duel mode and 3 difficulties
- **Feel**: fanned hand with hover preview, floating damage numbers, particle bursts, screen shake, turn banners, synthesised SFX and ambient pad, mouse + keyboard (1–9, Enter, Esc, H, M)
- **Deterministic seeds**: `?seed=123` replays the same sky; `?screen=battle|victory|defeat` renders curated states (that is how the screenshots were taken — real renders of the game's own code)

## Play it

```sh
node serve.ts        # http://localhost:8080
```

Any static file server pointed at `game/` works the same. Node 22.18+ for the tooling; the game itself is plain HTML/CSS/ES modules.

## Hand it in / verify

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` validates the card pool and every deck, runs a deterministic AI-vs-AI balance simulation (the same engine and opponent brain as the browser game) and prints the win-rate report, then copies `game/` + `screenshots/` to the output directory and writes `dossier.json` via the vendored make.fun library.

## Source map

| File | Job |
| --- | --- |
| `game/index.html` | Page skeleton: title, battle table, end screens, overlays |
| `game/css/game.css` | Table, cards, screens, animations (1280×800 stage) |
| `game/src/cards.js` | The 58-card pool, courts, keyword glossary, hero powers, starter decks |
| `game/src/rivals.js` | 8 rivals with decks + personalities, 12 relics, difficulties |
| `game/src/engine.js` | Battle rules: lanes, mana, keywords, effect resolution, fatigue, relics |
| `game/src/ai-opponent.js` | Evaluating rival brain: lethal, trades, removal, lane pressure |
| `game/src/art.js` | Procedural SVG: 58 card illustrations, portraits, sigils, skyline |
| `game/src/render-table.js` | Battle table DOM: heroes, lanes, hands, piles, chronicle rail |
| `game/src/screens.js` | Title, mulligan, rules overlay, victory draft, defeat |
| `game/src/fx-and-sound.js` | WebAudio synthesiser + floating text, particles, shake |
| `game/src/main.js` | Screen flow, run state, input, AI pacing, seeds, showcase states |
| `main.ts` | Pool validation, balance simulation, dossier hand-in |
| `serve.ts` | Local static server for play-testing |

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
