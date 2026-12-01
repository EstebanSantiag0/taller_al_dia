// Presupuestos por versión: RF-003 elaborar, RF-004 autorizar precios, RF-005 respuesta del cliente,
// RF-009 presupuesto adicional. PER-002: Recepción y propietario; PER-003: solo el propietario autoriza.
import { transaccion } from './bd.js';
import {
  datosInvalidos, noEncontrado, estadoCambiado, porAutorizar, repetida,
} from './errores.js';
import { registrar } from './auditoria.js';
import { aTexto, deBase } from './dinero.js';
import { describir } from './inventario.js';
import { revisor, objeto, lista, esId } from './validacion.js';

const MAXIMO_LINEAS = 40;

/**
 * Líneas capturadas. El servicio decide la descripción y el precio base de las que vienen del catálogo o del
 * inventario; nunca confía en los que mande la interfaz.
 */
function validarLineas(cuerpo) {
  const capturadas = lista(objeto(cuerpo).lineas);
  const v = revisor();
  if (!capturadas.length) v.campos.lineas = 'Agregue al menos una línea de mano de obra o de refacción.';
  if (capturadas.length > MAXIMO_LINEAS) v.campos.lineas = `Use como máximo ${MAXIMO_LINEAS} líneas.`;
  const lineas = capturadas.slice(0, MAXIMO_LINEAS).map((l, i) => {
    const d = objeto(l);
    const linea = { tipo: d.tipo };
    if (d.tipo === 'mano_obra') {
      if (d.servicioId !== undefined && d.servicioId !== null && !esId(d.servicioId)) v.campos[`servicio-${i}`] = 'Elija un servicio del catálogo.';
      linea.servicioId = esId(d.servicioId) ? d.servicioId : null;
      linea.descripcion = v.texto(d.descripcion, `descripcion-${i}`, 'la descripción del trabajo',
        { max: 200, opcional: linea.servicioId !== null });
      linea.cantidad = 1;
      linea.precio = v.importe(d.precio, `precio-${i}`, 'el precio');
    } else if (d.tipo === 'refaccion') {
      linea.delCliente = d.delCliente === true;
      linea.especial = !linea.delCliente && d.especial === true;
      if (d.varianteId !== undefined && d.varianteId !== null && !esId(d.varianteId)) v.campos[`variante-${i}`] = 'Elija la pieza del inventario.';
      linea.varianteId = !linea.especial && esId(d.varianteId) ? d.varianteId : null;
      if (!linea.delCliente && !linea.especial && linea.varianteId === null) {
        v.campos[`variante-${i}`] = 'Elija la pieza del inventario o márquela como pieza especial.';
      }
      linea.descripcion = v.texto(d.descripcion, `descripcion-${i}`, 'la descripción de la pieza',
        { max: 200, opcional: linea.varianteId !== null });
      linea.cantidad = v.entero(d.cantidad, `cantidad-${i}`, 'la cantidad', { min: 1, max: 10_000 });
      // RN-014: la refacción del cliente vale 0; solo se cobra la mano de obra.
      linea.precio = linea.delCliente ? 0 : v.importe(d.precio, `precio-${i}`, 'el precio');
    } else {
      v.campos[`tipo-${i}`] = 'Indique si es mano de obra o refacción.';
    }
    return linea;
  });
  v.terminar();
  return lineas;
}

/** Completa descripción y precio base desde el catálogo y el inventario vigentes. */
async function completar(tx, lineas) {
  const servicios = [...new Set(lineas.map((l) => l.servicioId).filter(Boolean))];
  const variantes = [...new Set(lineas.map((l) => l.varianteId).filter(Boolean))];
  const { rows: s } = await tx.query('select id, nombre, precio_base from taller.servicio where id = any($1)', [servicios]);
  const { rows: va } = await tx.query('select id, articulo, atributos, precio from taller.variante where id = any($1)', [variantes]);
  const campos = {};
  const listas = lineas.map((l, i) => {
    const r = { ...l, precioBase: null };
    if (l.servicioId) {
      const servicio = s.find((x) => x.id === l.servicioId);
      if (!servicio) { campos[`servicio-${i}`] = 'Ese servicio ya no existe.'; return r; }
      r.descripcion = l.descripcion || servicio.nombre;
      r.precioBase = deBase(servicio.precio_base);
    }
    if (l.varianteId) {
      const variante = va.find((x) => x.id === l.varianteId);
      if (!variante) { campos[`variante-${i}`] = 'Esa pieza ya no existe en el inventario.'; return r; }
      r.descripcion = describir(variante.articulo, variante.atributos);
      if (!l.delCliente) r.precioBase = deBase(variante.precio); // CAM-004
    }
    return r;
  });
  if (Object.keys(campos).length) throw datosInvalidos(campos);
  return listas;
}

/**
 * RN-019 (SUP-009, M13-9 y M17-1; CAM-004 para las piezas del inventario): requiere autorización la línea nueva con
 * precio distinto del base, la línea libre de mano de obra o la pieza especial.
 */
export function requiereAutorizacion(l) {
  if (l.heredada || l.delCliente) return false;
  if (l.tipo === 'mano_obra') return l.servicioId === null || l.precio !== l.precioBase;
  if (l.especial) return true;
  return l.varianteId !== null && l.precio !== l.precioBase;
}

async function insertarLineas(tx, presupuestoId, lineas, desde = 0) {
  let posicion = desde;
  for (const l of lineas) {
    await tx.query(
      `insert into taller.linea (presupuesto_id, posicion, tipo, descripcion, servicio_id, variante_id, especial,
         del_cliente, cantidad, precio, precio_base, heredada)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [presupuestoId, ++posicion, l.tipo, l.descripcion, l.servicioId ?? null, l.varianteId ?? null, l.especial === true,
        l.delCliente === true, l.cantidad, aTexto(l.precio), l.precioBase === null ? null : aTexto(l.precioBase),
        l.heredada === true]);
  }
}

const lineaDeBase = (l) => ({
  id: l.id, tipo: l.tipo, descripcion: l.descripcion, servicioId: l.servicio_id, varianteId: l.variante_id,
  especial: l.especial, delCliente: l.del_cliente, cantidad: l.cantidad, precio: deBase(l.precio),
  precioBase: l.precio_base === null ? null : deBase(l.precio_base), heredada: l.heredada,
});

/** Versiones de una orden con sus líneas, en centavos para calcular; se publican en pesos. */
export async function versiones(bd, ordenId) {
  const { rows: ps } = await bd.query(
    `select p.*, c.nombre as creado_por_nombre, a.nombre as autorizado_por_nombre, r.nombre as respondido_por_nombre
       from taller.presupuesto p
       join taller.usuario c on c.id = p.creado_por
       left join taller.usuario a on a.id = p.autorizado_por
       left join taller.usuario r on r.id = p.respondido_por
      where p.orden_id = $1 order by p.version`, [ordenId]);
  if (!ps.length) return [];
  const { rows: ls } = await bd.query(
    'select * from taller.linea where presupuesto_id = any($1) order by presupuesto_id, posicion', [ps.map((p) => p.id)]);
  return ps.map((p) => {
    const lineas = ls.filter((l) => l.presupuesto_id === p.id).map(lineaDeBase);
    const suma = (tipo) => lineas.filter((l) => l.tipo === tipo).reduce((t, l) => t + l.precio * l.cantidad, 0);
    return {
      id: p.id, version: p.version, adicional: p.adicional, estado: p.estado, porAutorizar: p.por_autorizar,
      revision: p.revision, creadoPor: p.creado_por_nombre, creado: p.creado,
      autorizadoPor: p.autorizado_por_nombre, autorizadoEn: p.autorizado_en,
      respondidoPor: p.respondido_por_nombre, respondidoEn: p.respondido_en,
      lineas, manoDeObra: suma('mano_obra'), refacciones: suma('refaccion'), total: suma('mano_obra') + suma('refaccion'),
    };
  });
}

/** Para publicar: importes en pesos y qué línea pide autorización. */
export const enPesos = (p) => ({
  ...p,
  manoDeObra: p.manoDeObra / 100, refacciones: p.refacciones / 100, total: p.total / 100,
  lineas: p.lineas.map((l) => ({
    ...l, precio: l.precio / 100, precioBase: l.precioBase === null ? null : l.precioBase / 100,
    importe: (l.precio * l.cantidad) / 100, requiereAutorizacion: requiereAutorizacion(l),
  })),
});

async function ordenBloqueada(tx, folio) {
  const { rows: [orden] } = await tx.query('select * from taller.orden where folio = $1 for update', [folio]);
  if (!orden) throw noEncontrado();
  return orden;
}

async function bitacora(tx, ordenId, autorId, texto, soloTaller = false) {
  await tx.query('insert into taller.bitacora (orden_id, autor_id, texto, solo_taller) values ($1, $2, $3, $4)',
    [ordenId, autorId, texto, soloTaller]);
}

/** Recepción guarda por autorizar si aplica RN-019; lo que guarda el propietario queda autorizado. */
function autorizacion(actor, lineas) {
  const pide = actor.rol !== 'PRO' && lineas.some(requiereAutorizacion);
  return actor.rol === 'PRO'
    ? { porAutorizar: false, autorizadoPor: actor.id }
    : { porAutorizar: pide, autorizadoPor: null };
}

/**
 * RF-003 (orden Recibida → versión 1) o RF-009 (orden En reparación → versión n+1 que hereda, bloqueado, lo ya
 * aprobado). En los dos casos la orden pasa a Esperando aprobación. Nada se descuenta (RN-015).
 */
export async function crear(bd, actor, folio, cuerpo) {
  const capturadas = validarLineas(cuerpo);
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, folio);
    const anteriores = await versiones(tx, orden.id);
    const aceptada = anteriores.filter((p) => p.estado === 'aceptado').at(-1);
    let adicional;
    if (orden.estado === 'Recibida' && !anteriores.length) adicional = false;
    else if (orden.estado === 'En reparación' && aceptada) adicional = true;
    else throw estadoCambiado(orden.estado);

    const nuevas = await completar(tx, capturadas);
    const heredadas = adicional ? aceptada.lineas.map((l) => ({ ...l, heredada: true })) : [];
    const { porAutorizar: pide, autorizadoPor } = autorizacion(actor, nuevas);
    const version = (anteriores.at(-1)?.version ?? 0) + 1;
    const { rows: [p] } = await tx.query(
      `insert into taller.presupuesto (orden_id, version, adicional, por_autorizar, autorizado_por, autorizado_en, creado_por)
       values ($1, $2, $3, $4, $5, case when $5::bigint is null then null else now() end, $6) returning id`,
      [orden.id, version, adicional, pide, autorizadoPor, actor.id]);
    await insertarLineas(tx, p.id, heredadas);
    await insertarLineas(tx, p.id, nuevas, heredadas.length);
    await tx.query("update taller.orden set estado = 'Esperando aprobación' where id = $1", [orden.id]);
    await bitacora(tx, orden.id, actor.id, adicional
      ? `Presupuesto adicional v${version} por daño no previsto; espera la aprobación del cliente.`
      : `Presupuesto v${version} guardado; espera la aprobación del cliente.`);
    if (pide) await bitacora(tx, orden.id, actor.id, `El presupuesto v${version} tiene precios por autorizar por Óscar.`, true);
    await registrar(tx, actor.id, 'presupuesto_creado', `${folio} v${version}${pide ? ' (por autorizar)' : ''}`);
    return { version, porAutorizar: pide };
  });
}

/** Editar la versión pendiente. Gana la primera edición confirmada; la otra recibe ERR-008 (RF-003). */
export async function editar(bd, actor, folio, numero, cuerpo) {
  const capturadas = validarLineas(cuerpo);
  const revision = objeto(cuerpo).revision;
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, folio);
    const p = (await versiones(tx, orden.id)).find((x) => x.version === numero);
    if (!p) throw noEncontrado();
    if (p.estado !== 'pendiente' || orden.estado !== 'Esperando aprobación' || p.revision !== revision) {
      throw estadoCambiado(orden.estado);
    }
    const nuevas = await completar(tx, capturadas);
    const { porAutorizar: pide, autorizadoPor } = autorizacion(actor, nuevas);
    await tx.query('delete from taller.linea where presupuesto_id = $1 and not heredada', [p.id]);
    await insertarLineas(tx, p.id, nuevas, p.lineas.filter((l) => l.heredada).length);
    await tx.query(
      `update taller.presupuesto set por_autorizar = $2, autorizado_por = $3,
         autorizado_en = case when $3::bigint is null then null else now() end, revision = revision + 1
       where id = $1`, [p.id, pide, autorizadoPor]);
    await bitacora(tx, orden.id, actor.id, `Presupuesto v${numero} modificado.`);
    await registrar(tx, actor.id, 'presupuesto_editado', `${folio} v${numero}${pide ? ' (por autorizar)' : ''}`);
    return { version: numero, porAutorizar: pide };
  });
}

/** RF-004: el propietario autoriza la versión tal como la vio (misma revisión). */
export async function autorizar(bd, actor, folio, numero, cuerpo) {
  const revision = objeto(cuerpo).revision;
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, folio);
    const p = (await versiones(tx, orden.id)).find((x) => x.version === numero);
    if (!p) throw noEncontrado();
    if (p.estado === 'pendiente' && !p.porAutorizar) throw repetida({ version: numero });
    if (p.estado !== 'pendiente' || p.revision !== revision) throw estadoCambiado(orden.estado);
    await tx.query(
      'update taller.presupuesto set por_autorizar = false, autorizado_por = $2, autorizado_en = now() where id = $1',
      [p.id, actor.id]);
    await bitacora(tx, orden.id, actor.id, `Óscar autorizó los precios del presupuesto v${numero}.`, true);
    await registrar(tx, actor.id, 'precio_autorizado', `${folio} v${numero}`);
    return { version: numero, porAutorizar: false };
  });
}

/** Existencia de las piezas del taller de una versión: lista de las que no alcanzan (RN-009). */
async function piezasQueFaltan(tx, version) {
  const necesarias = new Map();
  for (const l of version.lineas) {
    if (l.tipo === 'refaccion' && l.varianteId && !l.delCliente) {
      necesarias.set(l.varianteId, (necesarias.get(l.varianteId) || 0) + l.cantidad);
    }
  }
  if (!necesarias.size) return [];
  const { rows } = await tx.query('select id, articulo, atributos, existencia from taller.variante where id = any($1)',
    [[...necesarias.keys()]]);
  return rows.filter((v) => v.existencia < necesarias.get(v.id)).map((v) => ({
    varianteId: v.id, descripcion: describir(v.articulo, v.atributos), existencia: v.existencia, necesaria: necesarias.get(v.id),
  }));
}

/**
 * RF-005 y RF-009: la respuesta del cliente. Acepta → En reparación, o Esperando refacción si falta una pieza
 * (sin descontar nada). Rechaza la inicial → Cancelada por devolver, sin cobro (SUP-006). Rechaza una adicional
 * → sigue En reparación con lo aprobado (SUP-007).
 */
export async function responder(bd, actor, folio, numero, cuerpo) {
  const acepta = objeto(cuerpo).acepta;
  if (typeof acepta !== 'boolean') throw datosInvalidos({ acepta: 'Indique si el cliente acepta o rechaza.' });
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, folio);
    const todas = await versiones(tx, orden.id);
    const p = todas.find((x) => x.version === numero);
    if (!p) throw noEncontrado();
    if (p.estado !== 'pendiente') throw repetida({ version: numero, estado: p.estado });
    if (orden.estado !== 'Esperando aprobación' || p !== todas.at(-1)) throw estadoCambiado(orden.estado);
    if (p.porAutorizar) throw porAutorizar();

    await tx.query(
      'update taller.presupuesto set estado = $2, respondido_por = $3, respondido_en = now() where id = $1',
      [p.id, acepta ? 'aceptado' : 'rechazado', actor.id]);
    let estado, faltantes = [];
    if (acepta) {
      faltantes = await piezasQueFaltan(tx, p);
      estado = faltantes.length ? 'Esperando refacción' : 'En reparación';
      await tx.query('update taller.orden set estado = $2, faltantes = $3 where id = $1',
        [orden.id, estado, faltantes.length ? JSON.stringify(faltantes) : null]);
      await bitacora(tx, orden.id, actor.id, `El cliente aceptó el presupuesto v${numero}.`
        + (faltantes.length ? ` Falta: ${faltantes.map((f) => f.descripcion).join('; ')}. Queda Esperando refacción.` : ''));
    } else if (!p.adicional) {
      estado = 'Cancelada';
      await tx.query(
        `update taller.orden set estado = 'Cancelada', cancel_motivo = 'Rechazó el presupuesto inicial',
           cancel_por = $2, cancel_en = now(), por_devolver = true where id = $1`, [orden.id, actor.id]);
      await bitacora(tx, orden.id, actor.id,
        `El cliente rechazó el presupuesto v${numero}. Cancelada sin cobro; la bicicleta queda por devolver.`);
    } else {
      estado = 'En reparación';
      await tx.query("update taller.orden set estado = 'En reparación' where id = $1", [orden.id]);
      await bitacora(tx, orden.id, actor.id,
        `El cliente rechazó el presupuesto adicional v${numero}. Se sigue con lo ya aprobado.`);
    }
    await registrar(tx, actor.id, acepta ? 'presupuesto_aceptado' : 'presupuesto_rechazado', `${folio} v${numero}`);
    return { version: numero, estado, faltantes };
  });
}

export async function bandeja(bd) {
  const { rows } = await bd.query(
    `select o.folio, p.version, p.adicional, p.creado, u.nombre as creado_por,
            (select sum(l.precio * l.cantidad) from taller.linea l where l.presupuesto_id = p.id) as total
       from taller.presupuesto p join taller.orden o on o.id = p.orden_id
       join taller.usuario u on u.id = p.creado_por
      where p.estado = 'pendiente' and p.por_autorizar order by p.creado`);
  return rows.map((r) => ({ folio: r.folio, version: r.version, adicional: r.adicional, creado: r.creado,
    creadoPor: r.creado_por, total: Number(r.total ?? 0) }));
}

