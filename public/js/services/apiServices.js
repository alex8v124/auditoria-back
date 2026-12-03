/* =====================================================================
   ISP + DIP · Servicios segregados por dominio funcional
   Cada vista recibe únicamente el servicio que necesita (no un god-object).
   ===================================================================== */

export class AuthService {
  constructor(http, store) {
    this.http = http;
    this.store = store;
  }
  getEstado() { return this.http.json('/api/estado'); }
  login(username, password) { return this.http.json('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }); }
  switchRole(username) { return this.http.json('/api/auth/switch', { method: 'POST', body: JSON.stringify({ username }) }); }
  logout() { this.store.setToken(''); }
}

export class CrudService {
  constructor(http) { this.http = http; }
  getCatalogos() { return this.http.json('/api/crud/catalogos'); }
  listarContratos(q = '', limit = 35) { return this.http.json(`/api/crud/contratos?q=${encodeURIComponent(q)}&limit=${limit}`); }
  crearContrato(payload) { return this.http.json('/api/crud/contratos', { method: 'POST', body: JSON.stringify(payload) }); }
  actualizarContrato(id, payload) { return this.http.json(`/api/crud/contratos/${id}`, { method: 'PUT', body: JSON.stringify(payload) }); }
  eliminarContrato(id, modo) { return this.http.json(`/api/crud/contratos/${id}?modo=${modo}`, { method: 'DELETE' }); }
}

export class AuditService {
  constructor(http) { this.http = http; }
  getResumen360() { return this.http.json('/api/resumen-360'); }
  getEje01() { return this.http.json('/api/eje/01-accesos'); }
  getEje02() { return this.http.json('/api/eje/02-seguridad'); }
  toggleHardening(activo) { return this.http.json('/api/eje/02-seguridad/hardening', { method: 'POST', body: JSON.stringify({ activo }) }); }
  simularAtaques() { return this.http.json('/api/eje/02-seguridad/simular', { method: 'POST' }); }
  getAuditoriaBd() { return this.http.json('/api/auditoria'); }
  getValidaciones() { return this.http.json('/api/validaciones'); }
  runValidacion(id) { return this.http.json(`/api/validacion/${id}`); }
  getBenford() { return this.http.json('/api/benford'); }
  getEje04(q = '') { return this.http.json(`/api/eje/04-logs?q=${encodeURIComponent(q)}`); }
  getEje05() { return this.http.json('/api/eje/05-cambios'); }
  simularAlteracionPrograma(activar) { return this.http.json('/api/eje/05-cambios/simular-hotfix', { method: 'POST', body: JSON.stringify({ activar }) }); }
  getEje06() { return this.http.json('/api/eje/06-integridad'); }
  simularBypassBd() { return this.http.json('/api/eje/06-integridad/simular-bypass', { method: 'POST' }); }
  getEje07() { return this.http.json('/api/eje/07-cumplimiento'); }
  getEje08() { return this.http.json('/api/eje/08-rendimiento'); }
  optimizarIndices() { return this.http.json('/api/eje/08-rendimiento/optimizar', { method: 'POST' }); }
  getEje09() { return this.http.json('/api/eje/09-disponibilidad'); }
  simularDisponibilidad(id, estado) { return this.http.json('/api/eje/09-disponibilidad/simular', { method: 'POST', body: JSON.stringify({ id_componente: id, estado }) }); }
  getEje10() { return this.http.json('/api/eje/10-respaldo'); }
  crearRespaldo() { return this.http.json('/api/eje/10-respaldo/crear', { method: 'POST' }); }
  probarRto() { return this.http.json('/api/eje/10-respaldo/probar-rto', { method: 'POST' }); }
  getScriptRemediacion() { return this.http.json('/api/remediacion/script'); }
  aplicarRemediacion() { return this.http.json('/api/remediar', { method: 'POST' }); }
  ejecutarPruebasRechazo() { return this.http.json('/api/pruebas-remediacion', { method: 'POST' }); }
  resetLaboratorio() { return this.http.json('/api/reset', { method: 'POST' }); }
}

export class ToolsService {
  constructor(http) { this.http = http; }
  getTelemetriaLive() { return this.http.json('/api/herramientas/telemetria-live'); }
  enviarSoap(xml) { return this.http.text('/soap/seace', { method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8' }, body: xml }); }
  getSiemFeed(url) { return this.http.text(url); }
  getSarif() { return fetch('/api/herramientas/sarif').then((r) => r.json()); }
  runDastScan() { return this.http.json('/api/herramientas/dast/scan', { method: 'POST' }); }
  getPgAudit() { return this.http.json('/api/herramientas/pgaudit'); }
}
