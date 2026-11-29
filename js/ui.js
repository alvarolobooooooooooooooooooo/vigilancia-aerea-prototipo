// Interfaz de la PWA. Movimiento según animate / apple-design: nada en el cambio de pestaña, presión 0,97 en
// 120 ms, empuje con gesto de volver, hojas con arrastre (goma + proyección de impulso), lista con FLIP.
import { T, CL } from './tokens.js';
import { ico, ICONOS, LOGO } from './iconos.js';
import { E, en, alerta, fuenteDe } from './estado.js';
import { $, $$, el, esc, fmtHora, fmtUTC, fmtFecha, zona, hace, pct, coord, dec, ESTADOS, decidida, vibrar, VIBRA_ALERTA } from './formato.js';

let F; // fuente de datos: demo.js o estacion.js
const P = new URLSearchParams(location.search);
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esMia = (a) => !a.por || a.por === E.usuario?.usuario || a.por === E.usuario?.nombre;
const puedeClasificar = () => E.modo === 'demo' || (E.usuario?.permisos ?? []).includes('alerts:classify');
const ROLES = { operator: 'Operador', supervisor: 'Supervisor', analyst: 'Analista', admin: 'Administrador' };
let tel, pila, raiz = null;

// ---------- Armazón ----------
export function montar(fuente) {
  F = fuente;
  if (P.get('marco') === '0') document.body.classList.add('sin-marco');
  document.body.innerHTML = `
    <div class="telefono"><div class="pantalla-tel" id="tel">
      <div class="isla"></div>
      <div class="estado-ios"><span class="num" id="reloj"></span><span class="der">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
        <svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor"/><rect x="24" y="4" width="1.5" height="4" rx=".75" fill="currentColor" opacity=".4"/></svg>
      </span></div>
      <div class="franja" id="franja" role="note"></div>
      <div class="pila" id="pila"></div>
      <div class="cubierta" id="cubierta">${LOGO}</div>
    </div></div>`;
  tel = $('#tel'); pila = $('#pila');
  // iOS no aplica :active (la presión de 0,97) si nadie escucha los toques: con esto la respuesta es inmediata.
  document.addEventListener('touchstart', () => {}, { passive: true });
  prepararHaptico();
  iniciarPantalla();
  pintarFranja(); aplicarTema();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);
  const reloj = () => { const d = new Date(); $('#reloj').textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  reloj(); setInterval(reloj, 10000);
  bordePila();
  escucharEventos();
  // Cubierta inmediata al salir (selector de apps): sin animación, tiene que tapar ya.
  const tapar = (si) => $('#cubierta').classList.toggle('visible', si);
  document.addEventListener('visibilitychange', () => tapar(document.hidden));
  addEventListener('pagehide', () => tapar(true));
  addEventListener('pageshow', () => tapar(false));
  // Bloqueo por inactividad.
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, () => (ultimoUso = Date.now()), { passive: true }));
  setInterval(() => { if (raiz && Date.now() - ultimoUso > E.config.bloqueoMin * 60000) bloquearAhora(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && raiz && Date.now() - ultimoUso > E.config.bloqueoMin * 60000) bloquearAhora(); });
  // Las evidencias no se arrastran ni se guardan con el menú contextual.
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.captura, .miniatura, .video')) e.preventDefault(); });
}
let ultimoUso = Date.now();
function bloquearAhora() { F.bloquear(); pantallaBloqueo(); }

/* Medidas reales de la pantalla en iPhone (lo mismo que resolvió BloK).
   - La app ocupa exactamente lo que se ve (visualViewport): la barra de pestañas queda pegada al borde de abajo,
     con su zona segura, y con el teclado abierto lo de abajo sube por encima del teclado.
   - Instalada, el iPhone a veces se queda con medidas viejas al volver de otra app o tras usar el teclado:
     si la pantalla quedó encogida se la obliga a medirse otra vez. */
function iniciarPantalla() {
  const raizDoc = document.documentElement;
  const instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const maximo = new Map();
  let ultimaCura = 0, curas = 0, reajustes = [];
  const escribiendo = () => !!document.activeElement?.matches?.('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])');
  const curar = () => { document.body.style.display = 'none'; void document.body.offsetHeight; document.body.style.display = ''; void document.body.offsetHeight; };
  const ajustar = () => {
    const vv = window.visualViewport;
    const sinZoom = !vv || Math.abs(vv.scale - 1) < 0.01;
    if (instalada && !escribiendo() && sinZoom) {
      const m = Math.max(maximo.get(innerWidth) || 0, innerHeight);
      maximo.set(innerWidth, m);
      if (innerHeight >= m - 4) curas = 0;
      else if (curas < 3 && Date.now() - ultimaCura > 500) { curas++; ultimaCura = Date.now(); curar(); }
    }
    if (!vv || !sinZoom) return;
    const tecleando = escribiendo() && innerHeight - vv.height > 120;
    // Barra de estado OPACA (apple-mobile-web-app-status-bar-style = default, como BloK): iOS pone la app debajo de la hora y
    // hasta el borde de abajo. Con la translúcida, en iOS reciente la app instalada quedaba 62 pt más corta que la
    // pantalla y abajo no se podía pintar nada (probado en un iPhone Pro Max).
    const alto = vv.height, arriba = Math.max(0, vv.offsetTop);
    raizDoc.style.setProperty('--vv-alto', `${Math.round(alto)}px`);
    raizDoc.style.setProperty('--vv-arriba', `${Math.round(arriba)}px`);
    raizDoc.toggleAttribute('data-teclado', tecleando);
    moverIndicador();
  };
  const pronto = () => { reajustes.forEach(clearTimeout); reajustes = [0, 150, 400, 1000].map((ms) => setTimeout(ajustar, ms)); };
  window.visualViewport?.addEventListener('resize', ajustar);
  window.visualViewport?.addEventListener('scroll', ajustar);
  ['resize', 'orientationchange', 'pageshow', 'focus'].forEach((t) => addEventListener(t, pronto));
  document.addEventListener('focusout', pronto);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pronto(); });
  ajustar();
}

function pintarFranja() {
  const c = E.config.clasificacion, f = $('#franja');
  f.textContent = c.texto; f.style.background = c.fondo; f.style.color = c.tinta;
  f.setAttribute('aria-label', `Clasificación: ${c.texto}`);
}
function aplicarTema() {
  const t = E.temaElegido === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'dia') : E.temaElegido;
  tel.dataset.tema = t; document.body.dataset.tema = t;
  // La zona de la hora (barra de estado opaca) sigue el tema elegido en la app, no solo el del sistema.
  // Se pone una etiqueta NUEVA en lugar de cambiar la vieja: es lo que hace más probable que el navegador la relea.
  const fondo = T.temas[t].fondo;
  const viejas = $$('meta[name="theme-color"]');
  if (viejas.length !== 1 || viejas[0].content !== fondo) {
    const m = document.createElement('meta');
    m.name = 'theme-color'; m.content = fondo;
    viejas.forEach((v) => v.replaceWith(document.createComment('theme-color')));
    document.head.append(m);
  }
  document.documentElement.style.backgroundColor = fondo;
}
// En el iPhone, la app instalada fija el color de la hora al abrirse (WebKit): para que el tema nuevo llegue
// también ahí, se recarga sola y vuelve a esta misma pestaña. Con datos reales eso pide Face ID otra vez.
const iosInstalada = () => navigator.standalone === true;
function recargarParaBarraDeEstado(pestana) {
  if (!iosInstalada()) return;
  sessionStorage.setItem('va-volver-a', pestana);
  setTimeout(() => location.reload(), 320); // después de que la pastilla del segmentado llegue a su sitio
}

function escucharEventos() {
  en('alerta:nueva', (a) => llegaAlerta(a));
  en('alerta:cambio', (a) => { refrescarFila(a); if (detalle?.id === a.id) repintarDetalle(); actualizarGlobo(); });
  en('alertas:todas', () => { refrescarAlertas(); actualizarGlobo(); });
  en('conexion', () => { $$('[data-zona="enlace"]').forEach((z) => (z.innerHTML = indicadorEnlace())); $$('[data-zona="desconexion"]').forEach((z) => (z.innerHTML = avisoDesconexion())); });
  en('fuentes', () => { if (E.pestana === 'fuentes' && vistas.length === 1) irA('fuentes'); });
  en('config', () => { pintarFranja(); aplicarTema(); });
  en('cola', () => $$('[data-cola]').forEach((n) => (n.innerHTML = textoCola())));
  en('aviso', (a) => aviso(a.titulo, a.texto, { icono: a.icono }));
  en('fase', (f) => { if (f === 'sin_sesion') pantallaLogin(); if (f === 'borrada') pantallaBorrado(); });
  setInterval(() => {
    $$('[data-hace]').forEach((s) => (s.textContent = `${fmtHora(s.dataset.hace)} · ${hace(s.dataset.hace)}`));
    $$('[data-hace-corto]').forEach((s) => (s.textContent = hace(s.dataset.haceCorto)));
    if (E.conexion.estado !== 'conectada' || Date.now() - E.conexion.ultimoMensaje > 12000) $$('[data-zona="desconexion"]').forEach((z) => (z.innerHTML = avisoDesconexion()));
  }, 1000);
}

// ---------- Resortes (skill apple-design) ----------
// Parámetros de diseñador de Apple: amortiguación (1 = sin rebote) y respuesta (s). Arrancan desde donde el ojo
// ve el elemento y con la velocidad del dedo: no hay costura entre arrastrar y soltar, y se pueden interrumpir.
function resorte({ desde, hasta, velocidad = 0, amortiguacion = 1, respuesta = 0.4, alCambiar, alTerminar }) {
  if (reducido) { alCambiar(hasta); alTerminar?.(); return { parar() {} }; }
  const w = (2 * Math.PI) / respuesta, k = w * w, c = 2 * amortiguacion * w;
  let x = desde - hasta, v = velocidad, t0 = performance.now(), vivo = true, id = 0;
  const paso = (t) => {
    if (!vivo) return;
    const dt = Math.min(0.064, (t - t0) / 1000); t0 = t;
    for (let s = dt; s > 1e-6; s -= 0.004) { const h = Math.min(0.004, s); v += (-k * x - c * v) * h; x += v * h; }
    if (Math.abs(x) < 0.4 && Math.abs(v) < 8) { vivo = false; alCambiar(hasta); alTerminar?.(); return; }
    alCambiar(hasta + x);
    id = requestAnimationFrame(paso);
  };
  id = requestAnimationFrame(paso);
  return { parar() { vivo = false; cancelAnimationFrame(id); } };
}
// Proyección de impulso de Apple: dónde se detendría lo que se lanzó con el dedo.
const proyectar = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
// Goma: pasado el borde, el elemento sigue cada vez menos al dedo.
const goma = (x, dim, c = 0.55) => (x * dim * c) / (dim + c * Math.abs(x));
function seguidor() {
  const h = [];
  return { add(v) { h.push({ v, t: performance.now() }); if (h.length > 6) h.shift(); },
    vel() { if (h.length < 2) return 0; const a = h[0], b = h[h.length - 1]; const dt = b.t - a.t; return dt > 0 ? ((b.v - a.v) / dt) * 1000 : 0; } };
}

// ---------- Háptica: Android vibra; en iPhone (iOS 18+) se usa el interruptor nativo, que da un toque del sistema ----------
let palanca = null;
function prepararHaptico() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if (!ios || navigator.vibrate) return;
  palanca = el('<label aria-hidden="true" style="position:fixed;left:-40px;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none"><input type="checkbox" switch tabindex="-1"></label>');
  document.body.append(palanca);
}
// Uno por acción, en el mismo instante que lo visual, nunca solo (siempre hay respuesta en pantalla).
function haptico(tipo = 'ligero') {
  if (navigator.vibrate) { vibrar({ ligero: 8, seleccion: 5, exito: [12, 40, 12], firme: 18 }[tipo]); return; }
  if (!palanca) return;
  palanca.click();
  if (tipo === 'exito') setTimeout(() => palanca.click(), 90);
}

// ---------- Pila de navegación (empuje con resorte + gesto de volver desde el borde) ----------
const vistas = [];
let animPila = null;
const anchoPila = () => pila.clientWidth || 393;
function montarRaiz(nodo) { animPila?.parar(); vistas.splice(0).forEach((v) => v.remove()); pila.innerHTML = ''; pila.append(nodo); vistas.push(nodo); detalle = null; }
// x: cuánto está corrida la vista de arriba (0 = en su lugar). La de abajo se mueve un 30 % y se oscurece un poco.
function posPila(arriba, abajo, x) {
  const w = anchoPila();
  arriba._x = x;
  arriba.style.transform = `translate3d(${x}px,0,0)`;
  if (!abajo) return;
  abajo.style.transform = `translate3d(${-0.3 * w * (1 - x / w)}px,0,0)`;
  const s = abajo.querySelector(':scope > .sombra-pila');
  if (s) s.style.opacity = String(0.18 * (1 - x / w));
}
function empujar(nodo) {
  const abajo = vistas[vistas.length - 1];
  nodo.insertAdjacentHTML('beforeend', '<div class="sombra-pila"></div>');
  if (!abajo.querySelector(':scope > .sombra-pila')) abajo.insertAdjacentHTML('beforeend', '<div class="sombra-pila"></div>');
  pila.append(nodo); vistas.push(nodo);
  animPila?.parar();
  if (reducido) { nodo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' }); return; }
  posPila(nodo, abajo, anchoPila());
  animPila = resorte({ desde: anchoPila(), hasta: 0, respuesta: 0.42, amortiguacion: 1, alCambiar: (x) => posPila(nodo, abajo, x) });
}
function volver(velocidad = 0) {
  if (vistas.length < 2) return;
  const arriba = vistas.pop(), abajo = vistas[vistas.length - 1];
  if (detalle && detalle.v === arriba) detalle = null;
  animPila?.parar();
  const fin = () => {
    arriba.dispatchEvent(new Event('desmontar')); arriba.remove();
    abajo.style.transform = ''; abajo.querySelector(':scope > .sombra-pila')?.style.setProperty('opacity', '0');
    if (vistas.length === 1 && E.pestana === 'alertas') refrescarAlertas();
  };
  if (reducido) { arriba.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease' }).onfinish = fin; return; }
  animPila = resorte({ desde: arriba._x ?? 0, hasta: anchoPila(), velocidad, respuesta: 0.38, amortiguacion: 1, alCambiar: (x) => posPila(arriba, abajo, x), alTerminar: fin });
}
function bordePila() {
  pila.addEventListener('pointerdown', (e) => {
    if (vistas.length < 2) return;
    const r = pila.getBoundingClientRect();
    if (e.clientX - r.left > 24) return;
    const arriba = vistas[vistas.length - 1], abajo = vistas[vistas.length - 2];
    animPila?.parar(); // se agarra a mitad de camino y sigue desde donde se ve
    const w = anchoPila(), inicio = arriba._x ?? 0, x0 = e.clientX, seg = seguidor();
    let x = inicio;
    pila.setPointerCapture(e.pointerId);
    const mover = (ev) => { x = Math.max(0, inicio + ev.clientX - x0); seg.add(ev.clientX); posPila(arriba, abajo, x); };
    const soltar = () => {
      pila.removeEventListener('pointermove', mover); pila.removeEventListener('pointerup', soltar); pila.removeEventListener('pointercancel', soltar);
      const v = seg.vel();
      if (x + proyectar(v) > w / 2) volver(v); // decide la velocidad, no solo la distancia
      else animPila = resorte({ desde: x, hasta: 0, velocidad: v, respuesta: 0.35, amortiguacion: 1, alCambiar: (n) => posPila(arriba, abajo, n) });
    };
    pila.addEventListener('pointermove', mover); pila.addEventListener('pointerup', soltar); pila.addEventListener('pointercancel', soltar);
  });
}

// ---------- Hojas desde abajo (resorte, arrastre 1:1, goma y proyección de impulso) ----------
function abrirHoja({ titulo, cuerpo, pie = '', alMontar }) {
  const velo = el('<div class="velo"></div>');
  const hoja = el(`<div class="hoja" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="asa"></div>
    <div class="cab"><h2>${titulo}</h2><button class="boton-icono cerrar" aria-label="Cerrar">${ico('x')}</button></div>
    <div class="cuerpo">${cuerpo}</div>${pie ? `<div class="pie">${pie}</div>` : ''}</div>`);
  velo.style.transition = 'none';
  tel.append(velo, hoja);
  const alto = hoja.offsetHeight;
  let y = alto, anim = null, abierta = true;
  const poner = (n) => { y = n; hoja.style.transform = `translate3d(0,${n}px,0)`; velo.style.opacity = String(Math.max(0, Math.min(1, 1 - n / alto))); };
  poner(alto);
  if (reducido) { poner(0); hoja.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); }
  else anim = resorte({ desde: alto, hasta: 0, respuesta: 0.35, amortiguacion: 1, alCambiar: poner });
  const cerrar = (luego, velocidad = 0) => {
    if (!abierta) return; abierta = false;
    anim?.parar();
    // Sale por el mismo camino por el que entró; sin rebote para no pasarse del borde.
    anim = resorte({ desde: y, hasta: alto, velocidad: typeof velocidad === 'number' ? velocidad : 0, respuesta: 0.3, amortiguacion: 1, alCambiar: poner,
      alTerminar: () => { hoja.remove(); velo.remove(); if (typeof luego === 'function') luego(); } });
  };
  velo.addEventListener('click', () => cerrar());
  $('.cerrar', hoja).addEventListener('click', () => cerrar());
  const agarrar = (e) => {
    if (e.target.closest('button')) return;
    anim?.parar(); // agarrarla a mitad de camino la detiene donde está
    const y0 = e.clientY, inicio = y, seg = seguidor();
    e.currentTarget.setPointerCapture(e.pointerId);
    const mover = (ev) => { const d = inicio + ev.clientY - y0; seg.add(ev.clientY); poner(d >= 0 ? d : goma(d, alto)); };
    const soltar = (ev) => {
      ev.currentTarget.removeEventListener('pointermove', mover); ev.currentTarget.removeEventListener('pointerup', soltar); ev.currentTarget.removeEventListener('pointercancel', soltar);
      const v = seg.vel();
      if (y + proyectar(v) > alto * 0.4) { cerrar(null, v); return; } // una sacudida basta
      // Vuelve a su sitio con la velocidad del dedo; aquí sí un poco de rebote, porque hubo impulso.
      anim = resorte({ desde: y, hasta: 0, velocidad: v, respuesta: 0.3, amortiguacion: 0.8, alCambiar: poner });
      if (Math.abs(y) > 8) haptico('ligero');
    };
    e.currentTarget.addEventListener('pointermove', mover); e.currentTarget.addEventListener('pointerup', soltar); e.currentTarget.addEventListener('pointercancel', soltar);
  };
  $('.asa', hoja).addEventListener('pointerdown', agarrar);
  $('.cab', hoja).addEventListener('pointerdown', agarrar);
  if (alMontar) alMontar(hoja, cerrar);
  return { hoja, cerrar };
}

// ---------- Avisos que bajan y se van solos ----------
let toastActual = null;
function aviso(titulo, texto = '', { icono = 'check', alTocar } = {}) {
  if (toastActual) toastActual.remove();
  const t = el(`<div class="toast" role="status">${ico(ICONOS[icono] ? icono : 'check')}<div><b>${esc(titulo)}</b>${esc(texto)}</div></div>`);
  tel.append(t); toastActual = t;
  const quitar = () => { t.classList.add('saliendo'); t.classList.remove('visible'); setTimeout(() => t.remove(), 200); };
  if (alTocar) { t.style.cursor = 'pointer'; t.addEventListener('click', () => { alTocar(); quitar(); }); }
  requestAnimationFrame(() => t.classList.add('visible'));
  setTimeout(quitar, 3200);
}

// ---------- Imágenes: demo al instante; estación descargada, verificada (SHA-256) y cifrada ----------
const imgs = new Map();
const cargando = new Set();
const srcDe = (a) => imgs.get(a.id) ?? F.srcInmediato(a);
function pedirImagen(a, conEnlaceLento = false) {
  if (srcDe(a) || cargando.has(a.id) || a.borrada) return;
  if (!conEnlaceLento && E.modo === 'estacion' && (E.conexion.estado !== 'conectada' || (E.conexion.latencia ?? 0) > 800)) return; // la lista no gasta datos con enlace malo
  cargando.add(a.id);
  F.imagen(a).then((r) => {
    cargando.delete(a.id);
    if (r.estado !== 'ok') return;
    imgs.set(a.id, r.src);
    $$(`[data-img="${a.id}"]`).forEach((n) => (n.tagName === 'IMG' ? (n.src = r.src) : (n.style.backgroundImage = `url("${r.src}")`)));
  });
}
function miniatura(a, lado = 72) {
  const [x1, y1, x2, y2] = a.b, W = a.w, H = a.h;
  const bw = x2 - x1, bh = y2 - y1;
  const S = Math.min(Math.max(Math.max(bw, bh) * 2.4, 64), Math.min(W, H));
  const k = lado / S;
  let ox = ((x1 + x2) / 2) * k - lado / 2, oy = ((y1 + y2) / 2) * k - lado / 2;
  ox = Math.max(0, Math.min(ox, W * k - lado)); oy = Math.max(0, Math.min(oy, H * k - lado));
  const src = srcDe(a);
  if (!src) queueMicrotask(() => pedirImagen(a));
  return `<div class="miniatura" data-img="${a.id}" style="${src ? `background-image:url('${src}');` : ''}background-size:${W * k}px ${H * k}px;background-position:${-ox}px ${-oy}px;width:${lado}px;height:${lado}px">
    <div class="esquinas" style="--c:${CL[a.cls].color};left:${x1 * k - ox - 3}px;top:${y1 * k - oy - 3}px;width:${bw * k + 6}px;height:${bh * k + 6}px"><i></i></div></div>`;
}

// ---------- Enlace ----------
function indicadorEnlace() {
  const c = E.conexion;
  if (c.estado !== 'conectada') return `<button class="enlace presiona" data-accion="enlace" aria-label="Sin conexión con la estación">${ico('wifiOff', 'chico')}<span>${c.estado === 'conectando' ? 'Conectando' : 'Sin señal'}</span></button>`;
  const ms = c.latencia ?? 0, n = !ms ? 4 : ms < 200 ? 4 : ms < 500 ? 3 : ms < 1000 ? 2 : 1;
  return `<button class="enlace presiona" data-accion="enlace" aria-label="Enlace con la estación${ms ? `, ${ms} milisegundos` : ''}"><span class="barras" data-n="${n}"><i></i><i></i><i></i><i></i></span><span class="num">${ms ? `${ms} ms` : 'En línea'}</span></button>`;
}
const textoCola = () => (E.cola ? `${E.cola} ${E.cola === 1 ? 'acción' : 'acciones'} por enviar` : 'Todo enviado');
function avisoDesconexion() {
  const c = E.conexion;
  const viejo = Math.round((Date.now() - c.ultimoMensaje) / 1000);
  if (c.estado === 'conectada' && viejo < 12) return '';
  const reint = c.proximo ? Math.max(0, Math.ceil((c.proximo - Date.now()) / 1000)) : null;
  const cola = E.cola ? ` · ${E.cola} ${E.cola === 1 ? 'acción' : 'acciones'} por enviar` : '';
  return `<div class="aviso-franja" role="status">${ico('wifiOff', 'chico')}<div><b>Datos desactualizados hace <span class="num">${viejo}</span> s</b>${c.estado === 'conectando' ? 'Conectando…' : `Sin conexión con la estación${reint !== null ? `. Reintento en ${reint} s` : ''}`}${cola}.</div></div>`;
}

// ---------- Raíz con pestañas ----------
// Cambiar de pestaña no desliza el contenido (son pares, no hay profundidad): lo que se mueve es la pastilla
// de la pestaña elegida, 250 ms ease-in-out. La primera vez se coloca sin animar.
const PESTANAS = [{ id: 'alertas', nombre: 'Alertas', icono: 'bell' }, { id: 'fuentes', nombre: 'Fuentes', icono: 'video' }, { id: 'mapa', nombre: 'Mapa', icono: 'map' }, { id: 'cuenta', nombre: 'Cuenta', icono: 'user' }];
let globoAntes = 0;
export function montarApp(pestana = 'alertas', { entrada = false } = {}) {
  raiz = el(`<section class="vista" id="raiz"><div id="contenido" style="flex:1;display:flex;flex-direction:column;min-height:0;position:relative"></div>
    <nav class="pestanas" role="tablist"><span class="indicador-pestana" aria-hidden="true"></span>${PESTANAS.map((p) => `<button class="pestana" role="tab" data-pestana="${p.id}" aria-selected="false"><span class="ico">${ico(p.icono, 'chico')}</span><span class="rotulo-pestana">${p.nombre}</span></button>`).join('')}</nav></section>`);
  montarRaiz(raiz);
  $$('.pestana', raiz).forEach((b) => b.addEventListener('click', () => { if (E.pestana !== b.dataset.pestana) irA(b.dataset.pestana); }));
  globoAntes = E.alertas.filter((a) => a.status === 'new').length;
  irA(pestana);
  requestAnimationFrame(() => { moverIndicador(false); requestAnimationFrame(() => $('.indicador-pestana', raiz)?.classList.add('listo')); });
  if (entrada) entrar($('#contenido', raiz));
  addEventListener('resize', () => moverIndicador(false));
}
function moverIndicador() {
  if (!raiz) return;
  const nav = $('.pestanas', raiz), ind = $('.indicador-pestana', nav), b = $(`[data-pestana="${E.pestana}"] .ico`, nav);
  if (!ind || !b) return;
  const r = b.getBoundingClientRect(), n = nav.getBoundingClientRect();
  ind.style.transform = `translate3d(${r.left - n.left}px, ${r.top - n.top}px, 0)`;
}
/** Al abrir la app (y solo entonces) el contenido entra escalonado: 300 ms, 40 ms entre piezas. */
function entrar(cont) {
  const piezas = [...$$('.encabezado, .subtitulo, .filtros, [data-zona="desconexion"] > *', cont), ...$$('.lista > *', cont).slice(0, 7)];
  piezas.forEach((p, i) => p.animate(reducido ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
    { duration: reducido ? 200 : 300, delay: reducido ? 0 : i * 40, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
}
function irA(id) {
  E.pestana = id;
  $$('.pestana', raiz).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pestana === id)));
  moverIndicador();
  const cont = $('#contenido', raiz);
  cont.innerHTML = '';
  cont.append({ alertas: pantallaAlertas, fuentes: pantallaFuentes, mapa: pantallaMapa, cuenta: pantallaCuenta }[id]());
  actualizarGlobo();
}
function actualizarGlobo() {
  if (!raiz) return;
  const n = E.alertas.filter((a) => a.status === 'new').length;
  const b = $('[data-pestana="alertas"]', raiz);
  let g = $('.globo', b);
  if (!n) { g?.remove(); b.setAttribute('aria-label', 'Alertas'); globoAntes = 0; return; }
  if (!g) { g = el('<span class="globo num"></span>'); b.append(g); }
  g.textContent = n > 99 ? '99+' : n;
  b.setAttribute('aria-label', `Alertas, ${n} nuevas`);
  // Sube el número: el globo aparece con un pequeño empujón (cambio de estado, no decoración).
  if (n > globoAntes && !reducido) g.animate([{ transform: 'scale(0.6)' }, { transform: 'scale(1.12)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  globoAntes = n;
}

// ---------- Alertas ----------
const FILTROS = [
  { id: 'pendientes', nombre: 'Por decidir', f: (a) => !decidida(a) },
  { id: 'escalated', nombre: 'Escaladas', f: (a) => a.status === 'escalated' },
  { id: 'confirmed', nombre: 'Confirmadas', f: (a) => a.status === 'confirmed' },
  { id: 'todas', nombre: 'Todas', f: () => true },
];
const pasaExtra = (a) => E.clases.has(a.cls) && (!E.fuenteFiltro || a.fuente === E.fuenteFiltro);
function visibles() {
  const v = E.alertas.filter((a) => FILTROS.find((f) => f.id === E.filtro).f(a) && pasaExtra(a));
  // En «Por decidir», las de zonas de prioridad alta primero (las geocercas priorizan).
  return E.filtro === 'pendientes' ? v.sort((a, b) => (a.prioridad === b.prioridad ? 0 : a.prioridad === 'high' ? -1 : 1)) : v;
}
function filaAlerta(a) {
  const f = fuenteDe(a.fuente);
  const pista = a.posibleDup && !decidida(a) ? `<span class="pista">${ico('copy', 'mini')}¿Duplicada de ${esc(a.posibleDup)}?</span>` : '';
  const rot = a.pendiente ? 'En cola' : ESTADOS[a.status];
  return el(`<button class="fila-alerta ${decidida(a) ? 'revisada' : ''}" data-id="${esc(a.id)}" aria-label="${CL[a.cls].nombre}, ${pct(a.conf)}, ${rot}">
    ${a.status === 'new' ? `<span class="marca-clase" style="background:${CL[a.cls].color}"></span>` : ''}
    ${miniatura(a)}
    <span class="texto">
      <span class="linea1">${CL[a.cls].nombre}<span class="conf num">· ${pct(a.conf)}</span></span>
      <span class="linea2">${esc(a.fuente)}${f ? ` · ${esc(f.nombre)}` : ''}</span>
      <span class="linea3 num" data-hace="${a.t}">${fmtHora(a.t)} · ${hace(a.t)}</span>${pista}
    </span>
    <span class="lado"><span class="rotulo ${a.status === 'new' ? 'nueva' : ''} ${a.status === 'escalated' || a.pendiente ? 'escalada' : ''}">${rot}</span>${ico('chevronRight', 'chico')}</span>
  </button>`);
}
function resumen() {
  const nuevas = E.alertas.filter((a) => a.status === 'new').length, vistas_ = E.alertas.filter((a) => a.status === 'seen').length, ult = E.alertas[0];
  return `${nuevas} ${nuevas === 1 ? 'nueva' : 'nuevas'}${vistas_ ? ` · ${vistas_} vista${vistas_ > 1 ? 's' : ''} sin decidir` : ''}${ult ? ` · última <span data-hace-corto="${ult.t}">${hace(ult.t)}</span>` : ''}`;
}
function pantallaAlertas() {
  const n = el(`<div style="display:flex;flex-direction:column;flex:1;min-height:0;position:relative">
    <div class="desplaza" id="desplazaAlertas">
      <div class="encabezado"><h1 class="titulo-grande">Alertas</h1><span data-zona="enlace">${indicadorEnlace()}</span></div>
      <p class="subtitulo" id="resumen">${resumen()}</p>
      <div data-zona="desconexion">${avisoDesconexion()}</div>
      <div class="filtros" role="toolbar" aria-label="Filtrar alertas" id="filtros"></div>
      <div class="lista" id="lista"></div>
    </div>
    <button class="boton-nuevas" id="botonNuevas">${ico('arrowUp', 'chico')}<span></span></button></div>`);
  pintarFiltros(n); pintarLista(n);
  const d = $('#desplazaAlertas', n);
  d.addEventListener('scroll', () => { if (d.scrollTop < 40) $('#botonNuevas', n).classList.remove('visible'); }, { passive: true });
  $('#botonNuevas', n).addEventListener('click', () => { d.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' }); $('#botonNuevas', n).classList.remove('visible'); });
  n.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) return abrirAlerta(b.dataset.id);
    if (b.dataset.filtro) { E.filtro = b.dataset.filtro; refrescarAlertas(); return; }
    if (b.dataset.accion === 'filtros') return hojaFiltros();
    if (b.dataset.accion === 'enlace') return hojaEnlace();
  });
  return n;
}
function pintarFiltros(n) {
  const extra = E.clases.size < 4 || E.fuenteFiltro;
  $('#filtros', n).innerHTML = FILTROS.map((f) => {
    const c = E.alertas.filter((a) => f.f(a) && pasaExtra(a)).length;
    return `<button class="filtro" data-filtro="${f.id}" aria-pressed="${E.filtro === f.id}">${f.nombre}${f.id !== 'todas' ? ` <span class="cuenta num">${c}</span>` : ''}</button>`;
  }).join('') + `<button class="filtro" data-accion="filtros" aria-pressed="${extra ? 'true' : 'false'}" aria-label="Más filtros">${ico('sliders', 'chico')}${extra ? 'Filtros activos' : 'Filtros'}</button>`;
}
function pintarLista(n) {
  const lista = $('#lista', n);
  lista.innerHTML = '';
  const v = visibles();
  if (!v.length) { lista.append(el(`<div class="vacio">${ico('circleCheck')}<b>Nada por decidir</b><span>Las alertas nuevas aparecen aquí al instante, aunque tengas otra pantalla abierta.</span></div>`)); return; }
  v.forEach((a) => lista.append(filaAlerta(a)));
}
function refrescarAlertas() {
  if (E.pestana !== 'alertas' || !raiz) return;
  const n = $('#contenido', raiz);
  if (!$('#lista', n)) return;
  $('#resumen', n).innerHTML = resumen();
  pintarFiltros(n); pintarLista(n);
}
function refrescarFila(a) {
  const vieja = raiz && $(`#lista [data-id="${CSS.escape(a.id)}"]`, raiz);
  if (vieja) vieja.replaceWith(filaAlerta(a));
  if (raiz && $('#resumen', raiz)) { $('#resumen', raiz).innerHTML = resumen(); pintarFiltros($('#contenido', raiz)); }
}

// Inserción de una alerta nueva: FLIP (solo transform/opacity), nunca animar la altura.
function llegaAlerta(a) {
  if (navigator.vibrate) vibrar(VIBRA_ALERTA); else haptico('exito'); // en iPhone solo suena si la app tiene el foco
  actualizarGlobo();
  const enLista = E.pestana === 'alertas' && vistas.length === 1 && raiz && $('#lista', raiz);
  if (!enLista) { aviso('Nueva alerta', `${CL[a.cls].nombre} · ${pct(a.conf)} · ${a.fuente}`, { icono: 'bell', alTocar: () => abrirAlerta(a.id) }); return; }
  const n = $('#contenido', raiz);
  $('#resumen', n).innerHTML = resumen(); pintarFiltros(n);
  if (!(FILTROS.find((f) => f.id === E.filtro).f(a) && pasaExtra(a))) return;
  const lista = $('#lista', n);
  $('.vacio', lista)?.remove();
  const d = $('#desplazaAlertas', n);
  const filas = [...lista.children];
  const antes = new Map(filas.map((f) => [f, f.getBoundingClientRect().top]));
  const nueva = filaAlerta(a);
  const indice = visibles().findIndex((x) => x.id === a.id);
  filas[indice] ? filas[indice].before(nueva) : lista.append(nueva);
  if (d.scrollTop > 40) {
    // No mover lo que el operador está leyendo: se ofrece el botón para subir.
    d.scrollTop += nueva.offsetHeight + 8;
    const btn = $('#botonNuevas', n);
    const k = E.alertas.filter((x) => x.status === 'new' && Date.now() - new Date(x.t) < 120000).length;
    $('span', btn).textContent = k > 1 ? `${k} alertas nuevas` : '1 alerta nueva';
    btn.classList.add('visible');
    return;
  }
  if (reducido) return;
  nueva.classList.add('recien');
  nueva.style.transition = 'none'; nueva.style.opacity = 0; nueva.style.transform = 'translateY(-8px)';
  filas.forEach((f) => { const dy = antes.get(f) - f.getBoundingClientRect().top; f.style.transition = 'none'; f.style.transform = `translateY(${dy}px)`; });
  nueva.getBoundingClientRect();
  requestAnimationFrame(() => {
    filas.forEach((f) => { f.style.transition = 'transform 250ms var(--ease-out)'; f.style.transform = ''; });
    nueva.style.transition = 'opacity 250ms var(--ease-out), transform 250ms var(--ease-out), background-color 1200ms var(--ease-out)';
    nueva.style.opacity = ''; nueva.style.transform = '';
    setTimeout(() => nueva.classList.remove('recien'), 700);
    setTimeout(() => { filas.forEach((f) => (f.style.transition = '')); nueva.style.transition = ''; }, 1900);
  });
}

function hojaFiltros() {
  const clases = Object.entries(CL).map(([k, v]) => `<button class="opcion" role="checkbox" data-clase="${k}" aria-checked="${E.clases.has(k)}"><span class="muestra" style="--c:${v.color}"></span><span>${v.plural}</span><span class="marca">${ico('check', 'mini')}</span></button>`).join('');
  const fuentes = [{ id: '', nombre: 'Todas las fuentes' }, ...E.fuentes].map((f) => `<button class="opcion" role="radio" data-fuente="${esc(f.id)}" aria-checked="${(E.fuenteFiltro || '') === f.id}"><span>${f.id ? `${esc(f.id)} · ${esc(f.nombre)}` : f.nombre}</span><span class="marca">${ico('check', 'mini')}</span></button>`).join('');
  abrirHoja({
    titulo: 'Filtrar alertas',
    cuerpo: `<div class="seccion" style="padding:0"><h2>Clase</h2>${clases}</div><div class="seccion" style="padding-left:0;padding-right:0"><h2>Fuente</h2>${fuentes}</div>`,
    pie: '<button class="boton fuerte grande ancho" data-ver></button><button class="boton suave ancho" data-limpiar>Quitar filtros</button>',
    alMontar(h, cerrar) {
      const contar = () => { $('[data-ver]', h).textContent = `Ver ${visibles().length} alertas`; };
      contar();
      h.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.clase) { E.clases.has(b.dataset.clase) ? E.clases.delete(b.dataset.clase) : E.clases.add(b.dataset.clase); if (!E.clases.size) E.clases.add(b.dataset.clase); b.setAttribute('aria-checked', String(E.clases.has(b.dataset.clase))); contar(); }
        if (b.dataset.fuente !== undefined) { E.fuenteFiltro = b.dataset.fuente || null; $$('[data-fuente]', h).forEach((x) => x.setAttribute('aria-checked', String(x === b))); contar(); }
        if ('ver' in b.dataset) { cerrar(); refrescarAlertas(); }
        if ('limpiar' in b.dataset) { E.clases = new Set(Object.keys(CL)); E.fuenteFiltro = null; cerrar(); refrescarAlertas(); }
      });
    },
  });
}
function hojaEnlace() {
  const c = E.conexion;
  const filas = c.estado === 'conectada'
    ? [['Estado', 'Conectado'], ['Latencia', c.latencia ? `${c.latencia} ms` : '–'], ['Último dato', `hace ${Math.round((Date.now() - c.ultimoMensaje) / 1000)} s`], ['Ruta', 'VPN de la unidad · TLS 1.3 + mTLS'], ['Estación', esc(E.config.estacion)]]
    : [['Estado', 'Sin conexión'], ['Último dato', `hace ${Math.round((Date.now() - c.ultimoMensaje) / 1000)} s`], ['Próximo intento', 'espera creciente: 1, 2, 4… hasta 30 s'], ['Acciones por enviar', String(E.cola)]];
  abrirHoja({ titulo: 'Enlace con la estación', cuerpo: `<div class="grupo">${filas.map(([k, v]) => `<div class="fila"><span class="eti">${k}</span><span class="val">${v}</span></div>`).join('')}</div>
    <p style="margin-top:16px">Si el enlace de una fuente baja de ${dec(E.config.umbralMbps)} Mb/s, su vista en vivo pasa sola a «Solo datos»: recuadros y miniaturas, sin video.</p>` });
}

// ---------- Detalle ----------
let detalle = null; // { id, v, k }
function abrirAlerta(id) {
  const a = alerta(id); if (!a) return;
  if (a.status === 'new' && puedeClasificar()) F.accion(id, { status: 'seen' }); // abrirla la marca como vista (queda auditado)
  const v = pantallaDetalle(alerta(id));
  empujar(v);
}
function pantallaDetalle(a) {
  const f = fuenteDe(a.fuente);
  const ancho = pila.clientWidth || 393, alto = Math.round((ancho * a.h) / a.w), k = ancho / a.w;
  const [x1, y1, x2, y2] = a.b;
  const ahora = new Date().toISOString();
  const marca = `${esc(E.usuario?.usuario ?? '')} · ${fmtFecha(ahora)} ${fmtHora(ahora).slice(0, 5)}${E.usuario?.dispositivo ? ` · ${esc(E.usuario.dispositivo)}` : ''}`;
  const src = srcDe(a);
  const z = E.zonas.find((x) => x.id === a.zona);
  const v = el(`<section class="vista">
    <header class="barra-nav"><button class="volver" data-volver>${ico('chevronLeft')}Alertas</button><span class="titulo num">${esc(a.id)}</span><span class="der">${puedeClasificar() ? `<button class="boton-icono" data-mas aria-label="Más acciones">${ico('more')}</button>` : ''}</span></header>
    <div class="desplaza" style="padding-bottom:${puedeClasificar() ? 132 : 48}px">
      <div class="captura" style="height:${alto}px" data-captura>
        <div class="lienzo" style="width:${ancho}px;height:${alto}px">
          <img data-img="${esc(a.id)}" ${src ? `src="${src}"` : ''} alt="Captura de ${esc(a.fuente)} con el recuadro de la detección" draggable="false">
          <div class="recuadro ${x1 / a.w > 0.62 ? 'der' : ''}" style="--c:${CL[a.cls].color};left:${x1 * k}px;top:${y1 * k}px;width:${(x2 - x1) * k}px;height:${(y2 - y1) * k}px">
            <span class="etiqueta num">${CL[a.cls].nombre.toUpperCase()} ${pct(a.conf)} · #${a.track}</span></div>
        </div>
        <div class="marca-agua" aria-hidden="true">${Array(40).fill(`<span>${marca}</span>`).join('')}</div>
        <span class="hora-cuadro num">Cuadro ${a.frame.toLocaleString('es')}</span>
        <div class="controles"><button data-clip aria-label="Ver clip">${ico('film', 'chico')}</button><button data-zoom aria-label="Acercar al recuadro">${ico('zoomIn', 'chico')}</button></div>
      </div>
      <div class="cabeza-detalle"><h1><span class="muestra" style="--c:${CL[a.cls].color}"></span>${CL[a.cls].nombre}</h1><span class="rotulo" data-rotulo style="margin-top:8px"></span></div>
      <div class="confianza"><span class="valor"><b class="num">${pct(a.conf)}</b> de confianza del detector</span>
        <div class="medidor" aria-hidden="true"><i style="width:${a.conf * 100}%"></i><u style="left:30%" title="Umbral 30 %"></u></div></div>
      <p class="descargo">${ico('info', 'chico')}<span>Detección automática: puede equivocarse. Mira la imagen antes de decidir; ninguna acción ocurre sola.</span></p>
      <div data-dup></div>
      <div class="integridad"><button class="fila grupo" data-custodia style="border-radius:12px">${ico('shieldCheck')}<span class="crece"><b style="font-weight:600">Verificando la captura…</b><small>Se compara su SHA-256 con el de la estación</small></span><span class="chev">${ico('chevronRight', 'chico')}</span></button></div>
      <div class="seccion"><h2>Datos</h2><div class="grupo">
        <div class="fila"><span class="eti">Hora local</span><span class="val num">${fmtHora(a.t)}<small>${fmtFecha(a.t)} · ${zona()}</small></span></div>
        <div class="fila"><span class="eti">Hora UTC</span><span class="val num">${fmtUTC(a.t)}</span></div>
        <div class="fila"><span class="eti">Fuente</span><span class="val">${esc(a.fuente)}<small>${esc(f?.nombre ?? '')}</small></span></div>
        <div class="fila"><span class="eti">ID de rastreo</span><span class="val num">#${a.track}<small>cuadro ${a.frame.toLocaleString('es')}</small></span></div>
        <div class="fila"><span class="eti">Ubicación</span><span class="val num">${a.geo ? `${coord(a.geo)}<small>± ${a.geo.err} m · calculada por la estación</small>` : 'Sin ubicación<small>la fuente no envía telemetría</small>'}</span></div>
        <div class="fila"><span class="eti">Modelo</span><span class="val">YOLO11s<small>${a.modelo === 'coco' ? 'base (COCO)' : 'reentrenado (VisDrone)'}</small></span></div>
        ${z ? `<div class="fila"><span class="eti">Zona</span><span class="val">${esc(z.nombre)}<small>prioridad ${esc(z.prioridad)}</small></span></div>` : ''}
      </div></div>
      <div class="seccion"><h2>Notas</h2><div class="grupo" data-notas></div></div>
      <div class="seccion"><h2>Historial</h2><div class="grupo" data-historial></div></div>
    </div>
    <div class="barra-acciones" data-barra></div>
  </section>`);
  detalle = { id: a.id, v };
  repintarDetalle();
  zoomable($('[data-captura]', v), a, k);
  F.imagen(a).then((r) => {
    const fila = $('[data-custodia]', v);
    const img = $('img[data-img]', v);
    const pon = (icono, titulo, sub, color) => { fila.innerHTML = `${ico(icono)}<span class="crece"><b style="font-weight:600${color ? `;color:${color}` : ''}">${titulo}</b><small class="num">${sub}</small></span><span class="chev">${ico('chevronRight', 'chico')}</span>`; };
    if (r.estado === 'ok') { imgs.set(a.id, r.src); img.src = r.src; pon('shieldCheck', 'Captura íntegra', `SHA-256 ${r.sha256.slice(0, 8)}…${r.sha256.slice(-4)} coincide${r.desdeCache ? ' · guardada cifrada' : ''}`); }
    else if (r.estado === 'no_coincide') { img.removeAttribute('src'); pon('shieldX', 'La captura no coincide', 'Su huella no es la que registró la estación. No se muestra; avisa a tu supervisor.', 'var(--peligroTinta)'); }
    else if (r.estado === 'borrada') pon('shieldAlert', 'Captura borrada por retención', 'Quedan los datos y la auditoría de la alerta.');
    else pon('shieldAlert', 'Sin señal', 'La captura se descargará y verificará al volver el enlace.');
  });
  v.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const x = alerta(a.id);
    if ('volver' in b.dataset) return volver();
    if ('mas' in b.dataset || 'cambiar' in b.dataset) return hojaMas(x);
    if ('custodia' in b.dataset) return hojaCustodia(x);
    if ('confirmar' in b.dataset) return decidir(x, 'confirmed');
    if ('falso' in b.dataset) return decidir(x, 'false_positive');
    if ('nota' in b.dataset) return hojaNota(x);
    if (b.dataset.ver) return abrirAlerta(b.dataset.ver);
    if (b.dataset.esdup) return decidir(x, 'duplicate', { duplicate_of: b.dataset.esdup });
    if ('clip' in b.dataset) return aviso('Clip de la alerta', 'Fase 2: se descarga de la estación y se verifica su SHA-256 antes de verlo.', { icono: 'film' });
  });
  return v;
}
function repintarDetalle() {
  if (!detalle) return;
  const a = alerta(detalle.id), v = detalle.v;
  const r = $('[data-rotulo]', v);
  r.textContent = a.pendiente ? 'En cola' : ESTADOS[a.status];
  r.className = `rotulo ${a.status === 'escalated' || a.pendiente ? 'escalada' : ''}`;
  const dup = a.posibleDup && !decidida(a) && puedeClasificar() ? alerta(a.posibleDup) : null;
  $('[data-dup]', v).innerHTML = dup ? `<div class="posible-dup"><h3>${ico('copy', 'chico')}¿Es el mismo objetivo que ${esc(dup.id)}?</h3>
    <p>Misma clase y fuente, ${Math.round((new Date(a.t) - new Date(dup.t)) / 1000)} s antes y casi en el mismo lugar. El rastreo lo perdió y le dio otro ID (#${dup.track} → #${a.track}).</p>
    <div class="acciones"><button class="boton suave" data-ver="${esc(dup.id)}">Ver ${esc(dup.id)}</button><button class="boton suave" data-esdup="${esc(dup.id)}">Es duplicada</button></div></div>` : '';
  $('[data-notas]', v).innerHTML = a.notas.map((n) => `<div class="fila"><span class="crece">${esc(n.texto)}<small>${esc(n.autor)} · ${fmtHora(n.t).slice(0, 5)}</small></span></div>`).join('') +
    (puedeClasificar() ? `<button class="fila" data-nota>${ico('notePlus')}<span class="crece">Añadir nota</span></button>` : a.notas.length ? '' : '<div class="fila"><span class="crece">Sin notas</span></div>');
  $('[data-historial]', v).innerHTML = a.historial.map((h) => `<div class="fila"><span class="eti num" style="width:64px">${fmtHora(h.t).slice(0, 5)}</span><span class="crece">${esc(h.que)}<small>${esc(h.quien)}</small></span></div>`).join('');
  const barra = $('[data-barra]', v);
  const clave = `${a.status}:${a.pendiente}`;
  if (detalle.ultimo && detalle.ultimo !== clave && !reducido) requestAnimationFrame(() => [...barra.children].forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 30, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' })));
  detalle.ultimo = clave;
  if (!puedeClasificar()) { barra.className = 'barra-acciones decidida'; barra.innerHTML = '<span class="decision">Solo lectura: tu rol no clasifica alertas.</span>'; return; }
  if (decidida(a)) {
    barra.className = 'barra-acciones decidida';
    const extra = a.status === 'duplicate' && a.dupDe ? ` de ${esc(a.dupDe)}` : '';
    barra.innerHTML = `<span class="decision"><b>${ESTADOS[a.status]}${extra}</b>${esMia(a) ? 'por ti' : `por ${esc(a.por)}`}${a.pendiente ? ' · se enviará al volver la señal' : ''}</span><button class="boton suave" data-cambiar>Cambiar</button>`;
  } else {
    barra.className = 'barra-acciones';
    barra.innerHTML = `<button class="boton suave grande" data-falso>Falso positivo</button><button class="boton fuerte grande" data-confirmar>Confirmar</button><button class="boton suave grande mas" data-mas aria-label="Más acciones">${ico('more')}</button>`;
  }
}
const TEXTO_ACCION = {
  confirmed: ['Confirmada', 'La decisión quedó en la auditoría.'], false_positive: ['Marcada como falso positivo', 'Servirá para reentrenar el modelo.'],
  duplicate: ['Marcada como duplicada', 'Se agrupó con la alerta original.'], escalated: ['Escalada a supervisor', 'El supervisor de turno recibió el aviso.'], seen: ['Queda como vista', 'Sigue en «Por decidir».'],
};
async function decidir(a, status, extra = {}) {
  haptico(status === 'confirmed' ? 'exito' : 'ligero');
  const r = await F.accion(a.id, { status, ...extra });
  const [t1, t2] = TEXTO_ACCION[status];
  if (r === 'en_cola') aviso('Guardada en el teléfono', 'Sin señal: se enviará sola al volver el enlace.', { icono: 'clock' });
  else if (r === 'enviada') aviso(t1, t2);
}
function hojaMas(a) {
  const op = (dato, icono, t, sub = '') => `<button class="fila" ${dato}>${ico(icono)}<span class="crece">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="chev">${ico('chevronRight', 'chico')}</span></button>`;
  const d = decidida(a);
  abrirHoja({
    titulo: d ? 'Cambiar la decisión' : 'Más acciones',
    cuerpo: `<div class="grupo">${d ? op('data-a="confirmed"', 'circleCheck', 'Confirmar') + op('data-a="false_positive"', 'circleX', 'Falso positivo') : ''}
      ${op('data-a="duplicate"', 'copy', 'Duplicada de otra alerta', 'El rastreo le dio otro ID al mismo objetivo')}
      ${op('data-a="escalated"', 'circleArrowUp', 'Escalar a supervisor', 'Le llega un aviso al supervisor de turno')}
      ${op('data-a="nota"', 'notePlus', 'Añadir nota')}
      ${!d && a.status !== 'seen' ? op('data-a="seen"', 'checkCheck', 'Dejarla como vista', 'Sin decidir todavía') : ''}</div>`,
    alMontar(h, cerrar) {
      h.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const q = b.dataset.a;
        if (q === 'duplicate') return cerrar(() => hojaDuplicada(a));
        if (q === 'escalated') return cerrar(() => hojaEscalar(a));
        if (q === 'nota') return cerrar(() => hojaNota(a));
        cerrar(() => decidir(a, q));
      });
    },
  });
}
function hojaDuplicada(a) {
  const cand = E.alertas.filter((x) => x.id !== a.id && x.cls === a.cls && x.fuente === a.fuente && x.status !== 'duplicate' && Math.abs(new Date(x.t) - new Date(a.t)) < 3600e3);
  abrirHoja({
    titulo: 'Duplicada de…',
    cuerpo: `<p>Elige la alerta original. Solo se muestran las de la misma clase y fuente de la última hora.</p>${cand.map((x) => `<button class="opcion" role="radio" aria-checked="${x.id === a.posibleDup}" data-c="${esc(x.id)}">${miniatura(x, 56)}<span><b style="font-weight:600">${esc(x.id)} · ${pct(x.conf)}</b><small class="num">${fmtHora(x.t)} · #${x.track} · ${ESTADOS[x.status]}${x.id === a.posibleDup ? ' · sugerida' : ''}</small></span><span class="marca">${ico('check', 'mini')}</span></button>`).join('') || '<p>No hay alertas parecidas en la última hora.</p>'}`,
    pie: '<button class="boton fuerte grande ancho" data-ok disabled>Marcar como duplicada</button>',
    alMontar(h, cerrar) {
      let elegida = a.posibleDup && cand.some((x) => x.id === a.posibleDup) ? a.posibleDup : null;
      const ok = $('[data-ok]', h);
      const pintar = () => { ok.disabled = !elegida; ok.textContent = elegida ? `Marcar como duplicada de ${elegida}` : 'Elige la alerta original'; };
      pintar();
      h.addEventListener('click', (e) => {
        const c = e.target.closest('[data-c]');
        if (c) { elegida = c.dataset.c; $$('[data-c]', h).forEach((x) => x.setAttribute('aria-checked', String(x === c))); pintar(); }
        if (e.target.closest('[data-ok]') && elegida) cerrar(() => decidir(a, 'duplicate', { duplicate_of: elegida }));
      });
    },
  });
}
function hojaEscalar(a) {
  abrirHoja({
    titulo: 'Escalar a supervisor',
    cuerpo: '<p>Le llega un aviso al supervisor de turno. La alerta queda escalada hasta que la resuelva.</p><div class="campo"><label for="motivo">Motivo (opcional)</label><textarea id="motivo" maxlength="2000" placeholder="Por ejemplo: se mueve hacia el acceso norte"></textarea></div>',
    pie: '<button class="boton fuerte grande ancho" data-ok>Escalar ahora</button>',
    alMontar(h, cerrar) {
      $('[data-ok]', h).addEventListener('click', () => {
        const m = $('#motivo', h).value.trim();
        cerrar(() => decidir(a, 'escalated', m ? { note: m } : {}));
      });
    },
  });
}
function hojaNota(a) {
  abrirHoja({
    titulo: 'Añadir nota',
    cuerpo: '<div class="campo"><label for="nota">Nota</label><textarea id="nota" maxlength="2000" placeholder="Lo que viste y por qué decidiste"></textarea><span class="ayuda">Queda en la auditoría con tu nombre y la hora. No se puede borrar.</span></div>',
    pie: '<button class="boton fuerte grande ancho" data-ok disabled>Guardar nota</button>',
    alMontar(h, cerrar) {
      const ta = $('#nota', h), ok = $('[data-ok]', h);
      ta.addEventListener('input', () => (ok.disabled = !ta.value.trim()));
      setTimeout(() => ta.focus({ preventScroll: true }), 320);
      ok.addEventListener('click', () => cerrar(async () => {
        const r = await F.accion(a.id, { note: ta.value.trim() });
        aviso('Nota guardada', r === 'en_cola' ? 'Se enviará al volver la señal.' : '', { icono: r === 'en_cola' ? 'clock' : 'check' });
      }));
    },
  });
}
async function hojaCustodia(a) {
  const h = F.huellaDe(a) ?? '';
  const { hoja } = abrirHoja({
    titulo: 'Cadena de custodia',
    cuerpo: `<p>La estación calcula la huella de la captura al crearla. Este teléfono la vuelve a calcular al descargarla: si alguien cambiara un solo píxel, no coincidiría.</p>
      <div class="grupo"><div class="fila"><span class="crece"><b style="font-weight:600">SHA-256</b><small class="num" style="word-break:break-all">${h ? `${h.slice(0, 32)}<br>${h.slice(32)}` : 'Captura borrada por retención'}</small></span>${ico('shieldCheck')}</div></div>
      <div class="seccion" style="padding-left:0;padding-right:0"><h2>Pasos</h2><div class="grupo" data-pasos><div class="fila"><span class="crece">Cargando…</span></div></div></div>`,
  });
  const pasos = await F.custodia(a);
  $('[data-pasos]', hoja).innerHTML = pasos ? pasos.map((p) => `<div class="fila"><span class="eti num" style="width:64px">${fmtHora(p.t)}</span><span class="crece">${esc(p.que)}<small>${esc(p.quien)}</small></span></div>`).join('')
    : '<div class="fila"><span class="crece">Sin señal: se cargará al volver el enlace</span></div>';
}

// Captura con zoom: doble toque o botón acerca al recuadro; pellizco y arrastre con goma en los bordes.
function zoomable(cont, a, k) {
  const lienzo = $('.lienzo', cont), rec = $('.recuadro', cont), et = $('.etiqueta', rec);
  const W = cont.clientWidth || pila.clientWidth || 393, H = parseFloat(cont.style.height);
  let z = 1, tx = 0, ty = 0;
  const aplicar = (anim) => {
    lienzo.style.transition = anim && !reducido ? 'transform 400ms var(--ease-hoja)' : 'none';
    lienzo.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    rec.style.borderWidth = `${2 / z}px`; et.style.transform = `scale(${1 / z})`; et.style.transformOrigin = rec.classList.contains('der') ? 'right bottom' : 'left bottom';
  };
  const lim = () => ({ minX: W - W * z, minY: H - H * z });
  const encerrar = () => { const l = lim(); tx = Math.min(0, Math.max(l.minX, tx)); ty = Math.min(0, Math.max(l.minY, ty)); };
  const alRecuadro = () => { const [x1, y1, x2, y2] = a.b; z = Math.min(6, Math.max(2, (0.35 * W) / ((x2 - x1) * k))); tx = W / 2 - ((x1 + x2) / 2) * k * z; ty = H / 2 - ((y1 + y2) / 2) * k * z; encerrar(); aplicar(true); };
  const reiniciar = () => { z = 1; tx = 0; ty = 0; aplicar(true); };
  const btn = $('[data-zoom]', cont);
  const icono = () => (btn.innerHTML = ico(z > 1.01 ? 'zoomOut' : 'zoomIn', 'chico'));
  btn.addEventListener('click', (e) => { e.stopPropagation(); z > 1.01 ? reiniciar() : alRecuadro(); icono(); });
  let ultimoToque = 0, base = null;
  const punteros = new Map();
  cont.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    cont.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.size === 1) {
      const t = performance.now();
      if (t - ultimoToque < 280) { z > 1.01 ? reiniciar() : alRecuadro(); icono(); ultimoToque = 0; return; }
      ultimoToque = t;
    }
    const ps = [...punteros.values()];
    base = { z, tx, ty, ps: ps.map((p) => ({ ...p })), d: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 };
  });
  cont.addEventListener('pointermove', (e) => {
    if (!punteros.has(e.pointerId) || !base) return;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ps = [...punteros.values()], r = cont.getBoundingClientRect();
    if (ps.length > 1 && base.d) {
      const nz = Math.min(8, Math.max(0.8, base.z * (Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) / base.d)));
      const mx = (ps[0].x + ps[1].x) / 2 - r.left, my = (ps[0].y + ps[1].y) / 2 - r.top;
      const bx = (base.ps[0].x + base.ps[1].x) / 2 - r.left, by = (base.ps[0].y + base.ps[1].y) / 2 - r.top;
      tx = mx - ((bx - base.tx) / base.z) * nz; ty = my - ((by - base.ty) / base.z) * nz; z = nz;
    } else if (z > 1.01) {
      const l = lim();
      let nx = base.tx + ps[0].x - base.ps[0].x, ny = base.ty + ps[0].y - base.ps[0].y;
      if (nx > 0) nx = goma(nx, W); if (nx < l.minX) nx = l.minX + goma(nx - l.minX, W);
      if (ny > 0) ny = goma(ny, H); if (ny < l.minY) ny = l.minY + goma(ny - l.minY, H);
      tx = nx; ty = ny;
    }
    aplicar(false);
  });
  const fin = (e) => {
    punteros.delete(e.pointerId);
    if (punteros.size) { const ps = [...punteros.values()]; base = { z, tx, ty, ps: ps.map((p) => ({ ...p })), d: 0 }; return; }
    base = null;
    if (z < 1) return reiniciar();
    encerrar(); aplicar(true); icono();
  };
  cont.addEventListener('pointerup', fin); cont.addEventListener('pointercancel', fin);
}

// ---------- Fuentes ----------
function pantallaFuentes() {
  const activas = E.fuentes.filter((f) => f.estado === 'transmitiendo').length;
  const n = el(`<div class="desplaza">
    <div class="encabezado"><h1 class="titulo-grande">Fuentes</h1><span data-zona="enlace">${indicadorEnlace()}</span></div>
    <p class="subtitulo">${activas} de ${E.fuentes.length} transmitiendo</p>
    <div data-zona="desconexion">${avisoDesconexion()}</div>
    <div class="lista" style="gap:16px;padding-top:16px">${E.fuentes.map((f) => {
      const sin = f.estado !== 'transmitiendo';
      const hud = Object.entries(f.conteo || {}).filter(([, v]) => v).map(([k, v]) => `<span class="hud-cuenta num"><span class="muestra" style="--c:${CL[k].color}"></span>${v}</span>`).join('');
      const estado = sin ? `<span class="mal">Sin señal desde ${hace(f.desde)}</span>`
        : `<span class="num">Transmitiendo · ${esc(f.res ?? '')} · ${f.fps ?? '–'} FPS${f.latencia ? ` · ${f.latencia} ms` : ''}${f.bajoConsumo ? ' · solo datos' : ''}</span>`;
      return `<button class="fuente presiona ${sin ? 'sin-senal' : ''}" data-fuente="${esc(f.id)}">
        <div class="vista-previa" data-mini="${esc(f.id)}">${sin ? `<div class="sobre">${ico('wifiOff')}<span>Última imagen ${fmtHora(f.desde).slice(0, 5)}</span></div>` : `<div class="hud">${hud}</div>`}</div>
        <div class="info"><b>${ico(f.tipo === 'camara' ? 'cctv' : 'video', 'mini')} ${esc(f.id)} · ${esc(f.nombre)}</b>${estado}</div></button>`;
    }).join('')}</div></div>`);
  E.fuentes.forEach((f) => F.miniaturaFuente(f.id).then((src) => { const d = $(`[data-mini="${CSS.escape(f.id)}"]`, n); if (src && d) d.style.backgroundImage = `url("${src}")`; }));
  n.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fuente) empujar(pantallaVivo(fuenteDe(b.dataset.fuente)));
    if (b.dataset.accion === 'enlace') hojaEnlace();
  });
  return n;
}

// ---------- En vivo ----------
function pantallaVivo(f) {
  const sin = f.estado !== 'transmitiendo';
  const hayVideo = Boolean(F.whep(f) || F.videoSimulado?.(f));
  let modo = f.bajoConsumo || !hayVideo ? 'datos' : 'video';
  let forzado = false;
  const v = el(`<section class="vista">
    <header class="barra-nav"><button class="volver" data-volver>${ico('chevronLeft')}Fuentes</button><span class="titulo">${esc(f.id)}</span><span class="der"><button class="boton-icono" data-max aria-label="Pantalla completa">${ico('maximize', 'chico')}</button></span></header>
    <div class="desplaza" style="padding-bottom:48px">
      <div class="video" data-video><img alt="Video de ${esc(f.id)}" draggable="false"><video playsinline muted autoplay class="oculto"></video><div data-cajas></div>
        <span class="esquina-sup num">${sin ? 'Sin señal' : `<span class="barras" data-n="${f.latencia > 400 ? 2 : f.latencia > 250 ? 3 : 4}"><i></i><i></i><i></i><i></i></span>${f.latencia ? dec(f.latencia / 1000 + 0.2) : '–'} s`}</span>
        <span class="esquina-inf num" data-modo-txt></span></div>
      <div class="margen" style="padding-top:16px"><div class="segmentado" role="group" aria-label="Modo"><span class="indicador"></span><button data-modo="video">Video</button><button data-modo="datos">Solo datos</button></div></div>
      <div data-auto></div>
      <div class="contadores">${Object.entries(CL).map(([k, x]) => `<div class="contador"><b data-cuenta="${k}">${sin ? '–' : f.conteo?.[k] ?? 0}</b><span><span class="muestra" style="--c:${x.color}"></span>${x.plural}</span></div>`).join('')}</div>
      <div class="seccion"><h2>Enlace</h2><div class="grupo">
        <div class="fila"><span class="eti">Latencia del video</span><span class="val num">${sin || !f.latencia ? '–' : `${f.latencia} ms`}</span></div>
        <div class="fila"><span class="eti">Ancho de banda</span><span class="val num">${sin || f.mbps == null ? '–' : `${dec(f.mbps)} Mb/s`}</span></div>
        <div class="fila"><span class="eti">Detector</span><span class="val">YOLO11s · ${esc(f.modelo)}<small>${sin ? '' : `${f.fps} FPS en la estación`}</small></span></div>
      </div></div>
      <div class="seccion"><h2>Alertas de esta fuente</h2></div>
      <div class="lista" data-alertas style="padding-bottom:16px"></div>
    </div></section>`);
  const lista = $('[data-alertas]', v);
  const suyas = E.alertas.filter((a) => a.fuente === f.id).slice(0, 4);
  suyas.length ? suyas.forEach((a) => lista.append(filaAlerta(a))) : lista.append(el('<div class="vacio" style="padding:24px"><span>Sin alertas en este turno.</span></div>'));
  const img = $('[data-video] img', v), video = $('[data-video] video', v), cajas = $('[data-cajas]', v);
  let quitarPistas = () => {}, timerMini = null, pc = null, sesionWhep = null;
  const AW = () => pila.clientWidth || 393;
  const pintarCajas = (p) => {
    const W = p.frame_size.width, H = p.frame_size.height, ancho = AW(), alto = (ancho * 9) / 16;
    const s = Math.max(ancho / W, alto / H), offX = (W * s - ancho) / 2, offY = (H * s - alto) / 2;
    const puestas = []; // si dos etiquetas chocan, la segunda va debajo; si tampoco cabe, solo el recuadro
    cajas.innerHTML = [...p.objects].sort((x, y) => y.confidence - x.confidence).map((o) => {
      const { x1, y1, x2, y2 } = o.bbox, der = x1 / W > 0.62;
      const texto = `${CL[o.class].nombre} ${Math.round(o.confidence * 100)} #${o.track_id}`, w = texto.length * 7 + 8;
      const lx = der ? x2 * s - offX - w : x1 * s - offX, ly = y1 * s - offY - 18, yb = y2 * s - offY;
      const libre = (y) => !puestas.some((r) => lx < r.x + r.w && lx + w > r.x && y < r.y + 18 && y + 18 > r.y);
      const pos = libre(ly) ? '' : libre(yb) ? 'abajo' : 'sin-etiqueta';
      if (pos !== 'sin-etiqueta') puestas.push({ x: lx, y: pos ? yb : ly, w });
      return `<div class="hud-caja ${der ? 'der' : ''} ${pos}" style="--c:${CL[o.class].color};left:${x1 * s - offX}px;top:${y1 * s - offY}px;width:${(x2 - x1) * s}px;height:${(y2 - y1) * s}px"><span class="num">${texto}</span></div>`;
    }).join('');
    const c = { person: 0, car: 0, motorcycle: 0, truck: 0 };
    p.objects.forEach((o) => c[o.class]++);
    Object.entries(c).forEach(([k, n]) => { const b = $(`[data-cuenta="${k}"]`, v); if (b) b.textContent = n; });
  };
  const parar = () => { quitarPistas(); quitarPistas = () => {}; clearInterval(timerMini); cerrarWhep(); };
  const cerrarWhep = () => { pc?.close(); pc = null; if (sesionWhep) fetch(sesionWhep, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {}); sesionWhep = null; video.classList.add('oculto'); img.classList.remove('oculto'); };
  const arrancar = async () => {
    parar();
    cajas.innerHTML = '';
    if (sin) { F.miniaturaFuente(f.id).then((s) => s && (img.src = s)); return; }
    const url = F.whep(f);
    if (modo === 'video' && url) {
      // WebRTC por WHEP (MediaMTX detrás del mismo origen): video ya anotado, objetivo < 1 s. Sin STUN públicos.
      try {
        pc = new RTCPeerConnection({ iceServers: [] });
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.ontrack = (ev) => { video.srcObject = ev.streams[0]; video.classList.remove('oculto'); img.classList.add('oculto'); };
        await pc.setLocalDescription(await pc.createOffer());
        await new Promise((ok) => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 1500); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }; });
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp, credentials: 'same-origin' });
        if (!r.ok) throw new Error(`WHEP ${r.status}`);
        sesionWhep = r.headers.get('Location') ? new URL(r.headers.get('Location'), url).toString() : null;
        await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
      } catch { aviso('No se pudo abrir el video', 'Se muestra «Solo datos».', { icono: 'alert' }); modo = 'datos'; pintarModo(); }
      return;
    }
    if (modo === 'video' && F.videoSimulado) { img.src = F.videoSimulado(f); quitarPistas = F.suscribirPistas(f.id, pintarCajas); return; }
    // Solo datos: miniatura cada 2 s + recuadros en vivo por WebSocket.
    const traer = () => F.miniaturaFuente(f.id).then((s) => s && (img.src = s));
    traer(); timerMini = setInterval(traer, 2000);
    quitarPistas = F.suscribirPistas(f.id, pintarCajas);
  };
  const seg = $('.segmentado', v), ind = $('.indicador', seg);
  const pintarModo = () => {
    $$('[data-modo]', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
    const b = $(`[data-modo="${modo}"]`, seg);
    ind.style.width = `${b.offsetWidth}px`; ind.style.transform = `translateX(${b.offsetLeft}px)`;
    $('[data-video]', v).classList.toggle('bajo', modo === 'datos');
    $('[data-modo-txt]', v).textContent = sin ? 'Última imagen recibida' : modo === 'video' ? (F.whep(f) ? `WebRTC · ${f.res} · ${f.fps} FPS` : 'Video anotado (demostración)') : 'Miniatura cada 2 s · recuadros en vivo';
    $('[data-auto]', v).innerHTML = modo === 'datos' && !forzado && !sin && (f.bajoConsumo || !hayVideo)
      ? `<div class="aviso-franja">${ico('info', 'chico')}<div><b>${hayVideo ? 'Cambió sola a «Solo datos»' : 'Solo datos'}</b>${hayVideo ? `El enlace bajó de ${dec(E.config.umbralMbps)} Mb/s (ahora ${dec(f.mbps ?? 0)}). Ves recuadros y miniaturas sin gastar en video.` : 'La estación no publica video para esta fuente.'}</div></div>` : '';
    arrancar();
  };
  requestAnimationFrame(() => { ind.style.transition = 'none'; pintarModo(); requestAnimationFrame(() => (ind.style.transition = '')); });
  v.addEventListener('desmontar', parar);
  v.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('volver' in b.dataset) return volver();
    if (b.dataset.modo) { if (b.dataset.modo === 'video' && !hayVideo) return aviso('Sin video', 'La estación no publica video para esta fuente.', { icono: 'info' }); if (modo === b.dataset.modo) return; forzado = true; modo = b.dataset.modo; haptico('seleccion'); return pintarModo(); }
    if (b.dataset.id) return abrirAlerta(b.dataset.id);
    if ('max' in b.dataset) { const d = $('[data-video]', v); (d.requestFullscreen?.() ?? d.webkitRequestFullscreen?.())?.catch?.(() => {}); }
  });
  return v;
}

// ---------- Mapa (fase 2) ----------
function pantallaMapa() {
  const demo = E.modo === 'demo';
  const n = el(`<div style="position:relative;flex:1;min-height:0">
    <div class="mapa" data-mapa><canvas></canvas><svg class="capa" data-capa></svg></div>
    <div class="mapa-flota" style="top:8px"><div class="panel-flota mapa-titulo"><b>Mapa</b><span>${demo ? 'Sin conexión · Uyuca 1:25 000 · 84 MB en el teléfono' : 'Posiciones calculadas por la estación · sin mapa base guardado (fase 2: PMTiles)'}</span></div></div>
    <div class="mapa-botones" style="top:88px"><button class="panel-flota" data-centrar aria-label="Centrar en el dron">${ico('locate', 'chico')}</button></div>
    <div class="ficha-mapa panel-flota" data-ficha style="bottom:106px"></div></div>`);
  requestAnimationFrame(() => (demo ? mapaDemo(n) : mapaReal(n)));
  return n;
}
function fichaMapa(n, id) {
  const ficha = $('[data-ficha]', n), a = alerta(id);
  if (!a) { ficha.classList.remove('visible'); return; }
  ficha.innerHTML = `${miniatura(a, 56)}<span><b style="font-weight:600">${CL[a.cls].nombre} · ${pct(a.conf)}</b><br><span style="font-size:14px;color:var(--tinta2)" class="num">${esc(a.id)} · ${hace(a.t)} · ± ${a.geo ? a.geo.err : '–'} m</span></span><button class="boton suave" data-abrir="${esc(a.id)}">Abrir</button>`;
  ficha.classList.add('visible'); haptico('seleccion');
}
function mapaComun(n) {
  $('[data-capa]', n).addEventListener('click', (e) => { const g = e.target.closest('[data-det]'); g ? fichaMapa(n, g.dataset.det) : $('[data-ficha]', n).classList.remove('visible'); });
  $('[data-ficha]', n).addEventListener('click', (e) => { const b = e.target.closest('[data-abrir]'); if (b) abrirAlerta(b.dataset.abrir); });
  $('[data-centrar]', n).addEventListener('click', () => aviso('Centrado en el dron', E.modo === 'demo' ? 'Rumbo 352° · cámara a −62°' : 'Según la última telemetría', { icono: 'locate' }));
}
// Demostración: curvas de nivel dibujadas (como un mapa topográfico guardado) y posiciones de ejemplo.
function mapaDemo(n) {
  const caja = $('[data-mapa]', n), cv = $('canvas', caja), svg = $('[data-capa]', caja);
  const W = caja.clientWidth, H = caja.clientHeight, dpr = devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const noche = tel.dataset.tema === 'noche';
  const colinas = [[0.28, 0.3, 0.22, 900], [0.75, 0.22, 0.18, 700], [0.6, 0.68, 0.25, 820], [0.15, 0.8, 0.16, 520], [0.9, 0.85, 0.2, 610], [0.45, 0.48, 0.1, 300]];
  const alt = (x, y) => { let h = 1200; for (const [cx, cy, r, a] of colinas) { const dx = x / W - cx, dy = (y / H - cy) * (H / W); h += a * Math.exp(-(dx * dx + dy * dy) / (2 * r * r)); } return h + 40 * Math.sin(x / 37) * Math.cos(y / 53); };
  g.fillStyle = noche ? '#15181a' : '#ecebe5'; g.fillRect(0, 0, W, H);
  const paso = 5, cols = Math.ceil(W / paso) + 1, filas = Math.ceil(H / paso) + 1, val = new Float32Array(cols * filas);
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) val[j * cols + i] = alt(i * paso, j * paso);
  for (let nivel = 1240; nivel < 2200; nivel += 40) {
    const indice = nivel % 200 === 0;
    g.strokeStyle = noche ? (indice ? '#4a5157' : '#2c3237') : (indice ? '#b49e7c' : '#d3c6ae'); g.lineWidth = indice ? 1.4 : 0.8; g.beginPath();
    for (let j = 0; j < filas - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = val[j * cols + i], b = val[j * cols + i + 1], c = val[(j + 1) * cols + i + 1], d = val[(j + 1) * cols + i];
      const caso = (a > nivel) * 8 + (b > nivel) * 4 + (c > nivel) * 2 + (d > nivel);
      if (caso === 0 || caso === 15) continue;
      const x = i * paso, y = j * paso, t = (p, q) => (nivel - p) / (q - p);
      const ar = [x + paso * t(a, b), y], de = [x + paso, y + paso * t(b, c)], ab = [x + paso * t(d, c), y + paso], iz = [x, y + paso * t(a, d)];
      const segs = { 1: [iz, ab], 2: [ab, de], 3: [iz, de], 4: [ar, de], 5: [iz, ar, ab, de], 6: [ar, ab], 7: [iz, ar], 8: [iz, ar], 9: [ar, ab], 10: [iz, ab, ar, de], 11: [ar, de], 12: [iz, de], 13: [ab, de], 14: [iz, ab] }[caso];
      for (let s = 0; s < segs.length; s += 2) { g.moveTo(...segs[s]); g.lineTo(...segs[s + 1]); }
    }
    g.stroke();
  }
  g.lineCap = 'round';
  g.strokeStyle = noche ? '#2d4c66' : '#8fb3d1'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-10, H * 0.62); g.bezierCurveTo(W * 0.25, H * 0.55, W * 0.4, H * 0.75, W * 0.62, H * 0.6); g.bezierCurveTo(W * 0.8, H * 0.48, W * 0.9, H * 0.52, W + 10, H * 0.44); g.stroke();
  g.strokeStyle = noche ? '#5a6168' : '#ffffff'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(W * 0.05, -10); g.bezierCurveTo(W * 0.2, H * 0.25, W * 0.55, H * 0.2, W * 0.5, H * 0.45); g.bezierCurveTo(W * 0.45, H * 0.7, W * 0.75, H * 0.75, W * 0.7, H + 10); g.stroke();
  g.strokeStyle = noche ? '#2c3237' : '#c9bfae'; g.lineWidth = 1; g.stroke();
  const tinta = noche ? '#F1F3F4' : '#111417', fondo = noche ? '#0D0F11' : '#fff';
  const det = [{ id: 'A-0148', cls: 'person', x: 0.47, y: 0.4, err: 14 }, { id: 'A-0146', cls: 'person', x: 0.43, y: 0.37, err: 14 }, { id: 'A-0144', cls: 'car', x: 0.52, y: 0.5, err: 30 }, { id: 'A-0142', cls: 'car', x: 0.66, y: 0.74, err: 46 }];
  svg.innerHTML = `
    <polygon points="${W * 0.36},${H * 0.3} ${W * 0.6},${H * 0.27} ${W * 0.64},${H * 0.46} ${W * 0.4},${H * 0.5}" fill="${tinta}" fill-opacity=".06" stroke="${tinta}" stroke-width="1.5" stroke-dasharray="6 4"/>
    <text x="${W * 0.37}" y="${H * 0.29 - 6}" fill="${tinta}" font-size="12" font-weight="700" letter-spacing=".06em">ACCESO NORTE · PRIORIDAD ALTA</text>
    <polygon points="${W * 0.55},${H * 0.66} ${W * 0.8},${H * 0.64} ${W * 0.78},${H * 0.82} ${W * 0.57},${H * 0.84}" fill="${tinta}" fill-opacity=".04" stroke="${tinta}" stroke-width="1.5" stroke-dasharray="6 4"/>
    <text x="${W * 0.56}" y="${H * 0.86 + 14}" fill="${tinta}" font-size="12" font-weight="700" letter-spacing=".06em">CAMINO AL LLANO</text>
    <polygon points="${W * 0.38},${H * 0.33} ${W * 0.58},${H * 0.33} ${W * 0.66},${H * 0.55} ${W * 0.3},${H * 0.55}" fill="${tinta}" fill-opacity=".08" stroke="${tinta}" stroke-opacity=".4"/>
    ${det.map((d) => puntoSvg(d.id, d.cls, d.x * W, d.y * H, d.err, fondo)).join('')}
    ${dronSvg(W * 0.48, H * 0.62, -8, 'DRN-01 · 120 m', tinta, fondo)}
    <g transform="translate(16, ${H - 120})"><rect width="80" height="4" fill="${tinta}"/><rect width="40" height="4" fill="${fondo}" stroke="${tinta}"/><text y="-6" fill="${tinta}" font-size="12" font-weight="600">200 m</text></g>`;
  mapaComun(n);
}
const puntoSvg = (id, cls, x, y, r, fondo) => `<g data-det="${esc(id)}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${r}" fill="${CL[cls].color}" fill-opacity=".14" stroke="${CL[cls].color}" stroke-opacity=".7"/>
  <circle cx="${x}" cy="${y}" r="6" fill="${CL[cls].color}" stroke="${fondo}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="22" fill="transparent"/></g>`;
const dronSvg = (x, y, rumbo, texto, tinta, fondo) => `<g transform="translate(${x},${y}) rotate(${rumbo})"><path d="M0 -16 L11 12 L0 6 L-11 12 Z" fill="${tinta}" stroke="${fondo}" stroke-width="2" stroke-linejoin="round"/></g><text x="${x + 16}" y="${y + 24}" fill="${tinta}" font-size="12" font-weight="700">${esc(texto)}</text>`;
// Estación: sin mapa base todavía se dibujan las posiciones reales sobre una cuadrícula con escala (nada inventado).
function mapaReal(n) {
  const caja = $('[data-mapa]', n), cv = $('canvas', caja), svg = $('[data-capa]', caja);
  const W = caja.clientWidth, H = caja.clientHeight, noche = tel.dataset.tema === 'noche';
  const tinta = noche ? '#F1F3F4' : '#111417', fondo = noche ? '#0D0F11' : '#fff';
  const pts = E.alertas.filter((a) => a.geo && !['false_positive', 'duplicate'].includes(a.status));
  const drones = E.fuentes.filter((f) => f.telemetria);
  const todos = [...pts.map((a) => [a.geo.lat, a.geo.lon]), ...drones.map((f) => [f.telemetria.lat, f.telemetria.lon]), ...E.zonas.flatMap((z) => z.poligono || [])];
  const g = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
  g.fillStyle = noche ? '#15181a' : '#ecebe5'; g.fillRect(0, 0, W, H);
  if (!todos.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="${tinta}" font-size="16">Sin detecciones con ubicación todavía</text>`; mapaComun(n); return; }
  const lat0 = todos.reduce((s, p) => s + p[0], 0) / todos.length, lon0 = todos.reduce((s, p) => s + p[1], 0) / todos.length;
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180), my = 110540; // metros por grado
  const xs = todos.map((p) => (p[1] - lon0) * mx), ys = todos.map((p) => (p[0] - lat0) * my);
  const extension = Math.max(400, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.3;
  const m = Math.min(W, H - 200) / extension; // píxeles por metro
  const P_ = (lat, lon) => [W / 2 + (lon - lon0) * mx * m, H / 2 - (lat - lat0) * my * m];
  const pasoM = [100, 200, 500, 1000, 2000, 5000, 10000].find((s) => s * m > 60) ?? 10000;
  g.strokeStyle = noche ? '#23282c' : '#d9d6cd'; g.lineWidth = 1;
  for (let x = (W / 2) % (pasoM * m); x < W; x += pasoM * m) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = (H / 2) % (pasoM * m); y < H; y += pasoM * m) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  svg.innerHTML = E.zonas.map((z) => {
    const p = (z.poligono || []).map(([la, lo]) => P_(la, lo));
    if (!p.length) return '';
    return `<polygon points="${p.map((q) => q.join(',')).join(' ')}" fill="${tinta}" fill-opacity=".06" stroke="${tinta}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${p[0][0]}" y="${p[0][1] - 6}" fill="${tinta}" font-size="12" font-weight="700" letter-spacing=".06em">${esc(z.nombre.toUpperCase())}${z.prioridad === 'alta' ? ' · PRIORIDAD ALTA' : ''}</text>`;
  }).join('') + pts.map((a) => { const [x, y] = P_(a.geo.lat, a.geo.lon); return puntoSvg(a.id, a.cls, x, y, Math.max(6, a.geo.err * m), fondo); }).join('')
    + drones.map((f) => { const [x, y] = P_(f.telemetria.lat, f.telemetria.lon); return dronSvg(x, y, f.telemetria.heading_deg, `${f.id} · ${Math.round(f.telemetria.alt_m)} m`, tinta, fondo); }).join('')
    + `<g transform="translate(16, ${H - 120})"><rect width="${pasoM * m}" height="4" fill="${tinta}"/><text y="-6" fill="${tinta}" font-size="12" font-weight="600">${pasoM >= 1000 ? `${pasoM / 1000} km` : `${pasoM} m`}</text></g>`;
  mapaComun(n);
}

// ---------- Cuenta ----------
function pantallaCuenta() {
  const u = E.usuario ?? {};
  const demo = E.modo === 'demo';
  const iniciales = (u.nombre ?? '?').split(' ').filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p)).slice(-2).map((p) => p[0]).join('');
  const boveda = demo ? 'Cifrada con Face ID / huella (passkey)' : E.boveda === 'prf' ? 'Cifrada con una clave atada a tu Face ID / huella' : 'Cifrada; este navegador no permite atar la clave a Face ID';
  const n = el(`<div class="desplaza" style="padding-bottom:120px">
    <div class="encabezado"><h1 class="titulo-grande">Cuenta</h1><span data-zona="enlace">${indicadorEnlace()}</span></div>
    <div class="seccion" style="padding-top:16px"><div class="grupo"><div class="fila" style="min-height:72px">
      <span style="width:48px;height:48px;border-radius:24px;background:var(--superficie3);display:grid;place-items:center;font-weight:700">${esc(iniciales)}</span>
      <span class="crece"><b style="font-size:20px;font-weight:600">${esc(u.nombre ?? '—')}</b><small>${esc(u.usuario ?? '')} · ${ROLES[u.rol] ?? ''} · ${esc(u.unidad ?? '')}</small></span></div></div></div>
    <div class="seccion"><h2>Este teléfono</h2><div class="grupo">
      <div class="fila">${ico('key')}<span class="crece">Certificado del teléfono<small>Instalado por MDM · se presenta solo en cada conexión (mTLS)</small></span></div>
      <div class="fila">${ico('database')}<span class="crece">Datos guardados<small>${boveda}</small></span></div>
    </div></div>
    <div class="seccion"><h2>Sesión</h2><div class="grupo">
      <div class="fila">${ico('lock')}<span class="crece">Se bloquea tras ${E.config.bloqueoMin} min sin uso<small>Se desbloquea con Face ID o tu huella</small></span></div>
      <div class="fila">${ico('vibrate')}<span class="crece">Avisos de alerta nueva<small>El aviso solo dice «Nueva alerta»; el detalle se ve dentro de la app</small></span><button class="boton suave" data-avisos>Activar</button></div>
    </div></div>
    <div class="seccion"><h2>Sin conexión</h2><div class="grupo">
      <div class="fila">${ico('database')}<span class="crece">${E.alertas.length} alertas guardadas<small>Cifradas en el teléfono · capturas caducan a las ${E.config.cacheHoras} h</small></span></div>
      <div class="fila">${ico('upload')}<span class="crece" data-cola>${textoCola()}</span></div>
    </div></div>
    <div class="seccion"><h2>Pantalla</h2><div class="segmentado" role="group" aria-label="Tema"><span class="indicador"></span>
      <button data-tema="auto">Automático</button><button data-tema="dia">Día</button><button data-tema="noche">Noche</button></div></div>
    <div class="seccion"><button class="boton peligro ancho grande" data-salir>${ico('logOut', 'chico')}Cerrar sesión</button>
      ${demo ? '' : '<button class="enlace-texto" style="margin-top:8px" data-olvidar>Olvidar este teléfono (borra los datos guardados)</button>'}</div>
    ${demo ? `<div class="seccion"><h2>Solo en la demostración</h2><div class="grupo">
      <button class="fila" data-sim="senal">${ico('wifiOff')}<span class="crece">${E.conexion.estado === 'conectada' ? 'Simular que se cae el enlace' : 'Volver a conectar'}</span></button>
      <button class="fila" data-sim="alerta">${ico('bell')}<span class="crece">Hacer llegar una alerta</span></button>
      <button class="fila" data-sim="bloqueo">${ico('lock')}<span class="crece">Bloquear ahora</span></button>
      <button class="fila" data-sim="restringido">${ico('shieldAlert')}<span class="crece">Ver el modo restringido</span></button>
      <button class="fila" data-sim="enrolar">${ico('key')}<span class="crece">Ver el primer uso (certificado)</span></button>
    </div></div>` : ''}
  </div>`);
  const seg = $('.segmentado', n), ind = $('.indicador', seg);
  const pintar = (anim) => {
    $$('[data-tema]', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === E.temaElegido)));
    const b = $(`[data-tema="${E.temaElegido}"]`, seg);
    if (!anim) ind.style.transition = 'none';
    ind.style.width = `${b.offsetWidth}px`; ind.style.transform = `translateX(${b.offsetLeft}px)`;
    if (!anim) requestAnimationFrame(() => (ind.style.transition = ''));
  };
  requestAnimationFrame(() => pintar(false));
  n.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tema) { if (E.temaElegido === b.dataset.tema) return; E.temaElegido = b.dataset.tema; localStorage.setItem('va-tema', E.temaElegido); haptico('seleccion'); pintar(true); setTimeout(aplicarTema, 120); recargarParaBarraDeEstado('cuenta'); return; }
    if ('avisos' in b.dataset) {
      vibrar(VIBRA_ALERTA);
      const r = await F.activarAvisos().catch(() => 'error');
      return aviso({ activados: 'Avisos activados', demo: 'Así vibra una alerta nueva', denegado: 'Avisos bloqueados', no_soportado: 'Este navegador no recibe avisos', error: 'No se pudieron activar' }[r],
        { activados: 'Llegan aunque la app esté cerrada. No llevan datos de la alerta.', demo: 'En el teléfono, con la app instalada, llegan aunque esté cerrada.', denegado: 'Actívalos en Ajustes del teléfono para esta app.', no_soportado: 'En iPhone hay que instalarla en la pantalla de inicio primero.', error: 'Revisa el enlace con la estación.' }[r], { icono: 'bell' });
    }
    if ('salir' in b.dataset) { await F.salir(); return pantallaLogin(); }
    if ('olvidar' in b.dataset) { if (confirm('Se borrarán del teléfono las alertas guardadas, las capturas y la cola. ¿Seguir?')) { await F.olvidarTelefono(); return pantallaLogin(); } return; }
    if (b.dataset.accion === 'enlace') return hojaEnlace();
    const s = b.dataset.sim;
    if (s === 'senal') { F.simularSenal(); irA('cuenta'); }
    if (s === 'alerta') F.nueva();
    if (s === 'bloqueo') bloquearAhora();
    if (s === 'restringido') pantallaRestringido();
    if (s === 'enrolar') pantallaEnrolar();
  });
  return n;
}

// ---------- Acceso ----------
export function pantallaLogin() {
  raiz = null;
  const v = el(`<section class="vista"><form class="acceso" autocomplete="on" novalidate>
    <div class="marca-app">${LOGO}<div><h1>Vigilancia Aérea</h1><p class="lema">Estación ${esc(E.config.estacion)} · red privada de la unidad</p></div></div>
    <div class="campo"><label for="u">Usuario</label><input id="u" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" ${E.modo === 'demo' ? 'value="operador1"' : ''}></div>
    <div class="campo"><label for="c">Contraseña</label><input id="c" name="password" type="password" autocomplete="current-password" ${E.modo === 'demo' ? 'value="demostracion"' : ''}></div>
    <div class="campo otp"><label for="o">Código de 6 dígitos</label><input id="o" name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" enterkeyhint="go"><span class="ayuda">${E.modo === 'demo' ? 'Demostración: cualquier código de 6 dígitos.' : 'De tu app autenticadora.'}</span></div>
    <button class="boton fuerte grande ancho" type="submit" data-entrar>Entrar</button>
    <p class="pie-acceso">${ico('shieldCheck', 'mini')}${E.modo === 'demo' ? 'Modo demostración · nada sale de este teléfono' : 'Conexión con certificado del teléfono · TLS 1.3'}</p>
  </form></section>`);
  montarRaiz(v);
  const form = $('form', v), o = $('#o', v), ayuda = $('.otp .ayuda', v), btn = $('[data-entrar]', v);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(o.value)) { o.style.boxShadow = 'inset 0 0 0 2px var(--peligroTinta)'; ayuda.innerHTML = '<span style="color:var(--peligroTinta)">Escribe los 6 dígitos que muestra tu app autenticadora.</span>'; o.focus(); return; }
    btn.disabled = true; btn.textContent = 'Entrando…';
    try {
      await F.entrar($('#u', v).value, $('#c', v).value, o.value);
      haptico('exito');
      montarApp('alertas', { entrada: true });
    } catch (err) {
      o.value = ''; btn.disabled = false; btn.textContent = 'Entrar';
      const msj = err.codigo === 'locked' ? `Demasiados intentos. Espera ${Math.ceil((err.cuerpo?.retry_after_s ?? 300) / 60)} min.`
        : err.codigo === 'boveda' ? err.message : err.name === 'SinRed' || err.constructor?.name === 'SinRed' ? 'No hay enlace con la estación. Revisa la VPN o la red de la unidad.' : 'Usuario, contraseña o código incorrectos.';
      ayuda.innerHTML = `<span style="color:var(--peligroTinta)">${esc(msj)}</span>`;
    }
  });
}
export function pantallaBloqueo() {
  raiz = null;
  const v = el(`<section class="vista"><div class="acceso" style="justify-content:center;text-align:center;align-items:center">
    ${LOGO}<h1 style="margin-top:24px;font-size:24px">Sesión bloqueada</h1>
    <p class="lema" style="max-width:300px">Pasaron ${E.config.bloqueoMin} minutos sin uso, o se abrió de nuevo la app. Las alertas siguen llegando.</p>
    <button class="boton fuerte grande ancho" data-desbloquear>${ico('scanFace', 'chico')}Desbloquear con Face ID o huella</button>
    <button class="enlace-texto" style="margin-top:16px" data-pass>Usar mi contraseña</button>
  </div></section>`);
  montarRaiz(v);
  v.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('desbloquear' in b.dataset) {
      const r = await F.desbloquear().catch(() => false);
      if (r === true) { ultimoUso = Date.now(); haptico('exito'); montarApp(E.pestana || 'alertas', { entrada: true }); }
      else if (r === 'sin_sesion') pantallaLogin();
      else aviso('No se pudo desbloquear', 'Prueba otra vez o entra con tu contraseña.', { icono: 'lock' });
    }
    if ('pass' in b.dataset) pantallaLogin();
  });
}
function pantallaEnrolar() {
  raiz = null;
  const v = el(`<section class="vista"><div class="acceso">
    <div class="marca-app">${LOGO}<div><h1>Primer uso</h1><p class="lema">Este teléfono necesita su certificado para hablar con la estación. Lo instala tu organización por MDM; no hay que escribir nada.</p></div></div>
    <div class="pasos">${['Tu administrador asigna el teléfono en el MDM', 'El MDM instala el certificado del teléfono', 'Abres la app desde la red de la unidad'].map((p, i) => `<div class="paso hecho"><span class="ico-paso">${i < 2 ? ico('check', 'chico') : ico('chevronRight', 'chico')}</span>${p}</div>`).join('')}</div>
    <button class="boton fuerte grande ancho" data-seguir>Seguir a iniciar sesión</button>
    <p class="pie-acceso">${ico('info', 'mini')}Sin ese certificado la estación ni siquiera abre la conexión.</p>
  </div></section>`);
  montarRaiz(v);
  $('[data-seguir]', v).addEventListener('click', pantallaLogin);
}
function pantallaRestringido() {
  raiz = null;
  const v = el(`<section class="vista"><div class="acceso">
    <div class="marca-app"><svg class="i" style="width:48px;height:48px;color:var(--peligroTinta)" viewBox="0 0 24 24">${ICONOS.shieldAlert}</svg><div><h1>Modo restringido</h1><p class="lema">El MDM informó que este teléfono no cumple la política de seguridad. Puedes ver el estado de las fuentes, pero las capturas, el video y el mapa quedan ocultos.</p></div></div>
    <div class="revision"><div>${ico('check')}Teléfono administrado por la organización</div><div class="falla">${ico('x')}Sistema modificado (root o jailbreak)</div><div>${ico('check')}Navegador administrado y al día</div><div>${ico('check')}Certificado del teléfono vigente</div></div>
    <p class="lema" style="margin-top:24px">Avisa a tu administrador. La estación ya lo registró.</p>
    <button class="boton fuerte grande ancho" data-revisar>Volver a revisar</button>
  </div></section>`);
  montarRaiz(v);
  $('[data-revisar]', v).addEventListener('click', () => montarApp('alertas', { entrada: true }));
}
export function pantallaBorrado() {
  raiz = null;
  const v = el(`<section class="vista"><div class="acceso" style="justify-content:center">${LOGO}<h1 style="margin-top:24px">Este teléfono fue dado de baja</h1>
    <p class="lema">Tu administrador ordenó borrar los datos de la app: alertas guardadas, capturas y la cola ya no están. Para volver a usarlo, pide que lo asignen otra vez en el MDM.</p></div></section>`);
  montarRaiz(v);
}

// ---------- Enlaces directos para revisar pantallas (solo modo demostración) ----------
export function irPrueba(p, Q) {
  if (p === 'login') return pantallaLogin();
  if (p === 'bloqueo') return pantallaBloqueo();
  if (p === 'enrolar') return pantallaEnrolar();
  if (p === 'restringido') return pantallaRestringido();
  if (p === 'detalle') {
    montarApp('alertas');
    const a = alerta(Q.get('id') || 'A-0148');
    const v = pantallaDetalle(a); pila.append(v); vistas.push(v);
    if (Q.get('hoja') === 'mas') setTimeout(() => hojaMas(a), 50);
    if (Q.get('hoja') === 'custodia') setTimeout(() => hojaCustodia(a), 50);
    return;
  }
  if (p === 'vivo') { montarApp('fuentes'); const v = pantallaVivo(fuenteDe(Q.get('fuente') || 'CAM-01')); pila.append(v); vistas.push(v); return; }
  montarApp(['alertas', 'fuentes', 'mapa', 'cuenta'].includes(p) ? p : 'alertas');
  if (Q.get('hoja') === 'filtros') setTimeout(hojaFiltros, 50);
}
