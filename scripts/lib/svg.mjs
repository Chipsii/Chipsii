// Shared toolkit for the Bloodborne-style SVGs.
// Everything is plain SVG + CSS keyframes + SMIL, no scripts, so it animates
// when GitHub shows the file through an <img> tag.
// All artwork is original geometric shapes (no game assets).

export const C = {
  bg0: '#050408',
  bg1: '#0c0710',
  bg2: '#1a0810',
  blood: '#b3121f',
  bloodHi: '#e11d2e',
  bloodDeep: '#5c0a12',
  ember: '#ff7a1a',
  gold: '#d9a441',
  goldHi: '#f3d27a',
  bone: '#e8dcc8',
  fog: '#aeb6c9',
  steel: '#6f7b96',
  dim: '#8b8497',
  night: '#050306',
};

export const FONT_SERIF = "Georgia, 'Times New Roman', 'DejaVu Serif', serif";
export const FONT_MONO = "'Courier New', Consolas, 'DejaVu Sans Mono', monospace";

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => (Math.round(n * 100) / 100).toString();
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export class Scene {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.css = [
      '.fl{animation:flicker 2.6s ease-in-out infinite}',
      '.tw{animation:twinkle 3.2s ease-in-out infinite}',
      '.bl{animation:blink 1.8s ease-in-out infinite}',
      '.pl{animation:pulse 3.4s ease-in-out infinite}',
      '.gw{animation:softglow 3.4s ease-in-out infinite}',
      '@keyframes softglow{0%,100%{opacity:.05}50%{opacity:.24}}',
      '.fb{transform-box:fill-box;transform-origin:center}',
      '@keyframes flicker{0%,100%{opacity:.55}18%{opacity:1}36%{opacity:.4}54%{opacity:.95}76%{opacity:.6}}',
      '@keyframes twinkle{0%,100%{opacity:.2}50%{opacity:1}}',
      '@keyframes blink{0%,50%{opacity:1}65%,85%{opacity:.16}100%{opacity:1}}',
      '@keyframes pulse{0%,100%{opacity:.45}50%{opacity:1}}',
      '@keyframes bob{from{transform:translateY(-9px)}to{transform:translateY(9px)}}',
      '@keyframes bobBig{from{transform:translateY(-22px)}to{transform:translateY(16px)}}',
      `@keyframes flyR{from{transform:translateX(-90px)}to{transform:translateX(${w + 90}px)}}`,
      `@keyframes flyL{from{transform:translateX(${w + 90}px)}to{transform:translateX(-90px)}}`,
      '@keyframes swayA{from{transform:translateX(-110px)}to{transform:translateX(110px)}}',
      '@keyframes swayB{from{transform:translateX(90px)}to{transform:translateX(-130px)}}',
      '@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}',
    ];
    this.defs = [];
    this.body = [];
    this.n = 0;
    this.gradsDone = new Set();
  }

  id(prefix) {
    return `${prefix}${this.n++}`;
  }
  add(s) {
    this.body.push(s);
  }
  def(s) {
    this.defs.push(s);
  }
  style(s) {
    this.css.push(s);
  }

  // Wrap everything added by fn() in a clip-path group (used for per-card atmosphere).
  clipped(clipId, fn) {
    const i = this.body.length;
    fn();
    const inner = this.body.splice(i).join('');
    this.add(`<g clip-path="url(#${clipId})">${inner}</g>`);
  }

  background(stops = [[0, C.bg0], [0.6, C.bg1], [1, C.bg2]]) {
    const id = this.id('bg');
    this.def(
      `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops
        .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)
        .join('')}</linearGradient>`
    );
    this.add(`<rect width="${this.w}" height="${this.h}" fill="url(#${id})"/>`);
  }

  vignette(strength = 0.62) {
    const id = this.id('vg');
    this.def(
      `<radialGradient id="${id}" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${strength}"/></radialGradient>`
    );
    this.add(`<rect width="${this.w}" height="${this.h}" fill="url(#${id})"/>`);
  }

  stars(count, seed, yMax) {
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < count; i++) {
      const x = r() * this.w, y = r() * yMax, rad = 0.5 + r() * 1.1;
      s += `<circle class="tw" cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="${r() > 0.8 ? '#ffb3a8' : '#dcd6ee'}" style="animation-delay:-${f(r() * 3.2)}s;animation-duration:${f(2 + r() * 3)}s"/>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Slow drifting banks of fog. Region is x,y,w,h.
  fog(x, y, w, h, { layers = 3, seed = 3, opacity = 0.22, color = C.fog } = {}) {
    const gid = this.id('fg');
    this.def(
      `<radialGradient id="${gid}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/><stop offset=".6" stop-color="${color}" stop-opacity="${f(opacity * 0.4)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
    );
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < layers; i++) {
      const cx = x + r() * w, cy = y + h * (0.25 + r() * 0.6);
      const rx = w * (0.28 + r() * 0.22), ry = h * (0.28 + r() * 0.3);
      const dur = 14 + r() * 16;
      const anim = i % 2 ? 'swayB' : 'swayA';
      s += `<g style="animation:${anim} ${f(dur)}s ease-in-out infinite alternate;animation-delay:-${f(r() * dur)}s"><ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${gid})"/></g>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Falling ash (dir 'down') or rising embers (dir 'up') inside the region.
  ash(x, y, w, h, { count = 20, seed = 5, dir = 'down', embers = false } = {}) {
    const k = this.id('ak');
    const r = rng(seed);
    const dx = dir === 'down' ? 34 : -26;
    const y0 = dir === 'down' ? 0 : h;
    const y1 = dir === 'down' ? h : 0;
    for (const side of ['l', 'r']) {
      const sx = side === 'l' ? -dx : dx;
      this.style(
        `@keyframes ${k}${side}{0%{transform:translate(0,${f(y0)}px);opacity:0}10%{opacity:.9}82%{opacity:.8}100%{transform:translate(${sx}px,${f(y1)}px);opacity:0}}`
      );
    }
    let s = '';
    for (let i = 0; i < count; i++) {
      const cx = x + r() * w;
      const rad = embers ? 0.8 + r() * 1.5 : 0.7 + r() * 1.5;
      const dur = (embers ? 5 : 8) + r() * (embers ? 6 : 9);
      const hot = embers || r() > 0.82;
      const col = hot ? (r() > 0.5 ? C.ember : '#ffb347') : '#cfc6bd';
      s += `<g style="animation:${k}${r() > 0.5 ? 'l' : 'r'} ${f(dur)}s linear infinite;animation-delay:-${f(r() * dur)}s"><circle cx="${f(cx)}" cy="${f(y)}" r="${f(rad)}" fill="${col}"/></g>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Blood moon at cx,cy with radius r. Drifting cloud streaks pass over it.
  moon(cx, cy, r) {
    const halo = this.id('mh'), disc = this.id('md'), clip = this.id('mc');
    this.def(
      `<radialGradient id="${halo}"><stop offset=".35" stop-color="#c0202c" stop-opacity=".55"/><stop offset="1" stop-color="#c0202c" stop-opacity="0"/></radialGradient>` +
        `<radialGradient id="${disc}" cx="40%" cy="38%" r="75%"><stop offset="0" stop-color="#e0484c"/><stop offset=".55" stop-color="#b3121f"/><stop offset="1" stop-color="#5c0a12"/></radialGradient>` +
        `<clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`
    );
    this.add(
      `<g class="fb" style="animation:breathe 7s ease-in-out infinite"><circle cx="${cx}" cy="${cy}" r="${f(r * 2.1)}" fill="url(#${halo})"/></g>` +
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${disc})"/>` +
        `<g clip-path="url(#${clip})">` +
        `<circle cx="${cx - r * 0.35}" cy="${cy - r * 0.2}" r="${f(r * 0.17)}" fill="#7a0e18" opacity=".55"/>` +
        `<circle cx="${cx + r * 0.3}" cy="${cy + r * 0.28}" r="${f(r * 0.24)}" fill="#7a0e18" opacity=".45"/>` +
        `<circle cx="${cx + r * 0.05}" cy="${cy - r * 0.45}" r="${f(r * 0.1)}" fill="#7a0e18" opacity=".5"/>` +
        `<g style="animation:swayA 17s ease-in-out infinite alternate"><ellipse cx="${cx}" cy="${cy - r * 0.2}" rx="${f(r * 1.1)}" ry="${f(r * 0.09)}" fill="#12060c" opacity=".55"/></g>` +
        `<g style="animation:swayB 23s ease-in-out infinite alternate"><ellipse cx="${cx}" cy="${cy + r * 0.38}" rx="${f(r * 1.3)}" ry="${f(r * 0.12)}" fill="#12060c" opacity=".5"/></g>` +
        `</g>`
    );
  }

  // Dark storm clouds slowly crossing the sky.
  clouds(y, h, { count = 4, seed = 11, opacity = 0.7 } = {}) {
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < count; i++) {
      const cx = r() * this.w, cy = y + r() * h;
      const dur = 40 + r() * 40;
      const anim = i % 2 ? 'swayB' : 'swayA';
      s += `<g style="animation:${anim} ${f(dur)}s ease-in-out infinite alternate;animation-delay:-${f(r() * dur)}s">`;
      for (let j = 0; j < 3; j++) {
        s += `<ellipse cx="${f(cx + (j - 1) * 55 + r() * 20)}" cy="${f(cy + r() * 10)}" rx="${f(80 + r() * 60)}" ry="${f(12 + r() * 10)}" fill="#0f0912" opacity="${f(opacity)}"/>`;
      }
      s += '</g>';
    }
    this.add(`<g>${s}</g>`);
  }

  // A forked lightning strike with a screen flash, timed by dur/delay.
  lightning(x, y0, y1, { seed = 2, dur = 9, delay = 0, flash = 0.22, w = this.w, h = this.h } = {}) {
    const r = rng(seed);
    const k = this.id('lt');
    this.style(
      `@keyframes ${k}b{0%,56%,100%{opacity:0}57%{opacity:1}58.5%{opacity:.12}60%{opacity:1}63%{opacity:.35}66%{opacity:0}}` +
        `@keyframes ${k}f{0%,56%,100%{opacity:0}57%{opacity:${flash}}58.5%{opacity:.02}60%{opacity:${f(flash * 0.8)}}66%{opacity:0}}`
    );
    const pts = [[x, y0]];
    const steps = 9;
    let cx = x;
    for (let i = 1; i <= steps; i++) {
      cx += (r() - 0.5) * 34;
      pts.push([cx, y0 + ((y1 - y0) * i) / steps]);
    }
    const line = (arr) => arr.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])},${f(p[1])}`).join('');
    const fork = [pts[4]];
    let fx = pts[4][0], fy = pts[4][1];
    for (let i = 0; i < 4; i++) {
      fx += 10 + r() * 14;
      fy += 12 + r() * 10;
      fork.push([fx, fy]);
    }
    const d = line(pts) + line(fork);
    const anim = `animation-duration:${dur}s;animation-delay:-${f(dur - delay)}s;animation-iteration-count:infinite;animation-timing-function:linear`;
    this.add(
      `<rect width="${w}" height="${h}" fill="#a9b7ff" opacity="0" style="animation-name:${k}f;${anim}"/>` +
        `<g opacity="0" style="animation-name:${k}b;${anim}"><path d="${d}" fill="none" stroke="#7f93ff" stroke-width="7" stroke-linejoin="round" opacity=".35"/><path d="${d}" fill="none" stroke="#f4f6ff" stroke-width="1.8" stroke-linejoin="round"/></g>`
    );
  }

  // Bats: SMIL-flapping wings, CSS flight path, bobbing altitude.
  bats(count, { yMin = 40, yMax = 160, seed = 8, scaleMin = 0.7, scaleMax = 1.3 } = {}) {
    const r = rng(seed);
    const up = 'M0,-1 C-5,-12 -16,-14 -26,-7 C-21,-6 -19,-2 -16,0 C-13,-3 -9,-2 -6,1 C-4,0 -2,0 0,1 Z';
    const dn = 'M0,-1 C-5,3 -14,10 -24,12 C-20,7 -19,5 -16,3 C-13,3 -9,3 -6,3 C-4,2 -2,2 0,1 Z';
    let s = '';
    for (let i = 0; i < count; i++) {
      const dur = 11 + r() * 12;
      const dir = r() > 0.5 ? 'flyR' : 'flyL';
      const sc = scaleMin + r() * (scaleMax - scaleMin);
      const y = yMin + r() * (yMax - yMin);
      const flap = 0.38 + r() * 0.25;
      const wing = `<animate attributeName="d" dur="${f(flap)}s" repeatCount="indefinite" values="${up};${dn};${up}"/>`;
      s +=
        `<g style="animation:${dir} ${f(dur)}s linear infinite;animation-delay:-${f(r() * dur)}s">` +
        `<g style="animation:bob ${f(1.2 + r() * 1.4)}s ease-in-out infinite alternate">` +
        `<g transform="translate(0,${f(y)}) scale(${f(sc * (dir === 'flyL' ? -1 : 1))},${f(sc)})" fill="${C.night}">` +
        `<path d="${up}">${wing}</path><g transform="scale(-1,1)"><path d="${up}">${wing}</path></g>` +
        `<ellipse rx="3.2" ry="5"/><path d="M-2,-4 L-3.6,-8.5 L-0.4,-5.6Z M2,-4 L3.6,-8.5 L0.4,-5.6Z"/>` +
        `</g></g></g>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Crows: stroke-only V shapes that flap.
  crows(count, { yMin = 30, yMax = 120, seed = 21 } = {}) {
    const r = rng(seed);
    const up = 'M-13,0 Q-6,-8 0,0 Q6,-8 13,0';
    const dn = 'M-13,-1 Q-6,6 0,0 Q6,6 13,-1';
    let s = '';
    for (let i = 0; i < count; i++) {
      const dur = 22 + r() * 16;
      const dir = r() > 0.5 ? 'flyR' : 'flyL';
      const sc = 0.8 + r() * 0.9;
      const y = yMin + r() * (yMax - yMin);
      const flap = 0.9 + r() * 0.6;
      s +=
        `<g style="animation:${dir} ${f(dur)}s linear infinite;animation-delay:-${f(r() * dur)}s">` +
        `<g style="animation:bobBig ${f(5 + r() * 4)}s ease-in-out infinite alternate">` +
        `<g transform="translate(0,${f(y)}) scale(${f(sc)})"><path d="${up}" fill="none" stroke="${C.night}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><animate attributeName="d" dur="${f(flap)}s" repeatCount="indefinite" values="${up};${dn};${up}"/></path></g>` +
        `</g></g>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Gothic skyline silhouette. maxAt(x) -> {h, needle} limits so text stays clear.
  skyline({ base, seed, color, hMin = 30, hMax = 90, needleMax = 60, windows = 0.35, maxAt = null, opacity = 1, x0 = 0, x1 = this.w }) {
    const r = rng(seed);
    let d = '';
    const lights = [];
    let x = x0;
    while (x < x1) {
      const bw = 22 + r() * 40;
      const lim = maxAt ? maxAt(x) : { h: hMax, needle: needleMax };
      const bh = Math.min(lim.h, hMin + r() * (hMax - hMin));
      const needleH = Math.min(lim.needle, 22 + r() * needleMax);
      const top = base - bh;
      const kind = r();
      const cx = x + bw / 2;
      if (kind < 0.4) {
        const roof = bw * 0.55;
        d += `M${f(x)},${base}L${f(x)},${f(top)}L${f(cx)},${f(top - roof)}L${f(x + bw)},${f(top)}L${f(x + bw)},${base}Z`;
      } else if (kind < 0.68) {
        d += `M${f(x)},${base}L${f(x)},${f(top)}L${f(cx - bw * 0.17)},${f(top)}L${f(cx)},${f(top - needleH)}L${f(cx + bw * 0.17)},${f(top)}L${f(x + bw)},${f(top)}L${f(x + bw)},${base}Z`;
        d += `M${f(x - 1)},${f(top)}L${f(x + 3)},${f(top - 12)}L${f(x + 6)},${f(top)}Z M${f(x + bw - 6)},${f(top)}L${f(x + bw - 3)},${f(top - 12)}L${f(x + bw + 1)},${f(top)}Z`;
      } else if (kind < 0.8) {
        let z = `M${f(x)},${base}L${f(x)},${f(top)}`;
        const n = Math.max(3, Math.floor(bw / 7));
        for (let i = 0; i < n; i++) {
          const sx = x + (bw * i) / n, ex = x + (bw * (i + 1)) / n;
          z += `L${f(sx)},${f(top - 6)}L${f((sx + ex) / 2 - 0.5)},${f(top - 6)}L${f((sx + ex) / 2 - 0.5)},${f(top)}L${f(ex)},${f(top)}`;
        }
        d += z + `L${f(x + bw)},${base}Z`;
      } else {
        d += `M${f(x)},${base}L${f(x)},${f(top)}L${f(x + bw * 0.25)},${f(top)}L${f(x + bw * 0.25 + 3)},${f(top - needleH)}L${f(x + bw * 0.5)},${f(top)}L${f(x + bw * 0.5 + 3)},${f(top)}L${f(x + bw * 0.75)},${f(top - needleH * 0.8)}L${f(x + bw)},${f(top)}L${f(x + bw)},${base}Z`;
      }
      if (windows && r() < windows && bh > 36) {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          lights.push({ x: x + 5 + r() * (bw - 11), y: top + 8 + r() * (bh - 22) });
        }
      }
      x += bw - 2 + r() * 6;
    }
    this.add(`<path d="${d}" fill="${color}" opacity="${opacity}"/>`);
    return lights;
  }

  windowsLit(lights, seed = 31) {
    const r = rng(seed);
    let s = '';
    for (const l of lights) {
      const dur = 1.8 + r() * 3;
      s += `<rect class="fl" x="${f(l.x)}" y="${f(l.y)}" width="3" height="5" fill="#ffb347" style="animation-delay:-${f(r() * 3)}s;animation-duration:${f(dur)}s"/>`;
    }
    this.add(`<g>${s}</g>`);
  }

  // Street lamp with a flickering flame and halo.
  lamp(x, base, height = 34) {
    const g = this.id('lg');
    this.def(`<radialGradient id="${g}"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>`);
    const top = base - height;
    this.add(
      `<path d="M${x - 1},${base}L${x - 1},${top + 6}L${x - 5},${top + 6}L${x - 5},${top - 2}L${x + 5},${top - 2}L${x + 5},${top + 6}L${x + 1},${top + 6}L${x + 1},${base}Z" fill="${C.night}"/>` +
        `<circle class="fl fb" cx="${x}" cy="${top + 2}" r="15" fill="url(#${g})" style="animation-duration:2.1s"/>` +
        `<path class="fl fb" d="M${x},${top - 1}Q${x + 3},${top + 3} ${x},${top + 6}Q${x - 3},${top + 3} ${x},${top - 1}Z" fill="#ffd27a" style="animation-duration:1.4s"/>`
    );
  }

  // Original cathedral silhouette with a pulsing rose window.
  cathedral(cx, base, w = 170, h = 120) {
    const L = cx - w / 2, R = cx + w / 2;
    const tw = w * 0.2;
    const rose = this.id('rw');
    this.def(`<radialGradient id="${rose}"><stop offset="0" stop-color="#ffd27a"/><stop offset=".5" stop-color="#e11d2e"/><stop offset="1" stop-color="#5c0a12"/></radialGradient>`);
    const top = base - h;
    let d = '';
    // nave
    d += `M${f(L + tw)},${base}L${f(L + tw)},${f(base - h * 0.55)}L${f(cx)},${f(top)}L${f(R - tw)},${f(base - h * 0.55)}L${f(R - tw)},${base}Z`;
    // towers with needles
    for (const tx of [L, R - tw]) {
      d += `M${f(tx)},${base}L${f(tx)},${f(base - h * 0.78)}L${f(tx + tw / 2)},${f(base - h * 1.12)}L${f(tx + tw)},${f(base - h * 0.78)}L${f(tx + tw)},${base}Z`;
    }
    // buttresses
    for (const side of [-1, 1]) {
      const bx = side < 0 ? L - 18 : R + 18;
      const jx = side < 0 ? L + tw : R - tw;
      d += `M${f(bx)},${base}L${f(bx)},${f(base - h * 0.3)}L${f(jx)},${f(base - h * 0.48)}L${f(jx)},${f(base - h * 0.4)}L${f(bx + side * 0)},${f(base - h * 0.2)}Z`;
    }
    this.add(`<path d="${d}" fill="${C.night}"/>`);
    const ry = base - h * 0.48;
    this.add(
      `<circle class="pl" cx="${f(cx)}" cy="${f(ry)}" r="${f(w * 0.09)}" fill="url(#${rose})"/>` +
        `<g stroke="${C.night}" stroke-width="1.2">${[0, 45, 90, 135]
          .map((a) => {
            const rad = (a * Math.PI) / 180, rr = w * 0.09;
            return `<line x1="${f(cx - Math.cos(rad) * rr)}" y1="${f(ry - Math.sin(rad) * rr)}" x2="${f(cx + Math.cos(rad) * rr)}" y2="${f(ry + Math.sin(rad) * rr)}"/>`;
          })
          .join('')}</g>`
    );
    for (const lx of [cx - w * 0.16, cx, cx + w * 0.16]) {
      this.add(`<path class="fl" d="M${f(lx - 3)},${f(base - h * 0.14)}L${f(lx - 3)},${f(base - h * 0.28)}L${f(lx)},${f(base - h * 0.34)}L${f(lx + 3)},${f(base - h * 0.28)}L${f(lx + 3)},${f(base - h * 0.14)}Z" fill="#ffb347" style="animation-delay:-${f((lx % 7) / 3)}s"/>`);
    }
  }

  // Rolling count-up number. Frames are stacked <text>; SMIL shows them in
  // sequence. Without SMIL the FINAL value shows, never a bogus 0.
  countUp(x, y, final, { decimals = 0, suffix = '', attrs = '', anchor = 'start', start = 0.1, dur = 1.6, frames = 22 } = {}) {
    const cycle = +(start + dur).toFixed(3); // plays once, then holds the final number
    const fmt = (v) => {
      const s = decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString('en-US');
      return s + suffix;
    };
    const finalN = Number(final) || 0;
    const base = `x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" ${attrs}`;
    if (finalN <= 0) return this.add(`<text ${base}>${esc(fmt(0))}</text>`);
    const N = decimals ? frames : Math.min(frames, Math.max(1, Math.round(finalN)));
    const vals = [];
    for (let i = 0; i <= N; i++) {
      const v = decimals ? Number((finalN * easeOut(i / N)).toFixed(decimals)) : Math.round(finalN * easeOut(i / N));
      if (!vals.length || vals[vals.length - 1].v !== v) vals.push({ v, t: i === 0 ? 0 : (start + (dur * i) / N) / cycle });
    }
    vals[vals.length - 1].v = decimals ? Number(finalN.toFixed(decimals)) : Math.round(finalN);
    const last = vals.length - 1;
    let s = '';
    vals.forEach((fr, k) => {
      let kt, vv;
      if (k === 0) { kt = [0, vals[1].t, 1]; vv = [1, 0, 0]; }
      else if (k === last) { kt = [0, fr.t, 1]; vv = [0, 1, 1]; }
      else { kt = [0, fr.t, vals[k + 1].t, 1]; vv = [0, 1, 0, 0]; }
      s += `<text ${base} opacity="${k === last ? 1 : 0}">${esc(fmt(fr.v))}<animate attributeName="opacity" dur="${cycle}s" fill="freeze" calcMode="discrete" keyTimes="${kt.map((t) => f(t * 1000) / 1000).join(';')}" values="${vv.join(';')}"/></text>`;
    });
    this.add(`<g>${s}</g>`);
  }

  toString(title, desc) {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" width="${this.w}" height="${this.h}" role="img" aria-labelledby="ttl dsc">` +
      `<title id="ttl">${esc(title)}</title><desc id="dsc">${esc(desc)}</desc>` +
      `<style>${this.css.join('')}</style>` +
      `<defs>${this.defs.join('')}</defs>` +
      this.body.join('') +
      `</svg>\n`
    );
  }
}
