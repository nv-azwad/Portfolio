// Build step 3 of 3 (see "build" in package.json): writes the rendered page into dist/index.html
// so the text, the h1 and every link are in the initial HTML, then React hydrates it.
// Any problem fails the build with a non-zero exit, so a broken page can never deploy.
import { readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "dist", "index.html");
const serverEntry = path.join(root, "dist-ssr", "entry-server.js");
const MARKER = "<!--app-html-->";

function fail(message) {
  console.error(`\n[prerender] FAILED: ${message}\n`);
  process.exit(1);
}

try {
  const template = await readFile(htmlPath, "utf8");
  const markers = template.split(MARKER).length - 1;
  if (markers !== 1) fail(`expected one ${MARKER} marker in dist/index.html, found ${markers}`);
  if (template.includes("<!--app-head-->")) fail("the <head> tags were not written (site-meta plugin)");

  const { render, SITE } = await import(pathToFileURL(serverEntry).href);
  const appHtml = render();

  const h1s = appHtml.match(/<h1[\s>]/g) ?? [];
  if (h1s.length !== 1) fail(`the page must have exactly one <h1>, it has ${h1s.length}`);
  if (appHtml.length < 2000) fail(`the rendered page is suspiciously short (${appHtml.length} characters)`);

  // The h1 must carry the real name and role as text (the particles only ever draw over it).
  const h1Text = (appHtml.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  for (const word of SITE.name.split(" ")) {
    if (!h1Text.includes(word)) fail(`the h1 is missing "${word}" (found: "${h1Text}")`);
  }
  if (!h1Text.includes(SITE.role.split("-")[0])) fail(`the h1 is missing the role (found: "${h1Text}")`);
  if (/<canvas/i.test(appHtml)) fail("a <canvas> was prerendered; the particle name must only mount in the browser");

  await writeFile(htmlPath, template.replace(MARKER, appHtml));
  await rm(path.join(root, "dist-ssr"), { recursive: true, force: true });
  console.log(`[prerender] wrote ${(appHtml.length / 1024).toFixed(1)} kB of HTML into dist/index.html`);
} catch (error) {
  fail(error instanceof Error ? `${error.message}\n${error.stack}` : String(error));
}
