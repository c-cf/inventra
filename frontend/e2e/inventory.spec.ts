import { expect, test } from "@playwright/test";

import { addProduct, onHandCell, openStock, signIn, uniqueSku } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("products and stock are separate pages in the header", async ({ page }) => {
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Products", exact: true })).toHaveAttribute("aria-current", "page");

  await openStock(page);

  await expect(page).toHaveURL(/\/stock$/);
  await expect(header.getByRole("link", { name: "Stock", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Add product" })).toHaveCount(0);
});

test("a new product is restocked from its row and its history shows the change", async ({ page }) => {
  const sku = uniqueSku("E2E-INV");
  await addProduct(page, { sku, name: "E2E Restock Widget", price: "12.50", quantity: "3" });
  await openStock(page);

  await page.getByRole("button", { name: `Adjust ${sku}` }).click();
  const dialog = page.getByRole("dialog", { name: "Adjust stock" });
  await expect(dialog.getByLabel("Product").locator("option:checked")).toHaveText(`E2E Restock Widget (${sku})`);
  await dialog.getByLabel("Stock change").fill("7");
  await expect(dialog.getByText("On hand: 3 → 10")).toBeVisible();
  await dialog.getByLabel("Reason").fill("supplier delivery");
  await dialog.getByRole("button", { name: "Save adjustment" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("E2E Restock Widget now has 10 in stock.");
  await expect(onHandCell(page, sku)).toHaveText("10");

  await page.getByRole("button", { name: `History for ${sku}` }).click();
  const history = page.getByRole("dialog", { name: "Stock movements" });
  await expect(history).toContainText("10 on hand");
  await expect(history.getByRole("cell", { name: "supplier delivery" })).toBeVisible();
  await expect(history.getByRole("cell", { name: "+7" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
});

test("taking out more than is in stock is refused", async ({ page }) => {
  const sku = uniqueSku("E2E-SHORT");
  await addProduct(page, { sku, name: "E2E Scarce Widget", price: "5", quantity: "2" });
  await openStock(page);

  await page.getByRole("button", { name: "Adjust stock" }).click();
  const dialog = page.getByRole("dialog", { name: "Adjust stock" });
  await dialog.getByLabel("Product").selectOption({ label: `E2E Scarce Widget (${sku})` });
  await dialog.getByLabel("Stock change").fill("-5");
  await expect(dialog.getByText("On hand: 2 → -3 (not enough stock)")).toBeVisible();
  await dialog.getByLabel("Reason").fill("damaged");
  await dialog.getByRole("button", { name: "Save adjustment" }).click();

  await expect(dialog.getByRole("alert")).toContainText("Insufficient stock");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(onHandCell(page, sku)).toHaveText("2");
});

test("search and the low-stock threshold narrow the stock list together", async ({ page }) => {
  const tag = uniqueSku("FIND");
  await addProduct(page, { sku: `${tag}-A`, name: `Findable lamp ${tag}`, price: "20", quantity: "1" });
  await addProduct(page, { sku: `${tag}-B`, name: `Findable desk ${tag}`, price: "90", quantity: "50" });
  await openStock(page);

  await page.getByRole("searchbox", { name: "Search products" }).fill(tag.toLowerCase());
  // Wait for the filtered list: a seeded product that doesn't match must disappear.
  await expect(page.getByRole("link", { name: "KB-001" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: `${tag}-A` })).toBeVisible();
  await expect(page.getByRole("link", { name: `${tag}-B` })).toBeVisible();
  await expect(page.getByText("2 products", { exact: true })).toBeVisible();

  await page.getByLabel("Low stock below").fill("5");
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: `${tag}-B` })).toHaveCount(0);
});

test("the search and low-stock threshold still apply after coming back from a product (#35)", async ({ page }) => {
  const tag = uniqueSku("BACK");
  await addProduct(page, { sku: `${tag}-A`, name: `Returnable lamp ${tag}`, price: "20", quantity: "1" });
  await addProduct(page, { sku: `${tag}-B`, name: `Returnable desk ${tag}`, price: "90", quantity: "50" });
  await openStock(page);
  await page.getByRole("searchbox", { name: "Search products" }).fill(tag.toLowerCase());
  await expect(page.getByText("2 products", { exact: true })).toBeVisible();
  await page.getByLabel("Low stock below").fill("5");
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();

  // Rename it on its own page: the new name shows that the list was reloaded on the way back.
  await page.getByRole("link", { name: `${tag}-A` }).click();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(`${tag}-A`);
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(`Renamed lamp ${tag}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await openStock(page);

  await expect(page.getByRole("row").filter({ hasText: `${tag}-A` })).toContainText(`Renamed lamp ${tag}`);
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "KB-001" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: `${tag}-B` })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search products" })).toHaveValue(tag.toLowerCase());
  await expect(page.getByLabel("Low stock below")).toHaveValue("5");
});

test("a search cleared while the session check is slow stays cleared (#40)", async ({ page }) => {
  const tag = uniqueSku("SLOW");
  await addProduct(page, { sku: `${tag}-A`, name: `Slow-session lamp ${tag}`, price: "20", quantity: "3" });
  await page.getByRole("searchbox", { name: "Search products" }).fill(tag.toLowerCase());
  await expect(page.getByRole("link", { name: "KB-001" })).toHaveCount(0);
  await page.getByRole("link", { name: `${tag}-A` }).click();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(`${tag}-A`);

  // From here on, hold the session check until the test lets it go, so it answers last.
  let releaseSession: () => void = () => {};
  const sessionHeld = new Promise<void>((done) => (releaseSession = done));
  await page.route("**/auth/me", async (route) => {
    await sessionHeld;
    await route.continue();
  });
  const reloaded = page.waitForResponse((response) => response.url().includes("/products?q="));
  const sessionChecked = page
    .waitForResponse((response) => response.url().endsWith("/auth/me"))
    .then((response) => response.finished());
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Products" }).click();
  await reloaded;
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("link", { name: "KB-001" })).toBeVisible();
  releaseSession(); // only now does the session check answer
  await sessionChecked;
  // Checking that something does not happen: give the late answer time to be applied.
  await page.waitForTimeout(500);

  await expect(page.getByRole("link", { name: "KB-001" })).toBeVisible();
});
