import { TIPOS } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { hoy } from '../estado/fechas.js'
import { Campo, leerFormulario, Panel, SelectorPersona } from './Base.jsx'

export default function FormularioEvento({ fecha = hoy(), responsable, alCerrar }) {
  const { agregarEvento } = useGranja()
  return (
    <Panel titulo="Nueva tarea" alCerrar={alCerrar}>
      <form onSubmit={(e) => { agregarEvento(leerFormulario(e)); alCerrar() }}>
        <Campo etiqueta="¿Qué hay que hacer?"><input id="ev-titulo" name="titulo" maxLength="160" required pattern=".*\S.*" placeholder="Ej.: limpiar los bebederos" /></Campo>
        <div className="dos">
          <Campo etiqueta="Día"><input id="ev-fecha" type="date" name="fecha" defaultValue={fecha} required /></Campo>
          <Campo etiqueta="Hora"><input id="ev-hora" type="time" name="hora" defaultValue="08:00" required /></Campo>
        </div>
        <Campo etiqueta="Área">
          <select id="ev-tipo" name="tipo" defaultValue="general">{Object.entries(TIPOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        </Campo>
        <Campo etiqueta="Responsable"><SelectorPersona id="ev-resp" defaultValue={responsable} /></Campo>
        <button className="boton principal">Agregar tarea</button>
      </form>
    </Panel>
  )
}
