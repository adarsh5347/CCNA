import { mk } from "../build.js?v=78";

// ============================================================================
// CCNA 200-301 v2.0 (Effective Feb 3, 2027) Master Operational Bank (+60 Qs)
// Covers all Feb 3, 2027 blueprint expansions & operational troubleshooting:
//   1.0 Network Infrastructure & Connectivity (25%) — 12 Qs
//   2.0 Switching & Network Access (25%)            — 10 Qs
//   3.0 IP Routing (20%)                            — 12 Qs
//   4.0 Network Services & Security (20%)           — 14 Qs
//   5.0 AI, Network Operations & Management (10%)   — 12 Qs
// ============================================================================

const nfCable = mk("Network Fundamentals", 25, "v1c02");
const nfVirt = mk("Network Fundamentals", 25, "v2c15");
const nfIpv4 = mk("Network Fundamentals", 25, "v1c13");
const nfIpv6 = mk("Network Fundamentals", 25, "v1c24");
const nfWifi = mk("Network Fundamentals", 25, "v1c26");
const nfDhcp = mk("Network Fundamentals", 25, "v2c07");

const naSw = mk("Network Access", 25, "v1c07");
const naVlan = mk("Network Access", 25, "v1c08");
const naStp = mk("Network Access", 25, "v1c09");
const naEc = mk("Network Access", 25, "v1c10");
const naWlan = mk("Network Access", 25, "v1c27");

const ipRt = mk("IP Connectivity", 20, "v1c16");
const ipOspfv3 = mk("IP Connectivity", 20, "v1c25");
const ipFhrp = mk("IP Connectivity", 20, "v2c12");

const svcFile = mk("IP Services", 20, "v2c08");
const svcDns = mk("IP Services", 20, "v2c07");
const svcNat = mk("IP Services", 20, "v2c10");

const secAaa = mk("Security Fundamentals", 20, "v2c04");
const secL2 = mk("Security Fundamentals", 20, "v2c07");
const secAcl = mk("Security Fundamentals", 20, "v2c02");
const secVpn = mk("Security Fundamentals", 20, "v2c06");

const aiOps = mk("Automation and Programmability", 10, "v2c18");
const aiMgmt = mk("Automation and Programmability", 10, "v2c16");
const aiLog = mk("Automation and Programmability", 10, "v2c09");

const v20Blueprint = [
  // ═══════════════════════════════════════════════════════════════════════════
  // DOMAIN 1.0 — NETWORK INFRASTRUCTURE & CONNECTIVITY (12 Questions)
  // ═══════════════════════════════════════════════════════════════════════════
  nfCable.s(
    "Cabling",
    "Hard",
    "A 10 Gbps fiber uplink between CORE-1 and DIST-2 flaps intermittently and logs rising CRC errors. Based on the DOM transceiver output, what is the most likely physical cause?",
    "High optical loss on the receive fiber path from a dirty connector, sharp bend, or damaged cable",
    [
      ["A duplex mismatch between CORE-1 and DIST-2 forcing half-duplex CSMA/CD late collisions on the fiber link", "10 Gbps Ethernet fiber operates strictly in full-duplex mode and does not support half-duplex or CSMA/CD collisions."],
      ["The local SFP+ laser transmitter has failed and is no longer emitting sufficient optical power onto the fiber", "Tx Power is -2.4 dBm, sitting comfortably inside the normal operating window between -8.2 dBm and +0.5 dBm."],
      ["Switch chassis overheating has triggered an automatic thermal shutdown on the Te1/0/1 optical transceiver", "Temperature is 38.4 C, far below the 70.0 C high warning and 75.0 C high alarm thresholds."]
    ],
    "Digital Optical Monitoring (`show interfaces transceiver detail`) shows normal temperature, voltage, and Tx power (-2.4 dBm), but Rx power has dropped to -21.8 dBm — below the -18.0 dBm low-alarm threshold (`--`). Severely attenuated receive signal typically stems from contaminated LC ferrules, fiber macro-bends, damaged patch cords, or using the wrong fiber grade/distance.",
    "In `show interfaces transceiver detail`, `--` marks a Low Alarm and `++` marks a High Alarm. Low Rx with healthy Tx almost always means physical link loss.",
    ["show interfaces Te1/0/1 transceiver detail", "show interfaces Te1/0/1 counters errors"],
    {
      v2Obj: "1.1 Interface & Fiber",
      v2New: true,
      cli: `CORE-1# show interfaces Te1/0/1 transceiver detail
                                 High Alarm  High Warn  Low Warn   Low Alarm
           Temperature  Voltage  Threshold   Threshold  Threshold  Threshold
Port       (Celsius)    (Volts)  (C)         (C)        (C)        (C)
---------  -----------  -------  ----------  ---------  ---------  ---------
Te1/0/1      38.4        3.29      75.0        70.0       -5.0       -10.0

           Optical      Optical  High Alarm  High Warn  Low Warn   Low Alarm
           Tx Power     Rx Power Threshold   Threshold  Threshold  Threshold
Port       (dBm)        (dBm)    (dBm)       (dBm)      (dBm)      (dBm)
---------  -----------  -------  ----------  ---------  ---------  ---------
Te1/0/1      -2.4       -21.8--     0.5        -1.0      -14.0      -18.0`
    }
  ),
  nfCable.s(
    "Cabling",
    "Medium",
    "Users behind SW-ACC1 report severe file-transfer slowness on FastEthernet0/12. Reviewing the interface counters below, which misconfiguration explains the symptoms?",
    "A duplex mismatch: SW-ACC1 is in half-duplex while the connected NIC is hard-coded full-duplex",
    [
      ["A speed mismatch between 100 Mbps and 1000 Mbps causing the link to stay up with packet loss", "A copper speed mismatch prevents the physical Ethernet link from coming up at all (`down/down`) unless speed auto-negotiation succeeds."],
      ["An 802.1Q native VLAN mismatch causing oversized frames to be counted as late collisions", "Native VLAN mismatches do not generate Layer 1 late collisions; oversized tagged frames increment giants or MTU errors instead."],
      ["A Cat5e cable exceeding 100 meters that only causes output queue drops during burst traffic", "Excessive cable length drives CRC/input errors and link loss, whereas high late collisions specifically pinpoint half-duplex collisions past 64 bytes."]
    ],
    "A classic duplex mismatch occurs when one side is hard-coded to full-duplex (disabling auto-negotiation) and the partner defaults to half-duplex. The half-duplex side sees rapidly climbing **late collisions** and **deferred** frames, while the full-duplex side logs **CRC**, **frame**, and **runts** errors.",
    "Late collisions on a half-duplex port paired with CRC errors on the peer are the textbook fingerprint of a duplex mismatch.",
    ["show interfaces Fa0/12", "duplex auto", "speed auto"],
    {
      v2Obj: "1.1 Duplex Diagnostics",
      v2New: true,
      cli: `SW-ACC1# show interfaces FastEthernet0/12
FastEthernet0/12 is up, line protocol is up (connected)
  Half-duplex, 100Mb/s, media type is 10/100BaseTX
  0 runts, 0 giants, 0 throttles
  214 input errors, 198 CRC, 0 frame, 0 overrun, 0 ignored
  18492 collisions, 14620 late collision, 9842 deferred`
    }
  ),
  nfCable.s(
    "PoE",
    "Medium",
    "A new Wi-Fi 6E access point requiring 25.5 W is plugged into Gi1/0/8 on an access switch, but it never powers on. Based on the CLI output, why is PoE denied?",
    "Only 18.4 W remains in the switch PoE budget, which is below the 30.0 W PoE+ Class 4 requirement",
    [
      ["The port has `power inline never` configured, administratively blocking inline power on Gi1/0/8", "The Admin column for Gi1/0/8 shows `auto`, meaning inline power delivery is enabled rather than disabled."],
      ["IEEE 802.3af automatically throttles a 25.5 W access point down to 15.4 W so it boots normally", "When a powered device requests more wattage than the remaining switch budget allows, IOS enters `power-deny` instead of powering it."],
      ["Layer 2 Port Security shut down Gi1/0/8 before PoE discovery could classify the connected AP", "The switch status specifically reports `power-deny` (PoE budget exhaustion), not `err-disabled` from Port Security."]
    ],
    "An IEEE 802.3at (PoE+) Class 4 device draws up to 30.0 W from the PSE (25.5 W at the PD). Because `show power inline` shows only **18.4 W** remaining out of the 370.0 W switch power budget, the switch denies power (`power-deny`) on Gi1/0/8.",
    "Memorize PoE PSE budgets: 802.3af = 15.4 W, 802.3at (PoE+) = 30.0 W, 802.3bt Type 3 = 60 W, Type 4 = 90–100 W.",
    ["show power inline", "show power inline Gi1/0/8 detail"],
    {
      v2Obj: "1.1 PoE Diagnostics",
      v2New: true,
      cli: `SW-ACC2# show power inline
Module   Available     Used     Remaining
          (Watts)     (Watts)    (Watts)
------   ---------   --------   ---------
1          370.0       351.6       18.4

Interface Admin  Oper       Power   Device              Class Max
                            (Watts)
--------- ------ ---------- ------- ------------------- ----- ----
Gi1/0/7   auto   on         30.0    AIR-C9130AXI        4     30.0
Gi1/0/8   auto   power-deny 0.0     n/a                 4     30.0`
    }
  ),
  nfVirt.s(
    "Virtualization",
    "Easy",
    "Which statement accurately distinguishes containers from virtual machines hosted on a Type-1 hypervisor?",
    "Containers share the host OS kernel for lightweight isolation, while each VM runs a separate guest OS",
    [
      ["Containers require a dedicated bare-metal hypervisor and emulate full BIOS/UEFI hardware for each app", "Emulating virtual hardware and booting independent guest OS kernels is what hypervisor-based VMs do, not containers."],
      ["Virtual machines boot in milliseconds because they share the host OS kernel through Linux namespaces", "Sharing the host OS kernel via namespaces and cgroups is the defining efficiency advantage of containers over VMs."],
      ["Containers cannot communicate over virtual switches or expose TCP/UDP network ports to external hosts", "Container runtimes attach workloads to virtual bridge or overlay networks and map/expose TCP and UDP ports cleanly."]
    ],
    "A Type-1 (bare-metal) hypervisor runs directly on server hardware and provides each virtual machine with virtualized hardware and an independent guest operating system. Containers run atop a container engine (such as Docker/containerd) and share the underlying host OS kernel while isolating filesystems, processes, and networking — resulting in much smaller footprints and faster startup.",
    "CCNA v2.0 Objective 1.2 key contrast: VM = separate guest OS per workload; Container = shared host OS kernel.",
    [],
    { v2Obj: "1.2 VMs & Containers", v2New: true }
  ),
  nfIpv6.s(
    "IPv6",
    "Hard",
    "Router interface Gi0/1 has MAC address `5C:26:0A:11:9F:34` and is configured with `ipv6 address 2001:DB8:AC10::/64 eui-64`. Which full IPv6 unicast address does IOS assign?",
    "`2001:DB8:AC10:0:5E26:AFF:FE11:9F34`",
    [
      ["`2001:DB8:AC10:0:5C26:AFF:FE11:9F34`", "This forgets to invert the 7th bit (Universal/Local bit) of the first byte (`5C` binary `0101 1100` must flip to `0101 1110` = `5E`)."],
      ["`2001:DB8:AC10:0:5E26:AFE:FF11:9F34`", "The inserted 16-bit padding in the middle of the MAC address is `FFFE`, never `FEFF`."],
      ["`2001:DB8:AC10:0:5D26:AFF:FE11:9F34`", "Changing `5C` to `5D` flips the 8th bit (Individual/Group multicast bit) instead of the 7th bit (Universal/Local bit)."]
    ],
    "Modified EUI-64 splits the 48-bit MAC (`5C26:0A` and `11:9F34`), inserts `FFFE` in the middle (`5C26:0AFF:FE11:9F34`), and inverts the 7th bit of the first byte (`0x5C` = `0101 1100` → `0101 1110` = `0x5E`). Dropping leading zeros yields `2001:DB8:AC10:0:5E26:AFF:FE11:9F34`.",
    "Modified EUI-64 shortcut: split MAC in half → insert `FFFE` → XOR the second hex nibble with `2` (`C`↔`E`).",
    ["show ipv6 interface Gi0/1", "ipv6 address 2001:DB8:AC10::/64 eui-64"],
    { v2Obj: "1.4 IPv6 EUI-64", v2New: true }
  ),
  nfIpv6.s(
    "IPv6",
    "Medium",
    "After configuring a static IPv6 address on R1's GigabitEthernet0/1, clients cannot reach the gateway. What does the CLI output indicate?",
    "DAD detected another node already using `2001:DB8:20::1`, keeping the address inactive",
    [
      ["IPv6 unicast routing is disabled globally, preventing the interface from generating a link-local address", "The interface already has an active link-local address `FE80::1`; `DUPLICATE` specifically reports an NDP DAD conflict."],
      ["The prefix length `/64` is invalid on a broadcast Ethernet interface and must be shortened to `/48`", "`/64` is the standard prefix length for Ethernet LAN segments and SLAAC; `/48` is typically a site allocation."],
      ["An inbound IPv6 ACL is silently dropping all Router Solicitation packets from hosts on the segment", "Inbound ACL drops do not flag an interface's own IPv6 address as `[DUPLICATE]` during Neighbor Discovery DAD."]
    ],
    "Before activating any unicast IPv6 address, IOS sends a Neighbor Solicitation for the tentative address (Duplicate Address Detection, DAD). Receiving a Neighbor Advertisement proves another device on the link owns `2001:DB8:20::1`, marking it `[DUPLICATE]` and preventing use until the conflict is resolved.",
    "Always look for `[DUPLICATE]` or `[TENTATIVE]` in `show ipv6 interface` when an IPv6 gateway is unreachable.",
    ["show ipv6 interface Gi0/1", "show ipv6 neighbors"],
    {
      v2Obj: "1.4 IPv6 Troubleshooting",
      v2New: true,
      cli: `R1# show ipv6 interface GigabitEthernet0/1
GigabitEthernet0/1 is up, line protocol is up
  IPv6 is enabled, link-local address is FE80::1
  Global unicast address(es):
    2001:DB8:20::1, subnet is 2001:DB8:20::/64 [DUPLICATE]
  ND DAD is enabled, number of DAD attempts: 1`
    }
  ),
  nfWifi.m(
    "Wireless",
    "Medium",
    "An enterprise office experiences frequent co-channel interference and Bluetooth drops on its 2.4 GHz WLAN. Which two design adjustments best resolve the RF issue?",
    [
      "Assign adjacent 2.4 GHz APs exclusively to non-overlapping channels 1, 6, and 11 at 20 MHz width",
      "Steer dual-band capable clients toward 5 GHz or 6 GHz channels where far more non-overlapping channels exist"
    ],
    [
      ["Configure 40 MHz bonded channels across channels 3, 7, and 11 in the 2.4 GHz band", "Channel bonding to 40 MHz in 2.4 GHz consumes two-thirds of the entire band and worsens adjacent-channel interference."],
      ["Maximize transmit power on every 2.4 GHz access point to 100% so signals overpower neighbor APs", "Cranking transmit power increases cell overlap, co-channel interference, and asymmetric links where client radios cannot talk back."],
      ["Disable WPA2/WPA3 encryption so wireless frames spend less airtime on Layer 1 RF modulation", "Encryption adds minimal overhead and disabling it exposes the WLAN without fixing RF spectrum contention."]
    ],
    "The 2.4 GHz ISM band has only three non-overlapping 20 MHz channels (1, 6, and 11) and suffers interference from Bluetooth and microwaves. Using a 1-6-11 channel plan and migrating capable clients to 5 GHz / 6 GHz dramatically reduces RF contention.",
    "Never bond 40 MHz channels in 2.4 GHz enterprise designs — stick to 20 MHz on channels 1, 6, and 11.",
    [],
    { v2Obj: "1.5 Wireless RF", v2New: true }
  ),
  nfIpv4.s(
    "Client connectivity",
    "Medium",
    "A Windows workstation connects to a wall jack in VLAN 10 but cannot reach the internal web server `10.10.20.50` or the Internet. Based on `ipconfig`, what is the immediate diagnosis?",
    "The host received no DHCP lease and fell back to an APIPA link-local IP (`169.254.0.0/16`)",
    [
      ["The workstation received a valid private Class B lease but has a corrupted DNS suffix configuration", "`169.254.0.0/16` is RFC 3927 link-local APIPA (not a routable enterprise DHCP scope) and lacks a default gateway."],
      ["The default gateway was omitted because Windows automatically learns its gateway via ARP broadcast", "Hosts cannot learn a default gateway via ARP; the missing gateway confirms DHCP DORA never completed."],
      ["The NIC speed is down because Windows only generates `169.254.x.x` when the Ethernet cable is unplugged", "An unplugged cable shows `Media disconnected`; APIPA appears when Layer 1/2 link is up but no DHCP server responds."]
    ],
    "When a DHCP-enabled client has physical link up (`Autoconfiguration IPv4 Address: 169.254.x.x`) and receives no DHCP Offer, it assigns an APIPA address from `169.254.0.0/16` with no default gateway. Check the access port VLAN, STP PortFast, DHCP Snooping trust, or `ip helper-address` relay.",
    "`169.254.x.x` + blank Default Gateway = DHCP failure, NOT a DNS or routing-table problem.",
    ["ipconfig /all", "ipconfig /renew", "show ip dhcp binding"],
    {
      v2Obj: "1.6 Client Diagnostics",
      v2New: true,
      cli: `C:\\> ipconfig /all
Ethernet adapter Ethernet0:
   DHCP Enabled. . . . . . . . . . . : Yes
   Autoconfiguration Enabled . . . . : Yes
   Autoconfiguration IPv4 Address. . : 169.254.48.119(Preferred)
   Subnet Mask . . . . . . . . . . . : 255.255.0.0
   Default Gateway . . . . . . . . . :`
    }
  ),
  nfWifi.s(
    "Client connectivity",
    "Medium",
    "After upgrading the corporate SSID to mandatory WPA3-Personal (SAE) with Protected Management Frames (PMF) required, older warehouse barcode scanners fail to associate while modern laptops connect normally. What is the cleanest fix while maintaining WPA3 for modern devices?",
    "Enable WPA2/WPA3 Transition Mode with PMF set to Optional so both legacy and WPA3 clients join",
    [
      ["Disable SSID broadcasting so legacy barcode scanners automatically fall back to WEP authentication", "Hiding the SSID does not change security cipher negotiation and WEP is cryptographically broken."],
      ["Switch the 5 GHz radio from 802.11ac to 802.11ax-only mode so scanners negotiate faster beacons", "802.11ax (Wi-Fi 6) is even newer than WPA2 scanners and will further block legacy hardware."],
      ["Configure static IP addresses on every barcode scanner to bypass 802.11 authentication and PMF checks", "IP addressing operates at Layer 3 after Layer 2 802.11 association and WPA2/WPA3 key exchange succeed."]
    ],
    "WPA3 mandates 802.11w Protected Management Frames (PMF) and Simultaneous Authentication of Equals (SAE), which legacy WPA2-only hardware cannot negotiate. **WPA2/WPA3 Transition Mode** (PMF Optional) lets modern clients use WPA3-SAE while legacy scanners authenticate with WPA2-PSK (or segregate legacy IoT devices onto a dedicated VLAN/SSID).",
    "WPA3 requires PMF; if legacy clients fail to join after enabling WPA3, check Transition Mode / PMF Optional.",
    [],
    { v2Obj: "1.6 Client Wireless", v2New: true }
  ),
  nfDhcp.s(
    "Client connectivity",
    "Hard",
    "Clients in VLAN 20 (`10.20.20.0/24`) fail to receive IPv4 addresses from the centralized DHCP server `10.99.0.10` across R1. Inspect the topology and router config — why is DHCP relay failing?",
    "`ip helper-address` is placed on server-side Gi0/1 instead of client-facing subinterface Gi0/0.20",
    [
      ["`ip helper-address` only works on physical interfaces and is unsupported on 802.1Q router subinterfaces", "Cisco IOS fully supports `ip helper-address` on 802.1Q subinterfaces and Layer 3 SVIs facing client subnets."],
      ["DHCP relay requires `service dhcp` to be disabled on R1 before unicast forwarding to 10.99.0.10 begins", "Disabling `service dhcp` disables both the IOS DHCP server AND the DHCP relay agent entirely."],
      ["A router must also run `ip dhcp pool VLAN20` locally whenever `ip helper-address` forwards broadcasts", "Configuring a local pool on the relay router defeats centralized relay and can hand out conflicting leases."]
    ],
    "A DHCP relay agent (`ip helper-address <server-ip>`) MUST be applied to the **inbound Layer 3 interface receiving client DHCP Discover broadcasts** (`Gi0/0.20`). Placing it on the server-facing link `Gi0/1` does nothing because client broadcasts from VLAN 20 never cross R1 to reach `Gi0/1`.",
    "Always place `ip helper-address` on the client's default gateway interface (SVI or subinterface), NEVER on the server-side interface.",
    ["show running-config interface Gi0/0.20", "ip helper-address 10.99.0.10"],
    {
      v2Obj: "1.7 DHCPv4 Relay",
      v2New: true,
      topology: `[VLAN 20 Clients] --(10.20.20.0/24)--> [Gi0/0.20  R1  Gi0/1] --(10.99.0.0/24)--> [DHCP Server 10.99.0.10]`,
      cli: `R1# show running-config
interface GigabitEthernet0/0.20
 encapsulation dot1Q 20
 ip address 10.20.20.1 255.255.255.0
!
interface GigabitEthernet0/1
 ip address 10.99.0.1 255.255.255.0
 ip helper-address 10.99.0.10`
    }
  ),
  nfDhcp.s(
    "Packet capture",
    "Hard",
    "Examine the packet capture taken on the DHCP server NIC after clients in branch VLAN 30 report losing network access. What does this capture prove?",
    "Relay and server both worked, so the return path or switch DHCP Snooping is dropping the Offer",
    [
      ["The client never transmitted a DHCP Discover because its Ethernet cable is physically disconnected", "Frames #1 and #3 show relayed DHCP Discover packets originating from `10.30.0.1` with client MAC `00:50:79:66:68:01`."],
      ["The DHCP server scope for `10.30.0.0/24` is completely exhausted and cannot allocate any IP address", "Frames #2 and #4 show the server actively offering `10.30.0.45`; an exhausted scope produces no Offer (or a NAK)."],
      ["The client rejected `10.30.0.45` via DHCP Decline after detecting an IPv4 address conflict via ARP", "No DHCP Request or DHCP Decline appears in the capture; the client simply keeps retrying Discover because it never receives the Offer."]
    ],
    "Seeing repeated `Discover (giaddr 10.30.0.1)` → `Offer (yiaddr 10.30.0.45)` with **no subsequent Request** proves that client-to-server relay works AND the server pool has free leases, but the Offer never reaches the client — commonly due to missing DHCP Snooping `ip dhcp snooping trust` on the switch uplink or an ACL/return-route drop.",
    "PCAP rule for DHCP DORA: Discover + Offer repeating without Request means the Offer is being dropped on the way back to the client.",
    ["show ip dhcp snooping", "show ip dhcp binding"],
    {
      v2Obj: "1.7 PCAP DHCP Triage",
      v2New: true,
      packet: `No. Time     Source         Destination    Proto Info
1   0.000000 10.30.0.1      10.99.0.10     DHCP  DHCP Discover - Transaction ID 0x9a1c (giaddr=10.30.0.1, chaddr=00:50:79:66:68:01)
2   0.002140 10.99.0.10     10.30.0.1      DHCP  DHCP Offer    - Transaction ID 0x9a1c (yiaddr=10.30.0.45)
3   4.001120 10.30.0.1      10.99.0.10     DHCP  DHCP Discover - Transaction ID 0x9a1c (giaddr=10.30.0.1, chaddr=00:50:79:66:68:01)
4   4.003095 10.99.0.10     10.30.0.1      DHCP  DHCP Offer    - Transaction ID 0x9a1c (yiaddr=10.30.0.45)`
    }
  ),
  nfCable.t(
    "Cabling",
    "Easy",
    "Match each Cisco IOS interface error counter to its primary physical or Layer 2 cause.",
    [
      ["Runts", "Frames smaller than 64 bytes with a bad FCS, often from collisions"],
      ["Giants", "Frames exceeding 1518 bytes (or 1522 bytes with 802.1Q tag) and bad FCS"],
      ["CRC errors", "Frames failing the Frame Check Sequence due to noise, bad cabling, or duplex mismatch"],
      ["Late collisions", "Collisions detected after the first 512 bits (64 bytes), pointing to duplex mismatch or excess length"]
    ],
    "Interface error counters narrow down Layer 1/2 faults rapidly: Runts (<64 B), Giants (>1518 B), CRC (FCS corruption from electromagnetic interference, bad cable, or duplex mismatch), and Late Collisions (>64 B into transmission, classic duplex mismatch or >100 m copper run).",
    "Runts < 64B, Giants > 1518B, Late collisions = duplex mismatch or cable too long.",
    ["show interfaces", "show interfaces counters errors"],
    { v2Obj: "1.1 Interface Counters", v2New: true }
  ),

  // ═══════════════════════════════════════════════════════════════════════════
  // DOMAIN 2.0 — SWITCHING & NETWORK ACCESS (10 Questions)
  // ═══════════════════════════════════════════════════════════════════════════
  naSw.s(
    "Switch interfaces",
    "Medium",
    "An engineer runs `ip address 10.1.12.1 255.255.255.252` directly on Catalyst interface `Gi1/0/24` and IOS rejects the command with `% Invalid input detected`. What command must be entered first?",
    "`no switchport` in interface configuration mode to convert Gi1/0/24 into a Layer 3 routed port",
    [
      ["`ip routing` in global configuration mode because Layer 2 ports accept IP addresses once routing is on", "`ip routing` enables Layer 3 forwarding globally, but physical switch ports remain Layer 2 until `no switchport` is applied."],
      ["`switchport mode trunk` so the port can carry routed IPv4 packets across multiple VLAN headers", "Trunk mode configures Layer 2 802.1Q tagging; it still prohibits assigning an IP address directly to the physical interface."],
      ["`encapsulation dot1Q 1` so the Layer 3 switch understands Ethernet II framing on the physical uplink", "Subinterface `encapsulation dot1Q` is used for Router-on-a-Stick subinterfaces, not on a physical L2 switchport."]
    ],
    "On Cisco multilayer switches, physical interfaces default to Layer 2 (`switchport`). Entering `no switchport` disables Layer 2 switching on that interface and converts it to a routed Layer 3 interface capable of accepting an `ip address` directly.",
    "Multilayer switch uplink rule: `no switchport` first, then `ip address`, and ensure `ip routing` is enabled globally.",
    ["interface Gi1/0/24", "no switchport", "show interfaces Gi1/0/24 switchport"],
    {
      v2Obj: "2.1 L2/L3 Interfaces",
      v2New: true,
      cli: `MLS-1(config)# interface GigabitEthernet1/0/24
MLS-1(config-if)# ip address 10.1.12.1 255.255.255.252
                   ^
% Invalid input detected at '^' marker.`
    }
  ),
  naVlan.s(
    "Trunking",
    "Hard",
    "Hosts in VLAN 30 on SW1 cannot ping hosts in VLAN 30 on SW2 across trunk Gi0/1, and CDP repeatedly logs a warning. Based on the outputs from both switches, which two mismatches must be corrected? Select the single best diagnosis.",
    "SW1 has native VLAN 1 while SW2 has native VLAN 99, AND SW2's trunk allowed list excludes VLAN 30",
    [
      ["SW1 is using ISL encapsulation while SW2 is using 802.1Q, preventing all VLANs from traversing Gi0/1", "Both `show interfaces trunk` tables display `802.1q` under the Encapsulation column."],
      ["SW1 and SW2 have mismatched DTP modes, leaving Gi0/1 stuck in static access mode on SW2", "Both switches show Status `trunking`, confirming the 802.1Q trunk link itself is operationally active."],
      ["VLAN 30 is pruned by STP on SW1, whereas SW2 allows and forwards VLAN 30 frames normally", "SW1 allows VLANs 1-4094 (including 30), while SW2 explicitly restricts `Vlans allowed on trunk` to `1,10,20,99` — omitting VLAN 30."]
    ],
    "Comparing both `show interfaces trunk` outputs reveals two separate faults: (1) Native VLAN mismatch (1 on SW1 vs. 99 on SW2, causing CDP warnings and VLAN hopping risk), and (2) VLAN 30 is missing from SW2's `switchport trunk allowed vlan` list (`1,10,20,99`), blocking all VLAN 30 traffic.",
    "Always inspect ALL THREE sections of `show interfaces trunk`: Mode/Native VLAN, Vlans allowed, and Vlans in spanning tree forwarding state.",
    ["show interfaces trunk", "switchport trunk allowed vlan add 30", "switchport trunk native vlan 99"],
    {
      v2Obj: "2.1 802.1Q Trunks",
      v2New: true,
      cli: `SW1# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      1
Port        Vlans allowed on trunk
Gi0/1       1-4094

SW2# show interfaces trunk
Port        Mode         Encapsulation  Status        Native vlan
Gi0/1       on           802.1q         trunking      99
Port        Vlans allowed on trunk
Gi0/1       1,10,20,99`
    }
  ),
  naEc.s(
    "EtherChannel",
    "Hard",
    "An engineer configures a 2-link LACP EtherChannel between SW1 and SW2, but `show etherchannel summary` on SW1 shows `I` next to both physical ports. What caused this state?",
    "SW2 uses static `mode on` instead of LACP (`active`/`passive`), so SW1 receives no LACP PDUs",
    [
      ["Both switches are set to `mode active`, creating an LACP master election deadlock on Port-channel1", "LACP `active` + `active` is the recommended configuration and forms a healthy bundle cleanly."],
      ["One member link is down at Layer 1, which forces LACP to put the other healthy link into `I` standalone mode", "A down link shows flag `D` while the remaining up link stays bundled (`P`); `I` means the port operates standalone because LACP negotiation failed."],
      ["Rapid PVST+ placed Po1 into Root-Inconsistent state because PortFast was enabled on Gi0/1 and Gi0/2", "Spanning-tree blocking does not change EtherChannel membership flags from `P` (bundled) to `I` (stand-alone)."]
    ],
    "In `show etherchannel summary`, flag `(I)` means **stand-alone** — the port is up and sending LACP PDUs (`active`), but the remote switch is not responding with LACP (for example, it is set to static `mode on` or has no channel-group configured). Mixing `active` with `on` never bundles.",
    "LACP combinations that bundle: `active + active` or `active + passive`. Never mix `active/passive` with `on`!",
    ["show etherchannel summary", "channel-group 1 mode active"],
    {
      v2Obj: "2.1 LACP EtherChannel",
      v2New: true,
      cli: `SW1# show etherchannel summary
Flags:  D - down        P - bundled in port-channel
        I - stand-alone s - suspended
Group  Port-channel  Protocol    Ports
------+-------------+-----------+-----------------------------------------------
1      Po1(SD)         LACP      Gi0/1(I)    Gi0/2(I)`
    }
  ),
  naEc.d(
    "EtherChannel",
    "Hard",
    "Arrange the Cisco IOS-XE steps in the correct operational sequence to build a Layer 3 LACP EtherChannel (`Port-channel 10`) between two multilayer switches.",
    [
      "Select the physical member ports using `interface range Gi1/0/1 - 2`",
      "Convert the member ports to routed interfaces with `no switchport`",
      "Bind the members to LACP using `channel-group 10 mode active`",
      "Enter `interface port-channel 10` and assign the IPv4 address (`ip address 10.0.10.1 255.255.255.252`)",
      "Verify `Po1(RU)` and `(P)` member flags with `show etherchannel summary`"
    ],
    "For a Layer 3 EtherChannel, the physical member interfaces must first be converted with `no switchport` (removing any IP from members) and joined into the LACP channel-group. The IP address is then configured ONLY on the logical `interface port-channel 10`, and verified by checking `(RU)` (Layer 3 + In Use) and `(P)` flags.",
    "L3 EtherChannel golden rule: `no switchport` on members, `ip address` ONLY on `interface port-channel X`.",
    ["interface range Gi1/0/1 - 2", "no switchport", "channel-group 10 mode active", "show etherchannel summary"],
    { v2Obj: "2.1 L3 Port-Channel", v2New: true }
  ),
  naVlan.s(
    "VLANs",
    "Medium",
    "Multilayer switch MLS-1 has `interface Vlan50` configured with `no shutdown` and a valid IP address, yet `show ip interface brief` reports `Vlan50` as `up / down`. What is the most likely reason?",
    "VLAN 50 does not exist in the VLAN database or has no active up/up access or trunk port forwarding VLAN 50",
    [
      ["`ip routing` has not been enabled globally, which forces every Switch Virtual Interface into line protocol down", "Even a Layer 2 switch without `ip routing` brings up its management SVI `up/up` once the VLAN is active on a port."],
      ["The SVI is missing an `encapsulation dot1Q 50` statement required before line protocol transitions to up", "SVIs inherently bind to their VLAN ID by interface number (`Vlan50`) and never take `encapsulation dot1Q`."],
      ["An ACL applied inbound on `interface Vlan50` has blocked ICMP pings and forced the line protocol down", "Access control lists filter packets in software/TCAM and never alter interface Layer 1/Layer 2 up/down state."]
    ],
    "For an SVI (`interface Vlan50`) to reach `up/up`, three conditions must hold: (1) VLAN 50 must exist and be active in the VLAN database, (2) at least one Layer 2 access or trunk port carrying VLAN 50 must be `up/up` and STP-forwarding (unless excluded from autostate), and (3) the SVI itself must be `no shutdown`.",
    "SVI `up/down` checklist: `show vlan brief` (exists?) → `show interfaces trunk` / access ports (at least 1 active forwarding port?).",
    ["show ip interface brief", "show vlan id 50", "vlan 50"],
    {
      v2Obj: "2.1 SVI Troubleshooting",
      v2New: true,
      cli: `MLS-1# show ip interface brief | include Vlan50
Vlan50                 10.50.0.1       YES manual up                    down

MLS-1# show vlan id 50
VLAN id 50 not found in current VLAN database`
    }
  ),
  naStp.s(
    "STP",
    "Medium",
    "Examine the Rapid PVST+ output on SW3 for VLAN 10. Why is `Gi0/2` in the `Altn BLK` (Alternate Blocking) state instead of `Back BLK` (Backup Blocking)?",
    "`Gi0/2` hears superior BPDUs from a neighbor switch, giving an alternate path to the Root Bridge",
    [
      ["`Gi0/2` is connected to the same shared hub segment as another designated port on SW3 itself", "Receiving SW3's own superior BPDU on a shared segment produces a `Backup (Back)` port, not an `Alternate (Altn)` port."],
      ["`Gi0/2` has a lower port priority than `Gi0/1` and therefore won the Root Port tiebreaker for VLAN 10", "The Root Port is `Gi0/1` (`Root FWD`), which has the lower port number (`128.1` vs `128.2`) and equal cost `4`."],
      ["BPDU Guard has placed `Gi0/2` into `Altn BLK` because an end-user laptop sent a rogue BPDU", "BPDU Guard shuts the interface into `err-disabled` rather than transitioning it to STP `Altn BLK`."]
    ],
    "In Rapid PVST+ (802.1w), an **Alternate** port receives a superior BPDU from *another* switch and acts as an immediate hot-standby backup for the Root Port (`Gi0/1`). A **Backup** port only occurs when a switch receives its *own* superior BPDU on a shared medium (such as a hub).",
    "RSTP port roles: Alternate = backup to Root Port (superior BPDU from another switch); Backup = backup to Designated Port (own BPDU via hub).",
    ["show spanning-tree vlan 10"],
    {
      v2Obj: "2.0 Rapid PVST+ STP",
      v2New: true,
      cli: `SW3# show spanning-tree vlan 10
Interface           Role Sts Cost      Prio.Nbr Type
------------------- ---- --- --------- -------- --------------------------------
Gi0/1               Root FWD 4         128.1    P2p
Gi0/2               Altn BLK 4         128.2    P2p
Gi0/10              Desg FWD 4         128.10   P2p Edge`
    }
  ),
  naWlan.s(
    "WLAN",
    "Medium",
    "A newly installed lightweight Cisco AP boots in a remote VLAN (`10.40.0.0/24`) with no WLC on the local subnet, receives a DHCP lease, yet never discovers or joins the central WLC at `10.99.0.50`. Which two DHCP/DNS mechanisms normally enable Layer 3 WLC discovery? Pick the best answer.",
    "Configure DHCP Option 43 with the WLC management IP OR a DNS A record for `CISCO-CAPWAP-CONTROLLER.<domain>`",
    [
      ["Configure DHCP Option 150 with the WLC IP OR enable CDP on the access switch port facing the AP", "Option 150 locates TFTP servers for Cisco IP Phones, and CDP is strictly Layer 2 so it cannot locate a remote Layer 3 WLC."],
      ["Configure `ip helper-address` pointing to UDP 5247 OR assign the AP a static link-local `169.254.x.x` IP", "CAPWAP discovery runs over UDP 5246, and `169.254.x.x` APIPA addresses are non-routable and cannot reach `10.99.0.50`."],
      ["Enable Rapid PVST+ PortFast on the AP port OR configure `switchport mode trunk` with native VLAN 99", "Spanning-Tree PortFast speeds Layer 2 forwarding, but it does not inform the AP of the remote WLC's IPv4 address."]
    ],
    "When a lightweight AP sits in a different Layer 3 subnet from its WLC, Layer 2 broadcast discovery cannot cross the router. The AP discovers the WLC via **DHCP Option 43** (vendor-specific WLC IP list), resolving **`CISCO-CAPWAP-CONTROLLER.<local-domain>`** in DNS, or previously primed WLC IPs.",
    "Remote-subnet WLC discovery mechanisms: DHCP Option 43 + DNS `CISCO-CAPWAP-CONTROLLER` (NOT Option 150!).",
    ["show capwap client rcb", "show ip dhcp pool"],
    { v2Obj: "2.0 AP WLC Discovery", v2New: true }
  ),
  naVlan.m(
    "VLANs",
    "Medium",
    "An access port connects a Cisco IP Phone (which powers via PoE and has a desktop PC daisy-chained behind it). Which two statements accurately describe how the switch handles frames on that port?",
    [
      "The switch advertises the Voice VLAN ID to the IP Phone using CDP or LLDP-MED so voice frames arrive 802.1Q-tagged",
      "Frames from the desktop PC behind the IP Phone arrive untagged and are placed into the port's configured access (data) VLAN"
    ],
    [
      ["The switchport must be configured with `switchport mode trunk` so the IP phone and PC can both communicate", "A standard access port with `switchport mode access`, `switchport access vlan`, and `switchport voice vlan` handles both VLANs cleanly."],
      ["Voice traffic from the IP phone is always sent untagged while desktop PC frames carry an 802.1Q tag", "The exact opposite is true: IP phone voice traffic is 802.1Q-tagged (with CoS marking) while PC data stays untagged."],
      ["Both the IP phone and the desktop PC must share the exact same MAC address on the switchport", "The IP phone and daisy-chained PC have distinct MAC addresses (requiring Port Security `maximum 2` or `maximum 3`)."]
    ],
    "Configuring `switchport access vlan <data>` and `switchport voice vlan <voice>` turns the port into a mini-trunk: CDP/LLDP-MED tells the IP phone to tag voice traffic with the Voice VLAN ID, while the attached PC sends standard untagged frames placed in the Data VLAN.",
    "IP Phone + PC port: Voice = tagged (learned via CDP/LLDP-MED), PC Data = untagged (access VLAN).",
    ["switchport mode access", "switchport access vlan 10", "switchport voice vlan 20"],
    { v2Obj: "2.2 Endpoint Access", v2New: true }
  ),
  naVlan.s(
    "Trunking",
    "Hard",
    "A newly installed Linux server connected to an access port (`switchport access vlan 20`) cannot ping its default gateway `10.20.0.1`. A packet capture on the switch mirror shows the outbound frame below. What is the root cause?",
    "The Linux server is sending 802.1Q-tagged frames (VID 20) into a switchport configured as an untagged access port",
    [
      ["The server's Ethernet NIC is sending an invalid destination MAC because ARP broadcasts must use `01:80:C2:00:00:00`", "ARP Requests correctly use the broadcast MAC `ff:ff:ff:ff:ff:ff`; `01:80:C2:00:00:00` is the Spanning Tree BPDU multicast MAC."],
      ["EtherType `0x0806` indicates an IPv6 Neighbor Solicitation frame that cannot resolve an IPv4 gateway", "`0x0806` is the standard EtherType for IPv4 ARP; `0x86DD` is IPv6."],
      ["The switch dropped the frame because VLAN 20 requires `TPID 0x88A8` (QinQ) instead of `0x8100`", "Standard single-tagged 802.1Q frames use TPID `0x8100`; the fault is sending ANY tag into a non-trunk access port."]
    ],
    "An Ethernet access port expects **untagged** frames. Because the Linux server has a VLAN subinterface tagging outbound frames with `802.1Q TPID 0x8100, VID 20`, the access switchport drops the tagged frames. Either remove VLAN tagging on the server NIC or convert the switchport to an 802.1Q trunk.",
    "PCAP clue: `802.1Q (0x8100)` header arriving on an access port (non-voice) is dropped by the switch.",
    ["show interfaces Gi1/0/5 switchport"],
    {
      v2Obj: "2.1 PCAP 802.1Q Tag",
      v2New: true,
      packet: `Frame 1: 64 bytes on wire
Ethernet II, Src: 52:54:00:aa:11:22, Dst: ff:ff:ff:ff:ff:ff, Type: 802.1Q Virtual LAN (0x8100)
802.1Q Virtual LAN, PRI: 0, DEI: 0, ID: 20, Type: ARP (0x0806)
Address Resolution Protocol (request): Who has 10.20.0.1? Tell 10.20.0.50`
    }
  ),
  naSw.t(
    "Switch interfaces",
    "Easy",
    "Match each IEEE Power over Ethernet (PoE) standard to its maximum power sourced by the switch (PSE).",
    [
      ["IEEE 802.3af (PoE)", "Up to 15.4 W sourced by PSE (12.95 W at PD)"],
      ["IEEE 802.3at (PoE+)", "Up to 30.0 W sourced by PSE (25.5 W at PD)"],
      ["IEEE 802.3bt Type 3 (4PPoE)", "Up to 60 W sourced by PSE over all 4 twisted pairs (51 W at PD)"],
      ["IEEE 802.3bt Type 4 (4PPoE)", "Up to 90–100 W sourced by PSE over all 4 twisted pairs (71 W at PD)"]
    ],
    "Modern enterprise switches power IP phones, Wi-Fi 6/6E/7 APs, and PTZ cameras using standardized PoE tiers: 802.3af (15.4 W), 802.3at PoE+ (30 W), and 4-pair 802.3bt Type 3 (60 W) / Type 4 (90–100 W).",
    "PoE PSE ladder to memorize: 15.4 W (af) → 30 W (at) → 60 W (bt Type 3) → 90–100 W (bt Type 4).",
    ["show power inline"],
    { v2Obj: "2.2/1.1 PoE Standards", v2New: true }
  ),

  // ═══════════════════════════════════════════════════════════════════════════
  // DOMAIN 3.0 — IP ROUTING (12 Questions)
  // ═══════════════════════════════════════════════════════════════════════════
  ipOspfv3.s(
    "OSPFv3",
    "Hard",
    "An engineer attempts to start single-area OSPFv3 on a pure IPv6 router (no IPv4 addresses configured on any interface) and receives the console error below. What resolves the issue?",
    "Manually configure a 32-bit `router-id` (such as `router-id 1.1.1.1`) under `ipv6 router ospf 1`",
    [
      ["Configure a 128-bit IPv6 address as the `router-id` because OSPFv3 does not accept 32-bit identifiers", "OSPFv3 STILL requires a 32-bit IPv4-formatted Router ID; 128-bit IPv6 addresses are rejected by the `router-id` command."],
      ["Add a `network 2001:DB8::/32 area 0` statement under `ipv6 router ospf 1` to activate the process", "OSPFv3 does not use `network` statements — interfaces are enabled directly via `ipv6 ospf <pid> area <area>`."],
      ["Assign a link-local address `FE80::1` to Loopback0 so OSPFv3 automatically derives a Router ID", "OSPFv3 cannot derive a 32-bit Router ID from an IPv6 link-local or global unicast address."]
    ],
    "Even though OSPFv3 routes IPv6 prefixes natively, its Router ID remains a **32-bit number** in dotted-decimal format. On an IPv6-only router with no IPv4 interface addresses, IOS cannot auto-elect a Router ID and halts process startup until you explicitly set `router-id <a.b.c.d>` inside `ipv6 router ospf <pid>`.",
    "CCNA v2.0 Objective 3.3 exam favorite: IPv6-only OSPFv3 router MUST have a manually configured 32-bit `router-id`!",
    ["ipv6 router ospf 1", "router-id 1.1.1.1", "show ipv6 protocols"],
    {
      v2Obj: "3.3 OSPFv3 Router ID",
      v2New: true,
      cli: `R1(config)# ipv6 unicast-routing
R1(config)# ipv6 router ospf 1
%OSPFv3-4-NORTRID: Process OSPFv3-1-IPv6 could not pick a router-id,
please configure manually`
    }
  ),
  ipOspfv3.s(
    "OSPFv3",
    "Hard",
    "R1 and R2 share an IPv6 link (`2001:DB8:12::/64`) and both have `ipv6 router ospf 1` with valid Router IDs, yet `show ipv6 ospf neighbor` is empty on R1. Inspect R1's configuration — what is missing?",
    "Gi0/0 is missing `ipv6 ospf 1 area 0`, so OSPFv3 is never activated on the neighbor link",
    [
      ["R1's `router-id 1.1.1.1` must match R2's `router-id` on the same Ethernet broadcast segment", "OSPF Router IDs must be strictly UNIQUE across the autonomous system; identical Router IDs prevent adjacency formation."],
      ["OSPFv3 requires an IPv4 address on GigabitEthernet0/0 to send IPv6 Hello packets to `224.0.0.5`", "OSPFv3 runs directly over IPv6 using link-local addresses and IPv6 multicast `FF02::5`, requiring zero IPv4 addresses on the link."],
      ["`ipv6 enable` must be removed from Gi0/0 whenever a global unicast address is configured", "Configuring a global unicast IPv6 address automatically creates a link-local address; `ipv6 enable` does not break OSPFv3."]
    ],
    "Unlike traditional OSPFv2, OSPFv3 has no `network` statement under router configuration mode. Each participating interface must be explicitly bound with `ipv6 ospf <process-id> area <area-id>` (and `ipv6 unicast-routing` must be enabled globally). Here R1 configured the OSPFv3 process and `Gi0/0` IPv6 address but never activated OSPFv3 on `Gi0/0`.",
    "OSPFv3 3-command checklist: (1) `ipv6 unicast-routing`, (2) `ipv6 router ospf <id>` + `router-id`, (3) `ipv6 ospf <id> area 0` on EVERY interface.",
    ["show ipv6 ospf interface brief", "ipv6 ospf 1 area 0", "show ipv6 ospf neighbor"],
    {
      v2Obj: "3.3 OSPFv3 Adjacency",
      v2New: true,
      cli: `R1# show running-config
ipv6 unicast-routing
!
interface GigabitEthernet0/0
 ipv6 address 2001:DB8:12::1/64
 no shutdown
!
ipv6 router ospf 1
 router-id 1.1.1.1

R1# show ipv6 ospf interface brief
(no output)`
    }
  ),
  ipOspfv3.s(
    "OSPFv3",
    "Easy",
    "Which IPv6 address type does OSPFv3 use as the source address for Hello packets and as the next-hop address in the IPv6 routing table?",
    "The neighbor's link-local address (`FE80::/10`), sending Hellos to IPv6 multicast `FF02::5`",
    [
      ["The neighbor router's global unicast address (`2000::/3`), with Hellos sent to multicast `FF02::2`", "OSPFv3 intentionally decouples routing from global prefixes by using link-local next-hops and `FF02::5` (AllSPFRouters), not `FF02::2` (AllRouters)."],
      ["The neighbor router's Unique Local Address (`FC00::/7`), with Hellos sent to IPv4 multicast `224.0.0.5`", "OSPFv3 uses native IPv6 headers (`FF02::5` / `FF02::6`), never IPv4 multicast `224.0.0.5` or mandatory ULA addresses."],
      ["The neighbor router's 32-bit Router ID mapped into `::FFFF:0:0/96` as the next-hop gateway", "The 32-bit Router ID uniquely identifies LSA originators in the LSDB, never the Layer 3 packet-forwarding next-hop."]
    ],
    "OSPFv3 exchanges protocol packets using **link-local (`FE80::/10`)** source addresses and IPv6 multicast destinations **`FF02::5`** (AllSPFRouters) and **`FF02::6`** (AllDRouters). As a result, `show ipv6 route ospf` always displays `via FE80::...` as the next-hop address.",
    "Remember: OSPFv2 = `224.0.0.5`/`224.0.0.6`; OSPFv3 = `FF02::5`/`FF02::6` + `FE80::` link-local next-hops!",
    ["show ipv6 route ospf", "show ipv6 ospf neighbor"],
    { v2Obj: "3.3 OSPFv3 Addressing", v2New: true }
  ),
  ipOspfv3.s(
    "OSPFv3",
    "Medium",
    "R1 and R2 connect directly over a point-to-point GigabitEthernet fiber link running OSPFv3. How can an engineer eliminate the unnecessary DR/BDR election and speed up adjacency convergence?",
    "Configure `ipv6 ospf network point-to-point` on both GigabitEthernet interfaces",
    [
      ["Configure `ipv6 ospf priority 0` on both R1 and R2 so neither router runs DR election", "Setting priority 0 on BOTH ends of a broadcast segment leaves both routers stuck in `2WAY/DROTHER` with no FULL adjacency!"],
      ["Configure `ipv6 ospf cost 1` on both links so OSPFv3 bypasses the EXSTART and LOADING states", "Interface cost affects SPF path preference only; it never changes the OSPF network type or DR/BDR election."],
      ["Configure `passive-interface Gi0/0` under `ipv6 router ospf 1` to suppress Hello timers", "`passive-interface` stops sending and processing Hellos altogether, tearing down the neighbor adjacency immediately."]
    ],
    "Ethernet interfaces default to the OSPF **Broadcast** network type, triggering a 40-second Wait timer for DR/BDR election. Setting `ipv6 ospf network point-to-point` on a two-router Ethernet link skips DR/BDR election, speeds convergence, and simplifies the LSDB (omitting Type-2 Network LSAs).",
    "Never set `priority 0` on BOTH ends of a link — use `ipv6 ospf network point-to-point` (or `ip ospf network point-to-point`) instead.",
    ["ipv6 ospf network point-to-point", "show ipv6 ospf interface Gi0/0"],
    {
      v2Obj: "3.3 OSPFv3 P2P vs DR",
      v2New: true,
      cli: `R1# show ipv6 ospf interface Gi0/0 | include Network|State
  Process ID 1, Area 0, Network Type BROADCAST, Cost: 1
  Transmit Delay is 1 sec, State DR, Priority 1`
    }
  ),
  ipRt.s(
    "Static routes",
    "Hard",
    "R1 learns default route `::/0` via OSPFv3 (AD 110) over its primary fiber link and has a backup ISP reachable at `2001:DB8:99::2`. Which command configures a valid IPv6 floating static default route that activates ONLY if the primary OSPFv3 default route fails?",
    "`ipv6 route ::/0 2001:DB8:99::2 130`",
    [
      ["`ipv6 route ::/0 2001:DB8:99::2 90`", "AD 90 is lower (more trusted) than OSPFv3's AD of 110, so this static route would immediately preempt the primary fiber link."],
      ["`ipv6 route 0.0.0.0/0 2001:DB8:99::2 130`", "`0.0.0.0/0` is IPv4 syntax; the IPv6 default prefix is `::/0`."],
      ["`ipv6 route ::/128 2001:DB8:99::2 130`", "`::/128` matches ONLY the unspecified address (`::`), not all IPv6 destinations (`::/0`)."]
    ],
    "A floating static route requires an Administrative Distance strictly **higher** than the primary dynamic routing protocol (`130 > 110` for OSPFv3). Using `::/0` matches all IPv6 prefixes, remaining dormant in the config until the primary OSPFv3 route disappears from the RIB.",
    "IPv6 default route = `::/0`; floating static AD must be higher than primary protocol (OSPF/OSPFv3 = 110).",
    ["ipv6 route ::/0 2001:DB8:99::2 130", "show ipv6 route"],
    {
      v2Obj: "3.2 IPv6 Floating Static",
      v2New: true,
      cli: `R1# show ipv6 route ::/0
Routing entry for ::/0
  Known via "ospf 1", distance 110, metric 1, type extern 2
  Route count is 1/1, share count 0
  Routing paths:
    FE80::2, GigabitEthernet0/0`
    }
  ),
  ipRt.s(
    "Routing table",
    "Medium",
    "R1 receives an IPv6 packet destined for `2001:DB8:50:1::99`. Based on the IPv6 routing table below, which interface and next-hop will R1 choose?",
    "Static host route `/128` via `2001:DB8:FF::2` on GigabitEthernet0/2",
    [
      ["Connected `/64` prefix on GigabitEthernet0/0 because Directly Connected routes have AD 0", "Longest Prefix Match ALWAYS takes precedence over Administrative Distance: `/128` is strictly longer than `/64`."],
      ["OSPFv3 `/48` summary route via `FE80::10` because dynamic routes override static routes", "Even if AD mattered here, Static (AD 1) beats OSPFv3 (AD 110) — and `/128` beats `/48` by prefix length first."],
      ["Static default route `::/0` via `2001:DB8:EE::1` because it appears at the top of the table", "Routing tables are NOT evaluated top-to-bottom like ACLs; the longest matching prefix always wins."]
    ],
    "Both IPv4 and IPv6 forwarding strictly follow **Longest Prefix Match** before comparing Administrative Distance or metric. Because `2001:DB8:50:1::99/128` matches all 128 bits, it beats the `/64` connected subnet, `/48` OSPFv3 summary, and `::/0` default route.",
    "Never forget: A `/32` (IPv4) or `/128` (IPv6) host route ALWAYS beats a `/24` or `/64` connected route via Longest Prefix Match!",
    ["show ipv6 route 2001:DB8:50:1::99"],
    {
      v2Obj: "3.1 IPv6 Longest Match",
      v2New: true,
      cli: `R1# show ipv6 route
S   ::/0 [1/0] via 2001:DB8:EE::1
O   2001:DB8:50::/48 [110/20] via FE80::10, GigabitEthernet0/1
C   2001:DB8:50:1::/64 [0/0] via GigabitEthernet0/0, directly connected
S   2001:DB8:50:1::99/128 [1/0] via 2001:DB8:FF::2, GigabitEthernet0/2`
    }
  ),
  ipRt.s(
    "Static routes",
    "Medium",
    "Why is configuring an IPv4 static route with ONLY an outbound Ethernet interface (`ip route 192.168.50.0 255.255.255.0 GigabitEthernet0/0`) discouraged compared to specifying a next-hop IP address?",
    "It makes the router ARP for every remote destination IP on Ethernet, relying on Proxy ARP",
    [
      ["IOS rejects static routes without a next-hop IP address on all GigabitEthernet interfaces", "IOS accepts exit-interface static routes on Ethernet, which makes this subtle performance/ARP trap dangerous."],
      ["Exit-interface static routes receive Administrative Distance 255 and are never installed into the RIB", "Exit-interface static routes still get AD 1 and ARE installed — the problem is excessive ARP table bloat and Proxy ARP dependency."],
      ["Specifying an outbound interface disables CEF hardware forwarding across the entire router chassis", "It breaks efficient next-hop adjacency resolution per destination rather than disabling global CEF across other links."]
    ],
    "On multi-access broadcast links (Ethernet), an exit-interface-only static route makes the router believe every remote host in `192.168.50.0/24` lives on the local wire, triggering an ARP request for every individual destination IP and failing completely if the neighbor router disables Proxy ARP. Always specify the **next-hop IP** (or fully specified exit interface + next-hop IP).",
    "Ethernet static route best practice: specify the next-hop IP (or both interface + next-hop IP), never exit-interface alone.",
    ["ip route 192.168.50.0 255.255.255.0 Gi0/0 10.0.12.2", "show ip arp"],
    { v2Obj: "3.2 Static Route Traps", v2New: true }
  ),
  ipFhrp.s(
    "FHRP",
    "Hard",
    "R1 runs HSRP version 2 (Group 10, priority 120, `preempt` enabled) and tracks WAN uplink `Gi0/1` with `decrement 30`. R2 runs HSRP v2 with priority 100 and `preempt`. What happens immediately when R1's WAN interface `Gi0/1` goes down?",
    "R1's HSRP priority drops from 120 to 90, allowing R2 (priority 100) to preempt and take over virtual MAC `0000.0c9f.f00a`",
    [
      ["R1 stays Active because HSRP version 2 ignores object tracking decrements until the LAN port fails", "Interface/object tracking exists specifically to trigger gateway failover when an upstream WAN link fails while the LAN stays up."],
      ["R2 becomes Active using HSRP v1 virtual MAC `0000.0c07.ac0a` because tracking forces fallback to v1", "HSRP version 2 always uses virtual MAC `0000.0c9f.fXXX` (`00a` = group 10), never reverting to v1's `0000.0c07.acXX`."],
      ["Both R1 and R2 enter the `Init` state because priority 90 is below the HSRP minimum threshold of 100", "Valid HSRP priorities span 0–255; priority 90 is completely valid and simply loses election to R2's priority 100."]
    ],
    "With `standby 10 track 1 decrement 30`, a WAN failure drops R1's priority from **120 → 90**. Because R2 has priority **100** AND `preempt` enabled, R2 immediately preempts R1 as Active gateway for the HSRP v2 virtual MAC **`0000.0c9f.f00a`**.",
    "HSRP tracking check: New priority = `configured - decrement` (`120 - 30 = 90 < 100`), and remember HSRP v2 MAC = `0000.0c9f.fXXX`!",
    ["show standby", "standby version 2", "standby 10 track 1 decrement 30"],
    {
      v2Obj: "3.4 HSRP v2 Tracking",
      v2New: true,
      cli: `R1# show standby GigabitEthernet0/0
GigabitEthernet0/0 - Group 10 (version 2)
  State is Standby
  Virtual IP address is 10.10.0.1
  Active virtual MAC address is 0000.0c9f.f00a
  Preemption enabled
  Priority 90 (configured 120)
    Track object 1 state Down decrement 30`
    }
  ),
  ipFhrp.s(
    "FHRP",
    "Medium",
    "Examine the VRRP output on R1 for LAN gateway `172.16.10.1`. Which statement accurately describes R1's operational status?",
    "R1 is the active VRRP Master using virtual MAC `0000.5e00.010a`, with preemption on by default",
    [
      ["R1 is acting as the VRRP Backup router waiting for `172.16.10.2` to fail before forwarding frames", "The output explicitly states `State is Master` and `Master Router is 172.16.10.2 (local)`."],
      ["VRRP preemption must be manually enabled with `vrrp 10 preempt` or R1 cannot reclaim Master after reboot", "The output confirms `Preemption is enabled` — in VRRP (RFC 5798), preemption is ON by default."],
      ["VRRP group 10 uses Cisco proprietary multicast `224.0.0.102` and virtual MAC `0000.0c9f.f00a`", "`224.0.0.102` and `0000.0c9f.fXXX` belong to HSRP v2; VRRP uses `224.0.0.18` and `0000.5e00.01XX`."]
    ],
    "VRRP (RFC 5798) elects a **Master** and one or more **Backup** routers, uses open-standard virtual MAC **`0000.5e00.01XX`** (`0a` = group 10 in hex), advertises via IP protocol 112 to **`224.0.0.18`**, and enables **preemption by default**.",
    "CCNA v2.0 Objective 3.4 explicitly covers BOTH HSRP and VRRP: know `0000.5e00.01XX` + Master/Backup + preempt ON for VRRP.",
    ["show vrrp", "show vrrp brief"],
    {
      v2Obj: "3.4 VRRP Operational State",
      v2New: true,
      cli: `R1# show vrrp
GigabitEthernet0/0 - Group 10
  State is Master
  Virtual IP address is 172.16.10.1
  Virtual MAC address is 0000.5e00.010a
  Advertisement interval is 1.000 sec
  Preemption enabled
  Priority is 150
  Master Router is 172.16.10.2 (local), priority is 150`
    }
  ),
  ipFhrp.m(
    "FHRP",
    "Medium",
    "Which two statements correctly differentiate VRRP from HSRP?",
    [
      "VRRP is an open IETF standard that enables preemption by default, whereas HSRP is Cisco-proprietary with preemption disabled by default",
      "VRRP allows the virtual IP address to match the Master router's actual physical interface IP address (assigning priority 255)"
    ],
    [
      ["HSRP uses Master and Backup router states while VRRP uses Active and Standby states", "Roles are reversed: HSRP uses Active/Standby, whereas VRRP uses Master/Backup."],
      ["VRRP supports load-balancing across up to four simultaneous Active Virtual Forwarders per group", "Multiple Active Virtual Forwarders (AVFs) within a single group is a feature of Cisco GLBP, not VRRP."],
      ["Both HSRP v2 and VRRP advertise keepalives over UDP port 1985 to multicast `224.0.0.18`", "HSRP uses UDP 1985 (`224.0.0.2` v1 / `224.0.0.102` v2), whereas VRRP runs directly over IP protocol 112 to `224.0.0.18`."]
    ],
    "VRRP (RFC 5798) is vendor-neutral, enables preemption by default, uses Master/Backup terminology, and permits reusing a router's real interface IP as the virtual gateway IP (automatically setting that IP owner's priority to 255). HSRP is Cisco-proprietary, uses Active/Standby, requires a separate virtual IP, and leaves preemption off by default.",
    "VRRP = Open standard, Master/Backup, Preempt ON, IP Proto 112, `224.0.0.18`, `0000.5e00.01XX`, real IP allowed.",
    ["show standby brief", "show vrrp brief"],
    { v2Obj: "3.4 HSRP vs VRRP", v2New: true }
  ),
  ipOspfv3.d(
    "OSPFv3",
    "Medium",
    "Place the Cisco IOS-XE steps in the correct sequence to configure and verify single-area OSPFv3 on an IPv6-only router.",
    [
      "Enable global IPv6 packet forwarding with `ipv6 unicast-routing`",
      "Create the process with `ipv6 router ospf 1` and assign a 32-bit `router-id 1.1.1.1`",
      "Assign an IPv6 address (or `ipv6 enable`) on each participating interface",
      "Bind each interface to Area 0 using `ipv6 ospf 1 area 0`",
      "Confirm FULL adjacencies and learned routes via `show ipv6 ospf neighbor` and `show ipv6 route ospf`"
    ],
    "OSPFv3 requires `ipv6 unicast-routing` globally, an `ipv6 router ospf` process with a 32-bit `router-id` on IPv6-only routers, IPv6 enabled on participating interfaces, and per-interface `ipv6 ospf <pid> area <area>` activation before checking neighbor and route tables.",
    "Remember: OSPFv3 uses interface-level `ipv6 ospf <pid> area <area>`, never a `network` command.",
    ["ipv6 unicast-routing", "ipv6 router ospf 1", "ipv6 ospf 1 area 0", "show ipv6 ospf neighbor"],
    { v2Obj: "3.3 OSPFv3 Config Flow", v2New: true }
  ),
  ipOspfv3.t(
    "OSPFv3",
    "Easy",
    "Match each routing or FHRP multicast address to its exact protocol role.",
    [
      ["`FF02::5`", "OSPFv3 AllSPFRouters link-local IPv6 multicast"],
      ["`FF02::6`", "OSPFv3 AllDRouters (DR and BDR) link-local IPv6 multicast"],
      ["`224.0.0.18`", "VRRP IPv4 advertisements (IP protocol 112)"],
      ["`224.0.0.102`", "HSRP version 2 IPv4 hello advertisements (UDP 1985)"]
    ],
    "Multicast addresses are critical for both CLI debugging and packet-capture analysis: OSPFv3 mirrors OSPFv2 (`224.0.0.5`/`6`) in IPv6 as `FF02::5`/`FF02::6`, VRRP uses `224.0.0.18`, and HSRP v2 uses `224.0.0.102` (replacing HSRP v1's `224.0.0.2`).",
    "Quick drill: `FF02::5/6` = OSPFv3, `224.0.0.18` = VRRP, `224.0.0.2` = HSRPv1, `224.0.0.102` = HSRPv2.",
    ["show ipv6 ospf interface", "show standby", "show vrrp"],
    { v2Obj: "3.3/3.4 Multicast IDs", v2New: true }
  ),

  // ═══════════════════════════════════════════════════════════════════════════
  // DOMAIN 4.0 — NETWORK SERVICES & SECURITY (14 Questions: 6 IP Svc + 8 Sec)
  // ═══════════════════════════════════════════════════════════════════════════
  svcFile.s(
    "SFTP/SCP",
    "Medium",
    "An engineer tries to pull a new IOS-XE image onto R1 using `copy scp://netadmin@10.10.5.20/c8000v.bin flash:` instead of TFTP. Which transport protocol protects the image transfer, and what additional command is needed if R1 itself acts as an SCP server?",
    "SSH (TCP 22) encrypts SCP; acting as an SCP server also requires `ip scp server enable`",
    [
      ["TLS over TCP port 443 encrypts SCP transfers; acting as a server requires `ip http secure-server`", "SCP and SFTP run exclusively over SSH (TCP 22), not HTTPS (TCP 443) or the IOS web server."],
      ["UDP port 69 with AES encryption secures SCP transfers; acting as a server requires `tftp-server flash:`", "UDP port 69 is plaintext TFTP, which offers no authentication or encryption."],
      ["TCP port 21 with passive data channels secures SCP transfers; acting as a server requires `ip ftp passive`", "TCP port 21 is unencrypted FTP, which sends credentials and configuration files in cleartext."]
    ],
    "Both **SCP** and **SFTP** ride over **SSH (TCP port 22)**, encrypting both credentials and sensitive configuration/IOS image files in transit. To allow external clients to push or pull files directly to/from a Cisco IOS-XE device acting as an SCP server, enable `ip scp server enable` alongside SSH, `aaa new-model`, and privilege-15 `aaa authorization exec`.",
    "CCNA v2.0 Objective 4.2 replaces legacy plaintext TFTP focus with SCP/SFTP over SSH TCP 22!",
    ["copy scp://user@host/file flash:", "ip scp server enable", "show ip ssh"],
    {
      v2Obj: "4.2 Secure File Transfer",
      v2New: true,
      cli: `R1# copy scp://netadmin@10.10.5.20/c8000v-17.12.bin flash:
Destination filename [c8000v-17.12.bin]?
Password:
Sending file modes: C0644 512040960 c8000v-17.12.bin
!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!`
    }
  ),
  svcFile.m(
    "SFTP/SCP",
    "Easy",
    "Security policy prohibits cleartext configuration backups across the campus WAN. Which two file transfer protocols satisfy the policy on Cisco IOS-XE?",
    [
      "SFTP (SSH File Transfer Protocol) running over TCP port 22 with encrypted sessions and directory browsing",
      "SCP (Secure Copy Protocol) running over TCP port 22 for authenticated, encrypted file copies"
    ],
    [
      ["TFTP (Trivial File Transfer Protocol) over UDP port 69 because UDP avoids TCP handshake interception", "TFTP transmits both filenames and entire running-configs in completely unencrypted plaintext with zero authentication."],
      ["Standard FTP (File Transfer Protocol) over TCP ports 20 and 21 using passive mode", "Standard FTP sends usernames, passwords, and transferred files in plaintext regardless of active or passive mode."],
      ["HTTP (`copy http://`) over TCP port 80 because read-only GET requests cannot be sniffed", "Plain HTTP over TCP 80 is unencrypted and trivially readable by any on-path packet capture."]
    ],
    "SFTP and SCP both leverage **SSH (TCP 22)** for mutual host verification, strong user authentication, and payload encryption. TFTP, FTP, and HTTP transmit configuration backups and secrets in plaintext and should be avoided on untrusted or production networks.",
    "Encrypted transfer = SFTP / SCP (TCP 22) or HTTPS (TCP 443). Plaintext = TFTP (UDP 69), FTP (TCP 20/21), HTTP (TCP 80).",
    ["copy running-config sftp:", "copy running-config scp:"],
    { v2Obj: "4.2 SFTP vs SCP", v2New: true }
  ),
  svcDns.s(
    "DNS",
    "Hard",
    "Users report that `https://portal.corp.example` fails to load after a web server migration, while `https://app02.corp.example` loads normally. Based on the `dig` output below, what is the root cause?",
    "The `CNAME` for `portal.corp.example` points to retired `app01-old.corp.example` (`NXDOMAIN`)",
    [
      ["The DNS server failed to resolve IPv6 because `portal.corp.example` is missing a `PTR` reverse record", "`PTR` records handle reverse IP-to-name lookups; here the forward `CNAME` target itself does not exist (`NXDOMAIN`)."],
      ["The authoritative DNS server `10.10.0.53` is unreachable over UDP port 53 from the client subnet", "The response header shows `SERVER: 10.10.0.53#53` and `status: NXDOMAIN`, proving the DNS server replied cleanly."],
      ["An `MX` record priority conflict is redirecting HTTPS browser traffic to the corporate mail relay", "`MX` records apply strictly to SMTP email routing and are never consulted by HTTPS web browsers."]
    ],
    "In `dig` output, `status: NXDOMAIN` means the queried domain (or the canonical target of a `CNAME` chain) does not exist. The ANSWER SECTION shows `portal.corp.example` has a `CNAME` pointing to `app01-old.corp.example`, whose `A` record was deleted during migration. Updating the `CNAME` target to `app02.corp.example` fixes access immediately.",
    "CCNA v2.0 Objective 4.4 tests live DNS diagnostics (`dig`/`nslookup`): trace `CNAME` targets all the way to their `A`/`AAAA` record!",
    ["nslookup portal.corp.example", "dig portal.corp.example"],
    {
      v2Obj: "4.4 DNS CNAME Triage",
      v2New: true,
      cli: `$ dig portal.corp.example A
;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 48219
;; QUESTION SECTION:
;portal.corp.example.        IN  A

;; ANSWER SECTION:
portal.corp.example.  300    IN  CNAME  app01-old.corp.example.
;; SERVER: 10.10.0.53#53(10.10.0.53)`
    }
  ),
  svcDns.s(
    "DNS",
    "Hard",
    "External senders report bounced emails to `@corp.example`, and an outbound partner server rejects mail from `203.0.113.25` due to failed reverse DNS checks. Based on the DNS zone snippet, which two record fixes are needed? Select the single accurate diagnosis.",
    "Add an `A` record for `mail1.corp.example` (MX 10) and a reverse `PTR` record for `203.0.113.25`",
    [
      ["Change `mail1.corp.example` MX preference from `10` to `50` so it has higher priority than `mail2`", "In DNS `MX` records, a **lower** preference integer indicates **higher** priority (`10` is preferred over `20`)."],
      ["Replace the `MX` record with a `CNAME` pointing directly to `203.0.113.25` to eliminate A-record lookups", "`MX` records must point to a hostname with an `A`/`AAAA` record — never directly to an IP address or a `CNAME`."],
      ["Delete the `NS` record and add an `AAAA` record because SMTP servers cannot validate IPv4 addresses", "Deleting `NS` breaks zone delegation, and IPv4 reverse DNS validation requires an `in-addr.arpa` `PTR` record, not `AAAA`."]
    ],
    "DNS `MX` records prioritize the **lowest** preference number (`10` = `mail1.corp.example`), which MUST resolve to an `A` (or `AAAA`) record. Meanwhile, anti-spam reverse-DNS verification looks up a **`PTR`** record under `25.113.0.203.in-addr.arpa` mapping `203.0.113.25` back to the mail server's hostname.",
    "DNS MX rule: Lower number = higher priority! Reverse IP-to-name = `PTR` record.",
    ["dig corp.example MX", "dig -x 203.0.113.25"],
    {
      v2Obj: "4.4 DNS MX & PTR",
      v2New: true,
      cli: `$ dig corp.example MX +short
10 mail1.corp.example.
20 mail2.corp.example.

$ dig mail1.corp.example A +short
(empty — NXDOMAIN)

$ dig -x 203.0.113.25 +short
(empty — NXDOMAIN)`
    }
  ),
  svcNat.s(
    "NAT",
    "Medium",
    "Internal users on `192.168.10.0/24` lose Internet connectivity immediately after an engineer adds a new WAN link on R1. Based on `show ip nat statistics` and the running config, why are zero PAT translations being created?",
    "`ip nat inside` is missing on the LAN interface Gi0/1, so NAT translation never triggers",
    [
      ["The `overload` keyword is missing from `ip nat inside source`, allowing only one host at a time", "The running config explicitly includes `ip nat inside source list 10 interface Gi0/0 overload`."],
      ["Standard ACL 10 uses wildcard `0.0.0.255`, which denies `192.168.10.0/24` instead of permitting it", "`access-list 10 permit 192.168.10.0 0.0.0.255` correctly matches the entire `/24` LAN subnet."],
      ["PAT cannot translate packets when the outside interface uses a `/30` WAN IP address", "Interface-based PAT (`overload`) works seamlessly on `/30` or `/31` WAN links using TCP/UDP port multiplexing."]
    ],
    "Cisco IOS NAT/PAT requires packets to traverse BOTH an `ip nat inside` interface AND an `ip nat outside` interface. Because `show ip nat statistics` shows **Outside interfaces: GigabitEthernet0/0** and **Inside interfaces: (none)**, `Total active translations` stays at `0` until `ip nat inside` is added to `Gi0/1`.",
    "Always check `Inside interfaces` AND `Outside interfaces` in `show ip nat statistics` when NAT translation count is 0!",
    ["show ip nat statistics", "show ip nat translations", "ip nat inside"],
    {
      v2Obj: "4.3 NAT/PAT Triage",
      v2New: true,
      cli: `R1# show ip nat statistics
Total active translations: 0 (0 static, 0 dynamic; 0 extended)
Outside interfaces:
  GigabitEthernet0/0
Inside interfaces:
Hits: 0  Misses: 0

R1# show running-config | include ip nat|access-list 10
ip nat inside source list 10 interface GigabitEthernet0/0 overload
access-list 10 permit 192.168.10.0 0.0.0.255`
    }
  ),
  svcDns.t(
    "DNS",
    "Easy",
    "Match each DNS resource record type to its operational purpose.",
    [
      ["`A`", "Maps a domain hostname to an IPv4 address"],
      ["`AAAA`", "Maps a domain hostname to a 128-bit IPv6 address"],
      ["`CNAME`", "Creates an alias hostname pointing to another canonical domain name"],
      ["`MX`", "Identifies prioritized mail exchanger servers accepting SMTP email for a domain"],
      ["`PTR`", "Performs reverse DNS resolution mapping an IP address back to a hostname"]
    ],
    "CCNA v2.0 Objective 4.4 explicitly tests diagnosing `A`, `AAAA`, `CNAME`, `MX`, `NS`, and `PTR` records to support host, web, and mail server access.",
    "A = IPv4, AAAA = IPv6 (4× longer!), CNAME = Alias, MX = Mail, NS = Nameserver, PTR = Reverse IP→Name.",
    ["nslookup", "dig"],
    { v2Obj: "4.4 DNS Records", v2New: true }
  ),
  secAaa.s(
    "AAA",
    "Hard",
    "An engineer configures TACACS+ AAA authentication on R1 as shown below. During a test, the engineer enters an **incorrect password** for a valid TACACS+ account while the TACACS+ server `10.10.100.5` is online and reachable. What happens next?",
    "Login fails; `local` fallback runs only if TACACS+ is unreachable, never on a wrong password",
    [
      ["IOS automatically checks the local username database whenever TACACS+ returns an authentication rejection", "Local fallback NEVER fires on an explicit REJECT from TACACS+ — otherwise attackers could bypass centralized account lockouts."],
      ["The user is granted read-only EXEC mode until an administrator runs `aaa authorization exec default`", "Failed authentication blocks access completely; authorization only runs after authentication succeeds."],
      ["R1 broadcasts a RADIUS UDP 1812 request to locate an alternate AAA server on the local subnet", "The method list specifies `group tacacs+ local` only — IOS never falls back to RADIUS automatically."]
    ],
    "In an IOS AAA method list (`aaa authentication login default group tacacs+ local`), subsequent methods are consulted **strictly when the prior server returns an ERROR (unreachable/timeout)** — never when the server actively responds with FAIL (invalid credentials). This prevents compromised local passwords from bypassing centralized revocation.",
    "CCNA v2.0 Objective 4.1 AAA trap: Fallback (`local`) triggers ONLY on server UNREACHABLE, never on wrong password!",
    ["aaa new-model", "aaa authentication login default group tacacs+ local", "test aaa group tacacs+"],
    {
      v2Obj: "4.1 TACACS+ AAA",
      v2New: true,
      cli: `R1# show running-config | include aaa|tacacs
aaa new-model
aaa authentication login default group tacacs+ local
tacacs server ISE-01
 address ipv4 10.10.100.5
 key 7 0822455D0A16`
    }
  ),
  secAaa.m(
    "AAA",
    "Medium",
    "Which two technical characteristics make TACACS+ preferable over RADIUS for enterprise Cisco IOS device administration?",
    [
      "TACACS+ runs over TCP port 49 and encrypts the entire packet body rather than only the password field",
      "TACACS+ decouples Authentication, Authorization, and Accounting, enabling granular per-command CLI authorization"
    ],
    [
      ["TACACS+ uses stateless UDP ports 1812 and 1813 to minimize latency during SSH management logins", "UDP 1812/1813 (legacy 1645/1646) belongs to RADIUS; TACACS+ uses reliable TCP port 49."],
      ["TACACS+ combines authentication and authorization into a single Access-Accept packet for faster logins", "Combining authentication and authorization in a single exchange is RADIUS behavior, limiting per-command IOS authorization."],
      ["TACACS+ is mandatory for 802.1X wireless user authentication while RADIUS only manages router VTY lines", "It is the reverse in practice: RADIUS is the standard for 802.1X/Wi-Fi/VPN network access, while TACACS+ excels at device CLI administration."]
    ],
    "TACACS+ uses reliable **TCP port 49**, encrypts the **entire payload** (usernames, commands, responses), and separates the three A's so IOS can authorize every individual CLI command entered by an engineer. RADIUS uses **UDP 1812/1813**, encrypts only the password field, and bundles authentication + authorization together.",
    "Memory trick: **T**ACACS+ = **T**CP 49, **T**otal packet encrypted, **T**hree separate A's (device admin). RADIUS = UDP 1812/1813, password-only (802.1X/Wi-Fi).",
    ["show aaa servers", "show running-config | section aaa"],
    { v2Obj: "4.1/4.8 TACACS+ vs RADIUS", v2New: true }
  ),
  secL2.s(
    "L2 hardening",
    "Medium",
    "A malfunctioning IoT camera on `Gi1/0/14` floods broadcast frames at 42% of link bandwidth. Based on the Storm Control configuration below, how does the Catalyst switch respond?",
    "It drops excess broadcasts and sends an SNMP trap while keeping `Gi1/0/14` up until traffic drops below 5%",
    [
      ["It immediately places `Gi1/0/14` into `err-disabled` state until an administrator executes `shutdown` / `no shutdown`", "Err-disable occurs ONLY when `storm-control action shutdown` is configured; this port explicitly uses `storm-control action trap`."],
      ["It ignores the broadcast flood because Storm Control monitors only unknown unicast frames by default", "`storm-control broadcast level` explicitly filters broadcast frames when utilization crosses the 10.00% rising threshold."],
      ["It dynamically applies a Layer 3 ACL to block the camera's IPv4 subnet across every port on the switch", "Storm Control operates strictly at Layer 2 per interface using bandwidth/pps thresholds without modifying Layer 3 ACLs."]
    ],
    "When incoming broadcast traffic crosses the rising threshold (`10.00%`), **Storm Control** drops excess broadcast frames during each 1-second interval until traffic drops below the falling threshold (`5.00%`). With `storm-control action trap`, the switch logs/sends an SNMP alert while keeping the port up (whereas `action shutdown` err-disables the port).",
    "CCNA v2.0 Layer 2 hardening: Storm Control drops excess frames by default; `action trap` alerts, `action shutdown` err-disables.",
    ["show storm-control broadcast", "storm-control broadcast level 10.00 5.00", "storm-control action trap"],
    {
      v2Obj: "4.7 Storm Control",
      v2New: true,
      cli: `SW-ACC1# show running-config interface Gi1/0/14
interface GigabitEthernet1/0/14
 switchport access vlan 40
 switchport mode access
 storm-control broadcast level 10.00 5.00
 storm-control action trap`
    }
  ),
  secL2.s(
    "L2 hardening",
    "Hard",
    "An attacker plugs a rogue laptop into an access port and sends spoofed ICMPv6 Router Advertisement (RA) messages advertising itself as the default IPv6 gateway to perform a man-in-the-middle attack. Which Layer 2 First-Hop Security feature directly mitigates this threat?",
    "IPv6 RA Guard (`ipv6 nd raguard policy` with `device-role host`) applied to untrusted access ports",
    [
      ["Dynamic ARP Inspection (`ip arp inspection vlan`) because IPv6 Router Advertisements rely on ARP packets", "IPv6 does NOT use ARP; DAI validates IPv4 ARP packets against the DHCP Snooping binding table only."],
      ["STP Root Guard (`spanning-tree guard root`) because rogue IPv6 gateways hijack the Spanning Tree root", "Root Guard blocks superior Layer 2 STP BPDUs, not Layer 3 ICMPv6 Router Advertisement (Type 134) frames."],
      ["IPv4 DHCP Snooping (`ip dhcp snooping`) because it automatically filters all ICMPv6 Neighbor Discovery messages", "IPv4 DHCP Snooping inspects UDP 67/68 IPv4 DHCP messages only and does not filter ICMPv6 RAs."]
    ],
    "**IPv6 RA Guard** inspects incoming Layer 2 frames for ICMPv6 Type 134 (Router Advertisement) messages. Attaching an RA Guard policy with `device-role host` to end-user access ports drops rogue RAs at the switchport while legitimate router uplinks use `device-role router` (or omit the host policy).",
    "CCNA v2.0 security mapping: Rogue IPv4 DHCP = DHCP Snooping; Rogue IPv4 ARP = DAI; Rogue IPv6 Gateway (RA) = **IPv6 RA Guard**!",
    ["ipv6 nd raguard policy HOST_POL", "ipv6 nd raguard attach-policy HOST_POL", "show ipv6 nd raguard policy"],
    {
      v2Obj: "4.7 IPv6 RA Guard",
      v2New: true,
      cli: `SW-ACC1(config)# ipv6 nd raguard policy HOST_POL
SW-ACC1(config-nd-raguard)# device-role host
SW-ACC1(config)# interface range Gi1/0/1 - 24
SW-ACC1(config-if-range)# ipv6 nd raguard attach-policy HOST_POL`
    }
  ),
  secAcl.s(
    "ACLs",
    "Hard",
    "After applying Extended ACL `BLOCK_SSH_HR` inbound on `Gi0/0`, HR hosts (`10.10.30.0/24`) can no longer reach ANY web servers, DNS servers, or external websites. Why did all HR traffic break?",
    "Every ACL ends with an implicit `deny ip any any`, and no `permit` statement follows line 10",
    [
      ["The wildcard mask `0.0.0.255` matches every subnet in `10.0.0.0/8` instead of only `10.10.30.0/24`", "`10.10.30.0 0.0.0.255` accurately matches only `10.10.30.0` through `10.10.30.255`."],
      ["Extended ACLs must be applied strictly `out` on the destination interface and fail whenever applied `in`", "Extended ACLs are explicitly recommended to be applied `in` as close to the traffic source as possible."],
      ["Specifying `eq 22` blocks both TCP port 22 and UDP port 53 because `tcp` evaluates all Layer 4 ports", "The ACE specifies `tcp ... eq 22`, matching only TCP port 22; it is the invisible trailing implicit deny that drops everything else."]
    ],
    "An ACL containing only `deny` entries drops 100% of traffic because Cisco IOS appends an invisible **implicit `deny ip any any`** at the bottom of every IPv4 ACL. Adding `permit ip any any` (or explicit permits for allowed services) restores legitimate web and DNS traffic.",
    "Every ACL must contain at least ONE `permit` statement or the implicit `deny any` will blackhole all traffic!",
    ["show access-lists BLOCK_SSH_HR", "show ip interface Gi0/0 | include access list"],
    {
      v2Obj: "4.6 Extended ACLs",
      v2New: true,
      cli: `R1# show access-lists BLOCK_SSH_HR
Extended IP access list BLOCK_SSH_HR
    10 deny tcp 10.10.30.0 0.0.0.255 host 10.10.99.10 eq 22 (14 matches)

R1# show running-config interface Gi0/0
interface GigabitEthernet0/0
 ip address 10.10.30.1 255.255.255.0
 ip access-group BLOCK_SSH_HR in`
    }
  ),
  secL2.s(
    "DHCP snooping/DAI",
    "Hard",
    "After enabling `ip dhcp snooping` and `ip dhcp snooping vlan 10` on access switch SW-ACC1, NO clients in VLAN 10 can obtain DHCP leases from the legitimate DHCP server behind uplink `Gi1/0/48`. Inspect `show ip dhcp snooping` — what single command fixes the outage?",
    "Configure `ip dhcp snooping trust` on uplink `Gi1/0/48` (facing the legitimate DHCP server/relay)",
    [
      ["Configure `ip dhcp snooping trust` on every end-user access port `Gi1/0/1 - 24` instead of the uplink", "Marking user access ports trusted defeats DHCP Snooping completely by allowing rogue DHCP Offers from users."],
      ["Disable `ip dhcp snooping information option` globally even though the uplink remains untrusted", "Even without Option 82 insertion, an untrusted uplink drops every incoming DHCP Offer and ACK from the server."],
      ["Add `ip arp inspection trust` on `Gi1/0/48` because DAI trust automatically enables DHCP Snooping trust", "DHCP Snooping trust and DAI trust are separate interface settings; DAI trust does not trust DHCP server messages."]
    ],
    "By default, enabling DHCP Snooping marks **every switchport Untrusted** (dropping incoming DHCP Offer/ACK/NAK messages). You MUST explicitly configure `ip dhcp snooping trust` on the uplink port(s) leading toward the legitimate DHCP server or relay router (`Gi1/0/48`).",
    "Zero trusted ports in `show ip dhcp snooping` = ALL DHCP Offers dropped! Always trust the uplink to the DHCP server.",
    ["show ip dhcp snooping", "ip dhcp snooping trust"],
    {
      v2Obj: "4.7 DHCP Snooping Trust",
      v2New: true,
      cli: `SW-ACC1# show ip dhcp snooping
Switch DHCP snooping is enabled
DHCP snooping is configured on following VLANs:
10
Interface                  Trusted    Allow option    Rate limit (pps)
-----------------------    -------    ------------    ----------------
(no trusted interfaces configured)`
    }
  ),
  secVpn.s(
    "VPN",
    "Easy",
    "How does an IPsec **Site-to-Site** VPN differ operationally from a **Remote-Access** VPN?",
    "Site-to-Site links networks via gateways transparently; Remote-Access links roaming client endpoints",
    [
      ["Site-to-Site VPNs encrypt traffic solely with TLS over TCP 443, whereas Remote-Access VPNs cannot use TLS", "Remote-Access VPNs commonly use TLS/SSL (AnyConnect/Secure Client) or IPsec/IKEv2, while Site-to-Site typically uses IPsec IKE/ESP tunnels."],
      ["Site-to-Site VPNs require VPN client software installed on every workstation behind each branch router", "End hosts behind a Site-to-Site VPN gateway need ZERO VPN client software because routers/firewalls encapsulate traffic transparently."],
      ["Remote-Access VPNs require static public IP addresses on every employee laptop before tunnels can form", "Remote-Access VPNs are built specifically for dynamic/roaming client IP addresses behind home or hotel NAT."]
    ],
    "A **Site-to-Site IPsec VPN** joins fixed networks (HQ ↔ Branch) between VPN gateways (routers/firewalls) so internal endpoints communicate securely without client software. A **Remote-Access VPN** authenticates individual roaming endpoints (laptops/phones) dynamically via client software (IPsec or TLS/DTLS) into a central concentrator.",
    "Site-to-Site = gateway-to-gateway (transparent to hosts); Remote-Access = user client-to-gateway (roaming endpoints).",
    ["show crypto isakmp sa", "show crypto ipsec sa"],
    { v2Obj: "4.5 IPsec VPNs", v2New: true }
  ),
  secAaa.d(
    "AAA",
    "Medium",
    "Order the steps to safely configure TACACS+ AAA management authentication on a remote Cisco IOS-XE switch without locking yourself out.",
    [
      "Create a local emergency fallback account (`username breakglass privilege 15 secret ...`)",
      "Enable AAA globally (`aaa new-model`) and define the `tacacs server` IP address and shared key",
      "Configure `aaa authentication login default group tacacs+ local` so local login works if TACACS+ goes unreachable",
      "Verify TACACS+ reachability and credentials from the current session using `test aaa group tacacs+ ...`",
      "Open a NEW secondary SSH session to confirm login works before closing your original privileged session"
    ],
    "Before activating `aaa new-model` on a remote device, always guarantee a local privilege-15 fallback account exists, configure the TACACS+ server & method list with `local` fallback, validate with `test aaa`, and verify a fresh SSH login before disconnecting your existing console/SSH session.",
    "Golden AAA safety rule: ALWAYS test a second SSH session before closing your active terminal!",
    ["aaa new-model", "tacacs server", "test aaa group tacacs+"],
    { v2Obj: "4.1 Safe AAA Rollout", v2New: true }
  ),

  // ═══════════════════════════════════════════════════════════════════════════
  // DOMAIN 5.0 — AI, NETWORK OPERATIONS & MANAGEMENT (12 Questions)
  // ═══════════════════════════════════════════════════════════════════════════
  aiOps.s(
    "Agentic AI",
    "Easy",
    "What distinguishes an **agentic AI** system in network operations from a conventional standalone generative AI chatbot?",
    "Agentic AI plans multi-step tasks, invokes telemetry/API tools, and verifies outcomes under guardrails",
    [
      ["Agentic AI executes only static regex alerts and never utilizes large language models or reasoning loops", "Agentic AI typically pairs LLM reasoning with tool calling, memory, and feedback loops rather than static regex scripts."],
      ["Agentic AI automatically bypasses change-management approval and applies untested configs directly to core routers", "Enterprise NetOps agentic architectures enforce RBAC, guardrails, and human-in-the-loop (HITL) approval gates for high-impact changes."],
      ["Agentic AI replaces Layer 2/Layer 3 routing protocols like OSPF and STP inside switch ASIC hardware", "Agentic AI operates in the management/operations plane (monitoring, triage, remediation), not inside wire-speed ASIC forwarding."]
    ],
    "While a standard generative AI chatbot responds passively to a single text prompt, **Agentic AI** operates in a goal-directed loop (**perceive → plan → call tools/APIs → verify**) — for example, querying SNMP/Syslog/CLI telemetry, correlating a root cause, proposing a remediation plan, and requesting human approval before executing changes.",
    "CCNA v2.0 Objective 5.1 core idea: Agentic AI = goal-driven planning + tool/API invocation + verification + human-in-the-loop guardrails.",
    [],
    { v2Obj: "5.1 Agentic AI", v2New: true }
  ),
  aiOps.s(
    "Agentic AI",
    "Hard",
    "A digital network assistant generated the Cisco IOS-XE remediation snippet below to advertise `10.40.20.0/24` into OSPF Area 0 on R1. Evaluate the AI output before applying it — what critical defect must you catch?",
    "The AI wrote subnet mask `255.255.255.0` instead of OSPF wildcard mask `0.0.0.255`",
    [
      ["The AI omitted `no auto-summary`, which causes OSPFv2 to summarize `10.40.20.0/24` into `10.0.0.0/8`", "OSPFv2 is inherently classless and does not perform automatic classful summarization (`no auto-summary` is for RIP/EIGRP)."],
      ["The AI used OSPF process ID `1`, which must be `0` to match Area 0 on Cisco IOS-XE routers", "OSPF process ID `0` is invalid (valid range is 1–65535) and process IDs are independent of the Area ID."],
      ["The AI forgot `ip routing` on the router, and Cisco IOS routers ship with IPv4 routing disabled by default", "Cisco IOS routers have IPv4 routing enabled by default; the explicit bug in the snippet is the inverted wildcard mask."]
    ],
    "Cisco CCNA v2.0 explicitly tests **validating AI-generated CLI recommendations before execution**. Here the AI hallucinated a standard subnet mask (`255.255.255.0`) in the OSPF `network` statement instead of the required wildcard mask (`0.0.0.255`). IOS converts or mis-matches `255.255.255.0` wildly differently from `/24`!",
    "NEVER blindly copy-paste AI-generated IOS configs: check wildcard masks, interface names, ACL implicit denies, and destructive commands.",
    ["show ip ospf interface brief", "network 10.40.20.0 0.0.0.255 area 0"],
    {
      v2Obj: "5.1 Evaluate AI Config",
      v2New: true,
      aiOutput: `[Digital Network Assistant — Suggested Fix for R1]
To advertise LAN 10.40.20.0/24 into OSPF Area 0, apply:

router ospf 1
 network 10.40.20.0 255.255.255.0 area 0
!
end`
    }
  ),
  aiOps.s(
    "Agentic AI",
    "Hard",
    "During peak business hours, an engineer asks a digital network assistant how to clear a sluggish OSPF process on core router R1. Evaluate the assistant's recommended commands below — what is the correct engineering judgment?",
    "Reject it: `write erase` wipes startup-config and `clear ip ospf process` drops live adjacencies",
    [
      ["Approve both commands because `write erase` only clears cached OSPF LSA timers in volatile RAM", "`write erase` wipes the entire saved `startup-config` from NVRAM — reloading after it boots the core router completely blank!"],
      ["Run `write erase` immediately during business hours, but skip `clear ip ospf process` until midnight", "Running `write erase` on a production core router is catastrophic; neither destructive step should run without investigation and a change window."],
      ["Approve the plan because `clear ip ospf process` performs a hitless graceful restart with zero packet loss", "`clear ip ospf process` resets all OSPF neighbor adjacencies and flushes OSPF routes from the RIB, interrupting production traffic."]
    ],
    "Evaluating agentic/digital assistant remediation plans requires verifying **blast radius and safety**. `write erase` destroys the router's saved `startup-config` in NVRAM, and `clear ip ospf process` drops all OSPF adjacencies immediately. A responsible engineer first inspects `show processes cpu sorted` and `show ip ospf neighbor` non-disruptively.",
    "Always audit AI recommendations for destructive commands (`write erase`, `reload`, `clear ip ospf process`, `switchport trunk allowed vlan` without `add`)!",
    ["show processes cpu sorted", "show ip ospf neighbor"],
    {
      v2Obj: "5.1 AI Safety Review",
      v2New: true,
      aiOutput: `[Digital Network Assistant — Rapid Recovery Plan]
Action 1: Reset OSPF database immediately:
  R1# clear ip ospf process
Action 2: Purge stale router configuration cache:
  R1# write erase
  R1# reload`
    }
  ),
  aiOps.s(
    "Agentic AI",
    "Hard",
    "An AI troubleshooting assistant inspects R3's OSPF neighbor table and concludes: *'CRITICAL FAULT: R3 and R4 have an IP MTU mismatch preventing FULL adjacency.'* Based on the real CLI exhibit, why is the AI assistant's diagnosis **incorrect**?",
    "`2WAY/DROTHER` is normal between two DROTHERs on Ethernet; MTU mismatches stall in `EXSTART`",
    [
      ["State `2WAY/DROTHER` indicates an OSPF Area ID mismatch rather than an IP MTU mismatch", "An Area ID mismatch prevents routers from ever entering the neighbor table at all (no INIT or 2WAY state)."],
      ["State `2WAY/DROTHER` proves R3 is missing a license for GigabitEthernet0/0 OSPF routing", "2WAY/DROTHER is standard RFC 2328 OSPF broadcast behavior when neither neighbor is the DR or BDR."],
      ["The Dead Time `00:00:36` proves R4 has stopped sending Hello packets and the adjacency is about to expire", "On a broadcast Ethernet link (Hello 10 s, Dead 40 s), a Dead Time of `00:00:36` means a Hello arrived just 4 seconds ago — completely healthy."]
    ],
    "AI assistants can misinterpret normal protocol states as critical faults. On a multi-access broadcast Ethernet segment, DROTHER routers form FULL adjacencies ONLY with the **DR** and **BDR**, and intentionally remain in **`2WAY/DROTHER`** with each other. An MTU mismatch stalls later in `EXSTART`/`EXCHANGE`.",
    "Verify AI claims against raw CLI state: `2WAY/DROTHER` = normal on Ethernet! `EXSTART` = MTU mismatch!",
    ["show ip ospf neighbor"],
    {
      v2Obj: "5.1 AI Diagnosis Audit",
      v2New: true,
      cli: `R3# show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
1.1.1.1           1   FULL/DR         00:00:34    10.0.10.1       GigabitEthernet0/0
2.2.2.2           1   FULL/BDR        00:00:38    10.0.10.2       GigabitEthernet0/0
4.4.4.4           1   2WAY/DROTHER    00:00:36    10.0.10.4       GigabitEthernet0/0`,
      aiOutput: `[Digital Network Assistant — Incident Summary]
Severity: HIGH
Root Cause: Neighbor 4.4.4.4 is stuck in 2WAY/DROTHER due to an IP MTU mismatch on Gi0/0.
Recommended Action: Configure "ip ospf mtu-ignore" on R3 and R4 immediately.`
    }
  ),
  aiOps.m(
    "GenAI prompting",
    "Medium",
    "Before pasting a Cisco IOS-XE running configuration into a public third-party generative AI prompt for troubleshooting assistance, which two data-classification sanitization steps are essential?",
    [
      "Redact all secrets, pre-shared keys, SNMP community strings, TACACS+ keys, and username hashes",
      "Anonymize sensitive customer/internal public IP ranges, private hostnames, and organizational identifiers according to company data classification policy"
    ],
    [
      ["Strip all interface descriptions, OSPF area numbers, and VLAN IDs because AI cannot parse integers", "Protocol parameters like Area 0 or VLAN IDs are essential technical context and do not expose credentials."],
      ["Convert the entire Cisco CLI configuration into Base64 so the AI provider cannot log or store the prompt", "Base64 is trivial reversible encoding, NOT encryption or redaction — secrets remain fully exposed."],
      ["Remove all `show` command timestamps because timestamps violate GDPR personal data regulations", "Generic router uptime/timestamps are not personal data; credentials, keys, and customer PII are the actual exposure risk."]
    ],
    "CCNA v2.0 Objective 5.2 emphasizes **data classification** when prompting generative AI systems. Never submit confidential credentials (enable secrets, IPsec PSKs, SNMPv3/v2c strings, TACACS+/RADIUS keys) or regulated customer/proprietary infrastructure identifiers to unapproved external AI services.",
    "Prompt hygiene: Scrub secrets, keys, SNMP strings, and sensitive org/IP identifiers BEFORE sending configs to GenAI.",
    [],
    { v2Obj: "5.2 AI Data Classification", v2New: true }
  ),
  aiOps.s(
    "GenAI prompting",
    "Easy",
    "An engineer wants a generative AI assistant to produce a concise Cisco IOS-XE pre-change verification checklist for an OSPF maintenance window. Which prompt best applies structured prompt components (persona, instructions, data constraints, and output format)?",
    "\"Act as an IOS-XE engineer. Using this sanitized topology, output a 5-step read-only OSPF checklist as a Markdown table.\"",
    [
      ["\"Fix OSPF on my Cisco router right now and explain every routing protocol, area type, and convergence timer in complete detail.\"", "Too vague — lacks persona, specific task constraints, read-only guardrails, and a defined output format."],
      ["\"Here is my full unredacted core running-config with TACACS keys and SNMP strings: rewrite the entire router config from scratch.\"", "Violates data classification by leaking credentials and invites high-risk unverified config rewrites."],
      ["\"OSPF appears broken on my switch stack today; please provide a long list of general Cisco IOS commands that might fix routing.\"", "Missing target OS constraints, sanitized context, read-only guardrails, and structured output format."]
    ],
    "CCNA v2.0 Objective 5.2 specifically highlights four high-effectiveness prompt components: **persona** (senior IOS-XE engineer), **data classification / context** (sanitized topology only), **clear instructions & guardrails** (5-step read-only verification), and **output format** (Markdown table with Command & Expected Output columns).",
    "CCNA v2.0 Prompt Formula = Persona + Sanitized Context + Explicit Instructions/Constraints + Structured Output Format.",
    [],
    { v2Obj: "5.2 GenAI Prompt Design", v2New: true }
  ),
  aiMgmt.t(
    "Network management",
    "Easy",
    "Match each CCNA v2.0 network management approach to its operational model.",
    [
      ["Device-based management", "Engineers connect box-by-box via SSH, Console, or local Web UI to configure each switch/router individually"],
      ["Cloud-based management", "Devices phone home over HTTPS to a vendor-hosted dashboard (such as Cisco Meraki) for zero-touch provisioning"],
      ["Controller-based management", "An on-premises SDN controller (such as Cisco Catalyst Center) abstracts policy and pushes intent via southbound APIs"],
      ["Infrastructure as Code (IaC)", "Declarative network state is stored in Git version control and reconciled automatically via pipelines (Ansible/Terraform)"]
    ],
    "CCNA v2.0 Objective 5.3 compares five modern management paradigms — Device-based, Cloud-based, Controller-based, Automation-based, and Infrastructure as Code (IaC) — moving from manual box-by-box CLI toward versioned, repeatable network operations.",
    "Device = SSH box-by-box; Cloud = Meraki dashboard; Controller = Catalyst Center; IaC = Git + declarative pipelines.",
    [],
    { v2Obj: "5.3 Mgmt Approaches", v2New: true }
  ),
  aiOps.s(
    "Packet capture",
    "Hard",
    "A user cannot open `https://10.50.10.25`. Inspect the packet capture taken on the user's workstation — what does this TCP sequence prove?",
    "Layer 3 routing works, but TCP 443 is closed on `10.50.10.25` (or actively reset by a firewall)",
    [
      ["A routing loop dropped the initial `SYN` packet before it ever reached subnet `10.50.10.0/24`", "A routing loop produces `ICMP Time Exceeded` or silent timeouts, never a `TCP [RST, ACK]` returned directly by `10.50.10.25`."],
      ["An implicit deny ACL silently dropped the `SYN` packet, causing three TCP retransmissions", "A silent ACL drop yields repeated `SYN` retransmissions with zero response; here `10.50.10.25` immediately replies with `RST, ACK`."],
      ["DNS resolution failed to locate the IPv4 address of the web server on UDP port 53", "The client already resolved the destination IP (`10.50.10.25`) and initiated the TCP handshake on port 443."]
    ],
    "In packet-capture triage, **TCP `[SYN]` → immediate `[RST, ACK]`** proves end-to-end IP routing works AND packets reach the target (or an inline firewall enforcing reject), but no service is listening on TCP port 443 (or a security device actively reset the flow). Contrast that with repeated `SYN` retransmissions (silent ACL drop or unreachable host).",
    "PCAP rule: `SYN` → `RST, ACK` = path works, port closed/rejected! `SYN` → `SYN` → `SYN` (no reply) = silent drop / routing blackhole!",
    ["show access-lists", "show ip route 10.50.10.25"],
    {
      v2Obj: "5.0 PCAP TCP Triage",
      v2New: true,
      packet: `No. Time     Source         Destination    Proto Info
1   0.000000 10.10.1.42     10.50.10.25    TCP   51842 -> 443 [SYN] Seq=0 Win=64240 MSS=1460
2   0.004812 10.50.10.25    10.10.1.42     TCP   443 -> 51842 [RST, ACK] Seq=1 Ack=1 Win=0`
    }
  ),
  aiOps.s(
    "Packet capture",
    "Hard",
    "Small ICMP pings succeed across a branch GRE/IPsec tunnel, but large HTTPS file downloads stall midway. Inspect the packet capture below — what is the root cause?",
    "Path MTU issue: `10.255.0.2` drops 1500-byte DF packets over a 1400-byte tunnel link",
    [
      ["The destination web server `10.80.1.10` is overloaded and advertising a TCP Zero Window to pause traffic", "Frame #2 is `ICMP Type 3 Code 4` (Fragmentation Needed) from transit router `10.255.0.2`, not a TCP Zero Window from `10.80.1.10`."],
      ["An inbound ACL on `10.255.0.2` is administratively blocking TCP port 443 (`ICMP Type 3 Code 13`)", "`Type 3 Code 13` is Administratively Prohibited; `Type 3 Code 4` specifically signals MTU / Fragmentation Needed."],
      ["The client's default gateway ARP entry timed out, causing ICMP Host Unreachable errors", "Host Unreachable is `Type 3 Code 1`; `Type 3 Code 4` explicitly reports `mtu 1400` with the Don't Fragment (`DF`) flag set."]
    ],
    "GRE and IPsec encapsulation add header overhead, reducing effective tunnel MTU (e.g., 1400 bytes). When large 1500-byte TCP segments arrive with the IPv4 **DF (Don't Fragment)** bit set, the tunnel router drops them and replies with **ICMP Type 3 Code 4 (Fragmentation Needed, Next-Hop MTU 1400)**. Clamping TCP MSS (`ip tcp adjust-mss 1360`) and permitting PMTUD ICMP resolves the stall.",
    "PCAP gold: `ICMP Type 3 Code 4` + `DF set` + small pings work / large transfers stall = **MTU / TCP MSS issue**!",
    ["ip tcp adjust-mss 1360", "ip mtu 1400", "show interfaces Tunnel0"],
    {
      v2Obj: "5.0 PCAP PMTUD / MTU",
      v2New: true,
      packet: `No. Time     Source         Destination    Proto Length Info
1   0.012410 10.10.1.42     10.80.1.10     TCP   1514   52014 -> 443 [ACK] Flags=DF Len=1460
2   0.015102 10.255.0.2     10.10.1.42     ICMP  590    Destination unreachable (Fragmentation needed, Type 3 Code 4, next-hop MTU 1400)`
    }
  ),
  aiOps.s(
    "Packet capture",
    "Hard",
    "Host PC1 (`10.10.1.50`, gateway `10.10.1.1`) cannot reach server `10.20.5.50` in another VLAN. Review the PCAP captured directly on PC1's NIC — what misconfiguration on PC1 caused this behavior?",
    "PC1 has an overly broad mask (e.g., `/8`), treating remote `10.20.5.50` as local instead of using its gateway",
    [
      ["PC1's default gateway `10.10.1.1` is offline and failing to reply to PC1's ARP requests for `10.10.1.1`", "Look closely at the ARP target: PC1 never ARPed for `10.10.1.1` at all — it ARPed directly for remote host `10.20.5.50`!"],
      ["The switchport connecting PC1 has Port Security enabled, dropping ICMP Echo Requests", "No ICMP packets were ever transmitted because PC1 stalled at Layer 2 trying to ARP for an off-subnet IP."],
      ["The server `10.20.5.50` has a Windows Firewall rule blocking ARP broadcasts across routers", "Routers never forward Layer 2 ARP broadcasts between VLANs; PC1 should have ARPed for its default gateway `10.10.1.1`."]
    ],
    "A host ARPs directly for a destination IP ONLY when its own **subnet mask** tells it the destination is in the **same local subnet**. Because PC1 (`10.10.1.50`) ARPs for `10.20.5.50` instead of its gateway `10.10.1.1`, PC1's mask is wrong (e.g., `/8` instead of `/24`).",
    "PCAP trick: If a client ARPs directly for a remote subnet's IP instead of its default gateway, check the client's **subnet mask**!",
    ["ipconfig /all", "arp -a"],
    {
      v2Obj: "5.0 PCAP Subnet Mask",
      v2New: true,
      packet: `No. Time     Source            Destination       Proto Info
1   0.000000 00:50:79:11:22:33 Broadcast         ARP   Who has 10.20.5.50? Tell 10.10.1.50
2   1.001400 00:50:79:11:22:33 Broadcast         ARP   Who has 10.20.5.50? Tell 10.10.1.50
3   2.002910 00:50:79:11:22:33 Broadcast         ARP   Who has 10.20.5.50? Tell 10.10.1.50`
    }
  ),
  aiOps.s(
    "Config management",
    "Medium",
    "Review the Ansible playbook below executed against Cisco IOS-XE access switches. Which statement accurately describes how Ansible executes this automation?",
    "Ansible pushes over SSH agentlessly to `access_switches` and is idempotent on repeat runs",
    [
      ["Ansible requires a Python daemon agent pre-installed on every Cisco switch to pull YAML playbooks over TCP 8140", "Pulling configs via an installed agent over TCP 8140 is Puppet behavior; Ansible is agentless and pushes over SSH."],
      ["Setting `gather_facts: false` prevents Ansible from saving or committing any configuration lines on Cisco IOS", "`gather_facts: false` simply skips initial device fact collection to run faster; `cisco.ios.ios_config` still applies tasks cleanly."],
      ["Running the playbook a second time will append duplicate `ntp server 10.10.0.10` entries into the running-config", "Ansible's `ios_config` module is **idempotent**: if the desired line already exists, it reports `ok` with zero duplicate changes."]
    ],
    "CCNA v2.0 Objective 5.5 focuses on practical **Ansible** concepts: YAML playbooks, inventory groups (`hosts: access_switches`), **agentless SSH push** execution (no agent needed on IOS-XE switches), and **idempotency** (running the same playbook repeatedly yields the same desired state without duplicate changes).",
    "Ansible core traits: Agentless, Push over SSH, YAML playbooks, INI/YAML Inventory, Idempotent.",
    ["show running-config | include ntp"],
    {
      v2Obj: "5.5 Ansible Playbooks",
      v2New: true,
      cli: `---
- name: Standardize NTP across campus switches
  hosts: access_switches
  gather_facts: false
  tasks:
    - name: Configure primary NTP server
      cisco.ios.ios_config:
        lines:
          - ntp server 10.10.0.10 prefer`
    }
  ),
  aiLog.s(
    "Network management",
    "Medium",
    "Review the SNMPv3 configuration on core switch SW1 below. Which security protection does user `netops_mon` receive, and why does Cisco recommend replacing SNMPv2c with this setup?",
    "`authPriv` provides SHA-256 authentication AND AES-128 encryption, replacing SNMPv2c's plaintext community strings",
    [
      ["`authNoPriv` provides SHA-256 authentication without encryption, because AES-128 only protects SNMP traps", "Configuring BOTH `auth sha` and `priv aes 128` puts the user in **`authPriv`** security level, encrypting full SNMP polling and trap payloads."],
      ["`noAuthNoPriv` uses a plaintext username over TCP 161 so NMS servers can poll MIB counters faster", "SNMP operates over UDP 161/162, and specifying `auth` + `priv` enforces cryptographic integrity and confidentiality."],
      ["SNMPv3 replaces Syslog entirely by pushing unstructured console logs over UDP port 514", "SNMP (UDP 161/162) uses structured MIB OIDs for polling/traps; Syslog uses UDP 514 for chronological event logs."]
    ],
    "CCNA v2.0 Objective 5.4 emphasizes secure **SNMPv3** operations. Defining a group with `v3 priv` and a user with `auth sha` + `priv aes 128` enforces **`authPriv`** (message integrity + user authentication + payload encryption), eliminating SNMPv1/v2c plaintext community string exposure.",
    "SNMPv3 3 levels: `noAuthNoPriv` (username only) → `authNoPriv` (MD5/SHA hash) → `authPriv` (hash + AES/DES encryption — best!).",
    ["show snmp user", "show snmp group", "snmp-server group NOC_GRP v3 priv"],
    {
      v2Obj: "5.4 SNMPv3 Security",
      v2New: true,
      cli: `SW1# show running-config | include snmp-server
snmp-server group NOC_GRP v3 priv
snmp-server user netops_mon NOC_GRP v3 auth sha <HASH> priv aes 128 <KEY>`
    }
  )
];

export default v20Blueprint;
