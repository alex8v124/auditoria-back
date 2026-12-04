/* =====================================================================
   SRP · Almacén centralizado de estado de cliente e invalidación de caché
   ===================================================================== */
export class AuditStateStore {
  constructor() {
    this.page = 'resumen';
    this.token = localStorage.getItem('seace_token') || '';
    this.theme = localStorage.getItem('oece-theme') || 'light';
    this.desktopNav = true;
    this.mobileNav = false;
    this.axisFilter = 'all';
    this.user = null;
    this.estado = null;
    this.r360 = null;
    this.aud = null;
    this.benford = null;
    this.validaciones = null;
    this.selValId = 'A1';
    this.valResults = {};
    this.subEje03 = 'vals';
    this.antesRem = null;
    this.pruebasBd = null;
    this.simSeg = null;
    this.ultimoRto = null;
    this.catalogosCrud = null;
    this.subTools = 'grafana';
    this.dastScan = null;
    this.soapPreset = 'ruc';
    this.soapRes = null;
    this.siemFmt = 'cef';
    this.pgVersion = '16';
    this.crudPage = 1;
    this.logsPage = 1;
    this.eje01Filter = 'all';
    this.eje07Filter = 'all';
    this.lineaBase = null;
  }

  setToken(token) {
    this.token = token || '';
    if (this.token) localStorage.setItem('seace_token', this.token);
    else {
      localStorage.removeItem('seace_token');
      localStorage.removeItem('seace_logged_in');
    }
  }

  setTheme(theme) {
    this.theme = theme;
    try { localStorage.setItem('oece-theme', theme); } catch (_) {}
  }

  invalidarCaches() {
    this.r360 = null;
    this.aud = null;
    this.benford = null;
  }

  limpiarTrasReset() {
    this.antesRem = null;
    this.pruebasBd = null;
    this.simSeg = null;
    this.ultimoRto = null;
    this.valResults = {};
    this.invalidarCaches();
  }
}
