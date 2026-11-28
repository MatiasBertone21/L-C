<script>
  import Modal from '../Modal.svelte';
  import Button from '../Button.svelte';
  import Badge from '../Badge.svelte';
  import { createProduct, updateProduct } from '../../api/products.js';
  import { formatARS } from '../../utils/format.js';
  import { toasts } from '../../stores/toast.svelte.js';

  let {
    open = $bindable(false),
    mode = 'create', // 'create' | 'edit'
    product = null,
    existingCategories = [],
    onSaved = undefined,
  } = $props();

  let sku = $state('');
  let barcode = $state('');
  let name = $state('');
  let description = $state('');
  let category = $state('Librería');
  let unitPrice = $state('');
  let initialStock = $state(0);
  let minStock = $state(5);
  let isActive = $state(true);
  let saving = $state(false);
  let errorMsg = $state('');

  $effect(() => {
    if (!open) return;
    errorMsg = '';
    if (mode === 'edit' && product) {
      sku = product.sku || '';
      barcode = product.barcode || '';
      name = product.name || '';
      description = product.description || '';
      category = product.category || 'Librería';
      unitPrice = product.unit_price ?? '';
      minStock = product.min_stock ?? 0;
      isActive = Boolean(product.is_active);
    } else {
      sku = '';
      barcode = '';
      name = '';
      description = '';
      category = 'Librería';
      unitPrice = '';
      initialStock = 0;
      minStock = 5;
      isActive = true;
    }
  });

  async function handleSubmit(event) {
    event.preventDefault();
    errorMsg = '';

    const numericPrice = Number(unitPrice);
    if (!sku.trim() || !name.trim()) {
      errorMsg = 'El código SKU y el nombre del producto son obligatorios.';
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      errorMsg = 'Ingresá un precio de venta mayor a $0.';
      return;
    }

    saving = true;
    try {
      let saved;
      if (mode === 'edit' && product) {
        saved = await updateProduct(product.id, {
          sku: sku.trim(),
          barcode: barcode.trim() || null,
          name: name.trim(),
          description: description.trim(),
          category: category.trim() || 'Librería',
          unit_price: numericPrice,
          min_stock: Math.max(0, Math.trunc(Number(minStock) || 0)),
          is_active: isActive,
        });
        toasts.success(`Producto "${saved.name}" actualizado.`);
      } else {
        saved = await createProduct({
          sku: sku.trim(),
          barcode: barcode.trim() || null,
          name: name.trim(),
          description: description.trim(),
          category: category.trim() || 'Librería',
          unit_price: numericPrice,
          stock: Math.max(0, Math.trunc(Number(initialStock) || 0)),
          min_stock: Math.max(0, Math.trunc(Number(minStock) || 0)),
          is_active: true,
        });
        toasts.success(`Producto "${saved.name}" creado en tu stock.`);
      }
      open = false;
      onSaved?.(saved);
    } catch (err) {
      errorMsg = err?.message || 'No se pudo guardar el producto.';
    } finally {
      saving = false;
    }
  }
</script>

<Modal
  bind:open
  title={mode === 'edit' ? `Editar producto · ${product?.sku || ''}` : 'Nuevo producto propio'}
  maxWidth="620px"
>
  <form id="product-form" class="prod-form" onsubmit={handleSubmit}>
    {#if mode === 'edit' && product?.supplier_cost}
      <div class="supplier-ref-banner">
        <div>
          <Badge variant="kraft">Vinculado a proveedor #{product.supplier_cost.code}</Badge>
          <span>
            $ C/IVA Paq.: <strong class="mono-num">{formatARS(product.supplier_cost.price_with_vat)}</strong> ·
            $ C/IVA+Util. Unid.: <strong class="mono-num">{formatARS(product.supplier_cost.price_unit_with_utility)}</strong>
          </span>
        </div>
      </div>
    {/if}

    {#if errorMsg}
      <div class="form-error" role="alert">{errorMsg}</div>
    {/if}

    <div class="row-2col">
      <label class="field">
        <span>Código SKU *</span>
        <input type="text" bind:value={sku} maxlength="64" placeholder="LIB-CUA-010" required />
      </label>

      <label class="field">
        <span>Código de barras (EAN / lector)</span>
        <input type="text" bind:value={barcode} maxlength="64" placeholder="7791234567890" />
      </label>
    </div>

    <label class="field">
      <span>Nombre del producto *</span>
      <input type="text" bind:value={name} maxlength="200" placeholder="Cuaderno Tapa Dura A4 Rayado 84h" required />
    </label>

    <div class="row-2col">
      <label class="field">
        <span>Categoría</span>
        <input
          type="text"
          list="lc-categories-datalist"
          bind:value={category}
          maxlength="100"
          placeholder="Librería"
        />
        <datalist id="lc-categories-datalist">
          {#each existingCategories as cat (cat)}
            <option value={cat}></option>
          {/each}
        </datalist>
      </label>

      <label class="field">
        <span>Precio de venta al público ($) *</span>
        <input
          type="number"
          min="0.01"
          step="0.01"
          class="mono-num"
          bind:value={unitPrice}
          placeholder="0.00"
          required
        />
      </label>
    </div>

    <div class="row-2col">
      {#if mode === 'create'}
        <label class="field">
          <span>Stock inicial (unidades)</span>
          <input type="number" min="0" step="1" class="mono-num" bind:value={initialStock} />
        </label>
      {:else}
        <div class="readonly-stock">
          <span>Stock físico actual</span>
          <strong class="mono-num">{product?.stock ?? 0} u.</strong>
          <small>Para sumar o descontar unidades usá "Ajustar stock".</small>
        </div>
      {/if}

      <label class="field">
        <span>Alerta de stock mínimo</span>
        <input type="number" min="0" step="1" class="mono-num" bind:value={minStock} />
      </label>
    </div>

    <label class="field">
      <span>Notas / Descripción interna</span>
      <input type="text" bind:value={description} maxlength="500" placeholder="Opcional (marca, presentación, ubicación...)" />
    </label>

    {#if mode === 'edit'}
      <label class="active-check">
        <input type="checkbox" bind:checked={isActive} />
        <span>Producto activo para la venta</span>
      </label>
    {/if}
  </form>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)} disabled={saving}>Cancelar</Button>
    <Button type="submit" variant="primary" disabled={saving} onclick={handleSubmit}>
      {saving ? 'Guardando...' : mode === 'edit' ? 'Guardar cambios' : 'Crear producto'}
    </Button>
  {/snippet}
</Modal>

<style>
  .prod-form {
    display: grid;
    gap: 0.9rem;
  }

  .supplier-ref-banner {
    padding: 0.65rem 0.8rem;
    border-radius: var(--radius-sm);
    background: var(--color-inventory-kraft-bg);
    border: 1px solid var(--color-inventory-cardboard);
    color: var(--color-inventory-text);
    font-size: 0.84rem;
  }

  .supplier-ref-banner div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .form-error {
    padding: 0.65rem 0.8rem;
    border-radius: var(--radius-sm);
    background: var(--color-danger-bg);
    border: 1px solid var(--color-danger-border);
    color: var(--color-danger-text);
    font-size: 0.86rem;
  }

  .row-2col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  .field {
    display: grid;
    gap: 0.32rem;
  }

  .field span {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .field input {
    padding: 0.48rem 0.65rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
  }

  .readonly-stock {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.5rem 0.7rem;
    background: var(--color-surface-muted);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
  }

  .readonly-stock span {
    font-size: 0.78rem;
    color: var(--color-text-secondary);
    font-weight: 600;
  }

  .readonly-stock strong {
    font-size: 1.05rem;
  }

  .readonly-stock small {
    font-size: 0.74rem;
    color: var(--color-text-muted);
  }

  .active-check {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }

  @media (max-width: 560px) {
    .row-2col {
      grid-template-columns: 1fr;
    }
  }
</style>
