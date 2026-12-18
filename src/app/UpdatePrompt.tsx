// Yeni sürüm hazır olduğunda kullanıcıya sorar; sayfa kendiliğinden yenilenmez (yarım giriş kaybolmasın).
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/ui/kit.tsx";
import { Capacitor } from "@capacitor/core";

export function UpdatePrompt() {
  const [update, setUpdate] = useState<null | ((reload?: boolean) => Promise<void>)>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => {
    if (Capacitor.isNativePlatform() || import.meta.env.DEV || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    import("virtual:pwa-register").then(({ registerSW }) => {
      if (cancelled) return;
      const fn = registerSW({
        onNeedRefresh: () => setUpdate(() => fn),
        onOfflineReady: () => setOfflineReady(true),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 5000);
    return () => clearTimeout(t);
  }, [offlineReady]);
  if (!update && !offlineReady) return null;
  return (
    <div className="fixed inset-x-0 top-[max(env(safe-area-inset-top),12px)] z-50 flex justify-center px-4">
      <div role="status" className="flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-[14px] shadow-[var(--shadow-lift)]">
        <RefreshCw className="size-5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">{update ? "Platewise'ın yeni sürümü hazır." : "Platewise artık internetsiz de çalışır."}</span>
        {update && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setUpdate(null)}>
              Sonra
            </Button>
            <Button size="sm" variant="primary" onClick={() => update(true)}>
              Güncelle
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
