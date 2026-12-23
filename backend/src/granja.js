// Lectura del estado de la granja y acciones. Cada acción corre en una transacción,
// escribe en el registro y guarda las filas anteriores para poder deshacerla.
const crypto = require('crypto');
const { transaccion } = require('./db');
const C = require('./catalogos');
const { HttpError, mal, hoy, ahora, sumarDias, numero, texto, opcion, fecha, hora, cantidad } = require('./util');

const TABLAS = new Set(['areas', 'razas', 'estados_vaca', 'personal', 'asistencia', 'parcelas', 'cosechas', 'vacas', 'anotaciones_vaca', 'eventos', 'registro']);
const nuevoId = () => crypto.randomBytes(12).toString('hex');
const MINUTOS_DESHACER = 10;

// Permiso que pide cada acción (las filas de la matriz están en catalogos.js).
const PERMISO = {
  'tarea-agregar': 'calendario', 'tarea-marcar': 'calendario', 'tarea-eliminar': 'calendario',
  'parcela-agregar': 'cultivos', sembrar: 'cultivos', regar: 'cultivos', cosechar: 'cultivos',
  'vaca-agregar': 'ganado', 'vaca-estado': 'ganado', 'raza-agregar': 'ganado', 'estado-agregar': 'ganado',
  // Con «salud» (el veterinario) solo se anotan vacunas y revisiones; lo demás pide «ganado».
  'vaca-anotar': ['ganado', 'salud'], 'vacunar-grupo': ['ganado', 'salud'],
  'persona-agregar': 'personal', asistencia: 'personal',
  anotar: 'registro',
  'area-agregar': 'areas', 'area-editar': 'areas', 'area-eliminar': 'areas',
};

// Sin el permiso «granja» (el veterinario) solo viaja el ganado: ni personal, ni cultivos, ni calendario, ni registro.
async function leerEstado(con, usuario) {
  const todo = usuario.permisos.includes('granja');
  const dia = hoy();
  const q = async (sql, p = []) => (await con.query(sql, p))[0];
  const areas = await q('SELECT id, nombre, color, fija FROM areas ORDER BY fija DESC, creado, id');
  const personal = await q(`SELECT p.id, p.nombre, p.rol, p.telefono, p.ingreso, p.documento, p.correo, p.matricula, p.especialidad, p.foto_id AS foto, a.estado AS asistencia
    FROM personal p LEFT JOIN asistencia a ON a.persona_id = p.id AND a.fecha = ? WHERE ? ORDER BY p.creado, p.id`, [dia, todo]);
  const parcelas = await q('SELECT id, nombre, ha, cultivo, siembra, cosecha, riego, responsable, foto_id AS foto FROM parcelas WHERE ? ORDER BY creado, id', [todo]);
  const razas = await q('SELECT id, nombre, fija FROM razas ORDER BY fija DESC, nombre');
  const estadosVaca = await q('SELECT id, nombre, fija FROM estados_vaca ORDER BY fija DESC, creado, nombre');
  const vacas = await q('SELECT id, arete, nombre, raza, estado, salud, nacimiento, peso, foto_id AS foto FROM vacas ORDER BY creado DESC, id');
  // Los ordeños se acumulan rápido: de ellos solo viajan los últimos 60 días.
  const notas = await q(`SELECT n.id, n.vaca_id, n.fecha, n.tipo, n.detalle, n.litros, n.valor, n.condicion, n.tratamiento, n.proxima, n.fin,
      n.retiro_leche AS retiroLeche, n.retiro_carne AS retiroCarne, n.foto_id AS foto, u.nombre AS autor
    FROM anotaciones_vaca n LEFT JOIN usuarios u ON u.id = n.usuario_id
    WHERE n.tipo <> 'ordeno' OR n.fecha >= ? ORDER BY n.fecha DESC, n.creado DESC, n.id`, [sumarDias(dia, -60)]);
  const eventos = await q(`SELECT id, fecha, hora, titulo, tipo, responsable, hecho FROM eventos
    WHERE ? AND (hecho = 0 OR fecha >= ?) ORDER BY fecha, hora`, [todo, sumarDias(dia, -365)]);
  const registro = await q(`SELECT r.id, r.fecha, r.hora, r.tipo, r.texto, u.nombre AS autor
    FROM registro r LEFT JOIN usuarios u ON u.id = r.usuario_id WHERE ? ORDER BY r.fecha DESC, r.hora DESC, r.creado DESC LIMIT 500`, [todo]);
  const produccion = await q(`SELECT fecha, SUM(litros) AS litros FROM anotaciones_vaca
    WHERE ? AND tipo = 'ordeno' AND fecha BETWEEN ? AND ? GROUP BY fecha ORDER BY fecha`, [todo, sumarDias(dia, -13), sumarDias(dia, -1)]);

  const porVaca = new Map(vacas.map((v) => [v.id, { ...v, peso: Number(v.peso), litrosHoy: null, retiroLeche: null, retiroCarne: null, historial: [] }]));
  for (const n of notas) {
    const v = porVaca.get(n.vaca_id);
    const { vaca_id: _, litros, valor, condicion, ...nota } = n;
    // Solo viajan los datos que la anotación tiene: la mayoría son ordeños y pesos sin nada más.
    v.historial.push(Object.fromEntries(Object.entries({ ...nota, valor: valor == null ? null : Number(valor), condicion: condicion == null ? null : Number(condicion) }).filter(([k, x]) => x != null || k === 'autor')));
    for (const [campo, clave] of [['retiroLeche', 'retiroLeche'], ['retiroCarne', 'retiroCarne']]) if (n[campo] && n[campo] >= dia && n[campo] > (v[clave] || '')) v[clave] = n[campo];
    if (n.tipo === 'ordeno' && n.fecha === dia) v.litrosHoy = Math.round(((v.litrosHoy || 0) + Number(n.litros)) * 10) / 10;
  }
  return {
    dia,
    areas: areas.map((a) => ({ ...a, fija: Boolean(a.fija) })),
    personal,
    parcelas: parcelas.map((p) => ({ ...p, ha: Number(p.ha) })),
    razas: razas.map((r) => ({ ...r, fija: Boolean(r.fija) })),
    estadosVaca: estadosVaca.map((e) => ({ ...e, fija: Boolean(e.fija) })),
    vacas: [...porVaca.values()],
    eventos: eventos.map((e) => ({ ...e, hecho: Boolean(e.hecho) })),
    registro,
    produccion: produccion.map((p) => ({ fecha: p.fecha, litros: Number(p.litros) })),
  };
}

class Accion {
  constructor(con, usuario) {
    this.con = con;
    this.usuario = usuario;
    this.filas = [];
  }

  async fila(tabla, id) {
    if (!TABLAS.has(tabla)) throw new Error(`Tabla no permitida: ${tabla}`);
    if (typeof id !== 'string') return null;
    return (await this.con.query('SELECT * FROM ?? WHERE id = ? FOR UPDATE', [tabla, id]))[0][0] || null;
  }

  async buscar(tabla, id, falta) {
    const f = await this.fila(tabla, id);
    if (!f) throw new HttpError(404, falta);
    return f;
  }

  async insertar(tabla, campos) {
    const id = campos.id || nuevoId();
    await this.con.query('INSERT INTO ?? SET ?', [tabla, { ...campos, id }]);
    this.filas.push({ tabla, id, antes: null, despues: await this.fila(tabla, id) });
    return id;
  }

  async editar(tabla, antes, campos) {
    await this.con.query('UPDATE ?? SET ? WHERE id = ?', [tabla, campos, antes.id]);
    this.filas.push({ tabla, id: antes.id, antes, despues: await this.fila(tabla, antes.id) });
  }

  async borrar(tabla, antes) {
    await this.con.query('DELETE FROM ?? WHERE id = ?', [tabla, antes.id]);
    this.filas.push({ tabla, id: antes.id, antes, despues: null });
  }

  anotar(tipo, t) {
    return this.insertar('registro', { fecha: hoy(), hora: ahora(), tipo, texto: t, usuario_id: this.usuario.id });
  }

  async area(id) {
    return (await this.buscar('areas', id, 'Esa área ya no existe. Elige otra.')).id;
  }

  // El responsable es opcional: vacío = sin asignar.
  async responsable(id) {
    if (id === undefined || id === null || id === '') return null;
    return (await this.buscar('personal', id, 'Esa persona ya no está en el equipo.')).id;
  }
}

// Cada acción recibe (a: Accion, d: datos del cuerpo) y devuelve el mensaje para la pantalla.
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : mal('El color no es válido.'));

// Valida una anotación del kardex y devuelve sus columnas. Aplica al animal lo que la anotación cambia.
const opcional = (v, que, max) => (typeof v === 'string' && v.trim() ? texto(v, que, max) : null);
const futura = (v, que) => {
  if (!v) return null;
  const f = fecha(v, que);
  if (f <= hoy()) mal(`${que} debe ser una fecha futura.`);
  return f;
};
async function anotacion(a, v, tipo, d) {
  const n = { detalle: null };
  if (tipo === 'ordeno') {
    if (v.estado !== 'ordeno') throw new HttpError(409, `${v.nombre} no está en ordeño.`);
    n.litros = cantidad(d.valor, 'Los litros', 200);
    n.detalle = `${numero(n.litros)} litros`;
    const [[r]] = await a.con.query("SELECT DATE_FORMAT(MAX(retiro_leche), '%Y-%m-%d') AS hasta FROM anotaciones_vaca WHERE vaca_id = ? AND retiro_leche >= ?", [v.id, hoy()]);
    v.retiro = r.hasta;
  } else if (tipo === 'peso') {
    n.valor = cantidad(d.valor, 'El peso', 3000);
    n.detalle = `${numero(n.valor)} kg`;
    if (d.condicion !== undefined && d.condicion !== '') {
      n.condicion = Number(d.condicion);
      if (!(n.condicion >= 1 && n.condicion <= 5) || (n.condicion * 2) % 1) mal('La condición corporal va de 1 a 5, de medio en medio punto.');
      n.detalle += `, condición corporal ${numero(n.condicion)}`;
    }
    await a.editar('vacas', v, { peso: n.valor });
  } else if (tipo === 'tratamiento') {
    const dias = Number(d.dias);
    if (!Number.isInteger(dias) || dias < 1 || dias > 365) mal('Los días de tratamiento van de 1 a 365.');
    const medicamento = texto(d.valor, 'el medicamento', 200);
    n.tratamiento = texto(d.dosis, 'la dosis', 200);
    n.fin = sumarDias(hoy(), dias - 1);
    n.retiro_leche = futura(d.retiroLeche, 'El retiro de leche');
    n.retiro_carne = futura(d.retiroCarne, 'El retiro de carne');
    n.detalle = `${medicamento}, ${dias} ${dias === 1 ? 'día' : 'días'}`;
    if (v.salud !== 'tratamiento') await a.editar('vacas', v, { salud: 'tratamiento' });
  } else {
    n.detalle = texto(d.valor, 'el detalle', 500);
  }
  if (tipo === 'vacuna' || tipo === 'desparasitacion') n.proxima = futura(d.proxima, 'La próxima dosis');
  if (tipo === 'prenez') {
    const prenada = d.resultado !== 'vacia';
    n.detalle = `${prenada ? 'Preñada' : 'Vacía'}. ${n.detalle}`.slice(0, 500);
    if (prenada) n.proxima = futura(d.proxima, 'La fecha probable de parto');
  }
  if (tipo === 'salud') {
    n.tratamiento = opcional(d.tratamiento, 'el tratamiento', 300);
    const salud = opcion(d.salud ?? v.salud, C.SALUD, 'El estado de salud');
    if (salud !== v.salud) await a.editar('vacas', v, { salud });
    n.detalle = `${n.detalle} (${C.SALUD[salud].toLowerCase()})`.slice(0, 500);
  }
  return n;
}

const ACCIONES = {
  async 'tarea-agregar'(a, d) {
    const r = await a.responsable(d.responsable);
    await a.insertar('eventos', {
      titulo: texto(d.titulo, 'el título', 160), fecha: fecha(d.fecha, 'El día'), hora: hora(d.hora),
      tipo: await a.area(d.tipo), responsable: r, hecho: 0,
    });
    return 'Agregado al calendario';
  },
  async 'tarea-marcar'(a, d) {
    const t = await a.buscar('eventos', d.id, 'Esa tarea ya no existe.');
    if (typeof d.hecho !== 'boolean') mal('Falta indicar si la tarea está hecha.');
    if (Boolean(t.hecho) !== d.hecho) {
      await a.editar('eventos', t, { hecho: d.hecho ? 1 : 0 });
      if (d.hecho) await a.anotar(t.tipo, `Tarea terminada: ${t.titulo}.`);
    }
    return d.hecho ? 'Tarea terminada' : 'Tarea marcada como pendiente';
  },
  async 'tarea-eliminar'(a, d) {
    await a.borrar('eventos', await a.buscar('eventos', d.id, 'Esa tarea ya no existe.'));
    return 'Eliminado del calendario';
  },

  async 'parcela-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre', 60);
    const ha = cantidad(d.ha, 'La superficie', 100000, 2);
    await a.insertar('parcelas', { nombre, ha });
    await a.anotar('cultivo', `Nueva parcela: ${nombre}, ${numero(ha)} ha.`);
    return `${nombre} ya está en el mapa`;
  },
  async sembrar(a, d) {
    const p = await a.buscar('parcelas', d.id, 'Esa parcela no existe.');
    if (p.cultivo) throw new HttpError(409, `${p.nombre} ya está sembrada.`);
    const cultivo = opcion(d.cultivo, C.CULTIVOS, 'El cultivo');
    const siembra = fecha(d.siembra, 'La fecha de siembra');
    const cosecha = fecha(d.cosecha, 'La fecha de cosecha');
    // Un día de margen por si el reloj de quien anota va adelantado.
    if (siembra > sumarDias(hoy(), 1)) mal('La siembra no puede ser en el futuro.');
    if (cosecha <= siembra) mal('La cosecha debe ser después de la siembra.');
    const r = await a.responsable(d.responsable);
    const nombre = C.CULTIVOS[cultivo];
    await a.editar('parcelas', p, { cultivo, siembra, cosecha, riego: siembra, responsable: r });
    await a.insertar('eventos', {
      titulo: `Cosecha de ${nombre} en ${p.nombre}`, fecha: cosecha, hora: '06:30', tipo: 'cultivo', responsable: r, hecho: 0, parcela_id: p.id,
    });
    await a.anotar('cultivo', `Siembra de ${nombre} en ${p.nombre}, ${numero(p.ha)} ha.`);
    return `${nombre[0].toUpperCase()}${nombre.slice(1)} en ${p.nombre}. La cosecha ya está en el calendario`;
  },
  async regar(a, d) {
    const p = await a.buscar('parcelas', d.id, 'Esa parcela no existe.');
    if (!p.cultivo) throw new HttpError(409, `${p.nombre} no tiene nada sembrado.`);
    await a.editar('parcelas', p, { riego: hoy() });
    await a.anotar('cultivo', `Riego en ${p.nombre}.`);
    return 'Riego anotado';
  },
  async cosechar(a, d) {
    const p = await a.buscar('parcelas', d.id, 'Esa parcela no existe.');
    if (!p.cultivo) throw new HttpError(409, `${p.nombre} no tiene nada sembrado.`);
    const kilos = cantidad(d.kilos, 'Los kilos', 10000000);
    const nombre = C.CULTIVOS[p.cultivo];
    await a.insertar('cosechas', { parcela_id: p.id, cultivo: p.cultivo, siembra: p.siembra, fecha: hoy(), kilos });
    await a.editar('parcelas', p, { cultivo: null, siembra: null, cosecha: null, riego: null, responsable: null });
    const [pendientes] = await a.con.query('SELECT id FROM eventos WHERE parcela_id = ? AND hecho = 0', [p.id]);
    for (const { id } of pendientes) await a.editar('eventos', await a.fila('eventos', id), { hecho: 1 });
    await a.anotar('cultivo', `Cosecha de ${nombre} en ${p.nombre}: ${numero(kilos)} kg.`);
    return `Cosecha anotada. ${p.nombre} queda libre`;
  },

  async 'vaca-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre', 60);
    const arete = texto(d.arete, 'el número de arete', 20);
    const nacimiento = fecha(d.nacimiento, 'El nacimiento');
    if (nacimiento > sumarDias(hoy(), 1)) mal('El nacimiento no puede ser en el futuro.');
    const raza = await a.buscar('razas', d.raza, 'Esa raza ya no existe. Elige otra.');
    const estado = await a.buscar('estados_vaca', d.estado, 'Ese estado ya no existe. Elige otro.');
    await a.insertar('vacas', {
      nombre, arete, nacimiento, raza: raza.id, estado: estado.id, peso: cantidad(d.peso, 'El peso', 3000),
      salud: estado.id === 'tratamiento' ? 'tratamiento' : 'sana',
    });
    await a.anotar('ganado', `Alta de ${nombre} (${arete}).`);
    return `${nombre} ya está en el ganado`;
  },
  async 'vaca-estado'(a, d) {
    const v = await a.buscar('vacas', d.id, 'Ese animal no existe.');
    const estado = await a.buscar('estados_vaca', d.estado, 'Ese estado ya no existe. Elige otro.');
    if (estado.id !== v.estado) {
      await a.editar('vacas', v, { estado: estado.id });
      await a.anotar('ganado', `${v.nombre} (${v.arete}) pasa a: ${estado.nombre.toLowerCase()}.`);
    }
    return `${v.nombre}: ${estado.nombre.toLowerCase()}`;
  },
  async 'raza-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre de la raza', 40);
    await a.insertar('razas', { id: `raza-${nuevoId().slice(0, 12)}`, nombre, fija: 0 });
    return `Raza ${nombre} agregada`;
  },
  async 'estado-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre del estado', 40);
    await a.insertar('estados_vaca', { id: `est-${nuevoId().slice(0, 12)}`, nombre, fija: 0 });
    return `Estado ${nombre} agregado`;
  },
  async 'vaca-anotar'(a, d) {
    const v = await a.buscar('vacas', d.id, 'Ese animal no existe.');
    const tipo = opcion(d.tipo, C.ANOTACIONES, 'El tipo de anotación');
    // El ordeño es trabajo de la granja; todo lo demás también lo anota quien cuida la salud animal.
    if (!a.usuario.permisos.includes('ganado') && tipo === 'ordeno') throw new HttpError(403, 'Tu rol no anota ordeños.');
    const nota = await anotacion(a, v, tipo, d);
    await a.insertar('anotaciones_vaca', { vaca_id: v.id, fecha: hoy(), tipo, ...nota, usuario_id: a.usuario.id });
    await a.anotar('ganado', `${C.ANOTACIONES[tipo]} de ${v.nombre} (${v.arete}): ${nota.detalle}`);
    return tipo === 'ordeno' && v.retiro ? `Anotado. Ojo: ${v.nombre} está en retiro de leche hasta el ${v.retiro}` : 'Anotado en el kardex';
  },
  // La misma vacuna o desparasitación para muchos animales de una vez.
  async 'vacunar-grupo'(a, d) {
    const tipo = d.tipo === 'desparasitacion' ? 'desparasitacion' : 'vacuna';
    if (!Array.isArray(d.ids) || !d.ids.length || d.ids.length > 500 || new Set(d.ids).size !== d.ids.length) mal('Elige al menos un animal.');
    for (const id of d.ids) {
      const v = await a.buscar('vacas', id, 'Uno de los animales ya no existe.');
      await a.insertar('anotaciones_vaca', { vaca_id: v.id, fecha: hoy(), tipo, ...(await anotacion(a, v, tipo, d)), usuario_id: a.usuario.id });
    }
    const n = d.ids.length;
    await a.anotar('ganado', `${C.ANOTACIONES[tipo]} en grupo a ${n} ${n === 1 ? 'animal' : 'animales'}: ${texto(d.valor, 'el detalle', 500)}`);
    return `${C.ANOTACIONES[tipo]} anotada en ${n} ${n === 1 ? 'kardex' : 'kardex'}`;
  },

  async 'persona-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre', 80);
    const opcional = (v, que, max) => (typeof v === 'string' && v.trim() ? texto(v, que, max) : null);
    const correo = opcional(d.correo, 'el correo', 80);
    if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) mal('El correo no es válido.');
    await a.insertar('personal', {
      nombre, rol: opcion(d.rol, C.PUESTOS, 'El puesto'), telefono: texto(d.telefono, 'el teléfono', 40), ingreso: hoy(),
      documento: opcional(d.documento, 'el documento', 30), correo,
      matricula: opcional(d.matricula, 'la matrícula', 40), especialidad: opcional(d.especialidad, 'la especialidad', 80),
    });
    await a.anotar('personal', `Ingresa al equipo ${nombre}.`);
    return `${nombre} ya está en el equipo`;
  },
  async asistencia(a, d) {
    const p = await a.buscar('personal', d.id, 'Esa persona no existe.');
    const estado = opcion(d.asistencia, C.ASISTENCIA, 'La asistencia');
    const id = `${p.id}-${hoy()}`;
    const previa = await a.fila('asistencia', id);
    if (previa) await a.editar('asistencia', previa, { estado });
    else await a.insertar('asistencia', { id, persona_id: p.id, fecha: hoy(), estado });
    await a.anotar('personal', `Asistencia de ${p.nombre}: ${C.ASISTENCIA[estado]}.`);
    return `${p.nombre}: ${C.ASISTENCIA[estado]}`;
  },

  async anotar(a, d) {
    await a.anotar(await a.area(d.tipo), texto(d.texto, 'el texto', 1000));
    return 'Anotado en el registro';
  },

  async 'area-agregar'(a, d) {
    const nombre = texto(d.nombre, 'el nombre', 40);
    await a.insertar('areas', { id: `area-${nuevoId().slice(0, 12)}`, nombre, color: color(d.color), fija: 0 });
    return `Área ${nombre} creada`;
  },
  async 'area-editar'(a, d) {
    const area = await a.buscar('areas', d.id, 'Esa área ya no existe.');
    const nombre = texto(d.nombre, 'el nombre', 40);
    await a.editar('areas', area, { nombre, color: color(d.color) });
    return `Área ${nombre} guardada`;
  },
  async 'area-eliminar'(a, d) {
    const area = await a.buscar('areas', d.id, 'Esa área ya no existe.');
    if (area.fija) throw new HttpError(409, `${area.nombre} es un área del sistema y no se puede eliminar.`);
    const [[{ usos }]] = await a.con.query('SELECT (SELECT COUNT(*) FROM eventos WHERE tipo = ?) + (SELECT COUNT(*) FROM registro WHERE tipo = ?) AS usos', [area.id, area.id]);
    if (usos) throw new HttpError(409, `${area.nombre} tiene ${usos} ${usos === 1 ? 'tarea o anotación' : 'tareas o anotaciones'}. No se puede eliminar.`);
    await a.borrar('areas', area);
    return `Área ${area.nombre} eliminada`;
  },
};

async function ejecutar(pool, usuario, nombre, datos) {
  if (!Object.hasOwn(ACCIONES, nombre)) throw new HttpError(404, 'Acción desconocida.');
  if (![PERMISO[nombre]].flat().some((p) => usuario.permisos.includes(p))) throw new HttpError(403, 'Tu rol no tiene permiso para hacer esto. Pídeselo al administrador.');
  return transaccion(pool, async (con) => {
    const a = new Accion(con, usuario);
    const mensaje = await ACCIONES[nombre](a, datos);
    let cambio = null;
    if (a.filas.length) {
      const [r] = await con.query('INSERT INTO cambios SET ?', [{ usuario_id: usuario.id, accion: `${nombre}: ${mensaje}`.slice(0, 255), filas: JSON.stringify(a.filas) }]);
      cambio = r.insertId;
    }
    return { mensaje, cambio, granja: await leerEstado(con, usuario) };
  });
}

const YA_CAMBIO = 'No se puede deshacer: alguien ya cambió esos datos después.';

async function deshacer(pool, usuario, id) {
  return transaccion(pool, async (con) => {
    const [[cambio]] = await con.query(
      `SELECT * FROM cambios WHERE id = ? AND usuario_id = ? AND deshecho = 0 AND creado > NOW() - INTERVAL ${MINUTOS_DESHACER} MINUTE FOR UPDATE`,
      [Number(id) || 0, usuario.id],
    );
    if (!cambio) throw new HttpError(409, 'Esa acción ya no se puede deshacer.');
    const a = new Accion(con, usuario);
    try {
      for (const f of JSON.parse(cambio.filas).reverse()) {
        if (JSON.stringify(await a.fila(f.tabla, f.id)) !== JSON.stringify(f.despues)) throw new HttpError(409, YA_CAMBIO);
        if (!f.antes) await con.query('DELETE FROM ?? WHERE id = ?', [f.tabla, f.id]);
        else if (!f.despues) await con.query('INSERT INTO ?? SET ?', [f.tabla, f.antes]);
        else await con.query('UPDATE ?? SET ? WHERE id = ?', [f.tabla, f.antes, f.id]);
      }
    } catch (err) {
      if (/^ER_(ROW_IS_REFERENCED|NO_REFERENCED_ROW|DUP_ENTRY)/.test(err.code || '')) throw new HttpError(409, YA_CAMBIO);
      throw err;
    }
    await con.query('UPDATE cambios SET deshecho = 1 WHERE id = ?', [cambio.id]);
    return { mensaje: 'Acción deshecha', cambio: null, granja: await leerEstado(con, usuario) };
  });
}

module.exports = { leerEstado, ejecutar, deshacer, nuevoId, PERMISO };
