import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { CULTIVOS, TIPOS_ANOTACION_VACA } from '../datos/catalogos.js'
import { crearSemilla } from '../datos/semilla.js'
import { ahora, hoy } from './fechas.js'

const Contexto = createContext(null)
const CLAVE = 'granja-el-morocho'
const nuevoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export const litrosDeHoy = (vacas) => vacas.reduce((s, v) => s + (v.litrosHoy || 0), 0)

// Al cambiar de día se cierra la producción anterior y se reinician ordeño y asistencia.
function abrirDia(datos) {
  if (datos.dia === hoy()) return datos
  return {
    ...datos,
    dia: hoy(),
    produccion: [...datos.produccion, { fecha: datos.dia, litros: litrosDeHoy(datos.vacas) }],
    vacas: datos.vacas.map((v) => ({ ...v, litrosHoy: v.estado === 'ordeno' ? null : 0 })),
    personal: datos.personal.map((p) => ({ ...p, asistencia: null })),
  }
}

function cargar() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE))
    if (guardado?.dia) return abrirDia(guardado)
  } catch {
    // Sin almacenamiento disponible se trabaja con los datos de ejemplo.
  }
  return crearSemilla()
}

export function ProveedorGranja({ children }) {
  const [datos, setDatos] = useState(cargar)
  const [aviso, setAviso] = useState(null)

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(datos))
    } catch {
      // El prototipo sigue funcionando aunque no pueda guardar.
    }
  }, [datos])

  // Todas las acciones pasan por aquí: cambian los datos, anotan en el registro
  // y ofrecen deshacer. Al conectar el backend, este es el punto que llamará a la API.
  const aplicar = useCallback((mensaje, cambio, anotacion) => {
    const previo = datos
    let nuevo = { ...previo, ...cambio(previo) }
    if (anotacion) {
      const entrada = { id: nuevoId(), fecha: hoy(), hora: ahora(), ...anotacion }
      nuevo = { ...nuevo, registro: [entrada, ...nuevo.registro] }
    }
    setDatos(nuevo)
    setAviso({ id: nuevoId(), mensaje, deshacer: () => { setDatos(previo); setAviso(null) } })
  }, [datos])

  const valor = useMemo(() => {
    const parcela = (id) => datos.parcelas.find((p) => p.id === id)
    const vaca = (id) => datos.vacas.find((v) => v.id === id)
    const persona = (id) => datos.personal.find((p) => p.id === id)
    const editar = (lista, id, campos) => lista.map((x) => (x.id === id ? { ...x, ...campos } : x))

    return {
      ...datos,
      persona,
      aviso,
      cerrarAviso: () => setAviso(null),

      alternarTarea(id) {
        const t = datos.eventos.find((e) => e.id === id)
        aplicar(
          t.hecho ? 'Tarea marcada como pendiente' : 'Tarea terminada',
          (d) => ({ eventos: editar(d.eventos, id, { hecho: !t.hecho }) }),
          t.hecho ? null : { tipo: t.tipo, texto: `Tarea terminada: ${t.titulo}.` },
        )
      },
      agregarEvento(evento) {
        aplicar('Agregado al calendario', (d) => ({
          eventos: [...d.eventos, { id: nuevoId(), hecho: false, ...evento }],
        }))
      },
      eliminarEvento(id) {
        aplicar('Eliminado del calendario', (d) => ({ eventos: d.eventos.filter((e) => e.id !== id) }))
      },

      sembrar({ id, cultivo, siembra, cosecha, responsable }) {
        const p = parcela(id)
        const nombre = CULTIVOS[cultivo].nombre
        aplicar(
          `${nombre} en ${p.nombre}. La cosecha ya está en el calendario`,
          (d) => ({
            parcelas: editar(d.parcelas, id, { cultivo, siembra, cosecha, responsable, riego: siembra }),
            eventos: [...d.eventos, {
              id: nuevoId(), fecha: cosecha, hora: '06:30', tipo: 'cultivo', responsable, hecho: false,
              titulo: `Cosecha de ${nombre.toLowerCase()} en ${p.nombre}`,
            }],
          }),
          { tipo: 'cultivo', texto: `Siembra de ${nombre.toLowerCase()} en ${p.nombre}, ${p.ha.toLocaleString('es')} ha.` },
        )
      },
      regar(id) {
        aplicar('Riego anotado', (d) => ({ parcelas: editar(d.parcelas, id, { riego: hoy() }) }),
          { tipo: 'cultivo', texto: `Riego en ${parcela(id).nombre}.` })
      },
      cosechar(id, kilos) {
        const p = parcela(id)
        const nombre = CULTIVOS[p.cultivo].nombre.toLowerCase()
        aplicar(
          `Cosecha anotada. ${p.nombre} queda libre`,
          (d) => ({
            parcelas: editar(d.parcelas, id, { cultivo: null, siembra: null, cosecha: null, riego: null, responsable: null }),
            eventos: editar(d.eventos, d.eventos.find((e) => !e.hecho && e.titulo === `Cosecha de ${nombre} en ${p.nombre}`)?.id, { hecho: true }),
          }),
          { tipo: 'cultivo', texto: `Cosecha de ${nombre} en ${p.nombre}: ${Number(kilos).toLocaleString('es')} kg.` },
        )
      },

      agregarVaca(v) {
        aplicar(`${v.nombre} ya está en el ganado`, (d) => ({
          vacas: [{ id: nuevoId(), litrosHoy: v.estado === 'ordeno' ? null : 0, historial: [], ...v }, ...d.vacas],
        }), { tipo: 'ganado', texto: `Alta de ${v.nombre} (${v.arete}).` })
      },
      cambiarEstadoVaca(id, estado, nombreEstado) {
        aplicar(`${vaca(id).nombre}: ${nombreEstado.toLowerCase()}`, (d) => ({
          vacas: editar(d.vacas, id, { estado, litrosHoy: estado === 'ordeno' ? null : 0 }),
        }), { tipo: 'ganado', texto: `${vaca(id).nombre} (${vaca(id).arete}) pasa a: ${nombreEstado.toLowerCase()}.` })
      },
      anotarVaca(id, tipo, valorAnotado) {
        const v = vaca(id)
        const campos = {}
        let detalle = valorAnotado
        if (tipo === 'ordeno') {
          campos.litrosHoy = (v.litrosHoy || 0) + Number(valorAnotado)
          detalle = `${Number(valorAnotado).toLocaleString('es')} litros`
        }
        if (tipo === 'peso') {
          campos.peso = Number(valorAnotado)
          detalle = `${Number(valorAnotado).toLocaleString('es')} kg`
        }
        campos.historial = [{ fecha: hoy(), tipo, detalle }, ...v.historial]
        aplicar('Anotado en la ficha', (d) => ({ vacas: editar(d.vacas, id, campos) }),
          { tipo: 'ganado', texto: `${TIPOS_ANOTACION_VACA[tipo]} de ${v.nombre} (${v.arete}): ${detalle}` })
      },

      agregarPersona(p) {
        aplicar(`${p.nombre} ya está en el equipo`, (d) => ({
          personal: [...d.personal, { id: nuevoId(), asistencia: null, ingreso: hoy(), ...p }],
        }), { tipo: 'personal', texto: `Ingresa al equipo ${p.nombre}.` })
      },
      marcarAsistencia(id, asistencia, nombreEstado) {
        aplicar(`${persona(id).nombre}: ${nombreEstado.toLowerCase()}`,
          (d) => ({ personal: editar(d.personal, id, { asistencia }) }),
          { tipo: 'personal', texto: `Asistencia de ${persona(id).nombre}: ${nombreEstado.toLowerCase()}.` })
      },

      anotar(tipo, texto) {
        aplicar('Anotado en el registro', () => ({}), { tipo, texto })
      },
      restablecer() {
        aplicar('Datos de ejemplo restablecidos', () => crearSemilla())
      },
    }
  }, [datos, aviso, aplicar])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useGranja = () => useContext(Contexto)
