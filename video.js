/* Cuatro Voces — video MP4 (H.264 + AAC) hecho en el propio aparato */
(function (root) {
'use strict';
const P = root.Partitura;
const TEMA = {
  claro: { fondo: '#ffffff', marco: '#dfe5ee', ink: '#172033', staff: '#8a94a8', mute: '#6b768c', S: '#c2185b', A: '#9a5700', T: '#0b7566', B: '#2a4fc4', sobre: '#ffffff' },
  crema: { fondo: '#fbf4e2', marco: '#e8dec6', ink: '#2b2418', staff: '#a3957a', mute: '#7a6c50', S: '#b3154f', A: '#8f5000', T: '#0b6a5c', B: '#2747b0', sobre: '#fffaf0' },
  oscuro: { fondo: '#141d30', marco: '#0e1524', ink: '#e8edf6', staff: '#66738f', mute: '#a2aec6', S: '#ff7fab', A: '#f2b04c', T: '#4fd1b8', B: '#8fb0ff', sobre: '#0e1524' }
};
/* rectángulos a resaltar en el tiempo t (en espacios) */
function resaltes(L, sys, t, C) {
  const out = [];
  if (t < sys.t0 - 1e-6 || t >= sys.t1 - 1e-6) return out;
  for (const n of sys.notes) if (!n.r && t >= n.t - 1e-6 && t < n.t + n.d - 1e-6) {
    if (L.all) out.push({ x: n.x - .55, y: n.y - 1.05, w: 2.28, h: 2.1, r: 1.05, c: C[n.v], a: .34 }); else out.push({ x: n.x - .75, y: Math.min(sys.yTop - .7, n.y - 1.1), w: 2.68, h: Math.max(sys.yBot + .7, n.y + 1.1) - Math.min(sys.yTop - .7, n.y - 1.1), r: .6, c: C[n.v], a: .36 });
  }
  const last = {}; for (const s of sys.syl) if (s.T <= t + 1e-6 && (!last[s.y] || s.T > last[s.y].T)) last[s.y] = s;
  for (const s of Object.values(last)) out.push({ x: s.x - .4, y: s.y - 1.55, w: P.tw(s.t, s.z) + .8, h: 2.15, r: .5, c: L.all ? C.ink : C[L.V[0]], a: L.all ? .14 : .28 });
  return out;
}
const rr = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };

class Cinta { // prepara las páginas y dibuja cualquier instante
  constructor(song, o) {
    Object.assign(this, o); this.song = song; const v = o.vertical, W = this.W = v ? 1080 : 1920, H = this.H = v ? 1920 : 1080; this.C = TEMA[o.tema]; this.k = o.escala || 1;
    const mg = this.mg = v ? 56 : 90; this.y0 = v ? 300 : 178; const y1 = v ? H - 190 : H - 90, all = o.voice === 'all'; let sp = this.sp = v ? (all ? 19 : 23) : (all ? 20 : 25);
    this.est = o.estrofas.map(verse => {
      const L = P.componer(song, { voice: o.voice, verse, width: (W - 2 * mg) / sp }), pags = []; let y = 0, cur = null; const gap = 22, room = y1 - this.y0;
      const cuenta = lim => { let k = 0, y = 1e9, q = 0; L.systems.forEach(s => { const h = s.h * sp; if (y + h > room || q >= lim) { k++; y = 0; q = 0; } y += h + gap; q++; }); return k; }, minP = cuenta(99); let lim = Math.ceil(L.systems.length / minP); while (cuenta(lim) > minP) lim++;
      L.systems.forEach(s => { const h = s.h * sp; if (!cur || y + h > room || cur.length >= lim) { cur = []; pags.push(cur); y = 0; } cur.push([s, y]); y += h + gap; });
      return { L, pags: pags.map(p => { const last = p[p.length-1], used = last[1] + last[0].h * sp, off = Math.max(0, Math.min((room - used) / 2, 150)); return p.map(([s, y]) => [s, y + this.y0 + off]); }) };
    }); this.img = {};
  }
  pagina(e, p) { const key = e + '-' + p; if (!this.img[key]) { this.img = {}; const c = document.createElement('canvas'); c.width = this.W * this.k; c.height = this.H * this.k; const x = c.getContext('2d'); x.scale(this.k, this.k); for (const [s, y] of this.est[e].pags[p]) { x.save(); x.translate(this.mg, y); P.pintar(x, s, this.sp, this.C); x.restore(); } this.img[key] = c; } return this.img[key]; }
  dibujar(ctx, beat, total) { // beat puede ser negativo (conteo)
    const { W, H, C, song, sp } = this, len = song.length, n = this.est.length, e = Math.max(0, Math.min(n - 1, Math.floor((beat + 1e-6) / len))), t = beat - e * len, v = this.voice, col = v === 'all' ? C.ink : C[v];
    ctx.save(); ctx.scale(this.k, this.k); ctx.fillStyle = C.fondo; ctx.fillRect(0, 0, W, H); ctx.fillStyle = col; ctx.fillRect(0, 0, W, 14);
    const tx = (s, x, y, z, c, al) => { ctx.fillStyle = c; const w = P.tw(s, z); P.texto(ctx, s, al === 'r' ? x - w : al === 'c' ? x - w / 2 : x, y, z); };
    let z = this.vertical ? 62 : 54; while (P.tw(song.title, z) > (this.vertical ? W - 2 * this.mg : W * .62)) z--;
    if (this.vertical) { tx(song.title, this.mg, 118, z, C.ink); tx(P.NOMBRE[v], this.mg, 200, 58, col); if (beat >= 0 && song.verses > 1) tx('Estrofa ' + (this.estrofas[e] + 1), W - this.mg, 200, 42, C.mute, 'r'); }
    else { tx(song.title, this.mg, 102, z, C.ink); tx(P.NOMBRE[v], W - this.mg, 82, 50, col, 'r'); if (beat >= 0 && song.verses > 1) tx('Estrofa ' + (this.estrofas[e] + 1), W - this.mg, 130, 34, C.mute, 'r'); }
    const est = this.est[e]; let p = est.pags.findIndex(q => t < q[q.length-1][0].t1 - 1e-6); if (p < 0) p = est.pags.length - 1;
    for (const [s, y] of est.pags[p]) for (const r of resaltes(est.L, s, t, C)) { ctx.globalAlpha = r.a; ctx.fillStyle = r.c; rr(ctx, this.mg + r.x * sp, y + r.y * sp, r.w * sp, r.h * sp, r.r * sp); }
    ctx.globalAlpha = 1; ctx.drawImage(this.pagina(e, p), 0, 0, W, H);
    const by = H - (this.vertical ? 104 : 46); ctx.fillStyle = C.staff; ctx.globalAlpha = .35; rr(ctx, this.mg, by, W - 2 * this.mg, 8, 4); ctx.globalAlpha = 1; ctx.fillStyle = col; rr(ctx, this.mg, by, Math.max(8, (W - 2 * this.mg) * Math.max(0, Math.min(1, beat / (len * n)))), 8, 4);
    if (beat < 0 && this.pre) { const { step, per } = root.Sonido.pulsos(song), i = Math.floor((this.pre + beat) / step + 1e-6), q = Math.round(per / step), num = String(i % q + 1), R = this.vertical ? 66 : 60, cy = this.vertical ? 186 : 92, cx = this.vertical ? W - this.mg - R : W * .7; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); tx(num, cx, cy + R * .38, R * 1.25, C.sobre, 'c'); }
    ctx.restore();
  }
}
const script = src => new Promise((ok, no) => { if (document.querySelector('script[data-s="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.dataset.s = src; s.onload = ok; s.onerror = () => no(new Error('No se pudo cargar ' + src)); document.head.append(s); });

async function crear(song, o, avance, cancelado) {
  avance(0, 'Preparando el sonido'); await script('lib/video-lib.js'); const MB = root.MB;
  const { per } = root.Sonido.pulsos(song), m0 = song.measures[0], pre = o.pre = o.conteo ? (m0.pickup ? m0.expected - m0.d : per) + (m0.pickup && m0.expected - m0.d < per / 2 ? per : 0) : 0;
  const snd = await root.Sonido.mezclar(song, { bpm: o.bpm, vol: o.vol, timbre: o.timbre, pre, reps: o.estrofas.length });
  const fps = 24, frames = Math.ceil(snd.total * fps), bps = o.bpm / 60, end = song.length * o.estrofas.length;
  let nativo = false; try { nativo = !root.FORZAR_RESPALDO && await MB.canEncodeVideo('avc', { width: o.vertical ? 1080 : 1920, height: o.vertical ? 1920 : 1080, bitrate: 3e6 }); } catch (e) {}
  let aac = false; try { aac = await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 128000 }); } catch (e) {} if (!aac) root.registerAacEncoder();
  const cinta = new Cinta(song, { ...o, escala: nativo ? 1 : 2 / 3 }), cv = document.createElement('canvas'); cv.width = Math.round(cinta.W * cinta.k); cv.height = Math.round(cinta.H * cinta.k); const ctx = cv.getContext('2d', { alpha: false, willReadFrequently: !nativo });
  const beatAt = i => Math.min(end - 1e-3, i / fps * bps - pre), stop = () => { if (cancelado()) throw Object.assign(new Error('cancelado'), { code: 'cancelado' }); };
  const target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), au = new MB.AudioBufferSource({ codec: 'aac', bitrate: 128000 });
  let vs, paquetes = null;
  if (nativo) vs = new MB.CanvasSource(cv, { codec: 'avc', bitrate: 3e6, keyFrameInterval: 2 });
  else { // aparatos sin codificador propio: más lento, pero mismo resultado
    await script('lib/h264.js'); const enc = await root.HME.createH264MP4Encoder(); enc.width = cv.width; enc.height = cv.height; enc.frameRate = fps; enc.quantizationParameter = 24; enc.speed = 8; enc.groupOfPictures = fps * 2; enc.initialize();
    let prevKey = '';
    for (let i = 0; i < frames; i++) { cinta.dibujar(ctx, beatAt(i)); enc.addFrameRgba(ctx.getImageData(0, 0, cv.width, cv.height).data); if (i % 6 === 0) { avance(i / frames * .95, 'Dibujando el video'); await new Promise(r => setTimeout(r)); if (cancelado()) { enc.delete(); stop(); } } }
    enc.finalize(); const bytes = enc.FS.readFile(enc.outputFilename); enc.delete(); const inp = new MB.Input({ source: new MB.BufferSource(bytes), formats: MB.ALL_FORMATS }), tr = await inp.getPrimaryVideoTrack(); paquetes = { tr, sink: new MB.EncodedPacketSink(tr), cfg: await tr.getDecoderConfig() }; vs = new MB.EncodedVideoPacketSource('avc');
  }
  out.addVideoTrack(vs, { frameRate: fps }); out.addAudioTrack(au); await out.start(); const sonido = au.add(snd.buffer).then(() => au.close());
  if (nativo) for (let i = 0; i < frames; i++) { cinta.dibujar(ctx, beatAt(i)); await vs.add(i / fps, 1 / fps); if (i % 12 === 0) { avance(i / frames, 'Dibujando el video'); await new Promise(r => setTimeout(r)); if (cancelado()) { await out.cancel(); stop(); } } }
  else { let first = true; for await (const p of paquetes.sink.packets()) { await vs.add(p, first ? { decoderConfig: paquetes.cfg } : undefined); first = false; } }
  vs.close(); await sonido; await out.finalize(); avance(1, 'Listo');
  return new Blob([target.buffer], { type: 'video/mp4' });
}
root.Video = { TEMA, resaltes, Cinta, crear };
})(window);
