const config = require('./config');
const { crearPool } = require('./db');
const { crearApp } = require('./app');
const { crearAlmacenDrive } = require('./almacen');

const almacen = crearAlmacenDrive(config.drive);
if (!almacen) console.warn('Fotos desactivadas: faltan GOOGLE_SERVICE_ACCOUNT_KEY_FILE o GOOGLE_DRIVE_FOLDER_ID en .env.');
crearApp({ pool: crearPool(config.db), config, almacen }).listen(config.port, () => console.log(`API de El Morocho en http://localhost:${config.port}`));
