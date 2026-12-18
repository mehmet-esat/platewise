import type { CapacitorConfig } from "@capacitor/cli";

export default {
  appId: "local.tabak.app",
  appName: "Platewise",
  webDir: "dist",
  // Eklenti çağrıları yedek ve CSV içeriği taşıyabilir.
  loggingBehavior: "none",
} satisfies CapacitorConfig;
