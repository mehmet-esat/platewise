import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Keyboard, Loader2 } from "lucide-react";
import { parseBarcode, BarcodeError } from "@/core/barcode.ts";
import { userFoodByBarcode } from "@/data/repo.ts";
import { refFoodByBarcode } from "@/data/refstore.ts";
import { cachedOffProduct, fetchOffProduct } from "@/data/off-live.ts";
import { go, useRoute } from "@/app/router.ts";
import { Button, Card, Notice, PageHeader, TextField } from "@/ui/kit.tsx";

type Phase = { kind: "idle" } | { kind: "camera" } | { kind: "looking"; code: string; step: string } | { kind: "error"; text: string; code?: string };

interface Detector {
  detect(src: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>;
}

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code"];

async function makeDetector(): Promise<Detector> {
  const native = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (native) {
    const supported = await native.getSupportedFormats().catch(() => [] as string[]);
    if (FORMATS.every((f) => supported.includes(f))) return new native({ formats: FORMATS });
  }
  // Tarayıcıda yoksa zxing-wasm; WASM dosyası uygulamayla birlikte gelir (CDN'e gidilmez).
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([import("barcode-detector/ponyfill"), import("zxing-wasm/reader/zxing_reader.wasm?url")]);
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) } });
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector;
}

export function BarcodePage() {
  const route = useRoute();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [manual, setManual] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const session = useRef(0);
  const busy = useRef(false);
  const canCamera = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

  const stop = () => {
    session.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  useEffect(() => stop, []);

  const pass = (extra: Record<string, string>) => {
    const p = new URLSearchParams(route.query);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.toString();
  };

  const lookup = async (raw: string, format?: string) => {
    if (busy.current) return;
    busy.current = true;
    let code: string;
    try {
      code = parseBarcode(raw, format).code;
    } catch (e) {
      stop();
      busy.current = false;
      setPhase({ kind: "error", text: e instanceof BarcodeError ? e.message : String(e) });
      return;
    }
    stop();
    try {
      setPhase({ kind: "looking", code, step: "Kendi etiketleriniz" });
      const mine = await userFoodByBarcode(code);
      if (mine) return go(`/besin/${encodeURIComponent(mine.id)}?${pass({})}`, { replace: true });
      setPhase({ kind: "looking", code, step: "Yerel ürün veritabanı" });
      const local = (await refFoodByBarcode(code)) ?? (await cachedOffProduct(code));
      if (local) return go(`/besin/${encodeURIComponent(local.id)}?${pass({})}`, { replace: true });
      setPhase({ kind: "looking", code, step: "Open Food Facts" });
      const r = await fetchOffProduct(code);
      if (r.status === "found") return go(`/besin/${encodeURIComponent(r.food.id)}?${pass({})}`, { replace: true });
      if (r.status === "invalid") {
        setPhase({ kind: "error", code, text: `"${r.name}" Open Food Facts'te var ama değerleri doğrulamadan geçmedi (${r.reasons.join(" ")}). Etiketi kendiniz girin.` });
        return;
      }
      setPhase({ kind: "error", code, text: "Bu barkod hiçbir kaynakta bulunamadı. Etiketi girerseniz bir dahaki sefere doğrudan açılır." });
    } catch (e) {
      setPhase({ kind: "error", code, text: e instanceof Error ? e.message : String(e) });
    } finally {
      busy.current = false;
    }
  };

  const start = async () => {
    const current = ++session.current;
    try {
      setPhase({ kind: "camera" });
      const det = await makeDetector();
      if (current !== session.current) return;
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (current !== session.current || !video.current) {
        s.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = s;
      const v = video.current;
      v.srcObject = s;
      await v.play();
      const tick = async () => {
        if (current !== session.current) return;
        try {
          if (v.readyState >= 2) {
            const found = await det.detect(v);
            if (current !== session.current) return;
            if (found[0]) return lookup(found[0].rawValue, found[0].format);
          }
        } catch {
          /* tek karelik hata: sonraki karede yeniden denenir */
        }
        setTimeout(() => requestAnimationFrame(tick), 120);
      };
      tick();
    } catch (e) {
      if (current !== session.current) return;
      stop();
      const name = (e as DOMException)?.name;
      setPhase({ kind: "error", text: name === "NotAllowedError" ? "Kamera izni verilmedi. Ayarlardan izin verebilir ya da barkodu elle yazabilirsiniz." : name === "NotFoundError" ? "Bu cihazda kamera bulunamadı. Barkodu elle yazın." : `Kamera açılamadı: ${e instanceof Error ? e.message : String(e)}` });
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Barkod tara" sub="EAN-13, EAN-8, UPC ve GS1 QR" backTo="/ekle" />
      <Card className="overflow-hidden">
        <div className="relative aspect-[4/3] bg-[#120d19]">
          <video ref={video} className="absolute inset-0 size-full object-cover" playsInline muted aria-label="Kamera görüntüsü" />
          {phase.kind === "camera" && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-[38%] w-[78%] rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}
          {phase.kind !== "camera" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/85">
              {phase.kind === "looking" ? (
                <div className="flex flex-col items-center gap-2" role="status">
                  <Loader2 className="size-7 animate-spin" aria-hidden />
                  <div className="num text-lg font-semibold">{phase.code}</div>
                  <div className="text-[13px]">{phase.step} aranıyor…</div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  {canCamera ? <Camera className="size-9" aria-hidden /> : <CameraOff className="size-9" aria-hidden />}
                  {canCamera ? (
                    <Button variant="primary" className="!bg-white !text-[#1c1530]" onClick={start}>
                      Kamerayı aç
                    </Button>
                  ) : (
                    <p className="text-[13.5px]">Kamera bu bağlantıda kullanılamıyor (HTTPS gerekir). Barkodu aşağıya yazın.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {phase.kind === "camera" && (
          <div className="flex justify-center p-3">
            <Button variant="ghost" onClick={() => (stop(), setPhase({ kind: "idle" }))}>
              Kamerayı kapat
            </Button>
          </div>
        )}
      </Card>
      {phase.kind === "error" && (
        <div className="mt-3 flex flex-col gap-2">
          <Notice tone="warn" live>{phase.text}</Notice>
          {phase.code && (
            <Button variant="primary" onClick={() => go(`/etiket/yeni?${pass({ barkod: phase.code! })}`, { replace: true })}>
              Etiketi gir
            </Button>
          )}
        </div>
      )}
      <Card className="mt-4 p-4">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) lookup(manual.trim());
          }}
        >
          <div className="flex-1">
            <TextField label="Barkodu elle yaz" value={manual} onChange={(v) => setManual(v.replace(/\D/g, ""))} inputMode="numeric" maxLength={14} placeholder="8690000000000" />
          </div>
          <Button type="submit" variant="soft" disabled={manual.trim().length < 8}>
            <Keyboard className="size-4" /> Ara
          </Button>
        </form>
        <p className="mt-2 text-[12px] leading-4 text-ink-3">Arama sırası: kendi etiketleriniz → uygulamadaki Türkiye ürünleri → Open Food Facts (internet gerekir, hesap gerekmez).</p>
      </Card>
    </div>
  );
}
