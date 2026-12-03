'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// =====================================================================
// EJE 04: AUDITORÍA DE LOGS (ACTIVIDAD Y OPERACIONES SOSPECHOSAS)
// EJE 05: AUDITORÍA DE CAMBIOS (PROGRAMAS, DATOS Y CONFIGURACIONES)
// EJE 06: AUDITORÍA DE INTEGRIDAD DE DATOS (CRUD + SHA-256)
// =====================================================================

const ARCHIVOS_PROGRAMA = [
  ['server/index.js', 'API Principal Express', 'v3.2.0'],
  ['server/middleware.js', 'Middleware Seguridad y RBAC', 'v3.2.0'],
  ['server/queries.js', 'Motor CAATs SQL (A-F)', 'v3.1.0'],
  ['server/pruebas.js', 'Suite Pruebas Rechazo BD', 'v3.1.0'],
  ['db/01_esquema_y_datos.sql', 'Carga Base Laboratorio', 'v1.0.0'],
  ['db/02_validaciones.sql', 'Scripts Validaciones SQL', 'v1.0.0'],
  ['db/04_remediacion.sql', 'Plan Remediación Datos', 'v1.1.0'],
  ['db/05_estructura_10_auditorias.sql', 'Esquema 10 Auditorías', 'v2.0.0'],
  ['db/06_remediacion_integral.sql', 'Remediación Integral ISO', 'v2.0.0'],
];

function hashArchivo(absPath) {
  const buf = fs.readFileSync(absPath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length,
  };
}

async function sincronizarManifiestoBase(pool, rootDir) {
  for (const [rel, modulo, ver] of ARCHIVOS_PROGRAMA) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) continue;
    const { sha256, bytes } = hashArchivo(abs);
    await pool.query(`
      INSERT INTO seace_ops.manifiesto_archivos (ruta_relativa, modulo, version_base, sha256_base, bytes_base)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (ruta_relativa) DO UPDATE
      SET sha256_base = EXCLUDED.sha256_base, bytes_base = EXCLUDED.bytes_base, fecha_firma = now()`,
      [rel, modulo, ver, sha256, bytes]);
  }
}

// ---------------- EJE 04: LOGS Y SIEM ----------------
async function auditarEje04Logs(pool, filtro = '') {
  const stats = (await pool.query(`
    SELECT count(*)::int AS total_eventos,
           count(*) FILTER (WHERE codigo_http >= 400)::int AS eventos_error_o_denegados,
           count(*) FILTER (WHERE codigo_http = 401)::int AS logins_fallidos,
           count(*) FILTER (WHERE codigo_http = 403)::int AS accesos_prohibidos,
           count(*) FILTER (WHERE extract(hour FROM momento) BETWEEN 0 AND 5 AND metodo IN ('POST','PUT','DELETE'))::int AS mutaciones_madrugada,
           count(DISTINCT usuario)::int AS usuarios_activos,
           count(DISTINCT ip_origen)::int AS ips_distintas
    FROM seace_ops.logs_actividad`)).rows[0];

  // Reglas analíticas de detección de operaciones sospechosas (SIEM SQL)
  const alertas = (await pool.query(`
    -- R1: Fuerza bruta por IP (>= 5 logins fallidos)
    SELECT 'SOS-01' AS regla, 'CRITICA' AS severidad, 'Ataque de fuerza bruta detectado' AS tipo,
           ip_origen AS actor, count(*)::int AS eventos, max(momento) AS ultimo_evento,
           'Múltiples intentos fallidos (HTTP 401) contra cuenta ' || max(usuario) AS descripcion
    FROM seace_ops.logs_actividad
    WHERE accion = 'AUTH_LOGIN_FAIL' OR codigo_http = 401
    GROUP BY ip_origen HAVING count(*) >= 5
    UNION ALL
    -- R2: Escritura / borrado en horario atípico de madrugada (00:00 - 05:59)
    SELECT 'SOS-02', 'ALTA', 'Modificación en horario de madrugada (00:00–05:59)',
           usuario || ' (' || ip_origen || ')', count(*)::int, max(momento),
           string_agg(DISTINCT accion || ' sobre ' || COALESCE(recurso,'-'), '; ')
    FROM seace_ops.logs_actividad
    WHERE extract(hour FROM momento) BETWEEN 0 AND 5 AND metodo IN ('POST','PUT','DELETE')
    GROUP BY usuario, ip_origen
    UNION ALL
    -- R3: Operaciones realizadas por personal CESADO
    SELECT 'SOS-03', 'CRITICA', 'Actividad ejecutada por cuenta de ex-trabajador CESADO',
           l.usuario || ' (' || l.ip_origen || ')', count(*)::int, max(l.momento),
           string_agg(DISTINCT l.accion, ', ') || ' pese a vínculo laboral CESADO'
    FROM seace_ops.logs_actividad l
    JOIN seace_seguridad.usuarios u ON u.username = l.usuario
    WHERE u.estado_laboral = 'CESADO'
    GROUP BY l.usuario, l.ip_origen
    UNION ALL
    -- R4: Extracción / volcado masivo (>= 1000 registros)
    SELECT 'SOS-04', 'ALTA', 'Extracción masiva inusual de registros (riesgo de exfiltración)',
           usuario || ' (' || ip_origen || ')', count(*)::int, max(momento),
           'Total extraído: ' || sum(filas_afectadas) || ' filas (' || string_agg(DISTINCT COALESCE(recurso,'tabla'), ', ') || ')'
    FROM seace_ops.logs_actividad
    WHERE filas_afectadas >= 1000
    GROUP BY usuario, ip_origen
    UNION ALL
    -- R5: Escalamiento / acceso denegado a recursos críticos (HTTP 403)
    SELECT 'SOS-05', 'MEDIA', 'Intentos bloqueados de acceso no autorizado / borrado de logs',
           usuario || ' (' || rol || ')', count(*)::int, max(momento),
           string_agg(DISTINCT ruta, ', ')
    FROM seace_ops.logs_actividad
    WHERE codigo_http = 403
    GROUP BY usuario, rol
    ORDER BY ultimo_evento DESC`)).rows;

  const params = [];
  let where = '';
  if (filtro === 'sospechosos') {
    where = `WHERE l.codigo_http >= 400
                OR (extract(hour FROM l.momento) BETWEEN 0 AND 5 AND l.metodo IN ('POST','PUT','DELETE'))
                OR l.filas_afectadas >= 1000
                OR EXISTS (SELECT 1 FROM seace_seguridad.usuarios u WHERE u.username = l.usuario AND u.estado_laboral = 'CESADO')`;
  } else if (filtro) {
    params.push(`%${filtro}%`);
    where = `WHERE l.usuario ILIKE $1 OR l.accion ILIKE $1 OR l.ruta ILIKE $1 OR l.ip_origen ILIKE $1`;
  }

  const recientes = (await pool.query(`
    SELECT l.id_log, l.momento, l.usuario, l.rol, l.ip_origen, l.metodo, l.ruta,
           l.accion, l.recurso, l.codigo_http, l.duracion_ms, l.filas_afectadas, l.detalle,
           (l.codigo_http >= 400
             OR (extract(hour FROM l.momento) BETWEEN 0 AND 5 AND l.metodo IN ('POST','PUT','DELETE'))
             OR l.filas_afectadas >= 1000
             OR COALESCE(u.estado_laboral, 'ACTIVO') = 'CESADO') AS es_sospechoso
    FROM seace_ops.logs_actividad l
    LEFT JOIN seace_seguridad.usuarios u ON u.username = l.usuario
    ${where}
    ORDER BY l.momento DESC, l.id_log DESC
    LIMIT 60`, params)).rows;

  const bitacoraInmutable = (await pool.query(`
    SELECT count(*)::int AS c FROM information_schema.tables
    WHERE table_schema = 'seace_auditoria' AND table_name = 'bitacora'`)).rows[0].c > 0;

  const score = bitacoraInmutable ? 92 : 48;

  return {
    score,
    bitacoraInmutable,
    stats,
    alertas,
    recientes,
  };
}

// ---------------- EJE 05: AUDITORÍA DE CAMBIOS ----------------
// Variable en memoria para permitir simular una alteración no autorizada en código durante la demo sin dañar archivos reales
let simulacionCambioPrograma = null;

async function auditarEje05Cambios(pool, rootDir) {
  const base = (await pool.query('SELECT * FROM seace_ops.manifiesto_archivos ORDER BY ruta_relativa')).rows;
  const archivos = base.map((b) => {
    const abs = path.join(rootDir, b.ruta_relativa);
    let actual = { sha256: 'NO_ENCONTRADO', bytes: 0 };
    if (fs.existsSync(abs)) actual = hashArchivo(abs);
    if (simulacionCambioPrograma && simulacionCambioPrograma === b.ruta_relativa) {
      actual.sha256 = crypto.createHash('sha256').update(actual.sha256 + ':HOTFIX_NO_AUTORIZADO').digest('hex');
    }
    const integro = actual.sha256 === b.sha256_base.trim();
    return {
      ruta: b.ruta_relativa,
      modulo: b.modulo,
      version_base: b.version_base,
      sha256_base: b.sha256_base.trim(),
      sha256_actual: actual.sha256,
      bytes: actual.bytes,
      firmado_por: b.firmado_por,
      integro,
    };
  });

  const cambiosSistema = (await pool.query(`
    SELECT id_cambio, momento, categoria, componente, version_anterior, version_nueva,
           usuario, ticket_rfc, aprobado_por, autorizado, resumen, detalle_diff
    FROM seace_ops.cambios_sistema
    ORDER BY momento DESC, id_cambio DESC LIMIT 40`)).rows;

  // Cambios en datos (une operaciones CRUD registradas y, si existe, la bitácora inmutable de triggers)
  const tieneBit = (await pool.query(`SELECT to_regclass('seace_auditoria.bitacora') IS NOT NULL AS ok`)).rows[0].ok;
  let cambiosDatos = (await pool.query(`
    SELECT momento, operacion, tabla, id_registro::text AS id_registro, usuario, rol AS origen, via_aplicacion, antes, despues
    FROM seace_ops.cambios_datos_crud
    ORDER BY momento DESC LIMIT 25`)).rows;

  if (tieneBit) {
    const bit = (await pool.query(`
      SELECT momento, operacion, tabla, id_registro, usuario_funcional AS usuario, 'TRIGGER_BD (' || usuario_bd || ')' AS origen,
             true AS via_aplicacion, antes, despues
      FROM seace_auditoria.bitacora
      ORDER BY momento DESC LIMIT 20`)).rows;
    cambiosDatos = [...bit, ...cambiosDatos].sort((a, b) => new Date(b.momento) - new Date(a.momento)).slice(0, 30);
  }

  const noAutorizados = cambiosSistema.filter((c) => !c.autorizado).length;
  const programasAlterados = archivos.filter((a) => !a.integro).length;
  const score = Math.max(15, 100 - noAutorizados * 15 - programasAlterados * 25 - (tieneBit ? 0 : 15));

  return {
    score,
    tieneBitacoraTrigger: tieneBit,
    kpis: {
      archivos_monitoreados: archivos.length,
      programas_integros: archivos.filter((a) => a.integro).length,
      programas_alterados: programasAlterados,
      cambios_totales: cambiosSistema.length,
      cambios_con_rfc: cambiosSistema.filter((c) => c.autorizado).length,
      cambios_sin_rfc: noAutorizados,
      cambios_datos: cambiosDatos.length,
    },
    archivos,
    cambiosSistema,
    cambiosDatos,
  };
}

function alternarSimulacionPrograma(activar) {
  simulacionCambioPrograma = activar ? 'server/queries.js' : null;
  return simulacionCambioPrograma;
}

// ---------------- EJE 06: INTEGRIDAD DE DATOS (CRUD) ----------------
async function auditarEje06IntegridadCrud(pool) {
  const pol = (await pool.query('SELECT borrado_fisico_bloqueado FROM seace_seguridad.politica_seguridad WHERE id_politica = 1')).rows[0];

  const verificacionSellos = (await pool.query(`
    SELECT s.id_registro, c.numero_contrato, c.id_entidad, c.id_proveedor, c.monto_adjudicado,
           s.estado_logico, s.version, s.actualizado_por, s.actualizado_en,
           s.hash_sha256 AS hash_guardado,
           CASE WHEN c.id_contrato IS NULL THEN 'ELIMINADO_FISICO'
                ELSE seace_ops.fn_hash_contrato_fila(c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion)
           END AS hash_actual
    FROM seace_ops.sellos_crud s
    LEFT JOIN seace_lab.contratos c ON c.id_contrato = s.id_registro
    WHERE s.tabla = 'contratos'
    ORDER BY s.id_registro`)).rows;

  const adulterados = verificacionSellos.filter((r) => r.hash_actual !== r.hash_guardado.trim());
  const resumenOps = (await pool.query(`
    SELECT operacion, count(*)::int AS total
    FROM seace_ops.cambios_datos_crud
    GROUP BY operacion ORDER BY total DESC`)).rows;

  const borradosFisicos = (await pool.query(`
    SELECT count(*)::int AS c FROM seace_ops.cambios_datos_crud WHERE operacion = 'DELETE_FISICO'`)).rows[0].c;
  const bypassBd = (await pool.query(`
    SELECT count(*)::int AS c FROM seace_ops.cambios_datos_crud WHERE via_aplicacion = false`)).rows[0].c;

  const score = Math.max(15, 100 - adulterados.length * 15 - (pol.borrado_fisico_bloqueado ? 0 : 25));

  return {
    score,
    borrado_fisico_bloqueado: pol.borrado_fisico_bloqueado,
    kpis: {
      registros_sellados: verificacionSellos.length,
      sellos_integros: verificacionSellos.length - adulterados.length,
      sellos_adulterados: adulterados.length,
      anulaciones_logicas: verificacionSellos.filter((r) => r.estado_logico === 'ANULADO').length,
      borrados_fisicos_historicos: borradosFisicos,
      accesos_bypass_bd: bypassBd,
    },
    adulterados: adulterados.slice(0, 20),
    resumenOps,
  };
}

// ---------------- OPERACIONES REALES CRUD (CONTRATOS Y PROVEEDORES) ----------------
async function listarContratosCrud(pool, buscar = '', limite = 25) {
  const lim = Math.min(100, Math.max(5, Number(limite) || 25));
  const params = [lim];
  let where = '';
  if (buscar) {
    params.push(`%${buscar}%`);
    where = `WHERE c.numero_contrato ILIKE $2 OR c.objeto_contratacion ILIKE $2 OR p.ruc ILIKE $2 OR p.razon_social ILIKE $2`;
  }
  const rows = (await pool.query(`
    SELECT c.id_contrato, c.numero_contrato, c.id_entidad, e.nombre_entidad,
           c.id_proceso, ps.numero_proceso, c.id_proveedor, p.ruc AS ruc_proveedor, p.razon_social,
           c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia,
           c.objeto_contratacion,
           COALESCE(s.estado_logico, 'ACTIVO') AS estado_logico,
           s.version,
           CASE
             WHEN s.hash_sha256 IS NULL THEN 'SIN_SELLO'
             WHEN s.hash_sha256 = seace_ops.fn_hash_contrato_fila(c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion)
               THEN 'INTEGRO'
             ELSE 'ADULTERADO'
           END AS integridad_sha256
    FROM seace_lab.contratos c
    LEFT JOIN seace_lab.entidades e ON e.id_entidad = c.id_entidad
    LEFT JOIN seace_lab.procesos_seleccion ps ON ps.id_proceso = c.id_proceso
    LEFT JOIN seace_lab.proveedores p ON p.id_proveedor = c.id_proveedor
    LEFT JOIN seace_ops.sellos_crud s ON s.tabla = 'contratos' AND s.id_registro = c.id_contrato
    ${where}
    ORDER BY (s.hash_sha256 IS NOT NULL AND s.hash_sha256 <> seace_ops.fn_hash_contrato_fila(c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion)) DESC,
             c.id_contrato DESC
    LIMIT $1`, params)).rows;
  return rows;
}

async function crearContratoCrud(pool, body, user) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.usuario_seace', $1, true)`, [user.username]);
    const proc = (await client.query(`
      SELECT id_proceso, id_entidad, fecha_buena_pro
      FROM seace_lab.procesos_seleccion
      WHERE id_proceso = COALESCE($1::int, 1) LIMIT 1`, [body.id_proceso || 1])).rows[0];
    if (!proc) throw new Error('El proceso de selección indicado no existe.');

    const ins = await client.query(`
      INSERT INTO seace_lab.contratos
        (numero_contrato, id_entidad, id_proceso, id_proveedor, monto_adjudicado, fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia, objeto_contratacion)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *`, [
      body.numero_contrato,
      body.id_entidad || proc.id_entidad,
      proc.id_proceso,
      body.id_proveedor,
      body.monto_adjudicado,
      body.fecha_suscripcion,
      body.fecha_inicio_vigencia,
      body.fecha_fin_vigencia,
      body.objeto_contratacion,
    ]);
    const c = ins.rows[0];
    const h = (await client.query(`
      SELECT seace_ops.fn_hash_contrato_fila($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS h`,
      [c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion])).rows[0].h;

    await client.query(`
      INSERT INTO seace_ops.sellos_crud (tabla, id_registro, hash_sha256, version, estado_logico, actualizado_por, actualizado_en)
      VALUES ('contratos', $1, $2, 1, 'ACTIVO', $3, now())`, [c.id_contrato, h, user.username]);

    await client.query(`
      INSERT INTO seace_ops.cambios_datos_crud (operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues, hash_resultante)
      VALUES ('CREATE', 'contratos', $1, $2, $3, true, NULL, $4::jsonb, $5)`,
      [c.id_contrato, user.username, user.roles?.[0] || 'OPERADOR', JSON.stringify(c), h]);

    await client.query('COMMIT');
    return { contrato: c, hash_sha256: h };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function actualizarContratoCrud(pool, idContrato, body, user) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.usuario_seace', $1, true)`, [user.username]);
    const prev = (await client.query('SELECT * FROM seace_lab.contratos WHERE id_contrato = $1', [idContrato])).rows[0];
    if (!prev) throw new Error('Contrato no encontrado');

    const upd = await client.query(`
      UPDATE seace_lab.contratos
         SET monto_adjudicado    = COALESCE($2, monto_adjudicado),
             objeto_contratacion = COALESCE($3, objeto_contratacion),
             fecha_fin_vigencia  = COALESCE($4, fecha_fin_vigencia)
       WHERE id_contrato = $1
       RETURNING *`, [idContrato, body.monto_adjudicado, body.objeto_contratacion, body.fecha_fin_vigencia]);
    const c = upd.rows[0];
    const h = (await client.query(`
      SELECT seace_ops.fn_hash_contrato_fila($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS h`,
      [c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion])).rows[0].h;

    await client.query(`
      INSERT INTO seace_ops.sellos_crud (tabla, id_registro, hash_sha256, version, estado_logico, actualizado_por, actualizado_en)
      VALUES ('contratos', $1, $2, 1, 'ACTIVO', $3, now())
      ON CONFLICT (tabla, id_registro) DO UPDATE
      SET hash_sha256 = EXCLUDED.hash_sha256, version = seace_ops.sellos_crud.version + 1,
          actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`, [c.id_contrato, h, user.username]);

    await client.query(`
      INSERT INTO seace_ops.cambios_datos_crud (operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues, hash_resultante)
      VALUES ('UPDATE', 'contratos', $1, $2, $3, true, $4::jsonb, $5::jsonb, $6)`,
      [c.id_contrato, user.username, user.roles?.[0] || 'OPERADOR', JSON.stringify(prev), JSON.stringify(c), h]);

    await client.query('COMMIT');
    return { contrato: c, hash_sha256: h };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function eliminarContratoCrud(pool, idContrato, modo, user) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.usuario_seace', $1, true)`, [user.username]);
    const prev = (await client.query('SELECT * FROM seace_lab.contratos WHERE id_contrato = $1', [idContrato])).rows[0];
    if (!prev) throw new Error('Contrato no encontrado');

    if (modo === 'FISICO') {
      // Si la remediación activó trg_bloquear_delete_contratos, PostgreSQL lanzará SEACE-CRUD-001 aquí mismo!
      await client.query('DELETE FROM seace_lab.contratos WHERE id_contrato = $1', [idContrato]);
      await client.query(`
        INSERT INTO seace_ops.cambios_datos_crud (operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues)
        VALUES ('DELETE_FISICO', 'contratos', $1, $2, $3, true, $4::jsonb, NULL)`,
        [idContrato, user.username, user.roles?.[0] || 'OPERADOR', JSON.stringify(prev)]);
      await client.query('COMMIT');
      return { modo: 'FISICO', mensaje: 'Registro eliminado físicamente (riesgo de pérdida de trazabilidad)' };
    }

    // Modo recomendado: Anulación lógica conservando registro y sello SHA-256
    const h = (await client.query(`
      SELECT seace_ops.fn_hash_contrato_fila($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS h`,
      [prev.id_contrato, prev.numero_contrato, prev.id_entidad, prev.id_proceso, prev.id_proveedor, prev.monto_adjudicado, prev.fecha_suscripcion, prev.fecha_inicio_vigencia, prev.fecha_fin_vigencia, prev.objeto_contratacion])).rows[0].h;

    await client.query(`
      INSERT INTO seace_ops.sellos_crud (tabla, id_registro, hash_sha256, version, estado_logico, actualizado_por, actualizado_en)
      VALUES ('contratos', $1, $2, 1, 'ANULADO', $3, now())
      ON CONFLICT (tabla, id_registro) DO UPDATE
      SET estado_logico = 'ANULADO', version = seace_ops.sellos_crud.version + 1,
          actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`, [idContrato, h, user.username]);

    await client.query(`
      INSERT INTO seace_ops.cambios_datos_crud (operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues, hash_resultante)
      VALUES ('DELETE_LOGICO', 'contratos', $1, $2, $3, true, $4::jsonb, '{"estado_logico":"ANULADO"}'::jsonb, $5)`,
      [idContrato, user.username, user.roles?.[0] || 'OPERADOR', JSON.stringify(prev), h]);

    await client.query('COMMIT');
    return { modo: 'LOGICO', mensaje: 'Contrato anulado lógicamente conservando evidencia y sello SHA-256' };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function simularBypassTamperingBd(pool) {
  // Altera directamente monto_adjudicado (+S/ 25,000) en un contrato sellado SIN actualizar sellos_crud (simula un cambio hecho con cliente SQL externo)
  const target = (await pool.query(`
    SELECT c.id_contrato, c.numero_contrato, c.monto_adjudicado
    FROM seace_lab.contratos c
    JOIN seace_ops.sellos_crud s ON s.tabla = 'contratos' AND s.id_registro = c.id_contrato
    WHERE c.monto_adjudicado > 0
      AND s.hash_sha256 = seace_ops.fn_hash_contrato_fila(c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion)
    ORDER BY c.id_contrato LIMIT 1`)).rows[0];
  if (!target) throw new Error('No se encontró contrato íntegro para la simulación');

  await pool.query(`UPDATE seace_lab.contratos SET monto_adjudicado = monto_adjudicado + 0.01 WHERE id_contrato = $1`, [target.id_contrato]);
  await pool.query(`
    INSERT INTO seace_ops.cambios_datos_crud (operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues)
    VALUES ('BYPASS_BD', 'contratos', $1, 'conexion_sql_directa', 'SUPERUSER_BD', false,
            jsonb_build_object('monto_original', $2::numeric),
            jsonb_build_object('nota', 'Alteración de +S/ 0.01 directa en tabla saltando el CRUD'))`,
    [target.id_contrato, target.monto_adjudicado]);

  return { id_contrato: target.id_contrato, numero_contrato: target.numero_contrato };
}

module.exports = {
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
};
