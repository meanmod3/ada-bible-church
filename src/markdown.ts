import TurndownService from "turndown";
// @ts-expect-error - no types ship with this plugin
import { gfm, tables } from "turndown-plugin-gfm";
import type { PageClass } from "./types.js";

const td = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "_",
  linkStyle: "inlined",
});
td.use(gfm);
td.use(tables);

td.addRule("imageWithAlt", {
  filter: "img",
  replacement: (_content, node) => {
    const el = node as HTMLImageElement;
    const alt = (el.getAttribute("alt") || "").trim();
    const src = el.getAttribute("src") || "";
    if (!alt) return "";
    return `![${alt}](${src})`;
  },
});

td.addRule("dropEmptyLinks", {
  filter: (node) => {
    if (node.nodeName !== "A") return false;
    const text = (node.textContent || "").trim();
    return text.length === 0;
  },
  replacement: () => "",
});

export function htmlToMarkdown(html: string): string {
  return td
    .turndown(html)
    .replace(/\n{3,}/g, "\n\n")
    // Visual underscore separators (`____` or escaped `\_\_\_...`) → real HR.
    .replace(/^(?:\\?_){4,}\s*$/gm, "---")
    // Collapse runs of adjacent inline links (`)[` with no whitespace) by
    // inserting a single space — happens when extracted from compact UI markup.
    .replace(/\)\[/g, ") [")
    .trim();
}

export type Frontmatter = {
  source_url: string;
  title: string;
  description: string;
  crawl_date: string;
  content_type: PageClass;
  depth: number;
  canonical_url?: string | null;
  schema_types?: string[];
  speaker?: string;
  date_published?: string;
  series?: string;
  event_start?: string;
  event_location?: string;
};

function yamlEscape(value: string): string {
  return String(value).replace(/"/g, '\\"');
}

export function renderFrontmatter(fm: Frontmatter): string {
  const lines: string[] = ["---"];
  lines.push(`source_url: "${yamlEscape(fm.source_url)}"`);
  lines.push(`title: "${yamlEscape(fm.title || "")}"`);
  lines.push(`description: "${yamlEscape(fm.description || "")}"`);
  lines.push(`crawl_date: "${fm.crawl_date}"`);
  lines.push(`content_type: "${fm.content_type}"`);
  lines.push(`depth: ${fm.depth}`);
  if (fm.canonical_url) {
    lines.push(`canonical_url: "${yamlEscape(fm.canonical_url)}"`);
  }
  if (fm.schema_types && fm.schema_types.length > 0) {
    lines.push(`schema_types: [${fm.schema_types.map((t) => `"${yamlEscape(t)}"`).join(", ")}]`);
  }
  if (fm.speaker) lines.push(`speaker: "${yamlEscape(fm.speaker)}"`);
  if (fm.date_published) lines.push(`date_published: "${yamlEscape(fm.date_published)}"`);
  if (fm.series) lines.push(`series: "${yamlEscape(fm.series)}"`);
  if (fm.event_start) lines.push(`event_start: "${yamlEscape(fm.event_start)}"`);
  if (fm.event_location) lines.push(`event_location: "${yamlEscape(fm.event_location)}"`);
  lines.push("---", "");
  return lines.join("\n");
}

export function buildMarkdownDocument(fm: Frontmatter, body: string): string {
  return `${renderFrontmatter(fm)}\n${body.trim()}\n`;
}
