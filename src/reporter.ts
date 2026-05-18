import { join } from "node:path";
import { writeJson, writeMarkdown } from "./writer.js";
import type { CrawlerConfig, CrawlReport, LinkRecord, PageClass } from "./types.js";

const SECTION_ORDER: Array<{ label: string; classes: PageClass[] }> = [
  { label: "Homepage", classes: ["homepage"] },
  { label: "Visit", classes: ["contact"] },
  { label: "Locations", classes: ["location"] },
  { label: "Watch & Resources", classes: ["sermon_or_message", "devotional"] },
  { label: "Ministries", classes: ["ministry"] },
  { label: "Events & Sign-Ups", classes: ["event"] },
  { label: "Giving", classes: ["giving"] },
  { label: "Jobs", classes: ["job"] },
  { label: "Other", classes: ["general_page"] },
];

export function writeReports(opts: {
  outputDir: string;
  cfg: CrawlerConfig;
  records: LinkRecord[];
  report: CrawlReport;
  skipped: LinkRecord[];
  dryRun: boolean;
}): void {
  const { outputDir, records, report, skipped, dryRun } = opts;

  writeJson(join(outputDir, "links.json"), records);
  writeJson(join(outputDir, "crawl-report.json"), report);
  writeJson(join(outputDir, "skipped-urls.json"), skipped);

  const successful = records.filter((r) => r.output_path && !r.skipped_reason);

  const sections = SECTION_ORDER.map((sec) => ({
    label: sec.label,
    rows: successful.filter((r) => sec.classes.includes(r.content_type)),
  }));

  const lines: string[] = [];
  lines.push("# Ada Bible Markdown Mirror — Index", "");
  if (dryRun) {
    lines.push("> **Dry-run output** — no Markdown bodies were saved.", "");
  }
  lines.push("## Crawl summary", "");
  lines.push(`- Start URL: ${report.start_url}`);
  lines.push(`- Started: ${report.crawl_started_at}`);
  lines.push(`- Finished: ${report.crawl_finished_at}`);
  lines.push(`- Sitemaps fetched: ${report.sitemaps_fetched} (${report.sitemap_urls_discovered} URLs discovered)`);
  lines.push(`- Pages attempted: ${report.pages_attempted}`);
  lines.push(`- Pages saved: ${report.pages_successful}`);
  lines.push(`- Pages failed: ${report.pages_failed}`);
  lines.push(`- Pages skipped: ${report.pages_skipped}`);
  lines.push(`- Pages skipped (noindex): ${report.pages_noindex_skipped}`);
  lines.push(`- Pages skipped (canonical dup): ${report.canonical_dedup_skipped}`);
  lines.push(`- Duplicate bodies detected: ${report.duplicate_pages_detected}`);
  lines.push(`- Retries (transient): ${report.retries_total}`);
  lines.push(`- robots.txt: ${report.robots_status}`);
  lines.push("");

  for (const sec of sections) {
    if (sec.rows.length === 0) continue;
    lines.push(`## ${sec.label}`, "");
    for (const r of sec.rows) {
      const rel = r.output_path
        ? r.output_path.replace(/^.*?mirror[\/\\]/, "").replace(/\\/g, "/")
        : "";
      const title = r.title || r.normalized_url;
      lines.push(`- [${title}](${rel}) — <${r.source_url}>`);
    }
    lines.push("");
  }

  if (report.errors.length > 0) {
    lines.push("## Errors", "");
    for (const e of report.errors) lines.push(`- \`${e.url}\` — ${e.message}`);
    lines.push("");
  }

  writeMarkdown(join(outputDir, "index.md"), lines.join("\n"));
}
