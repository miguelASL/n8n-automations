// =====================================================================
//  PLANIFICAR CARGA INCREMENTAL
//  Lee el watermark (última fecha cargada por ciudad) y decide qué rango
//  de fechas hay que pedir a la API. Primera vez => backfill.
//  Siempre reprocesa los últimos N días para absorber datos tardíos:
//  como el upsert es idempotente, reprocesar no duplica nada.
// =====================================================================
const CONFIG = {
  ciudades: [
    { ciudad: 'Málaga', lat: 36.7213, lon: -4.4214 },
    { ciudad: 'Sevilla', lat: 37.3891, lon: -5.9845 },
    { ciudad: 'Granada', lat: 37.1773, lon: -3.5986 },
    { ciudad: 'Madrid', lat: 40.4168, lon: -3.7038 },
    { ciudad: 'Barcelona', lat: 41.3874, lon: 2.1686 },
  ],
  diasBackfill: 90, // primera carga: últimos 90 días
  diasReproceso: 5, // ventana de reproceso (late-arriving data)
};

const iso = (d) => d.toISOString().slice(0, 10);
const sumarDias = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
// "hoy" en horario de Madrid, no en UTC
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
const hasta = sumarDias(hoy, -1); // solo días completos

const watermarks = $input.first().json.watermarks || {};
const runId = `etl-clima-${hoy}-${$execution.id}`;

return CONFIG.ciudades
  .map((c) => {
    const wm = watermarks[c.ciudad];
    const desde = wm ? sumarDias(wm, -(CONFIG.diasReproceso - 1)) : sumarDias(hasta, -(CONFIG.diasBackfill - 1));
    return { json: { ...c, desde, hasta, watermark_previo: wm || null, tipo_carga: wm ? 'incremental' : 'backfill', run_id: runId } };
  })
  .filter((i) => i.json.desde <= i.json.hasta);
