import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ProductsPage from "@/app/products/page";
import { ApiError, createProduct, fetchMe, fetchProducts, type Product } from "@/lib/api";
import { hardNavigate } from "@/lib/hardNavigate";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchMe: vi.fn(),
  fetchProducts: vi.fn(),
  createProduct: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/products" }));

type User = ReturnType<typeof userEvent.setup>;

const alice = { id: 1, username: "alice", role: "admin" };

const keyboard: Product = {
  id: 1,
  sku: "KB-001",
  name: "Mechanical Keyboard",
  price: 89,
  quantity: 25,
  created_at: "2026-01-01",
};

const mouse: Product = { id: 2, sku: "MS-002", name: "Mouse", price: 25, quantity: 10, created_at: "2026-11-09" };

async function renderPage(): Promise<User> {
  vi.mocked(fetchProducts).mockResolvedValue([keyboard]);
  render(<ProductsPage />);
  await screen.findByRole("cell", { name: "Mechanical Keyboard" });
  return userEvent.setup();
}

async function createInDialog(user: User, fields = { sku: "MS-002", name: "Mouse", price: "25", quantity: "10" }) {
  await user.click(screen.getByRole("button", { name: "Add product" }));
  const dialog = screen.getByRole("dialog", { name: "Add product" });
  await user.type(within(dialog).getByLabelText("SKU"), fields.sku);
  await user.type(within(dialog).getByLabelText("Name"), fields.name);
  await user.type(within(dialog).getByLabelText("Price"), fields.price);
  await user.type(within(dialog).getByLabelText("Quantity"), fields.quantity);
  await user.click(within(dialog).getByRole("button", { name: "Create product" }));
  return dialog;
}

beforeEach(() => {
  vi.mocked(fetchMe).mockReset().mockResolvedValue(alice);
  vi.mocked(fetchProducts).mockReset();
  vi.mocked(createProduct).mockReset();
});

describe("ProductsPage", () => {
  it("redirects to /login when there is no session", async () => {
    vi.mocked(fetchMe).mockRejectedValue(new ApiError(401, "Not authenticated"));
    vi.mocked(fetchProducts).mockRejectedValue(new ApiError(401, "Not authenticated"));

    render(<ProductsPage />);

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("shows the signed-in user and the product list", async () => {
    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Products" })).toBeInTheDocument();
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("1 product")).toHaveAttribute("aria-live", "polite"); // heard as it changes
    expect(fetchProducts).toHaveBeenCalledWith({}); // no search yet
  });

  it("shows an error when the backend cannot be reached", async () => {
    vi.mocked(fetchMe).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(fetchProducts).mockRejectedValue(new TypeError("Failed to fetch"));

    render(<ProductsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/failed to fetch/i);
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it("keeps the new-product form in a dialog until the user asks for it", async () => {
    await renderPage();

    expect(screen.queryByLabelText("SKU")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("adds a product created in the dialog to the list and confirms it", async () => {
    vi.mocked(createProduct).mockResolvedValue(mouse);
    const user = await renderPage();

    await createInDialog(user);

    expect(createProduct).toHaveBeenCalledWith({ sku: "MS-002", name: "Mouse", price: 25, quantity: 10 });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("cell", { name: "Mouse" })).toBeInTheDocument();
    expect(screen.getByText("2 products")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Added Mouse (MS-002).");
  });

  it("dismisses the confirmation", async () => {
    vi.mocked(createProduct).mockResolvedValue(mouse);
    const user = await renderPage();
    await createInDialog(user);
    await screen.findByRole("status");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps the dialog open with the API's message when the SKU is taken", async () => {
    vi.mocked(createProduct).mockRejectedValue(new ApiError(409, "SKU already exists"));
    const user = await renderPage();

    const dialog = await createInDialog(user, { sku: "KB-001", name: "Keyboard", price: "89", quantity: "5" });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("SKU already exists");
    expect(screen.getByText("1 product")).toBeInTheDocument();
  });

  it("closes the dialog without creating anything on Cancel", async () => {
    const user = await renderPage();

    await user.click(screen.getByRole("button", { name: "Add product" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(createProduct).not.toHaveBeenCalled();
  });

  it("sends the user to /login when creating a product is rejected with 401", async () => {
    vi.mocked(createProduct).mockRejectedValue(new ApiError(401, "Not authenticated"));
    const user = await renderPage();

    await createInDialog(user);

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("leaves adjustments, the low-stock threshold and movement history to /stock", async () => {
    await renderPage();

    expect(screen.queryByLabelText(/low stock/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /adjust/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /history/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/stock change|movement/i)).not.toBeInTheDocument();
  });

  it("keeps the dialog open until a slow create answers, then confirms it", async () => {
    let finish: (product: Product) => void = () => {};
    vi.mocked(createProduct).mockReturnValue(new Promise((done) => (finish = done)));
    const user = await renderPage();

    await createInDialog(user);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("dialog", { name: "Add product" })).toBeInTheDocument();
    await act(async () => finish(mouse));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Added Mouse (MS-002).");
  });

  it("says there are no products yet when the catalogue is empty", async () => {
    vi.mocked(fetchProducts).mockResolvedValue([]);

    render(<ProductsPage />);

    expect(await screen.findByText("No products yet.")).toBeInTheDocument();
  });
});
