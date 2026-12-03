'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const { Pool } = require('pg');

const { FN_VALIDA_RUC, VALIDACIONES, METRICAS, BENFORD_SQL } = require('./queries');
const { FACTORES, CHECKLIST, FICHAS, PLAN_ACCION, OBJETIVOS } = require('./informe');
const { PRUEBAS_RECHAZO, ejecutarPruebas } = require('./pruebas');
const { crearMiddlewares } = require('./middleware');
const {
  auditarEje01Accesos,
  auditarEje02Seguridad,
  ejecutarSimulacionSeguridad,
} = require('./audits/eje01_02_seguridad');
const {
  sincronizarManifiestoBase,
  auditarEje04Logs,
  auditarEje05Cambios,
  alternarSimulacionPrograma,
  auditarEje06IntegridadCrud,
  listarContratosCrud,
  crearContratoCrud,
  actualizarContratoCrud,
  eliminarContratoCrud,
  simularBypassTamperingBd,
} = require('./audits/eje04_05_06_logs_cambios_crud');
const {
  auditarEje07Iso27001,
  auditarEje08Rendimiento,
  optimizarIndicesRendimiento,
  auditarEje09Disponibilidad,
  simularEventoDisponibilidad,
  auditarEje10Respaldo,
  ejecutarRespaldoReal,
  probarRestauracionRto,
} = require('./audits/eje07_08_09_10');
const {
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
} = require('./audits/herramientas');

const PORT = process.env.PORT || 3000;
const DSN = process.env.SEACE_LAB_DSN || 'postgres://postgres:seace_lab@localhost:5433/postgres';
const ROOT_DIR = path.join(__dirname, '..');
const DB_DIR = path.join(ROOT_DIR, 'db');

const pool = new Pool({ connectionString: DSN, options: '-c search_path=seace_lab', max: 8 });
const mw = crearMiddlewares(pool);

const app = express();
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const origin = process.env.CORS_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, SOAPAction');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(mw.seguridadHttp);
app.use(express.json());
app.use(express.text({ type: ['text/xml', 'application/soap+xml', 'application/xml'], limit: '1mb' }));
app.use(express.static(path.join(ROOT_DIR, 'public')));
app.get('/login', (req, res) => res.sendFile(path.join(ROOT_DIR, 'public', 'login.html')));
app.use(mw.contextoYTelemetria);

const num = (x) => (x === null || x === undefined ? 0 : Number(x));
const one = async (sql, params) => (await pool.query(sql, params)).rows[0];
const asyncH = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(e.statusCode || 500).json({ ok: false, error: e.message, code: e.code });
});

// ---------- escalas del informe (sección 5.3) ----------
const nivelPorTasa = (pct) => (pct === 0 ? 5 : pct < 0.5 ? 4 : pct < 1 ? 3 : pct < 3 ? 2 : 1);
const calif = (logro) => (logro <= 15 ? 'NL' : logro <= 49 ? 'PL' : logro <= 85 ? 'AL' : 'TL');
const califNombre = { NL: 'No logrado', PL: 'Parcialmente logrado', AL: 'Ampliamente logrado', TL: 'Totalmente logrado' };
const dictamenDe = (p) => (p >= 3.5 ? 'Favorable' : p >= 2.5 ? 'Favorable con observaciones' : p >= 1.5 ? 'Con salvedades' : 'Adverso');

async function asegurarInfraestructura() {
  const tiene05 = (await one(`SELECT count(*)::int AS c FROM information_schema.schemata WHERE schema_name = 'seace_seguridad'`)).c > 0;
  if (!tiene05) {
    await pool.query(fs.readFileSync(path.join(DB_DIR, '05_estructura_10_auditorias.sql'), 'utf8'));
  }
  const client = await pool.connect();
  try {
    await client.query(`SET app.en_reset = '1'`);
    await client.query(FN_VALIDA_RUC);
    await client.query(`SET app.en_reset = '0'`);
  } finally {
    client.release();
  }
  await sincronizarManifiestoBase(pool, ROOT_DIR);
}

// ---------- EJE 03: Calidad de datos y Base de Datos (núcleo original preservado al 100 %) ----------
async function calcularAuditoria() {
  const m = {};
  for (const [k, sql] of Object.entries(METRICAS)) m[k] = await one(sql);
  const { ruc, rucContratos, fechas, huerfanos: h, montos, unicidad, fracc, completitud: c, controles: ctl } = m;

  const nProv = ruc.total;
  const nContr = h.contratos_total;
  const nOrd = h.ordenes_total;
  const campOltp = c.oltp_reg * 5;
  const campPnda = c.pnda_reg * 5;
  const montosAnom = montos.nulos + montos.negativos + montos.ceros + montos.sobre_vr;

  const pct = (a, b) => (b ? (100 * a) / b : 0);
  const idx = (err, tot) => +(100 - pct(err, tot)).toFixed(2);

  const pruebas = [
    { id: 'VAL-A', nombre: 'Exactitud del RUC', poblacion: `${nProv.toLocaleString('es-PE')} proveedores`, error: ruc.invalidos, tasa: +pct(ruc.invalidos, nProv).toFixed(2), monto: num(rucContratos.monto), detalle: `${rucContratos.contratos} contratos` },
    { id: 'VAL-B', nombre: 'Consistencia de fechas', poblacion: `${fechas.evaluables.toLocaleString('es-PE')} contratos`, error: fechas.afectados, tasa: +pct(fechas.afectados, fechas.evaluables).toFixed(2), monto: num(fechas.monto), detalle: `R1 ${fechas.r1} · R2 ${fechas.r2} · R3 ${fechas.r3}` },
    { id: 'VAL-C', nombre: 'Integridad referencial (contratos)', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: h.c_huerfanos, tasa: +pct(h.c_huerfanos, nContr).toFixed(2), monto: num(h.c_prov_monto) + num(h.c_proc_monto), detalle: `${h.c_prov} sin proveedor · ${h.c_proc} sin proceso` },
    { id: 'VAL-C', nombre: 'Integridad referencial (órdenes)', poblacion: `${nOrd.toLocaleString('es-PE')} órdenes`, error: h.o_prov, tasa: +pct(h.o_prov, nOrd).toFixed(2), monto: num(h.o_prov_monto), detalle: 'sin proveedor' },
    { id: 'VAL-D', nombre: 'Exactitud de montos', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: montosAnom, tasa: +pct(montosAnom, nContr).toFixed(2), monto: num(montos.sobre_vr_monto), detalle: `${montos.nulos} vacíos · ${montos.negativos} neg. · ${montos.ceros} cero · ${montos.sobre_vr} > VR+10 %` },
    { id: 'VAL-E1', nombre: 'Unicidad', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: unicidad.excedentes, tasa: +pct(unicidad.excedentes, nContr).toFixed(2), monto: num(unicidad.monto), detalle: 'duplicados funcionales' },
    { id: 'VAL-E2', nombre: 'Fraccionamiento', poblacion: `${nOrd.toLocaleString('es-PE')} órdenes`, error: fracc.ordenes, tasa: +pct(fracc.ordenes, nOrd).toFixed(2), monto: num(fracc.monto), detalle: `${fracc.grupos} grupos` },
    { id: 'VAL-F', nombre: 'Completitud en el OLTP', poblacion: `${campOltp.toLocaleString('es-PE')} campos`, error: c.oltp_nulos, tasa: +pct(c.oltp_nulos, campOltp).toFixed(2), monto: null, detalle: 'campos vacíos' },
    { id: 'VAL-F', nombre: 'Completitud en datos abiertos', poblacion: `${campPnda.toLocaleString('es-PE')} campos`, error: c.pnda_nulos, tasa: +pct(c.pnda_nulos, campPnda).toFixed(2), monto: null, detalle: 'campos vacíos' },
    { id: 'VAL-F', nombre: 'Conciliación del ETL', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: c.no_publicados, tasa: +pct(c.no_publicados, nContr).toFixed(2), monto: null, detalle: 'sin publicar' },
  ];

  const indices = [
    { nombre: 'Exactitud del RUC', calculo: `(1 - ${ruc.invalidos} / ${nProv}) × 100`, valor: idx(ruc.invalidos, nProv) },
    { nombre: 'Exactitud de montos', calculo: `(1 - ${montosAnom} / ${nContr}) × 100`, valor: idx(montosAnom, nContr) },
    { nombre: 'Completitud en el OLTP', calculo: `(1 - ${c.oltp_nulos} / ${campOltp}) × 100`, valor: idx(c.oltp_nulos, campOltp) },
    { nombre: 'Completitud en datos abiertos', calculo: `(1 - ${c.pnda_nulos} / ${campPnda}) × 100`, valor: idx(c.pnda_nulos, campPnda) },
    { nombre: 'Consistencia de fechas', calculo: `(1 - ${fechas.afectados} / ${fechas.evaluables}) × 100`, valor: idx(fechas.afectados, fechas.evaluables) },
    { nombre: 'Integridad referencial', calculo: `(1 - ${h.c_huerfanos} / ${nContr}) × 100`, valor: idx(h.c_huerfanos, nContr) },
    { nombre: 'Unicidad', calculo: `(1 - ${unicidad.excedentes} / ${nContr}) × 100`, valor: idx(unicidad.excedentes, nContr) },
  ].map((i) => ({ ...i, calif: calif(i.valor) }));

  const tasas = {
    F01: pct(ruc.invalidos, nProv),
    F02: Math.max(pct(c.oltp_nulos, campOltp), pct(c.pnda_nulos, campPnda)),
    F03: pct(fechas.afectados, fechas.evaluables),
    F04: pct(h.c_huerfanos, nContr),
    F05: pct(montosAnom, nContr),
    F06: pct(unicidad.excedentes, nContr),
  };
  const nivelesLista = { F07: 1, F08: 2, F09: 2, F10: 2 };
  const remediado = ctl.tablas_con_bitacora >= 3;
  if (remediado) nivelesLista.F07 = 4;
  if (ctl.etl_control > 0) nivelesLista.F09 = 4;

  const factores = FACTORES.map((f) => {
    const nivel = f.tipo === 'tasa' ? nivelPorTasa(tasas[f.cod]) : nivelesLista[f.cod];
    const medido = f.tipo === 'tasa'
      ? `${tasas[f.cod].toFixed(2).replace('.', ',')} % de error`
      : { F07: remediado ? 'Bitácora en 3 tablas' : 'Una tabla, datos incompletos', F08: 'Algunas reglas', F09: ctl.etl_control > 0 ? 'Control y conciliación' : 'Solo registra el flujo', F10: 'Desactualizado' }[f.cod];
    const logro = nivel * 20;
    return { ...f, nivel, medido, aporte: +(nivel * f.peso).toFixed(2), logro, calif: calif(logro) };
  });
  const pgpcd = +factores.reduce((s, f) => s + f.nivel * f.peso, 0).toFixed(2);
  const logroGlobal = Math.round((pgpcd / 5) * 100);

  const fmt = (n) => num(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const magnitud = {
    'H-01': `${fechas.afectados} contratos, ${pct(fechas.afectados, fechas.evaluables).toFixed(2)} %, S/ ${fmt(fechas.monto)}`,
    'H-02': `${ruc.invalidos} proveedores, ${pct(ruc.invalidos, nProv).toFixed(2)} %, ${rucContratos.contratos} contratos por S/ ${fmt(rucContratos.monto)}`,
    'H-03': `${h.c_huerfanos} contratos y ${h.o_prov} órdenes huérfanos`,
    'H-04': `${montosAnom} contratos, ${pct(montosAnom, nContr).toFixed(2)} %`,
    'H-05': `${fracc.grupos} grupos, ${fracc.ordenes} órdenes, S/ ${fmt(fracc.monto)}`,
    'H-06': `${Math.min(ctl.tablas_con_bitacora || 1, 3)} de 3 tablas con pista de auditoría`,
    'H-07': `${unicidad.excedentes} registros, S/ ${fmt(unicidad.monto)}`,
    'H-08': `${c.no_publicados} contratos sin publicar; objetos vacíos ${c.oltp_objeto_nulo} → ${c.pnda_objeto_nulo}`,
  };
  const condicion = {
    'H-01': `De ${fechas.evaluables} contratos evaluables, ${fechas.afectados} incumplen al menos una regla: ${fechas.r1} con buena pro anterior a la convocatoria, ${fechas.r2} firmados antes de la buena pro y ${fechas.r3} con vigencia de cero días o negativa.`,
    'H-02': `${ruc.invalidos} de ${nProv} proveedores tienen RUC inválido: ${ruc.dv} por dígito verificador, ${ruc.prefijo} por prefijo y ${ruc.longitud} por longitud. Tienen ${rucContratos.contratos} contratos por S/ ${fmt(rucContratos.monto)}.`,
    'H-03': `${h.c_prov} contratos apuntan a proveedores que no existen (S/ ${fmt(h.c_prov_monto)}) y ${h.c_proc} a procesos que no existen (S/ ${fmt(h.c_proc_monto)}). Además, ${h.o_prov} órdenes apuntan a proveedores inexistentes (S/ ${fmt(h.o_prov_monto)}).`,
    'H-04': `${montosAnom} contratos con problemas de monto: ${montos.nulos} vacíos, ${montos.negativos} negativos (S/ ${fmt(montos.negativos_monto)}), ${montos.ceros} en cero y ${montos.sobre_vr} que superan en más de 10 % el valor referencial (S/ ${fmt(montos.sobre_vr_monto)}).`,
    'H-05': `${fracc.grupos} combinaciones entidad-proveedor-mes con dos o más contratos menores que juntos superan 8 UIT: ${fracc.ordenes} órdenes por S/ ${fmt(fracc.monto)}.`,
    'H-06': remediado ? 'Tras R-05 la bitácora cubre las 3 tablas con usuario funcional, valor anterior y posterior; la aplicación no puede modificarla.' : 'La pista solo registra cambios y bajas en contratos, con el usuario genérico de conexión, y el usuario de la aplicación puede modificar la propia tabla de auditoría.',
    'H-07': `${unicidad.excedentes} contratos aparecen más de una vez con el mismo número dentro de la misma entidad. Monto duplicado: S/ ${fmt(unicidad.monto)}.`,
    'H-08': `${c.no_publicados} de ${nContr} contratos no llegan a los datos abiertos. Los objetos de contratación vacíos suben de ${c.oltp_objeto_nulo} a ${c.pnda_objeto_nulo} porque la limpieza borra textos con caracteres especiales.`,
  };
  const nivelDe = (cod) => factores.find((f) => f.cod === cod);
  const hallazgos = Object.entries(FICHAS).map(([cod, f]) => {
    const fac = f.factor ? nivelDe(f.factor) : null;
    const logro = fac ? fac.logro : f.logroFijo;
    return { cod, ...f, logro, calif: calif(logro), magnitud: magnitud[cod], condicion: condicion[cod], nivelFactor: fac ? fac.nivel : null };
  });

  const checklist = CHECKLIST.map((x) => {
    const mejora = {
      C02: ctl.restricciones > 0, C03: ctl.restricciones > 0, C04: ctl.restricciones > 0, C05: ctl.restricciones > 0,
      C06: ctl.indice_unico > 0, C07: remediado, C08: remediado, C09: ctl.etl_control > 0, C10: ctl.etl_control > 0,
      C18: remediado, C19: ctl.etl_control > 0,
    }[x.cod];
    if (!mejora) return { ...x, calif: calif(x.logro), remediado: false };
    return { ...x, respuesta: 'Sí', tipo: 'Conformidad', logro: 100, calif: 'TL', remediado: true, observacion: `${x.observacion} → control instalado por la remediación` };
  });
  const cnt = (f) => checklist.filter(f).length;
  const resumenLista = {
    controles: checklist.length,
    cumplen: cnt((x) => x.respuesta === 'Sí'), parciales: cnt((x) => x.respuesta === 'Parcial'), noCumplen: cnt((x) => x.respuesta === 'No'),
    mayores: cnt((x) => x.tipo === 'No conformidad mayor'), menores: cnt((x) => x.tipo === 'No conformidad menor'),
    observaciones: cnt((x) => x.tipo === 'Observación'), conformidades: cnt((x) => x.tipo === 'Conformidad'),
    logroPromedio: +(checklist.reduce((s, x) => s + x.logro, 0) / checklist.length).toFixed(1),
  };

  // Inspección viva del catálogo estructural de PostgreSQL (FKs, CHECKs, UNIQUEs)
  const catalogoRestricciones = (await pool.query(`
    SELECT c.relname AS tabla, con.conname AS restriccion,
           CASE con.contype WHEN 'p' THEN 'PRIMARY KEY' WHEN 'f' THEN 'FOREIGN KEY' WHEN 'c' THEN 'CHECK' WHEN 'u' THEN 'UNIQUE' END AS tipo,
           con.convalidated AS validada,
           pg_get_constraintdef(con.oid) AS definicion
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'seace_lab'
    ORDER BY c.relname, con.contype, con.conname`)).rows;

  const tiposHall = (t) => hallazgos.filter((x) => x.tipo === t).length;
  return {
    generado: new Date().toISOString(),
    remediado,
    poblaciones: { proveedores: nProv, contratos: nContr, ordenes: nOrd, camposOltp: campOltp, camposPnda: campPnda },
    pruebas, indices, factores,
    puntaje: {
      pgpcd, sobre: 5, logro: logroGlobal, calif: calif(logroGlobal), califNombre: califNombre[calif(logroGlobal)],
      nivelCapacidad: Math.floor(pgpcd), dictamen: dictamenDe(pgpcd),
    },
    hallazgos,
    resumenHallazgos: { total: hallazgos.length, mayores: tiposHall('No conformidad mayor'), menores: tiposHall('No conformidad menor'), observaciones: tiposHall('Observación') },
    checklist, resumenLista,
    catalogoRestricciones,
    planAccion: PLAN_ACCION, objetivos: OBJETIVOS,
  };
}

async function calcularBenford() {
  const fuentes = [
    { clave: 'ordenes', nombre: 'Órdenes de compra/servicio (contratos menores)', tabla: 'ordenes_compra', col: 'monto_orden' },
    { clave: 'contratos', nombre: 'Contratos (montos adjudicados)', tabla: 'contratos', col: 'monto_adjudicado' },
  ];
  const out = [];
  for (const f of fuentes) {
    const rows = (await pool.query(BENFORD_SQL(f.tabla, f.col))).rows;
    const n = rows.reduce((s, r) => s + r.observado, 0);
    const tabla = rows.map((r) => {
      const esperado = Math.log10(1 + 1 / r.digito);
      const frecObs = r.observado / n;
      return { digito: r.digito, observado: r.observado, frecObs, frecBenford: esperado, desviacionPp: (frecObs - esperado) * 100 };
    });
    const mad = tabla.reduce((s, t) => s + Math.abs(t.frecObs - t.frecBenford), 0) / 9;
    const veredicto = mad < 0.006 ? 'conformidad cercana' : mad < 0.012 ? 'conformidad aceptable' : mad <= 0.015 ? 'conformidad marginal' : 'no conformidad';
    out.push({ clave: f.clave, nombre: f.nombre, n, tabla, mad, veredicto });
  }
  return out;
}

// ---------- RESUMEN 360° DE LOS 10 EJES DEL TRABAJO FINAL ----------
async function calcularResumen360() {
  const [
    eje01,
    eje02,
    eje03,
    eje04,
    eje05,
    eje06,
    eje07,
    eje08,
    eje09,
    eje10,
  ] = await Promise.all([
    auditarEje01Accesos(pool),
    auditarEje02Seguridad(pool, PORT),
    calcularAuditoria(),
    auditarEje04Logs(pool),
    auditarEje05Cambios(pool, ROOT_DIR),
    auditarEje06IntegridadCrud(pool),
    auditarEje07Iso27001(pool),
    auditarEje08Rendimiento(pool, mw),
    auditarEje09Disponibilidad(pool),
    auditarEje10Respaldo(pool, ROOT_DIR),
  ]);

  const ejes = [
    { num: '01', id: 'eje01', titulo: 'Contraseñas y Permisos', subtitulo: 'Control de accesos RBAC, MFA, claves y SoD', score: eje01.score, indicador: `${eje01.kpis.usuarios_conformes}/${eje01.kpis.total_usuarios} usuarios conformes · ${eje01.kpis.cesados_activos} cesado activo` },
    { num: '02', id: 'eje02', titulo: 'Auditoría de Seguridad', subtitulo: 'Cabeceras OWASP, Rate-Limit, SQLi/XSS y BD', score: eje02.score, indicador: `Hardening ${eje02.hardening_activo ? 'ACTIVO' : 'INACTIVO'} · ${eje02.cabeceras.filter((h) => h.presente).length}/6 cabeceras` },
    { num: '03', id: 'eje03', titulo: 'Auditoría de Base de Datos', subtitulo: 'Duplicados, inconsistencias, RUC y Benford', score: eje03.puntaje.logro, indicador: `PGPCD ${eje03.puntaje.pgpcd}/5 · ${eje03.resumenHallazgos.total} hallazgos` },
    { num: '04', id: 'eje04', titulo: 'Auditoría de Logs', subtitulo: 'Actividad y operaciones sospechosas (SIEM)', score: eje04.score, indicador: `${eje04.stats.total_eventos} eventos · ${eje04.alertas.length} alertas sospechosas` },
    { num: '05', id: 'eje05', titulo: 'Auditoría de Cambios', subtitulo: 'Programas (SHA-256), DDL y configuraciones', score: eje05.score, indicador: `${eje05.kpis.cambios_sin_rfc} cambios sin RFC · ${eje05.kpis.programas_alterados} archivos alterados` },
    { num: '06', id: 'eje06', titulo: 'Integridad de Datos (CRUD)', subtitulo: 'Operaciones CRUD y sellos criptográficos SHA-256', score: eje06.score, indicador: `${eje06.kpis.sellos_adulterados} sellos rotos · Anti-DELETE ${eje06.borrado_fisico_bloqueado ? 'ON' : 'OFF'}` },
    { num: '07', id: 'eje07', titulo: 'Cumplimiento ISO 27001:2022', subtitulo: 'Evaluación Anexo A (Dominios 5, 6, 7 y 8)', score: eje07.score, indicador: `${eje07.totales.cumplen}/${eje07.totales.evaluados} controles cumplen · ${eje07.nivelMadurez}` },
    { num: '08', id: 'eje08', titulo: 'Auditoría de Rendimiento', subtitulo: 'Latencia API (p95) y EXPLAIN ANALYZE SQL', score: eje08.score, indicador: `p95 ${eje08.http.p95_ms} ms · ${eje08.cuellos_detectados} cuellos Seq Scan` },
    { num: '09', id: 'eje09', titulo: 'Auditoría de Disponibilidad', subtitulo: 'SLA, MTBF, MTTR y redundancia de servicios', score: eje09.score, indicador: `SLA ${eje09.kpis.disponibilidad_promedio_pct} % · ${eje09.kpis.servicios_operativos}/${eje09.kpis.servicios_totales} operativos` },
    { num: '10', id: 'eje10', titulo: 'Auditoría de Respaldo', subtitulo: 'Backups .json.gz, SHA-256, RPO y prueba RTO', score: eje10.score, indicador: `RPO ${eje10.kpis.cumple_rpo ? 'OK' : 'VENCIDO'} (${eje10.kpis.antiguedad_ultimo_h} h) · RTO ${eje10.kpis.ultimo_rto_seg !== null ? eje10.kpis.ultimo_rto_seg + ' s' : 'Sin probar'}` },
  ].map((e) => ({ ...e, calif: calif(e.score) }));

  const scoreGlobal100 = Math.round(ejes.reduce((s, e) => s + e.score, 0) / ejes.length);
  const notaSobre5 = +((scoreGlobal100 / 100) * 5).toFixed(2);
  const dictamen360 = dictamenDe(notaSobre5);

  return {
    generado: new Date().toISOString(),
    remediado: eje03.remediado && eje02.hardening_activo,
    scoreGlobal100,
    notaSobre5,
    calif: calif(scoreGlobal100),
    califNombre: califNombre[calif(scoreGlobal100)],
    dictamen360,
    iso27001Score: eje07.score,
    pgpcdDatos: eje03.puntaje.pgpcd,
    ejes,
    calidadDatos: eje03,
  };
}

// =====================================================================
// ENDPOINTS HTTP
// =====================================================================

// 0. Estado y sesión activa
app.get('/api/estado', asyncH(async (req, res) => {
  const r = await one(`
    SELECT (SELECT count(*) FROM seace_lab.contratos)::int AS contratos,
           (SELECT count(*) FROM seace_lab.ordenes_compra)::int AS ordenes,
           (SELECT count(*) FROM seace_lab.proveedores)::int AS proveedores,
           (SELECT count(*) FROM seace_lab.procesos_seleccion)::int AS procesos,
           (SELECT count(*) FROM seace_lab.entidades)::int AS entidades,
           version() AS version,
           (SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('seace_cuarentena','seace_auditoria'))::int AS esquemas_rem,
           (SELECT hardening_http_activo FROM seace_seguridad.politica_seguridad WHERE id_politica = 1) AS hardening`);
  const cuentasDemo = (await pool.query(`
    SELECT u.username, u.nombre_completo, u.estado_laboral, u.cuenta_activa,
           COALESCE(string_agg(r.codigo_rol, ', ' ORDER BY r.codigo_rol), '') AS roles_txt
    FROM seace_seguridad.usuarios u
    LEFT JOIN seace_seguridad.usuario_roles ur ON ur.id_usuario = u.id_usuario
    LEFT JOIN seace_seguridad.roles r ON r.id_rol = ur.id_rol
    GROUP BY u.id_usuario ORDER BY u.id_usuario`)).rows;

  res.json({
    ok: true,
    ...r,
    remediado: r.esquemas_rem > 0 && r.hardening,
    usuarioActual: req.user,
    cuentasDemo,
  });
}));

// 1. Autenticación real y cambio rápido de rol para demostración
app.post('/api/auth/login', asyncH(async (req, res) => {
  const { username, password } = req.body || {};
  const rl = await mw.verificarRateLimit(req.clientIp);
  if (rl.bloqueado) {
    await mw.registrarLog(pool, {
      usuario: username || 'desconocido', rol: 'BLOQUEADO_RATELIMIT', ip: req.clientIp,
      metodo: 'POST', ruta: '/api/auth/login', accion: 'AUTH_RATELIMIT_429', recurso: username,
      codigo_http: 429, duracion_ms: 1.2, detalle: `Bloqueado tras ${rl.intentos} intentos (límite ${rl.max})`,
    });
    return res.status(429).json({ ok: false, error: `Demasiados intentos desde su IP (${rl.intentos}/${rl.max}). Protección anti fuerza bruta activa.` });
  }

  const u = await one('SELECT * FROM seace_seguridad.usuarios WHERE username = $1', [String(username || '').trim()]);
  if (!u) {
    await mw.registrarLog(pool, {
      usuario: username || 'anonimo', rol: 'DESCONOCIDO', ip: req.clientIp,
      metodo: 'POST', ruta: '/api/auth/login', accion: 'AUTH_LOGIN_FAIL', recurso: username,
      codigo_http: 401, duracion_ms: 4.5, detalle: 'Usuario inexistente',
    });
    return res.status(401).json({ ok: false, error: 'Credenciales inválidas.' });
  }

  if (!u.cuenta_activa) {
    await mw.registrarLog(pool, {
      usuario: u.username, rol: u.estado_laboral, ip: req.clientIp,
      metodo: 'POST', ruta: '/api/auth/login', accion: 'AUTH_CUENTA_INACTIVA', recurso: u.username,
      codigo_http: 403, duracion_ms: 3.1, detalle: `Intento de acceso en cuenta deshabilitada (${u.estado_laboral})`,
    });
    return res.status(403).json({ ok: false, error: `Cuenta inhabilitada (vínculo laboral: ${u.estado_laboral}).` });
  }

  const hashIntento = mw.calcularDemoHash(u.algoritmo_hash, password || '');
  if (hashIntento !== u.password_hash) {
    await pool.query('UPDATE seace_seguridad.usuarios SET intentos_fallidos = intentos_fallidos + 1 WHERE id_usuario = $1', [u.id_usuario]);
    await mw.registrarLog(pool, {
      usuario: u.username, rol: 'SIN_AUTENTICAR', ip: req.clientIp,
      metodo: 'POST', ruta: '/api/auth/login', accion: 'AUTH_LOGIN_FAIL', recurso: u.username,
      codigo_http: 401, duracion_ms: 6.2, detalle: 'Contraseña incorrecta',
    });
    return res.status(401).json({ ok: false, error: 'Credenciales inválidas.' });
  }

  await pool.query('UPDATE seace_seguridad.usuarios SET intentos_fallidos = 0, ultimo_acceso = now() WHERE id_usuario = $1', [u.id_usuario]);
  const perfil = await mw.cargarPerfilUsuario(pool, u.username);
  const token = mw.crearSesion(u.username);
  await mw.registrarLog(pool, {
    usuario: u.username, rol: perfil.roles[0] || 'USUARIO', ip: req.clientIp,
    metodo: 'POST', ruta: '/api/auth/login', accion: 'AUTH_LOGIN_OK', recurso: u.username,
    codigo_http: 200, duracion_ms: 5.0, detalle: `Sesión iniciada (${perfil.roles.join(', ')})`,
  });
  res.json({ ok: true, token, user: perfil });
}));

app.post('/api/auth/switch', asyncH(async (req, res) => {
  const { username } = req.body || {};
  const perfil = await mw.cargarPerfilUsuario(pool, username);
  if (!perfil) return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
  if (!perfil.cuenta_activa) {
    req._auditAccion = 'SWITCH_CUENTA_DESHABILITADA';
    req._auditRecurso = username;
    return res.status(403).json({ ok: false, error: `La cuenta «${username}» está deshabilitada (${perfil.estado_laboral}) tras aplicar los controles de acceso.` });
  }
  const token = mw.crearSesion(perfil.username);
  req._auditAccion = 'CAMBIO_SESION_DEMO';
  req._auditRecurso = perfil.username;
  req._auditDetalle = `Cambio de sesión demostrativa a ${perfil.username} (${perfil.roles.join(', ')})`;
  res.json({ ok: true, token, user: perfil });
}));

// 2. Resumen 360° y rutas clásicas del Eje 03
app.get('/api/resumen-360', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await calcularResumen360()) });
}));
app.get('/api/auditoria', asyncH(async (req, res) => res.json({ ok: true, ...(await calcularAuditoria()) })));
app.get('/api/benford', asyncH(async (req, res) => res.json({ ok: true, fuentes: await calcularBenford() })));
app.get('/api/validaciones', (req, res) => res.json({
  ok: true, validaciones: VALIDACIONES.map(({ id, grupo, titulo, objetivo, sql }) => ({ id, grupo, titulo, objetivo, sql })),
}));
app.get('/api/validacion/:id', asyncH(async (req, res) => {
  const v = VALIDACIONES.find((x) => x.id === req.params.id);
  if (!v) return res.status(404).json({ ok: false, error: 'Validación no encontrada' });
  const t0 = Date.now();
  const r = await pool.query(v.sql);
  res.json({ ok: true, id: v.id, ms: Date.now() - t0, columnas: r.fields.map((f) => f.name), filas: r.rows });
}));

// 3. Endpoints específicos de los 10 Ejes de Auditoría
app.get('/api/eje/01-accesos', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje01Accesos(pool)) });
}));

app.get('/api/eje/02-seguridad', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje02Seguridad(pool, PORT)) });
}));
app.post('/api/eje/02-seguridad/simular', mw.requierePermiso('AUDITORIA_PRUEBAS'), asyncH(async (req, res) => {
  req._auditAccion = 'SIMULACION_SEGURIDAD';
  res.json({ ok: true, ...(await ejecutarSimulacionSeguridad(pool, PORT, mw)) });
}));
app.post('/api/eje/02-seguridad/hardening', mw.requierePermiso(['REMEDIACION_EJECUTAR', 'CONFIG_SISTEMA']), asyncH(async (req, res) => {
  const activo = !!req.body?.activo;
  await pool.query('UPDATE seace_seguridad.politica_seguridad SET hardening_http_activo = $1 WHERE id_politica = 1', [activo]);
  mw.invalidarPolitica();
  req._auditAccion = activo ? 'ACTIVAR_HARDENING_HTTP' : 'DESACTIVAR_HARDENING_HTTP';
  res.json({ ok: true, hardening_activo: activo });
}));

app.get('/api/eje/04-logs', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje04Logs(pool, req.query.q || '')) });
}));

app.get('/api/eje/05-cambios', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje05Cambios(pool, ROOT_DIR)) });
}));
app.post('/api/eje/05-cambios/simular-hotfix', mw.requierePermiso('AUDITORIA_PRUEBAS'), asyncH(async (req, res) => {
  const archivo = alternarSimulacionPrograma(!!req.body?.activar);
  req._auditAccion = archivo ? 'SIMULAR_ALTERACION_CODIGO' : 'RESTAURAR_FIRMA_CODIGO';
  req._auditRecurso = archivo || 'server/queries.js';
  res.json({ ok: true, archivo_alterado: archivo });
}));

app.get('/api/eje/06-integridad', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje06IntegridadCrud(pool)) });
}));
app.post('/api/eje/06-integridad/simular-bypass', mw.requierePermiso('AUDITORIA_PRUEBAS'), asyncH(async (req, res) => {
  req._auditAccion = 'SIMULAR_BYPASS_BD_DIRECTO';
  const r = await simularBypassTamperingBd(pool);
  req._auditRecurso = r.numero_contrato;
  res.json({ ok: true, ...r });
}));

app.get('/api/eje/07-cumplimiento', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje07Iso27001(pool)) });
}));

app.get('/api/eje/08-rendimiento', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje08Rendimiento(pool, mw)) });
}));
app.post('/api/eje/08-rendimiento/optimizar', mw.requierePermiso(['REMEDIACION_EJECUTAR', 'RESPALDO_OPERAR']), asyncH(async (req, res) => {
  req._auditAccion = 'CREAR_INDICES_RENDIMIENTO';
  await optimizarIndicesRendimiento(pool, req.user.username);
  res.json({ ok: true, ...(await auditarEje08Rendimiento(pool, mw)) });
}));

app.get('/api/eje/09-disponibilidad', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje09Disponibilidad(pool)) });
}));
app.post('/api/eje/09-disponibilidad/simular', mw.requierePermiso('AUDITORIA_PRUEBAS'), asyncH(async (req, res) => {
  const recuperar = !!req.body?.recuperar;
  req._auditAccion = recuperar ? 'FAILOVER_SERVICIO' : 'SIMULAR_CAIDA_SERVICIO';
  const r = await simularEventoDisponibilidad(pool, recuperar);
  res.json({ ok: true, ...r });
}));

app.get('/api/eje/10-respaldo', mw.requierePermiso(['AUDITORIA_LECTURA', 'CRUD_LEER']), asyncH(async (req, res) => {
  res.json({ ok: true, ...(await auditarEje10Respaldo(pool, ROOT_DIR)) });
}));
app.post('/api/eje/10-respaldo/crear', mw.requierePermiso('RESPALDO_OPERAR'), asyncH(async (req, res) => {
  req._auditAccion = 'GENERAR_RESPALDO_COMPLETO';
  const b = await ejecutarRespaldoReal(pool, ROOT_DIR, req.user.username);
  req._auditRecurso = b.archivo;
  req._auditFilas = b.filas_totales;
  res.json({ ok: true, respaldo: b });
}));
app.post('/api/eje/10-respaldo/probar-rto', mw.requierePermiso('RESPALDO_OPERAR'), asyncH(async (req, res) => {
  req._auditAccion = 'PRUEBA_RESTAURACION_RTO';
  const r = await probarRestauracionRto(pool, ROOT_DIR, req.user.username);
  req._auditRecurso = r.archivo;
  res.json({ ok: true, restauracion: r });
}));

// 4. Módulo Operativo CRUD (Contratos y Catálogos)
app.get('/api/crud/catalogos', mw.requierePermiso('CRUD_LEER'), asyncH(async (req, res) => {
  const entidades = (await pool.query('SELECT id_entidad, codigo_entidad, nombre_entidad FROM seace_lab.entidades ORDER BY id_entidad LIMIT 25')).rows;
  const proveedores = (await pool.query(`
    SELECT p.id_proveedor, p.ruc, p.razon_social
    FROM seace_lab.proveedores p
    WHERE (SELECT es_valido FROM seace_lab.fn_valida_ruc(p.ruc))
    ORDER BY p.id_proveedor LIMIT 30`)).rows;
  const procesos = (await pool.query(`
    SELECT id_proceso, numero_proceso, id_entidad, valor_referencial, fecha_convocatoria, fecha_buena_pro
    FROM seace_lab.procesos_seleccion
    WHERE fecha_buena_pro >= fecha_convocatoria
    ORDER BY id_proceso DESC LIMIT 25`)).rows;
  res.json({ ok: true, entidades, proveedores, procesos });
}));

app.get('/api/crud/contratos', mw.requierePermiso('CRUD_LEER'), asyncH(async (req, res) => {
  const filas = await listarContratosCrud(pool, req.query.q || '', req.query.limit || 25);
  req._auditFilas = filas.length;
  res.json({ ok: true, contratos: filas });
}));

app.post('/api/crud/contratos', mw.requierePermiso('CRUD_CREAR'), asyncH(async (req, res) => {
  req._auditAccion = 'CRUD_CREAR_CONTRATO';
  try {
    const r = await crearContratoCrud(pool, req.body || {}, req.user);
    req._auditRecurso = r.contrato.numero_contrato;
    req._auditFilas = 1;
    res.json({ ok: true, ...r });
  } catch (e) {
    e.statusCode = 400;
    throw e;
  }
}));

app.put('/api/crud/contratos/:id', mw.requierePermiso('CRUD_EDITAR'), asyncH(async (req, res) => {
  req._auditAccion = 'CRUD_EDITAR_CONTRATO';
  req._auditRecurso = `ID:${req.params.id}`;
  try {
    const r = await actualizarContratoCrud(pool, Number(req.params.id), req.body || {}, req.user);
    req._auditFilas = 1;
    res.json({ ok: true, ...r });
  } catch (e) {
    e.statusCode = 400;
    throw e;
  }
}));

app.delete('/api/crud/contratos/:id', mw.requierePermiso('CRUD_ELIMINAR'), asyncH(async (req, res) => {
  const modo = req.query.modo === 'FISICO' ? 'FISICO' : 'LOGICO';
  req._auditAccion = `CRUD_ELIMINAR_${modo}`;
  req._auditRecurso = `ID:${req.params.id}`;
  try {
    const r = await eliminarContratoCrud(pool, Number(req.params.id), modo, req.user);
    req._auditFilas = 1;
    res.json({ ok: true, ...r });
  } catch (e) {
    e.statusCode = 409;
    throw e;
  }
}));

// 5. Remediación Integral, Pruebas de Rechazo y Reset del Laboratorio
app.get('/api/remediacion/script', (req, res) => {
  const s04 = fs.readFileSync(path.join(DB_DIR, '04_remediacion.sql'), 'utf8');
  const s06 = fs.readFileSync(path.join(DB_DIR, '06_remediacion_integral.sql'), 'utf8');
  res.json({ ok: true, sql: `${s04}\n\n${s06}` });
});

app.post('/api/remediar', mw.requierePermiso('REMEDIACION_EJECUTAR'), asyncH(async (req, res) => {
  req._auditAccion = 'APLICAR_REMEDIACION_INTEGRAL';
  const antes360 = await calcularResumen360();
  const ya04 = (await one(`SELECT count(*)::int AS c FROM information_schema.schemata WHERE schema_name = 'seace_auditoria'`)).c > 0;

  const client = await pool.connect();
  try {
    await client.query('SET search_path TO seace_lab');
    if (!ya04) {
      await client.query(`SET app.usuario_seace = '${req.user.username}'`);
      await client.query(`SET app.ticket_rfc = 'RFC-2026-099'`);
      await client.query(`SET app.permitir_delete_fisico = '1'`);
      await client.query(fs.readFileSync(path.join(DB_DIR, '04_remediacion.sql'), 'utf8'));
      await client.query(`SET app.permitir_delete_fisico = '0'`);
    }
    await client.query(fs.readFileSync(path.join(DB_DIR, '06_remediacion_integral.sql'), 'utf8'));
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
    return res.status(409).json({ ok: false, error: `No se pudo completar la remediación: ${e.message}` });
  }
  client.release();

  alternarSimulacionPrograma(false);
  mw.invalidarPolitica();
  await sincronizarManifiestoBase(pool, ROOT_DIR);
  await ejecutarRespaldoReal(pool, ROOT_DIR, req.user.username);
  await probarRestauracionRto(pool, ROOT_DIR, req.user.username);

  const despues360 = await calcularResumen360();
  res.json({
    ok: true,
    antes: { puntaje: antes360.calidadDatos.puntaje, score360: antes360.scoreGlobal100, iso27001: antes360.iso27001Score },
    despues: { puntaje: despues360.calidadDatos.puntaje, score360: despues360.scoreGlobal100, iso27001: despues360.iso27001Score },
  });
}));

app.post('/api/pruebas-remediacion', mw.requierePermiso(['AUDITORIA_PRUEBAS', 'CRUD_LEER']), asyncH(async (req, res) => {
  req._auditAccion = 'EJECUTAR_PRUEBAS_RECHAZO_BD';
  const r = await ejecutarPruebas(pool);
  res.json({ ok: true, ...r, catalogo: PRUEBAS_RECHAZO.length });
}));

app.post('/api/reset', mw.requierePermiso(['REMEDIACION_EJECUTAR', 'AUDITORIA_PRUEBAS']), asyncH(async (req, res) => {
  req._skipAutoLog = true;
  const sql01 = fs.readFileSync(path.join(DB_DIR, '01_esquema_y_datos.sql'), 'utf8');
  const sql05 = fs.readFileSync(path.join(DB_DIR, '05_estructura_10_auditorias.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query(`SET app.en_reset = '1'`);
    await client.query('DROP EVENT TRIGGER IF EXISTS trg_seace_ddl_audit');
    await client.query('DROP SCHEMA IF EXISTS seace_lab, seace_cuarentena, seace_auditoria, seace_seguridad, seace_ops, seace_restore_test CASCADE');
    await client.query(sql01); // una sola sesión para respetar setseed(0.2026)
    await client.query(sql05);
    await client.query(FN_VALIDA_RUC);
    await client.query(`SET app.en_reset = '0'`);
    await client.query('SET search_path TO seace_lab');
  } finally {
    client.release();
  }
  alternarSimulacionPrograma(false);
  mw.limpiarRateLimit();
  mw.invalidarPolitica();
  await sincronizarManifiestoBase(pool, ROOT_DIR);
  res.json({ ok: true });
}));

// 6. Integraciones y Herramientas de Auditoría TI (Prometheus/Grafana, SOAP/WSDL, SIEM CEF/ECS/Wazuh, OWASP ZAP/OpenAPI/SARIF, pgAudit/CAAT)
const baseUrlOf = (req) => `${req.protocol}://${req.get('host')}`;

app.get('/metrics', asyncH(async (req, res) => {
  req._skipAutoLog = true;
  const { snap } = await recolectarSnapshotMetricas(pool, mw, calcularResumen360);
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(formatearPrometheus(snap));
}));

app.get('/api/herramientas/telemetria-live', asyncH(async (req, res) => {
  req._skipAutoLog = true;
  const { snap, history } = await recolectarSnapshotMetricas(pool, mw, calcularResumen360);
  res.json({ ok: true, snap, history, prometheusText: formatearPrometheus(snap) });
}));

app.get('/api/herramientas/grafana/dashboard.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-grafana-dashboard.json"');
  res.send(JSON.stringify(construirGrafanaDashboardJson(), null, 2));
});

app.get('/soap/seace', (req, res) => {
  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.send(generarWsdl(baseUrlOf(req)));
});

app.post('/soap/seace', asyncH(async (req, res) => {
  const xmlIn = typeof req.body === 'string' ? req.body : '';
  const r = await procesarPeticionSoap(xmlIn, pool, calcularResumen360);
  req._auditAccion = r.accion;
  req._auditSospechoso = r.sospechoso;
  req._auditDetalle = r.detalle;
  res.status(r.status).setHeader('Content-Type', 'text/xml; charset=utf-8').send(r.xml);
}));

app.get('/api/herramientas/soapui/project.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-soapui-project.xml"');
  res.send(generarProyectoSoapUi(baseUrlOf(req)));
});

app.get('/api/herramientas/siem/cef', asyncH(async (req, res) => {
  const txt = await exportarSiemCef(pool, Number(req.query.limit) || 60);
  if (req.query.download === '1') res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-siem.cef"');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(txt);
}));

app.get('/api/herramientas/siem/ecs', asyncH(async (req, res) => {
  const txt = await exportarSiemEcs(pool, Number(req.query.limit) || 60);
  if (req.query.download === '1') res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-elastic-ecs.ndjson"');
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.send(txt);
}));

app.get('/api/herramientas/wazuh/rules.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  if (req.query.download === '1') res.setHeader('Content-Disposition', 'attachment; filename="seace_local_rules.xml"');
  res.send(generarReglasWazuh());
});

app.get('/api/openapi.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.query.download === '1') res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-openapi3.json"');
  res.json(generarOpenApiSpec(baseUrlOf(req)));
});

app.post('/api/herramientas/dast/scan', asyncH(async (req, res) => {
  req._auditAccion = 'EJECUTAR_ESCANEO_DAST_ZAP';
  const r = await ejecutarEscaneoDast(PORT);
  res.json({ ok: true, ...r });
}));

app.get('/api/herramientas/sarif', asyncH(async (req, res) => {
  const sarif = await generarReporteSarif(calcularResumen360);
  if (req.query.download === '1') res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-auditoria.sarif.json"');
  res.setHeader('Content-Type', 'application/sarif+json; charset=utf-8');
  res.send(JSON.stringify(sarif, null, 2));
}));

app.get('/api/herramientas/pgaudit', asyncH(async (req, res) => {
  const data = await inspeccionarPgAudit(pool);
  res.json({ ok: true, ...data });
}));

app.get('/api/herramientas/caat/evidencias.csv', asyncH(async (req, res) => {
  req._auditAccion = 'EXPORTAR_CAAT_CSV_ACL_IDEA';
  const csv = await exportarCaatCsv(pool);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="seace-oece-caat-evidencias-acl-idea.csv"');
  res.send(csv);
}));

(async () => {
  try {
    await asegurarInfraestructura();
    app.listen(PORT, '0.0.0.0', () => console.log(`SEACE · Suite Integral 10 Auditorías · http://0.0.0.0:${PORT}  (BD: ${DSN.replace(/:[^:@/]+@/, ':***@')})`));
  } catch (e) {
    console.error('No se pudo conectar a PostgreSQL. Ejecute primero `npm run db`.\n', e.message);
    process.exit(1);
  }
})();
