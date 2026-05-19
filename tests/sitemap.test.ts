import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSitemap, extractSitemapUrlsFromRobots, classifySitemapSource } from "../src/sitemap.js";

test("parseSitemap extracts <loc> URLs from urlset", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset>
      <url><loc>https://www.adabible.org/visit</loc></url>
      <url><loc>https://www.adabible.org/locations/ada</loc></url>
    </urlset>`;
  const r = parseSitemap(xml);
  assert.deepEqual(r.urls, ["https://www.adabible.org/visit", "https://www.adabible.org/locations/ada"]);
  assert.deepEqual(r.sub_sitemaps, []);
});

test("parseSitemap treats sitemapindex as sub_sitemaps", () => {
  const xml = `<sitemapindex>
    <sitemap><loc>https://www.adabible.org/sermon-sitemap.xml</loc></sitemap>
    <sitemap><loc>https://www.adabible.org/location-sitemap.xml</loc></sitemap>
  </sitemapindex>`;
  const r = parseSitemap(xml);
  assert.deepEqual(r.urls, []);
  assert.deepEqual(r.sub_sitemaps, [
    "https://www.adabible.org/sermon-sitemap.xml",
    "https://www.adabible.org/location-sitemap.xml",
  ]);
});

test("parseSitemap handles CDATA-wrapped <loc> (AIO SEO / Yoast convention)", () => {
  const xml = `<?xml version="1.0"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc><![CDATA[https://www.adabible.org/sermon-sitemap.xml]]></loc>
    <lastmod><![CDATA[2026-05-01]]></lastmod>
  </sitemap>
  <sitemap>
    <loc><![CDATA[https://www.adabible.org/location-sitemap.xml]]></loc>
  </sitemap>
</sitemapindex>`;
  const r = parseSitemap(xml);
  assert.deepEqual(r.urls, []);
  assert.deepEqual(r.sub_sitemaps, [
    "https://www.adabible.org/sermon-sitemap.xml",
    "https://www.adabible.org/location-sitemap.xml",
  ]);
});

test("parseSitemap handles mixed CDATA and bare <loc>", () => {
  const xml = `<urlset>
    <url><loc><![CDATA[https://a/x]]></loc></url>
    <url><loc>https://a/y</loc></url>
  </urlset>`;
  const r = parseSitemap(xml);
  assert.deepEqual(r.urls, ["https://a/x", "https://a/y"]);
});

test("parseSitemap decodes XML entities", () => {
  const xml = `<urlset><url><loc>https://www.adabible.org/foo?bar=1&amp;baz=2</loc></url></urlset>`;
  const r = parseSitemap(xml);
  assert.equal(r.urls[0], "https://www.adabible.org/foo?bar=1&baz=2");
});

test("extractSitemapUrlsFromRobots parses Sitemap: lines", () => {
  const robots = `User-agent: *
Disallow: /wp-admin/
Sitemap: https://www.adabible.org/sitemap.xml
sitemap: https://www.adabible.org/sitemap.rss
# Sitemap: https://www.adabible.org/commented.xml`;
  const out = extractSitemapUrlsFromRobots(robots);
  assert.deepEqual(out, [
    "https://www.adabible.org/sitemap.xml",
    "https://www.adabible.org/sitemap.rss",
  ]);
});

test("extractSitemapUrlsFromRobots returns [] for empty/null", () => {
  assert.deepEqual(extractSitemapUrlsFromRobots(null), []);
  assert.deepEqual(extractSitemapUrlsFromRobots(""), []);
});

test("classifySitemapSource — content type per AIO SEO / WP conventions", () => {
  assert.equal(classifySitemapSource("https://www.adabible.org/sermon-sitemap.xml"), "sermon_or_message");
  assert.equal(classifySitemapSource("https://www.adabible.org/series-sitemap.xml"), "sermon_or_message");
  assert.equal(classifySitemapSource("https://www.adabible.org/location-sitemap.xml"), "location");
  assert.equal(classifySitemapSource("https://www.adabible.org/ministry-sitemap.xml"), "ministry");
  assert.equal(classifySitemapSource("https://www.adabible.org/btw_post-sitemap2.xml"), "devotional");
  assert.equal(classifySitemapSource("https://www.adabible.org/ada_job-sitemap.xml"), "job");
  assert.equal(classifySitemapSource("https://www.adabible.org/team-sitemap.xml"), "general_page");
  assert.equal(classifySitemapSource("https://www.adabible.org/post-sitemap.xml"), null);
});
