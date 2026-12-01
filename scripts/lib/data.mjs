// Data layer: pulls real numbers from the GitHub API.
// With a token -> GraphQL (full stats + contribution calendar).
// Without a token -> REST fallback (public profile + repos only).
// Set MOCK=1 to render with made-up data (layout testing only, never committed).

const USER = process.env.GH_USER || 'chipsii';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

const QUERY = `
query($login: String!) {
  user(login: $login) {
    name
    login
    followers { totalCount }
    issues { totalCount }
    pullRequests { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, privacy: PUBLIC,
                 orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

function streaks(days) {
  // days: [{date, count}] ascending
  let longest = 0, run = 0, active = 0;
  for (const d of days) {
    if (d.count > 0) { run++; active++; longest = Math.max(longest, run); }
    else run = 0;
  }
  // current streak: walk back from the latest day; today may still be empty
  let current = 0, i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  for (; i >= 0 && days[i].count > 0; i--) current++;
  return { current, longest, active };
}

function langsFrom(repos, exclude = []) {
  const map = new Map();
  for (const r of repos) {
    for (const e of r.languages?.edges ?? []) {
      const n = e.node.name;
      if (exclude.includes(n)) continue;
      const cur = map.get(n) || { name: n, color: e.node.color, size: 0 };
      cur.size += e.size;
      map.set(n, cur);
    }
  }
  const arr = [...map.values()].sort((a, b) => b.size - a.size);
  const total = arr.reduce((s, l) => s + l.size, 0) || 1;
  return arr.map((l) => ({ ...l, pct: (l.size / total) * 100 }));
}

async function gql() {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'chipsii-profile' },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error('GraphQL errors: ' + JSON.stringify(json.errors));
  const u = json.data.user;
  const cc = u.contributionsCollection;
  const days = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }));
  const repos = u.repositories.nodes;
  return {
    source: 'GraphQL',
    login: u.login,
    name: u.name || u.login,
    followers: u.followers.totalCount,
    issues: u.issues.totalCount,
    prs: u.pullRequests.totalCount,
    repoCount: u.repositories.totalCount,
    stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    contributions: cc.contributionCalendar.totalContributions,
    days,
    streak: streaks(days),
    repos,
    hasCalendar: true,
  };
}

async function rest() {
  const h = { 'User-Agent': 'chipsii-profile', Accept: 'application/vnd.github+json' };
  if (TOKEN) h.Authorization = `bearer ${TOKEN}`;
  const u = await fetch(`https://api.github.com/users/${USER}`, { headers: h });
  if (!u.ok) throw new Error(`REST user HTTP ${u.status}`);
  const user = await u.json();
  const r = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner`, { headers: h });
  if (!r.ok) throw new Error(`REST repos HTTP ${r.status}`);
  const all = (await r.json()).filter((x) => !x.fork);
  // language sizes need one call per repo; cap to keep rate limits safe
  const repos = [];
  for (const repo of all.slice(0, 30)) {
    const lr = await fetch(repo.languages_url, { headers: h });
    const langs = lr.ok ? await lr.json() : {};
    repos.push({
      stargazerCount: repo.stargazers_count,
      languages: { edges: Object.entries(langs).map(([name, size]) => ({ size, node: { name, color: null } })) },
    });
  }
  return {
    source: 'REST',
    login: user.login,
    name: user.name || user.login,
    followers: user.followers,
    issues: 0,
    prs: 0,
    repoCount: user.public_repos,
    stars: all.reduce((s, x) => s + x.stargazers_count, 0),
    commits: 0,
    contributions: 0,
    days: [],
    streak: { current: 0, longest: 0, active: 0 },
    repos,
    hasCalendar: false,
  };
}

function mock() {
  const days = [];
  const start = new Date(); start.setUTCDate(start.getUTCDate() - 364);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 365; i++) {
    const d = new Date(start); d.setUTCDate(start.getUTCDate() + i);
    const wk = d.getUTCDay() % 6 === 0;
    const r = rnd();
    const count = r < (wk ? 0.65 : 0.3) ? 0 : Math.floor(rnd() * (wk ? 4 : 12)) + 1;
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  return {
    source: 'MOCK',
    login: 'chipsii',
    name: 'Hasib Hossain',
    followers: 24, issues: 11, prs: 63, repoCount: 21, stars: 17, commits: 812,
    contributions: days.reduce((s, d) => s + d.count, 0),
    days,
    streak: streaks(days),
    repos: [{
      stargazerCount: 17,
      languages: { edges: [
        { size: 520000, node: { name: 'PHP', color: '#4F5D95' } },
        { size: 310000, node: { name: 'JavaScript', color: '#f1e05a' } },
        { size: 240000, node: { name: 'Vue', color: '#41b883' } },
        { size: 170000, node: { name: 'TypeScript', color: '#3178c6' } },
        { size: 90000, node: { name: 'Blade', color: '#f7523f' } },
        { size: 40000, node: { name: 'CSS', color: '#563d7c' } },
      ] },
    }],
    hasCalendar: true,
  };
}

export async function loadData({ excludeLangs = [] } = {}) {
  let d;
  if (process.env.MOCK === '1') d = mock();
  else if (TOKEN) {
    try { d = await gql(); }
    catch (e) { console.error('GraphQL failed, falling back to REST:', e.message); d = await rest(); }
  } else d = await rest();
  d.langs = langsFrom(d.repos, excludeLangs);
  return d;
}

// Made-up gameplay formula applied to real numbers (not a GitHub metric).
export function hunter(d) {
  const score = d.commits * 1 + d.prs * 6 + d.stars * 10 + d.followers * 8 + d.repoCount * 4 + d.issues * 2;
  // level n needs 60 * n^1.5 score; invert and find progress inside the level
  const lvl = (s) => Math.max(1, Math.floor(Math.pow(s / 60, 1 / 1.5)));
  const level = lvl(score);
  const floor = 60 * Math.pow(level, 1.5);
  const next = 60 * Math.pow(level + 1, 1.5);
  const progress = Math.min(1, Math.max(0, (score - floor) / (next - floor)));
  return { score, level, progress };
}
