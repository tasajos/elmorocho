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
    // Los permisos iniciales se ponen una sola vez: después manda la matriz.
    // El veterinario solo ve Ganado y anota vacunas y revisiones en el kardex. El día que se crea este rol,
    // los roles que ya existían conservan lo que tenían: ver toda la granja.
    if (r.affectedRows && id === 'veterinario') {
      await con.query("INSERT IGNORE INTO rol_permisos (rol_id, permiso) VALUES ('veterinario', 'salud')");
      await con.query("INSERT IGNORE INTO rol_permisos (rol_id, permiso) SELECT id, 'granja' FROM roles WHERE id NOT IN ('admin', 'veterinario')");
      hechos.push('rol veterinario');
    }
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
  for (const [id, nombre] of C.RAZAS_FIJAS) await con.query('INSERT IGNORE INTO razas (id, nombre, fija) VALUES (?, ?, 1)', [id, nombre]);
  for (const [id, nombre] of C.ESTADOS_FIJOS) await con.query('INSERT IGNORE INTO estados_vaca (id, nombre, fija) VALUES (?, ?, 1)', [id, nombre]);
  const NUEVAS = {
    vacas: { salud: "VARCHAR(20) NOT NULL DEFAULT 'sana'" },
    anotaciones_vaca: {
      tratamiento: 'VARCHAR(300) NULL', proxima: 'DATE NULL', usuario_id: 'INT UNSIGNED NULL', valor: 'DECIMAL(7,1) NULL', condicion: 'DECIMAL(2,1) NULL',
      fin: 'DATE NULL', retiro_leche: 'DATE NULL', retiro_carne: 'DATE NULL', foto_id: 'VARCHAR(40) NULL',
    },
    personal: { documento: 'VARCHAR(30) NULL', correo: 'VARCHAR(80) NULL', matricula: 'VARCHAR(40) NULL', especialidad: 'VARCHAR(80) NULL' },
  };
  for (const [tabla, columnas] of Object.entries(NUEVAS)) {
    for (const [nombre, tipo] of Object.entries(columnas)) {
      if (await columna(tabla, nombre)) continue;
      await con.query(`ALTER TABLE ?? ADD COLUMN ?? ${tipo}`, [tabla, nombre]);
      hechos.push(`${tabla}.${nombre}`);
    }
  }
  // Un animal que ya estaba «en tratamiento» empieza con ese estado de salud.
  if (hechos.includes('vacas.salud')) await con.query("UPDATE vacas SET salud = 'tratamiento' WHERE estado = 'tratamiento'");
  for (const tabla of ['personal', 'parcelas', 'vacas']) {
    if (await columna(tabla, 'foto_id')) continue;
    await con.query('ALTER TABLE ?? ADD COLUMN foto_id VARCHAR(40) NULL, ADD CONSTRAINT ?? FOREIGN KEY (foto_id) REFERENCES fotos(id) ON DELETE SET NULL', [tabla, `${tabla}_foto`]);
    hechos.push(`${tabla}.foto_id`);
  }
  return hechos;
}

module.exports = { migrar };
