import { saveUserProgress } from "./firebase.js?v=78";
import {
  markCloudDirty,
  clearCloudDirty,
  hasCloudDirty,
  scheduleRetryFlush,
  resetRetryBackoff,
  broadcastAnalyticsSync,
  initSyncEngine
} from "./sync-engine.js?v=93";

export const STORE = "ccna_full_site_v1";

export let authResolve;
export const authReady = new Promise((resolve) => {
  authResolve = resolve;
});

export function safeSetStorage(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch (e) {
    console.error("Storage Quota Exceeded or Storage Error:", e);
    showToast("Storage limit reached. Some progress may not be saved locally.", "warn");
  }
}

/* ─── Toast Notification System ─────────────────────────── */
export function showToast(message, type = "info", duration = 3500) {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const activeToasts = [...container.querySelectorAll(".toast:not(.dismissing)")];
  while (activeToasts.length >= 2) {
    const oldest = activeToasts.shift();
    if (oldest) oldest.remove();
  }
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", (type === "error" || type === "warn") ? "alert" : "status");
  toast.textContent = message;
  toast.addEventListener("click", () => dismissToast(toast));
  container.appendChild(toast);
  setTimeout(() => dismissToast(toast), duration);
}

export function dismissToast(toast) {
  if (toast.classList.contains("dismissing")) return;
  toast.classList.add("dismissing");
  toast.addEventListener("animationend", () => toast.remove(), { once: true });
  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 280);
}

export function safeHTML(str) {
  if (typeof str !== "string") return str;
  let escaped = str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
  escaped = escaped
    .replace(/&lt;b&gt;/g, "<b>").replace(/&lt;\/b&gt;/g, "</b>")
    .replace(/&lt;i&gt;/g, "<i>").replace(/&lt;\/i&gt;/g, "</i>")
    .replace(/&lt;br\s*\/*&gt;/g, "<br />")
    .replace(/&lt;code&gt;/g, "<code>").replace(/&lt;\/code&gt;/g, "</code>")
    .replace(/&lt;strong&gt;/g, "<strong>").replace(/&lt;\/strong&gt;/g, "</strong>")
    .replace(/&lt;pre&gt;/g, "<pre>").replace(/&lt;\/pre&gt;/g, "</pre>");
  return escaped;
}

export function rand() {
  return Math.random();
}

export function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}

export function shuffle(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

export function byId(id) {
  return document.getElementById(id);
}

// Bump whenever question ids change meaning (bank rebuild). Stored ids from older versions
// (state.analytics.missedIds) are migrated via deterministic content keys (missedKeys) and validated ids.
export const BANK_VERSION = 3;

export function getQuestionKey(q) {
  if (!q || typeof q !== "object") return "";
  return `${q.domain || ""}|${q.topic || ""}|${String(q.text || "").trim().slice(0, 64)}`;
}

export function migrateBankVersion(a, bank = null) {
  if (!a || typeof a !== "object") return a;
  if (!a.chapter || typeof a.chapter !== "object") a.chapter = {};
  if (!Array.isArray(a.missedIds)) a.missedIds = [];
  if (!Array.isArray(a.missedKeys)) a.missedKeys = [];
  const activeBank = Array.isArray(bank) && bank.length > 0
    ? bank
    : (typeof state !== "undefined" && Array.isArray(state?.bank) && state.bank.length > 0 ? state.bank : null);

  if (a.bankVersion !== BANK_VERSION) {
    if (activeBank) {
      const keyToId = new Map();
      const idToKey = new Map();
      const validIds = new Set();
      for (const q of activeBank) {
        if (!q || q.id == null) continue;
        validIds.add(q.id);
        const k = getQuestionKey(q);
        if (k) {
          keyToId.set(k, q.id);
          idToKey.set(q.id, k);
        }
      }
      const migratedIds = new Set();
      for (const key of a.missedKeys) {
        const mapped = keyToId.get(key);
        if (mapped != null) migratedIds.add(mapped);
      }
      for (const oldId of a.missedIds) {
        if (validIds.has(oldId)) migratedIds.add(oldId);
      }
      a.missedIds = Array.from(migratedIds);
      a.missedKeys = a.missedIds.map((id) => idToKey.get(id)).filter(Boolean);
    } else if (a.missedIds.length > 0 && a.missedKeys.length === 0) {
      a.missedIds = [];
    }
    a.bankVersion = BANK_VERSION;
  }
  return a;
}

export function createDefaultAnalytics() {
  return {
    bankVersion: BANK_VERSION,
    attempts: [],
    domain: {},
    topic: {},
    chapter: {},
    totalQ: 0,
    correct: 0,
    totalTime: 0,
    studyMin: 0,
    xp: 0,
    streak: 0,
    lastAttemptDate: null,
    labsCompleted: 0,
    completedLabIds: [],
    lastWatchedVideoId: null,
    subnetMaxStreak: 0,
    ach: {},
    simPathsRun: { ospf: false, roas: false },
    missedIds: [],
    missedKeys: [],
    watchedVideos: []
  };
}

export function validateAnalyticsSchema(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const requiredNums = ['totalQ', 'correct', 'xp', 'studyMin', 'totalTime', 'labsCompleted', 'subnetMaxStreak', 'streak'];
  for (const key of requiredNums) {
    if (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0) return false;
  }
  if (data.lastAttemptDate != null && typeof data.lastAttemptDate !== 'string') return false;
  if (!data.simPathsRun || typeof data.simPathsRun !== 'object') return false;
  if (!Array.isArray(data.missedIds)) return false;
  if (data.missedKeys && !Array.isArray(data.missedKeys)) return false;
  if (data.completedLabIds && !Array.isArray(data.completedLabIds)) return false;
  if (!data.ach || typeof data.ach !== 'object') return false;
  if (!data.domain || typeof data.domain !== 'object') return false;
  if (!data.topic || typeof data.topic !== 'object') return false;
  if (data.chapter && typeof data.chapter !== 'object') return false;
  if (!Array.isArray(data.attempts)) return false;
  if (data.watchedVideos && !Array.isArray(data.watchedVideos)) return false;
  return true;
}

export function loadAnalytics() {
  const base = createDefaultAnalytics();
  try {
    const key = (typeof state !== 'undefined' && state && state.user) ? `${STORE}_${state.user.uid}` : STORE;
    const raw = localStorage.getItem(key);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return migrateBankVersion({ ...base, ...parsed, bankVersion: parsed.bankVersion });
  } catch {
    return base;
  }
}

let _cloudSaveTimer = null;
let _pendingCloudSave = null;

export function clearPendingCloudSave() {
  if (_cloudSaveTimer) {
    clearTimeout(_cloudSaveTimer);
    _cloudSaveTimer = null;
  }
  resetRetryBackoff();
  _pendingCloudSave = null;
}

export function flushCloudSave() {
  if (_cloudSaveTimer) {
    clearTimeout(_cloudSaveTimer);
    _cloudSaveTimer = null;
  }
  if (!_pendingCloudSave) return Promise.resolve(false);
  const { uid, snapshot, quiet } = _pendingCloudSave;
  _pendingCloudSave = null;
  if (!state.user || state.user.uid !== uid) return Promise.resolve(false);
  return saveUserProgress(uid, snapshot)
    .then((synced) => {
      if (synced) {
        clearCloudDirty(uid);
        resetRetryBackoff();
        if (!quiet) showToast("Progress synced to cloud", "ok", 2200);
      } else {
        markCloudDirty(uid);
        if (!_pendingCloudSave) {
          _pendingCloudSave = { uid, snapshot, quiet: true };
        }
        if (typeof navigator === "undefined" || navigator.onLine !== false) {
          scheduleRetryFlush(() => flushCloudSave());
        }
      }
      return synced;
    })
    .catch((err) => {
      console.error("Cloud sync failed:", err);
      markCloudDirty(uid);
      if (!_pendingCloudSave) {
        _pendingCloudSave = { uid, snapshot, quiet: true };
      }
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        scheduleRetryFlush(() => flushCloudSave());
      }
      if (!quiet) showToast("Saved locally (cloud offline)", "warn");
      return false;
    });
}

function scheduleCloudSave(uid, data, quiet = true, delayMs = 4000) {
  let snapshot;
  try {
    snapshot = JSON.parse(JSON.stringify(data));
  } catch {
    snapshot = data;
  }
  _pendingCloudSave = { uid, snapshot, quiet };
  if (_cloudSaveTimer) clearTimeout(_cloudSaveTimer);
  _cloudSaveTimer = setTimeout(() => {
    flushCloudSave();
  }, delayMs);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushCloudSave();
    }
  });
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    flushCloudSave();
  });
}

export function saveAnalytics(quiet = false, { immediateCloud = false } = {}) {
  if (!validateAnalyticsSchema(state.analytics)) {
    console.error("Analytics schema validation failed! Aborting save.");
    showToast("Telemetry save failed: schema mismatch.", "error");
    return;
  }

  // Persist immediately to localStorage without waiting on async Firebase auth
  const syncKey = state.user ? `${STORE}_${state.user.uid}` : STORE;
  safeSetStorage(localStorage, syncKey, JSON.stringify(state.analytics));

  let payloadSnapshot;
  try {
    payloadSnapshot = JSON.parse(JSON.stringify(state.analytics));
  } catch {
    payloadSnapshot = state.analytics;
  }

  // Notify sibling tabs immediately via BroadcastChannel
  broadcastAnalyticsSync(state.user ? state.user.uid : "guest", payloadSnapshot);
  if (state.user) {
    markCloudDirty(state.user.uid);
  }

  authReady.then(() => {
    if (!validateAnalyticsSchema(state.analytics)) return;
    const settledKey = state.user ? `${STORE}_${state.user.uid}` : STORE;
    if (settledKey !== syncKey) {
      safeSetStorage(localStorage, settledKey, JSON.stringify(payloadSnapshot));
    }
    if (state.user) {
      if (immediateCloud) {
        _pendingCloudSave = { uid: state.user.uid, snapshot: payloadSnapshot, quiet };
        flushCloudSave();
      } else {
        scheduleCloudSave(state.user.uid, payloadSnapshot, quiet);
      }
    } else if (!quiet && immediateCloud) {
      showToast("Progress saved locally", "info");
    }
  });
}

// Web Audio API Helpers for NOC sound effects
let audioCtx = null;

export function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

export function playNetSound(type) {
  if (state.muted) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        if (type === "success") navigator.vibrate([12, 28, 16]);
        else if (type === "block" || type === "error") navigator.vibrate([30, 24, 30]);
        else if (type === "click") navigator.vibrate(8);
      } catch {}
    }
    initAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    
    if (type === "hop") {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(800, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "success") {
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.06, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.2);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.2);
      });
    } else if (type === "block") {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(150, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.setValueAtTime(0.12, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === "click") {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1000, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch (e) {
    console.warn("Web Audio API failed or blocked:", e);
  }
}

function computeReadinessPct(analytics = state.analytics) {
  if (!analytics || !analytics.totalQ) return 0;
  const overallAcc = ((analytics.correct || 0) / analytics.totalQ) * 100;
  const domObj = analytics.domain || {};
  const attempted = Object.values(domObj).filter((s) => s && s.total > 0);
  let domainAcc = overallAcc;
  if (attempted.length > 0) {
    const sum = attempted.reduce((acc, s) => acc + ((s.correct || 0) / s.total) * 100, 0);
    domainAcc = sum / attempted.length;
  }
  const baseScore = overallAcc * 0.8 + domainAcc * 0.2;
  const volumeFactor = Math.min(1, Math.max(0.2, analytics.totalQ / 50));
  return Math.round(baseScore * volumeFactor);
}

const RANK_TIERS = [
  { tier: 1, label: "Cadet", minLevel: 1, minReadiness: 0 },
  { tier: 2, label: "Jr. Network Administrator", minLevel: 2, minReadiness: 25 },
  { tier: 3, label: "Network Operations Specialist", minLevel: 3, minReadiness: 50 },
  { tier: 4, label: "Senior Infrastructure Engineer", minLevel: 4, minReadiness: 70 },
  { tier: 5, label: "Lead Network Architect", minLevel: 5, minReadiness: 85 }
];

export function getLevelInfo(xp, readinessPct = null) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const level = Math.floor(safeXp / 100) + 1;
  const readiness = typeof readinessPct === "number" && !isNaN(readinessPct)
    ? readinessPct
    : computeReadinessPct(state.analytics);

  let current = RANK_TIERS[0];
  for (const r of RANK_TIERS) {
    if (level >= r.minLevel && readiness >= r.minReadiness) {
      current = r;
    }
  }

  const next = RANK_TIERS.find((r) => r.tier === current.tier + 1) || null;
  let nextRankHint = "Top engineering rank achieved";
  if (next) {
    const needsReadiness = readiness < next.minReadiness;
    const needsLevel = level < next.minLevel;
    if (needsReadiness && needsLevel) {
      nextRankHint = `Next: ${next.label} (Lvl ${next.minLevel} & ${next.minReadiness}% readiness)`;
    } else if (needsReadiness) {
      nextRankHint = `Next: ${next.label} (reach ${next.minReadiness}% readiness)`;
    } else {
      nextRankHint = `Next: ${next.label} (reach Level ${next.minLevel})`;
    }
  }

  return {
    level,
    tier: current.tier,
    label: current.label,
    readiness,
    nextRankHint,
    currentXP: safeXp % 100,
    nextXP: 100
  };
}

export function gainXP(amount) {
  const oldXp = state.analytics.xp || 0;
  state.analytics.xp = oldXp + amount;
  showToast(`+${amount} XP Gained`, "info", 2000);
  saveAnalytics(true);
  if (window.updateHeaderProfile) {
    window.updateHeaderProfile();
  }
}

export function getSavedSessionStorageKey() {
  const uid = (typeof state !== "undefined" && state && state.user) ? state.user.uid : "guest";
  return `ccna_saved_session_${uid}`;
}

export function clearSavedSessionStorage() {
  try { sessionStorage.removeItem("ccna_session"); } catch (e) {}
  try { localStorage.removeItem(getSavedSessionStorageKey()); } catch (e) {}
}

export function normalizeRestoredSession(saved) {
  if (!saved || typeof saved !== "object") return null;
  const currentUid = state.user ? state.user.uid : "guest";
  if (saved.bankVersion !== BANK_VERSION || (saved.uid && saved.uid !== currentUid)) {
    return null;
  }
  if (saved.submitted || !Array.isArray(saved.questions) || saved.questions.length === 0) {
    return null;
  }
  if (saved.answers && !Array.isArray(saved.answers)) {
    const arr = new Array(saved.questions.length).fill(null);
    Object.keys(saved.answers).forEach((key) => {
      const idx = Number(key);
      if (!isNaN(idx) && idx >= 0 && idx < arr.length) {
        arr[idx] = saved.answers[key];
      }
    });
    saved.answers = arr;
  } else if (!Array.isArray(saved.answers)) {
    saved.answers = new Array(saved.questions.length).fill(null);
  }
  saved.idx = Math.max(0, Math.min(saved.questions.length - 1, Number(saved.idx) || 0));
  saved.flagged = saved.flagged && typeof saved.flagged === "object" ? saved.flagged : {};
  saved.revealed = saved.revealed && typeof saved.revealed === "object" ? saved.revealed : {};
  saved.feedback = saved.feedback && typeof saved.feedback === "object" ? saved.feedback : {};
  saved.statsApplied = saved.statsApplied && typeof saved.statsApplied === "object" ? saved.statsApplied : {};
  saved.timerPaused = Boolean(saved.timerPaused);
  if (!saved.totalDurationSec) {
    saved.totalDurationSec = (Number(saved.minutes) || Math.ceil((Number(saved.timeLeft) || 60) / 60)) * 60;
  }
  if (saved.timerPaused) {
    saved.timeLeft = Math.max(1, Number(saved.timeLeft) || saved.totalDurationSec);
    saved.deadlineAt = Date.now() + saved.timeLeft * 1000;
  } else if (typeof saved.deadlineAt === "number" && saved.deadlineAt > 0) {
    saved.timeLeft = Math.max(0, Math.round((saved.deadlineAt - Date.now()) / 1000));
  } else {
    saved.timeLeft = Math.max(0, Number(saved.timeLeft) || saved.totalDurationSec);
    saved.deadlineAt = Date.now() + saved.timeLeft * 1000;
  }
  return saved;
}

export function getSavedUnfinishedSession() {
  if (state.session && !state.session.submitted) {
    return state.session;
  }
  for (const raw of [
    (() => { try { return sessionStorage.getItem("ccna_session"); } catch { return null; } })(),
    (() => { try { return localStorage.getItem(getSavedSessionStorageKey()); } catch { return null; } })()
  ]) {
    if (!raw) continue;
    try {
      const normalized = normalizeRestoredSession(JSON.parse(raw));
      if (normalized) return normalized;
    } catch {}
  }
  return null;
}

export function persistSession() {
  if (!state || !state.session || state.session.submitted) {
    clearSavedSessionStorage();
    return;
  }
  try {
    const copy = { ...state.session, bankVersion: BANK_VERSION, uid: state.user ? state.user.uid : "guest" };
    delete copy.timer;
    const serialized = JSON.stringify(copy);
    try {
      sessionStorage.setItem("ccna_session", serialized);
    } catch (e) {}
    try {
      localStorage.setItem(getSavedSessionStorageKey(), serialized);
    } catch (e) {
      // Fallback: keep lightweight copy without duplicating if quota exceeded
    }
  } catch (e) {
    console.error("Session persistence failed:", e);
  }
}

export const state = {
  seed: Math.floor(Math.random() * 1000000) + 1,
  bank: [],
  analytics: createDefaultAnalytics(),
  session: null,
  subnet: {
    mode: "Easy",
    q: null,
    score: 0,
    attempts: 0,
    streak: 0,
    timerVal: 30,
    timerRef: null,
    leaderboard: (() => {
      try {
        return JSON.parse(localStorage.getItem("ccna_subnet_leaderboard")) || [];
      } catch {
        return [];
      }
    })()
  },
  lab: { currentLabId: 1, mode: "step", completedSteps: {}, userCommands: [], currentPrompt: "Switch(config)#" },
  subscription: {
    plan: "lifetime",
    status: "active",
    current_period_end: null,
    activated_at: null,
    loaded: true
  },
  muted: localStorage.getItem("ccna_muted") === "true",
  highContrast: localStorage.getItem("ccna_high_contrast") === "true",
  simBugsFixed: {}
};

// Bind state to window so other non-module scripts/older references can access it if needed
window.state = state;

// Initialize local-first cross-tab & offline dirty-queue sync engine
if (typeof window !== "undefined") {
  initSyncEngine({
    getStoreKey: () => (state.user ? `${STORE}_${state.user.uid}` : STORE),
    getUid: () => (state.user ? state.user.uid : "guest"),
    getAnalytics: () => state.analytics,
    applyMergedAnalytics: (merged) => {
      state.analytics = migrateBankVersion(merged, state.bank);
    },
    getFlushFn: () => () => {
      if (!state.user || !hasCloudDirty(state.user.uid)) return Promise.resolve(false);
      let snapshot;
      try {
        snapshot = JSON.parse(JSON.stringify(state.analytics));
      } catch {
        snapshot = state.analytics;
      }
      _pendingCloudSave = { uid: state.user.uid, snapshot, quiet: true };
      return flushCloudSave();
    },
    refreshUI: () => {
      if (window.updateHeaderProfile) window.updateHeaderProfile();
      const activePage = document.body?.dataset?.activePage;
      if (activePage === "home" && window.renderHome) window.renderHome();
      if (activePage === "analytics" && window.renderAnalytics) window.renderAnalytics();
      if (activePage === "videos" && window.renderVideos) window.renderVideos();
      if (activePage === "account" && window.renderAccountPage) window.renderAccountPage();
    }
  });
}
