/* Cuatro Voces — interfaz */
(function () {
'use strict';
const P = Partitura, $ = id => document.getElementById(id), V = P.VOCES, NOM = P.NOMBRE, el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const I = { play: '<path d="M7 4v16l13-8z"/>', pausa: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', ini: '<path d="M5 5h3v14H5zM20 5v14L9 12z"/>', atras: '<path d="M12 5v14L2 12zM22 5v14l-10-7z"/>', adel: '<path d="M12 5v14l10-7zM2 5v14l10-7z"/>', luna: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.500z"/>', sol: '<circle cx="12" cy="12" r="4.5"/><path d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3.5 5l1.5-1.5 2.8 2.800L6.3 7.800zM16.2 17.700l1.5-1.5 2.8 2.8-1.5 1.500zM3.5 19l2.8-2.8 1.5 1.500L5 20.500zM16.2 6.300L19 3.5 20.5 5l-2.8 2.800z"/>', x: '<path d="M5.3 3.9 12 10.600l6.7-6.7 1.4 1.4-6.7 6.7 6.7 6.7-1.4 1.4-6.7-6.7-6.7 6.7-1.4-1.4 6.7-6.7-6.7-6.700z"/>', borrar: '<path d="M9 3h6l1 2h5v2H3V5h5zM5 8h14l-1 13H6z"/>' }, ico = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[n] + '</svg>';
const leerLS = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, guardarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

const pref = Object.assign({ tema: 'crema', voz: 'all', timbre: 'piano', conteo: true, metro: false, seguir: false, zoom: 1, mezcla: 'frente' }, leerLS('cv:pref', {}));
if (!pref.v2) { pref.v2 = 1; pref.zoom = 1; if (pref.tema === 'claro') pref.tema = 'crema'; }
const TEMAS = [['claro', 'Blanco'], ['crema', 'Crema'], ['oscuro', 'Oscuro']];
const guardaPref = () => guardarLS('cv:pref', pref);
let propios = leerLS('cv:himnos', []), ocultos = leerLS('cv:ocultos', []), base = null, song = null, tono = 0, estrofa = 0, L = null, ren = [], loop = null, edit = false, sel = null, undo = [], lastSys = -1;
const R = new Sonido.Reproductor(); R.timbre = pref.timbre; R.metro = pref.metro;
const colores = () => Video.TEMA[pref.tema];

/* ---------- biblioteca ---------- */
const todos = () => { const m = new Map(); (window.HIMNOS || []).forEach(h => m.set(h.id, h)); propios.forEach(h => m.set(h.id, h)); return [...m.values()].filter(h => !ocultos.includes(h.id)); };
const nuevoId = t => (t || 'himno').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
function guardar(h) { const i = propios.findIndex(q => q.id === h.id); if (i < 0) propios.unshift(h); else propios[i] = h; ocultos = ocultos.filter(x => x !== h.id); guardarLS('cv:ocultos', ocultos); if (!guardarLS('cv:himnos', propios)) toast('No hay espacio para guardar este himno en el aparato.'); }
function listar() {
  const ul = $('lista'); ul.innerHTML = ''; const T = todos(); if (!T.length) ul.append(el('<li><p>Todavía no hay himnos. Abre una partitura en PDF para empezar.</p></li>'));
  T.forEach(h => { const li = el('<li><button class="ab">' + esc(h.title || 'Sin título') + '<small>' + esc([h.composer, h.measures.length + ' compases'].filter(Boolean).join(', ')) + '</small></button><button class="bt ico" aria-label="Quitar ' + esc(h.title) + '">' + ico('borrar') + '</button></li>'); li.children[0].onclick = () => { $('dHimnos').close(); abrir(h); }; li.children[1].onclick = () => preguntar('¿Quitar “' + esc(h.title) + '” de este aparato?', 'Quitar', () => { propios = propios.filter(q => q.id !== h.id); if ((window.HIMNOS || []).some(q => q.id === h.id)) ocultos.push(h.id); guardarLS('cv:himnos', propios); guardarLS('cv:ocultos', ocultos); listar(); if (base && base.id === h.id && todos()[0]) abrir(todos()[0]); }); ul.append(li); });
}
function abrir(h) {
  R.parar(); base = h; tono = 0; estrofa = 0; loop = null; R.loop = null; R.pos = 0; R.bpm = h.bpm || 84; salirEdicion(true); guardarLS('cv:ultimo', h.id);
  $('tTitulo').textContent = h.title || 'Sin título'; document.title = (h.title ? h.title + ' - ' : '') + 'Cuatro Voces'; $('tSub').textContent = 'Cambiar himno'; $('cLoop').checked = false; $('loopBox').hidden = true;
  if (pref.voz !== 'all' && !h.voices[pref.voz].some(k => !k.r)) pref.voz = 'all';
  aplicar(); pintaControles(); $('hoja').scrollTop = 0;
}
function aplicar() { song = P.transponer(base, tono); const p = R.pos, was = R.on; if (was) R.parar(); R.poner(song); R.pos = Math.min(p, song.length); dibujar(); if (was) R.tocar(false).then(estadoPlay); }

/* ---------- partitura ---------- */
function dibujar() {
  if (!song) return; const cont = $('score'), hoja = $('hoja'), st = getComputedStyle(cont), w = hoja.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight); if (w < 50) return;
  const wide = innerWidth >= 900, sp = (wide ? (pref.voz === 'all' ? 7.4 : 8.6) : (pref.voz === 'all' ? 6.1 : 6.9)) * pref.zoom, dpr = Math.min(3, devicePixelRatio || 1);
  L = P.componer(song, { voice: pref.voz, verse: estrofa, width: w / sp }); L.sp = sp; cont.innerHTML = ''; ren = []; lastSys = -1; const C = colores();
  const malos = new Set((base.warnings || []).filter(q => q.m > 0 || q.v).map(q => q.m));
  L.systems.forEach((s, i) => {
    const d = el('<div class="ren"><canvas></canvas></div>'), H = s.h * sp; d.style.height = H + 'px'; d.style.width = w + 'px'; const c = d.firstChild; c.width = Math.round(w * dpr); c.height = Math.round(H * dpr);
    const x = c.getContext('2d'); x.scale(dpr, dpr); P.pintar(x, s, sp, C);
    const caja = (cl, m) => { const q = el('<i class="' + cl + '"></i>'); Object.assign(q.style, { left: m.x * sp + 'px', width: (m.xe - m.x) * sp + 'px', top: (s.yTop - 1.5) * sp + 'px', height: (Math.max(s.yBot, s.lyBot) + 2 - s.yTop + 1.5) * sp + 'px' }); d.insertBefore(q, c); };
    s.ms.forEach(m => { if (loop && m.t >= loop[0] - 1e-6 && m.t < loop[1] - 1e-6) caja('rep', m); if (malos.has(m.mi) && edit) caja('mal', m); });
    if (edit && sel) { const n = s.notes.find(n => n.v === sel.v && n.i === sel.i); if (n) { const q = el('<i class="sel"></i>'); Object.assign(q.style, { left: (n.x - .9) * sp + 'px', top: (n.y - 1.5) * sp + 'px', width: 3 * sp + 'px', height: 3 * sp + 'px' }); d.append(q); } }
    d.onclick = e => { const b = d.getBoundingClientRect(), px = (e.clientX - b.left) / sp, py = (e.clientY - b.top) / sp; tocarHoja(s, px, py); };
    cont.append(d); ren.push({ d, s, hl: [], key: '' });
  });
  cont.setAttribute('aria-label', 'Partitura de ' + NOM[pref.voz]); marcar(true);
}
function tocarHoja(s, x, y) {
  if (edit) { const n = s.notes.map(n => ({ n, d: Math.hypot(n.x + .6 - x, (n.y - y) * .8) })).sort((a, b) => a.d - b.d)[0]; if (n && n.d < 5) { sel = { v: n.n.v, i: n.n.i }; const k = base.voices[sel.v][sel.i]; if (!k.r) R.suelta([[k.p]], .8); dibujar(); pintaEditor(); } return; }
  const c = s.cols.filter(c => c.x - 1 <= x).pop() || s.cols[0]; if (c) { R.ir(c.t); marcar(true); }
}
function marcar(fuerza) {
  if (!L || !song) return; const t = Math.max(R.on ? R.b0 < 0 ? 0 : 0 : 0, R.ahora()); let tt = Math.max(0, t); if (R.on && t < R.b0) tt = (R.wrapFrom && t < R.b0) ? Math.max(0, R.wrapFrom - (R.b0 - t)) : R.b0; if (!R.on && tt >= song.length - 1e-6) tt = -1;
  let idx = -1; const C = colores();
  ren.forEach((r, i) => {
    const hs = Video.resaltes(L, r.s, tt, C), key = hs.map(h => h.x.toFixed(2) + ',' + h.y.toFixed(1) + h.c).join('|'); if (hs.length) idx = i; if (key === r.key && !fuerza) return; r.key = key; r.hl.forEach(n => n.remove()); r.hl = hs.map(h => { const n = document.createElement('i'), sp = L.sp; Object.assign(n.style, { left: h.x * sp + 'px', top: h.y * sp + 'px', width: h.w * sp + 'px', height: h.h * sp + 'px', background: h.c, opacity: h.a, borderRadius: h.r * sp + 'px' }); r.d.prepend(n); return n; });
  });
  if (idx >= 0 && idx !== lastSys) { const box = $('hoja'), r = ren[idx].d, top = r.offsetTop, h = r.offsetHeight, vis = top >= box.scrollTop - 4 && top + h * 1.6 <= box.scrollTop + box.clientHeight; if ((R.on || fuerza) && !vis && !(lastSys < 0 && !R.on)) box.scrollTo({ top: Math.max(0, top - 16), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); lastSys = idx; }
  if (document.activeElement !== $('avance') || R.on) $('avance').value = Math.round(1000 * Math.max(0, tt < 0 ? song.length : tt) / song.length);
}
(function ciclo() { if (R.on) marcar(); requestAnimationFrame(ciclo); })();

/* ---------- controles ---------- */
function mezcla() {
  const v = pref.voz, m = pref.mezcla; if (v === 'all') return R.volumen({ S: 1, A: 1, T: 1, B: 1 });
  const o = {}; V.forEach(q => o[q] = q === v ? (m === 'sin' ? 0 : 1) : (m === 'sola' ? 0 : m === 'sin' ? .85 : .24)); R.volumen(o);
}
function estadoPlay() { const b = $('bPlay'); b.innerHTML = ico(R.on ? 'pausa' : 'play'); b.setAttribute('aria-label', R.on ? 'Pausa' : 'Tocar'); }
function seg(id, ops, cur, fn) { const c = $(id); c.innerHTML = ''; ops.forEach(([k, t]) => { const b = el('<button aria-pressed="' + (k === cur) + '">' + t + '</button>'); b.onclick = () => fn(k); c.append(b); }); }
function pintaControles() {
  document.documentElement.dataset.tema = pref.tema; document.body.dataset.voz = pref.voz; document.querySelector('meta[name=theme-color]').content = colores().marco; $('bTema').innerHTML = ico(pref.tema === 'oscuro' ? 'sol' : 'luna'); $('bTema').setAttribute('aria-label', 'Cambiar color de fondo. Ahora: ' + TEMAS.find(t => t[0] === pref.tema)[1]); seg('temas', TEMAS, pref.tema, ponTema); $('zN').textContent = Math.round(pref.zoom * 100) + '%'; $('zMenos').disabled = pref.zoom <= .61; $('zMas').disabled = pref.zoom >= 1.99;
  const nav = $('voces'); nav.innerHTML = ''; ['all', ...V].forEach(v => { const b = el('<button role="tab" data-v="' + v + '" aria-selected="' + (pref.voz === v) + '">' + (v === 'all' ? 'Todas' : NOM[v]) + '</button>'); b.disabled = song && v !== 'all' && !song.voices[v].length; b.onclick = () => { pref.voz = v; guardaPref(); mezcla(); sel = null; pintaControles(); dibujar(); if (edit) pintaEditor(); }; nav.append(b); });
  $('mezclas').hidden = pref.voz === 'all'; seg('mezclas', [['frente', 'Mi voz al frente'], ['sola', 'Solo mi voz'], ['sin', 'Sin mi voz']], pref.mezcla, k => { pref.mezcla = k; guardaPref(); mezcla(); pintaControles(); });
  const vs = $('vols'); vs.innerHTML = ''; V.forEach(v => { const l = el('<label data-v="' + v + '">' + NOM[v] + '<input type="range" min="0" max="100" value="' + Math.round(R.vol[v] * 100) + '"></label>'); l.lastChild.oninput = e => { R.volumen({ [v]: e.target.value / 100 }); $('mezclas').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', false)); }; vs.append(l); });
  $('vel').value = R.bpm; $('velN').textContent = R.bpm; $('velN').title = 'Negras por minuto';
  const nv = song ? song.verses : 0; $('secEstrofa').hidden = nv < 2; if (nv > 1) seg('estrofas', [...Array(nv).keys()].map(i => [i, i + 1]), estrofa, i => { estrofa = i; pintaControles(); dibujar(); });
  $('cSeguir').checked = pref.seguir; $('cConteo').checked = pref.conteo; $('cMetro').checked = pref.metro; $('tonoN').textContent = tono === 0 ? 'Original' : (tono > 0 ? '+' : '−') + Math.abs(tono);
  seg('timbres', [['piano', 'Piano'], ['organo', 'Órgano']], pref.timbre, k => { pref.timbre = R.timbre = k; guardaPref(); pintaControles(); });
  const W = (base && base.warnings) || [], ul = $('revisar'); ul.innerHTML = ''; W.forEach(w => { const b = el('<li><button>' + (w.v || w.m ? '<b>Compás ' + numC(w.m) + (w.v ? ', ' + NOM[w.v].toLowerCase() : '') + '.</b> ' : '') + esc(w.t) + '</button></li>'); b.firstChild.onclick = () => { panel(false); const m = song.measures[w.m]; if (m) { R.ir(m.t); lastSys = -2; marcar(true); } }; ul.append(b); });
  const av = $('aviso'), nW = new Set(W.map(w => w.m)).size; av.hidden = !W.length || edit; if (W.length) { av.innerHTML = '<b>' + (nW === 1 ? 'Hay 1 compás por revisar.' : 'Hay ' + nW + ' compases por revisar.') + '</b> Escúchalos antes de compartir este himno.<br><button class="bt">Revisar ahora</button>'; av.lastChild.onclick = entrarEdicion; }
  estadoPlay();
}
function ponTema(k) { pref.tema = k; guardaPref(); pintaControles(); dibujar(); }
const pick = () => base.measures[0].pickup ? 0 : 1, numC = m => m + pick();
const panel = on => { $('panel').classList.toggle('abierto', on); $('bPanel').setAttribute('aria-expanded', on); };
async function play() { if (R.on) { R.parar(); marcar(true); estadoPlay(); return; } if (!song) return; try { await R.tocar(pref.conteo); } catch (e) { toast('El navegador no permitió el sonido. Toca otra vez.'); } estadoPlay(); }
R.alFinal = () => { estadoPlay(); if (pref.seguir && estrofa < song.verses - 1) { estrofa++; pintaControles(); R.pos = 0; dibujar(); R.tocar(false).then(estadoPlay); } else marcar(true); };
const compas = d => { const t = Math.max(0, R.ahora()) + 1e-6, M = song.measures, i = Math.max(0, M.findIndex(m => t < m.t + m.d)); let j = d > 0 ? i + 1 : (t - M[i].t > .6 ? i : i - 1); j = Math.max(0, Math.min(M.length - 1, j)); R.ir(M[j].t); lastSys = -2; marcar(true); };
function velo(b) { b = Math.max(40, Math.min(160, Math.round(b))); R.velocidad(b); base.bpm = b; $('vel').value = b; $('velN').textContent = b; clearTimeout(velo.t); velo.t = setTimeout(() => { if (propios.some(h => h.id === base.id)) guardar(base); }, 800); }
function ponLoop() { if (!$('cLoop').checked) loop = null; else { const M = song.measures, a = Math.max(0, Math.min(M.length - 1, +$('lA').value - pick())), b = Math.max(a, Math.min(M.length - 1, +$('lB').value - pick())); loop = [M[a].t, M[b].t + M[b].d]; } R.loop = loop; dibujar(); }
$('bPlay').onclick = play; $('bInicio').innerHTML = ico('ini'); $('bAtras').innerHTML = ico('atras'); $('bAdelante').innerHTML = ico('adel'); $('bCerrar').innerHTML = ico('x');
$('bInicio').onclick = () => { R.ir(loop ? loop[0] : 0); lastSys = -2; marcar(true); $('hoja').scrollTop = loop ? $('hoja').scrollTop : 0; }; $('bAtras').onclick = () => compas(-1); $('bAdelante').onclick = () => compas(1);
$('bNota').onclick = () => { if (R.on) return; const t = R.pos >= song.length - 1e-6 ? 0 : R.pos, vs = pref.voz === 'all' ? V : [pref.voz], N = vs.map(v => song.voices[v].find(k => !k.r && k.t + k.d > t + 1e-6)).filter(Boolean); R.suelta(N.map(k => [k.p])); toast(N.map(k => P.nombreNota(k)).join('  ')); };
$('bPanel').onclick = () => panel(!$('panel').classList.contains('abierto')); $('bCerrar').onclick = () => panel(false); $('hoja').addEventListener('pointerdown', () => panel(false));
$('avance').oninput = e => { R.ir(e.target.value / 1000 * song.length); lastSys = -2; marcar(true); };
$('vel').oninput = e => velo(+e.target.value); $('vMenos').onclick = () => velo(R.bpm - 4); $('vMas').onclick = () => velo(R.bpm + 4);
$('cSeguir').onchange = e => { pref.seguir = e.target.checked; guardaPref(); }; $('cConteo').onchange = e => { pref.conteo = e.target.checked; guardaPref(); }; $('cMetro').onchange = e => { pref.metro = R.metro = e.target.checked; guardaPref(); };
$('cLoop').onchange = e => { $('loopBox').hidden = !e.target.checked; if (e.target.checked) { const t = Math.max(0, R.ahora()), i = Math.max(0, song.measures.findIndex(m => t < m.t + m.d - 1e-6)); $('lA').value = numC(i); $('lB').value = numC(Math.min(song.measures.length - 1, i + 3)); for (const q of ['lA', 'lB']) { $(q).min = numC(0); $(q).max = numC(song.measures.length - 1); } } ponLoop(); }; $('lA').onchange = $('lB').onchange = ponLoop;
const ponTono = d => { const n = Math.max(-6, Math.min(6, tono + d)); if (n === tono) return; tono = n; aplicar(); pintaControles(); }; $('tMenos').onclick = () => ponTono(-1); $('tMas').onclick = () => ponTono(1);
const zoom = d => { const h = $('hoja'), r = ren.find(r => r.d.offsetTop + r.d.offsetHeight > h.scrollTop), t = r ? r.s.t0 : 0; pref.zoom = Math.max(.6, Math.min(2, Math.round((pref.zoom + d) * 10) / 10)); guardaPref(); pintaControles(); dibujar(); const q = ren.find(r => r.s.t1 > t + 1e-6); if (q) h.scrollTop = ren[0] === q ? 0 : q.d.offsetTop - 10; }; $('zMenos').onclick = () => zoom(-.1); $('zMas').onclick = () => zoom(.1);
$('bTema').onclick = () => { const i = TEMAS.findIndex(t => t[0] === pref.tema), n = TEMAS[(i + 1) % 3]; ponTema(n[0]); toast('Fondo ' + n[1].toLowerCase()); };
$('bHimnos').onclick = () => { listar(); $('dHimnos').showModal(); }; $('bAbrir').onclick = $('bAbrir2').onclick = () => $('archivo').click();
document.querySelectorAll('[data-x]').forEach(b => { b.innerHTML = ico('x'); }); document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'dVideo') d.close(); }));
addEventListener('keydown', e => { if (e.target.matches('input:not([type=range]):not([type=checkbox]),textarea') || document.querySelector('dialog[open]')) return; if (e.code === 'Space' && !e.target.matches('button,input')) { e.preventDefault(); play(); } else if (!e.target.matches('input') && e.key === 'ArrowLeft') compas(-1); else if (!e.target.matches('input') && e.key === 'ArrowRight') compas(1); });
let rz, lastW = 0; new ResizeObserver(() => { const w = $('hoja').clientWidth; if (w === lastW) return; lastW = w; clearTimeout(rz); rz = setTimeout(dibujar, 80); }).observe($('hoja'));
document.addEventListener('visibilitychange', () => { if (document.hidden && R.on) { R.parar(); estadoPlay(); } });
function toast(t) { const q = $('toast'); q.textContent = t; q.classList.add('ver'); clearTimeout(toast.t); toast.t = setTimeout(() => q.classList.remove('ver'), 2600); }
function mensaje(h) { $('cMsg').innerHTML = h; $('dMsg').showModal(); }
function preguntar(t, si, fn) { mensaje('<h2>' + t + '</h2><p></p><button class="bt lleno ancho">' + si + '</button><button class="bt ancho">Cancelar</button>'); const b = $('cMsg').querySelectorAll('button'); b[0].onclick = () => { $('dMsg').close(); fn(); }; b[1].onclick = () => $('dMsg').close(); }

/* ---------- abrir archivos ---------- */
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
const DIGO = {
  escaneo: ['Este PDF es una foto', 'Por dentro no trae notas, solo una imagen, y leerla aquí daría notas equivocadas. Busca una versión en PDF digital o mándale la imagen a Claude para que la convierta en un archivo que esta app sí abre.'],
  dibujo: ['No puedo leer estas notas', 'El PDF guarda las notas como dibujos sueltos. Prueba con otra edición del himno o mándaselo a Claude para que lo convierta.'],
  nada: ['No encontré una partitura', 'Revisa que el PDF tenga pentagramas y notas, no solo letra o acordes.']
};
async function recibir(f) {
  if (!f) return; if (/^image\//.test(f.type)) return mensaje('<h2>Las imágenes no se abren aquí</h2><p>Mándale la imagen a Claude: la convierte en un archivo que esta app sí abre, y tú la revisas de oído.</p><button class="bt lleno ancho" onclick="dMsg.close()">Entendido</button>');
  R.parar(); $('dHimnos').open && $('dHimnos').close(); mensaje('<h2>Leyendo la partitura</h2><p>' + esc(f.name) + '</p><progress></progress>');
  try {
    let h; if (/\.json$/i.test(f.name) || f.type === 'application/json') { h = JSON.parse(await f.text()); if (!h.voices || !h.measures) throw Object.assign(new Error(), { code: 'json' }); }
    else { h = await Lector.leer(pdfjsLib, new Uint8Array(await f.arrayBuffer())); if (!h.title) h.title = f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' '); }
    const id = h.id || nuevoId(h.title), ya = todos().some(q => q.id === id), sigue = nid => { h.id = nid; guardar(h); abrir(h); resumen(h); };
    if (ya) { mensaje('<h2>Ya tienes este himno</h2><p>“' + esc(h.title) + '” está en tu lista. Si lo reemplazas, se pierden las correcciones que le hiciste.</p><button class="bt lleno ancho">Reemplazar</button><button class="bt ancho">Guardar como otro</button><button class="bt ancho">Cancelar</button>'); const b = $('cMsg').querySelectorAll('button'); b[0].onclick = () => { $('dMsg').close(); sigue(id); }; b[1].onclick = () => { $('dMsg').close(); let n = 2; while (todos().some(q => q.id === id + '-' + n)) n++; h.title += ' (' + n + ')'; sigue(id + '-' + n); }; b[2].onclick = () => $('dMsg').close(); return; }
    $('dMsg').close(); sigue(id);
  } catch (e) { console.error(e); const [t, d] = DIGO[e.code] || (e.name === 'PasswordException' ? ['El PDF tiene contraseña', 'Quítale la contraseña y vuelve a abrirlo.'] : e.code === 'json' ? ['Este archivo no es de Cuatro Voces', 'Abre un PDF o un archivo .json preparado para esta app.'] : ['No pude abrir el archivo', 'Puede estar dañado o no ser un PDF. Prueba a descargarlo otra vez.']); mensaje('<h2>' + t + '</h2><p>' + d + '</p><button class="bt lleno ancho" onclick="dMsg.close()">Entendido</button>'); if (!$('dMsg').open) $('dMsg').showModal(); }
}
function resumen(h) {
  const vs = V.filter(v => h.voices[v].some(k => !k.r)).map(v => NOM[v].toLowerCase()), n = new Set(h.warnings.map(w => w.m)).size;
  mensaje('<h2>' + esc(h.title) + '</h2><p>Leí ' + h.measures.length + ' compases, ' + (vs.length === 4 ? 'las cuatro voces' : 'estas voces: ' + vs.join(', ')) + (h.verses ? ' y ' + h.verses + (h.verses === 1 ? ' estrofa' : ' estrofas') : ', sin letra') + '. ' + (h.warnings.length ? '<b>Hay ' + n + (n === 1 ? ' compás' : ' compases') + ' por revisar.</b>' : 'Los tiempos de todos los compases cuadran.') + '</p><p>Escúchala una vez junto a la partitura original antes de compartirla.</p><button class="bt lleno ancho">Ver la partitura</button>'); $('cMsg').querySelector('button').onclick = () => $('dMsg').close();
}
$('archivo').onchange = e => { recibir(e.target.files[0]); e.target.value = ''; };
let arr = 0; addEventListener('dragenter', e => { e.preventDefault(); arr++; $('soltar').hidden = false; }); addEventListener('dragleave', () => { if (--arr <= 0) { arr = 0; $('soltar').hidden = true; } }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); arr = 0; $('soltar').hidden = true; recibir(e.dataTransfer.files[0]); });

/* ---------- compartir ---------- */
const limpio = s => (s || 'himno').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim();
function bajar(blob, nombre) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
$('bPDF').onclick = () => { bajar(P.crearPDF(song, pref.voz), limpio(song.title + ' - ' + NOM[pref.voz]) + '.pdf'); toast('PDF de ' + NOM[pref.voz].toLowerCase() + ' descargado'); };
$('bPublicar').onclick = () => { const T = todos(); bajar(new Blob(['/* Himnos de Cuatro Voces. Este archivo lo genera la app. */\nwindow.HIMNOS = ' + JSON.stringify(T) + ';\n'], { type: 'text/javascript' }), 'himnos.js'); toast('Descargué himnos.js con ' + T.length + (T.length === 1 ? ' himno' : ' himnos')); };
const vid = { que: 'una', formato: 'v', tema: null, estrofas: 'una', mezcla: 'frente' }; let corriendo = null;
$('bVideo').onclick = () => { R.parar(); estadoPlay(); panel(false); vid.tema = pref.tema; formVideo(); $('dVideo').showModal(); };
$('dVideo').addEventListener('close', () => { if (corriendo) corriendo.no = true; });
const opsVideo = v => { const vol = {}; V.forEach(q => vol[q] = v === 'all' ? 1 : q === v ? 1 : vid.mezcla === 'sola' ? 0 : .24); return { voice: v, vertical: vid.formato === 'v', tema: vid.tema, estrofas: vid.estrofas === 'todas' ? [...Array(song.verses).keys()] : [estrofa], bpm: R.bpm, vol, timbre: pref.timbre, conteo: pref.conteo }; };
function formVideo() {
  const c = $('cVideo'); c.innerHTML = '<canvas></canvas><div class="campo"><b>Voz</b><div class="seg" id="v1"></div></div><div class="campo"><b>Sonido</b><div class="seg" id="v2"></div></div><div class="campo"><b>Forma</b><div class="seg" id="v3"></div></div><div class="campo"><b>Fondo</b><div class="seg" id="v4"></div></div>' + (song.verses > 1 ? '<div class="campo"><b>Letra</b><div class="seg" id="v5"></div></div>' : '') + '<div class="campo"><b>Velocidad</b><div class="fila"><input type="range" min="40" max="160" id="v6" aria-label="Velocidad del video"><output id="v7"></output></div></div><button class="bt lleno ancho" id="v8"></button>';
  const re = (k, v) => { vid[k] = v; formVideo(); };
  seg('v1', [['una', NOM[pref.voz]], ['cuatro', 'Las cuatro, por separado']], vid.que, k => re('que', k)); seg('v2', [['frente', 'La voz al frente'], ['sola', 'Solo la voz']], vid.mezcla, k => re('mezcla', k)); if (vid.que === 'una' && pref.voz === 'all') c.children[2].hidden = true;
  seg('v3', [['v', 'Vertical, celular'], ['h', 'Horizontal']], vid.formato, k => re('formato', k)); seg('v4', TEMAS, vid.tema, k => re('tema', k)); if (song.verses > 1) seg('v5', [['una', 'Estrofa ' + (estrofa + 1)], ['todas', 'Todas las estrofas']], vid.estrofas, k => re('estrofas', k));
  const dur = () => { const n = vid.estrofas === 'todas' ? song.verses : 1, s = Math.round(song.length * n * 60 / R.bpm + 4); $('v7').textContent = R.bpm; $('v8').textContent = (vid.que === 'cuatro' ? 'Crear 4 videos de ' : 'Crear video de ') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }; $('v6').value = R.bpm; $('v6').oninput = e => { velo(+e.target.value); dur(); }; dur();
  const v = vid.que === 'cuatro' ? 'S' : pref.voz, ci = new Video.Cinta(song, { ...opsVideo(v), escala: .5 }), cv = c.querySelector('canvas'); cv.width = ci.W / 2; cv.height = ci.H / 2; ci.dibujar(cv.getContext('2d'), Math.min(4, song.length / 2)); $('v8').onclick = hacer;
}
async function hacer() {
  const L = vid.que === 'cuatro' ? V.filter(v => song.voices[v].length) : [pref.voz], c = $('cVideo'), tk = corriendo = { no: false }; const S = song, ops = L.map(opsVideo); const hechos = el('<div></div>');
  c.innerHTML = '<p id="vT" role="status"></p><progress max="1" value="0"></progress><p>Deja esta pantalla abierta hasta que termine.</p><button class="bt ancho">Cancelar</button>'; c.querySelector('button').onclick = () => { tk.no = true; formVideo(); }; c.append(hechos);
  let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch (e) {}
  try {
    for (const [i, v] of L.entries()) {
      const b = await Video.crear(S, ops[i], (p, t) => { if (tk.no) return; $('vT') && ($('vT').innerHTML = '<b>' + NOM[v] + '.</b> ' + t + (p > 0 && p < 1 ? ', ' + Math.round(p * 100) + '%' : '')); const g = c.querySelector('progress'); if (g) g.value = p; }, () => tk.no);
      const nombre = limpio(S.title + ' - ' + NOM[v]) + '.mp4', f = new File([b], nombre, { type: 'video/mp4' }), fila = el('<div class="listo"><b>' + NOM[v] + '</b></div>'), d = el('<button class="bt">Descargar</button>'); d.onclick = () => bajar(b, nombre);
      if (navigator.canShare && navigator.canShare({ files: [f] })) { const s = el('<button class="bt lleno">Compartir</button>'); s.onclick = () => navigator.share({ files: [f], title: S.title }).catch(() => {}); fila.append(s); } fila.append(d); hechos.append(fila); window.__video = b;
    }
    c.innerHTML = '<p><b>' + (L.length > 1 ? 'Tus videos están listos.' : 'Tu video está listo.') + '</b></p>'; c.append(hechos); const o = el('<button class="bt ancho" style="margin-top:14px">Crear otro</button>'); o.onclick = formVideo; c.append(o);
  } catch (e) { if (e.code !== 'cancelado') { console.error(e); c.innerHTML = '<p><b>No se pudo crear el video en este navegador.</b></p><p>Actualiza Chrome o prueba desde la computadora.</p>'; const o = el('<button class="bt ancho">Volver</button>'); o.onclick = formVideo; c.append(o); if (hechos.children.length) c.append(hechos); } }
  finally { if (corriendo === tk) corriendo = null; lock && lock.release(); }
}

/* ---------- corregir ---------- */
const DUR = [[.5, 'Corchea'], [.75, 'Corchea con puntillo'], [1, 'Negra'], [1.5, 'Negra con puntillo'], [2, 'Blanca'], [3, 'Blanca con puntillo'], [4, 'Redonda']];
function entrarEdicion() { R.parar(); if (tono) { tono = 0; } panel(false); edit = true; undo = []; base = JSON.parse(JSON.stringify(base)); $('barra').hidden = true; $('editor').hidden = false; const w = (base.warnings || []).find(q => q.v || q.m); sel = null; if (w) { const v = w.v || 'S', i = base.voices[v].findIndex(k => k.m === w.m); if (i >= 0) { sel = { v, i }; if (pref.voz !== 'all' && pref.voz !== v) pref.voz = v; } } aplicar(); pintaControles(); pintaEditor(); if (sel) { const q = document.querySelector('.sel'); q && q.scrollIntoView({ block: 'center' }); } }
function salirEdicion(callado) { if (!edit) return; edit = false; sel = null; $('barra').hidden = false; $('editor').hidden = true; if (!callado) { aplicar(); pintaControles(); } }
function cambio(fn) { undo.push(JSON.stringify(base)); fn(); revisar(); guardar(base); aplicar(); pintaControles(); pintaEditor(); }
function revisar() {
  const viejos = (base.warnings || []).filter(w => !w.q && !(sel && w.m === base.voices[sel.v][sel.i].m && w.v !== '')).filter(w => !/tiempos/.test(w.t)), nuevos = []; const M = base.measures, f = x => String(Math.round(x * 100) / 100);
  M.forEach((m, i) => { const s = {}; V.forEach(v => { const N = base.voices[v].filter(k => k.m === i); if (N.length) s[v] = N.reduce((a, k) => a + k.d, 0); }); V.forEach(v => { if (v in s && Math.abs(s[v] - m.d) > 1e-6) nuevos.push({ m: i, v, t: 'Esta voz suma ' + f(s[v]) + ' tiempos y el compás dura ' + f(m.d) + '.', q: 1 }); }); });
  base.warnings = [...viejos.filter(w => !nuevos.some(n => n.m === w.m && n.v === w.v)), ...nuevos].sort((a, b) => a.m - b.m);
}
function pintaEditor() {
  const e = $('editor'), k = sel && base.voices[sel.v][sel.i]; e.innerHTML = '<div class="fila"><b class="crece">' + (k ? NOM[sel.v] + ', compás ' + numC(k.m) + ': ' + P.nombreNota(k) : 'Toca la nota que quieres corregir') + '</b></div>'; const fila = () => { const d = el('<div class="fila"></div>'); e.append(d); return d; }, bt = (d, t, fn, on, lab) => { const b = el('<button class="bt"' + (on !== undefined ? ' aria-pressed="' + on + '"' : '') + (lab ? ' aria-label="' + lab + '" title="' + lab + '"' : '') + '>' + t + '</button>'); b.onclick = fn; d.append(b); return b; };
  if (k) {
    const N = base.voices[sel.v], recal = q => { q.p = Lector.midiOf(q.dia, q.alt); }, suena = () => { const q = base.voices[sel.v][sel.i]; if (!q.r) R.suelta([[q.p]], .8); };
    const a = fila(); if (!k.r) { bt(a, 'Subir', () => { cambio(() => { k.dia++; k.alt = P.keyAlt(k.dia % 7, base.fifths); recal(k); }); suena(); }); bt(a, 'Bajar', () => { cambio(() => { k.dia--; k.alt = P.keyAlt(k.dia % 7, base.fifths); recal(k); }); suena(); }); [[-1, '♭', 'Bemol'], [0, '♮', 'Natural'], [1, '♯', 'Sostenido']].forEach(([x, t, l]) => bt(a, t, () => { cambio(() => { k.alt = x; recal(k); }); suena(); }, k.alt === x, l)); }
    bt(a, k.r ? 'Poner nota' : 'Hacer silencio', () => cambio(() => { if (k.r) { delete k.r; const prev = N.slice(0, sel.i).reverse().find(q => !q.r) || N.find(q => !q.r); k.dia = prev ? prev.dia : 30; k.alt = P.keyAlt(k.dia % 7, base.fifths); recal(k); } else { k.r = true; delete k.l; delete k.b; delete k.tie; delete k.ss; delete k.se; } }));
    const b = fila(); DUR.forEach(([d, t]) => { const c = document.createElement('canvas'), z = 2; c.width = 26 * z; c.height = 32 * z; c.style.cssText = 'width:26px;height:32px;display:block'; const q = bt(b, '', () => cambio(() => { k.d = d; if (d === 1 || d >= 2 || d === 1.5) delete k.b; let t = N.find(x => x.m === k.m).t; N.filter(x => x.m === k.m).forEach(x => { x.t = Math.round(t * 1e4) / 1e4; t += x.d; }); if (k.dots) delete k.dots; }), k.d === d, t); q.append(c); const x = c.getContext('2d'), f = P.figura(d), G = GLIFOS.m; x.fillStyle = x.strokeStyle = k.d === d ? colores().sobre : colores().ink; x.scale(z, z); x.translate(6, 26); x.scale(6, 6); x.fill(new Path2D(G[f.h][1])); if (f.h !== 'h0') { x.lineWidth = .16; x.beginPath(); x.moveTo(1.1, -.15); x.lineTo(1.1, -3.5); x.stroke(); } if (f.f) { x.save(); x.translate(1.05, -3.5); x.fill(new Path2D(G.f1u[1])); x.restore(); } if (f.dots) { x.translate(1.6, -.5); x.fill(new Path2D(G.dot[1])); } });
    if (base.verses && !k.r) { const c = fila(), s = k.l && k.l[estrofa], i = el('<input type="text" aria-label="Sílaba" placeholder="Sílaba de la estrofa ' + (estrofa + 1) + '">'); i.value = s ? s.s + (s.h ? '-' : '') : ''; i.onchange = () => cambio(() => { const x = i.value.trim(), val = x ? (/-$/.test(x) ? { s: x.slice(0, -1), h: 1 } : { s: x }) : null; V.forEach(v => { const q = base.voices[v].find(q => !q.r && Math.abs(q.t - k.t) < 1e-6); if (q) { q.l = q.l || Array(base.verses).fill(null); q.l[estrofa] = val; } }); }); c.append(i); }
  }
  const z = fila(); const t = el('<input type="text" aria-label="Título del himno">'); t.value = base.title; t.onchange = () => { cambio(() => { base.title = t.value.trim() || base.title; }); $('tTitulo').textContent = base.title; }; if (!k) z.append(t); const ub = bt(z, 'Deshacer', () => { if (undo.length) { base = JSON.parse(undo.pop()); guardar(base); aplicar(); pintaControles(); pintaEditor(); $('tTitulo').textContent = base.title; } }); ub.disabled = !undo.length; if ((base.warnings || []).length) bt(z, 'Ya lo revisé', () => cambio(() => { const m = k ? k.m : null; base.warnings = m === null ? [] : base.warnings.filter(w => w.m !== m); base.ok = 1; })); const f = bt(z, 'Terminar', () => salirEdicion()); f.classList.add('lleno');
}
$('bEditar').onclick = entrarEdicion;

/* ---------- arranque ---------- */
mezcla(); const ini = todos(), ult = leerLS('cv:ultimo', null); if (ini.length) abrir(ini.find(h => h.id === ult) || ini[0]); else { pintaControles(); $('score').innerHTML = '<p>Abre una partitura en PDF para empezar.</p>'; }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__cv = { R, get song() { return song; }, get base() { return base; }, recibir, pref };
})();
