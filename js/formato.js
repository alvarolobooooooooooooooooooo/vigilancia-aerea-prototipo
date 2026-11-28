// Formatos en español y utilidades de DOM.
const dosD = (n) => String(n).padStart(2, '0');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const fmtHora = (iso) => { const d = new Date(iso); return `${dosD(d.getHours())}:${dosD(d.getMinutes())}:${dosD(d.getSeconds())}`; };
export const fmtUTC = (iso) => { const d = new Date(iso); return `${dosD(d.getUTCHours())}:${dosD(d.getUTCMinutes())}:${dosD(d.getUTCSeconds())} UTC`; };
export const fmtFecha = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
export const zona = () => { const m = -new Date().getTimezoneOffset() / 60; return `UTC${m >= 0 ? '+' : '−'}${Math.abs(m)}`; };
export function hace(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86400)} d`;
}
export const pct = (c) => `${Math.round(c * 100)} %`;
export const coord = (g) => `${Math.abs(g.lat).toFixed(5)}° ${g.lat >= 0 ? 'N' : 'S'}, ${Math.abs(g.lon).toFixed(5)}° ${g.lon >= 0 ? 'E' : 'O'}`;
export const dec = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
// Todo texto que viene de la estación pasa por aquí antes de ir a innerHTML.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const ESTADOS = { new: 'Nueva', seen: 'Vista', confirmed: 'Confirmada', false_positive: 'Falso positivo', duplicate: 'Duplicada', escalated: 'Escalada' };
export const decidida = (a) => !['new', 'seen'].includes(a.status);
export function vibrar(patron) { try { navigator.vibrate && navigator.vibrate(patron); } catch { /* sin vibración */ } }
export const VIBRA_ALERTA = [80, 60, 80, 60, 240]; // patrón propio: se reconoce sin mirar
