# A2.02.02 Masters and slaves: who can reach what

> A2.02.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which bus masters exist on the RKNanoD, which slaves can each reach, and what can the hardware refuse? **Answer:**
masters are the two cores (each with ICode, DCode, System buses and a debug AHB-AP), DMAC1 (2 master interfaces, PD_LOGIC), DMAC2
(2 master interfaces, PD_HIGH), and the hidden masters **SFC** and **EBC**. The USB OTG core is **slave-only** (GHWCFG2[4:3] = 0
on one unit; the read has no kernel record), VOP and the two SD/MMC hosts are slaves fed by DMAC1. **Every master reaches every slave** through the matrices and
the one bridge: no MPU, no firewall, no IOMMU, no documented slave that checks HPROT privilege. Privilege protects only each core's
own SCS. The DMA controllers can write anywhere and core B is not isolated from core A. Status: masters and the no-firewall
fact **SETTLED** [V absence, M REC:T0/M3/M3b, S GHWCFG2 (no kernel record)]; DMAC2's reach of PD_LOGIC, core B's CRU/PMU writes and HPROT decoding **[U]**
(T.02.109-W, T.02.108-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020202-1 | Masters: core A and core B (ICode, DCode, System each), the debug AHB-AP of each core, DMAC1 (6 channels, masters 1 and 2), DMAC2 (2 channels, masters 1 and 2), SFC (an AHB master, "SFC_AHB_MST", with its own DMA registers SFC_DMATR / SFC_DMAADDR; armed by the boot ROM/loader at every boot, IMR unmasked at reset), EBC ("AHB master for frame data transfer (DMA)") | [V] | TRM-RKNanoD-1.0 fig. 1-1, ch8.1, ch8.3, ch24 (EBC), ch25 (SFC_AHB_MST, SFC_DMATR, SFC_DMAADDR) |
| F.020202-2 | USB OTG: slave-only with fixed FIFOs (GHWCFG2[4:3] = 0 read on one unit); a USB host reaches RAM only through firmware (CPU FIFO copies). The TRM says both "AHB slave only" and "internal DMA logic"; the register read settles it | [S] [V] | NOTES:specs (GHWCFG2 read, not recorded) · TRM-RKNanoD-1.0 ch14 contradiction |
| F.020202-3 | VOP and the SD/eMMC hosts are AHB slaves fed by DMAC1 requests 14, 12, 13 (no IDMAC in this MSHC class); in RGB/EBC modes VOP/EBC may fetch frames themselves [U, unused on the AP30] | [V] [M] | TRM-RKNanoD-1.0 ch15 ("VOP is filled with pixel data transferred by DMA"), table 2-2 · NOTES:hardware · REC:M4D · REC:M6b |
| F.020202-4 | DMAC1 reaches SYSRAM0, HIGHRAM0, HIGHRAM1 and PMU-SRAM in both directions from every pair of its two masters (64 copies); SYSRAM1 not in the test matrix, same bus | [M] [D] SYSRAM1 | REC:M3b |
| F.020202-5 | DMAC2 is a master on the PD_HIGH bus, which has the bridge to PD_LOGIC; core B itself crosses it, so DMAC2 → SYSRAM should work, slowly; untested (home [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md)) | [V] [D] [U] medium | TRM-RKNanoD-1.0 fig. 1-1 |
| F.020202-6 | Core B reaches SYSRAM0 (load/store) and the PD_LOGIC APB (TIMER load, UART1 store); CRU/PMU writes from core B are untested but likely | [M] [U] | REC:T10 |
| F.020202-7 | Core A reaches HIGHRAM0/1 through the bridge; both cores reach HIFIACC/DMAC2 (PD_HIGH) and all APB/AHB peripherals | [M] | REC:T10 · REC:M3 |
| F.020202-8 | The PPB (NVIC, VTOR, SysTick, SCB, DWT, FPB) is private per core: no other master (DMA, other core) reaches it | [V] | ARM-DDI0337H ch12 (PPB not on the external bus) |
| F.020202-9 | Unprivileged code gets a BusFault on most SCS registers; no SoC block has a documented privilege check (documented: no per-block check) | [V] | v7M B3.2 / B1.4 · TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) |
| F.020202-10 | HPROT (privileged/user, data/opcode, bufferable, cacheable) is carried on AHB-Lite; whether any RKNanoD slave or the interconnect decodes HPROT[1] is not documented | [V] [U] | AMBA AHB-Lite |
| F.020202-11 | The debug AHB-AP of each core is a full bus master: it reaches all RAM, all peripherals and its core's SCS | [V] | ARM-DDI0337H ch13 / AHB-AP |
| F.020202-12 | No MPU on either core (DREGION 0), no bus firewall, TrustZone or IOMMU documented | [M] [V] | REC:T0 · REC:M3 · TRM-RKNanoD-1.0 ch1-8 absence |
| F.020202-13 | DMAC1 can target any APB address as a memory-to-memory destination, its own registers included; DMAC2 likely likewise through the bridge | [D from F.020202-4 and the map] [U] DMAC2 | — |

**Reachability matrix**:

| Master ↓ / slave → | SYSRAM0/1, PMU-SRAM | HIGHRAM0/1 | APB (CRU, GRF, PMU, WDT, mailbox, GPIO, I2S …) | AHB peripherals (DMAC1, SD/eMMC, VOP, USB) | DMAC2, HIFIACC | own SCS | Mark |
|---|---|---|---|---|---|---|---|
| Core A, privileged | yes | yes (bridge) | yes | yes | yes | yes | [M] T10, M3 |
| Core A, unprivileged | yes | yes | yes, unless a slave checks HPROT[1] [U] | same [U] | same [U] | **no** (BusFault on most SCS registers) | [V]; [U] slaves |
| Core B | yes (bridge) [M G1/G2] | yes | yes [M G3/G4]; CRU/PMU writes [U, likely] | likely [U] | yes | its own | [M]/[U] |
| DMAC1 | yes | yes [M REC:M3b] | yes (as peripheral targets and as any M2M target [D]) | yes, incl. its own registers [D] | via bridge [D] | no | [M]/[D] |
| DMAC2 | via bridge [U] | yes | likely [D] | likely | yes | no | [U] |
| SFC, EBC | yes [V masters; D reach] | via bridge [D] | [D] | [D] | [D] | no | [V]/[D] |
| Debug AHB-AP | yes | yes | yes | yes | yes | yes | [V] |
| USB OTG | no (slave-only) [S] | — | — | — | — | no | [S] |



## 3. Derivation
**D1. Privilege protects only the SCS.** From F.020202-9, F.020202-10 and F.020202-12: running apps unprivileged stops
them from reprogramming NVIC, VTOR, SysTick and the fault registers; it does not stop a store to any RAM or peripheral. Unprivileged
mode is worth having (cheap: the kernel already runs on MSP; SVC entry+exit 26-29 cycles [M REC:T10 C1]) but it is not isolation.
Would break if: a slave decodes HPROT[1] (T.02.108-W) — then those blocks gain hardware protection.

**D2. The DMA controllers can write anywhere.** A DMA channel with a wrong address or a damaged list item can reach any RAM or any
peripheral, the CRU, PMU, GRF and the DMAC itself included (F.020202-4, F.020202-13), so only the kernel programs DMA and every address
is checked. Block size ≤ 4,095 items, unbounded with a corrupt LLI chain (C.020202-1).

**D3. Core B is not isolated from core A.** Core B's loads and stores reach SYSRAM0 and the APB [M]; a stray store on core B can reach core A's
memory and the peripherals, so lengths from files are checked on core B.
Core A can stop core B (reset `cal_core`, gate `hclk_cal_core`, cut PD_HIGH) but cannot prevent a write. Core B is trusted but
may be buggy, and a buggy core B is the case a kill exists for: its stray stores can reach any DMAC1 channel, SFC,
EBC, CRU, GRF or PMU; core A cannot know afterwards which it touched. So the set of
agents that can still write memory after core B is reset is every master of the matrix above: DMAC1 (any channel), DMAC2 (with the HIFIACC transfers it
feeds; HIFIACC is a slave), SFC, EBC and the debug AHB-APs. These facts force the kill to stop every DMAC1 channel not owned by a live core-A driver, re-assert
SFC/EBC reset and gate, and re-scrub CRU/GRF/PMU safety registers; the kill itself (one home) is
C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help, the revocation proof
C3.07.13 Message passing between the cores, the placement equation, the revocation proof (WORKING until T.05.110-W).

**D4. Address checks.** An app's allowed range is a sub-range of its own RAM region, nothing else; holes are rejected too, whatever
they do ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)).

**D5. Reads with side effects.** Reads of FIFO or read-to-clear registers have side effects (C.020202-3): a checker must reject reads,
not only writes, outside the app's region.

**D6. No rowhammer-type disturb.** SRAM has no refresh and no charge sharing between rows in normal operation; repeated
accesses to neighbours do not flip static latches at nominal voltage [S Rabaey ch. 12; read disturb is a design margin]
[D].

**D7. Why the DMA completes ordering for the CPU.** The DW_ahb_dmac raises its transfer interrupt after the last
destination write got its response [S Synopsys IP behaviour; U for this build]; with a non-posting bridge ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md)) the data is then
in RAM, even for HIGHRAM destinations (open, home C3.07.16 DMA coherence without a cache).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020202-1 | DMA, the CRU, the PMU, the GRF and the DMACs' and bridges' gates reach the whole chip (no slave refuses any master), so only the kernel programs them; app and core-B code reach them only through validated calls | D2, D3; F.020202-12 | RAM 0 · code: the validated call paths (owned by the C1 contracts) · one SVC per call (26-29 cycles) + validation · battery 0 | the whole chip reached by one bug | WORKING | C5.03.01 checker architecture; C1.00.06 block ownership table; C3.06.02 dispatcher |
| R.020202-2 | DMA programming (SAR, DAR, CTL, LLP) only in the kernel; every address and length validated against the owner's window; LLIs only in kernel RAM, never app-visible (mechanism C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) | D2 | RAM: the static buffer table + LLIs in kernel RAM (owned by C1.01.06) · code ≈ 100-200 B validation [E] · ≈ 20-50 cycles per DMA start · battery 0 [D] | DMA writes anywhere | WORKING | C1.01.06 DMAC1 service; C1.01.07 DMAC2 and HIFIACC |
| R.020202-3 | Address checkers (syscall pointers, C2, VM) allow-list the owner's RAM window only; they reject everything else for reads **and** writes, holes included | D4, D5 | RAM 0 · code ≈ 8-16 B per check site · two compares per pointer (2-4 cycles) · battery 0 | a stray access reaches a peripheral; lost stream data | WORKING | C5.03.02 checker guarantees; C1.02.01 syscalls (pointer checks) |
| R.020202-4 | SFC and EBC are bus masters that can write memory outside every DMA check; they are safe only while held in reset and gated, from the first instructions of every image (the ROM and loader arm the SFC at every boot) | F.020202-1 | RAM 0 · code ≈ 16 B (two soft-reset + two gate writes) · 4 APB stores once per boot (≈ 8 pclk) · battery: gated blocks draw no switching current | writes outside every DMA check | WORKING | B3.01.02 entry hygiene (start stage); B3.02.05 first set-up: bus masters and DMA; C1.01.21 reasons unused blocks |
| R.020202-5 | Core B runs only trusted, checked code; file-data parsing on core B is bounded (every length checked against its buffer, no recursion on file data) | D3 | RAM 0 · code: bounds checks in every core-B parser (≈ 4-8 B per check) · 2-3 cycles per check · battery 0 | a core-B fault reaches the whole system | SETTLED (core B runs only trusted code by design); the kill set for a buggy core B (D3) is WORKING until T.05.110-W | C3.06.08 core-B liveness and kill |
| R.020202-6 | Apps run unprivileged (protects NVIC/VTOR/SysTick only; called protection of the SCS, not isolation) | D1 | RAM 0 · code 0 · one SVC per kernel call (26-29 cycles, M C1) · battery 0 | NVIC/VTOR writes by apps | WORKING | C5.00.01 what the silicon enforces; C3.02.02 system-call paths |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020202-1 | A DMA descriptor (LLI) in app-writable RAM | refused; LLIs in kernel RAM only, or auto-reload ring without LLIs | — |
| E.020202-2 | Core B issues CRU writes (stock-compatible modules) | modules run without CRU access; requests via mailbox to core A | T.02.109-W |
| E.020202-3 | DMA to/from the boot ROM | reads return ROM; writes ignored | — |
| E.020202-4 | Debugger reads a FIFO register through the AHB-AP | data consumed | — |



## 6. Optimisations
None known at this level: reachability is a fixed property.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020202-1 | anything in 1 MiB and peripheral registers (CRU, PMU, the DMAC itself) | runaway DMA: wrong SAR/DAR, block size, LLP, or an LLI overwritten in RAM; ≤ 4,095 items per block, unbounded with a corrupt LLI chain | canaries around DMA buffers; the kernel's code check; DMAC error status for unmapped addresses | reset | kernel-only DMA API validating every address/length against a static table (≈ 20-50 cycles per start); LLIs in kernel RAM; auto-reload rings without LLIs where possible |
| C.020202-2 | anything | wild CPU store on either core; no MPU | 4 DWT comparators per core (one used as the kernel's store watch today); canaries; periodic code check | reset or task kill if found in time | software isolation (VM / checked native apps); stacks next to reserved gaps |
| C.020202-3 | stream data, interrupts | a stray read with side effects (FIFO data register, read-to-clear status) from a wild pointer, a debug memory view or a syscall given a peripheral address | stream errors | — | syscall pointer checks accept only the caller's RAM (two compares per pointer) |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does any slave decode HPROT[1] (privilege)? From unprivileged thread mode store to a SYSRAM0 word, a spare CRU divider field (masked) and a PWM0 register; read each back | T.02.108-W (also T.14.178-W) | all succeed (no slave checks HPROT) | a BusFault on some → hardware protection exists for those blocks: document and use it | D1, R.020202-6 |
| From core B, masked write of a spare CRU bit and read back; read DMAC1's ID register | T.02.109-W | works (no isolation) | a fault → some isolation exists; D3 softens | D3, E.020202-2 |
| DMAC2 copies 4 KiB HIGHRAM1 → SYSRAM0 and back | home [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) | data right, ≈ 200-260 µs at 48 MHz, no error bit | StatusErr, timeout, wrong data | DMAC2 reach row |
| USB OTG DMA mode | answered [S GHWCFG2, no kernel record] | — | — | slave-only |



## 9. Cross-links
- Up: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (topology), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) / [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md) (address maps), [A2.01.12 Privilege, CONTROL and the configuration register CCR](../01-cortex-m3-cores/12-privilege-and-control.md) (privilege), [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) (holes).
- Down: C2.07.02 Who can write what: the reachability matrix (reachability matrix applied), C5.00.01 What the silicon enforces (what the silicon enforces), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (validated DMA invariant), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene).
- Sideways: [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) (DMAC reachability), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks: SFC, EBC), C3.07.16 DMA coherence without a cache (DMA coherence).

## 10. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M4D, REC:M6b, REC:M3b, REC:T10, REC:M3, ARM-DDI0337H, REC:T0, munix@8e4d7b4, REC:T31, REC:T35 2027-01-01, REC:T22 2027-01-01, NOTES:hardware, NOTES:specs.
