const config = require('./config');
const { crearPool } = require('./db');
const { crearApp } = require('./app');

crearApp({ pool: crearPool(config.db), config }).listen(config.port, () => console.log(`API de El Morocho en http://localhost:${config.port}`));
