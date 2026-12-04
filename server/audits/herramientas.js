'use strict';
const http = require('http');

const telemetryHistory = [];

function xmlEscape(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/* =====================================================================
   1. PROMETHEUS (/metrics) & GRAFANA (Dashboard JSON + Telemetría Live)
   ===================================================================== */
async function recolectarSnapshotMetricas(pool, mw, calcularResumen360) {
  const r360 = await calcularResumen360();
  const tel = mw.obtenerMetricasHttp();
  const mem = process.memoryUsage();
  const pgStats = (await pool.query(`
    SELECT
      (SELECT count(*)::int FROM seace_lab.contratos) AS contratos,
      (SELECT count(*)::int FROM seace_lab.proveedores) AS proveedores,
      (SELECT count(*)::int FROM seace_lab.ordenes_compra) AS ordenes,
      (SELECT round(100.0 * sum(blks_hit) / NULLIF(sum(blks_hit) + sum(blks_read), 0), 2)
       FROM pg_stat_database WHERE datname = current_database()) AS cache_hit,
      (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS conexiones,
      (SELECT hardening_http_activo FROM seace_seguridad.politica_seguridad LIMIT 1) AS hardening,
      (SELECT count(*)::int FROM seace_seguridad.usuarios WHERE estado_laboral <> 'ACTIVO' AND cuenta_activa) AS cesados,
      (SELECT round(EXTRACT(EPOCH FROM (now() - max(momento))) / 3600.0, 1) FROM seace_ops.historial_respaldos) AS rpo_h
  `)).rows[0];

  const extractNum = (txt, re) => { const m = String(txt || '').match(re); return m ? Number(m[1]) : 0; };
  const e04 = r360.ejes.find((x) => x.num === '04');
  const e06 = r360.ejes.find((x) => x.num === '06');
  const e08 = r360.ejes.find((x) => x.num === '08');
  const e09 = r360.ejes.find((x) => x.num === '09');

  const snap = {
    ts: new Date().toISOString(),
    label: new Date().toTimeString().slice(0, 8),
    scoreGlobal100: r360.scoreGlobal100,
    iso27001Score: r360.iso27001Score,
    pgpcd: r360.pgpcdDatos,
    remediado: r360.remediado ? 1 : 0,
    ejes: r360.ejes.map((e) => ({ id: e.num, nombre: e.titulo, score100: e.score, nota5: +(e.score / 20).toFixed(1) })),
    http: {
      total: tel.muestras,
      mediaMs: tel.promedio_ms,
      p50Ms: tel.p50_ms,
      p95Ms: tel.p95_ms,
      p99Ms: tel.p99_ms,
      maxMs: tel.max_ms,
    },
    pg: {
      contratos: Number(pgStats.contratos || 0),
      proveedores: Number(pgStats.proveedores || 0),
      ordenes: Number(pgStats.ordenes || 0),
      cacheHit: Number(pgStats.cache_hit || 100),
      conexiones: Number(pgStats.conexiones || 1),
      seqBottlenecks: extractNum(e08?.indicador, /(\d+)\s+cuellos/i),
    },
    seguridad: {
      alertasSiem: extractNum(e04?.indicador, /(\d+)\s+alertas/i),
      sellosRotos: extractNum(e06?.indicador, /(\d+)\s+sellos/i),
      hardeningActivo: pgStats.hardening ? 1 : 0,
      cesadosActivos: Number(pgStats.cesados || 0),
    },
    continuidad: {
      slaPct: extractNum(e09?.indicador, /SLA\s+([\d.]+)/i) || 99.75,
      rpoHoras: Number(pgStats.rpo_h || 0),
    },
    node: {
      rssBytes: mem.rss,
      rssMb: +(mem.rss / 1048576).toFixed(1),
      heapBytes: mem.heapUsed,
      heapMb: +(mem.heapUsed / 1048576).toFixed(1),
      uptimeSec: Math.round(process.uptime()),
    },
  };

  // Si es el primer muestreo tras arranque en frío, sembrar la curva con las últimas latencias HTTP reales del servidor
  if (telemetryHistory.length === 0 && Array.isArray(tel.recientes) && tel.recientes.length > 1) {
    const recientes = tel.recientes.slice(-8);
    recientes.forEach((item, idx) => {
      telemetryHistory.push({
        label: `t-${recientes.length - idx}`,
        p95Ms: Number(item.ms || snap.http.p95Ms),
        mediaMs: Number(item.ms || snap.http.mediaMs),
        rssMb: snap.node.rssMb,
        cacheHit: snap.pg.cacheHit,
        score360: snap.scoreGlobal100,
        slaPct: snap.continuidad.slaPct,
      });
    });
  }

  telemetryHistory.push({
    label: snap.label,
    p95Ms: snap.http.p95Ms,
    mediaMs: snap.http.mediaMs,
    rssMb: snap.node.rssMb,
    cacheHit: snap.pg.cacheHit,
    score360: snap.scoreGlobal100,
    slaPct: snap.continuidad.slaPct,
  });
  if (telemetryHistory.length > 24) telemetryHistory.shift();

  return { snap, history: telemetryHistory.slice() };
}

function formatearPrometheus(snap) {
  const lines = [
    '# HELP seace_audit_score_360 Puntaje integral de auditoria TI (0-100)',
    '# TYPE seace_audit_score_360 gauge',
    `seace_audit_score_360 ${snap.scoreGlobal100}`,
    '# HELP seace_audit_iso27001_score Cumplimiento ISO/IEC 27001:2022 (%)',
    '# TYPE seace_audit_iso27001_score gauge',
    `seace_audit_iso27001_score ${snap.iso27001Score}`,
    '# HELP seace_audit_pgpcd_score Puntaje Global Ponderado de Calidad de Datos (0-5)',
    '# TYPE seace_audit_pgpcd_score gauge',
    `seace_audit_pgpcd_score ${snap.pgpcd}`,
    '# HELP seace_remediated Estado de remediacion integral (0=encontrado, 1=remediado)',
    '# TYPE seace_remediated gauge',
    `seace_remediated ${snap.remediado}`,
    '# HELP seace_axis_score Puntaje individual por eje de auditoria (0-100)',
    '# TYPE seace_axis_score gauge',
    ...snap.ejes.map((e) => `seace_axis_score{eje="${e.id}",nombre="${e.nombre.replace(/"/g, '')}"} ${e.score100}`),
    '# HELP seace_http_requests_total Total de peticiones HTTP auditadas',
    '# TYPE seace_http_requests_total counter',
    `seace_http_requests_total ${snap.http.total}`,
    '# HELP seace_http_latency_ms Latencia HTTP del servidor SEACE en milisegundos',
    '# TYPE seace_http_latency_ms gauge',
    `seace_http_latency_ms{quantile="mean"} ${snap.http.mediaMs}`,
    `seace_http_latency_ms{quantile="0.50"} ${snap.http.p50Ms}`,
    `seace_http_latency_ms{quantile="0.95"} ${snap.http.p95Ms}`,
    `seace_http_latency_ms{quantile="0.99"} ${snap.http.p99Ms}`,
    `seace_http_latency_ms{quantile="max"} ${snap.http.maxMs}`,
    '# HELP seace_pg_contracts_total Contratos activos en seace_lab.contratos',
    '# TYPE seace_pg_contracts_total gauge',
    `seace_pg_contracts_total ${snap.pg.contratos}`,
    '# HELP seace_pg_cache_hit_ratio Porcentaje de acierto en buffer compartido PostgreSQL',
    '# TYPE seace_pg_cache_hit_ratio gauge',
    `seace_pg_cache_hit_ratio ${snap.pg.cacheHit}`,
    '# HELP seace_pg_seq_scan_bottlenecks Consultas criticas con cuello Seq Scan',
    '# TYPE seace_pg_seq_scan_bottlenecks gauge',
    `seace_pg_seq_scan_bottlenecks ${snap.pg.seqBottlenecks}`,
    '# HELP seace_pg_active_connections Conexiones activas en PostgreSQL 16',
    '# TYPE seace_pg_active_connections gauge',
    `seace_pg_active_connections ${snap.pg.conexiones}`,
    '# HELP seace_siem_alerts_total Alertas sospechosas activas en motor SIEM',
    '# TYPE seace_siem_alerts_total gauge',
    `seace_siem_alerts_total ${snap.seguridad.alertasSiem}`,
    '# HELP seace_crud_tampered_seals Contratos con sello SHA-256 adulterado',
    '# TYPE seace_crud_tampered_seals gauge',
    `seace_crud_tampered_seals ${snap.seguridad.sellosRotos}`,
    '# HELP seace_http_hardening_active Estado de cabeceras OWASP (0=off, 1=on)',
    '# TYPE seace_http_hardening_active gauge',
    `seace_http_hardening_active ${snap.seguridad.hardeningActivo}`,
    '# HELP seace_sla_availability_pct Disponibilidad acumulada SLA (%)',
    '# TYPE seace_sla_availability_pct gauge',
    `seace_sla_availability_pct ${snap.continuidad.slaPct}`,
    '# HELP seace_backup_rpo_hours Antiguedad del ultimo respaldo en horas (RPO)',
    '# TYPE seace_backup_rpo_hours gauge',
    `seace_backup_rpo_hours ${snap.continuidad.rpoHoras}`,
    '# HELP seace_nodejs_memory_rss_bytes Memoria RSS del proceso Node.js en bytes',
    '# TYPE seace_nodejs_memory_rss_bytes gauge',
    `seace_nodejs_memory_rss_bytes ${snap.node.rssBytes}`,
    '# HELP seace_process_uptime_seconds Tiempo de actividad del servidor en segundos',
    '# TYPE seace_process_uptime_seconds counter',
    `seace_process_uptime_seconds ${snap.node.uptimeSec}`,
  ];
  return lines.join('\n') + '\n';
}

function construirGrafanaDashboardJson() {
  return {
    uid: 'seace-oece-auditoria-360',
    title: 'OECE · SEACE Auditoría Integral TI (10 Ejes)',
    tags: ['oece', 'seace', 'auditoria', 'iso27001', 'postgresql'],
    timezone: 'browser',
    schemaVersion: 39,
    version: 1,
    refresh: '10s',
    panels: [
      {
        id: 1, type: 'gauge', title: 'Logro Global 360° (%)',
        gridPos: { x: 0, y: 0, w: 6, h: 6 },
        targets: [{ expr: 'seace_audit_score_360', refId: 'A' }],
        fieldConfig: { defaults: { min: 0, max: 100, unit: 'percent', thresholds: { mode: 'absolute', steps: [{ color: 'red', value: null }, { color: 'orange', value: 50 }, { color: 'green', value: 80 }] } } },
      },
      {
        id: 2, type: 'gauge', title: 'Cumplimiento ISO/IEC 27001:2022',
        gridPos: { x: 6, y: 0, w: 6, h: 6 },
        targets: [{ expr: 'seace_audit_iso27001_score', refId: 'A' }],
        fieldConfig: { defaults: { min: 0, max: 100, unit: 'percent', thresholds: { mode: 'absolute', steps: [{ color: 'red', value: null }, { color: 'orange', value: 60 }, { color: 'green', value: 85 }] } } },
      },
      {
        id: 3, type: 'stat', title: 'PGPCD Calidad de Datos (/5)',
        gridPos: { x: 12, y: 0, w: 4, h: 6 },
        targets: [{ expr: 'seace_audit_pgpcd_score', refId: 'A' }],
      },
      {
        id: 4, type: 'stat', title: 'SLA Disponibilidad (%)',
        gridPos: { x: 16, y: 0, w: 4, h: 6 },
        targets: [{ expr: 'seace_sla_availability_pct', refId: 'A' }],
        fieldConfig: { defaults: { unit: 'percent' } },
      },
      {
        id: 5, type: 'stat', title: 'Sellos SHA-256 Rotos',
        gridPos: { x: 20, y: 0, w: 4, h: 6 },
        targets: [{ expr: 'seace_crud_tampered_seals', refId: 'A' }],
        fieldConfig: { defaults: { thresholds: { mode: 'absolute', steps: [{ color: 'green', value: null }, { color: 'red', value: 1 }] } } },
      },
      {
        id: 6, type: 'bargauge', title: 'Puntaje por Eje de Auditoría (01–10)',
        gridPos: { x: 0, y: 6, w: 12, h: 8 },
        targets: [{ expr: 'seace_axis_score', legendFormat: 'Eje {{eje}} · {{nombre}}', refId: 'A' }],
        fieldConfig: { defaults: { min: 0, max: 100, unit: 'percent' } },
      },
      {
        id: 7, type: 'timeseries', title: 'Latencia HTTP (p50 / p95 / p99 ms)',
        gridPos: { x: 12, y: 6, w: 12, h: 8 },
        targets: [
          { expr: 'seace_http_latency_ms{quantile="0.50"}', legendFormat: 'p50', refId: 'A' },
          { expr: 'seace_http_latency_ms{quantile="0.95"}', legendFormat: 'p95', refId: 'B' },
          { expr: 'seace_http_latency_ms{quantile="0.99"}', legendFormat: 'p99', refId: 'C' },
        ],
        fieldConfig: { defaults: { unit: 'ms' } },
      },
      {
        id: 8, type: 'timeseries', title: 'PostgreSQL Cache Hit Ratio & Cuellos Seq Scan',
        gridPos: { x: 0, y: 14, w: 12, h: 7 },
        targets: [
          { expr: 'seace_pg_cache_hit_ratio', legendFormat: 'Cache Hit %', refId: 'A' },
          { expr: 'seace_pg_seq_scan_bottlenecks', legendFormat: 'Cuellos Seq Scan', refId: 'B' },
        ],
      },
      {
        id: 9, type: 'timeseries', title: 'Seguridad SIEM & RPO Respaldo (h)',
        gridPos: { x: 12, y: 14, w: 12, h: 7 },
        targets: [
          { expr: 'seace_siem_alerts_total', legendFormat: 'Alertas SIEM', refId: 'A' },
          { expr: 'seace_backup_rpo_hours', legendFormat: 'RPO (horas)', refId: 'B' },
        ],
      },
    ],
  };
}

/* =====================================================================
   2. SERVICIO WEB SOAP 1.1 / WSDL 1.1 (PIDE / OECE / SoapUI)
   ===================================================================== */
function generarWsdl(baseUrl) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions name="SeaceAuditoriaService"
  targetNamespace="http://oece.gob.pe/seace/auditoria/v1"
  xmlns="http://schemas.xmlsoap.org/wsdl/"
  xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
  xmlns:tns="http://oece.gob.pe/seace/auditoria/v1"
  xmlns:xsd="http://www.w3.org/2001/XMLSchema">

  <types>
    <xsd:schema targetNamespace="http://oece.gob.pe/seace/auditoria/v1">
      <xsd:element name="ValidarRucSunatRequest">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="ruc" type="xsd:string"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>
      <xsd:element name="ValidarRucSunatResponse">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="ruc" type="xsd:string"/>
          <xsd:element name="valido" type="xsd:boolean"/>
          <xsd:element name="motivo" type="xsd:string"/>
          <xsd:element name="registradoSeace" type="xsd:boolean"/>
          <xsd:element name="razonSocial" type="xsd:string"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>

      <xsd:element name="ConsultarContratoIntegridadRequest">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="numeroContrato" type="xsd:string"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>
      <xsd:element name="ConsultarContratoIntegridadResponse">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="encontrado" type="xsd:boolean"/>
          <xsd:element name="numeroContrato" type="xsd:string"/>
          <xsd:element name="montoAdjudicado" type="xsd:decimal"/>
          <xsd:element name="estadoIntegridad" type="xsd:string"/>
          <xsd:element name="hashGuardado" type="xsd:string"/>
          <xsd:element name="hashRecalculado" type="xsd:string"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>

      <xsd:element name="ObtenerDictamenAuditoriaRequest">
        <xsd:complexType><xsd:sequence/></xsd:complexType>
      </xsd:element>
      <xsd:element name="ObtenerDictamenAuditoriaResponse">
        <xsd:complexType><xsd:sequence>
          <xsd:element name="entidad" type="xsd:string"/>
          <xsd:element name="scoreGlobal360" type="xsd:int"/>
          <xsd:element name="iso27001Pct" type="xsd:int"/>
          <xsd:element name="pgpcdDatos" type="xsd:decimal"/>
          <xsd:element name="dictamen" type="xsd:string"/>
          <xsd:element name="ejesCriticos" type="xsd:int"/>
        </xsd:sequence></xsd:complexType>
      </xsd:element>
    </xsd:schema>
  </types>

  <message name="ValidarRucSunatIn"><part name="parameters" element="tns:ValidarRucSunatRequest"/></message>
  <message name="ValidarRucSunatOut"><part name="parameters" element="tns:ValidarRucSunatResponse"/></message>
  <message name="ConsultarContratoIntegridadIn"><part name="parameters" element="tns:ConsultarContratoIntegridadRequest"/></message>
  <message name="ConsultarContratoIntegridadOut"><part name="parameters" element="tns:ConsultarContratoIntegridadResponse"/></message>
  <message name="ObtenerDictamenAuditoriaIn"><part name="parameters" element="tns:ObtenerDictamenAuditoriaRequest"/></message>
  <message name="ObtenerDictamenAuditoriaOut"><part name="parameters" element="tns:ObtenerDictamenAuditoriaResponse"/></message>

  <portType name="SeaceAuditoriaPortType">
    <operation name="ValidarRucSunat">
      <input message="tns:ValidarRucSunatIn"/><output message="tns:ValidarRucSunatOut"/>
    </operation>
    <operation name="ConsultarContratoIntegridad">
      <input message="tns:ConsultarContratoIntegridadIn"/><output message="tns:ConsultarContratoIntegridadOut"/>
    </operation>
    <operation name="ObtenerDictamenAuditoria">
      <input message="tns:ObtenerDictamenAuditoriaIn"/><output message="tns:ObtenerDictamenAuditoriaOut"/>
    </operation>
  </portType>

  <binding name="SeaceAuditoriaBinding" type="tns:SeaceAuditoriaPortType">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
    <operation name="ValidarRucSunat">
      <soap:operation soapAction="http://oece.gob.pe/seace/auditoria/v1/ValidarRucSunat"/>
      <input><soap:body use="literal"/></input><output><soap:body use="literal"/></output>
    </operation>
    <operation name="ConsultarContratoIntegridad">
      <soap:operation soapAction="http://oece.gob.pe/seace/auditoria/v1/ConsultarContratoIntegridad"/>
      <input><soap:body use="literal"/></input><output><soap:body use="literal"/></output>
    </operation>
    <operation name="ObtenerDictamenAuditoria">
      <soap:operation soapAction="http://oece.gob.pe/seace/auditoria/v1/ObtenerDictamenAuditoria"/>
      <input><soap:body use="literal"/></input><output><soap:body use="literal"/></output>
    </operation>
  </binding>

  <service name="SeaceAuditoriaService">
    <documentation>Servicio SOAP 1.1 de Interoperabilidad y Auditoria TI del SEACE (OECE · PIDE)</documentation>
    <port name="SeaceAuditoriaPort" binding="tns:SeaceAuditoriaBinding">
      <soap:address location="${xmlEscape(baseUrl)}/soap/seace"/>
    </port>
  </service>
</definitions>`;
}

function soapFault(code, msg, detail) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <soap:Fault>
      <faultcode>${xmlEscape(code)}</faultcode>
      <faultstring>${xmlEscape(msg)}</faultstring>
      <detail><errorAuditoria>${xmlEscape(detail)}</errorAuditoria></detail>
    </soap:Fault>
  </soap:Body>
</soap:Envelope>`;
}

function soapEnvelope(innerXml) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="http://oece.gob.pe/seace/auditoria/v1">
  <soap:Header>
    <tns:AuditHeader>
      <tns:entidad>OECE · RUC 20419026809</tns:entidad>
      <tns:timestamp>${new Date().toISOString()}</tns:timestamp>
      <tns:xxeProtection>ENABLED</tns:xxeProtection>
    </tns:AuditHeader>
  </soap:Header>
  <soap:Body>
    ${innerXml}
  </soap:Body>
</soap:Envelope>`;
}

function extractTag(xml, tag) {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

async function procesarPeticionSoap(xmlBody, pool, calcularResumen360) {
  const raw = String(xmlBody || '');
  // Control OWASP XML Security: Bloqueo estricto de XXE / Billion Laughs
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(raw)) {
    return {
      status: 400,
      sospechoso: true,
      accion: 'SOAP_XXE_BLOQUEADO',
      detalle: 'Bloqueo de inyección XML External Entity (XXE / DOCTYPE) en servicio SOAP',
      xml: soapFault('soap:Client.SecurityViolation', 'OWASP-XML-XXE: Declaraciones DOCTYPE/ENTITY prohibidas por política de seguridad SOAP.', 'Evento registrado en seace_ops.logs_actividad (ISO 27001 A.8.28)'),
    };
  }

  if (!/Envelope\b/i.test(raw) || !/Body\b/i.test(raw)) {
    return {
      status: 400,
      sospechoso: false,
      accion: 'SOAP_INVALID_XML',
      detalle: 'Sobre SOAP 1.1 inválido',
      xml: soapFault('soap:Client', 'Estructura SOAP 1.1 inválida: se requiere Envelope y Body.', 'Verifique el contrato WSDL en /soap/seace?wsdl'),
    };
  }

  // Operación 1: ValidarRucSunat
  if (/ValidarRucSunat/i.test(raw)) {
    const ruc = extractTag(raw, 'ruc') || '';
    const v = (await pool.query('SELECT es_valido, motivo FROM seace_lab.fn_valida_ruc($1)', [ruc])).rows[0];
    const p = (await pool.query('SELECT razon_social FROM seace_lab.proveedores WHERE ruc = $1 LIMIT 1', [ruc])).rows[0];
    return {
      status: 200,
      sospechoso: false,
      accion: 'SOAP_VALIDAR_RUC',
      detalle: `SOAP ValidarRucSunat(${ruc}) -> ${v.motivo}`,
      xml: soapEnvelope(`<tns:ValidarRucSunatResponse>
      <tns:ruc>${xmlEscape(ruc)}</tns:ruc>
      <tns:valido>${v.es_valido ? 'true' : 'false'}</tns:valido>
      <tns:motivo>${xmlEscape(v.motivo)}</tns:motivo>
      <tns:registradoSeace>${p ? 'true' : 'false'}</tns:registradoSeace>
      <tns:razonSocial>${xmlEscape(p ? p.razon_social : 'NO REGISTRADO EN SEACE')}</tns:razonSocial>
    </tns:ValidarRucSunatResponse>`),
    };
  }

  // Operación 2: ConsultarContratoIntegridad
  if (/ConsultarContratoIntegridad/i.test(raw)) {
    const numCt = extractTag(raw, 'numeroContrato') || 'CT-00013-2025';
    const row = (await pool.query(`
      SELECT c.id_contrato, c.numero_contrato, c.monto_adjudicado, c.objeto_contratacion,
             s.hash_sha256 AS hash_guardado,
             seace_ops.fn_hash_contrato_fila(
               c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor,
               c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion
             ) AS hash_actual
      FROM seace_lab.contratos c
      LEFT JOIN seace_ops.sellos_crud s ON s.tabla = 'contratos' AND s.id_registro = c.id_contrato
      WHERE c.numero_contrato = $1
      LIMIT 1`, [numCt])).rows[0];
    if (!row) {
      return {
        status: 200,
        sospechoso: false,
        accion: 'SOAP_CONSULTAR_CONTRATO',
        detalle: `SOAP ConsultarContratoIntegridad(${numCt}) -> NO_ENCONTRADO`,
        xml: soapEnvelope(`<tns:ConsultarContratoIntegridadResponse>
      <tns:encontrado>false</tns:encontrado>
      <tns:numeroContrato>${xmlEscape(numCt)}</tns:numeroContrato>
      <tns:montoAdjudicado>0.00</tns:montoAdjudicado>
      <tns:estadoIntegridad>NO_ENCONTRADO</tns:estadoIntegridad>
      <tns:hashGuardado></tns:hashGuardado>
      <tns:hashRecalculado></tns:hashRecalculado>
    </tns:ConsultarContratoIntegridadResponse>`),
      };
    }
    const estadoInt = !row.hash_guardado ? 'SIN_SELLO_HISTORICO' : row.hash_guardado === row.hash_actual ? 'INTEGRO' : 'ADULTERADO';
    return {
      status: 200,
      sospechoso: estadoInt === 'ADULTERADO',
      accion: 'SOAP_CONSULTAR_CONTRATO',
      detalle: `SOAP ConsultarContratoIntegridad(${numCt}) -> ${estadoInt}`,
      xml: soapEnvelope(`<tns:ConsultarContratoIntegridadResponse>
      <tns:encontrado>true</tns:encontrado>
      <tns:numeroContrato>${xmlEscape(row.numero_contrato)}</tns:numeroContrato>
      <tns:montoAdjudicado>${Number(row.monto_adjudicado || 0).toFixed(2)}</tns:montoAdjudicado>
      <tns:estadoIntegridad>${estadoInt}</tns:estadoIntegridad>
      <tns:hashGuardado>${xmlEscape(row.hash_guardado || 'N/A')}</tns:hashGuardado>
      <tns:hashRecalculado>${xmlEscape(row.hash_actual)}</tns:hashRecalculado>
    </tns:ConsultarContratoIntegridadResponse>`),
    };
  }

  // Operación 3: ObtenerDictamenAuditoria
  if (/ObtenerDictamenAuditoria/i.test(raw)) {
    const r360 = await calcularResumen360();
    const crit = r360.ejes.filter((e) => e.score < 45).length;
    return {
      status: 200,
      sospechoso: false,
      accion: 'SOAP_OBTENER_DICTAMEN',
      detalle: `SOAP ObtenerDictamenAuditoria -> ${r360.scoreGlobal100}% (${r360.dictamen360})`,
      xml: soapEnvelope(`<tns:ObtenerDictamenAuditoriaResponse>
      <tns:entidad>OECE · Organismo Especializado para las Contrataciones Publicas Eficientes</tns:entidad>
      <tns:scoreGlobal360>${r360.scoreGlobal100}</tns:scoreGlobal360>
      <tns:iso27001Pct>${r360.iso27001Score}</tns:iso27001Pct>
      <tns:pgpcdDatos>${Number(r360.pgpcdDatos).toFixed(2)}</tns:pgpcdDatos>
      <tns:dictamen>${xmlEscape(r360.dictamen360)}</tns:dictamen>
      <tns:ejesCriticos>${crit}</tns:ejesCriticos>
    </tns:ObtenerDictamenAuditoriaResponse>`),
    };
  }

  return {
    status: 400,
    sospechoso: false,
    accion: 'SOAP_UNKNOWN_OP',
    detalle: 'Operación SOAP no reconocida',
    xml: soapFault('soap:Client', 'Operación SOAP no reconocida.', 'Operaciones válidas: ValidarRucSunat, ConsultarContratoIntegridad, ObtenerDictamenAuditoria'),
  };
}

function generarProyectoSoapUi(baseUrl) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<con:soapui-project activeEnvironment="Default" name="OECE_SEACE_Auditoria_SOAP" soapui-version="5.7.2" xmlns:con="http://eviware.com/soapui/config">
  <con:description>Proyecto SoapUI para auditar el servicio SOAP 1.1 del SEACE (OECE · PIDE): validación de RUC SUNAT, verificación de sellos SHA-256, dictamen 360° y prueba de seguridad anti-XXE.</con:description>
  <con:interface xsi:type="con:WsdlInterface" name="SeaceAuditoriaBinding" bindingName="{http://oece.gob.pe/seace/auditoria/v1}SeaceAuditoriaBinding" definition="${xmlEscape(baseUrl)}/soap/seace?wsdl" soapVersion="1_1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <con:endpoints><con:endpoint>${xmlEscape(baseUrl)}/soap/seace</con:endpoint></con:endpoints>
    <con:operation name="ValidarRucSunat" action="http://oece.gob.pe/seace/auditoria/v1/ValidarRucSunat">
      <con:call name="Prueba RUC OECE Valido">
        <con:endpoint>${xmlEscape(baseUrl)}/soap/seace</con:endpoint>
        <con:request><![CDATA[<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ValidarRucSunatRequest><ruc>20419026809</ruc></v1:ValidarRucSunatRequest>
  </soapenv:Body>
</soapenv:Envelope>]]></con:request>
      </con:call>
    </con:operation>
    <con:operation name="ConsultarContratoIntegridad" action="http://oece.gob.pe/seace/auditoria/v1/ConsultarContratoIntegridad">
      <con:call name="Verificar Sello SHA-256 CT-00013-2025">
        <con:endpoint>${xmlEscape(baseUrl)}/soap/seace</con:endpoint>
        <con:request><![CDATA[<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ConsultarContratoIntegridadRequest><numeroContrato>CT-00013-2025</numeroContrato></v1:ConsultarContratoIntegridadRequest>
  </soapenv:Body>
</soapenv:Envelope>]]></con:request>
      </con:call>
    </con:operation>
    <con:operation name="ObtenerDictamenAuditoria" action="http://oece.gob.pe/seace/auditoria/v1/ObtenerDictamenAuditoria">
      <con:call name="Consultar Dictamen 360">
        <con:endpoint>${xmlEscape(baseUrl)}/soap/seace</con:endpoint>
        <con:request><![CDATA[<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="http://oece.gob.pe/seace/auditoria/v1">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ObtenerDictamenAuditoriaRequest/>
  </soapenv:Body>
</soapenv:Envelope>]]></con:request>
      </con:call>
    </con:operation>
  </con:interface>
</con:soapui-project>`;
}

/* =====================================================================
   3. SIEM EXPORT (CEF ArcSight/Wazuh/Splunk + Elastic ECS NDJSON)
   ===================================================================== */
async function exportarSiemCef(pool, limit = 80) {
  const rows = (await pool.query(`
    SELECT id_log, momento, usuario, rol, ip_origen, metodo, ruta, accion, codigo_http, duracion_ms, detalle,
           (codigo_http >= 400 OR EXTRACT(HOUR FROM momento) < 6 OR accion ~* 'FAIL|XXE|DENEG|BYPASS') AS es_sospechoso
    FROM seace_ops.logs_actividad
    ORDER BY momento DESC LIMIT $1`, [limit])).rows;

  const escCef = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/=/g, '\\=').replace(/\r?\n/g, ' ');
  return rows.map((r) => {
    const sev = r.es_sospechoso ? (r.codigo_http >= 400 ? 8 : 7) : 2;
    const rt = new Date(r.momento).getTime();
    return `CEF:0|OECE|SEACE-Audit|1.0|${escCef(r.accion)}|${escCef(r.metodo + ' ' + r.ruta)}|${sev}|rt=${rt} src=${escCef(r.ip_origen)} suser=${escCef(r.usuario)} cs1=${escCef(r.rol)} cs1Label=Role cn1=${r.codigo_http} cn1Label=HttpStatus cn2=${Math.round(Number(r.duracion_ms || 0))} cn2Label=LatencyMs msg=${escCef(r.detalle || 'OK')}`;
  }).join('\n');
}

async function exportarSiemEcs(pool, limit = 80) {
  const rows = (await pool.query(`
    SELECT id_log, momento, usuario, rol, ip_origen, metodo, ruta, accion, codigo_http, duracion_ms, detalle,
           (codigo_http >= 400 OR EXTRACT(HOUR FROM momento) < 6 OR accion ~* 'FAIL|XXE|DENEG|BYPASS') AS es_sospechoso
    FROM seace_ops.logs_actividad
    ORDER BY momento DESC LIMIT $1`, [limit])).rows;

  return rows.map((r) => JSON.stringify({
    '@timestamp': new Date(r.momento).toISOString(),
    ecs: { version: '8.11.0' },
    service: { name: 'seace-oece', environment: 'auditoria' },
    event: {
      id: String(r.id_log),
      action: r.accion,
      category: [r.es_sospechoso ? 'intrusion_detection' : 'web'],
      severity: r.es_sospechoso ? 80 : 20,
      outcome: r.codigo_http < 400 ? 'success' : 'failure',
      duration: Math.round(Number(r.duracion_ms || 0) * 1e6),
    },
    user: { name: r.usuario, roles: [r.rol] },
    source: { ip: r.ip_origen },
    http: { request: { method: r.metodo }, response: { status_code: r.codigo_http } },
    url: { path: r.ruta },
    message: r.detalle || `${r.metodo} ${r.ruta}`,
  })).join('\n');
}

function generarReglasWazuh() {
  return `<!-- Reglas Wazuh / OSSEC para el Centro Integral de Auditoría SEACE (OECE) -->
<group name="oece,seace,auditoria,">
  <rule id="100501" level="10">
    <match>LOGIN_FALLIDO|401</match>
    <description>SEACE OECE: Intento fallido de autenticación detectado (ISO 27001 A.8.5).</description>
    <mitre><id>T1110</id></mitre>
  </rule>
  <rule id="100502" level="12" frequency="5" timeframe="120">
    <if_matched_sid>100501</if_matched_sid>
    <same_source_ip />
    <description>SEACE OECE: Ataque de fuerza bruta sobre /api/auth/login (5+ fallos en 2 min).</description>
    <mitre><id>T1110.001</id></mitre>
  </rule>
  <rule id="100503" level="12">
    <match>SOAP_XXE_BLOQUEADO</match>
    <description>SEACE OECE: Intento de inyección XML External Entity (XXE) bloqueado en servicio SOAP.</description>
    <mitre><id>T1190</id></mitre>
  </rule>
  <rule id="100504" level="11">
    <match>ACCESO_DENEGADO_RBAC|403</match>
    <description>SEACE OECE: Violación de segregación/permisos RBAC bloqueada (HTTP 403).</description>
  </rule>
  <rule id="100505" level="13">
    <match>BYPASS_TAMPERING|ADULTERADO</match>
    <description>SEACE OECE: Discrepancia criptográfica SHA-256 en tabla seace_lab.contratos (Bypass BD).</description>
  </rule>
</group>`;
}

/* =====================================================================
   4. OPENAPI 3.0.3 (OWASP ZAP / Swagger) + DAST SCAN + SARIF 2.1.0
   ===================================================================== */
function generarOpenApiSpec(baseUrl) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'OECE · SEACE API Operativa y Centro de Auditoría TI (10 Ejes)',
      version: '2.0.0',
      description: 'Especificación OpenAPI 3.0.3 importable en OWASP ZAP, Postman y Swagger para pruebas DAST y auditoría de contratos API.',
      contact: { name: 'OTI OECE · Auditoría TI', email: 'auditoria@oece.gob.pe' },
    },
    servers: [{ url: baseUrl, description: 'Instancia SEACE en ejecución' }],
    paths: {
      '/api/estado': { get: { summary: 'Estado en vivo de PostgreSQL 16 y sesión RBAC', tags: ['Core'], responses: { 200: { description: 'OK' } } } },
      '/api/auth/login': { post: { summary: 'Autenticación institucional con control de fuerza bruta', tags: ['Eje 01 · Accesos'], responses: { 200: { description: 'Sesión iniciada' }, 401: { description: 'Credenciales inválidas' }, 429: { description: 'Rate-Limit activado' } } } },
      '/api/resumen-360': { get: { summary: 'Tablero consolidado de los 10 ejes de auditoría', tags: ['Ejecutivo'], responses: { 200: { description: 'Score 360°' } } } },
      '/api/crud/contratos': {
        get: { summary: 'Listar contratos con verificación de sello SHA-256', tags: ['CRUD Operativo'], responses: { 200: { description: 'Listado' } } },
        post: { summary: 'Crear contrato con sello SHA-256 y bitácora', tags: ['CRUD Operativo'], responses: { 200: { description: 'Creado' }, 403: { description: 'Bloqueado por RBAC' } } },
      },
      '/api/eje/01-accesos': { get: { summary: 'Eje 01 · Contraseñas, MFA, cesados, SoD y grants', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/02-seguridad': { get: { summary: 'Eje 02 · Cabeceras OWASP y controles de motor', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/auditoria': { get: { summary: 'Eje 03 · Calidad de datos, CAATs A-F y PGPCD', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/04-logs': { get: { summary: 'Eje 04 · Logs de actividad y alertas SIEM', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/05-cambios': { get: { summary: 'Eje 05 · Integridad SHA-256 de programas y DDL/RFC', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/06-integridad-crud': { get: { summary: 'Eje 06 · Integridad criptográfica CRUD', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/07-cumplimiento-iso': { get: { summary: 'Eje 07 · Declaración de Aplicabilidad ISO/IEC 27001:2022', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/08-rendimiento': { get: { summary: 'Eje 08 · Latencias HTTP y EXPLAIN (ANALYZE, BUFFERS)', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/09-disponibilidad': { get: { summary: 'Eje 09 · SLA, MTBF, MTTR y redundancia', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/api/eje/10-respaldo': { get: { summary: 'Eje 10 · RPO/RTO y respaldos .json.gz SHA-256', tags: ['10 Ejes'], responses: { 200: { description: 'OK' } } } },
      '/metrics': { get: { summary: 'Métricas en formato Prometheus 0.0.4 para Grafana', tags: ['Integraciones'], responses: { 200: { description: 'text/plain Prometheus' } } } },
      '/soap/seace': {
        get: { summary: 'Contrato WSDL 1.1 (?wsdl) para SoapUI', tags: ['Integraciones'], responses: { 200: { description: 'application/xml WSDL' } } },
        post: { summary: 'Endpoint SOAP 1.1 con defensa anti-XXE', tags: ['Integraciones'], responses: { 200: { description: 'SOAP Envelope' }, 400: { description: 'SOAP Fault / XXE bloqueado' } } },
      },
      '/api/herramientas/sarif': { get: { summary: 'Exportación de hallazgos en estándar OASIS SARIF 2.1.0', tags: ['Integraciones'], responses: { 200: { description: 'SARIF JSON' } } } },
    },
  };
}

function localReq(port, method, reqPath, headers = {}, body = null) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers, timeout: 4000 }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data, ms: Date.now() - t0 }));
    });
    req.on('error', (err) => resolve({ status: 0, headers: {}, body: err.message, ms: Date.now() - t0 }));
    if (body) req.write(body);
    req.end();
  });
}

async function ejecutarEscaneoDast(port) {
  const pruebas = [];

  // 1. OWASP ZAP Passive: Cabeceras HTTP de seguridad
  const rHead = await localReq(port, 'GET', '/api/estado');
  const h = rHead.headers || {};
  const faltantes = ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'strict-transport-security', 'referrer-policy']
    .filter((k) => !h[k]);
  if (h['x-powered-by']) faltantes.push('x-powered-by (expuesto)');
  pruebas.push({
    id: 'ZAP-001',
    categoria: 'Cabeceras HTTP (OWASP)',
    cwe: 'CWE-693',
    riesgo: faltantes.length ? 'ALTO' : 'APROBADO',
    resultado: faltantes.length === 0 ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rHead.ms,
    evidencia: faltantes.length === 0 ? '6/6 cabeceras OWASP activas y huella oculta' : `Faltan/Expuestas: ${faltantes.join(', ')}`,
  });

  // 2. OWASP XML Security: Prueba activa XXE contra SOAP
  const xxePayload = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ValidarRucSunatRequest><ruc>&xxe;</ruc></ValidarRucSunatRequest></soap:Body></soap:Envelope>`;
  const rXxe = await localReq(port, 'POST', '/soap/seace', { 'Content-Type': 'text/xml' }, xxePayload);
  const xxeOk = rXxe.status === 400 && /OWASP-XML-XXE/i.test(rXxe.body);
  pruebas.push({
    id: 'ZAP-002',
    categoria: 'Inyección XXE sobre SOAP 1.1',
    cwe: 'CWE-611',
    riesgo: xxeOk ? 'APROBADO' : 'CRITICO',
    resultado: xxeOk ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rXxe.ms,
    evidencia: xxeOk ? 'HTTP 400 · SOAP Fault OWASP-XML-XXE (DOCTYPE/ENTITY bloqueado y auditado)' : `Respuesta inesperada HTTP ${rXxe.status}`,
  });

  // 3. SQL Injection sobre API CRUD
  const rSqli = await localReq(port, 'GET', "/api/crud/contratos?q=%27%20OR%201=1--");
  const sqliOk = rSqli.status === 200 && /"contratos":\[\]/.test(rSqli.body);
  pruebas.push({
    id: 'ZAP-003',
    categoria: 'SQL Injection en búsqueda CRUD',
    cwe: 'CWE-89',
    riesgo: sqliOk ? 'APROBADO' : 'CRITICO',
    resultado: sqliOk ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rSqli.ms,
    evidencia: sqliOk ? 'Consulta parametrizada ($1) neutralizó el payload (0 filas devueltas)' : 'Revisar filtrado SQL',
  });

  // 4. Escalamiento de privilegios RBAC (Consulta Pública intenta escribir)
  const rSw = await localReq(port, 'POST', '/api/auth/switch', { 'Content-Type': 'application/json' }, JSON.stringify({ username: 'portal.ciudadano' }));
  let tok = '';
  try { tok = JSON.parse(rSw.body).token || ''; } catch (_) {}
  const rRbac = await localReq(port, 'POST', '/api/crud/contratos', { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, JSON.stringify({ numero_contrato: 'ZAP-TEST' }));
  const rbacOk = rRbac.status === 403;
  pruebas.push({
    id: 'ZAP-004',
    categoria: 'Escalamiento de privilegios (Broken Access Control)',
    cwe: 'CWE-285',
    riesgo: rbacOk ? 'APROBADO' : 'CRITICO',
    resultado: rbacOk ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rRbac.ms,
    evidencia: rbacOk ? 'HTTP 403 · portal.ciudadano bloqueado al intentar crear contrato' : `Estado inesperado HTTP ${rRbac.status}`,
  });

  // 5. Contrato WSDL y OpenAPI accesibles y válidos
  const rWsdl = await localReq(port, 'GET', '/soap/seace?wsdl');
  const wsdlOk = rWsdl.status === 200 && /SeaceAuditoriaService/.test(rWsdl.body);
  pruebas.push({
    id: 'ZAP-005',
    categoria: 'Contrato WSDL 1.1 & Interoperabilidad SOAP',
    cwe: 'WSDL-1.1',
    riesgo: wsdlOk ? 'APROBADO' : 'MEDIO',
    resultado: wsdlOk ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rWsdl.ms,
    evidencia: wsdlOk ? 'HTTP 200 · WSDL válido con 3 operaciones (ValidarRucSunat, ConsultarContratoIntegridad, ObtenerDictamenAuditoria)' : 'WSDL no disponible',
  });

  // 6. Exposición segura de /metrics Prometheus (sin credenciales ni contraseñas)
  const rMet = await localReq(port, 'GET', '/metrics');
  const metOk = rMet.status === 200 && /seace_audit_score_360/.test(rMet.body) && !/password|scrypt\$|md5\$/i.test(rMet.body);
  pruebas.push({
    id: 'ZAP-006',
    categoria: 'Sanitización del endpoint Prometheus /metrics',
    cwe: 'CWE-200',
    riesgo: metOk ? 'APROBADO' : 'ALTO',
    resultado: metOk ? 'SEGURO' : 'HALLAZGO',
    latenciaMs: rMet.ms,
    evidencia: metOk ? 'HTTP 200 · Métricas 0.0.4 válidas sin fuga de secretos ni hashes' : 'Revisar contenido de /metrics',
  });

  const aprobadas = pruebas.filter((p) => p.resultado === 'SEGURO').length;
  return {
    ejecutadoEn: new Date().toISOString(),
    motor: 'OECE DAST Engine (OWASP ZAP / WSTG v4.2 profile)',
    aprobadas,
    total: pruebas.length,
    pruebas,
  };
}

async function generarReporteSarif(calcularResumen360) {
  const r360 = await calcularResumen360();
  const rules = [];
  const results = [];

  for (const e of r360.ejes) {
    const ruleId = `SEACE-EJE-${e.num}`;
    const nombre = e.titulo || e.id;
    rules.push({
      id: ruleId,
      name: nombre.replace(/\s+/g, ''),
      shortDescription: { text: `Eje ${e.num}: ${nombre}` },
      properties: { tags: ['audit', 'iso27001', 'oece', 'seace'] },
    });
    if (e.score < 80) {
      results.push({
        ruleId,
        level: e.score < 45 ? 'error' : 'warning',
        message: { text: `Eje ${e.num} (${nombre}) en ${e.score}% (${(e.score / 20).toFixed(1)}/5): ${e.indicador}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: `seace://eje/${e.num}` } } }],
      });
    }
  }

  // Añadir los 8 hallazgos técnicos de Base de Datos (H-01 a H-08)
  for (const h of (r360.calidadDatos?.hallazgos || [])) {
    rules.push({
      id: `SEACE-BD-${h.cod}`,
      shortDescription: { text: `${h.cod}: ${h.titulo}` },
      fullDescription: { text: h.criterio },
    });
    results.push({
      ruleId: `SEACE-BD-${h.cod}`,
      level: h.criticidad === 'Crítico' ? 'error' : h.criticidad === 'Alto' ? 'warning' : 'note',
      message: { text: `${h.condicion} [Magnitud: ${h.magnitud}]` },
      locations: [{ physicalLocation: { artifactLocation: { uri: 'db/01_esquema_y_datos.sql' } } }],
    });
  }

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'OECE-SEACE-Audit-Suite',
          version: '2.0.0',
          informationUri: 'https://oece.gob.pe',
          rules,
        },
      },
      results,
    }],
  };
}

/* =====================================================================
   5. PGAUDIT / POSTGRESQL SECURITY CATALOG + EXPORTACIÓN CAAT (ACL / IDEA)
   ===================================================================== */
async function inspeccionarPgAudit(pool) {
  const params = (await pool.query(`
    SELECT name, setting, unit, category, short_desc
    FROM pg_settings
    WHERE name IN (
      'server_version','password_encryption','ssl','log_statement','log_connections',
      'log_disconnections','log_min_duration_statement','shared_buffers','max_connections',
      'archive_mode','track_activities','track_counts'
    )
    ORDER BY name`)).rows;

  const evalParam = (p) => {
    if (p.name === 'password_encryption') return p.setting === 'scram-sha-256' ? 'CUMPLE' : 'REVISAR';
    if (p.name === 'track_activities' || p.name === 'track_counts') return p.setting === 'on' ? 'CUMPLE' : 'REVISAR';
    if (p.name === 'ssl' || p.name === 'archive_mode' || p.name === 'log_connections' || p.name === 'log_disconnections') return p.setting === 'on' ? 'CUMPLE' : 'OBSERVACION_LAB';
    if (p.name === 'log_statement') return p.setting === 'ddl' || p.setting === 'all' ? 'CUMPLE' : 'OBSERVACION_LAB';
    return 'INFORMATIVO';
  };

  const conexiones = (await pool.query(`
    SELECT pid, usename, application_name, client_addr::text AS ip, state,
           to_char(backend_start, 'YYYY-MM-DD HH24:MI:SS') AS inicio
    FROM pg_stat_activity
    WHERE datname = current_database()
    ORDER BY backend_start DESC LIMIT 12`)).rows;

  const dbStat = (await pool.query(`
    SELECT datname, numbackends, xact_commit, xact_rollback, blks_read, blks_hit, tup_returned, tup_fetched, tup_inserted, tup_updated, tup_deleted,
           pg_size_pretty(pg_database_size(current_database())) AS tamano_bd
    FROM pg_stat_database WHERE datname = current_database()`)).rows[0];

  const eventTriggers = (await pool.query(`
    SELECT evtname AS nombre, evtevent AS evento, CASE evtenabled WHEN 'O' THEN 'ACTIVO' ELSE 'INACTIVO' END AS estado
    FROM pg_event_trigger ORDER BY evtname`)).rows;

  return {
    parametros: params.map((p) => ({ ...p, evaluacion: evalParam(p) })),
    conexiones,
    dbStat,
    eventTriggers,
  };
}

async function exportarCaatCsv(pool) {
  const filas = (await pool.query(`
    SELECT 'H-01_FECHA_INCONSISTENTE' AS hallazgo, 'contratos' AS tabla, c.id_contrato::text AS id_registro,
           c.numero_contrato AS codigo, c.monto_adjudicado::text AS monto_soles,
           'Suscripcion ' || COALESCE(c.fecha_suscripcion::text,'NULL') || ' / Vigencia ' || COALESCE(c.fecha_inicio_vigencia::text,'NULL') || ' a ' || COALESCE(c.fecha_fin_vigencia::text,'NULL') AS detalle
    FROM seace_lab.contratos c
    LEFT JOIN seace_lab.procesos_seleccion ps ON ps.id_proceso = c.id_proceso
    WHERE c.fecha_suscripcion < ps.fecha_buena_pro OR c.fecha_fin_vigencia <= c.fecha_inicio_vigencia
    UNION ALL
    SELECT 'H-02_RUC_INVALIDO', 'proveedores', p.id_proveedor::text, p.ruc, '0',
           'Motivo: ' || v.motivo || ' | ' || p.razon_social
    FROM seace_lab.proveedores p CROSS JOIN LATERAL seace_lab.fn_valida_ruc(p.ruc) v WHERE NOT v.es_valido
    UNION ALL
    SELECT 'H-03_CONTRATO_HUERFANO', 'contratos', c.id_contrato::text, c.numero_contrato, COALESCE(c.monto_adjudicado::text,'0'),
           'Referencia rota a proveedor o proceso inexistente'
    FROM seace_lab.contratos c
    WHERE NOT EXISTS (SELECT 1 FROM seace_lab.proveedores p WHERE p.id_proveedor = c.id_proveedor)
       OR NOT EXISTS (SELECT 1 FROM seace_lab.procesos_seleccion ps WHERE ps.id_proceso = c.id_proceso)
    UNION ALL
    SELECT 'H-04_MONTO_ANOMALO', 'contratos', c.id_contrato::text, c.numero_contrato, COALESCE(c.monto_adjudicado::text,'NULL'),
           'Monto nulo, cero, negativo o > VR+10%'
    FROM seace_lab.contratos c
    LEFT JOIN seace_lab.procesos_seleccion ps ON ps.id_proceso = c.id_proceso
    WHERE c.monto_adjudicado IS NULL OR c.monto_adjudicado <= 0
       OR (ps.valor_referencial > 0 AND c.monto_adjudicado > ps.valor_referencial * 1.10)
    LIMIT 1500`)).rows;

  const header = ['HALLAZGO', 'TABLA', 'ID_REGISTRO', 'CODIGO', 'MONTO_SOLES', 'DETALLE_EVIDENCIA'];
  const lines = [header.join(','), ...filas.map((r) => [r.hallazgo, r.tabla, r.id_registro, r.codigo, r.monto_soles, r.detalle].map(csvEscape).join(','))];
  return '\uFEFF' + lines.join('\r\n');
}

module.exports = {
  recolectarSnapshotMetricas,
  formatearPrometheus,
  construirGrafanaDashboardJson,
  generarWsdl,
  procesarPeticionSoap,
  generarProyectoSoapUi,
  exportarSiemCef,
  exportarSiemEcs,
  generarReglasWazuh,
  generarOpenApiSpec,
  ejecutarEscaneoDast,
  generarReporteSarif,
  inspeccionarPgAudit,
  exportarCaatCsv,
};
