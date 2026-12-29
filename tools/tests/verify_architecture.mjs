import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

import {
  calculateSm2,
  deriveQuality,
  mergeSrsStores,
  rankSpacedRepetitionPool,
  getSrsStorageKey,
  SRS_STORE_PREFIX
} from "../../assets/js/srs.js";
import { BANK_STATS, blueprint as metaBlueprint } from "../../assets/js/bank-meta.js";
import { questionBank } from "../../assets/js/qb/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DIST = path.join(ROOT, "dist");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function assert(cond, msg) {
  if (!cond) throw new Error("ASSERTION FAILED: " + msg);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlObj = new URL(req.url, "http://127.0.0.1");
      let relPath = decodeURIComponent(urlObj.pathname);
      if (relPath === "/") relPath = "/index.html";
      let filePath = path.join(rootDir, relPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Cache-Control": "no-store"
        });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function getWsUrl(debugPort) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error("Could not connect to Chrome debugger target");
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageExceptions = [];
    this.networkRequests = [];
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        this.consoleErrors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.pageExceptions.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || "Exception");
      } else if (msg.method === "Network.requestWillBeSent") {
        this.networkRequests.push(msg.params.request.url);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error("Eval error: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function runUnitTests() {
  // 1. SM-2 Scheduling Math
  const t0 = 1_700_000_000_000;
  const DAY = 86400000;
  assert(deriveQuality(false, { revealed: true }) === 0, "Revealed quality should be 0");
  assert(deriveQuality(false, { elapsedSec: 5 }) === 1, "Wrong quality should be 1");
  assert(deriveQuality(true, { elapsedSec: 10 }) === 5, "Fast correct quality should be 5");
  assert(deriveQuality(true, { elapsedSec: 30 }) === 4, "Medium correct quality should be 4");
  assert(deriveQuality(true, { elapsedSec: 90 }) === 3, "Slow correct quality should be 3");

  const c1 = calculateSm2(null, 4, t0);
  assert(c1.reps === 1 && c1.intervalDays === 1 && c1.dueAt === t0 + DAY, `SM-2 rep 1 wrong: ${JSON.stringify(c1)}`);
  const c2 = calculateSm2(c1, 4, t0 + DAY);
  assert(c2.reps === 2 && c2.intervalDays === 6 && c2.dueAt === t0 + 7 * DAY, `SM-2 rep 2 wrong: ${JSON.stringify(c2)}`);
  const c3 = calculateSm2(c2, 5, t0 + 7 * DAY);
  assert(c3.reps === 3 && c3.intervalDays === Math.round(6 * c2.ease), `SM-2 rep 3 wrong: ${JSON.stringify(c3)}`);

  // Reset on lapse
  const lapsed = calculateSm2(c3, 1, t0 + 20 * DAY);
  assert(lapsed.reps === 0 && lapsed.intervalDays === 0 && lapsed.lapses === 1 && lapsed.dueAt === t0 + 20 * DAY, `SM-2 lapse wrong: ${JSON.stringify(lapsed)}`);

  // Ease floor 1.3
  let floorCard = { reps: 0, intervalDays: 0, ease: 1.35, lapses: 0 };
  for (let i = 0; i < 6; i++) floorCard = calculateSm2(floorCard, 0, t0);
  assert(floorCard.ease === 1.3, `SM-2 ease floor must be 1.3, got ${floorCard.ease}`);

  // Merge SRS stores keeps newest review
  const mergedSrs = mergeSrsStores(
    { k1: { lastReviewedAt: 100, reps: 1 }, k2: { lastReviewedAt: 500, reps: 3 } },
    { k1: { lastReviewedAt: 200, reps: 2 }, k3: { lastReviewedAt: 300, reps: 1 } }
  );
  assert(mergedSrs.k1.reps === 2 && mergedSrs.k2.reps === 3 && mergedSrs.k3.reps === 1, "mergeSrsStores failed");
  assert(getSrsStorageKey("abc") === `${SRS_STORE_PREFIX}_abc`, "getSrsStorageKey wrong");
  console.log("[unit] PASS: SM-2 scheduling math, ease floor, lapse reset, and store merge verified.");

  // 2. bank-meta.js parity with qb/index.js
  assert(BANK_STATS.total === questionBank.length, `BANK_STATS.total mismatch: ${BANK_STATS.total} vs ${questionBank.length}`);
  for (const d of ["Easy", "Medium", "Hard"]) {
    const actual = questionBank.filter((q) => q.difficulty === d).length;
    assert(BANK_STATS[d] === actual, `BANK_STATS.${d} mismatch: ${BANK_STATS[d]} vs ${actual}`);
  }
  for (const dom of metaBlueprint) {
    const actual = questionBank.filter((q) => q.domain === dom.name).length;
    assert(dom.count === actual, `Blueprint count mismatch for ${dom.name}: ${dom.count} vs ${actual}`);
  }
  console.log(`[unit] PASS: bank-meta.js matches qb/index.js (${questionBank.length} questions).`);
}

async function runBrowserTests() {
  assert(fs.existsSync(path.join(DIST, "index.html")), "dist/index.html missing. Run npm run build first.");
  const distIndex = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
  assert(distIndex.includes("bank-meta.js"), "dist/index.html must preload bank-meta.js");
  assert(!distIndex.includes('href="assets/js/data.js'), "dist/index.html must NOT eagerly preload data.js");

  const rootSw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const cacheMatch = rootSw.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
  const expectedCache = cacheMatch ? cacheMatch[1] : "";
  assert(/^ccna-prep-v\d+$/.test(expectedCache), `Invalid sw.js CACHE_NAME: ${expectedCache}`);
  const distSw = fs.readFileSync(path.join(DIST, "sw.js"), "utf8");
  assert(distSw.includes(expectedCache), `dist/sw.js must use cache version ${expectedCache}`);
  assert(distSw.includes("3000") || distSw.includes("NETWORK_TIMEOUT_MS"), "dist/sw.js missing Lie-Fi timeout");

  // Verify route-specific modulepreload tags are emitted ONLY on prerendered routes, not index.html
  assert(!distIndex.includes("labs-ui.js") && !distIndex.includes("subnetting.js") && !distIndex.includes("videos-ui.js"), "dist/index.html must NOT preload route-lazy modules");
  for (const [slug, needle] of [["labs", "labs-ui.js"], ["subnet", "subnetting.js"], ["videos", "videos-ui.js"], ["guide", "guide-ui.js"]]) {
    const slugHtml = fs.readFileSync(path.join(DIST, slug, "index.html"), "utf8");
    assert(slugHtml.includes(needle), `dist/${slug}/index.html missing route modulepreload for ${needle}`);
  }

  const { server, port } = await startServer(DIST);
  const debugPort = 9550 + Math.floor(Math.random() * 300);
  const userDataDir = path.join(os.tmpdir(), `ccna_arch_${Date.now()}`);
  const chromeProc = spawn(
    CHROME_PATH,
    [
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1280,900",
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  let cdp;
  try {
    cdp = new CDPClient(await getWsUrl(debugPort));
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    cdp.networkRequests = [];
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/?page=home` });

    // Wait for idle lazy bank hydration
    let hydrated = false;
    for (let i = 0; i < 40; i++) {
      hydrated = await cdp.evaluate(`Boolean(window.state && Array.isArray(window.state.bank) && window.state.bank.length === 740 && window.setPage)`);
      if (hydrated) break;
      await sleep(150);
    }
    assert(hydrated, "state.bank did not asynchronously hydrate to 740 questions");

    // Verify 0 eager requests for route-lazy modules on initial above-the-fold Home boot
    const LAZY_ROUTE_MODULES = ["topology.js", "cli.js", "subnetting.js", "videos.js", "videos-ui.js", "labs.js", "labs-ui.js"];
    const eagerHits = cdp.networkRequests.filter((u) => LAZY_ROUTE_MODULES.some((m) => u.includes("/" + m)));
    assert(eagerHits.length === 0, `Route-lazy modules loaded eagerly on initial Home boot: ${JSON.stringify(eagerHits)}`);
    console.log("[browser] PASS: 0 eager requests for topology/cli/subnetting/videos/labs on initial Home boot.");

    const homeStats = await cdp.evaluate(`document.getElementById("bankStats")?.textContent || ""`);
    assert(homeStats.includes("740") && homeStats.includes("100%"), `Unexpected #bankStats text: ${homeStats}`);
    console.log("[browser] PASS: Lazy bank boot (bank-meta preload + idle hydration to 740 questions).");

    // Verify on-demand lazy hydration for all 4 route bundles
    const lazyHydrate = await cdp.evaluate(`
      (async () => {
        const labsMod = await window.ensureLabsInit();
        const subMod = await window.ensureSubnetInit();
        const vidMod = await window.ensureVideosInit();
        const topoMod = await window.ensureTraversalInit();
        return {
          labs: Boolean(labsMod && document.getElementById("labTitle")?.textContent?.includes("Lab 1:")),
          subnet: Boolean(subMod && document.querySelectorAll("#calcBitGrid span").length >= 32),
          videos: Boolean(vidMod && document.querySelectorAll("#videoLessonsGrid .video-card").length === 126),
          topo: Boolean(topoMod && typeof topoMod.switchTopology === "function")
        };
      })()
    `);
    assert(lazyHydrate.labs && lazyHydrate.subnet && lazyHydrate.videos && lazyHydrate.topo, `On-demand lazy hydration failed: ${JSON.stringify(lazyHydrate)}`);
    console.log("[browser] PASS: On-demand lazy hydration verified for labs, subnet, videos, and topology.");

    // Test mergeProgress invariants & missedKeys union inside browser
    const mergeCheck = await cdp.evaluate(`
      (async () => {
        const fb = await import("/assets/js/firebase.js?v=78");
        const merged = fb.mergeProgress(
          { totalQ: 10, correct: 9, xp: 50, missedIds: [1], missedKeys: ["kA"], domain: { "Network Fundamentals": { total: 5, correct: 4 } } },
          { totalQ: 8, correct: 12, xp: 80, missedIds: [2], missedKeys: ["kB"], domain: { "Network Fundamentals": { total: 4, correct: 9 } } }
        );
        return {
          totalQ: merged.totalQ,
          correct: merged.correct,
          xp: merged.xp,
          missedKeys: merged.missedKeys,
          nf: merged.domain["Network Fundamentals"]
        };
      })()
    `);
    assert(mergeCheck.totalQ === 10 && mergeCheck.correct === 10, `mergeProgress correct clamp failed: ${JSON.stringify(mergeCheck)}`);
    assert(mergeCheck.nf.total === 5 && mergeCheck.nf.correct === 5, `mergeProgress domain clamp failed: ${JSON.stringify(mergeCheck)}`);
    assert(mergeCheck.missedKeys.includes("kA") && mergeCheck.missedKeys.includes("kB"), `mergeProgress missedKeys union failed: ${JSON.stringify(mergeCheck)}`);
    console.log("[browser] PASS: mergeProgress missedKeys union & correct <= total invariants.");

    // Test instant coaching + zero double-XP in smart/daily/missed modes
    const coachingCheck = await cdp.evaluate(`
      (async () => {
        const qe = await import("/assets/js/quiz-engine.js?v=83");
        const results = {};
        for (const mode of ["smart", "daily"]) {
          window.state.analytics.xp = 0;
          qe.startSession(mode);
          const s = window.state.session;
          // Force Q0 to be single-choice with known correct answer
          const q = window.state.bank.find(x => x.type === "single" && Array.isArray(x.correct));
          s.questions[0] = q;
          s.idx = 0;
          s.answers[0] = q.correct[0];
          s.statsApplied = {};
          qe.renderQuestion();
          qe.instantStudyFeedback(null);
          const xpAfterInstant = window.state.analytics.xp;
          const hasExpl = Boolean(document.querySelector("#questionArea .expl-panel"));
          // Re-trigger feedback & submit session -> XP must NOT double-award for Q0!
          qe.instantStudyFeedback(null);
          const xpAfterRepeat = window.state.analytics.xp;
          qe.submitSession(true);
          const xpAfterSubmit = window.state.analytics.xp;
          results[mode] = { hasExpl, xpAfterInstant, xpAfterRepeat, xpAfterSubmit };
        }
        return results;
      })()
    `);
    for (const mode of ["smart", "daily"]) {
      const r = coachingCheck[mode];
      assert(r.hasExpl, `${mode} mode did not show .expl-panel on instant feedback`);
      assert(r.xpAfterInstant === 10 && r.xpAfterRepeat === 10 && r.xpAfterSubmit === 10, `${mode} mode double-awarded XP: ${JSON.stringify(r)}`);
    }
    console.log("[browser] PASS: Instant coaching feedback & zero double-XP in smart/daily modes.");

    // Test SM-2 prioritization in startSession("missed")
    const srsOrderCheck = await cdp.evaluate(`
      (async () => {
        const qe = await import("/assets/js/quiz-engine.js?v=83");
        const core = await import("/assets/js/core.js?v=78");
        const srs = await import("/assets/js/srs.js?v=93");
        const qA = window.state.bank[0];
        const qB = window.state.bank[1];
        const kA = core.getQuestionKey(qA);
        const kB = core.getQuestionKey(qB);
        const now = Date.now();
        const store = {};
        // qB due far in the future, qA overdue by 3 days with 2 lapses
        store[kB] = { reps: 3, intervalDays: 10, ease: 2.5, lapses: 0, dueAt: now + 10 * 86400000, lastReviewedAt: now };
        store[kA] = { reps: 0, intervalDays: 0, ease: 1.8, lapses: 2, dueAt: now - 3 * 86400000, lastReviewedAt: now - 3 * 86400000 };
        srs.saveSrsStore(store, null);
        window.state.analytics.missedIds = [qB.id, qA.id];
        window.state.analytics.missedKeys = [kB, kA];
        qe.startSession("missed");
        const firstId = window.state.session.questions[0]?.id;
        return { expectedFirst: qA.id, actualFirst: firstId, secondId: window.state.session.questions[1]?.id, qBId: qB.id };
      })()
    `);
    assert(srsOrderCheck.actualFirst === srsOrderCheck.expectedFirst, `SM-2 did not prioritize overdue card first: ${JSON.stringify(srsOrderCheck)}`);
    console.log("[browser] PASS: SM-2 prioritizes overdue/lapsed questions ahead of future-scheduled cards.");

    // Test Cross-Tab BroadcastChannel Sync & Offline Dirty Queue
    const syncCheck = await cdp.evaluate(`
      (async () => {
        const sync = await import("/assets/js/sync-engine.js?v=93");
        // Dirty queue
        sync.markCloudDirty("test_uid_1");
        const dirtySet = sync.hasCloudDirty("test_uid_1");
        sync.clearCloudDirty("test_uid_1");
        const dirtyCleared = !sync.hasCloudDirty("test_uid_1");

        // Cross-tab BroadcastChannel merge
        const prevXp = window.state.analytics.xp || 0;
        const targetXp = prevXp + 250;
        const ch = new BroadcastChannel("netops_state_sync_v1");
        ch.postMessage({
          type: "analytics_updated",
          tabId: "simulated-peer-tab",
          uid: "guest",
          data: {
            totalQ: window.state.analytics.totalQ || 0,
            correct: window.state.analytics.correct || 0,
            xp: targetXp,
            completedLabIds: [9]
          },
          ts: Date.now()
        });
        await new Promise(r => setTimeout(r, 120));
        ch.close();
        return {
          dirtySet,
          dirtyCleared,
          prevXp,
          targetXp,
          mergedXp: window.state.analytics.xp,
          hasLab9: (window.state.analytics.completedLabIds || []).includes(9)
        };
      })()
    `);
    assert(syncCheck.dirtySet && syncCheck.dirtyCleared, `Dirty queue check failed: ${JSON.stringify(syncCheck)}`);
    assert(syncCheck.mergedXp === syncCheck.targetXp && syncCheck.hasLab9, `BroadcastChannel cross-tab sync failed: ${JSON.stringify(syncCheck)}`);
    console.log("[browser] PASS: Offline dirty queue & BroadcastChannel cross-tab sync merge verified.");

    // Test Wave 5: Smart Study Coach Command Deck, Exam Countdown, Daily Activity, Session Streak Pill & ? Shortcut HUD
    const wave5Check = await cdp.evaluate(`
      (async () => {
        window.setPage("home");
        const deck = document.getElementById("studyCoachDeck");
        const hasDeck = Boolean(deck && deck.querySelector("#btnCoachPrimaryAction") && deck.querySelectorAll(".coach-bar-col").length === 7);
        // Set 30-day exam countdown via UI
        document.getElementById("btnCoachSetDate")?.click();
        document.querySelector('.coach-preset-btn[data-coach-days="30"]')?.click();
        const countdownText = document.querySelector("#studyCoachDeck .coach-countdown-val")?.textContent || "";
        const savedPlan = JSON.parse(localStorage.getItem("ccna_study_plan") || "{}");

        // Verify daily activity recorded under dedicated key (not state.analytics)
        const actStore = JSON.parse(localStorage.getItem("netops_daily_activity_v1") || "{}");
        const hasActivity = Object.keys(actStore.days || {}).length >= 1;
        const analyticsKeysClean = !("dailyActivity" in window.state.analytics) && !("srs" in window.state.analytics);

        // Verify #sessionStreakPill hidden in exam mode and visible in study mode after feedback
        const qe = await import("/assets/js/quiz-engine.js?v=83");
        qe.startSession("exam");
        const hiddenInExam = document.getElementById("sessionStreakPill")?.classList.contains("hidden");
        qe.startSession("study");
        const q = window.state.bank.find(x => x.type === "single" && Array.isArray(x.correct));
        window.state.session.questions[0] = q;
        window.state.session.idx = 0;
        window.state.session.answers[0] = q.correct[0];
        qe.renderQuestion();
        qe.instantStudyFeedback(null);
        qe.renderNavigator();
        const visibleInStudy = !document.getElementById("sessionStreakPill")?.classList.contains("hidden");
        const pillText = document.getElementById("sessionStreakPill")?.textContent || "";

        // Verify ? key opens #shortcutHudModal and Escape closes it
        window.setPage("home");
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true }));
        const hudOpened = !document.getElementById("shortcutHudModal")?.classList.contains("hidden");
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const hudClosed = document.getElementById("shortcutHudModal")?.classList.contains("hidden");

        return { hasDeck, countdownText, hasPlanDate: Boolean(savedPlan.targetDateStr), hasActivity, analyticsKeysClean, hiddenInExam, visibleInStudy, pillText, hudOpened, hudClosed };
      })()
    `);
    assert(wave5Check.hasDeck && wave5Check.countdownText.includes("D-30") && wave5Check.hasPlanDate, `Study Coach deck check failed: ${JSON.stringify(wave5Check)}`);
    assert(wave5Check.hasActivity && wave5Check.analyticsKeysClean, `Daily activity / Firestore schema isolation check failed: ${JSON.stringify(wave5Check)}`);
    assert(wave5Check.hiddenInExam && wave5Check.visibleInStudy && wave5Check.pillText.includes("1/1"), `Session streak pill check failed: ${JSON.stringify(wave5Check)}`);
    assert(wave5Check.hudOpened && wave5Check.hudClosed, `Shortcut HUD modal check failed: ${JSON.stringify(wave5Check)}`);
    console.log("[browser] PASS: Study Coach Command Deck, Exam Countdown, Daily Activity, Session Streak Pill & ? Shortcut HUD verified.");

    // Test Wave 6: Distractor Strike-Through, Question Bookmarks + Bookmark Deck, Topic Radar & Topic Drill
    const wave6Check = await cdp.evaluate(`
      (async () => {
        const qe = await import("/assets/js/quiz-engine.js?v=83");
        qe.startSession("study");
        const q = window.state.bank.find(x => x.type === "single" && Array.isArray(x.options) && x.options.length >= 4);
        window.state.session.questions[0] = q;
        window.state.session.idx = 0;
        window.state.session.answers[0] = null;
        window.state.session.feedback = {};
        window.state.session.revealed = {};
        qe.renderQuestion();

        // 1. Strike out option 0 without selecting it
        const elimBtn = document.querySelector('#questionArea .opt-elim-btn[data-elim="0"]');
        elimBtn?.click();
        const opt0Eliminated = document.querySelector('#questionArea label.opt[data-idx="0"]')?.classList.contains("eliminated");
        const notSelected = window.state.session.answers[0] === null;

        // 2. Bookmark question -> appears on Home Coach Deck -> launch Saved Bookmarks session
        document.getElementById("btnBookmarkQ")?.click();
        const bookmarkedState = document.getElementById("btnBookmarkQ")?.getAttribute("aria-pressed") === "true";
        window.setPage("home");
        const coachHasBookmarkBtn = Boolean(document.getElementById("btnCoachBookmarks"));
        window.startBookmarkSession();
        const bookmarkSessionActive = window.state.session?.title === "Saved Bookmarks Review" && window.state.session?.questions?.length >= 1;

        // 3. Analytics Topic Radar & one-click Topic Drill
        window.setPage("analytics");
        const radarCards = document.querySelectorAll("#analyticsTopicRadar .topic-radar-card").length;
        const firstDrillBtn = document.querySelector("#analyticsTopicRadar .topic-drill-btn");
        const drillTopic = firstDrillBtn?.dataset?.drillTopic || "";
        firstDrillBtn?.click();
        const topicDrillStarted = document.body.dataset.activePage === "engine" && String(window.state.session?.title || "").includes(drillTopic);

        return { opt0Eliminated, notSelected, bookmarkedState, coachHasBookmarkBtn, bookmarkSessionActive, radarCards, topicDrillStarted };
      })()
    `);
    assert(wave6Check.opt0Eliminated && wave6Check.notSelected, `Distractor strike-through failed: ${JSON.stringify(wave6Check)}`);
    assert(wave6Check.bookmarkedState && wave6Check.coachHasBookmarkBtn && wave6Check.bookmarkSessionActive, `Question bookmark workflow failed: ${JSON.stringify(wave6Check)}`);
    assert(wave6Check.radarCards >= 1 && wave6Check.topicDrillStarted, `Topic Radar / Topic Drill failed: ${JSON.stringify(wave6Check)}`);
    console.log("[browser] PASS: Distractor strike-through, Question Bookmarks deck, and Analytics Topic Radar + Laser Drill verified.");

    // Test Wave 7: CCNA 200-301 v2.0 (Feb 3, 2027) Bank, 5-Domain Exam Weighting, Section Quiz Filters, PCAP/AI Exhibits & v2.0 Drill
    const wave7Check = await cdp.evaluate(`
      (async () => {
        const qe = await import("/assets/js/quiz-engine.js?v=83");
        const v2Questions = window.state.bank.filter(q => q.v2New);
        const pcapCount = v2Questions.filter(q => Boolean(q.packet)).length;
        const aiCount = v2Questions.filter(q => Boolean(q.aiOutput)).length;

        // 1. Verify v2.0 5-domain 120-question exam weighting (30/30/24/24/12)
        const v2Exam = qe.examSelection("v2");
        const v2Dist = {};
        v2Exam.forEach(q => { v2Dist[q.v2Domain] = (v2Dist[q.v2Domain] || 0) + 1; });

        // 2. Verify startV2DrillSession renders v2.0 objective badge and AI/PCAP exhibits cleanly
        window.startV2DrillSession(20);
        const drillActive = window.state.session?.questions?.length === 20 && window.state.session.questions.every(q => q.v2New);
        const hasV2Badge = Boolean(document.querySelector("#questionArea .q-badge-v2"));

        // Render an AI evaluation question and a PCAP question to verify exhibit DOM
        const aiQ = v2Questions.find(q => q.aiOutput);
        window.state.session.questions[0] = aiQ;
        window.state.session.idx = 0;
        qe.renderQuestion();
        const hasAiExhibit = Boolean(document.querySelector("#questionArea .exam-exhibit-ai"));

        const pcapQ = v2Questions.find(q => q.packet);
        window.state.session.questions[0] = pcapQ;
        qe.renderQuestion();
        const hasPcapExhibit = Boolean(document.querySelector("#questionArea .exam-exhibit-packet"));

        // 3. Verify Section Quiz Difficulty + Pool filtering
        window.setPage("home");
        document.querySelectorAll("#domainChecks .qdomain").forEach(cb => { cb.checked = true; });
        const diffSel = document.getElementById("quizDifficulty");
        const poolSel = document.getElementById("quizFocusPool");
        if (diffSel) diffSel.value = "Hard";
        if (poolSel) poolSel.value = "v2new";
        qe.startSession("quiz");
        const filteredSessionOk = window.state.session?.questions?.length > 0 &&
          window.state.session.questions.every(q => q.difficulty === "Hard" && q.v2New);

        return {
          v2Count: v2Questions.length,
          pcapCount,
          aiCount,
          v2ExamLen: v2Exam.length,
          v2Dist,
          drillActive,
          hasV2Badge,
          hasAiExhibit,
          hasPcapExhibit,
          filteredSessionOk
        };
      })()
    `);
    assert(wave7Check.v2Count === 60 && wave7Check.pcapCount >= 5 && wave7Check.aiCount >= 3, `CCNA v2.0 question pack counts failed: ${JSON.stringify(wave7Check)}`);
    assert(
      wave7Check.v2ExamLen === 120 &&
      wave7Check.v2Dist["Network Infrastructure and Connectivity"] === 30 &&
      wave7Check.v2Dist["Switching and Network Access"] === 30 &&
      wave7Check.v2Dist["IP Routing"] === 24 &&
      wave7Check.v2Dist["Network Services and Security"] === 24 &&
      wave7Check.v2Dist["AI, Network Operations and Management"] === 12,
      `CCNA v2.0 5-domain exam weighting mismatch: ${JSON.stringify(wave7Check.v2Dist)}`
    );
    assert(wave7Check.drillActive && wave7Check.hasV2Badge && wave7Check.hasAiExhibit && wave7Check.hasPcapExhibit && wave7Check.filteredSessionOk, `CCNA v2.0 drill/exhibit/filter check failed: ${JSON.stringify(wave7Check)}`);
    console.log("[browser] PASS: CCNA 200-301 v2.0 (Feb 3) 60-Q pack, 5-domain exam weighting (30/30/24/24/12), PCAP/AI exhibits & filters verified.");

    // Test Wave 8: Zero-Friction Home Quick Warmup & 3 New CCNA v2.0 Virtual IOS Labs (Labs 11-13)
    const wave8Check = await cdp.evaluate(`
      (async () => {
        window.setPage("home");
        // 1. Instant warmup interaction on Home
        const opt1 = document.querySelector('#homeWarmupOpts .warmup-opt[data-warmup-opt="1"]');
        opt1?.click();
        const fbVisible = !document.getElementById("homeWarmupFeedback")?.classList.contains("hidden");
        const fbOk = document.getElementById("homeWarmupFeedback")?.classList.contains("is-ok");
        document.getElementById("btnWarmupNext")?.click();
        const advancedCount = document.getElementById("homeWarmupCount")?.textContent || "";

        // 2. Verify Labs 11, 12, 13 load & execute IOS commands cleanly
        window.setPage("labs");
        const labsMod = await window.ensureLabsInit();
        const cardCount = document.querySelectorAll("#labCatalogueGrid .lab-cat-card").length;
        labsMod.loadLab(11);
        const lab11Title = document.getElementById("labTitle")?.textContent || "";
        const firstCmdBtn = document.querySelector('#labInteractiveInputs .btn-lab-cmd[data-cmd="ipv6 unicast-routing"]');
        firstCmdBtn?.click();
        const cliAfter11 = document.getElementById("labCliOutput")?.textContent || "";

        labsMod.loadLab(13);
        const lab13Prompt = document.getElementById("labCliPrompt")?.textContent || "";
        const ragBtn = document.querySelector('#labInteractiveInputs .btn-lab-cmd[data-cmd="ipv6 nd raguard policy HOST_POL"]');
        ragBtn?.click();
        const lab13NextPrompt = document.getElementById("labCliPrompt")?.textContent || "";

        return {
          fbVisible,
          fbOk,
          advancedCount,
          cardCount,
          lab11Ok: lab11Title.includes("OSPFv3") && cliAfter11.includes("ipv6 unicast-routing"),
          lab13PromptOk: lab13Prompt === "Switch(config)#" && lab13NextPrompt === "Switch(config-nd-raguard)#"
        };
      })()
    `);
    assert(wave8Check.fbVisible && wave8Check.fbOk && wave8Check.advancedCount === "2 / 5", `Home quick warmup check failed: ${JSON.stringify(wave8Check)}`);
    assert(wave8Check.cardCount === 13 && wave8Check.lab11Ok && wave8Check.lab13PromptOk, `CCNA v2.0 Labs 11-13 check failed: ${JSON.stringify(wave8Check)}`);
    console.log("[browser] PASS: Zero-friction Home Quick Warmup (5 Qs) & 13 Virtual IOS Labs (OSPFv3, TACACS+/SCP, RA Guard/Storm Control) verified.");

    assert(cdp.consoleErrors.length === 0, `Unexpected console errors: ${JSON.stringify(cdp.consoleErrors)}`);
    assert(cdp.pageExceptions.length === 0, `Unexpected page exceptions: ${JSON.stringify(cdp.pageExceptions)}`);
    console.log("[browser] PASS: 0 console errors, 0 uncaught exceptions.");
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

(async () => {
  await runUnitTests();
  await runBrowserTests();
  console.log("ALL ARCHITECTURE CHECKS PASSED!");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
