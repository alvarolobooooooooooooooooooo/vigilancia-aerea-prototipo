// Prototipo navegable de «Vigilancia Aérea». Mismo diseño que la app de Expo (app/).
// Movimiento según animate/apple-design: nada en el cambio de pestaña, presión 120 ms,
// hojas con arrastre (rubber-band + proyección de impulso), empuje nativo con gesto de volver.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = window.TOKENS;
  const CL = T.clases;
  const P = new URLSearchParams(location.search);
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ico = window.ico;

  // ---------- Estado ----------
  const E = {
    temaElegido: P.get('tema') || 'auto',
    alertas: window.ALERTAS.map((a) => ({
      ...a,
      notas: a.nota ? [{ autor: a.por, t: a.t, texto: a.nota }] : [],
      historial: historialInicial(a),
    })),
    filtro: P.get('filtro') || 'pendientes',
    clases: new Set(Object.keys(CL)),
    fuente: null,
    conectado: P.get('conectado') !== '0',
    desconectadoDesde: P.get('conectado') === '0' ? Date.now() - 42000 : null,
    intento: 0,
    cola: P.get('conectado') === '0' ? [{}, {}] : [],
    pestana: 'alertas',
    porLlegar: [...window.POR_LLEGAR],
    siguiente: 149,
    ultimoUso: Date.now(),
  };

  function historialInicial(a) {
    const h = [{ t: a.t, quien: 'Estación EST-01', que: `Creó la alerta y la captura (SHA-256 ${hashDe(a.id).slice(0, 8)}…)` }];
    if (a.status !== 'new') h.push({ t: new Date(new Date(a.t).getTime() + 40000).toISOString(), quien: a.por || window.USUARIO.nombre, que: 'La abrió (vista)' });
    const accion = { confirmed: 'La confirmó', false_positive: 'La marcó como falso positivo', duplicate: `La marcó como duplicada de ${a.dupDe}`, escalated: 'La escaló a supervisor' }[a.status];
    if (accion) h.push({ t: new Date(new Date(a.t).getTime() + 95000).toISOString(), quien: a.por, que: accion });
    return h;
  }
  // Hash de ejemplo estable por alerta (el real lo calcula la estación sobre la captura).
  function hashDe(s) {
    let h = 2166136261 >>> 0; const out = [];
    for (let r = 0; r < 8; r++) { for (const c of s + r) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } out.push(h.toString(16).padStart(8, '0')); }
    return out.join('');
  }

  // ---------- Formatos ----------
  const dosD = (n) => String(n).padStart(2, '0');
  const fmtHora = (iso) => { const d = new Date(iso); return `${dosD(d.getHours())}:${dosD(d.getMinutes())}:${dosD(d.getSeconds())}`; };
  const fmtUTC = (iso) => { const d = new Date(iso); return `${dosD(d.getUTCHours())}:${dosD(d.getUTCMinutes())}:${dosD(d.getUTCSeconds())} UTC`; };
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fmtFecha = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
  const zona = () => { const m = -new Date().getTimezoneOffset() / 60; return `UTC${m >= 0 ? '+' : '−'}${Math.abs(m)}`; };
  function hace(iso) {
    const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return `hace ${s} s`;
    if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
    return `hace ${Math.floor(s / 3600)} h`;
  }
  const pct = (c) => `${Math.round(c * 100)} %`;
  const coord = (g) => `${Math.abs(g.lat).toFixed(5)}° ${g.lat >= 0 ? 'N' : 'S'}, ${Math.abs(g.lon).toFixed(5)}° ${g.lon >= 0 ? 'E' : 'O'}`;
  const ESTADOS = { new: 'Nueva', seen: 'Vista', confirmed: 'Confirmada', false_positive: 'Falso positivo', duplicate: 'Duplicada', escalated: 'Escalada' };
  const fuente = (id) => window.FUENTES.find((f) => f.id === id);
  const alerta = (id) => E.alertas.find((a) => a.id === id);
  const decidida = (a) => !['new', 'seen'].includes(a.status);

  function vibrar(patron) { try { navigator.vibrate && navigator.vibrate(patron); } catch (_) { /* sin vibración */ } }
  const VIBRA_ALERTA = [80, 60, 80, 60, 240]; // patrón propio: se reconoce sin mirar
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---------- Armazón ----------
  const marco = P.get('marco') !== '0';
  if (!marco) document.body.classList.add('sin-marco');
  document.body.innerHTML = `
    <div class="telefono"><div class="pantalla-tel" id="tel">
      <div class="isla"></div>
      <div class="estado-ios"><span class="num" id="reloj"></span><span class="der">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
        <svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor"/><rect x="24" y="4" width="1.5" height="4" rx=".75" fill="currentColor" opacity=".4"/></svg>
      </span></div>
      <div class="franja" id="franja"></div>
      <div class="pila" id="pila"></div>
      <div class="cubierta" id="cubierta">${window.LOGO}</div>
    </div></div>`;
  const tel = $('#tel');
  const pila = $('#pila');
  const franja = $('#franja');
  const C = window.CONFIG.clasificacion;
  franja.textContent = C.texto;
  franja.style.background = C.fondo;
  franja.style.color = C.tinta;

  function aplicarTema() {
    const t = E.temaElegido === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'dia') : E.temaElegido;
    tel.dataset.tema = t;
    document.body.dataset.tema = t;
  }
  aplicarTema();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);
  const reloj = () => { const d = new Date(); $('#reloj').textContent = `${d.getHours()}:${dosD(d.getMinutes())}`; };
  reloj(); setInterval(reloj, 10000);

  // ---------- Pila de navegación (empuje nativo + gesto de volver) ----------
  const vistas = [];
  function montarRaiz(nodo) {
    vistas.splice(0).forEach((v) => v.remove());
    pila.innerHTML = '';
    pila.append(nodo);
    vistas.push(nodo);
  }
  function empujar(nodo) {
    const abajo = vistas[vistas.length - 1];
    nodo.classList.add('entrando');
    nodo.insertAdjacentHTML('beforeend', '<div class="sombra-pila"></div>');
    pila.append(nodo);
    vistas.push(nodo);
    if (!abajo.querySelector(':scope > .sombra-pila')) abajo.insertAdjacentHTML('beforeend', '<div class="sombra-pila"></div>');
    nodo.getBoundingClientRect();
    if (reducido) { nodo.classList.remove('entrando'); nodo.style.opacity = 0; nodo.style.transition = 'opacity 200ms ease'; requestAnimationFrame(() => (nodo.style.opacity = 1)); return; }
    nodo.classList.add('anim'); abajo.classList.add('anim');
    nodo.classList.remove('entrando');
    nodo.style.transform = 'translateX(0)';
    abajo.style.transform = 'translateX(-30%)';
    abajo.querySelector(':scope > .sombra-pila').style.opacity = 0.18;
  }
  function volver() {
    if (vistas.length < 2) return;
    const arriba = vistas.pop();
    const abajo = vistas[vistas.length - 1];
    arriba.classList.add('anim'); abajo.classList.add('anim');
    arriba.style.transform = 'translateX(100%)';
    abajo.style.transform = '';
    const s = abajo.querySelector(':scope > .sombra-pila'); if (s) s.style.opacity = 0;
    setTimeout(() => { arriba.dispatchEvent(new Event('desmontar')); arriba.remove(); }, reducido ? 0 : 400);
    abajo.dispatchEvent(new Event('reaparece'));
  }
  // Proyección de impulso de Apple y rubber-band (skill apple-design / animate-expo).
  const proyectar = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
  const goma = (x, dim, c = 0.55) => (x * dim * c) / (dim + c * Math.abs(x));
  function seguidor() {
    const h = [];
    return {
      add(v) { h.push({ v, t: performance.now() }); if (h.length > 6) h.shift(); },
      vel() { if (h.length < 2) return 0; const a = h[0], b = h[h.length - 1]; const dt = b.t - a.t; return dt > 0 ? ((b.v - a.v) / dt) * 1000 : 0; },
    };
  }
  pila.addEventListener('pointerdown', (e) => {
    if (vistas.length < 2) return;
    const r = pila.getBoundingClientRect();
    if (e.clientX - r.left > 24) return;
    const arriba = vistas[vistas.length - 1], abajo = vistas[vistas.length - 2];
    const ancho = r.width, x0 = e.clientX, seg = seguidor();
    let x = 0;
    arriba.classList.remove('anim'); abajo.classList.remove('anim');
    const sombra = abajo.querySelector(':scope > .sombra-pila');
    pila.setPointerCapture(e.pointerId);
    const mover = (ev) => {
      x = Math.max(0, ev.clientX - x0); seg.add(ev.clientX);
      arriba.style.transform = `translateX(${x}px)`;
      abajo.style.transform = `translateX(${-30 + (x / ancho) * 30}%)`;
      if (sombra) sombra.style.opacity = 0.18 * (1 - x / ancho);
    };
    const soltar = () => {
      pila.removeEventListener('pointermove', mover); pila.removeEventListener('pointerup', soltar); pila.removeEventListener('pointercancel', soltar);
      if (x + proyectar(seg.vel()) > ancho / 2) volver();
      else { arriba.classList.add('anim'); abajo.classList.add('anim'); arriba.style.transform = 'translateX(0)'; abajo.style.transform = 'translateX(-30%)'; if (sombra) sombra.style.opacity = 0.18; }
    };
    pila.addEventListener('pointermove', mover); pila.addEventListener('pointerup', soltar); pila.addEventListener('pointercancel', soltar);
  });

  // ---------- Hojas desde abajo (arrastre para cerrar) ----------
  function abrirHoja({ titulo, cuerpo, pie = '', alMontar }) {
    const velo = el('<div class="velo"></div>');
    const hoja = el(`<div class="hoja" role="dialog" aria-label="${esc(titulo)}">
      <div class="asa"></div>
      <div class="cab"><h2>${titulo}</h2><button class="boton-icono cerrar" aria-label="Cerrar">${ico('x')}</button></div>
      <div class="cuerpo">${cuerpo}</div>${pie ? `<div class="pie">${pie}</div>` : ''}</div>`);
    tel.append(velo, hoja);
    let alto = 0;
    hoja.getBoundingClientRect();
    hoja.classList.add('anim');
    requestAnimationFrame(() => { hoja.style.transform = 'translateY(0)'; velo.classList.add('abierto'); alto = hoja.offsetHeight; });
    let abierta = true;
    const cerrar = (luego) => {
      if (!abierta) return; abierta = false;
      hoja.classList.add('anim'); hoja.style.transform = 'translateY(100%)'; velo.style.opacity = 0;
      setTimeout(() => { hoja.remove(); velo.remove(); if (typeof luego === 'function') luego(); }, 300);
    };
    velo.addEventListener('click', cerrar);
    $('.cerrar', hoja).addEventListener('click', cerrar);
    // Arrastre desde el asa o la cabecera: 1:1, goma hacia arriba, decide la velocidad proyectada.
    const agarrar = (e) => {
      if (e.target.closest('button')) return;
      alto = hoja.offsetHeight;
      const y0 = e.clientY, seg = seguidor(); let y = 0;
      const m = new DOMMatrix(getComputedStyle(hoja).transform); const inicio = m.m42; // desde donde el ojo la ve
      hoja.classList.remove('anim'); velo.style.transition = 'none';
      e.currentTarget.setPointerCapture(e.pointerId);
      const mover = (ev) => {
        const d = inicio + ev.clientY - y0; seg.add(ev.clientY);
        y = d >= 0 ? d : goma(d, alto);
        hoja.style.transform = `translateY(${y}px)`;
        velo.style.opacity = Math.max(0, 1 - y / alto);
      };
      const soltar = (ev) => {
        ev.currentTarget.removeEventListener('pointermove', mover); ev.currentTarget.removeEventListener('pointerup', soltar);
        velo.style.transition = '';
        if (y + proyectar(seg.vel()) > alto * 0.4) cerrar();
        else { hoja.classList.add('anim'); hoja.style.transform = 'translateY(0)'; velo.style.opacity = 1; }
      };
      e.currentTarget.addEventListener('pointermove', mover); e.currentTarget.addEventListener('pointerup', soltar);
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
    const t = el(`<div class="toast" role="status">${ico(icono)}<div><b>${titulo}</b>${texto}</div></div>`);
    tel.append(t); toastActual = t;
    if (alTocar) { t.style.cursor = 'pointer'; t.addEventListener('click', () => { alTocar(); quitar(); }); }
    requestAnimationFrame(() => t.classList.add('visible'));
    const quitar = () => { t.classList.add('saliendo'); t.classList.remove('visible'); setTimeout(() => t.remove(), 200); };
    setTimeout(quitar, 3200);
  }

  // ---------- Miniatura centrada en el recuadro ----------
  function miniatura(a, lado = 72) {
    const esc_ = window.ESCENAS[a.escena];
    const [x1, y1, x2, y2] = a.b;
    const bw = x2 - x1, bh = y2 - y1;
    const S = Math.min(Math.max(Math.max(bw, bh) * 2.4, 64), Math.min(esc_.w, esc_.h));
    const k = lado / S;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    let ox = cx * k - lado / 2, oy = cy * k - lado / 2;
    ox = Math.max(0, Math.min(ox, esc_.w * k - lado)); oy = Math.max(0, Math.min(oy, esc_.h * k - lado));
    const bx = x1 * k - ox, by = y1 * k - oy;
    return `<div class="miniatura" style="background-image:url(${esc_.src});background-size:${esc_.w * k}px ${esc_.h * k}px;background-position:${-ox}px ${-oy}px;width:${lado}px;height:${lado}px">
      <div class="esquinas" style="--c:${CL[a.cls].color};left:${bx - 3}px;top:${by - 3}px;width:${bw * k + 6}px;height:${bh * k + 6}px"><i></i></div></div>`;
  }

  // ---------- Indicador de enlace ----------
  function indicadorEnlace() {
    if (!E.conectado) return `<button class="enlace presiona" data-accion="enlace" aria-label="Sin conexión con la estación">${ico('wifiOff', 'chico')}<span>Sin señal</span></button>`;
    return `<button class="enlace presiona" data-accion="enlace" aria-label="Enlace bueno, 84 milisegundos"><span class="barras" data-n="4"><i></i><i></i><i></i><i></i></span><span class="num">84 ms</span></button>`;
  }
  function avisoDesconexion() {
    if (E.conectado) return '';
    const s = Math.round((Date.now() - E.desconectadoDesde) / 1000);
    const espera = Math.min(30, 2 ** Math.min(E.intento, 5));
    const cola = E.cola.length ? ` · ${E.cola.length} ${E.cola.length === 1 ? 'acción' : 'acciones'} por enviar` : '';
    return `<div class="aviso-franja" data-vivo="desconexion">${ico('wifiOff', 'chico')}<div><b>Datos desactualizados hace <span class="num">${s}</span> s</b>Sin conexión con la estación. Reintento en ${espera} s${cola}.</div></div>`;
  }

  // ---------- Raíz con pestañas (cambiar de pestaña no se anima) ----------
  const PESTANAS = [
    { id: 'alertas', nombre: 'Alertas', icono: 'bell' },
    { id: 'fuentes', nombre: 'Fuentes', icono: 'video' },
    { id: 'mapa', nombre: 'Mapa', icono: 'map' },
    { id: 'cuenta', nombre: 'Cuenta', icono: 'user' },
  ];
  let raiz;
  function montarApp(pestana = 'alertas') {
    raiz = el(`<section class="vista" id="raiz"><div id="contenido" style="flex:1;display:flex;flex-direction:column;min-height:0;position:relative"></div>
      <nav class="pestanas" role="tablist">${PESTANAS.map((p) => `<button class="pestana" role="tab" data-pestana="${p.id}" aria-selected="false">
        <span class="ico">${ico(p.icono, 'chico')}</span><span data-ms-rotulo>${p.nombre}</span></button>`).join('')}</nav></section>`);
    montarRaiz(raiz);
    $$('.pestana', raiz).forEach((b) => b.addEventListener('click', () => irA(b.dataset.pestana)));
    irA(pestana);
  }
  function irA(id) {
    E.pestana = id;
    $$('.pestana', raiz).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pestana === id)));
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
    if (!n) { g && g.remove(); return; }
    if (!g) { g = el('<span class="globo num"></span>'); b.append(g); }
    g.textContent = n;
    b.setAttribute('aria-label', `Alertas, ${n} nuevas`);
  }

  // ---------- Alertas ----------
  const FILTROS = [
    { id: 'pendientes', nombre: 'Por decidir', f: (a) => !decidida(a) },
    { id: 'escalated', nombre: 'Escaladas', f: (a) => a.status === 'escalated' },
    { id: 'confirmed', nombre: 'Confirmadas', f: (a) => a.status === 'confirmed' },
    { id: 'todas', nombre: 'Todas', f: () => true },
  ];
  const pasaFiltrosExtra = (a) => E.clases.has(a.cls) && (!E.fuente || a.fuente === E.fuente);
  const visibles = () => E.alertas.filter((a) => FILTROS.find((f) => f.id === E.filtro).f(a) && pasaFiltrosExtra(a));

  function filaAlerta(a) {
    const f = fuente(a.fuente);
    const nueva = a.status === 'new';
    const pista = a.posibleDup && !decidida(a) ? `<span class="pista">${ico('copy', 'mini')}¿Duplicada de ${a.posibleDup}?</span>` : '';
    return el(`<button class="fila-alerta ${decidida(a) ? 'revisada' : ''}" data-id="${a.id}" aria-label="${CL[a.cls].nombre}, ${pct(a.conf)}, ${ESTADOS[a.status]}">
      ${nueva ? `<span class="marca-clase" style="background:${CL[a.cls].color}"></span>` : ''}
      ${miniatura(a)}
      <span class="texto">
        <span class="linea1">${CL[a.cls].nombre}<span class="conf num">· ${pct(a.conf)}</span></span>
        <span class="linea2">${f.id} · ${f.nombre}</span>
        <span class="linea3 num" data-hace="${a.t}">${fmtHora(a.t)} · ${hace(a.t)}</span>
        ${pista}
      </span>
      <span class="lado"><span class="rotulo ${a.status === 'new' ? 'nueva' : ''} ${a.status === 'escalated' ? 'escalada' : ''}">${ESTADOS[a.status]}</span>${ico('chevronRight', 'chico')}</span>
    </button>`);
  }
  function resumen() {
    const nuevas = E.alertas.filter((a) => a.status === 'new').length;
    const vistas_ = E.alertas.filter((a) => a.status === 'seen').length;
    const ult = E.alertas[0];
    return `${nuevas} ${nuevas === 1 ? 'nueva' : 'nuevas'}${vistas_ ? ` · ${vistas_} vista sin decidir` : ''} · última <span data-hace-corto="${ult.t}">${hace(ult.t)}</span>`;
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
      <button class="boton-nuevas" id="botonNuevas">${ico('arrowUp', 'chico')}<span></span></button>
    </div>`);
    pintarFiltros(n); pintarLista(n);
    const d = $('#desplazaAlertas', n);
    d.addEventListener('scroll', () => { if (d.scrollTop < 40) ocultarNuevas(n); }, { passive: true });
    $('#botonNuevas', n).addEventListener('click', () => { d.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' }); ocultarNuevas(n); });
    n.addEventListener('click', manejarClicks);
    return n;
  }
  function pintarFiltros(n = document) {
    const extra = E.clases.size < 4 || E.fuente;
    $('#filtros', n).innerHTML = FILTROS.map((f) => {
      const c = E.alertas.filter((a) => f.f(a) && pasaFiltrosExtra(a)).length;
      return `<button class="filtro" data-filtro="${f.id}" aria-pressed="${E.filtro === f.id}">${f.nombre}${f.id !== 'todas' ? ` <span class="cuenta num">${c}</span>` : ''}</button>`;
    }).join('') + `<button class="filtro" data-accion="filtros" aria-pressed="${extra ? 'true' : 'false'}" aria-label="Más filtros">${ico('sliders', 'chico')}${extra ? 'Filtros activos' : 'Filtros'}</button>`;
  }
  function pintarLista(n = document) {
    const lista = $('#lista', n);
    lista.innerHTML = '';
    const v = visibles();
    if (!v.length) {
      lista.append(el(`<div class="vacio">${ico('circleCheck')}<b>Nada por decidir</b><span>Las alertas nuevas aparecen aquí al instante, aunque tengas otra pantalla abierta.</span></div>`));
      return;
    }
    v.forEach((a) => lista.append(filaAlerta(a)));
  }
  function ocultarNuevas(n = document) { const b = $('#botonNuevas', n); if (b) b.classList.remove('visible'); }
  function refrescarAlertas() {
    if (E.pestana !== 'alertas' || !raiz) return;
    const n = $('#contenido', raiz);
    if (!$('#lista', n)) return;
    $('#resumen', n).innerHTML = resumen();
    pintarFiltros(n); pintarLista(n);
  }

  function manejarClicks(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) return abrirAlerta(b.dataset.id);
    if (b.dataset.filtro) { E.filtro = b.dataset.filtro; refrescarAlertas(); return; }
    if (b.dataset.accion === 'filtros') return hojaFiltros();
    if (b.dataset.accion === 'enlace') return hojaEnlace();
  }

  // Inserción de una alerta nueva: FLIP (solo transform/opacity) en vez de animar la altura.
  function llegaAlerta(datos) {
    const a = {
      ...datos, id: `A-0${E.siguiente++}`, t: new Date().toISOString(), status: 'new', frame: 18500 + E.siguiente * 7,
      notas: [], geo: datos.fuente === 'CAM-01' ? { lat: 14.08124, lon: -87.19346, err: 12 } : { lat: 14.10731, lon: -87.16015, err: 41 },
    };
    a.historial = historialInicial(a);
    E.alertas.unshift(a);
    vibrar(VIBRA_ALERTA);
    actualizarGlobo();
    const enLista = E.pestana === 'alertas' && vistas.length === 1 && raiz && $('#lista', raiz);
    if (!enLista) {
      aviso('Nueva alerta', `${CL[a.cls].nombre} · ${pct(a.conf)} · ${a.fuente}`, { icono: 'bell', alTocar: () => abrirAlerta(a.id) });
      if (E.pestana === 'alertas' && raiz && $('#lista', raiz)) { $('#resumen', raiz).innerHTML = resumen(); pintarFiltros(raiz); }
      return;
    }
    const n = $('#contenido', raiz);
    $('#resumen', n).innerHTML = resumen(); pintarFiltros(n);
    if (!(FILTROS.find((f) => f.id === E.filtro).f(a) && pasaFiltrosExtra(a))) return;
    const lista = $('#lista', n);
    const vacio = $('.vacio', lista); if (vacio) vacio.remove();
    const d = $('#desplazaAlertas', n);
    const filas = [...lista.children];
    const antes = new Map(filas.map((f) => [f, f.getBoundingClientRect().top]));
    const nueva = filaAlerta(a);
    lista.prepend(nueva);
    if (d.scrollTop > 40) {
      // No mover lo que el operador está leyendo: se ofrece el botón para subir.
      d.scrollTop += nueva.offsetHeight + 8;
      const btn = $('#botonNuevas', n);
      const nNuevas = E.alertas.filter((x) => x.status === 'new' && new Date(x.t) > new Date(Date.now() - 120000)).length;
      $('span', btn).textContent = nNuevas > 1 ? `${nNuevas} alertas nuevas` : '1 alerta nueva';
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
    const fuentes = [{ id: '', nombre: 'Todas las fuentes' }, ...window.FUENTES].map((f) => `<button class="opcion" role="radio" data-fuente="${f.id}" aria-checked="${(E.fuente || '') === f.id}"><span>${f.id ? `${f.id} · ${f.nombre}` : f.nombre}</span><span class="marca">${ico('check', 'mini')}</span></button>`).join('');
    const clasesAntes = new Set(E.clases), fuenteAntes = E.fuente;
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
          if (b.dataset.fuente !== undefined) { E.fuente = b.dataset.fuente || null; $$('[data-fuente]', h).forEach((x) => x.setAttribute('aria-checked', String(x === b))); contar(); }
          if ('ver' in b.dataset) { cerrar(); refrescarAlertas(); }
          if ('limpiar' in b.dataset) { E.clases = new Set(Object.keys(CL)); E.fuente = null; cerrar(); refrescarAlertas(); }
          if (b.classList.contains('cerrar')) { E.clases = clasesAntes; E.fuente = fuenteAntes; }
        });
      },
    });
  }

  function hojaEnlace() {
    const filas = E.conectado
      ? [['Estado', 'Conectado'], ['Latencia', '84 ms'], ['Último dato', 'hace 1 s'], ['Ruta', 'VPN de la unidad · TLS 1.3 + mTLS'], ['Estación', `${window.CONFIG.estacion} · certificado fijado`]]
      : [['Estado', 'Sin conexión'], ['Último dato', `hace ${Math.round((Date.now() - E.desconectadoDesde) / 1000)} s`], ['Próximo intento', 'espera exponencial: 1, 2, 4, 8… hasta 30 s'], ['Acciones por enviar', String(E.cola.length)]];
    abrirHoja({
      titulo: 'Enlace con la estación',
      cuerpo: `<div class="grupo">${filas.map(([k, v]) => `<div class="fila"><span class="eti">${k}</span><span class="val">${v}</span></div>`).join('')}</div>
        <p style="margin-top:16px">Si el enlace baja de 1,5 Mb/s, el video pasa solo a «Solo datos»: recuadros y miniaturas, sin video.</p>`,
    });
  }

  // ---------- Detalle de una alerta ----------
  function abrirAlerta(id) {
    const a = alerta(id); if (!a) return;
    if (a.status === 'new') { // Abrirla la marca como vista (queda en la auditoría como «ver alerta»).
      a.status = 'seen';
      a.historial.push({ t: new Date().toISOString(), quien: window.USUARIO.nombre, que: 'La abrió (vista)' });
      actualizarGlobo();
      encolarSiHaceFalta();
    }
    const v = pantallaDetalle(a);
    empujar(v);
    setTimeout(refrescarAlertas, 420);
  }
  function encolarSiHaceFalta() { if (!E.conectado) E.cola.push({ t: Date.now() }); }

  function pantallaDetalle(a) {
    const f = fuente(a.fuente);
    const s = window.ESCENAS[a.escena];
    const ancho = pila.clientWidth || 393, alto = Math.round((ancho * s.h) / s.w), k = ancho / s.w;
    const [x1, y1, x2, y2] = a.b;
    const marcaTxt = `${window.USUARIO.usuario} · ${fmtFecha(new Date().toISOString())} ${fmtHora(new Date().toISOString()).slice(0, 5)} · ${window.USUARIO.dispositivo}`;
    const dup = a.posibleDup && !decidida(a) ? alerta(a.posibleDup) : null;
    const v = el(`<section class="vista">
      <header class="barra-nav"><button class="volver" data-volver>${ico('chevronLeft')}Alertas</button><span class="titulo num">${a.id}</span><span class="der"><button class="boton-icono" data-mas aria-label="Más acciones">${ico('more')}</button></span></header>
      <div class="desplaza" style="padding-bottom:132px">
        <div class="captura" style="height:${alto}px" data-captura>
          <div class="lienzo" style="width:${ancho}px;height:${alto}px">
            <img src="${s.src}" alt="Captura de ${f.id} con el recuadro de la detección">
            <div class="recuadro ${x1 / s.w > 0.62 ? 'der' : ''}" style="--c:${CL[a.cls].color};left:${x1 * k}px;top:${y1 * k}px;width:${(x2 - x1) * k}px;height:${(y2 - y1) * k}px">
              <span class="etiqueta num">${CL[a.cls].nombre.toUpperCase()} ${pct(a.conf)} · #${a.track}</span></div>
          </div>
          <div class="marca-agua" aria-hidden="true">${Array(40).fill(`<span>${marcaTxt}</span>`).join('')}</div>
          <span class="hora-cuadro num">Cuadro ${a.frame.toLocaleString('es')}</span>
          <div class="controles"><button data-clip aria-label="Ver clip">${ico('film', 'chico')}</button><button data-zoom aria-label="Acercar al recuadro">${ico('zoomIn', 'chico')}</button></div>
        </div>
        <div class="cabeza-detalle"><h1><span class="muestra" style="--c:${CL[a.cls].color}"></span>${CL[a.cls].nombre}</h1><span class="rotulo ${a.status === 'escalated' ? 'escalada' : ''}" data-rotulo style="margin-top:8px">${ESTADOS[a.status]}</span></div>
        <div class="confianza"><span class="valor"><b class="num">${pct(a.conf)}</b> de confianza del detector</span>
          <div class="medidor" aria-hidden="true"><i style="width:${a.conf * 100}%"></i><u style="left:30%" title="Umbral 30 %"></u></div></div>
        <p class="descargo">${ico('info', 'chico')}<span>Detección automática: puede equivocarse. Mira la imagen antes de decidir; ninguna acción ocurre sola.</span></p>
        ${dup ? `<div class="posible-dup"><h3>${ico('copy', 'chico')}¿Es el mismo objetivo que ${dup.id}?</h3>
          <p>Misma clase y fuente, ${Math.round((new Date(a.t) - new Date(dup.t)) / 1000)} s antes y casi en el mismo lugar. El rastreo lo perdió y le dio otro ID (#${dup.track} → #${a.track}).</p>
          <div class="acciones"><button class="boton suave" data-ver="${dup.id}">Ver ${dup.id}</button><button class="boton suave" data-esdup="${dup.id}">Es duplicada</button></div></div>` : ''}
        <div class="integridad"><button class="fila grupo" data-custodia style="border-radius:12px">${ico('shieldCheck')}<span class="crece"><b style="font-weight:600">Captura íntegra</b><small class="num">SHA-256 ${hashDe(a.id).slice(0, 8)}…${hashDe(a.id).slice(-4)} coincide</small></span><span class="chev">${ico('chevronRight', 'chico')}</span></button></div>
        <div class="seccion"><h2>Datos</h2><div class="grupo">
          <div class="fila"><span class="eti">Hora local</span><span class="val num">${fmtHora(a.t)}<small>${fmtFecha(a.t)} · ${zona()}</small></span></div>
          <div class="fila"><span class="eti">Hora UTC</span><span class="val num">${fmtUTC(a.t)}</span></div>
          <div class="fila"><span class="eti">Fuente</span><span class="val">${f.id}<small>${f.nombre}</small></span></div>
          <div class="fila"><span class="eti">ID de rastreo</span><span class="val num">#${a.track}<small>cuadro ${a.frame.toLocaleString('es')}</small></span></div>
          <div class="fila"><span class="eti">Ubicación</span><span class="val num">${a.geo ? `${coord(a.geo)}<small>± ${a.geo.err} m · calculada por la estación</small>` : 'Sin ubicación<small>la fuente no envía telemetría</small>'}</span></div>
          <div class="fila"><span class="eti">Modelo</span><span class="val">YOLO11s<small>${f.modelo}</small></span></div>
          ${a.zona ? `<div class="fila"><span class="eti">Zona</span><span class="val">${window.ZONAS.find((z) => z.id === a.zona).nombre}<small>prioridad ${window.ZONAS.find((z) => z.id === a.zona).prioridad}</small></span></div>` : ''}
        </div></div>
        <div class="seccion"><h2>Notas</h2><div class="grupo" data-notas></div></div>
        <div class="seccion"><h2>Historial</h2><div class="grupo" data-historial></div></div>
      </div>
      <div class="barra-acciones" data-barra></div>
    </section>`);
    pintarNotas(v, a); pintarHistorial(v, a); pintarBarra(v, a);
    zoomable($('[data-captura]', v), a, k);
    v.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('volver' in b.dataset) return volver();
      if ('mas' in b.dataset) return hojaMas(v, a);
      if ('custodia' in b.dataset) return hojaCustodia(a);
      if ('confirmar' in b.dataset) return decidir(v, a, 'confirmed');
      if ('falso' in b.dataset) return decidir(v, a, 'false_positive');
      if ('cambiar' in b.dataset) return hojaMas(v, a);
      if ('nota' in b.dataset) return hojaNota(v, a);
      if (b.dataset.ver) return abrirAlerta(b.dataset.ver);
      if (b.dataset.esdup) return decidir(v, a, 'duplicate', { dupDe: b.dataset.esdup });
      if ('clip' in b.dataset) return aviso('Clip de 8 s', 'Fase 2: se descarga de la estación y se verifica su SHA-256 antes de verlo.', { icono: 'film' });
    });
    return v;
  }
  function pintarNotas(v, a) {
    const g = $('[data-notas]', v);
    g.innerHTML = a.notas.map((n) => `<div class="fila"><span class="crece">${esc(n.texto)}<small>${esc(n.autor)} · ${fmtHora(n.t).slice(0, 5)}</small></span></div>`).join('') +
      `<button class="fila" data-nota>${ico('notePlus')}<span class="crece">Añadir nota</span></button>`;
  }
  function pintarHistorial(v, a) {
    $('[data-historial]', v).innerHTML = a.historial.map((h) => `<div class="fila"><span class="eti num" style="width:64px">${fmtHora(h.t).slice(0, 5)}</span><span class="crece">${esc(h.que)}<small>${esc(h.quien)}</small></span></div>`).join('');
  }
  function pintarBarra(v, a) {
    const barra = $('[data-barra]', v);
    if (decidida(a)) {
      barra.className = 'barra-acciones decidida';
      const quien = a.por === window.USUARIO.nombre || !a.por ? 'por ti' : `por ${a.por}`;
      const extra = a.status === 'duplicate' ? ` de ${a.dupDe}` : '';
      barra.innerHTML = `<span class="decision"><b>${ESTADOS[a.status]}${extra}</b>${quien}${a.pendiente ? ' · se enviará al volver la señal' : ''}</span><button class="boton suave" data-cambiar>Cambiar</button>`;
    } else {
      barra.className = 'barra-acciones';
      barra.innerHTML = `<button class="boton suave grande" data-falso>Falso positivo</button><button class="boton fuerte grande" data-confirmar>Confirmar</button><button class="boton suave grande mas" data-mas aria-label="Más acciones">${ico('more')}</button>`;
    }
    const r = $('[data-rotulo]', v); if (r) { r.textContent = ESTADOS[a.status]; r.className = `rotulo ${a.status === 'escalated' ? 'escalada' : ''}`; }
  }
  const TEXTO_ACCION = {
    confirmed: ['Confirmada', 'La decisión quedó en la auditoría.'],
    false_positive: ['Marcada como falso positivo', 'Servirá para reentrenar el modelo.'],
    duplicate: ['Marcada como duplicada', 'Se agrupó con la alerta original.'],
    escalated: ['Escalada a supervisor', 'Sgto. R. Ávila recibió el aviso.'],
    seen: ['Marcada como vista', ''],
  };
  function decidir(v, a, status, extra = {}) {
    a.status = status; a.por = window.USUARIO.nombre; Object.assign(a, extra);
    const que = { confirmed: 'La confirmó', false_positive: 'La marcó como falso positivo', duplicate: `La marcó como duplicada de ${extra.dupDe}`, escalated: 'La escaló a supervisor', seen: 'La marcó como vista' }[status];
    a.historial.push({ t: new Date().toISOString(), quien: window.USUARIO.nombre, que: que + (E.conectado ? '' : ' (en cola)') });
    a.pendiente = !E.conectado;
    encolarSiHaceFalta();
    vibrar(status === 'confirmed' ? [12, 40, 12] : 10);
    pintarBarra(v, a); pintarHistorial(v, a);
    const pd = $('.posible-dup', v); if (pd && decidida(a)) pd.remove();
    const [t1, t2] = TEXTO_ACCION[status];
    if (E.conectado) aviso(t1, t2);
    else aviso('Guardada en el teléfono', 'Sin señal: se enviará sola al volver el enlace.', { icono: 'clock' });
    actualizarGlobo();
  }
  function hojaMas(v, a) {
    const op = (dato, icono, t, sub = '') => `<button class="fila" ${dato}>${ico(icono)}<span class="crece">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="chev">${ico('chevronRight', 'chico')}</span></button>`;
    const decid = decidida(a);
    abrirHoja({
      titulo: decid ? 'Cambiar la decisión' : 'Más acciones',
      cuerpo: `<div class="grupo">
        ${decid ? op('data-a="confirmed"', 'circleCheck', 'Confirmar') + op('data-a="false_positive"', 'circleX', 'Falso positivo') : ''}
        ${op('data-a="duplicate"', 'copy', 'Duplicada de otra alerta', 'El rastreo le dio otro ID al mismo objetivo')}
        ${op('data-a="escalated"', 'circleArrowUp', 'Escalar a supervisor', 'Sgto. R. Ávila está de turno')}
        ${op('data-a="nota"', 'notePlus', 'Añadir nota')}
        ${!decid ? op('data-a="seen"', 'checkCheck', 'Dejarla como vista', 'Sin decidir todavía') : ''}
      </div>`,
      alMontar(h, cerrar) {
        h.addEventListener('click', (e) => {
          const b = e.target.closest('[data-a]'); if (!b) return;
          const q = b.dataset.a;
          if (q === 'duplicate') return cerrar(() => hojaDuplicada(v, a));
          if (q === 'escalated') return cerrar(() => hojaEscalar(v, a));
          if (q === 'nota') return cerrar(() => hojaNota(v, a));
          if (q === 'seen') { cerrar(); a.status = 'seen'; pintarBarra(v, a); return aviso('Queda como vista', 'Sigue en «Por decidir».', { icono: 'checkCheck' }); }
          cerrar(() => decidir(v, a, q));
        });
      },
    });
  }
  function hojaDuplicada(v, a) {
    const cand = E.alertas.filter((x) => x.id !== a.id && x.cls === a.cls && x.fuente === a.fuente && x.status !== 'duplicate' && Math.abs(new Date(x.t) - new Date(a.t)) < 3600e3);
    abrirHoja({
      titulo: 'Duplicada de…',
      cuerpo: `<p>Elige la alerta original. Solo se muestran las de la misma clase y fuente de la última hora.</p>${cand.map((x) => `<button class="opcion" role="radio" aria-checked="${x.id === a.posibleDup}" data-c="${x.id}">${miniatura(x, 56)}<span><b style="font-weight:600">${x.id} · ${pct(x.conf)}</b><small class="num">${fmtHora(x.t)} · #${x.track} · ${ESTADOS[x.status]}</small></span><span class="marca">${ico('check', 'mini')}</span></button>`).join('') || '<p>No hay alertas parecidas en la última hora.</p>'}`,
      pie: '<button class="boton fuerte grande ancho" data-ok disabled>Marcar como duplicada</button>',
      alMontar(h, cerrar) {
        let elegida = a.posibleDup && cand.some((x) => x.id === a.posibleDup) ? a.posibleDup : null;
        const ok = $('[data-ok]', h);
        const pintar = () => { ok.disabled = !elegida; ok.textContent = elegida ? `Marcar como duplicada de ${elegida}` : 'Elige la alerta original'; };
        pintar();
        h.addEventListener('click', (e) => {
          const c = e.target.closest('[data-c]');
          if (c) { elegida = c.dataset.c; $$('[data-c]', h).forEach((x) => x.setAttribute('aria-checked', String(x === c))); pintar(); }
          if (e.target.closest('[data-ok]') && elegida) cerrar(() => decidir(v, a, 'duplicate', { dupDe: elegida }));
        });
      },
    });
  }
  function hojaEscalar(v, a) {
    abrirHoja({
      titulo: 'Escalar a supervisor',
      cuerpo: '<p>Le llega un aviso a Sgto. R. Ávila (supervisor de turno). La alerta queda marcada como escalada hasta que la resuelva.</p><div class="campo"><label for="motivo">Motivo (opcional)</label><textarea id="motivo" placeholder="Por ejemplo: se mueve hacia el acceso norte"></textarea></div>',
      pie: '<button class="boton fuerte grande ancho" data-ok>Escalar ahora</button>',
      alMontar(h, cerrar) {
        $('[data-ok]', h).addEventListener('click', () => {
          const m = $('#motivo', h).value.trim();
          if (m) a.notas.push({ autor: window.USUARIO.nombre, t: new Date().toISOString(), texto: m });
          cerrar(() => { decidir(v, a, 'escalated'); pintarNotas(v, a); });
        });
      },
    });
  }
  function hojaNota(v, a) {
    abrirHoja({
      titulo: 'Añadir nota',
      cuerpo: '<div class="campo"><label for="nota">Nota</label><textarea id="nota" placeholder="Lo que viste y por qué decidiste"></textarea><span class="ayuda">Queda en la auditoría con tu nombre y la hora. No se puede borrar.</span></div>',
      pie: '<button class="boton fuerte grande ancho" data-ok disabled>Guardar nota</button>',
      alMontar(h, cerrar) {
        const ta = $('#nota', h), ok = $('[data-ok]', h);
        ta.addEventListener('input', () => (ok.disabled = !ta.value.trim()));
        setTimeout(() => ta.focus({ preventScroll: true }), 320);
        ok.addEventListener('click', () => {
          a.notas.push({ autor: window.USUARIO.nombre, t: new Date().toISOString(), texto: ta.value.trim() });
          a.historial.push({ t: new Date().toISOString(), quien: window.USUARIO.nombre, que: 'Añadió una nota' });
          encolarSiHaceFalta();
          cerrar(() => { pintarNotas(v, a); pintarHistorial(v, a); aviso('Nota guardada', E.conectado ? '' : 'Se enviará al volver la señal.'); });
        });
      },
    });
  }
  function hojaCustodia(a) {
    const h = hashDe(a.id);
    const pasos = [
      [a.t, 'Estación EST-01', `Guardó la captura y calculó su SHA-256`],
      [new Date(new Date(a.t).getTime() + 900).toISOString(), 'Estación EST-01', 'Selló la entrada en la auditoría encadenada'],
      [new Date().toISOString(), `${window.USUARIO.usuario} · ${window.USUARIO.dispositivo}`, 'Descargó la captura y verificó el SHA-256: coincide'],
    ];
    abrirHoja({
      titulo: 'Cadena de custodia',
      cuerpo: `<p>La estación calcula la huella de la captura al crearla. Este teléfono la vuelve a calcular al descargarla: si alguien cambiara un solo píxel, no coincidiría.</p>
        <div class="grupo"><div class="fila"><span class="crece"><b style="font-weight:600">SHA-256</b><small class="num" style="word-break:break-all">${h.slice(0, 32)}<br>${h.slice(32)}</small></span>${ico('shieldCheck')}</div></div>
        <div class="seccion" style="padding-left:0;padding-right:0"><h2>Pasos</h2><div class="grupo">${pasos.map(([t, q, x]) => `<div class="fila"><span class="eti num" style="width:64px">${fmtHora(t)}</span><span class="crece">${x}<small>${q}</small></span></div>`).join('')}</div></div>`,
    });
  }

  // Captura con zoom: doble toque o botón acerca al recuadro; pellizco y arrastre con goma en los bordes.
  function zoomable(cont, a, k) {
    const lienzo = $('.lienzo', cont), rec = $('.recuadro', cont);
    const W = cont.clientWidth || 393, H = parseFloat(cont.style.height);
    let z = 1, tx = 0, ty = 0;
    const aplicar = (anim) => {
      lienzo.style.transition = anim ? 'transform 400ms var(--ease-hoja)' : 'none';
      lienzo.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      rec.style.borderWidth = `${2 / z}px`;
      $('.etiqueta', rec).style.transform = `scale(${1 / z})`;
      $('.etiqueta', rec).style.transformOrigin = rec.classList.contains('der') ? 'right bottom' : 'left bottom';
    };
    const limites = () => ({ minX: W - W * z, minY: H - H * z });
    const encerrar = () => { const l = limites(); tx = Math.min(0, Math.max(l.minX, tx)); ty = Math.min(0, Math.max(l.minY, ty)); };
    const alRecuadro = () => {
      const [x1, y1, x2, y2] = a.b;
      const bw = (x2 - x1) * k;
      z = Math.min(6, Math.max(2, (0.35 * W) / bw));
      const cx = ((x1 + x2) / 2) * k, cy = ((y1 + y2) / 2) * k;
      tx = W / 2 - cx * z; ty = H / 2 - cy * z; encerrar(); aplicar(true);
    };
    const reiniciar = () => { z = 1; tx = 0; ty = 0; aplicar(true); };
    const btn = $('[data-zoom]', cont);
    btn.addEventListener('click', (e) => { e.stopPropagation(); if (z > 1.01) { reiniciar(); btn.innerHTML = ico('zoomIn', 'chico'); } else { alRecuadro(); btn.innerHTML = ico('zoomOut', 'chico'); } });
    let ultimoToque = 0;
    const punteros = new Map();
    let base = null;
    cont.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      cont.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 1) {
        const ahora_ = performance.now();
        if (ahora_ - ultimoToque < 280) { z > 1.01 ? reiniciar() : alRecuadro(); btn.innerHTML = ico(z > 1.01 ? 'zoomOut' : 'zoomIn', 'chico'); ultimoToque = 0; return; }
        ultimoToque = ahora_;
      }
      const ps = [...punteros.values()];
      base = { z, tx, ty, ps: ps.map((p) => ({ ...p })), d: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 };
    });
    cont.addEventListener('pointermove', (e) => {
      if (!punteros.has(e.pointerId) || !base) return;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const ps = [...punteros.values()];
      const r = cont.getBoundingClientRect();
      if (ps.length > 1 && base.d) {
        const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        const nz = Math.min(8, Math.max(0.8, base.z * (d / base.d)));
        const mx = (ps[0].x + ps[1].x) / 2 - r.left, my = (ps[0].y + ps[1].y) / 2 - r.top;
        const bx = (base.ps[0].x + base.ps[1].x) / 2 - r.left, by = (base.ps[0].y + base.ps[1].y) / 2 - r.top;
        tx = mx - ((bx - base.tx) / base.z) * nz; ty = my - ((by - base.ty) / base.z) * nz; z = nz;
      } else if (z > 1.01) {
        const dx = ps[0].x - base.ps[0].x, dy = ps[0].y - base.ps[0].y;
        const l = limites();
        let nx = base.tx + dx, ny = base.ty + dy;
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
      if (z < 1) { reiniciar(); return; }
      encerrar(); aplicar(true);
      btn.innerHTML = ico(z > 1.01 ? 'zoomOut' : 'zoomIn', 'chico');
    };
    cont.addEventListener('pointerup', fin); cont.addEventListener('pointercancel', fin);
  }

  // ---------- Fuentes ----------
  function conteo(escena) {
    const c = { person: 0, car: 0, motorcycle: 0, truck: 0 };
    (window.OBJETOS[escena] || []).forEach((o) => c[o.cls]++);
    return c;
  }
  function pantallaFuentes() {
    const activas = window.FUENTES.filter((f) => f.estado === 'transmitiendo').length;
    const n = el(`<div class="desplaza">
      <div class="encabezado"><h1 class="titulo-grande">Fuentes</h1><span data-zona="enlace">${indicadorEnlace()}</span></div>
      <p class="subtitulo">${activas} de ${window.FUENTES.length} transmitiendo</p>
      <div data-zona="desconexion">${avisoDesconexion()}</div>
      <div class="lista" style="gap:16px;padding-top:16px">${window.FUENTES.map((f) => {
        const s = window.ESCENAS[f.escena];
        const c = conteo(f.escena);
        const sin = f.estado !== 'transmitiendo';
        const hud = Object.entries(c).filter(([, v]) => v).map(([k, v]) => `<span class="hud-cuenta num"><span class="muestra" style="--c:${CL[k].color}"></span>${v}</span>`).join('');
        const estado = sin
          ? `<span class="mal">Sin señal desde ${hace(f.desde).replace('hace ', 'hace ')}</span>`
          : `<span class="num">Transmitiendo · ${f.res} · ${f.fps} FPS · ${f.latencia} ms${f.bajoConsumo ? ' · solo datos' : ''}</span>`;
        return `<button class="fuente presiona ${sin ? 'sin-senal' : ''}" data-fuente="${f.id}">
          <div class="vista-previa" style="background-image:url(${s.src})">${sin ? `<div class="sobre">${ico('wifiOff')}<span>Última imagen ${fmtHora(f.desde).slice(0, 5)}</span></div>` : `<div class="hud">${hud}</div>`}</div>
          <div class="info"><b>${ico(f.tipo === 'camara' ? 'cctv' : 'video', 'mini')} ${f.id} · ${f.nombre}</b>${estado}</div></button>`;
      }).join('')}</div></div>`);
    n.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.fuente) empujar(pantallaVivo(fuente(b.dataset.fuente)));
      if (b.dataset.accion === 'enlace') hojaEnlace();
    });
    return n;
  }

  // ---------- En vivo ----------
  function pantallaVivo(f) {
    const s = window.ESCENAS[f.escena];
    const c = conteo(f.escena);
    const sin = f.estado !== 'transmitiendo';
    let modo = f.bajoConsumo ? 'datos' : 'video';
    const v = el(`<section class="vista">
      <header class="barra-nav"><button class="volver" data-volver>${ico('chevronLeft')}Fuentes</button><span class="titulo">${f.id}</span><span class="der"><button class="boton-icono" data-max aria-label="Pantalla completa">${ico('maximize', 'chico')}</button></span></header>
      <div class="desplaza" style="padding-bottom:48px">
        <div class="video" data-video><img src="${s.src}" alt="Video de ${f.id}">
          <div data-cajas></div>
          <span class="esquina-sup num">${sin ? 'Sin señal' : `<span class="barras" data-n="${f.latencia > 400 ? 2 : f.latencia > 250 ? 3 : 4}"><i></i><i></i><i></i><i></i></span>${(f.latencia / 1000 + 0.2).toFixed(1).replace('.', ',')} s`}</span>
          <span class="esquina-inf num" data-modo-txt></span>
        </div>
        <div class="margen" style="padding-top:16px"><div class="segmentado" role="group" aria-label="Modo"><span class="indicador"></span><button data-modo="video">Video</button><button data-modo="datos">Solo datos</button></div></div>
        <div data-auto></div>
        <div class="contadores">${Object.entries(CL).map(([k, x]) => `<div class="contador"><b>${sin ? '–' : c[k]}</b><span><span class="muestra" style="--c:${x.color}"></span>${x.plural}</span></div>`).join('')}</div>
        <div class="seccion"><h2>Enlace</h2><div class="grupo">
          <div class="fila"><span class="eti">Latencia del video</span><span class="val num">${sin ? '–' : `${f.latencia} ms`}</span></div>
          <div class="fila"><span class="eti">Ancho de banda</span><span class="val num">${sin ? '–' : `${String(f.mbps).replace('.', ',')} Mb/s`}</span></div>
          <div class="fila"><span class="eti">Detector</span><span class="val">YOLO11s · ${f.modelo}<small>${sin ? '' : `${f.fps} FPS en la estación`}</small></span></div>
        </div></div>
        <div class="seccion"><h2>Alertas de esta fuente</h2></div>
        <div class="lista" data-alertas style="padding-bottom:16px"></div>
      </div></section>`);
    const lista = $('[data-alertas]', v);
    const suyas = E.alertas.filter((a) => a.fuente === f.id).slice(0, 4);
    suyas.length ? suyas.forEach((a) => lista.append(filaAlerta(a))) : lista.append(el('<div class="vacio" style="padding:24px"><span>Sin alertas en este turno.</span></div>'));
    const AW = pila.clientWidth || 393, k = AW / s.w, kh = (AW * 9) / 16 / s.h; // la imagen se recorta a 16:9 (object-fit: cover)
    const esc_ = Math.max(k, kh), offY = (s.h * esc_ - (AW * 9) / 16) / 2, offX = (s.w * esc_ - AW) / 2;
    const cajas = $('[data-cajas]', v);
    const puestas = []; // si dos etiquetas chocan, la segunda va debajo de su recuadro
    if (!sin) cajas.innerHTML = [...(window.OBJETOS[f.escena] || [])].sort((p, q) => q.conf - p.conf).map((o) => {
      const [x1, y1, x2, y2] = o.b;
      const ancho = (`${CL[o.cls].nombre} ${Math.round(o.conf * 100)} #${o.id}`.length * 7) + 8;
      const lx = x1 / s.w > 0.62 ? x2 * esc_ - offX - ancho : x1 * esc_ - offX, ly = y1 * esc_ - offY - 18;
      const libre = (y) => !puestas.some((r) => lx < r.x + r.w && lx + ancho > r.x && y < r.y + 18 && y + 18 > r.y);
      const yAbajo = y2 * esc_ - offY;
      const abajo = libre(ly) ? '' : libre(yAbajo) ? 'abajo' : 'sin-etiqueta'; // si no cabe, solo el recuadro
      if (abajo !== 'sin-etiqueta') puestas.push({ x: lx, y: abajo ? yAbajo : ly, w: ancho });
      return `<div class="hud-caja ${x1 / s.w > 0.62 ? 'der' : ''} ${abajo}" style="--c:${CL[o.cls].color};left:${x1 * esc_ - offX}px;top:${y1 * esc_ - offY}px;width:${(x2 - x1) * esc_}px;height:${(y2 - y1) * esc_}px"><span class="num">${CL[o.cls].nombre} ${Math.round(o.conf * 100)} #${o.id}</span></div>`;
    }).join('');
    const seg = $('.segmentado', v), ind = $('.indicador', seg);
    const pintarModo = () => {
      $$('[data-modo]', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
      const b = $(`[data-modo="${modo}"]`, seg);
      ind.style.width = `${b.offsetWidth}px`; ind.style.transform = `translateX(${b.offsetLeft}px)`;
      $('[data-video]', v).classList.toggle('bajo', modo === 'datos');
      $('[data-modo-txt]', v).textContent = sin ? 'Última imagen recibida' : modo === 'video' ? `WebRTC · ${f.res} · ${f.fps} FPS` : 'Miniatura de hace 2 s · 18 KB';
      $('[data-auto]', v).innerHTML = f.bajoConsumo && modo === 'datos'
        ? `<div class="aviso-franja">${ico('info', 'chico')}<div><b>Cambió sola a «Solo datos»</b>El enlace bajó de 1,5 Mb/s (ahora ${String(f.mbps).replace('.', ',')}). Ves recuadros y miniaturas sin gastar en video.</div></div>` : '';
    };
    requestAnimationFrame(() => { ind.style.transition = 'none'; pintarModo(); requestAnimationFrame(() => (ind.style.transition = '')); });
    // Deriva suave de las cajas para que se sienta en vivo (solo transform).
    let timer = null;
    if (!sin && !reducido) timer = setInterval(() => $$('.hud-caja', v).forEach((c) => { c.style.transform = `translate(${(Math.random() - 0.5) * 3}px, ${(Math.random() - 0.5) * 3}px)`; }), 1000);
    v.addEventListener('desmontar', () => clearInterval(timer));
    v.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('volver' in b.dataset) return volver();
      if (b.dataset.modo) { modo = b.dataset.modo; vibrar(8); return pintarModo(); }
      if (b.dataset.id) return abrirAlerta(b.dataset.id);
      if ('max' in b.dataset) return aviso('Pantalla completa', 'Gira el teléfono: el video ocupa toda la pantalla y la franja de clasificación sigue visible.', { icono: 'maximize' });
    });
    return v;
  }

  // ---------- Mapa (fase 2): curvas de nivel dibujadas, como un MBTiles topográfico sin conexión ----------
  function pantallaMapa() {
    const n = el(`<div style="position:relative;flex:1;min-height:0">
      <div class="mapa" data-mapa><canvas></canvas><svg class="capa" data-capa></svg></div>
      <div class="mapa-flota" style="top:8px"><div class="panel-flota mapa-titulo"><b>Mapa</b><span>Sin conexión · Uyuca 1:25 000 · 84 MB en el teléfono</span></div></div>
      <div class="mapa-botones" style="top:88px"><button class="panel-flota" data-centrar aria-label="Centrar en el dron">${ico('locate', 'chico')}</button><button class="panel-flota" data-capas aria-label="Capas">${ico('layers', 'chico')}</button></div>
      <div class="ficha-mapa panel-flota" data-ficha style="bottom:106px"></div>
    </div>`);
    requestAnimationFrame(() => dibujarMapa(n));
    return n;
  }
  function dibujarMapa(n) {
    const caja = $('[data-mapa]', n), cv = $('canvas', caja), svg = $('[data-capa]', caja);
    const W = caja.clientWidth, H = caja.clientHeight, dpr = devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const noche = tel.dataset.tema === 'noche';
    const colinas = [[0.28, 0.3, 0.22, 900], [0.75, 0.22, 0.18, 700], [0.6, 0.68, 0.25, 820], [0.15, 0.8, 0.16, 520], [0.9, 0.85, 0.2, 610], [0.45, 0.48, 0.1, 300]];
    const alt = (x, y) => { let h = 1200; for (const [cx, cy, r, a] of colinas) { const dx = x / W - cx, dy = (y / H - cy) * (H / W); h += a * Math.exp(-(dx * dx + dy * dy) / (2 * r * r)); } return h + 40 * Math.sin(x / 37) * Math.cos(y / 53); };
    g.fillStyle = noche ? '#15181a' : '#ecebe5'; g.fillRect(0, 0, W, H);
    const paso = 5, cols = Math.ceil(W / paso) + 1, filas = Math.ceil(H / paso) + 1;
    const val = new Float32Array(cols * filas);
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) val[j * cols + i] = alt(i * paso, j * paso);
    // Marching squares por nivel.
    for (let nivel = 1240; nivel < 2200; nivel += 40) {
      const indice = nivel % 200 === 0;
      g.strokeStyle = noche ? (indice ? '#4a5157' : '#2c3237') : (indice ? '#b49e7c' : '#d3c6ae');
      g.lineWidth = indice ? 1.4 : 0.8;
      g.beginPath();
      for (let j = 0; j < filas - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = val[j * cols + i], b = val[j * cols + i + 1], c = val[(j + 1) * cols + i + 1], d = val[(j + 1) * cols + i];
        const caso = (a > nivel) * 8 + (b > nivel) * 4 + (c > nivel) * 2 + (d > nivel);
        if (caso === 0 || caso === 15) continue;
        const x = i * paso, y = j * paso, t = (p, q) => (nivel - p) / (q - p);
        const arriba = [x + paso * t(a, b), y], der = [x + paso, y + paso * t(b, c)], abajo = [x + paso * t(d, c), y + paso], izq = [x, y + paso * t(a, d)];
        const segs = { 1: [izq, abajo], 2: [abajo, der], 3: [izq, der], 4: [arriba, der], 5: [izq, arriba, abajo, der], 6: [arriba, abajo], 7: [izq, arriba], 8: [izq, arriba], 9: [arriba, abajo], 10: [izq, abajo, arriba, der], 11: [arriba, der], 12: [izq, der], 13: [abajo, der], 14: [izq, abajo] }[caso];
        for (let s = 0; s < segs.length; s += 2) { g.moveTo(...segs[s]); g.lineTo(...segs[s + 1]); }
      }
      g.stroke();
    }
    // Río y camino.
    g.lineCap = 'round';
    g.strokeStyle = noche ? '#2d4c66' : '#8fb3d1'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-10, H * 0.62); g.bezierCurveTo(W * 0.25, H * 0.55, W * 0.4, H * 0.75, W * 0.62, H * 0.6); g.bezierCurveTo(W * 0.8, H * 0.48, W * 0.9, H * 0.52, W + 10, H * 0.44); g.stroke();
    g.strokeStyle = noche ? '#5a6168' : '#ffffff'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(W * 0.05, -10); g.bezierCurveTo(W * 0.2, H * 0.25, W * 0.55, H * 0.2, W * 0.5, H * 0.45); g.bezierCurveTo(W * 0.45, H * 0.7, W * 0.75, H * 0.75, W * 0.7, H + 10); g.stroke();
    g.strokeStyle = noche ? '#2c3237' : '#c9bfae'; g.lineWidth = 1; g.stroke();
    // Capa: zonas, huella de la cámara, dron y detecciones (con su error estimado).
    const tinta = noche ? '#F1F3F4' : '#111417';
    const det = [
      { id: 'A-0148', cls: 'person', x: 0.47, y: 0.4, err: 14 },
      { id: 'A-0146', cls: 'person', x: 0.43, y: 0.37, err: 14 },
      { id: 'A-0144', cls: 'car', x: 0.52, y: 0.5, err: 30 },
      { id: 'A-0142', cls: 'car', x: 0.66, y: 0.74, err: 46 },
    ];
    svg.innerHTML = `
      <polygon points="${W * 0.36},${H * 0.3} ${W * 0.6},${H * 0.27} ${W * 0.64},${H * 0.46} ${W * 0.4},${H * 0.5}" fill="${tinta}" fill-opacity=".06" stroke="${tinta}" stroke-width="1.5" stroke-dasharray="6 4"/>
      <text x="${W * 0.37}" y="${H * 0.29 - 6}" fill="${tinta}" font-size="12" font-weight="700" letter-spacing=".06em">ACCESO NORTE · PRIORIDAD ALTA</text>
      <polygon points="${W * 0.55},${H * 0.66} ${W * 0.8},${H * 0.64} ${W * 0.78},${H * 0.82} ${W * 0.57},${H * 0.84}" fill="${tinta}" fill-opacity=".04" stroke="${tinta}" stroke-width="1.5" stroke-dasharray="6 4"/>
      <text x="${W * 0.56}" y="${H * 0.86 + 14}" fill="${tinta}" font-size="12" font-weight="700" letter-spacing=".06em">CAMINO AL LLANO</text>
      <polygon points="${W * 0.38},${H * 0.33} ${W * 0.58},${H * 0.33} ${W * 0.66},${H * 0.55} ${W * 0.3},${H * 0.55}" fill="${tinta}" fill-opacity=".08" stroke="${tinta}" stroke-opacity=".4"/>
      ${det.map((d) => `<g data-det="${d.id}" style="cursor:pointer"><circle cx="${d.x * W}" cy="${d.y * H}" r="${d.err}" fill="${CL[d.cls].color}" fill-opacity=".14" stroke="${CL[d.cls].color}" stroke-opacity=".7"/>
        <circle cx="${d.x * W}" cy="${d.y * H}" r="6" fill="${CL[d.cls].color}" stroke="${noche ? '#0D0F11' : '#fff'}" stroke-width="2"/><circle cx="${d.x * W}" cy="${d.y * H}" r="22" fill="transparent"/></g>`).join('')}
      <g transform="translate(${W * 0.48},${H * 0.62}) rotate(-8)"><path d="M0 -16 L11 12 L0 6 L-11 12 Z" fill="${tinta}" stroke="${noche ? '#0D0F11' : '#fff'}" stroke-width="2" stroke-linejoin="round"/></g>
      <text x="${W * 0.48 + 16}" y="${H * 0.62 + 24}" fill="${tinta}" font-size="12" font-weight="700">DRN-01 · 120 m</text>
      <g transform="translate(16, ${H - 120})"><rect width="80" height="4" fill="${tinta}"/><rect width="40" height="4" fill="${noche ? '#0D0F11' : '#fff'}" stroke="${tinta}"/><text y="-6" fill="${tinta}" font-size="12" font-weight="600">200 m</text></g>`;
    const ficha = $('[data-ficha]', n);
    svg.addEventListener('click', (e) => {
      const gdet = e.target.closest('[data-det]');
      if (!gdet) { ficha.classList.remove('visible'); return; }
      const a = alerta(gdet.dataset.det); if (!a) return;
      ficha.innerHTML = `${miniatura(a, 56)}<span><b style="font-weight:600">${CL[a.cls].nombre} · ${pct(a.conf)}</b><br><span style="font-size:14px;color:var(--tinta2)" class="num">${a.id} · ${hace(a.t)} · ± ${a.geo ? a.geo.err : '–'} m</span></span><button class="boton suave" data-abrir="${a.id}">Abrir</button>`;
      ficha.classList.add('visible');
      vibrar(8);
    });
    ficha.addEventListener('click', (e) => { const b = e.target.closest('[data-abrir]'); if (b) abrirAlerta(b.dataset.abrir); });
    $('[data-centrar]', n).addEventListener('click', () => aviso('Centrado en DRN-01', 'Rumbo 352° · cámara a −62°', { icono: 'locate' }));
    $('[data-capas]', n).addEventListener('click', () => abrirHoja({ titulo: 'Capas', cuerpo: ['Detecciones', 'Huella de la cámara', 'Zonas de interés', 'Curvas de nivel'].map((x) => `<button class="opcion" role="checkbox" aria-checked="true"><span>${x}</span><span class="marca">${ico('check', 'mini')}</span></button>`).join('') + '<p style="margin-top:16px">Mapas guardados: Uyuca (84 MB), La Tigra (112 MB). Se cargan por MDM antes de salir.</p>' }));
  }

  // ---------- Cuenta ----------
  function pantallaCuenta() {
    const u = window.USUARIO;
    const n = el(`<div class="desplaza" style="padding-bottom:120px">
      <div class="encabezado"><h1 class="titulo-grande">Cuenta</h1><span data-zona="enlace">${indicadorEnlace()}</span></div>
      <div class="seccion" style="padding-top:16px"><div class="grupo"><div class="fila" style="min-height:72px">
        <span style="width:48px;height:48px;border-radius:24px;background:var(--superficie3);display:grid;place-items:center;font-weight:700">LM</span>
        <span class="crece"><b style="font-size:20px;font-weight:600">${u.nombre}</b><small>${u.usuario} · ${u.rol} · ${u.unidad}</small></span></div></div></div>
      <div class="seccion"><h2>Este teléfono</h2><div class="grupo">
        <div class="fila">${ico('smartphone')}<span class="crece">${u.dispositivo}<small>Enrolado el 12 nov 2026 · distribuido por MDM</small></span></div>
        <div class="fila">${ico('key')}<span class="crece">Certificado del teléfono<small>Válido hasta el 12 feb 2027 · llave en el chip seguro</small></span></div>
        <div class="fila">${ico('shieldCheck')}<span class="crece">Revisión de seguridad<small>Sin root, depurador, emulador ni ganchos</small></span></div>
      </div></div>
      <div class="seccion"><h2>Sesión</h2><div class="grupo">
        <div class="fila">${ico('lock')}<span class="crece">Se bloquea tras ${window.CONFIG.bloqueoMin} min sin uso<small>Se desbloquea con Face ID</small></span></div>
        <div class="fila">${ico('vibrate')}<span class="crece">Avisos con vibración propia<small>El aviso solo dice «Nueva alerta»</small></span><button class="boton suave" data-probar>Probar</button></div>
      </div></div>
      <div class="seccion"><h2>Sin conexión</h2><div class="grupo">
        <div class="fila">${ico('database')}<span class="crece">${E.alertas.length + 118} alertas guardadas<small>Cifradas en el teléfono · capturas caducan a las 72 h</small></span></div>
        <div class="fila">${ico('upload')}<span class="crece" data-cola>${E.cola.length ? `${E.cola.length} acciones por enviar` : 'Todo enviado'}<small>Si hay conflicto, manda la estación</small></span></div>
        <div class="fila">${ico('map')}<span class="crece">Mapas guardados<small>Uyuca · La Tigra · 196 MB</small></span></div>
      </div></div>
      <div class="seccion"><h2>Pantalla</h2><div class="segmentado" role="group" aria-label="Tema"><span class="indicador"></span>
        <button data-tema="auto">Automático</button><button data-tema="dia">Día</button><button data-tema="noche">Noche</button></div></div>
      <div class="seccion"><button class="boton peligro ancho grande" data-salir>${ico('logOut', 'chico')}Cerrar sesión</button></div>
      <div class="seccion"><h2>Solo en el prototipo</h2><div class="grupo">
        <button class="fila" data-sim="senal">${ico('wifiOff')}<span class="crece">${E.conectado ? 'Simular que se cae el enlace' : 'Volver a conectar'}</span></button>
        <button class="fila" data-sim="alerta">${ico('bell')}<span class="crece">Hacer llegar una alerta</span></button>
        <button class="fila" data-sim="bloqueo">${ico('lock')}<span class="crece">Bloquear ahora</span></button>
        <button class="fila" data-sim="restringido">${ico('shieldAlert')}<span class="crece">Ver el modo restringido</span></button>
        <button class="fila" data-sim="enrolar">${ico('key')}<span class="crece">Ver el enrolamiento</span></button>
      </div></div>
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
    n.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tema) { E.temaElegido = b.dataset.tema; pintar(true); setTimeout(aplicarTema, 120); return; }
      if ('probar' in b.dataset) { vibrar(VIBRA_ALERTA); return aviso('Nueva alerta', 'Así suena y vibra. Sin datos en el aviso.', { icono: 'bell' }); }
      if ('salir' in b.dataset) return pantallaLogin();
      if (b.dataset.accion === 'enlace') return hojaEnlace();
      const s = b.dataset.sim;
      if (s === 'senal') { cambiarSenal(); irA('cuenta'); }
      if (s === 'alerta') { const d = E.porLlegar.shift() || window.POR_LLEGAR[0]; llegaAlerta(d); }
      if (s === 'bloqueo') pantallaBloqueo();
      if (s === 'restringido') pantallaRestringido();
      if (s === 'enrolar') pantallaEnrolar();
    });
    return n;
  }

  // ---------- Conectividad degradada ----------
  let reintento = null;
  function cambiarSenal() {
    if (E.conectado) {
      E.conectado = false; E.desconectadoDesde = Date.now(); E.intento = 0;
      aviso('Sin conexión con la estación', 'Sigues viendo lo guardado. Tus acciones se envían al volver.', { icono: 'wifiOff' });
      reintento = setInterval(() => { E.intento++; }, 4000);
    } else {
      clearInterval(reintento);
      const n = E.cola.length;
      E.conectado = true; E.cola = [];
      E.alertas.forEach((a) => { if (a.pendiente) { a.pendiente = false; a.historial = a.historial.map((h) => ({ ...h, que: h.que.replace(' (en cola)', '') })); } });
      aviso('Conectado de nuevo', n ? `Se enviaron ${n} ${n === 1 ? 'acción' : 'acciones'}. Si alguien decidió antes, manda la estación.` : 'Datos al día.', { icono: 'refresh' });
    }
    $$('[data-zona="enlace"]').forEach((z) => (z.innerHTML = indicadorEnlace()));
    $$('[data-zona="desconexion"]').forEach((z) => (z.innerHTML = avisoDesconexion()));
  }
  // Contadores vivos: «hace N s», sin repintar la lista.
  setInterval(() => {
    $$('[data-hace]').forEach((s) => (s.textContent = `${fmtHora(s.dataset.hace)} · ${hace(s.dataset.hace)}`));
    $$('[data-hace-corto]').forEach((s) => (s.textContent = hace(s.dataset.haceCorto)));
    if (!E.conectado) $$('[data-zona="desconexion"]').forEach((z) => (z.innerHTML = avisoDesconexion()));
  }, 1000);

  // ---------- Acceso: iniciar sesión, bloqueo, enrolamiento, modo restringido ----------
  function pantallaLogin() {
    const v = el(`<section class="vista"><div class="acceso">
      <div class="marca-app">${window.LOGO}<div><h1>Vigilancia Aérea</h1><p class="lema">Estación ${window.CONFIG.estacion} · red privada de la unidad</p></div></div>
      <div class="campo"><label for="u">Usuario</label><input id="u" autocomplete="username" autocapitalize="none" autocorrect="off" value="operador1"></div>
      <div class="campo"><label for="c">Contraseña</label><input id="c" type="password" autocomplete="current-password" value="••••••••••••"></div>
      <div class="campo otp"><label for="o">Código de 6 dígitos</label><input id="o" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"><span class="ayuda">De tu app autenticadora. <button class="enlace-texto" style="font-size:14px" data-llave>Usar llave física</button></span></div>
      <button class="boton fuerte grande ancho" data-entrar>Entrar</button>
      <p class="pie-acceso">${ico('shieldCheck', 'mini')}Teléfono ${window.USUARIO.dispositivo} enrolado · certificado válido</p>
    </div></section>`);
    montarRaiz(v); raiz = null;
    v.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('entrar' in b.dataset) {
        const o = $('#o', v);
        if (!/^\d{6}$/.test(o.value)) { o.style.boxShadow = 'inset 0 0 0 2px var(--peligroTinta)'; $('.ayuda', o.parentElement).innerHTML = '<span style="color:var(--peligroTinta)">Escribe los 6 dígitos que muestra tu app autenticadora.</span>'; o.focus(); return; }
        montarApp('alertas');
      }
      if ('llave' in b.dataset) aviso('Acerca tu llave FIDO2', 'O conéctala por USB-C. El código no hace falta.', { icono: 'key' });
    });
  }
  function pantallaBloqueo() {
    const v = el(`<section class="vista"><div class="acceso" style="justify-content:center;text-align:center;align-items:center">
      ${window.LOGO}<h1 style="margin-top:24px;font-size:24px">Sesión bloqueada</h1>
      <p class="lema" style="max-width:300px">Pasaron ${window.CONFIG.bloqueoMin} minutos sin uso. Las alertas siguen llegando y te avisamos con la vibración de siempre.</p>
      <button class="boton fuerte grande ancho" data-desbloquear>${ico('scanFace', 'chico')}Desbloquear con Face ID</button>
      <button class="enlace-texto" style="margin-top:16px" data-pass>Usar mi contraseña</button>
    </div></section>`);
    montarRaiz(v); raiz = null;
    v.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('desbloquear' in b.dataset) montarApp(E.pestana || 'alertas');
      if ('pass' in b.dataset) pantallaLogin();
    });
  }
  function pantallaEnrolar() {
    const v = el(`<section class="vista"><div class="acceso">
      <div class="marca-app">${window.LOGO}<div><h1>Enrolar este teléfono</h1><p class="lema">Pide a tu administrador un código de enrolamiento. Sirve una sola vez y vence en 10 minutos.</p></div></div>
      <div class="campo"><label for="ce">Código de enrolamiento</label><input id="ce" autocapitalize="characters" autocorrect="off" placeholder="XXXX-XXXX" value="K7QD-M2PX"><span class="ayuda">Estación est01.vigilancia.lan · la configuró tu organización</span></div>
      <div class="pasos" data-pasos></div>
      <button class="boton fuerte grande ancho" data-enrolar>Enrolar este teléfono</button>
      <p class="pie-acceso">${ico('info', 'mini')}La llave se crea dentro del chip seguro y nunca sale del teléfono.</p>
    </div></section>`);
    montarRaiz(v); raiz = null;
    const PASOS = ['Crear la llave en el chip seguro', 'Enviar la solicitud de certificado', 'Instalar el certificado del teléfono'];
    v.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (!('enrolar' in b.dataset)) return;
      if (b.dataset.listo) return pantallaLogin();
      b.disabled = true;
      const caja = $('[data-pasos]', v);
      caja.innerHTML = PASOS.map((p, i) => `<div class="paso" data-i="${i}"><span class="ico-paso"></span>${p}</div>`).join('');
      let i = 0;
      const avanzar = () => {
        $$('.paso', caja).forEach((p, j) => { p.className = `paso ${j < i ? 'hecho' : j === i ? 'activo' : ''}`; $('.ico-paso', p).innerHTML = j < i ? ico('check', 'chico') : j === i ? '<span class="giro"></span>' : ''; });
        if (i === PASOS.length) { b.disabled = false; b.dataset.listo = '1'; b.textContent = 'Seguir a iniciar sesión'; vibrar([12, 40, 12]); return; }
        i++; setTimeout(avanzar, 900);
      };
      avanzar();
    });
  }
  function pantallaRestringido() {
    const v = el(`<section class="vista"><div class="acceso">
      <div class="marca-app"><svg class="i" style="width:48px;height:48px;color:var(--peligroTinta)" viewBox="0 0 24 24">${window.ICONOS.shieldAlert}</svg><div><h1>Modo restringido</h1><p class="lema">Este teléfono no pasó la revisión de seguridad. Puedes ver el estado de las fuentes, pero las capturas, el video y el mapa quedan ocultos.</p></div></div>
      <div class="revision">
        <div>${ico('check')}Sistema sin modificar (sin root ni jailbreak)</div>
        <div class="falla">${ico('x')}Hay un depurador conectado</div>
        <div>${ico('check')}Teléfono real, no un emulador</div>
        <div>${ico('check')}Sin herramientas que intercepten la app</div>
      </div>
      <p class="lema" style="margin-top:24px">Se avisó a la estación. Desconecta el cable o la depuración y vuelve a revisar; si no sabes por qué pasa, avisa a tu administrador.</p>
      <button class="boton fuerte grande ancho" data-revisar>Volver a revisar</button>
    </div></section>`);
    montarRaiz(v); raiz = null;
    v.addEventListener('click', (e) => { if (e.target.closest('[data-revisar]')) montarApp('alertas'); });
  }

  // ---------- Bloqueo por inactividad y cubierta del selector de apps ----------
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, () => (E.ultimoUso = Date.now()), { passive: true }));
  setInterval(() => { if (raiz && Date.now() - E.ultimoUso > window.CONFIG.bloqueoMin * 60000) pantallaBloqueo(); }, 5000);
  document.addEventListener('visibilitychange', () => $('#cubierta').classList.toggle('visible', document.hidden));

  // ---------- Inicio ----------
  const inicio = P.get('pantalla') || 'alertas';
  if (inicio === 'login') pantallaLogin();
  else if (inicio === 'bloqueo') pantallaBloqueo();
  else if (inicio === 'enrolar') pantallaEnrolar();
  else if (inicio === 'restringido') pantallaRestringido();
  else if (inicio === 'detalle') { montarApp('alertas'); const a = alerta(P.get('id') || 'A-0148'); if (P.get('decidida')) { a.status = 'confirmed'; a.por = window.USUARIO.nombre; } const v = pantallaDetalle(a); v.classList.add('entrando'); pila.append(v); vistas.push(v); v.classList.remove('entrando'); if (P.get('hoja') === 'mas') setTimeout(() => hojaMas(v, a), 50); if (P.get('hoja') === 'custodia') setTimeout(() => hojaCustodia(a), 50); if (P.get('zoom')) setTimeout(() => $('[data-zoom]', v).click(), 50); }
  else if (inicio === 'vivo') { montarApp('fuentes'); const v = pantallaVivo(fuente(P.get('fuente') || 'CAM-01')); pila.append(v); vistas.push(v); }
  else { montarApp(['alertas', 'fuentes', 'mapa', 'cuenta'].includes(inicio) ? inicio : 'alertas'); if (P.get('hoja') === 'filtros') setTimeout(hojaFiltros, 50); }

  // Alertas que llegan solas (solo en el modo normal, no en capturas).
  if (!P.get('quieto')) {
    setTimeout(function llegar() {
      if (E.conectado && E.porLlegar.length) llegaAlerta(E.porLlegar.shift());
      if (E.porLlegar.length) setTimeout(llegar, 35000);
    }, 9000);
  }
})();
