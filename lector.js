/* Cuatro Voces — lector de partituras en PDF digital.
   Lee símbolos, líneas y texto del PDF y los convierte en notas por voz. */
(function (root) {
'use strict';
const STEP = 'CDEFGAB', SEMI = [0, 2, 4, 5, 7, 9, 11];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];

/* ---------- 1. Qué símbolo musical es cada letra de la fuente ---------- */
const SMUFL = { 0xE0A0:'h0',0xE0A2:'h0',0xE0A3:'h1',0xE0A4:'h2',0xE050:'G',0xE052:'G8',0xE062:'F',0xE064:'F',0xE260:'flat',0xE261:'nat',0xE262:'sharp',
  0xE263:'dsharp',0xE264:'dflat',0xE240:'fl1',0xE241:'fl1',0xE242:'fl2',0xE243:'fl2',0xE244:'fl3',0xE245:'fl3',0xE1E7:'dot',0xE4E3:'r0',0xE4E4:'r1',0xE4E5:'r2',
  0xE4E6:'r3',0xE4E7:'r4',0xE08A:'C',0xE08B:'cut',0xE4C0:'ferm',0xE4C1:'ferm',0xE044:'rep',0xE043:'rep' };
for (let i = 0; i < 10; i++) SMUFL[0xE080 + i] = 'd' + i;
const SONATA = { 0x77:'h0',0x57:'h0',0xFA:'h1',0xCF:'h2',0x26:'G',0x56:'G8',0x3F:'F',0x62:'flat',0x6E:'nat',0x23:'sharp',0xDC:'dsharp',0xBA:'dflat',
  0x6A:'fl1',0x4A:'fl1',0x6B:'fl2',0x4B:'fl2',0x2E:'dot',0xB7:'r0',0xEE:'r1',0xCE:'r2',0xE4:'r3',0xC5:'r4',0x63:'C',0x43:'cut',0x55:'ferm',0x75:'ferm' };
for (let i = 0; i < 10; i++) SONATA[0x30 + i] = 'd' + i;
const MAC = { 'œ':0xCF,'˙':0xFA,'∑':0xB7,'Ó':0xEE,'Œ':0xCE,'‰':0xE4,'≈':0xC5,'‹':0xDC,'∫':0xBA };
const LILY = { 'noteheads.s0':'h0','noteheads.s1':'h1','noteheads.s2':'h2','clefs.G':'G','clefs.F':'F','clefs.G_change':'G','clefs.F_change':'F',
  'accidentals.flat':'flat','accidentals.sharp':'sharp','accidentals.natural':'nat','accidentals.doublesharp':'dsharp','accidentals.flatflat':'dflat',
  'dots.dot':'dot','rests.0':'r0','rests.M1':'r0','rests.1':'r1','rests.2':'r2','rests.3':'r3','rests.4':'r4','timesig.C44':'C','timesig.C22':'cut',
  'scripts.ufermata':'ferm','scripts.dfermata':'ferm', zero:'d0',one:'d1',two:'d2',three:'d3',four:'d4',five:'d5',six:'d6',seven:'d7',eight:'d8',nine:'d9' };
const MUSIC = /Opus|Maestro|Petrucci|Sonata|Emmentaler|Feta|Bravura|Leland|Petaluma|Gootville|Gonville|Mscore|Finale|Broadway|Engraver|Leipzig|Inkpen|Helsinki|Reprise|Norfolk|Sebastian|Leipzig|Chaconne|Ash\b/i;
const NOTMUSIC = /Text|Chord|Special|Lyric|Numerics|Percussion|Fret|Figured|Roman|Serif/i;

function kindOf(font, g) {
  const name = (font.name || '').replace(/^[A-Z]{6}\+/, ''), u = g.unicode || '', c = u.charCodeAt(0) || 0;
  if (c >= 0xE000 && c < 0xF000 && SMUFL[c]) return SMUFL[c];
  if (!MUSIC.test(name) || NOTMUSIC.test(name.replace(/^Finale(Maestro)?/i, ''))) return null;
  if (/Emmentaler|Feta|Gonville/i.test(name)) {
    const d = font.differences && font.differences[g.originalCharCode];
    if (d) { if (/^flags\.[ud]\d/.test(d)) return 'fl' + (+d[7] - 2); return LILY[d] || 'x'; }
  }
  if (c >= 0xF000 && c <= 0xF0FF) return SONATA[c & 255] || 'x';
  if (MAC[u]) return SONATA[MAC[u]];
  return SONATA[c] || SONATA[g.originalCharCode] || 'x';
}

/* ---------- 2. Sacar símbolos, líneas y texto de una página ---------- */
const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];

async function extract(pdfjs, page) {
  const O = pdfjs.OPS, vp = page.getViewport({ scale: 1 }), ol = await page.getOperatorList();
  const out = { W: vp.width, H: vp.height, gl: [], ch: [], h: [], v: [], beams: [], curves: [], images: 0, imageArea: 0 };
  let i0 = 0, ctm = vp.transform.slice(), stack = [], lw = 1, font = null, size = 1, tm, tlm, lead = 0, cs = 0, ws = 0, hs = 1, rise = 0, path = [];
  const pt = (x, y) => [ctm[0]*x + ctm[2]*y + ctm[4], ctm[1]*x + ctm[3]*y + ctm[5]];
  const scl = () => Math.sqrt(Math.abs(ctm[0]*ctm[3] - ctm[1]*ctm[2]));
  const seg = (a, b, w) => {
    const dx = Math.abs(a[0]-b[0]), dy = Math.abs(a[1]-b[1]);
    if (dy < 0.35 && dx > 0.8) out.h.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y: (a[1]+b[1])/2, w });
    else if (dx < 0.35 && dy > 0.8) out.v.push({ x: (a[0]+b[0])/2, y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]), w });
    else if (w > 1.2 && dx > 3 && dy < dx) out.beams.push({ x0: Math.min(a[0],b[0]), x1: Math.max(a[0],b[0]), yl: a[0]<b[0]?a[1]:b[1], yr: a[0]<b[0]?b[1]:a[1], th: w });
  };
  const build = (ops, c) => {
    let i = 0, cur = null; path = [];
    for (const op of ops) {
      if (op === O.rectangle) { const [x, y, w, h] = c.slice(i, i += 4); path.push({ p: [pt(x,y), pt(x+w,y), pt(x+w,y+h), pt(x,y+h), pt(x,y)], c: 0 }); cur = null; }
      else if (op === O.moveTo) { cur = { p: [pt(c[i], c[i+1])], c: 0 }; path.push(cur); i += 2; }
      else if (op === O.lineTo) { if (cur) cur.p.push(pt(c[i], c[i+1])); i += 2; }
      else if (op === O.curveTo) { if (cur) { cur.p.push(pt(c[i],c[i+1]), pt(c[i+2],c[i+3]), pt(c[i+4],c[i+5])); cur.c++; } i += 6; }
      else if (op === O.curveTo2 || op === O.curveTo3) { if (cur) { cur.p.push(pt(c[i],c[i+1]), pt(c[i+2],c[i+3])); cur.c++; } i += 4; }
      else if (op === O.closePath && cur) cur.p.push(cur.p[0]);
    }
  };
  const stroke = () => { const w = lw * scl(); for (const s of path) { if (s.c) curve(s); else for (let i = 1; i < s.p.length; i++) seg(s.p[i-1], s.p[i], w); } };
  const box = p => { const xs = p.map(a => a[0]), ys = p.map(a => a[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const curve = s => {
    const [x0, y0, x1, y1] = box(s.p), w = x1 - x0, h = y1 - y0; if (w < 2.2 || h > w * 1.2 || h < 0.3) return;
    const L = s.p.reduce((a, b) => b[0] < a[0] ? b : a), R = s.p.reduce((a, b) => b[0] > a[0] ? b : a);
    const mid = s.p.filter(a => a[0] > x0 + w*.05 && a[0] < x1 - w*.05); if (!mid.length) return;
    const my = mid.reduce((a, b) => a + b[1], 0) / mid.length;
    if (!out.curves.some(k => Math.abs(k.x0-L[0]) < 1 && Math.abs(k.x1-R[0]) < 1 && Math.abs(k.y0-L[1]) < 1)) out.curves.push({ x0: L[0], y0: L[1], x1: R[0], y1: R[1], up: my < (L[1]+R[1])/2 });
  };
  const fill = () => {
    for (const s of path) {
      const [x0, y0, x1, y1] = box(s.p), w = x1 - x0, h = y1 - y0;
      if (s.c) {
        const near = s.p.filter(p => p[0] < x0 + 1.2 || p[0] > x1 - 1.2).length;       // barra con esquinas redondas
        if (near === s.p.length && w > 4.5) { const a = s.p.filter(p => p[0] < x0+1.2), b = s.p.filter(p => p[0] > x1-1.2), m = q => (Math.min(...q.map(p=>p[1]))+Math.max(...q.map(p=>p[1])))/2, t = q => Math.max(...q.map(p=>p[1]))-Math.min(...q.map(p=>p[1])); out.beams.push({ x0, x1, yl: m(a), yr: m(b), th: t(a) }); }
        else curve(s); continue;
      }
      if (h < 1.1 && w > 0.8 && w > h) out.h.push({ x0, x1, y: (y0+y1)/2, w: h });
      else if (w < 3.4 && h > 1.6 && h > w * 1.3) out.v.push({ x: (x0+x1)/2, y0, y1, w });
      else if (s.p.length >= 4 && w > 2.5 && h < w * 1.6) {
        const a = s.p.filter(p => p[0] < x0 + 0.6), b = s.p.filter(p => p[0] > x1 - 0.6);
        if (a.length > 1 && b.length > 1) { const m = q => (Math.min(...q.map(p=>p[1]))+Math.max(...q.map(p=>p[1])))/2, t = q => Math.max(...q.map(p=>p[1]))-Math.min(...q.map(p=>p[1])); out.beams.push({ x0, x1, yl: m(a), yr: m(b), th: t(a) }); }
      }
    }
  };
  const show = arr => {
    for (const g of arr) {
      if (typeof g === 'number') { tm = mul(tm, [1,0,0,1, -g/1000*size*hs, 0]); continue; }
      if (!g) continue;
      const M = mul(ctm, tm), w0 = (g.width || 0) / 1000 * size, k = font ? kindOf(font, g) : null;
      const x = M[2]*rise + M[4], y = M[3]*rise + M[5], sx = Math.hypot(M[0], M[1]), sy = Math.hypot(M[2], M[3]);
      if (Math.abs(M[1]) < 0.01 * sx + 1e-6) {
        if (k) { if (k !== 'x') out.gl.push({ k, x, y, w: w0*hs*sx, s: size*sy }); }
        else if (g.unicode) out.ch.push({ run: i0, u: g.unicode.normalize('NFKC'), x, y, w: w0*hs*sx, s: size*sy, b: /bold/i.test(font && font.name || '') });
      }
      tm = mul(tm, [1,0,0,1, (w0 + cs + (g.isSpace ? ws : 0)) * hs, 0]);
    }
  };
  const nl = (x, y) => { tlm = mul(tlm, [1,0,0,1,x,y]); tm = tlm.slice(); };
  tm = tlm = [1,0,0,1,0,0];
  for (let i = 0; i < ol.fnArray.length; i++) {
    const a = ol.argsArray[i]; i0 = i;
    switch (ol.fnArray[i]) {
      case O.save: stack.push([ctm, lw, font, size, lead, cs, ws, hs, rise]); break;
      case O.restore: if (stack.length) [ctm, lw, font, size, lead, cs, ws, hs, rise] = stack.pop(); break;
      case O.transform: ctm = mul(ctm, a); break;
      case O.paintFormXObjectBegin: stack.push([ctm, lw, font, size, lead, cs, ws, hs, rise]); if (a[0]) ctm = mul(ctm, a[0]); break;
      case O.paintFormXObjectEnd: if (stack.length) [ctm, lw, font, size, lead, cs, ws, hs, rise] = stack.pop(); break;
      case O.setLineWidth: lw = a[0]; break;
      case O.constructPath: build(a[0], a[1]); break;
      case O.stroke: case O.closeStroke: stroke(); path = []; break;
      case O.fill: case O.eoFill: fill(); path = []; break;
      case O.fillStroke: case O.eoFillStroke: case O.closeFillStroke: case O.closeEOFillStroke: fill(); path = []; break;
      case O.endPath: path = []; break;
      case O.beginText: tm = [1,0,0,1,0,0]; tlm = tm.slice(); break;
      case O.setFont: { size = a[1]; font = null; try { font = page.commonObjs.get(a[0]); } catch (e) { try { font = page.objs.get(a[0]); } catch (e2) {} } break; }
      case O.setTextMatrix: tlm = Array.from(a.length === 6 ? a : a[0]); tm = tlm.slice(); break;
      case O.moveText: nl(a[0], a[1]); break;
      case O.setLeadingMoveText: lead = -a[1]; nl(a[0], a[1]); break;
      case O.setLeading: lead = a[0] < 0 ? -a[0] : a[0]; out._l = 1; break;
      case O.nextLine: nl(0, -lead); break;
      case O.setCharSpacing: cs = a[0]; break;
      case O.setWordSpacing: ws = a[0]; break;
      case O.setHScale: hs = a[0] / 100; break;
      case O.setTextRise: rise = a[0]; break;
      case O.showText: case O.showSpacedText: show(a[0]); break;
      case O.nextLineShowText: nl(0, -lead); show(a[0]); break;
      case O.paintImageXObject: case O.paintInlineImageXObject: case O.paintImageMaskXObject: out.images++; out.imageArea = Math.max(out.imageArea, scl() ** 2 / (vp.width * vp.height)); break;
    }
  }
  return out;
}

/* ---------- 3. Pentagramas y sistemas ---------- */
function findStaves(P) {
  const rows = [];
  for (const l of P.h.slice().sort((a, b) => a.y - b.y)) {
    if (l.x1 - l.x0 < 8) continue;
    const r = rows.find(r => Math.abs(r.y - l.y) < 0.4 && l.x0 < r.x1 + 3 && l.x1 > r.x0 - 3);
    if (r) { r.x0 = Math.min(r.x0, l.x0); r.x1 = Math.max(r.x1, l.x1); } else rows.push({ ...l });
  }
  const L = rows.filter(r => r.x1 - r.x0 > P.W * 0.12).sort((a, b) => a.y - b.y), st = [];
  for (let i = 0; i + 4 < L.length; ) {
    const s = L.slice(i, i + 5), d = [1,2,3,4].map(j => s[j].y - s[j-1].y), m = (s[4].y - s[0].y) / 4;
    if (m > 2 && m < 14 && d.every(x => Math.abs(x - m) < m * .18) && s.every(q => Math.abs(q.x0 - s[0].x0) < 4)) { st.push({ x0: s[0].x0, x1: Math.max(...s.map(q => q.x1)), y0: s[0].y, y1: s[4].y, sp: m }); i += 5; } else i++;
  }
  return st;
}
function findSystems(P, st) {
  const link = st.map((_, i) => i < st.length - 1 && P.v.some(v => v.y0 < st[i].y1 - st[i].sp && v.y1 > st[i+1].y0 + st[i].sp && v.x < st[i].x0 + st[i].sp * 3 && v.x > st[i].x0 - st[i].sp * 4));
  let sys = [], cur = [];
  st.forEach((s, i) => { cur.push(s); if (!link[i]) { sys.push(cur); cur = []; } });
  if (st.length > 1 && sys.every(s => s.length === 1)) { // sin línea que una: emparejar Sol + Fa
    sys = []; for (let i = 0; i < st.length; i++) { if (st[i].clef !== 'F' && st[i+1] && st[i+1].clef === 'F') { sys.push([st[i], st[i+1]]); i++; } else sys.push([st[i]]); }
  }
  return sys;
}

const BASE = { G: 30, G8: 23, F: 18 }; // paso diatónico de la línea inferior (Mi4, Mi3, Sol2)
const midiOf = (dia, alt) => 12 * (Math.floor(dia / 7) + 1) + SEMI[((dia % 7) + 7) % 7] + alt;
const keyAlt = (step, f) => f > 0 ? (SHARP_ORDER.indexOf(step) < f ? 1 : 0) : f < 0 ? (FLAT_ORDER.indexOf(step) < -f ? -1 : 0) : 0;

/* ---------- 4. Leer una partitura completa ---------- */
async function leer(pdfjs, data) {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, fontExtraProperties: true, verbosity: 0 }).promise;
  const pages = []; for (let i = 1; i <= doc.numPages; i++) pages.push(await extract(pdfjs, await doc.getPage(i)));
  return interpretar(pages);
}
function fail(code, msg) { const e = new Error(msg); e.code = code; return e; }

function interpretar(pages) {
  const warn = [], add = (m, v, t) => { if (!warn.some(w => w.m === m && w.v === v && w.t === t)) warn.push({ m, v, t }); };
  const heads = pages.reduce((n, p) => n + p.gl.filter(g => /^h\d/.test(g.k)).length, 0);
  const nst = pages.reduce((n, p) => n + (p.staves = findStaves(p)).length, 0);
  if (!heads) {
    if (pages.some(p => p.imageArea > .3) && !nst) throw fail('escaneo', 'Este PDF es un escaneo: por dentro es una foto, no notas.');
    if (nst) throw fail('dibujo', 'Este PDF tiene los pentagramas, pero sus notas están guardadas como dibujos sueltos y no se pueden leer con seguridad.');
    throw fail('nada', 'No encontré notas musicales en este PDF.');
  }
  if (!nst) throw fail('nada', 'Encontré notas, pero no pentagramas completos.');

  const song = { title: '', author: '', composer: '', fifths: 0, time: [4, 4], voices: { S: [], A: [], T: [], B: [] }, measures: [], verses: 0, warnings: warn };
  let T0 = 0, open = null, mIdx = -1, beatsPer = 4, keyVotes = {}, sysList = [], first = true, prevAcc = {};
  const pend = [];

  pages.forEach((P, pi) => {
    for (const s of P.staves) {
      const c = P.gl.filter(g => /^(G|G8|F)$/.test(g.k) && g.x < s.x0 + s.sp * 8 && g.y > s.y0 - s.sp && g.y < s.y1 + s.sp * 1.2).sort((a, b) => a.x - b.x)[0];
      s.clef = c ? c.k : null; s.clefX = c ? c.x + s.sp * 2 : s.x0;
    }
    for (const S of findSystems(P, P.staves)) sysList.push({ P, pi, st: S });
  });
  // sistemas de 1 pentagrama (solo melodía), 2 (SA/TB) o 4+ (una voz por pentagrama)
  sysList = sysList.filter(s => s.st.some(k => k.clef));
  const nMode = [1, 2, 3, 4, 5, 6].map(n => [n, sysList.filter(s => s.st.length === n).length]).sort((a, b) => b[1] - a[1])[0][0];
  if (nMode === 3) add(0, '', 'La partitura tiene tres pentagramas por renglón; usé los dos últimos.');
  if (nMode === 1) add(0, '', 'La partitura trae un solo pentagrama por renglón: puede ser solo la melodía.');

  for (const sys of sysList) {
    const { P } = sys, all = sys.st, sp = all[0].sp;
    let st = all; if (all.length === 3) st = all.slice(1); else if (all.length > 4) st = all.slice(0, 4);
    const open4 = st.length === 4, vmap = open4 ? [['S'], ['A'], ['T'], ['B']] : st.length === 2 ? [['S', 'A'], ['T', 'B']] : [['S', 'A']];
    st.forEach((s, i) => { if (!s.clef) s.clef = st.length > 1 && i === st.length - 1 ? 'F' : 'G'; });
    if (open4 && st[2].clef === 'G') st[2].clef = 'G8';
    const above = Math.max(-1e9, ...P.staves.filter(q => q.y1 < all[0].y0).map(q => q.y1)), below = Math.min(1e9, ...P.staves.filter(q => q.y0 > all[all.length-1].y1).map(q => q.y0));
    const mids = st.map((s, i) => [i ? (st[i-1].y1 + s.y0) / 2 : Math.max(s.y0 - sp * 9, (above + s.y0) / 2), i < st.length - 1 ? (s.y1 + st[i+1].y0) / 2 : Math.min(s.y1 + sp * 9, (below + s.y1) / 2)]);
    const inS = (y, i) => y >= mids[i][0] && y < mids[i][1];
    const G = P.gl.map(g => { const i = st.findIndex((s, i) => inS(g.y, i) && g.x > s.x0 - 2 && g.x < s.x1 + 4); return i < 0 ? null : { ...g, i }; }).filter(Boolean);
    const H = G.filter(g => /^h\d/.test(g.k) && g.x > st[g.i].clefX - sp);
    H.forEach(h => { h.w = sp * (h.k === 'h0' ? 1.7 : 1.3); h.pos = Math.round((st[h.i].y1 - h.y) / (sp / 2)); });
    // barras de compás: cubren el pentagrama completo en todos los pentagramas
    const isBarAt = (v, s) => v.y0 < s.y0 + sp * .35 && v.y1 > s.y1 - sp * .35;
    const touching = (v) => H.some(h => v.y1 - v.y0 < sp * 11 && (Math.abs(h.x - v.x) < sp * .22 || (v.x - h.x > sp * .95 && v.x - h.x < sp * 1.55)) && (Math.abs(h.y - v.y0) < sp * .45 || Math.abs(h.y - v.y1) < sp * .45));
    let bars = P.v.filter(v => isBarAt(v, st[0]) && !touching(v) && st.every(s => P.v.some(q => Math.abs(q.x - v.x) < sp * .5 && isBarAt(q, s)))).map(v => v.x).sort((a, b) => a - b);
    bars = bars.filter((x, i) => x > st[0].clefX && (!i || x - bars[i-1] > sp * 1.6));
    const barV = v => bars.some(b => Math.abs(b - v.x) < sp * 1.2) && st.some(s => isBarAt(v, s)) && !touching(v);
    const stems = P.v.filter(v => v.y1 - v.y0 > sp * 1.4 && v.y1 - v.y0 < sp * 12 && v.w < sp * .5 && !barV(v));
    // plicas -> grupos
    const units = []; const used = new Set();
    for (const v of stems) {
      const hs = H.filter(h => (Math.abs(h.x - v.x) < sp * .26 || (v.x - h.x > sp * .95 && v.x - h.x < sp * 1.55)) && h.y > v.y0 - sp * .45 && h.y < v.y1 + sp * .45);
      if (!hs.length) continue;
      const i = hs[0].i, ys = hs.map(h => h.y), up = Math.min(...ys) - v.y0 > v.y1 - Math.max(...ys), tip = up ? v.y0 : v.y1;
      // si toca una nota solo por estar al lado (otra voz), quédate con las de la cabeza de la plica
      if (units.some(u => u.i === i && u.up === up && Math.abs(u.sx - v.x) < sp * .2 && u.hs.includes(hs[0]))) continue;
      units.push({ i, hs: hs.filter(h => h.i === i).sort((a, b) => a.y - b.y), up, tip, sx: v.x }); hs.forEach(h => used.add(h));
    }
    for (const h of H) if (!used.has(h)) { const u = units.find(u => u.free && u.i === h.i && Math.abs(u.hs[0].x - h.x) < sp * .5 && u.hs[0].k === h.k); if (u) { u.hs.push(h); u.hs.sort((a, b) => a.y - b.y); } else units.push({ i: h.i, hs: [h], up: null, free: true, sx: h.x }); }
    const dots = G.filter(g => g.k === 'dot'), flags = G.filter(g => /^fl/.test(g.k));
    for (const u of units) {
      u.x = Math.min(...u.hs.map(h => h.x)); const k = +u.hs[u.hs.length-1].k[1]; let lev = 0;
      if (k === 2 && !u.free) {
        const f = flags.find(f => Math.abs(f.x - u.sx) < sp * .5 && Math.abs(f.y - u.tip) < sp * 1.6); if (f) lev = +f.k[2];
        else { const bs = P.beams.filter(b => b.x0 - sp * .3 < u.sx && b.x1 + sp * .3 > u.sx).filter(b => { const y = b.yl + (b.yr - b.yl) * (u.sx - b.x0) / Math.max(.1, b.x1 - b.x0), d = u.up ? y - u.tip : u.tip - y; return d > -sp * .8 && d < sp * 2.2; }); lev = bs.length; u.beam = bs[0]; }
      }
      const right = Math.max(...u.hs.map(h => h.x + h.w));
      const nd = u.hs.map(h => dots.filter(d => d.x > h.x + h.w * .7 && d.x < right + sp * 2 && Math.abs(d.y - h.y) < sp * .75).length);
      u.dots = Math.min(2, Math.max(0, ...nd)); if (u.dots === 2) { const xs = new Set(dots.filter(d => d.x > right - sp * .3 && d.x < right + sp * 2 && u.hs.some(h => Math.abs(d.y - h.y) < sp * .75)).map(d => Math.round(d.x))); if (xs.size < 2) u.dots = 1; }
      u.d = (k === 0 ? 4 : k === 1 ? 2 : 1 / 2 ** lev) * [1, 1.5, 1.75][u.dots];
    }
    // encabezado: armadura y compás
    const acc = G.filter(g => /^(sharp|flat|nat|dsharp|dflat)$/.test(g.k)); let headEnd = st[0].clefX;
    st.forEach((s, i) => {
      let n = 0, x = s.clefX - sp, type = null; const canon = { sharp: SHARP_ORDER, flat: FLAT_ORDER };
      for (const a of acc.filter(a => a.i === i && a.x > s.x0).sort((a, b) => a.x - b.x)) {
        if (a.k !== 'sharp' && a.k !== 'flat') break; if (type && a.k !== type) break; if (a.x - x > sp * (n ? 1.9 : 4.5)) break;
        const pos = Math.round((s.y1 - a.y) / (sp / 2)), step = ((BASE[s.clef] + pos) % 7 + 7) % 7;
        if (canon[a.k][n] !== step) break; if (H.some(h => h.i === i && Math.abs(h.y - a.y) < sp * .3 && h.x > a.x && h.x - a.x < sp * 2)) break;
        type = a.k; n++; x = a.x; a.key = true;
      }
      const f = type === 'flat' ? -n : n; keyVotes[f] = (keyVotes[f] || 0) + 1; headEnd = Math.max(headEnd, x + sp);
    });
    const firstX = Math.min(...units.map(u => u.x));
    const readTime = (x0, x1) => {
      const c = G.find(g => (g.k === 'C' || g.k === 'cut') && g.i === 0 && g.x > x0 && g.x < x1); if (c) return c.k === 'C' ? [4, 4] : [2, 2];
      const s = st[0], ym = (s.y0 + s.y1) / 2, d = G.filter(g => /^d\d/.test(g.k) && g.i === 0 && g.x > x0 && g.x < x1 && g.y > s.y0 - sp * .6 && g.y < s.y1 + sp * 1.2).sort((a, b) => a.x - b.x); if (d.length < 2) return null;
      const my = d.map(g => g.y).sort((a, b) => a - b), cut = (my[0] + my[my.length-1]) / 2, nn = d.filter(g => g.y < cut).map(g => g.k[1]).join(''), dd = d.filter(g => g.y >= cut).map(g => g.k[1]).join('');
      return +nn && +dd ? [+nn, +dd] : null;
    };
    if (first) { const t = readTime(st[0].x0, firstX); if (t) song.time = t; else add(0, '', 'No encontré el compás escrito; usé 4/4.'); beatsPer = song.time[0] * 4 / song.time[1]; first = false; }
    sys.fifths = null;
    // silencios
    const rests = G.filter(g => /^r\d/.test(g.k) && g.x > headEnd).map(g => ({ i: g.i, x: g.x, y: g.y, rest: true, d: [4, 2, 1, .5, .25][+g.k[1]] * (dots.some(d => d.x > g.x && d.x < g.x + sp * 3 && Math.abs(d.y - g.y) < sp) ? 1.5 : 1), k: g.k }));
    // compases
    const last = Math.max(...units.map(u => u.x)), edges = [headEnd - sp, ...bars.filter(b => b > firstX)]; const closed = edges.length > 1 && edges[edges.length-1] > last;
    if (!closed) edges.push(st[0].x1 + 9);
    sys.cols = [];
    for (let e = 0; e + 1 < edges.length; e++) {
      const inM = u => u.x > edges[e] - sp * .2 && u.x < edges[e+1], U = units.filter(inM), R = rests.filter(inM);
      if (!U.length && !R.length) continue;
      if (e) { const t = readTime(edges[e], Math.min(...U.map(u => u.x))); if (t) { beatsPer = t[0] * 4 / t[1]; } }
      let cur, start;
      if (open) { cur = open.cur; start = open.start; } else { mIdx++; song.measures.push({ t: T0, d: 0 }); start = T0; cur = { S: 0, A: 0, T: 0, B: 0 }; prevAcc = {}; }
      const vs = vmap.flat();
      st.forEach((s, i) => { if (!U.some(u => u.i === i) && R.filter(r => r.i === i && r.k === 'r0').length) vmap[i].forEach(v => { song.voices[v].push({ m: mIdx, t: start + cur[v], d: beatsPer, r: true }); cur[v] += beatsPer; }); });
      const items = [...U, ...R.filter(r => !(r.k === 'r0' && !U.some(u => u.i === r.i)))].sort((a, b) => a.x - b.x), cols = [];
      for (const u of items) { const c = cols[cols.length-1]; if (c && u.x - c.x < sp * (!u.rest && u.hs[0].k === 'h0' ? 2.3 : 1.55) && !c.it.some(q => q.i === u.i && q.up === u.up && !q.rest && !u.rest && !q.hs.some(h => u.hs.includes(h)) && u.x - q.x > sp * .3 && !q.free)) c.it.push(u); else cols.push({ x: u.x, it: [u] }); }
      // alteraciones
      const altOf = h => {
        const dia = BASE[st[h.i].clef] + h.pos, key = h.i + ':' + dia;
        const a = acc.filter(a => !a.key && a.i === h.i && Math.abs(a.y - h.y) < sp * .35 && a.x < h.x && h.x - a.x < sp * 3.6 && a.x > edges[e] - sp).sort((a, b) => b.x - a.x)[0];
        const between = a && H.some(o => o !== h && o.i === h.i && Math.abs(o.y - h.y) < sp * .2 && o.x > a.x && o.x < h.x - sp * .5);
        if (a && !between) { const v = { sharp: 1, flat: -1, nat: 0, dsharp: 2, dflat: -2 }[a.k]; prevAcc[key] = v; return { dia, alt: v, acc: true }; }
        return key in prevAcc ? { dia, alt: prevAcc[key] } : { dia, alt: null };
      };
      const put = (v, h, u, t) => { const n = { m: mIdx, t: start + t, d: u.d, ...altOf(h), dots: u.dots, _x: h.x, _y: h.y, _w: h.w, _i: h.i, _sys: sys, _b: u.beam }; song.voices[v].push(n); cur[v] = t + u.d; return n; };
      for (const c of cols) {
        const t = Math.min(...vs.map(v => cur[v])); let any = false;
        for (let i = 0; i < st.length; i++) {
          const it = c.it.filter(u => u.i === i); if (!it.length) continue; const V = vmap[i], N = it.filter(u => !u.rest), Rr = it.filter(u => u.rest);
          const due = V.filter(v => Math.abs(cur[v] - t) < 1e-6);
          if (V.length === 1) {
            if (N.length) { const u = N[0]; put(V[0], V[0] === 'B' ? u.hs[u.hs.length-1] : u.hs[0], u, cur[V[0]]); if (u.hs.length > 1 || N.length > 1) add(mIdx, V[0], 'Hay más de una nota a la vez; tomé una.'); }
            else { song.voices[V[0]].push({ m: mIdx, t: start + cur[V[0]], d: Rr[0].d, r: true }); cur[V[0]] += Rr[0].d; } any = true; continue;
          }
          const [hi, lo] = V; let U1 = N.find(u => u.up === true), D1 = N.find(u => u.up === false);
          if (N.length >= 2 && (!U1 || !D1 || N.length > 2)) { const o = N.slice().sort((a, b) => a.hs[0].y - b.hs[0].y); if (!(U1 && D1)) { U1 = o[0]; D1 = o[o.length-1]; } }
          if (U1 && D1 && N.length >= 2) {
            for (const [v, u, h] of [[hi, U1, U1.hs[0]], [lo, D1, D1.hs[D1.hs.length-1]]]) { if (Math.abs(cur[v] - t) > 1e-6) add(mIdx, v, 'El ritmo no cuadra con las otras voces.'); put(v, h, u, t); }
            if (U1.hs.length + D1.hs.length > 2 && !U1.hs.some(h => D1.hs.includes(h))) add(mIdx, hi, 'Hay más de dos notas en el pentagrama; tomé la más aguda y la más grave.');
          } else if (N.length === 1) {
            const u = N[0], nh = u.hs.length;
            if (due.length === 2 || !due.length) {
              if (!due.length) add(mIdx, hi, 'El ritmo no cuadra con las otras voces.');
              if (nh === 1 && Rr.length) { const v = u.up ? hi : lo, w = v === hi ? lo : hi; put(v, u.hs[0], u, t); song.voices[w].push({ m: mIdx, t: start + t, d: Rr[0].d, r: true }); cur[w] = t + Rr[0].d; }
              else { put(hi, u.hs[0], u, t); put(lo, u.hs[nh-1], u, t); if (nh > 2) add(mIdx, hi, 'Hay más de dos notas en el pentagrama; tomé la más aguda y la más grave.'); }
            } else { const v = due[0]; put(v, v === hi ? u.hs[0] : u.hs[nh-1], u, t); if (nh > 1) add(mIdx, v, 'Hay más de una nota a la vez; tomé una.'); }
          } else for (const [j, r] of Rr.entries()) { const who = Rr.length > 1 ? [V[j]] : due.length ? due : V; for (const v of who.filter(Boolean)) { song.voices[v].push({ m: mIdx, t: start + t, d: r.d, r: true }); cur[v] = t + r.d; } }
          any = true;
        }
        c.t = start + t; sys.cols.push(c);
        // voces que debían sonar aquí y no traen nota: avanzar para no bloquear
        const nx = cols[cols.indexOf(c) + 1];
        for (const v of vs) if (cur[v] <= t + 1e-6) { const min = Math.min(...vs.filter(w => cur[w] > t + 1e-6).map(w => cur[w])); if (isFinite(min)) { add(mIdx, v, 'Falta una nota o un silencio en esta voz.'); cur[v] = min; } }
      }
      const tot = Math.max(...vs.map(v => cur[v])), M = song.measures[mIdx]; M.d = tot;
      const lastSeg = e + 2 === edges.length && !closed;
      if (lastSeg && tot < beatsPer - 1e-6) { open = { cur, start }; continue; }
      open = null;
      const bad = vs.filter(v => song.voices[v].some(n => n.m === mIdx) && Math.abs(cur[v] - tot) > 1e-6);
      bad.forEach(v => add(mIdx, v, 'Esta voz suma ' + fmt(cur[v]) + ' tiempos y las demás ' + fmt(tot) + '.'));
      M.expected = beatsPer; T0 = start + tot;
    }
  }
  // armadura por mayoría
  song.fifths = +Object.entries(keyVotes).sort((a, b) => b[1] - a[1])[0][0];
  const M = song.measures, n = M.length;
  M.forEach((m, i) => { if (Math.abs(m.d - (m.expected || beatsPer)) < 1e-6) return; if (i === 0 && m.d < m.expected) { m.pickup = true; return; } if (i === n - 1 && m.d < (m.expected || beatsPer)) return; if (m.d < m.expected && M[i+1] && Math.abs(m.d + M[i+1].d - m.expected) < 1e-6) return; if (i && Math.abs(m.d + M[i-1].d - m.expected) < 1e-6) return; add(i, '', 'El compás suma ' + fmt(m.d) + ' tiempos y deberían ser ' + fmt(m.expected) + '.'); });
  if (M.length && T0 === M[n-1].t) T0 += M[n-1].d;
  song.length = M[n-1].t + M[n-1].d;
  for (const v in song.voices) for (const k of song.voices[v]) if (!k.r) { if (k.alt === null) k.alt = keyAlt(((k.dia % 7) + 7) % 7, song.fifths); k.p = midiOf(k.dia, k.alt); }

  // ligaduras
  for (const P of pages) for (const c of P.curves) {
    let best = null;
    for (const sys of sysList) { if (sys.P !== P) continue;
    const st = sys.st, sp = st[0].sp, i = st.findIndex(s => (c.y0 + c.y1) / 2 > s.y0 - sp * 6 && (c.y0 + c.y1) / 2 < s.y1 + sp * 6 && c.x0 > s.x0 - 3 && c.x1 < s.x1 + sp * 2); if (i < 0) continue;
    for (const v in song.voices) {
      const N = song.voices[v].filter(q => q._sys === sys && !q.r); 
      const near = (x, y) => N.map((q, j) => ({ j, d: Math.abs(q._x + q._w / 2 - x) / sp + Math.abs(q._y - y) / sp * .8, dx: Math.abs(q._x + q._w / 2 - x) / sp })).filter(q => q.dx < 2.2).sort((a, b) => a.d - b.d)[0];
      const a = near(c.x0, c.y0), b = near(c.x1, c.y1);
      if ((!a || !b || a.j === b.j) && N.length) { // media ligadura: cruza al renglón siguiente
        const all = song.voices[v], sd = (c.up ? 'ST' : 'AB').includes(v) ? 0 : 1.2, last = N[N.length-1], fst = N[0];
        if (a && a.j === N.length - 1 && c.x1 > last._x + last._w && Math.abs(c.x1 - st[i].x1) < sp * 3) { const nx = all[all.indexOf(last) + 1], d = a.d * 2 + sd; if (nx && !nx.r && (!best || d < best.d)) best = { d, a: last, b: nx, n: 1 }; }
        else if (b && b.j === 0 && c.x0 < fst._x) { const pv = all[all.indexOf(fst) - 1], d = b.d * 2 + sd; if (pv && !pv.r && (!best || d < best.d)) best = { d, a: pv, b: fst, n: 1 }; }
        continue;
      }
      if (!a || !b || b.j <= a.j) continue;
      if (Math.abs((c.y0 + c.y1) / 2 - N[a.j]._y) > sp * 7) continue;
      const side = (c.up ? 'ST' : 'AB').includes(v) ? 0 : 1.2, d = a.d + b.d + side; if (!best || d < best.d) best = { d, a: N[a.j], b: N[b.j], n: b.j - a.j };
    } }
    if (!best) continue;
    if (best.n === 1 && best.a.dia === best.b.dia) { best.a.tie = true; if (!best.b.acc) { best.b.alt = best.a.alt; best.b.p = best.a.p; } } else { best.a.ss = true; best.b.se = true; }
  }
  letra(song, sysList, add);
  titulos(song, pages[0], sysList[0]);
  // grupos de corcheas y limpieza
  let bid = 0;
  for (const v in song.voices) {
    const N = song.voices[v]; let prev = null, id = 0;
    for (const k of N) { if (k._b) { if (prev !== k._b || !id) id = ++bid; k.b = id; prev = k._b; } else { prev = null; id = 0; } }
    for (const k of N) { for (const q of Object.keys(k)) if (q[0] === '_') delete k[q]; delete k.acc; if (!k.r && !k.dots) delete k.dots; }
  }
  if (!song.voices.T.length) { add(0, '', 'No encontré Tenor ni Bajo.'); }
  warn.sort((a, b) => a.m - b.m);
  return song;
}
const fmt = x => String(Math.round(x * 100) / 100);

/* ---------- 5. Letra ---------- */
function rowsOf(chars) {
  const rows = [];
  for (const c of chars.slice().sort((a, b) => a.y - b.y)) { const r = rows.find(r => Math.abs(r.y - c.y) < c.s * .25); if (r) r.c.push(c); else rows.push({ y: c.y, s: c.s, c: [c] }); }
  rows.forEach(r => { r.c.sort((a, b) => a.x - b.x); r.s = r.c.map(c => c.s).sort((a, b) => a - b)[r.c.length >> 1]; }); return rows.filter(r => r.c.some(c => c.u.trim())).sort((a, b) => a.y - b.y);
}
function letra(song, sysList, add) {
  const data = sysList.map(sys => {
    const { st, P, cols } = sys, sp = st[0].sp; if (!cols || !cols.length) return null;
    const lanes = st.length >= 4 ? st.slice(0, 4).map((s, i) => [s, st[i+1], 'SATB'[i]]) : [[st[st.length === 3 ? 1 : 0], st[st.length === 3 ? 2 : 1], 'SATB']];
    return lanes.map(([a, b, who]) => {
      const y0 = a.y1 + sp * .8, y1 = b ? b.y0 - sp * .2 : Math.min(a.y1 + sp * 9, ...P.staves.filter(q => q.y0 > a.y1).map(q => q.y0 - sp * 6));
      let rows = rowsOf(P.ch.filter(c => c.y > y0 && c.y < y1 && c.x > a.x0 - sp * 5 && c.x < a.x1 + sp * 3));
      rows = rows.filter(r => r.c.filter(c => /\p{L}/u.test(c.u)).length > 1);
      rows.forEach(r => {
        const w = []; let cur = null; r.num = null;
        for (const c of r.c) {
          if (!c.u.trim()) { cur = null; continue; }
          if (/^[-‐‑–—\u00AD]$/.test(c.u) ) { if (w.length) w[w.length-1].h = true; cur = null; continue; }
          if (/^_+$/.test(c.u)) { cur = null; continue; }
          const prevEnd = cur ? cur.x1 : -1e9;
          if (cur && c.run !== cur.run && c.x - prevEnd > r.s * .025 && c.x - prevEnd <= r.s * .07) cur.h = true; // sílabas pegadas por falta de espacio
          if (!cur || c.x - prevEnd > r.s * (c.run !== cur.run ? .025 : .2) || c.x < cur.x0 - 1) { cur = { s: '', x0: c.x, x1: c.x, b: c.b }; w.push(cur); }
          cur.run = c.run; cur.s += c.u; cur.x1 = Math.max(cur.x1, c.x + c.w);
        }
        if (w.length && /^\d+[.)]?$/.test(w[0].s)) r.num = parseInt(w.shift().s, 10); else if (w.length && /^\d+\.\S/.test(w[0].s)) { const m = w[0].s.match(/^(\d+)\.(.*)$/); r.num = +m[1]; w[0].s = m[2]; }
        for (let k = 0; k < w.length; k++) { const e = w[k+1] ? w[k+1].x0 : a.x1 + sp * 2; if (!w[k].h && P.h.some(q => q.x1 - q.x0 < sp * 2 && q.x0 >= w[k].x1 - 1 && q.x1 <= e + 1 && q.y < r.y && q.y > r.y - r.s * .6)) w[k].h = true; }
        r.w = w;
      });
      return { rows: rows.filter(r => r.w.length), who, sys, sp };
    });
  }).filter(Boolean);
  const nv = Math.max(0, ...data.flat().map(l => l.rows.length)); song.verses = nv; if (!nv) { add(0, '', 'No encontré letra.'); return; }
  for (const lane of data.flat()) {
    const { rows, sys, who, sp } = lane; if (!rows.length) continue;
    const cols = sys.cols, S = song.voices[who[0]];
    const pen = cols.map(c => { const n = S.find(q => q._sys === sys && Math.abs(q.t - c.t) < 1e-6 && !q.r); if (!n) return 2.2; const j = S.indexOf(n); let inside = false; for (let k = j - 1, end = n.se; k >= 0 && k > j - 8; k--) { if (S[k].tie && k === j - 1) return 6; if (S[k].se && k !== j) break; if (S[k].ss) { inside = true; break; } } return inside ? 3 : 0; });
    rows.forEach((r, ri) => {
      const w = r.w, n = w.length, m = cols.length, INF = 1e9;
      const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF)), B = Array.from({ length: n + 1 }, () => new Int32Array(m + 1)); D[0].fill(0);
      for (let i = 1; i <= n; i++) for (let j = i; j <= m; j++) {
        const cx = (w[i-1].x0 + w[i-1].x1) / 2, nx = cols[j-1].x + sp * .6;
        const cost = Math.min(Math.abs(cx - nx), Math.abs(w[i-1].x0 - cols[j-1].x) + sp * .5) / sp + pen[j-1], take = D[i-1][j-1] + cost;
        if (take <= D[i][j-1]) { D[i][j] = take; B[i][j] = 1; } else D[i][j] = D[i][j-1];
      }
      if (n > m) add(S.find(q => q._sys === sys)?.m || 0, '', 'La letra de este renglón tiene más sílabas que notas.');
      for (let i = Math.min(n, m), j = m; i > 0 && j > 0; ) { if (B[i][j]) { const syl = { s: w[i-1].s }; if (w[i-1].h) syl.h = 1; const vv = rows.length === 1 && nv > 1 ? [...Array(nv).keys()] : [ri];
          for (const v of who) { const k = song.voices[v].find(q => Math.abs(q.t - cols[j-1].t) < 1e-6 && !q.r); if (k) { k.l = k.l || []; vv.forEach(q => k.l[q] = syl); } } i--; j--; } else j--; }
    });
  }
  for (const v in song.voices) for (const k of song.voices[v]) if (k.l) for (let i = 0; i < nv; i++) if (!k.l[i]) k.l[i] = null;
}
function titulos(song, P, sys) {
  const top = Math.min(...sys.st.map(s => s.y0)), rows = rowsOf(P.ch.filter(c => c.y < top - sys.st[0].sp * 1.2)), seg = [];
  for (const r of rows) { let cur = null; for (const c of r.c) { if (!cur || c.x - cur.x1 > r.s * 1.6) { cur = { t: '', x0: c.x, x1: c.x, y: r.y, s: c.s }; seg.push(cur); } else if (c.x - cur.x1 > r.s * .22 && !/\s$/.test(cur.t)) cur.t += ' '; cur.t += c.u; if (c.u.trim()) cur.x1 = c.x + c.w; } }
  seg.forEach(s => s.t = s.t.replace(/\s+/g, ' ').trim()); const words = seg.filter(s => /\p{L}{2}/u.test(s.t));
  if (!words.length) return; const t = words.reduce((a, b) => b.s > a.s * 1.02 ? b : a); song.title = t.t;
  const rest = words.filter(s => s !== t && s.t.length > 5); const mid = P.W / 2;
  const L = rest.filter(s => s.x1 < mid), R = rest.filter(s => s.x0 > mid); if (L.length) song.author = L[L.length-1].t; if (R.length) song.composer = R[R.length-1].t;
}

const api = { extract, leer, interpretar, midiOf, keyAlt, STEP };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Lector = api;
})(this);
