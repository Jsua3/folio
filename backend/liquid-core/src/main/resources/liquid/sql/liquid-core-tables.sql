-- DDL de referencia de liquid-core (§4).
-- Cada proyecto copia estas sentencias en su primera migración Flyway (V1__base.sql).
-- No se ejecuta automáticamente: el esquema siempre nace por Flyway, nunca por ddl-auto.

CREATE TABLE IF NOT EXISTS idempotency_key (
    clave          text PRIMARY KEY,
    respuesta_hash text,
    creado_en      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id bigint,
    accion     text NOT NULL,
    entidad    text NOT NULL,
    entidad_id text,
    detalle    jsonb NOT NULL DEFAULT '{}'::jsonb,
    ip         text,
    creado_en  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_accion ON audit_log (accion, creado_en DESC);
