/**
 * NetOps Command - Client-Side SuperMemo-2 (SM-2) Spaced Repetition Engine
 *
 * Stores scheduling metadata in its own versioned localStorage key so it stays
 * completely isolated from Firestore's validated 21-key state.analytics schema.
 */

export const SRS_STORE_PREFIX = "netops_srs_v1";
const DAY_MS = 86400000;
const MIN_EASE = 1.3;
const DEFAULT_EASE = 2.5;
const MAX_CARDS = 1000;

export function getSrsStorageKey(uid = null) {
  return `${SRS_STORE_PREFIX}_${uid || "guest"}`;
}

export function deriveQuality(ok, { revealed = false, elapsedSec = 25 } = {}) {
  if (revealed) return 0;
  if (!ok) return 1;
  const sec = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 25;
  if (sec <= 15) return 5;
  if (sec <= 45) return 4;
  return 3;
}

export function calculateSm2(card = null, quality = 4, nowMs = Date.now()) {
  let reps = Math.max(0, Math.floor(Number(card?.reps) || 0));
  let intervalDays = Math.max(0, Number(card?.intervalDays) || 0);
  let ease = typeof card?.ease === "number" && Number.isFinite(card.ease) ? card.ease : DEFAULT_EASE;
  let lapses = Math.max(0, Math.floor(Number(card?.lapses) || 0));

  const q = Math.max(0, Math.min(5, Math.round(Number(quality) || 0)));
  let dueAt;

  if (q < 3) {
    reps = 0;
    intervalDays = 0;
    lapses += 1;
    dueAt = nowMs;
  } else {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 6;
    else intervalDays = Math.max(1, Math.round(intervalDays * ease));
    dueAt = nowMs + intervalDays * DAY_MS;
  }

  ease = Number(Math.max(MIN_EASE, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2));

  return {
    reps,
    intervalDays,
    ease,
    lapses,
    dueAt,
    lastReviewedAt: nowMs
  };
}

export function loadSrsStore(uid = null) {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(getSrsStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSrsStore(store, uid = null) {
  if (typeof localStorage === "undefined" || !store || typeof store !== "object") return false;
  try {
    const entries = Object.entries(store);
    let trimmed = store;
    if (entries.length > MAX_CARDS) {
      entries.sort((a, b) => (Number(b[1]?.lastReviewedAt) || 0) - (Number(a[1]?.lastReviewedAt) || 0));
      trimmed = Object.fromEntries(entries.slice(0, MAX_CARDS));
    }
    localStorage.setItem(getSrsStorageKey(uid), JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function mergeSrsStores(localStore = {}, remoteStore = {}) {
  const merged = {};
  const keys = new Set([
    ...Object.keys(localStore && typeof localStore === "object" ? localStore : {}),
    ...Object.keys(remoteStore && typeof remoteStore === "object" ? remoteStore : {})
  ]);
  for (const key of keys) {
    const l = localStore?.[key];
    const r = remoteStore?.[key];
    if (l && r) {
      merged[key] = (Number(l.lastReviewedAt) || 0) >= (Number(r.lastReviewedAt) || 0) ? { ...l } : { ...r };
    } else if (l) {
      merged[key] = { ...l };
    } else if (r) {
      merged[key] = { ...r };
    }
  }
  return merged;
}

export function recordSrsReview(qKey, ok, opts = {}, uid = null, nowMs = Date.now()) {
  if (!qKey) return null;
  const store = loadSrsStore(uid);
  const quality = deriveQuality(Boolean(ok), opts);
  const next = calculateSm2(store[qKey] || null, quality, nowMs);
  store[qKey] = next;
  saveSrsStore(store, uid);
  return next;
}

export function rankSpacedRepetitionPool(questions, keyFn, uid = null, nowMs = Date.now()) {
  if (!Array.isArray(questions)) return [];
  const store = loadSrsStore(uid);
  const getKey = typeof keyFn === "function" ? keyFn : (q) => String(q?.id ?? "");

  const annotated = questions.map((q, index) => {
    const key = getKey(q);
    const card = key ? store[key] : null;
    if (!card) {
      // Newly missed cards without SRS record are treated as due now right after overdue cards
      return { q, index, bucket: 1, overdueMs: 0, lapses: 0, ease: DEFAULT_EASE, dueAt: nowMs };
    }
    const dueAt = Number(card.dueAt) || 0;
    const isDue = dueAt <= nowMs;
    return {
      q,
      index,
      bucket: isDue ? 0 : 2,
      overdueMs: isDue ? Math.max(0, nowMs - dueAt) : 0,
      lapses: Number(card.lapses) || 0,
      ease: typeof card.ease === "number" ? card.ease : DEFAULT_EASE,
      dueAt
    };
  });

  annotated.sort((a, b) => {
    if (a.bucket !== b.bucket) return a.bucket - b.bucket;
    if (a.bucket === 0) {
      if (a.overdueMs !== b.overdueMs) return b.overdueMs - a.overdueMs;
      if (a.lapses !== b.lapses) return b.lapses - a.lapses;
      if (a.ease !== b.ease) return a.ease - b.ease;
    } else if (a.bucket === 2) {
      if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt;
    }
    return a.index - b.index;
  });

  return annotated.map((item) => item.q);
}

export function getSrsQueueStats(keys = [], uid = null, nowMs = Date.now()) {
  const list = Array.isArray(keys) ? keys : [];
  if (list.length === 0) {
    return { total: 0, dueNow: 0, upcoming: 0, nextDueInDays: 0 };
  }
  const store = loadSrsStore(uid);
  let dueNow = 0;
  let upcoming = 0;
  let earliestFutureDue = Infinity;

  for (const key of list) {
    const card = key ? store[key] : null;
    if (!card || (Number(card.dueAt) || 0) <= nowMs) {
      dueNow += 1;
    } else {
      upcoming += 1;
      if (card.dueAt < earliestFutureDue) earliestFutureDue = card.dueAt;
    }
  }

  const nextDueInDays = earliestFutureDue < Infinity
    ? Math.max(1, Math.ceil((earliestFutureDue - nowMs) / DAY_MS))
    : 0;

  return { total: list.length, dueNow, upcoming, nextDueInDays };
}

export function clearSrsStore(uid = null) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(getSrsStorageKey(uid));
    }
  } catch {}
}
