import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--disable-gpu", "--disable-background-networking"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
  });
  page.on("pageerror", (e) => console.error(e.message.slice(0, 500)));
  await page.goto("http://127.0.0.1:3000", { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".tools/home.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".tools/mobile.png" });
  console.log(await page.title());
} finally {
  await browser.close();
}
