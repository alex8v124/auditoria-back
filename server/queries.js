'use strict';
// Consultas de auditoría (CAATs). Todas son de SOLO LECTURA sobre el esquema seace_lab.
// Las reglas y umbrales provienen del Plan de Auditoría (secciones 5.2 y Anexo 2).

const FN_VALIDA_RUC = `
CREATE OR REPLACE FUNCTION seace_lab.fn_valida_ruc(p_ruc text)
RETURNS TABLE (es_valido boolean, motivo text) LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE v_suma int := 0; v_dv int;
BEGIN
  IF p_ruc IS NULL OR length(p_ruc) <> 11 THEN
    RETURN QUERY SELECT false, 'LONGITUD'; RETURN; END IF;
  IF p_ruc !~ '^[0-9]{11}$' THEN
    RETURN QUERY SELECT false, 'NO_NUMERICO'; RETURN; END IF;
  IF left(p_ruc, 2) NOT IN ('10','15','16','17','20') THEN
    RETURN QUERY SELECT false, 'PREFIJO'; RETURN; END IF;
  FOR i IN 1..10 LOOP
    v_suma := v_suma + substr(p_ruc, i, 1)::int * (ARRAY[5,4,3,2,7,6,5,4,3,2])[i];
  END LOOP;
  v_dv := 11 - (v_suma % 11);
  IF v_dv = 10 THEN v_dv := 0; ELSIF v_dv = 11 THEN v_dv := 1; END IF;
  IF v_dv <> substr(p_ruc, 11, 1)::int THEN
    RETURN QUERY SELECT false, 'DIGITO_VERIFICADOR'; RETURN; END IF;
  RETURN QUERY SELECT true, 'OK';
END $$;`;

const UIT = `WITH uit(anio, valor) AS (VALUES (2024, 5150), (2025, 5350), (2026, 5500))`;

// Cada validación: id, objetivo/regla, SQL mostrado y ejecutado desde el front.
const VALIDACIONES = [
  {
    id: 'A1', grupo: 'A', titulo: 'Exactitud del RUC · resumen por motivo',
    objetivo: 'OE-01 · R-RUC · APO14.06',
    sql: `SELECT v.motivo, count(*)::int AS proveedores,
       round(100.0 * count(*) / sum(count(*)) OVER (), 2) AS pct
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
GROUP BY v.motivo ORDER BY proveedores DESC;`,
  },
  {
    id: 'A2', grupo: 'A', titulo: 'Exactitud del RUC · monto contratado con RUC inválido',
    objetivo: 'OE-01 · R-RUC',
    sql: `SELECT count(DISTINCT p.id_proveedor)::int AS proveedores_invalidos_con_contrato,
       count(c.id_contrato)::int AS contratos,
       sum(c.monto_adjudicado) AS monto_soles
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
JOIN contratos c ON c.id_proveedor = p.id_proveedor
WHERE NOT v.es_valido;`,
  },
  {
    id: 'A3', grupo: 'A', titulo: 'Exactitud del RUC · muestra de evidencia',
    objetivo: 'OE-01 · R-RUC',
    sql: `SELECT p.id_proveedor, p.ruc, v.motivo
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
WHERE NOT v.es_valido ORDER BY v.motivo, p.id_proveedor LIMIT 8;`,
  },
  {
    id: 'B', grupo: 'B', titulo: 'Consistencia cronológica · reglas de fechas',
    objetivo: 'OE-03 · R-CRON · DSS06.02',
    sql: `WITH reglas AS (
  SELECT c.id_contrato, c.monto_adjudicado,
         ps.fecha_buena_pro < ps.fecha_convocatoria      AS r1_bp_antes_conv,
         c.fecha_suscripcion < ps.fecha_buena_pro        AS r2_susc_antes_bp,
         c.fecha_fin_vigencia <= c.fecha_inicio_vigencia AS r3_vigencia_no_positiva
  FROM contratos c JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso)
SELECT count(*) FILTER (WHERE r1_bp_antes_conv)::int        AS r1_bp_antes_convocatoria,
       count(*) FILTER (WHERE r2_susc_antes_bp)::int        AS r2_suscripcion_antes_bp,
       count(*) FILTER (WHERE r3_vigencia_no_positiva)::int AS r3_vigencia_cero_o_negativa,
       count(*) FILTER (WHERE r1_bp_antes_conv OR r2_susc_antes_bp OR r3_vigencia_no_positiva)::int AS contratos_afectados,
       count(*)::int AS contratos_evaluables,
       sum(monto_adjudicado) FILTER (WHERE r1_bp_antes_conv OR r2_susc_antes_bp OR r3_vigencia_no_positiva) AS monto_soles
FROM reglas;`,
  },
  {
    id: 'C1', grupo: 'C', titulo: 'Integridad referencial · registros huérfanos',
    objetivo: 'OE-04 · R-REF · DSS06.02',
    sql: `SELECT 'contratos sin proveedor' AS tipo, count(*)::int AS registros, sum(monto_adjudicado) AS monto_soles
FROM contratos c WHERE c.id_proveedor IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = c.id_proveedor)
UNION ALL
SELECT 'contratos sin proceso', count(*)::int, sum(monto_adjudicado)
FROM contratos c WHERE c.id_proceso IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso = c.id_proceso)
UNION ALL
SELECT 'órdenes sin proveedor', count(*)::int, sum(monto_orden)
FROM ordenes_compra o WHERE o.id_proveedor IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = o.id_proveedor);`,
  },
  {
    id: 'C2', grupo: 'C', titulo: 'Integridad referencial · contratos con al menos una referencia rota',
    objetivo: 'OE-04 · R-REF',
    sql: `SELECT count(*)::int AS contratos_huerfanos, sum(monto_adjudicado) AS monto_soles
FROM contratos c
WHERE NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = c.id_proveedor)
   OR NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso = c.id_proceso);`,
  },
  {
    id: 'D', grupo: 'D', titulo: 'Exactitud de montos · anomalías',
    objetivo: 'OE-05 · R-MONTO · DSS06.04 (margen 10 % fijado por el equipo)',
    sql: `SELECT CASE
         WHEN c.monto_adjudicado IS NULL THEN 'D0 MONTO_NULO'
         WHEN c.monto_adjudicado < 0 THEN 'D1 MONTO_NEGATIVO'
         WHEN c.monto_adjudicado = 0 THEN 'D2 MONTO_CERO'
         WHEN c.monto_adjudicado > ps.valor_referencial * 1.10 THEN 'D3 SUPERA_VR_110'
       END AS anomalia,
       count(*)::int AS contratos, sum(c.monto_adjudicado) AS monto_soles
FROM contratos c LEFT JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso
WHERE c.monto_adjudicado IS NULL OR c.monto_adjudicado <= 0
   OR c.monto_adjudicado > ps.valor_referencial * 1.10
GROUP BY 1 ORDER BY 1;`,
  },
  {
    id: 'E1', grupo: 'E', titulo: 'Unicidad · duplicados funcionales',
    objetivo: 'OE-05 · R-UNIQ · DAMA-DMBOK',
    sql: `SELECT count(*)::int AS claves_duplicadas, sum(n - 1)::int AS registros_excedentes,
       sum((n - 1) * monto) AS monto_duplicado_soles
FROM (SELECT id_entidad, numero_contrato, count(*) n, max(monto_adjudicado) monto
      FROM contratos GROUP BY id_entidad, numero_contrato HAVING count(*) > 1) d;`,
  },
  {
    id: 'E2', grupo: 'E', titulo: 'Posible fraccionamiento (Ley 32069, art. 50) · resumen',
    objetivo: 'OE-05 · R-FRAC · 8 UIT (S/ 44 000 en 2026)',
    sql: `${UIT},
grupos AS (
  SELECT o.id_entidad, o.id_proveedor, date_trunc('month', o.fecha_emision)::date AS mes,
         count(*) AS ordenes, sum(o.monto_orden) AS total, 8 * max(u.valor) AS umbral
  FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
  WHERE o.monto_orden <= 8 * u.valor
  GROUP BY 1, 2, 3)
SELECT count(*)::int AS grupos, sum(ordenes)::int AS ordenes, sum(total) AS monto_soles
FROM grupos WHERE ordenes >= 2 AND total > umbral;`,
  },
  {
    id: 'E2b', grupo: 'E', titulo: 'Posible fraccionamiento · muestra de evidencia (top 5)',
    objetivo: 'OE-05 · R-FRAC',
    sql: `${UIT}
SELECT e.codigo_entidad, p.ruc, date_trunc('month', o.fecha_emision)::date AS mes,
       count(*)::int AS ordenes, sum(o.monto_orden) AS total_soles, 8 * max(u.valor) AS umbral_8uit
FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
JOIN entidades e USING (id_entidad) JOIN proveedores p USING (id_proveedor)
GROUP BY 1, 2, 3 HAVING count(*) >= 2 AND sum(o.monto_orden) > 8 * max(u.valor)
ORDER BY total_soles DESC LIMIT 5;`,
  },
  {
    id: 'F1', grupo: 'F', titulo: 'Completitud · nulos por campo (OLTP vs datos abiertos)',
    objetivo: 'OE-02 · R-COMP · APO14.05',
    sql: `WITH oltp AS (
  SELECT ps.numero_proceso, p.ruc, c.monto_adjudicado, c.fecha_suscripcion, c.objeto_contratacion
  FROM contratos c
  LEFT JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso
  LEFT JOIN proveedores p ON p.id_proveedor = c.id_proveedor)
SELECT 'OLTP' AS origen, count(*)::int AS registros,
       count(*) FILTER (WHERE numero_proceso IS NULL)::int AS n_proceso,
       count(*) FILTER (WHERE ruc IS NULL)::int AS n_ruc,
       count(*) FILTER (WHERE monto_adjudicado IS NULL)::int AS n_monto,
       count(*) FILTER (WHERE fecha_suscripcion IS NULL)::int AS n_fecha,
       count(*) FILTER (WHERE objeto_contratacion IS NULL)::int AS n_objeto
FROM oltp
UNION ALL
SELECT 'PNDA', count(*)::int,
       count(*) FILTER (WHERE numero_proceso IS NULL)::int, count(*) FILTER (WHERE ruc_proveedor IS NULL)::int,
       count(*) FILTER (WHERE monto_adjudicado IS NULL)::int, count(*) FILTER (WHERE fecha_suscripcion IS NULL)::int,
       count(*) FILTER (WHERE objeto_contratacion IS NULL)::int
FROM pnda_contratos;`,
  },
  {
    id: 'F2', grupo: 'F', titulo: 'Conciliación del ETL · conteos',
    objetivo: 'OE-06 · APO14.07',
    sql: `SELECT (SELECT count(*) FROM contratos)::int AS oltp,
       (SELECT count(*) FROM pnda_contratos)::int AS pnda,
       (SELECT count(*) FROM contratos c WHERE NOT EXISTS
          (SELECT 1 FROM pnda_contratos d WHERE d.id_contrato = c.id_contrato))::int AS no_publicados;`,
  },
];

// Métricas estructuradas para índices, puntaje y hallazgos (una sola pasada).
const METRICAS = {
  ruc: `SELECT count(*)::int AS total,
       count(*) FILTER (WHERE NOT v.es_valido)::int AS invalidos,
       count(*) FILTER (WHERE v.motivo='DIGITO_VERIFICADOR')::int AS dv,
       count(*) FILTER (WHERE v.motivo='PREFIJO')::int AS prefijo,
       count(*) FILTER (WHERE v.motivo IN ('LONGITUD','NO_NUMERICO'))::int AS longitud
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v`,
  rucContratos: `SELECT count(c.id_contrato)::int AS contratos, coalesce(sum(c.monto_adjudicado),0) AS monto
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
JOIN contratos c ON c.id_proveedor = p.id_proveedor WHERE NOT v.es_valido`,
  fechas: `WITH r AS (
  SELECT c.monto_adjudicado,
         ps.fecha_buena_pro < ps.fecha_convocatoria AS r1,
         c.fecha_suscripcion < ps.fecha_buena_pro AS r2,
         c.fecha_fin_vigencia <= c.fecha_inicio_vigencia AS r3
  FROM contratos c JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso)
SELECT count(*)::int AS evaluables,
       count(*) FILTER (WHERE r1)::int AS r1, count(*) FILTER (WHERE r2)::int AS r2, count(*) FILTER (WHERE r3)::int AS r3,
       count(*) FILTER (WHERE r1 OR r2 OR r3)::int AS afectados,
       coalesce(sum(monto_adjudicado) FILTER (WHERE r1 OR r2 OR r3),0) AS monto FROM r`,
  huerfanos: `SELECT
  (SELECT count(*) FROM contratos)::int AS contratos_total,
  (SELECT count(*) FROM ordenes_compra)::int AS ordenes_total,
  (SELECT count(*) FROM contratos c WHERE c.id_proveedor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor=c.id_proveedor))::int AS c_prov,
  (SELECT coalesce(sum(monto_adjudicado),0) FROM contratos c WHERE c.id_proveedor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor=c.id_proveedor)) AS c_prov_monto,
  (SELECT count(*) FROM contratos c WHERE c.id_proceso IS NOT NULL AND NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso=c.id_proceso))::int AS c_proc,
  (SELECT coalesce(sum(monto_adjudicado),0) FROM contratos c WHERE c.id_proceso IS NOT NULL AND NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso=c.id_proceso)) AS c_proc_monto,
  (SELECT count(*) FROM contratos c WHERE NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor=c.id_proveedor) OR NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso=c.id_proceso))::int AS c_huerfanos,
  (SELECT count(*) FROM ordenes_compra o WHERE o.id_proveedor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor=o.id_proveedor))::int AS o_prov,
  (SELECT coalesce(sum(monto_orden),0) FROM ordenes_compra o WHERE o.id_proveedor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor=o.id_proveedor)) AS o_prov_monto`,
  montos: `SELECT count(*)::int AS total_contratos,
  (SELECT count(*) FROM contratos WHERE monto_adjudicado IS NULL)::int AS nulos,
  (SELECT count(*) FROM contratos WHERE monto_adjudicado < 0)::int AS negativos,
  (SELECT coalesce(sum(monto_adjudicado),0) FROM contratos WHERE monto_adjudicado < 0) AS negativos_monto,
  (SELECT count(*) FROM contratos WHERE monto_adjudicado = 0)::int AS ceros,
  (SELECT count(*) FROM contratos c JOIN procesos_seleccion ps ON ps.id_proceso=c.id_proceso WHERE c.monto_adjudicado > ps.valor_referencial*1.10)::int AS sobre_vr,
  (SELECT coalesce(sum(c.monto_adjudicado),0) FROM contratos c JOIN procesos_seleccion ps ON ps.id_proceso=c.id_proceso WHERE c.monto_adjudicado > ps.valor_referencial*1.10) AS sobre_vr_monto
FROM contratos`,
  unicidad: `SELECT coalesce(sum(n-1),0)::int AS excedentes, coalesce(sum((n-1)*monto),0) AS monto
FROM (SELECT count(*) n, max(monto_adjudicado) monto FROM contratos GROUP BY id_entidad, numero_contrato HAVING count(*)>1) d`,
  fracc: `${UIT},
g AS (SELECT count(*) AS ordenes, sum(o.monto_orden) AS total, 8*max(u.valor) AS umbral
      FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
      WHERE o.monto_orden <= 8*u.valor
      GROUP BY o.id_entidad, o.id_proveedor, date_trunc('month', o.fecha_emision))
SELECT count(*)::int AS grupos, coalesce(sum(ordenes),0)::int AS ordenes, coalesce(sum(total),0) AS monto
FROM g WHERE ordenes >= 2 AND total > umbral`,
  completitud: `WITH oltp AS (
  SELECT ps.numero_proceso, p.ruc, c.monto_adjudicado, c.fecha_suscripcion, c.objeto_contratacion
  FROM contratos c LEFT JOIN procesos_seleccion ps ON ps.id_proceso=c.id_proceso
  LEFT JOIN proveedores p ON p.id_proveedor=c.id_proveedor)
SELECT
 (SELECT count(*) FROM oltp)::int AS oltp_reg,
 (SELECT count(*) FILTER (WHERE numero_proceso IS NULL)+count(*) FILTER (WHERE ruc IS NULL)+count(*) FILTER (WHERE monto_adjudicado IS NULL)+count(*) FILTER (WHERE fecha_suscripcion IS NULL)+count(*) FILTER (WHERE objeto_contratacion IS NULL) FROM oltp)::int AS oltp_nulos,
 (SELECT count(*) FROM pnda_contratos)::int AS pnda_reg,
 (SELECT count(*) FILTER (WHERE numero_proceso IS NULL)+count(*) FILTER (WHERE ruc_proveedor IS NULL)+count(*) FILTER (WHERE monto_adjudicado IS NULL)+count(*) FILTER (WHERE fecha_suscripcion IS NULL)+count(*) FILTER (WHERE objeto_contratacion IS NULL) FROM pnda_contratos)::int AS pnda_nulos,
 (SELECT count(*) FROM oltp WHERE objeto_contratacion IS NULL)::int AS oltp_objeto_nulo,
 (SELECT count(*) FROM pnda_contratos WHERE objeto_contratacion IS NULL)::int AS pnda_objeto_nulo,
 (SELECT count(*) FROM contratos c WHERE NOT EXISTS (SELECT 1 FROM pnda_contratos d WHERE d.id_contrato=c.id_contrato))::int AS no_publicados`,
  // Detección de controles instalados por la remediación (afecta F07 y F09)
  controles: `SELECT
  (SELECT count(DISTINCT event_object_table) FROM information_schema.triggers
     WHERE trigger_schema='seace_lab' AND trigger_name LIKE 'trg_bitacora_%')::int AS tablas_con_bitacora,
  (SELECT count(*) FROM information_schema.tables WHERE table_schema='seace_lab' AND table_name='control_carga_etl')::int AS etl_control,
  (SELECT count(*) FROM pg_constraint WHERE conname IN ('chk_ruc_valido','fk_contratos_proveedor','chk_monto_positivo','chk_bp_posterior_convocatoria'))::int AS restricciones,
  (SELECT count(*) FROM pg_indexes WHERE schemaname='seace_lab' AND indexname='ux_contratos_entidad_numero')::int AS indice_unico`,
};

// Ley de Benford (primer dígito) — equivalente a 03_benford.py, calculado en SQL.
const BENFORD_SQL = (tabla, col) => `
SELECT d::int AS digito, coalesce(c.n,0)::int AS observado
FROM generate_series(1,9) d
LEFT JOIN (
  SELECT substring(abs(${col})::text from '[1-9]')::int AS dig, count(*) AS n
  FROM ${tabla} WHERE ${col} > 0 GROUP BY 1) c ON c.dig = d
ORDER BY d`;

module.exports = { FN_VALIDA_RUC, VALIDACIONES, METRICAS, BENFORD_SQL };
