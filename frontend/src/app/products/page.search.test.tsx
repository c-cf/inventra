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

function product(id: number, sku: string, name: string, quantity = 10): Product {
  return { id, sku, name, price: 10, quantity, created_at: "2026-01-01" };
}

const keyboard = product(1, "KB-001", "Mechanical Keyboard", 3);
const mouse = product(2, "MS-001", "Wireless Mouse");

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

function searchBox() {
  return screen.getByRole("searchbox", { name: "Search products" });
}

async function renderPage(): Promise<User> {
  vi.mocked(fetchProducts).mockResolvedValueOnce([keyboard, mouse]);
  render(<ProductsPage />);
  await screen.findByRole("link", { name: "MS-001" });
  return userEvent.setup();
}

async function searchFor(user: User, text: string) {
  await user.type(searchBox(), text);
  await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ q: text }));
}

async function createInDialog(user: User, sku: string, name: string) {
  await user.click(screen.getByRole("button", { name: "Add product" }));
  const dialog = screen.getByRole("dialog", { name: "Add product" });
  await user.type(within(dialog).getByLabelText("SKU"), sku);
  await user.type(within(dialog).getByLabelText("Name"), name);
  await user.type(within(dialog).getByLabelText("Price"), "10");
  await user.click(within(dialog).getByRole("button", { name: "Create product" }));
}

beforeEach(() => {
  vi.mocked(fetchMe).mockReset().mockResolvedValue({ id: 1, username: "alice", role: "admin" });
  vi.mocked(fetchProducts).mockReset();
  vi.mocked(createProduct).mockReset();
});

describe("ProductsPage search", () => {
  it("searches by name or SKU as the user types", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockResolvedValueOnce([keyboard]);

    await searchFor(user, "key");

    await waitFor(() => expect(screen.queryByRole("link", { name: "MS-001" })).not.toBeInTheDocument());
    expect(fetchProducts).toHaveBeenCalledTimes(2); // the load, then one search for the whole word
  });

  it("lists everything again once the search is cleared", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockResolvedValueOnce([keyboard]).mockResolvedValueOnce([keyboard, mouse]);
    await searchFor(user, "key");
    await waitFor(() => expect(screen.queryByRole("link", { name: "MS-001" })).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Clear search" }));

    expect(await screen.findByRole("link", { name: "MS-001" })).toBeInTheDocument();
    expect(fetchProducts).toHaveBeenLastCalledWith({});
    expect(searchBox()).toHaveValue("");
  });

  it("says when nothing matches the search", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockResolvedValueOnce([]);

    await searchFor(user, "zzz");

    expect(await screen.findByText("No products match “zzz”.")).toBeInTheDocument();
  });

  it("confirms a created product that the search hides, without listing it", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockResolvedValueOnce([keyboard]);
    vi.mocked(createProduct).mockResolvedValue(product(3, "HB-001", "USB Hub"));
    await searchFor(user, "key");
    await waitFor(() => expect(screen.queryByRole("link", { name: "MS-001" })).not.toBeInTheDocument());

    await createInDialog(user, "HB-001", "USB Hub");

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Added USB Hub (HB-001). It is hidden by the current search.",
    );
    expect(within(screen.getByRole("table")).queryByText("USB Hub")).not.toBeInTheDocument();
  });

  it("shows the backend's message when the search fails", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockRejectedValueOnce(new ApiError(500, "Database unavailable"));

    await user.type(searchBox(), "key");

    expect(await screen.findByRole("alert")).toHaveTextContent("Database unavailable");
  });

  it("signs the user out when the search is rejected with 401", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockRejectedValueOnce(new ApiError(401, "Not authenticated"));

    await user.type(searchBox(), "key");

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });
});

describe("ProductsPage search with a slow create", () => {
  it("checks a product created mid-search against the search that is active when it lands", async () => {
    const user = await renderPage();
    const search = deferred<Product[]>();
    let finishCreate: (created: Product) => void = () => {};
    vi.mocked(fetchProducts).mockReturnValueOnce(search.promise);
    vi.mocked(createProduct).mockReturnValue(new Promise((done) => (finishCreate = done)));

    await searchFor(user, "key"); // still on its way
    await createInDialog(user, "HB-001", "USB Hub");
    await act(async () => search.resolve([keyboard]));
    await waitFor(() => expect(screen.queryByRole("link", { name: "MS-001" })).not.toBeInTheDocument());
    await act(async () => finishCreate(product(3, "HB-001", "USB Hub")));

    await screen.findByRole("status");
    expect(within(screen.getByRole("table")).queryByText("USB Hub")).not.toBeInTheDocument();
  });

  it("matches the search regardless of letter case", async () => {
    const user = await renderPage();
    vi.mocked(fetchProducts).mockResolvedValueOnce([keyboard]);
    vi.mocked(createProduct).mockResolvedValue(product(3, "kb-009", "Travel KEYBOARD"));
    await searchFor(user, "Keyboard");
    await waitFor(() => expect(screen.queryByRole("link", { name: "MS-001" })).not.toBeInTheDocument());

    await createInDialog(user, "kb-009", "Travel KEYBOARD");

    expect(await within(screen.getByRole("table")).findByText("Travel KEYBOARD")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Added Travel KEYBOARD (kb-009).");
  });
});
