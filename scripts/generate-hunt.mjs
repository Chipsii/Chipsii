// Bloodborne-flavoured animated profile SVGs, built from real GitHub API data.
//   node scripts/generate-hunt.mjs            (needs GH_TOKEN for full stats)
//   MOCK=1 node scripts/generate-hunt.mjs     (fake data, layout testing only)
// Output goes to $OUT/hunt (default: ./dist/hunt).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, hunter } from './lib/data.mjs';
import { Scene, C, FONT_SERIF, esc, rng } from './lib/svg.mjs';

// ───────────────────────── config (edit me) ─────────────────────────
const CFG = {
  NAME: process.env.DISPLAY_NAME || 'HASIB',
  HANDLE: 'CHIPSII',
  ROLE: 'SOFTWARE ENGINEER',
  TAGLINES: [
    'Software engineer  ·  TypeScript  ·  Laravel  ·  NestJS  ·  React',
    'Learning LLMs and AI tooling by lantern light',
    'Looking for worthy allies. Let us build something.',
  ],
  EXCLUDE_LANGS: [], // e.g. ['HTML', 'CSS']
  MAX_LANGS: 6,
  FOOTER_LINE: 'Thank you for visiting, hunter.',
};
const OUT = join(process.env.OUT || 'dist', 'hunt');

const W = 1000;
const SERIF = `font-family="${FONT_SERIF}"`;
const LANG_COLORS = ['#e11d2e', '#ff7a1a', '#d9a441', '#e8dcc8', '#9a6bc0', '#4f86b8', '#7a1d12', '#6f7b96'];

// ───────────────────────── shared pieces ─────────────────────────

// One-shot animation that plays once on load, then holds the final value.
// The element carries the FINAL value as its base attribute (so viewers without SMIL see the finished state);
// the animation starts at t=0 from `from`, waits `delay` seconds, then eases to `to` over `dur`.
function once(attr, from, to, delay = 0.1, dur = 1.5) {
  const total = +(delay + dur).toFixed(2);
  if (delay <= 0.001) return `<animate attributeName="${attr}" dur="${dur}s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".2 .7 .3 1" values="${from};${to}"/>`;
  const d = +(delay / total).toFixed(4);
  return `<animate attributeName="${attr}" dur="${total}s" fill="freeze" calcMode="spline" keyTimes="0;${d};1" keySplines="0 0 1 1;.2 .7 .3 1" values="${from};${from};${to}"/>`;
}
function sectionTitle(s, text, y = 34) {
  const cx = W / 2;
  const tw = text.length * 21 + 60; // letter-spacing 7 + glyphs, kept generous so ornaments clear the text
  s.add(
    `<text x="${cx}" y="${y}" text-anchor="middle" ${SERIF} font-size="21" font-weight="700" letter-spacing="7" fill="${C.gold}">${esc(text)}</text>` +
      `<g stroke="${C.gold}" stroke-opacity=".55" stroke-width="1"><line x1="40" y1="${y - 7}" x2="${cx - tw / 2}" y2="${y - 7}"/><line x1="${cx + tw / 2}" y1="${y - 7}" x2="960" y2="${y - 7}"/></g>` +
      `<g fill="${C.bloodHi}" class="pl"><path d="M${cx - tw / 2 - 12},${y - 7}l5,-5l5,5l-5,5z"/><path d="M${cx + tw / 2 + 2},${y - 7}l5,-5l5,5l-5,5z"/></g>`
  );
}

function atmosphere(s, { ash = 24, embers = 10, fog = 0.16, seed = 1, h = s.h } = {}) {
  if (fog) s.fog(0, h * 0.35, s.w, h * 0.65, { layers: 3, seed: seed + 1, opacity: fog });
  s.ash(0, 0, s.w, h, { count: ash, seed: seed + 2, dir: 'down' });
  if (embers) s.ash(0, 0, s.w, h, { count: embers, seed: seed + 3, dir: 'up', embers: true });
}

// ───────────────────────── header ─────────────────────────
function header() {
  const H = 300;
  const s = new Scene(W, H);
  s.background([[0, '#040307'], [0.55, '#12070f'], [1, '#2a0a12']]);
  s.stars(70, 4, 170);
  s.moon(805, 108, 72);
  s.clouds(30, 120, { count: 4, seed: 11 });
  s.lightning(585, 0, 215, { seed: 3, dur: 11, delay: 3.5 });
  s.lightning(945, 0, 190, { seed: 9, dur: 17, delay: 9, flash: 0.16 });

  const keepTextClear = (x) => (x < 640 ? { h: 46, needle: 20 } : { h: 96, needle: 52 });
  s.skyline({ base: H, seed: 12, color: '#1a0a17', hMin: 40, hMax: 96, needleMax: 52, windows: 0, maxAt: keepTextClear, opacity: 0.95 });
  s.fog(0, 205, W, 95, { layers: 4, seed: 2, opacity: 0.2 });
  const near = (x) => (x < 640 ? { h: 44, needle: 18 } : { h: 76, needle: 46 });
  const lights = s.skyline({ base: H, seed: 27, color: C.night, hMin: 22, hMax: 62, needleMax: 40, windows: 0.5, maxAt: near });
  s.cathedral(800, H, 190, 128);
  s.windowsLit(lights, 31);
  for (const lx of [70, 345, 620, 935]) s.lamp(lx, H, 34);

  s.crows(2, { yMin: 25, yMax: 110, seed: 21 });
  s.bats(5, { yMin: 30, yMax: 170, seed: 8 });
  s.fog(0, 230, W, 70, { layers: 3, seed: 7, opacity: 0.17 });
  s.ash(0, 0, W, H, { count: 26, seed: 14, dir: 'down' });
  s.ash(0, 0, W, H, { count: 14, seed: 15, dir: 'up', embers: true });

  // Title: typed in with a clip that grows in steps. The name is forced to a fixed width
  // with textLength so the reveal lines up no matter which font the viewer has.
  const name = CFG.NAME.toUpperCase();
  const fs = 86;
  const tx = 62;
  const textLen = Math.round(name.length * fs * 0.74);
  const cycle = 30, tStart = 0.9, step = 0.22;
  const n = name.length;
  const full = textLen + 12;
  const times = [0], widths = [0];
  for (let i = 1; i <= n; i++) {
    times.push((tStart + (i - 1) * step) / cycle);
    widths.push(Math.round((i / n) * textLen) + (i === n ? 12 : 0));
  }
  times.push(1);
  widths.push(full);
  const kt = times.map((t) => Math.round(t * 10000) / 10000).join(';');
  const cx = widths.map((w) => tx - 4 + w);
  s.def(
    `<clipPath id="typeclip"><rect x="${tx - 6}" y="36" width="${full}" height="112"><animate attributeName="width" dur="${cycle}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${kt}" values="${widths.join(';')}"/></rect></clipPath>` +
      `<filter id="glow" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>` +
      `<linearGradient id="nameg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4e2"/><stop offset=".6" stop-color="#e8dcc8"/><stop offset="1" stop-color="#c9a98a"/></linearGradient>`
  );
  s.add(
    `<g clip-path="url(#typeclip)">` +
      `<text x="${tx}" y="128" ${SERIF} font-size="${fs}" font-weight="700" textLength="${textLen}" lengthAdjust="spacingAndGlyphs" fill="${C.bloodHi}" filter="url(#glow)" class="pl" style="animation-duration:4s">${esc(name)}</text>` +
      `<text x="${tx}" y="128" ${SERIF} font-size="${fs}" font-weight="700" textLength="${textLen}" lengthAdjust="spacingAndGlyphs" fill="url(#nameg)" stroke="#3a0a10" stroke-width="1.2" paint-order="stroke">${esc(name)}</text>` +
      `</g>` +
      `<rect class="bl" y="52" width="5" height="82" fill="${C.bloodHi}" x="${cx[cx.length - 2]}"><animate attributeName="x" dur="${cycle}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${kt}" values="${cx.join(';')}"/></rect>`
  );

  s.add(
    `<text x="${tx + 2}" y="166" ${SERIF} font-size="15" letter-spacing="6" fill="${C.gold}">${esc(CFG.HANDLE)}  ·  ${esc(CFG.ROLE)}</text>` +
      `<line x1="${tx + 2}" y1="177" x2="${tx + 380}" y2="177" stroke="${C.bloodHi}" stroke-opacity=".6" stroke-width="1"/>` +
      `<rect x="${tx + 2}" y="175" width="60" height="4" fill="${C.goldHi}" opacity=".9"><animate attributeName="x" dur="4.5s" repeatCount="indefinite" values="${tx};${tx + 330};${tx}"/></rect>`
  );

  const taglineCss =
    '@keyframes tl{0%{opacity:0;transform:translateY(9px)}3.5%{opacity:1;transform:translateY(0)}29%{opacity:1;transform:translateY(0)}33.3%{opacity:0;transform:translateY(-7px)}100%{opacity:0}}';
  s.style(taglineCss);
  const per = 5;
  CFG.TAGLINES.forEach((t, i) => {
    s.add(
      `<text x="${tx + 2}" y="208" ${SERIF} font-size="19" font-style="italic" fill="#d6c3a8" opacity="${i === 0 ? 1 : 0}" style="animation:tl ${per * CFG.TAGLINES.length}s ease-in-out infinite;animation-delay:${i * per}s;animation-fill-mode:backwards">${esc(t)}</text>`
    );
  });

  s.vignette();
  return s.toString(`${CFG.NAME} (${CFG.HANDLE})`, 'Animated gothic night sky with a blood moon, lightning, bats and a typed title.');
}

// ───────────────────────── divider ─────────────────────────
function divider() {
  const s = new Scene(W, 44);
  const g = s.id('dg'), glint = s.id('gl');
  s.def(
    `<linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="${C.blood}" stop-opacity="0"/><stop offset=".5" stop-color="${C.blood}"/><stop offset="1" stop-color="${C.blood}" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="${glint}" x1="0" x2="1"><stop offset="0" stop-color="${C.goldHi}" stop-opacity="0"/><stop offset=".5" stop-color="${C.goldHi}"/><stop offset="1" stop-color="${C.goldHi}" stop-opacity="0"/></linearGradient>`
  );
  s.add(
    `<rect x="40" y="21" width="920" height="2" fill="url(#${g})"/>` +
      `<rect y="20" width="140" height="4" fill="url(#${glint})" opacity=".85"><animate attributeName="x" dur="6s" repeatCount="indefinite" values="-140;1000"/></rect>` +
      `<g transform="translate(500,22)"><g><path d="M0,-11L11,0L0,11L-11,0Z" fill="${C.night}" stroke="${C.gold}" stroke-width="1.4"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="18s" repeatCount="indefinite"/></g>` +
      `<path class="pl" d="M0,-5L5,0L0,5L-5,0Z" fill="${C.bloodHi}"/>` +
      `<path class="pl" d="M-34,0l5,-4l5,4l-5,4z M24,0l5,-4l5,4l-5,4z" fill="${C.gold}" style="animation-delay:-1.2s"/></g>`
  );
  s.ash(0, 0, W, 44, { count: 6, seed: 3, dir: 'up', embers: true });
  return s.toString('Divider', 'Animated ornamental divider');
}

// ───────────────────────── icons (28x28 box) ─────────────────────────
const ICON = {
  drop: () => `<path d="M14,2C14,2 5,12 5,18a9,9 0 0 0 18,0C23,12 14,2 14,2Z" fill="${C.bloodHi}"/><path d="M10,17a4,4 0 0 0 4,5" fill="none" stroke="#ffb3a8" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
  blades: () => `<g stroke="${C.gold}" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="6" x2="22" y2="22"/><line x1="22" y1="6" x2="6" y2="22"/></g><g fill="${C.bloodHi}"><circle cx="5" cy="5" r="2.4"/><circle cx="23" cy="5" r="2.4"/></g>`,
  eye: () => `<path d="M1,14Q14,1 27,14Q14,27 1,14Z" fill="none" stroke="${C.gold}" stroke-width="2"/><circle class="pl fb" cx="14" cy="14" r="5" fill="${C.bloodHi}"/><circle cx="14" cy="14" r="2" fill="${C.night}"/>`,
  gear: () => `<g><circle cx="14" cy="14" r="9" fill="none" stroke="${C.gold}" stroke-width="5" stroke-dasharray="3.5 3.5"/><circle cx="14" cy="14" r="6" fill="none" stroke="${C.gold}" stroke-width="2"/><animateTransform attributeName="transform" type="rotate" from="0 14 14" to="360 14 14" dur="14s" repeatCount="indefinite"/></g>`,
  lantern: () => `<path d="M9,6Q14,-2 19,6" fill="none" stroke="${C.gold}" stroke-width="1.8"/><rect x="8" y="6" width="12" height="17" rx="2" fill="none" stroke="${C.gold}" stroke-width="2"/><path class="fl" d="M14,10Q18,15 14,21Q10,15 14,10Z" fill="#ffb347"/><line x1="7" y1="25" x2="21" y2="25" stroke="${C.gold}" stroke-width="2.4" stroke-linecap="round"/>`,
  moon: () => `<path d="M18,3A11,11 0 1 0 25,19A9,9 0 1 1 18,3Z" fill="${C.goldHi}"/>`,
  flame: () => `<path class="fl fb" d="M14,1C16,8 23,10 23,18a9,9 0 0 1 -18,0C5,13 10,12 10,7C12,9 13,6 14,1Z" fill="${C.ember}"/><path class="fl fb" d="M14,12C15,16 19,17 19,21a5,5 0 0 1 -10,0C9,18 13,17 14,12Z" fill="#ffd27a" style="animation-duration:1.7s"/>`,
  star: () => `<path class="pl" d="M14,1L17.5,10.5L27,14L17.5,17.5L14,27L10.5,17.5L1,14L10.5,10.5Z" fill="${C.goldHi}"/>`,
};

// ───────────────────────── stats ─────────────────────────
function tile(s, { x, y, w, h, title, label, value, icon, idx, decimals = 0, suffix = '' }) {
  const clip = s.id('tcl');
  s.def(`<clipPath id="${clip}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath>`);
  s.add(
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#tileg)" stroke="${C.bloodDeep}" stroke-width="1.3"/>` +
      `<rect class="pl" x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="4" fill="none" stroke="${C.bloodHi}" stroke-opacity=".55" stroke-width="1" style="animation-delay:-${(idx * 0.7).toFixed(1)}s"/>`
  );
  s.clipped(clip, () => {
    s.fog(x, y + h * 0.3, w, h * 0.7, { layers: 2, seed: 40 + idx, opacity: 0.2 });
    s.ash(x, y, w, h, { count: 9, seed: 60 + idx, dir: 'down' });
    s.ash(x, y, w, h, { count: 4, seed: 80 + idx, dir: 'up', embers: true });
  });
  s.add(`<g fill="${C.gold}"><path d="M${x + 5},${y + 12}l4,-4l-4,-4l-4,4z"/><path d="M${x + w - 5},${y + h - 4}l4,-4l-4,-4l-4,4z" opacity=".6"/></g>`);
  s.add(`<text x="${x + 24}" y="${y + 32}" ${SERIF} font-size="13" font-weight="700" letter-spacing="3.2" fill="${C.gold}">${esc(title.toUpperCase())}</text>`);
  s.add(`<g transform="translate(${x + w - 58},${y + 14}) scale(1.45)">${ICON[icon]()}</g>`);
  s.countUp(x + 24, y + h - 40, value, {
    decimals,
    suffix,
    start: 0.1 + idx * 0.06,
    attrs: `${SERIF} font-size="46" font-weight="700" fill="#f4e9d6"`,
  });
  s.add(`<text x="${x + 24}" y="${y + h - 14}" ${SERIF} font-size="12.5" letter-spacing="1.2" fill="${C.dim}">${esc(label)}</text>`);
}

function stats(d, hero) {
  const H = 650;
  const s = new Scene(W, H);
  s.background([[0, '#06040a'], [1, '#14070e']]);
  s.def(`<linearGradient id="tileg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16090f"/><stop offset="1" stop-color="#0b0509"/></linearGradient>`);
  s.stars(26, 6, H);
  sectionTitle(s, "HUNTER'S RECORD");

  // level card
  const cy = 132;
  s.add(`<rect x="30" y="58" width="940" height="152" rx="6" fill="url(#tileg)" stroke="${C.bloodDeep}" stroke-width="1.3"/>`);
  s.add(
    `<g>` +
      `<circle cx="122" cy="${cy}" r="54" fill="none" stroke="${C.gold}" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>` +
      `<animateTransform attributeName="transform" type="rotate" from="0 122 ${cy}" to="360 122 ${cy}" dur="22s" repeatCount="indefinite"/></g>` +
      `<g><circle cx="122" cy="${cy}" r="62" fill="none" stroke="${C.bloodHi}" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="26 14 4 14"/>` +
      `<animateTransform attributeName="transform" type="rotate" from="360 122 ${cy}" to="0 122 ${cy}" dur="34s" repeatCount="indefinite"/></g>` +
      `<circle class="pl" cx="122" cy="${cy}" r="44" fill="${C.bloodDeep}" fill-opacity=".35" stroke="${C.gold}" stroke-width="1.4"/>`
  );
  s.countUp(122, cy + 11, hero.level, { anchor: 'middle', start: 0.1, attrs: `${SERIF} font-size="36" font-weight="700" fill="#f4e9d6"` });
  s.add(`<text x="122" y="${cy - 20}" text-anchor="middle" ${SERIF} font-size="10.5" letter-spacing="3" fill="${C.gold}">LEVEL</text>`);

  const bx = 236, bw = 690, by = 112;
  s.add(`<text x="${bx}" y="92" ${SERIF} font-size="24" font-weight="700" letter-spacing="3" fill="${C.bone}">${esc(CFG.NAME.toUpperCase())}</text>`);
  s.add(`<text x="${bx + bw}" y="92" text-anchor="end" ${SERIF} font-size="13" letter-spacing="3" fill="${C.gold}">@${esc(d.login.toUpperCase())}</text>`);
  const fillW = Math.max(6, Math.round(bw * hero.progress));
  const clipb = s.id('hb');
  s.def(
    `<clipPath id="${clipb}"><rect x="${bx}" y="${by}" width="${bw}" height="24" rx="3"/></clipPath>` +
      `<linearGradient id="hpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4a52"/><stop offset=".5" stop-color="#b3121f"/><stop offset="1" stop-color="#6d0a14"/></linearGradient>` +
      `<linearGradient id="shine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
  );
  s.add(
    `<rect x="${bx - 3}" y="${by - 3}" width="${bw + 6}" height="30" rx="5" fill="#0a0407" stroke="${C.gold}" stroke-width="1.6"/>` +
      `<g clip-path="url(#${clipb})"><rect x="${bx}" y="${by}" width="${bw}" height="24" fill="#220a10"/>` +
      `<rect x="${bx}" y="${by}" width="${fillW}" height="24" fill="url(#hpg)">${once('width', 0, fillW, 0.1, 1.6)}</rect>` +
      `<rect y="${by}" width="90" height="24" fill="url(#shine)" opacity=".7"><animate attributeName="x" dur="3.8s" repeatCount="indefinite" values="${bx - 90};${bx + bw}"/></rect></g>` +
      `<g stroke="#000" stroke-opacity=".55">${Array.from({ length: 19 }, (_, i) => `<line x1="${bx + ((i + 1) * bw) / 20}" y1="${by}" x2="${bx + ((i + 1) * bw) / 20}" y2="${by + 24}"/>`).join('')}</g>`
  );
  s.add(`<text x="${bx}" y="164" ${SERIF} font-size="13.5" letter-spacing="1.5" fill="${C.dim}">${Math.round(hero.progress * 100)}% of the way to level ${hero.level + 1}</text>`);
  s.add(`<text x="${bx + bw}" y="164" text-anchor="end" ${SERIF} font-size="13.5" letter-spacing="1.5" fill="${C.dim}">${hero.score.toLocaleString('en-US')} total echoes</text>`);
  s.add(`<text x="${bx}" y="194" ${SERIF} font-size="11.5" font-style="italic" fill="#6c6478">Level and echoes follow a made-up formula applied to your real GitHub numbers.</text>`);

  const cols = [30, 350, 670], tw = 300;
  const row1 = [
    { title: 'Blood Echoes', label: 'commits, last 12 months', value: d.commits, icon: 'drop' },
    { title: 'Hunts Completed', label: 'pull requests', value: d.prs, icon: 'blades' },
    { title: 'Insight', label: 'stars on your repos', value: d.stars, icon: 'eye' },
  ];
  const row2 = [
    { title: 'Workshops', label: 'public repositories', value: d.repoCount, icon: 'gear' },
    { title: 'Fellow Hunters', label: 'followers', value: d.followers, icon: 'lantern' },
    { title: 'Omens Raised', label: 'issues opened', value: d.issues, icon: 'moon' },
  ];
  row1.forEach((t, i) => tile(s, { ...t, x: cols[i], y: 228, w: tw, h: 126, idx: i }));
  row2.forEach((t, i) => tile(s, { ...t, x: cols[i], y: 372, w: tw, h: 126, idx: i + 3 }));
  const row3 = [
    { title: 'Unbroken Hunt', label: 'current streak, days', value: d.streak.current, icon: 'flame' },
    { title: 'Longest Vigil', label: 'longest streak, days', value: d.streak.longest, icon: 'moon' },
    { title: 'Nights Hunted', label: 'active days, last 12 months', value: d.streak.active, icon: 'star' },
  ];
  row3.forEach((t, i) => tile(s, { ...t, x: cols[i], y: 516, w: tw, h: 126, idx: i + 6 }));

  if (!d.hasCalendar) {
    s.add(`<text x="500" y="${H - 4}" text-anchor="middle" ${SERIF} font-size="11" fill="#8b6a6a">Limited data (no token). Run through the GitHub Action to unlock commits, PRs and streaks.</text>`);
  }
  s.ash(0, 0, W, H, { count: 22, seed: 5, dir: 'down' });
  s.vignette(0.38);
  return s.toString("Hunter's Record", `GitHub stats for ${d.login}, shown as an animated gothic status screen.`);
}

// ───────────────────────── hunter's journal ─────────────────────────
const JOURNAL = [
  { icon: 'gear', tag: 'CALLING', text: 'Software engineer, learning LLMs and AI tools' },
  { icon: 'blades', tag: 'ALLIANCE', text: 'Looking to collaborate with fellow hunters' },
  { icon: 'eye', tag: 'CURIOSITY', text: 'Drawn to anything tech, and to learning new things' },
  { icon: 'star', tag: 'LORE', text: 'Boeing once used potatoes to test in-flight Wi-Fi' },
  { icon: 'lantern', tag: 'SUMMONS', text: 'hasibfire24@gmail.com' },
];

function journal() {
  const rowH = 62, top = 66;
  const H = top + JOURNAL.length * rowH + 22;
  const s = new Scene(W, H);
  s.background([[0, '#06040a'], [1, '#14070e']]);
  s.def(`<linearGradient id="jrow" x1="0" x2="1"><stop offset="0" stop-color="#1c0a11"/><stop offset="1" stop-color="#0d0508"/></linearGradient>`);
  s.stars(20, 31, H);
  sectionTitle(s, "HUNTER'S JOURNAL");
  atmosphere(s, { ash: 18, embers: 8, fog: 0.15, seed: 50 });
  s.add(`<rect x="30" y="${top - 12}" width="940" height="${JOURNAL.length * rowH + 4}" rx="6" fill="none" stroke="${C.bloodDeep}" stroke-width="1.3"/>`);

  JOURNAL.forEach((e, i) => {
    const y = top + i * rowH;
    const d = 0.15 + i * 0.28; // staggered one-time reveal
    const last = i === JOURNAL.length - 1;
    // each row fades in and slides in once, then stays put
    s.add(
      `<g>` +
        `<animate attributeName="opacity" dur="${(d + 0.7).toFixed(2)}s" fill="freeze" calcMode="linear" keyTimes="0;${(d / (d + 0.7)).toFixed(4)};1" values="0;0;1"/>` +
        `<animateTransform attributeName="transform" type="translate" dur="${(d + 0.7).toFixed(2)}s" fill="freeze" calcMode="linear" keyTimes="0;${(d / (d + 0.7)).toFixed(4)};1" values="-26 0;-26 0;0 0"/>` +
        `<rect x="42" y="${y}" width="916" height="50" rx="5" fill="url(#jrow)" stroke="${C.bloodDeep}" stroke-width="1"/>` +
        `<rect x="42" y="${y}" width="4" height="50" rx="2" fill="${C.bloodHi}" class="pl" style="animation-delay:-${(i * 0.6).toFixed(1)}s"/>` +
        `<g transform="translate(66,${y + 11}) scale(1.05)">${ICON[e.icon]()}</g>` +
        `<text x="116" y="${y + 21}" ${SERIF} font-size="11.5" font-weight="700" letter-spacing="3.4" fill="${C.gold}">${e.tag}</text>` +
        `<text x="116" y="${y + 41}" ${SERIF} font-size="18" font-style="italic" fill="${last ? C.goldHi : '#e6d8c0'}">${esc(e.text)}</text>` +
        `<path d="M944,${y + 25}l5,-5l5,5l-5,5z" fill="${C.gold}" opacity=".6"/>` +
        `</g>`
    );
  });
  s.vignette();
  return s.toString("Hunter's Journal", 'A short animated journal: role, interests, a fun fact and contact email.');
}

// ───────────────────────── arsenal (languages) ─────────────────────────
function arsenal(d) {
  const langs = d.langs.slice(0, CFG.MAX_LANGS);
  const rows = Math.max(langs.length, 1);
  const H = 120 + rows * 50 + 18;
  const s = new Scene(W, H);
  s.background([[0, '#06040a'], [1, '#14070e']]);
  s.def(`<filter id="bar-glow" x="-10%" y="-120%" width="120%" height="340%"><feGaussianBlur stdDeviation="4"/></filter>`);
  s.stars(18, 9, H);
  sectionTitle(s, 'ARSENAL');
  atmosphere(s, { ash: 22, embers: 12, fog: 0.15, seed: 20 });

  if (!langs.length) {
    s.add(`<text x="500" y="${H / 2}" text-anchor="middle" ${SERIF} font-size="16" fill="${C.dim}">No language data yet.</text>`);
    return s.toString('Arsenal', 'Languages');
  }
  const sx = 40, sw = 920, sy = 62;
  s.add(`<rect x="${sx - 2}" y="${sy - 2}" width="${sw + 4}" height="18" rx="4" fill="#0a0407" stroke="${C.gold}" stroke-opacity=".7"/>`);
  const clips = s.id('sc');
  s.def(`<clipPath id="${clips}"><rect x="${sx}" y="${sy}" width="${sw}" height="14" rx="3"/></clipPath>`);
  let acc = 0, segs = '';
  const used = langs.reduce((a, l) => a + l.pct, 0);
  const all = [...langs, ...(used < 99.5 ? [{ name: 'Other', pct: 100 - used }] : [])];
  all.forEach((l, i) => {
    const wSeg = (l.pct / 100) * sw;
    segs += `<rect x="${(sx + acc).toFixed(1)}" y="${sy}" width="${wSeg.toFixed(1)}" height="14" fill="${l.name === 'Other' ? '#3a3342' : LANG_COLORS[i % LANG_COLORS.length]}">${once('opacity', 0, 1, i * 0.08, 0.9)}</rect>`;
    acc += wSeg;
  });
  s.add(`<g clip-path="url(#${clips})">${segs}<rect y="${sy}" width="70" height="14" fill="url(#sweep)" opacity=".5"><animate attributeName="x" dur="5s" repeatCount="indefinite" values="${sx - 70};${sx + sw}"/></rect></g>`);
  s.def(`<linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);

  langs.forEach((l, i) => {
    const y = 108 + i * 50;
    const col = LANG_COLORS[i % LANG_COLORS.length];
    const bx = 215, bw = 640, bh = 14;
    const fw = Math.max(5, Math.round((l.pct / 100) * bw));
    const beg = (0.1 + i * 0.1).toFixed(2);
    const anim = (attr, to, from = 0) => once(attr, from, to, Number(beg), 1.5);
    s.add(
      `<path d="M40,${y + 9}l6,-6l6,6l-6,6z" fill="${col}" class="pl" style="animation-delay:-${i * 0.5}s"/>` +
        `<text x="64" y="${y + 14}" ${SERIF} font-size="18" font-weight="700" letter-spacing="1.2" fill="${C.bone}">${esc(l.name)}</text>` +
        `<rect x="${bx}" y="${y}" width="${bw}" height="${bh}" rx="7" fill="#12080d" stroke="#3a0f18" stroke-width="1.2"/>` +
        `<rect x="${bx}" y="${y}" width="${fw}" height="${bh}" rx="7" fill="${col}" opacity=".55" filter="url(#bar-glow)" class="pl" style="animation-duration:3s">${anim('width', fw)}</rect>` +
        `<rect x="${bx}" y="${y}" width="${fw}" height="${bh}" rx="7" fill="${col}">${anim('width', fw)}</rect>` +
        `<rect x="${bx}" y="${y + 2}" width="${fw}" height="3.5" rx="2" fill="#fff" opacity=".3">${anim('width', fw)}</rect>` +
        `<circle class="fl" cx="${bx + fw}" cy="${y + bh / 2}" r="5.5" fill="#fff4d6">${anim('cx', bx + fw, bx)}</circle>`
    );
    s.countUp(965, y + 15, l.pct, { decimals: 1, suffix: '%', anchor: 'end', start: Number(beg) + 0.1, attrs: `${SERIF} font-size="17" font-weight="700" fill="${C.goldHi}"` });
  });
  s.vignette();
  return s.toString('Arsenal', `Top languages for ${d.login}, drawn as glowing weapon bars.`);
}

// ───────────────────────── nights hunted (contribution calendar) ─────────────────────────
function nights(d) {
  const H = 286;
  const s = new Scene(W, H);
  s.background([[0, '#06040a'], [1, '#14070e']]);
  s.stars(22, 12, H);
  sectionTitle(s, 'NIGHTS HUNTED');
  atmosphere(s, { ash: 18, embers: 6, fog: 0.14, seed: 30 });

  if (!d.days.length) {
    s.add(`<text x="500" y="${H / 2}" text-anchor="middle" ${SERIF} font-size="16" fill="${C.dim}">Contribution calendar needs a token. It fills in when the GitHub Action runs.</text>`);
    return s.toString('Nights Hunted', 'Contribution calendar');
  }
  const x0 = 78, y0 = 96, p = 16.5;
  const first = new Date(d.days[0].date + 'T00:00:00Z');
  const offset = first.getUTCDay();
  const nz = d.days.map((x) => x.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (f) => nz[Math.min(nz.length - 1, Math.floor(nz.length * f))] || 1;
  const th = [q(0.25), q(0.5), q(0.75)];
  const level = (c) => (c === 0 ? 0 : c <= th[0] ? 1 : c <= th[1] ? 2 : c <= th[2] ? 3 : 4);
  const COL = ['#2a1519', '#7a1d12', '#c2261f', C.ember, '#ffd27a'];
  const RAD = [1.7, 3, 4.3, 5.5, 6.7];
  s.style('@keyframes fk{0%,100%{opacity:.5;transform:scale(.8)}50%{opacity:1;transform:scale(1.14)}}.fk{animation:fk 3.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}');
  s.style('@keyframes spk{0%{transform:translate(0,0);opacity:0}14%{opacity:1}100%{transform:translate(7px,-50px);opacity:0}}');
  const r = rng(77);
  let cells = '', glows = '', sparks = '', months = '';
  let lastMonth = -1, lastX = -99;
  const hot = [];
  d.days.forEach((day, i) => {
    const col = Math.floor((i + offset) / 7), row = (i + offset) % 7;
    const cx = x0 + col * p, cy = y0 + row * p;
    const lv = level(day.count);
    if (lv === 0) {
      cells += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${RAD[0]}" fill="${COL[0]}"/>`;
    } else {
      const rr = RAD[lv];
      const delay = -((col * 0.13 + r() * 0.5) % 3.6);
      cells += `<path class="fk" d="M${cx.toFixed(1)},${(cy - rr).toFixed(1)}L${(cx + rr).toFixed(1)},${cy.toFixed(1)}L${cx.toFixed(1)},${(cy + rr).toFixed(1)}L${(cx - rr).toFixed(1)},${cy.toFixed(1)}Z" fill="${COL[lv]}" style="animation-delay:${delay.toFixed(2)}s"/>`;
      if (lv >= 3) glows += `<circle class="gw" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr + 4}" fill="${COL[lv]}" opacity=".12" style="animation-delay:${delay.toFixed(2)}s"/>`;
      if (lv === 4) hot.push([cx, cy]);
    }
    const dt = new Date(day.date + 'T00:00:00Z');
    if (row === 0 && dt.getUTCMonth() !== lastMonth && cx - lastX > 40) {
      months += `<text x="${cx.toFixed(1)}" y="${y0 - 16}" ${SERIF} font-size="11.5" letter-spacing="1.5" fill="${C.dim}">${dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()}</text>`;
      lastMonth = dt.getUTCMonth();
      lastX = cx;
    }
  });
  hot.slice(-16).forEach(([cx, cy], i) => {
    const dur = 2.6 + r() * 2.4;
    sparks += `<circle cx="${cx.toFixed(1)}" cy="${(cy - 4).toFixed(1)}" r="1.5" fill="#ffd27a" style="animation:spk ${dur.toFixed(2)}s ease-out infinite;animation-delay:-${(r() * dur).toFixed(2)}s"/>`;
  });
  s.add(`<g fill="${C.dim}" ${SERIF} font-size="10.5" letter-spacing="1">${['MON', 'WED', 'FRI'].map((t, i) => `<text x="40" y="${(y0 + (i * 2 + 1) * p + 3.5).toFixed(1)}">${t}</text>`).join('')}</g>`);
  s.add(months + glows + cells + sparks);
  // a slow wave of light sweeping over the grid
  s.def(`<linearGradient id="wave" x1="0" x2="1"><stop offset="0" stop-color="#ffb347" stop-opacity="0"/><stop offset=".5" stop-color="#ffb347" stop-opacity=".2"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient>`);
  s.add(`<rect y="${y0 - 10}" width="130" height="${7 * p + 12}" fill="url(#wave)"><animate attributeName="x" dur="8s" repeatCount="indefinite" values="${x0 - 130};${x0 + 53 * p}"/></rect>`);

  const ly = y0 + 7 * p + 26;
  s.add(`<text x="${x0}" y="${ly + 4}" ${SERIF} font-size="12.5" letter-spacing="1.2" fill="${C.dim}">${d.contributions.toLocaleString('en-US')} echoes gathered in the last year</text>`);
  let lg = `<text x="${x0 + 53 * p - 150}" y="${ly + 4}" text-anchor="end" ${SERIF} font-size="11" letter-spacing="1.5" fill="${C.dim}">DIM</text>`;
  [1, 2, 3, 4].forEach((lv, i) => {
    const cx = x0 + 53 * p - 135 + i * 24, rr = RAD[lv];
    lg += `<path d="M${cx},${ly - rr}L${cx + rr},${ly}L${cx},${ly + rr}L${cx - rr},${ly}Z" fill="${COL[lv]}"/>`;
  });
  lg += `<text x="${x0 + 53 * p - 36}" y="${ly + 4}" ${SERIF} font-size="11" letter-spacing="1.5" fill="${C.dim}">BLAZING</text>`;
  s.add(lg);
  s.vignette();
  return s.toString('Nights Hunted', `Contribution calendar for ${d.login}, drawn as flickering embers.`);
}

// ───────────────────────── footer ─────────────────────────
function footer() {
  const H = 250;
  const s = new Scene(W, H);
  s.background([[0, '#040307'], [0.6, '#14070f'], [1, '#2a0a12']]);
  s.stars(55, 17, 150);
  s.moon(500, 100, 66);
  s.clouds(30, 90, { count: 3, seed: 5, opacity: 0.6 });
  s.lightning(250, 0, 170, { seed: 5, dur: 13, delay: 6 });
  s.lightning(760, 0, 160, { seed: 13, dur: 19, delay: 12, flash: 0.15 });
  const near = (x) => (x > 330 && x < 680 ? { h: 26, needle: 0 } : { h: 70, needle: 46 });
  s.skyline({ base: H, seed: 44, color: '#1a0a17', hMin: 30, hMax: 80, needleMax: 46, windows: 0, maxAt: near, opacity: 0.95 });
  s.fog(0, 170, W, 80, { layers: 4, seed: 9, opacity: 0.2 });
  const lights = s.skyline({ base: H, seed: 52, color: C.night, hMin: 20, hMax: 58, needleMax: 36, windows: 0.5, maxAt: near });
  s.cathedral(150, H, 170, 118);
  s.cathedral(860, H, 150, 104);
  s.windowsLit(lights, 33);
  for (const lx of [60, 300, 440, 560, 700, 940]) s.lamp(lx, H, 30);
  s.crows(2, { yMin: 20, yMax: 100, seed: 29 });
  s.bats(5, { yMin: 25, yMax: 150, seed: 18 });
  s.fog(0, 190, W, 60, { layers: 3, seed: 6, opacity: 0.17 });
  s.ash(0, 0, W, H, { count: 24, seed: 24, dir: 'down' });
  s.ash(0, 0, W, H, { count: 14, seed: 25, dir: 'up', embers: true });

  s.def(`<filter id="fglow" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>`);
  s.add(
    `<g class="bl" style="animation-duration:2.4s"><text x="500" y="132" text-anchor="middle" ${SERIF} font-size="58" font-weight="700" letter-spacing="14" fill="${C.bloodHi}" filter="url(#fglow)">GOOD HUNT.</text>` +
      `<text x="500" y="132" text-anchor="middle" ${SERIF} font-size="58" font-weight="700" letter-spacing="14" fill="#f4e9d6" stroke="#3a0a10" stroke-width="1.2" paint-order="stroke">GOOD HUNT.</text></g>` +
      `<text x="500" y="166" text-anchor="middle" ${SERIF} font-size="16" font-style="italic" fill="#d6c3a8" class="pl">${esc(CFG.FOOTER_LINE)}</text>`
  );
  s.vignette();
  return s.toString('Good hunt', 'Animated gothic night skyline with a blood moon and a blinking sign-off.');
}

// ───────────────────────── run ─────────────────────────
const data = await loadData({ excludeLangs: CFG.EXCLUDE_LANGS });
const hero = hunter(data);
console.log(`Data source: ${data.source} · ${data.login} · ${data.repoCount} repos · ${data.commits} commits · ${data.langs.length} languages · level ${hero.level}`);
if (process.env.GITHUB_ACTIONS && data.source === 'MOCK') throw new Error('Refusing to publish mock data.');

mkdirSync(OUT, { recursive: true });
const files = {
  'header.svg': header(),
  'divider.svg': divider(),
  'journal.svg': journal(),
  'stats.svg': stats(data, hero),
  'arsenal.svg': arsenal(data),
  'nights.svg': nights(data),
  'footer.svg': footer(),
};
for (const [name, svg] of Object.entries(files)) {
  writeFileSync(join(OUT, name), svg);
  console.log(`  wrote ${join(OUT, name)} (${(svg.length / 1024).toFixed(1)} KB)`);
}
