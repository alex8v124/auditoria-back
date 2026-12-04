/* =====================================================================
   SRP · Primitivas de UI puras, formateadores, íconos SVG, toast y modales
   ===================================================================== */
import { calificar } from '../core/config.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmt = (n, d = 2) => (n === null || n === undefined || n === '' ? '—' : new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true }).format(Number(n)));
export const int = (n) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: true }).format(Number(n ?? 0));
export const fch = (d) => (d ? String(d).replace('T', ' ').slice(0, 19) : '—');
export const fchCorta = (d) => (d ? String(d).slice(0, 10) : '—');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const iniciales = (s = 'AD') => s.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'OE';

export const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a20 20 0 0 0 18 0M10 14h4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  shield: '<path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-3-10 2 2 4-4"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  logs: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  git: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 7v10m12-10v2a5 5 0 0 1-5 5H6"/>',
  fingerprint: '<path d="M3 13v-1a9 9 0 0 1 18 0v2M6 17v-5a6 6 0 0 1 12 0v4a9 9 0 0 1-2 6M9 20v-8a3 3 0 0 1 6 0v3c0 3-1 5-2 7m-1-10v4"/>',
  badge: '<path d="m12 2 3 2 3.5.5.5 3.5 2 4-2 3-.5 3.5-3.5.5-3 2-3-2-3.5-.5L5 15l-2-3 2-4 .5-3.5L9 4Z"/><path d="m9 12 2 2 4-4"/>',
  speed: '<path d="M5 19a9 9 0 1 1 14 0H5Zm7-5 3-4"/><circle cx="12" cy="14" r="1"/>',
  activity: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-9 4h4"/>',
  wrench: '<path d="M14 7a5 5 0 0 0-6 6l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3 3-3Z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  diagonal: '<path d="M6 18 18 6M7 6h11v11"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  chart: '<path d="M3 3v18h18M8 16v-3m5 3V8m5 8V5"/>',
  alert: '<path d="m10.4 4-8 14a1.5 1.5 0 0 0 1.3 2h16.6a1.5 1.5 0 0 0 1.3-2l-8-14a1.8 1.8 0 0 0-3.2 0ZM12 9v4m0 3v.1"/>',
  flask: '<path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8"/>',
  moon: '<path d="M20.9 13.2A9 9 0 0 1 10.8 3.1 9 9 0 1 0 20.9 13.2Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  enter: '<path d="M14 5h5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5M3 12h12m-4-4 4 4-4 4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  edit: '<path d="m14 6 4 4M4 20l4-.8L20 7a2.8 2.8 0 0 0-4-4L4.8 15Z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
  play: '<path d="M8 5v14l11-7Z"/>',
  refresh: '<path d="M20 5v5h-5M4 19v-5h5"/><path d="M20 10a8 8 0 0 0-14-4m-2 8a8 8 0 0 0 14 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>',
  plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/>',
};

export const ico = (name, size = 16, cls = '') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

export const pill = (txt, tone = 'neutral', dot = false) =>
  `<span class="pill tone-${tone}">${dot ? '<span class="dot"></span>' : ''}${esc(txt)}</span>`;

export const kw = (sql) => esc(sql).replace(/\b(SELECT|FROM|WHERE|WITH|AS|JOIN|LEFT|UNION ALL|GROUP BY|ORDER BY|HAVING|LIMIT|CASE|WHEN|THEN|END|AND|OR|NOT|EXISTS|ON|FILTER|OVER|CROSS|LATERAL|IS|NULL|IN|USING|ALL|VALUES|CREATE|ALTER|TABLE|INDEX|TRIGGER|FUNCTION|BEGIN|COMMIT|UPDATE|INSERT|DELETE|REVOKE|GRANT)\b/g, '<span class="kw">$1</span>');

export const loading = (txt = 'Consultando PostgreSQL 16.15 en tiempo real…') =>
  `<div class="loading"><div class="spinner"></div><div>${esc(txt)}</div></div>`;

export const pageHead = (eyebrow, title, desc, rightHtml = '') => `
  <div class="page-heading">
    <div>
      <span class="eyebrow"><span></span> ${esc(eyebrow)}</span>
      <h1>${esc(title)}</h1>
      <p>${esc(desc)}</p>
    </div>
    ${rightHtml}
  </div>`;

export const scoreChip = (score) => {
  const c = calificar(score);
  return `<div class="surface score-chip">
    <strong>${Math.round(Number(score ?? 0))}</strong>
    <small>/ 100</small>
    ${pill(`${c.sigla} · ${c.texto}`, c.tone, true)}
  </div>`;
};

export function copiarTexto(txt, btn) {
  navigator.clipboard?.writeText(txt).then(() => {
    toast('Contenido copiado al portapapeles');
    if (btn) {
      const orig = btn.innerHTML;
      btn.textContent = 'Copiado ✓';
      setTimeout(() => { btn.innerHTML = orig; }, 1600);
    }
  }).catch(() => toast('No se pudo copiar automáticamente', 'err'));
}

export const statCard = (label, value, detail, iconName, tone = 'blue') => `<div class="surface stat-card">
  <span class="icon-tile tone-${tone}">${ico(iconName, 16)}</span>
  <span class="stat-label">${esc(label)}</span>
  <strong>${esc(value)}</strong>
  <small>${esc(detail)}</small>
</div>`;

export function heroOrbitalSvg(pct, remediated) {
  const c1 = remediated ? '#269c6d' : '#d42020';
  const c2 = remediated ? '#8de0ba' : '#f48a8a';
  return `<div class="hero-graphic" role="img" aria-label="Logro 360°: ${pct} %">
    <svg viewBox="0 0 330 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="audit-dots" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#d4d1c8" opacity=".14"/>
        </pattern>
        <radialGradient id="audit-glow"><stop stop-color="#45433e" stop-opacity=".42"/><stop offset="1" stop-color="#1c1c1b" stop-opacity="0"/></radialGradient>
        <linearGradient id="audit-ring" x1="0%" y1="100%" x2="100%" y2="0%"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
      </defs>
      <circle cx="183" cy="135" r="153" fill="url(#audit-glow)"/>
      <path d="M40 0h290v270H40z" fill="url(#audit-dots)"/>
      <g stroke="#8c8982" fill="none">
        <circle cx="183" cy="135" r="119" opacity=".2"/><circle cx="183" cy="135" r="106" opacity=".24" stroke-dasharray="2 6"/>
        <circle cx="183" cy="135" r="94" opacity=".22"/><path d="M60 135h23m201 0h23M183 10v18m0 212v18" opacity=".25"/>
        <path d="M95 52a120 120 0 0 1 53-31m110 209a120 120 0 0 0 35-43" opacity=".55" stroke-width="2"/>
      </g>
      <circle cx="183" cy="135" r="77" fill="#181817" fill-opacity=".94" stroke="#363532" stroke-width="8"/>
      <circle cx="183" cy="135" r="77" pathLength="100" fill="none" stroke="url(#audit-ring)" stroke-width="8" stroke-dasharray="${pct} 100" stroke-linecap="round" transform="rotate(-90 183 135)"/>
      <circle cx="183" cy="135" r="64" fill="none" stroke="#9e9b94" opacity=".16"/>
      <g fill="#c9c6be" opacity=".58"><circle cx="65" cy="135" r="3"/><circle cx="303" cy="135" r="3"/><circle cx="183" cy="17" r="2.5"/><circle cx="183" cy="254" r="2.5"/></g>
      <text x="183" y="141" text-anchor="middle" class="ring-number">${pct}<tspan class="ring-percent">%</tspan></text>
      <text x="183" y="164" text-anchor="middle" class="ring-label">LOGRO 360°</text>
    </svg>
  </div>`;
}

export function grafanaSparklineSvg(values, color = '#49c5b6', unit = '', maxFixed = null) {
  const pts = values.length >= 2 ? values : [values[0] || 0, values[0] || 0];
  const min = Math.min(...pts, 0);
  const max = maxFixed !== null ? maxFixed : Math.max(...pts, 1) * 1.15;
  const span = max - min || 1;
  const w = 420, h = 110, pad = 10;
  const coords = pts.map((val, i) => {
    const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = h - pad - ((val - min) / span) * (h - pad * 2);
    return [x.toFixed(1), y.toFixed(1)];
  });
  const poly = coords.map((c) => c.join(',')).join(' ');
  const area = `${coords[0][0]},${h - pad} ${poly} ${coords[coords.length - 1][0]},${h - pad}`;
  const last = pts[pts.length - 1];
  return `<svg class="grafana-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <line x1="${pad}" y1="${pad}" x2="${w - pad}" y2="${pad}" stroke="#2f2f2b" stroke-dasharray="3 3" />
    <line x1="${pad}" y1="${h / 2}" x2="${w - pad}" y2="${h / 2}" stroke="#2f2f2b" stroke-dasharray="3 3" />
    <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#2f2f2b" />
    <polygon points="${area}" fill="${color}" fill-opacity="0.14" />
    <polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
    <circle cx="${coords[coords.length - 1][0]}" cy="${coords[coords.length - 1][1]}" r="4" fill="${color}" />
    <text x="${w - pad}" y="22" text-anchor="end" fill="#eceae4" font-size="12" font-family="JetBrains Mono, monospace" font-weight="700">${fmt(last)}${esc(unit)}</text>
  </svg>`;
}

export function tablaSqlResult(cols, rows) {
  if (!rows.length) return '<p class="muted">Sin filas: no se detectaron incumplimientos.</p>';
  const isNum = (c) => rows.every((r) => r[c] === null || (!isNaN(Number(r[c])) && typeof r[c] !== 'boolean')) && !/ruc|motivo|tipo|anomalia|origen|codigo/i.test(c);
  return `<div class="table-scroll" style="margin-top:12px"><table>
    <thead><tr>${cols.map((c) => `<th class="${isNum(c) ? 'right' : ''}">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${cols.map((c) => {
      const val = r[c];
      if (val !== null && isNum(c)) return `<td class="num">${/monto|total|soles|umbral/i.test(c) ? fmt(val) : (Number.isInteger(Number(val)) ? int(val) : fmt(val))}</td>`;
      return `<td>${esc(val === null ? '—' : /^\d{4}-\d{2}-\d{2}T/.test(String(val)) ? String(val).slice(0, 10) : val)}</td>`;
    }).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

let toastTimer = null;
export function toast(msg, tipo = 'good') {
  const el = $('#toast');
  if (!el) return;
  $('#toast-ico').className = `icon-tile tone-${tipo === 'err' ? 'bad' : 'good'}`;
  $('#toast-ico').innerHTML = ico(tipo === 'err' ? 'alert' : 'check', 15);
  $('#toast-txt').textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
}

export function abrirModal(html, wide = false) {
  const dlg = $('#dlg-generic');
  dlg.classList.toggle('modal-wide', wide);
  $('#dlg-generic-body').innerHTML = html;
  if (!dlg.open) dlg.showModal();
}

export function cerrarModal() {
  const dlg = $('#dlg-generic');
  if (dlg?.open) dlg.close();
}
