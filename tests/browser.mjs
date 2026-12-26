import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const { code, slug, seller } = JSON.parse(readFileSync(".tools/shop.json", "utf8"));
const origin = "http://127.0.0.1:3000";
async function owner(op, params = {}) {
  const r = await fetch(origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + seller,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, ...params }),
  });
  assert.equal(r.status, 200);
  return r.json();
}
await owner("heartbeat", { device: "Browser test", accepting: true });
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--disable-gpu"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
page.setDefaultTimeout(30000);
try {
  page.on("pageerror", (e) => console.error(e.message.slice(0, 300)));
  await page.goto(origin + "/" + slug, { timeout: 90000 });
  const png = await sharp({
    create: { width: 500, height: 250, channels: 3, background: "#164ded" },
  })
    .png()
    .toBuffer();
  await page.locator("input[type=file]").setInputFiles([
    {
      name: "pages.pdf",
      mimeType: "application/pdf",
      buffer: readFileSync(".tools/sample.pdf"),
    },
    { name: "blue.png", mimeType: "image/png", buffer: png },
  ]);
  await page.getByText("2. blue.png", { exact: false }).waitFor();
  await page.getByLabel("Copies").first().fill("2");
  await page.getByLabel("Sides").first().selectOption("long");
  await page.getByText("Order total · ₹14").waitFor();
  await page.waitForFunction(
    () => document.querySelector("canvas")?.width > 400,
  );
  await page.screenshot({ path: ".tools/customer.png", fullPage: true });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.getByRole("button", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Submit order" }).click();
  await page.getByText("Pending approval").waitFor();
  const codeText = await page.locator(".receipt").innerText();
  const rows = await owner("queue");
  assert.equal(rows[0].pickup, codeText);
  await page.reload();
  await page.getByText(codeText).waitFor();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByText("Cancelled", { exact: true }).waitFor();
  console.log(
    "Mobile PDF + PNG preview, copies, duplex, checkout, shop queue, tracking after reload and cancellation passed.",
  );
  for (const path of [
    "",
    "download",
    "admin",
    "privacy",
    "terms",
    "status",
    "support",
  ]) {
    const res = await page.goto(origin + "/" + path);
    assert.equal(res.status(), 200, path);
  }
  console.log("Web routes passed");
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(0, 800));
  await page.screenshot({ path: ".tools/error.png" });
  throw e;
} finally {
  await browser.close();
}
