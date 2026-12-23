import { useState } from 'react'
import { litrosDeHoy, useGranja } from '../estado/GranjaContext.jsx'
import { fechaLarga, fechaCorta, hoy } from '../estado/fechas.js'

export default function GraficoLeche() {
  const { produccion, vacas } = useGranja()
  const [activo, setActivo] = useState(null)
  const total = litrosDeHoy(vacas)
  const faltan = vacas.filter((v) => v.estado === 'ordeno' && v.litrosHoy == null).length
  const dias = [...produccion.slice(-13), { fecha: hoy(), litros: total }]
  const maximo = Math.max(...dias.map((d) => d.litros), 1)
  const visto = activo ?? dias.length - 1

  return (
    <section className="ficha leche">
      <span>Leche de hoy</span>
      <p className="cifra">{dias[visto].litros} <small>litros</small></p>
      <p>{activo == null
        ? (faltan ? `Hoy, faltan ${faltan} ${faltan === 1 ? 'vaca' : 'vacas'} por ordeñar` : 'Hoy, todas las vacas ordeñadas')
        : fechaLarga(dias[visto].fecha)}</p>
      <div className="barras" onPointerLeave={() => setActivo(null)}>
        {dias.map((d, i) => (
          <button
            key={d.fecha} type="button" className={i === dias.length - 1 ? 'hoy' : ''}
            aria-label={`${fechaLarga(d.fecha)}: ${d.litros} litros`}
            onPointerEnter={() => setActivo(i)} onFocus={() => setActivo(i)} onBlur={() => setActivo(null)}
          ><i style={{ height: `${(d.litros / maximo) * 100}%` }} /></button>
        ))}
      </div>
      <div className="eje"><span>{fechaCorta(dias[0].fecha)}</span><span>hoy</span></div>
    </section>
  )
}
