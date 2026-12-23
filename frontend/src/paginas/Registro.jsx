import { useState } from 'react'
import { NotebookPen, Pencil, Plus, Search, Tags, Trash2 } from 'lucide-react'
import { COLORES_AREA } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { fechaLarga, hoy, sumarDias } from '../estado/fechas.js'
import { Campo, Encabezado, estiloArea, leerFormulario, MarcaTipo, Panel, SelectorArea } from '../componentes/Base.jsx'

function Colores({ valor, alCambiar }) {
  return (
    <div className="colores" role="radiogroup" aria-label="Color">
      {COLORES_AREA.map((c) => <button key={c} type="button" role="radio" aria-checked={valor === c} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => alCambiar(c)} />)}
    </div>
  )
}

function FormularioCategoria({ categoria, alTerminar }) {
  const { agregarArea, editarArea } = useGranja()
  const [color, setColor] = useState(categoria?.color || COLORES_AREA[2])
  const guardar = async (e) => {
    const { nombre } = leerFormulario(e)
    const ok = await (categoria ? editarArea({ id: categoria.id, nombre, color }) : agregarArea({ nombre, color }))
    if (ok) alTerminar()
  }
  return (
    <form className="categoria-form" onSubmit={guardar}>
      <Campo etiqueta={categoria ? 'Nombre' : 'Nombre de la categoría nueva'}><input id="cat-nombre" name="nombre" defaultValue={categoria?.nombre} required pattern=".*\S.*" maxLength="40" placeholder="Ej.: Clima, Maquinaria, Visitas" /></Campo>
      <Colores valor={color} alCambiar={setColor} />
      <div className="acciones">
        <button className="boton principal">{categoria ? 'Guardar' : <><Plus size={20} />Agregar categoría</>}</button>
        {categoria && <button type="button" className="boton" onClick={alTerminar}>Cancelar</button>}
      </div>
    </form>
  )
}

function Categorias({ alCerrar }) {
  const { areas, registro, eventos, eliminarArea } = useGranja()
  const [editando, setEditando] = useState(null)
  const usos = (id) => registro.filter((r) => r.tipo === id).length + eventos.filter((e) => e.tipo === id).length
  return (
    <Panel titulo="Categorías" alCerrar={alCerrar}>
      <p className="nota">Sirven para clasificar los sucesos del registro y las tareas del calendario.</p>
      <ul className="lista categorias">
        {areas.map((a) => editando === a.id ? <li key={a.id}><FormularioCategoria categoria={a} alTerminar={() => setEditando(null)} /></li> : (
          <li key={a.id}>
            <MarcaTipo tipo={a.id} />
            <div className="quien"><strong>{a.nombre}</strong><small>{a.fija ? 'Del sistema' : usos(a.id) ? 'En uso' : 'Sin uso todavía'}</small></div>
            <div className="acciones">
              <button type="button" className="boton chico" onClick={() => setEditando(a.id)}><Pencil size={16} />Editar</button>
              {!a.fija && !usos(a.id) && <button type="button" className="boton chico" aria-label={`Eliminar ${a.nombre}`} onClick={() => eliminarArea(a.id)}><Trash2 size={16} /></button>}
            </div>
          </li>
        ))}
      </ul>
      {!editando && <><h3>Nueva categoría</h3><FormularioCategoria key={areas.length} alTerminar={() => {}} /></>}
    </Panel>
  )
}

export default function Registro() {
  const { registro, areas, area, anotar, puede } = useGranja()
  const [tipo, setTipo] = useState('todo')
  const [busca, setBusca] = useState('')
  const [categorias, setCategorias] = useState(false)
  const texto = busca.trim().toLowerCase()
  const coincide = registro.filter((r) => r.texto.toLowerCase().includes(texto) || (r.autor || '').toLowerCase().includes(texto))
  const visibles = coincide.filter((r) => tipo === 'todo' || r.tipo === tipo).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))
  const porDia = visibles.reduce((g, r) => ({ ...g, [r.fecha]: [...(g[r.fecha] || []), r] }), {})
  const cuenta = (id) => coincide.filter((r) => r.tipo === id).length
  const semana = sumarDias(hoy(), -6)
  const titulo = (d) => (d === hoy() ? 'Hoy' : d === sumarDias(hoy(), -1) ? 'Ayer' : fechaLarga(d))

  return (
    <div className="pagina">
      <Encabezado titulo="Registro" detalle="El cuaderno de la granja: cada suceso queda anotado con su fecha, su categoría y quién lo escribió.">
        {puede('areas') && <button type="button" className="boton" onClick={() => setCategorias(true)}><Tags size={20} />Categorías</button>}
      </Encabezado>
      <dl className="registro-cifras">
        <div><dt>Hoy</dt><dd>{registro.filter((r) => r.fecha === hoy()).length}</dd></div>
        <div><dt>Últimos 7 días</dt><dd>{registro.filter((r) => r.fecha >= semana).length}</dd></div>
        <div><dt>Categorías</dt><dd>{areas.length}</dd></div>
      </dl>
      <div className="registro">
        {puede('registro') && (
          <form className="bloque anotar" onSubmit={async (e) => { const form = e.currentTarget; const d = leerFormulario(e); if (await anotar(d.tipo, d.texto)) form.reset() }}>
            <h2><NotebookPen size={22} aria-hidden="true" />Anotar un suceso</h2>
            <Campo etiqueta="¿Qué pasó?"><textarea id="re-texto" name="texto" rows="4" maxLength="1000" required placeholder="Ej.: se rompió la bomba del pozo" /></Campo>
            <Campo etiqueta="Categoría"><SelectorArea id="re-tipo" /></Campo>
            <button className="boton principal">Anotar</button>
          </form>
        )}
        <div className="registro-lista">
          <label className="buscador"><Search size={20} aria-hidden="true" /><input id="buscar-registro" type="search" placeholder="Buscar por texto o por persona" aria-label="Buscar en el registro" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
          <div className="fichas-categoria" role="group" aria-label="Categoría">
            <button type="button" aria-pressed={tipo === 'todo'} onClick={() => setTipo('todo')}>Todo<b>{coincide.length}</b></button>
            {areas.map((a) => <button key={a.id} type="button" aria-pressed={tipo === a.id} style={estiloArea(a)} onClick={() => setTipo(a.id)}><i />{a.nombre}<b>{cuenta(a.id)}</b></button>)}
          </div>
          {Object.entries(porDia).map(([d, entradas]) => (
            <section key={d} className="jornada">
              <h2>{titulo(d)}<small>{entradas.length} {entradas.length === 1 ? 'suceso' : 'sucesos'}</small></h2>
              <ol>
                {entradas.map((r) => (
                  <li key={r.id} style={estiloArea(area(r.tipo))}>
                    <time>{r.hora}</time>
                    <MarcaTipo tipo={r.tipo} />
                    <div className="suceso"><p>{r.texto}</p><small><span className="etiqueta">{area(r.tipo)?.nombre}</span>{r.autor}</small></div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {!visibles.length && <p className="vacio">{registro.length ? 'No hay sucesos que coincidan.' : 'Todavía no hay sucesos anotados.'}</p>}
        </div>
      </div>
      {categorias && <Categorias alCerrar={() => setCategorias(false)} />}
    </div>
  )
}
