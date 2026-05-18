import { test } from "node:test";
import assert from "node:assert/strict";
import * as cheerio from "cheerio";
import {
  parseRobotsDirectives,
  readRobotsMetaFromHtml,
  extractJsonLd,
  summarizeJsonLd,
} from "../src/structuredData.js";

test("parseRobotsDirectives — noindex from meta", () => {
  const r = parseRobotsDirectives({ metaContents: ["noindex"], xRobotsHeader: null });
  assert.equal(r.noindex, true);
  assert.equal(r.nofollow, false);
});

test("parseRobotsDirectives — nofollow from meta", () => {
  const r = parseRobotsDirectives({ metaContents: ["nofollow"], xRobotsHeader: null });
  assert.equal(r.nofollow, true);
});

test("parseRobotsDirectives — 'none' means both", () => {
  const r = parseRobotsDirectives({ metaContents: ["none"], xRobotsHeader: null });
  assert.equal(r.noindex, true);
  assert.equal(r.nofollow, true);
});

test("parseRobotsDirectives — X-Robots-Tag noindex", () => {
  const r = parseRobotsDirectives({ metaContents: [], xRobotsHeader: "noindex, nofollow" });
  assert.equal(r.noindex, true);
  assert.equal(r.nofollow, true);
});

test("parseRobotsDirectives — case insensitive, multiple meta tags merged", () => {
  const r = parseRobotsDirectives({ metaContents: ["NoIndex", "Follow"], xRobotsHeader: "NOFOLLOW" });
  assert.equal(r.noindex, true);
  assert.equal(r.nofollow, true);
});

test("readRobotsMetaFromHtml — picks up name=robots and name=googlebot", () => {
  const $ = cheerio.load(`
    <html><head>
      <meta name="robots" content="noindex">
      <meta name="googlebot" content="nofollow">
    </head><body></body></html>
  `);
  const contents = readRobotsMetaFromHtml($);
  assert.deepEqual(contents, ["noindex", "nofollow"]);
});

test("extractJsonLd — parses valid JSON-LD blocks", () => {
  const $ = cheerio.load(`
    <html><head>
      <script type="application/ld+json">{"@type":"Sermon","name":"Hope"}</script>
      <script type="application/ld+json">{"@type":"Event","startDate":"2026-05-18"}</script>
    </head></html>
  `);
  const blocks = extractJsonLd($);
  assert.equal(blocks.length, 2);
});

test("extractJsonLd — silently drops invalid blocks", () => {
  const $ = cheerio.load(`
    <html><head>
      <script type="application/ld+json">{"@type":"Good"}</script>
      <script type="application/ld+json">{this is invalid</script>
    </head></html>
  `);
  const blocks = extractJsonLd($);
  assert.equal(blocks.length, 1);
});

test("summarizeJsonLd — pulls Sermon speaker, date, series from @graph", () => {
  const blocks = [
    {
      "@graph": [
        {
          "@type": "Sermon",
          name: "Hope That Holds",
          datePublished: "2026-04-13",
          author: { "@type": "Person", name: "Pastor Jeff Manion" },
          isPartOf: { "@type": "CreativeWorkSeries", name: "Sermon on the Mount" },
        },
      ],
    },
  ];
  const hints = summarizeJsonLd(blocks);
  assert.equal(hints.speaker, "Pastor Jeff Manion");
  assert.equal(hints.date_published, "2026-04-13");
  assert.equal(hints.series, "Sermon on the Mount");
  assert.ok(hints.schema_types.includes("Sermon"));
});

test("summarizeJsonLd — pulls Event startDate and location.name", () => {
  const hints = summarizeJsonLd([
    {
      "@type": "Event",
      startDate: "2026-06-01T10:00:00",
      location: { "@type": "Place", name: "Ada Bible Church - Ada Campus" },
    },
  ]);
  assert.equal(hints.event_start, "2026-06-01T10:00:00");
  assert.equal(hints.event_location, "Ada Bible Church - Ada Campus");
});

test("summarizeJsonLd — tolerates empty input", () => {
  const hints = summarizeJsonLd([]);
  assert.deepEqual(hints.schema_types, []);
  assert.equal(hints.speaker, undefined);
});
