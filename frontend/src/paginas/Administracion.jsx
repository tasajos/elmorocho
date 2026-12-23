import { useEffect, useState } from 'react'
import { Check, DatabaseBackup, Download, KeyRound, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import { api } from '../api.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { Campo, Encabezado, leerFormulario, Panel } from '../componentes/Base.jsx'
import { CLAVE, iniciales, Resultado } from './Cuenta.jsx'

function NuevoUsuario({ alCerrar, alCrear, opcionesRol }) {
  const [error, setError] = useState('')
  const crear = async (e) => {
    const d = leerFormulario(e)
    try {
      alCrear(await api.post('/usuarios', d), `Usuario ${d.usuario.toLowerCase()} creado. Entrégale su contraseña en persona.`)
      alCerrar()
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <Panel titulo="Nuevo usuario" alCerrar={alCerrar}>
      <form onSubmit={crear}>
        <Campo etiqueta="Nombre completo"><input id="us-nombre" name="nombre" required pattern=".*\S.*" maxLength="80" /></Campo>
        <Campo etiqueta="Usuario para entrar"><input id="us-usuario" name="usuario" required pattern="[A-Za-z0-9._@\-]{3,40}" title="De 3 a 40 letras, números, punto, guion o arroba. Puede ser un correo. Sin espacios ni tildes." autoCapitalize="none" autoComplete="off" placeholder="Ej.: teresa.mamani o su correo" /></Campo>
        <Campo etiqueta="Rol"><select id="us-rol" name="rol" defaultValue="operador">{opcionesRol}</select></Campo>
        <Campo etiqueta="Contraseña inicial (mínimo 8)"><input id="us-clave" name="clave" {...CLAVE} autoComplete="new-password" /></Campo>
        <p className="nota">Podrá cambiarla después desde «Mi cuenta».</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton principal"><UserPlus size={20} />Crear usuario</button>
      </form>
    </Panel>
  )
}

function EditarUsuario({ usuario, alCerrar, alGuardar }) {
  const [estado, setEstado] = useState(null)
  const enviar = async (datos, ok, form) => {
    try {
      alGuardar(await api.post(`/usuarios/${usuario.id}`, datos), ok)
      form?.reset()
      setEstado({ ok })
    } catch (err) {
      setEstado({ error: err.message })
    }
  }
  return (
    <Panel titulo={usuario.nombre} alCerrar={alCerrar}>
      <p className="nota">Usuario para entrar: <strong>{usuario.usuario}</strong></p>
      <Resultado estado={estado} />
      <h3>Nombre</h3>
      <form className="en-linea" onSubmit={(e) => enviar({ nombre: leerFormulario(e).nombre }, 'Nombre guardado.')}>
        <Campo etiqueta="Nombre completo"><input id="ed-nombre" name="nombre" defaultValue={usuario.nombre} required pattern=".*\S.*" maxLength="80" /></Campo>
        <button className="boton">Guardar</button>
      </form>
      <h3>Contraseña nueva</h3>
      <form className="en-linea" onSubmit={(e) => enviar({ clave: leerFormulario(e).clave }, 'Contraseña cambiada. Se cerraron sus sesiones.', e.currentTarget)}>
        <Campo etiqueta="Mínimo 8 caracteres"><input id="ed-clave" name="clave" {...CLAVE} autoComplete="new-password" /></Campo>
        <button className="boton"><KeyRound size={20} />Cambiar</button>
      </form>
      <p className="nota">Úsalo cuando alguien olvide su contraseña. Entrégale la nueva en persona.</p>
    </Panel>
  )
}

function Usuarios({ roles }) {
  const { usuario: yo } = useGranja()
  const soyAdmin = yo.rol === 'admin'
  const nombreRol = (id) => roles.find((r) => r.id === id)?.nombre || id
  // Solo un administrador puede dar el rol de administrador.
  const opcionesRol = roles.filter((r) => soyAdmin || r.id !== 'admin').map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)
  const [lista, setLista] = useState(null)
  const [estado, setEstado] = useState(null)
  const [panel, setPanel] = useState(null)
  useEffect(() => { api.get('/usuarios').then(setLista, (e) => setEstado({ error: e.message })) }, [])

  const recibir = (nueva, ok) => { setLista(nueva); setEstado({ ok }) }
  const cambiar = async (u, datos, ok) => {
    try {
      recibir(await api.post(`/usuarios/${u.id}`, datos), ok)
    } catch (err) {
      setEstado({ error: err.message })
    }
  }
  const editado = lista?.find((u) => u.id === panel)
  const activos = lista?.filter((u) => u.activo).length

  return (
    <section className="bloque">
      <div className="bloque-titulo">
        <div><h2>Usuarios</h2>{lista && <small>{activos} con acceso de {lista.length}</small>}</div>
        <button type="button" className="boton principal" onClick={() => setPanel('nuevo')}><UserPlus size={20} />Nuevo usuario</button>
      </div>
      <Resultado estado={estado} />
      {!lista && !estado?.error && <p className="vacio">Cargando usuarios…</p>}
      <ul className="lista usuarios">
        {(lista || []).map((u) => {
          const soyYo = u.id === yo.id
          return (
            <li key={u.id} className={u.activo ? '' : 'inactivo'}>
              <span className="yo" aria-hidden="true">{iniciales(u.nombre)}</span>
              <div className="quien"><strong>{u.nombre}</strong><small>{u.usuario}{soyYo ? ' (tú)' : ''}{u.activo ? '' : ', sin acceso'}</small></div>
              {soyYo || (u.rol === 'admin' && !soyAdmin) ? <span className="chip rol">{nombreRol(u.rol)}</span> : (
                <>
                  <select aria-label={`Rol de ${u.nombre}`} value={u.rol} onChange={(e) => cambiar(u, { rol: e.target.value }, `${u.nombre} ahora tiene el rol ${nombreRol(e.target.value)}.`)}>{opcionesRol}</select>
                  <div className="acciones">
                    <button type="button" className="boton chico" onClick={() => setPanel(u.id)}><Pencil size={16} />Editar</button>
                    <button type="button" className="boton chico" onClick={() => cambiar(u, { activo: !u.activo }, u.activo ? `${u.nombre} ya no puede entrar.` : `${u.nombre} puede entrar de nuevo.`)}>{u.activo ? 'Quitar acceso' : 'Dar acceso'}</button>
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
      <p className="nota">Lo que puede hacer cada rol se define en la matriz de roles y permisos. Tu propio usuario se cambia desde «Mi cuenta».</p>
      {panel === 'nuevo' && <NuevoUsuario alCerrar={() => setPanel(null)} alCrear={recibir} opcionesRol={opcionesRol} />}
      {editado && <EditarUsuario usuario={editado} alCerrar={() => setPanel(null)} alGuardar={recibir} />}
    </section>
  )
}

// Matriz de roles y permisos: una columna por rol, una fila por permiso. Cada casilla se guarda al marcarla.
function Matriz({ matriz, alCambiar }) {
  const [estado, setEstado] = useState(null)
  const [panel, setPanel] = useState(null)
  const enviar = async (ruta, datos, ok) => {
    try {
      alCambiar(await api.post(ruta, datos))
      setEstado({ ok })
      return true
    } catch (err) {
      setEstado({ error: err.message })
      return false
    }
  }
  const alternar = (rol, permiso) => {
    const permisos = rol.permisos.includes(permiso.id) ? rol.permisos.filter((p) => p !== permiso.id) : [...rol.permisos, permiso.id]
    enviar(`/roles/${rol.id}`, { permisos }, `${rol.nombre}: ${permisos.includes(permiso.id) ? 'ahora puede' : 'ya no puede'} «${permiso.nombre.split(':')[0]}».`)
  }
  const editado = matriz.roles.find((r) => r.id === panel)
  return (
    <section className="bloque matriz">
      <div className="bloque-titulo">
        <div><h2>Roles y permisos</h2><small>Marca lo que puede hacer cada rol. Se guarda al instante.</small></div>
        <button type="button" className="boton principal" onClick={() => setPanel('nuevo')}><Plus size={20} />Nuevo rol</button>
      </div>
      <Resultado estado={estado} />
      <div className="matriz-tabla">
        <table>
          <thead>
            <tr>
              <th scope="col">Permiso</th>
              {matriz.roles.map((r) => (
                <th key={r.id} scope="col">
                  <strong>{r.nombre}</strong><small>{r.usuarios} {r.usuarios === 1 ? 'usuario' : 'usuarios'}</small>
                  {!r.fijo && <button type="button" className="boton chico" onClick={() => setPanel(r.id)} aria-label={`Editar el rol ${r.nombre}`}><Pencil size={14} />Editar</button>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matriz.permisos.map((p) => {
              const [nombre, detalle] = p.nombre.split(': ')
              return (
                <tr key={p.id}>
                  <th scope="row"><strong>{nombre}</strong><small>{detalle}</small></th>
                  {matriz.roles.map((r) => (
                    <td key={r.id}>
                      <label className="casilla">
                        <input type="checkbox" checked={r.permisos.includes(p.id)} disabled={r.id === 'admin'} onChange={() => alternar(r, p)} aria-label={`${r.nombre}: ${nombre}`} />
                        <span><Check size={18} aria-hidden="true" /></span>
                      </label>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="nota">Con «Ver toda la granja» un rol ve todas las secciones; sin eso, como el veterinario, solo entra a Ganado y al kardex. El administrador siempre puede todo, y solo un administrador cambia esta matriz o nombra a otro administrador.</p>
      {panel === 'nuevo' && (
        <Panel titulo="Nuevo rol" alCerrar={() => setPanel(null)}>
          <form onSubmit={async (e) => { const { nombre } = leerFormulario(e); if (await enviar('/roles', { nombre, permisos: [] }, `Rol ${nombre} creado. Marca en la matriz lo que puede hacer.`)) setPanel(null) }}>
            <Campo etiqueta="Nombre del rol"><input id="rol-nombre" name="nombre" required pattern=".*\S.*" maxLength="40" placeholder="Ej.: Veterinario, Capataz" /></Campo>
            <p className="nota">Empieza sin permisos: después marcas en la matriz lo que puede hacer.</p>
            <Resultado estado={estado?.error ? estado : null} />
            <button className="boton principal"><Plus size={20} />Crear rol</button>
          </form>
        </Panel>
      )}
      {editado && (
        <Panel titulo={`Rol ${editado.nombre}`} alCerrar={() => setPanel(null)}>
          <form onSubmit={async (e) => { const { nombre } = leerFormulario(e); if (await enviar(`/roles/${editado.id}`, { nombre }, 'Nombre del rol guardado.')) setPanel(null) }}>
            <Campo etiqueta="Nombre del rol"><input id="rol-nombre" name="nombre" defaultValue={editado.nombre} required pattern=".*\S.*" maxLength="40" /></Campo>
            <Resultado estado={estado?.error ? estado : null} />
            <button className="boton principal">Guardar</button>
          </form>
          <h3>Eliminar</h3>
          {editado.usuarios ? <p className="nota">Tiene {editado.usuarios} {editado.usuarios === 1 ? 'usuario' : 'usuarios'}. Cámbiales el rol antes de eliminarlo.</p>
            : <button type="button" className="boton" onClick={async () => { if (await enviar(`/roles/${editado.id}/eliminar`, {}, `Rol ${editado.nombre} eliminado.`)) setPanel(null) }}><Trash2 size={20} />Eliminar este rol</button>}
        </Panel>
      )}
    </section>
  )
}

function Respaldo() {
  const { personal, parcelas, vacas } = useGranja()
  const [estado, setEstado] = useState(null)
  const [bajando, setBajando] = useState(false)
  const descargar = async () => {
    setBajando(true)
    setEstado(null)
    try {
      const res = await fetch('/api/respaldo', { credentials: 'same-origin' })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'No se pudo generar el respaldo.')
      const texto = await res.text()
      if (!texto.trimEnd().endsWith('-- Fin del respaldo')) throw new Error('El respaldo llegó incompleto. Intenta de nuevo.')
      const nombre = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'elmorocho-respaldo.sql'
      const enlace = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([texto], { type: 'application/sql' })), download: nombre })
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(enlace.href), 10000)
      setEstado({ ok: `Respaldo descargado: ${nombre}` })
    } catch (err) {
      setEstado({ error: err.message })
    }
    setBajando(false)
  }
  return (
    <section className="bloque respaldo">
      <span className="marca-tipo t-ganado"><DatabaseBackup size={18} aria-hidden="true" /></span>
      <h2>Respaldo de la información</h2>
      <p>Descarga una copia completa: {personal.length} personas, {parcelas.length} parcelas, {vacas.length} animales, cosechas, calendario, registro, categorías, usuarios y roles.</p>
      <button type="button" className="boton principal" onClick={descargar} disabled={bajando}><Download size={20} />{bajando ? 'Preparando…' : 'Descargar respaldo'}</button>
      <Resultado estado={estado} />
      <p className="nota">Es un archivo .sql que se puede importar en MySQL para recuperar todo. Incluye las contraseñas cifradas de los usuarios: guárdalo en un lugar seguro y no lo compartas. Las fotografías no van en el archivo: están en Google Drive.</p>
    </section>
  )
}

export default function Administracion() {
  const { usuario, puede } = useGranja()
  const [matriz, setMatriz] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { if (puede('usuarios')) api.get('/roles').then(setMatriz, (e) => setError(e.message)) }, [])
  return (
    <div className="pagina">
      <Encabezado titulo="Administración" detalle="Usuarios, roles y permisos, y respaldo de la información." />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="admin">
        {puede('usuarios') && matriz && <Usuarios roles={matriz.roles} />}
        {puede('respaldo') && <Respaldo />}
        {usuario.rol === 'admin' && matriz && <Matriz matriz={matriz} alCambiar={setMatriz} />}
      </div>
    </div>
  )
}
