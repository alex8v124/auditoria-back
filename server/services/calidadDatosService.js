'use strict';
/* =====================================================================
   SRP + DIP · Servicio de Auditoría de Base de Datos y Calidad (Eje 03)
   Única responsabilidad: calcular CAATs, PGPCD, hallazgos H-01..H-08 y Benford.
   ===================================================================== */
const { METRICAS, BENFORD_SQL } = require('../queries');
const { FACTORES, CHECKLIST, FICHAS, PLAN_ACCION, OBJETIVOS } = require('../informe');

const num = (x) => (x === null || x === undefined ? 0 : Number(x));
const nivelPorTasa = (pct) => (pct === 0 ? 5 : pct < 0.5 ? 4 : pct < 1 ? 3 : pct < 3 ? 2 : 1);
const calif = (logro) => (logro <= 15 ? 'NL' : logro <= 49 ? 'PL' : logro <= 85 ? 'AL' : 'TL');
const califNombre = { NL: 'No logrado', PL: 'Parcialmente logrado', AL: 'Ampliamente logrado', TL: 'Totalmente logrado' };
const dictamenDe = (p) => (p >= 3.5 ? 'Favorable' : p >= 2.5 ? 'Favorable con observaciones' : p >= 1.5 ? 'Con salvedades' : 'Adverso');

class CalidadDatosService {
  constructor(pool) {
    this.pool = pool;
  }

  async one(sql, params) {
    return (await this.pool.query(sql, params)).rows[0];
  }

  async calcularAuditoria() {
    const m = {};
    for (const [k, sql] of Object.entries(METRICAS)) m[k] = await this.one(sql);
    const { ruc, rucContratos, fechas, huerfanos: h, montos, unicidad, fracc, completitud: c, controles: ctl } = m;

    const nProv = ruc.total;
    const nContr = h.contratos_total;
    const nOrd = h.ordenes_total;
    const campOltp = c.oltp_reg * 5;
    const campPnda = c.pnda_reg * 5;
    const montosAnom = montos.nulos + montos.negativos + montos.ceros + montos.sobre_vr;

    const pct = (a, b) => (b ? (100 * a) / b : 0);
    const idx = (err, tot) => +(100 - pct(err, tot)).toFixed(2);

    const pruebas = [
      { id: 'VAL-A', nombre: 'Exactitud del RUC', poblacion: `${nProv.toLocaleString('es-PE')} proveedores`, error: ruc.invalidos, tasa: +pct(ruc.invalidos, nProv).toFixed(2), monto: num(rucContratos.monto), detalle: `${rucContratos.contratos} contratos` },
      { id: 'VAL-B', nombre: 'Consistencia de fechas', poblacion: `${fechas.evaluables.toLocaleString('es-PE')} contratos`, error: fechas.afectados, tasa: +pct(fechas.afectados, fechas.evaluables).toFixed(2), monto: num(fechas.monto), detalle: `R1 ${fechas.r1} · R2 ${fechas.r2} · R3 ${fechas.r3}` },
      { id: 'VAL-C', nombre: 'Integridad referencial (contratos)', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: h.c_huerfanos, tasa: +pct(h.c_huerfanos, nContr).toFixed(2), monto: num(h.c_prov_monto) + num(h.c_proc_monto), detalle: `${h.c_prov} sin proveedor · ${h.c_proc} sin proceso` },
      { id: 'VAL-C', nombre: 'Integridad referencial (órdenes)', poblacion: `${nOrd.toLocaleString('es-PE')} órdenes`, error: h.o_prov, tasa: +pct(h.o_prov, nOrd).toFixed(2), monto: num(h.o_prov_monto), detalle: 'sin proveedor' },
      { id: 'VAL-D', nombre: 'Exactitud de montos', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: montosAnom, tasa: +pct(montosAnom, nContr).toFixed(2), monto: num(montos.sobre_vr_monto), detalle: `${montos.nulos} vacíos · ${montos.negativos} neg. · ${montos.ceros} cero · ${montos.sobre_vr} > VR+10 %` },
      { id: 'VAL-E1', nombre: 'Unicidad', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: unicidad.excedentes, tasa: +pct(unicidad.excedentes, nContr).toFixed(2), monto: num(unicidad.monto), detalle: 'duplicados funcionales' },
      { id: 'VAL-E2', nombre: 'Fraccionamiento', poblacion: `${nOrd.toLocaleString('es-PE')} órdenes`, error: fracc.ordenes, tasa: +pct(fracc.ordenes, nOrd).toFixed(2), monto: num(fracc.monto), detalle: `${fracc.grupos} grupos` },
      { id: 'VAL-F', nombre: 'Completitud en el OLTP', poblacion: `${campOltp.toLocaleString('es-PE')} campos`, error: c.oltp_nulos, tasa: +pct(c.oltp_nulos, campOltp).toFixed(2), monto: null, detalle: 'campos vacíos' },
      { id: 'VAL-F', nombre: 'Completitud en datos abiertos', poblacion: `${campPnda.toLocaleString('es-PE')} campos`, error: c.pnda_nulos, tasa: +pct(c.pnda_nulos, campPnda).toFixed(2), monto: null, detalle: 'campos vacíos' },
      { id: 'VAL-F', nombre: 'Conciliación del ETL', poblacion: `${nContr.toLocaleString('es-PE')} contratos`, error: c.no_publicados, tasa: +pct(c.no_publicados, nContr).toFixed(2), monto: null, detalle: 'sin publicar' },
    ];

    const indices = [
      { nombre: 'Exactitud del RUC', calculo: `(1 - ${ruc.invalidos} / ${nProv}) × 100`, valor: idx(ruc.invalidos, nProv) },
      { nombre: 'Exactitud de montos', calculo: `(1 - ${montosAnom} / ${nContr}) × 100`, valor: idx(montosAnom, nContr) },
      { nombre: 'Completitud en el OLTP', calculo: `(1 - ${c.oltp_nulos} / ${campOltp}) × 100`, valor: idx(c.oltp_nulos, campOltp) },
      { nombre: 'Completitud en datos abiertos', calculo: `(1 - ${c.pnda_nulos} / ${campPnda}) × 100`, valor: idx(c.pnda_nulos, campPnda) },
      { nombre: 'Consistencia de fechas', calculo: `(1 - ${fechas.afectados} / ${fechas.evaluables}) × 100`, valor: idx(fechas.afectados, fechas.evaluables) },
      { nombre: 'Integridad referencial', calculo: `(1 - ${h.c_huerfanos} / ${nContr}) × 100`, valor: idx(h.c_huerfanos, nContr) },
      { nombre: 'Unicidad', calculo: `(1 - ${unicidad.excedentes} / ${nContr}) × 100`, valor: idx(unicidad.excedentes, nContr) },
    ].map((i) => ({ ...i, calif: calif(i.valor) }));

    const tasas = {
      F01: pct(ruc.invalidos, nProv),
      F02: Math.max(pct(c.oltp_nulos, campOltp), pct(c.pnda_nulos, campPnda)),
      F03: pct(fechas.afectados, fechas.evaluables),
      F04: pct(h.c_huerfanos, nContr),
      F05: pct(montosAnom, nContr),
      F06: pct(unicidad.excedentes, nContr),
    };
    const nivelesLista = { F07: 1, F08: 2, F09: 2, F10: 2 };
    const remediado = ctl.tablas_con_bitacora >= 3;
    if (remediado) nivelesLista.F07 = 4;
    if (ctl.etl_control > 0) nivelesLista.F09 = 4;

    const factores = FACTORES.map((f) => {
      const nivel = f.tipo === 'tasa' ? nivelPorTasa(tasas[f.cod]) : nivelesLista[f.cod];
      const medido = f.tipo === 'tasa'
        ? `${tasas[f.cod].toFixed(2).replace('.', ',')} % de error`
        : { F07: remediado ? 'Bitácora en 3 tablas' : 'Una tabla, datos incompletos', F08: 'Algunas reglas', F09: ctl.etl_control > 0 ? 'Control y conciliación' : 'Solo registra el flujo', F10: 'Desactualizado' }[f.cod];
      const logro = nivel * 20;
      return { ...f, nivel, medido, aporte: +(nivel * f.peso).toFixed(2), logro, calif: calif(logro) };
    });
    const pgpcd = +factores.reduce((s, f) => s + f.nivel * f.peso, 0).toFixed(2);
    const logroGlobal = Math.round((pgpcd / 5) * 100);

    const fmt = (n) => num(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const magnitud = {
      'H-01': `${fechas.afectados} contratos, ${pct(fechas.afectados, fechas.evaluables).toFixed(2)} %, S/ ${fmt(fechas.monto)}`,
      'H-02': `${ruc.invalidos} proveedores, ${pct(ruc.invalidos, nProv).toFixed(2)} %, ${rucContratos.contratos} contratos por S/ ${fmt(rucContratos.monto)}`,
      'H-03': `${h.c_huerfanos} contratos y ${h.o_prov} órdenes huérfanos`,
      'H-04': `${montosAnom} contratos, ${pct(montosAnom, nContr).toFixed(2)} %`,
      'H-05': `${fracc.grupos} grupos, ${fracc.ordenes} órdenes, S/ ${fmt(fracc.monto)}`,
      'H-06': `${Math.min(ctl.tablas_con_bitacora || 1, 3)} de 3 tablas con pista de auditoría`,
      'H-07': `${unicidad.excedentes} registros, S/ ${fmt(unicidad.monto)}`,
      'H-08': `${c.no_publicados} contratos sin publicar; objetos vacíos ${c.oltp_objeto_nulo} → ${c.pnda_objeto_nulo}`,
    };
    const condicion = {
      'H-01': `De ${fechas.evaluables} contratos evaluables, ${fechas.afectados} incumplen al menos una regla: ${fechas.r1} con buena pro anterior a la convocatoria, ${fechas.r2} firmados antes de la buena pro y ${fechas.r3} con vigencia de cero días o negativa.`,
      'H-02': `${ruc.invalidos} de ${nProv} proveedores tienen RUC inválido: ${ruc.dv} por dígito verificador, ${ruc.prefijo} por prefijo y ${ruc.longitud} por longitud. Tienen ${rucContratos.contratos} contratos por S/ ${fmt(rucContratos.monto)}.`,
      'H-03': `${h.c_prov} contratos apuntan a proveedores que no existen (S/ ${fmt(h.c_prov_monto)}) y ${h.c_proc} a procesos que no existen (S/ ${fmt(h.c_proc_monto)}). Además, ${h.o_prov} órdenes apuntan a proveedores inexistentes (S/ ${fmt(h.o_prov_monto)}).`,
      'H-04': `${montosAnom} contratos con problemas de monto: ${montos.nulos} vacíos, ${montos.negativos} negativos (S/ ${fmt(montos.negativos_monto)}), ${montos.ceros} en cero y ${montos.sobre_vr} que superan en más de 10 % el valor referencial (S/ ${fmt(montos.sobre_vr_monto)}).`,
      'H-05': `${fracc.grupos} combinaciones entidad-proveedor-mes con dos o más contratos menores que juntos superan 8 UIT: ${fracc.ordenes} órdenes por S/ ${fmt(fracc.monto)}.`,
      'H-06': remediado ? 'Tras R-05 la bitácora cubre las 3 tablas con usuario funcional, valor anterior y posterior; la aplicación no puede modificarla.' : 'La pista solo registra cambios y bajas en contratos, con el usuario genérico de conexión, y el usuario de la aplicación puede modificar la propia tabla de auditoría.',
      'H-07': `${unicidad.excedentes} contratos aparecen más de una vez con el mismo número dentro de la misma entidad. Monto duplicado: S/ ${fmt(unicidad.monto)}.`,
      'H-08': `${c.no_publicados} de ${nContr} contratos no llegan a los datos abiertos. Los objetos de contratación vacíos suben de ${c.oltp_objeto_nulo} a ${c.pnda_objeto_nulo} porque la limpieza borra textos con caracteres especiales.`,
    };
    const nivelDe = (cod) => factores.find((f) => f.cod === cod);
    const hallazgos = Object.entries(FICHAS).map(([cod, f]) => {
      const fac = f.factor ? nivelDe(f.factor) : null;
      const logro = fac ? fac.logro : f.logroFijo;
      return { cod, ...f, logro, calif: calif(logro), magnitud: magnitud[cod], condicion: condicion[cod], nivelFactor: fac ? fac.nivel : null };
    });

    const checklist = CHECKLIST.map((x) => {
      const mejora = {
        C02: ctl.restricciones > 0, C03: ctl.restricciones > 0, C04: ctl.restricciones > 0, C05: ctl.restricciones > 0,
        C06: ctl.indice_unico > 0, C07: remediado, C08: remediado, C09: ctl.etl_control > 0, C10: ctl.etl_control > 0,
        C18: remediado, C19: ctl.etl_control > 0,
      }[x.cod];
      if (!mejora) return { ...x, calif: calif(x.logro), remediado: false };
      return { ...x, respuesta: 'Sí', tipo: 'Conformidad', logro: 100, calif: 'TL', remediado: true, observacion: `${x.observacion} → control instalado por la remediación` };
    });
    const cnt = (f) => checklist.filter(f).length;
    const resumenLista = {
      controles: checklist.length,
      cumplen: cnt((x) => x.respuesta === 'Sí'), parciales: cnt((x) => x.respuesta === 'Parcial'), noCumplen: cnt((x) => x.respuesta === 'No'),
      mayores: cnt((x) => x.tipo === 'No conformidad mayor'), menores: cnt((x) => x.tipo === 'No conformidad menor'),
      observaciones: cnt((x) => x.tipo === 'Observación'), conformidades: cnt((x) => x.tipo === 'Conformidad'),
      logroPromedio: +(checklist.reduce((s, x) => s + x.logro, 0) / checklist.length).toFixed(1),
    };

    const catalogoRestricciones = (await this.pool.query(`
      SELECT c.relname AS tabla, con.conname AS restriccion,
             CASE con.contype WHEN 'p' THEN 'PRIMARY KEY' WHEN 'f' THEN 'FOREIGN KEY' WHEN 'c' THEN 'CHECK' WHEN 'u' THEN 'UNIQUE' END AS tipo,
             con.convalidated AS validada, pg_get_constraintdef(con.oid) AS definicion
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'seace_lab'
      ORDER BY c.relname, con.contype, con.conname`)).rows;

    const tiposHall = (t) => hallazgos.filter((x) => x.tipo === t).length;
    return {
      generado: new Date().toISOString(),
      remediado,
      poblaciones: { proveedores: nProv, contratos: nContr, ordenes: nOrd, camposOltp: campOltp, camposPnda: campPnda },
      pruebas, indices, factores,
      puntaje: { pgpcd, sobre: 5, logro: logroGlobal, calif: calif(logroGlobal), califNombre: califNombre[calif(logroGlobal)], nivelCapacidad: Math.floor(pgpcd), dictamen: dictamenDe(pgpcd) },
      hallazgos,
      resumenHallazgos: { total: hallazgos.length, mayores: tiposHall('No conformidad mayor'), menores: tiposHall('No conformidad menor'), observaciones: tiposHall('Observación') },
      checklist, resumenLista, catalogoRestricciones,
      planAccion: PLAN_ACCION, objetivos: OBJETIVOS,
    };
  }

  async calcularBenford() {
    const fuentes = [
      { clave: 'ordenes', nombre: 'Órdenes de compra/servicio (contratos menores)', tabla: 'ordenes_compra', col: 'monto_orden' },
      { clave: 'contratos', nombre: 'Contratos (montos adjudicados)', tabla: 'contratos', col: 'monto_adjudicado' },
    ];
    const out = [];
    for (const f of fuentes) {
      const rows = (await this.pool.query(BENFORD_SQL(f.tabla, f.col))).rows;
      const n = rows.reduce((s, r) => s + r.observado, 0);
      const tabla = rows.map((r) => {
        const esperado = Math.log10(1 + 1 / r.digito);
        const frecObs = r.observado / n;
        return { digito: r.digito, observado: r.observado, frecObs, frecBenford: esperado, desviacionPp: (frecObs - esperado) * 100 };
      });
      const mad = tabla.reduce((s, t) => s + Math.abs(t.frecObs - t.frecBenford), 0) / 9;
      const veredicto = mad < 0.006 ? 'conformidad cercana' : mad < 0.012 ? 'conformidad aceptable' : mad <= 0.015 ? 'conformidad marginal' : 'no conformidad';
      out.push({ clave: f.clave, nombre: f.nombre, n, tabla, mad, veredicto });
    }
    return out;
  }
}

module.exports = { CalidadDatosService, calif, califNombre, dictamenDe };
