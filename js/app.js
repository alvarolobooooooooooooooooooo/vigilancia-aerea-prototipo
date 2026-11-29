// Arranque: decide si hay estación (misma origen) o modo demostración, y monta la interfaz.
import { E } from './estado.js';
import * as UI from './ui.js';

const P = new URLSearchParams(location.search);

async function elegirFuente() {
  if (P.get('demo') === '1') return import('./datos/demo.js');
  try {
    const r = await fetch('/api/v1/ping', { cache: 'no-store', credentials: 'same-origin' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) return import('./datos/estacion.js');
  } catch { /* sin estación */ }
  return import('./datos/demo.js');
}

async function arrancar() {
  const F = await elegirFuente();
  E.modo = F.modo;
  E.temaElegido = P.get('tema') || localStorage.getItem('va-tema') || 'auto';
  UI.montar(F);
  addEventListener('error', (e) => F.registrarFallo(e.error ?? e.message));
  addEventListener('unhandledrejection', (e) => F.registrarFallo(e.reason));
  const fase = await F.iniciar();
  const ir = P.get('pantalla');
  if (E.modo === 'demo' && ir) return UI.irPrueba(ir, P);
  // Si se recargó para aplicar el tema a la barra de estado, se vuelve a la misma pestaña y sin entrada escalonada.
  const volverA = sessionStorage.getItem('va-volver-a');
  sessionStorage.removeItem('va-volver-a');
  if (volverA) E.pestana = volverA;
  if (fase === 'bloqueada') UI.pantallaBloqueo();
  else if (fase === 'sin_sesion') UI.pantallaLogin();
  else UI.montarApp(volverA || 'alertas', { entrada: !volverA }); // al abrir la app el contenido entra escalonado
}

if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
  navigator.serviceWorker?.register('./sw.js').catch(() => undefined);
  // Versión nueva: no se recarga sola (podría cortar a alguien a mitad de una decisión); se avisa.
  const habia = Boolean(navigator.serviceWorker?.controller);
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (habia) import('./estado.js').then((m) => m.emitir('aviso', { titulo: 'Versión nueva lista', texto: 'Se aplica la próxima vez que abras la app.', icono: 'refresh' }));
  });
}
arrancar();
