/**
 * NetOps Command - Support Desk & Voluntary Creator Support Module
 */
import { state, byId, playNetSound, safeHTML, safeSetStorage, showToast } from "./core.js?v=78";
import { saveSupportTicket } from "./firebase.js?v=78";
import { MONETIZATION_CONFIG } from "./config.js?v=78";

export function setupCreatorSupport({ setPage, prefersReducedMotion } = {}) {
  const tipBtn = byId("btnTipCreator");
  const footerTipBtn = byId("btnSupportCreatorFooter");
  const hintEl = byId("supportSponsorHint");
  const rawUrl = (MONETIZATION_CONFIG?.tipUrl || "").trim();
  const validTipUrl = /^https:\/\//i.test(rawUrl) ? rawUrl : "";

  if (hintEl && MONETIZATION_CONFIG?.tipProvider) {
    hintEl.textContent = validTipUrl
      ? `Voluntary support via ${MONETIZATION_CONFIG.tipProvider}`
      : `Voluntary support · ${MONETIZATION_CONFIG.tipProvider}`;
  }

  const openTipOrSupport = (fromFooter = false) => {
    playNetSound("click");
    if (validTipUrl) {
      window.open(validTipUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (fromFooter) {
      if (typeof setPage === "function") setPage("support");
      const sponsorCard = document.querySelector(".support-sponsor-card");
      const reduced = typeof prefersReducedMotion === "function" ? prefersReducedMotion() : false;
      if (sponsorCard) sponsorCard.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      showToast("Add your Buy Me a Coffee, Ko-fi, or Razorpay link in assets/js/config.js to activate tipping.", "info");
    } else {
      showToast("Add your Buy Me a Coffee, Ko-fi, or Razorpay URL in assets/js/config.js to enable one-click tipping.", "info");
    }
  };

  if (tipBtn) tipBtn.addEventListener("click", () => openTipOrSupport(false));
  if (footerTipBtn) footerTipBtn.addEventListener("click", () => openTipOrSupport(true));
}

export function setupSupportDesk() {
  const form = byId("supportForm");
  const btn = byId("btnSubmitSupport");
  const out = byId("supportOut");
  const errBox = byId("supportFormError");
  if (!btn || !out || !form) return;

  let lastSubmitTs = 0;
  let lastPayloadSig = "";
  let isSubmitting = false;
  const ALLOWED_PRIORITIES = [
    "Severity 4 - Low",
    "Severity 3 - Medium",
    "Severity 2 - High",
    "Severity 1 - Critical"
  ];
  const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  const nameEl = byId("supportName");
  const emailEl = byId("supportEmail");
  const priorityEl = byId("supportPriority");
  const descEl = byId("supportDesc");

  const clearValidationState = () => {
    [nameEl, emailEl, priorityEl, descEl].forEach((el) => {
      if (el) el.removeAttribute("aria-invalid");
    });
    if (errBox) {
      errBox.textContent = "";
      errBox.classList.add("hidden");
    }
  };

  [nameEl, emailEl, priorityEl, descEl].forEach((el) => {
    if (el) {
      el.addEventListener("input", clearValidationState);
      el.addEventListener("change", clearValidationState);
    }
  });

  const failValidation = (message, focusTarget = null) => {
    if (focusTarget) {
      focusTarget.setAttribute("aria-invalid", "true");
      focusTarget.focus();
    }
    if (errBox) {
      errBox.textContent = message;
      errBox.classList.remove("hidden");
    }
    showToast(message, "warn");
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    clearValidationState();

    const honeypot = byId("supportWebsite");
    if (honeypot && honeypot.value.trim() !== "") {
      showToast("Submission rejected by automated spam filter.", "error");
      return;
    }

    const name = (nameEl?.value || "").trim();
    const email = (emailEl?.value || "").trim();
    const priority = (priorityEl?.value || "").trim();
    const desc = (descEl?.value || "").trim();

    if (!name) {
      failValidation("Please enter your name (2–80 characters).", nameEl);
      return;
    }
    if (name.length < 2 || name.length > 80) {
      failValidation("Name must be between 2 and 80 characters.", nameEl);
      return;
    }
    if (!email || email.length > 120 || !EMAIL_RE.test(email)) {
      failValidation("Please enter a valid contact email address.", emailEl);
      return;
    }
    if (!ALLOWED_PRIORITIES.includes(priority)) {
      failValidation("Invalid incident priority selected.", priorityEl);
      return;
    }
    if (!desc || desc.length < 10 || desc.length > 2000) {
      failValidation("Description must be between 10 and 2,000 characters.", descEl);
      return;
    }

    const now = Date.now();
    const storedLastTs = Number(localStorage.getItem("ccna_support_last_ts") || 0);
    if (now - Math.max(lastSubmitTs, storedLastTs) < 60000) {
      const waitSec = Math.ceil((60000 - (now - Math.max(lastSubmitTs, storedLastTs))) / 1000);
      failValidation(`Please wait ${waitSec}s before opening another ticket.`);
      return;
    }

    const payloadSig = `${name.toLowerCase()}|${email.toLowerCase()}|${priority}|${desc.toLowerCase()}`;
    const storedLastSig = localStorage.getItem("ccna_support_last_sig") || "";
    if (payloadSig === lastPayloadSig || payloadSig === storedLastSig) {
      failValidation("Duplicate incident ticket detected. Your previous ticket was already recorded.");
      return;
    }

    isSubmitting = true;
    const prevBtnText = btn.textContent;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.textContent = "Submitting...";

    const rndArr = new Uint32Array(1);
    (window.crypto || self.crypto).getRandomValues(rndArr);
    const localRef = `INC-${String(100000 + (rndArr[0] % 900000))}`;
    const ticketPayload = {
      name,
      email,
      priority,
      desc,
      createdAt: new Date().toISOString(),
      uid: state.user ? state.user.uid : null
    };

    try {
      let cloudDocId = null;
      if (navigator.onLine !== false) {
        try {
          cloudDocId = await saveSupportTicket(ticketPayload);
        } catch {
          cloudDocId = null;
        }
      }

      const ticketId = cloudDocId || localRef;

      lastSubmitTs = now;
      lastPayloadSig = payloadSig;
      safeSetStorage(localStorage, "ccna_support_last_ts", String(now));
      safeSetStorage(localStorage, "ccna_support_last_sig", payloadSig);

      try {
        const existingTickets = JSON.parse(localStorage.getItem("ccna_support_tickets") || "[]");
        existingTickets.push({
          ticketId,
          syncStatus: cloudDocId ? "cloud" : "local-only",
          cloudDocId: cloudDocId || null,
          ...ticketPayload
        });
        safeSetStorage(localStorage, "ccna_support_tickets", JSON.stringify(existingTickets.slice(-25)));
      } catch {}

      const safePriority = safeHTML(priority);
      const safeId = safeHTML(ticketId);

      if (cloudDocId) {
        showToast("Incident ticket logged to cloud", "ok", 3000);
        out.innerHTML = `
          <strong class="support-status-ok">Incident Logged to Cloud</strong><br />
          <strong>Ticket ID:</strong> ${safeId}<br />
          <strong>Cloud Reference:</strong> <code>${safeHTML(cloudDocId)}</code><br />
          <strong>Severity:</strong> ${safePriority}<br />
          <span class="support-status-note">Your report has been recorded in the platform support queue (a local receipt was also saved in this browser).</span>
        `;
      } else {
        showToast("Saved locally only — cloud delivery unavailable", "warn", 4000);
        out.innerHTML = `
          <strong class="support-status-warn">Saved Locally Only (Cloud Unavailable)</strong><br />
          <strong>Ticket ID:</strong> ${safeId}<br />
          <strong>Severity:</strong> ${safePriority}<br />
          <span class="support-status-note">Cloud Firestore could not be reached right now (${navigator.onLine === false ? "device is offline" : "cloud write unavailable"}). This ticket was stored locally in this browser only and has not been delivered remotely.</span>
        `;
      }
      out.classList.remove("hidden");

      if (nameEl) nameEl.value = "";
      if (emailEl) emailEl.value = "";
      if (descEl) descEl.value = "";
    } finally {
      isSubmitting = false;
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.textContent = prevBtnText;
    }
  });
}
