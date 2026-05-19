import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeUrl,
  isInternal,
  isBlockedHost,
  isBlockedPath,
  isAssetUrl,
  shouldSkipScheme,
  slugFromUrl,
  filterUrl,
} from "../src/urlUtils.js";
import type { CrawlerConfig } from "../src/types.js";

const cfg: CrawlerConfig = {
  startUrl: "https://www.adabible.org/",
  allowedHosts: ["www.adabible.org", "adabible.org"],
  blockedHosts: ["my.adabible.org"],
  blockedPathPatterns: ["/login", "/account", "/my-account", "/admin", "/checkout"],
  skipExtensions: [".pdf", ".jpg", ".png", ".css"],
  trackingParams: ["utm_source", "utm_medium", "fbclid"],
  maxPages: 10,
  maxDepth: 2,
  delayMs: 0,
  concurrency: 1,
  navigationTimeoutMs: 1000,
  userAgent: "test",
  outputDir: "mirror",
  saveRawHtml: false,
  downloadImages: false,
  respectRobotsTxt: false,
  prioritySeeds: [],
};

test("normalizeUrl strips trailing slash on non-root paths", () => {
  assert.equal(normalizeUrl("https://www.adabible.org/visit/"), "https://www.adabible.org/visit");
  assert.equal(normalizeUrl("https://www.adabible.org/"), "https://www.adabible.org/");
});

test("normalizeUrl strips tracking params and fragments", () => {
  const got = normalizeUrl(
    "https://www.adabible.org/page?utm_source=fb&keep=1&fbclid=abc#section",
    cfg.trackingParams,
  );
  assert.equal(got, "https://www.adabible.org/page?keep=1");
});

test("normalizeUrl drops empty query params (e.g. WordPress ?s=)", () => {
  assert.equal(
    normalizeUrl("https://www.adabible.org/?s=", []),
    "https://www.adabible.org/",
  );
  assert.equal(
    normalizeUrl("https://www.adabible.org/?s=hope", []),
    "https://www.adabible.org/?s=hope",
  );
});

test("normalizeUrl lowercases host", () => {
  assert.equal(normalizeUrl("https://WWW.AdaBible.Org/visit"), "https://www.adabible.org/visit");
});

test("isInternal accepts allowlisted hosts only", () => {
  assert.equal(isInternal("https://www.adabible.org/x", cfg.allowedHosts), true);
  assert.equal(isInternal("https://example.com/x", cfg.allowedHosts), false);
});

test("isBlockedHost matches my.adabible.org", () => {
  assert.equal(isBlockedHost("https://my.adabible.org/account", cfg.blockedHosts), true);
  assert.equal(isBlockedHost("https://www.adabible.org/", cfg.blockedHosts), false);
});

test("isBlockedPath catches /login and /account", () => {
  assert.equal(isBlockedPath("https://www.adabible.org/login", cfg.blockedPathPatterns), true);
  assert.equal(isBlockedPath("https://www.adabible.org/my-account/profile", cfg.blockedPathPatterns), true);
  assert.equal(isBlockedPath("https://www.adabible.org/visit", cfg.blockedPathPatterns), false);
});

test("isAssetUrl flags binary extensions", () => {
  assert.equal(isAssetUrl("https://x/y.pdf", cfg.skipExtensions), true);
  assert.equal(isAssetUrl("https://x/y", cfg.skipExtensions), false);
});

test("shouldSkipScheme blocks mailto/tel/javascript", () => {
  assert.equal(shouldSkipScheme("mailto:a@b.com"), true);
  assert.equal(shouldSkipScheme("tel:+1234"), true);
  assert.equal(shouldSkipScheme("javascript:void(0)"), true);
  assert.equal(shouldSkipScheme("https://x/y"), false);
});

test("slugFromUrl generates safe slugs", () => {
  assert.equal(slugFromUrl("https://www.adabible.org/"), "index");
  assert.equal(slugFromUrl("https://www.adabible.org/visit"), "visit");
  assert.equal(slugFromUrl("https://www.adabible.org/next-steps/baptism"), "next-steps/baptism");
  assert.equal(slugFromUrl("https://www.adabible.org/messages/Some%20Title"), "messages/some-20title");
});

test("filterUrl integration — private URL skipped", () => {
  const r = filterUrl("https://my.adabible.org/account", cfg);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "blocked-host");
});

test("filterUrl integration — external URL skipped", () => {
  const r = filterUrl("https://facebook.com/adabible", cfg);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "external-host");
});

test("filterUrl integration — login path skipped", () => {
  const r = filterUrl("https://www.adabible.org/login", cfg);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "blocked-path");
});

test("filterUrl integration — asset extension skipped", () => {
  const r = filterUrl("https://www.adabible.org/some/file.pdf", cfg);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "asset-extension");
});

test("filterUrl integration — clean internal URL accepted", () => {
  const r = filterUrl("https://www.adabible.org/visit", cfg);
  assert.equal(r.ok, true);
});
