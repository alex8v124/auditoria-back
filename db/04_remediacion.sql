-- =====================================================================
-- 04_remediacion.sql — Plan de remediación técnica (PostgreSQL 16)
-- Principios: no borrar evidencia (cuarentena), restricciones NOT VALID
-- primero (protegen lo nuevo sin bloquear) y VALIDATE después de depurar.
-- En Oracle 19c el equivalente es ENABLE NOVALIDATE → ENABLE VALIDATE.
-- =====================================================================
SET search_path TO seace_lab;
BEGIN;

-- ---------- R-00: esquema de cuarentena y tabla paramétrica de UIT ----
CREATE SCHEMA IF NOT EXISTS seace_cuarentena;
CREATE TABLE IF NOT EXISTS uit (anio int PRIMARY KEY, valor numeric(10,2) NOT NULL);
INSERT INTO uit VALUES (2024, 5150), (2025, 5350), (2026, 5500) ON CONFLICT DO NOTHING;

-- ---------- R-01: exactitud del RUC (H-02) -----------------------------
CREATE OR REPLACE FUNCTION fn_ruc_valido(p_ruc text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_ruc ~ '^(10|15|16|17|20)[0-9]{9}$'
     AND substr(p_ruc, 11, 1)::int =
         (SELECT CASE 11 - (s % 11) WHEN 10 THEN 0 WHEN 11 THEN 1 ELSE 11 - (s % 11) END
          FROM (SELECT sum(substr(p_ruc, i, 1)::int * (ARRAY[5,4,3,2,7,6,5,4,3,2])[i]) AS s
                FROM generate_series(1, 10) i) t)
$$;
-- Copia de evidencia de los RUC inválidos (no se borran: tienen contratos)
CREATE TABLE seace_cuarentena.proveedores_ruc_invalido AS
SELECT p.*, now() AS fecha_cuarentena FROM proveedores p WHERE NOT fn_ruc_valido(p.ruc);
-- Protege los registros nuevos desde hoy; los antiguos se corrigen con SUNAT
ALTER TABLE proveedores ADD CONSTRAINT chk_ruc_valido CHECK (fn_ruc_valido(ruc)) NOT VALID;
-- Cuando la cuarentena esté resuelta:
--   ALTER TABLE proveedores VALIDATE CONSTRAINT chk_ruc_valido;
--   ALTER TABLE proveedores ALTER COLUMN ruc TYPE char(11);

-- ---------- R-02: integridad referencial y montos (H-03, H-04) ---------
ALTER TABLE contratos
  ADD CONSTRAINT fk_contratos_proveedor FOREIGN KEY (id_proveedor)
      REFERENCES proveedores (id_proveedor) NOT VALID,
  ADD CONSTRAINT fk_contratos_proceso FOREIGN KEY (id_proceso)
      REFERENCES procesos_seleccion (id_proceso) NOT VALID,
  ADD CONSTRAINT chk_monto_positivo CHECK (monto_adjudicado > 0) NOT VALID;
ALTER TABLE ordenes_compra
  ADD CONSTRAINT fk_ordenes_proveedor FOREIGN KEY (id_proveedor)
      REFERENCES proveedores (id_proveedor) NOT VALID,
  ADD CONSTRAINT chk_monto_orden_positivo CHECK (monto_orden > 0);
-- Índices de apoyo a las FK (PostgreSQL no los crea solo)
CREATE INDEX IF NOT EXISTS ix_contratos_proveedor ON contratos (id_proveedor);
CREATE INDEX IF NOT EXISTS ix_contratos_proceso   ON contratos (id_proceso);
CREATE INDEX IF NOT EXISTS ix_ordenes_proveedor   ON ordenes_compra (id_proveedor);
-- Tras depurar huérfanos y montos con las entidades:
--   ALTER TABLE contratos VALIDATE CONSTRAINT fk_contratos_proveedor;  (y las demás)

-- ---------- R-03: consistencia cronológica (H-01) ----------------------
ALTER TABLE procesos_seleccion
  ADD CONSTRAINT chk_bp_posterior_convocatoria
  CHECK (fecha_buena_pro IS NULL OR fecha_buena_pro >= fecha_convocatoria) NOT VALID;
ALTER TABLE contratos
  ADD CONSTRAINT chk_vigencia_positiva
  CHECK (fecha_fin_vigencia > fecha_inicio_vigencia) NOT VALID;

-- La regla entre tablas (suscripción ≥ buena pro del proceso) exige trigger
CREATE OR REPLACE FUNCTION trg_fn_contrato_fechas() RETURNS trigger
LANGUAGE plpgsql SET search_path = seace_lab AS $$
DECLARE v_bp date;
BEGIN
  SELECT fecha_buena_pro INTO v_bp FROM procesos_seleccion WHERE id_proceso = NEW.id_proceso;
  IF v_bp IS NOT NULL AND NEW.fecha_suscripcion < v_bp THEN
    RAISE EXCEPTION 'SEACE-FECHA-002: contrato % suscrito (%) antes de la buena pro (%)',
      NEW.numero_contrato, NEW.fecha_suscripcion, v_bp USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_contrato_fechas
  BEFORE INSERT OR UPDATE OF fecha_suscripcion, id_proceso ON contratos
  FOR EACH ROW EXECUTE FUNCTION trg_fn_contrato_fechas();

-- ---------- R-04: unicidad (H-07) --------------------------------------
CREATE TABLE seace_cuarentena.contratos_duplicados AS
SELECT c.*, now() AS fecha_cuarentena FROM contratos c
WHERE EXISTS (SELECT 1 FROM contratos o
              WHERE o.id_entidad = c.id_entidad AND o.numero_contrato = c.numero_contrato
                AND o.id_contrato < c.id_contrato);
DELETE FROM contratos c USING seace_cuarentena.contratos_duplicados d
 WHERE c.id_contrato = d.id_contrato;
CREATE UNIQUE INDEX ux_contratos_entidad_numero ON contratos (id_entidad, numero_contrato);

-- ---------- R-05: pista de auditoría completa y no modificable (H-06) --
CREATE SCHEMA IF NOT EXISTS seace_auditoria;
CREATE TABLE seace_auditoria.bitacora (
  id_evento        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tabla            text        NOT NULL,
  operacion        text        NOT NULL,
  id_registro      text        NOT NULL,
  usuario_funcional text       NOT NULL,   -- usuario del SEACE, no el del pool
  usuario_bd       text        NOT NULL DEFAULT current_user,
  momento          timestamptz NOT NULL DEFAULT clock_timestamp(),
  antes            jsonb,
  despues          jsonb);

CREATE OR REPLACE FUNCTION seace_auditoria.trg_fn_bitacora() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, seace_auditoria AS $$
DECLARE v_fila jsonb := to_jsonb(COALESCE(NEW, OLD));
BEGIN
  INSERT INTO seace_auditoria.bitacora (tabla, operacion, id_registro, usuario_funcional, antes, despues)
  VALUES (TG_TABLE_NAME, TG_OP,
          v_fila ->> TG_ARGV[0],                                   -- PK indicada al crear el trigger
          COALESCE(NULLIF(current_setting('app.usuario_seace', true), ''), 'NO_INFORMADO'),
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER trg_bitacora_contratos AFTER INSERT OR UPDATE OR DELETE ON contratos
  FOR EACH ROW EXECUTE FUNCTION seace_auditoria.trg_fn_bitacora('id_contrato');
CREATE TRIGGER trg_bitacora_procesos AFTER INSERT OR UPDATE OR DELETE ON procesos_seleccion
  FOR EACH ROW EXECUTE FUNCTION seace_auditoria.trg_fn_bitacora('id_proceso');
CREATE TRIGGER trg_bitacora_ordenes AFTER INSERT OR UPDATE OR DELETE ON ordenes_compra
  FOR EACH ROW EXECUTE FUNCTION seace_auditoria.trg_fn_bitacora('id_orden');

-- La aplicación escribe en las tablas de negocio, pero NO en la bitácora
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_seace') THEN
    CREATE ROLE app_seace LOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA seace_lab TO app_seace;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA seace_lab TO app_seace;
REVOKE ALL ON SCHEMA seace_auditoria FROM PUBLIC, app_seace;
REVOKE ALL ON ALL TABLES IN SCHEMA seace_auditoria FROM PUBLIC, app_seace;
-- Alternativa recomendada en producción: extensión pgAudit (PostgreSQL)
-- u Oracle Unified Auditing, con envío de registros a un SIEM.

-- ---------- R-06: alerta continua de fraccionamiento (H-05) -----------
CREATE OR REPLACE VIEW v_alerta_fraccionamiento AS
SELECT o.id_entidad, o.id_proveedor, date_trunc('month', o.fecha_emision)::date AS mes,
       count(*) AS ordenes, sum(o.monto_orden) AS total, 8 * max(u.valor) AS umbral_8uit
FROM ordenes_compra o JOIN uit u ON u.anio = extract(year FROM o.fecha_emision)
WHERE o.monto_orden <= 8 * u.valor
GROUP BY 1, 2, 3
HAVING count(*) >= 2 AND sum(o.monto_orden) > 8 * max(u.valor);

-- ---------- R-07: control del ETL (H-08) -------------------------------
CREATE TABLE IF NOT EXISTS control_carga_etl (
  id_carga        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  momento         timestamptz NOT NULL DEFAULT now(),
  filas_origen    int NOT NULL,
  filas_destino   int NOT NULL,
  filas_rechazadas int NOT NULL,
  conciliada      boolean GENERATED ALWAYS AS (filas_origen = filas_destino + filas_rechazadas) STORED);

-- Limpieza correcta: normaliza caracteres especiales en vez de anular el texto
CREATE OR REPLACE FUNCTION fn_limpia_texto(p text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT translate(p, '´`', '''''') $$;

-- Procedimiento de conciliación: registra la carga y emite una alerta si no cuadra
CREATE OR REPLACE PROCEDURE sp_conciliar_carga(p_rechazadas int)
LANGUAGE plpgsql SET search_path = seace_lab AS $$
DECLARE v_o int; v_d int;
BEGIN
  SELECT count(*) INTO v_o FROM contratos;
  SELECT count(*) INTO v_d FROM pnda_contratos;
  INSERT INTO control_carga_etl (filas_origen, filas_destino, filas_rechazadas)
  VALUES (v_o, v_d, p_rechazadas);
  IF v_o <> v_d + p_rechazadas THEN
    RAISE WARNING 'ETL-001: carga no conciliada: origen %, destino %, rechazadas %',
      v_o, v_d, p_rechazadas;
  END IF;
END $$;

COMMIT;
