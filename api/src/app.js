const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const claves = require('./claves');
const C = require('./catalogos');
const { leerEstado, ejecutar, deshacer } = require('./granja');
const { transaccion } = require('./db');
const { escribirRespaldo, nombreArchivo } = require('./respaldo');
const { HttpError, texto, opcion } = require('./util');

const COOKIE = 'elmorocho_sesion';
const DIAS_SESION = 30;
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const publico = (u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol });

function crearApp({ pool, config, limiteAcceso = 20 }) {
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
    // Con la cookie SameSite, exigir JSON impide que otro sitio envíe formularios en nombre del usuario.
    if (req.method !== 'GET' && !req.is('application/json')) return next(new HttpError(415, 'Se espera JSON.'));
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

  const conSesion = h(async (req, res, next) => {
    const token = leerCookie(req);
    const [[u]] = token ? await pool.query(
      'SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira > NOW() AND u.activo = 1', [sha(token)],
    ) : [[]];
    if (!u) throw new HttpError(401, 'Inicia sesión para continuar.');
    req.usuario = u;
    next();
  });
  const soloAdmin = (req, res, next) => next(req.usuario.rol === 'admin' ? undefined : new HttpError(403, 'Solo un administrador puede hacer esto.'));

  api.get('/salud', h(async (req, res) => {
    try {
      await pool.query('SELECT 1 FROM usuarios LIMIT 1');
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
    res.json({ usuario: publico(u) });
  }));
  api.post('/salir', h(async (req, res) => {
    const token = leerCookie(req);
    if (token) await pool.query('DELETE FROM sesiones WHERE token_hash = ?', [sha(token)]);
    res.clearCookie(COOKIE, opcionesCookie);
    res.json({ ok: true });
  }));

  api.use(conSesion);
  api.get('/granja', h(async (req, res) => res.json({ usuario: publico(req.usuario), granja: await leerEstado(pool) })));
  api.post('/acciones/:nombre', h(async (req, res) => res.json(await ejecutar(pool, req.usuario, req.params.nombre, req.body))));
  api.post('/deshacer/:id', h(async (req, res) => res.json(await deshacer(pool, req.usuario, req.params.id))));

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

  api.get('/respaldo', soloAdmin, h(async (req, res) => {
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

  const listar = async () => (await pool.query('SELECT id, usuario, nombre, rol, activo FROM usuarios ORDER BY nombre'))[0]
    .map((u) => ({ ...u, activo: Boolean(u.activo) }));
  api.get('/usuarios', soloAdmin, h(async (req, res) => res.json(await listar())));
  api.post('/usuarios', soloAdmin, h(async (req, res) => {
    const datos = {
      usuario: claves.validarUsuario(req.body.usuario), nombre: texto(req.body.nombre, 'el nombre', 80),
      rol: opcion(req.body.rol, C.ROLES_USUARIO, 'El rol'), clave: await claves.cifrar(claves.validar(req.body.clave)),
    };
    await pool.query('INSERT INTO usuarios SET ?', [datos]);
    res.status(201).json(await listar());
  }));
  api.post('/usuarios/:id', soloAdmin, h(async (req, res) => {
    const id = Number(req.params.id);
    const campos = {};
    if (req.body.nombre !== undefined) campos.nombre = texto(req.body.nombre, 'el nombre', 80);
    if (req.body.rol !== undefined) campos.rol = opcion(req.body.rol, C.ROLES_USUARIO, 'El rol');
    if (req.body.activo !== undefined) campos.activo = req.body.activo === true ? 1 : 0;
    if (req.body.clave !== undefined) campos.clave = await claves.cifrar(claves.validar(req.body.clave));
    if (!Object.keys(campos).length) throw new HttpError(400, 'No hay nada que cambiar.');
    if (id === req.usuario.id) throw new HttpError(400, 'Tu propio usuario se cambia desde Mi cuenta. Así siempre queda un administrador.');
    await transaccion(pool, async (con) => {
      const [r] = await con.query('UPDATE usuarios SET ? WHERE id = ?', [campos, id]);
      if (!r.affectedRows) throw new HttpError(404, 'Ese usuario no existe.');
      if (campos.activo === 0 || campos.clave) await con.query('DELETE FROM sesiones WHERE usuario_id = ?', [id]);
    });
    res.json(await listar());
  }));
  api.use((req, res, next) => next(new HttpError(404, 'No encontrado.')));

  api.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.code === 'ER_DUP_ENTRY') err = new HttpError(409, 'Ya existe un dato con ese nombre o número.');
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Algo falló en el servidor. Intenta de nuevo.' : err.type ? 'Los datos enviados no son válidos.' : err.message });
  });
  app.use('/api', api);

  if (fs.existsSync(path.join(config.webDir, 'index.html'))) {
    app.use('/assets', express.static(path.join(config.webDir, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
    app.use(express.static(config.webDir));
  }
  return app;
}

module.exports = { crearApp };
