import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'scripts'))
import n8nlib
ROOT = n8nlib.ROOT

wf = n8nlib.new("02 · ETL incremental Open-Meteo → Postgres (con calidad de datos)", "02-etl", HERE)
T1 = wf.cron("⏰ Cada día 07:00", "0 7 * * *", (0, 200))
T2 = wf.manual((0, 400))
CFG = wf.set("⚙️ Configuración", {
    "email_remitente": "TU_EMAIL@gmail.com",
    "email_destino": "TU_EMAIL@gmail.com",
    "enviar_resumen_siempre": False,
}, (240, 300))
DDL = wf.pg("🧱 Asegurar esquema (DDL idempotente)", open(os.path.join(ROOT, 'sql', 'clima.sql'), encoding='utf-8').read(), (480, 300))
WM = wf.pg("📍 Leer watermark", "watermark.sql", (720, 300))
PLAN = wf.code("Planificar carga incremental", "planificar.js", (960, 300))
EXT = wf.http("🌐 Extraer Open-Meteo (histórico)", "https://archive-api.open-meteo.com/v1/archive", (1200, 300), query=[
    ("latitude", "={{ $json.lat }}"), ("longitude", "={{ $json.lon }}"),
    ("start_date", "={{ $json.desde }}"), ("end_date", "={{ $json.hasta }}"),
    ("daily", "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,wind_speed_10m_max,weather_code"),
    ("timezone", "Europe/Madrid")])
TR = wf.code("Transformar + validar calidad", "transformar.js", (1440, 300))
UP = wf.pg("💾 Upsert idempotente + cuarentena + auditoría", "upsert.sql", (1680, 300),
           replacements="={{ [ JSON.stringify($json.filas), $json.run_id, JSON.stringify($json.rechazadas), $json.calidad_ok, JSON.stringify($json.checks), JSON.stringify($json.ventana), $json.filas_leidas ] }}")
IF = wf.if_true("¿Fallo de calidad o resumen activado?", "={{ $json.calidad_ok !== true || $('⚙️ Configuración').first().json.enviar_resumen_siempre }}", (1920, 300))
HTML = wf.code("Construir email", "alerta.js", (2160, 220))
MAIL = wf.smtp("✉️ Enviar alerta (SMTP Gmail)", (2400, 220), "={{ $('⚙️ Configuración').first().json.email_destino }}", "={{ $json.asunto }}", "={{ $json.html }}")
wf.connect(T1, CFG); wf.connect(T2, CFG)
wf.chain(CFG, DDL, WM, PLAN, EXT, TR, UP, IF)
wf.connect(IF, HTML, out=0); wf.connect(HTML, MAIL)

wf.sticky("## ⚙️ 0. Disparo y configuración\nSe ejecuta cada día a las 07:00 (Europe/Madrid) o a mano.\n\n⚠️ En **⚙️ Configuración** cambia `TU_EMAIL@gmail.com`.\n\n`enviar_resumen_siempre = true` → recibes un resumen también cuando todo va bien.", (-60, -60), 520, 600, 7)
wf.sticky("## 🧱 1. Esquema + watermark\n- **DDL idempotente** (`CREATE … IF NOT EXISTS`): el flujo es autocontenido.\n- **Watermark**: última fecha cargada por ciudad. Si no hay → *backfill* de 90 días.\n- Reprocesa siempre los **últimos 5 días** (datos tardíos/corregidos).", (440, -60), 720, 600, 5)
wf.sticky("## 🌐 2. Extract\nUna petición por ciudad a la API histórica de Open-Meteo (gratis, sin API key).\n3 reintentos. Si una ciudad falla, **las demás se cargan igual** y el check de disponibilidad lo marca.", (1160, -60), 260, 600, 6)
wf.sticky("## 🧪 3. Transform + Data Quality\nFormato columnar → filas tipadas.\nValidación por fila → válidas / **cuarentena**.\nChecks del lote: disponibilidad, completitud, validez, unicidad, volumen.", (1400, -60), 260, 600, 4)
wf.sticky("## 💾 4. Load atómico\nUna sola sentencia SQL con CTEs:\n**upsert** `ON CONFLICT` (solo actualiza si cambia algo) + **cuarentena** + **auditoría** en `clima.etl_runs`.\nRe-ejecutar = 0 duplicados.", (1640, -60), 260, 600, 3)
wf.sticky("## 🚨 5. Alertas\nSi falla algún check → email con el detalle.\nSi el flujo **rompe** (API caída, BD caída) → lo captura el **Gestor global de errores** (workflow 10).\n\n⚠️ Credencial **SMTP** en el nodo de email y **Postgres** en los nodos 🧱📍💾.", (1880, -60), 680, 600, 2)
wf.save(os.path.dirname(HERE), "ETL diario incremental de clima de 5 ciudades españolas a Postgres, con watermark, upsert idempotente, cuarentena, auditoría y alertas de calidad.")
