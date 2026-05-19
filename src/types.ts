export type CrawlerConfig = {
  startUrl: string;
  allowedHosts: string[];
  blockedHosts: string[];
  blockedPathPatterns: string[];
  skipExtensions: string[];
  trackingParams: string[];
  maxPages: number;
  maxDepth: number;
  delayMs: number;
  concurrency: number;
  navigationTimeoutMs: number;
  userAgent: string;
  outputDir: string;
  saveRawHtml: boolean;
  downloadImages: boolean;
  respectRobotsTxt: boolean;
  prioritySeeds: string[];
};

export type PageClass =
  | "homepage"
  | "location"
  | "ministry"
  | "sermon_or_message"
  | "devotional"
  | "event"
  | "giving"
  | "contact"
  | "job"
  | "general_page"
  | "skipped_private"
  | "skipped_external"
  | "skipped_form_flow"
  | "skipped_asset";

export type QueueItem = {
  url: string;
  depth: number;
  discoveredFrom: string | null;
};

export type ExtractedContent = {
  title: string;
  description: string;
  canonicalUrl: string | null;
  bodyMarkdown: string;
  headings: string[];
  internalLinks: string[];   // already filtered for rel=nofollow
  externalLinks: string[];
  imageAltCount: number;
  imagesMissingAlt: number;
  hasTables: boolean;
  contentHash: string;
  robots: { noindex: boolean; nofollow: boolean };
  structured: {
    schema_types: string[];
    speaker?: string;
    date_published?: string;
    series?: string;
    event_start?: string;
    event_location?: string;
  };
};

export type LinkRecord = {
  source_url: string;
  normalized_url: string;
  output_path: string | null;
  title: string | null;
  status_code: number | null;
  content_type: PageClass;
  discovered_from: string | null;
  internal_links: string[];
  external_links: string[];
  skipped_reason?: string;
  canonical_url?: string | null;
  noindex?: boolean;
  schema_types?: string[];
};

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
  robots_status: "found" | "not_found" | "error" | "skipped";
  sitemap_urls_discovered: number;
  sitemaps_fetched: number;
  retries_total: number;
  errors: Array<{ url: string; message: string }>;
  warnings: Array<{ url: string; message: string }>;
  config: CrawlerConfig;
  dry_run: boolean;
};
