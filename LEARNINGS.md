# Iteration Learnings — Ada Bible Markdown Mirror

A running log of issues found in real crawls and how the crawler was hardened
against them. Each iteration was driven by inspecting actual output, not by
guesswork.

## Iter 1 — Research best practices

Confirmed via Google Search Central docs + live site probes:

- robots.txt is a politeness directive, not a security control; Sitemap: lines
  are the canonical URL inventory pointer.
- Robots meta tag and `X-Robots-Tag` header carry equal authority;
  most-restrictive wins on conflict (`noindex` always beats `index`).
- `rel=nofollow` should suppress link discovery for that specific anchor.

Live intel from `adabible.org/robots.txt` + `/sitemap.xml`:

- robots.txt only disallows `/wp-admin/` and `/wp-content/uploads/wpforms/`
  (plus an explicit Allow for `admin-ajax.php`). No `Crawl-delay`.
- Site publishes **25+ sub-sitemaps**: `post`, `page`, `book`, `sermon`,
  `series`, `location`, `ministry`, `team`, `ada_job`, `btw_post` (4 paginated
  for the Beyond the Weekend devotional archive), `category`, `topic`, `tag`.
  Each sub-sitemap is single-purpose, which is gold for classification.

## Iter 2 — Tier-1 hardenings

Added (all backed by tests):

- `src/sitemap.ts` — sitemap fetcher + parser, recursive sitemap-index walking,
  capped at 50 sub-sitemaps and 5000 URLs.
- `src/structuredData.ts` — robots-meta + X-Robots-Tag parsing,
  JSON-LD extraction, `@type` summarization for Sermon / Event / Place / Series.
- `src/renderer.ts` — exponential-backoff retry (3 attempts) on 429/503 and
  network errors; surfaces response headers so X-Robots-Tag can be parsed.
- `src/extractor.ts` — respects per-link `rel=nofollow` AND page-level meta
  nofollow (drops ALL outbound links when set).
- Frontmatter enriched with `schema_types`, `speaker`, `date_published`,
  `series`, `event_start`, `event_location`.
- Canonical-URL dedup: if a page's `<link rel=canonical>` points to a URL
  we already saved, the duplicate is recorded but no second file is written.
- Expanded skip patterns: `/wp-json`, `/feed`, `/comments/feed`, `/trackback`,
  `/?p=`, `/?attachment_id=`, `/wp-content/uploads/wpforms/`.

## Iter 3 — Diagnostic crawl

40-page crawl revealed:

- **Sitemap parser returned 0 URLs** despite fetching 2 sitemaps successfully.
  Root cause: AIO SEO wraps every `<loc>` in `<![CDATA[…]]>`, and my regex
  `[^<\s]` exclusion bailed on the `<` opening the CDATA tag. Fixed by
  matching both CDATA and bare forms in a single regex alternation.
- Five classification misses: `/contact-us`, `/sermon-discussion-guide`,
  `/watch-online`, `/watch-resources`, `/youngadults` all fell to
  `general_page` because patterns required `/` or end-of-path after the
  keyword and didn't accept `-` as a word boundary.
- Filename collisions: `mirror/locations/locations_bella-vista.md` had the
  section name doubled because slug carried `locations/bella-vista` and the
  router put it under `mirror/locations/`.
- `<select>` and `<option>` filter dropdowns leaked into Markdown as
  concatenated text (`TopicAbrahamCharacterChristmasConflict…`).
- Turndown escaped underscore separator rules into `\_\_\_\_\_\_…`.

## Iter 4 — Fix observed + Tier-2

- Classifier regex: boundary changed from `(/|$)` to `(?:[\/\-]|$)` so
  hyphenated suffixes match. Added `youngadults` / `young-adults` /
  `live` to ministry / sermon lists. Reordered so sermon matches BEFORE
  devotional (so `/sermon-discussion-guide` is sermon, not "guide"-style
  devotional).
- Writer adds `SUBDIR_PREFIX_STRIP` per section — single-segment landing
  pages like `/campuses`, `/ministries`, `/watch` collapse to
  `mirror/<section>/index.md` instead of `<section>/<section>.md`.
- Boilerplate strip list now includes `form`, `select`, `option`, `input`,
  `button`, `[role=dialog]`, and assorted search/filter classes.
- Markdown post-processing: `^(?:\\?_){4,}$` → `---`; `)[` → `) [`.
- Content audit gained: structured-data coverage, sermon Schema.org
  metadata coverage, noindex + canonical-dedup counts, sitemap-discovery
  stats.

## Iter 5 — Large crawl (broken cap)

150-page run revealed a serious logic bug:

- **maxPages was being hit way too early.** Crawl terminated at 81 saved
  pages even though 5000 sitemap URLs were queued. Root cause:
  `queue.visitedCount()` counted every URL we marked-visited, including
  the ones we discarded as "filtered" during the per-page link-enqueue
  loop (asset extensions, blocked paths). 81 saved + 65 filtered = 146
  visited, which combined with hundreds of intra-page link filters blew
  past the 150 cap.
- 73 of 81 saves classified as `general_page` because Ada Bible's URL
  structure is **flat**: `/groundwork`, `/youaskedforit`, `/marriage`,
  `/missions` — there's no `/sermons/` or `/ministries/` URL prefix to
  drive classification.

## Iter 6 — Classification + counter rebuild

- **Counter fix**: crawler cap now checks `pagesSuccessful + pagesFailed`,
  not the dedup-set size. The dedup set still does its job (preventing
  re-enqueue of already-seen URLs) but no longer terminates the loop.
- **Per-sitemap classification**: `discoverFromSitemaps` now tracks each
  URL's source sitemap. `classifySitemapSource()` maps sitemap names to
  PageClass (`sermon-sitemap.xml` → `sermon_or_message`,
  `btw_post-sitemap.xml` → `devotional`, etc.). Crawler uses this to
  upgrade `general_page` URLs to their true class.
- **Round-robin sitemap interleave**: instead of draining each sitemap in
  order (which would mean 5000 BTW devotionals before any ministry page),
  the discovery now interleaves URLs one-per-sitemap-per-round. With a
  175-page cap we now get a balanced cross-section.
- **JSON-LD `@type` fallback classification**: even when URL and sitemap
  don't help, schema types like `Sermon`, `Event`, `JobPosting`, `Place`
  upgrade `general_page` to the right class.
- **Priority seeds in config**: a curated list of must-crawl landing pages
  (`/visit`, `/contact-us`, `/giving`, `/generosity`, `/baptism`,
  `/campuses`, every campus, every ministry, `/watch`, `/jobs`, etc.)
  enqueued BEFORE sitemap content so visitor-journey and giving pages
  are never starved out by bulk content.
- **Audit URL-pattern recognition**: the content audit no longer relies
  solely on `content_type`; it also checks URL substrings per section, so
  flat-URL landings (`/visit`, `/generosity`) count toward their proper
  category even when classified `general_page`.

## Distribution before vs after

| Class                 | Iter 5 (broken) | Iter 6 (fixed) |
| --------------------- | --------------: | -------------: |
| sermon_or_message     |               1 |             14 |
| devotional            |               1 |             38 |
| ministry              |               1 |             15 |
| location              |               1 |              6 |
| job                   |               0 |             18 |
| general_page          |              73 |             58 |
| **Total saved**       |          **81** |        **150** |

Counter fix alone nearly doubled coverage. Round-robin + sitemap-source
classification turned a near-monoculture of "general_page" into a
balanced distribution.

## What's still imperfect

- **Sermon schema markup gap on the source site.** 0 of 14 sermon pages
  carry `@type=Sermon` JSON-LD; they only have the boilerplate
  WP/AIO-SEO scaffolding. This is surfaced in the audit as an SEO + AI
  search recommendation.
- **Generic `Event` schema is sticky**: location pages have an old
  recurring-event JSON-LD with `event_start: "2019-03-02T17:30"` that
  no longer reflects current service times. The crawler captures it
  faithfully; the site should refresh its structured data.
- **Concurrency is fixed at 1.** The `concurrency` config field exists
  but isn't wired. A future iteration could add a semaphore for 2–3
  concurrent renders without hammering the site.
- **No incremental crawl.** Each run starts fresh. A future iteration
  could compare against the previous `links.json`, send `If-Modified-Since`
  headers (via `lastmod` from the sitemap), and only re-render changed
  pages.
- **No content-hash-based near-duplicate clustering.** Exact body matches
  are caught; "two campus pages share 80% of their copy" is not.
