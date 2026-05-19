import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CrawlerConfig } from "./types.js";

export function loadConfig(path: string): CrawlerConfig {
  const raw = readFileSync(resolve(path), "utf-8");
  const parsed = JSON.parse(raw) as Partial<CrawlerConfig>;
  const required: (keyof CrawlerConfig)[] = [
    "startUrl", "allowedHosts", "outputDir",
  ];
  for (const key of required) {
    if (parsed[key] === undefined) {
      throw new Error(`Missing required config key: ${String(key)}`);
    }
  }
  return {
    startUrl: parsed.startUrl!,
    allowedHosts: parsed.allowedHosts!,
    blockedHosts: parsed.blockedHosts ?? [],
    blockedPathPatterns: parsed.blockedPathPatterns ?? [],
    skipExtensions: parsed.skipExtensions ?? [],
    trackingParams: parsed.trackingParams ?? [],
    maxPages: parsed.maxPages ?? 200,
    maxDepth: parsed.maxDepth ?? 4,
    delayMs: parsed.delayMs ?? 1500,
    concurrency: parsed.concurrency ?? 1,
    navigationTimeoutMs: parsed.navigationTimeoutMs ?? 30000,
    userAgent: parsed.userAgent ?? "AdaBibleMirrorBot/0.1",
    outputDir: parsed.outputDir!,
    saveRawHtml: parsed.saveRawHtml ?? false,
    downloadImages: parsed.downloadImages ?? false,
    respectRobotsTxt: parsed.respectRobotsTxt ?? true,
    prioritySeeds: parsed.prioritySeeds ?? [],
  };
}

export function parseCliArgs(argv: string[]): {
  configPath: string;
  dryRun: boolean;
  overrides: Partial<CrawlerConfig>;
} {
  let configPath = "config/ada-bible.config.json";
  let dryRun = false;
  const overrides: Partial<CrawlerConfig> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config" && argv[i + 1]) {
      configPath = argv[++i];
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--max-pages" && argv[i + 1]) {
      overrides.maxPages = Number(argv[++i]);
    } else if (arg === "--max-depth" && argv[i + 1]) {
      overrides.maxDepth = Number(argv[++i]);
    } else if (arg === "--delay" && argv[i + 1]) {
      overrides.delayMs = Number(argv[++i]);
    } else if (arg === "--start-url" && argv[i + 1]) {
      overrides.startUrl = argv[++i];
    }
  }
  return { configPath, dryRun, overrides };
}
