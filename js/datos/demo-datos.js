// Datos del modo demostración (sin estación). Mismas escenas y recuadros que el servidor simulado
// (servidor-simulado/escenas/escenas.json). Los recuadros se marcaron a mano sobre cada foto.
const ahora = Date.now();
const hace = (s) => new Date(ahora - s * 1000).toISOString();

export const ESCENAS = {
  plaza: { src: 'img/plaza.jpg', w: 1280, h: 854 },
  carretera: { src: 'img/carretera.jpg', w: 1280, h: 853 },
  llano: { src: 'img/llano.jpg', w: 1280, h: 853 },
  valle: { src: 'img/valle.jpg', w: 1280, h: 960 },
  rio: { src: 'img/rio.jpg', w: 1280, h: 720 },
};

// Lo que el detector «ve» en cada escena (para el video en vivo y los contadores).
export const OBJETOS = {
  plaza: [
    { id: 1452, cls: 'person', b: [808, 355, 960, 472], conf: 0.86 },
    { id: 1451, cls: 'person', b: [486, 276, 556, 344], conf: 0.74 },
    { id: 1453, cls: 'person', b: [550, 286, 580, 334], conf: 0.52 },
  ],
  carretera: [
    { id: 388, cls: 'car', b: [618, 468, 670, 496], conf: 0.91 },
    { id: 391, cls: 'car', b: [1030, 427, 1075, 450], conf: 0.84 },
  ],
  llano: [
    { id: 75, cls: 'car', b: [562, 489, 581, 504], conf: 0.63 },
    { id: 81, cls: 'car', b: [742, 793, 762, 810], conf: 0.71 },
    { id: 84, cls: 'car', b: [646, 584, 664, 598], conf: 0.58 },
    { id: 77, cls: 'truck', b: [247, 432, 283, 461], conf: 0.38 },
  ],
  valle: [
    { id: 14, cls: 'car', b: [635, 743, 649, 762], conf: 0.41 },
  ],
  rio: [],
};

export const FUENTES = [
  { id: 'DRN-01', nombre: 'Cerro Uyuca', tipo: 'dron', escena: 'valle', estado: 'transmitiendo', res: '1080p', fps: 30, latencia: 180, mbps: 3.8, modelo: 'VisDrone' },
  { id: 'DRN-02', nombre: 'Paso La Montañita', tipo: 'dron', escena: 'carretera', estado: 'transmitiendo', res: '1080p', fps: 27, latencia: 420, mbps: 1.2, modelo: 'VisDrone', bajoConsumo: true },
  { id: 'CAM-01', nombre: 'Plaza del puesto', tipo: 'camara', escena: 'plaza', estado: 'transmitiendo', res: '1080p', fps: 30, latencia: 90, mbps: 5.1, modelo: 'COCO base' },
  { id: 'DRN-04', nombre: 'Llano El Zamorano', tipo: 'dron', escena: 'llano', estado: 'transmitiendo', res: '1080p', fps: 24, latencia: 310, mbps: 2.4, modelo: 'VisDrone' },
  { id: 'DRN-03', nombre: 'Río Choluteca', tipo: 'dron', escena: 'rio', estado: 'sin_senal', desde: hace(184), modelo: 'VisDrone' },
];

export const ZONAS = [
  { id: 'Z1', nombre: 'Acceso norte', prioridad: 'alta', vehiculos: true },
  { id: 'Z2', nombre: 'Camino al llano', prioridad: 'normal', vehiculos: true },
];

// status: new · seen · confirmed · false_positive · duplicate · escalated
export const ALERTAS = [
  { id: 'A-0148', cls: 'person', conf: 0.84, fuente: 'CAM-01', escena: 'plaza', track: 1460, frame: 18412, b: [812, 349, 962, 468], t: hace(12), status: 'new', posibleDup: 'A-0147', geo: { lat: 14.08121, lon: -87.19342, err: 12 } },
  { id: 'A-0147', cls: 'person', conf: 0.86, fuente: 'CAM-01', escena: 'plaza', track: 1452, frame: 18344, b: [808, 355, 960, 472], t: hace(44), status: 'new', geo: { lat: 14.08119, lon: -87.19339, err: 12 } },
  { id: 'A-0146', cls: 'person', conf: 0.74, fuente: 'CAM-01', escena: 'plaza', track: 1451, frame: 18329, b: [486, 276, 556, 344], t: hace(58), status: 'new', geo: { lat: 14.08127, lon: -87.19351, err: 12 } },
  { id: 'A-0145', cls: 'person', conf: 0.33, fuente: 'CAM-01', escena: 'plaza', track: 1449, frame: 18201, b: [583, 248, 622, 290], t: hace(131), status: 'new', geo: { lat: 14.08129, lon: -87.19349, err: 12 } },
  { id: 'A-0144', cls: 'car', conf: 0.91, fuente: 'DRN-02', escena: 'carretera', track: 388, frame: 9310, b: [618, 468, 670, 496], t: hace(372), status: 'seen', zona: 'Z1', geo: { lat: 14.10734, lon: -87.16012, err: 38 } },
  { id: 'A-0143', cls: 'truck', conf: 0.38, fuente: 'DRN-04', escena: 'llano', track: 77, frame: 4102, b: [247, 432, 283, 461], t: hace(842), status: 'false_positive', zona: 'Z2', por: 'Cabo L. Mejía', nota: 'Es una caseta, no un camión.' },
  { id: 'A-0142', cls: 'car', conf: 0.63, fuente: 'DRN-04', escena: 'llano', track: 75, frame: 3988, b: [562, 489, 581, 504], t: hace(1090), status: 'escalated', zona: 'Z2', por: 'Cabo L. Mejía', geo: { lat: 14.01207, lon: -87.00411, err: 64 } },
  { id: 'A-0141', cls: 'person', conf: 0.69, fuente: 'CAM-01', escena: 'plaza', track: 1440, frame: 16120, b: [490, 272, 560, 346], t: hace(1860), status: 'duplicate', dupDe: 'A-0140', por: 'Cabo L. Mejía', geo: { lat: 14.08126, lon: -87.1935, err: 12 } },
  { id: 'A-0140', cls: 'person', conf: 0.71, fuente: 'CAM-01', escena: 'plaza', track: 1433, frame: 16002, b: [486, 276, 556, 344], t: hace(1985), status: 'confirmed', por: 'Cabo L. Mejía', geo: { lat: 14.08127, lon: -87.19351, err: 12 } },
  { id: 'A-0139', cls: 'car', conf: 0.84, fuente: 'DRN-02', escena: 'carretera', track: 371, frame: 7121, b: [1030, 427, 1075, 450], t: hace(3120), status: 'confirmed', zona: 'Z1', por: 'Sgto. R. Ávila' },
];

// Alertas que «llegan» mientras se usa el prototipo.
export const POR_LLEGAR = [
  { cls: 'person', conf: 0.67, fuente: 'CAM-01', escena: 'plaza', track: 1466, b: [490, 272, 560, 346] },
  { cls: 'car', conf: 0.88, fuente: 'DRN-02', escena: 'carretera', track: 402, b: [1028, 425, 1077, 452], zona: 'Z1' },
  { cls: 'person', conf: 0.45, fuente: 'CAM-01', escena: 'plaza', track: 1471, b: [548, 284, 582, 336] },
];

export const USUARIO = { usuario: 'operador1', nombre: 'Cabo L. Mejía', rol: 'Operador', unidad: 'Destacamento Norte', dispositivo: 'VA-7F3K' };
export const CONFIG = { clasificacion: { texto: 'USO OFICIAL', fondo: '#3A3F45', tinta: '#FFFFFF' }, bloqueoMin: 5, estacion: 'EST-01' };
