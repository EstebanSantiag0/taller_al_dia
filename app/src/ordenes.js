// Órdenes: RF-001 recibir, RF-006 asignar, RF-007 buscar, RF-008 vista del mecánico, RF-010 piezas y terminar,
// RF-015 cobrar, RF-016 entregar, RF-017 cancelar. El servicio revisa permiso, propiedad y estado en cada solicitud.
import { transaccion } from './bd.js';
import {
  ErrorApp, datosInvalidos, noEncontrado as noEncontrada, estadoCambiado, sinExistencia, saldoPendiente, repetida,
} from './errores.js';
import { registrar } from './auditoria.js';
import { aTexto, deBase } from './dinero.js';
import { describir } from './inventario.js';
import { validarClave, reservar, guardarResultado } from './operaciones.js';
import * as presupuestos from './presupuestos.js';
import { revisor, objeto, lista, esId } from './validacion.js';

async function clientesConTelefono(bd, telefono) {
  const { rows } = await bd.query(
    `select c.id, c.nombre, c.telefono,
            coalesce(json_agg(json_build_object('id', b.id, 'marca', b.marca, 'tipo', b.tipo, 'color', b.color,
              'rodada', b.rodada, 'numeroSerie', b.numero_serie) order by b.id)
              filter (where b.id is not null), '[]') as bicicletas
       from taller.cliente c left join taller.bicicleta b on b.cliente_id = c.id
      where c.telefono = $1 group by c.id order by c.id`, [telefono]);
  return rows;
}

/** Si el teléfono ya existe, se ofrece el cliente registrado. */
export async function buscarClientes(bd, telefono) {
  const v = revisor();
  const digitos = v.telefono(telefono);
  v.terminar();
  return clientesConTelefono(bd, digitos);
}

function validar(cuerpo) {
  const datos = objeto(cuerpo);
  const cliente = objeto(datos.cliente);
  const bici = objeto(datos.bicicleta);
  const v = revisor();
  const orden = {};

  if (cliente.id !== undefined) {
    if (!esId(cliente.id)) v.campos.cliente = 'Elija un cliente registrado.';
    orden.cliente = { id: cliente.id };
  } else {
    orden.cliente = {
      nombre: v.texto(cliente.nombre, 'nombre', 'el nombre del cliente', { min: 2, max: 100 }),
      telefono: v.telefono(cliente.telefono),
      confirmarNuevo: cliente.confirmarNuevo === true,
    };
  }

  if (bici.id !== undefined) {
    if (!esId(bici.id) || cliente.id === undefined) v.campos.bicicleta = 'Elija una bicicleta de este cliente.';
    orden.bicicleta = { id: bici.id };
  } else {
    orden.bicicleta = {
      marca: v.texto(bici.marca, 'marca', 'la marca', { max: 40 }),
      tipo: v.texto(bici.tipo, 'tipo', 'el tipo', { max: 40 }),
      color: v.texto(bici.color, 'color', 'el color', { max: 40 }),
      rodada: v.texto(bici.rodada, 'rodada', 'la rodada', { max: 10 }),
      numeroSerie: v.texto(bici.numeroSerie, 'numeroSerie', 'el número de serie', { max: 40, opcional: true }),
    };
  }

  orden.comoLlega = v.texto(datos.comoLlega, 'comoLlega', 'cómo llega la bicicleta', { max: 500 });
  orden.trabajo = v.texto(datos.trabajo, 'trabajo', 'el trabajo solicitado', { max: 500 });
  v.terminar();
  return orden;
}

/** Cliente, bicicleta y orden se guardan juntos: si algo falla, no se crea nada. */
export async function crear(bd, actor, cuerpo) {
  const datos = validar(cuerpo);
  const folio = await transaccion(bd, async (tx) => {
    let clienteId = datos.cliente.id;
    if (clienteId !== undefined) {
      const { rowCount } = await tx.query('select 1 from taller.cliente where id = $1', [clienteId]);
      if (!rowCount) throw datosInvalidos({ cliente: 'Elija un cliente registrado.' });
    } else {
      const { nombre, telefono, confirmarNuevo } = datos.cliente;
      // Dos registros simultáneos con el mismo teléfono se atienden uno después del otro.
      await tx.query('select pg_advisory_xact_lock(hashtext($1))', [telefono]);
      if (!confirmarNuevo) {
        const clientes = await clientesConTelefono(tx, telefono);
        if (clientes.length) {
          throw new ErrorApp(409, 'CLIENTE_REGISTRADO',
            'Este teléfono ya está registrado. Elija el cliente o confirme que es otra persona.', { clientes });
        }
      }
      ({ rows: [{ id: clienteId }] } = await tx.query(
        'insert into taller.cliente (nombre, telefono, creado_por) values ($1, $2, $3) returning id',
        [nombre, telefono, actor.id]));
    }

    let biciId = datos.bicicleta.id;
    if (biciId !== undefined) {
      const { rowCount } = await tx.query('select 1 from taller.bicicleta where id = $1 and cliente_id = $2',
        [biciId, clienteId]);
      if (!rowCount) throw datosInvalidos({ bicicleta: 'Elija una bicicleta de este cliente.' });
    } else {
      const b = datos.bicicleta;
      ({ rows: [{ id: biciId }] } = await tx.query(
        `insert into taller.bicicleta (cliente_id, marca, tipo, color, rodada, numero_serie)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [clienteId, b.marca, b.tipo, b.color, b.rodada, b.numeroSerie]));
    }

    const { rows: [{ valor }] } = await tx.query(
      "update taller.contador set valor = valor + 1 where nombre = 'folio' returning valor");
    const nuevo = `ORD-${valor}`;
    const { rows: [{ id }] } = await tx.query(
      `insert into taller.orden (folio, bicicleta_id, como_llega, trabajo_solicitado, creada_por)
       values ($1, $2, $3, $4, $5) returning id`,
      [nuevo, biciId, datos.comoLlega, datos.trabajo, actor.id]);
    await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
      [id, actor.id, 'Recibida.']);
    return nuevo;
  });
  return detalle(bd, actor, folio);
}

/* ---------- consulta (RF-007, RF-008; PER-006) ---------- */

const ABIERTAS = ['Recibida', 'Esperando aprobación', 'En reparación', 'Esperando refacción', 'Lista para entregar'];

// Total de la última versión aceptada y lo pagado (RN-018). Las refacciones del cliente valen 0.
const CUENTAS = `
  left join lateral (
    select coalesce(sum(l.precio * l.cantidad), 0) as total from taller.linea l
     where l.presupuesto_id = (select p.id from taller.presupuesto p
                                where p.orden_id = o.id and p.estado = 'aceptado' order by p.version desc limit 1)
  ) t on true
  left join lateral (select coalesce(sum(monto), 0) as pagado from taller.pago where orden_id = o.id) pg on true`;

const BASE = `
  select o.id, o.folio, o.estado, o.creada, o.como_llega as "comoLlega", o.trabajo_solicitado as trabajo,
         o.mecanico_id as "mecanicoId", m.nombre as mecanico, o.por_devolver as "porDevolver",
         o.en_revision as "enRevision", t.total, pg.pagado,
         c.nombre as cliente, c.telefono,
         b.marca, b.tipo, b.color, b.rodada, b.numero_serie as "numeroSerie"
    from taller.orden o
    join taller.bicicleta b on b.id = o.bicicleta_id
    join taller.cliente c on c.id = b.cliente_id
    left join taller.usuario m on m.id = o.mecanico_id
    ${CUENTAS}`;

/** Saldo = total cobrable − pagos guardados; se puede entregar si está Lista para entregar con saldo en cero. */
function conCuentas({ id, total, pagado, ...o }) {
  const saldo = deBase(total) - deBase(pagado);
  return { ...o, total: deBase(total) / 100, pagado: deBase(pagado) / 100, saldo: saldo / 100,
    sePuedeEntregar: o.estado === 'Lista para entregar' && saldo === 0 };
}

/** Lo que ve el mecánico: su trabajo, sin precios, pagos ni datos del cliente (RN-006). */
const paraMecanico = (o) => ({
  folio: o.folio, estado: o.estado, creada: o.creada, comoLlega: o.comoLlega, trabajo: o.trabajo,
  marca: o.marca, tipo: o.tipo, color: o.color, rodada: o.rodada, numeroSerie: o.numeroSerie,
});

const sinAcentos = (sql) => `translate(lower(${sql}), 'áéíóúüñ', 'aeiouun')`;

/**
 * RF-007: busca solo por folio, nombre (o parte) o teléfono (RN-017). Sin texto, la lista reciente.
 * El mecánico solo recibe las órdenes asignadas a él (PER-006).
 */
export async function listar(bd, actor, texto) {
  if (actor.rol === 'MEC') {
    const { rows } = await bd.query(
      `${BASE} where o.mecanico_id = $1 and o.estado = any($2) order by o.id desc`, [actor.id, ABIERTAS]);
    return rows.map(paraMecanico);
  }
  const q = typeof texto === 'string' ? texto.normalize('NFC').trim() : '';
  if (!q) {
    const { rows } = await bd.query(`${BASE} order by o.id desc limit 200`);
    return rows.map(conCuentas);
  }
  if (q.length > 100) throw datosInvalidos({ q: 'Use como máximo 100 caracteres.' });
  const folio = /^ord-?\s*(\d{1,12})$/i.exec(q);
  const digitos = q.replace(/[\s-]/g, '');
  let condicion, valores;
  if (folio) {
    condicion = 'o.folio = $1';
    valores = [`ORD-${folio[1]}`];
  } else if (/^\d+$/.test(digitos)) {
    if (digitos.length < 3) throw datosInvalidos({ q: 'Escriba al menos 3 dígitos del teléfono o el folio completo.' });
    condicion = "(c.telefono like '%' || $1 || '%' or o.folio = 'ORD-' || $1)";
    valores = [digitos];
  } else {
    if ([...q].length < 2) throw datosInvalidos({ q: 'Escriba al menos 2 letras del nombre.' });
    const patron = q.replace(/[\\%_]/g, (x) => `\\${x}`);
    condicion = `${sinAcentos('c.nombre')} like '%' || ${sinAcentos('$1')} || '%' escape '\\'`;
    valores = [patron];
  }
  const { rows } = await bd.query(`${BASE} where ${condicion} order by o.id desc limit 200`, valores);
  return rows.map(conCuentas);
}

/** Bloquea la orden; para el mecánico, solo si es el responsable (orden ajena = inexistente, PER-006). */
async function ordenBloqueada(tx, actor, folio) {
  const { rows: [orden] } = await tx.query('select * from taller.orden where folio = $1 for update', [folio]);
  if (!orden || (actor.rol === 'MEC' && orden.mecanico_id !== actor.id)) throw noEncontrada();
  return orden;
}

async function bitacora(tx, ordenId, autorId, texto, soloTaller = false) {
  await tx.query('insert into taller.bitacora (orden_id, autor_id, texto, solo_taller) values ($1, $2, $3, $4)',
    [ordenId, autorId, texto, soloTaller]);
}

async function consumos(bd, ordenId) {
  const { rows } = await bd.query(
    `select m.id, -m.cantidad as cantidad, m.instante, va.id as "varianteId", va.articulo, va.atributos, va.unidad,
            u.nombre as usuario,
            coalesce((select json_agg(json_build_object('id', c.id, 'estado', c.estado, 'ajuste', c.ajuste,
                       'motivo', c.motivo, 'creada', c.creada) order by c.id)
                        from taller.correccion c where c.movimiento_id = m.id), '[]') as correcciones
       from taller.movimiento m join taller.variante va on va.id = m.variante_id
       join taller.usuario u on u.id = m.usuario_id
      where m.orden_id = $1 and m.tipo = 'consumo' order by m.id`, [ordenId]);
  return rows.map(({ articulo, atributos, ...m }) => ({ ...m, descripcion: describir(articulo, atributos) }));
}

export async function detalle(bd, actor, folio) {
  const { rows } = await bd.query(
    `${BASE.replace('select o.id,', `select o.id, o.faltantes, o.cancel_motivo, o.cancel_en, cp.nombre as cancel_por,
       o.resolucion, o.resuelta_en, rp.nombre as resuelta_por, o.devuelta_en, dp.nombre as devuelta_por,
       o.entregada_en, ep.nombre as entregada_por,`)}
       left join taller.usuario cp on cp.id = o.cancel_por
       left join taller.usuario rp on rp.id = o.resuelta_por
       left join taller.usuario dp on dp.id = o.devuelta_por
       left join taller.usuario ep on ep.id = o.entregada_por
     where o.folio = $1`, [folio]);
  const fila = rows[0];
  if (!fila || (actor.rol === 'MEC' && fila.mecanicoId !== actor.id)) throw noEncontrada();
  const id = fila.id;
  const todas = await presupuestos.versiones(bd, id);
  const { rows: bita } = await bd.query(
    `select e.instante, u.nombre as autor, e.texto from taller.bitacora e
       join taller.usuario u on u.id = e.autor_id
      where e.orden_id = $1 and ($2 or not e.solo_taller) order by e.id`, [id, actor.rol !== 'MEC']);

  if (actor.rol === 'MEC') {
    // Lo aceptado, sin precios: el trabajo y las piezas (FUE-003 r2, RN-006).
    const aceptada = todas.filter((p) => p.estado === 'aceptado').at(-1);
    return {
      ...paraMecanico(fila), faltantes: fila.faltantes || [],
      presupuestoPendiente: todas.at(-1)?.estado === 'pendiente',
      trabajos: (aceptada?.lineas || []).filter((l) => l.tipo === 'mano_obra').map((l) => ({ descripcion: l.descripcion })),
      piezas: (aceptada?.lineas || []).filter((l) => l.tipo === 'refaccion').map((l) => ({
        descripcion: l.descripcion, varianteId: l.varianteId, cantidad: l.cantidad, delCliente: l.delCliente, especial: l.especial,
      })),
      consumos: await consumos(bd, id),
      bitacora: bita,
    };
  }

  const { rows: pagos } = await bd.query(
    `select p.id, p.monto, p.metodo, p.tipo, p.instante, u.nombre as usuario from taller.pago p
       join taller.usuario u on u.id = p.usuario_id where p.orden_id = $1 order by p.id`, [id]);
  const { rows: asignaciones } = await bd.query(
    `select a.instante, an.nombre as anterior, nu.nombre as nuevo, po.nombre as por from taller.asignacion a
       left join taller.usuario an on an.id = a.anterior_id join taller.usuario nu on nu.id = a.nuevo_id
       join taller.usuario po on po.id = a.por_id where a.orden_id = $1 order by a.id`, [id]);
  const {
    faltantes, cancel_motivo: motivo, cancel_en: canceladaEn, cancel_por: canceladaPor, resolucion, resuelta_en: resueltaEn,
    resuelta_por: resueltaPor, devuelta_en: devueltaEn, devuelta_por: devueltaPor, entregada_en: entregadaEn,
    entregada_por: entregadaPor, ...resto
  } = fila;
  return {
    ...conCuentas(resto), mecanicoId: fila.mecanicoId, faltantes: faltantes || [],
    cancelacion: motivo ? { motivo, canceladaEn, canceladaPor, resolucion, resueltaEn, resueltaPor, devueltaEn, devueltaPor } : null,
    entrega: entregadaEn ? { entregadaEn, entregadaPor } : null,
    presupuestos: todas.map(presupuestos.enPesos),
    pagos, asignaciones, consumos: await consumos(bd, id), bitacora: bita,
  };
}

/* ---------- RF-006 asignar mecánico (PER-005: solo el propietario) ---------- */

export async function asignar(bd, actor, folio, cuerpo) {
  const mecanicoId = objeto(cuerpo).mecanicoId;
  if (!esId(mecanicoId)) throw datosInvalidos({ mecanicoId: 'Elija un mecánico.' });
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    if (!ABIERTAS.includes(orden.estado)) throw estadoCambiado(orden.estado);
    const { rows: [mecanico] } = await tx.query(
      "select id, nombre from taller.usuario where id = $1 and rol = 'MEC' and activo", [mecanicoId]);
    if (!mecanico) throw datosInvalidos({ mecanicoId: 'Elija un mecánico con cuenta activa.' });
    if (orden.mecanico_id === mecanico.id) throw datosInvalidos({ mecanicoId: `${mecanico.nombre} ya es el responsable.` });
    // RN-002: un solo responsable; el historial guarda anterior, nuevo, quién y cuándo.
    await tx.query('update taller.orden set mecanico_id = $2 where id = $1', [orden.id, mecanico.id]);
    await tx.query('insert into taller.asignacion (orden_id, anterior_id, nuevo_id, por_id) values ($1, $2, $3, $4)',
      [orden.id, orden.mecanico_id, mecanico.id, actor.id]);
    await bitacora(tx, orden.id, actor.id, `${orden.mecanico_id ? 'Reasignada' : 'Asignada'} a ${mecanico.nombre}.`);
    await registrar(tx, actor.id, 'mecanico_asignado', `${folio} → ${mecanico.nombre}`);
    return { mecanico: mecanico.nombre };
  });
}

/* ---------- RF-008 observaciones (bitácora con fecha y autor) ---------- */

export async function observar(bd, actor, folio, cuerpo) {
  const v = revisor();
  const texto = v.texto(objeto(cuerpo).texto, 'texto', 'la observación', { max: 500 });
  v.terminar();
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    const { rows: [e] } = await tx.query(
      'insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3) returning instante',
      [orden.id, actor.id, texto]);
    return { instante: e.instante, autor: actor.nombre, texto };
  });
}

/* ---------- RF-010 piezas usadas y trabajo terminado (PER-007: el mecánico responsable) ---------- */

/**
 * Descuenta las piezas una sola vez y pasa la orden a Lista para entregar, todo junto. Si alguna no alcanza, no
 * descuenta nada y la orden pasa a Esperando refacción (RN-009). Repetir la clave no descuenta otra vez (ERR-007).
 * Las piezas del cliente no se envían: no se descuentan (RN-014).
 */
export async function confirmarPiezas(bd, actor, folio, cuerpo) {
  // Orden de evaluación del SRS: permiso (que sea suya) antes que los datos.
  const { rows: [duena] } = await bd.query('select mecanico_id from taller.orden where folio = $1', [folio]);
  if (!duena || duena.mecanico_id !== actor.id) throw noEncontrada();
  const datos = objeto(cuerpo);
  const v = revisor();
  const capturadas = lista(datos.piezas);
  if (capturadas.length > 40) v.campos.piezas = 'Use como máximo 40 piezas.';
  const piezas = [];
  const vistas = new Set();
  capturadas.slice(0, 40).forEach((p, i) => {
    const d = objeto(p);
    if (!esId(d.varianteId)) v.campos[`variante-${i}`] = 'Elija la pieza del inventario.';
    else if (vistas.has(d.varianteId)) v.campos[`variante-${i}`] = 'Esta pieza ya está en la lista; sume la cantidad.';
    vistas.add(d.varianteId);
    piezas.push({ varianteId: d.varianteId, cantidad: v.entero(d.cantidad, `cantidad-${i}`, 'la cantidad', { min: 1, max: 10_000 }) });
  });
  v.terminar();
  const clave = validarClave(datos.clave);

  const resultado = await transaccion(bd, async (tx) => {
    await reservar(tx, clave, 'piezas', actor);
    const orden = await ordenBloqueada(tx, actor, folio);
    if (orden.estado !== 'En reparación') throw estadoCambiado(orden.estado);
    const ids = piezas.map((p) => p.varianteId).sort((a, b) => a - b);
    // Se bloquean en el mismo orden para que dos confirmaciones a la vez no se esperen entre sí sin fin.
    const { rows: variantes } = await tx.query(
      'select * from taller.variante where id = any($1) order by id for update', [ids]);
    if (variantes.length !== ids.length) throw datosInvalidos({ piezas: 'Una de las piezas ya no existe en el inventario.' });
    const de = (id) => variantes.find((x) => x.id === id);
    const faltantes = piezas.filter((p) => de(p.varianteId).existencia < p.cantidad).map((p) => ({
      varianteId: p.varianteId, descripcion: describir(de(p.varianteId).articulo, de(p.varianteId).atributos),
      existencia: de(p.varianteId).existencia, necesaria: p.cantidad,
    }));
    let salida;
    if (faltantes.length) {
      await tx.query("update taller.orden set estado = 'Esperando refacción', faltantes = $2 where id = $1",
        [orden.id, JSON.stringify(faltantes)]);
      await bitacora(tx, orden.id, actor.id,
        `No hay existencia de: ${faltantes.map((f) => `${f.descripcion} (hay ${f.existencia}, se necesitan ${f.necesaria})`).join('; ')}. Nada se descontó; queda Esperando refacción.`);
      salida = { codigo: 'ERR-003', estado: 'Esperando refacción', faltantes };
    } else {
      for (const p of piezas) {
        await tx.query('update taller.variante set existencia = existencia - $2 where id = $1', [p.varianteId, p.cantidad]);
        await tx.query(
          `insert into taller.movimiento (variante_id, tipo, cantidad, orden_id, usuario_id, operacion)
           values ($1, 'consumo', $2, $3, $4, $5)`, [p.varianteId, -p.cantidad, orden.id, actor.id, clave]);
      }
      await tx.query("update taller.orden set estado = 'Lista para entregar', faltantes = null where id = $1", [orden.id]);
      const usadas = piezas.map((p) => `${describir(de(p.varianteId).articulo, de(p.varianteId).atributos)} × ${p.cantidad}`);
      await bitacora(tx, orden.id, actor.id,
        `Terminó el trabajo. ${usadas.length ? `Piezas usadas: ${usadas.join('; ')}.` : 'Sin piezas del inventario.'}`);
      salida = { estado: 'Lista para entregar', piezas };
    }
    await registrar(tx, actor.id, faltantes.length ? 'piezas_sin_existencia' : 'piezas_confirmadas', folio);
    await guardarResultado(tx, clave, salida);
    return salida;
  });
  // La orden cambió a Esperando refacción (guardado), pero el registro de piezas se rechaza: ERR-003.
  if (resultado.codigo === 'ERR-003') throw sinExistencia(resultado.faltantes, { estado: resultado.estado });
  return resultado;
}

/* ---------- RF-015 cobros (PER-010) ---------- */

async function cuentas(tx, ordenId) {
  const { rows: [r] } = await tx.query(
    `select t.total, pg.pagado from (select $1::bigint as id) o ${CUENTAS}`, [ordenId]);
  const total = deBase(r.total), pagado = deBase(r.pagado);
  return { total, pagado, saldo: total - pagado };
}

const COBRABLES = ['Esperando aprobación', 'En reparación', 'Esperando refacción', 'Lista para entregar'];

/**
 * Pago en efectivo o transferencia, de 0.01 hasta el saldo (Supuesto). El tipo se deduce: liquidación si deja el
 * saldo en cero, abono si la orden ya está Lista para entregar, anticipo en otro caso. Sin porcentaje: el monto lo
 * captura Recepción (M13-3).
 */
export async function pagar(bd, actor, folio, cuerpo) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const monto = v.importe(datos.monto, 'monto', 'el monto', { minimo: 1 });
  const metodo = v.opcion(datos.metodo, 'metodo', ['efectivo', 'transferencia'], 'Elija efectivo o transferencia.');
  v.terminar();
  const clave = validarClave(datos.clave);
  return transaccion(bd, async (tx) => {
    await reservar(tx, clave, 'pago', actor);
    const orden = await ordenBloqueada(tx, actor, folio);
    if (!COBRABLES.includes(orden.estado)) throw estadoCambiado(orden.estado);
    const { saldo } = await cuentas(tx, orden.id);
    if (saldo <= 0) throw datosInvalidos({ monto: 'Esta orden no tiene saldo por cobrar (¿ya tiene un presupuesto aceptado?).' });
    if (monto > saldo) throw datosInvalidos({ monto: `No puede ser mayor que el saldo ($${aTexto(saldo)}).` });
    const tipo = monto === saldo ? 'liquidacion' : orden.estado === 'Lista para entregar' ? 'abono' : 'anticipo';
    const { rows: [pago] } = await tx.query(
      `insert into taller.pago (orden_id, monto, metodo, tipo, usuario_id, operacion)
       values ($1, $2, $3, $4, $5, $6) returning id, monto, metodo, tipo, instante`,
      [orden.id, aTexto(monto), metodo, tipo, actor.id, clave]);
    const nombre = { anticipo: 'Anticipo', abono: 'Abono', liquidacion: 'Liquidación' }[tipo];
    await bitacora(tx, orden.id, actor.id, `${nombre} de $${aTexto(monto)} en ${metodo}. Saldo: $${aTexto(saldo - monto)}.`, true);
    await registrar(tx, actor.id, 'pago', `${folio}: ${aTexto(monto)} ${metodo} (${tipo})`);
    const resultado = { pago: { ...pago, usuario: actor.nombre }, saldo: (saldo - monto) / 100 };
    await guardarResultado(tx, clave, resultado);
    return resultado;
  });
}

/* ---------- RF-016 entregar (PER-010) ---------- */

export async function entregar(bd, actor, folio) {
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    if (orden.estado === 'Entregada') throw repetida({ estado: 'Entregada' });
    if (orden.estado !== 'Lista para entregar') throw estadoCambiado(orden.estado);
    const { saldo } = await cuentas(tx, orden.id);
    if (saldo > 0) throw saldoPendiente(saldo); // RN-004
    await tx.query("update taller.orden set estado = 'Entregada', entregada_por = $2, entregada_en = now() where id = $1",
      [orden.id, actor.id]);
    await bitacora(tx, orden.id, actor.id, 'Bicicleta entregada al cliente.');
    await registrar(tx, actor.id, 'entrega', folio);
    return { estado: 'Entregada' };
  });
}

/* ---------- RF-017 cancelar (PER-011) ---------- */

/**
 * Desde cualquier estado antes de Entregada (SUP-008). No borra nada, no devuelve piezas ni anula cobros (RN-016).
 * Si hubo presupuesto aceptado, piezas o pagos, queda en revisión de Óscar; la bicicleta queda por devolver.
 */
export async function cancelar(bd, actor, folio, cuerpo) {
  const v = revisor();
  const motivo = v.texto(objeto(cuerpo).motivo, 'motivo', 'el motivo de la cancelación', { min: 3, max: 500 });
  v.terminar();
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    if (!ABIERTAS.includes(orden.estado)) throw estadoCambiado(orden.estado);
    const { rows: [r] } = await tx.query(
      `select exists (select 1 from taller.presupuesto where orden_id = $1 and estado = 'aceptado')
           or exists (select 1 from taller.movimiento where orden_id = $1)
           or exists (select 1 from taller.pago where orden_id = $1) as revisar`, [orden.id]);
    await tx.query(
      `update taller.orden set estado = 'Cancelada', cancel_motivo = $2, cancel_por = $3, cancel_en = now(),
         por_devolver = true, en_revision = $4 where id = $1`, [orden.id, motivo, actor.id, r.revisar]);
    await bitacora(tx, orden.id, actor.id, `Cancelada: ${motivo}.${r.revisar ? ' Queda en revisión de Óscar.' : ''} La bicicleta queda por devolver.`);
    await registrar(tx, actor.id, 'cancelacion', `${folio}: ${motivo}`);
    return { estado: 'Cancelada', enRevision: r.revisar, porDevolver: true };
  });
}

/** El propietario cierra la revisión con una resolución (por ejemplo, devolvió el anticipo fuera del sistema). */
export async function resolverRevision(bd, actor, folio, cuerpo) {
  const v = revisor();
  const resolucion = v.texto(objeto(cuerpo).resolucion, 'resolucion', 'la resolución', { min: 3, max: 500 });
  v.terminar();
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    if (orden.estado === 'Cancelada' && orden.resolucion) throw repetida({ resolucion: orden.resolucion });
    if (orden.estado !== 'Cancelada' || !orden.en_revision) throw estadoCambiado(orden.estado);
    await tx.query(
      'update taller.orden set en_revision = false, resolucion = $2, resuelta_por = $3, resuelta_en = now() where id = $1',
      [orden.id, resolucion, actor.id]);
    await bitacora(tx, orden.id, actor.id, `Revisión de Óscar cerrada: ${resolucion}`, true);
    await registrar(tx, actor.id, 'revision_cerrada', folio);
    return { enRevision: false };
  });
}

/** Recepción registra que la bicicleta de una orden cancelada se devolvió al cliente. */
export async function devolver(bd, actor, folio) {
  return transaccion(bd, async (tx) => {
    const orden = await ordenBloqueada(tx, actor, folio);
    if (orden.estado === 'Cancelada' && orden.devuelta_en) throw repetida({ porDevolver: false });
    if (orden.estado !== 'Cancelada' || !orden.por_devolver) throw estadoCambiado(orden.estado);
    await tx.query('update taller.orden set por_devolver = false, devuelta_por = $2, devuelta_en = now() where id = $1',
      [orden.id, actor.id]);
    await bitacora(tx, orden.id, actor.id, 'Bicicleta devuelta al cliente.');
    await registrar(tx, actor.id, 'devolucion', folio);
    return { porDevolver: false };
  });
}
