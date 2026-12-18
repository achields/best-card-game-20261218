// engine.js — the TIDEBOUND battle engine: three sky-lanes, mana, keywords, effect resolution,
// fatigue, relic hooks and win detection. Pure logic with no DOM and no timers: the browser UI
// (render-table.js), the AI opponent (ai-opponent.js) and the headless balance simulator in
// main.ts all drive the same functions, and every change appends to state.events so the UI can
// animate exactly what the rules did.

import { CARD_BY_ID, HERO_POWERS, cardDef } from './cards.js';
import { relicById } from './rivals.js';

export const LANES = [
  { name: 'West Wind', rune: '༄' },
  { name: 'The Zenith', rune: '☀' },
  { name: 'East Wind', rune: '༅' },
];
export const MAX_UNITS_PER_LANE = 3;
export const MAX_HAND = 10;
export const MAX_MANA = 10;

// Deterministic RNG (mulberry32) so ?seed= replays, screenshots and simulations agree.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rngInt = (rng, n) => Math.floor(rng() * n);
export function shuffleWith(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rngInt(rng, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let uidCounter = 1;
const nextUid = () => uidCounter++;

// A deck entry is a card instance: forge upgrades ride along as stat/cost deltas.
export function makeCardInstance(cardId, mods = {}) {
  return { uid: nextUid(), cardId, bonusAtk: mods.bonusAtk || 0, bonusHp: mods.bonusHp || 0, costDelta: mods.costDelta || 0 };
}
export function deckFromPairs(pairs) {
  const deck = [];
  for (const [cardId, copies] of pairs) for (let i = 0; i < copies; i++) deck.push(makeCardInstance(cardId));
  return deck;
}

function makeSide(who, cfg) {
  return {
    who,
    name: cfg.name,
    court: cfg.court,
    portrait: cfg.portrait || cfg.court,
    hp: cfg.hp, maxHp: cfg.hp, armor: 0,
    mana: 0, maxMana: 0, fatigue: 0,
    deck: cfg.deck, hand: [], discard: [], units: [],
    power: HERO_POWERS[cfg.court], powerUsed: false,
    relics: cfg.relics || [],
    flags: { firstSpellUsed: false, deathSaveUsed: false, turnsTaken: 0 },
    stats: { cardsPlayed: 0, spellsCast: 0, unitsSummoned: 0, damageToHero: 0, healingDone: 0, unitsSlain: 0 },
  };
}

// config: { seed, first: 'player'|'enemy', player: {name,court,hp,deck,relics,portrait},
//           enemy: {...}, openingHand: {player, enemy} }
export function createBattle(config) {
  const rng = makeRng(config.seed ?? 1);
  const state = {
    rng, seed: config.seed ?? 1,
    turn: 0, active: config.first || 'player', winner: null,
    events: [], log: [],
    player: makeSide('player', config.player),
    enemy: makeSide('enemy', config.enemy),
  };
  for (const who of ['player', 'enemy']) {
    shuffleWith(rng, state[who].deck);
    applyRelicBattleStart(state, who);
  }
  const opening = config.openingHand || { player: 4, enemy: 4 };
  for (const who of ['player', 'enemy']) {
    let n = opening[who] + (hasRelic(state[who], 'sky-chart') ? 1 : 0);
    drawCards(state, who, n, { opening: true });
  }
  logLine(state, 'system', `The duel begins: ${state.player.name} vs ${state.enemy.name}.`);
  startTurn(state, state.active);
  return state;
}

export const foeOf = who => (who === 'player' ? 'enemy' : 'player');
export const hasRelic = (side, id) => side.relics.includes(id);
export function logLine(state, who, text) {
  state.log.push({ turn: state.turn, who, text });
  if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
}
const emit = (state, event) => state.events.push(event);

function applyRelicBattleStart(state, who) {
  const side = state[who];
  if (hasRelic(side, 'first-light')) side.maxMana += 1;
  if (hasRelic(side, 'thornmail')) side.armor += 6;
}

export function unitAttackValue(unit) {
  return unit.atk + (unit.keywords.includes('kindle') && unit.hp < unit.maxHp ? 2 : 0);
}
export const unitsInLane = (side, lane) => side.units.filter(u => u.lane === lane);
export const findUnit = (state, uid) =>
  state.player.units.find(u => u.uid === uid) || state.enemy.units.find(u => u.uid === uid) || null;
export const ownerOfUnit = (state, unit) => (state.player.units.includes(unit) ? 'player' : 'enemy');

export function effectiveCost(state, who, cardInst) {
  const def = cardDef(cardInst.cardId);
  let cost = def.cost + (cardInst.costDelta || 0);
  const side = state[who];
  if (def.type === 'spell' && hasRelic(side, 'gloomveil') && !side.flags.firstSpellUsed) cost -= 2;
  return Math.max(0, cost);
}
export function heroPowerCost(state, who) {
  const side = state[who];
  return Math.max(0, side.power.cost - (hasRelic(side, 'coin-of-winds') ? 1 : 0));
}

export function drawCards(state, who, n, opts = {}) {
  const side = state[who];
  for (let i = 0; i < n; i++) {
    if (side.deck.length === 0) {
      side.fatigue += 1;
      logLine(state, who, `${side.name}'s deck is empty — fatigue ${side.fatigue}!`);
      emit(state, { type: 'fatigue', who, amount: side.fatigue });
      damageHero(state, who, side.fatigue, 'fatigue');
      continue;
    }
    const card = side.deck.pop();
    if (side.hand.length >= MAX_HAND) {
      side.discard.push(card);
      logLine(state, who, `${cardDef(card.cardId).name} is burned — hand full.`);
      emit(state, { type: 'burn', who, cardId: card.cardId });
    } else {
      side.hand.push(card);
      emit(state, { type: 'draw', who, cardUid: card.uid, opening: !!opts.opening });
    }
  }
}

export function startTurn(state, who) {
  if (state.winner) return;
  state.active = who;
  const side = state[who];
  state.turn += 1;
  side.flags.turnsTaken += 1;
  side.maxMana = Math.min(MAX_MANA, side.maxMana + 1);
  side.mana = side.maxMana;
  side.powerUsed = false;
  for (const unit of side.units) {
    if (unit.frozen) {
      unit.frozen = false;
      unit.attacksLeft = 0;
      emit(state, { type: 'thaw', uid: unit.uid });
    } else {
      unit.attacksLeft = unit.keywords.includes('twinstrike') ? 2 : 1;
    }
    unit.justPlayed = false;
  }
  emit(state, { type: 'turnStart', who, turn: state.turn });
  logLine(state, who, `— ${side.name}'s turn (${side.maxMana} mana) —`);
  if (side.flags.turnsTaken > 1 || state.turn > 1) drawCards(state, who, 1);
  if (side.flags.turnsTaken === 1 && hasRelic(side, 'tideglass')) drawCards(state, who, 1);
  checkWinner(state);
}

export function endTurn(state, who) {
  if (state.winner || state.active !== who) return { ok: false, error: 'not your turn' };
  emit(state, { type: 'turnEnd', who });
  startTurn(state, foeOf(who));
  return { ok: true };
}

// ---- damage, healing, death ---------------------------------------------------------------
export function damageHero(state, who, amount, source = '') {
  const side = state[who];
  if (amount <= 0 || state.winner) return 0;
  const absorbed = Math.min(side.armor, amount);
  side.armor -= absorbed;
  const dealt = amount - absorbed;
  side.hp -= dealt;
  emit(state, { type: 'heroDamage', who, amount: dealt, absorbed, source });
  if (side.hp <= 0 && hasRelic(side, 'phoenix-down') && !side.flags.deathSaveUsed) {
    side.flags.deathSaveUsed = true;
    side.hp = 5;
    logLine(state, who, `Phoenix Down flares — ${side.name} survives at 5 health!`);
    emit(state, { type: 'deathSave', who });
  }
  checkWinner(state);
  return dealt;
}

export function healHero(state, who, amount) {
  const side = state[who];
  const healed = Math.min(amount, side.maxHp - side.hp);
  if (healed <= 0) return 0;
  side.hp += healed;
  side.stats.healingDone += healed;
  emit(state, { type: 'heroHeal', who, amount: healed });
  return healed;
}

// Returns actual damage dealt (0 if Aegis ate it). Venom is handled by the caller via dealt>0.
export function damageUnit(state, unit, amount, source = '') {
  if (amount <= 0 || unit.hp <= 0) return 0;
  if (unit.aegis) {
    unit.aegis = false;
    emit(state, { type: 'aegisPop', uid: unit.uid });
    logLine(state, ownerOfUnit(state, unit), `${unit.name}'s Aegis shatters, unharmed.`);
    return 0;
  }
  unit.hp -= amount;
  emit(state, { type: 'unitDamage', uid: unit.uid, amount, source, killed: unit.hp <= 0 });
  return amount;
}

export function healUnit(state, unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  if (healed <= 0) return 0;
  unit.hp += healed;
  emit(state, { type: 'unitHeal', uid: unit.uid, amount: healed });
  return healed;
}

export function summonUnit(state, who, cardId, lane, mods = {}) {
  const side = state[who];
  if (unitsInLane(side, lane).length >= MAX_UNITS_PER_LANE) return null;
  const def = cardDef(cardId);
  const unit = {
    uid: nextUid(), cardId, name: def.name, court: def.court, lane,
    atk: def.atk + (mods.bonusAtk || 0), hp: def.hp + (mods.bonusHp || 0),
    maxHp: def.hp + (mods.bonusHp || 0),
    keywords: [...def.keywords], aegis: def.keywords.includes('aegis'),
    frozen: false, justPlayed: true,
    attacksLeft: def.keywords.includes('rush') ? (def.keywords.includes('twinstrike') ? 2 : 1) : 0,
    rarity: def.rarity, cost: def.cost, art: def.art, text: def.text,
  };
  // Relic auras bake into the printed stats so the table always shows true numbers.
  for (const relicId of side.relics) {
    const relic = relicById(relicId);
    if (!relic) continue;
    if (relic.hook === 'courtAtk' && relic.court === def.court) unit.atk += 1;
    if (relic.hook === 'courtHp' && relic.court === def.court) { unit.hp += 2; unit.maxHp += 2; }
    if (relic.hook === 'unitHp') { unit.hp += 1; unit.maxHp += 1; }
  }
  side.units.push(unit);
  side.stats.unitsSummoned += 1;
  emit(state, { type: 'summon', who, uid: unit.uid, cardId, lane });
  return unit;
}

// Deaths resolve in waves: Echo effects may summon or kill, which can kill again.
export function resolveDeaths(state) {
  let guard = 0;
  while (guard++ < 12) {
    const dead = [...state.player.units, ...state.enemy.units].filter(u => u.hp <= 0);
    if (dead.length === 0) break;
    for (const unit of dead) {
      const who = ownerOfUnit(state, unit);
      state[who].units = state[who].units.filter(u => u.uid !== unit.uid);
      state[who].discard.push(makeCardInstance(unit.cardId));
      state[foeOf(who)].stats.unitsSlain += 1;
      emit(state, { type: 'death', who, uid: unit.uid, cardId: unit.cardId, lane: unit.lane });
      logLine(state, who, `${unit.name} falls.`);
      const def = cardDef(unit.cardId);
      if (def.echo) resolveEffect(state, who, def.echo, { lane: unit.lane, sourceUnit: unit });
    }
  }
  checkWinner(state);
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  const p = state.player.hp <= 0, e = state.enemy.hp <= 0;
  if (p && e) state.winner = 'draw';
  else if (e) state.winner = 'player';
  else if (p) state.winner = 'enemy';
  if (state.winner) {
    emit(state, { type: 'gameOver', winner: state.winner });
    logLine(state, 'system', state.winner === 'draw' ? 'Both heroes fall. A draw.'
      : `${state[state.winner].name} wins the duel!`);
  }
  return state.winner;
}

// ---- targeting ------------------------------------------------------------------------------
// A target is { kind: 'unit', uid } or { kind: 'hero', who }. Veiled units cannot be chosen
// by the opponent's spells, hero powers or Surge effects.
export function legalTargetsFor(state, who, effect) {
  const foe = foeOf(who);
  const targetable = unit => !(unit.keywords.includes('veiled') && ownerOfUnit(state, unit) !== who);
  switch (effect.target) {
    case 'chooseUnit':
      return [...state.player.units, ...state.enemy.units].filter(targetable)
        .map(u => ({ kind: 'unit', uid: u.uid }));
    case 'chooseEnemyUnit':
      return state[foe].units.filter(targetable).map(u => ({ kind: 'unit', uid: u.uid }));
    case 'chooseFriendlyUnit':
      return state[who].units.map(u => ({ kind: 'unit', uid: u.uid }));
    case 'chooseFriendlyAny':
      return [{ kind: 'hero', who }, ...state[who].units.map(u => ({ kind: 'unit', uid: u.uid }))];
    case 'chooseAny':
      return [{ kind: 'hero', who }, { kind: 'hero', who: foe },
        ...[...state.player.units, ...state.enemy.units].filter(targetable).map(u => ({ kind: 'unit', uid: u.uid }))];
    default:
      return [];
  }
}
export const effectNeedsTarget = effect =>
  !!effect && typeof effect.target === 'string' && effect.target.startsWith('choose');
export const effectNeedsLane = effect => !!effect && effect.lane === 'choose';

// Can this hand card be played right now, and what must the player still choose?
export function playabilityOf(state, who, cardInst) {
  const def = cardDef(cardInst.cardId);
  const side = state[who];
  if (state.winner) return { ok: false, reason: 'duel over' };
  if (state.active !== who) return { ok: false, reason: 'not your turn' };
  if (effectiveCost(state, who, cardInst) > side.mana) return { ok: false, reason: 'not enough mana' };
  if (def.type === 'unit' && [0, 1, 2].every(l => unitsInLane(side, l).length >= MAX_UNITS_PER_LANE))
    return { ok: false, reason: 'all lanes full' };
  const effect = def.spell || def.charm || def.surge;
  if (def.type !== 'unit' && effectNeedsTarget(effect) && legalTargetsFor(state, who, effect).length === 0)
    return { ok: false, reason: 'no valid target' };
  return { ok: true, needsLane: def.type === 'unit', needsTarget: effectNeedsTarget(effect) && def.type !== 'unit' ? true : effectNeedsTarget(def.surge) };
}

// Play a card from hand. choice: { lane, target } — lane for units, target for aimed effects.
export function playCard(state, who, cardUid, choice = {}) {
  const side = state[who];
  const idx = side.hand.findIndex(c => c.uid === cardUid);
  if (idx < 0) return { ok: false, error: 'card not in hand' };
  const cardInst = side.hand[idx];
  const def = cardDef(cardInst.cardId);
  const check = playabilityOf(state, who, cardInst);
  if (!check.ok) return { ok: false, error: check.reason };
  const effect = def.spell || def.charm || def.surge;
  if (effectNeedsTarget(effect) && !choice.target && def.type !== 'unit')
    return { ok: false, error: 'needs a target' };
  if (def.type === 'unit' && (choice.lane === undefined || unitsInLane(side, choice.lane).length >= MAX_UNITS_PER_LANE))
    return { ok: false, error: 'needs an open lane' };

  side.mana -= effectiveCost(state, who, cardInst);
  side.hand.splice(idx, 1);
  side.stats.cardsPlayed += 1;
  emit(state, { type: 'play', who, cardId: def.id, cardUid });
  logLine(state, who, `${side.name} plays ${def.name}.`);

  if (def.type === 'unit') {
    const unit = summonUnit(state, who, def.id, choice.lane, cardInst);
    if (def.surge) resolveEffect(state, who, def.surge, { lane: choice.lane, target: choice.target, sourceUnit: unit });
  } else if (def.type === 'spell') {
    side.stats.spellsCast += 1;
    if (hasRelic(side, 'gloomveil')) side.flags.firstSpellUsed = true;
    emit(state, { type: 'spellCast', who, cardId: def.id, target: choice.target || null });
    resolveEffect(state, who, def.spell, { target: choice.target });
    side.discard.push(cardInst);
  } else if (def.type === 'charm') {
    side.stats.spellsCast += 1;
    const unit = choice.target && findUnit(state, choice.target.uid);
    if (unit) applyCharm(state, unit, def);
    side.discard.push(cardInst);
  }
  resolveDeaths(state);
  return { ok: true };
}

export function applyCharm(state, unit, def) {
  const charm = def.charm;
  unit.atk += charm.atk || 0;
  unit.hp += charm.hp || 0;
  unit.maxHp += charm.hp || 0;
  for (const kw of charm.keywords || []) {
    if (!unit.keywords.includes(kw)) unit.keywords.push(kw);
    if (kw === 'aegis') unit.aegis = true;
    if (kw === 'rush' && unit.justPlayed && unit.attacksLeft === 0)
      unit.attacksLeft = unit.keywords.includes('twinstrike') ? 2 : 1;
  }
  emit(state, { type: 'buff', uid: unit.uid, atk: charm.atk || 0, hp: charm.hp || 0, cardId: def.id });
  logLine(state, ownerOfUnit(state, unit), `${unit.name} gains ${def.name}.`);
}

// ---- combat ---------------------------------------------------------------------------------
// Lane combat: a unit strikes enemy units in its own lane; Guard units there must be struck
// first; the enemy hero can be struck when the lane is clear, or over the lane by Skybound.
export function attackTargets(state, who, unit) {
  if (!unit || unit.attacksLeft <= 0 || unit.frozen || state.active !== who || state.winner) return [];
  const foe = state[foeOf(who)];
  const inLane = unitsInLane(foe, unit.lane);
  const guards = inLane.filter(u => u.keywords.includes('guard'));
  if (guards.length > 0) return guards.map(u => ({ kind: 'unit', uid: u.uid }));
  const targets = inLane.map(u => ({ kind: 'unit', uid: u.uid }));
  if (inLane.length === 0 || unit.keywords.includes('skybound'))
    targets.push({ kind: 'hero', who: foeOf(who) });
  return targets;
}

export function declareAttack(state, who, attackerUid, target) {
  const attacker = findUnit(state, attackerUid);
  if (!attacker || ownerOfUnit(state, attacker) !== who) return { ok: false, error: 'no such attacker' };
  const legal = attackTargets(state, who, attacker);
  const match = legal.some(t => t.kind === target.kind &&
    (t.kind === 'hero' ? t.who === target.who : t.uid === target.uid));
  if (!match) return { ok: false, error: 'illegal target' };
  attacker.attacksLeft -= 1;
  const atk = unitAttackValue(attacker);
  emit(state, { type: 'attack', who, attackerUid, target, amount: atk });

  if (target.kind === 'hero') {
    const dealt = damageHero(state, target.who, atk, 'attack');
    state[who].stats.damageToHero += dealt;
    if (attacker.keywords.includes('drain') && dealt > 0) healHero(state, who, dealt);
    logLine(state, who, `${attacker.name} strikes ${state[target.who].name} for ${atk}.`);
  } else {
    const defender = findUnit(state, target.uid);
    const dealt = damageUnit(state, defender, atk, 'attack');
    if (dealt > 0 && attacker.keywords.includes('venom') && defender.hp > 0) {
      defender.hp = 0;
      emit(state, { type: 'venomKill', uid: defender.uid });
      logLine(state, who, `Venom claims ${defender.name}.`);
    }
    if (attacker.keywords.includes('drain') && dealt > 0) healHero(state, who, dealt);
    const back = unitAttackValue(defender);
    if (back > 0 && defender.hp > 0) {
      const backDealt = damageUnit(state, attacker, back, 'retaliate');
      if (backDealt > 0 && defender.keywords.includes('venom') && attacker.hp > 0) {
        attacker.hp = 0;
        emit(state, { type: 'venomKill', uid: attacker.uid });
      }
      if (defender.keywords.includes('drain') && backDealt > 0) healHero(state, foeOf(who), backDealt);
    }
    logLine(state, who, `${attacker.name} attacks ${defender.name} (${atk} vs ${back}).`);
  }
  resolveDeaths(state);
  return { ok: true };
}

export function useHeroPower(state, who, choice = {}) {
  const side = state[who];
  if (state.winner || state.active !== who) return { ok: false, error: 'not your turn' };
  if (side.powerUsed) return { ok: false, error: 'power already used' };
  const cost = heroPowerCost(state, who);
  if (side.mana < cost) return { ok: false, error: 'not enough mana' };
  const effect = side.power.effect;
  if (effectNeedsTarget(effect) && !choice.target) return { ok: false, error: 'needs a target' };
  if (effectNeedsLane(effect) && (choice.lane === undefined ||
      unitsInLane(side, choice.lane).length >= MAX_UNITS_PER_LANE))
    return { ok: false, error: 'needs an open lane' };
  side.mana -= cost;
  side.powerUsed = true;
  emit(state, { type: 'heroPower', who, name: side.power.name, target: choice.target || null, lane: choice.lane });
  logLine(state, who, `${side.name} uses ${side.power.name}.`);
  resolveEffect(state, who, effect, { target: choice.target, lane: choice.lane });
  resolveDeaths(state);
  return { ok: true };
}

// ---- effect resolution ----------------------------------------------------------------------
// One interpreter for every Surge, Echo, spell, charm-adjacent and hero-power effect in the
// pool, so new cards are data, not code. ctx: { lane, target, sourceUnit }.
export function resolveEffect(state, who, effect, ctx = {}) {
  const side = state[who];
  const foe = foeOf(who);
  const targetUnit = ctx.target && ctx.target.kind === 'unit' ? findUnit(state, ctx.target.uid) : null;

  switch (effect.do) {
    case 'damage': {
      const hit = (unit) => {
        const dealt = damageUnit(state, unit, effect.n, 'effect');
        if (effect.refundOnKill && unit.hp <= 0) side.mana = Math.min(MAX_MANA + 2, side.mana + effect.refundOnKill);
        return dealt;
      };
      if (effect.target === 'enemyHero') {
        const dealt = damageHero(state, foe, effect.n, 'effect');
        side.stats.damageToHero += dealt;
      } else if (effect.target === 'allEnemyUnits') {
        for (const unit of [...state[foe].units]) hit(unit);
      } else if (effect.target === 'randomEnemyUnit') {
        const pool = state[foe].units;
        if (pool.length) hit(pool[rngInt(state.rng, pool.length)]);
      } else if (targetUnit) hit(targetUnit);
      break;
    }
    case 'damageHeal': {
      if (targetUnit) damageUnit(state, targetUnit, effect.n, 'effect');
      healHero(state, who, effect.n);
      break;
    }
    case 'heal': {
      if (effect.target === 'ownHero') healHero(state, who, effect.n);
      else if (ctx.target && ctx.target.kind === 'hero') healHero(state, ctx.target.who, effect.n);
      else if (targetUnit) healUnit(state, targetUnit, effect.n);
      break;
    }
    case 'healDraw':
      healHero(state, who, effect.n);
      drawCards(state, who, effect.draw || 1);
      break;
    case 'draw':
      drawCards(state, who, effect.n);
      break;
    case 'drawLose':
      drawCards(state, who, effect.n);
      damageHero(state, who, effect.lose, 'effect');
      break;
    case 'drawMana':
      drawCards(state, who, effect.n);
      side.mana += effect.mana || 0;
      break;
    case 'mana':
      side.mana += effect.n;
      emit(state, { type: 'manaGain', who, amount: effect.n });
      break;
    case 'summon': {
      const count = effect.count || 1;
      if (effect.lane === 'each') {
        for (const lane of [0, 1, 2]) summonUnit(state, who, effect.token, lane);
      } else {
        const lane = effect.lane === 'choose' ? ctx.lane : (ctx.lane ?? 1);
        for (let i = 0; i < count; i++) summonUnit(state, who, effect.token, lane);
      }
      break;
    }
    case 'buff': {
      const apply = unit => {
        unit.atk += effect.atk || 0;
        unit.hp += effect.hp || 0;
        unit.maxHp += effect.hp || 0;
        emit(state, { type: 'buff', uid: unit.uid, atk: effect.atk || 0, hp: effect.hp || 0 });
      };
      if (effect.target === 'allFriendlyUnits') side.units.forEach(apply);
      else if (targetUnit) apply(targetUnit);
      break;
    }
    case 'freeze':
      if (targetUnit) {
        targetUnit.frozen = true;
        emit(state, { type: 'freeze', uid: targetUnit.uid });
        logLine(state, who, `${targetUnit.name} is frozen solid.`);
      }
      break;
    case 'bounce':
      if (targetUnit) {
        const owner = ownerOfUnit(state, targetUnit);
        state[owner].units = state[owner].units.filter(u => u.uid !== targetUnit.uid);
        if (state[owner].hand.length < MAX_HAND) state[owner].hand.push(makeCardInstance(targetUnit.cardId));
        emit(state, { type: 'bounce', uid: targetUnit.uid, who: owner });
        logLine(state, who, `${targetUnit.name} is swept back to hand.`);
      }
      break;
    case 'destroy':
      if (targetUnit && (effect.maxHp === undefined || targetUnit.hp <= effect.maxHp)) {
        targetUnit.hp = 0;
        emit(state, { type: 'destroy', uid: targetUnit.uid });
      }
      break;
    case 'destroyStrongest': {
      const pool = state[foe].units;
      if (pool.length) {
        const strongest = pool.reduce((a, b) => (unitAttackValue(b) + b.hp > unitAttackValue(a) + a.hp ? b : a));
        strongest.hp = 0;
        emit(state, { type: 'destroy', uid: strongest.uid });
        logLine(state, who, `The Regent unmakes ${strongest.name}.`);
      }
      break;
    }
    case 'rootquake': {
      for (const unit of [...state[foe].units]) damageUnit(state, unit, effect.n, 'effect');
      resolveDeaths(state);
      for (const lane of [0, 1, 2])
        if (unitsInLane(side, lane).length === 0) summonUnit(state, who, 'sprout', lane);
      break;
    }
    case 'whisper': {
      const dealt = damageHero(state, foe, 1, 'effect');
      side.stats.damageToHero += dealt;
      healHero(state, who, 1);
      break;
    }
    default:
      break;
  }
  resolveDeaths(state);
}

// A compact, JSON-safe snapshot of the table — used by the AI's lookahead, the run summary
// and the headless simulator's report.
export function summarizeBattle(state) {
  const sideSummary = side => ({
    name: side.name, court: side.court, hp: side.hp, armor: side.armor,
    mana: side.mana, maxMana: side.maxMana, hand: side.hand.length,
    deck: side.deck.length, discard: side.discard.length,
    units: side.units.map(u => ({ name: u.name, lane: u.lane, atk: unitAttackValue(u), hp: u.hp, keywords: u.keywords })),
    stats: side.stats,
  });
  return { turn: state.turn, active: state.active, winner: state.winner,
           player: sideSummary(state.player), enemy: sideSummary(state.enemy) };
}
