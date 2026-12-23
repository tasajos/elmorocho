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
// Drive de mentira: guarda en memoria lo que se sube.
const drive = new Map();
const almacen = {
  subir: async ({ buffer, nombre, mime }) => { const id = `drive-${drive.size + 1}`; drive.set(id, { buffer, nombre, mime, papelera: false }); return id; },
  bajar: async (id) => drive.get(id).buffer,
  quitar: async (id) => { drive.get(id).papelera = true; },
};
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const subir = (c, ruta, datos, { nombre = 'foto.jpg', cabecera = { 'X-Requested-With': 'elmorocho' } } = {}) => {
  const form = new FormData();
  form.append('foto', new Blob([datos]), nombre);
  return fetch(base + ruta, { method: 'POST', headers: { cookie: c.cookie(), ...cabecera }, body: form });
};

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
  return { cookie: () => cookie, get: (r) => pedir('GET', r), post: (r, c = {}, t) => pedir('POST', r, c, t), entrar: (usuario, clave) => pedir('POST', '/api/entrar', { usuario, clave }) };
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
  servidor = crearApp({ pool, almacen, config: { ...config, produccion: false, webDir: __dirname }, limiteAcceso: 1000 }).listen(0);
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
  const { id: _id, ...ultima } = vaca(p.granja, 'v1').historial[0];
  assert.deepEqual(ultima, { fecha: hoy(), tipo: 'peso', detalle: '570 kg', valor: 570, autor: 'peon1' });
  assert.equal(vaca((await c.post(`/api/deshacer/${p.cambio}`)).cuerpo.granja, 'v1').peso, 562);
  const e = await accion(c, 'vaca-estado', { id: 'v8', estado: 'ordeno' });
  assert.equal(vaca(e.granja, 'v8').litrosHoy, null);
  const alta = { nombre: 'Luna', arete: '060', raza: 'jersey', estado: 'ternera', nacimiento: sumarDias(hoy(), -30), peso: 45 };
  assert.equal((await accion(c, 'vaca-agregar', alta)).granja.vacas[0].nombre, 'Luna');
  assert.equal((await c.post('/api/acciones/vaca-agregar', alta)).status, 409);
  assert.equal((await c.post('/api/acciones/vaca-agregar', { ...alta, arete: '061', raza: '__proto__' })).status, 404);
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
  // El usuario también puede ser un correo.
  assert.equal((await admin.post('/api/usuarios', { usuario: 'Correo@Granja.com', nombre: 'Con correo', rol: 'operador', clave: 'larga-larga' })).status, 201);
  assert.equal((await cliente().entrar('correo@granja.com', 'larga-larga')).status, 200);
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

test('matriz de roles y permisos', async () => {
  const admin = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  const m = (await admin.get('/api/roles')).cuerpo;
  assert.deepEqual(m.roles.map((r) => [r.id, r.fijo]), [['admin', true], ['operador', true], ['veterinario', true]]);
  assert.equal(m.roles[0].permisos.length, m.permisos.length);
  assert.deepEqual(m.roles[1].permisos, ['granja', 'cultivos', 'ganado', 'personal', 'calendario', 'registro', 'fotos']);

  // Rol nuevo que solo puede anotar ganado.
  const creado = await admin.post('/api/roles', { nombre: 'Inseminador', permisos: ['ganado'] });
  assert.equal(creado.status, 201);
  const vet = creado.cuerpo.roles.find((r) => r.nombre === 'Inseminador');
  assert.equal((await admin.post('/api/roles', { nombre: 'Inseminador' })).status, 409);
  assert.equal((await admin.post('/api/roles', { nombre: 'X', permisos: ['volar'] })).status, 400);
  await admin.post('/api/usuarios', { usuario: 'vet1', nombre: 'Vet Uno', rol: vet.id, clave: 'larga-larga' });
  const v = cliente();
  const entrada = await v.entrar('vet1', 'larga-larga');
  assert.deepEqual([entrada.cuerpo.usuario.rolNombre, entrada.cuerpo.usuario.permisos], ['Inseminador', ['ganado']]);
  assert.equal((await v.post('/api/acciones/vaca-anotar', { id: 'v1', tipo: 'salud', valor: 'Revisión general' })).status, 200);
  for (const [accion, datos] of [['regar', { id: 'a1' }], ['asistencia', { id: 'p1', asistencia: 'falta' }], ['anotar', { tipo: 'general', texto: 'x' }], ['tarea-marcar', { id: 'e1', hecho: true }], ['area-agregar', { nombre: 'X', color: '#112233' }]]) {
    assert.equal((await v.post(`/api/acciones/${accion}`, datos)).status, 403, accion);
  }
  for (const ruta of ['/api/usuarios', '/api/roles', '/api/respaldo']) assert.equal((await v.get(ruta)).status, 403, ruta);
  assert.equal((await v.post(`/api/roles/${vet.id}`, { permisos: Object.keys(require('../src/catalogos').PERMISOS) })).status, 403);

  // Al marcar la casilla en la matriz, el permiso vale de inmediato.
  assert.equal((await admin.post(`/api/roles/${vet.id}`, { permisos: ['ganado', 'registro', 'usuarios'], nombre: 'Inseminadora' })).status, 200);
  assert.equal((await v.post('/api/acciones/anotar', { tipo: 'ganado', texto: 'Nota de la veterinaria' })).status, 200);
  assert.equal((await v.get('/api/granja')).cuerpo.usuario.rolNombre, 'Inseminadora');

  // Con el permiso "usuarios" gestiona cuentas, pero no puede crear ni tocar administradores ni la matriz.
  assert.equal((await v.post('/api/usuarios', { usuario: 'ayud1', nombre: 'Ayudante', rol: 'operador', clave: 'larga-larga' })).status, 201);
  assert.equal((await v.post('/api/usuarios', { usuario: 'trampa', nombre: 'T', rol: 'admin', clave: 'larga-larga' })).status, 403);
  const lista = (await v.get('/api/usuarios')).cuerpo;
  const de = (u) => lista.find((x) => x.usuario === u).id;
  assert.equal((await v.post(`/api/usuarios/${de('ayud1')}`, { rol: 'admin' })).status, 403);
  assert.equal((await v.post(`/api/usuarios/${de('jefa')}`, { clave: 'robada-robada' })).status, 403);
  assert.equal((await v.post(`/api/usuarios/${de('jefa')}`, { activo: false })).status, 403);
  assert.equal((await v.post(`/api/usuarios/${de('vet1')}`, { rol: 'admin' })).status, 403);
  assert.equal((await v.post('/api/roles', { nombre: 'Super', permisos: ['respaldo'] })).status, 403);
  assert.equal((await v.post('/api/usuarios', { usuario: 'otro9', nombre: 'O', rol: 'no-existe', clave: 'larga-larga' })).status, 400);

  // El administrador no se puede recortar, y los roles en uso o del sistema no se eliminan.
  assert.equal((await admin.post('/api/roles/admin', { permisos: [] })).status, 400);
  assert.equal((await admin.post('/api/roles/operador/eliminar')).status, 400);
  assert.equal((await admin.post('/api/roles/operador', { nombre: 'Otro' })).status, 400);
  assert.equal((await admin.post(`/api/roles/${vet.id}/eliminar`)).status, 409);
  assert.equal((await admin.post(`/api/usuarios/${de('vet1')}`, { rol: 'operador' })).status, 200);
  assert.equal((await admin.post(`/api/roles/${vet.id}/eliminar`)).status, 200);
  assert.equal((await v.get('/api/usuarios')).status, 403);
  assert.equal((await admin.post('/api/roles/operador', { permisos: [] })).status, 200);
  assert.equal((await v.post('/api/acciones/regar', { id: 'a1' })).status, 403);
  assert.equal((await admin.post('/api/roles/operador', { permisos: ['granja', 'cultivos', 'ganado', 'personal', 'calendario', 'registro', 'fotos'] })).status, 200);
});

test('veterinario: solo ve el ganado y anota vacunas y salud en el kardex', async () => {
  const admin = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  assert.equal((await admin.post('/api/usuarios', { usuario: 'doc1', nombre: 'Doctora Uno', rol: 'veterinario', clave: 'larga-larga' })).status, 201);
  const v = cliente();
  const entrada = await v.entrar('doc1', 'larga-larga');
  assert.deepEqual(entrada.cuerpo.usuario.permisos, ['salud']);
  const g = (await v.get('/api/granja')).cuerpo.granja;
  assert.equal(g.vacas.length > 0, true);
  assert.deepEqual([g.personal, g.parcelas, g.eventos, g.registro, g.produccion], [[], [], [], [], []]);
  const vaca = (gr, id) => gr.vacas.find((x) => x.id === id);

  const vac = await accion(v, 'vaca-anotar', { id: 'v2', tipo: 'vacuna', valor: 'Brucelosis, dosis única', proxima: '2099-01-01' });
  const { id: _id, ...ultima } = vaca(vac.granja, 'v2').historial[0];
  assert.deepEqual(ultima, { fecha: hoy(), tipo: 'vacuna', detalle: 'Brucelosis, dosis única', proxima: '2099-01-01', autor: 'Doctora Uno' });
  assert.equal((await v.post('/api/acciones/vaca-anotar', { id: 'v2', tipo: 'vacuna', valor: 'X', proxima: '2000-01-01' })).status, 400);
  const sal = await accion(v, 'vaca-anotar', { id: 'v2', tipo: 'salud', valor: 'Cojea', tratamiento: 'Reposo', salud: 'observacion' });
  assert.equal(vaca(sal.granja, 'v2').salud, 'observacion');
  assert.equal(vaca(sal.granja, 'v2').historial[0].tratamiento, 'Reposo');
  assert.equal((await v.post('/api/acciones/vaca-anotar', { id: 'v2', tipo: 'salud', valor: 'x', salud: 'volando' })).status, 400);
  assert.equal(vaca((await v.post(`/api/deshacer/${sal.cambio}`)).cuerpo.granja, 'v2').salud, 'sana');

  // Tratamiento con retiro de leche y carne: el animal queda en tratamiento y el ordeño avisa.
  const tr = await accion(v, 'vaca-anotar', { id: 'v2', tipo: 'tratamiento', valor: 'Oxitetraciclina', dosis: '10 ml cada 24 h', dias: 3, retiroLeche: '2099-02-01', retiroCarne: '2099-03-01' });
  const canela = vaca(tr.granja, 'v2');
  assert.deepEqual([canela.salud, canela.retiroLeche, canela.retiroCarne, canela.historial[0].tratamiento], ['tratamiento', '2099-02-01', '2099-03-01', '10 ml cada 24 h']);
  assert.equal((await v.post('/api/acciones/vaca-anotar', { id: 'v2', tipo: 'tratamiento', valor: 'X', dosis: 'y', dias: 0 })).status, 400);
  assert.match((await accion(admin, 'vaca-anotar', { id: 'v2', tipo: 'ordeno', valor: 5 })).mensaje, /retiro de leche hasta el 2099-02-01/);
  // Reproducción, peso con condición corporal y examen.
  const pr = await accion(v, 'vaca-anotar', { id: 'v3', tipo: 'prenez', valor: 'Palpación', resultado: 'prenada', proxima: '2099-05-05' });
  assert.deepEqual([vaca(pr.granja, 'v3').historial[0].detalle, vaca(pr.granja, 'v3').historial[0].proxima], ['Preñada. Palpación', '2099-05-05']);
  const pe = await accion(v, 'vaca-anotar', { id: 'v3', tipo: 'peso', valor: 555, condicion: '3.5' });
  assert.deepEqual([vaca(pe.granja, 'v3').peso, vaca(pe.granja, 'v3').historial[0].condicion], [555, 3.5]);
  assert.equal((await v.post('/api/acciones/vaca-anotar', { id: 'v3', tipo: 'peso', valor: 555, condicion: '7' })).status, 400);
  const ex = await accion(v, 'vaca-anotar', { id: 'v3', tipo: 'examen', valor: 'Hemograma normal' });
  const examen = vaca(ex.granja, 'v3').historial[0];
  const adj = await subir(v, `/api/examenes/${examen.id}/foto`, JPG);
  assert.equal(adj.status, 200);
  assert.equal(typeof vaca((await adj.json()).granja, 'v3').historial.find((x) => x.id === examen.id).foto, 'string');
  assert.equal((await subir(v, `/api/examenes/${examen.id}/foto`, JPG)).status, 409);
  assert.equal((await subir(v, '/api/examenes/v3-h0/foto', JPG)).status, 404);
  // Vacunar en grupo.
  const gr = await accion(v, 'vacunar-grupo', { ids: ['v4', 'v5', 'v8'], tipo: 'desparasitacion', valor: 'Ivermectina 1%', proxima: '2099-06-01' });
  for (const id of ['v4', 'v5', 'v8']) assert.deepEqual([vaca(gr.granja, id).historial[0].tipo, vaca(gr.granja, id).historial[0].proxima], ['desparasitacion', '2099-06-01']);
  assert.equal((await v.post('/api/acciones/vacunar-grupo', { ids: [], valor: 'x' })).status, 400);
  assert.equal((await v.post('/api/acciones/vacunar-grupo', { ids: ['v4', 'nada'], valor: 'x' })).status, 404);
  assert.equal(vaca((await v.post(`/api/deshacer/${gr.cambio}`)).cuerpo.granja, 'v4').historial[0].tipo !== 'desparasitacion', true);

  // El ordeño y el resto del sistema siguen cerrados.
  for (const [nombre, datos] of [['vaca-anotar', { id: 'v2', tipo: 'ordeno', valor: 4 }], ['vaca-estado', { id: 'v2', estado: 'seca' }], ['raza-agregar', { nombre: 'Gyr' }],
    ['vaca-agregar', { nombre: 'N', arete: '900', raza: 'jersey', estado: 'seca', nacimiento: '2024-01-01', peso: 300 }], ['regar', { id: 'a1' }], ['anotar', { tipo: 'general', texto: 'x' }]]) {
    assert.equal((await v.post(`/api/acciones/${nombre}`, datos)).status, 403, nombre);
  }
  for (const ruta of ['/api/usuarios', '/api/roles', '/api/respaldo']) assert.equal((await v.get(ruta)).status, 403, ruta);
});

test('ganado: razas y estados nuevos, y datos del veterinario en personal', async () => {
  const c = cliente();
  await c.entrar('jefa', 'clave-de-jefa');
  const r = await accion(c, 'raza-agregar', { nombre: 'Gyr' });
  const raza = r.granja.razas.find((x) => x.nombre === 'Gyr');
  assert.equal(raza.fija, false);
  assert.equal((await c.post('/api/acciones/raza-agregar', { nombre: 'Gyr' })).status, 409);
  const e = await accion(c, 'estado-agregar', { nombre: 'En engorde' });
  const estado = e.granja.estadosVaca.find((x) => x.nombre === 'En engorde');
  const alta = await accion(c, 'vaca-agregar', { nombre: 'Gitana', arete: '777', raza: raza.id, estado: estado.id, nacimiento: '2024-03-01', peso: 380 });
  assert.deepEqual([alta.granja.vacas[0].raza, alta.granja.vacas[0].estado, alta.granja.vacas[0].salud], [raza.id, estado.id, 'sana']);
  const p = await accion(c, 'persona-agregar', { nombre: 'Dra. Ana Soliz', rol: 'veterinario', telefono: '700', documento: '123', correo: 'ana@ejemplo.test', matricula: 'MV-1', especialidad: 'Bovinos' });
  const ana = p.granja.personal.find((x) => x.nombre === 'Dra. Ana Soliz');
  assert.deepEqual([ana.documento, ana.correo, ana.matricula, ana.especialidad], ['123', 'ana@ejemplo.test', 'MV-1', 'Bovinos']);
  assert.equal((await c.post('/api/acciones/persona-agregar', { nombre: 'Z', rol: 'peon', telefono: '1', correo: 'malo' })).status, 400);
});

test('categorías del registro: las crea quien tiene el permiso', async () => {
  const admin = cliente();
  const op = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  await op.entrar('peon1', 'otra-clave-1');
  assert.equal((await op.post('/api/acciones/area-agregar', { nombre: 'Clima', color: '#2b74d0' })).status, 403);
  assert.equal((await admin.post('/api/acciones/area-agregar', { nombre: 'Clima', color: 'rojo' })).status, 400);
  const a = await accion(admin, 'area-agregar', { nombre: 'Clima', color: '#2B74D0' });
  const clima = a.granja.areas.find((x) => x.nombre === 'Clima');
  assert.deepEqual([clima.color, clima.fija, a.granja.areas.length], ['#2b74d0', false, 5]);
  assert.equal((await admin.post('/api/acciones/area-agregar', { nombre: 'Clima', color: '#2b74d0' })).status, 409);

  // Cualquiera con permiso de registro la usa; una categoría inventada se rechaza.
  const n = await accion(op, 'anotar', { tipo: clima.id, texto: 'Granizada fuerte en la tarde' });
  assert.equal(n.granja.registro[0].tipo, clima.id);
  assert.equal((await op.post('/api/acciones/anotar', { tipo: 'inventada', texto: 'x' })).status, 404);
  assert.equal((await op.post('/api/acciones/tarea-agregar', { titulo: 'x', fecha: hoy(), hora: '08:00', tipo: '__proto__' })).status, 404);

  assert.equal((await accion(admin, 'area-editar', { id: clima.id, nombre: 'Clima y lluvias', color: '#0f3a78' })).granja.areas.find((x) => x.id === clima.id).nombre, 'Clima y lluvias');
  assert.equal((await admin.post('/api/acciones/area-eliminar', { id: clima.id })).status, 409);
  assert.equal((await admin.post('/api/acciones/area-eliminar', { id: 'ganado' })).status, 409);
  const b = await accion(admin, 'area-agregar', { nombre: 'Visitas', color: '#f0691a' });
  const visitas = b.granja.areas.find((x) => x.nombre === 'Visitas');
  assert.equal((await accion(admin, 'area-eliminar', { id: visitas.id })).granja.areas.some((x) => x.id === visitas.id), false);
});

test('fotografías: van al almacén y solo las ve quien tiene sesión', async () => {
  const c = cliente();
  await c.entrar('peon1', 'otra-clave-1');
  assert.equal((await c.get('/api/granja')).cuerpo.fotosActivas, true);

  // Sin la cabecera propia (un formulario de otro sitio), sin sesión, o con algo que no es una foto: nada.
  assert.equal((await subir(c, '/api/fotos/vacas/v1', JPG, { cabecera: {} })).status, 415);
  assert.equal((await subir(cliente(), '/api/fotos/vacas/v1', JPG)).status, 401);
  assert.equal((await subir(c, '/api/fotos/vacas/v1', Buffer.from('<svg onload=alert(1)>'), { nombre: 'foto.jpg' })).status, 400);
  assert.equal((await subir(c, '/api/fotos/vacas/v1', Buffer.alloc(9 * 1024 * 1024, 1))).status, 400);
  assert.equal((await subir(c, '/api/fotos/usuarios/1', JPG)).status, 404);
  assert.equal((await subir(c, '/api/fotos/vacas/zz', JPG)).status, 404);
  const antes = drive.size;
  assert.equal(antes, 1); // el adjunto del examen de la prueba del veterinario

  const r = await subir(c, '/api/fotos/vacas/v1', JPG, { nombre: '../../x.php' });
  assert.equal(r.status, 200);
  const g = (await r.json()).granja;
  const foto = g.vacas.find((v) => v.id === 'v1').foto;
  assert.match(g.registro[0].texto, /^Nueva foto de Lucera \(014\)\.$/);
  const [guardada] = [...drive.values()].slice(antes);
  assert.match(guardada.nombre, /^vacas-[0-9a-f]+\.jpg$/);
  assert.equal(guardada.mime, 'image/jpeg');

  const vista = await fetch(`${base}/api/fotos/${foto}`, { headers: { cookie: c.cookie() } });
  assert.deepEqual([vista.status, vista.headers.get('content-type'), vista.headers.get('x-content-type-options')], [200, 'image/jpeg', 'nosniff']);
  assert.ok(Buffer.from(await vista.arrayBuffer()).equals(JPG));
  assert.equal((await fetch(`${base}/api/fotos/${foto}`)).status, 401);

  // Al cambiarla, la anterior va a la papelera de Drive y deja de servirse.
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 1)]);
  const r2 = await subir(c, '/api/fotos/vacas/v1', png);
  const foto2 = (await r2.json()).granja.vacas.find((v) => v.id === 'v1').foto;
  assert.notEqual(foto2, foto);
  assert.deepEqual([...drive.values()].slice(antes).map((d) => d.papelera), [true, false]);
  assert.equal((await c.get(`/api/fotos/${foto}`)).status, 404);
  assert.equal((await subir(c, '/api/fotos/parcelas/a1', JPG)).status, 200);
  assert.equal((await subir(c, '/api/fotos/personal/p1', JPG)).status, 200);

  const q = await c.post('/api/fotos/vacas/v1/quitar');
  assert.equal(q.cuerpo.granja.vacas.find((v) => v.id === 'v1').foto, null);
  assert.equal((await c.post('/api/fotos/vacas/v1/quitar')).status, 409);
  assert.equal((await pool.query('SELECT COUNT(*) n FROM fotos'))[0][0].n, 2 + antes);

  // Sin el permiso "fotos" no se sube; sin Drive configurado, el sistema lo dice.
  const admin = cliente();
  await admin.entrar('jefa', 'clave-de-jefa');
  await admin.post('/api/roles/operador', { permisos: ['ganado'] });
  assert.equal((await subir(c, '/api/fotos/vacas/v2', JPG)).status, 403);
  await admin.post('/api/roles/operador', { permisos: ['granja', 'cultivos', 'ganado', 'personal', 'calendario', 'registro', 'fotos'] });
  const sinDrive = crearApp({ pool, config: { ...config, produccion: false, webDir: __dirname }, limiteAcceso: 1000 }).listen(0);
  const res = await fetch(`http://127.0.0.1:${sinDrive.address().port}/api/fotos/vacas/v2`, { method: 'POST', headers: { cookie: c.cookie(), 'X-Requested-With': 'elmorocho' }, body: (() => { const f = new FormData(); f.append('foto', new Blob([JPG]), 'a.jpg'); return f; })() });
  assert.equal(res.status, 503);
  sinDrive.close();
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
    for (const tabla of ['roles', 'rol_permisos', 'usuarios', 'areas', 'fotos', 'personal', 'asistencia', 'parcelas', 'cosechas', 'vacas', 'anotaciones_vaca', 'eventos', 'registro']) {
      const orden = tabla === 'rol_permisos' ? 'rol_id, permiso' : 'id';
      const [original] = await pool.query(`SELECT * FROM ?? ORDER BY ${orden}`, [tabla]);
      const [restaurada] = await con.query(`SELECT * FROM ?? ORDER BY ${orden}`, [tabla]);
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
