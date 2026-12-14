#!/usr/bin/env node
/**
 * Polish matrix: viewport x theme x route verification for the mobile-first polish pass.
 *
 * Usage:
 *   node tools/tests/verify_polish_matrix.mjs                 # full matrix + refinement checks
 *   node tools/tests/verify_polish_matrix.mjs --out=file.json # also write raw results
 *
 * Matrix: widths 320/360/390/412/768/1024/1440/1920, themes Dark/Light/High-Contrast,
 * routes Home, one Section Quiz question, /subnet, /labs.
 * Per cell: horizontal overflow, tap targets (<=768px), text contrast sweep.
 * Per route at 390 and 1440: CLS. Global: third-party network requests.
 * Per refinement (R1..R9): structural checks listed in the report.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, "../../dist");
const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
];
const outArg = process.argv.find((a) => a.startsWith("--out="));
const OUT_FILE = outArg ? outArg.slice(6) : null;

const WIDTHS = [[320, 640], [360, 740], [390, 844], [412, 915], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const THEMES = ["dark", "light", "hc"];
const ROUTES = ["home", "quiz", "subnet", "labs"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".xml": "application/xml", ".txt": "text/plain" };

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split("?")[0]);
      let fp = path.join(DIST, u === "/" ? "index.html" : u);
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, "index.html");
      if (!fs.existsSync(fp)) fp = path.join(DIST, "index.html");
      res.writeHead(200, { "content-type": MIME[path.extname(fp)] || "application/octet-stream" });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 1; this.cb = new Map(); this.requests = []; this.errors = [];
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.cb.has(m.id)) { const { res, rej } = this.cb.get(m.id); this.cb.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); return; }
      if (m.method === "Network.requestWillBeSent") this.requests.push(m.params.request.url);
      if (m.method === "Runtime.exceptionThrown") this.errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    });
  }
  send(method, params = {}) {
    return new Promise((res, rej) => { const id = this.id++; this.cb.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async key(key, code, vk) {
    for (const type of ["keyDown", "keyUp"]) await this.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  }
}

async function launch() {
  const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chrome) throw new Error("Chrome not found");
  const port = await freePort();
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "polish-"));
  const proc = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch { /* retry */ }
    await sleep(150);
  }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  const cdp = new CDP(ws);
  await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Network.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cls=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries()){if(!e.hadRecentInput)window.__cls+=e.value}}).observe({type:'layout-shift',buffered:true})}catch(e){}" });
  return { cdp, proc, userDir, kill() { try { ws.close(); } catch {} try { proc.kill(); } catch {} setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} }, 800); } };
}

/* ───────────── in-page probes (serialized as strings) ───────────── */
const PROBES = {
  overflow: `(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))()`,

  tapTargets: `(() => {
    const sel = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], summary';
    const bad = []; let total = 0;
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('.sr-only, .skip-link, [hidden], [aria-hidden="true"]') && !el.matches('.bit-cell')) continue;
      let t = el;
      if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) t = el.closest('label');
      if (el.matches('input[type=file]')) continue;
      const cs = getComputedStyle(t);
      if (cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none') continue;
      const r = t.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.matches('a') && el.closest('p, li, td') && cs.display === 'inline') continue;
      if (el.disabled) continue;
      total++;
      if (r.width < 43.5 || r.height < 43.5) {
        bad.push((t.id ? '#' + t.id : t.tagName.toLowerCase() + (t.className && typeof t.className === 'string' ? '.' + t.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      }
    }
    return { total, bad: [...new Set(bad)] };
  })()`,

  contrast: `(() => {
    const parse = (c) => {
      let m = c.match(/rgba?\\(([^)]+)\\)/);
      if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
      m = c.match(/color\\(srgb ([^)]+)\\)/);
      if (m) { const p = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
      return [0, 0, 0, 0];
    };
    const over = (top, bot) => { const a = top[3] + bot[3] * (1 - top[3]); if (a === 0) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + bot[i] * bot[3] * (1 - top[3])) / a).concat(a); };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    const bodyBg = (() => { const b = parse(getComputedStyle(document.body).backgroundColor); const h = parse(getComputedStyle(document.documentElement).backgroundColor); return b[3] > 0 ? over(b, [255, 255, 255, 1]) : (h[3] > 0 ? over(h, [255, 255, 255, 1]) : [255, 255, 255, 1]); })();
    const effBg = (el) => {
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
        const c = parse(cs.backgroundColor);
        if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
      }
      let acc = bodyBg;
      for (let i = layers.length - 1; i >= 0; i--) acc = over(layers[i], acc);
      return acc;
    };
    const fails = new Map(); let checked = 0, skipped = 0;
    const roots = [...document.querySelectorAll('header.topbar, .page.active, #mobileBottomNav, .site-footer, .exam-footer')];
    const seen = new Set();
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const txt = n.nodeValue.trim(); if (!txt) continue;
        const el = n.parentElement; if (!el || seen.has(n)) continue; seen.add(n);
        if (el.closest('.sr-only, script, style, noscript, [hidden], svg, [aria-hidden="true"]')) continue;
        if (el.closest('button:disabled, [aria-disabled="true"], :disabled')) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
        const bg = effBg(el); if (!bg) { skipped++; continue; }
        let fg = parse(cs.color); fg = over([fg[0], fg[1], fg[2], fg[3] * (parseFloat(cs.opacity) || 1)], bg);
        const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
        const large = size >= 24 || (size >= 18.66 && bold);
        const need = large ? 3 : 4.5; const cr = ratio(fg, bg); checked++;
        if (cr + 0.005 < need) {
          const key = el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\\s+/).slice(0, 2).join('.') + ' ' + cr.toFixed(2) + '/' + need;
          fails.set(key, (fails.get(key) || 0) + 1);
        }
      }
    }
    return { checked, skipped, failCount: [...fails.values()].reduce((a, b) => a + b, 0), fails: [...fails.keys()].slice(0, 12) };
  })()`
};

/* ───────────── refinement-specific probes ───────────── */
const REFINE = {
  r1Quiz: `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const sc = document.querySelector('#engine .scroll') || document.querySelector('.scroll');
    const out = []; let tested = 0;
    for (let i = 0; i < 10; i++) {
      document.querySelector('#qNav [data-qnav="' + i + '"]')?.click();
      await sleep(110);
      const opts = [...document.querySelectorAll('#questionArea label.opt')];
      if (opts.length < 4) continue;
      tested++;
      sc.scrollTop = sc.scrollHeight; await sleep(110);
      const last = opts[opts.length - 1].getBoundingClientRect();
      const foot = document.querySelector('.exam-footer'); const fr = foot && getComputedStyle(foot).display !== 'none' ? foot.getBoundingClientRect() : null;
      const nav = document.getElementById('mobileBottomNav'); const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null;
      const floor = Math.min(innerHeight, fr ? fr.top : innerHeight, nr ? nr.top : innerHeight);
      const cx = last.left + last.width / 2, cy = Math.min(last.bottom - 3, last.top + last.height / 2);
      const hit = document.elementFromPoint(cx, cy);
      const lastTappable = !!hit && (hit === opts[opts.length - 1] || opts[opts.length - 1].contains(hit));
      const btns = [...document.querySelectorAll('.exam-footer button')].filter((b) => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0);
      const primary = btns.find((b) => b.classList.contains('primary')) || btns[btns.length - 1];
      let primaryOk = false;
      if (primary) { const pr = primary.getBoundingClientRect(); const ph = document.elementFromPoint(pr.left + pr.width / 2, pr.top + pr.height / 2); primaryOk = pr.top >= 0 && pr.bottom <= innerHeight + 0.5 && !!ph && (ph === primary || primary.contains(ph)); }
      out.push({ q: i, opts: opts.length, lastBottom: Math.round(last.bottom), floor: Math.round(floor), clear: last.bottom <= floor + 0.5, lastTappable, primaryOk });
    }
    return { tested, out };
  })()`,

  r2Cards: `(() => {
    const cards = ['.mode-card-custom', '.mode-card-adaptive', '.mode-card-spaced'].map((s) => document.querySelector(s)).filter(Boolean);
    const info = cards.map((c) => {
      const cr = c.getBoundingClientRect(); const cta = c.querySelector('button.btn, button#startQuiz, button#startSmartQuiz, button#startMissedQuiz'); const br = cta ? cta.getBoundingClientRect() : null;
      const cs = getComputedStyle(c); const pad = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth);
      return { cls: c.className.split(' ').pop(), top: Math.round(cr.top), h: Math.round(cr.height), ctaBottomGap: br ? Math.round(cr.bottom - br.bottom - pad) : null, ctaBottom: br ? Math.round(br.bottom) : null, display: cs.display, dir: cs.flexDirection, ctaMarginTop: cta ? getComputedStyle(cta).marginTop : null };
    });
    return info;
  })()`,

  r3Emoji: `(() => {
    const re = /\\p{Extended_Pictographic}/u; const found = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('script, style, noscript')) continue;
      if (el.children.length > 0) continue;
      const t = (el.textContent || '').trim();
      if (t && re.test(t) && t.length <= 6) found.push((el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/)[0] : el.tagName.toLowerCase()) + ' "' + t + '"');
    }
    return [...new Set(found)];
  })()`,

  r4Bits: `(() => {
    const blocks = [...document.querySelectorAll('.calc-octet-block')];
    const info = blocks.map((b) => {
      const cells = [...b.querySelectorAll('.bit-cell')]; const rects = cells.map((c) => c.getBoundingClientRect());
      const rows = new Set(rects.map((r) => Math.round(r.top))).size;
      const minW = Math.min(...rects.map((r) => r.width)); const minH = Math.min(...rects.map((r) => r.height));
      const gap = rects.length > 1 ? Math.round(rects[1].left - rects[0].right) : null;
      const head = b.querySelector('.calc-octet-head')?.textContent.replace(/\\s+/g, ' ').trim();
      return { head, cells: cells.length, rows, minW: Math.round(minW * 10) / 10, minH: Math.round(minH * 10) / 10, gap, right: Math.round(Math.max(...rects.map((r) => r.right))), blockRight: Math.round(b.getBoundingClientRect().right) };
    });
    const grid = document.getElementById('calcBitGrid'); const g = grid ? grid.getBoundingClientRect() : null;
    return { count: blocks.length, stackedTops: blocks.map((b) => Math.round(b.getBoundingClientRect().top)), gridW: g ? Math.round(g.width) : null, info };
  })()`,

  r5Lab: `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = document.getElementById('labCliOutput'); const cs = getComputedStyle(out);
    const input = document.getElementById('labManualCliInput'); const prompt = document.getElementById('labCliPrompt');
    const page = document.getElementById('labs'); const pcs = getComputedStyle(document.querySelector('.container'));
    const keys = document.querySelector('.ios-quick-keys'); const kcs = getComputedStyle(keys);
    const nav = document.getElementById('mobileBottomNav'); const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null;
    const inR = input ? input.getBoundingClientRect() : null; const kR = keys.getBoundingClientRect();
    const bad = [...document.querySelectorAll('.ios-quick-keys button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 43.5 || b.type !== 'button' || !(b.getAttribute('aria-label') || b.textContent.trim()); }).length;
    const isBtns = [...document.querySelectorAll('.ios-quick-keys button')].every((b) => b.tagName === 'BUTTON' && b.type === 'button');
    return { overscroll: cs.overscrollBehaviorY, scrollBehavior: cs.scrollBehavior, overflowY: cs.overflowY, containerPadBottom: pcs.paddingBottom, navTop: nr ? Math.round(nr.top) : null, inputBottom: inR ? Math.round(inR.bottom) : null, keysOverflowX: kcs.overflowX, keysParentMinW: getComputedStyle(keys.parentElement).minWidth, qkeyBad: bad, qkeyAllButtons: isBtns, promptVisible: !!prompt && prompt.getBoundingClientRect().height > 0 };
  })()`,

  r6Chips: `(() => {
    const bars = ['#videoFiltersContainer', '.videos-status-pills', '.guide-tabs-group', '.guide-filters-group', '.subnet-mode-tabs', '#domainChecks', '.cmd-palette-filters', '.guide-mode-chips', '.guide-alpha-bar', '#subnetRecallFilters', '.ios-quick-keys'];
    return bars.map((s) => { const el = document.querySelector(s); if (!el) return { s, present: false }; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { s, present: true, visible: r.width > 0, display: cs.display, wrap: cs.flexWrap, overflowX: cs.overflowX, snap: cs.scrollSnapType, w: Math.round(r.width), sw: el.scrollWidth, cw: el.clientWidth }; });
  })()`,

  r7Rhythm: `(() => {
    const rs = getComputedStyle(document.documentElement);
    const home = document.getElementById('home'); const kids = home ? [...home.children].filter((c) => getComputedStyle(c).display !== 'none') : [];
    const gaps = []; for (let i = 1; i < kids.length; i++) { gaps.push(Math.round(kids[i].getBoundingClientRect().top - kids[i - 1].getBoundingClientRect().bottom)); }
    const cont = document.querySelector('main.container'); const cr = cont ? cont.getBoundingClientRect() : null;
    return { sectionGap: rs.getPropertyValue('--section-gap').trim(), contentMax: rs.getPropertyValue('--content-max').trim(), cardGap: rs.getPropertyValue('--card-gap').trim(), contentW: cr ? Math.round(cr.width) : null, gaps };
  })()`,

  r8Workstation: `(() => {
    const sec = document.getElementById('nocSimulatorSection'); if (!sec) return null;
    const topo = sec.querySelector('#topoSvg'); const osi = document.getElementById('simOsiPanel');
    const cli = sec.querySelector('[id*="DeviceCli"], .noc-cli-panel, #nodeConfigPanel');
    const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
    return { topo: rect(topo), osi: rect(osi), cli: rect(cli), vw: innerWidth };
  })()`,

  r9Micro: `(() => {
    const q = (s) => document.querySelector(s); const cs = (e) => e ? getComputedStyle(e) : null;
    const card = q('.mode-card'); const pill = q('.quick-access-btn'); const fc = q('#flashcardBox .flashcard-inner, .flashcard-inner');
    const faces = [...document.querySelectorAll('.flashcard-front, .flashcard-back')];
    return {
      cardTransition: cs(card)?.transitionProperty + ' ' + cs(card)?.transitionDuration,
      pillTransition: cs(pill)?.transitionProperty + ' ' + cs(pill)?.transitionDuration,
      flipHeight: fc ? Math.round(fc.getBoundingClientRect().height) : null,
      faces: faces.map((f) => ({ pos: cs(f).position, bf: cs(f).backfaceVisibility }))
    };
  })()`
};

const THEME_JS = {
  dark: `document.documentElement.setAttribute('data-theme','dark');document.body.setAttribute('data-theme','dark');document.body.classList.remove('high-contrast');`,
  light: `document.documentElement.setAttribute('data-theme','light');document.body.setAttribute('data-theme','light');document.body.classList.remove('high-contrast');`,
  hc: `document.documentElement.setAttribute('data-theme','dark');document.body.setAttribute('data-theme','dark');document.body.classList.add('high-contrast');`
};

async function setViewport(cdp, w, h) {
  const mobile = w <= 768;
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}

async function openRoute(cdp, base, route) {
  const url = route === "subnet" ? "/subnet" : route === "labs" ? "/labs" : "/";
  await cdp.send("Page.navigate", { url: base + url });
  await sleep(1400);
  if (route === "quiz") {
    await cdp.eval(`document.getElementById('startQuiz').click()`);
    await sleep(700);
  }
  await sleep(500);
}

async function main() {
  if (!fs.existsSync(path.join(DIST, "index.html"))) throw new Error("dist/ missing; run npm run build");
  const srv = await startServer();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await launch();
  const { cdp } = b;
  const result = { matrix: [], cls: [], refine: {}, thirdParty: [], errors: [] };

  try {
    for (const [w, h] of WIDTHS) {
      await setViewport(cdp, w, h);
      for (const route of ROUTES) {
        await openRoute(cdp, base, route);
        if (w === 390 || w === 1440) result.cls.push({ route, width: w, cls: Number((await cdp.eval("window.__cls")).toFixed(4)) });

        // refinement probes that need fresh route state (dark theme)
        const rk = `${route}@${w}`;
        if (route === "quiz" && w <= 412) result.refine["R1@" + w] = await cdp.eval(REFINE.r1Quiz);
        if (route === "home") {
          result.refine["R2@" + w] = await cdp.eval(REFINE.r2Cards);
          result.refine["R3home@" + w] = await cdp.eval(REFINE.r3Emoji);
          result.refine["R6home@" + w] = await cdp.eval(REFINE.r6Chips);
          result.refine["R7@" + w] = await cdp.eval(REFINE.r7Rhythm);
          result.refine["R8@" + w] = await cdp.eval(REFINE.r8Workstation);
          result.refine["R9@" + w] = await cdp.eval(REFINE.r9Micro);
        }
        if (route === "subnet") {
          result.refine["R4@" + w] = await cdp.eval(REFINE.r4Bits);
          result.refine["R6subnet@" + w] = await cdp.eval(REFINE.r6Chips);
          result.refine["R3subnet@" + w] = await cdp.eval(REFINE.r3Emoji);
        }
        if (route === "labs") {
          result.refine["R5@" + w] = await cdp.eval(REFINE.r5Lab);
          result.refine["R3labs@" + w] = await cdp.eval(REFINE.r3Emoji);
        }
        void rk;

        for (const theme of THEMES) {
          await cdp.eval(THEME_JS[theme]);
          await sleep(120);
          const ov = await cdp.eval(PROBES.overflow);
          const tt = w <= 768 ? await cdp.eval(PROBES.tapTargets) : null;
          const ct = await cdp.eval(PROBES.contrast);
          result.matrix.push({ width: w, route, theme, overflow: ov.sw > ov.cw, sw: ov.sw, cw: ov.cw, tap: tt ? { total: tt.total, bad: tt.bad } : null, contrast: { checked: ct.checked, skipped: ct.skipped, fail: ct.failCount, sample: ct.fails } });
        }
      }
    }
  } finally {
    result.thirdParty = [...new Set(cdp.requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u)).filter((u) => u.hostname !== "127.0.0.1").map((u) => u.origin))];
    result.errors = [...new Set(cdp.errors)];
    b.kill(); srv.close();
  }

  if (OUT_FILE) fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2));

  const summary = {
    cells: result.matrix.length,
    overflowFails: result.matrix.filter((c) => c.overflow).map((c) => `${c.route}@${c.width}/${c.theme} sw=${c.sw} cw=${c.cw}`),
    tapFailCells: result.matrix.filter((c) => c.tap && c.tap.bad.length).length,
    tapFailTotal: result.matrix.filter((c) => c.tap && c.theme === "dark").reduce((a, c) => a + c.tap.bad.length, 0),
    contrastFailCells: result.matrix.filter((c) => c.contrast.fail).length,
    contrastFailByTheme: Object.fromEntries(THEMES.map((t) => [t, result.matrix.filter((c) => c.theme === t).reduce((a, c) => a + c.contrast.fail, 0)])),
    cls: result.cls,
    thirdParty: result.thirdParty,
    jsErrors: result.errors
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(2); });
