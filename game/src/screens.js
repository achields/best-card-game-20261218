// screens.js — every non-battle screen: the title with court/difficulty/mode selection and
// the how-to-play panel, the mulligan overlay, the rules & keyword glossary overlay, and the
// victory (with its 1-of-3 spoil draft) and defeat screens that close each duel and run.

import { CARDS, COURTS, KEYWORDS, cardDef } from './cards.js';
import { DIFFICULTIES, LADDER, rivalById } from './rivals.js';
import { courtIconSvg, portraitSvg, skylineSvg } from './art.js';
import { cardElement, courtVars } from './render-table.js';

const COURT_STYLE = {
  ember: 'Burn fast, burn bright. Rush units, Kindle brutes and skyfire that clears whole lanes before the rival can breathe.',
  tide: 'Outlast the storm. Aegis walls, freezing snaps, healing moonwells and a hand that never runs dry.',
  thorn: 'Grow an army from a seed. Sprouts multiply, Guard walls root deep, and the Harvest Moon makes everything huge.',
  gloom: 'Win by inches and whispers. Venom, Drain and unmaking — the Hollow always collects its due.',
};
const SHOWCASE_LEFT = ['first-lantern', 'phoenix-herald', 'pyre-dancer'];
const SHOWCASE_RIGHT = ['mother-of-pearls', 'bramble-king', 'ashen-regent'];

// Title screen. ui: { court, difficulty, mode }; handlers: { onCourt, onDifficulty, onMode,
// onStart, onHelp, onSound, soundOn }
export function renderTitleScreen(refs, ui, handlers) {
  refs.titleScreen.innerHTML = `
    ${skylineSvg()}
    <div class="showcase-fan left"></div>
    <div class="showcase-fan right"></div>
    <div class="title-inner">
      <div class="game-logo">
        <div class="over">THE ASHEN LADDER AWAITS</div>
        <h1>TIDEBOUND</h1>
        <div class="tagline">A card duel of the drowned sky — three lanes, four courts, seven rivals, one lantern.</div>
      </div>
      <div class="title-columns">
        <div class="court-select">
          <div class="section-label">Choose your court</div>
          <div class="court-row"></div>
        </div>
        <div class="title-side">
          <div class="panel">
            <h3>Expedition</h3>
            <div class="seg-row" data-seg="mode">
              <button class="seg-btn${ui.mode === 'expedition' ? ' selected' : ''}" data-value="expedition">🏮 7-Duel Run</button>
              <button class="seg-btn${ui.mode === 'quick' ? ' selected' : ''}" data-value="quick">✦ Quick Duel</button>
            </div>
            <h3 style="margin-top:12px">Difficulty</h3>
            <div class="seg-row" data-seg="difficulty">
              ${Object.entries(DIFFICULTIES).map(([key, d]) =>
                `<button class="seg-btn${ui.difficulty === key ? ' selected' : ''}" data-value="${key}">${d.label}</button>`).join('')}
            </div>
            <p style="margin-top:8px">${DIFFICULTIES[ui.difficulty].blurb}</p>
          </div>
          <div class="panel">
            <h3>How to play</h3>
            <ul>
              <li>Deploy units into <b>three sky-lanes</b>; they fight the enemy across their lane.</li>
              <li>Strike the rival hero when a lane is clear — or fly over it with <b>Skybound</b>.</li>
              <li><b>Guard</b> units must be attacked first. Spend mana, use your hero power, end turn.</li>
              <li>Win duels to draft new cards, relics and forge upgrades for your growing deck.</li>
            </ul>
          </div>
        </div>
      </div>
      <div class="title-footer">
        <button class="btn ghost" id="title-help">📜 Rules &amp; Keywords</button>
        <button class="btn ghost" id="title-sound">${ui.soundOn ? '🔊 Sound On' : '🔇 Sound Off'}</button>
        <div class="hint">${CARDS.length} cards · 4 courts · 8 rivals · 12 relics · mouse + keyboard (1–9, Enter, Esc)</div>
        <div style="flex:1"></div>
        <button class="btn" id="start-btn">${ui.mode === 'quick' ? '⚔ Begin the Duel' : '🏮 Begin the Expedition'}</button>
      </div>
    </div>`;

  const courtRow = refs.titleScreen.querySelector('.court-row');
  for (const courtId of ['ember', 'tide', 'thorn', 'gloom']) {
    const court = COURTS[courtId];
    const power = { ember: 'Kindle Spark', tide: 'Moonwell Draught', thorn: 'Seedcall', gloom: 'Hollow Whisper' }[courtId];
    const powerText = {
      ember: 'Deal 1 damage to a unit; a kill refunds mana.',
      tide: 'Restore 3 health to your hero or a unit.',
      thorn: 'Summon a 1/1 Sprout in any lane.',
      gloom: 'Drain the rival hero for 1 each turn.',
    }[courtId];
    const card = document.createElement('button');
    card.className = `court-card${ui.court === courtId ? ' selected' : ''}`;
    card.style.cssText = courtVars(courtId);
    card.innerHTML = `
      <div class="court-head">
        <div class="court-sigil">${courtIconSvg(court.icon, 21)}</div>
        <div><h3>${court.name}</h3><div class="epithet">${court.epithet}</div></div>
      </div>
      <div class="court-style">${COURT_STYLE[courtId]}</div>
      <div class="power-line"><b>Hero power — ${power} (2):</b> ${powerText}</div>`;
    card.addEventListener('click', () => handlers.onCourt(courtId));
    courtRow.appendChild(card);
  }
  for (const [selector, ids, tilt] of [['.showcase-fan.left', SHOWCASE_LEFT, -1], ['.showcase-fan.right', SHOWCASE_RIGHT, 1]]) {
    const fan = refs.titleScreen.querySelector(selector);
    ids.forEach((id, i) => {
      const node = cardElement(cardDef(id));
      node.style.transform = `rotate(${(i - 1) * 9 * tilt}deg) translateY(${Math.abs(i - 1) * 12}px) scale(.68)`;
      fan.appendChild(node);
    });
  }
  refs.titleScreen.querySelectorAll('[data-seg="mode"] .seg-btn')
    .forEach(btn => btn.addEventListener('click', () => handlers.onMode(btn.dataset.value)));
  refs.titleScreen.querySelectorAll('[data-seg="difficulty"] .seg-btn')
    .forEach(btn => btn.addEventListener('click', () => handlers.onDifficulty(btn.dataset.value)));
  refs.titleScreen.querySelector('#start-btn').addEventListener('click', handlers.onStart);
  refs.titleScreen.querySelector('#title-help').addEventListener('click', handlers.onHelp);
  refs.titleScreen.querySelector('#title-sound').addEventListener('click', handlers.onSound);
}

// Opening mulligan: click cards to toss them back, then confirm.
export function renderMulligan(refs, hand, tossedUids, rival, handlers) {
  refs.mulliganOverlay.innerHTML = `
    <div class="overlay-card">
      <h2>✦ ${rival.name}</h2>
      <div class="sub">“${rival.intro}”<br>Your opening hand — click any card to toss it back for a fresh draw.</div>
      <div class="mulligan-row"></div>
      <div class="overlay-actions">
        <button class="btn" id="mulligan-confirm">${tossedUids.size ? `Toss ${tossedUids.size} &amp; Begin` : 'Keep Hand &amp; Begin'}</button>
      </div>
    </div>`;
  const row = refs.mulliganOverlay.querySelector('.mulligan-row');
  for (const cardInst of hand) {
    const node = cardElement(cardDef(cardInst.cardId), {
      cardInst, onClick: () => handlers.onToggle(cardInst.uid),
    });
    if (tossedUids.has(cardInst.uid)) {
      node.classList.add('tossed');
      const mark = document.createElement('div');
      mark.className = 'toss-mark';
      mark.textContent = '✕';
      node.appendChild(mark);
    }
    row.appendChild(node);
  }
  refs.mulliganOverlay.querySelector('#mulligan-confirm').addEventListener('click', handlers.onConfirm);
}

// Rules & keyword glossary overlay, reachable from title and battle.
export function renderHelp(refs, handlers) {
  const keywords = Object.values(KEYWORDS).map(kw =>
    `<div><b>${kw.icon} ${kw.label}</b> — ${kw.rule}</div>`).join('');
  refs.helpOverlay.innerHTML = `
    <div class="overlay-card">
      <h2>📜 The Laws of the Drowned Sky</h2>
      <div class="sub">Reduce the rival hero to 0 health. Your hero falls, the run ends.</div>
      <ul class="rules-cols">
        <li><b>Three lanes.</b> Units deploy into the West Wind, the Zenith or the East Wind (max 3 per lane) and attack across their own lane.</li>
        <li><b>Face damage.</b> A unit may strike the rival hero when its lane holds no enemy units — Skybound units strike over a held lane, unless a Guard stands there.</li>
        <li><b>Mana.</b> +1 crystal each turn to 10, refilled every turn. Hero powers cost 2, once per turn.</li>
        <li><b>Surge &amp; Echo.</b> Surge fires when a card is played; Echo fires when a unit falls.</li>
        <li><b>Fatigue.</b> Drawing from an empty deck wounds your hero, harder every time.</li>
        <li><b>The expedition.</b> Seven duels up the Ashen Ladder. Between wins: draft a card, claim a relic, rest, or forge a deck card +1/+1. Hero health carries over, mended a little each dawn.</li>
        <li><b>Keyboard.</b> 1–9 select a hand card, Enter ends the turn, Esc cancels, H opens this scroll, M mutes.</li>
        <li><b>Seeds.</b> Add ?seed=123 to the address for a deterministic run; the same seed deals the same sky.</li>
      </ul>
      <h3 style="color:#ffd98a;letter-spacing:.24em;margin-top:18px">KEYWORDS</h3>
      <div class="keyword-table">${keywords}</div>
      <div class="overlay-actions"><button class="btn" id="help-close">Back to the Duel</button></div>
    </div>`;
  refs.helpOverlay.querySelector('#help-close').addEventListener('click', handlers.onClose);
}

function statGrid(stats) {
  const rows = [
    ['Duels won', `${stats.duelsWon} / ${stats.duelsTotal}`],
    ['Cards played', stats.cardsPlayed],
    ['Units summoned', stats.unitsSummoned],
    ['Units slain', stats.unitsSlain],
    ['Damage to rival heroes', stats.damageToHero],
    ['Health restored', stats.healingDone],
    ['Deck size', stats.deckSize],
    ['Relics claimed', stats.relicCount],
  ];
  return `<div class="stat-grid">${rows.map(([label, value]) =>
    `<div class="stat-label">${label}</div><div class="stat-value">${value}</div>`).join('')}</div>`;
}

function ladderLine(results, total) {
  return LADDER.slice(0, total).map((id, i) => {
    const mark = results[i] === 'won' ? '🏮' : results[i] === 'lost' ? '✕' : '·';
    return `${mark} ${rivalById(id).name.split(' ').slice(-1)[0]}`;
  }).join(' &nbsp;→&nbsp; ');
}

// Victory screen: banner, run stats, and the spoil draft (cards or relics) that grows the deck.
// data: { rival, court, stats, results, total, draft: {kind:'card'|'relic', options:[...]},
//         canRest, canForge, finalWin, quick }
export function renderVictoryScreen(refs, data, handlers) {
  const { rival, stats } = data;
  refs.endScreen.innerHTML = `
    ${skylineSvg()}
    <div class="end-inner">
      <div class="end-banner">
        <div class="over">${data.finalWin ? 'THE LADDER IS CLIMBED' : `DUEL ${stats.duelsWon} OF ${stats.duelsTotal} WON`}</div>
        <h1>VICTORY</h1>
        <div class="epitaph">${rival.name} yields the lane. “${rival.intro}” — not today.</div>
      </div>
      <div class="end-columns">
        <div class="victor-portrait">${portraitSvg(data.court, data.court)}</div>
        <div class="reward-area">
          <div class="section-label" style="text-align:center">${data.finalWin || data.quick
            ? 'The court is yours' : data.draft.kind === 'relic'
              ? 'Claim a relic — it serves you for the rest of the run'
              : 'Choose a spoil for your deck'}</div>
          <div class="reward-row"></div>
          ${!data.finalWin && !data.quick && data.draft.kind === 'card' ? `
          <div class="overlay-actions" style="margin-top:16px">
            <button class="btn ghost" id="reward-rest">🌙 Rest instead (+8 health)</button>
            <button class="btn ghost" id="reward-forge">⚒ Forge instead (a deck card gains +1/+1)</button>
          </div>` : ''}
        </div>
        <div class="panel stats-panel">
          <h3>Run Chronicle</h3>
          ${statGrid(stats)}
          <p style="margin-top:10px">${ladderLine(data.results, data.total)}</p>
        </div>
      </div>
      <div class="end-footer">
        ${data.finalWin || data.quick
          ? `<button class="btn" id="end-again">🏮 New Expedition</button>
             <button class="btn ghost" id="end-title">Title Screen</button>`
          : `<div class="hint" style="color:#cfc4ee">Pick a spoil to climb to the next duel ↑</div>`}
      </div>
    </div>`;
  const row = refs.endScreen.querySelector('.reward-row');
  if (!data.finalWin && !data.quick) {
    if (data.draft.kind === 'card') {
      for (const def of data.draft.options) {
        row.appendChild(cardElement(def, { onClick: () => handlers.onPickCard(def) }));
      }
      const rest = refs.endScreen.querySelector('#reward-rest');
      const forge = refs.endScreen.querySelector('#reward-forge');
      if (rest) rest.addEventListener('click', handlers.onRest);
      if (forge) forge.addEventListener('click', handlers.onForge);
    } else {
      for (const relic of data.draft.options) {
        const node = document.createElement('button');
        node.className = 'relic-choice';
        node.innerHTML = `<div class="relic-icon">${relic.icon}</div><h3>${relic.name}</h3><p>${relic.text}</p>`;
        node.addEventListener('click', () => handlers.onPickRelic(relic));
        row.appendChild(node);
      }
    }
  } else {
    row.innerHTML = `<div class="panel" style="max-width:520px;text-align:center">
      <p style="font-size:16px;line-height:1.6">${data.finalWin
        ? 'The Ashen Regent\'s lantern gutters out. Below you, seven courts light their lamps in your honour — the drowned sky is, for one dawn, at peace.'
        : 'A clean duel, well fought. The ladder, however, has seven more names on it…'}</p></div>`;
    refs.endScreen.querySelector('#end-again').addEventListener('click', handlers.onAgain);
    refs.endScreen.querySelector('#end-title').addEventListener('click', handlers.onTitle);
  }
}

// Defeat screen: the fallen hero, where the run ended, and the chronicle of what was achieved.
export function renderDefeatScreen(refs, data, handlers) {
  const { rival, stats } = data;
  refs.endScreen.innerHTML = `
    ${skylineSvg()}
    <div class="end-inner">
      <div class="end-banner defeat">
        <div class="over">THE LANTERN GOES OUT</div>
        <h1>DEFEAT</h1>
        <div class="epitaph">${rival.name} holds the sky. “${rival.intro}”</div>
      </div>
      <div class="end-columns">
        <div class="fallen-portrait">${portraitSvg(data.court, data.court)}</div>
        <div class="reward-area">
          <div class="section-label" style="text-align:center">Where the climb ended</div>
          <div class="panel" style="margin-top:10px">
            <p style="font-size:15.5px;line-height:1.65">You fell in duel ${stats.duelsWon + 1} of ${stats.duelsTotal},
            against <b style="color:#ffe9a8">${rival.name}</b>, ${rival.title.toLowerCase()}.
            ${stats.duelsWon > 0
              ? `The ${stats.duelsWon} lantern${stats.duelsWon > 1 ? 's' : ''} you lit still burn below — the courts remember a climber.`
              : 'Even the lowest lantern must be lit by a first step. The sprouts, at least, were impressed.'}</p>
            <p style="margin-top:10px">${ladderLine(data.results, data.total)}</p>
            <p style="margin-top:10px">Tip: draft for the lane you keep losing, save removal for Guard walls,
            and never let a Skybound unit live rent-free over your hero.</p>
          </div>
        </div>
        <div class="panel stats-panel">
          <h3>Run Chronicle</h3>
          ${statGrid(stats)}
        </div>
      </div>
      <div class="end-footer">
        <button class="btn" id="end-again">🏮 Climb Again</button>
        <button class="btn ghost" id="end-title">Title Screen</button>
      </div>
    </div>`;
  refs.endScreen.querySelector('#end-again').addEventListener('click', handlers.onAgain);
  refs.endScreen.querySelector('#end-title').addEventListener('click', handlers.onTitle);
}
