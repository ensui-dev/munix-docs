# A2.28.01 What the chip lacks for security

> A2.28.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which security hardware does the RKNanoD not have, how sure are we, and what follows? **Answer:** the chip has **no
MPU** (either core), no MMU or cache, **no TrustZone** (ARMv7-M has none), **no bus firewall** or per-peripheral access control, no
HPROT checks in slaves, **no global exclusive monitor**, no hardware semaphore, **no OTP or eFuse**, **no TRNG**, **no crypto
accelerator**, **no unique device ID**, **no debug lock** (`force_jtag` resets to 1 at every reset and no fuse disables the DAP), no
ITM/TPIU/ETM (absent, so no trace leak path), and **FPB remap is impossible** (no memory at 0x2000_0000-0x3FFF_FFFF). What it has:
privilege levels that guard only the PPB, 4 DWT comparators (watch = detection), an FPB for breakpoints, a PVTM ring oscillator (an
entropy source), an immutable boot ROM without signature check (root of recoverability, not of trust), a software-stoppable
watchdog, and the external 8 s Power cut (the only reset native code likely cannot stop). Consequence: on this chip unprivileged
native code is equivalent to privileged code (one store + one exception), so every real boundary is software (VM, checker) or
physical **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Status: **SETTLED** ([V] TRM full-text absence + [M] REC:T34, REC:T32, REC:T0, REC:M3).

**Where MUNIX stands (munix@e578cf4).** This page was written against munix@8e4d7b4; the labels give the state at
2027-01-02 and win over older status words on the page. Apps from storage: only VM apps start there.
- No MPU, no bus firewall, no per-block privilege check: every peripheral is reachable from native code, and unprivileged native code is equivalent to privileged code (F.022801-1, -6, -7, D1): **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**
- No OTP or eFuse, no unique device ID, no TRNG, no crypto accelerator, no debug-disable fuse, no signature check in the boot ROM: physical access equals full control (F.022801-14..-20, D3, § 8): **hardware** (no software can fix it)
- Native code from storage only behind the checker or the VM (R.022801-1): unprotected native apps from storage are refused: **app from storage: MUNIX, fixed in main (8e4d7b4) · native app built into the image: not covered by this rule (image code is trusted, D1)**
- Core B or a DMA writes core A's vector table or stacks unseen by core A's DWT (corollary 2, E.022801-3): **MUNIX, partly fixed**: only the checksum round finds it, seconds later (≤ 5.1 s round)
- A store of core A into the vectors or the watched kernel code is now seen by a watchpoint at once, not seconds later (E.022801-2): **MUNIX, fixed in main (8e4d7b4)**
- The vector-table watch covers the first 32 of its 57 words (E.022801-2): **MUNIX, not fixed**
- The core's control register CCR stays as the loader left it (R.022801-3): **MUNIX, not fixed**
- The watchdog is stoppable by any native code (F.022801-21): **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**
- Debug units cleared at every start, the breakpoint unit included (R.022801-4): **MUNIX, fixed in main (9b1920e; M-195)**
- The record that survives a restart has no sum and one copy, so a stray store looks like a real cause (R.022801-4): **MUNIX, not fixed**
- PLAYON driven to defeat the 8 s cut (F.022801-22, E.022801-4; whether it can is not tested; if it can): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**


## 2. Facts
| F-id | Mechanism | Present? | Evidence (mark, source) | Consequence |
|---|---|---|---|---|
| F.022801-1 | MPU (either core) | **no** (DREGION 0) | [M REC:T0, REC:M3] | no hardware memory isolation of any kind |
| F.022801-2 | MMU, cache | no | [V Cortex-M3 has neither, DDI 0337G ch1] | no translation; no cache timing channels |
| F.022801-3 | TrustZone / security extension | no | [V ARMv7-M has none; it came with ARMv8-M, not in DDI 0403E] | no secure world |
| F.022801-4 | Privilege levels (thread privileged/unprivileged, handler) | yes | [V DDI 0403E B1.4] | enforced only for the PPB and special registers |
| F.022801-5 | PPB access check | yes | [V DDI 0403E B3.1.1 "Unprivileged access to the PPB causes BusFault errors unless otherwise stated"; V Cortex-M3 TRM r2p0 DDI 0337H § 3.2.3; M REC:T34: only the SCS refused an unprivileged read] | the one hardware-enforced memory boundary |
| F.022801-6 | Bus firewall / per-peripheral access control | **no** | [V absence TRM ch1-5: no firewall, no TZPC-like block, no privilege or access check in any block chapter; M REC:T34: GRF, PMU, CRU, GPIO0-2, TIMER, WDT, ADC, I2C1, UART1, I2S0/1, PWM0/1, VOP, USB OTG, DMAC1, both MSHC read unprivileged without fault; 12 of 30 rows read 0 both ways, so a silent refusal there is not excluded] | every peripheral reachable from any native code **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** |
| F.022801-7 | HPROT-based checks in slaves | not documented; reads ignore it | [V DMAC PROTCTL → HPROT mapping, TRM table 8-4; M REC:T34] | DMA "privilege" bits mean nothing to targets [D] **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** |
| F.022801-8 | Exclusive monitor between cores | **no** global monitor | [S NOTES:hardware (device test 2026-11-25, not recorded); V M3-TRM ch12 (EXREQ/EXRESP left to the chip)] | no hardware atomics between cores |
| F.022801-9 | Hardware semaphore / spinlock | no | [V absence TRM ch2.1, 3, 4, 5]; ATOMIC_LOCK registers at mailbox +0x100 exist on sister chips, open here (MB1) | — ([A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md)) |
| F.022801-10 | Mailbox | yes, 4 elements, signal only | [V TRM ch1.1] | carries no authority; a second write overwrites |
| F.022801-11 | DWT comparators | yes, **4**, mask up to 15 bits (windows ≤ 32 KiB) | [M REC:T32, REC:T34: ROM table DWT 0xFFF02003; count and mask measured] | the only hardware watch on data stores: detection, not prevention |
| F.022801-12 | FPB | present (breakpoints) | [M REC:T34: ROM table 0xFFF03003] | **remap impossible**: no memory in 0x2000_0000-0x3FFF_FFFF [V TRM fig. 2-1] |
| F.022801-13 | ITM / TPIU / ETM | **absent** | [M REC:T32: DWT reports no trace; M REC:T34: ROM table bit 0 clear; V DDI 0337H §1.4, §8.3: trace ships as one package] | no trace leak path (that data-leak class is closed by hardware) |
| F.022801-14 | OTP / eFuse | **absent** | [V TRM V1.0 full-text search: 0 hits for "efuse", "otp"; datasheets V0.1, V1.8: 0 hits] | no immutable per-device storage: no fused keys, no anti-rollback counter, no debug-disable fuse |
| F.022801-15 | TRNG | **absent** | [V TRM: 0 hits for "trng"; the single "random" hit is VOP dithering (TRM VOP chapter)] | entropy must be harvested (C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits) |
| F.022801-16 | Crypto accelerator (AES, SHA, PKA) | **absent** | [V TRM: 0 hits for "crypto", "aes"] | all crypto in software on a 100-200 MHz M3 |
| F.022801-17 | Unique device ID | **absent in the SoC** | [V TRM: no chip-ID register; `GRF_CPU_ID` (0xFC) only tells core 0 from core 1] | the SD NAND's CID serial is the only per-unit number [S SD spec CID.PSN], readable by any code and already exported as the USB serial hash (munix@8e4d7b4:products/ap30-player/usb/usb.c) |
| F.022801-18 | Ring oscillator (PVTM) | yes | [V TRM ch4 GRF_PVTM_CON0-2, STATUS0-1 (0x60-0x70): "pd_core PVT monitor oscillator", frequency counter] | a physical noise source for entropy ([A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md)) |
| F.022801-19 | Boot ROM | immutable, 16 KiB, no signature check | [M REC:T31: stores to 0x0-0x3FFF ignored; S NOTES:loader (boot-ROM study summary, in prose): checks a magic word and RC4 with the public key, no signature] | root of **recoverability**, not of trust |
| F.022801-20 | Debug-disable | **not available** | [V `force_jtag` GRF_INTER_CON0 bit 0, RW, reset 1 (TRM ch4); no fuse to turn the DAP off] | every reset re-connects SWD until software clears it ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md), C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins) |
| F.022801-21 | Watchdog | yes, APB, stoppable by software | [V TRM ch20; gating pclk_wdt (CLKGATE8 bit 15) or its soft reset stops it] | not an independent watchdog against native code ([A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)) |
| F.022801-22 | Independent watchdog | **the external 8 s Power reset** | [M one unit, dated observation 2026-11-18 (NOTES:recovery); V NOTES:loader: power-on class, clears PMU_SYS_REG3] | the only reset native code likely cannot stop (open: can PLAYON be driven to defeat it? E.022801-4) |
| F.022801-23 | Reset-cause register, brown-out detector, clock-fail detector, SRAM parity/ECC, temperature sensor | absent | [V TRM ch3, 5, 12 absence] | see [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md), [A2.03.06 No ECC, no parity: silent corruption and what detects it](../03-sram-and-boot-rom/06-no-ecc-no-parity.md) |



## 3. Derivation
**D1. Theorem: unprivileged native code is equivalent to privileged code.** *Claim:* any instruction stream that runs
natively on core A, privileged or not, can obtain privileged execution of code of its choice with at most one store and one
exception. *Assumptions:* (a1) VTOR points to a vector table in SRAM (MUNIX's is in `.data`); the boot ROM could serve as
a table only at address 0 with VTOR = 0, and it holds the ROM's own table; (a2) SRAM below 0x2000_0000 is writable by unprivileged
stores (no MPU [M], no firewall [V absence, TRM ch1-5; M REC:T34]); (a3) some exception follows the store (SysTick, a timer interrupt, a fault, or an SVC
[V B1.5]). *Proof:* the vector table lies in RAM that unprivileged stores can reach (a1, a2), and exception entry takes the handler's
address from it (B1.5.6) and runs the handler in handler mode, always privileged (B1.4.1). So code that can change the table decides what
runs privileged at the next exception. ∎ *What would break it:* (i) a vector table unprivileged code cannot write (impossible
without an MPU, unless the table were in ROM — it isn't); (ii) detection before the exception: a DWT watch on the vectors raises
DebugMonitor **after** the store completes (a watchpoint is asynchronous, B1.5.1), so it is a race the attacker loses only if
DebugMonitor has higher priority than the chosen exception and runs first; the latency is device-unmeasured; even a win only detects;
(iii) non-native execution (VM, checker that refuses stores outside a window).

**Corollary 1.** The privilege bit is a fault-containment aid (accidental PPB writes fault, masks cannot be changed by mistake), not a
security boundary. **Corollary 2 (other masters).** Core B (no access to core A's PPB), DMAC1, DMAC2 and (unconfirmed) USB can write
core A's SRAM including the vector table and task stacks, and none of these writes is seen by core A's DWT (it watches core A's own
data accesses only [V DDI 0337G ch11]); only periodic comparison (integrity monitor, ≤ 5.1 s round) finds them.

**D2. Why FPB remap is impossible.** The FPB's remap base must lie in 0x2000_0000-0x3FFF_FFFF [V v7M-ARM]; the TRM maps nothing
there ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) F.020008-6). So neither an attacker nor the kernel can patch ROM/flash code through the FPB; breakpoints remain.

**D3. What the absences force** (each traced to § 2; the policies are C11's):
- No OTP/eFuse/unique ID (F.022801-14, -17) → no device-bound key, no hardware anti-rollback counter; rollback protection can only be a
  version floor stored in writable flash (open decision) or absent; signatures help only at install time (the signature scheme is open, U12).
- No TRNG (F.022801-15) → entropy from physical noise (PVTM jitter, ADC LSBs, timing of external events) with health tests
  (C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits, C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs).
- No crypto accelerator (F.022801-16) → software crypto cost (Ed25519 10-250 ms, LMS-W4 12-41 ms per verification; the scheme is an open decision).
- No debug lock (F.022801-20) → SWD/JTAG reopens at every reset until the image clears `force_jtag`; physical access = full control
  (C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins).
- No boot-time root of trust (F.022801-19) → no secure boot; the boot ROM guarantees only that the owner can always regain the chip
  (MaskROM), not that it runs our code.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022801-1 | Any instruction stream running natively on either core can gain privileged execution with one store and one exception (D1) and reach every block: native code is equivalent to the whole chip, so native code from storage is acceptable only behind the checker (or the VM), and no run-time check may be called a "protection" for image code | D1 | RAM 0 · code 0 in this constraint (the checker's cost is priced in C5.03.05) · cycles 0 · battery 0 [D] | a false sense of isolation | SETTLED (forced by D1) | C5.03.01 The checker in the kernel: passes, tables, where it runs; C5.06.11 Image apps and storage apps: trusted, protected, refused |
| R.022801-2 | The only boundaries the hardware leaves are separate chips, the external 8 s reset and the immutable boot ROM, plus the software VM/checker: a protection is real only if it rests on one of them; anything else is detection or repair and must be named so ("checked", never "safe") | F.022801-19, -22; D1 | RAM 0 · code 0 · cycles 0 · battery 0 (documentation) [D] | overclaiming | SETTLED (forced by D1, F.022801-19, -22) | C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none; C11.07.02 Claims: "checked", never "safe"; detection called detection; never secure deletion |
| R.022801-3 | Privilege guards only the PPB and special registers: it contains accidents (a stray PPB write faults, masks cannot change by mistake) only if everything that does not need the PPB runs unprivileged and CCR.USERSETMPEND and NONBASETHRDENA stay 0 (as found [M REC:T34]) | F.022801-4, -5; corollary 1 | RAM 0 · code 0 · cycles: an SVC (≈ 12 + 12 cycles entry/exit) per privileged service call · battery 0 [D] | accidental PPB writes become silent | SETTLED (forced by F.022801-4, -5) | C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion; C12.01.06 Exception configuration: one generated priority table (B1), claims equal handlers (B2), and run-time verification |
| R.022801-4 | Same constraint as R.020012-7 (its home, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)): debug state and records survive resets and may be hostile, so the PPB debug state (DEMCR, DWT comparators and functions, FP_CTRL, FP_COMPn) is cleared at every start and PMU_SYS_REG0-3, PMU-SRAM records and SRAM contents are validated (magic + checksum + bounds) before use, never executed | F.022801-11, -12 | RAM 0 · code ≈ 20 words (≈ 80 B) · cycles ≈ 20 stores once per boot · battery 0 [D] | stale watchpoints; hostile records trusted | SETTLED (forced by F.022801-11, -12) | [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md); [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md) |
| R.022801-5 | The silicon has no OTP/eFuse, no unique ID, no TRNG and no monotonic counter: a design resting on a silicon secret key, a device-unique secret, hardware randomness or a hardware counter rests on nothing | F.022801-14..-17 | RAM 0 · code 0 · cycles 0 · battery 0 here; the software substitutes are priced in C11.04 [D] | a security design built on nothing | SETTLED (forced by F.022801-14..-17) | C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7; C11.04.04 No boot-time authenticity: the theorem and its consequence |
| R.022801-6 | `force_jtag` resets to 1 at every reset and no fuse disables the DAP: SWD stays open until software clears the bit, so it must be cleared in the first instructions after every reset (entry step E4) | F.022801-20 | RAM 0 · code ≈ 4-8 B (one masked GRF store) · cycles ≈ 2 pclk once per boot · battery 0 [D] | SWD open while the image runs | SETTLED (forced by F.022801-20; E4 in [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md)) | [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md); C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.022801-1 | A peripheral that silently refuses unprivileged access (one of the 12 REC:T34 rows reading 0 both ways) | treat as reachable (no security relies on it) | re-run of the REC:T34 program with known non-zero registers: T.02.330-D |
| E.022801-2 | DebugMonitor racing an attacker's SVC after a vector write | detection at best | latency test (T id in C2.07.04 The DWT budget: four comparators, five wishes) |
| E.022801-3 | Core B or a DMA writes core A's vector table | invisible to core A's DWT; periodic integrity comparison only | — |
| E.022801-4 | Attacker drives PLAYON (GPIO2_5) to defeat the 8 s cut ⚠ **Can make the player unusable until reset:** with PLAYON driven the Power key may no longer switch the player off or restart it. Holding Power for about 8 s normally cuts the power and restarts the player; whether the 8 s reset still works then is not known. | open | T id in C11 (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter) |



## 6. Optimisations
None: absences offer no hardware opportunity; the cost of the software substitutes (crypto, entropy) is priced and decided in C11.04 (keys, entropy, signing).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022801-1 | vector table / kernel text | native code or a master writes it (no MPU) | DWT watch (core A stores only), integrity monitor | reboot | confinement (C2/VM), validated DMA |
| C.022801-2 | persistent state (version floor, settings) | any native code rewrites flash (no OTP) | CRC detects accidents, never a party | restore | install-time signatures (an open decision) |

## 8. Protection and security
Within these limits: against K3 (native attacker) nothing in silicon helps except the external 8 s reset and the boot ROM's MaskROM
path (owner regains the chip). Against hostile files: readers in C2 and the VM (software boundaries; their strength is their
correctness). Against physical attackers (SWD, MaskROM): nothing — physical access equals full control (owner-facing wording: an open decision). Residual is
stated, not hidden (R.022801-2).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Do any of the 12 T34 rows that read 0 both ways refuse unprivileged access silently? Repeat T34 on registers with known non-zero reset values (e.g. WDT_TORR, CRU_CLKSEL0) unprivileged | T.02.330-D | same value privileged and unprivileged | 0 unprivileged, value privileged | whether any SoC block has an access check (changes nothing in policy, R.022801-1) |
| Is the FPB the 2- or 6-comparator unit? | T.02.054-W (home [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md)) | | | breakpoint count only |
| Can PLAYON be driven to defeat the 8 s cut? | T id in C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter | no | yes | whether the external reset is really independent |



## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md), [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) (empty SRAM region), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) (debug units), [A2.01.12 Privilege, CONTROL and the configuration register CCR](../01-cortex-m3-cores/12-privilege-and-control.md) (privilege).
- Down: C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none (boundaries), C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7 (keys and where they can live), C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits (entropy), C5.00.01 What the silicon enforces (what the silicon enforces), C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins (SWD/JTAG).
- Sideways: [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (force_jtag), [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) (PVTM), [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md) (atomic-lock question).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T34, REC:T32, REC:T0, REC:M3, munix@8e4d7b4, REC:T31, v7M-ARM, ARM-DDI0337H.
