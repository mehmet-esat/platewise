import { lazy, Suspense, useEffect, useState } from "react";
import { Shell } from "./Shell.tsx";
import { useRoute } from "./router.ts";
import { applyPalette, applyTheme, isOnboarded, loadSettings, toast } from "./store.ts";
import { boot, type BootResult } from "./boot.ts";
import { Toasts, Spinner, Notice, Button } from "@/ui/kit.tsx";
import { UpdatePrompt } from "./UpdatePrompt.tsx";
import { TodayPage } from "@/pages/Today.tsx";
import { MealDetailPage } from "@/pages/MealDetail.tsx";
import { AddPage } from "@/pages/Add.tsx";
import { FoodPage } from "@/pages/Food.tsx";
import { LabelPage } from "@/pages/Label.tsx";
import { BarcodePage } from "@/pages/Barcode.tsx";
import { HistoryPage } from "@/pages/History.tsx";
import { MenuPage } from "@/pages/Menu.tsx";
import { SettingsPage } from "@/pages/Settings.tsx";
import { BackupPage } from "@/pages/Backup.tsx";
import { RecipesPage, RecipeEditPage } from "@/pages/Recipes.tsx";
import { ActivityPage, ActivityEditPage } from "@/pages/Activity.tsx";
import { EntryPage } from "@/pages/Entry.tsx";
import { OnboardingPage } from "@/pages/Onboarding.tsx";

const ProgressPage = lazy(() => import("@/pages/Progress.tsx"));
const BodyPage = lazy(() => import("@/pages/Body.tsx"));

function Router() {
  const r = useRoute();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [r.path]);
  return <Page key={r.path + "?" + r.query.toString()} parts={r.parts} />;
}

function Page({ parts }: { parts: string[] }) {
  const [a, b] = parts;
  switch (a) {
    case undefined:
      return <TodayPage />;
    case "ekle":
      return <AddPage />;
    case "besin":
      return <FoodPage id={b} />;
    case "kayit":
      return <EntryPage id={b} />;
    case "ogun":
      return <MealDetailPage meal={b} />;
    case "etiket":
      return <LabelPage id={b} />;
    case "barkod":
      return <BarcodePage />;
    case "gecmis":
      return <HistoryPage />;
    case "menu":
      return <MenuPage />;
    case "ayarlar":
      return <SettingsPage />;
    case "yedek":
      return <BackupPage />;
    case "tarifler":
      return <RecipesPage />;
    case "tarif":
      return <RecipeEditPage id={b} />;
    case "aktivite":
      return b ? <ActivityEditPage id={b} /> : <ActivityPage />;
    case "ilerleme":
      return <ProgressPage />;
    case "vucut":
      return <BodyPage />;
    default:
      return <NotFound />;
  }
}

function NotFound() {
  return (
    <div className="pt-16">
      <Notice title="Sayfa bulunamadı">Bu adres uygulamada yok.</Notice>
      <Button className="mt-4" onClick={() => (location.hash = "/")}>
        Bugün'e dön
      </Button>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<BootResult | null>(null);
  const route = useRoute();
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme((localStorage.getItem("tabak-theme") as "system" | "light" | "dark") ?? "system");
    mq.addEventListener("change", onChange);
    boot().then((r) => {
      setState(r);
      // Geri yüklenen yedek ya da başka sekme ayarı değiştirmiş olabilir: kayıtlı değerler esas alınır.
      loadSettings().then((s) => {
        applyTheme(s.theme);
        applyPalette(s.palette);
      }).catch(() => {});
      if (r.flagged > 0) toast({ text: `Veri paketi güncellendi: ${r.flagged} kaydın kaynağında yeni değer var. Kayıtlarda işaretlendi.` }, 8000);
      if (r.autoBackup === "needs-permission") toast({ text: "Otomatik yedek için klasör izni gerekiyor: Yedekleme sayfasından izin verin." }, 8000);
    });
    return () => mq.removeEventListener("change", onChange);
  }, []);
  if (!state) return <Spinner label="Platewise açılıyor" />;
  if (state.error)
    return (
      <div className="mx-auto max-w-md p-6 pt-16">
        <Notice tone="error" title="Yerel veritabanı açılamadı">
          {state.error} Tarayıcının gizli penceresinde ya da depolamanın kapalı olduğu bir modda olabilirsiniz. Verileriniz silinmedi; normal pencerede yeniden açın.
        </Notice>
      </div>
    );
  // İlk açılışta (ya da Ayarlar'dan istenince) profil ve hedef soruları tam ekran gösterilir.
  if (route.path === "/baslangic" || (!isOnboarded() && route.path === "/"))
    return (
      <>
        <OnboardingPage />
        <Toasts />
      </>
    );
  return (
    <Shell>
      <Suspense fallback={<Spinner />}>
        <Router />
      </Suspense>
      <Toasts />
      <UpdatePrompt />
    </Shell>
  );
}
