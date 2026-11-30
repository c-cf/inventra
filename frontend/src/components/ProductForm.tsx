"use client";

import { type FormEvent, useState } from "react";

import { useDialogHold } from "@/components/Dialog";
import { ApiError, createProduct, type Product } from "@/lib/api";

type ProductFormProps = {
  onCreated: (product: Product) => void;
  onCancel?: () => void;
  onUnauthorized?: () => void;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 " +
  "shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 " +
  "dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-indigo-900";

/** The new-product form; the page shows it in a dialog. */
export function ProductForm({ onCreated, onCancel, onUnauthorized }: Readonly<ProductFormProps>) {
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const holdDialog = useDialogHold();

  function validate(): string | null {
    if (sku.trim() === "") return "SKU is required.";
    if (name.trim() === "") return "Name is required.";
    if (price.trim() === "") return "Price is required.";
    if (Number(price) < 0) return "Price must be 0 or more.";
    if (!Number.isInteger(Number(quantity)) || Number(quantity) < 0) {
      return "Quantity must be a whole number of 0 or more.";
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const problem = validate();
    setError(problem);
    if (problem) return;

    setPending(true);
    holdDialog(true); // closing now would not stop the create
    try {
      onCreated(
        await createProduct({
          sku: sku.trim(),
          name: name.trim(),
          price: Number(price),
          quantity: Number(quantity),
        }),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && onUnauthorized) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not reach the server. Is the backend running?",
      );
    } finally {
      setPending(false);
      holdDialog(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div className="space-y-1">
        <label htmlFor="sku" className="block text-sm font-medium">
          SKU
        </label>
        <input
          id="sku"
          className={`${inputClass} font-mono`}
          placeholder="e.g. KB-002"
          autoComplete="off"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="name" className="block text-sm font-medium">
          Name
        </label>
        <input
          id="name"
          className={inputClass}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="price" className="block text-sm font-medium">
          Price
        </label>
        <input
          id="price"
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          className={inputClass}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="quantity" className="block text-sm font-medium">
          Quantity
        </label>
        <input
          id="quantity"
          type="number"
          step="1"
          min="0"
          inputMode="numeric"
          placeholder="0"
          aria-describedby="quantity-hint"
          className={inputClass}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <p id="quantity-hint" className="text-xs text-zinc-500">
          Opening stock; change it later on the Stock page.
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 sm:col-span-2 dark:border-zinc-800">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? "Creating…" : "Create product"}
        </button>
      </div>
    </form>
  );
}
