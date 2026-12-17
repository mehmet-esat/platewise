// Basit hash yönlendirici: GitHub Pages / dosya sunucusu gerektirmeden her yerde çalışır.
import { useSyncExternalStore } from "react";

export interface Route {
  path: string;
  parts: string[];
  query: URLSearchParams;
}

function parse(): Route {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  return { path, parts: path.split("/").filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs ?? "") };
}

let current = typeof location !== "undefined" ? parse() : { path: "/", parts: [], query: new URLSearchParams() };
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    current = parse();
    listeners.forEach((l) => l());
  });
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  );
}

let depth = 0;

export function go(path: string, opts: { replace?: boolean } = {}) {
  const url = "#" + path;
  if (!opts.replace) depth++;
  if (opts.replace) {
    history.replaceState(null, "", url);
    current = parse();
    listeners.forEach((l) => l());
  } else location.hash = path;
}

export function back(fallback = "/") {
  if (depth > 0) {
    depth--;
    history.back();
  } else go(fallback, { replace: true });
}

export const href = (path: string) => "#" + path;
