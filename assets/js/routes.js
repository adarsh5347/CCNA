/**
 * Shared route metadata configuration used both by runtime SPA navigation (app.js)
 * and build-time static route prerendering (tools/build.mjs).
 */
export const ORIGIN = "https://netops-command.pages.dev";
export const SITE_NAME = "NetOps Command";
export const OG_IMAGE_URL = `${ORIGIN}/assets/og-image.png`;

export const INDEXABLE_SLUGS = ["guide", "labs", "subnet", "videos", "analytics", "support", "privacy", "terms"];
export const NOINDEX_ROUTES = new Set(["engine", "account", "admin", "pricing"]);

export const ROUTE_META = {
  home: {
    path: "/",
    title: "NetOps Command | Cisco CCNA 200-301 Engine",
    description:
      "NetOps Command — Independent Cisco CCNA 200-301 v2.0 (Feb 3) study platform featuring 740 blueprint questions across 48 chapters, 126 video lectures, 13 virtual IOS CLI labs, packet simulator, and timed exam mode."
  },
  guide: {
    path: "/guide",
    title: `CCNA 200-301 Study Guide: 48 Chapters | ${SITE_NAME}`,
    description:
      "Chapter-by-chapter CCNA 200-301 study notes for Odom Volume 1 and Volume 2, with 324+ Cisco IOS commands and key terms flashcards."
  },
  labs: {
    path: "/labs",
    title: `CCNA Virtual IOS Labs: VLAN, OSPF, ACL, NAT | ${SITE_NAME}`,
    description:
      "13 interactive Cisco IOS CLI labs across switching, routing, IP services, security, wireless, and CCNA v2.0 OSPFv3/AAA/RA Guard with Step-by-Step, Challenge, and Exam modes."
  },
  subnet: {
    path: "/subnet",
    title: `CCNA Subnetting Trainer & VLSM Calculator | ${SITE_NAME}`,
    description:
      "Practise IPv4 CIDR calculations, 32-bit binary boundaries, VLSM address allocation, timed arcade drills, and core CCNA protocol recall."
  },
  videos: {
    path: "/videos",
    title: `CCNA Video Library: 126 Lessons by Domain | ${SITE_NAME}`,
    description:
      "126 curated Jeremy's IT Lab CCNA 200-301 video lessons organized by the six exam blueprint domains with persistent watch tracking."
  },
  analytics: {
    path: "/analytics",
    title: `CCNA Readiness Dashboard & Study Planner | ${SITE_NAME}`,
    description:
      "Track accuracy across all six Cisco CCNA 200-301 blueprint domains, inspect score trajectories, and build a daily pacing plan."
  },
  support: {
    path: "/support",
    title: `Support Desk | ${SITE_NAME}`,
    description:
      "Report defects, syllabus errata, or offline synchronization issues to the NetOps Command operations desk."
  },
  engine: {
    path: "/engine",
    title: `Practice & Certification Simulator | ${SITE_NAME}`,
    description:
      "Timed CCNA 200-301 quiz and examination workspace with flagging, navigator drawer, and post-submission answer review."
  },
  account: {
    path: "/account",
    title: `Engineer Account & Telemetry Backup | ${SITE_NAME}`,
    description:
      "Manage Google cloud sync, export or import JSON progress backups, and verify platform access status."
  },
  pricing: {
    path: "/pricing",
    title: `Full Access — 100% Free | ${SITE_NAME}`,
    description:
      "All 740 CCNA 200-301 v2.0 questions, 48 chapters, 13 virtual IOS labs, and 126 video lessons are permanently unlocked and 100% free."
  },
  admin: {
    path: "/admin",
    title: `NOC Command Station | ${SITE_NAME}`,
    description: "Administrator diagnostics and platform telemetry."
  },
  privacy: {
    path: "/privacy",
    title: `Privacy Policy | ${SITE_NAME}`,
    description:
      "How NetOps Command handles local browser storage, optional Google Sign-In cloud sync, support tickets, and embedded video players."
  },
  terms: {
    path: "/terms",
    title: `Terms of Use | ${SITE_NAME}`,
    description:
      "Terms of use, independent CCNA 200-301 educational disclaimers, acceptable use, and voluntary creator support terms for NetOps Command."
  }
};
