/* =====================================================================
   SRP + DIP · Vista Herramientas e Integraciones Estándar
   (Grafana/Prometheus, SOAP/WSDL, SIEM CEF/ECS/Wazuh, OWASP ZAP/SARIF, pgAudit/CAAT)
   ===================================================================== */
import { SOAP_PRESETS, scoreTone } from '../core/config.js';
import { $, esc, fmt, int, ico, pill, loading, pageHead, statCard, grafanaSparklineSvg, toast, copiarTexto } from '../ui/components.js';

let grafanaTimer = null;
function detenerAutoRefresco() {
  if (grafanaTimer) { clearInterval(grafanaTimer); grafanaTimer = null; }
}

export async function renderHerramientasView(v, ctx) {
  const { toolsService, store } = ctx;
  detenerAutoRefresco();
  const tabs = [
    ['grafana', 'Grafana & Prometheus'],
    ['soap', 'SOAP / WSDL & SoapUI'],
    ['siem', 'SIEM (CEF · Wazuh · ELK)'],
    ['zap', 'OWASP ZAP · OpenAPI · SARIF'],
    ['pgaudit', 'pgAudit & CAAT (ACL/IDEA)'],
  ];

  v.innerHTML = `
    ${pageHead('ECOSISTEMA DE AUDITORÍA TI', 'Herramientas e integraciones estándar',
      'Conectores reales en vivo sobre PostgreSQL 16.15 y Express: métricas Prometheus/Grafana, servicio SOAP 1.1 con WSDL y defensa anti-XXE, exportación SIEM (CEF/ECS/Wazuh), escáner DAST/SARIF y pgAudit/CAAT.',
      pill('6 estándares activos', 'good', true))}

    <div class="tabs" id="tools-tabs">
      ${tabs.map(([k, lbl]) => `<button type="button" data-sub="${k}" aria-pressed="${store.subTools === k}">${lbl}</button>`).join('')}
    </div>
    <div id="tools-body">${loading('Cargando telemetría y conectores en vivo…')}</div>`;

  $('#tools-tabs', v).onclick = (e) => {
    const b = e.target.closest('[data-sub]');
    if (!b) return;
    store.subTools = b.dataset.sub;
    renderHerramientasView(v, ctx);
  };

  const body = $('#tools-body', v);
  try {
    if (store.subTools === 'grafana') {
      const data = await toolsService.getTelemetriaLive();
      const s = data.snap, hist = data.history;
      body.innerHTML = `
        <div class="stat-grid stat-grid-5">
          ${statCard('Prometheus /metrics', 'HTTP 200', 'Formato 0.0.4 activo', 'activity', 'good')}
          ${statCard('Logro 360°', `${s.scoreGlobal100} %`, `ISO 27001: ${s.iso27001Score} %`, 'badge', scoreTone(s.scoreGlobal100))}
          ${statCard('Latencia p95', `${fmt(s.http.p95Ms)} ms`, `${int(s.http.total)} reqs HTTP`, 'speed', s.http.p95Ms < 300 ? 'good' : 'warn')}
          ${statCard('PG Cache Hit', `${fmt(s.pg.cacheHit)} %`, `${s.pg.conexiones} conexiones`, 'database', 'good')}
          ${statCard('Memoria RSS', `${fmt(s.node.rssMb, 1)} MB`, `Uptime ${int(s.node.uptimeSec)} s`, 'layers', 'blue')}
        </div>

        <section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>Panel de observabilidad en vivo (Grafana / Prometheus)</h2><p>Alimenta directamente a <strong>Prometheus</strong> desde <code>GET /metrics</code> y se importa con 1 clic en <strong>Grafana</strong>.</p></div>
            <div class="action-row">
              <button type="button" class="button ${store.grafanaLive ? 'button-primary' : ''}" id="btn-prom-live">${ico('activity', 15)} ${store.grafanaLive ? 'En vivo (cada 5 s) · Pausar' : 'Activar vivo (5 s)'}</button>
              <button type="button" class="button" id="btn-prom-refresh">${ico('refresh', 15)} Muestrear ahora</button>
              <a class="button" href="/metrics" target="_blank">${ico('code', 15)} Ver /metrics</a>
              <a class="button button-primary" href="/api/herramientas/grafana/dashboard.json" download>${ico('download', 15)} Descargar Dashboard Grafana (.json)</a>
            </div>
          </div>

          <div class="reading-note">
            ${ico('info', 15)}
            <p><strong>Endpoint Prometheus público (compatible con Grafana Cloud / local):</strong> <code>${esc(location.origin)}/metrics</code></p>
          </div>

          <div class="grafana-grid">
            <div class="grafana-panel">
              <div class="grafana-panel-head"><h3>Latencia HTTP p95 (ms)</h3><span>seace_http_latency_ms{quantile="0.95"}</span></div>
              ${grafanaSparklineSvg(hist.map((x) => x.p95Ms), '#f59e0b', ' ms')}
            </div>
            <div class="grafana-panel">
              <div class="grafana-panel-head"><h3>PostgreSQL Buffer Cache Hit Ratio (%)</h3><span>seace_pg_cache_hit_ratio</span></div>
              ${grafanaSparklineSvg(hist.map((x) => x.cacheHit), '#34d399', ' %', 100)}
            </div>
            <div class="grafana-panel">
              <div class="grafana-panel-head"><h3>Memoria RSS del Servidor Node.js (MB)</h3><span>seace_nodejs_memory_rss_bytes</span></div>
              ${grafanaSparklineSvg(hist.map((x) => x.rssMb), '#d6d2c7', ' MB')}
            </div>
            <div class="grafana-panel">
              <div class="grafana-panel-head"><h3>Puntaje Integral por Eje (01–10)</h3><span>seace_axis_score</span></div>
              <div style="display:grid;gap:6px;margin-top:4px">
                ${s.ejes.map((e) => `<div style="display:grid;grid-template-columns:168px 1fr 44px;gap:8px;align-items:center;font-size:11px" title="Eje ${e.id} · ${esc(e.nombre)}: ${e.score100}/100">
                  <span style="color:#ccc9c0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e.id} · ${esc(e.nombre.replace('Auditoría de ', ''))}</span>
                  <div style="height:6px;background:#2d2d2a;border-radius:99px;overflow:hidden"><div style="height:100%;width:${e.score100}%;background:${e.score100 >= 86 ? '#3fb885' : e.score100 >= 51 ? '#6aa9d4' : e.score100 >= 16 ? '#e0a938' : '#dc3535'}"></div></div>
                  <strong style="text-align:right;font-family:var(--mono);color:#f2f0ea">${e.score100}%</strong>
                </div>`).join('')}
              </div>
            </div>
          </div>

          <div class="sql-block" style="margin-top:14px">
            <div class="code-head-row">
              <div class="code-caption">${ico('code', 14)} EXPOSICIÓN EN VIVO · GET /metrics (Prometheus 0.0.4) · Stack Docker: docker compose --profile tools up -d</div>
              <button type="button" class="copy-btn" id="btn-copy-prom">Copiar /metrics</button>
            </div>
            <pre style="max-height:220px">${esc(data.prometheusText)}</pre>
          </div>
        </section>`;
      $('#btn-prom-refresh', body).onclick = () => renderHerramientasView(v, ctx);
      $('#btn-prom-live', body).onclick = () => { store.grafanaLive = !store.grafanaLive; renderHerramientasView(v, ctx); };
      $('#btn-copy-prom', body).onclick = (ev) => copiarTexto(data.prometheusText, ev.currentTarget);
      if (store.grafanaLive) {
        grafanaTimer = setInterval(() => {
          if (store.page === 'herramientas' && store.subTools === 'grafana') renderHerramientasView(v, ctx);
          else detenerAutoRefresco();
        }, 5000);
      }
    } else if (store.subTools === 'soap') {
      const preset = SOAP_PRESETS[store.soapPreset] || SOAP_PRESETS.ruc;
      body.innerHTML = `
        <section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>Servicio Web SOAP 1.1 / WSDL 1.1 (Interoperabilidad OECE · PIDE)</h2><p>Contrato real en <code>/soap/seace?wsdl</code> y endpoint XML en <code>POST /soap/seace</code> con defensa activa anti-XXE (OWASP).</p></div>
            <div class="action-row">
              <a class="button" href="/soap/seace?wsdl" target="_blank">${ico('code', 15)} Ver WSDL 1.1</a>
              <a class="button button-primary" href="/api/herramientas/soapui/project.xml" download>${ico('download', 15)} Exportar Proyecto SoapUI (.xml)</a>
            </div>
          </div>
          <div class="action-row" style="margin-bottom:10px">
            ${Object.entries(SOAP_PRESETS).map(([k, p]) => `<button type="button" class="button ${store.soapPreset === k ? 'button-primary' : ''}" data-preset="${k}">${esc(p.label)}</button>`).join('')}
          </div>
          <div class="soap-grid">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong style="font-size:12px">Petición SOAP 1.1 XML (POST /soap/seace)</strong>
                <button type="button" class="button button-primary" id="btn-soap-send">${ico('play', 14)} Enviar petición SOAP</button>
              </div>
              <textarea id="soap-req-xml" class="xml-editor">${esc(preset.xml)}</textarea>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong style="font-size:12px">Respuesta SOAP XML del servidor</strong>
                ${store.soapRes ? pill(`HTTP ${store.soapRes.status} · ${store.soapRes.ms} ms`, store.soapRes.status === 200 ? 'good' : 'bad', true) : pill('En espera', 'neutral')}
              </div>
              <pre id="soap-res-xml" class="xml-viewer ${store.soapRes && store.soapRes.status >= 400 ? 'is-fault' : ''}">${esc(store.soapRes ? store.soapRes.xml : 'Selecciona una operación o prueba XXE y pulsa «Enviar petición SOAP» para ejecutarla en vivo contra PostgreSQL 16.15.')}</pre>
            </div>
          </div>
        </section>`;
      body.onclick = async (e) => {
        const pr = e.target.closest('[data-preset]');
        if (pr) { store.soapPreset = pr.dataset.preset; store.soapRes = null; renderHerramientasView(v, ctx); return; }
        if (e.target.closest('#btn-soap-send')) {
          const xmlIn = $('#soap-req-xml', body).value;
          const t0 = performance.now();
          const r = await toolsService.enviarSoap(xmlIn);
          const esHtmlWaf = r.status === 403 && /<!DOCTYPE html/i.test(r.text);
          const xmlLimpio = esHtmlWaf
            ? '<!-- Bloqueado en capa perimetral WAF Cloud (HTTP 403) antes de llegar al backend -->\n<soap:Fault>\n  <faultcode>WAF.PerimeterBlock</faultcode>\n  <faultstring>Payload XXE/archivo bloqueado automáticamente por el WAF perimetral de Render/Cloudflare (HTTP 403).</faultstring>\n</soap:Fault>'
            : r.text;
          store.soapRes = { status: r.status, ms: Math.round(performance.now() - t0), xml: xmlLimpio };
          toast(r.status === 200 ? 'Respuesta SOAP 1.1 recibida desde PostgreSQL' : 'Ataque XXE bloqueado y auditado (OWASP XML Security)', r.status === 200 ? 'good' : 'err');
          renderHerramientasView(v, ctx);
        }
      };
    } else if (store.subTools === 'siem') {
      const url = store.siemFmt === 'cef' ? '/api/herramientas/siem/cef?limit=25'
        : store.siemFmt === 'ecs' ? '/api/herramientas/siem/ecs?limit=20'
        : '/api/herramientas/wazuh/rules.xml';
      const rawTxt = (await toolsService.getSiemFeed(url)).text;
      body.innerHTML = `
        <section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>Integración SIEM: ArcSight CEF, Elastic ECS (ELK) y Wazuh</h2><p>Convierte los eventos reales de <code>seace_ops.logs_actividad</code> a formatos estándar de centros SOC.</p></div>
            <div class="action-row">
              <a class="button" href="/api/herramientas/siem/cef?download=1" download>${ico('download', 14)} Exportar CEF</a>
              <a class="button" href="/api/herramientas/siem/ecs?download=1" download>${ico('download', 14)} Exportar Elastic ECS</a>
              <a class="button button-primary" href="/api/herramientas/wazuh/rules.xml?download=1" download>${ico('download', 14)} Reglas Wazuh (.xml)</a>
            </div>
          </div>
          <div class="action-row" style="margin-bottom:10px">
            <button type="button" class="button ${store.siemFmt === 'cef' ? 'button-primary' : ''}" data-siem="cef">CEF (ArcSight / Splunk / QRadar)</button>
            <button type="button" class="button ${store.siemFmt === 'ecs' ? 'button-primary' : ''}" data-siem="ecs">Elastic ECS NDJSON (ELK / Kibana)</button>
            <button type="button" class="button ${store.siemFmt === 'wazuh' ? 'button-primary' : ''}" data-siem="wazuh">Reglas de detección Wazuh XML</button>
          </div>
          <div class="sql-block">
            <div class="code-caption">${ico('logs', 14)} FEED EN VIVO · ${esc(url)}</div>
            <pre style="max-height:380px">${esc(rawTxt)}</pre>
          </div>
        </section>`;
      body.onclick = (e) => {
        const b = e.target.closest('[data-siem]');
        if (b) { store.siemFmt = b.dataset.siem; renderHerramientasView(v, ctx); }
      };
    } else if (store.subTools === 'zap') {
      const sarif = await toolsService.getSarif();
      const results = sarif.runs?.[0]?.results || [];
      body.innerHTML = `
        <section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>Escáner DAST (perfil OWASP ZAP / WSTG) + OpenAPI 3.0 + SARIF 2.1.0</h2><p>Ejecuta sondas HTTP/XML activas y pasivas contra el servidor en vivo y exporta hallazgos en estándar OASIS SARIF.</p></div>
            <div class="action-row">
              <a class="button" href="/api/openapi.json" target="_blank">${ico('code', 14)} OpenAPI 3.0</a>
              <a class="button" href="/api/herramientas/sarif?download=1" download>${ico('download', 14)} Reporte SARIF 2.1.0</a>
              <button type="button" class="button button-primary" id="btn-run-dast">${ico('play', 14)} Ejecutar escaneo DAST ahora</button>
            </div>
          </div>
          ${store.dastScan ? `<div class="table-scroll" style="margin-bottom:14px"><table>
            <thead><tr><th>ID</th><th>Prueba OWASP ZAP / WSTG</th><th>CWE</th><th>Estado</th><th class="right">ms</th><th>Evidencia en vivo</th></tr></thead>
            <tbody>${store.dastScan.pruebas.map((p) => `<tr class="${p.resultado === 'SEGURO' ? '' : 'row-alert'}">
              <td class="mono"><strong>${esc(p.id)}</strong></td><td><strong>${esc(p.categoria)}</strong></td>
              <td class="mono">${esc(p.cwe)}</td>
              <td>${pill(p.riesgo, p.resultado === 'SEGURO' ? 'good' : 'bad', true)}</td>
              <td class="num">${p.latenciaMs}</td><td class="muted">${esc(p.evidencia)}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : '<p class="muted" style="margin-bottom:14px">Pulsa «Ejecutar escaneo DAST ahora» para auditar cabeceras OWASP, inyección XXE sobre SOAP, SQLi, escalamiento RBAC, contrato WSDL y sanitización de /metrics.</p>'}
          <div class="detail-header" style="margin-top:16px"><div><h2>Vista previa del reporte OASIS SARIF 2.1.0</h2><p>${results.length} hallazgos estructurados listos para GitHub Security, SonarQube u OWASP DefectDojo.</p></div></div>
          <div class="table-scroll"><table>
            <thead><tr><th>Regla SARIF</th><th>Nivel</th><th>Ubicación</th><th>Mensaje</th></tr></thead>
            <tbody>${results.slice(0, 14).map((r) => `<tr>
              <td class="mono"><strong>${esc(r.ruleId)}</strong></td>
              <td>${pill(r.level.toUpperCase(), r.level === 'error' ? 'bad' : r.level === 'warning' ? 'warn' : 'blue')}</td>
              <td class="mono">${esc(r.locations?.[0]?.physicalLocation?.artifactLocation?.uri || '—')}</td>
              <td class="muted">${esc(r.message?.text || '')}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </section>`;
      $('#btn-run-dast', body).onclick = async (ev) => {
        ev.target.disabled = true;
        try {
          store.dastScan = await toolsService.runDastScan();
          toast(`Escaneo DAST finalizado: ${store.dastScan.aprobadas}/${store.dastScan.total} pruebas aprobadas`);
          renderHerramientasView(v, ctx);
        } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
      };
    } else if (store.subTools === 'pgaudit') {
      const pg = await toolsService.getPgAudit();
      body.innerHTML = `
        <div class="stat-grid stat-grid-4">
          ${statCard('Tamaño BD', pg.dbStat.tamano_bd, 'seace_lab + auditoría', 'database', 'blue')}
          ${statCard('Commits / Rollbacks', `${int(pg.dbStat.xact_commit)} / ${int(pg.dbStat.xact_rollback)}`, 'pg_stat_database', 'activity', 'good')}
          ${statCard('Event Triggers', String(pg.eventTriggers.length), pg.eventTriggers.map((t) => t.nombre).join(', ') || 'Ninguno', 'shield', pg.eventTriggers.length ? 'good' : 'warn')}
          ${statCard('Conexiones activas', String(pg.conexiones.length), 'pg_stat_activity', 'plug', 'neutral')}
        </div>
        <section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>Benchmark pgAudit / CIS PostgreSQL 16 + Exportación CAAT (ACL / CaseWare IDEA)</h2><p>Inspección real de <code>pg_settings</code> y descarga de universo anómalo en CSV UTF-8 con BOM.</p></div>
            <a class="button button-primary" href="/api/herramientas/caat/evidencias.csv" download>${ico('download', 15)} Descargar CAAT CSV (ACL / IDEA)</a>
          </div>
          <div class="table-scroll"><table>
            <thead><tr><th>Parámetro PostgreSQL</th><th>Valor actual</th><th>Evaluación</th><th>Categoría</th><th>Descripción</th></tr></thead>
            <tbody>${pg.parametros.map((p) => `<tr>
              <td class="mono"><strong>${esc(p.name)}</strong></td>
              <td class="mono">${esc(p.setting)}${p.unit ? ' ' + esc(p.unit) : ''}</td>
              <td>${pill(p.evaluacion, p.evaluacion === 'CUMPLE' ? 'good' : p.evaluacion === 'OBSERVACION_LAB' ? 'warn' : 'blue')}</td>
              <td class="muted">${esc(p.category)}</td><td class="muted">${esc(p.short_desc)}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </section>`;
    }
  } catch (err) {
    body.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(err.message)}</p></div>`;
  }
}
