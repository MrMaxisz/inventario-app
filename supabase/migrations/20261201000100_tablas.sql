-- =============================================================================
-- Sistema de inventarios por proyecto · Migración 1 de 5
-- Tipos, tablas, llaves e índices.
-- Convenciones:
--   * Cantidades en numeric(14,4); factores y costos unitarios en numeric(14,6).
--   * Todo el stock se guarda en la unidad base del material.
--   * Los costos viven en tablas *_costo separadas para poder ocultarlos con RLS
--     a quien no tiene el permiso "ver costos".
-- =============================================================================

create schema if not exists interno;
revoke all on schema interno from public;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.rol_proyecto as enum
  ('compras', 'gerente', 'bodeguero', 'residente', 'tecnico', 'lectura');

create type public.estado_proyecto as enum ('activo', 'archivado');

create type public.tipo_movimiento as enum (
  'carga_inicial',   -- importación del inventario existente (+)
  'entrada',         -- material recibido de proveedor (+)
  'compra_urgente',  -- compra en ferretería ya confirmada o aprobada (+)
  'salida',          -- despacho a obra = consumo (-)
  'devolucion',      -- material que regresa de la obra a bodega (+)
  'traslado',        -- sobrante que sale del proyecto, p. ej. al archivar (-)
  'ajuste',          -- corrección por conteo, merma, etc. (+/-)
  'reversion'        -- anula otro movimiento con el movimiento inverso
);

create type public.tipo_documento as enum ('factura', 'ccf', 'ticket', 'remision', 'otro');

create type public.estado_requisicion as enum
  ('borrador', 'enviada', 'aprobada', 'rechazada', 'comprada', 'recibida');

create type public.estado_compra_urgente as enum
  ('pendiente', 'confirmada', 'aprobada', 'rechazada');

create type public.estado_herramienta as enum
  ('disponible', 'prestada', 'mantenimiento', 'danada', 'extraviada', 'baja');

create type public.condicion_herramienta as enum ('buena', 'danada', 'extraviada');

create type public.tipo_proveedor as enum ('empresa', 'ferreteria', 'persona');

create type public.tipo_unidad as enum ('conteo', 'longitud', 'peso', 'volumen');

-- -----------------------------------------------------------------------------
-- Personas y proyectos
-- -----------------------------------------------------------------------------
create table public.perfiles (
  id         uuid primary key references auth.users (id) on delete restrict,
  nombre     text not null check (length(trim(nombre)) > 0),
  correo     text not null unique,
  telefono   text,
  es_admin   boolean not null default false,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
comment on table public.perfiles is
  'Una fila por usuario de Auth. Nunca se borra: se desactiva con activo = false.';

create table public.proyectos (
  id                   uuid primary key default gen_random_uuid(),
  codigo               text not null unique check (length(trim(codigo)) > 0),
  nombre               text not null check (length(trim(nombre)) > 0),
  cliente              text,
  ubicacion            text,
  estado               public.estado_proyecto not null default 'activo',
  encargado_bodega_id  uuid references public.perfiles (id),
  fecha_inicio         date,
  fecha_fin            date,
  archivado_en         timestamptz,
  archivado_por        uuid references public.perfiles (id),
  creado_en            timestamptz not null default now(),
  creado_por           uuid references public.perfiles (id) default auth.uid()
);
create index proyectos_estado_idx on public.proyectos (estado);

-- Presupuesto aparte para poder ocultarlo a quien no ve costos.
create table public.presupuestos (
  proyecto_id     uuid primary key references public.proyectos (id),
  monto_usd       numeric(14, 2) not null check (monto_usd >= 0),
  actualizado_en  timestamptz not null default now()
);

-- Permisos por proyecto: un rol base + 5 permisos que se activan por separado.
create table public.proyecto_miembros (
  proyecto_id            uuid not null references public.proyectos (id),
  usuario_id             uuid not null references public.perfiles (id),
  rol                    public.rol_proyecto not null,
  ver_costos             boolean not null default false,
  compras_urgentes       boolean not null default false,
  ajustes                boolean not null default false,
  aprobar_requisiciones  boolean not null default false,
  exportar               boolean not null default false,
  asignado_en            timestamptz not null default now(),
  primary key (proyecto_id, usuario_id),
  -- "Solo el área de compras aprueba o rechaza requisiciones"
  constraint aprobar_solo_compras check (not aprobar_requisiciones or rol = 'compras'),
  constraint ajustes_solo_bodega check (not ajustes or rol in ('gerente', 'bodeguero', 'residente')),
  constraint lectura_sin_compras check (not compras_urgentes or rol <> 'lectura')
);
create index proyecto_miembros_usuario_idx on public.proyecto_miembros (usuario_id);

-- -----------------------------------------------------------------------------
-- Catálogo
-- -----------------------------------------------------------------------------
create table public.unidades (
  codigo  text primary key,             -- 'm', 'u', 'rollo', 'caja'...
  nombre  text not null,
  tipo    public.tipo_unidad not null
);

create table public.materiales (
  id             uuid primary key default gen_random_uuid(),
  codigo         text not null unique check (length(trim(codigo)) > 0),
  descripcion    text not null check (length(trim(descripcion)) > 0),
  categoria      text not null default 'General',
  especificacion text,
  unidad_base    text not null references public.unidades (codigo),
  stock_minimo   numeric(14, 4) not null default 0 check (stock_minimo >= 0),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  creado_por     uuid references public.perfiles (id) default auth.uid()
);
create index materiales_categoria_idx on public.materiales (categoria);

-- Unidades alternas de cada material. La unidad base tiene factor 1 implícito.
create table public.material_unidades (
  material_id  uuid not null references public.materiales (id),
  unidad       text not null references public.unidades (codigo),
  factor       numeric(14, 6) not null check (factor > 0),  -- 1 unidad = factor × unidad base
  primary key (material_id, unidad)
);

create table public.proveedores (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null check (length(trim(nombre)) > 0),
  tipo       public.tipo_proveedor not null default 'empresa',
  nit        text,
  nrc        text,
  contacto   text,
  telefono   text,
  correo     text,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
create unique index proveedores_nombre_uidx on public.proveedores (lower(nombre));

-- Materiales recurrentes: proveedor, SKU y precio de lista (solo referencia).
create table public.material_proveedores (
  id            uuid primary key default gen_random_uuid(),
  material_id   uuid not null references public.materiales (id),
  proveedor_id  uuid not null references public.proveedores (id),
  sku           text,
  precio_lista  numeric(14, 4) check (precio_lista >= 0),
  unidad        text references public.unidades (codigo),
  fecha_precio  date,
  notas         text,
  constraint material_proveedor_sku_unico unique nulls not distinct (material_id, proveedor_id, sku)
);
create index material_proveedores_material_idx on public.material_proveedores (material_id);

-- -----------------------------------------------------------------------------
-- Requisiciones (solicitudes de compra)
-- -----------------------------------------------------------------------------
create table public.requisiciones (
  id              uuid primary key default gen_random_uuid(),
  numero          bigint generated always as identity unique,
  proyecto_id     uuid not null references public.proyectos (id),
  estado          public.estado_requisicion not null default 'borrador',
  titulo          text not null check (length(trim(titulo)) > 0),
  necesaria_para  date,
  notas           text,
  creado_por      uuid not null references public.perfiles (id) default auth.uid(),
  creado_en       timestamptz not null default now(),
  enviada_en      timestamptz,
  decidido_por    uuid references public.perfiles (id),
  decidido_en     timestamptz,
  motivo_rechazo  text,
  numero_oc       text,
  proveedor_id    uuid references public.proveedores (id),
  comprada_por    uuid references public.perfiles (id),
  comprada_en     timestamptz,
  recibida_en     timestamptz
);
create index requisiciones_proyecto_estado_idx on public.requisiciones (proyecto_id, estado);

create table public.requisicion_lineas (
  id                      uuid primary key default gen_random_uuid(),
  requisicion_id          uuid not null references public.requisiciones (id) on delete cascade,
  proyecto_id             uuid not null references public.proyectos (id),  -- lo llena un trigger
  material_id             uuid not null references public.materiales (id),
  cantidad                numeric(14, 4) not null check (cantidad > 0),
  unidad                  text not null references public.unidades (codigo),
  factor                  numeric(14, 6) not null check (factor > 0),       -- lo llena un trigger
  cantidad_base           numeric(14, 4) not null check (cantidad_base > 0), -- lo llena un trigger
  cantidad_comprada_base  numeric(14, 4) check (cantidad_comprada_base >= 0), -- lo llena Compras
  notas                   text
);
create index requisicion_lineas_req_idx on public.requisicion_lineas (requisicion_id);

-- Precio negociado por línea (por unidad base). Solo lo ve quien ve costos.
create table public.requisicion_precios (
  linea_id              uuid primary key references public.requisicion_lineas (id),
  proyecto_id           uuid not null references public.proyectos (id),
  precio_unitario_base  numeric(14, 6) not null check (precio_unitario_base >= 0)
);

-- -----------------------------------------------------------------------------
-- Compras urgentes (ferretería)
-- -----------------------------------------------------------------------------
create table public.compras_urgentes (
  id                uuid primary key default gen_random_uuid(),
  numero            bigint generated always as identity unique,
  proyecto_id       uuid not null references public.proyectos (id),
  estado            public.estado_compra_urgente not null default 'pendiente',
  comprado_por      uuid not null references public.perfiles (id),
  fecha_compra      date not null default current_date,
  proveedor_id      uuid references public.proveedores (id),
  proveedor_texto   text,
  documento_tipo    public.tipo_documento not null default 'ticket',
  documento_numero  text,
  motivo            text not null check (length(trim(motivo)) > 0),  -- qué y para qué
  total_usd         numeric(14, 2) not null check (total_usd >= 0),
  comprobante_ruta  text not null,
  registrado_en     timestamptz not null default now(),
  decidido_por      uuid references public.perfiles (id),
  decidido_en       timestamptz,
  nota_decision     text,
  constraint compra_con_proveedor check (proveedor_id is not null or length(trim(coalesce(proveedor_texto, ''))) > 0)
);
create index compras_urgentes_proyecto_estado_idx on public.compras_urgentes (proyecto_id, estado);

create table public.compra_urgente_lineas (
  id              uuid primary key default gen_random_uuid(),
  compra_id       uuid not null references public.compras_urgentes (id),
  proyecto_id     uuid not null references public.proyectos (id),
  material_id     uuid not null references public.materiales (id),
  cantidad        numeric(14, 4) not null check (cantidad > 0),
  unidad          text not null references public.unidades (codigo),
  factor          numeric(14, 6) not null check (factor > 0),
  costo_unitario  numeric(14, 6) not null check (costo_unitario >= 0)  -- por unidad comprada
);
create index compra_urgente_lineas_compra_idx on public.compra_urgente_lineas (compra_id);

-- -----------------------------------------------------------------------------
-- Movimientos de stock (kardex). Nunca se editan ni se borran.
-- -----------------------------------------------------------------------------
create table public.movimientos (
  id                       uuid primary key default gen_random_uuid(),
  numero                   bigint generated always as identity unique,
  proyecto_id              uuid not null references public.proyectos (id),
  tipo                     public.tipo_movimiento not null,
  fecha                    timestamptz not null default now(),
  registrado_por           uuid not null references public.perfiles (id),
  proveedor_id             uuid references public.proveedores (id),
  documento_tipo           public.tipo_documento,
  documento_numero         text,
  requisicion_id           uuid references public.requisiciones (id),
  numero_oc                text,
  compra_urgente_id        uuid unique references public.compras_urgentes (id),
  persona_usuario_id       uuid references public.perfiles (id),  -- quien retira o devuelve
  persona_nombre           text,                                  -- si no tiene usuario
  destino                  text,                                  -- para qué / a dónde
  ubicacion_obra           text,                                  -- nivel, local, circuito
  motivo                   text,
  comprobante_ruta         text,                                  -- foto en Storage
  requiere_revision        boolean not null default false,       -- no coincide con la OC
  movimiento_revertido_id  uuid unique references public.movimientos (id),
  notas                    text,
  constraint entrada_completa check (
    tipo <> 'entrada' or (
      proveedor_id is not null
      and comprobante_ruta is not null
      and (documento_numero is not null or numero_oc is not null))),
  constraint salida_completa check (
    tipo not in ('salida', 'devolucion') or (
      (persona_usuario_id is not null or length(trim(coalesce(persona_nombre, ''))) > 0)
      and length(trim(coalesce(destino, ''))) > 0)),
  constraint motivo_obligatorio check (
    tipo not in ('ajuste', 'reversion', 'traslado') or length(trim(coalesce(motivo, ''))) > 0),
  constraint reversion_con_origen check ((tipo = 'reversion') = (movimiento_revertido_id is not null)),
  constraint compra_urgente_con_origen check ((tipo = 'compra_urgente') = (compra_urgente_id is not null))
);
create index movimientos_proyecto_fecha_idx on public.movimientos (proyecto_id, fecha desc);
create index movimientos_requisicion_idx on public.movimientos (requisicion_id) where requisicion_id is not null;
create index movimientos_revision_idx on public.movimientos (proyecto_id) where requiere_revision;

create table public.movimiento_lineas (
  id                    uuid primary key default gen_random_uuid(),
  movimiento_id         uuid not null references public.movimientos (id),
  proyecto_id           uuid not null references public.proyectos (id),
  material_id           uuid not null references public.materiales (id),
  cantidad              numeric(14, 4) not null check (cantidad > 0),  -- en la unidad registrada
  unidad                text not null references public.unidades (codigo),
  factor                numeric(14, 6) not null check (factor > 0),
  delta_base            numeric(14, 4) not null check (delta_base <> 0), -- + suma, - resta
  requisicion_linea_id  uuid references public.requisicion_lineas (id)
);
create index movimiento_lineas_mov_idx on public.movimiento_lineas (movimiento_id);
create index movimiento_lineas_proy_mat_idx on public.movimiento_lineas (proyecto_id, material_id);
create index movimiento_lineas_reqlinea_idx on public.movimiento_lineas (requisicion_linea_id)
  where requisicion_linea_id is not null;

create table public.movimiento_lineas_costo (
  linea_id             uuid primary key references public.movimiento_lineas (id),
  proyecto_id          uuid not null references public.proyectos (id),
  costo_unitario_base  numeric(14, 6) not null check (costo_unitario_base >= 0),
  valor                numeric(14, 4) not null,      -- con signo: + entra, - sale
  costo_estimado       boolean not null default false -- no se conocía el costo real
);
create index movimiento_lineas_costo_proy_idx on public.movimiento_lineas_costo (proyecto_id);

-- Saldo actual por proyecto y material (lo mantienen solo las funciones).
create table public.saldos (
  proyecto_id     uuid not null references public.proyectos (id),
  material_id     uuid not null references public.materiales (id),
  cantidad        numeric(14, 4) not null default 0,
  actualizado_en  timestamptz not null default now(),
  primary key (proyecto_id, material_id),
  -- Segunda barrera: aunque una función fallara, la base rechaza un saldo negativo.
  constraint saldo_no_negativo check (cantidad >= 0)
);

create table public.saldos_costo (
  proyecto_id     uuid not null,
  material_id     uuid not null,
  valor           numeric(14, 4) not null default 0 check (valor >= 0),
  costo_promedio  numeric(14, 6) not null default 0 check (costo_promedio >= 0),
  primary key (proyecto_id, material_id),
  foreign key (proyecto_id, material_id) references public.saldos (proyecto_id, material_id)
);

-- Costo real que Compras registra después para una línea con costo estimado.
create table public.valorizaciones (
  id              uuid primary key default gen_random_uuid(),
  linea_id        uuid not null unique references public.movimiento_lineas (id),
  proyecto_id     uuid not null references public.proyectos (id),
  costo_anterior  numeric(14, 6) not null,
  costo_nuevo     numeric(14, 6) not null check (costo_nuevo >= 0),
  delta_valor     numeric(14, 4) not null,
  aplicado_a      text not null check (aplicado_a in ('existencia', 'consumo')),
  registrado_por  uuid not null references public.perfiles (id),
  registrado_en   timestamptz not null default now(),
  nota            text
);
create index valorizaciones_proyecto_idx on public.valorizaciones (proyecto_id);

-- El gerente marca como revisada una entrada que no coincidía con la OC.
create table public.revisiones_entrada (
  movimiento_id  uuid primary key references public.movimientos (id),
  proyecto_id    uuid not null references public.proyectos (id),
  revisado_por   uuid not null references public.perfiles (id),
  revisado_en    timestamptz not null default now(),
  comentario     text not null check (length(trim(comentario)) > 0)
);

-- -----------------------------------------------------------------------------
-- Herramientas
-- -----------------------------------------------------------------------------
create table public.herramientas (
  id                uuid primary key default gen_random_uuid(),
  codigo            text not null unique check (length(trim(codigo)) > 0),  -- va en el QR
  nombre            text not null,
  marca             text,
  modelo            text,
  serie             text,
  valor_referencia  numeric(14, 2) check (valor_referencia >= 0),
  proyecto_id       uuid references public.proyectos (id),  -- ubicación; null = bodega de la empresa
  estado            public.estado_herramienta not null default 'disponible',
  foto_ruta         text,
  notas             text,
  creado_en         timestamptz not null default now(),
  creado_por        uuid references public.perfiles (id) default auth.uid()
);
create index herramientas_proyecto_idx on public.herramientas (proyecto_id);

create table public.prestamos (
  id                      uuid primary key default gen_random_uuid(),
  herramienta_id          uuid not null references public.herramientas (id),
  proyecto_id             uuid not null references public.proyectos (id),
  responsable_usuario_id  uuid references public.perfiles (id),
  responsable_nombre      text,
  entregado_por           uuid not null references public.perfiles (id),
  entregado_en            timestamptz not null default now(),
  devolver_antes_de       date,
  notas                   text,
  constraint prestamo_con_responsable check (
    responsable_usuario_id is not null or length(trim(coalesce(responsable_nombre, ''))) > 0)
);
create index prestamos_herramienta_idx on public.prestamos (herramienta_id, entregado_en desc);
create index prestamos_proyecto_idx on public.prestamos (proyecto_id);

create table public.devoluciones (
  id            uuid primary key default gen_random_uuid(),
  prestamo_id   uuid not null unique references public.prestamos (id),
  proyecto_id   uuid not null references public.proyectos (id),
  recibido_por  uuid not null references public.perfiles (id),
  devuelto_en   timestamptz not null default now(),
  condicion     public.condicion_herramienta not null,
  notas         text
);

-- Cambios de estado o de ubicación fuera de un préstamo (mantenimiento, baja, traslado).
create table public.herramienta_cambios (
  id              uuid primary key default gen_random_uuid(),
  herramienta_id  uuid not null references public.herramientas (id),
  de_proyecto_id  uuid references public.proyectos (id),
  a_proyecto_id   uuid references public.proyectos (id),
  de_estado       public.estado_herramienta not null,
  a_estado        public.estado_herramienta not null,
  motivo          text not null check (length(trim(motivo)) > 0),
  registrado_por  uuid not null references public.perfiles (id),
  registrado_en   timestamptz not null default now()
);
create index herramienta_cambios_herr_idx on public.herramienta_cambios (herramienta_id, registrado_en desc);

-- -----------------------------------------------------------------------------
-- Bitácora de auditoría (solo inserción)
-- -----------------------------------------------------------------------------
create table public.bitacora (
  id           bigint generated always as identity primary key,
  ocurrido_en  timestamptz not null default now(),
  usuario_id   uuid,
  accion       text not null,       -- INSERT, UPDATE, DELETE o nombre de la acción
  tabla        text not null,
  registro_id  text,
  proyecto_id  uuid,
  antes        jsonb,
  despues      jsonb,
  motivo       text,
  dispositivo  text                 -- user-agent del navegador, si está disponible
);
create index bitacora_fecha_idx on public.bitacora (ocurrido_en desc);
create index bitacora_registro_idx on public.bitacora (tabla, registro_id);
create index bitacora_proyecto_idx on public.bitacora (proyecto_id, ocurrido_en desc);
