# A2.01.14 Core B: how the second core differs

> A2.01.14 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** in what ways is core B not simply a copy of core A? **Answer:** core B is the same Cortex-M3 r2p0 (CPUID, no MPU, ICTR 7:
measured) with its **own** private NVIC, SCB, SysTick and debug units that core A cannot reach. Its map differs only at address 0: core B
sees **HIGHRAM0 aliased at 0** (its reset vector table) where core A sees the boot ROM, so a core-B pointer into 0-0x1FFFF must be translated
before core A or a DMA uses it. It lives in PD_HIGH with HIGHRAM0/1, HIFIACC and DMAC2 (its SCS state dies with the domain), is held in reset
after power-on (CRU `cal_core`), runs on its own clock divider (PLL or the USB PHY's 480 MHz), reaches PD_LOGIC through an async bridge
(SYSRAM0 5.8-10.4 cycles per access depending on its clock, APB ≈ 12), and sees only some interrupt lines (6, 11, 12, 19, 20 measured; 1, 7, 40 implied by stock). Core B can write every
byte and every peripheral, including the CRU that resets core A; core A can only stop it. **Status: SETTLED** for [M]/[V]; line reach,
DWT/FPB and priority bits open (T.02.056, T.02.053, T.02.054, T.02.055).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020114-1 | Core B ("calculation core", TRM cal_core / core 1 / "MPU core" in the mailbox text) is a Cortex-M3 r2p0: CPUID 0x412FC230, MPU_TYPE.DREGION 0 (no MPU), ICTR 7; UsageFault works (core B reported exception 6) | [M] | REC:M3 |
| F.020114-2 | Core B has its own NVIC, SysTick and SCB with the same exception model; its SCS is private: core A cannot program or inspect it (and vice versa) | [V] [S] | ARM-DDI0403E B3 (PPB core-local) · NOTES:specs |
| F.020114-3 | Core B's map: 0x0000_0000 HIGHRAM0 alias (128 KiB), 0x0002_0000-0x00FF_FFFF reserved, 0x0100_0000 HIGHRAM0 (same cells), 0x0102_0000 HIGHRAM1, 0x0106_0000 HIFIACC, 0x0107_0000 DMAC2, 0x0108_0000 reserved, 0x0300_0000 SYSRAM0, 0x0305_0000 SYSRAM1, 0x0309_0000 PMU-SRAM ("reserved" under remap 1), peripherals at the same addresses as core A (as far as tested: TIMER, SARADC, mailbox, DMAC1 line). The only difference between the two views is address 0 (core A: boot ROM with remap 0, PMU-SRAM with remap 1). Full map: [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md) | [V] [M] | TRM-RKNanoD-1.0 fig 2-1 · REC:M3b |
| F.020114-4 | "Core 0 / core 1" RAMs in TRM ch12.1 are a naming and power split, not an access restriction: stock has core A write HIGHRAM (module load, file data) and DMA out of it, and core B read a descriptor in SYSRAM | [V] | TRM-RKNanoD-1.0 ch12.1 · stock-V1.7.8 |
| F.020114-5 | Reset and start: core B is held in reset after power-on (`cal_core_srst_sel`, CRU_SOFTRST3_CON 0x401800CC bit 2, reset value 1); after release it fetches word 0 (initial SP) and word 1 (reset handler) from its address 0 = HIGHRAM0's first words, with VTOR = 0. munix@8e4d7b4's dispatcher sets VTOR to its own link address (`coreb/exec/exec.c:1003`). Start sequence home: C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) | [V] | TRM-RKNanoD-1.0 ch3.7 · stock-V1.7.8 |
| F.020114-6 | Measured start split (five starts each): release → core B's first instruction 1.3 µs at 48 MHz, 0.4-0.8 µs at 100 MHz, 0.4-0.9 µs at 200 MHz (**no hidden hardware delay**); first instruction → READY posted 45.3 / 21.5-22.0 / 17.5-18.0 µs (the dispatcher's own start: zeroing BSS, probing, ABI check); READY → core A sees it 15.5 / 6.3-6.7 / 4.9-5.4 µs | [M] | REC:T10 |
| F.020114-7 | Core B's clock: CRU_CLKSEL0 bit 15 source (0 PLL, 1 USB PHY 480 MHz), bits 14:12 divider (clk = src/(n+1)), bits 10:8 core B's SysTick-clock divider (reset 3); `hclk_cal_core` gate CRU_CLKGATE0 bit 2. Stock runs core B at per-codec levels, 100 MHz typical, up to 450 MHz; above ~150 MHz HIGHRAM needs its response cycle (GRF_INTER_CON0 bits 15:14; stock V1.7.8 sets them at ≥ 300 MHz, munix@8e4d7b4 at ≥ 150 MHz, `soc/rknanod/coreb/coreb.c:222,230`). On T-144 core B runs 36/72/144 MHz, all single-cycle. Register homes: [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | [V] [S] | TRM-RKNanoD-1.0 ch3.7 · stock-V1.7.8 · munix@8e4d7b4 · NOTES:specs |
| F.020114-8 | Core B, HIGHRAM0/1, HIFIACC and DMAC2 are in **PD_HIGH** (PMU_PWRDN_CON bit 1). HIGHRAM loses all banks across a 10 ms power-down and keeps them with only their clocks gated; PMU_PWRDN_ST reports down after 1.4 µs and up after 5 µs; PD_HIGH is powered at image entry. Core B's SCS state is lost with the domain. Home: [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) | [V] [M] | TRM-RKNanoD-1.0 ch5.2, ch12.1 · REC:M3 |
| F.020114-9 | Core B reaches PD_LOGIC (SYSRAM, APB, mailbox) through an async AHB-to-AHB bridge (`hclk_async_brg`, reset `async_brg`); measured: SYSRAM0 load 9.38-9.41 / 7.25 / 10.40 cycles, store 8.63 / 5.75 / 8.66 (core B at 48 / 100 / 200 + resp), APB load ~12 cycles, APB store 7.6-8.7; own HIGHRAM1 load 1.25 (2.25 at 200 + resp). Core A reaching HIGHRAM pays 7.8-9.4 cycles at 48 MHz and 11.8-14.5 at 200 MHz + resp the other way (T10 rows F1-F4; one table in A2.02.04) (model: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md)) | [V] [M] | TRM-RKNanoD-1.0 fig 1-1, ch3.7 · REC:T10 |
| F.020114-10 | Interrupt lines reaching core B's NVIC: **6 (DMAC1), 11, 12 (mailbox A→B flags), 19 (timer0), 20 (saradc) measured**; 1 (synth), 7 (imdct), 40 (dma2) implied by stock modules that rely on them; the mailbox lines 9-12 reach only the receiving side (core A gets the B→A flags, core B the A→B flags); the rest unknown. Stock modules register SysTick, mailbox 9-12, SYNTH IRQ 1 and IMDCT IRQ 7 (MP3 only), DMAC2 IRQ 40 (FLAC, ALAC, APE); none registers IRQ 34 (hifiacc_int): HIFIACC completion is seen through DMAC2 and polling. Full line table: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) | [M] [V] | REC:M3b · stock-V1.7.8 |
| F.020114-11 | A line enabled in both NVICs runs both handlers on one event | [D from F.020114-10] [S] | — |
| F.020114-12 | Core B reads the shared TIMER (APB, ~12 cycles at 48 and 100 MHz, row G3) | [M] | REC:T10 |
| F.020114-13 | `GRF_CPU_ID` 0x500100FC bit 0: 0 = core A, 1 = core B (one binary can branch per core). `GRF_SOC_STATUS1` 0x500100E4: core B's sleeping (0), deep sleep (1), **lockup** (2), halted (3) bits, readable by core A (untested, T.02.063). Register home: [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020114-14 | Core B's debug port (CAL-JTAG, GPIO2_12/13, iomux GRF_GPIO2B_IOMUX[11:8]) shares pins with the CS43198's I2C1C bus: core B cannot be debugged while the DAC is in use; core A cannot see a hung core B's PC except through core B's own fault handler writing shared RAM, or that debugger | [V] | TRM-RKNanoD-1.0 ch6.5 table 6-2 · stock-V1.7.8 |
| F.020114-15 | Stock core-B text output: print requests (mailbox ch3) are forwarded by core A to UART0, which V1.7.8 never initialises; core-B fault dumps go to UART1, which on the AP30 is the Bluetooth module's link | [V] | stock-V1.7.8 |
| F.020114-16 | **No isolation between the cores:** one shared map, no firewall, no TrustZone, no master-ID filter, no per-core peripheral enables. Core B can write the CRU (stock modules do), hence reset core A (SOFTRST3 bit 1), trigger a global reset (CRU_GLB_SRST_FST_VALUE = 0xFDB9), gate core A's clocks, reprogram the PLL, write GRF pin muxes and PMU power control, and program DMAC1/DMAC2 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). Core A can always stop core B (assert `cal_core`, gate `hclk_cal_core`, power PD_HIGH down) and see its lockup state: fault containment by kill switch, not protection | [V] | TRM-RKNanoD-1.0 ch2.1, ch3.4, ch3.7, ch4, ch5, ch7 · stock-V1.7.8 |
| F.020114-17 | Core B's DWT, FPB, ROM table and priority-bit count are unmeasured; a core-B DWT would compare the addresses core B issues, so it could watch core B's null window | [U] [V] → T.02.053-W, T.02.054-W, T.02.052-W, T.02.055-W | v7M C1.8 |
| F.020114-18 | Null pointers on core B: address 0 + small offsets alias HIGHRAM0's start (the vector/boot words, or a stack placed there), so a null store is a silent RAM write, not a dropped ROM store as on core A | [V] [D] | TRM-RKNanoD-1.0 fig 2-1 |
| F.020114-19 | Core B's main stack: stock V1.7.8 and munix (build map of an earlier snapshot; not re-checked at munix@8e4d7b4) keep it in HIGHRAM1 (MUNIX: above the control block, so an overflow runs into the control block silently; **MUNIX, not fixed**); the alternative is HIGHRAM0's bottom behind the two boot words (faults at 0x00FFFFFC if that address errs, untested T.02.012-D) — C-6 | [V] [U] → T.02.012-D | NOTES:specs (build map) |
| F.020114-20 | At 200 MHz with single-cycle HIGHRAM, random imprecise bus faults appeared when core A wrote HIGHRAM1 (Echo Mini study); with core B at 100 MHz and multi-cycle enabled they stopped. Threshold on the AP30 untested (home [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) | [S] | EXT-echo-mini-newfw-ETUDE |



## 3. Derivation
**3.1 Why core-B pointers need translation.** Core B sees the same HIGHRAM0 cells at 0x0000_0000 and at 0x0100_0000 (F.020114-3). Core A
and every DMA master see address 0 as the boot ROM (or PMU-SRAM under remap 1). A pointer core B forms in the low alias and hands to core A
or programs into DMAC2 therefore names the wrong memory for them; translating `p < 0x20000 → p + 0x01000000` at the boundary (or linking
core-B code and data at 0x0100_0000, as stock does for its modules) removes the ambiguity [D]. Core A still must not trust any
core-B pointer (C3.07.17 The kernel trusts no value written from the other core).

**3.2 Core-B specific consequences of the shared silicon facts** [D]:
- exception entry, faults, lockup and errata behave as on core A ([A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md),
  [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md)); a locked core B fetches one HIGHRAM0 address forever and consumes that RAM's slots;
- core B's vector table sits in HIGHRAM0 (VTOR 0 at reset = the alias; the dispatcher moves VTOR to its own table, which powers off with
  PD_HIGH: every core-B start rebuilds it);
- core B's SysTick is as clock-dependent as core A's; its time must come from TIMER ch1, the clock channel (C-32) (C3.03.01 The time base: one crystal-locked TIMER channel for both cores);
- core A's DWT cannot see core B's stores, and core A's NVIC cannot see core B's pending lines;
- with PD_HIGH off (± its clock), core A's HIGHRAM stores are lost and HIGHRAM and mailbox reads return 0, with no fault and no reset
  (REC:T35 2027-01-01, one run, 7/7 accesses returned); with PD_HIGH on and `hclk_cal_core` gated, HIGHRAM stores never completed
  and the watchdog reset the player (REC:M3 run 2; T35 did not test this case: a possible stall, open). So a powered-down core B looks
  like zeros and a powered but unclocked one may stall; neither shows up as a fault: a start is proven by reading back a known non-zero value (READY, a loaded word), not by the absence of a fault
  ([A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md));
- the hardware facts that force a stop order (C-34): (1) a core-B reset does not stop DMAC2 or any DMAC1 channel core B armed, so a
  master keeps writing after the core is gone; (2) core B can arm any DMAC1 channel, release SFC/EBC from reset and change CRU/GRF/PMU
  state (F.020114-16), so after a fault core A cannot know what it touched; (3) a core reset in the middle of a bridge access has an
  unknown outcome for that access (E.020114-10); (4) PD_HIGH off loses HIGHRAM, and an access to a powered-down target returns 0 or is
  lost (REC:T35), while an access with PD_HIGH on and its clock gated may stall (REC:M3 run 2; possible, open) [U]. Which order follows: power-off in C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag,
  kill in C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help.

**3.3 Why the reserved hole can guard a core-B stack** [D]. HIGHRAM0 starts at 0x0100_0000 right above core B's reserved range
0x0002_0000-0x00FF_FFFF. A descending stack at HIGHRAM0's bottom, after the two boot words (SP, PC) the reset needs, overwrites those words and
then faults at 0x00FF_FFFC (BusFault, STKERR during entry) — if that address errs like 0x02000000 does on core A (T.02.012-D). Cost: the first
~4 KiB of HIGHRAM0 become stack instead of code, and the loader rewrites the boot words before every start. The counter-argument (stack on
the data port) and the decision are C-6.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020114-1 | Every address that crosses from core B's view to core A or a DMA programming interface is in the 0x0100_0000 form; core-B images are linked at 0x0100_0000 so no low-alias address is ever formed except the two reset words | F.020114-3; 3.1 | RAM 0 · code ≈ 4 B per boundary translation (compare + add) or 0 when linked at 0x0100_0000 · 1-2 cycles per crossing pointer · battery 0 | DMA or core A reads the boot ROM / PMU-SRAM instead of HIGHRAM | SETTLED | C3.06.02 dispatcher (link address); C1.01.07 DMAC2 and HIFIACC (addresses programmed) |
| R.020114-2 | Core A diagnoses core B only through GRF_SOC_STATUS1, a heartbeat word and records core B's own fault handler writes to shared RAM; CAL-JTAG is never muxed in a product (it would take the DAC's I2C) | F.020114-13, -14 | RAM 4 B heartbeat + the record area (owned by C10.08.01) · code ≈ 20 B · one APB load (≈ 2 pclk) per liveness check · battery 0 | no diagnosis of a hung core B, or a dead DAC bus | SETTLED | C3.06.08 core-B liveness and kill; C10.04.04 core-B watch |
| R.020114-3 | Core-B fault output never goes to UART1 while the Bluetooth module is powered; core-B records go to shared RAM for core A to keep | F.020114-15 | RAM: the shared record area (owned by C10.08.01) · code 0 extra · 0 · battery 0 | diagnostic bytes fed into the Bluetooth chip's parser | SETTLED (derived from F.020114-15) | C11.03.09 bytes from the Bluetooth module (UART1); C10.08.01 breadcrumb record |
| R.020114-4 | The CPU handler's dispatcher sets VTOR to its own table at every start and never relies on vectors surviving a PD_HIGH power-down | F.020114-5, -8 | RAM 0 · code ≈ 8 B · one PPB store per core-B start · battery 0 | vectors from stale or zeroed RAM | SETTLED | C3.06.12 start sequence; C3.06.02 dispatcher |

Rules elsewhere resting on these facts (not restated): each line enabled in exactly one NVIC, core B keeps shared lines disabled
→ [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md); start order, polling PD_HIGH, `hclk_cal_core` before HIGHRAM/mailbox, reset of
mailbox/DMAC2/HIFIACC on restart → C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md);
HIGHRAM response cycle before raising core B's clock → [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md); kill (never waits on core B: forced reset of core B, DMAC2 and HIFIACC; stops every DMAC1 channel not owned by a live core-A driver;
re-asserts SFC/EBC reset and gate; re-scrubs CRU/GRF/PMU, C-34) → C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help; core-B stack placement (C-6) →
C2.04.03 Core B's stacks; core B's clock and parameter refresh → C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler;
core B runs only trusted code → C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention; core B time from TIMER ch1 (C-32)
→ C3.03.01 The time base: one crystal-locked TIMER channel for both cores.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020114-1 | `LDREX/STREX` across cores | both succeed | never across cores ([A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md)) | NOTES:hardware [S] (device test 2026-11-25; no kernel record) |
| E.020114-2 | core B's NVIC sees a line core A also enabled | both handlers run on one event | one owner per line | T.02.056-W |
| E.020114-3 | core A's DWT watching memory core B writes | not seen | integrity comparison, not DWT | — |
| E.020114-4 | core B reset while it holds a shared structure | structure half-updated | ownership protocol (C3.07.13 Message passing between the cores, the placement equation, the revocation proof) | — |
| E.020114-5 | core B locked up | HIGHRAM0 slots consumed by its endless fetch | core A detects (GRF bit / heartbeat) and resets core B | T.02.063-W |
| E.020114-6 | core B's vector table | at 0 = HIGHRAM0 alias, VTOR 0 at reset | R.020114-4 | — |
| E.020114-7 | PD_HIGH off while core A touches HIGHRAM, DMAC2, HIFIACC or the mailbox | HIGHRAM/mailbox: reads 0, stores lost, no fault (REC:T35, one run; DMAC2/HIFIACC registers not tested); with PD_HIGH on and `hclk_cal_core` gated a possible stall until the watchdog, open (REC:M3 run 2; not tested by T35) [U] | power/clock check first; prove power by reading back a known non-zero value | — |
| E.020114-8 | core B clocked from the USB PHY's 480 MHz | core B outside the PLL; SRAM limits still apply | response bits per RAM follow the actual core-B clock | — |
| E.020114-9 | a null store on core B | silent write into HIGHRAM0's first words (boot words or stack) | DWT null watch on core B if it has a DWT (C2.07.05 Null and low addresses on both cores) | T.02.053-W |
| E.020114-10 | core B reset in the middle of a bridge access | unknown: hang or corruption of the last word | the outcome is unknown, so no rule may assume the last word landed; the kill **never** asks core B to park and never waits on it (forced reset, C-34); only power-off parks core B first (C3.06.09) | owned by C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help |
| E.020114-11 | core B at 200 MHz without the HIGHRAM response cycle | imprecise bus faults on core A's HIGHRAM stores [S EXT-echo-mini-newfw-ETUDE] | set the cycle before raising the clock | owned by [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) |
| E.020114-12 | core B writes the CRU (reset core A, global reset, gate clocks) | the whole system is at core B's mercy (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | core B runs only trusted, built-in code | — |
| E.020114-13 | core B's SysTick after a clock change, calibrated from a stale parameter | wrong delays | [A2.01.09 SysTick: the core's 24-bit timer](09-systick.md) R.020109-4 | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020114-1 | Shared code for both cores that branches on GRF_CPU_ID where behaviour differs | one copy of common routines (at separate link addresses if placed per core) | an APB read (≈ 2 pclk: ~80 ns at pclk 25, ≈ 56 ns at pclk 36) per decision, or once at start | low | placement keeps each core's hot code in its own RAM (C3.06.07 Placement: which core a job runs on) | pending in C3.06.07 placement (shared routines per core); price: ≈ 2 pclk per decision or once at start · code saved = one copy of the common routines · battery 0 |

Core-B clock choice (zero-wait 36/72/144 on T-144 vs 200 + resp) → [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md) O.020102-3; placement of core-B code and
data (HIGHRAM0 code, HIGHRAM1 data, rings) → C3.06.07 Placement: which core a job runs on, C2.01.03 Core B's map: today's layout and the design's changes.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020114-1 | everything core B owns in HIGHRAM | PD_HIGH switched off while core B runs or while core A expects the data | core B executes garbage after power-up; core A reads garbage | reload core B | the power-down protocol stops core B first (C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag) |
| C.020114-2 | core A's data, by core B | no MPU, one shared map | ownership protocol; per-region CRC for shared control blocks | per the ownership protocol (C3.07) | C3.07.13 Message passing between the cores, the placement equation, the revocation proof |
| C.020114-3 | data read through a core-B low-alias pointer by core A/DMA | untranslated alias address | — | — | R.020114-1 |

## 8. Protection and security
Hardware gives no isolation between the cores (F.020114-16): native code on core B can read and write all memory and every peripheral,
reset core A and program both DMA controllers; an MPU that could have confined codecs on core B does not exist (F.020114-1). What core A can
rely on: it can always stop core B, see its lockup state (if T.02.063 confirms), and core B cannot touch core A's NVIC/SCS (private), so core A's
vector table and masks can be damaged by core B only through RAM, not through the SCS. Hence core B runs only trusted, built-in code and core A
validates every value it takes from core B (C3.07.17 The kernel trusts no value written from the other core,
C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Which lines reach core B's NVIC? Core B enables lines 0-40 one at a time with interrupts masked, core A raises the matching block harmlessly (TIMER, PWM, GPIO by DDR loopback, DMAC software request, UART loopback), core B reads ISPR; also core A for line 40, and lines 32/33 | T.02.056-W | core B sees at least the lines stock implies (1, 7, 40, mailbox A→B) and the measured ones (6, 19, 20) | none of the shared peripheral lines (then 6/19/20 were special wiring) | which lines core B keeps disabled; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| Core B's IRQ entry cost | T.02.083-W (in [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md)) | as core A | larger | core-B latency |
| Core B's DWT / FPB / ROM table / priority bits | T.02.053-W, T.02.054-W, T.02.052-W, T.02.055-W (in [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md), [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md)) | as core A | absent | core-B guards (C-6) |
| Core B's lockup visible to core A | T.02.063-W (in [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)) | GRF_SOC_STATUS1 bit 2 | not set | detection method |
| Do 0x00FFFFFC and 0x02FFFFFC fault? | owned by [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) | bus fault | data or hang | C-6 option (a) |



## 10. Cross-links
- **Up:** [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md),
  [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md).
- **Down:** C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help,
  C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler, C2.04.03 Core B's stacks, C2.01.03 Core B's map: today's layout and the design's changes,
  R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1.
- **Sideways:** [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md), [A2.01.09 SysTick: the core's 24-bit timer](09-systick.md), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md), [A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M3, TRM-RKNanoD-1.0, REC:M3b, stock-V1.7.8, REC:T10, EXT-echo-mini-newfw-ETUDE, ARM-DDI0403E, munix@8e4d7b4, REC:T35 2027-01-01, NOTES:hardware, NOTES:specs.
