import { setTimeout as sleep } from "node:timers/promises";
import { CrawlQueue } from "./queue.js";
import { Renderer } from "./renderer.js";
import { extractContent } from "./extractor.js";
import { classifyUrl } from "./classifier.js";
import { filterUrl, normalizeUrl } from "./urlUtils.js";
import { outputPathFor, writeMarkdown, writeRawHtml } from "./writer.js";
import { buildMarkdownDocument } from "./markdown.js";
import { fetchRobotsStatus, isDisallowedByRobots } from "./robots.js";
import { classifySitemapSource, discoverFromSitemaps } from "./sitemap.js";
import { writeReports } from "./reporter.js";
import type {
  CrawlReport,
  CrawlerConfig,
  LinkRecord,
  PageClass,
  QueueItem,
} from "./types.js";

// Upgrade a URL-pattern-based classification using JSON-LD @type signals.
// E.g. a flat URL like /youaskedforit on adabible.org carries @type="WebPage"
// but its sermon-sitemap source AND its CreativeWorkSeries schema reveal it's
// really a sermon series. The order of precedence:
//   1. URL pattern (strongest when paths are hierarchical)
//   2. Sitemap source (strongest signal on flat-URL sites)
//   3. JSON-LD @type (refines general_page)
function refineClassification(
  urlCls: PageClass,
  sitemapCls: string | null,
  schemaTypes: string[],
): PageClass {
  // Sitemap source: only override when URL says general_page (don't downgrade
  // a stronger URL match like /locations/ada to a vague sitemap class).
  if (urlCls === "general_page" && sitemapCls) {
    return sitemapCls as PageClass;
  }
  // Schema-based refinement.
  if (urlCls === "general_page" && schemaTypes.length > 0) {
    const tset = schemaTypes.map((t) => t.toLowerCase());
    if (tset.some((t) => t.includes("sermon") || t === "videoobject" || t === "podcastepisode")) {
      return "sermon_or_message";
    }
    if (tset.some((t) => t === "event")) return "event";
    if (tset.some((t) => t === "jobposting")) return "job";
    if (tset.some((t) => t === "place" || t === "localbusiness" || t === "religiousorganization")) {
      return "location";
    }
    if (tset.some((t) => t === "blogposting" || t === "article")) {
      return "devotional";
    }
  }
  return urlCls;
}

export async function runCrawl(cfg: CrawlerConfig, dryRun: boolean): Promise<void> {
  const startedAt = new Date().toISOString();
  const queue = new CrawlQueue();
  const records: LinkRecord[] = [];
  const skipped: LinkRecord[] = [];
  const errors: Array<{ url: string; message: string }> = [];
  const warnings: Array<{ url: string; message: string }> = [];
  const contentHashes = new Map<string, string>();
  const canonicalsSaved = new Map<string, string>(); // canonical_url -> source url that saved it
  let pagesSuccessful = 0;
  let pagesFailed = 0;
  let pagesNoindexSkipped = 0;
  let duplicatePages = 0;
  let canonicalDedupSkipped = 0;
  let retriesTotal = 0;

  // robots.txt check
  let robotsBody: string | null = null;
  let robotsStatus: CrawlReport["robots_status"] = "skipped";
  if (cfg.respectRobotsTxt) {
    const r = await fetchRobotsStatus(cfg.startUrl, cfg.userAgent);
    robotsStatus = r.status;
    robotsBody = r.body;
    console.log(`[robots] ${robotsStatus}`);
  }

  // Sitemap seeding (huge coverage boost).
  console.log("[sitemap] discovering...");
  const sitemapResult = await discoverFromSitemaps({
    robotsBody,
    startUrl: cfg.startUrl,
    userAgent: cfg.userAgent,
  });
  console.log(`[sitemap] fetched=${sitemapResult.fetched_sitemaps} urls=${sitemapResult.urls.length}`);

  const startNorm = normalizeUrl(cfg.startUrl, cfg.trackingParams);
  queue.enqueue({ url: startNorm, depth: 0, discoveredFrom: null });

  // Priority seeds enqueued BEFORE sitemap content so guaranteed-coverage
  // landing pages (visit/contact/giving/campuses/ministries) are never starved.
  let prioritySeedsAccepted = 0;
  for (const u of cfg.prioritySeeds) {
    const norm = normalizeUrl(u, cfg.trackingParams);
    const f = filterUrl(norm, cfg);
    if (!f.ok) continue;
    if (queue.enqueue({ url: norm, depth: 1, discoveredFrom: "priority-seed" })) {
      prioritySeedsAccepted++;
    }
  }
  if (prioritySeedsAccepted > 0) {
    console.log(`[priority-seeds] ${prioritySeedsAccepted} URLs enqueued`);
  }

  // Per-URL sitemap source for classification override on flat-URL sites.
  const normToSource = new Map<string, string>();
  for (const u of sitemapResult.urls) {
    const norm = normalizeUrl(u, cfg.trackingParams);
    const src = sitemapResult.url_source.get(u);
    if (src) normToSource.set(norm, src);
    const f = filterUrl(norm, cfg);
    if (!f.ok) continue;
    queue.enqueue({ url: norm, depth: 1, discoveredFrom: src || "sitemap" });
  }

  // Dry-run still renders so we can discover real links — we just skip writes.
  const renderer = new Renderer(cfg);
  console.log("[renderer] launching Playwright Chromium...");
  await renderer.start();

  try {
    while (true) {
      const item = queue.dequeue();
      if (!item) break;
      // Cap by pages actually ATTEMPTED, not by the dedup-set size.
      // The dedup set is inflated by filtered link counts which previously
      // terminated the crawl prematurely.
      if (pagesSuccessful + pagesFailed >= cfg.maxPages) break;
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

      const urlCls = classifyUrl(item.url);
      const sitemapSource = normToSource.get(item.url) || null;
      const sitemapCls = sitemapSource ? classifySitemapSource(sitemapSource) : null;
      // We don't have JSON-LD yet — refine again after extraction.
      const provisionalCls = refineClassification(urlCls, sitemapCls, []);
      console.log(`[crawl ${pagesSuccessful + 1}/${cfg.maxPages}] depth=${item.depth} cls=${provisionalCls} ${item.url}`);

      try {
        const fetchResult = await renderer.fetch(item.url);
        const { html, statusCode, finalUrl, xRobotsTag, retries } = fetchResult;
        retriesTotal += retries;

        // Skip if final HTTP status is an error.
        if (statusCode !== null && statusCode >= 400) {
          warnings.push({ url: item.url, message: `HTTP ${statusCode}` });
          skipped.push({ ...buildSkipped(item, provisionalCls, `http-${statusCode}`), status_code: statusCode });
          continue;
        }

        if (!dryRun && cfg.saveRawHtml) writeRawHtml(cfg.outputDir, item.url, html);

        const finalNorm = normalizeUrl(finalUrl, cfg.trackingParams);
        if (finalNorm !== item.url && queue.hasVisited(finalNorm)) {
          warnings.push({ url: item.url, message: `redirect to already-visited ${finalNorm}` });
          continue;
        }
        queue.markVisited(finalNorm);

        const extracted = extractContent(html, finalUrl, cfg.allowedHosts, xRobotsTag);

        // Final classification refinement using JSON-LD signals.
        const cls = refineClassification(urlCls, sitemapCls, extracted.structured.schema_types);

        // Respect noindex (meta robots OR X-Robots-Tag).
        if (extracted.robots.noindex) {
          pagesNoindexSkipped++;
          skipped.push({ ...buildSkipped(item, cls, "noindex"), title: extracted.title, status_code: statusCode });
          continue;
        }

        // Canonical-URL dedup — if the canonical points to a URL we've already saved,
        // record but don't write a duplicate file.
        if (extracted.canonicalUrl) {
          const canonNorm = normalizeUrl(extracted.canonicalUrl, cfg.trackingParams);
          if (canonNorm !== item.url && canonicalsSaved.has(canonNorm)) {
            canonicalDedupSkipped++;
            skipped.push({
              ...buildSkipped(item, cls, "canonical-duplicate"),
              title: extracted.title,
              canonical_url: canonNorm,
              status_code: statusCode,
            });
            continue;
          }
          canonicalsSaved.set(canonNorm, item.url);
        }

        // Body-hash dedup.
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
          schema_types: extracted.structured.schema_types,
          speaker: extracted.structured.speaker,
          date_published: extracted.structured.date_published,
          series: extracted.structured.series,
          event_start: extracted.structured.event_start,
          event_location: extracted.structured.event_location,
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
          canonical_url: extracted.canonicalUrl,
          noindex: extracted.robots.noindex,
          schema_types: extracted.structured.schema_types,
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
    pages_noindex_skipped: pagesNoindexSkipped,
    duplicate_pages_detected: duplicatePages,
    canonical_dedup_skipped: canonicalDedupSkipped,
    robots_status: robotsStatus,
    sitemap_urls_discovered: sitemapResult.urls.length,
    sitemaps_fetched: sitemapResult.fetched_sitemaps,
    retries_total: retriesTotal,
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

  console.log(`[done] saved=${pagesSuccessful} failed=${pagesFailed} skipped=${skipped.length} dup=${duplicatePages} noindex=${pagesNoindexSkipped} retries=${retriesTotal}`);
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
