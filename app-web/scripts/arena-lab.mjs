/**
 * The arena lab: builds the live Arena's screens into one page that needs no server and no database.
 *   node scripts/arena-lab.mjs build [outDir]          writes index.html, lab.js and lab.css
 *   node scripts/arena-lab.mjs shot <outDir> <WxH> <name=query>...   screenshots, e.g. "lobby=world=regatta&stage=lobby"
 *      a query may end with "@2,6,10": seconds after opening to take pictures at. "still=1" asks for reduced motion.
 * See scripts/arena-lab/main.tsx for what the query can say.
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "package.json"));
const { build } = require("esbuild");

async function make(out) {
  mkdirSync(out, { recursive: true });
  // The app's own stylesheets, in the app's order.
  const styles = [...readFileSync(path.join(root, "app/layout.tsx"), "utf8").matchAll(/import "@\/(src\/[^"]+\.css)"/g)].map((m) => m[1]);
  const fonts = [...readFileSync(path.join(root, "app/layout.tsx"), "utf8").matchAll(/import "((?:@fontsource|katex)[^"]+\.css)"/g)].map((m) => m[1]);
  const common = { bundle: true, absWorkingDir: root, outdir: out, logLevel: "error", loader: { ".woff2": "dataurl", ".woff": "empty", ".ttf": "empty", ".svg": "dataurl", ".png": "dataurl" }, };
  await build({ ...common, external: ["/fonts/*", "/images/*", "/icons/*"], stdin: { contents: [...fonts.map((f) => `@import "${f}";`), ...styles.map((f) => `@import "./${f}";`)].join("\n"), loader: "css", resolveDir: root, sourcefile: "lab.css" }, outdir: undefined, outfile: path.join(out, "lab.css") });
  const stubs = path.join(root, "scripts/arena-lab/stubs.tsx");
  await build({ ...common, entryPoints: { lab: path.join(root, "scripts/arena-lab/main.tsx") }, jsx: "automatic", format: "iife", define: { "process.env.NODE_ENV": '"production"' }, alias: { "next/link": stubs, "next/navigation": stubs }, tsconfig: path.join(root, "tsconfig.json") });
  writeFileSync(path.join(out, "index.html"), '<!doctype html><html lang="en" data-level="secondary"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="lab.css"><style>body{margin:0}.lab-poster{position:fixed;inset:0;width:100vw;height:100vh}</style><div id="root"></div><script src="lab.js"></script></html>');
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === "build") {
  const out = path.resolve(rest[0] ?? path.join(root, ".next/arena-lab"));
  await make(out);
  console.log(pathToFileURL(path.join(out, "index.html")).href);
} else if (mode === "shot") {
  const [out, size, ...specs] = rest;
  await make(path.join(out, "lab"));
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
  const [width, height] = size.split("x").map(Number);
  for (const spec of specs) {
    const at = spec.indexOf("=");
    const [name, tail] = [spec.slice(0, at), spec.slice(at + 1)];
    const [query, times = "2"] = tail.split("@");
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: query.includes("still=1") ? "reduce" : "no-preference" });
    page.on("pageerror", (e) => console.log("ERROR", name, e.message));
    page.on("console", (m) => m.type() === "error" && !m.text().includes("ERR_FILE_NOT_FOUND") && console.log("console", name, m.text().slice(0, 300)));
    await page.goto(`${pathToFileURL(path.join(out, "lab/index.html")).href}?${query}`);
    let gone = 0;
    for (const t of times.split(",").map(Number)) {
      await page.waitForTimeout((t - gone) * 1000);
      gone = t;
      await page.screenshot({ path: path.join(out, times.includes(",") ? `${name}-${t}.png` : `${name}.png`) });
    }
    await page.close();
  }
  await browser.close();
  console.log("done", out);
}
