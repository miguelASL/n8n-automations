// Construye el email (alerta si falla la calidad, resumen si todo OK)
const run = $input.first().json;
const checks = typeof run.checks === 'string' ? JSON.parse(run.checks) : run.checks || [];
const ventana = typeof run.ventana === 'string' ? JSON.parse(run.ventana) : run.ventana || {};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ok = run.calidad_ok === true || run.calidad_ok === 'true';
const color = ok ? '#16a34a' : '#dc2626';

const filasChecks = checks.map((c) => `<tr>
  <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb">${c.ok ? '✅' : '❌'} <b>${esc(c.id)}</b><br><span style="color:#6b7280;font-size:12px">${esc(c.dimension)}</span></td>
  <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right">${esc(c.valor)}</td>
  <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280">${esc(c.umbral)}</td>
  <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:12px">${esc(c.detalle)}</td></tr>`).join('');
const filasVentana = Object.entries(ventana).map(([c, v]) => `<li>${esc(c)}: ${v.desde} → ${v.hasta} (${v.tipo})</li>`).join('');
const kpi = (t, v) => `<td style="padding:10px;text-align:center;background:#f9fafb;border-radius:8px"><div style="font-size:22px;font-weight:700">${v}</div><div style="font-size:12px;color:#6b7280">${t}</div></td>`;

const html = `<div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#111827">
<div style="background:${color};color:#fff;padding:16px 20px;border-radius:10px 10px 0 0">
  <div style="font-size:20px;font-weight:700">${ok ? '✅ ETL clima completado' : '🚨 ETL clima: fallo de calidad de datos'}</div>
  <div style="font-size:13px;opacity:.9">Run ${esc(run.run_id)}</div></div>
<div style="border:1px solid #e5e7eb;border-top:0;padding:20px;border-radius:0 0 10px 10px">
<table width="100%" cellspacing="6"><tr>${kpi('leídas', run.filas_leidas)}${kpi('insertadas', run.insertadas)}${kpi('actualizadas', run.actualizadas)}${kpi('sin cambios', run.sin_cambios)}${kpi('cuarentena', run.rechazadas)}</tr></table>
<h3 style="margin:18px 0 6px">Checks de calidad</h3>
<table width="100%" cellspacing="0" style="font-size:13px;border-collapse:collapse">
<tr style="background:#f3f4f6"><th align="left" style="padding:6px 8px">Check</th><th align="right" style="padding:6px 8px">Valor</th><th align="left" style="padding:6px 8px">Umbral</th><th align="left" style="padding:6px 8px">Detalle</th></tr>${filasChecks}</table>
<h3 style="margin:18px 0 6px">Ventana cargada</h3><ul style="font-size:13px;margin:0">${filasVentana}</ul>
${ok ? '' : '<p style="background:#fef2f2;padding:10px;border-radius:6px;font-size:13px">Revisa <code>clima.rechazos</code> y <code>clima.etl_runs</code>: <code>SELECT * FROM clima.rechazos WHERE run_id = \'' + esc(run.run_id) + '\';</code></p>'}
<p style="font-size:11px;color:#9ca3af;margin-top:20px">n8n · ETL Open-Meteo → Postgres · upsert idempotente + watermark incremental</p>
</div></div>`;

return [{ json: { asunto: ok ? `✅ ETL clima OK · ${run.insertadas} nuevas, ${run.actualizadas} actualizadas` : `🚨 ETL clima: fallo de calidad (${checks.filter((c) => !c.ok).length} check${checks.filter((c) => !c.ok).length === 1 ? "" : "s"} KO)`, html } }];
