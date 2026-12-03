/* Catálogo Nacional de Amenazas y Eventos Adversos relacionados con la gestión del riesgo de desastres
   (Resolución Nro. SNGR-312-2025). Fenómeno causal > tipo de evento adverso > subtipo, con sus códigos oficiales.
   La misma lista está en el backend (Code.gs): deben coincidir. */
var EVENTOS_ADVERSOS = [
  { id: 'BI', col: '#111111', n: 'Biológico', o: 'Natural', t: [
    { id: 'EFC', n: 'Enfermedad de cultivos', c: 'Agronómico' },
    { id: 'PLG', n: 'Plaga', c: 'Agronómico' },
    { id: 'EPD', n: 'Epidemia', c: 'Epidemiológico' },
    { id: 'PDM', n: 'Pandemia', c: 'Epidemiológico' },
    { id: 'EPZ', n: 'Epizootia', c: 'Sanidad animal' },
    { id: 'ZOO', n: 'Zoonosis', c: 'Sanidad animal' }] },
  { id: 'ES', col: '#e8731c', n: 'Espacial', o: 'Natural', t: [
    { id: 'CDM', n: 'Caída de meteorito', c: 'Astronómico' },
    { id: 'TRS', n: 'Tormenta de radiación solar', c: 'Astronómico' }] },
  { id: 'GE', col: '#8c1c24', n: 'Geológico externo', o: 'Natural', t: [
    { id: 'ALU', n: 'Aluvión (Flujos)', c: 'Movimientos en masa', s: [['FLD', 'Flujo de detritos'], ['FLL', 'Flujo de lodo']] },
    { id: 'AVA', n: 'Avalancha', c: 'Movimientos en masa', s: [['AVD', 'Avalancha de detritos'], ['AVL', 'Avalancha de lodo'], ['AVN', 'Avalancha de nieve']] },
    { id: 'CAD', n: 'Caídas (Colapso)', c: 'Movimientos en masa', s: [['CRC', 'Caída de roca'], ['CSU', 'Caída de suelo (no consolidado)']] },
    { id: 'DES', n: 'Deslizamiento', c: 'Movimientos en masa', s: [['DRT', 'Deslizamiento rotacional'], ['DTR', 'Deslizamiento traslacional']] },
    { id: 'HUN', n: 'Hundimiento', c: 'Movimientos en masa', s: [['HSB', 'Hundimiento súbito'], ['SUB', 'Subsidencia']] },
    { id: 'REP', n: 'Reptación', c: 'Movimientos en masa' }] },
  { id: 'GI', col: '#c0262d', n: 'Geológico interno', o: 'Natural', t: [
    { id: 'SIS', n: 'Sismo', c: 'Sismicidad', s: [['SCT', 'Sismo cortical (falla geológica)'], ['SSB', 'Sismo de subducción (placas)'], ['SVL', 'Sismo volcánico']] },
    { id: 'ERV', n: 'Erupción volcánica', c: 'Vulcanismo', s: [['AES', 'Avalancha de escombros'], ['CCZ', 'Caída de ceniza'], ['FLV', 'Flujos de lava'], ['FPC', 'Flujos piroclásticos'], ['GVC', 'Gases volcánicos'], ['LHR', 'Lahares'], ['OPA', 'Ondas de presión atmosférica']] }] },
  { id: 'HI', col: '#2e9b47', n: 'Hidrometeorológico', o: 'Natural', t: [
    { id: 'DFH', n: 'Déficit hídrico', c: 'Hidrológico' },
    { id: 'EHD', n: 'Erosión hídrica', c: 'Hidrológico' },
    { id: 'EXH', n: 'Exceso de humedad', c: 'Hidrológico' },
    { id: 'INU', n: 'Inundación', c: 'Hidrológico', s: [['ICT', 'Inundación costera'], ['IFL', 'Inundación fluvial'], ['ILC', 'Inundación lacustre'], ['IPL', 'Inundación pluvial']] },
    { id: 'EEO', n: 'Erosión eólica', c: 'Meteorológico' },
    { id: 'GRA', n: 'Granizada', c: 'Meteorológico' },
    { id: 'HEL', n: 'Helada', c: 'Meteorológico' },
    { id: 'LLI', n: 'Lluvias intensas', c: 'Meteorológico' },
    { id: 'NEV', n: 'Nevada', c: 'Meteorológico' },
    { id: 'OCA', n: 'Ola de calor', c: 'Meteorológico' },
    { id: 'OFR', n: 'Ola de frío', c: 'Meteorológico' },
    { id: 'SEQ', n: 'Sequía', c: 'Meteorológico', s: [['SAG', 'Sequía agrícola'], ['SHD', 'Sequía hidrológica'], ['SMT', 'Sequía meteorológica'], ['SSE', 'Sequía socioeconómica']] },
    { id: 'TOR', n: 'Torbellino (Remolino de viento)', c: 'Meteorológico' },
    { id: 'TOE', n: 'Tormenta eléctrica', c: 'Meteorológico' },
    { id: 'TRM', n: 'Tromba marina', c: 'Meteorológico' },
    { id: 'VDV', n: 'Vendaval', c: 'Meteorológico' }] },
  { id: 'OC', col: '#1f6fc0', n: 'Oceanográfico', o: 'Natural', t: [
    { id: 'RES', n: 'Corrientes de resaca', c: 'Oceanográfico' },
    { id: 'ECO', n: 'Erosión costera', c: 'Oceanográfico' },
    { id: 'OLJ', n: 'Oleaje', c: 'Oceanográfico', s: [['OLE', 'Oleaje extremo'], ['OLN', 'Oleaje normal']] },
    { id: 'RDM', n: 'Remolino de mar', c: 'Oceanográfico' },
    { id: 'TSU', n: 'Tsunami', c: 'Oceanográfico', s: [['TLC', 'Tsunami local'], ['TRG', 'Tsunami regional'], ['TLJ', 'Tsunami lejano']] }] },
  { id: 'SO', col: '#8e2a8f', n: 'Social', o: 'Antrópico', t: [
    { id: 'COS', n: 'Conmoción social', c: 'Disturbios y manifestaciones' },
    { id: 'CMH', n: 'Crisis de movilidad humana', c: 'Disturbios y manifestaciones' },
    { id: 'DEM', n: 'Disturbios en eventos masivos', c: 'Disturbios y manifestaciones' }] },
  { id: 'AM', col: '#0f2350', n: 'Ambiental', o: 'Antrópico', t: [
    { id: 'CQM', n: 'Contaminación química', c: 'Contaminación', s: [['CAT', 'Contaminación atmosférica'], ['CAC', 'Contaminación de acuíferos'], ['CAG', 'Contaminación de agua'], ['CSL', 'Contaminación de suelo'], ['CMC', 'Contaminación marina y costera']] },
    { id: 'CRL', n: 'Contaminación de relaves', c: 'Contaminación' },
    { id: 'CRD', n: 'Contaminación radiactiva', c: 'Contaminación' },
    { id: 'DGA', n: 'Degradación del agua', c: 'Degradación' },
    { id: 'DGS', n: 'Degradación del suelo', c: 'Degradación' },
    { id: 'DTF', n: 'Desertificación', c: 'Degradación' },
    { id: 'SLA', n: 'Salinización del agua', c: 'Degradación' },
    { id: 'SLS', n: 'Salinización del suelo', c: 'Degradación' },
    { id: 'INE', n: 'Incendio estructural', c: 'Incendios' },
    { id: 'ITF', n: 'Incendio de interfase', c: 'Incendios' },
    { id: 'INF', n: 'Incendio forestal', c: 'Incendios' },
    { id: 'IID', n: 'Incendio industrial', c: 'Incendios' },
    { id: 'IRS', n: 'Incendios en vertederos o en rellenos sanitarios', c: 'Incendios' }] },
  { id: 'TE', col: '#d4a12a', n: 'Tecnológico', o: 'Antrópico', t: [
    { id: 'ACA', n: 'Accidente aéreo', c: 'Accidentes', s: [['AAN', 'Accidente de aeronave'], ['AEP', 'Accidente espacial']] },
    { id: 'AMA', n: 'Accidente en medios acuáticos', c: 'Accidentes' },
    { id: 'NAT', n: 'Accidente industrial (NATECH)', c: 'Accidentes' },
    { id: 'ACM', n: 'Accidente minero', c: 'Accidentes' },
    { id: 'AMT', n: 'Accidente masivo de transporte terrestre', c: 'Accidentes', s: [['AFR', 'Accidente ferroviario']] },
    { id: 'DEE', n: 'Desechos espaciales', c: 'Accidentes' },
    { id: 'ITM', n: 'Intoxicación masiva', c: 'Accidentes' },
    { id: 'ATB', n: 'Ataque biológico', c: 'Ataques NBQR' },
    { id: 'ATN', n: 'Ataque nuclear', c: 'Ataques NBQR' },
    { id: 'ATQ', n: 'Ataque químico', c: 'Ataques NBQR' },
    { id: 'ATR', n: 'Ataque radiológico', c: 'Ataques NBQR' },
    { id: 'ATC', n: 'Ataque cibernético', c: 'Ciberataque' }] },
  { id: 'FE', col: '#7f7f7f', n: 'Fallo estructural', o: 'Antrópico', t: [
    { id: 'COI', n: 'Colapso en infraestructura', c: 'Daño estructural', s: [['CES', 'Colapso en elementos estructurales'], ['CNE', 'Colapso en elementos no estructurales']] },
    { id: 'EXP', n: 'Explosión', c: 'Daño estructural', s: [['GLP', 'Explosión por GLP'], ['MTP', 'Explosión por MATPEL'], ['PTN', 'Explosión por pirotecnia'], ['ATT', 'Explosión por atentado']] },
    { id: 'FSE', n: 'Fallo generalizado de servicios esenciales', c: 'Fallo en servicios', s: [['CSA', 'Corte generalizado del servicio de agua'], ['CEE', 'Corte generalizado de energía eléctrica'], ['CGT', 'Corte generalizado de telecomunicaciones']] }] }
];
// Los más frecuentes en territorio: se eligen con un toque
var EVENTOS_FRECUENTES = ['INU', 'DES', 'ALU', 'LLI', 'OLJ', 'HUN', 'INF', 'COI'];
// Tipos que piden nivel y tendencia del agua
var EVENTOS_CON_AGUA = ['INU', 'ALU'];
var SUBTIPO_NO_DETERMINADO = 'No determinado';
// Fichas anteriores a la versión 2.5: "Movimiento en masa" no tenía tipo específico
var EVENTO_ANTERIOR = { 'Movimiento en masa': { fen: 'GE', clase: 'Movimientos en masa' } };

var Eventos = (function () {
  var porId = {}, porNombre = {};
  EVENTOS_ADVERSOS.forEach(function (f) {
    f.t.forEach(function (t) { var x = { id: t.id, n: t.n, clase: t.c, sub: t.s || [], fen: f }; porId[t.id] = x; porNombre[t.n] = x; });
  });
  function quitarTildes(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  return {
    porId: function (id) { return porId[id] || null; },
    porNombre: function (n) { return porNombre[n] || null; },
    // Busca por nombre, código, subtipo, clase o fenómeno, sin importar tildes ni mayúsculas
    buscar: function (q) {
      q = quitarTildes(q).trim(); if (q.length < 2) return [];
      return Object.keys(porId).map(function (k) { return porId[k]; }).filter(function (t) {
        return [t.id, t.n, t.clase, t.fen.n].concat(t.sub.map(function (s) { return s[1]; })).some(function (x) { return quitarTildes(x).indexOf(q) >= 0; });
      });
    },
    // Nombre para mostrar: "INU Inundación · IPL Inundación pluvial"
    etiqueta: function (tipo, subtipo) {
      var t = porNombre[tipo];
      if (!t) return tipo || '';
      var s = t.sub.filter(function (x) { return x[1] === subtipo; })[0];
      return t.id + ' ' + t.n + (s ? ' · ' + s[0] + ' ' + s[1] : (subtipo === SUBTIPO_NO_DETERMINADO ? ' · subtipo no determinado' : ''));
    },
    conAgua: function (tipo) { var t = porNombre[tipo]; return !!t && EVENTOS_CON_AGUA.indexOf(t.id) >= 0; },
    fenomenoDe: function (tipo) { var t = porNombre[tipo]; if (t) return t.fen.n; var a = EVENTO_ANTERIOR[tipo]; return a ? EVENTOS_ADVERSOS.filter(function (f) { return f.id === a.fen; })[0].n : ''; }
  };
})();
