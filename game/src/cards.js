// cards.js — the complete TIDEBOUND card pool: 58 collectible cards across the four sky-courts
// (Ember, Tide, Thorn, Gloom) plus neutral skyfarers, the token creatures other cards summon,
// the keyword glossary shown in-game, and the four hero powers. Pure data, no DOM: the browser
// game, the AI opponent and the headless balance simulator in main.ts all read this one pool.
//
// Card fields: id, name, court, type (unit | spell | charm), cost, atk/hp (units), rarity,
// keywords, text (rules text as printed on the card), art (motif key for art.js), and one
// effect descriptor: surge (on play), echo (on death), spell (cast) or charm (attach to a unit).
// Effect descriptors are interpreted by engine.js resolveEffect().

export const COURTS = {
  ember:   { name: 'Ember Court',   epithet: 'Keepers of the First Lantern', color: '#e25822', deep: '#7a2410', glow: '#ffb347', icon: 'flame' },
  tide:    { name: 'Tide Court',    epithet: 'Listeners of the Drowned Sky', color: '#1f7fa8', deep: '#0d3d5c', glow: '#7fe3ff', icon: 'wave' },
  thorn:   { name: 'Thorn Court',   epithet: 'Wardens of the Rooted Isles', color: '#3f9e4d', deep: '#1c4d26', glow: '#b6ff8f', icon: 'leaf' },
  gloom:   { name: 'Gloom Court',   epithet: 'Cartographers of the Hollow',  color: '#7b4bb7', deep: '#341a5e', glow: '#d3a6ff', icon: 'moon' },
  neutral: { name: 'Skyfarers',     epithet: 'No court, no master',          color: '#b08a3e', deep: '#5c451a', glow: '#ffe9a8', icon: 'star' },
};

export const KEYWORDS = {
  guard:      { label: 'Guard',      icon: '🛡', rule: 'Enemies in this lane must attack Guard units first.' },
  rush:       { label: 'Rush',       icon: '➤', rule: 'Can attack the turn it is played.' },
  venom:      { label: 'Venom',      icon: '☠', rule: 'Destroys any unit it damages.' },
  aegis:      { label: 'Aegis',      icon: '◈', rule: 'Ignores the first damage it would take.' },
  drain:      { label: 'Drain',      icon: '♥', rule: 'Damage it deals restores your hero.' },
  twinstrike: { label: 'Twinstrike', icon: '⚔', rule: 'Can attack twice each turn.' },
  skybound:   { label: 'Skybound',   icon: '🪽', rule: 'Can strike the enemy hero over a lane, unless a Guard holds it.' },
  veiled:     { label: 'Veiled',     icon: '◐', rule: 'Cannot be targeted by spells or hero powers.' },
  kindle:     { label: 'Kindle',     icon: '♨', rule: '+2 Attack while damaged.' },
};

const U = (id, name, court, cost, atk, hp, rarity, keywords, text, art, extra = {}) =>
  ({ id, name, court, type: 'unit', cost, atk, hp, rarity, keywords, text, art, ...extra });
const S = (id, name, court, cost, rarity, text, art, spell) =>
  ({ id, name, court, type: 'spell', cost, rarity, keywords: [], text, art, spell });
const C = (id, name, court, cost, rarity, text, art, charm) =>
  ({ id, name, court, type: 'charm', cost, rarity, keywords: [], text, art, charm });

export const CARDS = [
  // ---- Ember Court: fire, tempo, Kindle, burn ---------------------------------------------
  U('cinder-imp', 'Cinder Imp', 'ember', 1, 2, 1, 'common', ['rush'], 'Rush.', 'imp'),
  U('lantern-sprite', 'Lantern Sprite', 'ember', 1, 1, 2, 'common', [], 'Surge: deal 1 damage to the enemy hero.', 'sprite',
    { surge: { do: 'damage', n: 1, target: 'enemyHero' } }),
  U('ash-hound', 'Ash Hound', 'ember', 2, 3, 2, 'common', [], 'It remembers every fire it ever ran from.', 'hound'),
  U('ember-acolyte', 'Ember Acolyte', 'ember', 2, 2, 3, 'common', [], 'Surge: gain 1 mana this turn only.', 'acolyte',
    { surge: { do: 'mana', n: 1 } }),
  U('pyre-dancer', 'Pyre Dancer', 'ember', 3, 3, 2, 'rare', ['twinstrike'], 'Twinstrike.', 'dancer'),
  U('sister-of-sparks', 'Sister of Sparks', 'ember', 3, 3, 3, 'rare', [], 'Surge: deal 2 damage to a random enemy unit.', 'sister',
    { surge: { do: 'damage', n: 2, target: 'randomEnemyUnit' } }),
  S('cinderfall', 'Cinderfall', 'ember', 2, 'common', 'Deal 3 damage to a unit.', 'meteor',
    { do: 'damage', n: 3, target: 'chooseUnit' }),
  U('magma-brute', 'Magma Brute', 'ember', 4, 5, 4, 'common', ['kindle'], 'Kindle.', 'brute'),
  U('phoenix-herald', 'Phoenix Herald', 'ember', 5, 4, 5, 'rare', [], 'Echo: summon a 2/2 Ash Chick in this lane.', 'phoenix',
    { echo: { do: 'summon', token: 'ash-chick', lane: 'same' } }),
  S('skyfire-rite', 'Skyfire Rite', 'ember', 5, 'epic', 'Deal 2 damage to all enemy units.', 'skyfire',
    { do: 'damage', n: 2, target: 'allEnemyUnits' }),
  C('heart-of-coals', 'Heart of Coals', 'ember', 2, 'rare', 'Give a friendly unit +2/+1 and Kindle.', 'heart',
    { atk: 2, hp: 1, keywords: ['kindle'], target: 'chooseFriendlyUnit' }),
  U('first-lantern', 'The First Lantern', 'ember', 7, 6, 7, 'legend', ['aegis'], 'Aegis. Surge: deal 3 damage to all enemy units.', 'lantern',
    { surge: { do: 'damage', n: 3, target: 'allEnemyUnits' } }),

  // ---- Tide Court: healing, Freeze, Aegis, card draw -------------------------------------
  U('tide-sprite', 'Tide Sprite', 'tide', 1, 1, 1, 'common', ['aegis'], 'Aegis.', 'tidesprite'),
  U('reef-warden', 'Reef Warden', 'tide', 2, 1, 5, 'common', ['guard'], 'Guard.', 'warden'),
  U('moonwell-oracle', 'Moonwell Oracle', 'tide', 2, 2, 2, 'rare', [], 'Surge: draw a card.', 'oracle',
    { surge: { do: 'draw', n: 1 } }),
  S('cold-snap', 'Cold Snap', 'tide', 1, 'common', 'Freeze a unit: it skips its next attack.', 'frost',
    { do: 'freeze', target: 'chooseUnit' }),
  S('moonwell', 'Moonwell', 'tide', 2, 'common', 'Restore 5 health to your hero. Draw a card.', 'well',
    { do: 'healDraw', n: 5, draw: 1 }),
  U('storm-petrel', 'Storm Petrel', 'tide', 3, 3, 3, 'common', ['skybound'], 'Skybound.', 'petrel'),
  U('drowned-knight', 'Drowned Knight', 'tide', 4, 4, 5, 'rare', ['aegis'], 'Aegis.', 'knight'),
  S('undertow', 'Undertow', 'tide', 3, 'rare', 'Return an enemy unit to its owner\'s hand.', 'undertow',
    { do: 'bounce', target: 'chooseEnemyUnit' }),
  U('leviathan-calf', 'Leviathan Calf', 'tide', 5, 5, 7, 'rare', ['guard'], 'Guard.', 'leviathan'),
  S('tidal-memory', 'Tidal Memory', 'tide', 4, 'epic', 'Draw 3 cards.', 'memory',
    { do: 'draw', n: 3 }),
  C('pearl-aegis', 'Pearl Aegis', 'tide', 2, 'rare', 'Give a friendly unit +0/+3 and Aegis.', 'pearl',
    { atk: 0, hp: 3, keywords: ['aegis'], target: 'chooseFriendlyUnit' }),
  U('mother-of-pearls', 'Mother of Pearls', 'tide', 8, 7, 9, 'legend', ['guard', 'aegis'], 'Guard, Aegis. Surge: restore 6 to your hero.', 'mother',
    { surge: { do: 'heal', n: 6, target: 'ownHero' } }),

  // ---- Thorn Court: swarms, growth, Guard walls ------------------------------------------
  U('sproutling', 'Sproutling', 'thorn', 1, 1, 2, 'common', [], 'Echo: summon a 1/1 Sprout in this lane.', 'sproutling',
    { echo: { do: 'summon', token: 'sprout', lane: 'same' } }),
  U('bramble-boar', 'Bramble Boar', 'thorn', 2, 2, 4, 'common', ['guard'], 'Guard.', 'boar'),
  U('seed-sower', 'Seed Sower', 'thorn', 2, 2, 2, 'common', [], 'Surge: summon a 1/1 Sprout in this lane.', 'sower',
    { surge: { do: 'summon', token: 'sprout', lane: 'same' } }),
  S('wild-growth', 'Wild Growth', 'thorn', 2, 'common', 'Give a friendly unit +2/+2.', 'growth',
    { do: 'buff', atk: 2, hp: 2, target: 'chooseFriendlyUnit' }),
  U('thornback-elk', 'Thornback Elk', 'thorn', 3, 3, 5, 'common', ['guard'], 'Guard.', 'elk'),
  U('canopy-archer', 'Canopy Archer', 'thorn', 3, 2, 3, 'rare', [], 'Surge: deal 2 damage to a unit.', 'archer',
    { surge: { do: 'damage', n: 2, target: 'chooseUnit' } }),
  S('rootquake', 'Rootquake', 'thorn', 4, 'rare', 'Deal 2 damage to all enemy units. Summon a Sprout in each empty lane of yours.', 'quake',
    { do: 'rootquake', n: 2 }),
  U('elder-oakheart', 'Elder Oakheart', 'thorn', 6, 5, 9, 'epic', ['guard'], 'Guard. Echo: summon two 2/3 Bramble Guards in this lane.', 'oakheart',
    { echo: { do: 'summon', token: 'bramble-guard', lane: 'same', count: 2 } }),
  U('wolf-of-the-hollow', 'Wolf of the Hollow', 'thorn', 4, 4, 4, 'rare', ['rush'], 'Rush.', 'wolf'),
  C('barkplate', 'Barkplate', 'thorn', 3, 'rare', 'Give a friendly unit +1/+4 and Guard.', 'bark',
    { atk: 1, hp: 4, keywords: ['guard'], target: 'chooseFriendlyUnit' }),
  S('harvest-moon', 'Harvest Moon', 'thorn', 5, 'epic', 'Give all your units +2/+2.', 'harvest',
    { do: 'buff', atk: 2, hp: 2, target: 'allFriendlyUnits' }),
  U('bramble-king', 'Ulf, the Bramble King', 'thorn', 8, 8, 8, 'legend', ['guard'], 'Guard. Surge: summon a 2/3 Bramble Guard in each lane.', 'king',
    { surge: { do: 'summon', token: 'bramble-guard', lane: 'each' } }),

  // ---- Gloom Court: Drain, Venom, destruction, secrets of the Hollow ----------------------
  U('hollow-wisp', 'Hollow Wisp', 'gloom', 1, 2, 2, 'common', ['veiled'], 'Veiled.', 'wisp'),
  U('grave-lantern', 'Grave Lantern', 'gloom', 2, 2, 3, 'common', ['drain'], 'Drain.', 'gravelantern'),
  U('venom-asp', 'Venom Asp', 'gloom', 2, 1, 2, 'rare', ['venom'], 'Venom.', 'asp'),
  S('whisper-of-ruin', 'Whisper of Ruin', 'gloom', 3, 'rare', 'Destroy a unit with 4 or less health.', 'whisper',
    { do: 'destroy', maxHp: 4, target: 'chooseUnit' }),
  U('pale-cartographer', 'Pale Cartographer', 'gloom', 3, 3, 3, 'common', [], 'Surge: draw a card, lose 2 health.', 'cartographer',
    { surge: { do: 'drawLose', n: 1, lose: 2 } }),
  U('night-heron', 'Night Heron', 'gloom', 3, 4, 3, 'common', ['skybound'], 'Skybound.', 'heron'),
  S('siphon-soul', 'Siphon Soul', 'gloom', 4, 'rare', 'Deal 3 damage to a unit. Restore 3 to your hero.', 'siphon',
    { do: 'damageHeal', n: 3, target: 'chooseUnit' }),
  U('hollow-knight', 'Hollow Knight', 'gloom', 5, 5, 5, 'rare', ['drain'], 'Drain.', 'hollowknight'),
  U('widow-of-ash', 'Widow of Ash', 'gloom', 4, 3, 4, 'epic', ['venom', 'veiled'], 'Venom, Veiled.', 'widow'),
  S('unmaking', 'Unmaking', 'gloom', 6, 'epic', 'Destroy a unit.', 'unmaking',
    { do: 'destroy', target: 'chooseUnit' }),
  C('shroud-of-moths', 'Shroud of Moths', 'gloom', 2, 'rare', 'Give a friendly unit +1/+1, Veiled and Drain.', 'moths',
    { atk: 1, hp: 1, keywords: ['veiled', 'drain'], target: 'chooseFriendlyUnit' }),
  U('ashen-regent', 'The Ashen Regent', 'gloom', 9, 8, 8, 'legend', ['drain', 'aegis'], 'Drain, Aegis. Surge: destroy the strongest enemy unit.', 'regent',
    { surge: { do: 'destroyStrongest' } }),

  // ---- Neutral skyfarers: lane tools, tricks, finishers ----------------------------------
  U('rope-runner', 'Rope Runner', 'neutral', 1, 1, 1, 'common', ['rush'], 'Rush.', 'runner'),
  U('sky-sailor', 'Sky Sailor', 'neutral', 2, 2, 3, 'common', [], 'He has fallen off three islands and climbed back twice.', 'sailor'),
  U('gull-rider', 'Gull Rider', 'neutral', 3, 3, 2, 'common', ['skybound'], 'Skybound.', 'gull'),
  U('ironwood-golem', 'Ironwood Golem', 'neutral', 4, 3, 7, 'common', ['guard'], 'Guard.', 'golem'),
  S('tailwind', 'Tailwind', 'neutral', 1, 'common', 'Draw a card. Gain 1 mana this turn only.', 'tailwind',
    { do: 'drawMana', n: 1, mana: 1 }),
  S('chart-the-storm', 'Chart the Storm', 'neutral', 2, 'rare', 'Look at the top 3 cards of your deck; draw the best of them (and one more).', 'chart',
    { do: 'draw', n: 2 }),
  U('duelist-of-dawn', 'Duelist of Dawn', 'neutral', 4, 4, 4, 'rare', ['twinstrike'], 'Twinstrike.', 'duelist'),
  U('cloud-whale', 'Cloud Whale', 'neutral', 7, 6, 8, 'epic', ['skybound', 'guard'], 'Skybound, Guard.', 'whale'),
  C('captains-coat', "Captain's Coat", 'neutral', 3, 'rare', 'Give a friendly unit +2/+2 and Rush.', 'coat',
    { atk: 2, hp: 2, keywords: ['rush'], target: 'chooseFriendlyUnit' }),
  U('the-last-cartographer', 'The Last Cartographer', 'neutral', 6, 5, 6, 'legend', [], 'Surge: draw 2 cards. Echo: draw a card.', 'lastcartographer',
    { surge: { do: 'draw', n: 2 }, echo: { do: 'draw', n: 1 } }),
];

// Tokens are real units on the table but never appear in decks or drafts.
export const TOKENS = {
  'sprout':        U('sprout', 'Sprout', 'thorn', 1, 1, 1, 'common', [], 'A hopeful green thing.', 'sprout'),
  'ash-chick':     U('ash-chick', 'Ash Chick', 'ember', 2, 2, 2, 'common', [], 'Still warm.', 'chick'),
  'bramble-guard': U('bramble-guard', 'Bramble Guard', 'thorn', 2, 2, 3, 'common', ['guard'], 'Guard.', 'brambleguard'),
  'tide-sprite-t': U('tide-sprite-t', 'Tide Sprite', 'tide', 1, 1, 1, 'common', ['aegis'], 'Aegis.', 'tidesprite'),
  'moth':          U('moth', 'Gloom Moth', 'gloom', 1, 1, 1, 'common', ['veiled'], 'Veiled.', 'moth'),
};

export const CARD_BY_ID = Object.fromEntries([...CARDS, ...Object.values(TOKENS)].map(c => [c.id, c]));
export const cardDef = id => CARD_BY_ID[id];
export const collectibleCount = CARDS.length;

// Hero powers: one per court, cost 2, once per turn. `target` uses engine target kinds.
export const HERO_POWERS = {
  ember:  { name: 'Kindle Spark', cost: 2, icon: 'flame', text: 'Deal 1 damage to a unit. If it dies, gain 1 mana.', effect: { do: 'damage', n: 1, target: 'chooseUnit', refundOnKill: 1 } },
  tide:   { name: 'Moonwell Draught', cost: 2, icon: 'wave', text: 'Restore 3 health to your hero or a friendly unit.', effect: { do: 'heal', n: 3, target: 'chooseFriendlyAny' } },
  thorn:  { name: 'Seedcall', cost: 2, icon: 'leaf', text: 'Summon a 1/1 Sprout in a lane of your choice.', effect: { do: 'summon', token: 'sprout', lane: 'choose' } },
  gloom:  { name: 'Hollow Whisper', cost: 2, icon: 'moon', text: 'Deal 1 damage to the enemy hero. Restore 1 to yours.', effect: { do: 'whisper' } },
};

// The 20-card starting deck for each court: court identity first, neutral tools second.
// Written as [cardId, copies] pairs; deckFromPairs() in engine.js expands and shuffles.
export const STARTER_DECKS = {
  ember: [['cinder-imp',2],['lantern-sprite',2],['ash-hound',2],['ember-acolyte',2],['pyre-dancer',1],
          ['sister-of-sparks',2],['cinderfall',2],['magma-brute',2],['phoenix-herald',1],['rope-runner',1],
          ['sky-sailor',1],['gull-rider',1],['tailwind',1]],
  tide:  [['tide-sprite',2],['reef-warden',2],['moonwell-oracle',2],['cold-snap',2],['moonwell',1],
          ['storm-petrel',2],['drowned-knight',2],['undertow',1],['leviathan-calf',1],['sky-sailor',2],
          ['ironwood-golem',1],['chart-the-storm',1],['tailwind',1]],
  thorn: [['sproutling',2],['bramble-boar',2],['seed-sower',2],['wild-growth',2],['thornback-elk',2],
          ['canopy-archer',2],['wolf-of-the-hollow',1],['rootquake',1],['sky-sailor',2],['ironwood-golem',1],
          ['rope-runner',1],['tailwind',1],['gull-rider',1]],
  gloom: [['hollow-wisp',2],['grave-lantern',2],['venom-asp',2],['whisper-of-ruin',2],['pale-cartographer',2],
          ['night-heron',2],['siphon-soul',2],['hollow-knight',2],['widow-of-ash',1],['sky-sailor',2],
          ['gull-rider',1]],
};
