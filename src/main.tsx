import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/app.css";
import { App } from "./app/App.tsx";
import { Capacitor } from "@capacitor/core";

if (Capacitor.getPlatform() === "android") {
  void import("@capacitor/app").then(({ App: android }) =>
    android.addListener("backButton", ({ canGoBack }) => {
      const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (dialog) dialog.close();
      else if (document.querySelector('[role="menu"]')) window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      else if (canGoBack) history.back();
      else void android.minimizeApp();
    }),
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
