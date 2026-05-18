import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { classifyOutputSubdir } from "./classifier.js";
import { slugFromUrl } from "./urlUtils.js";
import type { PageClass } from "./types.js";

// Map subdir → URL path prefixes whose leading segment is redundant when
// the file already lives in that subdir. e.g. mirror/locations/{bella-vista}.md
// instead of mirror/locations/locations_bella-vista.md.
const SUBDIR_PREFIX_STRIP: Record<string, string[]> = {
  locations: ["locations", "campuses", "campus"],
  ministries: ["ministries"],
  watch: ["watch", "messages", "sermons", "series"],
  resources: ["beyond-the-weekend", "btw", "devotionals"],
};

export function outputPathFor(url: string, cls: PageClass, outputDir: string): string {
  const slug = slugFromUrl(url);
  if (cls === "homepage" || slug === "index") {
    return join(outputDir, "index.md");
  }
  const sub = classifyOutputSubdir(cls);
  const segments = slug.split("/");
  const strips = SUBDIR_PREFIX_STRIP[sub] ?? [];
  // Strip when the leading segment is a section-prefix word. This covers both
  // /locations/bella-vista (multi-segment) and /campuses (single-segment landing).
  if (strips.includes(segments[0])) {
    segments.shift();
  }
  if (segments.length === 0) {
    return join(outputDir, sub, "index.md");
  }
  const safeSlug = segments.join("_");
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
