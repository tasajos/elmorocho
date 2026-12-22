import { useEffect, useState } from 'react'
import { KeyRound, LogOut, UserPlus } from 'lucide-react'
import { api } from '../api.js'
import { ROLES_USUARIO } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { Campo, leerFormulario, Panel } from '../componentes/Base.jsx'

const CLAVE = { type: 'password', required: true, minLength: 8, maxLength: 200 }

function MiClave() {
  const [estado, setEstado] = useState(null)
  const guardar = async (e) => {
    const form = e.currentTarget
    const d = leerFormulario(e)
    if (d.nueva !== d.repetida) return setEstado({ error: 'Las dos contraseñas nuevas no coinciden.' })
    try {
      await api.post('/mi-clave', d)
      form.reset()
      setEstado({ ok: 'Contraseña cambiada. Se cerró tu sesión en los demás equipos.' })
    } catch (err) {
      setEstado({ error: err.message })
    }
  }
  return (
    <form onSubmit={guardar}>
      <Campo etiqueta="Contraseña actual"><input id="cu-actual" name="actual" type="password" required autoComplete="current-password" /></Campo>
      <div className="dos">
        <Campo etiqueta="Nueva (mínimo 8)"><input id="cu-nueva" name="nueva" {...CLAVE} autoComplete="new-password" /></Campo>
        <Campo etiqueta="Repítela"><input id="cu-repetida" name="repetida" {...CLAVE} autoComplete="new-password" /></Campo>
      </div>
      {estado?.error && <p className="error" role="alert">{estado.error}</p>}
      {estado?.ok && <p className="exito" role="status">{estado.ok}</p>}
      <button className="boton"><KeyRound size={20} />Cambiar contraseña</button>
    </form>
  )
}

function Usuarios({ yo }) {
  const [lista, setLista] = useState(null)
  const [estado, setEstado] = useState(null)
  const [nueva, setNueva] = useState(null)
  useEffect(() => { api.get('/usuarios').then(setLista, (e) => setEstado({ error: e.message })) }, [])

  const enviar = async (ruta, datos, ok) => {
    try {
      setLista(await api.post(ruta, datos))
      setEstado({ ok })
      return true
    } catch (err) {
      setEstado({ error: err.message })
      return false
    }
  }
  const crear = async (e) => {
    const form = e.currentTarget
    const d = leerFormulario(e)
    if (await enviar('/usuarios', d, `Usuario ${d.usuario.toLowerCase()} creado. Entrégale su contraseña en persona.`)) form.reset()
  }
  const cambiarClave = async (e, u) => {
    if (await enviar(`/usuarios/${u.id}`, { clave: leerFormulario(e).clave }, `Contraseña de ${u.nombre} cambiada. Se cerraron sus sesiones.`)) setNueva(null)
  }

  return (
    <>
      <h3>Usuarios del sistema</h3>
      {estado?.error && <p className="error" role="alert">{estado.error}</p>}
      {estado?.ok && <p className="exito" role="status">{estado.ok}</p>}
      <ul className="lista usuarios">
        {(lista || []).map((u) => (
          <li key={u.id} className={u.activo ? '' : 'inactivo'}>
            <div><strong>{u.nombre}</strong><small>{u.usuario}, {ROLES_USUARIO[u.rol]}{u.activo ? '' : ', sin acceso'}</small></div>
            {u.id !== yo.id && (
              <div className="acciones">
                <button type="button" className="boton chico" onClick={() => setNueva(nueva === u.id ? null : u.id)}>Nueva contraseña</button>
                <button type="button" className="boton chico" onClick={() => enviar(`/usuarios/${u.id}`, { activo: !u.activo }, u.activo ? `${u.nombre} ya no puede entrar.` : `${u.nombre} puede entrar de nuevo.`)}>{u.activo ? 'Quitar acceso' : 'Dar acceso'}</button>
              </div>
            )}
            {nueva === u.id && (
              <form className="en-linea" onSubmit={(e) => cambiarClave(e, u)}>
                <Campo etiqueta={`Nueva contraseña de ${u.nombre}`}><input id={`us-clave-${u.id}`} name="clave" {...CLAVE} autoComplete="new-password" autoFocus /></Campo>
                <button className="boton principal">Guardar</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <h3>Agregar usuario</h3>
      <form onSubmit={crear}>
        <Campo etiqueta="Nombre completo"><input id="us-nombre" name="nombre" required pattern=".*\S.*" maxLength="80" /></Campo>
        <div className="dos">
          <Campo etiqueta="Usuario"><input id="us-usuario" name="usuario" required pattern="[A-Za-z0-9._\-]{3,40}" title="De 3 a 40 letras, números, punto o guion. Sin espacios ni tildes." autoCapitalize="none" autoComplete="off" /></Campo>
          <Campo etiqueta="Tipo"><select id="us-rol" name="rol" defaultValue="operador">{Object.entries(ROLES_USUARIO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        </div>
        <Campo etiqueta="Contraseña inicial (mínimo 8)"><input id="us-clave" name="clave" {...CLAVE} autoComplete="new-password" /></Campo>
        <p className="nota">El administrador gestiona usuarios. El operador anota todo lo demás.</p>
        <button className="boton principal"><UserPlus size={20} />Crear usuario</button>
      </form>
    </>
  )
}

export default function Cuenta({ alCerrar }) {
  const { usuario, salir } = useGranja()
  return (
    <Panel titulo="Mi cuenta" alCerrar={alCerrar}>
      <div className="ficha-persona"><span className="yo">{iniciales(usuario.nombre)}</span><div><strong>{usuario.nombre}</strong><p>{usuario.usuario}, {ROLES_USUARIO[usuario.rol]}</p></div></div>
      <button type="button" className="boton" onClick={salir}><LogOut size={20} />Cerrar sesión</button>
      <h3>Cambiar mi contraseña</h3>
      <MiClave />
      {usuario.rol === 'admin' && <Usuarios yo={usuario} />}
    </Panel>
  )
}

export const iniciales = (nombre) => nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
