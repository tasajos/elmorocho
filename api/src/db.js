const mysql = require('mysql2/promise');

const crearPool = (db) => mysql.createPool({ ...db, charset: 'utf8mb4', dateStrings: true, connectionLimit: 5 });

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
