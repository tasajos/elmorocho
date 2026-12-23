const crypto = require('crypto');
const { promisify } = require('util');
const { mal } = require('./util');
const scrypt = promisify(crypto.scrypt);

const N = 32768;
const opciones = (n) => ({ N: n, r: 8, p: 1, maxmem: 128 * n * 8 * 2 });

async function cifrar(clave) {
  const sal = crypto.randomBytes(16);
  const h = await scrypt(clave, sal, 32, opciones(N));
  return `scrypt$${N}$${sal.toString('base64')}$${h.toString('base64')}`;
}
async function comprobar(clave, guardada) {
  const [, n, sal, h] = guardada.split('$');
  const esperado = Buffer.from(h, 'base64');
  return crypto.timingSafeEqual(await scrypt(clave, Buffer.from(sal, 'base64'), 32, opciones(Number(n))), esperado);
}
const validar = (clave) => (typeof clave === 'string' && clave.length >= 8 && clave.length <= 200 ? clave : mal('La contraseña debe tener al menos 8 caracteres.'));
const validarUsuario = (u) => {
  const t = typeof u === 'string' ? u.trim().toLowerCase() : '';
  // Puede ser un nombre corto (teresa.mamani) o un correo.
  return /^[a-z0-9._@-]{3,40}$/.test(t) ? t : mal('El usuario debe tener de 3 a 40 letras, números, punto, guion o arroba, sin espacios ni tildes.');
};
const generar = () => crypto.randomBytes(12).toString('base64url');

module.exports = { cifrar, comprobar, validar, validarUsuario, generar };
