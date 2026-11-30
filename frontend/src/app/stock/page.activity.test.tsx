import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import StockPage from "@/app/stock/page";
import {
  adjustStock,
  fetchMe,
  fetchProducts,
  fetchStockMovements,
  type Product,
  type ProductQuery,
} from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchMe: vi.fn(),
  fetchProducts: vi.fn(),
  fetchStockMovements: vi.fn(),
  adjustStock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/stock" }));

function product(id: number, sku: string, name: string, quantity: number): Product {
  return { id, sku, name, price: 10, quantity, created_at: "2026-01-01" };
}

const catalog = [
  product(1, "KB-001", "Mechanical Keyboard", 25),
  product(2, "MS-001", "Wireless Mouse", 37),
  product(3, "MN-027", "27-inch Monitor", 6),
];
let stock: Product[] = catalog; // what the API holds now; adjustments change it

async function serveProducts({ below, q = "" }: ProductQuery = {}): Promise<Product[]> {
  const needle = q.toLowerCase();
  return stock.filter(
    (p) =>
      (below === undefined || p.quantity < below) &&
      (p.name.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle)),
  );
}

async function serveAdjust(productId: number, change: number): Promise<Product> {
  stock = stock.map((p) => (p.id === productId ? { ...p, quantity: p.quantity + change } : p));
  return stock.find((p) => p.id === productId) as Product;
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

// Next.js (Cache Components) keeps a visited page mounted inside <Activity mode="hidden">
// and runs its effects again when the user comes back, which reloads the products.
function page(mode: "visible" | "hidden") {
  return (
    <Activity mode={mode}>
      <StockPage />
    </Activity>
  );
}

function listedSkus(): string[] {
  return screen.queryAllByRole("link", { name: /^[A-Z]{2}-\d{3}$/ }).map((link) => link.textContent ?? "");
}

function onHand(sku: string): string {
  const row = screen.getByRole("link", { name: sku }).closest("tr") as HTMLElement;
  return within(row).getAllByRole("cell")[2].textContent ?? "";
}

async function renderPage() {
  const view = render(page("visible"));
  await screen.findByRole("link", { name: "MS-001" });
  return { ...view, user: userEvent.setup() };
}

async function leaveAndComeBack(rerender: (ui: ReactNode) => void) {
  const loadsBefore = vi.mocked(fetchProducts).mock.calls.length;
  rerender(page("hidden"));
  rerender(page("visible"));
  await waitFor(() => expect(fetchProducts).toHaveBeenCalledTimes(loadsBefore + 1));
}

async function adjustKeyboard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));
  const dialog = screen.getByRole("dialog", { name: "Adjust stock" });
  await user.type(within(dialog).getByLabelText("Stock change"), "5");
  await user.type(within(dialog).getByLabelText("Reason"), "restock");
  await user.click(within(dialog).getByRole("button", { name: "Save adjustment" }));
  await screen.findByText("Mechanical Keyboard now has 30 in stock.");
}

beforeEach(() => {
  stock = catalog;
  vi.mocked(fetchMe).mockReset().mockResolvedValue({ id: 1, username: "alice", role: "admin" });
  vi.mocked(fetchProducts).mockReset().mockImplementation(serveProducts);
  vi.mocked(adjustStock).mockReset().mockImplementation(serveAdjust);
  vi.mocked(fetchStockMovements).mockReset().mockResolvedValue([]);
});

describe("StockPage when the user comes back to it", () => {
  it("reloads with the search and threshold that were applied (#35)", async () => {
    const { rerender, user } = await renderPage();
    await user.type(screen.getByRole("searchbox", { name: "Search products" }), "m");
    await user.type(screen.getByLabelText("Low stock below"), "30");
    await waitFor(() => expect(listedSkus()).toEqual(["KB-001", "MN-027"]));

    await leaveAndComeBack(rerender);

    expect(fetchProducts).toHaveBeenLastCalledWith({ below: 30, q: "m" });
    await waitFor(() => expect(listedSkus()).toEqual(["KB-001", "MN-027"]));
    expect(screen.getByRole("searchbox", { name: "Search products" })).toHaveValue("m");
    expect(screen.getByLabelText("Low stock below")).toHaveValue("30");
  });

  it("keeps a stock adjustment made before the reload lands (#43)", async () => {
    const { rerender, user } = await renderPage();
    const reload = deferred<Product[]>();
    vi.mocked(fetchProducts).mockReturnValueOnce(reload.promise);
    const answerFromBefore = await serveProducts();

    await leaveAndComeBack(rerender);
    await adjustKeyboard(user);
    await act(async () => reload.resolve(answerFromBefore)); // still says 25

    expect(onHand("KB-001")).toBe("30");
    await waitFor(() => expect(fetchProducts).toHaveBeenCalledTimes(3)); // load, reload, again
    await waitFor(() => expect(onHand("KB-001")).toBe("30"));
  });

  it("drops the adjustment confirmation on the way out, before it goes stale (#29)", async () => {
    const { rerender, user } = await renderPage();
    await adjustKeyboard(user);

    await leaveAndComeBack(rerender);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
