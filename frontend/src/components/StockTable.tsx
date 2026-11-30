import Link from "next/link";

import type { Product } from "@/lib/api";

type StockTableProps = {
  products: Product[];
  emptyMessage: string;
  onAdjust: (product: Product) => void;
  onHistory: (product: Product) => void;
};

const actionClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-50 " +
  "dark:border-zinc-700 dark:hover:bg-zinc-900";

/** What is on hand per product, with an adjustment and the history one click away. */
export function StockTable({ products, emptyMessage, onAdjust, onHistory }: Readonly<StockTableProps>) {
  if (products.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-sm">
        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900">
          <tr>
            <th scope="col" className="px-4 py-3">SKU</th>
            <th scope="col" className="px-4 py-3">Name</th>
            <th scope="col" className="px-4 py-3 text-right">On hand</th>
            <th scope="col" className="px-4 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {products.map((product) => (
            <tr key={product.id}>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                <Link
                  href={`/products/${product.id}`}
                  className="text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {product.sku}
                </Link>
              </td>
              <td className="px-4 py-3">{product.name}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                {product.quantity}
                {product.quantity === 0 && (
                  <span className="ml-2 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                    Out of stock
                  </span>
                )}
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    aria-label={`Adjust ${product.sku}`}
                    onClick={() => onAdjust(product)}
                    className={actionClass}
                  >
                    Adjust
                  </button>
                  <button
                    type="button"
                    aria-label={`History for ${product.sku}`}
                    onClick={() => onHistory(product)}
                    className={actionClass}
                  >
                    History
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
