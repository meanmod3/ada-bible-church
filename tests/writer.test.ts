import { test } from "node:test";
import assert from "node:assert/strict";
import { outputPathFor } from "../src/writer.js";

test("homepage URL writes to mirror/index.md", () => {
  assert.equal(outputPathFor("https://www.adabible.org/", "homepage", "mirror").replace(/\\/g, "/"), "mirror/index.md");
});

test("location URL writes under mirror/locations", () => {
  const p = outputPathFor("https://www.adabible.org/locations/ada", "location", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/locations/locations_ada.md");
});

test("ministry URL writes under mirror/ministries", () => {
  const p = outputPathFor("https://www.adabible.org/ministries/kids", "ministry", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/ministries/ministries_kids.md");
});

test("sermon URL writes under mirror/watch", () => {
  const p = outputPathFor("https://www.adabible.org/messages/2026-01-01-hope", "sermon_or_message", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/watch/messages_2026-01-01-hope.md");
});

test("devotional URL writes under mirror/resources", () => {
  const p = outputPathFor("https://www.adabible.org/beyond-the-weekend/today", "devotional", "mirror").replace(/\\/g, "/");
  assert.equal(p, "mirror/resources/beyond-the-weekend_today.md");
});
