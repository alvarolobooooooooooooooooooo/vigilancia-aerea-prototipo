// Estado de la app y eventos. La interfaz lee de aquí; la fuente de datos (demo o estación) escribe aquí.
// Forma interna de una alerta (la misma que usa toda la interfaz):
//   { id, cls, conf, fuente, track, frame, b:[x1,y1,x2,y2], w, h, t, status, posibleDup, dupDe,
//     geo:{lat,lon,err}|null, zona, por, notas:[{autor,t,texto}], historial:[{t,quien,que}], version, pendiente, sha }
export const E = {
  modo: 'demo', // demo · estacion
  fase: 'cargando',
  usuario: null,
  config: { clasificacion: { texto: 'USO OFICIAL', fondo: '#3A3F45', tinta: '#FFFFFF' }, bloqueoMin: 5, estacion: 'EST-01', umbralMbps: 1.5, cacheHoras: 72, retencionDias: 30 },
  alertas: [],
  fuentes: [],
  zonas: [],
  conexion: { estado: 'conectada', ultimoMensaje: Date.now(), desde: null, intento: 0, proximo: null, latencia: null },
  cola: 0,
  filtro: 'pendientes',
  clases: new Set(['person', 'car', 'motorcycle', 'truck']),
  fuenteFiltro: null,
  temaElegido: 'auto',
  boveda: null, // modo de la bóveda: prf · local · null
};

const oyentes = new Map();
export function en(evento, fn) {
  if (!oyentes.has(evento)) oyentes.set(evento, new Set());
  oyentes.get(evento).add(fn);
  return () => oyentes.get(evento).delete(fn);
}
export function emitir(evento, dato) {
  (oyentes.get(evento) || []).forEach((fn) => { try { fn(dato); } catch (e) { console.error(e); } });
}

export const alerta = (id) => E.alertas.find((a) => a.id === id);
export const fuenteDe = (id) => E.fuentes.find((f) => f.id === id);

/** Inserta o reemplaza (manda la versión más alta). Devuelve 'nueva' | 'cambio' | null. */
export function ponerAlerta(a) {
  const i = E.alertas.findIndex((x) => x.id === a.id);
  if (i < 0) {
    E.alertas.push(a);
    E.alertas.sort((x, y) => (x.t < y.t ? 1 : -1));
    return 'nueva';
  }
  if ((a.version ?? 0) < (E.alertas[i].version ?? 0)) return null;
  E.alertas[i] = { ...E.alertas[i], ...a };
  return 'cambio';
}
