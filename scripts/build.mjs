import fs from "node:fs";
import path from "node:path";
import { transformFileSync } from "@babel/core";
import { minify } from "terser";

const root = process.cwd();
const out = path.join(root, "dist");
const ignored = new Set([".git", ".github", "node_modules", "dist", "backend", "deployment", "wrangler.toml"]);

fs.rmSync(out, { recursive: true, force: true });
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (ignored.has(entry.name)) continue;
  fs.cpSync(path.join(root, entry.name), path.join(out, entry.name), { recursive: true });
}

const indexPath = path.join(root, "index.html");
let html = fs.readFileSync(indexPath, "utf8");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf8"));
if (!/^\d{4}\.\d{2}\.\d{2}\.v\d+$/.test(version)) throw new Error("Invalid release version");
html = html.replace('src="src/version-check.js"', `src="src/version-check.js?v=${version}" data-app-version="${version}"`);
const babelTag = /<script\b([^>]*\btype=["']text\/babel["'][^>]*)><\/script>/g;
const matches = [...html.matchAll(babelTag)];
if (!matches.length) throw new Error("No Babel source scripts found in index.html");

for (const match of matches) {
  const attrs = match[1];
  const srcMatch = attrs.match(/\bsrc=["']([^"']+)["']/);
  if (!srcMatch) throw new Error("A Babel script is missing its src attribute");
  const sourcePath = srcMatch[1].split("?")[0];
  const absoluteSource = path.join(root, sourcePath);
  if (!fs.existsSync(absoluteSource)) throw new Error(`Missing source file: ${sourcePath}`);

  const compiled = transformFileSync(absoluteSource, {
    babelrc: false,
    configFile: false,
    presets: [
      ["@babel/preset-env", { targets: "> 0.5%, not dead", modules: false }],
      ["@babel/preset-react", { runtime: "classic" }]
    ],
    comments: false,
    compact: true,
    sourceMaps: false
  });
  const result = await minify(compiled.code, {
    compress: true,
    mangle: true,
    format: { comments: false }
  });
  if (!result.code) throw new Error(`Compilation produced no output: ${sourcePath}`);

  const outputPath = path.join(out, sourcePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, result.code + "\n");
  html = html.replace(match[0], `<script defer src="${sourcePath}"></script>`);
}

fs.writeFileSync(path.join(out, "index.html"), html);
console.log(`Production site built at dist/ (${matches.length} React source files compiled)`);
