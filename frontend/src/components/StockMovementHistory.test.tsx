import { act, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StockMovementHistory } from "@/components/StockMovementHistory";
import { ApiError, fetchStockMovements, type Product, type StockMovement } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchStockMovements: vi.fn(),
}));

const keyboard: Product = {
  id: 1,
  sku: "KB-001",
  name: "Mechanical Keyboard",
  price: 89,
  quantity: 25,
  created_at: "2026-01-01",
};
const mouse: Product = { ...keyboard, id: 2, sku: "MS-001", name: "Wireless Mouse" };

function movement(id: number, change: number, reason: string, productId = 1): StockMovement {
  return { id, product_id: productId, change, reason, created_at: "2026-11-22T10:00:00Z" };
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

const onUnauthorized = vi.fn();

beforeEach(() => {
  vi.mocked(fetchStockMovements).mockReset();
  onUnauthorized.mockReset();
});

describe("StockMovementHistory", () => {
  it("loads the product's movements as soon as it is shown", async () => {
    vi.mocked(fetchStockMovements).mockResolvedValue([
      movement(1, 5, "restock"),
      movement(2, -2, "sold"),
    ]);

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    expect(screen.getByText("Loading movements…")).toBeInTheDocument();
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(fetchStockMovements).toHaveBeenCalledExactlyOnceWith(1);
    expect(within(rows[0]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "+5",
      "restock",
      "2026-11-22 18:00", // the viewer's local time (tests run in UTC+8)
    ]);
    expect(rows[1]).toHaveTextContent("-2");
    expect(rows[1]).toHaveTextContent("sold");
  });

  it("says so when the product has no movements", async () => {
    vi.mocked(fetchStockMovements).mockResolvedValue([]);

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    expect(await screen.findByText("No stock movements yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the backend's message when the history cannot be loaded", async () => {
    vi.mocked(fetchStockMovements).mockRejectedValue(new ApiError(404, "Product not found"));

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Product not found");
  });

  it("says so when the server cannot be reached", async () => {
    vi.mocked(fetchStockMovements).mockRejectedValue("offline");

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load stock movements.");
  });

  it("hands a rejected session to the page", async () => {
    vi.mocked(fetchStockMovements).mockRejectedValue(new ApiError(401, "Not authenticated"));

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the shown product's history when an earlier product's answer lands last", async () => {
    const forKeyboard = deferred<StockMovement[]>();
    vi.mocked(fetchStockMovements)
      .mockReturnValueOnce(forKeyboard.promise)
      .mockResolvedValueOnce([movement(3, 7, "supplier delivery", 2)]);
    const { rerender } = render(
      <StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />,
    );

    rerender(<StockMovementHistory product={mouse} onUnauthorized={onUnauthorized} />);
    await screen.findByRole("cell", { name: "supplier delivery" });
    await act(async () => forKeyboard.resolve([movement(1, 5, "restock")]));

    expect(screen.getByRole("cell", { name: "supplier delivery" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "restock" })).not.toBeInTheDocument();
  });

  it("lets keyboard users reach the history to scroll it", async () => {
    vi.mocked(fetchStockMovements).mockResolvedValue([movement(1, 5, "restock")]);

    render(<StockMovementHistory product={keyboard} onUnauthorized={onUnauthorized} />);

    const region = await screen.findByRole("region", { name: "Stock movements of KB-001" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toContainElement(screen.getByRole("table"));
  });
});
