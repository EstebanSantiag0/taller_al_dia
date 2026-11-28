-- Taller al Día · esquema de la Entrega 1 (RF-019 y RF-001).
-- Se puede ejecutar varias veces. Todo vive en el esquema "taller": la API pública de Supabase
-- solo expone "public", y además se activa RLS sin políticas en cada tabla.

create schema if not exists taller;
revoke all on schema taller from public;

-- DAT-011 Usuario
create table if not exists taller.usuario (
  id      bigint generated always as identity primary key,
  usuario text        not null check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  nombre  text        not null check (char_length(nombre) between 1 and 100 and nombre = btrim(nombre)),
  rol     text        not null check (rol in ('REC', 'MEC', 'PRO')),
  hash    text        not null,
  activo  boolean     not null default true,
  creado  timestamptz not null default now()
);
create unique index if not exists usuario_nombre_unico on taller.usuario (usuario);

-- Sesiones. Solo se guarda el resumen del identificador. PEN-005 (cerrado con M15-4): se cierran tras
-- minutos_sin_uso sin actividad: 15 en una computadora, 10080 (7 días) en un celular Android.
create table if not exists taller.sesion (
  token_hash text        primary key,
  usuario_id bigint      not null references taller.usuario (id),
  creada     timestamptz not null default now(),
  ultimo_uso timestamptz not null default now()
);
alter table taller.sesion add column if not exists minutos_sin_uso integer not null default 15
  check (minutos_sin_uso between 1 and 10080);
create index if not exists sesion_usuario on taller.sesion (usuario_id);

-- Límite de intentos de inicio de sesión. Se cuenta por el nombre escrito, exista o no la cuenta.
create table if not exists taller.intento (
  usuario         text primary key,
  fallidos        int  not null,
  bloqueado_hasta timestamptz
);

-- DAT-001 Cliente
create table if not exists taller.cliente (
  id         bigint generated always as identity primary key,
  nombre     text        not null check (char_length(nombre) between 2 and 100 and nombre = btrim(nombre)),
  telefono   text        not null check (telefono ~ '^[0-9]{10}$'),
  creado_por bigint      not null references taller.usuario (id),
  creado     timestamptz not null default now()
);
create index if not exists cliente_telefono on taller.cliente (telefono);

-- DAT-002 Bicicleta (sin "modelo")
create table if not exists taller.bicicleta (
  id           bigint generated always as identity primary key,
  cliente_id   bigint not null references taller.cliente (id),
  marca        text   not null check (char_length(marca) between 1 and 40),
  tipo         text   not null check (char_length(tipo) between 1 and 40),
  color        text   not null check (char_length(color) between 1 and 40),
  rodada       text   not null check (char_length(rodada) between 1 and 10),
  numero_serie text            check (char_length(numero_serie) between 1 and 40)
);
create index if not exists bicicleta_cliente on taller.bicicleta (cliente_id);

-- Consecutivo del folio. Una fila bloqueada dentro de la transacción: sin repetidos ni huecos.
create table if not exists taller.contador (
  nombre text   primary key,
  valor  bigint not null
);
insert into taller.contador (nombre, valor) values ('folio', 1000) on conflict (nombre) do nothing;

-- DAT-003 Orden (estados EST-001 a EST-007)
create table if not exists taller.orden (
  id                 bigint generated always as identity primary key,
  folio              text        not null unique,
  bicicleta_id       bigint      not null references taller.bicicleta (id),
  como_llega         text        not null check (char_length(como_llega) between 1 and 500),
  trabajo_solicitado text        not null check (char_length(trabajo_solicitado) between 1 and 500),
  estado             text        not null default 'Recibida' check (estado in
    ('Recibida', 'Esperando aprobación', 'En reparación', 'Esperando refacción',
     'Lista para entregar', 'Entregada', 'Cancelada')),
  mecanico_id        bigint      references taller.usuario (id),
  creada_por         bigint      not null references taller.usuario (id),
  creada             timestamptz not null default now()
);

create or replace function taller.folio_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.folio is distinct from old.folio then
    raise exception 'El folio no se puede cambiar';
  end if;
  return new;
end $$;
drop trigger if exists orden_folio_inmutable on taller.orden;
create trigger orden_folio_inmutable before update on taller.orden
  for each row execute function taller.folio_inmutable();

-- Bitácora de la orden: solo se agregan entradas.
create table if not exists taller.bitacora (
  id       bigint generated always as identity primary key,
  orden_id bigint      not null references taller.orden (id),
  instante timestamptz not null default now(),
  autor_id bigint      not null references taller.usuario (id),
  texto    text        not null
);
create index if not exists bitacora_orden on taller.bitacora (orden_id);

-- Auditoría (ERR-001 y administración de usuarios). Nunca guarda contraseñas.
create table if not exists taller.auditoria (
  id         bigint generated always as identity primary key,
  instante   timestamptz not null default now(),
  usuario_id bigint      references taller.usuario (id),
  accion     text        not null,
  detalle    text        not null default ''
);

alter table taller.usuario   enable row level security;
alter table taller.sesion    enable row level security;
alter table taller.intento   enable row level security;
alter table taller.cliente   enable row level security;
alter table taller.bicicleta enable row level security;
alter table taller.contador  enable row level security;
alter table taller.orden     enable row level security;
alter table taller.bitacora  enable row level security;
alter table taller.auditoria enable row level security;
