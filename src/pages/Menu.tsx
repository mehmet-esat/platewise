import { ChevronRight } from "lucide-react";
import { href } from "@/app/router.ts";
import { MENU_ITEMS } from "@/app/Shell.tsx";
import { Card, PageHeader } from "@/ui/kit.tsx";

const DESC: Record<string, string> = {
  "/ilerleme": "Aylık ve yıllık ortalamalar, su, egzersiz",
  "/tarifler": "Kendi yemekleriniz, pişmiş ağırlıkla",
  "/vucut": "Kilo, bel ölçüsü ve VKİ",
  "/yedek": "Yedek al, geri yükle, Silinenler",
  "/ayarlar": "Profil, tema, kaynaklar ve lisanslar",
};

export function MenuPage() {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Menü" big />
      <Card as="div" className="overflow-hidden">
        <ul className="divide-y divide-line">
          {MENU_ITEMS.map((m) => (
            <li key={m.path}>
              <a href={href(m.path)} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2">
                <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-ink">
                  <m.icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{m.label}</span>
                  <span className="block truncate text-[12.5px] text-ink-3">{DESC[m.path]}</span>
                </span>
                <ChevronRight className="size-5 text-ink-3" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-6 px-2 text-center text-[12px] leading-5 text-ink-3">
        Platewise hesap istemez ve kayıtlarınızı hiçbir sunucuya göndermez. Barkod sorgusunda ve paketli ürün fotoğraflarında yalnızca barkod numarası Open Food Facts'e, yemek fotoğraflarında yalnızca besinin adı Vikipedi'ye gider.
      </p>
    </div>
  );
}
