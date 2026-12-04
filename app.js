/* App de campo: levantamiento de información en territorio, SNGR (todo el país) */
(function () {
  'use strict';

  // ----------------------------------------------------------------
  // Utilidades
  // ----------------------------------------------------------------
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }
  function clon(o) { return JSON.parse(JSON.stringify(o)); }
  function ahoraISO() { return new Date().toISOString(); }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  // Código DPA de parroquia con 6 dígitos (la hoja del servidor puede devolver 20251 en lugar de 020251)
  function codPar(x) { var c = String(x == null ? '' : x).trim(); return /^\d{5}$/.test(c) ? '0' + c : c; }
  function normalizarCodigos() {
    (S.eventos || []).forEach(function (e) { if (e.cod_parroquia) e.cod_parroquia = codPar(e.cod_parroquia); });
    (S.fichas || []).forEach(function (f) { if (f.valores && f.valores['Código Parroquia']) f.valores['Código Parroquia'] = codPar(f.valores['Código Parroquia']); });
  }
  // ID del evento con las iniciales del analista que lo registra: EV-AG-20261203-1633-E8A0
  function idEvento() {
    var d = new Date();
    return 'EV-' + iniciales(S.sesion && S.sesion.perfil && S.sesion.perfil.completo ? S.sesion.perfil : null) + '-' + d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + '-' + dos(d.getHours()) + dos(d.getMinutes()) + '-' + uuid().slice(0, 4).toUpperCase();
  }
  function hace(ms) {
    if (!ms) return 'nunca';
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return 'hace menos de 1 min';
    if (m < 60) return 'hace ' + m + ' min';
    var h = Math.floor(m / 60);
    if (h < 48) return 'hace ' + h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    return 'hace ' + Math.floor(h / 24) + ' días';
  }
  function fechaLegible(iso) {
    if (!iso) return '';
    var d = new Date(String(iso).length === 19 ? String(iso).replace(' ', 'T') + '-05:00' : iso);
    if (isNaN(d)) return String(iso);
    return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  }
  function msDe(iso) {
    var d = new Date(String(iso).length === 19 ? String(iso).replace(' ', 'T') + '-05:00' : iso);
    return d.getTime();
  }
  function distancia(lat1, lon1, lat2, lon2) {
    var R = 6371008.8, r = Math.PI / 180;
    var a = Math.pow(Math.sin((lat2 - lat1) * r / 2), 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.pow(Math.sin((lon2 - lon1) * r / 2), 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function metros(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'; }
  // Distancia aproximada en metros de un punto a un segmento [lon, lat] (proyección local)
  function distanciaASegmento(lat, lon, a, b) {
    var k = 111320, c = Math.cos(lat * Math.PI / 180);
    var ax = (a[0] - lon) * k * c, ay = (a[1] - lat) * k, bx = (b[0] - lon) * k * c, by = (b[1] - lat) * k;
    var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    var t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
    var px = ax + t * dx, py = ay + t * dy;
    return Math.sqrt(px * px + py * py);
  }
  function puntoEnAnillo(lon, lat, anillo) {
    var dentro = false;
    for (var i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      var xi = anillo[i][0], yi = anillo[i][1], xj = anillo[j][0], yj = anillo[j][1];
      if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) dentro = !dentro;
    }
    return dentro;
  }
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('ver');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('ver'); }, ms || 3200);
  }
  // Activo y Sin evolución desde la versión 2.1; los demás son de eventos registrados antes
  var COLOR_ESTADO = { 'Activo': '#d62728', 'Sin evolución': '#1f77b4', 'En curso': '#d62728', 'En atención': '#ff7f0e', 'Estabilizado': '#1f77b4', 'Cerrado': '#7f7f7f' };

  // ----------------------------------------------------------------
  // Estado de la app
  // ----------------------------------------------------------------
  var S = {
    sesion: null, eventos: [], eventosHora: null, fichas: [], parroquias: null,
    ficha: null, paso: 1, mapa: null, gpsWatch: null, pila: [], fondoMapa: 'base'
  };
  var VACIO = {};
  var LISTAS = ['Origen', 'Nivel del Agua', 'Tendencia del Agua', 'Estado del Evento', 'Solicitud de Cierre',
    'Hay Personas Afectadas', 'Hay Viviendas Afectadas', 'Descripción de la Afectación', 'Hay Infraestructura Esencial Afectada', 'Otra Infraestructura Afectada',
    'Agua Potable', 'Alcantarillado o Pozos Sépticos', 'Energía Eléctrica', 'Telefonía e Internet', 'Vía de Acceso',
    'Funcionamiento Edificaciones Públicas', 'Funcionamiento Muelles', 'Justificación de Baja', 'Provincia', 'Código Parroquia', 'Cantón', 'Parroquia', 'Sector', 'Descripción', 'Tipo de Evento', 'Subtipo',
    'Fecha Ocurrencia', 'Hora Aproximada', 'Causa', 'Evento Desencadenante', 'Posible Incremento', 'Conclusiones', 'Recomendaciones'];
  var CIFRAS = Object.keys(ETIQUETAS);
  var MULTI = ['Grupos Prioritarios', 'Necesidades Inmediatas', 'Infraestructura Esencial Afectada', 'Recomendación Inmediata'];
  LISTAS.forEach(function (k) { VACIO[k] = ''; });
  CIFRAS.forEach(function (k) { VACIO[k] = ''; });
  MULTI.forEach(function (k) { VACIO[k] = []; });
  VACIO['Caracterización Técnica'] = {};

  function cargarDatos() {
    return Promise.all([DB.kvGet('sesion'), DB.kvGet('eventos'), DB.kvGet('eventosHora'), DB.todos('fichas'), DB.kvGet('authError'), DB.kvGet('fondoMapa')]).then(function (r) {
      S.sesion = r[0] || null; S.eventos = r[1] || []; S.eventosHora = r[2] || null; S.fichas = r[3] || []; S.authError = r[4] || '';
      S.fondoMapa = r[5] === 'satelite' ? 'satelite' : 'base';
      normalizarCodigos();
    });
  }

  // Eventos del servidor más los creados en este teléfono que aún no llegan al servidor
  function listaEventos() {
    var ids = {};
    var lista = S.eventos.map(function (e) { ids[e.id_evento] = true; return Object.assign({ local: false }, e); });
    S.fichas.forEach(function (f) {
      if (f.tipo !== 'INICIAL' || f.estado === 'borrador' || ids[f.id_evento] || ids[f.id_evento_servidor]) return;
      ids[f.id_evento] = true;
      lista.push({
        id_evento: f.id_evento, canton: f.valores['Cantón'], parroquia: f.valores['Parroquia'], sector: f.valores['Sector'],
        lat: f.ubicacion.lat, lon: f.ubicacion.lon, estado: f.valores['Estado del Evento'], ultima_obs: f.fecha_observacion,
        valores: f.valores, geometrias: (f.geometrias || []).map(function (g) { return geomAServidor(g); }), local: true, visitas: []
      });
    });
    // Actualizaciones locales aún no enviadas: la más reciente manda en la precarga
    S.fichas.forEach(function (f) {
      if (f.tipo !== 'ACTUALIZACION' || f.estado === 'borrador' || f.estado === 'enviada') return;
      var ev = lista.find(function (e) { return e.id_evento === f.id_evento; });
      if (ev && msDe(f.fecha_observacion) > msDe(ev.ultima_obs)) {
        ev.valores = f.valores; ev.estado = f.valores['Estado del Evento']; ev.ultima_obs = f.fecha_observacion; ev.local_pendiente = true;
      }
    });
    return lista;
  }
  function geomAServidor(g) {
    var fm = formaGeo(g.tipo);
    var gj = fm === 'poligono' ? { type: 'Polygon', coordinates: [g.coordenadas.concat([g.coordenadas[0]])] } : fm === 'linea' ? { type: 'LineString', coordinates: g.coordenadas } : { type: 'Point', coordinates: g.coordenadas[0] };
    return { tipo: grupoGeo(g.tipo), geojson: gj, detalle: g.detalle || '', nota: g.nota || '' };
  }
  function geomDeServidor(g) {
    var gj = g.geojson, c = gj.type === 'Polygon' ? gj.coordinates[0].slice(0, -1) : gj.type === 'Point' ? [gj.coordinates] : gj.coordinates;
    return { id: uuid(), tipo: grupoGeo(g.tipo), coordenadas: c, detalle: g.detalle || '', nota: g.nota || '', precargada: true };
  }

  // ----------------------------------------------------------------
  // Navegación
  // ----------------------------------------------------------------
  function titulo(t, volver) {
    $('#titulo').textContent = t;
    $('#btnVolver').hidden = !volver;
    $('#btnVolver').onclick = volver || null;
  }
  // Franja institucional: solo en instalación, acceso e inicio
  // Franja institucional visible en todas las pantallas: completa en acceso e inicio, compacta en el resto
  function marca(completa) { var m = $('#marca'); if (m) { m.hidden = false; m.classList.toggle('compacta', !completa); } }
  function limpiarVista() {
    marca(false);
    detenerGPS();
    if (S.detenerExtra) { S.detenerExtra(); S.detenerExtra = null; }
    S.alUbicar = null; S.alTipo = null; S.alGPS = null; S.marcarSitio = null; S.refrescarBarra = null; S.mostrarMapa = null; S.marcandoSitio = false;
    document.body.classList.remove('dibujando');
    if (S.mapa) { S.mapa.remove(); S.mapa = null; }
    $('#navpasos').innerHTML = '';
    cerrarModal();
    window.scrollTo(0, 0);
  }
  function actualizarConexion() {
    var p = $('#conexion');
    var pend = S.fichas.filter(function (f) { return f.estado === 'pendiente' || f.estado === 'enviando'; }).length;
    if (navigator.onLine) { p.className = 'pildora'; p.textContent = pend ? 'En línea · ' + pend + ' por enviar' : 'En línea'; }
    else { p.className = 'pildora off'; p.textContent = pend ? 'Sin señal · ' + pend + ' por enviar' : 'Sin señal'; }
  }

  // ----------------------------------------------------------------
  // Modal e información "i"
  // ----------------------------------------------------------------
  function modal(html, alCerrar) {
    $('#modal').innerHTML = '<div class="velo"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var velo = $('#modal .velo');
    velo.addEventListener('click', function (e) { if (e.target === velo) { cerrarModal(); alCerrar && alCerrar(); } });
    return $('#modal .modal');
  }
  function cerrarModal() { $('#modal').innerHTML = ''; }
  function botonInfo(clave) { return '<button type="button" class="btn-i" data-info="' + clave + '" aria-label="Qué significa">i</button>'; }
  function mostrarInfo(clave) {
    var d = DEFINICIONES[clave]; if (!d) return;
    var m = modal('<h2>' + esc(d.titulo) + '</h2><dl>' + d.items.map(function (it) {
      return '<dt>' + esc(it[0]) + '</dt><dd>' + esc(it[1]) + '</dd>';
    }).join('') + '</dl>' + (d.nota ? '<p class="muted">' + esc(d.nota) + '</p>' : '') +
      '<button class="btn primario" style="margin-top:16px" id="mOk">Entendido</button>');
    $('#mOk', m).onclick = cerrarModal;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-info]');
    if (b) { e.preventDefault(); mostrarInfo(b.getAttribute('data-info')); }
  });
  function confirmar(texto, si, no) {
    return new Promise(function (ok) {
      var m = modal('<h2>' + esc(texto) + '</h2><div class="fila-btn"><button class="btn" id="mNo">' + esc(no || 'Cancelar') + '</button><button class="btn primario" id="mSi">' + esc(si || 'Sí') + '</button></div>');
      $('#mNo', m).onclick = function () { cerrarModal(); ok(false); };
      $('#mSi', m).onclick = function () { cerrarModal(); ok(true); };
    });
  }

  // ----------------------------------------------------------------
  // Instalación obligatoria y acceso
  // ----------------------------------------------------------------
  var promptInstalar = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promptInstalar = e; if ($('#btnInstalar')) $('#btnInstalar').hidden = false; });
  function estaInstalada() {
    return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true ||
      /[?&]dev=1/.test(location.search);
  }
  function vistaInstalar() {
    limpiarVista(); marca(true); titulo('Instalar la app');
    // iPadOS se presenta como Mac: se reconoce por la pantalla táctil
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    var tIos = '<div class="tarjeta"><h2>En iPhone o iPad</h2><ol>' +
      '<li>Abra este enlace en <b>Safari</b>. Si lo abrió desde WhatsApp, toque los tres puntos o la brújula y elija <b>Abrir en Safari</b>.</li>' +
      '<li>Toque el botón <b>Compartir</b>: el cuadro con la flecha hacia arriba, en la barra de abajo (en iOS reciente puede estar dentro del botón <b>···</b>).</li>' +
      '<li>Baje en la lista y elija <b>Agregar a pantalla de inicio</b>. Si no aparece, toque <b>Editar acciones</b> y agréguela.</li>' +
      '<li>Toque <b>Agregar</b>, arriba a la derecha.</li>' +
      '<li>Cierre Safari y abra la app desde el ícono nuevo <b>Afectaciones GAL</b>.</li></ol></div>';
    var tAnd = '<div class="tarjeta"><h2>En Android</h2>' +
      '<button class="btn primario" id="btnInstalar" ' + (promptInstalar ? '' : 'hidden') + '>Instalar ahora</button>' +
      '<ol><li>Abra este enlace en <b>Chrome</b>.</li><li>Toque el menú <b>⋮</b> del navegador.</li><li>Elija <b>Instalar app</b> o <b>Agregar a pantalla de inicio</b>.</li><li>Abra la app desde el ícono nuevo <b>Afectaciones GAL</b>.</li></ol></div>';
    $('#vista').innerHTML =
      '<div class="aviso alerta">Para registrar afectaciones la app debe estar instalada en la pantalla de inicio. Así abre sin señal y el teléfono no borra las fichas guardadas.</div>' +
      (ios ? tIos + tAnd : tAnd + tIos) +
      '<p class="muted">Abra esta página con señal la primera vez, para que la app quede guardada en el teléfono.</p>';
    var b = $('#btnInstalar');
    if (b) b.onclick = function () { if (promptInstalar) { promptInstalar.prompt(); promptInstalar.userChoice.then(function () { promptInstalar = null; }); } };
  }

  // Acceso: cuenta con correo y clave (registro propio) o código de administrador
  function campoAcc(id, et, tipo, extra) {
    return '<div class="campo"><label for="' + id + '">' + et + '</label><input type="' + (tipo || 'text') + '" id="' + id + '" ' + (extra || '') + '></div>';
  }
  function msgAcc(html, clase) { $('#msg').innerHTML = html ? '<div class="aviso ' + (clase || 'error') + '">' + html + '</div>' : ''; }
  function sinSenal() { if (navigator.onLine) return false; msgAcc('Sin señal. Intente cuando tenga conexión.', 'alerta'); return true; }
  function entrarCon(sesion) {
    S.sesion = sesion; sesion.desde = Date.now();
    return DB.kvSet('sesion', sesion).then(function () { return DB.kvSet('authError', ''); }).then(function () {
      if (sesion.correo) DB.kvSet('ultimoCorreo', sesion.correo);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      return Sync.sincronizar();
    }).then(cargarDatos).then(vistaInicio);
  }
  // ----------------------------------------------------------------
  // Ingreso sin señal: tras cada ingreso en línea se guarda en el teléfono una huella de la clave
  // (PBKDF2, nunca la clave). Sin señal, la misma cuenta puede volver a entrar en ese teléfono.
  // ----------------------------------------------------------------
  var MAX_INTENTOS_LOCAL = 5, MIN_BLOQUEO_LOCAL = 15;
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function huella(secreto, sal) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(secreto), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sal), iterations: 150000 }, k, 256);
    }).then(hex);
  }
  function claveLocal(cuenta) { return 'accesoLocal:' + String(cuenta || '').trim().toLowerCase(); }
  function recordarAcceso(cuenta, secreto, sesion) {
    if (!secreto || !window.crypto || !crypto.subtle) return Promise.resolve();
    var sal = hex(crypto.getRandomValues(new Uint8Array(16)));
    return huella(secreto, sal).then(function (h) {
      return DB.kvSet(claveLocal(cuenta), { sal: sal, huella: h, sesion: sesion, fecha: Date.now(), intentos: 0, bloqueo: 0 });
    }).catch(function () {});
  }
  function entrarSinSenal(cuenta, secreto, boton) {
    var k = claveLocal(cuenta);
    return DB.kvGet(k).then(function (reg) {
      if (!reg || !window.crypto || !crypto.subtle) {
        throw new Error('Sin señal. Esta cuenta aún no ha ingresado en este teléfono: el primer ingreso necesita conexión. Después podrá entrar sin señal.');
      }
      if (reg.bloqueo && reg.bloqueo > Date.now()) {
        throw new Error('Demasiados intentos sin señal. Espere ' + Math.ceil((reg.bloqueo - Date.now()) / 60000) + ' minuto(s).');
      }
      return huella(secreto, reg.sal).then(function (h) {
        if (h !== reg.huella) {
          reg.intentos = (reg.intentos || 0) + 1;
          if (reg.intentos >= MAX_INTENTOS_LOCAL) { reg.intentos = 0; reg.bloqueo = Date.now() + MIN_BLOQUEO_LOCAL * 60000; }
          return DB.kvSet(k, reg).then(function () {
            throw new Error('Sin señal. La clave no coincide con la del último ingreso en este teléfono.');
          });
        }
        reg.intentos = 0; reg.bloqueo = 0;
        return DB.kvSet(k, reg).then(function () {
          toast('Ingreso sin señal. Las fichas se enviarán cuando haya conexión.');
          return entrarCon(reg.sesion);
        });
      });
    }).catch(function (e) { if (boton) ocupado(boton, false); msgAcc(esc(e.message), 'alerta'); });
  }

  function tratarAcceso(r, correo, secreto) {
    if (!r.ok) throw new Error(r.error);
    if (r.estado === 'HABILITADO') {
      var ses = { tipo: 'usuario', codigo: r.correo, correo: r.correo, nombre: r.nombre, token: r.token, perfil: r.perfil || null };
      return recordarAcceso(r.correo, secreto, ses).then(function () { return entrarCon(ses); });
    }
    if (r.estado === 'PENDIENTE_VERIFICACION') return vistaCodigo(correo, 'verificar', r.mensaje);
    if (r.estado === 'CAMBIAR_CLAVE') return vistaClaveNueva(r.correo || correo, secreto, r.mensaje);
    if (r.estado === 'PENDIENTE_APROBACION') {
      limpiarVista(); titulo('Acceso pendiente', function () { vistaAcceso('ingresar'); });
      $('#vista').innerHTML = '<div class="aviso info">' + esc(r.mensaje) + '</div><button class="btn primario" id="volver">Volver a ingresar</button>';
      $('#volver').onclick = function () { vistaAcceso('ingresar'); };
    }
  }
  function ocupado(b, si) { b.disabled = si; if (si) msgAcc('<span class="muted">Procesando…</span>', 'info'); }

  function vistaAcceso(pestana) {
    limpiarVista(); marca(true); titulo('Acceso');
    pestana = pestana || 'ingresar';
    DB.kvGet('ultimoCorreo').then(function (ultimo) {
      var tabs = '<div class="fila-btn" style="margin-bottom:14px">' +
        '<button class="btn' + (pestana === 'ingresar' ? ' primario' : '') + '" data-tab="ingresar">Ingresar</button>' +
        '<button class="btn' + (pestana === 'registro' ? ' primario' : '') + '" data-tab="registro">Registrarme</button></div>';
      var cuerpo;
      if (pestana === 'ingresar') {
        cuerpo = '<div class="tarjeta">' + campoAcc('correo', 'Correo electrónico', 'email', 'autocomplete="username" inputmode="email" value="' + esc(ultimo || '') + '"') +
          campoAcc('clave', 'Clave', 'password', 'autocomplete="current-password"') +
          '<button class="btn primario" id="go">Ingresar</button>' +
          '<button class="btn" id="olvide" style="border:0">Olvidé mi clave</button></div>';
      } else if (pestana === 'registro') {
        cuerpo = '<div class="tarjeta"><p class="muted">Le enviaremos un código de 6 dígitos para verificar su correo. Con correo institucional (@gestionderiesgos.gob.ec) el acceso es inmediato al verificarlo; con otro correo, el administrador de usuarios debe aprobarlo.</p>' +
          camposPerfil(null) +
          campoAcc('correo', 'Correo electrónico', 'email', 'autocomplete="email" inputmode="email"') +
          campoAcc('clave', 'Clave (mínimo 8 caracteres)', 'password', 'autocomplete="new-password"') +
          campoAcc('clave2', 'Repita la clave', 'password', 'autocomplete="new-password"') +
          '<button class="btn accion" id="go">Crear cuenta</button></div>';
      }
      $('#vista').innerHTML = tabs + cuerpo + '<div id="msg"></div>' +
        (CONFIG.BACKEND_URL ? '' : '<div class="aviso error">La app aún no tiene configurado el servidor. Avise al administrador.</div>');
      $$('[data-tab]').forEach(function (b) { b.onclick = function () { vistaAcceso(b.getAttribute('data-tab')); }; });
      var go = $('#go');
      if (pestana === 'ingresar') {
        $('#olvide').onclick = function () { vistaRecuperar($('#correo').value.trim()); };
        go.onclick = function () {
          var correo = $('#correo').value.trim(), clave = $('#clave').value;
          if (!correo || !clave) return msgAcc('Ingrese su correo y su clave.');
          ocupado(go, true);
          if (!navigator.onLine) return entrarSinSenal(correo, clave, go);
          Sync.post({ accion: 'ingresar', correo: correo, clave: clave }, 20000).then(function (r) { return tratarAcceso(r, correo, clave); })
            .catch(function (e) {
              // Señal débil: el teléfono dice estar en línea pero el servidor no responde
              if (e && e.red) return entrarSinSenal(correo, clave, go);
              ocupado(go, false); msgAcc(esc(e.message));
            });
        };
      } else if (pestana === 'registro') {
        enlazarPerfil();
        go.onclick = function () {
          var pf = leerPerfil(); if (pf.error) return msgAcc(esc(pf.error));
          var d = Object.assign(pf.perfil, { correo: $('#correo').value.trim(), clave: $('#clave').value });
          if (!d.correo || !d.clave) return msgAcc('Complete todos los campos.');
          if (d.clave.length < 8) return msgAcc('La clave debe tener al menos 8 caracteres.');
          if (d.clave !== $('#clave2').value) return msgAcc('Las claves no coinciden.');
          if (sinSenal()) return;
          ocupado(go, true);
          Sync.post(Object.assign({ accion: 'registrar' }, d)).then(function (r) {
            if (!r.ok) throw new Error(r.error);
            vistaCodigo(r.correo, 'verificar', r.mensaje);
          }).catch(function (e) { ocupado(go, false); msgAcc(esc(e.message)); });
        };
      }
    });
  }

  // ----------------------------------------------------------------
  // Perfil del especialista: sale en el encabezado y la firma del reporte inicial
  // ----------------------------------------------------------------
  function camposPerfil(p) {
    p = p || {};
    var opc = function (lista, val, vacio) { return (vacio ? '<option value="">' + vacio + '</option>' : '') + lista.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join(''); };
    var sub = CATALOGOS['Subsecretaría'];
    return '<div class="campo"><label for="pCargo">Perfil</label><select id="pCargo">' + opc(CATALOGOS['Cargo'], p.cargo, 'Elija su perfil') + '</select>' +
      '<p class="muted" style="margin:6px 0 0;font-size:14px">Subsecretario y director: regístrese con el correo institucional del cargo.</p></div>' +
      '<div class="campo"><label for="pSub">Subsecretaría</label><select id="pSub">' + opc(sub, p.subsecretaria || (sub.length === 1 ? sub[0] : ''), sub.length > 1 ? 'Elija la subsecretaría' : '') + '</select></div>' +
      '<div class="campo" id="cDir"' + (p.cargo === 'Subsecretario/a' ? ' hidden' : '') + '><label for="pDir">Dirección</label><select id="pDir">' + opc(CATALOGOS['Dirección'], p.direccion, 'Elija la dirección') + '</select></div>' +
      '<div class="fila-dos">' + campoAcc('pNom', 'Nombres', 'text', 'autocomplete="given-name" value="' + esc(p.nombres || '') + '"') +
      campoAcc('pApe', 'Apellidos', 'text', 'autocomplete="family-name" value="' + esc(p.apellidos || '') + '"') + '</div>' +
      '<div class="campo"><label for="pTit">Título profesional</label><input type="text" id="pTit" list="lTit" value="' + esc(p.titulo || '') + '" placeholder="Ej.: Ingeniero geólogo" autocomplete="off">' +
      '<datalist id="lTit">' + CATALOGOS['Título Profesional'].map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist></div>' +
      '<div class="campo"><label for="pAbr">Abreviatura para la firma</label><select id="pAbr">' + opc(CATALOGOS['Abreviatura'], p.abreviatura, 'Sin abreviatura') + '</select></div>';
  }
  // Subsecretario: solo la subsecretaría. Director y analista: subsecretaría y dirección
  function enlazarPerfil() {
    $('#pCargo').onchange = function () { $('#cDir').hidden = this.value === 'Subsecretario/a'; };
  }
  function leerPerfil() {
    var p = { cargo: $('#pCargo').value, subsecretaria: $('#pSub').value, direccion: $('#pCargo').value === 'Subsecretario/a' ? '' : $('#pDir').value,
              nombres: $('#pNom').value.trim(), apellidos: $('#pApe').value.trim(), titulo: $('#pTit').value.trim(), abreviatura: $('#pAbr').value };
    if (!p.cargo) return { error: 'Elija su perfil.' };
    if (!p.subsecretaria) return { error: 'Elija la subsecretaría.' };
    if (p.cargo !== 'Subsecretario/a' && !p.direccion) return { error: 'Elija la dirección.' };
    if (p.nombres.length < 2) return { error: 'Ingrese sus nombres.' };
    if (p.apellidos.length < 2) return { error: 'Ingrese sus apellidos.' };
    if (p.titulo.length < 3) return { error: 'Ingrese su título profesional.' };
    return { perfil: p };
  }
  function perfilCompleto() { return !!(S.sesion && S.sesion.perfil && S.sesion.perfil.completo); }
  // Una vez por apertura de la app se consulta el perfil al servidor: el cargo y el acceso pueden cambiar en la matriz de usuarios
  function consultarPerfil() {
    if (!S.sesion || S.perfilConsultado || !navigator.onLine) return Promise.resolve(false);
    S.perfilConsultado = true;
    return Sync.post(Sync.cred(S.sesion, { accion: 'validarTecnico' }), 15000).then(function (r) {
      if (!r || !r.ok || !r.perfil) return false;
      var antes = JSON.stringify(S.sesion.perfil || null);
      S.sesion.perfil = r.perfil; S.sesion.nombre = r.nombre || S.sesion.nombre;
      return guardarSesion().then(function () { return antes !== JSON.stringify(r.perfil); });
    }).catch(function () { return false; });
  }
  function guardarSesion() {
    return DB.kvSet('sesion', S.sesion).then(function () { return DB.kvGet(claveLocal(S.sesion.correo)); }).then(function (reg) {
      if (reg) { reg.sesion = Object.assign({}, reg.sesion, { nombre: S.sesion.nombre, perfil: S.sesion.perfil }); return DB.kvSet(claveLocal(S.sesion.correo), reg); }
    });
  }
  function vistaPerfil(despues) {
    limpiarVista(); titulo('Mi perfil', vistaInicio);
    $('#vista').innerHTML = '<div class="aviso info">Estos datos salen en el encabezado y la firma del reporte inicial. El código del reporte usa sus iniciales.</div>' +
      '<div class="tarjeta">' + camposPerfil(S.sesion.perfil) + '<button class="btn primario" id="go">Guardar perfil</button></div><div id="msg"></div>';
    enlazarPerfil();
    $('#go').onclick = function () {
      var pf = leerPerfil(); if (pf.error) return msgAcc(esc(pf.error));
      if (sinSenal()) return;
      ocupado($('#go'), true);
      Sync.post(Sync.cred(S.sesion, { accion: 'actualizarPerfil', perfil: pf.perfil }), 20000).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        S.sesion.perfil = r.perfil; S.sesion.nombre = r.nombre;
        return guardarSesion();
        if (r.aviso) S.avisoPerfil = r.aviso;
      }).then(function () { toast(S.avisoPerfil || 'Perfil guardado'); S.avisoPerfil = ''; if (despues) despues(); else vistaInicio(); })
        .catch(function (e) { ocupado($('#go'), false); msgAcc(esc(e.message)); });
    };
  }

  // El administrador de usuarios restableció la clave: se ingresa con la temporal y se crea una nueva
  function vistaClaveNueva(correo, temporal, mensaje) {
    limpiarVista(); titulo('Cree su clave nueva', function () { vistaAcceso('ingresar'); });
    $('#vista').innerHTML = '<div class="aviso info">' + esc(mensaje || 'Cree una clave nueva para continuar.') + '</div>' +
      '<div class="tarjeta">' + campoAcc('clave', 'Clave nueva (mínimo 8 caracteres)', 'password', 'autocomplete="new-password"') +
      campoAcc('clave2', 'Repita la clave nueva', 'password', 'autocomplete="new-password"') +
      '<button class="btn primario" id="go">Guardar clave nueva</button></div><div id="msg"></div>';
    $('#go').onclick = function () {
      var c = $('#clave').value;
      if (c.length < 8) return msgAcc('La clave debe tener al menos 8 caracteres.');
      if (c !== $('#clave2').value) return msgAcc('Las claves no coinciden.');
      if (sinSenal()) return;
      ocupado($('#go'), true);
      Sync.post({ accion: 'cambiarClaveTemporal', correo: correo, clave: temporal, claveNueva: c }, 20000)
        .then(function (r) { return tratarAcceso(r, correo, c); })
        .catch(function (e) { ocupado($('#go'), false); msgAcc(esc(e.message)); });
    };
  }

  // Código de 6 dígitos enviado por correo: verificar el correo o restablecer la clave
  function vistaCodigo(correo, motivo, mensaje) {
    limpiarVista(); titulo(motivo === 'verificar' ? 'Verifique su correo' : 'Nueva clave', function () { vistaAcceso('ingresar'); });
    $('#vista').innerHTML = '<div class="aviso info">' + esc(mensaje || 'Le enviamos un código a ' + correo) + '. Revise también la carpeta de spam.</div>' +
      '<div class="tarjeta">' + campoAcc('cod', 'Código de 6 dígitos', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"') +
      (motivo === 'recuperar' ? campoAcc('clave', 'Nueva clave (mínimo 8 caracteres)', 'password', 'autocomplete="new-password"') + campoAcc('clave2', 'Repita la nueva clave', 'password', 'autocomplete="new-password"') : '') +
      '<button class="btn primario" id="go">' + (motivo === 'verificar' ? 'Verificar' : 'Guardar nueva clave') + '</button>' +
      '<button class="btn" id="reenviar" style="border:0">Enviar un código nuevo</button></div><div id="msg"></div>';
    $('#go').onclick = function () {
      var cod = $('#cod').value.trim(); if (cod.length !== 6) return msgAcc('El código tiene 6 dígitos.');
      var cuerpo = { accion: motivo === 'verificar' ? 'verificar' : 'restablecer', correo: correo, codigo: cod };
      if (motivo === 'recuperar') {
        cuerpo.clave = $('#clave').value;
        if (cuerpo.clave.length < 8) return msgAcc('La clave debe tener al menos 8 caracteres.');
        if (cuerpo.clave !== $('#clave2').value) return msgAcc('Las claves no coinciden.');
      }
      if (sinSenal()) return;
      ocupado($('#go'), true);
      Sync.post(cuerpo).then(function (r) { return tratarAcceso(r, correo); }).catch(function (e) { ocupado($('#go'), false); msgAcc(esc(e.message)); });
    };
    $('#reenviar').onclick = function () {
      if (sinSenal()) return;
      Sync.post({ accion: motivo === 'verificar' ? 'reenviarCodigo' : 'recuperar', correo: correo }).then(function (r) { msgAcc(esc(r.mensaje || r.error), r.ok ? 'ok' : 'error'); });
    };
  }
  function vistaRecuperar(correo) {
    limpiarVista(); titulo('Olvidé mi clave', function () { vistaAcceso('ingresar'); });
    $('#vista').innerHTML = '<div class="tarjeta"><p>Le enviaremos un código a su correo para crear una clave nueva.</p>' +
      campoAcc('correo', 'Correo electrónico', 'email', 'inputmode="email" value="' + esc(correo || '') + '"') +
      '<button class="btn primario" id="go">Enviar código</button></div><div id="msg"></div>';
    $('#go').onclick = function () {
      var c = $('#correo').value.trim(); if (!c) return msgAcc('Ingrese su correo.');
      if (sinSenal()) return;
      ocupado($('#go'), true);
      Sync.post({ accion: 'recuperar', correo: c }).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        vistaCodigo(c.toLowerCase(), 'recuperar', r.mensaje);
      }).catch(function (e) { ocupado($('#go'), false); msgAcc(esc(e.message)); });
    };
  }

  // ----------------------------------------------------------------
  // Inicio
  // ----------------------------------------------------------------
  function vistaInicio() {
    limpiarVista(); marca(true); marcar('inicio'); S.pila = []; titulo('Levantamiento de información');
    var ahora = Date.now();
    var borr = S.fichas.filter(function (f) { return f.estado === 'borrador'; });
    var pend = S.fichas.filter(function (f) { return f.estado === 'pendiente' || f.estado === 'enviando'; });
    var errs = S.fichas.filter(function (f) { return f.estado === 'error'; });
    var fotosPend = 0;
    var vieja = !S.eventosHora || (ahora - S.eventosHora) > CONFIG.LISTA_VIEJA_H * 3600e3;
    var borrViejo = borr.some(function (f) { return ahora - msDe(f.actualizada) > CONFIG.BORRADOR_RECORDATORIO_H * 3600e3; });
    var pendViejo = pend.some(function (f) { return ahora - msDe(f.encolada) > CONFIG.RESPALDO_SUGERIDO_H * 3600e3; });
    var rechazos = S.eventos.filter(function (e) { return e.cierre === 'RECHAZADO'; });

    var h = '';
    if (!perfilCompleto()) h += '<div class="aviso alerta">Complete su perfil de especialista: nombres, cargo y título salen en el reporte inicial.<button class="btn chico" data-ir="perfil">Completar perfil</button></div>';
    if (S.authError) h += '<div class="aviso error">' + esc(S.authError) + ' Sus fichas siguen guardadas en el teléfono.<button class="btn chico" id="reIngresar">Volver a ingresar</button></div>';
    if (errs.length) h += '<div class="aviso error">' + errs.length + ' ficha(s) con error que requieren su revisión.<button class="btn chico" data-ir="mis">Revisar</button></div>';
    if (borrViejo) h += '<div class="aviso alerta">Tiene borradores sin enviar desde hace más de ' + CONFIG.BORRADOR_RECORDATORIO_H + ' hora. Esa información no llega al COE hasta que la envíe.<button class="btn chico" data-ir="mis">Ver borradores</button></div>';
    if (pendViejo) h += '<div class="aviso alerta">Hay fichas sin enviar desde hace más de ' + CONFIG.RESPALDO_SUGERIDO_H + ' horas. Exporte un respaldo a otro teléfono por si este se pierde o se daña.<button class="btn chico" data-ir="respaldo">Exportar respaldo</button></div>';
    if (rechazos.length) h += '<div class="aviso info">El administrador rechazó el cierre de ' + rechazos.length + ' evento(s). Revise el motivo en la lista de eventos.</div>';

    h += '<div class="estado-grid">' +
      '<div class="dato' + (vieja ? ' rojo' : '') + '"><div class="rot">Eventos actualizados</div><div style="font-weight:750">' + hace(S.eventosHora) + '</div>' +
      (vieja ? '<div class="rot">Puede haber eventos que no ve</div>' : '') + '</div>' +
      '<div class="dato"><div class="num">' + pend.length + '</div><div class="rot">Fichas por enviar</div></div>' +
      '<div class="dato"><div class="num">' + borr.length + '</div><div class="rot">Borradores</div></div>' +
      '<div class="dato"><div class="num">' + listaEventos().filter(function (e) { return e.estado !== 'Cerrado'; }).length + '</div><div class="rot">Eventos vigentes</div></div></div>';

    h += '<button class="btn accion" id="nuevo">＋ Registrar evento nuevo</button>' +
      '<button class="btn primario" id="actualizar">Actualizar un evento</button>' +
      '<button class="btn" id="enviarYa"' + (pend.length ? '' : ' disabled') + '>Enviar ahora</button>' +
      '<button class="btn" data-ir="mis">Mis fichas</button>' +
      (esAdmin() ? '<div class="tarjeta adm" style="margin-top:14px"><h2>' + (S.sesion.perfil.cargo === 'Subsecretario/a' ? 'Subsecretaría' : S.sesion.perfil.cargo === 'Director/a' ? 'Dirección' : 'Administración') + '</h2><button class="btn primario" data-ir="todas">Todas las fichas levantadas</button><button class="btn" data-ir="reportes">Reporte y descargas (PDF, SHP, Excel)</button></div>' : '') +
      '<div class="tarjeta" style="margin-top:14px"><h2>Herramientas</h2>' +
      '<button class="btn" data-ir="mapaoff">Preparar mapa sin conexión</button>' +
      '<button class="btn" data-ir="respaldo">Respaldo entre teléfonos</button>' +
      '<button class="btn" data-ir="perfil">Mi perfil</button>' +
      '<p class="muted" style="margin-top:12px">Sesión: <b>' + esc(S.sesion.nombre || '') + '</b> (' + esc(S.sesion.codigo) + ')</p>' +
      '<button class="btn peligro chico" id="salir">Cerrar sesión</button></div>';
    $('#vista').innerHTML = h;

    $('#nuevo').onclick = function () {
      if (perfilCompleto()) return nuevaFicha('INICIAL');
      toast('Antes de registrar, complete su perfil');
      vistaPerfil(function () { nuevaFicha('INICIAL'); });
    };
    consultarPerfil().then(function (cambio) { if (cambio && vistaActual === 'inicio') vistaInicio(); });
    if ($('#reIngresar')) $('#reIngresar').onclick = function () { DB.kvSet('sesion', null).then(function () { S.sesion = null; vistaAcceso('ingresar'); }); };
    $('#actualizar').onclick = vistaElegirEvento;
    $('#enviarYa').onclick = function () { enviarAhora(); };
    $('#salir').onclick = function () {
      var hay = S.fichas.some(function (f) { return f.estado !== 'enviada'; });
      confirmar(hay ? 'Hay fichas sin enviar. Se conservarán en el teléfono. ¿Cerrar sesión?' : '¿Cerrar sesión?', 'Cerrar sesión').then(function (ok) {
        if (!ok) return;
        if (S.sesion.token && navigator.onLine) Sync.post(Sync.cred(S.sesion, { accion: 'cerrarSesion' })).catch(function () {});
        DB.kvSet('sesion', null).then(function () { S.sesion = null; vistaAcceso(); });
      });
    };
    $$('[data-ir]').forEach(function (b) {
      b.onclick = function () {
        var d = b.getAttribute('data-ir');
        if (d === 'mis') vistaMisFichas(); else if (d === 'respaldo') vistaRespaldo(); else if (d === 'mapaoff') vistaMapaOffline();
        else if (d === 'todas') vistaTodasFichas(); else if (d === 'reportes') vistaReportes(); else if (d === 'perfil') vistaPerfil();
      };
    });
    actualizarConexion();
  }

  function enviarAhora(silencioso) {
    if (!navigator.onLine) { if (!silencioso) toast('Sin señal. Se enviará cuando haya conexión.'); return Promise.resolve(); }
    if (!silencioso) toast('Enviando…');
    return Sync.sincronizar().then(function (r) {
      if (r && r.ocupado) reintentarLuego();
      return cargarDatos().then(function () {
        actualizarConexion();
        if (!silencioso) {
          if (r.ok) toast(r.enviadas || r.fotos ? 'Enviado: ' + r.enviadas + ' ficha(s), ' + r.fotos + ' foto(s)' + (r.errores ? '. ' + r.errores + ' con error' : '') : 'Todo está al día');
          else toast(r.motivo || 'No se pudo enviar');
        }
        if (vistaActual === 'inicio') vistaInicio();
        if (vistaActual === 'mis') vistaMisFichas();
      });
    });
  }
  // Reintento escalonado: cada teléfono espera un tiempo distinto para no llegar todos al mismo segundo
  var reintentoProgramado = null;
  function reintentarLuego(minSeg, maxSeg) {
    if (reintentoProgramado) return;
    var ms = ((minSeg || 20) + Math.random() * ((maxSeg || 60) - (minSeg || 20))) * 1000;
    reintentoProgramado = setTimeout(function () { reintentoProgramado = null; if (S.sesion && navigator.onLine) enviarAhora(true); }, ms);
  }
  var vistaActual = '';
  function marcar(v) { vistaActual = v; }

  // ----------------------------------------------------------------
  // Elegir evento para actualizar
  // ----------------------------------------------------------------
  var ultimaPos = null;

  // ================================================================
  // Administrador: todas las fichas levantadas, reporte y capas SHP
  // (datos del servidor; sin señal se usan los últimos descargados)
  // ================================================================
  // Subsecretario y directores: todas las fichas, reportes y descargas
  function esAdmin() { return !!(S.sesion && S.sesion.perfil && S.sesion.perfil.acceso === 'total'); }
  var ESTADO_ANTERIOR = { 'En curso': 'Activo', 'En atención': 'Activo', 'Estabilizado': 'Sin evolución', 'Cerrado': 'Sin evolución' };
  // Registros anteriores a la versión 2.1: si tenían cifras, mayor a 0 es Sí
  function hayDe(v, campo, cifras) {
    if (v[campo]) return v[campo];
    var n = cifras.map(function (c) { return v[c] === '' || v[c] == null ? null : Number(v[c]); }).filter(function (x) { return x != null && !isNaN(x); });
    return n.length ? (n.some(function (x) { return x > 0; }) ? 'Sí' : 'No') : '';
  }
  function eventoAdmin(e) {
    var v = e.valores || {}, area = 0, via = 0;
    (e.geometrias || []).forEach(function (g) {
      var t = grupoGeo(g.tipo);
      if (t === 'Zona afectada') area += Number(g.area_m2) || 0;
      if (t === 'Tramo de vía') via += Number(g.longitud_m) || 0;
    });
    return Object.assign({}, e, {
      _estado: ESTADO_ANTERIOR[e.estado] || e.estado || '',
      _tipo: e.tipo_evento || 'Inundación', _subtipo: e.subtipo || '',
      _evento: Eventos.etiqueta(e.tipo_evento || 'Inundación', e.subtipo || ''), _fen: Eventos.fenomenoDe(e.tipo_evento || 'Inundación'),
      _hp: hayDe(v, 'Hay Personas Afectadas', ['Personas Afectadas Directamente', 'Personas Damnificadas', 'Familias Afectadas', 'Familias Damnificadas']),
      _hv: hayDe(v, 'Hay Viviendas Afectadas', ['Viviendas Afectadas', 'Viviendas Inhabitables']),
      _hi: v['Hay Infraestructura Esencial Afectada'] || '',
      _infra: v['Infraestructura Esencial Afectada'] || [],
      _area: area, _via: via, _fecha: e.fecha_registro || e.ultima_obs || ''
    });
  }
  var FA = { prov: '', cant: '', fen: '', tipo: '', estado: '', desde: '', hasta: '', texto: '' };
  // Tipos del catálogo para el filtro (de un fenómeno o de todos), más los nombres de fichas anteriores que existan en los datos
  function tiposParaFiltro(fen) {
    var l = [];
    EVENTOS_ADVERSOS.forEach(function (f) { if (!fen || f.n === fen) f.t.forEach(function (t) { l.push([t.n, t.id + ' ' + t.n]); }); });
    Object.keys(EVENTO_ANTERIOR).forEach(function (k) { if ((!fen || Eventos.fenomenoDe(k) === fen) && S.eventos.some(function (e) { return e.tipo_evento === k; })) l.push([k, k + ' (fichas anteriores)']); });
    return l;
  }
  function eventosFiltrados() {
    return S.eventos.map(eventoAdmin).filter(function (e) {
      var cod = e.cod_parroquia || '';
      if (FA.prov && cod.slice(0, 2) !== FA.prov) return false;
      if (FA.cant && cod.slice(0, 4) !== FA.cant) return false;
      if (FA.fen && e._fen !== FA.fen) return false;
      if (FA.tipo && e._tipo !== FA.tipo) return false;
      if (FA.estado && e._estado !== FA.estado) return false;
      if (FA.desde && String(e._fecha).slice(0, 10) < FA.desde) return false;
      if (FA.hasta && String(e._fecha).slice(0, 10) > FA.hasta) return false;
      if (FA.texto) {
        var t = FA.texto.toLowerCase();
        if ([e.id_evento, e.sector, e.parroquia, e.canton, e.tecnico_ultima].join(' ').toLowerCase().indexOf(t) < 0) return false;
      }
      return true;
    });
  }
  function textoFiltros() {
    var p = [];
    if (FA.prov) p.push('Provincia ' + DPA[FA.prov].n);
    if (FA.cant) p.push('Cantón ' + DPA[FA.prov].c[FA.cant].n);
    if (FA.fen) p.push(FA.fen);
    if (FA.tipo) p.push(FA.tipo);
    if (FA.estado) p.push('Estado ' + FA.estado.toLowerCase());
    if (FA.desde) p.push('desde ' + FA.desde);
    if (FA.hasta) p.push('hasta ' + FA.hasta);
    if (FA.texto) p.push('texto "' + FA.texto + '"');
    return p.length ? p.join(' · ') : 'Todo el país, todos los eventos';
  }
  function filtrosAdmin(cont, alCambiar, conTexto) {
    var opc = function (lista, sel, todos) { return '<option value="">' + todos + '</option>' + lista.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === sel ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
    var provs = Object.keys(DPA).sort(function (a, b) { return DPA[a].n < DPA[b].n ? -1 : 1; }).map(function (k) { return [k, DPA[k].n]; });
    var cants = FA.prov ? Object.keys(DPA[FA.prov].c).map(function (k) { return [k, DPA[FA.prov].c[k].n]; }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; }) : [];
    cont.innerHTML = '<div class="filtros-adm">' +
      '<label>Provincia<select id="faProv">' + opc(provs, FA.prov, 'Todas') + '</select></label>' +
      '<label>Cantón<select id="faCant"' + (FA.prov ? '' : ' disabled') + '>' + opc(cants, FA.cant, 'Todos') + '</select></label>' +
      '<label>Fenómeno causal<select id="faFen">' + opc(EVENTOS_ADVERSOS.map(function (x) { return [x.n, x.n]; }), FA.fen, 'Todos') + '</select></label>' +
      '<label>Tipo de evento<select id="faTipo">' + opc(tiposParaFiltro(FA.fen), FA.tipo, 'Todos') + '</select></label>' +
      '<label>Estado<select id="faEst">' + opc(CATALOGOS['Estado del Evento'].map(function (x) { return [x, x]; }), FA.estado, 'Todos') + '</select></label>' +
      '<label>Registrado desde<input type="date" id="faDesde" value="' + esc(FA.desde) + '"></label>' +
      '<label>Hasta<input type="date" id="faHasta" value="' + esc(FA.hasta) + '"></label>' +
      (conTexto ? '<label class="ancho">Buscar (ID, sector, parroquia, técnico)<input type="search" id="faTexto" value="' + esc(FA.texto) + '"></label>' : '') +
      '</div><button class="btn chico" id="faLimpiar">Quitar filtros</button>';
    var cambio = function () { filtrosAdmin(cont, alCambiar, conTexto); alCambiar(); };
    $('#faProv', cont).onchange = function () { FA.prov = this.value; FA.cant = ''; cambio(); };
    $('#faCant', cont).onchange = function () { FA.cant = this.value; cambio(); };
    $('#faFen', cont).onchange = function () { FA.fen = this.value; FA.tipo = ''; cambio(); };
    $('#faTipo', cont).onchange = function () { FA.tipo = this.value; alCambiar(); };
    $('#faEst', cont).onchange = function () { FA.estado = this.value; alCambiar(); };
    $('#faDesde', cont).onchange = function () { FA.desde = this.value; alCambiar(); };
    $('#faHasta', cont).onchange = function () { FA.hasta = this.value; alCambiar(); };
    if ($('#faTexto', cont)) $('#faTexto', cont).oninput = function () { FA.texto = this.value.trim(); clearTimeout(this._t); this._t = setTimeout(alCambiar, 250); };
    $('#faLimpiar', cont).onclick = function () { FA = { prov: '', cant: '', fen: '', tipo: '', estado: '', desde: '', hasta: '', texto: '' }; cambio(); };
  }
  // Trae del servidor todos los eventos y fichas; sin señal usa lo último descargado
  function traerTodo(msg, listo) {
    var hora = function () { return S.eventosHora ? fechaLegible(new Date(S.eventosHora).toISOString()) : 'nunca'; };
    if (!navigator.onLine || !CONFIG.BACKEND_URL) { msg.innerHTML = '<div class="aviso alerta">Sin señal: se muestran los datos descargados el ' + esc(hora()) + '.</div>'; return listo(); }
    msg.innerHTML = '<p class="muted">Descargando todas las fichas del servidor…</p>';
    listo();
    Sync.refrescarEventos(S.sesion).then(function (ev) {
      S.eventos = ev; S.eventosHora = Date.now(); normalizarCodigos();
      msg.innerHTML = '<p class="muted">Datos del servidor al ' + esc(hora()) + '.</p>'; listo();
    }).catch(function (e) { msg.innerHTML = '<div class="aviso alerta">No se pudo actualizar (' + esc(e.message || 'sin conexión') + '). Datos del ' + esc(hora()) + '.</div>'; });
  }
  function chipsAdmin(e) {
    return '<span class="chip">' + esc(e._evento) + '</span><span class="chip ' + (e._estado === 'Activo' ? 'rojo' : 'azul') + '">' + esc(e._estado || 'sin estado') + '</span>' +
      (e._hp === 'Sí' ? '<span class="chip amb">Personas afectadas</span>' : '') + (e._hv === 'Sí' ? '<span class="chip amb">Viviendas afectadas</span>' : '') +
      (e._hi === 'Sí' ? '<span class="chip amb">Infraestructura esencial</span>' : '') + (e.posible_duplicado ? '<span class="chip rojo">Posible duplicado</span>' : '');
  }
  var UNIDADES = ['Subsecretaría'].concat(CATALOGOS['Dirección']);
  function vistaTodasFichas() {
    limpiarVista(); marcar('todas'); titulo('Todas las fichas', vistaInicio);
    $('#vista').innerHTML = '<div id="faMsg"></div><div id="faFiltros"></div><div class="campo"><label for="faUni">Unidad que registró</label><select id="faUni"><option value="">Todas las unidades</option>' +
      UNIDADES.map(function (u) { return '<option' + (S.faUni === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select></div>' +
      '<p class="muted" id="faCuenta"></p><div id="faLista"></div>';
    $('#faUni').onchange = function () { S.faUni = this.value; pintar(); };
    function pintar() {
      var l = eventosFiltrados().filter(function (e) { return !S.faUni || (e.unidad || 'Sin dirección') === S.faUni; })
        .sort(function (a, b) { return msDe(b.ultima_obs) - msDe(a.ultima_obs); }).slice(0, 300);
      $('#faCuenta').textContent = l.length + ' evento(s) · ' + l.reduce(function (s, e) { return s + (e.visitas || []).length; }, 0) + ' ficha(s) entre registros iniciales y actualizaciones';
      // Un apartado por unidad: subsecretaría y cada dirección, con su conteo
      $('#faLista').innerHTML = UNIDADES.concat(['Sin dirección']).map(function (u) {
        var g = l.filter(function (e) { return (e.unidad || 'Sin dirección') === u; });
        if (!g.length) return '';
        return '<h3 class="grupo-unidad">' + esc(u) + ' <span class="muted">(' + g.length + ')</span></h3>' + g.map(function (e) {
          return '<button class="item" data-id="' + esc(e.id_evento) + '"><div class="t">' + esc(e.sector || 'Sin sector') + ' <span class="muted" style="font-weight:500">· ' + esc(e.id_evento) + '</span></div>' +
            '<div class="s">' + esc(e.parroquia) + ', ' + esc(e.canton) + (e.provincia ? ', ' + esc(e.provincia) : '') + ' · ' + (e.visitas || []).length + ' ficha(s) · última ' + fechaLegible(e.ultima_obs) + (e.tecnico_ultima ? ' por ' + esc(e.tecnico_ultima) : '') + '</div>' + chipsAdmin(e) + '</button>';
        }).join('');
      }).join('') + (l.length >= 300 ? '<p class="muted">Se muestran los 300 más recientes. Use los filtros para acotar.</p>' : '') || '<p class="muted">No hay eventos con estos filtros.</p>';
      $$('#faLista .item').forEach(function (b) { b.onclick = function () { vistaEventoAdmin(b.getAttribute('data-id')); }; });
    }
    filtrosAdmin($('#faFiltros'), pintar, true);
    traerTodo($('#faMsg'), pintar);
  }
  function vistaEventoAdmin(id) {
    var e0 = S.eventos.find(function (x) { return x.id_evento === id; }); if (!e0) return;
    var e = eventoAdmin(e0), v = e.valores || {};
    limpiarVista(); marcar('eventoAdm'); titulo(e.id_evento, vistaTodasFichas);
    var fila = function (et, val) { val = Array.isArray(val) ? val.join(', ') : val; return '<tr><td>' + esc(et) + '</td><td><b>' + (val === '' || val == null ? '<span class="muted">sin dato</span>' : esc(val)) + '</b></td></tr>'; };
    $('#vista').innerHTML = '<div class="tarjeta"><b>' + esc(e.sector || 'Sin sector') + '</b><br><span class="muted">' + esc(e.parroquia) + ', ' + esc(e.canton) + ', ' + esc(e.provincia || '') + ' · ' + esc(e.cod_parroquia || '') + '</span><br>' + chipsAdmin(e) + '</div>' +
      '<div class="mapa chico" id="mapaAdm"></div>' +
      '<h3>Última visita</h3><table class="resumen">' +
      fila('Fecha', fechaLegible(e.ultima_obs)) + fila('Técnico', e.tecnico_ultima) + fila('Estado del evento', e._estado) +
      fila('Fenómeno causal', e._fen) + fila('Evento adverso', e._evento) +
      (v['Origen'] ? fila('Origen', v['Origen']) : '') + (Eventos.conAgua(e._tipo) || v['Nivel del Agua'] ? fila('Nivel del agua', v['Nivel del Agua']) + fila('Tendencia del agua', v['Tendencia del Agua']) : '') +
      fila('Descripción del evento', v['Descripción']) + fila('¿Hay personas afectadas?', e._hp) + fila('¿Hay viviendas afectadas?', e._hv) + fila('Descripción de la afectación', v['Descripción de la Afectación']) +
      fila('Agua potable', v['Agua Potable']) + fila('Alcantarillado', v['Alcantarillado o Pozos Sépticos']) + fila('Energía eléctrica', v['Energía Eléctrica']) + fila('Telefonía e internet', v['Telefonía e Internet']) +
      fila('Vía de acceso', v['Vía de Acceso']) + fila('Infraestructura esencial afectada', e._hi) + (e._hi === 'Sí' ? fila('Cuál', e._infra) + (v['Otra Infraestructura Afectada'] ? fila('Otra', v['Otra Infraestructura Afectada']) : '') : '') +
      fila('Necesidades inmediatas', v['Necesidades Inmediatas']) + '</table>' +
      '<h3>Dibujos de afectación</h3>' + ((e.geometrias || []).length ? (e.geometrias || []).map(function (g) {
        return '<div class="tarjeta"><b>' + esc(nombreGeo(g.tipo) + (g.detalle ? ': ' + g.detalle : '')) + '</b>' + (g.area_m2 ? '<br><span class="muted">Área ' + Math.round(g.area_m2).toLocaleString('es') + ' m²</span>' : '') + (g.longitud_m ? '<br><span class="muted">Longitud ' + metros(Number(g.longitud_m)) + '</span>' : '') + (g.nota ? '<br>' + esc(g.nota) : '') + '</div>';
      }).join('') : '<p class="muted">Solo el punto del sitio.</p>') +
      '<h3>Fichas de este evento</h3>' + (e.visitas || []).slice().reverse().map(function (x) {
        return '<div class="tarjeta">' + esc(fechaLegible(x.fecha)) + ' · ' + esc(x.tipo) + '<br><span class="muted">' + esc(x.tecnico) + (x.corregida ? ' · corregida' : '') + '</span>' +
          (x.id ? '<div class="fila-btn"><button class="btn chico" data-corr="' + esc(x.id) + '">Abrir y corregir</button></div>' : '') + '</div>';
      }).join('') +
      '<div class="fila-btn"><button class="btn" id="admPdf">Reporte PDF</button><button class="btn" id="admShp">Capas SHP</button></div>' +
      '<button class="btn primario" id="admAct">Actualizar este evento</button>';
    var mapa = S.mapa = crearMapa($('#mapaAdm'), [e.lat, e.lon], 16);
    var grupo = L.featureGroup().addTo(mapa);
    (e.geometrias || []).forEach(function (g) { capaGeo(geomDeServidor(g), '#013254', {}).addTo(grupo); });
    L.marker([e.lat, e.lon], { icon: ICONO_SITIO, interactive: false }).addTo(grupo);
    if (grupo.getLayers().length > 1) mapa.fitBounds(grupo.getBounds().pad(0.3), { maxZoom: 17 });
    $('#admAct').onclick = function () { nuevaFicha('ACTUALIZACION', e0); };
    // Acceso total: abre la ficha completa del servidor (de cualquier analista) para corregirla
    $('#vista').querySelectorAll('[data-corr]').forEach(function (b) {
      b.onclick = function () { abrirFichaServidor(b.getAttribute('data-corr')); };
    });
    $('#admPdf').onclick = function () { pdfDeEvento(e0); };
    $('#admShp').onclick = function () { shpDeEvento(e0); };
  }

  function abrirFichaServidor(idVisita) {
    if (!navigator.onLine) { toast('Necesita señal para abrir una ficha del servidor'); return; }
    var pend = S.fichas.find(function (f) { return f.tipo === 'CORRECCION' && f.corrige_visita === idVisita && f.estado !== 'enviada'; });
    if (pend) { toast('Ya tiene una corrección en curso de esta ficha: la abro'); abrirFicha(pend); return; }
    toast('Abriendo la ficha…', 1500);
    Sync.post(Sync.cred(S.sesion, { accion: 'visitaCompleta', id_visita: idVisita }), 30000).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'sin respuesta');
      var v = r.visita;
      nuevaFicha('CORRECCION', null, { id_visita: v.id_visita, id_evento: v.id_evento, tipo: v.tipo,
        valores: Object.assign(clon(VACIO), v.valores), ubicacion: v.ubicacion, geometrias: (v.geometrias || []).map(geomDeServidor) });
    }).catch(function (e) { toast('No se pudo abrir la ficha: ' + (e.message || e)); });
  }

  // ---------------- Reporte, tabla y capas SHP ----------------
  function indicadoresAdmin(l) {
    var base = l.filter(function (e) { return !e.posible_duplicado; });
    var c = function (fn) { return base.filter(fn).length; };
    var sinVer = function (n) { return n ? n + ' sin verificar' : ''; };
    var edu = c(function (e) { return e._hi === 'Sí' && e._infra.indexOf('Institución educativa') >= 0; });
    var sal = c(function (e) { return e._hi === 'Sí' && e._infra.indexOf('Centro de salud') >= 0; });
    return [
      ['Eventos registrados', base.length, l.length - base.length ? (l.length - base.length) + ' posibles duplicados aparte' : ''],
      ['Eventos activos', c(function (e) { return e._estado === 'Activo'; }), ''],
      ['Eventos sin evolución', c(function (e) { return e._estado === 'Sin evolución'; }), ''],
      ['Hectáreas de áreas afectadas dibujadas', (base.reduce(function (s, e) { return s + e._area; }, 0) / 10000).toFixed(1).replace('.', ','), ''],
      ['Eventos con personas afectadas', c(function (e) { return e._hp === 'Sí'; }), sinVer(c(function (e) { return e._hp !== 'Sí' && e._hp !== 'No'; }))],
      ['Eventos con viviendas afectadas', c(function (e) { return e._hv === 'Sí'; }), sinVer(c(function (e) { return e._hv !== 'Sí' && e._hv !== 'No'; }))],
      ['Eventos con infraestructura esencial afectada', c(function (e) { return e._hi === 'Sí'; }), 'educativa en ' + edu + ', salud en ' + sal],
      ['Sitios con vía cerrada', c(function (e) { return (e.valores || {})['Vía de Acceso'] === 'Cerrada'; }), (base.reduce(function (s, e) { return s + e._via; }, 0) / 1000).toFixed(2).replace('.', ',') + ' km de vías dibujadas']
    ];
  }
  function vistaReportes() {
    limpiarVista(); marcar('reportes'); titulo('Reporte y descargas', vistaInicio);
    $('#vista').innerHTML = '<div id="faMsg"></div><div id="faFiltros"></div><div id="repResumen"></div>' +
      '<div class="tarjeta"><h2>Descargar</h2>' +
      '<button class="btn primario" id="repPdf">Reporte PDF</button>' +
      '<button class="btn" id="repShp">Capas SHP: sitios, áreas, líneas y puntos (ZIP)</button>' +
      '<button class="btn" id="repCsv">Tabla de eventos para Excel (CSV)</button>' +
      '<p class="muted">Según los filtros aplicados. Las capas van en WGS84 (EPSG:4326) y se abren en QGIS o ArcGIS.</p></div>';
    function pintar() {
      var l = eventosFiltrados();
      $('#repResumen').innerHTML = '<div class="tarjeta"><b>' + esc(textoFiltros()) + '</b><div class="kpis-app">' +
        indicadoresAdmin(l).map(function (k) { return '<div class="kpi-app"><div class="n">' + k[1] + '</div><div class="r">' + esc(k[0]) + '</div>' + (k[2] ? '<div class="c">' + esc(k[2]) + '</div>' : '') + '</div>'; }).join('') + '</div></div>';
    }
    filtrosAdmin($('#faFiltros'), pintar, false);
    traerTodo($('#faMsg'), pintar);
    $('#repShp').onclick = function () { ofrecerArchivo(capasShp(eventosFiltrados()), 'Capas_SHP_afectaciones_SNGR_' + sello() + '.zip', 'Capas SHP'); };
    $('#repCsv').onclick = function () { ofrecerArchivo(tablaCsv(eventosFiltrados()), 'Eventos_afectaciones_SNGR_' + sello() + '.csv', 'Tabla de eventos'); };
    $('#repPdf').onclick = function () { pdfResumen(eventosFiltrados()); };
  }
  function sello() { var d = new Date(Date.now() - 5 * 3600e3).toISOString(); return d.slice(0, 10) + '_' + d.slice(11, 16).replace(':', 'h'); }
  function descargarArchivo(blob, nombre) {
    if (!blob) { toast('No hay eventos con ubicación en los filtros aplicados'); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    toast('Archivo guardado en Descargas');
  }
  var COLUMNAS_CSV = [
    ['ID Evento', function (e) { return e.id_evento; }], ['Fenómeno causal', function (e) { return e._fen; }],
    ['ID tipo', function (e) { var t = Eventos.porNombre(e._tipo); return t ? t.id : ''; }], ['Tipo de evento', function (e) { return e._tipo; }],
    ['ID subtipo', function (e) { var t = Eventos.porNombre(e._tipo), s = t && t.sub.filter(function (x) { return x[1] === e._subtipo; })[0]; return s ? s[0] : ''; }], ['Subtipo', function (e) { return e._subtipo; }],
    ['Provincia', function (e) { return e.provincia; }], ['Cantón', function (e) { return e.canton; }], ['Parroquia', function (e) { return e.parroquia; }],
    ['Código parroquia', function (e) { return e.cod_parroquia; }], ['Sector', function (e) { return e.sector; }],
    ['Latitud', function (e) { return e.lat; }], ['Longitud', function (e) { return e.lon; }], ['Estado', function (e) { return e._estado; }],
    ['Fecha de registro', function (e) { return e.fecha_registro || ''; }], ['Última observación', function (e) { return e.ultima_obs; }], ['Técnico última visita', function (e) { return e.tecnico_ultima; }],
    ['Fichas', function (e) { return (e.visitas || []).length; }], ['Posible duplicado', function (e) { return e.posible_duplicado ? 'Sí' : 'No'; }],
    ['Hay personas afectadas', function (e) { return e._hp; }], ['Hay viviendas afectadas', function (e) { return e._hv; }],
    ['Descripción de la afectación', function (e) { return e.valores['Descripción de la Afectación']; }],
    ['Hay infraestructura esencial afectada', function (e) { return e._hi; }], ['Infraestructura esencial afectada', function (e) { return e._infra.join(', '); }],
    ['Otra infraestructura afectada', function (e) { return e.valores['Otra Infraestructura Afectada']; }],
    ['Origen', function (e) { return e.valores['Origen']; }], ['Nivel del agua', function (e) { return e.valores['Nivel del Agua']; }], ['Tendencia del agua', function (e) { return e.valores['Tendencia del Agua']; }],
    ['Descripción del evento', function (e) { return e.valores['Descripción']; }],
    ['Agua potable', function (e) { return e.valores['Agua Potable']; }], ['Alcantarillado o pozos sépticos', function (e) { return e.valores['Alcantarillado o Pozos Sépticos']; }],
    ['Energía eléctrica', function (e) { return e.valores['Energía Eléctrica']; }], ['Telefonía e internet', function (e) { return e.valores['Telefonía e Internet']; }],
    ['Vía de acceso', function (e) { return e.valores['Vía de Acceso']; }], ['Necesidades inmediatas', function (e) { return (e.valores['Necesidades Inmediatas'] || []).join(', '); }],
    ['Área afectada dibujada (m2)', function (e) { return Math.round(e._area); }], ['Vías afectadas dibujadas (m)', function (e) { return Math.round(e._via); }]
  ];
  // CSV con separador punto y coma y BOM para que Excel en español lo abra con tildes y columnas
  function tablaCsv(l) {
    if (!l.length) return null;
    var cel = function (x) { x = x == null ? '' : String(x); return /[";\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var filas = [COLUMNAS_CSV.map(function (c) { return c[0]; }).join(';')].concat(l.map(function (e) {
      e.valores = e.valores || {};
      return COLUMNAS_CSV.map(function (c) { var x = c[1](e); return cel(typeof x === 'number' ? String(x).replace('.', ',') : x); }).join(';');
    }));
    return new Blob(['﻿' + filas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }
  function capasShp(l) {
    var COM = [{ n: 'ID_EVENTO', t: 'C', k: 'id_evento' }, { n: 'FENOMENO', t: 'C', k: 'fenomeno' }, { n: 'ID_TIPO', t: 'C', k: 'id_tipo' }, { n: 'TIPO_EVENT', t: 'C', k: 'tipo_evento' },
      { n: 'ID_SUBTIPO', t: 'C', k: 'id_subtipo' }, { n: 'SUBTIPO', t: 'C', k: 'subtipo' }, { n: 'PROVINCIA', t: 'C', k: 'provincia' }, { n: 'COD_PARR', t: 'C', k: 'cod_parroquia' },
      { n: 'CANTON', t: 'C', k: 'canton' }, { n: 'PARROQUIA', t: 'C', k: 'parroquia' }, { n: 'SECTOR', t: 'C', k: 'sector' }, { n: 'ESTADO', t: 'C', k: 'estado' }];
    var GEO = COM.concat([{ n: 'TIPO_GEOM', t: 'C', k: 'tipo' }, { n: 'DETALLE', t: 'C', k: 'detalle' }, { n: 'NOTA', t: 'C', k: 'nota' }, { n: 'ID_VISITA', t: 'C', k: 'id_visita' },
      { n: 'LONG_M', t: 'N', k: 'longitud_m', d: 1 }, { n: 'AREA_M2', t: 'N', k: 'area_m2', d: 1 }]);
    var SIT = COM.concat([{ n: 'FECHA_REG', t: 'C', k: 'fecha_registro' }, { n: 'ULT_OBS', t: 'C', k: 'ultima_obs' }, { n: 'HAY_PERS', t: 'C', k: 'hay_pers' }, { n: 'HAY_VIV', t: 'C', k: 'hay_viv' },
      { n: 'DESC_AFEC', t: 'C', k: 'desc_afec' }, { n: 'HAY_INFRA', t: 'C', k: 'hay_infra' }, { n: 'INFRA', t: 'C', k: 'infra' }, { n: 'OTRA_INFRA', t: 'C', k: 'otra_infra' },
      { n: 'NIVEL_AGUA', t: 'C', k: 'nivel_agua' }, { n: 'VIA', t: 'C', k: 'via' }, { n: 'LATITUD', t: 'N', k: 'lat', d: 6 }, { n: 'LONGITUD', t: 'N', k: 'lon', d: 6 }]);
    var sitios = [], areas = [], lineas = [], puntos = [];
    l.forEach(function (e) {
      var v = e.valores || {};
      var tt = Eventos.porNombre(e._tipo), ss = tt && tt.sub.filter(function (x) { return x[1] === e._subtipo; })[0];
      var p = { id_evento: e.id_evento, fenomeno: e._fen, id_tipo: tt ? tt.id : '', tipo_evento: e._tipo, id_subtipo: ss ? ss[0] : '', subtipo: e._subtipo, provincia: e.provincia, cod_parroquia: e.cod_parroquia || '', canton: e.canton, parroquia: e.parroquia, sector: e.sector, estado: e._estado };
      if (isFinite(e.lat) && isFinite(e.lon)) sitios.push({ geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties: Object.assign({ fecha_registro: e.fecha_registro || '', ultima_obs: e.ultima_obs,
        hay_pers: e._hp, hay_viv: e._hv, desc_afec: v['Descripción de la Afectación'] || '', hay_infra: e._hi, infra: e._infra.join('; '), otra_infra: v['Otra Infraestructura Afectada'] || '',
        nivel_agua: v['Nivel del Agua'] || '', via: v['Vía de Acceso'] || '', lat: e.lat, lon: e.lon }, p) });
      (e.geometrias || []).forEach(function (g) {
        var f = { geometry: g.geojson, properties: Object.assign({ tipo: nombreGeo(g.tipo), detalle: g.detalle || '', nota: g.nota || '', id_visita: g.visita || '', longitud_m: g.longitud_m, area_m2: g.area_m2 }, p) };
        (g.geojson.type === 'Polygon' ? areas : g.geojson.type === 'LineString' ? lineas : puntos).push(f);
      });
    });
    return SHP.generar([{ nombre: 'sitios_evento', tipo: 'Point', campos: SIT, features: sitios }, { nombre: 'areas_afectadas', tipo: 'Polygon', campos: GEO, features: areas },
      { nombre: 'lineas_afectadas', tipo: 'LineString', campos: GEO, features: lineas }, { nombre: 'puntos_criticos', tipo: 'Point', campos: GEO, features: puntos }]);
  }
  // Reporte PDF de varios eventos (según filtros)
  function pdfResumen(l) {
    if (!l.length) { toast('No hay eventos en los filtros aplicados'); return; }
    var porTerr = {};
    l.forEach(function (e) { if (e.posible_duplicado) return; var k = [e.provincia, e.canton, e.parroquia].join('|'); (porTerr[k] = porTerr[k] || []).push(e); });
    var c = function (a, fn) { return a.filter(fn).length; };
    var territorio = Object.keys(porTerr).sort().map(function (k) {
      var a = porTerr[k];
      return k.split('|').concat([a.length, c(a, function (e) { return e._estado === 'Activo'; }), c(a, function (e) { return e._hp === 'Sí'; }), c(a, function (e) { return e._hv === 'Sí'; }),
        c(a, function (e) { return e._hi === 'Sí'; }), (a.reduce(function (s, e) { return s + e._area; }, 0) / 10000).toFixed(1).replace('.', ',')]).map(String);
    });
    var detalle = l.slice().sort(function (a, b) { return (a.provincia + a.canton + a.parroquia) < (b.provincia + b.canton + b.parroquia) ? -1 : 1; }).map(function (e) {
      var v = e.valores || {};
      return [e.id_evento + '\n' + e._evento + (e.posible_duplicado ? '\n(posible duplicado)' : ''),
        [e.parroquia, e.canton, e.provincia].filter(Boolean).join(', ') + (e.sector ? '\n' + e.sector : '') + '\n' + Number(e.lat).toFixed(5) + ', ' + Number(e.lon).toFixed(5),
        e._estado + '\n' + fechaLegible(e.ultima_obs),
        'Personas: ' + (e._hp || 'sin dato') + '\nViviendas: ' + (e._hv || 'sin dato') + '\nInfraestructura: ' + (e._hi === 'Sí' ? e._infra.join(', ') : (e._hi || 'sin dato')) + (e._area ? '\nÁrea: ' + (e._area / 10000).toFixed(2).replace('.', ',') + ' ha' : ''),
        v['Descripción de la Afectación'] || v['Descripción'] || ''];
    });
    toast('Generando el reporte…', 1500);
    ReportePDF.resumen({ alcance: textoFiltros(), indicadores: indicadoresAdmin(l), territorio: territorio, detalle: detalle })
      .then(function (b) { ofrecerArchivo(b, 'Reporte_afectaciones_SNGR_' + sello() + '.pdf', 'Reporte'); })
      .catch(function (e) { toast('No se pudo generar el reporte: ' + e.message); });
  }

  // ---------------- Reporte PDF y capas SHP de un evento o de una ficha ----------------
  // Convierte una ficha del teléfono al formato de evento del servidor (para el PDF y el SHP)
  function eventoDeFicha(f) {
    var v = f.valores, u = f.ubicacion || {};
    return {
      id_evento: f.id_evento_servidor || f.id_evento, tipo_evento: v['Tipo de Evento'] || 'Inundación', subtipo: v['Subtipo'] || '', provincia: v['Provincia'], canton: v['Cantón'], parroquia: v['Parroquia'],
      cod_parroquia: v['Código Parroquia'], sector: v['Sector'], lat: u.lat, lon: u.lon, metodo: u.metodo, precision: u.precision, estado: v['Estado del Evento'],
      ultima_obs: f.fecha_observacion, fecha_registro: f.tipo === 'INICIAL' ? f.fecha_observacion : '', tecnico_ultima: f.autor, valores: v, visitas: [],
      especialista: f.especialista || (f.autor === S.sesion.codigo && S.sesion.perfil && S.sesion.perfil.completo ? S.sesion.perfil : null), codigo_reporte: f.codigo_reporte || '',
      geometrias: (f.geometrias || []).filter(function (g) { return g.tipo !== 'Línea'; }).map(function (g) {
        var x = geomAServidor(g), fm = formaGeo(g.tipo);
        x.area_m2 = fm === 'poligono' ? Math.round(areaM2(g.coordenadas)) : ''; x.longitud_m = fm === 'linea' ? Math.round(longitud(g.coordenadas)) : ''; x.visita = f.id_visita;
        return x;
      })
    };
  }
  function datosReporte(e, fotos, tipoFicha, aviso) {
    var a = eventoAdmin(e);
    return {
      id_evento: a.id_evento, tipo_evento: a._tipo, evento: a._evento, fenomeno: a._fen, tipo_ficha: tipoFicha, aviso: aviso, provincia: a.provincia, canton: a.canton, parroquia: a.parroquia, cod: a.cod_parroquia,
      sector: a.sector, lat: Number(a.lat), lon: Number(a.lon), metodo: a.metodo, precision: a.precision, fecha: fechaCompleta(a.ultima_obs), tecnico: a.tecnico_ultima,
      v: Object.assign({}, a.valores || {}, { 'Estado del Evento': a._estado }), hayP: a._hp, hayV: a._hv, fotos: fotos || [],
      subtipo: a._subtipo, especialista: a.especialista || null, codigo: a.codigo_reporte || '', inspeccion: fechaCompleta(a.ultima_obs),
      ocurrencia: a.valores && a.valores['Fecha Ocurrencia'] ? fechaCompleta(a.valores['Fecha Ocurrencia'] + ':00-05:00') + (a.valores['Hora Aproximada'] === 'Sí' ? ' (hora aproximada)' : '') : '',
      caract: caractReporte(a._tipo, (a.valores || {})['Caracterización Técnica']), areaHa: a._area ? a._area / 10000 : 0,
      geoms: (a.geometrias || []).map(function (g) {
        var t = grupoGeo(g.tipo);
        return { tipo: t, geojson: g.geojson, nombre: nombreGeo(t), detalle: g.detalle || '', nota: g.nota || '',
          medida: g.area_m2 ? 'Área ' + Math.round(g.area_m2).toLocaleString('es') + ' m2 (' + (g.area_m2 / 10000).toFixed(2).replace('.', ',') + ' ha)' : g.longitud_m ? 'Longitud ' + metros(Number(g.longitud_m)) : '' };
      })
    };
  }
  // Variables técnicas con valor, en el orden del catálogo, más el volumen estimado de un movimiento en masa
  function caractReporte(tipo, c) {
    if (!c || typeof c !== 'object') return [];
    var filas = [];
    Variables.de(tipo, c).forEach(function (x) { var t = Variables.texto(x, x.t === 'multi' ? comoLista(c[x.k]) : c[x.k]); if (t) filas.push([x.k, t]); });
    var L = Number(c['Longitud']), A = Number(c['Ancho']), D = Number(c['Profundidad estimada de la superficie de falla']);
    if (L > 0 && A > 0 && D > 0) filas.push(['Volumen estimado (elipsoide: 0,52 × L × A × D)', String(Math.round(Math.PI / 6 * L * A * D)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m³']);
    return filas;
  }
  // Fecha con año y hora local de Ecuador, para los reportes
  function fechaCompleta(x) {
    if (!x) return '';
    var t = /^\d{4}-\d{2}-\d{2} /.test(x) ? new Date(x.replace(' ', 'T') + '-05:00').getTime() : new Date(x).getTime();
    if (isNaN(t)) return String(x);
    var d = new Date(t - 5 * 3600e3).toISOString();
    return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) + ' ' + d.slice(11, 16);
  }

  // Imagen del mapa para el reporte: mapa base SNGR (datos de OpenStreetMap) con el sitio y la afectación encima.
  // Usa las teselas descargadas en el teléfono o, con señal, las del servidor. Si no hay mapa, devuelve null.
  // Fondos con señal para el reporte: OpenStreetMap o la imagen satelital de Esri, según el fondo elegido en el mapa
  var FONDOS_REPORTE = {
    // OpenStreetMap hasta el zoom 15: más cerca, en zonas rurales casi no hay datos y el mapa queda vacío; el satelital tiene detalle hasta el 17
    base: { zmax: 15, url: function (z, x, y) { return 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png'; }, atrib: '© colaboradores de OpenStreetMap' },
    satelite: { zmax: 17, url: function (z, x, y) { return CONFIG.TESELAS_SATELITE.replace('{z}', z).replace('{y}', y).replace('{x}', x); }, atrib: CONFIG.TESELAS_SATELITE_ATRIB }
  };
  // Teselas compuestas en un lienzo (con señal), con la afectación encima
  function imagenOSM(d, ANCHO, ALTO, fondo) {
    var F = FONDOS_REPORTE[fondo] || FONDOS_REPORTE.base;
    var pts = puntosReporte(d);
    function px(lat, lon, z) { var n = 256 * Math.pow(2, z), r = lat * Math.PI / 180; return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; }
    var z = 18, lat0 = d.lat;
    var la = pts.map(function (p) { return p[0]; }), lo = pts.map(function (p) { return p[1]; });
    var b = [Math.min.apply(null, la), Math.min.apply(null, lo), Math.max.apply(null, la), Math.max.apply(null, lo)];
    for (; z > 3; z--) {
      var a = px(b[2], b[1], z), c = px(b[0], b[3], z);
      if ((c[0] - a[0]) * 1.4 <= ANCHO && (c[1] - a[1]) * 1.4 <= ALTO && z <= F.zmax) break;
    }
    var cen = px((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, z), x0 = cen[0] - ANCHO / 2, y0 = cen[1] - ALTO / 2;
    var tx0 = Math.floor(x0 / 256), ty0 = Math.floor(y0 / 256), tx1 = Math.floor((x0 + ANCHO) / 256), ty1 = Math.floor((y0 + ALTO) / 256);
    var cv = document.createElement('canvas'); cv.width = ANCHO; cv.height = ALTO;
    var g = cv.getContext('2d'); g.fillStyle = '#f2efe9'; g.fillRect(0, 0, ANCHO, ALTO);
    var lista = [];
    for (var tx = tx0; tx <= tx1; tx++) for (var ty = ty0; ty <= ty1; ty++) lista.push([tx, ty]);
    var cargadas = 0;
    return Promise.all(lista.map(function (t) {
      return new Promise(function (ok) {
        var img = new Image(), fin = setTimeout(function () { ok(); }, 10000);
        img.crossOrigin = 'anonymous';
        img.onload = function () { clearTimeout(fin); try { g.drawImage(img, t[0] * 256 - x0, t[1] * 256 - y0, 256, 256); cargadas++; } catch (e) {} ok(); };
        img.onerror = function () { clearTimeout(fin); ok(); };
        img.src = F.url(z, t[0], t[1]);
      });
    })).then(function () {
      if (cargadas < lista.length * 0.6) return null;
      var P = function (lat, lon) { var q = px(lat, lon, z); return [q[0] - x0, q[1] - y0]; };
      dibujarAfectacion(g, d, P, 156543.03392 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, z), ANCHO, ALTO, F.atrib);
      try { return { datos: cv.toDataURL('image/jpeg', 0.88), w: ANCHO, h: ALTO }; } catch (e) { return null; }
    });
  }
  function puntosReporte(d) {
    var pts = [[d.lat, d.lon]];
    d.geoms.forEach(function (g) { var gj = g.geojson, cs = gj.type === 'Polygon' ? gj.coordinates[0] : gj.type === 'LineString' ? gj.coordinates : [gj.coordinates]; cs.forEach(function (c) { pts.push([c[1], c[0]]); }); });
    return pts;
  }
  // Área afectada, líneas, puntos críticos, sitio, escala gráfica, norte y atribución sobre el mapa de fondo
  function dibujarAfectacion(g, d, P, mpp, ANCHO, ALTO, atrib) {
    var k = Math.max(0.6, Math.min(1.3, ANCHO / 1200));
    g.lineJoin = 'round'; g.lineCap = 'round';
    d.geoms.forEach(function (gm) {
      var gj = gm.geojson;
      g.setLineDash([]);
      if (gj.type === 'Polygon') {
        g.beginPath(); gj.coordinates[0].forEach(function (c, i) { var p = P(c[1], c[0]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
        g.fillStyle = 'rgba(214,40,40,0.25)'; g.fill(); g.strokeStyle = '#C00000'; g.lineWidth = 4 * k; g.stroke();
      } else if (gj.type === 'LineString') {
        g.beginPath(); gj.coordinates.forEach(function (c, i) { var p = P(c[1], c[0]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
        g.strokeStyle = '#ffffff'; g.lineWidth = 11 * k; g.stroke();
        g.strokeStyle = gm.tipo === 'Cauce desbordado' ? '#1f77b4' : '#2F338F'; g.lineWidth = 7 * k;
        if (gm.tipo === 'Cauce desbordado') g.setLineDash([22 * k, 14 * k]); if (gm.tipo === 'Otra línea') g.setLineDash([6 * k, 10 * k]);
        g.stroke(); g.setLineDash([]);
      } else {
        var q = P(gj.coordinates[1], gj.coordinates[0]), r = 13 * k;
        g.beginPath(); g.moveTo(q[0], q[1] - r); g.lineTo(q[0] + r, q[1]); g.lineTo(q[0], q[1] + r); g.lineTo(q[0] - r, q[1]); g.closePath();
        g.fillStyle = '#2F338F'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3 * k; g.stroke();
      }
    });
    var s = P(d.lat, d.lon), m = k;
    g.beginPath(); g.moveTo(s[0], s[1]); g.bezierCurveTo(s[0] - 9 * m, s[1] - 18 * m, s[0] - 22 * m, s[1] - 26 * m, s[0] - 22 * m, s[1] - 42 * m); g.arc(s[0], s[1] - 42 * m, 22 * m, Math.PI, 0); g.bezierCurveTo(s[0] + 22 * m, s[1] - 26 * m, s[0] + 9 * m, s[1] - 18 * m, s[0], s[1]); g.closePath();
    g.fillStyle = '#D62828'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4 * m; g.stroke();
    g.beginPath(); g.arc(s[0], s[1] - 42 * m, 8 * m, 0, 2 * Math.PI); g.fillStyle = '#fff'; g.fill();
    var largo = 10; [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].forEach(function (o) { if (o / mpp <= ANCHO / 4) largo = o; });
    var lp = largo / mpp, xa = 24 * k, ya = ALTO - 28 * k;
    g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(xa - 10 * k, ya - 36 * k, lp + 20 * k, 48 * k);
    g.strokeStyle = '#111'; g.lineWidth = 4 * k; g.beginPath(); g.moveTo(xa, ya - 9 * k); g.lineTo(xa, ya); g.lineTo(xa + lp, ya); g.lineTo(xa + lp, ya - 9 * k); g.stroke();
    g.fillStyle = '#111'; g.font = 'bold ' + Math.round(22 * k) + 'px sans-serif'; g.textAlign = 'center'; g.fillText(largo >= 1000 ? largo / 1000 + ' km' : largo + ' m', xa + lp / 2, ya - 14 * k);
    g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(ANCHO - 62 * k, 12 * k, 50 * k, 72 * k);
    g.fillStyle = '#2F338F'; g.beginPath(); g.moveTo(ANCHO - 37 * k, 20 * k); g.lineTo(ANCHO - 51 * k, 54 * k); g.lineTo(ANCHO - 23 * k, 54 * k); g.closePath(); g.fill();
    g.font = 'bold ' + Math.round(22 * k) + 'px sans-serif'; g.fillText('N', ANCHO - 37 * k, 76 * k);
    g.font = Math.round(16 * k) + 'px sans-serif'; var aw = g.measureText(atrib).width;
    g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(ANCHO - aw - 16 * k, ALTO - 26 * k, aw + 16 * k, 26 * k);
    g.fillStyle = '#333'; g.textAlign = 'right'; g.fillText(atrib, ANCHO - 8 * k, ALTO - 8 * k);
  }
  function imagenMapaReporte(d, ANCHO, ALTO) {
    ANCHO = ANCHO || 1500; ALTO = ALTO || 760;
    var pts = [[d.lat, d.lon]];
    d.geoms.forEach(function (g) { var gj = g.geojson, cs = gj.type === 'Polygon' ? gj.coordinates[0] : gj.type === 'LineString' ? gj.coordinates : [gj.coordinates]; cs.forEach(function (c) { pts.push([c[1], c[0]]); }); });
    var div = document.createElement('div');
    div.style.cssText = 'position:fixed;left:-30000px;top:0;width:' + ANCHO + 'px;height:' + ALTO + 'px;';
    document.body.appendChild(div);
    var mapa = L.map(div, { zoomControl: false, attributionControl: false, fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false, inertia: false, maxZoom: 19, zoomSnap: 0.25 });
    var b = L.latLngBounds(pts);
    // Mapa base SNGR descargado: tiene datos hasta el zoom 15
    if (pts.length === 1 || b.getNorthEast().distanceTo(b.getSouthWest()) < 120) mapa.setView([d.lat, d.lon], 15);
    else mapa.fitBounds(b.pad(0.18), { maxZoom: 15 });
    function limpiar() { try { mapa.remove(); } catch (x) {} div.remove(); }
    // Sin señal solo hay fondo si el área está descargada
    var c = mapa.getCenter(), z = Math.min(15, mapa.getZoom()), n = Math.pow(2, z);
    var tx = Math.floor((c.lng + 180) / 360 * n), r = c.lat * Math.PI / 180, ty = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
    var hay = navigator.onLine ? Promise.resolve(true) : MapaBase.fuente.getZxy(z, tx, ty).then(function (t) { return !!t; }).catch(function () { return false; });
    return hay.then(function (si) {
      if (!si) { limpiar(); return null; }
      return new Promise(function (ok) {
        var capa = MapaBase.capa(), listo = false;
        var fin = function () { if (listo) return; listo = true; setTimeout(function () { ok(componer()); }, 400); };
        capa.on('load', fin); setTimeout(fin, 12000);
        capa.addTo(mapa);
      });
    }).then(function (img) { limpiar(); return img; }, function () { limpiar(); return null; });

    function componer() {
      var cv = document.createElement('canvas'); cv.width = ANCHO; cv.height = ALTO;
      var g = cv.getContext('2d'); g.fillStyle = '#f2efe9'; g.fillRect(0, 0, ANCHO, ALTO);
      var caja = div.getBoundingClientRect(), dib = 0;
      $$('.leaflet-tile-pane canvas, .leaflet-tile-pane img', div).forEach(function (t) {
        var rc = t.getBoundingClientRect();
        try { g.drawImage(t, rc.left - caja.left, rc.top - caja.top, rc.width, rc.height); dib++; } catch (x) {}
      });
      if (!dib) return null;
      var P = function (lat, lon) { var p = mapa.latLngToContainerPoint([lat, lon]); return [p.x, p.y]; };
      var mpp = mapa.containerPointToLatLng([0, ALTO / 2]).distanceTo(mapa.containerPointToLatLng([100, ALTO / 2])) / 100;
      dibujarAfectacion(g, d, P, mpp, ANCHO, ALTO, 'Mapa base SNGR · datos © colaboradores de OpenStreetMap');
      return { datos: cv.toDataURL('image/jpeg', 0.85), w: ANCHO, h: ALTO };
    }
  }
  // Mapa del reporte inicial (vertical), con el fondo elegido en el mapa: satelital u OpenStreetMap con señal.
  // Si el satelital no carga se usa OpenStreetMap; sin señal, el mapa base SNGR descargado; si no hay, croquis.
  function conMapa(d, fondo) {
    var W = 640, H = 720;
    fondo = fondo || S.fondoMapa;
    var osm = !navigator.onLine ? Promise.resolve(null) : imagenOSM(d, W, H, fondo).catch(function () { return null; }).then(function (m) {
      return m || (fondo === 'satelite' ? imagenOSM(d, W, H, 'base').catch(function () { return null; }) : null);
    });
    return osm.then(function (m) { return m || imagenMapaReporte(d, W, H); }).then(function (m) { d.mapa = m; return d; }).catch(function () { return d; });
  }
  function nombreArchivo(base, id, ext) { return base + '_' + String(id).replace(/[^A-Za-z0-9-]/g, '') + '_' + sello() + '.' + ext; }
  // PDF de una ficha del teléfono (antes o después de enviarla)
  function generarPdfFicha(f, aviso) {
    return DB.porIndice('fotos', 'id_visita', f.id_visita).then(function (fs) {
      var tipo = f.tipo === 'INICIAL' ? 'Registro inicial' : f.tipo === 'ACTUALIZACION' ? 'Actualización' : 'Corrección';
      if (aviso == null) aviso = f.estado === 'enviada' ? '' : 'Ficha aún no enviada al servidor (' + ({ borrador: 'borrador', pendiente: 'pendiente de envío', error: 'con error' }[f.estado] || f.estado) + ').';
      return conMapa(datosReporte(eventoDeFicha(f), fs.filter(function (x) { return x.blob; }), tipo, aviso), f.fondo_mapa).then(ReportePDF.inicial);
    });
  }
  function nombreReporte(f) { return (f.codigo_reporte || nombreArchivo('Reporte', f.id_evento, '')).replace(/\.$/, ''); }
  function pdfDeFicha(f) {
    if (!f.ubicacion || f.ubicacion.lat == null) { toast('La ficha aún no tiene ubicación'); return; }
    toast('Generando el reporte…', 1500);
    generarPdfFicha(f).then(function (b) { ofrecerArchivo(b, nombreReporte(f) + '.pdf', 'Reporte inicial'); })
      .catch(function (e) { toast('No se pudo generar el reporte: ' + e.message); });
  }
  // Al enviar el reporte se generan el PDF y las capas SHP; se guardan en el teléfono y se suben al servidor después de la ficha
  function prepararArchivos(f) {
    if (f.tipo === 'CORRECCION' || !f.ubicacion || f.ubicacion.lat == null) return Promise.resolve();
    var base = nombreReporte(f), lista = [];
    return generarPdfFicha(f, '').then(function (pdf) { if (pdf) lista.push({ tipo: 'PDF', nombre: base + '.pdf', blob: pdf, estado: 'pendiente' }); })
      .catch(function (e) { informarError('reporte-pdf', e && (e.stack || e.message) || e); })
      .then(function () {
        try { var shp = capasShp([eventoAdmin(eventoDeFicha(f))]); if (shp) lista.push({ tipo: 'SHP', nombre: base + '_SHP.zip', blob: shp, estado: 'pendiente' }); }
        catch (e) { informarError('reporte-shp', e && (e.stack || e.message) || e); }
        if (!lista.length) return;
        return DB.kvSet('arch:' + f.id_visita, lista).then(function () { return DB.kvGet('archCola'); }).then(function (c) {
          c = (c || []).filter(function (x) { return x !== f.id_visita; }); c.push(f.id_visita); return DB.kvSet('archCola', c);
        });
      });
  }
  function shpDeFicha(f) {
    if (!f.ubicacion || f.ubicacion.lat == null) { toast('La ficha aún no tiene ubicación'); return; }
    ofrecerArchivo(capasShp([eventoAdmin(eventoDeFicha(f))]), nombreArchivo('Capas_SHP', f.id_evento, 'zip'), 'Capas SHP de la ficha');
  }
  function pdfDeEvento(e) {
    toast('Generando el reporte…', 1500);
    conMapa(datosReporte(e, [], 'Situación según la última visita', 'Las fotos de este evento están en la carpeta de Drive del registro.')).then(ReportePDF.inicial)
      .then(function (b) { ofrecerArchivo(b, e.codigo_reporte ? e.codigo_reporte + '.pdf' : nombreArchivo('Reporte', e.id_evento, 'pdf'), 'Reporte del evento'); })
      .catch(function (x) { toast('No se pudo generar el reporte: ' + x.message); });
  }
  function shpDeEvento(e) { ofrecerArchivo(capasShp([eventoAdmin(e)]), nombreArchivo('Capas_SHP', e.id_evento, 'zip'), 'Capas SHP del evento'); }
  // El archivo se ofrece en una ventana: Descargar lo guarda en Descargas; Compartir lo envía por WhatsApp, correo o Drive
  function ofrecerArchivo(blob, nombre, titulo) {
    if (!blob) { toast('No hay datos para generar el archivo'); return; }
    var archivo = null; try { archivo = new File([blob], nombre, { type: blob.type }); } catch (x) {}
    var puede = !!(archivo && navigator.canShare && navigator.canShare({ files: [archivo] }));
    var m = modal('<h2>' + esc(titulo) + ' listo</h2><p class="muted">' + esc(nombre) + ' · ' + Math.max(1, Math.round(blob.size / 1024)) + ' KB</p>' +
      '<button class="btn primario" id="mDesc">Descargar</button>' + (puede ? '<button class="btn" id="mComp">Compartir (WhatsApp, correo, Drive)</button>' : '') +
      '<button class="btn" id="mCerrar">Cerrar</button>');
    $('#mDesc', m).onclick = function () {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast('Guardado en Descargas');
    };
    if (puede) $('#mComp', m).onclick = function () { navigator.share({ files: [archivo], title: nombre }).catch(function () {}); };
    $('#mCerrar', m).onclick = cerrarModal;
  }

  function vistaElegirEvento() {
    limpiarVista(); marcar('elegir'); titulo('Actualizar un evento', vistaInicio);
    var eventos = listaEventos().filter(function (e) { return e.estado !== 'Cerrado'; });
    function pintar() {
      eventos.forEach(function (e) { e._d = ultimaPos ? distancia(ultimaPos.lat, ultimaPos.lon, e.lat, e.lon) : null; });
      eventos.sort(function (a, b) {
        if (a._d != null && b._d != null) return a._d - b._d;
        return msDe(b.ultima_obs) - msDe(a.ultima_obs);
      });
      $('#lista').innerHTML = eventos.length ? eventos.map(itemEvento).join('') : '<p class="muted">No hay eventos vigentes descargados en este teléfono.</p>';
      $$('#lista .item').forEach(function (b) {
        b.onclick = function () { var e = eventos.find(function (x) { return x.id_evento === b.getAttribute('data-id'); }); nuevaFicha('ACTUALIZACION', e); };
      });
    }
    $('#vista').innerHTML = '<p class="muted" id="posMsg">Buscando su ubicación para ordenar por cercanía…</p>' +
      '<div class="fila-btn" style="margin-bottom:12px"><button class="btn chico" id="verMapa">Ver en el mapa</button></div>' +
      '<div id="mapaEv" class="mapa chico" hidden></div><div id="lista"></div>';
    pintar();
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (p) {
        ultimaPos = { lat: p.coords.latitude, lon: p.coords.longitude };
        $('#posMsg') && ($('#posMsg').textContent = 'Ordenados por distancia a su ubicación.');
        pintar();
      }, function () { $('#posMsg') && ($('#posMsg').textContent = 'Sin ubicación: ordenados por la visita más reciente.'); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }
    $('#verMapa').onclick = function () {
      var d = $('#mapaEv'); d.hidden = !d.hidden;
      if (!d.hidden && !S.mapa) {
        S.mapa = crearMapa(d);
        var grupo = L.featureGroup().addTo(S.mapa);
        eventos.forEach(function (e) {
          L.circleMarker([e.lat, e.lon], { radius: 10, color: '#fff', weight: 2, fillColor: COLOR_ESTADO[e.estado] || '#555', fillOpacity: 1 })
            .bindPopup('<b>' + esc(e.sector || e.parroquia) + '</b><br>' + esc(e.estado) + '<br><button class="btn chico primario" data-sel="' + esc(e.id_evento) + '">Actualizar este</button>')
            .addTo(grupo);
        });
        if (ultimaPos) L.circleMarker([ultimaPos.lat, ultimaPos.lon], { radius: 7, color: '#013254', fillColor: '#60a5fa', fillOpacity: 1 }).addTo(S.mapa);
        if (eventos.length) S.mapa.fitBounds(grupo.getBounds().pad(0.3), { maxZoom: 17 });
        agregarLeyenda(S.mapa);
        S.mapa.on('popupopen', function (ev) {
          var b = ev.popup.getElement().querySelector('[data-sel]');
          if (b) b.onclick = function () { nuevaFicha('ACTUALIZACION', eventos.find(function (x) { return x.id_evento === b.getAttribute('data-sel'); })); };
        });
      }
    };
  }
  function itemEvento(e) {
    var chips = '<span class="chip">' + esc(e.estado) + '</span>';
    if (e._d != null) chips += '<span class="chip azul">a ' + metros(e._d) + '</span>';
    if (e.local) chips += '<span class="chip amb">Solo en este teléfono</span>';
    if (e.posible_duplicado) chips += '<span class="chip amb">Posible duplicado</span>';
    if (e.cierre === 'SOLICITADO') chips += '<span class="chip azul">Cierre solicitado</span>';
    if (e.cierre === 'RECHAZADO') chips += '<span class="chip rojo">Cierre rechazado: ' + esc(e.rechazo_cierre) + '</span>';
    return '<button class="item ' + esc(e.estado) + '" data-id="' + esc(e.id_evento) + '"><div class="t">' + esc(e.sector || 'Sin sector') + '</div>' +
      '<div class="s">' + esc(e.parroquia) + ', ' + esc(e.canton) + ' · última visita ' + fechaLegible(e.ultima_obs) + (e.tecnico_ultima ? ' por ' + esc(e.tecnico_ultima) : '') + '</div>' + chips + '</button>';
  }

  // ----------------------------------------------------------------
  // Fichas: creación y guardado
  // ----------------------------------------------------------------
  // Código del reporte: RI, iniciales del primer nombre y del primer apellido, fecha y hora de la inspección
  function iniciales(p) {
    var x = function (t) { return String(t || '').trim().charAt(0); };
    var s = p ? x(p.nombres) + x(p.apellidos) : String(S.sesion.nombre || '').split(/\s+/).slice(0, 2).map(x).join('');
    s = s.toUpperCase().replace(/Ñ/g, '\u0000').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0000/g, 'Ñ').replace(/[^A-ZÑ]/g, '');
    return s || 'X';
  }
  function codigoReporte(f) {
    var d = new Date(new Date(f.fecha_observacion).getTime() - 5 * 3600e3).toISOString();
    return 'RI-' + iniciales(f.especialista) + '-' + d.slice(0, 10).replace(/-/g, '') + '-' + d.slice(11, 16).replace(':', '');
  }
  function nuevaFicha(tipo, evento, origen) {
    var f = {
      id_visita: uuid(), tipo: tipo, estado: 'borrador', autor: S.sesion.codigo,
      creada: ahoraISO(), actualizada: ahoraISO(), fecha_observacion: ahoraISO(), paso: 1, pasos6: true, pasos8: true,
      valores: clon(VACIO), ubicacion: null, geometrias: [], evento_vinculado: '', base: null,
      especialista: S.sesion.perfil && S.sesion.perfil.completo ? clon(S.sesion.perfil) : null
    };
    f.codigo_reporte = codigoReporte(f);
    if (tipo === 'INICIAL') {
      f.id_evento = idEvento();
    } else if (tipo === 'ACTUALIZACION') {
      f.id_evento = evento.id_evento;
      f.valores = Object.assign(clon(VACIO), clon(evento.valores || {}));
      f.valores['Solicitud de Cierre'] = ''; f.valores['Justificación de Baja'] = ''; f.valores['Descripción'] = '';
      f.valores['Cantón'] = evento.canton; f.valores['Parroquia'] = evento.parroquia; f.valores['Sector'] = evento.sector;
      f.valores['Provincia'] = evento.provincia || ''; f.valores['Código Parroquia'] = codPar(evento.cod_parroquia);
      f.valores['Tipo de Evento'] = evento.tipo_evento || 'Inundación'; f.valores['Subtipo'] = evento.subtipo || '';
      if (CATALOGOS['Estado del Evento'].indexOf(f.valores['Estado del Evento']) < 0) f.valores['Estado del Evento'] = '';
      f.base = clon(f.valores);
      f.ubicacion = { lat: evento.lat, lon: evento.lon, precision: null, metodo: evento.metodo || 'GPS', delEvento: true };
      f.geometrias = (evento.geometrias || []).map(geomDeServidor);
      f.geoBase = firmasGeo(f.geometrias);
      f.evento_ref = { sector: evento.sector, estado: evento.estado, cierre: evento.cierre, rechazo: evento.rechazo_cierre };
    } else if (tipo === 'CORRECCION') {
      f.id_evento = origen.id_evento_servidor || origen.id_evento;
      f.corrige_visita = origen.id_visita;
      f.tipo_original = origen.tipo;
      f.valores = clon(origen.valores);
      f.base = clon(origen.valores);
      f.ubicacion = clon(origen.ubicacion);
      f.ubicacion_base = clon(origen.ubicacion);
      f.geometrias = clon(origen.geometrias || []);
      f.geometrias.forEach(function (g) { g.tipo = grupoGeo(g.tipo); });
      f.geometrias_base = JSON.stringify(firmasGeo(f.geometrias));
      f.geoBase = firmasGeo(f.geometrias);
    }
    S.ficha = f; S.paso = 1;
    guardar().then(function () { vistaPaso(1); });
  }
  var guardando = Promise.resolve();
  function guardar() {
    var f = S.ficha; if (!f) return Promise.resolve();
    f.actualizada = ahoraISO(); f.paso = S.paso;
    guardando = guardando.then(function () { return DB.put('fichas', clon(f)); }).then(function () {
      var i = S.fichas.findIndex(function (x) { return x.id_visita === f.id_visita; });
      if (i >= 0) S.fichas[i] = clon(f); else S.fichas.push(clon(f));
    });
    return guardando;
  }
  function abrirFicha(f, paso) {
    S.ficha = clon(f);
    if (S.ficha.estado === 'pendiente' || S.ficha.estado === 'error') S.ficha.estado = 'borrador'; // sale de la cola mientras se edita
    if (!S.ficha.pasos6) { S.ficha.pasos6 = true; if (S.ficha.paso === 6) S.ficha.paso = 1; else if (S.ficha.paso === 7) S.ficha.paso = 6; }
    // Versión 2.6: se agregan la caracterización técnica (paso 3) y las conclusiones (paso 7)
    if (!S.ficha.pasos8) { S.ficha.pasos8 = true; var pa = S.ficha.paso || 1; S.ficha.paso = pa >= 6 ? 8 : pa >= 3 ? pa + 1 : pa; }
    if (!S.ficha.codigo_reporte && S.ficha.tipo !== 'CORRECCION') { if (!S.ficha.especialista && S.ficha.autor === S.sesion.codigo && S.sesion.perfil && S.sesion.perfil.completo) S.ficha.especialista = clon(S.sesion.perfil); S.ficha.codigo_reporte = codigoReporte(S.ficha); }
    S.paso = Math.min(Math.max(paso || S.ficha.paso || 1, 1), PASOS.length);
    guardar().then(function () { vistaPaso(S.paso); });
  }

  // ----------------------------------------------------------------
  // Asistente de pasos
  // ----------------------------------------------------------------
  var PASOS = [
    { t: 'Ubicación y áreas afectadas', f: pasoUbicacionZonas },
    { t: 'Evento', f: pasoEvento },
    { t: 'Caracterización técnica', f: pasoCaracterizacion },
    { t: 'Personas y viviendas', f: pasoPersonas },
    { t: 'Servicios e infraestructura', f: pasoServicios },
    { t: 'Necesidades inmediatas', f: pasoMedios },
    { t: 'Conclusiones y recomendaciones', f: pasoConclusiones },
    { t: 'Fotos y envío', f: pasoEnvio }
  ];
  var PASO_ENVIO = 8;
  function nombreTipo(f) {
    return f.tipo === 'INICIAL' ? 'Evento nuevo' : f.tipo === 'ACTUALIZACION' ? 'Actualización' : 'Corrección';
  }
  function vistaPaso(n) {
    limpiarVista(); marcar('ficha');
    S.paso = n;
    var f = S.ficha;
    titulo(nombreTipo(f) + ' · ' + n + '/' + PASOS.length, function () { guardar().then(vistaInicio); toast('Borrador guardado'); });
    var prog = '<div class="progreso">' + PASOS.map(function (p, i) { return '<span class="' + (i < n ? 'hecho' : '') + '"></span>'; }).join('') + '</div>';
    var cab = '';
    if (f.tipo !== 'INICIAL') {
      cab = '<div class="aviso info">' + (f.tipo === 'ACTUALIZACION' ? 'Actualiza el evento' : 'Corrige su visita del evento') + ' <b>' + esc(f.valores['Sector'] || f.id_evento) + '</b>. ' +
        (f.tipo === 'ACTUALIZACION' ? 'Los valores vienen de la última visita: cambie solo lo que cambió.' : 'Cambie solo los datos que estaban errados.') + '</div>';
      if (f.evento_ref && f.evento_ref.cierre === 'RECHAZADO') cab += '<div class="aviso alerta">El administrador rechazó el cierre: ' + esc(f.evento_ref.rechazo) + '.</div>';
    }
    $('#vista').innerHTML = prog + '<h2 class="paso-titulo">' + PASOS[n - 1].t + '</h2>' + cab + '<div id="cuerpo"></div>';
    PASOS[n - 1].f($('#cuerpo'));
    $('#navpasos').innerHTML = '<div class="navpasos">' +
      (n > 1 ? '<button class="btn" id="ant">‹ Atrás</button>' : '<button class="btn" id="ant">Salir</button>') +
      (n < PASOS.length ? '<button class="btn primario" id="sig">Siguiente ›</button>' : '') + '</div>';
    $('#ant').onclick = function () { guardar(); if (n > 1) vistaPaso(n - 1); else { toast('Borrador guardado'); vistaInicio(); } };
    if ($('#sig')) $('#sig').onclick = function () { guardar(); vistaPaso(n + 1); };
  }
  function cambiar(campo, valor) {
    S.ficha.valores[campo] = valor;
    guardar();
  }

  // Botones de opción única (toque de nuevo para quitar)
  function campoOpciones(campo, opciones, etiqueta, extra) {
    extra = extra || {};
    var v = S.ficha.valores[campo];
    return '<div class="campo" data-campo="' + esc(campo) + '"><div class="etq">' + esc(etiqueta || campo) +
      (extra.oblig ? ' <span class="oblig">*</span>' : '') + (extra.info ? botonInfo(extra.info) : '') + '</div>' +
      '<div class="opciones' + (extra.una ? ' una' : '') + '">' + opciones.map(function (o) {
        return '<button type="button" class="op' + (v === o ? ' sel' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>';
      }).join('') + '</div></div>';
  }
  function campoMulti(campo, opciones, etiqueta) {
    var v = S.ficha.valores[campo] || [];
    return '<div class="campo" data-multi="' + esc(campo) + '"><div class="etq">' + esc(etiqueta || campo) + '</div><div class="opciones">' +
      opciones.map(function (o) { return '<button type="button" class="op' + (v.indexOf(o) >= 0 ? ' sel' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div></div>';
  }
  function enlazarOpciones(raiz, alCambiar) {
    $$('[data-campo] .op', raiz).forEach(function (b) {
      b.onclick = function () {
        var cont = b.closest('[data-campo]'), campo = cont.getAttribute('data-campo'), v = b.getAttribute('data-v');
        var nuevo = S.ficha.valores[campo] === v ? '' : v;
        cambiar(campo, nuevo);
        $$('.op', cont).forEach(function (x) { x.classList.toggle('sel', x.getAttribute('data-v') === nuevo); });
        alCambiar && alCambiar(campo, nuevo);
      };
    });
    $$('[data-multi] .op', raiz).forEach(function (b) {
      b.onclick = function () {
        var cont = b.closest('[data-multi]'), campo = cont.getAttribute('data-multi'), v = b.getAttribute('data-v');
        var lista = (S.ficha.valores[campo] || []).slice();
        var i = lista.indexOf(v);
        if (i >= 0) lista.splice(i, 1);
        else if (v === 'Ninguna') lista = ['Ninguna'];
        else { lista = lista.filter(function (x) { return x !== 'Ninguna'; }); lista.push(v); }
        cambiar(campo, lista);
        $$('.op', cont).forEach(function (x) { x.classList.toggle('sel', lista.indexOf(x.getAttribute('data-v')) >= 0); });
        alCambiar && alCambiar(campo, lista);
      };
    });
  }

  // Contador con botones + y −, "sin dato" y "Ninguno"
  function contador(campo, opts) {
    opts = opts || {};
    var v = S.ficha.valores[campo];
    var oblig = CIFRAS_OBLIGATORIAS.indexOf(campo) >= 0;
    var previo = S.ficha.base && S.ficha.base[campo] !== '' && S.ficha.base[campo] != null ? S.ficha.base[campo] : null;
    return '<div class="contador' + (oblig && v === '' ? ' falta' : '') + '" data-cont="' + esc(campo) + '" data-paso="' + (opts.paso || 1) + '">' +
      '<div class="cab"><span>' + esc(ETIQUETAS[campo] || campo) + (oblig ? ' <span class="oblig">*</span>' : '') + '</span>' +
      (previo != null && S.ficha.tipo === 'ACTUALIZACION' ? '<span class="previo">antes: ' + String(previo).replace('.', ',') + '</span>' : '') + '</div>' +
      '<div class="fila"><button type="button" class="menos" aria-label="Restar">−</button>' +
      '<button type="button" class="valor' + (v === '' ? ' sindato' : '') + '">' + (v === '' ? 'Sin dato' : String(v).replace('.', ',')) + '</button>' +
      '<button type="button" class="mas" aria-label="Sumar">+</button></div>' +
      '<div class="extras"><button type="button" class="ninguno' + (v === 0 ? ' sel' : '') + '">Ninguno</button>' +
      (opts.paso === 0.5 ? '' : '<button type="button" data-suma="5">+5</button><button type="button" data-suma="10">+10</button>') +
      '<button type="button" class="borrar">Sin dato</button></div></div>';
  }
  var GRAVES = ['Personas Fallecidas', 'Personas Desaparecidas'];
  function enlazarContadores(raiz, alCambiar) {
    $$('[data-cont]', raiz).forEach(function (c) {
      var campo = c.getAttribute('data-cont'), paso = Number(c.getAttribute('data-paso'));
      function poner(n) {
        if (n !== '' && n < 0) n = 0;
        if (n !== '' && paso === 0.5) n = Math.round(n * 2) / 2;
        var antes = S.ficha.valores[campo];
        var aplicar = function () {
          cambiar(campo, n);
          var vb = $('.valor', c);
          vb.textContent = n === '' ? 'Sin dato' : String(n).replace('.', ',');
          vb.classList.toggle('sindato', n === '');
          $('.ninguno', c).classList.toggle('sel', n === 0);
          c.classList.toggle('falta', CIFRAS_OBLIGATORIAS.indexOf(campo) >= 0 && n === '');
          alCambiar && alCambiar(campo, n);
        };
        if (GRAVES.indexOf(campo) >= 0 && n > 0 && !(antes > 0)) {
          confirmar('¿Confirma que hay ' + (campo === 'Personas Fallecidas' ? 'personas fallecidas' : 'personas desaparecidas') + ' en este sitio?', 'Sí, confirmo').then(function (ok) { if (ok) aplicar(); });
        } else aplicar();
      }
      function actual() { var v = S.ficha.valores[campo]; return v === '' ? null : Number(v); }
      $('.mas', c).onclick = function () { var a = actual(); poner(a == null ? (paso === 0.5 ? 0.5 : 1) : a + paso); };
      $('.menos', c).onclick = function () { var a = actual(); if (a == null) return; poner(Math.max(0, a - paso)); };
      $('.ninguno', c).onclick = function () { poner(0); };
      $('.borrar', c).onclick = function () { poner(''); };
      $$('[data-suma]', c).forEach(function (b) { b.onclick = function () { var a = actual() || 0; poner(a + Number(b.getAttribute('data-suma'))); }; });
      $('.valor', c).onclick = function () {
        var m = modal('<h2>' + esc(ETIQUETAS[campo] || campo) + '</h2><input type="number" inputmode="' + (paso === 0.5 ? 'decimal' : 'numeric') + '" min="0" step="' + paso + '" id="mNum" value="' + (actual() == null ? '' : actual()) + '">' +
          '<div class="fila-btn" style="margin-top:14px"><button class="btn" id="mNo">Cancelar</button><button class="btn primario" id="mSi">Aceptar</button></div>');
        var inp = $('#mNum', m); setTimeout(function () { inp.focus(); }, 50);
        $('#mNo', m).onclick = cerrarModal;
        $('#mSi', m).onclick = function () {
          var t = inp.value.replace(',', '.').trim();
          cerrarModal();
          if (t === '') return poner('');
          var n = Number(t); if (isNaN(n) || n < 0) return toast('Número no válido');
          if (paso !== 0.5) n = Math.round(n);
          poner(n);
        };
      };
    });
  }

  // ---------------- Paso 1: Ubicación ----------------
  // Listas territoriales desde DPA (datos/dpa.js): provincia > cantón > parroquia, con códigos CONALI
  function opcionesDPA(dic, sel, vacio) {
    return '<option value="">' + vacio + '</option>' + Object.keys(dic).sort(function (a, b) { return nombreDPA(dic[a]).localeCompare(nombreDPA(dic[b]), 'es'); })
      .map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(nombreDPA(dic[k])) + '</option>'; }).join('');
  }
  function nombreDPA(x) { return typeof x === 'string' ? x : x.n; }
  function fijarParroquia(cod) {
    var v = S.ficha.valores;
    if (!cod) { v['Código Parroquia'] = ''; v['Parroquia'] = ''; return; }
    var pv = DPA[cod.slice(0, 2)], ca = pv && pv.c[cod.slice(0, 4)];
    if (!ca || !ca.p[cod]) return;
    v['Provincia'] = pv.n; v['Cantón'] = ca.n; v['Parroquia'] = ca.p[cod]; v['Código Parroquia'] = cod;
  }
  function codProvincia() { var c = S.ficha.valores['Código Parroquia']; return c ? c.slice(0, 2) : (S.selProv || ''); }
  function codCanton() { var c = S.ficha.valores['Código Parroquia']; return c ? c.slice(0, 4) : (S.selCant || ''); }
  function pintarSelectsDPA() {
    if (!$('#selProv')) return;
    var pv = codProvincia(), ca = codCanton(), pa = S.ficha.valores['Código Parroquia'];
    $('#selProv').innerHTML = opcionesDPA(DPA, pv, 'Elegir…');
    $('#selCanton').innerHTML = pv ? opcionesDPA(DPA[pv].c, ca, 'Elegir…') : '<option value="">Primero elija la provincia</option>';
    $('#selParroquia').innerHTML = ca && pv ? opcionesDPA(DPA[pv].c[ca].p, pa, 'Elegir…') : '<option value="">Primero elija el cantón</option>';
  }

  function pasoUbicacion(cuerpo, abajo) {
    var f = S.ficha;
    var h = '';
    if (f.tipo === 'ACTUALIZACION') {
      cuerpo.innerHTML = '<div class="tarjeta"><span class="chip">' + esc(Eventos.etiqueta(f.valores['Tipo de Evento'] || 'Inundación', f.valores['Subtipo'])) + '</span><br><b>' + esc(f.valores['Parroquia']) + ', ' + esc(f.valores['Cantón']) + (f.valores['Provincia'] ? ', ' + esc(f.valores['Provincia']) : '') + '</b><br><span class="muted">La ubicación del evento ya está registrada.</span></div>';
      abajo.innerHTML = campoTexto('Sector', 'Sector o barrio', 'Ej.: Barrio Las Ninfas, calle principal');
      enlazarTexto(abajo);
      return;
    }
    cuerpo.innerHTML = '<div id="selEvento"></div>';
    abajo.innerHTML = '<div class="fila-dpa">' +
      '<div class="campo"><div class="etq">Provincia <span class="oblig">*</span></div><select id="selProv"></select></div>' +
      '<div class="campo"><div class="etq">Cantón <span class="oblig">*</span></div><select id="selCanton"></select></div>' +
      '<div class="campo"><div class="etq">Parroquia <span class="oblig">*</span></div><select id="selParroquia"></select></div></div>' +
      '<p class="muted" id="msgParr"></p>' +
      campoTexto('Sector', 'Sector o barrio', 'Ej.: Barrio La Merced, calle principal', true);
    enlazarTexto(abajo);
    S.evClase = '';
    selectorEvento($('#selEvento', cuerpo));
    S.selProv = codProvincia(); S.selCant = codCanton();
    pintarSelectsDPA();
    $('#selProv').onchange = function () { S.selProv = this.value; S.selCant = ''; fijarParroquia(''); f.valores['Cantón'] = ''; f.valores['Provincia'] = this.value ? DPA[this.value].n : ''; guardar(); pintarSelectsDPA(); };
    $('#selCanton').onchange = function () { S.selCant = this.value; fijarParroquia(''); f.valores['Cantón'] = this.value ? DPA[S.selProv].c[this.value].n : ''; guardar(); pintarSelectsDPA(); };
    $('#selParroquia').onchange = function () { fijarParroquia(this.value); guardar(); };
    pintarGPS();
    if (f.tipo === 'INICIAL' && !(f.ubicacion && f.ubicacion.aceptada)) iniciarGPS();
  }

  // Lista desplegable con colores: el botón muestra la opción elegida con el color de su fenómeno causal
  // y al tocarlo se abre una hoja con las opciones agrupadas y diferenciadas por color.
  function desplegable(id, n, etiqueta, oblig, actual, deshab, vacio, valor) {
    var col = actual && actual.col ? actual.col : '';
    return '<div class="campo"><div class="etq">' + (n ? '<span class="paso-n">' + n + '</span>' : '') + esc(etiqueta) + (oblig ? ' <span class="oblig">*</span>' : ' <span class="muted">(opcional)</span>') + '</div>' +
      '<button type="button" class="despl' + (actual ? ' lleno' : '') + '" id="' + id + '" data-val="' + esc(valor || '') + '"' + (col ? ' style="--col:' + col + '"' : '') + (deshab ? ' disabled' : '') + '>' +
      (actual && actual.cod ? '<span class="despl-cod">' + esc(actual.cod) + '</span>' : '') +
      '<span class="despl-txt">' + esc(actual ? actual.t : vacio) + '</span><span class="despl-flecha" aria-hidden="true">▾</span></button></div>';
  }
  function abrirOpciones(titulo, grupos, valor, alElegir) {
    var m = modal('<h2>' + esc(titulo) + '</h2>' + grupos.map(function (g) {
      return '<div class="op-grupo" style="--col:' + (g.col || '#4a5a70') + '">' + (g.n ? '<div class="op-grupo-t">' + esc(g.n) + '</div>' : '') +
        g.ops.map(function (o) {
          return '<button type="button" class="op-lista' + (o.v === valor ? ' sel' : '') + '" data-op="' + esc(o.v) + '">' +
            (o.cod ? '<span class="op-cod">' + esc(o.cod) + '</span>' : '') + '<span class="op-t">' + esc(o.t) + '</span>' + (o.nota ? '<span class="op-nota">' + esc(o.nota) + '</span>' : '') + '</button>';
        }).join('') + '</div>';
    }).join('') + '<button class="btn" id="opCerrar" style="margin-top:12px">Cerrar</button>');
    m.classList.add('hoja-opciones');
    $$('[data-op]', m).forEach(function (b) { b.onclick = function () { cerrarModal(); alElegir(b.getAttribute('data-op')); }; });
    $('#opCerrar', m).onclick = cerrarModal;
    var sel = $('.op-lista.sel', m); if (sel) sel.scrollIntoView({ block: 'center' });
  }

  // Evento adverso según el Catálogo Nacional (Resolución SNGR-312-2025), en tres listas en cascada:
  // clase de evento, tipo de evento adverso y subtipo (solo si el tipo tiene). El fenómeno causal se asigna solo.
  function selectorEvento(cont) {
    var f = S.ficha, v = f.valores, t = Eventos.porNombre(v['Tipo de Evento']);
    var ant = !t && EVENTO_ANTERIOR[v['Tipo de Evento']];
    var clase = t ? t.clase : (S.evClase || (ant ? ant.clase : ''));
    var tipos = [];
    EVENTOS_ADVERSOS.forEach(function (fe) { fe.t.forEach(function (x) { if (x.c === clase) tipos.push(Eventos.porId(x.id)); }); });
    var feC = tipos.length ? tipos[0].fen : null, fen = t ? t.fen.n : (feC ? feC.n : '');
    var subs = t ? t.sub : [], sv = v['Subtipo'] || '', s = subs.filter(function (x) { return x[1] === sv; })[0];
    var h = desplegable('evClase', 1, 'Clase de evento', true, clase ? { t: clase, col: feC && feC.col } : null, false, 'Seleccione la clase de evento', clase) +
      desplegable('evTipo', 2, 'Tipo de evento adverso', true, t ? { t: t.n, cod: t.id, col: t.fen.col } : null, !clase, clase ? 'Seleccione el tipo de evento' : 'Primero elija la clase de evento', t ? t.id : '') +
      (ant && !t ? '<p class="muted">Ficha anterior al catálogo (' + esc(v['Tipo de Evento']) + '): elija el tipo.</p>' : '') +
      desplegable('evSub', 3, 'Subtipo de evento adverso', false, sv ? { t: sv, cod: s ? s[0] : '', col: t.fen.col } : null, !subs.length,
        subs.length ? 'Sin especificar' : (t ? 'Este tipo no tiene subtipos' : 'Se habilita si el tipo tiene subtipos'), sv);
    h += '<p class="fen-auto"' + (fen ? ' style="--col:' + (t ? t.fen.col : feC.col) + '"' : '') + '>Fenómeno causal: <b id="evFen">' + esc(fen || 'se asigna al elegir la clase') + '</b></p>';
    cont.innerHTML = h;
    $('#evClase', cont).onclick = function () {
      abrirOpciones('Clase de evento', EVENTOS_ADVERSOS.map(function (fe) {
        var cs = []; fe.t.forEach(function (x) { if (cs.indexOf(x.c) < 0) cs.push(x.c); });
        return { n: fe.n, col: fe.col, ops: cs.map(function (c) { var n = fe.t.filter(function (x) { return x.c === c; }).length; return { v: c, t: c, nota: n + (n > 1 ? ' tipos' : ' tipo') }; }) };
      }), clase, function (c) {
        S.evClase = c;
        if (t && t.clase !== c) elegirTipo(null);
        selectorEvento(cont);
      });
    };
    $('#evTipo', cont).onclick = function () {
      abrirOpciones('Tipo de evento adverso · ' + clase, [{ n: fen, col: feC.col, ops: tipos.map(function (x) { return { v: x.id, t: x.n, cod: x.id, nota: x.sub.length ? x.sub.length + ' subtipos' : '' }; }) }],
        t ? t.id : '', function (id) { elegirTipo(Eventos.porId(id)); selectorEvento(cont); });
    };
    $('#evSub', cont).onclick = function () {
      abrirOpciones('Subtipo · ' + t.id + ' ' + t.n, [{ n: null, col: t.fen.col, ops: [{ v: '', t: 'Sin especificar' }].concat(subs.map(function (x) { return { v: x[1], t: x[1], cod: x[0] }; }))
        .concat([{ v: SUBTIPO_NO_DETERMINADO, t: SUBTIPO_NO_DETERMINADO }]) }], sv, function (x) { v['Subtipo'] = x; guardar(); selectorEvento(cont); });
    };
    function elegirTipo(nuevo) {
      var antes = v['Tipo de Evento'], n = nuevo ? nuevo.n : '';
      if (antes === n) return;
      v['Tipo de Evento'] = n; v['Subtipo'] = '';
      v['Causa'] = ''; v['Caracterización Técnica'] = {};
      // El origen ya lo indica el subtipo; nivel y tendencia del agua solo en inundación y aluvión
      v['Origen'] = '';
      if (!Eventos.conAgua(n)) { v['Nivel del Agua'] = ''; v['Tendencia del Agua'] = ''; }
      guardar();
      if (n && S.mostrarMapa) S.mostrarMapa(nuevo.sub.length > 0);
      if (S.alTipo) S.alTipo();
    }
  }

  function campoTexto(campo, etiqueta, ph, sinAyuda) {
    return '<div class="campo"><label for="t-' + esc(campo) + '">' + esc(etiqueta) + '</label>' +
      '<input type="text" id="t-' + esc(campo) + '" data-texto="' + esc(campo) + '" value="' + esc(S.ficha.valores[campo]) + '" placeholder="' + esc(ph || '') + '" autocomplete="off">' +
      (sinAyuda ? '' : '<p class="muted">Puede dictar con el micrófono del teclado.</p>') + '</div>';
  }
  function enlazarTexto(raiz) {
    $$('[data-texto]', raiz).forEach(function (i) {
      i.oninput = function () { S.ficha.valores[i.getAttribute('data-texto')] = i.value; clearTimeout(i._t); i._t = setTimeout(guardar, 400); };
    });
  }

  function detenerGPS() {
    if (S.gpsWatch != null) { navigator.geolocation.clearWatch(S.gpsWatch); S.gpsWatch = null; }
    clearInterval(S.gpsReloj); S.gpsReloj = null;
  }
  function iniciarGPS() {
    detenerGPS();
    if (!navigator.geolocation) { S.gpsEstado = { error: 'Este teléfono no permite ubicación' }; pintarGPS(); return; }
    S.gpsEstado = { inicio: Date.now(), mejor: null };
    S.gpsWatch = navigator.geolocation.watchPosition(function (p) {
      var c = p.coords, e = S.gpsEstado;
      if (!e.mejor || c.accuracy < e.mejor.precision) e.mejor = { lat: c.latitude, lon: c.longitude, precision: c.accuracy };
      e.ultima = c.accuracy;
      if (c.accuracy <= CONFIG.PRECISION_ACEPTABLE_M) aceptarUbicacion(e.mejor, 'GPS');
      else pintarGPS();
    }, function (err) {
      S.gpsEstado.error = err.code === 1 ? 'Sin permiso de ubicación. Actívelo en los ajustes del teléfono.' : 'Buscando señal satelital…';
      pintarGPS();
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 120000 });
    S.gpsReloj = setInterval(pintarGPS, 1000);
  }
  function aceptarUbicacion(pos, metodo) {
    detenerGPS();
    var f = S.ficha;
    f.ubicacion = { lat: pos.lat, lon: pos.lon, precision: metodo === 'GPS' ? pos.precision : null, metodo: metodo, aceptada: true };
    detectarTerritorio(pos.lat, pos.lon);
    guardar();
    pintarGPS();
    if (S.alUbicar) S.alUbicar();
    if (f.tipo === 'INICIAL') revisarCercanos();
  }
  // Estado del GPS en una franja sobre el mapa de la ficha; el sitio se marca o se mueve en ese mismo mapa
  function pintarGPS() {
    var d = $('#gps'); if (!d) return;
    var f = S.ficha, u = f.ubicacion, e = S.gpsEstado || {};
    if (S.alGPS) S.alGPS();
    if (u && u.aceptada) {
      d.innerHTML = '<div class="gps bueno compacto"><span><b>✓ Sitio</b> · ' + (u.metodo === 'GPS' ? 'GPS ' + Math.round(u.precision) + ' m' : 'marcado en el mapa') +
        ' · <span class="muted">' + u.lat.toFixed(5) + ', ' + u.lon.toFixed(5) + '</span></span>' +
        (u.metodo === 'GPS' ? '' : '<button class="enlace" id="gpsOtra">Usar GPS</button>') + '</div>';
      if ($('#gpsOtra')) $('#gpsOtra').onclick = function () { f.ubicacion = null; guardar(); iniciarGPS(); pintarGPS(); if (S.alUbicar) S.alUbicar(); };
      if (S.refrescarBarra) S.refrescarBarra();
      return;
    }
    if (S.marcandoSitio) { d.innerHTML = ''; return; }
    var seg = e.inicio ? Math.round((Date.now() - e.inicio) / 1000) : 0;
    var prec = e.mejor ? Math.round(e.mejor.precision) : null;
    var largo = seg >= CONFIG.ESPERA_GPS_S || e.error;
    var h = '<div class="gps compacto ' + (prec != null || e.error ? 'malo' : '') + '"><span><b>Buscando GPS: ' + (prec != null ? prec + ' m' : '…') + '</b> · ' + seg + ' s · ' +
      '<span class="muted">' + (e.error ? esc(e.error) + '. Toque 📍 Sitio.' : 'se fija al bajar de ' + CONFIG.PRECISION_ACEPTABLE_M + ' m, o toque 📍 Sitio') + '</span></span>' +
      (largo && prec != null ? '<button class="enlace" id="gpsUsar">Usar ' + prec + ' m</button>' : '') +
      (largo ? '<button class="enlace" id="gpsEsperar">Seguir esperando</button>' : '') + '</div>';
    d.innerHTML = h;
    if ($('#gpsUsar')) $('#gpsUsar').onclick = function () { aceptarUbicacion(e.mejor, 'GPS'); };
    if ($('#gpsEsperar')) $('#gpsEsperar').onclick = function () { e.inicio = Date.now(); e.error = null; if (S.gpsWatch == null) iniciarGPS(); pintarGPS(); };
  }
  // Detecta la parroquia con la capa parroquial simplificada (100 m); cerca de un límite puede fallar y se corrige a mano
  function detectarTerritorio(lat, lon) {
    var f = S.ficha, cod = '';
    if (S.parroquias) {
      S.parroquias.features.some(function (ft) {
        var g = ft.geometry, polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        var en = polis.some(function (p) { return puntoEnAnillo(lon, lat, p[0]) && !p.slice(1).some(function (h) { return puntoEnAnillo(lon, lat, h); }); });
        if (en && ft.properties.p !== 'ISLA') cod = ft.properties.p;
        return en;
      });
    }
    // Punto en la costa, en un río ancho o en un hueco de la capa: se toma la parroquia más cercana a menos de 2 km
    var cerca = null;
    if (!cod && S.parroquias) {
      var mejor = Infinity;
      S.parroquias.features.forEach(function (ft) {
        if (ft.properties.p === 'ISLA') return;
        var g = ft.geometry, polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        polis.forEach(function (p) {
          var r = p[0];
          for (var i = 1; i < r.length; i++) {
            var d = distanciaASegmento(lat, lon, r[i - 1], r[i]);
            if (d < mejor) { mejor = d; cerca = ft.properties.p; }
          }
        });
      });
      if (mejor <= 2000) cod = cerca; else cerca = null;
      if (cerca) cerca = Math.round(mejor);
    }
    if (cod) {
      fijarParroquia(cod); S.selProv = cod.slice(0, 2); S.selCant = cod.slice(0, 4);
      pintarSelectsDPA();
      if ($('#msgParr')) $('#msgParr').textContent = cerca != null ? 'El punto está fuera de los límites parroquiales: se tomó la parroquia más cercana (a ' + cerca + ' m). Verifíquela.' : 'Detectada con el GPS; corríjala si no es correcta.';
    } else if ($('#msgParr')) {
      $('#msgParr').textContent = S.parroquias ? 'No se pudo detectar la parroquia en este punto. Elíjala en la lista.' : 'Elija la parroquia en la lista.';
    }
  }
  function revisarCercanos() {
    var f = S.ficha, u = f.ubicacion;
    var lista = listaEventos();
    var cerca = lista.filter(function (e) { return e.estado !== 'Cerrado' && distancia(u.lat, u.lon, e.lat, e.lon) <= CONFIG.UMBRAL_DUPLICADO_M; });
    var cerrados = lista.filter(function (e) { return e.estado === 'Cerrado' && distancia(u.lat, u.lon, e.lat, e.lon) <= CONFIG.UMBRAL_DUPLICADO_M; });
    if (cerca.length) {
      cerca.forEach(function (e) { e._d = distancia(u.lat, u.lon, e.lat, e.lon); });
      var m = modal('<h2>¿Es alguno de estos eventos?</h2><p class="muted">Ya hay eventos registrados a menos de ' + CONFIG.UMBRAL_DUPLICADO_M + ' m. Si es el mismo sitio, actualícelo en lugar de crear uno nuevo.</p>' +
        '<div id="mLista">' + cerca.map(itemEvento).join('') + '</div><button class="btn" id="mNuevo">No, es un sitio nuevo</button>');
      $$('#mLista .item', m).forEach(function (b) {
        b.onclick = function () {
          var ev = cerca.find(function (x) { return x.id_evento === b.getAttribute('data-id'); });
          DB.del('fichas', f.id_visita).then(function () {
            S.fichas = S.fichas.filter(function (x) { return x.id_visita !== f.id_visita; });
            cerrarModal(); nuevaFicha('ACTUALIZACION', ev);
          });
        };
      });
      $('#mNuevo', m).onclick = function () { cerrarModal(); ofrecerVinculo(cerrados); };
    } else ofrecerVinculo(cerrados);
  }
  function ofrecerVinculo(cerrados) {
    if (!cerrados.length) return;
    var e = cerrados[0];
    confirmar('Aquí hubo un evento ya cerrado (' + (e.sector || e.parroquia) + '). ¿Registrar este como una nueva ocurrencia en el mismo sitio?', 'Sí, vincular', 'No').then(function (ok) {
      if (ok) { S.ficha.evento_vinculado = e.id_evento; guardar(); toast('Vinculado como recurrencia'); }
    });
  }

  // ---------------- Paso 2: Evento ----------------
  function pasoEvento(cuerpo) {
    var f = S.ficha, v = f.valores, tipo = v['Tipo de Evento'];
    var max = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 16);
    var h = '<div class="campo"><label for="t-focu">Fecha y hora de ocurrencia' + (f.tipo === 'INICIAL' ? ' <span class="oblig">*</span>' : '') + '</label>' +
      '<input type="datetime-local" id="t-focu" max="' + max + '" value="' + esc(v['Fecha Ocurrencia'] || '') + '">' +
      '<label class="check"><input type="checkbox" id="t-haprox"' + (v['Hora Aproximada'] === 'Sí' ? ' checked' : '') + '> Hora aproximada</label></div>';
    var causas = Variables.causas(tipo);
    if (v['Causa'] && causas.indexOf(v['Causa']) < 0) causas = causas.concat([v['Causa']]);
    h += campoOpciones('Causa', causas, 'Causa o factor desencadenante');
    var td = Eventos.porNombre(v['Evento Desencadenante']);
    h += '<div id="cDesen">' + desplegable('t-desen', '', '¿Lo desencadenó otro evento?', false, td ? { t: td.n, cod: td.id, col: td.fen.col } : null, false, 'No', v['Evento Desencadenante'] || '') + '</div>';
    h += (Eventos.conAgua(f.valores['Tipo de Evento']) ?
      campoOpciones('Nivel del Agua', CATALOGOS['Nivel del Agua'], 'Nivel del agua', { una: true }) +
      campoOpciones('Tendencia del Agua', CATALOGOS['Tendencia del Agua'], 'Tendencia del agua') : '') +
      campoOpciones('Estado del Evento', CATALOGOS['Estado del Evento'], 'Estado del evento', { oblig: true, info: 'estado' }) +
      campoOpciones('Posible Incremento', CATALOGOS['Posible Incremento'], '¿La amenaza puede incrementarse o reactivarse?');
    h += '<div class="campo"><label for="t-desc">Observaciones de campo</label><textarea id="t-desc" data-texto="Descripción" rows="5" placeholder="Qué observa el especialista en el sitio: rasgos de la amenaza, evidencias y condiciones actuales. Puede dictar con el micrófono del teclado.">' + esc(f.valores['Descripción']) + '</textarea></div>';
    cuerpo.innerHTML = h;
    enlazarOpciones(cuerpo);
    enlazarTexto(cuerpo);
    $('#t-focu').onchange = function () { cambiar('Fecha Ocurrencia', this.value); };
    $('#t-haprox').onchange = function () { cambiar('Hora Aproximada', this.checked ? 'Sí' : ''); };
    function enlazarDesen() {
      $('#t-desen').onclick = function () {
        abrirOpciones('¿Lo desencadenó otro evento?', [{ n: null, col: '#4a5a70', ops: [{ v: '', t: 'No' }] }].concat(EVENTOS_ADVERSOS.map(function (fe) {
          return { n: fe.n, col: fe.col, ops: fe.t.filter(function (x) { return x.n !== tipo; }).map(function (x) { return { v: x.n, t: x.n, cod: x.id }; }) };
        })), v['Evento Desencadenante'] || '', function (x) {
          cambiar('Evento Desencadenante', x);
          var e = Eventos.porNombre(x);
          $('#cDesen').innerHTML = desplegable('t-desen', '', '¿Lo desencadenó otro evento?', false, e ? { t: e.n, cod: e.id, col: e.fen.col } : null, false, 'No', x);
          enlazarDesen();
        });
      };
    }
    enlazarDesen();
  }

  // ---------------- Paso 3: Caracterización técnica de la amenaza ----------------
  function caracterizacion() {
    var c = S.ficha.valores['Caracterización Técnica'];
    if (!c || typeof c !== 'object' || Array.isArray(c)) { c = {}; S.ficha.valores['Caracterización Técnica'] = c; }
    return c;
  }
  function comoLista(x) { return Array.isArray(x) ? x : String(x || '').split('; ').filter(String); }
  function nCaracterizacion(v) {
    var c = v['Caracterización Técnica'] || {};
    return Object.keys(c).filter(function (k) { return c[k] !== '' && c[k] != null && !(Array.isArray(c[k]) && !c[k].length); }).length;
  }
  function pasoCaracterizacion(cuerpo) {
    var tipo = S.ficha.valores['Tipo de Evento'], c = caracterizacion();
    var vars = Variables.de(tipo, c);
    if (!vars.length) {
      cuerpo.innerHTML = '<p class="paso-sub">' + (Variables.grupo(tipo) ? 'Este tipo de evento no tiene variables técnicas: describa lo observado en "Observaciones de campo".' : 'Elija el tipo de evento en el paso 1.') + '</p>';
      return;
    }
    var h = '<p class="paso-sub">Levanta: <b>' + esc(Variables.especialista(tipo)) + '</b>. Deje vacío lo que no pudo medir.</p>';
    vars.forEach(function (x) {
      var val = c[x.k];
      if (x.t === 'lista' || x.t === 'multi') {
        var sel = x.t === 'multi' ? comoLista(val) : [val];
        h += '<div class="campo" data-cv="' + esc(x.k) + '" data-ct="' + x.t + '"><div class="etq">' + esc(x.k) + '</div><div class="opciones">' +
          x.op.map(function (o) { return '<button type="button" class="op' + (sel.indexOf(o) >= 0 ? ' sel' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div></div>';
      } else if (x.t === 'num') {
        h += '<div class="campo"><label>' + esc(x.k) + ' (' + esc(x.u) + ')</label><input type="number" inputmode="decimal" step="any" min="0" data-cn="' + esc(x.k) + '" value="' + esc(val == null ? '' : val) + '"></div>';
      } else {
        h += '<div class="campo"><label>' + esc(x.k) + '</label><input type="text" data-cx="' + esc(x.k) + '" value="' + esc(val || '') + '"></div>';
      }
    });
    cuerpo.innerHTML = h;
    var dependientes = Variables.grupo(tipo).v.some(function (x) { return x.si; });
    $$('[data-cv] .op', cuerpo).forEach(function (b) {
      b.onclick = function () {
        var cont = b.closest('[data-cv]'), k = cont.getAttribute('data-cv'), o = b.getAttribute('data-v');
        if (cont.getAttribute('data-ct') === 'multi') {
          var l = comoLista(c[k]), i = l.indexOf(o);
          if (i >= 0) l.splice(i, 1); else l.push(o);
          c[k] = l;
        } else c[k] = c[k] === o ? '' : o;
        guardar();
        if (dependientes) return pasoCaracterizacion(cuerpo);
        $$('.op', cont).forEach(function (y) { y.classList.toggle('sel', cont.getAttribute('data-ct') === 'multi' ? comoLista(c[k]).indexOf(y.getAttribute('data-v')) >= 0 : y.getAttribute('data-v') === c[k]); });
      };
    });
    $$('[data-cn]', cuerpo).forEach(function (i) {
      i.oninput = function () { var n = i.value === '' ? '' : Number(i.value); c[i.getAttribute('data-cn')] = isNaN(n) ? '' : n; clearTimeout(i._t); i._t = setTimeout(guardar, 400); };
    });
    $$('[data-cx]', cuerpo).forEach(function (i) {
      i.oninput = function () { c[i.getAttribute('data-cx')] = i.value; clearTimeout(i._t); i._t = setTimeout(guardar, 400); };
    });
  }

  // ---------------- Paso 7: Conclusiones y recomendaciones ----------------
  function pasoConclusiones(cuerpo) {
    var v = S.ficha.valores;
    cuerpo.innerHTML = '<p class="paso-sub">Van al reporte inicial. Escriba una conclusión o recomendación por línea.</p>' +
      '<div class="campo"><label for="t-concl">Conclusiones</label><textarea id="t-concl" data-texto="Conclusiones" rows="6" placeholder="Ej.: El deslizamiento se desarrolló sobre una ladera de pendiente pronunciada…">' + esc(v['Conclusiones'] || '') + '</textarea></div>' +
      campoMulti('Recomendación Inmediata', CATALOGOS['Recomendación Inmediata'], 'Recomendación técnica inmediata') +
      '<div class="campo"><label for="t-recom">Recomendaciones técnicas</label><textarea id="t-recom" data-texto="Recomendaciones" rows="6" placeholder="Ej.: Mantener la evacuación de la población del área de influencia…">' + esc(v['Recomendaciones'] || '') + '</textarea></div>';
    enlazarOpciones(cuerpo);
    enlazarTexto(cuerpo);
  }

  // ---------------- Paso 3: Personas y viviendas ----------------
  function pasoPersonas(cuerpo) {
    // Solo si hay afectación: en el momento de la visita no se conocen las cifras
    cuerpo.innerHTML = '<p class="paso-sub">Indique si hay afectación. No se piden cifras.</p>' +
      campoOpciones('Hay Personas Afectadas', CATALOGOS['Afectación'], '¿Hay personas afectadas?', { oblig: true, una: true }) +
      campoOpciones('Hay Viviendas Afectadas', CATALOGOS['Afectación'], '¿Hay viviendas afectadas?', { oblig: true, una: true }) +
      '<div class="campo"><label for="t-afect">Descripción de la afectación</label><textarea id="t-afect" data-texto="Descripción de la Afectación" placeholder="Qué afectación se observa en personas y viviendas. Puede dictar con el micrófono del teclado.">' + esc(S.ficha.valores['Descripción de la Afectación']) + '</textarea></div>';
    enlazarOpciones(cuerpo);
    enlazarTexto(cuerpo);
  }
  function suma(a, b) {
    if (a === '' || b === '' || a == null || b == null) return '';
    return Number(a) + Number(b);
  }
  function advertencias() {
    var v = S.ficha.valores, a = [];
    if (v['Familias Afectadas'] !== '' && v['Personas Afectadas Directamente'] !== '' && Number(v['Personas Afectadas Directamente']) < Number(v['Familias Afectadas']))
      a.push('¿Seguro? Hay menos personas afectadas que familias afectadas.');
    if (v['Familias Damnificadas'] !== '' && v['Personas Damnificadas'] !== '' && Number(v['Personas Damnificadas']) < Number(v['Familias Damnificadas']))
      a.push('¿Seguro? Hay menos personas damnificadas que familias damnificadas.');
    if (Number(v['Viviendas Inhabitables']) > 0 && (v['Personas Damnificadas'] === '' || Number(v['Personas Damnificadas']) === 0))
      a.push('Hay viviendas inhabitables sin personas damnificadas.');
    return a;
  }
  function bajasSinJustificar() {
    var f = S.ficha; if (f.tipo !== 'ACTUALIZACION' || !f.base) return [];
    return CIFRAS_OBLIGATORIAS.filter(function (c) {
      return f.base[c] !== '' && f.base[c] != null && f.valores[c] !== '' && Number(f.valores[c]) < Number(f.base[c]);
    });
  }
  function pintarBaja(cont) {
    var bajas = bajasSinJustificar();
    if (!bajas.length) { if (S.ficha.valores['Justificación de Baja']) cambiar('Justificación de Baja', ''); cont.innerHTML = ''; return; }
    cont.innerHTML = '<div class="tarjeta" style="border:2px solid var(--alerta)"><b>Bajó: ' + bajas.map(function (c) { return esc(ETIQUETAS[c]); }).join(', ') + '.</b>' +
      campoOpciones('Justificación de Baja', CATALOGOS['Justificación de Baja'], 'Indique por qué', { oblig: true, info: 'baja', una: true }) + '</div>';
    enlazarOpciones(cont);
  }

  // ---------------- Paso 4: Servicios ----------------
  function pasoServicios(cuerpo) {
    var h = '<h3 style="display:flex;gap:8px;align-items:center">Servicios básicos ' + botonInfo('servicio') + '</h3>' +
      ['Agua Potable', 'Alcantarillado o Pozos Sépticos', 'Energía Eléctrica', 'Telefonía e Internet'].map(function (c) {
        return campoOpciones(c, CATALOGOS['Servicio'], c);
      }).join('') +
      campoOpciones('Vía de Acceso', CATALOGOS['Vía de Acceso'], 'Vía de acceso al sitio', { info: 'via' }) +
      '<p class="muted">La longitud de la vía afectada se calcula de la línea que dibuje en el mapa.</p>' +
      campoOpciones('Hay Infraestructura Esencial Afectada', CATALOGOS['Afectación'], 'Infraestructura esencial afectada') +
      '<div id="fInfra"></div>';
    cuerpo.innerHTML = h;
    // Si hay infraestructura esencial afectada se pregunta cuál; "Otros" pide describirla
    function refrescar() {
      var v = S.ficha.valores, si = v['Hay Infraestructura Esencial Afectada'] === 'Sí';
      var lista = v['Infraestructura Esencial Afectada'] || [];
      if (!si && lista.length) { cambiar('Infraestructura Esencial Afectada', []); lista = []; }
      var otros = si && lista.indexOf('Otros') >= 0;
      if (!otros && v['Otra Infraestructura Afectada']) cambiar('Otra Infraestructura Afectada', '');
      var d = $('#fInfra');
      d.innerHTML = si ? '<div class="sub-campo">' + campoMulti('Infraestructura Esencial Afectada', CATALOGOS['Infraestructura Esencial'], '¿Cuál?') +
        (otros ? '<div class="campo"><label for="t-otraInfra">Describa la otra infraestructura afectada <span class="oblig">*</span></label><textarea id="t-otraInfra" data-texto="Otra Infraestructura Afectada" placeholder="Ej.: puente peatonal, captación de agua, UPC">' + esc(v['Otra Infraestructura Afectada'] || '') + '</textarea></div>' : '') + '</div>' : '';
      enlazarOpciones(d, refrescar); enlazarTexto(d);
    }
    enlazarOpciones(cuerpo, function (campo) { if (campo === 'Hay Infraestructura Esencial Afectada') refrescar(); });
    refrescar();
  }

  // ---------------- Paso 5: Medios de vida ----------------
  function pasoMedios(cuerpo) {
    cuerpo.innerHTML = campoMulti('Necesidades Inmediatas', CATALOGOS['Necesidades Inmediatas'], 'Necesidades inmediatas');
    enlazarOpciones(cuerpo);
  }

  // ---------------- Paso 6: Mapa ----------------
  function cajaGeom(g) {
    var b = [180, 90, -180, -90], polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    polis.forEach(function (p) { p[0].forEach(function (c) { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); }); });
    return b;
  }
  function crearMapa(div, centro, zoom) {
    var mapa = L.map(div, { zoomControl: true, attributionControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, maxZoom: 19 });
    // Mapa base propio (funciona sin señal en las áreas descargadas); la imagen satelital solo con señal
    var base = MapaBase.capa();
    var sat = L.tileLayer(CONFIG.TESELAS_SATELITE, { maxZoom: 19, maxNativeZoom: 18, attribution: CONFIG.TESELAS_SATELITE_ATRIB });
    // Se abre con el último fondo elegido; el elegido es el que lleva el reporte (y queda guardado en la ficha abierta)
    var ficha = S.ficha && div && div.id === 'mapaFicha' ? S.ficha : null;
    var elegido = (ficha && ficha.fondo_mapa) || S.fondoMapa;
    (elegido === 'satelite' ? sat : base).addTo(mapa);
    mapa.on('baselayerchange', function (ev) {
      S.fondoMapa = ev.layer === sat ? 'satelite' : 'base';
      DB.kvSet('fondoMapa', S.fondoMapa).catch(function () {});
      if (ficha) ficha.fondo_mapa = S.fondoMapa;
    });
    // Más allá del zoom 16 el mapa base solo agranda lo que hay: se sugiere el satelital (una vez por sesión)
    mapa.on('zoomend', function () {
      if (S.avisoZoom || mapa.getZoom() <= 16 || !mapa.hasLayer(base)) return;
      S.avisoZoom = true;
      toast('El mapa base no tiene más detalle a esta escala. Para ver de cerca, cambie a "Satélite" en el selector de capas.', 6000);
    });
    var capas = { 'Mapa base': base, 'Satélite (requiere señal)': sat };
    var extra = {};
    if (S.parroquias) {
      // Solo las parroquias cercanas, dibujadas en canvas: la capa nacional completa sería pesada en un teléfono
      var c0 = centro || [-1.6, -78.6], radio = centro ? 0.35 : 0;
      var cerca = S.parroquias.features.filter(function (ft) {
        if (!radio) return false;
        var b = ft._caja || (ft._caja = cajaGeom(ft.geometry));
        return b[0] - radio <= c0[1] && b[2] + radio >= c0[1] && b[1] - radio <= c0[0] && b[3] + radio >= c0[0];
      });
      extra['Límites parroquiales'] = L.geoJSON({ type: 'FeatureCollection', features: cerca }, { renderer: L.canvas(), style: { color: '#64748b', weight: 1.5, dashArray: '2 5', fill: false }, interactive: false }).addTo(mapa);
    }
    L.control.layers(capas, extra, { collapsed: true }).addTo(mapa);
    if (centro) mapa.setView(centro, zoom || 15); else mapa.setView([-1.6, -78.6], 7);
    return mapa;
  }
  function agregarLeyenda(mapa, conTipos) {
    var c = L.control({ position: 'bottomleft' });
    c.onAdd = function () {
      var d = L.DomUtil.create('div', 'leyenda-mapa' + (conTipos ? ' plegable' : ''));
      if (conTipos) {
        // En el mapa de dibujo la leyenda va plegada para no tapar el área de trabajo
        d.innerHTML = '<button type="button" class="ley-btn">Leyenda</button><div class="ley-cont" hidden></div>';
        var btnLey = d.firstChild, contLey = d.lastChild;
        L.DomEvent.disableClickPropagation(d);
        btnLey.onclick = function () { contLey.hidden = !contLey.hidden; btnLey.textContent = contLey.hidden ? 'Leyenda' : 'Ocultar leyenda'; };
        d = { root: d, cont: d.lastChild };
      } else d = { root: d, cont: d };
      d.cont.innerHTML = CATALOGOS['Estado del Evento'].map(function (k) { return '<i style="background:' + COLOR_ESTADO[k] + '"></i>' + k; }).join('<br>') +
        (conTipos ? '<hr><span class="ls">📍</span>Sitio del evento<br><span class="lz"></span>Área afectada<br><span class="lv"></span>Tramo de vía<br><span class="lc"></span>Cauce desbordado<br><span class="lp"></span>Punto crítico' : '');
      L.DomEvent.disableClickPropagation(d.root);
      return d.root;
    };
    c.addTo(mapa);
  }
  // ---------------- Paso 1: ubicación y zonas afectadas ----------------
  // Tipos que se pueden dibujar. 'Área inundada' (nombre anterior) se trata como 'Zona afectada'.
  var TIPOS_GEO = {
    'Zona afectada': { forma: 'poligono', min: 3, ayuda: 'Toque el mapa en cada esquina de la zona afectada.' },
    'Tramo de vía': { forma: 'linea', min: 2, ayuda: 'Toque el mapa a lo largo del tramo de vía afectado.' },
    'Cauce desbordado': { forma: 'linea', min: 2, ayuda: 'Toque el mapa siguiendo el río, quebrada o canal que se desbordó.' },
    'Otra línea': { forma: 'linea', min: 2, ayuda: 'Toque el mapa a lo largo de la línea afectada.' },
    // Herramienta "Línea": al terminar se elige qué es (vía, cauce u otra)
    'Línea': { forma: 'linea', min: 2, ayuda: 'Toque el mapa a lo largo de la línea afectada (vía, cauce u otra). Al terminar indica qué es.', herramienta: true },
    'Punto crítico': { forma: 'punto', min: 1, ayuda: 'Toque el mapa en el punto crítico.' }
  };
  var MAX_GEOMETRIAS = 60;
  function grupoGeo(t) { return t === 'Área inundada' ? 'Zona afectada' : t; }
  // En todos los tipos de evento se dibujan tres cosas: área (polígono), línea y punto
  function tiposPermitidos() { return ['Zona afectada', 'Línea', 'Punto crítico']; }
  // 'Zona afectada' se guarda con ese nombre por compatibilidad; en pantalla es "Área afectada"
  var NOMBRE_GEO = { 'Zona afectada': 'Área afectada', 'Tramo de vía': 'Vía afectada', 'Otra línea': 'Otra línea afectada', 'Línea': 'Línea afectada' };
  function nombreGeo(t) { return NOMBRE_GEO[grupoGeo(t)] || grupoGeo(t); }
  function formaGeo(t) { return (TIPOS_GEO[grupoGeo(t)] || {}).forma; }
  function firmasGeo(lista) {
    var o = {};
    Object.keys(TIPOS_GEO).forEach(function (t) {
      if (TIPOS_GEO[t].herramienta) return;
      o[t] = JSON.stringify(lista.filter(function (g) { return grupoGeo(g.tipo) === t; }).map(function (g) { return [g.coordenadas, g.detalle || '', g.nota || '']; }));
    });
    return o;
  }
  function geometriasAEnviar(f, todo) {
    var ahora = firmasGeo(f.geometrias), base = f.geoBase, envio = [];
    Object.keys(TIPOS_GEO).forEach(function (t) {
      if (TIPOS_GEO[t].herramienta) return;
      var lista = f.geometrias.filter(function (g) { return grupoGeo(g.tipo) === t; });
      var antes = base ? (base[t] || '[]') : (lista.some(function (g) { return !g.precargada; }) ? null : ahora[t]);
      if (!todo && ahora[t] === antes) return;
      if (lista.length) lista.forEach(function (g) { envio.push({ id: todo ? uuid() : g.id, tipo: t, coordenadas: g.coordenadas, detalle: g.detalle || '', nota: g.nota || '' }); });
      else if (antes && antes !== '[]') envio.push({ tipo: t, vacio: true });
    });
    return envio;
  }
  function medidaGeo(g) {
    var fm = formaGeo(g.tipo);
    if (fm === 'poligono') return 'Área ' + Math.round(areaM2(g.coordenadas)).toLocaleString('es') + ' m²';
    if (fm === 'linea') return 'Longitud ' + metros(longitud(g.coordenadas));
    return g.coordenadas[0][1].toFixed(5) + ', ' + g.coordenadas[0][0].toFixed(5);
  }
  // Dibuja una geometría con el estilo de su tipo: zona sombreada, vía continua, cauce discontinuo, punto en rombo
  function capaGeo(g, color, opc) {
    opc = opc || {};
    var fm = formaGeo(g.tipo), ll = g.coordenadas.map(function (c) { return [c[1], c[0]]; });
    if (fm === 'poligono') return L.polygon(ll, { color: color, weight: opc.fino ? 2 : 3, fillOpacity: opc.fino ? .12 : .25, dashArray: opc.fino ? '4 4' : null, interactive: !opc.fino });
    if (fm === 'linea') return L.polyline(ll, { color: color, weight: opc.fino ? 4 : 7, opacity: .9, dashArray: grupoGeo(g.tipo) === 'Cauce desbordado' ? '12 8' : null, interactive: !opc.fino });
    return L.marker(ll[0], { icon: L.divIcon({ className: '', html: '<div class="rombo" style="background:' + color + '"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: !opc.fino });
  }

  function textoZonas() {
    $('#subZonas').textContent = 'Dibuje la afectación (opcional, varios de cada uno): áreas, líneas como vías o cauces, y puntos críticos.';
  }
  var ICONO_GEO = { poligono: '⬠', linea: '〰', punto: '◆' };
  var ICONO_SITIO = L.divIcon({ className: 'pin-sitio', iconSize: [34, 46], iconAnchor: [17, 45],
    html: '<svg viewBox="0 0 34 46" width="34" height="46" aria-label="Sitio del evento"><path d="M17 1C8.2 1 1 8 1 16.8 1 28.5 17 45 17 45s16-16.5 16-28.2C33 8 25.8 1 17 1z" fill="#D62828" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="6" fill="#fff"/></svg>' });
  var CORTO_GEO = { 'Zona afectada': 'Área afectada', 'Línea': 'Línea', 'Punto crítico': 'Punto crítico' };
  function pasoUbicacionZonas(cuerpo) {
    // Orden: tipo de evento; al elegirlo aparecen provincia, cantón y parroquia en una fila, el sector y el mapa
    var f = S.ficha, oculto = f.tipo === 'INICIAL' && !f.valores['Tipo de Evento'];
    cuerpo.innerHTML = '<div id="ubic"></div>' +
      '<p class="muted" id="pideTipo"' + (oculto ? '' : ' hidden') + '>Elija la clase y el tipo de evento para abrir el mapa.</p>' +
      '<div id="bloqueMapa"' + (oculto ? ' hidden' : '') + '><div id="ubicAbajo"></div>' +
      '<div class="mapa-caja" id="cajaMapa"><div id="herr"></div><div class="mapa" id="mapaFicha"></div><div id="gps"></div></div>' +
      '<p class="muted ayuda-zonas" id="subZonas"></p><div id="geoms"></div></div>';
    pasoUbicacion($('#ubic'), $('#ubicAbajo'));
    editorZonas();
    textoZonas();
    S.mostrarMapa = function (sinDesplazar) {
      var b = $('#bloqueMapa'); if (!b || !b.hidden) return;
      b.hidden = false; $('#pideTipo').hidden = true;
      // Si falta elegir el subtipo, la pantalla se queda en las listas
      if (!sinDesplazar) setTimeout(function () { b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
      if (S.mapa) {
        S.mapa.invalidateSize();
        var e = S.gpsEstado || {};
        if (f.ubicacion) S.mapa.setView([f.ubicacion.lat, f.ubicacion.lon], 17);
        else if (e.mejor) S.mapa.setView([e.mejor.lat, e.mejor.lon], 16);
        if (S.alGPS) S.alGPS();
      }
    };
  }

  function editorZonas() {
    var f = S.ficha;
    var u = f.ubicacion;
    var centro = u ? [u.lat, u.lon] : (S.gpsEstado && S.gpsEstado.mejor ? [S.gpsEstado.mejor.lat, S.gpsEstado.mejor.lon] : null);
    var mapa = S.mapa = crearMapa($('#mapaFicha'), centro, u ? 17 : 15);
    agregarLeyenda(mapa, true);
    // Botones del mapa en el registro inicial: mi ubicación llena provincia, cantón y parroquia; la casita los deja en blanco
    mapa.on('miubicacion', function (e) { if ($('#selProv')) { detectarTerritorio(e.lat, e.lon); guardar(); } });
    mapa.on('vistaecuador', function () {
      if (!$('#selProv')) return;
      fijarParroquia(''); f.valores['Provincia'] = ''; f.valores['Cantón'] = ''; S.selProv = ''; S.selCant = '';
      guardar(); pintarSelectsDPA();
      if ($('#msgParr')) $('#msgParr').textContent = '';
    });
    var capaOtros = L.layerGroup().addTo(mapa), capaFicha = L.layerGroup().addTo(mapa), capaTemp = L.layerGroup().addTo(mapa);
    function pintarOtros() {
      capaOtros.clearLayers();
      var c = f.ubicacion || (centro ? { lat: centro[0], lon: centro[1] } : null);
      listaEventos().forEach(function (e) {
        if (e.id_evento === f.id_evento) return;
        if (c && distancia(c.lat, c.lon, e.lat, e.lon) > 3000) return;
        var col = COLOR_ESTADO[e.estado] || '#555';
        L.circleMarker([e.lat, e.lon], { radius: 8, color: '#fff', weight: 2, fillColor: col, fillOpacity: .9 }).bindTooltip(esc(e.sector || e.parroquia)).addTo(capaOtros);
        (e.geometrias || []).map(geomDeServidor).forEach(function (g) { capaGeo(g, col, { fino: true }).addTo(capaOtros); });
      });
    }
    var modo = null, verts = [], caminar = null;

    function pintarFicha() {
      capaFicha.clearLayers();
      var color = '#013254'; // los dibujos de afectación van en azul; el sitio del evento, en rojo
      var uu = f.ubicacion;
      // Sitio del evento: globito rojo; no captura toques, así se puede dibujar encima
      if (uu && uu.lat != null) L.marker([uu.lat, uu.lon], { icon: ICONO_SITIO, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(capaFicha);
      f.geometrias.forEach(function (g, i) {
        capaGeo(g, color).on('click', function () { if (!modo) editarGeo(i); }).addTo(capaFicha);
      });
      $('#geoms').innerHTML = f.geometrias.map(function (g, i) {
        var t = nombreGeo(g.tipo) + (g.detalle ? ': ' + g.detalle : '');
        return '<div class="tarjeta geo-item" data-ver="' + i + '"><div style="flex:1"><b>' + esc(t) + '</b><br><span class="muted">' + medidaGeo(g) + '</span>' +
          (g.nota ? '<br><span>' + esc(g.nota) + '</span>' : '') + '</div>' +
          '<button class="btn chico" data-editar="' + i + '">Nota</button><button class="btn chico peligro" data-quitar="' + i + '">Quitar</button></div>';
      }).join('');
      $$('[data-quitar]').forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          confirmar('¿Quitar este elemento del mapa?', 'Quitar').then(function (ok) {
            if (!ok) return; f.geometrias.splice(Number(b.getAttribute('data-quitar')), 1); guardar(); pintarFicha(); herramientas();
          });
        };
      });
      $$('[data-editar]').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); editarGeo(Number(b.getAttribute('data-editar'))); }; });
      $$('[data-ver]').forEach(function (b) {
        b.onclick = function () {
          var capa = capaGeo(f.geometrias[Number(b.getAttribute('data-ver'))], '#000');
          if (capa.getBounds) mapa.fitBounds(capa.getBounds().pad(0.4), { maxZoom: 18 }); else mapa.setView(capa.getLatLng(), 18);
          $('#mapaFicha').scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
      });
    }
    // Nota (y tipo de punto crítico) de un elemento ya dibujado
    function editarGeo(i, nuevo) {
      var g = f.geometrias[i];
      var esPunto = formaGeo(g.tipo) === 'punto', esLinea = formaGeo(g.tipo) === 'linea';
      var opciones = esPunto ? CATALOGOS['Detalle Punto Crítico'].map(function (o) { return [o, o]; }) : esLinea ? CATALOGOS['Tipo de Línea'] : [];
      var actual = esPunto ? (g.detalle || '') : (esLinea && g.tipo !== 'Línea' ? grupoGeo(g.tipo) : '');
      var m = modal('<h2>' + esc(nombreGeo(g.tipo)) + '</h2>' +
        (opciones.length ? '<div class="etq">' + (esPunto ? '¿Qué hay en este punto?' : '¿Qué es esta línea?') + ' <span class="oblig">*</span></div><div class="opciones" id="mDet">' +
          opciones.map(function (o) { return '<button type="button" class="op' + (actual === o[1] ? ' sel' : '') + '" data-o="' + esc(o[1]) + '">' + esc(o[0]) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="campo"><label for="mNota" id="mNotaEt">Nota (opcional)</label><input type="text" id="mNota" maxlength="300" value="' + esc(g.nota || '') + '" placeholder="Ej.: agua hasta la rodilla, calle sin paso"><p class="muted">Puede dictar con el micrófono del teclado.</p></div>' +
        '<div class="fila-btn"><button class="btn" id="mNo">' + (nuevo ? 'Quitar ' + (esPunto ? 'punto' : esLinea ? 'línea' : 'área') : 'Cancelar') + '</button>' +
        '<button class="btn primario" id="mOk">Listo</button></div>', function () { if (nuevo) quitarSinTipo(i); });
      var det = actual;
      // "Otra línea" exige describirla en la nota
      function revisar() {
        var otra = esLinea && det === 'Otra línea';
        $('#mNotaEt', m).textContent = otra ? 'Describa la línea *' : 'Nota (opcional)';
        $('#mOk', m).disabled = (opciones.length && !det) || (otra && !$('#mNota', m).value.trim());
      }
      $$('#mDet .op', m).forEach(function (b) {
        b.onclick = function () { det = b.getAttribute('data-o'); $$('#mDet .op', m).forEach(function (x) { x.classList.toggle('sel', x === b); }); revisar(); };
      });
      $('#mNota', m).oninput = revisar;
      revisar();
      $('#mNo', m).onclick = function () {
        if (nuevo) { f.geometrias.splice(i, 1); guardar(); }
        cerrarModal(); pintarFicha(); herramientas();
      };
      $('#mOk', m).onclick = function () {
        if (esPunto) g.detalle = det; else g.detalle = '';
        if (esLinea) g.tipo = det;
        g.nota = $('#mNota', m).value.trim();
        cerrarModal(); guardar(); pintarFicha(); herramientas();
      };
    }
    // Si se cierra la ventana sin decir qué es la línea nueva, no queda una línea sin tipo
    function quitarSinTipo(i) {
      var g = f.geometrias[i];
      if (g && g.tipo === 'Línea') { f.geometrias.splice(i, 1); guardar(); pintarFicha(); herramientas(); }
    }
    function pintarTemp() {
      capaTemp.clearLayers();
      var ll = verts.map(function (c) { return [c[1], c[0]]; });
      ll.forEach(function (p) { L.circleMarker(p, { radius: 5, color: '#013254', fillColor: '#fff', fillOpacity: 1 }).addTo(capaTemp); });
      if (ll.length > 1) (TIPOS_GEO[modo] && TIPOS_GEO[modo].forma === 'linea' ? L.polyline(ll, { color: '#013254', weight: 6, dashArray: modo === 'Cauce desbordado' ? '12 8' : null }) : L.polygon(ll, { color: '#013254', weight: 3, dashArray: '6 4', fillOpacity: .15 })).addTo(capaTemp);
    }
    function herramientas() {
      var h;
      if (modo === 'sitio') {
        h = '<div class="aviso info"><b>Sitio del evento:</b> toque el mapa en el lugar afectado. Puede acercar con dos dedos antes de tocar.</div>' +
          '<div class="herr"><button class="btn" id="hCancelar" style="grid-column:1/-1">Cancelar</button></div>';
      } else if (!modo) {
        var lleno = f.geometrias.length >= MAX_GEOMETRIAS;
        // Dos grupos separados: la ubicación del evento (globito rojo) y los dibujos de la afectación (azul)
        var sitio = f.tipo === 'INICIAL' ? '<div class="grupo-herr sitio"><span class="etq-herr">Ubicación del evento</span><div class="barra-mapa"><button class="hbtn sitio" id="gpsMapa">📍 ' + (f.ubicacion && f.ubicacion.aceptada ? 'Mover el sitio' : 'Marcar el sitio') + '</button></div></div>' : '';
        h = sitio + '<div class="grupo-herr dibujo"><span class="etq-herr">Dibujar la afectación</span><div class="barra-mapa">' + (lleno ? '' :
          tiposPermitidos().map(function (t) { return '<button class="hbtn dib" data-dibujar="' + esc(t) + '">' + ICONO_GEO[formaGeo(t)] + ' ' + esc(CORTO_GEO[t] || nombreGeo(t)) + '</button>'; }).join('') +
          '<button class="hbtn dib" id="hCaminar">🚶 Caminar el borde</button>') + '</div></div>' +
          (lleno ? '<div class="aviso alerta">Llegó al máximo de ' + MAX_GEOMETRIAS + ' elementos en esta ficha.</div>' : '');
      } else if (modo === 'caminar') {
        h = '<div class="aviso info">Camine por el borde del área afectada. Puntos tomados: <b id="nPts">' + verts.length + '</b>. Se descartan los de precisión peor que ' + CONFIG.PRECISION_ACEPTABLE_M + ' m.</div>' +
          '<div class="herr"><button class="btn" id="hCancelar">Cancelar</button><button class="btn primario" id="hTerminar"' + (verts.length >= 3 ? '' : ' disabled') + '>Terminar</button></div>';
      } else {
        var min = TIPOS_GEO[modo].min;
        h = '<div class="aviso info"><b>' + esc(nombreGeo(modo)) + ':</b> ' + TIPOS_GEO[modo].ayuda + (min > 1 ? ' Puntos: <b>' + verts.length + '</b>' : '') + '</div>' +
          '<div class="herr' + (min > 1 ? ' tres' : '') + '">' + (min > 1 ? '<button class="btn" id="hDeshacer"' + (verts.length ? '' : ' disabled') + '>Deshacer</button>' : '') + '<button class="btn" id="hCancelar"' + (min > 1 ? '' : ' style="grid-column:1/-1"') + '>Cancelar</button>' +
          (min > 1 ? '<button class="btn primario" id="hTerminar"' + (verts.length >= min ? '' : ' disabled') + '>Terminar</button>' : '') + '</div>';
      }
      $('#herr').innerHTML = h;
      // Mientras se dibuja: se ocultan Salir/Siguiente y el mapa ocupa el alto disponible
      document.body.classList.toggle('dibujando', !!modo);
      setTimeout(function () { if (S.mapa === mapa) mapa.invalidateSize(); }, 50);
      $$('[data-dibujar]').forEach(function (b) { b.onclick = function () { modo = b.getAttribute('data-dibujar'); verts = []; herramientas(); $('#cajaMapa').scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
      if ($('#gpsMapa')) $('#gpsMapa').onclick = function () { if (S.marcarSitio) S.marcarSitio(); };
      if ($('#hCaminar')) $('#hCaminar').onclick = iniciarCaminata;
      if ($('#hDeshacer')) $('#hDeshacer').onclick = function () { verts.pop(); pintarTemp(); herramientas(); };
      if ($('#hCancelar')) $('#hCancelar').onclick = function () {
        var eraSitio = modo === 'sitio';
        terminarCaminata(); modo = null; verts = []; S.marcandoSitio = false; pintarTemp(); herramientas();
        if (eraSitio && !(f.ubicacion && f.ubicacion.aceptada)) iniciarGPS();
        pintarGPS();
      };
      if ($('#hTerminar')) $('#hTerminar').onclick = terminar;
    }
    function terminar() {
      var tipo = modo === 'caminar' ? 'Zona afectada' : modo;
      terminarCaminata();
      if (verts.length < TIPOS_GEO[tipo].min) { toast('Faltan puntos'); return; }
      f.geometrias.push({ id: uuid(), tipo: tipo, coordenadas: verts.map(function (c) { return [Number(c[0].toFixed(6)), Number(c[1].toFixed(6))]; }), detalle: '', nota: '' });
      modo = null; verts = []; guardar(); pintarTemp(); pintarFicha(); herramientas();
      // El punto crítico y la línea necesitan saber qué son: se pregunta enseguida
      if (tipo === 'Punto crítico' || tipo === 'Línea') editarGeo(f.geometrias.length - 1, true);
    }
    function iniciarCaminata() {
      modo = 'caminar'; verts = [];
      caminar = navigator.geolocation.watchPosition(function (p) {
        var c = p.coords; if (c.accuracy > CONFIG.PRECISION_ACEPTABLE_M) return;
        var ult = verts[verts.length - 1];
        if (ult && distancia(ult[1], ult[0], c.latitude, c.longitude) < 3) return;
        verts.push([c.longitude, c.latitude]); pintarTemp();
        if ($('#nPts')) $('#nPts').textContent = verts.length;
        if ($('#hTerminar')) $('#hTerminar').disabled = verts.length < 3;
        mapa.panTo([c.latitude, c.longitude]);
      }, function () {}, { enableHighAccuracy: true, maximumAge: 0 });
      herramientas();
    }
    function terminarCaminata() { if (caminar != null) { navigator.geolocation.clearWatch(caminar); caminar = null; } }
    S.detenerExtra = terminarCaminata;
    mapa.on('click', function (ev) {
      if (modo === 'sitio') {
        modo = null; S.marcandoSitio = false; herramientas();
        aceptarUbicacion({ lat: ev.latlng.lat, lon: ev.latlng.lng }, 'Manual');
        return;
      }
      if (!modo || modo === 'caminar') return;
      verts.push([ev.latlng.lng, ev.latlng.lat]); pintarTemp();
      if (TIPOS_GEO[modo].forma === 'punto') { terminar(); return; }
      herramientas();
    });
    // Cuando se fija o cambia la ubicación del sitio, el mapa la sigue
    S.alUbicar = function () {
      pintarFicha(); pintarOtros();
      var uu = f.ubicacion;
      if (uu && uu.lat != null && !f.geometrias.length) mapa.setView([uu.lat, uu.lon], 17);
    };
    S.alTipo = function () { textoZonas(); pintarFicha(); herramientas(); };
    // Marcar o mover el sitio del evento tocando este mismo mapa (sin ventana aparte)
    S.marcarSitio = function () {
      if (f.tipo !== 'INICIAL') return;
      detenerGPS(); terminarCaminata();
      modo = 'sitio'; verts = []; S.marcandoSitio = true; pintarTemp(); herramientas(); pintarGPS();
      var e = S.gpsEstado || {};
      if (!f.ubicacion && e.mejor) mapa.setView([e.mejor.lat, e.mejor.lon], Math.max(mapa.getZoom(), 16));
      $('#cajaMapa').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    // Mientras el GPS busca, se muestra en el mapa la posición aproximada con su margen de error
    var capaGPS = L.layerGroup().addTo(mapa), centrado = false;
    S.alGPS = function () {
      capaGPS.clearLayers();
      var e = S.gpsEstado || {};
      if ((f.ubicacion && f.ubicacion.aceptada) || !e.mejor || S.gpsWatch == null) return;
      L.circle([e.mejor.lat, e.mejor.lon], { radius: e.mejor.precision, color: '#013254', weight: 1, fillOpacity: .08, interactive: false }).addTo(capaGPS);
      L.circleMarker([e.mejor.lat, e.mejor.lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#2a7de1', fillOpacity: 1, interactive: false }).addTo(capaGPS);
      if (!centrado && !f.geometrias.length) { centrado = true; mapa.setView([e.mejor.lat, e.mejor.lon], 16); }
    };
    S.refrescarBarra = function () { if (!modo) herramientas(); };
    S.alGPS();
    pintarOtros(); pintarFicha(); herramientas();
    var g = capaFicha.getLayers().length > 1 ? L.featureGroup(capaFicha.getLayers()) : null;
    if (g) mapa.fitBounds(g.getBounds().pad(0.4), { maxZoom: 18 });
  }
  function longitud(c) { var s = 0; for (var i = 1; i < c.length; i++) s += distancia(c[i - 1][1], c[i - 1][0], c[i][1], c[i][0]); return s; }
  function areaM2(c) {
    var anillo = c.concat([c[0]]), lat0 = c[0][1] * Math.PI / 180, R = 6371008.8, r = Math.PI / 180, s = 0;
    for (var i = 0; i < anillo.length - 1; i++) {
      s += (anillo[i][0] * r * R * Math.cos(lat0)) * (anillo[i + 1][1] * r * R) - (anillo[i + 1][0] * r * R * Math.cos(lat0)) * (anillo[i][1] * r * R);
    }
    return Math.abs(s / 2);
  }

  // ---------------- Paso 7: Fotos y envío ----------------
  function pasoEnvio(cuerpo) {
    var f = S.ficha;
    var h = '';
    if (f.tipo !== 'CORRECCION') {
      h += '<div class="tarjeta"><h2>Fotos (opcional, hasta ' + CONFIG.MAX_FOTOS + ')</h2>' +
        '<div class="aviso info" style="font-weight:500">Fotografíe el daño. Evite rostros, sobre todo de niñas y niños: estas fotos pueden ir a informes.</div>' +
        '<div class="fila-btn"><label class="btn primario" style="margin:0">📷 Tomar foto<input type="file" accept="image/*" capture="environment" id="fCam" hidden></label>' +
        '<label class="btn" style="margin:0">Galería<input type="file" accept="image/*" multiple id="fGal" hidden></label></div>' +
        '<div class="fotos" id="listaFotos" style="margin-top:12px"></div></div>';
    }
    h += '<div class="tarjeta"><h2>Resumen</h2><div id="bloqueos"></div><table class="resumen" id="resumen"></table></div>' +
      '<button class="btn accion" id="enviar">Enviar reporte</button>' +
      '<div class="tarjeta"><h2>Reporte de esta ficha</h2><p class="muted">Funciona sin señal. También puede generarlo después desde "Mis fichas".</p>' +
      '<div class="fila-btn"><button class="btn" id="fPdf">Reporte PDF</button><button class="btn" id="fShp">Capas SHP</button></div></div>';
    cuerpo.innerHTML = h;
    if (f.tipo !== 'CORRECCION') {
      $('#fCam').onchange = function () { agregarFotos(this.files, f.id_visita).then(function () { pintarFotos(); }); this.value = ''; };
      $('#fGal').onchange = function () { agregarFotos(this.files, f.id_visita).then(function () { pintarFotos(); }); this.value = ''; };
      pintarFotos();
    }
    pintarResumen();
    $('#enviar').onclick = enviarFicha;
    $('#fPdf').onclick = function () { guardar(); pdfDeFicha(S.ficha); };
    $('#fShp').onclick = function () { guardar(); shpDeFicha(S.ficha); };
  }
  function bloqueos() {
    var f = S.ficha, v = f.valores, b = [];
    if (!f.ubicacion || f.ubicacion.lat == null) b.push([1, 'Falta la ubicación']);
    if (f.tipo === 'INICIAL' && f.ubicacion && !f.ubicacion.aceptada) b.push([1, 'Falta confirmar la ubicación']);
    if (f.tipo === 'INICIAL' && !v['Tipo de Evento']) b.push([1, 'Falta el tipo de evento']);
    if (!v['Código Parroquia'] && !(f.tipo !== 'INICIAL' && v['Parroquia'])) b.push([1, 'Falta la provincia, el cantón o la parroquia']);
    if (!v['Estado del Evento']) b.push([2, 'Falta el estado del evento']);
    if (f.geometrias.some(function (g) { return g.tipo === 'Línea'; })) b.push([1, 'Falta indicar qué es una línea dibujada (toque "Nota")']);
    if (f.geometrias.some(function (g) { return formaGeo(g.tipo) === 'punto' && !g.detalle; })) b.push([1, 'Falta indicar qué hay en un punto crítico (toque "Nota")']);
    if (f.tipo === 'INICIAL' && !v['Fecha Ocurrencia']) b.push([2, 'Falta la fecha y hora de ocurrencia']);
    if (!v['Hay Personas Afectadas']) b.push([4, 'Falta indicar si hay personas afectadas']);
    if (!v['Hay Viviendas Afectadas']) b.push([4, 'Falta indicar si hay viviendas afectadas']);
    if (v['Hay Infraestructura Esencial Afectada'] === 'Sí' && !(v['Infraestructura Esencial Afectada'] || []).length) b.push([5, 'Falta indicar qué infraestructura esencial está afectada']);
    if ((v['Infraestructura Esencial Afectada'] || []).indexOf('Otros') >= 0 && !String(v['Otra Infraestructura Afectada'] || '').trim()) b.push([5, 'Falta describir la otra infraestructura afectada']);
    if (f.tipo === 'CORRECCION' && !Object.keys(diferencias()).length && !geometriaCambio()) b.push([1, 'No hay cambios que corregir']);
    return b;
  }
  function pintarResumen() {
    var f = S.ficha, v = f.valores;
    var bl = bloqueos();
    $('#bloqueos').innerHTML = bl.map(function (x) { return '<div class="aviso error" data-paso="' + x[0] + '" style="cursor:pointer">' + esc(x[1]) + ' ›</div>'; }).join('') +
      advertencias().map(function (a) { return '<div class="aviso alerta" data-paso="4" style="cursor:pointer">' + esc(a) + '</div>'; }).join('') +
      (f.tipo === 'INICIAL' && !f.geometrias.some(function (g) { return formaGeo(g.tipo) === 'poligono'; }) ? '<div class="aviso alerta" data-paso="1" style="cursor:pointer">' + 'No se dibujó ninguna área afectada' + '. Puede enviar igual o volver al mapa ›</div>' : '');
    function fila(et, val, paso) { return '<tr class="ir" data-paso="' + paso + '"><td>' + esc(et) + '</td><td><b>' + (val === '' || val == null ? '<span class="muted">Sin dato</span>' : esc(val)) + '</b></td></tr>'; }
    DB.porIndice('fotos', 'id_visita', f.id_visita).then(function (fotos) {
      $('#resumen').innerHTML =
        fila('Evento adverso', Eventos.etiqueta(v['Tipo de Evento'] || 'Inundación', v['Subtipo']), 1) +
        fila('Sitio', (v['Sector'] || '') + (v['Parroquia'] ? ' · ' + v['Parroquia'] + ', ' + v['Cantón'] + (v['Provincia'] ? ', ' + v['Provincia'] : '') : ''), 1) +
        fila('Ocurrencia', v['Fecha Ocurrencia'] ? fechaCompleta(v['Fecha Ocurrencia'] + ':00-05:00') + (v['Hora Aproximada'] === 'Sí' ? ' (aproximada)' : '') : '', 2) +
        fila('Estado', v['Estado del Evento'], 2) +
        fila('Caracterización técnica', nCaracterizacion(v) ? nCaracterizacion(v) + ' variables' : '', 3) +
        fila('Personas afectadas', v['Hay Personas Afectadas'], 4) +
        fila('Viviendas afectadas', v['Hay Viviendas Afectadas'], 4) +
        fila('Recomendación inmediata', (v['Recomendación Inmediata'] || []).join(', '), 7) +
        fila('Mapa', f.geometrias.length ? resumenGeo(f.geometrias) : 'Solo el punto del sitio', 1) +
        (f.tipo !== 'CORRECCION' ? fila('Fotos', String(fotos.length), PASO_ENVIO) : '');
      $$('[data-paso]').forEach(function (r) { r.onclick = function () { guardar(); vistaPaso(Number(r.getAttribute('data-paso'))); }; });
    });
    $('#enviar').disabled = bl.length > 0;
  }
  function fmt(x) { return x === '' || x == null ? 'sin dato' : String(x).replace('.', ','); }
  function resumenGeo(lista) {
    var n = {}; lista.forEach(function (g) { var t = grupoGeo(g.tipo); n[t] = (n[t] || 0) + 1; });
    return Object.keys(n).map(function (t) { return n[t] + ' ' + (n[t] > 1 ? { 'Zona afectada': 'áreas afectadas', 'Tramo de vía': 'vías afectadas', 'Cauce desbordado': 'cauces desbordados', 'Otra línea': 'otras líneas afectadas', 'Punto crítico': 'puntos críticos' }[t] : nombreGeo(t).toLowerCase()); }).join(', ');
  }

  function comprimir(file) {
    var objetivo = CONFIG.FOTO_OBJETIVO_KB * 1024;
    return new Promise(function (ok, mal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1600, q = 0.75, intento = 0;
        (function paso() {
          var esc2 = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          var c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * esc2); c.height = Math.round(img.naturalHeight * esc2);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) {
            intento++;
            if (b.size > objetivo * 1.2 && intento < 5) { max = Math.round(max * 0.85); q = Math.max(0.5, q - 0.07); paso(); }
            else { URL.revokeObjectURL(url); ok(b); }
          }, 'image/jpeg', q);
        })();
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')); };
      img.src = url;
    });
  }
  function posicionRapida() {
    return new Promise(function (ok) {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lon: p.coords.longitude }); }, function () { ok(null); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 120000 });
    });
  }
  function agregarFotos(files, idVisita) {
    var lista = Array.prototype.slice.call(files || []); // copia antes de que se limpie el campo
    return DB.porIndice('fotos', 'id_visita', idVisita).then(function (existentes) {
      var libres = CONFIG.MAX_FOTOS - existentes.length;
      if (lista.length > libres) toast('Máximo ' + CONFIG.MAX_FOTOS + ' fotos por ficha');
      lista = lista.slice(0, Math.max(0, libres));
      if (!lista.length) return;
      toast('Procesando ' + lista.length + ' foto(s)…');
      return posicionRapida().then(function (pos) {
        return lista.reduce(function (p, file) {
          return p.then(function () { return comprimir(file); }).then(function (blob) {
            return DB.put('fotos', { id_foto: uuid(), id_visita: idVisita, blob: blob, etiqueta: '', fecha: ahoraISO(),
              lat: pos ? pos.lat : '', lon: pos ? pos.lon : '', estado: 'pendiente' });
          }).catch(function (e) { toast(e.message); });
        }, Promise.resolve());
      });
    });
  }
  function pintarFotos(contenedor, idVisita, soloLectura) {
    var cont = contenedor || $('#listaFotos'); idVisita = idVisita || S.ficha.id_visita;
    if (!cont) return Promise.resolve();
    return DB.porIndice('fotos', 'id_visita', idVisita).then(function (fotos) {
      (cont._urls || []).forEach(URL.revokeObjectURL); cont._urls = [];
      cont.innerHTML = fotos.map(function (x) {
        var u = URL.createObjectURL(x.blob); cont._urls.push(u);
        var enviada = x.estado === 'enviada';
        return '<div class="foto"><img src="' + u + '" alt="Foto">' +
          (enviada ? '<span class="chip verde est">Enviada</span>' : (!soloLectura ? '<button class="quitar" data-q="' + x.id_foto + '" aria-label="Quitar">×</button>' : '')) +
          '<div class="pie"><select data-et="' + x.id_foto + '"' + (enviada ? ' disabled' : '') + '><option value="">Etiqueta…</option>' +
          CATALOGOS['Etiqueta Foto'].map(function (e) { return '<option' + (x.etiqueta === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></div></div>';
      }).join('') || '<p class="muted">Sin fotos.</p>';
      $$('[data-q]', cont).forEach(function (b) {
        b.onclick = function () { DB.del('fotos', b.getAttribute('data-q')).then(function () { pintarFotos(contenedor, idVisita, soloLectura); if ($('#resumen')) pintarResumen(); }); };
      });
      $$('[data-et]', cont).forEach(function (s) {
        s.onchange = function () { var id = s.getAttribute('data-et'); DB.get('fotos', id).then(function (x) { x.etiqueta = s.value; return DB.put('fotos', x); }); };
      });
      if ($('#resumen') && !contenedor) pintarResumen();
    });
  }

  function diferencias() {
    var f = S.ficha, d = {};
    Object.keys(f.valores).forEach(function (k) {
      if (JSON.stringify(f.valores[k]) !== JSON.stringify(f.base[k])) d[k] = f.valores[k];
    });
    if (f.ubicacion_base && (f.ubicacion.lat !== f.ubicacion_base.lat || f.ubicacion.lon !== f.ubicacion_base.lon)) {
      d['Latitud'] = f.ubicacion.lat; d['Longitud'] = f.ubicacion.lon;
      d['Precisión (m)'] = f.ubicacion.precision == null ? '' : Math.round(f.ubicacion.precision);
      d['Método Ubicación'] = f.ubicacion.metodo;
    }
    return d;
  }
  // Solo aplica a correcciones: compara con la geometría original de la visita
  function geometriaCambio() {
    var f = S.ficha;
    return JSON.stringify(firmasGeo(f.geometrias)) !== f.geometrias_base;
  }

  function enviarFicha() {
    var f = S.ficha;
    if (bloqueos().length) return pintarResumen();
    DB.porIndice('fotos', 'id_visita', f.id_visita).then(function (fotos) {
      f.fotos_declaradas = fotos.length;
      if (f.tipo === 'CORRECCION') {
        f.cambios = diferencias();
        f.fecha_observacion = ahoraISO();
        // La corrección reemplaza todas las geometrías de la visita corregida
        f.geometrias_envio = geometriaCambio() ? geometriasAEnviar(f, true) : [];
      } else {
        // Solo se envían los tipos que cambiaron en esta visita, cada uno con su conjunto completo
        f.geometrias_envio = geometriasAEnviar(f, false);
      }
      var m0 = modal('<h2>Preparando el reporte…</h2><p class="muted">Se generan el reporte PDF y las capas SHP para enviarlos con la ficha.</p>');
      return prepararArchivos(f).then(function () {
        f.estado = 'pendiente';
        f.encolada = ahoraISO();
        f.error = '';
        return guardar();
      });
    }).then(function () {
      if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(function (r) { if (r.sync) r.sync.register('enviar-fichas').catch(function () {}); });
      var enLinea = navigator.onLine;
      var m = modal('<h2>' + (enLinea ? 'Enviando…' : 'Guardada en el teléfono') + '</h2><p id="mTxt">' +
        (enLinea ? 'El reporte queda como enviado solo cuando el servidor confirma que lo recibió.' : 'Se enviará automáticamente cuando haya señal.') + ' El reporte PDF y las capas SHP se guardan también en las carpetas del servidor.</p>' +
        '<div class="fila-btn"><button class="btn" id="mPdf">Reporte PDF</button><button class="btn" id="mShp">Capas SHP</button></div>' +
        '<button class="btn primario" id="mOk">Ir al inicio</button>');
      var fEnv = S.ficha;
      $('#mPdf', m).onclick = function () { pdfDeFicha(fEnv); };
      $('#mShp', m).onclick = function () { shpDeFicha(fEnv); };
      $('#mOk', m).onclick = function () { cerrarModal(); S.ficha = null; cargarDatos().then(vistaInicio); };
      if (enLinea) {
        Sync.sincronizar().then(function (r) {
          return DB.get('fichas', f.id_visita).then(function (g) {
            if (!$('#mTxt')) return;
            if (g.estado === 'enviada') $('#mTxt').innerHTML = '✓ El servidor recibió el reporte.' + (g.avisos && g.avisos.length ? '<br><b>' + esc(g.avisos.join('. ')) + '</b>' : '') + (r.fotos ? '<br>Fotos enviadas: ' + r.fotos : '') + (r.archivos ? '<br>Reporte PDF y capas SHP guardados: ' + r.archivos : '');
            else if (g.estado === 'error') $('#mTxt').innerHTML = '<span style="color:var(--error)"><b>El servidor rechazó la ficha:</b> ' + esc(g.error) + '</span><br>Ábrala desde Mis fichas para corregirla.';
            else $('#mTxt').textContent = 'No se pudo enviar ahora. Quedó guardada y se enviará cuando haya señal.';
          });
        });
      }
    });
  }

  // ----------------------------------------------------------------
  // Mis fichas
  // ----------------------------------------------------------------
  function vistaMisFichas() {
    limpiarVista(); marcar('mis'); titulo('Mis fichas', vistaInicio);
    Promise.all([DB.todos('fichas'), DB.todos('fotos')]).then(function (r) {
      S.fichas = r[0];
      var fotos = r[1];
      var orden = { error: 0, borrador: 1, pendiente: 2, enviando: 2, enviada: 3 };
      var lista = S.fichas.slice().sort(function (a, b) { return (orden[a.estado] - orden[b.estado]) || (msDe(b.actualizada) - msDe(a.actualizada)); });
      var nombres = { borrador: 'Borrador', pendiente: 'Pendiente de envío', enviando: 'Enviando', enviada: 'Enviada', error: 'Error' };
      var color = { borrador: 'amb', pendiente: 'azul', enviando: 'azul', enviada: 'verde', error: 'rojo' };
      $('#vista').innerHTML = lista.length ? lista.map(function (f) {
        var fs = fotos.filter(function (x) { return x.id_visita === f.id_visita; });
        var fe = fs.filter(function (x) { return x.estado === 'enviada'; }).length;
        var acciones = '';
        if (f.estado === 'borrador') acciones = '<button class="btn chico primario" data-a="abrir">Continuar</button><button class="btn chico peligro" data-a="borrar">Descartar</button>';
        else if (f.estado === 'pendiente') acciones = '<button class="btn chico" data-a="abrir">Editar antes de enviar</button>';
        else if (f.estado === 'error') acciones = '<button class="btn chico primario" data-a="abrir">Corregir y reenviar</button>';
        else if (f.estado === 'enviada') {
          if (f.tipo !== 'CORRECCION' && f.autor === S.sesion.codigo) acciones += '<button class="btn chico" data-a="corregir">Corregir un dato</button>';
          if (f.tipo !== 'CORRECCION') acciones += '<button class="btn chico" data-a="fotos">Agregar fotos</button>';
        }
        return '<div class="tarjeta" data-id="' + f.id_visita + '"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(nombreTipo(f)) + ': ' + esc(f.valores['Sector'] || f.id_evento) + '</b>' +
          '<span class="chip ' + color[f.estado] + '">' + nombres[f.estado] + '</span></div>' +
          '<div class="muted">' + esc(f.valores['Parroquia'] || '') + ' · observado ' + fechaLegible(f.fecha_observacion) + (f.autor !== S.sesion.codigo ? ' · autor ' + esc(f.autor) : '') + '</div>' +
          (fs.length ? '<div class="muted">Fotos: ' + (f.estado === 'enviada' && fe < fs.length ? 'subiendo ' + fe + ' de ' + fs.length : fs.length) + '</div>' : '') +
          (f.error ? '<div class="aviso ' + (f.estado === 'error' ? 'error' : 'alerta') + '" style="margin-top:8px">' + esc(f.error) + '</div>' : '') +
          (f.avisos && f.avisos.length ? '<div class="aviso info" style="margin-top:8px">' + esc(f.avisos.join('. ')) + '</div>' : '') +
          '<div class="fila-btn" style="margin-top:10px;flex-wrap:wrap">' + acciones +
          (f.ubicacion && f.ubicacion.lat != null && f.tipo !== 'CORRECCION' ? '<button class="btn chico" data-a="pdf">Reporte PDF</button><button class="btn chico" data-a="shp">SHP</button>' : '') + '</div></div>';
      }).join('') : '<p class="muted">Aún no hay fichas en este teléfono.</p>';
      $$('[data-a]').forEach(function (b) {
        b.onclick = function () {
          var id = b.closest('[data-id]').getAttribute('data-id');
          var f = S.fichas.find(function (x) { return x.id_visita === id; });
          var a = b.getAttribute('data-a');
          if (a === 'abrir') abrirFicha(f, f.estado === 'error' ? PASO_ENVIO : null);
          if (a === 'corregir') nuevaFicha('CORRECCION', null, f);
          if (a === 'fotos') vistaFotosPosteriores(f);
          if (a === 'pdf') pdfDeFicha(f);
          if (a === 'shp') shpDeFicha(f);
          if (a === 'borrar') confirmar('¿Descartar este borrador? Se perderán sus datos y fotos.', 'Descartar').then(function (ok) {
            if (!ok) return;
            DB.porIndice('fotos', 'id_visita', id).then(function (fs) { return Promise.all(fs.map(function (x) { return DB.del('fotos', x.id_foto); })); })
              .then(function () { return DB.del('fichas', id); }).then(vistaMisFichas);
          });
        };
      });
    });
  }
  function vistaFotosPosteriores(f) {
    limpiarVista(); marcar('fotos'); titulo('Agregar fotos', vistaMisFichas);
    $('#vista').innerHTML = '<div class="aviso info">Las fotos se agregan a la visita ya enviada de <b>' + esc(f.valores['Sector'] || f.id_evento) + '</b>, sin crear otra.</div>' +
      '<div class="aviso info" style="font-weight:500">Evite rostros, sobre todo de niñas y niños.</div>' +
      '<div class="fila-btn"><label class="btn primario" style="margin:0">📷 Tomar foto<input type="file" accept="image/*" capture="environment" id="fCam" hidden></label>' +
      '<label class="btn" style="margin:0">Galería<input type="file" accept="image/*" multiple id="fGal" hidden></label></div>' +
      '<div class="fotos" id="fp" style="margin-top:12px"></div><button class="btn accion" id="subir" style="margin-top:16px">Enviar fotos</button>';
    var pintar = function () { return pintarFotos($('#fp'), f.id_visita); };
    $('#fCam').onchange = function () { agregarFotos(this.files, f.id_visita).then(function () { pintar(); }); this.value = ''; };
    $('#fGal').onchange = function () { agregarFotos(this.files, f.id_visita).then(function () { pintar(); }); this.value = ''; };
    $('#subir').onclick = function () { enviarAhora().then(pintar); };
    pintar();
  }

  // ----------------------------------------------------------------
  // Respaldo entre teléfonos
  // ----------------------------------------------------------------
  function vistaRespaldo() {
    limpiarVista(); marcar('respaldo'); titulo('Respaldo entre teléfonos', vistaInicio);
    $('#vista').innerHTML =
      '<div class="tarjeta"><h2>Exportar</h2><p>Genera un archivo con las fichas y fotos que aún no se han enviado. Páselo a otro teléfono <b>sin internet</b> con Quick Share (Android) o AirDrop (iPhone).</p>' +
      '<p class="muted">Entre Android e iPhone no hay transferencia directa: guarde el archivo en una memoria o espere a tener señal.</p>' +
      '<button class="btn primario" id="exp">Exportar respaldo</button></div>' +
      '<div class="tarjeta"><h2>Importar</h2><p>Cargue el respaldo que recibió de un compañero. Las fichas conservan el código y la hora del autor, y no se duplican si ambos teléfonos llegan a enviarlas.</p>' +
      '<label class="btn">Elegir archivo de respaldo<input type="file" accept=".json,application/json" id="imp" hidden></label><div id="msg"></div></div>';
    $('#exp').onclick = exportar;
    $('#imp').onchange = function () { if (this.files[0]) importar(this.files[0]); };
  }
  function blobABase64(b) { return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.readAsDataURL(b); }); }
  function exportar() {
    Promise.all([DB.todos('fichas'), DB.todos('fotos')]).then(function (r) {
      var fichas = r[0].filter(function (f) { return f.estado !== 'enviada'; });
      var ids = {}; r[0].forEach(function (f) { ids[f.id_visita] = true; });
      var fotos = r[1].filter(function (x) { return x.estado !== 'enviada' && ids[x.id_visita]; });
      if (!fichas.length && !fotos.length) { toast('No hay nada pendiente para respaldar'); return; }
      var fichasFotos = {}; fotos.forEach(function (x) { fichasFotos[x.id_visita] = true; });
      // fichas enviadas que tienen fotos pendientes viajan como referencia
      r[0].forEach(function (f) { if (f.estado === 'enviada' && fichasFotos[f.id_visita]) fichas.push(f); });
      return Promise.all(fotos.map(function (x) {
        return blobABase64(x.blob).then(function (b64) { var y = Object.assign({}, x); delete y.blob; y.mime = x.blob.type; y.base64 = b64; return y; });
      })).then(function (fotos64) {
        var d = new Date();
        var datos = { formato: 'respaldo-afectaciones-galapagos', version: 1, exportado: ahoraISO(), por: S.sesion.codigo, fichas: fichas, fotos: fotos64 };
        var nombre = 'respaldo-' + S.sesion.codigo + '-' + d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + '-' + dos(d.getHours()) + dos(d.getMinutes()) + '.json';
        var file = new File([JSON.stringify(datos)], nombre, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: 'Respaldo de fichas' }).catch(function () { descargar(file); });
        }
        descargar(file);
      });
    });
  }
  function descargar(file) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('Respaldo guardado en Descargas');
  }
  function importar(file) {
    var r = new FileReader();
    r.onload = function () {
      var d; try { d = JSON.parse(r.result); } catch (e) { $('#msg').innerHTML = '<div class="aviso error">El archivo no es un respaldo válido.</div>'; return; }
      if (d.formato !== 'respaldo-afectaciones-galapagos') { $('#msg').innerHTML = '<div class="aviso error">El archivo no es un respaldo de esta app.</div>'; return; }
      var nf = 0, nfo = 0;
      Promise.all((d.fichas || []).map(function (f) {
        return DB.get('fichas', f.id_visita).then(function (ex) {
          if (ex) return;
          if (f.estado === 'enviando' || f.estado === 'error') f.estado = 'pendiente';
          f.importada_de = d.por; nf++;
          return DB.put('fichas', f);
        });
      })).then(function () {
        return Promise.all((d.fotos || []).map(function (x) {
          return DB.get('fotos', x.id_foto).then(function (ex) {
            if (ex) return;
            var bin = atob(x.base64), arr = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            var y = Object.assign({}, x); delete y.base64; delete y.mime; y.blob = new Blob([arr], { type: x.mime || 'image/jpeg' }); nfo++;
            return DB.put('fotos', y);
          });
        }));
      }).then(cargarDatos).then(function () {
        $('#msg').innerHTML = '<div class="aviso ok">Importadas ' + nf + ' ficha(s) y ' + nfo + ' foto(s) de ' + esc(d.por) + '. Se enviarán cuando haya señal.</div>';
        actualizarConexion(); enviarAhora(true);
      });
    };
    r.readAsText(file);
  }

  // ----------------------------------------------------------------
  // Mapa sin conexión: descarga del mapa base propio por cantón o por provincia
  // ----------------------------------------------------------------
  function geomsDe(tipo, cod) {
    return (S.parroquias ? S.parroquias.features : []).filter(function (ft) { return tipo === 'C' ? ft.properties.c === cod : ft.properties.v === cod; })
      .map(function (ft) { return ft.geometry; });
  }
  function vistaMapaOffline() {
    limpiarVista(); marcar('mapaoff'); titulo('Mapa sin conexión', vistaInicio);
    var cancelar = false, enCurso = false;
    var codIni = (S.ficha && S.ficha.valores['Código Parroquia']) || '';
    S.offProv = S.offProv || codIni.slice(0, 2); S.offCant = S.offCant || codIni.slice(0, 4);
    $('#vista').innerHTML = '<div class="tarjeta"><h2>Descargar el mapa</h2>' +
      '<p>Guarda en el teléfono el mapa base de un cantón o de una provincia para ubicarse y dibujar sin señal. Hágalo con wifi.</p>' +
      '<div class="campo"><div class="etq">Provincia</div><select id="oProv"></select></div>' +
      '<div class="campo"><div class="etq">Cantón</div><select id="oCant"></select></div>' +
      '<div id="oPlan" class="muted"></div>' +
      '<div class="fila-btn"><button class="btn primario" id="oCanton" disabled>Descargar el cantón</button><button class="btn" id="oProvBtn" disabled>Descargar la provincia</button></div>' +
      '<div id="oProg" hidden><div class="barra-progreso"><div id="bp"></div></div><p id="bpTxt" class="muted"></p><button class="btn chico" id="oCancel">Detener</button></div></div>' +
      '<div class="tarjeta"><h2>Mapas guardados en este teléfono</h2><div id="oLista"></div><p class="muted">La imagen satelital solo carga con señal. Fuera de lo descargado, el mapa se ve solo con señal.</p></div>';
    if (!S.parroquias) { $('#oPlan').innerHTML = '<div class="aviso alerta">Aún no se cargan los límites territoriales. Abra esta pantalla con señal.</div>'; }
    function pintarSel() {
      $('#oProv').innerHTML = opcionesDPA(DPA, S.offProv, 'Elegir…');
      $('#oCant').innerHTML = S.offProv ? opcionesDPA(DPA[S.offProv].c, S.offCant, 'Elegir…') : '<option value="">Primero elija la provincia</option>';
      planes();
    }
    var planC = null, planP = null;
    function planes() {
      planC = planP = null; $('#oCanton').disabled = $('#oProvBtn').disabled = true; $('#oPlan').textContent = '';
      if (!S.parroquias || !S.offProv) return;
      var pv = S.offProv, ca = S.offCant;
      var promesas = [MapaBase.planificar({ id: 'P:' + pv, prov: pv, tipo: 'Provincia', nombre: 'Provincia ' + DPA[pv].n, geoms: geomsDe('P', pv) })];
      if (ca) promesas.push(MapaBase.planificar({ id: 'C:' + ca, prov: pv, tipo: 'Cantón', nombre: 'Cantón ' + DPA[pv].c[ca].n + ' (' + DPA[pv].n + ')', geoms: geomsDe('C', ca) }));
      Promise.all(promesas).then(function (r) {
        planP = r[0]; planC = r[1] || null;
        $('#oPlan').innerHTML = (planC ? '<p>Cantón: unas ' + planC.teselas.length.toLocaleString('es') + ' piezas, aprox. <b>' + planC.mb + ' MB</b>.</p>' : '') +
          '<p>Provincia completa: unas ' + planP.teselas.length.toLocaleString('es') + ' piezas, aprox. <b>' + planP.mb + ' MB</b>.</p>';
        $('#oCanton').disabled = !planC || enCurso; $('#oProvBtn').disabled = enCurso;
      }).catch(function () { $('#oPlan').innerHTML = '<div class="aviso alerta">No se pudo leer el índice del mapa. Intente con señal.</div>'; });
    }
    function lista() {
      MapaBase.descargados().then(function (l) {
        var ver = null; MapaBase.indice().then(function (i) { ver = i.version; }).catch(function () {}).then(function () {
          $('#oLista').innerHTML = l.length ? l.map(function (a) {
            return '<div class="tarjeta" style="display:flex;gap:8px;align-items:center;padding:10px"><div style="flex:1"><b>' + esc(a.nombre) + '</b><br><span class="muted">' + fechaLegible(new Date(a.fecha).toISOString()) + ' · ' + a.mb + ' MB' +
              (a.fallidas ? ' · ' + a.fallidas + ' piezas pendientes: repita la descarga' : '') + '</span>' +
              (ver && a.version !== ver ? '<br><span class="chip amb">Hay un mapa más reciente: vuelva a descargarlo</span>' : '') + '</div>' +
              '<button class="btn chico peligro" data-borrar="' + esc(a.id) + '">Quitar</button></div>';
          }).join('') : '<p class="muted">Ninguno todavía.</p>';
          $$('[data-borrar]').forEach(function (b) {
            b.onclick = function () {
              confirmar('¿Quitar este mapa del teléfono?', 'Quitar').then(function (ok) { if (ok) MapaBase.borrar(b.getAttribute('data-borrar')).then(lista); });
            };
          });
        });
      });
    }
    function bajar(plan) {
      if (!navigator.onLine) return toast('Se necesita señal');
      var hacer = function () {
        enCurso = true; cancelar = false;
        $('#oCanton').disabled = $('#oProvBtn').disabled = true; $('#oProg').hidden = false;
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
        MapaBase.descargar(plan, function (h, t, fall) {
          if (!$('#bp')) return;
          $('#bp').style.width = (100 * h / t) + '%';
          $('#bpTxt').textContent = h.toLocaleString('es') + ' de ' + t.toLocaleString('es') + (fall ? ' · ' + fall + ' fallidas' : '');
        }, function () { return cancelar; }).then(function (r) {
          enCurso = false;
          if (!$('#oProg')) return;
          $('#oProg').hidden = true; planes(); lista();
          toast(r.cancelado ? 'Descarga detenida. Puede retomarla: lo ya bajado se conserva.' : r.fallidas ? 'Mapa guardado con ' + r.fallidas + ' piezas fallidas. Repita para completarlo.' : 'Mapa guardado: ' + plan.area.nombre);
        });
      };
      // Aviso si el teléfono tiene poco espacio
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (e) {
          var libreMB = (e.quota - e.usage) / 1048576;
          if (libreMB < plan.mb * 1.5) confirmar('El teléfono tiene poco espacio disponible para la app (unos ' + Math.round(libreMB) + ' MB). ¿Intentar igual?', 'Intentar').then(function (ok) { if (ok) hacer(); });
          else hacer();
        }).catch(hacer);
      } else hacer();
    }
    $('#oProv').onchange = function () { S.offProv = this.value; S.offCant = ''; pintarSel(); };
    $('#oCant').onchange = function () { S.offCant = this.value; planes(); };
    $('#oCanton').onclick = function () { if (planC) bajar(planC); };
    $('#oProvBtn').onclick = function () {
      if (!planP) return;
      confirmar('La provincia completa pesa unos ' + planP.mb + ' MB y puede tardar varios minutos. ¿Descargar?', 'Descargar').then(function (ok) { if (ok) bajar(planP); });
    };
    $('#oCancel').onclick = function () { cancelar = true; };
    S.detenerExtra = function () { cancelar = true; };
    pintarSel(); lista();
  }

  // ----------------------------------------------------------------
  // Arranque
  // ----------------------------------------------------------------
  // Errores inesperados de la app: se informan al servidor (como máximo 5 por sesión) para el registro de errores
  var erroresInformados = 0;
  function informarError(donde, msg) {
    if (erroresInformados >= 5 || !CONFIG.BACKEND_URL) return;
    erroresInformados++;
    var cuerpo = { accion: 'reportarError', donde: donde, mensaje: String(msg).slice(0, 1500), version: CONFIG.VERSION, correo: S.sesion ? S.sesion.correo : '' };
    if (navigator.onLine) Sync.post(cuerpo, 15000).catch(function () {});
  }
  window.addEventListener('error', function (e) { informarError('pagina', (e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || '')); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; informarError('promesa', r && (r.stack || r.message) || r); });

  // Botón atrás del teléfono: regresa a la pantalla anterior dentro de la app.
  // En la pantalla principal pide una segunda pulsación (dentro de 2 segundos) para salir.
  function botonAtras() {
    var listo = false, salida = null;
    function armar() { if (listo) return; try { history.pushState({ app: 1 }, ''); listo = true; } catch (e) {} }
    window.addEventListener('popstate', function () {
      listo = false;
      if (salida) { clearTimeout(salida); salida = null; }
      var b;
      if ($('#modal').innerHTML) {
        b = $('#modal #mNo');
        if (b) b.click(); else cerrarModal();
        return armar();
      }
      // Dibujando en el mapa: Atrás cancela el dibujo; en la ficha: paso anterior; en otras pantallas: botón ‹ de la barra
      b = $('#hCancelar') || $('#ant') || ($('#btnVolver').hidden ? null : $('#btnVolver'));
      if (b) { b.click(); return armar(); }
      // Pantalla principal: la siguiente pulsación sale de la app; si no llega en 2 segundos, se vuelve a proteger
      toast('Presione atrás otra vez para salir', 2000);
      salida = setTimeout(function () { salida = null; armar(); }, 2000);
    });
    document.addEventListener('click', armar, true);
    armar();
  }

  function arrancar() {
    botonAtras();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
    window.addEventListener('online', function () { actualizarConexion(); if (S.sesion) reintentarLuego(1, 15); });
    window.addEventListener('offline', actualizarConexion);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && S.sesion && vistaActual !== 'ficha') enviarAhora(true);
    });
    setInterval(function () {
      if (!S.sesion || !navigator.onLine || document.visibilityState !== 'visible') return;
      var hay = S.fichas.some(function (f) { return f.estado === 'pendiente'; });
      var vieja = !S.eventosHora || Date.now() - S.eventosHora > 15 * 60e3;
      if (hay || vieja) enviarAhora(true);
    }, 60000);
    if (typeof BroadcastChannel !== 'undefined') {
      new BroadcastChannel('sync-afectaciones').onmessage = function (e) {
        if (e.data.tipo === 'fin' || e.data.tipo === 'eventos') cargarDatos().then(actualizarConexion);
      };
    }
    // El generador de PDF se carga en segundo plano: así el reporte también funciona sin señal
    setTimeout(function () { ReportePDF.cargar().catch(function () {}); }, 4000);
    fetch('datos/parroquias.geojson').then(function (r) { return r.ok ? r.json() : null; }).then(function (g) { S.parroquias = g; }).catch(function () {});

    if (!estaInstalada()) { vistaInstalar(); return; }
    // Si el almacenamiento del teléfono no responde, se reintenta con una conexión nueva antes de avisar
    var inicioArranque = Date.now();
    function cargarConReintentos(n) {
      return cargarDatos().catch(function (err) {
        if (n >= 3) throw err;
        if ($('#vista')) $('#vista').innerHTML = '<div class="tarjeta"><p class="muted">Abriendo los datos guardados del teléfono… (intento ' + (n + 1) + ' de 3)</p></div>';
        return new Promise(function (ok) { setTimeout(ok, 800); }).then(function () { return cargarConReintentos(n + 1); });
      });
    }
    cargarConReintentos(1).then(function () {
      if (Date.now() - inicioArranque > 6000) informarError('arranque-lento', 'Apertura en ' + Math.round((Date.now() - inicioArranque) / 1000) + ' s. ' + (DB.diagnostico() || '') + ' · ' + navigator.userAgent);
      actualizarConexion();
      if (!S.sesion) return vistaAcceso();
      vistaInicio();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      enviarAhora(true);
    }).catch(function (err) {
      var det = (err && (err.message || err)) + ' · ' + (DB.diagnostico() || 'sin bloqueo') + ' · ' + navigator.userAgent;
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { informarError('arranque', det + ' · uso ' + Math.round((e.usage || 0) / 1048576) + ' MB de ' + Math.round((e.quota || 0) / 1048576) + ' MB'); }).catch(function () { informarError('arranque', det); });
      else informarError('arranque', det);
      fallaArranque();
    });
  }
  function fallaArranque() {
    titulo('Levantamiento de información');
    $('#vista').innerHTML = '<div class="tarjeta"><h2>La app no terminó de abrir</h2><p>El almacenamiento del teléfono no respondió a tiempo. ' +
      'Sus fichas guardadas no se pierden. Toque Reintentar; si continúa, cierre la app por completo y vuelva a abrirla.</p>' +
      '<button class="btn primario" id="reintentar">Reintentar</button></div>';
    $('#reintentar').onclick = function () { location.reload(); };
  }
  arrancar();

  // Acceso para pruebas automáticas
  window.__app = { S: S, vistaPaso: vistaPaso, nuevaFicha: nuevaFicha, cargarDatos: cargarDatos, listaEventos: listaEventos, vistaInicio: vistaInicio, aceptarUbicacion: aceptarUbicacion };
})();
