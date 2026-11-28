-- ---------- 04 · Job tracker ----------
CREATE SCHEMA IF NOT EXISTS empleo;

CREATE TABLE IF NOT EXISTS empleo.ofertas (
    oferta_id         text PRIMARY KEY,
    titulo            text NOT NULL,
    empresa           text,
    ubicacion         text,
    url               text NOT NULL,
    fuente            text NOT NULL,
    publicada_en      timestamptz,
    estado            text NOT NULL DEFAULT 'nueva'
                      CHECK (estado IN ('nueva','interesante','aplicada','entrevista','oferta','descartada')),
    notas             text,
    primera_vez_visto timestamptz NOT NULL DEFAULT now(),
    ultima_vez_visto  timestamptz NOT NULL DEFAULT now(),
    veces_visto       int NOT NULL DEFAULT 1,
    estado_cambiado_en timestamptz
);
CREATE INDEX IF NOT EXISTS ix_ofertas_estado ON empleo.ofertas (estado);
CREATE INDEX IF NOT EXISTS ix_ofertas_primera ON empleo.ofertas (primera_vez_visto);
