import { loadConfig, parseCliArgs } from "./config.js";
import { runCrawl } from "./crawler.js";

async function main() {
  const { configPath, dryRun, overrides } = parseCliArgs(process.argv.slice(2));
  const cfg = { ...loadConfig(configPath), ...overrides };
  console.log(`[start] ${dryRun ? "DRY-RUN" : "CRAWL"} maxPages=${cfg.maxPages} maxDepth=${cfg.maxDepth} delay=${cfg.delayMs}ms`);
  await runCrawl(cfg, dryRun);
}

main().catch((err) => {
  console.error("[fatal]", err);
  process.exit(1);
});
