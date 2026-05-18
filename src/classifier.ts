import type { PageClass } from "./types.js";

const PATTERNS: Array<{ re: RegExp; cls: PageClass }> = [
  { re: /^\/?$/, cls: "homepage" },
  { re: /\/locations?(\/|$)/i, cls: "location" },
  { re: /\/campus(es)?(\/|$)/i, cls: "location" },
  { re: /\/(ministries|ministry|men|women|kids?|children|students?|singles?|marriage|small-groups|care|missions|family)(\/|$)/i, cls: "ministry" },
  { re: /\/(messages?|sermons?|series|watch|talks?|teaching|podcasts?)(\/|$)/i, cls: "sermon_or_message" },
  { re: /\/(devotionals?|beyond-the-weekend|btw|daily-reading|guide)(\/|$)/i, cls: "devotional" },
  { re: /\/(events?|calendar|sign-?up)(\/|$)/i, cls: "event" },
  { re: /\/(giving?|give|tithe|donate?|generosity)(\/|$)/i, cls: "giving" },
  { re: /\/(contact|connect|get-in-touch)(\/|$)/i, cls: "contact" },
  { re: /\/(jobs?|careers?|employment|hiring|work-with-us)(\/|$)/i, cls: "job" },
];

export function classifyPath(pathname: string): PageClass {
  const p = pathname.toLowerCase();
  if (p === "" || p === "/") return "homepage";
  for (const { re, cls } of PATTERNS) {
    if (re.test(p)) return cls;
  }
  return "general_page";
}

export function classifyUrl(url: string): PageClass {
  try {
    const u = new URL(url);
    return classifyPath(u.pathname);
  } catch {
    return "general_page";
  }
}

export function classifyOutputSubdir(cls: PageClass): string {
  switch (cls) {
    case "homepage": return "";
    case "location": return "locations";
    case "ministry": return "ministries";
    case "sermon_or_message": return "watch";
    case "devotional": return "resources";
    case "event": return "pages";
    case "giving": return "pages";
    case "contact": return "pages";
    case "job": return "pages";
    default: return "pages";
  }
}
