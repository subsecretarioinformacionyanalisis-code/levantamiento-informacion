/**
 * APP DE LEVANTAMIENTO DE INFORMACIÓN EN TERRITORIO, SNGR
 * Backend en Google Apps Script para la app de campo (PWA) y el visor.
 *
 * Instalación:
 *   1. Pegar este archivo en un proyecto de Apps Script.
 *   2. Ejecutar instalar() una vez y aceptar los permisos.
 *   3. Implementar > Nueva implementación > Aplicación web,
 *      ejecutar como "Yo", acceso "Cualquier usuario".
 *   4. Copiar la URL /exec en la configuración de la app de campo.
 */

// ------------------------------------------------------------------
// CONFIGURACIÓN FIJA
// ------------------------------------------------------------------
// Vacío: el script usa la hoja de cálculo a la que está vinculado (Extensiones > Apps Script).
// Solo se llena si el script es independiente de la hoja.
var SPREADSHEET_ID = '';
var TZ = 'America/Guayaquil';
var VERSION_BACKEND = '2.6.0';

// ------------------------------------------------------------------
// ESQUEMA DE HOJAS (fuente única de encabezados)
// ------------------------------------------------------------------
var CIFRAS = [
  'Familias Afectadas', 'Personas Afectadas Directamente',
  'Familias Damnificadas', 'Personas Damnificadas',
  'Personas Evacuadas', 'Personas Albergadas', 'Personas en Familias Acogientes',
  'Personas Heridas', 'Personas Fallecidas', 'Personas Desaparecidas',
  'Viviendas Afectadas', 'Viviendas Inhabitables',
  'Edificaciones Públicas Afectadas', 'Muelles y Embarcaderos Afectados',
  'Cultivos Afectados (ha)', 'Ganado Afectado', 'Aves de Corral Afectadas',
  'Comercios Afectados', 'Servicios Turísticos Afectados', 'Embarcaciones de Pesca Afectadas'
];

// Cifras de afectación: si una versión anterior de la app las envía y bajan, se exige justificación.
// Desde la versión 2.1 la ficha no pide cifras: solo si hay personas y viviendas afectadas.
var CIFRAS_AFECTACION = [
  'Familias Afectadas', 'Personas Afectadas Directamente',
  'Familias Damnificadas', 'Personas Damnificadas',
  'Viviendas Afectadas', 'Viviendas Inhabitables'
];

var CAMPOS_LISTA = [
  'Origen', 'Nivel del Agua', 'Tendencia del Agua', 'Estado del Evento',
  'Agua Potable', 'Alcantarillado o Pozos Sépticos', 'Energía Eléctrica', 'Telefonía e Internet',
  'Vía de Acceso', 'Funcionamiento Edificaciones Públicas', 'Funcionamiento Muelles',
  'Solicitud de Cierre', 'Justificación de Baja', 'Hay Personas Afectadas', 'Hay Viviendas Afectadas',
  'Hay Infraestructura Esencial Afectada', 'Hora Aproximada', 'Posible Incremento'
];

// Textos libres de la ficha
var CAMPOS_TEXTO_FICHA = ['Descripción', 'Descripción de la Afectación', 'Otra Infraestructura Afectada',
  'Fecha Ocurrencia', 'Causa', 'Evento Desencadenante', 'Conclusiones', 'Recomendaciones'];
// Caracterización técnica de la amenaza: variables propias de cada tipo de evento, guardadas como JSON en una sola columna
var CAMPOS_JSON = ['Caracterización Técnica'];

var CAMPOS_MULTI = ['Grupos Prioritarios', 'Necesidades Inmediatas', 'Infraestructura Esencial Afectada', 'Recomendación Inmediata'];

var ESQUEMA = {
  'Eventos': [
    'ID Evento', 'Fecha Registro', 'Técnico Registro', 'Cantón', 'Parroquia', 'Sector',
    'Latitud', 'Longitud', 'Precisión (m)', 'Método Ubicación',
    'Estado Vigente', 'Última Visita', 'Fecha Última Observación',
    'Posible Duplicado', 'Candidatos Duplicado', 'Fusionado En', 'Evento Vinculado',
    'Estado Cierre', 'Motivo Cierre', 'Motivo Rechazo Cierre', 'Fecha Cierre',
    'Provincia', 'Código Parroquia', 'Tipo de Evento',
    'Fenómeno Causal', 'ID Tipo', 'Subtipo', 'ID Subtipo'
  ],
  'Visitas': [
    'ID Visita', 'ID Evento', 'ID Evento Original', 'Tipo', 'Corrige Visita',
    'Fecha Observación', 'Fecha Recepción', 'Técnico',
    'Cantón', 'Parroquia', 'Sector', 'Latitud', 'Longitud', 'Precisión (m)', 'Método Ubicación',
    'Origen', 'Nivel del Agua', 'Tendencia del Agua', 'Estado del Evento', 'Solicitud de Cierre',
    'Descripción'
  ].concat(CIFRAS.slice(0, 10)).concat(['Grupos Prioritarios'])
   .concat(CIFRAS.slice(10, 12))
   .concat(['Agua Potable', 'Alcantarillado o Pozos Sépticos', 'Energía Eléctrica', 'Telefonía e Internet', 'Vía de Acceso'])
   .concat(['Edificaciones Públicas Afectadas', 'Funcionamiento Edificaciones Públicas',
            'Muelles y Embarcaderos Afectados', 'Funcionamiento Muelles'])
   .concat(CIFRAS.slice(14))
   .concat(['Necesidades Inmediatas', 'Justificación de Baja', 'Fotos Declaradas',
            'Corregida', 'Corregida Por', 'Fecha Corrección', 'Valores Originales', 'Cambios',
            'Versión App', 'Provincia', 'Código Parroquia', 'Tipo de Evento',
            'Hay Personas Afectadas', 'Hay Viviendas Afectadas', 'Descripción de la Afectación',
            'Hay Infraestructura Esencial Afectada', 'Infraestructura Esencial Afectada', 'Otra Infraestructura Afectada',
            'Fenómeno Causal', 'ID Tipo', 'Subtipo', 'ID Subtipo',
            'Fecha Ocurrencia', 'Hora Aproximada', 'Causa', 'Evento Desencadenante', 'Posible Incremento', 'Caracterización Técnica',
            'Conclusiones', 'Recomendación Inmediata', 'Recomendaciones', 'Código Reporte', 'Especialista']),
  'Geometrías': [
    'ID Geometría', 'ID Visita', 'ID Evento', 'Tipo', 'GeoJSON', 'Longitud (m)', 'Área (m2)',
    'Fecha Observación', 'Vigente', 'Detalle', 'Nota'
  ],
  'Fotos': [
    'ID Foto', 'ID Visita', 'ID Evento', 'Etiqueta', 'Fecha', 'Latitud', 'Longitud',
    'ID Archivo', 'Enlace', 'Fecha Recepción'
  ],
  'Bitácora': ['Fecha', 'Acción', 'Eventos', 'Detalle', 'Datos para Deshacer', 'Deshecha'],
  'Configuración': ['Clave', 'Valor', 'Descripción'],
  'Errores': ['Fecha', 'Origen', 'Tipo', 'Acción', 'Usuario', 'Mensaje', 'Versión'],
  // Claves y sesiones: solo las maneja el sistema, en este libro
  'Credenciales': ['Correo', 'Hash Clave', 'Sal', 'Código Verificación', 'Código Expira', 'Intentos', 'Bloqueado Hasta', 'Tokens'],
  // Matriz de usuarios y cargos directivos: en un libro aparte que administra el administrador de usuarios
  'Matriz Usuarios': ['Correo', 'Nombres', 'Apellidos', 'Título Profesional', 'Abreviatura', 'Cargo', 'Subsecretaría', 'Dirección', 'Estado',
                      'Administra Usuarios', 'Observaciones', 'Fecha Registro', 'Fecha Verificación', 'Aprobado Por', 'Fecha Aprobación', 'Último Acceso'],
  'Cargos Directivos': ['Cargo', 'Subsecretaría', 'Dirección', 'Correo']
};

// Hojas que viven en el libro de usuarios (nombre en el esquema: nombre de la hoja)
var HOJA_USUARIOS = { 'Matriz Usuarios': 'Usuarios', 'Cargos Directivos': 'Cargos directivos' };
// Vista unida de un usuario: matriz más credenciales (no es una hoja)
var COLUMNAS_USUARIO = ['Nombre'].concat(['Matriz Usuarios', 'Credenciales'].reduce(function (a, n) { return a.concat(ESQUEMA[n]); }, []))
  .filter(function (c, i, a) { return a.indexOf(c) === i; });
var SUBSECRETARIA = 'Subsecretaría de Gestión de la Información y Análisis de Riesgos';
var DIRECCIONES = ['Dirección de Análisis de Riesgos', 'Dirección de Gestión de la Información de Riesgos'];
var CARGOS_DIRECTIVOS = ['Subsecretario/a', 'Director/a'];
var ESTADO_TXT = { PENDIENTE_VERIFICACION: 'Pendiente de verificación', PENDIENTE_APROBACION: 'Pendiente de aprobación', HABILITADO: 'Habilitado', DESHABILITADO: 'Deshabilitado' };

var COLUMNAS_TEXTO = {
  'Eventos': ['ID Evento', 'Fecha Registro', 'Técnico Registro', 'Fecha Última Observación', 'Fecha Cierre', 'Sector'],
  'Visitas': ['ID Visita', 'ID Evento', 'ID Evento Original', 'Corrige Visita', 'Fecha Observación',
              'Fecha Recepción', 'Técnico', 'Fecha Corrección', 'Sector', 'Descripción', 'Descripción de la Afectación', 'Otra Infraestructura Afectada'],
  'Geometrías': ['ID Geometría', 'ID Visita', 'ID Evento', 'Fecha Observación'],
  'Fotos': ['ID Foto', 'ID Visita', 'ID Evento', 'Fecha', 'Fecha Recepción'],
  'Bitácora': ['Fecha'],
  'Configuración': ['Valor'],
  'Errores': ['Fecha', 'Versión'],
  'Credenciales': ['Correo', 'Hash Clave', 'Sal', 'Código Verificación', 'Código Expira', 'Bloqueado Hasta', 'Tokens'],
  'Matriz Usuarios': ['Correo', 'Fecha Registro', 'Fecha Verificación', 'Fecha Aprobación', 'Último Acceso'],
  'Cargos Directivos': ['Correo']
};

// ------------------------------------------------------------------
// CATÁLOGOS (listas cerradas). La app usa la misma copia.
// ------------------------------------------------------------------
// ------------------------------------------------------------------
// CATÁLOGO NACIONAL DE AMENAZAS Y EVENTOS ADVERSOS (Resolución Nro. SNGR-312-2025)
// Fenómeno causal > tipo de evento adverso > subtipo. La app usa la misma copia (eventos.js).
// ------------------------------------------------------------------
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

var TIPO_EVENTO_ = {};
EVENTOS_ADVERSOS.forEach(function (f) { f.t.forEach(function (t) { TIPO_EVENTO_[t.n] = { id: t.id, n: t.n, fen: f.n, sub: t.s || [] }; }); });
var CAMPOS_EVENTO_ADVERSO = ['Fenómeno Causal', 'ID Tipo', 'Subtipo', 'ID Subtipo'];

// Completa fenómeno causal y códigos desde el nombre del tipo y valida el subtipo
function derivarEvento_(v) {
  var t = TIPO_EVENTO_[v['Tipo de Evento']];
  var sub = String(v['Subtipo'] || '').trim();
  if (!t) {
    var a = EVENTO_ANTERIOR[v['Tipo de Evento']];
    if (!a) throw new Error('Tipo de evento no válido: ' + v['Tipo de Evento']);
    v['Fenómeno Causal'] = EVENTOS_ADVERSOS.filter(function (f) { return f.id === a.fen; })[0].n;
    v['ID Tipo'] = ''; v['Subtipo'] = ''; v['ID Subtipo'] = '';
    return;
  }
  v['Fenómeno Causal'] = t.fen; v['ID Tipo'] = t.id;
  if (!sub) { v['Subtipo'] = ''; v['ID Subtipo'] = ''; return; }
  if (sub === SUBTIPO_NO_DETERMINADO && t.sub.length) { v['Subtipo'] = sub; v['ID Subtipo'] = ''; return; }
  var s = t.sub.filter(function (x) { return x[1] === sub; })[0];
  if (!s) throw new Error('Subtipo no válido para ' + t.n + ': ' + sub);
  v['Subtipo'] = s[1]; v['ID Subtipo'] = s[0];
}

var CATALOGOS = {
  'Tipo de Evento': Object.keys(TIPO_EVENTO_),
  'Origen': ['Lluvia intensa', 'Oleaje o aguaje', 'Lluvia y oleaje combinados', 'No determinado'],
  'Nivel del Agua': ['Sin agua', 'Hasta el tobillo (menos de 0,30 m)', 'Hasta la rodilla (0,30 a 0,50 m)',
                     'Hasta la cintura (0,50 a 1 m)', 'Sobre la cintura (más de 1 m)'],
  'Tendencia del Agua': ['Subiendo', 'Estable', 'Bajando', 'Sin agua'],
  'Estado del Evento': ['Activo', 'Sin evolución'],
  'Afectación': ['Sí', 'No', 'No se pudo verificar'],
  'Infraestructura Esencial Afectada': ['Institución educativa', 'Centro de salud', 'Otros'],
  'Solicitud de Cierre': ['Familias retornaron y servicios restablecidos', 'Afectación atendida',
                          'Sin afectación verificada'],
  'Servicio': ['Sin afectación', 'Afectación parcial', 'Sin servicio', 'Sin dato'],
  'Vía de Acceso': ['Habilitada', 'Paso restringido', 'Cerrada', 'Sin dato'],
  'Funcionamiento': ['Funciona', 'Funciona parcialmente', 'No funciona'],
  'Justificación de Baja': ['Conteo depurado', 'Error de registro anterior', 'Reubicación'],
  'Grupos Prioritarios': ['Adultos mayores', 'Niñas y niños', 'Personas con discapacidad', 'Mujeres embarazadas'],
  'Recomendación Inmediata': ['Evacuación', 'Restricción de paso o de uso', 'Monitoreo', 'Obras de emergencia', 'Sin acción inmediata'],
  'Posible Incremento': ['Sí', 'No', 'No se puede determinar'],
  'Sí o No': ['Sí', 'No'],
  'Cargo': ['Subsecretario/a', 'Director/a', 'Analista'],
  'Subsecretaría': ['Subsecretaría de Gestión de la Información y Análisis de Riesgos'],
  'Dirección': ['Dirección de Análisis de Riesgos', 'Dirección de Gestión de la Información de Riesgos'],
  'Abreviatura': ['Ing.', 'Arq.', 'Mgs.', 'Dr.', 'Dra.', 'Lcdo.', 'Lcda.', 'Tlgo.', 'Tlga.'],
  'Necesidades Inmediatas': ['Agua para consumo', 'Alimentos', 'Kits de higiene', 'Kits de limpieza',
                             'Alojamiento temporal', 'Colchones y cobijas', 'Bombas de achique',
                             'Maquinaria', 'Atención de salud', 'Ninguna'],
  'Etiqueta Foto': ['Vista general', 'Viviendas', 'Vía', 'Servicios', 'Albergue'],
  'Rechazo de Cierre': ['Persisten familias albergadas', 'Persisten servicios sin restablecer',
                        'Requiere nueva verificación'],
  'Método Ubicación': ['GPS', 'Manual'],
  'Tipo Geometría': ['Zona afectada', 'Tramo de vía', 'Cauce desbordado', 'Otra línea', 'Punto crítico', 'Área inundada'],
  'Detalle Punto Crítico': ['Vivienda afectada', 'Alcantarilla o sumidero obstruido', 'Deslizamiento', 'Hundimiento o socavón', 'Infraestructura pública afectada', 'Otro']
};

// Organización territorial del Estado, nivel parroquial (CONALI 2026): provincia > cantón > parroquia con sus códigos DPA.
// Se genera desde la capa ORGANIZACION_TERRITORIAL_PARROQUIAL; la app usa la misma copia (datos/dpa.js).
var DPA = {"01":{"n":"AZUAY","c":{"0101":{"n":"CUENCA","p":{"010150":"CUENCA","010151":"BAÑOS","010152":"CUMBE","010153":"CHAUCHA","010154":"CHECA","010155":"CHIQUINTAD","010156":"LLACAO","010157":"MOLLETURO","010158":"NULTI","010159":"OCTAVIO CORDERO PALACIOS","010160":"PACCHA","010161":"QUINGEO","010162":"RICAURTE","010163":"SAN JOAQUÍN","010164":"SANTA ANA","010165":"SAYAUSÍ","010166":"SIDCAY","010167":"SININCAY","010168":"TARQUI","010169":"TURI","010170":"VALLE","010171":"VICTORIA DEL PORTETE"}},"0102":{"n":"GIRÓN","p":{"010250":"GIRÓN","010251":"LA ASUNCIÓN","010252":"SAN GERARDO"}},"0103":{"n":"GUALACEO","p":{"010350":"GUALACEO","010352":"DANIEL CÓRDOVA TORAL","010353":"JADÁN","010354":"MARIANO MORENO","010356":"REMIGIO CRESPO TORAL","010357":"SAN JUAN","010358":"ZHIDMAD","010359":"LUIS CORDERO VEGA","010360":"SIMÓN BOLÍVAR"}},"0104":{"n":"NABÓN","p":{"010450":"NABÓN","010451":"COCHAPATA","010452":"EL PROGRESO","010453":"LAS NIEVES"}},"0105":{"n":"PAUTE","p":{"010550":"PAUTE","010552":"BULÁN","010553":"CHICÁN","010554":"EL CABO","010556":"GUARAINAG","010559":"SAN CRISTÓBAL","010561":"TOMEBAMBA","010562":"DUG DUG"}},"0106":{"n":"PUCARÁ","p":{"010650":"PUCARÁ","010652":"SAN RAFAEL DE SHARUG"}},"0107":{"n":"SAN FERNANDO","p":{"010750":"SAN FERNANDO","010751":"CHUMBLÍN"}},"0108":{"n":"SANTA ISABEL","p":{"010850":"SANTA ISABEL","010851":"ABDÓN CALDERÓN","010852":"EL CARMEN DE PIJILÍ","010853":"SHAGLLI","010854":"SAN SALVADOR DE CAÑARIBAMBA"}},"0109":{"n":"SÍGSIG","p":{"010950":"SÍGSIG","010951":"CUCHIL","010952":"JIMA","010953":"GÜEL","010954":"LUDO","010955":"SAN BARTOLOMÉ","010956":"SAN JOSÉ DE RARANGA"}},"0110":{"n":"OÑA","p":{"011050":"SAN FELIPE DE OÑA","011051":"SUSUDEL"}},"0111":{"n":"CHORDELEG","p":{"011150":"CHORDELEG","011151":"PRINCIPAL","011152":"LA UNIÓN","011153":"LUIS GALARZA ORELLANA","011154":"SAN MARTÍN DE PUZHIO"}},"0112":{"n":"EL PAN","p":{"011250":"EL PAN","011253":"SAN VICENTE"}},"0113":{"n":"SEVILLA DE ORO","p":{"011350":"SEVILLA DE ORO","011351":"AMALUZA","011352":"PALMAS"}},"0114":{"n":"GUACHAPALA","p":{"011450":"GUACHAPALA"}},"0115":{"n":"CAMILO PONCE ENRÍQUEZ","p":{"011550":"CAMILO PONCE ENRÍQUEZ"}}}},"02":{"n":"BOLÍVAR","c":{"0201":{"n":"GUARANDA","p":{"020150":"GUARANDA","020151":"FACUNDO VELA","020153":"JULIO E. MORENO","020155":"SALINAS","020156":"SAN LORENZO","020157":"SAN SIMÓN","020158":"SANTA FE","020159":"SIMIÁTUG","020160":"SAN LUIS DE PAMBIL"}},"0202":{"n":"CHILLANES","p":{"020250":"CHILLANES","020251":"SAN JOSÉ DEL TAMBO"}},"0203":{"n":"CHIMBO","p":{"020350":"SAN JOSÉ DE CHIMBO","020351":"ASUNCIÓN","020353":"LA MAGDALENA","020354":"SAN SEBASTIÁN","020355":"TELIMBELA"}},"0204":{"n":"ECHEANDÍA","p":{"020450":"ECHEANDÍA"}},"0205":{"n":"SAN MIGUEL","p":{"020550":"SAN MIGUEL","020551":"BALSAPAMBA","020552":"BILOVÁN","020553":"RÉGULO DE MORA","020554":"SAN PABLO","020555":"SANTIAGO","020556":"SAN VICENTE"}},"0206":{"n":"CALUMA","p":{"020650":"CALUMA"}},"0207":{"n":"LAS NAVES","p":{"020750":"LAS NAVES"}}}},"03":{"n":"CAÑAR","c":{"0301":{"n":"AZOGUES","p":{"030150":"AZOGUES","030151":"COJITAMBO","030153":"GUAPÁN","030154":"JAVIER LOYOLA","030155":"LUIS CORDERO","030156":"PINDILIG","030157":"RIVERA","030158":"SAN MIGUEL","030160":"TADAY"}},"0302":{"n":"BIBLIÁN","p":{"030250":"BIBLIÁN","030251":"NAZÓN","030252":"SAN FRANCISCO DE SAGEO","030253":"TURUPAMBA","030254":"JERUSALÉN"}},"0303":{"n":"CAÑAR","p":{"030350":"CAÑAR","030351":"CHONTAMARCA","030352":"CHOROCOPTE","030353":"GENERAL MORALES","030354":"GUALLETURO","030355":"HONORATO VÁSQUEZ","030356":"INGAPIRCA","030357":"JUNCAL","030358":"SAN ANTONIO","030361":"ZHUD","030362":"VENTURA","030363":"DUCUR"}},"0304":{"n":"LA TRONCAL","p":{"030450":"LA TRONCAL","030451":"MANUEL J. CALLE","030452":"PANCHO NEGRO"}},"0305":{"n":"EL TAMBO","p":{"030550":"EL TAMBO"}},"0306":{"n":"DÉLEG","p":{"030650":"DÉLEG","030651":"SOLANO"}},"0307":{"n":"SUSCAL","p":{"030750":"SUSCAL"}}}},"04":{"n":"CARCHI","c":{"0401":{"n":"TULCÁN","p":{"040150":"TULCÁN","040151":"EL CARMELO","040153":"JULIO ANDRADE","040154":"MALDONADO","040155":"PIOTER","040156":"TOBAR DONOSO","040157":"TUFIÑO","040158":"URBINA","040159":"EL CHICAL","040161":"SANTA MARTHA DE CUBA"}},"0402":{"n":"BOLÍVAR","p":{"040250":"BOLÍVAR","040251":"GARCÍA MORENO","040252":"LOS ANDES","040253":"MONTE OLIVO","040254":"SAN VICENTE DE PUSIR","040255":"SAN RAFAEL"}},"0403":{"n":"ESPEJO","p":{"040350":"EL ÁNGEL","040351":"EL GOALTAL","040352":"LA LIBERTAD","040353":"SAN ISIDRO"}},"0404":{"n":"MIRA","p":{"040450":"MIRA","040451":"CONCEPCIÓN","040452":"JIJÓN Y CAAMAÑO","040453":"JUAN MONTALVO"}},"0405":{"n":"MONTÚFAR","p":{"040550":"SAN GABRIEL","040551":"CRISTÓBAL COLÓN","040552":"CHITÁN DE NAVARRETE","040553":"FERNÁNDEZ SALVADOR","040554":"LA PAZ","040555":"PIARTAL"}},"0406":{"n":"SAN PEDRO DE HUACA","p":{"040650":"HUACA","040651":"MARISCAL SUCRE"}}}},"05":{"n":"COTOPAXI","c":{"0501":{"n":"LATACUNGA","p":{"050150":"LATACUNGA","050151":"ALÁQUEZ","050152":"BELISARIO QUEVEDO","050153":"GUAYTACAMA","050154":"JOSEGUANGO BAJO","050156":"MULALÓ","050157":"ONCE DE NOVIEMBRE","050158":"POALÓ","050159":"SAN JUAN DE PASTOCALLE","050161":"TANICUCHI","050162":"TOACASO"}},"0502":{"n":"LA MANÁ","p":{"050250":"LA MANÁ","050251":"GUASAGANDA","050252":"PUCAYACU"}},"0503":{"n":"PANGUA","p":{"050350":"EL CORAZÓN","050351":"MORASPUNGO","050352":"PINLLOPATA","050353":"RAMÓN CAMPAÑA"}},"0504":{"n":"PUJILÍ","p":{"050450":"PUJILÍ","050451":"ANGAMARCA","050453":"GUANGAJE","050455":"LA VICTORIA","050456":"PILALÓ","050457":"TINGO","050458":"ZUMBAHUA"}},"0505":{"n":"SALCEDO","p":{"050550":"SAN MIGUEL","050551":"ANTONIO JOSÉ HOLGUÍN","050552":"CUSUBAMBA","050553":"MULALILLO","050554":"MULLIQUINDIL","050555":"PANSALEO"}},"0506":{"n":"SAQUISILÍ","p":{"050650":"SAQUISILÍ","050651":"CANCHAGUA","050652":"CHANTILÍN","050653":"COCHAPAMBA"}},"0507":{"n":"SIGCHOS","p":{"050750":"SIGCHOS","050751":"CHUGCHILLÁN","050752":"ISINLIVI","050753":"LAS PAMPAS","050754":"PALO QUEMADO"}}}},"06":{"n":"CHIMBORAZO","c":{"0601":{"n":"RIOBAMBA","p":{"060150":"RIOBAMBA","060151":"CACHA","060152":"CALPI","060153":"CUBIJÍES","060154":"FLORES","060155":"LICÁN","060156":"LICTO","060157":"PUNGALÁ","060158":"PUNÍN","060159":"QUIMIAG","060160":"SAN JUAN","060161":"SAN LUIS"}},"0602":{"n":"ALAUSÍ","p":{"060250":"ALAUSÍ","060251":"ACHUPALLAS","060253":"GUASUNTOS","060254":"HUIGRA","060255":"MULTITUD","060256":"PISTISHI","060257":"PUMALLACTA","060258":"SEVILLA","060259":"SIBAMBE","060260":"TIXÁN"}},"0603":{"n":"COLTA","p":{"060350":"VILLA LA UNIÓN","060351":"CAÑI","060352":"COLUMBE","060353":"JUAN DE VELASCO","060354":"SANTIAGO DE QUITO"}},"0604":{"n":"CHAMBO","p":{"060450":"CHAMBO"}},"0605":{"n":"CHUNCHI","p":{"060550":"CHUNCHI","060551":"CAPZOL","060552":"COMPUD","060553":"GONZOL","060554":"LLAGOS"}},"0606":{"n":"GUAMOTE","p":{"060650":"GUAMOTE","060651":"CEBADAS","060652":"PALMIRA"}},"0607":{"n":"GUANO","p":{"060750":"GUANO","060751":"GUANANDO","060752":"ILAPO","060753":"LA PROVIDENCIA","060754":"SAN ANDRÉS","060755":"SAN GERARDO","060756":"SAN ISIDRO DE PATULÚ","060757":"SAN JOSÉ DEL CHAZO","060758":"SANTA FÉ DE GALÁN","060759":"VALPARAISO"}},"0608":{"n":"PALLATANGA","p":{"060850":"PALLATANGA"}},"0609":{"n":"PENIPE","p":{"060950":"PENIPE","060951":"EL ALTAR","060952":"MATUS","060953":"PUELA","060954":"SAN ANTONIO DE BAYUSHIG","060955":"LA CANDELARIA","060956":"BILBAO"}},"0610":{"n":"CUMANDÁ","p":{"061050":"CUMANDÁ"}}}},"07":{"n":"EL ORO","c":{"0701":{"n":"MACHALA","p":{"070150":"MACHALA","070152":"EL RETIRO"}},"0702":{"n":"ARENILLAS","p":{"070250":"ARENILLAS","070251":"CHACRAS","070254":"PALMALES","070255":"CARCABÓN","070256":"LA CUCA"}},"0703":{"n":"ATAHUALPA","p":{"070350":"PACCHA","070351":"AYAPAMBA","070352":"CORDONCILLO","070353":"MILAGRO","070354":"SAN JOSÉ","070355":"SAN JUAN DE CERRO AZUL"}},"0704":{"n":"BALSAS","p":{"070450":"BALSAS","070451":"BELLAMARÍA"}},"0705":{"n":"CHILLA","p":{"070550":"CHILLA"}},"0706":{"n":"EL GUABO","p":{"070650":"EL GUABO","070651":"BARBONES","070652":"LA IBERIA","070653":"TENDALES","070654":"RÍO BONITO"}},"0707":{"n":"HUAQUILLAS","p":{"070750":"HUAQUILLAS"}},"0708":{"n":"MARCABELÍ","p":{"070850":"MARCABELÍ","070851":"EL INGENIO"}},"0709":{"n":"PASAJE","p":{"070950":"PASAJE","070951":"BUENAVISTA","070952":"CASACAY","070953":"LA PEAÑA","070954":"PROGRESO","070955":"UZHCURRUMI","070956":"CAÑAQUEMADA"}},"0710":{"n":"PIÑAS","p":{"071050":"PIÑAS","071051":"CAPIRO","071052":"LA BOCANA","071053":"MOROMORO","071054":"PIEDRAS","071055":"SAN ROQUE","071056":"SARACAY"}},"0711":{"n":"PORTOVELO","p":{"071150":"PORTOVELO","071151":"CURTINCAPA","071152":"MORALES","071153":"SALATÍ"}},"0712":{"n":"SANTA ROSA","p":{"071250":"SANTA ROSA","071251":"BELLAVISTA","071252":"JAMBELÍ","071253":"LA AVANZADA","071254":"SAN ANTONIO","071255":"TORATA","071256":"VICTORIA","071257":"BELLAMARÍA"}},"0713":{"n":"ZARUMA","p":{"071350":"ZARUMA","071351":"ABAÑÍN","071352":"ARCAPAMBA","071353":"GUANAZÁN","071354":"GUIZHAGUIÑA","071355":"HUERTAS","071356":"MALVAS","071357":"MULUNCAY GRANDE","071358":"SINSAO","071359":"SALVIAS"}},"0714":{"n":"LAS LAJAS","p":{"071450":"LA VICTORIA","071451":"LA LIBERTAD","071452":"EL PARAÍSO","071453":"SAN ISIDRO"}}}},"08":{"n":"ESMERALDAS","c":{"0801":{"n":"ESMERALDAS","p":{"080150":"ESMERALDAS","080152":"CAMARONES","080153":"CORONEL CARLOS CONCHA TORRES","080154":"CHINCA","080159":"MAJUA","080163":"SAN MATEO","080165":"TABIAZO","080166":"TACHINA","080168":"VUELTA LARGA"}},"0802":{"n":"ELOY ALFARO","p":{"080250":"VALDEZ","080254":"LA TOLA","080257":"PAMPANAL DE BOLÍVAR","080265":"SANTA LUCÍA DE LAS PEÑAS"}},"0803":{"n":"MUISNE","p":{"080350":"MUISNE","080351":"BOLÍVAR","080352":"DAULE","080353":"GALERA","080354":"QUINGUE","080355":"SÁLIMA","080356":"SAN FRANCISCO","080357":"SAN GREGORIO","080358":"SAN JOSÉ DE CHAMANGA"}},"0804":{"n":"QUININDÉ","p":{"080450":"ROSA ZÁRATE","080451":"CUBE","080452":"CHURA","080453":"MALIMPIA","080454":"VICHE","080455":"LA UNIÓN"}},"0805":{"n":"SAN LORENZO","p":{"080550":"SAN LORENZO","080551":"ALTO TAMBO","080552":"ANCÓN","080553":"CALDERÓN","080554":"CARONDELET","080555":"5 DE JUNIO","080556":"CONCEPCIÓN","080557":"MATAJE","080558":"SAN JAVIER DE CACHAVÍ","080559":"SANTA RITA","080560":"TAMBILLO","080561":"TULULBÍ","080562":"URBINA"}},"0806":{"n":"ATACAMES","p":{"080650":"ATACAMES","080651":"LA UNIÓN","080652":"SÚA","080653":"TONCHIGÜE","080654":"TONSUPA"}},"0807":{"n":"RIOVERDE","p":{"080750":"RIOVERDE","080751":"CHONTADURO","080752":"CHUMUNDÉ","080753":"LAGARTO","080754":"MONTALVO","080755":"ROCAFUERTE"}},"0809":{"n":"BORBÓN","p":{"080950":"BORBÓN","080951":"ANCHAYACU","080952":"ATAHUALPA","080953":"LUIS VARGAS TORRES","080954":"MALDONADO","080955":"SAN FRANCISCO DE ONZOLE","080956":"SANTO DOMINGO DE ONZOLE","080957":"SELVA ALEGRE","080958":"TELEMBÍ","080959":"COLÓN ELOY DEL MARÍA","080960":"SAN JOSÉ DE CAYAPAS","080961":"TIMBIRÉ"}}}},"09":{"n":"GUAYAS","c":{"0901":{"n":"GUAYAQUIL","p":{"090150":"GUAYAQUIL","090152":"JUAN GÓMEZ RENDÓN","090153":"MORRO","090156":"POSORJA","090157":"PUNÁ","090158":"TENGUEL"}},"0902":{"n":"ALFREDO BAQUERIZO MORENO (JUJÁN)","p":{"090250":"ALFREDO BAQUERIZO MORENO (JUJÁN)"}},"0903":{"n":"BALAO","p":{"090350":"BALAO"}},"0904":{"n":"BALZAR","p":{"090450":"BALZAR"}},"0905":{"n":"COLIMES","p":{"090550":"COLIMES","090551":"SAN JACINTO"}},"0906":{"n":"DAULE","p":{"090650":"DAULE","090652":"JUAN BAUTISTA AGUIRRE","090653":"LAUREL","090654":"LIMONAL","090656":"LOS LOJAS"}},"0907":{"n":"DURÁN","p":{"090750":"ELOY ALFARO"}},"0908":{"n":"EL EMPALME","p":{"090850":"VELASCO IBARRA","090851":"GUAYAS","090852":"EL ROSARIO"}},"0909":{"n":"EL TRIUNFO","p":{"090950":"EL TRIUNFO"}},"0910":{"n":"MILAGRO","p":{"091050":"MILAGRO","091051":"CHOBO","091053":"MARISCAL SUCRE","091054":"ROBERTO ASTUDILLO"}},"0911":{"n":"NARANJAL","p":{"091150":"NARANJAL","091151":"JESÚS MARÍA","091152":"SAN CARLOS","091153":"SANTA ROSA DE FLANDES","091154":"TAURA"}},"0912":{"n":"NARANJITO","p":{"091250":"NARANJITO"}},"0913":{"n":"PALESTINA","p":{"091350":"PALESTINA"}},"0914":{"n":"PEDRO CARBO","p":{"091450":"PEDRO CARBO","091451":"VALLE DE LA VIRGEN","091452":"SABANILLA"}},"0916":{"n":"SAMBORONDÓN","p":{"091650":"SAMBORONDÓN","091651":"TARIFA"}},"0918":{"n":"SANTA LUCÍA","p":{"091850":"SANTA LUCÍA"}},"0919":{"n":"SALITRE","p":{"091950":"EL SALITRE","091951":"GENERAL VERNAZA","091952":"LA VICTORIA","091953":"JUNQUILLAL"}},"0920":{"n":"SAN JACINTO DE YAGUACHI","p":{"092050":"SAN JACINTO DE YAGUACHI","092053":"GENERAL PEDRO J. MONTERO","092055":"YAGUACHI VIEJO","092056":"VIRGEN DE FÁTIMA"}},"0921":{"n":"PLAYAS","p":{"092150":"GENERAL VILLAMIL"}},"0922":{"n":"SIMÓN BOLÍVAR","p":{"092250":"SIMÓN BOLÍVAR","092251":"CORONEL LORENZO DE GARAYCOA"}},"0923":{"n":"CORONEL MARCELINO MARIDUEÑA","p":{"092350":"CORONEL MARCELINO MARIDUEÑA"}},"0924":{"n":"LOMAS DE SARGENTILLO","p":{"092450":"LOMAS DE SARGENTILLO"}},"0925":{"n":"NOBOL","p":{"092550":"NARCISA DE JESÚS"}},"0927":{"n":"GENERAL  ANTONIO ELIZALDE","p":{"092750":"GENERAL ANTONIO ELIZALDE"}},"0928":{"n":"ISIDRO AYORA","p":{"092850":"ISIDRO AYORA"}}}},"10":{"n":"IMBABURA","c":{"1001":{"n":"IBARRA","p":{"100150":"SAN MIGUEL DE IBARRA","100151":"AMBUQUÍ","100152":"ANGOCHAGUA","100153":"LA CAROLINA","100154":"LA ESPERANZA","100155":"LITA","100156":"SALINAS","100157":"SAN ANTONIO"}},"1002":{"n":"ANTONIO ANTE","p":{"100250":"ATUNTAQUI","100251":"IMBAYA","100252":"SAN FRANCISCO DE NATABUELA","100253":"SAN JOSÉ DE CHALTURA","100254":"SAN ROQUE"}},"1003":{"n":"COTACACHI","p":{"100350":"COTACACHI","100351":"APUELA","100352":"GARCÍA MORENO","100353":"IMANTAG","100354":"PEÑAHERRERA","100355":"PLAZA GUTIÉRREZ","100356":"QUIROGA","100357":"SEIS DE JULIO DE CUELLAJE","100358":"VACAS GALINDO"}},"1004":{"n":"OTAVALO","p":{"100450":"OTAVALO","100451":"DR. MIGUEL EGAS CABEZAS","100452":"EUGENIO ESPEJO","100453":"GONZÁLEZ SUÁREZ","100454":"PATAQUÍ","100455":"SAN JOSÉ DE QUICHINCHE","100456":"SAN JUAN DE ILUMÁN","100457":"SAN PABLO","100458":"SAN RAFAEL","100459":"SELVA ALEGRE"}},"1005":{"n":"PIMAMPIRO","p":{"100550":"PIMAMPIRO","100551":"CHUGÁ","100552":"MARIANO ACOSTA","100553":"SAN FRANCISCO DE SIGSIPAMBA"}},"1006":{"n":"SAN MIGUEL DE URCUQUÍ","p":{"100650":"URCUQUÍ","100651":"CAHUASQUÍ","100652":"LA MERCED DE BUENOS AIRES","100653":"PABLO ARENAS","100654":"SAN BLAS","100655":"TUMBABIRO"}}}},"11":{"n":"LOJA","c":{"1101":{"n":"LOJA","p":{"110150":"LOJA","110151":"CHANTACO","110152":"CHUQUIRIBAMBA","110153":"EL CISNE","110154":"GUALEL","110155":"JIMBILLA","110156":"MALACATOS","110157":"SAN LUCAS","110158":"SAN PEDRO DE VILCABAMBA","110159":"SANTIAGO","110160":"TAQUIL","110161":"VILCABAMBA","110162":"YANGANA","110163":"QUINARA"}},"1102":{"n":"CALVAS","p":{"110250":"CARIAMANGA","110251":"COLAISACA","110252":"EL LUCERO","110253":"UTUANA","110254":"SANGUILLÍN"}},"1103":{"n":"CATAMAYO","p":{"110350":"CATAMAYO","110351":"EL TAMBO","110352":"GUAYQUICHUMA","110353":"SAN PEDRO DE LA BENDITA","110354":"ZAMBI"}},"1104":{"n":"CELICA","p":{"110450":"CELICA","110451":"CRUZPAMBA","110455":"PÓZUL","110456":"SABANILLA","110457":"TENIENTE MAXIMILIANO RODRÍGUEZ LOAIZA"}},"1105":{"n":"CHAGUARPAMBA","p":{"110550":"CHAGUARPAMBA","110551":"BUENAVISTA","110552":"EL ROSARIO","110553":"SANTA RUFINA","110554":"AMARILLOS"}},"1106":{"n":"ESPÍNDOLA","p":{"110650":"AMALUZA","110651":"BELLAVISTA","110652":"JIMBURA","110653":"SANTA TERESITA","110654":"27 DE ABRIL","110655":"EL INGENIO","110656":"EL AIRO"}},"1107":{"n":"GONZANAMÁ","p":{"110750":"GONZANAMÁ","110751":"CHANGAIMINA","110753":"NAMBACOLA","110754":"PURUNUMA","110756":"SACAPALCA"}},"1108":{"n":"MACARÁ","p":{"110850":"MACARÁ","110851":"LARAMA","110852":"LA VICTORIA","110853":"SABIANGO"}},"1109":{"n":"PALTAS","p":{"110950":"CATACOCHA","110951":"CANGONAMÁ","110952":"GUACHANAMÁ","110954":"LAURO GUERRERO","110956":"ORIANGA","110957":"SAN ANTONIO","110958":"CASANGA","110959":"YAMANA"}},"1110":{"n":"PUYANGO","p":{"111050":"ALAMOR","111051":"CIANO","111052":"EL ARENAL","111053":"EL LIMO","111054":"MERCADILLO","111055":"VICENTINO"}},"1111":{"n":"SARAGURO","p":{"111150":"SARAGURO","111151":"EL PARAÍSO DE CELEN","111152":"EL TABLÓN","111153":"LLUZHAPA","111154":"MANÚ","111155":"SAN ANTONIO DE QUMBE","111156":"SAN PABLO DE TENTA","111157":"SAN SEBASTIÁN DE YÚLUC","111158":"SELVA ALEGRE","111159":"URDANETA","111160":"SUMAYPAMBA"}},"1112":{"n":"SOZORANGA","p":{"111250":"SOZORANGA","111251":"NUEVA FÁTIMA","111252":"TACAMOROS"}},"1113":{"n":"ZAPOTILLO","p":{"111350":"ZAPOTILLO","111351":"MANGAHURCO","111352":"GARZAREAL","111353":"LIMONES","111354":"PALETILLAS","111355":"BOLASPAMBA","111356":"CAZADEROS"}},"1114":{"n":"PINDAL","p":{"111450":"PINDAL","111451":"CHAQUINAL","111452":"12 DE DICIEMBRE","111453":"MILAGROS"}},"1115":{"n":"QUILANGA","p":{"111550":"QUILANGA","111551":"FUNDOCHAMBA","111552":"SAN ANTONIO DE LAS ARADAS"}},"1116":{"n":"OLMEDO","p":{"111650":"OLMEDO","111651":"LA TINGUE"}}}},"12":{"n":"LOS RÍOS","c":{"1201":{"n":"BABAHOYO","p":{"120150":"BABAHOYO","120152":"CARACOL","120153":"FEBRES CORDERO","120154":"PIMOCHA","120155":"LA UNIÓN"}},"1202":{"n":"BABA","p":{"120250":"BABA","120251":"GUARE","120252":"ISLA DE BEJUCAL"}},"1203":{"n":"MONTALVO","p":{"120350":"MONTALVO","120351":"LA ESMERALDA"}},"1204":{"n":"PUEBLOVIEJO","p":{"120450":"PUEBLOVIEJO","120451":"PUERTO PECHICHE","120452":"SAN JUAN"}},"1205":{"n":"QUEVEDO","p":{"120550":"QUEVEDO","120553":"SAN CARLOS","120555":"LA ESPERANZA"}},"1206":{"n":"URDANETA","p":{"120650":"CATARAMA","120651":"RICAURTE"}},"1207":{"n":"VENTANAS","p":{"120750":"VENTANAS","120752":"ZAPOTAL","120753":"CHACARITA","120754":"LOS ÁNGELES"}},"1208":{"n":"VINCES","p":{"120850":"VINCES","120851":"ANTONIO SOTOMAYOR"}},"1209":{"n":"PALENQUE","p":{"120950":"PALENQUE"}},"1210":{"n":"BUENA FE","p":{"121050":"SAN JACINTO DE BUENA FE","121051":"PATRICIA PILAR"}},"1211":{"n":"VALENCIA","p":{"121150":"VALENCIA"}},"1212":{"n":"MOCACHE","p":{"121250":"MOCACHE"}},"1213":{"n":"QUINSALOMA","p":{"121350":"QUINSALOMA"}}}},"13":{"n":"MANABÍ","c":{"1301":{"n":"PORTOVIEJO","p":{"130150":"PORTOVIEJO","130151":"ABDÓN CALDERÓN","130152":"ALHAJUELA","130153":"CRUCITA","130154":"PUEBLO NUEVO","130155":"RIOCHICO","130156":"SAN PLÁCIDO","130157":"CHIRIJOS"}},"1302":{"n":"BOLÍVAR","p":{"130250":"CALCETA","130251":"MEMBRILLO","130252":"QUIROGA"}},"1303":{"n":"CHONE","p":{"130350":"CHONE","130351":"BOYACÁ","130352":"CANUTO","130353":"CONVENTO","130354":"CHIBUNGA","130355":"ELOY ALFARO","130356":"RICAURTE","130357":"SAN ANTONIO"}},"1304":{"n":"EL CARMEN","p":{"130450":"EL CARMEN","130451":"WILFRIDO LOOR MOREIRA","130452":"SAN PEDRO DE SUMA","130453":"SANTA MARÍA","130454":"EL PARAÍSO LA 14"}},"1305":{"n":"FLAVIO ALFARO","p":{"130550":"FLAVIO ALFARO","130551":"SAN FRANCISCO DE NOVILLO","130552":"ZAPALLO"}},"1306":{"n":"JIPIJAPA","p":{"130650":"JIPIJAPA","130651":"AMÉRICA","130652":"EL ANEGADO","130653":"JULCUY","130654":"LA UNIÓN","130656":"MEMBRILLAL","130657":"PEDRO PABLO GÓMEZ","130658":"PUERTO CAYO"}},"1307":{"n":"JUNÍN","p":{"130750":"JUNÍN"}},"1308":{"n":"MANTA","p":{"130850":"MANTA","130851":"SAN LORENZO","130852":"SANTA MARIANITA"}},"1309":{"n":"MONTECRISTI","p":{"130950":"MONTECRISTI","130952":"LA PILA"}},"1310":{"n":"PAJÁN","p":{"131050":"PAJÁN","131051":"CAMPOZANO","131052":"CASCOL","131053":"GUALE","131054":"LASCANO"}},"1311":{"n":"PICHINCHA","p":{"131150":"PICHINCHA","131151":"BARRAGANETE","131152":"SAN SEBASTIÁN"}},"1312":{"n":"ROCAFUERTE","p":{"131250":"ROCAFUERTE","131251":"SOSOTE"}},"1313":{"n":"SANTA ANA","p":{"131350":"SANTA ANA DE VUELTA LARGA","131351":"AYACUCHO","131352":"HONORATO VÁSQUEZ","131353":"LA UNIÓN","131355":"SAN PABLO"}},"1314":{"n":"SUCRE","p":{"131450":"BAHIA DE CARÁQUEZ","131453":"CHARAPOTÓ","131457":"SAN ISIDRO"}},"1315":{"n":"TOSAGUA","p":{"131550":"TOSAGUA","131551":"BACHILLERO","131552":"ÁNGEL PEDRO GILER"}},"1316":{"n":"24 DE MAYO","p":{"131650":"SUCRE","131651":"BELLAVISTA","131652":"NOBOA","131653":"ARQUITECTO SIXTO DURÁN BALLÉN"}},"1317":{"n":"PEDERNALES","p":{"131750":"PEDERNALES","131751":"COJIMÍES","131752":"DIEZ DE AGOSTO","131753":"ATAHUALPA"}},"1318":{"n":"OLMEDO","p":{"131850":"OLMEDO"}},"1319":{"n":"PUERTO LÓPEZ","p":{"131950":"PUERTO LÓPEZ","131951":"MACHALILLA","131952":"SALANGO"}},"1320":{"n":"JAMA","p":{"132050":"JAMA"}},"1321":{"n":"JARAMIJÓ","p":{"132150":"JARAMIJÓ"}},"1322":{"n":"SAN VICENTE","p":{"132250":"SAN VICENTE","132251":"CANOA"}},"1390":{"n":"ZONA EN ESTUDIO \"JARAMIJO-MANTA\"","p":{"139090":"ZONA EN ESTUDIO \"JARAMIJO-MANTA\""}}}},"14":{"n":"MORONA SANTIAGO","c":{"1401":{"n":"MORONA","p":{"140150":"MACAS","140151":"ALSHI","140153":"GENERAL PROAÑO","140156":"SAN ISIDRO","140158":"SINAÍ","140160":"ZUÑA","140162":"CUCHAENTZA","140164":"RÍO BLANCO","140190":"ZONA EN ESTUDIO \"SINAÍ-CUCHAENTZA\""}},"1402":{"n":"GUALAQUIZA","p":{"140250":"GUALAQUIZA","140251":"AMAZONAS","140252":"BERMEJOS","140253":"BOMBOÍZA","140254":"CHIGÜINDA","140255":"EL ROSARIO","140256":"NUEVA TARQUI","140257":"SAN MIGUEL DE CUYES","140258":"EL IDEAL"}},"1403":{"n":"LIMÓN INDANZA","p":{"140350":"GRAL. LEONIDAS PLAZA GUTIÉRREZ","140351":"INDANZA","140353":"SAN ANTONIO","140356":"SAN MIGUEL DE CONCHAY","140357":"SANTA SUSANA DE CHIVIAZA","140358":"YUNGANZA"}},"1404":{"n":"PALORA","p":{"140450":"PALORA","140451":"ARAPICOS","140452":"CUMANDÁ","140454":"SANGAY","140455":"16 DE AGOSTO"}},"1405":{"n":"SANTIAGO","p":{"140550":"SANTIAGO DE MÉNDEZ","140551":"COPAL","140552":"CHUPIANZA","140553":"PATUCA","140554":"SAN LUIS DE EL ACHO","140556":"TAYUZA","140557":"SAN FRANCISCO DE CHINIMBIMI"}},"1406":{"n":"SUCÚA","p":{"140650":"SUCÚA","140651":"ASUNCIÓN","140652":"HUAMBI","140655":"SANTA MARIANITA DE JESÚS"}},"1407":{"n":"HUAMBOYA","p":{"140750":"HUAMBOYA","140751":"CHIGUAZA"}},"1408":{"n":"SAN JUAN BOSCO","p":{"140850":"SAN JUAN BOSCO","140851":"PAN DE AZÚCAR","140852":"SAN CARLOS DE LIMÓN","140853":"SAN JACINTO DE WAKAMBEIS","140854":"SANTIAGO DE PANANZA"}},"1409":{"n":"TAISHA","p":{"140950":"TAISHA","140951":"HUASAGA","140952":"MACUMA","140953":"TUUTINENTSA","140954":"PUMPUENTSA"}},"1410":{"n":"LOGROÑO","p":{"141050":"LOGROÑO","141051":"YAUPI","141052":"SHIMPIS"}},"1411":{"n":"PABLO SEXTO","p":{"141150":"PABLO SEXTO"}},"1412":{"n":"TIWINTZA","p":{"141250":"SANTIAGO","141251":"SAN JOSÉ DE MORONA"}},"1413":{"n":"SEVILLA DON BOSCO","p":{"141350":"SEVILLA DON BOSCO"}}}},"15":{"n":"NAPO","c":{"1501":{"n":"TENA","p":{"150150":"TENA","150151":"AHUANO","150153":"CHONTAPUNTA","150154":"PANO","150155":"PUERTO MISAHUALLÍ","150156":"PUERTO NAPO","150157":"TÁLAG","150158":"SAN JUAN DE MUYUNA"}},"1503":{"n":"ARCHIDONA","p":{"150350":"ARCHIDONA","150352":"COTUNDO","150354":"SAN PABLO DE USHPAYACU","150356":"HATUN SUMAKU"}},"1504":{"n":"EL CHACO","p":{"150450":"EL CHACO","150451":"GONZALO DÍAZ DE PINEDA","150452":"LINARES","150453":"OYACACHI","150454":"SANTA ROSA","150455":"SARDINAS"}},"1507":{"n":"QUIJOS","p":{"150750":"BAEZA","150751":"COSANGA","150752":"CUYUJA","150753":"PAPALLACTA","150754":"SAN FRANCISCO DE BORJA","150756":"SUMACO"}},"1509":{"n":"CARLOS JULIO AROSEMENA TOLA","p":{"150950":"CARLOS JULIO AROSEMENA TOLA"}}}},"16":{"n":"PASTAZA","c":{"1601":{"n":"PASTAZA","p":{"160150":"PUYO","160152":"CANELOS","160154":"DIEZ DE AGOSTO","160155":"FÁTIMA","160156":"MONTALVO","160157":"POMONA","160158":"RÍO CORRIENTES","160159":"RÍO TIGRE","160161":"SARAYACU","160162":"SIMÓN BOLÍVAR","160163":"TARQUI","160164":"TENIENTE HUGO ORTIZ","160165":"VERACRUZ","160166":"EL TRIUNFO","160167":"SHUAR PASTAZA"}},"1602":{"n":"MERA","p":{"160250":"MERA","160251":"MADRE TIERRA","160252":"SHELL"}},"1603":{"n":"SANTA CLARA","p":{"160350":"SANTA CLARA","160351":"SAN JOSÉ"}},"1604":{"n":"ARAJUNO","p":{"160450":"ARAJUNO","160451":"CURARAY"}}}},"17":{"n":"PICHINCHA","c":{"1701":{"n":"DISTRITO METROPOLITANO DE QUITO","p":{"170150":"QUITO","170151":"ALANGASÍ","170152":"AMAGUAÑA","170153":"ATAHUALPA","170154":"CALACALÍ","170155":"CALDERÓN","170156":"CONOCOTO","170157":"CUMBAYÁ","170158":"CHAVEZPAMBA","170159":"CHECA","170160":"EL QUINCHE","170161":"GUALEA","170162":"GUANGOPOLO","170163":"GUAYLLABAMBA","170164":"LA MERCED","170165":"LLANO CHICO","170166":"LLOA","170168":"NANEGAL","170169":"NANEGALITO","170170":"NAYÓN","170171":"NONO","170172":"PACTO","170174":"PERUCHO","170175":"PIFO","170176":"PÍNTAG","170177":"POMASQUI","170178":"PUÉLLARO","170179":"PUEMBO","170180":"SAN ANTONIO","170181":"SAN JOSÉ DE MINAS","170183":"TABABELA","170184":"TUMBACO","170185":"YARUQUÍ","170186":"ZÁMBIZA"}},"1702":{"n":"CAYAMBE","p":{"170250":"CAYAMBE","170251":"ASCÁZUBI","170252":"CANGAHUA","170253":"OLMEDO","170254":"OTÓN","170255":"SANTA ROSA DE CUZUBAMBA","170256":"SAN JOSÉ DE AYORA","170257":"JUAN MONTALVO"}},"1703":{"n":"MEJÍA","p":{"170350":"MACHACHI","170351":"ALOAG","170352":"ALOASÍ","170353":"CUTUGLAHUA","170354":"EL CHAUPI","170355":"MANUEL CORNEJO ASTORGA","170356":"TAMBILLO","170357":"UYUMBICHO"}},"1704":{"n":"PEDRO MONCAYO","p":{"170450":"TABACUNDO","170451":"LA ESPERANZA","170452":"MALCHINGUÍ","170453":"TOCACHI","170454":"TUPIGACHI"}},"1705":{"n":"RUMIÑAHUI","p":{"170550":"SANGOLQUÍ","170551":"COTOGCHOA","170552":"RUMIPAMBA"}},"1707":{"n":"SAN MIGUEL DE LOS BANCOS","p":{"170750":"SAN MIGUEL DE LOS BANCOS","170751":"MINDO"}},"1708":{"n":"PEDRO VICENTE MALDONADO","p":{"170850":"PEDRO VICENTE MALDONADO"}},"1709":{"n":"PUERTO QUITO","p":{"170950":"PUERTO QUITO"}}}},"18":{"n":"TUNGURAHUA","c":{"1801":{"n":"AMBATO","p":{"180150":"AMBATO","180151":"AMBATILLO","180152":"ATAHUALPA","180153":"AUGUSTO N. MARTÍNEZ","180154":"CONSTANTINO FERNÁNDEZ","180155":"HUACHI GRANDE","180156":"IZAMBA","180157":"JUAN BENIGNO VELA","180158":"MONTALVO","180159":"PASA","180160":"PICAIHUA","180161":"PILAGÜÍN","180162":"QUISAPINCHA","180163":"SAN BARTOLOMÉ DE PINLLO","180164":"SAN FERNANDO","180165":"SANTA ROSA","180166":"TOTORAS","180167":"CUNCHIBAMBA","180168":"UNAMUNCHO"}},"1802":{"n":"BAÑOS DE AGUA SANTA","p":{"180250":"BAÑOS","180251":"LLIGUA","180252":"RÍO NEGRO","180253":"RÍO VERDE","180254":"ULBA"}},"1803":{"n":"CEVALLOS","p":{"180350":"CEVALLOS"}},"1804":{"n":"MOCHA","p":{"180450":"MOCHA","180451":"PINGUILÍ"}},"1805":{"n":"PATATE","p":{"180550":"PATATE","180551":"EL TRIUNFO","180552":"LOS ANDES","180553":"SUCRE"}},"1806":{"n":"QUERO","p":{"180650":"QUERO","180651":"RUMIPAMBA","180652":"YANAYACU MOCHAPATA"}},"1807":{"n":"SAN PEDRO DE PELILEO","p":{"180750":"PELILEO","180751":"BENÍTEZ","180752":"BOLÍVAR","180753":"COTALÓ","180754":"CHIQUICHA","180755":"EL ROSARIO","180756":"GARCÍA MORENO","180757":"GUAMBALÓ","180758":"SALASACA"}},"1808":{"n":"SANTIAGO DE PÍLLARO","p":{"180850":"PÍLLARO","180851":"BAQUERIZO MORENO","180852":"EMILIO MARÍA TERÁN","180853":"MARCOS ESPINEL","180854":"PRESIDENTE URBINA","180855":"SAN ANDRÉS","180856":"SAN JOSÉ DE POALÓ","180857":"SAN MIGUELITO"}},"1809":{"n":"TISALEO","p":{"180950":"TISALEO","180951":"QUINCHICOTO"}}}},"19":{"n":"ZAMORA CHINCHIPE","c":{"1901":{"n":"ZAMORA","p":{"190150":"ZAMORA","190151":"CUMBARATZA","190152":"GUADALUPE","190153":"IMBANA","190155":"SABANILLA","190156":"TIMBARA","190158":"SAN CARLOS DE LAS MINAS"}},"1902":{"n":"CHINCHIPE","p":{"190250":"ZUMBA","190251":"CHITO","190252":"EL CHORRO","190254":"LA CHONTA","190256":"PUCAPAMBA","190259":"SAN ANDRÉS"}},"1903":{"n":"NANGARITZA","p":{"190350":"GUAYZIMI","190351":"ZURMI","190352":"NUEVO PARAÍSO","190353":"NANKAIS"}},"1904":{"n":"YACUAMBI","p":{"190450":"28 DE MAYO","190451":"LA PAZ","190452":"TUTUPALI"}},"1905":{"n":"YANTZAZA","p":{"190550":"YANTZAZA","190551":"CHICAÑA","190553":"LOS ENCUENTROS"}},"1906":{"n":"EL PANGUI","p":{"190650":"EL PANGUI","190651":"EL GUISME","190652":"PACHICUTZA","190653":"TUNDAYME"}},"1907":{"n":"CENTINELA DEL CÓNDOR","p":{"190750":"ZUMBI","190752":"TRIUNFO DORADO","190753":"PANGUINTZA"}},"1908":{"n":"PALANDA","p":{"190850":"PALANDA","190851":"EL PORVENIR DEL CARMEN","190852":"SAN FRANCISCO DEL VERGEL","190853":"VALLADOLID","190854":"LA CANELA"}},"1909":{"n":"PAQUISHA","p":{"190950":"PAQUISHA","190951":"BELLAVISTA","190952":"NUEVO QUITO"}}}},"20":{"n":"GALÁPAGOS","c":{"2001":{"n":"SAN CRISTÓBAL","p":{"200150":"PUERTO BAQUERIZO MORENO","200151":"EL PROGRESO","200152":"ISLA SANTA MARÍA FLOREANA"}},"2002":{"n":"ISABELA","p":{"200250":"PUERTO VILLAMIL","200251":"TOMÁS DE BERLANGA"}},"2003":{"n":"SANTA CRUZ","p":{"200350":"PUERTO AYORA","200351":"BELLA VISTA","200352":"SANTA ROSA"}}}},"21":{"n":"SUCUMBÍOS","c":{"2101":{"n":"LAGO AGRIO","p":{"210150":"NUEVA LOJA","210152":"DURENO","210153":"GENERAL FARFÁN","210155":"EL ENO","210156":"PACAYACU","210157":"JAMBELÍ","210158":"SANTA CECILIA","210160":"10 DE AGOSTO"}},"2102":{"n":"GONZALO PIZARRO","p":{"210250":"LUMBAQUÍ","210251":"EL REVENTADOR","210252":"GONZALO PIZARRO","210254":"PUERTO LIBRE"}},"2103":{"n":"PUTUMAYO","p":{"210350":"PUERTO EL CARMEN DE PUTUMAYO","210351":"PALMA ROJA","210352":"PUERTO BOLÍVAR","210353":"PUERTO RODRÍGUEZ","210354":"SANTA ELENA","210355":"SANSAHUARI"}},"2104":{"n":"SHUSHUFINDI","p":{"210450":"SHUSHUFINDI","210451":"LIMONCOCHA","210452":"PAÑACOCHA","210453":"SAN ROQUE","210454":"SAN PEDRO DE LOS COFÁNES","210455":"SIETE DE JULIO","210456":"LA MAGDALENA","210457":"LA PRIMAVERA","210458":"MISS ECUADOR"}},"2105":{"n":"SUCUMBÍOS","p":{"210550":"LA BONITA","210551":"EL PLAYÓN DE SAN FRANCISCO","210552":"LA SOFÍA","210553":"ROSA FLORIDA","210554":"SANTA BÁRBARA"}},"2106":{"n":"CASCALES","p":{"210650":"EL DORADO DE CASCALES","210651":"SANTA ROSA DE SUCUMBÍOS","210652":"SEVILLA","210653":"NUEVA TRONCAL"}},"2107":{"n":"CUYABENO","p":{"210750":"TARAPOA","210751":"CUYABENO","210752":"AGUAS NEGRAS"}}}},"22":{"n":"ORELLANA","c":{"2201":{"n":"FRANCISCO DE ORELLANA","p":{"220150":"EL COCA","220151":"DAYUMA","220152":"TARACOA","220153":"ALEJANDRO LABAKA","220154":"EL DORADO","220155":"EL EDÉN","220156":"GARCÍA MORENO","220157":"INÉS ARANGO","220158":"LA BELLEZA","220159":"NUEVO PARAÍSO","220160":"SAN JOSÉ DE GUAYUSA","220161":"SAN LUIS DE ARMENIA"}},"2202":{"n":"AGUARICO","p":{"220250":"NUEVO ROCAFUERTE","220251":"CAPITÁN AUGUSTO RIVADENEYRA","220252":"CONONACO","220253":"SANTA MARÍA DE HUIRIRIMA","220255":"YASUNÍ"}},"2203":{"n":"LA JOYA DE LOS SACHAS","p":{"220350":"LA JOYA DE LOS SACHAS","220351":"ENOKANQUI","220352":"POMPEYA","220353":"SAN CARLOS","220354":"SAN SEBASTIÁN DEL COCA","220355":"LAGO SAN PEDRO","220356":"RUMIPAMBA","220357":"TRES DE NOVIEMBRE","220358":"UNIÓN MILAGREÑA"}},"2204":{"n":"LORETO","p":{"220450":"LORETO","220451":"ÁVILA","220452":"PUERTO MURIALDO","220453":"SAN JOSÉ DE PAYAMINO","220454":"SAN JOSÉ DE DAHUANO","220455":"SAN VICENTE DE HUATICOCHA"}}}},"23":{"n":"SANTO DOMINGO DE LOS TSÁCHILAS","c":{"2301":{"n":"SANTO DOMINGO","p":{"230150":"SANTO DOMINGO DE LOS COLORADOS","230151":"ALLURIQUÍN","230152":"PUERTO LIMÓN","230153":"LUZ DE AMÉRICA","230154":"SAN JACINTO DEL BÚA","230155":"VALLE HERMOSO","230156":"EL ESFUERZO","230157":"SANTA MARÍA DEL TOACHI"}},"2302":{"n":"LA CONCORDIA","p":{"230250":"LA CONCORDIA","230251":"MONTERREY","230252":"LA VILLEGAS","230253":"PLAN PILOTO"}}}},"24":{"n":"SANTA ELENA","c":{"2401":{"n":"SANTA ELENA","p":{"240150":"SANTA ELENA","240151":"ATAHUALPA","240152":"COLONCHE","240153":"CHANDUY","240154":"MANGLARALTO","240155":"SIMÓN BOLÍVAR","240156":"SAN JOSÉ DE ANCÓN"}},"2402":{"n":"LA LIBERTAD","p":{"240250":"LA LIBERTAD"}},"2403":{"n":"SALINAS","p":{"240350":"SALINAS","240351":"ANCONCITO","240352":"JOSÉ LUIS TAMAYO"}}}},"90":{"n":"ZONA EN ESTUDIO: JUVAL (CAÑAR-CHIMBORAZO)","c":{"9006":{"n":"ZONA EN ESTUDIO: JUVAL (CAÑAR-CHIMBORAZO)","p":{"900651":"ZONA EN ESTUDIO: JUVAL (CAÑAR-CHIMBORAZO)"}}}}};
var CAMPOS_SOLO_INUNDACION = ['Origen', 'Nivel del Agua', 'Tendencia del Agua'];

// Resuelve el territorio de una ficha: por código de parroquia o, en fichas anteriores, por nombres de cantón y parroquia
function resolverTerritorio_(v) {
  var cod = String(v['Código Parroquia'] || '').trim();
  var hallados = [];
  Object.keys(DPA).forEach(function (pv) {
    Object.keys(DPA[pv].c).forEach(function (ca) {
      Object.keys(DPA[pv].c[ca].p).forEach(function (pa) {
        var nom = DPA[pv].c[ca].p[pa];
        if (cod ? pa === cod : (DPA[pv].c[ca].n === v['Cantón'] && nom === v['Parroquia'] && (!v['Provincia'] || DPA[pv].n === v['Provincia']))) {
          hallados.push({ provincia: DPA[pv].n, canton: DPA[pv].c[ca].n, parroquia: nom, codigo: pa });
        }
      });
    });
  });
  if (!hallados.length) throw new Error(cod ? 'Código de parroquia no válido: ' + cod : 'Parroquia no válida para el cantón');
  if (hallados.length > 1) throw new Error('La parroquia es ambigua: indique la provincia');
  return hallados[0];
}

var CATALOGO_DE_CAMPO = {
  'Origen': 'Origen', 'Nivel del Agua': 'Nivel del Agua', 'Tendencia del Agua': 'Tendencia del Agua',
  'Estado del Evento': 'Estado del Evento', 'Solicitud de Cierre': 'Solicitud de Cierre',
  'Agua Potable': 'Servicio', 'Alcantarillado o Pozos Sépticos': 'Servicio',
  'Energía Eléctrica': 'Servicio', 'Telefonía e Internet': 'Servicio',
  'Vía de Acceso': 'Vía de Acceso',
  'Funcionamiento Edificaciones Públicas': 'Funcionamiento', 'Funcionamiento Muelles': 'Funcionamiento',
  'Justificación de Baja': 'Justificación de Baja', 'Método Ubicación': 'Método Ubicación',
  'Tipo de Evento': 'Tipo de Evento',
  'Hay Personas Afectadas': 'Afectación', 'Hay Viviendas Afectadas': 'Afectación', 'Hay Infraestructura Esencial Afectada': 'Afectación',
  'Hora Aproximada': 'Sí o No', 'Posible Incremento': 'Posible Incremento'
};

// Valores de versiones anteriores de la app que se siguen aceptando mientras los teléfonos se actualizan
var VALORES_ANTERIORES = { 'Estado del Evento': ['En curso', 'En atención', 'Estabilizado'], 'Tipo de Evento': ['Movimiento en masa'] };

// Campos de la ficha que una corrección puede modificar
var CAMPOS_CORREGIBLES = ['Provincia', 'Código Parroquia', 'Cantón', 'Parroquia', 'Sector', 'Latitud', 'Longitud', 'Precisión (m)',
  'Método Ubicación', 'Tipo de Evento', 'Subtipo'].concat(CAMPOS_TEXTO_FICHA).concat(CAMPOS_LISTA).concat(CAMPOS_MULTI).concat(CAMPOS_JSON).concat(CIFRAS);

var CONFIG_INICIAL = [
  ['LIBRO_USUARIOS_ID', '', 'Libro de Google Sheets con la matriz de usuarios y los cargos directivos (instalar() lo crea si está vacío). Se comparte con el administrador de usuarios'],
  ['COORDINADORES', '', 'Ya no se usa: desde la versión 2.0 la gestión la hace solo el administrador'],
  ['CORREO_COORDINADOR', '', 'Ya no se usa: vea CORREOS_AVISO'],
  ['CORREOS_AVISO', '', 'Correos que reciben el aviso de pendientes y las alertas de mantenimiento (separados por coma). instalar() agrega la cuenta que implementa el script'],
  ['CARPETA_RESPALDOS_ID', '', 'Carpeta de Drive con la copia diaria de esta hoja (instalar() la crea si está vacía). Se conservan las 30 más recientes'],
  ['CARPETA_FOTOS_ID', '', 'Carpeta de Drive donde se guardan las fotos (instalar() la crea si está vacía)'],
  ['UMBRAL_DUPLICADO_M', '100', 'Distancia en metros para marcar posible duplicado'],
  ['DIAS_CERRADOS_EN_APP', '30', 'Días que un evento cerrado sigue visible en la app para vincular recurrencias'],
  ['ULTIMO_AVISO', '', 'Uso interno: fecha del último aviso de pendientes'],
  ['DOMINIOS_AUTOMATICOS', 'gestionderiesgos.gob.ec', 'Dominios de correo con acceso inmediato al verificar el correo (separados por coma); los demás requieren aprobación del administrador de usuarios']
];

// ------------------------------------------------------------------
// USUARIOS: matriz (libro aparte, la edita el administrador de usuarios) + credenciales (este libro, solo el sistema)
// ------------------------------------------------------------------
function estadoCodigo_(t) {
  var x = String(t || '').trim();
  for (var k in ESTADO_TXT) if (k === x.toUpperCase() || ESTADO_TXT[k].toLowerCase() === x.toLowerCase()) return k;
  return x ? 'DESHABILITADO' : '';
}
function usuariosUnidos_() {
  var cred = {};
  tabla_('Credenciales').forEach(function (c) { cred[normCorreo_(c['Correo'])] = c; });
  return tabla_('Matriz Usuarios').filter(function (m) { return String(m['Correo']).trim(); }).map(function (m) {
    var o = {}, c = cred[normCorreo_(m['Correo'])] || {};
    COLUMNAS_USUARIO.forEach(function (k) { o[k] = m[k] !== undefined ? m[k] : (c[k] !== undefined ? c[k] : ''); });
    o['Correo'] = normCorreo_(m['Correo']);
    o['Estado'] = estadoCodigo_(m['Estado']);
    o['Nombre'] = (String(m['Nombres'] || '') + ' ' + String(m['Apellidos'] || '')).trim();
    o._filaMatriz = m._fila; o._filaCred = c._fila || 0;
    return o;
  });
}
function escribirUsuario_(correo, datos, nuevo) {
  correo = normCorreo_(correo);
  var mat = {}, cre = {};
  Object.keys(datos).forEach(function (k) {
    var v = datos[k];
    if (k === 'Estado') v = ESTADO_TXT[v] || v;
    if (ESQUEMA['Matriz Usuarios'].indexOf(k) >= 0) mat[k] = v;
    if (ESQUEMA['Credenciales'].indexOf(k) >= 0) cre[k] = v;
  });
  mat['Correo'] = cre['Correo'] = correo;
  var u = nuevo ? null : buscar_(usuariosUnidos_(), 'Correo', correo);
  if (!nuevo && !u) throw new Error('No se encontró ' + correo + ' en Usuarios');
  if (u) actualizarFila_('Matriz Usuarios', u._filaMatriz, mat); else agregar_('Matriz Usuarios', mat);
  if (u && u._filaCred) actualizarFila_('Credenciales', u._filaCred, cre); else agregar_('Credenciales', cre);
}

// Cargo, subsecretaría y dirección; los cargos directivos solo con el correo institucional del cargo
function correoDirectivo_(cargo, direccion) {
  var f = tabla_('Cargos Directivos').filter(function (x) {
    return x['Cargo'] === cargo && (cargo === 'Subsecretario/a' || x['Dirección'] === direccion);
  })[0];
  return f ? normCorreo_(f['Correo']) : '';
}
function accesoTotal_(u) { return CARGOS_DIRECTIVOS.indexOf(String(u['Cargo'])) >= 0; }
function adminUsuarios_(u) { return u['Cargo'] === 'Subsecretario/a' || /^s[ií]$/i.test(String(u['Administra Usuarios'] || '').trim()); }
function unidad_(u) { return u['Cargo'] === 'Subsecretario/a' ? 'Subsecretaría' : (u['Dirección'] || 'Sin dirección'); }

function instalarLibroUsuarios_(ss) {
  var id = String(config_('LIBRO_USUARIOS_ID') || '').trim(), lu;
  if (!id) {
    lu = SpreadsheetApp.create('USUARIOS_APP_LEVANTAMIENTO_SNGR');
    try { DriveApp.getFileById(lu.getId()).moveTo(DriveApp.getFileById(ss.getId()).getParents().next()); } catch (e) {}
    actualizar_('Configuración', 'Clave', 'LIBRO_USUARIOS_ID', { 'Valor': lu.getId() });
    _libroU = null;
  }
  lu = libroUsuarios_();
  Object.keys(HOJA_USUARIOS).forEach(function (nombre) {
    var real = HOJA_USUARIOS[nombre], enc = ESQUEMA[nombre];
    var h = lu.getSheetByName(real) || lu.insertSheet(real);
    if (h.getLastRow() === 0) h.getRange(1, 1, 1, enc.length).setValues([enc]);
    else if (h.getLastColumn() < enc.length) h.getRange(1, h.getLastColumn() + 1, 1, enc.length - h.getLastColumn()).setValues([enc.slice(h.getLastColumn())]);
    (COLUMNAS_TEXTO[nombre] || []).forEach(function (c) { h.getRange(2, enc.indexOf(c) + 1, 999, 1).setNumberFormat('@'); });
    h.setFrozenRows(1);
    try {
      h.getRange(1, 1, 1, enc.length).setFontWeight('bold').setBackground('#013254').setFontColor('#ffffff');
      var lista = function (col, valores) {
        h.getRange(2, enc.indexOf(col) + 1, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build());
      };
      lista('Cargo', CATALOGOS['Cargo']); lista('Subsecretaría', CATALOGOS['Subsecretaría']); lista('Dirección', CATALOGOS['Dirección']);
      if (nombre === 'Matriz Usuarios') {
        lista('Estado', [ESTADO_TXT.HABILITADO, ESTADO_TXT.DESHABILITADO, ESTADO_TXT.PENDIENTE_APROBACION, ESTADO_TXT.PENDIENTE_VERIFICACION]);
        lista('Administra Usuarios', ['Sí', 'No']);
        // Solo se editan cargo, dirección, estado, administra usuarios y observaciones; el resto lo escribe el sistema
        var p = h.protect().setDescription('Columnas que escribe el sistema');
        p.setUnprotectedRanges(['Cargo', 'Subsecretaría', 'Dirección', 'Estado', 'Administra Usuarios', 'Observaciones'].map(function (c) {
          return h.getRange(2, enc.indexOf(c) + 1, 999, 1);
        }));
        p.setWarningOnly(false);
      }
    } catch (e) {}
  });
  var hoja1 = lu.getSheetByName('Hoja 1') || lu.getSheetByName('Sheet1');
  if (hoja1 && lu.getSheets().length > 1 && hoja1.getLastRow() === 0) try { lu.deleteSheet(hoja1); } catch (e) {}
  // Cargos directivos: el correo institucional de cada cargo (el administrador completa los de las direcciones)
  if (!tabla_('Cargos Directivos').length) {
    var yo = '';
    try { yo = Session.getEffectiveUser().getEmail(); } catch (e) {}
    agregar_('Cargos Directivos', { 'Cargo': 'Subsecretario/a', 'Subsecretaría': SUBSECRETARIA, 'Dirección': '', 'Correo': /^subsecretario\./.test(yo) ? yo : '' });
    DIRECCIONES.forEach(function (d) { agregar_('Cargos Directivos', { 'Cargo': 'Director/a', 'Subsecretaría': SUBSECRETARIA, 'Dirección': d, 'Correo': '' }); });
  }
  // Aviso por correo cuando el administrador de usuarios habilita a alguien en la matriz
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'alEditarMatriz') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('alEditarMatriz').forSpreadsheet(lu.getId()).onEdit().create();
  } catch (e) {}
}

// Cambios hechos a mano en la matriz: al habilitar se avisa por correo; al deshabilitar se cierran sus sesiones
function alEditarMatriz(e) {
  try {
    var h = e.range.getSheet();
    if (h.getName() !== HOJA_USUARIOS['Matriz Usuarios'] || e.range.getRow() < 2) return;
    var enc = ESQUEMA['Matriz Usuarios'], col = enc[e.range.getColumn() - 1];
    if (col !== 'Estado' && col !== 'Cargo' && col !== 'Dirección' && col !== 'Administra Usuarios') return;
    nuevaEjecucion_();
    var fila = e.range.getRow(), m = tabla_('Matriz Usuarios').filter(function (x) { return x._fila === fila; })[0];
    if (!m || !m['Correo']) return;
    var quien = '';
    try { quien = e.user && e.user.getEmail ? e.user.getEmail() : ''; } catch (er) {}
    var nuevo = estadoCodigo_(m['Estado']), antes = estadoCodigo_(e.oldValue);
    var correo = normCorreo_(m['Correo']), nombre = (m['Nombres'] + ' ' + m['Apellidos']).trim();
    if (col === 'Estado' && nuevo === 'HABILITADO' && antes !== 'HABILITADO') {
      actualizarFila_('Matriz Usuarios', fila, { 'Aprobado Por': quien || 'Administrador de usuarios', 'Fecha Aprobación': ahora_() });
      avisoHabilitado_(correo, nombre);
    }
    if (col === 'Estado' && nuevo !== 'HABILITADO') {
      var c = buscar_(tabla_('Credenciales'), 'Correo', correo);
      if (c) actualizarFila_('Credenciales', c._fila, { 'Tokens': '[]' });
    }
    bitacora_('Matriz de usuarios', [], nombre + ' <' + correo + '>: ' + col + ' = ' + (e.value || '') + (quien ? ' · por ' + quien : ''), { accion: 'usuario' });
  } catch (er) { registrarError_('matriz', 'alEditarMatriz', '', er, VERSION_BACKEND); }
}

function avisoHabilitado_(correo, nombre) {
  try {
    MailApp.sendEmail(correo, 'Levantamiento de información SNGR: su acceso está habilitado',
      'Estimado/a ' + nombre + ':\n\nSu acceso a la app de levantamiento de información y al visor está habilitado. ' +
      'Ingrese con su correo y clave.\n\nSubsecretaría de Gestión de la Información y Análisis de Riesgos\nSecretaría Nacional de Gestión de Riesgos');
  } catch (e) {}
}

// ------------------------------------------------------------------
// INSTALACIÓN
// ------------------------------------------------------------------
function instalar() {
  var ss = libro_();
  Object.keys(ESQUEMA).forEach(function (nombre) {
    if (HOJA_USUARIOS[nombre]) return;
    var h = ss.getSheetByName(nombre);
    if (!h) h = ss.insertSheet(nombre);
    var enc = ESQUEMA[nombre];
    var actuales = h.getLastRow() > 0 ? h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getValues()[0] : [];
    if (actuales.filter(String).length === 0) {
      h.getRange(1, 1, 1, enc.length).setValues([enc]);
    } else {
      var existentes = actuales.filter(String);
      if (enc.slice(0, existentes.length).join('|') !== existentes.join('|')) {
        throw new Error('Los encabezados de la hoja ' + nombre + ' no coinciden con el esquema.');
      }
      // Columnas nuevas del esquema se agregan al final
      if (existentes.length < enc.length) h.getRange(1, existentes.length + 1, 1, enc.length - existentes.length).setValues([enc.slice(existentes.length)]);
    }
    (COLUMNAS_TEXTO[nombre] || []).forEach(function (c) {
      var i = enc.indexOf(c) + 1;
      h.getRange(2, i, Math.max(h.getMaxRows() - 1, 1), 1).setNumberFormat('@');
    });
    h.setFrozenRows(1);
  });
  var conf = ss.getSheetByName('Configuración');
  var claves = conf.getDataRange().getValues().map(function (r) { return r[0]; });
  CONFIG_INICIAL.forEach(function (fila) {
    if (claves.indexOf(fila[0]) < 0) conf.appendRow(fila);
  });
  var hoja1 = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (hoja1 && ss.getSheets().length > 1 && hoja1.getLastRow() === 0) ss.deleteSheet(hoja1);

  // Carpeta de fotos junto a la hoja de cálculo
  if (!String(config_('CARPETA_FOTOS_ID')).trim()) {
    var padre;
    try { padre = DriveApp.getFileById(ss.getId()).getParents().next(); } catch (e) { padre = DriveApp.getRootFolder(); }
    var carpeta = padre.createFolder('FOTOS_REGISTRO_AFECTACIONES');
    actualizar_('Configuración', 'Clave', 'CARPETA_FOTOS_ID', { 'Valor': carpeta.getId() });
  }
  // Libro aparte con la matriz de usuarios y los cargos directivos
  instalarLibroUsuarios_(ss);
  // Avisos: los correos antes configurados como coordinadores pasan a recibir los avisos
  if (!String(config_('CORREOS_AVISO')).trim()) {
    var yo = '';
    try { yo = Session.getEffectiveUser().getEmail(); } catch (e) {}
    var previos = [config_('COORDINADORES'), config_('CORREO_COORDINADOR'), yo].join(',').split(',')
      .map(function (x) { return x.trim().toLowerCase(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    if (previos.length) actualizar_('Configuración', 'Clave', 'CORREOS_AVISO', { 'Valor': previos.join(', ') });
  }
  // Carpeta de respaldos diarios
  if (!String(config_('CARPETA_RESPALDOS_ID')).trim()) {
    var padreR;
    try { padreR = DriveApp.getFileById(ss.getId()).getParents().next(); } catch (e) { padreR = DriveApp.getRootFolder(); }
    actualizar_('Configuración', 'Clave', 'CARPETA_RESPALDOS_ID', { 'Valor': padreR.createFolder('RESPALDOS_REGISTRO_AFECTACIONES').getId() });
  }

  // Tareas automáticas: aviso de pendientes y revisión de salud cada hora, respaldo diario de madrugada
  var tareas = { avisoCoordinador: 1, revisarSalud: 1, respaldoDiario: 1 };
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (tareas[t.getHandlerFunction()]) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('avisoCoordinador').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('revisarSalud').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('respaldoDiario').timeBased().atHour(2).everyDays(1).create();
  var resumen = 'Instalación completa. Matriz de usuarios: https://docs.google.com/spreadsheets/d/' + config_('LIBRO_USUARIOS_ID') + ' · Avisos a: ' + config_('CORREOS_AVISO');
  Logger.log(resumen);
  return resumen;
}

// Completa fenómeno causal y códigos del catálogo en los eventos y visitas registrados antes de la versión 2.4.0.
// Se ejecuta una vez desde el editor; no cambia el tipo de evento guardado.
function actualizarCatalogoEventos() {
  nuevaEjecucion_();
  return conBloqueo_(function () {
    var n = 0;
    ['Eventos', 'Visitas'].forEach(function (hoja) {
      asegurarEncabezados_(hoja);
      tabla_(hoja).forEach(function (r) {
        if (!r['Tipo de Evento'] || r['Fenómeno Causal']) return;
        var v = { 'Tipo de Evento': r['Tipo de Evento'], 'Subtipo': r['Subtipo'] };
        try { derivarEvento_(v); } catch (e) { return; }
        actualizarFila_(hoja, r._fila, { 'Fenómeno Causal': v['Fenómeno Causal'], 'ID Tipo': v['ID Tipo'], 'Subtipo': v['Subtipo'], 'ID Subtipo': v['ID Subtipo'] });
        n++;
      });
    });
    return 'Registros completados con el catálogo: ' + n;
  });
}

// ------------------------------------------------------------------
// PUNTOS DE ENTRADA HTTP (app de campo)
// ------------------------------------------------------------------
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.accion === 'ping') return json_({ ok: true, version: VERSION_BACKEND, hora: ahora_() });
  if (p.accion) return json_({ ok: false, error: 'Acción no válida por GET' });
  return HtmlService.createHtmlOutputFromFile('Visor')
    .setTitle('Levantamiento de información en territorio, SNGR')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ------------------------------------------------------------------
// DATOS PARA EL VISOR (google.script.run)
// ------------------------------------------------------------------
// Registro, verificación, ingreso y recuperación de clave desde el visor
function visorCuenta(accion, datos) {
  var permitidas = ['registrar', 'verificar', 'reenviarCodigo', 'ingresar', 'recuperar', 'restablecer', 'cerrarSesion'];
  if (permitidas.indexOf(accion) < 0) throw new Error('Acción no válida');
  nuevaEjecucion_();
  var d = datos || {}; d.accion = accion;
  var r = despachar_(d);
  if (r && r.token) r.rol = r.perfil && r.perfil.acceso === 'total' ? 'administrador' : 'consulta';
  return r;
}

function visorAcceso(cred) {
  try { var u = credVisor_(cred); return { ok: true, rol: u.coordinador ? 'administrador' : 'consulta', adminUsuarios: !!u.adminUsuarios, nombre: u.nombre, correo: u.codigo }; }
  catch (e) { return { ok: false, error: e.message }; }
}

function visorDatos(cred) {
  var quien = credVisor_(cred);
  var coord = quien.coordinador;
  var comun = conCache_('visorComun', function () {
    var sinFila = function (o) { var x = {}; Object.keys(o).forEach(function (k) { if (k !== '_fila') x[k] = o[k]; }); return x; };
    return {
      eventos: tabla_('Eventos').map(sinFila),
      visitas: tabla_('Visitas').map(sinFila),
      geometrias: tabla_('Geometrías').map(sinFila),
      fotos: tabla_('Fotos').map(function (f) {
        return { id: f['ID Foto'], visita: f['ID Visita'], evento: f['ID Evento'], etiqueta: f['Etiqueta'], fecha: f['Fecha'], archivo: f['ID Archivo'] };
      })
    };
  });
  return {
    hora: ahora_(),
    rol: coord ? 'administrador' : 'consulta', adminUsuarios: !!quien.adminUsuarios,
    matrizUsuarios: quien.adminUsuarios ? 'https://docs.google.com/spreadsheets/d/' + config_('LIBRO_USUARIOS_ID') : '',
    nombre: quien.nombre, correo: quien.codigo,
    eventos: comun.eventos,
    visitas: comun.visitas,
    geometrias: comun.geometrias,
    fotos: comun.fotos,
    catalogos: CATALOGOS, dpa: DPA, eventosAdversos: EVENTOS_ADVERSOS, eventoAnterior: EVENTO_ANTERIOR,
    cifras: CIFRAS,
    bitacora: coord ? tabla_('Bitácora') : [],
    usuarios: quien.adminUsuarios ? tabla_('Usuarios').map(function (u) {
      return { correo: u['Correo'], nombre: u['Nombre'], institucion: unidad_(u) + ' · ' + (u['Cargo'] || ''), estado: u['Estado'],
               registro: u['Fecha Registro'], aprobadoPor: u['Aprobado Por'], ultimoAcceso: u['Último Acceso'],
               coordinador: esCoordinadorCorreo_(u['Correo']), coordinadorPorConfig: coordinadoresConfig_().indexOf(u['Correo']) >= 0 };
    }) : [],
    carpetaFotos: coord ? 'https://drive.google.com/drive/folders/' + config_('CARPETA_FOTOS_ID') : ''
  };
}

function visorFoto(cred, idArchivo, miniatura) {
  credVisor_(cred);
  var existe = tabla_('Fotos').some(function (f) { return f['ID Archivo'] === idArchivo; });
  if (!existe) throw new Error('Foto no registrada');
  var file = DriveApp.getFileById(idArchivo);
  var blob = miniatura ? (file.getThumbnail() || file.getBlob()) : file.getBlob();
  return 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

function coordCorregir(cred, idVisita, cambios) {
  var quien = exigirCoordinador_(cred);
  return conBloqueo_(function () {
    var v = { id_visita: 'COR-' + Utilities.getUuid(), tipo: 'CORRECCION', corrige_visita: idVisita,
              fecha_observacion: new Date().toISOString(), cambios: cambios, version_app: 'visor' };
    var r = recibirCorreccion_(v, [], { codigo: quien.codigo, coordinador: true }, tabla_('Visitas'));
    if (!r.ok) throw new Error(r.error);
    return r;
  });
}

function doPost(e) {
  var cuerpo;
  try {
    cuerpo = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Solicitud mal formada' });
  }
  nuevaEjecucion_();
  try {
    return json_(despachar_(cuerpo));
  } catch (err) {
    if (err && err.ocupado) return json_({ ok: false, reintentar: true, ocupado: true, error: err.message });
    registrarError_('SERVIDOR', cuerpo && cuerpo.accion, cuerpo && cuerpo.correo, err, cuerpo && cuerpo.visita && cuerpo.visita.version_app);
    if (esErrorSistema_(err)) return json_({ ok: false, reintentar: true, error: 'Falla temporal del servidor. Se reintentará automáticamente.' });
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function despachar_(c) {
  var accion = c.accion;
  if (accion === 'ping') return { ok: true, version: VERSION_BACKEND, hora: ahora_() };
  if (accion === 'reportarError') {
    registrarError_('APP', String(c.donde || '').slice(0, 60), c.correo, String(c.mensaje || '').slice(0, 1500), c.version);
    return { ok: true };
  }
  if (accion === 'catalogos') return { ok: true, catalogos: CATALOGOS };

  // Cuentas de usuario (registro con correo y clave)
  if (accion === 'registrar') return conBloqueo_(function () { return usuarioRegistrar_(c); });
  if (accion === 'verificar') return conBloqueo_(function () { return usuarioVerificar_(c); });
  if (accion === 'reenviarCodigo') return conBloqueo_(function () { return usuarioReenviar_(c); });
  if (accion === 'ingresar') return usuarioIngresar_(c);
  if (accion === 'recuperar') return conBloqueo_(function () { return usuarioRecuperar_(c); });
  if (accion === 'restablecer') return conBloqueo_(function () { return usuarioRestablecer_(c); });
  if (accion === 'cerrarSesion') return conBloqueo_(function () { return usuarioCerrarSesion_(c); });

  var tecnico;
  try { tecnico = autenticar_(c); } catch (e) { return { ok: false, auth: true, error: String(e.message || e) }; }
  if (accion === 'validarTecnico') return { ok: true, codigo: tecnico.codigo, nombre: tecnico.nombre, coordinador: tecnico.coordinador, perfil: tecnico.perfil || null };
  if (accion === 'actualizarPerfil') return conBloqueo_(function () { return usuarioActualizarPerfil_(tecnico, c.perfil || {}); });
  if (accion === 'eventos') return { ok: true, hora: ahora_(), eventos: conCache_('eventosApp', eventosParaApp_) };
  if (accion === 'enviarVisita') {
    // Una ficha importada de otro teléfono conserva el código de su autor
    var autor = tecnico;
    if (c.visita && c.visita.autor && String(c.visita.autor).trim().toUpperCase() !== String(tecnico.codigo).toUpperCase()) {
      try { autor = validarAutor_(c.visita.autor); } catch (e) { autor = tecnico; }
    }
    return conBloqueo_(function () { return recibirVisita_(c.visita, c.geometrias || [], autor); });
  }
  if (accion === 'subirFoto') return recibirFoto_(c.foto, tecnico);
  if (accion === 'estadoVisitas') return { ok: true, estados: estadoVisitas_(c.ids || []) };
  throw new Error('Acción desconocida: ' + accion);
}

// ------------------------------------------------------------------
// ROLES: todo usuario habilitado usa la app y consulta el visor; solo el administrador gestiona.
// ------------------------------------------------------------------
function coordinadoresConfig_() {
  return String(config_('COORDINADORES') || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(String);
}

// Desde la versión 2.0 no hay coordinadores: la gestión es solo del administrador (código único)
function esCoordinadorCorreo_(correo) { return false; }

// ------------------------------------------------------------------
// RECEPCIÓN DE VISITAS
// ------------------------------------------------------------------
function recibirVisita_(v, geometrias, tecnico) {
  if (!v || !v.id_visita) throw new Error('Visita sin ID');
  var visitas = tabla_('Visitas');
  var existente = buscar_(visitas, 'ID Visita', v.id_visita);
  if (existente) {
    // Reenvío de una visita ya recibida: no se duplica
    return { ok: true, duplicada: true, id_visita: v.id_visita, id_evento: existente['ID Evento'] };
  }
  if (v.tipo === 'CORRECCION') return recibirCorreccion_(v, geometrias, tecnico, visitas);
  if (v.tipo !== 'INICIAL' && v.tipo !== 'ACTUALIZACION') throw new Error('Tipo de visita no válido');

  validarFicha_(v);
  var eventos = tabla_('Eventos');
  var idEvento = v.id_evento;
  var ev = buscar_(eventos, 'ID Evento', idEvento);
  var avisos = [];

  if (v.tipo === 'INICIAL') {
    if (ev) throw new Error('El ID de evento ya existe: ' + idEvento);
    exigirGeometriaMM_(v, geometrias);
    guardarGeometrias_(v.id_visita, idEvento, v.fecha_observacion, geometrias, true);
    var candidatos = buscarDuplicados_(v, geometrias, eventos);
    var filaEv = {
      'ID Evento': idEvento, 'Fecha Registro': fechaLocal_(v.fecha_observacion),
      'Técnico Registro': tecnico.codigo, 'Cantón': v['Cantón'], 'Parroquia': v['Parroquia'],
      'Sector': v['Sector'] || '', 'Latitud': v['Latitud'], 'Longitud': v['Longitud'],
      'Precisión (m)': numOVacio_(v['Precisión (m)']), 'Método Ubicación': v['Método Ubicación'],
      'Estado Vigente': v['Estado del Evento'], 'Última Visita': v.id_visita,
      'Fecha Última Observación': fechaLocal_(v.fecha_observacion),
      'Posible Duplicado': candidatos.length ? 'SI' : 'NO',
      'Candidatos Duplicado': candidatos.join(', '),
      'Fusionado En': '', 'Evento Vinculado': v.evento_vinculado || '',
      'Estado Cierre': '', 'Motivo Cierre': '', 'Motivo Rechazo Cierre': '', 'Fecha Cierre': '',
      'Provincia': v['Provincia'], 'Código Parroquia': v['Código Parroquia'], 'Tipo de Evento': v['Tipo de Evento'],
      'Fenómeno Causal': v['Fenómeno Causal'], 'ID Tipo': v['ID Tipo'], 'Subtipo': v['Subtipo'], 'ID Subtipo': v['ID Subtipo']
    };
    if (v['Solicitud de Cierre']) {
      filaEv['Estado Cierre'] = 'SOLICITADO';
      filaEv['Motivo Cierre'] = v['Solicitud de Cierre'];
    }
    agregar_('Eventos', filaEv);
    if (candidatos.length) avisos.push('Posible duplicado de ' + candidatos.join(', '));
  } else {
    if (!ev) {
      return { ok: false, reintentar: true, error: 'El evento ' + idEvento + ' aún no ha llegado al servidor' };
    }
    // Si el evento fue fusionado, la visita va al principal
    var redirigido = false;
    while (ev && ev['Fusionado En']) {
      idEvento = ev['Fusionado En'];
      ev = buscar_(eventos, 'ID Evento', idEvento);
      redirigido = true;
    }
    if (redirigido) avisos.push('Evento fusionado; la visita se registró en ' + idEvento);
    if (ev['Estado Cierre'] === 'CONFIRMADO') avisos.push('El evento estaba cerrado; la visita quedó en su historial');
    v['Tipo de Evento'] = ev['Tipo de Evento'] || 'Inundación';
    v['Subtipo'] = ev['Subtipo'] || '';
    limpiarSegunTipo_(v);
    derivarEvento_(v);
    exigirGeometriaMM_(v, geometrias);
    guardarGeometrias_(v.id_visita, idEvento, v.fecha_observacion, geometrias, true);
    exigirJustificacionBaja_(v, idEvento);
  }

  var fila = filaVisita_(v, tecnico, idEvento);
  agregar_('Visitas', fila);
  guardarGeometrias_(v.id_visita, idEvento, v.fecha_observacion, geometrias);
  recomputarEvento_(idEvento);

  if (v.tipo === 'ACTUALIZACION' && v['Solicitud de Cierre']) {
    var evActual = buscar_(tabla_('Eventos'), 'ID Evento', idEvento);
    if (evActual['Estado Cierre'] !== 'CONFIRMADO') {
      actualizar_('Eventos', 'ID Evento', idEvento, {
        'Estado Cierre': 'SOLICITADO', 'Motivo Cierre': v['Solicitud de Cierre'], 'Motivo Rechazo Cierre': ''
      });
    }
  }
  return { ok: true, id_visita: v.id_visita, id_evento: idEvento, avisos: avisos };
}

// En movimiento en masa solo se dibuja el área afectada (polígonos)
// Desde la versión 2.2 todos los tipos de evento admiten áreas, líneas y puntos
function exigirGeometriaMM_(v, geometrias) {}

function filaVisita_(v, tecnico, idEvento) {
  var f = {};
  ESQUEMA['Visitas'].forEach(function (c) { f[c] = ''; });
  f['ID Visita'] = v.id_visita;
  f['ID Evento'] = idEvento;
  f['ID Evento Original'] = v.id_evento;
  f['Tipo'] = v.tipo === 'INICIAL' ? 'Registro inicial' : 'Actualización';
  f['Fecha Observación'] = fechaLocal_(v.fecha_observacion);
  f['Fecha Recepción'] = ahora_();
  f['Técnico'] = tecnico.codigo;
  ['Provincia', 'Código Parroquia', 'Tipo de Evento', 'Cantón', 'Parroquia', 'Sector', 'Latitud', 'Longitud', 'Método Ubicación']
    .concat(CAMPOS_EVENTO_ADVERSO).concat(CAMPOS_TEXTO_FICHA).concat(CAMPOS_LISTA).forEach(function (c) { if (v[c] !== undefined && v[c] !== null) f[c] = v[c]; });
  f['Precisión (m)'] = numOVacio_(v['Precisión (m)']);
  CIFRAS.forEach(function (c) { f[c] = numOVacio_(v[c]); });
  CAMPOS_MULTI.forEach(function (c) { f[c] = (v[c] || []).join('; '); });
  CAMPOS_JSON.forEach(function (c) { f[c] = v[c] || ''; });
  f['Código Reporte'] = /^RI-[A-ZÑ]{1,4}-\d{8}-\d{4}$/.test(String(v.codigo_reporte || '')) ? v.codigo_reporte : '';
  f['Especialista'] = textoEspecialista_(tecnico);
  f['Fotos Declaradas'] = Number(v.fotos_declaradas || 0);
  f['Versión App'] = v.version_app || '';
  f['Corregida'] = 'NO';
  return f;
}

function validarFicha_(v) {
  if (!v.id_evento) throw new Error('Visita sin ID de evento');
  if (!v.fecha_observacion || isNaN(new Date(v.fecha_observacion).getTime())) throw new Error('Fecha de observación no válida');
  var lat = Number(v['Latitud']), lon = Number(v['Longitud']);
  if (v['Latitud'] === '' || v['Longitud'] === '' || isNaN(lat) || isNaN(lon)) throw new Error('Ubicación requerida');
  if (lat < -5.2 || lat > 1.8 || lon < -92.2 || lon > -75.0) throw new Error('La ubicación está fuera del Ecuador');
  var t = resolverTerritorio_(v);
  v['Provincia'] = t.provincia; v['Cantón'] = t.canton; v['Parroquia'] = t.parroquia; v['Código Parroquia'] = t.codigo;
  if (!v['Tipo de Evento']) v['Tipo de Evento'] = 'Inundación';
  limpiarSegunTipo_(v);
  CIFRAS.forEach(function (c) {
    if (v[c] === '' || v[c] === null || v[c] === undefined) return;
    var n = Number(v[c]);
    if (isNaN(n) || n < 0) throw new Error('Cifra no válida en ' + c);
    if (c !== 'Cultivos Afectados (ha)' && Math.floor(n) !== n) throw new Error('Cifra no entera en ' + c);
  });
  if (!v['Estado del Evento']) throw new Error('Falta el estado del evento');
  Object.keys(CATALOGO_DE_CAMPO).forEach(function (c) {
    if (v[c] === '' || v[c] === null || v[c] === undefined) return;
    if (CATALOGOS[CATALOGO_DE_CAMPO[c]].indexOf(v[c]) < 0 && (VALORES_ANTERIORES[c] || []).indexOf(v[c]) < 0) throw new Error('Valor no válido en ' + c + ': ' + v[c]);
  });
  CAMPOS_MULTI.forEach(function (c) {
    (v[c] || []).forEach(function (x) {
      if (CATALOGOS[c].indexOf(x) < 0) throw new Error('Valor no válido en ' + c + ': ' + x);
    });
  });
  validarDatosAmenaza_(v);
  derivarEvento_(v);
}

// Datos de la amenaza levantados por el especialista: fecha de ocurrencia, evento desencadenante, textos y caracterización
function validarDatosAmenaza_(v) {
  var fo = String(v['Fecha Ocurrencia'] || '').trim();
  if (fo) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fo) || isNaN(new Date(fo + ':00-05:00').getTime())) throw new Error('Fecha de ocurrencia no válida');
    if (new Date(fo + ':00-05:00').getTime() > Date.now() + 864e5) throw new Error('La fecha de ocurrencia es posterior a hoy');
  }
  v['Fecha Ocurrencia'] = fo;
  var ed = String(v['Evento Desencadenante'] || '').trim();
  if (ed && !TIPO_EVENTO_[ed]) throw new Error('Evento desencadenante no válido: ' + ed);
  v['Evento Desencadenante'] = ed;
  ['Causa', 'Conclusiones', 'Recomendaciones', 'Descripción', 'Descripción de la Afectación'].forEach(function (c) {
    if (v[c] != null && String(v[c]).length > 4000) throw new Error('Texto demasiado largo en ' + c);
  });
  CAMPOS_JSON.forEach(function (c) {
    var x = v[c];
    if (x === '' || x == null) { v[c] = ''; return; }
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { throw new Error('Formato no válido en ' + c); } }
    if (typeof x !== 'object' || Array.isArray(x)) throw new Error('Formato no válido en ' + c);
    var limpio = {}, n = 0;
    Object.keys(x).forEach(function (k) {
      var val = x[k];
      if (val === '' || val == null) return;
      if (Array.isArray(val)) val = val.map(String).join('; ');
      if (typeof val !== 'string' && typeof val !== 'number') throw new Error('Valor no válido en ' + c + ': ' + k);
      if (String(k).length > 80 || String(val).length > 500) throw new Error('Valor demasiado largo en ' + c + ': ' + k);
      limpio[k] = val; n++;
    });
    if (n > 60) throw new Error('Demasiadas variables en ' + c);
    v[c] = n ? JSON.stringify(limpio) : '';
  });
}

// Campos que no corresponden al tipo de evento se dejan vacíos
function limpiarSegunTipo_(v) {
  var t = TIPO_EVENTO_[v['Tipo de Evento']];
  if (v['Tipo de Evento'] === 'Movimiento en masa') CAMPOS_SOLO_INUNDACION.forEach(function (c) { v[c] = ''; });
  if (t && EVENTOS_CON_AGUA.indexOf(t.id) < 0) CAMPOS_SOLO_INUNDACION.forEach(function (c) { v[c] = ''; });
}

// Si una cifra de afectación baja respecto a la visita anterior, debe venir justificada
function exigirJustificacionBaja_(v, idEvento) {
  if (v['Justificación de Baja']) return;
  var obs = fechaLocal_(v.fecha_observacion);
  var previas = tabla_('Visitas').filter(function (x) {
    return x['ID Evento'] === idEvento && x['Tipo'] !== 'Corrección' && x['Fecha Observación'] <= obs;
  });
  if (!previas.length) return;
  previas.sort(function (a, b) { return a['Fecha Observación'] < b['Fecha Observación'] ? -1 : 1; });
  var anterior = previas[previas.length - 1];
  CIFRAS_AFECTACION.forEach(function (c) {
    if (anterior[c] === '' || v[c] === '' || v[c] === null || v[c] === undefined) return;
    if (Number(v[c]) < Number(anterior[c])) {
      throw new Error('La cifra ' + c + ' bajó de ' + anterior[c] + ' a ' + v[c] + ' y requiere justificación');
    }
  });
}

// ------------------------------------------------------------------
// CORRECCIONES
// ------------------------------------------------------------------
function recibirCorreccion_(v, geometrias, tecnico, visitas) {
  var objetivo = buscar_(visitas, 'ID Visita', v.corrige_visita);
  if (!objetivo) return { ok: false, reintentar: true, error: 'La visita a corregir aún no ha llegado al servidor' };
  if (objetivo['Tipo'] === 'Corrección') throw new Error('No se puede corregir una corrección');
  if (!tecnico.coordinador && String(objetivo['Técnico']).toUpperCase() !== String(tecnico.codigo).toUpperCase()) {
    throw new Error('Solo el autor de la visita o el administrador pueden corregirla');
  }
  var cambios = v.cambios || {};
  Object.keys(cambios).forEach(function (c) {
    if (CAMPOS_CORREGIBLES.indexOf(c) < 0) throw new Error('Campo no corregible: ' + c);
  });
  var cambiaTipo = ('Tipo de Evento' in cambios) || ('Subtipo' in cambios);
  if (cambiaTipo && objetivo['Tipo'] !== 'Registro inicial') throw new Error('El tipo de evento se corrige en el registro inicial');
  if (('Tipo de Evento' in cambios) && !('Subtipo' in cambios) && cambios['Tipo de Evento'] !== objetivo['Tipo de Evento']) cambios['Subtipo'] = '';

  // Validar la ficha resultante completa
  var resultante = {};
  ESQUEMA['Visitas'].forEach(function (c) { resultante[c] = objetivo[c]; });
  CAMPOS_MULTI.forEach(function (c) { resultante[c] = String(objetivo[c] || '').split('; ').filter(String); });
  Object.keys(cambios).forEach(function (c) { resultante[c] = cambios[c]; });
  resultante.id_evento = objetivo['ID Evento'];
  resultante.fecha_observacion = isoDesdeLocal_(objetivo['Fecha Observación']);
  validarFicha_(resultante);
  CAMPOS_JSON.forEach(function (c) { if (c in cambios) cambios[c] = resultante[c]; });
  ['Fecha Ocurrencia', 'Evento Desencadenante'].forEach(function (c) { if (c in cambios) cambios[c] = resultante[c]; });
  if (cambiaTipo) ['Tipo de Evento'].concat(CAMPOS_EVENTO_ADVERSO).forEach(function (c) { cambios[c] = resultante[c]; });
  exigirGeometriaMM_(resultante, geometrias);
  guardarGeometrias_(v.corrige_visita, objetivo['ID Evento'], resultante.fecha_observacion, geometrias, true);
  if (['Provincia', 'Código Parroquia', 'Cantón', 'Parroquia'].some(function (c) { return c in cambios; })) {
    ['Provincia', 'Código Parroquia', 'Cantón', 'Parroquia'].forEach(function (c) { cambios[c] = resultante[c]; });
  }

  var originales = {};
  try { originales = JSON.parse(objetivo['Valores Originales'] || '{}'); } catch (e) { originales = {}; }
  var nuevos = {};
  Object.keys(cambios).forEach(function (c) {
    if (!(c in originales)) originales[c] = objetivo[c];
    if (CAMPOS_MULTI.indexOf(c) >= 0) nuevos[c] = (cambios[c] || []).join('; ');
    else if (CIFRAS.indexOf(c) >= 0 || c === 'Precisión (m)') nuevos[c] = numOVacio_(cambios[c]);
    else nuevos[c] = cambios[c];
  });
  nuevos['Corregida'] = 'SI';
  nuevos['Corregida Por'] = tecnico.codigo;
  nuevos['Fecha Corrección'] = fechaLocal_(v.fecha_observacion);
  nuevos['Valores Originales'] = JSON.stringify(originales);
  actualizar_('Visitas', 'ID Visita', v.corrige_visita, nuevos);

  var registro = {};
  ESQUEMA['Visitas'].forEach(function (c) { registro[c] = ''; });
  registro['ID Visita'] = v.id_visita;
  registro['ID Evento'] = objetivo['ID Evento'];
  registro['ID Evento Original'] = objetivo['ID Evento'];
  registro['Tipo'] = 'Corrección';
  registro['Corrige Visita'] = v.corrige_visita;
  registro['Fecha Observación'] = fechaLocal_(v.fecha_observacion);
  registro['Fecha Recepción'] = ahora_();
  registro['Técnico'] = tecnico.codigo;
  registro['Cambios'] = JSON.stringify(cambios);
  registro['Versión App'] = v.version_app || '';
  agregar_('Visitas', registro);

  if (geometrias && geometrias.length) {
    var geoms = tabla_('Geometrías');
    geoms.forEach(function (g) {
      if (g['ID Visita'] === v.corrige_visita && g['Vigente'] === 'SI') {
        actualizar_('Geometrías', 'ID Geometría', g['ID Geometría'], { 'Vigente': 'NO' });
      }
    });
    guardarGeometrias_(v.corrige_visita, objetivo['ID Evento'], resultante.fecha_observacion, geometrias);
  }

  // La ubicación del evento sigue a la del registro inicial
  if (objetivo['Tipo'] === 'Registro inicial') {
    var campos = {};
    ['Provincia', 'Código Parroquia', 'Cantón', 'Parroquia', 'Sector', 'Latitud', 'Longitud', 'Precisión (m)', 'Método Ubicación', 'Tipo de Evento']
      .concat(CAMPOS_EVENTO_ADVERSO).forEach(function (c) {
      if (c in nuevos) campos[c] = nuevos[c];
    });
    if (Object.keys(campos).length) actualizar_('Eventos', 'ID Evento', objetivo['ID Evento'], campos);
  }
  recomputarEvento_(objetivo['ID Evento']);
  return { ok: true, id_visita: v.id_visita, id_evento: objetivo['ID Evento'], avisos: [] };
}

// ------------------------------------------------------------------
// GEOMETRÍAS
// ------------------------------------------------------------------
// Forma de cada tipo. 'Área inundada' es el nombre anterior de 'Zona afectada' y se trata igual.
var FORMA_GEOMETRIA = { 'Zona afectada': 'poligono', 'Área inundada': 'poligono', 'Tramo de vía': 'linea', 'Cauce desbordado': 'linea', 'Otra línea': 'linea', 'Punto crítico': 'punto' };
function grupoGeometria_(tipo) { return tipo === 'Área inundada' ? 'Zona afectada' : tipo; }
var MAX_GEOMETRIAS = 60;

// Cada visita envía el conjunto completo de los tipos que cambió. {tipo, vacio:true} indica que ese tipo quedó sin elementos.
// soloValidar: revisa todo sin escribir, para rechazar la ficha antes de guardar nada
function guardarGeometrias_(idVisita, idEvento, fechaObs, geometrias, soloValidar) {
  if ((geometrias || []).length > MAX_GEOMETRIAS) throw new Error('Demasiadas geometrías en una visita (máximo ' + MAX_GEOMETRIAS + ')');
  var filas = [];
  var agregar_ = function (hoja, fila) { filas.push(fila); };
  (geometrias || []).forEach(function (g, i) {
    if (CATALOGOS['Tipo Geometría'].indexOf(g.tipo) < 0) throw new Error('Tipo de geometría no válido');
    var tipo = grupoGeometria_(g.tipo), forma = FORMA_GEOMETRIA[tipo];
    var base = { 'ID Visita': idVisita, 'ID Evento': idEvento, 'Tipo': tipo, 'Fecha Observación': fechaLocal_(fechaObs), 'Vigente': 'SI' };
    if (g.vacio) {
      base['ID Geometría'] = idVisita + '-' + tipo.replace(/\W+/g, '') + '-VACIO';
      base['GeoJSON'] = '';
      agregar_('Geometrías', base);
      return;
    }
    var coords = (g.coordenadas || []).map(function (c) { return [Number(c[0]), Number(c[1])]; });
    coords.forEach(function (c) {
      if (!(Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90)) throw new Error('Coordenadas de geometría no válidas');
    });
    var minimo = forma === 'poligono' ? 3 : forma === 'linea' ? 2 : 1;
    if (coords.length < minimo) throw new Error(forma === 'poligono' ? 'La zona necesita al menos 3 vértices' : forma === 'linea' ? 'La línea necesita al menos 2 vértices' : 'Punto sin coordenadas');
    var detalle = '';
    if (forma === 'punto') {
      detalle = g.detalle || '';
      if (detalle && CATALOGOS['Detalle Punto Crítico'].indexOf(detalle) < 0) throw new Error('Tipo de punto crítico no válido');
    }
    var anillo = coords.slice(), geojson;
    if (forma === 'poligono') {
      var a = anillo[0], b = anillo[anillo.length - 1];
      if (a[0] !== b[0] || a[1] !== b[1]) anillo.push(a);
      geojson = { type: 'Polygon', coordinates: [anillo] };
    } else if (forma === 'linea') geojson = { type: 'LineString', coordinates: anillo };
    else geojson = { type: 'Point', coordinates: anillo[0] };
    base['ID Geometría'] = g.id || (idVisita + '-G' + (i + 1));
    base['GeoJSON'] = JSON.stringify(geojson);
    base['Longitud (m)'] = forma === 'linea' ? Math.round(longitudLinea_(anillo)) : '';
    base['Área (m2)'] = forma === 'poligono' ? Math.round(areaPoligono_(anillo)) : '';
    base['Detalle'] = detalle;
    base['Nota'] = String(g.nota || '').slice(0, 300);
    agregar_('Geometrías', base);
  });
  if (!soloValidar) filas.forEach(function (f) { agregarFila_('Geometrías', f); });
}

// Geometrías vigentes de un evento: de cada tipo, las de la visita más reciente que haya enviado ese tipo
function geometriasVigentes_(idEvento, visitasEv, geoms) {
  var orden = {};
  visitasEv.forEach(function (v) { orden[v['ID Visita']] = v['Fecha Observación']; });
  var porTipo = {};
  geoms.forEach(function (g) {
    if (g['ID Evento'] !== idEvento || g['Vigente'] !== 'SI' || !(g['ID Visita'] in orden)) return;
    var f = orden[g['ID Visita']], t = grupoGeometria_(g['Tipo']);
    if (!porTipo[t] || f > porTipo[t].fecha) porTipo[t] = { fecha: f, visita: g['ID Visita'] };
  });
  var salida = [];
  geoms.forEach(function (g) {
    var t = porTipo[grupoGeometria_(g['Tipo'])];
    if (g['ID Evento'] === idEvento && g['Vigente'] === 'SI' && t && t.visita === g['ID Visita'] && g['GeoJSON']) {
      salida.push({ id: g['ID Geometría'], tipo: grupoGeometria_(g['Tipo']), geojson: JSON.parse(g['GeoJSON']),
                    longitud_m: g['Longitud (m)'], area_m2: g['Área (m2)'], visita: g['ID Visita'],
                    detalle: g['Detalle'] || '', nota: g['Nota'] || '' });
    }
  });
  return salida;
}

// ------------------------------------------------------------------
// DUPLICADOS
// ------------------------------------------------------------------
function buscarDuplicados_(v, geometrias, eventos) {
  var umbral = Number(config_('UMBRAL_DUPLICADO_M')) || 100;
  var lat = Number(v['Latitud']), lon = Number(v['Longitud']);
  var zonas = (geometrias || []).filter(function (g) { return !g.vacio && FORMA_GEOMETRIA[grupoGeometria_(g.tipo)] === 'poligono' && (g.coordenadas || []).length >= 3; })
    .map(function (g) { return g.coordenadas; });
  var area = zonas.length ? true : null;
  var geoms = area ? tabla_('Geometrías') : [];
  var candidatos = [];
  eventos.forEach(function (e) {
    if (e['Fusionado En'] || e['Estado Cierre'] === 'CONFIRMADO') return;
    if (v.evento_vinculado && e['ID Evento'] === v.evento_vinculado) return;
    var d = distancia_(lat, lon, Number(e['Latitud']), Number(e['Longitud']));
    if (d <= umbral) { candidatos.push(e['ID Evento']); return; }
    if (area) {
      for (var i = 0; i < geoms.length; i++) {
        var g = geoms[i];
        if (g['ID Evento'] !== e['ID Evento'] || FORMA_GEOMETRIA[grupoGeometria_(g['Tipo'])] !== 'poligono' || g['Vigente'] !== 'SI' || !g['GeoJSON']) continue;
        var otro = JSON.parse(g['GeoJSON']).coordinates[0];
        if (zonas.some(function (z) { return poligonosSeCruzan_(z, otro); })) { candidatos.push(e['ID Evento']); return; }
      }
    }
  });
  return candidatos;
}

// ------------------------------------------------------------------
// ESTADO VIGENTE DEL EVENTO
// ------------------------------------------------------------------
function recomputarEvento_(idEvento) {
  var visitas = tabla_('Visitas').filter(function (v) {
    return v['ID Evento'] === idEvento && v['Tipo'] !== 'Corrección';
  });
  if (!visitas.length) return;
  visitas.sort(function (a, b) { return a['Fecha Observación'] < b['Fecha Observación'] ? -1 : 1; });
  var ultima = visitas[visitas.length - 1];
  var ev = buscar_(tabla_('Eventos'), 'ID Evento', idEvento);
  var cambios = {
    'Última Visita': ultima['ID Visita'],
    'Fecha Última Observación': ultima['Fecha Observación']
  };
  cambios['Estado Vigente'] = ev['Estado Cierre'] === 'CONFIRMADO' ? 'Cerrado' : ultima['Estado del Evento'];
  actualizar_('Eventos', 'ID Evento', idEvento, cambios);
}

// ------------------------------------------------------------------
// FOTOS
// ------------------------------------------------------------------
function recibirFoto_(f, tecnico) {
  if (!f || !f.id_foto || !f.id_visita || !f.base64) throw new Error('Foto incompleta');
  // Fase 1, sin turno: validar y guardar el archivo en Drive (la parte lenta)
  var fotos = tabla_('Fotos');
  var existente = buscar_(fotos, 'ID Foto', f.id_foto);
  if (existente) return { ok: true, duplicada: true, id_foto: f.id_foto, enlace: existente['Enlace'] };
  var visita = buscar_(tabla_('Visitas'), 'ID Visita', f.id_visita);
  if (!visita) return { ok: false, reintentar: true, error: 'La visita de la foto aún no ha llegado al servidor' };
  if (f.etiqueta && CATALOGOS['Etiqueta Foto'].indexOf(f.etiqueta) < 0) throw new Error('Etiqueta de foto no válida');
  var contar = function (lista) { return lista.filter(function (x) { return x['ID Visita'] === f.id_visita; }).length; };
  if (contar(fotos) >= 10) throw new Error('La visita ya tiene 10 fotos');

  var idEvento = visita['ID Evento'];
  var carpetaVi = carpetaVisita_(idEvento, f.id_visita);
  var bytes = Utilities.base64Decode(f.base64);
  var mime = f.mime || 'image/jpeg';
  var nombre = f.id_foto + (mime === 'image/png' ? '.png' : '.jpg');
  var archivo = carpetaVi.createFile(Utilities.newBlob(bytes, mime, nombre));

  // Fase 2, turno corto: anotar en la hoja sin duplicar
  return conBloqueo_(function () {
    var ahoraFotos = tabla_('Fotos');
    var ya = buscar_(ahoraFotos, 'ID Foto', f.id_foto);
    if (ya) { try { archivo.setTrashed(true); } catch (e) {} return { ok: true, duplicada: true, id_foto: f.id_foto, enlace: ya['Enlace'] }; }
    if (contar(ahoraFotos) >= 10) { try { archivo.setTrashed(true); } catch (e) {} throw new Error('La visita ya tiene 10 fotos'); }
    agregar_('Fotos', {
      'ID Foto': f.id_foto, 'ID Visita': f.id_visita, 'ID Evento': idEvento,
      'Etiqueta': f.etiqueta || '', 'Fecha': fechaLocal_(f.fecha || new Date().toISOString()),
      'Latitud': numOVacio_(f.latitud), 'Longitud': numOVacio_(f.longitud),
      'ID Archivo': archivo.getId(), 'Enlace': archivo.getUrl(), 'Fecha Recepción': ahora_()
    });
    return { ok: true, id_foto: f.id_foto, enlace: archivo.getUrl() };
  });
}

// Carpeta de la visita: se busca sin turno y solo se crea con turno, para no duplicar carpetas
function carpetaVisita_(idEvento, idVisita) {
  var c = cache_(), clave = 'carpeta:' + idVisita, id = c ? c.get(clave) : null;
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var raiz = DriveApp.getFolderById(config_('CARPETA_FOTOS_ID'));
  var buscar = function () {
    var ev = raiz.getFoldersByName(idEvento);
    if (!ev.hasNext()) return null;
    var vi = ev.next().getFoldersByName(idVisita);
    return vi.hasNext() ? vi.next() : null;
  };
  var carpeta = buscar() || conBloqueo_(function () { return buscar() || subcarpeta_(subcarpeta_(raiz, idEvento), idVisita); });
  if (c) { try { c.put(clave, carpeta.getId(), 21600); } catch (e) {} }
  return carpeta;
}

function subcarpeta_(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function estadoVisitas_(ids) {
  var visitas = tabla_('Visitas');
  var fotos = tabla_('Fotos');
  var salida = {};
  ids.forEach(function (id) {
    var v = buscar_(visitas, 'ID Visita', id);
    salida[id] = v ? {
      recibida: true,
      fotos_recibidas: fotos.filter(function (f) { return f['ID Visita'] === id; }).map(function (f) { return f['ID Foto']; })
    } : { recibida: false };
  });
  return salida;
}

// ------------------------------------------------------------------
// LISTA DE EVENTOS PARA LA APP (trabajo sin conexión)
// ------------------------------------------------------------------
function eventosParaApp_() {
  var unidades = {};
  tabla_('Usuarios').forEach(function (u) { unidades[u['Correo']] = unidad_(u); });
  var eventos = tabla_('Eventos');
  var visitas = tabla_('Visitas');
  var geoms = tabla_('Geometrías');
  var dias = Number(config_('DIAS_CERRADOS_EN_APP')) || 30;
  var limite = fechaLocal_(new Date(Date.now() - dias * 864e5).toISOString());
  var salida = [];
  eventos.forEach(function (e) {
    if (e['Fusionado En']) return;
    if (e['Estado Cierre'] === 'CONFIRMADO' && e['Fecha Cierre'] < limite) return;
    var vis = visitas.filter(function (v) { return v['ID Evento'] === e['ID Evento'] && v['Tipo'] !== 'Corrección'; });
    var ultima = buscar_(vis, 'ID Visita', e['Última Visita']);
    var valores = {};
    if (ultima) {
      CAMPOS_LISTA.concat(CAMPOS_TEXTO_FICHA).forEach(function (c) { valores[c] = ultima[c] === undefined ? '' : ultima[c]; });
      CIFRAS.forEach(function (c) { valores[c] = ultima[c] === '' ? '' : Number(ultima[c]); });
      CAMPOS_MULTI.forEach(function (c) { valores[c] = String(ultima[c] || '').split('; ').filter(String); });
      CAMPOS_JSON.forEach(function (c) { try { valores[c] = ultima[c] ? JSON.parse(ultima[c]) : {}; } catch (e) { valores[c] = {}; } });
    }
    salida.push({
      id_evento: e['ID Evento'], provincia: e['Provincia'] || 'GALÁPAGOS', cod_parroquia: e['Código Parroquia'] || '',
      tipo_evento: e['Tipo de Evento'] || 'Inundación', subtipo: e['Subtipo'] || '', id_tipo: e['ID Tipo'] || '', fenomeno: e['Fenómeno Causal'] || '', canton: e['Cantón'], parroquia: e['Parroquia'], sector: e['Sector'],
      lat: Number(e['Latitud']), lon: Number(e['Longitud']), metodo: e['Método Ubicación'],
      estado: e['Estado Vigente'], ultima_obs: e['Fecha Última Observación'],
      tecnico_ultima: ultima ? ultima['Técnico'] : '',
      especialista: ultima ? ultima['Especialista'] || '' : '', codigo_reporte: ultima ? ultima['Código Reporte'] || '' : '',
      fecha_registro: e['Fecha Registro'], tecnico_registro: e['Técnico Registro'], unidad: unidades[normCorreo_(e['Técnico Registro'])] || 'Sin dirección',
      posible_duplicado: e['Posible Duplicado'] === 'SI',
      evento_vinculado: e['Evento Vinculado'],
      cierre: e['Estado Cierre'], motivo_cierre: e['Motivo Cierre'], rechazo_cierre: e['Motivo Rechazo Cierre'],
      valores: valores,
      visitas: vis.map(function (v) {
        return { id: v['ID Visita'], fecha: v['Fecha Observación'], tecnico: v['Técnico'], tipo: v['Tipo'], corregida: v['Corregida'] === 'SI' };
      }),
      geometrias: geometriasVigentes_(e['ID Evento'], vis, geoms)
    });
  });
  return salida;
}

// ------------------------------------------------------------------
// FUNCIONES DEL COORDINADOR (las llama el visor con google.script.run)
// ------------------------------------------------------------------
function coordResolverDuplicado(cred, idSecundario, idPrincipal, esElMismo) {
  var quien = exigirCoordinador_(cred);
  return conBloqueo_(function () {
    var eventos = tabla_('Eventos');
    var sec = buscar_(eventos, 'ID Evento', idSecundario);
    if (!sec) throw new Error('Evento no encontrado: ' + idSecundario);
    if (sec['Fusionado En']) throw new Error('El evento ya fue fusionado');
    if (!esElMismo) {
      actualizar_('Eventos', 'ID Evento', idSecundario, { 'Posible Duplicado': 'NO' });
      bitacora_('Marcar como distintos', [idSecundario], 'Revisado: no es duplicado de ' + (sec['Candidatos Duplicado'] || ''),
                { accion: 'distintos', secundario: idSecundario, candidatos: sec['Candidatos Duplicado'] });
      return { ok: true };
    }
    var pri = buscar_(eventos, 'ID Evento', idPrincipal);
    if (!pri || pri['Fusionado En']) throw new Error('Evento principal no válido');
    if (idPrincipal === idSecundario) throw new Error('El principal y el secundario son el mismo evento');

    var movidas = { visitas: [], geometrias: [], fotos: [] };
    tabla_('Visitas').forEach(function (v) {
      if (v['ID Evento'] === idSecundario) { movidas.visitas.push(v['ID Visita']); actualizar_('Visitas', 'ID Visita', v['ID Visita'], { 'ID Evento': idPrincipal }); }
    });
    tabla_('Geometrías').forEach(function (g) {
      if (g['ID Evento'] === idSecundario) { movidas.geometrias.push(g['ID Geometría']); actualizar_('Geometrías', 'ID Geometría', g['ID Geometría'], { 'ID Evento': idPrincipal }); }
    });
    tabla_('Fotos').forEach(function (f) {
      if (f['ID Evento'] === idSecundario) { movidas.fotos.push(f['ID Foto']); actualizar_('Fotos', 'ID Foto', f['ID Foto'], { 'ID Evento': idPrincipal }); }
    });
    var cierreSec = sec['Estado Cierre'];
    actualizar_('Eventos', 'ID Evento', idSecundario, { 'Fusionado En': idPrincipal, 'Posible Duplicado': 'NO' });
    if (cierreSec === 'SOLICITADO' && pri['Estado Cierre'] !== 'CONFIRMADO') {
      actualizar_('Eventos', 'ID Evento', idPrincipal, { 'Estado Cierre': 'SOLICITADO', 'Motivo Cierre': sec['Motivo Cierre'] });
    }
    recomputarEvento_(idPrincipal);
    bitacora_('Fusionar eventos', [idSecundario, idPrincipal], idSecundario + ' fusionado en ' + idPrincipal,
              { accion: 'fusion', secundario: idSecundario, principal: idPrincipal, movidas: movidas,
                principalAntes: { 'Estado Cierre': pri['Estado Cierre'], 'Motivo Cierre': pri['Motivo Cierre'] } });
    return { ok: true };
  });
}

function coordDeshacer(cred, filaBitacora) {
  var quien = exigirCoordinador_(cred);
  return conBloqueo_(function () {
    var b = tabla_('Bitácora');
    var reg = b[filaBitacora - 2];
    if (!reg) throw new Error('Registro de bitácora no encontrado');
    if (reg['Deshecha'] === 'SI') throw new Error('Esta acción ya fue deshecha');
    var d = JSON.parse(reg['Datos para Deshacer']);
    if (d.accion !== 'fusion') throw new Error('Solo se pueden deshacer fusiones');
    d.movidas.visitas.forEach(function (id) { actualizar_('Visitas', 'ID Visita', id, { 'ID Evento': d.secundario }); });
    d.movidas.geometrias.forEach(function (id) { actualizar_('Geometrías', 'ID Geometría', id, { 'ID Evento': d.secundario }); });
    d.movidas.fotos.forEach(function (id) { actualizar_('Fotos', 'ID Foto', id, { 'ID Evento': d.secundario }); });
    actualizar_('Eventos', 'ID Evento', d.secundario, { 'Fusionado En': '', 'Posible Duplicado': 'SI' });
    actualizar_('Eventos', 'ID Evento', d.principal, d.principalAntes);
    recomputarEvento_(d.principal);
    recomputarEvento_(d.secundario);
    actualizarFila_('Bitácora', filaBitacora, { 'Deshecha': 'SI' });
    bitacora_('Deshacer fusión', [d.secundario, d.principal], 'Se separó ' + d.secundario + ' de ' + d.principal, { accion: 'deshacer' });
    return { ok: true };
  });
}

function coordConfirmarCierre(cred, idEvento) {
  var quien = exigirCoordinador_(cred);
  return conBloqueo_(function () {
    var ev = buscar_(tabla_('Eventos'), 'ID Evento', idEvento);
    if (!ev || ev['Estado Cierre'] !== 'SOLICITADO') throw new Error('El evento no tiene un cierre solicitado');
    actualizar_('Eventos', 'ID Evento', idEvento, { 'Estado Cierre': 'CONFIRMADO', 'Estado Vigente': 'Cerrado', 'Fecha Cierre': ahora_() });
    bitacora_('Confirmar cierre', [idEvento], ev['Motivo Cierre'], { accion: 'cierre' });
    return { ok: true };
  });
}

function coordRechazarCierre(cred, idEvento, motivo) {
  var quien = exigirCoordinador_(cred);
  if (CATALOGOS['Rechazo de Cierre'].indexOf(motivo) < 0) throw new Error('Motivo de rechazo no válido');
  return conBloqueo_(function () {
    var ev = buscar_(tabla_('Eventos'), 'ID Evento', idEvento);
    if (!ev || ev['Estado Cierre'] !== 'SOLICITADO') throw new Error('El evento no tiene un cierre solicitado');
    actualizar_('Eventos', 'ID Evento', idEvento, { 'Estado Cierre': 'RECHAZADO', 'Motivo Rechazo Cierre': motivo });
    bitacora_('Rechazar cierre', [idEvento], motivo, { accion: 'rechazo' });
    return { ok: true };
  });
}

function coordReabrir(cred, idEvento) {
  var quien = exigirCoordinador_(cred);
  return conBloqueo_(function () {
    var ev = buscar_(tabla_('Eventos'), 'ID Evento', idEvento);
    if (!ev || ev['Estado Cierre'] !== 'CONFIRMADO') throw new Error('El evento no está cerrado');
    actualizar_('Eventos', 'ID Evento', idEvento, { 'Estado Cierre': 'REABIERTO', 'Fecha Cierre': '' });
    recomputarEvento_(idEvento);
    bitacora_('Reabrir evento', [idEvento], 'Cierre revertido', { accion: 'reabrir' });
    return { ok: true };
  });
}

function exigirCoordinador_(cred) {
  var u = credVisor_(cred);
  if (!u.coordinador) throw new Error('Solo el administrador puede hacer esta gestión');
  return u;
}

// Sesión del visor: misma cuenta y token que la app
function credVisor_(cred) {
  nuevaEjecucion_();
  return autenticar_({ correo: cred && cred.correo, token: cred && cred.token });
}

function bitacora_(accion, eventos, detalle, deshacer) {
  agregar_('Bitácora', {
    'Fecha': ahora_(), 'Acción': accion, 'Eventos': eventos.join(', '), 'Detalle': detalle,
    'Datos para Deshacer': JSON.stringify(deshacer || {}), 'Deshecha': ''
  });
}


// ------------------------------------------------------------------
// CUENTAS DE USUARIO: registro con correo y clave
// Estados: PENDIENTE_VERIFICACION → (verifica el correo) → HABILITADO si su dominio es automático,
// o PENDIENTE_APROBACION hasta que el administrador lo apruebe. DESHABILITADO bloquea el acceso.
// ------------------------------------------------------------------
var MIN_CLAVE = 8, MAX_INTENTOS_CODIGO = 5, MAX_INTENTOS_CLAVE = 8, MINUTOS_CODIGO = 30, MINUTOS_BLOQUEO = 15, MAX_TOKENS = 20;

function normCorreo_(c) { return String(c || '').trim().toLowerCase(); }
function correoValido_(c) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c); }

function hashTexto_(t) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8));
}
function hashClave_(clave, sal) {
  var h = sal + ':' + clave;
  for (var i = 0; i < 200; i++) h = hashTexto_(sal + h);
  return h;
}
function nuevoCodigo_() { return String(Math.floor(100000 + Math.random() * 900000)); }
function minutosDespues_(m) { return fechaLocal_(new Date(Date.now() + m * 60000).toISOString()); }

function usuario_(correo) { return buscar_(tabla_('Usuarios'), 'Correo', normCorreo_(correo)); }

function enviarCodigo_(correo, nombre, codigo, motivo) {
  var asunto = motivo === 'recuperar' ? 'Código para restablecer su clave' : 'Código de verificación de su correo';
  MailApp.sendEmail(correo, 'Levantamiento de información SNGR: ' + asunto,
    'Estimado/a ' + (nombre || '') + ':\n\n' +
    'Su código es: ' + codigo + '\n\n' +
    'Ingréselo en la app de levantamiento de información. Vence en ' + MINUTOS_CODIGO + ' minutos.\n' +
    'Si usted no lo solicitó, ignore este mensaje.\n\n' +
    'Secretaría Nacional de Gestión de Riesgos');
}

function dominioAutomatico_(correo) {
  var dom = correo.split('@')[1] || '';
  return String(config_('DOMINIOS_AUTOMATICOS') || '').split(',').map(function (d) { return d.trim().toLowerCase(); })
    .filter(String).indexOf(dom) >= 0;
}

function usuarioRegistrar_(c) {
  var correo = normCorreo_(c.correo);
  if (!correoValido_(correo)) throw new Error('Correo no válido');
  var perfil = validarPerfil_(c), nombre = perfil.nombres + ' ' + perfil.apellidos;
  if (String(c.clave || '').length < MIN_CLAVE) throw new Error('La clave debe tener al menos ' + MIN_CLAVE + ' caracteres');
  var u = usuario_(correo);
  if (u && u['Estado'] !== 'PENDIENTE_VERIFICACION') throw new Error('Este correo ya está registrado. Use "Ingresar" o "Olvidé mi clave".');
  var obs = cargoPermitido_(perfil, correo, null);
  var sal = Utilities.getUuid(), codigo = nuevoCodigo_();
  var fila = {
    'Correo': correo, 'Estado': 'PENDIENTE_VERIFICACION', 'Observaciones': obs, 'Administra Usuarios': 'No',
    'Hash Clave': hashClave_(c.clave, sal), 'Sal': sal, 'Código Verificación': hashTexto_(correo + codigo),
    'Código Expira': minutosDespues_(MINUTOS_CODIGO), 'Intentos': 0, 'Bloqueado Hasta': '', 'Tokens': '[]',
    'Fecha Registro': ahora_(), 'Fecha Verificación': '', 'Aprobado Por': '', 'Fecha Aprobación': '', 'Último Acceso': ''
  };
  Object.assign(fila, columnasPerfil_(perfil));
  if (u) actualizar_('Usuarios', 'Correo', correo, fila); else agregar_('Usuarios', fila);
  enviarCodigo_(correo, nombre, codigo, 'verificar');
  return { ok: true, correo: correo, mensaje: 'Le enviamos un código de 6 dígitos a ' + correo };
}

function comprobarCodigo_(u, codigo) {
  if (Number(u['Intentos']) >= MAX_INTENTOS_CODIGO) throw new Error('Demasiados intentos. Solicite un código nuevo.');
  if (!u['Código Verificación'] || u['Código Expira'] < ahora_()) throw new Error('El código venció. Solicite uno nuevo.');
  if (hashTexto_(u['Correo'] + String(codigo || '').trim()) !== u['Código Verificación']) {
    actualizar_('Usuarios', 'Correo', u['Correo'], { 'Intentos': Number(u['Intentos']) + 1 });
    throw new Error('Código incorrecto');
  }
}

function emitirToken_(u) {
  var token = Utilities.getUuid() + Utilities.getUuid();
  var lista = [];
  try { lista = JSON.parse(u['Tokens'] || '[]'); } catch (e) { lista = []; }
  lista.push(hashTexto_(token));
  lista = lista.slice(-MAX_TOKENS);
  actualizar_('Usuarios', 'Correo', u['Correo'], { 'Tokens': JSON.stringify(lista), 'Último Acceso': ahora_() });
  return token;
}

function respuestaAcceso_(u) {
  if (u['Estado'] === 'HABILITADO') {
    return { ok: true, estado: 'HABILITADO', token: emitirToken_(u), correo: u['Correo'], nombre: u['Nombre'], perfil: perfil_(u) };
  }
  if (u['Estado'] === 'PENDIENTE_APROBACION') {
    return { ok: true, estado: 'PENDIENTE_APROBACION', mensaje: 'Su correo está verificado. El administrador debe aprobar su acceso; recibirá un correo cuando esté habilitado.' };
  }
  if (u['Estado'] === 'PENDIENTE_VERIFICACION') return { ok: true, estado: 'PENDIENTE_VERIFICACION', mensaje: 'Falta verificar su correo.' };
  throw new Error('Su acceso está deshabilitado. Comuníquese con el administrador.');
}

function usuarioVerificar_(c) {
  var u = usuario_(c.correo);
  if (!u) throw new Error('Correo no registrado');
  if (u['Estado'] !== 'PENDIENTE_VERIFICACION') return respuestaAcceso_(u);
  comprobarCodigo_(u, c.codigo);
  var estado = dominioAutomatico_(u['Correo']) ? 'HABILITADO' : 'PENDIENTE_APROBACION';
  var cambios = { 'Estado': estado, 'Código Verificación': '', 'Código Expira': '', 'Intentos': 0, 'Fecha Verificación': ahora_() };
  if (estado === 'HABILITADO') { cambios['Aprobado Por'] = 'Automático por dominio'; cambios['Fecha Aprobación'] = ahora_(); }
  actualizar_('Usuarios', 'Correo', u['Correo'], cambios);
  return respuestaAcceso_(usuario_(u['Correo']));
}

function usuarioReenviar_(c) {
  var u = usuario_(c.correo);
  if (!u || u['Estado'] !== 'PENDIENTE_VERIFICACION') return { ok: true, mensaje: 'Si el correo está pendiente de verificación, recibirá un código nuevo.' };
  var codigo = nuevoCodigo_();
  actualizar_('Usuarios', 'Correo', u['Correo'], { 'Código Verificación': hashTexto_(u['Correo'] + codigo), 'Código Expira': minutosDespues_(MINUTOS_CODIGO), 'Intentos': 0 });
  enviarCodigo_(u['Correo'], u['Nombre'], codigo, 'verificar');
  return { ok: true, mensaje: 'Le enviamos un código nuevo a ' + u['Correo'] };
}

function usuarioIngresar_(c) {
  var u = usuario_(c.correo);
  if (!u) throw new Error('Correo o clave incorrectos');
  if (u['Bloqueado Hasta'] && u['Bloqueado Hasta'] > ahora_()) throw new Error('Demasiados intentos fallidos. Intente después de las ' + String(u['Bloqueado Hasta']).slice(11, 16) + '.');
  var claveOk = hashClave_(String(c.clave || ''), u['Sal']) === u['Hash Clave'];
  var correo = u['Correo'];
  if (!claveOk) {
    conBloqueo_(function () {
      var x = usuario_(correo);
      var n = Number(x['Intentos']) + 1;
      var cambios = { 'Intentos': n };
      if (n >= MAX_INTENTOS_CLAVE) { cambios['Bloqueado Hasta'] = minutosDespues_(MINUTOS_BLOQUEO); cambios['Intentos'] = 0; }
      actualizar_('Usuarios', 'Correo', correo, cambios);
    });
    throw new Error('Correo o clave incorrectos');
  }
  return conBloqueo_(function () {
    var x = usuario_(correo);
    if (x['Hash Clave'] !== u['Hash Clave']) throw new Error('Correo o clave incorrectos');
    if (Number(x['Intentos']) || x['Bloqueado Hasta']) actualizar_('Usuarios', 'Correo', correo, { 'Intentos': 0, 'Bloqueado Hasta': '' });
    if (x['Estado'] === 'PENDIENTE_VERIFICACION') {
      usuarioReenviar_(c);
      return { ok: true, estado: 'PENDIENTE_VERIFICACION', mensaje: 'Falta verificar su correo. Le enviamos un código nuevo.' };
    }
    return respuestaAcceso_(usuario_(correo));
  });
}

function usuarioRecuperar_(c) {
  var u = usuario_(c.correo);
  var msg = { ok: true, mensaje: 'Si el correo está registrado, recibirá un código para restablecer su clave.' };
  if (!u || u['Estado'] === 'DESHABILITADO') return msg;
  var codigo = nuevoCodigo_();
  actualizar_('Usuarios', 'Correo', u['Correo'], { 'Código Verificación': hashTexto_(u['Correo'] + codigo), 'Código Expira': minutosDespues_(MINUTOS_CODIGO), 'Intentos': 0 });
  enviarCodigo_(u['Correo'], u['Nombre'], codigo, 'recuperar');
  return msg;
}

function usuarioRestablecer_(c) {
  var u = usuario_(c.correo);
  if (!u) throw new Error('Código incorrecto');
  if (String(c.clave || '').length < MIN_CLAVE) throw new Error('La clave debe tener al menos ' + MIN_CLAVE + ' caracteres');
  comprobarCodigo_(u, c.codigo);
  var sal = Utilities.getUuid();
  var cambios = { 'Hash Clave': hashClave_(c.clave, sal), 'Sal': sal, 'Código Verificación': '', 'Código Expira': '', 'Intentos': 0,
                  'Bloqueado Hasta': '', 'Tokens': '[]' };
  // Restablecer con el código también comprueba el correo
  if (u['Estado'] === 'PENDIENTE_VERIFICACION') {
    cambios['Estado'] = dominioAutomatico_(u['Correo']) ? 'HABILITADO' : 'PENDIENTE_APROBACION';
    cambios['Fecha Verificación'] = ahora_();
    if (cambios['Estado'] === 'HABILITADO') { cambios['Aprobado Por'] = 'Automático por dominio'; cambios['Fecha Aprobación'] = ahora_(); }
  }
  actualizar_('Usuarios', 'Correo', u['Correo'], cambios);
  return respuestaAcceso_(usuario_(u['Correo']));
}

function usuarioCerrarSesion_(c) {
  var u = usuario_(c.correo);
  if (!u || !c.token) return { ok: true };
  var lista = [];
  try { lista = JSON.parse(u['Tokens'] || '[]'); } catch (e) { lista = []; }
  var h = hashTexto_(c.token);
  actualizar_('Usuarios', 'Correo', u['Correo'], { 'Tokens': JSON.stringify(lista.filter(function (x) { return x !== h; })) });
  return { ok: true };
}

// Identifica a quien envía por su cuenta: correo y token de sesión
function autenticar_(c) {
  if (!c.token) throw new Error('Ingrese con su correo y clave.');
  {
    var u = usuario_(c.correo);
    if (!u) throw new Error('Sesión no válida. Vuelva a ingresar.');
    var lista = [];
    try { lista = JSON.parse(u['Tokens'] || '[]'); } catch (e) { lista = []; }
    if (u['Estado'] !== 'HABILITADO') throw new Error('Su acceso está deshabilitado. Comuníquese con el administrador.');
    if (lista.indexOf(hashTexto_(c.token)) < 0) throw new Error('Su sesión expiró. Vuelva a ingresar.');
    return { codigo: u['Correo'], nombre: u['Nombre'], coordinador: accesoTotal_(u), adminUsuarios: adminUsuarios_(u), perfil: perfil_(u) };
  }
}

// ------------------------------------------------------------------
// PERFIL DEL ESPECIALISTA: nombres, apellidos, cargo y título para el reporte inicial
// ------------------------------------------------------------------
function perfil_(u) {
  var p = { nombres: String(u['Nombres'] || ''), apellidos: String(u['Apellidos'] || ''), cargo: String(u['Cargo'] || ''),
            titulo: String(u['Título Profesional'] || ''), abreviatura: String(u['Abreviatura'] || ''),
            subsecretaria: String(u['Subsecretaría'] || ''), direccion: String(u['Dirección'] || '') };
  p.completo = !!(p.nombres && p.apellidos && CATALOGOS['Cargo'].indexOf(p.cargo) >= 0 && p.titulo && p.subsecretaria &&
    (p.cargo === 'Subsecretario/a' || CATALOGOS['Dirección'].indexOf(p.direccion) >= 0));
  p.acceso = accesoTotal_(u) ? 'total' : 'propio';
  p.adminUsuarios = adminUsuarios_(u);
  p.unidad = unidad_(u);
  return p;
}
function validarPerfil_(c) {
  var p = { nombres: String(c.nombres || '').trim().replace(/\s+/g, ' '), apellidos: String(c.apellidos || '').trim().replace(/\s+/g, ' '),
            cargo: String(c.cargo || '').trim(), titulo: String(c.titulo || '').trim().replace(/\s+/g, ' '), abreviatura: String(c.abreviatura || '').trim(),
            subsecretaria: String(c.subsecretaria || '').trim(), direccion: String(c.direccion || '').trim() };
  if (p.nombres.length < 2) throw new Error('Ingrese sus nombres');
  if (p.apellidos.length < 2) throw new Error('Ingrese sus apellidos');
  if (CATALOGOS['Cargo'].indexOf(p.cargo) < 0) throw new Error('Elija su cargo');
  if (CATALOGOS['Subsecretaría'].indexOf(p.subsecretaria) < 0) throw new Error('Elija la subsecretaría');
  if (p.cargo === 'Subsecretario/a') p.direccion = '';
  else if (CATALOGOS['Dirección'].indexOf(p.direccion) < 0) throw new Error('Elija la dirección');
  if (p.titulo.length < 3 || p.titulo.length > 80) throw new Error('Ingrese su título profesional');
  if (p.abreviatura && CATALOGOS['Abreviatura'].indexOf(p.abreviatura) < 0) throw new Error('Abreviatura no válida');
  if (p.nombres.length > 60 || p.apellidos.length > 60) throw new Error('Nombre demasiado largo');
  return p;
}
function columnasPerfil_(p) {
  return { 'Nombres': p.nombres, 'Apellidos': p.apellidos, 'Cargo': p.cargo, 'Título Profesional': p.titulo, 'Abreviatura': p.abreviatura,
           'Subsecretaría': p.subsecretaria, 'Dirección': p.direccion };
}
// Un cargo directivo se acepta con el correo institucional del cargo (hoja Cargos directivos) o si la matriz ya lo asignó.
// Si no, la persona queda como analista y la observación lo explica al administrador de usuarios. Devuelve la observación.
function cargoPermitido_(p, correo, u) {
  if (CARGOS_DIRECTIVOS.indexOf(p.cargo) < 0) return '';
  if (correoDirectivo_(p.cargo, p.direccion) === correo) return '';
  if (u && u['Cargo'] === p.cargo && (p.cargo === 'Subsecretario/a' || u['Dirección'] === p.direccion)) return '';
  var pedido = p.cargo;
  p.cargo = 'Analista';
  if (!p.direccion && u) p.direccion = u['Dirección'] || '';
  return 'Solicitó el cargo ' + pedido + '; quedó como Analista hasta que el administrador de usuarios lo confirme en la columna Cargo.';
}
function usuarioActualizarPerfil_(tecnico, datos) {
  var u = usuario_(tecnico.codigo), p = validarPerfil_(datos), obs = cargoPermitido_(p, tecnico.codigo, u), cambios = columnasPerfil_(p);
  if (obs) cambios['Observaciones'] = obs;
  actualizar_('Usuarios', 'Correo', tecnico.codigo, cambios);
  var x = usuario_(tecnico.codigo);
  return { ok: true, nombre: x['Nombre'], perfil: perfil_(x), aviso: obs ? 'Su cargo directivo debe confirmarlo el administrador de usuarios; por ahora queda como Analista.' : '' };
}
// "Ing. Alexis Guzmán Villalba, Ingeniero Geólogo, Subsecretario/a"
function textoEspecialista_(t) {
  var p = t && t.perfil;
  if (!p || !p.completo) return String((t && t.nombre) || '');
  return (p.abreviatura ? p.abreviatura + ' ' : '') + p.nombres + ' ' + p.apellidos + ', ' + p.titulo + ', ' + p.cargo;
}

// Autor de una ficha importada de otro teléfono: debe ser una cuenta habilitada
function validarAutor_(autor) {
  var u = usuario_(autor);
  if (!u || u['Estado'] !== 'HABILITADO') throw new Error('Autor no habilitado');
  return { codigo: u['Correo'], nombre: u['Nombre'], coordinador: accesoTotal_(u), adminUsuarios: adminUsuarios_(u), perfil: perfil_(u) };
}

// Gestión de usuarios por el administrador (visor)
function coordUsuario(cred, correo, accion) {
  var quien = credVisor_(cred);
  if (!quien.adminUsuarios) throw new Error('Solo el administrador de usuarios puede hacer esta gestión');
  return conBloqueo_(function () {
    var u = usuario_(correo);
    if (!u) throw new Error('Usuario no encontrado');
    var cambios;
    if (accion === 'aprobar' || accion === 'habilitar') {
      if (u['Estado'] === 'PENDIENTE_VERIFICACION') throw new Error('El usuario aún no verifica su correo');
      cambios = { 'Estado': 'HABILITADO', 'Aprobado Por': quien.codigo, 'Fecha Aprobación': ahora_() };
    } else if (accion === 'deshabilitar') {
      if (u['Correo'] === quien.codigo) throw new Error('No puede deshabilitar su propia cuenta');
      cambios = { 'Estado': 'DESHABILITADO', 'Tokens': '[]' };
    } else throw new Error('Acción no válida');
    actualizar_('Usuarios', 'Correo', u['Correo'], cambios);
    var nombresAccion = { aprobar: 'Habilitar usuario', habilitar: 'Habilitar usuario', deshabilitar: 'Deshabilitar usuario', hacerCoordinador: 'Asignar rol de coordinador', quitarCoordinador: 'Quitar rol de coordinador' };
    bitacora_(nombresAccion[accion], [], u['Nombre'] + ' <' + u['Correo'] + '> · por ' + quien.codigo, { accion: 'usuario' });
    if (cambios['Estado'] === 'HABILITADO' && u['Estado'] !== 'HABILITADO') avisoHabilitado_(u['Correo'], u['Nombre']);
    return { ok: true };
  });
}


function quitarDeConfig_(correo) {
  var lista = coordinadoresConfig_().filter(function (x) { return x !== correo; });
  actualizar_('Configuración', 'Clave', 'COORDINADORES', { 'Valor': lista.join(', ') });
}

// ------------------------------------------------------------------
// AVISO HORARIO AL COORDINADOR
// ------------------------------------------------------------------
function avisoCoordinador() {
  nuevaEjecucion_();
  var destinos = correosAviso_();
  if (!destinos.length) return 'Sin correo configurado';
  var correo = destinos.join(',');
  var props = PropertiesService.getScriptProperties();
  var avisados = JSON.parse(props.getProperty('AVISADOS') || '[]');
  var eventos = tabla_('Eventos');
  var duplicados = eventos.filter(function (e) { return e['Posible Duplicado'] === 'SI' && !e['Fusionado En']; });
  var cierres = eventos.filter(function (e) { return e['Estado Cierre'] === 'SOLICITADO' && !e['Fusionado En']; });
  // Clave por pendiente: se avisa solo cuando aparece uno que no se había avisado
  var pendientesU = tabla_('Usuarios').filter(function (u) { return u['Estado'] === 'PENDIENTE_APROBACION'; });
  var claves = duplicados.map(function (e) { return 'D:' + e['ID Evento'] + ':' + e['Candidatos Duplicado']; })
    .concat(cierres.map(function (e) { return 'C:' + e['ID Evento'] + ':' + e['Motivo Cierre']; }))
    .concat(pendientesU.map(function (u) { return 'U:' + u['Correo']; }));
  var nuevos = claves.filter(function (k) { return avisados.indexOf(k) < 0; });
  if (!nuevos.length) { props.setProperty('AVISADOS', JSON.stringify(claves)); return 'Sin novedades'; }
  var cuerpo = 'Pendientes de revisión en el levantamiento de información:\n\n' +
    'Posibles duplicados: ' + duplicados.length + '\n' +
    duplicados.map(function (e) { return '  ' + e['ID Evento'] + ' (' + e['Parroquia'] + ', ' + e['Sector'] + ') cerca de ' + e['Candidatos Duplicado']; }).join('\n') +
    '\n\nCierres solicitados: ' + cierres.length + '\n' +
    cierres.map(function (e) { return '  ' + e['ID Evento'] + ' (' + e['Parroquia'] + ', ' + e['Sector'] + '): ' + e['Motivo Cierre']; }).join('\n') +
    '\n\nUsuarios pendientes de aprobación: ' + pendientesU.length + '\n' +
    pendientesU.map(function (u) { return '  ' + u['Nombre'] + ' <' + u['Correo'] + '>, ' + u['Cargo'] + ', ' + unidad_(u); }).join('\n') +
    '\n\nRevíselos en la bandeja de administración del visor; los usuarios, en la matriz de usuarios.';
  MailApp.sendEmail(correo, 'Levantamiento de información SNGR: ' + (duplicados.length + cierres.length + pendientesU.length) + ' pendientes de revisión', cuerpo);
  props.setProperty('AVISADOS', JSON.stringify(claves));
  actualizar_('Configuración', 'Clave', 'ULTIMO_AVISO', { 'Valor': ahora_() });
  return 'Aviso enviado';
}

// ------------------------------------------------------------------
// MANTENIMIENTO: avisos, registro de errores, revisión de salud y respaldo diario
// ------------------------------------------------------------------
function correosAviso_() {
  var l = String(config_('CORREOS_AVISO') || '').split(',').map(function (x) { return x.trim().toLowerCase(); });
  return l.filter(function (x, i) { return x && l.indexOf(x) === i; });
}

// Errores de sistema (no los de validación que ve el usuario): tipos de error de JavaScript o fallas de servicios de Google
function esErrorSistema_(err) {
  var n = err && err.name, m = String(err && err.message || err);
  return (n && n !== 'Error') || /Service|Servicio|Exception|quota|cuota|Límite|limit|timed out|tiempo de espera|Internal|interno/i.test(m);
}

// Se escribe sin turno (appendRow es atómico) y nunca interrumpe la respuesta
function registrarError_(origen, accion, usuario, err, version) {
  try {
    var tipo = origen === 'APP' ? 'APP' : (esErrorSistema_(err) ? 'SISTEMA' : 'VALIDACION');
    if (tipo === 'VALIDACION') return;
    hoja_('Errores').appendRow([ahora_(), origen, tipo, String(accion || '').slice(0, 60), String(usuario || '').slice(0, 120),
      String(err && err.stack || err && err.message || err).slice(0, 1500), String(version || VERSION_BACKEND)]);
  } catch (e) {}
}

var LIMITE_CELDAS = 10000000;
// Cada hora: espacio de la hoja, errores recientes, cuota de correo y espacio de Drive. Avisa una vez por problema y día.
function revisarSalud() {
  nuevaEjecucion_();
  var ss = libro_(), problemas = [];
  var celdas = ss.getSheets().reduce(function (s, h) { return s + h.getMaxRows() * h.getMaxColumns(); }, 0);
  var pct = Math.round(celdas / LIMITE_CELDAS * 100);
  if (pct >= 70) problemas.push(['celdas' + (pct >= 85 ? '85' : '70'), 'La hoja usa el ' + pct + '% de su capacidad (' + celdas.toLocaleString() + ' de 10.000.000 celdas). Conviene archivar los eventos cerrados en una hoja nueva.']);
  var haceUnaHora = new Date(Date.now() - 3600000);
  var recientes = tabla_('Errores').filter(function (e) { return e['Tipo'] === 'SISTEMA' && isoDesdeLocal_(e['Fecha']) && new Date(isoDesdeLocal_(e['Fecha'])) >= haceUnaHora; });
  if (recientes.length >= 3) problemas.push(['errores', recientes.length + ' errores de sistema en la última hora. El último: ' + String(recientes[recientes.length - 1]['Mensaje']).slice(0, 300)]);
  try { if (MailApp.getRemainingDailyQuota() < 100) problemas.push(['correo', 'Quedan menos de 100 correos de la cuota diaria: los códigos de verificación podrían no llegar hasta mañana.']); } catch (e) {}
  try {
    var usado = DriveApp.getStorageUsed(), limite = DriveApp.getStorageLimit();
    if (limite > 0 && usado / limite > 0.9) problemas.push(['drive', 'El Drive de la cuenta está al ' + Math.round(usado / limite * 100) + '%: las fotos podrían dejar de guardarse.']);
  } catch (e) {}
  var props = PropertiesService.getScriptProperties();
  var hoy = ahora_().slice(0, 10), avisadas = JSON.parse(props.getProperty('ALERTAS') || '{}');
  var nuevas = problemas.filter(function (p) { return avisadas[p[0]] !== hoy; });
  if (nuevas.length && correosAviso_().length) {
    MailApp.sendEmail(correosAviso_().join(','), 'Levantamiento de información SNGR: alerta de mantenimiento',
      'Revisión automática del ' + ahora_() + ':\n\n' + nuevas.map(function (p) { return '- ' + p[1]; }).join('\n') +
      '\n\nEste aviso se repite como máximo una vez al día por cada problema.');
    nuevas.forEach(function (p) { avisadas[p[0]] = hoy; });
    props.setProperty('ALERTAS', JSON.stringify(avisadas));
  }
  props.setProperty('ULTIMA_REVISION', ahora_());
  return problemas.length ? problemas.map(function (p) { return p[1]; }).join(' | ') : 'Sin problemas';
}

// Cada madrugada: copia completa de la hoja (se conservan las 30 más recientes) y limpieza del registro de errores
var RESPALDOS_A_CONSERVAR = 30, MAX_FILAS_ERRORES = 5000;
function respaldoDiario() {
  nuevaEjecucion_();
  var ss = libro_();
  var carpeta = DriveApp.getFolderById(config_('CARPETA_RESPALDOS_ID'));
  // Se copia hoja por hoja a un libro nuevo. No se usa makeCopy porque duplica también
  // el proyecto de Apps Script vinculado y deja un APP_GALAPAGOS nuevo cada día.
  var nuevo = SpreadsheetApp.create('RESPALDO ' + ss.getName() + ' ' + ahora_().slice(0, 10));
  var vacia = nuevo.getSheets()[0];
  ss.getSheets().forEach(function (h) { h.copyTo(nuevo).setName(h.getName()); });
  nuevo.deleteSheet(vacia);
  DriveApp.getFileById(nuevo.getId()).moveTo(carpeta);
  var copias = [], it = carpeta.getFiles();
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf('RESPALDO ') === 0) copias.push(f); }
  copias.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  copias.slice(RESPALDOS_A_CONSERVAR).forEach(function (f) { f.setTrashed(true); });
  var h = hoja_('Errores'), n = h.getLastRow() - 1;
  if (n > MAX_FILAS_ERRORES) h.deleteRows(2, n - MAX_FILAS_ERRORES);
  return 'Respaldo listo; copias: ' + Math.min(copias.length, RESPALDOS_A_CONSERVAR);
}

// ------------------------------------------------------------------
// GEOMETRÍA ESFÉRICA SIMPLE
// ------------------------------------------------------------------
function distancia_(lat1, lon1, lat2, lon2) {
  var R = 6371008.8, r = Math.PI / 180;
  var dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

function longitudLinea_(c) {
  var s = 0;
  for (var i = 1; i < c.length; i++) s += distancia_(c[i - 1][1], c[i - 1][0], c[i][1], c[i][0]);
  return s;
}

// Área por proyección equirectangular local (suficiente para sitios de cientos de metros)
function areaPoligono_(c) {
  var lat0 = c[0][1] * Math.PI / 180, R = 6371008.8, r = Math.PI / 180, s = 0;
  for (var i = 0; i < c.length - 1; i++) {
    var x1 = c[i][0] * r * R * Math.cos(lat0), y1 = c[i][1] * r * R;
    var x2 = c[i + 1][0] * r * R * Math.cos(lat0), y2 = c[i + 1][1] * r * R;
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s / 2);
}

function puntoEnPoligono_(p, poli) {
  var dentro = false;
  for (var i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    var xi = poli[i][0], yi = poli[i][1], xj = poli[j][0], yj = poli[j][1];
    if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi)) dentro = !dentro;
  }
  return dentro;
}

function segmentosSeCruzan_(a, b, c, d) {
  function o(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
  var o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return (o1 * o2 < 0) && (o3 * o4 < 0);
}

function poligonosSeCruzan_(p1, p2) {
  for (var i = 0; i < p1.length; i++) if (puntoEnPoligono_(p1[i], p2)) return true;
  for (var j = 0; j < p2.length; j++) if (puntoEnPoligono_(p2[j], p1)) return true;
  for (var a = 0; a < p1.length; a++) {
    var a2 = p1[(a + 1) % p1.length];
    for (var b = 0; b < p2.length; b++) {
      if (segmentosSeCruzan_(p1[a], a2, p2[b], p2[(b + 1) % p2.length])) return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------
// CAPA DE DATOS
// ------------------------------------------------------------------
var _libro = null;
function libro_() {
  if (!_libro) _libro = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!_libro) throw new Error('El script no está vinculado a una hoja de cálculo y SPREADSHEET_ID está vacío.');
  return _libro;
}

var _libroU = null;
function libroUsuarios_() {
  if (!_libroU) { var id = String(config_('LIBRO_USUARIOS_ID') || '').trim(); _libroU = id ? SpreadsheetApp.openById(id) : libro_(); }
  return _libroU;
}

function hoja_(nombre) {
  var h = HOJA_USUARIOS[nombre] ? libroUsuarios_().getSheetByName(HOJA_USUARIOS[nombre]) : libro_().getSheetByName(nombre);
  if (!h) throw new Error('Falta la hoja ' + (HOJA_USUARIOS[nombre] || nombre) + '. Ejecute instalar().');
  return h;
}

// Memoria de la ejecución: cada hoja se lee una sola vez por solicitud y se vuelve a leer tras escribir en ella
var _memo = {};
function nuevaEjecucion_() { _memo = {}; }

function tabla_(nombre) {
  if (nombre === 'Usuarios') return usuariosUnidos_();
  var enc = ESQUEMA[nombre];
  var datos = _memo[nombre];
  if (!datos) {
    var h = hoja_(nombre);
    var n = h.getLastRow();
    if (n < 2) datos = [];
    else {
      try { datos = h.getRange(2, 1, n - 1, enc.length).getValues(); }
      catch (e) {
        // La hoja aún no tiene las columnas nuevas: se leen las que hay y el resto queda vacío
        var nc = Math.min(enc.length, h.getMaxColumns());
        datos = h.getRange(2, 1, n - 1, nc).getValues().map(function (f) { while (f.length < enc.length) f.push(''); return f; });
      }
    }
    _memo[nombre] = datos;
  }
  return datos.map(function (fila, i) {
    var o = { _fila: i + 2 };
    enc.forEach(function (c, k) { o[c] = fila[k] instanceof Date ? fechaLocal_(fila[k].toISOString()) : fila[k]; });
    return o;
  });
}

function agregarFila_(nombre, obj) { return agregar_(nombre, obj); }

// Agrega al final los encabezados nuevos del esquema y, si hace falta, las columnas de la hoja
function asegurarEncabezados_(nombre) {
  var enc = ESQUEMA[nombre], h = hoja_(nombre);
  if (h.getMaxColumns() < enc.length) h.insertColumnsAfter(h.getMaxColumns(), enc.length - h.getMaxColumns());
  var nCol = h.getLastColumn();
  if (nCol < enc.length) h.getRange(1, nCol + 1, 1, enc.length - nCol).setValues([enc.slice(nCol)]);
}
function agregar_(nombre, obj) {
  if (nombre === 'Usuarios') return escribirUsuario_(obj['Correo'], obj, true);
  var enc = ESQUEMA[nombre];
  var fila = enc.map(function (c) { return obj[c] === undefined || obj[c] === null ? '' : obj[c]; });
  var h = hoja_(nombre);
  // Si se actualizó el código sin ejecutar instalar(), los encabezados nuevos se agregan al final aquí mismo
  if (h.getLastColumn() < enc.length) asegurarEncabezados_(nombre);
  h.getRange(h.getLastRow() + 1, 1, 1, enc.length).setValues([fila]);
  huboCambio_(nombre);
}

function actualizar_(nombre, columnaId, id, cambios) {
  if (nombre === 'Usuarios') return escribirUsuario_(id, cambios, false);
  var filas = tabla_(nombre);
  var f = buscar_(filas, columnaId, id);
  if (!f) throw new Error('No se encontró ' + id + ' en ' + nombre);
  actualizarFila_(nombre, f._fila, cambios);
}

// Escribe solo el tramo de columnas que cambia, en una sola operación
function actualizarFila_(nombre, numFila, cambios) {
  var enc = ESQUEMA[nombre];
  var h = hoja_(nombre);
  var cols = Object.keys(cambios).map(function (c) {
    var k = enc.indexOf(c);
    if (k < 0) throw new Error('Columna desconocida ' + c + ' en ' + nombre);
    return k;
  });
  if (!cols.length) return;
  var desde = Math.min.apply(null, cols), hasta = Math.max.apply(null, cols);
  if (h.getLastColumn() < hasta + 1) asegurarEncabezados_(nombre);
  var rango = h.getRange(numFila, desde + 1, 1, hasta - desde + 1);
  var fila = rango.getValues()[0];
  Object.keys(cambios).forEach(function (c) {
    fila[enc.indexOf(c) - desde] = cambios[c] === null || cambios[c] === undefined ? '' : cambios[c];
  });
  rango.setValues([fila]);
  huboCambio_(nombre);
}

// Tras cualquier escritura: se descarta la memoria de esa hoja y se renueva la caché compartida
function huboCambio_(nombre) {
  delete _memo[nombre];
  var c = cache_();
  if (c) { try { c.put('gen', String(Date.now()) + Math.random().toString(36).slice(2, 6), 21600); } catch (e) {} }
}

function cache_() {
  try { return CacheService.getScriptCache(); } catch (e) { return null; }
}

// Respuestas de solo lectura guardadas por partes (máximo 100 KB por valor) y válidas hasta el siguiente cambio
var CACHE_SEG = 300, CACHE_TROZO = 30000;
function conCache_(clave, calcular) {
  var c = cache_();
  if (!c) return calcular();
  var gen;
  try {
    gen = c.get('gen');
    if (!gen) { gen = String(Date.now()); c.put('gen', gen, 21600); }
    var base = clave + ':' + gen, meta = c.get(base);
    if (meta) {
      var claves = [];
      for (var i = 0; i < Number(meta); i++) claves.push(base + ':' + i);
      var trozos = c.getAll(claves), txt = '', completo = true;
      claves.forEach(function (k) { if (trozos[k] === undefined || trozos[k] === null) completo = false; else txt += trozos[k]; });
      if (completo) return JSON.parse(txt);
    }
  } catch (e) { gen = null; }
  var valor = calcular();
  if (gen) {
    try {
      var s = JSON.stringify(valor), mapa = {}, n = 0;
      if (s.length < 5e6) {
        for (var j = 0; j < s.length; j += CACHE_TROZO) mapa[clave + ':' + gen + ':' + (n++)] = s.slice(j, j + CACHE_TROZO);
        c.putAll(mapa, CACHE_SEG);
        c.put(clave + ':' + gen, String(n), CACHE_SEG);
      }
    } catch (e) {}
  }
  return valor;
}

function buscar_(filas, columna, valor) {
  for (var i = 0; i < filas.length; i++) if (String(filas[i][columna]) === String(valor)) return filas[i];
  return null;
}

function config_(clave) {
  var filas = tabla_('Configuración');
  var f = buscar_(filas, 'Clave', clave);
  return f ? f['Valor'] : '';
}

var _enTurno = false;
function conBloqueo_(fn) {
  if (_enTurno) return fn();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    var err = new Error('El servidor está ocupado. Se reintentará automáticamente en unos segundos.');
    err.ocupado = true;
    throw err;
  }
  _enTurno = true;
  _memo = {};
  try { return fn(); } finally { _enTurno = false; lock.releaseLock(); }
}

// ------------------------------------------------------------------
// UTILIDADES
// ------------------------------------------------------------------
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function ahora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }

function fechaLocal_(iso) { return Utilities.formatDate(new Date(iso), TZ, 'yyyy-MM-dd HH:mm:ss'); }

function isoDesdeLocal_(local) { return String(local).replace(' ', 'T') + '-05:00'; }

function numOVacio_(x) {
  if (x === '' || x === null || x === undefined) return '';
  var n = Number(x);
  return isNaN(n) ? '' : n;
}
