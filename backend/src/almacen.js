// Fotografías en Google Drive, igual que en chakuyweb y micueva: una cuenta de servicio sube los archivos a
// una carpeta de la unidad compartida. Nunca se comparten públicamente: la API los descarga y los sirve
// ella misma, solo a quien tiene sesión.
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

const MB = 1024 * 1024;

function crearAlmacenDrive({ keyFile, folderId }) {
  if (!keyFile || !folderId) return null;
  let cliente;
  const drive = () => {
    if (!cliente) {
      const { drive: crearDrive, auth } = require('@googleapis/drive');
      const clave = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', keyFile), 'utf8'));
      cliente = crearDrive({ version: 'v3', auth: new auth.JWT({ email: clave.client_email, key: clave.private_key, scopes: ['https://www.googleapis.com/auth/drive'] }) });
    }
    return cliente;
  };
  return {
    async subir({ buffer, nombre, mime }) {
      const res = await drive().files.create({
        requestBody: { name: nombre, parents: [folderId] }, media: { mimeType: mime, body: Readable.from(buffer) }, fields: 'id', supportsAllDrives: true,
      });
      return res.data.id;
    },
    async bajar(id) {
      const res = await drive().files.get({ fileId: id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer' });
      return Buffer.from(res.data);
    },
    // A la papelera, no borrado definitivo: en una unidad compartida el "Gestor de contenido" no puede
    // eliminar del todo, y así queda la opción de recuperar la foto (Drive vacía la papelera a los 30 días).
    async quitar(id) {
      await drive().files.update({ fileId: id, supportsAllDrives: true, requestBody: { trashed: true } });
    },
  };
}

// Las fotos ya vistas quedan en memoria para no pedirlas a Drive cada vez.
function crearCache(maximo = 48 * MB) {
  const datos = new Map();
  let total = 0;
  return {
    get(id) {
      const v = datos.get(id);
      if (v) { datos.delete(id); datos.set(id, v); }
      return v;
    },
    set(id, buffer) {
      if (buffer.length > maximo / 4) return;
      datos.set(id, buffer);
      total += buffer.length;
      for (const [k, v] of datos) {
        if (total <= maximo) break;
        datos.delete(k);
        total -= v.length;
      }
    },
  };
}

// Se reconoce la imagen por sus primeros bytes, no por el nombre ni por lo que diga el navegador.
function tipoDeImagen(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

module.exports = { crearAlmacenDrive, crearCache, tipoDeImagen, MB };
