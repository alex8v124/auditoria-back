/* =====================================================================
   SRP + DIP · Vista Resumen Ejecutivo 360°
   Escala unificada 0–100 (TL / AL / PL / NL), recomendaciones dinámicas
   y tasa de error diferenciada en calidad de datos.
   ===================================================================== */
import { NAV_EJES, calificar } from '../core/config.js';
import { esc, fmt, ico, pill, loading, heroOrbitalSvg } from '../ui/components.js';

export async function renderResumenView(v, ctx) {
  const { auditService, store, refrescarEstado, navigate } = ctx;
  v.innerHTML = loading('Evaluando los 10 ejes de auditoría en PostgreSQL…');
  try {
    store.r360 = await auditService.getResumen360();
    await refrescarEstado();
    if (!store.r360.remediado && !store.lineaBase) {
      store.lineaBase = {
        score360: store.r360.scoreGlobal100,
        iso27001: store.r360.iso27001Score,
        pgpcd: store.r360.pgpcdDatos,
      };
    }
  } catch (e) {
    v.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(e.message)}</p></div>`;
    return;
  }

  const d = store.r360;
  const a = d.calidadDatos;
  const pgVer = `PostgreSQL ${store.pgVersion || '16'}`;
  const calGlobal = calificar(d.scoreGlobal100);
  const pgpcdPct = Math.round((d.pgpcdDatos / 5) * 1000) / 10;

  const evaluated = d.ejes.map((e, idx) => {
    const meta = NAV_EJES[idx] || { icon: 'layers', nav: e.titulo };
    const c = calificar(e.score);
    return { ...e, icon: meta.icon, tone: c.tone, sigla: c.sigla, calTexto: c.texto };
  });

  const counts = {
    all: evaluated.length,
    TL: evaluated.filter((x) => x.sigla === 'TL').length,
    AL: evaluated.filter((x) => x.sigla === 'AL').length,
    PL: evaluated.filter((x) => x.sigla === 'PL').length,
    NL: evaluated.filter((x) => x.sigla === 'NL').length,
  };
  const filtrados = store.axisFilter === 'all' ? evaluated : evaluated.filter((x) => x.sigla === store.axisFilter);
  const noLogrados = evaluated.filter((x) => x.sigla === 'NL' || x.sigla === 'PL');
  const peorEje = [...evaluated].sort((x, y) => x.score - y.score)[0];
  const menorIdx = [...a.indices].sort((x, y) => x.valor - y.valor)[0];
  const fechaHoy = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  const horaCalc = new Date(d.generado).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

  const recomendaciones = d.remediado
    ? [
        ['01', 'Revisión trimestral de accesos y MFA', 'Auditar periódicamente altas/ceses en seace_seguridad.usuarios y verificar ausencia de conflictos SoD (ISO 27001 A.5.18).'],
        ['02', 'Monitoreo continuo SIEM y cuarentena BD', 'Supervisar alertas 401/403/429 en el Eje 04 y coordinar con SUNAT/entidades la depuración histórica de los registros en cuarentena.'],
        ['03', 'Ensayos mensuales de restauración RTO', 'Programar pruebas periódicas en seace_restore_test y validar la copia externa 3-2-1 para sostener RPO ≤ 24 h y RTO ≤ 30 s.'],
      ]
    : [
        ['01', 'Depurar accesos y activar MFA', 'Bloquear cuentas de personal cesado, migrar hashes MD5 a SCRYPT y resolver el conflicto de segregación de funciones (Eje 01).'],
        ['02', 'Activar Hardening HTTP y restricciones BD', 'Habilitar cabeceras CSP/HSTS, Rate-Limiting, llaves foráneas NOT VALID y bloqueo de borrado físico en contratos (Ejes 02, 03 y 06).'],
        ['03', 'Optimizar índices y certificar respaldos RTO', 'Eliminar los 4 cuellos Seq Scan en PostgreSQL y ejecutar un backup firmado SHA-256 con prueba de restauración aislada (Ejes 08 y 10).'],
      ];

  v.innerHTML = `
    <div class="overview-heading">
      <div>
        <span class="eyebrow"><span></span> CENTRO INTEGRAL DE AUDITORÍA TI</span>
        <h1>Resumen Ejecutivo 360°</h1>
        <p>Estado en tiempo real del SEACE sobre los 10 ejes de auditoría, cumplimiento ISO/IEC 27001:2022 y calidad de datos (${esc(pgVer)}).</p>
      </div>
      <div class="as-of">${ico('clock', 14)}<span>Actualizado al <strong>${esc(fechaHoy)} · ${esc(horaCalc)}</strong></span></div>
    </div>

    <div class="overview-hero">
      <article class="verdict">
        ${heroOrbitalSvg(d.scoreGlobal100, d.remediado)}
        <div class="verdict-content">
          <div class="verdict-kicker">${ico('layers', 13)}<span>DICTAMEN INTEGRAL</span></div>
          <h2>${esc(d.dictamen360)}</h2>
          <p>${d.remediado
            ? `Los controles técnicos están activos en los 10 ejes evaluados sobre ${esc(pgVer)}.`
            : 'La evaluación en vivo detectó brechas de acceso, seguridad, datos y respaldo que requieren remediación.'}</p>
          <div class="verdict-bottom">
            <div>
              <span>PUNTAJE INTEGRAL (${calGlobal.sigla} · ${calGlobal.texto.toUpperCase()})</span>
              <strong>${d.scoreGlobal100}<small> / 100</small></strong>
            </div>
            <button type="button" data-go="remediacion">Ver plan de acción ${ico('arrow', 14)}</button>
          </div>
        </div>
      </article>

      <div class="progress-stack">
        <button type="button" class="surface progress-metric iso-color" data-go="eje07">
          <div class="progress-metric-top">
            <span class="icon-tile">${ico('shield', 16)}</span><span>Cumplimiento en seguridad</span>${ico('diagonal', 15, 'metric-arrow')}
          </div>
          <div class="progress-metric-value"><strong>${d.iso27001Score}<small>%</small></strong><span>Frente a ISO 27001:2022</span></div>
          <div class="track"><span style="width:${d.iso27001Score}%"></span></div>
        </button>

        <button type="button" class="surface progress-metric data-color" data-go="eje03">
          <div class="progress-metric-top">
            <span class="icon-tile">${ico('database', 16)}</span><span>Calidad de los datos · PGPCD</span>${ico('diagonal', 15, 'metric-arrow')}
          </div>
          <div class="progress-metric-value"><strong>${fmt(d.pgpcdDatos)}<small>/5</small></strong><span>${a.puntaje.logro} / 100 · ${a.resumenHallazgos.total} hallazgos</span></div>
          <div class="track"><span style="width:${pgpcdPct}%"></span></div>
        </button>
      </div>
    </div>

    <div class="summary-note ${d.remediado ? 'summary-improved' : ''}">
      <span class="icon-tile">${ico(d.remediado ? 'check' : 'alert', 16)}</span>
      <div>
        <span>${d.remediado ? 'DESPUÉS DE LA REMEDIACIÓN INTEGRAL' : 'QUÉ ATENDER PRIMERO'}</span>
        <h2>${d.remediado
          ? `Logro global en ${d.scoreGlobal100} / 100 (${calGlobal.sigla}) e ISO 27001:2022 en ${d.iso27001Score} %`
          : `Prioridad crítica: Eje ${peorEje.num} (${esc(peorEje.titulo)} — ${peorEje.score} / 100 · ${peorEje.sigla})`}</h2>
        <p>${d.remediado
          ? 'Se activaron controles RBAC/MFA, Hardening HTTP, restricciones BD, sellos SHA-256, índices y respaldo verificado.'
          : `${noLogrados.length} ejes en nivel PL o NL detectados en PostgreSQL. ${esc(peorEje.indicador)}.`}</p>
      </div>
      <button type="button" class="text-link" data-go="${d.remediado ? 'remediacion' : peorEje.id}">
        ${d.remediado ? 'Ver comparativo y pruebas' : 'Abrir eje prioritario'} ${ico('arrow', 14)}
      </button>
    </div>

    <section class="overview-section" aria-labelledby="axes-title">
      <div class="section-heading">
        <div>
          <h2 id="axes-title">Ejes de auditoría <span class="section-count">10</span></h2>
          <p>Escala oficial: TL (86–100) · AL (51–85) · PL (16–50) · NL (0–15). Filtra por nivel o abre una tarjeta.</p>
        </div>
        <div class="axis-filters" role="group" aria-label="Filtrar ejes por nivel de logro">
          ${[
            ['all', 'Todos', counts.all, ''],
            ['TL', 'TL', counts.TL, 'good'],
            ['AL', 'AL', counts.AL, 'blue'],
            ['PL', 'PL', counts.PL, 'warn'],
            ['NL', 'NL', counts.NL, 'bad'],
          ].map(([k, lbl, cnt, dot]) => `
            <button type="button" class="legend-item ${dot}" data-af="${k}" aria-pressed="${store.axisFilter === k}">
              ${dot ? '<i></i>' : ''}${lbl} <strong>${cnt}</strong>
            </button>`).join('')}
        </div>
      </div>

      <div class="axis-grid">
        ${filtrados.length ? filtrados.map((e) => `
          <button type="button" class="surface axis-card" data-go="${e.id}">
            <div class="axis-card-top">
              <span class="icon-tile tone-${e.tone}">${ico(e.icon, 16)}</span>
              <span class="axis-index">EJE ${e.num}</span>
            </div>
            <h3>${esc(e.titulo)}</h3>
            <div class="axis-score">
              <strong>${e.score}</strong><span>/ 100</span>
              ${pill(`${e.sigla} · ${e.calTexto.split(' ')[0]}`, e.tone, true)}
            </div>
            <div class="axis-footer"><span>${esc(e.indicador)}</span>${ico('arrow', 14)}</div>
          </button>`).join('') : `<div class="surface empty-axes">No hay ejes en nivel ${esc(store.axisFilter)}. <button type="button" data-af="all">Ver los 10 ejes</button></div>`}
      </div>
    </section>

    <div class="insights-grid">
      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile data-color">${ico('chart', 17)}</span>
          <div>
            <h2>¿Qué tan confiables son los datos del SEACE?</h2>
            <p>Tasa de error sobre escala acotada 0 % – 5 % (a mayor barra, mayor error detectado · meta &lt; 3 %).</p>
          </div>
        </div>
        <div class="quality-list">
          ${a.indices.map((i) => {
            const err = Math.max(0, +(100 - i.valor).toFixed(2));
            const ancho = Math.min(100, Math.max(err > 0 ? 4 : 0, (err / 5) * 100));
            return `<div class="quality-row" title="Conformidad: ${fmt(i.valor)} % · Error: ${fmt(err)} %">
              <span>${esc(i.nombre)}</span>
              <div class="track ${err >= 3 ? 'iso-color' : 'data-color'}"><span style="width:${ancho}%"></span></div>
              <strong>${fmt(err)} % err</strong>
            </div>`;
          }).join('')}
        </div>
        <div class="quality-note">
          ${ico('info', 15)}
          <span>${d.remediado
            ? `<strong>Controles preventivos activos:</strong> las reglas NOT VALID bloquean nuevos ingresos inválidos (7/7 pruebas de rechazo). El histórico (${esc(menorIdx.nombre.toLowerCase())}: ${fmt(menorIdx.valor)} %) permanece preservado para depuración institucional.`
            : `<strong>Mayor brecha:</strong> ${esc(menorIdx.nombre.toLowerCase())} (${fmt(100 - menorIdx.valor)} % de error · ${fmt(menorIdx.valor)} % conforme). La ausencia de controles preventivos impacta el dictamen.`}</span>
        </div>
      </section>

      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile ${d.remediado ? 'data-color' : 'iso-color'}">${ico('badge', 17)}</span>
          <div>
            <h2>${d.remediado ? 'Seguimiento continuo post-remediación' : '¿Qué se puede mejorar ahora?'}</h2>
            <p>${d.remediado ? 'Acciones de gobierno y monitoreo periódico tras activar los controles.' : 'Acciones priorizadas sobre seguridad, datos, rendimiento y continuidad.'}</p>
          </div>
        </div>
        <ol class="recommendations">
          ${recomendaciones.map(([n, t, desc]) => `<li><span>${n}</span><div><strong>${esc(t)}</strong><p>${esc(desc)}</p></div></li>`).join('')}
        </ol>
        <button type="button" class="text-link" data-go="remediacion">${d.remediado ? 'Ver evidencias y pruebas de rechazo' : 'Ir a Remediación integral'} ${ico('arrow', 14)}</button>
      </section>
    </div>`;

  v.onclick = (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { navigate(go.dataset.go); return; }
    const af = e.target.closest('[data-af]');
    if (af) { store.axisFilter = af.dataset.af; renderResumenView(v, ctx); }
  };
}
