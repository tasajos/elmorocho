import { useEffect, useState } from 'react'
import { Droplets, HeartPulse, Plus } from 'lucide-react'
import { CULTIVOS } from '../datos/catalogos.js'
import { litrosDeHoy, useGranja } from '../estado/GranjaContext.jsx'
import { diasEntre, fechaLarga, hoy, relativa } from '../estado/fechas.js'
import { MarcaTipo, Tarea } from '../componentes/Base.jsx'
import { Foto, Telon } from '../componentes/Dibujos.jsx'
import FormularioEvento from '../componentes/FormularioEvento.jsx'
import GraficoLeche from '../componentes/GraficoLeche.jsx'

const saludo = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

const mayuscula = (t) => t[0].toUpperCase() + t.slice(1)
const horaActual = () => new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false })

function Reloj() {
  const [hora, setHora] = useState(horaActual)
  useEffect(() => {
    const t = setInterval(() => setHora(horaActual()), 15000)
    return () => clearInterval(t)
  }, [])
  return <time className="reloj">{hora}</time>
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

  // Escenas de la portada: lo de hoy, el ganado y la próxima cosecha. Rotan solas y se eligen abajo.
  const litros = litrosDeHoy(vacas)
  const sinOrdenar = vacas.filter((v) => v.estado === 'ordeno' && v.litrosHoy == null).length
  const proxima = cosechas[0]
  const escenas = [
    { id: 'hoy', nombre: 'Hoy', foto: 'img/hero.jpg', titular,
      resumen: seca ? `${seca.nombre} lleva ${diasEntre(seca.riego, dia)} días sin agua` : pendientes ? `${pendientes} por hacer` : 'Sin pendientes' },
    vacas.length > 0 && { id: 'ganado', nombre: 'Ganado', foto: 'img/vacas.jpg', enlace: ['#ganado', 'Ver ganado'],
      titular: sinOrdenar ? `${sinOrdenar === 1 ? 'Falta 1 vaca' : `Faltan ${sinOrdenar} vacas`} por ordeñar.` : `${litros} litros ordeñados hoy.`,
      resumen: `${litros} litros hoy, ${vacas.length} animales` },
    proxima && { id: 'cosecha', nombre: 'Cosecha', foto: CULTIVOS[proxima.cultivo].foto, enlace: ['#cultivos', 'Ver cultivos'],
      titular: `${CULTIVOS[proxima.cultivo].nombre} de ${proxima.nombre}: cosecha ${relativa(proxima.cosecha)}.`,
      resumen: `${sembradas.length} de ${parcelas.length} parcelas sembradas` },
  ].filter(Boolean)
  const [n, setN] = useState(0)
  const [vuelta, setVuelta] = useState(0)
  const escena = escenas[Math.min(n, escenas.length - 1)]
  useEffect(() => {
    if (escenas.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setN((i) => (i + 1) % escenas.length), 7000)
    return () => clearInterval(t)
  }, [escenas.length, vuelta])

  return (
    <div className="pagina">
      <Telon portada foto={escena.foto} fotos={escenas.map((e) => e.foto)} />
      <section className="cine">
        <div className="cine-centro">
          <div className="cine-lema">
            <p>{saludo()}. {mayuscula(fechaLarga(dia))}</p>
            <h1 key={escena.id}>{escena.titular}</h1>
            <div className="acciones">
              {escena.enlace ? <a className="boton amarillo" href={escena.enlace[0]}>{escena.enlace[1]}</a>
                : seca && puede('cultivos') ? <button type="button" className="boton amarillo" onClick={() => regar(seca.id)}><Droplets size={20} />Ya se regó</button> : null}
              {puede('calendario') && <button type="button" className={`boton ${escena.enlace || (seca && puede('cultivos')) ? '' : 'amarillo'}`} onClick={() => setNueva(true)}><Plus size={20} />Nueva tarea</button>}
            </div>
          </div>
          <section className="ficha cine-tareas">
            <div className="bloque-titulo"><h2>Tareas de hoy</h2><Reloj /></div>
            {tareas.length ? <ul className="lista">{tareas.map((t) => <Tarea key={t.id} evento={t} />)}</ul> : <p className="vacio">No hay tareas para hoy.</p>}
            <a className="enlace" href="#calendario">Ver calendario</a>
          </section>
        </div>
        {escenas.length > 1 && (
          <div className="cine-tira" role="group" aria-label="Escenas de la portada">
            {escenas.map((e, i) => (
              <button key={e.id} type="button" aria-pressed={e === escena} onClick={() => { setN(i); setVuelta((v) => v + 1) }}>
                <b>{e.nombre}</b><small>{e.resumen}</small>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="mosaico inicio">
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
