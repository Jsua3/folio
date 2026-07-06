-- V2: dominio de Folio — CRM + facturación (§9.1 del documento rector).
-- Montos en COP como bigint (sin decimales, §1.3); el único punto de redondeo
-- es el IVA al emitir (half-up en servicio). Estados como text + CHECK.

CREATE TABLE empresa (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre          text NOT NULL,
    nit             text NOT NULL,
    direccion       text,
    ciudad          text,
    iva_pct         numeric(5,2) NOT NULL DEFAULT 19,
    prefijo_factura text NOT NULL DEFAULT 'FAC',
    logo_url        text
);

CREATE TABLE usuario (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email     text NOT NULL UNIQUE,
    hash      text NOT NULL,
    nombre    text NOT NULL,
    rol       text NOT NULL CHECK (rol IN ('ADMIN', 'VENDEDOR', 'CONTADOR')),
    creado_en timestamptz NOT NULL DEFAULT now()
);

-- Rotación estricta de refresh tokens (liquid-core entrega el jti anterior a invalidar)
CREATE TABLE refresh_token (
    jti        text PRIMARY KEY,
    usuario_id bigint NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    expira_en  timestamptz NOT NULL,
    revocado   boolean NOT NULL DEFAULT false,
    creado_en  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cliente (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre    text NOT NULL,
    nit_cc    text,
    email     text,
    telefono  text,
    ciudad    text,
    notas     text,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE oportunidad (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cliente_id         bigint NOT NULL REFERENCES cliente (id) ON DELETE CASCADE,
    titulo             text NOT NULL,
    valor_estimado_cop bigint NOT NULL DEFAULT 0 CHECK (valor_estimado_cop >= 0),
    etapa              text NOT NULL DEFAULT 'NUEVO'
                       CHECK (etapa IN ('NUEVO', 'CONTACTADO', 'PROPUESTA', 'NEGOCIACION', 'GANADO', 'PERDIDO')),
    responsable_id     bigint REFERENCES usuario (id),
    creado_en          timestamptz NOT NULL DEFAULT now(),
    actualizado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_oportunidad_etapa ON oportunidad (etapa);
CREATE INDEX idx_oportunidad_cliente ON oportunidad (cliente_id);

CREATE TABLE actividad (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cliente_id     bigint NOT NULL REFERENCES cliente (id) ON DELETE CASCADE,
    oportunidad_id bigint REFERENCES oportunidad (id) ON DELETE SET NULL,
    usuario_id     bigint REFERENCES usuario (id),
    tipo           text NOT NULL CHECK (tipo IN ('NOTA', 'LLAMADA', 'REUNION', 'EMAIL')),
    contenido      text NOT NULL,
    fecha          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_actividad_cliente ON actividad (cliente_id, fecha DESC);
CREATE INDEX idx_actividad_oportunidad ON actividad (oportunidad_id, fecha DESC);

CREATE TABLE producto_servicio (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre     text NOT NULL,
    precio_cop bigint NOT NULL CHECK (precio_cop >= 0),
    tipo       text NOT NULL CHECK (tipo IN ('PRODUCTO', 'SERVICIO')),
    activo     boolean NOT NULL DEFAULT true
);

CREATE TABLE cotizacion (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero         text NOT NULL UNIQUE,
    cliente_id     bigint NOT NULL REFERENCES cliente (id),
    estado         text NOT NULL DEFAULT 'BORRADOR'
                   CHECK (estado IN ('BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA')),
    vence          date,
    notas          text,
    creada_en      timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_cotizacion_estado ON cotizacion (estado);

CREATE TABLE cotizacion_item (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cotizacion_id        bigint NOT NULL REFERENCES cotizacion (id) ON DELETE CASCADE,
    producto_servicio_id bigint REFERENCES producto_servicio (id),
    descripcion          text NOT NULL,
    cantidad             integer NOT NULL CHECK (cantidad > 0),
    precio_unitario_cop  bigint NOT NULL CHECK (precio_unitario_cop >= 0),
    orden                integer NOT NULL DEFAULT 0
);

CREATE TABLE factura (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero        text NOT NULL UNIQUE,
    cliente_id    bigint NOT NULL REFERENCES cliente (id),
    cotizacion_id bigint REFERENCES cotizacion (id),
    subtotal_cop  bigint NOT NULL CHECK (subtotal_cop >= 0),
    iva_cop       bigint NOT NULL CHECK (iva_cop >= 0),
    total_cop     bigint NOT NULL CHECK (total_cop >= 0),
    estado        text NOT NULL DEFAULT 'EMITIDA'
                  CHECK (estado IN ('EMITIDA', 'PAGADA', 'VENCIDA', 'ANULADA')),
    emitida_en    timestamptz NOT NULL DEFAULT now(),
    vence         date NOT NULL,
    pagada_en     timestamptz
);
CREATE INDEX idx_factura_estado_vence ON factura (estado, vence);

CREATE TABLE factura_item (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    factura_id           bigint NOT NULL REFERENCES factura (id) ON DELETE CASCADE,
    producto_servicio_id bigint REFERENCES producto_servicio (id),
    descripcion          text NOT NULL,
    cantidad             integer NOT NULL CHECK (cantidad > 0),
    precio_unitario_cop  bigint NOT NULL CHECK (precio_unitario_cop >= 0),
    orden                integer NOT NULL DEFAULT 0
);

-- Numeración transaccional: se lee con SELECT ... FOR UPDATE dentro de la
-- transacción de emisión (§9.1). Formato {prefijo}-{año}-{n:05d}.
CREATE TABLE consecutivo (
    empresa_id bigint NOT NULL REFERENCES empresa (id),
    tipo       text NOT NULL CHECK (tipo IN ('FACTURA', 'COTIZACION')),
    valor      bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (empresa_id, tipo)
);
