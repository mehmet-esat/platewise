// public/icons/icon.svg → PNG simgeler (Playwright Chromium ile). Yalnızca simge değişince çalıştırılır.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const svg = readFileSync("public/icons/icon.svg", "utf8");
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["icon-maskable-512.png", 512, 0.12]]) {
  const inner = Math.round(size * (1 - pad * 2));
  const body = pad
    ? `<div style="width:${size}px;height:${size}px;background:#1C1530;display:grid;place-items:center"><div style="width:${inner}px;height:${inner}px">${svg.replace('rx="112"', 'rx="0"')}</div></div>`
    : `<div style="width:${size}px;height:${size}px">${svg}</div>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`);
  await page.locator("body > div").screenshot({ path: `public/icons/${name}`, omitBackground: true });
}
await browser.close();
console.log("simgeler hazır");
