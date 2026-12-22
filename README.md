# Granja El Morocho (prototipo)

Prototipo navegable del sistema de la granja, hecho con React + Vite. Usa datos de ejemplo
y guarda los cambios en el navegador (localStorage). Todavía no tiene backend.

## Cómo abrirlo

```
npm install
npm run dev
```

## Módulos

- Inicio: resumen del día, tareas, leche, alertas y próximas cosechas.
- Cultivos: mapa de parcelas, siembra, riego y cosecha.
- Ganado: fichas de cada animal, ordeño, peso, vacunas, salud y partos.
- Personal: asistencia del día, puestos y tareas de la semana.
- Calendario: vista mensual con todas las tareas.
- Registro: bitácora automática y anotaciones manuales.

## Estructura

- `src/datos/`: catálogos y datos de ejemplo (futuras tablas de MySQL).
- `src/estado/GranjaContext.jsx`: todas las acciones pasan por aquí. Es el punto donde
  se conectará la API de Node.js + Express.
- `src/paginas/` y `src/componentes/`: pantallas y piezas reutilizables.
- `src/estilos.css`: colores, tipografía y reglas responsive.

## Publicar en producción

Sitio: https://elmorocho.chakuy.online (mismo hosting cPanel que chakuyweb).

1. Una sola vez: copia `desplegar.env.example` como `desplegar.env` y complétalo con los datos de
   conexión de chakuyweb. Git ignora ese archivo.
2. `npm run desplegar` compila, sube por SSH, guarda la versión anterior en
   `~/elmorocho-respaldos` (las 5 últimas) y comprueba el sitio.

Los datos siguen guardándose en el navegador de cada persona: no se comparten entre equipos.
