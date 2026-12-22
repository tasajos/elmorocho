import { useEffect, useRef } from 'react'
import { Sprout, Milk, Users, Wrench, X, Check } from 'lucide-react'
import { TIPOS } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'

const ICONOS_TIPO = { cultivo: Sprout, ganado: Milk, personal: Users, general: Wrench }

export function MarcaTipo({ tipo }) {
  const Icono = ICONOS_TIPO[tipo]
  return <span className={`marca-tipo t-${tipo}`} title={TIPOS[tipo]}><Icono size={18} aria-hidden="true" /></span>
}

export function Encabezado({ titulo, detalle, children }) {
  return (
    <header className="encabezado">
      <div><h1>{titulo}</h1><p>{detalle}</p></div>
      {children && <div className="acciones">{children}</div>}
    </header>
  )
}

// Panel que sale de la derecha en escritorio y desde abajo en el celular.
export function Panel({ titulo, alCerrar, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo.open) dialogo.showModal()
    return () => dialogo.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="panel"
      aria-label={titulo}
      onCancel={(e) => { e.preventDefault(); alCerrar() }}
      onClick={(e) => e.target === ref.current && alCerrar()}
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
  const { alternarTarea, persona } = useGranja()
  return (
    <li className={`tarea ${evento.hecho ? 'hecha' : ''}`}>
      <button
        type="button" role="checkbox" aria-checked={evento.hecho} className="casilla"
        aria-label={evento.titulo} onClick={() => alternarTarea(evento.id)}
      >
        <span>{evento.hecho && <Check size={18} strokeWidth={3} />}</span>
      </button>
      <div>
        <strong>{evento.titulo}</strong>
        <small>{evento.hora}{conResponsable && persona(evento.responsable) && `, ${persona(evento.responsable).nombre}`}</small>
      </div>
      <MarcaTipo tipo={evento.tipo} />
      {alEliminar && (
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
