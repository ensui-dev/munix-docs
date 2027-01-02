# A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO

> A1.03.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a PLL synthesise a clock, what sets its lock time and its power, and what do the RKNanoD's two PLLs (the
system APLL and the ACODEC audio PLL) force on the kernel?

**Answer.** A PLL locks a VCO to a divided reference through a phase-frequency detector, charge pump and loop filter; f_out =
f_ref·FBDIV/(REFDIV·POSTDIV). On this chip lock time is dominated by a digital counter of **256 reference periods after the last
cycle slip**, so it scales with REFDIV: the bound "1500 input-clock cycles" reads as 1500·REFDIV/24 MHz = **62.5 µs at REFDIV 1**
(T-144), 375 µs at REFDIV 6 (stock and munix@8e4d7b4); measured 82 µs at REFDIV 6. PLL power scales with the VCO, the analog part as
**(F_VCO/1 GHz)^1.5**: ≈ 2.0-2.6 mW at VCO 400 MHz, 2.2-2.9 mW at 432 MHz (typ-max, at 3.3 V and 25 °C); the VCO maximum itself falls
with a lower PLL analog supply (800 MHz at 1.5 V). The lowest VCO that serves is best: the system clock needs no low jitter because
audio comes from the separate ACODEC PLL, which has **no lock indicator** (open-loop ≥ 200 µs) and a usable VCO window of ~184-369
MHz. An integer-N synthesiser makes a rate exactly only if its prime factors fit the dividers: with that window, even SCLK
dividers, Q ≤ 255 and frames ≥ 48 SCLK, **176.4 kHz needs Q = 125 (f_PFD ≤ 192 kHz)**; stock's entry plays it +0.68 % sharp. A PLL losing lock is
invisible to software.
**Status:** physics SETTLED (forced by F.010302-1, -3, -4); lock model fits the measurement [D/M]; ACODEC window [EM]/[M]; the exact
176.4 kHz entry OPEN C-43 until its test passes.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010302-1 | One general-purpose PLL (APLL, "ARM PLL") in the CRU, one 24 MHz crystal; integer mode: FOUTVCO = FREF/REFDIV × FBDIV, FOUTPOSTDIV = FOUTVCO/POSTDIV1/POSTDIV2; fractional mode adds FRAC/2^24 (home: A2.04.02 plls). | [V] | RKNanoD TRM V1.0 §§ 3.5-3.6, 3.10 A |
| F.010302-2 | Ranges: FREF 1-800 MHz (integer), 10-800 MHz (fractional); FREF/REFDIV 1-40 MHz; FOUTVCO 400 MHz-1.6 GHz (printed "400NHz"); FOUTPOSTDIV 8 MHz-1.6 GHz (DS: 1-1600 MHz); valid FBDIV (integer) 12, 13, 14, 16-4095, practical ≤ 1600 (§ 3.10 B gives 16-1600); (fractional) 19-4091. TRM fig. 3-6 prints a third feedback-divider range, "÷16-2400 integer, ÷19-240 fractional" (TRM contradiction; the intersection 16-1600 is safe). The datasheet ranges hold "@3.3V/1.2V". | [V] + [V prelim] | RKNanoD TRM V1.0 § 3.10 B-C, fig. 3-6 p. 24; RKNanoD DS V1.8 t3-5 |
| F.010302-3 | Lock time 41.7 µs typ / 62.5 µs max only "@3.3V/1.2V, FREF = 24M, REFDIV = 1": "Lock Time is 1000 cycles of input clocks in typ, and 1500 cycles of input clocks in max". TRM § 3.8: "the PLL max lock time is 1500 PLL REFCLK cycles"; § 3.10.1: "1500 REF_CLK". Whether the cycles are counted before or after REFDIV is not stated; REC:M4D (F.010302-6) favours after REFDIV (Fref) [D]. | [V prelim] + [V] + [D] | RKNanoD DS V1.8 t3-5 note ②; RKNanoD TRM V1.0 §§ 3.8, 3.10.1 |
| F.010302-4 | Locking has three phases: (1) control-voltage slewing; (2) small-signal phase acquisition, duration ≈ 1/bandwidth, bandwidth ≈ FREF/REFDIV/20 (integer) or /40 (fractional); (3) digital cycle count: after the last cycle slip an internal counter waits 256 FREF/REFDIV cycles before lock goes high, "frequently the dominant factor in lock time – especially for slower reference clock signals or large reference divide settings": 256·REFDIV/FREF. Lock bit = hardware lock AND counter lock (APLL_CON1[10]); "counter initial value is CRU_GLB_CNT_TH[31:16]", but those bits are a write-only mask in the register table (TRM contradiction). | [V] | RKNanoD TRM V1.0 § 3.10.1, § 3.7 register table |
| F.010302-5 | 200 MHz setting: REFDIV 6, FBDIV 100, POSTDIV1 1, POSTDIV2 2 → Fref 4 MHz, **VCO 400 MHz** (the floor); stock V1.7.8 and munix@8e4d7b4 use it. T-144 (the v2 design, home A2.04.09 reachable operating points): REFDIV 1, FBDIV 18, POSTDIV 3·1 → Fref 24 MHz, VCO 432 MHz, 144 MHz. | [V code munix@8e4d7b4] + [AP30 stock] + [D] | munix@8e4d7b4:soc/rknanod/system/system.c:104-106, soc/rknanod/first/first.c:132; A2.04.09 |
| F.010302-6 | Measured lock: **82 µs** (`LOCK 0082US`) at REFDIV 6 = 328 Fref cycles at 4 MHz (more than 1500 cycles of 24 MHz = 62.5 µs, hence the Fref reading of F.010302-3). | [M REC:M4D 2026-11-25, core A at the 200 MHz setting, one unit, room temperature] | REC:M4D |
| F.010302-7 | PLL power: VDDHV 1 mA typ / 1.2 max at Fvco = 1000 MHz, "@3.3V, 25 °C"; note ③: "current scale as (Fvco/1GHz)^1.5"; VDD 3 typ / 4 max µW/MHz "@3.3V/1.2V, 25 °C" (the table does not say per MHz of what [U]); power-down 10 µA "PD=HIGH, @27 °C". | [V prelim] + [U] | RKNanoD DS V1.8 t3-5 note ③ |
| F.010302-8 | "For lowest power operation, the minimum VCO and FREF frequencies should be used. For minimum jitter operation, the highest VCO and FREF frequencies should be used"; "the supply rejection will be worse at the low end of the VCO range". | [V] | RKNanoD TRM V1.0 § 3.10 C |
| F.010302-9 | Glitch hazards: changing POSTDIV may give a short pulse down to one/two VCO periods; switching into/out of BYPASS may glitch; asserting PD or FOUTPOSTDIVPD may glitch; PD forces FOUTVCO/FOUTPOSTDIV low; "when power on or changing PLL setting, we must force PLL into slow mode". | [V] | RKNanoD TRM V1.0 §§ 3.5, 3.6, 3.10 C |
| F.010302-10 | Power-on: pllrstn high > 1 µs; PLL locks after release within 1500 REFCLK cycles; then "about 138 µs" until chiprstn (the chip-reset wait, not the lock time); then 512 cycles (21.3 µs) until the IP reset releases (fig. 3-5 says 256 cycles: TRM contradiction). | [V] | RKNanoD TRM V1.0 § 3.8 fig. 3-7, fig. 3-5 |
| F.010302-11 | No PLL-lock interrupt, no clock monitor, no loss-of-lock event: a PLL that loses lock is invisible to software. | [V absence] | RKNanoD TRM V1.0 ch. 3 |
| F.010302-12 | Stock V1.7.8's APLL lock wait polls up to 240,000 reads without a timeout [AP30 stock]. munix@8e4d7b4 polls CON1_LOCK with a 5 ms timeout, returns "no lock" and clears the response bits [V code]. | [AP30 stock] + [V code munix@8e4d7b4] | munix@8e4d7b4:soc/rknanod/clk/clk.c:110-119 |
| F.010302-13 | ACODEC PLL: VCO = 24 MHz × P/Q (P = POSDIV 11 bits, 1..2047; Q = PREDIV, PLLCFG3); its input is the "system clock (24 MHz for NANOD)", not the system PLL; output divider o ∈ {5,10,3,6} × {3,1,2,1} = {15, 5, 10, 30, 20, 9, 3, 6, 18, 12} [S: SDK comment]; MCLK = PLL_out/c (CRU CLKSEL3 divider + 1, stock c = 5); SCLK = MCLK/m (m even); fs = SCLK/64. TRM order: output divider off → reset + power-down → source and dividers → power up, release reset → **≥ 200 µs** → output divider on. **No lock indicator.** Stock waits 5 ms with no poll; munix@8e4d7b4 also waits 5 ms by default (a shorter wait is a device experiment). The TRM gives no f_PFD limit (home: A2.24.02 audio pll). | [V] + [S] + [U] | RKNanoD TRM V1.0 § 9.3.1, ACODEC_PLLCFG0; munix@8e4d7b4:soc/rknanod/clk/clk.c:225-228 |
| F.010302-14 | Usable ACODEC VCO window ≈ 184-369 MHz [EM, from the related Echo Mini study]; on one unit 44.1, 48, 88.2, 96, 192 kHz exact within ±15 ppm; **176.4 kHz plays at 177,606 Hz (+6837 ppm, +0.68 %)** with stock's VCO 564.48 MHz [M]. Stock VCO entries per family: 184.32 / 368.64 / 737.28 MHz (8 k), 141.12 / 282.24 / 564.48 MHz (11.025 k), 184.32 / 368.64 MHz (12 k); stock f_PFD 960 kHz (11.025/44.1/12/48/96 k entries) and 480 kHz (8/16/32 k) [AP30 stock]. | [EM] + [M REC:M7b 2026-11-30, one unit] + [AP30 stock] | REC:M7b; stock V1.7.8 rate table |
| F.010302-15 | The audio clock does not depend on the system PLL: stock keeps I2S running through system PLL changes (suspends DMAC1 channels 0-4, keeps the I2S channel 5); the munix core-clock switch pauses DMA channels and leaves the PLL untouched. | [AP30 stock] + [V code munix@8e4d7b4] | stock V1.7.8 clock-change routine; munix@8e4d7b4:soc/rknanod/coreclk/coreclk.c:14-23 |
| F.010302-16 | The VCO maximum depends on the PLL analog supply VDDHV: 1.5 V → 800 MHz, 1.8 V → 1.2 GHz, 2.5/3.3 V → 1.6 GHz; the recommended PLL analog supply is 1.35-3.63 V. The AP30's VCC_PLL voltage is [U]. | [V] + [V prelim] + [U] | RKNanoD TRM V1.0 fig. 3-6 p. 24; RKNanoD DS V1.8 t3-2; test T.01.811-C |

## 3. Derivation

### 3.1 How a PLL locks
*Statement.* The phase-frequency detector compares the divided reference f_ref/REFDIV with the fed-back f_VCO/FBDIV; the charge pump
turns the phase error into current; the loop filter integrates it into the VCO control voltage; in lock f_VCO = FBDIV·f_ref/REFDIV.
Loop bandwidth is a fraction of the comparison frequency (here ≈ f_PFD/20 integer, f_PFD/40 fractional, F.010302-4); within the
bandwidth the output follows the (clean) reference, outside it the VCO's own phase noise remains [S: Gardner, *Phaselock Techniques*;
Razavi, *Design of Analog CMOS Integrated Circuits*].
*Assumptions.* A charge-pump type-II loop [S]; F.010302-4 [V].
*Consequences.* (a) Higher f_PFD → wider bandwidth → faster acquisition and less residual VCO phase noise (the TRM's "highest FREF for
minimum jitter", F.010302-8). (b) The VCO and dividers switch at f_VCO, so their power grows with f_VCO (the TRM's "minimum VCO for
lowest power"). (c) At the low end of the VCO range the VCO's gain and supply rejection are worst (F.010302-8): more sensitivity to
rail noise there.

### 3.2 Lock time: dominated by 256 reference periods
*Statement.* t_lock ≈ t_slew + 1/BW + 256·REFDIV/F_in, bounded by 1500 reference (Fref = F_in/REFDIV) cycles = 1500·REFDIV/24 MHz.
*Assumptions.* F.010302-3/-4 [V]; reading "1500 cycles of input clocks" as 1500 periods of F_in/REFDIV (the datasheet's test
condition REFDIV = 1 makes both readings equal there; REC:M4D's 82 µs at Fref 4 MHz exceeds the other reading's 62.5 µs) [D].
*Derivation* [D]: at REFDIV 6 (Fref 4 MHz): BW ≈ 4 MHz/20 = 200 kHz → phase 2 ≈ 5 µs; phase 3 = 256 × 6/24 MHz = **64 µs**; plus
slewing from power-down → ≈ 69 µs + slewing. **Measured 82 µs** (F.010302-6) fits: phase 3 dominates. Bound 1500/4 MHz = **375 µs**.
REFDIV 3 (Fref 8 MHz, FBDIV 50, same 400 MHz VCO) → bound **187.5 µs**, phase 3 32 µs. REFDIV 1 needs a VCO that is a multiple of
24 MHz (the T-144 VCO 432 MHz ÷ 3 = 144 MHz; which VCOs qualify: A2.04.09) → bound **62.5 µs**, phase 3 10.7 µs; scaling the
measured 328 Fref cycles gives an estimate of ≈ 14 µs there [D].
*Consequence.* A lock wait must allow the bound for the REFDIV in use plus margin (the 5 ms of munix@8e4d7b4 is safe at any REFDIV;
an unbounded poll is not, F.010302-12), then fall back to the crystal and report. Lock time matters for energy only if the PLL is
switched off in idle (§ 3.6); then a smaller REFDIV shortens the wake penalty, at a power cost the TRM implies (F.010302-8) but does
not quantify [U].
*What would break it.* The other reading of the bound (24 MHz periods: 62.5 µs at any REFDIV) would only shorten it; a lock far
beyond 256·REFDIV/F_in (T.01.301-W) would mean slewing dominates.

### 3.3 Power against VCO frequency
*Statement.* P_PLL ≈ 3.3 V × I_HV,1GHz × (F_VCO/1 GHz)^1.5 + 1.2 V-domain digital power (3-4 µW/MHz), at the datasheet's condition
(3.3 V analog supply, 25 °C).
*Assumptions.* F.010302-7 [V prelim]; the digital figure taken per MHz of VCO [U]; VDDHV = 3.3 V (the AP30's VCC_PLL is [U],
F.010302-16).
*Derivation* [D]:

| VCO | Analog (3.3 V) | Digital (1.2 V), per VCO MHz | Total (typ-max) |
|---|---|---|---|
| 1000 MHz (data-sheet point) | 1 mA → 3.3 mW (max 4.0) | 3-4 mW | 6.3-8 mW |
| 800 MHz (POSTDIV 4 for 200 MHz) | 0.72 mA → 2.36 mW (max 2.86) | 2.4-3.2 mW | 4.8-6.1 mW |
| 600 MHz | 0.46 mA → 1.53 mW (max 1.86) | 1.8-2.4 mW | 3.3-4.3 mW |
| 450 MHz (T-150) | 0.30 mA → 1.0 mW | 1.35-1.8 mW | 2.35-3.0 mW |
| **432 MHz (T-144)** | 0.28 mA → 0.94 mW | 1.3-1.7 mW | **2.2-2.9 mW** |
| 400 MHz (stock, munix@8e4d7b4) | 0.25 mA → 0.83 mW (max 1.0) | 1.2-1.6 mW | **2.0-2.6 mW** |
| powered down | 10 µA × 3.3 V | — | 0.03 mW |

If the 3-4 µW/MHz refers to output MHz instead of VCO MHz [U], the digital part at 200 MHz out is 0.6-0.8 mW and the total at VCO 400
≈ 1.4-1.8 mW. An older model without note ③ (analog half constant, half proportional) gave 3.2-4.9 mW at VCO 400 MHz; the primary
source's note ③ supports ≈ 2.0 mW, and the figures that depended on the older model (PLL-off gain, duty-cycle overhead, the worked
comparison of A1.01.03 § 3.7) are restated with the data-sheet scaling.
*Consequences.* (a) The lowest VCO that yields the wanted clock is the power-optimal one (800/4 for 200 MHz costs ≈ +2.7-3.5 mW over
400/2: 4.76-6.06 mW against 2.03-2.61 mW). (b) Running from the crystal with the PLL powered down saves ≈ 2.0-2.9 mW plus the idle clock-tree power of the cores and
buses dropping to 24 MHz (0.2-1.2 mW + bus trees), ≈ **2.3-4 mW** at the rails; battery-side ≈ 0.65-1.3 mA on a buck core rail,
≈ 1.9-3.3 mA if the 1.2 V part sits on an LDO (topology [U], T.01.811-C; the older model gave 3.5-6.5 mW).
*Breaks if* VCC_PLL is below 3.3 V (analog current scales with supply; the VCO maximum drops, F.010302-16) or the temperature is far
from 25 °C.

### 3.4 The system clock does not need low jitter
*Statement.* The system PLL can run at the lowest VCO that serves the wanted clocks; a higher VCO "for jitter" buys nothing.
*Assumptions.* § 3.1; F.010302-15 [AP30/V].
*Reason.* The system clock only has to meet setup margins (A1.01.06 timing limits of synchronous logic); its jitter is irrelevant as
long as the shortest period stays above the critical path, which a locked integer-N PLL at these frequencies does by a wide margin
[D]. The audio conversion clock comes from the ACODEC PLL and the DAC's domain (F.010302-15; A1.03.04 jitter and phase noise).
Margin note: 400 MHz is inside the guaranteed range but at its edge, with worse supply rejection (F.010302-8) and no jitter figure
there; no evidence that it misbehaves (REC:M4D, stock in the field); VCO 432 (T-144) sits 8 % above the floor. A clean 1.2 V rail
matters at the low end.
*Breaks if* a peripheral clocked from the system PLL needs low jitter (none does: audio is on the ACODEC PLL; the card clock tolerates
cycle jitter far larger than a locked PLL's).

### 3.5 Which VCO gives which clock (home A2.04.09)
*Statement.* Any core clock ≤ 150 MHz is reachable in integer mode; each reachable point is a VCO, a REFDIV (which sets the lock bound,
§ 3.2) and a power (§ 3.3).
*Derivation* [D, from F.010302-2, -7]: 144 MHz = VCO 432 MHz (REFDIV 1, FBDIV 18, or REFDIV 6, FBDIV 108), POSTDIV 3·1 → 2.2-2.9 mW,
bound 62.5 µs (REFDIV 1) or 375 µs (REFDIV 6). 150 MHz: VCO 450 MHz (REFDIV 4 → Fref 6 MHz, FBDIV 75), POSTDIV 3·1 → 2.35-3.0 mW,
bound 250 µs; or VCO 600 ÷ 4 (REFDIV 1, FBDIV 25) → 3.3-4.3 mW. A single-cycle clock built from a low VCO therefore costs the PLL at
most ~0.2-0.4 mW more than the 400 MHz VCO. The full tables (T-144, T-148, T-150, T-288, T-400), their ladders and the choice between
them are A2.04.09's and C4.01.04 system pll vco's; core dividers: A1.03.03 clock trees and dividers.
*Assumptions.* A VCO that is a multiple of 24 MHz allows REFDIV 1 (largest Fref = gcd(VCO, 24 MHz)) [D].

### 3.6 The PLL as a deep state: off while playing
*Statement.* "PLL off, everything at 24 MHz from the crystal" is the deepest playback state that keeps PD_LOGIC alive; it needs the
audio clock independent of the APLL (F.010302-15) and workloads that fit 24 MHz.
*Assumptions.* Workload figures [E ap30emu model, munix design review items C4/C8/A3]; core-A load measured at 50 MHz [M REC:T14].
*Feasibility* [E/D] (loads labelled with their clocks; cycle counts at 24 MHz equal those at 50-100 MHz because all are single-cycle):

| Work | Load at 100 MHz (core B) or 50 MHz (core A) | Load at 24 MHz | Feasible? |
|---|---|---|---|
| Core A while playing, screen off | 10-20 % at 50 MHz [M REC:T14] | 21-42 % | yes |
| MP3 320 kbit/s decode | 37 % at 100 MHz | 154 % | **no** |
| FLAC 16/44.1 on the CPU | 15-22 % at 100 MHz | 63-92 % | no margin: **no** |
| FLAC 24/96 with HIFIACC LPC | 10 % at 100 MHz [E] | 42 % | yes, if HIFIACC runs at the 24 MHz bus clock (its throughput scales with hclk [U], T.11.025-W) |
| WAV / PCM copy | ≪ 5 % | ≪ 20 % | yes |
| UI drawing (screen on) | — | slow | raise the PLL on the first key press |

*Costs.* (a) A wake from a key press waits for lock (62.5 µs at REFDIV 1, 375 µs at REFDIV 6) before UI work runs fast; (b) every
derived clock (MSHC card clock: 24 MHz → ≤ 12 MB/s, enough for 24/192 FLAC at ~0.9 MB/s; VOP 8080 timing; UART baud; I2C; SysTick;
watchdog timeout in pclk cycles) must be re-derived (A1.03.03 clock trees and dividers); (c) per-format eligibility logic. Gain
§ 3.3 (b); worth taking only if T.01.101-B measures ≥ 1 mA at the battery; it never changes audio clocks (C4.01.05 pll off playback).
*Duty-cycled PLL* [D]: per cycle E = P_PLL·t_lock ≤ 2.6 mW × 375 µs ≈ 1.0 µJ at REFDIV 6, ≤ 2.9 mW × 62.5 µs ≈ 0.18 µJ at REFDIV 1
(the older model: 4.9 mW × 375 µs = 1.8 µJ); at one burst per 100 ms the overhead is ≤ 10 µW (≤ 1.8 µW at REFDIV 1), so the gain
approaches the full PLL figure for decode-heavy formats; complexity is high (core B, DMAC2 and the mailbox must tolerate the switch).
Break-even gap (A1.01.05 power gating and retention § 3.2): T_be ≈ E/P_PLL ≈ t_lock: ≤ 62.5 µs at REFDIV 1, ≤ 375 µs at REFDIV 6
(0.25-0.9 ms with the older model). Same eligibility rule, lower priority.
*Breaks if* HIFIACC's throughput does not scale with its bus clock as assumed, or core B must stay above 24 MHz for any reason.

### 3.7 Frequency changes: cost is latency and correctness, not energy
*Statement.* One change costs µs of work, ≪ 1 µJ; a full PLL change (slow mode → power-down → reprogram → lock → normal) runs the
system at 24 MHz for the lock time (≤ 62.5 µs at REFDIV 1, ≤ 375 µs at REFDIV 6); a divider-only change costs two APB writes and no
lock.
*Assumptions.* F.010302-9 [V]; REC:T14 (divider switch with DMA paused) [M].
*Procedure facts.* Stock: mask the audio service, tell core B (mailbox cmd 2, ack ≤ ~50 ms), suspend DMAC1 channels 0-4 (I2S channel 5
keeps running), program PLL and dividers, resume, notify core B (cmd 4), re-time SysTick, re-derive card and LCD timings [AP30 stock].
munix@8e4d7b4's core-clock switch: core A and APB dividers only, PLL and core B untouched, interrupts masked for the switch, DMA
channels paused (soc/rknanod/coreclk/coreclk.c:14-23). Hazards the hardware imposes: raising above ~150 MHz before the response cycle
(silent SRAM corruption, A1.01.06); changing pclk changes the watchdog period (2^(16+TORR)/pclk: ÷4 → 4× longer, ×4 → 4× shorter), so
the period must be raised before a clock rise and lowered after a fall (A1.03.03 § 3.4, C-61); changing the MSHC source clock
mid-transfer (CRC errors or a lost command). Hysteresis is needed only against card stalls and UI jank, not for energy. Consequence:
frequency steps by dividers with the PLL fixed; a relock only on entering/leaving a deep-idle state (the T-144 design, A2.04.09).

### 3.8 Integer-N synthesis: which rates can be exact (the ACODEC PLL)
*Statement.* With every ratio an integer (P, Q, o, c, m), fs = 24 MHz·P/(Q·o·c·m·64) is exact only if fs·64/24 MHz = P/(Q·k),
k = o·c·m; a prime factor in the denominator of fs/24 MHz must be supplied by Q·k.
*Theorem.* Assumptions: VCO ∈ [184, 369] MHz (F.010302-14, [EM]/[M]); SCLK divider m **even**; Q ≤ 255; a frame of n ≥ 48 SCLK with
no factor 5 (n = 48 or 64). Then an exact 176.4 kHz LRCK needs Q a multiple of 125 (f_PFD ≤ 192 kHz).
*Proof.* 176,400 = 2⁴·3²·5²·7²; 24,000,000 = 2⁹·3·5⁶; fs/24 MHz carries 5²/5⁶ = 5⁻⁴ (n adds no factor 5), so Q·k must contain
5⁴ = 625 (P cannot cancel a denominator factor). Q ≤ 255 contributes at most 5³ (Q = 125 or 250). (a) Q with 5² (f_PFD = 960, 480,
320 kHz …): k must contain 5² and, since m is even, be even → k ≥ 50; VCO = SCLK·k ≥ 48 × 176.4 kHz × 50 = 423 MHz > 369 MHz:
impossible. (b) Q = 125: k needs one factor 5 and must be even: k ∈ {10, 20, 30, …}; with n = 64, VCO = 11.2896 MHz·k is in range only
for k = 20 (225.792 MHz) and k = 30 (338.688 MHz). ∎ Without the even-m assumption (an odd SCLK divider) or with a wider VCO window the
theorem does not hold.
*Candidates [D, untested]:* Q 125, P 1764, VCO 338.688 MHz, o = 3 (code 0x9), c = 5 (stock), m = 2 → MCLK 22.5792 MHz, f_PFD 192 kHz;
or Q 125, P 1176, VCO 225.792 MHz, o = 5 (code 0x3), c = 2, m = 2. Whether the PLL locks at f_PFD = 192 kHz, and its jitter there, is
[U]: a lower f_PFD means a narrower loop and more VCO phase noise left unsuppressed (§ 3.1) (T.03.107-W). Until that test passes the
176.4 kHz entry stays flagged inexact (C-43). Divisibility for the other rates: 44.1/88.2 k exact with Q = 25 (VCO 282.24 MHz, o 5, c 5,
m 4/2) [M exact]; 48/96/192 k exact with Q = 25 (VCO 368.64 MHz) [M exact]; 11.025/22.05 k exact by reusing 282.24 MHz with m = 16/8
(stock's 141 MHz entry does not lock [EM]); 64 k exact (VCO 368.64, o 9, c 5, m 2; stock's CKR gives 128 kHz LRCK); 128 k exact (VCO
245.76, o 3, c 5, m 2; stock's 737 MHz entry out of range). The rate table and its rules (rates by construction, refuse rather than
approximate; measure the played rate; re-program the PLL only on family change) live in C7.01.02 pll chain and exact rates, C7.01.03
rate table and C7.01.05 played rate measurement.
*Pitch of the inexact entry* [D]: 1200 × log2(1.00684) = **11.8 cents**, audible to trained ears in an A/B; tempo +0.68 % (a 60-min
album ends 24 s early). It is silent to the hardware: no lock bit, and the DAC's ASP EARLY/LATE bits count SCLK per LRCK, which stays
correct.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010302-1 | A PLL that never locks must not hang the system: every lock wait needs a time bound ≥ 1500·REFDIV/24 MHz + margin (62.5 µs at REFDIV 1, 375 µs at REFDIV 6) and a crystal fallback with a report. The fallback: C10.02.01 pll loss of lock; the wait: B5.01.01 clock regime and operating points. | § 3.2; F.010302-11, -12 | RAM 0 · code ≈ 10-20 B (time check) [D] · cycles ≈ 5-10 per poll iteration [D] · battery 0 | a hang with no watchdog progress if the PLL never locks | SETTLED (forced by F.010302-3, -11) |
| R.010302-2 | PLL power rises as VCO^1.5 and the system clock gains nothing from low jitter: every MHz of VCO above the lowest one that yields the wanted clocks costs power for nothing. The VCO choice: C4.01.04 system pll vco (T-144: 432 MHz). | § 3.3, § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 | ≈ +2.7-3.5 mW for an 800 MHz VCO instead of 400 | SETTLED (forced by F.010302-7, -8) |
| R.010302-3 | PLL factors may change only in slow mode with the PLL relocked before returning to normal; BYPASS must not be switched in operation; PD only in slow mode. The procedure: A2.04.06 frequency change procedure, B5.01.01. | F.010302-9 | RAM 0 · code 0 extra · cycles: the system at 24 MHz for one lock time per PLL change · battery 0 | a runt clock pulse (silent state corruption) or a dead clock | SETTLED (forced by F.010302-9) |
| R.010302-4 | PLL tables must lie inside the documented ranges (Fref/REFDIV 1-40 MHz, VCO 400 MHz to the supply-dependent maximum, FBDIV 16-1600; ACODEC VCO 184-369 MHz) or they do not lock or play off-pitch. The check: C13.06.02 tables; the rate table: C7.01.03. | § 3.8; F.010302-2, -14, -16 | RAM 0 · code 0 on the device (host-side check) · cycles 0 · battery 0 | no lock, or a silent pitch error (+0.68 % at 176.4 kHz with stock's entry) | SETTLED (forced by F.010302-2, -14) |
| R.010302-5 | A PLL without a lock indicator (ACODEC) can only be waited for open-loop (≥ 200 µs) and its output trusted only while the consumer is muted or stopped; only a measurement afterwards shows the played rate. The wait and the measurement: C7.06.02 rate switching, C7.01.05 played rate measurement. | F.010302-13; § 3.8 | RAM 0 · code ≈ 10 B · cycles: a ≥ 200 µs wait per re-program (stock 5 ms) · battery 0 | a transient pitch/phase error audible in the first ms, or an undetected wrong rate | SETTLED (forced by F.010302-13) |
| R.010302-6 | The audio clock is independent of the system PLL (the ACODEC PLL takes the 24 MHz system clock); system clock changes can keep the I2S stream running only if I2S DMA keeps running through them. The procedure: A2.04.06. | F.010302-13, -15 | RAM 0 · code 0 · cycles 0 · battery 0 | audio glitches on every clock change | SETTLED (forced by F.010302-13) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| lowest VCO that serves; T-144 VCO 432 MHz | C4.01.04 system pll vco, A2.04.02 plls, A2.04.09 reachable operating points | SETTLED |
| PLL-off playback as a deep state, only if ≥ 1 mA measured | C4.01.05 pll off playback | WORKING |
| bounded lock waits | A2.04.02 plls, C10.02.01 pll loss of lock | WORKING |
| ACODEC VCO window; rates by construction | C7.01.02 pll chain and exact rates, A2.24.02 audio pll | WORKING (176.4 kHz: OPEN C-43) |
| measure the played rate; re-program only on family change | C7.01.05 played rate measurement, C7.06.02 rate switching | WORKING |
| frequency policy by dividers, PLL fixed | A2.04.06 frequency change procedure, C4.01.07 switch costs and dwell | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010302-1 | The loader hands over with an unknown PLL state | slow mode, power the PLL down, program, wait for lock with a timeout | None: code reading |
| E.010302-2 | PLL fails to lock (supply droop, damaged part, bad setting) | run on the crystal at 24 MHz degraded; MP3 fails its deadline → report, do not underrun silently; audio PLL independent | T.01.301-W |
| E.010302-3 | PLL loses lock while running (supply glitch) | invisible; keep ≥ 10 % margin under the SRAM response bound | None: no detection possible (F.010302-11) |
| E.010302-4 | Fref < 1 MHz or VCO outside its range | out of specification: the builder rejects | None: build-time check |
| E.010302-5 | ACODEC PLL entry out of range (e.g. 564.48 or 737.28 MHz) | wrong pitch (+0.68 % measured) or no lock → R.010302-4 | T.08.002-W |
| E.010302-6 | ACODEC wait too short (0.5 ms instead of 5 ms) | a transient pitch/phase error in the first ms of LRCK while the DAC is muted and its port down: a risk, not audio | T.08.003-W |
| E.010302-7 | APLL `rstmode` bit 15 set before PD and never cleared; effect unknown | keep as is until tested | T.01.302-W |
| E.010302-8 | VCC_PLL lower than 3.3 V | VCO maximum 0.8-1.2 GHz; power figures lower than the table | T.01.811-C |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010302-1 | PLL off, system on the crystal, during eligible playback | ≈ 2.3-4 mW at the rails (≈ 0.65-1.3 mA at the battery on a buck core, ≈ 1.9-3.3 mA on an LDO core) | RAM 0 · code: re-derived peripheral clocks and eligibility logic [U] · cycles: 62.5-375 µs wake penalty per leave · battery 0 | C4.01.05 pll off playback | PENDING T.01.101-B (≥ 1 mA), T.11.025-W |
| O.010302-2 | Smaller REFDIV for a PLL that is switched often (REFDIV 3: 187.5 µs bound; REFDIV 1 with VCO 432 MHz: 62.5 µs) | shorter wake penalty (×3-6) | RAM 0 · code 0 · cycles 0 · battery: small, unquantified (higher Fref) [U] + T.01.301-W | C4.01.04 system pll vco (T-144 uses REFDIV 1) | SETTLED for T-144 |
| O.010302-3 | ACODEC PLL kept running between tracks of one family (re-program only on family change) | no 200 µs-5 ms lock waits at track changes | RAM 0 · code 0 · cycles 0 · battery: PLL power while idle-but-ready [U] (not given) | C7.06.02 rate switching | WORKING |
| O.010302-4 | ACODEC PLL and MCLK stopped when the DAC is powered down (pause beyond the hold time) | PLL power [U] + MCLK pin power (0.37-4.9 mW by line level, A1.01.01 F.010101-20) | RAM 0 · code 0 · cycles: ≥ 200 µs lock (stock 5 ms) + DAC power-up on resume · battery 0 | C4.02.09 analog hold | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010302-1 | flop state anywhere on PLL_MUX_CLK (even core registers) | a non-glitch-free PLL change: POSTDIV in normal mode, BYPASS switch, PD in normal mode | none (may crash later) | reset | R.010302-3 |
| C.010302-2 | SD data (CRC error, lost command), panel transfer, UART bytes | system PLL / divider change with DMA or a card command in flight | CRC / timeout errors | retry | pause DMAC1 channels, finish card commands, change, re-derive timings (A2.04.06 frequency change procedure) |
| C.010302-3 | audio pitch (silent) | an inexact ACODEC PLL entry | played-rate measurement | refuse the rate or pick an exact entry | R.010302-4 |
| C.010302-4 | the clock of everything (class C clock death) | APLL powered down (CON1 bit 14, CON2 bits 25/26) while in normal mode | none from core A; only the 8 s key | 8 s power-key reset | PLL fields written only by the one routine that switches to slow mode first (A2.04.05 clock death ids) |

## 8. Protection and security

- CRU PLL fields are reachable by any native code or DMA: clock death (class C, only the 8 s key ends it) and silent wrong frequencies
  (class G) (A2.04.05 clock death ids; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: CRU kernel-only; validated PLL tables; DMA descriptor validation excludes the CRU window
  (A2.04.08 guard facts). Cost: one table lookup per call. Weakest path: any native code (no MPU); not persistent past the 8 s cut.

> ⚠ **Can make the player unusable until reset:** a PLL write by native code can stop the clock (clock death); the player hangs and only the 8 s key ends it. Holding Power for about 8 s cuts the power and restarts the player.

- No clock monitor: clock glitching with access to Y1 is undetectable (C11.01.06 fault injection).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| APLL lock time and which clock the 1500-cycle bound counts | **T.01.301-W**: time the lock bit at REFDIV 1, 2, 3, 6 with the 24 MHz TIMER | phase-3 dominated: ~11, 21, 32, 64 µs (+ a few µs); 82 µs at 6 reproduced | grows with REFDIV well beyond 256·REFDIV/24 MHz (then the 1500-cycle bound is the operative one) | § 3.2; R.010302-1 timeout |
| Effect of APLL `rstmode` | **T.01.302-W**: lock-time test with rstmode 0 vs 1 | no difference | lock only with one setting | E.010302-7 |
| ACODEC PLL exact at f_PFD 192 kHz for 176.4 kHz | **T.03.107-W** | 176,400 Hz ± 15 ppm, no ASP error | > 100 ppm off, drifting, or NOLRCK | § 3.8; C-43 |
| Usable ACODEC VCO window | **T.08.002-W**: step VCO 160 → 400 MHz in 8 MHz steps | exact within ~184-369 MHz | exact above 369 MHz | R.010302-4 window |
| ACODEC lock time | **T.08.003-W** | 0.2-0.5 ms enough | errors below 1 ms | R.010302-5 wait |
| PLL-off saving | **T.01.101-B** | ≈ 0.5-0.7 mA (data-sheet model) | ≪ 0.5 mA | O.010302-1; § 3.3 |
| VCC_PLL voltage | **T.01.811-C** (regulator topology per rail, extended to VCC_PLL) | 3.3 V | 1.5-1.8 V | F.010302-16; R.010302-4 maximum |

## 10. Cross-links

- **Up:** [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](01-crystal-oscillators.md) — the 24 MHz reference and its start-up; [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md)
  — APLL registers, lock bit, VDDHV figure; [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md) — the ACODEC PLL registers
  and order; [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) — why
  setup margins, not jitter, limit the system clock.
- **Down:** C4.01.04 System PLL VCO — the chosen VCO
  (432 MHz in T-144); C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches —
  when the crystal-only state is eligible; [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md)
  — slow mode, relock and dividers in order; C10.02.01 PLL loss of lock
  — the degraded crystal mode and the report; C7.01.02 PLL chain and exact rates
  — exact audio rates by construction; C7.01.03 The rate table —
  the entries per rate; C7.01.05 Measuring the rate actually played
  — checking the rate actually played; C7.06.02 Rate switching: the sequence and its floor —
  the open-loop wait and re-program only on family change; C13.06.02 Tables: build at load when it is cheap, ship standard tables, the CRC table out of the code bank
  — build-time range checks; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md) — every
  reachable PLL/divider table with its lock bound and power.
- **Sideways:** [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](03-clock-trees-and-dividers.md) — the muxes and dividers after the PLL;
  [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](04-jitter-and-phase-noise.md) — what jitter does to the audio path; [A1.01.03 fixed VDD, no
  DVFS](../01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) — the PLL as a bias-dominated part to race or keep; [A1.01.05 power gating and
  retention](../01-cmos-and-logic/05-power-gating-and-retention.md) — the break-even law for PLL-off; R1.05.01 fact-level
  corrections — the lock-time
  conversion correction; R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it
  — the closed clock conflict.

## 11. Sources

- RKNanoD TRM V1.0 §§ 3.5, 3.6, 3.7, 3.8 (fig. 3-5, 3-7), 3.10 A-C, 3.10.1, fig. 3-6 p. 24, § 9.3.1, ACODEC_PLLCFG0; RKNanoD datasheet
  V1.8 t3-2, t3-5 with notes ①-③ (preliminary).
- [S] F. M. Gardner, *Phaselock Techniques*; B. Razavi, *Design of Analog CMOS Integrated Circuits*.
- Device records REC:M4D (2026-11-25), REC:M7b (2026-11-30), REC:T14; munix design review items C2, C4, C8, A3 (ap30emu).
- munix@8e4d7b4: soc/rknanod/system/system.c:104-106; soc/rknanod/first/first.c:132; soc/rknanod/clk/clk.c:77-119, :225-228;
  soc/rknanod/coreclk/coreclk.c:14-23.
