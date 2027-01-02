# A2.24.02 The ACODEC audio PLL: I2S1's master clock

> A2.24.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How the audio PLL inside the ACODEC makes I2S1's master clock, which settings are good, how it must be programmed, and what breaks it.
One integer PLL from the 24 MHz crystal, VCO = 24 MHz · POSDIV / PREDIV, followed by an output divider whose **code is not a plain
divider** (3 → ÷5, 9 → ÷3, 0xA → ÷6); the CRU divides its output by 5 to make MCLK. It has **no lock bit**, so the wait after programming
is open-loop (TRM ≥ 200 µs; stock 5 ms). The VCO is usable only inside **~184-369 MHz**: stock's 176.4 kHz entry (564.48 MHz) plays
+0.68 % fast, its 64/128/11.025/22.05 kHz entries do not lock. Today's build replaces the 176.4 kHz entry by an in-range one (VCO
338.67 MHz, −63 ppm by design). **Two settings could cover all six played rates** (56.448 and 61.44 MHz with I2S MDIV 3/1/0), 176.4 kHz
exact, if MDIV 0 is allowed and clean (C-43). Because the PLL and crystal are the same as TIMER1's, a correctly locked entry is 0 ppm
against the kernel clock. The PLL must keep running until the DAC reports its power-down done (87-107 ms at every rate; a first run's 272.5 ms at 176.4 kHz was the
I2S clock at twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31 (M-202); corrected 86.9 ms).
Status: law and tables SETTLED; the two-entry plan and the lock wait open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022402-1 | One integer PLL clocked from `i_clk_sys` (24 MHz on the RKNanoD, PLLCFG0[4:3] = 2) or from the I2S SCLK (slave codec use), producing three families | [V] | RK-TRM-1.0 9.3.1 pp. 146-148; PLLCFG0-5 pp. 178-179 |
| F.022402-2 | F_out = F_in · POSDIV / (PREDIV · D(code)); VCO = F_in · POSDIV / PREDIV; POSDIV = PLLCFG2[7:0] << 3 \| PLLCFG1[2:0] (11 bits, 1..2047), PREDIV = PLLCFG3 | [V] | RK-TRM-1.0 9.3.1 formula; register pages |
| F.022402-3 | Family targets: 40.96 MHz (8 k family), 56.448 MHz (11.025 k), 61.44 MHz (12 k) | [V] | RK-TRM-1.0 9.3.1 table |
| F.022402-4 | D(code) (PLLCFG4[7:4]) is **not a plain divider**: 3 → ÷5, 8 → ÷9, 9 → ÷3, 0xA → ÷6. 44.1/88.2 kHz (code 3), 48 kHz (code 0xA), 96/192 kHz (code 9) play at the exact rate, which a plain divider would contradict. Proposed rule: bits 7:6 give ÷5/÷10/÷3/÷6 (00/01/10/11) times bits 5:4 ÷3/÷1/÷2/÷1, i.e. D ∈ {15, 5, 10, 30, 20, 9, 3, 6, 18, 12}; it fits every stock entry and the measurements on a sister player | [S] + [M REC:M7b] + [D rule] | REC:M7b; test T.A2.542-W |
| F.022402-5 | A second divider `PLL_CLK_DIV` (PLLCFG4[3:0], reset 5, never written by stock) makes `pll_clk_div` (12.288 / 11.2896 / 8.192 MHz) for the ACODEC's own I2S port | [V] | RK-TRM-1.0 I2SCKM p. 180 |
| F.022402-6 | The CRU's `clk_acodec_pll` is the PLL output **before** PLL_CLK_DIV: stock divides it by 5 in the CRU and gets exact rates (56.448 / 5 = 11.2896 MHz = 256 × 44.1 kHz); with PLL_CLK_DIV also in the path every rate would be 5 × too slow | [D from M REC:M7b] | REC:M7b |
| F.022402-7 | Fields: **PLLCFG0** 0x200 reset 0x14: 4:3 PLL_CLKIN_SEL (0 main clock, 1 main/2, 2 system 24 MHz, 3 I2S SCLK), 2 PLL_OUTDIV_EN, 1:0 VCO_BANDSEL (debug). **PLLCFG1** 0x204 reset 0: 7:6 PLL_RES_SEL (loop-filter resistor), 5:3 PLL_CUR_SEL (charge pump), 2:0 POSDIV[2:0]. **PLLCFG2** 0x208 reset 0x30: POSDIV[10:3]. **PLLCFG3** 0x20C reset 0x19: PREDIV. **PLLCFG4** 0x210 reset 0x65: 7:4 output-divider code, 3:0 PLL_CLK_DIV. **PLLCFG5** 0x214 reset 0: 2 PLL_RESET (keeps the registers), 1 PLL_TEST (VCO control-voltage check), 0 PLL_PWD | [V] | RK-TRM-1.0 pp. 178-179 |
| F.022402-8 | Reset state: PLLCFG5 = 0 → powered and out of reset; PLLCFG0 = 0x14 → 24 MHz input, output divider enabled; default dividers: VCO = 24 × 384 / 25 = **368.64 MHz**, code 6. So the PLL runs from power-on, clocked by clk_acodec, whose CRU gate also resets to enabled | [V reset values] + [D] | RK-TRM-1.0 pp. 178-179 |
| F.022402-9 | **No lock indicator** anywhere in ch9, no interrupt, no DMA: lock can only be waited for, or inferred from a measured frame rate (DMA blocks against TIMER1) | [V (absence)] + [M method] | RK-TRM-1.0 ch9 |
| F.022402-10 | TRM errata: the PLL example uses `PLL_PREDIV_BIT` and `PLLCFG5.PLL_OUTDIV_EN`, while the registers call it PLL_PREDIV and the output-divider enable is PLLCFG0[2]; the example sets `PLL_OUTDIV = 6` for 61.44 MHz from VCO 368.64 MHz (a plain ÷6), but stock reaches 61.44 MHz with code 0xA, it measures exact, and code 6 is ÷20 under the proposed rule: the example is wrong as printed | [V] + [M REC:M7b] + [D] | RK-TRM-1.0 pp. 146-147 vs 178 |
| F.022402-11 | Stock's PLL routine follows the manual's order (output divider off, reset, reference and dividers, power up, release, 5 ms, output on) and skips the PLL when the (family, index) pair equals the last call (the remembered pair starts as 8 kHz: a first-ever 8 kHz request would skip it, a latent fault) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022402-12 | Stock keeps three PLL tables, one per family (12 k, 11.025 k and 8 k) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022402-13 | Stock VCO per family: 184.32 / 368.64 / 737.28 MHz (8 k family), 141.12 / 282.24 / 564.48 MHz (11.025 k), 184.32 / 368.64 MHz (12 k) | [V stock V1.7.8] + [V RK-TRM-1.0 9.3.1] | STOCK-V1.7.8 |
| F.022402-14 | Stock's 176.4 kHz entry (VCO 564.48 MHz) plays at 177,606 Hz: +6837 ppm, +0.68 %, 11.8 cents; tempo +0.68 % (a 60-minute album ends 24 s early). 44.1, 48, 88.2, 96, 192 kHz are exact within ±15 ppm (the method's limit; both clocks derive from the same crystal) | [M REC:M7b] + [D] | REC:M7b |
| F.022402-15 | Usable VCO range ~184-369 MHz (a study of a sister player with the same chip); outside it 564.48 MHz runs +0.68 % fast (measured on the AP30), 737.28 MHz and 141.12 MHz fail | [S sister-player study] + [M REC:M7b] | REC:M7b |
| F.022402-16 | Phase-detector frequency f_PFD = 24 MHz / PREDIV: 960 kHz (PREDIV 25) for the 11.025/44.1/12/48/96 k entries, 480 kHz for the 8/16/32 k entries, 2.667 MHz for today's 176.4 kHz entry (PREDIV 9); the TRM gives no f_PFD limit | [V tables] + [U limit] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/clk/clk.c |
| F.022402-17 | Lock wait: TRM ≥ 200 µs; stock 5 ms (no poll); today's default 5 ms, adjustable down to 200 µs; in the emulator a re-clock takes 18 ms with a 0.5 ms wait vs 22 ms with 5 ms. On the device a set with the wait at ≈ 200 µs (the call took 205 µs), both at a cold start at 44.1 kHz and on a 44.1 → 48 kHz switch, showed no bit change in the 10 ms monitored afterwards, and the PLL registers read back as written (14 06 24 19 35 / 14 00 30 19 A5) | [V RK-TRM-1.0 9.3.1] + [V stock V1.7.8] + [V munix@8e4d7b4] + [E] + [M REC:T22 2027-01-01 item 9] | RK-TRM-1.0; MUNIX@8e4d7b4 clk.c; REC:T22 |
| F.022402-18 | Lock counts are known only for the **SoC** PLL, and the inputs differ: TRM 3.10.1 "digital lock count of 256 reference periods" vs DS V1.8 table 3-5 "1500 Fref cycles" worst case (at stock REFDIV 6: 375 µs; measured 82 µs on one device run). Whether the ACODEC PLL has any such counter is unknown | [V] + [V prelim] + [M REC:M4D] + [U] | RK-TRM-1.0 3.10.1; RK-DS-1.8 table 3-5; REC:M4D |
| F.022402-19 | PLL power is not documented; small analog PLLs at a few hundred MHz draw of the order of 1 mA [U, general]. Comparable figure for the SoC's own PLL: VDDHV 1 mA typical at VCO 1000 MHz, 10 µA powered down; its derived power ≈ 2.0-2.6 mW at the VCOs used (A4.01.01) | [U] + [V prelim RK-DS-1.8 table 3-5 note] + [D] | RK-DS-1.8 table 3-5; A4.01.01 |
| F.022402-20 | Today's audio-clock routine: ungates both clocks; reprograms the PLL only if the entry differs from the one it remembers (a static pointer, cleared at boot); follows the stock order with power-up before release; default 5 ms wait; MODE_CON[5] = 1, CLKSEL3 ÷ 5. Its table: 44.1 and 88.2 kHz → VCO 282.24 MHz code 3 (56.448 MHz); 48 kHz → VCO 368.64 code 0xA (61.44 MHz); 96 and 192 kHz → VCO 368.64 code 9 (122.88 MHz); **176.4 kHz → PREDIV 9, POSDIV 127, VCO 338.67 MHz, code 9 → 112.889 MHz, "63 ppm slow"** (replacing stock's 564.48 MHz entry) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c |
| F.022402-21 | Today: the PLL is never powered down when nothing plays (stock neither) (**MUNIX, not fixed**); the routine does not check that I2S0/I2S1 are stopped before retuning (its callers stop the stream first); it does not read the PLL back before skipping (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c |
| F.022402-22 | The ACODEC ADC path ran at 47,985-48,009 Hz from the PLL in the test images: the ACODEC's own I2S clocking is right | [M REC:M7c, REC:M7d] | REC:M7c, REC:M7d |
| F.022402-23 | Candidate exact 176.4 kHz settings at PREDIV 125 (f_PFD 192 kHz), untested: POSDIV 1764, VCO 338.688 MHz, code 9 (÷3), CRU ÷5, m 2 → MCLK 22.5792 MHz; or POSDIV 1176, VCO 225.792 MHz, code 3 (÷5), CRU ÷2, m 2. Lock and jitter at f_PFD 192 kHz unknown (a lower f_PFD typically means a narrower loop and more VCO phase noise left unsuppressed) | [D] + [U] + [S Gardner, *Phaselock Techniques*] | — |
| F.022402-24 | Energy inputs: the PLL's power is not given; a restart costs ≥ 200 µs lock (stock 5 ms) plus the DAC's power-up; the power-down order is DAC ramp mute → amp off → DAC power-down sequence → stop I2S1 and MCLK → **ACODEC PLL off** → DAC supply; a PLL that powers down while the player can start within seconds costs a lock wait on every resume | [U] + [D] | A4.00.01; C4.02.09 |
| F.A22402-1 | The CS43198's power-down (PDN_HP → PDN_DONE) took **86.9-95.4 ms at every rate** (44.1/48/88.2/96/176.4/192 kHz) from −40 dB and 107.4 ms at 48 kHz from −20 dB; at 176.4 kHz a first run with today's entry measured 272.5 ms because that entry's I2S divider is 1 instead of 2, so the I2S clock ran at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31); with the divider corrected, 86.9 ms (second run); with its external clocks stopped PDN_DONE never comes within 100 ms (chip home A3.01.04) | [M REC:T22 2027-01-01 item 8, second run 2027-01-01] + [S → A3.01.04] | REC:T22; A3.01.04 |

## 3. Derivation
**D1. Resolution and exactness.** Δf/f per POSDIV step = 1/POSDIV; at POSDIV ≈ 300 that is 0.33 % (5.8 cents), so exact audio clocks
must come from exact ratios, not from trimming [D from F.022402-2]. The ratios: **56.448 MHz = 24 × 294 / 25 / 5** (VCO 282.24 MHz,
code 3) and **61.44 MHz = 24 × 384 / 25 / 6** (VCO 368.64 MHz, code 0xA) [D]; both inside the VCO window and both measured exact
[F.022402-14/-15]. Today's 176.4 kHz entry: 24 × 127 / 9 / 3 = 112.888 889 MHz against the ideal 112.896 MHz (= 640 × 176.4 kHz) →
**−63 ppm** [D], inside the window (VCO 338.67 MHz) but not exact; at 176.4 kHz −63 ppm is 0.11 cents, inaudible, a 60-minute album ends
0.23 s late [D]. Because the PLL's reference is the same crystal as TIMER1, a locked entry's error is exactly its designed ratio error;
nothing drifts (A2.17.01 D10) [D]. The general solver (P, Q, o, c, m), the 5-power divisibility argument and the per-rate table are
C7.01.02 and C7.01.03.

**D2. One PLL setting per family.** With F_pll = 56.448 MHz and the CRU ÷ 5, MCLK = 11.2896 MHz = 64 × 176.4 kHz = 128 × 88.2 kHz = 256 ×
44.1 kHz, so I2S MDIV = 0 / 1 / 3 (D = 1 / 2 / 4, A2.23.02 D2) gives 176.4 / 88.2 / 44.1 kHz at 64 fs; with F_pll = 61.44 MHz, MCLK =
12.288 MHz = 64 × 192 k = 128 × 96 k = 256 × 48 k [D]. Two PLL entries therefore suffice for all six rates, 176.4 kHz becomes exact, and a
rate change inside a family needs no PLL re-lock, only the I2S restart [D]. What breaks it: (i) MDIV 0 passes the CRU's ÷ 5 output straight
through; an odd integer divider may not give a 50 % duty cycle [U], so SCLK high/low at 11.29 MHz could be 35/53 ns instead of 44/44 ns,
and the DAC's minimum SCLK high/low (16 ns) decides (A3.01.02); (ii) if MDIV must be even (the TRM feature list's "even number" reading),
MDIV 0 is invalid and 176.4 kHz needs F.022402-23's PREDIV-125 entries or today's −63 ppm entry — C-43.

**D3. Lock wait.** f_PFD = 0.96 MHz for the stock 44.1/48 entries [F.022402-16]. A lower comparison frequency (e.g. PREDIV 125 →
0.192 MHz) narrows the loop and lengthens lock in proportion; today's 176.4 kHz entry (2.667 MHz) is faster [D, general charge-pump PLL].
By analogy with a digital lock counter of N reference periods: N = 256 → 267 µs at 0.96 MHz (the TRM's "wait 200 µs" order of magnitude);
N = 1500 → 1.56 ms [D from F.022402-18] — FC-46. The device run with a ≈ 200 µs wait showed nothing wrong in the following 10 ms
[F.022402-17]; a wait that is too short shows only as a transient pitch/phase error in the first milliseconds of LRCK, which happens while
the DAC is muted and its port down, so its cost is risk, not audio [D]. The closing measurement is T.08.003-W.

**D4. Default and reset settings.** After SRST, SOFTRST3[0] or any reset that reaches the block, the PLL holds VCO 368.64 MHz, code 6,
PLL_CLK_DIV 5 [F.022402-8]. Under the proposed rule code 6 = ÷ 20 → 18.432 MHz → MCLK 3.686 MHz → with MDIV 3 and 64 fs a 44.1 kHz setting
runs at **14.4 kHz** (× 0.327, −19.4 semitones), a 48 kHz setting at 14.4 kHz (× 0.30) [D; the code-6 meaning S]. If code 6 were a plain
÷ 6 (the TRM example), the default would be 61.44 MHz and the 48 kHz setting would play right (T.A2.542-W).

**D5. Skip-if-same cache.** Stock and today skip reprogramming when the requested entry equals the last one [F.022402-11/-20]. After any
reset that reaches the ACODEC (watchdog, CRU global, SRST) or a stray write, the cache claims a setting the hardware no longer holds; if the
cache lives in RAM that survives a core-only reset, it is stale even when the ACODEC is untouched (SYSRESETREQ keeps the last family,
A2.24.01 E.022401-3) [D]. Stock's pair starts as "8 kHz", so a first-ever 8 kHz request would skip the PLL [F.022402-11]. Today's pointer
is cleared at boot (it lives in zero-initialised data). A cure that also covers stray writes: skip only after reading PLLCFG1-4 back and
comparing (4 APB loads ≈ 8 pclk ≈ 0.3 µs) — a read-back that differs from the reset values also proves the register clock is on (A2.24.01
D6) [D].

**D6. Reference select.** PLL_CLKIN_SEL = 3 references the PLL to the I2S SCLK, which is itself derived from this PLL through the CRU and
I2S dividers: a loop with no fixed reference; the frequency wanders or collapses [D]. 0/1 select an undocumented "main clock" [U]. Only 2
(24 MHz) is valid here.

**D7. Power-down order and the DAC's PDN time.** The DAC needs its clocks while it powers down: with stopped external clocks its PDN_DONE
never comes [F.A22402-1]. PDN_DONE took up to 107 ms at every rate (the first run's 272.5 ms at 176.4 kHz was the divider error of munix@8e4d7b4, fixed in munix@f475d31), so the PLL may be powered down
only after PDN_DONE, or after a bound that covers ≈ 107 ms; a longer bound (e.g. 300 ms) is margin [D]. Keeping the PLL powered while idle
costs its current (~1 mA order [U]) for all idle time; powering it down costs a lock wait (0.2-5 ms) before the first sample after a pause;
both hold if the PLL follows the analog hold time, which is seconds or more (C7.06.04, C4.02.09) [D]. Size of the gain: T.A2.539-B.

**D8. Supply and temperature.** A sagging AVDD (low battery, brown-out) shifts the VCO or loses lock → pitch drift before the reset [D];
temperature drift of the VCO is corrected by the loop while the VCO is in range [D]. Neither is flagged by hardware [F.022402-9]; the
played-rate measurement (C7.01.05) is the only detector (a > 100 ppm flag over the first 100 ms or a > 500 ppm fault over longer windows
are C7.01.05's choices).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022402-1 | The VCO locks properly only inside ~184-369 MHz; an entry outside plays off-pitch or does not lock | F.022402-14/-15 | 0 at run time; a build-time check of each entry | wrong pitch (+0.68 % measured) or no lock | WORKING (range from a sister player + one AP30 point) | C7.01.03 rate table (builder-computed entries); B5.01.03 door op 3 |
| R.022402-2 | Retuning the PLL moves every consumer's clock at once through a re-lock glide; every consumer (I2S1 and I2S0 XFER = 0) must be stopped first | F.022402-21, D2 | 2 APB loads per retune | a frequency glide and a wrong rate while the loop re-locks, heard | SETTLED (forced by F.022402-1, RK-TRM-1.0 9.3.1) | B5.01.03 door op 3 (refuses while XFER = 1); C7.01 audio clocks |
| R.022402-3 | The output must be disabled while the dividers change and the PLL reset/powered in the TRM order, with the lock wait (no lock bit) before the output is enabled; PLLCFG4[3:0] stays 5 and PLL_CLK_DIV is not in the CRU path | F.022402-7/-11/-17, D3 | ~24 B table per entry · ~20 APB accesses + the wait (200 µs-5 ms) per retune | an unlocked clock at start; every rate 5 × slow if the wrong divider is used | SETTLED (order forced by the TRM); wait WORKING (FC-46) | B5.01.03 door op 3 |
| R.022402-4 | After any reset that reaches the ACODEC, or a stray write, a remembered "last entry" is wrong; a skip is safe only after a read-back of PLLCFG1-4 matches (which also proves the register clock is on) | D5, F.022402-11 | 4 B · ~24 B · 4 APB loads ≈ 0.3 µs per request | a reset PLL believed set: 44.1 kHz plays at 14.4 kHz | SETTLED (forced by F.022402-8 and D5) | B5.01.03 door op 3 |
| R.022402-5 | Only the 24 MHz reference (PLLCFG0[4:3] = 2) gives a fixed loop; VCO_BANDSEL, PLL_TEST and PLLCFG4[3:0] have no product use | D6, F.022402-7 | 0 | no fixed reference, no lock, or 5 × slow | SETTLED (forced by F.022402-7) | B5.00.03 register-ownership table |
| R.022402-6 | One PLL serves one rate family at a time across all consumers (I2S1 playback, I2S0 capture) | F.022402-1, A2.24.01 D2 | 0 | one consumer at the wrong rate | SETTLED (forced by F.022402-1) | C7.01 audio clocks (arbitration) |
| R.022402-7 | The DAC needs its clocks until it reports PDN_DONE (87-107 ms at every rate); the PLL may be powered down (PLLCFG0[2] = 0, PLLCFG5 = PWD \| RESET) only after that, and a powered-down PLL costs a lock wait at the next start | D7, F.A22402-1, F.022402-24 | 0 · ~16 B · ≈ 107 ms wait at power-down (up to a longer margin bound, e.g. 300 ms) · saves ~1 mA order [U] while idle | the DAC never finishes its power-down (a later start finds it in a bad state); or ~1 mA for all idle time | WORKING (gain by T.A2.539-B) | C7.06.04 analog hold; C4.02.09 analog hold lever; B5.01.13 door op 13 |
| R.022402-8 | Lock and lock loss are invisible (no bit); only a measured frame rate shows a bad entry, a brown-out or a lost lock | F.022402-9, D8 | 8 B · ~60 B · one TIMER1 read per DMA block | silent pitch errors | SETTLED (forced by F.022402-9) | C7.01.05 played-rate measurement |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022402-1 | first stream after boot with a "skip if same" cache | the cache is cleared at boot; reprogram unconditionally once (R.022402-4) | — |
| E.022402-2 | family switch 44.1 ↔ 48 while I2S runs | a glide + wrong rate during lock: stop I2S first (R.022402-2) | — |
| E.022402-3 | the PLL fails to lock (an out-of-range entry, bad filter bits) | a wrong or unstable rate with no indicator: build-time VCO check (R.022402-1), run-time rate measurement (R.022402-8) | T.08.003-W |
| E.022402-4 | 176.4 kHz content | stock's entry +0.68 % [M]; today's entry −63 ppm by design [D]; exact with the 88.2 kHz entry and MDIV 0 once T.A2.540-W passes, else F.022402-23's entries (T.03.107-W) | T.A2.540-W |
| E.022402-5 | unsupported rates (64, 128, 11.025, 22.05 kHz) | wrong / no lock with stock entries: refuse or convert (C7.01.04); 11.025/22.05 k could reuse VCO 282.24 MHz with m 16/8, 64 k VCO 368.64 code 9, 128 k VCO 245.76 code 9 [D] | — |
| E.022402-6 | clk_acodec gated while I2S0/I2S1 use the PLL | loss of reference: gate only in the power-down state (O.022402-3) | — |
| E.022402-7 | battery low / brown-out | a VCO shift or lock loss → pitch drift before the reset; the brown-out class is C10.02.01's; the rate check detects it | — |
| E.022402-8 | temperature change | corrected by the loop with an in-range VCO; nothing to do | — |
| E.022402-9 | I2S0 capture and I2S1 playback at once | both need the same family; only rates of one family together (R.022402-6) | — |
| E.022402-10 | USB DAC mode | the RK audio path is idle: the PLL can be powered down for the whole session (R.022402-7) | T.A2.539-B |
| E.022402-11 | SoC PLL or core-clock change while playing (today's 200 ↔ 50 MHz step; the planned divider steps; a SoC PLL relock) | no effect on the audio PLL (a separate PLL, a separate reference gate) | — |
| E.A22402-1 | power-down at 176.4 kHz | the DAC's PDN_DONE takes 86.9 ms as at the other rates once the I2S divider is right (272.5 ms with the divider error of munix@8e4d7b4, fixed in munix@f475d31): keep the clocks until PDN_DONE (R.022402-7) | T.A2.541-W: answered (REC:T22 second run) |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022402-1 | Two PLL entries only (56.448 and 61.44 MHz); rates within a family by I2S MDIV 3/1/0 | 176.4 kHz exact; no PLL re-lock between 44.1/88.2/176.4 or 48/96/192 | −2 entries (−48 B) · 0 · −1 lock wait per in-family change · 0 | medium | T.A2.540-W (C-43) | open: C7.01.03 rate table |
| O.022402-2 | The PLL powered down when idle and during USB DAC mode | the PLL's current (~1 mA order [U]) for all idle time | 0 · ~16 B · a lock wait (≥ 0.2-5 ms) at the first sample after a pause · −~1 mA [U] | medium | T.A2.539-B for the size | deferred: C4.02.09 analog hold |
| O.022402-3 | Gate clk_acodec (CLKGATE0[14]) while the PLL is powered down | removes the 24 MHz toggling into the block | 0 · ~8 B · 2 masked stores · −µA [U] | medium | R.022402-7 | deferred: C4.02.07 gate masks |
| O.022402-4 | Lock wait 0.5 ms (or 200 µs) instead of 5 ms | ~4.5 ms per family change [E] | 0 · 0 · −4.5 ms · 0 | medium (one device run at ≈ 200 µs showed nothing wrong) | T.08.003-W (FC-46) | open: B5.01.03 door op 3 |
| O.022402-5 | Skip the PLL within a family (44.1 ↔ 88.2 only change MDIV) | saves the lock wait | 0 · 0 · −1 lock wait · 0 | high | — | adopted, built @ munix@8e4d7b4 (entry compare) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022402-1 | audio clock | `PLLCFG5.PLL_PWD` = 1 or `PLL_RESET` = 1 while playing: the PLL output stops → MCLK stops → SCLK/LRCK freeze, the DAC loses its frame clock, the I2S FIFO stops, the DMA stalls with no underrun flag (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | a DMA-progress watchdog (A2.23.04); a PLLCFG5 read-back | reprogram + lock wait + stream restart | owner-only writes; read-back of PLLCFG0/5 (2 APB loads) |
| C.022402-2 | audio frequency | `PLLCFG1-4` changed while playing: a glide while the loop re-locks, then a new rate; one POSDIV step at 294 = 0.34 % = 5.9 cents; a code change moves the rate by the code ratio (3 → 0xA: ÷5 → ÷6 = −3.2 semitones); wrong PLLCFG1[7:3] (loop filter, charge pump) → slower lock, more jitter, or no lock [D, generic charge-pump PLL] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | the measured rate | rewrite + restart | as C.022402-1; R.022402-4 read-back |
| C.022402-3 | reference | `PLLCFG0.PLL_CLKIN_SEL` = 3 or 0/1: a self-referenced loop wanders or collapses; an unknown reference (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | the measured rate | rewrite | R.022402-5 |
| C.022402-4 | output | `PLLCFG0.PLL_OUTDIV_EN` = 0: the output is gated, as C.022402-1 (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | as C.022402-1 | as C.022402-1 | as C.022402-1 |
| C.022402-5 | VCO band / test | `VCO_BANDSEL` / `PLL_TEST`: the VCO in the wrong band → no lock; TEST probably loads the loop-filter node [U] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | the measured rate | rewrite defaults | never written (R.022402-5) |
| C.022402-6 | the whole PLL setting | `ACODEC_SRST` = 1 or `CRU_SOFTRST3[0]` = 1: the PLL to defaults (D4: 44.1 kHz plays at 14.4 kHz, −19.4 semitones) or stopped while held [U] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | the measured rate | reprogram (cache invalid: R.022402-4) | never written; single-owner CRU |
| C.022402-7 | reference clock | `CRU_CLKGATE0[14]` clk_acodec = 1: the VCO drifts to its free-running end, lock lost, MCLK wrong or stopped (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | the measured rate | ungate + reprogram | single-owner CRU (A2.04.08) |
| C.022402-8 | MCLK source | `CRU_MODE_CON[5]` = 0: I2S1 MCLK from the 24 MHz oscillator (−14.8 semitones at 44.1, A2.23.02 D6) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | the measured rate | rewrite | single-owner CRU |
| C.022402-9 | driver cache | the "last programmed entry" disagrees with the hardware after a reset or stray write (D5) | a read-back before a skip | reprogram | R.022402-4 |

No persistent state: the PLL registers reset on power loss.

## 8. Protection and security
Reach: any code that can form 0x4009xxxx or the CRU window (A2.24.01 § 8). Worst effects: audio denial of service (clock stopped),
pitch/tempo change (a code change is −3.2 semitones, a reset −19.4), all recoverable by reprogramming; nothing here reaches the ear at a
higher level than the stream itself (a wrong clock changes pitch, not amplitude), but a stopped or self-referenced clock can make the DAC
show its clock-fault behaviour (A3.01.10). Containment: kernel-only ACODEC and CRU (software confinement); PLL read-back (detection); the
played-rate measurement (detection of everything a read-back misses: lock loss, brown-out). Weakest path: kernel bugs and core-B code.
Persistence: none.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022402-1 | T.A2.540-W (device, trial image): play the rate measurement at 176.4 kHz with PLL entry 0x06/0x24/0x19/code 3 and CKR MDIV 0 | 176,400 Hz ± 15 ppm, no CS43198 ASP error for 10 min | a wrong rate, ASP errors, or audible bit errors (duty cycle too skewed) | C-43; O.022402-1; E.022402-4 |
| Q.022402-2 | T.A2.539-B (meter): idle player, screen off: PLLCFG5 = 0 vs PLLCFG5 = PWD | ≥ 0.3 mA difference [U] | < 0.1 mA (O.022402-2 not worth a lock wait) | R.022402-7, O.022402-2 |
| Q.022402-3 | T.08.003-W (device): after a family switch start I2S at 0.1 / 0.2 / 0.5 / 5 ms and measure the first 50 ms of frame rate | stable within 0.5 ms | the rate settles later than 0.5 ms | FC-46; O.022402-4; R.022402-3 |
| Q.022402-4 | T.A2.542-W (device): program VCO 368.64 MHz with code 6, CRU ÷ 5, I2S MDIV 3, TSD 63; measure the frame rate | 14.4 kHz (÷ 20: 18.432 MHz / 5 / 4 / 64) | 48 kHz (a plain ÷ 6, the TRM example) | F.022402-4/-10; D4 |
| Q.022402-5 | T.03.107-W (device): PREDIV 125, POSDIV 1764, code 9, CRU ÷ 5, MDIV 1 (m 2); measure the rate and listen/measure jitter-related noise | 176,400 Hz ± 15 ppm, clean lock | no lock or audible jitter at f_PFD 192 kHz | C-43 fallback (F.022402-23) |
| Q.A22402-1 | T.A2.541-W (device): repeat the DAC power-down timing at 176.4 kHz five times with today's entry and once with stock's. **Answered (REC:T22 second run):** with the entry's I2S divider corrected, 86.9 ms like the other rates; the 272.5 ms was the entry (the I2S clock at twice the rate), not the rate | 87-107 ms like the other rates (observed) | — | R.022402-7, F.A22402-1 |

## 10. Cross-links
- Up: [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](01-block.md) — registers, clocks, resets; [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](../../physics/03-clocks-and-oscillators/02-plls.md) — the PLL law, lock and loop bandwidth; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — MODE_CON[5], CLKSEL3; [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — PDN_DONE needs running clocks; [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) — SCLK high/low minimum.
- Down: C7.01.02 PLL chain and exact rates — the solver; C7.01.03 The rate table — the entries; C7.01.04 Rates the DAC cannot take — refuse or convert; C7.01.05 Measuring the rate actually played — the only lock detector; C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier and C4.02.09 Analog hold — when the PLL may go down; [B5.01.03 Audio clock: the ACODEC PLL per rate family (door operation 3)](../../startup/07-door-operations/03-audio-clock.md) — PLL programming behind the door; C1.01.20 Audio PLL and the rest of the codec block — the contract.
- Sideways: [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../23-i2s/02-framing-and-formats.md) — MDIV and the CRU ÷ 5; [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md) — start with the DAC muted; [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) — the PLL and TIMER1 share the crystal; C10.02.01 PLL loss of lock.

## 11. Sources

### Public sources
- RK-TRM-1.0 9.3.1 (pp. 146-148), pp. 178-180, 3.10.1; RK-DS-1.8 table 3-5 ([V prelim]).
- MUNIX@8e4d7b4: soc/rknanod/clk/clk.c (audio PLL routine and table).
- STOCK-V1.7.8 (the PLL routine and its three tables).
- REC:M7b, REC:M7c, REC:M7d, REC:M4D, REC:T22 (2027-01-01, items 8, 9).
- Gardner, *Phaselock Techniques* [S].
