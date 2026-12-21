import { loginWithGoogle, logout, onAuthChange, saveUserProgress, loadUserProgress, mergeProgress } from "./firebase.js?v=78";
import { state, STORE, authResolve, safeSetStorage, showToast, createDefaultAnalytics, byId, getLevelInfo, migrateBankVersion, clearSavedSessionStorage, clearPendingCloudSave } from "./core.js?v=78";
import { loadSubscription, renderSubscriptionBadge, createDefaultSubscription } from "./subscription.js?v=78";
import { normalizeDateStr } from "./streak.js?v=78";
import { markCloudDirty, clearCloudDirty, resetRetryBackoff } from "./sync-engine.js?v=93";

// We need these UI functions from app.js / global scope
function refreshUI() {
  if (window.renderHome) window.renderHome();
  if (window.renderAnalytics) window.renderAnalytics();
  if (window.renderVideos) window.renderVideos();
  if (window.renderAccountPage) window.renderAccountPage();
}

export function updateHeaderProfile() {
  const xp = state.analytics.xp || 0;
  const info = getLevelInfo(xp);
  const badge = byId("headerXPBadge");
  if (badge) {
    if (window.innerWidth < 600) {
      badge.textContent = `Lvl ${info.level}`;
    } else {
      badge.textContent = `Lvl ${info.level} (${info.label}) - ${xp} XP`;
    }
  }
  // Update subscription badge
  renderSubscriptionBadge();
}

// Bind to window to allow core.js (gainXP) to update the header
window.updateHeaderProfile = updateHeaderProfile;

export function setupAuth() {
  const btnSignIn = byId("btnSignIn");
  const btnSignOut = byId("btnSignOut");
  const userProfile = byId("userProfile");
  const userPhoto = byId("userPhoto");
  const userName = byId("userName");
  let previousUid = null;

  if (btnSignIn) {
    btnSignIn.addEventListener("click", async () => {
      try {
        showToast("Opening Google Sign-In...", "info", 2000);
        await loginWithGoogle();
      } catch (err) {
        console.error("Login failed:", err);
        if (err && err.code === "auth/popup-closed-by-user") {
          showToast("Sign-in cancelled.", "info");
        } else if (err && err.code === "auth/popup-blocked") {
          showToast("Pop-up blocked by browser. Please allow pop-ups for this site.", "warn");
        } else if (err && err.code === "auth/network-request-failed") {
          showToast("Network error. Please check your internet connection.", "error");
        } else {
          showToast("Authentication failed.", "error");
        }
      }
    });
  }

  if (btnSignOut) {
    btnSignOut.addEventListener("click", async () => {
      try {
        await logout();
        showToast("Signed out successfully.", "info");
      } catch (err) {
        console.error("Logout failed:", err);
        showToast("Failed to sign out.", "error");
      }
    });
  }

  onAuthChange(async (user) => {
    try {
      const wasSignedIn = Boolean(previousUid);
      const signedOutUid = previousUid;
      state.user = user;
      if (user) {
        previousUid = user.uid;
        btnSignIn.classList.add("hidden");
        userProfile.classList.remove("hidden");
        if (userPhoto) {
          userPhoto.onerror = () => { userPhoto.style.display = "none"; };
          if (user.photoURL) {
            userPhoto.src = user.photoURL;
            userPhoto.style.display = "block";
          } else {
            userPhoto.removeAttribute("src");
            userPhoto.style.display = "none";
          }
        }
        userName.textContent = user.displayName || user.email;
        userName.title = user.displayName || user.email || "";

        showToast(`Welcome back, ${user.displayName || "Engineer"}!`, "ok");
        
        const cloud = await loadUserProgress(user.uid);
        const userKey = `${STORE}_${user.uid}`;
        const localCached = localStorage.getItem(userKey);

        let merged = cloud || null;

        // Merge with local cached user progress if present
        if (localCached) {
          try {
            const parsedLocal = JSON.parse(localCached);
            merged = mergeProgress(parsedLocal, merged);
          } catch (e) {
            console.error("Error parsing local cached user progress:", e);
          }
        }

        // Merge with guest data if present (only if not a different previous user account)
        const lastUid = localStorage.getItem("ccna_last_uid");
        const isAccountSwitch = Boolean(lastUid && lastUid !== user.uid);
        const guestRaw = isAccountSwitch ? null : localStorage.getItem(STORE);
        let didMergeGuest = false;
        if (guestRaw) {
          try {
            const parsedGuest = JSON.parse(guestRaw);
            if (parsedGuest && (parsedGuest.xp > 0 || parsedGuest.totalQ > 0 || (parsedGuest.attempts && parsedGuest.attempts.length > 0))) {
              merged = mergeProgress(parsedGuest, merged);
              didMergeGuest = true;
              showToast("Merged local guest progress into your cloud profile.", "info", 4500);
            }
          } catch (e) {
            console.error("Error parsing guest progress:", e);
          }
        }
        localStorage.setItem("ccna_last_uid", user.uid);

        if (!merged) {
          merged = createDefaultAnalytics();
        } else {
          merged.attempts = merged.attempts || [];
          merged.domain = merged.domain || {};
          merged.topic = merged.topic || {};
          merged.chapter = merged.chapter || {};
          merged.totalQ = merged.totalQ || 0;
          merged.correct = merged.correct || 0;
          merged.totalTime = merged.totalTime || 0;
          merged.studyMin = merged.studyMin || 0;
          merged.xp = merged.xp || 0;
          merged.streak = Math.max(0, Number(merged.streak) || 0);
          merged.lastAttemptDate = normalizeDateStr(merged.lastAttemptDate) || null;
          merged.ach = merged.ach || {};
          merged.missedIds = merged.missedIds || [];
          merged.missedKeys = merged.missedKeys || [];
          merged.simPathsRun = merged.simPathsRun || { ospf: false, roas: false };
          merged.watchedVideos = merged.watchedVideos || [];
        }

        state.analytics = migrateBankVersion(merged, state.bank);

        // Clear guest progress so it isn't merged again on next login or leaked on logout
        if (didMergeGuest) {
          localStorage.removeItem(STORE);
          localStorage.removeItem(`${STORE}_backup`);
        }

        safeSetStorage(localStorage, userKey, JSON.stringify(state.analytics));

        // Save progress and report feedback on failure
        saveUserProgress(user.uid, state.analytics)
          .then((synced) => {
            if (synced) {
              clearCloudDirty(user.uid);
              resetRetryBackoff();
              showToast("Telemetry synced to Cloud", "ok");
            } else {
              markCloudDirty(user.uid);
              showToast("Saved locally (cloud sync pending)", "warn", 3500);
            }
          })
          .catch((err) => {
            markCloudDirty(user.uid);
            console.error("Cloud sync failed on login/merge:", err);
            showToast("Local save complete (offline)", "warn");
          });

        // Full access unlocked for all users
        loadSubscription(user.uid);
        renderSubscriptionBadge();

        refreshUI();
      } else {
        btnSignIn.classList.remove("hidden");
        userProfile.classList.add("hidden");
        if (userPhoto) {
          userPhoto.removeAttribute("src");
          userPhoto.style.display = "none";
        }
        userName.textContent = "";
        userName.removeAttribute("title");

        state.subscription = createDefaultSubscription();
        renderSubscriptionBadge();

        if (wasSignedIn) {
          // User explicitly signed out: clear active quiz session and reset in-memory telemetry
          // so account data never leaks into the logged-out guest view on shared browsers
          clearPendingCloudSave();
          previousUid = null;
          localStorage.removeItem(`${STORE}_backup`);
          localStorage.removeItem(STORE);
          if (signedOutUid) {
            try { localStorage.removeItem(`ccna_saved_session_${signedOutUid}`); } catch (e) {}
          }
          clearSavedSessionStorage();
          if (state.session) {
            clearInterval(state.session.timer);
            state.session = null;
          }
          state.analytics = createDefaultAnalytics();
        } else {
          // Initial boot as unauthenticated guest: restore guest progress if any
          let guestData = localStorage.getItem(STORE);
          let parsedGuest = null;
          if (guestData) {
            try {
              parsedGuest = JSON.parse(guestData);
            } catch (e) {
              console.error("Error parsing guest progress:", e);
            }
          }
          const base = createDefaultAnalytics();
          state.analytics = migrateBankVersion(parsedGuest ? { ...base, ...parsedGuest, bankVersion: parsedGuest.bankVersion } : base, state.bank);
          if (state.analytics.lastAttemptDate) {
            state.analytics.lastAttemptDate = normalizeDateStr(state.analytics.lastAttemptDate);
          }
        }

        state.analytics.missedIds = state.analytics.missedIds || [];
        state.analytics.missedKeys = state.analytics.missedKeys || [];
        state.analytics.simPathsRun = state.analytics.simPathsRun || { ospf: false, roas: false };
        state.analytics.watchedVideos = state.analytics.watchedVideos || [];

        refreshUI();
      }
    } catch (err) {
      console.error("Error in onAuthChange handler:", err);
    } finally {
      if (window.checkAdminStatus) window.checkAdminStatus();
      authResolve();
    }
  });
}
