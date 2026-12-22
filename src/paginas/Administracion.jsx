import { useEffect, useState } from 'react'
import { DatabaseBackup, Download, KeyRound, Pencil, UserPlus } from 'lucide-react'
import { api } from '../api.js'
import { ROLES_USUARIO } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { Campo, Encabezado, leerFormulario, Panel } from '../componentes/Base.jsx'
import { CLAVE, iniciales, Resultado } from './Cuenta.jsx'

const opcionesRol = Object.entries(ROLES_USUARIO).map(([k, n]) => <option key={k} value={k}>{n}</option>)

function NuevoUsuario({ alCerrar, alCrear }) {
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
        <Campo etiqueta="Usuario para entrar"><input id="us-usuario" name="usuario" required pattern="[A-Za-z0-9._\-]{3,40}" title="De 3 a 40 letras, números, punto o guion. Sin espacios ni tildes." autoCapitalize="none" autoComplete="off" placeholder="Ej.: teresa.mamani" /></Campo>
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

function Usuarios() {
  const { usuario: yo } = useGranja()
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
              {soyYo ? <span className="chip rol">{ROLES_USUARIO[u.rol]}</span> : (
                <>
                  <select aria-label={`Rol de ${u.nombre}`} value={u.rol} onChange={(e) => cambiar(u, { rol: e.target.value }, `${u.nombre} ahora es ${ROLES_USUARIO[e.target.value].toLowerCase()}.`)}>{opcionesRol}</select>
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
      <p className="nota">El administrador gestiona usuarios y respaldos. El operador anota siembras, ganado, asistencia, tareas y registro. Tu propio usuario se cambia desde «Mi cuenta».</p>
      {panel === 'nuevo' && <NuevoUsuario alCerrar={() => setPanel(null)} alCrear={recibir} />}
      {editado && <EditarUsuario usuario={editado} alCerrar={() => setPanel(null)} alGuardar={recibir} />}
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
      <p>Descarga una copia completa: {personal.length} personas, {parcelas.length} parcelas, {vacas.length} animales, cosechas, calendario, registro y usuarios.</p>
      <button type="button" className="boton principal" onClick={descargar} disabled={bajando}><Download size={20} />{bajando ? 'Preparando…' : 'Descargar respaldo'}</button>
      <Resultado estado={estado} />
      <p className="nota">Es un archivo .sql que se puede importar en MySQL para recuperar todo. Incluye las contraseñas cifradas de los usuarios: guárdalo en un lugar seguro y no lo compartas.</p>
    </section>
  )
}

export default function Administracion() {
  return (
    <div className="pagina">
      <Encabezado titulo="Administración" detalle="Usuarios, roles y respaldo de la información." />
      <div className="admin"><Usuarios /><Respaldo /></div>
    </div>
  )
}
