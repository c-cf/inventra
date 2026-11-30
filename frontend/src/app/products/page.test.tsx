
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ProductsPage from "@/app/products/page";
import { ApiError, createProduct, fetchMe, fetchProducts } from "@/lib/api";
import { hardNavigate } from "@/lib/hardNavigate";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchMe: vi.fn(),
  fetchProducts: vi.fn(),
  createProduct: vi.fn(),
}));

const alice = {
  id: 1,
  username: "alice",
  role: "admin",
};

const keyboard = {
  id: 1,
  sku: "KB-001",
  name: "Mechanical Keyboard",
  price: 89,
  quantity: 25,
  created_at: "2026-01-01",
};

beforeEach(() => {
  window.localStorage.clear();

  vi.mocked(fetchMe).mockReset();
  vi.mocked(fetchProducts).mockReset();
  vi.mocked(createProduct).mockReset();
});

describe("ProductsPage", () => {
  it("redirects to /login when there is no session", async () => {
    vi.mocked(fetchMe).mockRejectedValue(new ApiError(401, "Not authenticated"));

    render(<ProductsPage />);

    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("shows the signed-in user and the product list", async () => {

    vi.mocked(fetchMe).mockResolvedValue(alice);
    vi.mocked(fetchProducts).mockResolvedValue([keyboard]);

    render(<ProductsPage />);

    expect(
      await screen.findByText("Mechanical Keyboard"),
    ).toBeInTheDocument();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(fetchProducts).toHaveBeenCalledWith({}); // no search or threshold yet
  });

  it("sends a rejected session to /login", async () => {

    vi.mocked(fetchMe).mockRejectedValue(
      new ApiError(401, "Not authenticated"),
    );

    vi.mocked(fetchProducts).mockRejectedValue(
      new ApiError(401, "Not authenticated"),
    );

    render(<ProductsPage />);

    await waitFor(() => {
      expect(hardNavigate).toHaveBeenCalledWith("/login");
    });
  });

  it("shows an error when the backend cannot be reached", async () => {

    vi.mocked(fetchMe).mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    vi.mocked(fetchProducts).mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    render(<ProductsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /failed to fetch/i,
    );

    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it("adds a newly created product to the table", async () => {

    vi.mocked(fetchMe).mockResolvedValue(alice);
    vi.mocked(fetchProducts).mockResolvedValue([keyboard]);

    const mouse = {
      id: 2,
      sku: "MS-002",
      name: "Mouse",
      price: 25,
      quantity: 10,
      created_at: "2026-11-09",
    };

    vi.mocked(createProduct).mockResolvedValue(mouse);

    render(<ProductsPage />);

    await screen.findByText("Mechanical Keyboard");

    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/sku/i), "MS-002");
    await user.type(screen.getByLabelText(/name/i), "Mouse");
    await user.type(screen.getByLabelText(/price/i), "25");
    await user.type(screen.getByLabelText(/quantity/i), "10");

    await user.click(
      screen.getByRole("button", { name: /add product/i }),
    );

    expect(createProduct).toHaveBeenCalledWith({
      sku: "MS-002",
      name: "Mouse",
      price: 25,
      quantity: 10,
    });

    expect(await screen.findByText("Mouse")).toBeInTheDocument();
    expect(screen.getByText("2 items")).toBeInTheDocument();
  });

  it("sends the user to /login when creating a product is rejected with 401", async () => {

    vi.mocked(fetchMe).mockResolvedValue(alice);
    vi.mocked(fetchProducts).mockResolvedValue([keyboard]);

    vi.mocked(createProduct).mockRejectedValue(
      new ApiError(401, "Not authenticated"),
    );

    render(<ProductsPage />);

    await screen.findByText("Mechanical Keyboard");

    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/sku/i), "MS-002");
    await user.type(screen.getByLabelText(/name/i), "Mouse");
    await user.type(screen.getByLabelText(/price/i), "25");
    await user.type(screen.getByLabelText(/quantity/i), "10");

    await user.click(
      screen.getByRole("button", { name: /add product/i }),
    );

    await waitFor(() => {
      expect(hardNavigate).toHaveBeenCalledWith("/login");
    });
  });

  it("leaves stock levels, adjustments and movement history to /stock", async () => {
    vi.mocked(fetchMe).mockResolvedValue(alice);
    vi.mocked(fetchProducts).mockResolvedValue([keyboard]);

    render(<ProductsPage />);
    await screen.findByText("Mechanical Keyboard");

    expect(screen.queryByLabelText("Low stock threshold")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Adjust product")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Movement product")).not.toBeInTheDocument();
  });
});
