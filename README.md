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

- **Administrador:** hace todo y además crea usuarios, les cambia la contraseña y les quita el acceso (botón con sus iniciales, arriba a la derecha).
- **Operador:** anota siembras, riegos, cosechas, ordeños, asistencia, tareas y registro.

Las contraseñas se guardan cifradas (scrypt) y tienen 8 caracteres como mínimo. La sesión dura 30 días en una cookie
que el navegador no deja leer a los scripts. Tras 20 intentos fallidos en 15 minutos, el acceso se bloquea un rato.
Si el administrador olvida su contraseña, `npm run crear-admin` le pone una nueva.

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

https://elmorocho.chakuy.online muestra todavía el prototipo sin base de datos. Para publicar esta versión falta crear en
el hosting la base MySQL y la app Node.js, y adaptar `scripts/desplegar.js`, que por eso está en pausa.
