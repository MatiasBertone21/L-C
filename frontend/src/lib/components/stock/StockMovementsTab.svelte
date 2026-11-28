<script>
  import Badge from '../Badge.svelte';
  import SearchInput from '../SearchInput.svelte';
  import Pagination from '../Pagination.svelte';
  import { fetchStockMovements } from '../../api/products.js';
  import { formatDateTime, formatInt } from '../../utils/format.js';
  import { toasts } from '../../stores/toast.svelte.js';

  let { onOpenProduct = undefined } = $props();

  let q = $state('');
  let filterType = $state('');
  let filterReason = $state('');
  let dateFrom = $state('');
  let dateTo = $state('');
  let page = $state(1);
  const pageSize = 50;

  let items = $state([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(false);

  let activeAbort = null;

  const REASON_LABELS = {
    initial_stock: 'Stock inicial',
    restock: 'Reposición',
    manual_adjustment: 'Ajuste manual',
    damaged: 'Merma / Daño',
    return: 'Devolución',
    sale: 'Venta mostrador',
  };

  $effect(() => {
    void q;
    void filterType;
    void filterReason;
    void dateFrom;
    void dateTo;
    loadMovements(1);
  });

  async function loadMovements(targetPage = 1) {
    if (dateFrom && dateTo && dateFrom > dateTo) return;
    if (activeAbort) activeAbort.abort();
    const controller = new AbortController();
    activeAbort = controller;
    loading = true;

    const params = {
      page: targetPage,
      page_size: pageSize,
    };
    if (q) params.q = q;
    if (filterType) params.type = filterType;
    if (filterReason) params.reason = filterReason;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;

    try {
      const resp = await fetchStockMovements(params, { signal: controller.signal });
      items = resp.items;
      page = resp.page;
      total = resp.total;
      totalPages = resp.total_pages;
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toasts.error(err?.message || 'No se pudo consultar el historial de movimientos.');
      }
    } finally {
      if (activeAbort === controller) {
        loading = false;
      }
    }
  }
</script>

<div class="mov-tab">
  <section class="mov-filters">
    <SearchInput
      placeholder="Filtrar por SKU, código de barras o nombre de producto..."
      onSearch={(val) => (q = val)}
    />

    <label class="flt">
      <span>Tipo:</span>
      <select bind:value={filterType}>
        <option value="">Todos</option>
        <option value="in">+ Ingresos</option>
        <option value="out">− Egresos</option>
        <option value="adjustment">Ajustes de conteo</option>
      </select>
    </label>

    <label class="flt">
      <span>Motivo:</span>
      <select bind:value={filterReason}>
        <option value="">Todos</option>
        <option value="initial_stock">Stock inicial</option>
        <option value="restock">Reposición</option>
        <option value="manual_adjustment">Ajuste manual</option>
        <option value="damaged">Merma / Daño</option>
        <option value="return">Devolución</option>
        <option value="sale">Venta mostrador</option>
      </select>
    </label>

    <label class="flt">
      <span>Desde:</span>
      <input type="date" bind:value={dateFrom} />
    </label>

    <label class="flt">
      <span>Hasta:</span>
      <input type="date" bind:value={dateTo} />
    </label>
  </section>

  {#if loading}
    <div class="state-box">Cargando auditoría de movimientos...</div>
  {:else if items.length === 0}
    <div class="state-box">No se registran movimientos de stock para los filtros seleccionados.</div>
  {:else}
    <div class="lc-table-wrap">
      <table class="lc-table">
        <thead>
          <tr>
            <th>Fecha y hora</th>
            <th>SKU</th>
            <th>Producto</th>
            <th>Tipo</th>
            <th>Motivo / Notas</th>
            <th class="align-right">Delta</th>
            <th class="align-right">Anterior → Nuevo</th>
            <th>Usuario</th>
          </tr>
        </thead>
        <tbody>
          {#each items as mov (mov.id)}
            <tr class="mov-row" onclick={() => onOpenProduct?.(mov.product_id)}>
              <td class="mono-num">{formatDateTime(mov.created_at)}</td>
              <td class="mono-num"><strong>{mov.product_sku || '—'}</strong></td>
              <td>{mov.product_name || mov.product_id}</td>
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
                  <small class="muted">{mov.notes}</small>
                {/if}
              </td>
              <td
                class="align-right mono-num"
                class:pos={mov.quantity_delta > 0}
                class:neg={mov.quantity_delta < 0}
              >
                <strong>{mov.quantity_delta > 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}</strong>
              </td>
              <td class="align-right mono-num">
                {formatInt(mov.previous_stock)} → <strong>{formatInt(mov.new_stock)}</strong>
              </td>
              <td><small class="muted">{mov.user_email || '—'}</small></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <Pagination {page} {pageSize} {total} {totalPages} onPageChange={(p) => loadMovements(p)} />
  {/if}
</div>

<style>
  .mov-tab {
    display: grid;
    gap: 0.9rem;
  }

  .mov-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
    padding: 0.8rem 0.9rem;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .flt {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .flt select,
  .flt input {
    padding: 0.42rem 0.55rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
  }

  .state-box {
    padding: 2.2rem 1rem;
    text-align: center;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text-secondary);
  }

  .mov-row {
    cursor: pointer;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: 0.76rem;
  }

  .pos {
    color: var(--color-brand-primary);
  }

  .neg {
    color: var(--color-danger-text);
  }
</style>
