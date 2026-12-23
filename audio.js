/* Cuatro Voces — sonido: piano grabado y órgano, con volumen por voz */
(function (root) {
'use strict';
const VOCES = ['S', 'A', 'T', 'B'], PAN = { S: -.35, A: -.12, T: .12, B: .35 };
const freq = m => 440 * 2 ** ((m - 69) / 12);
let ctx = null, buffers = null, loading = null;

function b64(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
const deco = (c, ab) => new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });
function contexto() { if (!ctx) { ctx = new (root.AudioContext || root.webkitAudioContext)({ latencyHint: 'interactive' }); } return ctx; }
function cargar(c) { return loading || (loading = (async () => { const o = {}; await Promise.all(Object.entries(root.PIANO).map(async ([m, s]) => { o[m] = await deco(c, b64(s)); })); buffers = Object.entries(o).map(([m, b]) => [+m, b]).sort((a, b) => a[0] - b[0]); return buffers; })()); }

/* mesa: un canal por voz + clics */
function mesa(c) {
  const out = c.createGain(), comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = .004; comp.release.value = .2; out.gain.value = .95; out.connect(comp); comp.connect(c.destination);
  const ch = {}; for (const v of VOCES) { const g = c.createGain(); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = PAN[v]; g.connect(p); p.connect(out); } else g.connect(out); ch[v] = g; }
  const k = c.createGain(); k.connect(out); ch.click = k; return ch;
}
let onda = null, ondaCtx = null;
function nota(c, dest, midi, t, dur, timbre, vel = 1) {
  const g = c.createGain(); g.connect(dest); const nodes = [];
  if (timbre === 'organo') {
    if (ondaCtx !== c) { const re = new Float32Array(10), im = new Float32Array([0, 1, .55, .32, .22, .06, .1, 0, .07, 0]); onda = c.createPeriodicWave(re, im); ondaCtx = c; }
    for (const det of [-3, 3]) { const o = c.createOscillator(); o.setPeriodicWave(onda); o.frequency.value = freq(midi); o.detune.value = det; o.connect(g); o.start(t); o.stop(t + dur + .12); nodes.push(o); }
    const a = .085 * vel * (midi < 52 ? 1.3 : midi > 72 ? .8 : 1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .03); g.gain.setValueAtTime(a, Math.max(t + .031, t + dur - .05)); g.gain.linearRampToValueAtTime(0, t + dur + .06);
  } else {
    const [m, b] = buffers.reduce((x, y) => Math.abs(y[0] - midi) < Math.abs(x[0] - midi) ? y : x), s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = 2 ** ((midi - m) / 12); s.connect(g);
    const a = 1.05 * vel; g.gain.setValueAtTime(a, t); g.gain.setValueAtTime(a, Math.max(t, t + dur - .02)); g.gain.setTargetAtTime(0, t + dur - .02, .09); s.start(t); s.stop(t + dur + .7); nodes.push(s);
  }
  return { stop(at) { try { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, .025); nodes.forEach(n => n.stop(at + .2)); } catch (e) {} }, end: t + dur + .7 };
}
function clic(c, dest, t, fuerte) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = fuerte ? 1568 : 1046; g.gain.setValueAtTime(fuerte ? .32 : .2, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.connect(g); g.connect(dest); o.start(t); o.stop(t + .08); return { stop(at) { try { g.gain.setValueAtTime(0, at); } catch (e) {} }, end: t + .1 }; }

/* notas que suenan: une las ligadas */
function eventos(song, beats) {
  const ev = [];
  for (const v of VOCES) { const N = song.voices[v]; for (let i = 0; i < N.length; i++) { const k = N[i]; if (k.r) continue; let d = k.d, j = i; while (N[j].tie && N[j+1] && !N[j+1].r && N[j+1].p === k.p) { j++; d += N[j].d; } ev.push({ t: k.t, d, p: k.p, v }); i = j; } }
  return ev.sort((a, b) => a.t - b.t);
}
function pulsos(song) { const u = 4 / song.time[1], comp = song.time[1] === 8 && song.time[0] % 3 === 0, step = comp ? 1.5 : u, out = []; song.measures.forEach(m => { const off = m.pickup ? (m.expected - m.d) : 0; for (let b = 0; b < (m.expected || m.d) - 1e-6; b += step) if (b >= off - 1e-6 && b - off < m.d - 1e-6) out.push({ t: m.t + b - off, f: b === 0 }); }); return { list: out, step, per: (song.measures[1] || song.measures[0]).expected || 4 }; }

/* reproductor */
class Reproductor {
  constructor() { this.ev = []; this.pos = 0; this.bpm = 84; this.on = false; this.timbre = 'piano'; this.vol = { S: 1, A: 1, T: 1, B: 1 }; this.loop = null; this.metro = false; this.live = []; this.len = 0; }
  poner(song) { this.ev = eventos(song); this.pul = pulsos(song); this.len = song.length; this.song = song; }
  async listo() { const c = contexto(); if (c.state !== 'running') await c.resume(); if (!this.ch) { this.ch = mesa(c); this.volumen(); } await cargar(c); }
  volumen(v) { if (v) Object.assign(this.vol, v); if (this.ch) for (const k of VOCES) this.ch[k].gain.setTargetAtTime(this.vol[k] ** 1.6, ctx.currentTime, .02); }
  get spb() { return 60 / this.bpm; }
  ahora() { if (!this.on) return this.pos; const lat = Math.min(.3, ctx.outputLatency || ctx.baseLatency || 0); return this.b0 + (ctx.currentTime - lat - this.t0) / this.spb; }
  async tocar(conteo) {
    await this.listo(); if (this.on) return; if (this.pos >= this.len - 1e-6) this.pos = this.loop ? this.loop[0] : 0; if (this.loop && (this.pos < this.loop[0] - 1e-6 || this.pos >= this.loop[1] - 1e-6)) this.pos = this.loop[0];
    let pre = 0; const c0 = ctx.currentTime + .08;
    if (conteo) { const { step, per } = this.pul, m = this.song.measures.find(m => this.pos < m.t + m.d - 1e-6), miss = m && m.pickup ? m.expected - m.d : 0, into = m ? this.pos - m.t : 0; pre = miss + into > 1e-6 ? miss + into : per; if (pre < per / 2) pre += per; for (let b = 0; b < pre - 1e-6; b += step) this.live.push(clic(ctx, this.ch.click, c0 + b * this.spb, Math.abs(b % per) < 1e-6)); }
    this.b0 = this.pos; this.t0 = c0 + pre * this.spb; this.on = true; this.next = this.pos; this.first = true; this.timer = setInterval(() => this.cola(), 30); this.cola();
  }
  cola() {
    if (!this.on) return; const horizon = this.b0 + (ctx.currentTime + .22 - this.t0) / this.spb, lim = this.loop ? this.loop[1] : this.len, to = Math.min(horizon, lim);
    if (to > this.next) {
      for (const e of this.ev) { let t = e.t, d = e.d; if (this.first && t < this.next - 1e-6 && t + d > this.next + .05) { d = t + d - this.next; t = this.next; } if (t < this.next - 1e-6 || t >= to - 1e-6) continue; d = Math.min(d, lim - t); this.live.push(nota(ctx, this.ch[e.v], e.p, this.t0 + (t - this.b0) * this.spb, Math.max(.08, d * this.spb - .03), this.timbre)); }
      if (this.metro) for (const p of this.pul.list) if (p.t >= this.next - 1e-6 && p.t < to - 1e-6) this.live.push(clic(ctx, this.ch.click, this.t0 + (p.t - this.b0) * this.spb, p.f));
      this.next = to; this.first = false;
    }
    if (horizon >= lim && this.next >= lim - 1e-6) { const T = this.t0 + (lim - this.b0) * this.spb; if (this.loop) { this.t0 = T; this.b0 = this.loop[0]; this.next = this.loop[0]; this.first = true; this.wrapFrom = lim; } else if (ctx.currentTime >= T) { this.parar(); this.pos = this.len; this.alFinal && this.alFinal(); } }
    const n = ctx.currentTime; this.live = this.live.filter(x => x.end > n);
  }
  parar() { if (!this.on) return; this.pos = Math.max(0, Math.min(this.len, this.ahora())); this.on = false; clearInterval(this.timer); this.callar(); }
  callar() { const n = ctx.currentTime; this.live.forEach(x => x.stop(n)); this.live = []; }
  ir(p) { const was = this.on; if (was) { this.on = false; clearInterval(this.timer); this.callar(); } this.pos = Math.max(0, Math.min(this.len, p)); if (was) this.tocar(false); }
  velocidad(b) { if (this.on) { const p = this.b0 + (ctx.currentTime - this.t0) / this.spb; if (ctx.currentTime > this.t0) { this.callar(); this.b0 = p; this.t0 = ctx.currentTime; this.next = p; this.first = false; } } this.bpm = b; }
  async suelta(midis, dur = 1.6) { await this.listo(); this.callar(); const c = ctx.currentTime + .03; midis.forEach(([m, v]) => { const g = ctx.createGain(); g.connect(this.ch.click); this.live.push(nota(ctx, g, m, c, dur, this.timbre)); }); }
}
/* mezcla sin reproducir, para el video */
async function mezclar(song, o) { // o: bpm, vol, timbre, pre (tiempos), estrofas
  const spb = 60 / o.bpm, tail = 1.6, total = o.pre * spb + song.length * spb * o.reps + tail, OC = root.OfflineAudioContext || root.webkitOfflineAudioContext, c = new OC(2, Math.ceil(total * 48000), 48000);
  await cargar(contexto()); const ch = mesa(c); for (const v of VOCES) ch[v].gain.value = o.vol[v] ** 1.6; const { step, per } = pulsos(song);
  for (let b = 0; b < o.pre - 1e-6; b += step) clic(c, ch.click, b * spb + .02, Math.abs(b % per) < 1e-6);
  for (let r = 0; r < o.reps; r++) for (const e of eventos(song)) if (o.vol[e.v] > 0) nota(c, ch[e.v], e.p, (o.pre + r * song.length + e.t) * spb + .02, Math.max(.08, e.d * spb - .03), o.timbre);
  return { buffer: await c.startRendering(), total };
}
root.Sonido = { Reproductor, mezclar, pulsos, contexto };
})(window);
