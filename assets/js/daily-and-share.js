import { state, byId, safeSetStorage, showToast, getLevelInfo, playNetSound } from "./core.js?v=78";
import { blueprint } from "./bank-meta.js?v=93";
import { ORIGIN } from "./routes.js?v=78";
import {
  getLocalDateStr,
  getCalendarDayDiff,
  getDisplayStreak
} from "./streak.js?v=78";

const DAILY_STORAGE_KEY = "ccna_daily_challenge_v1";

function hashDateSeed(dateStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function loadDailyStore() {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && parsed.dates && typeof parsed.dates === "object") {
      return parsed;
    }
  } catch {}
  return { dates: {} };
}

function saveDailyStore(store) {
  const keys = Object.keys(store.dates || {}).sort().slice(-90);
  const trimmed = { dates: {} };
  keys.forEach((k) => { trimmed.dates[k] = store.dates[k]; });
  safeSetStorage(localStorage, DAILY_STORAGE_KEY, JSON.stringify(trimmed));
}

export function getTodayDailyRecord() {
  const today = getLocalDateStr();
  const store = loadDailyStore();
  return store.dates[today] || null;
}

export function getDailyChallengeStreak() {
  const store = loadDailyStore();
  const completedDates = Object.keys(store.dates || {}).sort().reverse();
  if (completedDates.length === 0) return 0;

  const today = getLocalDateStr();
  const firstDiff = getCalendarDayDiff(completedDates[0], today);
  if (firstDiff !== 0 && firstDiff !== 1) return 0;

  let streak = 1;
  for (let i = 1; i < completedDates.length; i++) {
    if (getCalendarDayDiff(completedDates[i], completedDates[i - 1]) === 1) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Deterministically selects 5 balanced CCNA questions for a given calendar date.
 */
export function selectDailyChallengeQuestions(bank, dateStr = getLocalDateStr()) {
  if (!Array.isArray(bank) || bank.length === 0) return [];
  const sorted = [...bank].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const rng = mulberry32(hashDateSeed(`netops-daily-${dateStr}`));

  const byDomain = new Map();
  blueprint.forEach((b) => byDomain.set(b.name, []));
  sorted.forEach((q) => {
    const arr = byDomain.get(q.domain);
    if (arr) arr.push(q);
  });

  // Pick 5 distinct blueprint domains deterministically, then 1 question from each
  const domainNames = blueprint.map((b) => b.name).filter((n) => (byDomain.get(n) || []).length > 0);
  for (let i = domainNames.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [domainNames[i], domainNames[j]] = [domainNames[j], domainNames[i]];
  }

  const picked = [];
  const usedIds = new Set();
  for (const dom of domainNames.slice(0, 5)) {
    const pool = byDomain.get(dom) || [];
    if (pool.length === 0) continue;
    const choice = pool[Math.floor(rng() * pool.length)];
    if (choice && !usedIds.has(choice.id)) {
      picked.push(choice);
      usedIds.add(choice.id);
    }
  }

  while (picked.length < 5 && picked.length < sorted.length) {
    const candidate = sorted[Math.floor(rng() * sorted.length)];
    if (candidate && !usedIds.has(candidate.id)) {
      picked.push(candidate);
      usedIds.add(candidate.id);
    }
  }
  return picked;
}

export function formatDailyShareText(record) {
  if (!record) return "";
  const grid = (record.marks || []).map((ok) => (ok ? "🟩" : "🟥")).join("");
  const streak = getDailyChallengeStreak();
  const streakPart = streak > 1 ? ` · 🔥 ${streak}-day daily streak` : "";
  return [
    `NetOps Command · CCNA 200-301 Daily (${record.date})`,
    `Score: ${record.score}/${record.total} (${record.pct}%)${streakPart}`,
    grid,
    `Try today's 5-question sprint free: ${ORIGIN}`
  ].join("\n");
}

export function recordDailyChallengeResult(marks, elapsedSec = 0) {
  const today = getLocalDateStr();
  const total = marks.length || 5;
  const score = marks.filter(Boolean).length;
  const pct = Math.round((score / total) * 100);
  const record = { date: today, score, total, pct, marks, timeSec: elapsedSec };

  const store = loadDailyStore();
  store.dates[today] = record;
  saveDailyStore(store);
  renderDailyChallengeCard();
  return record;
}

export async function copyDailyShareResult(record = getTodayDailyRecord()) {
  if (!record) {
    showToast("Complete today's 5-question challenge first to share your score grid.", "info");
    return;
  }
  const text = formatDailyShareText(record);
  const isTouchMobile = window.matchMedia?.("(pointer: coarse)")?.matches || window.innerWidth <= 768;
  if (isTouchMobile && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "NetOps Command — CCNA Daily 5", text });
      playNetSound("success");
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      playNetSound("success");
      showToast("Daily challenge result copied to clipboard!", "ok", 3200);
      return;
    }
  } catch {}
  showToast("Copy unavailable in this browser context.", "warn");
}

export function renderDailyChallengeCard() {
  const statusEl = byId("dailyChallengeStatus");
  const gridEl = byId("dailyChallengeGrid");
  const streakEl = byId("dailyChallengeStreak");
  const startBtn = byId("btnStartDailyChallenge");
  const shareBtn = byId("btnShareDailyResult");
  const dateEl = byId("dailyChallengeDate");
  if (!statusEl) return;

  const today = getLocalDateStr();
  const record = getTodayDailyRecord();
  const streak = getDailyChallengeStreak();

  if (dateEl) dateEl.textContent = today;
  if (streakEl) {
    streakEl.textContent = streak > 0 ? `🔥 ${streak}-day daily streak` : "Daily Sprint";
  }

  if (record) {
    statusEl.textContent = `Completed · ${record.score}/${record.total} (${record.pct}%)`;
    if (gridEl) {
      gridEl.innerHTML = (record.marks || [])
        .map((ok, i) => `<span class="daily-dot ${ok ? "is-ok" : "is-bad"}" aria-label="Question ${i + 1}: ${ok ? "Correct" : "Incorrect"}"></span>`)
        .join("");
    }
    if (startBtn) startBtn.textContent = "Replay Today's 5";
    if (shareBtn) shareBtn.classList.remove("hidden");
  } else {
    statusEl.textContent = "5 Blueprint Questions · 8 Mins · Same set for all engineers today";
    if (gridEl) {
      gridEl.innerHTML = `<span class="daily-dot"></span><span class="daily-dot"></span><span class="daily-dot"></span><span class="daily-dot"></span><span class="daily-dot"></span>`;
    }
    if (startBtn) startBtn.textContent = "Start Daily 5";
    if (shareBtn) shareBtn.classList.add("hidden");
  }
}

/* ─── Shareable Readiness Score Card (1200×630 PNG + Text Summary) ─── */
function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function downloadReadinessCardPNG({ readinessScore, passProbability, readinessLabel, calcDomainAccuracy }) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    showToast("Canvas export is unavailable in this browser.", "warn");
    return;
  }

  const score = readinessScore();
  const prob = passProbability();
  const tier = readinessLabel(score);
  const domAcc = calcDomainAccuracy();
  const streak = getDisplayStreak();
  const lvl = getLevelInfo(state.analytics.xp || 0, score);
  const solved = state.analytics.totalQ || 0;
  const labsDone = state.analytics.labsCompleted || 0;
  const today = getLocalDateStr();

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, "#070b14");
  bg.addColorStop(1, "#0d1526");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle NOC grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1200; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 630); ctx.stroke();
  }
  for (let y = 0; y <= 630; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1200, y); ctx.stroke();
  }

  // Outer precision frame
  drawRoundedRect(ctx, 28, 28, 1144, 574, 24);
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Header
  ctx.fillStyle = "#38bdf8";
  ctx.font = "600 16px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.fillText("NETOPS COMMAND // CCNA 200-301 READINESS REPORT", 64, 78);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 15px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.textAlign = "right";
  ctx.fillText(today, 1136, 78);
  ctx.textAlign = "left";

  // Left card: Readiness Ring & KPIs
  const cx = 195;
  const cy = 248;
  const rad = 86;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
  ctx.lineWidth = 16;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.min(100, Math.max(0, score))) / 100);
  ctx.strokeStyle = score >= 80 ? "#10b981" : score >= 55 ? "#38bdf8" : "#f59e0b";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 50px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${score}%`, cx, cy + 12);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 14px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.fillText("READINESS", cx, cy + 38);
  ctx.textAlign = "left";

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(tier, 72, 392);
  ctx.fillStyle = "#34d399";
  ctx.font = "600 16px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.fillText(`Est. Pass Probability: ${prob}%`, 72, 422);

  // KPI mini pills
  const kpis = [
    { k: "QUESTIONS", v: `${solved}` },
    { k: "STREAK", v: `${streak}d` },
    { k: "IOS LABS", v: `${labsDone}/10` },
    { k: "RANK", v: `Lvl ${lvl.level}` }
  ];
  kpis.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 72 + col * 164;
    const by = 446 + row * 56;
    drawRoundedRect(ctx, bx, by, 152, 44, 10);
    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Consolas, monospace";
    ctx.fillText(item.k, bx + 12, by + 18);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(item.v, bx + 12, by + 36);
  });

  // Right column: 6 Blueprint Domains
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText("CCNA 200-301 Blueprint Domains", 456, 148);

  const barX = 456;
  const barW = 672;
  blueprint.forEach((b, idx) => {
    const y = 186 + idx * 62;
    const pct = Math.max(0, Math.min(100, domAcc[b.name] || 0));
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`${b.name} (${b.weight}%)`, barX, y);

    ctx.textAlign = "right";
    ctx.fillStyle = pct >= 80 ? "#34d399" : pct >= 55 ? "#38bdf8" : "#fbbf24";
    ctx.font = "700 16px ui-monospace, SFMono-Regular, Consolas, monospace";
    ctx.fillText(`${pct}%`, barX + barW, y);
    ctx.textAlign = "left";

    drawRoundedRect(ctx, barX, y + 12, barW, 14, 7);
    ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
    ctx.fill();

    if (pct > 0) {
      drawRoundedRect(ctx, barX, y + 12, Math.max(14, (barW * pct) / 100), 14, 7);
      ctx.fillStyle = pct >= 80 ? "#10b981" : pct >= 55 ? "#0ea5e9" : "#f59e0b";
      ctx.fill();
    }
  });

  // Footer
  ctx.fillStyle = "#64748b";
  ctx.font = "500 14px ui-monospace, SFMono-Regular, Consolas, monospace";
  ctx.fillText(`${ORIGIN.replace(/^https?:\/\//, "")}  ·  100% Free CCNA 200-301 Prep Engine`, 64, 578);

  const fileName = `netops-ccna-readiness-${today}.png`;
  const isTouchMobile = window.matchMedia?.("(pointer: coarse)")?.matches || window.innerWidth <= 768;
  if (isTouchMobile && typeof navigator.share === "function" && typeof canvas.toBlob === "function") {
    canvas.toBlob(async (blob) => {
      if (blob) {
        try {
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "NetOps Command — CCNA Readiness Card",
              text: `My CCNA 200-301 Readiness is ${score}% (${tier}) on NetOps Command! ${ORIGIN}`,
              files: [file]
            });
            playNetSound("success");
            return;
          }
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }
      const a = document.createElement("a");
      a.download = fileName;
      a.href = canvas.toDataURL("image/png");
      a.click();
      playNetSound("success");
      showToast("Readiness score card PNG downloaded!", "ok", 3200);
    }, "image/png");
    return;
  }

  const a = document.createElement("a");
  a.download = fileName;
  a.href = canvas.toDataURL("image/png");
  a.click();
  playNetSound("success");
  showToast("Readiness score card PNG downloaded!", "ok", 3200);
}

export async function copyReadinessSummaryText({ readinessScore, passProbability, readinessLabel, calcDomainAccuracy }) {
  const score = readinessScore();
  const prob = passProbability();
  const tier = readinessLabel(score);
  const domAcc = calcDomainAccuracy();
  const streak = getDisplayStreak();
  const solved = state.analytics.totalQ || 0;
  const labsDone = state.analytics.labsCompleted || 0;

  const text = [
    `NetOps Command · CCNA 200-301 Readiness: ${score}% (${tier})`,
    `Est. Pass Probability: ${prob}% · ${solved} Qs Solved · ${labsDone}/10 IOS Labs · 🔥 ${streak}d Streak`,
    ...blueprint.map((b) => `• ${b.name}: ${domAcc[b.name] || 0}%`),
    `Practice free: ${ORIGIN}`
  ].join("\n");

  const isTouchMobile = window.matchMedia?.("(pointer: coarse)")?.matches || window.innerWidth <= 768;
  if (isTouchMobile && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "NetOps Command — CCNA Readiness", text });
      playNetSound("success");
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      playNetSound("success");
      showToast("Readiness summary copied to clipboard!", "ok", 3000);
      return;
    }
  } catch {}
  showToast("Clipboard unavailable — use Download Card PNG instead.", "info");
}
