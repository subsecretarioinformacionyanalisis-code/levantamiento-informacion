/* Reportes en PDF generados en el teléfono, sin conexión (jsPDF, cargado solo cuando se usa).
   - ficha(d): reporte de un evento o de una ficha, con croquis de la afectación y fotos.
   - resumen(d): reporte de varios eventos (administrador), con indicadores y tablas.
   Fuente Helvetica (admite tildes, ñ y ¿). Medidas en milímetros, A4 vertical. */
var ReportePDF = (function () {
  var AZUL = [1, 50, 84], ORO = [252, 179, 0], ROJO = [214, 40, 40], GRIS = [91, 101, 115], LINEA = [184, 192, 204];
  var M = 14, ANCHO = 210, ALTO = 297, UTIL = ANCHO - 2 * M;
  var cargando = null, logo = null;

  function cargarLib() {
    if (window.jspdf) return Promise.resolve();
    if (cargando) return cargando;
    cargando = new Promise(function (ok, mal) {
      var s = document.createElement('script'); s.src = 'vendor/jspdf/jspdf.umd.min.js';
      s.onload = function () { ok(); }; s.onerror = function () { cargando = null; mal(new Error('No se pudo cargar el generador de PDF')); };
      document.head.appendChild(s);
    });
    return cargando;
  }
  function imagenADatos(src, max, calidad) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        ok({ datos: c.toDataURL('image/jpeg', calidad || 0.8), w: c.width, h: c.height });
      };
      img.onerror = function () { ok(null); };
      img.src = src;
    });
  }
  function cargarLogo() { return logo ? Promise.resolve(logo) : imagenADatos('img/logo-sngr.png', 900, 0.92).then(function (x) { logo = x; return x; }); }
  function blobADatos(blob) { var u = URL.createObjectURL(blob); return imagenADatos(u, 1100, 0.72).then(function (x) { URL.revokeObjectURL(u); return x; }); }

  // ---------- Utilidades de página ----------
  function Hoja(titulo, subtitulo) {
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var h = { doc: doc, y: M };
    h.cabecera = function () {
      if (logo) { var w = 46, alto = w * logo.h / logo.w; doc.addImage(logo.datos, 'JPEG', M, M - 2, w, alto); }
      doc.setTextColor.apply(doc, AZUL); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
      var t = doc.splitTextToSize(titulo, UTIL - 52); doc.text(t, M + 52, M + 3);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(40, 40, 40);
      doc.text(doc.splitTextToSize(subtitulo, UTIL - 52), M + 52, M + 3 + t.length * 5.5);
      h.y = M + 18;
      doc.setDrawColor.apply(doc, ORO); doc.setLineWidth(0.9); doc.line(M, h.y, ANCHO - M, h.y);
      h.y += 6;
    };
    h.espacio = function (n) { if (h.y + n > ALTO - 16) { doc.addPage(); h.y = M; return true; } return false; };
    h.seccion = function (t) {
      h.y += 4;
      h.espacio(14);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor.apply(doc, AZUL); doc.text(t, M, h.y);
      h.y += 2; doc.setDrawColor.apply(doc, AZUL); doc.setLineWidth(0.3); doc.line(M, h.y, ANCHO - M, h.y); h.y += 5;
    };
    h.parrafo = function (t, tam, color) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(tam || 9.5); doc.setTextColor.apply(doc, color || [30, 30, 30]);
      doc.splitTextToSize(String(t), UTIL).forEach(function (l) { h.espacio(5); doc.text(l, M, h.y); h.y += (tam || 9.5) * 0.45; });
      h.y += 1.5;
    };
    // Tabla con encabezado azul que se repite al cambiar de página
    h.tabla = function (cols, filas, opc) {
      opc = opc || {};
      var tam = opc.tam || 8.5, lh = tam * 0.42, pad = 1.6;
      var total = cols.reduce(function (s, c) { return s + c.w; }, 0), k = UTIL / total;
      var anchos = cols.map(function (c) { return c.w * k; });
      function fila(celdas, cab) {
        doc.setFont('helvetica', cab ? 'bold' : 'normal'); doc.setFontSize(tam);
        var lineas = celdas.map(function (c, i) { return doc.splitTextToSize(c == null || c === '' ? (cab ? '' : '-') : String(c), anchos[i] - 2 * pad); });
        var alto = Math.max.apply(null, lineas.map(function (l) { return l.length; })) * lh + 2 * pad + 0.8;
        if (h.espacio(alto) && !cab && cols.some(function (c) { return c.t; })) fila(cols.map(function (c) { return c.t; }), true);
        var x = M;
        lineas.forEach(function (l, i) {
          if (cab) { doc.setFillColor.apply(doc, AZUL); doc.rect(x, h.y, anchos[i], alto, 'F'); doc.setTextColor(255, 255, 255); }
          else { doc.setTextColor(30, 30, 30); if (opc.clave && i === 0) { doc.setFillColor(244, 246, 249); doc.rect(x, h.y, anchos[i], alto, 'F'); doc.setFont('helvetica', 'bold'); } else doc.setFont('helvetica', 'normal'); }
          doc.setDrawColor.apply(doc, LINEA); doc.setLineWidth(0.2); doc.rect(x, h.y, anchos[i], alto);
          doc.text(l, x + pad, h.y + pad + lh * 0.85);
          x += anchos[i];
        });
        h.y += alto;
      }
      if (cols.some(function (c) { return c.t; })) fila(cols.map(function (c) { return c.t; }), true);
      filas.forEach(function (f) { fila(f, false); });
      h.y += 4;
    };
    h.pie = function (texto) {
      var n = doc.internal.getNumberOfPages();
      for (var i = 1; i <= n; i++) {
        doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, GRIS);
        doc.setDrawColor.apply(doc, LINEA); doc.setLineWidth(0.2); doc.line(M, ALTO - 11, ANCHO - M, ALTO - 11);
        doc.text(texto, M, ALTO - 7); doc.text('Página ' + i + ' de ' + n, ANCHO - M, ALTO - 7, { align: 'right' });
      }
    };
    return h;
  }
  function ahoraTexto() { var d = new Date(Date.now() - 5 * 3600e3).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) + ' ' + d.slice(11, 16); }

  // ---------- Croquis: dibujo a escala del sitio y de la afectación, sin mapa de fondo ----------
  function croquis(h, d) {
    var doc = h.doc, W = UTIL, H = 92;
    h.espacio(H + 16);
    // Con mapa de fondo: la imagen ya trae el mapa base, el sitio, la afectación, la escala y el norte
    if (d.mapa) {
      var alto = W * d.mapa.h / d.mapa.w;
      doc.addImage(d.mapa.datos, 'JPEG', M, h.y, W, alto);
      doc.setDrawColor.apply(doc, LINEA); doc.setLineWidth(0.3); doc.rect(M, h.y, W, alto);
      h.y += alto + 4;
      leyenda(h);
      h.parrafo('Mapa base de la SNGR elaborado con datos de OpenStreetMap (© colaboradores de OpenStreetMap). Coordenadas WGS84.', 7.5, GRIS);
      return;
    }
    var lat0 = d.lat, lon0 = d.lon, cosl = Math.cos(lat0 * Math.PI / 180);
    var xy = function (c) { return [(c[0] - lon0) * cosl * 111320, (c[1] - lat0) * 110540]; };
    var todos = [[0, 0]];
    d.geoms.forEach(function (g) { coords(g.geojson).forEach(function (c) { todos.push(xy(c)); }); });
    var x0 = Math.min.apply(null, todos.map(function (p) { return p[0]; })), x1 = Math.max.apply(null, todos.map(function (p) { return p[0]; }));
    var y0 = Math.min.apply(null, todos.map(function (p) { return p[1]; })), y1 = Math.max.apply(null, todos.map(function (p) { return p[1]; }));
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ex = Math.max(x1 - x0, 80) * 1.25, ey = Math.max(y1 - y0, 80) * 1.25;
    var esc = Math.min(W / ex, H / ey); // mm por metro
    var bx = M, by = h.y;
    var P = function (c) { var p = xy(c); return [bx + W / 2 + (p[0] - cx) * esc, by + H / 2 - (p[1] - cy) * esc]; };
    doc.setFillColor(250, 251, 252); doc.setDrawColor.apply(doc, LINEA); doc.setLineWidth(0.3); doc.rect(bx, by, W, H, 'FD');
    function trazo(pts, cerrar, estilo) {
      if (pts.length < 2) return;
      var d0 = pts[0], rel = [];
      for (var i = 1; i < pts.length; i++) rel.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
      doc.lines(rel, d0[0], d0[1], [1, 1], estilo, cerrar);
    }
    d.geoms.forEach(function (g) {
      var t = g.tipo, gj = g.geojson;
      doc.setLineDashPattern([], 0);
      if (gj.type === 'Polygon') {
        doc.setFillColor(198, 217, 236); doc.setDrawColor.apply(doc, AZUL); doc.setLineWidth(0.6);
        trazo(gj.coordinates[0].map(P), true, 'FD');
      } else if (gj.type === 'LineString') {
        doc.setDrawColor.apply(doc, t === 'Cauce desbordado' ? [31, 119, 180] : AZUL); doc.setLineWidth(1.1);
        if (t === 'Cauce desbordado') doc.setLineDashPattern([2.5, 1.5], 0);
        if (t === 'Otra línea') doc.setLineDashPattern([0.8, 1], 0);
        trazo(gj.coordinates.map(P), false, 'S');
        doc.setLineDashPattern([], 0);
      } else if (gj.type === 'Point') {
        var p = P(gj.coordinates); doc.setFillColor.apply(doc, AZUL);
        doc.triangle(p[0] - 1.8, p[1], p[0], p[1] - 1.8, p[0] + 1.8, p[1], 'F'); doc.triangle(p[0] - 1.8, p[1], p[0], p[1] + 1.8, p[0] + 1.8, p[1], 'F');
      }
    });
    // Sitio del evento
    var s = P([lon0, lat0]);
    doc.setFillColor.apply(doc, ROJO); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.6); doc.circle(s[0], s[1], 2.2, 'FD');
    doc.setFillColor(255, 255, 255); doc.circle(s[0], s[1], 0.8, 'F');
    // Norte y escala
    doc.setTextColor.apply(doc, AZUL); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    doc.setFillColor.apply(doc, AZUL); doc.triangle(bx + W - 8, by + 4, bx + W - 10, by + 10, bx + W - 6, by + 10, 'F'); doc.text('N', bx + W - 8, by + 14, { align: 'center' });
    var opciones = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000], largo = opciones[0];
    opciones.forEach(function (o) { if (o * esc <= W / 4) largo = o; });
    var lx = bx + 6, ly = by + H - 6;
    doc.setDrawColor(30, 30, 30); doc.setLineWidth(0.6); doc.line(lx, ly, lx + largo * esc, ly); doc.line(lx, ly - 1.5, lx, ly + 0.5); doc.line(lx + largo * esc, ly - 1.5, lx + largo * esc, ly + 0.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(30, 30, 30);
    doc.text(largo >= 1000 ? (largo / 1000) + ' km' : largo + ' m', lx + largo * esc / 2, ly - 2, { align: 'center' });
    h.y = by + H + 4;
    leyenda(h);
    h.parrafo('Croquis a escala dibujado con las coordenadas registradas (WGS84). No incluye mapa de fondo porque el mapa de esta zona no está descargado en el teléfono y no había señal; para ubicarlo sobre cartografía use las capas SHP.', 7.5, GRIS);
  }
  function leyenda(h) {
    var doc = h.doc;
    doc.setFontSize(8); var x = M;
    var item = function (dib, txt) { dib(x, h.y); doc.setTextColor(30, 30, 30); doc.text(txt, x + 7, h.y + 1); x += 9 + doc.getTextWidth(txt); };
    item(function (a, b) { doc.setFillColor.apply(doc, ROJO); doc.circle(a + 2, b, 1.6, 'F'); }, 'Sitio del evento');
    item(function (a, b) { doc.setFillColor(198, 217, 236); doc.setDrawColor.apply(doc, AZUL); doc.setLineWidth(0.5); doc.rect(a, b - 1.5, 5, 3, 'FD'); }, 'Área afectada');
    item(function (a, b) { doc.setDrawColor.apply(doc, AZUL); doc.setLineWidth(1); doc.line(a, b, a + 5, b); }, 'Vía afectada');
    item(function (a, b) { doc.setDrawColor(31, 119, 180); doc.setLineWidth(1); doc.setLineDashPattern([1.5, 1], 0); doc.line(a, b, a + 5, b); doc.setLineDashPattern([], 0); }, 'Cauce desbordado');
    item(function (a, b) { doc.setFillColor.apply(doc, AZUL); doc.triangle(a + 1, b, a + 2.5, b - 1.5, a + 4, b, 'F'); doc.triangle(a + 1, b, a + 2.5, b + 1.5, a + 4, b, 'F'); }, 'Punto crítico');
    h.y += 5;
  }
  function coords(gj) { return gj.type === 'Polygon' ? gj.coordinates[0] : gj.type === 'LineString' ? gj.coordinates : [gj.coordinates]; }

  // ---------- Reporte de un evento o ficha ----------
  function ficha(d) {
    return cargarLib().then(cargarLogo).then(function () {
      return Promise.all((d.fotos || []).slice(0, 8).map(function (f) { return blobADatos(f.blob).then(function (x) { return x && Object.assign(x, { etiqueta: f.etiqueta }); }); }));
    }).then(function (fotos) {
      var h = Hoja('Ficha de afectación en territorio', (d.evento || d.tipo_evento) + ' · ' + d.id_evento + ' · ' + d.tipo_ficha + '\nGenerado el ' + ahoraTexto() + ' · Levantamiento de información, SNGR' + (d.aviso ? '\n' + d.aviso : ''));
      h.cabecera();
      h.seccion('Ubicación');
      h.tabla([{ w: 34 }, { w: 66 }], [
        ['Provincia, cantón y parroquia', [d.provincia, d.canton, d.parroquia].filter(Boolean).join(', ') + (d.cod ? ' (código ' + d.cod + ')' : '')],
        ['Sector o barrio', d.sector], ['Coordenadas (WGS84)', d.lat.toFixed(6) + ', ' + d.lon.toFixed(6) + (d.metodo ? ' · ' + (d.metodo === 'GPS' ? 'GPS' + (d.precision ? ' ' + Math.round(d.precision) + ' m' : '') : 'marcado en el mapa') : '')],
        ['Fecha de observación', d.fecha], ['Técnico', d.tecnico]
      ], { clave: true });
      h.seccion('Mapa de la afectación');
      croquis(h, d);
      h.seccion('Evento');
      var ev = [['Fenómeno causal', d.fenomeno || ''], ['Evento adverso', d.evento || d.tipo_evento], ['Estado del evento', d.v['Estado del Evento']]];
      if (d.v['Origen']) ev.push(['Origen', d.v['Origen']]);
      if ((typeof Eventos !== 'undefined' && Eventos.conAgua(d.tipo_evento)) || d.v['Nivel del Agua']) ev.push(['Nivel del agua', d.v['Nivel del Agua']], ['Tendencia del agua', d.v['Tendencia del Agua']]);
      ev.push(['Descripción del evento', d.v['Descripción']]);
      h.tabla([{ w: 34 }, { w: 66 }], ev, { clave: true });
      h.seccion('Personas y viviendas');
      h.tabla([{ w: 34 }, { w: 66 }], [['¿Hay personas afectadas?', d.hayP], ['¿Hay viviendas afectadas?', d.hayV], ['Descripción de la afectación', d.v['Descripción de la Afectación']]], { clave: true });
      h.seccion('Servicios e infraestructura');
      var inf = d.v['Hay Infraestructura Esencial Afectada'] || '';
      if (inf === 'Sí') inf += ': ' + (d.v['Infraestructura Esencial Afectada'] || []).join(', ') + (d.v['Otra Infraestructura Afectada'] ? ' (' + d.v['Otra Infraestructura Afectada'] + ')' : '');
      h.tabla([{ w: 34 }, { w: 66 }], [['Agua potable', d.v['Agua Potable']], ['Alcantarillado o pozos sépticos', d.v['Alcantarillado o Pozos Sépticos']], ['Energía eléctrica', d.v['Energía Eléctrica']],
        ['Telefonía e internet', d.v['Telefonía e Internet']], ['Vía de acceso al sitio', d.v['Vía de Acceso']], ['Infraestructura esencial afectada', inf]], { clave: true });
      h.seccion('Necesidades inmediatas');
      h.parrafo((d.v['Necesidades Inmediatas'] || []).join(', ') || 'Sin dato');
      h.seccion('Elementos dibujados');
      if (d.geoms.length) h.tabla([{ t: 'Elemento', w: 30 }, { t: 'Detalle', w: 26 }, { t: 'Medida', w: 22 }, { t: 'Nota', w: 40 }], d.geoms.map(function (g) { return [g.nombre, g.detalle, g.medida, g.nota]; }));
      else h.parrafo('Solo el punto del sitio.');
      fotos = fotos.filter(Boolean);
      if (fotos.length) {
        h.seccion('Fotos (' + fotos.length + ')');
        var col = 0, ancho = (UTIL - 6) / 2, filaAlto = 0;
        fotos.forEach(function (f) {
          var alto = Math.min(70, ancho * f.h / f.w), w = alto * f.w / f.h;
          if (col === 0 && h.espacio(alto + 8)) filaAlto = 0;
          var x = M + col * (ancho + 6);
          h.doc.addImage(f.datos, 'JPEG', x, h.y, w, alto);
          h.doc.setFontSize(7.5); h.doc.setTextColor.apply(h.doc, GRIS); h.doc.text(f.etiqueta || 'Foto', x, h.y + alto + 3.5);
          filaAlto = Math.max(filaAlto, alto + 7);
          if (col === 1) { h.y += filaAlto; filaAlto = 0; }
          col = 1 - col;
        });
        if (col === 1) h.y += filaAlto;
      }
      h.pie('Levantamiento de información, SNGR · ' + d.id_evento + ' · Información levantada en territorio, sujeta a verificación');
      return h.doc.output('blob');
    });
  }

  // ---------- Reporte inicial de un evento (línea gráfica institucional) ----------
  var R = { NAVY: [47, 51, 143], AZUL: [46, 116, 181], CELESTE: [156, 194, 229], CLARO: [222, 234, 246], NARANJA: [240, 78, 47], ROJO: [192, 0, 0], TINTA: [0, 0, 0], GRIS: [100, 100, 100] };
  var X0 = 20, XW = 170, Y0 = 42, YMAX = 258;
  var encabezado = null, pie = null;
  function cargarImagenesInst() {
    var png = function (src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); ok({ datos: c.toDataURL('image/png'), w: i.width, h: i.height }); }; i.onerror = function () { ok(null); }; i.src = src; }); };
    if (encabezado && pie) return Promise.resolve();
    return Promise.all([png('img/reporte-encabezado.png'), png('img/reporte-pie.png')]).then(function (r) { encabezado = r[0]; pie = r[1]; });
  }
  var MENORES = ['de', 'del', 'la', 'las', 'los', 'y', 'el', 'en'];
  function titulo(t) { return String(t || '').toLowerCase().split(' ').map(function (w, i) { return i && MENORES.indexOf(w) >= 0 ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
  function coma(n, d) { return Number(n).toFixed(d).replace('.', ','); }
  function lineas(t) { return String(t || '').split(/\n+/).map(function (x) { return x.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim(); }).filter(String); }
  function nombreEsp(e, d) {
    if (e && typeof e === 'object' && e.nombres) return { n: (e.abreviatura ? e.abreviatura + ' ' : '') + e.nombres + ' ' + e.apellidos, t: e.titulo + ', ' + e.cargo, i: e };
    if (typeof e === 'string' && e) { var k = e.indexOf(','); return k > 0 ? { n: e.slice(0, k), t: e.slice(k + 1).trim() } : { n: e, t: '' }; }
    return { n: d.tecnico || 'Sin especialista registrado', t: '' };
  }

  function PaginaInst() {
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var h = { doc: doc, y: Y0 };
    h.nueva = function () { doc.addPage(); h.y = Y0; };
    h.espacio = function (n) { if (h.y + n > YMAX) { h.nueva(); return true; } return false; };
    h.fuente = function (tam, neg, color) { doc.setFont('helvetica', neg ? 'bold' : 'normal'); doc.setFontSize(tam); doc.setTextColor.apply(doc, color || R.TINTA); };
    // Párrafo justificado que continúa en la página siguiente si hace falta
    h.parrafo = function (t, opc) {
      opc = opc || {}; var tam = opc.tam || 9.5, x = opc.x || X0, w = opc.w || XW, lh = tam * 0.43;
      h.fuente(tam, opc.neg, opc.color);
      var ls = doc.splitTextToSize(String(t), w);
      ls.forEach(function (l, k) {
        h.espacio(lh + 1);
        doc.text(l, x, h.y + lh * 0.8, k < ls.length - 1 && !opc.izq ? { align: 'justify', maxWidth: w } : {});
        h.y += lh;
      });
      h.y += opc.despues == null ? 1.6 : opc.despues;
    };
    h.seccion = function (t) {
      h.y += 3; h.espacio(16);
      h.fuente(11, true, R.AZUL); doc.text(t, X0, h.y + 4); h.y += 8;
    };
    // Tabla de clave y valor con la clave en celeste, como el modelo
    h.claveValor = function (filas, opc) {
      opc = opc || {}; var x = opc.x || X0, w = opc.w || XW, wk = opc.wk || w * 0.36, tam = opc.tam || 9, lh = tam * 0.42, pad = 1.5;
      filas.forEach(function (f, k) {
        h.fuente(tam, true); var lk = doc.splitTextToSize(String(f[0]), wk - 2 * pad);
        h.fuente(tam, false); var lv = doc.splitTextToSize(f[1] === '' || f[1] == null ? 'Sin dato' : String(f[1]), w - wk - 2 * pad);
        var alto = Math.max(lk.length, lv.length) * lh + 2 * pad + 0.6;
        h.espacio(alto);
        doc.setDrawColor.apply(doc, R.AZUL); doc.setLineWidth(0.25);
        doc.setFillColor.apply(doc, R.CELESTE); doc.rect(x, h.y, wk, alto, 'FD');
        if (k % 2) { doc.setFillColor.apply(doc, R.CLARO); doc.rect(x + wk, h.y, w - wk, alto, 'FD'); } else doc.rect(x + wk, h.y, w - wk, alto);
        h.fuente(tam, true); doc.text(lk, x + pad, h.y + pad + lh * 0.82);
        h.fuente(tam, false, f[1] === '' || f[1] == null ? R.GRIS : R.TINTA); doc.text(lv, x + wk + pad, h.y + pad + lh * 0.82);
        h.y += alto;
      });
      h.y += 2;
    };
    // Tabla con fila de encabezado azul
    h.tabla = function (cols, filas, opc) {
      opc = opc || {}; var tam = opc.tam || 8.8, lh = tam * 0.42, pad = 1.5;
      var tot = cols.reduce(function (a, c) { return a + c.w; }, 0), anchos = cols.map(function (c) { return c.w * XW / tot; });
      function fila(celdas, cab, k) {
        h.fuente(tam, cab || false);
        var ls = celdas.map(function (c, i) { return doc.splitTextToSize(c == null || c === '' ? '' : String(c), anchos[i] - 2 * pad); });
        var alto = Math.max.apply(null, ls.map(function (l) { return Math.max(1, l.length); })) * lh + 2 * pad + 0.6;
        if (h.espacio(alto) && !cab) fila(cols.map(function (c) { return c.t; }), true, 0);
        var x = X0;
        ls.forEach(function (l, i) {
          doc.setDrawColor.apply(doc, R.AZUL); doc.setLineWidth(0.25);
          if (cab) { doc.setFillColor.apply(doc, R.AZUL); doc.rect(x, h.y, anchos[i], alto, 'FD'); h.fuente(tam, true, [255, 255, 255]); }
          else { if (k % 2) { doc.setFillColor.apply(doc, R.CLARO); doc.rect(x, h.y, anchos[i], alto, 'FD'); } else doc.rect(x, h.y, anchos[i], alto); h.fuente(tam, i === 1 && opc.negSegunda, R.TINTA); }
          doc.text(l, x + pad, h.y + pad + lh * 0.82); x += anchos[i];
        });
        h.y += alto;
      }
      fila(cols.map(function (c) { return c.t; }), true, 0);
      filas.forEach(function (f, k) { fila(f, false, k); });
      h.y += 2;
    };
    h.numerada = function (items) {
      items.forEach(function (t, k) {
        h.fuente(9.5, false); var w = XW - 7, ls = doc.splitTextToSize(t, w), lh = 9.5 * 0.43;
        h.espacio(lh * Math.min(ls.length, 3) + 1);
        doc.text((k + 1) + '.', X0 + 1, h.y + lh * 0.8);
        ls.forEach(function (l, j) { if (j && h.espacio(lh)) {} doc.text(l, X0 + 7, h.y + lh * 0.8, j < ls.length - 1 ? { align: 'justify', maxWidth: w } : {}); h.y += lh; });
        h.y += 1.4;
      });
    };
    // Encabezado, pie y número de página en todas las hojas
    h.cerrar = function (codigo) {
      var n = doc.internal.getNumberOfPages();
      for (var i = 1; i <= n; i++) {
        doc.setPage(i);
        if (encabezado) doc.addImage(encabezado.datos, 'PNG', 0, 6, 210, 210 * encabezado.h / encabezado.w);
        if (pie) doc.addImage(pie.datos, 'PNG', 0, 297 - 4 - 210 * pie.h / pie.w, 210, 210 * pie.h / pie.w);
        h.fuente(7.5, false, R.GRIS); doc.text((codigo ? codigo + ' · ' : '') + 'Página ' + i + ' de ' + n, 190, 263.5, { align: 'right' });
      }
    };
    return h;
  }

  // Croquis sin mapa de fondo dentro de una caja (sin señal y sin mapa descargado)
  function croquisCaja(doc, d, bx, by, W, H) {
    var lat0 = d.lat, lon0 = d.lon, cosl = Math.cos(lat0 * Math.PI / 180);
    var xy = function (c) { return [(c[0] - lon0) * cosl * 111320, (c[1] - lat0) * 110540]; };
    var todos = [[0, 0]];
    d.geoms.forEach(function (g) { coords(g.geojson).forEach(function (c) { todos.push(xy(c)); }); });
    var xs = todos.map(function (p) { return p[0]; }), ys = todos.map(function (p) { return p[1]; });
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var esc = Math.min(W / (Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), 80) * 1.3), H / (Math.max(Math.max.apply(null, ys) - Math.min.apply(null, ys), 80) * 1.3));
    var P = function (c) { var p = xy(c); return [bx + W / 2 + (p[0] - cx) * esc, by + H / 2 - (p[1] - cy) * esc]; };
    doc.setFillColor(250, 251, 252); doc.setDrawColor.apply(doc, R.AZUL); doc.setLineWidth(0.3); doc.rect(bx, by, W, H, 'FD');
    function trazo(pts, cerrar, estilo) { if (pts.length < 2) return; var rel = []; for (var i = 1; i < pts.length; i++) rel.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]); doc.lines(rel, pts[0][0], pts[0][1], [1, 1], estilo, cerrar); }
    d.geoms.forEach(function (g) {
      var gj = g.geojson;
      if (gj.type === 'Polygon') { doc.setFillColor(245, 200, 200); doc.setDrawColor.apply(doc, R.ROJO); doc.setLineWidth(0.5); trazo(gj.coordinates[0].map(P), true, 'FD'); }
      else if (gj.type === 'LineString') { doc.setDrawColor.apply(doc, R.NAVY); doc.setLineWidth(0.9); trazo(gj.coordinates.map(P), false, 'S'); }
      else { var q = P(gj.coordinates); doc.setFillColor.apply(doc, R.NAVY); doc.circle(q[0], q[1], 1.2, 'F'); }
    });
    var s = P([lon0, lat0]); doc.setFillColor(214, 40, 40); doc.circle(s[0], s[1], 1.8, 'F');
    doc.setFontSize(6.5); doc.setTextColor.apply(doc, R.GRIS);
    doc.text(doc.splitTextToSize('Croquis a escala sin mapa de fondo: no había señal ni mapa descargado de la zona.', W - 4), bx + 2, by + H - 6);
  }

  function inicial(d) {
    return cargarLib().then(cargarImagenesInst).then(function () {
      return Promise.all((d.fotos || []).slice(0, 8).map(function (f) { return blobADatos(f.blob).then(function (x) { return x && Object.assign(x, { etiqueta: f.etiqueta }); }); }));
    }).then(function (fotos) {
      fotos = fotos.filter(Boolean);
      var v = d.v || {}, h = PaginaInst(), doc = h.doc, esp = nombreEsp(d.especialista, d);
      var t = typeof Eventos !== 'undefined' ? Eventos.porNombre(d.tipo_evento) : null;
      var tipoTxt = t ? t.n.toLowerCase() : String(d.tipo_evento || '').toLowerCase();
      var lugar = 'el sector ' + (d.sector || 'sin nombre') + ', cantón ' + titulo(d.canton) + ', provincia de ' + titulo(d.provincia);
      // Título y datos del reporte
      h.fuente(12, true); doc.text('SUBSECRETARÍA DE GESTIÓN DE LA INFORMACIÓN Y ANÁLISIS DE RIESGOS', 105, h.y + 4, { align: 'center' });
      doc.text('REPORTE INICIAL', 105, h.y + 10.5, { align: 'center' }); h.y += 15;
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.5); doc.line(X0, h.y, X0 + XW, h.y); h.y += 2.5;
      var datos = [['ASUNTO:', 'Evaluación preliminar de la amenaza por ' + tipoTxt + ' en ' + lugar + '.'],
        ['EVENTO:', [d.fenomeno, t ? t.clase : '', d.evento].filter(Boolean).join(' · ')],
        ['FECHA Y HORA:', 'Ocurrencia: ' + (d.ocurrencia || 'sin dato') + ' · Inspección: ' + (d.inspeccion || d.fecha)],
        ['CÓDIGO:', (d.codigo || d.id_evento) + ' · Especialista: ' + esp.n + (esp.t ? ', ' + esp.t : '')]];
      datos.forEach(function (r) {
        h.fuente(9.5, true); doc.text(r[0], X0 + 2, h.y + 4);
        h.fuente(9.5, false); var ls = doc.splitTextToSize(r[1], XW - 40); doc.text(ls, X0 + 38, h.y + 4); h.y += ls.length * 4.1 + 1.4;
      });
      h.y += 1; doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.5); doc.line(X0, h.y, X0 + XW, h.y); h.y += 2;
      if (d.aviso) { h.fuente(7.5, false, R.GRIS); doc.text(d.aviso, X0, h.y + 3); h.y += 4; }
      h.y += 3;

      // Síntesis para la autoridad
      var ind = [['Estado de la amenaza', v['Estado del Evento'] || 'Sin dato', v['Estado del Evento'] === 'Activo'],
        ['Puede incrementarse', v['Posible Incremento'] || 'Sin dato', v['Posible Incremento'] === 'Sí'],
        ['Personas afectadas', d.hayP || 'Sin dato', d.hayP === 'Sí'], ['Viviendas afectadas', d.hayV || 'Sin dato', d.hayV === 'Sí']];
      var p1 = (d.ocurrencia ? 'El ' + d.ocurrencia.replace(' (hora aproximada)', ', hora aproximada,') : 'En fecha no determinada') + ' se produjo un evento de ' + tipoTxt + (d.subtipo ? ' (' + d.subtipo.toLowerCase() + ')' : '') + ' en ' + lugar + '.' +
        (v['Causa'] && v['Causa'] !== 'No determinada' ? ' Causa o factor desencadenante: ' + v['Causa'].toLowerCase() + '.' : '') +
        (v['Evento Desencadenante'] ? ' Fue desencadenado por ' + v['Evento Desencadenante'].toLowerCase() + '.' : '');
      var conc = lineas(v['Conclusiones']), recs = lineas(v['Recomendaciones']), inm = v['Recomendación Inmediata'] || [];
      if (typeof inm === 'string') inm = inm.split('; ').filter(String);
      var p3 = inm.length || recs.length ? (inm.length ? inm.join(', ') + '. ' : '') + (recs[0] || '') : '';
      var wIn = XW - 10, sy = h.y;
      h.fuente(9.5, false);
      var alto = 7 + 15 + doc.splitTextToSize(p1, wIn).length * 4.1 + (conc[0] ? doc.splitTextToSize(conc[0], wIn).length * 4.1 + 1.6 : 0) + (p3 ? doc.splitTextToSize(p3, wIn).length * 4.1 + 4.1 + 2 : 0) + 5;
      doc.setDrawColor.apply(doc, R.NAVY); doc.setLineWidth(0.6); doc.rect(X0, sy, XW, alto);
      doc.setFillColor.apply(doc, R.NARANJA); doc.rect(X0, sy, 2.6, alto, 'F');
      h.fuente(11, true, R.NAVY); doc.text('Síntesis para la autoridad', X0 + 6, sy + 6);
      var bw = (XW - 12 - 9) / 4;
      ind.forEach(function (k, i) {
        var bx = X0 + 6 + i * (bw + 3), by = sy + 9;
        doc.setDrawColor.apply(doc, R.NAVY); doc.setLineWidth(0.3); doc.rect(bx, by, bw, 12);
        h.fuente(7.5, false); doc.text(k[0], bx + bw / 2, by + 4, { align: 'center' });
        h.fuente(k[1].length > 12 ? 8 : 10.5, true, k[2] ? R.ROJO : R.NAVY); doc.text(doc.splitTextToSize(k[1].toUpperCase(), bw - 2)[0], bx + bw / 2, by + 9.3, { align: 'center' });
      });
      h.y = sy + 24;
      h.parrafo(p1, { x: X0 + 6, w: wIn, despues: 1 });
      if (conc[0]) h.parrafo(conc[0], { x: X0 + 6, w: wIn, despues: 1 });
      if (p3) { h.parrafo('Recomendación inmediata:', { x: X0 + 6, w: wIn, neg: true, despues: 0.4, izq: true }); h.parrafo(p3, { x: X0 + 6, w: wIn, despues: 1 }); }
      h.y = sy + alto + 2;

      // 1. Ubicación geográfica, con el mapa a la derecha
      var n = 0;
      h.seccion((++n) + '. Ubicación geográfica');
      var wm = 64, wt = XW - wm - 5, ytab = h.y;
      var elementos = d.geoms.length ? d.geoms.length + ' elemento(s): ' + d.geoms.map(function (g) { return g.nombre.toLowerCase(); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') : 'Solo el punto del sitio';
      h.claveValor([['Provincia', titulo(d.provincia)], ['Cantón', titulo(d.canton)], ['Parroquia', titulo(d.parroquia)], ['Sector', d.sector],
        ['Coordenadas (WGS84)', 'Latitud ' + coma(d.lat, 5) + ', longitud ' + coma(d.lon, 5)],
        ['Método de ubicación', d.metodo === 'GPS' ? 'GPS' + (d.precision ? ' (±' + Math.round(d.precision) + ' m)' : '') : 'Marcado en el mapa'],
        ['Área afectada dibujada', d.areaHa ? coma(d.areaHa, 2) + ' ha' : 'No se dibujó'], ['Elementos en el mapa', elementos]], { w: wt, wk: 34 });
      var hm = d.mapa ? wm * d.mapa.h / d.mapa.w : 72;
      // El mapa y su leyenda no pasan del margen inferior: si falta espacio, se reduce
      var disp = YMAX - 10 - ytab;
      if (hm > disp && disp > 40) { wm = wm * disp / hm; hm = disp; }
      if (d.mapa) { doc.addImage(d.mapa.datos, 'JPEG', X0 + wt + 5, ytab, wm, hm); doc.setDrawColor.apply(doc, R.AZUL); doc.setLineWidth(0.3); doc.rect(X0 + wt + 5, ytab, wm, hm); }
      else croquisCaja(doc, d, X0 + wt + 5, ytab, wm, hm);
      h.fuente(7.5, true); doc.text('Figura 1.', X0 + wt + 5, ytab + hm + 3.5); h.fuente(7.5, false);
      doc.text(doc.splitTextToSize('Sitio del evento (marcador rojo) y áreas afectadas dibujadas en campo', wm - 12), X0 + wt + 17, ytab + hm + 3.5);
      h.y = Math.max(h.y, ytab + hm + 9);

      // 2 y 3. Descripción del evento y caracterización técnica
      h.nueva();
      h.seccion((++n) + '. Descripción del evento');
      var desc = [['Fenómeno causal', d.fenomeno], ['Clase de evento', t ? t.clase : ''], ['Tipo de evento adverso', t ? t.id + ' ' + t.n : d.tipo_evento],
        ['Subtipo', d.subtipo || 'No especificado'], ['Fecha y hora de ocurrencia', d.ocurrencia], ['Causa o factor desencadenante', v['Causa']],
        ['Evento que lo desencadenó', v['Evento Desencadenante'] || 'Ninguno'], ['Estado del evento', v['Estado del Evento']], ['¿Puede incrementarse o reactivarse?', v['Posible Incremento']]];
      if (v['Nivel del Agua'] || v['Tendencia del Agua']) desc.push(['Nivel del agua', v['Nivel del Agua']], ['Tendencia del agua', v['Tendencia del Agua']]);
      h.claveValor(desc, { wk: 62 });
      h.seccion((++n) + '. Caracterización técnica de la amenaza');
      if (d.caract && d.caract.length) h.claveValor(d.caract, { wk: 62 }); else h.parrafo('No se registraron variables técnicas para este evento.', { color: R.GRIS });
      h.seccion((++n) + '. Observaciones de campo');
      h.parrafo(v['Descripción'] || 'Sin observaciones registradas.', v['Descripción'] ? {} : { color: R.GRIS });

      // 5. Afectaciones observadas
      h.seccion((++n) + '. Afectaciones observadas');
      var infra = v['Hay Infraestructura Esencial Afectada'] || '', li = v['Infraestructura Esencial Afectada'] || [];
      if (typeof li === 'string') li = li.split('; ').filter(String);
      var nec = v['Necesidades Inmediatas'] || []; if (typeof nec === 'string') nec = nec.split('; ').filter(String);
      h.tabla([{ t: 'Elemento', w: 30 }, { t: 'Situación', w: 25 }, { t: 'Detalle', w: 45 }], [
        ['Personas', d.hayP, v['Descripción de la Afectación'] || ''], ['Viviendas', d.hayV, ''],
        ['Vía de acceso', v['Vía de Acceso'], ''], ['Infraestructura esencial', infra, li.join(', ') + (v['Otra Infraestructura Afectada'] ? ' (' + v['Otra Infraestructura Afectada'] + ')' : '')],
        ['Agua potable', v['Agua Potable'], ''], ['Alcantarillado o pozos sépticos', v['Alcantarillado o Pozos Sépticos'], ''],
        ['Energía eléctrica', v['Energía Eléctrica'], ''], ['Telefonía e internet', v['Telefonía e Internet'], ''],
        ['Necesidades inmediatas', nec.length ? 'Sí' : '', nec.join(', ')]
      ].map(function (r) { return [r[0], r[1] || 'Sin dato', r[2]]; }), { negSegunda: true });
      if (d.geoms.length) {
        h.fuente(9, true, R.AZUL); h.espacio(10); doc.text('Elementos dibujados en el mapa', X0, h.y + 3.5); h.y += 5.5;
        h.tabla([{ t: 'Elemento', w: 28 }, { t: 'Detalle', w: 26 }, { t: 'Medida', w: 26 }, { t: 'Nota', w: 30 }], d.geoms.map(function (g) { return [g.nombre, g.detalle, g.medida, g.nota]; }));
      }

      // 6. Registro fotográfico
      if (fotos.length) {
        h.seccion((++n) + '. Registro fotográfico');
        var cw = (XW - 6) / 2, ch = 56;
        fotos.forEach(function (f, k) {
          var col = k % 2;
          if (col === 0) h.espacio(ch + 9);
          var x = X0 + col * (cw + 6), r = Math.min(cw / f.w, ch / f.h), w = f.w * r, alto = f.h * r;
          doc.addImage(f.datos, 'JPEG', x + (cw - w) / 2, h.y + (ch - alto) / 2, w, alto);
          h.fuente(7.5, false); doc.text(doc.splitTextToSize('Foto ' + (k + 1) + '. ' + (f.etiqueta || 'Registro de campo'), cw)[0], x + cw / 2, h.y + ch + 3.5, { align: 'center' });
          if (col === 1 || k === fotos.length - 1) h.y += ch + 7;
        });
      } else if (d.aviso && /fotos/i.test(d.aviso)) { /* el aviso ya indica dónde están las fotos */ }

      // 7. Conclusiones y 8. Recomendaciones
      h.seccion((++n) + '. Conclusiones');
      if (conc.length) h.numerada(conc); else h.parrafo('Sin conclusiones registradas.', { color: R.GRIS });
      h.seccion((++n) + '. Recomendaciones técnicas');
      if (inm.length) { h.fuente(9.5, true); h.espacio(6); doc.text('Inmediatas:', X0, h.y + 3.4); h.fuente(9.5, false); doc.text(inm.join(', ') + '.', X0 + 21, h.y + 3.4); h.y += 6; }
      if (recs.length) h.numerada(recs); else if (!inm.length) h.parrafo('Sin recomendaciones registradas.', { color: R.GRIS });

      // Firma
      h.espacio(28); h.y += 6;
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3); doc.line(X0, h.y, X0 + 80, h.y); doc.line(X0 + 90, h.y, X0 + XW, h.y);
      h.fuente(8.5, true); doc.text('Elaborado por:', X0, h.y + 4); doc.text('Generado en campo:', X0 + 90, h.y + 4);
      h.fuente(8.5, false);
      doc.text([esp.n].concat(esp.t ? doc.splitTextToSize(esp.t, 80) : []).concat(doc.splitTextToSize('Subsecretaría de Gestión de la Información y Análisis de Riesgos', 80)), X0, h.y + 8);
      doc.text([ahoraTexto(), 'Levantamiento de información, SNGR · v' + (window.CONFIG ? CONFIG.VERSION : ''), 'Información levantada en territorio, sujeta a verificación'], X0 + 90, h.y + 8);
      h.cerrar(d.codigo || d.id_evento);
      return doc.output('blob');
    });
  }

  // ---------- Reporte de varios eventos (administrador) ----------
  function resumen(d) {
    return cargarLib().then(cargarLogo).then(function () {
      var h = Hoja('Reporte de afectaciones registradas en territorio', 'Corte: ' + ahoraTexto() + ' · Levantamiento de información, SNGR\nAlcance: ' + d.alcance);
      h.cabecera();
      h.seccion('Indicadores');
      h.tabla([{ t: 'Indicador', w: 55 }, { t: 'Valor', w: 15 }, { t: 'Detalle', w: 40 }], d.indicadores.map(function (k) { return [k[0], String(k[1]), k[2]]; }));
      h.parrafo('Los indicadores cuentan eventos, no personas ni viviendas: la ficha registra si hay afectación (Sí, No o No se pudo verificar). Los posibles duplicados no se cuentan hasta que el administrador los resuelva. Activo: el fenómeno continúa. Sin evolución: el fenómeno se detuvo, aunque persistan consecuencias.', 7.5, GRIS);
      h.seccion('Eventos por provincia, cantón y parroquia');
      h.tabla([{ t: 'Provincia', w: 16 }, { t: 'Cantón', w: 16 }, { t: 'Parroquia', w: 18 }, { t: 'Eventos', w: 9 }, { t: 'Activos', w: 9 }, { t: 'Con personas afectadas', w: 11 }, { t: 'Con viviendas afectadas', w: 11 }, { t: 'Con infraestructura esencial', w: 12 }, { t: 'Área afectada (ha)', w: 10 }], d.territorio, { tam: 7.5 });
      h.seccion('Detalle de eventos');
      h.tabla([{ t: 'Evento', w: 20 }, { t: 'Ubicación', w: 28 }, { t: 'Estado', w: 13 }, { t: 'Afectación', w: 24 }, { t: 'Descripción', w: 30 }], d.detalle, { tam: 7.5 });
      h.pie('Levantamiento de información, SNGR · Información levantada en territorio, sujeta a verificación');
      return h.doc.output('blob');
    });
  }
  return { ficha: inicial, inicial: inicial, fichaAnterior: ficha, resumen: resumen, cargar: cargarLib };
})();
