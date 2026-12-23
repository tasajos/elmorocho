const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const e = process.env;
module.exports = {
  port: e.PORT || 4100,
  produccion: e.NODE_ENV === 'production',
  webDir: path.resolve(__dirname, '..', e.WEB_DIR || '../frontend/dist'),
  // Fotografías en Google Drive. Sin estos dos datos la subida de fotos queda desactivada.
  drive: { keyFile: e.GOOGLE_SERVICE_ACCOUNT_KEY_FILE || '', folderId: (e.GOOGLE_DRIVE_FOLDER_ID || '').replace(/^.*\/folders\/([^/?]+).*$/, '$1') },
  db: {
    host: e.DB_HOST || '127.0.0.1',
    port: Number(e.DB_PORT || 3306),
    user: e.DB_USER || 'root',
    password: e.DB_PASSWORD || '',
    database: e.DB_NAME || 'elmorocho',
  },
};
