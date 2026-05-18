import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import { findMainContent, removeBoilerplate } from "./boilerplate.js";
import { htmlToMarkdown } from "./markdown.js";
import { resolveLink, isInternal } from "./urlUtils.js";
import {
  parseRobotsDirectives,
  readRobotsMetaFromHtml,
  extractJsonLd,
  summarizeJsonLd,
} from "./structuredData.js";
import type { ExtractedContent } from "./types.js";

export function extractContent(
  html: string,
  pageUrl: string,
  allowedHosts: string[],
  xRobotsTag: string | null = null,
): ExtractedContent {
  const $ = cheerio.load(html);

  const title = ($("title").first().text() || $('meta[property="og:title"]').attr("content") || "").trim();
  const description = (
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    ""
  ).trim();
  const canonical = $('link[rel="canonical"]').attr("href") || null;
  const canonicalUrl = canonical ? resolveLink(pageUrl, canonical) : null;

  const metaContents = readRobotsMetaFromHtml($);
  const robots = parseRobotsDirectives({ metaContents, xRobotsHeader: xRobotsTag });

  // JSON-LD extraction must happen BEFORE we strip <script> tags via boilerplate.
  const structured = summarizeJsonLd(extractJsonLd($));

  // Collect links BEFORE stripping nav/footer so we follow site navigation.
  // Respect per-link rel=nofollow and page-level nofollow.
  const linkSet = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const rel = ($(el).attr("rel") || "").toLowerCase();
    if (rel.split(/\s+/).includes("nofollow")) return;
    const abs = resolveLink(pageUrl, href);
    if (abs) linkSet.add(abs);
  });
  const internal: string[] = [];
  const external: string[] = [];
  if (!robots.nofollow) {
    for (const u of linkSet) {
      if (isInternal(u, allowedHosts)) internal.push(u);
      else if (/^https?:/i.test(u)) external.push(u);
    }
  }

  // Now strip boilerplate from a clone for the body extraction.
  removeBoilerplate($);
  const main = findMainContent($);

  // Collect headings from the main content for reporting.
  const headings: string[] = [];
  main.find("h1,h2,h3,h4,h5,h6").each((_, el) => {
    const t = $(el).text().trim();
    if (t) headings.push(t);
  });

  // Count images with / without alt.
  let imageAltCount = 0;
  let imagesMissingAlt = 0;
  main.find("img").each((_, el) => {
    const alt = ($(el).attr("alt") || "").trim();
    if (alt) imageAltCount++;
    else imagesMissingAlt++;
  });

  const hasTables = main.find("table").length > 0;

  // Rewrite relative anchors so Markdown links stay clickable.
  main.find("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const abs = resolveLink(pageUrl, href);
    if (abs) $(el).attr("href", abs);
  });
  main.find("img[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (!src) return;
    const abs = resolveLink(pageUrl, src);
    if (abs) $(el).attr("src", abs);
  });

  const bodyHtml = $.html(main);
  let bodyMarkdown = htmlToMarkdown(bodyHtml);

  // Inject H1 if missing and we have a title.
  if (title && !/^#\s/m.test(bodyMarkdown)) {
    bodyMarkdown = `# ${title}\n\n${bodyMarkdown}`;
  }

  const contentHash = createHash("sha1")
    .update(bodyMarkdown.replace(/\s+/g, " ").trim())
    .digest("hex");

  return {
    title,
    description,
    canonicalUrl,
    bodyMarkdown,
    headings,
    internalLinks: internal,
    externalLinks: external,
    imageAltCount,
    imagesMissingAlt,
    hasTables,
    contentHash,
    robots,
    structured,
  };
}
