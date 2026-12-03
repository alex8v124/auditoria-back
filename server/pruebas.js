'use strict';
// Pruebas del plan de remediación (sección 16.3 · script 05_pruebas_remediacion.sql del informe).
// Cada prueba intenta insertar/modificar un dato incorrecto dentro de una transacción que SIEMPRE
// se revierte. No deja rastro en la base.
//  - Si la restricción existe → el motor rechaza con el SQLSTATE esperado  (CONTROL EFECTIVO)
//  - Si no hay error        → el dato incorrecto fue aceptado               (CONTROL AUSENTE)

const PRUEBAS_RECHAZO = [
  { id: 'T-01', regla: 'R-01', hallazgo: 'H-02', titulo: 'RUC con dígito verificador errado', esperado: '23514', restriccion: 'chk_ruc_valido' },
  { id: 'T-02', regla: 'R-02', hallazgo: 'H-04', titulo: 'Contrato con monto en cero', esperado: '23514', restriccion: 'chk_monto_positivo' },
  { id: 'T-03', regla: 'R-02', hallazgo: 'H-03', titulo: 'Contrato que apunta a un proveedor inexistente', esperado: '23503', restriccion: 'fk_contratos_proveedor' },
  { id: 'T-04', regla: 'R-03', hallazgo: 'H-01', titulo: 'Contrato suscrito antes de la buena pro (trigger)', esperado: '23514', restriccion: 'trg_contrato_fechas' },
  { id: 'T-05', regla: 'R-03', hallazgo: 'H-01', titulo: 'Vigencia del contrato negativa', esperado: '23514', restriccion: 'chk_vigencia_positiva' },
  { id: 'T-06', regla: 'R-04', hallazgo: 'H-07', titulo: 'Contrato duplicado en la misma entidad', esperado: '23505', restriccion: 'ux_contratos_entidad_numero' },
  { id: 'T-07', regla: 'R-05', hallazgo: 'H-06', titulo: 'app_seace intenta borrar la bitácora de auditoría', esperado: '42501', restriccion: 'REVOKE sobre seace_auditoria' },
];

const INS_CONTRATO = `INSERT INTO contratos (numero_contrato, id_entidad, id_proceso, id_proveedor, monto_adjudicado,
  fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia, objeto_contratacion)
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Contrato de prueba de remediación')`;
const USUARIO_FUNCIONAL = 'operador.entidad@ejemplo.gob.pe';

async function ejecutarPruebas(pool) {
  const client = await pool.connect();
  const resultados = [];
  let positiva = null;
  const extras = [];
  const avisos = [];
  client.on('notice', (n) => avisos.push(n.message));
  try {
    await client.query('SET search_path TO seace_lab');
    // Un proceso válido y un proveedor con RUC correcto como base de las pruebas
    const base = (await client.query(`
      SELECT ps.id_proceso, ps.id_entidad, ps.fecha_buena_pro
      FROM procesos_seleccion ps
      WHERE ps.fecha_buena_pro >= ps.fecha_convocatoria ORDER BY ps.id_proceso LIMIT 1`)).rows[0];
    const prov = (await client.query(`SELECT id_proveedor FROM proveedores p
      WHERE (SELECT es_valido FROM fn_valida_ruc(p.ruc)) ORDER BY id_proveedor LIMIT 1`)).rows[0].id_proveedor;
    const bp = new Date(base.fecha_buena_pro);
    const d = (n) => { const x = new Date(bp); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

    const sentencias = {
      'T-01': [`INSERT INTO proveedores (ruc, razon_social) VALUES ('20100000008', 'PROVEEDOR DE PRUEBA RUC INVALIDO')`],
      'T-02': [INS_CONTRATO, ['CT-PRUEBA-002', base.id_entidad, base.id_proceso, prov, 0, d(7), d(8), d(120)]],
      'T-03': [INS_CONTRATO, ['CT-PRUEBA-003', base.id_entidad, base.id_proceso, 99999999, 100000, d(7), d(8), d(120)]],
      'T-04': [INS_CONTRATO, ['CT-PRUEBA-004', base.id_entidad, base.id_proceso, prov, 100000, d(-20), d(-19), d(100)]],
      'T-05': [INS_CONTRATO, ['CT-PRUEBA-005', base.id_entidad, base.id_proceso, prov, 100000, d(7), d(30), d(10)]],
    };

    for (const t of PRUEBAS_RECHAZO) {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.usuario_seace = '${USUARIO_FUNCIONAL}'`);
      let estado, codigo = null, mensaje = null;
      try {
        if (t.id === 'T-06') {
          const ex = (await client.query(`SELECT id_entidad, numero_contrato, id_proceso, id_proveedor, monto_adjudicado,
             fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia FROM contratos
             WHERE id_entidad IS NOT NULL ORDER BY id_contrato LIMIT 1`)).rows[0];
          await client.query(INS_CONTRATO, [ex.numero_contrato, ex.id_entidad, ex.id_proceso, ex.id_proveedor, ex.monto_adjudicado,
            ex.fecha_suscripcion, ex.fecha_inicio_vigencia, ex.fecha_fin_vigencia]);
        } else if (t.id === 'T-07') {
          await client.query('SET LOCAL ROLE app_seace');
          await client.query('DELETE FROM seace_auditoria.bitacora');
        } else {
          const [sql, params] = sentencias[t.id];
          await client.query(sql, params);
        }
        estado = 'ACEPTADO'; // el dato incorrecto entró: no hay control
      } catch (e) {
        codigo = e.code; mensaje = e.message;
        estado = e.code === t.esperado ? 'RECHAZADO' : 'ERROR_INESPERADO';
        // T-07 antes de la remediación: el rol o el esquema no existen → sin control instalado
        if (t.id === 'T-07' && ['42704', '3F000', '42P01', '22023'].includes(e.code)) estado = 'ACEPTADO';
      }
      await client.query('ROLLBACK');
      resultados.push({ ...t, estado, codigo, mensaje });
    }

    // Prueba positiva: un dato válido SÍ entra y la bitácora guarda usuario real, monto antes y después
    await client.query('BEGIN');
    try {
      await client.query(`SET LOCAL app.usuario_seace = '${USUARIO_FUNCIONAL}'`);
      await client.query(INS_CONTRATO, ['CT-PRUEBA-OK', base.id_entidad, base.id_proceso, prov, 50000, d(7), d(8), d(120)]);
      await client.query(`UPDATE contratos SET monto_adjudicado = 52000 WHERE numero_contrato = 'CT-PRUEBA-OK'`);
      const tieneBit = (await client.query(`SELECT to_regclass('seace_auditoria.bitacora') IS NOT NULL AS ok`)).rows[0].ok;
      let bitRows = [];
      if (tieneBit) {
        const b = await client.query(`SELECT operacion, usuario_funcional, usuario_bd,
            antes->>'monto_adjudicado' AS monto_antes, despues->>'monto_adjudicado' AS monto_despues
          FROM seace_auditoria.bitacora WHERE tabla = 'contratos' AND coalesce(despues->>'numero_contrato', antes->>'numero_contrato') = 'CT-PRUEBA-OK'
          ORDER BY id_evento`);
        bitRows = b.rows;
      }
      positiva = { insertado: true, bitacora: bitRows };
    } catch (e) {
      positiva = { insertado: false, error: e.message, code: e.code };
    }
    await client.query('ROLLBACK');

    // Verificaciones adicionales (R-04, R-06, R-07): solo si la remediación ya fue aplicada
    const aplicada = (await client.query(`SELECT to_regclass('seace_cuarentena.proveedores_ruc_invalido') IS NOT NULL AS ok`)).rows[0].ok;
    if (aplicada) {
      const q = async (titulo, sql) => { const r = await client.query(sql); extras.push({ titulo, valor: r.rows[0] }); };
      await q('R-01 · RUC inválidos en cuarentena (evidencia conservada)', `SELECT count(*)::int AS en_cuarentena_ruc FROM seace_cuarentena.proveedores_ruc_invalido`);
      await q('R-04 · Duplicados en cuarentena', `SELECT count(*)::int AS en_cuarentena_dup FROM seace_cuarentena.contratos_duplicados`);
      await q('R-06 · Grupos en la vista de alerta de fraccionamiento', `SELECT count(*)::int AS grupos_alerta FROM v_alerta_fraccionamiento`);
      await q('R-07 · Limpieza de texto (ya no borra el dato)', `SELECT fn_limpia_texto('Adquisición – lote ´A´') AS texto_limpio`);
      await client.query('BEGIN');
      avisos.length = 0;
      await client.query('CALL sp_conciliar_carga(0)');
      const c = (await client.query('SELECT filas_origen, filas_destino, filas_rechazadas, conciliada FROM control_carga_etl ORDER BY id_carga DESC LIMIT 1')).rows[0];
      await client.query('ROLLBACK');
      extras.push({ titulo: 'R-07 · Conciliación del ETL detecta que la carga no cuadra', valor: c, aviso: avisos.find((m) => /ETL-001/.test(m)) || null });
    }
  } finally {
    client.release();
  }
  const rechazados = resultados.filter((r) => r.estado === 'RECHAZADO').length;
  return { resultados, positiva, extras, rechazados, total: resultados.length };
}

module.exports = { PRUEBAS_RECHAZO, ejecutarPruebas };
