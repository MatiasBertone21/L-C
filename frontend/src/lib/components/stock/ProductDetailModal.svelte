<script>
  import Modal from '../Modal.svelte';
  import Button from '../Button.svelte';
  import Badge from '../Badge.svelte';
  import { deleteProduct, fetchProductDetail } from '../../api/products.js';
  import { formatARS, formatDateTime, formatInt } from '../../utils/format.js';
  import { auth } from '../../stores/auth.svelte.js';
  import { toasts } from '../../stores/toast.svelte.js';

  let {
    open = $bindable(false),
    productId = null,
    onEdit = undefined,
    onAdjustStock = undefined,
    onDeactivated = undefined,
  } = $props();

  let detail = $state(null);
  let loading = $state(false);
  let confirmDelete = $state(false);
  let deleting = $state(false);

  const REASON_LABELS = {
    initial_stock: 'Stock inicial',
    restock: 'Reposición',
    manual_adjustment: 'Ajuste manual',
    damaged: 'Merma / Daño',
    return: 'Devolución',
    sale: 'Venta mostrador',
  };

  $effect(() => {
    if (open && productId) {
      confirmDelete = false;
      loadDetail(productId);
    } else if (!open) {
      detail = null;
      confirmDelete = false;
    }
  });

  async function loadDetail(id) {
    loading = true;
    try {
      detail = await fetchProductDetail(id);
    } catch (err) {
      toasts.error(err?.message || 'No se pudo cargar la ficha del producto.');
      open = false;
    } finally {
      loading = false;
    }
  }

  async function handleDeactivate() {
    if (!detail) return;
    deleting = true;
    try {
      await deleteProduct(detail.id);
      toasts.success(`Producto "${detail.name}" dado de baja.`);
      open = false;
      onDeactivated?.();
    } catch (err) {
      toasts.error(err?.message || 'No se pudo dar de baja el producto.');
    } finally {
      deleting = false;
    }
  }
</script>

<Modal
  bind:open
  title={detail ? `Ficha de stock · ${detail.sku}` : 'Ficha de producto'}
  maxWidth="760px"
>
  {#if loading || !detail}
    <p class="muted-msg">Cargando datos del producto...</p>
  {:else}
    <div class="detail-wrap">
      {#if confirmDelete}
        <div class="confirm-box" role="alert">
          <strong>¿Dar de baja "{detail.name}"?</strong>
          <p>El producto dejará de aparecer en el listado activo, conservando todo su historial de movimientos.</p>
          <div class="confirm-actions">
            <Button variant="secondary" size="sm" onclick={() => (confirmDelete = false)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="danger" size="sm" onclick={handleDeactivate} disabled={deleting}>
              {deleting ? 'Procesando...' : 'Confirmar baja'}
            </Button>
          </div>
        </div>
      {/if}

      <div class="head-row">
        <div>
          <h3>{detail.name}</h3>
          <p class="sub-line">
            SKU: <strong class="mono-num">{detail.sku}</strong>
            {#if detail.barcode}
              · Código de barras: <strong class="mono-num">{detail.barcode}</strong>
            {/if}
          </p>
        </div>
        <div class="badges">
          <Badge variant="kraft">{detail.category}</Badge>
          {#if !detail.is_active}
            <Badge variant="neutral">Inactivo</Badge>
          {:else if detail.stock_status === 'out_of_stock'}
            <Badge variant="danger">Sin stock (0)</Badge>
          {:else if detail.stock_status === 'low_stock'}
            <Badge variant="warning">Stock bajo</Badge>
          {:else}
            <Badge variant="brand">Stock disponible</Badge>
          {/if}
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-box primary">
          <span>Precio de venta local</span>
          <strong class="mono-num">{formatARS(detail.unit_price)}</strong>
        </div>
        <div class="stat-box">
          <span>Stock físico actual</span>
          <strong class="mono-num">{formatInt(detail.stock)} u.</strong>
        </div>
        <div class="stat-box">
          <span>Stock mínimo alerta</span>
          <strong class="mono-num">{formatInt(detail.min_stock)} u.</strong>
        </div>
      </div>

      {#if detail.supplier_cost}
        <div class="supplier-card">
          <div>
            <strong>Referencia vigente del proveedor (#{detail.supplier_cost.code})</strong>
            <p>
              $ C/IVA Paquete ({formatInt(detail.supplier_cost.units_per_package)} u.):
              <strong class="mono-num">{formatARS(detail.supplier_cost.price_with_vat)}</strong> ·
              $ C/IVA+Util. Unidad:
              <strong class="mono-num">{formatARS(detail.supplier_cost.price_unit_with_utility)}</strong> ·
              Validado: <strong>{formatDateTime(detail.supplier_cost.last_verified_at)}</strong>
            </p>
          </div>
          {#if !detail.supplier_cost.in_latest_list}
            <Badge variant="danger">Discontinuado en proveedor</Badge>
          {/if}
        </div>
      {/if}

      {#if detail.description}
        <p class="notes-line">Notas: {detail.description}</p>
      {/if}

      <div class="movements-block">
        <h4>Últimos movimientos de stock</h4>
        {#if detail.recent_movements.length === 0}
          <p class="muted-msg">Sin movimientos registrados.</p>
        {:else}
          <div class="lc-table-wrap">
            <table class="lc-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Motivo</th>
                  <th class="align-right">Variación</th>
                  <th class="align-right">Saldo</th>
                  <th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                {#each detail.recent_movements as mov (mov.id)}
                  <tr>
                    <td class="mono-num">{formatDateTime(mov.created_at)}</td>
                    <td>
                      {#if mov.type === 'in'}
                        <Badge variant="brand">+ Ingreso</Badge>
                      {:else if mov.type === 'out'}
                        <Badge variant="danger">− Egreso</Badge>
                      {:else}
                        <Badge variant="info">Ajuste</Badge>
                      {/if}
                    </td>
                    <td>
                      <div>{REASON_LABELS[mov.reason] || mov.reason}</div>
                      {#if mov.notes}
                        <small class="note-sub">{mov.notes}</small>
                      {/if}
                    </td>
                    <td class="align-right mono-num">
                      <strong>{mov.quantity_delta > 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}</strong>
                    </td>
                    <td class="align-right mono-num">
                      {formatInt(mov.previous_stock)} → <strong>{formatInt(mov.new_stock)}</strong>
                    </td>
                    <td><small class="note-sub">{mov.user_email || '—'}</small></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)}>Cerrar</Button>
    {#if auth.isAdmin && detail}
      {#if detail.is_active && !confirmDelete}
        <Button variant="ghost" onclick={() => (confirmDelete = true)}>Dar de baja</Button>
      {/if}
      <Button
        variant="secondary"
        onclick={() => {
          const snap = detail;
          open = false;
          onEdit?.(snap);
        }}
      >
        ✎ Editar precio / datos
      </Button>
      <Button
        variant="primary"
        onclick={() => {
          const snap = detail;
          open = false;
          onAdjustStock?.(snap);
        }}
      >
        ± Ajustar stock
      </Button>
    {/if}
  {/snippet}
</Modal>

<style>
  .muted-msg {
    color: var(--color-text-secondary);
    font-size: 0.9rem;
  }

  .detail-wrap {
    display: grid;
    gap: 1rem;
  }

  .confirm-box {
    padding: 0.85rem 1rem;
    border-radius: var(--radius-md);
    background: var(--color-danger-bg);
    border: 1px solid var(--color-danger-border);
    color: var(--color-danger-text);
  }

  .confirm-box p {
    margin: 0.3rem 0 0.7rem;
    font-size: 0.86rem;
  }

  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .head-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .head-row h3 {
    margin: 0 0 0.25rem;
    font-size: 1.1rem;
  }

  .sub-line {
    margin: 0;
    font-size: 0.84rem;
    color: var(--color-text-secondary);
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.65rem;
  }

  .stat-box {
    padding: 0.7rem 0.85rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--color-border-subtle);
    background: var(--color-surface-muted);
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .stat-box.primary {
    background: var(--color-brand-soft-bg);
    border-color: #b7e2ce;
  }

  .stat-box span {
    font-size: 0.78rem;
    color: var(--color-text-secondary);
  }

  .stat-box strong {
    font-size: 1.12rem;
  }

  .supplier-card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.75rem 0.9rem;
    border-radius: var(--radius-sm);
    background: var(--color-inventory-kraft-bg);
    border: 1px solid var(--color-inventory-cardboard);
    color: var(--color-inventory-text);
    font-size: 0.85rem;
  }

  .supplier-card p {
    margin: 0.25rem 0 0;
  }

  .notes-line {
    margin: 0;
    font-size: 0.86rem;
    color: var(--color-text-secondary);
  }

  .movements-block h4 {
    margin: 0 0 0.5rem;
    font-size: 0.95rem;
  }

  .note-sub {
    color: var(--color-text-muted);
    font-size: 0.76rem;
  }

  @media (max-width: 600px) {
    .stats-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
