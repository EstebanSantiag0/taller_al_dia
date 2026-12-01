// Inventario por variante (RF-011 a RF-014). PER-009: solo el propietario lo administra; Recepción consulta.
// PER-008: el mecánico solicita correcciones y el propietario las aprueba o rechaza.
import { transaccion } from './bd.js';
import { datosInvalidos, noEncontrado, estadoCambiado, sinExistencia, repetida } from './errores.js';
import { registrar } from './auditoria.js';
import { aTexto } from './dinero.js';
import { validarClave, reservar, guardarResultado } from './operaciones.js';
import { revisor, objeto } from './validacion.js';

/**
 * Artículos de FUE-003 r5 y cómo se distinguen sus variantes (M6-4). La lista completa sigue pendiente (PEN-003).
 * [clave, etiqueta, obligatorio]
 */
export const ARTICULOS = {
  Cadena: { unidad: 'pz', atributos: [['velocidades', 'Velocidades', true]] },
  'Cámara': { unidad: 'pz', atributos: [['rodada', 'Rodada', true], ['ancho', 'Ancho', true], ['valvula', 'Válvula', true]] },
  Llanta: { unidad: 'pz', atributos: [['rodada', 'Rodada', true], ['ancho', 'Ancho', true]] },
  'Chicote de freno': { unidad: 'pz', atributos: [['compatibilidad', 'Tipo o compatibilidad', false]] },
  'Chicote de cambios': { unidad: 'pz', atributos: [['compatibilidad', 'Tipo o compatibilidad', false]] },
  Balata: { unidad: 'pz', atributos: [['compatibilidad', 'Tipo o compatibilidad', true]] },
  Parche: { unidad: 'pz', atributos: [['tipo', 'Tipo', false]] },
  Lubricante: { unidad: 'ml', atributos: [['tipo', 'Tipo', false]] },
};

/** «Cámara · rodada 26 · ancho 1.95 · válvula Presta» */
export function describir(articulo, atributos = {}) {
  const partes = (ARTICULOS[articulo]?.atributos || [])
    .filter(([clave]) => atributos[clave])
    .map(([clave, etiqueta]) => `${clave === 'compatibilidad' || clave === 'tipo' ? '' : `${etiqueta.toLowerCase()} `}${atributos[clave]}`);
  return [articulo, ...partes].join(' · ');
}

/** RN-013: aviso con existencia ≤ mínimo; sin mínimo no se avisa y se muestra «pendiente». */
function publica(v, { conPrecio }) {
  const salida = {
    id: v.id, articulo: v.articulo, atributos: v.atributos, descripcion: describir(v.articulo, v.atributos),
    unidad: v.unidad, existencia: v.existencia, minimo: v.minimo, ficticio: v.ficticio,
    minimoPendiente: v.minimo === null, aviso: v.minimo !== null && v.existencia <= v.minimo,
  };
  if (conPrecio) salida.precio = v.precio;
  return salida;
}

export async function listar(bd, actor) {
  const { rows } = await bd.query(
    'select * from taller.variante order by articulo, lower(atributos::text), id');
  return {
    variantes: rows.map((v) => publica(v, { conPrecio: actor.rol !== 'MEC' })),
    articulos: Object.entries(ARTICULOS).map(([nombre, a]) => ({
      nombre, unidad: a.unidad, atributos: a.atributos.map(([clave, etiqueta, obligatorio]) => ({ clave, etiqueta, obligatorio })),
    })),
  };
}

function validarVariante(cuerpo, { nueva }) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const salida = {};
  if (nueva) {
    const articulo = v.opcion(datos.articulo, 'articulo', Object.keys(ARTICULOS), 'Elija el artículo.');
    const atributos = {};
    if (articulo) {
      const capturados = objeto(datos.atributos);
      for (const [clave, etiqueta, obligatorio] of ARTICULOS[articulo].atributos) {
        const valor = v.texto(capturados[clave], `atributo-${clave}`, etiqueta.toLowerCase(), { max: 30, opcional: !obligatorio });
        if (valor) atributos[clave] = valor;
      }
    }
    salida.articulo = articulo;
    salida.atributos = atributos;
    salida.existencia = v.entero(datos.existencia ?? 0, 'existencia', 'la existencia inicial', { max: 100_000 });
  }
  salida.minimo = v.entero(datos.minimo, 'minimo', 'el mínimo', { max: 100_000, opcional: true });
  salida.precio = v.importe(datos.precio, 'precio', 'el precio de venta');
  salida.ficticio = datos.ficticio !== false;
  v.terminar();
  return salida;
}

/** RF-012: alta de variante. La existencia inicial queda como un movimiento de entrada. */
export async function crear(bd, actor, cuerpo) {
  const d = validarVariante(cuerpo, { nueva: true });
  try {
    return await transaccion(bd, async (tx) => {
      const { rows: [variante] } = await tx.query(
        `insert into taller.variante (articulo, atributos, unidad, existencia, minimo, precio, ficticio)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [d.articulo, JSON.stringify(d.atributos), ARTICULOS[d.articulo].unidad, d.existencia, d.minimo,
          aTexto(d.precio), d.ficticio]);
      if (d.existencia > 0) {
        await tx.query(
          `insert into taller.movimiento (variante_id, tipo, cantidad, usuario_id) values ($1, 'entrada', $2, $3)`,
          [variante.id, d.existencia, actor.id]);
      }
      await registrar(tx, actor.id, 'variante_creada', describir(variante.articulo, variante.atributos));
      return publica(variante, { conPrecio: true });
    });
  } catch (e) {
    if (e.code === '23505') throw datosInvalidos({ articulo: 'Ya existe una variante con ese artículo y esas medidas.' });
    throw e;
  }
}

/** Cambia mínimo, precio o la marca de ficticio. Artículo y medidas no cambian: serían otra variante (RN-012). */
export async function editar(bd, actor, id, cuerpo) {
  const d = validarVariante(cuerpo, { nueva: false });
  return transaccion(bd, async (tx) => {
    const { rows: [variante] } = await tx.query(
      'update taller.variante set minimo = $2, precio = $3, ficticio = $4 where id = $1 returning *',
      [id, d.minimo, aTexto(d.precio), d.ficticio]);
    if (!variante) throw noEncontrado();
    await registrar(tx, actor.id, 'variante_editada',
      `${describir(variante.articulo, variante.atributos)}: mínimo ${d.minimo ?? 'pendiente'}, precio ${aTexto(d.precio)}`);
    return publica(variante, { conPrecio: true });
  });
}

/**
 * RF-012 entrada y RF-011 llegada de la pieza que esperaba una orden: suma la existencia con un movimiento de
 * entrada y, si se indicó la orden, la pasa de Esperando refacción a En reparación.
 */
export async function entrada(bd, actor, id, cuerpo) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const cantidad = v.entero(datos.cantidad, 'cantidad', 'la cantidad que llegó', { min: 1, max: 100_000 });
  const folio = typeof datos.folio === 'string' && datos.folio ? datos.folio.trim().toUpperCase() : null;
  if (folio && !/^ORD-\d{1,12}$/.test(folio)) v.campos.folio = 'Elija una orden válida.';
  v.terminar();
  const clave = validarClave(datos.clave);

  return transaccion(bd, async (tx) => {
    await reservar(tx, clave, 'entrada', actor);
    const { rows: [variante] } = await tx.query('select * from taller.variante where id = $1 for update', [id]);
    if (!variante) throw noEncontrado();
    let orden = null;
    if (folio) {
      ({ rows: [orden] } = await tx.query('select id, folio, estado from taller.orden where folio = $1 for update', [folio]));
      if (!orden) throw datosInvalidos({ folio: 'No existe esa orden.' });
      if (orden.estado !== 'Esperando refacción') throw estadoCambiado(orden.estado);
    }
    const { rows: [actual] } = await tx.query(
      'update taller.variante set existencia = existencia + $2 where id = $1 returning *', [id, cantidad]);
    await tx.query(
      `insert into taller.movimiento (variante_id, tipo, cantidad, usuario_id, operacion)
       values ($1, 'entrada', $2, $3, $4)`, [id, cantidad, actor.id, clave]);
    const descripcion = describir(variante.articulo, variante.atributos);
    const resultado = { variante: publica(actual, { conPrecio: true }), cantidad };
    if (orden) {
      await tx.query("update taller.orden set estado = 'En reparación', faltantes = null where id = $1", [orden.id]);
      await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
        [orden.id, actor.id, `Llegó la pieza: ${descripcion} (+${cantidad}). Vuelve a En reparación.`]);
      resultado.orden = { folio: orden.folio, estado: 'En reparación' };
    }
    await registrar(tx, actor.id, 'entrada', `${descripcion} +${cantidad}${orden ? ` (${orden.folio})` : ''}`);
    await guardarResultado(tx, clave, resultado);
    return resultado;
  });
}

/** Historial de movimientos de una variante (DAT-008): se conserva todo. */
export async function movimientos(bd, id) {
  const { rows: [variante] } = await bd.query('select * from taller.variante where id = $1', [id]);
  if (!variante) throw noEncontrado();
  const { rows } = await bd.query(
    `select m.id, m.tipo, m.cantidad, m.instante, u.nombre as usuario, o.folio, c.motivo
       from taller.movimiento m
       join taller.usuario u on u.id = m.usuario_id
       left join taller.orden o on o.id = m.orden_id
       left join taller.correccion c on c.id = m.correccion_id
      where m.variante_id = $1 order by m.id desc limit 200`, [id]);
  return { variante: publica(variante, { conPrecio: true }), movimientos: rows };
}

/* ---------- RF-014 correcciones ---------- */

/** El mecánico responsable pide corregir un consumo de su orden, con motivo y ajuste («usé 1, registré 2»: +1). */
export async function solicitarCorreccion(bd, actor, movimientoId, cuerpo) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const motivo = v.texto(datos.motivo, 'motivo', 'el motivo', { min: 3, max: 500 });
  const ajuste = v.entero(datos.ajuste, 'ajuste', 'el ajuste', { min: -10_000, max: 10_000 });
  if (ajuste === 0) v.campos.ajuste = 'El ajuste no puede ser cero.';
  v.terminar();
  return transaccion(bd, async (tx) => {
    const { rows: [m] } = await tx.query(
      `select m.id, m.cantidad, m.tipo, m.variante_id, o.id as orden_id, o.folio, o.mecanico_id, va.articulo, va.atributos
         from taller.movimiento m join taller.orden o on o.id = m.orden_id
         join taller.variante va on va.id = m.variante_id
        where m.id = $1 for update of m`, [movimientoId]);
    // Solo sobre consumos de una orden suya; lo demás responde como si no existiera (PER-006, PER-008).
    if (!m || m.tipo !== 'consumo' || m.mecanico_id !== actor.id) throw noEncontrado();
    if (ajuste > -m.cantidad) {
      throw datosInvalidos({ ajuste: `No se pueden regresar más piezas de las que se registraron (${-m.cantidad}).` });
    }
    let solicitud;
    try {
      ({ rows: [solicitud] } = await tx.query(
        `insert into taller.correccion (movimiento_id, solicitante_id, motivo, ajuste)
         values ($1, $2, $3, $4) returning id, estado, ajuste, motivo, creada`, [m.id, actor.id, motivo, ajuste]));
    } catch (e) {
      if (e.code === '23505') throw datosInvalidos({ ajuste: 'Ya hay una solicitud pendiente para este movimiento.' });
      throw e;
    }
    const descripcion = describir(m.articulo, m.atributos);
    await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
      [m.orden_id, actor.id, `Solicitó corregir el consumo de ${descripcion} (${ajuste > 0 ? '+' : ''}${ajuste}): ${motivo}`]);
    await registrar(tx, actor.id, 'correccion_solicitada', `${m.folio}: ${descripcion} ${ajuste}`);
    return solicitud;
  });
}

export async function correccionesPendientes(bd) {
  const { rows } = await bd.query(
    `select c.id, c.motivo, c.ajuste, c.creada, s.nombre as solicitante, m.cantidad as original,
            o.folio, va.articulo, va.atributos, va.existencia, va.unidad
       from taller.correccion c
       join taller.movimiento m on m.id = c.movimiento_id
       join taller.orden o on o.id = m.orden_id
       join taller.variante va on va.id = m.variante_id
       join taller.usuario s on s.id = c.solicitante_id
      where c.estado = 'pendiente' order by c.id`);
  return rows.map(({ articulo, atributos, ...c }) => ({ ...c, descripcion: describir(articulo, atributos) }));
}

/** El propietario aprueba: se agrega un movimiento de ajuste una sola vez; el original se conserva (RN-010). */
export async function aprobarCorreccion(bd, actor, id, cuerpo) {
  const clave = validarClave(objeto(cuerpo).clave);
  return transaccion(bd, async (tx) => {
    await reservar(tx, clave, 'correccion', actor);
    const { rows: [c] } = await tx.query(
      `select c.*, m.variante_id, m.orden_id from taller.correccion c
         join taller.movimiento m on m.id = c.movimiento_id where c.id = $1 for update of c`, [id]);
    if (!c) throw noEncontrado();
    if (c.estado !== 'pendiente') throw repetida({ estado: c.estado });
    const { rows: [variante] } = await tx.query('select * from taller.variante where id = $1 for update', [c.variante_id]);
    const descripcion = describir(variante.articulo, variante.atributos);
    if (variante.existencia + c.ajuste < 0) {
      throw sinExistencia([{ varianteId: variante.id, descripcion, existencia: variante.existencia, necesaria: -c.ajuste }]);
    }
    await tx.query('update taller.variante set existencia = existencia + $2 where id = $1', [variante.id, c.ajuste]);
    await tx.query(
      `insert into taller.movimiento (variante_id, tipo, cantidad, correccion_id, usuario_id, operacion)
       values ($1, 'correccion', $2, $3, $4, $5)`, [variante.id, c.ajuste, c.id, actor.id, clave]);
    await tx.query(
      "update taller.correccion set estado = 'aprobada', resuelta_por = $2, resuelta_en = now() where id = $1",
      [id, actor.id]);
    await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
      [c.orden_id, actor.id, `Aprobó la corrección de ${descripcion} (${c.ajuste > 0 ? '+' : ''}${c.ajuste}).`]);
    await registrar(tx, actor.id, 'correccion_aprobada', `${descripcion} ${c.ajuste}`);
    const resultado = { estado: 'aprobada', existencia: variante.existencia + c.ajuste };
    await guardarResultado(tx, clave, resultado);
    return resultado;
  });
}

/** Rechazada: no cambia el inventario. */
export async function rechazarCorreccion(bd, actor, id) {
  return transaccion(bd, async (tx) => {
    const { rows: [c] } = await tx.query(
      `select c.*, m.orden_id from taller.correccion c join taller.movimiento m on m.id = c.movimiento_id
        where c.id = $1 for update of c`, [id]);
    if (!c) throw noEncontrado();
    if (c.estado !== 'pendiente') throw repetida({ estado: c.estado });
    await tx.query(
      "update taller.correccion set estado = 'rechazada', resuelta_por = $2, resuelta_en = now() where id = $1",
      [id, actor.id]);
    await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
      [c.orden_id, actor.id, `Rechazó la corrección solicitada (${c.ajuste > 0 ? '+' : ''}${c.ajuste}); el inventario no cambia.`]);
    await registrar(tx, actor.id, 'correccion_rechazada', String(id));
    return { estado: 'rechazada' };
  });
}

