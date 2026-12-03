/* =====================================================================
   SRP · Configuración y metadatos puros del dominio OECE / SEACE
   ===================================================================== */
export const NAV_EJES = [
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

export const PAGE_TITLES = {
  resumen: 'Resumen Ejecutivo 360°',
  operacion: 'Módulo Operativo SEACE',
  remediacion: 'Remediación integral',
  herramientas: 'Herramientas de Auditoría TI',
  ...Object.fromEntries(NAV_EJES.map((e) => [e.id, e.title])),
};

export const TONE_LABELS = { good: 'Conforme', warn: 'Por revisar', bad: 'Crítico' };

export const scoreTone = (s) => (s >= 80 ? 'good' : s >= 45 ? 'warn' : 'bad');

export const SOAP_PRESETS = {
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
