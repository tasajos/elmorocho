// Claves válidas y nombres. Deben coincidir con src/datos/catalogos.js del sitio.
module.exports = {
  CULTIVOS: { maiz: 'maíz', papa: 'papa', trigo: 'trigo', tomate: 'tomate', cebolla: 'cebolla', alfalfa: 'alfalfa' },
  PUESTOS: { capataz: 'Capataz', vaquero: 'Vaquero', peon: 'Peón', ordenador: 'Ordeñador', tractorista: 'Tractorista', veterinario: 'Veterinario' },
  ASISTENCIA: { presente: 'presente', permiso: 'permiso', falta: 'falta' },
  RAZAS: { holstein: 'Holstein', jersey: 'Jersey', pardo: 'Pardo suizo', criolla: 'Criolla' },
  ESTADOS_VACA: { ordeno: 'en ordeño', prenada: 'preñada', seca: 'seca', ternera: 'ternera', tratamiento: 'en tratamiento' },
  ANOTACIONES: { ordeno: 'Ordeño', peso: 'Peso', vacuna: 'Vacuna', salud: 'Salud', parto: 'Parto' },
  // Áreas y roles que el sistema necesita siempre. El administrador puede crear más.
  AREAS_FIJAS: [['cultivo', 'Cultivos', '#ffc42e'], ['ganado', 'Ganado', '#dbe9fb'], ['personal', 'Personal', '#fde0cc'], ['general', 'General', '#eadcbd']],
  ROLES_FIJOS: [['admin', 'Administrador'], ['operador', 'Operador']],
  // Filas de la matriz de permisos, en el orden en que se muestran.
  PERMISOS: {
    cultivos: 'Cultivos: parcelas, siembra, riego y cosecha',
    ganado: 'Ganado: altas, ordeño, peso, salud y estado',
    personal: 'Personal: altas y asistencia',
    calendario: 'Calendario: crear, marcar y eliminar tareas',
    registro: 'Registro: escribir anotaciones',
    fotos: 'Fotografías: subir y quitar',
    areas: 'Categorías: crear, editar y eliminar',
    usuarios: 'Usuarios: crear y editar (no administradores)',
    respaldo: 'Respaldo: descargar toda la información',
  },
  PERMISOS_OPERADOR: ['cultivos', 'ganado', 'personal', 'calendario', 'registro', 'fotos'],
};
