import { 
  state, 
  byId, 
  playNetSound, 
  gainXP, 
  saveAnalytics, 
  safeHTML, 
  pick, 
  rand, 
  shuffle, 
  STORE, 
  authReady, 
  authResolve, 
  safeSetStorage, 
  showToast, 
  createDefaultAnalytics, 
  loadAnalytics,
  persistSession,
  BANK_VERSION,
  getSavedUnfinishedSession,
  clearSavedSessionStorage
} from "./core.js?v=78";

import { 
  setupAuth, 
  updateHeaderProfile 
} from "./auth.js?v=78";
import { activateModalFocus, deactivateModalFocus } from "./modal-a11y.js?v=93";
import { setupSupportDesk, setupCreatorSupport } from "./support-ui.js?v=93";
import { triggerPwaInstallPrompt, setupMobileErgonomics } from "./mobile-ergonomics.js?v=93";
import { renderStudyCoachDeck, wireStudyCoachEvents } from "./study-coach.js?v=95";
import {
  copyDailyShareResult,
  downloadReadinessCardPNG,
  copyReadinessSummaryText,
  renderDailyChallengeCard
} from "./daily-and-share.js?v=84";

import { 
  setupCanvasConstellation, 
  startSession, 
  navToQuestion, 
  nextQuestion, 
  prevQuestion, 
  saveAndNext, 
  openReview, 
  submitSession, 
  renderNavigator, 
  renderQuestion, 
  wireQuestionInputs, 
  instantStudyFeedback, 
  applyQuestionTime, 
  explanationBlock, 
  answerEquals, 
  applyStats, 
  updateStreakOnAttempt, 
  renderAnalytics, 
  renderDomainChecks, 
  calcDomainAccuracy, 
  renderStatsCards, 
  renderHome, 
  readinessScore, 
  readinessLabel,
  passProbability, 
  renderAchievements,
  toMMSS,
  markCurrent,
  startSessionTimer,
  stopSessionTimer,
  toggleTimerPause,
  startChapterSession,
  resumeSavedSession,
  discardSavedSession,
  renderResumeQuizBanner,
  exportAnalyticsProgress,
  importAnalyticsFromFile,
  ensureBankAsync
} from "./quiz-engine.js?v=83";

import { blueprint } from "./bank-meta.js?v=93";
import { isPremium } from "./subscription.js?v=78";
import { renderAccountPage } from "./account.js?v=78";
import { renderAdminDashboard, checkAdminStatus, setupAdminGrantForm, isAdmin } from "./admin.js?v=78";
import { ORIGIN, ROUTE_META, NOINDEX_ROUTES } from "./routes.js?v=89";

function setHeadAttr(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export function applyRouteMeta(page) {
  const meta = ROUTE_META[page] || ROUTE_META.home;
  const canonicalUrl = ORIGIN + meta.path;
  document.title = meta.title;
  setHeadAttr('meta[name="description"]', "content", meta.description);
  setHeadAttr('link[rel="canonical"]', "href", canonicalUrl);
  setHeadAttr('meta[property="og:title"]', "content", meta.title);
  setHeadAttr('meta[property="og:description"]', "content", meta.description);
  setHeadAttr('meta[property="og:url"]', "content", canonicalUrl);
  setHeadAttr('meta[name="twitter:title"]', "content", meta.title);
  setHeadAttr('meta[name="twitter:description"]', "content", meta.description);
  setHeadAttr('meta[name="robots"]', "content", NOINDEX_ROUTES.has(page) ? "noindex, nofollow" : "index, follow");
}

function focusMainForRoute(isFirstLoad, title) {
  if (isFirstLoad) return;
  const live = byId("routeLiveRegion");
  if (live && title) {
    live.textContent = `Navigated to ${title}`;
  }
  const main = byId("mainContent");
  if (!main) return;
  main.setAttribute("tabindex", "-1");
  main.focus({ preventScroll: true });
}

function getRouteFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const queryPage = params.get("page");
  if (queryPage) return queryPage;
  const slug = window.location.pathname.replace(/^\/+|\/+$/g, "");
  if (!slug || slug === "index.html") return "home";
  return slug;
}

let _guideUiPromise = null;
function ensureStudyGuideInit() {
  if (!_guideUiPromise) {
    _guideUiPromise = import("./guide-ui.js?v=84");
  }
  return _guideUiPromise
    .then((m) => m.initStudyGuide())
    .catch((err) => console.warn("Study guide load failed:", err));
}

// U1/U2/U4/U5: Canonical mobile breakpoint media query (<= 768px) & route cleanup registry
const MOBILE_MQ = window.matchMedia("(max-width: 768px)");
const REDUCED_MOTION_MQ = window.matchMedia("(prefers-reduced-motion: reduce)");
const isMobileViewport = () => MOBILE_MQ.matches;
const prefersReducedMotion = () => REDUCED_MOTION_MQ.matches;
const _routeCleanupCallbacks = [];
function registerRouteCleanup(fn) {
  if (typeof fn === "function") _routeCleanupCallbacks.push(fn);
}

// Make sure other legacy files or script tags can find these methods on window
window.setPage = setPage;
window.startChapterSession = startChapterSession;
window.renderHome = renderHome;
window.renderAnalytics = renderAnalytics;
window.renderAchievements = renderAchievements;
window.showOsiLayerDetail = (...args) => {
  if (_topoMod) return _topoMod.showOsiLayerDetail(...args);
  return ensureTraversalInit().then((m) => m?.showOsiLayerDetail(...args));
};
window.updateOsiLabels = (...args) => {
  if (_topoMod) return _topoMod.updateOsiLabels(...args);
  return ensureTraversalInit().then((m) => m?.updateOsiLabels(...args));
};
window.ensureSubnetInit = ensureSubnetInit;
window.ensureVideosInit = ensureVideosInit;
window.ensureLabsInit = ensureLabsInit;
window.ensureTraversalInit = ensureTraversalInit;
window.toggleTimerPause = toggleTimerPause;
window.exportAnalyticsProgress = exportAnalyticsProgress;
window.importAnalyticsFromFile = importAnalyticsFromFile;
window.calcDomainAccuracy = calcDomainAccuracy;
window.readinessScore = readinessScore;
window.passProbability = passProbability;
// Exposed for cross-module call from quiz-engine.js after renderQuestion
window.setupScrollCollapseHeader = setupScrollCollapseHeader;
window.syncHeaderHeight = syncHeaderHeight;

/* ─── Theme Management (Dark / Light) ──────────────────────────────────────── */
const THEME_STORAGE_KEY = "ccna_theme";

export function getEffectiveTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
    return "light";
  }
  return "dark";
}

export function applyTheme(theme, persist = false) {
  const resolved = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", resolved);
  if (document.body) {
    document.body.setAttribute("data-theme", resolved);
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", resolved === "light" ? "#f8fafc" : "#060913");
  }
  if (persist) {
    safeSetStorage(localStorage, THEME_STORAGE_KEY, resolved);
  }
  updateThemeButton(resolved);
}

const LUCIDE_SUN = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
const LUCIDE_MOON = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
const LUCIDE_VOL_ON = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const LUCIDE_VOL_OFF = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;

function updateThemeButton(currentTheme = getEffectiveTheme()) {
  const btn = byId("btnThemeToggle");
  if (!btn) return;
  const isLight = currentTheme === "light";
  btn.innerHTML = isLight ? LUCIDE_MOON : LUCIDE_SUN;
  const label = isLight ? "Switch to dark theme" : "Switch to light theme";
  btn.setAttribute("title", label);
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", isLight ? "true" : "false");
}

export function toggleTheme() {
  const next = getEffectiveTheme() === "light" ? "dark" : "light";
  applyTheme(next, true);
  playNetSound("click");
  showToast(next === "light" ? "Light theme enabled" : "Dark theme enabled", "info", 1800);
}

window.applyTheme = applyTheme;
window.toggleTheme = toggleTheme;

const SHORTCUTS_STORAGE_KEY = "ccna_shortcuts";

function areShortcutsEnabled() {
  try {
    return localStorage.getItem(SHORTCUTS_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function syncShortcutControls() {
  const enabled = areShortcutsEnabled();
  const btn = byId("btnToggleShortcuts");
  if (btn) {
    btn.textContent = enabled ? "Shortcuts: On" : "Shortcuts: Off";
    btn.setAttribute("aria-pressed", enabled ? "true" : "false");
    btn.setAttribute(
      "title",
      enabled
        ? "Single-key exam shortcuts (A-D, N, F, P) enabled — click to disable"
        : "Single-key exam shortcuts disabled — click to enable"
    );
  }
  const chk = byId("chkBriefEnableShortcuts");
  if (chk) chk.checked = enabled;
}

function setShortcutsEnabled(enabled) {
  safeSetStorage(localStorage, SHORTCUTS_STORAGE_KEY, enabled ? "on" : "off");
  syncShortcutControls();
  showToast(
    enabled
      ? "Single-key exam shortcuts (A–D, N, F, P) enabled"
      : "Single-key exam shortcuts disabled (Escape remains active)",
    "info",
    2200
  );
}

function openExamNavigator() {
  const sidebarNav = byId("examNavigator");
  const backdrop = byId("examNavBackdrop");
  const btnToggleNav = byId("btnToggleSidebar");
  const btnCloseNav = byId("btnCloseSidebar");
  if (!sidebarNav) return;
  sidebarNav.classList.add("active");
  sidebarNav.setAttribute("aria-hidden", "false");
  sidebarNav.inert = false;
  if (backdrop) backdrop.classList.add("active");
  if (btnToggleNav) btnToggleNav.setAttribute("aria-expanded", "true");
  activateModalFocus(sidebarNav, btnCloseNav || sidebarNav.querySelector("button"), () => closeExamNavigator(true));
}

function closeExamNavigator(restoreFocus = false) {
  const sidebarNav = byId("examNavigator");
  const backdrop = byId("examNavBackdrop");
  const btnToggleNav = byId("btnToggleSidebar");
  if (!sidebarNav) return;
  const wasOpen = sidebarNav.classList.contains("active");
  sidebarNav.classList.remove("active");
  sidebarNav.setAttribute("aria-hidden", "true");
  sidebarNav.inert = true;
  if (backdrop) backdrop.classList.remove("active");
  if (btnToggleNav) btnToggleNav.setAttribute("aria-expanded", "false");
  if (wasOpen) {
    deactivateModalFocus(sidebarNav, restoreFocus, btnToggleNav);
  }
}

function handleEngineKeyDown(e) {
  const briefModal = byId("examBriefModal");
  if (briefModal && !briefModal.classList.contains("hidden")) {
    if (e.code === "Escape") {
      e.preventDefault();
      closeExamBriefingModal(true);
    }
    return;
  }
  if (!state.session || state.session.submitted) return;
  if (!byId("engine")?.classList.contains("active")) return;
  const tag = document.activeElement ? document.activeElement.tagName : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.code === "Escape") {
    const navEl = byId("examNavigator");
    if (navEl && navEl.classList.contains("active")) {
      e.preventDefault();
      closeExamNavigator(true);
      return;
    }
  }

  // WCAG 2.1.4: honor user opt-out for single-key shortcuts cleanly (Escape stays active)
  if (!areShortcutsEnabled()) return;

  // KeyP toggles timer pause/resume
  if (e.code === "KeyP") {
    e.preventDefault();
    toggleTimerPause(() => renderQuestion());
    return;
  }

  // Block all other quiz shortcuts while paused
  if (state.session.timerPaused) return;

  const q = state.session.questions[state.session.idx];
  if (!q) return;

  const keyMap = { KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };

  if (e.code in keyMap && (q.type === "single" || q.type === "scenario" || q.type === "multi")) {
    e.preventDefault();
    const optIdx = keyMap[e.code];
    const opts = document.querySelectorAll(".opt input[type='radio'], .opt input[type='checkbox']");
    if (opts[optIdx] && !opts[optIdx].disabled) {
      opts[optIdx].click();
    }
    return;
  }

  switch (e.code) {
    case "ArrowRight":
    case "KeyN": {
      e.preventDefault();
      const nb = byId("nextQ") || byId("saveNext");
      if (nb && !nb.disabled && nb.style.display !== "none") nb.click();
      break;
    }
    case "ArrowLeft": {
      e.preventDefault();
      const pb = byId("prevQ");
      if (pb && !pb.disabled && pb.style.display !== "none") pb.click();
      break;
    }
    case "KeyF": {
      e.preventDefault();
      const fb = byId("toggleMark");
      if (fb && !fb.disabled && fb.style.display !== "none") {
        fb.click();
        const isFlagged = state.session.flagged[state.session.idx];
        showToast(isFlagged ? "Question flagged for review" : "Flag removed", "info", 1800);
      }
      break;
    }
    case "KeyS": {
      e.preventDefault();
      const bb = byId("btnBookmarkQ");
      if (bb && !bb.disabled) bb.click();
      break;
    }
  }
}

let _subnetInitialized = false;
let _subnetMod = null;
let _subnetPromise = null;

let _videosInitialized = false;
let _videosUiMod = null;
let _videosUiPromise = null;

let _labsInitialized = false;
let _labsUiMod = null;
let _labsUiPromise = null;

let _traversalInitialized = false;
let _topoMod = null;
let _topoPromise = null;

function loadSubnetModule() {
  if (_subnetMod) return Promise.resolve(_subnetMod);
  if (!_subnetPromise) {
    _subnetPromise = import("./subnetting.js?v=78")
      .then((mod) => {
        _subnetMod = mod;
        return mod;
      })
      .catch((err) => {
        _subnetPromise = null;
        console.error("Failed to lazy-load subnetting module:", err);
        return null;
      });
  }
  return _subnetPromise;
}

export async function ensureSubnetInit() {
  const mod = await loadSubnetModule();
  if (!mod) return null;
  if (_subnetInitialized) return mod;
  _subnetInitialized = true;

  const btnEasy = byId("btnSubnetEasy");
  const btnMedium = byId("btnSubnetMedium");
  const btnHard = byId("btnSubnetHard");
  const btnTimed = byId("btnSubnetTimed");
  if (btnEasy) btnEasy.addEventListener("click", () => { playNetSound("click"); state.subnet.mode = "Easy"; mod.ensureSubnetQuestion(true); });
  if (btnMedium) btnMedium.addEventListener("click", () => { playNetSound("click"); state.subnet.mode = "Medium"; mod.ensureSubnetQuestion(true); });
  if (btnHard) btnHard.addEventListener("click", () => { playNetSound("click"); state.subnet.mode = "Hard"; mod.ensureSubnetQuestion(true); });
  if (btnTimed) btnTimed.addEventListener("click", () => { playNetSound("click"); state.subnet.mode = "Timed"; mod.ensureSubnetQuestion(true); });

  const subSubmit = byId("subnetSubmit");
  if (subSubmit) subSubmit.addEventListener("click", mod.submitSubnet);

  const subSkip = byId("subnetSkip");
  if (subSkip) {
    subSkip.addEventListener("click", () => {
      playNetSound("click");
      state.subnet.q = null;
      mod.ensureSubnetQuestion(false);
    });
  }

  const ansInput = byId("subnetAnswer");
  if (ansInput) {
    ansInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") mod.submitSubnet();
    });
  }

  mod.renderSubnetLeaderboard();
  mod.ensureSubnetQuestion(true);
  mod.setupSubnetCalculator();
  mod.setupFlashcards();
  return mod;
}

function loadVideosUiModule() {
  if (_videosUiMod) return Promise.resolve(_videosUiMod);
  if (!_videosUiPromise) {
    _videosUiPromise = import("./videos-ui.js?v=93")
      .then((mod) => {
        _videosUiMod = mod;
        return mod;
      })
      .catch((err) => {
        _videosUiPromise = null;
        console.error("Failed to lazy-load videos module:", err);
        return null;
      });
  }
  return _videosUiPromise;
}

export async function ensureVideosInit() {
  const mod = await loadVideosUiModule();
  if (!mod) return null;
  if (!_videosInitialized) {
    _videosInitialized = true;
    mod.initVideos();
  }
  mod.renderVideos();
  return mod;
}

function loadLabsUiModule() {
  if (_labsUiMod) return Promise.resolve(_labsUiMod);
  if (!_labsUiPromise) {
    _labsUiPromise = import("./labs-ui.js?v=93")
      .then((mod) => {
        _labsUiMod = mod;
        return mod;
      })
      .catch((err) => {
        _labsUiPromise = null;
        console.error("Failed to lazy-load labs module:", err);
        return null;
      });
  }
  return _labsUiPromise;
}

export async function ensureLabsInit() {
  const mod = await loadLabsUiModule();
  if (!mod) return null;
  if (_labsInitialized) {
    mod.renderLabCatalogue();
    return mod;
  }
  _labsInitialized = true;
  mod.initLabSelector();
  mod.initLabModes();
  mod.setupManualLabControls();
  mod.loadLab(1);
  return mod;
}

function loadTopoModule() {
  if (_topoMod) return Promise.resolve(_topoMod);
  if (!_topoPromise) {
    _topoPromise = import("./topology.js?v=78")
      .then((mod) => {
        _topoMod = mod;
        return mod;
      })
      .catch((err) => {
        _topoPromise = null;
        console.error("Failed to lazy-load topology module:", err);
        return null;
      });
  }
  return _topoPromise;
}

export async function ensureTraversalInit() {
  const mod = await loadTopoModule();
  if (!mod) return null;
  if (_traversalInitialized) return mod;
  _traversalInitialized = true;
  mod.setupTraversalSimulator();

  const chkTrouble = byId("chkTroubleshooting");
  if (chkTrouble) {
    chkTrouble.addEventListener("change", () => {
      playNetSound("click");
      state.simBugsFixed = {};
      if (state.inspectedNode) mod.renderCLI(state.inspectedNode);
    });
  }
  const selectPacket = byId("simPacketType");
  if (selectPacket) {
    selectPacket.addEventListener("change", () => {
      if (state.inspectedNode) mod.renderCLI(state.inspectedNode);
    });
  }
  return mod;
}

let _homeLazyHydrationBound = false;
function setupBelowFoldHomeHydration() {
  if (_homeLazyHydrationBound) return;
  _homeLazyHydrationBound = true;

  const targets = [
    [byId("nocSimulatorSection"), () => ensureTraversalInit()],
    [byId("flashcardBox"), () => ensureSubnetInit()]
  ].filter(([el]) => Boolean(el));

  if (targets.length === 0) return;

  const triggerMap = new Map(targets);
  let observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const fn = triggerMap.get(entry.target);
            observer.unobserve(entry.target);
            if (fn) fn();
          }
        }
      },
      { rootMargin: "200px 0px" }
    );
  }

  for (const [el, fn] of targets) {
    if (observer) observer.observe(el);
    el.addEventListener("pointerdown", () => fn(), { once: true, capture: true, passive: true });
    el.addEventListener("focusin", () => fn(), { once: true, capture: true });
  }
}

export function setPage(page, push = true, { isInitial = false } = {}) {
  // Unknown page ids (bad deep links) fall back to home instead of a blank screen
  if (!byId(page) || !document.getElementById(page).classList.contains("page")) {
    page = "home";
  }
  // Admin is owner-only; block before touching navigation state
  if (page === "admin" && !isAdmin()) {
    showToast("Admin access required.", "error");
    page = "home";
  }
  if (push) {
    const cleanUrl = page === "home" ? "/" : `/${page}`;
    history.pushState({ page }, "", cleanUrl);
  }

  // Clear active subnetting challenge timer unconditionally
  if (state.subnet) {
    clearInterval(state.subnet.timerRef);
    state.subnet.timerRef = null;
  }

  // When navigating away from engine with an unfinished session, pause timer and persist
  // so the user can resume from Home ("Resume quiz?") or after reload without losing progress.
  if (page !== "engine" && state.session && !state.session.submitted) {
    stopSessionTimer();
    persistSession();
  }

  // Bind/unbind keydown listener dynamically to prevent performance degradation on other pages
  document.removeEventListener("keydown", handleEngineKeyDown);
  if (page === "engine") {
    document.addEventListener("keydown", handleEngineKeyDown);
  }

  const prevActivePage = document.body.dataset.activePage;
  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  const targetPage = byId(page);
  if (targetPage) targetPage.classList.add("active");
  document.body.dataset.activePage = page;
  document.body.classList.remove("modal-open");
  document.body.classList.remove("mobile-labs-kbd-open");
  if (page !== "engine") {
    document.body.classList.remove("engine-results-view");
    if (prevActivePage === "engine") {
      document.querySelectorAll("#toastContainer .toast.toast-ok, #toastContainer .toast.toast-info").forEach((t) => t.remove());
    }
  }
  document.querySelector("header.topbar")?.classList.remove("mobile-header-hidden");
  _routeCleanupCallbacks.forEach((fn) => {
    try { fn(page); } catch {}
  });
  if (page !== "engine" && typeof window.cancelExplanationScroll === "function") {
    window.cancelExplanationScroll();
  }
  if (["guide", "labs", "subnet", "videos"].includes(page)) {
    try {
      localStorage.setItem("netops_last_workspace", JSON.stringify({ page, ts: Date.now() }));
    } catch {}
  }
  closeMobileMoreSheet();
  syncMobileBottomNav(page);
  if (page !== "engine") {
    closeExamNavigator(false);
  } else if (!state.session) {
    // U12: Render clear empty state with one primary action when /engine has no active session
    renderEngineEmptyState();
  }

  // Update nav buttons active highlight
  document.querySelectorAll("[data-page]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  if (page === "home") {
    renderResumeQuizBanner();
  }
  if (page === "analytics") {
    renderAnalytics();
    renderAchievements();
  }
  if (page === "guide") ensureStudyGuideInit();
  if (page === "subnet") ensureSubnetInit();
  if (page === "videos") ensureVideosInit();
  if (page === "labs") ensureLabsInit();
  if (page === "pricing") renderPricingPage();
  if (page === "account") renderAccountPage();
  if (page === "admin") renderAdminDashboard();

  applyRouteMeta(page);
  focusMainForRoute(isInitial, (ROUTE_META[page] || ROUTE_META.home).title);
  window.scrollTo(0, 0);
}

function restoreSession() {
  const saved = getSavedUnfinishedSession();
  if (!saved || saved.submitted) return false;
  try {
    state.session = saved;
    renderResumeQuizBanner();

    const initialPage = getRouteFromLocation();
    const shouldAutoOpenEngine = initialPage === "engine" || (initialPage === "home" && Boolean(sessionStorage.getItem("ccna_session")));

    if (shouldAutoOpenEngine) {
      const modeTitleEl = byId("modeTitle");
      if (modeTitleEl) modeTitleEl.textContent = saved.title || "Practice Session";
      const modeDescEl = byId("modeDesc");
      if (modeDescEl) modeDescEl.textContent = saved.desc || "";

      byId("timer")?.classList.remove("hidden");
      setPage("engine", false, { isInitial: true });
      byId("reviewArea")?.classList.add("hidden");
      byId("resultArea")?.classList.add("hidden");
      byId("questionArea")?.classList.remove("hidden");
      const examFooter = byId("examFooter") || document.querySelector(".exam-footer");
      if (examFooter) examFooter.style.display = "flex";
      startSessionTimer();
      renderNavigator();
      renderQuestion();
      return true;
    }
  } catch (e) {
    console.error("Failed to restore session:", e);
  }
  return false;
}

// U12: Render clear empty state with one primary action when #engine opens without an active session
function renderEngineEmptyState() {
  const qa = byId("questionArea");
  if (!qa || state.session) return;
  qa.classList.remove("hidden");
  byId("reviewArea")?.classList.add("hidden");
  byId("resultArea")?.classList.add("hidden");
  qa.innerHTML = `
    <div id="engineEmptyState" class="card engine-empty-state" role="region" aria-label="No active practice session">
      <h2>No Active Practice Session</h2>
      <p>Start a quick 10-question Section Quiz or configure a full 120-question CCNA exam simulation.</p>
      <button type="button" id="btnEngineEmptyStart" class="btn btn-primary">Start 10-Question Practice →</button>
    </div>
  `;
  byId("btnEngineEmptyStart")?.addEventListener("click", () => {
    playNetSound("click");
    startSession("study");
  });
}

function syncMobileBottomNav(page, overrideTab = null) {
  let activeTab = overrideTab;
  if (!activeTab) {
    if (page === "home") activeTab = "dashboard";
    else if (page === "guide") activeTab = "study";
    else if (page === "engine") activeTab = "practice";
    else if (page === "labs") activeTab = "labs";
    else activeTab = "more";
  }
  document.querySelectorAll("#mobileBottomNav [data-mobile-nav]").forEach((btn) => {
    const isMatch = btn.dataset.mobileNav === activeTab;
    btn.classList.toggle("active", isMatch);
    if (isMatch) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  });
}

function openMobileMoreSheet() {
  const sheet = byId("mobileMoreSheet");
  const backdrop = byId("mobileMoreBackdrop");
  const moreBtn = document.querySelector('#mobileBottomNav [data-mobile-nav="more"]');
  const adminBtn = document.querySelector('#mobileMoreSheet [data-more-action="admin"]');
  if (adminBtn) adminBtn.classList.toggle("admin-visible", isAdmin());
  if (sheet) {
    sheet.classList.remove("hidden");
    sheet.classList.add("active");
    sheet.setAttribute("aria-hidden", "false");
    activateModalFocus(sheet, byId("btnCloseMobileMore"), () => closeMobileMoreSheet(true));
  }
  if (backdrop) {
    backdrop.classList.remove("hidden");
    backdrop.classList.add("active");
  }
  if (moreBtn) moreBtn.setAttribute("aria-expanded", "true");
  document.body.classList.add("more-sheet-open");
}

function closeMobileMoreSheet(restoreFocus = false) {
  const sheet = byId("mobileMoreSheet");
  const backdrop = byId("mobileMoreBackdrop");
  const moreBtn = document.querySelector('#mobileBottomNav [data-mobile-nav="more"]');
  if (sheet) {
    sheet.classList.remove("active");
    sheet.classList.add("hidden");
    sheet.setAttribute("aria-hidden", "true");
    deactivateModalFocus(sheet, restoreFocus, moreBtn);
  }
  if (backdrop) {
    backdrop.classList.remove("active");
    backdrop.classList.add("hidden");
  }
  if (moreBtn) {
    moreBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus) moreBtn.focus();
  }
  document.body.classList.remove("more-sheet-open");
}

function navSetup() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-page]");
    if (btn) {
      setPage(btn.dataset.page);
    }
  });
}

function updateMuteButton() {
  const btn = byId("btnMuteToggle");
  if (btn) {
    btn.innerHTML = state.muted ? LUCIDE_VOL_OFF : LUCIDE_VOL_ON;
    const label = state.muted ? "Unmute sound effects" : "Mute sound effects";
    btn.setAttribute("title", label);
    btn.setAttribute("aria-label", label);
    btn.setAttribute("aria-pressed", state.muted ? "true" : "false");
  }
}

function syncExamBriefDomains() {
  const sel = byId("examBlueprintVersion");
  const ver = sel?.value || "v2";
  const titleEl = byId("examBriefDomainsTitle");
  const gridEl = byId("examBriefDomainsGrid");
  if (!gridEl) return;
  if (ver === "v2") {
    if (titleEl) titleEl.textContent = "Official CCNA 200-301 v2.0 Five-Domain Weighting (Feb 3, 2027)";
    gridEl.innerHTML = `
      <div><span>1.0 Network Infrastructure &amp; Connectivity</span><strong>25%</strong></div>
      <div><span>2.0 Switching &amp; Network Access</span><strong>25%</strong></div>
      <div><span>3.0 IP Routing (OSPFv2/v3 &amp; FHRP)</span><strong>20%</strong></div>
      <div><span>4.0 Network Services &amp; Security</span><strong>20%</strong></div>
      <div><span>5.0 AI, Network Operations &amp; Management</span><strong>10%</strong></div>
    `;
  } else {
    if (titleEl) titleEl.textContent = "Legacy CCNA 200-301 v1.1 Six-Domain Weighting (Retiring Feb 2, 2027)";
    gridEl.innerHTML = `
      <div><span>1.0 Network Fundamentals</span><strong>20%</strong></div>
      <div><span>2.0 Network Access</span><strong>20%</strong></div>
      <div><span>3.0 IP Connectivity</span><strong>25%</strong></div>
      <div><span>4.0 IP Services</span><strong>10%</strong></div>
      <div><span>5.0 Security Fundamentals</span><strong>15%</strong></div>
      <div><span>6.0 Automation &amp; Programmability</span><strong>10%</strong></div>
    `;
  }
}

function openExamBriefingModal() {
  const modal = byId("examBriefModal");
  if (!modal) {
    startSession("exam");
    return;
  }
  syncExamBriefDomains();
  document.body.classList.add("modal-open");
  modal.classList.remove("hidden");
  activateModalFocus(modal, byId("btnConfirmStartExam"), closeExamBriefingModal);
}

function closeExamBriefingModal(restoreFocus = true) {
  const modal = byId("examBriefModal");
  if (modal) {
    modal.classList.add("hidden");
    deactivateModalFocus(modal, restoreFocus, byId("startExam"));
  }
  document.body.classList.remove("modal-open");
}

function updateSectionQuizSummary() {
  const summaryEl = byId("sectionQuizSummary");
  const toggleBtn = byId("btnSelectAllDomains");
  const dur = byId("quizDuration")?.value || "10";
  const cnt = byId("quizCount")?.value || "10";
  const diff = byId("quizDifficulty")?.value || "all";
  const pool = byId("quizFocusPool")?.value || "all";
  const allBoxes = [...document.querySelectorAll("#domainChecks .qdomain")];
  // U10: Mirror checked state onto label.is-checked for browsers without CSS :has()
  allBoxes.forEach((cb) => {
    const lbl = cb.closest("label");
    if (lbl) lbl.classList.toggle("is-checked", Boolean(cb.checked));
  });
  const checkedCount = allBoxes.filter((el) => el.checked).length;

  const extras = [];
  if (diff !== "all") extras.push(diff);
  if (pool === "v2new") extras.push("v2.0 New");
  else if (pool === "exhibits") extras.push("Exhibits");
  else if (pool === "unseen") extras.push("Unseen");
  const extraSuffix = extras.length ? ` · ${extras.join(" · ")}` : "";

  if (summaryEl) {
    summaryEl.textContent = checkedCount > 0
      ? `${cnt} Qs · ${dur} mins · ${checkedCount} ${checkedCount === 1 ? "domain" : "domains"}${extraSuffix}`
      : `${cnt} Qs · ${dur} mins · Select >= 1 domain`;
    summaryEl.classList.toggle("is-empty", checkedCount === 0);
  }
  if (toggleBtn && allBoxes.length > 0) {
    toggleBtn.textContent = checkedCount === allBoxes.length ? "Reset Default" : "Select All";
  }
}

function wireEvents() {
  byId("startStudy").addEventListener("click", () => startSession("study"));
  byId("startQuiz").addEventListener("click", () => startSession("quiz"));
  byId("startSmartQuiz").addEventListener("click", () => startSession("smart"));
  byId("startExam").addEventListener("click", openExamBriefingModal);

  byId("btnConfirmStartExam")?.addEventListener("click", () => {
    closeExamBriefingModal();
    startSession("exam");
  });
  byId("btnCancelExamBrief")?.addEventListener("click", closeExamBriefingModal);
  byId("btnCloseExamBrief")?.addEventListener("click", closeExamBriefingModal);
  byId("examBriefModal")?.addEventListener("click", (e) => {
    if (e.target.id === "examBriefModal") closeExamBriefingModal();
  });

  byId("examBlueprintVersion")?.addEventListener("change", syncExamBriefDomains);
  byId("quizDuration")?.addEventListener("change", updateSectionQuizSummary);
  byId("quizCount")?.addEventListener("change", updateSectionQuizSummary);
  byId("quizDifficulty")?.addEventListener("change", updateSectionQuizSummary);
  byId("quizFocusPool")?.addEventListener("change", updateSectionQuizSummary);
  byId("domainChecks")?.addEventListener("change", updateSectionQuizSummary);
  byId("btnSelectAllDomains")?.addEventListener("click", () => {
    const boxes = [...document.querySelectorAll("#domainChecks .qdomain")];
    const allChecked = boxes.length > 0 && boxes.every((b) => b.checked);
    boxes.forEach((b, idx) => {
      b.checked = allChecked ? idx === 0 : true;
    });
    updateSectionQuizSummary();
  });
  updateSectionQuizSummary();

  const btnLaunchStudy = byId("btnLaunchStudy");
  const btnLaunchExam = byId("btnLaunchExam");
  const btnLaunchLabs = byId("btnLaunchLabs");

  if (btnLaunchStudy) {
    btnLaunchStudy.addEventListener("click", () => {
      if (state.session && !state.session.submitted) {
        resumeSavedSession();
      } else {
        setPage("engine");
        startSession("study");
      }
    });
  }
  if (btnLaunchExam) {
    btnLaunchExam.addEventListener("click", openExamBriefingModal);
  }
  if (btnLaunchLabs) {
    btnLaunchLabs.addEventListener("click", () => {
      setPage("labs");
    });
  }

  const btnExplore = byId("btnExplorePlatform");
  if (btnExplore) {
    btnExplore.addEventListener("click", (e) => {
      e.preventDefault();
      byId("explorePlatform")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const btnFooterStudy = byId("btnFooterStartStudy");
  if (btnFooterStudy) {
    btnFooterStudy.addEventListener("click", () => {
      if (state.session && !state.session.submitted) {
        resumeSavedSession();
      } else {
        setPage("engine");
        startSession("study");
      }
    });
  }

  const btnMute = byId("btnMuteToggle");
  if (btnMute) {
    btnMute.addEventListener("click", () => {
      state.muted = !state.muted;
      safeSetStorage(localStorage, "ccna_muted", state.muted);
      updateMuteButton();
      playNetSound("click");
    });
  }

  const btnTheme = byId("btnThemeToggle");
  if (btnTheme) {
    btnTheme.addEventListener("click", () => {
      toggleTheme();
    });
  }

  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSchemeChange = (e) => {
      if (!localStorage.getItem(THEME_STORAGE_KEY)) {
        applyTheme(e.matches ? "light" : "dark", false);
      }
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onSchemeChange);
    }
  }

  // Analytics Export / Import Progress controls (Home + Analytics page)
  ["btnExportProgress", "btnHomeExportProgress"].forEach((id) => {
    const btn = byId(id);
    if (btn) {
      btn.addEventListener("click", () => {
        playNetSound("click");
        exportAnalyticsProgress();
      });
    }
  });

  const importInput = byId("importProgressInput");
  ["btnImportProgress", "btnHomeImportProgress"].forEach((id) => {
    const btn = byId(id);
    if (btn && importInput) {
      btn.addEventListener("click", () => {
        playNetSound("click");
        importInput.value = "";
        importInput.click();
      });
    }
  });

  if (importInput) {
    importInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        await importAnalyticsFromFile(file);
      }
      importInput.value = "";
    });
  }

  const openReviewBtn = byId("openReview");
  if (openReviewBtn) openReviewBtn.addEventListener("click", openReview);

  const toggleMarkBtn = byId("toggleMark");
  if (toggleMarkBtn) toggleMarkBtn.addEventListener("click", markCurrent);

  const exitBtn = byId("exitSession");
  if (exitBtn) {
    exitBtn.addEventListener("click", () => {
      if (state.session && !state.session.submitted) {
        stopSessionTimer();
        persistSession();
      }
      setPage("home");
    });
  }

  const prevQBtn = byId("prevQ");
  if (prevQBtn) prevQBtn.addEventListener("click", prevQuestion);

  const nextQBtn = byId("nextQ");
  if (nextQBtn) nextQBtn.addEventListener("click", nextQuestion);

  const saveNextBtn = byId("saveNext");
  if (saveNextBtn) saveNextBtn.addEventListener("click", saveAndNext);

  const submitSessionBtn = byId("submitSession");
  if (submitSessionBtn) submitSessionBtn.addEventListener("click", () => submitSession(false));

  const btnFullScreen = byId("btnToggleFullScreen");
  if (btnFullScreen) {
    btnFullScreen.addEventListener("click", () => {
      playNetSound("click");
      const shell = document.querySelector(".exam-shell");
      if (!document.fullscreenElement) {
        shell?.requestFullscreen().catch((err) => {
          console.error(`Error attempting to enable full-screen: ${err.message}`);
        });
      } else {
        document.exitFullscreen();
      }
    });
  }

  const btnMissed = byId("startMissedQuiz");
  if (btnMissed) {
    btnMissed.addEventListener("click", () => startSession("missed"));
  }

  const btnToggleShortcuts = byId("btnToggleShortcuts");
  if (btnToggleShortcuts) {
    btnToggleShortcuts.addEventListener("click", () => {
      playNetSound("click");
      setShortcutsEnabled(!areShortcutsEnabled());
    });
  }
  const chkBriefShortcuts = byId("chkBriefEnableShortcuts");
  if (chkBriefShortcuts) {
    chkBriefShortcuts.addEventListener("change", () => {
      playNetSound("click");
      setShortcutsEnabled(Boolean(chkBriefShortcuts.checked));
    });
  }

  const sidebarNav = byId("examNavigator");
  const btnToggleNav = byId("btnToggleSidebar");
  const btnCloseNav = byId("btnCloseSidebar");
  if (sidebarNav) {
    sidebarNav.setAttribute("aria-hidden", "true");
    sidebarNav.inert = true;
  }
  if (sidebarNav && btnToggleNav && btnCloseNav) {
    btnToggleNav.addEventListener("click", () => {
      if (sidebarNav.classList.contains("active")) {
        closeExamNavigator(true);
      } else {
        openExamNavigator();
      }
    });
    btnCloseNav.addEventListener("click", () => {
      closeExamNavigator(true);
    });
  }

  const examNavBackdrop = byId("examNavBackdrop");
  if (examNavBackdrop && sidebarNav) {
    examNavBackdrop.addEventListener("click", () => {
      closeExamNavigator(true);
    });
  }
  const qNavEl = byId("qNav");
  if (qNavEl && sidebarNav) {
    qNavEl.addEventListener("click", (e) => {
      if (e.target.closest("button")) {
        closeExamNavigator(false);
      }
    });
  }

  // U5/U12: Frame-based route scroll helper (replaces 60ms timeouts, cleans up on route change, respects reduced motion)
  let _pendingRouteScrollRaf = 0;
  const cancelPendingRouteScroll = () => {
    if (_pendingRouteScrollRaf) {
      cancelAnimationFrame(_pendingRouteScrollRaf);
      _pendingRouteScrollRaf = 0;
    }
  };
  registerRouteCleanup(cancelPendingRouteScroll);
  const scrollTargetNextFrame = (id, block = "start") => {
    cancelPendingRouteScroll();
    _pendingRouteScrollRaf = requestAnimationFrame(() => {
      _pendingRouteScrollRaf = requestAnimationFrame(() => {
        _pendingRouteScrollRaf = 0;
        byId(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block });
      });
    });
  };
  const scrollToTopSafe = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  // Mobile 5-Tab Bottom Navigation & More Bottom Sheet
  document.querySelectorAll("#mobileBottomNav [data-mobile-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      playNetSound("click");
      const target = btn.dataset.mobileNav;
      if (target === "dashboard") {
        closeMobileMoreSheet(false);
        setPage("home");
        scrollToTopSafe();
      } else if (target === "study") {
        closeMobileMoreSheet(false);
        if (document.body.dataset.activePage === "guide") {
          scrollToTopSafe();
        } else {
          setPage("guide");
        }
      } else if (target === "practice") {
        closeMobileMoreSheet(false);
        if (state.session && !state.session.submitted) {
          resumeSavedSession();
        } else {
          setPage("home");
          syncMobileBottomNav("home", "practice");
          scrollTargetNextFrame("practiceModulesHeading", "start");
        }
      } else if (target === "labs") {
        closeMobileMoreSheet(false);
        if (document.body.dataset.activePage === "labs") {
          scrollToTopSafe();
        } else {
          setPage("labs");
        }
      } else if (target === "more") {
        const sheet = byId("mobileMoreSheet");
        if (sheet && sheet.classList.contains("active")) {
          closeMobileMoreSheet(true);
        } else {
          openMobileMoreSheet();
        }
      }
    });
  });

  byId("btnCloseMobileMore")?.addEventListener("click", () => {
    playNetSound("click");
    closeMobileMoreSheet(true);
  });
  byId("mobileMoreBackdrop")?.addEventListener("click", () => {
    closeMobileMoreSheet(true);
  });

  document.querySelectorAll("#mobileMoreSheet [data-more-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      playNetSound("click");
      const action = btn.dataset.moreAction;
      closeMobileMoreSheet(false);
      if (action === "search") {
        toggleOrOpenCommandPalette();
      } else if (action === "install") {
        triggerPwaInstallPrompt();
      } else if (action === "simulator") {
        setPage("home");
        scrollTargetNextFrame("simulatorHeading", "start");
      } else if (action === "flashcards") {
        setPage("home");
        scrollTargetNextFrame("flashcardBox", "center");
      } else if (action === "subnet") {
        setPage("subnet");
      } else if (action === "vlsm") {
        setPage("subnet");
        scrollTargetNextFrame("vlsmCalcCard", "start");
      } else if (action === "analytics") {
        setPage("analytics");
      } else if (action === "planner") {
        setPage("analytics");
        scrollTargetNextFrame("studyPlannerHeading", "start");
      } else if (action === "videos") {
        setPage("videos");
      } else if (action === "support") {
        setPage("support");
      } else if (action === "account") {
        setPage("account");
      } else if (action === "admin") {
        setPage("admin");
      }
    });
  });

  // Topology Fit View / Pan 1.5x Toolbar
  const btnTopoZoomFit = byId("btnTopoZoomFit");
  const btnTopoZoomPan = byId("btnTopoZoomPan");
  const topoMainEl = document.querySelector(".topology-main");
  if (btnTopoZoomFit && btnTopoZoomPan && topoMainEl) {
    btnTopoZoomFit.addEventListener("click", () => {
      playNetSound("click");
      topoMainEl.classList.remove("pan-zoom-mode");
      topoMainEl.scrollLeft = 0;
      topoMainEl.scrollTop = 0;
      btnTopoZoomFit.classList.add("active");
      btnTopoZoomPan.classList.remove("active");
    });
    btnTopoZoomPan.addEventListener("click", () => {
      playNetSound("click");
      topoMainEl.classList.add("pan-zoom-mode");
      btnTopoZoomPan.classList.add("active");
      btnTopoZoomFit.classList.remove("active");
    });
  }

  // Virtual Lab Mobile Soft-Keyboard Handler (U2) — manual CLI & Hint controls live in labs-ui.js
  const labManualInput = byId("labManualCliInput");

  // U2: Labs mobile soft-keyboard handling — hide #mobileBottomNav while open, keep prompt + >=3 output lines visible, clean up on route change
  if (labManualInput) {
    let _vvBound = false;
    const syncLabsKeyboardState = () => {
      const onLabsMobile = isMobileViewport() && document.body.dataset.activePage === "labs";
      if (!onLabsMobile) {
        document.body.classList.remove("mobile-labs-kbd-open");
        return;
      }
      const focused = document.activeElement === labManualInput;
      const vvShrunk = Boolean(window.visualViewport && window.visualViewport.height < window.innerHeight * 0.8);
      const kbdOpen = focused || vvShrunk;
      document.body.classList.toggle("mobile-labs-kbd-open", kbdOpen);
      if (focused) {
        const promptEl = byId("labCliPrompt");
        if (promptEl) {
          promptEl.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        }
      }
    };

    const bindLabsVV = () => {
      if (_vvBound || !window.visualViewport) return;
      window.visualViewport.addEventListener("resize", syncLabsKeyboardState);
      _vvBound = true;
    };
    const unbindLabsVV = () => {
      if (!_vvBound || !window.visualViewport) return;
      window.visualViewport.removeEventListener("resize", syncLabsKeyboardState);
      _vvBound = false;
    };

    const onLabInputActivate = () => {
      if (!isMobileViewport()) return;
      bindLabsVV();
      syncLabsKeyboardState();
    };
    labManualInput.addEventListener("focus", onLabInputActivate);
    labManualInput.addEventListener("click", onLabInputActivate);
    labManualInput.addEventListener("blur", () => {
      // Allow brief deferral so quick-key / autocomplete focus retention doesn't flicker nav
      requestAnimationFrame(() => {
        if (document.activeElement !== labManualInput) {
          document.body.classList.remove("mobile-labs-kbd-open");
        }
      });
    });

    registerRouteCleanup((nextPage) => {
      if (nextPage === "labs" && isMobileViewport()) {
        bindLabsVV();
      } else {
        unbindLabsVV();
        document.body.classList.remove("mobile-labs-kbd-open");
      }
    });
  }

  const btnReset = byId("btnResetProgress");
  if (btnReset) {
    btnReset.addEventListener("click", () => {
      if (confirm("Are you sure you want to reset all your progress statistics? A local recovery backup will be created before resetting.")) {
        const key = state.user ? `${STORE}_${state.user.uid}` : STORE;
        safeSetStorage(localStorage, `${key}_pre_reset_backup`, JSON.stringify({ at: new Date().toISOString(), analytics: state.analytics }));
        clearSavedSessionStorage();
        if (state.session) {
          stopSessionTimer();
          state.session = null;
        }
        state.analytics = createDefaultAnalytics();
        saveAnalytics(true);
        renderHome();
        renderAnalytics();
        renderAchievements();
        window.renderVideos();
        showToast("Progress statistics reset. (Call undoResetProgress() in console or restore backup if needed)", "info", 5000);
      }
    });
  }
  window.undoResetProgress = function () {
    const key = state.user ? `${STORE}_${state.user.uid}` : STORE;
    const raw = localStorage.getItem(`${key}_pre_reset_backup`);
    if (!raw) {
      showToast("No pre-reset backup found.", "warn");
      return false;
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.analytics) {
        state.analytics = parsed.analytics;
        saveAnalytics(true);
        renderHome();
        renderAnalytics();
        renderAchievements();
        window.renderVideos();
        showToast("Progress statistics restored from backup!", "ok", 4000);
        return true;
      }
    } catch (e) {
      console.error("Failed to restore pre-reset backup:", e);
    }
    return false;
  };

  const onboarding = byId("onboardingModal");
  const dismissBtn = byId("btnOnboardingDismiss");
  if (onboarding && dismissBtn) {
    onboarding.classList.add("hidden");
    const closeOnboarding = (restoreFocus = true) => {
      playNetSound("success");
      onboarding.classList.add("hidden");
      document.body.classList.remove("modal-open");
      safeSetStorage(localStorage, "ccna_onboarded", "true");
      deactivateModalFocus(onboarding, restoreFocus);
    };
    window.openOnboardingModal = () => {
      document.body.classList.add("modal-open");
      onboarding.classList.remove("hidden");
      activateModalFocus(onboarding, dismissBtn, closeOnboarding);
    };
    dismissBtn.addEventListener("click", () => closeOnboarding(true));
    onboarding.addEventListener("click", (e) => {
      if (e.target === onboarding) closeOnboarding(true);
    });
  }

  window.startDomainDrill = function (domainName) {
    playNetSound("click");
    const checks = document.querySelectorAll("#domainChecks .qdomain");
    if (checks.length > 0 && domainName) {
      let matched = false;
      checks.forEach((cb) => {
        if (cb.value === domainName) {
          cb.checked = true;
          matched = true;
        } else {
          cb.checked = false;
        }
      });
      if (!matched) {
        checks[0].checked = true;
      }
      startSession("quiz");
    } else {
      startSession("study");
    }
  };

  const btnGeneratePlan = byId("btnGeneratePlan");
  if (btnGeneratePlan) {
    btnGeneratePlan.addEventListener("click", () => {
      playNetSound("click");
      const targetDateStr = byId("studyExamDate").value;
      const dailyHours = Number(byId("studyDailyHours").value);
      const outBox = byId("studyPlanOutput");
      if (!outBox) return;

      if (!targetDateStr) {
        showToast("Please select a target exam date.", "warn");
        return;
      }

      const parts = targetDateStr.split("-").map(Number);
      const targetDate = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(targetDateStr);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const diffTime = targetDate.getTime() - today.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= 0) {
        showToast("Target exam date must be in the future!", "warn");
        return;
      }

      const totalStudyVolume = 120;
      const currentXP = state.analytics.xp || 0;
      const progressXPFactor = Math.min(0.9, currentXP / 5000);
      const remainingHours = Math.max(10, Math.round(totalStudyVolume * (1 - progressXPFactor)));
      const requiredHoursPerDay = remainingHours / diffDays;

      outBox.style.display = "block";

      let planHtml = `
        <h3 class="study-plan-title">Generated Study Route</h3>
        <div class="study-plan-meta">
          <span>Days Remaining: ${diffDays}</span>
          <span>Estimated Hours Needed: ${remainingHours}h</span>
        </div>
        <p class="study-plan-disclaimer">Note: Study hours and practice volume are illustrative planning estimates derived from your logged XP, not a fixed Cisco guarantee.</p>
      `;

      if (dailyHours < requiredHoursPerDay) {
        planHtml += `
          <div class="study-plan-alert is-warn">
            <strong>Schedule Alert:</strong> Your target of ${dailyHours} hours/day is insufficient to cover the remaining ${remainingHours} hours. Increase daily target to <strong>${requiredHoursPerDay.toFixed(1)}</strong> hours or push back exam date.
          </div>
        `;
      } else {
        planHtml += `
          <div class="study-plan-alert is-ok">
            <strong>Target Achievable:</strong> You are on track. A study pace of ${dailyHours} hours/day exceeds the required ${requiredHoursPerDay.toFixed(1)} hours/day.
          </div>
        `;
      }

      const weakDomains = state.weakDomains || [];
      planHtml += `
        <div class="study-plan-metrics">
          <strong>Target Practice Metrics:</strong><br />
          • Solve at least <strong>${Math.max(5, Math.round(15 / dailyHours))}</strong> questions per day.<br />
          • Practice 1 CLI lab configuration twice a week.
        </div>
      `;

      if (weakDomains.length > 0) {
        planHtml += `
          <div class="study-plan-rec">
            <strong>Domain Focus Recommendations:</strong> Use Spaced Repetition or Smart Adaptive practice filters focusing on your weakest domains:
            <span class="study-plan-weak">${safeHTML(weakDomains.join(", "))}</span>.
          </div>
        `;
      }

      outBox.innerHTML = planHtml;
      safeSetStorage(localStorage, "ccna_study_plan", JSON.stringify({ targetDateStr, dailyHours }));
    });
  }
}

document.addEventListener("click", (e) => {
  const videoBtn = e.target.closest(".btn-video-watch");
  if (videoBtn) {
    const yid = videoBtn.dataset.youtubeId;
    const title = videoBtn.dataset.videoTitle;
    const vidId = Number(videoBtn.dataset.videoId);
    loadVideosUiModule().then((mod) => mod?.playVideo(yid, title, vidId)).catch(() => {});
  }
});

// ─── Phase 3: Dynamically sync --header-height from actual rendered header ───
// Uses ResizeObserver so the variable stays accurate if font sizes change
let _lastHeaderHeight = 0;
let _headerResizeObserver = null;

function syncHeaderHeight() {
  if (!isMobileViewport()) return; // desktop untouched
  const header = document.querySelector(".exam-header");
  if (!header) return;
  const h = Math.ceil(header.getBoundingClientRect().height);
  if (h > 0 && h !== _lastHeaderHeight) {
    _lastHeaderHeight = h;
    document.documentElement.style.setProperty("--header-height", `${h}px`);
  }
}

function watchHeaderHeight() {
  const header = document.querySelector(".exam-header");
  if (!header) return;
  if (_headerResizeObserver) _headerResizeObserver.disconnect();
  _headerResizeObserver = new ResizeObserver(() => syncHeaderHeight());
  _headerResizeObserver.observe(header);
  syncHeaderHeight(); // initial sync
}

// ─── Phase 2: IntersectionObserver scroll-collapse header ────────────────────
// Adds .collapsed to .exam-header once user scrolls past a sentinel div placed
// at the very top of #questionArea content. Smooth transition via CSS.
let _scrollCollapseObserver = null;

function setupScrollCollapseHeader() {
  if (!isMobileViewport()) return; // desktop untouched

  // Clean up previous observer if navigating between questions
  if (_scrollCollapseObserver) {
    _scrollCollapseObserver.disconnect();
    _scrollCollapseObserver = null;
  }

  const questionArea = byId("questionArea");
  const examHeader = document.querySelector(".exam-header");
  if (!questionArea || !examHeader) return;

  // Remove any stale sentinel
  const stale = questionArea.querySelector(".scroll-sentinel");
  if (stale) stale.remove();

  // Re-expand header when navigating to a new question (scroll reset)
  examHeader.classList.remove("collapsed");
  syncHeaderHeight();

  // Inject sentinel as first child of questionArea
  const sentinel = document.createElement("div");
  sentinel.className = "scroll-sentinel";
  sentinel.setAttribute("aria-hidden", "true");
  sentinel.style.cssText = "position:absolute;top:0;left:0;width:1px;height:1px;pointer-events:none;";
  questionArea.insertBefore(sentinel, questionArea.firstChild);

  // Observe: when sentinel leaves viewport top, collapse header; when re-enters, expand
  _scrollCollapseObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const shouldCollapse = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        examHeader.classList.toggle("collapsed", shouldCollapse);
        // Update --header-height immediately after collapse/expand
        requestAnimationFrame(syncHeaderHeight);
      });
    },
    {
      root: questionArea,
      rootMargin: "0px",
      threshold: 0,
    }
  );
  _scrollCollapseObserver.observe(sentinel);
}

function renderPricingPage() {
  const freePlanCta = byId("pricingFreeCtaText");
  if (freePlanCta) freePlanCta.textContent = "Active — 100% Free";
}

window.renderPricingPage = renderPricingPage;

function prefetchRouteModule(page) {
  if (page === "labs") loadLabsUiModule();
  else if (page === "subnet") loadSubnetModule();
  else if (page === "videos") loadVideosUiModule();
  else if (page === "guide" && !_guideUiPromise) {
    _guideUiPromise = import("./guide-ui.js?v=84");
  }
}

function setupIntentRoutePrefetch() {
  const onIntent = (e) => {
    const target = e.target instanceof Element ? e.target.closest("[data-page], [data-mobile-nav], [data-more-action]") : null;
    if (!target) return;
    const raw = target.dataset.page || target.dataset.mobileNav || target.dataset.moreAction || "";
    const pageMap = { study: "guide", labs: "labs", subnet: "subnet", vlsm: "subnet", flashcards: "subnet", videos: "videos", guide: "guide" };
    const mapped = pageMap[raw] || raw;
    if (mapped) prefetchRouteModule(mapped);
  };
  document.addEventListener("pointerenter", onIntent, { capture: true, passive: true });
  document.addEventListener("touchstart", onIntent, { capture: true, passive: true });
}

function openShortcutHudModal() {
  const modal = byId("shortcutHudModal");
  if (!modal) return;
  document.body.classList.add("modal-open");
  modal.classList.remove("hidden");
  activateModalFocus(modal, byId("btnCloseShortcutHud"), closeShortcutHudModal);
}

function closeShortcutHudModal(restoreFocus = true) {
  const modal = byId("shortcutHudModal");
  if (!modal) return;
  modal.classList.add("hidden");
  document.body.classList.remove("modal-open");
  deactivateModalFocus(modal, restoreFocus);
}

function init() {
  document.body.classList.add("is-initial-boot");
  requestAnimationFrame(() => document.body.classList.remove("is-initial-boot"));
  applyTheme(getEffectiveTheme(), false);
  state.analytics = loadAnalytics();
  navSetup();
  renderDomainChecks();
  renderHome();
  wireEvents();
  setupAuth();

  // Admin buttons stay hidden until the signed-in user is confirmed as owner
  checkAdminStatus();
  authReady.then(() => checkAdminStatus());
  
  updateMuteButton();
  updateThemeButton();
  syncShortcutControls();

  // Restore active quiz session if user refreshed mid-exam
  const sessionRestored = restoreSession();
  if (!sessionRestored) {
    const initialPage = getRouteFromLocation();
    if (initialPage === "admin") {
      authReady.then(() => setPage("admin", false, { isInitial: true }));
    } else if (initialPage && initialPage !== "home") {
      if (initialPage === "engine") ensureBankAsync().catch(() => {});
      setPage(initialPage, false, { isInitial: true });
    } else {
      applyRouteMeta("home");
    }
  }

  // Defer lightweight home helpers until idle after paint; full heavy modules init lazily per route / viewport intersection
  const initNonCritical = () => {
    ensureBankAsync().catch(() => {});
    setupCanvasConstellation();
    watchHeaderHeight();
    setupBelowFoldHomeHydration();
    setupIntentRoutePrefetch();
    wireStudyCoachEvents({
      setPage,
      startSession,
      resumeSavedSession,
      startDomainDrill: window.startDomainDrill,
      startBookmarkSession: window.startBookmarkSession,
      startV2DrillSession: window.startV2DrillSession,
      ensureLabsInit
    });
    byId("btnCloseShortcutHud")?.addEventListener("click", () => closeShortcutHudModal(true));
    byId("shortcutHudModal")?.addEventListener("click", (e) => {
      if (e.target === byId("shortcutHudModal")) closeShortcutHudModal(true);
    });
    setupSupportDesk();
    setupCreatorSupport({ setPage, prefersReducedMotion });
    setupCommandPaletteTrigger();
    setupDailyAndShareActions();
    setupMobileErgonomics({
      setPage,
      closeMobileMoreSheet,
      toggleOrOpenCommandPalette,
      registerRouteCleanup,
      isMobileViewport,
      prefersReducedMotion
    });
  };

  if ('requestIdleCallback' in window) {
    requestIdleCallback(initNonCritical);
  } else {
    setTimeout(initNonCritical, 50);
  }

  // Re-sync header height on orientation/resize
  window.addEventListener("resize", syncHeaderHeight, { passive: true });
  
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      persistSession();
    }
  });

  window.addEventListener("beforeunload", () => {
    if (state.session && !state.session.submitted) {
      persistSession();
    }
  });

  window.addEventListener("popstate", (e) => {
    if (state.session && !state.session.submitted) {
      stopSessionTimer();
      persistSession();
    }
    const page = (e.state && e.state.page) ? e.state.page : getRouteFromLocation();
    setPage(page, false);
  });
}


let _cmdPalettePromise = null;
async function toggleOrOpenCommandPalette() {
  // Preserve locked real-exam integrity
  if (document.body.dataset.activePage === "engine" && state.session?.mode === "exam" && !state.session?.submitted) {
    showToast("Quick Search is locked during a timed Certification Exam.", "warn", 2800);
    return;
  }
  if (!_cmdPalettePromise) {
    _cmdPalettePromise = import("./command-palette.js?v=84").then((mod) => {
      mod.registerCommandPaletteHandlers({
        setPage,
        startSession,
        startDailyChallenge: () => startSession("daily"),
        openLab: async (labId) => {
          const mod = await ensureLabsInit();
          mod?.loadLab(labId);
        },
        playVideo: async (yid, title, vidId) => {
          const mod = await ensureVideosInit();
          mod?.playVideo(yid, title, vidId);
        },
        openGuideChapter: async (chapterId) => {
          await ensureStudyGuideInit();
          if (typeof window.openGuideChapter === "function") {
            window.openGuideChapter(chapterId);
          }
        },
        openGuideTabWithSearch: async (tab, query) => {
          await ensureStudyGuideInit();
          if (typeof window.openGuideTabWithSearch === "function") {
            window.openGuideTabWithSearch(tab, query);
          }
        }
      });
      return mod;
    });
  }
  try {
    const mod = await _cmdPalettePromise;
    if (mod.isCommandPaletteOpen()) {
      mod.closeCommandPalette(true);
    } else {
      await mod.openCommandPalette();
    }
  } catch (err) {
    console.warn("Command palette failed to load:", err);
  }
}

function setupCommandPaletteTrigger() {
  byId("btnOpenCmdPaletteHome")?.addEventListener("click", () => toggleOrOpenCommandPalette());
  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
    const inEditable = tag === "input" || tag === "textarea" || tag === "select" || Boolean(e.target?.isContentEditable);

    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k") {
      e.preventDefault();
      toggleOrOpenCommandPalette();
      return;
    }

    // '/' quick search shortcut on desktop & hardware keyboards
    if (!inEditable && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === "/") {
      const videoOpen = !byId("videoModal")?.classList.contains("hidden");
      if (!videoOpen) {
        e.preventDefault();
        toggleOrOpenCommandPalette();
      }
      return;
    }

    // Video lesson modal keyboard controls (ArrowLeft / ArrowRight / W)
    const videoModal = byId("videoModal");
    if (videoModal && !videoModal.classList.contains("hidden") && !inEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        byId("btnPrevVideoModal")?.click();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        byId("btnNextVideoModal")?.click();
      } else if (String(e.key).toLowerCase() === "w") {
        e.preventDefault();
        byId("btnToggleWatchedModal")?.click();
      }
      return;
    }

    // ? key opens Keyboard Shortcuts HUD (outside editable inputs)
    if (e.key === "?" && !inEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const hud = byId("shortcutHudModal");
      if (hud && !hud.classList.contains("hidden")) closeShortcutHudModal(true);
      else openShortcutHudModal();
      return;
    }

    // Study Guide desktop keyboard chapter navigation (outside inputs & flashcards)
    const inFlashcard = e.target instanceof Element && Boolean(e.target.closest(".guide-flashcard-stage, .guide-flashcard-deck"));
    if (
      document.body.dataset.activePage === "guide" &&
      !inEditable &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !inFlashcard
    ) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        byId("btnPrevCh")?.click();
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        byId("btnNextCh")?.click();
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      }
    }
  });

  // Safe Service Worker update handler: never abruptly reload mid-exam or mid-lab
  window.__onSwUpdated = (doReload) => {
    const activePage = document.body.dataset.activePage || "home";
    const inActiveExam = activePage === "engine" && Boolean(state.session && !state.session.submitted);
    const inLabs = activePage === "labs";
    if (inActiveExam || inLabs) {
      showToast("App update ready — refresh after finishing your session for the latest fixes.", "info", 6000);
      return;
    }
    doReload();
  };
}

function setupDailyAndShareActions() {
  renderDailyChallengeCard();
  byId("btnStartDailyChallenge")?.addEventListener("click", () => {
    playNetSound("click");
    startSession("daily");
  });
  byId("btnShareDailyResult")?.addEventListener("click", () => {
    copyDailyShareResult();
  });
  byId("btnShareReadinessCard")?.addEventListener("click", () => {
    downloadReadinessCardPNG({
      readinessScore,
      passProbability,
      readinessLabel,
      calcDomainAccuracy
    });
  });
  byId("btnCopyReadinessText")?.addEventListener("click", () => {
    copyReadinessSummaryText({
      readinessScore,
      passProbability,
      readinessLabel,
      calcDomainAccuracy
    });
  });
}

// ─── Global Error Boundary & Local Diagnostic Buffer ──────────────────────
let _lastErrorToastAt = 0;

function recordClientError(payload) {
  try {
    const existing = JSON.parse(localStorage.getItem("ccna_client_errors") || "[]");
    const entry = {
      ...payload,
      ts: new Date().toISOString(),
      path: window.location.pathname + window.location.search
    };
    safeSetStorage(localStorage, "ccna_client_errors", JSON.stringify([...existing, entry].slice(-20)));
  } catch {}
}

window.addEventListener("error", (event) => {
  console.error("Uncaught application error:", event.error || event.message);
  recordClientError({
    type: "error",
    msg: String(event.message || "Unknown error").slice(0, 300),
    src: String(event.filename || "").slice(0, 200),
    line: Number(event.lineno) || 0
  });
  const now = Date.now();
  if (typeof showToast === "function" && now - _lastErrorToastAt > 10000) {
    _lastErrorToastAt = now;
    showToast("Something went wrong. Your local progress is safe; open Support if this repeats.", "warn", 5000);
  }
});

window.addEventListener("unhandledrejection", (event) => {
  const reasonMsg = event.reason && event.reason.message ? event.reason.message : String(event.reason || "Rejection");
  console.warn("Unhandled promise rejection:", event.reason);
  recordClientError({
    type: "rejection",
    msg: String(reasonMsg).slice(0, 300)
  });
});

window.renderVideos = () => {
  if (_videosUiMod) {
    _videosUiMod.renderVideos();
    return Promise.resolve(_videosUiMod);
  }
  if (document.body?.dataset?.activePage === "videos") {
    return ensureVideosInit();
  }
  return Promise.resolve(null);
};
init();
