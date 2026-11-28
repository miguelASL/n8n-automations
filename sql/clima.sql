-- ---------- 02 · ETL clima (capa "silver" + control de cargas) ----------
CREATE SCHEMA IF NOT EXISTS clima;

CREATE TABLE IF NOT EXISTS clima.diario (
    ciudad          text        NOT NULL,
    fecha           date        NOT NULL,
    temp_max        numeric(4,1),
    temp_min        numeric(4,1),
    temp_media      numeric(4,1),
    precipitacion   numeric(6,1),
    viento_max      numeric(5,1),
    codigo_tiempo   smallint,
    run_id          text        NOT NULL,
    cargado_en      timestamptz NOT NULL DEFAULT now(),
    actualizado_en  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (ciudad, fecha),                  
    CONSTRAINT ck_temp CHECK (temp_max IS NULL OR temp_min IS NULL OR temp_max >= temp_min)
);

CREATE TABLE IF NOT EXISTS clima.rechazos (
    id          bigserial PRIMARY KEY,
    run_id      text        NOT NULL,
    registro    jsonb       NOT NULL,
    motivo      text        NOT NULL,
    creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clima.etl_runs (        
    run_id          text PRIMARY KEY,
    inicio          timestamptz NOT NULL DEFAULT now(),
    filas_leidas    int  NOT NULL,
    insertadas      int  NOT NULL,
    actualizadas    int  NOT NULL,
    sin_cambios     int  NOT NULL,
    rechazadas      int  NOT NULL,
    calidad_ok      boolean NOT NULL,
    checks          jsonb   NOT NULL,   
    ventana         jsonb   NOT NULL
);
