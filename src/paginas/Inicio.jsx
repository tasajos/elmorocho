import { useState } from 'react'
import { Droplets, HeartPulse, Plus } from 'lucide-react'
import { CULTIVOS } from '../datos/catalogos.js'
import { litrosDeHoy, useGranja } from '../estado/GranjaContext.jsx'
import { diasEntre, fechaLarga, hoy, relativa } from '../estado/fechas.js'
import { MarcaTipo, Tarea } from '../componentes/Base.jsx'
import { Foto } from '../componentes/Dibujos.jsx'
import FormularioEvento from '../componentes/FormularioEvento.jsx'
import GraficoLeche from '../componentes/GraficoLeche.jsx'

const saludo = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

export default function Inicio() {
  const { eventos, personal, parcelas, vacas, regar, puede } = useGranja()
  const [nueva, setNueva] = useState(false)
  const dia = hoy()
  const tareas = eventos.filter((e) => e.fecha === dia).sort((a, b) => a.hora.localeCompare(b.hora))
  const pendientes = tareas.filter((t) => !t.hecho).length
  const presentes = personal.filter((p) => p.asistencia === 'presente').length
  const permisos = personal.filter((p) => p.asistencia === 'permiso').length
  const sembradas = parcelas.filter((p) => p.cultivo)
  const seca = sembradas.filter((p) => diasEntre(p.riego, dia) >= 4).sort((a, b) => a.riego.localeCompare(b.riego))[0]
  const enferma = vacas.find((v) => v.estado === 'tratamiento')
  const cosechas = [...sembradas].sort((a, b) => a.cosecha.localeCompare(b.cosecha)).slice(0, 4)
  const proximos = eventos.filter((e) => e.fecha > dia && !e.hecho)
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 3)
  const titular = seca ? `Hoy toca regar ${seca.nombre}.`
    : pendientes ? `${pendientes === 1 ? 'Queda 1 tarea' : `Quedan ${pendientes} tareas`} por hacer.` : 'Todo al día en la granja.'

  return (
    <div className="pagina">
      <div className="mosaico inicio">
        <Foto src="img/hero.jpg" alt="Campo de cultivo al atardecer" className="m-hero">
          <p className="fecha">{fechaLarga(dia)}</p>
          <h1>{saludo()}. {titular}</h1>
          {puede('calendario') && <button type="button" className="boton amarillo" onClick={() => setNueva(true)}><Plus size={20} />Nueva tarea</button>}
        </Foto>

        <GraficoLeche />

        {seca ? (
          <section className="ficha m-alerta">
            <span className="chip"><Droplets size={16} />Riego atrasado</span>
            <p>{seca.nombre} lleva {diasEntre(seca.riego, dia)} días sin agua</p>
            {puede('cultivos') ? <button type="button" className="boton blanco" onClick={() => regar(seca.id)}>Ya se regó</button> : <a className="boton blanco" href="#cultivos">Ver cultivos</a>}
          </section>
        ) : enferma ? (
          <section className="ficha m-alerta">
            <span className="chip"><HeartPulse size={16} />Salud</span>
            <p>{enferma.nombre} sigue en tratamiento</p>
            <a className="boton blanco" href="#ganado">Ver ganado</a>
          </section>
        ) : (
          <section className="ficha m-alerta tranquilo"><span className="chip">Sin alertas</span><p>Riegos y salud del ganado al día</p></section>
        )}

        <a className="ficha m-personal" href="#personal">
          <span>Personal presente</span>
          <b className="cifra">{presentes} <small>de {personal.length}</small></b>
        </a>

        <section className="ficha m-tareas">
          <div className="bloque-titulo"><h2>Tareas de hoy</h2><a className="enlace" href="#calendario">Ver calendario</a></div>
          {tareas.length ? <ul className="lista">{tareas.map((t) => <Tarea key={t.id} evento={t} />)}</ul> : <p className="vacio">No hay tareas para hoy.</p>}
        </section>

        <Foto as="a" href="#ganado" src="img/vacas.jpg" alt="Vacas en el potrero" className="m-dato">
          <span className="chip">Ganado</span>
          <b className="cifra">{vacas.length} <small>animales</small></b>
        </Foto>
        <Foto as="a" href="#personal" src="img/equipo.jpg" alt="Trabajadores en el campo" className="m-dato">
          <span className="chip amarillo">Equipo en campo</span>
          <b className="frase">{permisos} con permiso, {personal.length - presentes - permisos} sin asistir</b>
        </Foto>

        {cosechas.map((p) => {
          const avance = Math.min(100, Math.max(0, (diasEntre(p.siembra, dia) / Math.max(1, diasEntre(p.siembra, p.cosecha))) * 100))
          const faltan = diasEntre(dia, p.cosecha)
          return (
            <Foto key={p.id} as="a" href="#cultivos" src={CULTIVOS[p.cultivo].foto} className="m-cultivo">
              <span className={`chip ${faltan < 15 ? 'amarillo' : ''}`}><span className="solo-ancho">Cosecha</span>{relativa(p.cosecha)}</span>
              <div><h3>{CULTIVOS[p.cultivo].nombre}</h3><p>{p.nombre}, {Math.round(avance)}%</p><span className="avance"><i style={{ width: `${avance}%` }} /></span></div>
            </Foto>
          )
        })}

        <section className="ficha m-viene">
          <h2>Lo que viene</h2>
          <ul className="lista">
            {proximos.map((e) => (
              <li key={e.id} className="fila"><MarcaTipo tipo={e.tipo} /><div><strong>{e.titulo}</strong><small>{relativa(e.fecha)}, {e.hora}</small></div></li>
            ))}
          </ul>
          {!proximos.length && <p className="vacio">Nada programado para los próximos días.</p>}
        </section>
        <a className="ficha m-parcelas" href="#cultivos">
          <span>Parcelas sembradas</span>
          <b className="cifra">{sembradas.length} <small>de {parcelas.length}</small></b>
          <span>{litrosDeHoy(vacas)} litros de leche hoy</span>
        </a>
      </div>
      {nueva && <FormularioEvento alCerrar={() => setNueva(false)} />}
    </div>
  )
}
