# Granja El Morocho

Sistema web para administrar la granja: cultivos, ganado, personal, calendario y registro.

- Sitio: React + Vite (`src/`).
- API: Node.js + Express (`api/`), con acceso por usuario y contraseña.
- Datos: MySQL o MariaDB (`api/db/schema.sql`).

## Arranque en la computadora

```
npm install          # instala el sitio y la API
# Copia api/.env.example como api/.env y completa los datos de MySQL
npm run db:ejemplo   # crea la base y las tablas, y carga datos de ejemplo si está vacía
npm run crear-admin -- admin "Tu nombre"   # crea el administrador y muestra su contraseña
npm run dev          # sitio en http://localhost:5173 y API en http://localhost:4100
```

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la API y el sitio a la vez |
| `npm test` | Pruebas de la API, en una base aparte (`<DB_NAME>_test`) que se recrea cada vez |
| `npm run db:init` | Crea las tablas que falten, sin datos de ejemplo. No borra nada |
| `npm run crear-admin -- usuario "Nombre"` | Crea un administrador o le pone contraseña nueva |
| `npm run build` | Compila el sitio en `dist/` (la API lo sirve desde `WEB_DIR`) |

## Usuarios

- **Administrador:** hace todo y además tiene la sección «Administración»: crea usuarios, les cambia el rol, el nombre o la contraseña, les quita el acceso y descarga el respaldo.
- **Operador:** anota siembras, riegos, cosechas, ordeños, asistencia, tareas y registro.

«Mi cuenta» (botón con las iniciales, arriba a la derecha) solo tiene los datos de cada uno: nombre, contraseña y cerrar sesión.

Las contraseñas se guardan cifradas (scrypt) y tienen 8 caracteres como mínimo. La sesión dura 30 días en una cookie
que el navegador no deja leer a los scripts. Tras 20 intentos fallidos en 15 minutos, el acceso se bloquea un rato.
Si el administrador olvida su contraseña, `npm run crear-admin` le pone una nueva.

## Respaldo

En Administración, «Descargar respaldo» baja un archivo `.sql` con las tablas y todos los datos, incluidos los usuarios con sus
contraseñas cifradas (no las sesiones abiertas ni el historial de «Deshacer»). Para restaurarlo, impórtalo en una base vacía:
phpMyAdmin › Importar, o `mysql nombre_de_la_base < archivo.sql`.

## Cómo se guardan los datos

- Todas las acciones pasan por `POST /api/acciones/<nombre>` (`api/src/granja.js`): validan, cambian las tablas dentro de
  una transacción y dejan la anotación en el registro con el usuario que la hizo.
- La tabla `cambios` guarda las filas de antes y después. Con eso funciona «Deshacer», durante 10 minutos y solo si nadie
  cambió esos datos después.
- La leche del día y el gráfico salen de los ordeños anotados (`anotaciones_vaca`). La asistencia se guarda por día.
- Las fechas del servidor usan la hora de Bolivia.

## Estructura

- `src/estado/GranjaContext.jsx`: carga la granja y envía cada acción a la API.
- `src/paginas/` y `src/componentes/`: pantallas y piezas reutilizables. `src/estilos.css`: colores y reglas responsive.
- `src/datos/catalogos.js` y `api/src/catalogos.js`: cultivos, razas, puestos y estados. Deben coincidir.
- `api/src/app.js`: sesión, usuarios y rutas. `api/scripts/`: base de datos, datos de ejemplo y administrador.

## Producción

Sitio: https://elmorocho.chakuy.online (mismo hosting cPanel que chakuyweb). La app Node.js sirve la API y el sitio compilado.

`npm run desplegar` corre las pruebas, compila, sube por SSH, guarda la versión anterior en `~/elmorocho-app-respaldos`
(las 5 últimas), instala paquetes solo si cambió `api/package-lock.json`, crea las tablas nuevas, reinicia la app y comprueba
`/api/salud`. No toca el `.env` del servidor ni los datos.

Configuración, una sola vez: copia `desplegar.env.example` como `desplegar.env` con los datos de conexión de chakuyweb.

Instalación inicial en el hosting (ya hecha):

1. cPanel › MySQL: base y usuario `<cuenta>_elmorocho`, con todos los privilegios sobre esa base.
2. cPanel › Setup Node.js App: Node 22, raíz `elmorocho-app`, dominio `elmorocho.chakuy.online`, archivo de inicio `src/index.js`.
3. `~/elmorocho-app/.env` (chmod 600) con `NODE_ENV=production`, `DB_HOST=localhost`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`,
   `DB_NAME` y `WEB_DIR=web`.
4. `npm run desplegar`, y en el servidor, dentro de `~/elmorocho-app` y con el entorno de Node activado:
   `node scripts/crear-admin.js admin "Nombre"`. Para cargar los datos de ejemplo en una granja vacía: `npm run db:ejemplo`.
