// render-table.js — builds the battle table DOM from engine state: hero panels with life orbs
// and mana crystals, the opponent's fanned card backs, three sky-lanes of unit mini-cards, the
// player's hand, deck and discard piles, and the right rail (ladder progress, relics, combat
// log). Rendering is a pure function of (state, ui): main.js owns interaction, this file owns
// what the table looks like, and cardElement()/unitElement() are shared with the other screens.

import { COURTS, KEYWORDS, cardDef } from './cards.js';
import { LANES, effectiveCost, heroPowerCost, unitAttackValue, unitsInLane } from './engine.js';
import { cardArtSvg, cardBackSvg, courtIconSvg, portraitSvg } from './art.js';
import { relicById } from './rivals.js';

const el = (tag, className, html) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
};
export const courtVars = courtId => {
  const court = COURTS[courtId] || COURTS.neutral;
  return `--court:${court.color};--deep:${court.deep};--glow:${court.glow}`;
};

// A full card as it appears in hand, drafts and showcases. opts: { cardInst, playable,
// unaffordable, selected, onClick, onHover, forge } — forge shows the +1/+1 upgrade mark.
export function cardElement(def, opts = {}) {
  const inst = opts.cardInst || {};
  const card = el('div', `card${def.rarity === 'legend' ? ' legendary' : ''}` +
    `${opts.playable ? ' playable' : ''}${opts.unaffordable ? ' unaffordable' : ''}` +
    `${opts.selected ? ' selected-card' : ''}`);
  card.style.cssText = courtVars(def.court);
  card.dataset.cardId = def.id;
  if (inst.uid) card.dataset.uid = inst.uid;
  const cost = opts.costOverride ?? (def.cost + (inst.costDelta || 0));
  const atk = def.atk !== undefined ? def.atk + (inst.bonusAtk || 0) : null;
  const hp = def.hp !== undefined ? def.hp + (inst.bonusHp || 0) : null;
  const typeLabel = def.type === 'unit' ? `${COURTS[def.court].name.replace(' Court', '')} Unit`
    : def.type === 'spell' ? `${COURTS[def.court].name.replace(' Court', '')} Spell` : 'Charm';
  const chips = def.keywords.map(kw =>
    `<span class="keyword-chip" title="${KEYWORDS[kw].rule}">${KEYWORDS[kw].icon} ${KEYWORDS[kw].label}</span>`).join('');
  card.innerHTML = `
    <div class="cost-gem"><span>${cost}</span></div>
    ${inst.bonusAtk || inst.bonusHp ? `<div class="forge-mark">⚒ +${inst.bonusAtk || 0}/+${inst.bonusHp || 0}</div>` : ''}
    <div class="card-name">${def.name}</div>
    <div class="art-window">${cardArtSvg(def)}</div>
    <div class="type-line"><span>${typeLabel}</span>${courtIconSvg(COURTS[def.court].icon, 15)}</div>
    <div class="rules-text">${chips ? `<div class="keyword-row">${chips}</div>` : ''}${def.text}</div>
    <div class="rarity-gem rarity-${def.rarity}" title="${def.rarity}"></div>
    ${atk !== null ? `<div class="stat-badge atk-badge" title="Attack">${atk}</div>
                      <div class="stat-badge hp-badge" title="Health">${hp}</div>` : ''}`;
  if (opts.onClick) card.addEventListener('click', () => opts.onClick(def, inst));
  if (opts.onHover) {
    card.addEventListener('mouseenter', () => opts.onHover(def, inst, card));
    card.addEventListener('mouseleave', () => opts.onHover(null, null, card));
  }
  return card;
}

// A unit mini-card standing in a lane, with live stats and status rings.
export function unitElement(unit, opts = {}) {
  const def = cardDef(unit.cardId);
  const node = el('div', 'unit' +
    `${opts.canAttack ? ' can-attack' : ''}${opts.targetable ? ' targetable' : ''}` +
    `${opts.selected ? ' selected-attacker' : ''}${unit.frozen ? ' frozen-unit' : ''}` +
    `${unit.aegis ? ' aegis-unit' : ''}${opts.exhausted ? ' exhausted' : ''}` +
    `${opts.justSummoned ? ' just-summoned' : ''}`);
  node.style.cssText = courtVars(unit.court);
  node.dataset.uid = unit.uid;
  node.title = `${unit.name} — ${def.text}`;
  const atk = unitAttackValue(unit);
  const kindled = unit.keywords.includes('kindle') && unit.hp < unit.maxHp;
  const chips = unit.keywords.slice(0, 3).map(kw =>
    `<span class="keyword-chip" title="${KEYWORDS[kw].rule}">${KEYWORDS[kw].label}</span>`).join('');
  node.innerHTML = `
    <div class="unit-name">${unit.name}</div>
    <div class="art-window">${cardArtSvg(def)}</div>
    <div class="keyword-row">${chips}</div>
    <div class="stat-badge atk-badge${kindled ? ' kindled' : ''}" title="Attack">${atk}</div>
    <div class="stat-badge hp-badge${unit.hp < unit.maxHp ? ' hurt' : ''}" title="Health">${unit.hp}</div>`;
  if (opts.onClick) node.addEventListener('click', event => { event.stopPropagation(); opts.onClick(unit); });
  return node;
}

function manaCrystals(side) {
  let crystals = '';
  for (let i = 0; i < Math.max(side.maxMana, 0); i++)
    crystals += `<div class="mana-crystal${i < side.mana ? '' : ' spent'}"></div>`;
  return `<div class="mana-row">${crystals}<span class="mana-label">${side.mana}/${side.maxMana} mana</span></div>`;
}

// Hero panel: portrait medallion, name, life orb, armor, mana, and (for the player) the
// hero-power button. The enemy's power is shown as a read-only chip so its threat is legible.
export function heroPanel(state, who, ui, handlers) {
  const side = state[who];
  const wrap = el('div', 'hero-panel');
  const portrait = el('div', `hero-portrait${ui.targetableHeroes.has(who) ? ' targetable' : ''}`,
    portraitSvg(side.portrait, side.court) +
    `<div class="portrait-sigil" style="${courtVars(side.court)}">${courtIconSvg(COURTS[side.court].icon, 14)}</div>`);
  portrait.title = `${side.name} — ${side.hp} health`;
  if (handlers.onHero) portrait.addEventListener('click', () => handlers.onHero(who));
  const meta = el('div', 'hero-meta');
  const lowHp = side.hp <= 8;
  meta.innerHTML = `
    <div class="hero-name">${side.name}</div>
    <div class="hero-title">${side.title || COURTS[side.court].epithet}</div>
    <div class="hero-vitals">
      <div class="hp-orb${lowHp ? ' low' : ''}" title="Health">♥ ${side.hp}</div>
      ${side.armor > 0 ? `<div class="armor-chip" title="Armor">🛡 ${side.armor}</div>` : ''}
    </div>
    ${manaCrystals(side)}`;
  if (who === 'player') {
    const cost = heroPowerCost(state, who);
    const usable = state.active === 'player' && !side.powerUsed && side.mana >= cost && !state.winner;
    const btn = el('button', 'hero-power-btn');
    btn.style.cssText = courtVars(side.court);
    btn.disabled = !usable && !ui.powerArmed;
    btn.innerHTML = `<span class="power-cost">${cost}</span>
      <span><span class="power-name">${courtIconSvg(side.power.icon, 13)} ${side.power.name}${side.powerUsed ? ' (spent)' : ''}</span>
      <div class="power-text">${side.power.text}</div></span>`;
    btn.addEventListener('click', () => handlers.onHeroPower && handlers.onHeroPower());
    meta.appendChild(btn);
  } else {
    const chip = el('div', 'hero-power-btn');
    chip.style.cssText = courtVars(side.court) + ';cursor:default';
    chip.title = side.power.text;
    chip.innerHTML = `<span class="power-cost">${heroPowerCost(state, who)}</span>
      <span class="power-name">${courtIconSvg(side.power.icon, 13)} ${side.power.name}${side.powerUsed ? ' (spent)' : ''}</span>`;
    meta.appendChild(chip);
  }
  wrap.append(portrait, meta);
  return wrap;
}

function pileElement(side, kind) {
  const count = kind === 'deck' ? side.deck.length : side.discard.length;
  const pile = el('div', `pile${kind === 'discard' ? ' discard-pile' : ''}`);
  pile.innerHTML = `<div class="pile-cards">${count > 0 ? cardBackSvg(side.court) : ''}</div>
    <div class="pile-count">${kind === 'deck' ? 'Deck' : 'Discard'} · ${count}</div>`;
  pile.title = kind === 'deck' ? `${count} cards remain` : `${count} cards spent or fallen`;
  return pile;
}

// The full battle table. ui: { selectedCardUid, selectedAttackerUid, targetableUids:Set,
// targetableHeroes:Set, choosableLanes:bool, powerArmed, hint, run:{...}, justSummonedUids:Set }
// handlers: { onHandCard, onUnit, onHero, onLane, onEndTurn, onHeroPower, onHoverCard }
export function renderBattle(refs, state, ui, handlers) {
  const player = state.player, enemy = state.enemy;

  // Enemy row: hero, fanned backs, piles.
  refs.enemyRow.replaceChildren();
  refs.enemyRow.appendChild(heroPanel(state, 'enemy', ui, handlers));
  const enemyHand = el('div', 'enemy-hand');
  enemy.hand.forEach((card, i) => {
    const back = el('div', 'card-back', cardBackSvg(enemy.court));
    const mid = (enemy.hand.length - 1) / 2;
    back.style.transform = `rotate(${(i - mid) * 4}deg) translateY(${Math.abs(i - mid) * 3}px)`;
    enemyHand.appendChild(back);
  });
  refs.enemyRow.append(enemyHand);
  const enemyPiles = el('div', 'pile-stack');
  enemyPiles.append(pileElement(enemy, 'deck'), pileElement(enemy, 'discard'));
  refs.enemyRow.appendChild(enemyPiles);

  // Lanes: enemy units above the divider, player units below, lane pressure readout.
  refs.lanes.replaceChildren();
  LANES.forEach((lane, laneIdx) => {
    const laneEl = el('div', `lane${ui.choosableLanes ? ' lane-choosable' : ''}`);
    laneEl.dataset.lane = laneIdx;
    const enemyUnits = unitsInLane(enemy, laneIdx);
    const playerUnits = unitsInLane(player, laneIdx);
    const pressure = enemyUnits.reduce((s, u) => s + unitAttackValue(u), 0);
    if (pressure > 0) laneEl.appendChild(el('div', 'lane-pressure', `${pressure} ATK incoming`));
    const top = el('div', 'lane-units');
    if (!enemyUnits.length) top.appendChild(el('div', 'lane-empty', 'open sky'));
    for (const unit of enemyUnits) top.appendChild(unitElement(unit, {
      targetable: ui.targetableUids.has(unit.uid),
      exhausted: unit.attacksLeft <= 0 && state.active === 'enemy',
      justSummoned: ui.justSummonedUids.has(unit.uid),
      onClick: u => handlers.onUnit(u, 'enemy'),
    }));
    const divider = el('div', 'lane-divider', `<span class="lane-name">${lane.rune} ${lane.name}</span>`);
    const bottom = el('div', 'lane-units');
    if (!playerUnits.length) bottom.appendChild(el('div', 'lane-empty', ui.choosableLanes ? 'deploy here' : 'your sky is open'));
    for (const unit of playerUnits) bottom.appendChild(unitElement(unit, {
      canAttack: state.active === 'player' && unit.attacksLeft > 0 && !state.winner && !ui.busy,
      targetable: ui.targetableUids.has(unit.uid),
      selected: ui.selectedAttackerUid === unit.uid,
      exhausted: unit.attacksLeft <= 0,
      justSummoned: ui.justSummonedUids.has(unit.uid),
      onClick: u => handlers.onUnit(u, 'player'),
    }));
    laneEl.append(top, divider, bottom);
    if (ui.choosableLanes) laneEl.addEventListener('click', () => handlers.onLane(laneIdx));
    refs.lanes.appendChild(laneEl);
  });

  // Player row: hero, hand fan, piles + end turn.
  refs.playerRow.replaceChildren();
  refs.playerRow.appendChild(heroPanel(state, 'player', ui, handlers));
  const hand = el('div', ''); hand.id = 'player-hand';
  player.hand.forEach((cardInst, i) => {
    const def = cardDef(cardInst.cardId);
    const cost = effectiveCost(state, 'player', cardInst);
    const playable = state.active === 'player' && !state.winner && !ui.busy && cost <= player.mana;
    const node = cardElement(def, {
      cardInst, costOverride: cost,
      playable, unaffordable: cost > player.mana,
      selected: ui.selectedCardUid === cardInst.uid,
      onClick: () => handlers.onHandCard(cardInst),
      onHover: handlers.onHoverCard,
    });
    const mid = (player.hand.length - 1) / 2;
    const step = player.hand.length > 1 ? Math.min(92, (562 - 126) / (player.hand.length - 1)) : 126;
    node.style.marginLeft = i === 0 ? '0' : `${step - 126}px`;
    node.style.transform = `rotate(${(i - mid) * 2.6}deg) translateY(${Math.abs(i - mid) * 4.5}px)`;
    node.style.zIndex = i + 1;
    hand.appendChild(node);
  });
  refs.playerRow.appendChild(hand);
  const controls = el('div', ''); controls.id = 'player-controls';
  const piles = el('div', 'pile-stack');
  piles.style.justifyContent = 'center';
  piles.append(pileElement(player, 'deck'), pileElement(player, 'discard'));
  const endBtn = el('button', 'btn', state.active === 'player' ? 'End Turn ⏎' : 'Rival\'s Turn…');
  endBtn.id = 'end-turn-btn';
  endBtn.disabled = state.active !== 'player' || !!state.winner || ui.busy;
  if (state.active === 'player' && !ui.hasPlayableCard && !ui.hasReadyAttacker) endBtn.classList.add('ready');
  endBtn.addEventListener('click', () => handlers.onEndTurn());
  controls.append(piles, endBtn);
  refs.playerRow.appendChild(controls);

  // Hint bar.
  refs.hintBar.textContent = ui.hint || '';
  refs.hintBar.classList.toggle('visible', !!ui.hint);

  renderRail(refs, state, ui);
}

// Right rail: expedition ladder, relics, combat log, utility buttons.
export function renderRail(refs, state, ui) {
  const run = ui.run || {};
  refs.railTitle.textContent = run.mode === 'quick' ? 'Quick Duel' : `Expedition · Duel ${run.duelIndex + 1} of ${run.total}`;
  refs.ladderPips.replaceChildren();
  for (let i = 0; i < (run.total || 1); i++) {
    const pip = el('div', 'ladder-pip' +
      (run.results && run.results[i] === 'won' ? ' won' : run.results && run.results[i] === 'lost' ? ' lost'
        : i === run.duelIndex ? ' current' : ''));
    refs.ladderPips.appendChild(pip);
  }
  refs.railSub.innerHTML = run.rivalLine || '';
  refs.relicRow.replaceChildren();
  const relics = state.player.relics || [];
  if (!relics.length) refs.relicRow.appendChild(el('div', 'rail-sub', 'No relics yet — win duels to earn them.'));
  for (const id of relics) {
    const relic = relicById(id);
    if (!relic) continue;
    const chip = el('div', 'relic-chip', `<span>${relic.icon}</span> ${relic.name}`);
    chip.title = relic.text;
    refs.relicRow.appendChild(chip);
  }
  refs.combatLog.replaceChildren();
  for (const line of state.log.slice(-42)) {
    refs.combatLog.appendChild(el('div', `log-line ${line.who}`, line.text));
  }
  refs.combatLog.scrollTop = refs.combatLog.scrollHeight;
}
