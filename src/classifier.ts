import type { PageClass } from "./types.js";

// Boundary `(?:[\/\-]|$)` lets keywords match when followed by either `/`,
// end-of-path, OR `-` (e.g. /contact-us, /watch-online, /sermon-discussion-guide).
const B = "(?:[\\/\\-]|$)";
const PATTERNS: Array<{ re: RegExp; cls: PageClass }> = [
  { re: /^\/?$/, cls: "homepage" },
  { re: new RegExp(`\\/locations?${B}`, "i"), cls: "location" },
  { re: new RegExp(`\\/campus(?:es)?${B}`, "i"), cls: "location" },
  { re: new RegExp(`\\/(?:ministries|ministry|men|women|kids?|children|students?|singles?|marriage|small-groups|care|missions|family|youngadults|young-adults)${B}`, "i"), cls: "ministry" },
  // Sermon / message / watch / podcast — must come BEFORE devotional to avoid
  // /sermon-discussion-guide being misrouted as "devotional" via "guide".
  { re: new RegExp(`\\/(?:messages?|sermons?|series|watch|talks?|teaching|podcasts?|live)${B}`, "i"), cls: "sermon_or_message" },
  { re: new RegExp(`\\/(?:devotionals?|beyond-the-weekend|btw|daily-reading)${B}`, "i"), cls: "devotional" },
  { re: new RegExp(`\\/(?:events?|calendar|sign-?up)${B}`, "i"), cls: "event" },
  { re: new RegExp(`\\/(?:giving?|give|tithe|donate?|generosity)${B}`, "i"), cls: "giving" },
  { re: new RegExp(`\\/(?:contact|connect|get-in-touch)${B}`, "i"), cls: "contact" },
  { re: new RegExp(`\\/(?:jobs?|careers?|employment|hiring|work-with-us)${B}`, "i"), cls: "job" },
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
