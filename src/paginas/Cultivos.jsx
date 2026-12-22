import { useState } from 'react'
import { Droplets, Plus, Sprout, Wheat } from 'lucide-react'
import { CULTIVOS, fotoParcela } from '../datos/catalogos.js'
import { useGranja } from '../estado/GranjaContext.jsx'
import { diasEntre, fechaCompleta, hoy, relativa, sumarDias } from '../estado/fechas.js'
import { CambiarFoto, Campo, Encabezado, leerFormulario, Panel, SelectorPersona } from '../componentes/Base.jsx'
import { Foto, IconoCultivo } from '../componentes/Dibujos.jsx'

const etapa = (a) => (a >= 1 ? 'Lista para cosechar' : a > 0.75 ? 'Madurando' : a > 0.35 ? 'Creciendo' : 'Brotando')

function FormularioSiembra({ parcelaInicial, alCerrar, alSembrar }) {
  const { parcelas, sembrar } = useGranja()
  const libres = parcelas.filter((p) => !p.cultivo)
  const [cultivo, setCultivo] = useState('maiz')
  const [siembra, setSiembra] = useState(hoy())
  const [cosecha, setCosecha] = useState(sumarDias(hoy(), CULTIVOS.maiz.dias))
  const calcular = (c, s) => { if (s) setCosecha(sumarDias(s, CULTIVOS[c].dias)) }

  return (
    <Panel titulo="Sembrar" alCerrar={alCerrar}>
      {!libres.length ? <p>No quedan parcelas libres. Cosecha una para volver a sembrar.</p> : (
        <form onSubmit={(e) => { const d = leerFormulario(e); sembrar(d); alSembrar(d.id); alCerrar() }}>
          <fieldset><legend>Cultivo</legend>
            <div className="opciones-cultivo">
              {Object.entries(CULTIVOS).map(([id, c]) => (
                <label key={id} style={{ '--c': c.color }}>
                  <input type="radio" name="cultivo" value={id} checked={cultivo === id} onChange={() => { setCultivo(id); calcular(id, siembra) }} />
                  <IconoCultivo cultivo={id} /><strong>{c.nombre}</strong><small>unos {c.dias} días</small>
                </label>
              ))}
            </div>
          </fieldset>
          <Campo etiqueta="Parcela">
            <select id="si-parcela" name="id" defaultValue={parcelaInicial}>{libres.map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.ha.toLocaleString('es')} ha)</option>)}</select>
          </Campo>
          <div className="dos">
            <Campo etiqueta="Fecha de siembra"><input id="si-siembra" type="date" name="siembra" required max={hoy()} value={siembra} onChange={(e) => { setSiembra(e.target.value); calcular(cultivo, e.target.value) }} /></Campo>
            <Campo etiqueta="Cosecha estimada"><input id="si-cosecha" type="date" name="cosecha" required min={siembra && sumarDias(siembra, 1)} value={cosecha} onChange={(e) => setCosecha(e.target.value)} /></Campo>
          </div>
          <Campo etiqueta="Responsable"><SelectorPersona id="si-resp" /></Campo>
          <button className="boton principal"><Sprout size={20} />Sembrar {CULTIVOS[cultivo].nombre.toLowerCase()}</button>
        </form>
      )}
    </Panel>
  )
}

function FormularioCosecha({ parcela, alCerrar }) {
  const { cosechar } = useGranja()
  return (
    <Panel titulo={`Cosechar ${parcela.nombre}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => { cosechar(parcela.id, leerFormulario(e).kilos); alCerrar() }}>
        <Campo etiqueta="Kilos cosechados"><input id="co-kilos" type="number" name="kilos" min="0.1" max="10000000" step="0.1" required inputMode="decimal" /></Campo>
        <p>La parcela quedará libre para una nueva siembra.</p>
        <button className="boton principal"><Wheat size={20} />Guardar cosecha</button>
      </form>
    </Panel>
  )
}

function FormularioParcela({ alCerrar }) {
  const { agregarParcela } = useGranja()
  return (
    <Panel titulo="Nueva parcela" alCerrar={alCerrar}>
      <form onSubmit={(e) => { agregarParcela(leerFormulario(e)); alCerrar() }}>
        <Campo etiqueta="Nombre"><input id="pa-nombre" name="nombre" required pattern=".*\S.*" maxLength="60" placeholder="Ej.: La Loma" /></Campo>
        <Campo etiqueta="Superficie (hectáreas)"><input id="pa-ha" type="number" name="ha" min="0.01" max="100000" step="0.01" required inputMode="decimal" /></Campo>
        <button className="boton principal"><Plus size={20} />Agregar parcela</button>
      </form>
    </Panel>
  )
}

export default function Cultivos() {
  const { parcelas, persona, regar, puede } = useGranja()
  const edita = puede('cultivos')
  const [elegida, setElegida] = useState(null)
  const [panel, setPanel] = useState(null)
  const p = parcelas.find((x) => x.id === elegida) ?? parcelas.find((x) => x.cultivo) ?? parcelas[0]
  const c = CULTIVOS[p?.cultivo]
  const avance = c ? Math.max(0, diasEntre(p.siembra, hoy()) / Math.max(1, diasEntre(p.siembra, p.cosecha))) : 0
  const sembradas = parcelas.filter((x) => x.cultivo).reduce((s, x) => s + x.ha, 0)
  const total = parcelas.reduce((s, x) => s + x.ha, 0)
  const ha = (n) => n.toLocaleString('es', { maximumFractionDigits: 1 })

  return (
    <div className="pagina">
      <Encabezado titulo="Cultivos" detalle={`${ha(sembradas)} de ${ha(total)} hectáreas sembradas. Toca una parcela para verla.`}>
        {edita && <button type="button" className="boton" onClick={() => setPanel('parcela')}><Plus size={20} />Nueva parcela</button>}
        {p && edita && <button type="button" className="boton principal" onClick={() => setPanel('sembrar')}><Sprout size={20} />Sembrar</button>}
      </Encabezado>
      {!p && <p className="vacio">Todavía no hay parcelas.{edita && ' Agrega la primera con «Nueva parcela».'}</p>}
      {p && <div className="cultivos">
        <div className="parcelas">
          {parcelas.map((x) => {
            const cx = CULTIVOS[x.cultivo]
            const av = cx ? Math.min(100, Math.max(0, (diasEntre(x.siembra, hoy()) / Math.max(1, diasEntre(x.siembra, x.cosecha))) * 100)) : 0
            return (
              <Foto key={x.id} as="button" type="button" src={fotoParcela(x)} className={`parcela ${cx ? '' : 'libre'}`} aria-pressed={p.id === x.id} onClick={() => setElegida(x.id)}>
                <span className={`chip ${cx ? '' : 'amarillo'}`}>{cx ? <><span className="solo-ancho">Cosecha</span>{relativa(x.cosecha)}</> : 'Libre'}</span>
                <span className="parcela-pie"><strong>{x.nombre}</strong><small>{cx ? `${cx.nombre}, ${ha(x.ha)} ha` : `${ha(x.ha)} ha para sembrar`}</small>{cx && <span className="avance"><i style={{ width: `${av}%` }} /></span>}</span>
              </Foto>
            )
          })}
        </div>
        <section className="ficha ficha-parcela" aria-live="polite">
          <Foto src={fotoParcela(p)} className="ficha-cabeza"><div><h2>{p.nombre}</h2><p>{c ? c.nombre : 'Libre para sembrar'}</p></div></Foto>
          <CambiarFoto tabla="parcelas" id={p.id} tiene={Boolean(p.foto)} />
          {c ? (
            <>
              <p className="etapa"><strong>{etapa(avance)}</strong><span>{Math.min(100, Math.round(avance * 100))}%</span></p>
              <span className="avance"><i style={{ width: `${Math.min(100, avance * 100)}%` }} /></span>
              <dl>
                <div><dt>Superficie</dt><dd>{ha(p.ha)} ha</dd></div>
                <div><dt>Siembra</dt><dd>{fechaCompleta(p.siembra)}</dd></div>
                <div><dt>Cosecha estimada</dt><dd>{fechaCompleta(p.cosecha)}</dd></div>
                <div><dt>Último riego</dt><dd>{relativa(p.riego)}</dd></div>
                <div><dt>Responsable</dt><dd>{persona(p.responsable)?.nombre ?? 'Sin asignar'}</dd></div>
              </dl>
              {edita && <div className="acciones">
                <button type="button" className="boton principal" onClick={() => regar(p.id)}><Droplets size={20} />Anotar riego</button>
                <button type="button" className="boton" onClick={() => setPanel('cosechar')}><Wheat size={20} />Cosechar</button>
              </div>}
            </>
          ) : (
            <>
              <dl><div><dt>Superficie</dt><dd>{ha(p.ha)} ha</dd></div></dl>
              {edita && <button type="button" className="boton principal" onClick={() => setPanel('sembrar')}><Sprout size={20} />Sembrar aquí</button>}
            </>
          )}
        </section>
      </div>}
      {panel === 'parcela' && <FormularioParcela alCerrar={() => setPanel(null)} />}
      {panel === 'sembrar' && <FormularioSiembra parcelaInicial={c ? undefined : p.id} alSembrar={setElegida} alCerrar={() => setPanel(null)} />}
      {panel === 'cosechar' && <FormularioCosecha parcela={p} alCerrar={() => setPanel(null)} />}
    </div>
  )
}
