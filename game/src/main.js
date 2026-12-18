// main.js — TIDEBOUND's conductor: screen flow (title → mulligan → battle → spoil draft →
// next duel), the expedition run state (growing deck, relics, carried health, chronicle
// stats), mouse and keyboard input, AI turn pacing, event-driven effects and sound, stage
// scaling, and the deterministic ?seed= / ?screen= states used for screenshots and replays.

import { CARDS, STARTER_DECKS, cardDef } from './cards.js';
import {
  attackTargets, createBattle, deckFromPairs, declareAttack, effectiveCost, endTurn,
  findUnit, legalTargetsFor, makeCardInstance, makeRng, playCard, playabilityOf,
  rngInt, shuffleWith, summonUnit, useHeroPower,
} from './engine.js';
import { aiTakeOneAction } from './ai-opponent.js';
import { DIFFICULTIES, LADDER, RELICS, RIVALS, rivalById } from './rivals.js';
import { renderBattle, cardElement } from './render-table.js';
import {
  renderDefeatScreen, renderHelp, renderMulligan, renderTitleScreen, renderVictoryScreen,
} from './screens.js';
import { SoundBoard, burstParticles, shakeStage, spawnFloatingText, stagePointOf } from './fx-and-sound.js';

const $ = id => document.getElementById(id);
const refs = {
  stage: $('stage'), titleScreen: $('title-screen'), battleScreen: $('battle-screen'),
  endScreen: $('end-screen'), enemyRow: $('enemy-row'), lanes: $('lanes'), playerRow: $('player-row'),
  hintBar: $('hint-bar'), turnBanner: $('turn-banner'), cardPreview: $('card-preview'),
  railTitle: $('rail-title'), ladderPips: $('ladder-pips'), railSub: $('rail-sub'),
  relicRow: $('relic-row'), combatLog: $('combat-log'), fxLayer: $('fx-layer'),
  mulliganOverlay: $('mulligan-overlay'), helpOverlay: $('help-overlay'),
};
const sound = new SoundBoard();
const params = new URLSearchParams(location.search);
const urlSeed = params.get('seed') ? Number(params.get('seed')) : null;

const app = {
  screen: 'title',
  title: { court: 'ember', difficulty: 'adept', mode: 'expedition' },
  run: null,
  battle: null,
  rival: null,
  selection: null, // {kind:'card'|'attacker'|'power', ...}
  busy: false,
  justSummonedUids: new Set(),
  showcase: false,
};

// ---- stage scaling: the table is a fixed 1280x800 plane, letterboxed to the window ---------
function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  refs.stage.style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();

function showScreen(name) {
  app.screen = name;
  refs.titleScreen.classList.toggle('active', name === 'title');
  refs.battleScreen.classList.toggle('active', name === 'battle');
  refs.endScreen.classList.toggle('active', name === 'end');
}

// ---- title ----------------------------------------------------------------------------------
function showTitle() {
  showScreen('title');
  renderTitleScreen(refs, { ...app.title, soundOn: sound.enabled }, {
    onCourt: court => { app.title.court = court; sound.play('click'); showTitle(); },
    onDifficulty: difficulty => { app.title.difficulty = difficulty; sound.play('click'); showTitle(); },
    onMode: mode => { app.title.mode = mode; sound.play('click'); showTitle(); },
    onStart: () => { sound.ensureContext(); sound.startAmbient(); startRun(); },
    onHelp: () => toggleHelp(true),
    onSound: () => { sound.enabled = !sound.enabled; if (!sound.enabled) sound.stopAmbient(); showTitle(); },
  });
}

function toggleHelp(open) {
  if (open) renderHelp(refs, { onClose: () => toggleHelp(false) });
  refs.helpOverlay.classList.toggle('visible', open);
}

// ---- run / expedition state -----------------------------------------------------------------
function startRun() {
  const seed = urlSeed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = makeRng(seed);
  const quick = app.title.mode === 'quick';
  app.run = {
    mode: app.title.mode, court: app.title.court, difficulty: app.title.difficulty,
    seed, rng,
    deckList: deckFromPairs(STARTER_DECKS[app.title.court])
      .map(c => ({ cardId: c.cardId, bonusAtk: 0, bonusHp: 0, costDelta: 0 })),
    hp: 30, maxHp: 30, relics: [],
    duelIndex: 0, total: quick ? 1 : LADDER.length,
    results: [], lastRewardLine: '',
    stats: { cardsPlayed: 0, unitsSummoned: 0, unitsSlain: 0, damageToHero: 0, healingDone: 0, duelsWon: 0 },
  };
  startDuel();
}

function currentRival() {
  const run = app.run;
  if (run.mode === 'quick') return RIVALS[rngInt(run.rng, RIVALS.length)];
  return rivalById(LADDER[run.duelIndex]);
}

function startDuel() {
  const run = app.run;
  const rival = currentRival();
  app.rival = rival;
  const diff = DIFFICULTIES[run.difficulty];
  const playerDeck = run.deckList.map(c => makeCardInstance(c.cardId, c));
  const enemyDeck = deckFromPairs(rival.deck);
  app.battle = createBattle({
    seed: (run.seed + run.duelIndex * 7919) >>> 0,
    first: run.mode === 'quick' ? (run.rng() < 0.5 ? 'player' : 'enemy')
      : (run.duelIndex % 2 === 0 ? 'player' : 'enemy'),
    player: { name: 'You, the Lantern-Bearer', court: run.court, hp: run.hp, deck: playerDeck, relics: [...run.relics] },
    enemy: {
      name: rival.name, court: rival.court, hp: Math.max(10, rival.hp + diff.rivalHpDelta),
      deck: enemyDeck, portrait: rival.portrait,
    },
    openingHand: { player: 4, enemy: 4 + diff.rivalHandDelta },
  });
  app.battle.enemy.title = rival.title;
  app.selection = null;
  app.busy = false;
  app.battle.events.length = 0;
  showScreen('battle');
  renderCurrentBattle(`⚔ Duel ${run.duelIndex + 1}: ${rival.name}. ${rival.intro}`);
  showMulligan();
}

function showMulligan() {
  const tossed = new Set();
  const draw = () => renderMulligan(refs, app.battle.player.hand, tossed, app.rival, {
    onToggle: uid => { tossed.has(uid) ? tossed.delete(uid) : tossed.add(uid); sound.play('click'); draw(); },
    onConfirm: () => {
      const battle = app.battle;
      if (tossed.size) {
        const kept = battle.player.hand.filter(c => !tossed.has(c.uid));
        const back = battle.player.hand.filter(c => tossed.has(c.uid));
        battle.player.hand = kept;
        battle.player.deck.push(...back);
        shuffleWith(battle.rng, battle.player.deck);
        for (let i = 0; i < back.length; i++) battle.player.hand.push(battle.player.deck.pop());
      }
      refs.mulliganOverlay.classList.remove('visible');
      sound.play('turn');
      banner(app.battle.active === 'player' ? 'Your Turn' : `${app.rival.name.split(' ')[0]}'s Turn`);
      renderCurrentBattle(app.battle.active === 'player'
        ? 'Your turn — click a glowing card, or a ready unit to attack.'
        : `${app.rival.name} moves first…`);
      if (app.battle.active === 'enemy') setTimeout(runAiTurn, 900);
    },
  });
  draw();
  refs.mulliganOverlay.classList.add('visible');
}

// ---- battle rendering + interaction state ---------------------------------------------------
function uiState(hint) {
  const battle = app.battle;
  const targetableUids = new Set();
  const targetableHeroes = new Set();
  let choosableLanes = false;
  const sel = app.selection;
  if (sel && battle) {
    if (sel.stage === 'lane') choosableLanes = true;
    if (sel.stage === 'target') {
      for (const t of sel.targets) {
        if (t.kind === 'unit') targetableUids.add(t.uid);
        else targetableHeroes.add(t.who);
      }
    }
    if (sel.kind === 'attacker') {
      const unit = findUnit(battle, sel.uid);
      if (unit) for (const t of attackTargets(battle, 'player', unit)) {
        if (t.kind === 'unit') targetableUids.add(t.uid);
        else targetableHeroes.add(t.who);
      }
    }
  }
  const hasPlayableCard = battle && battle.active === 'player' && battle.player.hand
    .some(c => playabilityOf(battle, 'player', c).ok);
  const hasReadyAttacker = battle && battle.player.units.some(u => u.attacksLeft > 0);
  return {
    hint: hint ?? defaultHint(),
    selectedCardUid: sel && sel.kind === 'card' ? sel.cardUid : null,
    selectedAttackerUid: sel && sel.kind === 'attacker' ? sel.uid : null,
    targetableUids, targetableHeroes, choosableLanes,
    powerArmed: !!(sel && sel.kind === 'power'),
    busy: app.busy, justSummonedUids: app.justSummonedUids,
    hasPlayableCard, hasReadyAttacker,
    run: {
      mode: app.run.mode, duelIndex: app.run.duelIndex, total: app.run.total,
      results: app.run.results,
      rivalLine: `<b style="color:#ffe9a8">${app.rival.name}</b> · ${app.rival.title}` +
        (app.run.lastRewardLine ? `<br>${app.run.lastRewardLine}` : ''),
    },
  };
}

function defaultHint() {
  const battle = app.battle;
  if (!battle || battle.winner) return '';
  if (app.busy) return `${app.rival.name} is thinking…`;
  if (battle.active !== 'player') return '';
  const sel = app.selection;
  if (sel) return sel.hint || '';
  const playable = battle.player.hand.some(c => playabilityOf(battle, 'player', c).ok);
  const ready = battle.player.units.some(u => u.attacksLeft > 0);
  if (playable && ready) return 'Your turn — play a glowing card, or click a green-ringed unit to attack.';
  if (playable) return 'Your turn — click a glowing card to play it.';
  if (ready) return 'Your turn — click a green-ringed unit to attack, then choose its target.';
  return 'Nothing left to do — End Turn when ready.';
}

function renderCurrentBattle(hint) {
  renderBattle(refs, app.battle, uiState(hint), battleHandlers);
}

const battleHandlers = {
  onHandCard(cardInst) {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    if (battle.active !== 'player' || battle.winner) return;
    const check = playabilityOf(battle, 'player', cardInst);
    const def = cardDef(cardInst.cardId);
    if (!check.ok) { sound.play('error'); renderCurrentBattle(`Cannot play ${def.name}: ${check.reason}.`); return; }
    sound.play('click');
    if (def.type === 'unit') {
      app.selection = { kind: 'card', cardUid: cardInst.uid, stage: 'lane',
        hint: `Deploy ${def.name} — click a lane (West Wind, Zenith or East Wind).` };
    } else if (check.needsTarget) {
      const effect = def.spell || def.charm;
      app.selection = { kind: 'card', cardUid: cardInst.uid, stage: 'target',
        targets: legalTargetsFor(battle, 'player', effect),
        hint: `${def.name} — click a highlighted target.` };
    } else {
      performPlayerAction(() => playCard(battle, 'player', cardInst.uid, {}));
      return;
    }
    renderCurrentBattle();
  },
  onLane(lane) {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    const sel = app.selection;
    if (!sel || sel.stage !== 'lane') return;
    if (sel.kind === 'power') {
      performPlayerAction(() => useHeroPower(battle, 'player', { lane }));
      return;
    }
    const cardInst = battle.player.hand.find(c => c.uid === sel.cardUid);
    const def = cardDef(cardInst.cardId);
    if (def.surge && def.surge.target && def.surge.target.startsWith('choose')) {
      const targets = legalTargetsFor(battle, 'player', def.surge);
      if (targets.length) {
        app.selection = { kind: 'card', cardUid: sel.cardUid, stage: 'target', lane, targets,
          hint: `${def.name}'s Surge — click a highlighted target.` };
        renderCurrentBattle();
        return;
      }
    }
    performPlayerAction(() => playCard(battle, 'player', sel.cardUid, { lane }));
  },
  onUnit(unit, owner) {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    const sel = app.selection;
    if (sel && sel.stage === 'target') {
      if (sel.targets.some(t => t.kind === 'unit' && t.uid === unit.uid)) {
        resolveTargetSelection({ kind: 'unit', uid: unit.uid });
      } else { sound.play('error'); renderCurrentBattle('That is not a legal target.'); }
      return;
    }
    if (sel && sel.kind === 'attacker') {
      const attacker = findUnit(battle, sel.uid);
      const legal = attackTargets(battle, 'player', attacker);
      if (legal.some(t => t.kind === 'unit' && t.uid === unit.uid)) {
        const uid = sel.uid;
        performPlayerAction(() => declareAttack(battle, 'player', uid, { kind: 'unit', uid: unit.uid }));
      } else if (unit.uid === sel.uid) {
        app.selection = null; renderCurrentBattle();
      } else {
        sound.play('error');
        renderCurrentBattle(legal.length && legal.every(t => t.kind === 'unit')
          ? 'A Guard bars that lane — it must be attacked first.'
          : 'That unit cannot be reached from this lane.');
      }
      return;
    }
    if (owner === 'player' && battle.active === 'player' && unit.attacksLeft > 0 && !battle.winner) {
      app.selection = { kind: 'attacker', uid: unit.uid,
        hint: `${unit.name} readies — click a highlighted enemy, or the rival hero.` };
      sound.play('click');
      renderCurrentBattle();
    }
  },
  onHero(who) {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    const sel = app.selection;
    if (sel && sel.stage === 'target' && sel.targets.some(t => t.kind === 'hero' && t.who === who)) {
      resolveTargetSelection({ kind: 'hero', who });
      return;
    }
    if (sel && sel.kind === 'attacker' && who === 'enemy') {
      const attacker = findUnit(battle, sel.uid);
      const legal = attackTargets(battle, 'player', attacker);
      if (legal.some(t => t.kind === 'hero')) {
        const uid = sel.uid;
        performPlayerAction(() => declareAttack(battle, 'player', uid, { kind: 'hero', who: 'enemy' }));
      } else {
        sound.play('error');
        renderCurrentBattle('The lane is held — clear it, or send a Skybound unit over it.');
      }
    }
  },
  onHeroPower() {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    const effect = battle.player.power.effect;
    sound.play('click');
    if (effect.target && effect.target.startsWith('choose')) {
      app.selection = { kind: 'power', stage: 'target',
        targets: legalTargetsFor(battle, 'player', effect),
        hint: `${battle.player.power.name} — click a highlighted target.` };
      renderCurrentBattle();
    } else if (effect.lane === 'choose') {
      app.selection = { kind: 'power', stage: 'lane',
        hint: `${battle.player.power.name} — click a lane to seed.` };
      renderCurrentBattle();
    } else {
      performPlayerAction(() => useHeroPower(battle, 'player', {}));
    }
  },
  onEndTurn() {
    if (app.busy || app.showcase) return;
    const battle = app.battle;
    if (battle.active !== 'player' || battle.winner) return;
    app.selection = null;
    sound.play('turn');
    const positions = capturePositions();
    endTurn(battle, 'player');
    renderCurrentBattle();
    drainEventFx(positions);
    if (checkDuelEnd()) return;
    banner(`${app.rival.name.split(' ')[0]}'s Turn`);
    setTimeout(runAiTurn, 750);
  },
  onHoverCard(def) {
    if (!def) { refs.cardPreview.classList.remove('visible'); return; }
    refs.cardPreview.replaceChildren(cardElement(def));
    refs.cardPreview.classList.add('visible');
  },
};

function resolveTargetSelection(target) {
  const battle = app.battle;
  const sel = app.selection;
  if (sel.kind === 'power') {
    performPlayerAction(() => useHeroPower(battle, 'player', { target }));
  } else {
    performPlayerAction(() => playCard(battle, 'player', sel.cardUid, { lane: sel.lane, target }));
  }
}

// Run one player action, then render and play its effects; check for the duel's end.
function performPlayerAction(action) {
  const positions = capturePositions();
  app.selection = null;
  const result = action();
  if (result && result.ok === false) { sound.play('error'); renderCurrentBattle(`Not possible: ${result.error}.`); return; }
  renderCurrentBattle();
  drainEventFx(positions);
  checkDuelEnd();
}

// ---- AI turn pacing ---------------------------------------------------------------------------
function runAiTurn() {
  const battle = app.battle;
  if (!battle || battle.winner || battle.active !== 'enemy') return;
  app.busy = true;
  renderCurrentBattle();
  const diff = DIFFICULTIES[app.run.difficulty];
  const ctx = {
    personality: app.rival.personality,
    mistakeRate: app.rival.personality.mistakeRate * diff.mistakeScale,
  };
  const step = () => {
    if (app.battle !== battle) return;
    const positions = capturePositions();
    const action = aiTakeOneAction(battle, 'enemy', ctx);
    renderCurrentBattle();
    drainEventFx(positions);
    if (battle.winner) { app.busy = false; checkDuelEnd(); return; }
    if (action) { setTimeout(step, 680); return; }
    setTimeout(() => {
      const pos = capturePositions();
      endTurn(battle, 'enemy');
      app.busy = false;
      renderCurrentBattle();
      drainEventFx(pos);
      if (checkDuelEnd()) return;
      banner('Your Turn');
      sound.play('turn');
    }, 520);
  };
  setTimeout(step, 420);
}

function banner(text) {
  refs.turnBanner.textContent = text;
  refs.turnBanner.classList.remove('show');
  void refs.turnBanner.offsetWidth;
  refs.turnBanner.classList.add('show');
}

// ---- event effects: sound, floating numbers, particles ---------------------------------------
function capturePositions() {
  const map = new Map();
  refs.battleScreen.querySelectorAll('.unit').forEach(node => {
    map.set(Number(node.dataset.uid), stagePointOf(node, refs.stage));
  });
  const enemyPortrait = refs.enemyRow.querySelector('.hero-portrait');
  const playerPortrait = refs.playerRow.querySelector('.hero-portrait');
  if (enemyPortrait) map.set('hero:enemy', stagePointOf(enemyPortrait, refs.stage));
  if (playerPortrait) map.set('hero:player', stagePointOf(playerPortrait, refs.stage));
  return map;
}

function drainEventFx(positions) {
  const battle = app.battle;
  const events = battle.events.splice(0);
  app.justSummonedUids = new Set(events.filter(e => e.type === 'summon').map(e => e.uid));
  if (app.justSummonedUids.size) renderCurrentBattle();
  const pointFor = (uid, fallbackLane) => {
    const node = refs.battleScreen.querySelector(`.unit[data-uid="${uid}"]`);
    if (node) return stagePointOf(node, refs.stage);
    if (positions && positions.has(uid)) return positions.get(uid);
    return { x: 300 + (fallbackLane ?? 1) * 330, y: 320 };
  };
  for (const event of events) {
    switch (event.type) {
      case 'play': sound.play('playCard'); break;
      case 'summon': {
        sound.play('summon');
        const p = pointFor(event.uid, event.lane);
        burstParticles(refs.fxLayer, p.x, p.y, '#ffd98a', 12);
        break;
      }
      case 'attack': sound.play('attack'); break;
      case 'unitDamage': {
        sound.play('hit');
        const p = pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 30, `-${event.amount}`);
        const node = refs.battleScreen.querySelector(`.unit[data-uid="${event.uid}"]`);
        if (node) node.classList.add('hurt-flash');
        break;
      }
      case 'heroDamage': {
        sound.play('heroHit');
        const p = positions.get(`hero:${event.who}`) || { x: 120, y: 80 };
        spawnFloatingText(refs.fxLayer, p.x, p.y - 34, `-${event.amount}`, 'dmg big');
        if (event.who === 'player') shakeStage(refs.stage, 1);
        break;
      }
      case 'heroHeal': case 'unitHeal': {
        sound.play('heal');
        const p = event.type === 'heroHeal'
          ? (positions.get(`hero:${event.who}`) || { x: 120, y: 700 }) : pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 30, `+${event.amount}`, 'heal');
        break;
      }
      case 'death': {
        sound.play('death');
        const p = pointFor(event.uid, event.lane);
        burstParticles(refs.fxLayer, p.x, p.y, '#b9a8ff', 16);
        break;
      }
      case 'spellCast': sound.play('spell'); break;
      case 'heroPower': sound.play('spell'); break;
      case 'freeze': {
        sound.play('freeze');
        const p = pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 30, '❄ FROZEN', 'info');
        break;
      }
      case 'aegisPop': {
        sound.play('aegis');
        const p = pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 30, '◈ AEGIS', 'info');
        break;
      }
      case 'venomKill': {
        const p = pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 44, '☠ VENOM', 'info');
        break;
      }
      case 'buff': {
        const p = pointFor(event.uid);
        spawnFloatingText(refs.fxLayer, p.x, p.y - 30, `+${event.atk}/+${event.hp}`, 'heal');
        break;
      }
      case 'fatigue': {
        const p = positions.get(`hero:${event.who}`) || { x: 120, y: 80 };
        spawnFloatingText(refs.fxLayer, p.x, p.y - 58, 'FATIGUE', 'info');
        break;
      }
      case 'deathSave': {
        const p = positions.get(`hero:${event.who}`) || { x: 120, y: 700 };
        spawnFloatingText(refs.fxLayer, p.x, p.y - 58, '🪶 PHOENIX DOWN', 'info');
        burstParticles(refs.fxLayer, p.x, p.y, '#ffb347', 26);
        break;
      }
      case 'draw': if (event.who === 'player' && !event.opening) sound.play('draw'); break;
      default: break;
    }
  }
  setTimeout(() => { app.justSummonedUids = new Set(); }, 600);
}

// ---- duel end, spoils, and the climb ----------------------------------------------------------
function checkDuelEnd() {
  const battle = app.battle;
  if (!battle.winner) return false;
  app.busy = true;
  const run = app.run;
  const won = battle.winner === 'player';
  const s = battle.player.stats;
  run.stats.cardsPlayed += s.cardsPlayed;
  run.stats.unitsSummoned += s.unitsSummoned;
  run.stats.unitsSlain += s.unitsSlain;
  run.stats.damageToHero += s.damageToHero;
  run.stats.healingDone += s.healingDone;
  run.results[run.duelIndex] = won ? 'won' : 'lost';
  if (won) run.stats.duelsWon += 1;
  run.hp = Math.max(1, battle.player.hp);
  banner(won ? 'VICTORY' : 'DEFEAT');
  sound.play(won ? 'victory' : 'defeat');
  setTimeout(() => { app.busy = false; won ? showVictory() : showDefeat(); }, 1500);
  return true;
}

function runStats() {
  const run = app.run;
  return {
    ...run.stats, duelsTotal: run.total,
    deckSize: run.deckList.length, relicCount: run.relics.length,
  };
}

function draftCardOptions() {
  const run = app.run;
  const pool = CARDS.filter(c => c.court === run.court || c.court === 'neutral');
  const weights = { common: 52, rare: 30, epic: 12, legend: 6 };
  const options = [];
  let guard = 0;
  while (options.length < 3 && guard++ < 200) {
    const total = pool.reduce((sum, c) => sum + weights[c.rarity], 0);
    let roll = run.rng() * total;
    let picked = pool[0];
    for (const card of pool) { roll -= weights[card.rarity]; if (roll <= 0) { picked = card; break; } }
    if (!options.some(o => o.id === picked.id)) options.push(picked);
  }
  return options;
}

function draftRelicOptions() {
  const run = app.run;
  const pool = RELICS.filter(r => !run.relics.includes(r.id));
  shuffleWith(run.rng, pool);
  return pool.slice(0, 3);
}

function showVictory() {
  const run = app.run;
  const finalWin = run.mode === 'quick' || run.duelIndex >= run.total - 1;
  // Dawn mend between duels; the spoil choice comes on top of it.
  if (!finalWin) run.hp = Math.min(run.maxHp, run.hp + (run.difficulty === 'master' ? 4 : 6));
  const relicDraft = !finalWin && run.duelIndex % 2 === 1 && draftRelicOptions().length > 0;
  const draft = finalWin ? null
    : relicDraft ? { kind: 'relic', options: draftRelicOptions() }
    : { kind: 'card', options: draftCardOptions() };
  showScreen('end');
  sound.play('reward');
  renderVictoryScreen(refs, {
    rival: app.rival, court: run.court, stats: runStats(), results: run.results,
    total: run.total, draft, finalWin, quick: run.mode === 'quick',
  }, {
    onPickCard: def => {
      run.deckList.push({ cardId: def.id, bonusAtk: 0, bonusHp: 0, costDelta: 0 });
      run.lastRewardLine = `Spoil claimed: <b>${def.name}</b> joins your deck (${run.deckList.length} cards).`;
      advanceDuel();
    },
    onPickRelic: relic => {
      run.relics.push(relic.id);
      run.lastRewardLine = `Relic claimed: ${relic.icon} <b>${relic.name}</b>.`;
      advanceDuel();
    },
    onRest: () => {
      run.hp = Math.min(run.maxHp, run.hp + 8);
      run.lastRewardLine = `You rested under the lanterns and mended to <b>${run.hp} health</b>.`;
      advanceDuel();
    },
    onForge: () => {
      const units = run.deckList.filter(c => cardDef(c.cardId).type === 'unit');
      const target = units[rngInt(run.rng, units.length)];
      target.bonusAtk += 1; target.bonusHp += 1;
      run.lastRewardLine = `Forged: <b>${cardDef(target.cardId).name}</b> is now +${target.bonusAtk}/+${target.bonusHp}.`;
      advanceDuel();
    },
    onAgain: () => { app.title.mode = 'expedition'; startRun(); },
    onTitle: showTitle,
  });
}

function advanceDuel() {
  app.run.duelIndex += 1;
  sound.play('turn');
  startDuel();
}

function showDefeat() {
  showScreen('end');
  renderDefeatScreen(refs, {
    rival: app.rival, court: app.run.court, stats: runStats(),
    results: app.run.results, total: app.run.total,
  }, {
    onAgain: () => { app.title.mode = 'expedition'; startRun(); },
    onTitle: showTitle,
  });
}

// ---- keyboard + rail buttons ------------------------------------------------------------------
addEventListener('keydown', event => {
  if (event.key === 'h' || event.key === 'H') {
    toggleHelp(!refs.helpOverlay.classList.contains('visible'));
    return;
  }
  if (event.key === 'm' || event.key === 'M') {
    sound.enabled = !sound.enabled;
    if (!sound.enabled) sound.stopAmbient();
    return;
  }
  if (app.screen !== 'battle' || app.busy || app.showcase) return;
  if (event.key === 'Escape') { app.selection = null; renderCurrentBattle(); return; }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    battleHandlers.onEndTurn();
    return;
  }
  const num = Number(event.key);
  if (num >= 1 && num <= 9 && app.battle && app.battle.player.hand[num - 1]) {
    battleHandlers.onHandCard(app.battle.player.hand[num - 1]);
  }
});
$('rail-help').addEventListener('click', () => toggleHelp(true));
$('rail-sound').addEventListener('click', event => {
  sound.enabled = !sound.enabled;
  event.currentTarget.textContent = sound.enabled ? '🔊 Sound' : '🔇 Muted';
  if (!sound.enabled) sound.stopAmbient(); else sound.startAmbient();
});
$('rail-concede').addEventListener('click', () => {
  if (!app.battle || app.battle.winner || app.showcase) return;
  app.battle.player.hp = 0;
  app.battle.winner = 'enemy';
  renderCurrentBattle();
  checkDuelEnd();
});

// ---- deterministic showcase states (?screen=battle|victory|defeat&seed=N) ----------------------
// Rich, real mid-game states built through the same engine and renderers as live play, so
// screenshots and replays show the game exactly as it plays.
function buildShowcaseRun() {
  app.title = { court: 'ember', difficulty: 'adept', mode: 'expedition' };
  app.run = {
    mode: 'expedition', court: 'ember', difficulty: 'adept', seed: urlSeed ?? 7,
    rng: makeRng(urlSeed ?? 7),
    deckList: [...deckFromPairs(STARTER_DECKS.ember).map(c => ({ cardId: c.cardId, bonusAtk: 0, bonusHp: 0, costDelta: 0 })),
      { cardId: 'skyfire-rite', bonusAtk: 0, bonusHp: 0, costDelta: 0 },
      { cardId: 'phoenix-herald', bonusAtk: 0, bonusHp: 0, costDelta: 0 },
      { cardId: 'sister-of-sparks', bonusAtk: 1, bonusHp: 1, costDelta: 0 }],
    hp: 24, maxHp: 30, relics: ['first-light', 'war-drum', 'phoenix-down'],
    duelIndex: 3, total: LADDER.length, results: ['won', 'won', 'won'],
    lastRewardLine: 'Spoil claimed: <b>Skyfire Rite</b> joins your deck (23 cards).',
    stats: { cardsPlayed: 41, unitsSummoned: 33, unitsSlain: 29, damageToHero: 58, healingDone: 9, duelsWon: 3 },
  };
  app.rival = rivalById('vex');
}

function showcaseBattle() {
  buildShowcaseRun();
  const battle = createBattle({
    seed: urlSeed ?? 7, first: 'player',
    player: { name: 'You, the Lantern-Bearer', court: 'ember', hp: 30,
      deck: deckFromPairs(STARTER_DECKS.ember), relics: [...app.run.relics] },
    enemy: { name: app.rival.name, court: 'tide', hp: 32,
      deck: deckFromPairs(app.rival.deck), portrait: 'vex' },
    openingHand: { player: 0, enemy: 0 },
  });
  app.battle = battle;
  battle.enemy.title = app.rival.title;
  battle.turn = 13;
  battle.active = 'player';
  const P = battle.player, E = battle.enemy;
  P.hp = 24; P.armor = 3; P.mana = 6; P.maxMana = 7; P.powerUsed = false;
  E.hp = 19; E.mana = 2; E.maxMana = 7; E.powerUsed = true;
  P.hand = ['cinderfall', 'sister-of-sparks', 'heart-of-coals', 'skyfire-rite', 'phoenix-herald', 'ash-hound']
    .map(id => makeCardInstance(id));
  E.hand = ['cold-snap', 'undertow', 'tidal-memory', 'storm-petrel', 'moonwell'].map(id => makeCardInstance(id));
  P.deck = P.deck.slice(0, 11);
  E.deck = E.deck.slice(0, 12);
  P.discard = ['cinder-imp', 'lantern-sprite', 'ash-hound', 'ember-acolyte', 'rope-runner', 'tailwind']
    .map(id => makeCardInstance(id));
  E.discard = ['tide-sprite', 'reef-warden', 'moonwell-oracle', 'gull-rider', 'sky-sailor']
    .map(id => makeCardInstance(id));
  const place = (who, cardId, lane, hp, attacksLeft) => {
    const unit = summonUnit(battle, who, cardId, lane);
    unit.hp = hp; unit.attacksLeft = attacksLeft; unit.justPlayed = false;
    return unit;
  };
  place('player', 'magma-brute', 0, 2, 1);       // Kindled: 7 attack showing
  place('player', 'ash-hound', 0, 3, 0);
  place('player', 'phoenix-herald', 1, 6, 1);
  place('player', 'lantern-sprite', 1, 3, 0);
  const dancer = place('player', 'pyre-dancer', 2, 3, 2);
  place('player', 'cinder-imp', 2, 2, 1);
  place('enemy', 'reef-warden', 0, 5, 0);
  place('enemy', 'storm-petrel', 0, 3, 0);
  place('enemy', 'drowned-knight', 1, 3, 0);    // Aegis ring showing
  place('enemy', 'leviathan-calf', 2, 7, 0);
  place('enemy', 'tide-sprite', 2, 1, 0);
  battle.log = [
    { turn: 11, who: 'enemy', text: 'Admiral Vex plays Drowned Knight.' },
    { turn: 11, who: 'enemy', text: 'Storm Petrel strikes You, the Lantern-Bearer for 3.' },
    { turn: 12, who: 'player', text: 'You, the Lantern-Bearer plays Phoenix Herald.' },
    { turn: 12, who: 'player', text: 'Magma Brute attacks Reef Warden (5 vs 1).' },
    { turn: 12, who: 'player', text: 'Lantern Sprite strikes Admiral Vex for 1.' },
    { turn: 13, who: 'enemy', text: 'Admiral Vex uses Moonwell Draught.' },
    { turn: 13, who: 'enemy', text: 'Leviathan Calf holds the East Wind. Guard.' },
    { turn: 13, who: 'system', text: '— Your turn (7 mana) —' },
  ];
  battle.events.length = 0;
  app.selection = { kind: 'attacker', uid: dancer.uid,
    hint: 'Pyre Dancer readies both blades — the Leviathan Calf\'s Guard bars the East Wind. Click it to strike, or press Esc.' };
  showScreen('battle');
  renderCurrentBattle();
}

function showcaseVictory() {
  buildShowcaseRun();
  app.run.duelIndex = 3;
  app.run.results = ['won', 'won', 'won', 'won'];
  app.run.stats.duelsWon = 4;
  app.rival = rivalById('cartographer');
  showScreen('end');
  renderVictoryScreen(refs, {
    rival: app.rival, court: 'ember', stats: runStats(), results: app.run.results,
    total: LADDER.length, finalWin: false, quick: false,
    draft: { kind: 'card', options: [cardDef('skyfire-rite'), cardDef('the-last-cartographer'), cardDef('phoenix-herald')] },
  }, { onPickCard() {}, onPickRelic() {}, onRest() {}, onForge() {}, onAgain() {}, onTitle() {} });
}

function showcaseDefeat() {
  buildShowcaseRun();
  app.run.duelIndex = 4;
  app.run.results = ['won', 'won', 'won', 'won', 'lost'];
  app.run.stats.duelsWon = 4;
  app.rival = rivalById('ulf');
  showScreen('end');
  renderDefeatScreen(refs, {
    rival: app.rival, court: 'ember', stats: runStats(),
    results: app.run.results, total: LADDER.length,
  }, { onAgain() {}, onTitle() {} });
}

// ---- boot -------------------------------------------------------------------------------------
const screenParam = params.get('screen');
if (screenParam === 'battle' || screenParam === 'victory' || screenParam === 'defeat') {
  app.showcase = true;
  ({ battle: showcaseBattle, victory: showcaseVictory, defeat: showcaseDefeat })[screenParam]();
} else {
  showTitle();
}
document.body.dataset.ready = '1';
