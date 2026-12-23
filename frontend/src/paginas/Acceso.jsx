import { useState } from 'react'
import { LogIn } from 'lucide-react'
import { useGranja } from '../estado/GranjaContext.jsx'
import { Campo, leerFormulario } from '../componentes/Base.jsx'

export default function Acceso() {
  const { entrar } = useGranja()
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const alEnviar = async (e) => {
    const d = leerFormulario(e)
    setEnviando(true)
    setError('')
    try {
      await entrar(d.usuario, d.clave)
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }
  return (
    <main className="acceso">
      <div className="acceso-foto"><img src="img/porton.jpg" alt="" /></div>
      <div className="acceso-lema">
        <p className="marca"><img className="marca-logo" src="icono-192.png" alt="" width="46" height="46" /><span>El Morocho</span></p>
        <h1>Tu granja, al día.</h1>
        <p>Cultivos, ganado, personal y calendario en un solo lugar.</p>
      </div>
      <form className="acceso-ficha" onSubmit={alEnviar}>
        <div><h2>Bienvenido</h2><p>Entra con tu usuario para ver la granja.</p></div>
        <Campo etiqueta="Usuario"><input id="ac-usuario" name="usuario" required autoComplete="username" autoCapitalize="none" spellCheck="false" autoFocus /></Campo>
        <Campo etiqueta="Contraseña"><input id="ac-clave" name="clave" type="password" required autoComplete="current-password" /></Campo>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton principal" disabled={enviando}><LogIn size={20} />{enviando ? 'Entrando…' : 'Entrar'}</button>
        <small>¿Olvidaste tu contraseña? Pídele una nueva al administrador.</small>
      </form>
    </main>
  )
}
