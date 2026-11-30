"use client";

import { useRef, useState } from "react";

import { ApiError, fetchProducts, type Product, type ProductQuery } from "@/lib/api";
import { useAuthedLoad } from "@/lib/useAuthedLoad";

export type ProductFilters = { below: number | null; q: string };

export const NO_FILTERS: ProductFilters = { below: null, q: "" };

/** Mirrors the API: quantity under the threshold and name or SKU containing q. */
export function matchesFilters(product: Product, { below, q }: ProductFilters): boolean {
  if (below !== null && product.quantity >= below) return false;
  const needle = q.toLowerCase();
  return (
    needle === "" ||
    product.name.toLowerCase().includes(needle) ||
    product.sku.toLowerCase().includes(needle)
  );
}

function toQuery({ below, q }: ProductFilters): ProductQuery {
  return { ...(below !== null && { below }), ...(q !== "" && { q }) };
}

/**
 * The signed-in user plus the products that match the applied filters, for the pages
 * that list products (/products, /stock).
 */
export function useProductList() {
  // The filters that last went through. Responses (create, adjust, the reload below) can
  // land after they changed, so those read this rather than a render's `active`.
  const activeRef = useRef<ProductFilters>(NO_FILTERS);
  // The filters last asked for: changing one filter keeps the other as the user set it,
  // even while the request for it is still out.
  const requested = useRef<ProductFilters>(NO_FILTERS);
  // Filters apply as the user types, so requests overlap; only the latest one counts.
  const latestRequest = useRef(0);

  // Next keeps a page mounted while hidden and reloads it when the user comes back.
  // Reload with the applied filters (#35); a filter, product or adjustment applied while
  // that request is out changes the data, so useAuthedLoad asks again (#43).
  const { state, setData, signOut } = useAuthedLoad(() =>
    fetchProducts(toQuery(activeRef.current)),
  );

  const [active, setActive] = useState<ProductFilters>(NO_FILTERS);
  const [filterError, setFilterError] = useState("");
  const [filtering, setFiltering] = useState(false);

  /** Reload the list with `change` applied to the filters; true when it was shown. */
  async function applyFilters(change: Partial<ProductFilters>): Promise<boolean> {
    if (state.status !== "ready") return false;

    const next = { ...requested.current, ...change };
    requested.current = next;
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;

    setFilterError("");
    setFiltering(true);

    try {
      const products = await fetchProducts(toQuery(next));
      if (!isLatest()) return false;

      setData(() => products);
      activeRef.current = next;
      setActive(next);
      return true;
    } catch (error) {
      if (!isLatest()) return false;
      if (error instanceof ApiError && error.status === 401) {
        signOut();
        return false;
      }

      setFilterError(error instanceof Error ? error.message : "Failed to load products.");
      return false;
    } finally {
      if (isLatest()) setFiltering(false);
    }
  }

  /** List a created product if it matches the applied filters; true when it was listed. */
  function addProduct(product: Product): boolean {
    if (!matchesFilters(product, activeRef.current)) return false;

    setData((products) => [...products, product]);
    return true;
  }

  /** Show a product's new state, dropping it when it no longer matches the filters. */
  function replaceProduct(product: Product) {
    setData((products) =>
      products
        .map((item) => (item.id === product.id ? product : item))
        .filter((item) => matchesFilters(item, activeRef.current)),
    );
  }

  return {
    state,
    active,
    filterError,
    filtering,
    applyFilters,
    addProduct,
    replaceProduct,
    signOut,
  };
}
