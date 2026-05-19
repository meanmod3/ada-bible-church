import { defineConfig } from "astro/config";

// Project pages live at https://meanmod3.github.io/ada-bible-church/
// — must set the base path so all links resolve correctly.
export default defineConfig({
  site: "https://meanmod3.github.io",
  base: "/ada-bible-church",
  output: "static",
  build: {
    inlineStylesheets: "always",
  },
});
