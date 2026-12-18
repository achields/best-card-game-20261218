// ai-opponent.js — the rival duelist brain. It is an evaluator, not a dice roll: every turn it
// checks for lethal, prices each card in hand against the board (removal is saved for real
// threats by careful rivals, burn goes face for aggressive ones), picks lanes for pressure and
// Guard placement, and scores every attack as a trade — what dies, what survives, what the
// race to zero looks like. Personality (rivals.js) bends the weights; difficulty bends the
// mistake rate. aiTakeOneAction() performs a single action so the UI can animate step by step
// and the headless simulator can loop it instantly.

import { cardDef } from './cards.js';
import {
  attackTargets, declareAttack, effectiveCost, foeOf, heroPowerCost, legalTargetsFor,
  playCard, playabilityOf, unitAttackValue, unitsInLane, useHeroPower, findUnit,
  MAX_UNITS_PER_LANE,
} from './engine.js';

const KEYWORD_VALUE = {
  guard: 1.3, aegis: 1.6, venom: 2.2, twinstrike: 1.4, skybound: 1.1,
  veiled: 0.7, rush: 0.8, kindle: 0.7, drain: 0.9,
};

// What a unit on the table is worth, in rough mana: body first, keywords as force multipliers.
export function unitValue(unit) {
  let value = unitAttackValue(unit) * 1.05 + unit.hp * 0.85;
  for (const kw of unit.keywords) value += KEYWORD_VALUE[kw] || 0;
  if (unit.keywords.includes('drain')) value += unitAttackValue(unit) * 0.35;
  if (unit.keywords.includes('twinstrike')) value += unitAttackValue(unit) * 0.6;
  if (unit.frozen) value -= 1.2;
  if (unit.aegis) value += 0.8;
  return value;
}

function effectValue(state, who, effect, personality) {
  if (!effect) return 0;
  const foe = foeOf(who);
  switch (effect.do) {
    case 'damage': {
      if (effect.target === 'enemyHero') return effect.n * (0.7 + personality.aggression);
      if (effect.target === 'allEnemyUnits')
        return state[foe].units.reduce((sum, u) => sum + Math.min(effect.n, u.hp) * 0.9 + (u.hp <= effect.n ? unitValue(u) * 0.55 : 0), 0);
      if (effect.target === 'randomEnemyUnit')
        return state[foe].units.length ? effect.n * 0.9 : 0;
      return effect.n * 0.95;
    }
    case 'damageHeal': return effect.n * 1.25;
    case 'heal': return Math.min(effect.n, state[who].maxHp - state[who].hp) * 0.55;
    case 'healDraw': return Math.min(effect.n, state[who].maxHp - state[who].hp) * 0.5 + 1.6;
    case 'draw': return effect.n * 1.7;
    case 'drawLose': return effect.n * 1.7 - effect.lose * 0.35;
    case 'drawMana': return 2.1;
    case 'mana': return 0.9;
    case 'summon': return (effect.lane === 'each' ? 3 : (effect.count || 1)) * 1.9;
    case 'buff': return effect.target === 'allFriendlyUnits'
      ? state[who].units.length * 2.4 : (effect.atk + effect.hp) * 0.85;
    case 'freeze': return 1.8;
    case 'bounce': return 2.6;
    case 'destroy': return 4.2 * (0.6 + personality.removalCare * 0.6);
    case 'destroyStrongest': return state[foe].units.length ? 4.5 : 0;
    case 'rootquake': return state[foe].units.length * 1.5 + 2.2;
    case 'whisper': return 1.3;
    default: return 0;
  }
}

// Best target for an aimed effect, or null. Removal care keeps destroy/bounce for big threats.
function bestTargetFor(state, who, effect, personality) {
  const targets = legalTargetsFor(state, who, effect);
  if (!targets.length) return null;
  const foe = foeOf(who);
  let best = null, bestScore = -Infinity;
  for (const target of targets) {
    let score = 0;
    const unit = target.kind === 'unit' ? findUnit(state, target.uid) : null;
    const mine = unit && state[who].units.includes(unit);
    if (effect.do === 'damage' || effect.do === 'damageHeal') {
      if (!unit) score = effect.n * (0.6 + personality.aggression);
      else if (mine) score = -unitValue(unit);
      else score = Math.min(effect.n, unit.hp) + (unit.hp <= effect.n && !unit.aegis ? unitValue(unit) * 0.8 : 0)
        + (unit.keywords.includes('guard') ? 0.8 : 0);
    } else if (effect.do === 'destroy') {
      if (!unit || mine) score = -10;
      else if (effect.maxHp !== undefined && unit.hp > effect.maxHp) score = -10;
      else score = unitValue(unit) - personality.removalCare * 2.2;
    } else if (effect.do === 'bounce') {
      score = unit && !mine ? unitValue(unit) + unit.cost * 0.4 : -10;
    } else if (effect.do === 'freeze') {
      score = unit && !mine ? unitAttackValue(unit) * 0.9 + (unit.keywords.includes('guard') ? 0.5 : 0) : -10;
    } else if (effect.do === 'heal') {
      score = target.kind === 'hero'
        ? Math.min(effect.n, state[who].maxHp - state[who].hp)
        : Math.min(effect.n, unit.maxHp - unit.hp) * 1.2 + (unit.keywords.includes('guard') ? 0.6 : 0);
    } else if (effect.do === 'buff') {
      score = unit && mine ? unitValue(unit) * 0.3 + (unit.keywords.includes('twinstrike') ? 1.6 : 0) : -10;
    } else {
      score = unit ? unitValue(unit) * (mine ? 0.2 : 1) : 0.5;
    }
    if (score > bestScore) { bestScore = score; best = target; }
  }
  return { target: best, score: bestScore };
}

// Which lane wants this unit? Guards go where the enemy threatens face, attackers where the
// lane is empty (free hero damage next turn) or where they trade up.
function bestLaneFor(state, who, def) {
  const foe = foeOf(who);
  let best = 1, bestScore = -Infinity;
  for (const lane of [0, 1, 2]) {
    if (unitsInLane(state[who], lane).length >= MAX_UNITS_PER_LANE) continue;
    const enemyHere = unitsInLane(state[foe], lane);
    const enemyAtk = enemyHere.reduce((s, u) => s + unitAttackValue(u), 0);
    const myCount = unitsInLane(state[who], lane).length;
    let score = -myCount * 0.35;
    if (def.keywords.includes('guard')) score += enemyAtk * 0.45 + (enemyHere.length ? 0.6 : 0);
    else if (enemyHere.length === 0) score += 1.1;
    else score += 0.2;
    if (def.keywords.includes('skybound')) score += 0.3;
    if (lane === 1) score += 0.05;
    if (score > bestScore) { bestScore = score; best = lane; }
  }
  return best;
}

// Price every playable card; the AI plays the best while it beats passing.
export function evaluatePlays(state, who, personality) {
  const side = state[who];
  const plays = [];
  for (const cardInst of side.hand) {
    const def = cardDef(cardInst.cardId);
    const check = playabilityOf(state, who, cardInst);
    if (!check.ok) continue;
    const cost = effectiveCost(state, who, cardInst);
    let score, choice = {};
    if (def.type === 'unit') {
      const body = (def.atk + cardInst.bonusAtk) * 1.05 + (def.hp + cardInst.bonusHp) * 0.85
        + def.keywords.reduce((s, kw) => s + (KEYWORD_VALUE[kw] || 0), 0);
      score = body + effectValue(state, who, def.surge, personality) - cost * 1.55;
      choice.lane = bestLaneFor(state, who, def);
      if (def.surge && def.surge.target && def.surge.target.startsWith('choose')) {
        const aimed = bestTargetFor(state, who, def.surge, personality);
        if (aimed) choice.target = aimed.target;
      }
      if (def.keywords.includes('rush') && lethalWithinReach(state, who)) score += 3;
    } else if (def.type === 'spell') {
      score = effectValue(state, who, def.spell, personality) - cost * 1.35;
      if (def.spell.target && def.spell.target.startsWith('choose')) {
        const aimed = bestTargetFor(state, who, def.spell, personality);
        if (!aimed || aimed.score <= -5) continue;
        choice.target = aimed.target;
        if (def.spell.do === 'destroy' && aimed.score < personality.removalCare * 1.6 && cost >= 3) score -= 2.5;
        if (def.spell.do === 'damage' && aimed.target.kind === 'unit') {
          const unit = findUnit(state, aimed.target.uid);
          if (unit && state[foeOf(who)].units.includes(unit) && unit.hp > def.spell.n && !unit.aegis)
            score -= personality.removalCare * 0.8;
        }
      }
      if (def.spell.do === 'damage' && def.spell.target === 'allEnemyUnits' && state[foeOf(who)].units.length === 0) continue;
    } else { // charm
      const aimed = bestTargetFor(state, who, { do: 'buff', target: 'chooseFriendlyUnit' }, personality);
      if (!aimed) continue;
      choice.target = aimed.target;
      score = (def.charm.atk + def.charm.hp) * 0.85
        + (def.charm.keywords || []).reduce((s, kw) => s + (KEYWORD_VALUE[kw] || 0), 0)
        + aimed.score * 0.4 - cost * 1.35;
    }
    // Spend mana efficiently: prefer plays that use the turn's crystal budget well.
    score += Math.min(cost, side.mana) * 0.12;
    plays.push({ cardUid: cardInst.uid, cardId: def.id, score, choice });
  }
  return plays.sort((a, b) => b.score - a.score);
}

// Total damage the side could push to the enemy hero this turn if it went all-in.
export function lethalWithinReach(state, who) {
  const foe = state[foeOf(who)];
  let damage = 0;
  for (const unit of state[who].units) {
    const targets = attackTargets(state, who, unit);
    if (targets.some(t => t.kind === 'hero')) damage += unitAttackValue(unit) * unit.attacksLeft;
  }
  for (const cardInst of state[who].hand) {
    const def = cardDef(cardInst.cardId);
    if (effectiveCost(state, who, cardInst) > state[who].mana) continue;
    if (def.type === 'spell' && def.spell.do === 'damage' && def.spell.target === 'enemyHero') damage += def.spell.n;
    if (def.type === 'unit' && def.keywords.includes('rush')) damage += def.atk;
    if (def.surge && def.surge.do === 'damage' && def.surge.target === 'enemyHero') damage += def.surge.n;
  }
  return damage >= foe.hp + foe.armor && foe.hp > 0;
}

// Score one attack: face damage races, trades remove value, dying for nothing is priced in.
export function evaluateAttacks(state, who, personality) {
  const foe = foeOf(who);
  const lethal = lethalWithinReach(state, who);
  const race = state[foe].hp <= 10 ? 0.55 : state[who].hp <= 10 ? -0.25 : 0;
  const attacks = [];
  for (const unit of state[who].units) {
    if (unit.attacksLeft <= 0) continue;
    for (const target of attackTargets(state, who, unit)) {
      const atk = unitAttackValue(unit);
      let score;
      if (target.kind === 'hero') {
        score = atk * (0.75 + personality.aggression * 0.8 + race) + (lethal ? 40 : 0);
      } else {
        const defender = findUnit(state, target.uid);
        const kills = defender.aegis ? false : atk >= defender.hp || unit.keywords.includes('venom');
        const dies = defender.aegis && false ? false
          : (unit.aegis ? false : unitAttackValue(defender) >= unit.hp || defender.keywords.includes('venom'));
        score = (kills ? unitValue(defender) * 0.95 : atk * 0.55)
          - (dies ? unitValue(unit) * (0.55 + personality.tradeBias * 0.5) : 0)
          + (defender.keywords.includes('guard') ? 0.7 : 0)
          + personality.tradeBias * 0.4;
        if (lethal) score -= 20;
      }
      attacks.push({ attackerUid: unit.uid, target, score });
    }
  }
  return attacks.sort((a, b) => b.score - a.score);
}

function heroPowerPlan(state, who, personality) {
  const side = state[who];
  if (side.powerUsed || side.mana < heroPowerCost(state, who)) return null;
  const effect = side.power.effect;
  if (effect.do === 'summon') {
    const lane = bestLaneFor(state, who, { keywords: [] });
    if (unitsInLane(side, lane).length >= MAX_UNITS_PER_LANE) return null;
    return { choice: { lane }, score: 1.7 };
  }
  if (effect.do === 'whisper') return { choice: {}, score: 1.2 + personality.aggression * 0.4 };
  if (effect.do === 'heal') {
    const missing = side.maxHp - side.hp;
    const aimed = bestTargetFor(state, who, effect, personality);
    if (!aimed || (missing < 2 && aimed.score < 1.5)) return null;
    return { choice: { target: aimed.target }, score: aimed.score * 0.6 };
  }
  if (effect.do === 'damage') {
    const aimed = bestTargetFor(state, who, effect, personality);
    if (!aimed || aimed.score < 0.8) return null;
    return { choice: { target: aimed.target }, score: aimed.score };
  }
  return null;
}

// Perform exactly one AI action and describe it; returns null when the turn is spent.
// ctx: { personality, mistakeRate } — mistakes pick a random legal action instead of the best.
export function aiTakeOneAction(state, who, ctx) {
  if (state.winner || state.active !== who) return null;
  const personality = ctx.personality;
  const plays = evaluatePlays(state, who, personality);
  const attacks = evaluateAttacks(state, who, personality);
  const power = heroPowerPlan(state, who, personality);
  const lethal = lethalWithinReach(state, who);

  const options = [];
  if (plays.length && plays[0].score > -0.6) options.push({ kind: 'play', score: plays[0].score + 1.1, play: plays[0] });
  if (attacks.length && attacks[0].score > 0.15) options.push({ kind: 'attack', score: attacks[0].score, attack: attacks[0] });
  if (power && power.score > 0.7) options.push({ kind: 'power', score: power.score, power });
  if (lethal) {
    const face = attacks.find(a => a.target.kind === 'hero');
    if (face) return performAttack(state, who, face);
    const burn = plays.find(p => p.score > -3);
    if (burn) return performPlay(state, who, burn);
  }
  if (!options.length) return null;

  options.sort((a, b) => b.score - a.score);
  let chosen = options[0];
  if (state.rng() < (ctx.mistakeRate ?? personality.mistakeRate)) {
    const pool = [
      ...plays.slice(0, 3).map(play => ({ kind: 'play', play })),
      ...attacks.slice(0, 3).map(attack => ({ kind: 'attack', attack })),
    ];
    if (pool.length) chosen = pool[Math.floor(state.rng() * pool.length)];
  }
  if (chosen.kind === 'play') return performPlay(state, who, chosen.play);
  if (chosen.kind === 'attack') return performAttack(state, who, chosen.attack);
  const result = useHeroPower(state, who, chosen.power.choice);
  return result.ok ? { kind: 'power', name: state[who].power.name } : null;
}

function performPlay(state, who, play) {
  const result = playCard(state, who, play.cardUid, play.choice);
  return result.ok ? { kind: 'play', cardId: play.cardId, choice: play.choice } : null;
}
function performAttack(state, who, attack) {
  const result = declareAttack(state, who, attack.attackerUid, attack.target);
  return result.ok ? { kind: 'attack', attackerUid: attack.attackerUid, target: attack.target } : null;
}

// Drive a whole AI turn instantly (simulator + tests). The browser paces aiTakeOneAction.
export function aiPlayWholeTurn(state, who, ctx) {
  let actions = 0;
  while (actions++ < 60 && !state.winner) {
    if (!aiTakeOneAction(state, who, ctx)) break;
  }
  return actions;
}
