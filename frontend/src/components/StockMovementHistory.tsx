"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { ApiError, fetchStockMovements, type Product, type StockMovement } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";

type Props = {
  product: Product;
  onUnauthorized: () => void;
};

/** What was loaded, and for which product: a newly shown product starts out loading. */
type Loaded =
  | { productId: number; status: "ready"; movements: StockMovement[] }
  | { productId: number; status: "error"; message: string };

/** A product's stock movements, loaded when shown (and again when Next shows the page again). */
export function StockMovementHistory({ product, onUnauthorized }: Readonly<Props>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const handOverSession = useEffectEvent(onUnauthorized);

  useEffect(() => {
    let cancelled = false;
    const productId = product.id;

    fetchStockMovements(productId).then(
      (movements) => {
        if (!cancelled) setLoaded({ productId, status: "ready", movements });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          handOverSession();
          return;
        }
        setLoaded({
          productId,
          status: "error",
          message: error instanceof Error ? error.message : "Failed to load stock movements.",
        });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [product.id]);

  if (loaded?.productId !== product.id) {
    return <p className="text-sm text-zinc-500">Loading movements…</p>;
  }
  if (loaded.status === "error") {
    return (
      <p role="alert" className="text-sm text-red-600">
        {loaded.message}
      </p>
    );
  }
  if (loaded.movements.length === 0) {
    return <p className="text-sm text-zinc-500">No stock movements yet.</p>;
  }

  return (
    // Focusable, so keyboard users can scroll a long history.
    <div
      role="region"
      aria-label={`Stock movements of ${product.sku}`}
      tabIndex={0}
      className="max-h-96 overflow-y-auto rounded-md border border-zinc-200 outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 dark:border-zinc-800"
    >
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900">
          <tr>
            <th scope="col" className="px-4 py-2 text-right">Change</th>
            <th scope="col" className="px-4 py-2">Reason</th>
            <th scope="col" className="px-4 py-2">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {loaded.movements.map((movement) => (
            <tr key={movement.id}>
              <td
                className={`px-4 py-2 text-right font-medium tabular-nums ${
                  movement.change > 0 ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"
                }`}
              >
                {movement.change > 0 ? `+${movement.change}` : movement.change}
              </td>
              <td className="px-4 py-2">{movement.reason}</td>
              <td className="px-4 py-2 whitespace-nowrap text-zinc-500">
                {formatTimestamp(movement.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
