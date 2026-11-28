// Fuente de datos de demostración: misma interfaz que estacion.js, todo simulado en el teléfono.
// Sirve para mostrar la app sin estación (GitHub Pages) y para probar el diseño.
import { E, emitir, ponerAlerta, alerta } from '../estado.js';
import { CL } from '../tokens.js';
import * as D from './demo-datos.js';

export const modo = 'demo';
const P = new URLSearchParams(location.search);
let siguiente = 149;
const porLlegar = [...D.POR_LLEGAR];

export function hashDe(s) {
  let h = 2166136261 >>> 0; const out = [];
  for (let r = 0; r < 8; r++) { for (const c of s + r) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } out.push(h.toString(16).padStart(8, '0')); }
  return out.join('');
}

function historial(a) {
  const h = [{ t: a.t, quien: 'Estación EST-01', que: `Creó la alerta y la captura (SHA-256 ${hashDe(a.id).slice(0, 8)}…)` }];
  if (a.status !== 'new') h.push({ t: new Date(new Date(a.t).getTime() + 40000).toISOString(), quien: a.por || D.USUARIO.nombre, que: 'La abrió (vista)' });
  const verbo = { confirmed: 'La confirmó', false_positive: 'La marcó como falso positivo', duplicate: `La marcó como duplicada de ${a.dupDe}`, escalated: 'La escaló a supervisor' }[a.status];
  if (verbo) h.push({ t: new Date(new Date(a.t).getTime() + 95000).toISOString(), quien: a.por, que: verbo });
  return h;
}
function completar(a) {
  const s = D.ESCENAS[a.escena];
  return { ...a, w: s.w, h: s.h, notas: a.notas ?? (a.nota ? [{ autor: a.por, t: a.t, texto: a.nota }] : []), historial: a.historial ?? historial(a),
    version: 1, sha: hashDe(a.id), zonas: a.zona ? [a.zona] : [], prioridad: D.ZONAS.find((z) => z.id === a.zona)?.prioridad === 'alta' ? 'high' : 'normal', modelo: 'visdrone' };
}
function conteo(escena) {
  const c = { person: 0, car: 0, motorcycle: 0, truck: 0 };
  (D.OBJETOS[escena] || []).forEach((o) => c[o.cls]++);
  return c;
}

export async function iniciar() {
  E.usuario = { usuario: D.USUARIO.usuario, nombre: D.USUARIO.nombre, rol: 'operator', unidad: D.USUARIO.unidad, permisos: ['alerts:classify'], dispositivo: D.USUARIO.dispositivo };
  E.config = { ...E.config, clasificacion: D.CONFIG.clasificacion, bloqueoMin: D.CONFIG.bloqueoMin, estacion: D.CONFIG.estacion };
  E.fuentes = D.FUENTES.map((f) => ({ ...f, conteo: conteo(f.escena) }));
  E.zonas = D.ZONAS;
  E.alertas = [];
  D.ALERTAS.forEach((a) => ponerAlerta(completar(a)));
  if (P.get('conectado') === '0') { E.conexion = { ...E.conexion, estado: 'desconectada', desde: Date.now() - 42000, ultimoMensaje: Date.now() - 42000, intento: 0, proximo: Date.now() + 1000 }; E.cola = 2; }
  else E.conexion = { ...E.conexion, estado: 'conectada', latencia: 84 };
  if (!P.get('quieto')) setTimeout(function llegar() {
    if (E.conexion.estado === 'conectada' && porLlegar.length) nueva(porLlegar.shift());
    if (porLlegar.length) setTimeout(llegar, 35000);
  }, 9000);
  setInterval(() => { if (E.conexion.estado === 'conectada') E.conexion.ultimoMensaje = Date.now(); }, 5000);
  return 'lista';
}

export function nueva(datos = porLlegar.shift() || D.POR_LLEGAR[0]) {
  const a = completar({ ...datos, id: `A-0${siguiente++}`, t: new Date().toISOString(), status: 'new', frame: 18500 + siguiente * 7,
    geo: datos.fuente === 'CAM-01' ? { lat: 14.08124, lon: -87.19346, err: 12 } : { lat: 14.10731, lon: -87.16015, err: 41 } });
  ponerAlerta(a);
  emitir('alerta:nueva', alerta(a.id));
}

export async function entrar(_u, _c, otp) {
  if (!/^\d{6}$/.test(otp)) throw Object.assign(new Error('otp'), { codigo: 'invalid_credentials' });
}
export const desbloquear = async () => true;
export const bloquear = () => {};
export const salir = async () => {};
export const olvidarTelefono = async () => {};
export const sincronizar = async () => {};
export const activarAvisos = async () => 'demo';
export const registrarFallo = () => {};

export async function accion(id, c) {
  const a = alerta(id);
  const que = { confirmed: 'La confirmó', false_positive: 'La marcó como falso positivo', duplicate: `La marcó como duplicada de ${c.duplicate_of}`, escalated: 'La escaló a supervisor', seen: 'La abrió (vista)' }[c.status];
  const offline = E.conexion.estado !== 'conectada';
  const n = { ...a, version: a.version + 1, pendiente: offline, historial: [...a.historial] };
  if (c.status) { n.status = c.status; n.por = E.usuario.nombre; n.historial.push({ t: new Date().toISOString(), quien: E.usuario.nombre, que: que + (offline ? ' (en cola)' : '') }); }
  if (c.status === 'duplicate') n.dupDe = c.duplicate_of;
  if (c.note) { n.notas = [...a.notas, { autor: E.usuario.nombre, t: new Date().toISOString(), texto: c.note }]; n.historial.push({ t: new Date().toISOString(), quien: E.usuario.nombre, que: 'Añadió una nota' }); }
  ponerAlerta(n);
  if (offline) { E.cola++; emitir('cola'); }
  emitir('alerta:cambio', alerta(id));
  return offline ? 'en_cola' : 'enviada';
}

export const srcInmediato = (a) => D.ESCENAS[a.escena]?.src ?? null;
export async function imagen(a) { return { estado: 'ok', src: srcInmediato(a), sha256: hashDe(a.id), desdeCache: false }; }
export async function miniaturaFuente(id) { return D.ESCENAS[E.fuentes.find((f) => f.id === id)?.escena]?.src ?? null; }
export const huellaDe = (a) => hashDe(a.id);
export const whep = () => null;
export const videoSimulado = (f) => D.ESCENAS[f.escena]?.src ?? null; // la demo «transmite» la foto con las cajas encima

export async function custodia(a) {
  return [
    { t: a.t, quien: 'Estación EST-01', que: 'Guardó la captura y calculó su SHA-256' },
    { t: new Date(new Date(a.t).getTime() + 900).toISOString(), quien: 'Estación EST-01', que: 'Selló la entrada en la auditoría encadenada' },
    { t: new Date().toISOString(), quien: `${D.USUARIO.usuario} · ${D.USUARIO.dispositivo}`, que: 'Descargó la captura y verificó el SHA-256: coincide' },
  ];
}

/** Recuadros «en vivo» cada segundo, con una deriva pequeña como la del rastreo real. */
export function suscribirPistas(fuenteId, cb) {
  const f = E.fuentes.find((x) => x.id === fuenteId);
  const s = D.ESCENAS[f?.escena];
  if (!s || f.estado !== 'transmitiendo') return () => {};
  const tic = () => cb({ source_id: fuenteId, frame_size: { width: s.w, height: s.h },
    objects: (D.OBJETOS[f.escena] || []).map((o) => ({ track_id: o.id, class: o.cls, confidence: o.conf, bbox: { x1: o.b[0] + rnd(), y1: o.b[1] + rnd(), x2: o.b[2] + rnd(), y2: o.b[3] + rnd() } })) });
  tic();
  const t = setInterval(tic, 1000);
  return () => clearInterval(t);
}
const rnd = () => Math.round((Math.random() - 0.5) * 3);

// ---- Simulaciones (Cuenta → «Solo en el prototipo») ----
let reintento = null;
export function simularSenal() {
  if (E.conexion.estado === 'conectada') {
    E.conexion = { ...E.conexion, estado: 'desconectada', desde: Date.now(), intento: 0, proximo: Date.now() + 1000 };
    reintento = setInterval(() => { E.conexion.intento++; E.conexion.proximo = Date.now() + Math.min(30, 2 ** Math.min(E.conexion.intento, 5)) * 1000; }, 4000);
    emitir('aviso', { titulo: 'Sin conexión con la estación', texto: 'Sigues viendo lo guardado. Tus acciones se envían al volver.', icono: 'wifiOff' });
  } else {
    clearInterval(reintento);
    const n = E.cola;
    E.conexion = { ...E.conexion, estado: 'conectada', desde: null, proximo: null, ultimoMensaje: Date.now() };
    E.cola = 0;
    E.alertas.forEach((a) => { if (a.pendiente) { a.pendiente = false; a.historial = a.historial.map((h) => ({ ...h, que: h.que.replace(' (en cola)', '') })); } });
    emitir('aviso', { titulo: 'Conectado de nuevo', texto: n ? `Se enviaron ${n} ${n === 1 ? 'acción' : 'acciones'}. Si alguien decidió antes, manda la estación.` : 'Datos al día.', icono: 'refresh' });
    emitir('alertas:todas');
  }
  emitir('conexion');
}
export const claseNombre = (k) => CL[k].nombre;
