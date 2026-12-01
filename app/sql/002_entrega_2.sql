-- Taller al Día · esquema de la Entrega 2 (RF-002 a RF-018, RF-020 y RF-021).
-- Se puede ejecutar varias veces. Las reglas que no se pueden saltar viven también aquí, no solo en el servicio:
-- existencia nunca negativa (RN-003), versión aceptada o rechazada inmutable (RN-001), clave de operación única
-- (ERR-007), movimientos y pagos que no se borran (RN-016).

-- Operaciones con clave (SUP-010, RF-020): confirmar piezas, pagos, entradas y aprobar correcciones.
-- Si la misma clave llega dos veces, la segunda recibe el resultado de la primera y no repite el efecto.
create table if not exists taller.operacion (
  clave      text        primary key check (clave ~ '^[A-Za-z0-9_-]{8,64}$'),
  tipo       text        not null,
  usuario_id bigint      not null references taller.usuario (id),
  instante   timestamptz not null default now(),
  resultado  jsonb       not null default '{}'
);

-- DAT-007 Variante de inventario. CAM-004 (Esteban, 1 dic 2026): cada variante tiene un precio de venta que
-- el presupuesto propone; si Recepción lo cambia, el presupuesto queda por autorizar (RN-019).
create table if not exists taller.variante (
  id         bigint generated always as identity primary key,
  articulo   text        not null check (articulo in ('Cadena', 'Cámara', 'Llanta', 'Chicote de freno',
               'Chicote de cambios', 'Balata', 'Parche', 'Lubricante')),
  atributos  jsonb       not null default '{}' check (jsonb_typeof(atributos) = 'object'),
  unidad     text        not null check (unidad in ('pz', 'ml')),
  existencia integer     not null default 0 check (existencia >= 0),          -- RN-003
  minimo     integer              check (minimo >= 0),                         -- RN-013; vacío = pendiente (PEN-001)
  precio     numeric(10, 2) not null check (precio >= 0),                      -- CAM-004
  ficticio   boolean     not null default true,                                -- RES-005
  creada     timestamptz not null default now()
);
-- RN-012: la combinación de artículo y atributos es única (sin distinguir mayúsculas).
create unique index if not exists variante_unica on taller.variante (articulo, lower(atributos::text));

-- DAT-006 Servicio del catálogo y sus piezas sugeridas (RN-015: no se descuentan).
create table if not exists taller.servicio (
  id          bigint generated always as identity primary key,
  nombre      text        not null check (char_length(nombre) between 2 and 80 and nombre = btrim(nombre)),
  precio_base numeric(10, 2) not null check (precio_base >= 0),
  ficticio    boolean     not null default true,
  creado      timestamptz not null default now()
);
create unique index if not exists servicio_nombre_unico on taller.servicio (lower(nombre));

create table if not exists taller.servicio_pieza (
  servicio_id bigint  not null references taller.servicio (id),
  variante_id bigint  not null references taller.variante (id),
  cantidad    integer not null check (cantidad between 1 and 10000),
  primary key (servicio_id, variante_id)
);

-- DAT-003 Orden: datos de la Entrega 2.
alter table taller.orden add column if not exists faltantes     jsonb;          -- piezas que se esperan (EST-004)
alter table taller.orden add column if not exists entregada_por bigint references taller.usuario (id);
alter table taller.orden add column if not exists entregada_en  timestamptz;
alter table taller.orden add column if not exists cancel_motivo text check (char_length(cancel_motivo) between 3 and 500);
alter table taller.orden add column if not exists cancel_por    bigint references taller.usuario (id);
alter table taller.orden add column if not exists cancel_en     timestamptz;
alter table taller.orden add column if not exists por_devolver  boolean not null default false;
alter table taller.orden add column if not exists devuelta_por  bigint references taller.usuario (id);
alter table taller.orden add column if not exists devuelta_en   timestamptz;
alter table taller.orden add column if not exists en_revision   boolean not null default false;
alter table taller.orden add column if not exists resolucion    text check (char_length(resolucion) between 3 and 500);
alter table taller.orden add column if not exists resuelta_por  bigint references taller.usuario (id);
alter table taller.orden add column if not exists resuelta_en   timestamptz;
create index if not exists orden_mecanico on taller.orden (mecanico_id);
create index if not exists orden_bicicleta on taller.orden (bicicleta_id);

-- Bitácora: las entradas de cobros y precios no se muestran al mecánico (RN-006).
alter table taller.bitacora add column if not exists solo_taller boolean not null default false;

-- DAT-004 Historial de asignación: solo se agrega.
create table if not exists taller.asignacion (
  id          bigint generated always as identity primary key,
  orden_id    bigint      not null references taller.orden (id),
  anterior_id bigint      references taller.usuario (id),
  nuevo_id    bigint      not null references taller.usuario (id),
  por_id      bigint      not null references taller.usuario (id),
  instante    timestamptz not null default now()
);
create index if not exists asignacion_orden on taller.asignacion (orden_id);

-- DAT-005 Presupuesto (versión) y sus líneas.
create table if not exists taller.presupuesto (
  id            bigint generated always as identity primary key,
  orden_id      bigint      not null references taller.orden (id),
  version       integer     not null check (version >= 1),
  adicional     boolean     not null,
  estado        text        not null default 'pendiente' check (estado in ('pendiente', 'aceptado', 'rechazado')),
  por_autorizar boolean     not null default false,                     -- RN-019
  autorizado_por bigint     references taller.usuario (id),
  autorizado_en timestamptz,
  revision      integer     not null default 1,                         -- concurrencia al editar (RF-003)
  creado_por    bigint      not null references taller.usuario (id),
  creado        timestamptz not null default now(),
  respondido_por bigint     references taller.usuario (id),
  respondido_en timestamptz,
  unique (orden_id, version)
);

create table if not exists taller.linea (
  id             bigint generated always as identity primary key,
  presupuesto_id bigint  not null references taller.presupuesto (id),
  posicion       integer not null,
  tipo           text    not null check (tipo in ('mano_obra', 'refaccion')),
  descripcion    text    not null check (char_length(descripcion) between 1 and 200),
  servicio_id    bigint  references taller.servicio (id),
  variante_id    bigint  references taller.variante (id),
  especial       boolean not null default false,       -- pieza especial: fuera del inventario
  del_cliente    boolean not null default false,       -- RN-014
  cantidad       integer not null check (cantidad between 1 and 10000),
  precio         numeric(10, 2) not null check (precio >= 0),      -- unitario
  precio_base    numeric(10, 2) check (precio_base >= 0),          -- el del catálogo al guardar
  heredada       boolean not null default false,       -- «aprobado antes» (RF-009)
  check (tipo = 'refaccion' or (variante_id is null and not especial and not del_cliente and cantidad = 1)),
  check (tipo = 'mano_obra' or servicio_id is null),
  check (not del_cliente or precio = 0),
  check (not especial or variante_id is null)
);
create index if not exists linea_presupuesto on taller.linea (presupuesto_id);

-- RN-001 y RN-007: una versión aceptada o rechazada ya no cambia, ni sus líneas.
create or replace function taller.presupuesto_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Un presupuesto no se puede borrar' using errcode = 'P0006';
  end if;
  if old.estado <> 'pendiente' then
    raise exception 'Un presupuesto aceptado o rechazado no cambia' using errcode = 'P0006';
  end if;
  return new;
end $$;
drop trigger if exists presupuesto_inmutable on taller.presupuesto;
create trigger presupuesto_inmutable before update or delete on taller.presupuesto
  for each row execute function taller.presupuesto_inmutable();

create or replace function taller.linea_inmutable() returns trigger
language plpgsql set search_path = '' as $$
declare
  id_presupuesto bigint := coalesce(new.presupuesto_id, old.presupuesto_id);
begin
  if (select estado from taller.presupuesto where id = id_presupuesto) <> 'pendiente' then
    raise exception 'Las líneas de un presupuesto aceptado o rechazado no cambian' using errcode = 'P0006';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
drop trigger if exists linea_inmutable on taller.linea;
create trigger linea_inmutable before insert or update or delete on taller.linea
  for each row execute function taller.linea_inmutable();

-- DAT-009 Solicitud de corrección (se declara antes del movimiento, que la referencia).
create table if not exists taller.correccion (
  id             bigint generated always as identity primary key,
  movimiento_id  bigint      not null,
  solicitante_id bigint      not null references taller.usuario (id),
  motivo         text        not null check (char_length(motivo) between 3 and 500),
  ajuste         integer     not null check (ajuste <> 0 and ajuste between -10000 and 10000),
  estado         text        not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  resuelta_por   bigint      references taller.usuario (id),
  resuelta_en    timestamptz,
  creada         timestamptz not null default now()
);
-- Una sola solicitud pendiente por movimiento.
create unique index if not exists correccion_pendiente on taller.correccion (movimiento_id) where estado = 'pendiente';

-- DAT-008 Movimiento de inventario: inmutable.
create table if not exists taller.movimiento (
  id            bigint generated always as identity primary key,
  variante_id   bigint      not null references taller.variante (id),
  tipo          text        not null check (tipo in ('consumo', 'entrada', 'correccion')),
  cantidad      integer     not null check (cantidad <> 0),
  orden_id      bigint      references taller.orden (id),
  correccion_id bigint      references taller.correccion (id),
  usuario_id    bigint      not null references taller.usuario (id),
  operacion     text        references taller.operacion (clave),
  instante      timestamptz not null default now(),
  check (tipo <> 'consumo' or (cantidad < 0 and orden_id is not null)),
  check (tipo <> 'entrada' or cantidad > 0),
  check (tipo <> 'correccion' or correccion_id is not null)
);
create index if not exists movimiento_variante on taller.movimiento (variante_id);
create index if not exists movimiento_orden on taller.movimiento (orden_id);
-- Una corrección aprobada se aplica una sola vez (RN-010).
create unique index if not exists movimiento_correccion_unico on taller.movimiento (correccion_id)
  where correccion_id is not null;

do $$ begin
  alter table taller.correccion add constraint correccion_movimiento
    foreign key (movimiento_id) references taller.movimiento (id);
exception when duplicate_object then null; end $$;

-- DAT-010 Pago: no se borra; la cancelación no lo anula (RN-016).
create table if not exists taller.pago (
  id         bigint generated always as identity primary key,
  orden_id   bigint      not null references taller.orden (id),
  monto      numeric(10, 2) not null check (monto > 0),
  metodo     text        not null check (metodo in ('efectivo', 'transferencia')),
  tipo       text        not null check (tipo in ('anticipo', 'abono', 'liquidacion')),
  usuario_id bigint      not null references taller.usuario (id),
  operacion  text        not null unique references taller.operacion (clave),
  instante   timestamptz not null default now()
);
create index if not exists pago_orden on taller.pago (orden_id);

-- Movimientos, pagos y el historial de asignación no se editan ni se borran (RN-001, RN-016).
create or replace function taller.solo_agregar() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Este registro no puede borrarse ni cambiarse' using errcode = 'P0006';
end $$;
drop trigger if exists movimiento_solo_agregar on taller.movimiento;
create trigger movimiento_solo_agregar before update or delete on taller.movimiento
  for each row execute function taller.solo_agregar();
drop trigger if exists pago_solo_agregar on taller.pago;
create trigger pago_solo_agregar before update or delete on taller.pago
  for each row execute function taller.solo_agregar();
drop trigger if exists asignacion_solo_agregar on taller.asignacion;
create trigger asignacion_solo_agregar before update or delete on taller.asignacion
  for each row execute function taller.solo_agregar();
drop trigger if exists bitacora_solo_agregar on taller.bitacora;
create trigger bitacora_solo_agregar before update or delete on taller.bitacora
  for each row execute function taller.solo_agregar();

-- PER-014 y RN-001: una orden no se borra; se cancela con un motivo.
drop trigger if exists orden_no_se_borra on taller.orden;
create trigger orden_no_se_borra before delete on taller.orden
  for each row execute function taller.solo_agregar();

alter table taller.operacion      enable row level security;
alter table taller.variante       enable row level security;
alter table taller.servicio       enable row level security;
alter table taller.servicio_pieza enable row level security;
alter table taller.asignacion     enable row level security;
alter table taller.presupuesto    enable row level security;
alter table taller.linea          enable row level security;
alter table taller.correccion     enable row level security;
alter table taller.movimiento     enable row level security;
alter table taller.pago           enable row level security;
