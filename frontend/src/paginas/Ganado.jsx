import { useEffect, useState } from 'react'
import { Baby, BellRing, Camera, FileDown, FlaskConical, Heart, HeartPulse, Milk, Pill, Plus, Search, ShieldAlert, Stethoscope, Syringe, Weight, Bug } from 'lucide-react'
import { DIAS_GESTACION, fotoVaca, GRUPOS_ANOTACION, SALUD, TIPOS_ANOTACION_VACA } from '../datos/catalogos.js'
import { urlFoto } from '../api.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { diasEntre, fechaCompleta, fechaCorta, hoy, sumarDias } from '../estado/fechas.js'
import { CambiarFoto, Campo, Encabezado, Filtros, leerFormulario, Panel } from '../componentes/Base.jsx'
import { Foto } from '../componentes/Dibujos.jsx'

const edad = (nacimiento) => {
  const meses = Math.floor(diasEntre(nacimiento, hoy()) / 30.44)
  if (meses < 24) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`
  return `${Math.floor(meses / 12)} años`
}
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const OTRA = '__otra__'
const ICONOS = { ordeno: Milk, peso: Weight, vacuna: Syringe, desparasitacion: Bug, salud: Stethoscope, tratamiento: Pill, examen: FlaskConical, celo: Heart, servicio: Heart, prenez: Baby, parto: Baby }
const GRUPO_DE = Object.fromEntries(Object.entries(GRUPOS_ANOTACION).flatMap(([g, tipos]) => tipos.map((t) => [t, g])))
const mayuscula = (t) => t.replace(/^./, (c) => c.toUpperCase())

// Nombres de razas y estados: los fijos y los que se agregaron desde «Registrar animal».
function useNombres() {
  const { razas, estadosVaca } = useGranja()
  const de = (lista) => (id) => lista.find((x) => x.id === id)?.nombre || 'Sin definir'
  return { raza: de(razas), estado: de(estadosVaca) }
}

const cuando = (fecha) => {
  const d = diasEntre(hoy(), fecha)
  if (d === 0) return 'hoy'
  if (d > 0) return d === 1 ? 'mañana' : `en ${d} días`
  return d === -1 ? 'ayer' : `hace ${-d} días`
}

// Dosis que siguen pendientes: la última vez que se puso cada vacuna o desparasitante y que pide otra dosis.
const clave = (h) => `${h.tipo} ${sinTildes(h.detalle).split(/[\s,.;]+/)[0]}`
function dosisPendientes(vaca) {
  const vistas = new Set()
  return vaca.historial.filter((h) => {
    if (h.tipo !== 'vacuna' && h.tipo !== 'desparasitacion') return false
    const k = clave(h)
    if (vistas.has(k)) return false
    vistas.add(k)
    return Boolean(h.proxima)
  }).sort((a, b) => a.proxima.localeCompare(b.proxima))
}
// Fecha probable de parto: el último diagnóstico de preñez, si después no hubo parto.
function partoProbable(vaca) {
  const h = vaca.historial.find((x) => x.tipo === 'prenez' || x.tipo === 'parto')
  return h?.tipo === 'prenez' && h.proxima ? h.proxima : null
}
const tratamientoActivo = (vaca) => vaca.historial.find((h) => h.tipo === 'tratamiento' && h.fin >= hoy())
const pesos = (vaca) => vaca.historial.filter((h) => h.tipo === 'peso').map((h) => ({ fecha: h.fecha, kg: h.valor ?? Number.parseFloat(h.detalle.replace(/\./g, '').replace(',', '.')), condicion: h.condicion })).filter((p) => p.kg > 0).reverse()

// Lo que hay que atender pronto en todo el hato: es el aviso que ve quien entra a Ganado.
function avisos(vacas) {
  const lista = []
  for (const v of vacas) {
    for (const d of dosisPendientes(v)) {
      const dias = diasEntre(hoy(), d.proxima)
      if (dias <= 14) lista.push({ id: v.id, urgente: dias < 0, orden: dias, Icono: d.tipo === 'vacuna' ? Syringe : Bug, texto: `${v.nombre}: ${dias < 0 ? 'dosis vencida' : 'próxima dosis'} ${cuando(d.proxima)}`, detalle: d.detalle })
    }
    if (v.retiroLeche) lista.push({ id: v.id, urgente: true, orden: -1, Icono: ShieldAlert, texto: `${v.nombre}: leche en retiro hasta el ${fechaCorta(v.retiroLeche)}`, detalle: 'No destinar la leche a consumo.' })
    if (v.retiroCarne) lista.push({ id: v.id, urgente: true, orden: -1, Icono: ShieldAlert, texto: `${v.nombre}: carne en retiro hasta el ${fechaCorta(v.retiroCarne)}`, detalle: 'No vender ni faenar.' })
    const t = tratamientoActivo(v)
    if (t) lista.push({ id: v.id, orden: 0, Icono: Pill, texto: `${v.nombre}: en tratamiento hasta el ${fechaCorta(t.fin)}`, detalle: `${t.detalle}. ${t.tratamiento || ''}` })
    const parto = partoProbable(v)
    if (parto && diasEntre(hoy(), parto) <= 21) lista.push({ id: v.id, orden: diasEntre(hoy(), parto), Icono: Baby, texto: `${v.nombre}: parto probable ${cuando(parto)}`, detalle: fechaCompleta(parto) })
  }
  return lista.sort((a, b) => a.orden - b.orden)
}

function Anotar({ vaca }) {
  const { anotarVaca, puede, fotosActivas } = useGranja()
  const todo = puede('ganado')
  const permitido = (k) => (k !== 'ordeno' ? true : todo && vaca.estado === 'ordeno')
  const [tipo, setTipo] = useState(todo ? (vaca.estado === 'ordeno' ? 'ordeno' : 'peso') : 'salud')
  const actual = permitido(tipo) ? tipo : 'peso'
  const [guardando, setGuardando] = useState(false)
  const ultimoServicio = vaca.historial.find((h) => h.tipo === 'servicio')
  const guardar = async (e) => {
    const form = e.currentTarget
    const { adjunto, ...datos } = leerFormulario(e)
    setGuardando(true)
    const ok = await anotarVaca(vaca.id, actual, datos, adjunto instanceof File && adjunto.size ? adjunto : null)
    setGuardando(false)
    if (ok) form.reset()
  }
  const texto = (etiqueta, ejemplo, max = 500) => <Campo etiqueta={etiqueta}><input id="va-valor" name="valor" required pattern=".*\S.*" maxLength={max} placeholder={ejemplo} /></Campo>
  return (
    <section className="kx-anotar">
      <div className="kx-anotar-tope">
        <h3>Anotar en el kardex</h3>
        <label className="selector">Tipo
          <select id="va-tipo" value={actual} onChange={(e) => setTipo(e.target.value)}>
            {Object.entries(GRUPOS_ANOTACION).map(([grupo, tipos]) => (
              <optgroup key={grupo} label={grupo}>{tipos.filter(permitido).map((k) => <option key={k} value={k}>{TIPOS_ANOTACION_VACA[k]}</option>)}</optgroup>
            ))}
          </select>
        </label>
      </div>
      <form key={actual} onSubmit={guardar}>
        {actual === 'ordeno' && <Campo etiqueta="Litros"><input id="va-valor" name="valor" required type="number" min="0.1" max="200" step="0.1" inputMode="decimal" /></Campo>}
        {actual === 'ordeno' && vaca.retiroLeche && <p className="kx-alerta"><ShieldAlert size={18} aria-hidden="true" />Leche en retiro hasta el {fechaCompleta(vaca.retiroLeche)}: no destinarla a consumo.</p>}
        {actual === 'peso' && (
          <div className="dos">
            <Campo etiqueta="Kilos"><input id="va-valor" name="valor" required type="number" min="1" max="3000" step="0.1" inputMode="decimal" /></Campo>
            <Campo etiqueta="Condición corporal, de 1 a 5 (opcional)"><select id="va-cc" name="condicion" defaultValue=""><option value="">Sin evaluar</option>{[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => <option key={n} value={n}>{n.toLocaleString('es')}{n === 1 ? ', muy flaca' : n === 3 ? ', ideal' : n === 5 ? ', obesa' : ''}</option>)}</select></Campo>
          </div>
        )}
        {(actual === 'vacuna' || actual === 'desparasitacion') && (
          <div className="dos">
            {texto(actual === 'vacuna' ? 'Vacuna y dosis' : 'Producto y dosis', actual === 'vacuna' ? 'Ej.: brucelosis, dosis única' : 'Ej.: ivermectina 1%, 10 ml')}
            <Campo etiqueta="Próxima dosis (opcional)"><input id="va-proxima" name="proxima" type="date" min={sumarDias(hoy(), 1)} /></Campo>
          </div>
        )}
        {actual === 'salud' && <>
          <div className="dos">
            {texto('¿Qué se observó?', 'Ej.: cojea de la pata derecha', 400)}
            <Campo etiqueta="Estado de salud"><select id="va-salud" name="salud" defaultValue={vaca.salud}>{Object.entries(SALUD).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
          </div>
          <Campo etiqueta="Indicaciones (opcional)"><input id="va-trat" name="tratamiento" maxLength="300" placeholder="Ej.: reposo y revisar en 3 días" /></Campo>
        </>}
        {actual === 'tratamiento' && <>
          <div className="dos">
            {texto('Medicamento', 'Ej.: oxitetraciclina', 200)}
            <Campo etiqueta="Dosis"><input id="va-dosis" name="dosis" required pattern=".*\S.*" maxLength="200" placeholder="Ej.: 10 ml cada 24 h" /></Campo>
          </div>
          <div className="dos">
            <Campo etiqueta="Días de tratamiento"><input id="va-dias" name="dias" type="number" min="1" max="365" step="1" required inputMode="numeric" /></Campo>
            <Campo etiqueta="Retiro de leche hasta (opcional)"><input id="va-rl" name="retiroLeche" type="date" min={sumarDias(hoy(), 1)} /></Campo>
            <Campo etiqueta="Retiro de carne hasta (opcional)"><input id="va-rc" name="retiroCarne" type="date" min={sumarDias(hoy(), 1)} /></Campo>
          </div>
          <p className="nota">El animal queda «En tratamiento». Mientras dure el retiro, el sistema avisa que no se debe consumir la leche ni vender el animal.</p>
        </>}
        {actual === 'examen' && <>
          {texto('Examen y resultado', 'Ej.: hemograma, valores normales')}
          {fotosActivas && <Campo etiqueta="Foto o resultado de laboratorio (opcional)"><input id="va-adj" name="adjunto" type="file" accept="image/jpeg,image/png,image/webp" /></Campo>}
        </>}
        {actual === 'celo' && texto('Observaciones', 'Ej.: celo evidente, monta a otras vacas')}
        {actual === 'servicio' && texto('Inseminación o monta', 'Ej.: inseminación, pajuela Holstein 7H123')}
        {actual === 'prenez' && <>
          <div className="dos">
            <Campo etiqueta="Resultado"><select id="va-res" name="resultado" defaultValue="prenada"><option value="prenada">Preñada</option><option value="vacia">Vacía</option></select></Campo>
            <Campo etiqueta="Fecha probable de parto"><input id="va-proxima" name="proxima" type="date" min={sumarDias(hoy(), 1)} defaultValue={ultimoServicio && sumarDias(ultimoServicio.fecha, DIAS_GESTACION) > hoy() ? sumarDias(ultimoServicio.fecha, DIAS_GESTACION) : ''} /></Campo>
          </div>
          {texto('Método y observaciones', 'Ej.: palpación, 60 días')}
          {ultimoServicio && <p className="nota">Último servicio: {fechaCompleta(ultimoServicio.fecha)}. La fecha de parto se propone a {DIAS_GESTACION} días.</p>}
        </>}
        {actual === 'parto' && texto('Detalle del parto', 'Ej.: ternera sana, 34 kg')}
        <button className="boton principal" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </section>
  )
}

// Evolución del peso: una línea con los últimos controles.
function CurvaPeso({ puntos }) {
  if (puntos.length < 2) return <p>{puntos.length ? 'Con un control más se dibuja la evolución.' : 'Sin controles de peso.'}</p>
  const ult = puntos.slice(-12)
  const [min, max] = [Math.min(...ult.map((p) => p.kg)), Math.max(...ult.map((p) => p.kg))]
  const x = (i) => 6 + (i * 208) / (ult.length - 1)
  const y = (kg) => 50 - ((kg - min) / (max - min || 1)) * 40
  const cambio = Math.round((ult.at(-1).kg - ult[0].kg) * 10) / 10
  return (
    <>
      <svg className="kx-curva" viewBox="0 0 220 58" role="img" aria-label={`Peso de ${ult[0].kg} a ${ult.at(-1).kg} kg`}>
        <polyline points={ult.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.500" strokeLinejoin="round" strokeLinecap="round" />
        {ult.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.kg)} r={i === ult.length - 1 ? 4 : 2.500} fill="currentColor"><title>{`${fechaCompleta(p.fecha)}: ${p.kg.toLocaleString('es')} kg`}</title></circle>)}
      </svg>
      <p>{cambio >= 0 ? '+' : ''}{cambio.toLocaleString('es')} kg desde el {fechaCorta(ult[0].fecha)}, en {ult.length} controles.</p>
    </>
  )
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
// Abre el diálogo de impresión con el kardex en una hoja limpia: desde ahí se guarda como PDF.
function imprimirKardex(vaca, nombres) {
  const fila = (h) => `<tr><td>${esc(fechaCompleta(h.fecha))}</td><td>${esc(TIPOS_ANOTACION_VACA[h.tipo])}</td><td>${esc(h.detalle)}${h.tratamiento ? `<br><i>${h.tipo === 'tratamiento' ? 'Dosis' : 'Indicaciones'}:</i> ${esc(h.tratamiento)}` : ''}${h.fin ? `<br><i>Termina:</i> ${esc(fechaCompleta(h.fin))}` : ''}${h.retiroLeche ? `<br><i>Retiro de leche hasta:</i> ${esc(fechaCompleta(h.retiroLeche))}` : ''}${h.retiroCarne ? `<br><i>Retiro de carne hasta:</i> ${esc(fechaCompleta(h.retiroCarne))}` : ''}${h.proxima ? `<br><i>${h.tipo === 'prenez' ? 'Parto probable' : 'Próxima dosis'}:</i> ${esc(fechaCompleta(h.proxima))}` : ''}</td><td>${esc(h.autor || '')}</td></tr>`
  const tabla = (titulo, filas) => (filas.length ? `<h2>${titulo}</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Anotó</th></tr></thead><tbody>${filas.map(fila).join('')}</tbody></table>` : '')
  const de = (grupo) => vaca.historial.filter((h) => GRUPOS_ANOTACION[grupo].includes(h.tipo) && h.tipo !== 'ordeno')
  const dato = (n, v) => `<div><small>${n}</small><b>${esc(v)}</b></div>`
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Kardex de ${esc(vaca.nombre)} (${esc(vaca.arete)})</title><style>
    @page { margin: 16mm; } body { font: 12px/1.45 system-ui, 'Segoe UI', sans-serif; color: #0e1f38; margin: 0; }
    header { display: flex; gap: 18px; align-items: center; border-bottom: 3px solid #ffc42e; padding-bottom: 12px; }
    header img.logo { width: 54px; height: 54px; } header img.foto { width: 120px; height: 90px; object-fit: cover; border-radius: 8px; margin-left: auto; }
    h1 { margin: 0; font-size: 24px; } h1 small { display: block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #55627a; font-weight: 600; }
    .datos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; } .datos div { border: 1px solid #e9dec6; border-radius: 8px; padding: 6px 10px; }
    small { display: block; font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; color: #55627a; } b { font-size: 13px; }
    h2 { font-size: 14px; margin: 18px 0 6px; } table { width: 100%; border-collapse: collapse; } th, td { text-align: left; vertical-align: top; padding: 5px 8px; border-bottom: 1px solid #e9dec6; }
    th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; color: #55627a; } tr { break-inside: avoid; } td:first-child { white-space: nowrap; }
    footer { margin-top: 22px; font-size: 10px; color: #55627a; }
  </style></head><body>
    <header><img class="logo" src="${location.origin}/icono-192.png" alt=""><h1><small>Granja El Morocho · Kardex del animal</small>${esc(vaca.nombre)}</h1><img class="foto" src="${new URL(fotoVaca(vaca), location.href).href}" alt=""></header>
    <div class="datos">${dato('Arete', vaca.arete)}${dato('Raza', nombres.raza(vaca.raza))}${dato('Estado', nombres.estado(vaca.estado))}${dato('Salud', SALUD[vaca.salud])}${dato('Nacimiento', fechaCompleta(vaca.nacimiento))}${dato('Edad', edad(vaca.nacimiento))}${dato('Peso', `${vaca.peso.toLocaleString('es')} kg`)}${dato('Retiro', vaca.retiroLeche || vaca.retiroCarne ? [vaca.retiroLeche && `leche hasta ${fechaCorta(vaca.retiroLeche)}`, vaca.retiroCarne && `carne hasta ${fechaCorta(vaca.retiroCarne)}`].filter(Boolean).join(', ') : 'Ninguno')}</div>
    ${tabla('Sanidad: vacunas, desparasitaciones, revisiones, tratamientos y exámenes', de('Sanidad'))}${tabla('Reproducción', de('Reproducción'))}${tabla('Peso y condición corporal', de('Producción'))}
    <footer>Emitido el ${esc(fechaCompleta(hoy()))} desde el sistema de la granja El Morocho.</footer>
  </body></html>`
  const marco = Object.assign(document.createElement('iframe'), { className: 'oculto', title: 'Kardex para imprimir' })
  marco.setAttribute('aria-hidden', 'true')
  document.body.append(marco)
  marco.srcdoc = html
  marco.onload = async () => {
    await Promise.all([...marco.contentDocument.images].map((i) => i.decode().catch(() => {})))
    marco.contentWindow.onafterprint = () => marco.remove()
    marco.contentWindow.focus()
    marco.contentWindow.print()
  }
}

function Kardex({ vaca, alCerrar }) {
  const { cambiarEstadoVaca, puede, estadosVaca } = useGranja()
  const nombres = useNombres()
  const [ver, setVer] = useState('Sanidad')
  const revisiones = vaca.historial.filter((h) => h.tipo === 'salud')
  const vacunas = vaca.historial.filter((h) => h.tipo === 'vacuna' || h.tipo === 'desparasitacion')
  const dosis = dosisPendientes(vaca)
  const tratamiento = tratamientoActivo(vaca)
  const parto = partoProbable(vaca)
  const repro = vaca.historial.find((h) => GRUPOS_ANOTACION.Reproducción.includes(h.tipo))
  const curva = pesos(vaca)
  const condicion = curva.findLast((p) => p.condicion)
  const lista = vaca.historial.filter((h) => ver === 'todo' || (GRUPO_DE[h.tipo] === ver && (ver !== 'Producción' || h.tipo === 'peso')))
  const filtros = [['Sanidad', 'Historial médico'], ['Reproducción', 'Reproducción'], ['Producción', 'Peso'], ['todo', 'Todo']]
  return (
    <Panel titulo={`Kardex de ${vaca.nombre}`} alCerrar={alCerrar} clase="kardex">
      <div className="kx-cabeza">
        <Foto src={fotoVaca(vaca)} className="kx-foto">
          <span className={`chip e-${vaca.estado}`}>{nombres.estado(vaca.estado)}</span>
          <span className="kx-nombre"><small>Arete {vaca.arete}</small><strong>{vaca.nombre}</strong></span>
        </Foto>
        <div className="kx-lado">
          <div className="kx-datos">
            <div><small>Raza</small><b>{nombres.raza(vaca.raza)}</b></div>
            <div><small>Edad</small><b>{edad(vaca.nacimiento)}</b></div>
            <div><small>Nacimiento</small><b>{fechaCompleta(vaca.nacimiento)}</b></div>
            <div><small>Peso</small><b>{vaca.peso.toLocaleString('es')} kg</b></div>
            <div><small>Condición corporal</small><b>{condicion ? `${condicion.condicion.toLocaleString('es')} de 5` : 'Sin evaluar'}</b></div>
            <div><small>Leche hoy</small><b>{vaca.estado !== 'ordeno' ? 'No aplica' : vaca.litrosHoy == null ? 'Pendiente' : `${vaca.litrosHoy.toLocaleString('es')} L`}</b></div>
          </div>
          {puede('ganado') && (
            <Campo etiqueta="Estado">
              <select id="va-estado" value={vaca.estado} onChange={(e) => cambiarEstadoVaca(vaca.id, e.target.value)}>
                {estadosVaca.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </Campo>
          )}
          <div className="acciones kx-botones">
            <CambiarFoto tabla="vacas" id={vaca.id} tiene={Boolean(vaca.foto)} />
            <button type="button" className="boton chico" onClick={() => imprimirKardex(vaca, nombres)}><FileDown size={16} />Imprimir o guardar PDF</button>
          </div>
        </div>
      </div>

      {(vaca.retiroLeche || vaca.retiroCarne) && (
        <p className="kx-alerta grande"><ShieldAlert size={22} aria-hidden="true" /><span><strong>Animal en retiro.</strong> {[vaca.retiroLeche && `No destinar la leche a consumo hasta el ${fechaCompleta(vaca.retiroLeche)}`, vaca.retiroCarne && `no vender ni faenar hasta el ${fechaCompleta(vaca.retiroCarne)}`].filter(Boolean).join('; ').replace(/^n/, 'N')}.</span></p>
      )}

      <div className="kx-tarjetas">
        <article className={`kx-tarjeta s-${vaca.salud}`}>
          <header><HeartPulse size={20} aria-hidden="true" /><span>Estado de salud</span></header>
          <strong>{SALUD[vaca.salud]}</strong>
          {tratamiento && <p><em>{tratamiento.detalle}.</em> {tratamiento.tratamiento}. Termina el {fechaCorta(tratamiento.fin)}.</p>}
          {revisiones[0] ? <p>Última revisión {cuando(revisiones[0].fecha)}: {revisiones[0].detalle}</p> : !tratamiento && <p>Sin revisiones anotadas.</p>}
        </article>
        <article className={`kx-tarjeta ${dosis[0] && dosis[0].proxima < hoy() ? 's-tratamiento' : ''}`}>
          <header><Syringe size={20} aria-hidden="true" /><span>Vacunas y desparasitación</span></header>
          <strong>{dosis[0] ? (dosis[0].proxima < hoy() ? `Dosis vencida ${cuando(dosis[0].proxima)}` : `Próxima dosis ${cuando(dosis[0].proxima)}`) : `${vacunas.length} ${vacunas.length === 1 ? 'aplicada' : 'aplicadas'}`}</strong>
          {dosis.slice(0, 3).map((d) => <p key={d.id}><em>{fechaCorta(d.proxima)}:</em> {d.detalle}</p>)}
          {!dosis.length && (vacunas[0] ? <p>Última {cuando(vacunas[0].fecha)}: {vacunas[0].detalle}. Sin próxima dosis programada.</p> : <p>Sin vacunas anotadas.</p>)}
        </article>
        <article className="kx-tarjeta s-repro">
          <header><Baby size={20} aria-hidden="true" /><span>Reproducción</span></header>
          <strong>{parto ? `Parto probable ${cuando(parto)}` : repro ? TIPOS_ANOTACION_VACA[repro.tipo] : 'Sin registros'}</strong>
          {parto && <p>{fechaCompleta(parto)}</p>}
          {repro ? <p>{mayuscula(cuando(repro.fecha))}: {repro.detalle}</p> : <p>Aquí aparecen el celo, la inseminación o monta, la preñez y el parto.</p>}
        </article>
        <article className="kx-tarjeta s-peso">
          <header><Weight size={20} aria-hidden="true" /><span>Peso y condición</span></header>
          <strong>{vaca.peso.toLocaleString('es')} kg</strong>
          <CurvaPeso puntos={curva} />
        </article>
      </div>

      {(puede('ganado') || puede('salud')) && <Anotar vaca={vaca} />}

      <div className="bloque-titulo kx-titulo"><h3>Historial</h3><Filtros etiqueta="Qué ver" opciones={filtros} valor={ver} alCambiar={setVer} /></div>
      <ol className="kx-linea">
        {lista.slice(0, 80).map((h) => {
          const Icono = ICONOS[h.tipo] || Stethoscope
          return (
            <li key={h.id} className={`t-${h.tipo}`}>
              <span className="kx-icono"><Icono size={18} aria-hidden="true" /></span>
              <div>
                <header><strong>{TIPOS_ANOTACION_VACA[h.tipo]}</strong><time>{fechaCompleta(h.fecha)}</time></header>
                <p>{h.detalle}</p>
                {h.tratamiento && <p><em>{h.tipo === 'tratamiento' ? 'Dosis' : 'Indicaciones'}:</em> {h.tratamiento}</p>}
                {h.fin && <p><em>Termina:</em> {fechaCompleta(h.fin)}</p>}
                {(h.retiroLeche || h.retiroCarne) && <p><em>Retiro:</em> {[h.retiroLeche && `leche hasta el ${fechaCompleta(h.retiroLeche)}`, h.retiroCarne && `carne hasta el ${fechaCompleta(h.retiroCarne)}`].filter(Boolean).join(', ')}</p>}
                {h.proxima && <p><em>{h.tipo === 'prenez' ? 'Parto probable' : 'Próxima dosis'}:</em> {fechaCompleta(h.proxima)}</p>}
                {h.foto && <a className="kx-adjunto" href={urlFoto(h.foto)} target="_blank" rel="noreferrer"><img src={urlFoto(h.foto)} alt="Adjunto del examen" loading="lazy" /><span>Ver adjunto</span></a>}
                {h.autor && <small>Anotó {h.autor}</small>}
              </div>
            </li>
          )
        })}
        {!lista.length && <li className="kx-vacio"><p>Sin anotaciones de este tipo todavía.</p></li>}
      </ol>
    </Panel>
  )
}

// La misma vacuna o desparasitación para muchos animales de una vez.
function Grupo({ alCerrar }) {
  const { vacas, vacunarGrupo, estadosVaca } = useGranja()
  const nombres = useNombres()
  const [elegidas, setElegidas] = useState(() => new Set(vacas.map((v) => v.id)))
  const alternar = (id) => setElegidas((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const guardar = async (e) => {
    const d = leerFormulario(e)
    if (await vacunarGrupo({ tipo: d.tipo, valor: d.valor, proxima: d.proxima, ids: [...elegidas] })) alCerrar()
  }
  return (
    <Panel titulo="Vacunar en grupo" alCerrar={alCerrar} clase="ancho">
      <form onSubmit={guardar}>
        <div className="dos">
          <Campo etiqueta="Qué se aplica"><select id="gr-tipo" name="tipo"><option value="vacuna">Vacuna</option><option value="desparasitacion">Desparasitación</option></select></Campo>
          <Campo etiqueta="Próxima dosis (opcional)"><input id="gr-prox" name="proxima" type="date" min={sumarDias(hoy(), 1)} /></Campo>
        </div>
        <Campo etiqueta="Producto y dosis"><input id="gr-valor" name="valor" required pattern=".*\S.*" maxLength="500" placeholder="Ej.: fiebre aftosa, dosis de campaña" /></Campo>
        <div className="bloque-titulo"><h3>{elegidas.size} de {vacas.length} animales</h3>
          <div className="acciones">
            <button type="button" className="boton chico" onClick={() => setElegidas(new Set(vacas.map((v) => v.id)))}>Todos</button>
            <button type="button" className="boton chico" onClick={() => setElegidas(new Set())}>Ninguno</button>
            <label className="selector">Solo<select id="gr-estado" value="" onChange={(e) => e.target.value && setElegidas(new Set(vacas.filter((v) => v.estado === e.target.value).map((v) => v.id)))}><option value="">por estado…</option>{estadosVaca.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
          </div>
        </div>
        <ul className="gr-lista">
          {vacas.map((v) => (
            <li key={v.id}><label><input type="checkbox" checked={elegidas.has(v.id)} onChange={() => alternar(v.id)} /><span><strong>{v.nombre}</strong><small>Arete {v.arete}, {nombres.estado(v.estado)}</small></span></label></li>
          ))}
        </ul>
        <button className="boton principal" disabled={!elegidas.size}>Anotar en {elegidas.size} kardex</button>
      </form>
    </Panel>
  )
}

// Selector que deja agregar una opción que no está: la nueva queda guardada para todos.
function ConOtra({ id, name, etiqueta, opciones, alAgregar, nueva }) {
  const [valor, setValor] = useState(opciones[0]?.id)
  const [nombre, setNombre] = useState('')
  const [espera, setEspera] = useState(null)
  useEffect(() => {
    const creada = espera && opciones.find((o) => o.nombre.toLowerCase() === espera.toLowerCase())
    if (creada) { setValor(creada.id); setEspera(null); setNombre('') }
  }, [opciones, espera])
  const agregar = async () => {
    const n = nombre.trim()
    if (!n) return
    const ya = opciones.find((o) => o.nombre.toLowerCase() === n.toLowerCase())
    if (ya) { setValor(ya.id); setNombre(''); return }
    if (await alAgregar(n)) setEspera(n)
  }
  return (
    <div className="con-otra">
      <Campo etiqueta={etiqueta}>
        <select id={id} name={name} value={valor} onChange={(e) => setValor(e.target.value)}>
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          {alAgregar && <option value={OTRA}>＋ {nueva}…</option>}
        </select>
      </Campo>
      {valor === OTRA && (
        <div className="en-linea otra-nueva">
          <Campo etiqueta={nueva}><input id={`${id}-nueva`} value={nombre} maxLength="40" autoFocus onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar() } }} /></Campo>
          <button type="button" className="boton" onClick={agregar}>Agregar</button>
        </div>
      )}
    </div>
  )
}

function Alta({ alCerrar }) {
  const { agregarVaca, agregarRaza, agregarEstadoVaca, vacas, razas, estadosVaca, puede, fotosActivas } = useGranja()
  const [error, setError] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [vista, setVista] = useState(null)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    if (!archivo) return setVista(null)
    const url = URL.createObjectURL(archivo)
    setVista(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])
  const guardar = async (e) => {
    const d = leerFormulario(e)
    if (d.raza === OTRA || d.estado === OTRA) return setError('Escribe el nombre nuevo y toca «Agregar» antes de registrar.')
    if (vacas.some((v) => v.arete === d.arete.trim())) return setError(`El arete ${d.arete} ya existe. Usa otro número.`)
    setGuardando(true)
    const ok = await agregarVaca({ ...d, peso: Number(d.peso) }, archivo)
    setGuardando(false)
    if (ok) alCerrar()
  }
  return (
    <Panel titulo="Registrar animal" alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        {puede('fotos') && fotosActivas && (
          <label className="foto-alta">
            {vista ? <img src={vista} alt="Foto elegida" /> : <span><Camera size={26} aria-hidden="true" />Subir foto del animal</span>}
            {vista && <b>Cambiar foto</b>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="oculto" onChange={(e) => setArchivo(e.target.files[0] || null)} />
          </label>
        )}
        <div className="dos">
          <Campo etiqueta="Nombre"><input id="al-nombre" name="nombre" required pattern=".*\S.*" /></Campo>
          <Campo etiqueta="Número de arete"><input id="al-arete" name="arete" required pattern=".*\S.*" inputMode="numeric" onChange={() => setError('')} /></Campo>
        </div>
        <ConOtra id="al-raza" name="raza" etiqueta="Raza" opciones={razas} alAgregar={agregarRaza} nueva="Agregar otra raza" />
        <ConOtra id="al-estado" name="estado" etiqueta="Estado" opciones={estadosVaca} alAgregar={agregarEstadoVaca} nueva="Agregar otro estado" />
        <div className="dos">
          <Campo etiqueta="Nacimiento"><input id="al-nac" type="date" name="nacimiento" max={hoy()} required /></Campo>
          <Campo etiqueta="Peso (kg)"><input id="al-peso" type="number" name="peso" min="1" max="3000" step="0.1" required inputMode="decimal" /></Campo>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton principal" disabled={guardando}>{guardando ? 'Registrando…' : 'Registrar'}</button>
      </form>
    </Panel>
  )
}

export default function Ganado() {
  const { vacas, puede, estadosVaca } = useGranja()
  const nombres = useNombres()
  const [filtro, setFiltro] = useState('todas')
  const [busca, setBusca] = useState('')
  const [abierta, setAbierta] = useState(null)
  const [alta, setAlta] = useState(false)
  const [grupo, setGrupo] = useState(false)
  const pendientes = avisos(vacas)
  const porOrdenar = vacas.filter((v) => v.estado === 'ordeno' && v.litrosHoy == null).length
  const visibles = vacas.filter((v) => (filtro === 'todas' || v.estado === filtro) && sinTildes(`${v.nombre} ${v.arete}`).includes(sinTildes(busca.trim())))
  const vaca = vacas.find((v) => v.id === abierta)

  return (
    <div className="pagina">
      <Encabezado titulo="Ganado" detalle={`${vacas.length} animales. ${porOrdenar ? `Faltan ${porOrdenar} por ordeñar hoy.` : 'El ordeño de hoy está completo.'}`}>
        {(puede('ganado') || puede('salud')) && vacas.length > 0 && <button type="button" className="boton" onClick={() => setGrupo(true)}><Syringe size={20} />Vacunar en grupo</button>}
        {puede('ganado') && <button type="button" className="boton principal" onClick={() => setAlta(true)}><Plus size={20} />Registrar animal</button>}
      </Encabezado>
      {pendientes.length > 0 && (
        <section className="avisos-sanidad" aria-label="Avisos de sanidad">
          <h2><BellRing size={20} aria-hidden="true" />Para atender pronto <small>{pendientes.length}</small></h2>
          <ul>
            {pendientes.slice(0, 8).map((p, i) => (
              <li key={i}><button type="button" className={p.urgente ? 'urgente' : ''} onClick={() => setAbierta(p.id)}><p.Icono size={18} aria-hidden="true" /><span><strong>{p.texto}</strong><small>{p.detalle}</small></span></button></li>
            ))}
          </ul>
          {pendientes.length > 8 && <p className="nota">Y {pendientes.length - 8} más. Se ven al abrir cada kardex.</p>}
        </section>
      )}
      <div className="herramientas">
        <label className="buscador"><Search size={20} aria-hidden="true" /><input id="buscar-vaca" type="search" placeholder="Buscar nombre o arete" aria-label="Buscar nombre o arete" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <Filtros etiqueta="Estado" valor={filtro} alCambiar={setFiltro} opciones={[
          ['todas', 'Todas', vacas.length],
          ...estadosVaca.map((e) => [e.id, e.nombre, vacas.filter((v) => v.estado === e.id).length]).filter(([, , n], i) => n || estadosVaca[i].fija),
        ]} />
      </div>
      <div className="vacas">
        {visibles.map((v) => (
          <Foto key={v.id} as="button" type="button" src={fotoVaca(v)} className="vaca" onClick={() => setAbierta(v.id)}>
            <span className="vaca-chips">
              <span className={`chip e-${v.estado}`}>{v.estado === 'ordeno' && v.litrosHoy == null ? 'Por ordeñar' : nombres.estado(v.estado)}</span>
              {v.salud !== 'sana' && v.estado !== v.salud && <span className={`chip s-${v.salud}`}><HeartPulse size={14} aria-hidden="true" />{SALUD[v.salud]}</span>}
              {(v.retiroLeche || v.retiroCarne) && <span className="chip s-tratamiento"><ShieldAlert size={14} aria-hidden="true" />En retiro</span>}
            </span>
            <span className="vaca-pie">
              <strong>{v.nombre}</strong>
              <small>Arete {v.arete}, {nombres.raza(v.raza)}</small>
              <span className="vaca-datos"><span><small>Leche hoy</small><b>{v.estado !== 'ordeno' ? 'No aplica' : v.litrosHoy == null ? 'Pendiente' : `${v.litrosHoy.toLocaleString('es')} L`}</b></span><span><small>Peso</small><b>{v.peso.toLocaleString('es')} kg</b></span></span>
            </span>
          </Foto>
        ))}
      </div>
      {!visibles.length && <p className="vacio">Ningún animal coincide. Prueba con otro nombre o quita el filtro.</p>}
      {vaca && <Kardex vaca={vaca} alCerrar={() => setAbierta(null)} />}
      {alta && <Alta alCerrar={() => setAlta(false)} />}
      {grupo && <Grupo alCerrar={() => setGrupo(false)} />}
    </div>
  )
}
