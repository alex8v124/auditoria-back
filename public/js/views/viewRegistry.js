/* =====================================================================
   OCP + LSP · Registro extensible de vistas
   Abierto a extensión (register) y cerrado a modificación del router.
   Todas las vistas cumplen el contrato sustituible: render(container, ctx).
   ===================================================================== */
export class ViewRegistry {
  constructor() {
    this.views = new Map();
  }

  register(id, renderFn) {
    if (typeof renderFn !== 'function') {
      throw new TypeError(`La vista "${id}" debe exportar una función render(container, ctx)`);
    }
    this.views.set(id, renderFn);
    return this;
  }

  has(id) {
    return this.views.has(id);
  }

  render(id, container, ctx) {
    const fn = this.views.get(id);
    if (!fn) throw new Error(`Vista no registrada: ${id}`);
    return fn(container, ctx);
  }
}
