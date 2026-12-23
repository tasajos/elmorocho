class HttpError extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}
const mal = (mensaje) => { throw new HttpError(400, mensaje); };

// Fecha y hora de Bolivia (UTC-4, sin horario de verano), sin depender de la zona del servidor.
const enBolivia = () => new Date(Date.now() - 4 * 3600 * 1000).toISOString();
const hoy = () => enBolivia().slice(0, 10);
const ahora = () => enBolivia().slice(11, 16);
const sumarDias = (t, n) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const numero = (n) => Number(n).toLocaleString('es', { maximumFractionDigits: 2 });

const texto = (v, nombre, max) => {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) mal(`Falta ${nombre}.`);
  if (t.length > max) mal(`${nombre} es demasiado largo (máximo ${max} caracteres).`);
  return t;
};
const opcion = (v, catalogo, nombre) => (typeof v === 'string' && Object.hasOwn(catalogo, v) ? v : mal(`${nombre} no es válido.`));
const fecha = (v, nombre) => {
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1950' && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
    && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  return ok ? v : mal(`${nombre} no es una fecha válida.`);
};
const hora = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : mal('La hora no es válida.'));
const cantidad = (v, nombre, max, decimales = 1) => {
  const n = Math.round(Number(v) * 10 ** decimales) / 10 ** decimales;
  if (!['string', 'number'].includes(typeof v) || !(n > 0) || n > max) mal(`${nombre} debe ser un número mayor que 0 y hasta ${numero(max)}.`);
  return n;
};

module.exports = { HttpError, mal, hoy, ahora, sumarDias, numero, texto, opcion, fecha, hora, cantidad };
