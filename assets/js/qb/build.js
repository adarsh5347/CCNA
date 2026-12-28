/**
 * Question bank builder.
 *
 * Questions are authored compactly per domain (see v1p1.js, v20_blueprint.js ...) and expanded
 * here into the schema consumed by quiz-engine.js. Option order is shuffled with a seeded PRNG
 * so the correct answer position is unbiased but stable between page loads.
 *
 * Difficulty ladder used across the whole bank (this drives the gradual progression):
 *   Easy   = recall a definition / identify a feature
 *   Medium = apply a rule, read a short output, pick the right command
 *   Hard   = multi-step reasoning, troubleshooting from CLI/PCAP/AI output, compare close alternatives
 */

const LETTERS = "ABCDEFGH";

function seeded(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(arr, rnd) {
  const a = arr.map((v, i) => ({ v, i }));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const NUM = { 2: "two", 3: "three", 4: "four" };
const FREQ = { Easy: "High", Medium: "Medium", Hard: "Low" };

// Official CCNA 200-301 v2.0 (Effective Feb 3, 2027) 5-Domain Blueprint Definition
export const blueprintV2Def = [
  { id: "1.0", name: "Network Infrastructure and Connectivity", weight: 25, legacyDomains: ["Network Fundamentals"] },
  { id: "2.0", name: "Switching and Network Access", weight: 25, legacyDomains: ["Network Access"] },
  { id: "3.0", name: "IP Routing", weight: 20, legacyDomains: ["IP Connectivity"] },
  { id: "4.0", name: "Network Services and Security", weight: 20, legacyDomains: ["IP Services", "Security Fundamentals"] },
  { id: "5.0", name: "AI, Network Operations and Management", weight: 10, legacyDomains: ["Automation and Programmability"] }
];

const LEGACY_TO_V2_DOMAIN = {
  "Network Fundamentals": "Network Infrastructure and Connectivity",
  "Network Access": "Switching and Network Access",
  "IP Connectivity": "IP Routing",
  "IP Services": "Network Services and Security",
  "Security Fundamentals": "Network Services and Security",
  "Automation and Programmability": "AI, Network Operations and Management"
};

export function mapToV2Domain(legacyDomain) {
  return LEGACY_TO_V2_DOMAIN[legacyDomain] || "Network Infrastructure and Connectivity";
}

let counter = 0;

export function mk(domain, weight, chapter = "") {
  const base = (topic, diff, text, extra) => ({
    domain,
    v2Domain: (extra && extra.v2Domain) || mapToV2Domain(domain),
    topic,
    difficulty: diff,
    examWeight: weight + "%",
    ...(chapter ? { chapter } : {}),
    ...(extra && extra.v2Obj ? { v2Obj: extra.v2Obj } : {}),
    ...(extra && extra.v2New ? { v2New: true } : {}),
    frequency: FREQ[diff],
    text,
    ...(extra && extra.cli ? { cli: extra.cli } : {}),
    ...(extra && extra.topology ? { topology: extra.topology } : {}),
    ...(extra && extra.packet ? { packet: extra.packet } : {}),
    ...(extra && extra.aiOutput ? { aiOutput: extra.aiOutput } : {})
  });

  // Single choice. wrongs = [[optionText, whyWrong] x3]
  const s = (topic, diff, text, right, wrongs, why, tip, cmds = [], extra = null) => {
    const id = ++counter;
    const rnd = seeded(id);
    const opts = [{ t: right, r: null }, ...wrongs.map(([t, r]) => ({ t, r }))];
    const order = shuffled(opts, rnd);
    const correctIdx = order.findIndex((o) => o.i === 0);
    const hasExhibit = Boolean(extra && (extra.cli || extra.topology || extra.packet || extra.aiOutput));
    return {
      ...base(topic, diff, text, extra),
      id,
      type: hasExhibit ? "scenario" : "single",
      options: order.map((o) => o.v.t),
      correct: [correctIdx],
      expl: {
        correct: LETTERS[correctIdx],
        why,
        wrong: order
          .map((o, i) => (o.i === 0 ? null : `${LETTERS[i]}. ${o.v.r}`))
          .filter(Boolean),
        tip,
        commands: cmds
      }
    };
  };

  // Choose-two. rights = [t1, t2]; wrongs = [[t, why] x3]
  const m = (topic, diff, text, rights, wrongs, why, tip, cmds = [], extra = null) => {
    const id = ++counter;
    const rnd = seeded(id);
    const opts = [
      ...rights.map((t) => ({ t, r: null })),
      ...wrongs.map(([t, r]) => ({ t, r }))
    ];
    const order = shuffled(opts, rnd);
    const correct = order.map((o, i) => (o.i < rights.length ? i : -1)).filter((i) => i >= 0);
    return {
      ...base(topic, diff, text + ` (Choose ${NUM[rights.length] || rights.length}.)`, extra),
      id,
      type: "multi",
      options: order.map((o) => o.v.t),
      correct,
      expl: {
        correct: correct.map((i) => LETTERS[i]).join(", "),
        why,
        wrong: order
          .map((o, i) => (o.i < rights.length ? null : `${LETTERS[i]}. ${o.v.r}`))
          .filter(Boolean),
        tip,
        commands: cmds
      }
    };
  };

  // Ordering. order = steps in correct sequence
  const d = (topic, diff, text, order, why, tip, cmds = [], extra = null) => {
    const id = ++counter;
    return {
      ...base(topic, diff, text, extra),
      id,
      type: "dragdrop",
      order,
      expl: {
        correct: "Correct order",
        why,
        wrong: ["Any other sequence breaks the dependency between the steps."],
        tip,
        commands: cmds
      }
    };
  };

  // Matching. pairs = [[left, right] ...]
  const t = (topic, diff, text, pairs, why, tip, cmds = [], extra = null) => {
    const id = ++counter;
    return {
      ...base(topic, diff, text, extra),
      id,
      type: "matching",
      pairs,
      expl: {
        correct: "All pairs matched",
        why,
        wrong: ["Each item has exactly one correct partner; re-check the pair you were unsure of."],
        tip,
        commands: cmds
      }
    };
  };

  return { s, m, d, t };
}

// Blueprint: canonical 6-domain schema preserving OCG chapter & user analytics continuity,
// extended with CCNA 200-301 v2.0 (Feb 3, 2027) operational topics.
export const blueprintDef = [
  { name: "Network Fundamentals", weight: 20, topics: ["OSI/TCP-IP", "TCP/UDP", "Ethernet", "Cabling", "Switching", "IPv4", "Subnetting", "IPv6", "Wireless", "Virtualization", "Cloud", "Network architecture", "PoE", "Client connectivity", "Packet capture"] },
  { name: "Network Access", weight: 20, topics: ["Switch CLI", "Switch interfaces", "VLANs", "Trunking", "DTP/VTP", "CDP/LLDP", "STP", "EtherChannel", "WLAN"] },
  { name: "IP Connectivity", weight: 25, topics: ["Router CLI", "Routing table", "Static routes", "IP routing", "OSPF", "OSPFv3", "IPv6 routing", "FHRP", "WAN"] },
  { name: "IP Services", weight: 10, topics: ["NAT", "NTP", "DHCP", "DNS", "SNMP", "Syslog", "QoS", "SSH/TFTP", "SFTP/SCP"] },
  { name: "Security Fundamentals", weight: 15, topics: ["Threats", "Security architecture", "ACLs", "Device security", "Port security", "DHCP snooping/DAI", "L2 hardening", "AAA", "VPN", "Wireless security"] },
  { name: "Automation and Programmability", weight: 10, topics: ["SDN", "Controllers", "REST/JSON", "Config management", "Agentic AI", "GenAI prompting", "Network management", "Packet capture"] }
];
