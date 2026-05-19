# Ada Bible Markdown Mirror

A polite, Playwright-based crawler that renders the **public** pages of
[adabible.org](https://www.adabible.org/) and saves them as a clean Markdown
mirror for SEO review, AI-search readiness, content audits, and internal
church visibility planning.

It is **not** a website replacement, not a visual clone, and never logs in,
fills forms, or touches private/account systems.

---

## Quick start

```bash
# 1. Install
npm install
npm run install:browsers      # downloads Playwright Chromium

# 2. Run unit tests (42 tests)
npm run test:crawler

# 3. Small smoke crawl (8 pages, depth 2) — recommended first run
npm run crawl:test

# 4. Inspect generated mirror
ls mirror/
cat mirror/index.md

# 5. Generate content audit from the crawl
npm run audit
cat mirror/content-audit.md
```

## Modes

| Mode             | Command                | What it does                                                              |
| ---------------- | ---------------------- | ------------------------------------------------------------------------- |
| Dry-run          | `npm run crawl:dry`    | Renders pages, discovers + classifies links, but **writes no Markdown**. |
| Test crawl       | `npm run crawl:test`   | 8 pages, depth 2 — quick verification.                                    |
| Full crawl       | `npm run crawl`        | Honors `maxPages` / `maxDepth` from the config file.                      |
| Clean output     | `npm run clean:mirror` | Removes `mirror/` so the next crawl starts fresh.                         |
| Tests            | `npm run test:crawler` | Runs URL, classifier, markdown, boilerplate, and writer tests.            |
| Content audit    | `npm run audit`        | Reads the crawl artifacts and writes `mirror/content-audit.md`.           |

CLI flags (passed after `--`):
- `--config <path>` — alternate JSON config
- `--dry-run` — render but don't save bodies
- `--max-pages N`
- `--max-depth N`
- `--delay N` — delay between page visits, in ms
- `--start-url <url>` — override seed

Example: `npm run crawl -- --max-pages 50 --max-depth 3 --delay 2000`

## Config: `config/ada-bible.config.json`

| Key                   | Purpose                                                                                |
| --------------------- | -------------------------------------------------------------------------------------- |
| `startUrl`            | Seed URL.                                                                              |
| `allowedHosts`        | Hostnames the crawler may visit. Everything else is `skipped_external`.                |
| `blockedHosts`        | Subdomains explicitly disallowed (e.g. `my.adabible.org`). Saved as `skipped_private`. |
| `blockedPathPatterns` | Path substrings to skip (`/login`, `/account`, `/checkout`, …).                        |
| `skipExtensions`      | File extensions to skip (`.pdf`, images, fonts, CSS, JS, …).                           |
| `trackingParams`      | Query params stripped during URL normalization (`utm_*`, `fbclid`, `gclid`, …).        |
| `maxPages`            | Hard ceiling on pages visited.                                                         |
| `maxDepth`            | Hard ceiling on BFS depth from the seed.                                               |
| `delayMs`             | Delay between page visits.                                                             |
| `concurrency`         | Reserved; current build uses serial crawling for politeness.                           |
| `navigationTimeoutMs` | Playwright navigation timeout.                                                         |
| `userAgent`           | User-agent string sent to the site.                                                    |
| `outputDir`           | Output root. Defaults to `mirror/`.                                                    |
| `saveRawHtml`         | If `true`, also dumps raw HTML to `mirror/raw/` (off by default).                      |
| `downloadImages`      | If `true`, would download images (currently disabled — alt text only).                 |
| `respectRobotsTxt`    | If `true`, fetches `robots.txt` and skips Disallow paths for User-agent `*`.           |
| `prioritySeeds`       | URLs enqueued FIRST, before sitemap content. Guarantees coverage of visitor-journey / giving / campus / ministry landing pages even when the page cap is low. |

## Output layout

```
mirror/
├── index.md             # Human-readable summary, grouped by section
├── content-audit.md     # Coverage/gap report (from `npm run audit`)
├── links.json           # Per-URL record: title, status, links, classification
├── crawl-report.json    # Run stats, config used, errors, warnings
├── skipped-urls.json    # Every URL we intentionally skipped, with reason
├── pages/               # general_page, contact, jobs, giving, events
├── locations/           # campus pages
├── ministries/          # kids, students, men, women, marriage, singles, small groups, care, missions, family
├── watch/               # sermons, messages, watch live, podcasts
├── resources/           # devotionals (Beyond the Weekend, etc.)
└── raw/                 # only when `saveRawHtml: true`
```

Every Markdown file starts with frontmatter:

```yaml
---
source_url: "https://www.adabible.org/visit"
title: "Visit - Ada Bible Church"
description: "What to expect on your first visit…"
crawl_date: "2026-05-18"
content_type: "general_page"
depth: 1
canonical_url: "https://www.adabible.org/visit/"
---
```

## Page classification

URL paths are classified into one of: `homepage`, `location`, `ministry`,
`sermon_or_message`, `devotional`, `event`, `giving`, `contact`, `job`,
`general_page`, plus the skip classes `skipped_private`, `skipped_external`,
`skipped_form_flow`, `skipped_asset`.

`src/classifier.ts` is the single source of truth — the path-pattern regexes
there decide which folder a page lands in.

## Safety — what is intentionally NOT crawled

This crawler is for **public church visibility**. It deliberately:

- **Never logs in.** No credentials are sent. No authentication is attempted.
- **Never fills forms.** No data submission. No POST requests.
- **Never clicks submit-style buttons.** Cookie banners are dismissed
  *only* when they cover public content.
- **Skips `my.adabible.org` and other private subdomains** listed in
  `blockedHosts`. These are account/giving-transaction surfaces.
- **Skips `/login`, `/account`, `/my-account`, `/admin`, `/checkout`, `/cart`,
  `/wp-admin`, `/wp-login`, `/dashboard`, `/profile`, `/signup`, …** — see
  `blockedPathPatterns` in the config for the full list.
- **Skips binary assets** (`.pdf`, images, fonts, archives, audio, video,
  CSS, JS, JSON, XML).
- **Respects `robots.txt`** for User-agent `*` when `respectRobotsTxt` is on.
- **Adds a configurable delay** between page visits (default 1500 ms).
- **Runs at concurrency 1** by default — no aggressive parallel hammering.
- **Blocks image / media / font requests** at the Playwright layer so the
  crawl is bandwidth-light on the site.

Every URL we skip is recorded in `mirror/skipped-urls.json` with a
`skipped_reason`, so the skip behavior is auditable.

## Politeness checklist before running a full crawl

1. **Pick a recognizable User-Agent** with a contact address (see the
   `userAgent` field in the config).
2. **Crawl off-peak hours.** Sunday morning is the church's busiest time —
   don't crawl while live services are happening.
3. **Set `maxPages` conservatively.** Start at 100–250 and grow.
4. **Keep `delayMs` ≥ 1500.** Lower than that puts noticeable load on a
   small WordPress install.
5. **Don't enable `saveRawHtml` unless you need it.**
6. **Stop the crawl if you see repeated 429/503 responses** — `crawl-report.json`
   logs every error with the URL.

## Module map

```
src/
├── index.ts          # CLI entry
├── config.ts         # JSON config loader + CLI arg parser
├── types.ts          # All shared TS types
├── urlUtils.ts       # Normalization, dedup, internal/external/blocked checks, slug
├── classifier.ts     # URL path → PageClass + output subdirectory
├── boilerplate.ts    # Strip nav/header/footer/cookie/modal/social, find <main>
├── extractor.ts      # cheerio → ExtractedContent (title, links, headings, body)
├── markdown.ts       # turndown HTML→MD + YAML frontmatter
├── renderer.ts       # Playwright Chromium wrapper; blocks images/media/fonts
├── robots.ts         # robots.txt fetch + Disallow check for UA *
├── queue.ts          # BFS queue + visited/enqueued sets
├── writer.ts         # Filesystem writes; output path routing
├── reporter.ts       # index.md, links.json, crawl-report.json, skipped-urls.json
├── crawler.ts        # Main orchestrator
└── scripts/
    ├── clean-mirror.ts
    └── content-audit.ts
```

## Tests

42 unit tests in `tests/`:
- `urlUtils.test.ts` — normalization, host/path/asset filters, slug generation, filterUrl integration
- `classifier.test.ts` — every PageClass + output subdir routing
- `markdown.test.ts` — frontmatter rendering + HTML→Markdown for headings, links, images
- `boilerplate.test.ts` — nav/footer/cookie stripping + main-content detection + extractor integration
- `writer.test.ts` — output path routing per content_type

Run with `npm run test:crawler`.

## Content audit

`npm run audit` reads `mirror/links.json` + `mirror/crawl-report.json` and
writes `mirror/content-audit.md` with:

- Coverage by section (Visitor journey, Campus discovery, Ministries,
  Watch/sermons, Devotional, Giving, Jobs)
- MISSING / THIN / OK status against minimum recommended targets
- Questions for the content team in each section
- Local-SEO + AI-search readiness signals (homepage indexed?,
  total internal links, fan-out, duplicate-body flags)
- Recommendations

The audit is **only as complete as the crawl** — a smoke run of 5–10 pages
will flag almost every section as MISSING. For a real gap assessment, run a
full `npm run crawl` first.

---

## Iteration history

See [LEARNINGS.md](LEARNINGS.md) for the full bug-find / fix log across 6
iterations — sitemap CDATA quirks, the maxPages counter bug that capped
crawls at half the requested size, classification gaps on flat-URL sites,
boilerplate that smuggled `<select>/<option>` text into Markdown, and the
JSON-LD-based classification upgrades that turned a near-monoculture of
`general_page` into a balanced cross-section of sermons, devotionals,
locations, ministries, and jobs.

## Project boundary

This project is intentionally standalone. It has no dependency on, and shares
no code with, any other project on this machine. It lives at
`C:\Users\ben12\ada-bible-mirror\` and writes only inside its own
`mirror/` directory.
