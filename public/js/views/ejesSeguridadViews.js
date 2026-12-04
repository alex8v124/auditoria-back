/* =====================================================================
   SRP + DIP · Vistas de Ejes 01 a 06 (Accesos, Seguridad, BD, Logs, Cambios, Integridad CRUD)
   ===================================================================== */
import { $, esc, fmt, int, fch, ico, pill, kw, loading, pageHead, scoreChip, statCard, tablaSqlResult, toast, copiarTexto } from '../ui/components.js';

export async function renderEje01View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje01();
  const k = d.kpis, pol = d.politica;
  const f = store.eje01Filter || 'all';
  const usuariosVis = f === 'ok' ? d.usuarios.filter((u) => u.cumple) : f === 'bad' ? d.usuarios.filter((u) => !u.cumple) : d.usuarios;

  v.innerHTML = `
    ${pageHead('EJE 01 · CONTROL DE ACCESOS', 'Auditoría de contraseñas y permisos',
      `Política vigente: longitud ≥ ${pol.longitud_minima}, algoritmo ${pol.algoritmo_hash_minimo}, rotación ≤ ${pol.max_dias_vigencia} días y MFA obligatorio en roles privilegiados.`,
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-6">
      ${statCard('Conformes', `${k.usuarios_conformes}/${k.total_usuarios}`, 'Cumplen política vigente', 'check', 'good')}
      ${statCard('Cesados activos', String(k.cesados_activos), 'Riesgo crítico A.6.5', 'alert', k.cesados_activos ? 'bad' : 'good')}
      ${statCard('Hashes MD5', String(k.hashes_debiles), 'Algoritmo obsoleto', 'lock', k.hashes_debiles ? 'bad' : 'good')}
      ${statCard('Claves vencidas', String(k.claves_expiradas), '> 90 días sin rotar', 'clock', k.claves_expiradas ? 'warn' : 'good')}
      ${statCard('Sin MFA (Priv.)', String(k.privilegiados_sin_mfa), 'Roles administrativos', 'shield', k.privilegiados_sin_mfa ? 'warn' : 'good')}
      ${statCard('SoD / Exceso BD', String(k.conflictos_sod + k.excesos_bd), 'Segregación y grants', 'database', k.conflictos_sod + k.excesos_bd ? 'bad' : 'good')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Evaluación individual de usuarios y contraseñas</h2><p>Cruce real sobre <code>seace_seguridad.usuarios</code> y roles asignados.</p></div>
        <div class="axis-filters" id="eje01-filters">
          <button type="button" class="legend-item" data-f="all" aria-pressed="${f === 'all'}">Todos <strong>${d.usuarios.length}</strong></button>
          <button type="button" class="legend-item good" data-f="ok" aria-pressed="${f === 'ok'}"><i></i>Conformes <strong>${k.usuarios_conformes}</strong></button>
          <button type="button" class="legend-item bad" data-f="bad" aria-pressed="${f === 'bad'}"><i></i>Con hallazgos <strong>${d.usuarios.length - k.usuarios_conformes}</strong></button>
        </div>
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Usuario</th><th>Servidor / Unidad</th><th>Vínculo</th><th>Hash</th><th class="right">Long.</th><th class="right">Antigüedad</th><th>MFA</th><th>Roles</th><th>Estado</th></tr></thead>
        <tbody>
          ${usuariosVis.map((u) => `<tr class="${u.cumple ? '' : 'row-alert'}">
            <td class="mono"><strong>${esc(u.username)}</strong></td>
            <td><span class="cell-stack"><strong>${esc(u.nombre_completo)}</strong><small>${esc(u.unidad)}</small></span></td>
            <td>${pill(u.estado_laboral + (u.cuenta_activa ? '' : ' · OFF'), u.estado_laboral === 'ACTIVO' ? 'good' : u.cuenta_activa ? 'bad' : 'neutral')}</td>
            <td>${pill(u.algoritmo_hash, u.algoritmo_hash === 'SCRYPT' ? 'good' : 'bad')}</td>
            <td class="num">${u.longitud_clave}</td><td class="num">${u.dias_antiguedad} d</td>
            <td>${pill(u.mfa_habilitado ? 'MFA ON' : 'MFA OFF', u.mfa_habilitado ? 'good' : 'warn')}</td>
            <td class="mono">${esc(u.roles.join(', '))}</td>
            <td class="wrap-cell">${u.cumple ? pill('Conforme', 'good', true) : u.hallazgos.map((h) => pill(h, 'bad')).join(' ')}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>

    <div class="two-col">
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Matriz RBAC de Roles</h2><p>Permisos granulares asignados por rol.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Rol</th><th class="right">Usuarios</th><th>Permisos</th></tr></thead>
          <tbody>
            ${d.matrizRoles.map((r) => `<tr>
              <td><span class="cell-stack"><strong class="mono">${esc(r.codigo_rol)}</strong><small>${esc(r.nombre_rol)}</small></span></td>
              <td class="num">${r.usuarios_asignados}</td><td class="mono wrap-cell">${esc(r.permisos.join(', '))}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Privilegios en PostgreSQL</h2><p>Inspección real de <code>role_table_grants</code>.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Rol BD</th><th>Tabla</th><th>Privilegios</th></tr></thead>
          <tbody>
            ${d.grantsBd.map((g) => {
              const malo = g.grantee === 'rol_reportes_publico' && /INSERT|UPDATE|DELETE/.test(g.privilegios);
              return `<tr class="${malo ? 'row-alert' : ''}"><td class="mono"><strong>${esc(g.grantee)}</strong></td><td class="mono">${esc(g.table_schema)}.${esc(g.table_name)}</td><td class="wrap-cell">${malo ? pill('EXCESO: ' + g.privilegios, 'bad') : `<span class="mono">${esc(g.privilegios)}</span>`}</td></tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </section>
    </div>`;

  $('#eje01-filters', v).onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { store.eje01Filter = b.dataset.f; renderEje01View(v, ctx); }
  };
}

const renderSimSegHtml = (s) => `<div class="scenario-grid">
  ${s.pruebas.map((p) => `<div class="scenario-item">
    ${ico(p.bloqueado ? 'check' : 'alert', 16)}<strong>${esc(p.vector)}</strong>
    <span class="mono">${esc(p.payload.slice(0, 38))}</span>
    ${pill(p.bloqueado ? 'Bloqueado' : 'Vulnerable', p.bloqueado ? 'good' : 'bad', true)}
  </div>`).join('')}
</div>`;

export async function renderEje02View(v, ctx) {
  const { auditService, store, refrescarEstado } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje02();
  v.innerHTML = `
    ${pageHead('EJE 02 · SEGURIDAD APLICATIVA Y DE MOTOR', 'Auditoría de seguridad',
      'Inspección real en bucle HTTP de cabeceras OWASP, controles anti-SQLi/XSS/Fuerza bruta y parámetros criptográficos de PostgreSQL.',
      scoreChip(d.score))}

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Pruebas controladas y endurecimiento (Hardening)</h2><p>Ejecuta vectores inocuos contra el servidor para comprobar las protecciones activas.</p></div>
        <div class="action-row">
          <button type="button" class="button" id="btn-toggle-hard">${ico('shield', 15)} ${d.hardening_activo ? 'Desactivar Hardening' : 'Activar Hardening HTTP'}</button>
          <button type="button" class="button button-primary" id="btn-sim-sec">${ico('play', 15)} Ejecutar pruebas de ataque</button>
        </div>
      </div>
      <div id="sec-sim-box">${store.simSeg ? renderSimSegHtml(store.simSeg) : '<p class="muted">Pulsa «Ejecutar pruebas de ataque» para validar SQLi, XSS, fuerza bruta y exposición de cabeceras.</p>'}</div>
    </section>

    <div class="two-col">
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Cabeceras HTTP inspeccionadas</h2><p>Respuesta en vivo de <code>GET /api/estado</code>.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Cabecera</th><th>Estado</th><th>Valor observado</th></tr></thead>
          <tbody>
            ${d.cabeceras.map((h) => `<tr class="${h.presente ? '' : 'row-alert'}">
              <td><strong>${esc(h.nombre)}</strong></td>
              <td>${pill(h.presente ? 'Seguro' : 'Ausente / Expuesto', h.presente ? 'good' : 'bad', true)}</td>
              <td class="mono">${esc(h.valor.slice(0, 46))}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>
      <section class="surface detail-panel">
        <div class="detail-header"><div><h2>Controles OWASP y PostgreSQL</h2><p>Parámetros del motor y controles de aplicación.</p></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Cód.</th><th>Control</th><th>Estado</th><th>Evidencia</th></tr></thead>
          <tbody>
            ${d.controles.map((c) => `<tr>
              <td class="mono"><strong>${c.codigo}</strong></td><td>${esc(c.control)}</td>
              <td>${pill(c.estado, c.estado === 'CUMPLE' ? 'good' : c.estado === 'PARCIAL' ? 'warn' : 'bad', true)}</td>
              <td class="muted">${esc(c.evidencia)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>
    </div>`;

  $('#btn-toggle-hard', v).onclick = async () => {
    try {
      await auditService.toggleHardening(!d.hardening_activo);
      store.simSeg = null; store.invalidarCaches(); await refrescarEstado();
      toast(!d.hardening_activo ? 'Hardening HTTP y Rate-Limit activados' : 'Hardening desactivado');
      renderEje02View(v, ctx);
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#btn-sim-sec', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      store.simSeg = await auditService.simularAtaques();
      $('#sec-sim-box', v).innerHTML = renderSimSegHtml(store.simSeg);
      toast(`${store.simSeg.bloqueados}/${store.simSeg.total} vectores neutralizados`, store.simSeg.bloqueados === store.simSeg.total ? 'good' : 'err');
    } catch (err) { toast(err.message, 'err'); }
    ev.target.disabled = false;
  };
}

export async function renderEje03View(v, ctx) {
  const { auditService, store } = ctx;
  if (!store.aud || !store.validaciones) {
    v.innerHTML = loading();
    const [aud, vals] = await Promise.all([auditService.getAuditoriaBd(), auditService.getValidaciones()]);
    store.aud = aud; store.validaciones = vals.validaciones;
  }
  const a = store.aud;
  const subtabs = [
    ['vals', 'Validaciones SQL (A–F)'],
    ['halls', `Hallazgos (${a.hallazgos.length})`],
    ['benford', 'Ley de Benford (E3)'],
    ['check', 'Checklist (20 controles)'],
    ['cat', `Restricciones BD (${a.catalogoRestricciones.length})`],
  ];

  v.innerHTML = `
    ${pageHead('EJE 03 · CALIDAD E INTEGRIDAD EN BASE DE DATOS', 'Auditoría de base de datos',
      `Duplicados, inconsistencias y datos sin validar · PGPCD ${fmt(a.puntaje.pgpcd)} / 5 (${a.puntaje.dictamen}) · COBIT APO14/DSS06 e ISO/IEC 25012.`,
      scoreChip(a.puntaje.logro))}
    <div class="tabs" id="eje03-tabs">
      ${subtabs.map(([k, lbl]) => `<button type="button" data-sub="${k}" aria-pressed="${store.subEje03 === k}">${lbl}</button>`).join('')}
    </div>
    <div id="eje03-body"></div>`;

  $('#eje03-tabs', v).onclick = (e) => {
    const b = e.target.closest('[data-sub]');
    if (b) { store.subEje03 = b.dataset.sub; renderEje03View(v, ctx); }
  };

  const body = $('#eje03-body', v);
  if (store.subEje03 === 'vals') {
    const cur = store.validaciones.find((x) => x.id === store.selValId) || store.validaciones[0];
    const res = store.valResults[cur.id];
    body.innerHTML = `
      <section class="surface detail-panel">
        <div class="detail-header">
          <div><h2>Consultas CAATs en PostgreSQL 16.15</h2><p>Selecciona una regla o ejecuta todo el lote sobre los 5 018 contratos, 1 500 proveedores y 8 140 órdenes.</p></div>
          <button type="button" class="button" id="btn-run-all-vals">${ico('play', 15)} Ejecutar lote A–F</button>
        </div>
        <div class="validation-grid">
          <div class="validation-list">
            ${store.validaciones.map((x) => {
              const r = store.valResults[x.id];
              return `<button type="button" data-selval="${x.id}" class="${x.id === cur.id ? 'selected' : ''}">
                <span><strong>VAL-${x.id}</strong> · ${esc(x.titulo.split('·')[0].trim())}</span>
                ${r ? pill(`${r.filas.length} f · ${r.ms}ms`, r.filas.length ? 'warn' : 'good') : ico('chevron', 14)}
              </button>`;
            }).join('')}
          </div>
          <div>
            <div class="sql-block">
              <div class="code-head-row">
                <div class="code-caption">${ico('code', 14)} VAL-${cur.id} · ${esc(cur.objetivo)}</div>
                <button type="button" class="copy-btn" id="btn-copy-sql">Copiar SQL</button>
              </div>
              <pre>${kw(cur.sql)}</pre>
              <div class="action-row">
                <button type="button" class="button button-primary" id="btn-run-one-val">${ico('play', 15)} Ejecutar en PostgreSQL</button>
                ${res ? pill(`${res.filas.length} fila(s) · ${res.ms} ms`, 'blue', true) : ''}
              </div>
            </div>
            <div id="val-table-out">${res ? tablaSqlResult(res.columnas, res.filas) : '<p class="muted">Pulsa «Ejecutar en PostgreSQL» para consultar esta validación en vivo.</p>'}</div>
          </div>
        </div>
      </section>`;
    body.onclick = async (e) => {
      const cp = e.target.closest('#btn-copy-sql');
      if (cp) { copiarTexto(cur.sql, cp); return; }
      const s = e.target.closest('[data-selval]');
      if (s) { store.selValId = s.dataset.selval; renderEje03View(v, ctx); return; }
      if (e.target.closest('#btn-run-one-val')) {
        store.valResults[cur.id] = await auditService.runValidacion(cur.id);
        renderEje03View(v, ctx);
      }
      if (e.target.closest('#btn-run-all-vals')) {
        const btn = e.target.closest('#btn-run-all-vals'); btn.disabled = true;
        for (const x of store.validaciones) store.valResults[x.id] = await auditService.runValidacion(x.id);
        toast('Todas las validaciones A–F ejecutadas en PostgreSQL');
        renderEje03View(v, ctx);
      }
    };
  } else if (store.subEje03 === 'halls') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Hallazgos de auditoría (H-01 a H-08)</h2><p>Magnitudes recalculadas en tiempo real desde PostgreSQL.</p></div></div>
      <div class="finding-list">
        ${a.hallazgos.map((h) => `<details>
          <summary>${pill(h.cod, h.criticidad === 'Crítico' ? 'bad' : h.criticidad === 'Alto' ? 'warn' : 'blue')}<strong>${esc(h.titulo)}</strong>
            ${pill(h.tipo, h.tipo.includes('mayor') ? 'bad' : h.tipo.includes('menor') ? 'warn' : 'blue')}
            <span class="mono" style="color:var(--muted)">${esc(h.magnitud)}</span>${ico('down', 15, 'chev')}</summary>
          <dl><dt>Condición</dt><dd>${esc(h.condicion)}</dd><dt>Criterio</dt><dd>${esc(h.criterio)}</dd><dt>Causa</dt><dd>${esc(h.causa)}</dd><dt>Efecto</dt><dd>${esc(h.efecto)}</dd><dt>Recomendación</dt><dd>${esc(h.recomendacion)} ${pill(h.remediacion, 'blue')}</dd></dl>
        </details>`).join('')}
      </div></section>`;
  } else if (store.subEje03 === 'benford') {
    body.innerHTML = loading('Calculando Ley de Benford…');
    if (!store.benford) store.benford = (await auditService.getBenford()).fuentes;
    body.innerHTML = `<div class="two-col" style="margin-top:0">
      ${store.benford.map((f) => {
        const max = Math.max(...f.tabla.map((t) => Math.max(t.frecObs, t.frecBenford)));
        return `<section class="surface detail-panel">
          <div class="detail-header"><div><h2>${esc(f.nombre)}</h2><p>${int(f.n)} registros positivos analizados.</p></div>
            ${pill('MAD ' + f.mad.toFixed(5).replace('.', ',') + ' · ' + f.veredicto, f.mad < 0.006 ? 'good' : 'warn')}</div>
          <div class="chart-legend"><span><i></i> Observada</span><span><i></i> Esperada (Benford)</span></div>
          <div class="benford">${f.tabla.map((t) => `<div class="benford-col"><div class="benford-bars">
            <i style="height:${Math.round((t.frecObs / max) * 105)}px" title="Observada: ${(t.frecObs * 100).toFixed(2)} %"></i>
            <i style="height:${Math.round((t.frecBenford / max) * 105)}px" title="Esperada: ${(t.frecBenford * 100).toFixed(2)} %"></i>
          </div><strong>${t.digito}</strong></div>`).join('')}</div>
          <p class="muted">Hallazgo metodológico: Benford muestra conformidad cercana y no sustituye a las reglas específicas de fraccionamiento (VAL-E2).</p>
        </section>`;
      }).join('')}</div>`;
  } else if (store.subEje03 === 'check') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Lista de chequeo de controles (C01–C20)</h2><p>Logro promedio actual: <strong>${fmt(a.resumenLista.logroPromedio, 1)} %</strong> (${a.resumenLista.cumplen} de 20 cumplen).</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>N.°</th><th>Control</th><th>Respuesta</th><th>Factor</th><th>Observación</th><th>Tipo</th><th class="right">Logro</th></tr></thead>
        <tbody>${a.checklist.map((c) => `<tr><td class="mono"><strong>${c.cod}</strong></td><td>${esc(c.control)}</td>
          <td>${pill(c.respuesta, c.respuesta === 'Sí' ? 'good' : c.respuesta === 'Parcial' ? 'warn' : 'bad')}</td>
          <td class="mono">${esc(c.factor)}</td><td class="muted">${esc(c.observacion)}</td>
          <td>${pill(c.tipo, c.tipo === 'Conformidad' ? 'good' : c.tipo.includes('mayor') ? 'bad' : 'warn')}</td>
          <td class="num">${c.logro} %</td></tr>`).join('')}</tbody>
      </table></div></section>`;
  } else if (store.subEje03 === 'cat') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Catálogo de restricciones en PostgreSQL (pg_constraint)</h2><p>Restricciones activas en el esquema <code>seace_lab</code>.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Tabla</th><th>Restricción</th><th>Tipo</th><th>Validación</th><th>Definición</th></tr></thead>
        <tbody>${a.catalogoRestricciones.map((r) => `<tr><td class="mono"><strong>${esc(r.tabla)}</strong></td><td class="mono">${esc(r.restriccion)}</td>
          <td>${pill(r.tipo, 'blue')}</td><td>${pill(r.validada ? 'VALIDATED' : 'NOT VALID', r.validada ? 'good' : 'warn')}</td>
          <td class="mono">${esc(r.definicion)}</td></tr>`).join('')}</tbody>
      </table></div></section>`;
  }
}

export async function renderEje04View(v, ctx, filtro = '') {
  const { auditService } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje04(filtro);
  const s = d.stats;
  v.innerHTML = `
    ${pageHead('EJE 04 · REGISTROS DE ACTIVIDAD Y SIEM', 'Auditoría de logs',
      `Bitácora inmutable de triggers: ${d.bitacoraInmutable ? 'ACTIVA (seace_auditoria.bitacora)' : 'PENDIENTE'} · 5 reglas automáticas de detección de operaciones sospechosas.`,
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-6">
      ${statCard('Eventos', int(s.total_eventos), 'Total registrados', 'logs', 'blue')}
      ${statCard('Alertas SIEM', String(d.alertas.length), 'Patrones sospechosos', 'alert', 'bad')}
      ${statCard('Fallos 401', String(s.logins_fallidos), 'Autenticación fallida', 'lock', 'bad')}
      ${statCard('Bloqueos 403', String(s.accesos_prohibidos), 'Denegados por RBAC', 'ban', 'warn')}
      ${statCard('Madrugada', String(s.mutaciones_madrugada), 'Escrituras 00h–05h', 'clock', 'bad')}
      ${statCard('IPs distintas', String(s.ips_distintas), 'Orígenes observados', 'activity', 'neutral')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Operaciones sospechosas detectadas (Motor SIEM)</h2><p>Correlación automática SQL sobre <code>seace_ops.logs_actividad</code>.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Regla</th><th>Severidad</th><th>Patrón detectado</th><th>Actor / IP</th><th class="right">Eventos</th><th>Última vez</th><th>Detalle</th></tr></thead>
        <tbody>${d.alertas.map((a) => `<tr class="row-alert"><td class="mono"><strong>${esc(a.regla)}</strong></td>
          <td>${pill(a.severidad, a.severidad === 'CRITICA' ? 'bad' : 'warn', true)}</td><td><strong>${esc(a.tipo)}</strong></td>
          <td class="mono">${esc(a.actor)}</td><td class="num">${a.eventos}</td><td class="mono">${fch(a.ultimo_evento)}</td>
          <td class="muted">${esc(a.descripcion)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Visor cronológico de actividad</h2><p>Últimos 60 eventos capturados en tiempo real.</p></div></div>
      <div class="table-tools">
        <label class="search-field">${ico('search', 16)}<input id="log-q" value="${esc(filtro === 'sospechosos' ? '' : filtro)}" placeholder="Filtrar usuario, IP, ruta o acción…" /></label>
        <button type="button" class="button" id="btn-log-q">Filtrar</button>
        <button type="button" class="button ${filtro === 'sospechosos' ? 'button-primary' : ''}" id="btn-log-sos">${ico('alert', 14)} Solo sospechosos</button>
        ${filtro ? '<button type="button" class="button" id="btn-log-all">Ver todos</button>' : ''}
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Momento</th><th>Usuario / Rol</th><th>IP</th><th>Ruta</th><th>Acción</th><th class="right">HTTP</th><th class="right">ms</th><th>Detalle</th></tr></thead>
        <tbody>${d.recientes.map((l) => `<tr class="${l.es_sospechoso ? 'row-alert' : ''}"><td class="mono">${fch(l.momento)}</td>
          <td><span class="cell-stack"><strong class="mono">${esc(l.usuario)}</strong><small>${esc(l.rol)}</small></span></td>
          <td class="mono">${esc(l.ip_origen)}</td><td class="mono">${esc(l.metodo)} ${esc(l.ruta)}</td>
          <td>${pill(l.accion, l.es_sospechoso ? 'bad' : 'blue')}</td><td class="num"><strong>${l.codigo_http}</strong></td>
          <td class="num">${fmt(l.duracion_ms)}</td><td class="muted">${esc(l.detalle || '—')}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#btn-log-q', v).onclick = () => renderEje04View(v, ctx, $('#log-q', v).value.trim());
  $('#btn-log-sos', v).onclick = () => renderEje04View(v, ctx, filtro === 'sospechosos' ? '' : 'sospechosos');
  if ($('#btn-log-all', v)) $('#btn-log-all', v).onclick = () => renderEje04View(v, ctx, '');
}

export async function renderEje05View(v, ctx) {
  const { auditService, store } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje05();
  const k = d.kpis, alt = k.programas_alterados > 0;
  v.innerHTML = `
    ${pageHead('EJE 05 · GESTIÓN DE CAMBIOS', 'Auditoría de cambios',
      'Verifica quién modifica los programas (firmas SHA-256 en disco), las configuraciones/DDL (tickets RFC y Event Trigger) y los datos (antes/después).',
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-4">
      ${statCard('Programas íntegros', `${k.programas_integros}/${k.archivos_monitoreados}`, 'Hash SHA-256 en disco', 'code', alt ? 'bad' : 'good')}
      ${statCard('Cambios con RFC', String(k.cambios_con_rfc), 'Autorizados por comité', 'check', 'good')}
      ${statCard('Cambios sin RFC', String(k.cambios_sin_rfc), 'No autorizados en prod.', 'alert', k.cambios_sin_rfc ? 'bad' : 'good')}
      ${statCard('Cambios en datos', String(k.cambios_datos), 'Registros antes / después', 'git', 'blue')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>1. Integridad de programas (SHA-256 en vivo)</h2><p>Compara cada archivo crítico contra su huella base firmada.</p></div>
        <button type="button" class="button ${alt ? 'button-primary' : ''}" id="btn-sim-hotfix">${ico('code', 15)} ${alt ? 'Restaurar firma oficial' : 'Simular hotfix no autorizado'}</button>
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Archivo</th><th>Módulo</th><th>Versión</th><th>SHA-256 Base</th><th>SHA-256 Actual</th><th class="right">Bytes</th><th>Estado</th></tr></thead>
        <tbody>${d.archivos.map((a) => `<tr class="${a.integro ? '' : 'row-alert'}">
          <td class="mono"><strong>${esc(a.ruta)}</strong></td><td>${esc(a.modulo)}</td><td class="mono">${esc(a.version_base)}</td>
          <td class="mono">${esc(a.sha256_base.slice(0, 14))}…</td><td class="mono">${esc(a.sha256_actual.slice(0, 14))}…</td>
          <td class="num">${int(a.bytes)}</td><td>${pill(a.integro ? 'Íntegro' : 'Código alterado', a.integro ? 'good' : 'bad', true)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>2. Cambios en configuraciones y esquema DDL (Control RFC)</h2><p>Incluye eventos DDL capturados por <code>trg_seace_ddl_audit</code>.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Categoría</th><th>Componente</th><th>Cambio</th><th>Ejecutor</th><th>RFC</th><th>Estado</th><th>Resumen</th></tr></thead>
        <tbody>${d.cambiosSistema.map((c) => `<tr class="${c.autorizado ? '' : 'row-alert'}">
          <td class="mono">${fch(c.momento)}</td><td>${pill(c.categoria, 'blue')}</td><td class="mono"><strong>${esc(c.componente)}</strong></td>
          <td class="mono">${esc(c.version_anterior || '-')} → ${esc(c.version_nueva || '-')}</td><td class="mono">${esc(c.usuario)}</td>
          <td class="mono">${c.ticket_rfc ? pill(c.ticket_rfc, 'good') : pill('SIN RFC', 'bad')}</td>
          <td>${pill(c.autorizado ? 'Autorizado' : 'No autorizado', c.autorizado ? 'good' : 'bad', true)}</td><td class="muted">${esc(c.resumen)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>3. Quién modifica los datos (Antes / Después)</h2><p>Cambios capturados desde el CRUD y la bitácora inmutable.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Operación</th><th>Tabla · ID</th><th>Usuario</th><th>Origen</th><th>Payload JSON</th></tr></thead>
        <tbody>${d.cambiosDatos.map((x) => `<tr class="${x.via_aplicacion ? '' : 'row-alert'}">
          <td class="mono">${fch(x.momento)}</td><td>${pill(x.operacion, x.via_aplicacion ? 'blue' : 'bad')}</td>
          <td class="mono">${esc(x.tabla)} #${esc(x.id_registro)}</td><td class="mono"><strong>${esc(x.usuario)}</strong></td>
          <td class="mono">${esc(x.origen)}</td><td class="mono">${esc(JSON.stringify(x.despues || x.antes || {}).slice(0, 88))}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#btn-sim-hotfix', v).onclick = async () => {
    try {
      await auditService.simularAlteracionPrograma(!alt);
      store.invalidarCaches(); toast(!alt ? 'Divergencia SHA-256 simulada en server/queries.js' : 'Firma SHA-256 restaurada', !alt ? 'err' : 'good');
      renderEje05View(v, ctx);
    } catch (err) { toast(err.message, 'err'); }
  };
}

export async function renderEje06View(v, ctx) {
  const { auditService, store, navigate } = ctx;
  v.innerHTML = loading();
  const d = await auditService.getEje06();
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 06 · INTEGRIDAD CRIPTOGRÁFICA CRUD', 'Auditoría de integridad de datos (CRUD)',
      `Bloqueo anti-DELETE físico: ${d.borrado_fisico_bloqueado ? 'ACTIVO (SEACE-CRUD-001)' : 'INACTIVO'} · Recálculo SHA-256 fila por fila en PostgreSQL.`,
      scoreChip(d.score))}

    <div class="stat-grid stat-grid-5">
      ${statCard('Sellados', String(k.registros_sellados), 'Contratos monitoreados', 'fingerprint', 'blue')}
      ${statCard('Íntegros', String(k.sellos_integros), 'Hash SHA-256 válido', 'check', 'good')}
      ${statCard('Adulterados', String(k.sellos_adulterados), 'Alteración directa en BD', 'alert', k.sellos_adulterados ? 'bad' : 'good')}
      ${statCard('Anulaciones', String(k.anulaciones_logicas), 'Bajas lógicas trazadas', 'ban', 'neutral')}
      ${statCard('Borrados físicos', String(k.borrados_fisicos_historicos), 'Pérdida de evidencia', 'trash', 'bad')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Detector de manipulación directa en BD (Bypass CRUD)</h2><p>Simula una alteración de +S/ 0.01 directo por SQL saltándose el API para comprobar la alerta SHA-256.</p></div>
        <div class="action-row">
          <button type="button" class="button" id="btn-sim-bypass">${ico('alert', 15)} Simular adulteración (+S/ 0.01)</button>
          <button type="button" class="button button-primary" id="btn-go-crud">${ico('briefcase', 15)} Ir al CRUD operativo</button>
        </div>
      </div>
      ${d.adulterados.length ? `<div class="table-scroll"><table>
        <thead><tr><th>ID</th><th>Contrato</th><th class="right">Monto actual</th><th>Hash guardado vs. actual en PostgreSQL</th></tr></thead>
        <tbody>${d.adulterados.map((r) => `<tr class="row-alert"><td class="mono">#${r.id_registro}</td><td><strong>${esc(r.numero_contrato || 'ELIMINADO')}</strong></td><td class="num">${fmt(r.monto_adjudicado)}</td>
          <td class="wrap-cell"><div class="hash-stack"><span>Guardado: <code>${esc(r.hash_guardado.slice(0, 28))}…</code></span><span><strong>Actual: <code>${esc(r.hash_actual.slice(0, 28))}…</code></strong></span></div></td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted">✔ 100 % de los registros sellados coinciden exactamente con su huella SHA-256.</p>'}
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Resumen auditado por tipo de operación CRUD</h2><p>Trazabilidad de altas, modificaciones, anulaciones y accesos directos.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Operación</th><th class="right">Total</th><th>Evaluación</th></tr></thead>
        <tbody>${d.resumenOps.map((o) => `<tr><td class="mono"><strong>${esc(o.operacion)}</strong></td><td class="num">${o.total}</td>
          <td>${/BYPASS|FISICO/.test(o.operacion) ? pill('Riesgo de integridad', 'bad', true) : pill('Controlado por API CRUD', 'good', true)}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>`;

  $('#btn-go-crud', v).onclick = () => navigate('operacion');
  $('#btn-sim-bypass', v).onclick = async () => {
    try {
      const r = await auditService.simularBypassBd();
      store.invalidarCaches(); toast(`Bypass BD (+S/ 0.01) detectado sobre ${r.numero_contrato}`, 'err');
      renderEje06View(v, ctx);
    } catch (err) { toast(err.message, 'err'); }
  };
}
