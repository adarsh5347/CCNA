import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuildBuild, transform } from "esbuild";
import { ORIGIN, INDEXABLE_SLUGS, ROUTE_META } from "../assets/js/routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const STATIC_ROOT_FILES = ["index.html", "ccna.html", "manifest.json", "sw.js", "robots.txt", "sitemap.xml"];
const INLINE_CSS_START_MARKER = "<!-- INLINE_CSS_START -->";
const INLINE_CSS_END_MARKER = "<!-- INLINE_CSS_END -->";

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function getAllFiles(dirPath, arrayOfFiles = []) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles);
    } else {
      arrayOfFiles.push(fullPath);
    }
  }
  return arrayOfFiles;
}

function countOccurrences(str, substr) {
  let count = 0;
  let pos = 0;
  while ((pos = str.indexOf(substr, pos)) !== -1) {
    count++;
    pos += substr.length;
  }
  return count;
}

export function inlineCssIntoHtml(html, minifiedStylesCss) {
  if (!minifiedStylesCss || typeof minifiedStylesCss !== "string" || !minifiedStylesCss.trim()) {
    throw new Error("CSS inlining failed: bundled minifiedStylesCss is empty.");
  }

  const startCount = countOccurrences(html, INLINE_CSS_START_MARKER);
  const endCount = countOccurrences(html, INLINE_CSS_END_MARKER);

  if (startCount !== 1) {
    throw new Error(
      `CSS inlining failed: expected exactly 1 ${INLINE_CSS_START_MARKER} marker in index.html, found ${startCount}.`
    );
  }
  if (endCount !== 1) {
    throw new Error(
      `CSS inlining failed: expected exactly 1 ${INLINE_CSS_END_MARKER} marker in index.html, found ${endCount}.`
    );
  }

  const startIdx = html.indexOf(INLINE_CSS_START_MARKER);
  const endIdx = html.indexOf(INLINE_CSS_END_MARKER);

  if (startIdx >= endIdx) {
    throw new Error(
      "CSS inlining failed: INLINE_CSS_END marker appears before INLINE_CSS_START marker in index.html."
    );
  }

  const replacement = `<style id="critical-css">${minifiedStylesCss}</style>`;
  const result =
    html.slice(0, startIdx) +
    replacement +
    html.slice(endIdx + INLINE_CSS_END_MARKER.length);

  if (result.includes("assets/css/styles.css")) {
    throw new Error(
      "CSS inlining failed: residual assets/css/styles.css reference remained in dist/index.html."
    );
  }

  return result;
}

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const ROUTE_MODULEPRELOADS = {
  labs: ["assets/js/labs-ui.js?v=93", "assets/js/labs.js?v=77"],
  subnet: ["assets/js/subnetting.js?v=78"],
  videos: ["assets/js/videos-ui.js?v=93", "assets/js/videos.js?v=77"],
  guide: ["assets/js/guide-ui.js?v=84"]
};

export function minifyHtml(html) {
  const preserved = [];
  const token = (i) => `__NETOPS_KEEP_${i}__`;
  // Shield <script>, <style>, <pre>, <textarea>, and <code> blocks verbatim
  let out = html.replace(
    /<(script|style|pre|textarea|code)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (match) => {
      const idx = preserved.length;
      preserved.push(match);
      return token(idx);
    }
  );
  // Strip HTML comments (keep DOCTYPE)
  out = out.replace(/<!--[\s\S]*?-->/g, "");
  // Trim leading/trailing line indentation and blank lines while preserving inline spacing
  out = out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
  // Restore shielded blocks
  out = out.replace(/__NETOPS_KEEP_(\d+)__/g, (_, i) => preserved[Number(i)]);
  return out;
}

function prerenderRoutes(inlinedHomeHtml) {
  const setMeta = (html, regex, val) =>
    html.replace(regex, (_, prefix, suffix) => `${prefix}${escapeAttr(val)}${suffix}`);

  for (const slug of INDEXABLE_SLUGS) {
    const meta = ROUTE_META[slug];
    if (!meta) continue;
    const canonicalUrl = ORIGIN + meta.path;

    let h = inlinedHomeHtml.replace(/<head>/, '<head>\n  <base href="/" />');
    const preloads = ROUTE_MODULEPRELOADS[slug];
    if (Array.isArray(preloads) && preloads.length > 0) {
      const preloadTags = preloads
        .map((href) => `  <link rel="modulepreload" href="${escapeAttr(href)}" />`)
        .join("\n");
      h = h.replace("</head>", `${preloadTags}\n</head>`);
    }
    h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(meta.title)}</title>`);
    h = setMeta(h, /(<meta name="description" content=")[^"]*(")/, meta.description);
    h = setMeta(h, /(<link rel="canonical" href=")[^"]*(")/, canonicalUrl);
    h = setMeta(h, /(<meta property="og:title" content=")[^"]*(")/, meta.title);
    h = setMeta(h, /(<meta property="og:description" content=")[^"]*(")/, meta.description);
    h = setMeta(h, /(<meta property="og:url" content=")[^"]*(")/, canonicalUrl);
    h = setMeta(h, /(<meta name="twitter:title" content=")[^"]*(")/, meta.title);
    h = setMeta(h, /(<meta name="twitter:description" content=")[^"]*(")/, meta.description);

    // Pre-activate target route section & topbar nav button cleanly in static HTML
    h = h.replace('<section id="home" class="page active">', '<section id="home" class="page">');
    h = h.replace(`<section id="${slug}" class="page">`, `<section id="${slug}" class="page active">`);
    h = h.replace('<body>', `<body data-active-page="${slug}">`);
    h = h.replace('<button data-page="home" class="nav-btn ghost active"', '<button data-page="home" class="nav-btn ghost"');
    h = h.replace(`<button data-page="${slug}" class="nav-btn ghost"`, `<button data-page="${slug}" class="nav-btn ghost active"`);

    const routeDir = path.join(DIST, slug);
    ensureDir(routeDir);
    fs.writeFileSync(path.join(routeDir, "index.html"), h, "utf8");
  }
  console.log(`[prerender] Generated ${INDEXABLE_SLUGS.length} static route documents in dist/<slug>/index.html`);
}

async function build() {
  if (fs.existsSync(DIST)) {
    fs.rmSync(DIST, { recursive: true, force: true });
  }
  ensureDir(DIST);

  // 1. Process all files in assets/ first so bundled & minified CSS is ready for inlining
  const assetsSrcDir = path.join(ROOT, "assets");
  const allAssetFiles = getAllFiles(assetsSrcDir);

  let totalRawBytes = 0;
  let totalMinBytes = 0;
  let minifiedStylesCss = "";

  // Calculate total raw bytes across all CSS partials imported by assets/css/styles.css
  const cssPartialsRawBytes = allAssetFiles
    .filter((f) => {
      const rel = path.relative(ROOT, f).replace(/\\/g, "/");
      return rel.startsWith("assets/css/") && rel !== "assets/css/styles.css" && rel.endsWith(".css");
    })
    .reduce((sum, f) => sum + Buffer.byteLength(fs.readFileSync(f, "utf8"), "utf8"), 0);

  for (const srcFile of allAssetFiles) {
    const relPath = path.relative(ROOT, srcFile);
    const normalizedRelPath = relPath.replace(/\\/g, "/");
    const ext = path.extname(srcFile).toLowerCase();

    // Skip standalone emission of modular CSS partials; they are bundled into assets/css/styles.css
    if (
      ext === ".css" &&
      normalizedRelPath.startsWith("assets/css/") &&
      normalizedRelPath !== "assets/css/styles.css"
    ) {
      continue;
    }

    const destFile = path.join(DIST, relPath);
    ensureDir(path.dirname(destFile));

    if (normalizedRelPath === "assets/css/styles.css") {
      const entryRawBytes = Buffer.byteLength(fs.readFileSync(srcFile, "utf8"), "utf8");
      const rawBytes = cssPartialsRawBytes > 0 ? cssPartialsRawBytes : entryRawBytes;
      const bundleRes = await esbuildBuild({
        entryPoints: [srcFile],
        bundle: true,
        minify: true,
        write: false,
        target: "es2020",
        external: ["https://*", "http://*", "data:*"]
      });
      const bundledCss = bundleRes.outputFiles[0].text;
      const minBytes = Buffer.byteLength(bundledCss, "utf8");
      totalRawBytes += rawBytes;
      totalMinBytes += minBytes;
      fs.writeFileSync(destFile, bundledCss, "utf8");
      minifiedStylesCss = bundledCss.trim();
      console.log(
        `[minify] ${relPath}: ${(rawBytes / 1024).toFixed(1)} KiB -> ${(minBytes / 1024).toFixed(1)} KiB`
      );
    } else if (ext === ".js" || ext === ".css") {
      const raw = fs.readFileSync(srcFile, "utf8");
      const rawBytes = Buffer.byteLength(raw, "utf8");
      const res = await transform(raw, {
        loader: ext === ".css" ? "css" : "js",
        minify: true,
        format: ext === ".js" ? "esm" : undefined,
        target: "es2020"
      });
      const minBytes = Buffer.byteLength(res.code, "utf8");
      totalRawBytes += rawBytes;
      totalMinBytes += minBytes;
      fs.writeFileSync(destFile, res.code, "utf8");
      console.log(
        `[minify] ${relPath}: ${(rawBytes / 1024).toFixed(1)} KiB -> ${(minBytes / 1024).toFixed(1)} KiB`
      );
    } else {
      fs.copyFileSync(srcFile, destFile);
    }
  }

  // 2. Copy static root files (minifying sw.js and inlining full minified CSS into dist/index.html to prevent render-blocking and CLS)
  for (const file of STATIC_ROOT_FILES) {
    const srcPath = path.join(ROOT, file);
    if (!fs.existsSync(srcPath)) continue;
    const destPath = path.join(DIST, file);
    if (file.endsWith(".js")) {
      const raw = fs.readFileSync(srcPath, "utf8");
      const res = await transform(raw, {
        loader: "js",
        minify: true,
        target: "es2020"
      });
      fs.writeFileSync(destPath, res.code, "utf8");
    } else if (file === "index.html") {
      const html = fs.readFileSync(srcPath, "utf8");
      const inlinedHtml = inlineCssIntoHtml(html, minifiedStylesCss);
      const rawHtmlBytes = Buffer.byteLength(inlinedHtml, "utf8");
      const minifiedHtml = minifyHtml(inlinedHtml);
      const minHtmlBytes = Buffer.byteLength(minifiedHtml, "utf8");
      fs.writeFileSync(destPath, minifiedHtml, "utf8");
      console.log(
        `[inline-css] dist/index.html: inlined ${(Buffer.byteLength(minifiedStylesCss, "utf8") / 1024).toFixed(1)} KiB minified CSS; HTML ${(rawHtmlBytes / 1024).toFixed(1)} KiB -> ${(minHtmlBytes / 1024).toFixed(1)} KiB`
      );
      prerenderRoutes(minifiedHtml);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }

  // 3. Emit Cloudflare Pages _headers and _redirects into dist/
  const cfHeaders = [
    "/*",
    "  Cross-Origin-Opener-Policy: same-origin-allow-popups",
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: SAMEORIGIN",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()",
    "  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: https://img.youtube.com https://i.ytimg.com https://*.googleusercontent.com https://*.gstatic.com; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://*.firebaseapp.com https://accounts.google.com; connect-src 'self' https://www.gstatic.com https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self';",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=0, must-revalidate",
    "",
    "/sw.js",
    "  Cache-Control: public, max-age=0, must-revalidate",
    "",
    "/manifest.json",
    "  Cache-Control: public, max-age=0, must-revalidate",
    ""
  ].join("\n");
  fs.writeFileSync(path.join(DIST, "_headers"), cfHeaders, "utf8");

  const cfRedirects = [
    "/engine /index.html 200",
    "/account /index.html 200",
    "/pricing /index.html 200",
    "/admin /index.html 200",
    ""
  ].join("\n");
  fs.writeFileSync(path.join(DIST, "_redirects"), cfRedirects, "utf8");
  console.log("[cloudflare] Generated dist/_headers and dist/_redirects");

  await verifyBuildIntegrity(allAssetFiles);

  console.log(
    `Build complete: ${(totalRawBytes / 1024).toFixed(1)} KiB -> ${(totalMinBytes / 1024).toFixed(1)} KiB (saved ${((totalRawBytes - totalMinBytes) / 1024).toFixed(1)} KiB raw)`
  );
}

async function verifyBuildIntegrity(allAssetFiles) {
  const jsFiles = allAssetFiles.filter((f) => {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    return rel.startsWith("assets/js/") && rel.endsWith(".js");
  });

  // 1. Verify every relative static/dynamic ESM import resolves & detect split stateful specifiers
  const importRe = /(?:from\s+|import\s*\(\s*)["'](\.\.?\/[^"']+)["']/g;
  const specifierMap = new Map(); // resolvedRelPath -> Set(rawQuery)
  let checkedImports = 0;

  for (const file of jsFiles) {
    const src = fs.readFileSync(file, "utf8");
    let m;
    importRe.lastIndex = 0;
    while ((m = importRe.exec(src)) !== null) {
      const rawSpec = m[1];
      const [relSpec, query = ""] = rawSpec.split("?");
      const target = path.resolve(path.dirname(file), relSpec);
      if (!fs.existsSync(target)) {
        throw new Error(
          `Integrity check failed: broken import "${rawSpec}" in ${path.relative(ROOT, file).replace(/\\/g, "/")}`
        );
      }
      checkedImports += 1;
      const normTarget = path.relative(ROOT, target).replace(/\\/g, "/");
      if (!specifierMap.has(normTarget)) specifierMap.set(normTarget, new Set());
      specifierMap.get(normTarget).add(query);
    }
  }

  // Flag split query strings on shared stateful runtime modules
  const STATEFUL_MODULES = [
    "assets/js/core.js",
    "assets/js/firebase.js",
    "assets/js/firebase-lazy.js",
    "assets/js/quiz-engine.js",
    "assets/js/srs.js",
    "assets/js/sync-engine.js",
    "assets/js/bank-meta.js",
    "assets/js/labs-ui.js",
    "assets/js/videos-ui.js",
    "assets/js/subnetting.js",
    "assets/js/topology.js",
    "assets/js/study-coach.js"
  ];
  for (const modPath of STATEFUL_MODULES) {
    const queries = specifierMap.get(modPath);
    if (queries && queries.size > 1) {
      throw new Error(
        `Integrity check failed: split ES module query strings for ${modPath}: ${[...queries].map((q) => (q ? `?${q}` : "<none>")).join(", ")}`
      );
    }
  }

  // 2. Verify sw.js ASSETS covers every emitted JS module and every entry exists in dist/
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const assetsStart = swSrc.indexOf("const ASSETS");
  const assetsEnd = swSrc.indexOf("];", assetsStart);
  if (assetsStart === -1 || assetsEnd === -1) {
    throw new Error("Integrity check failed: could not parse ASSETS array in sw.js");
  }
  const assetsBlock = swSrc.slice(assetsStart, assetsEnd + 2);
  const swAssets = new Set([...assetsBlock.matchAll(/'(\/[^']*)'/g)].map((m) => m[1]));

  for (const assetUrl of swAssets) {
    if (assetUrl === "/") continue;
    let target = path.join(DIST, assetUrl.replace(/^\//, ""));
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
      target = path.join(target, "index.html");
    }
    if (!fs.existsSync(target)) {
      throw new Error(`Integrity check failed: sw.js ASSETS entry missing in dist/: ${assetUrl}`);
    }
  }

  for (const file of jsFiles) {
    const relUrl = "/" + path.relative(ROOT, file).replace(/\\/g, "/");
    if (!swAssets.has(relUrl)) {
      throw new Error(`Integrity check failed: JS module missing from sw.js ASSETS precache: ${relUrl}`);
    }
  }

  // 3. Verify bank-meta.js exact parity with qb/index.js
  const metaMod = await import("../assets/js/bank-meta.js");
  const qbMod = await import("../assets/js/qb/index.js");
  const bank = qbMod.questionBank;
  if (metaMod.BANK_STATS.total !== bank.length) {
    throw new Error(
      `Integrity check failed: BANK_STATS.total (${metaMod.BANK_STATS.total}) !== questionBank.length (${bank.length})`
    );
  }
  for (const diff of ["Easy", "Medium", "Hard"]) {
    const actual = bank.filter((q) => q.difficulty === diff).length;
    if (metaMod.BANK_STATS[diff] !== actual) {
      throw new Error(
        `Integrity check failed: BANK_STATS.${diff} (${metaMod.BANK_STATS[diff]}) !== actual (${actual})`
      );
    }
  }
  for (const dom of metaMod.blueprint) {
    const actual = bank.filter((q) => q.domain === dom.name).length;
    if (dom.count !== actual) {
      throw new Error(
        `Integrity check failed: blueprint count for "${dom.name}" (${dom.count}) !== actual (${actual})`
      );
    }
  }

  console.log(
    `[integrity] PASS (${jsFiles.length} JS modules, ${checkedImports} imports, ${swAssets.size} SW assets, ${bank.length} questions verified)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((err) => {
    console.error("Build failed:", err);
    process.exit(1);
  });
}
