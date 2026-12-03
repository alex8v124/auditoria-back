-- =====================================================================
-- 02_validaciones.sql — CAATs A a F sobre el esquema seace_lab
-- Ejecutar: psql -f 02_validaciones.sql   (solo lectura)
-- =====================================================================
SET search_path TO seace_lab;

-- ---------------------------------------------------------------------
-- VALIDACIÓN A — Exactitud del RUC (longitud, numérico, prefijo, Módulo 11)
-- Módulo 11 SUNAT: suma ponderada de los 10 primeros dígitos con
-- factores 5,4,3,2,7,6,5,4,3,2; dv = 11 − (suma mod 11); si 10 → 0; si 11 → 1
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_valida_ruc(p_ruc text)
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
END $$;

\echo '== VALIDACIÓN A: resumen por motivo'
SELECT v.motivo, count(*) AS proveedores,
       round(100.0 * count(*) / sum(count(*)) OVER (), 2) AS pct
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
GROUP BY v.motivo ORDER BY proveedores DESC;

\echo '== VALIDACIÓN A: monto contratado con proveedores de RUC inválido'
SELECT count(DISTINCT p.id_proveedor) AS proveedores_invalidos_con_contrato,
       count(c.id_contrato) AS contratos,
       sum(c.monto_adjudicado) AS monto_soles
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
JOIN contratos c ON c.id_proveedor = p.id_proveedor
WHERE NOT v.es_valido;

\echo '== VALIDACIÓN A: muestra de evidencia'
SELECT p.id_proveedor, p.ruc, v.motivo
FROM proveedores p CROSS JOIN LATERAL fn_valida_ruc(p.ruc) v
WHERE NOT v.es_valido ORDER BY v.motivo, p.id_proveedor LIMIT 6;

-- ---------------------------------------------------------------------
-- VALIDACIÓN B — Consistencia cronológica (convocatoria → buena pro →
-- suscripción → inicio → fin). Un contrato puede tener varias reglas rotas.
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN B: reglas cronológicas incumplidas'
WITH reglas AS (
  SELECT c.id_contrato, c.monto_adjudicado,
         ps.fecha_buena_pro < ps.fecha_convocatoria          AS r1_bp_antes_conv,
         c.fecha_suscripcion < ps.fecha_buena_pro            AS r2_susc_antes_bp,
         c.fecha_fin_vigencia <= c.fecha_inicio_vigencia     AS r3_vigencia_no_positiva
  FROM contratos c JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso)
SELECT count(*) FILTER (WHERE r1_bp_antes_conv)        AS r1_bp_antes_convocatoria,
       count(*) FILTER (WHERE r2_susc_antes_bp)        AS r2_suscripcion_antes_bp,
       count(*) FILTER (WHERE r3_vigencia_no_positiva) AS r3_vigencia_cero_o_negativa,
       count(*) FILTER (WHERE r1_bp_antes_conv OR r2_susc_antes_bp OR r3_vigencia_no_positiva)
                                                       AS contratos_afectados,
       count(*)                                        AS contratos_evaluables,
       sum(monto_adjudicado) FILTER (WHERE r1_bp_antes_conv OR r2_susc_antes_bp
                                     OR r3_vigencia_no_positiva) AS monto_soles
FROM reglas;

-- ---------------------------------------------------------------------
-- VALIDACIÓN C — Integridad referencial (registros huérfanos)
-- NOT EXISTS evita el error clásico de NOT IN con valores NULL
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN C: registros huérfanos'
SELECT 'contratos sin proveedor' AS tipo, count(*) AS registros, sum(monto_adjudicado) AS monto_soles
FROM contratos c WHERE c.id_proveedor IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = c.id_proveedor)
UNION ALL
SELECT 'contratos sin proceso', count(*), sum(monto_adjudicado)
FROM contratos c WHERE c.id_proceso IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso = c.id_proceso)
UNION ALL
SELECT 'órdenes sin proveedor', count(*), sum(monto_orden)
FROM ordenes_compra o WHERE o.id_proveedor IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = o.id_proveedor);

\echo '== VALIDACIÓN C: contratos con al menos una referencia rota'
SELECT count(*) AS contratos_huerfanos FROM contratos c
WHERE NOT EXISTS (SELECT 1 FROM proveedores p WHERE p.id_proveedor = c.id_proveedor)
   OR NOT EXISTS (SELECT 1 FROM procesos_seleccion ps WHERE ps.id_proceso = c.id_proceso);

-- ---------------------------------------------------------------------
-- VALIDACIÓN D — Exactitud de montos. El umbral VR × 1,10 es un criterio
-- de tolerancia fijado por el equipo auditor (no un tope legal): marca
-- casos que requieren sustento documental.
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN D: anomalías de monto'
SELECT CASE
         WHEN c.monto_adjudicado IS NULL THEN 'D0 MONTO_NULO'
         WHEN c.monto_adjudicado < 0 THEN 'D1 MONTO_NEGATIVO'
         WHEN c.monto_adjudicado = 0 THEN 'D2 MONTO_CERO'
         WHEN c.monto_adjudicado > ps.valor_referencial * 1.10 THEN 'D3 SUPERA_VR_110'
       END AS anomalia,
       count(*) AS contratos, sum(c.monto_adjudicado) AS monto_soles
FROM contratos c LEFT JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso
WHERE c.monto_adjudicado IS NULL OR c.monto_adjudicado <= 0
   OR c.monto_adjudicado > ps.valor_referencial * 1.10
GROUP BY 1 ORDER BY 1;

-- ---------------------------------------------------------------------
-- VALIDACIÓN E1 — Unicidad: mismo número de contrato en la misma entidad
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN E1: duplicados funcionales'
SELECT count(*) AS claves_duplicadas, sum(n - 1) AS registros_excedentes,
       sum((n - 1) * monto) AS monto_duplicado_soles
FROM (SELECT id_entidad, numero_contrato, count(*) n, max(monto_adjudicado) monto
      FROM contratos GROUP BY id_entidad, numero_contrato HAVING count(*) > 1) d;

-- ---------------------------------------------------------------------
-- VALIDACIÓN E2 — Posible fraccionamiento (Ley 32069, art. 50):
-- 2 o más contratos menores del mismo proveedor a la misma entidad en un
-- mes, cada uno ≤ 8 UIT y que en conjunto superan 8 UIT (S/ 44 000 en 2026).
-- Nota: el umbral se aplica con la UIT del año de emisión.
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN E2: grupos con patrón de fraccionamiento'
WITH uit(anio, valor) AS (VALUES (2024, 5150), (2025, 5350), (2026, 5500)),
grupos AS (
  SELECT o.id_entidad, o.id_proveedor, date_trunc('month', o.fecha_emision)::date AS mes,
         count(*) AS ordenes, sum(o.monto_orden) AS total, 8 * max(u.valor) AS umbral
  FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
  WHERE o.monto_orden <= 8 * u.valor
  GROUP BY 1, 2, 3)
SELECT count(*) AS grupos, sum(ordenes) AS ordenes, sum(total) AS monto_soles
FROM grupos WHERE ordenes >= 2 AND total > umbral;

\echo '== VALIDACIÓN E2: muestra de evidencia'
WITH uit(anio, valor) AS (VALUES (2024, 5150), (2025, 5350), (2026, 5500))
SELECT e.codigo_entidad, p.ruc, date_trunc('month', o.fecha_emision)::date AS mes,
       count(*) AS ordenes, sum(o.monto_orden) AS total_soles, 8 * max(u.valor) AS umbral_8uit
FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
JOIN entidades e USING (id_entidad) JOIN proveedores p USING (id_proveedor)
GROUP BY 1, 2, 3 HAVING count(*) >= 2 AND sum(o.monto_orden) > 8 * max(u.valor)
ORDER BY total_soles DESC LIMIT 5;

-- ---------------------------------------------------------------------
-- VALIDACIÓN F — Completitud OLTP vs. datos abiertos y reconciliación ETL
-- 5 campos obligatorios por contrato
-- ---------------------------------------------------------------------
\echo '== VALIDACIÓN F: nulos por campo (OLTP vs PNDA)'
WITH oltp AS (
  SELECT ps.numero_proceso, p.ruc, c.monto_adjudicado, c.fecha_suscripcion, c.objeto_contratacion
  FROM contratos c
  LEFT JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso
  LEFT JOIN proveedores p ON p.id_proveedor = c.id_proveedor)
SELECT 'OLTP' AS origen, count(*) AS registros,
       count(*) FILTER (WHERE numero_proceso IS NULL) AS n_proceso,
       count(*) FILTER (WHERE ruc IS NULL) AS n_ruc,
       count(*) FILTER (WHERE monto_adjudicado IS NULL) AS n_monto,
       count(*) FILTER (WHERE fecha_suscripcion IS NULL) AS n_fecha,
       count(*) FILTER (WHERE objeto_contratacion IS NULL) AS n_objeto
FROM oltp
UNION ALL
SELECT 'PNDA', count(*),
       count(*) FILTER (WHERE numero_proceso IS NULL), count(*) FILTER (WHERE ruc_proveedor IS NULL),
       count(*) FILTER (WHERE monto_adjudicado IS NULL), count(*) FILTER (WHERE fecha_suscripcion IS NULL),
       count(*) FILTER (WHERE objeto_contratacion IS NULL)
FROM pnda_contratos;

\echo '== VALIDACIÓN F: reconciliación de conteos'
SELECT (SELECT count(*) FROM contratos) AS oltp, (SELECT count(*) FROM pnda_contratos) AS pnda,
       (SELECT count(*) FROM contratos c WHERE NOT EXISTS
          (SELECT 1 FROM pnda_contratos d WHERE d.id_contrato = c.id_contrato)) AS no_publicados;
