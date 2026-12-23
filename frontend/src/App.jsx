import { useEffect, useState } from 'react'
import { CalendarDays, House, NotebookPen, ShieldCheck, Sprout, Users } from 'lucide-react'
import { useGranja } from './estado/GranjaContext.jsx'
import Inicio from './paginas/Inicio.jsx'
import Cultivos from './paginas/Cultivos.jsx'
import Ganado from './paginas/Ganado.jsx'
import Personal from './paginas/Personal.jsx'
import Calendario from './paginas/Calendario.jsx'
import Registro from './paginas/Registro.jsx'
import Acceso from './paginas/Acceso.jsx'
import Administracion from './paginas/Administracion.jsx'
import Cuenta, { iniciales } from './paginas/Cuenta.jsx'
import { Telon } from './componentes/Dibujos.jsx'

const IconoVaca = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 8C4.500 7.500 3.500 5.500 4 3.500 5 5 6.500 5.500 8.500 5.500h7c2 0 3.500-.5 4.500-2 .5 2-.5 4-3 4.500M7 8 2.500 9.500 7 12M17 8l4.500 1.500L17 12M7 8v5l1.500 4M17 8v5l-1.500 4M10 11h.01M14 11h.01" />
    <rect x="7.500" y="15" width="9" height="6" rx="3" /><path d="M10.500 18h.01M13.500 18h.01" />
  </svg>
)

const PAGINAS = [
  ['inicio', 'Inicio', House, Inicio],
  ['cultivos', 'Cultivos', Sprout, Cultivos],
  ['ganado', 'Ganado', IconoVaca, Ganado],
  ['personal', 'Personal', Users, Personal],
  ['calendario', 'Calendario', CalendarDays, Calendario],
  ['registro', 'Registro', NotebookPen, Registro],
]
// Foto de fondo de cada sección.
const FONDOS = { inicio: 'img/hero.jpg', cultivos: 'img/arado.jpg', ganado: 'img/vacas.jpg', personal: 'img/corral.jpg', calendario: 'img/aereo-laguna.jpg', registro: 'img/granero.jpg', admin: 'img/aereo-corral.jpg' }
// La ve quien gestiona usuarios o respaldos. La API vuelve a comprobar los permisos en cada pedido.
const ADMIN = ['admin', 'Admin', ShieldCheck, Administracion]

const paginaActual = (paginas) => {
  const id = location.hash.slice(1)
  return paginas.some(([p]) => p === id) ? id : paginas[0][0]
}

function Aviso() {
  const { aviso, cerrarAviso } = useGranja()
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(cerrarAviso, 6000)
    return () => clearTimeout(t)
  }, [aviso?.id])
  return (
    <div className="aviso-zona" role="status">
      {aviso && <div className={`aviso ${aviso.error ? 'con-error' : ''}`} key={aviso.id}><span>{aviso.mensaje}</span>{aviso.deshacer && <button type="button" onClick={aviso.deshacer}>Deshacer</button>}</div>}
    </div>
  )
}

export default function App() {
  const { fase, mensaje, reintentar } = useGranja()
  if (fase === 'cargando') return <p className="espera" role="status">Cargando la granja…</p>
  if (fase === 'error') return <div className="espera" role="alert"><p>{mensaje}</p><button type="button" className="boton principal" onClick={reintentar}>Reintentar</button></div>
  if (fase === 'acceso') return <Acceso />
  return <Sitio />
}

function Sitio() {
  const { usuario, puede } = useGranja()
  // Sin el permiso «granja» (el veterinario) solo existe Ganado: la API tampoco le envía lo demás.
  const visibles = puede('granja') ? PAGINAS : PAGINAS.filter(([id]) => id === 'ganado')
  const paginas = puede('usuarios') || puede('respaldo') ? [...visibles, ADMIN] : visibles
  const [hash, setHash] = useState(location.hash)
  const [cuenta, setCuenta] = useState(false)
  const [vistos, setVistos] = useState([])

  useEffect(() => {
    const alCambiar = () => { setHash(location.hash); window.scrollTo(0, 0) }
    addEventListener('hashchange', alCambiar)
    return () => removeEventListener('hashchange', alCambiar)
  }, [])

  const pagina = paginaActual(paginas, hash)
  const Contenido = paginas.find(([id]) => id === pagina)[3]
  const fondo = FONDOS[pagina]
  // Solo se cargan los fondos de las secciones que ya se abrieron.
  useEffect(() => setVistos((v) => (v.includes(fondo) ? v : [...v, fondo])), [fondo])
  return (
    <div className="marco">
      <Telon foto={fondo} fotos={vistos.includes(fondo) ? vistos : [...vistos, fondo]} />
      <header className="tope">
        <a className="marca" href={`#${paginas[0][0]}`}>
          <img className="marca-logo" src="icono-192.png" alt="" width="46" height="46" />
          <span>El Morocho</span>
        </a>
        <nav className="enlaces" aria-label="Principal">
          {paginas.map(([id, nombre, Icono]) => (
            <a key={id} href={`#${id}`} aria-current={pagina === id ? 'page' : undefined}><Icono size={22} /><span>{nombre}</span></a>
          ))}
        </nav>
        <div className="tope-fin">
          <button type="button" className="yo-boton" onClick={() => setCuenta(true)} title="Mi cuenta" aria-label={`Mi cuenta: ${usuario.nombre}, ${usuario.rolNombre}`}>
            <span className="yo-datos"><strong>{usuario.nombre}</strong><small>{usuario.rolNombre}</small></span>
            <span className="yo">{iniciales(usuario.nombre)}</span>
          </button>
        </div>
      </header>
      <main key={pagina}><Contenido /></main>
      {cuenta && <Cuenta alCerrar={() => setCuenta(false)} />}
      <Aviso />
    </div>
  )
}
