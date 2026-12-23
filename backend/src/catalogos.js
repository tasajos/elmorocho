// Claves válidas y nombres. Deben coincidir con src/datos/catalogos.js del sitio.
module.exports = {
  CULTIVOS: { maiz: 'maíz', papa: 'papa', trigo: 'trigo', tomate: 'tomate', cebolla: 'cebolla', alfalfa: 'alfalfa' },
  PUESTOS: { capataz: 'Capataz', vaquero: 'Vaquero', peon: 'Peón', ordenador: 'Ordeñador', tractorista: 'Tractorista', veterinario: 'Veterinario' },
  ASISTENCIA: { presente: 'presente', permiso: 'permiso', falta: 'falta' },
  // Razas y estados con los que arranca el sistema. Desde «Registrar animal» se agregan más.
  RAZAS_FIJAS: [['holstein', 'Holstein'], ['jersey', 'Jersey'], ['pardo', 'Pardo suizo'], ['criolla', 'Criolla']],
  ESTADOS_FIJOS: [['ordeno', 'En ordeño'], ['prenada', 'Preñada'], ['seca', 'Seca'], ['ternera', 'Ternera'], ['tratamiento', 'En tratamiento']],
  SALUD: { sana: 'Sana', observacion: 'En observación', tratamiento: 'En tratamiento' },
  ANOTACIONES: {
    ordeno: 'Ordeño', peso: 'Peso', vacuna: 'Vacuna', desparasitacion: 'Desparasitación', salud: 'Salud', tratamiento: 'Tratamiento',
    examen: 'Examen', celo: 'Celo', servicio: 'Inseminación o monta', prenez: 'Diagnóstico de preñez', parto: 'Parto',
  },
  // Días de gestación de una vaca, para proponer la fecha probable de parto.
  GESTACION: 283,
  // Áreas y roles que el sistema necesita siempre. El administrador puede crear más.
  AREAS_FIJAS: [['cultivo', 'Cultivos', '#ffc42e'], ['ganado', 'Ganado', '#dbe9fb'], ['personal', 'Personal', '#fde0cc'], ['general', 'General', '#eadcbd']],
  ROLES_FIJOS: [['admin', 'Administrador'], ['operador', 'Operador'], ['veterinario', 'Veterinario']],
  // Filas de la matriz de permisos, en el orden en que se muestran.
  PERMISOS: {
    granja: 'Ver toda la granja: inicio, cultivos, personal, calendario y registro. Sin esto solo ve Ganado',
    cultivos: 'Cultivos: parcelas, siembra, riego y cosecha',
    ganado: 'Ganado: altas, ordeño, peso, salud, estado, razas y estados nuevos',
    salud: 'Salud animal: vacunas, tratamientos, reproducción, peso y exámenes en el kardex',
    personal: 'Personal: altas y asistencia',
    calendario: 'Calendario: crear, marcar y eliminar tareas',
    registro: 'Registro: escribir anotaciones',
    fotos: 'Fotografías: subir y quitar',
    areas: 'Categorías: crear, editar y eliminar',
    usuarios: 'Usuarios: crear y editar (no administradores)',
    respaldo: 'Respaldo: descargar toda la información',
  },
  PERMISOS_OPERADOR: ['granja', 'cultivos', 'ganado', 'personal', 'calendario', 'registro', 'fotos'],
};
