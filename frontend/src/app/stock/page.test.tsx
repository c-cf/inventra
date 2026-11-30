import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import StockPage from "@/app/stock/page";
import {
  ApiError,
  adjustStock,
  fetchMe,
  fetchProducts,
  fetchStockMovements,
  type Product,
  type ProductQuery,
} from "@/lib/api";
import { hardNavigate } from "@/lib/hardNavigate";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchMe: vi.fn(),
  fetchProducts: vi.fn(),
  adjustStock: vi.fn(),
  fetchStockMovements: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/stock" }));

type User = ReturnType<typeof userEvent.setup>;

function product(id: number, sku: string, name: string, quantity: number): Product {
  return { id, sku, name, price: 10, quantity, created_at: "2026-01-01" };
}

const keyboard = product(1, "KB-001", "Mechanical Keyboard", 25);
const mouse = product(2, "MS-001", "Wireless Mouse", 37);
const monitor = product(3, "MN-027", "27-inch Monitor", 6);
let stock: Product[] = []; // what the API holds now; adjustments change it

/** Answers like the API: quantity under `below` and name or SKU containing `q`. */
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

function listedSkus(): string[] {
  const table = screen.queryByRole("table");
  if (!table) return [];
  return within(table)
    .getAllByRole("link")
    .map((link) => link.textContent ?? "");
}

function onHand(sku: string): string {
  const row = screen.getByRole("link", { name: sku }).closest("tr") as HTMLElement;
  return within(row).getAllByRole("cell")[2].textContent ?? "";
}

function searchBox() {
  return screen.getByRole("searchbox", { name: "Search products" });
}

async function renderPage(): Promise<User> {
  render(<StockPage />);
  await screen.findByRole("link", { name: "MS-001" });
  return userEvent.setup();
}

async function saveAdjustment(user: User, change: string, reason: string) {
  const dialog = screen.getByRole("dialog", { name: "Adjust stock" });
  await user.type(within(dialog).getByLabelText("Stock change"), change);
  await user.type(within(dialog).getByLabelText("Reason"), reason);
  await user.click(within(dialog).getByRole("button", { name: "Save adjustment" }));
}

beforeEach(() => {
  stock = [keyboard, mouse, monitor];
  vi.mocked(fetchMe).mockReset().mockResolvedValue({ id: 1, username: "alice", role: "admin" });
  vi.mocked(fetchProducts).mockReset().mockImplementation(serveProducts);
  vi.mocked(adjustStock).mockReset().mockImplementation(serveAdjust);
  vi.mocked(fetchStockMovements).mockReset().mockResolvedValue([]);
});

describe("StockPage", () => {
  it("sends a visitor without a session to /login", async () => {
    vi.mocked(fetchMe).mockRejectedValue(new ApiError(401, "Not authenticated"));

    render(<StockPage />);

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("lists what is on hand for every product", async () => {
    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Stock" })).toBeInTheDocument();
    expect(listedSkus()).toEqual(["KB-001", "MS-001", "MN-027"]);
    expect(onHand("MN-027")).toBe("6");
    expect(screen.getByText("3 products")).toBeInTheDocument();
    expect(fetchProducts).toHaveBeenCalledExactlyOnceWith({});
  });

  it("adjusts a product from its row in a dialog and confirms the new quantity", async () => {
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));
    expect(within(screen.getByRole("dialog", { name: "Adjust stock" })).getByLabelText("Product")).toHaveValue(
      "1",
    );
    await saveAdjustment(user, "5", "restock");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(adjustStock).toHaveBeenCalledWith(1, 5, "restock");
    expect(screen.getByRole("status")).toHaveTextContent("Mechanical Keyboard now has 30 in stock.");
    expect(onHand("KB-001")).toBe("30");
  });

  it("opens a row's adjustment ready to type the change", async () => {
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));

    expect(within(screen.getByRole("dialog", { name: "Adjust stock" })).getByLabelText("Stock change")).toHaveFocus();
  });

  it("starts an adjustment without a product from the page's button", async () => {
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust stock" }));

    const dialog = screen.getByRole("dialog", { name: "Adjust stock" });
    expect(within(dialog).getByLabelText("Product")).toHaveValue("");
    expect(within(dialog).getByLabelText("Product")).toHaveFocus();
    expect(within(dialog).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Select a product",
      "Mechanical Keyboard (KB-001)",
      "Wireless Mouse (MS-001)",
      "27-inch Monitor (MN-027)",
    ]);
  });

  it("closes the adjustment without saving on Cancel", async () => {
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(adjustStock).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps the dialog open with the API's message when the adjustment is refused", async () => {
    vi.mocked(adjustStock).mockRejectedValue(new ApiError(409, "Insufficient stock"));
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust MN-027" }));
    await saveAdjustment(user, "-10", "damaged");

    const dialog = screen.getByRole("dialog", { name: "Adjust stock" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Insufficient stock");
    expect(onHand("MN-027")).toBe("6");
  });

  it("signs the user out when an adjustment is rejected with 401", async () => {
    vi.mocked(adjustStock).mockRejectedValue(new ApiError(401, "Not authenticated"));
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));
    await saveAdjustment(user, "5", "restock");

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("shows a product's movement history in a dialog", async () => {
    vi.mocked(fetchStockMovements).mockResolvedValue([
      { id: 1, product_id: 3, change: 5, reason: "restock", created_at: "2026-11-22T10:00:00Z" },
    ]);
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "History for MN-027" }));

    const dialog = screen.getByRole("dialog", { name: "Stock movements" });
    expect(dialog).toHaveAccessibleDescription("27-inch Monitor (MN-027) · 6 on hand");
    expect(await within(dialog).findByRole("cell", { name: "restock" })).toBeInTheDocument();
    expect(fetchStockMovements).toHaveBeenCalledWith(3);

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("signs the user out when the history is rejected with 401", async () => {
    vi.mocked(fetchStockMovements).mockRejectedValue(new ApiError(401, "Not authenticated"));
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "History for KB-001" }));

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });
});

describe("StockPage while an adjustment is being saved", () => {
  it("keeps the dialog open until the save answers, then confirms it", async () => {
    let finish: (product: Product) => void = () => {};
    vi.mocked(adjustStock).mockReturnValue(new Promise((done) => (finish = done)));
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Adjust KB-001" }));
    await saveAdjustment(user, "5", "restock");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("dialog", { name: "Adjust stock" })).toBeInTheDocument();
    await act(async () => finish({ ...keyboard, quantity: 30 }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Mechanical Keyboard now has 30 in stock.");
  });
});

describe("StockPage filters", () => {
  it("searches by name or SKU as the user types", async () => {
    const user = await renderPage();

    await user.type(searchBox(), "mon");

    await waitFor(() => expect(listedSkus()).toEqual(["MN-027"]));
    expect(fetchProducts).toHaveBeenLastCalledWith({ q: "mon" });
    expect(screen.getByText("1 product")).toHaveAttribute("aria-live", "polite"); // heard as it changes
  });

  it("lists products below the low-stock threshold as the user types it", async () => {
    const user = await renderPage();

    await user.type(screen.getByLabelText("Low stock below"), "10");

    await waitFor(() => expect(listedSkus()).toEqual(["MN-027"]));
    expect(fetchProducts).toHaveBeenLastCalledWith({ below: 10 });
  });

  it("applies the search and the threshold together", async () => {
    const user = await renderPage();

    await user.type(searchBox(), "m");
    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ q: "m" }));
    await user.type(screen.getByLabelText("Low stock below"), "30");

    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ below: 30, q: "m" }));
    await waitFor(() => expect(listedSkus()).toEqual(["KB-001", "MN-027"]));
  });

  it("keeps a search still on its way when the threshold changes", async () => {
    const user = await renderPage();
    const search = deferred<Product[]>();
    vi.mocked(fetchProducts).mockReturnValueOnce(search.promise);

    await user.type(searchBox(), "m");
    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ q: "m" }));
    await user.type(screen.getByLabelText("Low stock below"), "30");

    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ below: 30, q: "m" }));
  });

  it("lists every product again once the threshold is emptied", async () => {
    const user = await renderPage();
    await user.type(screen.getByLabelText("Low stock below"), "10");
    await waitFor(() => expect(listedSkus()).toEqual(["MN-027"]));

    await user.clear(screen.getByLabelText("Low stock below"));

    await waitFor(() => expect(listedSkus()).toEqual(["KB-001", "MS-001", "MN-027"]));
    expect(fetchProducts).toHaveBeenLastCalledWith({});
  });

  it.each(["-1", "2.5", "1e", "99999999999999999999"])(
    "rejects the threshold %j without calling the API",
    async (threshold) => {
      const user = await renderPage();

      await user.type(screen.getByLabelText("Low stock below"), threshold);

      expect(await screen.findByRole("alert")).toHaveTextContent("Enter a non-negative integer threshold.");
      expect(screen.getByLabelText("Low stock below")).toHaveAccessibleDescription(
        "Enter a non-negative integer threshold.",
      );
      expect(fetchProducts).toHaveBeenCalledOnce();
    },
  );

  it("accepts a threshold of 0, which lists nothing", async () => {
    const user = await renderPage();

    await user.type(screen.getByLabelText("Low stock below"), "0");

    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ below: 0 }));
    expect(await screen.findByText("No products match these filters.")).toBeInTheDocument();
  });

  it("drops a product that an adjustment lifts to the threshold", async () => {
    const user = await renderPage();
    await user.type(screen.getByLabelText("Low stock below"), "10");
    await waitFor(() => expect(listedSkus()).toEqual(["MN-027"]));

    await user.click(screen.getByRole("button", { name: "Adjust MN-027" }));
    await saveAdjustment(user, "4", "restock");

    expect(await screen.findByText("No products match these filters.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("27-inch Monitor now has 10 in stock.");
  });

  it("says there is nothing to list before any product exists", async () => {
    stock = [];
    render(<StockPage />);

    expect(await screen.findByText("No products yet.")).toBeInTheDocument();
  });

  it("shows only the answer to the latest search when an earlier one lands last", async () => {
    const user = await renderPage();
    const first = deferred<Product[]>();
    vi.mocked(fetchProducts).mockReturnValueOnce(first.promise);

    await user.type(searchBox(), "m");
    await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ q: "m" }));
    await user.type(searchBox(), "ouse");
    await waitFor(() => expect(listedSkus()).toEqual(["MS-001"]));
    await act(async () => first.resolve(await serveProducts({ q: "m" })));

    expect(listedSkus()).toEqual(["MS-001"]);
  });

  it("shows the backend's message when the list cannot be filtered", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockRejectedValueOnce(new ApiError(500, "Database unavailable"));

    await user.type(searchBox(), "key");

    expect(await screen.findByRole("alert")).toHaveTextContent("Database unavailable");
  });

  it("signs the user out when filtering is rejected with 401", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockRejectedValueOnce(new ApiError(401, "Not authenticated"));

    await user.type(searchBox(), "key");

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });
});
