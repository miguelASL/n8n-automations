# 02 · 🏗️ ETL incremental Open-Meteo → Postgres con calidad de datos

> **Estado:** ✅ probado de principio a fin en local (n8n + Postgres 17 en Docker). Primera carga: **450 filas**. Re-ejecuciones: **0 insertadas, 25 sin cambios**, sin duplicar.
> **Nivel:** Avanzado · **Credenciales:** Postgres + SMTP · **Coste:** 0 €

![Alerta de calidad](ejemplo-alerta.png)

## El problema
La mayoría de ejemplos de ETL en n8n son «HTTP → Google Sheets». En un entorno real un pipeline tiene que poder **relanzarse sin duplicar**, cargar **solo lo nuevo**, aguantar que **una fuente falle**, apartar los **datos malos** y dejar **trazabilidad** de cada ejecución.

## El valor
Pipeline diario que carga el clima histórico de 5 ciudades (Málaga, Sevilla, Granada, Madrid y Barcelona) en Postgres con patrones de Data Engineering de producción:

| Patrón | Cómo se implementa |
|---|---|
| **Carga incremental** | *Watermark* = `MAX(fecha)` por ciudad. Primera vez → *backfill* de 90 días. |
| **Datos tardíos** | Siempre reprocesa los **últimos 5 días** (ventana de reproceso). |
| **Idempotencia** | `INSERT … ON CONFLICT (ciudad, fecha) DO UPDATE … WHERE … IS DISTINCT FROM …` → solo actualiza si algo cambió. |
| **Carga atómica** | Una sola sentencia con CTEs: upsert + cuarentena + auditoría en la misma transacción. |
| **Set-based** | Todo el lote viaja como un único `jsonb` → `jsonb_to_recordset` (1 query, no 450). |
| **Data quality** | Validación por fila (nulos, rangos, coherencia) + 5 checks de lote (disponibilidad, completitud, validez, unicidad, volumen). |
| **Cuarentena** | Las filas inválidas van a `clima.rechazos` con su motivo, no se pierden. |
| **Observabilidad** | `clima.etl_runs`: leídas / insertadas / actualizadas / sin cambios / rechazadas por ejecución + linaje (`run_id` en cada fila). |
| **Aislamiento de fallos** | Si una ciudad falla, las demás se cargan y el check de disponibilidad avisa. |
| **DDL idempotente** | El flujo crea su esquema (`CREATE … IF NOT EXISTS`): es autocontenido. |

## Arquitectura
```mermaid
flowchart LR
  T[⏰ 07:00 / ▶️] --> C[⚙️ Config] --> D[🧱 DDL idempotente] --> W[📍 Watermark por ciudad]
  W --> P[🗓️ Planificar: backfill o incremental + reproceso 5 días]
  P --> X[🌐 Open-Meteo Archive x5 ciudades]
  X --> Q[🧪 Transform + Data Quality]
  Q --> L[(💾 Postgres: upsert + cuarentena + auditoría en 1 transacción)]
  L --> I{¿Fallo de calidad?}
  I -- sí --> E[✉️ Alerta HTML]
  L -.-> R[(clima.diario / clima.rechazos / clima.etl_runs)]
```

Modelo de datos (ver [`sql/clima.sql`](../../sql/clima.sql)):
```mermaid
erDiagram
  ETL_RUNS ||--o{ DIARIO : "run_id"
  ETL_RUNS ||--o{ RECHAZOS : "run_id"
  DIARIO {
    text ciudad PK
    date fecha PK
    numeric temp_max
    numeric temp_min
    numeric precipitacion
    text run_id
  }
  RECHAZOS {
    bigserial id PK
    text run_id
    jsonb registro
    text motivo
  }
  ETL_RUNS {
    text run_id PK
    int insertadas
    int actualizadas
    int sin_cambios
    int rechazadas
    bool calidad_ok
    jsonb checks
  }
```

## Nodos usados
Schedule/Manual Trigger · Set · Postgres (Execute Query con parámetros `$1…$7`) · Code ×3 · HTTP Request (reintentos) · IF · Send Email (SMTP).

## Puesta en marcha
1. Levanta Postgres con el [`docker-compose.yml`](../../docker-compose.yml) del repo (crea las tablas solo).
2. En n8n crea la credencial **Postgres**: host `postgres`, puerto `5432`, base de datos `datos`, usuario/contraseña los del `.env`. Asígnala a los nodos 🧱 📍 💾.
3. Asigna la credencial **SMTP** al nodo ✉️ y cambia `TU_EMAIL@gmail.com` en **⚙️ Configuración**.
4. *Execute workflow* → la primera ejecución hace backfill de 90 días × 5 ciudades.
5. Publica el flujo cuando quieras que se ejecute solo a las 07:00 (Europe/Madrid). El PC tiene que estar encendido con Docker.

Ciudades, días de backfill y ventana de reproceso: objeto `CONFIG` en `src/planificar.js`.

## Resultados reales

Probado el **28 de noviembre de 2026** en un n8n autoalojado (Docker en Windows) con Postgres 17 local, zona **Europe/Madrid**. API real de Open-Meteo, sin datos de mentira.

**Primera ejecución** (14:38, `clima.etl_runs`):

- 450 filas leídas → **450 insertadas** (backfill de 90 días × 5 ciudades).

**Re-ejecuciones** (runs 2, 4 y 5; la última es `etl-clima-2026-11-28-5`):

- 25 leídas · **0 insertadas** · **0 actualizadas** · **25 sin cambios** · 0 en cuarentena.
- `calidad_ok = True`.
- Email: `✅ ETL clima OK · 0 nuevas, 0 actualizadas` (el resumen siempre está activado en esta instancia; si lo apagas con `enviar_resumen_siempre = false`, el flujo solo escribe cuando algo falla).

**Checks de calidad del lote** (los 5 en verde):

| Check | Resultado |
|---|---|
| `fuentes_disponibles` | 5 de 5 ciudades |
| `completitud_dias` | 0 incompletas |
| `tasa_rechazo` | 0 % (umbral ≤ 5 %) |
| `unicidad_lote` | 0 duplicados |
| `volumen_minimo` | 25 filas (ventana de reproceso de 5 días) |

**Datos en `clima.diario`:** las 5 ciudades están cargadas. En Málaga el histórico empieza el **2026-08-30** (por ejemplo, `temp_max = 29.9`). Consulta hecha desde la extensión PostgreSQL de Cursor contra el Postgres local.

Eso es la **idempotencia** en la práctica: puedes lanzar el flujo las veces que quieras y no se duplica ni una fila.

### Tus capturas

Esta carpeta no incluye capturas del ordenador donde se ha probado (emails, consultas o el lienzo). Si quieres añadirlas al repo, suéltalas en [`capturas/`](../../capturas/) con estos nombres:

- `capturas/email-ok.png` — el email `✅ ETL clima OK`.
- `capturas/etl-runs.png` — el resultado de `SELECT … FROM clima.etl_runs`.
- `capturas/lienzo.png` — el flujo en n8n, con las notas adhesivas visibles.
- `capturas/diario-malaga.png` — (opcional) filas de Málaga en `clima.diario`.

Luego: `git add capturas/ && git commit -m "docs: capturas reales del ETL 02" && git push`.

La imagen `ejemplo-alerta.png` de arriba es un ejemplo de **alerta de calidad** (cuando algo falla), no el email de OK.

## Cómo probarlo

## Cómo probarlo
```sql
-- 1ª ejecución: 450 insertadas. Siguientes: 0 insertadas, 25 sin cambios (idempotente)
SELECT run_id, filas_leidas, insertadas, actualizadas, sin_cambios, rechazadas, calidad_ok
FROM clima.etl_runs ORDER BY inicio DESC;

SELECT ciudad, count(*), min(fecha), max(fecha) FROM clima.diario GROUP BY ciudad;
```
Para ver la alerta: pon `enviar_resumen_siempre = true`, o cambia la latitud de una ciudad a `999` en `CONFIG` (la API la rechaza y el check de disponibilidad falla).

## Qué debería notar un recruiter
Idempotencia real, watermark, reproceso de datos tardíos, carga atómica set-based, cuarentena, auditoría con linaje y data quality, todo orquestado con n8n y SQL limpio y comentado. Son los mismos conceptos que en Airflow/dbt/Databricks, aplicados con herramientas gratuitas.

## Limitaciones y siguientes pasos
- La API de archivo de Open-Meteo rellena los últimos días con datos de modelo que pueden corregirse; la ventana de reproceso lo absorbe.
- Siguiente paso natural: capa *gold* con vistas agregadas (`clima.mensual`) y un dashboard de **Power BI** conectado al puerto 5432.
