import { urlFoto } from '../api.js'
import { CULTIVOS, FOTO_LIBRE } from '../datos/catalogos.js'

// Avatar con iniciales, coloreado según el puesto.
export function Retrato({ persona }) {
  if (persona.foto) return <img className="retrato" src={urlFoto(persona.foto)} alt="" loading="lazy" />
  const iniciales = persona.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
  return <span className={`retrato r-${persona.rol}`} aria-hidden="true">{iniciales}</span>
}

// Miniatura con la foto del cultivo (o de suelo si la parcela está libre).
export const IconoCultivo = ({ cultivo }) => (
  <img className="icono-cultivo" src={cultivo ? CULTIVOS[cultivo].foto : FOTO_LIBRE} alt="" loading="lazy" />
)

// Ficha con foto de fondo. Las fotos son de muestra y se reemplazan por las de la granja.
export function Foto({ src, alt = '', className = '', as: Etiqueta = 'div', children, ...resto }) {
  return (
    <Etiqueta className={`foto ${className}`} {...resto}>
      <img src={src} alt={alt} loading="lazy" />
      {children}
    </Etiqueta>
  )
}

// Telón de fondo: la foto ocupa toda la pantalla, detrás del contenido, y cambia con un fundido.
export function Telon({ foto, fotos = [foto], portada = false }) {
  return (
    <div className={`telon ${portada ? 'portada' : ''}`} aria-hidden="true">
      {fotos.map((f) => <img key={f} src={f} alt="" className={f === foto ? 'on' : ''} />)}
    </div>
  )
}
