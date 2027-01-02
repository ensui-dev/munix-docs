# A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach

> A2.04.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which pairs of core clocks (core A, core B), bus clocks and PLL settings can the RKNanoD actually produce, at what PLL
power and lock time, and which wished-for points are impossible? **Answer:** there is one general PLL and one ladder. Core A, core B
and every peripheral that "selects PLL" divide the same `PLL_MUX_CLK`; each core picks its own divider 1..8, so a PLL setting
offers the 8-step ladder F, F/2 … F/8 to both cores, never two free numbers. From the 24 MHz crystal, integer mode reaches 7,529
distinct outputs with a reference of at least 4 MHz (117,108 with any legal reference). VCO 400 MHz (today) cannot give 144 or
150 MHz; 144 needs VCO 432 (or 576), 150 needs VCO 450 (or 600). A VCO that is a multiple of 24 MHz locks from a 24 MHz reference
(bound 62.5 µs, estimated 14 µs); VCO 400 locks from 8 MHz at best (187.5 µs; 375 µs at today's REFDIV 6). PLL power grows as
(VCO/1 GHz)^1.5: 2.03 mW at 400, 2.23 at 432, 2.35 at 450, 3.17 at 576, 3.33 at 600 (typical). Which table is held and which point
is chosen is not decided here: the door holds the table (B5.01.01), the kernel's clock handler chooses (C4.01.01).
**Status:** the formulas, ranges and the enumeration are SETTLED (forced by the TRM and datasheet figures and a complete search);
the VCO maximum depends on the PLL's analog supply, whose voltage on the AP30 is [U]; lock-time scaling with the reference and the
SRAM margin above 144 MHz wait on device tests (§ 9).

## 2. Facts
Inputs used from other documents (not restated): PLL formulas, ranges, glitches, lock, power and the supply-dependent VCO maximum: A2.04.02 F.020402-3..-15, -22, -23, -27..-29; clock tree and dividers: A2.04.03 F.020403-1..-5, -7, -8, -10, -12, -13, -20; SRAM response cycle: A2.03.02; factor changes
only in slow mode: A2.04.06.

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.A20409-1 | Core A clock = src / (CLKSEL0[2:0] + 1), core B clock = src / (CLKSEL0[14:12] + 1); src is `PLL_MUX_CLK` (or usb480m, bits 3 / 15); dividers 1..8 each, chosen independently | [V] | TRM-RKNanoD-1.0 ch3.7 CLKSEL0, fig. 3-2 |
| F.A20409-2 | `hclk_logic` (SYSRAM0/1, DMAC1, VOP, MSHC bus interface, USB, IMDCT36, SYNTH) = core A clock; `pclk_logic` = hclk_logic / 2^CLKSEL1[9:8] (÷1, 2, 4, 8; the figure prints "Div 1~8"); `hclk_high` (HIGHRAM0/1, HIFIACC, DMAC2) = core B clock | [V] | TRM-RKNanoD-1.0 fig. 3-2, fig. 3-4, ch3.7 CLKSEL1 |
| F.A20409-6 | No maximum core frequency is printed in the TRM or the datasheet | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) · DS-RKNanoD-1.8 (absence) |
| F.A20409-7 | The stock firmware runs core A at 150 MHz through an odd ÷3 (PLL 450 MHz) and core B up to 450 MHz, with the HIGHRAM response bits only from 300 MHz: evidence that the dividers and core paths tolerate these clocks on production units, not a specification | [V] | stock-V1.7.8 |
| F.A20409-8 | Integer-mode settings legal by every printed range (REFDIV with Fref 1-40 MHz, FBDIV 16-1600, VCO 400-1600 MHz, POSTDIV1/2 1-7, output ≥ 8 MHz): 735,392 settings, 117,108 distinct outputs; with Fref ≥ 4 MHz (REFDIV ≤ 6): 51,548 settings, 7,529 distinct outputs | [D] | § 3 D2 |
| F.A20409-9 | The largest usable reference for an integer-MHz VCO V is gcd(V, 24) MHz | [D] | § 3 D3 |
| F.A20409-10 | From VCO 400 the reachable outputs are 400, 200, 133.3, 100, 80, 66.7, 57.1, 50 MHz (POSTDIV 1) and their further halves (POSTDIV 2, today: 200/100/66.7/50/40/33.3/28.6/25); 144 and 150 are not among them | [D] | § 3 D4 |
| F.A20409-11 | Core A 144 MHz with core B 100 MHz from one PLL is impossible (100·b = 144·a has no solution with a, b ≤ 8); core A 150 with core B 100 needs PLL out 300 (VCO 600) | [D] | § 3 D4 |
| F.A20409-12 | Most core-B clocks from 133.3 to 150 MHz come cheapest (lowest VCO) from VCO = 3 × core B (400-450 MHz); 135 and 143 MHz need 4× (VCO 540 / 572: 405 and 429 MHz are no multiple of any Fref ≥ 4 MHz of 24/REFDIV); below 133.3 the VCO floor forces VCO = 4 × core B (512-533 MHz, +0.7-0.9 mW against VCO 400) | [D] | § 3 D5 |
| F.A20409-13 | The lock bound is 1,500 reference (Fref = 24 MHz / REFDIV) cycles; measured 82 µs at Fref 4 MHz = 328 Fref cycles, which exceeds 1,500 cycles of 24 MHz (62.5 µs), so the count is in Fref cycles | [D] from [V] + [M] | DS-RKNanoD-1.8 table 3-5 note ② · REC:M4D |
| F.A20409-14 | P_PLL(VCO) ≈ 3.3 V × 1.0 mA × (VCO/1000)^1.5 + 0.003 mW/MHz × VCO (typical; "µW/MHz" taken per MHz of VCO [U]): 2.03 mW at 400, 2.08 at 408, 2.16 at 420, 2.23 at 432, 2.31 at 444, 2.35 at 450, 2.54 at 480, 2.67 at 500, 3.17 at 576, 3.33 at 600 (maximum: 2.60, 2.85, 3.00, 4.04, 4.24 at 400, 432, 450, 576, 600), all at VDDHV 3.3 V | [D] from [V prelim] | DS-RKNanoD-1.8 table 3-5 notes ③ |
| F.A20409-15 | An APB access costs ≈ 2 pclk (+ ≤ 1 hclk) = 2·k core-A cycles for pclk = hclk/k; measured 4.12 cycles at 48 MHz with ÷2 (2.06 pclk) and 15.51 at 200 MHz with ÷8 (1.94 pclk) | [M] [D] | REC:T10 2026-12-21/22 (rows A, H8) |
| F.A20409-16 | The ACODEC PLL that clocks I2S1 takes the 24 MHz system clock, not `PLL_MUX_CLK`: no system-PLL point changes an audio rate | [V] | TRM-RKNanoD-1.0 ch9.3.1, ACODEC_PLLCFG0 |

## 3. Derivation
**D1. The reachable set.** With F = FOUTPOSTDIV = 24 MHz · FBDIV / (REFDIV · POSTDIV1 · POSTDIV2) (F.020402-3) and the ranges of
F.020402-4/-5 and F.020402-27, a point is a tuple (REFDIV, FBDIV, POSTDIV1, POSTDIV2, a, b, k) giving core A = F/a, core B = F/b,
pclk = (F/a)/k with a, b ∈ 1..8 and k ∈ {1, 2, 4, 8} (F.A20409-1/-2). The two cores share F, so **an operating-point table is one
PLL setting plus its ladder**; a pair (f_A, f_B) exists only if f_A·a = f_B·b for some a, b ≤ 8. Assumptions: integer mode only
(fractional mode needs Fref ≥ 10 MHz and halves the loop bandwidth, and buys VCO steps finer than the 8-step ladder can use);
FBDIV in the intersection 16-1600 of the three printed ranges (ch3.10 B 16-1600; ch3.10 C "12, 13, 14, 16-4095"; fig. 3-6
÷16-2400); POSTDIV fields 1-7 (0 invalid), no ordering rule in the TRM (Rockchip's usual tables keep POSTDIV1 ≥ POSTDIV2 [S], the
search prefers it); output ≥ 8 MHz (the TRM's floor; the datasheet prints 1 MHz). ∎

**D2. Complete enumeration.** A script walks every REFDIV 1-24 (Fref ≥ 1 MHz), FBDIV 16-1600, VCO 400-1600 MHz, POSTDIV 1-7 each,
output ≥ 8 MHz: 735,392 settings, 117,108 distinct outputs. A reference below 4 MHz only adds lock time (up to 1.5 ms) and lowers
the loop bandwidth for VCO steps the ladder does not need, so the working set keeps Fref ≥ 4 MHz (REFDIV ≤ 6): 51,548 settings,
7,529 distinct outputs, each with its best register setting (lowest VCO, then highest Fref, then POSTDIV1 ≥ POSTDIV2). For every
output F and every divider pair (a, b) it records both core clocks, the response-cycle need per bank, effective speeds, PLL power
and the lock bound; VCO is capped at 900 MHz for the lists (above it the PLL alone draws > 4.5 mW typical). Exhaustive lists: every
point with core B 128-150 MHz single-cycle and core A ≤ 150 MHz (2,451 points); every point with core B 150-300 MHz with the
response cycle and core A ≤ 200 MHz (6,497 points). ∎

**D3. Which VCOs lock fast: Fref = gcd(VCO, 24 MHz).** An integer-MHz VCO V needs FBDIV = V·REFDIV/24 to be an integer, so the
largest usable Fref = 24/REFDIV is gcd(V, 24) MHz. V = 408, 432, 480, 528, 576, 600 → Fref 24 MHz; 420, 444, 516, 540 → 12; 400 → 8;
450 → 6. With the lock bound of F.A20409-13 (1,500 / Fref) and the measured 328 Fref cycles as the estimate:

| Fref (REFDIV) | 24 (1) | 12 (2) | 8 (3) | 6 (4) | 4.8 (5) | 4 (6) |
|---|---|---|---|---|---|---|
| bound 1,500 / Fref | 62.5 µs | 125 µs | 187.5 µs | 250 µs | 312.5 µs | 375 µs |
| estimate 328 / Fref (assumes lock scales in Fref cycles) | 13.7 µs | 27.3 µs | 41 µs | 54.7 µs | 68.3 µs | 82 µs [M] |

"Lowest VCO" and "fastest lock" pull apart by one step only: VCO 432 is both low (+32 MHz over the floor) and a multiple of 24.
The condition "cycles counted in Fref" rests on one measurement (REC:M4D at Fref 4); the datasheet's "1,500 cycles of input
clocks" and the TRM's "1500 PLL REFCLK cycles" do not say before or after REFDIV; the TRM's 138 µs is the chip-reset wait after
lock, not the lock time (A2.04.02 F.020402-14). ∎

**D4. What VCO 400 and the "wished" pairs give.** 400/p1/p2/n for p1·p2 ∈ {1, 2} and n ∈ 1..8 gives exactly the values of
F.A20409-10; 144 = 400/x needs x = 2.78, not an integer product. 144 MHz: 432/3 or 576/4 (VCO 432 with POSTDIV 3·1, or VCO 576 with
POSTDIV 2·2); 150 MHz: 450/3 or 600/4. For core A 144 and core B 100: F = 144·a = 100·b needs 36a = 25b, whose smallest solution
a = 25 exceeds 8. For core A 150 and core B 100: F = 300 (a = 2, b = 3) → VCO 600 (POSTDIV 2·1), +1.30 mW over VCO 400. ∎

**D5. The cheapest way to each core-B clock in the heavy band** (lowest VCO per 1 MHz step; the core-A column is the rest of that
setting's ladder ≤ 150 MHz):

| core B (MHz) | VCO | refdiv/fbdiv/pd1·pd2 | Fref | PLL out | ÷B | core A ladder ≤ 150 (same setting) | PLL mW typ | lock bound / est. (µs) |
|---|---|---|---|---|---|---|---|---|
| 128 | 512 | 3/64/2·1 | 8 | 256 | 2 | 128, 85.3, 64, 51.2, 42.7, 36.6, 32 | 2.74 | 187.5 / 41 |
| 129 | 516 | 2/43/1·1 | 12 | 516 | 4 | 129, 103.2, 86, 73.7, 64.5 | 2.77 | 125 / 27.3 |
| 130 | 520 | 3/65/1·1 | 8 | 520 | 4 | 130, 104, 86.7, 74.3, 65 | 2.80 | 187.5 / 41 |
| 131 | 524 | 6/131/1·1 | 4 | 524 | 4 | 131, 104.8, 87.3, 74.9, 65.5 | 2.82 | 375 / 82 |
| 132 | 528 | 1/22/1·1 | 24 | 528 | 4 | 132, 105.6, 88, 75.4, 66 | 2.85 | 62.5 / 13.7 |
| 133.33 | 400 | 3/50/1·1 | 8 | 400 | 3 | 133.3, 100, 80, 66.7, 57.1, 50 | 2.03 | 187.5 / 41 |
| 134 | 402 | 4/67/1·1 | 6 | 402 | 3 | 134, 100.5, 80.4, 67, 57.4, 50.2 | 2.05 | 250 / 54.7 |
| 135 | 540 | 2/45/1·1 | 12 | 540 | 4 | 135, 108, 90, 77.1, 67.5 | 2.93 | 125 / 27.3 |
| 136 | 408 | 1/17/1·1 | 24 | 408 | 3 | 136, 102, 81.6, 68, 58.3, 51 | 2.08 | 62.5 / 13.7 |
| 137.33 | 412 | 6/103/1·1 | 4 | 412 | 3 | 137.3, 103, 82.4, 68.7, 58.9, 51.5 | 2.11 | 375 / 82 |
| 138 | 414 | 4/69/3·1 | 6 | 138 | 1 | 138, 69, 46, 34.5, 27.6, 23, 19.7, 17.2 | 2.12 | 250 / 54.7 |
| 139.2 | 417.6 | 5/87/3·1 | 4.8 | 139.2 | 1 | 139.2, 69.6, 46.4, 34.8, 27.8, 23.2, 19.9, 17.4 | 2.14 | 312.5 / 68.3 |
| 140 | 420 | 2/35/1·1 | 12 | 420 | 3 | 140, 105, 84, 70, 60, 52.5 | 2.16 | 125 / 27.3 |
| 141.33 | 424 | 3/53/1·1 | 8 | 424 | 3 | 141.3, 106, 84.8, 70.7, 60.6, 53 | 2.18 | 187.5 / 41 |
| 142 | 426 | 4/71/1·1 | 6 | 426 | 3 | 142, 106.5, 85.2, 71, 60.9, 53.2 | 2.20 | 250 / 54.7 |
| 143 | 572 | 6/143/1·1 | 4 | 572 | 4 | 143, 114.4, 95.3, 81.7, 71.5 | 3.14 | 375 / 82 |
| 144 | 432 | 1/18/1·1 | 24 | 432 | 3 | 144, 108, 86.4, 72, 61.7, 54 | 2.23 | 62.5 / 13.7 |
| 145.33 | 436 | 6/109/1·1 | 4 | 436 | 3 | 145.3, 109, 87.2, 72.7, 62.3, 54.5 | 2.26 | 375 / 82 |
| 146 | 438 | 4/73/1·1 | 6 | 438 | 3 | 146, 109.5, 87.6, 73, 62.6, 54.8 | 2.27 | 250 / 54.7 |
| 147.2 | 441.6 | 5/92/3·1 | 4.8 | 147.2 | 1 | 147.2, 73.6, 49.1, 36.8, 29.4, 24.5, 21, 18.4 | 2.29 | 312.5 / 68.3 |
| 148 | 444 | 2/37/1·1 | 12 | 444 | 3 | 148, 111, 88.8, 74, 63.4, 55.5 | 2.31 | 125 / 27.3 |
| 149.33 | 448 | 3/56/1·1 | 8 | 448 | 3 | 149.3, 112, 89.6, 74.7, 64, 56 | 2.33 | 187.5 / 41 |
| 150 | 450 | 4/75/3·1 | 6 | 150 | 1 | 150, 75, 50, 37.5, 30, 25, 21.4, 18.8 | 2.35 | 250 / 54.7 |

Reading: the same VCO with POSTDIV 1 stops core A's ladder at VCO/8 ≈ 50-56 MHz; with POSTDIV 3 (PLL out = core B) the ladder runs
down to ≈ 17-19 MHz. Same VCO, same power, different menus. ∎

**D6. The ladders worth naming** (`r` = that bank needs its response cycle, 150-300 MHz; `X` = above 300 MHz, never):

| table | VCO | refdiv/fbdiv/pd1·pd2 | Fref | PLL out | ÷1 | ÷2 | ÷3 | ÷4 | ÷5 | ÷6 | ÷7 | ÷8 | PLL mW typ (max) | lock bound / est. (µs) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T-200 (today) | 400 | 3/50/1·2 (today written as 6/100/1·2) | 8 (4) | 200 | 200r | 100 | 66.7 | 50 | 40 | 33.3 | 28.6 | 25 | 2.03 (2.60) | 187.5 / 41 (375 / 82 as written) |
| T-400 | 400 | 3/50/1·1 | 8 | 400 | 400X | 200r | 133.3 | 100 | 80 | 66.7 | 57.1 | 50 | 2.03 (2.60) | 187.5 / 41 |
| T-133 | 400 | 3/50/3·1 | 8 | 133.33 | 133.3 | 66.7 | 44.4 | 33.3 | 26.7 | 22.2 | 19 | 16.7 | 2.03 (2.60) | 187.5 / 41 |
| T-136 | 408 | 1/17/3·1 | 24 | 136 | 136 | 68 | 45.3 | 34 | 27.2 | 22.7 | 19.4 | 17 | 2.08 (2.66) | 62.5 / 13.7 |
| T-140 | 420 | 2/35/3·1 | 12 | 140 | 140 | 70 | 46.7 | 35 | 28 | 23.3 | 20 | 17.5 | 2.16 (2.76) | 125 / 27.3 |
| T-144 | 432 | 1/18/3·1 | 24 | 144 | 144 | 72 | 48 | 36 | 28.8 | 24 | 20.6 | 18 | 2.23 (2.85) | 62.5 / 13.7 |
| T-432 | 432 | 1/18/1·1 | 24 | 432 | 432X | 216r | 144 | 108 | 86.4 | 72 | 61.7 | 54 | 2.23 (2.85) | 62.5 / 13.7 |
| T-148 | 444 | 2/37/3·1 | 12 | 148 | 148 | 74 | 49.3 | 37 | 29.6 | 24.7 | 21.1 | 18.5 | 2.31 (2.95) | 125 / 27.3 |
| T-150 | 450 | 4/75/3·1 | 6 | 150 | 150 | 75 | 50 | 37.5 | 30 | 25 | 21.4 | 18.8 | 2.35 (3.00) | 250 / 54.7 |
| T-450 | 450 | 4/75/1·1 | 6 | 450 | 450X | 225r | 150 | 112.5 | 90 | 75 | 64.3 | 56.2 | 2.35 (3.00) | 250 / 54.7 |
| T-480 | 480 | 1/20/1·1 | 24 | 480 | 480X | 240r | 160r | 120 | 96 | 80 | 68.6 | 60 | 2.54 (3.24) | 62.5 / 13.7 |
| T-500 | 500 | 6/125/2·1 | 4 | 250 | 250r | 125 | 83.3 | 62.5 | 50 | 41.7 | 35.7 | 31.2 | 2.67 (3.40) | 375 / 82 |
| T-288 | 576 | 1/24/2·1 | 24 | 288 | 288r | 144 | 96 | 72 | 57.6 | 48 | 41.1 | 36 | 3.17 (4.04) | 62.5 / 13.7 |
| T-576/4 | 576 | 1/24/2·2 | 24 | 144 | 144 | 72 | 48 | 36 | 28.8 | 24 | 20.6 | 18 | 3.17 (4.04) | 62.5 / 13.7 |
| T-300 | 600 | 1/25/2·1 | 24 | 300 | 300r | 150 | 100 | 75 | 60 | 50 | 42.9 | 37.5 | 3.33 (4.24) | 62.5 / 13.7 |
| T-600 | 600 | 1/25/1·1 | 24 | 600 | 600X | 300r | 200r | 150 | 120 | 100 | 85.7 | 75 | 3.33 (4.24) | 62.5 / 13.7 |

Every named table has VCO ≤ 600 MHz, below the lowest supply-dependent maximum (800 MHz at VDDHV 1.5 V, F.020402-27), so none of
them depends on the unknown VCC_PLL voltage (F.020402-29). Properties per table [D]:

| table | core B top single-cycle | response-cycle step (clock → effective at r = 0.65) | core A lowest ≥ 48 | card clock, clean duty ≤ 50 / odd ratio | card ≤ 25 | PLL mW typ | lock bound µs |
|---|---|---|---|---|---|---|---|
| T-200 (today) | 100 | 200r → 130 | 50 | 50 | 25 | 2.03 | 187.5 (375 as written) |
| T-400 | 133.3 | 200r → 130 | 50 | 50 | 25 | 2.03 | 187.5 |
| T-133 | 133.3 | — | 66.7 | 33.3 / 44.4 | 22.2 | 2.03 | 187.5 |
| T-136 | 136 | — | 68 | 34 / 45.3 | 22.7 | 2.08 | 62.5 |
| T-140 | 140 | — | 70 | 35 / 46.7 | 23.3 | 2.16 | 125 |
| T-144 | 144 | — | 48 | 36 / 48 | 24 | 2.23 | 62.5 |
| T-432 | 144 | 216r → 140.4 | 54 | 43.2 / 48 | 24 | 2.23 | 62.5 |
| T-148 | 148 | — | 49.3 | 37 / 49.3 | 24.7 | 2.31 | 125 |
| T-150 | 150 | — | 50 | 37.5 / 50 | 25 | 2.35 | 250 |
| T-450 | 150 | 225r → 146.2 | 56.2 | 45 / 50 | 25 | 2.35 | 250 |
| T-480 | 120 | 240r → 156 | 60 | 48 | 24 | 2.54 | 62.5 |
| T-500 | 125 | 250r → 162.5 | 50 | 41.7 / 50 | 25 | 2.67 | 375 |
| T-288 | 144 | 288r → 187.2 | 48 | 48 | 24 | 3.17 | 62.5 |
| T-576/4 | 144 | — | 48 | 36 / 48 | 24 | 3.17 | 62.5 |
| T-300 | 150 | 300r → 195 | 50 | 50 | 25 | 3.33 | 62.5 |
| T-600 | 150 | 300r → 195 | 75 | 50 | 25 | 3.33 | 62.5 |

A 50 MHz card clock with a clean (even) duty needs a PLL output that is a multiple of 100 MHz (T-200, T-400, T-300, T-600); the
T-14x/T-15x ladders give 36-37.5 MHz clean and 48-50 MHz only through an odd ratio whose duty cycle is [U] (card-host facts:
A2.18.04). Every ladder gives a 22-25 MHz default-speed card clock (÷6: 22.2 at 133.3, 24 at 144, 25 at 150), and the 24 MHz crystal select always gives 24 MHz. ∎

**D7. Effective speed with the response cycle.** The response bit of a bank adds one cycle per non-sequential read (A2.03.02).
Effective speed f_eff = f × r above ~150 MHz with r = 0.616 for core-A control code and r = 0.65 for core-B decode, both resting on
the cost model of A2.03.02 and its assumption that 16-bit ALU instructions cost one cycle with the bit (A2.01.03 marks that [U, use
2]; with 2, core A's r is lower and its break-even rises from 244 to ≈ 283 MHz). Break-even against 150 MHz single-cycle: 244 MHz
(core A, r = 0.616) / 231 MHz (core B, r = 0.65). Response-cycle points and their effective core-B speeds: 200 → 130, 216 → 140,
225 → 146, 240 → 156, 250 → 162.5, 288 → 187, 300 → 195 MHz. **Nothing below 231 MHz with the response cycle beats 150 MHz
single-cycle on core B**; 200 MHz with the response cycle is beaten on speed by every single-cycle point ≥ 131 MHz. ∎

**D8. Fixed-time costs counted in core cycles** (F.A20409-15). An APB access takes ≈ 2 pclk = 2·k core-A cycles
(+ ≤ 1): 4 cycles at ÷2, 8 at ÷4, 16 at ÷8, whatever the core clock; in time, ≈ 2/f_pclk: 80 ns at pclk 25 MHz (200/÷8), 83 ns at pclk 24 MHz (48/÷2),
55.6 ns at pclk 36 MHz (T-144 with ÷4 at core A 144, or ÷2 at 72, or ÷1 at 36). A crossing into the other
core's RAM is not fixed in time either: core A → HIGHRAM costs 7.8-9.4 cycles at 48 MHz and 11.8-14.5 at 200 MHz (the T10 row
table lives in A2.02.04); at 144 MHz it is [U], bounded by those two measured points if the cost is monotonic in the clock. ∎

**D9. Peripheral clocks each point forces** (formulas in the peripheral's own document; here only what a point changes):

| Consumer | Follows | Consequence of a point change |
|---|---|---|
| UART0-5 baud clock | 24 MHz, `PLL_MUX_CLK` or usb480m (UART1), ÷(div+1), baud = clk/(16·N) (A2.14.01) | none on the 24 MHz select (115,200 Bd +0.16 %, 1.5 MBd exact); 921,600 Bd only from the PLL: −2.3 % at T-144 (900,000 Bd), +1.7 % at T-150 (937,500 Bd) |
| I2C0/1 SCL | pclk (A2.15.01) | re-derive the clock divider on every pclk change |
| MSHC card and SD NAND clock | `PLL_MUX_CLK` or 24 MHz, ÷(div+1), then ÷(2·CLKDIV) or bypass (A2.18.04) | changes with the PLL output only; a divider-only switch leaves it untouched |
| VOP (i8080) | hclk = core A (A2.21.02) | byte time scales with core A; a full 296×240 frame at timing 1/1/1 takes 6.4 ms at 144 MHz, 19.2 ms at 48 MHz, 38.5 ms at 24 MHz |
| USB OTG high-speed | hclk = core A (A2.20.03) | core A ≥ 48 MHz while started (the controller's AHB floor for HS ≈ 30 MHz [S]) |
| DMAC1 (I2S feed, card, VOP) | hclk = core A (A2.08.04) | the I2S 192 kHz hold margin = 10.4 µs / (9.3 µs × 24/f_A): 2× at f_A ≈ 43 MHz, 1× at ≈ 21.5 MHz |
| DMAC2, HIFIACC | core B clock (A2.08.02, A2.25.01) | throughput scales with core B [U for HIFIACC] |
| SARADC | 24 MHz ÷ (CLKSEL6 + 1) (A2.13.01) | none |
| PWM0/1 | pclk / 2^prescale (A2.12.01) | the period counts change with pclk (15 kHz: 1,667 counts at pclk 25, 2,400 at 36, 1,600 at 24) |
| WDT | period = 2^(16+TORR) / pclk (A2.10.02) | re-arm on every pclk change |
| TIMER0/1 | 24 MHz or pclk (A2.11.01) | none on the 24 MHz select |
| I2S1 via the ACODEC PLL | 24 MHz system clock (F.A20409-16) | none: the ACODEC PLL runs through every system-PLL switch |

The system-PLL path for I2S (CLKSEL3[15] = 0) gives no exact 11.2896 / 12.288 MHz × 2^k from any core ladder with an integer
÷1-256; the fractional divider jitters by one input period (A2.04.03 F.020403-17). ∎

**D10. Candidate points compared** (APB column computed with D8):

| point | PLL out | core A / core B | response bits | pclk (÷) | APB ns / core-A cycles | PWM 15 kHz counts | WDT TORR for ≥ 1 s | VOP full frame 1/1/1 | I2S 192 kHz hold margin | PLL mW | lock bound µs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| today normal | 200 | 200 / 100 | SYSRAM0/1, PMU-SRAM | 25 (÷8) | 80 / 16 | 1,667 | 9: 1.34 s | 4.6 ms | 9.3× | 2.03 | 375 as written |
| today screen off | 200 | 50 / 100 | none | 25 (÷2) | 80 / 4 | 1,667 | 9: 1.34 s | 18.5 ms | 2.3× | 2.03 | 375 as written |
| T-144 144/144 | 144 | 144 / 144 | none | 36 (÷4) | 55.6 / 8 | 2,400 | 10: 1.86 s | 6.4 ms | 6.7× | 2.23 | 62.5 |
| T-144 48/144 | 144 | 48 / 144 | none | 24 (÷2) | 83.3 / 4 | 1,600 | 9: 1.40 s | 19.2 ms | 2.2× | 2.23 | 62.5 |
| T-144 144/72 | 144 | 144 / 72 | none | 36 (÷4) | 55.6 / 8 | 2,400 | 10: 1.86 s | 6.4 ms | 6.7× | 2.23 | 62.5 |
| T-144 36/72, pclk 36 | 144 | 36 / 72 | none | 36 (÷1) | 55.6 / 2 | 2,400 | 10: 1.86 s | 25.6 ms | 1.7× | 2.23 | 62.5 |
| T-144 24/24 | 144 | 24 / 24 | none | 24 (÷1) | 83.3 / 2 | 1,600 | 9: 1.40 s | 38.5 ms | 1.1× | 2.23 | 62.5 |
| T-150 50/150 | 150 | 50 / 150 | none | 25 (÷2) | 80 / 4 | 1,667 | 9: 1.34 s | 18.5 ms | 2.3× | 2.35 | 250 |
| T-133 133/133 | 133.33 | 133.3 / 133.3 | none | 33.3 (÷4) | 60 / 8 | 2,222 | 9: 1.01 s | 6.9 ms | 6.2× | 2.03 | 187.5 |
| T-288 144/288 | 288 | 144 / 288 | HIGHRAM0/1 | 36 (÷4) | 55.6 / 8 | 2,400 | 10: 1.86 s | 6.4 ms | 6.7× | 3.17 | 62.5 |
| T-600 150/100 | 600 | 150 / 100 | none | 37.5 (÷4) | 53.3 / 8 | 2,500 | 10: 1.79 s | 6.2 ms | 7.0× | 3.33 | 62.5 |
| crystal (PLL off) | 24 | 24 / 24 | none | 24 (÷1) | 83.3 / 2 | 1,600 | 9: 1.40 s | 38.5 ms | 1.1× | 0.03 (PD) | — |

The WDT column takes period = 2^(16+TORR)/pclk (A2.10.02). The 36/72 row with pclk fixed at 36 MHz is the lowest core-A level of
the PV-36 variant (core A {144, 72, 36}, pclk 36 throughout); its I2S hold margin at 192 kHz (1.7×) is below 2×. ∎

**D11. Switch classes, hardware part** (itemised costs, dwell and the handler's invariants live in C4.01.07):

| Class | What changes | PLL lock? | Who is disturbed | Hardware cost |
|---|---|---|---|---|
| S1 divider only | CLKSEL0 core A and/or core B divider; CLKSEL1 pclk | no | only the core whose divider moves (and pclk consumers if CLKSEL1 moves) | one masked APB write per divider (≈ 2 pclk each) plus the settling guards the procedure adds (A2.04.06) |
| S2 post-divider only (same VCO, e.g. T-144 ↔ T-432) | POSTDIV through slow mode | not required in principle (the post-dividers sit outside the loop) but [U] on this PLL | both cores and every PLL-select peripheral run at 24/(n+1) MHz during the window | the slow-mode window (≈ 10-20 µs with guards [D]) |
| S3 relock (different VCO) | REFDIV / FBDIV / POSTDIV | yes | both cores at 24 MHz for the window | lock ≤ 1,500/Fref (62.5 µs at Fref 24; est. 14 µs) plus guards: ≈ 45-95 µs at Fref 24, ≤ 0.4 ms at Fref 4 [D] |
| ACODEC PLL | audio only | its own (≥ 200 µs by the TRM; no lock bit) | nothing else | per rate family (A2.24.02) |

The energy of any switch is far below 1 µJ [D]; a switch costs latency and correctness, not energy. ∎

## 4. Hardware constraints
Forced by the facts above; no design choices. The choice of a table and of a point is B5.01.01's (held table, performer) and
C4.01.01's (clock handler).

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.A20409-1 | A PLL setting keeps VCO ≤ 800 MHz until the PLL's analog supply is known to be ≥ 1.8 V (then ≤ 1.2 GHz; ≥ 2.5 V: ≤ 1.6 GHz) | F.020402-27, -5 | 0 (every named table is ≤ 600 MHz) [D] | PLL out of its range: no lock, or lock with unknown jitter; cores run on a wrong or unstable clock | SETTLED (forced by F.020402-27) | B5.01.01 door op 1 regime (the held table); C13 builder check of the table |
| R.A20409-2 | Register factors stay inside every printed range at once: Fref = 24/REFDIV in 1-40 MHz, FBDIV 16-1600 (integer), POSTDIV1/2 1-7, output ≥ 8 MHz | D1; F.020402-4/-5 | 0 at run time (checked when the table is built) · ≈ 20 B of build-check code [D] | undefined PLL behaviour (outside the vendor's characterised ranges) | SETTLED (forced by F.020402-4/-5) | B5.01.01 door op 1 regime |
| R.A20409-3 | Both cores take their clocks from one ladder: a pair (f_A, f_B) is possible only if f_A·a = f_B·b = F with a, b ∈ 1..8; a wished pair outside the ladder means a different PLL setting (a relock) | D1, D4; F.A20409-1 | 0 (a table lookup) [D] | a requested clock that no divider gives: the caller silently gets the next ladder value (today's core-B call returns the largest value ≤ its argument, § 5 E.A20409-3) | SETTLED (forced by F.A20409-1) | C4.01.01 clock handler (chooses from the ladder); C4.01.03 core-B operating point |
| R.A20409-4 | A change of REFDIV, FBDIV or POSTDIV happens in slow mode, so both cores and every PLL-select peripheral run at 24/(n+1) MHz for the window; a core-divider change needs no slow mode | F.020402-1, -7; A2.04.06 | S1 ≈ 2 pclk per write; S2 ≈ 10-20 µs; S3 ≈ 45-95 µs of slow running at Fref 24 [D] | a post-divider change in normal mode can emit a pulse of 1-2 VCO periods (≈ 2.3-4.6 ns at VCO 432): a core or peripheral clocked by it may fault | SETTLED (forced by F.020402-1, -7) | B5.01.01 door op 1 regime, B5.01.02 door op 2 divider |
| R.A20409-5 | A bank whose bus clock exceeds ~150 MHz needs its response bit set before the rise and may clear it only after the fall; the bank follows the clock of its own bus (SYSRAM0/1 and PMU-SRAM: core A; HIGHRAM0/1: core B), not the master's | F.A20409-2; A2.03.02 | 1 masked GRF write per crossing (≈ 2 pclk) · code ≈ 16 B [D] | a single-cycle SRAM above its rated clock: silent data corruption (see C.A20409-1) | SETTLED (forced by A2.03.02's facts) | B5.01.01 door op 1 (both cores' response bits in one operation); C4.01.01 |
| R.A20409-6 | Clock consumers are re-derived when their source changes: pclk consumers (I2C, PWM, WDT, TIMER on pclk) on every pclk change; MSHC on every PLL-output change; hclk consumers (VOP timing, DMAC1 hold margins, USB HS floor) on every core-A change; nothing audio on any system-PLL change | D9; F.A20409-16 | per switch: ≈ 5-10 APB writes (≈ 10-20 pclk) + the WDT re-arm [D] | wrong I2C bit rate, backlight flicker or wrong brightness, watchdog period off by the pclk ratio (up to 8× for ÷8 → ÷1), card clock above its mode's limit | SETTLED (forced by F.A20409-2, D9) | C4.01.01 clock handler (re-time list), B5.01.01/02 (writes); C10.04 watchdog re-arm |
| R.A20409-7 | Core A's clock bounds what DMAC1 can guarantee: the I2S hold margin at 192 kHz falls to 2× at f_A ≈ 43 MHz and 1× at ≈ 21.5 MHz; a USB HS session needs hclk ≥ 48 MHz | D9, D10 | 0 as a fact; the chosen minimum is C's (it keeps core A ≥ 48 MHz in those states: ≈ 0.05-0.15 mA more than 24 MHz [U], test T.A2.908-W) | I2S underrun (audible), USB HS transfers failing | SETTLED (forced by D9; the 2× margin is C7's rule) | C7.02 output DMA (hold bound), C9.02 USB session, C4.01.01 (floors) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.A20409-1 | A relock raises the PLL output while core B keeps its divider (e.g. 200 → 400 MHz with core B ÷2) | core B's new clock is computed inside the same operation; HIGHRAM response bits set before, or core B's divider raised before normal mode | T.A2.901-W (Q1) for the margin; a host test of the operation for the order |
| E.A20409-2 | A point exactly at 150 MHz | single-cycle if Q1 shows margin; the threshold comparison must not switch the response cycle on at exactly 150 | T.A2.901-W |
| E.A20409-3 | A caller asks for a core-B clock that is not on the ladder (a need of 100 MHz on a 144 MHz PLL) | the lowest ladder value ≥ the need (144), or a refusal if above the single-cycle bound without the bits | host test of the core-B clock call |
| E.A20409-4 | Core A lowered to 36 MHz by a hard-coded slow-down while the PLL gives 144 | levels come from the held table, with pclk chosen so the I2S margin holds | host test; T.A2.908-W |
| E.A20409-5 | VCO 400 set with REFDIV 6 | the same VCO with REFDIV 3 (Fref 8) halves the lock bound at the same power | T.02.156-W (Q3) |
| E.A20409-6 | A point that needs usb480m for a core (e.g. 480/4 = 120 MHz, decoupled from the PLL) | not used: usb480m exists only while the PHY runs (F.020403-20), costs mA-class PHY power and a stopped PHY stops the core | — |
| E.A20409-7 | A wished point in the infeasible list (the list below this table: 144 from VCO 400; A 144 with B 100; card 50 MHz clean on T-144; UART 921,600 within 2 % on T-144) | the table and the callers use only reachable values | — |

**Infeasible, in one list** [D]: 144 or 150 MHz from VCO 400 (133.3 is the nearest single-cycle value there); core A 144 with core
B 100 from one PLL; a core-B clock above ~150 MHz without the response cycle; any single-cycle point with more than ~150 MHz of
effective speed (a reference workload needing more, e.g. 162 MHz effective, needs a response-cycle point ≥ 250 MHz: T-500, T-288,
T-300, i.e. a relock from T-144 or running VCO 576 all the time); core A below ≈ 43-48 MHz during 192 kHz playback or with USB HS
started (R.A20409-7); a 50 MHz card clock with clean duty on T-144/T-148/T-150; decode on core B at 24 MHz with the PLL off for
anything heavier than the lightest formats (reference workloads in C4.01.01); core B from usb480m (E.A20409-6); UART 921,600 Bd
within 2 % on T-144 (−2.3 %; 1.5 MBd from the crystal is exact).

## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.A20409-1 | VCO 400 with REFDIV 3 / FBDIV 50 instead of 6 / 100 | lock bound 375 → 187.5 µs (est. 82 → 41 µs) at the same VCO and power | RAM 0 · code 0 (two constants) · cycles 0 · battery 0 | high [D] | none | pending in B5.01.01 (table data of today's T-200 while it stays the way back) |
| O.A20409-2 | VCO 432 (T-144) instead of VCO 400 | both cores single-cycle at 144 MHz; lock bound 62.5 µs (6× faster than today's 375 µs); every core change a divider write | battery +0.20 mW of PLL power (typ; +0.25 max) ≈ +0.06 mA at the cell [D] · RAM/code 0 | high [D]; SRAM margin [U] (T.A2.901-W) | Q1 | adopted by B5.01.01 / C4.01.01 (design around T-144 until device tests) |
| O.A20409-3 | Land on the next ladder step up instead of buying the exact step with a higher VCO | landing high costs 0.03-0.6 mW of idle (WFI) cycles; an extra VCO costs 0.9-1.3 mW continuously (PLL power is paid in every state) | requires core B to sleep (WFI) when idle; if it spins, landing high costs ≈ 2 mW and the conclusion flips | medium [D] (pJ per cycle from the energy model) | core B's idle loop is WFI | pending in C4.01.01 (slowest feasible *table*) and C3.06 dispatcher (idle = WFI) |
| O.A20409-4 | T-148 (VCO 444, Fref 12) or T-150 (VCO 450, Fref 6) instead of T-144 | core B +2.8 % / +4.2 % single-cycle | +0.08 / +0.12 mW PLL; lock bound 125 / 250 µs; margin below the TRM's "about 150 MHz" shrinks to 1.3 % / 0 % | low until Q1 [U] | T.A2.901-W shows ≥ 10 % margin above 148/150 MHz | pending in B5.01.01 (the way forward after Q1) |
| O.A20409-5 | POSTDIV-only switch T-144 ↔ T-432 (same VCO) for a response-cycle step at 216 MHz | a 140 MHz-effective core-B step without a relock | slow-mode window ≈ 10-20 µs; lock kept only if T.A2.904-W passes | low [U] | T.A2.904-W (Q4) | pending in C4.01.07 (switch classes) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.A20409-1 | HIGHRAM (or SYSRAM) contents read or written by the core | a bank clocked above its single-cycle bound without its response bit (E.A20409-1) | none by hardware (no ECC or parity, A2.03.06); only a checksum over the data or code notices | reload from storage; restart core B | R.A20409-5 |
| C.A20409-2 | core or peripheral state | a post-divider or bypass change in normal mode emits a short pulse (F.020402-7) | a fault, lockup or watchdog reset | reset | R.A20409-4 |
| C.A20409-3 | SRAM margin at an odd division | POSTDIV 3 or a ÷3 core divider gives an uneven duty cycle; its effect on the SRAM's timing margin is [U] | T.A2.902-W (Q2) | use an even path (T-576/4) for the top level | Q2 before relying on T-144's ÷3 path |
| C.A20409-4 | data on the card or the SD NAND | a 48 MHz card clock from an odd ratio (144/3, bypass) with an uneven duty cycle | CRC errors on the bus (the host counts them) | retry at 36 MHz clean | T.A2.905-W (Q5) before using 48 MHz |

## 8. Protection and security
Any code that can store to the CRU can change the PLL factors, the core dividers and the response bits (no privilege check on the
CRU; A2.04.08 lists the dangerous CRU writes). Changing the PLL while core B runs can corrupt HIGHRAM silently (C.A20409-1); setting
a VCO outside its range can stop both cores. The register-level defence is ownership: one set-up operation owns the PLL, both
dividers and both cores' response bits (B5.00.03 register-ownership table; B5.01.01 door op 1); the decision stays with the clock
handler (C4.01.01). Without an MPU this is structure, not isolation (B5.00.05 caller limits).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q1: single-cycle SRAM margin above 144/148/150 MHz per side (response bits off; step core A and then core B through VCO/3 = 144, 148, 156, 160, 164, 168 MHz; 10 s of march test over a free 32 KiB block + a known-answer CRC/FIR loop with code in the tested bank; WDT armed; result word in PMU-SRAM; repeat warm after 10 min of full load) | T.A2.901-W (related: T.01.104-W cycle counts at 144/150, T.01.106-W 30-min pattern test at 144) | error-free up to ≥ 160 MHz on both sides | first error below 158 MHz (144 then has < 10 % margin: T-136/T-140) | T-144 vs T-148/T-150; the 10 % rule |
| Q2: does an odd divider (POSTDIV 3 or CLKSEL0 ÷3) cost SRAM margin? Repeat Q1's failure search with the same core clock from VCO/3, VCO/4 (POSTDIV 2·2) and F/3 (CLKSEL0 ÷3) | T.A2.902-W | same failure frequency (± 1 step) | the odd paths fail ≥ 1 step lower | T-144 vs T-576/4 |
| Q3: lock time vs Fref (time APLL_CON1[10] from PD release at REFDIV 1, 2, 3, 6, same VCO family, with TIMER ch1) | T.02.156-W (existing test; A2.04.02) | 13.7 / 27 / 41 / 82 µs (328 Fref cycles ± 20 %) | not proportional to 1/Fref (keep the 1,500/Fref bound only) | S3 cost; D3's estimate row |
| Q4: does a POSTDIV change in slow mode keep the lock? (slow mode, POSTDIV1 3 → 1, read CON1[10] at once and after 1 µs) | T.A2.904-W | lock stays 1 | lock drops (S2 costs as S3) | whether T-144 ↔ T-432 is a cheap switch |
| Q5: card and SD NAND at 48 MHz from an odd CRU ratio (144/3, CLKDIV 0): read 1 GiB from each at 48 MHz (÷3) and 36 MHz (÷4), count data and response CRC errors | T.A2.905-W | 0 CRC errors at both | any CRC error at 48 MHz (36 MHz is then the T-144 high-speed clock) | storage speed on T-144 (+33 %) |
| Q6: core-B work at 144 MHz on the device vs the emulator (DSD64, FLAC 24/192 order 32, Opus + 5 bands; utilisation per 512-frame block) | T.A2.906-E (emulator) + T.A2.906-W (device) | U ≤ 0.70 for DSD64 and Opus + EQ; FLAC 24/192 ≈ 0.71 | U > 0.7 (T-148/150 or a response-cycle step needed) | which table C4.01.01 needs (reference workloads) |
| Q7: response-cycle factor on core B at 288 MHz (same decode at 144 single-cycle and 288 with bits 14/15) | T.A2.907-W | 288r ≈ 1.25-1.35 × the 144 throughput (r = 0.62-0.67) | < 1.15 × (a turbo step is not worth a relock) | D7's r for core B; OP-4 in C4.01.01 |
| Q8: is core A at 24 MHz worth it? Battery current at core A 48 vs 24, screen off, FLAC 16/44.1 | T.A2.908-W | 0.05-0.15 mA less at 24 | < 0.05 mA (drop the 24 MHz level) | the low core-A level |
| Q9: PLL power at VCO 432 vs 576 (cores fixed at 48/72 MHz from T-144 and from T-288, screen off, same playback) | T.A2.909-W | Δ ≈ 0.25-0.35 mA at the cell | Δ > 0.6 mA (T-288 out) or ≈ 0 (T-288's flexibility free) | F.A20409-14's model; T-144 vs T-288 |
| Is the datasheet's "3 µW/MHz" per MHz of VCO or of output? | none (Q9 measures the total) | — | — | ≤ 30 % of the PLL delta |
| VCC_PLL voltage on the board | A3.00 board supply facts (board inspection) | 3.3 V | 1.5-1.8 V (then the VCO maximum is 800 / 1,200 MHz; F.A20409-14's power figures change) | R.A20409-1's bound |

## 10. Cross-links
- Up: [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) — the PLL's formulas, ranges,
  glitches, lock and power facts this document builds on; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)
  — how both cores and the buses hang off `PLL_MUX_CLK`; [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)
  — the SRAMs' ~150 MHz single-cycle bound and the one-cycle penalty of the bit.
- Sideways: [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md) — the register order of a switch (slow
  mode for factors, watchdog re-arm before a rise and after a fall); [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md)
  — the T10 table of cross-core access costs per clock.
- Down: [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) — holds the chosen
  table as data and performs PLL and divider writes, with 200 MHz plus the response cycle as the documented way back;
  C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — sums stated needs and chooses
  both cores' point from the table; C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay
  — itemised switch costs and the handler's invariants I1-I11; F1.00.21 A clock need to an operating point
  — the journey from a stated need to a divider write.
- Decisions: R1.01.03 (C-3, core clock; closed: design around T-144 until device tests, 200 MHz the way back);
  the core-clock decisions with their consequences; R1.04.16 ADR-16 clock table T-144.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0 (ch3.5-3.10, fig.
3-2, 3-4, 3-6, ch3.7 CLKSEL0/1, ch9.3.1), DS-RKNanoD-1.8 (table 3-5 and notes, recommended operating conditions; preliminary
electrical tables), REC:M4D, REC:T10 2026-12-21/22, stock-V1.7.8, munix@8e4d7b4.
