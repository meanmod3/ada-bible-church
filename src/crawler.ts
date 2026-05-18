import { setTimeout as sleep } from "node:timers/promises";
import { CrawlQueue } from "./queue.js";
import { Renderer } from "./renderer.js";
import { extractContent } from "./extractor.js";
import { classifyUrl } from "./classifier.js";
import { filterUrl, normalizeUrl, slugFromUrl } from "./urlUtils.js";
import { outputPathFor, writeMarkdown, writeRawHtml } from "./writer.js";
import { buildMarkdownDocument } from "./markdown.js";
import { fetchRobotsStatus, isDisallowedByRobots } from "./robots.js";
import { writeReports } from "./reporter.js";
import type {
  CrawlReport,
  CrawlerConfig,
  LinkRecord,
  PageClass,
  QueueItem,
} from "./types.js";

export async function runCrawl(cfg: CrawlerConfig, dryRun: boolean): Promise<void> {
  const startedAt = new Date().toISOString();
  const queue = new CrawlQueue();
  const records: LinkRecord[] = [];
  const skipped: LinkRecord[] = [];
  const errors: Array<{ url: string; message: string }> = [];
  const warnings: Array<{ url: string; message: string }> = [];
  const contentHashes = new Map<string, string>();
  let pagesSuccessful = 0;
  let pagesFailed = 0;
  let duplicatePages = 0;

  // robots.txt check
  let robotsBody: string | null = null;
  let robotsStatus: CrawlReport["robots_status"] = "skipped";
  if (cfg.respectRobotsTxt) {
    const r = await fetchRobotsStatus(cfg.startUrl, cfg.userAgent);
    robotsStatus = r.status;
    robotsBody = r.body;
    console.log(`[robots] ${robotsStatus}`);
  }

  const startNorm = normalizeUrl(cfg.startUrl, cfg.trackingParams);
  queue.enqueue({ url: startNorm, depth: 0, discoveredFrom: null });

  // Dry-run still renders so we can discover real links — we just skip writes.
  const renderer = new Renderer(cfg);
  console.log("[renderer] launching Playwright Chromium...");
  await renderer.start();

  try {
    while (true) {
      const item = queue.dequeue();
      if (!item) break;
      if (queue.visitedCount() >= cfg.maxPages) break;
      if (queue.hasVisited(item.url)) continue;
      queue.markVisited(item.url);

      const filter = filterUrl(item.url, cfg);
      if (!filter.ok) {
        const cls = mapSkipReason(filter.reason);
        skipped.push(buildSkipped(item, cls, filter.reason || "filtered"));
        continue;
      }

      if (cfg.respectRobotsTxt && isDisallowedByRobots(item.url, robotsBody)) {
        skipped.push(buildSkipped(item, "skipped_private", "robots-disallow"));
        continue;
      }

      const cls = classifyUrl(item.url);
      console.log(`[crawl] depth=${item.depth} cls=${cls} ${item.url}`);

      try {
        const { html, statusCode, finalUrl } = await renderer.fetch(item.url);

        if (!dryRun && cfg.saveRawHtml) writeRawHtml(cfg.outputDir, item.url, html);

        const finalNorm = normalizeUrl(finalUrl, cfg.trackingParams);
        if (finalNorm !== item.url && queue.hasVisited(finalNorm)) {
          warnings.push({ url: item.url, message: `redirect to already-visited ${finalNorm}` });
          continue;
        }
        queue.markVisited(finalNorm);

        const extracted = extractContent(html, finalUrl, cfg.allowedHosts);

        // Dedup by body hash.
        const previous = contentHashes.get(extracted.contentHash);
        if (previous) {
          duplicatePages++;
          warnings.push({ url: item.url, message: `duplicate body of ${previous}` });
        } else {
          contentHashes.set(extracted.contentHash, item.url);
        }

        const fm = {
          source_url: item.url,
          title: extracted.title,
          description: extracted.description,
          crawl_date: new Date().toISOString().slice(0, 10),
          content_type: cls,
          depth: item.depth,
          canonical_url: extracted.canonicalUrl,
        };
        const doc = buildMarkdownDocument(fm, extracted.bodyMarkdown);
        const outPath = outputPathFor(item.url, cls, cfg.outputDir);
        if (!dryRun) writeMarkdown(outPath, doc);

        records.push({
          source_url: item.url,
          normalized_url: finalNorm,
          output_path: dryRun ? null : outPath,
          title: extracted.title,
          status_code: statusCode,
          content_type: cls,
          discovered_from: item.discoveredFrom,
          internal_links: extracted.internalLinks,
          external_links: extracted.externalLinks,
        });
        pagesSuccessful++;

        // Enqueue discovered internal links if within depth.
        if (item.depth < cfg.maxDepth) {
          for (const link of extracted.internalLinks) {
            const norm = normalizeUrl(link, cfg.trackingParams);
            const f = filterUrl(norm, cfg);
            if (!f.ok) {
              if (!queue.hasVisited(norm)) {
                skipped.push(buildSkipped({ url: norm, depth: item.depth + 1, discoveredFrom: item.url }, mapSkipReason(f.reason), f.reason || "filtered"));
                queue.markVisited(norm);
              }
              continue;
            }
            queue.enqueue({ url: norm, depth: item.depth + 1, discoveredFrom: item.url });
          }
        }

        await sleep(cfg.delayMs);
      } catch (err) {
        pagesFailed++;
        const msg = err instanceof Error ? err.message : String(err);
        errors.push({ url: item.url, message: msg });
        console.error(`[error] ${item.url}: ${msg}`);
      }
    }
  } finally {
    await renderer.stop();
  }

  const finishedAt = new Date().toISOString();
  const report: CrawlReport = {
    crawl_started_at: startedAt,
    crawl_finished_at: finishedAt,
    start_url: cfg.startUrl,
    pages_attempted: pagesSuccessful + pagesFailed,
    pages_successful: pagesSuccessful,
    pages_failed: pagesFailed,
    pages_skipped: skipped.length,
    duplicate_pages_detected: duplicatePages,
    robots_status: robotsStatus,
    errors,
    warnings,
    config: cfg,
    dry_run: dryRun,
  };

  writeReports({
    outputDir: cfg.outputDir,
    cfg,
    records,
    report,
    skipped,
    dryRun,
  });

  console.log(`[done] saved=${pagesSuccessful} failed=${pagesFailed} skipped=${skipped.length} dup=${duplicatePages}`);
}

function mapSkipReason(reason?: string): PageClass {
  switch (reason) {
    case "external-host": return "skipped_external";
    case "blocked-host":
    case "blocked-path":
    case "robots-disallow":
      return "skipped_private";
    case "asset-extension":
      return "skipped_asset";
    case "non-http-scheme":
      return "skipped_form_flow";
    default:
      return "skipped_external";
  }
}

function buildSkipped(item: QueueItem, cls: PageClass, reason: string): LinkRecord {
  return {
    source_url: item.url,
    normalized_url: item.url,
    output_path: null,
    title: null,
    status_code: null,
    content_type: cls,
    discovered_from: item.discoveredFrom,
    internal_links: [],
    external_links: [],
    skipped_reason: reason,
  };
}
