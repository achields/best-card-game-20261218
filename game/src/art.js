// art.js — every picture in TIDEBOUND is drawn here as inline SVG: 58 card illustrations,
// hero and rival portraits, court sigils and the card back. No image files, no network, no
// borrowed art: each card's motif key selects a silhouette painter, the court supplies the
// palette, and a hash of the card id scatters its stars, so the whole set looks hand-dealt
// yet stays deterministic between visits and screenshots.

import { COURTS } from './cards.js';

function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(hash) {
  let a = hash || 1;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}

// Court sigils, drawn as simple bold shapes so they read at thumbnail size.
export function courtIconSvg(icon, size = 18) {
  const paths = {
    flame: 'M12 2 C14 7 19 9 19 14 a7 7 0 1 1 -14 0 C5 9 10 7 12 2 Z M12 21 a3.4 3.4 0 0 1 -3.4-3.4 C8.6 15 11 14 12 11 C13 14 15.4 15 15.4 17.6 A3.4 3.4 0 0 1 12 21Z',
    wave: 'M2 15 C6 9 10 9 12 13 C14 9 18 9 22 15 L22 19 C18 13 14 13 12 17 C10 13 6 13 2 19 Z M2 9 C6 4 10 4 12 7 C14 4 18 4 22 9 L22 12 C18 7 14 7 12 10 C10 7 6 7 2 12 Z',
    leaf: 'M20 4 C11 4 4 10 4 20 C14 20 20 13 20 4 Z M4 20 C7 14 12 9 18 6 C13 11 8 16 5 21 Z',
    moon: 'M20 15 A9 9 0 1 1 9 4 A7.2 7.2 0 0 0 20 15 Z',
    star: 'M12 2 L14.6 9.2 L22 9.6 L16.4 14.4 L18 22 L12 17.8 L6 22 L7.6 14.4 L2 9.6 L9.4 9.2 Z',
  };
  return `<svg class="court-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[icon] || paths.star}" fill="currentColor"/></svg>`;
}

// Silhouette painters. Each returns SVG in a 200x140 stage, subject centred near (100, 78),
// drawn in `ink` with `glow` accents. They are deliberately bold: shape first, detail second.
const PAINTERS = {
  figure: (ink, glow) => `
    <circle cx="100" cy="34" r="13" fill="${ink}"/>
    <path d="M100 47 C84 52 78 64 80 80 L70 126 L130 126 L120 80 C122 64 116 52 100 47 Z" fill="${ink}"/>
    <path d="M82 66 L118 92 L114 102 L80 78 Z" fill="${glow}" opacity=".55"/>
    <circle cx="95" cy="32" r="2.6" fill="${glow}"/><circle cx="105" cy="32" r="2.6" fill="${glow}"/>`,
  hooded: (ink, glow) => `
    <path d="M100 18 C82 26 76 44 80 60 L64 126 L136 126 L120 60 C124 44 118 26 100 18 Z" fill="${ink}"/>
    <path d="M100 30 C88 36 85 48 88 58 L112 58 C115 48 112 36 100 30 Z" fill="${glow}" opacity=".28"/>
    <circle cx="93" cy="47" r="3.2" fill="${glow}"/><circle cx="107" cy="47" r="3.2" fill="${glow}"/>
    <path d="M84 126 L92 74 M116 126 L108 74" stroke="${glow}" stroke-width="3" opacity=".35"/>
    <path d="M132 34 L140 126 L133 126 L126 42 Z" fill="${ink}"/>
    <circle cx="131" cy="28" r="9" fill="${glow}"/><circle cx="131" cy="28" r="4.5" fill="#fff6dd"/>`,
  knight: (ink, glow) => `
    <path d="M100 24 L116 34 L114 58 L86 58 L84 34 Z" fill="${ink}"/>
    <rect x="90" y="42" width="20" height="5" rx="2" fill="${glow}"/>
    <path d="M82 62 L118 62 L124 122 L76 122 Z" fill="${ink}"/>
    <path d="M64 66 L84 60 L84 104 C76 100 68 92 64 82 Z" fill="${ink}"/>
    <path d="M70 72 L79 69 L79 96 C74 92 71 86 70 80 Z" fill="${glow}" opacity=".8"/>`,
  dancer: (ink, glow) => `
    <circle cx="100" cy="30" r="10" fill="${ink}"/>
    <path d="M100 40 C92 56 84 66 66 74 L74 82 C88 76 94 70 98 62 L86 124 L100 118 L112 124 L104 62 C110 70 118 76 132 80 L138 70 C120 62 108 52 100 40 Z" fill="${ink}"/>
    <circle cx="62" cy="66" r="6" fill="${glow}"/><circle cx="140" cy="62" r="6" fill="${glow}"/>`,
  imp: (ink, glow) => `
    <path d="M78 44 L62 20 L88 34 M122 44 L138 20 L112 34" stroke="${ink}" stroke-width="9" fill="none" stroke-linecap="round"/>
    <circle cx="100" cy="56" r="22" fill="${ink}"/>
    <circle cx="92" cy="54" r="4" fill="${glow}"/><circle cx="108" cy="54" r="4" fill="${glow}"/>
    <path d="M84 76 L116 76 L122 120 L78 120 Z" fill="${ink}"/>
    <path d="M122 96 C142 92 146 74 138 62" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
  beast: (ink, glow) => `
    <path d="M38 92 C36 68 54 56 84 54 L122 54 C140 54 150 44 158 30 L166 44 C160 58 152 64 146 68 L150 104 L138 104 L132 80 L70 80 L62 106 L50 106 L46 96 Z" fill="${ink}"/>
    <path d="M40 84 C26 78 22 62 30 50" stroke="${ink}" stroke-width="8" fill="none" stroke-linecap="round"/>
    <circle cx="156" cy="44" r="3.6" fill="${glow}"/>`,
  elk: (ink, glow) => `
    <path d="M140 40 L128 14 M140 40 L156 16 M134 28 L120 24 M148 28 L162 24" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>
    <path d="M36 94 C34 70 52 58 82 56 L120 56 C136 56 144 48 140 38 L156 40 C158 56 150 66 144 70 L148 106 L136 106 L130 82 L68 82 L60 108 L48 108 L44 98 Z" fill="${ink}"/>
    <circle cx="148" cy="50" r="3.6" fill="${glow}"/>`,
  bird: (ink, glow) => `
    <path d="M52 96 C70 66 104 52 138 58 L162 46 L150 66 C156 84 146 102 124 110 L96 118 L104 104 C84 108 64 106 52 96 Z" fill="${ink}"/>
    <path d="M76 92 C92 70 116 62 134 66 C120 84 98 94 76 92 Z" fill="${glow}" opacity=".55"/>
    <circle cx="142" cy="60" r="3.6" fill="${glow}"/>`,
  phoenix: (ink, glow) => `
    <path d="M100 34 C92 52 88 64 90 78 L62 52 L70 86 L48 72 L72 104 C66 116 58 124 46 128 C70 132 92 124 100 108 C108 124 130 132 154 128 C142 124 134 116 128 104 L152 72 L130 86 L138 52 L110 78 C112 64 108 52 100 34 Z" fill="${ink}"/>
    <circle cx="100" cy="62" r="6" fill="${glow}"/>`,
  sprite: (ink, glow) => `
    <ellipse cx="70" cy="58" rx="26" ry="11" fill="${glow}" opacity=".5" transform="rotate(-24 70 58)"/>
    <ellipse cx="130" cy="58" rx="26" ry="11" fill="${glow}" opacity=".5" transform="rotate(24 130 58)"/>
    <circle cx="100" cy="74" r="24" fill="${ink}"/>
    <circle cx="92" cy="70" r="4.4" fill="${glow}"/><circle cx="108" cy="70" r="4.4" fill="${glow}"/>
    <path d="M88 104 L100 122 L112 104 L106 100 L100 110 L94 100 Z" fill="${ink}"/>`,
  serpent: (ink, glow) => `
    <path d="M44 116 C70 96 130 116 132 92 C134 70 84 78 84 58 C84 42 104 36 118 44 L140 34 L132 54 C146 66 150 84 142 100 C128 128 66 132 44 116 Z" fill="${ink}"/>
    <circle cx="126" cy="46" r="3.6" fill="${glow}"/>
    <path d="M140 40 L156 36 M140 46 L154 50" stroke="${glow}" stroke-width="3" stroke-linecap="round"/>`,
  whale: (ink, glow) => `
    <path d="M26 84 C44 52 96 40 134 56 L168 34 L162 66 C172 84 160 104 132 112 C92 122 40 112 26 84 Z" fill="${ink}"/>
    <path d="M44 96 C76 108 120 106 146 92 C120 116 66 118 44 96 Z" fill="${glow}" opacity=".45"/>
    <circle cx="52" cy="78" r="4" fill="${glow}"/>
    <path d="M92 112 L104 130 L118 110 Z" fill="${ink}"/>`,
  tree: (ink, glow) => `
    <path d="M94 126 L97 84 L72 62 M103 84 L128 60 M100 78 L100 44" stroke="${ink}" stroke-width="11" fill="none" stroke-linecap="round"/>
    <circle cx="66" cy="52" r="24" fill="${ink}"/><circle cx="134" cy="50" r="26" fill="${ink}"/>
    <circle cx="100" cy="34" r="28" fill="${ink}"/>
    <circle cx="84" cy="44" r="4" fill="${glow}"/><circle cx="118" cy="58" r="4" fill="${glow}"/><circle cx="100" cy="26" r="4" fill="${glow}"/>`,
  golem: (ink, glow) => `
    <path d="M74 44 L126 44 L138 78 L130 124 L106 124 L102 96 L96 96 L92 124 L68 124 L62 78 Z" fill="${ink}"/>
    <circle cx="90" cy="60" r="4.4" fill="${glow}"/><circle cx="110" cy="60" r="4.4" fill="${glow}"/>
    <path d="M62 78 L40 104 L52 112 L68 92 M138 78 L160 104 L148 112 L132 92" fill="${ink}"/>`,
  lantern: (ink, glow) => `
    <rect x="72" y="34" width="56" height="10" rx="4" fill="${ink}"/>
    <path d="M78 44 L122 44 L130 104 L70 104 Z" fill="${ink}"/>
    <path d="M86 52 L114 52 L118 96 L82 96 Z" fill="${glow}"/>
    <path d="M100 58 C106 68 112 72 112 82 a12 12 0 1 1 -24 0 C88 72 94 68 100 58 Z" fill="#fff3d6"/>
    <rect x="76" y="104" width="48" height="9" rx="4" fill="${ink}"/>
    <path d="M100 34 L100 20 M88 20 L112 20" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>`,
  shell: (ink, glow) => `
    <path d="M34 104 C34 62 64 38 100 38 C136 38 166 62 166 104 C140 92 60 92 34 104 Z" fill="${ink}"/>
    <path d="M100 38 L100 94 M66 48 L76 94 M134 48 L124 94" stroke="${glow}" stroke-width="4" opacity=".6"/>
    <circle cx="100" cy="102" r="15" fill="${glow}"/><circle cx="95" cy="97" r="5" fill="#ffffff" opacity=".85"/>`,
  sprout: (ink, glow) => `
    <path d="M100 126 C100 100 100 84 100 66" stroke="${ink}" stroke-width="8" stroke-linecap="round"/>
    <path d="M100 76 C78 76 62 62 60 40 C82 42 98 54 100 76 Z" fill="${ink}"/>
    <path d="M100 66 C122 66 138 52 140 30 C118 32 102 44 100 66 Z" fill="${ink}"/>
    <circle cx="92" cy="98" r="3.6" fill="${glow}"/><circle cx="108" cy="98" r="3.6" fill="${glow}"/>`,
  moth: (ink, glow) => `
    <ellipse cx="64" cy="70" rx="34" ry="17" fill="${ink}" transform="rotate(-26 64 70)"/>
    <ellipse cx="136" cy="70" rx="34" ry="17" fill="${ink}" transform="rotate(26 136 70)"/>
    <ellipse cx="72" cy="98" rx="24" ry="12" fill="${ink}" transform="rotate(20 72 98)"/>
    <ellipse cx="128" cy="98" rx="24" ry="12" fill="${ink}" transform="rotate(-20 128 98)"/>
    <ellipse cx="100" cy="82" rx="9" ry="26" fill="${ink}"/>
    <circle cx="64" cy="66" r="6" fill="${glow}"/><circle cx="136" cy="66" r="6" fill="${glow}"/>`,
  meteor: (ink, glow) => `
    <circle cx="128" cy="92" r="26" fill="${ink}"/>
    <circle cx="118" cy="84" r="7" fill="${glow}"/><circle cx="140" cy="100" r="5" fill="${glow}"/>
    <path d="M112 72 L34 18 L58 66 L18 44 L74 92 Z" fill="${glow}" opacity=".8"/>`,
  waveScene: (ink, glow) => `
    <path d="M14 118 C34 78 66 62 92 70 C74 78 68 92 76 104 C60 96 40 104 34 122 Z" fill="${ink}"/>
    <path d="M84 122 C96 84 128 62 158 70 C140 80 134 94 142 108 C124 98 102 106 96 124 Z" fill="${ink}" opacity=".82"/>
    <circle cx="150" cy="40" r="17" fill="${glow}"/>`,
  frost: (ink, glow) => `
    <g stroke="${glow}" stroke-width="7" stroke-linecap="round">
      <path d="M100 26 L100 124 M58 50 L142 100 M142 50 L58 100"/>
      <path d="M100 26 L86 42 M100 26 L114 42 M100 124 L86 108 M100 124 L114 108"/>
    </g><circle cx="100" cy="75" r="11" fill="${ink}"/>`,
  object: (ink, glow) => `
    <circle cx="100" cy="76" r="36" fill="${ink}"/>
    <circle cx="100" cy="76" r="24" fill="${glow}" opacity=".75"/>
    <path d="M100 40 L108 68 L136 76 L108 84 L100 112 L92 84 L64 76 L92 68 Z" fill="${ink}"/>`,
};

// Which painter each motif uses; unlisted motifs fall back to a court-appropriate figure.
const MOTIF_PAINTER = {
  imp: 'imp', sprite: 'sprite', tidesprite: 'sprite', hound: 'beast', acolyte: 'hooded',
  dancer: 'dancer', sister: 'figure', meteor: 'meteor', brute: 'golem', phoenix: 'phoenix',
  skyfire: 'meteor', heart: 'object', lantern: 'lantern', warden: 'knight', oracle: 'hooded',
  frost: 'frost', well: 'object', petrel: 'bird', knight: 'knight', undertow: 'waveScene',
  leviathan: 'whale', memory: 'waveScene', pearl: 'shell', mother: 'shell',
  sproutling: 'sprout', sprout: 'sprout', boar: 'beast', sower: 'figure', growth: 'tree',
  elk: 'elk', archer: 'figure', quake: 'tree', oakheart: 'tree', wolf: 'beast', bark: 'tree',
  harvest: 'object', king: 'tree', wisp: 'sprite', gravelantern: 'lantern', asp: 'serpent',
  whisper: 'hooded', cartographer: 'hooded', heron: 'bird', siphon: 'object',
  hollowknight: 'knight', widow: 'hooded', unmaking: 'object', moths: 'moth', moth: 'moth',
  regent: 'hooded', runner: 'figure', sailor: 'figure', gull: 'bird', golem: 'golem',
  tailwind: 'bird', chart: 'object', duelist: 'figure', whale: 'whale', coat: 'figure',
  lastcartographer: 'hooded', chick: 'bird', brambleguard: 'tree',
};

function starField(rng, count, w, h) {
  let stars = '';
  for (let i = 0; i < count; i++) {
    const x = (rng() * w).toFixed(1), y = (rng() * h * 0.72).toFixed(1);
    const r = (0.8 + rng() * 1.7).toFixed(2), o = (0.35 + rng() * 0.6).toFixed(2);
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="${o}"/>`;
  }
  return stars;
}

function islandSilhouette(rng, ink) {
  const drift = Math.floor(rng() * 30) - 15;
  return `<path d="M${8 + drift} 128 L192 128 L168 140 L118 140 L100 152 L82 140 L34 140 Z" fill="${ink}" opacity=".9"/>
          <path d="M30 128 L58 116 L84 128 M122 128 L148 114 L176 128" stroke="${ink}" stroke-width="5" fill="none" opacity=".55"/>`;
}

// The illustration window of a card: gradient dusk sky, court moon, stars, floating isle,
// and the motif silhouette. viewBox 200x140; CSS crops it into the card frame.
export function cardArtSvg(def) {
  const court = COURTS[def.court] || COURTS.neutral;
  const rng = seeded(hashOf(def.id));
  const gid = `art-${def.id}`;
  const painter = PAINTERS[MOTIF_PAINTER[def.art] || 'figure'];
  const moonX = 34 + Math.floor(rng() * 130);
  return `<svg class="card-art-svg" viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${court.deep}"/><stop offset=".55" stop-color="${court.color}"/>
      <stop offset="1" stop-color="${court.glow}"/>
    </linearGradient></defs>
    <rect width="200" height="140" fill="url(#${gid})"/>
    ${starField(rng, 26, 200, 140)}
    <circle cx="${moonX}" cy="30" r="15" fill="#fff6dd" opacity=".92"/>
    <circle cx="${moonX - 6}" cy="26" r="13" fill="${court.deep}" opacity=".28"/>
    ${islandSilhouette(rng, court.deep)}
    ${painter('#1b1430', court.glow)}
  </svg>`;
}

// Hero and rival portraits: a bust silhouette in a court medallion, varied by portrait key.
const PORTRAIT_PAINTER = {
  ember: 'hooded', tide: 'figure', thorn: 'tree', gloom: 'hooded', neutral: 'figure',
  pippa: 'figure', sargasso: 'knight', cinder: 'hooded', cartographer: 'hooded',
  ulf: 'elk', vex: 'knight', pyre: 'dancer', regent: 'hooded',
};
export function portraitSvg(portraitKey, courtId) {
  const court = COURTS[courtId] || COURTS.neutral;
  const rng = seeded(hashOf(portraitKey + courtId));
  const painter = PAINTERS[PORTRAIT_PAINTER[portraitKey] || 'figure'];
  const gid = `port-${portraitKey}-${courtId}`;
  return `<svg class="portrait-svg" viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="${gid}" cx=".5" cy=".38" r=".85">
      <stop offset="0" stop-color="${court.glow}"/><stop offset=".55" stop-color="${court.color}"/>
      <stop offset="1" stop-color="${court.deep}"/>
    </radialGradient></defs>
    <rect width="200" height="140" fill="url(#${gid})"/>
    ${starField(rng, 18, 200, 140)}
    ${painter('#171126', '#fff3d6')}
  </svg>`;
}

// The card back: court sigil over a woven diamond lattice, gold on deep court colour.
export function cardBackSvg(courtId) {
  const court = COURTS[courtId] || COURTS.neutral;
  const gid = `back-${courtId}`;
  return `<svg class="card-back-svg" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><pattern id="${gid}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="16" height="16" fill="${court.deep}"/>
      <rect width="8" height="8" fill="${court.color}" opacity=".5"/>
      <rect x="8" y="8" width="8" height="8" fill="${court.color}" opacity=".5"/>
    </pattern></defs>
    <rect width="100" height="140" fill="url(#${gid})"/>
    <rect x="6" y="6" width="88" height="128" rx="8" fill="none" stroke="#e8c877" stroke-width="2.4"/>
    <circle cx="50" cy="70" r="24" fill="${court.deep}" stroke="#e8c877" stroke-width="2.4"/>
    <g transform="translate(35 55) scale(1.25)" color="${court.glow}">${courtIconSvg(court.icon, 24)}</g>
  </svg>`;
}

// The title-screen skyline: layered floating isles, lanterns and a great court moon.
// Pure decoration, stretched behind the title and end screens.
export function skylineSvg() {
  const rng = seeded(hashOf('tidebound-skyline'));
  let lanterns = '';
  for (let i = 0; i < 42; i++) {
    const x = (rng() * 1280).toFixed(0), y = (60 + rng() * 430).toFixed(0);
    const r = (2 + rng() * 4.5).toFixed(1);
    lanterns += `<circle class="sky-lantern" cx="${x}" cy="${y}" r="${r}" fill="#ffd98a" opacity="${(0.35 + rng() * 0.6).toFixed(2)}" style="animation-delay:${(rng() * 6).toFixed(1)}s"/>`;
  }
  return `<svg class="skyline-svg" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0d1233"/><stop offset=".45" stop-color="#2c2158"/>
        <stop offset=".78" stop-color="#6e3555"/><stop offset="1" stop-color="#c96f3b"/>
      </linearGradient>
      <radialGradient id="moon-glow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#fff3d6" stop-opacity=".95"/>
        <stop offset=".35" stop-color="#ffe9b0" stop-opacity=".45"/>
        <stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1280" height="800" fill="url(#sky-grad)"/>
    ${starField(rng, 130, 1280, 800)}
    <circle cx="1152" cy="116" r="170" fill="url(#moon-glow)"/>
    <circle cx="1152" cy="116" r="62" fill="#fff6dd"/>
    <circle cx="1128" cy="100" r="55" fill="#2c2158" opacity=".16"/>
    ${lanterns}
    <g fill="#1a1440">
      <path d="M-40 640 L300 640 L210 720 L120 800 L60 720 Z"/>
      <path d="M860 600 L1340 600 L1200 700 L1080 800 L980 700 Z"/>
      <path d="M420 700 L760 700 L660 780 L560 800 L500 780 Z" opacity=".85"/>
    </g>
    <g fill="#120d33">
      <path d="M120 640 l14 -64 l12 64 M196 640 l10 -44 l10 44 M1040 600 l14 -70 l12 70 M1140 600 l10 -46 l10 46"/>
    </g>
    <g fill="#ffd98a">
      <circle cx="137" cy="600" r="4"/><circle cx="206" cy="618" r="3.4"/>
      <circle cx="1057" cy="556" r="4.2"/><circle cx="1150" cy="578" r="3.4"/>
    </g>
  </svg>`;
}
