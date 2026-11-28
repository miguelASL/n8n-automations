-- =====================================================================
--  CARGA ATÓMICA EN UNA SOLA SENTENCIA (CTEs con escritura)
--  1) upsert idempotente de filas válidas (solo actualiza si algo cambió)
--  2) filas rechazadas a cuarentena
--  3) registro de auditoría de la ejecución
--  Todo ocurre en la misma transacción: o se escribe todo, o nada.
-- =====================================================================
WITH datos AS (
    SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(
        ciudad text, fecha date, temp_max numeric, temp_min numeric, temp_media numeric,
        precipitacion numeric, viento_max numeric, codigo_tiempo smallint)
),
upsert AS (
    INSERT INTO clima.diario AS d
        (ciudad, fecha, temp_max, temp_min, temp_media, precipitacion, viento_max, codigo_tiempo, run_id)
    SELECT ciudad, fecha, temp_max, temp_min, temp_media, precipitacion, viento_max, codigo_tiempo, $2
    FROM datos
    ON CONFLICT (ciudad, fecha) DO UPDATE SET
        temp_max = EXCLUDED.temp_max, temp_min = EXCLUDED.temp_min, temp_media = EXCLUDED.temp_media,
        precipitacion = EXCLUDED.precipitacion, viento_max = EXCLUDED.viento_max,
        codigo_tiempo = EXCLUDED.codigo_tiempo, run_id = EXCLUDED.run_id, actualizado_en = now()
    WHERE (d.temp_max, d.temp_min, d.temp_media, d.precipitacion, d.viento_max, d.codigo_tiempo)
          IS DISTINCT FROM
          (EXCLUDED.temp_max, EXCLUDED.temp_min, EXCLUDED.temp_media, EXCLUDED.precipitacion, EXCLUDED.viento_max, EXCLUDED.codigo_tiempo)
    RETURNING (xmax = 0) AS insertada
cuarentena AS (
    INSERT INTO clima.rechazos (run_id, registro, motivo)
    SELECT $2, r -> 'registro', r ->> 'motivo' FROM jsonb_array_elements($3::jsonb) AS r
    RETURNING 1
),
auditoria AS (
    INSERT INTO clima.etl_runs (run_id, filas_leidas, insertadas, actualizadas, sin_cambios, rechazadas, calidad_ok, checks, ventana)
    SELECT $2, $7::int,
           (SELECT count(*) FROM upsert WHERE insertada),
           (SELECT count(*) FROM upsert WHERE NOT insertada),
           (SELECT count(*) FROM datos) - (SELECT count(*) FROM upsert),
           (SELECT count(*) FROM cuarentena),
           $4::boolean, $5::jsonb, $6::jsonb
    ON CONFLICT (run_id) DO NOTHING
    RETURNING *
)
SELECT * FROM auditoria;
