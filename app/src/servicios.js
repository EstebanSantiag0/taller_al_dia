// RF-002 Catálogo de servicios. PER-004: el propietario crea y edita; Recepción consulta.
// RN-015: cambiar el catálogo no altera presupuestos ya guardados (cada línea guarda su propio precio) y las
// piezas sugeridas no se descuentan.
import { transaccion } from './bd.js';
import { datosInvalidos, noEncontrado } from './errores.js';
import { registrar } from './auditoria.js';
import { aTexto } from './dinero.js';
import { describir } from './inventario.js';
import { revisor, objeto, lista, esId } from './validacion.js';

export async function listar(bd) {
  const { rows } = await bd.query(
    `select s.id, s.nombre, s.precio_base as "precioBase", s.ficticio,
            coalesce(json_agg(json_build_object('varianteId', v.id, 'articulo', v.articulo, 'atributos', v.atributos,
              'cantidad', p.cantidad, 'precio', v.precio, 'unidad', v.unidad) order by v.articulo, v.id)
              filter (where v.id is not null), '[]') as piezas
       from taller.servicio s
       left join taller.servicio_pieza p on p.servicio_id = s.id
       left join taller.variante v on v.id = p.variante_id
      group by s.id order by lower(s.nombre)`);
  return rows.map((s) => ({
    ...s,
    piezas: s.piezas.map(({ articulo, atributos, ...p }) => ({ ...p, descripcion: describir(articulo, atributos) })),
  }));
}

function validar(cuerpo) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const nombre = v.texto(datos.nombre, 'nombre', 'el nombre del servicio', { min: 2, max: 80 });
  const precioBase = v.importe(datos.precioBase, 'precioBase', 'el precio base de mano de obra');
  const piezas = [];
  const vistas = new Set();
  const capturadas = lista(datos.piezas);
  if (capturadas.length > 20) v.campos.piezas = 'Use como máximo 20 piezas sugeridas.';
  capturadas.slice(0, 20).forEach((p, i) => {
    const pieza = objeto(p);
    if (!esId(pieza.varianteId)) v.campos[`pieza-${i}`] = 'Elija la pieza del inventario.';
    else if (vistas.has(pieza.varianteId)) v.campos[`pieza-${i}`] = 'Esta pieza ya está en la lista.';
    const cantidad = v.entero(pieza.cantidad, `cantidad-${i}`, 'la cantidad', { min: 1, max: 10_000 });
    vistas.add(pieza.varianteId);
    piezas.push({ varianteId: pieza.varianteId, cantidad });
  });
  const ficticio = datos.ficticio !== false;
  v.terminar();
  return { nombre, precioBase, piezas, ficticio };
}

async function guardarPiezas(tx, servicioId, piezas) {
  await tx.query('delete from taller.servicio_pieza where servicio_id = $1', [servicioId]);
  if (!piezas.length) return;
  const { rows } = await tx.query('select id from taller.variante where id = any($1)', [piezas.map((p) => p.varianteId)]);
  if (rows.length !== piezas.length) throw datosInvalidos({ piezas: 'Una de las piezas ya no existe en el inventario.' });
  for (const p of piezas) {
    await tx.query('insert into taller.servicio_pieza (servicio_id, variante_id, cantidad) values ($1, $2, $3)',
      [servicioId, p.varianteId, p.cantidad]);
  }
}

async function conNombreUnico(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e.code === '23505' && /servicio_nombre/.test(e.constraint || '')) {
      throw datosInvalidos({ nombre: 'Ya existe un servicio con ese nombre.' });
    }
    throw e;
  }
}

export async function crear(bd, actor, cuerpo) {
  const d = validar(cuerpo);
  const id = await conNombreUnico(() => transaccion(bd, async (tx) => {
    const { rows: [s] } = await tx.query(
      'insert into taller.servicio (nombre, precio_base, ficticio) values ($1, $2, $3) returning id',
      [d.nombre, aTexto(d.precioBase), d.ficticio]);
    await guardarPiezas(tx, s.id, d.piezas);
    await registrar(tx, actor.id, 'servicio_creado', `${d.nombre}: ${aTexto(d.precioBase)}`);
    return s.id;
  }));
  return (await listar(bd)).find((s) => s.id === id);
}

export async function editar(bd, actor, id, cuerpo) {
  const d = validar(cuerpo);
  await conNombreUnico(() => transaccion(bd, async (tx) => {
    const { rows: [antes] } = await tx.query('select * from taller.servicio where id = $1 for update', [id]);
    if (!antes) throw noEncontrado();
    await tx.query('update taller.servicio set nombre = $2, precio_base = $3, ficticio = $4 where id = $1',
      [id, d.nombre, aTexto(d.precioBase), d.ficticio]);
    await guardarPiezas(tx, id, d.piezas);
    await registrar(tx, actor.id, 'servicio_editado',
      `${antes.nombre} → ${d.nombre}: ${aTexto(Math.round(antes.precio_base * 100))} → ${aTexto(d.precioBase)}`);
  }));
  return (await listar(bd)).find((s) => s.id === id);
}
