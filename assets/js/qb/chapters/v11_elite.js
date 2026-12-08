import { mk } from "../build.js?v=78";

// ============================================================================
// CCNA 200-301 v1.1 Elite Exam-Grade Scenarios & Troubleshooting Bank (+45 Qs)
// Covers v1.1 blueprint additions (Terraform, GenAI/Predictive AI, Cloud Mgmt,
// Root/Loop/BPDU Guard & BPDU Filter) plus high-rigor IOS CLI exhibit traps.
// ============================================================================

const ipConn = mk("IP Connectivity", 25, "v1c16");
const ospfCh = mk("IP Connectivity", 25, "v1c20");
const ipv6Ch = mk("IP Connectivity", 25, "v1c25");
const fhrpCh = mk("IP Connectivity", 25, "v2c12");
const netAcc = mk("Network Access", 20, "v1c09");
const ecCh = mk("Network Access", 20, "v1c10");
const wlanCh = mk("Network Access", 20, "v1c27");
const netFun = mk("Network Fundamentals", 20, "v1c13");
const ipv6Fun = mk("Network Fundamentals", 20, "v1c24");
const archCh = mk("Network Fundamentals", 20, "v2c13");
const ipSvc = mk("IP Services", 10, "v2c10");
const qosCh = mk("IP Services", 10, "v2c11");
const secAcl = mk("Security Fundamentals", 15, "v2c02");
const secL2 = mk("Security Fundamentals", 15, "v2c07");
const secWlan = mk("Security Fundamentals", 15, "v1c28");
const autoCh = mk("Automation and Programmability", 10, "v2c18");
const sdnCh = mk("Automation and Programmability", 10, "v2c16");

const v11Elite = [
  // ─── IP CONNECTIVITY (12 Questions) ─────────────────────────────────────
  ipConn.s(
    "Routing table",
    "Hard",
    "A packet arrives at R1 destined for 10.10.10.195. Based on the routing table exhibit, which next-hop IP address will R1 use to forward the packet?",
    "192.168.1.3 (via OSPF 10.10.10.192/26)",
    [
      ["192.168.1.1 (via Static 10.10.10.0/24)", "Although the static route has the lowest Administrative Distance (1), a router always selects the longest prefix match (/26 beats /24) before ever comparing Administrative Distance."],
      ["192.168.1.2 (via EIGRP 10.10.10.128/25)", "10.10.10.195 falls within 10.10.10.128/25, but the OSPF /26 route is more specific than /25 and therefore wins."],
      ["192.168.1.4 (via Default 0.0.0.0/0)", "The default route (/0) is the least specific prefix and is used only when no longer prefix matches the destination."]
    ],
    "IP forwarding always follows Longest Prefix Match first. Destination 10.10.10.195 matches 10.10.10.0/24, 10.10.10.128/25, 10.10.10.192/26, and 0.0.0.0/0. Because /26 is the longest matching prefix, R1 forwards to 192.168.1.3 regardless of OSPF's higher Administrative Distance (110).",
    "Never let Administrative Distance trick you when prefix lengths differ: Longest Prefix Match ALWAYS wins first.",
    ["show ip route", "show ip route 10.10.10.195"],
    {
      cli: `R1# show ip route
Codes: S - static, D - EIGRP, O - OSPF, * - candidate default

S    10.10.10.0/24 [1/0] via 192.168.1.1
D    10.10.10.128/25 [90/28160] via 192.168.1.2
O    10.10.10.192/26 [110/20] via 192.168.1.3
S*   0.0.0.0/0 [1/0] via 192.168.1.4`
    }
  ),
  ipConn.s(
    "Routing table",
    "Hard",
    "R2 learns the exact prefix 172.16.40.0/24 simultaneously from OSPF (cost 2), Internal EIGRP (metric 2172416), and RIP (hop count 1). Which route is installed in R2's IP routing table?",
    "The Internal EIGRP route (AD 90), despite its numerically larger metric",
    [
      ["The RIP route because hop count 1 is the lowest metric", "Metrics cannot be compared across different routing protocols; RIP's AD (120) loses to both EIGRP (90) and OSPF (110)."],
      ["The OSPF route because cost 2 is vastly lower than EIGRP's 2172416", "Comparing OSPF cost to EIGRP composite metric is invalid; when prefixes are identical across different protocols, lowest Administrative Distance decides."],
      ["Both OSPF and EIGRP routes are installed for equal-cost load balancing", "Equal-cost load balancing occurs only among routes from the same routing protocol with equal metrics."]
    ],
    "When multiple routing protocols advertise the exact same prefix and mask (172.16.40.0/24), the router compares Administrative Distance (AD) only—never metrics across protocols. Internal EIGRP (AD 90) beats OSPF (AD 110) and RIP (AD 120).",
    "Order of selection: (1) Longest Prefix Match, (2) Lowest AD (for identical prefix across protocols), (3) Lowest Metric (same protocol only).",
    ["show ip route 172.16.40.0"]
  ),
  ipConn.s(
    "Static routes",
    "Hard",
    "An engineer configures a backup floating static route on R1 (`ip route 10.50.0.0 255.255.0.0 198.51.100.2 130`), then runs `show ip route`. Why is the floating static route absent from the output?",
    "The primary OSPF route (AD 110) is still active, so the higher-AD floating static route (AD 130) remains inactive until OSPF fails",
    [
      ["Floating static routes only appear in `show ip route static`, never in `show ip route`", "Active static routes always appear in `show ip route` with code `S`; inactive floating static routes are omitted from both until promoted."],
      ["The configured AD of 130 is invalid because Cisco static routes only allow AD values 1 through 100", "Valid Administrative Distance values range from 1 to 255 (with 255 meaning untrusted/never installed)."],
      ["Static routes require `ip classless` to coexist with OSPF routes", "`ip classless` is enabled by default in modern IOS and is unrelated to floating static promotion."]
    ],
    "A floating static route is intentionally assigned an Administrative Distance higher than the primary dynamic protocol (130 > OSPF's 110). While OSPF remains healthy, R1 installs only the OSPF route; if the OSPF route disappears, R1 automatically installs the floating static route.",
    "Check whether the primary route is still up before assuming a floating static route is carrying traffic.",
    ["show ip route", "show running-config | include ip route"],
    {
      cli: `R1# show ip route 10.50.0.0
Routing entry for 10.50.0.0/16
  Known via "ospf 1", distance 110, metric 11, type intra area
  Routing Descriptor Blocks:
  * 10.0.12.2, from 2.2.2.2, 01:14:08 ago, via GigabitEthernet0/0
      Route metric is 11, traffic share count is 1`
    }
  ),
  ospfCh.s(
    "OSPF",
    "Hard",
    "R1 and R2 fail to reach FULL OSPF adjacency on GigabitEthernet0/0 and remain stuck cycling in EXSTART. Based on the CLI output, what is the root cause?",
    "An IP MTU mismatch (1492 bytes on R1 vs. 1500 bytes on R2) prevents Database Description (DBD) exchange from completing",
    [
      ["Mismatched OSPF Hello and Dead timers between R1 and R2", "Hello/Dead timer mismatches prevent routers from even reaching 2-WAY; they never progress to EXSTART."],
      ["Both routers are configured in different OSPF areas", "An area ID mismatch drops Hello packets immediately, preventing neighbor formation before INIT/2-WAY."],
      ["An ACL on R2 is blocking multicast address 224.0.0.5", "Blocking 224.0.0.5 stops Hello packets altogether, leaving the neighbor table empty or stuck in INIT."]
    ],
    "OSPF checks interface IP MTU during the EXSTART/EXCHANGE phase when exchanging Database Description (DBD) packets. Because R1 has MTU 1492 and R2 has MTU 1500, DBD packets are rejected and the adjacency stalls in EXSTART until MTU values match (or `ip ospf mtu-ignore` is configured as a workaround).",
    "Exam shortcut: Stuck in EXSTART/EXCHANGE = check MTU mismatch first!",
    ["show ip ospf neighbor", "show interfaces GigabitEthernet0/0 | include MTU"],
    {
      cli: `R1# show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
2.2.2.2           1   EXSTART/DR      00:00:34    10.0.12.2       GigabitEthernet0/0

R1# show interfaces Gi0/0 | include MTU
  MTU 1492 bytes, BW 1000000 Kbit/sec, DLY 10 usec
R2# show interfaces Gi0/0 | include MTU
  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec`
    }
  ),
  ospfCh.s(
    "OSPF",
    "Hard",
    "On R1, `show ip ospf neighbor` shows R2 stuck in the `INIT` state and never progressing to `2-WAY`. Which condition most directly explains a neighbor stuck in `INIT`?",
    "R1 is receiving Hello packets from R2, but R1 does not see its own Router ID listed in R2's Hello (for example, an ACL or unidirectional link blocks R1's Hellos from reaching R2)",
    [
      ["R1 and R2 have mismatched IP MTU values on the shared link", "MTU mismatches occur later in EXSTART/EXCHANGE, after bidirectional 2-WAY communication succeeds."],
      ["Both R1 and R2 have `ip ospf priority 0` on a broadcast segment", "When both routers are DROTHERs, they stop at 2-WAY (not INIT) because bidirectional Hellos succeeded."],
      ["R1 and R2 use different OSPF process IDs (process 1 vs. process 2)", "OSPF process IDs are strictly locally significant and do not need to match between neighbors."]
    ],
    "INIT means R1 received a valid Hello packet from R2, but R2 has not yet echoed R1's Router ID back in its neighbor list. This typically indicates one-way communication—such as an inbound ACL on R2 blocking IP protocol 89 (OSPF) or a unidirectional link fault.",
    "INIT = I hear you, you don't hear me. 2-WAY = we hear each other. EXSTART = MTU/DBD negotiation.",
    ["show ip ospf neighbor", "show access-lists"],
    {
      cli: `R1# show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
2.2.2.2           1   INIT/  -        00:00:33    10.0.12.2       GigabitEthernet0/0`
    }
  ),
  ospfCh.s(
    "OSPF",
    "Hard",
    "Four OSPF routers share a single Ethernet broadcast VLAN. On R3, `show ip ospf neighbor` displays `2WAY/DROTHER` for R4 while showing `FULL/DR` for R1 and `FULL/BDR` for R2. What action should the engineer take?",
    "No action is required; DROTHER-to-DROTHER neighbors intentionally remain in the 2-WAY state on broadcast multi-access networks",
    [
      ["Increase R3's `ip ospf priority` so R3 and R4 form a FULL adjacency", "Only the DR and BDR form FULL adjacencies with all routers; DROTHERs remain 2-WAY with each other by design."],
      ["Configure `ip ospf mtu-ignore` on R3 and R4 to clear the 2-WAY stall", "MTU mismatches stall in EXSTART, not 2-WAY."],
      ["Restart the OSPF process with `clear ip ospf process` on R3", "Resetting OSPF will recreate the exact same 2-WAY/DROTHER relationship between R3 and R4."]
    ],
    "On broadcast multi-access segments, every router forms a FULL adjacency with the DR and BDR, while non-DR/BDR routers (DROTHERs) intentionally stop at 2-WAY with one another to avoid redundant LSA flooding.",
    "2WAY/DROTHER on Ethernet is completely normal—don't try to 'fix' healthy OSPF behavior on the exam!",
    ["show ip ospf neighbor", "show ip ospf interface brief"],
    {
      cli: `R3# show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
1.1.1.1         200   FULL/DR         00:00:38    10.1.1.1        Gi0/0
2.2.2.2         100   FULL/BDR        00:00:36    10.1.1.2        Gi0/0
4.4.4.4           1   2WAY/DROTHER    00:00:31    10.1.1.4        Gi0/0`
    }
  ),
  ospfCh.s(
    "OSPF",
    "Hard",
    "An enterprise core connects routers with both 1 Gbps and 10 Gbps links running OSPFv2 with default settings. Why does OSPF load-balance equally across a 1 Gbps path and a 10 Gbps path?",
    "The default OSPF reference bandwidth is 100 Mbps, causing both 1 Gbps and 10 Gbps interfaces to calculate the minimum integer cost of 1",
    [
      ["OSPF ignores link bandwidth and uses hop count by default", "OSPF is a link-state protocol that uses bandwidth-based cost (`RefBW / InterfaceBW`), not hop count."],
      ["10 Gbps interfaces require `ip ospf network point-to-point` before cost is calculated", "Network type affects DR/BDR election and timers, not the default reference bandwidth formula."],
      ["Equal-cost load balancing is forced whenever `maximum-paths 4` is active", "`maximum-paths` only load-balances paths that already have equal calculated costs."]
    ],
    "Because OSPF's default reference bandwidth is 100 Mbps and costs are integers >= 1, FastEthernet (100M), GigabitEthernet (1G), and 10GigabitEthernet (10G) all compute to cost 1. Raising `auto-cost reference-bandwidth 10000` (10 Gbps) on every OSPF router differentiates 10G (cost 1) from 1G (cost 10).",
    "Always change `auto-cost reference-bandwidth` consistently on ALL routers in the OSPF domain.",
    ["auto-cost reference-bandwidth 10000", "show ip ospf interface Gi0/0 | include Cost"]
  ),
  ospfCh.s(
    "OSPF",
    "Medium",
    "An engineer configures `router-id 10.255.255.1` inside `router ospf 1` on a router whose OSPF process is already running with Router ID `192.168.1.1`. Why does `show ip ospf` still display `192.168.1.1`?",
    "OSPF does not adopt a newly configured Router ID until the OSPF process is restarted (`clear ip ospf process`) or the router reloads",
    [
      ["Loopback interfaces always override a manually configured `router-id` command", "An explicit `router-id` command has the highest precedence—above loopback and physical interfaces."],
      ["`10.255.255.1` is rejected because it is not assigned to an active interface on the router", "A manually configured OSPF Router ID is a 32-bit identifier and does not need to match any active interface IP."],
      ["The Router ID only updates after the 40-second OSPF Dead timer expires", "Expiration of the Dead timer tears down a neighbor, not the local router's active Router ID."]
    ],
    "OSPF elects its Router ID once when the process initializes (explicit `router-id` > highest active loopback IP > highest active physical IP). Changing it afterward requires `clear ip ospf process` or a reload so neighbor LSAs remain consistent.",
    "Remember IOS literally prints: 'Reload or use clear ip ospf process command, for this to take effect.'",
    ["clear ip ospf process", "show ip ospf"]
  ),
  ipv6Ch.s(
    "IPv6 routing",
    "Hard",
    "An administrator enters `ipv6 route 2001:db8:20::/64 fe80::2` on R1, and IOS immediately rejects the command. What change fixes the static route?",
    "Specify the outgoing exit interface before the link-local next-hop address (e.g., `ipv6 route 2001:db8:20::/64 GigabitEthernet0/1 fe80::2`)",
    [
      ["Replace `/64` with `255.255.255.0` dotted-decimal mask syntax", "IPv6 routes always use `/prefix-length` notation, never dotted-decimal masks."],
      ["Enable `ipv6 cef` because link-local next hops cannot be processed without CEF", "The syntax error occurs because link-local addresses (`fe80::/10`) are ambiguous across multiple interfaces."],
      ["Add administrative distance `1` at the end of the command", "AD 1 is already the default for static routes and does not resolve exit-interface ambiguity."]
    ],
    "Every IPv6-enabled interface uses the same `fe80::/10` link-local scope, so a router cannot know which interface leads to `fe80::2`. A static IPv6 route using a link-local next-hop MUST be a fully specified route including both the exit interface and the link-local next-hop.",
    "IPv6 exam rule: Link-local next-hop (`fe80::...`) ALWAYS requires the outgoing interface in `ipv6 route`.",
    ["ipv6 route 2001:db8:20::/64 GigabitEthernet0/1 fe80::2", "show ipv6 route"]
  ),
  ipv6Ch.s(
    "IPv6 routing",
    "Hard",
    "A router receives an IPv6 packet addressed to `2001:db8:acad:10::42`. Based on the `show ipv6 route` exhibit, which interface forwards the packet?",
    "GigabitEthernet0/2 (matching `2001:db8:acad:10::/64`)",
    [
      ["GigabitEthernet0/0 (matching `::/0`)", "`::/0` is the IPv6 default route and is only chosen if no more specific prefix matches."],
      ["GigabitEthernet0/1 (matching `2001:db8:acad::/48`)", "Although `/48` matches the first 48 bits and has static AD 1, `/64` is a longer prefix match and wins over `/48`."],
      ["The packet is dropped because `2001:db8:acad:10::42` is not in the `/48` subnet", "It matches both `/48` and `/64`, and `/64` wins via longest prefix match."]
    ],
    "Just like IPv4, IPv6 routing uses Longest Prefix Match first. `2001:db8:acad:10::42` matches `2001:db8:acad:10::/64` (64 bits), which is more specific than both `2001:db8:acad::/48` (48 bits) and `::/0` (0 bits).",
    "Longest Prefix Match rules apply identically in IPv4 and IPv6.",
    ["show ipv6 route"],
    {
      cli: `R1# show ipv6 route
S   ::/0 [1/0]
     via FE80::1, GigabitEthernet0/0
S   2001:DB8:ACAD::/48 [1/0]
     via FE80::2, GigabitEthernet0/1
O   2001:DB8:ACAD:10::/64 [110/2]
     via FE80::3, GigabitEthernet0/2`
    }
  ),
  fhrpCh.s(
    "FHRP",
    "Hard",
    "After a brief outage on R1 (priority 120), R1 comes back online. Based on the `show standby brief` output on R1, why is R2 (priority 110) still the HSRP Active gateway?",
    "HSRP preemption (`standby 10 preempt`) is not enabled on R1, so R1 remains Standby until R2 fails",
    [
      ["HSRP elects the router with the lowest numerical priority as Active", "HSRP elects the HIGHEST priority (default 100), not the lowest."],
      ["The virtual IP `10.10.10.1` is misconfigured on R1", "Both R1 and R2 share group 10 and virtual IP `10.10.10.1`, evidenced by R1 tracking R2 as Active."],
      ["R1 and R2 must be configured with different HSRP group numbers to fail back", "HSRP peers serving the same default gateway must share the exact same group number."]
    ],
    "In HSRP, preemption is disabled by default (`P` column is blank in `show standby brief`). When a higher-priority router recovers, it cannot reclaim the Active role from the current Active router unless `standby <group> preempt` is configured.",
    "Look for the `P` flag in `show standby brief`: blank `P` means preemption is OFF!",
    ["standby 10 preempt", "show standby brief"],
    {
      cli: `R1# show standby brief
                     P indicates configured to preempt.
                     |
Interface   Grp  Pri P State   Active          Standby         Virtual IP
Gi0/1       10   120   Standby 10.10.10.3      local           10.10.10.1`
    }
  ),
  ipConn.s(
    "IP routing",
    "Hard",
    "Hosts in VLAN 10 (`10.1.10.0/24`) can ping their Router-on-a-Stick gateway `10.1.10.1`, but hosts in VLAN 20 (`10.1.20.0/24`) cannot ping `10.1.20.1`. Based on the switch and router exhibits, what is the root cause?",
    "VLAN 20 is missing from the switch trunk's allowed VLAN list on Gi0/1",
    [
      ["Router R1's parent interface Gi0/0 is administratively shut down", "If parent Gi0/0 were shut down, VLAN 10 (`Gi0/0.10`) would also be down and unreachable."],
      ["Subinterface `Gi0/0.20` is missing `encapsulation dot1Q 20`", "The exhibit shows `Gi0/0.20` is `up/up` with `10.1.20.1` assigned; the router side is configured correctly."],
      ["The switch trunk must use `native vlan 20` for Router-on-a-Stick subinterfaces", "Subinterfaces with `encapsulation dot1Q 20` expect tagged VLAN 20 frames, not untagged native frames."]
    ],
    "On Router-on-a-Stick links, every routed VLAN must be both defined on the switch and permitted across the trunk port. Because SW1's `Gi0/1` only allows VLANs `1,10`, all VLAN 20 frames are pruned before reaching R1.",
    "Always verify BOTH ends of Router-on-a-Stick: router subinterface encapsulation AND `show interfaces trunk` allowed VLANs.",
    ["show interfaces trunk", "switchport trunk allowed vlan add 20"],
    {
      cli: `SW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      1

Port        Vlans allowed on trunk
Gi0/1       1,10

R1# show ip interface brief
Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0     unassigned      YES unset  up                    up
GigabitEthernet0/0.10  10.1.10.1       YES manual up                    up
GigabitEthernet0/0.20  10.1.20.1       YES manual up                    up`
    }
  ),

  // ─── NETWORK ACCESS (11 Questions — CCNA v1.1 STP Guards, EC, Trunk, WLAN) ─
  netAcc.s(
    "STP",
    "Hard",
    "To prevent a downstream access switch from ever taking over the Root Bridge role in VLAN 10, an engineer enables **Root Guard** on distribution switch designated ports. What happens if a superior BPDU arrives on a Root Guard-protected port?",
    "The port transitions into the `root-inconsistent` (blocking) state and automatically recovers once superior BPDUs stop arriving",
    [
      ["The port transitions into `err-disabled` and requires manual `shutdown` / `no shutdown`", "Entering `err-disabled` is the behavior of **BPDU Guard**, not Root Guard."],
      ["The switch silently discards all incoming and outgoing BPDUs on that port", "Silently ignoring BPDUs describes interface-level **BPDU Filter**, not Root Guard."],
      ["The port transitions to `loop-inconsistent` until unidirectional traffic resumes", "`loop-inconsistent` is triggered by **Loop Guard** when expected BPDUs stop arriving."]
    ],
    "Root Guard (`spanning-tree guard root`) enforces Root Bridge placement by monitoring designated ports for superior BPDUs. When a superior BPDU arrives, the port is placed in `root-inconsistent` (discarding/blocking) so the unauthorized switch cannot become root; once superior BPDUs cease, the port auto-recovers.",
    "CCNA v1.1 STP Guard triad: BPDU Guard → `err-disabled`; Root Guard → `root-inconsistent`; Loop Guard → `loop-inconsistent`.",
    ["spanning-tree guard root", "show spanning-tree inconsistentports"]
  ),
  netAcc.s(
    "STP",
    "Hard",
    "A fiber trunk between two distribution switches suffers a unidirectional failure where SW2 stops receiving BPDUs from SW1 on its Alternate (blocking) port. Without protection, SW2's Max Age timer expires and transitions the port to Forwarding, causing a broadcast storm. Which STP v1.1 feature prevents this?",
    "Loop Guard (`spanning-tree guard loop`)",
    [
      ["Root Guard (`spanning-tree guard root`)", "Root Guard reacts to receiving a *superior* BPDU, not the sudden *absence* of BPDUs on a blocking/root port."],
      ["BPDU Guard (`spanning-tree bpduguard enable`)", "BPDU Guard is for PortFast edge ports and reacts when *any* BPDU is received, not when BPDUs stop."],
      ["PortFast (`spanning-tree portfast`)", "PortFast bypasses Listening/Learning on access ports and should never be enabled on switch-to-switch trunks."]
    ],
    "Loop Guard protects root and alternate/blocking ports against unidirectional link failures or switch CPU starvation. When expected BPDUs stop arriving on a Loop Guard-enabled port, IOS places the port into `loop-inconsistent` (blocking) instead of letting it transition to Forwarding.",
    "Missing BPDUs on a non-designated trunk port = Loop Guard (`loop-inconsistent`).",
    ["spanning-tree guard loop", "spanning-tree loopguard default"]
  ),
  netAcc.s(
    "STP",
    "Hard",
    "What is the critical operational difference between enabling **BPDU Filter** globally (`spanning-tree portfast bpdufilter default`) versus at the interface level (`spanning-tree bpdufilter enable`)?",
    "Global BPDU Filter stops sending BPDUs on PortFast ports but reverts the port to normal STP if a BPDU is received; interface-level BPDU Filter unconditionally drops all inbound and outbound BPDUs, risking switching loops",
    [
      ["Global BPDU Filter puts ports into `err-disabled` on BPDU receipt, while interface-level BPDU Filter only logs a warning", "Putting a port into `err-disabled` is BPDU Guard, not BPDU Filter."],
      ["Interface-level BPDU Filter only works on trunk ports, whereas global BPDU Filter works on all switch ports", "Global BPDU Filter applies only to PortFast-enabled operational edge ports; interface-level applies to any port where configured."],
      ["There is no operational difference; both modes unconditionally disable STP on the port", "Global BPDU Filter is much safer because receiving a BPDU automatically cancels PortFast/filtering and runs normal STP."]
    ],
    "Global `spanning-tree portfast bpdufilter default` is safe: if a switch is accidentally plugged in and sends a BPDU, the port immediately drops PortFast and participates in STP. Interface-level `spanning-tree bpdufilter enable` ignores incoming BPDUs completely—effectively disabling STP on that port and risking a catastrophic loop.",
    "CCNA v1.1 trap: Interface-level `bpdufilter enable` = ignores BPDUs (dangerous!); global `bpdufilter default` = safe fallback to STP.",
    ["spanning-tree portfast bpdufilter default", "show spanning-tree summary"]
  ),
  netAcc.s(
    "STP",
    "Hard",
    "Examine the `show spanning-tree` output from SW3 for VLAN 10. Both `Gi0/1` and `Gi0/2` connect directly to the Root Bridge (SW1) at 1 Gbps. Why is `Gi0/2` in the `Altn BLK` state instead of `Gi0/1`?",
    "Both links have identical root path cost (4) and identical sender Bridge ID (SW1), so SW3 broke the tie using the lower upstream Port ID received on Gi0/1",
    [
      ["SW3 is the Root Bridge for VLAN 10, so it blocks redundant ports to avoid loops", "SW3 is NOT the Root Bridge: its Bridge ID priority is 32778 (`32768 + 10`) while the Root ID priority is 24586."],
      ["Gi0/2 has a higher local STP port cost than Gi0/1", "Both Gi0/1 and Gi0/2 display the exact same cost of `4`."],
      ["Gi0/2 received a superior BPDU and was placed into `root-inconsistent` by Root Guard", "The status is normal `Altn BLK`, not `BKN*` / `ROOT_Inc`."]
    ],
    "When a non-root switch has two equal-cost paths to the same upstream switch (same Sender BID), STP breaks the tie using the lowest **Sender Port ID** (priority.number) advertised by the upstream switch—selecting Gi0/1 as Root Port and placing Gi0/2 in Alternate Blocking.",
    "Root Port tie-breakers in exact order: (1) Lowest Root Path Cost, (2) Lowest Sender BID, (3) Lowest Sender Port ID, (4) Lowest Local Port ID.",
    ["show spanning-tree vlan 10"],
    {
      cli: `SW3# show spanning-tree vlan 10
VLAN0010
  Spanning tree enabled protocol rstp
  Root ID    Priority    24586
             Address     0010.11ff.ce34
             Cost        4
             Port        1 (GigabitEthernet0/1)

  Bridge ID  Priority    32778  (priority 32768 sys-id-ext 10)
             Address     0062.ec4d.7880

Interface        Role Sts Cost      Prio.Nbr Type
---------------- ---- --- --------- -------- --------
Gi0/1            Root FWD 4         128.1    P2p
Gi0/2            Altn BLK 4         128.2    P2p`
    }
  ),
  ecCh.s(
    "EtherChannel",
    "Hard",
    "An engineer configures `channel-group 1 mode active` on SW1 and `channel-group 1 mode desirable` on SW2. In `show etherchannel summary`, `Po1` shows `(SD)` and member ports show `(I)`. What caused the bundle to fail?",
    "Protocol mismatch: `active` negotiates IEEE LACP while `desirable` negotiates Cisco proprietary PAgP, so the links fall back to standalone (`I`)",
    [
      ["LACP `active` can only form an EtherChannel with `passive`, never with another active protocol", "LACP `active` peers with both `active` and `passive`; the failure here is mixing LACP (`active`) with PAgP (`desirable`)."],
      ["Port-channel 1 is configured as a Layer 3 routed channel (`RU`) on one switch", "The flag `(SD)` explicitly indicates a Layer 2 (`S`) switched EtherChannel that is down (`D`)."],
      ["Both switches must use `mode on` whenever GigabitEthernet ports are bundled", "`mode on` forces static EtherChannel without negotiation; LACP (`active`/`active` or `active`/`passive`) works on all GigabitEthernet links."]
    ],
    "LACP uses `active`/`passive` while PAgP uses `desirable`/`auto`. Mixing `active` on SW1 with `desirable` on SW2 means neither side understands the other's negotiation frames, leaving `Po1(SD)` (Layer 2 down) and members in `(I)` (stand-alone).",
    "Memorize the pairs: LACP = `active`/`passive`; PAgP = `desirable`/`auto`; Static = `on`/`on`.",
    ["show etherchannel summary", "channel-group 1 mode active"],
    {
      cli: `SW1# show etherchannel summary
Flags:  D - down        P - bundled in port-channel
        I - stand-alone s - suspended
        R - Layer3      S - Layer2
Group  Port-channel  Protocol    Ports
------+-------------+-----------+-------------------------
1      Po1(SD)         LACP      Gi0/1(I)    Gi0/2(I)`
    }
  ),
  ecCh.s(
    "EtherChannel",
    "Hard",
    "In an LACP EtherChannel (`Po2`) between SW1 and SW2, `Gi0/3` is bundled `(P)` while `Gi0/4` is marked suspended `(s)`. Which configuration mismatch on `Gi0/4` explains why it was excluded from the bundle?",
    "`Gi0/4` has a different allowed VLAN list (or mismatched duplex/speed/trunk mode) compared to `Gi0/3` and `Po2`",
    [
      ["`Gi0/4` has a different MAC address than `Gi0/3`", "Physical Ethernet interfaces always have unique burned-in MAC addresses; EtherChannel aggregates them under one logical MAC."],
      ["`Gi0/4` is configured with `channel-group 2 mode passive` while SW2 uses `active`", "LACP `passive` + `active` is a valid negotiation pair and bundles normally."],
      ["LACP allows only one active member per Port-channel unless `lacp max-bundle 8` is entered", "LACP supports up to 8 active bundled links by default."]
    ],
    "All member interfaces in an EtherChannel must share identical Layer 1/Layer 2 parameters: speed, duplex, switchport mode (access/trunk), access VLAN or native VLAN, and allowed VLAN list. Any mismatch suspends the non-conforming port `(s)`.",
    "Always apply trunk/VLAN changes to `interface port-channel X` so IOS propagates them uniformly to all member ports.",
    ["show etherchannel summary", "show interfaces Gi0/4 switchport"]
  ),
  netAcc.s(
    "Trunking",
    "Hard",
    "SW1 and SW2 are connected by an 802.1Q trunk. SW1 logs `%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0/1 (1), with SW2 GigabitEthernet0/1 (99)`. What is the security and operational impact of this mismatch?",
    "Untagged frames sent by SW1 in VLAN 1 are received untagged by SW2 and forwarded into VLAN 99, leaking traffic across VLANs and risking STP loops",
    [
      ["The 802.1Q trunk immediately shuts down into `err-disabled` and drops all tagged VLANs", "A native VLAN mismatch does NOT shut down the trunk; tagged VLANs continue passing while untagged frames silently cross-connect VLAN 1 and VLAN 99."],
      ["Only CDP packets are dropped; user data frames are unaffected", "User frames belonging to VLAN 1 on SW1 are sent untagged and placed into VLAN 99 on SW2."],
      ["SW2 automatically changes its native VLAN to 1 after receiving three CDP messages", "CDP only detects and logs the mismatch; it never auto-reconfigures the native VLAN."]
    ],
    "Because native VLAN frames traverse an 802.1Q trunk without a VLAN tag, mismatched native VLANs cause frames from VLAN 1 on SW1 to be injected directly into VLAN 99 on SW2 (VLAN hopping/cross-talk) and can merge STP topologies across VLANs.",
    "Fix native VLAN mismatches immediately with `switchport trunk native vlan <id>` matching on both ends of the trunk.",
    ["show interfaces trunk", "switchport trunk native vlan 99"],
    {
      cli: `SW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      1

SW2# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      99`
    }
  ),
  netAcc.s(
    "VLANs",
    "Medium",
    "A Cisco IP Phone with a workstation plugged into its rear PC port connects to switchport `Gi0/10`. Which configuration correctly separates voice traffic (VLAN 20) from PC data traffic (VLAN 10) on this access port?",
    "`switchport mode access`, `switchport access vlan 10`, and `switchport voice vlan 20`",
    [
      ["`switchport mode trunk` and `switchport trunk allowed vlan 10,20`", "Standard phone ports should stay in `access` mode with `switchport voice vlan`, not full trunk mode (which exposes all trunk behavior to the endpoint)."],
      ["`switchport access vlan 10` and `switchport access vlan 20`", "Entering a second `switchport access vlan` command simply overwrites the first; an access port has only one data VLAN."],
      ["`switchport mode dynamic auto` and `switchport trunk native vlan 20`", "DTP `dynamic auto` does not negotiate a voice VLAN with an IP Phone, and voice frames should be tagged, not untagged native."]
    ],
    "Configuring `switchport mode access`, `switchport access vlan 10`, and `switchport voice vlan 20` instructs the switch (via CDP/LLDP-MED) to tell the IP Phone to tag voice frames with 802.1Q VLAN 20 while forwarding PC frames untagged in access VLAN 10.",
    "Remember: Voice VLAN ports look like access ports in `show interfaces trunk` (not listed as full trunks) yet carry 802.1Q-tagged voice frames.",
    ["show interfaces Gi0/10 switchport"]
  ),
  wlanCh.s(
    "WLAN",
    "Hard",
    "A remote branch office uses lightweight Cisco APs registered to a central data-center WLC across a WAN link. Management wants local branch Wi-Fi clients to retain access to local printers and LAN servers even if the WAN link to the central WLC fails. Which AP mode and WLAN setting meet this requirement?",
    "FlexConnect AP mode with FlexConnect Local Switching enabled on the WLAN",
    [
      ["Local AP mode with CAPWAP DTLS data encryption enabled", "In Local mode, all client data is centrally tunneled over CAPWAP to the WLC; if the WAN fails, all Wi-Fi client traffic stops."],
      ["Monitor AP mode with Rogue Detection enabled", "Monitor mode APs do not serve client traffic at all—they only scan RF channels for rogues/IDS."],
      ["Sniffer AP mode with Central Switching enabled", "Sniffer mode captures 802.11 frames for packet analysis and does not service user WLANs."]
    ],
    "Cisco FlexConnect allows branch APs to switch client data frames locally onto the branch switch VLANs while keeping control-plane management with the central WLC. During a WAN outage, FlexConnect APs enter standalone mode and keep locally switched SSIDs operating.",
    "Branch office + survive WAN outage to central WLC = FlexConnect Local Switching.",
    []
  ),
  wlanCh.s(
    "WLAN",
    "Medium",
    "A firewall sits between branch lightweight APs and a centralized Cisco WLC. Which UDP ports and default encryption behavior apply to the CAPWAP tunnels?",
    "UDP 5246 for CAPWAP Control (DTLS-encrypted by default) and UDP 5247 for CAPWAP Data (unencrypted by default unless data DTLS is enabled)",
    [
      ["TCP 5246 for CAPWAP Control and TCP 5247 for CAPWAP Data", "CAPWAP runs over UDP, not TCP."],
      ["UDP 5246 for CAPWAP Data and UDP 5247 for CAPWAP Control", "This swaps the port numbers: 5246 is Control, 5247 is Data."],
      ["UDP 1812 for CAPWAP Control and UDP 1813 for CAPWAP Data", "UDP 1812/1813 are RADIUS authentication and accounting ports, not CAPWAP."]
    ],
    "CAPWAP uses UDP port 5246 for the control channel (which is always DTLS-encrypted by default to protect AP management and credentials) and UDP port 5247 for the data channel (unencrypted by default, with optional DTLS).",
    "CAPWAP ports: 5246 = Control (encrypted by default), 5247 = Data (plaintext by default).",
    []
  ),
  netAcc.m(
    "STP",
    "Medium",
    "Which two statements accurately describe Cisco Spanning Tree Protocol protection features tested on CCNA 200-301 v1.1?",
    [
      "BPDU Guard places a PortFast-enabled access port into `err-disabled` if any BPDU is received",
      "Root Guard places a designated port into `root-inconsistent` if a superior BPDU is received"
    ],
    [
      ["Loop Guard disables STP on access ports facing workstations", "Loop Guard is enabled on root and alternate/blocking switch-to-switch ports to stop unidirectional-link loops, not on workstation ports."],
      ["Root Guard requires manual `shutdown` and `no shutdown` to recover after superior BPDUs stop", "Root Guard auto-recovers once superior BPDUs cease; BPDU Guard is the feature that requires err-disable recovery."],
      ["BPDU Guard prevents a switch from sending BPDUs out an interface", "Suppressing outbound BPDUs is BPDU Filter, not BPDU Guard."]
    ],
    "BPDU Guard protects edge access ports by err-disabling them if a rogue switch sends any BPDU, while Root Guard protects designated ports facing downstream switches by blocking (`root-inconsistent`) any port receiving a superior BPDU.",
    "Contrast: BPDU Guard = any BPDU on edge port (`err-disabled`); Root Guard = superior BPDU on designated port (`root-inconsistent`).",
    ["show spanning-tree inconsistentports", "show interfaces status err-disabled"]
  ),

  // ─── NETWORK FUNDAMENTALS (7 Questions) ─────────────────────────────────
  netFun.s(
    "Subnetting",
    "Hard",
    "Using VLSM on `192.168.50.0/24`, an engineer allocates subnets sequentially from largest to smallest: Sales (60 hosts), Engineering (28 hosts), Management (12 hosts), and a point-to-point WAN link (2 hosts). What is the network address and prefix length for the WAN link?",
    "192.168.50.112/30",
    [
      ["192.168.50.96/30", "`192.168.50.96/28` (addresses .96–.111) is consumed by Management (12 hosts requires 16 addresses, `/28`)."],
      ["192.168.50.128/30", "Sales uses `.0/26` (64), Engineering uses `.64/27` (32), and Management uses `.96/28` (16), ending at `.111`—so the WAN link starts at `.112`, not `.128`."],
      ["192.168.50.108/30", "`.108` falls inside Management's `192.168.50.96/28` block (.96–.111) and would overlap."]
    ],
    "Step-by-step VLSM: Sales (60 hosts) needs `/26` (64 IPs) → `.0–.63`; Engineering (28 hosts) needs `/27` (32 IPs) → `.64–.95`; Management (12 hosts) needs `/28` (16 IPs) → `.96–.111`; WAN (2 hosts) needs `/30` (4 IPs) → `192.168.50.112/30` (.112–.115).",
    "Add block sizes cleanly: 64 + 32 + 16 = 112 → next subnet starts at `.112`!",
    []
  ),
  netFun.s(
    "Subnetting",
    "Hard",
    "A junior administrator attempts to assign IP address `172.16.35.127` with mask `255.255.255.128` (`/25`) to a router interface, and Cisco IOS rejects it with `% Bad mask /25 for address 172.16.35.127`. Why?",
    "`172.16.35.127` is the directed broadcast address of the `172.16.35.0/25` subnet, not a usable host address",
    [
      ["`172.16.35.127` is the subnet ID (network address) of the second `/25` subnet", "The second `/25` subnet starts at `172.16.35.128/25`, not `.127`."],
      ["Class B `172.16.0.0` addresses cannot be subnetted beyond `/24`", "With CIDR/VLSM, `172.16.0.0/12` private space can be subnetted to any mask through `/32`."],
      ["Router interfaces only accept `/30` or `/24` masks", "Router interfaces accept any valid subnet mask as long as the IP is a usable host address within the subnet."]
    ],
    "A `/25` mask creates two blocks of 128 addresses per `/24`: `.0–.127` (usable `.1–.126`, broadcast `.127`) and `.128–.255` (usable `.129–.254`, broadcast `.255`). Because all 7 host bits of `.127` are `1`, it is the broadcast address and cannot be assigned to an interface.",
    "Fast check: For `/25`, block size is 128, so `.0`, `.127`, `.128`, and `.255` are NEVER usable host IPs.",
    []
  ),
  ipv6Fun.s(
    "IPv6",
    "Hard",
    "A router interface with MAC address `001A.2B3C.4D5E` is configured with `ipv6 address 2001:db8:10::/64 eui-64`. What full IPv6 address does the interface generate?",
    "2001:db8:10::21a:2bff:fe3c:4d5e",
    [
      ["2001:db8:10::1a:2bff:fe3c:4d5e", "This forgot to invert (flip) the 7th bit (U/L bit) of the first byte (`00` binary `0000 0000` must flip to `0000 0010` = `02`)."],
      ["2001:db8:10::21a:2bfe:ff3c:4d5e", "EUI-64 inserts `FFFE` in the middle of the MAC address, not `FEFF`."],
      ["2001:db8:10::11a:2bff:fe3c:4d5e", "Flipping the 7th bit modifies the 2s place (`0x02`), not the 1s place (`0x01`)."]
    ],
    "To compute EUI-64 from `001A.2B3C.4D5E`: (1) Split in half and insert `FFFE` → `001A:2BFF:FE3C:4D5E`. (2) Flip the 7th bit (the `2`s bit of the second hex digit): `00` (`0000 0000`) becomes `02` (`0000 0010`). (3) Drop leading zeros in the hextet → `2001:db8:10::21a:2bff:fe3c:4d5e`.",
    "EUI-64 shortcut: Flip the 2s bit of the 2nd hex nibble (0↔2, 1↔3, 4↔6, 5↔7, 8↔A, 9↔B, C↔E, D↔F) and insert `FFFE`.",
    ["show ipv6 interface brief"]
  ),
  ipv6Fun.s(
    "IPv6",
    "Hard",
    "An IPv6 host receives a Router Advertisement (RA) containing a `/64` prefix with flags **A=1, M=0, O=1**. How does the host obtain its IPv6 address and DNS server information?",
    "It generates its own IPv6 address via SLAAC (using the RA prefix) and contacts a Stateless DHCPv6 server for DNS and other options",
    [
      ["It requests both its IPv6 address and DNS servers from a Stateful DHCPv6 server", "Stateful DHCPv6 requires `M=1` (Managed Address Configuration flag set)."],
      ["It uses SLAAC only and never sends any DHCPv6 packets", "Setting `O=1` (Other Configuration flag) explicitly instructs the host to query DHCPv6 for non-address options like DNS."],
      ["It ignores the RA completely because both M and O must be set to 1", "`A=1, M=0, O=1` is the standard Cisco configuration for Stateless DHCPv6 (`ipv6 nd other-config-flag`)."]
    ],
    "In ICMPv6 Router Advertisements: `M=0, O=0` = SLAAC only; `M=0, O=1` = Stateless DHCPv6 (SLAAC for address + DHCPv6 for DNS/options); `M=1` = Stateful DHCPv6 (DHCPv6 assigns the address and options).",
    "Remember: `M` = Managed address (Stateful DHCPv6); `O` = Other options like DNS (Stateless DHCPv6).",
    ["ipv6 nd other-config-flag", "ipv6 nd managed-config-flag"]
  ),
  netFun.s(
    "Ethernet",
    "Hard",
    "Users on Switch A report sluggish throughput on a 100 Mbps copper uplink to Router R1. `show interfaces FastEthernet0/1` on Switch A shows rapidly climbing **late collisions**, while Router R1 shows climbing **CRC/FCS errors** and **runts**. What is the root cause?",
    "A duplex mismatch: Switch A is operating at half-duplex while Router R1 is hard-coded to full-duplex",
    [
      ["A speed mismatch between 100 Mbps on Switch A and 1000 Mbps on R1", "A speed mismatch prevents the link from coming up at all (`down/down`), rather than causing late collisions."],
      ["An 802.1Q native VLAN mismatch between Switch A and R1", "Native VLAN mismatches do not cause physical-layer late collisions or CRC errors."],
      ["An MTU mismatch causing oversized giant frames", "Oversized frames increment the `giants` counter, whereas half-duplex vs. full-duplex produces late collisions on the half-duplex side and CRC/runts on the full-duplex side."]
    ],
    "When one end is hard-coded to full-duplex and the other end auto-negotiates, the auto-negotiating side falls back to half-duplex. The full-duplex router transmits while receiving, causing the half-duplex switch to detect **late collisions** and abort frames mid-transmission—which the router sees as **runts** and **CRC errors**.",
    "Classic CCNA duplex-mismatch fingerprint: Half-duplex side = late collisions; Full-duplex side = CRC errors & runts.",
    ["show interfaces FastEthernet0/1", "duplex auto"],
    {
      cli: `SWA# show interfaces Fa0/1 | include duplex|collisions|CRC
  Half-duplex, 100Mb/s, media type is 10/100BaseTX
     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored
     1842 collisions, 0 interface resets, 1694 late collisions`
    }
  ),
  archCh.s(
    "Network architecture",
    "Medium",
    "In a modern data-center **Spine-Leaf** (Clos) fabric, which topological rule guarantees predictable, low-latency east-west communication between any two servers?",
    "Every leaf switch connects to every spine switch, leaf switches never connect directly to each other, and spine switches never connect directly to each other",
    [
      ["Leaf switches are daisy-chained in a ring using Rapid PVST+ to provide east-west paths", "Spine-leaf fabrics use Layer 3 ECMP between every leaf and every spine to eliminate STP-blocked links."],
      ["Servers connect directly to spine switches for minimum hop count", "Endpoints/servers connect strictly to leaf switches (ToR); spines only interconnect leaves."],
      ["All east-west traffic traverses a single active core spine while secondary spines stay in standby", "All spine links are simultaneously active using Equal-Cost Multi-Path (ECMP) routing."]
    ],
    "In a Spine-Leaf Clos architecture, every leaf uplinks to every spine with no leaf-to-leaf or spine-to-spine links. Any server-to-server (east-west) flow traverses the exact same number of hops (Leaf → Spine → Leaf), delivering uniform latency and ECMP bandwidth scaling.",
    "Spine-Leaf rule: Full mesh between tiers, ZERO links within the same tier.",
    []
  ),
  archCh.s(
    "Cloud",
    "Medium",
    "In a **cloud-managed network architecture** (such as Cisco Meraki, tested on CCNA 200-301 v1.1), what happens to local branch LAN and Wi-Fi user traffic if the branch's internet WAN link to the cloud management dashboard temporarily goes down?",
    "Local user data traffic continues forwarding normally across branch switches and APs because the data plane stays local while only cloud management/config updates pause",
    [
      ["All local switch ports and APs immediately shut down because every user packet is tunneled through the cloud dashboard", "Only lightweight out-of-band management/telemetry travels to the cloud; user data stays on the local data plane."],
      ["Switches revert to factory-default VLAN 1 configuration until cloud reachability returns", "Cloud-managed devices cache their running configuration locally and keep operating during cloud outages."],
      ["All local clients lose DHCP leases immediately because cloud-managed networks forbid local DHCP", "Local VLANs and local DHCP servers continue functioning independently of cloud dashboard reachability."]
    ],
    "Cloud-managed networking separates the centralized cloud management plane from the local on-premise data plane. Devices cache their configuration locally and continue switching and forwarding local traffic seamlessly if the cloud dashboard becomes temporarily unreachable.",
    "CCNA v1.1 Cloud-Managed key point: Out-of-band management goes to the cloud; user data stays local!",
    []
  ),

  // ─── IP SERVICES (5 Questions) ──────────────────────────────────────────
  ipSvc.s(
    "NAT",
    "Hard",
    "Examine the `show ip nat translations` output from edge router R1. Which address is the **Inside Global** address, and what type of NAT is operating?",
    "`203.0.113.5:1024` is the Inside Global address, and PAT (NAT Overload) is operating",
    [
      ["`10.1.1.25:51422` is the Inside Global address, and Static 1-to-1 NAT is operating", "`10.1.1.25` is a private RFC 1918 address on the LAN, making it the **Inside Local** address; port translation confirms PAT."],
      ["`198.51.100.80:443` is the Inside Global address, and Dynamic Pool NAT is operating", "`198.51.100.80:443` is the remote internet web server, making it the **Outside Global** (and Outside Local) address."],
      ["`203.0.113.5:1024` is the Outside Local address, and Static PAT is operating", "`203.0.113.5` is R1's public WAN address representing internal hosts to the internet (**Inside Global**)."]
    ],
    "In `show ip nat translations`, Inside Local is the host's private LAN IP (`10.1.1.25:51422`), Inside Global is its translated public IP and port (`203.0.113.5:1024`), and Outside Local/Global is the external server (`198.51.100.80:443`). Multiple internal hosts sharing `203.0.113.5` with distinct port numbers proves PAT (NAT Overload).",
    "Read the column headers carefully: Inside Local = private LAN IP; Inside Global = public translated IP.",
    ["show ip nat translations", "show ip nat statistics"],
    {
      cli: `R1# show ip nat translations
Pro Inside global      Inside local       Outside local      Outside global
tcp 203.0.113.5:1024   10.1.1.25:51422    198.51.100.80:443  198.51.100.80:443
tcp 203.0.113.5:1025   10.1.1.26:51908    198.51.100.80:443  198.51.100.80:443`
    }
  ),
  ipSvc.s(
    "DHCP",
    "Hard",
    "Workstations in VLAN 30 (`10.1.30.0/24`) connected to R1's `Gi0/0.30` (`10.1.30.1`) cannot obtain IP addresses from a centralized DHCP server at `10.1.99.10` (reachable via `Gi0/1`). Where must `ip helper-address 10.1.99.10` be configured, and what does R1 change in the forwarded DHCPDISCOVER?",
    "Configure it on `Gi0/0.30` (facing the clients); R1 converts the broadcast to a unicast to `10.1.99.10` and sets the `giaddr` field to `10.1.30.1`",
    [
      ["Configure it on `Gi0/1` (facing the DHCP server); R1 forwards the packet as a Layer 2 broadcast", "Helper addresses must be placed on the incoming interface facing the DHCP clients, and the relayed packet is unicast."],
      ["Configure it globally in `config` mode; R1 leaves `giaddr` as `0.0.0.0`", "`ip helper-address` is an interface subcommand, and setting `giaddr` to `10.1.30.1` is how the DHCP server knows which pool (`10.1.30.0/24`) to lease from."],
      ["Configure it on `Gi0/0.30`; R1 changes the destination UDP port from 67 to 68", "Client-to-server DHCP messages always target UDP port 67 (server); UDP 68 is the client port."]
    ],
    "Routers do not forward Layer 3 broadcasts (`255.255.255.255`). Placing `ip helper-address 10.1.99.10` on the client-facing gateway interface (`Gi0/0.30`) intercepts UDP 67 broadcasts, unicasts them to `10.1.99.10`, and stamps `giaddr = 10.1.30.1` so the server selects the matching VLAN 30 scope.",
    "Always put `ip helper-address` on the interface receiving the client's DHCP broadcast!",
    ["ip helper-address 10.1.99.10", "show ip interface Gi0/0.30"]
  ),
  qosCh.s(
    "QoS",
    "Hard",
    "When comparing QoS **Traffic Policing** versus **Traffic Shaping** on a WAN edge router, which statement is accurate?",
    "Traffic Shaping buffers excess packets in a queue to smooth bursts (adding delay), whereas Traffic Policing immediately drops or re-marks excess packets without buffering",
    [
      ["Traffic Policing buffers excess packets to prevent TCP retransmissions, while Shaping drops excess traffic immediately", "This reverses the definitions: Shaping buffers; Policing drops or re-marks."],
      ["Traffic Shaping can be applied in both inbound and outbound directions, while Policing is outbound-only", "Shaping is outbound-only (requires an output queue), whereas Policing can be applied inbound or outbound."],
      ["Neither Policing nor Shaping can re-mark DSCP values", "Policing can take a conform/exceed action to re-mark DSCP (markdown) instead of dropping."]
    ],
    "Shaping delays excess traffic in a buffer queue to match a target bit rate (outbound only, smooths bursts, avoids TCP tail-drop retransmissions at the cost of added jitter/delay). Policing enforces a strict rate cap inbound or outbound by immediately dropping or re-marking exceeding packets.",
    "Memory hook: **Shaping = queues/delays (outbound only)**; **Policing = drops/re-marks immediately (in or out)**.",
    ["show policy-map interface"]
  ),
  ipSvc.s(
    "NTP",
    "Medium",
    "Examine the `show ntp associations` output on R1. Which NTP peer is R1 currently synchronized with, and what stratum will R1 advertise to downstream switches?",
    "R1 is synchronized with `10.0.0.10` (marked `*`), and R1 will advertise itself as Stratum 3",
    [
      ["R1 is synchronized with `10.0.0.11` (marked `+`), and R1 will advertise Stratum 2", "The `+` symbol means a qualified candidate peer; `*` identifies the active system peer, and local stratum is always peer stratum + 1."],
      ["R1 is synchronized with `10.0.0.10`, and R1 will advertise Stratum 2", "An NTP client always increments the synchronized server's stratum by 1 (server stratum 2 → R1 becomes stratum 3)."],
      ["R1 is unsynchronized because Stratum 2 is not an atomic clock", "Stratum 1 is directly attached to a reference clock; Stratum 2–15 are valid synchronized levels (16 = unsynchronized)."]
    ],
    "In `show ntp associations`, `*` indicates the currently synchronized system peer (`10.0.0.10`, stratum 2). Because each NTP hop increases stratum by 1, R1 operates at Stratum 3 for its own downstream clients.",
    "NTP legend: `*` = synced system peer, `+` = candidate, `~` = configured; local stratum = server stratum + 1.",
    ["show ntp associations", "show ntp status"],
    {
      cli: `R1# show ntp associations
  address         ref clock       st   when   poll reach  delay  offset   disp
*~10.0.0.10       129.6.15.28      2     14     64   377  1.210  -0.412  0.840
+~10.0.0.11       129.6.15.29      2     22     64   377  2.104   0.185  0.910`
    }
  ),
  ipSvc.s(
    "Syslog",
    "Medium",
    "An engineer configures `logging host 10.1.50.10` and `logging trap warnings` on a switch. Which syslog severity levels will be sent to the syslog server?",
    "Levels 0 through 4 (Emergencies, Alerts, Critical, Errors, and Warnings)",
    [
      ["Level 4 (Warnings) only", "Cisco syslog traps are inclusive of the specified severity and every MORE severe (lower-numbered) level."],
      ["Levels 4 through 7 (Warnings, Notifications, Informational, and Debugging)", "Lower numbers are more severe in syslog; `logging trap warnings` filters OUT levels 5, 6, and 7."],
      ["Levels 0 through 5 (including Notifications such as interface up/down)", "Notifications is level 5, which is excluded when the threshold is set to `warnings` (level 4)."]
    ],
    "Syslog severity runs from 0 (Emergencies — most severe) to 7 (Debugging — least severe). Configuring `logging trap warnings` (level 4) sends levels 0, 1, 2, 3, and 4 to the external syslog server.",
    "Mnemonic for 0–7: **E**very **A**wesome **C**isco **E**ngineer **W**ill **N**eed **I**cecream **D**aily.",
    ["logging trap warnings", "show logging"]
  ),

  // ─── SECURITY FUNDAMENTALS (5 Questions) ────────────────────────────────
  secAcl.m(
    "ACLs",
    "Hard",
    "An engineer enters `access-list 101 permit tcp 10.10.16.0 0.0.3.255 any eq 443`. Which two source IP addresses match this ACE?",
    [
      "10.10.17.200",
      "10.10.19.254"
    ],
    [
      ["10.10.20.1", "Wildcard `0.0.3.255` allows the third octet to vary from `16` through `19` (`16 + 3 = 19`), so `20` does not match."],
      ["10.10.15.255", "Third octet `15` is below the base `16` and fails the strict `0` wildcard bits."],
      ["10.11.16.10", "The second octet wildcard is `0`, so it must strictly equal `10`."]
    ],
    "In wildcard mask `0.0.3.255`, `0` means 'must match' and `1` means 'ignore'. The third octet `3` (`00000011`) lets the last two bits vary across 4 values starting at `16`: `16, 17, 18, 19`. Thus `10.10.16.0` through `10.10.19.255` match.",
    "Fast wildcard trick: Add the wildcard octet to the base octet (when aligned): `16 + 3 = 19` → matches `.16.x` through `.19.x`.",
    ["show access-lists 101"]
  ),
  secAcl.s(
    "ACLs",
    "Hard",
    "Administrator workstation `192.168.10.50` cannot reach HTTPS (`443`) on server `10.20.30.40` after ACL `BRANCH_IN` is applied inbound on `Gi0/0`. Based on `show access-lists`, why is the traffic blocked?",
    "Sequence 10 denies the entire `192.168.10.0/24` subnet before sequence 20 is ever evaluated (top-down first-match processing)",
    [
      ["The implicit `deny any` at the end of the ACL is overriding sequence 20", "Sequence 10 matches and drops the packet immediately—evaluation never reaches sequence 20 or the implicit deny."],
      ["Extended ACLs cannot use the `host` keyword together with `eq 443`", "`permit tcp host 192.168.10.50 host 10.20.30.40 eq 443` is completely valid IOS syntax."],
      ["`BRANCH_IN` must be applied outbound on `Gi0/0` to filter traffic from `192.168.10.50`", "Extended ACLs are best placed inbound closest to the source (`Gi0/0`); the defect is ACE ordering."]
    ],
    "Cisco IOS evaluates Access Control Lists strictly from lowest sequence number to highest and stops at the **first match**. Because sequence 10 matches all of `192.168.10.0/24`, sequence 20 is shadowed and never hit (0 matches). Moving the permit to sequence 5 resolves it.",
    "Always inspect match counters and ACE order: more specific `permit`/`deny` statements must come BEFORE broader statements.",
    ["show access-lists BRANCH_IN"],
    {
      cli: `R1# show access-lists BRANCH_IN
Extended IP access list BRANCH_IN
    10 deny ip 192.168.10.0 0.0.0.255 any (48 matches)
    20 permit tcp host 192.168.10.50 host 10.20.30.40 eq 443
    30 permit ip any any (112 matches)`
    }
  ),
  secL2.s(
    "DHCP snooping/DAI",
    "Hard",
    "After enabling **Dynamic ARP Inspection (DAI)** on VLAN 20, all DHCP workstations communicate normally, but a statically addressed file server on untrusted port `Gi0/8` loses all network connectivity. What is the cleanest fix without disabling DAI?",
    "Create an ARP ACL mapping the server's static IP-to-MAC address and bind it to VLAN 20 with `ip arp inspection filter <acl> vlan 20` (or mark the server port trusted if policy permits)",
    [
      ["Add `ip dhcp snooping trust` on `Gi0/8` so DAI ignores ARP packets on that port", "`ip dhcp snooping trust` controls DHCP server messages, NOT DAI trust—DAI requires its own `ip arp inspection trust` or an ARP ACL."],
      ["Increase the DAI rate limit on `Gi0/8` to `none`", "Rate limiting only protects against ARP floods; the server's ARPs are dropped because it has no entry in the DHCP Snooping binding table."],
      ["Disable `ip dhcp snooping vlan 20` so DAI validates against the MAC address table instead", "DAI relies directly on the DHCP Snooping binding table; disabling DHCP snooping breaks dynamic host validation."]
    ],
    "DAI validates ARP packets on untrusted ports against the DHCP Snooping binding table. Because a static-IP server never performs DHCP, it has no binding entry and DAI drops its ARPs unless a static ARP ACL (`arp access-list` + `ip arp inspection filter`) is applied.",
    "Static IP host + DAI on untrusted port = needs `arp access-list` + `ip arp inspection filter`!",
    ["show ip arp inspection", "show ip dhcp snooping binding"]
  ),
  secL2.s(
    "Port security",
    "Hard",
    "Examine the `show port-security interface Gi0/5` output. A user plugged an unauthorized laptop into `Gi0/5`. Why is the port still `Secure-up` even though `Security Violation Count` incremented to `4`?",
    "The port security violation mode is set to `restrict`, which drops offending frames, increments the violation counter, and sends a syslog/SNMP alert without err-disabling the port",
    [
      ["The violation mode is `protect`, which increments the violation counter and logs syslog alerts", "`protect` silently drops offending frames WITHOUT incrementing `Security Violation Count` or sending syslog alerts."],
      ["The violation mode is `shutdown`, which only err-disables the port after 10 violations", "`shutdown` err-disables the port immediately on the very first violation."],
      ["`Aging Time` cleared the err-disabled state automatically before the output was captured", "Port-security aging ages out learned MAC addresses, not `err-disabled` port status (which requires `errdisable recovery`)."]
    ],
    "Port security's three violation modes differ sharply: `shutdown` (default) err-disables immediately; `restrict` keeps the port up, drops unauthorized frames, increments the violation counter, and logs syslog/SNMP; `protect` drops frames silently with NO counter increment and NO alert.",
    "Counter incremented + port still `Secure-up` = **`restrict`** mode every time!",
    ["show port-security interface Gi0/5"],
    {
      cli: `SW1# show port-security interface Gi0/5
Port Security              : Enabled
Port Status                : Secure-up
Violation Mode             : Restrict
Maximum MAC Addresses      : 1
Total MAC Addresses        : 1
Security Violation Count   : 4`
    }
  ),
  secWlan.s(
    "Wireless security",
    "Hard",
    "How does **WPA3-Personal** improve security over WPA2-Personal (PSK) when authenticating wireless clients using a passphrase?",
    "WPA3-Personal replaces the 4-way PSK handshake with Simultaneous Authentication of Equals (SAE / Dragonfly), mitigating offline dictionary attacks and adding forward secrecy alongside mandatory PMF (802.11w)",
    [
      ["WPA3-Personal mandates an external RADIUS server and EAP-TLS client certificates for every home user", "RADIUS/802.1X is used by WPA3-Enterprise, not WPA3-Personal."],
      ["WPA3-Personal reverts from AES-CCMP to TKIP to maintain backward compatibility with older IoT devices", "TKIP is deprecated and insecure; WPA3 uses AES-CCMP (128-bit) or GCMP-256 (192-bit suite)."],
      ["WPA3-Personal hides the SSID automatically so attackers cannot capture beacons", "SSID hiding is unrelated to WPA3 and does not prevent passive capture."]
    ],
    "In WPA2-Personal, an attacker who captures the 4-way handshake can run offline brute-force/dictionary attacks against the passphrase. WPA3-Personal uses SAE (Simultaneous Authentication of Equals), requiring live online interaction per guess, providing forward secrecy, and requiring Protected Management Frames (PMF).",
    "WPA3-Personal = **SAE (Dragonfly)** + **Forward Secrecy** + **Mandatory PMF (802.11w)**.",
    []
  ),

  // ─── AUTOMATION & PROGRAMMABILITY (5 Questions — CCNA v1.1) ─────────────
  autoCh.s(
    "Config management",
    "Hard",
    "How does **Terraform** differ operationally from **Ansible** in a modern CCNA 200-301 v1.1 network automation workflow?",
    "Terraform is a declarative Infrastructure-as-Code (IaC) provisioning tool written in HCL that tracks deployed resources in a state file (`terraform.tfstate`), whereas Ansible is an agentless configuration management tool using YAML playbooks without a persistent state file",
    [
      ["Terraform requires a Python agent installed directly on Cisco IOS switches, whereas Ansible uses HCL agents", "Neither tool requires an agent on Cisco IOS switches; Terraform uses provider APIs and Ansible uses SSH/NETCONF/REST."],
      ["Terraform is strictly procedural and executes step-by-step CLI scripts, while Ansible is strictly declarative with a state database", "This reverses their primary design models: Terraform is declarative with a state file; Ansible playbooks execute tasks sequentially without a state file."],
      ["Terraform can only configure on-premise Catalyst switches, whereas Ansible only provisions AWS/Azure VPCs", "Terraform excels at provisioning cloud and multi-vendor infrastructure via providers; Ansible excels at day-2 configuration management."]
    ],
    "CCNA 200-301 v1.1 specifically contrasts Terraform and Ansible. Terraform uses declarative HashiCorp Configuration Language (HCL) and a **state file** to plan, provision, and detect drift across cloud/network infrastructure, while Ansible uses agentless YAML playbooks over SSH/API for configuration management.",
    "CCNA v1.1 Automation shortcut: **Terraform = HCL + Declarative + State File (Provisioning)**; **Ansible = YAML + Agentless SSH/API (Config Mgmt)**.",
    []
  ),
  sdnCh.s(
    "Controllers",
    "Medium",
    "Under CCNA 200-301 v1.1, what distinguishes **Predictive AI** from **Generative AI** in enterprise network operations?",
    "Predictive AI/ML analyzes historical telemetry to forecast anomalies, capacity issues, and likely faults before outages occur, whereas Generative AI creates new outputs such as natural-language troubleshooting summaries or configuration drafts",
    [
      ["Predictive AI writes Python scripts automatically, whereas Generative AI only monitors SNMP interface counters", "This swaps the two concepts: Generative AI produces text/code/configs, while Predictive AI forecasts faults and trends from telemetry."],
      ["Generative AI replaces OSPF and BGP routing tables in real time, whereas Predictive AI replaces 802.1Q VLAN tagging", "Neither AI model replaces core Layer 2/Layer 3 forwarding protocols like OSPF, BGP, or 802.1Q."],
      ["Predictive AI and Generative AI are identical marketing terms for static threshold SNMP alerts", "Static threshold alerts are rule-based and non-ML; Predictive AI learns dynamic baselines, while Generative AI synthesizes new content."]
    ],
    "Cisco's CCNA v1.1 blueprint highlights both AI categories: Predictive AI/ML learns baselines from network telemetry to predict degradation and anomalies proactively, while Generative AI assists engineers by summarizing incidents, answering natural-language queries, and drafting remediation steps.",
    "Predictive AI = forecasts faults/trends from telemetry; Generative AI = generates summaries, answers, or config snippets.",
    []
  ),
  autoCh.m(
    "Config management",
    "Medium",
    "Which two statements accurately describe **Terraform** as an automation mechanism in CCNA 200-301 v1.1?",
    [
      "It uses a declarative configuration language (HCL) to define the desired end state of infrastructure",
      "It maintains a state file to map declared resources to real-world infrastructure and detect configuration drift"
    ],
    [
      ["It requires installing a Ruby client daemon on every managed router", "Ruby client agents are characteristic of Chef/Puppet, not Terraform."],
      ["It uses XML-only playbooks over Telnet port 23", "Terraform uses HCL (or JSON) and communicates over vendor/cloud provider APIs (HTTPS/REST), never Telnet."],
      ["It cannot preview planned changes before applying them to production", "`terraform plan` explicitly previews every create/update/destroy action before `terraform apply`."]
    ],
    "Terraform defines desired infrastructure declaratively in `.tf` (HCL) files, previews changes via `terraform plan`, and tracks deployed state in a state file so subsequent runs remain idempotent and detect drift.",
    "Remember Terraform's 3 core words for CCNA v1.1: **Declarative (HCL)**, **Provider plugins**, **State file**.",
    []
  ),
  autoCh.s(
    "REST/JSON",
    "Hard",
    "Examine the RESTCONF JSON payload returned from a Cisco IOS XE router. Which statement accurately describes the JSON data structure and the HTTP method needed to modify ONLY the `enabled` field without overwriting the rest of the interface configuration?",
    "`address` is a JSON array of objects nested inside `ietf-ip:ipv4`, and HTTP `PATCH` updates only the `enabled` field",
    [
      ["`address` is a JSON key-value string, and HTTP `PUT` updates only the `enabled` field without affecting other fields", "`[ ... ]` denotes a JSON array, and `PUT` replaces the entire target resource rather than performing a partial update."],
      ["`ietf-interfaces:interface` is a JSON array, and HTTP `GET` modifies the `enabled` field", "`{ ... }` denotes a JSON object, and `GET` is strictly read-only."],
      ["`enabled` is a JSON string, and HTTP `POST` deletes the interface configuration", "`true` without quotes is a JSON boolean, and `POST` creates a resource rather than deleting it."]
    ],
    "In JSON, `{}` is an object, `[]` is an array, and unquoted `true` is a boolean. In REST/RESTCONF, `PATCH` performs a partial modification of specific fields, whereas `PUT` replaces the entire resource and `POST` creates a new resource.",
    "REST CRUD verbs: `GET` = Read, `POST` = Create, `PUT` = Replace all, `PATCH` = Partial update, `DELETE` = Remove.",
    [],
    {
      cli: `{
  "ietf-interfaces:interface": {
    "name": "GigabitEthernet1",
    "enabled": true,
    "ietf-ip:ipv4": {
      "address": [
        { "ip": "10.0.1.1", "netmask": "255.255.255.0" }
      ]
    }
  }
}`
    }
  ),
  sdnCh.s(
    "SDN",
    "Medium",
    "In a Software-Defined Networking (SDN) controller architecture, which APIs sit **Northbound** versus **Southbound** relative to the controller?",
    "Northbound APIs (such as REST/JSON) connect external applications and orchestrators to the controller; Southbound APIs (such as NETCONF, RESTCONF, or OpenFlow) push policies from the controller down to network devices",
    [
      ["Southbound APIs connect business applications to the controller, while Northbound APIs connect the controller to switches", "This reverses the directions: North = up toward apps/orchestration; South = down toward network hardware."],
      ["Both Northbound and Southbound APIs strictly use SNMPv2c", "Modern SDN controllers use REST/JSON northbound and NETCONF/RESTCONF/OpenFlow/OpFlex southbound."],
      ["Northbound APIs carry end-user data-plane frames between VLANs", "APIs operate on the control/management plane; end-user frames stay in the data plane."]
    ],
    "In SDN architecture diagrams, the controller sits in the middle: **Northbound** points up to automation scripts, ITSM tools, and applications (typically REST APIs), while **Southbound** points down to routers and switches (NETCONF, RESTCONF, OpenFlow, OpFlex, or CLI/SSH).",
    "Think compass: North = UP to apps (REST); South = DOWN to switches/routers (NETCONF, OpenFlow).",
    []
  )
];

export default v11Elite;
