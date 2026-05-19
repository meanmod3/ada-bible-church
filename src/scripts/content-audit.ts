import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { CrawlReport, LinkRecord, PageClass } from "../types.js";

const root = "mirror";
const linksPath = join(root, "links.json");
const reportPath = join(root, "crawl-report.json");

if (!existsSync(linksPath) || !existsSync(reportPath)) {
  console.error("[audit] mirror/links.json or crawl-report.json missing. Run `npm run crawl` first.");
  process.exit(1);
}

const links = JSON.parse(readFileSync(linksPath, "utf-8")) as LinkRecord[];
const report = JSON.parse(readFileSync(reportPath, "utf-8")) as CrawlReport;

const successful = links.filter((l) => l.output_path && !l.skipped_reason);

const counts: Record<PageClass, number> = {
  homepage: 0,
  location: 0,
  ministry: 0,
  sermon_or_message: 0,
  devotional: 0,
  event: 0,
  giving: 0,
  contact: 0,
  job: 0,
  general_page: 0,
  skipped_private: 0,
  skipped_external: 0,
  skipped_form_flow: 0,
  skipped_asset: 0,
};
for (const l of links) counts[l.content_type]++;

// Sections recognize BOTH content_type and URL substring matches. This is
// needed for flat-URL sites where /visit and /giving may classify as general_page
// but are still the canonical visitor-journey and giving landings.
const SECTIONS: Array<{
  key: string;
  classes: PageClass[];
  urlPatterns?: RegExp[];
  recommend: number;
  question: string;
}> = [
  {
    key: "Visitor journey (visit / contact / next steps)",
    classes: ["contact"],
    urlPatterns: [/\/visit(\/|$|-)/i, /\/contact/i, /\/next-steps/i, /\/welcome/i, /\/baptism/i, /\/membership/i, /\/serving/i, /\/connect/i],
    recommend: 4,
    question: "Does a first-time visitor have a clear 'What to expect / Plan a visit / Contact / Next steps' set of pages?",
  },
  {
    key: "Campus discovery (locations)",
    classes: ["location"],
    urlPatterns: [/\/campuses?/i, /\/locations?\//i],
    recommend: 3,
    question: "Is each campus discoverable with address, service times, and a campus pastor?",
  },
  {
    key: "Ministries (life-stage + care)",
    classes: ["ministry"],
    urlPatterns: [/\/(men|women|kids?|children|students?|singles?|marriage|small-groups|care|missions|youngadults|young-adults|ministries)/i],
    recommend: 8,
    question: "Are kids, students, men, women, marriage, singles, small groups, missions, and care all represented?",
  },
  {
    key: "Watch / sermons / messages",
    classes: ["sermon_or_message"],
    urlPatterns: [/\/(watch|sermons?|messages?|series|live|podcast)/i],
    recommend: 5,
    question: "Are recent messages and sermon series indexed with speakers and dates?",
  },
  {
    key: "Devotional / discipleship resources",
    classes: ["devotional"],
    urlPatterns: [/\/(beyond-the-weekend|btw|devotional|guide|resources)/i],
    recommend: 4,
    question: "Is there a clear devotional or daily reading entry point (e.g., Beyond the Weekend)?",
  },
  {
    key: "Giving (public landing only)",
    classes: ["giving"],
    urlPatterns: [/\/(giving|give|tithe|generosity|donate)/i],
    recommend: 1,
    question: "Is there a public giving page (not the transaction flow) that explains generosity priorities?",
  },
  {
    key: "Jobs / careers",
    classes: ["job"],
    urlPatterns: [/\/(jobs?|careers?|employment|hiring)/i],
    recommend: 1,
    question: "Is there a discoverable jobs/careers page?",
  },
];

function sectionMatches(row: LinkRecord, sec: typeof SECTIONS[number]): boolean {
  if (sec.classes.includes(row.content_type)) return true;
  if (sec.urlPatterns) {
    for (const re of sec.urlPatterns) if (re.test(row.source_url)) return true;
  }
  return false;
}

const lines: string[] = [];
lines.push("# Ada Bible — Public Content Audit", "");
lines.push(`Generated from crawl that ran ${report.crawl_started_at} → ${report.crawl_finished_at}.`);
lines.push(`Saved pages: **${report.pages_successful}** / attempted ${report.pages_attempted}. Skipped: ${report.pages_skipped}. Duplicates: ${report.duplicate_pages_detected}.`, "");
lines.push("## Coverage by section", "");
lines.push("| Section | Saved pages | Target | Status |");
lines.push("|---|---|---|---|");
for (const sec of SECTIONS) {
  const matches = successful.filter((l) => sectionMatches(l, sec));
  const n = matches.length;
  const status = n === 0 ? "MISSING" : n < sec.recommend ? "THIN" : "OK";
  lines.push(`| ${sec.key} | ${n} | ≥ ${sec.recommend} | ${status} |`);
}
lines.push("");

lines.push("## Gaps & questions for content team", "");
for (const sec of SECTIONS) {
  const matches = successful.filter((l) => sectionMatches(l, sec));
  const n = matches.length;
  const flag = n === 0 ? "**MISSING**" : n < sec.recommend ? "**THIN**" : "OK";
  lines.push(`### ${sec.key} — ${flag}`);
  lines.push(`- ${sec.question}`);
  lines.push(`- Saved pages in this category: ${n}`);
  const examples = matches.slice(0, 5).map((l) => `  - ${l.title || l.normalized_url} — <${l.source_url}>`);
  if (examples.length > 0) {
    lines.push("- Examples discovered:");
    lines.push(...examples);
  }
  lines.push("");
}

lines.push("## Local SEO & AI-search readiness", "");
const homepages = successful.filter((l) => l.content_type === "homepage");
const homepage = homepages[0];
const withSchema = successful.filter((l) => (l.schema_types?.length ?? 0) > 0);
const sermons = successful.filter((l) => l.content_type === "sermon_or_message");
const sermonsWithMeta = sermons.filter((l) => (l.schema_types ?? []).some((t) => /sermon|event|video|article/i.test(t)));
const noindexFlagged = links.filter((l) => l.noindex).length;
lines.push(`- Homepage indexed: ${homepage ? "yes" : "no"} (${homepage?.source_url || "—"})`);
lines.push(`- Sitemap-driven discovery: ${report.sitemaps_fetched} sitemaps fetched / ${report.sitemap_urls_discovered} URLs surfaced`);
lines.push(`- Pages with JSON-LD structured data: ${withSchema.length}/${successful.length}`);
lines.push(`- Sermons with rich Schema.org metadata (Sermon/Event/Video/Article): ${sermonsWithMeta.length}/${sermons.length || 0}`);
lines.push(`- Pages with noindex (skipped from mirror): ${noindexFlagged + report.pages_noindex_skipped}`);
lines.push(`- Pages with canonical-duplicate skip: ${report.canonical_dedup_skipped}`);
lines.push(`- Total internal links discovered: ${successful.reduce((acc, l) => acc + l.internal_links.length, 0)}`);
lines.push(`- Average internal-link fan-out per page: ${successful.length ? (successful.reduce((acc, l) => acc + l.internal_links.length, 0) / successful.length).toFixed(1) : 0}`);
lines.push(`- Pages duplicate-body flagged: ${report.duplicate_pages_detected}`);
lines.push("");

lines.push("## Recommendations", "");
lines.push("1. Fill any **MISSING** section above with at least one canonical landing page.");
lines.push("2. For **THIN** sections, expand sub-pages so each life-stage / campus / ministry has its own URL with a clear H1, description, contact, and next step.");
lines.push("3. Confirm every campus has a structured address + service times block — this is what AI search and Google Business pull.");
lines.push("4. Ensure each sermon/message page includes speaker, date, and series — these become structured data candidates.");
lines.push("5. Add a single public-facing /jobs page if missing; many churches keep this on a third-party ATS, which AI search can't crawl.");
lines.push("6. Treat any near-duplicate bodies as candidates for canonicalization (set canonical link tag or merge content).");
lines.push("");

import("node:fs").then(({ mkdirSync, writeFileSync }) => {
  mkdirSync(root, { recursive: true });
  const out = join(root, "content-audit.md");
  writeFileSync(out, lines.join("\n"), "utf-8");
  console.log(`[audit] wrote ${out}`);
});
