/* =====================================================================
   DIP · Composition Root del Frontend (OECE · Centro Integral de Auditoría TI)
   Ensambla dependencias, registra vistas en ViewRegistry (OCP/LSP) y controla el shell.
   ===================================================================== */
import { NAV_EJES, PAGE_TITLES } from './core/config.js';
import { HttpClient } from './core/httpClient.js';
import { AuditStateStore } from './core/stateStore.js';
import { AuthService, CrudService, AuditService, ToolsService } from './services/apiServices.js';
import { $, $$, esc, int, sleep, iniciales, ico, toast } from './ui/components.js';
import { ViewRegistry } from './views/viewRegistry.js';

import { renderResumenView } from './views/resumenView.js';
import { renderOperacionView } from './views/operacionView.js';
import {
  renderEje01View, renderEje02View, renderEje03View,
  renderEje04View, renderEje05View, renderEje06View,
} from './views/ejesSeguridadViews.js';
import {
  renderEje07View, renderEje08View, renderEje09View,
  renderEje10View, renderRemediacionView,
} from './views/ejesGobiernoViews.js';
import { renderHerramientasView } from './views/herramientasView.js';

// 1. Inyección de Dependencias (DIP)
const store = new AuditStateStore();
const http = new HttpClient(() => store.token);
const authService = new AuthService(http, store);
const crudService = new CrudService(http);
const auditService = new AuditService(http);
const toolsService = new ToolsService(http);

// 2. Registro OCP + LSP de todas las vistas sustituibles
const registry = new ViewRegistry()
  .register('resumen', renderResumenView)
  .register('operacion', renderOperacionView)
  .register('eje01', renderEje01View)
  .register('eje02', renderEje02View)
  .register('eje03', renderEje03View)
  .register('eje04', renderEje04View)
  .register('eje05', renderEje05View)
  .register('eje06', renderEje06View)
  .register('eje07', renderEje07View)
  .register('eje08', renderEje08View)
  .register('eje09', renderEje09View)
  .register('eje10', renderEje10View)
  .register('remediacion', renderRemediacionView)
  .register('herramientas', renderHerramientasView);

// 3. Control del Shell (Tema, Sidebar, Perfil RBAC y Router)
const isMobile = () => window.matchMedia('(max-width: 970px)').matches;

function aplicarTema(t) {
  store.setTheme(t);
  document.documentElement.dataset.theme = t;
  $('#theme-ico').innerHTML = ico(t === 'dark' ? 'sun' : 'moon', 16);
  $('#theme-lbl').textContent = t === 'dark' ? 'Modo claro' : 'Modo oscuro';
}

function syncNavVisibility() {
  const vis = isMobile() ? store.mobileNav : store.desktopNav;
  $('#navigation').hidden = !vis;
  $('#app-layout').classList.toggle('nav-collapsed', !vis);
  $('#nav-overlay').hidden = !(isMobile() && store.mobileNav);
  $('#btn-nav-toggle').setAttribute('aria-expanded', String(vis));
}

function renderSidebar() {
  const link = (id, label, iconName, num = '') =>
    `<a href="#${id}" class="nav-link ${store.page === id ? 'nav-active' : ''}" data-nav="${id}">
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

async function refrescarEstado() {
  try {
    const e = await authService.getEstado();
    store.estado = e;
    store.user = e.usuarioActual;
    const ver = (e.version.match(/PostgreSQL ([\d.]+)/) || [, '16'])[1];
    store.pgVersion = ver;
    $('#db-live-icon').className = 'live-icon';
    $('#db-ver-txt').textContent = `PostgreSQL ${ver}`;
    $('#db-count-txt').textContent = `${int(e.contratos)} contratos en base real`;
    $$('.js-pg-version').forEach((el) => { el.textContent = `PostgreSQL ${ver}`; });

    const st = $('#top-status-pill');
    st.className = `pill tone-${e.remediado ? 'good' : 'warn'}`;
    st.innerHTML = `<span class="dot"></span><span>${e.remediado ? 'Sistema remediado · controles activos' : 'Estado encontrado · mejoras pendientes'}</span>`;

    const u = e.usuarioActual || { username: 'admin.oti', roles: ['ADMIN_OTI'] };
    $('#prof-avatar').textContent = iniciales(u.username);
    $('#btn-profile').title = `${u.nombre_completo || u.username} (${(u.roles || []).join(', ')})`;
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
  } catch (_) {
    $('#db-live-icon').className = 'live-icon offline';
    $('#db-ver-txt').textContent = 'Sin conexión BD';
    $('#db-count-txt').textContent = 'Ejecute npm run db';
  }
}

const ctx = {
  store,
  authService,
  crudService,
  auditService,
  toolsService,
  refrescarEstado,
  navigate: irAVista,
};

function irAVista(id) {
  if (!registry.has(id)) id = 'resumen';
  store.page = id;
  if (isMobile()) { store.mobileNav = false; syncNavVisibility(); }
  renderSidebar();
  $('#crumb-current').textContent = PAGE_TITLES[id] || id;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + id));
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  window.scrollTo(0, 0);
  registry.render(id, $(`#view-${id}`), ctx);
}
window.irAVista = irAVista;

// Eventos globales del Shell
$('#btn-theme-toggle').onclick = () => aplicarTema(store.theme === 'dark' ? 'light' : 'dark');
$('#btn-nav-toggle').onclick = () => {
  if (isMobile()) store.mobileNav = !store.mobileNav;
  else store.desktopNav = !store.desktopNav;
  syncNavVisibility();
};
$('#nav-overlay').onclick = () => { store.mobileNav = false; syncNavVisibility(); };
window.addEventListener('resize', () => { if (!isMobile()) store.mobileNav = false; syncNavVisibility(); });

$('#sidebar-nav').addEventListener('click', (e) => {
  const a = e.target.closest('[data-nav]');
  if (!a) return;
  e.preventDefault();
  irAVista(a.dataset.nav);
});
$('#brand-home').onclick = (e) => { e.preventDefault(); irAVista('resumen'); };
$('#crumb-home').onclick = (e) => { e.preventDefault(); irAVista('resumen'); };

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
  if (e.target.closest('#btn-open-login-menu')) { location.href = 'login.html'; return; }
  if (e.target.closest('#btn-logout-menu')) { authService.logout(); location.href = 'login.html'; return; }
  const sw = e.target.closest('[data-switch]');
  if (!sw) return;
  $('#role-picker').hidden = true;
  try {
    const r = await authService.switchRole(sw.dataset.switch);
    store.setToken(r.token);
    toast(`Sesión activa: ${r.user.username} (${r.user.roles.join(', ')})`);
    await refrescarEstado();
    registry.render(store.page, $(`#view-${store.page}`), ctx);
  } catch (err) {
    toast(err.message, 'err');
    await refrescarEstado();
  }
});

// 4. Arranque controlado
(async function init() {
  const qs = new URLSearchParams(location.search);
  const hashId = location.hash.slice(1);
  if (!store.token && !qs.get('tab') && !hashId) {
    location.replace('login.html');
    return;
  }

  aplicarTema(store.theme);
  syncNavVisibility();
  renderSidebar();
  await refrescarEstado();

  const target = qs.get('tab') || (registry.has(hashId) ? hashId : 'resumen');
  const demo = qs.get('demo');
  if (qs.get('sub')) store.subTools = qs.get('sub');
  if (qs.get('theme') === 'dark' || qs.get('theme') === 'light') aplicarTema(qs.get('theme'));

  irAVista(target);
  if (target === 'eje03' && demo === 'vals') {
    await sleep(450);
    store.valResults.A1 = await auditService.runValidacion('A1');
    registry.render('eje03', $('#view-eje03'), ctx);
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
