// Respaldo completo en un archivo .sql: las tablas y todos los datos, tomados en un mismo instante.
// Para restaurarlo se importa en una base vacía (phpMyAdmin > Importar, o `mysql base < archivo.sql`).
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2');
const { hoy, ahora } = require('./util');

// En orden de dependencias. No se incluyen las sesiones abiertas ni el historial de «Deshacer».
const TABLAS = ['roles', 'rol_permisos', 'usuarios', 'areas', 'fotos', 'razas', 'estados_vaca', 'personal', 'asistencia', 'parcelas', 'cosechas', 'vacas', 'anotaciones_vaca', 'eventos', 'registro'];
const POR_TANDA = 200;

const nombreArchivo = () => `elmorocho-respaldo-${hoy()}-${ahora().replace(':', '')}.sql`;

async function escribirRespaldo(pool, salida, autor) {
  const con = await pool.getConnection();
  try {
    await con.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await con.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    salida.write(`-- Respaldo de Granja El Morocho\n-- Fecha: ${hoy()} ${ahora()} (hora de Bolivia). Generado por: ${autor.replace(/[\r\n]/g, ' ')}\n`);
    salida.write('-- Contiene los usuarios con sus contraseñas cifradas: guárdalo en un lugar seguro.\n');
    salida.write('-- Las fotografías están en Google Drive: aquí solo va la referencia a cada una.\n');
    salida.write('-- Para restaurar: impórtalo en una base de datos vacía.\n\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n');
    salida.write(`${fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8').trim()}\n`);
    for (const tabla of TABLAS) {
      const [filas] = await con.query('SELECT * FROM ??', [tabla]);
      salida.write(`\n-- ${tabla}: ${filas.length} ${filas.length === 1 ? 'fila' : 'filas'}\n`);
      for (let i = 0; i < filas.length; i += POR_TANDA) {
        const tanda = filas.slice(i, i + POR_TANDA);
        salida.write(`${mysql.format('INSERT INTO ?? (??) VALUES ?', [tabla, Object.keys(tanda[0]), tanda.map(Object.values)])};\n`);
      }
    }
    salida.write('\nSET FOREIGN_KEY_CHECKS = 1;\n-- Fin del respaldo\n');
    await con.query('COMMIT');
  } finally {
    con.release();
  }
}

module.exports = { escribirRespaldo, nombreArchivo };
