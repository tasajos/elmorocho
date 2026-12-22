// Pruebas de la API contra una base aparte (<DB_NAME>_test), que se crea de cero en cada corrida.
const test = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const { crearPool } = require('../src/db');
const { crearApp } = require('../src/app');
const { iniciar } = require('../scripts/init-db');
const claves = require('../src/claves');
const { hoy, sumarDias } = require('../src/util');

const db = { ...config.db, database: `${config.db.database}_test` };
let pool;
let servidor;
let base;

function cliente() {
  let cookie = '';
  const pedir = async (metodo, ruta, cuerpo, tipo = 'application/json') => {
    const res = await fetch(base + ruta, {
      method: metodo, headers: { cookie, ...(cuerpo !== undefined && { 'content-type': tipo }) },
      body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
    });
    const puesta = res.headers.getSetCookie()[0];
    if (puesta) cookie = puesta.split(';')[0];
    return { status: res.status, cuerpo: await res.json().catch(() => null), cookie: puesta };
  };
  return { get: (r) => pedir('GET', r), post: (r, c = {}, t) => pedir('POST', r, c, t), entrar: (usuario, clave) => pedir('POST', '/api/entrar', { usuario, clave }) };
}
const accion = async (c, nombre, datos) => {
  const r = await c.post(`/api/acciones/${nombre}`, datos);
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  return r.cuerpo;
};

test.before(async () => {
  assert.match(db.database, /_test$/);
  const { database, ...conexion } = db;
  const raiz = await mysql.createConnection(conexion);
  await raiz.query('DROP DATABASE IF EXISTS ??', [database]);
  await raiz.end();
  await iniciar(db, { ejemplo: true });
  pool = crearPool(db);
  for (const [usuario, rol] of [['jefa', 'admin'], ['peon1', 'operador']]) {
    await pool.query('INSERT INTO usuarios SET ?', [{ usuario, nombre: usuario, rol, clave: await claves.cifrar(`clave-de-${usuario}`) }]);
  }
  servidor = crearApp({ pool, config: { ...config, produccion: false, webDir: __dirname }, limiteAcceso: 1000 }).listen(0);
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.after(async () => {
  servidor.close();
  await pool.end();
});

test('sin sesión no se ve ni se cambia nada', async () => {
  const c = cliente();
  for (const r of [await c.get('/api/granja'), await c.get('/api/usuarios'), await c.post('/api/acciones/regar', { id: 'a1' }), await c.post('/api/deshacer/1')]) {
    assert.equal(r.status, 401);
  }
  assert.deepEqual((await c.get('/api/salud')).cuerpo, { ok: true, db: 'ok' });
});

test('entrar: rechaza claves malas y no guarda la contraseña en claro', async () => {
  const c = cliente();
  assert.equal((await c.entrar('jefa', 'otra-cosa')).status, 401);
  assert.equal((await c.entrar('nadie', 'clave-de-jefa')).status, 401);
  assert.equal((await c.entrar({ a: 1 }, ['x'])).status, 401);
  const r = await c.entrar(' JEFA ', 'clave-de-jefa');
  assert.equal(r.status, 200);
  assert.match(r.cookie, /HttpOnly/i);
  assert.match(r.cookie, /SameSite=Lax/i);
  assert.equal(r.cuerpo.usuario.clave, undefined);
  const [[u]] = await pool.query("SELECT clave FROM usuarios WHERE usuario = 'jefa'");
  assert.ok(u.clave.startsWith('scrypt$') && !u.clave.includes('clave-de-jefa'));
  const g = await c.get('/api/granja');
  assert.equal(g.status, 200);
  assert.equal(g.cuerpo.granja.vacas.length, 12);
  assert.equal(g.cuerpo.granja.produccion.length, 13);
  assert.equal(g.cuerpo.granja.vacas.reduce((s, v) => s + (v.litrosHoy || 0), 0), 104);
  await c.post('/api/salir');
  assert.equal((await c.get('/api/granja')).status, 401);
});

test('solo se aceptan cuerpos JSON', async () => {
  const c = cliente();
  await c.entrar('jefa', 'clave-de-jefa');
  assert.equal((await c.post('/api/acciones/regar', 'id=a1', 'application/x-www-form-urlencoded')).status, 415);
  assert.equal((await c.post('/api/acciones/regar', '{"id":"a1"}', 'text/plain')).status, 415);
  assert.equal((await c.post('/api/acciones/regar', '{mal', 'application/json')).status, 400);
  assert.equal((await c.post('/api/acciones/no-existe', {})).status, 404);
  assert.equal((await c.post('/api/acciones/constructor', {})).status, 404);
});

test('cultivos: sembrar, regar, cosechar y deshacer', async () => {
  const c = cliente();
  await c.entrar('peon1', 'clave-de-peon1');
  const parcela = (g, id) => g.parcelas.find((p) => p.id === id);
  const siembra = { id: 'a6', cultivo: 'maiz', siembra: hoy(), cosecha: sumarDias(hoy(), 120), responsable: 'p7' };

  for (const mal of [{ cultivo: 'coca' }, { cosecha: hoy() }, { siembra: sumarDias(hoy(), 5), cosecha: sumarDias(hoy(), 50) }, { siembra: '2026-02-31' }, { responsable: 'p999' }, { id: 'zz' }, { id: { x: 1 } }]) {
    const r = await c.post('/api/acciones/sembrar', { ...siembra, ...mal });
    assert.ok([400, 404].includes(r.status), `${JSON.stringify(mal)} -> ${r.status}`);
  }
  assert.equal((await c.post('/api/acciones/sembrar', { ...siembra, id: 'a1' })).status, 409);
  assert.equal((await c.post('/api/acciones/cosechar', { id: 'a6', kilos: 10 })).status, 409);

  const s = await accion(c, 'sembrar', siembra);
  assert.equal(parcela(s.granja, 'a6').cultivo, 'maiz');
  const tarea = s.granja.eventos.find((e) => e.titulo === 'Cosecha de maíz en El Bajío');
  assert.equal(tarea.fecha, siembra.cosecha);
  assert.match(s.granja.registro[0].texto, /Siembra de maíz en El Bajío/);
  assert.equal(s.granja.registro[0].autor, 'peon1');

  for (const kilos of [0, -5, 'abc', null, 1e12]) assert.equal((await c.post('/api/acciones/cosechar', { id: 'a6', kilos })).status, 400);
  const k = await accion(c, 'cosechar', { id: 'a6', kilos: '1500.5' });
  assert.equal(parcela(k.granja, 'a6').cultivo, null);
  assert.equal(k.granja.eventos.find((e) => e.id === tarea.id).hecho, true);
  const [[cosecha]] = await pool.query("SELECT * FROM cosechas WHERE parcela_id = 'a6'");
  assert.equal(Number(cosecha.kilos), 1500.5);

  // Deshacer la cosecha devuelve la parcela, la tarea y borra la anotación.
  const d = await c.post(`/api/deshacer/${k.cambio}`);
  assert.equal(d.status, 200);
  assert.equal(parcela(d.cuerpo.granja, 'a6').cultivo, 'maiz');
  assert.equal(d.cuerpo.granja.eventos.find((e) => e.id === tarea.id).hecho, false);
  assert.equal((await pool.query("SELECT COUNT(*) n FROM cosechas WHERE parcela_id = 'a6'"))[0][0].n, 0);
  assert.equal((await c.post(`/api/deshacer/${k.cambio}`)).status, 409);

  // No se deshace una siembra si después alguien regó esa parcela, ni la acción de otro usuario.
  await pool.query("UPDATE parcelas SET riego = ? WHERE id = 'a6'", [sumarDias(hoy(), -1)]);
  assert.equal((await c.post(`/api/deshacer/${s.cambio}`)).status, 409);
  assert.equal(parcela((await c.get('/api/granja')).cuerpo.granja, 'a6').cultivo, 'maiz');
  const otro = cliente();
  await otro.entrar('jefa', 'clave-de-jefa');
  const riego = await accion(c, 'regar', { id: 'a6' });
  assert.equal(parcela(riego.granja, 'a6').riego, hoy());
  assert.equal((await otro.post(`/api/deshacer/${riego.cambio}`)).status, 409);

  const nueva = await accion(c, 'parcela-agregar', { nombre: 'El Naranjal', ha: '2.5' });
  assert.equal(nueva.granja.parcelas.at(-1).ha, 2.5);
  assert.equal((await c.post('/api/acciones/parcela-agregar', { nombre: 'El Naranjal', ha: 1 })).status, 409);
});

test('ganado: ordeño, peso, estado y arete repetido', async () => {
  const c = cliente();
  await c.entrar('peon1', 'clave-de-peon1');
  const vaca = (g, id) => g.vacas.find((v) => v.id === id);
  const o = await accion(c, 'vaca-anotar', { id: 'v7', tipo: 'ordeno', valor: '12.5' });
  assert.equal(vaca(o.granja, 'v7').litrosHoy, 12.5);
  assert.equal(vaca((await accion(c, 'vaca-anotar', { id: 'v7', tipo: 'ordeno', valor: 3 })).granja, 'v7').litrosHoy, 15.5);
  assert.equal((await c.post('/api/acciones/vaca-anotar', { id: 'v8', tipo: 'ordeno', valor: 5 })).status, 409);
  assert.equal((await c.post('/api/acciones/vaca-anotar', { id: 'v7', tipo: 'ordeno', valor: 5000 })).status, 400);
  const p = await accion(c, 'vaca-anotar', { id: 'v1', tipo: 'peso', valor: 570 });
  assert.equal(vaca(p.granja, 'v1').peso, 570);
  assert.deepEqual(vaca(p.granja, 'v1').historial[0], { fecha: hoy(), tipo: 'peso', detalle: '570 kg' });
  assert.equal(vaca((await c.post(`/api/deshacer/${p.cambio}`)).cuerpo.granja, 'v1').peso, 562);
  const e = await accion(c, 'vaca-estado', { id: 'v8', estado: 'ordeno' });
  assert.equal(vaca(e.granja, 'v8').litrosHoy, null);
  const alta = { nombre: 'Luna', arete: '060', raza: 'jersey', estado: 'ternera', nacimiento: sumarDias(hoy(), -30), peso: 45 };
  assert.equal((await accion(c, 'vaca-agregar', alta)).granja.vacas[0].nombre, 'Luna');
  assert.equal((await c.post('/api/acciones/vaca-agregar', alta)).status, 409);
  assert.equal((await c.post('/api/acciones/vaca-agregar', { ...alta, arete: '061', raza: '__proto__' })).status, 400);
});

test('personal, tareas y registro', async () => {
  const c = cliente();
  await c.entrar('peon1', 'clave-de-peon1');
  const a = await accion(c, 'asistencia', { id: 'p10', asistencia: 'presente' });
  assert.equal(a.granja.personal.find((p) => p.id === 'p10').asistencia, 'presente');
  assert.equal((await c.post(`/api/deshacer/${a.cambio}`)).cuerpo.granja.personal.find((p) => p.id === 'p10').asistencia, 'falta');
  const n = await accion(c, 'persona-agregar', { nombre: 'Ana Rocha', rol: 'peon', telefono: '555-0199' });
  const ana = n.granja.personal.at(-1);
  assert.deepEqual([ana.nombre, ana.asistencia, ana.ingreso], ['Ana Rocha', null, hoy()]);

  const t = await accion(c, 'tarea-agregar', { titulo: 'Limpiar bebederos', fecha: hoy(), hora: '08:00', tipo: 'general', responsable: '' });
  const tarea = t.granja.eventos.find((e) => e.titulo === 'Limpiar bebederos');
  assert.equal(tarea.responsable, null);
  assert.equal((await c.post('/api/acciones/tarea-agregar', { titulo: ' ', fecha: hoy(), hora: '08:00', tipo: 'general' })).status, 400);
  assert.equal((await c.post('/api/acciones/tarea-agregar', { titulo: 'x', fecha: hoy(), hora: '25:00', tipo: 'general' })).status, 400);
  const m = await accion(c, 'tarea-marcar', { id: tarea.id, hecho: true });
  assert.equal(m.granja.registro[0].texto, 'Tarea terminada: Limpiar bebederos.');
  // Marcar dos veces lo mismo (dos personas a la vez) no duplica el registro.
  const m2 = await accion(c, 'tarea-marcar', { id: tarea.id, hecho: true });
  assert.equal(m2.cambio, null);
  assert.equal(m2.granja.registro.filter((r) => r.texto === 'Tarea terminada: Limpiar bebederos.').length, 1);
  await accion(c, 'tarea-eliminar', { id: tarea.id });
  assert.equal((await c.post('/api/acciones/tarea-eliminar', { id: tarea.id })).status, 404);

  const r = await accion(c, 'anotar', { tipo: 'general', texto: '<b>Se rompió</b> la bomba' });
  assert.equal(r.granja.registro[0].texto, '<b>Se rompió</b> la bomba');
  assert.equal((await c.post('/api/acciones/anotar', { tipo: 'general', texto: 'x'.repeat(1001) })).status, 400);
});

test('usuarios: solo el administrador los gestiona', async () => {
  const admin = cliente();
  const op = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  await op.entrar('peon1', 'clave-de-peon1');
  assert.equal((await op.get('/api/usuarios')).status, 403);
  assert.equal((await op.post('/api/usuarios', { usuario: 'x99', nombre: 'x', rol: 'admin', clave: 'larga-larga' })).status, 403);
  const [{ id: idJefa }] = (await admin.get('/api/usuarios')).cuerpo.filter((u) => u.usuario === 'jefa');
  assert.equal((await op.post(`/api/usuarios/${idJefa}`, { clave: 'robada-robada' })).status, 403);

  assert.equal((await admin.post('/api/usuarios', { usuario: 'vaq', nombre: 'Vaquero', rol: 'operador', clave: 'corta' })).status, 400);
  assert.equal((await admin.post('/api/usuarios', { usuario: 'con espacio', nombre: 'V', rol: 'operador', clave: 'larga-larga' })).status, 400);
  assert.equal((await admin.post('/api/usuarios', { usuario: 'vaq', nombre: 'Vaquero', rol: 'jefe', clave: 'larga-larga' })).status, 400);
  const alta = await admin.post('/api/usuarios', { usuario: 'Vaq', nombre: 'Vaquero', rol: 'operador', clave: 'larga-larga' });
  assert.equal(alta.status, 201);
  assert.ok(alta.cuerpo.every((u) => u.clave === undefined));
  assert.equal((await admin.post('/api/usuarios', { usuario: 'vaq', nombre: 'Otro', rol: 'operador', clave: 'larga-larga' })).status, 409);
  const vaq = alta.cuerpo.find((u) => u.usuario === 'vaq');

  const c = cliente();
  assert.equal((await c.entrar('vaq', 'larga-larga')).status, 200);
  // Cambiarle la clave o desactivarlo cierra sus sesiones al instante.
  assert.equal((await admin.post(`/api/usuarios/${vaq.id}`, { clave: 'nueva-nueva' })).status, 200);
  assert.equal((await c.get('/api/granja')).status, 401);
  assert.equal((await c.entrar('vaq', 'larga-larga')).status, 401);
  assert.equal((await c.entrar('vaq', 'nueva-nueva')).status, 200);
  assert.equal((await admin.post(`/api/usuarios/${vaq.id}`, { activo: false })).status, 200);
  assert.equal((await c.get('/api/granja')).status, 401);
  assert.equal((await c.entrar('vaq', 'nueva-nueva')).status, 401);
  assert.equal((await admin.post(`/api/usuarios/${idJefa}`, { activo: false })).status, 400);
  assert.equal((await admin.post('/api/usuarios/99999', { activo: false })).status, 404);
});

test('mi contraseña: pide la actual y cierra las otras sesiones', async () => {
  const a = cliente();
  const b = cliente();
  await a.entrar('peon1', 'clave-de-peon1');
  await b.entrar('peon1', 'clave-de-peon1');
  assert.equal((await a.post('/api/mi-clave', { actual: 'no-es', nueva: 'otra-clave-1' })).status, 400);
  assert.equal((await a.post('/api/mi-clave', { actual: 'clave-de-peon1', nueva: 'corta' })).status, 400);
  assert.equal((await a.post('/api/mi-clave', { actual: 'clave-de-peon1', nueva: 'otra-clave-1' })).status, 200);
  assert.equal((await a.get('/api/granja')).status, 200);
  assert.equal((await b.get('/api/granja')).status, 401);
  assert.equal((await b.entrar('peon1', 'otra-clave-1')).status, 200);
});

test('perfil y cambios de rol', async () => {
  const admin = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  const alta = await admin.post('/api/usuarios', { usuario: 'rolero', nombre: 'Rol Uno', rol: 'operador', clave: 'larga-larga' });
  const { id } = alta.cuerpo.find((u) => u.usuario === 'rolero');
  const c = cliente();
  await c.entrar('rolero', 'larga-larga');
  assert.equal((await c.get('/api/usuarios')).status, 403);
  assert.equal((await c.post('/api/usuarios/' + id, { rol: 'admin' })).status, 403);
  const cambio = await admin.post('/api/usuarios/' + id, { rol: 'admin', nombre: 'Rol Dos' });
  assert.deepEqual(cambio.cuerpo.find((u) => u.id === id), { id, usuario: 'rolero', nombre: 'Rol Dos', rol: 'admin', activo: true });
  // El cambio de rol vale de inmediato, sin volver a entrar.
  assert.equal((await c.get('/api/usuarios')).status, 200);
  assert.equal((await admin.post('/api/usuarios/' + id, { rol: 'operador' })).status, 200);
  assert.equal((await c.get('/api/usuarios')).status, 403);

  const p = await c.post('/api/mi-perfil', { nombre: '  Rol Tres ' });
  assert.equal(p.cuerpo.usuario.nombre, 'Rol Tres');
  assert.equal((await c.get('/api/granja')).cuerpo.usuario.nombre, 'Rol Tres');
  assert.equal((await c.post('/api/mi-perfil', { nombre: '', rol: 'admin' })).status, 400);
  await c.post('/api/mi-perfil', { nombre: 'Rol Tres', rol: 'admin', activo: true });
  assert.equal((await c.get('/api/usuarios')).status, 403);
});

test('respaldo: solo el administrador, y se puede restaurar', async () => {
  const op = cliente();
  await op.entrar('rolero', 'larga-larga');
  assert.equal((await op.get('/api/respaldo')).status, 403);
  assert.equal((await cliente().get('/api/respaldo')).status, 401);

  await pool.query("UPDATE registro SET texto = ? WHERE id = 'r0'", ["Comillas ' \" y \\ barra; salto\nde línea -- ñ 🐄"]);
  const admin = cliente();
  const entrada = await admin.entrar('jefa', 'clave-de-jefa');
  assert.equal((await admin.post('/api/acciones/cosechar', { id: 'a1', kilos: 820.5 })).status, 200);
  const res = await fetch(base + '/api/respaldo', { headers: { cookie: entrada.cookie.split(';')[0] } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="elmorocho-respaldo-\d{4}-\d\d-\d\d-\d{4}\.sql"$/);
  const sql = await res.text();
  assert.ok(sql.trimEnd().endsWith('-- Fin del respaldo'));
  assert.ok(!sql.includes('INSERT INTO `sesiones`'));

  // Se importa en una base vacía y se compara tabla por tabla con la original.
  const copia = `${db.database}_restaura`;
  const { database, ...conexion } = db;
  const con = await mysql.createConnection({ ...conexion, charset: 'utf8mb4', dateStrings: true, multipleStatements: true });
  try {
    await con.query('DROP DATABASE IF EXISTS ??; CREATE DATABASE ?? CHARACTER SET utf8mb4; USE ??', [copia, copia, copia]);
    await con.query(sql);
    for (const tabla of ['usuarios', 'personal', 'asistencia', 'parcelas', 'cosechas', 'vacas', 'anotaciones_vaca', 'eventos', 'registro']) {
      const [original] = await pool.query('SELECT * FROM ?? ORDER BY id', [tabla]);
      const [restaurada] = await con.query('SELECT * FROM ?? ORDER BY id', [tabla]);
      assert.ok(original.length > 0, tabla);
      assert.deepEqual(restaurada, original, tabla);
    }
    assert.equal((await con.query('SELECT COUNT(*) n FROM sesiones'))[0][0].n, 0);
  } finally {
    await con.query('DROP DATABASE IF EXISTS ??', [copia]);
    await con.end();
  }
});

test('se bloquean los intentos repetidos de entrar', async () => {
  const app = crearApp({ pool, config: { ...config, produccion: true, webDir: __dirname }, limiteAcceso: 3 }).listen(0);
  const url = `http://127.0.0.1:${app.address().port}/api/entrar`;
  const intento = (clave) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario: 'jefa', clave }) });
  const buena = await intento('clave-de-jefa');
  assert.match(buena.headers.getSetCookie()[0], /Secure/);
  const estados = [];
  for (let i = 0; i < 5; i += 1) estados.push((await intento('mala')).status);
  assert.deepEqual(estados, [401, 401, 401, 429, 429]);
  assert.equal((await intento('clave-de-jefa')).status, 429);
  app.close();
});
