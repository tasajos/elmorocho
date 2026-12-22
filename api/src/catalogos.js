// Claves válidas y nombres. Deben coincidir con src/datos/catalogos.js del sitio.
module.exports = {
  CULTIVOS: { maiz: 'maíz', papa: 'papa', trigo: 'trigo', tomate: 'tomate', cebolla: 'cebolla', alfalfa: 'alfalfa' },
  PUESTOS: { capataz: 'Capataz', vaquero: 'Vaquero', peon: 'Peón', ordenador: 'Ordeñador', tractorista: 'Tractorista', veterinario: 'Veterinario' },
  ASISTENCIA: { presente: 'presente', permiso: 'permiso', falta: 'falta' },
  RAZAS: { holstein: 'Holstein', jersey: 'Jersey', pardo: 'Pardo suizo', criolla: 'Criolla' },
  ESTADOS_VACA: { ordeno: 'en ordeño', prenada: 'preñada', seca: 'seca', ternera: 'ternera', tratamiento: 'en tratamiento' },
  ANOTACIONES: { ordeno: 'Ordeño', peso: 'Peso', vacuna: 'Vacuna', salud: 'Salud', parto: 'Parto' },
  TIPOS: { cultivo: 'Cultivos', ganado: 'Ganado', personal: 'Personal', general: 'General' },
  ROLES_USUARIO: { admin: 'Administrador', operador: 'Operador' },
};
