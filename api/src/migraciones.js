// Deja al día una base creada con una versión anterior y siembra lo que el sistema necesita siempre.
// Se puede ejecutar las veces que haga falta: solo hace lo que falte.
const C = require('./catalogos');

async function migrar(con) {
  const columna = async (tabla, nombre) => (await con.query(
    'SELECT COLUMN_TYPE AS tipo FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [tabla, nombre],
  ))[0][0];
  const hechos = [];

  for (const [id, nombre] of C.ROLES_FIJOS) {
    const [r] = await con.query('INSERT IGNORE INTO roles (id, nombre, fijo) VALUES (?, ?, 1)', [id, nombre]);
    // Los permisos iniciales del operador se ponen una sola vez: después manda la matriz.
    if (r.affectedRows && id === 'operador') {
      await con.query('INSERT IGNORE INTO rol_permisos (rol_id, permiso) VALUES ?', [C.PERMISOS_OPERADOR.map((p) => [id, p])]);
      hechos.push('roles');
    }
  }
  if ((await columna('usuarios', 'rol')).tipo.startsWith('enum')) {
    await con.query("ALTER TABLE usuarios MODIFY rol VARCHAR(40) NOT NULL DEFAULT 'operador'");
    await con.query('ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol FOREIGN KEY (rol) REFERENCES roles(id)');
    hechos.push('usuarios.rol');
  }
  for (const [id, nombre, color] of C.AREAS_FIJAS) {
    await con.query('INSERT IGNORE INTO areas (id, nombre, color, fija) VALUES (?, ?, ?, 1)', [id, nombre, color]);
  }
  for (const tabla of ['personal', 'parcelas', 'vacas']) {
    if (await columna(tabla, 'foto_id')) continue;
    await con.query('ALTER TABLE ?? ADD COLUMN foto_id VARCHAR(40) NULL, ADD CONSTRAINT ?? FOREIGN KEY (foto_id) REFERENCES fotos(id) ON DELETE SET NULL', [tabla, `${tabla}_foto`]);
    hechos.push(`${tabla}.foto_id`);
  }
  return hechos;
}

module.exports = { migrar };
