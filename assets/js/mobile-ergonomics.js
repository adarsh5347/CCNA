/**
 * NetOps Command - Mobile Touch Ergonomics, Gestures & PWA Install Module
 */
import { state, byId, playNetSound, safeHTML, showToast } from "./core.js?v=78";
import { nextQuestion, prevQuestion } from "./quiz-engine.js?v=83";

let _deferredPwaPrompt = null;

export async function triggerPwaInstallPrompt() {
  if (!_deferredPwaPrompt) {
    showToast("Use your browser menu → Add to Home Screen to install NetOps Command.", "info", 3800);
    return;
  }
  const promptEvt = _deferredPwaPrompt;
  _deferredPwaPrompt = null;
  try {
    promptEvt.prompt();
    const { outcome } = await promptEvt.userChoice;
    if (outcome === "accepted") {
      playNetSound("success");
      showToast("NetOps Command installed for offline study!", "ok", 3500);
      const installBtn = byId("btnMobileInstallPwa");
      if (installBtn) {
        installBtn.hidden = true;
        installBtn.style.display = "none";
      }
    }
  } catch (err) {
    console.warn("PWA install prompt error:", err);
  }
}

export function setupMobileErgonomics({
  setPage,
  closeMobileMoreSheet,
  toggleOrOpenCommandPalette,
  registerRouteCleanup,
  isMobileViewport,
  prefersReducedMotion
} = {}) {
  const scrollToTopSafe = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  // 1. PWA 1-Tap Install Prompt capture (mobile only — desktop uses native browser install icon)
  window.addEventListener("beforeinstallprompt", (e) => {
    if (!isMobileViewport()) return;
    e.preventDefault();
    _deferredPwaPrompt = e;
    const installBtn = byId("btnMobileInstallPwa");
    if (installBtn) {
      installBtn.hidden = false;
      installBtn.style.display = "";
    }
  });
  window.addEventListener("appinstalled", () => {
    _deferredPwaPrompt = null;
    const installBtn = byId("btnMobileInstallPwa");
    if (installBtn) {
      installBtn.hidden = true;
      installBtn.style.display = "none";
    }
  });

  // 2. IOS Quick-Keys toolbar + Contextual Live Autocomplete for Virtual Labs
  const iosQuickBar = document.querySelector(".ios-quick-keys");
  const labCliInputEl = byId("labManualCliInput");
  const IOS_AUTOCOMPLETE_DICT = [
    { label: "enable", insert: "enable" },
    { label: "conf t", insert: "configure terminal" },
    { label: "int gi0/0", insert: "interface GigabitEthernet0/0" },
    { label: "int gi0/1", insert: "interface GigabitEthernet0/1" },
    { label: "int fa0/1", insert: "interface FastEthernet0/1" },
    { label: "sw mode access", insert: "switchport mode access" },
    { label: "sw mode trunk", insert: "switchport mode trunk" },
    { label: "sw access vlan ", insert: "switchport access vlan " },
    { label: "sw voice vlan ", insert: "switchport voice vlan " },
    { label: "ip addr ", insert: "ip address " },
    { label: "no shut", insert: "no shutdown" },
    { label: "ospf 1", insert: "router ospf 1" },
    { label: "ip ospf area 0", insert: "ip ospf 1 area 0" },
    { label: "vlan ", insert: "vlan " },
    { label: "sh ip int br", insert: "show ip interface brief" },
    { label: "sh ip route", insert: "show ip route" },
    { label: "sh vlan br", insert: "show vlan brief" },
    { label: "sh run", insert: "show running-config" },
    { label: "exit", insert: "exit" }
  ];

  const applyIosQuickInsert = (token, replaceAll = false) => {
    const input = byId("labManualCliInput");
    if (!input) return;
    if (replaceAll) {
      input.value = token;
    } else {
      const cur = input.value || "";
      const needsSpace = cur.length > 0 && !cur.endsWith(" ") && !token.startsWith(" ");
      input.value = cur + (needsSpace ? " " : "") + token;
    }
    playNetSound("click");
    input.focus({ preventScroll: true });
    try {
      input.setSelectionRange(input.value.length, input.value.length);
    } catch {}
  };

  // U2: Prevent blur on pointerdown/mousedown so mobile soft keyboard stays continuously open
  const keepLabInputFocusOnPress = (el) => {
    if (!el) return;
    el.addEventListener("pointerdown", (e) => {
      if (document.activeElement === byId("labManualCliInput")) {
        e.preventDefault();
      }
    });
    el.addEventListener("mousedown", (e) => {
      if (document.activeElement === byId("labManualCliInput")) {
        e.preventDefault();
      }
    });
  };

  document.querySelectorAll(".ios-quick-keys .ios-qkey").forEach((btn) => {
    keepLabInputFocusOnPress(btn);
    btn.addEventListener("click", () => {
      applyIosQuickInsert(btn.dataset.iosInsert || "", false);
    });
  });

  if (iosQuickBar && labCliInputEl) {
    const dynWrap = document.createElement("div");
    dynWrap.className = "ios-autocomplete-row";
    dynWrap.hidden = true;
    iosQuickBar.parentNode?.insertBefore(dynWrap, iosQuickBar);

    const refreshIosAutocomplete = () => {
      const q = (labCliInputEl.value || "").trim().toLowerCase();
      if (!q || q.length < 1) {
        dynWrap.hidden = true;
        dynWrap.innerHTML = "";
        return;
      }
      const matches = IOS_AUTOCOMPLETE_DICT.filter(
        (item) => item.insert.toLowerCase().startsWith(q) || item.label.toLowerCase().includes(q)
      ).slice(0, 5);
      if (matches.length === 0) {
        dynWrap.hidden = true;
        dynWrap.innerHTML = "";
        return;
      }
      dynWrap.hidden = false;
      dynWrap.innerHTML = matches
        .map(
          (m) =>
            `<button type="button" class="ios-qkey ios-ac-chip" data-ios-replace="${safeHTML(m.insert)}" aria-label="Autocomplete ${safeHTML(m.insert)}">${safeHTML(m.insert)}</button>`
        )
        .join("");
      dynWrap.querySelectorAll(".ios-ac-chip").forEach((chip) => {
        keepLabInputFocusOnPress(chip);
        chip.addEventListener("click", () => {
          applyIosQuickInsert(chip.dataset.iosReplace || "", true);
          dynWrap.hidden = true;
        });
      });
    };

    labCliInputEl.addEventListener("input", refreshIosAutocomplete);
  }

  // U1 & U7: Gesture arbitration (mobile <= 768px only) + persistent swipe coach mark (2 swipes)
  const SWIPE_EXCLUDE_SELECTOR =
    "input, select, textarea, pre, code, .block.cli, .cli-box, table, .ios-quick-keys, .ios-autocomplete-row, #labCliOutput, .home-quick-access, .q-header-badges, .dd-item, .guide-flashcard-stage, .guide-toc-drawer, .videos-filter-list";
  const SWIPE_COACH_KEY = "netops_mobile_swipe_coach_v1";
  const getSwipeCoachCount = () => {
    try {
      return Number(localStorage.getItem(SWIPE_COACH_KEY)) || 0;
    } catch {
      return 0;
    }
  };
  const syncSwipeCoachVisibility = () => {
    const coach = byId("mobileSwipeCoach");
    if (!coach) return;
    const onEngine = document.body.dataset.activePage === "engine" && Boolean(state.session && !state.session.submitted);
    const qVisible =
      !byId("questionArea")?.classList.contains("hidden") &&
      byId("reviewArea")?.classList.contains("hidden") &&
      byId("resultArea")?.classList.contains("hidden");
    const shouldShow = isMobileViewport() && onEngine && qVisible && getSwipeCoachCount() < 2;
    coach.classList.toggle("hidden", !shouldShow);
  };
  window.syncSwipeCoachVisibility = syncSwipeCoachVisibility;
  const recordSuccessfulSwipe = () => {
    const next = getSwipeCoachCount() + 1;
    try {
      localStorage.setItem(SWIPE_COACH_KEY, String(next));
    } catch {}
    syncSwipeCoachVisibility();
  };

  // Inject U7 coach mark inside #engine above .exam-footer (never overlapping footer)
  const examMainCol = document.querySelector("#engine .exam-main-column");
  const examFooterEl = byId("examFooter");
  if (examMainCol && !byId("mobileSwipeCoach")) {
    const coachEl = document.createElement("div");
    coachEl.id = "mobileSwipeCoach";
    coachEl.className = "mobile-swipe-coach hidden";
    coachEl.setAttribute("role", "note");
    coachEl.setAttribute("aria-live", "polite");
    coachEl.textContent = "← Prev Q / Next Q → · Swipe to navigate";
    if (examFooterEl && examFooterEl.parentNode === examMainCol) {
      examMainCol.insertBefore(coachEl, examFooterEl);
    } else {
      examMainCol.appendChild(coachEl);
    }
  }
  registerRouteCleanup(() => syncSwipeCoachVisibility());

  const qArea = byId("questionArea");
  if (qArea) {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastDx = 0;
    let tracking = false;
    let axisLock = null; // null | "h" | "v"
    const swipeHint = document.createElement("div");
    swipeHint.className = "mobile-swipe-hint";
    swipeHint.setAttribute("aria-hidden", "true");
    document.body.appendChild(swipeHint);

    const resetSwipe = (animateSnap = false) => {
      tracking = false;
      axisLock = null;
      lastDx = 0;
      qArea.classList.remove("is-swiping");
      if (animateSnap && !prefersReducedMotion()) {
        qArea.classList.add("is-swipe-snapback");
      } else {
        qArea.classList.remove("is-swipe-snapback");
      }
      qArea.style.removeProperty("--swipe-x");
      swipeHint.classList.remove("is-visible");
    };

    registerRouteCleanup(() => resetSwipe(false));

    qArea.addEventListener(
      "touchstart",
      (e) => {
        if (!isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        if (document.body.dataset.activePage !== "engine") return;
        const touch = e.touches[0];
        // U1: Ignore iOS left-edge back-swipe zone (<= 24px) & right edge
        if (touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24) {
          tracking = false;
          return;
        }
        const target = e.target;
        if (target && target.closest(SWIPE_EXCLUDE_SELECTOR)) {
          tracking = false;
          return;
        }
        startX = touch.clientX;
        startY = touch.clientY;
        startTime = Date.now();
        lastDx = 0;
        axisLock = null;
        tracking = true;
        qArea.classList.remove("is-swipe-snapback");
      },
      { passive: true }
    );

    qArea.addEventListener(
      "touchmove",
      (e) => {
        if (!tracking || !isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        if (document.body.dataset.activePage !== "engine") return;
        const s = state.session;
        if (!s || s.submitted || s.isPaused) return;

        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        // U1: Axis lock after 10px movement; horizontal only when |dx| > 1.5 * |dy|
        if (!axisLock) {
          if (Math.hypot(dx, dy) < 10) return;
          if (absDx > 1.5 * absDy) {
            axisLock = "h";
            qArea.classList.add("is-swiping");
          } else {
            axisLock = "v";
            tracking = false;
            return;
          }
        }
        if (axisLock !== "h") return;

        lastDx = dx;
        const canNext = dx < 0 && s.idx < s.questions.length - 1;
        const canPrev = dx > 0 && s.idx > 0;
        if (!prefersReducedMotion()) {
          const damped = Math.max(-36, Math.min(36, dx * 0.28));
          qArea.style.setProperty("--swipe-x", `${damped.toFixed(1)}px`);
        }
        if (absDx >= 40 && (canNext || canPrev)) {
          swipeHint.textContent = canNext ? "Next Q →" : "← Prev Q";
          swipeHint.classList.add("is-visible");
        } else {
          swipeHint.classList.remove("is-visible");
        }
      },
      { passive: true }
    );

    qArea.addEventListener(
      "touchend",
      () => {
        if (!tracking) return;
        const wasHorizontal = axisLock === "h";
        const dx = lastDx;
        const dt = Math.max(1, Date.now() - startTime);
        const velocity = Math.abs(dx) / dt; // px/ms
        const s = state.session;
        const meetsThreshold = wasHorizontal && (Math.abs(dx) >= 64 || (velocity >= 0.45 && Math.abs(dx) >= 28));
        resetSwipe(!meetsThreshold);

        if (!meetsThreshold || document.body.dataset.activePage !== "engine") return;
        if (!s || s.submitted || s.isPaused) return;

        if (dx < 0 && s.idx < s.questions.length - 1) {
          playNetSound("click");
          recordSuccessfulSwipe();
          nextQuestion();
        } else if (dx > 0 && s.idx > 0) {
          playNetSound("click");
          recordSuccessfulSwipe();
          prevQuestion();
        }
      },
      { passive: true }
    );

    qArea.addEventListener("touchcancel", () => resetSwipe(true), { passive: true });
  }

  // U3: Sheet swipe-down dismissal (handle/header or scrollTop === 0, 30% height or fast flick, smooth snap-back)
  const SHEET_HANDLE_SELECTOR =
    ".mobile-more-handle, .mobile-more-header, .cmd-palette-head, .video-modal-header, .exam-brief-header, .onboarding-modal-title";
  const bindSwipeDownDismiss = (el, onDismiss, scrollChildSel = null) => {
    if (!el) return;
    let startY = 0;
    let startTime = 0;
    let dy = 0;
    let dragging = false;

    const resetSheet = (snap = true) => {
      dragging = false;
      dy = 0;
      el.classList.remove("is-sheet-dragging");
      if (snap && !prefersReducedMotion()) {
        el.classList.add("is-sheet-snapback");
      } else {
        el.classList.remove("is-sheet-snapback");
      }
      el.style.removeProperty("--sheet-y");
    };

    registerRouteCleanup(() => resetSheet(false));

    el.addEventListener(
      "touchstart",
      (e) => {
        if (!isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const target = e.target;
        const rect = el.getBoundingClientRect();
        const onHandle = Boolean((target && target.closest(SHEET_HANDLE_SELECTOR)) || touch.clientY - rect.top <= 48);
        const scroller = scrollChildSel ? el.querySelector(scrollChildSel) : el;
        const atTop = (!scroller || scroller.scrollTop <= 0) && el.scrollTop <= 0;
        if (!onHandle && !atTop) return;

        startY = touch.clientY;
        startTime = Date.now();
        dy = 0;
        dragging = true;
        el.classList.remove("is-sheet-snapback");
        el.classList.add("is-sheet-dragging");
      },
      { passive: true }
    );

    el.addEventListener(
      "touchmove",
      (e) => {
        if (!dragging || !isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        const delta = e.touches[0].clientY - startY;
        if (delta > 0) {
          dy = delta;
          if (!prefersReducedMotion()) {
            el.style.setProperty("--sheet-y", `${Math.min(delta, 320).toFixed(1)}px`);
          }
        }
      },
      { passive: true }
    );

    el.addEventListener(
      "touchend",
      () => {
        if (!dragging) return;
        const sheetH = Math.max(200, el.getBoundingClientRect().height || 400);
        const dt = Math.max(1, Date.now() - startTime);
        const velocity = dy / dt; // px/ms
        const shouldDismiss = dy >= sheetH * 0.3 || (velocity >= 0.55 && dy >= 36);
        resetSheet(!shouldDismiss);
        if (shouldDismiss) {
          playNetSound("click");
          onDismiss();
        }
      },
      { passive: true }
    );

    el.addEventListener("touchcancel", () => resetSheet(true), { passive: true });
  };

  bindSwipeDownDismiss(byId("mobileMoreSheet"), () => closeMobileMoreSheet(true), ".mobile-more-grid");
  bindSwipeDownDismiss(
    document.querySelector("#cmdPaletteModal .cmd-palette-card"),
    () => {
      toggleOrOpenCommandPalette();
    },
    ".cmd-palette-results"
  );
  [
    ["#examBriefModal .card", "#btnCloseExamBrief"],
    ["#onboardingModal .card", "#btnOnboardingDismiss"],
    ["#videoModal .card", "#btnCloseVideoModal"]
  ].forEach(([cardSel, closeSel]) => {
    bindSwipeDownDismiss(document.querySelector(cardSel), () => {
      document.querySelector(closeSel)?.click();
    });
  });

  // U4: Scroll-to-Top FAB + Reading Progress + Mobile Auto-Hide Topbar with directional hysteresis (10px)
  const scrollTopBtn = byId("btnScrollTop");
  const readingBar = byId("readingProgressBar");
  const mobileTopbar = document.querySelector("header.topbar");
  let lastScrollY = window.scrollY || 0;
  let accScrollDelta = 0;
  let scrollRaf = 0;
  const syncScrollUI = () => {
    scrollRaf = 0;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const activePage = document.body.dataset.activePage || "home";
    if (mobileTopbar) {
      if (!isMobileViewport() || activePage === "engine" || y <= 96) {
        mobileTopbar.classList.remove("mobile-header-hidden");
        accScrollDelta = 0;
      } else {
        const dy = y - lastScrollY;
        if (dy !== 0) {
          // Reset accumulated travel whenever scroll direction flips
          if ((dy > 0 && accScrollDelta < 0) || (dy < 0 && accScrollDelta > 0)) {
            accScrollDelta = 0;
          }
          accScrollDelta += dy;
          if (accScrollDelta >= 10) {
            mobileTopbar.classList.add("mobile-header-hidden");
            accScrollDelta = 0;
          } else if (accScrollDelta <= -10) {
            mobileTopbar.classList.remove("mobile-header-hidden");
            accScrollDelta = 0;
          }
        }
      }
    }
    lastScrollY = y;
    if (scrollTopBtn) {
      const show = y > 450 && activePage !== "engine";
      scrollTopBtn.classList.toggle("hidden", !show);
    }
    if (readingBar) {
      if (activePage === "guide") {
        const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (y / docH) * 100));
        readingBar.style.width = `${pct.toFixed(1)}%`;
        readingBar.classList.add("is-active");
      } else {
        readingBar.style.width = "0%";
        readingBar.classList.remove("is-active");
      }
    }
  };
  registerRouteCleanup(() => {
    if (scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
    accScrollDelta = 0;
    lastScrollY = 0;
    mobileTopbar?.classList.remove("mobile-header-hidden");
  });
  window.addEventListener(
    "scroll",
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScrollUI);
    },
    { passive: true }
  );
  scrollTopBtn?.addEventListener("click", () => {
    playNetSound("click");
    scrollToTopSafe();
  });

  // U12: Live Offline / Online Status Banner (slim, non-blocking)
  const offlineBanner = byId("offlineStatusBanner");
  const syncOfflineBanner = (announceOnline = false) => {
    if (!offlineBanner) return;
    const isOffline = navigator.onLine === false;
    offlineBanner.classList.toggle("hidden", !isOffline);
    if (!isOffline && announceOnline) {
      showToast("Back online · Cloud sync ready", "ok", 2800);
    }
  };
  syncOfflineBanner(false);
  window.addEventListener("offline", () => syncOfflineBanner(false));
  window.addEventListener("online", () => syncOfflineBanner(true));

  // U1: Study Guide chapter swipe with same edge-zone, scroller exclusion, 10px / 1.5x axis lock & velocity arbitration
  const guidePage = byId("guide");
  if (guidePage) {
    let gStartX = 0;
    let gStartY = 0;
    let gStartTime = 0;
    let gLastDx = 0;
    let gTrack = false;
    let gAxis = null;
    const resetGuideSwipe = () => {
      gTrack = false;
      gAxis = null;
      gLastDx = 0;
    };
    registerRouteCleanup(resetGuideSwipe);

    guidePage.addEventListener(
      "touchstart",
      (e) => {
        if (!isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        const touch = e.touches[0];
        if (touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24) {
          gTrack = false;
          return;
        }
        const t = e.target;
        if (t && t.closest(SWIPE_EXCLUDE_SELECTOR)) {
          gTrack = false;
          return;
        }
        gStartX = touch.clientX;
        gStartY = touch.clientY;
        gStartTime = Date.now();
        gLastDx = 0;
        gAxis = null;
        gTrack = true;
      },
      { passive: true }
    );

    guidePage.addEventListener(
      "touchmove",
      (e) => {
        if (!gTrack || !isMobileViewport() || !e.touches || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - gStartX;
        const dy = e.touches[0].clientY - gStartY;
        if (!gAxis) {
          if (Math.hypot(dx, dy) < 10) return;
          if (Math.abs(dx) > 1.5 * Math.abs(dy)) {
            gAxis = "h";
          } else {
            gAxis = "v";
            gTrack = false;
            return;
          }
        }
        if (gAxis === "h") gLastDx = dx;
      },
      { passive: true }
    );

    guidePage.addEventListener(
      "touchend",
      () => {
        if (!gTrack) return;
        const wasH = gAxis === "h";
        const dx = gLastDx;
        const dt = Math.max(1, Date.now() - gStartTime);
        const vel = Math.abs(dx) / dt;
        resetGuideSwipe();
        if (!wasH || (Math.abs(dx) < 72 && !(vel >= 0.48 && Math.abs(dx) >= 32))) return;
        if (dx < 0) byId("btnNextCh")?.click();
        else byId("btnPrevCh")?.click();
        scrollToTopSafe();
      },
      { passive: true }
    );
    guidePage.addEventListener("touchcancel", resetGuideSwipe, { passive: true });
  }

  // Native mobile convenience: tap timer pill to pause/resume & swipe-left to close Question Navigator drawer
  const timerEl = byId("timer");
  if (timerEl) {
    timerEl.addEventListener("click", () => {
      if (!isMobileViewport() || document.body.dataset.activePage !== "engine") return;
      const s = state.session;
      if (!s || s.submitted) return;
      const trigger = s.timerPaused ? byId("resumeFromOverlayBtn") || byId("pauseTimerBtn") : byId("pauseTimerBtn");
      trigger?.click();
    });
  }

  const navDrawer = byId("examNavigator");
  if (navDrawer) {
    let navStartX = 0;
    let navStartY = 0;
    let navTrack = false;
    navDrawer.addEventListener(
      "touchstart",
      (e) => {
        if (!isMobileViewport() || !navDrawer.classList.contains("active") || !e.touches || e.touches.length !== 1) return;
        navStartX = e.touches[0].clientX;
        navStartY = e.touches[0].clientY;
        navTrack = true;
      },
      { passive: true }
    );
    navDrawer.addEventListener(
      "touchend",
      (e) => {
        if (!navTrack || !e.changedTouches || !e.changedTouches.length) return;
        navTrack = false;
        const dx = e.changedTouches[0].clientX - navStartX;
        const dy = e.changedTouches[0].clientY - navStartY;
        if (dx <= -56 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
          playNetSound("click");
          byId("btnCloseSidebar")?.click();
        }
      },
      { passive: true }
    );
    navDrawer.addEventListener("touchcancel", () => { navTrack = false; }, { passive: true });
  }

  // U11: Tap user avatar in topbar to open Account directly with explicit accessible name
  const avatarEl = byId("userPhoto");
  if (avatarEl) {
    avatarEl.setAttribute("role", "button");
    avatarEl.setAttribute("tabindex", "0");
    avatarEl.setAttribute("aria-label", "Open My Account");
    avatarEl.setAttribute("title", "Open My Account");
    const openAcc = () => {
      playNetSound("click");
      setPage("account");
    };
    avatarEl.addEventListener("click", openAcc);
    avatarEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openAcc();
      }
    });
  }
}
