// Build-time data loaders. Pulls crawl artifacts from ../mirror/.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIRROR_ROOT = resolve(__dirname, "../../../mirror");

export type CrawlReport = {
  crawl_started_at: string;
  crawl_finished_at: string;
  start_url: string;
  pages_attempted: number;
  pages_successful: number;
  pages_failed: number;
  pages_skipped: number;
  pages_noindex_skipped: number;
  duplicate_pages_detected: number;
  canonical_dedup_skipped: number;
  robots_status: string;
  sitemap_urls_discovered: number;
  sitemaps_fetched: number;
  retries_total: number;
  errors: Array<{ url: string; message: string }>;
  warnings: Array<{ url: string; message: string }>;
  dry_run: boolean;
};

export type LinkRecord = {
  source_url: string;
  normalized_url: string;
  output_path: string | null;
  title: string | null;
  status_code: number | null;
  content_type: string;
  discovered_from: string | null;
  internal_links: string[];
  external_links: string[];
  skipped_reason?: string;
  canonical_url?: string | null;
  noindex?: boolean;
  schema_types?: string[];
};

export function loadReport(): CrawlReport {
  return JSON.parse(readFileSync(resolve(MIRROR_ROOT, "crawl-report.json"), "utf-8"));
}

export function loadLinks(): LinkRecord[] {
  return JSON.parse(readFileSync(resolve(MIRROR_ROOT, "links.json"), "utf-8"));
}

export function loadAuditMarkdown(): string {
  return readFileSync(resolve(MIRROR_ROOT, "content-audit.md"), "utf-8");
}

export function loadCrawlerConfig(): { version: string; commitShort: string } {
  // We don't ship git in CI build output reliably; just return placeholders.
  // The mirror frontmatter has crawl_date so the audit shows when data was captured.
  return { version: "0.1.0", commitShort: "—" };
}

export function classDistribution(links: LinkRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of links) {
    if (l.skipped_reason) continue;
    out[l.content_type] = (out[l.content_type] || 0) + 1;
  }
  return out;
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toISOString().slice(0, 10);
  } catch {
    return iso;
  }
}
