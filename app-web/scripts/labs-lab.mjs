/**
 * The labs lab: any virtual practical as one page that needs no server, for looking at the bench while drawing it.
 *   node scripts/labs-lab.mjs build [outDir]
 * Then open index.html with a query (see scripts/labs-lab/main.tsx), for example ?lab=chemistry/salt-analysis&open=1&seed=7
 * Marks are worked out in the page by the same domain code the server runs.
 */
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "package.json"));
const { build } = require("esbuild");
const out = path.resolve(process.argv[3] ?? path.join(root, ".next/labs-lab"));
mkdirSync(out, { recursive: true });

const layout = readFileSync(path.join(root, "app/layout.tsx"), "utf8");
const styles = [...layout.matchAll(/import "@\/(src\/[^"]+\.css)"/g)].map((m) => `@import "./${m[1]}";`);
const fonts = [...layout.matchAll(/import "((?:@fontsource|katex)[^"]+\.css)"/g)].map((m) => `@import "${m[1]}";`);
const common = { bundle: true, absWorkingDir: root, logLevel: "error", loader: { ".woff2": "dataurl", ".woff": "empty", ".ttf": "empty", ".svg": "dataurl", ".png": "dataurl" } };

const labsDir = path.join(root, "content/labs");
const experiments = {};
for (const subject of readdirSync(labsDir)) for (const file of readdirSync(path.join(labsDir, subject))) experiments[`${subject}/${file.replace(".json", "")}`] = JSON.parse(readFileSync(path.join(labsDir, subject, file), "utf8"));

/** Server actions become the in-page ones; `labs:all` is every experiment file. */
const plugin = {
  name: "labs-lab",
  setup(b) {
    b.onResolve({ filter: /server\/(lab|notebook)-actions$/ }, () => ({ path: path.join(root, "scripts/labs-lab/actions.ts") }));
    b.onResolve({ filter: /^labs:all$/ }, () => ({ path: "labs:all", namespace: "labs" }));
    b.onLoad({ filter: /.*/, namespace: "labs" }, () => ({ contents: JSON.stringify(experiments), loader: "json" }));
  },
};
const stubs = path.join(root, "scripts/arena-lab/stubs.tsx");
await Promise.all([
  build({ ...common, external: ["/fonts/*", "/images/*", "/icons/*"], stdin: { contents: [...fonts, ...styles].join("\n"), loader: "css", resolveDir: root, sourcefile: "lab.css" }, outfile: path.join(out, "lab.css") }),
  build({ ...common, entryPoints: [path.join(root, "scripts/labs-lab/main.tsx")], outfile: path.join(out, "lab.js"), jsx: "automatic", format: "iife", define: { "process.env.NODE_ENV": '"production"' }, alias: { "next/link": stubs, "next/navigation": stubs }, tsconfig: path.join(root, "tsconfig.json"), plugins: [plugin] }),
]);
writeFileSync(path.join(out, "index.html"), '<!doctype html><html lang="en" data-level="secondary"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="lab.css"><style>body{margin:0}</style><div id="root"></div><script src="lab.js"></script></html>');
console.log(pathToFileURL(path.join(out, "index.html")).href);
