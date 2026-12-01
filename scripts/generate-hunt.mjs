#!/usr/bin/env node
/**
 * "The Hunt" — gothic blood-moon variant of the profile generator.
 * Same GitHub data as generate.mjs, different look: blood moon, lightning, fog, bats, embers.
 * All artwork is original (no game characters, logos or assets).
 *
 *   node scripts/generate-hunt.mjs          # live data  -> assets/hunt/
 *   node scripts/generate-hunt.mjs --mock   # offline preview
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { loadData, streaks, pilot, fmt, esc, rng } from './generate.mjs';

/* ───────────────────────── CONFIG (edit me) ───────────────────────── */
const OUT = 'assets/hunt';
const DISPLAY_NAME = null; // e.g. 'HASIB' — null uses your GitHub name/login
const TAGLINES = [
  'JUNIOR SOFTWARE ENGINEER',
  'HUNTING BUGS BY MOONLIGHT',
  'STUDYING THE ARCANE  //  LLMs & AI',
];
const RANKS = ['WANDERER', 'APPRENTICE', 'HUNTER', 'VETERAN', 'ELDER HUNTER', 'LEGEND'];
const TOP_LANGS = 6;
const LOOP = 30; // seconds — counters and bars replay every LOOP seconds so they're seen whenever you scroll to them

/* ───────────────────────── PALETTE ───────────────────────── */
const C = {
  void: '#07080D',
  fog: '#1A1D2B',
  panel: '#0F1119',
  panel2: '#171A27',
  line: '#3A2A30',
  bone: '#D9CBB0',
  ash: '#8A8F9C',
  blood: '#C1121F',
  bright: '#E23B2E',
  crimson: '#8B0A1A',
  ember: '#F4752A',
  gold: '#C9A24B',
  violet: '#7A57B5',
  steel: '#7C93C3',
};
const CYCLE = [C.bright, C.gold, C.bone, C.violet, C.steel, C.ember];
const HEAT = [null, '#5A1420', '#9B1423', '#E23B2E', '#FFB84D'];
const SERIF = "Georgia,'Palatino Linotype','Times New Roman',serif";

/* ───────────────────────── SHARED SVG BITS ───────────────────────── */
const CSS = `
text{font-family:${SERIF};fill:${C.bone}}
.lbl{font-size:10px;letter-spacing:3px;fill:${C.ash}}
.fade{animation:fade .8s ease-out both}
@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.blink{animation:blink 1.4s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
.tw{animation:tw 3s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.12}50%{opacity:1}}
.flick{animation:flick 2.6s ease-in-out infinite}
@keyframes flick{0%,100%{opacity:.45}18%{opacity:1}38%{opacity:.6}58%{opacity:1}80%{opacity:.5}}
.drift{animation:drift 30s ease-in-out infinite}
@keyframes drift{0%,100%{transform:translateX(-100px)}50%{transform:translateX(100px)}}
.rise{animation:rise 9s linear infinite;opacity:0}
@keyframes rise{0%{transform:translate(0,0);opacity:0}10%{opacity:1}50%{transform:translate(16px,-110px)}85%{opacity:.8}100%{transform:translate(-10px,-230px);opacity:0}}
.fall{animation:fall 14s linear infinite;opacity:0}
@keyframes fall{0%{transform:translate(0,-8px);opacity:0}8%{opacity:.85}50%{transform:translate(14px,180px)}92%{opacity:.7}100%{transform:translate(-8px,370px);opacity:0}}
.flash{animation:flash 13s linear infinite;opacity:0}
@keyframes flash{0%,28%{opacity:0}29%{opacity:.55}30%{opacity:.08}31.4%{opacity:.45}34%{opacity:0}100%{opacity:0}}
.bolt{animation:bolt 13s linear infinite;opacity:0}
@keyframes bolt{0%,28%{opacity:0}29%{opacity:1}30%{opacity:.15}31.4%{opacity:1}33%{opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){
  .rise,.fall,.flash,.bolt,.drift{display:none}
  .tw,.flick,.blink,.fade{animation:none}
}
`;

const svg = (W, Hh, title, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${CSS}</style>
<defs>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter>
<filter id="mist" x="-40%" y="-250%" width="180%" height="600%"><feGaussianBlur stdDeviation="11"/></filter>
<filter id="bglow" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="${C.blood}" flood-opacity=".8"><animate attributeName="stdDeviation" values="4;10;4" dur="4.5s" repeatCount="indefinite"/></feDropShadow></filter>
<clipPath id="round"><rect width="${W}" height="${Hh}" rx="10"/></clipPath>
${defs}
</defs>
${body}
</svg>`;

const t = (s) => (s / LOOP).toFixed(4);

/** Width animation that replays every LOOP seconds. The rect's own width attr is the final width (static fallback). */
const growWidth = (w, delay, dur) =>
  `<animate attributeName="width" dur="${LOOP}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;${t(delay)};${t(delay + dur)};1" values="0;0;${w};${w}" keySplines="0 0 1 1;.2 .8 .2 1;0 0 1 1"/>`;

/** Counting-up number: a stack of discrete frames switched with SMIL (SVG can't run JS). Replays every LOOP seconds. */
function countUp(x, y, val, attrs, delay = 0.5, dur = 1.5) {
  const base = `x="${x}" y="${y}" ${attrs}`;
  const anim = (values, keyTimes) =>
    `<animate attributeName="visibility" calcMode="discrete" dur="${LOOP}s" repeatCount="indefinite" values="${values}" keyTimes="${keyTimes}"/>`;
  if (!(val > 0)) return `<text ${base}>${fmt(val)}</text>`;
  const n = Math.min(14, Math.max(4, Math.ceil(Math.log2(val + 1) * 1.6)));
  const slice = dur / (n + 1);
  let out = `<text ${base}>${fmt(val)}${anim('hidden;visible', `0;${t(delay + slice * n)}`)}</text>`;
  out += `<text ${base} visibility="hidden">0${anim('visible;hidden', `0;${t(delay)}`)}</text>`;
  for (let i = 0; i < n; i++) {
    const v = Math.round(val * (1 - Math.pow(1 - (i + 1) / (n + 1), 3)));
    out += `<text ${base} visibility="hidden">${fmt(v)}${anim('hidden;visible;hidden', `0;${t(delay + slice * i)};${t(delay + slice * (i + 1))}`)}</text>`;
  }
  return out;
}

/** Ornate frame: dark panel, thin gold inner border, diamond corners, drifting blood-red and steel mist along the bottom. */
function frame(W, Hh) {
  const pts = [[9, 9], [W - 9, 9], [9, Hh - 9], [W - 9, Hh - 9]];
  return `<rect x=".5" y=".5" width="${W - 1}" height="${Hh - 1}" rx="8" fill="${C.panel}" stroke="${C.line}"/>
<g clip-path="url(#round)"><g filter="url(#mist)">
  <ellipse class="drift" cx="${W * 0.35}" cy="${Hh - 4}" rx="${W * 0.34}" ry="26" fill="${C.crimson}" opacity=".55"/>
  <ellipse class="drift" cx="${W * 0.7}" cy="${Hh - 10}" rx="${W * 0.3}" ry="22" fill="#4B5273" opacity=".4" style="animation-direction:reverse;animation-duration:38s"/>
</g></g>
<rect x="9" y="9" width="${W - 18}" height="${Hh - 18}" rx="4" fill="none" stroke="${C.gold}" stroke-opacity=".3"/>
${pts.map(([x, y]) => `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${C.gold}" transform="rotate(45 ${x} ${y})"/>`).join('')}`;
}

function stars(n, W, Hh, seed) {
  const r = rng(seed);
  let o = '';
  for (let i = 0; i < n; i++) {
    const col = r() > 0.85 ? '#F2D6C8' : '#C9CFE0';
    o += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * Hh * 0.8).toFixed(1)}" r="${(0.5 + r() * 1.2).toFixed(2)}" fill="${col}" class="tw" style="animation-duration:${(2 + r() * 4).toFixed(1)}s;animation-delay:-${(r() * 5).toFixed(1)}s"/>`;
  }
  return o;
}

/** Glowing embers drifting upward (core + soft halo). */
function embers(n, W, Hh, seed, from = 0.5) {
  const r = rng(seed);
  let o = '';
  for (let i = 0; i < n; i++) {
    const col = r() > 0.5 ? C.ember : C.gold;
    const x = (r() * W).toFixed(1), y = (Hh * (from + r() * (1 - from))).toFixed(1);
    const rad = 0.9 + r() * 1.6;
    o += `<g class="rise" style="animation-duration:${(7 + r() * 8).toFixed(1)}s;animation-delay:-${(r() * 14).toFixed(1)}s"><circle cx="${x}" cy="${y}" r="${(rad * 3).toFixed(2)}" fill="${col}" opacity=".18"/><circle cx="${x}" cy="${y}" r="${rad.toFixed(2)}" fill="${col}"/></g>`;
  }
  return o;
}

/** Ash and sparks drifting down over a card. */
function ash(n, W, seed) {
  const r = rng(seed);
  let o = '<g clip-path="url(#round)">';
  for (let i = 0; i < n; i++) {
    const roll = r();
    const col = roll > 0.7 ? C.ember : roll > 0.35 ? C.bone : C.ash;
    o += `<g class="fall" style="animation-duration:${(10 + r() * 9).toFixed(1)}s;animation-delay:-${(r() * 18).toFixed(1)}s"><circle cx="${(r() * W).toFixed(1)}" cy="0" r="${(0.7 + r() * 1.3).toFixed(2)}" fill="${col}"/></g>`;
  }
  return o + '</g>';
}

/** Original gothic skyline: pointed roofs plus the odd tall spire. Returns the path and the buildings (for windows). */
function spires(W, base, seed, minH, maxH, fill, opacity = 1) {
  const r = rng(seed);
  const blds = [];
  let x = -10;
  let d = `M-10 ${base + 2}`;
  while (x < W + 10) {
    const tall = r() > 0.8;
    const w = tall ? 10 + r() * 6 : 22 + r() * 38;
    const h = tall ? maxH + 18 + r() * 28 : minH + r() * (maxH - minH);
    const roof = tall ? 34 + r() * 20 : 10 + r() * 22;
    d += ` L${x.toFixed(1)} ${(base - h).toFixed(1)} L${(x + w / 2).toFixed(1)} ${(base - h - roof).toFixed(1)} L${(x + w).toFixed(1)} ${(base - h).toFixed(1)}`;
    blds.push({ x, w, h });
    x += w;
  }
  d += ` L${W + 10} ${base + 2} Z`;
  return { svg: `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`, blds };
}

/** Flickering lit windows placed inside the buildings. */
function windows(blds, base, seed, op) {
  const r = rng(seed);
  let o = '';
  for (const b of blds) {
    if (b.h < 24 || b.w < 18) continue;
    const n = 1 + Math.floor(r() * 2.2);
    for (let i = 0; i < n; i++) {
      const x = (b.x + 4 + r() * (b.w - 12)).toFixed(1);
      const y = (base - b.h + 8 + r() * Math.max(2, b.h - 20)).toFixed(1);
      o += `<rect x="${x}" y="${y}" width="3" height="4.5" fill="#F2C86B" opacity="${op}" class="flick" style="animation-duration:${(1.8 + r() * 3).toFixed(1)}s;animation-delay:-${(r() * 4).toFixed(1)}s"/>`;
    }
  }
  return o;
}

/** Rolling mist banks drifting between the skyline layers. */
function mist(W, y, seed, strength = 1) {
  const r = rng(seed);
  const cols = ['#4B5273', '#8B1A2C', '#3F486B'];
  const ops = [0.42, 0.34, 0.38];
  return `<g filter="url(#mist)">${cols
    .map(
      (c, i) =>
        `<ellipse class="drift" cx="${(120 + i * 320 + r() * 80).toFixed(0)}" cy="${(y - i * 10 + r() * 10).toFixed(0)}" rx="${(230 + r() * 90).toFixed(0)}" ry="${(18 + r() * 9).toFixed(0)}" fill="${c}" opacity="${(ops[i] * strength).toFixed(2)}" style="animation-duration:${22 + i * 9}s;animation-direction:${i % 2 ? 'reverse' : 'normal'};animation-delay:-${i * 7}s"/>`,
    )
    .join('')}</g>`;
}

/** Bats with real flapping wings (path morphing) following curved flight paths. */
const BAT_UP = 'M0 2 C-5 -6 -15 -9 -23 -5 C-18 -4 -15 -1 -12 3 C-8 1 -4 2 0 5 C4 2 8 1 12 3 C15 -1 18 -4 23 -5 C15 -9 5 -6 0 2Z';
const BAT_DOWN = 'M0 2 C-5 5 -14 9 -22 14 C-17 11 -14 9 -11 8 C-8 7 -4 6 0 5 C4 6 8 7 11 8 C14 9 17 11 22 14 C14 9 5 5 0 2Z';
function bat(path, dur, begin, scale, flap = 0.5) {
  return `<g><animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" path="${path}"/>
<g transform="scale(${scale})"><path d="${BAT_UP}" fill="#0B0912" stroke="#6A5890" stroke-width="1" stroke-linejoin="round"><animate attributeName="d" dur="${flap}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .6 1;.4 0 .6 1" values="${BAT_UP};${BAT_DOWN};${BAT_UP}"/></path></g></g>`;
}

/** Jagged lightning bolt (drawn behind the skyline) + a sky-flash overlay, both driven by the .flash/.bolt keyframes. */
function lightning(W, Hh, x0, bottom, seed, dur) {
  const r = rng(seed);
  const pts = [[x0, 0]];
  let x = x0, y = 0;
  while (y < bottom) {
    y += 18 + r() * 20;
    x += (r() - 0.5) * 46;
    pts.push([x, Math.min(y, bottom)]);
  }
  const mid = pts[Math.floor(pts.length / 2)];
  const branch = [mid, [mid[0] + 26 + r() * 18, mid[1] + 22], [mid[0] + 44 + r() * 20, mid[1] + 50]];
  const poly = (a) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return {
    flash: `<rect class="flash" width="${W}" height="${Hh}" fill="#AEB9FF" style="animation-duration:${dur}s"/>`,
    bolt: `<g class="bolt" style="animation-duration:${dur}s" filter="url(#glow)">
  <polyline points="${poly(pts)}" fill="none" stroke="#E9EEFF" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
  <polyline points="${poly(branch)}" fill="none" stroke="#E9EEFF" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
</g>`,
  };
}

/** Blood moon: pulsing halo plus two cloud wisps crossing it. Returns { defs, body }. */
function moon(cx, cy, r, id) {
  return {
    defs: `<radialGradient id="${id}" cx=".38" cy=".35" r=".8"><stop offset="0" stop-color="#F6D3BF"/><stop offset=".55" stop-color="${C.blood}"/><stop offset="1" stop-color="#4A0812"/></radialGradient>
<clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`,
    body: `<circle cx="${cx}" cy="${cy}" r="${r * 2.1}" fill="${C.blood}" opacity=".2" filter="url(#blur)"><animate attributeName="opacity" values=".1;.42;.1" dur="6s" repeatCount="indefinite"/></circle>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>
<g clip-path="url(#${id}c)">
  <circle cx="${cx - r * 0.3}" cy="${cy - r * 0.2}" r="${r * 0.18}" fill="#3A0610" opacity=".25"/>
  <circle cx="${cx + r * 0.35}" cy="${cy + r * 0.25}" r="${r * 0.24}" fill="#3A0610" opacity=".22"/>
  <circle cx="${cx + r * 0.1}" cy="${cy - r * 0.5}" r="${r * 0.1}" fill="#3A0610" opacity=".25"/>
  <g transform="rotate(-14 ${cx} ${cy})">
    <ellipse cx="${cx}" cy="${cy + r * 0.3}" rx="${r * 1.2}" ry="${r * 0.08}" fill="${C.fog}" opacity=".4"><animateTransform attributeName="transform" type="translate" values="-${r * 2.2} 0;${r * 2.2} 0" dur="16s" repeatCount="indefinite"/></ellipse>
    <ellipse cx="${cx}" cy="${cy - r * 0.35}" rx="${r * 0.9}" ry="${r * 0.06}" fill="${C.fog}" opacity=".35"><animateTransform attributeName="transform" type="translate" values="${r * 2.2} 0;-${r * 2.2} 0" dur="23s" repeatCount="indefinite"/></ellipse>
  </g>
</g>`,
  };
}

/* ───────────────────────── HEADER ───────────────────────── */
function header(d) {
  const W = 900, Hh = 300;
  const name = (DISPLAY_NAME || d.name || d.login).toUpperCase();
  const size = Math.max(30, Math.min(64, Math.floor((520 / name.length - 6) / 0.66)));
  const since = new Date(d.createdAt).getUTCFullYear();
  const m = moon(740, 112, 56, 'mn');
  const bolt = lightning(W, Hh, 585, 215, 31, 13);
  const far = spires(W, 300, 5, 26, 62, '#151827', 0.95);
  const near = spires(W, 304, 17, 14, 42, C.void);
  const tagCols = [C.bright, C.gold, C.bone];
  const tag = TAGLINES.map(
    (tx, i) => `<text class="tag" x="62" y="190" font-size="15" letter-spacing="4" fill="${tagCols[i % 3]}"${i ? ' opacity="0"' : ''} style="animation-delay:${i * 3}s">${esc(tx)}</text>`,
  ).join('');

  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090A12"/><stop offset=".65" stop-color="#150B14"/><stop offset="1" stop-color="#2A0B12"/></linearGradient>
<linearGradient id="nm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6EEDB"/><stop offset="1" stop-color="#BFA98A"/></linearGradient>
${m.defs}`;

  const body = `
<style>
.tag{animation:cyc 9s infinite both}
@keyframes cyc{0%{opacity:0;transform:translateY(8px)}4%,30%{opacity:1;transform:none}34%,100%{opacity:0}}
</style>
<g clip-path="url(#round)">
<rect width="${W}" height="${Hh}" fill="url(#sky)"/>
${stars(80, W, Hh, 11)}
${m.body}
${bolt.flash}
${bolt.bolt}
${far.svg}
${windows(far.blds, 300, 41, 0.55)}
${mist(W, 262, 2)}
${near.svg}
${windows(near.blds, 304, 43, 0.9)}
${embers(46, W, Hh, 3, 0.4)}
${bat('M-40 92 C 200 30, 480 150, 940 74', 17, -5, 1.1)}
${bat('M940 150 C 700 214, 300 100, -40 162', 23, -12, 0.85, 0.42)}
${bat('M-40 205 C 300 120, 600 232, 940 112', 29, -3, 1.3, 0.62)}

<text x="62" y="62" font-size="12" letter-spacing="5" fill="${C.gold}">&gt; ENTERING THE DREAM<tspan class="blink">_</tspan></text>
<g class="fade" style="animation-delay:.2s">
  <text x="60" y="142" font-size="${size}" font-weight="700" letter-spacing="6" fill="url(#nm)" filter="url(#bglow)">${esc(name)}</text>
</g>
${tag}
<text x="62" y="222" font-size="11" letter-spacing="4" fill="${C.ash}">@${esc(d.login)}  ·  HUNTING SINCE ${since}</text>
<text x="62" y="284" font-size="10" letter-spacing="3" fill="${C.ash}">NIGHT OF ${new Date().toISOString().slice(0, 10)}</text>
<text x="838" y="284" text-anchor="end" font-size="10" letter-spacing="3" fill="${C.bright}">THE HUNT CONTINUES  <tspan class="blink">●</tspan></text>
</g>`;
  return svg(W, Hh, `${name} — gothic profile header`, body, defs);
}

/* ───────────────────────── HUNTER'S RECORD (stats) ───────────────────────── */
function statsCard(d) {
  const W = 900, Hh = 340;
  const p = pilot(d);
  const rank = RANKS[Math.min(RANKS.length - 1, Math.floor(p.level / 6))];
  const st = streaks(d.weeks);
  const cx = 162, cy = 128, barW = 236;

  const tile = (x, y, label, sub, val, col, i) => `
<g class="fade" style="animation-delay:${(0.12 * i + 0.2).toFixed(2)}s">
  <rect x="${x}" y="${y}" width="172" height="86" rx="4" fill="${C.panel2}" stroke="${col}" stroke-opacity=".4"/>
  <rect x="${x}" y="${y + 12}" width="3" height="62" fill="${col}"><animate attributeName="opacity" values=".55;1;.55" dur="${(3 + i * 0.4).toFixed(1)}s" repeatCount="indefinite"/></rect>
  <text x="${x + 20}" y="${y + 25}" font-size="11" letter-spacing="2" fill="${col}">${label}</text>
  ${countUp(x + 20, y + 58, val, `font-size="31" font-weight="700" fill="${C.bone}"`, 0.5 + i * 0.12)}
  <text x="${x + 20}" y="${y + 76}" font-size="9" letter-spacing="2" fill="${C.ash}">${sub}</text>
</g>`;

  const tiles = [
    ['BLOOD ECHOES', 'COMMITS · 12MO', d.commits, C.bright],
    ['HUNTS COMPLETED', 'PULL REQUESTS', d.prs, C.bone],
    ['INSIGHT', 'STARS EARNED', d.stars, C.violet],
    ['WORKSHOP', 'REPOSITORIES', d.repoCount, C.gold],
    ['FELLOW HUNTERS', 'FOLLOWERS', d.followers, C.steel],
    ['BEASTS SPOTTED', 'ISSUES OPENED', d.issues, C.ember],
  ];
  const gx = 336, gy = 68;
  const grid = tiles.map((tl, i) => tile(gx + (i % 3) * 184, gy + Math.floor(i / 3) * 98, tl[0], tl[1], tl[2], tl[3], i)).join('');

  const strip = (x, label, val, col) =>
    `<text x="${x}" y="276" class="lbl">${label}</text><text x="${x}" y="305" font-size="22" font-weight="700" fill="${col}">${val}</text>`;

  const defs = `<linearGradient id="hp" x1="0" x2="1"><stop offset="0" stop-color="${C.crimson}"/><stop offset="1" stop-color="${C.bright}"/></linearGradient>`;
  const barFill = ((barW - 2) * p.pct).toFixed(1);

  const body = `
${frame(W, Hh)}
${stars(18, W, Hh, 21)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ HUNTER'S RECORD</text>
<text x="${W - 44}" y="48" text-anchor="end" font-size="10" letter-spacing="3" fill="${C.ash}">NIGHT OF ${new Date().toISOString().slice(0, 10)}</text>

<g class="fade" style="animation-delay:.1s">
  <circle cx="${cx}" cy="${cy}" r="72" fill="none" stroke="${C.gold}" stroke-opacity=".6" stroke-dasharray="2 9">
    <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="40s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="58" fill="${C.panel2}" stroke="${C.blood}" stroke-width="3" filter="url(#glow)">
    <animate attributeName="stroke-opacity" values=".6;1;.6" dur="3.2s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="${C.gold}" stroke-opacity=".35"/>
  <text x="${cx}" y="${cy - 16}" text-anchor="middle" class="lbl">LEVEL</text>
  ${countUp(cx, cy + 26, p.level, `text-anchor="middle" font-size="46" font-weight="700" fill="${C.bone}"`, 0.4, 1.4)}
  <text x="${cx}" y="${cy + 100}" text-anchor="middle" font-size="15" letter-spacing="5" fill="${C.gold}">${rank}</text>
</g>
<text x="44" y="262" class="lbl">EXPERIENCE  ${fmt(p.score)} / ${fmt(p.hi)}</text>
<rect x="44" y="270" width="${barW}" height="12" rx="2" fill="${C.void}" stroke="${C.gold}" stroke-opacity=".6"/>
<rect x="45" y="271" width="${barFill}" height="10" rx="1" fill="url(#hp)">${growWidth(barFill, 0.6, 1.6)}</rect>

${grid}

<line x1="336" y1="254" x2="${W - 44}" y2="254" stroke="${C.gold}" stroke-opacity=".3"/>
${st.span ? strip(336, 'UNBROKEN HUNT', `${st.cur} NIGHTS`, C.ember) + strip(510, 'LONGEST HUNT', `${st.best} NIGHTS`, C.bright) + strip(684, 'NIGHTS HUNTED', `${st.active}/${st.span}`, C.gold) : `<text x="336" y="288" class="lbl">HUNT LOG NEEDS A TOKEN (GRAPHQL)</text>`}
${ash(26, W, 52)}`;
  return svg(W, Hh, `${d.login} hunter's record`, body, defs);
}

/* ───────────────────────── ARSENAL (languages) ───────────────────────── */
function arsenalCard(d) {
  const W = 900;
  const total = d.langs.reduce((s, l) => s + l.size, 0) || 1;
  const top = d.langs.slice(0, TOP_LANGS);
  const rest = total - top.reduce((s, l) => s + l.size, 0);
  const rowY = 124, pitch = 34;
  const Hh = rowY + Math.max(1, top.length) * pitch + 22;
  const trackX = 210, trackW = 540;
  const maxShare = top.length ? top[0].size / total : 1;

  let seg = '', x = 44;
  const segW = W - 88;
  top.forEach((l, i) => {
    const w = (l.size / total) * segW;
    seg += `<rect x="${x.toFixed(1)}" y="68" width="${w.toFixed(1)}" height="16" fill="${CYCLE[i % CYCLE.length]}"/>`;
    x += w;
  });
  if (rest > 0) seg += `<rect x="${x.toFixed(1)}" y="68" width="${((rest / total) * segW).toFixed(1)}" height="16" fill="${C.line}"/>`;

  const rows = top
    .map((l, i) => {
      const y = rowY + i * pitch;
      const col = CYCLE[i % CYCLE.length];
      const share = l.size / total;
      const w = Math.max(2, (share / maxShare) * trackW - 2).toFixed(1);
      return `
<g class="fade" style="animation-delay:${(0.1 * i + 0.3).toFixed(2)}s">
  <rect x="48" y="${y - 10}" width="8" height="8" fill="${col}" transform="rotate(45 52 ${y - 6})"><animate attributeName="opacity" values=".6;1;.6" dur="${(2.6 + i * 0.3).toFixed(1)}s" repeatCount="indefinite"/></rect>
  <text x="68" y="${y}" font-size="14" font-weight="700">${esc(l.name)}</text>
  <rect x="${trackX}" y="${y - 12}" width="${trackW}" height="12" rx="2" fill="${C.void}" stroke="${C.line}"/>
  <rect x="${trackX + 1}" y="${y - 11}" width="${w}" height="10" rx="1" fill="${col}" filter="url(#glow)">${growWidth(w, 0.4 + i * 0.12, 1.4)}</rect>
  <text x="${W - 44}" y="${y}" text-anchor="end" font-size="13" fill="${col}">${(share * 100).toFixed(1)}%</text>
</g>`;
    })
    .join('');

  const defs = `<clipPath id="vial"><rect x="44" y="68" width="${W - 88}" height="16" rx="3"/></clipPath>
<clipPath id="vialReveal"><rect x="44" y="60" width="${W - 88}" height="32">${growWidth(W - 88, 0.2, 1.6)}</rect></clipPath>`;

  const body = `
${frame(W, Hh)}
${stars(14, W, Hh, 33)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ ARSENAL // WEAPONS OF THE TRADE</text>
<g clip-path="url(#vialReveal)"><g clip-path="url(#vial)">${seg}</g></g>
${top.length ? rows : `<text x="44" y="${rowY}" class="lbl">THE ARMORY IS EMPTY — FORGE SOMETHING</text>`}
${ash(22, W, 61)}`;
  return svg(W, Hh, `${d.login} language arsenal`, body, defs);
}

/* ───────────────────────── NIGHTS HUNTED (contribution embers) ───────────────────────── */
function nightsCard(d) {
  const W = 900, Hh = 250;
  const pitch = 15, left = Math.round((W - 53 * pitch) / 2), top = 84;
  const weeks = d.weeks;
  const max = Math.max(1, ...weeks.flat().map((x) => x.c));
  const level = (c) => (c === 0 ? 0 : c / max <= 0.25 ? 1 : c / max <= 0.5 ? 2 : c / max <= 0.75 ? 3 : 4);
  const R = [0, 2.2, 3, 3.8, 4.8];
  const r = rng(99);
  const mn = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  let dots = '', months = '', lastMonth = -1, lastCol = -10;
  weeks.forEach((w, wi) => {
    const m = new Date(w[0].date + 'T00:00:00Z').getUTCMonth();
    // Skip a cramped partial first month so the next month's label isn't crowded out.
    const roomy = wi > 0 || new Date(weeks[Math.min(3, weeks.length - 1)][0].date + 'T00:00:00Z').getUTCMonth() === m;
    if (m !== lastMonth && roomy && wi - lastCol >= 3) {
      months += `<text x="${left + wi * pitch}" y="72" class="lbl">${mn[m]}</text>`;
      lastCol = wi;
    }
    lastMonth = m;
    w.forEach((day) => {
      const cx = left + wi * pitch + 5, cy = top + day.wd * pitch + 5;
      const lv = level(day.c);
      if (lv === 0) {
        dots += `<circle cx="${cx}" cy="${cy}" r="1.4" fill="#2C2433" opacity=".9"/>`;
        return;
      }
      const pulse = lv === 4 ? `<animate attributeName="r" values="${R[lv]};${(R[lv] * 1.35).toFixed(2)};${R[lv]}" dur="${(2 + r() * 2).toFixed(1)}s" repeatCount="indefinite"/>` : '';
      dots += `<circle cx="${cx}" cy="${cy}" r="${R[lv]}" fill="${HEAT[lv]}" ${lv >= 3 ? 'filter="url(#glow)"' : ''} class="flick" style="animation-duration:${(2 + r() * 3.2).toFixed(1)}s;animation-delay:-${(r() * 5).toFixed(1)}s"><title>${esc(day.date)} — ${day.c} contributions</title>${pulse}</circle>`;
    });
  });

  const wd = ['', 'MON', '', 'WED', '', 'FRI', ''].map((tx, i) => (tx ? `<text x="${left - 8}" y="${top + i * pitch + 8}" text-anchor="end" font-size="8" fill="${C.ash}">${tx}</text>` : '')).join('');
  const legend = `<g transform="translate(${W - 44 - 200} ${Hh - 30})">
  <text x="0" y="4" class="lbl">DIM</text>
  ${[1, 2, 3, 4].map((lv, i) => `<circle cx="${42 + i * 24}" cy="0" r="${R[lv]}" fill="${HEAT[lv]}"/>`).join('')}
  <text x="150" y="4" class="lbl">BLAZING</text></g>`;

  const body = `
${frame(W, Hh)}
${embers(26, W, Hh, 8, 0.4)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ NIGHTS HUNTED // ${fmt(d.total)} ECHOES · LAST 12 MONTHS</text>
${weeks.length ? `${months}${wd}${dots}${legend}` : `<text x="44" y="130" class="lbl">THE LANTERNS ARE DARK — RUN WITH A TOKEN TO LIGHT THEM</text>`}
${ash(18, W, 71)}`;
  return svg(W, Hh, `${d.login} contribution embers`, body);
}

/* ───────────────────────── FOOTER ───────────────────────── */
function footer() {
  const W = 900, Hh = 170;
  const m = moon(770, 84, 40, 'fm');
  const bolt = lightning(W, Hh, 300, 120, 77, 17);
  const far = spires(W, Hh, 9, 20, 50, '#151827', 0.95);
  const near = spires(W, Hh + 4, 23, 10, 28, C.void);
  const defs = `<linearGradient id="fsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090A12"/><stop offset="1" stop-color="#2A0B12"/></linearGradient>${m.defs}`;
  const body = `
<g clip-path="url(#round)">
<rect width="${W}" height="${Hh}" fill="url(#fsky)"/>
${stars(50, W, Hh, 77)}
<ellipse cx="450" cy="${Hh + 6}" rx="440" ry="70" fill="#E2552E" opacity=".16" filter="url(#blur)"><animate attributeName="opacity" values=".08;.3;.08" dur="8s" repeatCount="indefinite"/></ellipse>
${m.body}
${bolt.flash}
${bolt.bolt}
${far.svg}
${windows(far.blds, Hh, 5, 0.55)}
${mist(W, Hh - 24, 6, 0.9)}
${near.svg}
${windows(near.blds, Hh + 4, 7, 0.9)}
${embers(34, W, Hh, 4, 0.35)}
${bat('M-40 110 C 250 30, 560 130, 940 50', 15, -4, 1.1)}
${bat('M940 120 C 650 40, 250 100, -40 40', 21, -11, 0.8, 0.42)}
<text x="400" y="66" text-anchor="middle" font-size="12" letter-spacing="6" fill="${C.ash}">— THE HUNT ENDS AT DAWN —</text>
<text x="400" y="98" text-anchor="middle" font-size="18" letter-spacing="6" fill="${C.bright}" class="blink">GOOD HUNT.</text>
</g>`;
  return svg(W, Hh, 'The hunt ends at dawn', body, defs);
}

/* ───────────────────────── MAIN ───────────────────────── */
async function main() {
  const data = await loadData();
  await mkdir(OUT, { recursive: true });
  const files = {
    'header.svg': header(data),
    'stats.svg': statsCard(data),
    'languages.svg': arsenalCard(data),
    'nights.svg': nightsCard(data),
    'footer.svg': footer(),
  };
  for (const [name, content] of Object.entries(files)) {
    await writeFile(`${OUT}/${name}`, content);
    console.log(`  wrote ${OUT}/${name} (${(content.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
