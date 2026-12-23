import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, prepararFoto } from '../api.js'

const Contexto = createContext(null)

export const litrosDeHoy = (vacas) => Math.round(vacas.reduce((s, v) => s + (v.litrosHoy || 0), 0) * 10) / 10

// Los datos viven en MySQL. Cada acción llama a la API, que devuelve la granja ya
// actualizada, el mensaje para el aviso y el número de cambio que permite deshacerla.
export function ProveedorGranja({ children }) {
  const [estado, setEstado] = useState({ fase: 'cargando' })
  const [aviso, setAviso] = useState(null)
  const turno = useRef(0)

  const cargar = useCallback(async (callado = false) => {
    const n = ++turno.current
    try {
      const r = await api.get('/granja')
      if (n === turno.current) setEstado({ fase: 'listo', usuario: r.usuario, fotosActivas: r.fotosActivas, granja: r.granja })
    } catch (e) {
      if (e.status === 401) setEstado({ fase: 'acceso' })
      else if (!callado) setEstado({ fase: 'error', mensaje: e.message })
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // Varias personas usan el sistema a la vez: se refresca al volver a la pestaña y cada minuto.
  const listo = estado.fase === 'listo'
  useEffect(() => {
    if (!listo) return undefined
    const refrescar = () => document.visibilityState === 'visible' && cargar(true)
    const reloj = setInterval(refrescar, 60000)
    document.addEventListener('visibilitychange', refrescar)
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', refrescar) }
  }, [listo, cargar])

  const enviar = useCallback(async (ruta, datos, pedir = api.post) => {
    const n = ++turno.current
    try {
      const r = await pedir(ruta, datos)
      if (n === turno.current) setEstado((e) => (e.fase === 'listo' ? { ...e, granja: r.granja } : e))
      setAviso({ id: Date.now(), mensaje: r.mensaje, deshacer: r.cambio ? () => enviar(`/deshacer/${r.cambio}`) : null })
      return r
    } catch (e) {
      if (e.status === 401) setEstado({ fase: 'acceso' })
      else {
        setAviso({ id: Date.now(), mensaje: e.message, error: true })
        // Otra persona cambió algo, o el administrador cambió los permisos: se trae lo último.
        if ([403, 404, 409].includes(e.status)) cargar(true)
      }
      return false
    }
  }, [cargar])

  const valor = useMemo(() => {
    const base = {
      fase: estado.fase,
      mensaje: estado.mensaje,
      reintentar: () => { setEstado({ fase: 'cargando' }); cargar() },
      async entrar(usuario, clave) {
        await api.post('/entrar', { usuario, clave })
        await cargar()
      },
    }
    if (estado.fase !== 'listo') return base
    const { granja, usuario, fotosActivas } = estado
    const accion = (nombre, datos) => enviar(`/acciones/${nombre}`, datos)

    return {
      ...base,
      ...granja,
      usuario,
      fotosActivas,
      puede: (permiso) => usuario.permisos.includes(permiso),
      area: (id) => granja.areas.find((a) => a.id === id),
      persona: (id) => granja.personal.find((p) => p.id === id),
      aviso,
      cerrarAviso: () => setAviso(null),
      async cambiarNombre(nombre) {
        const r = await api.post('/mi-perfil', { nombre })
        setEstado((e) => (e.fase === 'listo' ? { ...e, usuario: r.usuario } : e))
      },
      async salir() {
        await api.post('/salir').catch(() => {})
        setAviso(null)
        setEstado({ fase: 'acceso' })
      },

      alternarTarea: (id) => accion('tarea-marcar', { id, hecho: !granja.eventos.find((e) => e.id === id).hecho }),
      agregarEvento: (evento) => accion('tarea-agregar', evento),
      eliminarEvento: (id) => accion('tarea-eliminar', { id }),

      agregarParcela: (parcela) => accion('parcela-agregar', parcela),
      sembrar: (siembra) => accion('sembrar', siembra),
      regar: (id) => accion('regar', { id }),
      cosechar: (id, kilos) => accion('cosechar', { id, kilos }),

      // Si se eligió una foto, se sube en cuanto el animal existe.
      async agregarVaca(vaca, archivo) {
        const r = await accion('vaca-agregar', vaca)
        const nueva = r && archivo && r.granja.vacas.find((v) => v.arete === vaca.arete.trim())
        if (nueva) {
          try {
            await enviar(`/fotos/vacas/${nueva.id}`, await prepararFoto(archivo), api.subirFoto)
          } catch (e) {
            setAviso({ id: Date.now(), mensaje: e.message, error: true })
          }
        }
        return r
      },
      agregarRaza: (nombre) => accion('raza-agregar', { nombre }),
      agregarEstadoVaca: (nombre) => accion('estado-agregar', { nombre }),
      cambiarEstadoVaca: (id, estadoVaca) => accion('vaca-estado', { id, estado: estadoVaca }),
      // Un examen puede llevar una foto o un resultado de laboratorio: se adjunta en cuanto la anotación existe.
      async anotarVaca(id, tipo, datos, archivo) {
        const r = await accion('vaca-anotar', { ...datos, id, tipo })
        const examen = r && archivo && r.granja.vacas.find((v) => v.id === id)?.historial.find((h) => h.tipo === 'examen' && !h.foto)
        if (examen) {
          try {
            await enviar(`/examenes/${examen.id}/foto`, await prepararFoto(archivo), api.subirFoto)
          } catch (e) {
            setAviso({ id: Date.now(), mensaje: e.message, error: true })
          }
        }
        return r
      },
      vacunarGrupo: (datos) => accion('vacunar-grupo', datos),

      agregarPersona: (p) => accion('persona-agregar', p),
      marcarAsistencia: (id, asistencia) => accion('asistencia', { id, asistencia }),

      anotar: (tipo, texto) => accion('anotar', { tipo, texto }),

      agregarArea: (area) => accion('area-agregar', area),
      editarArea: (area) => accion('area-editar', area),
      eliminarArea: (id) => accion('area-eliminar', { id }),

      async subirFoto(tabla, id, archivo) {
        let foto
        try {
          foto = await prepararFoto(archivo)
        } catch (e) {
          setAviso({ id: Date.now(), mensaje: e.message, error: true })
          return false
        }
        return enviar(`/fotos/${tabla}/${id}`, foto, api.subirFoto)
      },
      quitarFoto: (tabla, id) => enviar(`/fotos/${tabla}/${id}/quitar`),
    }
  }, [estado, aviso, enviar, cargar])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useGranja = () => useContext(Contexto)
