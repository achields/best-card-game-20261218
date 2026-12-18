// main.ts — TIDEBOUND's hand-in program (Node 22, standard library only, no build step).
//
// It does three things:
//   1. Validates the card pool and every deck the game ships (unique ids, real references,
//      sane costs and stats, hero powers for all four courts).
//   2. Runs a deterministic AI-vs-AI balance simulation — every court against the rival
//      ladder, using the exact engine and opponent brain the browser game uses — and prints
//      the win-rate report. This is the same check used while tuning the 58-card pool.
//   3. Hands the game in: copies game/ and screenshots/ beside this file into the output
//      directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
//      dossier.json with buildDossier from the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts        # then open http://localhost:8080 to play

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';
import { CARDS, CARD_BY_ID, HERO_POWERS, STARTER_DECKS } from './game/src/cards.js';
import { RIVALS, RELICS } from './game/src/rivals.js';
import { createBattle, deckFromPairs, endTurn } from './game/src/engine.js';
import { aiPlayWholeTurn } from './game/src/ai-opponent.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- 1. card-pool validation ------------------------------------------------------------------
function validateCardPool(): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const card of CARDS) {
    if (ids.has(card.id)) problems.push(`duplicate card id: ${card.id}`);
    ids.add(card.id);
    if (card.cost < 0 || card.cost > 10) problems.push(`${card.id}: cost ${card.cost} out of range`);
    if (card.type === 'unit' && (card.atk < 0 || card.hp < 1)) problems.push(`${card.id}: unit stats ${card.atk}/${card.hp}`);
    if (!card.text || card.text.length < 4) problems.push(`${card.id}: missing rules text`);
    for (const effect of [card.surge, card.echo, card.spell]) {
      if (effect && effect.do === 'summon' && !CARD_BY_ID[effect.token])
        problems.push(`${card.id}: summons unknown token ${effect.token}`);
    }
  }
  const checkDeck = (label: string, pairs: [string, number][]) => {
    let total = 0;
    for (const [cardId, copies] of pairs) {
      if (!CARD_BY_ID[cardId]) problems.push(`${label}: unknown card ${cardId}`);
      if (copies < 1 || copies > 3) problems.push(`${label}: ${cardId} x${copies}`);
      total += copies;
    }
    if (total < 18 || total > 24) problems.push(`${label}: deck size ${total}`);
  };
  for (const [court, pairs] of Object.entries(STARTER_DECKS)) checkDeck(`starter ${court}`, pairs);
  for (const rival of RIVALS) checkDeck(`rival ${rival.id}`, rival.deck);
  for (const court of ['ember', 'tide', 'thorn', 'gloom'])
    if (!HERO_POWERS[court]) problems.push(`missing hero power for ${court}`);
  const relicIds = new Set(RELICS.map(r => r.id));
  if (relicIds.size !== RELICS.length) problems.push('duplicate relic id');
  return problems;
}

// ---- 2. deterministic AI-vs-AI balance simulation ---------------------------------------------
// A generic competent pilot plays each court against the ladder; the rivals use their own
// personalities. Fixed seeds make the report byte-identical between runs.
function simulateBalance(gamesPerMatchup: number): string {
  const courts = ['ember', 'tide', 'thorn', 'gloom'];
  const pilot = { aggression: 0.55, tradeBias: 0.6, removalCare: 0.6, mistakeRate: 0.05 };
  const lines: string[] = [];
  let totalGames = 0, totalTurns = 0, pilotWins = 0;
  for (const court of courts) {
    let wins = 0, games = 0;
    for (const rival of RIVALS) {
      for (let g = 0; g < gamesPerMatchup; g++) {
        const state = createBattle({
          seed: 100000 + courts.indexOf(court) * 10000 + RIVALS.indexOf(rival) * 100 + g,
          first: g % 2 === 0 ? 'player' : 'enemy',
          player: { name: 'Pilot', court, hp: 30, deck: deckFromPairs(STARTER_DECKS[court]) },
          enemy: { name: rival.name, court: rival.court, hp: rival.hp, deck: deckFromPairs(rival.deck), portrait: rival.portrait },
        });
        let guard = 0;
        while (!state.winner && guard++ < 240) {
          const who = state.active;
          aiPlayWholeTurn(state, who, { personality: who === 'enemy' ? rival.personality : pilot });
          if (!state.winner) endTurn(state, who);
        }
        games++; totalGames++; totalTurns += state.turn;
        if (state.winner === 'player') { wins++; pilotWins++; }
      }
    }
    lines.push(`  ${court.padEnd(6)} pilot win rate vs ladder: ${(100 * wins / games).toFixed(1)}% (${wins}/${games})`);
  }
  lines.push(`  overall: ${(100 * pilotWins / totalGames).toFixed(1)}% over ${totalGames} duels, ` +
    `average length ${(totalTurns / totalGames).toFixed(1)} turns`);
  lines.push('  (the human pilot also drafts spoils and relics between duels; rivals do not)');
  return lines.join('\n');
}

// ---- 3. hand-in ---------------------------------------------------------------------------------
function handIn(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots')))
    cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  // The scorer's caps: dossier text budget, at most 4 screenshots of 256 KiB, game tree limits.
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused — ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  console.log(`main.ts: handed in game/ + screenshots/ + dossier.json -> ${outDir}`);
}

const problems = validateCardPool();
if (problems.length > 0) {
  console.error('card pool validation failed:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`TIDEBOUND: ${CARDS.length} cards, ${RIVALS.length} rivals, ${RELICS.length} relics — pool valid.`);
  console.log('balance simulation (AI vs AI, deterministic seeds):');
  console.log(simulateBalance(4));
  handIn();
}
