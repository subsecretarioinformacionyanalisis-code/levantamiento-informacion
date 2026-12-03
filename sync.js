/* Sincronización con el backend. Se usa desde la página y desde el service worker (sin DOM). */
var Sync = (function () {
  var corriendo = false, actual = null;
  var canal = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('sync-afectaciones') : null;

  function avisar(m) { try { if (canal) canal.postMessage(m); } catch (e) {} }

  function ErrorRed(msg) { this.message = msg; this.red = true; }

  function post(cuerpo, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 45000) : null;
    return fetch(CONFIG.BACKEND_URL, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(cuerpo), signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (t) clearTimeout(t);
      return r.text().then(function (txt) {
        try { return JSON.parse(txt); } catch (e) { throw new ErrorRed('Respuesta no válida del servidor'); }
      });
    }, function (e) {
      if (t) clearTimeout(t);
      throw new ErrorRed('Sin conexión');
    });
  }

  function payloadVisita(f) {
    if (f.tipo === 'CORRECCION') {
      return { id_visita: f.id_visita, tipo: 'CORRECCION', corrige_visita: f.corrige_visita,
               fecha_observacion: f.fecha_observacion, cambios: f.cambios || {}, autor: f.autor,
               version_app: CONFIG.VERSION };
    }
    var v = {};
    Object.keys(f.valores || {}).forEach(function (k) { v[k] = f.valores[k]; });
    v.id_visita = f.id_visita;
    v.id_evento = f.id_evento;
    v.tipo = f.tipo;
    v.fecha_observacion = f.fecha_observacion;
    v['Latitud'] = f.ubicacion ? f.ubicacion.lat : '';
    v['Longitud'] = f.ubicacion ? f.ubicacion.lon : '';
    v['Precisión (m)'] = f.ubicacion && f.ubicacion.precision != null ? Math.round(f.ubicacion.precision) : '';
    v['Método Ubicación'] = f.ubicacion ? f.ubicacion.metodo : '';
    v.evento_vinculado = f.evento_vinculado || '';
    v.fotos_declaradas = f.fotos_declaradas || 0;
    v.autor = f.autor;
    v.codigo_reporte = f.codigo_reporte || '';
    v.version_app = CONFIG.VERSION;
    return v;
  }

  function base64DeBlob(blob) {
    return blob.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf), s = '', paso = 0x8000;
      for (var i = 0; i < bytes.length; i += paso) s += String.fromCharCode.apply(null, bytes.subarray(i, i + paso));
      return btoa(s);
    });
  }

  // Credenciales del técnico: código, o correo y token de sesión de su cuenta
  function cred(sesion, extra) {
    var o = { codigo: sesion.codigo };
    if (sesion.token) { o.correo = sesion.correo; o.token = sesion.token; }
    Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }
  function ErrorAuth(msg) { this.message = msg; this.auth = true; }

  function refrescarEventos(sesion) {
    if (typeof sesion === 'string') sesion = { codigo: sesion };
    return post(cred(sesion, { accion: 'eventos' })).then(function (r) {
      if (!r.ok && r.auth) {
        return DB.kvSet('authError', r.error).then(function () { avisar({ tipo: 'auth', error: r.error }); throw new ErrorAuth(r.error); });
      }
      if (!r.ok) throw new Error(r.error);
      DB.kvSet('authError', '');
      return DB.kvSet('eventos', r.eventos).then(function () {
        return DB.kvSet('eventosHora', Date.now());
      }).then(function () { avisar({ tipo: 'eventos' }); return r.eventos; });
    });
  }

  function sincronizar() {
    if (!CONFIG.BACKEND_URL) return Promise.resolve({ ok: false, motivo: 'Backend no configurado' });
    // Si ya hay una sincronización en curso, se espera y se vuelve a correr para incluir lo nuevo
    if (corriendo) return actual.then(function () { return sincronizar(); });
    corriendo = true;
    avisar({ tipo: 'inicio' });
    var sesion, enviadas = 0, resumen = { ok: true, enviadas: 0, fotos: 0, archivos: 0, errores: 0 };

    actual = DB.kvGet('sesion').then(function (s) {
      sesion = s;
      if (!sesion) throw new Error('Sin sesión');
      // 1. Primero la lista de eventos: pesa poco y evita duplicados
      return refrescarEventos(sesion);
    }).then(function () {
      return DB.todos('fichas');
    }).then(function (fichas) {
      var cola = fichas.filter(function (f) { return f.estado === 'pendiente' || f.estado === 'enviando'; })
        .sort(function (a, b) { return a.encolada < b.encolada ? -1 : 1; });
      // 2. Fichas, en el orden en que se encolaron
      return cola.reduce(function (p, f) {
        return p.then(function (seguir) {
          if (seguir === false) return false;
          f.estado = 'enviando';
          return DB.put('fichas', f).then(function () {
            avisar({ tipo: 'ficha', id: f.id_visita, estado: 'enviando' });
            return post(cred(sesion, { accion: 'enviarVisita', visita: payloadVisita(f), geometrias: f.geometrias_envio || f.geometrias || [] }));
          }).then(function (r) {
            if (!r.ok && r.auth) {
              f.estado = 'pendiente';
              return DB.put('fichas', f).then(function () { return DB.kvSet('authError', r.error); }).then(function () { resumen.ok = false; resumen.motivo = r.error; return false; });
            }
            if (!r.ok && r.ocupado) {
              // Servidor con fila: se detiene la ronda y se reintenta más tarde sin marcar error
              f.estado = 'pendiente'; f.error = '';
              return DB.put('fichas', f).then(function () { resumen.ok = false; resumen.ocupado = true; resumen.motivo = r.error; return false; });
            }
            if (r.ok) {
              f.estado = 'enviada'; f.enviada_en = new Date().toISOString();
              f.id_evento_servidor = r.id_evento; f.avisos = r.avisos || []; f.error = '';
              resumen.enviadas++;
            } else if (r.reintentar) {
              f.estado = 'pendiente'; f.error = r.error;
            } else {
              f.estado = 'error'; f.error = r.error; resumen.errores++;
            }
            return DB.put('fichas', f).then(function () { avisar({ tipo: 'ficha', id: f.id_visita, estado: f.estado }); return true; });
          }, function (e) {
            f.estado = 'pendiente';
            return DB.put('fichas', f).then(function () { if (e.red) { resumen.ok = false; resumen.motivo = e.message; return false; } return true; });
          });
        });
      }, Promise.resolve(true));
    }).then(function () {
      return Promise.all([DB.todos('fotos'), DB.todos('fichas')]);
    }).then(function (res) {
      var enviadas = {};
      res[1].forEach(function (f) { if (f.estado === 'enviada') enviadas[f.id_visita] = true; });
      var fotos = res[0].filter(function (x) { return x.estado !== 'enviada' && enviadas[x.id_visita]; });
      // 3. Fotos, una por una
      return fotos.reduce(function (p, foto) {
        return p.then(function (seguir) {
          if (seguir === false) return false;
          avisar({ tipo: 'foto', id: foto.id_foto, visita: foto.id_visita, estado: 'subiendo' });
          return base64DeBlob(foto.blob).then(function (b64) {
            return post(cred(sesion, { accion: 'subirFoto', foto: {
              id_foto: foto.id_foto, id_visita: foto.id_visita, etiqueta: foto.etiqueta || '',
              fecha: foto.fecha, latitud: foto.lat, longitud: foto.lon, mime: foto.blob.type || 'image/jpeg', base64: b64 } }), 120000);
          }).then(function (r) {
            if (!r.ok && r.auth) { resumen.ok = false; resumen.motivo = r.error; return DB.kvSet('authError', r.error).then(function () { return false; }); }
            if (!r.ok && r.ocupado) { resumen.ok = false; resumen.ocupado = true; resumen.motivo = r.error; return false; }
            if (r.ok) { foto.estado = 'enviada'; foto.enlace = r.enlace; foto.error = ''; resumen.fotos++; }
            else { foto.error = r.error; if (!r.reintentar) foto.estado = 'error'; }
            return DB.put('fotos', foto).then(function () { avisar({ tipo: 'foto', id: foto.id_foto, visita: foto.id_visita, estado: foto.estado }); return true; });
          }, function (e) { if (e.red) { resumen.ok = false; resumen.motivo = e.message; return false; } return true; });
        });
      }, Promise.resolve(true));
    }).then(function (seguir) {
      if (seguir === false) return;
      // 4. Reporte PDF y capas SHP de las fichas ya recibidas por el servidor
      return Promise.all([DB.kvGet('archCola'), DB.todos('fichas')]).then(function (res) {
        var cola = res[0] || [], enviadas = {};
        res[1].forEach(function (f) { if (f.estado === 'enviada') enviadas[f.id_visita] = true; });
        return cola.filter(function (id) { return enviadas[id]; }).reduce(function (p, id) {
          return p.then(function (sigue) {
            if (sigue === false) return false;
            return DB.kvGet('arch:' + id).then(function (lista) {
              lista = lista || [];
              return lista.reduce(function (q, a) {
                return q.then(function (sg) {
                  if (sg === false || a.estado === 'enviada') return sg;
                  return base64DeBlob(a.blob).then(function (b64) {
                    return post(cred(sesion, { accion: 'subirArchivo', archivo: { id_visita: id, tipo: a.tipo, nombre: a.nombre, base64: b64 } }), 180000);
                  }).then(function (r) {
                    if (!r.ok && (r.auth || r.ocupado)) { resumen.ok = false; resumen.motivo = r.error; return false; }
                    if (r.ok) { a.estado = 'enviada'; a.enlace = r.enlace; resumen.archivos++; } else if (!r.reintentar) a.estado = 'error';
                    return true;
                  }, function (e) { if (e.red) { resumen.ok = false; resumen.motivo = e.message; return false; } return true; });
                });
              }, Promise.resolve(true)).then(function (sg) {
                var listos = lista.every(function (a) { return a.estado !== 'pendiente'; });
                if (!listos) return DB.kvSet('arch:' + id, lista).then(function () { return sg; });
                // Todo subido: se libera el espacio del teléfono y se quita de la cola
                return DB.kvSet('arch:' + id, null).then(function () { return DB.kvGet('archCola'); })
                  .then(function (c) { return DB.kvSet('archCola', (c || []).filter(function (x) { return x !== id; })); }).then(function () { return sg; });
              });
            });
          });
        }, Promise.resolve(true));
      });
    }).then(function () {
      if (resumen.enviadas) return refrescarEventos(sesion).catch(function () {});
    }).then(function () {
      return DB.kvSet('ultimaSync', Date.now());
    }).then(function () {
      corriendo = false; avisar({ tipo: 'fin', resumen: resumen }); return resumen;
    }, function (e) {
      corriendo = false;
      var r = { ok: false, motivo: e.message || String(e), offline: !!e.red, auth: !!e.auth };
      avisar({ tipo: 'fin', resumen: r }); return r;
    });
    return actual;
  }

  return { cred: cred, sincronizar: sincronizar, post: post, refrescarEventos: refrescarEventos, payloadVisita: payloadVisita, ErrorRed: ErrorRed };
})();
