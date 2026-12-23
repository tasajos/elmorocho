// Crea la base (si se puede) y las tablas que falten. No borra datos.
//   npm run db:init
//   npm run db:ejemplo   además carga los datos de ejemplo, solo si la granja está vacía
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const { cargarEjemplo } = require('./ejemplo');
const { migrar } = require('../src/migraciones');

async function iniciar(db, { ejemplo = false } = {}) {
  const { database, ...conexion } = db;
  // En el hosting la base ya existe y el usuario no puede crearla: se ignora ese error.
  const raiz = await mysql.createConnection(conexion);
  await raiz.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database])
    .catch((e) => { if (!/ACCESS_DENIED/.test(e.code)) throw e; });
  await raiz.end();
  const con = await mysql.createConnection({ ...db, charset: 'utf8mb4', dateStrings: true, multipleStatements: true });
  try {
    await con.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
    await migrar(con);
    if (ejemplo) return await cargarEjemplo(con);
  } finally {
    await con.end();
  }
  return null;
}

module.exports = { iniciar };
if (require.main === module) {
  iniciar(config.db, { ejemplo: process.argv.includes('--ejemplo') })
    .then((r) => console.log(`Base ${config.db.database} lista.${r === null ? '' : r ? ' Datos de ejemplo cargados.' : ' Ya había datos: no se cargó el ejemplo.'}`))
    .catch((e) => { console.error('No se pudo preparar la base:', e.message); process.exitCode = 1; });
}
