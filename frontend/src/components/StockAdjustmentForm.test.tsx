import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StockAdjustmentForm } from "./StockAdjustmentForm";
import { adjustStock, ApiError, type Product } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  adjustStock: vi.fn(),
}));

const keyboard: Product = {
  id: 1,
  sku: "KB-001",
  name: "Mechanical Keyboard",
  price: 89,
  quantity: 25,
  created_at: "2026-01-01",
};
const cable: Product = { ...keyboard, id: 2, sku: "CB-001", name: "USB Cable", quantity: 2 };

const onAdjusted = vi.fn();
const onCancel = vi.fn();
const onUnauthorized = vi.fn();

function form(products: Product[], initialProductId?: number) {
  return (
    <StockAdjustmentForm
      products={products}
      initialProductId={initialProductId}
      onAdjusted={onAdjusted}
      onCancel={onCancel}
      onUnauthorized={onUnauthorized}
    />
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>, change: string, reason: string) {
  if (change) await user.type(screen.getByLabelText("Stock change"), change);
  if (reason) await user.type(screen.getByLabelText("Reason"), reason);
}

beforeEach(() => {
  vi.mocked(adjustStock).mockReset();
  onAdjusted.mockReset();
  onCancel.mockReset();
  onUnauthorized.mockReset();
});

describe("StockAdjustmentForm", () => {
  it("starts on the product it was opened for", () => {
    render(form([keyboard, cable], 2));

    expect(screen.getByLabelText("Product")).toHaveValue("2");
  });

  it("starts without a product when it was not opened for one", () => {
    render(form([keyboard, cable]));

    expect(screen.getByLabelText("Product")).toHaveValue("");
  });

  it("saves the adjustment and reports the updated product", async () => {
    vi.mocked(adjustStock).mockResolvedValue({ ...keyboard, quantity: 30 });
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "  restock  ");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(adjustStock).toHaveBeenCalledWith(1, 5, "restock");
    await waitFor(() => expect(onAdjusted).toHaveBeenCalledWith({ ...keyboard, quantity: 30 }));
  });

  it("shows what will be on hand once the change is saved", async () => {
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "-3", "");

    expect(screen.getByText("On hand: 25 → 22")).toBeInTheDocument();
  });

  it("warns when the change would take out more than is on hand", async () => {
    render(form([cable], 2));
    const user = userEvent.setup();

    await fill(user, "-5", "");

    expect(screen.getByText("On hand: 2 → -3 (not enough stock)")).toBeInTheDocument();
  });

  it.each(["", "0", "1.5"])("rejects the stock change %j without calling the API", async (change) => {
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, change, "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(adjustStock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/non-zero integer/i);
  });

  it("requires a product", async () => {
    render(form([keyboard]));
    const user = userEvent.setup();

    await fill(user, "5", "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(adjustStock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/select a product/i);
  });

  it("requires a reason", async () => {
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "   ");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(adjustStock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Adjustment reason is required.");
  });

  it("shows the API's message when the adjustment is refused", async () => {
    vi.mocked(adjustStock).mockRejectedValue(new ApiError(409, "Insufficient stock"));
    render(form([cable], 2));
    const user = userEvent.setup();

    await fill(user, "-5", "damaged");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Insufficient stock");
    expect(onAdjusted).not.toHaveBeenCalled();
  });

  it("says so when the server cannot be reached", async () => {
    vi.mocked(adjustStock).mockRejectedValue("offline");
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Stock adjustment failed.");
  });

  it("hands a rejected session to the page", async () => {
    vi.mocked(adjustStock).mockRejectedValue(new ApiError(401, "Not authenticated"));
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("blocks a second save while the first is on its way", async () => {
    let finish: (product: Product) => void = () => {};
    vi.mocked(adjustStock).mockReturnValue(new Promise((done) => (finish = done)));
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    finish({ ...keyboard, quantity: 30 });
    await waitFor(() => expect(onAdjusted).toHaveBeenCalledOnce());
  });

  it("cancels without calling the API", async () => {
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(adjustStock).not.toHaveBeenCalled();
  });

  it("forgets a selected product once it is no longer in the list", async () => {
    const { rerender } = render(form([keyboard], 1));
    const user = userEvent.setup();

    rerender(form([], 1));
    await fill(user, "-1", "oops");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(adjustStock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/select a product/i);
  });

  it("keeps Cancel disabled while the adjustment is being saved", async () => {
    vi.mocked(adjustStock).mockReturnValue(new Promise(() => {}));
    render(form([keyboard], 1));
    const user = userEvent.setup();

    await fill(user, "5", "restock");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("announces the preview through a live region that is there from the start", async () => {
    const { container } = render(form([keyboard], 1));
    const user = userEvent.setup();
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).toBeEmptyDOMElement();

    await fill(user, "5", "");

    expect(region).toHaveTextContent("On hand: 25 → 30");
  });
});
