/**
 * NetOps Command - Local-First Sync Engine
 *
 * Coordinates:
 *  - Cross-tab synchronization via BroadcastChannel + storage fallback
 *  - Persistent offline cloud-sync dirty queue with exponential backoff retries
 *  - Persistent storage quota request (navigator.storage.persist)
 */
import { mergeProgress } from "./firebase.js?v=78";

const CHANNEL_NAME = "netops_state_sync_v1";
const DIRTY_KEY_PREFIX = "netops_cloud_dirty_";
const RETRY_DELAYS_MS = [4000, 8000, 16000, 32000];
const TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let _channel = null;
let _initialized = false;
let _retryTimer = null;
let _retryAttempt = 0;
let _storagePersistRequested = false;

export function getDirtyKey(uid) {
  return `${DIRTY_KEY_PREFIX}${uid || "guest"}`;
}

export function markCloudDirty(uid) {
  if (!uid || uid === "guest") return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(getDirtyKey(uid), String(Date.now()));
    }
  } catch {}
}

export function clearCloudDirty(uid) {
  if (!uid || uid === "guest") return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(getDirtyKey(uid));
    }
  } catch {}
}

export function hasCloudDirty(uid) {
  if (!uid || uid === "guest") return false;
  try {
    if (typeof localStorage === "undefined") return false;
    return Boolean(localStorage.getItem(getDirtyKey(uid)));
  } catch {
    return false;
  }
}

export function resetRetryBackoff() {
  if (_retryTimer) {
    clearTimeout(_retryTimer);
    _retryTimer = null;
  }
  _retryAttempt = 0;
}

export function scheduleRetryFlush(flushFn) {
  if (typeof flushFn !== "function") return false;
  if (_retryTimer) return true;
  if (_retryAttempt >= RETRY_DELAYS_MS.length) return false;
  const delay = RETRY_DELAYS_MS[_retryAttempt];
  _retryAttempt += 1;
  _retryTimer = setTimeout(() => {
    _retryTimer = null;
    flushFn();
  }, delay);
  return true;
}

function getChannel() {
  if (_channel) return _channel;
  if (typeof BroadcastChannel === "undefined") return null;
  try {
    _channel = new BroadcastChannel(CHANNEL_NAME);
    return _channel;
  } catch {
    return null;
  }
}

export function broadcastAnalyticsSync(uid, snapshot) {
  const ch = getChannel();
  if (!ch || !snapshot || typeof snapshot !== "object") return;
  try {
    ch.postMessage({
      type: "analytics_updated",
      tabId: TAB_ID,
      uid: uid || "guest",
      data: snapshot,
      ts: Date.now()
    });
  } catch {}
}

function requestPersistentStorageOnce() {
  if (_storagePersistRequested) return;
  _storagePersistRequested = true;
  if (typeof navigator === "undefined" || !navigator.storage || typeof navigator.storage.persist !== "function") {
    return;
  }
  const run = () => {
    try {
      navigator.storage.persisted?.()
        .then((already) => {
          if (!already) return navigator.storage.persist();
          return true;
        })
        .catch(() => {});
    } catch {}
  };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    setTimeout(run, 1500);
  }
}

export function initSyncEngine({
  getStoreKey,
  getUid,
  getAnalytics,
  applyMergedAnalytics,
  getFlushFn,
  refreshUI
} = {}) {
  if (_initialized || typeof window === "undefined") return;
  _initialized = true;

  const applyIncoming = (incomingUid, incomingData) => {
    if (!incomingData || typeof incomingData !== "object") return;
    const currentUid = typeof getUid === "function" ? getUid() : "guest";
    if ((incomingUid || "guest") !== (currentUid || "guest")) return;
    const current = typeof getAnalytics === "function" ? getAnalytics() : null;
    if (!current) return;
    const merged = mergeProgress(current, incomingData);
    if (typeof applyMergedAnalytics === "function") {
      applyMergedAnalytics(merged);
    }
    if (typeof refreshUI === "function") {
      refreshUI();
    }
  };

  const ch = getChannel();
  if (ch) {
    ch.addEventListener("message", (event) => {
      const msg = event?.data;
      if (!msg || msg.type !== "analytics_updated" || msg.tabId === TAB_ID) return;
      applyIncoming(msg.uid, msg.data);
    });
  }

  window.addEventListener("storage", (event) => {
    if (!event || !event.newValue || typeof getStoreKey !== "function") return;
    const activeKey = getStoreKey();
    if (!activeKey || event.key !== activeKey) return;
    try {
      const parsed = JSON.parse(event.newValue);
      const currentUid = typeof getUid === "function" ? getUid() : "guest";
      applyIncoming(currentUid, parsed);
    } catch {}
  });

  const maybeFlushDirty = () => {
    const uid = typeof getUid === "function" ? getUid() : null;
    if (!uid || uid === "guest") return;
    if (!hasCloudDirty(uid)) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const fn = typeof getFlushFn === "function" ? getFlushFn() : null;
    if (typeof fn === "function") {
      resetRetryBackoff();
      fn();
    }
  };

  window.addEventListener("online", maybeFlushDirty);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      maybeFlushDirty();
    }
  });

  requestPersistentStorageOnce();
}
