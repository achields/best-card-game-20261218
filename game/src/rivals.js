// rivals.js — the eight duelists of the Ashen Ladder, the relics a run can earn, and the
// difficulty table. Each rival has a court, a hand-built deck, a personality the AI opponent
// reads (aggression, trade appetite, removal care, mistake rate) and an intro line, so every
// duel of an expedition feels like a different opponent rather than a bigger number.

export const RIVALS = [
  {
    id: 'pippa', name: 'Pippa the Lantern-Keeper', court: 'thorn', hp: 24, portrait: 'pippa',
    title: 'Keeper of the lowest lights',
    intro: 'Mind the sprouts, dear. They mind you back.',
    personality: { aggression: 0.35, tradeBias: 0.7, removalCare: 0.4, mistakeRate: 0.16 },
    deck: [['sproutling',3],['seed-sower',3],['bramble-boar',2],['wild-growth',2],['thornback-elk',2],
           ['canopy-archer',2],['sky-sailor',2],['rope-runner',2],['ironwood-golem',1],['tailwind',1]],
  },
  {
    id: 'sargasso', name: 'Captain Sargasso', court: 'tide', hp: 26, portrait: 'sargasso',
    title: 'Admiral of a drowned fleet',
    intro: 'The tide took my ships. It owes me a victory.',
    personality: { aggression: 0.45, tradeBias: 0.8, removalCare: 0.6, mistakeRate: 0.12 },
    deck: [['tide-sprite',3],['reef-warden',2],['moonwell-oracle',2],['cold-snap',2],['storm-petrel',2],
           ['drowned-knight',2],['moonwell',1],['leviathan-calf',1],['gull-rider',2],['sky-sailor',2],['chart-the-storm',1]],
  },
  {
    id: 'cinder', name: 'Mother Cinder', court: 'ember', hp: 26, portrait: 'cinder',
    title: 'Matriarch of the ash chapels',
    intro: 'Everything burns, child. I merely choose the order.',
    personality: { aggression: 0.8, tradeBias: 0.3, removalCare: 0.5, mistakeRate: 0.1 },
    deck: [['cinder-imp',3],['lantern-sprite',2],['ash-hound',3],['ember-acolyte',2],['pyre-dancer',2],
           ['sister-of-sparks',2],['cinderfall',2],['magma-brute',2],['phoenix-herald',1],['rope-runner',1]],
  },
  {
    id: 'cartographer', name: 'The Hollow Cartographer', court: 'gloom', hp: 28, portrait: 'cartographer',
    title: 'He maps places that are not there',
    intro: 'I have already drawn the map of your defeat.',
    personality: { aggression: 0.5, tradeBias: 0.65, removalCare: 0.85, mistakeRate: 0.08 },
    deck: [['hollow-wisp',3],['grave-lantern',2],['venom-asp',2],['whisper-of-ruin',2],['pale-cartographer',2],
           ['night-heron',2],['siphon-soul',2],['widow-of-ash',1],['hollow-knight',1],['chart-the-storm',2],['gull-rider',1]],
  },
  {
    id: 'ulf', name: 'Ulf, the Bramble King', court: 'thorn', hp: 32, portrait: 'ulf',
    title: 'Sovereign of the Rooted Isles',
    intro: 'My forest has eaten better duelists than you.',
    personality: { aggression: 0.55, tradeBias: 0.75, removalCare: 0.6, mistakeRate: 0.07 },
    deck: [['sproutling',2],['seed-sower',2],['bramble-boar',2],['thornback-elk',3],['canopy-archer',2],
           ['wolf-of-the-hollow',2],['rootquake',2],['elder-oakheart',1],['harvest-moon',1],['ironwood-golem',2],['bramble-king',1]],
  },
  {
    id: 'vex', name: 'Admiral Vex', court: 'tide', hp: 32, portrait: 'vex',
    title: 'The storm that learned to sail',
    intro: 'Hold your breath. The deep is patient, and so am I.',
    personality: { aggression: 0.6, tradeBias: 0.85, removalCare: 0.8, mistakeRate: 0.06 },
    deck: [['tide-sprite',2],['reef-warden',2],['moonwell-oracle',2],['cold-snap',2],['storm-petrel',2],
           ['drowned-knight',2],['undertow',2],['leviathan-calf',2],['tidal-memory',1],['pearl-aegis',1],['mother-of-pearls',1],['cloud-whale',1]],
  },
  {
    id: 'pyre', name: 'Sister Pyre', court: 'ember', hp: 34, portrait: 'pyre',
    title: 'First flame of the Ember Court',
    intro: 'Pray quickly. The rite has already begun.',
    personality: { aggression: 0.9, tradeBias: 0.25, removalCare: 0.65, mistakeRate: 0.05 },
    deck: [['cinder-imp',2],['lantern-sprite',2],['ash-hound',2],['ember-acolyte',2],['pyre-dancer',2],
           ['sister-of-sparks',2],['cinderfall',2],['magma-brute',2],['phoenix-herald',2],['skyfire-rite',1],
           ['heart-of-coals',1],['first-lantern',1],['duelist-of-dawn',1]],
  },
  {
    id: 'regent', name: 'The Ashen Regent', court: 'gloom', hp: 40, portrait: 'regent',
    title: 'Ruler of the court that burned',
    intro: 'Seven courts knelt. You are merely the eighth lesson.',
    personality: { aggression: 0.7, tradeBias: 0.7, removalCare: 0.95, mistakeRate: 0.02 },
    deck: [['hollow-wisp',2],['grave-lantern',2],['venom-asp',2],['whisper-of-ruin',2],['pale-cartographer',2],
           ['night-heron',2],['siphon-soul',2],['widow-of-ash',2],['hollow-knight',2],['unmaking',1],
           ['shroud-of-moths',1],['ashen-regent',1],['the-last-cartographer',1]],
  },
];

// The expedition ladder: seven duels, gentler rivals first, the Regent always last.
export const LADDER = ['pippa', 'sargasso', 'cinder', 'cartographer', 'ulf', 'vex', 'regent'];
export const rivalById = id => RIVALS.find(r => r.id === id);

// Relics are run-long passives, drafted 1-of-3 after odd-numbered victories. `hook` names the
// engine moment that reads them; every hook is implemented in engine.js applyRelicHooks().
export const RELICS = [
  { id: 'first-light',   icon: '🏮', name: 'Lantern of First Light', text: 'Start each duel with +1 mana crystal.', hook: 'startMana' },
  { id: 'emberheart',    icon: '♨', name: 'Emberheart',             text: 'Your Ember units have +1 Attack.', hook: 'courtAtk', court: 'ember' },
  { id: 'tideglass',     icon: '🔭', name: 'Tideglass',              text: 'Draw an extra card on your first turn of each duel.', hook: 'firstDraw' },
  { id: 'thornmail',     icon: '🌿', name: 'Thornmail Mantle',       text: 'Start each duel with 6 Armor.', hook: 'startArmor' },
  { id: 'gloomveil',     icon: '🌙', name: 'Gloomveil',              text: 'The first spell you cast each duel costs 2 less.', hook: 'firstSpellDiscount' },
  { id: 'sky-chart',     icon: '🗺', name: 'Sky Chart',              text: 'Your opening hand has +1 card.', hook: 'openingHand' },
  { id: 'phoenix-down',  icon: '🪶', name: 'Phoenix Down',           text: 'The first time your hero would fall each duel, survive at 5 health.', hook: 'deathSave' },
  { id: 'war-drum',      icon: '🥁', name: 'War Drum of Dawn',       text: 'Your units have +0/+1.', hook: 'unitHp' },
  { id: 'coin-of-winds', icon: '🪙', name: 'Coin of Winds',          text: 'Your hero power costs 1 less.', hook: 'powerDiscount' },
  { id: 'rootbound',     icon: '🌱', name: 'Rootbound Charm',        text: 'Your Thorn units have +1 Attack.', hook: 'courtAtk', court: 'thorn' },
  { id: 'deep-pearl',    icon: '🦪', name: 'Deep Pearl',             text: 'Your Tide units have +0/+2.', hook: 'courtHp', court: 'tide' },
  { id: 'moth-crown',    icon: '👑', name: 'Moth Crown',             text: 'Your Gloom units have +1 Attack.', hook: 'courtAtk', court: 'gloom' },
];
export const relicById = id => RELICS.find(r => r.id === id);

// Difficulty scales rival health, hand size and how often the AI second-guesses itself.
export const DIFFICULTIES = {
  novice: { label: 'Novice', rivalHpDelta: -4, rivalHandDelta: 0, mistakeScale: 1.8, blurb: 'A gentle climb. Rivals hesitate and hold back.' },
  adept:  { label: 'Adept',  rivalHpDelta: 0,  rivalHandDelta: 0, mistakeScale: 1.0, blurb: 'The ladder as the courts intended it.' },
  master: { label: 'Master', rivalHpDelta: 6,  rivalHandDelta: 1, mistakeScale: 0.35, blurb: 'Rivals are hale, sharp, and merciless.' },
};
