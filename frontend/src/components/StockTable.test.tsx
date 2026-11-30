import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { StockTable } from "@/components/StockTable";
import type { Product } from "@/lib/api";

const keyboard: Product = {
  id: 1,
  sku: "KB-001",
  name: "Mechanical Keyboard",
  price: 89,
  quantity: 25,
  created_at: "2026-01-01",
};
const hub: Product = { ...keyboard, id: 2, sku: "HB-001", name: "USB-C Hub", quantity: 0 };

function renderTable(products: Product[] = [keyboard, hub]) {
  const onAdjust = vi.fn();
  const onHistory = vi.fn();
  render(
    <StockTable
      products={products}
      emptyMessage="No products match these filters."
      onAdjust={onAdjust}
      onHistory={onHistory}
    />,
  );
  return { onAdjust, onHistory };
}

function rows() {
  return within(screen.getByRole("table")).getAllByRole("row").slice(1);
}

describe("StockTable", () => {
  it("shows the empty message when there are no products", () => {
    renderTable([]);

    expect(screen.getByText("No products match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("lists each product's SKU, name and what is on hand", () => {
    renderTable();

    expect(screen.getByRole("columnheader", { name: "On hand" })).toBeInTheDocument();
    const cells = within(rows()[0]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent("KB-001");
    expect(cells[1]).toHaveTextContent("Mechanical Keyboard");
    expect(cells[2]).toHaveTextContent("25");
  });

  it("flags products that are out of stock", () => {
    renderTable();

    expect(rows()[1]).toHaveTextContent(/out of stock/i);
    expect(rows()[0]).not.toHaveTextContent(/out of stock/i);
  });

  it("links each SKU to the product's page", () => {
    renderTable();

    expect(screen.getByRole("link", { name: "KB-001" })).toHaveAttribute("href", "/products/1");
  });

  it("opens an adjustment or the history for the product on that row", async () => {
    const { onAdjust, onHistory } = renderTable();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Adjust HB-001" }));
    await user.click(screen.getByRole("button", { name: "History for KB-001" }));

    expect(onAdjust).toHaveBeenCalledExactlyOnceWith(hub);
    expect(onHistory).toHaveBeenCalledExactlyOnceWith(keyboard);
  });
});
