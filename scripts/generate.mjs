#!/usr/bin/env node
/**
 * Space-themed GitHub profile generator.
 * Pulls raw data from the GitHub API (GraphQL when a token is present, REST otherwise)
 * and renders animated SVGs into ./assets. Zero dependencies — Node 18+.
 *
 *   node scripts/generate.mjs          # live data
 *   node scripts/generate.mjs --mock   # offline preview with fake data
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/* ───────────────────────── CONFIG (edit me) ───────────────────────── */
const USERNAME = process.env.GH_USERNAME || 'chipsii';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const MOCK = process.argv.includes('--mock');
const OUT = 'assets';

const DISPLAY_NAME = null; // e.g. 'CHIPSI' — null uses your GitHub name/login
const TAGLINES = [
  'WEB DEVELOPER  //  LARAVEL x VUE',
  'AI ENGINEERING CADET',
  'PC BUILDER  //  GAMER  //  TINKERER',
];
const EXCLUDE_LANGS = []; // e.g. ['HTML', 'CSS']
const TOP_LANGS = 6;

/* ───────────────────────── PALETTE ───────────────────────── */
const P = {
  void: '#0B0D21',
  deep: '#141040',
  panel: '#12163A',
  panel2: '#1B1F4B',
  line: '#2A2F6B',
  text: '#E2E8F0',
  muted: '#8B93C7',
  cyan: '#22D3EE',
  violet: '#8B5CF6',
  pink: '#F472B6',
  amber: '#FBBF24',
  green: '#34D399',
  blue: '#60A5FA',
};
const CYCLE = [P.cyan, P.violet, P.pink, P.amber, P.green, P.blue];
const HEAT = [null, '#4F6BED', '#8B5CF6', '#F472B6', '#FBBF24']; // contribution levels 0-4
const FONT = "ui-monospace,SFMono-Regular,'JetBrains Mono',Menlo,Consolas,monospace";

/* ───────────────────────── HELPERS ───────────────────────── */
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CSS = `
text{font-family:${FONT};fill:${P.text}}
.lbl{font-size:10px;letter-spacing:2px;fill:${P.muted}}
.tw{animation:tw 3s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.15}50%{opacity:1}}
.fade{opacity:0;animation:fade .7s ease-out forwards}
@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.blink{animation:blink 1s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.fade{opacity:1}}
`;

function stars(n, W, H, seed, minR = 0.4, maxR = 1.6) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * W).toFixed(1);
    const y = (r() * H).toFixed(1);
    const rad = (minR + r() * (maxR - minR)).toFixed(2);
    const roll = r();
    const col = roll > 0.88 ? P.cyan : roll > 0.8 ? P.pink : '#ffffff';
    const dur = (2 + r() * 4).toFixed(1);
    const del = (r() * 5).toFixed(1);
    out += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${col}" class="tw" style="animation-duration:${dur}s;animation-delay:-${del}s"/>`;
  }
  return out;
}

const svg = (W, H, title, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${CSS}</style>
<defs>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="blur"><feGaussianBlur stdDeviation="30"/></filter>
${defs}
</defs>
${body}
</svg>`;

/** HUD frame: rounded panel + cyan corner brackets + faint scanline */
function hud(W, H) {
  const c = 18;
  const k = P.cyan;
  return `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="${P.panel}" stroke="${P.line}"/>
<path d="M14 ${14 + c}V14H${14 + c} M${W - 14 - c} 14H${W - 14}V${14 + c} M14 ${H - 14 - c}V${H - 14}H${14 + c} M${W - 14 - c} ${H - 14}H${W - 14}V${H - 14 - c}" fill="none" stroke="${k}" stroke-width="2" stroke-linecap="round" opacity=".8"/>
<rect x="16" y="0" width="${W - 32}" height="2" fill="${k}" opacity=".08"><animate attributeName="y" values="0;${H};0" dur="9s" repeatCount="indefinite"/></rect>`;
}

/* ───────────────────────── DATA ───────────────────────── */
async function api(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'User-Agent': 'space-profile-readme',
      Accept: 'application/vnd.github+json',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return res.json();
}

const GQL = `
query($login:String!){
  user(login:$login){
    name login createdAt
    followers{totalCount} following{totalCount}
    pullRequests{totalCount} issues{totalCount}
    repositories(ownerAffiliations:OWNER,isFork:false,first:100,orderBy:{field:STARGAZERS,direction:DESC}){
      totalCount
      nodes{
        name stargazerCount forkCount
        languages(first:8,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}
      }
    }
    contributionsCollection{
      totalCommitContributions
      totalPullRequestReviewContributions
      contributionCalendar{
        totalContributions
        weeks{contributionDays{contributionCount date weekday}}
      }
    }
  }
}`;

function langsFrom(map) {
  return [...map]
    .filter(([name]) => !EXCLUDE_LANGS.includes(name))
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size);
}

async function fromGraphQL() {
  const json = await api('https://api.github.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: GQL, variables: { login: USERNAME } }),
  });
  if (json.errors) throw new Error(json.errors.map((e) => e.message).join('; '));
  const u = json.data.user;
  const repos = u.repositories.nodes;
  const map = new Map();
  for (const r of repos) for (const e of r.languages.edges) map.set(e.node.name, (map.get(e.node.name) || 0) + e.size);
  const cc = u.contributionsCollection;
  return {
    name: u.name,
    login: u.login,
    createdAt: u.createdAt,
    followers: u.followers.totalCount,
    following: u.following.totalCount,
    repoCount: u.repositories.totalCount,
    stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
    forks: repos.reduce((s, r) => s + r.forkCount, 0),
    commits: cc.totalCommitContributions,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    reviews: cc.totalPullRequestReviewContributions,
    total: cc.contributionCalendar.totalContributions,
    weeks: cc.contributionCalendar.weeks.map((w) =>
      w.contributionDays.map((d) => ({ c: d.contributionCount, date: d.date, wd: d.weekday })),
    ),
    langs: langsFrom(map),
    source: 'GraphQL',
  };
}

async function fromREST() {
  const u = await api(`https://api.github.com/users/${USERNAME}`);
  const repos = (await api(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`)).filter((r) => !r.fork);
  const map = new Map();
  for (const r of repos) if (r.language) map.set(r.language, (map.get(r.language) || 0) + Math.max(1, r.size));
  return {
    name: u.name,
    login: u.login,
    createdAt: u.created_at,
    followers: u.followers,
    following: u.following,
    repoCount: u.public_repos,
    stars: repos.reduce((s, r) => s + r.stargazers_count, 0),
    forks: repos.reduce((s, r) => s + r.forks_count, 0),
    commits: 0,
    prs: 0,
    issues: 0,
    reviews: 0,
    total: 0,
    weeks: [], // contribution calendar needs a token (GraphQL)
    langs: langsFrom(map),
    source: 'REST (no token: calendar & PR stats unavailable)',
  };
}

function mock() {
  const r = rng(42);
  const weeks = [];
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start.getTime() + (w * 7 + d) * 864e5);
      const c = r() > 0.38 ? Math.floor(r() ** 2 * 14) : 0;
      total += c;
      days.push({ c, date: dt.toISOString().slice(0, 10), wd: d });
    }
    weeks.push(days);
  }
  return {
    name: 'Chipsi', login: USERNAME, createdAt: '2021-03-04T00:00:00Z',
    followers: 24, following: 31, repoCount: 38, stars: 57, forks: 9,
    commits: 812, prs: 64, issues: 21, reviews: 18, total, weeks,
    langs: langsFrom(new Map([['PHP', 420000], ['Vue', 310000], ['TypeScript', 260000], ['JavaScript', 140000], ['Blade', 90000], ['CSS', 52000], ['Python', 33000]])),
    source: 'mock',
  };
}

/* ───────────────────────── DERIVED STATS ───────────────────────── */
function streaks(weeks) {
  const days = weeks.flat();
  let best = 0, run = 0;
  for (const d of days) {
    if (d.c > 0) { run++; best = Math.max(best, run); } else run = 0;
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].c === 0) i--; // today may still be empty
  let cur = 0;
  while (i >= 0 && days[i].c > 0) { cur++; i--; }
  return { cur, best, active: days.filter((d) => d.c > 0).length, span: days.length };
}

function pilot(d) {
  const score = d.total + d.stars * 5 + d.followers * 3 + d.repoCount * 8 + d.prs * 4;
  const level = Math.max(1, Math.floor(Math.sqrt(score / 2)));
  const lo = 2 * level * level;
  const hi = 2 * (level + 1) ** 2;
  const pct = Math.max(0, Math.min(1, (score - lo) / (hi - lo)));
  const ranks = ['CADET', 'PILOT', 'NAVIGATOR', 'COMMANDER', 'CAPTAIN', 'ADMIRAL', 'STAR LORD'];
  return { score, level, hi, pct, rank: ranks[Math.min(ranks.length - 1, Math.floor(level / 6))] };
}

const stardate = () => new Date().toISOString().slice(0, 10);

/* ───────────────────────── SVG: HEADER ───────────────────────── */
function header(d) {
  const W = 900, H = 300;
  const name = (DISPLAY_NAME || d.name || d.login).toUpperCase();
  const size = Math.max(32, Math.min(70, Math.floor(520 / (name.length * 0.66))));
  const since = new Date(d.createdAt).getUTCFullYear();

  const tag = TAGLINES.map(
    (t, i) => `<text class="tag" x="62" y="196" font-size="17" letter-spacing="2" fill="${CYCLE[i % CYCLE.length]}" style="animation-delay:${i * 3}s">${esc(t)}</text>`,
  ).join('');

  const defs = `
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.void}"/><stop offset=".6" stop-color="${P.deep}"/><stop offset="1" stop-color="#2A1260"/></linearGradient>
<radialGradient id="planet" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#C4B5FD"/><stop offset=".45" stop-color="${P.violet}"/><stop offset="1" stop-color="#1E1B4B"/></radialGradient>
<linearGradient id="title" x1="0" x2="1"><stop offset="0" stop-color="${P.cyan}"/><stop offset=".55" stop-color="#A78BFA"/><stop offset="1" stop-color="${P.pink}"/></linearGradient>
<clipPath id="pclip"><circle cx="740" cy="150" r="68"/></clipPath>
<clipPath id="reveal"><rect x="50" y="70" height="110" width="0"><animate attributeName="width" from="0" to="660" dur="1.6s" begin="0.3s" fill="freeze"/></rect></clipPath>`;

  const body = `
<style>
.tag{opacity:0;animation:cyc 9s infinite}
@keyframes cyc{0%{opacity:0;transform:translateY(8px)}4%,30%{opacity:1;transform:none}34%,100%{opacity:0}}
.shoot{animation:shoot 7s linear infinite;opacity:0}
@keyframes shoot{0%{transform:translate(640px,10px);opacity:0}3%{opacity:1}16%{transform:translate(320px,150px);opacity:0}100%{transform:translate(320px,150px);opacity:0}}
.float{animation:float 6s ease-in-out infinite}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
</style>
<rect width="${W}" height="${H}" rx="16" fill="url(#bg)"/>
<g filter="url(#blur)" opacity=".55">
  <ellipse cx="170" cy="250" rx="190" ry="70" fill="${P.violet}"><animate attributeName="cx" values="150;230;150" dur="16s" repeatCount="indefinite"/></ellipse>
  <ellipse cx="640" cy="40" rx="210" ry="56" fill="${P.cyan}" opacity=".5"><animate attributeName="cx" values="660;560;660" dur="20s" repeatCount="indefinite"/></ellipse>
  <ellipse cx="820" cy="270" rx="150" ry="50" fill="${P.pink}" opacity=".55"/>
</g>
${stars(90, W, H, 7)}
<g class="shoot"><line x1="0" y1="0" x2="56" y2="-25" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/><circle r="2" fill="#fff"/></g>

<g class="float">
  <g transform="translate(740 150) rotate(-18)"><ellipse rx="118" ry="26" fill="none" stroke="${P.cyan}" stroke-width="3" opacity=".55"/></g>
  <circle cx="740" cy="150" r="68" fill="url(#planet)"/>
  <g clip-path="url(#pclip)" opacity=".35">
    <rect x="660" y="118" width="160" height="10" fill="#fff" transform="rotate(-12 740 150)"/>
    <rect x="660" y="146" width="160" height="16" fill="${P.pink}" transform="rotate(-12 740 150)"/>
    <rect x="660" y="178" width="160" height="8" fill="#1E1B4B" transform="rotate(-12 740 150)"/>
  </g>
  <g transform="translate(740 150) rotate(-18)"><path d="M-118 0A118 26 0 0 0 118 0" fill="none" stroke="${P.cyan}" stroke-width="3" opacity=".9"/></g>
  <g transform="translate(740 150) rotate(-18)">
    <circle r="6" fill="${P.amber}" filter="url(#glow)">
      <animateMotion dur="11s" repeatCount="indefinite" path="M-140 0A140 36 0 1 1 140 0A140 36 0 1 1 -140 0"/>
    </circle>
  </g>
</g>

<text x="62" y="62" font-size="13" letter-spacing="4" fill="${P.green}">&gt; PLAYER 01 ONLINE<tspan class="blink">_</tspan></text>
<g clip-path="url(#reveal)">
  <text x="58" y="150" font-size="${size}" font-weight="800" letter-spacing="4" fill="url(#title)" filter="url(#glow)">${esc(name)}</text>
</g>
${tag}
<text x="62" y="236" font-size="11" letter-spacing="3" fill="${P.muted}">@${esc(d.login)}  ·  ACTIVE SINCE ${since}</text>
<line x1="62" y1="256" x2="838" y2="256" stroke="${P.line}"/>
<text x="62" y="278" font-size="10" letter-spacing="2" fill="${P.muted}">STARDATE ${stardate()}</text>
<text x="838" y="278" text-anchor="end" font-size="10" letter-spacing="2" fill="${P.green}">SYS ONLINE  ●</text>`;
  return svg(W, H, `${name} — space profile header`, body, defs);
}

/* ───────────────────────── SVG: STATS HUD ───────────────────────── */
function hex(cx, cy, r) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((-90 + k * 60) * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}

function statsCard(d) {
  const W = 900, H = 340;
  const p = pilot(d);
  const st = streaks(d.weeks);
  const cx = 162, cy = 128;
  const barW = 236;

  const tile = (x, y, label, val, col, i) => `
<g class="fade" style="animation-delay:${(0.12 * i + 0.2).toFixed(2)}s">
  <rect x="${x}" y="${y}" width="172" height="86" rx="10" fill="${P.panel2}" stroke="${col}" stroke-opacity=".45"/>
  <rect x="${x}" y="${y + 14}" width="3" height="58" rx="1.5" fill="${col}"/>
  <text x="${x + 20}" y="${y + 32}" class="lbl">${label}</text>
  <text x="${x + 20}" y="${y + 66}" font-size="30" font-weight="700" fill="${col}">${fmt(val)}</text>
</g>`;

  const tiles = [
    ['COMMITS · 12MO', d.commits, P.cyan],
    ['PULL REQUESTS', d.prs, P.violet],
    ['STARS EARNED', d.stars, P.amber],
    ['REPOSITORIES', d.repoCount, P.green],
    ['FOLLOWERS', d.followers, P.pink],
    ['ISSUES OPENED', d.issues, P.blue],
  ];
  const gx = 336, gy = 68;
  const grid = tiles.map((t, i) => tile(gx + (i % 3) * 184, gy + Math.floor(i / 3) * 98, t[0], t[1], t[2], i)).join('');

  const strip = (x, label, val, col) =>
    `<g><text x="${x}" y="276" class="lbl">${label}</text><text x="${x}" y="304" font-size="22" font-weight="700" fill="${col}">${val}</text></g>`;

  const body = `
${hud(W, H)}
${stars(30, W, H, 21, 0.3, 1.1)}
<text x="44" y="46" font-size="12" letter-spacing="4" fill="${P.cyan}">◆ MISSION CONTROL // PILOT TELEMETRY</text>

<g class="fade" style="animation-delay:.1s">
  <circle cx="${cx}" cy="${cy}" r="70" fill="none" stroke="${P.cyan}" stroke-dasharray="4 8" opacity=".55">
    <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="26s" repeatCount="indefinite"/>
  </circle>
  <polygon points="${hex(cx, cy, 56)}" fill="${P.panel2}" stroke="${P.violet}" stroke-width="3" filter="url(#glow)"/>
  <text x="${cx}" y="${cy - 14}" text-anchor="middle" class="lbl">LEVEL</text>
  <text x="${cx}" y="${cy + 26}" text-anchor="middle" font-size="44" font-weight="800" fill="${P.text}">${p.level}</text>
  <text x="${cx}" y="${cy + 100}" text-anchor="middle" font-size="16" letter-spacing="4" fill="${P.amber}">${p.rank}</text>
</g>
<text x="44" y="262" class="lbl">XP  ${fmt(p.score)} / ${fmt(p.hi)}</text>
<rect x="44" y="270" width="${barW}" height="12" rx="6" fill="${P.panel2}" stroke="${P.line}"/>
<rect x="44" y="270" width="0" height="12" rx="6" fill="${P.green}" filter="url(#glow)">
  <animate attributeName="width" from="0" to="${(barW * p.pct).toFixed(1)}" dur="1.6s" begin=".5s" fill="freeze"/>
</rect>

${grid}

<line x1="336" y1="254" x2="${W - 44}" y2="254" stroke="${P.line}"/>
${st.span ? strip(336, 'CURRENT STREAK', `${st.cur} DAYS`, P.amber) + strip(510, 'LONGEST STREAK', `${st.best} DAYS`, P.pink) + strip(684, 'ACTIVE DAYS', `${st.active}/${st.span}`, P.cyan) : `<text x="336" y="288" class="lbl">STREAK DATA NEEDS A TOKEN (GRAPHQL)</text>`}
<text x="${W - 44}" y="46" text-anchor="end" font-size="10" letter-spacing="2" fill="${P.muted}">SYNC ${stardate()}</text>`;
  return svg(W, H, `${d.login} GitHub pilot stats`, body);
}

/* ───────────────────────── SVG: LANGUAGES ───────────────────────── */
function languagesCard(d) {
  const W = 900;
  const total = d.langs.reduce((s, l) => s + l.size, 0) || 1;
  const top = d.langs.slice(0, TOP_LANGS);
  const rest = total - top.reduce((s, l) => s + l.size, 0);
  const rowY = 122, pitch = 34;
  const H = rowY + Math.max(1, top.length) * pitch + 22;
  const trackX = 210, trackW = 540;
  const maxShare = top.length ? top[0].size / total : 1;

  let seg = '', x = 44;
  const segW = W - 88;
  top.forEach((l, i) => {
    const w = (l.size / total) * segW;
    seg += `<rect x="${x.toFixed(1)}" y="68" width="${w.toFixed(1)}" height="16" fill="${CYCLE[i % CYCLE.length]}"/>`;
    x += w;
  });
  if (rest > 0) seg += `<rect x="${x.toFixed(1)}" y="68" width="${((rest / total) * segW).toFixed(1)}" height="16" fill="${P.line}"/>`;

  const rows = top
    .map((l, i) => {
      const y = rowY + i * pitch;
      const col = CYCLE[i % CYCLE.length];
      const share = l.size / total;
      const w = (share / maxShare) * trackW;
      return `
<g class="fade" style="animation-delay:${(0.1 * i + 0.3).toFixed(2)}s">
  <circle cx="52" cy="${y - 4}" r="5" fill="${col}" filter="url(#glow)"/>
  <text x="68" y="${y}" font-size="13" font-weight="700">${esc(l.name)}</text>
  <rect x="${trackX}" y="${y - 12}" width="${trackW}" height="12" rx="6" fill="${P.panel2}" stroke="${P.line}"/>
  <rect x="${trackX}" y="${y - 12}" width="0" height="12" rx="6" fill="${col}" filter="url(#glow)">
    <animate attributeName="width" from="0" to="${w.toFixed(1)}" dur="1.4s" begin="${(0.3 + i * 0.12).toFixed(2)}s" fill="freeze"/>
  </rect>
  <text x="${W - 44}" y="${y}" text-anchor="end" font-size="13" fill="${col}">${(share * 100).toFixed(1)}%</text>
</g>`;
    })
    .join('');

  const defs = `<clipPath id="tank"><rect x="44" y="68" width="${W - 88}" height="16" rx="8"/></clipPath>
<clipPath id="tankReveal"><rect x="44" y="60" width="0" height="32"><animate attributeName="width" from="0" to="${W - 88}" dur="1.6s" begin=".2s" fill="freeze"/></rect></clipPath>`;

  const body = `
${hud(W, H)}
${stars(24, W, H, 33, 0.3, 1.1)}
<text x="44" y="46" font-size="12" letter-spacing="4" fill="${P.cyan}">◆ ENGINE MODULES // LANGUAGE FUEL</text>
<g clip-path="url(#tankReveal)"><g clip-path="url(#tank)">${seg}</g></g>
${top.length ? rows : `<text x="44" y="${rowY}" class="lbl">NO LANGUAGE DATA YET — SHIP SOME CODE</text>`}`;
  return svg(W, H, `${d.login} language breakdown`, body, defs);
}

/* ───────────────────────── SVG: STAR MAP (contributions) ───────────────────────── */
function galaxyCard(d) {
  const W = 900, H = 250;
  const pitch = 15, left = Math.round((W - 53 * pitch) / 2), top = 84;
  const weeks = d.weeks;
  const max = Math.max(1, ...weeks.flat().map((x) => x.c));
  const level = (c) => (c === 0 ? 0 : c / max <= 0.25 ? 1 : c / max <= 0.5 ? 2 : c / max <= 0.75 ? 3 : 4);
  const R = [0, 2.2, 3, 3.8, 4.8];
  const r = rng(99);

  let dots = '', lines = '', months = '';
  let lastMonthCol = -10;
  const mn = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let lastMonth = -1;

  weeks.forEach((w, wi) => {
    const m = new Date(w[0].date + 'T00:00:00Z').getUTCMonth();
    // Skip a cramped partial first month so the next month's label isn't crowded out.
    const roomy = wi > 0 || new Date(weeks[Math.min(3, weeks.length - 1)][0].date + 'T00:00:00Z').getUTCMonth() === m;
    if (m !== lastMonth && roomy && wi - lastMonthCol >= 3) {
      months += `<text x="${left + wi * pitch}" y="72" class="lbl">${mn[m]}</text>`;
      lastMonthCol = wi;
    }
    lastMonth = m;

    let run = [];
    const flush = () => {
      if (run.length > 1) lines += `<polyline points="${run.join(' ')}" fill="none" stroke="${P.cyan}" stroke-width=".9" stroke-dasharray="3 4" opacity=".28" class="const"/>`;
      run = [];
    };
    w.forEach((day) => {
      const cx = left + wi * pitch + 5;
      const cy = top + day.wd * pitch + 5;
      const lv = level(day.c);
      if (lv === 0) {
        dots += `<circle cx="${cx}" cy="${cy}" r="1.3" fill="#3B4285" opacity=".55"/>`;
        flush();
        return;
      }
      const dur = (2.4 + r() * 3.6).toFixed(1);
      const del = (r() * 5).toFixed(1);
      dots += `<circle cx="${cx}" cy="${cy}" r="${R[lv]}" fill="${HEAT[lv]}" ${lv >= 3 ? 'filter="url(#glow)"' : ''} class="tw" style="animation-duration:${dur}s;animation-delay:-${del}s"><title>${esc(day.date)} — ${day.c} contributions</title></circle>`;
      if (lv >= 2) run.push(`${cx},${cy}`); else flush();
    });
    flush();
  });

  const wd = ['', 'MON', '', 'WED', '', 'FRI', ''].map((t, i) => (t ? `<text x="${left - 8}" y="${top + i * pitch + 8}" text-anchor="end" font-size="8" fill="${P.muted}">${t}</text>` : '')).join('');
  const legend = `<g transform="translate(${W - 44 - 190} ${H - 28})">
  <text x="0" y="4" class="lbl">DIM</text>
  ${[1, 2, 3, 4].map((lv, i) => `<circle cx="${40 + i * 24}" cy="0" r="${R[lv]}" fill="${HEAT[lv]}"/>`).join('')}
  <text x="150" y="4" class="lbl">BRIGHT</text></g>`;

  const body = `
<style>.const{animation:dash 14s linear infinite}@keyframes dash{to{stroke-dashoffset:-70}}</style>
${hud(W, H)}
${stars(40, W, H, 5, 0.3, 1.0)}
<text x="44" y="46" font-size="12" letter-spacing="4" fill="${P.cyan}">◆ STAR MAP // ${fmt(d.total)} SIGNALS · LAST 12 MONTHS</text>
${weeks.length ? `${months}${wd}${lines}${dots}${legend}` : `<text x="44" y="130" class="lbl">STAR MAP OFFLINE — RUN WITH A TOKEN TO CHART YOUR CONTRIBUTIONS</text>`}`;
  return svg(W, H, `${d.login} contribution star map`, body);
}

/* ───────────────────────── SVG: FOOTER ───────────────────────── */
function footer() {
  const W = 900, H = 160;
  const defs = `<linearGradient id="fbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.void}"/><stop offset="1" stop-color="#2A1260"/></linearGradient>`;
  const body = `
<rect width="${W}" height="${H}" rx="16" fill="url(#fbg)"/>
${stars(50, W, 110, 77)}
<path d="M0 ${H} V128 Q450 92 ${W} 128 V${H} Z" fill="${P.deep}" stroke="${P.cyan}" stroke-opacity=".35"/>
<ellipse cx="180" cy="142" rx="22" ry="5" fill="${P.void}" opacity=".6"/>
<ellipse cx="640" cy="138" rx="34" ry="6" fill="${P.void}" opacity=".6"/>
<ellipse cx="820" cy="146" rx="16" ry="4" fill="${P.void}" opacity=".6"/>
<path d="M-40 110 C 200 30, 520 130, 940 36" fill="none" stroke="${P.cyan}" stroke-opacity=".18" stroke-dasharray="2 6"/>
<g>
  <animateMotion dur="10s" repeatCount="indefinite" rotate="auto" path="M-40 110 C 200 30, 520 130, 940 36"/>
  <g transform="scale(1.6)">
    <polygon points="-8,-2.5 -17,0 -8,2.5" fill="${P.amber}"><animate attributeName="points" values="-8,-2.5 -17,0 -8,2.5;-8,-3 -24,0 -8,3;-8,-2.5 -17,0 -8,2.5" dur=".25s" repeatCount="indefinite"/></polygon>
    <path d="M-8 -5L-14 -10L-4 -5ZM-8 5L-14 10L-4 5Z" fill="${P.pink}"/>
    <path d="M14 0L2 -5H-8V5H2Z" fill="${P.text}"/>
    <circle cx="3" cy="0" r="2.2" fill="${P.cyan}"/>
  </g>
</g>
<text x="450" y="64" text-anchor="middle" font-size="12" letter-spacing="5" fill="${P.muted}">— END OF TRANSMISSION —</text>
<text x="450" y="92" text-anchor="middle" font-size="16" letter-spacing="4" fill="${P.green}" class="blink">PRESS START TO CONTINUE</text>`;
  return svg(W, H, 'End of transmission — press start to continue', body, defs);
}

/* ───────────────────────── MAIN ───────────────────────── */
export async function loadData() {
  let data;
  if (MOCK) {
    data = mock();
  } else {
    try {
      data = TOKEN ? await fromGraphQL() : await fromREST();
    } catch (err) {
      if (!TOKEN) throw err;
      console.warn(`GraphQL failed (${err.message}); falling back to REST`);
      data = await fromREST();
    }
  }
  console.log(`Data source: ${data.source} · ${data.login} · ${data.repoCount} repos · ${data.langs.length} languages · ${data.total} contributions`);
  return data;
}

async function main() {
  const data = await loadData();
  await mkdir(OUT, { recursive: true });
  const files = {
    'header.svg': header(data),
    'stats.svg': statsCard(data),
    'languages.svg': languagesCard(data),
    'galaxy.svg': galaxyCard(data),
    'footer.svg': footer(),
  };
  for (const [name, content] of Object.entries(files)) {
    await writeFile(`${OUT}/${name}`, content);
    console.log(`  wrote ${OUT}/${name} (${(content.length / 1024).toFixed(1)} KB)`);
  }
}

export { streaks, pilot, fmt, esc, rng };

// Only run when executed directly (the hunt theme imports this file for its data layer).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
