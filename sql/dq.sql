-- ---------- 03 · Data quality monitor ----------
CREATE SCHEMA IF NOT EXISTS dq;

CREATE TABLE IF NOT EXISTS dq.resultados (
    id          bigserial PRIMARY KEY,
    ejecutado_en timestamptz NOT NULL DEFAULT now(),
    check_id    text    NOT NULL,
    tabla       text    NOT NULL,
    dimension   text    NOT NULL,
    valor       numeric,
    umbral      text,
    estado      text    NOT NULL CHECK (estado IN ('OK','AVISO','FALLO','ERROR')),
    detalle     text
);
CREATE INDEX IF NOT EXISTS ix_dq_check_fecha ON dq.resultados (check_id, ejecutado_en DESC);
