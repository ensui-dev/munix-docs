# A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)

> A2.23.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which serial formats and word lengths can the I2S block send, how are SCLK and LRCK made from MCLK, which values does the AP30 use, and
what does a wrong value in any framing or clock field do to the sound? The block sends I2S normal, left- or right-justified or PCM frames
with 16-32-bit words; on the AP30 I2S1 is **master, I2S normal, MSB first, 32-bit slots (VDW 31), 64 SCLK per frame, 24 significant bits
left-justified**, matched to the DAC's port set-up (the DAC's own crystal clocks the DAC; the SoC's MCLK pin is not needed). MCLK comes
from the **ACODEC PLL ÷ 5** in the CRU; SCLK = MCLK / D(MDIV) with D = 1, 2, 4, 6, …; LRCK = SCLK / 64. With the stock PLL entries five
rates play exactly and 176.4 kHz runs +0.68 % fast; today's entry for 176.4 kHz runs 63 ppm slow [D], though at munix@8e4d7b4 the I2S divider for that rate is 1 (F.A22302-1; fixed in munix@f475d31 (M-202)). Almost every framing field,
changed while the DAC listens, becomes a pitch change, a channel swap or loud noise; SoC CKP and the DAC's SCLK polarity are one setting.
Status: facts SETTLED by the TRM and device records; whether ÷ 1 is allowed (an exact 176.4 kHz) is open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022302-1 | Formats: **I2S normal** (Philips: MSB one SCLK after the LRCK edge, LRCK low = left), **left-justified** (MSB at the LRCK edge, LRCK high = left), **right-justified** (last bit at the LRCK edge), **PCM** with 0-3 SCLK delay after a frame-start pulse | [V TRM] | RK-TRM-1.0 ch13.3.1-13.3.7, figs. 13-4..13-10 |
| F.022302-2 | Valid data width 16-32 bits (`VDW`), MSB or LSB first (`FBM`), 16-31-bit data right- or left-justified in the 32-bit FIFO word (`SJM`), or two 16-bit samples packed in one FIFO word (`HWT` = 0 with `VDW` = 16: left in 15:0, right in 31:16) (register fields: [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-25) | [V TRM] | RK-TRM-1.0 ch13.4.2 TXCR |
| F.022302-3 | AP30 frame: 2 slots × 32 SCLK = **64 SCLK per frame**, 24 significant bits left-justified in each 32-bit slot; CKR TSD = 0x3F (stock and today) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/player/player.c |
| F.022302-4 | The DAC is programmed to the same frame (LRCK high 32 SCLK, period 64 SCLK, slot size 32, 24-bit samples) — DAC side in [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) | [V stock V1.7.8] + [V CS43198-DS] | STOCK-V1.7.8; CS43198-DS § 4.8 |
| F.022302-5 | In master mode the SoC drives SCLK, LRCK and SDO onto the board, plus optionally MCLK on the I2S1A_CLK pin (GPIO1_0). The receiver samples SDO on one SCLK edge, the SoC changes it on the other, chosen by `CKP` | [V TRM] | RK-TRM-1.0 CKR bit 26 |
| F.022302-6 | Stock configures the DAC "SCLK polarity inverted" (DAC register 0x040018 = 0x0C) and the SoC with CKP = 0 (drive on falling, sample on rising; every stock CKR value has bit 26 = 0); today's driver also writes CKP = 0 | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c |
| F.022302-7 | With the stock pairing there is no ASP error (EARLY/LATE/NOLRCK) at any rate up to 192 kHz | [M REC:M7b] | REC:M7b |
| F.022302-8 | The DAC runs as I2S **slave** with its internal master clock from its own crystal (direct XTAL mode); with GPIO1_0 (the SoC's MCLK pin) driven as a plain GPIO the sound goes on | [V stock V1.7.8] + [M REC:T24 2026-12-27] | REC:T24 |
| F.022302-9 | DAC slave-port limits used for the timing budget: SCLK ≤ 24.58 MHz, SCLK high/low ≥ 16 ns, SDIN setup 10 ns, hold 5 ns (home [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V CS43198-DS] | CS43198-DS table 3-18 |
| F.022302-10 | I2S1 MCLK path: xin24m → `clk_acodec` (CLKGATE0[14]) → ACODEC PLL; `CRU_MODE_CON[5]` acodec_pll_sel 0 = xin24m, 1 = PLL out → `clk_acodec_pll`; `CLKSEL3[15]` i2s1_pll_sel 0 = PLL_MUX_CLK (SoC PLL path), 1 = `clk_acodec_pll` → CLKGATE1[0] `clk_i2s1_src` → `CLKSEL3[6:0]` divider (÷ div + 1, reset 7); `CLKSEL3[9:8]` selects `clk_i2s1`: 0 = divider output, 1 = fractional divider (CLKGATE1[1] → FRACDIV_CON1), 2 = 12 MHz (xin24m / 2); `clk_i2s1` → CLKGATE1[3] → I2S1 `MCLK_I2S` (internal) → CKR.MDIV → SCLK → CKR.TSD → LRCK | [V TRM] | RK-TRM-1.0 fig. 3-2 p. 21, CLKSEL3 p. 31, MODE_CON pp. 28-29, CLKGATE0/1 pp. 37-38, fig. 3-3 |
| F.022302-11 | MCLK pin path: `CLKSEL3[12]` i2s1_out_sel (0 = clk_i2s1, 1 = 12 MHz) → CLKGATE1[2] `clk_i2s1_out` → I2S1A_CLK pad (GPIO1_0) (its use: [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md)) | [V TRM] | RK-TRM-1.0 fig. 3-2, CLKSEL3 |
| F.022302-12 | I2S0 has the same structure with CLKSEL4 (no out-select bit), FRACDIV_CON0, CLKGATE1[4..6], CLKGATE8[1] | [V TRM] | RK-TRM-1.0 ch3 |
| F.022302-13 | `FRACDIV_CON0/1` reset 0x0BB8EA60 = 3000/60000 = 1/20; the TRM wants the denominator ≥ 20 × the numerator and calls the fractional divider fit only for low clocks; unused by stock and today's code | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch3.10.2 p. 56, p. 36 |
| F.022302-14 | Fig. 3-2's legend distinguishes glitch-free and plain muxes, but which kind CLKSEL3[15] / [9:8] are cannot be read from the figure | [V TRM] + [U] | RK-TRM-1.0 fig. 3-2 legend |
| F.022302-15 | Stock and today's code set CLKSEL3 to ÷ 5 from the ACODEC PLL for every rate; today's code writes CLKSEL3 with mask 0x937F and MODE_CON[5] = 1 at every rate set-up | [V stock V1.7.8] + [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c |
| F.022302-16 | MCLK = F_pll / 5; SCLK = MCLK / D(MDIV); LRCK = SCLK / (TSD + 1); the TRM's MDIV table maps "2n, 2n+1 → 2n+2" and 0 → 1 | [V TRM] | RK-TRM-1.0 CKR pp. 271-272 |
| F.022302-17 | **TRM conflict on MDIV:** the field is named "mclk divider", its formula reads "Fmclk / Ftxsclk − 1", the table gives the even rounding with D(0) = 1, and the feature list says SCLK = MCLK / an **even** number 2..64 while the 8-bit field allows up to 256 | [V TRM] (all readings) | RK-TRM-1.0 p. 262, p. 271 |
| F.022302-18 | Today's player plays 44.1, 48, 88.2, 96, 176.4 and 192 kHz only and computes MDIV from MCLK / (64 · fs); the driver refuses an odd divider above 1 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/player/player.c; soc/rknanod/i2s/i2s.c |
| F.022302-19 | Rate table (D2 gives the rows): with the stock PLL entries 44.1, 48, 88.2, 96, 192 kHz measured exact within ±15 ppm; 176.4 kHz plays at **177,606 Hz (+0.68 %)** with VCO 564.48 MHz | [V stock V1.7.8] + [M REC:M7b] | REC:M7b |
| F.022302-20 | With the 16-bit packing (`VDW` = 15, `HWT` = 0) each 32-bit bus word carries both channels; whether the transmitter then sends each 16-bit word left-justified in a 32-bit slot when TSD = 63 (so a 24-bit DAC reads 16 valid bits + 8 zero bits, bit-exact for 16-bit audio) is untested | [V TRM] + [U] | RK-TRM-1.0 ch13.4.2; test T.A2.654-W |
| F.022302-21 | A core-A clock change (APLL or divider) does not move MCLK (it comes from the ACODEC PLL); pclk changes only the register port. Stock keeps I2S1 running through APLL changes and suspends only DMAC1 channels 0-4 around them; today's clock driver keeps the I2S channel running through core-clock changes | [V stock V1.7.8] + [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c |
| F.022302-22 | Level chain: the DAC's digital volume is applied after the I2S inside the DAC; at the set volume an I2S level of 0 dBFS came out at DAC −43 dBFS in the emulator attack study (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the DAC's highest output scale is 1.73 Vrms for a full-scale sine | [V CS43198-DS] + [S emulator study] | CS43198-DS |
| F.022302-23 | The SoC has no DSD port; DSD64 can only be sent as DoP in 24-bit PCM at 176.4 kHz (DSD64 stereo = 2 × 2.8224 Mbit/s = 705.6 KB/s of DSD bits, carried 16 bits per 24-bit word) | [V TRM] (no DSD mode) + [D] | RK-TRM-1.0 ch13.1 |
| F.022302-24 | Recorded observations: the stock 96 kHz MDIV choice looks odd but is right; stock's 64 kHz entry doubles LRCK on paper; stock's 176.4 kHz entry runs +0.68 % | [V stock V1.7.8] + [M REC:M7b] | STOCK-V1.7.8; REC:M7b |
| F.A22302-1 | Today's 176.4 kHz PLL entry: VCO = 24 MHz × 127 / 9 = 338.67 MHz, ÷ 3 → 112.888889 MHz, ÷ 5 → MCLK 22.5778 MHz, MDIV 1 (÷ 2) → SCLK 11.2889 MHz → LRCK 176,388.9 Hz = **63 ppm slow** (an even divider: it sidesteps C-43); not yet measured on the device. At munix@8e4d7b4 the player computes the I2S divider for this entry in integers as MCLK / (64 fs) = 1, so SCLK = MCLK and LRCK ≈ 352.8 kHz (C7.01.02 F.C70102-2); fixed in munix@f475d31 (M-202). The other five rates use the stock entries. The PLL lock wait is 5 ms by default (the TRM asks ≥ 200 µs; no lock bit) | [V munix@8e4d7b4] + [D] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c; test T.A2.540-W |

## 3. Derivation
**D1. Timing window at the DAC pins.** SCLK = 64 · fs [F.022302-3]; the SoC changes SDO on one edge and the DAC samples on the other
[F.022302-5], so the data must be stable within half a bit period: t_half = 1 / (2 · SCLK) = **177 ns at 44.1 kHz** (SCLK 2.8224 MHz)
and **40.7 ns at 192 kHz** (SCLK 12.288 MHz) [D]. That 40.7 ns must hold the SoC pad's output delay, the trace and the DAC's setup and
hold. With setup 10 ns + hold 5 ns [F.022302-9] the eye left is 40.7 − 15 = **25.7 ns** of tolerable skew between SCLK and SDIN; a
few cm of trace add < 1 ns at ~15 cm/ns [D]. Signal integrity is therefore not a kernel concern at any rate the SoC can produce
(192 kHz is its stated limit, [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-10); edge rates and ringing are [A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md). What would break it: a level
translator on the path ([A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)) adding several ns of propagation delay to SDO and SCLK unequally [U].

**D2. D(MDIV) and the rate table.** From the TRM table [F.022302-16]: D(0) = 1; D(n) = n + 1 for odd n; D(n) = n + 2 for even n ≥ 2 [D].

| fs (Hz) | F_pll (MHz) | MCLK (MHz) | stock MDIV → D | SCLK (MHz) | LRCK [D] | verdict |
|---|---|---|---|---|---|---|
| 44 100 | 56.448 | 11.2896 | 3 → 4 | 2.8224 | 44 100 | right; measured exact ±15 ppm [M REC:M7b] |
| 48 000 | 61.44 | 12.288 | 3 → 4 | 3.072 | 48 000 | right [M REC:M7b] |
| 88 200 | 56.448 | 11.2896 | 1 → 2 | 5.6448 | 88 200 | right [M REC:M7b] |
| 96 000 | 122.88 | 24.576 | 3 → 4 | 6.144 | 96 000 | right [M REC:M7b]; only an odd-looking choice |
| 176 400 (stock) | 112.896 nominal | 22.5792 | 1 → 2 | 11.2896 | 176 400 nominal | measured 177 606 Hz, +0.68 % (VCO 564.48 MHz outside the PLL's good range) [M REC:M7b] |
| 176 400 (today's entry, with the divider fixed in munix@f475d31) | 112.888889 | 22.5778 | 1 → 2 | 11.2889 | 176 388.9 | −63 ppm [D, F.A22302-1]; not measured |
| 192 000 | 122.88 | 24.576 | 1 → 2 | 12.288 | 192 000 | right [M REC:M7b] |
| 64 000 | 81.92 (VCO 737 MHz) | 16.384 | 1 → 2 | 8.192 | **128 000** | wrong by ×2 on paper [D]; VCO far out of range [S] |
| 128 000 | 81.92 | 16.384 | 1 → 2 | 8.192 | 128 000 | right on paper; same out-of-range VCO |
| 8 000 / 16 000 / 32 000 | 20.48 / 20.48 / 40.96 | 4.096 / 4.096 / 8.192 | 7→8 / 3→4 / 3→4 | 0.512 / 1.024 / 2.048 | right | not played today |
| 11 025 / 22 050 | 28.224 (VCO 141 MHz) | 5.6448 | 7→8 / 3→4 | 0.7056 / 1.4112 | right on paper | PLL does not lock [S] |
| 12 000 / 24 000 | 30.72 | 6.144 | 7→8 / 3→4 | 0.768 / 1.536 | right | not played today |

Pitch of the stock 176.4 kHz error: 1200 · log2(177,606 / 176,400) = **+11.8 cents** [D]; of today's entry with the fixed divider: 1200 · log2(1 − 63·10⁻⁶) = −0.11 cents,
inaudible [D]. Every other played rate is exact within ±15 ppm [M REC:M7b]. Which PLL entries to use, the VCO window and the two-entry
plan: [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md); which rates the player refuses or converts: C7.01.04 Rates the DAC cannot take.

**D3. MDIV = 0.** If D(0) = 1 holds [F.022302-16], SCLK = MCLK passes the CRU's ÷ 5 output straight through; an odd integer divider may
not give a 50 % duty cycle [U], so at 11.29 MHz SCLK high/low could be ~35/53 ns instead of 44/44 ns [D]; still above the DAC's 16 ns
minimum [F.022302-9], but it spends the eye of D1 unequally. If instead the feature list's "even only" [F.022302-17] holds, MDIV 0 is not a
valid setting. The fixed code (munix@f475d31) avoids the question with an even divider and a −63 ppm PLL entry [F.A22302-1]. Hence the flag in § 1 and test
T.A2.540-W.

**D4. CKP and the DAC's SCLK polarity are one setting.** The link works only if the SoC changes SDO on the edge the DAC does not sample
[F.022302-5/6]. Flip either side alone and the SoC changes SDO on the DAC's sampling edge: depending on pad + trace delay versus the DAC's
hold time the DAC reads the old bit (a one-bit shift: value × 2 with wrap, +6.02 dB, harsh above −6.02 dBFS) or random bits (wideband
noise up to full scale); worst at 192 kHz (40.7 ns window) [D]. The DAC's port checks count SCLK per LRCK, not bit timing, so nothing
flags it [D].

**D5. The SoC must be master and LRCK continuous while the DAC listens.** The DAC is a slave clocked from its own crystal [F.022302-8]:
the SoC is the frame-clock master, the SoC's MCLK output is not needed, and the two crystals are asynchronous (the DAC reconciles them:
[A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md)). A stopped LRCK is a DAC clock fault (NOLRCK); so the SoC side never stops or changes LRCK while the DAC is
unmuted (pipeline rule C7.06.06 LRCK runs whenever the DAC's port is up) [D].

**D6. What wrong framing values sound like** (numbers for the corruption table). Levels are on the **AES17 scale**: 0 dBFS = the RMS of a
full-scale sine (FS/√2); "dBFS" is the level at the I2S data, the ear gets it minus the DAC volume [F.022302-22]. Uniform noise on ±FS has
RMS FS/√3 = −4.77 dB re the full-scale peak = **−1.76 dBFS**. At the DAC's highest scale (1.73 Vrms for a full-scale sine, peak
2.45 V) that noise is 2.45 V/√3 = **1.41 Vrms ≈ 62 mW into 32 Ω, ≈ 118 dB SPL** for a 100 dB/mW headphone [D; sensitivity U; law
[A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md)]. What a wrong value in each field does [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**):
- **VDW 31 → 15 with SJM = 0** (low 16 bits of each word sent): for 24-in-32 left-justified PCM those are sample bits 7:0 at the slot's MSB
  → uniform noise on ±FS, **−1.76 dBFS RMS, peaks at full scale**; with HWT = 0 each FIFO word becomes a whole frame, so the stream
  advances at half speed and the right channel gets the real top halves of alternating L/R samples (−12 semitones, interleaved) [D].
  With SJM = 1 it is only a truncation to 16 bits (noise ≈ −98 dBFS) [D].
- **IBM normal → LJ/RJ**: the DAC (I2S mode) reads each slot one bit late: value × 2 mod 2^24, +6.02 dB, wrap distortion above −6.02 dBFS [D].
- **FBM = 1** (LSB first): the DAC's top bits receive the 24-in-32 word's zero low byte → small DC plus noise uniform on ±2⁻⁸ FS:
  20·log10(2⁻⁸/√3) = −52.9 dB re the FS peak = **−49.9 dBFS** [D]: quiet but wrong.
- **TLP flip**: left and right swapped (I2S normal: LRCK low = left) [V TRM CKR].
- **MDIV change**: frame rate × D_old/D_new: MDIV 3 → 1 at 44.1 kHz → 88.2 kHz LRCK, +12 semitones, the ring drains twice as fast; a DAC
  set for 44.1 kHz may flag or mute [D].
- **TSD 63 → 31** (64 → 32 fs): LRCK doubles at the same SCLK while VDW 32 > 16 bits per half frame; a DAC set for 64-SCLK frames reports
  a port framing error; what the transmitter shifts is undocumented [U].
- **MSS = 1** (slave): SCLK/LRCK pads become inputs; nothing drives them (the DAC is a slave) and their default pull-downs hold them low
  ([A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-11) → the DAC loses its clocks, the FIFO stops, the DMA stalls; if the pulls are off, floating lines can toggle and clock
  garbage into the DAC (loud bursts possible) [D].
- **CLKSEL3[15] = 0** while playing (SoC PLL path): e.g. 200 MHz / 5 = 40 MHz MCLK → 156 kHz LRCK for a 44.1 kHz stream, +21.9 semitones
  (at T-144's PLL 144 MHz: 28.8 MHz → 112.5 kHz, +16.2 semitones); **CLKSEL3[9:8] = 2** → 12 MHz → 46.9 kHz (+1.05 semitones); possibly with
  a glitch if the mux is not glitch-free [F.022302-14] [D].
- **MODE_CON[5] = 0**: `clk_acodec_pll` becomes xin24m → MCLK 4.8 MHz → 18.75 kHz LRCK for a 44.1 kHz setting (× 0.425, −14.8 semitones) [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

**D7. Core-clock independence.** Because MCLK is the ACODEC PLL ÷ 5 [F.022302-10/15], the audio clock survives every core/APB frequency
change [D from F.022302-21]; this holds at today's point (core A 200, pclk 25) and at every T-144 point (core A 144/72/36, pclk 36). What
pclk and the core clock do decide is the DMA's APB write time and the feed's hold margin ([A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) D5, the pclk floor and
the lowest core clock while 176.4/192 kHz plays).

**D8. DSD.** DoP needs 176.4 kHz for DSD64 [F.022302-23]. DoP markers survive a wrong LRCK (the data is bit-exact), but whether the DAC's
DoP detection accepts a 177.6 kHz frame rate (stock entry) is the DAC's question ([A3.01.08 CS43198: native DSD and DoP with unrelated clocks](../../board/01-cs43198-dac/08-dsd-and-dop.md)); today's −63 ppm entry (with the fixed divider) is within any
plausible detection window but unmeasured [D]. DSD256 would need 705.6 kHz DoP (2.82 MB/s), beyond the SoC's 192 kHz [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022302-1 | The DAC's slot is 32 bits with 24 significant: I2S1 TXCR = 0x0000001F (I2S normal, MSB first, VDW 31), so HWT/SJM are irrelevant; VDW is never switched per track (16-bit sources are shifted to 24-in-32 by the producer) unless the 16-bit packing (O.022302-1) is adopted as a whole after its test | F.022302-2/3, D6 | 0 · 0 · shift per sample on core B · 0 | −1.76 dBFS noise or half-speed interleaved audio on a wrong switch | WORKING | C7.01.01 I2S frame math |
| R.022302-2 | The DAC is a slave with 64-SCLK frames: CKR for I2S1 = MSS 0 (master), CKP 0, TLP = RLP 0, TSD = RSD = 63, MDIV per rate from MCLK / (64 · fs) | F.022302-3/6/16/18, D5 | 0 · 0 · 0 · 0 | see D6 per field | WORKING | C1.01.19 Sound port (I2S1) |
| R.022302-3 | SoC CKP and the DAC's SCLK polarity form one timing choice: they change only together, and only after T.A2.655-W | D4, F.022302-7 | 0 · 0 · 0 · 0 | one-bit shift (+6 dB, wrap) or full-scale noise, undetected | WORKING | [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) |
| R.022302-4 | The TRM gates TXCR and CKR by XFER (CKR's gate printed with "or", [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-27) and the clock muxes' glitch behaviour is unknown: TXCR, CKR, CLKSEL3 and MODE_CON[5] are written only while XFER = 0 (confirmed by readback); CKR is treated as writable during playback and covered by the readback R.022301-8 | F.022301-24/27, F.022302-14, D6 | 0 · 0 · 1 APB load per change · 0 | pitch change, glitch, noise | WORKING | C7.06.02 Rate switching: the sequence and its floor |
| R.022302-5 | Only the ACODEC PLL is independent of core-clock changes and exact for audio: CLKSEL3[15] = 1, MODE_CON[5] = 1, CLKSEL3[9:8] = 0 (integer divider), ÷ 5; the fractional divider and the 12 MHz source are never used for audio | F.022302-10/13/15, D7 | 0 · 0 · 0 · PLL power while playing | audio clock follows core-clock changes or is inexact | WORKING | C7.01.02 PLL chain and exact rates |
| R.022302-6 | A stopped LRCK is a DAC clock fault: XFER is stopped or the frame changed only after the DAC is muted | D5 | 0 · 0 · a mute ramp (ms) per stop · 0 | DAC clock fault (NOLRCK), pop | WORKING | C7.06.06 LRCK runs whenever the DAC's port is up |
| R.022302-7 | The achieved fs follows from PLL entry, ÷ 5, D(MDIV) and 64, and is not always the nominal rate (D2): every set-up's achieved fs must be known and a setting that is not exact flagged to the player | D2, F.022302-19, F.A22302-1 | 0 · ~40 B · a few multiplies per set-up · 0 | silent pitch error (+11.8 cents with the stock 176.4 kHz entry) | WORKING; 176.4 kHz OPEN C-43 | C7.01.05 Measuring the rate actually played |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022302-1 | 176.4 kHz content | the stock entry runs +0.68 % fast [M]; an exact 176.4 kHz needs the 88.2 kHz entry with MDIV 0 (if allowed) or a lower-PFD PLL setting; until then flag the error or resample | T.A2.540-W |
| E.022302-2 | 64 / 128 / 11.025 / 22.05 kHz files | wrong rate or no lock [D, S]: refuse or convert on core B (C7.01.04 Rates the DAC cannot take) | — |
| E.022302-3 | 16-bit sources | shifted to 24-in-32; VDW stays 32 (R.022302-1) | — |
| E.022302-4 | DSD content | DoP only with a verified 176.4 kHz clock (D8) | T.A2.540-W |
| E.022302-5 | Core-A clock change while playing | allowed: MCLK unaffected; keep pclk above the floor and core A above the lowest audio clock of [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) R.022303-5 | — |
| E.022302-6 | MDIV 0 with an uneven ÷ 5 duty (D3) | accept only after T.A2.540-W shows no port error and an exact rate | T.A2.540-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022302-1 | 16-bit packing for 16-bit sources (`VDW` = 15, `HWT` = 0) | RAM traffic, ring bytes and DMA beats halve; ring time doubles for the same RAM | 0 · a second frame set-up path (~100 B) · halves DMA beats · small gain; VDW switch only between streams (R.022302-1) | medium | T.A2.654-W (bit-exact slot placement at TSD 63) | deferred (test): C7.01.01 I2S frame math |
| O.022302-2 | SoC as I2S slave to the DAC (DAC port master) | SCLK/LRCK from the DAC's crystal: one clock domain, no SoC PLL jitter on the frame clock; the ACODEC PLL could be powered down while playing | one of the two rate families cannot come from a single crystal unless the DAC's own PLL is used (stock never uses it); which family depends on the crystal value (24.576 or 22.5792 MHz, not settled); a large design change | low | DAC PLL study | open: C7.08.01 Jitter: what the kernel can and cannot affect, [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md) |
| O.022302-3 | One PLL setting per family, rates within a family by MDIV 3/1/0 | 176.4 kHz exact, no PLL re-lock inside a family | MDIV 0 untested | medium | T.A2.540-W | deferred (test): owned by [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) O.022402-1 |

A 48-SCLK frame (24-bit slots) would cut SCLK by 25 % but keeps the 5⁴ divisibility problem and needs the DAC's slot size changed; 64 is
kept (C7.01.01 I2S frame math).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022302-1 | frame clocks | `CKR.MSS` = 1: clocks stop or garbage clocks (D6) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | readback; DMA progress | restart the stream | XFER gate (but the "or" ambiguity); readback R.022301-8 |
| C.022302-2 | bit alignment | `CKR.CKP` flip or the DAC polarity alone (D4) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none in hardware | restart with the matched pair | readback of CKR; R.022302-3 |
| C.022302-3 | channel order | `CKR.TLP` flip (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none | rewrite | readback |
| C.022302-4 | frame rate | `CKR.MDIV` change: +12 semitones at 3 → 1 (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | measured rate (DMA blocks vs TIMER, C7.01.05 Measuring the rate actually played) | rewrite + restart | readback; rate check per block |
| C.022302-5 | frame length | `CKR.TSD` 63 → 31: port framing error (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | DAC port error bits | rewrite + restart | readback |
| C.022302-6 | sample words | `TXCR.VDW` 31 → 15 if the gate fails: −1.76 dBFS RMS noise, peaks at full scale (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | readback | rewrite + restart | 32-bit slots, the TRM gate (T.A2.649-W), readback |
| C.022302-7 | bit position | `TXCR.IBM` normal → LJ/RJ: +6.02 dB, wrap (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | readback | as C.022302-6 | as C.022302-6 |
| C.022302-8 | bit order | `TXCR.FBM` = 1: DC + noise near −49.9 dBFS (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | readback | as C.022302-6 | as C.022302-6 |
| C.022302-9 | MCLK frequency | `CRU_CLKSEL3[15]` / [9:8] / [6:0] while playing: +21.9 / +1.05 semitones, maybe a glitch (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | measured rate | rewrite | change only while XFER = 0 (R.022302-4); CRU kernel-only ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)) |
| C.022302-10 | MCLK source | `CRU_MODE_CON[5]` = 0: −14.8 semitones (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | measured rate | rewrite | as C.022302-9 |

All are recoverable without a power cycle; none leaves persistent state. Ear-level bound: D6 and C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit.

## 8. Protection and security
Reach and defences of the block are in [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) § 8 (core-B code is the weakest path; no MPU). Specific to framing: the **loud** faults
are C.022302-1 (floating clocks), C.022302-2 (full-scale noise), C.022302-6 (−1.76 dBFS RMS, ≈ 118 dB SPL at the highest DAC scale with no
volume cut) and C.022302-7 (+6 dB with wrap); their acoustic level is bounded only by the DAC volume and the start cap
(C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back, C7.09.02 Start limit mechanism: the start clamp and the crash flag). The CKP/polarity fault (C.022302-2) is the one no register check can see on the DAC side,
so the SoC-side CKR readback (≈ 80 ns at pclk 25) is the only detection. The CRU fields (C.022302-9/10) are reachable through the CRU
window, which the clock manager owns ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)). Nothing persists. Residual: kernel bugs and core-B code.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022302-1 | T.A2.655-W (trial image): invert both CKP and the DAC's SCLK polarity together, 10 min at 192 kHz, compare a bit-exact test signal via the DAC's readback (if any), otherwise listen for errors | identical behaviour | errors appear (the stock pairing was chosen for timing) | R.022302-3; D1 margin |
| Q.022302-2 | T.A2.654-W: VDW 15, HWT 0, TSD 63; play a 16-bit bit-exact pattern; capture at the DAC or compare known words | 16 valid bits left-justified in each 32-bit slot, 8 zero bits: bit-exact | shifted or packed differently | F.022302-20, O.022302-1 |
| Q.022302-3 | T.A2.540-W (same test as [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) Q.022402-1): 176.4 kHz from the 88.2 kHz entry with MDIV 0, and today's −63 ppm entry with the fixed divider, each measured for 10 min | 176 400 Hz ± 15 ppm (MDIV 0) / 176 389 Hz (with the fix), no port error | wrong rate or port/bit errors | C-43, D3, F.A22302-1 |

## 10. Cross-links
- Up: [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) — register fields; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — CLKSEL3/4, MODE_CON; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE0/1; [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md);
  [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) — the PLL behind MCLK; [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../../physics/03-clocks-and-oscillators/03-clock-trees-and-dividers.md); [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md).
- Down: C7.01.01 I2S frame math — per-rate bandwidth and the choice of 64 SCLK; C7.01.02 PLL chain and exact rates — the exact-rate theorem; C7.01.03 The rate table; C7.01.04 Rates the DAC cannot take;
  C7.06.06 LRCK runs whenever the DAC's port is up; C1.01.19 Sound port (I2S1).
- Sideways: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) and [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md) — the DAC's port and clocking; [A3.01.08 CS43198: native DSD and DoP with unrelated clocks](../../board/01-cs43198-dac/08-dsd-and-dop.md); [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) and
  [A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md); C7.08.01 Jitter: what the kernel can and cannot affect; [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) — when these registers may be written.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch13 (13.1, 13.3.1-13.3.7, 13.4.2, CKR pp. 270-272, p. 262), ch3 figs. 3-2/3-3/3-4 (pp. 21-23), MODE_CON (pp. 28-29), CLKSEL3/4 (p. 31), FRACDIV0/1 (p. 36), CLKGATE0/1 (pp. 37-38), § 3.10.2 (p. 56).
- CS43198-DS — table 3-18, § 4.8.
- AES17 — dBFS convention (full-scale sine = 0 dBFS) ([S]).
- STOCK-V1.7.8 — rate/clock routine, DAC set-up table.
- MUNIX@8e4d7b4 — soc/rknanod/clk/clk.c, soc/rknanod/i2s/i2s.c, services/player/player.c.
- REC:M7b, REC:T24 (2026-12-27).
