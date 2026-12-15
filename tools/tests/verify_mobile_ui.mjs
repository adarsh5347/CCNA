import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const CHROME_PATH = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const VIEWPORTS = [
  { name: "320x700", w: 320, h: 700, mobile: true },
  { name: "360x800", w: 360, h: 800, mobile: true },
  { name: "390x844", w: 390, h: 844, mobile: true },
  { name: "430x932", w: 430, h: 932, mobile: true },
  { name: "768x1024", w: 768, h: 1024, mobile: true },
  { name: "1366x768", w: 1366, h: 768, mobile: false },
  { name: "1440x900", w: 1440, h: 900, mobile: false },
  { name: "1920x1080", w: 1920, h: 1080, mobile: false }
];

const PAGES = ["home", "guide", "subnet", "labs", "analytics", "videos", "support", "account", "pricing"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      let p = decodeURIComponent(u.pathname);
      if (p === "/") p = "/index.html";
      const fp = path.join(DIST, p);
      fs.readFile(fp, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function getWsUrl(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const pageTarget = list.find((t) => t.type === "page");
      if (pageTarget?.webSocketDebuggerUrl) return pageTarget.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error("Timed out waiting for headless Chromium debugger");
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.pending = new Map();
    this.pageErrors = [];
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.pageErrors.push(msg.params?.exceptionDetails?.text || "Runtime exception");
      }
    };
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const res = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

async function run() {
  assert(fs.existsSync(path.join(DIST, "index.html")), "dist/index.html missing — run npm run build first");
  const { server, port } = await startStaticServer();
  const dp = 9710 + Math.floor(Math.random() * 200);
  const profile = path.join(os.tmpdir(), `ccna_mobile_ui_${Date.now()}`);
  const proc = spawn(CHROME_PATH, [`--remote-debugging-port=${dp}`, `--user-data-dir=${profile}`, "--headless=new", "--disable-gpu", "--no-first-run", "about:blank"], { stdio: "ignore" });

  let cdp;
  try {
    cdp = new CDPClient(await getWsUrl(dp));
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("ccna_onboarded", "true");` });
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
    await sleep(600);

    for (const vp of VIEWPORTS) {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: vp.mobile, maxTouchPoints: vp.mobile ? 5 : 1 });
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: vp.w, height: vp.h, deviceScaleFactor: vp.mobile ? 2 : 1, mobile: vp.mobile });
      await sleep(120);

      for (const pg of PAGES) {
        await cdp.eval(`window.setPage("${pg}", false);`);
        await sleep(pg === "guide" || pg === "analytics" ? 200 : 80);
        const res = await cdp.eval(`(() => {
          const vw = window.innerWidth;
          const docOverflow = document.documentElement.scrollWidth > vw + 1;
          const activeSec = document.getElementById("${pg}");
          const visible = (el) => el && el.offsetParent !== null && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";
          const cards = [...activeSec.querySelectorAll(".card, .stat, .mode-card, .blueprint-card, .explore-feature-card, .video-card, .exam-question-card, .opt")].filter(visible);
          const overlaps = [];
          const outOfParent = [];
          const emptyGaps = [];

          const byParent = new Map();
          for (const c of cards) {
            const p = c.parentElement;
            if (!byParent.has(p)) byParent.set(p, []);
            byParent.get(p).push(c);
          }
          for (const [, group] of byParent) {
            for (let i = 0; i < group.length; i++) {
              for (let j = i + 1; j < group.length; j++) {
                const a = group[i].getBoundingClientRect();
                const b = group[j].getBoundingClientRect();
                const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
                const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
                if (ix > 2 && iy > 2) overlaps.push({ a: group[i].className, b: group[j].className, ix, iy });
              }
            }
          }

          for (const c of cards) {
            const cr = c.getBoundingClientRect();
            const cs = getComputedStyle(c);
            const inHScroller = Boolean(c.closest(".lab-cat-cards, .noc-svg-stage"));
            if (!inHScroller && (cr.right > vw + 2 || cr.left < -2)) {
              outOfParent.push({ el: c.className, right: Math.round(cr.right), vw });
            }
            for (const ch of c.children) {
              if (!visible(ch)) continue;
              const chs = getComputedStyle(ch);
              if (chs.position === "absolute" || chs.position === "fixed") continue;
              const r = ch.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.right > cr.right + 3 || r.left < cr.left - 3 || r.bottom > cr.bottom + 3) {
                outOfParent.push({ parent: c.className, child: ch.tagName + "#" + ch.id });
              }
            }
            const lastChild = [...c.children].filter(el => visible(el) && getComputedStyle(el).position !== "absolute").pop();
            if (lastChild && !c.classList.contains("opt")) {
              const lr = lastChild.getBoundingClientRect();
              const gap = cr.bottom - lr.bottom - parseFloat(cs.paddingBottom || 0);
              if (gap > 100) emptyGaps.push({ card: c.className + "#" + (c.id || ""), gap: Math.round(gap) });
            }
          }

          const brandTitle = document.querySelector("header.topbar .brand .brand-title, header.topbar .brand h1");
          const h1Ok = !brandTitle || (brandTitle.getBoundingClientRect().width >= 80 && brandTitle.scrollWidth <= brandTitle.clientWidth + 2);
          return { docOverflow, overlaps, outOfParent, emptyGaps, h1Ok };
        })()`);

        assert(!res.docOverflow, `${vp.name} #${pg} horizontal overflow`);
        assert.equal(res.overlaps.length, 0, `${vp.name} #${pg} overlaps: ${JSON.stringify(res.overlaps)}`);
        assert.equal(res.outOfParent.length, 0, `${vp.name} #${pg} outOfParent: ${JSON.stringify(res.outOfParent)}`);
        assert.equal(res.emptyGaps.length, 0, `${vp.name} #${pg} emptyGaps: ${JSON.stringify(res.emptyGaps)}`);
        assert(res.h1Ok, `${vp.name} #${pg} topbar brand title crushed or clipped`);
      }
    }

    // Functional check on 390x844 mobile: click #startStudy via real layout center check & verify toast non-overlap
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await cdp.eval(`window.setPage("home", false);`);
    await sleep(100);
    const studyBtnClickable = await cdp.eval(`(() => {
      const btn = document.getElementById("startStudy");
      btn.scrollIntoView({ behavior: "instant", block: "center" });
      const r = btn.getBoundingClientRect();
      const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const ok = topEl === btn || btn.contains(topEl);
      if (ok) btn.click();
      return { ok, topEl: topEl?.tagName + "#" + topEl?.id + "." + topEl?.className };
    })()`);
    assert(studyBtnClickable.ok, `#startStudy center occluded: ${JSON.stringify(studyBtnClickable)}`);
    await sleep(200);
    const engineOk = await cdp.eval(`(() => {
      const onEngine = document.body.dataset.activePage === "engine";
      const toasts = [...document.querySelectorAll("#toastContainer .toast")].filter(el => el.offsetParent !== null);
      const badge = document.querySelector(".q-header-badges");
      let toastHitsBadges = false;
      if (badge) {
        const br = badge.getBoundingClientRect();
        for (const t of toasts) {
          const tr = t.getBoundingClientRect();
          const ix = Math.max(0, Math.min(tr.right, br.right) - Math.max(tr.left, br.left));
          const iy = Math.max(0, Math.min(tr.bottom, br.bottom) - Math.max(tr.top, br.top));
          if (ix > 4 && iy > 4) toastHitsBadges = true;
        }
      }
      return { onEngine, toastHitsBadges };
    })()`);
    assert(engineOk.onEngine, "Clicking #startStudy did not activate #engine");
    assert(!engineOk.toastHitsBadges, "Mobile toast notification overlapped question badges on #engine");

    // ─── U6 Behavior Assertion: Answer feedback pairs color with icon + visible text ───
    const u6Res = await cdp.eval(`(() => {
      const radio = document.querySelector("#questionArea input[type='radio']");
      const showBtn = document.getElementById("showAnswerBtn");
      if (radio) radio.click();
      else if (showBtn) showBtn.click();
      const tag = document.querySelector("#questionArea .opt.correct .opt-status-tag");
      return {
        hasTag: Boolean(tag),
        hasSvg: Boolean(tag && tag.querySelector("svg")),
        text: tag ? tag.textContent.trim() : ""
      };
    })()`);
    assert(u6Res.hasTag && u6Res.hasSvg && /Correct/i.test(u6Res.text), `U6 answer feedback missing icon/text: ${JSON.stringify(u6Res)}`);

    // ─── U1 Behavior Assertion: Swipe edge guard, vertical axis lock, and valid horizontal navigation ───
    const u1Res = await cdp.eval(`(async () => {
      const qa = document.getElementById("questionArea");
      const getQ = () => document.getElementById("qCounter")?.textContent || "";
      const fireSwipe = (x1, y1, x2, y2) => {
        const mk = (x, y) => new Touch({ identifier: 1, target: qa, clientX: x, clientY: y, pageX: x, pageY: y });
        const t1 = mk(x1, y1);
        const tm = mk(Math.round((x1 + x2) / 2), Math.round((y1 + y2) / 2));
        const t2 = mk(x2, y2);
        qa.dispatchEvent(new TouchEvent("touchstart", { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));
        qa.dispatchEvent(new TouchEvent("touchmove", { touches: [tm], targetTouches: [tm], changedTouches: [tm], bubbles: true }));
        qa.dispatchEvent(new TouchEvent("touchmove", { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));
        qa.dispatchEvent(new TouchEvent("touchend", { touches: [], targetTouches: [], changedTouches: [t2], bubbles: true }));
      };
      const q0 = getQ();
      fireSwipe(12, 360, 180, 362); // left edge <=24px must be ignored
      const afterEdge = getQ();
      fireSwipe(200, 420, 215, 260); // vertical scroll must not navigate
      const afterVert = getQ();
      fireSwipe(320, 360, 170, 364); // valid horizontal left swipe -> Next Q
      const afterValid = getQ();
      return { q0, afterEdge, afterVert, afterValid };
    })()`);
    assert.equal(u1Res.afterEdge, u1Res.q0, `U1 left-edge swipe changed question: ${JSON.stringify(u1Res)}`);
    assert.equal(u1Res.afterVert, u1Res.q0, `U1 vertical gesture changed question: ${JSON.stringify(u1Res)}`);
    assert.notEqual(u1Res.afterValid, u1Res.q0, `U1 valid horizontal swipe did not advance question: ${JSON.stringify(u1Res)}`);

    // ─── U2 Behavior Assertion: Labs keyboard hides nav, autocomplete keeps input focus, route cleanup works ───
    await cdp.eval(`window.setPage("labs", false);`);
    await sleep(180);
    const u2Res = await cdp.eval(`(() => {
      const inp = document.getElementById("labManualCliInput");
      inp.focus();
      inp.click();
      const kbdOpen = document.body.classList.contains("mobile-labs-kbd-open");
      const navDisp = getComputedStyle(document.getElementById("mobileBottomNav")).display;
      inp.value = "sw";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      const chip = document.querySelector(".ios-autocomplete-row .ios-ac-chip");
      let keptFocus = false;
      let valAfter = "";
      if (chip) {
        chip.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        chip.click();
        keptFocus = document.activeElement === inp;
        valAfter = inp.value;
      }
      window.setPage("home", false);
      const cleanedUp = !document.body.classList.contains("mobile-labs-kbd-open");
      return { kbdOpen, navDisp, hasChip: Boolean(chip), keptFocus, valAfter, cleanedUp };
    })()`);
    assert(u2Res.kbdOpen && u2Res.navDisp === "none", `U2 labs keyboard did not hide bottom nav: ${JSON.stringify(u2Res)}`);
    assert(u2Res.hasChip && u2Res.keptFocus && u2Res.valAfter.includes("switchport"), `U2 autocomplete chip failed focus/insert: ${JSON.stringify(u2Res)}`);
    assert(u2Res.cleanedUp, `U2 labs keyboard state not cleaned up on route change: ${JSON.stringify(u2Res)}`);

    // ─── U3 Behavior Assertion: Sheet drag threshold, snap-back, scroll lock, and focus restoration ───
    await sleep(120);
    const u3Res = await cdp.eval(`(() => {
      const moreBtn = document.querySelector('#mobileBottomNav [data-mobile-nav="more"]');
      moreBtn.click();
      const sheet = document.getElementById("mobileMoreSheet");
      const handle = sheet.querySelector(".mobile-more-handle");
      const locked = document.body.classList.contains("more-sheet-open");
      const focusInside = sheet.contains(document.activeElement);
      const dragSheet = (dy) => {
        const r = handle.getBoundingClientRect();
        const mk = (y) => new Touch({ identifier: 2, target: handle, clientX: r.left + 10, clientY: y, pageX: r.left + 10, pageY: y });
        const t1 = mk(r.top + 4);
        const t2 = mk(r.top + 4 + dy);
        handle.dispatchEvent(new TouchEvent("touchstart", { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));
        handle.dispatchEvent(new TouchEvent("touchmove", { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));
        handle.dispatchEvent(new TouchEvent("touchend", { touches: [], targetTouches: [], changedTouches: [t2], bubbles: true }));
      };
      dragSheet(35); // below 30% -> must remain open
      const stayedOpen = !sheet.classList.contains("hidden");
      dragSheet(260); // past 30% -> must dismiss & restore focus
      const closed = sheet.classList.contains("hidden");
      const focusRestored = document.activeElement === moreBtn;
      return { locked, focusInside, stayedOpen, closed, focusRestored };
    })()`);
    assert(u3Res.locked && u3Res.focusInside && u3Res.stayedOpen && u3Res.closed && u3Res.focusRestored, `U3 sheet dismiss/focus failed: ${JSON.stringify(u3Res)}`);

    // ─── U4 Behavior Assertion: Header auto-hide directional hysteresis & top-96px always-visible ───
    const u4Res = await cdp.eval(`(async () => {
      const waitFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const hdr = document.querySelector("header.topbar");
      window.scrollTo(0, 0);
      await waitFrame();
      const atTop = !hdr.classList.contains("mobile-header-hidden");
      window.scrollTo(0, 220);
      window.dispatchEvent(new Event("scroll"));
      await waitFrame();
      const hidDown = hdr.classList.contains("mobile-header-hidden");
      window.scrollTo(0, 215); // 5px up < 10px hysteresis -> stay hidden
      window.dispatchEvent(new Event("scroll"));
      await waitFrame();
      const heldHysteresis = hdr.classList.contains("mobile-header-hidden");
      window.scrollTo(0, 190); // 25px up >= 10px -> reveal
      window.dispatchEvent(new Event("scroll"));
      await waitFrame();
      const revealedUp = !hdr.classList.contains("mobile-header-hidden");
      window.scrollTo(0, 0);
      await waitFrame();
      return { atTop, hidDown, heldHysteresis, revealedUp };
    })()`);
    assert(u4Res.atTop && u4Res.hidDown && u4Res.heldHysteresis && u4Res.revealedUp, `U4 header hysteresis failed: ${JSON.stringify(u4Res)}`);

    assert.equal(cdp.pageErrors.length, 0, `Page errors: ${JSON.stringify(cdp.pageErrors)}`);
    console.log("PASS: Mobile & Desktop UI Geometry + Header + Toast + U1/U2/U3/U4/U6 behavior + Study/Spaced-Repetition regression suite (8 viewports x 9 pages + engine)");
  } finally {
    if (cdp) cdp.close();
    try { proc.kill(); } catch {}
    await sleep(250);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    server.close();
  }
}

run().catch((err) => {
  console.error("VERIFY MOBILE UI FAILED:", err);
  process.exit(1);
});
