"use client";

import { useState } from "react";

import { AppHeader } from "@/components/AppHeader";
import { Dialog } from "@/components/Dialog";
import { Notice } from "@/components/Notice";
import { PageStatus } from "@/components/PageStatus";
import { ProductForm } from "@/components/ProductForm";
import { ProductTable } from "@/components/ProductTable";
import { SearchInput } from "@/components/SearchInput";
import type { Product } from "@/lib/api";
import { formatProductCount } from "@/lib/format";
import { useNotice } from "@/lib/useNotice";
import { useProductList } from "@/lib/useProductList";

export default function ProductsPage() {
  const list = useProductList();
  const { notice, showNotice, clearNotice } = useNotice();
  const [searchText, setSearchText] = useState("");
  const [adding, setAdding] = useState(false);

  if (list.state.status === "loading") return <PageStatus message="Loading products..." />;
  if (list.state.status === "error") return <PageStatus message={list.state.message} error />;

  const products = list.state.data;
  const query = list.active.q;

  function handleCreated(product: Product) {
    setAdding(false);
    const listed = list.addProduct(product);
    const added = `Added ${product.name} (${product.sku}).`;
    showNotice(listed ? added : `${added} It is hidden by the current search.`);
  }

  return (
    <div className="min-h-screen">
      <AppHeader user={list.state.user} />

      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Products</h1>
            <p className="text-sm text-zinc-500">The catalogue: SKUs, names and prices.</p>
          </div>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4">
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
            Add product
          </button>
        </div>

        <section aria-label="Product list" className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              label="Search products"
              placeholder="Search by name or SKU"
              value={searchText}
              onChange={setSearchText}
              onSearch={(q) => void list.applyFilters({ q })}
              busy={list.filtering}
            />
            <p aria-live="polite" className="ml-auto text-sm text-zinc-500">
              {formatProductCount(products.length)}
            </p>
          </div>

          {list.filterError && (
            <p role="alert" className="text-sm text-red-600">
              {list.filterError}
            </p>
          )}

          <ProductTable
            products={products}
            emptyMessage={query ? `No products match “${query}”.` : "No products yet."}
          />
        </section>
      </main>

      <Notice message={notice} onDismiss={clearNotice} />

      {adding && (
        <Dialog
          title="Add product"
          description="A new product in the catalogue."
          onClose={() => setAdding(false)}
        >
          <ProductForm
            onCreated={handleCreated}
            onCancel={() => setAdding(false)}
            onUnauthorized={list.signOut}
          />
        </Dialog>
      )}
    </div>
  );
}
