# A2.09.03 Mailbox: interrupt routing, clocks and power dependence

> A2.09.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which core sees which mailbox line, what clock, reset and power does the mailbox need, and what happens when they are
missing? **Answer:** lines 9-12 carry one channel each; A→B flags reach only core B, B→A flags only core A (measured for the channels
used; the rest by layout). The block sits in PD_LOGIC by address (pclk_mailbox gate id 0x92, reset id 0x1E) but **an access works only
with PD_HIGH powered and its bridge and core-B clocks running**: with core B held in reset, writes raise no status. What a failed access
does: with PD_HIGH **off** (with or without its clock) mailbox reads return 0 and stores are lost, with no fault and no reset (REC:T35,
7/7, one run); with PD_HIGH **on** and `hclk_cal_core` gated, no status bit rose and HIGHRAM stores never completed until the watchdog
reset the player (REC:M3 run 2). The early claim "a hang with PD_HIGH off that even the watchdog did not end" was wrongly labelled:
that image ran with PD_HIGH **on** and `hclk_cal_core` gated, the same case as run 2, which T35 did not test; T35 refutes a hang only
with PD_HIGH off. So the powered, clock-gated case is a possible stall, open until T.02.284-W / T.A2.111-W / T.B3.020-D, and a missing
power-on looks like zeros, not like a fault: a mailbox set-up is proven by reading
back a known non-zero value, and every access path checks the "PD_HIGH on, clocks on" flag because a silent failure loses messages.
**Status:** routing and the clock dependence SETTLED [M]; PD_HIGH-off outcome SETTLED by one run (T35); the clock-gated-with-power-on
outcome a possible stall, open [U] (REC:M3; T.02.284-W, T.A2.111-W, T.B3.020-D).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020903-1 | Lines 9 + ch for channel ch; A→B flags go to core B, B→A flags to core A; mailbox lines are not visible on the other core. Seen on the device for the channels the M3b run used; the other channels follow the same layout [D] | [M] [D] | REC:M3b 2026-12-22 |
| F.020903-2 | pclk_mailbox: CRU gate id 0x92 (CLKGATE9 bit 2); reset id 0x1E (SOFTRST1 bit 14) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020903-3 | With PD_HIGH on and `hclk_cal_core` gated, no status bit rose and HIGHRAM stores never completed (the watchdog did reset the player in the HIGHRAM case) | [M] | REC:M3 · REC:M3 run 2 |
| F.020903-4 | With core B held in reset, A2B writes raise no A2B status and core A's B2A writes raise no B2A status: the flag logic is held in reset with core B, or depends on core B's clock | [M] [D] | REC:M3 |
| F.020903-5 | The claim "a mailbox access with PD_HIGH off hangs past the watchdog" came from one early M3 image (not rebuildable) read from a steady backlight; later M3 runs found PD_HIGH **on** at image entry; that image had no progress marks. That image therefore ran with PD_HIGH on and `hclk_cal_core` gated (the case of F.020903-3), not with PD_HIGH off. **REC:T35 2027-01-01 refutes only the PD_HIGH-off reading:** with PD_HIGH off, with and without its clock, a mailbox read returned 0 and HIGHRAM stores were lost, 7/7 rows came back, no fault, no reset (one run). It did not test the state the image was in, so the image's possible stall is not refuted: open with F.020903-3 (T.02.284-W) | [M] [D] · [U] open | REC:T35 2027-01-01 · REC:M3 (early image) |
| F.020903-6 | By the WDT's design it should reset on any stall as long as pclk runs (it counts pclk by itself) | [V] [D] | TRM-RKNanoD-1.0 ch20.1 |
| F.020903-7 | Stock initialisation does not reset the mailbox before every core-B start; the Echo Mini study reports that a restart without resetting the mailbox left stale enables | [V] [S] | stock-V1.7.8 · EXT-echo-mini-newfw-ETUDE |



## 3. Derivation
**D1. Why the mailbox counts as a PD_HIGH accessor.** From F.020903-3/-4 and F.020903-5 the register logic depends on PD_HIGH's power, core-B-side clocks or reset state; the access path therefore has the same failure modes as a HIGHRAM access: with PD_HIGH off a silent failure (reads 0, stores lost: a doorbell that never rings, a status read that looks "empty"), with PD_HIGH on and the clock gated possibly a stall until the WDT (M3 run 2). Guarding it
with the same flag (R.020004-1 in [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md)) costs one load and compare per access path. ∎

**D2. Init order (core A, before releasing core B)**: PD_HIGH on ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) → gate 0x92 on → reset 0x1E pulse → both
STATUS = 0xF (clear stale flags, F.020903-7) → B2A_INTEN for the channels core A serves → NVIC enable 9-12 on core A → release core B.
Core B then sets A2B_INTEN and signals ready on channel 0. **Teardown:** core A masks NVIC 9-12, B2A_INTEN = 0; core B parked and
reset; mailbox reset asserted; gate off; then PD_HIGH off. **After a core-B crash/restart:** always reset the mailbox and invalidate rings
by generation.

**D3. Why the ISRs are masked before the cut.** If PD_HIGH is cut while core A's mailbox ISR is pending, the ISR runs and touches a
powered-off block: silent zeros and lost stores with PD_HIGH off, or a possible stall if only the clock is gone. Masking NVIC 9-12 before the off order starts, and having the ISR check the flag, removes the window.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020903-1 | A mailbox access works only with PD_HIGH on and `hclk_cal_core` running: with PD_HIGH off it silently reads 0 and loses stores (T35), with the clock gated it may stall (M3 run 2); a silent failure is detectable only by the caller checking the power/clock state first or reading back a known value | D1 | one load + compare per access path (≈ 2-3 cycles) [D] | stall, WDT reset (or worse if MB5 refutes) | SETTLED (forced by F.020903-3..-5; T35, M3) | C3.06.09 core-B power and the PD_HIGH guard; C1.01.08 mailbox |
| R.020903-2 | Each mailbox line reaches only its receiving core (9-12: core A for B→A, core B for A→B); enabling a line on the other core has no effect | F.020903-1 | 0 [D] | — (hardware routes them anyway) | SETTLED (forced by F.020903-1) | B3.02.07 interrupts, vectors, debug |
| R.020903-3 | The mailbox keeps stale enables and flags across a core restart unless reset (0x1E): an order of power, gate, reset pulse, status clear, enables is needed before core B is released | D2; F.020903-7 | ≈ 8 writes per core-B start [D] | stale enables / flags | SETTLED (forced by F.020903-7) | B5.01.04 door op 4 core-B start/stop/hold |
| R.020903-4 | A mailbox interrupt pending when PD_HIGH goes off lets the handler touch a powered-off block (silent zeros, or a stall if only the clock is gone) | D3 | 4 NVIC writes before a PD_HIGH off [D] | lost messages (silent zeros), or a stall inside the ISR | SETTLED (forced by D3) | C3.06.09 (power-off order); B5.01.04 |
| R.020903-5 | A failed mailbox access leaves no trace (zeros, lost stores): a step mark written before risky accesses is the only way to locate a failure after a reset | F.020903-5 | one PMU-SRAM store per risky step [D] | a hang cannot be located | SETTLED (forced by F.020903-5) | C10.08.01 breadcrumb record |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020903-1 | Mailbox access with PD_HIGH on, `hclk_cal_core` gated | guarded; outcome if unguarded: a stall and a WDT reset (M3 run 2) or a silent failure [U] | T.02.284-W (MB5) |
| E.020903-2 | PD_HIGH cut while a mailbox ISR is pending | R.020903-4 | — |
| E.020903-3 | Doorbell to core B while core B is held in reset | no flag rises; sender must not wait without a timer | — |
| E.020903-4 | Gate 0x92 or reset 0x1E toggled by someone other than the core-B manager | mailbox state lost or accesses stall | — |



## 6. Optimisations
None known: the mailbox's power follows PD_HIGH's policy ([A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) R.020004-3).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020903-1 | system liveness | unguarded mailbox access with core-B clocks off | WDT reset + step mark | reboot | R.020903-1 |
| C.020903-2 | protocol state | stale flags/enables from a previous core-B run | unexpected doorbells | mailbox reset | R.020903-3 |

## 8. Protection and security
Core B (or any native code) can gate pclk_mailbox or reset the block through the CRU (no privilege check) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**: a denial of service against
the inter-core protocol, detected by the heartbeat/liveness timeout (C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help) and the CRU audit ([A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) R.020010-4).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| MB5 (may need the 8 s hold): rebuild the early M3 case with a step number and a boot counter in PMU-SRAM: PD_HIGH on, `hclk_cal_core` gated, one mailbox read; watchdog running and seen counting | T.02.284-W | watchdog reset, counter +1, step reported | no reset in 10 s: really a hang past the watchdog → treat mailbox access without the guard as fatal | severity of an unguarded access |
| Which lines reach core B (the non-mailbox ones)? | T.02.056-W ([A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md)) | | | |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (lines), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core-B power use), C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) (start sequence), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help (liveness and kill).
- Sideways: [A2.09.01 Mailbox: registers and semantics](01-registers-and-semantics.md), [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) (watchdog).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M3b, TRM-RKNanoD-1.0, REC:M3, stock-V1.7.8, EXT-echo-mini-newfw-ETUDE, REC:T35 2027-01-01.
