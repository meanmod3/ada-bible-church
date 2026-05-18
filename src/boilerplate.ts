import type { CheerioAPI } from "cheerio";

const STRIP_SELECTORS = [
  "script",
  "style",
  "noscript",
  "iframe",
  "svg",
  "nav",
  "header",
  "footer",
  "form",            // forms are interactive — never content
  "select",          // filter dropdowns leak as concatenated text
  "option",
  "input",
  "button",          // standalone buttons rarely carry content we want
  "[role=navigation]",
  "[role=banner]",
  "[role=contentinfo]",
  "[role=search]",
  "[role=dialog]",
  "[aria-label*='cookie' i]",
  "[aria-label*='consent' i]",
  "[class*='cookie' i]",
  "[id*='cookie' i]",
  "[class*='consent' i]",
  "[class*='banner' i]",
  "[class*='modal' i]",
  "[class*='popup' i]",
  "[class*='newsletter' i]",
  "[class*='megamenu' i]",
  "[class*='mega-menu' i]",
  "[class*='mobile-nav' i]",
  "[class*='mobile-menu' i]",
  "[class*='offcanvas' i]",
  "[class*='off-canvas' i]",
  "[class*='social-links' i]",
  "[class*='social-icons' i]",
  "[class*='breadcrumb' i]",
  "[class*='skip-link' i]",
  "[class*='search-form' i]",
  "[class*='search-bar' i]",
  "[class*='filter-bar' i]",
  ".sr-only",
  "[aria-hidden=true]",
];

export function removeBoilerplate($: CheerioAPI): void {
  for (const sel of STRIP_SELECTORS) {
    $(sel).remove();
  }
  // Strip empty containers
  $("div, section, article").each((_, el) => {
    const $el = $(el);
    const text = $el.text().trim();
    if (!text && $el.find("img").length === 0) {
      $el.remove();
    }
  });
}

export function findMainContent($: CheerioAPI): cheerio.Cheerio<any> {
  const candidates = ["main", "article", "[role=main]", "#main", "#content", ".main-content", ".page-content", ".entry-content"];
  for (const sel of candidates) {
    const node = $(sel).first();
    if (node.length && node.text().trim().length > 80) {
      return node as unknown as cheerio.Cheerio<any>;
    }
  }
  return $("body") as unknown as cheerio.Cheerio<any>;
}
