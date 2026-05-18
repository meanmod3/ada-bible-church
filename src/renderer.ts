import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { CrawlerConfig } from "./types.js";

export class Renderer {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;

  constructor(private readonly cfg: CrawlerConfig) {}

  async start(): Promise<void> {
    this.browser = await chromium.launch({ headless: true });
    this.context = await this.browser.newContext({
      userAgent: this.cfg.userAgent,
      viewport: { width: 1366, height: 900 },
      bypassCSP: true,
      ignoreHTTPSErrors: false,
    });
    // Block heavy/unneeded resources to be polite and fast.
    await this.context.route("**/*", (route) => {
      const type = route.request().resourceType();
      if (["image", "media", "font"].includes(type)) {
        return route.abort();
      }
      return route.continue();
    });
  }

  async stop(): Promise<void> {
    await this.context?.close();
    await this.browser?.close();
    this.context = null;
    this.browser = null;
  }

  async fetch(url: string): Promise<{
    statusCode: number | null;
    html: string;
    finalUrl: string;
  }> {
    if (!this.context) throw new Error("Renderer not started");
    const page: Page = await this.context.newPage();
    try {
      const response = await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: this.cfg.navigationTimeoutMs,
      });
      // Wait briefly for late-loading content (SPAs, hydration).
      try {
        await page.waitForLoadState("networkidle", { timeout: 8000 });
      } catch {
        // Some sites never reach networkidle; continue anyway.
      }
      await this.dismissCookieBanners(page);
      const html = await page.content();
      return {
        statusCode: response?.status() ?? null,
        html,
        finalUrl: page.url(),
      };
    } finally {
      await page.close();
    }
  }

  private async dismissCookieBanners(page: Page): Promise<void> {
    const candidates = [
      'button:has-text("Accept")',
      'button:has-text("Accept all")',
      'button:has-text("I agree")',
      'button:has-text("Got it")',
      'button:has-text("Allow all")',
      'button:has-text("OK")',
      '[id*="cookie" i] button',
      '[class*="cookie" i] button',
    ];
    for (const sel of candidates) {
      try {
        const btn = page.locator(sel).first();
        if (await btn.isVisible({ timeout: 500 })) {
          await btn.click({ timeout: 1000 });
          return;
        }
      } catch {
        /* no-op */
      }
    }
  }
}
