#!/usr/bin/env node
/**
 * "The Hunt" — gothic blood-moon variant of the profile generator.
 * Same GitHub data as generate.mjs, different look: blood moon, fog, spires, embers.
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

/* ───────────────────────── PALETTE ───────────────────────── */
const C = {
  void: '#07080D',
  night: '#0E1019',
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
.fade{opacity:0;animation:fade .8s ease-out forwards}
@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.blink{animation:blink 1.4s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
.flick{animation:flick 3s ease-in-out infinite}
@keyframes flick{0%,100%{opacity:.55}18%{opacity:1}38%{opacity:.7}58%{opacity:1}80%{opacity:.6}}
.drift{animation:drift 30s ease-in-out infinite}
@keyframes drift{0%,100%{transform:translateX(-50px)}50%{transform:translateX(50px)}}
.rise{opacity:0;animation:rise 9s linear infinite}
@keyframes rise{0%{transform:translate(0,0);opacity:0}12%{opacity:.9}100%{transform:translate(18px,-210px);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.fade{opacity:1}.rise{opacity:.5}}
`;

const svg = (W, Hh, title, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${CSS}</style>
<defs>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter>
<filter id="bglow" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="${C.blood}" flood-opacity=".75"/></filter>
<clipPath id="round"><rect width="${W}" height="${Hh}" rx="10"/></clipPath>
${defs}
</defs>
${body}
</svg>`;

/** Ornate frame: dark panel, thin gold inner border, diamond corners, slow red fog sweep. */
function frame(W, Hh) {
  const pts = [[9, 9], [W - 9, 9], [9, Hh - 9], [W - 9, Hh - 9]];
  return `<rect x=".5" y=".5" width="${W - 1}" height="${Hh - 1}" rx="8" fill="${C.panel}" stroke="${C.line}"/>
<rect x="9" y="9" width="${W - 18}" height="${Hh - 18}" rx="4" fill="none" stroke="${C.gold}" stroke-opacity=".3"/>
${pts.map(([x, y]) => `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${C.gold}" transform="rotate(45 ${x} ${y})"/>`).join('')}
<g opacity=".5" filter="url(#blur)"><ellipse class="drift" cx="${W / 2}" cy="${Hh}" rx="${W / 2}" ry="26" fill="${C.crimson}" opacity=".35"/></g>`;
}

function stars(n, W, Hh, seed) {
  const r = rng(seed);
  let o = '';
  for (let i = 0; i < n; i++) {
    const col = r() > 0.85 ? '#F2D6C8' : '#C9CFE0';
    o += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * Hh * 0.8).toFixed(1)}" r="${(0.4 + r() * 1.1).toFixed(2)}" fill="${col}" class="flick" style="animation-duration:${(2.5 + r() * 4).toFixed(1)}s;animation-delay:-${(r() * 5).toFixed(1)}s"/>`;
  }
  return o;
}

function embers(n, W, Hh, seed, from = 0.5) {
  const r = rng(seed);
  let o = '';
  for (let i = 0; i < n; i++) {
    const col = r() > 0.5 ? C.ember : C.gold;
    o += `<circle cx="${(r() * W).toFixed(1)}" cy="${(Hh * (from + r() * (1 - from))).toFixed(1)}" r="${(0.6 + r() * 1.3).toFixed(2)}" fill="${col}" class="rise" style="animation-duration:${(6 + r() * 8).toFixed(1)}s;animation-delay:-${(r() * 12).toFixed(1)}s"/>`;
  }
  return o;
}

/** Original gothic skyline silhouette: pointed roofs plus the odd tall spire. */
function spires(W, base, seed, minH, maxH, fill, opacity = 1) {
  const r = rng(seed);
  let x = -10;
  let d = `M-10 ${base + 2}`;
  while (x < W + 10) {
    const tall = r() > 0.8;
    const w = tall ? 10 + r() * 6 : 22 + r() * 38;
    const h = tall ? maxH + 18 + r() * 28 : minH + r() * (maxH - minH);
    const roof = tall ? 34 + r() * 20 : 10 + r() * 22;
    d += ` L${x.toFixed(1)} ${(base - h).toFixed(1)} L${(x + w / 2).toFixed(1)} ${(base - h - roof).toFixed(1)} L${(x + w).toFixed(1)} ${(base - h).toFixed(1)}`;
    x += w;
  }
  d += ` L${W + 10} ${base + 2} Z`;
  return `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
}

/** Blood moon with a pulsing halo and a slow cloud streak. Returns { defs, body }. */
function moon(cx, cy, r, id) {
  return {
    defs: `<radialGradient id="${id}" cx=".38" cy=".35" r=".8"><stop offset="0" stop-color="#F6D3BF"/><stop offset=".55" stop-color="${C.blood}"/><stop offset="1" stop-color="#4A0812"/></radialGradient>
<clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`,
    body: `<circle cx="${cx}" cy="${cy}" r="${r * 2}" fill="${C.blood}" opacity=".16" filter="url(#blur)"><animate attributeName="opacity" values=".1;.28;.1" dur="7s" repeatCount="indefinite"/></circle>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>
<g clip-path="url(#${id}c)">
  <circle cx="${cx - r * 0.3}" cy="${cy - r * 0.2}" r="${r * 0.18}" fill="#3A0610" opacity=".25"/>
  <circle cx="${cx + r * 0.35}" cy="${cy + r * 0.25}" r="${r * 0.24}" fill="#3A0610" opacity=".22"/>
  <circle cx="${cx + r * 0.1}" cy="${cy - r * 0.5}" r="${r * 0.1}" fill="#3A0610" opacity=".25"/>
  <g transform="rotate(-14 ${cx} ${cy})"><ellipse cx="${cx}" cy="${cy + r * 0.3}" rx="${r * 1.2}" ry="${r * 0.06}" fill="${C.fog}" opacity=".28"><animateTransform attributeName="transform" type="translate" values="-30 0;30 0;-30 0" dur="18s" repeatCount="indefinite"/></ellipse></g>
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
  const tagCols = [C.bright, C.gold, C.bone];
  const tag = TAGLINES.map(
    (t, i) => `<text class="tag" x="62" y="190" font-size="15" letter-spacing="4" fill="${tagCols[i % 3]}" style="animation-delay:${i * 3}s">${esc(t)}</text>`,
  ).join('');

  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090A12"/><stop offset=".65" stop-color="#150B14"/><stop offset="1" stop-color="#2A0B12"/></linearGradient>
<linearGradient id="nm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6EEDB"/><stop offset="1" stop-color="#BFA98A"/></linearGradient>
${m.defs}`;

  const body = `
<style>
.tag{opacity:0;animation:cyc 9s infinite}
@keyframes cyc{0%{opacity:0;transform:translateY(8px)}4%,30%{opacity:1;transform:none}34%,100%{opacity:0}}
</style>
<g clip-path="url(#round)">
<rect width="${W}" height="${Hh}" fill="url(#sky)"/>
${stars(70, W, Hh, 11)}
${m.body}
<g filter="url(#blur)" opacity=".55">
  <ellipse class="drift" cx="260" cy="262" rx="300" ry="30" fill="#2B3047" style="animation-duration:34s"/>
  <ellipse class="drift" cx="640" cy="238" rx="260" ry="26" fill="#3A1822" style="animation-duration:26s;animation-delay:-9s"/>
</g>
${spires(W, 300, 5, 26, 62, '#151827', 0.95)}
${spires(W, 304, 17, 14, 42, C.void)}
${embers(34, W, Hh, 3, 0.45)}

<text x="62" y="62" font-size="12" letter-spacing="5" fill="${C.gold}">&gt; ENTERING THE DREAM<tspan class="blink">_</tspan></text>
<g class="fade" style="animation-delay:.2s">
  <text x="60" y="142" font-size="${size}" font-weight="700" letter-spacing="6" fill="url(#nm)" filter="url(#bglow)">${esc(name)}</text>
</g>
${tag}
<text x="62" y="222" font-size="11" letter-spacing="4" fill="${C.ash}">@${esc(d.login)}  ·  HUNTING SINCE ${since}</text>
<text x="62" y="284" font-size="10" letter-spacing="3" fill="${C.ash}">NIGHT OF ${new Date().toISOString().slice(0, 10)}</text>
<text x="838" y="284" text-anchor="end" font-size="10" letter-spacing="3" fill="${C.bright}">THE HUNT CONTINUES  ●</text>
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
  <rect x="${x}" y="${y + 12}" width="3" height="62" fill="${col}"/>
  <text x="${x + 20}" y="${y + 25}" font-size="11" letter-spacing="2" fill="${col}">${label}</text>
  <text x="${x + 20}" y="${y + 58}" font-size="31" font-weight="700" fill="${C.bone}">${fmt(val)}</text>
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
  const grid = tiles.map((t, i) => tile(gx + (i % 3) * 184, gy + Math.floor(i / 3) * 98, t[0], t[1], t[2], t[3], i)).join('');

  const strip = (x, label, val, col) =>
    `<text x="${x}" y="276" class="lbl">${label}</text><text x="${x}" y="305" font-size="22" font-weight="700" fill="${col}">${val}</text>`;

  const defs = `<linearGradient id="hp" x1="0" x2="1"><stop offset="0" stop-color="${C.crimson}"/><stop offset="1" stop-color="${C.bright}"/></linearGradient>`;

  const body = `
${frame(W, Hh)}
${stars(22, W, Hh, 21)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ HUNTER'S RECORD</text>
<text x="${W - 44}" y="48" text-anchor="end" font-size="10" letter-spacing="3" fill="${C.ash}">NIGHT OF ${new Date().toISOString().slice(0, 10)}</text>

<g class="fade" style="animation-delay:.1s">
  <circle cx="${cx}" cy="${cy}" r="72" fill="none" stroke="${C.gold}" stroke-opacity=".6" stroke-dasharray="2 9">
    <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="40s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="58" fill="${C.panel2}" stroke="${C.blood}" stroke-width="3" filter="url(#glow)"/>
  <circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="${C.gold}" stroke-opacity=".35"/>
  <text x="${cx}" y="${cy - 16}" text-anchor="middle" class="lbl">LEVEL</text>
  <text x="${cx}" y="${cy + 26}" text-anchor="middle" font-size="46" font-weight="700" fill="${C.bone}">${p.level}</text>
  <text x="${cx}" y="${cy + 100}" text-anchor="middle" font-size="15" letter-spacing="5" fill="${C.gold}">${rank}</text>
</g>
<text x="44" y="262" class="lbl">EXPERIENCE  ${fmt(p.score)} / ${fmt(p.hi)}</text>
<rect x="44" y="270" width="${barW}" height="12" rx="2" fill="${C.void}" stroke="${C.gold}" stroke-opacity=".6"/>
<rect x="45" y="271" width="0" height="10" rx="1" fill="url(#hp)">
  <animate attributeName="width" from="0" to="${((barW - 2) * p.pct).toFixed(1)}" dur="1.6s" begin=".5s" fill="freeze"/>
</rect>

${grid}

<line x1="336" y1="254" x2="${W - 44}" y2="254" stroke="${C.gold}" stroke-opacity=".3"/>
${st.span ? strip(336, 'UNBROKEN HUNT', `${st.cur} NIGHTS`, C.ember) + strip(510, 'LONGEST HUNT', `${st.best} NIGHTS`, C.bright) + strip(684, 'NIGHTS HUNTED', `${st.active}/${st.span}`, C.gold) : `<text x="336" y="288" class="lbl">HUNT LOG NEEDS A TOKEN (GRAPHQL)</text>`}`;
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
      const w = (share / maxShare) * trackW;
      return `
<g class="fade" style="animation-delay:${(0.1 * i + 0.3).toFixed(2)}s">
  <rect x="48" y="${y - 10}" width="8" height="8" fill="${col}" transform="rotate(45 52 ${y - 6})"/>
  <text x="68" y="${y}" font-size="14" font-weight="700">${esc(l.name)}</text>
  <rect x="${trackX}" y="${y - 12}" width="${trackW}" height="12" rx="2" fill="${C.void}" stroke="${C.line}"/>
  <rect x="${trackX + 1}" y="${y - 11}" width="0" height="10" rx="1" fill="${col}" filter="url(#glow)">
    <animate attributeName="width" from="0" to="${Math.max(2, w - 2).toFixed(1)}" dur="1.4s" begin="${(0.3 + i * 0.12).toFixed(2)}s" fill="freeze"/>
  </rect>
  <text x="${W - 44}" y="${y}" text-anchor="end" font-size="13" fill="${col}">${(share * 100).toFixed(1)}%</text>
</g>`;
    })
    .join('');

  const defs = `<clipPath id="vial"><rect x="44" y="68" width="${W - 88}" height="16" rx="3"/></clipPath>
<clipPath id="vialReveal"><rect x="44" y="60" width="0" height="32"><animate attributeName="width" from="0" to="${W - 88}" dur="1.6s" begin=".2s" fill="freeze"/></rect></clipPath>`;

  const body = `
${frame(W, Hh)}
${stars(18, W, Hh, 33)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ ARSENAL // WEAPONS OF THE TRADE</text>
<g clip-path="url(#vialReveal)"><g clip-path="url(#vial)">${seg}</g></g>
${top.length ? rows : `<text x="44" y="${rowY}" class="lbl">THE ARMORY IS EMPTY — FORGE SOMETHING</text>`}`;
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
    if (m !== lastMonth && wi - lastCol >= 3) {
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
      dots += `<circle cx="${cx}" cy="${cy}" r="${R[lv]}" fill="${HEAT[lv]}" ${lv >= 3 ? 'filter="url(#glow)"' : ''} class="flick" style="animation-duration:${(2.2 + r() * 3.4).toFixed(1)}s;animation-delay:-${(r() * 5).toFixed(1)}s"><title>${esc(day.date)} — ${day.c} contributions</title></circle>`;
    });
  });

  const wd = ['', 'MON', '', 'WED', '', 'FRI', ''].map((t, i) => (t ? `<text x="${left - 8}" y="${top + i * pitch + 8}" text-anchor="end" font-size="8" fill="${C.ash}">${t}</text>` : '')).join('');
  const legend = `<g transform="translate(${W - 44 - 200} ${Hh - 30})">
  <text x="0" y="4" class="lbl">DIM</text>
  ${[1, 2, 3, 4].map((lv, i) => `<circle cx="${42 + i * 24}" cy="0" r="${R[lv]}" fill="${HEAT[lv]}"/>`).join('')}
  <text x="150" y="4" class="lbl">BLAZING</text></g>`;

  const body = `
${frame(W, Hh)}
${embers(22, W, Hh, 8, 0.4)}
<text x="44" y="48" font-size="12" letter-spacing="5" fill="${C.gold}">◆ NIGHTS HUNTED // ${fmt(d.total)} ECHOES · LAST 12 MONTHS</text>
${weeks.length ? `${months}${wd}${dots}${legend}` : `<text x="44" y="130" class="lbl">THE LANTERNS ARE DARK — RUN WITH A TOKEN TO LIGHT THEM</text>`}`;
  return svg(W, Hh, `${d.login} contribution embers`, body);
}

/* ───────────────────────── FOOTER ───────────────────────── */
function footer() {
  const W = 900, Hh = 170;
  const m = moon(770, 84, 40, 'fm');
  const defs = `<linearGradient id="fsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090A12"/><stop offset="1" stop-color="#2A0B12"/></linearGradient>${m.defs}`;
  const bird = `<path d="M-9 0Q-4 -7 0 0Q4 -7 9 0Q4 -2 0 3Q-4 -2 -9 0Z" fill="${C.ash}">
    <animateTransform attributeName="transform" type="scale" values="1 1;1 .35;1 1" dur=".7s" repeatCount="indefinite"/></path>`;
  const body = `
<g clip-path="url(#round)">
<rect width="${W}" height="${Hh}" fill="url(#fsky)"/>
${stars(45, W, Hh, 77)}
${m.body}
${spires(W, Hh, 9, 20, 50, '#151827', 0.95)}
${spires(W, Hh + 4, 23, 10, 28, C.void)}
${embers(26, W, Hh, 4, 0.4)}
<g><animateMotion dur="14s" repeatCount="indefinite" rotate="auto" path="M-30 110 C 250 40, 560 120, 930 56"/>${bird}</g>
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
