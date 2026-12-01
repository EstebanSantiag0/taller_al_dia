// Pantallas del propietario: bandeja de pendientes, personal (RF-006), estadísticas (RF-018) y auditoría (3.7.1).
import * as presupuestos from './presupuestos.js';
import * as inventario from './inventario.js';

const ABIERTAS = ['Recibida', 'Esperando aprobación', 'En reparación', 'Esperando refacción', 'Lista para entregar'];

/** Lo que espera a Óscar: precios por autorizar, correcciones, revisiones de cancelaciones y órdenes sin asignar. */
export async function pendientes(bd) {
  const { rows: revisiones } = await bd.query(
    `select folio, cancel_motivo as motivo, cancel_en as "canceladaEn" from taller.orden
      where estado = 'Cancelada' and en_revision order by cancel_en`);
  const { rows: sinAsignar } = await bd.query(
    `select folio, estado, creada from taller.orden
      where mecanico_id is null and estado in ('En reparación', 'Esperando refacción') order by id`);
  const { rows: [r] } = await bd.query(
    'select count(*)::int as n from taller.variante where minimo is not null and existencia <= minimo');
  return {
    autorizaciones: await presupuestos.bandeja(bd),
    correcciones: await inventario.correccionesPendientes(bd),
    revisiones, sinAsignar, avisosInventario: r.n,
  };
}

/** Mecánicos y su carga de trabajo (órdenes abiertas a su cargo), y las órdenes abiertas sin responsable. */
export async function personal(bd) {
  const { rows: mecanicos } = await bd.query(
    `select u.id, u.nombre, u.usuario, u.activo,
            coalesce(json_agg(json_build_object('folio', o.folio, 'estado', o.estado) order by o.id)
              filter (where o.id is not null), '[]') as ordenes
       from taller.usuario u
       left join taller.orden o on o.mecanico_id = u.id and o.estado = any($1)
      where u.rol = 'MEC' group by u.id order by u.activo desc, u.nombre`, [ABIERTAS]);
  const { rows: sinAsignar } = await bd.query(
    `select o.folio, o.estado, o.trabajo_solicitado as trabajo, b.marca, b.tipo, b.color, b.rodada
       from taller.orden o join taller.bicicleta b on b.id = o.bicicleta_id
      where o.mecanico_id is null and o.estado = any($1) order by o.id`, [ABIERTAS]);
  return { mecanicos, sinAsignar };
}

/**
 * RF-018 con las definiciones de SUP-004: semana de lunes a domingo en America/Mexico_City; ingresos por la fecha
 * del pago guardado (incluye anticipos); pendientes = órdenes abiertas; terminados = órdenes entregadas en la semana.
 */
export async function estadisticas(bd, semanas = 8) {
  const { rows } = await bd.query(
    `with semanas as (
       select generate_series(
         date_trunc('week', now() at time zone 'America/Mexico_City') - make_interval(weeks => $1 - 1),
         date_trunc('week', now() at time zone 'America/Mexico_City'), interval '1 week') as inicio)
     select to_char(s.inicio, 'YYYY-MM-DD') as inicio,
            to_char(s.inicio + interval '6 days', 'YYYY-MM-DD') as fin,
            coalesce((select sum(p.monto) from taller.pago p
                       where p.instante at time zone 'America/Mexico_City' >= s.inicio
                         and p.instante at time zone 'America/Mexico_City' < s.inicio + interval '1 week'), 0) as ingresos,
            (select count(*)::int from taller.orden o
              where o.estado = 'Entregada' and o.entregada_en at time zone 'America/Mexico_City' >= s.inicio
                and o.entregada_en at time zone 'America/Mexico_City' < s.inicio + interval '1 week') as terminados
       from semanas s order by s.inicio desc`, [semanas]);
  const { rows: estados } = await bd.query(
    'select estado, count(*)::int as n from taller.orden where estado = any($1) group by estado', [ABIERTAS]);
  const porEstado = Object.fromEntries(ABIERTAS.map((e) => [e, estados.find((x) => x.estado === e)?.n ?? 0]));
  return {
    semanas: rows.map((s) => ({ ...s, ingresos: Number(s.ingresos) })),
    pendientes: Object.values(porEstado).reduce((a, b) => a + b, 0),
    porEstado,
  };
}

/** Quién, cuándo y qué (3.7.1). Nunca contiene contraseñas ni identificadores de sesión. */
export async function auditoria(bd) {
  const { rows } = await bd.query(
    `select a.instante, u.nombre as usuario, a.accion, a.detalle from taller.auditoria a
       left join taller.usuario u on u.id = a.usuario_id order by a.id desc limit 300`);
  return rows;
}
