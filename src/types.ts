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
  internalLinks: string[];
  externalLinks: string[];
  imageAltCount: number;
  hasTables: boolean;
  contentHash: string;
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
};

export type CrawlReport = {
  crawl_started_at: string;
  crawl_finished_at: string;
  start_url: string;
  pages_attempted: number;
  pages_successful: number;
  pages_failed: number;
  pages_skipped: number;
  duplicate_pages_detected: number;
  robots_status: "found" | "not_found" | "error" | "skipped";
  errors: Array<{ url: string; message: string }>;
  warnings: Array<{ url: string; message: string }>;
  config: CrawlerConfig;
  dry_run: boolean;
};
