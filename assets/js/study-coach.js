/**
 * NetOps Command - Smart Study Coach, Exam Countdown & 7-Day Activity Engine
 *
 * Offline-first local intelligence layer. All extra telemetry (daily activity log
 * and exam target date) is stored in localStorage under dedicated keys, keeping
 * Firestore's validated 21-key state.analytics schema completely untouched.
 */
import {
  state,
  byId,
  safeHTML,
  safeSetStorage,
  showToast,
  playNetSound,
  getQuestionKey,
  getSavedUnfinishedSession
} from "./core.js?v=78";
import { blueprint } from "./bank-meta.js?v=93";
import { getSrsQueueStats } from "./srs.js?v=93";
import { getLocalDateStr, getCalendarDayDiff } from "./streak.js?v=78";
import { getTodayDailyRecord } from "./daily-and-share.js?v=84";

const DAILY_ACTIVITY_KEY = "netops_daily_activity_v1";
const STUDY_PLAN_KEY = "ccna_study_plan";
const LAST_WORKSPACE_KEY = "netops_last_workspace";
const BOOKMARKS_PREFIX = "netops_bookmarks_v1";

function getBookmarksKey() {
  const uid = state?.user?.uid || "guest";
  return `${BOOKMARKS_PREFIX}_${uid}`;
}

export function getQuestionBookmarks() {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(getBookmarksKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string" && x.length > 0) : [];
  } catch {
    return [];
  }
}

export function isQuestionBookmarked(qKey) {
  if (!qKey) return false;
  return getQuestionBookmarks().includes(qKey);
}

export function toggleQuestionBookmark(qKey) {
  if (!qKey || typeof localStorage === "undefined") return false;
  const list = getQuestionBookmarks();
  const exists = list.includes(qKey);
  const next = exists ? list.filter((k) => k !== qKey) : [...list, qKey].slice(-200);
  safeSetStorage(localStorage, getBookmarksKey(), JSON.stringify(next));
  _lastCoachRenderSig = "";
  renderStudyCoachDeck();
  return !exists;
}

const WORKSPACE_LABELS = {
  guide: "Study Guide",
  labs: "Virtual IOS Labs",
  subnet: "Subnetting Academy",
  videos: "Video Library"
};

let _coachHandlers = {};
let _coachBound = false;
let _lastCoachRenderSig = "";
let _datePickerOpen = false;

function loadDailyActivityStore() {
  try {
    if (typeof localStorage === "undefined") return { days: {} };
    const raw = localStorage.getItem(DAILY_ACTIVITY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && parsed.days && typeof parsed.days === "object") {
      return parsed;
    }
  } catch {}
  return { days: {} };
}

function saveDailyActivityStore(store) {
  if (typeof localStorage === "undefined") return;
  const keys = Object.keys(store.days || {}).sort().slice(-30);
  const trimmed = { days: {} };
  keys.forEach((k) => {
    trimmed.days[k] = store.days[k];
  });
  safeSetStorage(localStorage, DAILY_ACTIVITY_KEY, JSON.stringify(trimmed));
}

export function recordDailyQuestionSolved(ok = true, dateStr = getLocalDateStr()) {
  const store = loadDailyActivityStore();
  const cur = store.days[dateStr] || { solved: 0, correct: 0 };
  store.days[dateStr] = {
    solved: (Number(cur.solved) || 0) + 1,
    correct: (Number(cur.correct) || 0) + (ok ? 1 : 0)
  };
  saveDailyActivityStore(store);
  return store.days[dateStr];
}

export function getDailyGoalTarget() {
  try {
    const raw = localStorage.getItem(STUDY_PLAN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const hrs = Number(parsed?.dailyHours);
      if (Number.isFinite(hrs) && hrs > 0) {
        return Math.max(10, Math.min(60, Math.round(hrs * 15)));
      }
    }
  } catch {}
  return 20;
}

export function getRollingActivity(days = 7, todayStr = getLocalDateStr()) {
  const store = loadDailyActivityStore();
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const out = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(todayUtc - offset * 86400000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const key = `${y}-${m}-${day}`;
    const entry = store.days[key] || { solved: 0, correct: 0 };
    out.push({
      dateStr: key,
      label: dayNames[d.getUTCDay()],
      solved: Number(entry.solved) || 0,
      correct: Number(entry.correct) || 0,
      isToday: offset === 0
    });
  }
  return out;
}

export function getExamCountdown(todayStr = getLocalDateStr()) {
  const dailyTarget = getDailyGoalTarget();
  try {
    const raw = localStorage.getItem(STUDY_PLAN_KEY);
    if (!raw) return { hasDate: false, targetDateStr: "", daysLeft: null, dailyTarget };
    const parsed = JSON.parse(raw);
    const targetDateStr = String(parsed?.targetDateStr || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)) {
      return { hasDate: false, targetDateStr: "", daysLeft: null, dailyTarget };
    }
    const diff = getCalendarDayDiff(todayStr, targetDateStr);
    return {
      hasDate: true,
      targetDateStr,
      daysLeft: diff,
      dailyTarget
    };
  } catch {
    return { hasDate: false, targetDateStr: "", daysLeft: null, dailyTarget };
  }
}

export function setExamTargetDate(dateStr, dailyHours = null) {
  const clean = String(dateStr || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  let existing = {};
  try {
    existing = JSON.parse(localStorage.getItem(STUDY_PLAN_KEY) || "{}") || {};
  } catch {}
  const next = {
    ...existing,
    targetDateStr: clean,
    dailyHours: Number.isFinite(Number(dailyHours)) ? Number(dailyHours) : (Number(existing.dailyHours) || 1.5)
  };
  safeSetStorage(localStorage, STUDY_PLAN_KEY, JSON.stringify(next));
  // Keep Analytics Study Planner input synced if present
  const plannerDate = byId("planExamDate");
  if (plannerDate) plannerDate.value = clean;
  _datePickerOpen = false;
  _lastCoachRenderSig = "";
  renderStudyCoachDeck();
  return true;
}

function getDateOffsetStr(daysFromNow) {
  const todayStr = getLocalDateStr();
  const [y, m, d] = todayStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + daysFromNow * 86400000);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getLastWorkspace() {
  try {
    const raw = localStorage.getItem(LAST_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.page && WORKSPACE_LABELS[parsed.page]) {
      return { page: parsed.page, label: WORKSPACE_LABELS[parsed.page] };
    }
  } catch {}
  return null;
}

export function computeNextBestAction() {
  // Priority 1: Unfinished quiz session
  const savedSession = getSavedUnfinishedSession();
  if (savedSession && !savedSession.submitted && Array.isArray(savedSession.questions) && savedSession.questions.length > 0) {
    const cur = Math.min(savedSession.questions.length, (Number(savedSession.idx) || 0) + 1);
    return {
      badge: "IN PROGRESS",
      title: `Resume ${savedSession.title || "Practice Session"}`,
      reason: `Pick up right where you left off at Question ${cur} of ${savedSession.questions.length}.`,
      ctaLabel: "Resume Session →",
      action: "resume",
      meta: null
    };
  }

  // Priority 2: Overdue SM-2 spaced repetition cards
  const missedIds = state.analytics?.missedIds || [];
  const uid = state.user ? state.user.uid : null;
  const missedKeys =
    Array.isArray(state.analytics?.missedKeys) && state.analytics.missedKeys.length > 0
      ? state.analytics.missedKeys
      : (Array.isArray(state.bank) && state.bank.length > 0
          ? missedIds.map((id) => {
              const found = state.bank.find((q) => q.id === id);
              return found ? getQuestionKey(found) : String(id);
            })
          : missedIds.map(String));
  const srsStats = getSrsQueueStats(missedKeys, uid);
  if (srsStats.dueNow >= 3) {
    return {
      badge: "SM-2 DUE NOW",
      title: `Clear ${srsStats.dueNow} Overdue Review Cards`,
      reason: "Reinforce missed concepts right before the forgetting curve drops.",
      ctaLabel: `Review ${srsStats.dueNow} Due Cards →`,
      action: "missed",
      meta: null
    };
  }

  // Priority 3: Today's Daily 5-Question Sprint
  const todayDaily = getTodayDailyRecord();
  if (!todayDaily) {
    return {
      badge: "DAILY SPRINT",
      title: "Complete Today's 5-Question CCNA Sprint",
      reason: "5 balanced blueprint questions in 8 minutes to lock in your daily streak.",
      ctaLabel: "Start Daily 5 →",
      action: "daily",
      meta: null
    };
  }

  // Priority 4: Weakest CCNA blueprint domain
  const attemptedDomains = blueprint
    .map((d) => {
      const s = state.analytics?.domain?.[d.name] || { total: 0, correct: 0 };
      const acc = s.total > 0 ? Math.round((s.correct / s.total) * 100) : null;
      return { name: d.name, total: s.total, acc };
    })
    .filter((d) => d.total >= 3 && d.acc !== null && d.acc < 75)
    .sort((a, b) => a.acc - b.acc);

  if (attemptedDomains.length > 0) {
    const weakest = attemptedDomains[0];
    return {
      badge: "HIGHEST LEVERAGE",
      title: `Boost ${weakest.name} (${weakest.acc}%)`,
      reason: "Your lowest-scoring blueprint domain offers the fastest pass-probability gain.",
      ctaLabel: `Drill ${weakest.name} →`,
      action: "domain",
      meta: weakest.name
    };
  }

  // Priority 5: Virtual IOS Labs fluency
  const completedLabs = Array.isArray(state.analytics?.completedLabIds) ? state.analytics.completedLabIds : [];
  if (completedLabs.length < 10) {
    let nextLabId = 1;
    for (let id = 1; id <= 10; id++) {
      if (!completedLabs.includes(id)) {
        nextLabId = id;
        break;
      }
    }
    return {
      badge: "HANDS-ON CLI",
      title: `Configure Virtual IOS Lab #${nextLabId}`,
      reason: `${completedLabs.length}/10 Cisco IOS labs completed — build command muscle memory.`,
      ctaLabel: `Open Lab #${nextLabId} →`,
      action: "labs",
      meta: nextLabId
    };
  }

  return {
    badge: "EXAM READY DRILL",
    title: "Run an Adaptive 40-Question Study Set",
    reason: "Keep speed and accuracy sharp across all 6 CCNA 200-301 blueprint domains.",
    ctaLabel: "Launch Study Mode →",
    action: "study",
    meta: null
  };
}

export function syncMobilePracticeBadge() {
  const badge = byId("mobilePracticeBadge");
  if (!badge) return;
  const saved = getSavedUnfinishedSession();
  const missedCount = (state.analytics?.missedIds || []).length;
  const show = Boolean((saved && !saved.submitted) || missedCount > 0);
  badge.classList.toggle("hidden", !show);
}

export function renderStudyCoachDeck() {
  syncMobilePracticeBadge();
  const deck = byId("studyCoachDeck");
  if (!deck) return;

  const rec = computeNextBestAction();
  const countdown = getExamCountdown();
  const activity = getRollingActivity(7);
  const todaySolved = activity[activity.length - 1]?.solved || 0;
  const dailyGoal = countdown.dailyTarget || 20;
  const goalPct = Math.min(100, Math.round((todaySolved / dailyGoal) * 100));
  const maxBar = Math.max(dailyGoal, ...activity.map((d) => d.solved), 1);
  const weekTotal = activity.reduce((sum, d) => sum + d.solved, 0);
  const lastWs = getLastWorkspace();
  const bookmarkCount = getQuestionBookmarks().length;

  const sig = JSON.stringify({
    rec,
    countdown,
    todaySolved,
    weekTotal,
    lastWs,
    bookmarkCount,
    datePickerOpen: _datePickerOpen
  });
  if (sig === _lastCoachRenderSig && deck.dataset.hydrated === "1") return;
  _lastCoachRenderSig = sig;
  deck.dataset.hydrated = "1";

  let countdownTitle = "No Exam Date Set";
  let countdownSub = `Daily target: ${dailyGoal} Qs · Set your exam date to pace prep`;
  if (countdown.hasDate) {
    if (countdown.daysLeft > 0) {
      countdownTitle = `D-${countdown.daysLeft} Days`;
      countdownSub = `Target: ${countdown.targetDateStr} · ${dailyGoal} Qs/day pace`;
    } else if (countdown.daysLeft === 0) {
      countdownTitle = "Exam Day!";
      countdownSub = `Target: ${countdown.targetDateStr} · Light confidence review`;
    } else {
      countdownTitle = "Date Passed";
      countdownSub = "Update your target exam date to recalibrate pacing";
    }
  }

  deck.innerHTML = `
    <div class="coach-deck-grid">
      <div class="coach-col coach-col-action">
        <div class="coach-col-head">
          <span class="badge badge-accent coach-priority-badge">${safeHTML(rec.badge)}</span>
          <span class="coach-eyebrow">NEXT BEST ACTION</span>
        </div>
        <h2 class="coach-action-title">${safeHTML(rec.title)}</h2>
        <p class="coach-action-reason">${safeHTML(rec.reason)}</p>
        <div class="coach-action-row">
          <button type="button" id="btnCoachPrimaryAction" class="btn btn-primary coach-primary-btn" data-coach-action="${safeHTML(rec.action)}" data-coach-meta="${safeHTML(String(rec.meta ?? ""))}">${safeHTML(rec.ctaLabel)}</button>
          <button type="button" id="btnCoachV2Drill" class="btn btn-secondary coach-secondary-btn">v2.0 Feb 3 Drill</button>
          ${bookmarkCount > 0 ? `<button type="button" id="btnCoachBookmarks" class="btn btn-secondary coach-secondary-btn">Saved (${bookmarkCount})</button>` : ""}
          ${lastWs ? `<button type="button" id="btnCoachResumeLast" class="btn btn-secondary coach-secondary-btn" data-page="${safeHTML(lastWs.page)}">Resume ${safeHTML(lastWs.label)}</button>` : ""}
        </div>
      </div>

      <div class="coach-col coach-col-countdown">
        <div class="coach-col-head">
          <span class="coach-eyebrow">EXAM COUNTDOWN &amp; GOAL</span>
          <button type="button" id="btnCoachSetDate" class="coach-inline-link" aria-expanded="${_datePickerOpen ? "true" : "false"}">${countdown.hasDate ? "Edit Date" : "Set Date"}</button>
        </div>
        <div class="coach-countdown-val">${safeHTML(countdownTitle)}</div>
        <p class="coach-countdown-sub">${safeHTML(countdownSub)}</p>
        <div class="coach-goal-block">
          <div class="coach-goal-meta">
            <span>Today's Progress</span>
            <strong>${todaySolved} / ${dailyGoal} Qs (${goalPct}%)</strong>
          </div>
          <div class="progress coach-goal-track" role="progressbar" aria-valuenow="${goalPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Daily study goal progress">
            <div class="coach-goal-fill" style="width: ${goalPct}%;"></div>
          </div>
        </div>
        <div id="coachDatePopover" class="coach-date-popover${_datePickerOpen ? "" : " hidden"}">
          <div class="coach-date-presets" role="group" aria-label="Quick exam countdown presets">
            <button type="button" class="coach-preset-btn" data-coach-days="30">30 Days</button>
            <button type="button" class="coach-preset-btn" data-coach-days="60">60 Days</button>
            <button type="button" class="coach-preset-btn" data-coach-days="90">90 Days</button>
          </div>
          <div class="coach-date-custom">
            <label for="coachExamDateInput" class="sr-only">Custom CCNA exam date</label>
            <input type="date" id="coachExamDateInput" value="${safeHTML(countdown.targetDateStr || getDateOffsetStr(60))}" min="${safeHTML(getLocalDateStr())}" />
            <button type="button" id="btnCoachSaveDate" class="btn btn-primary btn-sm">Save</button>
          </div>
        </div>
      </div>

      <div class="coach-col coach-col-activity">
        <div class="coach-col-head">
          <span class="coach-eyebrow">7-DAY ACTIVITY</span>
          <span class="coach-week-total">${weekTotal} Qs</span>
        </div>
        <div class="coach-sparkbar" role="img" aria-label="7-day study activity: ${weekTotal} questions solved this week">
          ${activity
            .map((d) => {
              const pct = d.solved > 0 ? Math.max(14, Math.round((d.solved / maxBar) * 100)) : 6;
              const metGoal = d.solved >= dailyGoal;
              return `
                <div class="coach-bar-col${d.isToday ? " is-today" : ""}${metGoal ? " is-goal-met" : ""}" title="${safeHTML(d.dateStr)}: ${d.solved} Qs solved">
                  <div class="coach-bar-track">
                    <div class="coach-bar-fill" style="height: ${pct}%;"></div>
                  </div>
                  <span class="coach-bar-day">${safeHTML(d.label.slice(0, 2))}</span>
                </div>
              `;
            })
            .join("")}
        </div>
        <div class="coach-activity-foot">
          <span>Offline-first telemetry</span>
          <button type="button" class="coach-inline-link" data-page="analytics">Full Analytics →</button>
        </div>
      </div>
    </div>
  `;
}

export function wireStudyCoachEvents(handlers = {}) {
  _coachHandlers = { ..._coachHandlers, ...handlers };
  if (_coachBound) return;
  _coachBound = true;

  const deck = byId("studyCoachDeck");
  if (!deck) return;

  deck.addEventListener("click", async (e) => {
    const primaryBtn = e.target.closest("#btnCoachPrimaryAction");
    if (primaryBtn) {
      playNetSound("click");
      const action = primaryBtn.dataset.coachAction;
      const meta = primaryBtn.dataset.coachMeta;
      if (action === "resume") {
        _coachHandlers.resumeSavedSession?.();
      } else if (action === "missed") {
        _coachHandlers.startSession?.("missed");
      } else if (action === "daily") {
        _coachHandlers.startSession?.("daily");
      } else if (action === "domain" && meta) {
        if (typeof _coachHandlers.startDomainDrill === "function") {
          _coachHandlers.startDomainDrill(meta);
        } else if (typeof window.startDomainDrill === "function") {
          window.startDomainDrill(meta);
        } else {
          _coachHandlers.startSession?.("smart");
        }
      } else if (action === "labs") {
        _coachHandlers.setPage?.("labs");
        const labMod = await _coachHandlers.ensureLabsInit?.();
        const targetId = Number(meta);
        if (labMod && targetId >= 1 && targetId <= 10) {
          labMod.loadLab(targetId);
        }
      } else {
        _coachHandlers.startSession?.("study");
      }
      return;
    }

    const v2Btn = e.target.closest("#btnCoachV2Drill");
    if (v2Btn) {
      playNetSound("click");
      if (typeof _coachHandlers.startV2DrillSession === "function") {
        _coachHandlers.startV2DrillSession(20);
      } else if (typeof window.startV2DrillSession === "function") {
        window.startV2DrillSession(20);
      }
      return;
    }

    const bookmarkBtn = e.target.closest("#btnCoachBookmarks");
    if (bookmarkBtn) {
      playNetSound("click");
      if (typeof _coachHandlers.startBookmarkSession === "function") {
        _coachHandlers.startBookmarkSession();
      } else if (typeof window.startBookmarkSession === "function") {
        window.startBookmarkSession();
      }
      return;
    }

    const setDateBtn = e.target.closest("#btnCoachSetDate");
    if (setDateBtn) {
      playNetSound("click");
      _datePickerOpen = !_datePickerOpen;
      _lastCoachRenderSig = "";
      renderStudyCoachDeck();
      if (_datePickerOpen) {
        byId("coachExamDateInput")?.focus();
      }
      return;
    }

    const presetBtn = e.target.closest(".coach-preset-btn");
    if (presetBtn) {
      playNetSound("click");
      const days = Number(presetBtn.dataset.coachDays) || 60;
      const target = getDateOffsetStr(days);
      setExamTargetDate(target);
      showToast(`Exam countdown set to D-${days} (${target})`, "ok", 2600);
      return;
    }

    const saveDateBtn = e.target.closest("#btnCoachSaveDate");
    if (saveDateBtn) {
      playNetSound("click");
      const inp = byId("coachExamDateInput");
      const val = inp?.value || "";
      if (setExamTargetDate(val)) {
        showToast(`Exam countdown saved (${val})`, "ok", 2600);
      } else {
        showToast("Please pick a valid target exam date.", "warn", 2600);
      }
    }
  });
}
