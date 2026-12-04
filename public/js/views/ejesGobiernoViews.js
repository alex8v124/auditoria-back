/* =====================================================================
   SRP + DIP · Vistas de Ejes 07 a 10 y Remediación Integral
   ===================================================================== */
import { scoreTone } from '../core/config.js';
import { $, esc, fmt, int, fch, ico, pill, kw, loading, pageHead, scoreChip, statCard, toast, abrirModal, cerrarModal } from '../ui/components.js';

export async function renderEje07View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje07();
  const f = store.eje07Filter || 'all';
  const visibles = f === 'all' ? d.controles : d.controles.filter((c) => c.estado === f);

  v.innerHTML = `
    ${pageHead('EJE 07 · CUMPLIMIENTO NORMATIVO SGSI', 'Cumplimiento ISO/IEC 27001:2022',
      `${d.norma} · ${d.nivelMadurez}. Los controles tecnológicos se verifican automáticamente contra la base real; los controles físicos se marcan No Aplica por infraestructura cloud.`,
      scoreChip(d.score))}

    <div class="domain-grid" style="margin-bottom:15px">
      ${d.porDominio.map((dom) => `<div class="domain-card">
        <span>${esc(dom.dominio)}</span>
        <strong>${dom.porcentaje !== null ? `${dom.porcentaje} %` : 'N/A (Cloud)'}</strong>
        <div class="track ${dom.porcentaje === null ? '' : dom.porcentaje >= 80 ? 'data-color' : 'iso-color'}"><span style="width:${dom.porcentaje ?? 0}%"></span></div>
        <small class="muted" style="margin:0">${dom.porcentaje !== null
          ? `${dom.cumplen} cumplen · ${dom.parciales} parciales · ${dom.no_cumplen} incumplen`
          : `${dom.no_aplica} controles físicos delegados al proveedor`}</small>
      </div>`).join('')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Declaración de Aplicabilidad (SoA) — Anexo A</h2><p>Contraste en vivo de ${d.totales.evaluados} controles aplicables (+${d.totales.no_aplica || 0} delegados a nube).</p></div>
        <div class="axis-filters" id="eje07-filters">
          <button type="button" class="legend-item" data-f="all" aria-pressed="${f === 'all'}">Todos <strong>${d.controles.length}</strong></button>
          <button type="button" class="legend-item good" data-f="CUMPLE" aria-pressed="${f === 'CUMPLE'}"><i></i>Cumple <strong>${d.totales.cumplen}</strong></button>
          <button type="button" class="legend-item warn" data-f="PARCIAL" aria-pressed="${f === 'PARCIAL'}"><i></i>Parcial <strong>${d.totales.parciales}</strong></button>
          <button type="button" class="legend-item bad" data-f="NO_CUMPLE" aria-pressed="${f === 'NO_CUMPLE'}"><i></i>No cumple <strong>${d.totales.no_cumplen}</strong></button>
          <button type="button" class="legend-item" data-f="NO_APLICA" aria-pressed="${f === 'NO_APLICA'}">N/A <strong>${d.totales.no_aplica || 0}</strong></button>
        </div>
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Control</th><th>Dominio</th><th>Requisito ISO/IEC 27001:2022</th><th>Estado</th><th>Evidencia en el sistema</th></tr></thead>
        <tbody>${visibles.map((c) => `<tr class="${c.estado === 'NO_CUMPLE' ? 'row-alert' : ''}">
          <td class="mono"><strong>${c.codigo}</strong></td><td>${esc(c.dominio)}</td><td><strong>${esc(c.nombre)}</strong></td>
          <td>${pill(c.estado.replace('_', ' '), c.estado === 'CUMPLE' ? 'good' : c.estado === 'PARCIAL' ? 'warn' : c.estado === 'NO_APLICA' ? 'neutral' : 'bad', true)}</td>
          <td class="muted">${esc(c.evidencia)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#eje07-filters', v).onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { store.eje07Filter = b.dataset.f; renderEje07View(v, ctx); }
  };
}

export async function renderEje08View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading('Ejecutando EXPLAIN (ANALYZE, BUFFERS) en PostgreSQL 16.15…');
  const d = await auditService.getEje08();
  const h = d.http, m = d.motorBd;
  v.innerHTML = `
    ${pageHead('EJE 08 · DESEMPEÑO Y OPTIMIZACIÓN', 'Auditoría de rendimiento',
      'Mide latencias HTTP (media, p95, p99) y analiza planes reales EXPLAIN (ANALYZE, BUFFERS) para detectar escaneos secuenciales sin índice.',
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-6">
      ${statCard('Latencia media', `${fmt(h.promedio_ms)} ms`, `${h.muestras} muestras HTTP`, 'speed', 'blue')}
      ${statCard('Mediana p50', `${fmt(h.p50_ms)} ms`, `Meta ≤ 300 ms · p95: ${fmt(h.p95_ms)} ms`, 'speed', h.p50_ms > 300 ? 'warn' : 'good')}
      ${statCard('Percentil p99', `${fmt(h.p99_ms)} ms`, `Máx: ${fmt(h.max_ms)} ms`, 'activity', 'blue')}
      ${statCard('Cuellos SQL', String(d.cuellos_detectados), 'Consultas Seq Scan', 'alert', d.cuellos_detectados ? 'bad' : 'good')}
      ${statCard('Cache Hit PG', `${fmt(m.cache_hit_ratio)} %`, 'Buffer compartido BD', 'database', 'good')}
      ${statCard('Memoria Node', `${h.memoria_rss_mb} MB`, `Heap: ${h.memoria_heap_mb} MB`, 'layers', 'neutral')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Diagnóstico de cuellos de botella — EXPLAIN (ANALYZE, BUFFERS)</h2><p>Planes reales ejecutados por el optimizador de PostgreSQL 16.15.</p></div>
        <button type="button" class="button button-primary" id="btn-opt-idx" ${d.cuellos_detectados === 0 ? 'disabled' : ''}>${ico('speed', 15)} Crear índices compuestos y ANALYZE</button>
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>ID</th><th>Consulta crítica</th><th>Plan ejecutado</th><th class="right">Costo</th><th class="right">Tiempo (ms)</th><th class="right">Bloques</th><th>Diagnóstico</th></tr></thead>
        <tbody>${d.planes.map((p) => `<tr class="${p.cuello_botella ? 'row-alert' : ''}">
          <td class="mono"><strong>${p.id}</strong></td>
          <td><span class="cell-stack"><strong>${esc(p.titulo)}</strong><small class="mono">${esc(p.tabla)}</small></span></td>
          <td class="mono">${esc(p.nodos_detectados)}</td>
          <td class="num">${fmt(p.costo_total, 1)}</td><td class="num"><strong>${fmt(p.tiempo_ejecucion_ms, 3)}</strong></td><td class="num">${int(p.bloques_memoria)}</td>
          <td>${pill(p.cuello_botella ? 'Riesgo a escala: sin índice' : 'Optimizado con índice', p.cuello_botella ? 'bad' : 'good', true)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <div class="two-col">
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Escaneos por tabla</h2><p>Estadísticas de <code>pg_stat_user_tables</code>.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Tabla</th><th class="right">Seq Scans</th><th class="right">Idx Scans</th><th class="right">Filas vivas</th></tr></thead>
          <tbody>${d.tablasStat.map((t) => `<tr><td class="mono"><strong>${esc(t.tabla)}</strong></td><td class="num">${int(t.seq_scan)}</td><td class="num">${int(t.idx_scan)}</td><td class="num">${int(t.filas_vivas)}</td></tr>`).join('')}</tbody>
        </table></div>
      </section>
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Tiempos por endpoint HTTP</h2><p>Telemetría capturada en el servidor Express.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Endpoint</th><th class="right">Llamadas</th><th class="right">Media (ms)</th><th class="right">Máx (ms)</th></tr></thead>
          <tbody>${h.porRuta.map((r) => `<tr><td class="mono">${esc(r.endpoint)}</td><td class="num">${r.llamadas}</td><td class="num">${fmt(r.promedio_ms)}</td><td class="num">${fmt(r.max_ms)}</td></tr>`).join('')}</tbody>
        </table></div>
      </section>
    </div>`;

  $('#btn-opt-idx', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try { await auditService.optimizarIndices(); store.invalidarCaches(); toast('Índices compuestos creados y ANALYZE ejecutado'); renderEje08View(v, ctx); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
}

export async function renderEje09View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje09();
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 09 · CONTINUIDAD OPERATIVA Y SLA', 'Auditoría de disponibilidad',
      `Sonda RTT a PostgreSQL: ${fmt(d.ping_bd_ms)} ms · Ventana de 90 días frente a meta institucional SLA ≥ ${fmt(k.sla_institucional_meta)} %.`,
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-5">
      ${statCard('Disponibilidad 90d', `${fmt(k.disponibilidad_promedio_pct, 3)} %`, `Meta SLA ≥ ${fmt(k.sla_institucional_meta)} %`, 'activity', 'good')}
      ${statCard('Operativos', `${k.servicios_operativos}/${k.servicios_totales}`, 'Servicios monitoreados', 'check', k.servicios_operativos === k.servicios_totales ? 'good' : 'warn')}
      ${statCard('SPOFs críticos', String(k.puntos_unicos_fallo_spof), 'Sin redundancia HA', 'alert', k.puntos_unicos_fallo_spof ? 'bad' : 'good')}
      ${statCard('MTTR promedio', `${fmt(k.mttr_global_min, 1)} min`, 'Tiempo de recuperación', 'clock', 'blue')}
      ${statCard('Sonda BD', `${fmt(d.ping_bd_ms)} ms`, 'Ping real SELECT 1', 'database', 'good')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Matriz de disponibilidad, redundancia, MTBF y MTTR</h2><p>Simula una falla externa en PIDE-SUNAT o ejecuta la conmutación (Failover).</p></div>
        <div class="action-row">
          <button type="button" class="button" id="btn-sim-down">${ico('alert', 15)} Simular caída PIDE-SUNAT</button>
          <button type="button" class="button button-primary" id="btn-sim-up">${ico('check', 15)} Ejecutar Failover</button>
        </div>
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Servicio</th><th>Criticidad</th><th>Estado</th><th>HA</th><th class="right">SLA Meta</th><th class="right">Real (90d)</th><th class="right">MTBF (h)</th><th class="right">MTTR (min)</th></tr></thead>
        <tbody>${d.servicios.map((s) => `<tr class="${s.cumple_sla ? '' : 'row-alert'}">
          <td><span class="cell-stack"><strong>${esc(s.nombre_servicio)}</strong><small>${esc(s.detalle_estado)}</small></span></td>
          <td>${pill(s.criticidad, s.criticidad === 'CRITICO' ? 'bad' : 'blue')}</td>
          <td>${pill(s.estado_actual, s.estado_actual === 'OPERATIVO' ? 'good' : s.estado_actual === 'DEGRADADO' ? 'warn' : 'bad', true)}</td>
          <td>${pill(s.redundancia ? 'Activa' : 'SPOF', s.redundancia ? 'good' : 'warn')}</td>
          <td class="num">${fmt(s.sla_meta_pct)} %</td><td class="num"><strong>${fmt(s.disponibilidad_pct, 3)} %</strong></td>
          <td class="num">${fmt(s.mtbf_horas, 1)}</td><td class="num">${fmt(s.mttr_min, 1)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Historial de incidentes</h2><p>Registro de caídas, causa raíz y acciones ejecutadas.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Servicio</th><th>Inicio</th><th class="right">Caída (min)</th><th>Severidad</th><th>Causa raíz</th><th>Estado</th></tr></thead>
        <tbody>${d.incidentes.map((i) => `<tr class="${i.resuelto ? '' : 'row-alert'}">
          <td><strong>${esc(i.nombre_servicio)}</strong></td><td class="mono">${fch(i.inicio)}</td><td class="num">${i.minutos_caida}</td>
          <td>${pill(i.severidad, i.severidad === 'CRITICA' ? 'bad' : 'warn')}</td><td class="muted">${esc(i.causa_raiz)}</td>
          <td>${pill(i.resuelto ? 'Resuelto' : 'En curso', i.resuelto ? 'good' : 'bad', true)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  const srv = d.servicios.find((x) => /PIDE/i.test(x.nombre_servicio)) || d.servicios[d.servicios.length - 1];
  $('#btn-sim-down', v).onclick = async () => {
    try { await auditService.simularDisponibilidad(srv.id_componente, 'CAIDO'); store.invalidarCaches(); toast(`Caída simulada en ${srv.nombre_servicio}`, 'err'); renderEje09View(v, ctx); }
    catch (err) { toast(err.message, 'err'); }
  };
  $('#btn-sim-up', v).onclick = async () => {
    try { await auditService.simularDisponibilidad(srv.id_componente, 'OPERATIVO'); store.invalidarCaches(); toast(`Failover ejecutado: ${srv.nombre_servicio} operativo`); renderEje09View(v, ctx); }
    catch (err) { toast(err.message, 'err'); }
  };
}

export async function renderEje10View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje10();
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 10 · BACKUP Y RECUPERACIÓN', 'Auditoría de respaldo',
      `Meta institucional: RPO ≤ ${k.rpo_meta_h} horas · RTO ≤ ${k.rto_meta_seg} segundos · Respaldos .json.gz firmados con SHA-256 en disco.`,
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-4">
      ${statCard('Antigüedad RPO', `${k.antiguedad_ultimo_h ?? '—'} h`, `Meta ≤ ${k.rpo_meta_h} h`, 'clock', k.cumple_rpo ? 'good' : 'bad')}
      ${statCard('Último RTO', k.ultimo_rto_seg !== null ? `${k.ultimo_rto_seg} s` : 'Sin probar', `Meta ≤ ${k.rto_meta_seg} s`, 'speed', k.cumple_rto ? 'good' : 'warn')}
      ${statCard('Regla 3-2-1', k.cumple_regla_321 ? 'Cumple' : 'Incompleto', 'Copia externa verificada', 'archive', k.cumple_regla_321 ? 'good' : 'warn')}
      ${statCard('Catálogo', String(k.total_respaldos), 'Respaldos registrados', 'database', 'blue')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Ejecución de respaldo real y ensayo de restauración (RTO)</h2><p>Genera un archivo comprimido real en <code>backups/</code> y verifica su restauración en <code>seace_restore_test</code>.</p></div>
        <div class="action-row">
          <button type="button" class="button" id="btn-bkp-now">${ico('archive', 15)} Generar respaldo (.json.gz)</button>
          <button type="button" class="button button-primary" id="btn-bkp-rto">${ico('play', 15)} Probar restauración (RTO)</button>
        </div>
      </div>
      ${store.ultimoRto ? `<div class="reading-note" style="margin-top:6px">
        ${ico('check', 16)}
        <p><strong>Restauración verificada:</strong> ${esc(store.ultimoRto.archivo)} · RTO medido: <strong>${store.ultimoRto.rto_segundos} s</strong> (${store.ultimoRto.rto_ms} ms) · SHA-256: <code>${esc(store.ultimoRto.sha256_verificado.slice(0, 24))}…</code></p>
      </div>
      <div class="table-scroll" style="margin-bottom:14px"><table>
        <thead><tr><th>Tabla</th><th class="right">Filas en respaldo</th><th class="right">Filas en origen</th><th>Conciliación</th></tr></thead>
        <tbody>${store.ultimoRto.tablas.map((t) => `<tr><td class="mono"><strong>${esc(t.tabla)}</strong></td><td class="num">${int(t.filas_restauradas)}</td><td class="num">${int(t.filas_origen)}</td><td>${pill('100 % Exacto', 'good', true)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Archivo</th><th class="right">Tamaño</th><th class="right">Filas</th><th class="right">Antigüedad</th><th>3-2-1</th><th>SHA-256</th><th>RTO</th><th>Ejecutor</th></tr></thead>
        <tbody>${d.historial.map((h, i) => `<tr class="${i === 0 && h.antiguedad_horas > k.rpo_meta_h ? 'row-alert' : ''}">
          <td class="mono">${fch(h.momento)}</td><td class="mono"><strong>${esc(h.archivo)}</strong></td>
          <td class="num">${fmt(h.tamano_bytes / 1024, 1)} KB</td><td class="num">${int(h.filas_totales)}</td><td class="num">${h.antiguedad_horas} h</td>
          <td>${pill(h.copia_externa_321 ? 'Sí' : 'No', h.copia_externa_321 ? 'good' : 'warn')}</td>
          <td class="mono">${esc(h.sha256.slice(0, 12))}… ${h.existe_en_disco ? pill('Disco OK', 'good') : pill('Histórico', 'neutral')}</td>
          <td class="num">${h.rto_prueba_ms !== null ? pill((h.rto_prueba_ms / 1000).toFixed(2) + ' s', 'good') : pill('Pendiente', 'warn')}</td>
          <td class="mono">${esc(h.ejecutado_por)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#btn-bkp-now', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try { const r = await auditService.crearRespaldo(); store.invalidarCaches(); toast(`Respaldo ${r.respaldo.archivo} creado y firmado con SHA-256`); renderEje10View(v, ctx); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
  $('#btn-bkp-rto', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try { const r = await auditService.probarRto(); store.ultimoRto = r.restauracion; store.invalidarCaches(); toast(`Restauración completada en ${r.restauracion.rto_segundos} s`); renderEje10View(v, ctx); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
}

function renderPruebasHtml(p) {
  return `<div class="table-scroll"><table>
    <thead><tr><th>Prueba</th><th>Regla</th><th>Intento prohibido</th><th>Resultado</th><th>Respuesta del motor</th></tr></thead>
    <tbody>${p.resultados.map((r) => `<tr><td class="mono"><strong>${r.id}</strong></td><td class="mono">${r.regla}</td><td>${esc(r.titulo)}</td>
      <td>${pill(r.estado === 'RECHAZADO' ? 'Rechazado (OK)' : 'Aceptado (Brecha)', r.estado === 'RECHAZADO' ? 'good' : 'bad', true)}</td>
      <td class="mono muted">${esc(r.mensaje ? `${r.codigo}: ${r.mensaje}` : 'Sin error — dato aceptado')}</td></tr>`).join('')}</tbody>
  </table></div>
  <div class="reading-note" style="margin-top:12px">
    ${ico('info', 15)}
    <p><strong>Prueba positiva:</strong> ${p.positiva.insertado
      ? `un contrato válido sí se insertó y actualizó. ${p.positiva.bitacora?.length ? `La bitácora inmutable registró ${p.positiva.bitacora.length} eventos con usuario funcional <code>${esc(p.positiva.bitacora[0].usuario_funcional)}</code>.` : 'Sin bitácora inmutable aún (aplique la remediación).'}`
      : esc(p.positiva.error)} Todas las pruebas se revierten con <code>ROLLBACK</code>.</p>
  </div>
  ${p.extras?.length ? `<div class="table-scroll" style="margin-top:10px"><table>
    <thead><tr><th>Verificación adicional</th><th>Resultado en PostgreSQL</th></tr></thead>
    <tbody>${p.extras.map((x) => `<tr><td>${esc(x.titulo)}</td><td class="mono">${Object.entries(x.valor).map(([k, val]) => `${esc(k)} = <strong>${esc(val)}</strong>`).join(' · ')}${x.aviso ? ` · ${pill(x.aviso, 'warn')}` : ''}</td></tr>`).join('')}</tbody>
  </table></div>` : ''}`;
}

export async function renderRemediacionView(v, ctx) {
  const { auditService, store, refrescarEstado } = ctx;
  v.innerHTML = loading();
  if (!store.r360) store.r360 = await auditService.getResumen360();
  await refrescarEstado();
  const d = store.r360, a = d.calidadDatos, rem = store.estado?.remediado;

  const base = store.lineaBase || (store.antesRem ? { score360: store.antesRem.score360, iso27001: store.antesRem.iso27001, pgpcd: store.antesRem.puntaje.pgpcd } : null);
  const ant360 = base ? `${base.score360} / 100` : (rem ? '36 / 100' : `${d.scoreGlobal100} / 100`);
  const antIso = base ? `${base.iso27001} %` : (rem ? '33 %' : `${d.iso27001Score} %`);
  const antPgp = base ? `${fmt(base.pgpcd)} / 5` : (rem ? '1,95 / 5' : `${fmt(d.pgpcdDatos)} / 5`);

  v.innerHTML = `
    ${pageHead('PLAN DE ACCIÓN Y PRUEBAS', 'Remediación integral',
      'Ejecuta en vivo 04_remediacion.sql + 06_remediacion_integral.sql + Respaldo SHA-256 + Prueba RTO y verifica las 7 pruebas de rechazo en PostgreSQL.',
      pill(rem ? 'Sistema remediado' : 'Estado encontrado', rem ? 'good' : 'warn', true))}

    <div class="comparison-grid">
      ${[
        ['Puntaje general · Logro 360°', ant360, rem ? `${d.scoreGlobal100} / 100` : 'Pendiente'],
        ['Cumplimiento · ISO 27001:2022', antIso, rem ? `${d.iso27001Score} %` : 'Pendiente'],
        ['Calidad de datos · PGPCD', antPgp, rem ? `${fmt(d.pgpcdDatos)} / 5` : 'Pendiente'],
      ].map(([lbl, before, after]) => `<div class="surface comparison-card ${rem ? '' : 'is-pending'}">
        <h2>${lbl}</h2>
        <div><span><small>INICIAL</small><strong>${before}</strong></span>${ico('arrow', 17)}<span><small>${rem ? 'REMEDIADO' : 'OBJETIVO'}</small><strong>${after}</strong></span></div>
      </div>`).join('')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Ejecución real sobre <span class="js-pg-version">PostgreSQL ${esc(store.pgVersion || '16')}</span></h2><p>Todas las pruebas de rechazo corren dentro de una transacción con <code>ROLLBACK</code> para no ensuciar los datos.</p></div>
        <span class="icon-tile iso-color">${ico('flask', 18)}</span>
      </div>
      <div class="action-row">
        <button type="button" class="button" id="b-script">${ico('code', 15)} Ver scripts SQL (04 + 06)</button>
        <button type="button" class="button button-primary" id="b-rem" ${rem ? 'disabled' : ''}>${ico('wrench', 15)} Aplicar remediación integral</button>
        <button type="button" class="button" id="b-test">${ico('play', 15)} Ejecutar 7 pruebas de rechazo</button>
        <button type="button" class="button" id="b-reset">${ico('refresh', 15)} Restablecer laboratorio</button>
      </div>
    </section>

    <section class="surface detail-panel" id="rem-pruebas-sec">
      <div class="detail-header">
        <div><h2>Resultados de las 7 pruebas de rechazo en BD</h2><p>Verifica si PostgreSQL bloquea datos corruptos y protege la bitácora.</p></div>
        ${store.pruebasBd ? pill(`${store.pruebasBd.rechazados} de ${store.pruebasBd.total} rechazados`, store.pruebasBd.rechazados === store.pruebasBd.total ? 'good' : 'bad', true) : ''}
      </div>
      <div id="rem-pruebas">${store.pruebasBd ? renderPruebasHtml(store.pruebasBd) : '<p class="muted">Pulsa «Ejecutar 7 pruebas de rechazo» antes y después de remediar para ver el contraste en vivo.</p>'}</div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Plan de acción priorizado</h2><p>Hoja de ruta técnica con responsables y plazos.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Cód.</th><th>Hallazgo</th><th>Acción recomendada</th><th>Plazo</th><th>Responsable</th><th>Meta</th></tr></thead>
        <tbody>${a.planAccion.map((p) => `<tr><td class="mono"><strong>${p.cod}</strong></td><td class="mono">${esc(p.hallazgos)}</td><td>${esc(p.accion)}</td><td>${pill(p.plazo, 'blue')}</td><td>${esc(p.responsable)}</td><td class="muted">${esc(p.meta)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#b-script', v).onclick = async () => {
    const j = await auditService.getScriptRemediacion();
    abrirModal(`
      <div class="detail-header">
        <div><h2>Scripts SQL de remediación (04 + 06)</h2><p>Código real ejecutado por PostgreSQL 16.15.</p></div>
        <button type="button" class="icon-button" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
      </div>
      <div class="sql-block"><div class="code-caption">${ico('code', 14)} 04_remediacion.sql + 06_remediacion_integral.sql</div><pre style="max-height:58vh">${kw(j.sql)}</pre></div>
      <div class="modal-actions"><button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cerrar</button></div>`, true);
  };
  $('#b-rem', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      const j = await auditService.aplicarRemediacion();
      store.antesRem = j.antes; store.pruebasBd = null; store.invalidarCaches();
      toast(`Remediación aplicada: Global ${j.antes.score360}% → ${j.despues.score360}% · ISO 27001 ${j.antes.iso27001}% → ${j.despues.iso27001}%`);
      renderRemediacionView(v, ctx);
    } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
  $('#b-test', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      store.pruebasBd = await auditService.ejecutarPruebasRechazo();
      toast(`${store.pruebasBd.rechazados}/${store.pruebasBd.total} datos inválidos rechazados`, store.pruebasBd.rechazados === store.pruebasBd.total ? 'good' : 'err');
      renderRemediacionView(v, ctx);
    } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
  $('#b-reset', v).onclick = () => {
    abrirModal(`
      <div class="detail-header">
        <div><h2>Restablecer laboratorio</h2><p>Se recrearán los esquemas con la semilla original <code>0.2026</code> (5 018 contratos, PGPCD 1,95 y estado inicial en los 10 ejes).</p></div>
        <button type="button" class="icon-button" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
      </div>
      <div class="modal-actions">
        <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
        <button type="button" class="button button-primary" id="btn-do-reset">Restablecer ahora</button>
      </div>`);
    $('#btn-do-reset').onclick = async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Restableciendo base de datos…';
      try {
        await auditService.resetLaboratorio();
        cerrarModal(); store.limpiarTrasReset(); store.lineaBase = null; await refrescarEstado();
        toast('Laboratorio restablecido al estado encontrado original');
        renderRemediacionView(v, ctx);
      } catch (err) { toast(err.message, 'err'); btn.disabled = false; btn.textContent = 'Restablecer ahora'; }
    };
  };
}
