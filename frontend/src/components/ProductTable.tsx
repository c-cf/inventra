import Link from "next/link";

import type { Product } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

type ProductTableProps = {
  products: Product[];
  /** Shown instead of the table when there are no products. */
  emptyMessage?: string;
};

export function ProductTable({ products, emptyMessage = "No products yet." }: ProductTableProps) {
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
            <th scope="col" className="px-4 py-3 text-right">Price</th>
            <th scope="col" className="px-4 py-3 text-right">Quantity</th>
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
              <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(product.price)}</td>
              <td className="px-4 py-3 text-right tabular-nums">
                {product.quantity}
                {product.quantity === 0 && (
                  <span className="ml-2 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                    Out of stock
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
