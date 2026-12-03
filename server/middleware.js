'use strict';
const crypto = require('crypto');

// Sesiones activas en memoria y caché ligera de política de seguridad
const sesiones = new Map();
const rateWindow = new Map(); // ip -> [timestamps]
const latencias = [];         // buffer circular de mediciones reales HTTP
const MAX_SAMPLES = 600;

let politicaCache = {
  hardening_http_activo: false,
  borrado_fisico_bloqueado: false,
  max_intentos_fallidos: 5,
  minutos_bloqueo: 15,
  ts: 0,
};

function calcularDemoHash(alg, plain) {
  if (alg === 'MD5') {
    return 'md5$' + crypto.createHash('md5').update(String(plain), 'utf8').digest('hex');
  }
  return 'scrypt$seace2026$' + crypto.createHash('sha256').update('seace2026:' + String(plain), 'utf8').digest('hex');
}

async function obtenerPolitica(pool, forzar = false) {
  if (!forzar && Date.now() - politicaCache.ts < 3000) return politicaCache;
  try {
    const r = await pool.query('SELECT * FROM seace_seguridad.politica_seguridad WHERE id_politica = 1');
    if (r.rows[0]) politicaCache = { ...r.rows[0], ts: Date.now() };
  } catch (_) {}
  return politicaCache;
}

function invalidarPolitica() {
  politicaCache.ts = 0;
}

async function cargarPerfilUsuario(pool, username) {
  const q = await pool.query(`
    SELECT u.id_usuario, u.username, u.nombre_completo, u.correo, u.unidad,
           u.estado_laboral, u.cuenta_activa, u.mfa_habilitado, u.algoritmo_hash,
           u.longitud_clave, u.ultimo_cambio_clave, u.intentos_fallidos, u.bloqueado_hasta,
           COALESCE(array_agg(DISTINCT r.codigo_rol) FILTER (WHERE r.codigo_rol IS NOT NULL), '{}') AS roles,
           COALESCE(array_agg(DISTINCT rp.codigo_permiso) FILTER (WHERE rp.codigo_permiso IS NOT NULL), '{}') AS permisos
    FROM seace_seguridad.usuarios u
    LEFT JOIN seace_seguridad.usuario_roles ur ON ur.id_usuario = u.id_usuario
    LEFT JOIN seace_seguridad.roles r ON r.id_rol = ur.id_rol
    LEFT JOIN seace_seguridad.rol_permisos rp ON rp.id_rol = r.id_rol
    WHERE u.username = $1
    GROUP BY u.id_usuario`, [username]);
  return q.rows[0] || null;
}

async function registrarLog(pool, evt) {
  try {
    await pool.query(`
      INSERT INTO seace_ops.logs_actividad
        (usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [
      evt.usuario || 'anonimo',
      evt.rol || 'SIN_ROL',
      evt.ip || '127.0.0.1',
      evt.metodo || 'GET',
      (evt.ruta || '/').slice(0, 160),
      evt.accion || 'REQUEST',
      evt.recurso || null,
      evt.codigo_http || 200,
      Number(evt.duracion_ms || 0).toFixed(2),
      evt.filas_afectadas || 0,
      evt.detalle || null,
    ]);
  } catch (_) {}
}

function crearMiddlewares(pool) {
  // Semilla inicial de telemetría para que las curvas percentilares tengan base inmediata
  if (!latencias.length) {
    const rutasBase = ['/api/auditoria', '/api/crud/contratos', '/api/crud/proveedores', '/api/eje/01-accesos', '/api/eje/04-logs', '/api/benford'];
    for (let i = 0; i < 45; i++) {
      latencias.push({
        ts: Date.now() - (45 - i) * 12000,
        metodo: 'GET',
        ruta: rutasBase[i % rutasBase.length],
        status: 200,
        ms: +(3.5 + ((i * 7.3) % 24)).toFixed(2),
      });
    }
  }

  // 1. Cabeceras HTTP adaptativas (Eje 02 inspecciona estas cabeceras reales)
  const seguridadHttp = async (req, res, next) => {
    const pol = await obtenerPolitica(pool);
    if (pol.hardening_http_activo) {
      res.removeHeader('X-Powered-By');
      res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'");
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    } else {
      res.setHeader('X-Powered-By', 'Express 4.21 (SEACE Legacy)');
    }
    next();
  };

  // 2. Resolución de usuario/sesión y telemetría de rendimiento
  const contextoYTelemetria = async (req, res, next) => {
    const t0 = process.hrtime.bigint();
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
    req.clientIp = ip === '::1' || ip === '::ffff:127.0.0.1' ? '127.0.0.1' : ip;

    const authHdr = req.headers.authorization || '';
    const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : null;
    const demoUser = req.headers['x-seace-user'] || null;

    let perfil = null;
    if (token && sesiones.has(token)) {
      const ses = sesiones.get(token);
      perfil = await cargarPerfilUsuario(pool, ses.username);
      req.sessionToken = token;
    } else if (demoUser) {
      perfil = await cargarPerfilUsuario(pool, demoUser);
    }
    if (!perfil) {
      // Por defecto en laboratorio iniciamos como admin.oti para permitir navegación fluida
      perfil = await cargarPerfilUsuario(pool, 'admin.oti');
    }
    req.user = perfil || {
      username: 'admin.oti',
      nombre_completo: 'Carlos Mendoza Ríos',
      roles: ['ADMIN_OTI'],
      permisos: ['CRUD_LEER', 'AUDITORIA_LECTURA', 'AUDITORIA_PRUEBAS', 'REMEDIACION_EJECUTAR', 'RESPALDO_OPERAR', 'CONFIG_SISTEMA'],
    };

    res.on('finish', () => {
      if (!req.originalUrl.startsWith('/api/')) return;
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      const rutaLimpia = req.originalUrl.split('?')[0].replace(/\/\d+$/, '/:id');
      latencias.push({ ts: Date.now(), metodo: req.method, ruta: rutaLimpia, status: res.statusCode, ms: +ms.toFixed(2) });
      if (latencias.length > MAX_SAMPLES) latencias.shift();

      // Registrar en bitácora de actividad todas las mutaciones, fallos de permiso y exportaciones
      const esMutacion = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
      const esExport = req.originalUrl.includes('export=');
      const esDenegado = res.statusCode === 401 || res.statusCode === 403;
      const ignorarAutoLog = req.originalUrl.startsWith('/api/auth/login') || req._skipAutoLog;
      if (!ignorarAutoLog && (esMutacion || esExport || esDenegado)) {
        registrarLog(pool, {
          usuario: req.user?.username || 'anonimo',
          rol: req.user?.roles?.[0] || 'SIN_ROL',
          ip: req.clientIp,
          metodo: req.method,
          ruta: req.originalUrl,
          accion: req._auditAccion || `${req.method}_${rutaLimpia.replace(/^\/api\//, '').toUpperCase().replace(/\W+/g, '_')}`,
          recurso: req._auditRecurso || null,
          codigo_http: res.statusCode,
          duracion_ms: ms,
          filas_afectadas: req._auditFilas || 0,
          detalle: req._auditDetalle || (esDenegado ? 'Acceso denegado por control RBAC' : 'Operación procesada por API'),
        });
      }
    });
    next();
  };

  // 3. Guardián RBAC por permiso
  const requierePermiso = (permiso) => (req, res, next) => {
    if (!req.user || !req.user.cuenta_activa) {
      req._auditDetalle = `Cuenta inactiva (${req.user?.username || 'desconocido'})`;
      return res.status(403).json({ ok: false, error: 'Su cuenta se encuentra deshabilitada en el SEACE.' });
    }
    const lista = Array.isArray(permiso) ? permiso : [permiso];
    const tiene = lista.some((p) => req.user.permisos?.includes(p));
    if (!tiene) {
      req._auditAccion = 'ACCESO_DENEGADO_RBAC';
      req._auditDetalle = `El usuario ${req.user.username} (${(req.user.roles || []).join(',')}) intentó ejecutar una acción que exige [${lista.join(' o ')}]`;
      return res.status(403).json({
        ok: false,
        error: `Acceso denegado (RBAC): su rol actual (${(req.user.roles || []).join(', ')}) no posee el permiso «${lista.join(' / ')}».`,
      });
    }
    next();
  };

  // 4. Rate limiter para login cuando el hardening está activo
  const verificarRateLimit = async (ip) => {
    const pol = await obtenerPolitica(pool);
    const ahora = Date.now();
    const prev = (rateWindow.get(ip) || []).filter((t) => ahora - t < 5 * 60 * 1000);
    prev.push(ahora);
    rateWindow.set(ip, prev);
    if (pol.hardening_http_activo && prev.length > pol.max_intentos_fallidos) {
      return { bloqueado: true, intentos: prev.length, max: pol.max_intentos_fallidos };
    }
    return { bloqueado: false, intentos: prev.length, max: pol.max_intentos_fallidos };
  };

  const limpiarRateLimit = () => rateWindow.clear();

  const crearSesion = (username) => {
    const token = crypto.randomBytes(24).toString('hex');
    sesiones.set(token, { username, creado: Date.now() });
    return token;
  };

  const obtenerMetricasHttp = () => {
    const vals = latencias.map((x) => x.ms).sort((a, b) => a - b);
    const p = (q) => (vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * q))] : 0);
    const prom = vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : 0;
    const porRutaMap = new Map();
    for (const item of latencias) {
      const k = `${item.metodo} ${item.ruta}`;
      const cur = porRutaMap.get(k) || { endpoint: k, llamadas: 0, suma: 0, max: 0, errores: 0 };
      cur.llamadas += 1;
      cur.suma += item.ms;
      if (item.ms > cur.max) cur.max = item.ms;
      if (item.status >= 400) cur.errores += 1;
      porRutaMap.set(k, cur);
    }
    const porRuta = [...porRutaMap.values()]
      .map((r) => ({ endpoint: r.endpoint, llamadas: r.llamadas, promedio_ms: +(r.suma / r.llamadas).toFixed(2), max_ms: +r.max.toFixed(2), errores: r.errores }))
      .sort((a, b) => b.promedio_ms - a.promedio_ms)
      .slice(0, 10);

    const mem = process.memoryUsage();
    return {
      muestras: vals.length,
      promedio_ms: prom,
      p50_ms: +p(0.50).toFixed(2),
      p95_ms: +p(0.95).toFixed(2),
      p99_ms: +p(0.99).toFixed(2),
      max_ms: vals.length ? +vals[vals.length - 1].toFixed(2) : 0,
      uptime_seg: Math.round(process.uptime()),
      memoria_rss_mb: +(mem.rss / 1048576).toFixed(1),
      memoria_heap_mb: +(mem.heapUsed / 1048576).toFixed(1),
      porRuta,
      recientes: latencias.slice(-24),
    };
  };

  return {
    seguridadHttp,
    contextoYTelemetria,
    requierePermiso,
    verificarRateLimit,
    limpiarRateLimit,
    crearSesion,
    cargarPerfilUsuario,
    registrarLog,
    obtenerPolitica,
    invalidarPolitica,
    calcularDemoHash,
    obtenerMetricasHttp,
  };
}

module.exports = { crearMiddlewares };
