-- Watermark por ciudad. Siempre devuelve 1 fila (aunque la tabla esté vacía)
SELECT COALESCE(json_object_agg(ciudad, ultima_fecha), '{}'::json) AS watermarks
FROM (SELECT ciudad, MAX(fecha)::text AS ultima_fecha FROM clima.diario GROUP BY ciudad) t;
