# A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH

> A2.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which parts of the chip share a power switch, what is lost when each is off, and in which order may a domain be
switched? **Answer:** three domains in two voltage domains. **PD_PMU** (VD_PMU: PMU, GRF, GPIO2, PMU-SRAM, PMU_SYS_REG0-3) is
always on while the board supplies it. **PD_LOGIC** (VD_LOGIC: core A, SYSRAM0/1, boot ROM, DMAC1, nearly every peripheral,
IMDCT36, SYNTH) goes off only in the chip's low-power mode, by an *external* supply cut the AP30 board most likely cannot make.
**PD_HIGH** (VD_LOGIC: core B, HIGHRAM0/1, HIFIACC, DMAC2, the high bus matrix) is the only domain software switches while the
system runs (PMU_PWRDN_CON bit 1); its RAM contents are lost when it is off (measured) and kept when only its clocks are gated
(measured). The PMU sequences clamp/reset/clock itself but has **no bus-idle handshake**, so the kernel must quiesce the domain
first. Status: **SETTLED** (contents, loss, switch times by [V]/[M]); when to switch is a kernel decision (C4.02.08, WORKING).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020004-1 | VD_PMU / PD_PMU: PMU, GRF, GPIO2, PMU-SRAM (64 KiB at 0x0309_0000), PMU_SYS_REG0-3; never switched while the board supplies it; SYS_REG0-3 "always on no matter what power mode" | [V] | TRM-RKNanoD-1.0 table 5-1, table 12-1, §5.6.2 |
| F.020004-2 | VD_LOGIC / PD_LOGIC: core A, SYSRAM0/1, boot ROM, all peripheral IP (DMAC1, both MSHC, VOP, I2S, ACODEC, USB, TIMER, WDT, SARADC, UARTs, I2C, SPI, PWM, mailbox, CRU, GPIO0/1, SFC, EBC), SYNTH, IMDCT36; switched only by the PMU's low-power mode with VD_LOGIC "turned off externally" | [V] | TRM-RKNanoD-1.0 table 5-1, §5.6.1 · TRM-RKNanoD-1.0 fig. 1-1 for SYNTH/IMDCT |
| F.020004-3 | VD_LOGIC / PD_HIGH: core B, HIFIACC, HIGHRAM0/1, DMAC2, the high bus matrix; switched by `PMU_PWRDN_CON` bit 1 (`pd_high_pwrdwn_en`, 1 = power down), status `PMU_PWRDN_ST` bit 1 | [V] | TRM-RKNanoD-1.0 §5.3.1, §5.4, table 5-1, ch8.1, table 12-1 |
| F.020004-4 | SYNTH and IMDCT36 are in PD_LOGIC: drawn on the PD_LOGIC bus, clocks in the hclk_logic group, not listed under PD_HIGH (a read with PD_HIGH off is the confirming test) | [V] | TRM-RKNanoD-1.0 fig. 1-1, fig. 3-4, table 5-1 |
| F.020004-5 | PD_HIGH powered off: **all 12 HIGHRAM banks lost after 10 ms**; no retention mode documented | [M] [V] | REC:M3 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020004-6 | PD_HIGH clocks gated (power on): all 12 banks **kept** after 1 ms (an SRAM keeps data while powered; longer times safe by the same physics) | [M] [S] [D] | REC:M3 · general |
| F.020004-7 | Switch times shown by PMU_PWRDN_ST: down 1.4 µs, up 5.0 µs (REC:M3). Core B from reset release to READY: 36 µs after load in REC:M3 (the core-B clock of that run is not stated in the source [U]), 84 µs at core-B 48 MHz in REC:M3b (2026-12-22). These are components, not a restart cost: power-up, dispatcher copy, reset release → READY and module load are different quantities; the one reconciled restart table (each component with its clock and record) is C3.06.12 | [M] | REC:M3 · REC:M3b |
| F.020004-8 | The PMU's own sequencer does clamp, reset and clock on a switch. Down: stop the domain clock, clamp outputs, open the switch, set the status. Up: close the switch, assert reset, start the clock, release the clamp, release reset, clear the status last | [V] | TRM-RKNanoD-1.0 fig. 5-3 p. 112 |
| F.020004-9 | No bus-idle handshake: ch5.3.2 mentions idle requests in general, but no idle register exists and fig. 5-3 has none (bigger Rockchip chips have one; Linux requests idle first, then cuts power with all the domain's clocks on) | [V] | TRM-RKNanoD-1.0 ch5.4 absence · relative: Linux v6.12 pm-domains.c |
| F.020004-10 | Access to HIGHRAM and the mailbox with PD_HIGH **off** (also with the domain's clock off): undocumented in the TRM; measured in one run: core A's stores to HIGHRAM0/1 and mailbox reads all came back (7/7), reads returned 0, stores were lost, no bus fault, no reset. This refutes (one run) the earlier expectation that such an access stalls ("ready" clamped low). HIFIACC / DMAC2 registers not tested | [M] [U] | REC:T35 2027-01-01 · TRM-RKNanoD-1.0 ch5, 12 |
| F.020004-11 | Access with PD_HIGH **on** but `hclk_cal_core` gated: REC:M3's hanging images were in this state: in run 2 the HIGHRAM stores never completed and the watchdog reset the player, and the early mailbox image (labelled "PD_HIGH off") in fact ran with the domain on (F.020004-12). REC:T35 did not test this case (it tested the domain off, and the clock off with the domain off) and REC:T22 covers an APB block only, so neither refutes or supersedes it: a possible stall, open until T.02.284-W / T.A2.111-W / T.B3.020-D [U] | [M] [U] | REC:M3 run 2 |
| F.020004-12 | The claim "a mailbox access with PD_HIGH off hangs past the watchdog" is **wrongly labelled, not refuted**: it came from one early M3 image (not rebuildable), read from a steady backlight; later M3 runs found PD_HIGH **on** at entry (value 7 = 1), so that image ran with the domain on and `hclk_cal_core` gated, the case of F.020004-11, which REC:T35 did not test. What T35 refutes (one run) is only the PD_HIGH-off reading: mailbox reads with PD_HIGH off returned 0 without a hang. The image's possible stall stays open with F.020004-11 | [M] [D] · [U] open | REC:T35 2027-01-01 · REC:M3 (early image) · raw observation |
| F.020004-13 | The mailbox sits in PD_LOGIC by address but needs PD_HIGH powered and core-B clocks running to work: with PD_HIGH off its reads return 0 and its writes are lost (REC:T35), with PD_HIGH on and `hclk_cal_core` gated it may stall (F.020004-11, open); treat it as a PD_HIGH accessor | [M] [D] | REC:M3 · REC:T35 2027-01-01 |
| F.020004-14 | PD_HIGH was found **on** at image entry (PMU value 7 = 1): the ROM or loader leaves it powered; `PMU_PWRDN_CON` resets to 0 (= not powered down); stock powers it down early in boot and up only for playback | [M] [V] | REC:M3 · TRM-RKNanoD-1.0 ch5.4 · stock-V1.7.8 |
| F.020004-15 | `PMU_PWRDN_CON` has no write mask: one owner (core A) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020004-16 | Energy: PD_HIGH off with clocks already gated saves only PD_HIGH leakage ≈ 15-80 µA at 25 °C (≈ 20-100 µW); gating PD_HIGH clocks with core B in WFI saves its clock-tree and idle-FCLK share, 0.3-2 mW at 100 MHz | [D] [U] | for SMIC55 figures |
| F.020004-17 | Break-even of power-off against clock-gating: E_transition = in-rush C_dom·VDD² (1.4-14 nJ for C_dom 1-10 nF [U]) + reload; reload from a SYSRAM copy by DMA ≈ 25,600 words × 50-100 pJ ≈ 1.3-2.6 µJ → T_be ≈ 0.05 s; reload from storage ≈ 0.7-2 mJ → T_be ≈ 15-40 s | [D] | — |
| F.020004-18 | PMU-SRAM is the only RAM that survives VD_LOGIC off | [V] [D] | TRM-RKNanoD-1.0 table 12-1 |
| F.020004-19 | The chip's low-power flow: CLOCK_LF → LOGIC_PWRDN (VD_LOGIC off externally) → WAIT WAKEUP (GPIO2 level or interrupt only, pulse ≥ 200 µs) → WAIT 24M → CLOCK HF → LOGIC_PWRUP; every stage counter resets to 0x5DC0 = 24,000 counts of the **PMU clock**: 1 ms only while PD_PMU stays on the 24 MHz clock; on the low-frequency clock (PWRMODE_CON bit 3, SOFT_CON bit 1) the same count lasts up to ≈ 0.51 s (A2.05.03), and WAIT 24M is exactly the stage where the 24 MHz oscillator is not yet stable. PLL: PWRMODE_CON bit 7 `pll_pd_en` powers the PLL down inside the flow; whether software must also power it down before entry is [U] (A2.05.01) | [V] [D] [U] | TRM-RKNanoD-1.0 table 5-2, §5.3-5.6 |
| F.020004-20 | The PMU status pins are muxed with GPIOs: PMU_ST2 on GPIO2_4 (AP30: backlight PWM), PMU_ST3 on GPIO2_2 (AP30: CS43198 supply/reset); so the board most likely has no path by which the PMU can cut VD_LOGIC (the inference must also weigh the other PMU pad functions, POWERHOLD on GPIO2_A6 and PMU_IDLE on GPIO2_A7: A2.05.03, A2.06.07) | [V] [D] [U] | DS-RKNanoD-1.8 pin table · NOTES:hardware · until the power tree is traced |
| F.020004-21 | The sleep mode cannot play: core A, SYSRAM, DMAC1, I2S1 are all in VD_LOGIC | [V] [D] | — |



## 3. Derivation
**D1. Why the kernel must quiesce PD_HIGH before the switch.** The PMU stops the clock and clamps the outputs without waiting
for the bus (F.020004-8, -9). A transfer in flight on the high matrix (core A store to HIGHRAM, DMAC1 reading the PCM ring in
HIGHRAM1, DMAC2 active, a mailbox access) at that instant is cut: after the cut, accesses silently read 0 and lose stores
(REC:T35), so a master keeps running on garbage (DMAC1 streams zeros or drops data, core A reads a 0 status as "not ready"); an
access with the domain on and `hclk_cal_core` gated (F.020004-11, the state of REC:M3's hanging images, which T35 did not test) may stall
instead: a possible stall, open [U]. Neither case raises a fault. So quiescence is a
software invariant:
no master may have an outstanding or future access into PD_HIGH from the moment the "HIGH is off" flag is set until the domain
is back up and released. ∎ Breaks if the PMU had a hidden idle handshake (then the order is merely redundant).

**D2. What the hardware forces on the switch order.** The order itself is a kernel decision kept in one place,
C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (power-off: park core B, then stop DMA, then reset core B; the kill path in
C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help never waits on core B); the register sequence is in [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md). The facts
that force it: (a) no bus-idle handshake (F.020004-9), so every master into PD_HIGH (DMAC2, every DMAC1 channel whose source,
target or LLI lies in HIGHRAM, core B, core A's mailbox and HIGHRAM accesses) must have stopped, with its ChEnReg bit seen clear
under a bounded wait, before the switch; (b) core B can arm DMAC2 and DMAC1 channels itself, so a running core B can re-arm a
channel after it was stopped: core B must be parked before the DMA stop and reset after it (the model-checked order holds, the
reverse races, checked with a model checker); (c) an accessor that runs after the domain is going down reads 0 and loses its stores (REC:T35), or, with the domain still on and its clock already gated, may stall (F.020004-11: possible, open [U]), so a
"HIGH is off" flag checked by every accessor must be set, with a `DSB`, before the switch; (d) the PMU's own up sequence asserts
reset and starts the domain clock (F.020004-8), but HIFIACC, DMAC2, mailbox, HIGHRAMs, matrix and bridge are left in a known
state only if their CRU resets are asserted and their clocks gated before power-off; (e) PWRDN_ST is the only completion signal:
poll it to 1 (down) or 0 (up) with a timeout; (f) on power-up, the resets stay held until the status reads 0 and the clocks,
**including `hclk_cal_core`**, have run ≈ 1 µs; core B is released last.

**D3. Energy does not justify powering PD_HIGH off during playback.** From F.020004-16 the saving over clock gating is
≤ 0.1 mW ≈ 0.02 % of playback power; from F.020004-17 the break-even against a reload is 0.05 s (SYSRAM copy) or 15-40 s
(storage). Hence: gate clocks when core B is idle for more than a few ms; power off on stop/pause beyond ~1 min, before soft
standby, and when correctness wants a clean core B. The decision is about RAM (is a copy kept?) and correctness; it is taken in
C4.02.08 PD_HIGH policy.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020004-1 | A mailbox or PD_HIGH access works only with PD_HIGH on and `hclk_cal_core` running; outside that window a read returns 0 and a store is lost without any fault (REC:T35, domain off), or, with the domain on and `hclk_cal_core` gated (the state of REC:M3's hanging images, not tested by T35), the access may stall until the watchdog: possible, open [U]. A missing power or clock never shows up as a fault (zeros, or a possible stall in the clock-gated case), so a power-up is proven only by reading back a known non-zero value. `PMU_PWRDN_CON` has no write mask, so only one writer (core A) can keep that state known | F.020004-10, -11, -13, -15; D1 | RAM ≈ 1 B (state flag) · code ≈ 8 B per access path · cycles 2-3 per access (one load + compare) · battery 0 [D] | silent zeros / lost stores (decoder state, mailbox commands); a stall and WDT reset in the clock-gated case [U] | SETTLED (forced by F.020004-11, -13; measured) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; C1.01.08 Mailbox: the doorbell between the cores |
| R.020004-2 | PD_HIGH has no bus-idle handshake and the PMU clamps without waiting: a switch is safe only after every master into the domain has stopped and cannot restart (core B parked before the DMA stop, since core B can re-arm DMA), with the guard flag set and every poll bounded (D2 a-f) | D1, D2 | RAM 0 · code ≈ 60-120 B (the sequence) · cycles: bounded DMA-stop wait + 1.4 µs down / 5.0 µs up + ≈ 1 µs clock settle per switch · battery 0 [D] | stall mid-switch | WORKING (C-34; the order in C3.06.09) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) |
| R.020004-3 | Powering PD_HIGH off saves only its leakage over clock gating (≤ 0.1 mW, ≈ 0.02 % of playback power) and loses every HIGHRAM byte; the break-even against a reload is ≈ 0.05 s from a SYSRAM copy and 15-40 s from storage (D3). Any power-off decision must pay for the reload; clock gating keeps the contents | D3; F.020004-16, -17 | RAM 0 · code 0 · cycles 0 · battery 0 (a fact for the decision; the decision's cost is priced in C4.02.08) | reload costs, no gain | SETTLED (forced by F.020004-5, -16, -17); the decision WORKING in C4.02.08 | C4.02.08 PD_HIGH policy |
| R.020004-4 | HIGHRAM loses every bank when PD_HIGH goes off (all 12 lost within 10 ms): state that must outlive a core-B stop or be read for diagnosis (locks, records, control-block mirror, LLIs of a running stream) cannot live there | F.020004-5 | RAM: those structures (≈ a few hundred B) move to SYSRAM · code 0 · cycles: core B pays a crossing (6-15 cycles) per access to them · battery 0 [D] | lost state or a hang after core B stops | SETTLED (forced by F.020004-5); placement WORKING | C2.00.02 Bank roles (BM-1); C2.01.01 The placement table: every region's bank, role and owner |
| R.020004-5 | PMU-SRAM is the only RAM that survives VD_LOGIC off (and it survives the watchdog, [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md)): a record meant to outlive any reset can only live there | F.020004-18 | RAM: the records' bytes out of the 64 KiB PMU-SRAM · code 0 · cycles 0 extra (same single-cycle RAM at T-144) · battery 0 [D] | records lost | SETTLED (forced by F.020004-18) | C2.01.04 PMU-SRAM: one allocation; [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md); C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM |
| R.020004-6 | The ROM and the loader leave PD_HIGH on (found on at image entry) and may leave any domain, gate or PLL away from its reset value: no reset default can be assumed at image entry; each state must be read or set explicitly | F.020004-14 | RAM 0 · code ≈ 4-8 B per register read back · cycles ≈ 2 pclk per read, once at start · battery 0 [D] | wrong assumptions after ROM/loader | SETTLED (forced by F.020004-14) | [B3.02.02 First set-up of the power domains: PD_HIGH defined off, PD_LOGIC and PD_PMU untouched](../../startup/04-first-set-up/02-power-domains.md); [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020004-1 | PD_HIGH found on at entry | treat as unknown: run the off or on order explicitly | — |
| E.020004-2 | Power-off request while DMAC2 or core B is mid-transfer | never issued before D2 (a)-(b) hold | — |
| E.020004-3 | Mailbox access with PD_HIGH off | guarded by R.020004-1; unguarded: reads 0, writes lost, no fault (REC:T35, one run) | T.02.284-W (home [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md)) |
| E.020004-4 | Load from HIGHRAM with PD_HIGH off | returns 0 without a fault (REC:T35, one run; the old expectation of a stall is refuted for PD_HIGH off only); silent, so it must be guarded | T.02.186-W (home [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) |
| E.020004-5 | Deep-idle playback (PD_HIGH off between decode bursts) | PCM ring must be in SYSRAM0 or PMU-SRAM, not HIGHRAM1 | — |
| E.020004-6 | Fault handler runs while PD_HIGH is off | must not touch PD_HIGH addresses unless the "on" flag is set | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020004-1 | Gate PD_HIGH clocks (hclk_cal_core, hclk_high*, hclk_hifi, HIGHRAM bank gates) whenever core B idles | battery 0.3-2 mW at core-B 100 MHz (less at T-144's 72/36 MHz points [D]) | RAM 0 · code ≈ 8-16 B · cycles ≈ 2 pclk per masked CRU write per transition · battery 0 | medium [D] | R.020004-1 guard | pending in C4.02.08 PD_HIGH policy |
| O.020004-2 | Deep idle: decode a long stretch into a SYSRAM0/PMU-SRAM ring (64 KiB = 186 ms at 44.1 kHz), PD_HIGH off, PLL off, WFI until the refill mark; restart components: 5 µs power-up + dispatcher/module load + 36-84 µs to READY (F.020004-7; reconciled per clock in C3.06.12) | battery: bounded by leakage + clock savings; to be measured | RAM 64 KiB ring outside HIGHRAM · code [U] · cycles: core B re-load per burst + crossing cost for core B writes (88,200 words/s at 44.1 kHz stereo × 5.8-8.7 cycles per crossing store = 0.5-0.8 % of core B at 100 MHz; 2.2-3.3 % at 192 kHz) · battery [U] T14 | low until measured | E.020004-5; the T14 deep-idle result (row G1) | pending in C4.02.08 PD_HIGH policy |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020004-1 | HIGHRAM contents (codec code, PCM ring, decoder state) | PD_HIGH powered off | state = lost by definition | reload from image / restart track | R.020004-4; explicit reload after every power-up |
| C.020004-2 | data read from or written to PD_HIGH (silent zeros, lost stores); system liveness only in the clock-gated case [U] | access into PD_HIGH while off or clock-gated | none for the silent case (read-back of a known value); WDT reset + step mark for a stall | restart the operation / reboot | R.020004-1 |
| C.020004-3 | a DMA transfer | DMAC1 channel still reading HIGHRAM1 when the domain goes down | zeros streamed (silence or clicks), no fault [D from REC:T35] | reset DMAC | D2 (a) |

## 8. Protection and security
PMU_PWRDN_CON is reachable by any native code on either core (no mask, no privilege check): one stray store powers core B's world
off (class B, [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md)). Defence: single owner on core A, idle audit of PMU_PWRDN_CON against its shadow ([A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) §5).
Residual: detection, not prevention.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| HIGHRAM access with PD_HIGH off | T.02.186-W (home [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) | answered in one run by REC:T35: reads 0, stores lost, no fault, no reset | a stall or a bus fault on a repeat | whether an unguarded access is silent (now: yes, one run) |
| Mailbox and HIGHRAM access with PD_HIGH **on**, hclk_cal_core gated (the case REC:T35 did not cover; REC:M3's hanging images were in it: a possible stall, open; also T.A2.111-W and T.B3.020-D) | T.02.284-W (home [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md)) | WDT reset, counter +1 (as in REC:M3 run 2) | returns 0 / no reset in 10 s (then no access on this chip is known to stall) | whether mailbox access without the guard is fatal |
| SYNTH/IMDCT36 readable with PD_HIGH off | T ids in [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md), [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) | a value | stall | PD_LOGIC membership |
| Can the AP30 board cut VD_LOGIC? | board trace (A3.00 board documents) | no | a regulator enable on PMU_ST2/ST3 | whether true sleep exists ([A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md)) |



## 10. Cross-links
- Up: [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](../../physics/01-cmos-and-logic/02-leakage-and-temperature.md) (leakage), [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md).
- Down: [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH register sequence), C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core-B power use), C4.05.01 State machine (power states), C2.00.02 Bank roles (BM-1) (bank roles).
- Sideways: [A2.00.05 Clock domains, by consumer](05-clock-domains.md) (clocks), [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) (reset survival), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) (mailbox power), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) (sleep flow).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, stock-V1.7.8, DS-RKNanoD-1.8, REC:M3b, REC:T35, munix@8e4d7b4, NOTES:hardware, REC:T22 2027-01-01.
