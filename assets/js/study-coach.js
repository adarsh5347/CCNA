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
  if (completedLabs.length < 13) {
    let nextLabId = 1;
    for (let id = 1; id <= 13; id++) {
      if (!completedLabs.includes(id)) {
        nextLabId = id;
        break;
      }
    }
    return {
      badge: "HANDS-ON CLI",
      title: `Configure Virtual IOS Lab #${nextLabId}`,
      reason: `${completedLabs.length}/13 Cisco IOS labs completed — build command muscle memory.`,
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
        if (labMod && targetId >= 1 && targetId <= 13) {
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

  initHomeQuickWarmup();
}

// ─── Zero-Friction Instant CCNA v2.0 Warmup Card (#homeQuickWarmup) ───────────
// Self-contained 5-question micro-quiz so mobile visitors can test themselves in
// 3 seconds without eagerly loading the 1 MiB question bank on initial Home boot.
const WARMUP_QUESTIONS = [
  {
    obj: "v2.0 · 3.3 OSPFv3",
    stem: "An IPv6-only router has zero IPv4 addresses configured. What must you set before single-area OSPFv3 will start?",
    opts: [
      "A 128-bit IPv6 address under router-id",
      "A manual 32-bit router-id (e.g., 1.1.1.1)",
      "A network 2001:DB8::/32 area 0 line",
      "OSPFv2 process 1 on Loopback0 first"
    ],
    ans: 1,
    why: "OSPFv3 routes IPv6 natively but still requires a 32-bit dotted-decimal Router ID. Without any IPv4 interface IPs, you must configure router-id manually under ipv6 router ospf."
  },
  {
    obj: "v2.0 · 1.6 Client Triage",
    stem: "A Windows PC shows IP 169.254.48.119 and a blank Default Gateway in ipconfig. What does this immediately indicate?",
    opts: [
      "The workstation failed to receive a DHCP lease (APIPA)",
      "The DNS server returned NXDOMAIN for the gateway",
      "The Ethernet cable is physically unplugged",
      "An IPv6 SLAAC router advertisement took precedence"
    ],
    ans: 0,
    why: "169.254.0.0/16 is RFC 3927 APIPA. It appears when Layer 1/2 link is up but no DHCP server responded — check VLAN assignment, DHCP Snooping trust, or ip helper-address."
  },
  {
    obj: "v2.0 · 4.2 Secure Transfer",
    stem: "Which two file-transfer protocols encrypt Cisco IOS-XE image and config backups over SSH TCP port 22?",
    opts: [
      "TFTP (UDP 69) and passive FTP (TCP 21)",
      "SFTP and SCP running over SSH TCP port 22",
      "HTTP GET (TCP 80) and SNMPv2c traps",
      "Telnet (TCP 23) and Syslog (UDP 514)"
    ],
    ans: 1,
    why: "CCNA v2.0 emphasizes SFTP and SCP over SSH (TCP 22) for authenticated, encrypted configuration and software image transfers instead of cleartext TFTP or FTP."
  },
  {
    obj: "v2.0 · 5.1 AI Output Audit",
    stem: "A digital network assistant suggests 'network 10.40.20.0 255.255.255.0 area 0' under router ospf 1. What error must you catch?",
    opts: [
      "OSPF process ID 1 is invalid for Area 0",
      "It omitted no auto-summary for classless OSPF",
      "It used a subnet mask instead of wildcard 0.0.0.255",
      "OSPF network statements require a /32 mask only"
    ],
    ans: 2,
    why: "Always verify AI-generated CLI snippets: Cisco OSPF network statements expect a wildcard mask (0.0.0.255 for /24), not a standard subnet mask (255.255.255.0)."
  },
  {
    obj: "v2.0 · 4.7 L2 Hardening",
    stem: "Which Layer 2 switch feature stops a rogue laptop from sending spoofed ICMPv6 Router Advertisements to hijack IPv6 traffic?",
    opts: [
      "Dynamic ARP Inspection (DAI)",
      "STP Root Guard on access ports",
      "IPv4 DHCP Snooping rate limiting",
      "IPv6 RA Guard (device-role host)"
    ],
    ans: 3,
    why: "IPv6 does not use ARP. Attaching an IPv6 RA Guard policy with device-role host to untrusted access ports drops spoofed ICMPv6 Type 134 Router Advertisements at Layer 2."
  }
];

let _warmupIdx = 0;
let _warmupBound = false;

function renderHomeQuickWarmup() {
  const card = byId("homeQuickWarmup");
  if (!card) return;
  const q = WARMUP_QUESTIONS[_warmupIdx] || WARMUP_QUESTIONS[0];
  const objEl = byId("homeWarmupObj");
  const cntEl = byId("homeWarmupCount");
  const stemEl = byId("homeWarmupHeading");
  const optsEl = byId("homeWarmupOpts");
  const fbEl = byId("homeWarmupFeedback");
  if (objEl) objEl.textContent = q.obj;
  if (cntEl) cntEl.textContent = `${_warmupIdx + 1} / ${WARMUP_QUESTIONS.length}`;
  if (stemEl) stemEl.textContent = q.stem;
  if (optsEl) {
    const letters = ["A", "B", "C", "D"];
    optsEl.innerHTML = q.opts
      .map(
        (txt, i) =>
          `<button type="button" class="warmup-opt" data-warmup-opt="${i}"><span class="warmup-opt-key">${letters[i]}</span><span class="warmup-opt-txt">${safeHTML(txt)}</span></button>`
      )
      .join("");
  }
  if (fbEl) {
    fbEl.classList.add("hidden");
    fbEl.classList.remove("is-ok", "is-bad");
    fbEl.innerHTML = "";
  }
}

export function initHomeQuickWarmup() {
  if (_warmupBound) return;
  const card = byId("homeQuickWarmup");
  if (!card) return;
  _warmupBound = true;

  card.addEventListener("click", (e) => {
    const nextBtn = e.target.closest("#btnWarmupNext");
    if (nextBtn) {
      playNetSound("click");
      _warmupIdx = (_warmupIdx + 1) % WARMUP_QUESTIONS.length;
      renderHomeQuickWarmup();
      return;
    }

    const launchBtn = e.target.closest("#btnWarmupLaunchV2");
    if (launchBtn) {
      playNetSound("click");
      if (typeof _coachHandlers.startV2DrillSession === "function") {
        _coachHandlers.startV2DrillSession(20);
      } else if (typeof window.startV2DrillSession === "function") {
        window.startV2DrillSession(20);
      }
      return;
    }

    const optBtn = e.target.closest(".warmup-opt");
    if (!optBtn || optBtn.disabled) return;
    const picked = Number(optBtn.dataset.warmupOpt);
    const q = WARMUP_QUESTIONS[_warmupIdx] || WARMUP_QUESTIONS[0];
    const ok = picked === q.ans;
    playNetSound(ok ? "success" : "block");

    const allBtns = [...card.querySelectorAll(".warmup-opt")];
    allBtns.forEach((b, idx) => {
      b.disabled = true;
      if (idx === q.ans) b.classList.add("is-correct");
      else if (idx === picked && !ok) b.classList.add("is-wrong");
    });

    const fbEl = byId("homeWarmupFeedback");
    if (fbEl) {
      const letters = ["A", "B", "C", "D"];
      fbEl.className = `warmup-feedback ${ok ? "is-ok" : "is-bad"}`;
      fbEl.innerHTML = `
        <div class="warmup-fb-status">${ok ? "✓ Correct!" : `✕ Incorrect — Correct answer is ${letters[q.ans]}`}</div>
        <p class="warmup-fb-why">${safeHTML(q.why)}</p>
        <div class="warmup-fb-actions">
          <button type="button" id="btnWarmupNext" class="btn btn-secondary btn-sm">Next Warmup (${((_warmupIdx + 1) % WARMUP_QUESTIONS.length) + 1}/${WARMUP_QUESTIONS.length}) →</button>
          <button type="button" id="btnWarmupLaunchV2" class="btn btn-primary btn-sm">Launch Full v2.0 Drill →</button>
        </div>
      `;
    }
  });
}
