const mysql = require('mysql2/promise');

function crearPool(db) {
  const pool = mysql.createPool({ ...db, charset: 'utf8mb4', dateStrings: true, connectionLimit: 5 });
  // Modo estricto: un dato que no cabe en su columna da error en vez de guardarse recortado.
  pool.pool.on('connection', (con) => con.query("SET SESSION sql_mode = CONCAT(@@sql_mode, ',STRICT_ALL_TABLES')"));
  return pool;
}

async function transaccion(pool, fn) {
  const con = await pool.getConnection();
  try {
    await con.beginTransaction();
    const r = await fn(con);
    await con.commit();
    return r;
  } catch (err) {
    await con.rollback().catch(() => {});
    throw err;
  } finally {
    con.release();
  }
}

module.exports = { crearPool, transaccion };
