'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const { Pool } = require('pg');

const { FN_VALIDA_RUC, VALIDACIONES } = require('./queries');
const { PRUEBAS_RECHAZO, ejecutarPruebas } = require('./pruebas');
const { crearMiddlewares } = require('./middleware');
const { CalidadDatosService } = require('./services/calidadDatosService');
const { Resumen360Service } = require('./services/resumen360Service');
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
// Si hay un /api/reset en curso, las peticiones concurrentes esperan a que termine en vez de fallar con "relation does not exist"
let resetEnCurso = null;
app.use(async (req, res, next) => {
  if (resetEnCurso && req.path !== '/api/reset') {
    try { await resetEnCurso; } catch (_) {}
  }
  next();
});
app.use(mw.contextoYTelemetria);

const num = (x) => (x === null || x === undefined ? 0 : Number(x));
const one = async (sql, params) => (await pool.query(sql, params)).rows[0];
const asyncH = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(e.statusCode || 500).json({ ok: false, error: e.message, code: e.code });
});

// ---------- Composición SOLID de servicios (SRP + OCP + LSP + DIP) ----------
const calidadDatosService = new CalidadDatosService(pool);
const calcularAuditoria = () => calidadDatosService.calcularAuditoria();
const calcularBenford = () => calidadDatosService.calcularBenford();

const resumen360Service = new Resumen360Service([
  { num: '01', id: 'eje01', titulo: 'Contraseñas y Permisos', subtitulo: 'Control de accesos RBAC, MFA, claves y SoD',
    evaluate: async () => { const r = await auditarEje01Accesos(pool); return { score: r.score, indicador: `${r.kpis.usuarios_conformes}/${r.kpis.total_usuarios} usuarios conformes · ${r.kpis.cesados_activos} cesado activo`, raw: r }; } },
  { num: '02', id: 'eje02', titulo: 'Auditoría de Seguridad', subtitulo: 'Cabeceras OWASP, Rate-Limit, SQLi/XSS y BD',
    evaluate: async () => { const r = await auditarEje02Seguridad(pool, PORT); return { score: r.score, indicador: `Hardening ${r.hardening_activo ? 'ACTIVO' : 'INACTIVO'} · ${r.cabeceras.filter((h) => h.presente).length}/6 cabeceras`, raw: r }; } },
  { num: '03', id: 'eje03', titulo: 'Auditoría de Base de Datos', subtitulo: 'Duplicados, inconsistencias, RUC y Benford',
    evaluate: async () => { const r = await calcularAuditoria(); return { score: r.puntaje.logro, indicador: `PGPCD ${r.puntaje.pgpcd}/5 · ${r.resumenHallazgos.total} hallazgos`, raw: r }; } },
  { num: '04', id: 'eje04', titulo: 'Auditoría de Logs', subtitulo: 'Actividad y operaciones sospechosas (SIEM)',
    evaluate: async () => { const r = await auditarEje04Logs(pool); return { score: r.score, indicador: `${r.stats.total_eventos} eventos · ${r.alertas.length} alertas sospechosas`, raw: r }; } },
  { num: '05', id: 'eje05', titulo: 'Auditoría de Cambios', subtitulo: 'Programas (SHA-256), DDL y configuraciones',
    evaluate: async () => { const r = await auditarEje05Cambios(pool, ROOT_DIR); return { score: r.score, indicador: `${r.kpis.cambios_sin_rfc} cambios sin RFC · ${r.kpis.programas_alterados} archivos alterados`, raw: r }; } },
  { num: '06', id: 'eje06', titulo: 'Integridad de Datos (CRUD)', subtitulo: 'Operaciones CRUD y sellos criptográficos SHA-256',
    evaluate: async () => { const r = await auditarEje06IntegridadCrud(pool); return { score: r.score, indicador: `${r.kpis.sellos_adulterados} sellos rotos · Anti-DELETE ${r.borrado_fisico_bloqueado ? 'ON' : 'OFF'}`, raw: r }; } },
  { num: '07', id: 'eje07', titulo: 'Cumplimiento ISO 27001:2022', subtitulo: 'Evaluación Anexo A (Dominios 5, 6, 7 y 8)',
    evaluate: async () => { const r = await auditarEje07Iso27001(pool); return { score: r.score, indicador: `${r.totales.cumplen}/${r.totales.evaluados} controles cumplen · ${r.nivelMadurez}`, raw: r }; } },
  { num: '08', id: 'eje08', titulo: 'Auditoría de Rendimiento', subtitulo: 'Latencia API (p95) y EXPLAIN ANALYZE SQL',
    evaluate: async () => { const r = await auditarEje08Rendimiento(pool, mw); return { score: r.score, indicador: `p95 ${r.http.p95_ms} ms · ${r.cuellos_detectados} cuellos Seq Scan`, raw: r }; } },
  { num: '09', id: 'eje09', titulo: 'Auditoría de Disponibilidad', subtitulo: 'SLA, MTBF, MTTR y redundancia de servicios',
    evaluate: async () => { const r = await auditarEje09Disponibilidad(pool); return { score: r.score, indicador: `SLA ${r.kpis.disponibilidad_promedio_pct} % · ${r.kpis.servicios_operativos}/${r.kpis.servicios_totales} operativos`, raw: r }; } },
  { num: '10', id: 'eje10', titulo: 'Auditoría de Respaldo', subtitulo: 'Backups .json.gz, SHA-256, RPO y prueba RTO',
    evaluate: async () => { const r = await auditarEje10Respaldo(pool, ROOT_DIR); return { score: r.score, indicador: `RPO ${r.kpis.cumple_rpo ? 'OK' : 'VENCIDO'} (${r.kpis.antiguedad_ultimo_h} h) · RTO ${r.kpis.ultimo_rto_seg !== null ? r.kpis.ultimo_rto_seg + ' s' : 'Sin probar'}`, raw: r }; } },
]);
const calcularResumen360 = () => resumen360Service.calcular();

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
  if (resetEnCurso) {
    await resetEnCurso;
    return res.json({ ok: true, mensaje: 'Laboratorio ya restablecido' });
  }
  const ejecutarReset = async () => {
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
  };
  resetEnCurso = ejecutarReset();
  try {
    await resetEnCurso;
  } finally {
    resetEnCurso = null;
  }
  res.json({ ok: true });
}));

// 6. Integraciones y Herramientas de Auditoría TI (Prometheus/Grafana, SOAP/WSDL, SIEM CEF/ECS/Wazuh, OWASP ZAP/OpenAPI/SARIF, pgAudit/CAAT)
const baseUrlOf = (req) => {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
};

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
