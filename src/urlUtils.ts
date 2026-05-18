import type { CrawlerConfig } from "./types.js";

export function normalizeUrl(input: string, trackingParams: string[] = []): string {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return input;
  }
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  for (const p of trackingParams) {
    u.searchParams.delete(p);
  }
  const sortedKeys = Array.from(u.searchParams.keys()).sort();
  const next = new URLSearchParams();
  for (const k of sortedKeys) {
    const vals = u.searchParams.getAll(k).filter((v) => v.length > 0);
    for (const v of vals) next.append(k, v);
  }
  u.search = next.toString() ? `?${next.toString()}` : "";
  if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
    u.pathname = u.pathname.replace(/\/+$/, "");
  }
  return u.toString();
}

export function isInternal(url: string, allowedHosts: string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return allowedHosts.some((h) => host === h.toLowerCase());
  } catch {
    return false;
  }
}

export function isBlockedHost(url: string, blockedHosts: string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return blockedHosts.some((h) => host === h.toLowerCase() || host.endsWith(`.${h.toLowerCase()}`));
  } catch {
    return false;
  }
}

export function isBlockedPath(url: string, patterns: string[]): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return patterns.some((p) => path.includes(p.toLowerCase()));
  } catch {
    return false;
  }
}

export function isAssetUrl(url: string, exts: string[]): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return exts.some((e) => path.endsWith(e.toLowerCase()));
  } catch {
    return false;
  }
}

export function shouldSkipScheme(url: string): boolean {
  return /^(mailto:|tel:|javascript:|sms:|whatsapp:)/i.test(url);
}

export function resolveLink(base: string, href: string): string | null {
  if (!href || shouldSkipScheme(href)) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

export function slugFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/+|\/+$/g, "");
    if (!path) return "index";
    const slug = path
      .toLowerCase()
      .replace(/[^a-z0-9/\-_]/g, "-")
      .replace(/-+/g, "-")
      .replace(/\/-?/g, "/")
      .replace(/^-+|-+$/g, "");
    return slug || "index";
  } catch {
    return "page";
  }
}

export function urlToOutputPath(url: string, outputDir: string): string {
  const slug = slugFromUrl(url);
  const segments = slug.split("/").filter(Boolean);
  if (segments.length === 0) return `${outputDir}/index.md`;
  return `${outputDir}/pages/${segments.join("/")}.md`;
}

export function filterUrl(url: string, cfg: CrawlerConfig): {
  ok: boolean;
  reason?: string;
} {
  if (shouldSkipScheme(url)) return { ok: false, reason: "non-http-scheme" };
  if (isAssetUrl(url, cfg.skipExtensions)) return { ok: false, reason: "asset-extension" };
  // Check explicit host blocklist BEFORE the allow-list check so subdomains we
  // intentionally exclude (e.g. my.adabible.org) get the more informative reason.
  if (isBlockedHost(url, cfg.blockedHosts)) return { ok: false, reason: "blocked-host" };
  if (!isInternal(url, cfg.allowedHosts)) return { ok: false, reason: "external-host" };
  if (isBlockedPath(url, cfg.blockedPathPatterns)) return { ok: false, reason: "blocked-path" };
  return { ok: true };
}
