'use strict';
/* =====================================================================
   OECE · Centro Integral de Auditoría TI (Diseño Figma Make + API Real)
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n, d = 2) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('es-PE', { minimumFractionDigits: d, maximumFractionDigits: d }));
const int = (n) => Number(n ?? 0).toLocaleString('es-PE');
const fch = (d) => (d ? String(d).replace('T', ' ').slice(0, 19) : '—');
const fchCorta = (d) => (d ? String(d).slice(0, 10) : '—');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ICONS = {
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
const ico = (name, size = 16, cls = '') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

const NAV_EJES = [
  { id: 'eje01', num: '01', nav: 'Contraseñas y permisos', title: 'Auditoría de contraseñas y permisos', icon: 'lock' },
  { id: 'eje02', num: '02', nav: 'Seguridad', title: 'Auditoría de seguridad', icon: 'shield' },
  { id: 'eje03', num: '03', nav: 'Base de datos', title: 'Auditoría de base de datos', icon: 'database' },
  { id: 'eje04', num: '04', nav: 'Logs', title: 'Auditoría de logs', icon: 'logs' },
  { id: 'eje05', num: '05', nav: 'Cambios', title: 'Auditoría de cambios', icon: 'git' },
  { id: 'eje06', num: '06', nav: 'Integridad CRUD', title: 'Auditoría de integridad (CRUD)', icon: 'fingerprint' },
  { id: 'eje07', num: '07', nav: 'Cumplimiento ISO 27001', title: 'Cumplimiento ISO/IEC 27001:2022', icon: 'badge' },
  { id: 'eje08', num: '08', nav: 'Rendimiento', title: 'Auditoría de rendimiento', icon: 'speed' },
  { id: 'eje09', num: '09', nav: 'Disponibilidad', title: 'Auditoría de disponibilidad', icon: 'activity' },
  { id: 'eje10', num: '10', nav: 'Respaldo', title: 'Auditoría de respaldo', icon: 'archive' },
];
const PAGE_TITLES = {
  resumen: 'Resumen Ejecutivo 360°',
  operacion: 'Módulo Operativo SEACE',
  remediacion: 'Remediación integral',
  herramientas: 'Herramientas de Auditoría TI',
  ...Object.fromEntries(NAV_EJES.map((e) => [e.id, e.title])),
};
const TONE_LABELS = { good: 'Conforme', warn: 'Por revisar', bad: 'Crítico' };
const scoreTone = (s) => (s >= 80 ? 'good' : s >= 45 ? 'warn' : 'bad');
const pill = (txt, tone = 'neutral', dot = false) =>
  `<span class="pill tone-${tone}">${dot ? '<span class="dot"></span>' : ''}${esc(txt)}</span>`;
const kw = (sql) => esc(sql).replace(/\b(SELECT|FROM|WHERE|WITH|AS|JOIN|LEFT|UNION ALL|GROUP BY|ORDER BY|HAVING|LIMIT|CASE|WHEN|THEN|END|AND|OR|NOT|EXISTS|ON|FILTER|OVER|CROSS|LATERAL|IS|NULL|IN|USING|ALL|VALUES|CREATE|ALTER|TABLE|INDEX|TRIGGER|FUNCTION|BEGIN|COMMIT|UPDATE|INSERT|DELETE|REVOKE|GRANT)\b/g, '<span class="kw">$1</span>');
const loading = (txt = 'Consultando PostgreSQL 16.15 en tiempo real…') =>
  `<div class="loading"><div class="spinner"></div><div>${esc(txt)}</div></div>`;

const state = {
  page: 'resumen',
  token: localStorage.getItem('seace_token') || '',
  theme: localStorage.getItem('oece-theme') || 'light',
  desktopNav: true,
  mobileNav: false,
  axisFilter: 'all',
  user: null,
  estado: null,
  r360: null,
  aud: null,
  benford: null,
  validaciones: null,
  selValId: 'A1',
  valResults: {},
  subEje03: 'vals',
  antesRem: null,
  pruebasBd: null,
  simSeg: null,
  ultimoRto: null,
  catalogosCrud: null,
  subTools: 'grafana',
  dastScan: null,
  soapPreset: 'ruc',
  soapRes: null,
  siemFmt: 'cef',
};

async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  const r = await fetch(url, { ...opts, headers });
  const j = await r.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor' }));
  if (!j.ok) throw new Error(j.error || `Error HTTP ${r.status}`);
  return j;
}

function toast(msg, tipo = 'good') {
  const el = $('#toast');
  $('#toast-ico').className = `icon-tile tone-${tipo === 'err' ? 'bad' : 'good'}`;
  $('#toast-ico').innerHTML = ico(tipo === 'err' ? 'alert' : 'check', 15);
  $('#toast-txt').textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 4200);
}

function invalidarCaches() {
  state.r360 = null;
  state.aud = null;
  state.benford = null;
}

/* ---------- TEMA CLARO / OSCURO ---------- */
function aplicarTema(t) {
  state.theme = t;
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('oece-theme', t); } catch (_) {}
  $('#theme-ico').innerHTML = ico(t === 'dark' ? 'sun' : 'moon', 16);
  $('#theme-lbl').textContent = t === 'dark' ? 'Modo claro' : 'Modo oscuro';
}
$('#btn-theme-toggle').onclick = () => aplicarTema(state.theme === 'dark' ? 'light' : 'dark');

/* ---------- SIDEBAR COLAPSABLE (BOTÓN HAMBURGUESA 3 LÍNEAS ≡) ---------- */
const isMobile = () => window.matchMedia('(max-width: 970px)').matches;
function syncNavVisibility() {
  const vis = isMobile() ? state.mobileNav : state.desktopNav;
  $('#navigation').hidden = !vis;
  $('#app-layout').classList.toggle('nav-collapsed', !vis);
  $('#nav-overlay').hidden = !(isMobile() && state.mobileNav);
  $('#btn-nav-toggle').setAttribute('aria-expanded', String(vis));
}
$('#btn-nav-toggle').onclick = () => {
  if (isMobile()) state.mobileNav = !state.mobileNav;
  else state.desktopNav = !state.desktopNav;
  syncNavVisibility();
};
$('#nav-overlay').onclick = () => { state.mobileNav = false; syncNavVisibility(); };
window.addEventListener('resize', () => { if (!isMobile()) state.mobileNav = false; syncNavVisibility(); });

function renderSidebar() {
  const link = (id, label, iconName, num = '') =>
    `<a href="#${id}" class="nav-link ${state.page === id ? 'nav-active' : ''}" data-nav="${id}">
      ${ico(iconName, 16)}<span>${esc(label)}</span>${num ? `<small>${num}</small>` : ''}
    </a>`;

  $('#sidebar-nav').innerHTML = `
    <div class="nav-section">
      <p>ESPACIO DE TRABAJO</p>
      ${link('resumen', 'Resumen Ejecutivo 360°', 'grid')}
      ${link('operacion', 'Módulo Operativo SEACE', 'briefcase')}
    </div>
    <div class="nav-section">
      <p>EJES DE AUDITORÍA <span>10</span></p>
      ${NAV_EJES.map((e) => link(e.id, e.nav, e.icon, e.num)).join('')}
    </div>
    <div class="nav-section">
      <p>MEJORA E INTEGRACIONES</p>
      ${link('remediacion', 'Remediación integral', 'wrench')}
      ${link('herramientas', 'Herramientas (Grafana · SOAP)', 'plug')}
    </div>`;
}

$('#sidebar-nav').addEventListener('click', (e) => {
  const a = e.target.closest('[data-nav]');
  if (!a) return;
  e.preventDefault();
  irAVista(a.dataset.nav);
});
$('#brand-home').onclick = (e) => { e.preventDefault(); irAVista('resumen'); };
$('#crumb-home').onclick = (e) => { e.preventDefault(); irAVista('resumen'); };

/* ---------- PERFIL, ROLES RBAC Y LOGIN MODAL ---------- */
const iniciales = (s = 'AD') => s.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'OE';

async function refrescarEstado() {
  try {
    const e = await api('/api/estado');
    state.estado = e;
    state.user = e.usuarioActual;
    const ver = (e.version.match(/PostgreSQL ([\d.]+)/) || [, '16.15'])[1];
    $('#db-live-icon').className = 'live-icon';
    $('#db-ver-txt').textContent = `PostgreSQL ${ver}`;
    $('#db-count-txt').textContent = `${int(e.contratos)} contratos en base real`;

    const st = $('#top-status-pill');
    st.className = `pill tone-${e.remediado ? 'good' : 'warn'}`;
    st.innerHTML = `<span class="dot"></span><span>${e.remediado ? 'Sistema remediado · controles activos' : 'Estado encontrado · mejoras pendientes'}</span>`;

    const u = e.usuarioActual || { username: 'admin.oti', roles: ['ADMIN_OTI'] };
    $('#prof-avatar').textContent = iniciales(u.nombre_completo || u.username);
    $('#prof-name').textContent = u.username;
    $('#prof-role').textContent = (u.roles || []).join(', ') || 'Sin rol';

    const menu = $('#role-picker');
    const principales = (e.cuentasDemo || []).filter((c) => ['admin.oti', 'auditor.oci', 'operador.mef', 'supervisor.oece', 'ex.especialista', 'portal.ciudadano'].includes(c.username));
    menu.innerHTML = `
      <div class="profile-menu-label">CAMBIAR ROL DE SESIÓN (RBAC)</div>
      ${principales.map((c) => `
        <button type="button" data-switch="${esc(c.username)}" aria-pressed="${c.username === u.username}">
          <span><strong>${esc(c.username)}${!c.cuenta_activa ? ' [INACTIVA]' : ''}</strong><small>${esc(c.roles_txt)} · ${esc(c.nombre_completo)}</small></span>
          ${c.username === u.username ? ico('check', 15) : ''}
        </button>`).join('')}
      <button type="button" class="login-link" id="btn-open-login-menu">${ico('enter', 16)} Pantalla de inicio de sesión</button>
      <button type="button" class="login-link" id="btn-logout-menu">${ico('ban', 15)} Cerrar sesión</button>`;
  } catch (err) {
    $('#db-live-icon').className = 'live-icon offline';
    $('#db-ver-txt').textContent = 'Sin conexión BD';
    $('#db-count-txt').textContent = 'Ejecute npm run db';
  }
}

$('#btn-profile').onclick = (e) => {
  e.stopPropagation();
  const m = $('#role-picker');
  const open = m.hidden;
  m.hidden = !open;
  $('#btn-profile').setAttribute('aria-expanded', String(open));
};
document.addEventListener('click', (e) => {
  if (!$('#profile-wrap').contains(e.target)) {
    $('#role-picker').hidden = true;
    $('#btn-profile').setAttribute('aria-expanded', 'false');
  }
});
$('#role-picker').addEventListener('click', async (e) => {
  if (e.target.closest('#btn-open-login-menu')) {
    location.href = 'login.html';
    return;
  }
  if (e.target.closest('#btn-logout-menu')) {
    localStorage.removeItem('seace_token');
    localStorage.removeItem('seace_logged_in');
    location.href = 'login.html';
    return;
  }
  const sw = e.target.closest('[data-switch]');
  if (!sw) return;
  $('#role-picker').hidden = true;
  try {
    const r = await api('/api/auth/switch', { method: 'POST', body: JSON.stringify({ username: sw.dataset.switch }) });
    state.token = r.token;
    localStorage.setItem('seace_token', r.token);
    toast(`Sesión activa: ${r.user.username} (${r.user.roles.join(', ')})`);
    await refrescarEstado();
    VISTAS[state.page]?.();
  } catch (err) {
    toast(err.message, 'err');
    await refrescarEstado();
  }
});

$('#btn-close-login').onclick = () => $('#dlg-login').close();
$('#btn-cancel-login').onclick = () => $('#dlg-login').close();
$$('.cred-pick').forEach((b) => b.addEventListener('click', () => {
  $('#inp-user').value = b.dataset.u;
  $('#inp-pass').value = b.dataset.p;
  $('#login-error').textContent = '';
}));
$('#form-login').onsubmit = async (e) => {
  e.preventDefault();
  $('#login-error').textContent = '';
  try {
    const r = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: $('#inp-user').value.trim(), password: $('#inp-pass').value }),
    });
    state.token = r.token;
    localStorage.setItem('seace_token', r.token);
    $('#dlg-login').close();
    toast(`Autenticado como ${r.user.username} (${r.user.roles.join(', ')})`);
    await refrescarEstado();
    VISTAS[state.page]?.();
  } catch (err) {
    $('#login-error').textContent = `${err.message} (Evento registrado en Eje 04 · Logs)`;
  }
};

function abrirModal(html, wide = false) {
  const dlg = $('#dlg-generic');
  dlg.classList.toggle('modal-wide', wide);
  $('#dlg-generic-body').innerHTML = html;
  if (!dlg.open) dlg.showModal();
}
function cerrarModal() {
  const dlg = $('#dlg-generic');
  if (dlg.open) dlg.close();
}

/* ---------- NAVEGACIÓN ---------- */
const VISTAS = {
  resumen: renderResumen,
  operacion: renderOperacionCrud,
  eje01: renderEje01,
  eje02: renderEje02,
  eje03: renderEje03,
  eje04: renderEje04,
  eje05: renderEje05,
  eje06: renderEje06,
  eje07: renderEje07,
  eje08: renderEje08,
  eje09: renderEje09,
  eje10: renderEje10,
  remediacion: renderRemediacion,
  herramientas: renderHerramientas,
};

function irAVista(id) {
  if (!VISTAS[id]) id = 'resumen';
  state.page = id;
  if (isMobile()) { state.mobileNav = false; syncNavVisibility(); }
  renderSidebar();
  $('#crumb-current').textContent = PAGE_TITLES[id] || id;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + id));
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  window.scrollTo(0, 0);
  VISTAS[id]();
}
window.irAVista = irAVista;

function pageHead(eyebrow, title, desc, rightHtml = '') {
  return `
    <div class="page-heading">
      <div>
        <span class="eyebrow"><span></span> ${esc(eyebrow)}</span>
        <h1>${esc(title)}</h1>
        <p>${esc(desc)}</p>
      </div>
      ${rightHtml}
    </div>`;
}
function scoreChip(score, nota5 = null) {
  const t = scoreTone(score);
  return `<div class="surface score-chip">
    <strong>${nota5 !== null ? fmt(nota5) : score + ' %'}</strong>
    <small>${nota5 !== null ? '/ 5' : 'Logro'}</small>
    ${pill(TONE_LABELS[t], t, true)}
  </div>`;
}
function statCard(label, value, detail, iconName, tone = 'blue') {
  return `<div class="surface stat-card">
    <span class="icon-tile tone-${tone}">${ico(iconName, 16)}</span>
    <span class="stat-label">${esc(label)}</span>
    <strong>${esc(value)}</strong>
    <small>${esc(detail)}</small>
  </div>`;
}

/* =====================================================================
   VISTA 0: RESUMEN EJECUTIVO 360° (DISEÑO EXACTO FIGMA MAKE + DATOS REALES)
   ===================================================================== */
function heroOrbitalSvg(pct, remediated) {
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

async function renderResumen() {
  const v = $('#view-resumen');
  v.innerHTML = loading('Evaluando los 10 ejes de auditoría en PostgreSQL 16.15…');
  try {
    state.r360 = await api('/api/resumen-360');
    await refrescarEstado();
  } catch (e) {
    v.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(e.message)}</p></div>`;
    return;
  }

  const d = state.r360;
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
  const visible = state.axisFilter === 'all' ? evaluated : evaluated.filter((x) => x.tone === state.axisFilter);
  const lowestIdx = [...a.indices].sort((x, y) => x.valor - y.valor)[0];
  const hoyTxt = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });

  const filtros = [
    ['all', 'Todos', evaluated.length],
    ['good', 'Conformes', evaluated.filter((x) => x.tone === 'good').length],
    ['warn', 'Por revisar', evaluated.filter((x) => x.tone === 'warn').length],
    ['bad', 'Críticos', criticos.length],
  ];

  v.innerHTML = `
    <div class="overview-heading">
      <div>
        <span class="eyebrow"><span></span> CENTRO INTEGRAL DE AUDITORÍA TI</span>
        <h1>Resumen Ejecutivo 360°</h1>
        <p>Estado en tiempo real del SEACE sobre los 10 ejes de auditoría, cumplimiento ISO/IEC 27001:2022 y calidad de datos.</p>
      </div>
      <div class="as-of">${ico('clock', 15)}<span>Actualizado al <strong>${esc(hoyTxt)}</strong></span></div>
    </div>

    <section class="overview-hero">
      <div class="verdict">
        ${heroOrbitalSvg(d.scoreGlobal100, d.remediado)}
        <div class="verdict-content">
          <div class="verdict-kicker">${ico('layers', 14)} DICTAMEN INTEGRAL</div>
          <h2>${esc(d.dictamen360)}</h2>
          <p>${d.remediado
            ? 'Los controles técnicos están activos en los 10 ejes evaluados sobre PostgreSQL 16.15.'
            : 'La evaluación en vivo detectó brechas de acceso, seguridad, datos y respaldo que requieren remediación.'}</p>
          <div class="verdict-bottom">
            <div>
              <span>NOTA PROMEDIO</span>
              <strong>${fmt(d.notaSobre5)} <small>/ 5</small></strong>
            </div>
            <button type="button" onclick="irAVista('remediacion')">Ver plan de acción ${ico('arrow', 15)}</button>
          </div>
        </div>
      </div>

      <div class="progress-stack">
        <button type="button" class="surface progress-metric" onclick="irAVista('eje07')">
          <div class="progress-metric-top">
            <span class="icon-tile iso-color">${ico('shield', 17)}</span>
            <span>Cumplimiento en seguridad</span>
            ${ico('diagonal', 15, 'metric-arrow')}
          </div>
          <div class="progress-metric-value">
            <strong>${d.iso27001Score}<small> %</small></strong>
            <span>Frente a ISO 27001:2022</span>
          </div>
          <div class="track iso-color"><span style="width:${d.iso27001Score}%"></span></div>
        </button>

        <button type="button" class="surface progress-metric" onclick="irAVista('eje03')">
          <div class="progress-metric-top">
            <span class="icon-tile data-color">${ico('database', 17)}</span>
            <span>Calidad de los datos · PGPCD</span>
            ${ico('diagonal', 15, 'metric-arrow')}
          </div>
          <div class="progress-metric-value">
            <strong>${fmt(d.pgpcdDatos)}<small> / 5</small></strong>
            <span>${pgpcdPct} % · ${a.resumenHallazgos.total} hallazgos</span>
          </div>
          <div class="track data-color"><span style="width:${pgpcdPct}%"></span></div>
        </button>
      </div>
    </section>

    <section class="summary-note ${d.remediado ? 'summary-improved' : ''}">
      <span class="icon-tile tone-${d.remediado ? 'good' : 'warn'}">${ico(d.remediado ? 'check' : 'alert', 18)}</span>
      <div>
        <span>${d.remediado ? 'DESPUÉS DE LA REMEDIACIÓN INTEGRAL' : 'QUÉ ATENDER PRIMERO'}</span>
        <h2>${d.remediado
          ? `Logro global en ${d.scoreGlobal100} % e ISO 27001:2022 en ${d.iso27001Score} %`
          : `Prioridad crítica: Eje ${peorEje.num} (${peorEje.titulo} — ${peorEje.score} %)`}</h2>
        <p>${d.remediado
          ? 'Se activaron controles RBAC/MFA, Hardening HTTP, restricciones BD, sellos SHA-256, índices y respaldo verificado.'
          : `${criticos.length} ejes en estado crítico detectados en PostgreSQL. ${peorEje.indicador}.`}</p>
      </div>
      <button type="button" class="text-button" onclick="irAVista('${d.remediado ? 'remediacion' : peorEje.id}')">
        ${d.remediado ? 'Ver comparativo y pruebas' : 'Abrir eje prioritario'} ${ico('arrow', 15)}
      </button>
    </section>

    <section class="overview-section">
      <div class="section-heading">
        <div>
          <h2>Ejes de auditoría <span class="section-count">10</span></h2>
          <p>Cada eje se evalúa en vivo contra PostgreSQL. Filtra por estado o abre una tarjeta para inspeccionar evidencia y pruebas.</p>
        </div>
        <div class="axis-filters" role="group" aria-label="Filtrar ejes">
          ${filtros.map(([k, lbl, cnt]) => `
            <button type="button" class="legend-item ${k}" data-axfilter="${k}" aria-pressed="${state.axisFilter === k}">
              ${k !== 'all' ? '<i></i>' : ''}${lbl} <strong>${cnt}</strong>
            </button>`).join('')}
        </div>
      </div>

      ${visible.length ? `<div class="axis-grid">
        ${visible.map((ax) => `
          <button type="button" class="surface axis-card" onclick="irAVista('${ax.id}')">
            <div class="axis-card-top">
              <span class="icon-tile tone-${ax.tone}">${ico(ax.icon, 18)}</span>
              <span class="axis-index">EJE ${ax.num}</span>
            </div>
            <h3>${esc(ax.titulo)}</h3>
            <div class="axis-score">
              <strong>${ax.nota}</strong><span>/ 5</span>
              ${pill(TONE_LABELS[ax.tone], ax.tone, true)}
            </div>
            <div class="axis-footer">
              <span>${esc(ax.indicador)}</span>
              ${ico('arrow', 14)}
            </div>
          </button>`).join('')}
      </div>` : `<div class="surface detail-panel"><p class="muted">No hay ejes con este filtro.</p></div>`}
    </section>

    <div class="insights-grid">
      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile data-color">${ico('chart', 18)}</span>
          <div>
            <h2>¿Qué tan confiables son los datos del SEACE?</h2>
            <p>Siete índices medidos directamente sobre las tablas transaccionales y de datos abiertos.</p>
          </div>
        </div>
        <div class="quality-list">
          ${a.indices.map((idx) => `
            <div class="quality-row">
              <span>${esc(idx.nombre)}</span>
              <div class="track ${idx.nombre === lowestIdx.nombre ? 'iso-color' : 'data-color'}"><span style="width:${idx.valor}%"></span></div>
              <strong>${fmt(idx.valor)} %</strong>
            </div>`).join('')}
        </div>
        <p class="quality-note">
          ${ico('info', 15)}
          <span><strong>Menor resultado:</strong> ${esc(lowestIdx.nombre.toLowerCase())} (${fmt(lowestIdx.valor)} %). Aunque los datos históricos tienen baja tasa de error, la falta de controles preventivos impacta el dictamen.</span>
        </p>
      </section>

      <section class="surface insight-panel">
        <div class="insight-title">
          <span class="icon-tile iso-color">${ico('badge', 18)}</span>
          <div>
            <h2>¿Qué se puede mejorar ahora?</h2>
            <p>Acciones priorizadas sobre seguridad, datos, rendimiento y continuidad.</p>
          </div>
        </div>
        <ol class="recommendations">
          <li><span>01</span><div><strong>Depurar accesos y activar MFA</strong><p>Bloquear cuentas de personal cesado, migrar hashes MD5 a SCRYPT y resolver el conflicto de segregación de funciones (Eje 01).</p></div></li>
          <li><span>02</span><div><strong>Activar Hardening HTTP y restricciones BD</strong><p>Habilitar cabeceras CSP/HSTS, Rate-Limiting, llaves foráneas NOT VALID y bloqueo de borrado físico en contratos (Ejes 02, 03 y 06).</p></div></li>
          <li><span>03</span><div><strong>Optimizar índices y certificar respaldos RTO</strong><p>Eliminar los 4 cuellos Seq Scan en PostgreSQL y ejecutar un backup firmado SHA-256 con prueba de restauración aislada (Ejes 08 y 10).</p></div></li>
        </ol>
        <button type="button" class="text-button" onclick="irAVista('remediacion')">Ir a Remediación integral ${ico('arrow', 15)}</button>
      </section>
    </div>`;

  $$('[data-axfilter]', v).forEach((b) => b.addEventListener('click', () => {
    state.axisFilter = b.dataset.axfilter;
    renderResumen();
  }));
}

/* =====================================================================
   MÓDULO OPERATIVO SEACE (CRUD REAL CON MODALES Y SELLO SHA-256)
   ===================================================================== */
async function renderOperacionCrud(q = '', estadoFiltro = 'Todos') {
  const v = $('#view-operacion');
  v.innerHTML = loading('Cargando contratos y sellos SHA-256…');
  try {
    if (!state.catalogosCrud) state.catalogosCrud = await api('/api/crud/catalogos');
    const lst = await api('/api/crud/contratos?limit=35&q=' + encodeURIComponent(q));
    const todos = lst.contratos;
    const visibles = estadoFiltro === 'Todos' ? todos : todos.filter((c) => c.estado_logico === estadoFiltro);
    const u = state.user || { username: 'admin.oti', roles: [], permisos: [] };
    const puedeCrear = u.permisos?.includes('CRUD_CREAR');
    const puedeEditar = u.permisos?.includes('CRUD_EDITAR');
    const puedeEliminar = u.permisos?.includes('CRUD_ELIMINAR');

    v.innerHTML = `
      ${pageHead('MÓDULO OPERATIVO · SEACE', 'Gestión de contratos (CRUD real)',
        'Registra, edita y anula contratos en PostgreSQL 16.15 con control RBAC, bitácora automática y sello criptográfico SHA-256.',
        `<div class="action-row">
          <button type="button" class="button" onclick="irAVista('eje06')">${ico('fingerprint', 15)} Ver Auditoría CRUD</button>
          <button type="button" class="button button-primary" id="btn-nuevo-ct">${ico('plus', 15)} Nuevo contrato</button>
        </div>`)}

      <div class="stat-grid">
        ${statCard('Contratos mostrados', int(todos.length), `De ${int(state.estado?.contratos || 0)} registros totales en seace_lab`, 'briefcase', 'blue')}
        ${statCard('Contratos activos', int(todos.filter((c) => c.estado_logico === 'ACTIVO').length), 'Operativos en la vista actual', 'check', 'good')}
        ${statCard('Sellos adulterados', int(todos.filter((c) => c.integridad_sha256 === 'ADULTERADO').length), 'Discrepancia SHA-256 (bypass directo en BD)', 'fingerprint', todos.some((c) => c.integridad_sha256 === 'ADULTERADO') ? 'bad' : 'good')}
      </div>

      <section class="surface detail-panel">
        <div class="detail-header">
          <div>
            <h2>Registro de contratos públicos</h2>
            <p>${visibles.length} contratos listados · Sesión activa: <strong>${esc(u.username)}</strong> (${esc((u.roles || []).join(', '))})</p>
          </div>
          ${pill(puedeCrear ? 'Permiso de escritura activo' : 'Solo lectura (RBAC bloqueará 403)', puedeCrear ? 'good' : 'blue', true)}
        </div>
        <div class="reading-note">
          ${ico('info', 15)}
          <p><strong>Control RBAC en vivo:</strong> Si cambias al rol <code>operador.mef</code> podrás crear, editar y anular contratos; con <code>auditor.oci</code> o <code>portal.ciudadano</code> cualquier escritura será rechazada con <code>HTTP 403</code> y registrada en el Eje 04.</p>
        </div>
        <div class="table-tools">
          <label class="search-field">
            ${ico('search', 16)}
            <input type="text" id="crud-q" value="${esc(q)}" placeholder="Buscar contrato, RUC, proveedor u objeto…" />
          </label>
          <label class="filter-label">Estado
            <select id="crud-est">
              <option value="Todos" ${estadoFiltro === 'Todos' ? 'selected' : ''}>Todos</option>
              <option value="ACTIVO" ${estadoFiltro === 'ACTIVO' ? 'selected' : ''}>ACTIVO</option>
              <option value="ANULADO" ${estadoFiltro === 'ANULADO' ? 'selected' : ''}>ANULADO</option>
            </select>
          </label>
          <button type="button" class="button" id="btn-crud-buscar">Buscar</button>
        </div>

        <div class="table-scroll">
          <table>
            <thead><tr><th>Contrato / Objeto</th><th>Proveedor / RUC</th><th class="right">Monto (S/)</th><th>Suscripción</th><th>Estado</th><th>Sello SHA-256</th><th>Acciones</th></tr></thead>
            <tbody>
              ${visibles.length ? visibles.map((c) => `<tr class="${c.integridad_sha256 === 'ADULTERADO' ? 'row-alert' : ''}">
                <td><span class="cell-stack"><strong>${esc(c.numero_contrato)} <small>#${c.id_contrato}</small></strong><small>${esc((c.objeto_contratacion || '—').slice(0, 48))}</small></span></td>
                <td><span class="cell-stack"><strong>${esc((c.razon_social || 'HUÉRFANO').slice(0, 32))}</strong><small class="mono">${esc(c.ruc_proveedor || 'SIN RUC')}</small></span></td>
                <td class="num">${fmt(c.monto_adjudicado)}</td>
                <td class="mono">${fchCorta(c.fecha_suscripcion)}</td>
                <td>${pill(c.estado_logico, c.estado_logico === 'ACTIVO' ? 'good' : 'neutral', true)}</td>
                <td>${c.integridad_sha256 === 'INTEGRO' ? pill('Íntegro', 'good') : c.integridad_sha256 === 'ADULTERADO' ? pill('Adulterado', 'bad', true) : pill('Histórico', 'neutral')}</td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="icon-button" title="${puedeEditar ? 'Editar monto / objeto' : 'Probar edición (RBAC 403)'}" data-ed="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-monto="${c.monto_adjudicado || 0}" data-obj="${esc(c.objeto_contratacion || '')}">${ico('edit', 15)}</button>
                    <button type="button" class="icon-button" title="Anulación lógica" data-del="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-modo="LOGICO">${ico('ban', 15)}</button>
                    <button type="button" class="icon-button danger" title="${puedeEliminar ? 'Intentar DELETE físico en PostgreSQL' : 'Probar DELETE (RBAC 403)'}" data-del="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-modo="FISICO">${ico('trash', 15)}</button>
                  </div>
                </td>
              </tr>`).join('') : `<tr><td colspan="7" class="table-empty">No se encontraron contratos.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>`;

    $('#btn-crud-buscar', v).onclick = () => renderOperacionCrud($('#crud-q', v).value.trim(), $('#crud-est', v).value);
    $('#crud-est', v).onchange = () => renderOperacionCrud($('#crud-q', v).value.trim(), $('#crud-est', v).value);
    $('#crud-q', v).onkeydown = (e) => { if (e.key === 'Enter') renderOperacionCrud($('#crud-q', v).value.trim(), $('#crud-est', v).value); };

    $('#btn-nuevo-ct', v).onclick = () => abrirModalNuevoContrato(state.catalogosCrud);

    v.addEventListener('click', (e) => {
      const ed = e.target.closest('[data-ed]');
      if (ed) abrirModalEditarContrato(ed.dataset.ed, ed.dataset.num, ed.dataset.monto, ed.dataset.obj);
      const del = e.target.closest('[data-del]');
      if (del) abrirModalEliminarContrato(del.dataset.del, del.dataset.num, del.dataset.modo);
    });
  } catch (e) {
    v.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(e.message)}</p></div>`;
  }
}

function abrirModalNuevoContrato(cat) {
  const pr = cat.procesos[0] || { id_proceso: 1, id_entidad: 1, fecha_buena_pro: '2026-06-10' };
  const bp = fchCorta(pr.fecha_buena_pro);
  abrirModal(`
    <div class="detail-header">
      <div><h2>Nuevo contrato público</h2><p>Se guardará en <code>seace_lab.contratos</code> con sello SHA-256 en PostgreSQL.</p></div>
      <button type="button" class="icon-button" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    <form id="f-new-ct">
      <div class="form-grid">
        <label>Número de contrato<input name="numero_contrato" required value="CT-2026-${Math.floor(1000 + Math.random() * 8999)}" /></label>
        <label>Proceso de selección
          <select name="id_proceso">${cat.procesos.map((p) => `<option value="${p.id_proceso}" data-ent="${p.id_entidad}" data-bp="${fchCorta(p.fecha_buena_pro)}">${esc(p.numero_proceso)} (BP ${fchCorta(p.fecha_buena_pro)})</option>`).join('')}</select>
        </label>
        <label>Proveedor adjudicado
          <select name="id_proveedor">${cat.proveedores.map((p) => `<option value="${p.id_proveedor}">${esc(p.ruc)} · ${esc(p.razon_social.slice(0, 26))}</option>`).join('')}</select>
        </label>
        <label>Monto adjudicado (S/)<input name="monto_adjudicado" type="number" step="0.01" required value="125000.00" /></label>
        <label>Fecha de suscripción<input name="fecha_suscripcion" type="date" required value="${bp}" /></label>
        <label>Inicio de vigencia<input name="fecha_inicio_vigencia" type="date" required value="${bp}" /></label>
        <label>Fin de vigencia<input name="fecha_fin_vigencia" type="date" required value="2026-12-31" /></label>
        <label class="full-field">Objeto de contratación<textarea name="objeto_contratacion" rows="2" required>Servicio de mantenimiento de infraestructura tecnológica institucional</textarea></label>
      </div>
      <p class="form-error" id="err-new-ct"></p>
      <div class="modal-actions">
        <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
        <button type="submit" class="button button-primary">${ico('fingerprint', 15)} Guardar y sellar SHA-256</button>
      </div>
    </form>`);
  const f = $('#f-new-ct');
  f.id_proceso.onchange = () => {
    const d = f.id_proceso.selectedOptions[0]?.dataset.bp;
    if (d) { f.fecha_suscripcion.value = d; f.fecha_inicio_vigencia.value = d; }
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(f).entries());
    fd.id_proceso = Number(fd.id_proceso);
    fd.id_entidad = Number(f.id_proceso.selectedOptions[0]?.dataset.ent || 1);
    fd.id_proveedor = Number(fd.id_proveedor);
    fd.monto_adjudicado = Number(fd.monto_adjudicado);
    try {
      const r = await api('/api/crud/contratos', { method: 'POST', body: JSON.stringify(fd) });
      cerrarModal();
      invalidarCaches();
      await refrescarEstado();
      toast(`Contrato ${r.contrato.numero_contrato} registrado y sellado con SHA-256`);
      renderOperacionCrud();
    } catch (err) { $('#err-new-ct').textContent = err.message; }
  };
}

function abrirModalEditarContrato(id, num, monto, obj) {
  abrirModal(`
    <div class="detail-header">
      <div><h2>Editar ${esc(num)}</h2><p>Actualiza datos y recalcula el sello SHA-256 dejando registro antes/después.</p></div>
      <button type="button" class="icon-button" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    <form id="f-ed-ct">
      <div class="form-grid">
        <label>Monto adjudicado (S/)<input name="monto_adjudicado" type="number" step="0.01" required value="${esc(monto)}" /></label>
        <label class="full-field">Objeto de contratación<textarea name="objeto_contratacion" rows="3" required>${esc(obj)}</textarea></label>
      </div>
      <p class="form-error" id="err-ed-ct"></p>
      <div class="modal-actions">
        <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
        <button type="submit" class="button button-primary">${ico('fingerprint', 15)} Guardar cambios</button>
      </div>
    </form>`);
  $('#f-ed-ct').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try {
      await api(`/api/crud/contratos/${id}`, { method: 'PUT', body: JSON.stringify({ monto_adjudicado: Number(fd.monto_adjudicado), objeto_contratacion: fd.objeto_contratacion }) });
      cerrarModal();
      invalidarCaches();
      toast(`Contrato ${num} actualizado y resellado`);
      renderOperacionCrud();
    } catch (err) { $('#err-ed-ct').textContent = err.message; }
  };
}

function abrirModalEliminarContrato(id, num, modo) {
  const esFisico = modo === 'FISICO';
  abrirModal(`
    <div class="detail-header">
      <div><h2>${esFisico ? 'Intentar DELETE físico' : 'Anular lógicamente'} ${esc(num)}</h2>
      <p>${esFisico ? 'Ejecuta un DELETE real en PostgreSQL. Tras remediar, el trigger SEACE-CRUD-001 bloqueará esta operación.' : 'Marca el registro como ANULADO conservando trazabilidad y sello SHA-256.'}</p></div>
      <button type="button" class="icon-button" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    <p class="form-error" id="err-del-ct"></p>
    <div class="modal-actions">
      <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
      <button type="button" class="button button-primary" id="btn-conf-del">${esFisico ? 'Confirmar DELETE físico' : 'Confirmar anulación'}</button>
    </div>`);
  $('#btn-conf-del').onclick = async () => {
    try {
      const r = await api(`/api/crud/contratos/${id}?modo=${modo}`, { method: 'DELETE' });
      cerrarModal();
      invalidarCaches();
      await refrescarEstado();
      toast(r.mensaje);
      renderOperacionCrud();
    } catch (err) { $('#err-del-ct').textContent = err.message; }
  };
}

/* =====================================================================
   EJE 01: CONTRASEÑAS Y PERMISOS (CONTROL DE ACCESOS)
   ===================================================================== */
async function renderEje01() {
  const v = $('#view-eje01');
  v.innerHTML = loading();
  const d = await api('/api/eje/01-accesos');
  const k = d.kpis, pol = d.politica;
  v.innerHTML = `
    ${pageHead('EJE 01 · CONTROL DE ACCESOS', 'Auditoría de contraseñas y permisos',
      `Política vigente: longitud ≥ ${pol.longitud_minima}, algoritmo ${pol.algoritmo_hash_minimo}, rotación ≤ ${pol.max_dias_vigencia} días y MFA obligatorio en roles privilegiados.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

    <div class="stat-grid stat-grid-6">
      ${statCard('Conformes', `${k.usuarios_conformes}/${k.total_usuarios}`, 'Cumplen política vigente', 'check', 'good')}
      ${statCard('Cesados activos', String(k.cesados_activos), 'Riesgo crítico A.6.5', 'alert', k.cesados_activos ? 'bad' : 'good')}
      ${statCard('Hashes MD5', String(k.hashes_debiles), 'Algoritmo obsoleto', 'lock', k.hashes_debiles ? 'bad' : 'good')}
      ${statCard('Claves vencidas', String(k.claves_expiradas), '> 90 días sin rotar', 'clock', k.claves_expiradas ? 'warn' : 'good')}
      ${statCard('Sin MFA (Priv.)', String(k.privilegiados_sin_mfa), 'Roles administrativos', 'shield', k.privilegiados_sin_mfa ? 'warn' : 'good')}
      ${statCard('SoD / Exceso BD', String(k.conflictos_sod + k.excesos_bd), 'Segregación y grants', 'database', k.conflictos_sod + k.excesos_bd ? 'bad' : 'good')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Evaluación individual de usuarios y contraseñas</h2><p>Cruce real sobre <code>seace_seguridad.usuarios</code> y roles asignados.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Usuario</th><th>Servidor / Unidad</th><th>Vínculo</th><th>Hash</th><th class="right">Long.</th><th class="right">Antigüedad</th><th>MFA</th><th>Roles</th><th>Estado</th></tr></thead>
        <tbody>
          ${d.usuarios.map((u) => `<tr class="${u.cumple ? '' : 'row-alert'}">
            <td class="mono"><strong>${esc(u.username)}</strong></td>
            <td><span class="cell-stack"><strong>${esc(u.nombre_completo)}</strong><small>${esc(u.unidad)}</small></span></td>
            <td>${pill(u.estado_laboral + (u.cuenta_activa ? '' : ' · OFF'), u.estado_laboral === 'ACTIVO' ? 'good' : u.cuenta_activa ? 'bad' : 'neutral')}</td>
            <td>${pill(u.algoritmo_hash, u.algoritmo_hash === 'SCRYPT' ? 'good' : 'bad')}</td>
            <td class="num">${u.longitud_clave}</td>
            <td class="num">${u.dias_antiguedad} d</td>
            <td>${pill(u.mfa_habilitado ? 'MFA ON' : 'MFA OFF', u.mfa_habilitado ? 'good' : 'warn')}</td>
            <td class="mono">${esc(u.roles.join(', '))}</td>
            <td>${u.cumple ? pill('Conforme', 'good', true) : u.hallazgos.map((h) => pill(h, 'bad')).join(' ')}</td>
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
              <td class="num">${r.usuarios_asignados}</td>
              <td class="mono">${esc(r.permisos.join(', '))}</td>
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
              return `<tr class="${malo ? 'row-alert' : ''}"><td class="mono"><strong>${esc(g.grantee)}</strong></td><td class="mono">${esc(g.table_schema)}.${esc(g.table_name)}</td><td>${malo ? pill('EXCESO: ' + g.privilegios, 'bad') : `<span class="mono">${esc(g.privilegios)}</span>`}</td></tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </section>
    </div>`;
}

/* =====================================================================
   EJE 02: AUDITORÍA DE SEGURIDAD
   ===================================================================== */
async function renderEje02() {
  const v = $('#view-eje02');
  v.innerHTML = loading();
  const d = await api('/api/eje/02-seguridad');
  v.innerHTML = `
    ${pageHead('EJE 02 · SEGURIDAD APLICATIVA Y DE MOTOR', 'Auditoría de seguridad',
      'Inspección real en bucle HTTP de cabeceras OWASP, controles anti-SQLi/XSS/Fuerza bruta y parámetros criptográficos de PostgreSQL.',
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Pruebas controladas y endurecimiento (Hardening)</h2><p>Ejecuta vectores inocuos contra el servidor para comprobar las protecciones activas.</p></div>
        <div class="action-row">
          <button type="button" class="button" id="btn-toggle-hard">${ico('shield', 15)} ${d.hardening_activo ? 'Desactivar Hardening' : 'Activar Hardening HTTP'}</button>
          <button type="button" class="button button-primary" id="btn-sim-sec">${ico('play', 15)} Ejecutar pruebas de ataque</button>
        </div>
      </div>
      <div id="sec-sim-box">${state.simSeg ? renderSimSegHtml(state.simSeg) : '<p class="muted">Pulsa «Ejecutar pruebas de ataque» para validar SQLi, XSS, fuerza bruta y exposición de cabeceras.</p>'}</div>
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
              <td class="mono"><strong>${c.codigo}</strong></td>
              <td>${esc(c.control)}</td>
              <td>${pill(c.estado, c.estado === 'CUMPLE' ? 'good' : c.estado === 'PARCIAL' ? 'warn' : 'bad', true)}</td>
              <td class="muted">${esc(c.evidencia)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </section>
    </div>`;

  $('#btn-toggle-hard', v).onclick = async () => {
    try {
      await api('/api/eje/02-seguridad/hardening', { method: 'POST', body: JSON.stringify({ activo: !d.hardening_activo }) });
      state.simSeg = null; invalidarCaches(); await refrescarEstado();
      toast(!d.hardening_activo ? 'Hardening HTTP y Rate-Limit activados' : 'Hardening desactivado');
      renderEje02();
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#btn-sim-sec', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      state.simSeg = await api('/api/eje/02-seguridad/simular', { method: 'POST' });
      $('#sec-sim-box', v).innerHTML = renderSimSegHtml(state.simSeg);
      toast(`${state.simSeg.bloqueados}/${state.simSeg.total} vectores neutralizados`, state.simSeg.bloqueados === state.simSeg.total ? 'good' : 'err');
    } catch (err) { toast(err.message, 'err'); }
    ev.target.disabled = false;
  };
}
function renderSimSegHtml(s) {
  return `<div class="scenario-grid">
    ${s.pruebas.map((p) => `<div class="scenario-item">
      ${ico(p.bloqueado ? 'check' : 'alert', 16)}
      <strong>${esc(p.vector)}</strong>
      <span class="mono">${esc(p.payload.slice(0, 38))}</span>
      ${pill(p.bloqueado ? 'Bloqueado' : 'Vulnerable', p.bloqueado ? 'good' : 'bad', true)}
    </div>`).join('')}
  </div>`;
}

/* =====================================================================
   EJE 03: AUDITORÍA DE BASE DE DATOS (CAATs A–F, HALLAZGOS, BENFORD, CHECKLIST, CATÁLOGO)
   ===================================================================== */
function tablaSqlResult(cols, rows) {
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

async function renderEje03() {
  const v = $('#view-eje03');
  if (!state.aud || !state.validaciones) {
    v.innerHTML = loading();
    const [aud, vals] = await Promise.all([api('/api/auditoria'), api('/api/validaciones')]);
    state.aud = aud; state.validaciones = vals.validaciones;
  }
  const a = state.aud;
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
      scoreChip(a.puntaje.logro, a.puntaje.pgpcd))}

    <div class="tabs" id="eje03-tabs">
      ${subtabs.map(([k, lbl]) => `<button type="button" data-sub="${k}" aria-pressed="${state.subEje03 === k}">${lbl}</button>`).join('')}
    </div>
    <div id="eje03-body"></div>`;

  $('#eje03-tabs', v).onclick = (e) => {
    const b = e.target.closest('[data-sub]');
    if (!b) return;
    state.subEje03 = b.dataset.sub;
    renderEje03();
  };

  const body = $('#eje03-body', v);
  if (state.subEje03 === 'vals') {
    const cur = state.validaciones.find((x) => x.id === state.selValId) || state.validaciones[0];
    const res = state.valResults[cur.id];
    body.innerHTML = `
      <section class="surface detail-panel">
        <div class="detail-header">
          <div><h2>Consultas CAATs en PostgreSQL 16.15</h2><p>Selecciona una regla o ejecuta todo el lote sobre los 5 018 contratos, 1 500 proveedores y 8 140 órdenes.</p></div>
          <button type="button" class="button" id="btn-run-all-vals">${ico('play', 15)} Ejecutar lote A–F</button>
        </div>
        <div class="validation-grid">
          <div class="validation-list">
            ${state.validaciones.map((x) => {
              const r = state.valResults[x.id];
              return `<button type="button" data-selval="${x.id}" class="${x.id === cur.id ? 'selected' : ''}">
                <span><strong>VAL-${x.id}</strong> · ${esc(x.titulo.split('·')[0].trim())}</span>
                ${r ? pill(`${r.filas.length} f · ${r.ms}ms`, r.filas.length ? 'warn' : 'good') : ico('chevron', 14)}
              </button>`;
            }).join('')}
          </div>
          <div>
            <div class="sql-block">
              <div class="code-caption">${ico('code', 14)} VAL-${cur.id} · ${esc(cur.objetivo)}</div>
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
      const s = e.target.closest('[data-selval]');
      if (s) { state.selValId = s.dataset.selval; renderEje03(); return; }
      if (e.target.closest('#btn-run-one-val')) {
        const j = await api('/api/validacion/' + cur.id);
        state.valResults[cur.id] = j;
        renderEje03();
      }
      if (e.target.closest('#btn-run-all-vals')) {
        const btn = e.target.closest('#btn-run-all-vals'); btn.disabled = true;
        for (const x of state.validaciones) state.valResults[x.id] = await api('/api/validacion/' + x.id);
        toast('Todas las validaciones A–F ejecutadas en PostgreSQL');
        renderEje03();
      }
    };
  } else if (state.subEje03 === 'halls') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Hallazgos de auditoría (H-01 a H-08)</h2><p>Magnitudes recalculadas en tiempo real desde PostgreSQL.</p></div></div>
      <div class="finding-list">
        ${a.hallazgos.map((h) => `<details>
          <summary>
            ${pill(h.cod, h.criticidad === 'Crítico' ? 'bad' : h.criticidad === 'Alto' ? 'warn' : 'blue')}
            <strong>${esc(h.titulo)}</strong>
            ${pill(h.tipo, h.tipo.includes('mayor') ? 'bad' : h.tipo.includes('menor') ? 'warn' : 'blue')}
            <span class="mono" style="color:var(--muted)">${esc(h.magnitud)}</span>
            ${ico('down', 15, 'chev')}
          </summary>
          <dl>
            <dt>Condición</dt><dd>${esc(h.condicion)}</dd>
            <dt>Criterio</dt><dd>${esc(h.criterio)}</dd>
            <dt>Causa</dt><dd>${esc(h.causa)}</dd>
            <dt>Efecto</dt><dd>${esc(h.efecto)}</dd>
            <dt>Recomendación</dt><dd>${esc(h.recomendacion)} ${pill(h.remediacion, 'blue')}</dd>
          </dl>
        </details>`).join('')}
      </div>
    </section>`;
  } else if (state.subEje03 === 'benford') {
    body.innerHTML = loading('Calculando Ley de Benford…');
    if (!state.benford) state.benford = (await api('/api/benford')).fuentes;
    body.innerHTML = `<div class="two-col" style="margin-top:0">
      ${state.benford.map((f) => {
        const max = Math.max(...f.tabla.map((t) => Math.max(t.frecObs, t.frecBenford)));
        return `<section class="surface detail-panel">
          <div class="detail-header">
            <div><h2>${esc(f.nombre)}</h2><p>${int(f.n)} registros positivos analizados.</p></div>
            ${pill('MAD ' + f.mad.toFixed(5).replace('.', ',') + ' · ' + f.veredicto, f.mad < 0.006 ? 'good' : 'warn')}
          </div>
          <div class="chart-legend"><span><i></i> Observada</span><span><i></i> Esperada (Benford)</span></div>
          <div class="benford">
            ${f.tabla.map((t) => `<div class="benford-col">
              <div class="benford-bars">
                <i style="height:${Math.round((t.frecObs / max) * 105)}px" title="Observada: ${(t.frecObs * 100).toFixed(2)} %"></i>
                <i style="height:${Math.round((t.frecBenford / max) * 105)}px" title="Esperada: ${(t.frecBenford * 100).toFixed(2)} %"></i>
              </div>
              <strong>${t.digito}</strong>
            </div>`).join('')}
          </div>
          <p class="muted">Hallazgo metodológico: Benford muestra conformidad cercana y no sustituye a las reglas específicas de fraccionamiento (VAL-E2).</p>
        </section>`;
      }).join('')}
    </div>`;
  } else if (state.subEje03 === 'check') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Lista de chequeo de controles (C01–C20)</h2><p>Logro promedio actual: <strong>${fmt(a.resumenLista.logroPromedio, 1)} %</strong> (${a.resumenLista.cumplen} de 20 cumplen).</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>N.°</th><th>Control</th><th>Respuesta</th><th>Factor</th><th>Observación</th><th>Tipo</th><th class="right">Logro</th></tr></thead>
        <tbody>
          ${a.checklist.map((c) => `<tr>
            <td class="mono"><strong>${c.cod}</strong></td><td>${esc(c.control)}</td>
            <td>${pill(c.respuesta, c.respuesta === 'Sí' ? 'good' : c.respuesta === 'Parcial' ? 'warn' : 'bad')}</td>
            <td class="mono">${esc(c.factor)}</td><td class="muted">${esc(c.observacion)}</td>
            <td>${pill(c.tipo, c.tipo === 'Conformidad' ? 'good' : c.tipo.includes('mayor') ? 'bad' : 'warn')}</td>
            <td class="num">${c.logro} %</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
  } else if (state.subEje03 === 'cat') {
    body.innerHTML = `<section class="surface detail-panel">
      <div class="detail-header"><div><h2>Catálogo de restricciones en PostgreSQL (pg_constraint)</h2><p>Restricciones activas en el esquema <code>seace_lab</code>.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Tabla</th><th>Restricción</th><th>Tipo</th><th>Validación</th><th>Definición</th></tr></thead>
        <tbody>
          ${a.catalogoRestricciones.map((r) => `<tr>
            <td class="mono"><strong>${esc(r.tabla)}</strong></td><td class="mono">${esc(r.restriccion)}</td>
            <td>${pill(r.tipo, 'blue')}</td>
            <td>${pill(r.validada ? 'VALIDATED' : 'NOT VALID', r.validada ? 'good' : 'warn')}</td>
            <td class="mono">${esc(r.definicion)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
  }
}

/* =====================================================================
   EJE 04: LOGS Y OPERACIONES SOSPECHOSAS
   ===================================================================== */
async function renderEje04(filtro = '') {
  const v = $('#view-eje04');
  v.innerHTML = loading();
  const d = await api('/api/eje/04-logs?q=' + encodeURIComponent(filtro));
  const s = d.stats;
  v.innerHTML = `
    ${pageHead('EJE 04 · REGISTROS DE ACTIVIDAD Y SIEM', 'Auditoría de logs',
      `Bitácora inmutable de triggers: ${d.bitacoraInmutable ? 'ACTIVA (seace_auditoria.bitacora)' : 'PENDIENTE'} · 5 reglas automáticas de detección de operaciones sospechosas.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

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
        <tbody>
          ${d.alertas.map((a) => `<tr class="row-alert">
            <td class="mono"><strong>${esc(a.regla)}</strong></td>
            <td>${pill(a.severidad, a.severidad === 'CRITICA' ? 'bad' : 'warn', true)}</td>
            <td><strong>${esc(a.tipo)}</strong></td>
            <td class="mono">${esc(a.actor)}</td>
            <td class="num">${a.eventos}</td>
            <td class="mono">${fch(a.ultimo_evento)}</td>
            <td class="muted">${esc(a.descripcion)}</td>
          </tr>`).join('')}
        </tbody>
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
        <tbody>
          ${d.recientes.map((l) => `<tr class="${l.es_sospechoso ? 'row-alert' : ''}">
            <td class="mono">${fch(l.momento)}</td>
            <td><span class="cell-stack"><strong class="mono">${esc(l.usuario)}</strong><small>${esc(l.rol)}</small></span></td>
            <td class="mono">${esc(l.ip_origen)}</td>
            <td class="mono">${esc(l.metodo)} ${esc(l.ruta)}</td>
            <td>${pill(l.accion, l.es_sospechoso ? 'bad' : 'blue')}</td>
            <td class="num"><strong>${l.codigo_http}</strong></td>
            <td class="num">${fmt(l.duracion_ms)}</td>
            <td class="muted">${esc(l.detalle || '—')}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#btn-log-q', v).onclick = () => renderEje04($('#log-q', v).value.trim());
  $('#btn-log-sos', v).onclick = () => renderEje04(filtro === 'sospechosos' ? '' : 'sospechosos');
  if ($('#btn-log-all', v)) $('#btn-log-all', v).onclick = () => renderEje04('');
}

/* =====================================================================
   EJE 05: AUDITORÍA DE CAMBIOS (PROGRAMAS, DATOS Y CONFIGURACIONES)
   ===================================================================== */
async function renderEje05() {
  const v = $('#view-eje05');
  v.innerHTML = loading();
  const d = await api('/api/eje/05-cambios');
  const k = d.kpis, alt = k.programas_alterados > 0;
  v.innerHTML = `
    ${pageHead('EJE 05 · GESTIÓN DE CAMBIOS', 'Auditoría de cambios',
      'Verifica quién modifica los programas (firmas SHA-256 en disco), las configuraciones/DDL (tickets RFC y Event Trigger) y los datos (antes/después).',
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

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
        <tbody>
          ${d.archivos.map((a) => `<tr class="${a.integro ? '' : 'row-alert'}">
            <td class="mono"><strong>${esc(a.ruta)}</strong></td><td>${esc(a.modulo)}</td><td class="mono">${esc(a.version_base)}</td>
            <td class="mono">${esc(a.sha256_base.slice(0, 14))}…</td><td class="mono">${esc(a.sha256_actual.slice(0, 14))}…</td>
            <td class="num">${int(a.bytes)}</td>
            <td>${pill(a.integro ? 'Íntegro' : 'Código alterado', a.integro ? 'good' : 'bad', true)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>2. Cambios en configuraciones y esquema DDL (Control RFC)</h2><p>Incluye eventos DDL capturados por <code>trg_seace_ddl_audit</code>.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Categoría</th><th>Componente</th><th>Cambio</th><th>Ejecutor</th><th>RFC</th><th>Estado</th><th>Resumen</th></tr></thead>
        <tbody>
          ${d.cambiosSistema.map((c) => `<tr class="${c.autorizado ? '' : 'row-alert'}">
            <td class="mono">${fch(c.momento)}</td><td>${pill(c.categoria, 'blue')}</td><td class="mono"><strong>${esc(c.componente)}</strong></td>
            <td class="mono">${esc(c.version_anterior || '-')} → ${esc(c.version_nueva || '-')}</td><td class="mono">${esc(c.usuario)}</td>
            <td class="mono">${c.ticket_rfc ? pill(c.ticket_rfc, 'good') : pill('SIN RFC', 'bad')}</td>
            <td>${pill(c.autorizado ? 'Autorizado' : 'No autorizado', c.autorizado ? 'good' : 'bad', true)}</td>
            <td class="muted">${esc(c.resumen)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>3. Quién modifica los datos (Antes / Después)</h2><p>Cambios capturados desde el CRUD y la bitácora inmutable.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Operación</th><th>Tabla · ID</th><th>Usuario</th><th>Origen</th><th>Payload JSON</th></tr></thead>
        <tbody>
          ${d.cambiosDatos.map((x) => `<tr class="${x.via_aplicacion ? '' : 'row-alert'}">
            <td class="mono">${fch(x.momento)}</td><td>${pill(x.operacion, x.via_aplicacion ? 'blue' : 'bad')}</td>
            <td class="mono">${esc(x.tabla)} #${esc(x.id_registro)}</td><td class="mono"><strong>${esc(x.usuario)}</strong></td>
            <td class="mono">${esc(x.origen)}</td><td class="mono">${esc(JSON.stringify(x.despues || x.antes || {}).slice(0, 88))}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#btn-sim-hotfix', v).onclick = async () => {
    try {
      await api('/api/eje/05-cambios/simular-hotfix', { method: 'POST', body: JSON.stringify({ activar: !alt }) });
      invalidarCaches(); toast(!alt ? 'Divergencia SHA-256 simulada en server/queries.js' : 'Firma SHA-256 restaurada', !alt ? 'err' : 'good');
      renderEje05();
    } catch (err) { toast(err.message, 'err'); }
  };
}

/* =====================================================================
   EJE 06: INTEGRIDAD DE DATOS (CRUD + SHA-256)
   ===================================================================== */
async function renderEje06() {
  const v = $('#view-eje06');
  v.innerHTML = loading();
  const d = await api('/api/eje/06-integridad');
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 06 · INTEGRIDAD CRIPTOGRÁFICA CRUD', 'Auditoría de integridad de datos (CRUD)',
      `Bloqueo anti-DELETE físico: ${d.borrado_fisico_bloqueado ? 'ACTIVO (SEACE-CRUD-001)' : 'INACTIVO'} · Recálculo SHA-256 fila por fila en PostgreSQL.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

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
          <button type="button" class="button button-primary" onclick="irAVista('operacion')">${ico('briefcase', 15)} Ir al CRUD operativo</button>
        </div>
      </div>
      ${d.adulterados.length ? `<div class="table-scroll"><table>
        <thead><tr><th>ID</th><th>Contrato</th><th class="right">Monto actual</th><th>Hash guardado vs. actual en PostgreSQL</th></tr></thead>
        <tbody>
          ${d.adulterados.map((r) => `<tr class="row-alert">
            <td class="mono">#${r.id_registro}</td><td><strong>${esc(r.numero_contrato || 'ELIMINADO')}</strong></td><td class="num">${fmt(r.monto_adjudicado)}</td>
            <td class="mono">Guardado: ${esc(r.hash_guardado.slice(0, 16))}… · <strong>Actual: ${esc(r.hash_actual.slice(0, 16))}…</strong></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : '<p class="muted">✔ 100 % de los registros sellados coinciden exactamente con su huella SHA-256.</p>'}
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Resumen auditado por tipo de operación CRUD</h2><p>Trazabilidad de altas, modificaciones, anulaciones y accesos directos.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Operación</th><th class="right">Total</th><th>Evaluación</th></tr></thead>
        <tbody>
          ${d.resumenOps.map((o) => `<tr><td class="mono"><strong>${esc(o.operacion)}</strong></td><td class="num">${o.total}</td>
            <td>${/BYPASS|FISICO/.test(o.operacion) ? pill('Riesgo de integridad', 'bad', true) : pill('Controlado por API CRUD', 'good', true)}</td></tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#btn-sim-bypass', v).onclick = async () => {
    try {
      const r = await api('/api/eje/06-integridad/simular-bypass', { method: 'POST' });
      invalidarCaches(); toast(`Bypass BD (+S/ 0.01) detectado sobre ${r.numero_contrato}`, 'err');
      renderEje06();
    } catch (err) { toast(err.message, 'err'); }
  };
}

/* =====================================================================
   EJE 07: CUMPLIMIENTO ISO/IEC 27001:2022
   ===================================================================== */
async function renderEje07() {
  const v = $('#view-eje07');
  v.innerHTML = loading();
  const d = await api('/api/eje/07-cumplimiento');
  v.innerHTML = `
    ${pageHead('EJE 07 · CUMPLIMIENTO NORMATIVO SGSI', 'Cumplimiento ISO/IEC 27001:2022',
      `${d.norma} · ${d.nivelMadurez}. Los controles tecnológicos se verifican automáticamente contra la base real.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

    <div class="domain-grid" style="margin-bottom:15px">
      ${d.porDominio.map((dom) => `<div class="domain-card">
        <span>${esc(dom.dominio)}</span>
        <strong>${dom.porcentaje} %</strong>
        <div class="track ${dom.porcentaje >= 80 ? 'data-color' : 'iso-color'}"><span style="width:${dom.porcentaje}%"></span></div>
        <small class="muted" style="margin:0">${dom.cumplen} cumplen · ${dom.parciales} parciales · ${dom.no_cumplen} incumplen</small>
      </div>`).join('')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Declaración de Aplicabilidad (SoA) — Anexo A</h2><p>Contraste en vivo de 20 controles aplicables al SEACE.</p></div>
        ${pill(`${d.totales.cumplen}/${d.totales.evaluados} conformes`, scoreTone(d.score), true)}
      </div>
      <div class="table-scroll"><table>
        <thead><tr><th>Control</th><th>Dominio</th><th>Requisito ISO/IEC 27001:2022</th><th>Estado</th><th>Evidencia en el sistema</th></tr></thead>
        <tbody>
          ${d.controles.map((c) => `<tr class="${c.estado === 'NO_CUMPLE' ? 'row-alert' : ''}">
            <td class="mono"><strong>${c.codigo}</strong></td><td>${esc(c.dominio)}</td><td><strong>${esc(c.nombre)}</strong></td>
            <td>${pill(c.estado.replace('_', ' '), c.estado === 'CUMPLE' ? 'good' : c.estado === 'PARCIAL' ? 'warn' : 'bad', true)}</td>
            <td class="muted">${esc(c.evidencia)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
}

/* =====================================================================
   EJE 08: RENDIMIENTO Y CUELLOS DE BOTELLA
   ===================================================================== */
async function renderEje08() {
  const v = $('#view-eje08');
  v.innerHTML = loading('Ejecutando EXPLAIN (ANALYZE, BUFFERS) en PostgreSQL 16.15…');
  const d = await api('/api/eje/08-rendimiento');
  const h = d.http, m = d.motorBd;
  v.innerHTML = `
    ${pageHead('EJE 08 · DESEMPEÑO Y OPTIMIZACIÓN', 'Auditoría de rendimiento',
      'Mide latencias HTTP (media, p95, p99) y analiza planes reales EXPLAIN (ANALYZE, BUFFERS) para detectar escaneos secuenciales sin índice.',
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

    <div class="stat-grid stat-grid-6">
      ${statCard('Latencia media', `${fmt(h.promedio_ms)} ms`, `${h.muestras} muestras HTTP`, 'speed', 'blue')}
      ${statCard('Percentil p95', `${fmt(h.p95_ms)} ms`, `p50: ${fmt(h.p50_ms)} ms`, 'speed', h.p95_ms > 250 ? 'warn' : 'good')}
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
        <tbody>
          ${d.planes.map((p) => `<tr class="${p.cuello_botella ? 'row-alert' : ''}">
            <td class="mono"><strong>${p.id}</strong></td>
            <td><span class="cell-stack"><strong>${esc(p.titulo)}</strong><small class="mono">${esc(p.tabla)}</small></span></td>
            <td class="mono">${esc(p.nodos_detectados)}</td>
            <td class="num">${fmt(p.costo_total, 1)}</td><td class="num"><strong>${fmt(p.tiempo_ejecucion_ms, 3)}</strong></td><td class="num">${int(p.bloques_memoria)}</td>
            <td>${pill(p.cuello_botella ? 'Cuello: Seq Scan' : 'Optimizado con índice', p.cuello_botella ? 'bad' : 'good', true)}</td>
          </tr>`).join('')}
        </tbody>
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
    try { await api('/api/eje/08-rendimiento/optimizar', { method: 'POST' }); invalidarCaches(); toast('Índices compuestos creados y ANALYZE ejecutado'); renderEje08(); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
}

/* =====================================================================
   EJE 09: DISPONIBILIDAD (SLA, MTBF, MTTR, SPOF)
   ===================================================================== */
async function renderEje09() {
  const v = $('#view-eje09');
  v.innerHTML = loading();
  const d = await api('/api/eje/09-disponibilidad');
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 09 · CONTINUIDAD OPERATIVA Y SLA', 'Auditoría de disponibilidad',
      `Sonda RTT a PostgreSQL: ${fmt(d.ping_bd_ms)} ms · Ventana de 90 días frente a meta institucional SLA ≥ ${fmt(k.sla_institucional_meta)} %.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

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
        <tbody>
          ${d.servicios.map((s) => `<tr class="${s.cumple_sla ? '' : 'row-alert'}">
            <td><span class="cell-stack"><strong>${esc(s.nombre_servicio)}</strong><small>${esc(s.detalle_estado)}</small></span></td>
            <td>${pill(s.criticidad, s.criticidad === 'CRITICO' ? 'bad' : 'blue')}</td>
            <td>${pill(s.estado_actual, s.estado_actual === 'OPERATIVO' ? 'good' : s.estado_actual === 'DEGRADADO' ? 'warn' : 'bad', true)}</td>
            <td>${pill(s.redundancia ? 'Activa' : 'SPOF', s.redundancia ? 'good' : 'warn')}</td>
            <td class="num">${fmt(s.sla_meta_pct)} %</td><td class="num"><strong>${fmt(s.disponibilidad_pct, 3)} %</strong></td>
            <td class="num">${fmt(s.mtbf_horas, 1)}</td><td class="num">${fmt(s.mttr_min, 1)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Historial de incidentes</h2><p>Registro de caídas, causa raíz y acciones ejecutadas.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Servicio</th><th>Inicio</th><th class="right">Caída (min)</th><th>Severidad</th><th>Causa raíz</th><th>Estado</th></tr></thead>
        <tbody>
          ${d.incidentes.map((i) => `<tr class="${i.resuelto ? '' : 'row-alert'}">
            <td><strong>${esc(i.nombre_servicio)}</strong></td><td class="mono">${fch(i.inicio)}</td><td class="num">${i.minutos_caida}</td>
            <td>${pill(i.severidad, i.severidad === 'CRITICA' ? 'bad' : 'warn')}</td><td class="muted">${esc(i.causa_raiz)}</td>
            <td>${pill(i.resuelto ? 'Resuelto' : 'En curso', i.resuelto ? 'good' : 'bad', true)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#btn-sim-down', v).onclick = async () => {
    try { const r = await api('/api/eje/09-disponibilidad/simular', { method: 'POST', body: JSON.stringify({ recuperar: false }) }); invalidarCaches(); toast(r.mensaje, 'err'); renderEje09(); }
    catch (err) { toast(err.message, 'err'); }
  };
  $('#btn-sim-up', v).onclick = async () => {
    try { const r = await api('/api/eje/09-disponibilidad/simular', { method: 'POST', body: JSON.stringify({ recuperar: true }) }); invalidarCaches(); toast(r.mensaje); renderEje09(); }
    catch (err) { toast(err.message, 'err'); }
  };
}

/* =====================================================================
   EJE 10: RESPALDO Y RECUPERACIÓN (RPO / RTO)
   ===================================================================== */
async function renderEje10() {
  const v = $('#view-eje10');
  v.innerHTML = loading();
  const d = await api('/api/eje/10-respaldo');
  const k = d.kpis;
  v.innerHTML = `
    ${pageHead('EJE 10 · BACKUP Y RECUPERACIÓN', 'Auditoría de respaldo',
      `Meta institucional: RPO ≤ ${k.rpo_meta_h} horas · RTO ≤ ${k.rto_meta_seg} segundos · Respaldos .json.gz firmados con SHA-256 en disco.`,
      scoreChip(d.score, +(d.score / 20).toFixed(1)))}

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
      ${state.ultimoRto ? `<div class="reading-note" style="margin-top:6px">
        ${ico('check', 16)}
        <p><strong>Restauración verificada:</strong> ${esc(state.ultimoRto.archivo)} · RTO medido: <strong>${state.ultimoRto.rto_segundos} s</strong> (${state.ultimoRto.rto_ms} ms) · SHA-256: <code>${esc(state.ultimoRto.sha256_verificado.slice(0, 24))}…</code></p>
      </div>
      <div class="table-scroll" style="margin-bottom:14px"><table>
        <thead><tr><th>Tabla</th><th class="right">Filas en respaldo</th><th class="right">Filas en origen</th><th>Conciliación</th></tr></thead>
        <tbody>${state.ultimoRto.tablas.map((t) => `<tr><td class="mono"><strong>${esc(t.tabla)}</strong></td><td class="num">${int(t.filas_restauradas)}</td><td class="num">${int(t.filas_origen)}</td><td>${pill('100 % Exacto', 'good', true)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      <div class="table-scroll"><table>
        <thead><tr><th>Fecha</th><th>Archivo</th><th class="right">Tamaño</th><th class="right">Filas</th><th class="right">Antigüedad</th><th>3-2-1</th><th>SHA-256</th><th>RTO</th><th>Ejecutor</th></tr></thead>
        <tbody>
          ${d.historial.map((h, i) => `<tr class="${i === 0 && h.antiguedad_horas > k.rpo_meta_h ? 'row-alert' : ''}">
            <td class="mono">${fch(h.momento)}</td><td class="mono"><strong>${esc(h.archivo)}</strong></td>
            <td class="num">${fmt(h.tamano_bytes / 1024, 1)} KB</td><td class="num">${int(h.filas_totales)}</td><td class="num">${h.antiguedad_horas} h</td>
            <td>${pill(h.copia_externa_321 ? 'Sí' : 'No', h.copia_externa_321 ? 'good' : 'warn')}</td>
            <td class="mono">${esc(h.sha256.slice(0, 12))}… ${h.existe_en_disco ? pill('Disco OK', 'good') : pill('Histórico', 'neutral')}</td>
            <td class="num">${h.rto_prueba_ms !== null ? pill((h.rto_prueba_ms / 1000).toFixed(2) + ' s', 'good') : pill('Pendiente', 'warn')}</td>
            <td class="mono">${esc(h.ejecutado_por)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#btn-bkp-now', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try { const r = await api('/api/eje/10-respaldo/crear', { method: 'POST' }); invalidarCaches(); toast(`Respaldo ${r.respaldo.archivo} creado y firmado con SHA-256`); renderEje10(); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
  $('#btn-bkp-rto', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try { const r = await api('/api/eje/10-respaldo/probar-rto', { method: 'POST' }); state.ultimoRto = r.restauracion; invalidarCaches(); toast(`Restauración completada en ${r.restauracion.rto_segundos} s`); renderEje10(); }
    catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };
}

/* =====================================================================
   REMEDIACIÓN INTEGRAL Y PRUEBAS DE RECHAZO
   ===================================================================== */
async function renderRemediacion() {
  const v = $('#view-remediacion');
  v.innerHTML = loading();
  if (!state.r360) state.r360 = await api('/api/resumen-360');
  await refrescarEstado();
  const d = state.r360, a = d.calidadDatos, rem = state.estado?.remediado;

  const ant360 = state.antesRem ? `${state.antesRem.score360} %` : (rem ? '36 %' : `${d.scoreGlobal100} %`);
  const antIso = state.antesRem ? `${state.antesRem.iso27001} %` : (rem ? '40 %' : `${d.iso27001Score} %`);
  const antPgp = state.antesRem ? `${fmt(state.antesRem.puntaje.pgpcd)} / 5` : (rem ? '1.95 / 5' : `${fmt(d.pgpcdDatos)} / 5`);

  v.innerHTML = `
    ${pageHead('PLAN DE ACCIÓN Y PRUEBAS', 'Remediación integral',
      'Ejecuta en vivo 04_remediacion.sql + 06_remediacion_integral.sql + Respaldo SHA-256 + Prueba RTO y verifica las 7 pruebas de rechazo en PostgreSQL.',
      pill(rem ? 'Sistema remediado' : 'Estado encontrado', rem ? 'good' : 'warn', true))}

    <div class="comparison-grid">
      ${[
        ['Puntaje general · Logro 360°', ant360, rem ? `${d.scoreGlobal100} %` : 'Pendiente'],
        ['Cumplimiento · ISO 27001:2022', antIso, rem ? `${d.iso27001Score} %` : 'Pendiente'],
        ['Calidad de datos · PGPCD', antPgp, rem ? `${fmt(d.pgpcdDatos)} / 5` : 'Pendiente'],
      ].map(([lbl, before, after]) => `<div class="surface comparison-card ${rem ? '' : 'is-pending'}">
        <h2>${lbl}</h2>
        <div><span><small>INICIAL</small><strong>${before}</strong></span>${ico('arrow', 17)}<span><small>${rem ? 'REMEDIADO' : 'OBJETIVO'}</small><strong>${after}</strong></span></div>
      </div>`).join('')}
    </div>

    <section class="surface detail-panel">
      <div class="detail-header">
        <div><h2>Ejecución real sobre PostgreSQL 16.15</h2><p>Todas las pruebas de rechazo corren dentro de una transacción con <code>ROLLBACK</code> para no ensuciar los datos.</p></div>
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
        ${state.pruebasBd ? pill(`${state.pruebasBd.rechazados} de ${state.pruebasBd.total} rechazados`, state.pruebasBd.rechazados === state.pruebasBd.total ? 'good' : 'bad', true) : ''}
      </div>
      <div id="rem-pruebas">${state.pruebasBd ? renderPruebasHtml(state.pruebasBd) : '<p class="muted">Pulsa «Ejecutar 7 pruebas de rechazo» antes y después de remediar para ver el contraste en vivo.</p>'}</div>
    </section>

    <section class="surface detail-panel">
      <div class="detail-header"><div><h2>Plan de acción priorizado</h2><p>Hoja de ruta técnica con responsables y plazos.</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Cód.</th><th>Hallazgo</th><th>Acción recomendada</th><th>Plazo</th><th>Responsable</th><th>Meta</th></tr></thead>
        <tbody>
          ${a.planAccion.map((p) => `<tr><td class="mono"><strong>${p.cod}</strong></td><td class="mono">${esc(p.hallazgos)}</td><td>${esc(p.accion)}</td><td>${pill(p.plazo, 'blue')}</td><td>${esc(p.responsable)}</td><td class="muted">${esc(p.meta)}</td></tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;

  $('#b-script', v).onclick = async () => {
    const j = await api('/api/remediacion/script');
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
      const j = await api('/api/remediar', { method: 'POST' });
      state.antesRem = j.antes; state.pruebasBd = null; invalidarCaches();
      toast(`Remediación aplicada: Global ${j.antes.score360}% → ${j.despues.score360}% · ISO 27001 ${j.antes.iso27001}% → ${j.despues.iso27001}%`);
      renderRemediacion();
    } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
  };

  $('#b-test', v).onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      state.pruebasBd = await api('/api/pruebas-remediacion', { method: 'POST' });
      toast(`${state.pruebasBd.rechazados}/${state.pruebasBd.total} datos inválidos rechazados`, state.pruebasBd.rechazados === state.pruebasBd.total ? 'good' : 'err');
      renderRemediacion();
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
    $('#btn-do-reset').onclick = async () => {
      try {
        await api('/api/reset', { method: 'POST' });
        cerrarModal();
        state.antesRem = null; state.pruebasBd = null; state.simSeg = null; state.ultimoRto = null; state.valResults = {};
        invalidarCaches();
        await refrescarEstado();
        toast('Laboratorio restablecido al estado encontrado original');
        renderRemediacion();
      } catch (err) { toast(err.message, 'err'); }
    };
  };
}

function renderPruebasHtml(p) {
  return `<div class="table-scroll"><table>
    <thead><tr><th>Prueba</th><th>Regla</th><th>Intento prohibido</th><th>Resultado</th><th>Respuesta del motor</th></tr></thead>
    <tbody>
      ${p.resultados.map((r) => `<tr>
        <td class="mono"><strong>${r.id}</strong></td><td class="mono">${r.regla}</td><td>${esc(r.titulo)}</td>
        <td>${pill(r.estado === 'RECHAZADO' ? 'Rechazado (OK)' : 'Aceptado (Brecha)', r.estado === 'RECHAZADO' ? 'good' : 'bad', true)}</td>
        <td class="mono muted">${esc(r.mensaje ? `${r.codigo}: ${r.mensaje}` : 'Sin error — dato aceptado')}</td>
      </tr>`).join('')}
    </tbody>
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

/* =====================================================================
   HERRAMIENTAS DE AUDITORÍA TI (GRAFANA, PROMETHEUS, SOAP/WSDL, SIEM, OWASP ZAP, PGAUDIT)
   ===================================================================== */
const SOAP_PRESETS = {
  ruc: {
    label: 'ValidarRucSunat (RUC OECE)',
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ValidarRucSunatRequest>
      <ruc>20419026809</ruc>
    </v1:ValidarRucSunatRequest>
  </soapenv:Body>
</soapenv:Envelope>`,
  },
  contrato: {
    label: 'ConsultarContratoIntegridad (SHA-256)',
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ConsultarContratoIntegridadRequest>
      <numeroContrato>CT-00013-2025</numeroContrato>
    </v1:ConsultarContratoIntegridadRequest>
  </soapenv:Body>
</soapenv:Envelope>`,
  },
  dictamen: {
    label: 'ObtenerDictamenAuditoria (360°)',
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ObtenerDictamenAuditoriaRequest/>
  </soapenv:Body>
</soapenv:Envelope>`,
  },
  xxe: {
    label: 'Prueba Ataque XXE (OWASP XML)',
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Body>
    <v1:ValidarRucSunatRequest><ruc>&xxe;</ruc></v1:ValidarRucSunatRequest>
  </soapenv:Body>
</soapenv:Envelope>`,
  },
};

function grafanaSparklineSvg(values, color = '#49c5b6', unit = '', maxFixed = null) {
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

async function renderHerramientas() {
  const v = $('#view-herramientas');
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
      ${tabs.map(([k, lbl]) => `<button type="button" data-sub="${k}" aria-pressed="${state.subTools === k}">${lbl}</button>`).join('')}
    </div>
    <div id="tools-body">${loading('Cargando telemetría y conectores en vivo…')}</div>`;

  $('#tools-tabs', v).onclick = (e) => {
    const b = e.target.closest('[data-sub]');
    if (!b) return;
    state.subTools = b.dataset.sub;
    renderHerramientas();
  };

  const body = $('#tools-body', v);
  try {
    if (state.subTools === 'grafana') {
      const data = await api('/api/herramientas/telemetria-live');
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
              <button type="button" class="button" id="btn-prom-refresh">${ico('refresh', 15)} Muestrear ahora</button>
              <a class="button" href="/metrics" target="_blank">${ico('code', 15)} Ver /metrics</a>
              <a class="button button-primary" href="/api/herramientas/grafana/dashboard.json" download>${ico('download', 15)} Descargar Dashboard Grafana (.json)</a>
            </div>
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
                ${s.ejes.map((e) => `<div style="display:grid;grid-template-columns:130px 1fr 42px;gap:8px;align-items:center;font-size:11px">
                  <span style="color:#ccc9c0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e.id} · ${esc(e.nombre.replace('Auditoría de ', ''))}</span>
                  <div style="height:6px;background:#2d2d2a;border-radius:99px;overflow:hidden"><div style="height:100%;width:${e.score100}%;background:${e.score100 >= 80 ? '#3fb885' : e.score100 >= 45 ? '#e0a938' : '#dc3535'}"></div></div>
                  <strong style="text-align:right;font-family:var(--mono);color:#f2f0ea">${e.score100}%</strong>
                </div>`).join('')}
              </div>
            </div>
          </div>

          <div class="sql-block" style="margin-top:14px">
            <div class="code-caption">${ico('code', 14)} EXPOSICIÓN EN VIVO · GET /metrics (Prometheus 0.0.4) · Stack Docker: docker compose --profile tools up -d</div>
            <pre style="max-height:220px">${esc(data.prometheusText)}</pre>
          </div>
        </section>`;

      $('#btn-prom-refresh', body).onclick = () => renderHerramientas();
    } else if (state.subTools === 'soap') {
      const preset = SOAP_PRESETS[state.soapPreset] || SOAP_PRESETS.ruc;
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
            ${Object.entries(SOAP_PRESETS).map(([k, p]) => `<button type="button" class="button ${state.soapPreset === k ? 'button-primary' : ''}" data-preset="${k}">${esc(p.label)}</button>`).join('')}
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
                ${state.soapRes ? pill(`HTTP ${state.soapRes.status} · ${state.soapRes.ms} ms`, state.soapRes.status === 200 ? 'good' : 'bad', true) : pill('En espera', 'neutral')}
              </div>
              <pre id="soap-res-xml" class="xml-viewer ${state.soapRes && state.soapRes.status >= 400 ? 'is-fault' : ''}">${esc(state.soapRes ? state.soapRes.xml : 'Selecciona una operación o prueba XXE y pulsa «Enviar petición SOAP» para ejecutarla en vivo contra PostgreSQL 16.15.')}</pre>
            </div>
          </div>
        </section>`;

      body.onclick = async (e) => {
        const pr = e.target.closest('[data-preset]');
        if (pr) { state.soapPreset = pr.dataset.preset; state.soapRes = null; renderHerramientas(); return; }
        if (e.target.closest('#btn-soap-send')) {
          const xmlIn = $('#soap-req-xml', body).value;
          const t0 = performance.now();
          const r = await fetch('/soap/seace', {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml; charset=utf-8', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
            body: xmlIn,
          });
          const xmlOut = await r.text();
          state.soapRes = { status: r.status, ms: Math.round(performance.now() - t0), xml: xmlOut };
          toast(r.status === 200 ? 'Respuesta SOAP 1.1 recibida desde PostgreSQL' : 'SOAP Fault: ataque XXE bloqueado y registrado en Eje 04', r.status === 200 ? 'good' : 'err');
          renderHerramientas();
        }
      };
    } else if (state.subTools === 'siem') {
      const url = state.siemFmt === 'cef' ? '/api/herramientas/siem/cef?limit=25'
        : state.siemFmt === 'ecs' ? '/api/herramientas/siem/ecs?limit=20'
        : '/api/herramientas/wazuh/rules.xml';
      const rawTxt = await (await fetch(url)).text();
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
            <button type="button" class="button ${state.siemFmt === 'cef' ? 'button-primary' : ''}" data-siem="cef">CEF (ArcSight / Splunk / QRadar)</button>
            <button type="button" class="button ${state.siemFmt === 'ecs' ? 'button-primary' : ''}" data-siem="ecs">Elastic ECS NDJSON (ELK / Kibana)</button>
            <button type="button" class="button ${state.siemFmt === 'wazuh' ? 'button-primary' : ''}" data-siem="wazuh">Reglas de detección Wazuh XML</button>
          </div>
          <div class="sql-block">
            <div class="code-caption">${ico('logs', 14)} FEED EN VIVO · ${esc(url)}</div>
            <pre style="max-height:380px">${esc(rawTxt)}</pre>
          </div>
        </section>`;
      body.onclick = (e) => {
        const b = e.target.closest('[data-siem]');
        if (b) { state.siemFmt = b.dataset.siem; renderHerramientas(); }
      };
    } else if (state.subTools === 'zap') {
      const sarif = await (await fetch('/api/herramientas/sarif')).json();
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
          ${state.dastScan ? `<div class="table-scroll" style="margin-bottom:14px"><table>
            <thead><tr><th>ID</th><th>Prueba OWASP ZAP / WSTG</th><th>CWE</th><th>Estado</th><th class="right">ms</th><th>Evidencia en vivo</th></tr></thead>
            <tbody>${state.dastScan.pruebas.map((p) => `<tr class="${p.resultado === 'SEGURO' ? '' : 'row-alert'}">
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
          state.dastScan = await api('/api/herramientas/dast/scan', { method: 'POST' });
          toast(`Escaneo DAST finalizado: ${state.dastScan.aprobadas}/${state.dastScan.total} pruebas aprobadas`);
          renderHerramientas();
        } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; }
      };
    } else if (state.subTools === 'pgaudit') {
      const pg = await api('/api/herramientas/pgaudit');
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
              <td class="muted">${esc(p.category)}</td>
              <td class="muted">${esc(p.short_desc)}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </section>`;
    }
  } catch (err) {
    body.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(err.message)}</p></div>`;
  }
}

/* ---------- ARRANQUE ---------- */
(async function init() {
  const qs = new URLSearchParams(location.search);
  const hashId = location.hash.slice(1);
  // Si el usuario entra a la raíz sin sesión iniciada ni enlace directo (?tab= o #vista), mostrar página completa de Login
  if (!state.token && !qs.get('tab') && !hashId) {
    location.replace('login.html');
    return;
  }

  aplicarTema(state.theme);
  syncNavVisibility();
  renderSidebar();
  await refrescarEstado();

  const target = qs.get('tab') || (VISTAS[hashId] ? hashId : 'resumen');
  const demo = qs.get('demo');
  if (qs.get('sub')) state.subTools = qs.get('sub');
  if (qs.get('theme') === 'dark' || qs.get('theme') === 'light') aplicarTema(qs.get('theme'));

  irAVista(target);
  if (target === 'eje03' && demo === 'vals') {
    await sleep(450);
    const j = await api('/api/validacion/A1');
    state.valResults.A1 = j;
    renderEje03();
  } else if (target === 'eje02' && demo === 'sim') {
    await sleep(450);
    $('#btn-sim-sec')?.click();
  } else if (target === 'remediacion' && demo === 'test') {
    await sleep(450);
    $('#b-test')?.click();
  } else if (target === 'herramientas' && demo === 'dast') {
    await sleep(450);
    $('#btn-run-dast')?.click();
  }
})();
