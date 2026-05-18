import { test } from "node:test";
import assert from "node:assert/strict";
import * as cheerio from "cheerio";
import { removeBoilerplate, findMainContent } from "../src/boilerplate.js";
import { extractContent } from "../src/extractor.js";

const html = `
<html><head>
  <title>Visit Ada Bible Church</title>
  <meta name="description" content="What to expect on your first visit.">
  <link rel="canonical" href="https://www.adabible.org/visit">
</head>
<body>
  <header>
    <nav class="megamenu"><a href="/">Home</a><a href="/visit">Visit</a></nav>
  </header>
  <div class="cookie-banner">We use cookies. <button>OK</button></div>
  <main>
    <h1>Plan Your Visit</h1>
    <p>Welcome! Here is what to expect on Sunday.</p>
    <ul><li>Doors open 30 min early</li><li>Coffee in the lobby</li></ul>
    <a href="/locations">Find a campus</a>
    <a href="https://twitter.com/adabible">Twitter</a>
  </main>
  <footer><nav class="mobile-nav"><a href="/contact">Contact</a></nav>
    <div class="social-links"><a href="https://facebook.com/adabible">FB</a></div>
  </footer>
</body></html>
`;

test("removeBoilerplate strips nav, header, footer, cookie banner", () => {
  const $ = cheerio.load(html);
  removeBoilerplate($);
  assert.equal($("nav").length, 0);
  assert.equal($("header").length, 0);
  assert.equal($("footer").length, 0);
  assert.equal($(".cookie-banner").length, 0);
});

test("findMainContent prefers <main> when present", () => {
  const $ = cheerio.load(html);
  removeBoilerplate($);
  const main = findMainContent($);
  const text = main.text().toLowerCase();
  assert.ok(text.includes("plan your visit"));
});

test("extractContent collects title, description, canonical, and headings", () => {
  const r = extractContent(html, "https://www.adabible.org/visit", ["www.adabible.org"]);
  assert.equal(r.title, "Visit Ada Bible Church");
  assert.equal(r.description, "What to expect on your first visit.");
  assert.equal(r.canonicalUrl, "https://www.adabible.org/visit");
  assert.deepEqual(r.headings, ["Plan Your Visit"]);
});

test("extractContent collects internal/external links from the full page", () => {
  const r = extractContent(html, "https://www.adabible.org/visit", ["www.adabible.org"]);
  // Internal: /locations, /visit, /, /contact => 4 unique absolute URLs.
  assert.ok(r.internalLinks.some((l) => l.endsWith("/locations")));
  assert.ok(r.internalLinks.some((l) => l.endsWith("/contact")));
  // External: twitter, facebook.
  assert.ok(r.externalLinks.some((l) => l.includes("twitter.com")));
  assert.ok(r.externalLinks.some((l) => l.includes("facebook.com")));
});

test("extractContent produces clean markdown body without nav/cookie noise", () => {
  const r = extractContent(html, "https://www.adabible.org/visit", ["www.adabible.org"]);
  const body = r.bodyMarkdown.toLowerCase();
  assert.ok(body.includes("plan your visit"));
  assert.ok(body.includes("welcome"));
  assert.ok(!body.includes("we use cookies"));
  assert.ok(!body.includes("megamenu"));
});

test("contentHash is stable for identical inputs", () => {
  const r1 = extractContent(html, "https://www.adabible.org/visit", ["www.adabible.org"]);
  const r2 = extractContent(html, "https://www.adabible.org/visit", ["www.adabible.org"]);
  assert.equal(r1.contentHash, r2.contentHash);
});

test("extractContent honors rel=nofollow on links", () => {
  const h = `<html><body><main>
    <a href="/follow-me">follow</a>
    <a href="/skip-me" rel="nofollow">skip</a>
    <a href="/multi-rel" rel="ugc nofollow">also skip</a>
  </main></body></html>`;
  const r = extractContent(h, "https://www.adabible.org/x", ["www.adabible.org"]);
  assert.ok(r.internalLinks.some((l) => l.endsWith("/follow-me")));
  assert.ok(!r.internalLinks.some((l) => l.endsWith("/skip-me")));
  assert.ok(!r.internalLinks.some((l) => l.endsWith("/multi-rel")));
});

test("extractContent: page-level meta robots nofollow drops ALL outbound links", () => {
  const h = `<html><head>
    <meta name="robots" content="nofollow">
  </head><body><main><a href="/a">a</a><a href="/b">b</a></main></body></html>`;
  const r = extractContent(h, "https://www.adabible.org/x", ["www.adabible.org"]);
  assert.equal(r.internalLinks.length, 0);
  assert.equal(r.robots.nofollow, true);
});

test("extractContent: X-Robots-Tag header noindex surfaces in robots", () => {
  const h = `<html><body><main><h1>x</h1></main></body></html>`;
  const r = extractContent(h, "https://www.adabible.org/x", ["www.adabible.org"], "noindex");
  assert.equal(r.robots.noindex, true);
});

test("extractContent: pulls speaker + series from sermon JSON-LD", () => {
  const h = `<html><head>
    <script type="application/ld+json">
    {"@type":"Sermon","author":{"@type":"Person","name":"Jeff Manion"},"isPartOf":{"name":"Acts"}}
    </script>
  </head><body><main><h1>Sermon</h1></main></body></html>`;
  const r = extractContent(h, "https://www.adabible.org/messages/sermon", ["www.adabible.org"]);
  assert.equal(r.structured.speaker, "Jeff Manion");
  assert.equal(r.structured.series, "Acts");
  assert.ok(r.structured.schema_types.includes("Sermon"));
});

test("extractContent: counts images with and without alt", () => {
  const h = `<html><body><main>
    <img src="/a.jpg" alt="Sunday service">
    <img src="/b.jpg" alt="">
    <img src="/c.jpg">
  </main></body></html>`;
  const r = extractContent(h, "https://www.adabible.org/x", ["www.adabible.org"]);
  assert.equal(r.imageAltCount, 1);
  assert.equal(r.imagesMissingAlt, 2);
});
