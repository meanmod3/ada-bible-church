import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyUrl, classifyOutputSubdir } from "../src/classifier.js";

test("homepage detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/"), "homepage");
});

test("locations detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/locations/ada"), "location");
  assert.equal(classifyUrl("https://www.adabible.org/campuses/east"), "location");
});

test("ministries detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/ministries/kids"), "ministry");
  assert.equal(classifyUrl("https://www.adabible.org/men"), "ministry");
  assert.equal(classifyUrl("https://www.adabible.org/small-groups"), "ministry");
  assert.equal(classifyUrl("https://www.adabible.org/marriage"), "ministry");
});

test("messages / watch detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/messages/2026-01-01"), "sermon_or_message");
  assert.equal(classifyUrl("https://www.adabible.org/watch/live"), "sermon_or_message");
  assert.equal(classifyUrl("https://www.adabible.org/podcasts/btw"), "sermon_or_message");
});

test("devotional detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/beyond-the-weekend/2026-04-17"), "devotional");
  assert.equal(classifyUrl("https://www.adabible.org/devotionals"), "devotional");
});

test("giving detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/giving"), "giving");
  assert.equal(classifyUrl("https://www.adabible.org/give"), "giving");
});

test("contact detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/contact"), "contact");
});

test("jobs detected", () => {
  assert.equal(classifyUrl("https://www.adabible.org/jobs"), "job");
  assert.equal(classifyUrl("https://www.adabible.org/careers"), "job");
});

test("unknown falls back to general_page", () => {
  assert.equal(classifyUrl("https://www.adabible.org/some/random/thing"), "general_page");
});

test("classifyOutputSubdir routes to expected folders", () => {
  assert.equal(classifyOutputSubdir("homepage"), "");
  assert.equal(classifyOutputSubdir("location"), "locations");
  assert.equal(classifyOutputSubdir("ministry"), "ministries");
  assert.equal(classifyOutputSubdir("sermon_or_message"), "watch");
  assert.equal(classifyOutputSubdir("devotional"), "resources");
  assert.equal(classifyOutputSubdir("general_page"), "pages");
});
