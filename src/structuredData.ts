import type { CheerioAPI } from "cheerio";

export type RobotsDirectives = {
  noindex: boolean;
  nofollow: boolean;
};

// Parse robots meta tag(s) AND X-Robots-Tag header values.
// Per Google: most restrictive wins when conflicts exist.
export function parseRobotsDirectives(opts: {
  metaContents: string[];      // values from <meta name="robots" content="...">
  xRobotsHeader: string | null; // raw X-Robots-Tag header
}): RobotsDirectives {
  let noindex = false;
  let nofollow = false;
  const tokens: string[] = [];
  for (const c of opts.metaContents) {
    for (const t of c.split(",")) tokens.push(t.trim().toLowerCase());
  }
  if (opts.xRobotsHeader) {
    for (const t of opts.xRobotsHeader.split(",")) tokens.push(t.trim().toLowerCase());
  }
  for (const t of tokens) {
    if (t === "noindex" || t === "none") noindex = true;
    if (t === "nofollow" || t === "none") nofollow = true;
  }
  return { noindex, nofollow };
}

export function readRobotsMetaFromHtml($: CheerioAPI): string[] {
  const out: string[] = [];
  $('meta[name="robots" i], meta[name="googlebot" i]').each((_, el) => {
    const c = $(el).attr("content");
    if (c) out.push(c);
  });
  return out;
}

// Lifts JSON-LD blocks. Returns the parsed JSON (object | array) for each
// <script type="application/ld+json"> block we can parse.
export function extractJsonLd($: CheerioAPI): unknown[] {
  const blocks: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const text = $(el).contents().text().trim();
    if (!text) return;
    try {
      blocks.push(JSON.parse(text));
    } catch {
      // Some sites embed invalid JSON-LD; ignore quietly.
    }
  });
  return blocks;
}

export type StructuredHints = {
  speaker?: string;
  date_published?: string;
  series?: string;
  event_start?: string;
  event_location?: string;
  schema_types: string[];
};

// Flatten and pull church-relevant fields from JSON-LD without forcing a
// strict schema. Tolerant: returns whatever it can find from common
// schema.org types (Sermon, Event, BlogPosting, Article, Person, Place).
export function summarizeJsonLd(blocks: unknown[]): StructuredHints {
  const hints: StructuredHints = { schema_types: [] };
  const visited = new Set<unknown>();

  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object" || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;

    // Handle @graph (very common pattern in Yoast / WP).
    if (obj["@graph"]) visit(obj["@graph"]);

    const type = obj["@type"];
    if (typeof type === "string") hints.schema_types.push(type);
    else if (Array.isArray(type)) for (const t of type) if (typeof t === "string") hints.schema_types.push(t);

    // Speaker / author (sermons typically use author or creator).
    if (!hints.speaker) {
      const author = obj.author ?? obj.creator ?? obj.performer;
      const name = extractName(author);
      if (name) hints.speaker = name;
    }

    if (!hints.date_published) {
      const dp = obj.datePublished ?? obj.startDate ?? obj.uploadDate;
      if (typeof dp === "string") hints.date_published = dp;
    }

    if (!hints.event_start && typeof obj.startDate === "string") {
      hints.event_start = obj.startDate;
    }
    if (!hints.event_location) {
      const loc = obj.location;
      const locName = extractName(loc);
      if (locName) hints.event_location = locName;
    }

    if (!hints.series) {
      const partOf = obj.isPartOf ?? obj.partOfSeries;
      const sName = extractName(partOf);
      if (sName) hints.series = sName;
    }

    for (const v of Object.values(obj)) visit(v);
  };

  for (const b of blocks) visit(b);
  hints.schema_types = Array.from(new Set(hints.schema_types));
  return hints;
}

function extractName(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const v of value) {
      const n = extractName(v);
      if (n) return n;
    }
    return undefined;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.name === "string") return obj.name;
  }
  return undefined;
}
