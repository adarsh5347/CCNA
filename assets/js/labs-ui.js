/**
 * NetOps Command - Virtual IOS Labs UI Controller
 */
import { state, byId, playNetSound, gainXP, saveAnalytics, safeHTML, shuffle, showToast } from "./core.js?v=78";
import { labs } from "./labs.js?v=77";
import { renderHome, updateStreakOnAttempt } from "./quiz-engine.js?v=83";

const REDUCED_MOTION_MQ = window.matchMedia("(prefers-reduced-motion: reduce)");
const prefersReducedMotion = () => REDUCED_MOTION_MQ.matches;

const distractorCommands = {
  1: ["vlan 999", "switchport mode trunk", "interface FastEthernet0/24", "no switchport"],
  2: ["encapsulation dot1Q 99", "ip address 10.10.10.1 255.0.0.0", "interface GigabitEthernet0/0", "no ip routing"],
  3: ["router ospf 100", "router-id 2.2.2.2", "network 192.168.1.0 0.0.0.0 area 0", "ip route 0.0.0.0 0.0.0.0 10.10.10.1"],
  4: ["access-list 10 permit 192.168.20.0 0.0.0.255", "ip access-group 10 out", "access-list 10 deny any", "interface GigabitEthernet0/1"],
  5: ["ip dhcp pool WAN_POOL", "default-router 192.168.1.254", "dns-server 1.1.1.1", "ip dhcp excluded-address 192.168.1.1 192.168.1.254"],
  6: ["ip nat outside", "ip nat inside", "access-list 1 permit any", "ip nat inside source static 192.168.1.10 192.168.1.2"],
  7: ["spanning-tree vlan 10 priority 4000", "spanning-tree mode pvst", "no spanning-tree vlan 10", "spanning-tree root primary"],
  8: ["interface range GigabitEthernet0/1 - 2", "channel-group 1 mode passive", "channel-group 1 mode on", "no channel-group 1"],
  9: ["wlan Corporate_WiFi 1", "security wpa wpa2 key-mgmt wpa", "security wpa wpa2 akm psk set-key ascii WrongPassword", "wlan Corporate_WiFi 2 shutdown"],
  10: ["crypto isakmp policy 1", "encryption aes 128", "crypto ipsec transform-set MY_SET esp-3des esp-sha-hmac", "crypto isakmp key WrongKey address 198.51.100.1"],
  11: ["router ospf 1", "ipv6 ospf 1 area 1", "network 2001:DB8:12::/64 area 0", "ipv6 ospf priority 0"],
  12: ["radius server ISE-01", "aaa authentication login default local group tacacs+", "tftp-server flash:", "no aaa new-model"],
  13: ["device-role router", "storm-control action shutdown", "ip arp inspection vlan 10", "switchport mode trunk"]
};

const LAB_CATALOGUE_GROUPS = [
  {
    key: "v2new",
    title: "CCNA v2.0 (Feb 3) New Labs",
    subtitle: "Single-area OSPFv3 IPv6 routing, TACACS+ AAA & SCP, Storm Control & IPv6 RA Guard",
    labIds: [11, 12, 13]
  },
  {
    key: "access",
    title: "Network Access & Switching",
    subtitle: "Layer 2 segmentation, ROAS trunking, Rapid PVST+, and LACP bundling",
    labIds: [1, 2, 7, 8]
  },
  {
    key: "routing",
    title: "Routing & IP Services",
    subtitle: "OSPFv2 dynamic adjacencies, DHCP pools, and NAT Overload (PAT)",
    labIds: [3, 5, 6]
  },
  {
    key: "security",
    title: "Security & Wireless",
    subtitle: "Standard ACL filtering, WPA2 Wireless LANs, and IPSec VPN tunnels",
    labIds: [4, 9, 10]
  }
];

function getLabMiniGraphicSvg(lab) {
  const accent =
    lab.domain === "IP Connectivity"
      ? "#5e5ce6"
      : lab.domain === "IP Services"
      ? "#38bdf8"
      : lab.domain === "Security Fundamentals"
      ? "#ff9f0a"
      : "#30d158";
  if (lab.id === 1 || lab.id === 7 || lab.id === 8) {
    return `<svg class="lab-card-thumb" viewBox="0 0 120 44" aria-hidden="true">
      <line x1="22" y1="22" x2="60" y2="22" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.6"/>
      <line x1="60" y1="22" x2="98" y2="22" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.6"${lab.id === 8 ? ' stroke-dasharray="3 2"' : ""}/>
      <circle cx="22" cy="22" r="7" fill="#0d111a" stroke="${accent}" stroke-width="1.5"/>
      <rect x="48" y="13" width="24" height="18" rx="4" fill="#0d111a" stroke="${accent}" stroke-width="1.5"/>
      <circle cx="98" cy="22" r="7" fill="#0d111a" stroke="#38bdf8" stroke-width="1.5"/>
    </svg>`;
  }
  if (lab.id === 4 || lab.id === 10 || lab.id === 12 || lab.id === 13) {
    return `<svg class="lab-card-thumb" viewBox="0 0 120 44" aria-hidden="true">
      <line x1="20" y1="22" x2="60" y2="22" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.6"/>
      <line x1="60" y1="22" x2="100" y2="22" stroke="#30d158" stroke-width="1.5" stroke-opacity="0.6"/>
      <circle cx="20" cy="22" r="6" fill="#0d111a" stroke="#38bdf8" stroke-width="1.5"/>
      <path d="M60 9l11 4v9c0 7-5 11-11 13-6-2-11-6-11-13v-9l11-4z" fill="#0d111a" stroke="${accent}" stroke-width="1.5"/>
      <rect x="92" y="14" width="16" height="16" rx="4" fill="#0d111a" stroke="#30d158" stroke-width="1.5"/>
    </svg>`;
  }
  return `<svg class="lab-card-thumb" viewBox="0 0 120 44" aria-hidden="true">
    <line x1="20" y1="22" x2="60" y2="22" stroke="#38bdf8" stroke-width="1.5" stroke-opacity="0.6"/>
    <line x1="60" y1="22" x2="100" y2="22" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.6"/>
    <circle cx="20" cy="22" r="7" fill="#0d111a" stroke="#38bdf8" stroke-width="1.5"/>
    <circle cx="60" cy="22" r="10" fill="#0d111a" stroke="${accent}" stroke-width="1.5"/>
    <circle cx="100" cy="22" r="7" fill="#0d111a" stroke="#30d158" stroke-width="1.5"/>
  </svg>`;
}

export function updateLabSummaryMetrics() {
  const completedIds = Array.isArray(state.analytics.completedLabIds) ? state.analytics.completedLabIds : [];
  const completedCount = state.analytics.labsCompleted || completedIds.length || 0;
  const pct = Math.round((Math.min(labs.length, completedCount) / labs.length) * 100);
  const modeMap = { step: "Step-by-Step", challenge: "Challenge", exam: "Exam Match" };

  const elAvail = byId("labStatAvailable");
  const elComp = byId("labStatCompleted");
  const elXP = byId("labStatXP");
  const elProg = byId("labStatProgress");
  const elMode = byId("labStatMode");
  const elModeTag = byId("labTerminalModeTag");

  if (elAvail) elAvail.textContent = `${labs.length} Labs`;
  if (elComp) elComp.textContent = `${completedCount} / ${labs.length}`;
  if (elXP) elXP.textContent = `${state.analytics.xp || 0} XP`;
  if (elProg) elProg.textContent = `${pct}% Complete`;
  if (elMode) elMode.textContent = modeMap[state.lab.mode] || "Step-by-Step";
  if (elModeTag) elModeTag.textContent = state.lab.mode === "step" ? "GUIDED" : state.lab.mode === "challenge" ? "CHALLENGE" : "EXAM";
}

export function renderLabCatalogue() {
  const grid = byId("labCatalogueGrid");
  if (!grid) return;

  const completedIds = new Set(Array.isArray(state.analytics.completedLabIds) ? state.analytics.completedLabIds : []);
  const activeId = state.lab.currentLabId || 1;

  grid.innerHTML = LAB_CATALOGUE_GROUPS.map((group) => {
    const groupLabs = group.labIds.map((id) => labs.find((l) => l.id === id)).filter(Boolean);
    return `
      <div class="lab-cat-group">
        <div class="lab-cat-group-head">
          <h3>${safeHTML(group.title)}</h3>
          <span>${safeHTML(group.subtitle)}</span>
        </div>
        <div class="lab-cat-cards">
          ${groupLabs.map((l) => {
            const isCompleted = completedIds.has(l.id);
            const isCurrent = l.id === activeId;
            const summary = l.objectives && l.objectives.length > 0 ? l.objectives.slice(0, 2).join(" · ") : l.scenario;
            return `
              <button type="button" class="lab-cat-card${isCurrent ? " active" : ""}${isCompleted ? " is-completed" : ""}" data-lab-card="${l.id}" aria-pressed="${isCurrent ? "true" : "false"}">
                <div class="lab-cat-card-top">
                  <span class="lab-cat-num">LAB ${String(l.id).padStart(2, "0")}${l.v2New ? " · v2.0" : ""}</span>
                  <span class="lab-cat-status ${isCompleted ? "done" : "todo"}">${isCompleted ? "Completed" : safeHTML(l.difficulty)}</span>
                </div>
                ${getLabMiniGraphicSvg(l)}
                <div class="lab-cat-name">${safeHTML(l.title)}</div>
                <p class="lab-cat-desc">${safeHTML(summary)}</p>
                <div class="lab-cat-foot">
                  <span class="lab-cat-domain">${safeHTML(l.domain)}</span>
                  <span class="lab-cat-modes">Guided · Challenge · Exam</span>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("[data-lab-card]").forEach((card) => {
    card.addEventListener("click", () => {
      const id = Number(card.dataset.labCard);
      const sel = byId("labSelector");
      if (sel) sel.value = String(id);
      loadLab(id);
      const ws = byId("labWorkspace");
      if (ws) ws.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    });
  });

  updateLabSummaryMetrics();
}

export function initLabSelector() {
  const sel = byId("labSelector");
  if (sel) {
    sel.innerHTML = labs.map((l) => `<option value="${l.id}">Lab ${l.id}: ${l.title}</option>`).join("");
    sel.addEventListener("change", () => {
      state.lab.currentLabId = Number(sel.value);
      loadLab(state.lab.currentLabId);
    });
  }

  const toggleCatBtn = byId("btnToggleLabCatalogue");
  const catSection = byId("labCatalogueSection");
  if (toggleCatBtn && catSection) {
    toggleCatBtn.addEventListener("click", () => {
      const hidden = catSection.classList.toggle("is-collapsed");
      toggleCatBtn.setAttribute("aria-expanded", hidden ? "false" : "true");
      toggleCatBtn.textContent = hidden ? `Show ${labs.length}-Lab Catalogue` : "Hide Catalogue";
    });
  }

  const jumpTermBtn = byId("btnJumpToTerminal");
  if (jumpTermBtn) {
    jumpTermBtn.addEventListener("click", () => {
      playNetSound("click");
      byId("labWorkspace")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      byId("labManualCliInput")?.focus({ preventScroll: true });
    });
  }

  const prevBtn = byId("btnPrevLab");
  const nextBtn = byId("btnNextLab");
  const retryTopBtn = byId("btnRetryLabTop");
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      const prevId = Math.max(1, (state.lab.currentLabId || 1) - 1);
      if (sel) sel.value = String(prevId);
      loadLab(prevId);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      const nextId = Math.min(labs.length, (state.lab.currentLabId || 1) + 1);
      if (sel) sel.value = String(nextId);
      loadLab(nextId);
    });
  }
  if (retryTopBtn) {
    retryTopBtn.addEventListener("click", () => {
      loadLab(state.lab.currentLabId || 1);
    });
  }

  const inspectorToggle = byId("btnToggleLabInspector");
  const inspectorBody = byId("labInspectorBody");
  if (inspectorToggle && inspectorBody) {
    inspectorToggle.addEventListener("click", () => {
      const collapsed = inspectorBody.classList.toggle("is-collapsed");
      inspectorToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    });
  }

  renderLabCatalogue();
}

export function initLabModes() {
  const modes = [
    { id: "btnModeStep", mode: "step" },
    { id: "btnModeChallenge", mode: "challenge" },
    { id: "btnModeExam", mode: "exam" }
  ];
  modes.forEach((m) => {
    const btn = byId(m.id);
    if (btn) {
      btn.addEventListener("click", () => {
        playNetSound("click");
        modes.forEach((o) => {
          const b = byId(o.id);
          if (b) b.className = "ghost";
        });
        btn.className = "primary";
        state.lab.mode = m.mode;
        loadLab(state.lab.currentLabId);
      });
    }
  });
}

function drawLabTopology(lab) {
  const container = byId("labTopologyContainer");
  if (!container) return;

  const topologies = {
    1: { left: "Host PC", leftSub: "VLAN 10/20", mid: "SW-1", midSub: "Access Ports", right: "Sales/Fin", rightSub: "Fa0/1 - Fa0/2" },
    2: { left: "VLAN 10/20", leftSub: "802.1Q Trunk", mid: "SW-1", midSub: "Trunk Gi0/1", right: "R-1 ROAS", rightSub: "Gi0/0.10 / .20" },
    3: { left: "LAN 192.168.1.0", leftSub: "Area 0", mid: "R-1 OSPF", midSub: "ID 1.1.1.1", right: "WAN 10.10.10.0", rightSub: "/30 Area 0" },
    4: { left: "Src 192.168.20.0", leftSub: "Inbound Gi0/0", mid: "R-1 ACL 10", midSub: "Deny / Permit", right: "Core LAN", rightSub: "Filtered" },
    5: { left: "VLAN 10 Hosts", leftSub: "DHCP Clients", mid: "SW-1", midSub: "Relay Path", right: "R-1 DHCP", rightSub: "LAN_POOL" },
    6: { left: "Inside 192.168.1.0", leftSub: "Gi0/0 Inside", mid: "R-1 PAT", midSub: "ACL 1 Overload", right: "Outside Gi0/1", rightSub: "Public IP" },
    7: { left: "SW-2", leftSub: "Priority 32768", mid: "SW-1 Root", midSub: "Rapid-PVST 4096", right: "VLAN 10", rightSub: "Primary Root" },
    8: { left: "R-Branch", leftSub: "Gi0/1 + Gi0/2", mid: "Po1 LACP", midSub: "Active Mode", right: "HQ-Core", rightSub: "Bundled Link" },
    9: { left: "Wireless Client", leftSub: "Corporate_WiFi", mid: "Campus WLC", midSub: "WLAN ID 2", right: "WPA2 AES-PSK", rightSub: "RADIUS/PSK" },
    10: { left: "Branch LAN", leftSub: "AES-256 ISAKMP", mid: "R-Branch", midSub: "Policy 10", right: "198.51.100.1", rightSub: "IPSec VPN_SET" },
    11: { left: "IPv6 Area 0", leftSub: "2001:DB8:12::/64", mid: "R-1 OSPFv3", midSub: "RID 1.1.1.1", right: "R-2 Peer", rightSub: "FF02::5 P2P" },
    12: { left: "Admin SSH/SCP", leftSub: "TCP 22 Encrypted", mid: "R-1 AAA", midSub: "tacacs+ local", right: "ISE-01", rightSub: "10.10.100.5:49" },
    13: { left: "Access Host", leftSub: "Gi1/0/10 Access", mid: "SW-1 FHS", midSub: "RA Guard + Storm", right: "Core Uplink", rightSub: "Protected L2" }
  };
  const t = topologies[lab.id] || topologies[1];

  const svg = `
    <svg viewBox="0 0 540 160" width="100%" height="100%" role="img" aria-label="Topology diagram for ${safeHTML(lab.title)}">
      <rect width="540" height="160" rx="10" fill="#090c14" />
      <line x1="115" y1="78" x2="270" y2="78" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 3" />
      <line x1="270" y1="78" x2="425" y2="78" stroke="#30d158" stroke-width="2" stroke-dasharray="5 3" />

      <g transform="translate(115, 78)">
        <circle r="20" fill="#0d111a" stroke="#38bdf8" stroke-width="2" />
        <rect x="-7" y="-8" width="14" height="9" rx="1.5" fill="none" stroke="#e2e8f0" stroke-width="1.2" />
        <path d="M-9 4h18" stroke="#e2e8f0" stroke-width="1.2" stroke-linecap="round" />
        <text y="34" font-family="var(--font-sans)" font-size="10" font-weight="600" fill="#f8fafc" text-anchor="middle">${safeHTML(t.left)}</text>
        <text y="46" font-family="var(--font-mono)" font-size="8.5" fill="#94a3b8" text-anchor="middle">${safeHTML(t.leftSub)}</text>
      </g>

      <g transform="translate(270, 78)">
        <rect x="-24" y="-16" width="48" height="32" rx="6" fill="#0d111a" stroke="#0a84ff" stroke-width="2" />
        <path d="M-12 -3h24M9 -6l3 3-3 3M-12 3h24M-9 0l-3 3 3 3" fill="none" stroke="#e2e8f0" stroke-width="1.2" stroke-linecap="round" />
        <text y="32" font-family="var(--font-sans)" font-size="10" font-weight="600" fill="#f8fafc" text-anchor="middle">${safeHTML(t.mid)}</text>
        <text y="44" font-family="var(--font-mono)" font-size="8.5" fill="#94a3b8" text-anchor="middle">${safeHTML(t.midSub)}</text>
      </g>

      <g transform="translate(425, 78)">
        <circle r="20" fill="#0d111a" stroke="#30d158" stroke-width="2" />
        <path d="M-8 0h16M0 -8v16" fill="none" stroke="#e2e8f0" stroke-width="1.3" stroke-linecap="round" />
        <text y="34" font-family="var(--font-sans)" font-size="10" font-weight="600" fill="#f8fafc" text-anchor="middle">${safeHTML(t.right)}</text>
        <text y="46" font-family="var(--font-mono)" font-size="8.5" fill="#94a3b8" text-anchor="middle">${safeHTML(t.rightSub)}</text>
      </g>
    </svg>
  `;
  container.innerHTML = svg;
}

function renderLabInspector(lab, statusType = "ready", statusMsg = "Awaiting configuration command") {
  const body = byId("labInspectorBody");
  if (!body || !lab) return;

  const totalSteps = lab.commands.length;
  const doneSteps = state.lab.userCommands.length;
  const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
  const currentStep = lab.commands[doneSteps] || null;
  const verifHtml = (lab.verification || []).map((v) => `<code>${safeHTML(v)}</code>`).join("");

  let taskGuidanceHtml = "";
  if (state.lab.mode === "exam") {
    const matchedCount = Object.keys(state.lab.matches || {}).length;
    taskGuidanceHtml = `
      <div class="lab-insp-block">
        <div class="lab-insp-label">Exam Mode Instructions</div>
        <p class="lab-insp-text">Select an objective statement, then match its exact Cisco IOS command. Matches entered: <strong>${matchedCount} / ${totalSteps}</strong>.</p>
      </div>
    `;
  } else if (doneSteps >= totalSteps) {
    taskGuidanceHtml = `
      <div class="lab-insp-block is-complete">
        <div class="lab-insp-label">All Steps Verified</div>
        <p class="lab-insp-text">Every required configuration command has been accepted by the IOS interpreter.</p>
      </div>
    `;
  } else if (state.lab.mode === "step" && currentStep) {
    taskGuidanceHtml = `
      <div class="lab-insp-block">
        <div class="lab-insp-label">Current Step (${doneSteps + 1} of ${totalSteps})</div>
        <p class="lab-insp-text">${safeHTML(currentStep.desc)}</p>
        <div class="lab-insp-expected">
          <span>Expected Syntax</span>
          <code>${safeHTML(currentStep.cmd)}</code>
        </div>
      </div>
    `;
  } else if (state.lab.mode === "challenge") {
    const curObjIdx = Math.min(
      lab.objectives.length - 1,
      Math.floor((doneSteps / Math.max(1, totalSteps)) * lab.objectives.length)
    );
    taskGuidanceHtml = `
      <div class="lab-insp-block is-challenge">
        <div class="lab-insp-label">Challenge Task (${doneSteps + 1} of ${totalSteps})</div>
        <p class="lab-insp-text">${safeHTML(lab.objectives[curObjIdx] || lab.scenario)}</p>
        <p class="lab-insp-muted">Guided command preview is hidden in Challenge Mode. Type commands or filter out distractors carefully.</p>
      </div>
    `;
  }

  body.innerHTML = `
    <div class="lab-insp-progress">
      <div class="lab-insp-progress-row">
        <span>Completion</span>
        <strong>${doneSteps} / ${totalSteps} (${pct}%)</strong>
      </div>
      <div class="lab-insp-track"><div style="width:${pct}%"></div></div>
    </div>

    <div class="lab-insp-status is-${statusType}">
      <span>Validation Status</span>
      <strong>${safeHTML(statusMsg)}</strong>
    </div>

    ${taskGuidanceHtml}

    <div class="lab-insp-block">
      <div class="lab-insp-label">Verification Commands</div>
      <div class="lab-insp-chips">${verifHtml}</div>
    </div>

    <div class="lab-insp-block">
      <div class="lab-insp-label">IOS Shorthand Supported</div>
      <div class="lab-insp-shorthand">
        <code>int gi0/0</code> <code>fa0/1</code> <code>sw</code> <code>no shut</code> <code>↑ / ↓ history</code>
      </div>
    </div>
  `;
}

function renderLabCompletionBanner(lab, detailText) {
  const banner = byId("labCompletionBanner");
  if (!banner || !lab) return;
  const hasNext = lab.id < labs.length;
  banner.classList.remove("hidden");
  banner.innerHTML = `
    <div class="lab-complete-head">
      <span class="lab-complete-badge">LAB COMPLETED · +50 XP EARNED</span>
      <h3>${safeHTML(lab.title)}</h3>
      <p class="lab-complete-meta">${safeHTML(detailText)}</p>
    </div>
    <div class="lab-complete-concept">
      <strong>Relevant Networking Concepts:</strong>
      <p>${safeHTML(lab.explanation)}</p>
    </div>
    <div class="lab-complete-actions">
      <button type="button" class="secondary" id="btnCompleteRetryLab">Retry Lab</button>
      ${hasNext ? `<button type="button" class="primary" id="btnCompleteNextLab">Next Lab →</button>` : ""}
      <button type="button" class="secondary" id="btnCompleteCatalogue">Return to Catalogue</button>
    </div>
  `;

  const retryBtn = byId("btnCompleteRetryLab");
  const nextBtn = byId("btnCompleteNextLab");
  const catBtn = byId("btnCompleteCatalogue");
  const sel = byId("labSelector");

  if (retryBtn) retryBtn.addEventListener("click", () => loadLab(lab.id));
  if (nextBtn && hasNext) {
    nextBtn.addEventListener("click", () => {
      const nextId = lab.id + 1;
      if (sel) sel.value = String(nextId);
      loadLab(nextId);
    });
  }
  if (catBtn) {
    catBtn.addEventListener("click", () => {
      const cat = byId("labCatalogueSection");
      if (cat) {
        cat.classList.remove("is-collapsed");
        cat.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      }
    });
  }
}

function renderLabObjectives(lab) {
  const list = byId("labObjectivesList");
  if (!list) return;

  const doneCount = lab.objectives.filter((_, idx) => Boolean(state.lab.completedSteps[idx])).length;
  const badge = byId("labStepProgressBadge");
  if (badge) badge.textContent = `${doneCount} / ${lab.objectives.length} Objectives`;

  list.innerHTML = lab.objectives.map((obj, idx) => {
    const done = Boolean(state.lab.completedSteps[idx]);
    return `
      <div class="lab-obj-item${done ? " is-done" : ""}">
        <span class="lab-obj-marker" aria-hidden="true">${done ? "✓" : String(idx + 1).padStart(2, "0")}</span>
        <span class="lab-obj-text">${safeHTML(obj)}</span>
      </div>
    `;
  }).join("");
}

export function loadLab(labId) {
  const lab = labs.find((l) => l.id === labId);
  if (!lab) return;

  state.lab.currentLabId = labId;
  state.lab.completedSteps = {};
  state.lab.userCommands = [];
  state.lab.currentPrompt = (labId === 1 || labId === 7 || labId === 8 || labId === 13) ? "Switch(config)#" : "Router(config)#";

  const labTitleEl = byId("labTitle");
  const labScenarioEl = byId("labScenario");
  if (labTitleEl) labTitleEl.textContent = `Lab ${lab.id}: ${lab.title} (${lab.difficulty})`;
  if (labScenarioEl) labScenarioEl.textContent = lab.scenario;

  const compBanner = byId("labCompletionBanner");
  if (compBanner) {
    compBanner.classList.add("hidden");
    compBanner.innerHTML = "";
  }

  const prevBtn = byId("btnPrevLab");
  const nextBtn = byId("btnNextLab");
  if (prevBtn) prevBtn.disabled = labId <= 1;
  if (nextBtn) nextBtn.disabled = labId >= labs.length;

  drawLabTopology(lab);
  renderLabObjectives(lab);
  renderLabCatalogue();

  const output = byId("labCliOutput");
  const prompt = byId("labCliPrompt");
  const inputs = byId("labInteractiveInputs");
  const feedback = byId("labFeedbackBox");
  const termCard = document.querySelector(".lab-terminal-card");

  if (feedback) {
    feedback.style.display = "none";
    feedback.className = "lab-feedback-box";
  }

  const initialHost = (labId === 1 || labId === 7 || labId === 8 || labId === 13) ? "Switch" : "Router";

  if (state.lab.mode === "step" || state.lab.mode === "challenge") {
    if (output) {
      output.classList.remove("is-exam-mode");
      output.textContent = `Cisco IOS Software, Catalyst L3 Switch Software, Version 15.2\n\n${initialHost}# configure terminal\nEnter configuration commands, one per line. End with CNTL/Z.\n`;
    }
    if (termCard) termCard.classList.remove("is-exam-mode");
    if (prompt) prompt.textContent = `${initialHost}(config)#`;

    let cmds = lab.commands.map((c, i) => ({ cmd: c.cmd, idx: i, correct: true }));
    if (state.lab.mode === "challenge") {
      const dists = distractorCommands[lab.id] || [];
      dists.forEach((d) => {
        cmds.push({ cmd: d, idx: -1, correct: false });
      });
    }
    cmds = shuffle(cmds);

    if (inputs) {
      inputs.innerHTML = cmds.map((c) => `
        <button type="button" class="secondary btn-lab-cmd" data-cmd="${safeHTML(c.cmd)}">${safeHTML(c.cmd)}</button>
      `).join("");

      inputs.querySelectorAll(".btn-lab-cmd").forEach((btn) => {
        btn.addEventListener("click", () => {
          handleLabCommandClick(btn.dataset.cmd, lab);
        });
      });
    }
    renderLabInspector(lab, "ready", "Ready for configuration");
  } else if (state.lab.mode === "exam") {
    if (output) output.classList.add("is-exam-mode");
    if (termCard) termCard.classList.add("is-exam-mode");
    if (prompt) prompt.textContent = "Exam Mode";
    renderExamMatchInterface(lab);
    renderLabInspector(lab, "ready", "Match all objectives cleanly");
  }
}

export function handleLabCommandClick(cmd, lab) {
  if (!lab || !lab.commands || state.lab.userCommands.length >= lab.commands.length) return;
  const nextExpectedIdx = state.lab.userCommands.length;
  const nextExpectedCmd = lab.commands[nextExpectedIdx].cmd;
  const output = byId("labCliOutput");
  const prompt = byId("labCliPrompt");
  const feedback = byId("labFeedbackBox");

  if (feedback) {
    feedback.style.display = "none";
    feedback.className = "lab-feedback-box";
  }

  const currentHost = (lab.id === 1 || lab.id === 7 || lab.id === 8 || lab.id === 13) ? "Switch" : "Router";

  if (cmd === nextExpectedCmd) {
    playNetSound("hop");
    state.lab.userCommands.push(cmd);

    if (cmd.startsWith("interface") || cmd.startsWith("int ")) {
      state.lab.currentPrompt = `${currentHost}(config-if)#`;
    } else if (cmd.startsWith("router ospf") || cmd.startsWith("router rip")) {
      state.lab.currentPrompt = `${currentHost}(config-router)#`;
    } else if (cmd.startsWith("ipv6 router ospf")) {
      state.lab.currentPrompt = `${currentHost}(config-rtr)#`;
    } else if (cmd.startsWith("tacacs server")) {
      state.lab.currentPrompt = `${currentHost}(config-server-tacacs)#`;
    } else if (cmd.startsWith("ipv6 nd raguard policy")) {
      state.lab.currentPrompt = `${currentHost}(config-nd-raguard)#`;
    } else if (cmd.startsWith("vlan ")) {
      state.lab.currentPrompt = `${currentHost}(config-vlan)#`;
    } else if (cmd.startsWith("wlan ")) {
      state.lab.currentPrompt = `${currentHost}(config-wlan)#`;
    } else if (cmd.startsWith("crypto isakmp") || cmd.startsWith("crypto ipsec")) {
      state.lab.currentPrompt = `${currentHost}(config-crypto)#`;
    } else if (cmd.startsWith("exit")) {
      state.lab.currentPrompt = `${currentHost}(config)#`;
    }

    const scrollLabOutput = (el) => {
      if (!el) return;
      const reduced = prefersReducedMotion();
      if (typeof el.scrollTo === "function") {
        el.scrollTo({ top: el.scrollHeight, behavior: reduced ? "auto" : "smooth" });
      } else {
        el.scrollTop = el.scrollHeight;
      }
    };

    if (output) {
      output.textContent += `${prompt.textContent} ${cmd}\n`;
      scrollLabOutput(output);
    }
    if (prompt) prompt.textContent = state.lab.currentPrompt;

    const completedCount = state.lab.userCommands.length;
    lab.objectives.forEach((obj, idx) => {
      const threshold = Math.min(lab.commands.length, Math.ceil((idx + 1) * (lab.commands.length / lab.objectives.length)));
      if (completedCount >= threshold) {
        if (!state.lab.completedSteps[idx]) {
          state.lab.completedSteps[idx] = true;
          playNetSound("success");
        }
      }
    });

    renderLabObjectives(lab);

    if (state.lab.userCommands.length === lab.commands.length) {
      playNetSound("success");
      if (output) {
        output.textContent += `\n%CONFIG-5-SUCCESS: Laboratory configuration completed successfully. All objectives met.\n`;
        scrollLabOutput(output);
      }
      if (feedback) {
        feedback.style.display = "block";
        feedback.className = "lab-feedback-box is-success";
        feedback.textContent = "Lab Completed. +50 XP Awarded.";
      }
      gainXP(50);
      updateStreakOnAttempt();
      state.analytics.completedLabIds = Array.isArray(state.analytics.completedLabIds) ? state.analytics.completedLabIds : [];
      if (!state.analytics.completedLabIds.includes(lab.id)) {
        state.analytics.completedLabIds.push(lab.id);
      }
      state.analytics.labsCompleted = Math.min(labs.length, state.analytics.completedLabIds.length);
      saveAnalytics();
      renderHome();
      renderLabCatalogue();
      renderLabInspector(lab, "success", `Completed (${lab.commands.length}/${lab.commands.length} commands verified)`);
      renderLabCompletionBanner(lab, `${lab.objectives.length}/${lab.objectives.length} objectives completed via CLI sequence.`);

      const inputs = byId("labInteractiveInputs");
      if (inputs) inputs.innerHTML = `<span class="lab-cli-passed-badge">Configuration Complete</span>`;
    } else {
      renderLabInspector(lab, "ok", `Accepted: ${cmd}`);
    }
  } else {
    playNetSound("block");
    if (output) {
      output.textContent += `${prompt.textContent} ${cmd}\n% Invalid input detected or command mismatch.\n`;
      const reduced = prefersReducedMotion();
      if (typeof output.scrollTo === "function") {
        output.scrollTo({ top: output.scrollHeight, behavior: reduced ? "auto" : "smooth" });
      } else {
        output.scrollTop = output.scrollHeight;
      }
    }
    if (feedback) {
      feedback.style.display = "block";
      feedback.className = "lab-feedback-box is-error";
      feedback.textContent = "Incorrect command or step order. Verify current objective and try again.";
    }
    renderLabInspector(lab, "error", `Rejected: ${cmd}`);
  }
}

function renderExamMatchInterface(lab) {
  const output = byId("labCliOutput");
  const inputs = byId("labInteractiveInputs");
  if (!output || !inputs) return;

  state.lab.selectedObjIdx = null;
  state.lab.selectedCmdText = null;
  state.lab.matches = {};

  const shuffledCmds = shuffle(lab.commands.map((c, i) => ({ text: c.cmd, originalIdx: i })));

  output.innerHTML = `
    <div class="lab-exam-prompt">Match each configuration objective to its exact Cisco IOS command. Select an objective, then select its command.</div>
    <div class="lab-exam-grid">
      <div>
        <h3 class="lab-exam-col-title">Objectives / Steps</h3>
        <div id="examObjColumn" class="lab-exam-col">
          ${lab.commands.map((c, i) => `
            <button type="button" class="exam-item exam-obj-item" data-obj-idx="${i}">
              <span>${i + 1}. ${safeHTML(c.desc)}</span>
              <span class="matched-val" id="matchedVal-${i}"></span>
            </button>
          `).join("")}
        </div>
      </div>
      <div>
        <h3 class="lab-exam-col-title">IOS Commands</h3>
        <div id="examCmdColumn" class="lab-exam-col">
          ${shuffledCmds.map((c) => `
            <button type="button" class="exam-item exam-cmd-item" data-cmd-text="${safeHTML(c.text)}">
              <code>${safeHTML(c.text)}</code>
            </button>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  inputs.innerHTML = `
    <button type="button" id="btnSubmitExamMatches" class="primary">Submit Configuration Matches</button>
  `;

  const objItems = output.querySelectorAll(".exam-obj-item");
  const cmdItems = output.querySelectorAll(".exam-cmd-item");

  objItems.forEach((item) => {
    item.addEventListener("click", () => {
      playNetSound("click");
      objItems.forEach((el) => el.classList.remove("selected"));
      item.classList.add("selected");
      state.lab.selectedObjIdx = Number(item.dataset.objIdx);
      checkAndApplyMatch();
    });
  });

  const handleCmdClick = (item) => {
    playNetSound("click");
    cmdItems.forEach((el) => el.classList.remove("selected"));
    item.classList.add("selected");
    state.lab.selectedCmdText = item.dataset.cmdText;
    checkAndApplyMatch();
  };

  cmdItems.forEach((item) => {
    item.addEventListener("click", () => handleCmdClick(item));
  });

  function checkAndApplyMatch() {
    if (state.lab.selectedObjIdx !== null && state.lab.selectedCmdText !== null) {
      const objIdx = state.lab.selectedObjIdx;
      const cmdText = state.lab.selectedCmdText;

      state.lab.matches[objIdx] = cmdText;

      const matchLabel = byId(`matchedVal-${objIdx}`);
      if (matchLabel) {
        matchLabel.textContent = `Matched: ${cmdText}`;
      }

      objItems.forEach((el) => el.classList.remove("selected"));
      cmdItems.forEach((el) => el.classList.remove("selected"));
      state.lab.selectedObjIdx = null;
      state.lab.selectedCmdText = null;
      renderLabInspector(lab, "ok", `${Object.keys(state.lab.matches).length}/${lab.commands.length} objectives paired`);
    }
  }

  const btnSubmit = byId("btnSubmitExamMatches");
  if (btnSubmit) {
    btnSubmit.addEventListener("click", () => {
      let correctCount = 0;
      lab.commands.forEach((c, idx) => {
        if (state.lab.matches[idx] === c.cmd) {
          correctCount++;
        }
      });

      const total = lab.commands.length;
      const feedback = byId("labFeedbackBox");

      if (correctCount === total) {
        playNetSound("success");
        if (feedback) {
          feedback.style.display = "block";
          feedback.className = "lab-feedback-box is-success";
          feedback.textContent = `Exam passed: ${correctCount}/${total} correct matches. +50 XP Awarded.`;
        }
        gainXP(50);
        updateStreakOnAttempt();

        lab.objectives.forEach((_, i) => {
          state.lab.completedSteps[i] = true;
        });
        renderLabObjectives(lab);

        state.analytics.completedLabIds = Array.isArray(state.analytics.completedLabIds) ? state.analytics.completedLabIds : [];
        if (!state.analytics.completedLabIds.includes(lab.id)) {
          state.analytics.completedLabIds.push(lab.id);
        }
        state.analytics.labsCompleted = Math.min(labs.length, state.analytics.completedLabIds.length);
        saveAnalytics();
        renderHome();
        renderLabCatalogue();
        renderLabInspector(lab, "success", `Exam Passed (${correctCount}/${total})`);
        renderLabCompletionBanner(lab, `Exam Mode matched ${correctCount}/${total} IOS configuration commands.`);

        inputs.innerHTML = `<span class="lab-cli-passed-badge">Exam Mode Passed</span>`;
      } else {
        playNetSound("block");
        if (feedback) {
          feedback.style.display = "block";
          feedback.className = "lab-feedback-box is-error";
          feedback.textContent = `Exam verification failed: ${correctCount}/${total} correct matches. Adjust mismatches and resubmit.`;
        }
        renderLabInspector(lab, "error", `${correctCount}/${total} matched correctly`);
      }
    });
  }
}

let _manualControlsBound = false;

export function setupManualLabControls() {
  if (_manualControlsBound) return;
  _manualControlsBound = true;

  const labManualInput = byId("labManualCliInput");
  const btnLabRunManual = byId("btnLabRunManual");
  const btnLabHint = byId("btnLabHint");
  const normalizeLabCmd = (str) =>
    String(str || "")
      .trim()
      .toLowerCase()
      .replace(/\bgigabitethernet\s*/g, "gi")
      .replace(/\bfastethernet\s*/g, "fa")
      .replace(/\binterface\s+/g, "int ")
      .replace(/\bswitchport\s+/g, "sw ")
      .replace(/\bno\s+shutdown\b/g, "no shut")
      .replace(/\s+/g, " ");

  const labCmdHistory = [];
  let labHistoryIdx = -1;

  const submitManualLabCmd = () => {
    if (!labManualInput) return;
    const raw = labManualInput.value.trim();
    if (!raw) return;
    if (labCmdHistory[labCmdHistory.length - 1] !== raw) {
      labCmdHistory.push(raw);
    }
    labHistoryIdx = labCmdHistory.length;
    const lab = labs.find((l) => l.id === state.lab.currentLabId) || labs[0];
    if (!lab || !lab.commands) return;
    const nextIdx = state.lab.userCommands.length;
    const expectedObj = lab.commands[nextIdx];
    let cmdToPass = raw;
    if (expectedObj && normalizeLabCmd(raw) === normalizeLabCmd(expectedObj.cmd)) {
      cmdToPass = expectedObj.cmd;
    }
    handleLabCommandClick(cmdToPass, lab);
    labManualInput.value = "";
  };

  if (btnLabRunManual) {
    btnLabRunManual.addEventListener("click", submitManualLabCmd);
  }
  if (labManualInput) {
    labManualInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitManualLabCmd();
      } else if (e.key === "ArrowUp") {
        if (labCmdHistory.length > 0) {
          e.preventDefault();
          labHistoryIdx = Math.max(0, labHistoryIdx - 1);
          labManualInput.value = labCmdHistory[labHistoryIdx] || "";
        }
      } else if (e.key === "ArrowDown") {
        if (labCmdHistory.length > 0) {
          e.preventDefault();
          labHistoryIdx = Math.min(labCmdHistory.length, labHistoryIdx + 1);
          labManualInput.value = labCmdHistory[labHistoryIdx] || "";
        }
      }
    });
  }
  if (btnLabHint) {
    btnLabHint.addEventListener("click", () => {
      playNetSound("click");
      const lab = labs.find((l) => l.id === state.lab.currentLabId) || labs[0];
      if (!lab || !lab.commands) return;
      const nextIdx = state.lab.userCommands.length;
      if (nextIdx >= lab.commands.length) {
        showToast("All lab steps are already completed!", "ok", 2500);
        return;
      }
      const nextStep = lab.commands[nextIdx];
      const feedback = byId("labFeedbackBox");
      if (feedback) {
        feedback.style.display = "block";
        feedback.className = "lab-feedback-box is-hint";
        feedback.textContent = `Hint (Step ${nextIdx + 1}/${lab.commands.length}): ${nextStep.desc} — ${nextStep.cmd}`;
      }
    });
  }
}
