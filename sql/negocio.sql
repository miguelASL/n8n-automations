-- ---------- 08 / 09 · Negocio local ----------
CREATE SCHEMA IF NOT EXISTS negocio;

CREATE TABLE IF NOT EXISTS negocio.resenas_solicitudes (
    id          bigserial PRIMARY KEY,
    nombre      text NOT NULL,
    email       text NOT NULL,
    servicio    text,
    estado      text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','enviada','error')),
    creado_en   timestamptz NOT NULL DEFAULT now(),
    enviado_en  timestamptz
);
CREATE INDEX IF NOT EXISTS ix_resenas_email ON negocio.resenas_solicitudes (email, creado_en DESC);

CREATE TABLE IF NOT EXISTS negocio.leads (
    id            bigserial PRIMARY KEY,
    nombre        text NOT NULL,
    email         text NOT NULL,
    telefono      text,
    negocio       text,
    servicio      text,
    presupuesto   text,
    mensaje       text,
    puntuacion    int,
    categoria     text CHECK (categoria IN ('caliente','templado','frio')),
    motivos       jsonb,
    clasificado_por text NOT NULL DEFAULT 'reglas',
    es_duplicado  boolean NOT NULL DEFAULT false,
    estado        text NOT NULL DEFAULT 'nuevo',
    creado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_leads_email ON negocio.leads (email, creado_en DESC);
