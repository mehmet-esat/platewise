// data-raw/*-quality.json → docs/data-quality.md (ret nedenleri, işaretler, eksik değerler, Atwater sapması)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const usda = existsSync("data-raw/usda-quality.json") ? JSON.parse(readFileSync("data-raw/usda-quality.json", "utf8")) : null;
const off = existsSync("data-raw/off-quality.json") ? JSON.parse(readFileSync("data-raw/off-quality.json", "utf8")) : null;
const manifest = JSON.parse(readFileSync("public/data/manifest.json", "utf8"));
const pct = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const p = (f) => (s.length ? s[Math.floor(f * (s.length - 1))].toFixed(1) : "—");
  return `medyan %${p(0.5)}, %90'lık %${p(0.9)}, %99'luk %${p(0.99)}`;
};
const L = ["# Veri kalitesi raporu", "", `Oluşturma: ${new Date().toISOString().slice(0, 10)} · \`npm run data:update\` ile yeniden üretilir.`, "", "## Paketler", "", "| Paket | Sürüm | Kayıt | Ret | İşaretli | Türkçe ad |", "|---|---|---|---|---|---|"];
for (const p of manifest.packages) L.push(`| ${p.title} | ${p.sourceVersion} | ${p.count} | ${p.rejected} | ${p.flagged} | ${p.translated ?? "—"} |`);
const block = (title, d) => {
  L.push("", `## ${title}`, "", `Toplam ${d.total}, alınan ${d.kept}, reddedilen ${d.rejected.length}.`, "", "**İşaretler:** " + (Object.entries(d.flagged).map(([k, v]) => `${k} ${v}`).join(", ") || "yok"), "", "**Değeri olmayan (null) kayıt sayısı:** " + Object.entries(d.missing).map(([k, v]) => `${k} ${v}`).join(", "), "", `**Enerji ile makrolardan hesaplanan enerji arasındaki sapma:** ${pct(d.atwater)}`, "");
  const reasons = {};
  for (const r of d.rejected) for (const x of r.reasons) { const k = x.replace(/\s*\(.*\)\.?$/, ""); reasons[k] = (reasons[k] ?? 0) + 1; }
  if (d.rejected.length) { L.push("**Ret nedenleri:**", ""); for (const [k, v] of Object.entries(reasons).sort((a, b) => b[1] - a[1])) L.push(`- ${k}: ${v}`); L.push(""); }
};
if (usda) for (const d of usda.datasets) block(d.dataset, d);
if (off) block("off-tr", { ...off, kept: off.kept });
L.push("## Kurallar", "", "- Eksik değer 0 sayılmaz, null kalır; toplamlarda \"değer yok\" sayısı ayrıca gösterilir.", "- Ret: herhangi bir makro 0–100 g dışında, enerji 0–905 kcal dışında, protein+karbonhidrat+yağ+lif > 102 g ya da hiç değer yok.", "- İşaret (kayıt kullanılır, kullanıcıya gösterilir): enerji makrolardan %15 ve 10 kcal'den fazla sapıyor, şeker > karbonhidrat, doymuş yağ > yağ, enerji hesaplanmış, OFF porsiyon bazlı ya da 24 aydan eski.");
writeFileSync("docs/data-quality.md", L.join("\n") + "\n");
console.log("docs/data-quality.md yazıldı");
