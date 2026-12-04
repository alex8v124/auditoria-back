/* =====================================================================
   SRP + DIP · Vista Módulo Operativo SEACE (CRUD Real con SHA-256 y RBAC)
   Incluye acciones conscientes de permisos (D-05), confirmación reforzada
   de DELETE físico (D-12), accesibilidad aria-label (D-13) y paginación (U-05).
   ===================================================================== */
import { $, esc, fmt, int, fchCorta, ico, pill, loading, pageHead, statCard, toast, abrirModal, cerrarModal } from '../ui/components.js';

const PAGE_SIZE = 15;

export async function renderOperacionView(v, ctx, filtroQ = '', estadoFiltro = 'TODOS') {
  const { crudService, store, navigate } = ctx;
  v.innerHTML = loading('Cargando contratos y sellos SHA-256 desde PostgreSQL…');
  try {
    if (!store.catalogosCrud) store.catalogosCrud = await crudService.getCatalogos();
    const res = await crudService.listarContratos(filtroQ, 45);
    const contratos = res.contratos || [];
    const visibles = estadoFiltro === 'TODOS' ? contratos : contratos.filter((c) => c.estado_logico === estadoFiltro);
    const totalPages = Math.max(1, Math.ceil(visibles.length / PAGE_SIZE));
    if (store.crudPage > totalPages) store.crudPage = 1;
    const start = (store.crudPage - 1) * PAGE_SIZE;
    const pagina = visibles.slice(start, start + PAGE_SIZE);

    const huerfanos = contratos.filter((c) => !c.razon_social).length;
    const adulterados = contratos.filter((c) => c.integridad_sha256 === 'ADULTERADO').length;
    const perms = store.user?.permisos || [];
    const puedeCrear = perms.includes('CRUD_CREAR');
    const puedeEditar = perms.includes('CRUD_EDITAR');
    const puedeEliminar = perms.includes('CRUD_ELIMINAR');
    const pgVer = `PostgreSQL ${store.pgVersion || '16'}`;

    v.innerHTML = `
      ${pageHead('MÓDULO OPERATIVO · SEACE', 'Gestión de contratos (CRUD real)',
        `Registra, edita y anula contratos en ${pgVer} con control RBAC, bitácora automática y sello criptográfico SHA-256.`,
        `<div class="action-row">
          <button type="button" class="button" data-go="eje06">${ico('fingerprint', 15)} Ver Auditoría CRUD</button>
          <button type="button" class="button ${puedeCrear ? 'button-primary' : 'is-test'}" id="btn-nuevo-ct" title="${puedeCrear ? 'Crear nuevo contrato con sello SHA-256' : 'Tu rol actual es solo lectura: al enviar la API devolverá HTTP 403'}">
            ${ico(puedeCrear ? 'plus' : 'lock', 15)} ${puedeCrear ? 'Nuevo contrato' : 'Probar creación (RBAC 403)'}
          </button>
        </div>`)}

      <div class="stat-grid stat-grid-3">
        ${statCard('Población total', int(store.estado?.contratos || 5018), `Mostrando ${start + 1}–${Math.min(start + PAGE_SIZE, visibles.length)} de ${visibles.length} recientes`, 'briefcase', 'blue')}
        ${statCard('Alertas de integridad', String(adulterados + huerfanos), `${adulterados} sellos rotos · ${huerfanos} sin proveedor`, 'alert', (adulterados + huerfanos) ? 'warn' : 'good')}
        ${statCard('Sellos adulterados', String(adulterados), 'Discrepancia SHA-256 (bypass directo en BD)', 'fingerprint', adulterados ? 'bad' : 'good')}
      </div>

      <section class="surface detail-panel">
        <div class="detail-header">
          <div>
            <h2>Registro de contratos públicos</h2>
            <p>Sesión activa: <strong>${esc(store.user?.username || 'admin.oti')}</strong> (${esc((store.user?.roles || []).join(', '))}) · Leyenda sello: <strong>Íntegro</strong> (verificado), <strong>Adulterado</strong> (bypass BD), <strong>Histórico</strong> (anterior al sellado).</p>
          </div>
          ${pill(puedeCrear ? 'Escritura RBAC habilitada' : 'Solo lectura · botones en modo prueba 403', puedeCrear ? 'good' : 'blue', true)}
        </div>

        <div class="reading-note">
          ${ico('info', 16)}
          <p><strong>Control RBAC en vivo:</strong> Si cambias al rol <code>operador.mef</code> podrás crear, editar y anular contratos; con <code>admin.oti</code>, <code>auditor.oci</code> o <code>portal.ciudadano</code> los botones con borde punteado permiten comprobar el rechazo <code>HTTP 403</code> registrado en el Eje 04.</p>
        </div>

        <div class="table-tools">
          <label class="search-field">
            ${ico('search', 16)}
            <input type="search" id="crud-q" value="${esc(filtroQ)}" placeholder="Buscar contrato, RUC, proveedor u objeto…" />
          </label>
          <label class="select-field">
            Estado
            <select id="crud-est" aria-label="Filtrar contratos por estado">
              <option value="TODOS" ${estadoFiltro === 'TODOS' ? 'selected' : ''}>Todos</option>
              <option value="ACTIVO" ${estadoFiltro === 'ACTIVO' ? 'selected' : ''}>Activos</option>
              <option value="ANULADO" ${estadoFiltro === 'ANULADO' ? 'selected' : ''}>Anulados</option>
            </select>
          </label>
          <button type="button" class="button" id="btn-crud-buscar">Buscar</button>
        </div>

        <div class="table-scroll">
          <table>
            <thead><tr><th>Contrato / Objeto</th><th>Proveedor / RUC</th><th class="right">Monto (S/)</th><th>Suscripción</th><th>Estado</th><th>Sello SHA-256</th><th>Acciones</th></tr></thead>
            <tbody>
              ${pagina.length ? pagina.map((c) => `<tr class="${c.integridad_sha256 === 'ADULTERADO' ? 'row-alert' : ''}">
                <td><span class="cell-stack"><strong>${esc(c.numero_contrato)} <small>#${c.id_contrato}</small></strong><small>${esc((c.objeto_contratacion || '—').slice(0, 48))}</small></span></td>
                <td><span class="cell-stack"><strong>${c.razon_social ? esc(c.razon_social.slice(0, 32)) : `${pill('HUÉRFANO', 'warn')} Sin proveedor`}</strong><small class="mono">${esc(c.ruc_proveedor || 'SIN RUC')}</small></span></td>
                <td class="num">${fmt(c.monto_adjudicado)}</td>
                <td class="mono">${fchCorta(c.fecha_suscripcion)}</td>
                <td>${pill(c.estado_logico, c.estado_logico === 'ACTIVO' ? 'good' : 'neutral', true)}</td>
                <td>${c.integridad_sha256 === 'INTEGRO' ? pill('Íntegro', 'good') : c.integridad_sha256 === 'ADULTERADO' ? pill('Adulterado', 'bad', true) : pill('Histórico', 'neutral')}</td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="icon-button ${puedeEditar ? '' : 'is-test'}" aria-label="Editar contrato ${esc(c.numero_contrato)}" title="${puedeEditar ? 'Editar monto / objeto' : 'Probar edición (RBAC 403)'}" data-ed="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-monto="${c.monto_adjudicado || 0}" data-obj="${esc(c.objeto_contratacion || '')}">${ico('edit', 15)}</button>
                    <button type="button" class="icon-button ${puedeEliminar ? '' : 'is-test'}" aria-label="Anular lógicamente contrato ${esc(c.numero_contrato)}" title="${puedeEliminar ? 'Anulación lógica (preserva trazabilidad)' : 'Probar anulación (RBAC 403)'}" data-del="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-modo="LOGICO">${ico('ban', 15)}</button>
                    <button type="button" class="icon-button danger ${puedeEliminar ? '' : 'is-test'}" aria-label="Eliminar físicamente contrato ${esc(c.numero_contrato)}" title="${puedeEliminar ? 'DELETE físico (destructivo · bloqueado tras remediar)' : 'Probar DELETE físico (RBAC 403)'}" data-del="${c.id_contrato}" data-num="${esc(c.numero_contrato)}" data-modo="FISICO">${ico('trash', 15)}</button>
                  </div>
                </td>
              </tr>`).join('') : `<tr><td colspan="7" class="table-empty">No se encontraron contratos.</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="pager-bar">
          <span>Mostrando ${visibles.length ? start + 1 : 0}–${Math.min(start + PAGE_SIZE, visibles.length)} de ${visibles.length} contratos consultados (página ${store.crudPage} de ${totalPages})</span>
          <div class="action-row">
            <button type="button" class="button" id="btn-crud-prev" ${store.crudPage <= 1 ? 'disabled' : ''}>← Anterior</button>
            <button type="button" class="button" id="btn-crud-next" ${store.crudPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
          </div>
        </div>
      </section>`;

    $('#btn-crud-buscar', v).onclick = () => { store.crudPage = 1; renderOperacionView(v, ctx, $('#crud-q', v).value.trim(), $('#crud-est', v).value); };
    $('#crud-est', v).onchange = () => { store.crudPage = 1; renderOperacionView(v, ctx, $('#crud-q', v).value.trim(), $('#crud-est', v).value); };
    $('#crud-q', v).onkeydown = (e) => { if (e.key === 'Enter') { store.crudPage = 1; renderOperacionView(v, ctx, $('#crud-q', v).value.trim(), $('#crud-est', v).value); } };
    $('#btn-crud-prev', v).onclick = () => { store.crudPage = Math.max(1, store.crudPage - 1); renderOperacionView(v, ctx, filtroQ, estadoFiltro); };
    $('#btn-crud-next', v).onclick = () => { store.crudPage = Math.min(totalPages, store.crudPage + 1); renderOperacionView(v, ctx, filtroQ, estadoFiltro); };
    $('#btn-nuevo-ct', v).onclick = () => abrirModalNuevo(v, ctx);

    v.onclick = (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { navigate(go.dataset.go); return; }
      const ed = e.target.closest('[data-ed]');
      if (ed) abrirModalEditar(v, ctx, ed.dataset.ed, ed.dataset.num, ed.dataset.monto, ed.dataset.obj);
      const del = e.target.closest('[data-del]');
      if (del) abrirModalEliminar(v, ctx, del.dataset.del, del.dataset.num, del.dataset.modo);
    };
  } catch (e) {
    v.innerHTML = `<div class="surface detail-panel"><p class="form-error">${esc(e.message)}</p></div>`;
  }
}

function abrirModalNuevo(v, ctx) {
  const { crudService, store, refrescarEstado } = ctx;
  const cat = store.catalogosCrud;
  const pr = cat.procesos[0] || { id_proceso: 1, id_entidad: 1, fecha_buena_pro: '2026-06-10' };
  const bp = fchCorta(pr.fecha_buena_pro);
  abrirModal(`
    <div class="detail-header">
      <div><h2>Nuevo contrato público</h2><p>Se guardará en <code>seace_lab.contratos</code> con sello SHA-256 en PostgreSQL.</p></div>
      <button type="button" class="icon-button" aria-label="Cerrar" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    <form id="f-new-ct">
      <div class="form-grid">
        <label>Número de contrato<input name="numero_contrato" required value="CT-2026-${Math.floor(1000 + Math.random() * 8999)}" /></label>
        <label>Proceso de selección
          <select name="id_proceso">${cat.procesos.map((p) => `<option value="${p.id_proceso}" data-ent="${p.id_entidad}" data-bp="${fchCorta(p.fecha_buena_pro)}">${esc(p.numero_proceso)} (BP ${fchCorta(p.fecha_buena_pro)})</option>`).join('')}</select>
        </label>
        <label>Proveedor adjudicado
          <select name="id_proveedor">${cat.proveedores.map((p) => `<option value="${p.id_proveedor}">${esc(p.ruc)} · ${esc(p.razon_social.slice(0, 26))}</option>`).join('')}</select>
        </label>
        <label>Monto adjudicado (S/)<input name="monto_adjudicado" type="number" step="0.01" required value="125000.00" /></label>
        <label>Fecha de suscripción<input name="fecha_suscripcion" type="date" required value="${bp}" /></label>
        <label>Inicio de vigencia<input name="fecha_inicio_vigencia" type="date" required value="${bp}" /></label>
        <label>Fin de vigencia<input name="fecha_fin_vigencia" type="date" required value="2026-12-31" /></label>
        <label class="full-field">Objeto de contratación<textarea name="objeto_contratacion" rows="2" required>Servicio de mantenimiento de infraestructura tecnológica institucional</textarea></label>
      </div>
      <p class="form-error" id="err-new-ct"></p>
      <div class="modal-actions">
        <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
        <button type="submit" class="button button-primary">${ico('fingerprint', 15)} Guardar y sellar SHA-256</button>
      </div>
    </form>`);
  const f = $('#f-new-ct');
  f.id_proceso.onchange = () => {
    const d = f.id_proceso.selectedOptions[0]?.dataset.bp;
    if (d) { f.fecha_suscripcion.value = d; f.fecha_inicio_vigencia.value = d; }
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(f).entries());
    fd.id_proceso = Number(fd.id_proceso);
    fd.id_entidad = Number(f.id_proceso.selectedOptions[0]?.dataset.ent || 1);
    fd.id_proveedor = Number(fd.id_proveedor);
    fd.monto_adjudicado = Number(fd.monto_adjudicado);
    try {
      const r = await crudService.crearContrato(fd);
      cerrarModal(); store.invalidarCaches(); await refrescarEstado();
      toast(`Contrato ${r.contrato.numero_contrato} registrado y sellado con SHA-256`);
      renderOperacionView(v, ctx);
    } catch (err) { $('#err-new-ct').textContent = err.message; }
  };
}

function abrirModalEditar(v, ctx, id, num, monto, obj) {
  const { crudService, store } = ctx;
  abrirModal(`
    <div class="detail-header">
      <div><h2>Editar ${esc(num)}</h2><p>Actualiza datos y recalcula el sello SHA-256 dejando registro antes/después.</p></div>
      <button type="button" class="icon-button" aria-label="Cerrar" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    <form id="f-ed-ct">
      <div class="form-grid">
        <label>Monto adjudicado (S/)<input name="monto_adjudicado" type="number" step="0.01" required value="${esc(monto)}" /></label>
        <label class="full-field">Objeto de contratación<textarea name="objeto_contratacion" rows="3" required>${esc(obj)}</textarea></label>
      </div>
      <p class="form-error" id="err-ed-ct"></p>
      <div class="modal-actions">
        <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
        <button type="submit" class="button button-primary">${ico('fingerprint', 15)} Guardar cambios</button>
      </div>
    </form>`);
  $('#f-ed-ct').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try {
      await crudService.actualizarContrato(id, { monto_adjudicado: Number(fd.monto_adjudicado), objeto_contratacion: fd.objeto_contratacion });
      cerrarModal(); store.invalidarCaches();
      toast(`Contrato ${num} actualizado y resellado`);
      renderOperacionView(v, ctx);
    } catch (err) { $('#err-ed-ct').textContent = err.message; }
  };
}

function abrirModalEliminar(v, ctx, id, num, modo) {
  const { crudService, store, refrescarEstado } = ctx;
  const esFisico = modo === 'FISICO';
  abrirModal(`
    <div class="detail-header">
      <div><h2>${esFisico ? 'Acción destructiva: DELETE físico' : 'Anular lógicamente'} ${esc(num)}</h2>
      <p>${esFisico
        ? 'Esta acción intenta eliminar el registro directamente en PostgreSQL y queda auditada en la bitácora. Tras remediar, el trigger SEACE-CRUD-001 bloqueará la operación.'
        : 'Marca el registro como ANULADO conservando trazabilidad completa y sello SHA-256.'}</p></div>
      <button type="button" class="icon-button" aria-label="Cerrar" onclick="document.getElementById('dlg-generic').close()">${ico('close', 17)}</button>
    </div>
    ${esFisico ? `<div class="form-grid" style="margin-bottom:8px"><label class="full-field">Escribe <code>${esc(num)}</code> para confirmar el intento de borrado físico<input id="inp-conf-del" placeholder="${esc(num)}" autocomplete="off" /></label></div>` : ''}
    <p class="form-error" id="err-del-ct"></p>
    <div class="modal-actions">
      <button type="button" class="button" onclick="document.getElementById('dlg-generic').close()">Cancelar</button>
      <button type="button" class="button button-primary" id="btn-conf-del" ${esFisico ? 'disabled' : ''}>${esFisico ? 'Confirmar DELETE físico' : 'Confirmar anulación'}</button>
    </div>`);
  if (esFisico) {
    $('#inp-conf-del').oninput = (ev) => { $('#btn-conf-del').disabled = ev.target.value.trim() !== num; };
  }
  $('#btn-conf-del').onclick = async () => {
    try {
      const r = await crudService.eliminarContrato(id, modo);
      cerrarModal(); store.invalidarCaches(); await refrescarEstado();
      toast(r.mensaje);
      renderOperacionView(v, ctx);
    } catch (err) { $('#err-del-ct').textContent = err.message; }
  };
}
