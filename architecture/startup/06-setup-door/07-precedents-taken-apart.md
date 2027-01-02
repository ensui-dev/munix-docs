# B5.00.07 Precedents for a set-up interface, taken apart: PSCI, SCMI, SBI, UEFI runtime services, ROM API tables

> B5.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: other systems already put hardware set-up behind an interface beneath the OS; what does each rely on, what is its structure,
invariant and cost, and what of it transfers to a chip with no MPU, no TrustZone and no execute-in-place?
Answer: every *protective* precedent rests on a privilege or memory boundary this chip lacks (EL3 + TrustZone for PSCI, a separate
processor for SCMI, M-mode + PMP for SBI, ROM immutability for ROM API tables). What transfers is **shape**: function ids with version and
feature discovery and negative error codes (PSCI, SBI), an asynchronous core start with a status poll (PSCI CPU_ON, SBI HSM), a table
header with signature, revision, size and CRC plus a "what is supported" bitmap and reserved regions the OS must not reuse (UEFI runtime
services, the closest fit: same privilege as the OS), and lookup by id with declared RAM reservations (ROM API tables). The door is
therefore a UEFI-runtime-class convention, strengthened by what UEFI lacks and the build can give: a link-time caller scan, a stateless
constant block with CRC in its header and in the hand-over record, a register-owner audit and reload from the stored original. Status:
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50007-1 | PSCI functions are SMCCC calls to firmware at EL3; PSCI_VERSION and PSCI_FEATURES discover support; CPU_ON(target, entry, context) returns before the target runs (ON_PENDING / ALREADY_ON); errors are negative (NOT_SUPPORTED, INVALID_PARAMETERS, DENIED, …) | [S SPEC:PSCI-DEN0022 § 5] | SPEC:PSCI-DEN0022 |
| F.B50007-2 | SCMI runs clock, power and reset protocols on a separate system-control processor over shared memory and a doorbell, with per-protocol discovery | [S SPEC:SCMI-DEN0056 § 4] | SPEC:SCMI-DEN0056 |
| F.B50007-3 | SBI calls use `ecall` with an extension id and a function id and return (error, value); the HSM extension offers hart_start(hartid, start_addr, opaque), hart_stop and hart_get_status (STARTED, STOPPED, START_PENDING, …) | [S SPEC:RISCV-SBI Base, HSM] | SPEC:RISCV-SBI |
| F.B50007-4 | UEFI runtime services are reached through a table with EFI_TABLE_HEADER {Signature, Revision, HeaderSize, CRC32, Reserved}; runtime regions are marked in the memory map and must not be reused by the OS; after the OS takes over they run at the OS's privilege | [S SPEC:UEFI-2.8 § 4.2, § 8] | SPEC:UEFI-2.8 |
| F.B50007-5 | Microcontroller boot ROMs expose routine tables: the RP2040 keeps magic and version at fixed ROM words and a lookup function by two-character codes; NXP LPC parts have an IAP entry at a fixed address that reserves the top 32 bytes of RAM, and ROM driver tables (USB, power API) | [S SPEC:RP2040-DS § bootrom; SPEC:NXP-LPC-UM § IAP] | SPEC:RP2040-DS |
| F.B50007-6 | This chip has no Security Extension, no MPU on either core, no SRAM firewall, and its ROM cannot be extended | [V ARMV7M-ARM-DDI0403E (no Security Extension in ARMv7-M); M REC:T0, REC:M3, REC:T31] | AP30-RECOVERY-RECORDS |
| F.B50007-7 | The RKNanoD ROM's internal routines have no table and no version; the stock loader calls three ROM addresses that do not fit this ROM build | [V AP30-LOADER-STUDY § boot ROM] | AP30-LOADER-STUDY |

## 3. Derivation
### 3.1 The take-apart table
| Precedent | Problem | Constraint exploited | Structure | Invariant | Cost source | Gave up | Transfer test: does it hold here? |
|---|---|---|---|---|---|---|---|
| **PSCI** (firmware at EL3) | several OSes must share one power policy; the power controller is secure-only | EL3 + TrustZone memory isolate firmware from the OS | SMCCC function ids, version + features, async CPU_ON, negative errors | the OS never programs core power or clocks | a world switch per call (hundreds to thousands of cycles) | speed of each call | **shape yes** (ids, discovery, async start, errors, "OS requests, firmware decides" at the register level); **isolation no** (F.B50007-6) |
| **SCMI / SCP** | isolation without TrustZone | a separate CPU with private memory | message protocol, per-domain clock/power/reset protocols | only the SCP touches clocks and power | message latency (µs-ms) | a second processor | **no**: core B shares all memory and runs hostile-file decoders, so it cannot be the trusted processor |
| **RISC-V SBI** | supervisor OS must not touch machine-level state | M-mode + PMP lock firmware memory | ecall(ext, fid) → (error, value); probe; HSM start/stop/status | extensions probed before use | a trap per call (tens to hundreds of cycles) | — | **probe and HSM yes** (HSM is DOOR-4's model: async start, status by the caller); **PMP isolation no** |
| **UEFI runtime services** | the OS owns the machine but needs a few firmware services | none: same privilege; a convention | table header with signature, revision, size, CRC32; reserved runtime regions; a supported-services table | the OS preserves the regions and calls only through the table | a plain call; weakness: firmware bugs run with OS privilege, OS bugs corrupt firmware regions | protection | **closest fit**: same privilege, header + CRC, builder-reserved region, supported bitmap; the lesson to keep the set small and fence it |
| **MCU ROM API tables** | save flash, guarantee correct routines in every chip | ROM immutability | magic + version at fixed words, a function table, lookup by code; declared RAM reservations | addresses fixed per ROM version | one indirect call; lookup once | — | **discovery by table + ids and declared reservations yes**; **immutability no** (F.B50007-6); and this ROM's routines are *not* such an API (F.B50007-7) |
| Local: the ROM's MaskROM vector slot | one entry in a fixed slot | a fixed slot in a fixed ROM | a table of one | stable on this ROM | — | — | shows both the value of a fixed slot and the danger of unslotted ROM addresses (B1.00.03) |

**Claim 1: every protective precedent relies on a boundary this chip does not have.** EL3 + TrustZone, M-mode + PMP, a separate processor
and ROM immutability are each the reason the precedent can call itself protected; none exists here (F.B50007-6). So no precedent makes
the door a protection, and the door is documented as "checked" (B5.00.01) [D].

**Claim 2: the shapes transfer because they solve problems that exist here too.** Discovery (a kernel and a door from different builds),
error codes (refusal instead of misconfiguration), asynchronous start (core B's READY takes ≈ 36 µs after load and must not be waited
for inside the door), reserved regions (the builder must never place anything over the door block) and a header CRC (damage detection)
are problems of structure and versioning, not of privilege [D].

**Claim 3: what the door adds beyond UEFI.** UEFI's known weakness is that its runtime code and the OS corrupt each other unnoticed. The
door adds four things the build and the chip allow: (1) a link-time scan that only kernel objects reference the table (B5.00.05), (2) a
stateless constant block whose CRC is meaningful at any time (B5.00.04), (3) an audit of every register the door owns against its last
reported state (B5.00.03), and (4) repair by reboot from the stored original. Cost: ≈ 0.39 ms per 10 s of audit, ≈ 0.4-0.6 KB of
header, table and checks (B5.00.08) [D].

### 3.2 Ours in the same columns
| | Door (ours) |
|---|---|
| Problem | all set-up, first and again, outside the kernel, on a chip without protection hardware |
| Constraint exploited | the builder sees every trusted object; the start-up runs before every kernel start; the door's registers are readable |
| Structure | versioned table of 17 ids at a fixed SYSRAM address; direct AAPCS calls; STEP for long waits; no upcalls |
| Invariant | one writer per set-up register; the block constant and CRC-equal to its stored original |
| Cost (RAM · code · cycles · battery) | ≈ 0.4-0.6 KB overhead · code moved, not added · 20-40 cycles per call, ≈ 0.39 ms per audit · ≈ 0 |
| Refuting test | T.B5.008-E (a direct write to a door-owned register is found by the audit); T.S1-10 (version selection) |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50007-1 | Borrow shapes (ids, discovery, async start, errors, header CRC, reserved region), never claims of protection | Claims 1-2 | 0 | false protection claims | WORKING |
| R.B50007-2 | Keep the operation set small and fenced (17 ids; hot paths excluded) | UEFI's lesson (§ 3.1) | 0 | a large privileged surface that drifts | WORKING |

## 5. Edge cases
None: this page compares designs; edge cases live with each mechanism (B5.00.04-06).

## 6. Optimisations
None: see B5.00.08 for the door's cost.

## 7. Corruption modes
None: see B5.00.04 (block) and B5.00.03 (registers).

## 8. Protection and security
The comparison's result is the security statement: no precedent's protection transfers; the door is detection and structure.

## 9. Open questions
None: the transfer tests of § 3.1 are settled by facts; the refuting tests of § 3.2 are listed in B5.00.03 and B5.00.06.

## 10. Cross-links
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](01-door-overview.md) — the design these precedents shaped.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](06-versioning-and-discovery.md) — the header and probe taken from PSCI, SBI and UEFI.
- [B5.01.04 Core-B start, stop and hold (door operation 4)](../07-door-operations/04-coreb-start-stop-hold.md) — the SBI HSM / PSCI CPU_ON model.
- [B1.00.02 The mask ROM as a start-up place: what it can do, what depending on it costs](../01-mask-rom/02-rom-as-a-place.md) — why this ROM's routines are not a usable API.
- F0.00.04 How facts become rules: the chain, the cost to follow, taking designs apart — the take-apart method used here.

## 11. Sources
### Public sources
SPEC:PSCI-DEN0022; SPEC:SMCCC-DEN0028; SPEC:SCMI-DEN0056; SPEC:RISCV-SBI (Base, HSM); SPEC:UEFI-2.8; SPEC:RP2040-DS (bootrom);
SPEC:NXP-LPC-UM (IAP, ROM API); ARMV7M-ARM-DDI0403E; AP30-LOADER-STUDY. Names and structures from the published documents; none
re-fetched for this page.
