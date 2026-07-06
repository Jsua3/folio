-- V1: tablas base de liquid-core (idempotencia + auditoría).
-- Fuente de referencia: liquid-core /liquid/sql/liquid-core-tables.sql
-- Las tablas de dominio del proyecto empiezan en V2__.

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
