import { expect, type Page } from "@playwright/test";

/** Accounts created by `python -m app.seed`. */
export const ADMIN = { username: "admin", password: "admin123" };

let counter = 0;

/** A SKU no other test (or earlier run against the same database) has used. */
export function uniqueSku(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`.toUpperCase();
}

export async function signIn(page: Page, account = ADMIN): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Username").fill(account.username);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/products$/);
}

export async function addProduct(
  page: Page,
  product: { sku: string; name: string; price: string; quantity: string },
): Promise<void> {
  await page.goto("/products");
  await page.getByRole("button", { name: "Add product" }).click();
  const dialog = page.getByRole("dialog", { name: "Add product" });
  await dialog.getByRole("textbox", { name: "SKU", exact: true }).fill(product.sku);
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(product.name);
  await dialog.getByRole("spinbutton", { name: "Price", exact: true }).fill(product.price);
  await dialog.getByRole("spinbutton", { name: "Quantity", exact: true }).fill(product.quantity);
  await dialog.getByRole("button", { name: "Create product" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("link", { name: product.sku })).toBeVisible();
}

/** The quantity cell of a product's row in the /products table. */
export function quantityCell(page: Page, sku: string) {
  return page.getByRole("row").filter({ has: page.getByRole("link", { name: sku }) }).getByRole("cell").nth(3);
}

/** The on-hand cell of a product's row in the /stock table. */
export function onHandCell(page: Page, sku: string) {
  return page.getByRole("row").filter({ has: page.getByRole("link", { name: sku }) }).getByRole("cell").nth(2);
}

/** Go to /stock through the header, as a user would. */
export async function openStock(page: Page): Promise<void> {
  await page.getByRole("banner").getByRole("link", { name: "Stock", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stock" })).toBeVisible();
}
