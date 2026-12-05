import { expect, type Page, test } from "@playwright/test";

const admin = { email: "admin@shop.local", password: "Admin@12345" };
const cashier = { email: "cashier@shop.local", password: "Cashier@12345" };

async function login(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

function stockCount(label: string | null) {
  const match = label?.match(/(\d+) in stock/);
  if (!match) throw new Error(`Stock count missing from "${label}"`);
  return Number(match[1]);
}

test("shop flows work on the configured database", async ({ page, browser }) => {
  test.setTimeout(360_000);

  await login(page, admin);
  await expect(page.getByRole("heading", { name: /Good day/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Shift open/ })).toBeVisible();

  const upload = await page.request.post("/api/uploads/image", {
    multipart: { note: "missing-file" },
  });
  expect(upload.status()).toBe(400);
  const uploadJson = await upload.json();
  expect(uploadJson.error.code).toBe("VALIDATION");

  await page.goto("/checkout");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByPlaceholder("Customer name *").fill("Walk In Buyer");
  await page.getByPlaceholder("Phone (recommended)").fill("0771112233");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByText("Walk In Buyer")).toBeVisible();
  await page.getByPlaceholder("Search name or SKU…").fill("BAT-CR2032");
  const product = page.getByRole("button", { name: /CR2032 Watch Battery/ });
  await expect(product).toBeVisible();
  const before = stockCount(await product.textContent());
  const saleResponse = page.waitForResponse(
    (response) => response.url().includes("/api/sales") && response.request().method() === "POST",
  );
  await product.click();
  await page.getByRole("button", { name: "Complete sale" }).click();
  const sale = await saleResponse;
  expect(sale.ok(), await sale.text()).toBeTruthy();
  const saleJson = await sale.json();
  expect(saleJson.data.invoiceNumber).toBeTruthy();
  await expect(page).toHaveURL(new RegExp(`/sales/${saleJson.data._id}`));
  await expect(page.getByText(`Invoice: ${saleJson.data.invoiceNumber}`)).toBeVisible();

  await page.goto("/checkout");
  await page.getByPlaceholder("Search name or SKU…").fill("BAT-CR2032");
  await expect(product).toContainText(`${before - 1} in stock`);

  await page.goto(`/sales/${saleJson.data._id}`);
  const voidResponse = page.waitForResponse(
    (response) => response.url().includes("/void") && response.request().method() === "POST",
  );
  await page.getByPlaceholder("Reason").fill("E2E void");
  await page.getByRole("button", { name: "Void sale" }).click();
  const voided = await voidResponse;
  expect(voided.ok(), await voided.text()).toBeTruthy();
  await expect(page.getByText("voided", { exact: false }).first()).toBeVisible();

  await page.goto("/checkout");
  await page.getByPlaceholder("Search name or SKU…").fill("BAT-CR2032");
  await expect(product).toContainText(`${before} in stock`);

  const repairResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/repairs") && response.request().method() === "POST",
  );
  await page.goto("/repairs/new");
  await page.getByPlaceholder("e.g. Nimal Perera").fill("End To End Repair");
  await page.getByPlaceholder("07X XXX XXXX").fill("0771234567");
  await page.getByPlaceholder("e.g. Seiko").fill("Seiko");
  await page.getByPlaceholder("e.g. Presage").fill("Presage");
  await page.getByPlaceholder(/What the customer reported/).fill("Stopped overnight");
  await page.getByPlaceholder("2500").fill("2500");
  await page.getByRole("button", { name: "Create ticket" }).click();
  const repair = await repairResponse;
  expect(repair.ok(), await repair.text()).toBeTruthy();
  const repairJson = await repair.json();
  await expect(page).toHaveURL(new RegExp(`/repairs/${repairJson.data._id}/token`));
  await expect(page.getByText(repairJson.data.ticketId, { exact: true })).toBeVisible();

  const advanceResponse = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/repairs/${repairJson.data._id}`) &&
      response.request().method() === "PATCH",
  );
  await page.goto(`/repairs/${repairJson.data._id}`);
  await page.getByRole("button", { name: /Advance to/ }).click();
  const advanced = await advanceResponse;
  expect(advanced.ok(), await advanced.text()).toBeTruthy();
  await expect(page.getByText("In progress")).toBeVisible();

  const receiptResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/goods-receipts") && response.request().method() === "POST",
  );
  await page.goto("/inventory/receipts/new");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: /CellPack/ }).click();
  const productComboboxes = page.getByRole("combobox");
  await productComboboxes.nth(1).click();
  await page.getByRole("option", { name: /CR2016 Watch Battery/ }).click();
  await page.getByPlaceholder("Total for this line").fill("500");
  await page.getByLabel("Qty").fill("10");
  await page.getByRole("button", { name: "Save goods receipt" }).click();
  const receipt = await receiptResponse;
  expect(receipt.ok(), await receipt.text()).toBeTruthy();
  await expect(page.getByText(/Saved GR-/)).toBeVisible();

  const sku = `E2E-${Date.now().toString().slice(-6)}`;
  const productResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/products") && response.request().method() === "POST",
  );
  await page.goto("/inventory/products/new");
  await page.getByPlaceholder("e.g. Classic Men's Dress Watch").fill("E2E Dress Watch");
  await page.getByPlaceholder("WCH-M-CLASSIC").fill(sku);
  await expect(page.getByText("Shelf barcode (Code 128)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print label" })).toBeVisible();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Men's Watches", exact: true }).click();
  await page.getByPlaceholder("40").fill("40");
  await page.getByPlaceholder("0", { exact: true }).fill("2");
  await page.getByPlaceholder("100000.00").fill("10000");
  await expect(page.getByText("Suggested selling price", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: /Keep my own selling price/ }).click();
  await page.getByPlaceholder("10000.00").fill("15000");
  await page.getByRole("button", { name: "Create product" }).click();
  const createdProduct = await productResponse;
  expect(createdProduct.ok(), await createdProduct.text()).toBeTruthy();
  await page.goto("/inventory/products");
  await page.getByPlaceholder("Search name or SKU…").fill(sku);
  await expect(page.getByText("E2E Dress Watch")).toBeVisible();

  const creditPhone = `077${String(Date.now()).slice(-7)}`;
  await page.goto("/checkout");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByPlaceholder("Customer name *").fill("End To End Credit Buyer");
  await page.getByPlaceholder("Phone (recommended)").fill(creditPhone);
  const customerResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/customers") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save customer" }).click();
  const createdCustomer = await customerResponse;
  expect(createdCustomer.ok(), await createdCustomer.text()).toBeTruthy();
  await expect(page.getByText("End To End Credit Buyer")).toBeVisible();

  await page.getByPlaceholder("Search name or SKU…").fill("BAT-CR2032");
  await page.getByRole("button", { name: /CR2032 Watch Battery/ }).click();
  await page.getByRole("checkbox", { name: /Buy on credit/ }).check();
  await page.getByPlaceholder("0 for full credit").fill("100");
  const creditSaleResponse = page.waitForResponse(
    (response) => response.url().includes("/api/sales") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Complete sale" }).click();
  const creditSale = await creditSaleResponse;
  expect(creditSale.ok(), await creditSale.text()).toBeTruthy();
  const creditSaleJson = await creditSale.json();
  expect(creditSaleJson.data.paymentStatus).toBe("partial");
  expect(creditSaleJson.data.creditCents).toBeGreaterThan(0);

  await page.goto("/customers");
  await page.getByPlaceholder("Search name, phone, or ID…").fill("End To End Credit Buyer");
  await page.getByRole("link", { name: "End To End Credit Buyer" }).click();
  await expect(page.getByText("Outstanding credit")).toBeVisible();
  const paymentResponse = page.waitForResponse(
    (response) => response.url().includes("/payments") && response.request().method() === "POST",
  );
  await page.getByPlaceholder("Amount (LKR)").fill("50");
  await page.getByRole("button", { name: "Record payment" }).click();
  const payment = await paymentResponse;
  expect(payment.ok(), await payment.text()).toBeTruthy();
  await expect(page.getByText(/Payment recorded/)).toBeVisible();

  const categoryResponse = page.waitForResponse(
    (response) => response.url().includes("/api/categories") && response.request().method() === "POST",
  );
  await page.goto("/inventory/categories");
  await page.locator("form").getByText("Name", { exact: true }).locator("xpath=following::input[1]").fill("E2E Straps");
  await page.getByRole("button", { name: "Add category" }).click();
  const category = await categoryResponse;
  expect(category.ok(), await category.text()).toBeTruthy();
  await expect(page.getByRole("button", { name: /E2E Straps/ })).toBeVisible();

  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  const periodJson = await page.request.get("/api/reports/period");
  expect(periodJson.ok()).toBeTruthy();
  const period = await periodJson.json();
  const from = period.data.from as string;
  const to = period.data.to as string;
  const csv = await page.request.get(`/api/reports/period/export.csv?from=${from}&to=${to}`);
  expect(csv.ok()).toBeTruthy();
  const csvBody = await csv.text();
  expect(csvBody).toContain("Retail revenue");
  expect(csvBody).toContain("Credit issued");

  const settingsResponse = page.waitForResponse(
    (response) => response.url().includes("/api/settings") && response.request().method() === "PATCH",
  );
  await page.goto("/settings");
  const shopName = page.getByText("Shop name", { exact: true }).locator("xpath=following::input[1]");
  await expect(shopName).toHaveValue("LUMINA");
  await shopName.fill("E2E Shop");
  await page.getByRole("button", { name: "Save settings" }).click();
  expect((await settingsResponse).ok()).toBeTruthy();
  await expect(page.getByText("Settings saved")).toBeVisible();
  const restoreResponse = page.waitForResponse(
    (response) => response.url().includes("/api/settings") && response.request().method() === "PATCH",
  );
  await shopName.fill("LUMINA");
  await page.getByRole("button", { name: "Save settings" }).click();
  expect((await restoreResponse).ok()).toBeTruthy();

  const staffEmail = `e2e.cashier.${Date.now()}@shop.local`;
  const userResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/users") && response.request().method() === "POST",
  );
  await page.goto("/users");
  const addStaff = page.locator("form", { has: page.getByRole("button", { name: "Create user" }) });
  await addStaff.getByPlaceholder("e.g. Front Counter").fill("End To End Cashier");
  await addStaff.getByPlaceholder("cashier@shop.local").fill(staffEmail);
  await addStaff.getByPlaceholder("••••••••").fill("Cashier@12345");
  await page.getByRole("button", { name: "Create user" }).click();
  expect((await userResponse).ok()).toBeTruthy();
  const row = page.locator("li", { hasText: staffEmail });
  await row.getByRole("button", { name: "Edit" }).click();
  const patchResponse = page.waitForResponse(
    (response) => response.url().includes("/api/users/") && response.request().method() === "PATCH",
  );
  await page.getByRole("checkbox", { name: "Active login" }).uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  expect((await patchResponse).ok()).toBeTruthy();

  const cashierContext = await browser.newContext();
  const cashierPage = await cashierContext.newPage();
  await login(cashierPage, cashier);
  await cashierPage.goto("/users");
  await expect(cashierPage).toHaveURL(/\/dashboard/);
  await cashierPage.goto("/settings");
  await expect(cashierPage).toHaveURL(/\/dashboard/);
  await logout(cashierPage);

  await cashierPage.goto("/login");
  await cashierPage.locator("#email").fill(staffEmail);
  await cashierPage.locator("#password").fill("Cashier@12345");
  await cashierPage.getByRole("button", { name: "Sign in" }).click();
  await expect(cashierPage.getByText("This account is inactive")).toBeVisible();
  await cashierContext.close();
});
