export async function fetchRobotsStatus(startUrl: string, userAgent: string): Promise<{
  status: "found" | "not_found" | "error" | "skipped";
  body: string | null;
}> {
  try {
    const u = new URL("/robots.txt", startUrl).toString();
    const res = await fetch(u, { headers: { "user-agent": userAgent } });
    if (res.status === 200) {
      return { status: "found", body: await res.text() };
    }
    if (res.status === 404) return { status: "not_found", body: null };
    return { status: "error", body: null };
  } catch {
    return { status: "error", body: null };
  }
}

// Very light-weight robots.txt directive check for the * user-agent.
// We do NOT need a full RFC parser for a single-site polite mirror;
// any Disallow path prefix match makes us skip the URL.
export function isDisallowedByRobots(url: string, robotsBody: string | null): boolean {
  if (!robotsBody) return false;
  const lines = robotsBody.split(/\r?\n/);
  let active = false;
  const disallows: string[] = [];
  for (const line of lines) {
    const trimmed = line.split("#")[0].trim();
    if (!trimmed) continue;
    const [rawKey, ...rest] = trimmed.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      active = value === "*";
    } else if (active && key === "disallow" && value) {
      disallows.push(value);
    }
  }
  try {
    const path = new URL(url).pathname;
    return disallows.some((d) => path.startsWith(d));
  } catch {
    return false;
  }
}
