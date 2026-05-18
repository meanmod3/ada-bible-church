import { rmSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const target = resolve("mirror");
if (existsSync(target)) {
  rmSync(target, { recursive: true, force: true });
  console.log(`[clean] removed ${target}`);
} else {
  console.log("[clean] nothing to remove");
}
