import { Capacitor } from "@capacitor/core";

export async function exportText(name: string, text: string, type = "application/json") {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    // Paylaşımı alan uygulama dosyayı menü kapandıktan sonra da okuyabilir.
    const { uri } = await Filesystem.writeFile({
      directory: Directory.Cache,
      path: `exports/${crypto.randomUUID()}/${name}`,
      data: text,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    try {
      await Share.share({ files: [uri], dialogTitle: "Dosyayı kaydet veya paylaş" });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.message === "Share canceled") return "cancelled";
      throw error;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
