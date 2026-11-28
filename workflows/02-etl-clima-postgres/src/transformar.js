// =====================================================================
//  TRANSFORMAR + CALIDAD DE DATOS
//  - Convierte el formato columnar de Open-Meteo en filas tipadas
//  - Valida cada fila (nulos, rangos, coherencia) => válidas / cuarentena
//  - Calcula checks de calidad del lote completo
//  Devuelve UN item con todo el lote: un solo INSERT set-based en Postgres.
// =====================================================================
const UMBRALES = { tasaRechazoMax: 0.05, tempMin: -30, tempMax: 55 };

const planes = $('Planificar carga incremental').all().map((i) => i.json);
const respuestas = $input.all().map((i) => i.json);
const runId = planes[0]?.run_id;

const filas = [], rechazadas = [], checks = [], ventana = {};
const fuentesKO = [], incompletas = [];
const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
const diasEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000) + 1;

respuestas.forEach((r, i) => {
  const plan = planes[i];
  if (!plan) return;
  const d = r?.daily;
  if (r?.error || !d || !Array.isArray(d.time)) { fuentesKO.push(plan.ciudad); return; }
  ventana[plan.ciudad] = { desde: plan.desde, hasta: plan.hasta, tipo: plan.tipo_carga };
  const esperados = diasEntre(plan.desde, plan.hasta);
  if (d.time.length < esperados) incompletas.push(`${plan.ciudad} (${d.time.length}/${esperados})`);

  d.time.forEach((fecha, k) => {
    const fila = {
      ciudad: plan.ciudad, fecha,
      temp_max: num(d.temperature_2m_max?.[k]), temp_min: num(d.temperature_2m_min?.[k]),
      temp_media: num(d.temperature_2m_mean?.[k]), precipitacion: num(d.precipitation_sum?.[k]),
      viento_max: num(d.wind_speed_10m_max?.[k]), codigo_tiempo: d.weather_code?.[k] ?? null,
    };
    let motivo = null;
    if (fila.temp_max === null || fila.temp_min === null) motivo = 'temperatura nula';
    else if (fila.temp_max < UMBRALES.tempMin || fila.temp_max > UMBRALES.tempMax) motivo = 'temp_max fuera de rango';
    else if (fila.temp_max < fila.temp_min) motivo = 'temp_max < temp_min';
    else if (fila.precipitacion !== null && fila.precipitacion < 0) motivo = 'precipitación negativa';
    if (motivo) rechazadas.push({ registro: fila, motivo });
    else filas.push(fila);
  });
});

// Unicidad dentro del lote (clave natural ciudad+fecha)
const claves = new Set(); let duplicados = 0;
const filasUnicas = filas.filter((f) => { const k = f.ciudad + '|' + f.fecha; if (claves.has(k)) { duplicados++; return false; } claves.add(k); return true; });

const leidas = filas.length + rechazadas.length;
const tasaRechazo = leidas ? rechazadas.length / leidas : 0;
const add = (id, dimension, ok, valor, umbral, detalle) => checks.push({ id, dimension, ok, valor, umbral, detalle });
add('fuentes_disponibles', 'disponibilidad', fuentesKO.length === 0, planes.length - fuentesKO.length, `${planes.length} ciudades`, fuentesKO.length ? 'Fallaron: ' + fuentesKO.join(', ') : 'Todas las ciudades respondieron');
add('completitud_dias', 'completitud', incompletas.length === 0, incompletas.length, '0 ciudades incompletas', incompletas.join(', ') || 'Todos los días esperados recibidos');
add('tasa_rechazo', 'validez', tasaRechazo <= UMBRALES.tasaRechazoMax, Math.round(tasaRechazo * 1000) / 10, `≤ ${UMBRALES.tasaRechazoMax * 100}%`, `${rechazadas.length} de ${leidas} filas a cuarentena`);
add('unicidad_lote', 'unicidad', duplicados === 0, duplicados, '0 duplicados', 'Clave natural (ciudad, fecha)');
add('volumen_minimo', 'volumen', filasUnicas.length > 0, filasUnicas.length, '> 0 filas', 'Filas válidas a cargar');

return [{ json: {
  run_id: runId, filas: filasUnicas, rechazadas, checks, ventana,
  filas_leidas: leidas, calidad_ok: checks.every((c) => c.ok),
} }];
