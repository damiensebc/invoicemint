import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); e.isDirectory() ? walk(f, out) : e.name.endsWith(".html") && out.push(f); } return out; }
const errs = [], files = walk(DIST);
if (files.length < 48) errs.push(`Expected >=48 HTML pages, got ${files.length}`);
for (const f of files) {
  const rel = path.relative(DIST, f), html = fs.readFileSync(f, "utf8");
  if (!/<title>[^<]{10,}<\/title>/i.test(html)) errs.push(`${rel}: short title`);
  if (!/<meta\s+name="description"\s+content="[^"]{30,}"/i.test(html)) errs.push(`${rel}: short desc`);
  const ld = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  if (!ld.length) errs.push(`${rel}: missing JSON-LD`);
  for (const m of ld) { try { JSON.parse(m[1]); } catch { errs.push(`${rel}: bad JSON-LD`); } }
  for (const m of html.matchAll(/href="(\/[^"#?]*)"/gi)) {
    const clean = m[1].replace(/^\/+/, "");
    const c = clean === "" ? path.join(DIST, "index.html") : path.join(DIST, clean);
    if (!((fs.existsSync(c) && fs.statSync(c).isFile()) || fs.existsSync(path.join(c, "index.html")))) errs.push(`${rel}: broken link ${m[1]}`);
  }
}
const locs = (fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8").match(/<loc>/g) || []).length;
if (locs !== files.length) errs.push(`sitemap (${locs}) != html (${files.length})`);
for (const r of ["robots.txt", "llms.txt", "llms-full.txt", "_headers", "assets/styles.css", "assets/app.js", "assets/invoiceEngine.mjs"]) if (!fs.existsSync(path.join(DIST, r))) errs.push(`Missing ${r}`);
if (errs.length) { console.error("FAIL:", errs.slice(0, 20)); process.exit(1); }
console.log(`PASS: Verified ${files.length} HTML pages, sitemap, _headers, JSON-LD & links (0 errors).`);
