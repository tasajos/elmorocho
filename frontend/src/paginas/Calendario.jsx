import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useGranja } from '../estado/GranjaContext.jsx'
import { aFecha, aTexto, diaSemana, fechaLarga, hoy, lunesDe, mesYAnio, sumarDias } from '../estado/fechas.js'
import { Encabezado, estiloArea, Filtros, Tarea } from '../componentes/Base.jsx'
import FormularioEvento from '../componentes/FormularioEvento.jsx'

const moverMes = (t, n) => {
  const d = aFecha(t)
  return aTexto(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

export default function Calendario() {
  const { eventos, eliminarEvento, areas, area, puede } = useGranja()
  const edita = puede('calendario')
  const [mes, setMes] = useState(moverMes(hoy(), 0))
  const [dia, setDia] = useState(hoy())
  const [tipo, setTipo] = useState('todo')
  const [nueva, setNueva] = useState(false)

  const inicio = lunesDe(mes)
  const ultimo = sumarDias(moverMes(mes, 1), -1)
  const dias = []
  for (let d = inicio; d <= ultimo || dias.length % 7; d = sumarDias(d, 1)) dias.push(d)
  const de = (d) => eventos.filter((e) => e.fecha === d && (tipo === 'todo' || e.tipo === tipo)).sort((a, b) => a.hora.localeCompare(b.hora))
  const cambiarMes = (n) => { const m = moverMes(mes, n); setMes(m); setDia(m === moverMes(hoy(), 0) ? hoy() : m) }
  const delDia = de(dia)

  return (
    <div className="pagina">
      <Encabezado titulo="Calendario" detalle="Siembras, cosechas, ganado y equipo en un solo lugar.">
        {edita && <button type="button" className="boton principal" onClick={() => setNueva(true)}><Plus size={20} />Nueva tarea</button>}
      </Encabezado>
      <div className="herramientas">
        <div className="mes">
          <button type="button" className="redondo" onClick={() => cambiarMes(-1)} aria-label="Mes anterior"><ChevronLeft /></button>
          <h2 aria-live="polite">{mesYAnio(mes)}</h2>
          <button type="button" className="redondo" onClick={() => cambiarMes(1)} aria-label="Mes siguiente"><ChevronRight /></button>
          <button type="button" className="boton" onClick={() => { setMes(moverMes(hoy(), 0)); setDia(hoy()) }}>Hoy</button>
        </div>
        <Filtros etiqueta="Categoría" valor={tipo} alCambiar={setTipo} opciones={[['todo', 'Todo'], ...areas.map((a) => [a.id, a.nombre])]} />
      </div>
      <div className="calendario">
        <div className="cuadricula">
          {dias.slice(0, 7).map((d) => <span key={d} className="dia-nombre">{diaSemana(d)}</span>)}
          {dias.map((d) => {
            const lista = de(d)
            return (
              <button key={d} type="button" aria-pressed={dia === d} aria-current={d === hoy() ? 'date' : undefined}
                aria-label={`${fechaLarga(d)}, ${lista.length} tareas`}
                className={`dia ${d.slice(0, 7) !== mes.slice(0, 7) ? 'fuera' : ''}`} onClick={() => setDia(d)}>
                <b>{Number(d.slice(8))}</b>
                {lista.slice(0, 2).map((e) => <span key={e.id} className={`ficha-evento t-${e.tipo} ${e.hecho ? 'hecho' : ''}`} style={estiloArea(area(e.tipo))}>{e.titulo}</span>)}
                {lista.length > 2 && <small>{lista.length - 2} más</small>}
              </button>
            )
          })}
        </div>
        <section className="bloque del-dia">
          <h2>{fechaLarga(dia)}</h2>
          {delDia.length ? <ul className="lista">{delDia.map((e) => <Tarea key={e.id} evento={e} alEliminar={eliminarEvento} />)}</ul> : <p className="vacio">Nada programado este día.</p>}
          {edita && <button type="button" className="boton" onClick={() => setNueva(true)}><Plus size={20} />Agregar este día</button>}
        </section>
      </div>
      {nueva && <FormularioEvento fecha={dia} alCerrar={() => setNueva(false)} />}
    </div>
  )
}
