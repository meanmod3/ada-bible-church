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
    xRobotsTag: string | null;
    retries: number;
  }> {
    if (!this.context) throw new Error("Renderer not started");
    const maxAttempts = 3;
    let attempt = 0;
    let lastErr: unknown = null;
    while (attempt < maxAttempts) {
      attempt++;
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
        const status = response?.status() ?? null;
        // Backoff on rate-limit / server overload.
        if (status === 429 || (status !== null && status >= 500 && status < 600)) {
          if (attempt < maxAttempts) {
            await page.close();
            const wait = Math.min(30000, 2000 * 2 ** (attempt - 1));
            console.warn(`[retry ${attempt}/${maxAttempts}] status=${status} backing off ${wait}ms — ${url}`);
            await new Promise((r) => setTimeout(r, wait));
            continue;
          }
        }
        await this.dismissCookieBanners(page);
        const html = await page.content();
        const headers = response ? response.headers() : {};
        const xRobotsTag = (headers["x-robots-tag"] || headers["X-Robots-Tag"] || null) as string | null;
        return {
          statusCode: status,
          html,
          finalUrl: page.url(),
          xRobotsTag,
          retries: attempt - 1,
        };
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) {
          const wait = Math.min(15000, 1500 * 2 ** (attempt - 1));
          console.warn(`[retry ${attempt}/${maxAttempts}] error backing off ${wait}ms — ${url}`);
          await new Promise((r) => setTimeout(r, wait));
        }
      } finally {
        if (!page.isClosed()) await page.close();
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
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
