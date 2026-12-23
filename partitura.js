/* Cuatro Voces — dibujo de la partitura (pantalla, video y PDF usan el mismo trazo).
   Todas las medidas están en "espacios" de pentagrama. */
(function (root) {
'use strict';
const G = root.GLIFOS, VOCES = ['S', 'A', 'T', 'B'], NOMBRE = { S: 'Soprano', A: 'Contralto', T: 'Tenor', B: 'Bajo', all: 'Todas las voces' };
const CLEF = { S: 'G', A: 'G', T: 'F', B: 'F' }, BOT = { G: 30, F: 18 };
const SH = [3, 0, 4, 1, 5, 2, 6], FL = [6, 2, 5, 1, 4, 0, 3], SEMI = [0, 2, 4, 5, 7, 9, 11];
const keyAlt = (s, f) => f > 0 ? (SH.indexOf(s) < f ? 1 : 0) : f < 0 ? (FL.indexOf(s) < -f ? -1 : 0) : 0;
const mod = (a, n) => ((a % n) + n) % n;
const LY = 1.95; // tamaño de la letra

const tw = (s, z) => { let w = 0; for (const c of s) w += (G.t[c] || G.t['n'])[0]; return w * z; };

/* ---------- cambiar de tono ---------- */
function transponer(song, n) {
  if (!n) return song;
  // elegir la armadura más sencilla para el nuevo tono
  let best = null; for (let f = -6; f <= 6; f++) { const semis = mod(f * 7 - song.fifths * 7, 12); if (semis === mod(n, 12) && (!best || Math.abs(f) < Math.abs(best))) { best = f; if (best === 0) break; } }
  const f = best === null ? 0 : best, steps = mod((f - song.fifths) * 4, 7);          // letras que sube
  const semUp = mod(n, 12), oct = Math.round((n - semUp) / 12);
  let dd = steps + 7 * oct; if (steps === 0 && semUp > 6) dd += 7; if (steps === 6 && semUp < 6) dd -= 7;
  const out = { ...song, fifths: f, voices: {} };
  for (const v of VOCES) out.voices[v] = song.voices[v].map(k => {
    if (k.r) return k; const p = k.p + n; let dia = k.dia + dd, alt = p - (12 * (Math.floor(dia / 7) + 1) + SEMI[mod(dia, 7)]);
    if (alt > 2) { dia++; alt = p - (12 * (Math.floor(dia / 7) + 1) + SEMI[mod(dia, 7)]); } if (alt < -2) { dia--; alt = p - (12 * (Math.floor(dia / 7) + 1) + SEMI[mod(dia, 7)]); }
    return { ...k, p, dia, alt };
  });
  return out;
}
const TONOS = { '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#' };
const nombreNota = k => k.r ? 'Silencio' : 'CDEFGAB'[mod(k.dia, 7)] + ({ '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' }[k.alt] || '') + Math.floor(k.dia / 7);

const figura = d => { // duración -> cabeza, corchetes, puntillo
  for (const [b, h, f] of [[4, 'h0', 0], [2, 'h1', 0], [1, 'h2', 0], [.5, 'h2', 1], [.25, 'h2', 2]]) for (const [q, m] of [[0, 1], [1, 1.5], [2, 1.75]]) if (Math.abs(d - b * m) < 1e-4) return { h, f, dots: q, b };
  return d >= 4 ? { h: 'h0', f: 0, dots: 0, b: 4 } : d >= 2 ? { h: 'h1', f: 0, dots: 0, b: 2 } : { h: 'h2', f: d < 1 ? 1 : 0, dots: 0, b: d < 1 ? .5 : 1 };
};

/* ---------- componer renglones ---------- */
function componer(song, o) {
  const all = o.voice === 'all', V = all ? VOCES.filter(v => song.voices[v].length) : [o.voice], W = o.width;
  const nv = song.verses || 0, verses = !nv ? [] : o.verse === 'all' ? [...Array(nv).keys()] : [Math.min(o.verse, nv - 1)];
  const staves = all ? [['G', V.filter(v => 'SA'.includes(v))], ['F', V.filter(v => 'TB'.includes(v))]].filter(s => s[1].length) : [[CLEF[o.voice], V]];
  const nAcc = Math.abs(song.fifths), headW = 3.9 + nAcc * 1.0 + (nAcc ? .5 : 0), timeW = 2.6;
  const lead = verses.length > 1 ? 1.6 : 0;

  // columnas por compás
  const N = {}; V.forEach(v => { N[v] = song.voices[v].map((k, i) => ({ ...k, v, i })); });
  const lyr = {}; // sílabas por tiempo (cualquier voz sirve en la vista completa)
  const fuente = all ? VOCES : [o.voice];
  for (const v of fuente) for (const k of song.voices[v]) if (k.l) { const q = lyr[k.t.toFixed(4)] = lyr[k.t.toFixed(4)] || []; k.l.forEach((s, i) => { if (s && !q[i]) q[i] = s; }); }
  const M = song.measures.map((m, mi) => {
    const T = {}; V.forEach(v => N[v].forEach(k => { if (k.m === mi) { const key = k.t.toFixed(4); (T[key] = T[key] || { t: k.t, n: [] }).n.push(k); } }));
    const cols = Object.values(T).sort((a, b) => a.t - b.t), st = {}; staves.forEach((_, i) => st[i] = {});
    for (const c of cols) {
      c.w = 1.2; c.al = 0; c.l = verses.map(q => (lyr[c.t.toFixed(4)] || [])[q] || null);
      staves.forEach(([cl, vs], si) => {
        const ns = c.n.filter(k => vs.includes(k.v));
        ns.forEach(k => { k.si = si; k.cl = cl; k.f = figura(k.d); if (k.r) return; k.pos = k.dia - BOT[cl]; const prev = k.dia in st[si] ? st[si][k.dia] : keyAlt(mod(k.dia, 7), song.fifths); const tied = N[k.v][k.i - 1]?.tie; if (prev !== k.alt && !tied) { k.ac = { '-2': 'dflat', '-1': 'flat', 0: 'nat', 1: 'sharp', 2: 'dsharp' }[k.alt]; st[si][k.dia] = k.alt; } });
        const [a, b] = [ns.find(k => 'ST'.includes(k.v) && !k.r), ns.find(k => 'AB'.includes(k.v) && !k.r)];
        if (all && a && b) { const d = a.pos - b.pos; if (d <= 1 && !(d === 0 && a.f.h === b.f.h && a.f.dots === b.f.dots)) { b.dx = d === 0 || d === 1 ? 1.22 : 1.35; c.w = 2.6; } else if (d === 0) b.uni = true; }
        const ac = ns.filter(k => k.ac).sort((a, b) => b.pos - a.pos); ac.forEach((k, i) => { k.ax = 1.15 + (i && ac[i-1].pos - k.pos < 6 ? 1.05 : 0); c.al = Math.max(c.al, k.ax + .1); });
        if (ns.some(k => k.f && k.f.dots)) c.w = Math.max(c.w, 2.0 + (ns.some(k => k.dx) ? 1.2 : 0)); if (ns.some(k => k.f && k.f.f && !k.b)) c.w = Math.max(c.w, 2.1);
      });
    }
    return { mi, m, cols };
  }).filter(m => m.cols.length);
  // posiciones naturales
  const gap = tw(' ', LY) + .35, spW = d => 1.8 + .95 * Math.log2(Math.max(d, .25) / .25);
  for (const q of M) {
    let x = 1.0, right = verses.map(() => 0); const cs = q.cols;
    cs.forEach((c, i) => {
      if (i) { const p = cs[i-1]; x = Math.max(p.x + spW(c.t - p.t), p.x + p.w + c.al + .35); } else x = 1.0 + c.al;
      c.l.forEach((s, r) => { if (!s) return; const w = tw(s.s, LY), left = x + .59 - w / 2, need = right[r]; if (left < need) x += need - left; });
      c.x = x; c.l.forEach((s, r) => { if (s) right[r] = x + .59 + tw(s.s, LY) / 2 + (s.h ? .95 : gap); });
    });
    const L = cs[cs.length-1], end = q.m.t + q.m.d; q.w = Math.max(L.x + spW(end - L.t) * .9, L.x + L.w + .8, ...right.map(r => r - .1));
  }
  // repartir compases en renglones
  const avail = i => W - headW - lead - (i === 0 ? timeW : 0), n = M.length, best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(0); best[0] = 0;
  for (let e = 1; e <= n; e++) for (let s = e - 1, w = 0; s >= 0; s--) { w += M[s].w; const a = avail(s), r = w / a; if (r > 1 && s < e - 1) break; let c = r > 1 ? 50 + r : (1 - r) ** 2 * (e === n ? .6 : 1) * 4 + .12; if (o.maxMeasures && e - s > o.maxMeasures) break; if (e === 1 && n > 1 && song.measures[0].pickup) c += 4; c += best[s]; if (c < best[e]) { best[e] = c; from[e] = s; } }
  const cuts = []; for (let e = n; e > 0; e = from[e]) cuts.unshift([from[e], e]);

  const pick = song.measures[0].pickup ? 0 : 1;
  const systems = cuts.map(([s, e], si) => {
    const ms = M.slice(s, e), P = [], notes = [], colsOut = [], x0 = headW + lead + (si === 0 ? timeW : 0), nat = ms.reduce((a, m) => a + m.w, 0);
    let k = (W - x0) / nat; if (e === n && k > 1.45) k = 1.25; const endX = x0 + nat * k;
    let mx = x0; for (const m of ms) { m.x = mx; m.cols.forEach(c => { c.X = mx + c.x * k + (k > 1 ? 0 : 0); }); mx += m.w * k; m.xe = mx; }
    // alturas
    const all_ = ms.flatMap(m => m.cols.flatMap(c => c.n.filter(q => !q.r).map(q => ({ ...q, X: c.X }))));
    const lo = si2 => Math.min(-2, ...all_.filter(q => q.si === si2).map(q => q.pos - ('AB'.includes(q.v) || !all && q.pos >= 4 ? 7 : 0))), hi = si2 => Math.max(10, ...all_.filter(q => q.si === si2).map(q => q.pos + ('ST'.includes(q.v) && all || !all && q.pos < 4 ? 7 : 0)));
    const hasArc = v => ms.some(m => m.cols.some(c => c.n.some(q => q.v === v && (q.ss || q.se || q.tie))));
    const rowH = LY * 1.12, top = Math.max(2.4, (hi(0) - 8) / 2 + .9 + (hasArc(all ? 'S' : o.voice) ? 1.5 : 0)), yS = [top + 4]; // y de la línea inferior
    const arcA = all ? hasArc('A') : hasArc(o.voice);
    const base0 = yS[0] + Math.max(3.1, -lo(0) / 2 + 2.0 + (arcA ? (all ? 1.5 : .5) : 0)), lyBase = verses.map((_, r) => base0 + r * rowH);
    let bottom = verses.length ? lyBase[verses.length-1] + .9 : yS[0] + Math.max(1.5, -lo(0) / 2 + .8);
    if (staves.length > 1) { yS[1] = Math.max(verses.length ? lyBase[verses.length-1] + .5 : yS[0] + 1.2, yS[0] + Math.max(0, -lo(0) / 2)) + Math.max(1.6, (hi(1) - 8) / 2 + .7 + (hasArc('T') ? 1.5 : 0)) + 4; bottom = yS[1] + Math.max(1.2, -lo(1) / 2 + .8 + (hasArc('B') ? 1.4 : 0)); }
    const Y = (q) => yS[q.si] - q.pos / 2, col = v => all ? v : 'ink';
    const g = (n, x, y, c = 'ink', s = 1) => P.push({ g: n, x, y, c, s }), ln = (a, b, c, d, w, k = 'ink') => P.push({ l: [a, b, c, d], w, c: k });
    staves.forEach(([cl], i) => {
      for (let j = 0; j < 5; j++) ln(0, yS[i] - j, endX, yS[i] - j, .1, 'staff');
      g(cl, .6, cl === 'G' ? yS[i] - 1 : yS[i] - 3); const f = song.fifths, bot = BOT[cl];
      const ref = f > 0 ? [38, 35, 39, 36, 33, 37, 34] : [34, 37, 33, 36, 32, 35, 31]; // Si4 = 34
      for (let j = 0; j < nAcc; j++) g(f > 0 ? 'sharp' : 'flat', 3.6 + j * 1.0, yS[i] - (ref[j] - (cl === 'F' ? 14 : 0) - bot) / 2);
      if (si === 0) { const [a, b] = song.time, X = headW + .3, wd = s => String(s).split('').reduce((q, c) => q + G.m['d' + c][0], 0), mxw = Math.max(wd(a), wd(b)); [[a, 3], [b, 1]].forEach(([s, h]) => { let x = X + (mxw - wd(s)) / 2; for (const c of String(s)) { g('d' + c, x, yS[i] - h); x += G.m['d' + c][0]; } }); }
    });
    if (staves.length > 1) { ln(0, yS[0] - 4.05, 0, yS[1] + .05, .16); }
    const num = ms[0].mi + pick; if (si > 0) P.push({ t: String(num), x: 0, y: top - .9, z: 1.35, c: 'mute' });
    ms.forEach((m, j) => { const fin = m.mi === song.measures.length - 1; staves.forEach((_, i) => { const x = m.xe; if (fin) { ln(x - .75, yS[i] - 4, x - .75, yS[i], .16); ln(x - .25, yS[i] - 4.05, x - .25, yS[i] + .05, .5); } else ln(x, yS[i] - 4, x, yS[i], .16); }); });
    if (lead) verses.forEach((q, r) => { P.push({ t: (q + 1) + '.', x: x0 - tw((q + 1) + '. ', LY) - (si === 0 ? .2 : .2) , y: lyBase[r], z: LY, c: 'mute' }); });
    // notas
    const place = {}; V.forEach(v => place[v] = []);
    ms.forEach(m => m.cols.forEach((c, ci) => {
      const nextX = m.cols[ci+1] ? m.cols[ci+1].X : m.xe; colsOut.push({ t: c.t, x: c.X, xe: nextX });
      for (const k0 of c.n) {
        const k_ = { ...k0, X: c.X + (k0.dx || 0) }, vc = col(k_.v), id = k_.v + k_.i;
        if (k_.r) { const y = yS[k_.si] - 2 + (all ? ('ST'.includes(k_.v) ? -1.5 : 1.5) : 0), full = Math.abs(k_.d - m.m.d) < 1e-6 && c.t === m.m.t, r = full ? 'r0' : { 4: 'r0', 2: 'r1', 1: 'r2', .5: 'r3', .25: 'r4' }[k_.f.b]; if (all && c.n.some(q => q !== k0 && q.r && q.si === k_.si && q.d === k_.d && 'ST'.includes(q.v) && !'ST'.includes(k_.v))) continue; const both = all && c.n.filter(q => q.r && q.si === k_.si && q.d === k_.d).length > 1; P.push({ g: r, x: full && m.cols.length === 1 ? (m.x + m.xe) / 2 - .5 : k_.X, y: (both ? yS[k_.si] - 2 : y) - (r === 'r0' ? 1 : 0), c: both ? 'ink' : vc, s: 1, id }); if (k_.f.dots) g('dot', k_.X + 1.4, y - .5, vc); notes.push({ v: k_.v, i: k_.i, t: k_.t, d: k_.d, x: k_.X, y, r: true }); continue; }
        const y = Y(k_); k_.y = y; k_.up = all ? 'ST'.includes(k_.v) : k_.pos < 4;
        if (!k_.uni) { P.push({ g: k_.f.h, x: k_.X, y, c: vc, s: 1, id }); }
        else P.push({ g: k_.f.h, x: k_.X, y, c: vc, s: 1, id, half: 1 });
        if (k_.ac && !k_.uni) P.push({ g: k_.ac, x: c.X - k_.ax, y, c: vc, s: 1, id });
        for (let p = -2; p >= k_.pos; p -= 2) ln(k_.X - .35, yS[k_.si] - p / 2, k_.X + 1.53, yS[k_.si] - p / 2, .15, 'staff'); for (let p = 10; p <= k_.pos; p += 2) ln(k_.X - .35, yS[k_.si] - p / 2, k_.X + 1.53, yS[k_.si] - p / 2, .15, 'staff');
        for (let d = 0; d < k_.f.dots; d++) P.push({ g: 'dot', x: k_.X + 1.55 + d * .6 + (all && !k_.dx && c.n.some(q => q.dx && q.si === k_.si) ? 1.3 : 0), y: k_.pos % 2 === 0 ? y + (all && !k_.up ? .5 : -.5) : y, c: vc, s: 1, id });
        place[k_.v].push(k_); notes.push({ v: k_.v, i: k_.i, t: k_.t, d: k_.d, x: k_.X, y });
      }
    }));
    // plicas, barras y corchetes
    for (const v of V) {
      const L = place[v]; for (let i = 0; i < L.length; ) {
        let j = i + 1; if (L[i].b && L[i].f.f) while (j < L.length && L[j].b === L[i].b && L[j].f.f && L[j].m === L[i].m) j++;
        const grp = L.slice(i, j), vc = col(v); i = j;
        if (grp.length > 1) {
          const up = all ? grp[0].up : grp.reduce((a, q) => a + q.pos, 0) / grp.length < 4, s = up ? -1 : 1, sx = q => q.X + (up ? 1.18 - .06 : .06); grp.forEach(q => q.up = up);
          const a = grp[0], z = grp[grp.length-1]; let ya = a.y + s * 3.4, yz = z.y + s * 3.4; const sl = Math.max(-1, Math.min(1, (z.y - a.y) * .5)); const f = q => ya + sl * (sx(q) - sx(a)) / (sx(z) - sx(a)); let sh = 0; grp.forEach(q => { const need = q.y + s * 2.9; const d = (need - f(q)) * s; if (d > sh) sh = d; }); ya += s * sh; yz = ya + sl;
          grp.forEach(q => ln(sx(q), q.y + (up ? -.17 : .17), sx(q), f(q), .12, vc));
          const bar = (x1, x2, off) => { const h = x => ya + sl * (x - sx(a)) / (sx(z) - sx(a)) + off * -s; P.push({ poly: [[x1 - .06, h(x1)], [x2 + .06, h(x2)], [x2 + .06, h(x2) - s * .5], [x1 - .06, h(x1) - s * .5]], c: vc }); };
          bar(sx(a), sx(z), 0); grp.forEach((q, n) => { if (q.f.f > 1) { const nb = grp[n+1] && grp[n+1].f.f > 1; if (nb) bar(sx(q), sx(grp[n+1]), .75); else if (!(grp[n-1] && grp[n-1].f.f > 1)) bar(n ? sx(q) - 1.1 : sx(q), n ? sx(q) : sx(q) + 1.1, .75); } });
        } else {
          const q = grp[0]; if (q.f.h === 'h0') continue; const up = q.up, sx = q.X + (up ? 1.12 : .06); let len = 3.5; if (up && q.pos < -1) len = Math.max(3.5, (4 - q.pos) / 2); if (!up && q.pos > 9) len = (q.pos - 4) / 2;
          const ty = q.y + (up ? -len : len); ln(sx, q.y + (up ? -.17 : .17), sx, ty, .12, vc); if (q.f.f) g('f' + q.f.f + (up ? 'u' : 'd'), sx - .06, ty, vc);
        }
      }
      // ligaduras (también las que cruzan de renglón)
      const F = N[v], seen = new Set(L.map(q => q.i)), at = i => L.find(q => q.i === i);
      const arc = (a, b, tie) => { const up = all ? 'ST'.includes(v) : !(a ? a.up : b.up), s = up ? -1 : 1; const xa = a ? a.X + (tie ? 1.25 : .7) : x0 - .8, xb = b ? b.X + (tie ? -.1 : .5) : endX - .1; let ya = a ? a.y : b.y, yb = b ? b.y : a.y; const over = q => q && all && q.f.h !== 'h0' && !tie ? (q.b ? 4.0 : 0) : 0; const off = tie ? .55 : all ? .3 : .95; if (!tie && all) { const between = L.filter(q => (!a || q.i >= a.i) && (!b || q.i <= b.i)); const st = between.some(q => q.f.f || q.up === up); if (st) { const ext = q => q.y + s * 3.6; ya = a ? ext(a) : ext(b); yb = b ? ext(b) : ext(a); } } ya += s * off; yb += s * off; if (!all && !tie) { const between = L.filter(q => (!a || q.i >= a.i) && (!b || q.i <= b.i)); const lim = up ? Math.min(...between.map(q => q.y)) - .9 : Math.max(...between.map(q => q.y)) + .9; if (up) { ya = Math.min(ya, lim + .8); yb = Math.min(yb, lim + .8); } else { ya = Math.max(ya, lim - .8); yb = Math.max(yb, lim - .8); } } const h = Math.min(all ? 1.1 : 1.7, .55 + (xb - xa) * .09); if (xb > xa + .4) P.push({ sl: [xa, ya, xb, yb, s * h], c: col(v) }); };
      F.forEach((q, i) => {
        if (q.tie && F[i+1]) { const a = at(i), b = at(i + 1); if (a || b) arc(a, b, true); }
        if (q.ss) { let j = i + 1; while (j < F.length && !F[j].se && j - i < 12) j++; if (F[j] && F[j].se) { const a = at(i), b = at(j); if (a || b) arc(a, b, false); } }
      });
    }
    // letra
    const syl = []; const CC = ms.flatMap(m => m.cols);
    verses.forEach((q, r) => {
      let prev = null; CC.forEach((c, ci) => {
        const s = c.l[r]; if (!s) return; const w = tw(s.s, LY), x = c.X + .59 - w / 2;
        if (prev && prev.h) { const a = prev.x1, b = x, room = b - a, m = Math.max(1, Math.floor(room / 7)); for (let h = 0; h < m; h++) { const cx = a + room * (h + .5) / m; ln(cx - .28, lyBase[r] - .52, cx + .28, lyBase[r] - .52, .13); } }
        else if (prev) ext(prev, x - .5);
        const it = { t: s.s, x, y: lyBase[r], z: LY, c: 'ink', ly: 1, T: c.t, q }; P.push(it); prev = { x1: x + w, h: s.h, ci }; syl.push(it);
      });
      if (prev && prev.h && !(e === n)) { const cx = Math.min(endX - .4, prev.x1 + .7); ln(cx - .28, lyBase[r] - .52, cx + .28, lyBase[r] - .52, .13); }
      function ext(p, lim) { const later = CC.slice(p.ci + 1).filter(c => c.X < lim + .5 && !c.l[r]); const ok = later.filter(c => c.n.some(k => k.v === (all ? 'S' : o.voice) && !k.r)); if (ok.length) { const xe = Math.min(lim, ok[ok.length-1].X + 1.1); if (xe > p.x1 + .9) ln(p.x1 + .2, lyBase[r] + .12, xe, lyBase[r] + .12, .1); } }
    });
    return { P, notes, cols: colsOut, w: endX, h: bottom, yTop: yS[0] - 4, yBot: yS[yS.length-1], lyBot: verses.length ? lyBase[lyBase.length-1] : 0, t0: ms[0].m.t, t1: ms[ms.length-1].m.t + ms[ms.length-1].m.d, ms: ms.map(m => ({ mi: m.mi, x: m.x, xe: m.xe, t: m.m.t, d: m.m.d })), syl };
  });
  return { systems, all, V, width: W };
}

/* ---------- pintar en lienzo ---------- */
const cache = {}; const path = n => cache[n] || (cache[n] = new Path2D(G.m[n][1]));
function slur(c, [x0, y0, x1, y1, h]) { const w = x1 - x0, a = .22, t = .2 * Math.sign(h); c.moveTo(x0, y0); c.bezierCurveTo(x0 + w * a, y0 + h * 1.25 + t * .4, x1 - w * a, y1 + h * 1.25 + t * .4, x1, y1); c.bezierCurveTo(x1 - w * a, y1 + h * 1.25 - t, x0 + w * a, y0 + h * 1.25 - t, x0, y0); }
function pintar(ctx, sys, sc, C, o = {}) { // C: colores; o.t: tiempo actual para resaltar
  ctx.save(); ctx.scale(sc, sc);
  for (const p of sys.P) {
    ctx.fillStyle = ctx.strokeStyle = C[p.c] || C.ink;
    if (p.g) { ctx.save(); ctx.translate(p.x, p.y); if (p.half) { ctx.beginPath(); ctx.rect(-.2, 0, 2, 1); ctx.clip(); } ctx.fill(path(p.g)); ctx.restore(); }
    else if (p.l) { ctx.lineWidth = p.w; ctx.beginPath(); ctx.moveTo(p.l[0], p.l[1]); ctx.lineTo(p.l[2], p.l[3]); ctx.stroke(); }
    else if (p.poly) { ctx.beginPath(); p.poly.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.fill(); }
    else if (p.sl) { ctx.beginPath(); slur(ctx, p.sl); ctx.fill(); }
    else if (p.t) texto(ctx, p.t, p.x, p.y, p.z);
  }
  ctx.restore();
}
const tcache = {};
function texto(ctx, s, x, y, z) { ctx.save(); ctx.translate(x, y); ctx.scale(z, z); for (const c of s) { const k = G.t[c] || G.t[c.normalize('NFD')[0]] || G.t['?']; if (k[1]) ctx.fill(tcache[c] || (tcache[c] = new Path2D(k[1]))); ctx.translate(k[0], 0); } ctx.restore(); }

/* ---------- PDF ---------- */
const f3 = x => (Math.round(x * 1000) / 1000).toString();
function svg2pdf(d, X, Y, s) { // trazos M L H V C Q Z absolutos
  const out = [], re = /([MLHVCQZ])|(-?\d*\.?\d+(?:e-?\d+)?)/g; let m, cmd = '', a = [], cx = 0, cy = 0; const need = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4 }, P = (x, y) => f3(X + x * s) + ' ' + f3(Y - y * s);
  while ((m = re.exec(d))) {
    if (m[1]) { cmd = m[1]; a = []; if (cmd === 'Z') out.push('h'); continue; }
    a.push(+m[2]); if (a.length < need[cmd]) continue;
    if (cmd === 'M') { out.push(P(a[0], a[1]) + ' m'); [cx, cy] = a; cmd = 'L'; } else if (cmd === 'L') { out.push(P(a[0], a[1]) + ' l'); [cx, cy] = a; } else if (cmd === 'H') { cx = a[0]; out.push(P(cx, cy) + ' l'); } else if (cmd === 'V') { cy = a[0]; out.push(P(cx, cy) + ' l'); }
    else if (cmd === 'C') { out.push(P(a[0], a[1]) + ' ' + P(a[2], a[3]) + ' ' + P(a[4], a[5]) + ' c'); cx = a[4]; cy = a[5]; }
    else if (cmd === 'Q') { const [x1, y1, x, y] = a; out.push(P(cx + 2/3*(x1-cx), cy + 2/3*(y1-cy)) + ' ' + P(x + 2/3*(x1-x), y + 2/3*(y1-y)) + ' ' + P(x, y) + ' c'); cx = x; cy = y; } a = [];
  }
  return out.join('\n');
}
function crearPDF(song, voice) {
  const W = 612, H = 792, mg = 46, all = voice === 'all';
  let sp = all ? 5.6 : 6.6, L, pages; const rgb = { ink: '0 0 0', staff: '.25 .25 .25', mute: '.35 .35 .35', S: '0 0 0', A: '0 0 0', T: '0 0 0', B: '0 0 0' };
  const fit = () => { L = componer(song, { voice, verse: 'all', width: (W - 2 * mg) / sp }); pages = [[]]; let y = 118; L.systems.forEach(s => { const h = s.h * sp + (all ? 10 : 7); if (y + h > H - 48 && pages[pages.length-1].length) { pages.push([]); y = 48; } pages[pages.length-1].push([s, y]); y += h; }); };
  fit(); for (let z = sp; pages.length > 1 && pages[pages.length-1].length <= 2 && z > sp * .8; ) { z -= .2; const keep = sp; sp = z; fit(); if (pages.length === 1) break; if (z <= keep * .8) break; }
  const txt = (s, x, y, z, al, c = '0 0 0') => { const w = tw(s, z); let X = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x; const o = [c + ' rg']; for (const ch of s) { const k = G.t[ch] || G.t[ch.normalize('NFD')[0]] || G.t['?']; if (k[1]) o.push(svg2pdf(k[1], X, H - y, z), 'f'); X += k[0] * z; } return o.join('\n'); };
  const cont = pages.map((pg, pi) => {
    const o = []; if (!pi) { let z = 23; while (tw(song.title, z) > W - 2 * mg) z--; o.push(txt(song.title, W / 2, 58, z, 'c'), txt(all ? 'Soprano, contralto, tenor y bajo' : NOMBRE[voice], W / 2, 77, 13, 'c', '.3 .3 .3')); if (song.author) o.push(txt(song.author, mg, 99, 9.5, 'l', '.3 .3 .3')); if (song.composer) o.push(txt(song.composer, W - mg, 99, 9.5, 'r', '.3 .3 .3')); }
    else o.push(txt(song.title + ', ' + NOMBRE[voice].toLowerCase(), mg, 36, 9.5, 'l', '.3 .3 .3'));
    o.push(txt(String(pi + 1) + ' de ' + pages.length, W / 2, H - 24, 9, 'c', '.4 .4 .4'));
    for (const [s, y] of pg) for (const p of s.P) {
      const X = x => mg + x * sp, Y = v => H - (y + v * sp), c = rgb[p.c] || rgb.ink;
      if (p.g) { if (!p.half) o.push(c + ' rg', svg2pdf(G.m[p.g][1], X(p.x), Y(p.y), sp), 'f'); }
      else if (p.l) o.push(c + ' RG', f3(p.w * sp) + ' w', f3(X(p.l[0])) + ' ' + f3(Y(p.l[1])) + ' m ' + f3(X(p.l[2])) + ' ' + f3(Y(p.l[3])) + ' l S');
      else if (p.poly) o.push(c + ' rg', p.poly.map((q, i) => f3(X(q[0])) + ' ' + f3(Y(q[1])) + (i ? ' l' : ' m')).join(' ') + ' h f');
      else if (p.sl) { const pts = []; const pen = { moveTo: (a, b) => pts.push(f3(X(a)) + ' ' + f3(Y(b)) + ' m'), bezierCurveTo: (a, b, d, e, f, g) => pts.push([a, d, f].map((q, i) => f3(X(q)) + ' ' + f3(Y([b, e, g][i]))).join(' ') + ' c') }; slur(pen, p.sl); o.push(c + ' rg', pts.join('\n'), 'f'); }
      else if (p.t) o.push(txt(p.t, X(p.x), y + p.y * sp, p.z * sp, 'l', c));
    }
    return o.join('\n');
  });
  const obj = []; const add = s => obj.push(s); const esc = s => 'FEFF' + [...s].map(c => c.codePointAt(0) > 0xFFFF ? '' : c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('<< /Type /Pages /Count ' + cont.length + ' /Kids [' + cont.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] >>'); add('<< /Title <' + esc(song.title + ' - ' + NOMBRE[voice]) + '> /Producer (Cuatro Voces) >>');
  cont.forEach((c, i) => { add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << >> /Contents ' + (5 + i * 2) + ' 0 R >>'); add('<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream'); });
  let s = '%PDF-1.4\n', off = []; obj.forEach((b, i) => { off.push(s.length); s += (i + 1) + ' 0 obj\n' + b + '\nendobj\n'; }); const xr = s.length;
  s += 'xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n' + off.map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xr + '\n%%EOF';
  return new Blob([s], { type: 'application/pdf' });
}
root.Partitura = { componer, pintar, texto, tw, transponer, crearPDF, figura, nombreNota, keyAlt, TONOS, VOCES, NOMBRE };
})(window);
