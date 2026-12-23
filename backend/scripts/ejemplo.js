// Datos de ejemplo del prototipo, calculados alrededor de la fecha actual.
const { hoy, sumarDias } = require('../src/util');

function crearSemilla() {
  const h = hoy()
  const d = (n) => sumarDias(h, n)

  const personal = [
    ['p1', 'Ramiro Quispe', 'capataz', 'presente', -2900],
    ['p2', 'Teresa Mamani', 'ordenador', 'presente', -1480],
    ['p3', 'Julián Rojas', 'vaquero', 'presente', -2100],
    ['p4', 'Wilson Choque', 'vaquero', 'presente', -640],
    ['p5', 'Elena Vargas', 'veterinario', 'presente', -910],
    ['p6', 'Mario Flores', 'tractorista', 'presente', -1720],
    ['p7', 'Rosa Condori', 'peon', 'presente', -380],
    ['p8', 'Hugo Salazar', 'peon', 'permiso', -820],
    ['p9', 'Nelly Ortiz', 'peon', 'presente', -210],
    ['p10', 'Óscar Peña', 'peon', 'falta', -95],
  ].map(([id, nombre, rol, asistencia, ingreso], i) => ({
    id, nombre, rol, asistencia, ingreso: d(ingreso), telefono: `555-01${20 + i}`,
  }))

  const parcelas = [
    ['a1', 'La Loma', 3.2, 'maiz', -78, 120, -2, 'p7'],
    ['a2', 'El Molino', 2.4, 'trigo', -121, 130, -4, 'p6'],
    ['a3', 'Río Abajo', 1.8, 'alfalfa', -31, 60, -1, 'p9'],
    ['a4', 'La Huerta', 0.9, 'tomate', -52, 90, -6, 'p7'],
    ['a5', 'Tres Piedras', 2.1, 'papa', -14, 110, -3, 'p8'],
    ['a6', 'El Bajío', 1.6, null, 0, 0, 0, null],
    ['a7', 'Los Sauces', 1.3, 'cebolla', -90, 140, -2, 'p9'],
    ['a8', 'La Punta', 2.0, null, 0, 0, 0, null],
  ].map(([id, nombre, ha, cultivo, siembra, dias, riego, responsable]) => ({
    id, nombre, ha, cultivo, responsable,
    siembra: cultivo && d(siembra),
    cosecha: cultivo && d(siembra + dias),
    riego: cultivo && d(riego),
  }))

  const vacas = [
    ['v1', '014', 'Lucera', 'holstein', 'ordeno', -1900, 562, 24],
    ['v2', '021', 'Canela', 'jersey', 'ordeno', -1540, 418, 19],
    ['v3', '027', 'Paloma', 'holstein', 'ordeno', -1310, 548, 26],
    ['v4', '030', 'Morocha', 'pardo', 'prenada', -1700, 590, 0],
    ['v5', '033', 'Estrella', 'criolla', 'ordeno', -1220, 431, 14],
    ['v6', '036', 'Manchitas', 'holstein', 'tratamiento', -1100, 520, 0],
    ['v7', '038', 'Miel', 'jersey', 'ordeno', -1050, 402, null],
    ['v8', '041', 'Chola', 'criolla', 'seca', -2300, 455, 0],
    ['v9', '044', 'Nube', 'holstein', 'ordeno', -980, 533, null],
    ['v10', '047', 'Avellana', 'pardo', 'ordeno', -960, 571, 21],
    ['v11', '052', 'Pecas', 'holstein', 'ternera', -110, 118, 0],
    ['v12', '053', 'Tita', 'jersey', 'ternera', -64, 71, 0],
  ].map(([id, arete, nombre, raza, estado, nacimiento, peso, litrosHoy]) => ({
    id, arete, nombre, raza, estado, nacimiento: d(nacimiento), peso, litrosHoy,
    historial: [
      { fecha: d(-9), tipo: 'peso', detalle: `${peso} kg` },
      { fecha: d(-40), tipo: 'vacuna', detalle: 'Fiebre aftosa, dosis de campaña', proxima: d(140) },
    ],
  }))
  const historial = (id, entrada) => vacas.find((v) => v.id === id).historial.unshift(entrada)
  historial('v6', { fecha: d(-2), tipo: 'salud', detalle: 'Mastitis leve (en tratamiento)', tratamiento: 'Antibiótico intramamario 5 días, leche descartada.' })
  historial('v4', { fecha: d(-6), tipo: 'salud', detalle: 'Control de preñez: todo en orden, octavo mes.' })
  historial('v11', { fecha: d(-110), tipo: 'parto', detalle: 'Nació de Paloma (027)' })

  const eventos = [
    [0, '05:30', 'Ordeño de la mañana', 'ganado', 'p2', true],
    [0, '08:00', 'Regar La Huerta', 'cultivo', 'p7', false],
    [0, '09:30', 'Curación de Manchitas', 'ganado', 'p5', false],
    [0, '10:00', 'Arreglar cerco del potrero norte', 'general', 'p4', false],
    [0, '16:30', 'Ordeño de la tarde', 'ganado', 'p2', false],
    [1, '07:00', 'Mover vacas al potrero sur', 'ganado', 'p3', false],
    [1, '09:00', 'Preparar suelo en El Bajío', 'cultivo', 'p6', false],
    [2, '08:00', 'Abonar La Loma', 'cultivo', 'p9', false],
    [3, '10:00', 'Fin del tratamiento de Manchitas', 'ganado', 'p5', false],
    [4, '15:00', 'Pago de la semana', 'personal', 'p1', false],
    [6, '08:30', 'Vacunar terneras', 'ganado', 'p5', false],
    [7, '07:30', 'Revisar cosechadora', 'general', 'p6', false],
    [9, '06:30', 'Cosecha de trigo en El Molino', 'cultivo', 'p6', false],
    [11, '09:00', 'Reunión con todo el equipo', 'personal', 'p1', false],
    [15, '10:00', 'Control de preñez de Morocha', 'ganado', 'p5', false],
    [24, '08:00', 'Parto estimado de Morocha', 'ganado', 'p3', false],
    [29, '06:30', 'Cosecha de alfalfa en Río Abajo', 'cultivo', 'p9', false],
    [38, '06:30', 'Cosecha de tomate en La Huerta', 'cultivo', 'p7', false],
    [42, '06:30', 'Cosecha de maíz en La Loma', 'cultivo', 'p7', false],
    [50, '06:30', 'Cosecha de cebolla en Los Sauces', 'cultivo', 'p9', false],
    [96, '06:30', 'Cosecha de papa en Tres Piedras', 'cultivo', 'p8', false],
    [-1, '08:00', 'Regar Río Abajo', 'cultivo', 'p9', true],
    [-2, '11:00', 'Revisar a Manchitas', 'ganado', 'p5', true],
    [-3, '07:00', 'Regar Tres Piedras', 'cultivo', 'p8', true],
    [-5, '15:00', 'Compra de sal mineral', 'general', 'p1', true],
  ].map(([dia, hora, titulo, tipo, responsable, hecho], i) => ({
    id: `e${i}`, fecha: d(dia), hora, titulo, tipo, responsable, hecho,
  }))

  const registro = [
    [0, '06:50', 'ganado', 'Ordeño de la mañana: 5 vacas, 104 litros.'],
    [0, '06:15', 'personal', 'Hugo Salazar avisó permiso médico.'],
    [-1, '17:40', 'cultivo', 'Riego en Río Abajo.'],
    [-1, '09:20', 'general', 'Llegaron 40 sacos de alimento balanceado.'],
    [-2, '11:30', 'ganado', 'Manchitas (036) empieza tratamiento por mastitis leve.'],
    [-2, '08:10', 'cultivo', 'Riego en La Loma y Los Sauces.'],
    [-3, '10:00', 'cultivo', 'Se regó y aporcó Tres Piedras.'],
    [-5, '16:00', 'general', 'Compra de sal mineral para el ganado.'],
    [-6, '10:45', 'ganado', 'Control de preñez de Morocha (030): todo en orden.'],
    [-14, '12:00', 'cultivo', 'Siembra de papa en Tres Piedras, 2,1 ha.'],
  ].map(([dia, hora, tipo, texto], i) => ({ id: `r${i}`, fecha: d(dia), hora, tipo, texto }))

  const litros = [131, 134, 129, 137, 140, 136, 142, 139, 144, 141, 138, 146, 143]
  return { d, personal, parcelas, vacas, eventos, registro, litros }
}

async function cargarEjemplo(con) {
  const [[{ n }]] = await con.query('SELECT (SELECT COUNT(*) FROM personal) + (SELECT COUNT(*) FROM parcelas) + (SELECT COUNT(*) FROM vacas) + (SELECT COUNT(*) FROM registro) AS n')
  if (n) return false
  const s = crearSemilla()
  // "creado" da el orden de las listas.
  const creado = (i) => `2026-01-01 08:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`
  const poner = (tabla, fila) => con.query('INSERT INTO ?? SET ?', [tabla, fila])
  await con.beginTransaction()
  try {
    for (const [i, { asistencia, ...p }] of s.personal.entries()) {
      await poner('personal', { ...p, creado: creado(i) })
      await poner('asistencia', { id: `${p.id}-${hoy()}`, persona_id: p.id, fecha: hoy(), estado: asistencia })
    }
    for (const [i, p] of s.parcelas.entries()) await poner('parcelas', { ...p, creado: creado(i) })
    const lecheras = s.vacas.filter((v) => v.estado === 'ordeno')
    for (const [i, { litrosHoy, historial, ...v }] of s.vacas.entries()) {
      await poner('vacas', { ...v, salud: v.estado === 'tratamiento' ? 'tratamiento' : 'sana', creado: creado(s.vacas.length - i) })
      for (const [j, nota] of historial.entries()) await poner('anotaciones_vaca', { id: `${v.id}-h${j}`, vaca_id: v.id, ...nota })
      if (litrosHoy) await poner('anotaciones_vaca', { id: `${v.id}-hoy`, vaca_id: v.id, fecha: hoy(), tipo: 'ordeno', litros: litrosHoy, detalle: `${litrosHoy} litros` })
    }
    // La producción de cada día se reparte entre las vacas en ordeño.
    for (const [i, total] of s.litros.entries()) {
      for (const [j, v] of lecheras.entries()) {
        const l = Math.floor(total / lecheras.length) + (j < total % lecheras.length ? 1 : 0)
        await poner('anotaciones_vaca', { id: `${v.id}-o${i}`, vaca_id: v.id, fecha: s.d(i - s.litros.length), tipo: 'ordeno', litros: l, detalle: `${l} litros` })
      }
    }
    for (const e of s.eventos) {
      const parcela = e.titulo.startsWith('Cosecha de') ? s.parcelas.find((p) => e.titulo.endsWith(` en ${p.nombre}`)) : null
      await poner('eventos', { ...e, hecho: e.hecho ? 1 : 0, parcela_id: parcela ? parcela.id : null })
    }
    for (const r of s.registro) await poner('registro', r)
    await con.commit()
    return true
  } catch (e) {
    await con.rollback()
    throw e
  }
}

module.exports = { cargarEjemplo }
