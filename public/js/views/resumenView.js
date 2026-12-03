/* =====================================================================
   SRP + DIP · Vista Resumen Ejecutivo 360°
   Depende únicamente de auditService, store y primitivas UI inyectadas.
   ===================================================================== */
import { NAV_EJES, TONE_LABELS, scoreTone } from '../core/config.js';
import { $, $$, esc, fmt, ico, pill, loading, heroOrbitalSvg } from '../ui/components.js';

export async function renderResumenView(v, ctx) {
  const { auditService, store, refrescarEstado, navigate } = ctx;
  v.innerHTML = loading('Evaluando los 10 ejes de auditoría en PostgreSQL 16.15…');
  try {
    store.r360 = await auditService.getResumen360();
    await refrescarEstado();
  } catch (e) {
    v.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(e.message)}</p></div>`;
    return;
  }

  const d = store.r360;
  const a = d.calidadDatos;
  const pgpcdPct = Math.round((d.pgpcdDatos / 5) * 1000) / 10;
  const evaluated = d.ejes.map((e, idx) => {
    const meta = NAV_EJES[idx] || { icon: 'layers', nav: e.titulo };
    const tone = scoreTone(e.score);
    const nota = ((e.score / 100) * 5).toFixed(1).replace('.', ',');
    return { ...e, icon: meta.icon, tone, nota };
  });
  const criticos = evaluated.filter((x) => x.tone === 'bad');
  const peorEje = [...evaluated].sort((x, y) => x.score - y.score)[0];
  const counts = {
    all: evaluated.length,
    good: evaluated.filter((x) => x.tone === 'good').length,
    warn: evaluated.filter((x) => x.tone === 'warn').length,
    bad: criticos.length,
  };
  const filtrados = store.axisFilter === 'all' ? evaluated : evaluated.filter((x) => x.tone === store.axisFilter);
  const menorIdx = [...a.indices].sort((x, y) => x.valor - y.valor)[0];
  const fechaHoy = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });

  const recomendaciones = [
    ['01', 'Depurar accesos y activar MFA', 'Bloquear cuentas de personal cesado, migrar hashes MD5 a SCRYPT y resolver el conflicto de segregación de funciones (Eje 01).'],
    ['02', 'Activar Hardening HTTP y restricciones BD', 'Habilitar cabeceras CSP/HSTS, Rate-Limiting, llaves foráneas NOT VALID y bloqueo de borrado físico en contratos (Ejes 02, 03 y 06).'],
    ['03', 'Optimizar índices y certificar respaldos RTO', 'Eliminar los 4 cuellos Seq Scan en PostgreSQL y ejecutar un backup firmado SHA-256 con prueba de restauración aislada (Ejes 08 y 10).'],
  ];

  v.innerHTML = `
    <div class="overview-heading">
      <div>
        <span class="eyebrow"><span></span> CENTRO INTEGRAL DE AUDITORÍA TI</span>
        <h1>Resumen Ejecutivo 360°</h1>
        <p>Estado en tiempo real del SEACE sobre los 10 ejes de auditoría, cumplimiento ISO/IEC 27001:2022 y calidad de datos.</p>
      </div>
      <div class="as-of">${ico('clock', 14)}<span>Actualizado al <strong>${esc(fechaHoy)}</strong></span></div>
    </div>

    <div class="overview-hero">
      <article class="verdict">
        ${heroOrbitalSvg(d.scoreGlobal100, d.remediado)}
        <div class="verdict-content">
          <div class="verdict-kicker">${ico('layers', 13)}<span>DICTAMEN INTEGRAL</span></div>
          <h2>${esc(d.dictamen360)}</h2>
          <p>${d.remediado
            ? 'Los controles técnicos están activos en los 10 ejes evaluados sobre PostgreSQL 16.15.'
            : 'La evaluación en vivo detectó brechas de acceso, seguridad, datos y respaldo que requieren remediación.'}</p>
          <div class="verdict-bottom">
            <div><span>NOTA PROMEDIO</span><strong>${fmt(d.notaSobre5)}<small> /5</small></strong></div>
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
          <div class="progress-metric-value"><strong>${fmt(d.pgpcdDatos)}<small>/5</small></strong><span>${a.puntaje.logro} % · ${a.resumenHallazgos.total} hallazgos</span></div>
          <div class="track"><span style="width:${pgpcdPct}%"></span></div>
        </button>
      </div>
    </div>

    <div class="summary-note ${d.remediado ? 'summary-improved' : ''}">
      <span class="icon-tile">${ico(d.remediado ? 'check' : 'alert', 16)}</span>
      <div>
        <span>${d.remediado ? 'DESPUÉS DE LA REMEDIACIÓN INTEGRAL' : 'QUÉ ATENDER PRIMERO'}</span>
        <h2>${d.remediado
          ? `Logro global en ${d.scoreGlobal100} % e ISO 27001:2022 en ${d.iso27001Score} %`
          : `Prioridad crítica: Eje ${peorEje.num} (${esc(peorEje.titulo)} — ${peorEje.score} %)`}</h2>
        <p>${d.remediado
          ? 'Se activaron controles RBAC/MFA, Hardening HTTP, restricciones BD, sellos SHA-256, índices y respaldo verificado.'
          : `${criticos.length} ejes en estado crítico detectados en PostgreSQL. ${esc(peorEje.indicador)}.`}</p>
      </div>
      <button type="button" class="text-link" data-go="${d.remediado ? 'remediacion' : peorEje.id}">
        ${d.remediado ? 'Ver comparativo y pruebas' : 'Abrir eje prioritario'} ${ico('arrow', 14)}
      </button>
    </div>

    <section class="overview-section" aria-labelledby="axes-title">
      <div class="section-heading">
        <div>
          <h2 id="axes-title">Ejes de auditoría <span class="section-count">10</span></h2>
          <p>Cada eje se evalúa en vivo contra PostgreSQL. Filtra por estado o abre una tarjeta para inspeccionar evidencia y pruebas.</p>
        </div>
        <div class="axis-filters" role="group" aria-label="Filtrar ejes por estado">
          ${[
            ['all', 'Todos', counts.all, ''],
            ['good', 'Conformes', counts.good, 'good'],
            ['warn', 'Por revisar', counts.warn, 'warn'],
            ['bad', 'Críticos', counts.bad, 'bad'],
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
              <strong>${e.nota}</strong><span>/ 5</span>
              ${pill(TONE_LABELS[e.tone], e.tone, true)}
            </div>
            <div class="axis-footer"><span>${esc(e.indicador)}</span>${ico('arrow', 14)}</div>
          </button>`).join('') : `<div class="surface empty-axes">No hay ejes en este estado. <button type="button" data-af="all">Ver los 10 ejes</button></div>`}
      </div>
    </section>

    <div class="insights-grid">
      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile data-color">${ico('chart', 17)}</span>
          <div>
            <h2>¿Qué tan confiables son los datos del SEACE?</h2>
            <p>Siete índices medidos directamente sobre las tablas transaccionales y de datos abiertos.</p>
          </div>
        </div>
        <div class="quality-list">
          ${a.indices.map((i) => `<div class="quality-row">
            <span>${esc(i.nombre)}</span>
            <div class="track ${i.valor < 97 ? 'iso-color' : 'data-color'}"><span style="width:${i.valor}%"></span></div>
            <strong>${fmt(i.valor)} %</strong>
          </div>`).join('')}
        </div>
        <div class="quality-note">
          ${ico('info', 15)}
          <span><strong>Menor resultado:</strong> ${esc(menorIdx.nombre.toLowerCase())} (${fmt(menorIdx.valor)} %). Aunque los datos históricos tienen baja tasa de error, la falta de controles preventivos impacta el dictamen.</span>
        </div>
      </section>

      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile iso-color">${ico('badge', 17)}</span>
          <div>
            <h2>¿Qué se puede mejorar ahora?</h2>
            <p>Acciones priorizadas sobre seguridad, datos, rendimiento y continuidad.</p>
          </div>
        </div>
        <ol class="recommendations">
          ${recomendaciones.map(([n, t, desc]) => `<li><span>${n}</span><div><strong>${esc(t)}</strong><p>${esc(desc)}</p></div></li>`).join('')}
        </ol>
        <button type="button" class="text-link" data-go="remediacion">Ir a Remediación integral ${ico('arrow', 14)}</button>
      </section>
    </div>`;

  v.onclick = (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { navigate(go.dataset.go); return; }
    const af = e.target.closest('[data-af]');
    if (af) { store.axisFilter = af.dataset.af; renderResumenView(v, ctx); }
  };
}
