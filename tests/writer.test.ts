import { test } from "node:test";
import assert from "node:assert/strict";
import { outputPathFor } from "../src/writer.js";

test("homepage URL writes to mirror/index.md", () => {
  assert.equal(outputPathFor("https://www.adabible.org/", "homepage", "mirror").replace(/\\/g, "/"), "mirror/index.md");
});

test("location URL strips redundant 'locations' prefix", () => {
  const p = outputPathFor("https://www.adabible.org/locations/ada", "location", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/locations/ada.md");
});

test("location landing /campuses → section index", () => {
  const p = outputPathFor("https://www.adabible.org/campuses", "location", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/locations/index.md");
});

test("ministry URL strips redundant 'ministries' prefix", () => {
  const p = outputPathFor("https://www.adabible.org/ministries/kids", "ministry", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/ministries/kids.md");
});

test("ministry landing /ministries → section index", () => {
  const p = outputPathFor("https://www.adabible.org/ministries", "ministry", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/ministries/index.md");
});

test("sermon URL strips redundant 'messages' prefix", () => {
  const p = outputPathFor("https://www.adabible.org/messages/2026-01-01-hope", "sermon_or_message", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/watch/2026-01-01-hope.md");
});

test("watch landing /watch → section index", () => {
  const p = outputPathFor("https://www.adabible.org/watch", "sermon_or_message", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/watch/index.md");
});

test("devotional URL strips redundant 'beyond-the-weekend' prefix", () => {
  const p = outputPathFor("https://www.adabible.org/beyond-the-weekend/today", "devotional", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/resources/today.md");
});
