# A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power

> A2.04.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

The RKNanoD has **one** PLL (the APLL, "ARM PLL" in the register names) fed by the 24 MHz crystal; every fast clock of both cores,
the buses and the "PLL"-select peripherals comes from it through the mode mux ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)). It is an integer/fractional PLL with
f_out = 24 MHz · FBDIV / (REFDIV · POSTDIV1 · POSTDIV2), VCO 400-1600 MHz, reference after REFDIV 1-40 MHz. Changing a post-divider
in normal mode can emit a pulse as short as one or two VCO periods, and power-down / VCO-off bits force the output low, so **factors are
changed only in slow mode** (the TRM requires it). Lock: at most 1,500 reference cycles = **375 µs** at stock's REFDIV 6; measured 82 µs.
There is no lock-loss indication. Stock and MUNIX use VCO 400 MHz (the floor, lowest power) for 200 MHz. Facts SETTLED ([V] TRM, DS, [M]
M4D); the regime choice is T-144 (C-3 closed).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020402-1 | One PLL, one 24 MHz crystal input; the PLL "can be set to slow mode or deep slow mode"; "when power on or changing PLL setting, we must force PLL into slow mode to ensure output stable clock" | [V] | TRM-RKNanoD-1.0 ch3.5 |
| F.020402-2 | Physically an analog loop: phase-frequency detector, charge pump, loop filter, VCO, feedback divider; post-dividers bring the VCO down | [V] [S] | TRM-RKNanoD-1.0 ch3.6 fig. 3-6 |
| F.020402-3 | Integer mode (DSMPD = 1): FOUTVCO = FREF/REFDIV·FBDIV; FOUTPOSTDIV = FOUTVCO/POSTDIV1/POSTDIV2. Fractional mode (DSMPD = 0): FOUTVCO = FREF/REFDIV·(FBDIV + FRAC/2^24) | [V] | TRM-RKNanoD-1.0 ch3.6, ch3.10 A |
| F.020402-4 | Ranges (ch3.10 B): FREF 1-800 MHz integer, 10-800 MHz fractional; FREF/REFDIV 1-40 MHz; FOUTVCO 400 MHz-1.6 GHz (printed "400NHz", a typo); FOUTPOSTDIV 8 MHz-1.6 GHz; FBDIV 16-1600 integer, 19-160 fractional | [V] | TRM-RKNanoD-1.0 ch3.10 B |
| F.020402-5 | Valid FBDIV (ch3.10 C): integer 12, 13, 14, 16-4095 (practically ≤ 1600 = FVCOMAX/FREFMIN); fractional 19-4091 (practically ≤ 160). So 15 is never valid, and 12-14 are valid in C but below B's 16 | [V] both | TRM-RKNanoD-1.0 ch3.10 C vs B |
| F.020402-6 | Datasheet table 3-5: Fin 1 (integer) / 10 (fractional) to 800 MHz; Fref 1-40 MHz; Fvco 400-1600 MHz; Fout 1-1600 MHz (TRM says 8 MHz minimum) | [V] | — |
| F.020402-7 | Glitches (ch3.6): switching into or out of BYPASS may glitch FOUTPOSTDIV; changing POSTDIV1/2 may cause a short pulse "as little as one VCO period"; asserting PD or FOUTPOSTDIVPD may glitch FOUTPOSTDIV. Ch3.10 C says the minimum pulse is "twice the period of the VCO" and that glitches cannot occur on the other outputs | [V] both | — |
| F.020402-8 | PD puts the PLL in its lowest-power mode: all analog circuits off, FREF ignored, FOUTPOSTDIV and FOUTVCO **forced low** | [V] | TRM-RKNanoD-1.0 ch3.10 C |
| F.020402-9 | BYPASS passes FREF to FOUTPOSTDIV while the PLL keeps running; not recommended in regular operation (glitch); FOUTPOSTDIVPD should be low in bypass | [V] | TRM-RKNanoD-1.0 ch3.10 C |
| F.020402-10 | "For lowest power operation, the minimum VCO and FREF frequencies should be used. For minimum jitter operation, the highest VCO and FREF"; "supply rejection will be worse at the low end of the VCO range" | [V] | TRM-RKNanoD-1.0 ch3.10 C |
| F.020402-11 | Lock: APLL_CON1[10] is high when both the analog lock and a lock counter are high; counter initial value "CRU_GLB_CNT_TH[31:16]" (contradicted by the register table, [A2.04.01 CRU registers and write-mask semantics](01-registers.md) F.020401-31); "The max lock time is 1500 REF_CLK" | [V] | TRM-RKNanoD-1.0 ch3.10.1 |
| F.020402-12 | Three lock phases: (1) control-voltage slewing; (2) small-signal phase acquisition, duration ≈ 1/bandwidth, bandwidth ≈ FREF/REFDIV/20 (integer) or /40 (fractional); (3) digital count: 256 FREF/REFDIV cycles after the last cycle slip, = 256·REFDIV/FREF, "frequently the dominant factor" | [V] | TRM-RKNanoD-1.0 ch3.10.1 |
| F.020402-13 | Datasheet: lock time 41.7 µs typ, 62.5 µs max at FREF = 24 MHz, REFDIV = 1; note ②: "1000 cycles of input clocks in typ, 1500 cycles of input clocks in max" | [V] | DS-RKNanoD-1.8 table 3-5 and note ② |
| F.020402-14 | Power-on: the PLL reset `pllrstn` is held high > 1 µs; the PLL locks (≤ 1500 PLL REFCLK cycles); the system then waits ~138 µs and releases `chiprstn`; then 512 cycles (21.3 µs) until `rstn_pre` (IP reset). Fig. 3-5 says the IP reset counter waits 256 cycles | [V] both | TRM-RKNanoD-1.0 fig. 3-7 / ch3.8 vs fig. 3-5 |
| F.020402-15 | **Measured lock: 82 µs** (device print `LOCK 0082US`) = 328 Fref cycles at Fref 4 MHz (REFDIV 6) | [M] | REC:M4D |
| F.020402-16 | An earlier note gave "≈ 14 µs at 24 MHz" for the same 328 cycles (the right count at the wrong reference: 328 cycles at Fref 24 MHz is the estimate for REFDIV 1, not a measurement) and "≈ 73 µs at refdiv 1" as the TRM worst case (the datasheet gives 62.5 µs); corrected in R1.05.01 | [D] | NOTES:hardware (correction) · DS-RKNanoD-1.8 table 3-5 |
| F.020402-17 | Stock 200 MHz: REFDIV 6, FBDIV 100, POSTDIV1 1, POSTDIV2 2, DSMPD 1 → Fref 4 MHz, VCO **400 MHz** (the floor), 200 MHz out; written as APLL_CON0 = 0xFFFF_1064, APLL_CON1 = 0x11FF_1086 | [V] | stock-V1.7.8 |
| F.020402-18 | MUNIX uses the same factors (`first.c`, `system.c`: refdiv 6, fbdiv 100, postdiv 1 × 2) | [V] | munix@8e4d7b4 (code) |
| F.020402-19 | The loader hands over with core A at 48 MHz from the PLL | [M] | REC:T0 |
| F.020402-20 | APLL_CON1 bit 15 `rstmode` (TRM: PLL reset select, 0 internal, 1 software reset; on the sibling Linux PLL a power-down source select): stock and MUNIX set it before PD and never clear it; its effect is unknown | [V] [U] effect | — |
| F.020402-21 | No PLL-lock interrupt, no clock monitor, no "lost lock" event: a PLL that loses lock while running is invisible to software | [V] absence | TRM-RKNanoD-1.0 ch3 |
| F.020402-22 | PLL supplies: VDD_PLL (1.08-1.2-1.32 V) and VCC_PLL "PLL analog power" (1.35-3.3-3.63 V) | [V] | DS-RKNanoD-1.8 recommended operating conditions |
| F.020402-23 | PLL power: VDDHV 1 mA typ / 1.2 mA max at Fvco = 1000 MHz, 3.3 V, 25 °C, **scaling as (Fvco/1 GHz)^1.5** (note ③); VDD 3 typ / 4 max µW/MHz; power-down 10 µA | [V] | DS-RKNanoD-1.8 table 3-5 and note ③ |
| F.020402-24 | Reset values APLL_CON0 0x4064, CON1 0x1042 decode to POSTDIV1 4, FBDIV 100, DSMPD 1, POSTDIV2 1, REFDIV 2: VCO 1200 MHz, output 300 MHz; MODE_CON resets to slow mode, so the chip starts on the crystal regardless | [D] [V] | TRM-RKNanoD-1.0 ch3.7 (derived here from the reset values) |
| F.020402-25 | The audio clock does not use this PLL: I2S1 takes the ACODEC PLL (MODE_CON bit 5, CLKSEL3 bit 15); stock keeps I2S running through APLL changes | [V] [M] | TRM-RKNanoD-1.0 CRU_MODE_CON · stock-V1.7.8 · REC:T14 |
| F.020402-26 | Published maximum clocks disagree (150/300 MHz at launch; 250/500; "up to 400 MHz"); no clock-vs-voltage table exists; stock runs at most 200 MHz (core A) / 450 MHz (core B) | [S] [V] [M] | TRM-RKNanoD-1.0 (absence: searched, not found) · munix@8e4d7b4 (code) |
| F.020402-27 | The VCO maximum depends on the analog supply VDDHV (fig. 3-6): 1.5 V → 800 MHz, 1.8 V → 1.2 GHz, 2.5 / 3.3 V → 1.6 GHz. The same figure prints a third feedback-divider range, ÷16-2400 integer and ÷19-240 fractional, beside ch3.10 B (16-1600 / 19-160) and C (12, 13, 14, 16-4095 / 19-4091): TRM conflict; the intersection 16-1600 satisfies all three | [V] both | TRM-RKNanoD-1.0 fig. 3-6 (p. 24) vs ch3.10 B/C |
| F.020402-28 | The datasheet states its PLL figures "@3.3V/1.2V" (lock), power "@3.3V, 25 °C" and power-down "PD=HIGH, @27 °C": every lock and power figure of F.020402-13, -23 holds at a 3.3 V analog supply | [V prelim] | DS-RKNanoD-1.8 table 3-5 and notes |
| F.020402-29 | The voltage of VCC_PLL (allowed 1.35-3.63 V, F.020402-22) on the AP30 board is not known | [U] | — |



## 3. Derivation
**3.1 Output and constraints.** f_out = 24 MHz · FBDIV / (REFDIV · POSTDIV1 · POSTDIV2) with 400 ≤ 24·FBDIV/REFDIV ≤ 1600 MHz and
1 ≤ 24/REFDIV ≤ 40 MHz (F.020402-3, -4). Stock: 24 · 100 / (6 · 1 · 2) = 200 MHz, VCO 400 MHz. An equal-output alternative VCO 800 / 4
(REFDIV 3, FBDIV 100, POSTDIV 2·2) costs more VCO power for nothing (3.4) [D].

**3.2 Lock bound.** Phase 3 alone = 256·REFDIV/24 MHz = **64 µs** at REFDIV 6, 10.7 µs at REFDIV 1 (F.020402-12). The stated maximum
"1500 REF_CLK" reads as 62.5 µs if REF_CLK = 24 MHz, **375 µs** if REF_CLK = FREF/REFDIV = 4 MHz (ambiguous). The
measured 82 µs at REFDIV 6 (F.020402-15) **exceeds 62.5 µs**, so the 24-MHz reading cannot be a bound at REFDIV 6 [D, new here]; the
Fref reading (375 µs) covers it with 4.6× margin. The datasheet's *typical* 1000 cycles fits neither reading cleanly (41.7 µs at 24 MHz is
below the measurement; 250 µs at 4 MHz is far above it); the measurement agrees with "phase 3 (64 µs) + ~18 µs of phases 1-2". Phase-2
bandwidth ≈ 24/6/20 = 200 kHz → ~5 µs small-signal lock [D]. **So every lock wait allows ≥ 375 µs plus margin at REFDIV 6**
(62.5 µs at REFDIV 1, 187.5 µs at REFDIV 3) and then gives up (R.020402-3); MUNIX's 5 ms timeout is safe, stock's 240,000-poll loop with
interrupts off and no timeout handling is unbounded if the PLL never locks [V stock-V1.7.8]. Test T.02.156-W decides which
REF_CLK the bound means. Breaks if: lock from power-down at low VDD takes longer than 1500 Fref cycles (out of specification).

**3.3 Glitches.** A POSTDIV change in normal mode can emit a pulse of one (ch3.6) or two (ch3.10 C) VCO periods: 2.5 or 5 ns at a
400 MHz VCO (F.020402-7). Core A, the SRAM and every PLL_MUX_CLK peripheral would see a clock edge far shorter than their minimum
period → mis-latched state (class G, [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)). Asserting PD / FOUTPOSTDIVPD in normal mode forces PLL_MUX_CLK low → core A stops
(class C). Slow mode moves every consumer to the crystal through the glitch-free mode mux (MODE_CON[0], [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)) before any of these
fields change, so neither hazard reaches a consumer [D from F.020402-1, -7, -8].

**3.4 Power versus VCO.** From F.020402-23: analog I = 1 mA·(Fvco/1 GHz)^1.5 at 3.3 V; digital P = 3 µW/MHz · Fvco.

> Two models of PLL power at VCO 400 MHz disagree: (a) with the datasheet's note ③ exponent: analog 1 mA·0.4^1.5 = 0.25 mA → 0.83 mW,
>   digital 1.2 mW, **≈ 2.0 mW**; (b) a linear VDD part 1.2-1.6 mW plus a half-constant / half-proportional VDDHV model 2.0-3.3 mW,
>   **3.2-4.9 mW**. This document works with (a) because note ③ is primary; (b) stays as an upper bound if the exponent does not hold at
>   400 MHz. Both assume the analog supply at 3.3 V (F.020402-29). Ends with: the PLL-off step measured with a USB power meter
>   (A4.01.03 measured state power; T.A2.909-W measures the 432 → 576 MHz delta).

Under (a): VCO 400 MHz ≈ 2.0 mW, 432 MHz ≈ 2.2 mW, 600 MHz ≈ 3.3 mW, 800 MHz ≈ 4.8 mW (analog 0.71 mA, +1.5 mW analog over 400 MHz),
power-down 0.03 mW [D]. Running the system from the crystal with the PLL off saves ≈ 2 mW ≈ 0.5 mA at the battery ≈ 0.5 % of a 115 mA
playback current (policy in C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches). The TRM also asks for the minimum **FREF** for lowest power (F.020402-10): REFDIV
3 (Fref 8 MHz, FBDIV 50, same 400 MHz VCO) halves the lock bound to 187.5 µs (an input says "at no power cost"; by the TRM there is some
cost, size unknown [D]; A2.04.09 D3 gives the lock bound for every VCO).

**3.5 VCO floor margin.** 400 MHz is inside the guaranteed range but at its edge; the datasheet gives no jitter or margin figure there and
supply rejection is worst there (F.020402-10) [V absence]. No evidence of misbehaviour [M M4D, stock in the field]; core clocks tolerate
jitter (only setup margins), audio does not use this PLL (F.020402-25), so the floor is the power-optimal choice; keep the 1.2 V rail
clean. Recorded as a margin question; no test proposed.

**3.6 Factors for the C-3 options** (C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back and R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it). Both cores take PLL_MUX_CLK
divided by 1-8 (CLKSEL0, [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)), so one PLL output serves both: core A = f_pll/(n+1), core B = f_pll/(m+1).
- 200 MHz (today): VCO 400, POSTDIV 1·2, lock ≤ 375 µs, ≈ 2.0 mW.
- 150 MHz core A with core B at 300 MHz (response cycle on core B only): VCO 600 (REFDIV 4, FBDIV 100, Fref 6 MHz), POSTDIV 1·2 →
  PLL_MUX 300 MHz, core A ÷2 = 150, core B ÷1 = 300; lock ≤ 250 µs; ≈ 3.3 mW.
- 150 MHz both: VCO 600, POSTDIV 2·2 → 150; or VCO 450 (REFDIV 4, Fref 6 MHz, FBDIV 75) / 3 → 150, lock ≤ 250 µs, ≈ 2.35 mW (REFDIV 8 / Fref 3 MHz also works but doubles the bound to 500 µs).
- 144 MHz: VCO 432 (REFDIV 1, FBDIV 18, Fref 24 MHz), POSTDIV 3·1 → 144 for both cores, lock ≤ 62.5 µs, ≈ 2.2 mW; or VCO 576
  (REFDIV 1, FBDIV 24), POSTDIV 2·1 → PLL_MUX 288 MHz, core A ÷2 = 144, core B ÷1 = 288 with its response cycle, ≈ 3.2 mW.
The power differences (≤ 1.3 mW) are inside the estimate that clock policy moves the battery by ≤ 2-7 %; the case is speed (a note to the core-clock decision).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020402-1 | PLL factors (FBDIV, REFDIV, POSTDIV1/2, DSMPD, FRAC) and the PD / FOUTPOSTDIVPD / FOUTVCOPD bits may change only while MODE_CON[0] = slow: in normal mode a post-divider change can emit a pulse of 1-2 VCO periods and PD forces the output low (core A stops) | F.020402-1, -7, -8; § 3.3 | RAM 0 · code ≈ 12 B (slow-mode enter/leave around the writes) · ≈ 4 APB writes + the lock wait per change (≤ 1,500/Fref) · battery 0 [D] | glitch (class G) or output forced low (class C, no watchdog rescue) | SETTLED (forced by F.020402-1, -7, -8) | B5.01.01 door op 1 clock regime (performer) |
| R.020402-2 | BYPASS (APLL_CON0 bit 15) glitches the output on entry and exit and is "not recommended in regular operation": it is not a usable way to move the cores to the crystal (slow mode is) | F.020402-9 | 0 [D] | glitch on entry and exit | SETTLED (forced by F.020402-9) | B5.01.01 (never used) |
| R.020402-3 | A lock wait has a known bound only in Fref cycles (≤ 1,500 Fref cycles: 62.5 µs at REFDIV 1, 187.5 µs at 3, 375 µs at 6; measured 82 µs at 6) and there is no lock-loss event: a wait without a timer bound can hang forever, and normal mode without lock runs the chip on an unknown clock | § 3.2; F.020402-11, -15, -21 | RAM 0 · code ≈ 30 B (timer-bounded poll) · ≈ 62.5-375 µs worst case per lock depending on REFDIV · battery 0 [D] | a PLL that never locks freezes boot (stock) or runs the chip on a wrong clock | SETTLED (forced by F.020402-11, -15, -21) | B5.01.01 (bounded lock wait, refusal on timeout); C4.01.07 switch costs |
| R.020402-4 | A factor set outside ch3.10 B/C and fig. 3-6 (VCO 400-1600 MHz, and ≤ 800 MHz while the analog supply voltage is unknown; Fref 1-40 MHz; FBDIV 16-1600; FOUTPOSTDIV ≥ 8 MHz) is outside the characterised range: the PLL may never lock or lock to a wrong frequency, and the lock bit may still rise [U] | F.020402-4, -5 | RAM 0 · device check ≈ 10 cycles per table use · builder check ≈ 20 lines [D] | PLL never locks or locks to a wrong frequency; the lock bit may still rise [U] | SETTLED (forced by F.020402-4, -5, -27) | C13 builder (table validation, C13.09); B5.01.01 (device check of the chosen row) |
| R.020402-5 | APLL_CON2 has no write mask: every store replaces frac and the PD bits, so it tolerates one writer only, inside the slow-mode sequence, with every field set deliberately | [A2.04.01 CRU registers and write-mask semantics](01-registers.md) F.020401-10 | 0 (whole-word store by one owner) [D] | any stray whole-word store changes every field and can kill the clock (class C) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | SETTLED (forced by F.020401-10) | B5.00.03 register-ownership table (door op 1 owns APLL_CON2) |
| R.020402-6 | The SRAMs are rated "about 150 MHz" single-cycle and "about 300 MHz" with the response bit, with no corner or margin printed; lock loss and glitches are invisible, so a core clock at the bound has no known margin | F.020402-21; [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | the speed given up: at a 150 MHz bound with 10 % margin the top single-cycle clock is ≈ 135-144 MHz (T-144 = 4 % below) [D]; until T.A2.901-W measures the real margin | silent SRAM corruption at the top of the range (class G) | WORKING (the 10 % figure is a margin choice until T.A2.901-W) | C4.01.02 core clock regime (T-144 = 4 % below 150 until T.A2.901-W); B5.01.01 |

E-VCO (lowest VCO that serves, never a higher one for jitter), E-XTAL (PLL-off playback) and E-150 are clock-policy rules; their home is
C4.01.04 System PLL VCO, C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches and C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back; this document gives their facts (F.020402-10, -23, § 3.4).



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020402-1 | PLL fails to lock (supply droop at low battery or cold, VCO out of range, damaged part) | stay in slow mode, report, run degraded at 24 MHz; keep audio (independent ACODEC PLL); an MP3 decode that then misses its deadline is reported, never an unreported underrun | T.02.156-W |
| E.020402-2 | PLL loses lock while running (supply glitch) | no indication exists; only margin (R.020402-6) protects | - |
| E.020402-3 | Loader hands over with an unknown or odd PLL state (48 MHz seen, F.020402-19; SYSRESETREQ from an image that left anything) | first clock set-up: slow mode, power the PLL down, program, lock with timeout | - |
| E.020402-4 | A table row with Fref < 1 MHz or VCO outside 400-1600 MHz | rejected at build time (R.020402-4) | - |
| E.020402-5 | Invalid FBDIV (15; or 12-14 against ch3.10 B) | rejected at build time; 12-14 avoided because the two TRM lists disagree | - |
| E.020402-6 | `rstmode` left at 1 (stock and MUNIX) | keep the measured-good value until T.02.158-W | T.02.158-W |
| E.020402-7 | Lock bit rises although the factors are out of range | not excluded [U]; the build-time check is the only defence | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020402-1 | VCO at its 400 MHz floor | lowest PLL power (≈ 2.0 mW vs ≈ 4.8 mW at 800 MHz, § 3.4) | worse supply rejection; keep the rail clean | high (done) | none | adopted by C4.01.04 system PLL VCO as "the lowest VCO for the chosen table" (432 for T-144, +0.20 mW over 400) |
| O.020402-2 | REFDIV 3, FBDIV 50 instead of REFDIV 6, FBDIV 100 | lock bound 375 → 187.5 µs: halves the wake penalty if the PLL is ever switched off in idle | higher Fref: small, unquantified power cost by the TRM's guidance | medium | only worth it with PLL-off idle (C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches) | pending in B5.01.01 (the T-200 way-back row; A2.04.09 O.A20409-1) |
| O.020402-3 | Frequency policy on dividers with a fixed PLL ([A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md)) | no re-lock (≤ 375 µs each), no glitch | discrete steps PLL/1..8 | high | none | adopted by C4.01.01 clock handler / B5.01.02 door op 2 (divider-only switching within T-144) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020402-1 | an instruction fetch, a register write in any PLL_MUX_CLK block, an SRAM read | short pulse from a POSTDIV change in normal mode | none | none (silent) | R.020402-1 |
| C.020402-2 | a bus transaction in flight | clock glitch during a frequency switch | CRC/timeout errors in the affected peripheral | retry | no bus-master activity across an APLL or divider switch except the I2S stream, whose clock is independent ([A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md)) |
| C.020402-3 | the whole clock tree | PD / FOUTPOSTDIVPD / FOUTVCOPD set in normal mode (stray store to the unmasked APLL_CON2) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** ⚠ **Can make the player unusable until reset:** with the PLL powered down the player looks dead and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player. | none | 8 s Power cut | R.020402-1, -5 |

## 8. Protection and security
K3 code (or a DMA descriptor) can stop the PLL in one store (class C), push the VCO out of range, or glitch it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: the CRU is never mapped for non-kernel code ([A2.04.01 CRU registers and write-mask semantics](01-registers.md) R.020401-4, [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)).
Clock glitching from outside needs access to the crystal Y1's pads
(K7, open case); there is no on-chip clock monitor to detect it [V TRM absence] (**hardware**: no software can fix it). Cost: none beyond confinement.

> ⚠ **Can make the player unusable until reset:** a stopped PLL (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| PLL lock time and which "REF_CLK" the 1,500-cycle bound means | T.02.156-W | lock time measured with the 24 MHz timer at REFDIV 1, 2, 6 is phase-3 dominated: ~11, 21, 64 µs plus a few to ~20 µs (82 µs already seen at REFDIV 6) | grows with REFDIV well beyond 256·REFDIV/24 MHz + 20 µs (then 1500 Fref cycles is the working bound) | the lock timeout and O.020402-2 |
| Effect of APLL `rstmode` bit 15 | T.02.158-W | T.02.156-W run with rstmode 0 vs 1: no difference in lock or output | lock only with one setting (document the required value) | E.020402-6 |
| Lock time vs Fref across REFDIV 1, 2, 3, 6 (the same question, as A2.04.09 Q3) | T.02.156-W | 328 Fref cycles ± 20 % | not proportional to 1/Fref | A2.04.09 D3 estimate row |
| VCC_PLL voltage on the board (the VCO maximum and the power figures depend on it) | board supply facts (A3.00; inspection) | 3.3 V | 1.5-1.8 V | R.020402-4 bound |
| Is core A faster at 144/150 MHz without the response cycle than at 200 MHz with it? | owned by [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) / C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back | 17 % (144 MHz) to 22 % (150 MHz) faster on a typical mix | 200 MHz wins on the real workload | C-3 / the core-clock decision |



## 10. Cross-links
- Up: [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](../../physics/03-clocks-and-oscillators/02-plls.md) (PLL physics), [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) (crystal oscillators), [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../../physics/01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) (timing limits), [A2.04.01 CRU registers and write-mask semantics](01-registers.md) (register map).
- Down: [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md) (change procedure), [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md) (class C/G fields), C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back, C4.01.04 System PLL VCO, C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches (clock policy, VCO, PLL-off
  playback), C10.02.01 PLL loss of lock (PLL loss of lock), C10.02.02 Clock death (clock death).
- Sideways: [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) (ACODEC audio PLL), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response cycles), [A3.00.05 Power tree](../../board/00-board/05-power-tree.md) (power tree: PLL supplies), R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it,
  R1.05.01 Fact-level corrections.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, DS-RKNanoD-1.8, REC:M4D, stock-V1.7.8, munix@8e4d7b4, REC:T0.
