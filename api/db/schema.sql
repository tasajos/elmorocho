CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL,
  rol ENUM('admin','operador') NOT NULL DEFAULT 'operador',
  clave VARCHAR(255) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash CHAR(64) PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  expira DATETIME NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS personal (
  id VARCHAR(40) PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  rol VARCHAR(20) NOT NULL,
  telefono VARCHAR(40) NOT NULL,
  ingreso DATE NOT NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS asistencia (
  id VARCHAR(60) PRIMARY KEY,
  persona_id VARCHAR(40) NOT NULL,
  fecha DATE NOT NULL,
  estado ENUM('presente','permiso','falta') NOT NULL,
  UNIQUE KEY persona_dia (persona_id, fecha),
  FOREIGN KEY (persona_id) REFERENCES personal(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parcelas (
  id VARCHAR(40) PRIMARY KEY,
  nombre VARCHAR(60) NOT NULL UNIQUE,
  ha DECIMAL(8,2) NOT NULL,
  cultivo VARCHAR(20) NULL,
  siembra DATE NULL,
  cosecha DATE NULL,
  riego DATE NULL,
  responsable VARCHAR(40) NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (responsable) REFERENCES personal(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cosechas (
  id VARCHAR(40) PRIMARY KEY,
  parcela_id VARCHAR(40) NOT NULL,
  cultivo VARCHAR(20) NOT NULL,
  siembra DATE NOT NULL,
  fecha DATE NOT NULL,
  kilos DECIMAL(10,1) NOT NULL,
  FOREIGN KEY (parcela_id) REFERENCES parcelas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vacas (
  id VARCHAR(40) PRIMARY KEY,
  arete VARCHAR(20) NOT NULL UNIQUE,
  nombre VARCHAR(60) NOT NULL,
  raza VARCHAR(20) NOT NULL,
  estado VARCHAR(20) NOT NULL,
  nacimiento DATE NOT NULL,
  peso DECIMAL(7,1) NOT NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Historial de cada animal. Los ordeños guardan además los litros: de ahí sale la producción.
CREATE TABLE IF NOT EXISTS anotaciones_vaca (
  id VARCHAR(40) PRIMARY KEY,
  vaca_id VARCHAR(40) NOT NULL,
  fecha DATE NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  detalle VARCHAR(500) NOT NULL,
  litros DECIMAL(6,1) NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY por_fecha (fecha, tipo),
  FOREIGN KEY (vaca_id) REFERENCES vacas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eventos (
  id VARCHAR(40) PRIMARY KEY,
  fecha DATE NOT NULL,
  hora CHAR(5) NOT NULL,
  titulo VARCHAR(160) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  responsable VARCHAR(40) NULL,
  hecho TINYINT(1) NOT NULL DEFAULT 0,
  parcela_id VARCHAR(40) NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY por_fecha (fecha),
  FOREIGN KEY (responsable) REFERENCES personal(id),
  FOREIGN KEY (parcela_id) REFERENCES parcelas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS registro (
  id VARCHAR(40) PRIMARY KEY,
  fecha DATE NOT NULL,
  hora CHAR(5) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  texto VARCHAR(1000) NOT NULL,
  usuario_id INT UNSIGNED NULL,
  creado TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY por_fecha (fecha, hora),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Filas antes y después de cada acción: permite deshacer y saber quién cambió qué.
CREATE TABLE IF NOT EXISTS cambios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  accion VARCHAR(255) NOT NULL,
  filas MEDIUMTEXT NOT NULL,
  deshecho TINYINT(1) NOT NULL DEFAULT 0,
  creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
