import { useState } from 'react'
import { KeyRound, LogOut, Save, ShieldCheck } from 'lucide-react'
import { api } from '../api.js'
import { ROLES_USUARIO } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { Campo, leerFormulario, Panel } from '../componentes/Base.jsx'

export const CLAVE = { type: 'password', required: true, minLength: 8, maxLength: 200 }
export const iniciales = (nombre) => nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

export function Resultado({ estado }) {
  if (estado?.error) return <p className="error" role="alert">{estado.error}</p>
  if (estado?.ok) return <p className="exito" role="status">{estado.ok}</p>
  return null
}

function MisDatos() {
  const { usuario, cambiarNombre } = useGranja()
  const [estado, setEstado] = useState(null)
  const guardar = async (e) => {
    const { nombre } = leerFormulario(e)
    try {
      await cambiarNombre(nombre)
      setEstado({ ok: 'Nombre guardado.' })
    } catch (err) {
      setEstado({ error: err.message })
    }
  }
  return (
    <form onSubmit={guardar}>
      <Campo etiqueta="Nombre completo"><input id="cu-nombre" name="nombre" defaultValue={usuario.nombre} required pattern=".*\S.*" maxLength="80" autoComplete="name" /></Campo>
      <dl>
        <div><dt>Usuario</dt><dd>{usuario.usuario}</dd></div>
        <div><dt>Tipo</dt><dd>{ROLES_USUARIO[usuario.rol]}</dd></div>
      </dl>
      <Resultado estado={estado} />
      <button className="boton"><Save size={20} />Guardar nombre</button>
    </form>
  )
}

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
      <Resultado estado={estado} />
      <button className="boton"><KeyRound size={20} />Cambiar contraseña</button>
    </form>
  )
}

// Solo los datos de quien está usando el sistema. Usuarios y respaldo están en Administración.
export default function Cuenta({ alCerrar }) {
  const { usuario, salir } = useGranja()
  return (
    <Panel titulo="Mi cuenta" alCerrar={alCerrar}>
      <div className="ficha-persona"><span className="yo">{iniciales(usuario.nombre)}</span><div><strong>{usuario.nombre}</strong><p>{usuario.usuario}, {ROLES_USUARIO[usuario.rol]}</p></div></div>
      <h3>Mis datos</h3>
      <MisDatos />
      <h3>Cambiar mi contraseña</h3>
      <MiClave />
      <div className="acciones pie-cuenta">
        {usuario.rol === 'admin' && <a className="boton" href="#admin" onClick={alCerrar}><ShieldCheck size={20} />Ir a Administración</a>}
        <button type="button" className="boton" onClick={salir}><LogOut size={20} />Cerrar sesión</button>
      </div>
    </Panel>
  )
}
