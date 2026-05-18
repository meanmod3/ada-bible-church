import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToMarkdown, renderFrontmatter, buildMarkdownDocument } from "../src/markdown.js";

test("frontmatter renders required keys with quoted strings", () => {
  const fm = renderFrontmatter({
    source_url: "https://www.adabible.org/visit",
    title: 'Visit Ada Bible "Today"',
    description: "What to expect",
    crawl_date: "2026-05-18",
    content_type: "contact",
    depth: 1,
    canonical_url: "https://www.adabible.org/visit",
  });
  assert.match(fm, /^---\n/);
  assert.match(fm, /source_url: "https:\/\/www\.adabible\.org\/visit"\n/);
  assert.match(fm, /title: "Visit Ada Bible \\"Today\\""\n/);
  assert.match(fm, /description: "What to expect"\n/);
  assert.match(fm, /crawl_date: "2026-05-18"\n/);
  assert.match(fm, /content_type: "contact"\n/);
  assert.match(fm, /depth: 1\n/);
  assert.match(fm, /canonical_url: "https:\/\/www\.adabible\.org\/visit"\n/);
  assert.match(fm, /\n---\n/);
});

test("frontmatter omits canonical when not provided", () => {
  const fm = renderFrontmatter({
    source_url: "https://x/y",
    title: "T",
    description: "D",
    crawl_date: "2026-01-01",
    content_type: "general_page",
    depth: 0,
  });
  assert.ok(!fm.includes("canonical_url"));
});

test("htmlToMarkdown produces headings and links", () => {
  const md = htmlToMarkdown('<h1>Visit Ada Bible</h1><p>See <a href="/locations">our campuses</a>.</p>');
  assert.match(md, /^# Visit Ada Bible/);
  assert.match(md, /\[our campuses\]\(\/locations\)/);
});

test("htmlToMarkdown preserves image alt text", () => {
  const md = htmlToMarkdown('<img src="https://x/y.png" alt="Sunday service crowd">');
  assert.equal(md.trim(), "![Sunday service crowd](https://x/y.png)");
});

test("htmlToMarkdown drops image with empty alt", () => {
  const md = htmlToMarkdown('<img src="https://x/spacer.png" alt="">');
  assert.equal(md.trim(), "");
});

test("htmlToMarkdown collapses underscore separators into HR", () => {
  const md = htmlToMarkdown('<p>before</p><p>_____________________________</p><p>after</p>');
  assert.match(md, /\n---\n/);
});

test("htmlToMarkdown inserts space between adjacent inline links", () => {
  const md = htmlToMarkdown('<a href="/a">A</a><a href="/b">B</a>');
  assert.match(md, /\[A\]\(\/a\) \[B\]\(\/b\)/);
});

test("htmlToMarkdown renders structured frontmatter (sermon)", () => {
  const fm = renderFrontmatter({
    source_url: "https://www.adabible.org/messages/hope",
    title: "Hope",
    description: "",
    crawl_date: "2026-05-18",
    content_type: "sermon_or_message",
    depth: 2,
    schema_types: ["Sermon"],
    speaker: "Pastor Jeff",
    series: "Acts",
    date_published: "2026-04-13",
  });
  assert.match(fm, /schema_types: \["Sermon"\]/);
  assert.match(fm, /speaker: "Pastor Jeff"/);
  assert.match(fm, /series: "Acts"/);
  assert.match(fm, /date_published: "2026-04-13"/);
});

test("buildMarkdownDocument concatenates frontmatter and body", () => {
  const doc = buildMarkdownDocument(
    {
      source_url: "https://x/y",
      title: "T",
      description: "D",
      crawl_date: "2026-01-01",
      content_type: "general_page",
      depth: 0,
    },
    "# T\n\nBody.",
  );
  assert.match(doc, /^---/);
  assert.match(doc, /# T\n\nBody\.\n$/);
});
