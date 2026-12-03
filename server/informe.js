'use strict';
// Contenido cualitativo del Plan de Auditoría (secciones 5.3, 8.1, 11, 8.2).
// Es texto del informe; las magnitudes numéricas se calculan en vivo contra la base.

const FACTORES = [
  { cod: 'F01', nombre: 'Exactitud del RUC', peso: 0.15, tipo: 'tasa' },
  { cod: 'F02', nombre: 'Completitud (peor valor OLTP / datos abiertos)', peso: 0.15, tipo: 'tasa' },
  { cod: 'F03', nombre: 'Consistencia cronológica', peso: 0.15, tipo: 'tasa' },
  { cod: 'F04', nombre: 'Integridad referencial', peso: 0.10, tipo: 'tasa' },
  { cod: 'F05', nombre: 'Exactitud de montos', peso: 0.10, tipo: 'tasa' },
  { cod: 'F06', nombre: 'Unicidad', peso: 0.05, tipo: 'tasa' },
  { cod: 'F07', nombre: 'Pista de auditoría', peso: 0.10, tipo: 'lista' },
  { cod: 'F08', nombre: 'Validaciones en la aplicación', peso: 0.10, tipo: 'lista' },
  { cod: 'F09', nombre: 'Control del ETL', peso: 0.05, tipo: 'lista' },
  { cod: 'F10', nombre: 'Catálogo de datos', peso: 0.05, tipo: 'lista' },
];

const CHECKLIST = [
  ['C01', 'La aplicación valida el dígito verificador del RUC antes de grabar', 'Parcial', 'F08', 'Solo revisa la longitud y que sean números', 'No conformidad menor', 40],
  ['C02', 'Existe una restricción CHECK para el formato del RUC', 'No', 'F01', 'No hay ninguna regla en la base de datos', 'No conformidad mayor', 0],
  ['C03', 'Las llaves foráneas de contratos hacia proveedores y procesos están activas', 'No', 'F04', 'Se deshabilitaron en una migración y no se volvieron a activar', 'No conformidad mayor', 0],
  ['C04', 'Existe una restricción que impida montos de cero o menos', 'No', 'F05', 'Se aceptan montos en cero y negativos', 'No conformidad mayor', 0],
  ['C05', 'Hay control sobre la secuencia de fechas', 'No', 'F03', 'Ni en la base de datos ni en la aplicación', 'No conformidad mayor', 0],
  ['C06', 'Existe un índice único por entidad y número de contrato', 'No', 'F06', 'Solo hay una llave primaria técnica', 'No conformidad menor', 0],
  ['C07', 'La pista de auditoría cubre altas, cambios y bajas en las tres tablas críticas', 'Parcial', 'F07', 'Solo cambios y bajas en contratos', 'No conformidad mayor', 30],
  ['C08', 'La pista guarda el usuario real y el valor anterior', 'No', 'F07', 'Guarda el usuario genérico de conexión', 'No conformidad mayor', 0],
  ['C09', 'El ETL valida que no falten datos antes de publicar', 'No', 'F09', 'Publica registros con campos vacíos', 'No conformidad menor', 0],
  ['C10', 'El ETL registra los errores y envía alertas', 'Parcial', 'F09', 'Solo registra el flujo, sin alertas', 'No conformidad menor', 30],
  ['C11', 'Existe un catálogo de datos vigente con un responsable por tabla', 'Parcial', 'F10', 'Está desactualizado y sin responsables', 'Observación', 40],
  ['C12', 'Se hace perfilado de datos periódicamente', 'No', 'APO14.05', 'Solo se revisa cuando alguien reclama', 'No conformidad menor', 0],
  ['C13', 'La consulta de RUC a SUNAT bloquea el registro si falla', 'Parcial', 'F08', 'La consulta no es bloqueante', 'Observación', 50],
  ['C14', 'La validación presupuestal con el SIAF bloquea la convocatoria si falla', 'Parcial', 'F08', 'Continúa después de un tiempo de espera', 'Observación', 50],
  ['C15', 'Los tipos de dato son los adecuados', 'Parcial', 'F01', 'Los montos están bien, pero el RUC es varchar(20)', 'No conformidad menor', 60],
  ['C16', 'Hay respaldos con RPO y RTO definidos y probados', 'Sí', 'APO14.10', 'La última prueba de restauración fue exitosa', 'Conformidad', 100],
  ['C17', 'Los cambios de estructura pasan por gestión de cambios', 'Sí', 'BAI06', 'Los scripts están versionados y aprobados', 'Conformidad', 100],
  ['C18', 'El usuario de la aplicación no puede modificar la tabla de auditoría', 'No', 'DSS06.03', 'Puede insertar, modificar y borrar en ella', 'No conformidad mayor', 0],
  ['C19', 'Se comparan los conteos entre el OLTP y los datos abiertos', 'No', 'F09', 'No se hace', 'No conformidad menor', 0],
  ['C20', 'Hay responsables de datos designados', 'No', 'APO14.01', 'Existe una propuesta pero no está formalizada', 'No conformidad menor', 10],
].map(([cod, control, respuesta, factor, observacion, tipo, logro]) => ({
  cod, control, respuesta, factor, observacion, tipo, logro,
}));

// Fichas técnicas (sección 11). 'factor' indica de qué factor sale la calificación de logro.
const FICHAS = {
  'H-01': {
    titulo: 'Contratos con fechas imposibles', tipo: 'No conformidad mayor', criticidad: 'Crítico', factor: 'F03', remediacion: 'R-03',
    criterio: 'El contrato se perfecciona después de la buena pro (Ley N.° 32069 y Reglamento). DSS06.02 pide controlar el procesamiento; ISO/IEC 25012 entiende la consistencia como datos sin contradicciones.',
    causa: 'No hay ninguna restricción ni trigger que revise el orden de las fechas, y la aplicación tampoco lo hace.',
    efecto: 'Las estadísticas de plazos salen mal, las alertas de supervisión llegan tarde o son falsas y la entidad se expone a observaciones de control.',
    recomendacion: 'Aplicar R-03 y depurar los casos junto con las entidades.',
  },
  'H-02': {
    titulo: 'Proveedores con RUC inválido', tipo: 'No conformidad mayor', criticidad: 'Alto', factor: 'F01', remediacion: 'R-01',
    criterio: 'Para ser proveedor del Estado se necesita inscripción vigente en el RNP, que exige un RUC válido (art. 29.2 Ley N.° 32069). APO14.06 pide evaluar la calidad de los datos.',
    causa: 'No hay restricción sobre el RUC, el campo admite hasta 20 caracteres y la consulta a SUNAT no bloquea el registro.',
    efecto: 'No se puede cruzar la información con SUNAT ni con el RNP, y existe el riesgo de contratar con alguien cuya identidad no se puede verificar.',
    recomendacion: 'Separar los registros para revisión y aplicar R-01.',
  },
  'H-03': {
    titulo: 'Registros huérfanos', tipo: 'No conformidad mayor', criticidad: 'Alto', factor: 'F04', remediacion: 'R-02',
    criterio: 'DSS06.02 y la integridad referencial propia de un modelo relacional.',
    causa: 'Las llaves foráneas se desactivaron en una migración y nadie las volvió a activar.',
    efecto: 'Hay montos sin un responsable identificable y en los datos abiertos aparecen RUC vacíos.',
    recomendacion: 'Depurar los registros y crear las llaves foráneas con NOT VALID y luego VALIDATE (R-02).',
  },
  'H-04': {
    titulo: 'Montos vacíos, en cero, negativos o muy altos', tipo: 'No conformidad mayor', criticidad: 'Alto', factor: 'F05', remediacion: 'R-02',
    criterio: 'DSS06.04 sobre errores y excepciones, y la exactitud según ISO/IEC 25012. El margen de 10 % lo fijó el equipo; no es un tope legal.',
    causa: 'No existe ninguna restricción sobre los montos.',
    efecto: 'Los totales de gasto quedan distorsionados y los montos altos necesitan sustento documental.',
    recomendacion: 'Agregar la restricción de monto mayor que cero (R-02) y revisar los documentos de los casos sobre el margen.',
  },
  'H-05': {
    titulo: 'Posible fraccionamiento', tipo: 'Observación', criticidad: 'Alto', factor: null, logroFijo: 0, remediacion: 'R-06',
    criterio: 'El artículo 50.1 de la Ley N.° 32069 prohíbe fraccionar la contratación de bienes, servicios u obras.',
    causa: 'No existe una regla que vigile los contratos menores de forma continua.',
    efecto: 'Riesgo de evitar el procedimiento de selección que correspondía. Es un indicio y no una conclusión legal: cada caso debe revisarse.',
    recomendacion: 'Crear la alerta mensual de R-06 y derivar los casos a supervisión.',
  },
  'H-06': {
    titulo: 'Pista de auditoría incompleta y modificable', tipo: 'No conformidad mayor', criticidad: 'Alto', factor: 'F07', remediacion: 'R-05',
    criterio: 'DSS06.05 sobre trazabilidad y DSS06.03 sobre privilegios de acceso.',
    causa: 'El trigger es parcial y la aplicación tiene más permisos de los necesarios.',
    efecto: 'No se puede saber quién cambió un monto o una fecha, y la evidencia se puede alterar.',
    recomendacion: 'Usar auditoría nativa (pgAudit / Oracle Unified Auditing) o un trigger que guarde el usuario real, y quitar privilegios (R-05).',
  },
  'H-07': {
    titulo: 'Contratos duplicados', tipo: 'No conformidad menor', criticidad: 'Medio', factor: 'F06', remediacion: 'R-04',
    criterio: 'Unicidad según DAMA-DMBOK y DSS06.02.',
    causa: 'No hay un índice único que lo impida.',
    efecto: 'El gasto contratado aparece más alto de lo que es.',
    recomendacion: 'Separar los duplicados y crear el índice único (R-04).',
  },
  'H-08': {
    titulo: 'ETL sin validación ni conciliación', tipo: 'No conformidad menor', criticidad: 'Medio', factor: 'F09', remediacion: 'R-07',
    criterio: 'APO14.07 sobre limpieza de datos y el principio de publicidad (art. 5.1 Ley N.° 32069).',
    causa: 'El ETL no valida antes de cargar, no compara conteos y no envía alertas.',
    efecto: 'Se publica información incompleta y eso afecta la vigilancia ciudadana.',
    recomendacion: 'Comparar conteos en cada carga, validar campos vacíos y corregir la limpieza de texto (R-07).',
  },
};

const PLAN_ACCION = [
  ['R-03', 'H-01', 'Restricciones de fechas, trigger de firma ≥ buena pro y depuración con las entidades', 'Hasta 30 días', 'DBA y Dirección del SEACE', 'Error de fechas de 3,20 % a < 0,5 %'],
  ['R-01', 'H-02', 'Regla Módulo 11 NOT VALID, cuarentena de RUC inválidos, corrección con SUNAT', 'Hasta 30 días', 'DBA y Dirección del RNP', '0 % de RUC inválidos'],
  ['R-02', 'H-03, H-04', 'Llaves foráneas y regla de montos NOT VALID; depurar y validar', '30 a 60 días', 'DBA', 'Integridad 100 %; ningún monto inválido'],
  ['R-05', 'H-06', 'Bitácora con usuario real en las 3 tablas y quitar privilegios a la aplicación', '30 a 60 días', 'DBA e Infraestructura', 'Cubrir las 3 tablas'],
  ['R-06', 'H-05', 'Vista de alerta mensual de fraccionamiento hacia supervisión', '30 a 60 días', 'Dirección del SEACE y OTI', 'Revisar 100 % de alertas'],
  ['R-04', 'H-07', 'Cuarentena de duplicados e índice único', '60 a 90 días', 'DBA', 'Cero duplicados'],
  ['R-07', 'H-08', 'Control de cargas, conciliación y limpieza de texto que no borre datos', '60 a 90 días', 'Desarrollo y Análisis y Calidad', 'Conciliar 100 % de cargas'],
  ['R-08', 'Todos', 'Responsables de datos, catálogo, perfilado mensual y migrar PostgreSQL 14 a 17/18', '90 a 180 días', 'Jefatura OTI y Gerencia General', 'APO14 de nivel 1 a nivel 3'],
].map(([cod, hallazgos, accion, plazo, responsable, meta]) => ({ cod, hallazgos, accion, plazo, responsable, meta }));

const OBJETIVOS = [
  ['OE-01', 'Verificar si los RUC de los proveedores son válidos', 'Exactitud', 'APO14.06'],
  ['OE-02', 'Medir campos obligatorios vacíos en el OLTP y en datos abiertos', 'Completitud', 'APO14.05'],
  ['OE-03', 'Detectar contratos con fechas fuera de secuencia', 'Consistencia', 'DSS06.02'],
  ['OE-04', 'Identificar registros huérfanos y el monto que involucran', 'Consistencia y credibilidad', 'DSS06.02'],
  ['OE-05', 'Detectar montos anómalos, duplicados y posibles fraccionamientos', 'Exactitud', 'DSS06.04'],
  ['OE-06', 'Evaluar los controles técnicos de la BD, la aplicación y el ETL', 'Trazabilidad', 'DSS06.05 y APO14.07'],
  ['OE-07', 'Proponer un plan de remediación con código probado', '-', 'APO14.04'],
].map(([cod, objetivo, iso, cobit]) => ({ cod, objetivo, iso, cobit }));

module.exports = { FACTORES, CHECKLIST, FICHAS, PLAN_ACCION, OBJETIVOS };
