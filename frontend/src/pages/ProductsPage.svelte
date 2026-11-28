<script>
  import { onMount } from 'svelte';
  import Button from '../lib/components/Button.svelte';
  import Badge from '../lib/components/Badge.svelte';
  import SearchInput from '../lib/components/SearchInput.svelte';
  import Pagination from '../lib/components/Pagination.svelte';
  import ProductFormModal from '../lib/components/stock/ProductFormModal.svelte';
  import StockAdjustModal from '../lib/components/stock/StockAdjustModal.svelte';
  import ProductDetailModal from '../lib/components/stock/ProductDetailModal.svelte';
  import StockMovementsTab from '../lib/components/stock/StockMovementsTab.svelte';
  import { fetchInventorySummary, fetchProducts, updateProduct } from '../lib/api/products.js';
  import { formatARS, formatInt, formatRelativeDay } from '../lib/utils/format.js';
  import { auth } from '../lib/stores/auth.svelte.js';
  import { toasts } from '../lib/stores/toast.svelte.js';

  let activeTab = $state('inventory'); // 'inventory' | 'movements'

  let summary = $state({
    active_count: 0,
    inactive_count: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
    linked_to_supplier_count: 0,
    categories: [],
  });

  // Filtros inventario
  let q = $state('');
  let filterCategory = $state('');
  let filterStockAlert = $state('all'); // 'all' | 'low_stock' | 'out_of_stock'
  let filterActive = $state('active'); // 'active' | 'inactive' | 'all'
  let filterSource = $state('all'); // 'all' | 'supplier' | 'custom'
  let sortBy = $state('name');
  let page = $state(1);
  const pageSize = 50;

  let products = $state([]);
  let total = $state(0);
  let totalPages = $state(1);
  let loading = $state(false);

  // Edición rápida inline de precio de venta (remarcación en 1 clic)
  let inlinePriceEditId = $state(null);
  let inlinePriceValue = $state('');
  let inlinePriceSaving = $state(false);

  // Modales
  let formModalOpen = $state(false);
  let formModalMode = $state('create');
  let editingProduct = $state(null);

  let adjustModalOpen = $state(false);
  let adjustingProduct = $state(null);

  let detailModalOpen = $state(false);
  let detailProductId = $state(null);

  let listAbort = null;

  onMount(async () => {
    const params = new URLSearchParams(window.location.search);
    const initialSearch = params.get('q');
    const initialTab = params.get('tab');
    if (initialSearch) q = initialSearch;
    if (initialTab === 'movements' && auth.isAdmin) activeTab = 'movements';
    await loadSummary();
  });

  $effect(() => {
    if (activeTab !== 'inventory') return;
    void q;
    void filterCategory;
    void filterStockAlert;
    void filterActive;
    void filterSource;
    void sortBy;
    loadProductsPage(1);
  });

  async function loadSummary() {
    try {
      summary = await fetchInventorySummary();
    } catch (err) {
      toasts.error(err?.message || 'No se pudo obtener el resumen de stock.');
    }
  }

  async function loadProductsPage(targetPage = 1) {
    if (listAbort) listAbort.abort();
    const controller = new AbortController();
    listAbort = controller;
    loading = true;

    const params = {
      page: targetPage,
      page_size: pageSize,
      stock_alert: filterStockAlert,
      sort: sortBy,
    };
    if (q) params.q = q;
    if (filterCategory) params.category = filterCategory;
    if (filterActive === 'active') params.is_active = true;
    else if (filterActive === 'inactive') params.is_active = false;

    if (filterSource === 'supplier') params.has_supplier = true;
    else if (filterSource === 'custom') params.has_supplier = false;

    try {
      const resp = await fetchProducts(params, { signal: controller.signal });
      products = resp.items;
      page = resp.page;
      total = resp.total;
      totalPages = resp.total_pages;
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toasts.error(err?.message || 'Error al consultar el inventario.');
      }
    } finally {
      if (listAbort === controller) {
        loading = false;
      }
    }
  }

  async function refreshAll() {
    await Promise.all([loadSummary(), loadProductsPage(page)]);
  }

  function openCreateModal() {
    formModalMode = 'create';
    editingProduct = null;
    formModalOpen = true;
  }

  function openEditModal(prod, event) {
    event?.stopPropagation();
    formModalMode = 'edit';
    editingProduct = prod;
    formModalOpen = true;
  }

  function openAdjustModal(prod, event) {
    event?.stopPropagation();
    adjustingProduct = prod;
    adjustModalOpen = true;
  }

  function openDetail(productId) {
    detailProductId = productId;
    detailModalOpen = true;
  }

  function startInlinePriceEdit(prod, event) {
    event.stopPropagation();
    if (!auth.isAdmin) return;
    inlinePriceEditId = prod.id;
    inlinePriceValue = String(prod.unit_price);
  }

  function cancelInlinePriceEdit(event) {
    event?.stopPropagation();
    inlinePriceEditId = null;
    inlinePriceValue = '';
  }

  async function saveInlinePriceEdit(prod, event) {
    event?.stopPropagation();
    const nextPrice = Number(inlinePriceValue);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      toasts.warning('Ingresá un precio válido mayor a $0.');
      return;
    }
    inlinePriceSaving = true;
    try {
      const updated = await updateProduct(prod.id, { unit_price: nextPrice });
      products = products.map((item) => (item.id === prod.id ? updated : item));
      inlinePriceEditId = null;
      toasts.success(`Precio actualizado en "${updated.name}": ${formatARS(updated.unit_price)}`);
    } catch (err) {
      toasts.error(err?.message || 'No se pudo actualizar el precio.');
    } finally {
      inlinePriceSaving = false;
    }
  }

  function toggleAlertFilter(mode) {
    activeTab = 'inventory';
    filterActive = 'active';
    filterStockAlert = filterStockAlert === mode ? 'all' : mode;
  }
</script>

<div class="stock-page">
  <section class="header-banner">
    <div>
      <h1>Mi Stock Propio · Inventario del Local</h1>
      <p>Control de existencias físicas, alertas de reposición, precios de venta y auditoría de movimientos.</p>
    </div>
    {#if auth.isAdmin}
      <div class="header-actions">
        <Button variant="primary" onclick={openCreateModal}>
          ➕ Nuevo producto propio
        </Button>
      </div>
    {/if}
  </section>

  <!-- Tarjetas KPI interactivas -->
  <section class="kpi-strip">
    <button
      type="button"
      class="kpi-box"
      class:selected={activeTab === 'inventory' && filterStockAlert === 'all' && filterActive === 'active'}
      onclick={() => {
        activeTab = 'inventory';
        filterActive = 'active';
        filterStockAlert = 'all';
      }}
    >
      <span class="kpi-title">Productos activos</span>
      <strong class="mono-num">{formatInt(summary.active_count)}</strong>
    </button>

    <button
      type="button"
      class="kpi-box kpi-warning"
      class:selected={activeTab === 'inventory' && filterStockAlert === 'low_stock'}
      onclick={() => toggleAlertFilter('low_stock')}
    >
      <span class="kpi-title">⚠ Stock bajo / a reponer</span>
      <strong class="mono-num">{formatInt(summary.low_stock_count)}</strong>
    </button>

    <button
      type="button"
      class="kpi-box kpi-danger"
      class:selected={activeTab === 'inventory' && filterStockAlert === 'out_of_stock'}
      onclick={() => toggleAlertFilter('out_of_stock')}
    >
      <span class="kpi-title">✖ Sin stock (0 u.)</span>
      <strong class="mono-num">{formatInt(summary.out_of_stock_count)}</strong>
    </button>

    <div class="kpi-box kpi-static">
      <span class="kpi-title">Vinculados a proveedor</span>
      <strong class="mono-num">{formatInt(summary.linked_to_supplier_count)}</strong>
    </div>
  </section>

  <!-- Pestañas -->
  <div class="tabs-bar" role="tablist">
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'inventory'}
      class:active={activeTab === 'inventory'}
      onclick={() => (activeTab = 'inventory')}
    >
      Inventario ({formatInt(summary.active_count)})
    </button>
    {#if auth.isAdmin}
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'movements'}
        class:active={activeTab === 'movements'}
        onclick={() => (activeTab = 'movements')}
      >
        Historial de Movimientos
      </button>
    {/if}
  </div>

  {#if activeTab === 'inventory'}
    <section class="filters-card">
      <div class="filters-row">
        <SearchInput
          bind:value={q}
          placeholder="Buscar o escanear por código de barras, SKU o nombre..."
          onSearch={(val) => (q = val)}
        />

        <label class="flt">
          <span>Categoría:</span>
          <select bind:value={filterCategory}>
            <option value="">Todas</option>
            {#each summary.categories as cat (cat.category)}
              <option value={cat.category}>{cat.category} ({formatInt(cat.count)})</option>
            {/each}
          </select>
        </label>

        <label class="flt">
          <span>Alerta:</span>
          <select bind:value={filterStockAlert}>
            <option value="all">Todo el stock</option>
            <option value="low_stock">⚠ Stock bajo (≤ mín.)</option>
            <option value="out_of_stock">✖ Sin stock (0)</option>
          </select>
        </label>

        <label class="flt">
          <span>Ordenar:</span>
          <select bind:value={sortBy}>
            <option value="name">Nombre (A–Z)</option>
            <option value="sku">Código SKU</option>
            <option value="stock">Menor stock primero</option>
            <option value="-stock">Mayor stock primero</option>
            <option value="unit_price">Menor precio</option>
            <option value="-unit_price">Mayor precio</option>
            <option value="-updated_at">Actualizados recient.</option>
          </select>
        </label>
      </div>

      <div class="filters-row sub-row">
        <label class="flt">
          <span>Origen:</span>
          <select bind:value={filterSource}>
            <option value="all">Todos</option>
            <option value="supplier">Cargados de proveedor</option>
            <option value="custom">Propios manuales</option>
          </select>
        </label>

        {#if auth.isAdmin}
          <label class="flt">
            <span>Estado:</span>
            <select bind:value={filterActive}>
              <option value="active">Activos</option>
              <option value="inactive">Dados de baja ({formatInt(summary.inactive_count)})</option>
              <option value="all">Todos</option>
            </select>
          </label>
        {/if}
      </div>
    </section>

    {#if loading}
      <div class="state-box">Consultando stock del local...</div>
    {:else if products.length === 0}
      <div class="state-box">No se encontraron productos en tu stock para los filtros seleccionados.</div>
    {:else}
      <div class="lc-table-wrap">
        <table class="lc-table">
          <thead>
            <tr>
              <th>SKU / Código</th>
              <th>Producto</th>
              <th>Categoría</th>
              <th class="align-right">Stock actual</th>
              <th class="align-right">Ref. Proveedor</th>
              <th class="align-right">Mi Precio Venta</th>
              {#if auth.isAdmin}
                <th class="align-right">Acciones</th>
              {/if}
            </tr>
          </thead>
          <tbody>
            {#each products as prod (prod.id)}
              <tr class="prod-row" onclick={() => openDetail(prod.id)}>
                <td class="mono-num">
                  <div><strong>{prod.sku}</strong></div>
                  {#if prod.barcode}
                    <small class="muted">{prod.barcode}</small>
                  {/if}
                </td>
                <td>
                  <div class="prod-name">{prod.name}</div>
                  {#if !prod.is_active}
                    <Badge variant="neutral">Dado de baja</Badge>
                  {/if}
                </td>
                <td>
                  <Badge variant="kraft">{prod.category}</Badge>
                </td>
                <td class="align-right mono-num">
                  <div class="stock-cell">
                    {#if prod.stock_status === 'out_of_stock'}
                      <Badge variant="danger">0 u. · Sin stock</Badge>
                    {:else if prod.stock_status === 'low_stock'}
                      <Badge variant="warning">{formatInt(prod.stock)} u. (mín. {formatInt(prod.min_stock)})</Badge>
                    {:else}
                      <Badge variant="brand">{formatInt(prod.stock)} u.</Badge>
                    {/if}
                  </div>
                </td>
                <td class="align-right mono-num">
                  {#if prod.supplier_cost}
                    <div title="Costo $ C/IVA y Utilidad Unidad en lista del proveedor">
                      {formatARS(prod.supplier_cost.price_unit_with_utility)}
                    </div>
                    <small class="muted">
                      valid. {formatRelativeDay(prod.supplier_cost.last_verified_at)}
                    </small>
                  {:else}
                    <span class="muted">—</span>
                  {/if}
                </td>
                <td class="align-right mono-num" onclick={(e) => e.stopPropagation()}>
                  {#if inlinePriceEditId === prod.id}
                    <div class="inline-price-box">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        class="inline-price-input mono-num"
                        bind:value={inlinePriceValue}
                        onkeydown={(e) => {
                          if (e.key === 'Enter') saveInlinePriceEdit(prod, e);
                          if (e.key === 'Escape') cancelInlinePriceEdit(e);
                        }}
                      />
                      <button
                        type="button"
                        class="inline-ok"
                        disabled={inlinePriceSaving}
                        onclick={(e) => saveInlinePriceEdit(prod, e)}
                        title="Guardar precio"
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        class="inline-cancel"
                        onclick={cancelInlinePriceEdit}
                        title="Cancelar"
                      >
                        ✕
                      </button>
                    </div>
                  {:else}
                    <button
                      type="button"
                      class="price-display"
                      class:editable={auth.isAdmin}
                      onclick={(e) => startInlinePriceEdit(prod, e)}
                      title={auth.isAdmin ? 'Clic para remarcar precio rápido' : undefined}
                    >
                      <strong>{formatARS(prod.unit_price)}</strong>
                      {#if auth.isAdmin}
                        <span class="edit-pencil">✎</span>
                      {/if}
                    </button>
                  {/if}
                </td>
                {#if auth.isAdmin}
                  <td class="align-right" onclick={(e) => e.stopPropagation()}>
                    <div class="row-btns">
                      <Button variant="secondary" size="sm" onclick={(e) => openAdjustModal(prod, e)}>
                        ± Stock
                      </Button>
                      <Button variant="ghost" size="sm" onclick={(e) => openEditModal(prod, e)}>
                        Editar
                      </Button>
                    </div>
                  </td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <Pagination {page} {pageSize} {total} {totalPages} onPageChange={(p) => loadProductsPage(p)} />
    {/if}
  {:else}
    <StockMovementsTab onOpenProduct={(pid) => openDetail(pid)} />
  {/if}
</div>

<ProductFormModal
  bind:open={formModalOpen}
  mode={formModalMode}
  product={editingProduct}
  existingCategories={summary.categories.map((c) => c.category)}
  onSaved={refreshAll}
/>

<StockAdjustModal
  bind:open={adjustModalOpen}
  product={adjustingProduct}
  onAdjusted={refreshAll}
/>

<ProductDetailModal
  bind:open={detailModalOpen}
  productId={detailProductId}
  onEdit={(prod) => openEditModal(prod)}
  onAdjustStock={(prod) => openAdjustModal(prod)}
  onDeactivated={refreshAll}
/>

<style>
  .stock-page {
    display: grid;
    gap: 0.95rem;
  }

  .header-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.2rem;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-left: 4px solid var(--color-brand-primary);
    border-radius: var(--radius-md);
  }

  .header-banner h1 {
    margin: 0 0 0.25rem;
    font-size: 1.2rem;
  }

  .header-banner p {
    margin: 0;
    font-size: 0.88rem;
    color: var(--color-text-secondary);
  }

  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.65rem;
  }

  .kpi-box {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.2rem;
    padding: 0.75rem 0.95rem;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    cursor: pointer;
    text-align: left;
  }

  .kpi-box.kpi-static {
    cursor: default;
  }

  .kpi-box.selected {
    outline: 2px solid var(--color-accent-blue);
  }

  .kpi-title {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .kpi-box strong {
    font-size: 1.3rem;
  }

  .kpi-warning strong {
    color: var(--color-warning-text);
  }

  .kpi-danger strong {
    color: var(--color-danger-text);
  }

  .tabs-bar {
    display: flex;
    gap: 0.35rem;
    border-bottom: 2px solid var(--color-border);
  }

  .tabs-bar button {
    border: 1px solid transparent;
    border-bottom: none;
    background: transparent;
    padding: 0.6rem 1.05rem;
    font-weight: 700;
    font-size: 0.94rem;
    color: var(--color-text-secondary);
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
    cursor: pointer;
  }

  .tabs-bar button.active {
    background: var(--color-surface);
    color: var(--color-brand-primary);
    border-color: var(--color-border);
    margin-bottom: -2px;
    border-bottom: 2px solid var(--color-surface);
  }

  .filters-card {
    display: grid;
    gap: 0.6rem;
    padding: 0.8rem 0.9rem;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .filters-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
  }

  .sub-row {
    padding-top: 0.45rem;
    border-top: 1px solid var(--color-border-subtle);
  }

  .flt {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .flt select {
    padding: 0.4rem 0.55rem;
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

  .prod-row {
    cursor: pointer;
  }

  .prod-name {
    font-weight: 600;
    margin-bottom: 0.15rem;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: 0.76rem;
  }

  .stock-cell {
    display: inline-flex;
    justify-content: flex-end;
  }

  .price-display {
    border: none;
    background: transparent;
    color: var(--color-brand-soft-text);
    padding: 0.25rem 0.4rem;
    border-radius: var(--radius-sm);
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.94rem;
  }

  .price-display.editable {
    cursor: pointer;
  }

  .price-display.editable:hover {
    background: var(--color-brand-soft-bg);
  }

  .edit-pencil {
    font-size: 0.76rem;
    opacity: 0.65;
  }

  .inline-price-box {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .inline-price-input {
    width: 96px;
    padding: 0.26rem 0.4rem;
    text-align: right;
    border: 1px solid var(--color-accent-blue);
    border-radius: var(--radius-sm);
  }

  .inline-ok,
  .inline-cancel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    padding: 0.24rem 0.45rem;
    cursor: pointer;
    font-size: 0.8rem;
  }

  .inline-ok {
    background: var(--color-brand-primary);
    border-color: var(--color-brand-primary);
    color: #ffffff;
  }

  .inline-cancel {
    background: var(--color-surface);
    color: var(--color-text-secondary);
  }

  .row-btns {
    display: inline-flex;
    gap: 0.35rem;
  }

  @media (max-width: 820px) {
    .kpi-strip {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
