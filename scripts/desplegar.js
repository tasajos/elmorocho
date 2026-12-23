#!/usr/bin/env node
// Publica El Morocho en producción (hosting cPanel con Node.js), con el mismo esquema de chakuyweb:
//   npm run desplegar                 pruebas, build, empaqueta, sube por SSH, instala y reinicia
//   npm run desplegar -- --sin-build  reutiliza frontend/dist/ tal como está
//
// Lee la conexión de desplegar.env (fuera de git). Necesita ssh, scp y tar en el PATH.
// En el servidor:
//   - guarda la versión anterior en ~/<APP>-respaldos/<fecha> (conserva las 5 últimas),
//   - reemplaza src/, scripts/, db/ y web/ (no toca .env ni nada más),
//   - ejecuta npm install solo si cambió package-lock.json,
//   - ejecuta npm run db:init (crea tablas nuevas, no borra datos),
//   - reinicia la app (tmp/restart.txt) y comprueba /api/salud y que el sitio sea el nuevo.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(raiz, 'frontend', 'dist')
// Lo que se sube de backend/. En el servidor la app queda igual que siempre: src/, scripts/, db/ y web/.
const PARTES_API = ['src', 'scripts', 'db', 'package.json', 'package-lock.json']

function fallar(mensaje) {
  console.error(`\n✖ ${mensaje}`)
  process.exit(1)
}

function leerConfig() {
  const archivo = path.join(raiz, 'desplegar.env')
  if (!fs.existsSync(archivo)) fallar('Falta desplegar.env. Cópialo desde desplegar.env.example y complétalo.')
  const v = {}
  for (const linea of fs.readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)
    if (m) v[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  for (const n of ['DEPLOY_HOST', 'DEPLOY_USER', 'DEPLOY_APP_DIR', 'DEPLOY_VENV', 'DEPLOY_URL']) if (!v[n]) fallar(`Falta ${n} en desplegar.env.`)
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v.DEPLOY_APP_DIR)) fallar('DEPLOY_APP_DIR no es válido.')
  if (!/^[A-Za-z0-9._/~-]+$/.test(v.DEPLOY_VENV)) fallar('DEPLOY_VENV tiene caracteres no válidos.')
  const llave = (v.DEPLOY_KEY || '').replace(/^~(?=[\\/])/, os.homedir())
  if (llave && !fs.existsSync(llave)) fallar('No existe la llave SSH indicada en DEPLOY_KEY.')
  return { destino: `${v.DEPLOY_USER}@${v.DEPLOY_HOST}`, puerto: v.DEPLOY_PORT || '22', llave, carpeta: v.DEPLOY_APP_DIR, venv: v.DEPLOY_VENV, url: v.DEPLOY_URL.replace(/\/+$/, '') }
}

function ejecutar(comando, argumentos, opciones = {}) {
  const r = spawnSync(comando, argumentos, { stdio: 'inherit', ...opciones })
  if (r.error) fallar(`No se pudo ejecutar ${comando}: ${r.error.message}`)
  if (r.status !== 0) fallar(`${comando} terminó con código ${r.status}.`)
}

const config = leerConfig()
const ssh = (flagPuerto) => [flagPuerto, config.puerto, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', ...(config.llave ? ['-i', config.llave] : [])]

if (!process.argv.includes('--sin-build')) {
  console.log('> Pruebas de la API')
  ejecutar('npm test', [], { cwd: raiz, shell: true })
  console.log('\n> Compilando el sitio')
  ejecutar('npm run build', [], { cwd: raiz, shell: true })
}
if (!fs.existsSync(path.join(dist, 'index.html'))) fallar('No existe frontend/dist/index.html.')

console.log('\n> Empaquetando y subiendo')
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'elmorocho-deploy-'))
const paquete = path.join(temporal, 'paquete')
fs.mkdirSync(paquete)
for (const p of PARTES_API) fs.cpSync(path.join(raiz, 'backend', p), path.join(paquete, p), { recursive: true })
fs.cpSync(dist, path.join(paquete, 'web'), { recursive: true })
// tar de Windows no entiende rutas "C:\..." en -f; se ejecuta desde la carpeta temporal.
ejecutar('tar', ['-czf', 'paquete.tgz', '-C', 'paquete', '.'], { cwd: temporal })
ejecutar('scp', [...ssh('-P'), 'paquete.tgz', `${config.destino}:${config.carpeta}/.deploy.tgz`], { cwd: temporal })

console.log('\n> Instalando en el servidor')
const remoto = `set -e
cd ~/${config.carpeta}
[ -f .env ] || { echo "Falta .env en la app (ver README, Producción)"; exit 1; }
respaldos=~/${config.carpeta}-respaldos
fecha=$(date +%Y%m%d-%H%M%S)
if [ -e src ]; then
  mkdir -p "$respaldos/$fecha"
  for x in src scripts db web package.json package-lock.json; do if [ -e "$x" ]; then cp -a "$x" "$respaldos/$fecha/"; fi; done
  echo "  versión anterior guardada en $respaldos/$fecha"
fi
lock_antes=$(md5sum package-lock.json 2>/dev/null | cut -d" " -f1 || true)
rm -rf src scripts db web
tar -xzf .deploy.tgz && rm -f .deploy.tgz
chmod -R u+rwX,go+rX src scripts db web package.json package-lock.json
source ${config.venv}
if [ ! -e node_modules/express ] || [ "$lock_antes" != "$(md5sum package-lock.json | cut -d" " -f1)" ]; then
  echo "  package-lock.json cambió: npm install"
  npm install --omit=dev --no-audit --no-fund
fi
npm run db:init --silent
mkdir -p tmp && touch tmp/restart.txt
if [ -d "$respaldos" ]; then ls -1dt "$respaldos"/*/ | tail -n +6 | xargs -r rm -rf; fi
`
ejecutar('ssh', [...ssh('-p'), config.destino, 'bash -s'], { input: remoto, stdio: ['pipe', 'inherit', 'inherit'] })
fs.rmSync(temporal, { recursive: true, force: true })

console.log(`\n> Comprobando ${config.url}`)
const local = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
let estado = 'sin respuesta'
for (let i = 0; i < 15 && estado !== 'ok'; i += 1) {
  if (i) await new Promise((r) => setTimeout(r, 3000))
  try {
    const salud = await fetch(`${config.url}/api/salud`, { cache: 'no-store' })
    const cuerpo = await salud.text()
    const sitio = await fetch(`${config.url}/?v=${Date.now()}`, { cache: 'no-store' })
    if (!salud.ok || !cuerpo.includes('"ok":true')) estado = `/api/salud respondió ${salud.status}: ${cuerpo.slice(0, 150)}`
    else if ((await sitio.text()) !== local) estado = 'el sitio todavía no es la versión nueva'
    else estado = 'ok'
  } catch (e) {
    estado = e.message
  }
}
if (estado !== 'ok') fallar(`${config.url}: ${estado}`)
console.log(`\n✔ Publicado en ${config.url}`)
