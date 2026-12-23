import { useState } from 'react'
import { Phone, Plus, UserPlus } from 'lucide-react'
import { ASISTENCIA, ROLES } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { diaSemana, fechaCompleta, hoy, lunesDe, sumarDias } from '../estado/fechas.js'
import { CambiarFoto, Campo, Encabezado, estiloArea, Filtros, leerFormulario, Panel, Tarea } from '../componentes/Base.jsx'
import { Foto, Retrato } from '../componentes/Dibujos.jsx'
import FormularioEvento from '../componentes/FormularioEvento.jsx'

function Alta({ alCerrar }) {
  const { agregarPersona } = useGranja()
  const [rol, setRol] = useState('peon')
  return (
    <Panel titulo="Nueva persona" alCerrar={alCerrar}>
      <form onSubmit={async (e) => { if (await agregarPersona(leerFormulario(e))) alCerrar() }}>
        <Campo etiqueta="Nombre completo"><input id="pe-nombre" name="nombre" required pattern=".*\S.*" /></Campo>
        <Campo etiqueta="Puesto"><select id="pe-rol" name="rol" value={rol} onChange={(e) => setRol(e.target.value)}>{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.nombre}</option>)}</select></Campo>
        <div className="dos">
          <Campo etiqueta="Teléfono"><input id="pe-tel" name="telefono" type="tel" required maxLength="40" /></Campo>
          <Campo etiqueta="Documento de identidad (opcional)"><input id="pe-doc" name="documento" maxLength="30" /></Campo>
        </div>
        <Campo etiqueta="Correo (opcional)"><input id="pe-correo" name="correo" type="email" maxLength="80" /></Campo>
        {rol === 'veterinario' && <>
          <div className="dos">
            <Campo etiqueta="Matrícula profesional"><input id="pe-mat" name="matricula" maxLength="40" /></Campo>
            <Campo etiqueta="Especialidad"><input id="pe-esp" name="especialidad" maxLength="80" placeholder="Ej.: bovinos de leche" /></Campo>
          </div>
          <p className="nota">Para que entre al sistema y vea solo el ganado y el kardex, créale un usuario en Admin con el rol Veterinario.</p>
        </>}
        <button className="boton principal">Agregar al equipo</button>
      </form>
    </Panel>
  )
}
function Ficha({ persona, alCerrar, alAsignar }) {
  const { eventos, puede } = useGranja()
  const tareas = eventos.filter((e) => e.responsable === persona.id && (e.fecha >= hoy() || !e.hecho)).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
  return (
    <Panel titulo={persona.nombre} alCerrar={alCerrar}>
      <div className="ficha-persona"><Retrato persona={persona} /><div><strong>{ROLES[persona.rol].nombre}</strong><p>Desde {fechaCompleta(persona.ingreso)}</p><p className="telefono"><Phone size={18} />{persona.telefono}</p></div></div>
      <CambiarFoto tabla="personal" id={persona.id} tiene={Boolean(persona.foto)} />
      {(persona.documento || persona.correo || persona.matricula || persona.especialidad) && (
        <dl className="ficha-extra">
          {persona.documento && <div><dt>Documento</dt><dd>{persona.documento}</dd></div>}
          {persona.correo && <div><dt>Correo</dt><dd>{persona.correo}</dd></div>}
          {persona.matricula && <div><dt>Matrícula</dt><dd>{persona.matricula}</dd></div>}
          {persona.especialidad && <div><dt>Especialidad</dt><dd>{persona.especialidad}</dd></div>}
        </dl>
      )}
      <div className="bloque-titulo"><h3>Tareas asignadas</h3>{puede('calendario') && <button type="button" className="boton" onClick={alAsignar}><Plus size={20} />Asignar</button>}</div>
      {tareas.length ? (
        <ul className="lista">{tareas.map((t) => <Tarea key={t.id} evento={{ ...t, hora: `${fechaCompleta(t.fecha)}, ${t.hora}` }} conResponsable={false} />)}</ul>
      ) : <p className="vacio">Sin tareas pendientes.</p>}
    </Panel>
  )
}

function Semana({ personas, alAsignar }) {
  const { eventos, area, puede } = useGranja()
  const lunes = lunesDe(hoy())
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
  return (
    <div className="semana" tabIndex={0} role="region" aria-label="Tareas de la semana">
      <table>
        <thead><tr><th scope="col">Persona</th>{dias.map((d) => <th scope="col" key={d} className={d === hoy() ? 'es-hoy' : ''}>{diaSemana(d)} {Number(d.slice(8))}</th>)}</tr></thead>
        <tbody>
          {personas.map((p) => (
            <tr key={p.id}><th scope="row"><Retrato persona={p} /><span>{p.nombre}</span></th>
              {dias.map((d) => {
                const suyas = eventos.filter((e) => e.fecha === d && e.responsable === p.id)
                return (
                  <td key={d} className={d === hoy() ? 'es-hoy' : ''}>
                    {suyas.map((e) => <span key={e.id} className={`ficha-evento t-${e.tipo} ${e.hecho ? 'hecho' : ''}`} style={estiloArea(area(e.tipo))}>{e.titulo}</span>)}
                    {d >= hoy() && puede('calendario') && <button type="button" onClick={() => alAsignar(p.id, d)} aria-label={`Asignar tarea a ${p.nombre}, día ${Number(d.slice(8))}`}><Plus size={18} /></button>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Personal() {
  const { personal, eventos, marcarAsistencia, puede } = useGranja()
  const edita = puede('personal')
  const [vista, setVista] = useState('hoy')
  const [rol, setRol] = useState('todos')
  const [abierta, setAbierta] = useState(null)
  const [alta, setAlta] = useState(false)
  const [asignar, setAsignar] = useState(null)
  const visibles = personal.filter((p) => rol === 'todos' || p.rol === rol)
  const cuenta = (a) => personal.filter((p) => p.asistencia === a).length
  const persona = personal.find((p) => p.id === abierta)

  return (
    <div className="pagina">
      <Encabezado titulo="Personal" detalle={`Hoy: ${cuenta('presente')} presentes, ${cuenta('permiso')} con permiso y ${cuenta('falta')} ${cuenta('falta') === 1 ? 'falta' : 'faltas'}.`}>
        {edita && <button type="button" className="boton principal" onClick={() => setAlta(true)}><UserPlus size={20} />Nueva persona</button>}
      </Encabezado>
      <div className="mosaico resumen-personal">
        <div className="ficha k-azul"><span>Presentes</span><b className="cifra">{cuenta('presente')} <small>de {personal.length}</small></b></div>
        <div className="ficha k-amarillo"><span>Con permiso</span><b className="cifra">{cuenta('permiso')}</b></div>
        <div className="ficha k-naranja"><span>Faltas</span><b className="cifra">{cuenta('falta')}</b></div>
        <Foto src="img/equipo.jpg" alt="Trabajadores en el campo" className="k-foto"><span className="chip">Equipo</span><b className="frase">{personal.length} personas en la granja</b></Foto>
      </div>
      <div className="herramientas">
        <Filtros etiqueta="Vista" valor={vista} alCambiar={setVista} opciones={[['hoy', 'Asistencia de hoy'], ['semana', 'Semana']]} />
        <label className="selector">Puesto<select id="filtro-rol" value={rol} onChange={(e) => setRol(e.target.value)}><option value="todos">Todos</option>{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.nombre}</option>)}</select></label>
      </div>
      {vista === 'semana' ? <Semana personas={visibles} alAsignar={(responsable, fecha) => setAsignar({ responsable, fecha })} /> : (
        <ul className="personas">
          {visibles.map((p) => {
            const suyas = eventos.filter((e) => e.fecha === hoy() && e.responsable === p.id)
            return (
              <li key={p.id}>
                <button type="button" className="persona" onClick={() => setAbierta(p.id)}><Retrato persona={p} />
                  <span><strong>{p.nombre}</strong><small>{ROLES[p.rol].nombre}</small></span></button>
                <p>{suyas.length ? suyas.map((e) => e.titulo).join(', ') : 'Sin tareas para hoy'}</p>
                <div className="asistencia" role="group" aria-label={`Asistencia de ${p.nombre}`}>
                  {Object.entries(ASISTENCIA).map(([k, n]) => <button key={k} type="button" className={`as-${k}`} aria-pressed={p.asistencia === k} disabled={!edita} onClick={() => p.asistencia !== k && marcarAsistencia(p.id, k)}>{n}</button>)}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {!visibles.length && <p className="vacio">No hay nadie con ese puesto.</p>}
      {persona && <Ficha persona={persona} alCerrar={() => setAbierta(null)} alAsignar={() => { setAbierta(null); setAsignar({ responsable: persona.id }) }} />}
      {alta && <Alta alCerrar={() => setAlta(false)} />}
      {asignar && <FormularioEvento {...asignar} alCerrar={() => setAsignar(null)} />}
    </div>
  )
}
