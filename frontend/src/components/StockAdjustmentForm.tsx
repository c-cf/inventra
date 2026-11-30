"use client";

import { type FormEvent, useState } from "react";

import { useDialogHold } from "@/components/Dialog";
import { adjustStock, ApiError, type Product } from "@/lib/api";

type Props = {
  products: Product[];
  /** The product the form was opened for; the user can still pick another. */
  initialProductId?: number;
  onAdjusted: (product: Product) => void;
  onCancel: () => void;
  onUnauthorized: () => void;
};

const fieldClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm outline-none " +
  "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 " +
  "dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-indigo-900";

/** A non-zero whole number, or null. */
function parseChange(text: string): number | null {
  const amount = Number(text);
  return text.trim() !== "" && Number.isInteger(amount) && amount !== 0 ? amount : null;
}

/**
 * "On hand: 25 → 30" for a valid change to a selected product, in a live region that is
 * rendered from the start so screen readers announce the text when it appears.
 */
function OnHandPreview({ product, change }: { product?: Product; change: number | null }) {
  const after = product && change !== null ? product.quantity + change : null;
  return (
    <div aria-live="polite">
      {product && after !== null && (
        <p className={after < 0 ? "text-sm text-red-600" : "text-sm text-zinc-500"}>
          {`On hand: ${product.quantity} → ${after}${after < 0 ? " (not enough stock)" : ""}`}
        </p>
      )}
    </div>
  );
}

export function StockAdjustmentForm({
  products,
  initialProductId,
  onAdjusted,
  onCancel,
  onUnauthorized,
}: Readonly<Props>) {
  const [productId, setProductId] = useState(initialProductId ? String(initialProductId) : "");
  const [change, setChange] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const holdDialog = useDialogHold();

  // A selection only counts while the product is still listed (the list can be
  // reloaded while the dialog is open); otherwise the select shows the placeholder.
  const selected = products.find((product) => String(product.id) === productId);
  const amount = parseChange(change);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected || amount === null) {
      setError("Select a product and enter a non-zero integer.");
      return;
    }
    if (!reason.trim()) {
      setError("Adjustment reason is required.");
      return;
    }

    setError("");
    setSaving(true);
    holdDialog(true); // closing now would not stop the save
    try {
      onAdjusted(await adjustStock(selected.id, amount, reason.trim()));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : "Stock adjustment failed.");
    } finally {
      setSaving(false);
      holdDialog(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="space-y-1">
        <label htmlFor="adjust-product" className="block text-sm font-medium">
          Product
        </label>
        <select
          id="adjust-product"
          value={selected ? productId : ""}
          onChange={(event) => setProductId(event.target.value)}
          className={fieldClass}
        >
          <option value="">Select a product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="stock-change" className="block text-sm font-medium">
          Stock change
        </label>
        <input
          id="stock-change"
          type="number"
          step="1"
          inputMode="numeric"
          value={change}
          onChange={(event) => setChange(event.target.value)}
          placeholder="e.g. 5 or -2"
          aria-describedby="stock-change-hint"
          // Opened for a product: the change is the first thing left to fill in.
          data-autofocus={initialProductId ? true : undefined}
          className={fieldClass}
        />
        <p id="stock-change-hint" className="text-xs text-zinc-500">
          Positive adds stock, negative takes it out.
        </p>
        <OnHandPreview product={selected} change={amount} />
      </div>

      <div className="space-y-1">
        <label htmlFor="adjustment-reason" className="block text-sm font-medium">
          Reason
        </label>
        <input
          id="adjustment-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. supplier delivery, damaged, stock count"
          className={fieldClass}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save adjustment"}
        </button>
      </div>
    </form>
  );
}
