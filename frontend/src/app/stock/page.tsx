"use client";

import { useState } from "react";

import { AppHeader } from "@/components/AppHeader";
import { Dialog } from "@/components/Dialog";
import { Notice } from "@/components/Notice";
import { PageStatus } from "@/components/PageStatus";
import { SEARCH_DELAY_MS, SearchInput } from "@/components/SearchInput";
import { StockAdjustmentForm } from "@/components/StockAdjustmentForm";
import { StockMovementHistory } from "@/components/StockMovementHistory";
import { StockTable } from "@/components/StockTable";
import type { Product } from "@/lib/api";
import { formatProductCount } from "@/lib/format";
import { useDebouncer } from "@/lib/useDebouncer";
import { useNotice } from "@/lib/useNotice";
import { useProductList } from "@/lib/useProductList";

type OpenDialog =
  | { kind: "adjust"; productId?: number }
  | { kind: "history"; product: Product }
  | null;

const THRESHOLD_ERROR_ID = "low-stock-below-error";

/**
 * The threshold `text` asks for: null for none, undefined when it is not valid. Digits
 * only ("1e", "2.5" and "-1" are not), and no larger than a number can exactly hold.
 */
function parseThreshold(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : undefined;
}

export default function StockPage() {
  const list = useProductList();
  const { notice, showNotice, clearNotice } = useNotice();
  const thresholdDebouncer = useDebouncer(SEARCH_DELAY_MS);
  const [searchText, setSearchText] = useState("");
  const [threshold, setThreshold] = useState("");
  const [thresholdError, setThresholdError] = useState("");
  const [dialog, setDialog] = useState<OpenDialog>(null);

  if (list.state.status === "loading") return <PageStatus message="Loading stock..." />;
  if (list.state.status === "error") return <PageStatus message={list.state.message} error />;

  const products = list.state.data;
  const filtered = list.active.q !== "" || list.active.below !== null;
  const filterError = thresholdError || list.filterError;

  function applyThreshold(text: string) {
    const below = parseThreshold(text);
    if (below === undefined) {
      setThresholdError("Enter a non-negative integer threshold.");
      return;
    }
    setThresholdError("");
    void list.applyFilters({ below });
  }

  function handleThresholdChange(text: string) {
    setThreshold(text);
    thresholdDebouncer.later(() => applyThreshold(text));
  }

  function handleAdjusted(product: Product) {
    setDialog(null);
    list.replaceProduct(product);
    showNotice(`${product.name} now has ${product.quantity} in stock.`);
  }

  function closeDialog() {
    setDialog(null);
  }

  return (
    <div className="min-h-screen">
      <AppHeader user={list.state.user} />

      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Stock</h1>
            <p className="text-sm text-zinc-500">
              What is on hand, stock adjustments and each product&apos;s movement history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDialog({ kind: "adjust" })}
            className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
          >
            Adjust stock
          </button>
        </div>

        <section aria-label="Stock levels" className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              label="Search products"
              placeholder="Search by name or SKU"
              value={searchText}
              onChange={setSearchText}
              onSearch={(q) => void list.applyFilters({ q })}
              busy={list.filtering}
            />
            <div className="flex items-center gap-2">
              <label htmlFor="low-stock-below" className="whitespace-nowrap text-sm text-zinc-600 dark:text-zinc-400">
                Low stock below
              </label>
              <input
                id="low-stock-below"
                inputMode="numeric"
                autoComplete="off"
                maxLength={16}
                placeholder="Any"
                value={threshold}
                aria-invalid={thresholdError ? true : undefined}
                aria-describedby={thresholdError ? THRESHOLD_ERROR_ID : undefined}
                onChange={(event) => handleThresholdChange(event.target.value)}
                className="w-24 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 aria-invalid:border-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-indigo-900"
              />
            </div>
            <p aria-live="polite" className="ml-auto text-sm text-zinc-500">
              {formatProductCount(products.length)}
            </p>
          </div>

          {filterError && (
            <p id={thresholdError ? THRESHOLD_ERROR_ID : undefined} role="alert" className="text-sm text-red-600">
              {filterError}
            </p>
          )}

          <StockTable
            products={products}
            emptyMessage={filtered ? "No products match these filters." : "No products yet."}
            onAdjust={(product) => setDialog({ kind: "adjust", productId: product.id })}
            onHistory={(product) => setDialog({ kind: "history", product })}
          />
        </section>
      </main>

      <Notice message={notice} onDismiss={clearNotice} />

      {dialog?.kind === "adjust" && (
        <Dialog
          title="Adjust stock"
          description="Record a delivery, a write-off or a stock count correction."
          onClose={closeDialog}
        >
          <StockAdjustmentForm
            products={products}
            initialProductId={dialog.productId}
            onAdjusted={handleAdjusted}
            onCancel={closeDialog}
            onUnauthorized={list.signOut}
          />
        </Dialog>
      )}

      {dialog?.kind === "history" && (
        <HistoryDialog
          product={products.find((item) => item.id === dialog.product.id) ?? dialog.product}
          onClose={closeDialog}
          onUnauthorized={list.signOut}
        />
      )}
    </div>
  );
}

type HistoryDialogProps = {
  product: Product;
  onClose: () => void;
  onUnauthorized: () => void;
};

function HistoryDialog({ product, onClose, onUnauthorized }: Readonly<HistoryDialogProps>) {
  return (
    <Dialog
      title="Stock movements"
      description={`${product.name} (${product.sku}) · ${product.quantity} on hand`}
      onClose={onClose}
    >
      <StockMovementHistory product={product} onUnauthorized={onUnauthorized} />
    </Dialog>
  );
}
