import { urlFoto } from '../api.js'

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

// Los nombres de razas y estados vienen de la API (se pueden agregar más); aquí solo están las fotos de muestra.
export const SALUD = {
  sana: 'Sana',
  observacion: 'En observación',
  tratamiento: 'En tratamiento',
}

export const TIPOS_ANOTACION_VACA = {
  ordeno: 'Ordeño',
  peso: 'Peso',
  vacuna: 'Vacuna',
  desparasitacion: 'Desparasitación',
  salud: 'Salud',
  tratamiento: 'Tratamiento',
  examen: 'Examen',
  celo: 'Celo',
  servicio: 'Inseminación o monta',
  prenez: 'Diagnóstico de preñez',
  parto: 'Parto',
}
// Cómo se agrupan en el formulario y en los filtros del kardex.
export const GRUPOS_ANOTACION = {
  Sanidad: ['vacuna', 'desparasitacion', 'salud', 'tratamiento', 'examen'],
  Reproducción: ['celo', 'servicio', 'prenez', 'parto'],
  Producción: ['ordeno', 'peso'],
}
export const DIAS_GESTACION = 283

export const FOTO_LIBRE = 'img/suelo.jpg'
export const FOTO_TERNERA = 'img/ternera.jpg'
// Si alguien subió una foto propia se usa esa; si no, la de muestra.
export const fotoVaca = (v) => (v.foto ? urlFoto(v.foto) : v.estado === 'ternera' ? FOTO_TERNERA : RAZAS[v.raza]?.foto || 'img/vacas.jpg')
export const fotoParcela = (p) => (p.foto ? urlFoto(p.foto) : p.cultivo ? CULTIVOS[p.cultivo].foto : FOTO_LIBRE)

// Colores para elegir al crear una categoría.
export const COLORES_AREA = ['#ffc42e', '#f0691a', '#2b74d0', '#0f3a78', '#dbe9fb', '#fde0cc', '#eadcbd', '#7fb069', '#c8553d', '#8a5a2b']
