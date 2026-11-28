<script>
  import Modal from '../Modal.svelte';
  import Button from '../Button.svelte';
  import Badge from '../Badge.svelte';
  import { adjustProductStock } from '../../api/products.js';
  import { formatInt } from '../../utils/format.js';
  import { toasts } from '../../stores/toast.svelte.js';

  let {
    open = $bindable(false),
    product = null,
    onAdjusted = undefined,
  } = $props();

  let movType = $state('in'); // 'in' | 'out' | 'adjustment'
  let quantity = $state(1);
  let newStock = $state(0);
  let reason = $state('restock');
  let notes = $state('');
  let saving = $state(false);
  let errorMsg = $state('');

  $effect(() => {
    if (open && product) {
      movType = 'in';
      quantity = 1;
      newStock = product.stock ?? 0;
      reason = 'restock';
      notes = '';
      errorMsg = '';
    }
  });

  function selectType(nextType) {
    movType = nextType;
    errorMsg = '';
    if (nextType === 'in') {
      reason = 'restock';
    } else if (nextType === 'out') {
      reason = 'damaged';
    } else {
      reason = 'manual_adjustment';
      newStock = product?.stock ?? 0;
    }
  }

  let previewStock = $derived.by(() => {
    const current = product?.stock ?? 0;
    if (movType === 'in') return current + Math.max(0, Math.trunc(Number(quantity) || 0));
    if (movType === 'out') return current - Math.max(0, Math.trunc(Number(quantity) || 0));
    return Math.max(0, Math.trunc(Number(newStock) || 0));
  });

  async function handleConfirm() {
    if (!product) return;
    errorMsg = '';

    const payload = {
      type: movType,
      reason,
      notes: notes.trim() || null,
    };

    if (movType === 'in' || movType === 'out') {
      const qty = Math.trunc(Number(quantity) || 0);
      if (qty < 1) {
        errorMsg = 'Ingresá una cantidad mayor o igual a 1.';
        return;
      }
      if (movType === 'out' && qty > product.stock) {
        errorMsg = `No podés descontar ${qty} u. porque el stock actual es ${product.stock} u.`;
        return;
      }
      payload.quantity = qty;
    } else {
      const target = Math.trunc(Number(newStock));
      if (!Number.isFinite(target) || target < 0) {
        errorMsg = 'El conteo físico final no puede ser negativo.';
        return;
      }
      payload.new_stock = target;
    }

    saving = true;
    try {
      const updated = await adjustProductStock(product.id, payload);
      toasts.success(
        `Stock actualizado en "${updated.name}": ahora hay ${formatInt(updated.stock)} u.`
      );
      open = false;
      onAdjusted?.(updated);
    } catch (err) {
      errorMsg = err?.message || 'No se pudo registrar el movimiento de stock.';
    } finally {
      saving = false;
    }
  }
</script>

<Modal
  bind:open
  title={product ? `Movimiento de stock · ${product.sku}` : 'Movimiento de stock'}
  maxWidth="540px"
>
  {#if product}
    <div class="adj-body">
      <div class="prod-header">
        <div>
          <strong>{product.name}</strong>
          <div class="prod-sub">
            Stock actual: <strong class="mono-num">{formatInt(product.stock)} u.</strong> ·
            Mínimo: <span class="mono-num">{formatInt(product.min_stock)} u.</span>
          </div>
        </div>
        <Badge
          variant={product.stock_status === 'out_of_stock'
            ? 'danger'
            : product.stock_status === 'low_stock'
              ? 'warning'
              : 'brand'}
        >
          {product.stock_status === 'out_of_stock'
            ? 'Sin stock'
            : product.stock_status === 'low_stock'
              ? 'Stock bajo'
              : 'Stock OK'}
        </Badge>
      </div>

      {#if errorMsg}
        <div class="adj-error" role="alert">{errorMsg}</div>
      {/if}

      <div class="mode-selector" role="group" aria-label="Tipo de movimiento">
        <button
          type="button"
          class:active={movType === 'in'}
          onclick={() => selectType('in')}
        >
          ➕ Ingreso (+ unidades)
        </button>
        <button
          type="button"
          class:active={movType === 'out'}
          onclick={() => selectType('out')}
        >
          ➖ Egreso (- unidades)
        </button>
        <button
          type="button"
          class:active={movType === 'adjustment'}
          onclick={() => selectType('adjustment')}
        >
          📋 Conteo físico exacto
        </button>
      </div>

      <div class="row-2col">
        {#if movType === 'adjustment'}
          <label class="field">
            <span>Nuevo stock físico real</span>
            <input type="number" min="0" step="1" class="mono-num" bind:value={newStock} />
          </label>
        {:else}
          <label class="field">
            <span>Cantidad de unidades</span>
            <input type="number" min="1" step="1" class="mono-num" bind:value={quantity} />
          </label>
        {/if}

        <label class="field">
          <span>Motivo</span>
          <select bind:value={reason}>
            {#if movType === 'in'}
              <option value="restock">Reposición de mercadería</option>
              <option value="return">Devolución de cliente</option>
              <option value="manual_adjustment">Ajuste manual</option>
            {:else if movType === 'out'}
              <option value="damaged">Rotura / Merma / Falla</option>
              <option value="manual_adjustment">Baja manual</option>
            {:else}
              <option value="manual_adjustment">Arqueo / Conteo de estantería</option>
              <option value="damaged">Diferencia por merma</option>
            {/if}
          </select>
        </label>
      </div>

      <label class="field">
        <span>Observación (opcional, queda en el historial)</span>
        <input
          type="text"
          maxlength="300"
          bind:value={notes}
          placeholder="Ej.: Remito #0042, caja abierta para sueltos, control semanal..."
        />
      </label>

      <div class="preview-strip" class:invalid={previewStock < 0}>
        <span>Resultado proyectado:</span>
        <strong class="mono-num">
          {formatInt(product.stock)} u. → {formatInt(previewStock)} u.
        </strong>
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)} disabled={saving}>Cancelar</Button>
    <Button variant="primary" onclick={handleConfirm} disabled={saving || previewStock < 0}>
      {saving ? 'Registrando...' : 'Confirmar movimiento'}
    </Button>
  {/snippet}
</Modal>

<style>
  .adj-body {
    display: grid;
    gap: 0.9rem;
  }

  .prod-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.75rem 0.9rem;
    background: var(--color-surface-muted);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
  }

  .prod-sub {
    margin-top: 0.2rem;
    font-size: 0.84rem;
    color: var(--color-text-secondary);
  }

  .adj-error {
    padding: 0.65rem 0.8rem;
    border-radius: var(--radius-sm);
    background: var(--color-danger-bg);
    border: 1px solid var(--color-danger-border);
    color: var(--color-danger-text);
    font-size: 0.86rem;
  }

  .mode-selector {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    overflow: hidden;
  }

  .mode-selector button {
    border: none;
    border-right: 1px solid var(--color-border-subtle);
    background: var(--color-surface);
    padding: 0.55rem 0.45rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--color-text-secondary);
    cursor: pointer;
  }

  .mode-selector button:last-child {
    border-right: none;
  }

  .mode-selector button.active {
    background: var(--color-brand-primary);
    color: #ffffff;
  }

  .row-2col {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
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

  .field input,
  .field select {
    padding: 0.48rem 0.65rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
  }

  .preview-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.65rem 0.85rem;
    border-radius: var(--radius-sm);
    background: var(--color-brand-soft-bg);
    color: var(--color-brand-soft-text);
    font-size: 0.9rem;
  }

  .preview-strip.invalid {
    background: var(--color-danger-bg);
    color: var(--color-danger-text);
  }

  @media (max-width: 520px) {
    .mode-selector,
    .row-2col {
      grid-template-columns: 1fr;
    }
  }
</style>
