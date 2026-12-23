// Crea un administrador, o le pone una contraseña nueva si ya existe:
//   npm run crear-admin -- usuario "Nombre completo"
// Genera la contraseña y la muestra una sola vez. Con --archivo ruta la guarda ahí en lugar de mostrarla.
// Para elegir la contraseña, pásala en la variable de entorno CLAVE_ADMIN (así no queda escrita en ningún archivo).
const fs = require('fs');
const config = require('../src/config');
const { crearPool } = require('../src/db');
const claves = require('../src/claves');

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--archivo');
  const archivo = i >= 0 ? args.splice(i, 2)[1] : null;
  const usuario = claves.validarUsuario(args[0]);
  const nombre = args[1] || usuario;
  const elegida = process.env.CLAVE_ADMIN ? claves.validar(process.env.CLAVE_ADMIN) : null;
  const clave = elegida || claves.generar();
  const pool = crearPool(config.db);
  try {
    await pool.query(`INSERT INTO usuarios SET ? ON DUPLICATE KEY UPDATE clave = VALUES(clave), rol = 'admin', activo = 1`,
      [{ usuario, nombre, rol: 'admin', clave: await claves.cifrar(clave) }]);
    await pool.query('DELETE s FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE u.usuario = ?', [usuario]);
  } finally {
    await pool.end();
  }
  if (elegida) return console.log(`Administrador ${usuario} listo, con la contraseña indicada.`);
  if (archivo) fs.writeFileSync(archivo, `usuario: ${usuario}\ncontraseña: ${clave}\n`, { mode: 0o600 });
  console.log(archivo ? `Administrador ${usuario} listo. Contraseña guardada en ${archivo}` : `Administrador ${usuario} listo. Contraseña: ${clave}`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
