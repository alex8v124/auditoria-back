-- =====================================================================
-- 05_estructura_10_auditorias.sql — Infraestructura para los 10 Ejes
-- Se ejecuta DESPUÉS de 01_esquema_y_datos.sql sin tocar setseed(0.2026)
-- ni las columnas originales de seace_lab.
-- =====================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS seace_seguridad;
CREATE SCHEMA IF NOT EXISTS seace_ops;

-- =====================================================================
-- 1. SEGURIDAD, CONTRASEÑAS, ROLES Y PERMISOS (EJES 01 y 02)
-- =====================================================================
CREATE TABLE seace_seguridad.politica_seguridad (
  id_politica                int PRIMARY KEY DEFAULT 1,
  longitud_minima            int NOT NULL DEFAULT 12,
  max_dias_vigencia          int NOT NULL DEFAULT 90,
  requiere_mfa_privilegiados boolean NOT NULL DEFAULT true,
  max_intentos_fallidos      int NOT NULL DEFAULT 5,
  minutos_bloqueo            int NOT NULL DEFAULT 15,
  algoritmo_hash_minimo      text NOT NULL DEFAULT 'SCRYPT',
  hardening_http_activo      boolean NOT NULL DEFAULT false,
  borrado_fisico_bloqueado   boolean NOT NULL DEFAULT false,
  rpo_horas_meta             int NOT NULL DEFAULT 24,
  rto_segundos_meta          int NOT NULL DEFAULT 30,
  sla_disponibilidad_meta    numeric(5,2) NOT NULL DEFAULT 99.50
);
INSERT INTO seace_seguridad.politica_seguridad DEFAULT VALUES;

CREATE TABLE seace_seguridad.roles (
  id_rol       int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo_rol   varchar(30) NOT NULL UNIQUE,
  nombre_rol   varchar(80) NOT NULL,
  privilegiado boolean NOT NULL DEFAULT false,
  descripcion  text NOT NULL
);

INSERT INTO seace_seguridad.roles (codigo_rol, nombre_rol, privilegiado, descripcion) VALUES
  ('ADMIN_OTI',        'Administrador de TI (OTI)',        true,  'Administra seguridad, configuración, remediación y usuarios del SEACE'),
  ('DBA_SEACE',        'Administrador de Base de Datos',   true,  'Gestiona esquemas, índices de rendimiento, respaldos y restauración'),
  ('SUPERVISOR_OECE',  'Supervisor de Contrataciones',     true,  'Supervisa procesos, aprueba revisiones y atiende alertas de fraccionamiento'),
  ('OPERADOR_ENTIDAD', 'Operador de Entidad Contratante',  false, 'Registra y actualiza proveedores, contratos y órdenes de compra'),
  ('AUDITOR_INTERNO',  'Auditor de Sistemas / OCI',        false, 'Acceso de solo lectura a los 10 módulos de auditoría y evidencias'),
  ('CONSULTA_PUBLICA', 'Consulta Portal Datos Abiertos',   false, 'Consulta pública restringida sin permisos de escritura');

CREATE TABLE seace_seguridad.permisos (
  codigo_permiso varchar(40) PRIMARY KEY,
  modulo         varchar(30) NOT NULL,
  descripcion    varchar(140) NOT NULL
);

INSERT INTO seace_seguridad.permisos VALUES
  ('CRUD_LEER',           'CRUD',        'Consultar contratos, proveedores y órdenes'),
  ('CRUD_CREAR',          'CRUD',        'Registrar nuevos contratos, proveedores y órdenes'),
  ('CRUD_EDITAR',         'CRUD',        'Modificar registros existentes en el SEACE'),
  ('CRUD_ELIMINAR',       'CRUD',        'Eliminar o anular registros de contratación'),
  ('CONTRATOS_APROBAR',   'SUPERVISION', 'Aprobar y visar contratos observados'),
  ('AUDITORIA_LECTURA',   'AUDITORIA',   'Consultar tableros y evidencias de los 10 ejes'),
  ('AUDITORIA_PRUEBAS',   'AUDITORIA',   'Ejecutar CAATs, simulaciones y pruebas de auditoría'),
  ('REMEDIACION_EJECUTAR','SEGURIDAD',   'Aplicar planes de remediación y endurecimiento'),
  ('RESPALDO_OPERAR',     'OPERACIONES', 'Generar respaldos y ejecutar pruebas de restauración'),
  ('CONFIG_SISTEMA',      'SEGURIDAD',   'Modificar políticas y parámetros del sistema');

CREATE TABLE seace_seguridad.rol_permisos (
  id_rol         int NOT NULL REFERENCES seace_seguridad.roles ON DELETE CASCADE,
  codigo_permiso varchar(40) NOT NULL REFERENCES seace_seguridad.permisos ON DELETE CASCADE,
  PRIMARY KEY (id_rol, codigo_permiso)
);

-- Asignación RBAC por rol
INSERT INTO seace_seguridad.rol_permisos (id_rol, codigo_permiso)
SELECT r.id_rol, p.codigo_permiso
FROM seace_seguridad.roles r CROSS JOIN seace_seguridad.permisos p
WHERE (r.codigo_rol = 'ADMIN_OTI' AND p.codigo_permiso IN ('CRUD_LEER','AUDITORIA_LECTURA','AUDITORIA_PRUEBAS','REMEDIACION_EJECUTAR','RESPALDO_OPERAR','CONFIG_SISTEMA'))
   OR (r.codigo_rol = 'DBA_SEACE' AND p.codigo_permiso IN ('CRUD_LEER','AUDITORIA_LECTURA','AUDITORIA_PRUEBAS','REMEDIACION_EJECUTAR','RESPALDO_OPERAR'))
   OR (r.codigo_rol = 'SUPERVISOR_OECE' AND p.codigo_permiso IN ('CRUD_LEER','CONTRATOS_APROBAR','AUDITORIA_LECTURA'))
   OR (r.codigo_rol = 'OPERADOR_ENTIDAD' AND p.codigo_permiso IN ('CRUD_LEER','CRUD_CREAR','CRUD_EDITAR','CRUD_ELIMINAR'))
   OR (r.codigo_rol = 'AUDITOR_INTERNO' AND p.codigo_permiso IN ('CRUD_LEER','AUDITORIA_LECTURA','AUDITORIA_PRUEBAS'))
   OR (r.codigo_rol = 'CONSULTA_PUBLICA' AND p.codigo_permiso IN ('CRUD_LEER'));

CREATE TABLE seace_seguridad.usuarios (
  id_usuario          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username            varchar(40) NOT NULL UNIQUE,
  nombre_completo     varchar(120) NOT NULL,
  correo              varchar(120) NOT NULL,
  unidad              varchar(90) NOT NULL,
  estado_laboral      varchar(20) NOT NULL DEFAULT 'ACTIVO', -- ACTIVO / CESADO / LICENCIA
  cuenta_activa       boolean NOT NULL DEFAULT true,
  algoritmo_hash      varchar(15) NOT NULL,                  -- SCRYPT / MD5
  password_hash       text NOT NULL,
  longitud_clave      int NOT NULL,
  clave_diccionario   boolean NOT NULL DEFAULT false,
  mfa_habilitado      boolean NOT NULL DEFAULT false,
  ultimo_cambio_clave date NOT NULL,
  intentos_fallidos   int NOT NULL DEFAULT 0,
  bloqueado_hasta     timestamptz,
  ultimo_acceso       timestamptz
);

-- Función determinista para generar hashes de laboratorio verificables
CREATE OR REPLACE FUNCTION seace_seguridad.fn_demo_hash(p_alg text, p_plain text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_alg = 'MD5' THEN 'md5$' || md5(p_plain)
    ELSE 'scrypt$seace2026$' || encode(sha256(('seace2026:' || p_plain)::bytea), 'hex')
  END
$$;

-- 10 cuentas institucionales (con defectos sembrados para la Auditoría 01)
INSERT INTO seace_seguridad.usuarios
  (username, nombre_completo, correo, unidad, estado_laboral, cuenta_activa, algoritmo_hash, password_hash, longitud_clave, clave_diccionario, mfa_habilitado, ultimo_cambio_clave, intentos_fallidos, ultimo_acceso)
VALUES
  -- Privilegiado sin MFA (hallazgo)
  ('admin.oti',       'Carlos Mendoza Ríos',      'cmendoza@oece.gob.pe',     'Jefatura OTI',                     'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Seace#2026!Oti'),   14, false, false, CURRENT_DATE - 25,  0, now() - interval '2 hours'),
  -- Cumple todo
  ('dba.infra',       'Lucía Paredes Quispe',     'lparedes@oece.gob.pe',     'Unidad de Infraestructura y BD',   'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Dba$Seace2026#'),   14, false, true,  CURRENT_DATE - 18,  0, now() - interval '1 hour'),
  -- Clave débil MD5 + diccionario + longitud 6 + expirada (145 días)
  ('operador.mef',    'Jorge Huamán Salazar',     'jhuaman@mef.gob.pe',       'OGA - Abastecimiento MEF',         'ACTIVO',   true,  'MD5',    seace_seguridad.fn_demo_hash('MD5','123456'),               6, true,  false, CURRENT_DATE - 145, 2, now() - interval '3 hours'),
  -- Conflicto SoD: tendrá OPERADOR_ENTIDAD + SUPERVISOR_OECE
  ('operador.minsa',  ' Rosa Delgado Vargas',     'rdelgado@minsa.gob.pe',    'Oficina de Logística MINSA',       'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Minsa#2026Cont'),   14, false, false, CURRENT_DATE - 40,  0, now() - interval '5 hours'),
  -- Cumple todo
  ('supervisor.oece', 'Elena Rojas Cáceres',      'erojas@oece.gob.pe',       'Dirección del SEACE',              'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Sup$Oece2026!Ok'),  15, false, true,  CURRENT_DATE - 12,  0, now() - interval '4 hours'),
  -- Auditor interno (cumple todo)
  ('auditor.oci',     'Erick Mallqui Estrella',   'emallqui@oece.gob.pe',     'Órgano de Control Institucional',  'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Aud$Oci2026!Sec'),  15, false, true,  CURRENT_DATE - 10,  0, now() - interval '15 minutes'),
  -- CRÍTICO: Ex-trabajador CESADO cuya cuenta sigue ACTIVA + MD5 + clave expirada (310 días)
  ('ex.especialista', 'Marco Villavicencio Paz',  'mvillavicencio@oece.gob.pe','Dirección del RNP (Ex-servidor)', 'CESADO',   true,  'MD5',    seace_seguridad.fn_demo_hash('MD5','oece2024'),             8, true,  false, CURRENT_DATE - 310, 0, now() - interval '1 day'),
  -- Clave expirada (190 días)
  ('operador.gore',   'Pedro Chambi Mamani',      'pchambi@gorecusco.gob.pe', 'Logística GORE Cusco',             'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','GoreCusco#2025'),   14, false, false, CURRENT_DATE - 190, 0, now() - interval '6 hours'),
  -- Cuenta de servicio ETL sin rotación (410 días) y clave corta
  ('svc.etl.pnda',    'Cuenta Servicio ETL PNDA', 'etl-noreply@oece.gob.pe',  'Unidad de Desarrollo de Sistemas', 'ACTIVO',   true,  'MD5',    seace_seguridad.fn_demo_hash('MD5','etlpass9'),             8, true,  false, CURRENT_DATE - 410, 0, now() - interval '8 hours'),
  -- Usuario de consulta pública (cumple)
  ('portal.ciudadano','Usuario Portal Público',   'transparencia@oece.gob.pe','Portal de Transparencia',          'ACTIVO',   true,  'SCRYPT', seace_seguridad.fn_demo_hash('SCRYPT','Publico#2026!Pe'),  15, false, false, CURRENT_DATE - 30,  0, now() - interval '30 minutes');

UPDATE seace_seguridad.usuarios SET nombre_completo = trim(nombre_completo);

CREATE TABLE seace_seguridad.usuario_roles (
  id_usuario int NOT NULL REFERENCES seace_seguridad.usuarios ON DELETE CASCADE,
  id_rol     int NOT NULL REFERENCES seace_seguridad.roles ON DELETE CASCADE,
  asignado_en date NOT NULL DEFAULT CURRENT_DATE - 60,
  PRIMARY KEY (id_usuario, id_rol)
);

INSERT INTO seace_seguridad.usuario_roles (id_usuario, id_rol)
SELECT u.id_usuario, r.id_rol
FROM seace_seguridad.usuarios u JOIN seace_seguridad.roles r ON
  (u.username = 'admin.oti'        AND r.codigo_rol = 'ADMIN_OTI') OR
  (u.username = 'dba.infra'        AND r.codigo_rol = 'DBA_SEACE') OR
  (u.username = 'operador.mef'     AND r.codigo_rol = 'OPERADOR_ENTIDAD') OR
  -- Conflicto de Segregación de Funciones (SoD) sembrado en operador.minsa:
  (u.username = 'operador.minsa'   AND r.codigo_rol IN ('OPERADOR_ENTIDAD', 'SUPERVISOR_OECE')) OR
  (u.username = 'supervisor.oece'  AND r.codigo_rol = 'SUPERVISOR_OECE') OR
  (u.username = 'auditor.oci'      AND r.codigo_rol = 'AUDITOR_INTERNO') OR
  (u.username = 'ex.especialista'  AND r.codigo_rol = 'OPERADOR_ENTIDAD') OR
  (u.username = 'operador.gore'    AND r.codigo_rol = 'OPERADOR_ENTIDAD') OR
  (u.username = 'svc.etl.pnda'     AND r.codigo_rol = 'ADMIN_OTI') OR -- exceso de privilegio en cuenta de servicio!
  (u.username = 'portal.ciudadano' AND r.codigo_rol = 'CONSULTA_PUBLICA');

-- Defecto de privilegios a nivel motor PostgreSQL (rol de solo lectura con permisos de escritura)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_reportes_publico') THEN
    CREATE ROLE rol_reportes_publico NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA seace_lab TO rol_reportes_publico;
GRANT SELECT, INSERT, UPDATE, DELETE ON seace_lab.contratos TO rol_reportes_publico;

-- =====================================================================
-- 2. AUDITORÍA DE LOGS Y OPERACIONES SOSPECHOSAS (EJE 04)
-- =====================================================================
CREATE TABLE seace_ops.logs_actividad (
  id_log          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  momento         timestamptz NOT NULL DEFAULT clock_timestamp(),
  usuario         varchar(60) NOT NULL,
  rol             varchar(40) NOT NULL,
  ip_origen       varchar(45) NOT NULL,
  metodo          varchar(10) NOT NULL,
  ruta            varchar(160) NOT NULL,
  accion          varchar(50) NOT NULL,
  recurso         varchar(80),
  codigo_http     int NOT NULL,
  duracion_ms     numeric(10,2) NOT NULL DEFAULT 1.5,
  filas_afectadas int NOT NULL DEFAULT 0,
  detalle         text
);
CREATE INDEX ix_logs_momento ON seace_ops.logs_actividad (momento DESC);
CREATE INDEX ix_logs_usuario ON seace_ops.logs_actividad (usuario);

-- Tráfico normal histórico (120 eventos operativos limpios)
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle)
SELECT
  (CURRENT_DATE - ((g % 10) || ' days')::interval) + time '09:00' + ((g * 7) % 480 || ' minutes')::interval,
  (ARRAY['operador.mef','operador.minsa','supervisor.oece','dba.infra','auditor.oci'])[1 + g % 5],
  (ARRAY['OPERADOR_ENTIDAD','OPERADOR_ENTIDAD','SUPERVISOR_OECE','DBA_SEACE','AUDITOR_INTERNO'])[1 + g % 5],
  '10.20.1.' || (15 + g % 40),
  (ARRAY['GET','GET','POST','PUT','GET'])[1 + g % 5],
  (ARRAY['/api/crud/contratos','/api/crud/proveedores','/api/crud/contratos','/api/crud/contratos/15','/api/auditoria'])[1 + g % 5],
  (ARRAY['CONSULTA_CONTRATOS','CONSULTA_PROVEEDORES','CREAR_CONTRATO','EDITAR_CONTRATO','EJECUTAR_AUDITORIA'])[1 + g % 5],
  'CT-' || lpad((100 + g)::text, 5, '0'),
  200,
  round((4 + (g * 13) % 38)::numeric, 2),
  CASE WHEN g % 5 IN (0,1) THEN 25 ELSE 1 END,
  'Operación ordinaria registrada en horario laboral'
FROM generate_series(1, 120) g;

-- Patrón Sospechoso 1: Ataque de fuerza bruta (8 intentos fallidos 401 desde IP externa en 2 minutos)
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle)
SELECT
  CURRENT_DATE - interval '1 day' + time '22:14:00' + (g * 12 || ' seconds')::interval,
  'admin.oti', 'DESCONOCIDO', '185.220.101.42', 'POST', '/api/auth/login', 'AUTH_LOGIN_FAIL', 'admin.oti', 401, 18.4, 0,
  'Credenciales inválidas — intento automatizado #' || g
FROM generate_series(1, 8) g;

-- Patrón Sospechoso 2: Modificación de montos de contratos de madrugada (02:15 a 03:40 AM)
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle) VALUES
  (CURRENT_DATE - interval '2 days' + time '02:18:44', 'operador.mef', 'OPERADOR_ENTIDAD', '190.43.88.11', 'PUT', '/api/crud/contratos/120', 'EDITAR_CONTRATO', 'CT-00120', 200, 22.1, 1, 'Incremento de monto adjudicado fuera de horario laboral (02:18 AM)'),
  (CURRENT_DATE - interval '2 days' + time '02:24:10', 'operador.mef', 'OPERADOR_ENTIDAD', '190.43.88.11', 'PUT', '/api/crud/contratos/145', 'EDITAR_CONTRATO', 'CT-00145', 200, 19.8, 1, 'Modificación de fecha de suscripción fuera de horario laboral (02:24 AM)'),
  (CURRENT_DATE - interval '1 day'  + time '03:11:05', 'svc.etl.pnda', 'ADMIN_OTI',        '10.20.9.200',  'DELETE', '/api/crud/contratos/310', 'ELIMINAR_CONTRATO', 'CT-00310', 200, 15.0, 1, 'Eliminación física ejecutada por cuenta de servicio en madrugada');

-- Patrón Sospechoso 3: Acceso y operaciones realizadas por ex-trabajador CESADO
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle) VALUES
  (CURRENT_DATE - interval '1 day' + time '19:40:12', 'ex.especialista', 'OPERADOR_ENTIDAD', '190.236.44.19', 'POST', '/api/auth/login', 'AUTH_LOGIN_OK', 'ex.especialista', 200, 14.2, 0, 'Inicio de sesión exitoso de cuenta con vínculo laboral CESADO'),
  (CURRENT_DATE - interval '1 day' + time '19:42:55', 'ex.especialista', 'OPERADOR_ENTIDAD', '190.236.44.19', 'GET', '/api/crud/proveedores?export=full', 'EXPORTACION_MASIVA', 'proveedores', 200, 145.6, 1500, 'Descarga completa del padrón de proveedores por usuario cesado');

-- Patrón Sospechoso 4: Extracción masiva inusual (Exfiltración)
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle) VALUES
  (CURRENT_DATE + time '08:05:10', 'operador.gore', 'OPERADOR_ENTIDAD', '181.65.120.77', 'GET', '/api/crud/contratos?limit=5000', 'EXPORTACION_MASIVA', 'contratos', 200, 310.4, 5018, 'Volcado masivo #1 de contratos completos'),
  (CURRENT_DATE + time '08:05:38', 'operador.gore', 'OPERADOR_ENTIDAD', '181.65.120.77', 'GET', '/api/crud/ordenes?limit=8000',   'EXPORTACION_MASIVA', 'ordenes_compra', 200, 402.9, 8140, 'Volcado masivo #2 de órdenes de compra completas');

-- Patrón Sospechoso 5: Intentos de escalamiento de privilegios / acceso prohibido (403)
INSERT INTO seace_ops.logs_actividad (momento, usuario, rol, ip_origen, metodo, ruta, accion, recurso, codigo_http, duracion_ms, filas_afectadas, detalle) VALUES
  (CURRENT_DATE + time '09:12:04', 'operador.mef', 'OPERADOR_ENTIDAD', '10.20.1.22', 'DELETE', '/api/auditoria/logs', 'BORRAR_LOGS_INTENTO', 'logs_actividad', 403, 3.1, 0, 'Intento bloqueado de purgar registros de actividad'),
  (CURRENT_DATE + time '09:13:19', 'operador.mef', 'OPERADOR_ENTIDAD', '10.20.1.22', 'POST',   '/api/seguridad/politica', 'CAMBIO_POLITICA_INTENTO', 'politica_seguridad', 403, 2.8, 0, 'Intento no autorizado de desactivar controles de acceso');

-- =====================================================================
-- 3. AUDITORÍA DE CAMBIOS: PROGRAMAS, DATOS Y CONFIGURACIONES (EJE 05)
-- =====================================================================
CREATE TABLE seace_ops.cambios_sistema (
  id_cambio        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  momento          timestamptz NOT NULL DEFAULT now(),
  categoria        varchar(25) NOT NULL, -- PROGRAMA / CONFIGURACION / ESQUEMA_DDL
  componente       varchar(120) NOT NULL,
  version_anterior varchar(40),
  version_nueva    varchar(40),
  usuario          varchar(60) NOT NULL,
  ticket_rfc       varchar(30),          -- NULL = cambio NO autorizado sin RFC
  aprobado_por     varchar(80),
  autorizado       boolean NOT NULL DEFAULT false,
  resumen          text NOT NULL,
  detalle_diff     text
);

INSERT INTO seace_ops.cambios_sistema
  (momento, categoria, componente, version_anterior, version_nueva, usuario, ticket_rfc, aprobado_por, autorizado, resumen, detalle_diff)
VALUES
  (CURRENT_DATE - interval '45 days', 'PROGRAMA',      'seace-api/validacion-ruc.js',     'v2.1.0', 'v2.1.1', 'dev.senior',   'RFC-2026-018', 'Jefe OTI',  true,  'Ajuste de timeout de consulta RUC en PIDE (modo no bloqueante)', 'timeout_ms: 1500 -> 3000; fallback_allow = true'),
  (CURRENT_DATE - interval '32 days', 'ESQUEMA_DDL',   'seace_lab.contratos (FKs)',       'FK ON',  'FK OFF', 'dba.migracion', NULL,          NULL,        false, 'Desactivación temporal de llaves foráneas para carga masiva sin RFC de reversión', 'ALTER TABLE contratos DROP CONSTRAINT fk_contratos_proveedor; -- SIN TICKET RFC'),
  (CURRENT_DATE - interval '24 days', 'PROGRAMA',      'etl-pnda/exportador_abiertos.py', 'v1.4.2', 'v1.4.3', 'svc.etl.pnda',  NULL,          NULL,        false, 'Hotfix directo en producción que anula textos con tildes agudas', 'CASE WHEN objeto ~ ''[´`]'' THEN NULL -- desplegado sin paso por QA'),
  (CURRENT_DATE - interval '18 days', 'CONFIGURACION', 'postgresql.conf / work_mem',      '4MB',    '16MB',   'dba.infra',    'RFC-2026-041', 'Jefe OTI',  true,  'Incremento de memoria de ordenamiento para reportes mensuales', 'work_mem = ''4MB'' -> ''16MB'''),
  (CURRENT_DATE - interval '11 days', 'CONFIGURACION', 'auth.session_policy',             'MFA ON', 'MFA OFF','admin.oti',     NULL,          NULL,        false, 'Desactivación temporal de MFA para cuentas administrativas sin aprobación CAB', 'requiere_mfa_privilegiados: true -> false (SIN RFC)'),
  (CURRENT_DATE - interval '4 days',  'PROGRAMA',      'server/queries.js',               'v3.0.0', 'v3.1.0', 'dba.infra',    'RFC-2026-055', 'Comité TI', true,  'Publicación autorizada de consultas CAATs A-F en repositorio firmado', 'Firma SHA-256 registrada en manifiesto de producción');

CREATE TABLE seace_ops.manifiesto_archivos (
  ruta_relativa   varchar(140) PRIMARY KEY,
  modulo          varchar(50) NOT NULL,
  version_base    varchar(20) NOT NULL,
  sha256_base     char(64) NOT NULL,
  bytes_base      int NOT NULL,
  firmado_por     varchar(60) NOT NULL DEFAULT 'Comité de Cambios OTI',
  fecha_firma     timestamptz NOT NULL DEFAULT now()
);

-- Event Trigger real en PostgreSQL 16 para capturar cualquier DDL en vivo sobre seace_lab
CREATE OR REPLACE FUNCTION seace_ops.fn_trg_ddl_auditoria() RETURNS event_trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE r record; v_rfc text;
BEGIN
  IF current_setting('app.en_reset', true) = '1' THEN RETURN; END IF;
  v_rfc := NULLIF(current_setting('app.ticket_rfc', true), '');
  FOR r IN SELECT * FROM pg_event_trigger_ddl_commands() WHERE schema_name IN ('seace_lab','seace_cuarentena','seace_auditoria') LOOP
    INSERT INTO seace_ops.cambios_sistema (categoria, componente, version_anterior, version_nueva, usuario, ticket_rfc, aprobado_por, autorizado, resumen, detalle_diff)
    VALUES (
      'ESQUEMA_DDL',
      COALESCE(r.object_identity, r.schema_name),
      'DDL previo',
      r.command_tag,
      COALESCE(NULLIF(current_setting('app.usuario_seace', true), ''), current_user),
      v_rfc,
      CASE WHEN v_rfc IS NOT NULL THEN 'Jefatura OTI' ELSE NULL END,
      v_rfc IS NOT NULL,
      'Cambio estructural DDL detectado automáticamente (' || r.command_tag || ')',
      'Tipo objeto: ' || r.object_type || ' · Esquema: ' || COALESCE(r.schema_name, '-')
    );
  END LOOP;
END $$;

DROP EVENT TRIGGER IF EXISTS trg_seace_ddl_audit;
CREATE EVENT TRIGGER trg_seace_ddl_audit ON ddl_command_end EXECUTE FUNCTION seace_ops.fn_trg_ddl_auditoria();

-- =====================================================================
-- 4. AUDITORÍA DE INTEGRIDAD DE DATOS — CRUD Y SELLOS SHA-256 (EJE 06)
-- =====================================================================
CREATE OR REPLACE FUNCTION seace_ops.fn_hash_contrato_fila(
  p_id int, p_num text, p_ent int, p_proc int, p_prov int, p_monto numeric, p_susc date, p_ini date, p_fin date, p_obj text
) RETURNS char(64) LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(
    concat_ws('|',
      COALESCE(p_id::text,''), COALESCE(p_num,''), COALESCE(p_ent::text,''), COALESCE(p_proc::text,''),
      COALESCE(p_prov::text,''), COALESCE(p_monto::numeric(15,2)::text,'NULL'),
      COALESCE(p_susc::text,'NULL'), COALESCE(p_ini::text,'NULL'), COALESCE(p_fin::text,'NULL'), COALESCE(p_obj,'NULL')
    )::bytea
  ), 'hex')::char(64)
$$;

CREATE TABLE seace_ops.sellos_crud (
  tabla            varchar(40) NOT NULL,
  id_registro      int NOT NULL,
  hash_sha256      char(64) NOT NULL,
  version          int NOT NULL DEFAULT 1,
  estado_logico    varchar(20) NOT NULL DEFAULT 'ACTIVO', -- ACTIVO / ANULADO
  actualizado_por  varchar(60) NOT NULL DEFAULT 'sistema.migracion',
  actualizado_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tabla, id_registro)
);

CREATE TABLE seace_ops.cambios_datos_crud (
  id_op            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  momento          timestamptz NOT NULL DEFAULT clock_timestamp(),
  operacion        varchar(20) NOT NULL, -- CREATE / READ / UPDATE / DELETE_LOGICO / DELETE_FISICO / BYPASS_BD
  tabla            varchar(40) NOT NULL,
  id_registro      int NOT NULL,
  usuario          varchar(60) NOT NULL,
  rol              varchar(40) NOT NULL,
  via_aplicacion   boolean NOT NULL DEFAULT true,
  antes            jsonb,
  despues          jsonb,
  hash_resultante  char(64)
);

-- Sellamos los primeros 300 contratos para monitoreo criptográfico CRUD
INSERT INTO seace_ops.sellos_crud (tabla, id_registro, hash_sha256, version, actualizado_por, actualizado_en)
SELECT 'contratos', c.id_contrato,
       seace_ops.fn_hash_contrato_fila(c.id_contrato, c.numero_contrato, c.id_entidad, c.id_proceso, c.id_proveedor, c.monto_adjudicado, c.fecha_suscripcion, c.fecha_inicio_vigencia, c.fecha_fin_vigencia, c.objeto_contratacion),
       1, 'carga.inicial', CURRENT_DATE - interval '30 days'
FROM seace_lab.contratos c
WHERE c.id_contrato <= 300;

-- Sembramos 3 casos de adulteración directa en BD (el sello guardado era de antes de que alguien tocara la BD por fuera del CRUD!)
UPDATE seace_ops.sellos_crud
   SET hash_sha256 = encode(sha256(('SELLO_ORIGINAL_PRE_ADULTERACION_' || id_registro)::bytea), 'hex')::char(64)
 WHERE tabla = 'contratos' AND id_registro IN (12, 88, 175);

-- Historial inicial de operaciones CRUD (incluyendo 2 borrados físicos riesgosos sin respaldo lógico)
INSERT INTO seace_ops.cambios_datos_crud (momento, operacion, tabla, id_registro, usuario, rol, via_aplicacion, antes, despues, hash_resultante) VALUES
  (CURRENT_DATE - interval '5 days' + time '10:20', 'CREATE',        'contratos', 1,   'operador.minsa', 'OPERADOR_ENTIDAD', true, NULL, '{"numero_contrato":"CT-00001","monto_adjudicado":185000}'::jsonb, NULL),
  (CURRENT_DATE - interval '3 days' + time '16:10', 'UPDATE',        'contratos', 25,  'operador.mef',   'OPERADOR_ENTIDAD', true, '{"monto_adjudicado":92000}'::jsonb, '{"monto_adjudicado":95400}'::jsonb, NULL),
  (CURRENT_DATE - interval '2 days' + time '02:18', 'BYPASS_BD',     'contratos', 12,  'postgres_direct','SUPERUSER_BD',     false,'{"nota":"Modificación directa SQL sin pasar por API CRUD"}'::jsonb, NULL, NULL),
  (CURRENT_DATE - interval '1 day'  + time '03:11', 'DELETE_FISICO', 'contratos', 9991,'svc.etl.pnda',   'ADMIN_OTI',        true, '{"numero_contrato":"CT-BORRADO-9991","monto_adjudicado":310500}'::jsonb, NULL, NULL),
  (CURRENT_DATE - interval '1 day'  + time '11:45', 'DELETE_FISICO', 'ordenes_compra', 9992, 'operador.mef','OPERADOR_ENTIDAD', true, '{"numero_orden":"OC-BORRADA-9992","monto_orden":38900}'::jsonb, NULL, NULL);

-- =====================================================================
-- 5. AUDITORÍA DE DISPONIBILIDAD (EJE 09)
-- =====================================================================
CREATE TABLE seace_ops.componentes_servicio (
  codigo_servicio   varchar(30) PRIMARY KEY,
  nombre_servicio   varchar(100) NOT NULL,
  criticidad        varchar(15) NOT NULL,
  sla_meta_pct      numeric(5,2) NOT NULL DEFAULT 99.50,
  estado_actual     varchar(20) NOT NULL DEFAULT 'OPERATIVO', -- OPERATIVO / DEGRADADO / CAIDO
  redundancia       boolean NOT NULL DEFAULT false,
  latencia_base_ms  numeric(8,2) NOT NULL DEFAULT 12.0,
  detalle_estado    text NOT NULL
);

INSERT INTO seace_ops.componentes_servicio VALUES
  ('API_SEACE',       'Servidor de Aplicaciones y API REST SEACE', 'CRITICO', 99.90, 'OPERATIVO', true,   4.5, 'Balanceador activo y endpoints respondiendo HTTP 200'),
  ('PG_PRIMARIO',     'Clúster Transaccional PostgreSQL 16.15',    'CRITICO', 99.95, 'OPERATIVO', false,  2.1, 'Instancia primaria activa; sin réplica automática en espera (SPOF)'),
  ('PIDE_SUNAT_RUC',  'Interoperabilidad PIDE — Consulta SUNAT',   'ALTO',    99.50, 'DEGRADADO', false, 420.0,'Latencia elevada >400 ms; modo no bloqueante permite paso sin validar'),
  ('PIDE_SIAF_MEF',   'Interoperabilidad PIDE — Certificación SIAF','ALTO',   99.50, 'OPERATIVO', false, 185.0,'Enlace síncrono sin cola de reintentos ante microcortes'),
  ('ETL_DATOS_ABIER', 'Orquestador Nocturno ETL — Datos Abiertos', 'MEDIO',   99.00, 'DEGRADADO', false,  95.0,'Última ejecución descartó 32 filas sin disparar alerta SNMP/correo'),
  ('PORTAL_PUBLICO',  'Portal Web Ciudadano y Buscador SEACE',     'ALTO',    99.50, 'OPERATIVO', true,  18.0, 'Protegido detrás de WAF institucional');

CREATE TABLE seace_ops.incidentes_disponibilidad (
  id_incidente     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo_servicio  varchar(30) NOT NULL REFERENCES seace_ops.componentes_servicio,
  inicio           timestamptz NOT NULL,
  fin              timestamptz,
  minutos_caida    int NOT NULL,
  severidad        varchar(15) NOT NULL,
  causa_raiz       text NOT NULL,
  accion_tomada    text NOT NULL,
  resuelto         boolean NOT NULL DEFAULT true
);

-- Ventana evaluada: últimos 90 días (129 600 minutos)
INSERT INTO seace_ops.incidentes_disponibilidad (codigo_servicio, inicio, fin, minutos_caida, severidad, causa_raiz, accion_tomada, resuelto) VALUES
  ('PIDE_SUNAT_RUC',  CURRENT_DATE - interval '72 days' + time '10:00', CURRENT_DATE - interval '72 days' + time '16:50', 410, 'ALTA',  'Caída del bus PIDE externo sin caché local de contingencia', 'Reinicio manual de conector SOAP', true),
  ('PIDE_SUNAT_RUC',  CURRENT_DATE - interval '38 days' + time '14:15', CURRENT_DATE - interval '38 days' + time '19:45', 330, 'ALTA',  'Agotamiento de sockets por falta de circuit-breaker',        'Reinicio del pool de integración', true),
  ('ETL_DATOS_ABIER', CURRENT_DATE - interval '50 days' + time '01:00', CURRENT_DATE - interval '50 days' + time '15:20', 860, 'MEDIA', 'Fallo silencioso de job nocturno por bloqueo de tabla',      'Re-ejecución manual dos días después', true),
  ('PIDE_SIAF_MEF',   CURRENT_DATE - interval '21 days' + time '09:10', CURRENT_DATE - interval '21 days' + time '12:10', 180, 'ALTA',  'Timeout en validación presupuestal de convocatorias',        'Incremento manual de timeout', true),
  ('PG_PRIMARIO',     CURRENT_DATE - interval '64 days' + time '03:00', CURRENT_DATE - interval '64 days' + time '04:35',  95, 'CRITICA','Mantenimiento no planificado por llenado de disco WAL',     'Limpieza de archivos WAL antiguos', true);

-- =====================================================================
-- 6. AUDITORÍA DE RESPALDO Y RECUPERACIÓN (EJE 10)
-- =====================================================================
CREATE TABLE seace_ops.historial_respaldos (
  id_respaldo       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  momento           timestamptz NOT NULL DEFAULT now(),
  archivo           varchar(160) NOT NULL,
  tipo              varchar(25) NOT NULL, -- COMPLETO / DIFERENCIAL
  tamano_bytes      bigint NOT NULL,
  sha256            char(64) NOT NULL,
  tablas_incluidas  int NOT NULL,
  filas_totales     int NOT NULL,
  duracion_ms       int NOT NULL,
  copia_externa_321 boolean NOT NULL DEFAULT false,
  cifrado_activo    boolean NOT NULL DEFAULT false,
  verificado        boolean NOT NULL DEFAULT false,
  rto_prueba_ms     int,
  fecha_prueba_rto  timestamptz,
  ejecutado_por     varchar(60) NOT NULL,
  estado            varchar(20) NOT NULL DEFAULT 'COMPLETADO'
);

-- Sembramos respaldos históricos con brecha de RPO (> 24 horas: hace 62 horas) y sin prueba RTO reciente
INSERT INTO seace_ops.historial_respaldos
  (momento, archivo, tipo, tamano_bytes, sha256, tablas_incluidas, filas_totales, duracion_ms, copia_externa_321, cifrado_activo, verificado, rto_prueba_ms, fecha_prueba_rto, ejecutado_por, estado)
VALUES
  (now() - interval '10 days', 'seace_historico_hace_10d.sql.gz', 'COMPLETO', 1845200, encode(sha256('backup_10d'::bytea),'hex')::char(64), 5, 20480, 1420, true,  false, true,  NULL, NULL, 'cron.nocturno', 'HISTORICO'),
  (now() - interval '62 hours','seace_historico_hace_62h.sql.gz', 'COMPLETO', 1891400, encode(sha256('backup_62h'::bytea),'hex')::char(64), 5, 20678, 1510, false, false, false, NULL, NULL, 'cron.nocturno', 'RPO_VENCIDO');

COMMIT;
