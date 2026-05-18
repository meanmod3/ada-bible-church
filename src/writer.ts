import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { classifyOutputSubdir } from "./classifier.js";
import { slugFromUrl } from "./urlUtils.js";
import type { PageClass } from "./types.js";

export function outputPathFor(url: string, cls: PageClass, outputDir: string): string {
  const slug = slugFromUrl(url);
  if (cls === "homepage" || slug === "index") {
    return join(outputDir, "index.md");
  }
  const sub = classifyOutputSubdir(cls);
  const safeSlug = slug.replace(/\//g, "_");
  return join(outputDir, sub, `${safeSlug}.md`);
}

export function writeMarkdown(absPath: string, content: string): void {
  mkdirSync(dirname(absPath), { recursive: true });
  writeFileSync(absPath, content, "utf-8");
}

export function writeJson(absPath: string, value: unknown): void {
  mkdirSync(dirname(absPath), { recursive: true });
  writeFileSync(absPath, JSON.stringify(value, null, 2), "utf-8");
}

export function writeRawHtml(outputDir: string, url: string, html: string): string {
  const slug = slugFromUrl(url).replace(/\//g, "_");
  const path = join(outputDir, "raw", `${slug || "index"}.html`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html, "utf-8");
  return path;
}
