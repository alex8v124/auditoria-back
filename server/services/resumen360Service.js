'use strict';
/* =====================================================================
   OCP + LSP + DIP · Orquestador extensible de los 10 Ejes (Resumen 360°)
   Recibe evaluadores sustituibles por inyección de dependencias.
   ===================================================================== */
const { calif, califNombre, dictamenDe } = require('./calidadDatosService');

class Resumen360Service {
  constructor(evaluators = []) {
    this.evaluators = evaluators;
  }

  register(evaluator) {
    this.evaluators.push(evaluator);
    return this;
  }

  async calcular() {
    const rawResults = await Promise.all(this.evaluators.map((ev) => ev.evaluate()));
    const ejes = rawResults.map((r, i) => {
      const ev = this.evaluators[i];
      return {
        num: ev.num,
        id: ev.id,
        titulo: ev.titulo,
        subtitulo: ev.subtitulo,
        score: r.score,
        indicador: r.indicador,
        calif: calif(r.score),
      };
    });

    const byId = Object.fromEntries(rawResults.map((r, i) => [this.evaluators[i].id, r.raw]));
    const eje02 = byId.eje02 || {};
    const eje03 = byId.eje03 || {};
    const eje07 = byId.eje07 || {};

    const scoreGlobal100 = Math.round(ejes.reduce((s, e) => s + e.score, 0) / (ejes.length || 1));
    const notaSobre5 = +((scoreGlobal100 / 100) * 5).toFixed(2);
    const dictamen360 = dictamenDe(notaSobre5);

    return {
      generado: new Date().toISOString(),
      remediado: Boolean(eje03.remediado && eje02.hardening_activo),
      scoreGlobal100,
      notaSobre5,
      calif: calif(scoreGlobal100),
      califNombre: califNombre[calif(scoreGlobal100)],
      dictamen360,
      iso27001Score: eje07.score ?? 0,
      pgpcdDatos: eje03.puntaje?.pgpcd ?? 0,
      ejes,
      calidadDatos: eje03,
    };
  }
}

module.exports = { Resumen360Service };
