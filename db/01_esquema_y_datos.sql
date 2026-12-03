CREATE SCHEMA IF NOT EXISTS seace_lab;
SET search_path TO seace_lab;

-- Estado encontrado (simulado) — PostgreSQL 16, esquema seace_lab
CREATE TABLE entidades (
  id_entidad      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo_entidad  varchar(10) NOT NULL UNIQUE,
  ruc_entidad     char(11)    NOT NULL,
  nombre_entidad  varchar(200) NOT NULL,
  nivel_gobierno  varchar(20) NOT NULL);

CREATE TABLE proveedores (
  id_proveedor  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ruc           varchar(20) NOT NULL,          -- defecto de diseño: debería ser char(11)
  razon_social  varchar(200) NOT NULL,
  estado_rnp    varchar(15) NOT NULL DEFAULT 'VIGENTE');

CREATE TABLE procesos_seleccion (
  id_proceso         int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_proceso     varchar(40) NOT NULL,
  id_entidad         int NOT NULL REFERENCES entidades,
  regimen            varchar(10) NOT NULL,     -- LEY 30225 / LEY 32069
  valor_referencial  numeric(15,2) NOT NULL,
  fecha_convocatoria date NOT NULL,
  fecha_buena_pro    date);

CREATE TABLE contratos (
  id_contrato           int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_contrato       varchar(40) NOT NULL,
  id_entidad            int,
  id_proceso            int,                   -- sin FK
  id_proveedor          int,                   -- sin FK
  monto_adjudicado      numeric(15,2),
  fecha_suscripcion     date,
  fecha_inicio_vigencia date,
  fecha_fin_vigencia    date,
  objeto_contratacion   varchar(300));

CREATE TABLE ordenes_compra (
  id_orden      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_orden  varchar(40) NOT NULL,
  id_entidad    int NOT NULL,
  id_proveedor  int,                           -- sin FK
  monto_orden   numeric(15,2) NOT NULL,
  fecha_emision date NOT NULL);

-- 01_esquema_y_datos.sql (extracto de carga)
SELECT setseed(0.2026);

-- Dígito verificador correcto del RUC (algoritmo Módulo 11 de SUNAT)
CREATE FUNCTION fn_dv_ruc(p10 text) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE 11 - (s % 11) WHEN 10 THEN 0 WHEN 11 THEN 1 ELSE 11 - (s % 11) END
  FROM (SELECT sum(substr(p10, i, 1)::int * (ARRAY[5,4,3,2,7,6,5,4,3,2])[i]) AS s
        FROM generate_series(1, 10) i) t
$$;

-- 120 entidades y 1 500 proveedores con RUC válido
INSERT INTO entidades (codigo_entidad, ruc_entidad, nombre_entidad, nivel_gobierno)
SELECT 'E' || lpad(g::text, 4, '0'), b || fn_dv_ruc(b),
       'ENTIDAD CONTRATANTE SIMULADA ' || lpad(g::text, 3, '0'),
       (ARRAY['NACIONAL','REGIONAL','LOCAL'])[1 + g % 3]
FROM generate_series(1, 120) g,
     LATERAL (SELECT '20' || lpad((100000000 + g * 7919)::text, 8, '0') AS b) x;

INSERT INTO proveedores (ruc, razon_social)
SELECT b || fn_dv_ruc(b), 'PROVEEDOR SIMULADO ' || lpad(g::text, 4, '0') || ' S.A.C.'
FROM generate_series(1, 1500) g,
     LATERAL (SELECT (CASE WHEN g % 4 = 0 THEN '10' ELSE '20' END)
                     || lpad((10000000 + g * 104729 % 89999999)::text, 8, '0') AS b) x;

-- Defectos sembrados en RUC: 30 DV errado, 8 prefijo inválido, 6 longitud
UPDATE proveedores SET ruc = left(ruc, 10) || ((right(ruc, 1)::int + 3) % 10)
 WHERE id_proveedor % 50 = 7;
UPDATE proveedores SET ruc = '30' || substr(ruc, 3)
 WHERE id_proveedor IN (11, 211, 411, 611, 811, 1011, 1211, 1411);
UPDATE proveedores SET ruc = left(ruc, 10) WHERE id_proveedor IN (13, 513, 1013);
UPDATE proveedores SET ruc = ruc || '0'    WHERE id_proveedor IN (19, 519, 1019);

-- 6 000 procesos (ene-2024 a set-2026), régimen según fecha de convocatoria
INSERT INTO procesos_seleccion (numero_proceso, id_entidad, regimen, valor_referencial,
                                fecha_convocatoria, fecha_buena_pro)
SELECT 'PS-' || lpad(g::text, 5, '0'), 1 + (g * 37) % 120,
       CASE WHEN conv < DATE '2025-04-22' THEN 'LEY 30225' ELSE 'LEY 32069' END,
       round((44000 * power(10, random() * 2))::numeric, 2),   -- log-uniforme 44 mil – 4,4 M
       conv, conv + (15 + floor(random() * 46))::int
FROM generate_series(1, 6000) g,
     LATERAL (SELECT DATE '2024-01-01' + floor(random() * 970)::int AS conv) d;

UPDATE procesos_seleccion SET fecha_buena_pro = fecha_convocatoria - (5 + id_proceso % 40)
 WHERE id_proceso % 71 = 3 AND id_proceso <= 5000;          -- buena pro < convocatoria

-- 5 000 contratos, uno por proceso con buena pro
INSERT INTO contratos (numero_contrato, id_entidad, id_proceso, id_proveedor, monto_adjudicado,
                       fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia, objeto_contratacion)
SELECT 'CT-' || lpad(p.id_proceso::text, 5, '0') || '-' || extract(year FROM p.fecha_buena_pro),
       p.id_entidad, p.id_proceso, 1 + (p.id_proceso * 13) % 1500,
       round(p.valor_referencial * (0.85 + random() * 0.15)::numeric, 2),
       s, s + (1 + floor(random() * 10))::int, s + (31 + floor(random() * 335))::int,
       CASE WHEN p.id_proceso % 50 = 0 THEN 'Adquisición de equipos de cómputo – lote ´A´'
            ELSE 'Contratación simulada N.° ' || p.id_proceso END
FROM procesos_seleccion p,
     LATERAL (SELECT p.fecha_buena_pro + (5 + floor(random() * 16))::int AS s) x
WHERE p.id_proceso <= 5000;

-- Defectos sembrados en contratos
UPDATE contratos SET fecha_suscripcion = fecha_suscripcion - 60 WHERE id_contrato % 89 = 5;
UPDATE contratos SET fecha_fin_vigencia = fecha_inicio_vigencia - (id_contrato % 20)
 WHERE id_contrato % 143 = 9;
UPDATE contratos SET monto_adjudicado = 0 WHERE id_contrato % 401 = 17;
UPDATE contratos SET monto_adjudicado = -monto_adjudicado WHERE id_contrato IN (222, 1999, 3456, 4777);
UPDATE contratos c SET monto_adjudicado = round(p.valor_referencial * 1.35, 2)
  FROM procesos_seleccion p WHERE p.id_proceso = c.id_proceso AND c.id_contrato % 125 = 61;
UPDATE contratos SET id_proveedor = 90000 + id_contrato WHERE id_contrato % 199 = 33;
UPDATE contratos SET id_proceso   = 80000 + id_contrato WHERE id_contrato % 331 = 45;
UPDATE contratos SET fecha_suscripcion = NULL   WHERE id_contrato % 83 = 41;
UPDATE contratos SET objeto_contratacion = NULL WHERE id_contrato % 111 = 70;
UPDATE contratos SET monto_adjudicado = NULL    WHERE id_contrato % 499 = 250;

-- 18 duplicados funcionales
INSERT INTO contratos (numero_contrato, id_entidad, id_proceso, id_proveedor, monto_adjudicado,
                       fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia, objeto_contratacion)
SELECT numero_contrato, id_entidad, id_proceso, id_proveedor, monto_adjudicado,
       fecha_suscripcion, fecha_inicio_vigencia, fecha_fin_vigencia, objeto_contratacion
FROM contratos WHERE id_contrato % 277 = 100 ORDER BY id_contrato;

-- 8 000 contratos menores (órdenes) log-uniformes de S/ 412 a 41 200
INSERT INTO ordenes_compra (numero_orden, id_entidad, id_proveedor, monto_orden, fecha_emision)
SELECT 'OC-' || lpad(g::text, 6, '0'), 1 + (g * 53) % 120, 1 + (g * 31) % 1500,
       round((412 * power(10, random() * 2))::numeric, 2),
       DATE '2024-01-01' + floor(random() * 1003)::int
FROM generate_series(1, 8000) g;
UPDATE ordenes_compra SET id_proveedor = 95000 + id_orden WHERE id_orden % 263 = 7;

-- Patrón de fraccionamiento: 40 grupos de 3 o 4 órdenes de S/ 36 000 a 41 150
INSERT INTO ordenes_compra (numero_orden, id_entidad, id_proveedor, monto_orden, fecha_emision)
SELECT 'OC-F' || lpad(k::text, 2, '0') || '-' || j, 1 + (k * 7) % 120, 1 + (k * 37) % 1500,
       round((36000 + random() * 5150)::numeric, 2),
       DATE '2025-05-01' + (k % 16) * 30 + j * 3
FROM generate_series(1, 40) k, generate_series(1, 3 + k % 2) j;

-- ETL simulado: pierde ~0,8 % de filas y anula el objeto con caracteres especiales
CREATE TABLE pnda_contratos AS
SELECT c.id_contrato, c.numero_contrato, ps.numero_proceso, p.ruc AS ruc_proveedor,
       e.codigo_entidad, c.monto_adjudicado, c.fecha_suscripcion,
       CASE WHEN c.objeto_contratacion ~ '[´`]' THEN NULL ELSE c.objeto_contratacion END
         AS objeto_contratacion
FROM contratos c
LEFT JOIN procesos_seleccion ps ON ps.id_proceso = c.id_proceso
LEFT JOIN proveedores p         ON p.id_proveedor = c.id_proveedor
LEFT JOIN entidades e           ON e.id_entidad = c.id_entidad
WHERE random() > 0.008;
