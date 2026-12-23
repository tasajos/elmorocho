import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { ESTADOS_VACA, fotoVaca, RAZAS, TIPOS_ANOTACION_VACA } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { diasEntre, fechaCompleta, hoy } from '../estado/fechas.js'
import { CambiarFoto, Campo, Encabezado, Filtros, leerFormulario, Panel } from '../componentes/Base.jsx'
import { Foto } from '../componentes/Dibujos.jsx'

const edad = (nacimiento) => {
  const meses = Math.floor(diasEntre(nacimiento, hoy()) / 30.44)
  if (meses < 24) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`
  return `${Math.floor(meses / 12)} años`
}
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const PISTAS = {
  ordeno: ['Litros', { type: 'number', min: '0.1', max: '200', step: '0.1', inputMode: 'decimal' }],
  peso: ['Kilos', { type: 'number', min: '1', max: '3000', step: '0.1', inputMode: 'decimal' }],
  vacuna: ['Vacuna y dosis', { placeholder: 'Ej.: brucelosis, dosis única' }],
  salud: ['¿Qué observaste?', { placeholder: 'Ej.: cojea de la pata derecha' }],
  parto: ['Detalle del parto', { placeholder: 'Ej.: ternera sana, 34 kg' }],
}

function Ficha({ vaca, alCerrar }) {
  const { anotarVaca, cambiarEstadoVaca, puede } = useGranja()
  const edita = puede('ganado')
  const [tipo, setTipo] = useState(vaca.estado === 'ordeno' ? 'ordeno' : 'peso')
  const tipos = Object.entries(TIPOS_ANOTACION_VACA).filter(([k]) => k !== 'ordeno' || vaca.estado === 'ordeno')
  const actual = tipos.some(([k]) => k === tipo) ? tipo : 'peso'
  const [etiqueta, atributos] = PISTAS[actual]
  return (
    <Panel titulo={vaca.nombre} alCerrar={alCerrar}>
      <div className="ficha-vaca">
        <Foto src={fotoVaca(vaca)} className="ficha-foto"><span className={`chip e-${vaca.estado}`}>{ESTADOS_VACA[vaca.estado]}</span></Foto>
        <CambiarFoto tabla="vacas" id={vaca.id} tiene={Boolean(vaca.foto)} />
        <dl>
          <div><dt>Arete</dt><dd>{vaca.arete}</dd></div>
          <div><dt>Raza</dt><dd>{RAZAS[vaca.raza].nombre}</dd></div>
          <div><dt>Edad</dt><dd>{edad(vaca.nacimiento)}</dd></div>
          <div><dt>Peso</dt><dd>{vaca.peso.toLocaleString('es')} kg</dd></div>
        </dl>
      </div>
      <Campo etiqueta="Estado">
        <select id="va-estado" value={vaca.estado} disabled={!edita} onChange={(e) => cambiarEstadoVaca(vaca.id, e.target.value)}>
          {Object.entries(ESTADOS_VACA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </Campo>
      {edita && <>
        <h3>Anotar</h3>
        <Filtros etiqueta="Tipo de anotación" opciones={tipos} valor={actual} alCambiar={setTipo} />
        <form className="en-linea" onSubmit={(e) => { const form = e.currentTarget; anotarVaca(vaca.id, actual, leerFormulario(e).valor); form.reset() }}>
          <Campo etiqueta={etiqueta}><input key={actual} id={`va-${actual}`} name="valor" required pattern={atributos.type ? undefined : '.*\\S.*'} {...atributos} /></Campo>
          <button className="boton principal">Guardar</button>
        </form>
      </>}
      <h3>Historial</h3>
      <ol className="historial">
        {vaca.historial.slice(0, 40).map((h, i) => <li key={i}><strong>{TIPOS_ANOTACION_VACA[h.tipo]}</strong><time>{fechaCompleta(h.fecha)}</time><p>{h.detalle}</p></li>)}
        {!vaca.historial.length && <li><p>Sin anotaciones todavía.</p></li>}
      </ol>
    </Panel>
  )
}

function Alta({ alCerrar }) {
  const { agregarVaca, vacas } = useGranja()
  const [error, setError] = useState('')
  const guardar = (e) => {
    const d = leerFormulario(e)
    if (vacas.some((v) => v.arete === d.arete)) return setError(`El arete ${d.arete} ya existe. Usa otro número.`)
    agregarVaca({ ...d, peso: Number(d.peso) })
    alCerrar()
  }
  return (
    <Panel titulo="Registrar animal" alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        <div className="dos">
          <Campo etiqueta="Nombre"><input id="al-nombre" name="nombre" required pattern=".*\S.*" /></Campo>
          <Campo etiqueta="Número de arete"><input id="al-arete" name="arete" required pattern=".*\S.*" inputMode="numeric" onChange={() => setError('')} /></Campo>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <Campo etiqueta="Raza"><select id="al-raza" name="raza">{Object.entries(RAZAS).map(([k, r]) => <option key={k} value={k}>{r.nombre}</option>)}</select></Campo>
        <Campo etiqueta="Estado"><select id="al-estado" name="estado">{Object.entries(ESTADOS_VACA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        <div className="dos">
          <Campo etiqueta="Nacimiento"><input id="al-nac" type="date" name="nacimiento" max={hoy()} required /></Campo>
          <Campo etiqueta="Peso (kg)"><input id="al-peso" type="number" name="peso" min="1" max="3000" step="0.1" required inputMode="decimal" /></Campo>
        </div>
        <button className="boton principal">Registrar</button>
      </form>
    </Panel>
  )
}

export default function Ganado() {
  const { vacas, puede } = useGranja()
  const [filtro, setFiltro] = useState('todas')
  const [busca, setBusca] = useState('')
  const [abierta, setAbierta] = useState(null)
  const [alta, setAlta] = useState(false)
  const porOrdenar = vacas.filter((v) => v.estado === 'ordeno' && v.litrosHoy == null).length
  const visibles = vacas.filter((v) => (filtro === 'todas' || v.estado === filtro) && sinTildes(`${v.nombre} ${v.arete}`).includes(sinTildes(busca.trim())))
  const vaca = vacas.find((v) => v.id === abierta)

  return (
    <div className="pagina">
      <Encabezado titulo="Ganado" detalle={`${vacas.length} animales. ${porOrdenar ? `Faltan ${porOrdenar} por ordeñar hoy.` : 'El ordeño de hoy está completo.'}`}>
        {puede('ganado') && <button type="button" className="boton principal" onClick={() => setAlta(true)}><Plus size={20} />Registrar animal</button>}
      </Encabezado>
      <div className="herramientas">
        <label className="buscador"><Search size={20} aria-hidden="true" /><input id="buscar-vaca" type="search" placeholder="Buscar nombre o arete" aria-label="Buscar nombre o arete" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <Filtros etiqueta="Estado" valor={filtro} alCambiar={setFiltro} opciones={[
          ['todas', 'Todas', vacas.length],
          ...Object.entries(ESTADOS_VACA).map(([k, n]) => [k, n, vacas.filter((v) => v.estado === k).length]),
        ]} />
      </div>
      <div className="vacas">
        {visibles.map((v) => (
          <Foto key={v.id} as="button" type="button" src={fotoVaca(v)} className="vaca" onClick={() => setAbierta(v.id)}>
            <span className={`chip e-${v.estado}`}>{v.estado === 'ordeno' && v.litrosHoy == null ? 'Por ordeñar' : ESTADOS_VACA[v.estado]}</span>
            <span className="vaca-pie">
              <strong>{v.nombre}</strong>
              <small>Arete {v.arete}, {RAZAS[v.raza].nombre}</small>
              <span className="vaca-datos"><span><small>Leche hoy</small><b>{v.estado !== 'ordeno' ? 'No aplica' : v.litrosHoy == null ? 'Pendiente' : `${v.litrosHoy.toLocaleString('es')} L`}</b></span><span><small>Peso</small><b>{v.peso.toLocaleString('es')} kg</b></span></span>
            </span>
          </Foto>
        ))}
      </div>
      {!visibles.length && <p className="vacio">Ningún animal coincide. Prueba con otro nombre o quita el filtro.</p>}
      {vaca && <Ficha vaca={vaca} alCerrar={() => setAbierta(null)} />}
      {alta && <Alta alCerrar={() => setAlta(false)} />}
    </div>
  )
}
