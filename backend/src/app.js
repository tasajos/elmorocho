const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const claves = require('./claves');
const C = require('./catalogos');
const { leerEstado, ejecutar, deshacer, nuevoId } = require('./granja');
const { transaccion } = require('./db');
const { escribirRespaldo, nombreArchivo } = require('./respaldo');
const { crearCache, tipoDeImagen, MB } = require('./almacen');
const { HttpError, texto, hoy, ahora } = require('./util');

const COOKIE = 'elmorocho_sesion';
const DIAS_SESION = 30;
const TODOS = Object.keys(C.PERMISOS);
// Lo que puede llevar foto: tabla y cómo se nombra en el registro.
const CON_FOTO = { vacas: ['ganado', (f) => `${f.nombre} (${f.arete})`], parcelas: ['cultivo', (f) => f.nombre], personal: ['personal', (f) => f.nombre] };
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const publico = (u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, rolNombre: u.rolNombre, permisos: u.permisos });

function crearApp({ pool, config, almacen = null, limiteAcceso = 20 }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Con la cookie SameSite, exigir JSON (o la cabecera propia al subir fotos) impide que otro sitio
    // envíe formularios en nombre del usuario.
    const subeFoto = req.is('multipart/form-data') && req.get('X-Requested-With') === 'elmorocho' && /^\/(fotos|examenes)\//.test(req.path);
    if (req.method !== 'GET' && !req.is('application/json') && !subeFoto) return next(new HttpError(415, 'Se espera JSON.'));
    next();
  });
  api.use(express.json({ limit: '50kb' }));
  api.use((req, res, next) => { req.body = req.body && typeof req.body === 'object' ? req.body : {}; next(); });

  const leerCookie = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const opcionesCookie = { httpOnly: true, sameSite: 'lax', secure: config.produccion, path: '/' };

  async function abrirSesion(res, usuario) {
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM sesiones WHERE expira < NOW()');
    await pool.query('INSERT INTO sesiones VALUES (?, ?, NOW() + INTERVAL ? DAY)', [sha(token), usuario.id, DIAS_SESION]);
    res.cookie(COOKIE, token, { ...opcionesCookie, maxAge: DIAS_SESION * 86400000 });
  }

  // El rol y sus permisos se leen en cada pedido: un cambio en la matriz vale al instante.
  async function conPermisos(u) {
    const [[rol]] = await pool.query('SELECT nombre FROM roles WHERE id = ?', [u.rol]);
    const [filas] = u.rol === 'admin' ? [[]] : await pool.query('SELECT permiso FROM rol_permisos WHERE rol_id = ?', [u.rol]);
    return { ...u, rolNombre: rol.nombre, permisos: u.rol === 'admin' ? TODOS : TODOS.filter((p) => filas.some((f) => f.permiso === p)) };
  }

  const conSesion = h(async (req, res, next) => {
    const token = leerCookie(req);
    const [[u]] = token ? await pool.query(
      'SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira > NOW() AND u.activo = 1', [sha(token)],
    ) : [[]];
    if (!u) throw new HttpError(401, 'Inicia sesión para continuar.');
    req.usuario = await conPermisos(u);
    next();
  });
  const con = (permiso) => (req, res, next) => next(req.usuario.permisos.includes(permiso) ? undefined : new HttpError(403, 'Tu rol no tiene permiso para hacer esto. Pídeselo al administrador.'));
  const soloAdmin = (req, res, next) => next(req.usuario.rol === 'admin' ? undefined : new HttpError(403, 'Solo un administrador puede hacer esto.'));

  api.get('/salud', h(async (req, res) => {
    try {
      await pool.query('SELECT 1 FROM roles LIMIT 1');
      res.json({ ok: true, db: 'ok' });
    } catch {
      res.status(503).json({ ok: false, db: 'sin conexión' });
    }
  }));

  const limiteEntrar = rateLimit({
    windowMs: 15 * 60 * 1000, limit: limiteAcceso, standardHeaders: 'draft-7', legacyHeaders: false, skipSuccessfulRequests: true,
    message: { error: 'Demasiados intentos. Espera unos minutos.' },
  });
  let claveFalsa;
  api.post('/entrar', limiteEntrar, h(async (req, res) => {
    const usuario = typeof req.body.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
    const clave = typeof req.body.clave === 'string' ? req.body.clave.slice(0, 200) : '';
    const [[u]] = await pool.query('SELECT * FROM usuarios WHERE usuario = ? AND activo = 1', [usuario]);
    // También se calcula cuando el usuario no existe, para no revelarlo por el tiempo de respuesta.
    claveFalsa ||= await claves.cifrar(crypto.randomBytes(16).toString('hex'));
    const ok = await claves.comprobar(clave, u ? u.clave : claveFalsa);
    if (!u || !ok) throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    await abrirSesion(res, u);
    res.json({ usuario: publico(await conPermisos(u)) });
  }));
  api.post('/salir', h(async (req, res) => {
    const token = leerCookie(req);
    if (token) await pool.query('DELETE FROM sesiones WHERE token_hash = ?', [sha(token)]);
    res.clearCookie(COOKIE, opcionesCookie);
    res.json({ ok: true });
  }));

  api.use(conSesion);
  const estado = async (req) => ({ usuario: publico(req.usuario), fotosActivas: Boolean(almacen), granja: await leerEstado(pool, req.usuario) });
  api.get('/granja', h(async (req, res) => res.json(await estado(req))));
  api.post('/acciones/:nombre', h(async (req, res) => res.json(await ejecutar(pool, req.usuario, req.params.nombre, req.body))));
  api.post('/deshacer/:id', h(async (req, res) => res.json(await deshacer(pool, req.usuario, req.params.id))));

  // ------------------------------------------------------------ mi cuenta
  api.post('/mi-clave', limiteEntrar, h(async (req, res) => {
    const nueva = claves.validar(req.body.nueva);
    if (typeof req.body.actual !== 'string' || !(await claves.comprobar(req.body.actual.slice(0, 200), req.usuario.clave))) {
      throw new HttpError(400, 'La contraseña actual no es correcta.');
    }
    await pool.query('UPDATE usuarios SET clave = ? WHERE id = ?', [await claves.cifrar(nueva), req.usuario.id]);
    await pool.query('DELETE FROM sesiones WHERE usuario_id = ?', [req.usuario.id]);
    await abrirSesion(res, req.usuario);
    res.json({ ok: true });
  }));
  api.post('/mi-perfil', h(async (req, res) => {
    const nombre = texto(req.body.nombre, 'el nombre', 80);
    await pool.query('UPDATE usuarios SET nombre = ? WHERE id = ?', [nombre, req.usuario.id]);
    res.json({ usuario: publico({ ...req.usuario, nombre }) });
  }));

  // ------------------------------------------------------------ respaldo
  api.get('/respaldo', con('respaldo'), h(async (req, res) => {
    res.set({ 'Content-Type': 'application/sql; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombreArchivo()}"` });
    try {
      await escribirRespaldo(pool, res, req.usuario.nombre);
      res.end();
    } catch (err) {
      // La descarga ya empezó: se corta para que no parezca un respaldo completo.
      console.error(err);
      res.destroy(err);
    }
  }));

  // ------------------------------------------------------------ usuarios
  // Con el permiso "usuarios" se gestionan las cuentas que no son de administrador. Dar o quitar el rol de
  // administrador, y tocar a un administrador, queda para los administradores. Nadie se cambia a sí mismo
  // aquí, así que siempre queda al menos un administrador.
  const listar = async () => (await pool.query('SELECT id, usuario, nombre, rol, activo FROM usuarios ORDER BY nombre'))[0]
    .map((u) => ({ ...u, activo: Boolean(u.activo) }));
  const rolValido = async (req, id) => {
    const [[rol]] = typeof id === 'string' ? await pool.query('SELECT id FROM roles WHERE id = ?', [id]) : [[]];
    if (!rol) throw new HttpError(400, 'El rol no es válido.');
    if (rol.id === 'admin' && req.usuario.rol !== 'admin') throw new HttpError(403, 'Solo un administrador puede dar el rol de administrador.');
    return rol.id;
  };
  api.get('/usuarios', con('usuarios'), h(async (req, res) => res.json(await listar())));
  api.post('/usuarios', con('usuarios'), h(async (req, res) => {
    const datos = {
      usuario: claves.validarUsuario(req.body.usuario), nombre: texto(req.body.nombre, 'el nombre', 80),
      rol: await rolValido(req, req.body.rol), clave: await claves.cifrar(claves.validar(req.body.clave)),
    };
    await pool.query('INSERT INTO usuarios SET ?', [datos]);
    res.status(201).json(await listar());
  }));
  api.post('/usuarios/:id', con('usuarios'), h(async (req, res) => {
    const id = Number(req.params.id);
    const campos = {};
    if (req.body.nombre !== undefined) campos.nombre = texto(req.body.nombre, 'el nombre', 80);
    if (req.body.rol !== undefined) campos.rol = await rolValido(req, req.body.rol);
    if (req.body.activo !== undefined) campos.activo = req.body.activo === true ? 1 : 0;
    if (req.body.clave !== undefined) campos.clave = await claves.cifrar(claves.validar(req.body.clave));
    if (!Object.keys(campos).length) throw new HttpError(400, 'No hay nada que cambiar.');
    if (id === req.usuario.id) throw new HttpError(400, 'Tu propio usuario se cambia desde Mi cuenta. Así siempre queda un administrador.');
    await transaccion(pool, async (cx) => {
      const [[u]] = await cx.query('SELECT rol FROM usuarios WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new HttpError(404, 'Ese usuario no existe.');
      if (u.rol === 'admin' && req.usuario.rol !== 'admin') throw new HttpError(403, 'Solo un administrador puede cambiar a otro administrador.');
      await cx.query('UPDATE usuarios SET ? WHERE id = ?', [campos, id]);
      if (campos.activo === 0 || campos.clave) await cx.query('DELETE FROM sesiones WHERE usuario_id = ?', [id]);
    });
    res.json(await listar());
  }));

  // ------------------------------------------------------------ roles y permisos
  const matriz = async () => {
    const [roles] = await pool.query(`SELECT r.id, r.nombre, r.fijo, (SELECT COUNT(*) FROM usuarios u WHERE u.rol = r.id) AS usuarios
      FROM roles r ORDER BY r.id <> 'admin', r.fijo DESC, r.creado, r.id`);
    const [filas] = await pool.query('SELECT rol_id, permiso FROM rol_permisos');
    return {
      permisos: Object.entries(C.PERMISOS).map(([id, nombre]) => ({ id, nombre })),
      roles: roles.map((r) => ({
        id: r.id, nombre: r.nombre, fijo: Boolean(r.fijo), usuarios: r.usuarios,
        permisos: r.id === 'admin' ? TODOS : TODOS.filter((p) => filas.some((f) => f.rol_id === r.id && f.permiso === p)),
      })),
    };
  };
  const listaPermisos = (v) => {
    if (!Array.isArray(v) || v.some((p) => typeof p !== 'string' || !Object.hasOwn(C.PERMISOS, p))) throw new HttpError(400, 'Los permisos no son válidos.');
    return [...new Set(v)];
  };
  // Los roles se pueden ver con el permiso "usuarios" (para asignarlos); cambiarlos es solo del administrador.
  api.get('/roles', con('usuarios'), h(async (req, res) => res.json(await matriz())));
  api.post('/roles', soloAdmin, h(async (req, res) => {
    const nombre = texto(req.body.nombre, 'el nombre', 40);
    const permisos = listaPermisos(req.body.permisos ?? []);
    await transaccion(pool, async (cx) => {
      const id = `rol-${nuevoId().slice(0, 12)}`;
      await cx.query('INSERT INTO roles SET ?', [{ id, nombre }]);
      if (permisos.length) await cx.query('INSERT INTO rol_permisos (rol_id, permiso) VALUES ?', [permisos.map((p) => [id, p])]);
    });
    res.status(201).json(await matriz());
  }));
  api.post('/roles/:id', soloAdmin, h(async (req, res) => {
    const { id } = req.params;
    await transaccion(pool, async (cx) => {
      const [[rol]] = await cx.query('SELECT * FROM roles WHERE id = ? FOR UPDATE', [id]);
      if (!rol) throw new HttpError(404, 'Ese rol ya no existe.');
      if (rol.id === 'admin') throw new HttpError(400, 'El administrador siempre puede todo: su fila no se cambia.');
      if (req.body.nombre !== undefined) {
        if (rol.fijo) throw new HttpError(400, 'El nombre de este rol no se cambia.');
        await cx.query('UPDATE roles SET nombre = ? WHERE id = ?', [texto(req.body.nombre, 'el nombre', 40), id]);
      }
      if (req.body.permisos !== undefined) {
        const permisos = listaPermisos(req.body.permisos);
        await cx.query('DELETE FROM rol_permisos WHERE rol_id = ?', [id]);
        if (permisos.length) await cx.query('INSERT INTO rol_permisos (rol_id, permiso) VALUES ?', [permisos.map((p) => [id, p])]);
      }
    });
    res.json(await matriz());
  }));
  api.post('/roles/:id/eliminar', soloAdmin, h(async (req, res) => {
    await transaccion(pool, async (cx) => {
      const [[rol]] = await cx.query('SELECT * FROM roles WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!rol) throw new HttpError(404, 'Ese rol ya no existe.');
      if (rol.fijo) throw new HttpError(400, `${rol.nombre} es un rol del sistema y no se puede eliminar.`);
      const [[{ n }]] = await cx.query('SELECT COUNT(*) AS n FROM usuarios WHERE rol = ?', [rol.id]);
      if (n) throw new HttpError(409, `${rol.nombre} tiene ${n} ${n === 1 ? 'usuario' : 'usuarios'}. Cámbiales el rol antes de eliminarlo.`);
      await cx.query('DELETE FROM roles WHERE id = ?', [rol.id]);
    });
    res.json(await matriz());
  }));

  // ------------------------------------------------------------ fotografías
  const cache = crearCache();
  const recibir = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * MB, files: 1, fields: 0 } }).single('foto');
  const conAlmacen = (req, res, next) => next(almacen ? undefined : new HttpError(503, 'La subida de fotos todavía no está configurada en este servidor.'));
  const destino = (req) => {
    if (!Object.hasOwn(CON_FOTO, req.params.tabla)) throw new HttpError(404, 'No encontrado.');
    return [req.params.tabla, ...CON_FOTO[req.params.tabla]];
  };
  // Cambia la foto de una fila (nueva = null la quita) y devuelve la referencia de Drive que quedó sin uso.
  const cambiarFoto = (req, nueva) => transaccion(pool, async (cx) => {
    const [tabla, area, nombrar] = destino(req);
    const [[fila]] = await cx.query('SELECT * FROM ?? WHERE id = ? FOR UPDATE', [tabla, req.params.id]);
    if (!fila) throw new HttpError(404, 'Eso ya no existe.');
    if (!nueva && !fila.foto_id) throw new HttpError(409, 'No tiene una foto propia.');
    if (nueva) await cx.query('INSERT INTO fotos SET ?', [{ ...nueva, usuario_id: req.usuario.id }]);
    await cx.query('UPDATE ?? SET foto_id = ? WHERE id = ?', [tabla, nueva ? nueva.id : null, fila.id]);
    const [[vieja]] = fila.foto_id ? await cx.query('SELECT drive_id FROM fotos WHERE id = ?', [fila.foto_id]) : [[]];
    if (vieja) await cx.query('DELETE FROM fotos WHERE id = ?', [fila.foto_id]);
    await cx.query('INSERT INTO registro SET ?', [{ id: nuevoId(), fecha: hoy(), hora: ahora(), tipo: area, usuario_id: req.usuario.id, texto: `${nueva ? 'Nueva foto de' : 'Se quitó la foto de'} ${nombrar(fila)}.` }]);
    return vieja?.drive_id;
  });
  const aLaPapelera = (driveId) => driveId && almacen.quitar(driveId).catch((e) => console.error(`No se pudo enviar ${driveId} a la papelera de Drive:`, e.message));

  api.post('/fotos/:tabla/:id', con('fotos'), conAlmacen, (req, res, next) => recibir(req, res, (err) => {
    if (err) return next(new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa demasiado (máximo 8 MB).' : 'No se pudo leer la foto.'));
    next();
  }), h(async (req, res) => {
    const [tabla] = destino(req);
    const tipo = req.file && tipoDeImagen(req.file.buffer);
    if (!tipo) throw new HttpError(400, 'El archivo no es una foto JPG, PNG o WebP.');
    if (!(await pool.query('SELECT 1 FROM ?? WHERE id = ?', [tabla, req.params.id]))[0].length) throw new HttpError(404, 'Eso ya no existe.');
    const id = nuevoId();
    const driveId = await almacen.subir({ buffer: req.file.buffer, nombre: `${tabla}-${id}.${tipo.ext}`, mime: tipo.mime });
    let vieja;
    try {
      vieja = await cambiarFoto(req, { id, drive_id: driveId, mime: tipo.mime, tamano: req.file.size });
    } catch (err) {
      await aLaPapelera(driveId);
      throw err;
    }
    cache.set(id, req.file.buffer);
    await aLaPapelera(vieja);
    res.json({ mensaje: 'Foto guardada', cambio: null, granja: await leerEstado(pool, req.usuario) });
  }));
  // Foto o resultado de laboratorio adjunto a un examen del kardex. La sube quien anota la salud del animal.
  const conSalud = (req, res, next) => next(['ganado', 'salud'].some((p) => req.usuario.permisos.includes(p)) ? undefined : new HttpError(403, 'Tu rol no tiene permiso para hacer esto. Pídeselo al administrador.'));
  api.post('/examenes/:id/foto', conSalud, conAlmacen, (req, res, next) => recibir(req, res, (err) => {
    if (err) return next(new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa demasiado (máximo 8 MB).' : 'No se pudo leer la foto.'));
    next();
  }), h(async (req, res) => {
    const tipo = req.file && tipoDeImagen(req.file.buffer);
    if (!tipo) throw new HttpError(400, 'El archivo no es una foto JPG, PNG o WebP.');
    const [[nota]] = await pool.query("SELECT id, foto_id FROM anotaciones_vaca WHERE id = ? AND tipo = 'examen'", [req.params.id]);
    if (!nota) throw new HttpError(404, 'Ese examen ya no existe.');
    if (nota.foto_id) throw new HttpError(409, 'Ese examen ya tiene un adjunto.');
    const id = nuevoId();
    const driveId = await almacen.subir({ buffer: req.file.buffer, nombre: `examen-${id}.${tipo.ext}`, mime: tipo.mime });
    try {
      await transaccion(pool, async (cx) => {
        await cx.query('INSERT INTO fotos SET ?', [{ id, drive_id: driveId, mime: tipo.mime, tamano: req.file.size, usuario_id: req.usuario.id }]);
        await cx.query('UPDATE anotaciones_vaca SET foto_id = ? WHERE id = ?', [id, nota.id]);
      });
    } catch (err) {
      await aLaPapelera(driveId);
      throw err;
    }
    cache.set(id, req.file.buffer);
    res.json({ mensaje: 'Examen guardado con su adjunto', cambio: null, granja: await leerEstado(pool, req.usuario) });
  }));
  api.post('/fotos/:tabla/:id/quitar', con('fotos'), conAlmacen, h(async (req, res) => {
    await aLaPapelera(await cambiarFoto(req, null));
    res.json({ mensaje: 'Foto quitada', cambio: null, granja: await leerEstado(pool, req.usuario) });
  }));
  api.get('/fotos/:id', conAlmacen, h(async (req, res) => {
    const [[foto]] = await pool.query('SELECT id, drive_id, mime FROM fotos WHERE id = ?', [req.params.id]);
    if (!foto) throw new HttpError(404, 'Esa foto ya no existe.');
    let datos = cache.get(foto.id);
    if (!datos) {
      datos = await almacen.bajar(foto.drive_id);
      cache.set(foto.id, datos);
    }
    // Cada foto nueva tiene otro id, así que el navegador puede guardarla sin volver a pedirla.
    res.set({ 'Content-Type': foto.mime, 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Disposition': 'inline' }).send(datos);
  }));

  api.use((req, res, next) => next(new HttpError(404, 'No encontrado.')));

  api.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.code === 'ER_DUP_ENTRY') err = new HttpError(409, 'Ya existe un dato con ese nombre o número.');
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? 'Algo falló en el servidor. Intenta de nuevo.' : err.type ? 'Los datos enviados no son válidos.' : err.message });
  });
  app.use('/api', api);

  if (fs.existsSync(path.join(config.webDir, 'index.html'))) {
    app.use('/assets', express.static(path.join(config.webDir, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
    app.use(express.static(config.webDir));
  }
  return app;
}

module.exports = { crearApp };
