#!/usr/bin/env node
// Publica El Morocho en producción (hosting cPanel), con el mismo esquema de chakuyweb:
//   npm run desplegar                 compila, empaqueta, sube por SSH y comprueba el sitio
//   npm run desplegar -- --sin-build  reutiliza dist/ tal como está
//
// Lee la conexión de desplegar.env (fuera de git). Necesita ssh, scp y tar en el PATH.
// Por ahora es un sitio estático: solo reemplaza index.html, assets/ e img/ en la carpeta
// del subdominio, y guarda antes la versión anterior en ~/elmorocho-respaldos (las 5 últimas).
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Este script publica solo archivos estáticos. Desde que el sitio necesita la API (api/),
// publicar así dejaría producción sin poder iniciar sesión: falta adaptarlo a la app Node.js.
console.error('Publicación en pausa: falta instalar la API y la base MySQL en el hosting.')
process.exit(1)

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(raiz, 'dist')
const PARTES = ['index.html', 'assets', 'img']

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
  for (const n of ['DEPLOY_HOST', 'DEPLOY_USER', 'DEPLOY_WEB_DIR', 'DEPLOY_URL']) if (!v[n]) fallar(`Falta ${n} en desplegar.env.`)
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v.DEPLOY_WEB_DIR)) fallar('DEPLOY_WEB_DIR no es válido.')
  const llave = (v.DEPLOY_KEY || '').replace(/^~(?=[\\/])/, os.homedir())
  if (llave && !fs.existsSync(llave)) fallar('No existe la llave SSH indicada en DEPLOY_KEY.')
  return { destino: `${v.DEPLOY_USER}@${v.DEPLOY_HOST}`, puerto: v.DEPLOY_PORT || '22', llave, carpeta: v.DEPLOY_WEB_DIR, url: v.DEPLOY_URL.replace(/\/+$/, '') }
}

function ejecutar(comando, argumentos, opciones = {}) {
  const r = spawnSync(comando, argumentos, { stdio: 'inherit', ...opciones })
  if (r.error) fallar(`No se pudo ejecutar ${comando}: ${r.error.message}`)
  if (r.status !== 0) fallar(`${comando} terminó con código ${r.status}.`)
}

const config = leerConfig()
const ssh = (flagPuerto) => [flagPuerto, config.puerto, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', ...(config.llave ? ['-i', config.llave] : [])]

if (!process.argv.includes('--sin-build')) {
  console.log('> Compilando')
  ejecutar('npm run build', [], { cwd: raiz, shell: true })
}
for (const p of PARTES) if (!fs.existsSync(path.join(dist, p))) fallar(`No existe dist/${p}.`)

console.log('\n> Empaquetando y subiendo')
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'elmorocho-deploy-'))
fs.cpSync(dist, path.join(temporal, 'sitio'), { recursive: true })
// tar de Windows no entiende rutas "C:\..." en -f; se ejecuta desde la carpeta temporal.
ejecutar('tar', ['-czf', 'sitio.tgz', '-C', 'sitio', ...PARTES], { cwd: temporal })
ejecutar('scp', [...ssh('-P'), 'sitio.tgz', `${config.destino}:.elmorocho-deploy.tgz`], { cwd: temporal })

console.log('\n> Instalando en el servidor')
const remoto = `set -e
web="$HOME/${config.carpeta}"
paquete="$HOME/.elmorocho-deploy.tgz"
respaldos="$HOME/elmorocho-respaldos"
[ -d "$web" ] || { echo "No existe la carpeta del subdominio"; exit 1; }
nuevo=$(mktemp -d "$HOME/.elmorocho-nuevo.XXXXXX")
trap 'rm -rf "$nuevo" "$paquete"' EXIT
tar -xzf "$paquete" -C "$nuevo"
chmod -R u+rwX,go+rX "$nuevo"
if [ -e "$web/index.html" ]; then
  copia="$respaldos/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$copia"
  for x in ${PARTES.join(' ')}; do if [ -e "$web/$x" ]; then cp -a "$web/$x" "$copia/"; fi; done
  ls -1dt "$respaldos"/*/ | tail -n +6 | xargs -r rm -rf
  echo "  versión anterior guardada en $copia"
fi
for x in ${PARTES.join(' ')}; do rm -rf "$web/$x"; mv "$nuevo/$x" "$web/$x"; done
echo "  archivos instalados"
`
ejecutar('ssh', [...ssh('-p'), config.destino, 'bash -s'], { input: remoto, stdio: ['pipe', 'inherit', 'inherit'] })
fs.rmSync(temporal, { recursive: true, force: true })

console.log(`\n> Comprobando ${config.url}`)
const local = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
let igual = false
for (let i = 0; i < 10 && !igual; i += 1) {
  if (i) await new Promise((r) => setTimeout(r, 3000))
  try {
    const res = await fetch(`${config.url}/?v=${Date.now()}`, { cache: 'no-store' })
    igual = res.ok && (await res.text()) === local
  } catch { /* se reintenta */ }
}
if (!igual) fallar(`${config.url} no muestra la versión nueva.`)
console.log(`\n✔ Publicado en ${config.url}`)
