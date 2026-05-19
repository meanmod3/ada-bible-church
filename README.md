# Ada Bible — Content Audit & AI-Search Readiness

> **Prepared for the engagement sponsor.** Independent technical audit of public
> [adabible.org](https://www.adabible.org/) content for SEO and AI-search readiness.
> Not affiliated with or endorsed by Ada Bible Church. All page content remains
> the church's property and is reproduced solely for analysis under fair-use review.

This repo holds two things:

1. **A polite Playwright crawler** (`/src`, `/tests`, `/config`) that mirrors the
   public site to clean Markdown with rich frontmatter.
2. **A small static site** (`/site`) that presents KPIs, findings, and a
   step-by-step WordPress runbook for the church's dev team. Deployed to
   GitHub Pages at https://meanmod3.github.io/ada-bible-church/.

The mirror itself lives in `/mirror` (committed) but is **not served as
browseable pages** — that would create duplicate content against adabible.org's
canonical URLs. Devs can clone the repo to read the Markdown directly.

---

## Quick start

```bash
# Crawler — produces /mirror
npm install
npm run install:browsers          # one-time
npm run test:crawler              # 74 unit tests
npm run crawl                     # full crawl (see config/ada-bible.config.json)
npm run audit                     # writes mirror/content-audit.md

# Site (presents the report)
cd site
npm install
npm run dev                       # http://localhost:4321/ada-bible-church/
npm run build                     # → site/dist (what GH Pages serves)
```

## Repo layout

```
.
├── src/                         # Crawler source (TypeScript, 11 modules)
├── tests/                       # 74 unit tests (node:test)
├── config/                      # Crawler config — JSON
│   └── ada-bible.config.json
├── mirror/                      # Crawl artifacts (committed)
│   ├── content-audit.md         # Section-by-section gap report
│   ├── crawl-report.json        # Run-level stats
│   ├── links.json               # Per-URL records (class, schema, links)
│   ├── skipped-urls.json        # Every skip + reason
│   ├── index.md                 # Human-readable summary
│   └── <section>/*.md           # 175 mirrored pages with frontmatter
├── site/                        # Astro site → GitHub Pages
│   ├── src/pages/               # index, findings, runbook, data
│   ├── src/layouts/Base.astro
│   ├── src/components/KpiGrid.astro
│   └── src/lib/data.ts          # Loads ../mirror artifacts at build time
├── .github/workflows/
│   ├── deploy.yml               # Astro build → GH Pages on push to main
│   ├── recrawl.yml              # Quarterly cron — re-runs crawl, opens PR
│   └── test.yml                 # Crawler unit tests on push/PR
├── LEARNINGS.md                 # 6-iteration build log (what broke, what fixed it)
└── README.md
```

## What's in the audit

The hosted site has 4 pages:

| Page          | What it shows |
|---------------|---------------|
| **Overview**  | KPIs from `mirror/crawl-report.json`: pages mirrored, sitemaps fetched, sermons indexed, retries used, robots.txt status, headline finding. |
| **Findings**  | Coverage table for 7 sections (Visitor journey, Locations, Ministries, Sermons, Devotionals, Giving, Jobs) with OK/THIN/MISSING status and "why it matters" callouts. |
| **Dev Runbook** | 4-step WordPress runbook: publish `/llms.txt`, serve `.md` beside `.html`, add Sermon JSON-LD, refresh location structured data. |
| **Data**      | Raw counts, methodology, skipped URLs sample. |

## Headline finding

**0 of 18 sermon pages on adabible.org carry `@type=Sermon`, `VideoObject`, or
`PodcastEpisode` JSON-LD.** The current pages have only generic WordPress + AIO
SEO scaffolding. Adding Schema.org Sermon markup is the single highest-leverage
SEO change available — the runbook walks through how using existing plugins.

## Crawl safety (what's intentionally NOT touched)

- **Never logs in.** No credentials. No authentication.
- **Never submits forms.** No POST requests. No data submission.
- **Skips `my.adabible.org`** and all `/login`, `/account`, `/checkout`,
  `/wp-admin`, `/signup`, etc. paths.
- **Respects** robots.txt, page-level `noindex`, `X-Robots-Tag` header, and
  per-link `rel=nofollow`.
- **Polite**: 1.2 s delay between page visits, concurrency 1, image/media/font
  requests blocked at the network layer, exponential backoff on 429/5xx.

## Iteration history

See [LEARNINGS.md](LEARNINGS.md) for the full bug-find / fix log across 6
iterations — sitemap CDATA quirks, the maxPages counter bug that capped crawls
at half the requested size, classification gaps on flat-URL sites, and the
JSON-LD-based classification upgrades that turned a near-monoculture of
`general_page` into a balanced cross-section of sermons, devotionals,
locations, ministries, and jobs.

## Quarterly recrawl

`.github/workflows/recrawl.yml` runs on the 1st of Jan/Apr/Jul/Oct at 06:00
UTC. It re-runs the crawl, regenerates the audit, and opens a PR. Merging
that PR triggers the Pages deploy workflow to republish the site.

You can also trigger manually from the Actions tab → "Quarterly recrawl" →
"Run workflow" with custom max-pages / max-depth.
