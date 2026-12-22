import { useState } from 'react'
import { Search } from 'lucide-react'
import { TIPOS } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { fechaLarga, hoy } from '../estado/fechas.js'
import { Campo, Encabezado, Filtros, leerFormulario, MarcaTipo } from '../componentes/Base.jsx'

export default function Registro() {
  const { registro, anotar } = useGranja()
  const [tipo, setTipo] = useState('todo')
  const [busca, setBusca] = useState('')
  const visibles = registro
    .filter((r) => (tipo === 'todo' || r.tipo === tipo) && r.texto.toLowerCase().includes(busca.trim().toLowerCase()))
    .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))
  const porDia = Object.groupBy ? Object.groupBy(visibles, (r) => r.fecha)
    : visibles.reduce((g, r) => ({ ...g, [r.fecha]: [...(g[r.fecha] || []), r] }), {})

  return (
    <div className="pagina">
      <Encabezado titulo="Registro" detalle="Todo lo que pasa en la granja queda anotado aquí." />
      <div className="registro">
        <form className="bloque anotar" onSubmit={(e) => { const form = e.currentTarget; const d = leerFormulario(e); anotar(d.tipo, d.texto); form.reset() }}>
          <h2>Anotar algo</h2>
          <Campo etiqueta="¿Qué pasó?"><textarea id="re-texto" name="texto" rows="3" maxLength="1000" required placeholder="Ej.: se rompió la bomba del pozo" /></Campo>
          <Campo etiqueta="Área"><select id="re-tipo" name="tipo" defaultValue="general">{Object.entries(TIPOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
          <button className="boton principal">Anotar</button>
        </form>
        <div>
          <div className="herramientas">
            <label className="buscador"><Search size={20} aria-hidden="true" /><input id="buscar-registro" type="search" placeholder="Buscar en el registro" aria-label="Buscar en el registro" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
            <Filtros etiqueta="Área" valor={tipo} alCambiar={setTipo} opciones={[['todo', 'Todo'], ...Object.entries(TIPOS)]} />
          </div>
          {Object.entries(porDia).map(([d, entradas]) => (
            <section key={d} className="jornada"><h2>{d === hoy() ? 'Hoy' : fechaLarga(d)}</h2>
              <ol>{entradas.map((r) => <li key={r.id}><MarcaTipo tipo={r.tipo} /><p>{r.texto}{r.autor && <small>{r.autor}</small>}</p><time>{r.hora}</time></li>)}</ol>
            </section>
          ))}
          {!visibles.length && <p className="vacio">No hay anotaciones que coincidan.</p>}
        </div>
      </div>
    </div>
  )
}
