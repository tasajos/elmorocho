// Catálogos fijos. Las claves deben coincidir con api/src/catalogos.js.
// `dias` es una duración orientativa: la fecha de cosecha siempre se puede ajustar.
export const CULTIVOS = {
  maiz: { foto: 'img/maiz.jpg', nombre: 'Maíz', dias: 120, color: '#ffc72e', surco: '#e8a90f' },
  papa: { foto: 'img/papa.jpg', nombre: 'Papa', dias: 110, color: '#d9b27c', surco: '#b98d52' },
  trigo: { foto: 'img/trigo.jpg', nombre: 'Trigo', dias: 130, color: '#f3d98b', surco: '#d9b04a' },
  tomate: { foto: 'img/tomate.jpg', nombre: 'Tomate', dias: 90, color: '#f58a3c', surco: '#d86a1b' },
  cebolla: { foto: 'img/cebolla.jpg', nombre: 'Cebolla', dias: 140, color: '#f2dcc0', surco: '#d3b48c' },
  alfalfa: { foto: 'img/alfalfa.jpg', nombre: 'Alfalfa', dias: 60, color: '#7fb0e6', surco: '#4f86c6' },
}

export const ROLES = {
  capataz: { nombre: 'Capataz', sombrero: '#17457a' },
  vaquero: { nombre: 'Vaquero', sombrero: '#8a5a2b' },
  peon: { nombre: 'Peón', sombrero: '#ffc72e' },
  ordenador: { nombre: 'Ordeñador', sombrero: '#7fb0e6' },
  tractorista: { nombre: 'Tractorista', sombrero: '#ee7420' },
  veterinario: { nombre: 'Veterinario', sombrero: '#f3e3c5' },
}

export const ASISTENCIA = {
  presente: 'Presente',
  permiso: 'Permiso',
  falta: 'Falta',
}

export const RAZAS = {
  holstein: { foto: 'img/holstein.jpg', nombre: 'Holstein', pelo: '#ffffff', mancha: '#2b2a2e' },
  jersey: { foto: 'img/jersey.jpg', nombre: 'Jersey', pelo: '#d79a5b', mancha: '#b97a3d' },
  pardo: { foto: 'img/pardo.jpg', nombre: 'Pardo suizo', pelo: '#a98667', mancha: '#8a694d' },
  criolla: { foto: 'img/criolla.jpg', nombre: 'Criolla', pelo: '#c8622c', mancha: '#fff4e0' },
}

export const ESTADOS_VACA = {
  ordeno: 'En ordeño',
  prenada: 'Preñada',
  seca: 'Seca',
  ternera: 'Ternera',
  tratamiento: 'En tratamiento',
}

export const TIPOS_ANOTACION_VACA = {
  ordeno: 'Ordeño',
  peso: 'Peso',
  vacuna: 'Vacuna',
  salud: 'Salud',
  parto: 'Parto',
}

export const TIPOS = {
  cultivo: 'Cultivos',
  ganado: 'Ganado',
  personal: 'Personal',
  general: 'General',
}

export const ROLES_USUARIO = { admin: 'Administrador', operador: 'Operador' }

export const FOTO_LIBRE = 'img/suelo.jpg'
export const FOTO_TERNERA = 'img/ternera.jpg'
export const FOTOS_TIPO = { cultivo: 'img/maiz.jpg', ganado: 'img/holstein.jpg', personal: 'img/equipo.jpg', general: 'img/establo.jpg' }
export const fotoVaca = (v) => (v.estado === 'ternera' ? FOTO_TERNERA : RAZAS[v.raza].foto)
