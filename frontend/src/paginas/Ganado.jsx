import { useEffect, useState } from 'react'
import { Camera, HeartPulse, Milk, Plus, Search, Stethoscope, Syringe, Weight, Baby } from 'lucide-react'
import { fotoVaca, SALUD, TIPOS_ANOTACION_VACA } from '../datos/catalogos.js'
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
const OTRA = '__otra__'
const ICONOS = { ordeno: Milk, peso: Weight, vacuna: Syringe, salud: Stethoscope, parto: Baby }
const MEDICAS = ['vacuna', 'salud']

// Nombres de razas y estados: los fijos y los que se agregaron desde «Registrar animal».
function useNombres() {
  const { razas, estadosVaca } = useGranja()
  const de = (lista) => (id) => lista.find((x) => x.id === id)?.nombre || 'Sin definir'
  return { raza: de(razas), estado: de(estadosVaca) }
}

const cuando = (fecha) => {
  const d = diasEntre(hoy(), fecha)
  if (d === 0) return 'hoy'
  if (d > 0) return d === 1 ? 'mañana' : `en ${d} días`
  return d === -1 ? 'ayer' : `hace ${-d} días`
}

function Anotar({ vaca }) {
  const { anotarVaca, puede } = useGranja()
  const todo = puede('ganado')
  const tipos = Object.entries(TIPOS_ANOTACION_VACA).filter(([k]) => (todo ? k !== 'ordeno' || vaca.estado === 'ordeno' : MEDICAS.includes(k)))
  const [tipo, setTipo] = useState(todo ? (vaca.estado === 'ordeno' ? 'ordeno' : 'peso') : 'salud')
  const actual = tipos.some(([k]) => k === tipo) ? tipo : tipos[0][0]
  const guardar = async (e) => {
    const form = e.currentTarget
    if (await anotarVaca(vaca.id, actual, leerFormulario(e))) form.reset()
  }
  return (
    <section className="kx-anotar">
      <h3>Anotar en el kardex</h3>
      <Filtros etiqueta="Tipo de anotación" opciones={tipos} valor={actual} alCambiar={setTipo} />
      <form key={actual} onSubmit={guardar}>
        {actual === 'ordeno' && <Campo etiqueta="Litros"><input id="va-valor" name="valor" required type="number" min="0.1" max="200" step="0.1" inputMode="decimal" /></Campo>}
        {actual === 'peso' && <Campo etiqueta="Kilos"><input id="va-valor" name="valor" required type="number" min="1" max="3000" step="0.1" inputMode="decimal" /></Campo>}
        {actual === 'parto' && <Campo etiqueta="Detalle del parto"><input id="va-valor" name="valor" required pattern=".*\S.*" maxLength="500" placeholder="Ej.: ternera sana, 34 kg" /></Campo>}
        {actual === 'vacuna' && (
          <div className="dos">
            <Campo etiqueta="Vacuna y dosis"><input id="va-valor" name="valor" required pattern=".*\S.*" maxLength="500" placeholder="Ej.: brucelosis, dosis única" /></Campo>
            <Campo etiqueta="Próxima dosis (opcional)"><input id="va-proxima" name="proxima" type="date" min={hoy()} /></Campo>
          </div>
        )}
        {actual === 'salud' && <>
          <div className="dos">
            <Campo etiqueta="¿Qué se observó?"><input id="va-valor" name="valor" required pattern=".*\S.*" maxLength="400" placeholder="Ej.: cojea de la pata derecha" /></Campo>
            <Campo etiqueta="Estado de salud"><select id="va-salud" name="salud" defaultValue={vaca.salud}>{Object.entries(SALUD).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
          </div>
          <Campo etiqueta="Tratamiento indicado (opcional)"><input id="va-trat" name="tratamiento" maxLength="300" placeholder="Ej.: antiinflamatorio 3 días y reposo" /></Campo>
        </>}
        <button className="boton principal">Guardar</button>
      </form>
    </section>
  )
}

function Kardex({ vaca, alCerrar }) {
  const { cambiarEstadoVaca, puede, estadosVaca } = useGranja()
  const nombres = useNombres()
  const [ver, setVer] = useState('medico')
  const vacunas = vaca.historial.filter((h) => h.tipo === 'vacuna')
  const revisiones = vaca.historial.filter((h) => h.tipo === 'salud')
  const proxima = vacunas.filter((h) => h.proxima).map((h) => h).sort((a, b) => a.proxima.localeCompare(b.proxima)).find((h) => h.proxima >= hoy())
    || vacunas.filter((h) => h.proxima).sort((a, b) => b.proxima.localeCompare(a.proxima))[0]
  const lista = vaca.historial.filter((h) => (ver === 'todo' ? true : ver === 'medico' ? MEDICAS.includes(h.tipo) || h.tipo === 'parto' : h.tipo === ver))
  const filtros = [['medico', 'Historial médico'], ['vacuna', 'Vacunas', vacunas.length], ['salud', 'Salud', revisiones.length], ['todo', 'Todo']]
  return (
    <Panel titulo={`Kardex de ${vaca.nombre}`} alCerrar={alCerrar} clase="kardex">
      <div className="kx-cabeza">
        <Foto src={fotoVaca(vaca)} className="kx-foto">
          <span className={`chip e-${vaca.estado}`}>{nombres.estado(vaca.estado)}</span>
          <span className="kx-nombre"><small>Arete {vaca.arete}</small><strong>{vaca.nombre}</strong></span>
        </Foto>
        <div className="kx-lado">
          <div className="kx-datos">
            <div><small>Raza</small><b>{nombres.raza(vaca.raza)}</b></div>
            <div><small>Edad</small><b>{edad(vaca.nacimiento)}</b></div>
            <div><small>Nacimiento</small><b>{fechaCompleta(vaca.nacimiento)}</b></div>
            <div><small>Peso</small><b>{vaca.peso.toLocaleString('es')} kg</b></div>
            <div><small>Leche hoy</small><b>{vaca.estado !== 'ordeno' ? 'No aplica' : vaca.litrosHoy == null ? 'Pendiente' : `${vaca.litrosHoy.toLocaleString('es')} L`}</b></div>
            <div><small>Anotaciones</small><b>{vaca.historial.length}</b></div>
          </div>
          {puede('ganado') && (
            <Campo etiqueta="Estado">
              <select id="va-estado" value={vaca.estado} onChange={(e) => cambiarEstadoVaca(vaca.id, e.target.value)}>
                {estadosVaca.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </Campo>
          )}
          <CambiarFoto tabla="vacas" id={vaca.id} tiene={Boolean(vaca.foto)} />
        </div>
      </div>

      <div className="kx-tarjetas">
        <article className={`kx-tarjeta s-${vaca.salud}`}>
          <header><HeartPulse size={20} aria-hidden="true" /><span>Estado de salud</span></header>
          <strong>{SALUD[vaca.salud]}</strong>
          {revisiones[0]
            ? <p>Última revisión {cuando(revisiones[0].fecha)}: {revisiones[0].detalle}{revisiones[0].tratamiento && <><br /><em>Tratamiento:</em> {revisiones[0].tratamiento}</>}</p>
            : <p>Sin revisiones anotadas.</p>}
        </article>
        <article className="kx-tarjeta">
          <header><Syringe size={20} aria-hidden="true" /><span>Vacunas</span></header>
          <strong>{vacunas.length} {vacunas.length === 1 ? 'aplicada' : 'aplicadas'}</strong>
          {vacunas[0] ? <p>Última {cuando(vacunas[0].fecha)}: {vacunas[0].detalle}</p> : <p>Sin vacunas anotadas.</p>}
        </article>
        <article className={`kx-tarjeta ${proxima && proxima.proxima < hoy() ? 's-tratamiento' : ''}`}>
          <header><Stethoscope size={20} aria-hidden="true" /><span>Próxima dosis</span></header>
          {proxima
            ? <><strong>{proxima.proxima < hoy() ? `Vencida ${cuando(proxima.proxima)}` : cuando(proxima.proxima).replace(/^./, (c) => c.toUpperCase())}</strong><p>{fechaCompleta(proxima.proxima)}: {proxima.detalle}</p></>
            : <><strong>Sin programar</strong><p>Al anotar una vacuna se puede indicar la próxima dosis.</p></>}
        </article>
      </div>

      {(puede('ganado') || puede('salud')) && <Anotar vaca={vaca} />}

      <div className="bloque-titulo kx-titulo"><h3>Historial</h3><Filtros etiqueta="Qué ver" opciones={filtros} valor={ver} alCambiar={setVer} /></div>
      <ol className="kx-linea">
        {lista.slice(0, 60).map((h, i) => {
          const Icono = ICONOS[h.tipo] || Stethoscope
          return (
            <li key={i} className={`t-${h.tipo}`}>
              <span className="kx-icono"><Icono size={18} aria-hidden="true" /></span>
              <div>
                <header><strong>{TIPOS_ANOTACION_VACA[h.tipo]}</strong><time>{fechaCompleta(h.fecha)}</time></header>
                <p>{h.detalle}</p>
                {h.tratamiento && <p><em>Tratamiento:</em> {h.tratamiento}</p>}
                {h.proxima && <p><em>Próxima dosis:</em> {fechaCompleta(h.proxima)}</p>}
                {h.autor && <small>Anotó {h.autor}</small>}
              </div>
            </li>
          )
        })}
        {!lista.length && <li className="kx-vacio"><p>Sin anotaciones de este tipo todavía.</p></li>}
      </ol>
    </Panel>
  )
}

// Selector que deja agregar una opción que no está: la nueva queda guardada para todos.
function ConOtra({ id, name, etiqueta, opciones, alAgregar, nueva }) {
  const [valor, setValor] = useState(opciones[0]?.id)
  const [nombre, setNombre] = useState('')
  const [espera, setEspera] = useState(null)
  useEffect(() => {
    const creada = espera && opciones.find((o) => o.nombre.toLowerCase() === espera.toLowerCase())
    if (creada) { setValor(creada.id); setEspera(null); setNombre('') }
  }, [opciones, espera])
  const agregar = async () => {
    const n = nombre.trim()
    if (!n) return
    const ya = opciones.find((o) => o.nombre.toLowerCase() === n.toLowerCase())
    if (ya) { setValor(ya.id); setNombre(''); return }
    if (await alAgregar(n)) setEspera(n)
  }
  return (
    <div className="con-otra">
      <Campo etiqueta={etiqueta}>
        <select id={id} name={name} value={valor} onChange={(e) => setValor(e.target.value)}>
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          {alAgregar && <option value={OTRA}>＋ {nueva}…</option>}
        </select>
      </Campo>
      {valor === OTRA && (
        <div className="en-linea otra-nueva">
          <Campo etiqueta={nueva}><input id={`${id}-nueva`} value={nombre} maxLength="40" autoFocus onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar() } }} /></Campo>
          <button type="button" className="boton" onClick={agregar}>Agregar</button>
        </div>
      )}
    </div>
  )
}

function Alta({ alCerrar }) {
  const { agregarVaca, agregarRaza, agregarEstadoVaca, vacas, razas, estadosVaca, puede, fotosActivas } = useGranja()
  const [error, setError] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [vista, setVista] = useState(null)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    if (!archivo) return setVista(null)
    const url = URL.createObjectURL(archivo)
    setVista(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])
  const guardar = async (e) => {
    const d = leerFormulario(e)
    if (d.raza === OTRA || d.estado === OTRA) return setError('Escribe el nombre nuevo y toca «Agregar» antes de registrar.')
    if (vacas.some((v) => v.arete === d.arete.trim())) return setError(`El arete ${d.arete} ya existe. Usa otro número.`)
    setGuardando(true)
    const ok = await agregarVaca({ ...d, peso: Number(d.peso) }, archivo)
    setGuardando(false)
    if (ok) alCerrar()
  }
  return (
    <Panel titulo="Registrar animal" alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        {puede('fotos') && fotosActivas && (
          <label className="foto-alta">
            {vista ? <img src={vista} alt="Foto elegida" /> : <span><Camera size={26} aria-hidden="true" />Subir foto del animal</span>}
            {vista && <b>Cambiar foto</b>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="oculto" onChange={(e) => setArchivo(e.target.files[0] || null)} />
          </label>
        )}
        <div className="dos">
          <Campo etiqueta="Nombre"><input id="al-nombre" name="nombre" required pattern=".*\S.*" /></Campo>
          <Campo etiqueta="Número de arete"><input id="al-arete" name="arete" required pattern=".*\S.*" inputMode="numeric" onChange={() => setError('')} /></Campo>
        </div>
        <ConOtra id="al-raza" name="raza" etiqueta="Raza" opciones={razas} alAgregar={agregarRaza} nueva="Agregar otra raza" />
        <ConOtra id="al-estado" name="estado" etiqueta="Estado" opciones={estadosVaca} alAgregar={agregarEstadoVaca} nueva="Agregar otro estado" />
        <div className="dos">
          <Campo etiqueta="Nacimiento"><input id="al-nac" type="date" name="nacimiento" max={hoy()} required /></Campo>
          <Campo etiqueta="Peso (kg)"><input id="al-peso" type="number" name="peso" min="1" max="3000" step="0.1" required inputMode="decimal" /></Campo>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton principal" disabled={guardando}>{guardando ? 'Registrando…' : 'Registrar'}</button>
      </form>
    </Panel>
  )
}

export default function Ganado() {
  const { vacas, puede, estadosVaca } = useGranja()
  const nombres = useNombres()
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
          ...estadosVaca.map((e) => [e.id, e.nombre, vacas.filter((v) => v.estado === e.id).length]).filter(([, , n], i) => n || estadosVaca[i].fija),
        ]} />
      </div>
      <div className="vacas">
        {visibles.map((v) => (
          <Foto key={v.id} as="button" type="button" src={fotoVaca(v)} className="vaca" onClick={() => setAbierta(v.id)}>
            <span className="vaca-chips">
              <span className={`chip e-${v.estado}`}>{v.estado === 'ordeno' && v.litrosHoy == null ? 'Por ordeñar' : nombres.estado(v.estado)}</span>
              {v.salud !== 'sana' && v.estado !== v.salud && <span className={`chip s-${v.salud}`}><HeartPulse size={14} aria-hidden="true" />{SALUD[v.salud]}</span>}
            </span>
            <span className="vaca-pie">
              <strong>{v.nombre}</strong>
              <small>Arete {v.arete}, {nombres.raza(v.raza)}</small>
              <span className="vaca-datos"><span><small>Leche hoy</small><b>{v.estado !== 'ordeno' ? 'No aplica' : v.litrosHoy == null ? 'Pendiente' : `${v.litrosHoy.toLocaleString('es')} L`}</b></span><span><small>Peso</small><b>{v.peso.toLocaleString('es')} kg</b></span></span>
            </span>
          </Foto>
        ))}
      </div>
      {!visibles.length && <p className="vacio">Ningún animal coincide. Prueba con otro nombre o quita el filtro.</p>}
      {vaca && <Kardex vaca={vaca} alCerrar={() => setAbierta(null)} />}
      {alta && <Alta alCerrar={() => setAlta(false)} />}
    </div>
  )
}
