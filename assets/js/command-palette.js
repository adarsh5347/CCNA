import { byId, safeHTML, playNetSound, showToast } from "./core.js?v=78";
import { labs } from "./labs.js?v=77";
import { ccnaVideos } from "./videos.js?v=77";

let _indexBuilt = false;
let _items = [];
let _filtered = [];
let _activeIdx = 0;
let _activeFilter = "all";
let _bound = false;
let _prevFocus = null;
let _handlers = {};

export function registerCommandPaletteHandlers(handlers = {}) {
  _handlers = { ..._handlers, ...handlers };
}

async function ensureSearchIndex() {
  if (_indexBuilt) return _items;
  _indexBuilt = true;

  const built = [
    {
      id: "act-daily",
      category: "actions",
      badge: "Action",
      title: "Start Daily 5-Question CCNA Challenge",
      meta: "Today's deterministic 5-question sprint across blueprint domains",
      keywords: "daily challenge sprint 5 questions today",
      run: () => _handlers.startDailyChallenge?.()
    },
    {
      id: "act-study",
      category: "actions",
      badge: "Action",
      title: "Start Study Mode (40 Questions)",
      meta: "Instant explanations and chapter references",
      keywords: "study practice quiz questions feedback",
      run: () => _handlers.startSession?.("study")
    },
    {
      id: "act-v2-drill",
      category: "actions",
      badge: "v2.0 New",
      title: "CCNA 200-301 v2.0 (Feb 3) New Topics Drill",
      meta: "OSPFv3, Agentic AI, PCAP, SFTP/SCP, TACACS+, Storm Control & RA Guard",
      keywords: "v2 v2.0 feb 3 ospfv3 ai agentic pcap sftp scp tacacs storm control ra guard new blueprint",
      run: () => window.startV2DrillSession?.(20)
    },
    {
      id: "act-bookmarks",
      category: "actions",
      badge: "Action",
      title: "Review Saved Bookmarked Questions",
      meta: "Drill your personally bookmarked high-yield CCNA cram deck",
      keywords: "bookmarks saved star cram review deck favorites",
      run: () => window.startBookmarkSession?.()
    },
    {
      id: "act-exam",
      category: "actions",
      badge: "Action",
      title: "Launch 120-Question CCNA Certification Exam",
      meta: "Full 120-minute timed simulation",
      keywords: "exam certification mock test 120",
      run: () => byId("startExam")?.click()
    },
    {
      id: "act-subnet",
      category: "actions",
      badge: "Action",
      title: "Open Subnetting Trainer & VLSM Calculator",
      meta: "CIDR math, 32-bit binary grid, timed arcade",
      keywords: "subnet vlsm cidr ipv4 mask calculator",
      run: () => _handlers.setPage?.("subnet")
    },
    {
      id: "act-analytics",
      category: "actions",
      badge: "Action",
      title: "Open Readiness Analytics & Share Card",
      meta: "6-domain telemetry, exam date planner, PNG score card",
      keywords: "analytics readiness score share card export",
      run: () => _handlers.setPage?.("analytics")
    },
    {
      id: "act-theme",
      category: "actions",
      badge: "Action",
      title: "Toggle Dark / Light Theme",
      meta: "Switch workspace appearance immediately",
      keywords: "theme dark light mode appearance",
      run: () => byId("btnThemeToggle")?.click()
    },
    {
      id: "act-sound",
      category: "actions",
      badge: "Action",
      title: "Toggle Sound Effects (Mute / Unmute)",
      meta: "Enable or silence interface and quiz audio cues",
      keywords: "sound audio mute unmute volume feedback",
      run: () => byId("btnMuteToggle")?.click()
    },
    {
      id: "act-labs",
      category: "actions",
      badge: "Action",
      title: "Open Virtual IOS Labs Workstation",
      meta: "13 guided, challenge, and exam-mode Cisco IOS CLI labs (including v2.0 OSPFv3, AAA & RA Guard)",
      keywords: "labs ios cli router switch packet simulator",
      run: () => _handlers.setPage?.("labs")
    },
    {
      id: "act-videos",
      category: "actions",
      badge: "Action",
      title: "Open Video Library (126 Lessons)",
      meta: "Curated CCNA domain-filtered video lectures with watched tracking",
      keywords: "videos lectures watch course jeremy",
      run: () => _handlers.setPage?.("videos")
    },
    {
      id: "act-support",
      category: "actions",
      badge: "Action",
      title: "Open Support Desk & Help",
      meta: "Submit an issue report or inspect local diagnostics",
      keywords: "support help bug issue contact ticket",
      run: () => _handlers.setPage?.("support")
    },
    {
      id: "act-account",
      category: "actions",
      badge: "Action",
      title: "Open My Account & Cloud Sync",
      meta: "Google Sign-In, sync status, and backup portability",
      keywords: "account profile login sync cloud backup",
      run: () => _handlers.setPage?.("account")
    }
  ];

  // 13 Virtual IOS Labs
  labs.forEach((lab) => {
    built.push({
      id: `lab-${lab.id}`,
      category: "labs",
      badge: `Lab ${lab.id}`,
      title: lab.title,
      meta: `${lab.domain} · ${lab.difficulty} · ${lab.commands?.length || 0} IOS commands`,
      keywords: `${lab.domain} ${lab.scenario} ${(lab.commands || []).map((c) => c.cmd).join(" ")}`,
      run: () => {
        _handlers.setPage?.("labs");
        _handlers.openLab?.(lab.id);
      }
    });
  });

  // 126 Video Lessons
  ccnaVideos.forEach((v) => {
    built.push({
      id: `vid-${v.id}`,
      category: "videos",
      badge: "Video",
      title: v.title,
      meta: `${v.domain} · ${v.topic} · ${v.duration}`,
      keywords: `${v.domain} ${v.topic} video lesson jeremy`,
      run: () => {
        _handlers.setPage?.("videos");
        _handlers.playVideo?.(v.youtubeId, v.title, v.id);
      }
    });
  });

  // Lazy-load 48 Study Guide chapters, 324+ CLI commands, and 436 glossary terms
  try {
    const mod = await import("./guide/index.js?v=77");
    const guide = mod.studyGuide || [];
    const seenCmds = new Set();
    const seenTerms = new Set();

    guide.forEach((ch) => {
      built.push({
        id: `ch-${ch.id}`,
        category: "chapters",
        badge: `Vol ${ch.volume} · Ch ${ch.chapter}`,
        title: ch.title,
        meta: `${ch.domain} · ${(ch.commands || []).length} commands · ${(ch.keyTerms || []).length} terms`,
        keywords: `${ch.domain} ${ch.summary || ""} ${(ch.examTips || []).join(" ")}`,
        run: async () => {
          await _handlers.openGuideChapter?.(ch.id);
        }
      });

      (ch.commands || []).forEach((c, idx) => {
        const key = `${c.cmd}|${c.mode || ""}`.toLowerCase();
        if (seenCmds.has(key)) return;
        seenCmds.add(key);
        built.push({
          id: `cmd-${ch.id}-${idx}`,
          category: "commands",
          badge: c.mode || "IOS CLI",
          title: c.cmd,
          meta: `${c.purpose || ""} · Ch ${ch.chapter} (${ch.title})`,
          keywords: `${c.cmd} ${c.purpose || ""} ${c.mode || ""} ${ch.domain}`,
          isCode: true,
          run: async () => {
            await _handlers.openGuideTabWithSearch?.("commands", c.cmd);
          }
        });
      });

      (ch.keyTerms || []).forEach((t, idx) => {
        const termName = typeof t === "string" ? t : t.term;
        const termDef = typeof t === "string" ? "" : (t.def || t.definition || "");
        if (!termName) return;
        const key = termName.toLowerCase();
        if (seenTerms.has(key)) return;
        seenTerms.add(key);
        built.push({
          id: `term-${ch.id}-${idx}`,
          category: "glossary",
          badge: "Glossary",
          title: termName,
          meta: termDef ? `${termDef.slice(0, 110)}${termDef.length > 110 ? "…" : ""}` : `Ch ${ch.chapter} · ${ch.domain}`,
          keywords: `${termName} ${termDef} ${ch.domain}`,
          run: async () => {
            await _handlers.openGuideTabWithSearch?.("glossary", termName);
          }
        });
      });
    });
  } catch (err) {
    console.warn("Command palette could not load study guide index:", err);
  }

  _items = built.map((item) => ({
    ...item,
    _haystack: `${item.title} ${item.meta} ${item.badge} ${item.keywords || ""}`.toLowerCase(),
    _titleLower: String(item.title || "").toLowerCase()
  }));
  return _items;
}

function scoreItem(item, tokens, rawQuery) {
  if (!rawQuery) return 1;
  if (!tokens.every((t) => item._haystack.includes(t))) return 0;
  let score = 10;
  if (item._titleLower === rawQuery) score += 100;
  else if (item._titleLower.startsWith(rawQuery)) score += 60;
  else if (item._titleLower.includes(rawQuery)) score += 35;
  if (item.category === "actions") score += 8;
  if (item.category === "chapters" || item.category === "labs") score += 6;
  return score;
}

function highlightMatch(text, tokens) {
  const safe = safeHTML(String(text || ""));
  if (!tokens || tokens.length === 0) return safe;
  const escaped = [...new Set(tokens.filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))];
  if (escaped.length === 0) return safe;
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  return safe.replace(re, `<mark class="cmd-hl">$1</mark>`);
}

function renderResults(query = "") {
  const listEl = byId("cmdPaletteResults");
  const countEl = byId("cmdPaletteCount");
  if (!listEl) return;

  const raw = query.trim().toLowerCase();
  const tokens = raw ? raw.split(/\s+/).filter(Boolean) : [];

  const pool = _activeFilter === "all"
    ? _items
    : _items.filter((i) => i.category === _activeFilter);

  if (!raw) {
    _filtered = pool.slice(0, 30);
  } else {
    _filtered = pool
      .map((item) => ({ item, score: scoreItem(item, tokens, raw) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((x) => x.item);
  }

  _activeIdx = 0;
  if (countEl) {
    countEl.textContent = raw
      ? `${_filtered.length} match${_filtered.length === 1 ? "" : "es"}`
      : `${pool.length} indexed items`;
  }

  if (_filtered.length === 0) {
    const scopeLabel = _activeFilter === "all" ? "chapters, IOS commands, glossary terms, videos, or labs" : `${safeHTML(_activeFilter)}`;
    listEl.innerHTML = `<div class="cmd-palette-empty">No matching ${scopeLabel} for "<strong>${safeHTML(query)}</strong>".</div>`;
    return;
  }

  listEl.innerHTML = _filtered.map((item, idx) => `
    <button
      type="button"
      role="option"
      id="cmdOpt-${idx}"
      class="cmd-palette-item${idx === 0 ? " is-active" : ""}"
      aria-selected="${idx === 0 ? "true" : "false"}"
      data-cmd-idx="${idx}"
    >
      <span class="cmd-palette-item-main">
        <span class="cmd-palette-item-title${item.isCode ? " is-code" : ""}">${highlightMatch(item.title, tokens)}</span>
        <span class="cmd-palette-item-meta">${safeHTML(item.meta)}</span>
      </span>
      <span class="cmd-palette-item-badge cat-${safeHTML(item.category)}">${safeHTML(item.badge)}</span>
    </button>
  `).join("");

  const input = byId("cmdPaletteInput");
  if (input) input.setAttribute("aria-activedescendant", "cmdOpt-0");
}

function setActiveIndex(nextIdx) {
  if (_filtered.length === 0) return;
  _activeIdx = (nextIdx + _filtered.length) % _filtered.length;
  const listEl = byId("cmdPaletteResults");
  if (!listEl) return;
  listEl.querySelectorAll(".cmd-palette-item").forEach((el, i) => {
    const active = i === _activeIdx;
    el.classList.toggle("is-active", active);
    el.setAttribute("aria-selected", active ? "true" : "false");
    if (active) el.scrollIntoView({ block: "nearest" });
  });
  const input = byId("cmdPaletteInput");
  if (input) input.setAttribute("aria-activedescendant", `cmdOpt-${_activeIdx}`);
}

async function executeActive(idx = _activeIdx) {
  const item = _filtered[idx];
  if (!item) return;
  playNetSound("click");
  closeCommandPalette(false);
  try {
    await item.run();
  } catch (err) {
    console.error("Command palette action error:", err);
    showToast("Could not open selected item.", "warn");
  }
}

function bindPaletteUI() {
  if (_bound) return;
  _bound = true;

  const modal = byId("cmdPaletteModal");
  const input = byId("cmdPaletteInput");
  const results = byId("cmdPaletteResults");
  const closeBtn = byId("btnCloseCmdPalette");
  const filters = modal?.querySelectorAll("[data-cmd-filter]");

  if (closeBtn) closeBtn.addEventListener("click", () => closeCommandPalette(true));
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeCommandPalette(true);
    });
    // U3: Trap Tab focus inside #cmdPaletteModal while open
    modal.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeCommandPalette(true);
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = [...modal.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => {
        const cs = window.getComputedStyle(el);
        return cs.display !== "none" && cs.visibility !== "hidden" && !el.closest(".hidden");
      });
      if (focusables.length === 0) return;
      e.preventDefault();
      const curIdx = focusables.indexOf(document.activeElement);
      const nextIdx = curIdx === -1
        ? (e.shiftKey ? focusables.length - 1 : 0)
        : (curIdx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
      focusables[nextIdx].focus();
    });
  }

  if (input) {
    input.addEventListener("input", () => renderResults(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex(_activeIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex(_activeIdx - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeActive(_activeIdx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeCommandPalette(true);
      }
    });
  }

  if (results) {
    results.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (!btn) return;
      executeActive(Number(btn.dataset.cmdIdx));
    });
  }

  filters?.forEach((btn) => {
    btn.addEventListener("click", () => {
      filters.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
      _activeFilter = btn.dataset.cmdFilter || "all";
      renderResults(input?.value || "");
      input?.focus();
    });
  });
}

export async function openCommandPalette() {
  const modal = byId("cmdPaletteModal");
  const input = byId("cmdPaletteInput");
  if (!modal || !input) return;

  bindPaletteUI();
  _prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.classList.remove("hidden");
  document.body.classList.add("modal-open");
  input.value = "";
  input.focus({ preventScroll: true });

  const listEl = byId("cmdPaletteResults");
  if (!_indexBuilt && listEl) {
    listEl.innerHTML = `<div class="cmd-palette-empty">Indexing chapters, IOS commands, glossary terms, videos &amp; labs…</div>`;
  }
  await ensureSearchIndex();
  renderResults(input.value);
}

export function closeCommandPalette(restoreFocus = true) {
  const modal = byId("cmdPaletteModal");
  if (!modal || modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  document.body.classList.remove("modal-open");
  if (restoreFocus && _prevFocus && _prevFocus.isConnected && _prevFocus.offsetParent !== null) {
    _prevFocus.focus();
  }
  _prevFocus = null;
}

export function isCommandPaletteOpen() {
  const modal = byId("cmdPaletteModal");
  return Boolean(modal && !modal.classList.contains("hidden"));
}
