// Lightweight XML sitemap parser — no extra deps. We don't need a full
// XML parser: <loc> tags are the only things we care about and they always
// contain raw URLs (no nested elements).

// Match <loc>...</loc> with optional CDATA wrapping.
// AIO SEO / Yoast both wrap URLs in <![CDATA[...]]>.
const LOC_RE = /<loc>\s*(?:<!\[CDATA\[\s*([^\]]+?)\s*\]\]>|([^<\s][^<]*?))\s*<\/loc>/gi;
const SITEMAP_INDEX_RE = /<sitemapindex\b/i;

export type SitemapResult = {
  urls: string[];
  sub_sitemaps: string[];
};

export async function fetchSitemap(url: string, userAgent: string, timeoutMs = 15000): Promise<{
  status: "ok" | "not_found" | "error";
  body: string | null;
}> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    const res = await fetch(url, {
      headers: { "user-agent": userAgent, accept: "application/xml, text/xml, */*" },
      signal: ctl.signal,
    });
    clearTimeout(t);
    if (res.status === 200) return { status: "ok", body: await res.text() };
    if (res.status === 404) return { status: "not_found", body: null };
    return { status: "error", body: null };
  } catch {
    return { status: "error", body: null };
  }
}

export function parseSitemap(body: string): SitemapResult {
  const locs: string[] = [];
  let m: RegExpExecArray | null;
  LOC_RE.lastIndex = 0;
  while ((m = LOC_RE.exec(body)) !== null) {
    // m[1] is the CDATA payload, m[2] is the bare text — exactly one matches per iteration.
    const raw = decodeXmlEntities((m[1] ?? m[2] ?? "")).trim();
    if (raw) locs.push(raw);
  }
  if (SITEMAP_INDEX_RE.test(body)) {
    return { urls: [], sub_sitemaps: locs };
  }
  return { urls: locs, sub_sitemaps: [] };
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function extractSitemapUrlsFromRobots(robotsBody: string | null): string[] {
  if (!robotsBody) return [];
  const out: string[] = [];
  for (const line of robotsBody.split(/\r?\n/)) {
    const trimmed = line.split("#")[0].trim();
    const m = /^sitemap\s*:\s*(\S+)/i.exec(trimmed);
    if (m) out.push(m[1]);
  }
  return out;
}

export type SitemapDiscovery = {
  urls: string[];                          // round-robin interleaved across sources
  by_source: Map<string, string[]>;        // source sitemap url → its url list
  url_source: Map<string, string>;         // url → source sitemap url
  fetched_sitemaps: number;
};

export async function discoverFromSitemaps(opts: {
  robotsBody: string | null;
  startUrl: string;
  userAgent: string;
  maxSubSitemaps?: number;
  maxUrls?: number;
}): Promise<SitemapDiscovery> {
  const { robotsBody, startUrl, userAgent } = opts;
  const maxSub = opts.maxSubSitemaps ?? 50;
  const maxUrls = opts.maxUrls ?? 5000;

  const seeds = new Set<string>(extractSitemapUrlsFromRobots(robotsBody));
  if (seeds.size === 0) {
    seeds.add(new URL("/sitemap.xml", startUrl).toString());
    seeds.add(new URL("/sitemap_index.xml", startUrl).toString());
  }

  const bySource = new Map<string, string[]>();
  const urlSource = new Map<string, string>();
  const seenSitemaps = new Set<string>();
  const queue = [...seeds];
  let fetched = 0;

  while (queue.length > 0 && fetched < maxSub) {
    const next = queue.shift()!;
    if (seenSitemaps.has(next)) continue;
    seenSitemaps.add(next);
    const r = await fetchSitemap(next, userAgent);
    if (r.status !== "ok" || !r.body) continue;
    fetched++;
    const parsed = parseSitemap(r.body);
    if (parsed.urls.length > 0) {
      const dedup: string[] = [];
      for (const u of parsed.urls) {
        if (!urlSource.has(u)) {
          urlSource.set(u, next);
          dedup.push(u);
        }
      }
      if (dedup.length > 0) bySource.set(next, dedup);
    }
    for (const s of parsed.sub_sitemaps) {
      if (!seenSitemaps.has(s)) queue.push(s);
    }
  }

  // Round-robin interleave: take 1 url from each source in turn, then next, …
  // This guarantees diversity in coverage when maxPages is small relative to
  // the universe of URLs.
  const interleaved: string[] = [];
  const cursors = new Map<string, number>();
  for (const k of bySource.keys()) cursors.set(k, 0);
  let progressed = true;
  while (progressed && interleaved.length < maxUrls) {
    progressed = false;
    for (const [src, list] of bySource) {
      const cursor = cursors.get(src)!;
      if (cursor < list.length) {
        interleaved.push(list[cursor]);
        cursors.set(src, cursor + 1);
        progressed = true;
        if (interleaved.length >= maxUrls) break;
      }
    }
  }

  return { urls: interleaved, by_source: bySource, url_source: urlSource, fetched_sitemaps: fetched };
}

// Map a sitemap source URL to a PageClass. Ada Bible (WordPress + AIO SEO)
// publishes one sitemap per content type — exactly what we need.
export function classifySitemapSource(sourceUrl: string): string | null {
  const name = sourceUrl.toLowerCase();
  if (name.includes("sermon-sitemap") || name.includes("series-sitemap")) return "sermon_or_message";
  if (name.includes("location-sitemap")) return "location";
  if (name.includes("ministry-sitemap") || name.includes("ministry_categories")) return "ministry";
  if (name.includes("btw_") || name.includes("beyond-the-weekend")) return "devotional";
  if (name.includes("job") || name.includes("ada_job")) return "job";
  if (name.includes("team-sitemap")) return "general_page"; // staff bios — keep general
  return null;
}

