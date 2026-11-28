-- ---------- 10 · Monitorización de errores ----------
CREATE SCHEMA IF NOT EXISTS monitor;

CREATE TABLE IF NOT EXISTS monitor.errores (
    id            bigserial PRIMARY KEY,
    ocurrido_en   timestamptz NOT NULL DEFAULT now(),
    workflow_id   text,
    workflow      text,
    nodo          text,
    mensaje       text,
    ejecucion_id  text,
    ejecucion_url text,
    modo          text
);
