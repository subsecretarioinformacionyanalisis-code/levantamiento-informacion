/* Caracterización técnica de la amenaza por tipo de evento adverso (reporte inicial).
   Cada grupo indica los tipos del Catálogo Nacional a los que aplica, el especialista que la levanta,
   las causas o factores desencadenantes que se ofrecen y las variables que se miden o estiman en el sitio.
   Variables: t = 'lista' (una opción), 'multi' (varias), 'num' (número con unidad u), 'texto'.
   'solo' limita una variable a ciertos tipos; 'si' la muestra solo cuando otra variable tiene un valor. */
var VARIABLES_TECNICAS = [
  { tipos: ['ALU', 'AVA', 'CAD', 'DES', 'HUN', 'REP'], esp: 'Geólogo/a',
    causas: ['Lluvias intensas', 'Saturación del suelo', 'Actividad sísmica', 'Erosión al pie de la ladera', 'Cortes o excavaciones',
             'Fugas de agua o descargas', 'Sobrecarga en la ladera', 'Deforestación'],
    v: [
      { k: 'Estado de actividad', t: 'lista', op: ['Activo', 'Reactivado', 'Suspendido', 'Inactivo'] },
      { k: 'Material', t: 'lista', op: ['Roca', 'Detritos', 'Suelo'] },
      { k: 'Contenido de agua', t: 'lista', op: ['Seco', 'Húmedo', 'Saturado'] },
      { k: 'Velocidad estimada', t: 'lista', op: ['Muy lenta', 'Lenta', 'Moderada', 'Rápida', 'Muy rápida'] },
      { k: 'Longitud', t: 'num', u: 'm' },
      { k: 'Ancho', t: 'num', u: 'm' },
      { k: 'Altura del escarpe', t: 'num', u: 'm' },
      { k: 'Profundidad estimada de la superficie de falla', t: 'num', u: 'm' },
      { k: 'Pendiente de la ladera', t: 'num', u: '°' },
      { k: 'Evidencias', t: 'multi', op: ['Grietas', 'Escarpe', 'Abombamiento', 'Árboles o postes inclinados', 'Afloramientos de agua'] },
      { k: 'Cauce o quebrada', t: 'texto', solo: ['ALU', 'AVA'] },
      { k: 'Altura de las marcas del flujo', t: 'num', u: 'm', solo: ['ALU', 'AVA'] },
      { k: 'Espesor del depósito', t: 'num', u: 'm', solo: ['ALU', 'AVA'] },
      { k: 'Tamaño máximo de bloques', t: 'num', u: 'm', solo: ['ALU', 'AVA', 'CAD'] },
      { k: 'Diámetro del hundimiento', t: 'num', u: 'm', solo: ['HUN'] },
      { k: 'Profundidad del hundimiento', t: 'num', u: 'm', solo: ['HUN'] },
      { k: 'Represamiento de cauce', t: 'lista', op: ['Sí', 'No'] },
      { k: 'Cauce represado', t: 'texto', si: ['Represamiento de cauce', 'Sí'] },
      { k: 'Altura del represamiento', t: 'num', u: 'm', si: ['Represamiento de cauce', 'Sí'] }
    ] },
  { tipos: ['INU'], esp: 'Hidrólogo/a',
    causas: ['Lluvias intensas', 'Desborde de río o estero', 'Oleaje o aguaje', 'Obstrucción del cauce', 'Colapso de alcantarillado', 'Falla de muro o dique'],
    v: [
      { k: 'Cuerpo de agua desbordado', t: 'texto' },
      { k: 'Profundidad del agua medida', t: 'num', u: 'm' },
      { k: 'Velocidad del flujo', t: 'lista', op: ['Sin corriente', 'Lenta', 'Fuerte (arrastra objetos)'] },
      { k: 'Velocidad del flujo estimada', t: 'num', u: 'm/s' },
      { k: 'Duración de la inundación', t: 'num', u: 'h' },
      { k: 'Altura de las marcas de crecida', t: 'num', u: 'm' },
      { k: 'Estado del cauce', t: 'multi', op: ['Obstrucción', 'Socavación de márgenes', 'Desborde por un punto definido'] },
      { k: 'Obras hidráulicas afectadas', t: 'multi', op: ['Muros', 'Diques', 'Alcantarillas', 'Puentes'] },
      { k: 'Sedimento depositado', t: 'lista', op: ['Sí', 'No'] }
    ] },
  { tipos: ['DFH', 'EHD', 'EXH'], esp: 'Hidrólogo/a o agrónomo/a',
    causas: ['Déficit de precipitación', 'Exceso de precipitación', 'Uso intensivo del agua', 'Pérdida de cobertura vegetal', 'Prácticas agrícolas'],
    v: [
      { k: 'Superficie afectada', t: 'num', u: 'ha' },
      { k: 'Uso del suelo', t: 'lista', op: ['Cultivo', 'Pasto', 'Bosque', 'Otro'] },
      { k: 'Cultivo principal', t: 'texto' },
      { k: 'Fuente de agua afectada', t: 'lista', op: ['Vertiente', 'Pozo', 'Río', 'Reservorio'], solo: ['DFH'] },
      { k: 'Estado de la fuente de agua', t: 'lista', op: ['Seca', 'Caudal disminuido', 'Normal'], solo: ['DFH'] },
      { k: 'Tipo de erosión', t: 'lista', op: ['Laminar', 'Surcos', 'Cárcavas'], solo: ['EHD'] },
      { k: 'Profundidad de cárcavas', t: 'num', u: 'm', solo: ['EHD'] }
    ] },
  { tipos: ['LLI'], esp: 'Hidrólogo/a',
    causas: ['Sistema de baja presión', 'Lluvia convectiva', 'Temporada lluviosa', 'Evento El Niño'],
    v: [
      { k: 'Duración de la lluvia', t: 'num', u: 'h' },
      { k: 'Lluvia medida en pluviómetro del sitio', t: 'num', u: 'mm' },
      { k: 'Efectos inmediatos', t: 'multi', op: ['Escorrentía en calles', 'Colapso de alcantarillado', 'Arrastre de material', 'Anegamiento'] }
    ] },
  { tipos: ['GRA'], esp: 'Técnico/a de campo',
    causas: ['Tormenta convectiva'],
    v: [
      { k: 'Diámetro máximo del granizo', t: 'num', u: 'mm' },
      { k: 'Espesor acumulado', t: 'num', u: 'cm' },
      { k: 'Duración', t: 'num', u: 'min' }
    ] },
  { tipos: ['HEL'], esp: 'Agrónomo/a',
    causas: ['Noche despejada', 'Ingreso de aire frío'],
    v: [
      { k: 'Temperatura mínima medida', t: 'num', u: '°C' },
      { k: 'Cultivo afectado', t: 'texto' },
      { k: 'Superficie afectada', t: 'num', u: 'ha' },
      { k: 'Estado fenológico del cultivo', t: 'lista', op: ['Siembra', 'Desarrollo', 'Floración', 'Cosecha'] }
    ] },
  { tipos: ['VDV', 'TOR', 'TRM'], esp: 'Técnico/a de campo',
    causas: ['Tormenta convectiva', 'Frente de viento', 'Viento local'],
    v: [
      { k: 'Efecto más fuerte observado', t: 'lista', op: ['Ramas caídas', 'Árboles caídos', 'Techos levantados', 'Estructuras derribadas'] },
      { k: 'Dirección de avance', t: 'lista', op: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] },
      { k: 'Ancho de la franja de daños', t: 'num', u: 'm' },
      { k: 'Longitud de la franja de daños', t: 'num', u: 'm' },
      { k: 'Duración', t: 'num', u: 'min' }
    ] },
  { tipos: ['TOE'], esp: 'Técnico/a de campo',
    causas: ['Tormenta convectiva'],
    v: [
      { k: 'Cayó un rayo en el sitio', t: 'lista', op: ['Sí', 'No', 'No se pudo verificar'] },
      { k: 'Elementos impactados por el rayo', t: 'multi', op: ['Personas', 'Animales', 'Vivienda', 'Red eléctrica', 'Árbol'] }
    ] },
  { tipos: ['SEQ'], esp: 'Hidrólogo/a o agrónomo/a',
    causas: ['Déficit de precipitación prolongado', 'Evento El Niño', 'Uso intensivo del agua'],
    v: [
      { k: 'Fuentes de agua', t: 'lista', op: ['Secas', 'Con caudal disminuido', 'Normales'] },
      { k: 'Cultivos afectados', t: 'texto' },
      { k: 'Superficie afectada', t: 'num', u: 'ha' },
      { k: 'Animales afectados', t: 'num', u: 'cabezas' },
      { k: 'Racionamiento de agua', t: 'lista', op: ['Sí', 'No'] }
    ] },
  { tipos: ['OCA', 'OFR', 'NEV', 'EEO'], esp: 'Técnico/a de campo',
    causas: ['Masa de aire caliente', 'Masa de aire frío', 'Viento sostenido', 'Suelo desprotegido'],
    v: [
      { k: 'Temperatura medida', t: 'num', u: '°C', solo: ['OCA', 'OFR', 'NEV'] },
      { k: 'Espesor de nieve', t: 'num', u: 'cm', solo: ['NEV'] },
      { k: 'Efectos observados', t: 'multi', op: ['Salud de las personas', 'Cultivos', 'Animales', 'Suelo'] }
    ] },
  { tipos: ['OLJ'], esp: 'Técnico/a de campo',
    causas: ['Oleaje de fondo', 'Aguaje o pleamar', 'Vientos fuertes en el mar', 'Evento El Niño'],
    v: [
      { k: 'Altura de ola estimada', t: 'num', u: 'm' },
      { k: 'Período estimado', t: 'num', u: 's' },
      { k: 'Dirección predominante', t: 'lista', op: ['N', 'NO', 'O', 'SO', 'S'] },
      { k: 'Coincidió con aguaje o pleamar', t: 'lista', op: ['Sí', 'No', 'No se sabe'] },
      { k: 'Alcance del agua', t: 'lista', op: ['Playa', 'Malecón o muro', 'Vía', 'Viviendas'] },
      { k: 'Penetración tierra adentro', t: 'num', u: 'm' },
      { k: 'Erosión o socavación de muros', t: 'lista', op: ['Sí', 'No'] },
      { k: 'Embarcaciones afectadas', t: 'num', u: 'unidades' }
    ] },
  { tipos: ['TSU'], esp: 'Técnico/a de campo',
    causas: ['Sismo', 'Erupción volcánica', 'Deslizamiento submarino'],
    v: [
      { k: 'Hora de llegada de la primera ola', t: 'texto' },
      { k: 'Altura máxima de la marca del agua', t: 'num', u: 'm' },
      { k: 'Distancia de inundación tierra adentro', t: 'num', u: 'm' }
    ] },
  { tipos: ['RES', 'RDM'], esp: 'Técnico/a de campo',
    causas: ['Oleaje', 'Morfología de la playa', 'Cambio de marea'],
    v: [
      { k: 'Playa o sitio', t: 'texto' },
      { k: 'Señalización de peligro', t: 'lista', op: ['Sí', 'No'] }
    ] },
  { tipos: ['ECO'], esp: 'Geólogo/a',
    causas: ['Oleaje', 'Aguaje o pleamar', 'Extracción de material', 'Obras costeras'],
    v: [
      { k: 'Longitud de costa afectada', t: 'num', u: 'm' },
      { k: 'Retroceso de la línea de costa', t: 'num', u: 'm' },
      { k: 'Altura del acantilado o talud', t: 'num', u: 'm' },
      { k: 'Estructuras en riesgo', t: 'texto' }
    ] },
  { tipos: ['SIS'], esp: 'Ingeniero/a civil',
    causas: ['Falla geológica', 'Subducción', 'Actividad volcánica'],
    v: [
      { k: 'Hora del sismo', t: 'texto' },
      { k: 'Intensidad EMS-98 en el sitio', t: 'lista', op: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] },
      { k: 'Grado de daño predominante EMS-98', t: 'lista', op: ['1', '2', '3', '4', '5'] },
      { k: 'Tipología más afectada', t: 'lista', op: ['Adobe o tapial', 'Mampostería no confinada', 'Mampostería confinada', 'Hormigón armado', 'Madera', 'Acero'] },
      { k: 'Efectos en el terreno', t: 'multi', op: ['Grietas', 'Licuación', 'Deslizamientos'] }
    ] },
  { tipos: ['ERV'], esp: 'Geólogo/a',
    causas: ['Actividad eruptiva'],
    v: [
      { k: 'Espesor de ceniza sobre superficie plana', t: 'num', u: 'mm' },
      { k: 'Carga de ceniza', t: 'num', u: 'g/m²' },
      { k: 'Granulometría de la ceniza', t: 'lista', op: ['Ceniza fina', 'Ceniza gruesa', 'Lapilli'] },
      { k: 'Color de la ceniza', t: 'texto' },
      { k: 'Inicio y fin de la caída', t: 'texto' },
      { k: 'Cauce del lahar', t: 'texto' },
      { k: 'Ancho del flujo', t: 'num', u: 'm' },
      { k: 'Altura del flujo', t: 'num', u: 'm' },
      { k: 'Velocidad estimada del flujo', t: 'num', u: 'm/s' },
      { k: 'Distancia al volcán', t: 'num', u: 'km' }
    ] },
  { tipos: ['EFC', 'PLG', 'EPD', 'PDM', 'EPZ', 'ZOO'], esp: 'Técnico/a de campo',
    causas: ['Condiciones climáticas', 'Movilización de animales o productos', 'Agua o alimentos contaminados', 'No determinada'],
    v: [
      { k: 'Plaga o enfermedad identificada', t: 'texto' },
      { k: 'Cultivo o especie afectada', t: 'texto' },
      { k: 'Superficie afectada', t: 'num', u: 'ha' },
      { k: 'Animales afectados', t: 'num', u: 'cabezas' }
    ] },
  { tipos: ['CDM', 'TRS'], esp: 'Técnico/a de campo', causas: ['Fenómeno espacial'],
    v: [
      { k: 'Diámetro del cráter', t: 'num', u: 'm', solo: ['CDM'] },
      { k: 'Sistemas afectados', t: 'multi', op: ['GPS', 'Radio', 'Telecomunicaciones', 'Red eléctrica'], solo: ['TRS'] }
    ] },
  { tipos: ['COS', 'CMH', 'DEM'], esp: 'Técnico/a de campo', causas: ['Conflicto social', 'Movilidad humana', 'Evento masivo'],
    v: [
      { k: 'Personas involucradas', t: 'num', u: 'personas' },
      { k: 'Vías bloqueadas', t: 'texto' },
      { k: 'Duración', t: 'num', u: 'h' }
    ] },
  { tipos: ['CQM', 'CRL', 'CRD', 'DGA', 'DGS', 'DTF', 'SLA', 'SLS'], esp: 'Técnico/a de campo',
    causas: ['Derrame', 'Fuga', 'Relave', 'Descarga', 'Uso inadecuado del suelo o del agua'],
    v: [
      { k: 'Medio afectado', t: 'multi', op: ['Agua', 'Suelo', 'Aire'] },
      { k: 'Sustancia o número ONU', t: 'texto' },
      { k: 'Cuerpo de agua afectado', t: 'texto' },
      { k: 'Extensión estimada', t: 'num', u: 'ha' },
      { k: 'Mortandad de peces o animales', t: 'lista', op: ['Sí', 'No'] }
    ] },
  { tipos: ['INF', 'ITF'], esp: 'Especialista en incendios forestales',
    causas: ['Quema agrícola', 'Quema de basura', 'Provocado', 'Rayo', 'Causa desconocida'],
    v: [
      { k: 'Estado del incendio', t: 'lista', op: ['Activo', 'Controlado', 'Liquidado'] },
      { k: 'Superficie quemada', t: 'num', u: 'ha' },
      { k: 'Cobertura afectada', t: 'multi', op: ['Bosque nativo', 'Plantación', 'Páramo o pajonal', 'Pastizal', 'Matorral', 'Cultivo'] },
      { k: 'Tipo de fuego', t: 'lista', op: ['Superficial', 'De copas', 'Subterráneo'] },
      { k: 'Velocidad de propagación', t: 'lista', op: ['Lenta', 'Moderada', 'Rápida'] },
      { k: 'Longitud de llama', t: 'num', u: 'm' },
      { k: 'Frentes activos', t: 'num', u: 'frentes' },
      { k: 'Dirección de avance', t: 'lista', op: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] },
      { k: 'Pendiente del terreno', t: 'num', u: '°' },
      { k: 'Amenaza a viviendas', t: 'lista', op: ['Sí', 'No'] }
    ] },
  { tipos: ['INE', 'IID', 'IRS'], esp: 'Ingeniero/a civil',
    causas: ['Cortocircuito', 'Fuga de gas', 'Material inflamable', 'Provocado', 'Causa desconocida'],
    v: [
      { k: 'Estado del incendio', t: 'lista', op: ['Activo', 'Controlado', 'Liquidado'] },
      { k: 'Uso de la edificación', t: 'texto' },
      { k: 'Sistema constructivo', t: 'lista', op: ['Hormigón armado', 'Mixto', 'Madera', 'Otro'] },
      { k: 'Número de pisos', t: 'num', u: 'pisos' },
      { k: 'Materiales peligrosos', t: 'lista', op: ['Sí', 'No', 'No se sabe'] },
      { k: 'Daño estructural', t: 'lista', op: ['Leve', 'Moderado', 'Severo'] }
    ] },
  { tipos: ['ACA', 'AMA', 'NAT', 'ACM', 'AMT', 'DEE', 'ITM'], esp: 'Técnico/a de campo',
    causas: ['Falla humana', 'Falla mecánica', 'Condiciones climáticas', 'Evento natural', 'Causa desconocida'],
    v: [
      { k: 'Medio involucrado', t: 'texto' },
      { k: 'Número de ocupantes', t: 'num', u: 'personas' },
      { k: 'Materiales peligrosos', t: 'lista', op: ['Sí', 'No', 'No se sabe'] },
      { k: 'Número ONU', t: 'texto', si: ['Materiales peligrosos', 'Sí'] },
      { k: 'Personas atrapadas', t: 'lista', op: ['Sí', 'No', 'No se sabe'] }
    ] },
  { tipos: ['ATB', 'ATN', 'ATQ', 'ATR', 'ATC'], esp: 'Técnico/a de campo', causas: ['Acción intencional'],
    v: [] },
  { tipos: ['COI', 'EXP'], esp: 'Ingeniero/a civil',
    causas: ['Sismo', 'Movimiento en masa', 'Inundación', 'Falla estructural', 'Sobrecarga', 'Explosión', 'Causa desconocida'],
    v: [
      { k: 'Infraestructura', t: 'lista', op: ['Vivienda', 'Edificio público', 'Puente', 'Muro', 'Vía', 'Sistema de agua', 'Otra'] },
      { k: 'Sistema constructivo', t: 'lista', op: ['Adobe o tapial', 'Mampostería no confinada', 'Mampostería confinada', 'Hormigón armado', 'Madera', 'Acero'] },
      { k: 'Número de pisos', t: 'num', u: 'pisos' },
      { k: 'Colapso', t: 'lista', op: ['Parcial', 'Total', 'Sin colapso'] },
      { k: 'Nivel de daño', t: 'lista', op: ['Leve', 'Moderado', 'Severo'] },
      { k: 'Habitabilidad', t: 'lista', op: ['Habitable', 'Uso restringido', 'No habitable'] },
      { k: 'Personas atrapadas', t: 'lista', op: ['Sí', 'No', 'No se sabe'] },
      { k: 'Radio de daños', t: 'num', u: 'm', solo: ['EXP'] }
    ] },
  { tipos: ['FSE'], esp: 'Técnico/a de campo', causas: ['Falla técnica', 'Evento natural', 'Sobrecarga del sistema', 'Causa desconocida'],
    v: [
      { k: 'Sectores sin servicio', t: 'texto' },
      { k: 'Hora de inicio del corte', t: 'texto' },
      { k: 'Infraestructura dañada', t: 'texto' }
    ] }
];

var Variables = (function () {
  var porTipo = {};
  VARIABLES_TECNICAS.forEach(function (g) { g.tipos.forEach(function (id) { porTipo[id] = g; }); });
  function grupo(tipo) { var t = Eventos.porNombre(tipo); return t ? porTipo[t.id] || null : null; }
  return {
    grupo: grupo,
    // Variables que aplican al tipo, según 'solo'; 'si' se evalúa con los valores actuales
    de: function (tipo, valores) {
      var g = grupo(tipo), t = Eventos.porNombre(tipo); if (!g) return [];
      valores = valores || {};
      return g.v.filter(function (x) {
        if (x.solo && x.solo.indexOf(t.id) < 0) return false;
        if (x.si && valores[x.si[0]] !== x.si[1]) return false;
        return true;
      });
    },
    causas: function (tipo) { var g = grupo(tipo); return (g ? g.causas : []).concat(['No determinada']); },
    especialista: function (tipo) { var g = grupo(tipo); return g ? g.esp : ''; },
    // Texto de un valor con su unidad, para el reporte
    texto: function (x, val) {
      if (val === '' || val == null) return '';
      if (Array.isArray(val)) return val.join(', ');
      return x.t === 'num' ? String(val).replace('.', ',') + ' ' + x.u : String(val);
    }
  };
})();
