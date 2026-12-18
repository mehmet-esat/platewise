import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { autoBackupSupported, runAutoBackup } from "@/data/autobackup.ts";
import { exportText } from "@/data/export.ts";

vi.mock("@capacitor/filesystem", () => ({
  Filesystem: { writeFile: vi.fn() },
  Directory: { Cache: "CACHE" },
  Encoding: { UTF8: "utf8" },
}));
vi.mock("@capacitor/share", () => ({ Share: { share: vi.fn() } }));

describe("Android dışa aktarma", () => {
  const uri = "file:///cache/exports/deneme/tabak.json";
  beforeEach(() => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each(["json", "csv"])("%s dosyasını UTF-8 olarak özel önbellekten paylaşır", async (ext) => {
    vi.mocked(Share.share).mockResolvedValueOnce({});
    expect(await exportText(`tabak.${ext}`, "öğün")).toBe("shared");
    expect(Filesystem.writeFile).toHaveBeenCalledWith({
      path: expect.stringMatching(new RegExp(`^exports/[^/]+/tabak\\.${ext}$`)),
      directory: Directory.Cache, data: "öğün", encoding: Encoding.UTF8, recursive: true,
    });
    expect(Share.share).toHaveBeenCalledWith(expect.objectContaining({ files: [uri] }));
  });

  it("iptali başarılı paylaşım olarak bildirmez", async () => {
    vi.mocked(Share.share).mockRejectedValueOnce(new Error("Share canceled"));
    expect(await exportText("tabak.json", "{}")).toBe("cancelled");
  });

  it("dosya yazılamazsa paylaşımı açmaz", async () => {
    vi.mocked(Filesystem.writeFile).mockRejectedValueOnce(new Error("Alan yok"));
    await expect(exportText("tabak.json", "{}")).rejects.toThrow("Alan yok");
    expect(Share.share).not.toHaveBeenCalled();
  });

  it("WebView klasör seçiciyi sunsa da otomatik yedek başlatmaz", async () => {
    vi.stubGlobal("showDirectoryPicker", vi.fn());
    expect(autoBackupSupported()).toBe(false);
    expect(await runAutoBackup()).toBe("unsupported");
  });
});
