// Sabit adres, IndexedDB ve çevrimdışı önbelleğin açılışlar arasında korunmasını sağlar.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { preview } from "vite";
import { createServer, createConnection } from "node:net";
import { once } from "node:events";

const host = "127.0.0.1";
const port = 45181;
const url = `http://${host}:${port}/`;
const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA]
  .filter(Boolean)
  .map((root) => join(root, "Microsoft", "Edge", "Application", "msedge.exe"))
  .find((file) => existsSync(file));
if (!edge) throw new Error("Microsoft Edge bulunamadı.");

function openApp() {
  const app = spawn(edge, [`--app=${url}`], { stdio: "ignore", detached: true });
  app.unref();
}

// İkinci tıklamada penceresini ilk süreç açar. Portu başka uygulama
// kullanıyorsa strictPort nedeniyle o adrese hiç gidilmez.
const pipe = String.raw`\\.\pipe\local.tabak.app.45181`;
let ready = false;
const control = createServer((socket) => {
  socket.end();
  if (ready) openApp();
});
try {
  control.listen(pipe);
  await once(control, "listening");
} catch (error) {
  if (error.code !== "EADDRINUSE") throw error;
  const client = createConnection(pipe);
  await once(client, "connect");
  client.end();
}

if (control.listening) {
  try {
    const server = await preview({
      configFile: false,
      preview: { host, port, strictPort: true, cors: false, open: false },
    });
    // İlk yüklemeden sonra dosyaları PWA sunar. Sürekli çalışan servis gerekmez.
    const idle = setTimeout(() => {
      control.close();
      void server.close();
    }, 120_000);
    server.httpServer.on("request", () => idle.refresh());
    ready = true;
    openApp();
  } catch (error) {
    control.close();
    throw error;
  }
}
