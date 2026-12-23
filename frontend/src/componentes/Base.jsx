import { useEffect, useRef, useState } from 'react'
import { Camera, Sprout, Milk, Tag, Trash2, Users, Wrench, X, Check } from 'lucide-react'
import { useGranja } from '../estado/GranjaContext.jsx'

const ICONOS_TIPO = { cultivo: Sprout, ganado: Milk, personal: Users, general: Wrench }

// Texto oscuro sobre colores claros y blanco sobre los oscuros.
const contraste = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#0e1f38' : '#ffffff'
}
// Color de una categoría, como variables CSS que usan .marca-tipo, .ficha-evento y .punto.
export const estiloArea = (a) => (a ? { '--a': a.color, '--at': contraste(a.color) } : undefined)

export function MarcaTipo({ tipo }) {
  const { area } = useGranja()
  const a = area(tipo)
  const Icono = ICONOS_TIPO[tipo] || Tag
  return <span className={`marca-tipo t-${tipo}`} style={estiloArea(a)} title={a?.nombre}><Icono size={18} aria-hidden="true" /></span>
}

export function SelectorArea({ id, name = 'tipo', defaultValue = 'general' }) {
  const { areas } = useGranja()
  return <select id={id} name={name} defaultValue={defaultValue}>{areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>
}

// Botones para poner o quitar la foto propia de un animal, una parcela o una persona. Va a Google Drive.
export function CambiarFoto({ tabla, id, tiene }) {
  const { puede, fotosActivas, subirFoto, quitarFoto } = useGranja()
  const [subiendo, setSubiendo] = useState(false)
  if (!puede('fotos') || !fotosActivas) return null
  const elegir = async (e) => {
    const [archivo] = e.target.files
    e.target.value = ''
    if (!archivo) return
    setSubiendo(true)
    await subirFoto(tabla, id, archivo)
    setSubiendo(false)
  }
  return (
    <div className="acciones fotos-acciones">
      <label className={`boton chico ${subiendo ? 'ocupado' : ''}`}>
        <Camera size={16} />{subiendo ? 'Subiendo…' : tiene ? 'Cambiar foto' : 'Subir foto'}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="oculto" onChange={elegir} disabled={subiendo} />
      </label>
      {tiene && !subiendo && <button type="button" className="boton chico" onClick={() => quitarFoto(tabla, id)}><Trash2 size={16} />Quitar foto</button>}
    </div>
  )
}

export function Encabezado({ titulo, detalle, children }) {
  return (
    <header className="encabezado">
      <div><h1>{titulo}</h1><p>{detalle}</p></div>
      {children && <div className="acciones">{children}</div>}
    </header>
  )
}

// Ventana centrada. Se cierra con la X o con Esc, no al tocar fuera: así no se pierde lo escrito por accidente.
export function Panel({ titulo, alCerrar, clase = '', children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo.open) dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`panel ${clase}`}
      aria-label={titulo}
      onCancel={(e) => { e.preventDefault(); alCerrar() }}
    >
      <div className="panel-cuerpo">
        <div className="panel-titulo">
          <h2>{titulo}</h2>
          <button type="button" className="redondo" onClick={alCerrar} aria-label="Cerrar"><X size={22} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Campo({ etiqueta, children }) {
  return <label className="campo"><span>{etiqueta}</span>{children}</label>
}

export function Filtros({ opciones, valor, alCambiar, etiqueta }) {
  return (
    <div className="filtros" role="group" aria-label={etiqueta}>
      {opciones.map(([id, texto, cantidad]) => (
        <button key={id} type="button" aria-pressed={valor === id} onClick={() => alCambiar(id)}>
          {texto}{cantidad != null && <small>{cantidad}</small>}
        </button>
      ))}
    </div>
  )
}

export function SelectorPersona({ id, name = 'responsable', defaultValue }) {
  const { personal } = useGranja()
  return (
    <select id={id} name={name} defaultValue={defaultValue}>
      {personal.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      <option value="">Sin asignar</option>
    </select>
  )
}

export function Tarea({ evento, conResponsable = true, alEliminar }) {
  const { alternarTarea, persona, puede } = useGranja()
  const edita = puede('calendario')
  return (
    <li className={`tarea ${evento.hecho ? 'hecha' : ''}`}>
      <button
        type="button" role="checkbox" aria-checked={evento.hecho} className="casilla"
        aria-label={evento.titulo} disabled={!edita} onClick={() => alternarTarea(evento.id)}
      >
        <span>{evento.hecho && <Check size={18} strokeWidth={3} />}</span>
      </button>
      <div>
        <strong>{evento.titulo}</strong>
        <small>{evento.hora}{conResponsable && persona(evento.responsable) && `, ${persona(evento.responsable).nombre}`}</small>
      </div>
      <MarcaTipo tipo={evento.tipo} />
      {alEliminar && edita && (
        <button type="button" className="redondo" onClick={() => alEliminar(evento.id)} aria-label={`Eliminar ${evento.titulo}`}><X size={18} /></button>
      )}
    </li>
  )
}

export const leerFormulario = (e) => {
  e.preventDefault()
  return Object.fromEntries(
    [...new FormData(e.currentTarget)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]),
  )
}
