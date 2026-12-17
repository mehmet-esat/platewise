// Sahte kamera için EAN-13 barkod görüntüsü üretir: tests/e2e/fixtures/barcode.mjpeg (tek JPEG kare, Chromium döngüyle oynatır).
// Kullanım: node scripts/make-barcode-fixture.mjs 8690000000000
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
const code = process.argv[2];
if (!/^\d{13}$/.test(code)) throw new Error("13 haneli EAN gerekir");
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((s) => [...s].map((b) => (b === "0" ? "1" : "0")).join(""));
const G = R.map((s) => [...s].reverse().join(""));
const PAR = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const d = [...code].map(Number);
let bits = "101";
for (let i = 1; i <= 6; i++) bits += (PAR[d[0]][i - 1] === "L" ? L : G)[d[i]];
bits += "01010";
for (let i = 7; i <= 12; i++) bits += R[d[i]];
bits += "101";
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage();
const jpeg = await p.evaluate(([bits, code]) => {
  const c = document.createElement("canvas");
  c.width = 640; c.height = 480;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 640, 480);
  const w = 5, x0 = (640 - bits.length * w) / 2;
  g.fillStyle = "#000";
  [...bits].forEach((bit, i) => bit === "1" && g.fillRect(x0 + i * w, 90, w, 260));
  g.font = "28px monospace"; g.textAlign = "center"; g.fillText(code, 320, 390);
  return c.toDataURL("image/jpeg", 0.95).split(",")[1];
}, [bits, code]);
await b.close();
writeFileSync("tests/e2e/fixtures/barcode.mjpeg", Buffer.from(jpeg, "base64"));
console.log("tests/e2e/fixtures/barcode.mjpeg", bits.length, "modül");
