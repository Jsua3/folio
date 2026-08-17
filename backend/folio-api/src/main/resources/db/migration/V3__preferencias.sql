-- V3: preferencias de usuario (spec §4.4).
-- jsonb y no una columna `tema` porque el backlog ya contempla mas claves
-- (idioma, densidad) y anadir una no debe costar una migracion en cinco
-- proyectos. El valor se valida en el servidor contra el enum liquid.cuenta.Tema.
ALTER TABLE usuario
  ADD COLUMN preferencias jsonb NOT NULL DEFAULT '{}'::jsonb;
