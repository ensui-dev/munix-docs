# A3.01.05 CS43198: clocking and sample rates

> A3.01.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** where does the DAC get its clocks, which rates can it take, and what do the two unrelated clock domains mean?
**Answer:** the DAC converts on its own crystal Y2 (24.576 MHz, direct XTAL mode); the SoC's audio PLL supplies SCLK/LRCK as the I2S
master, an unrelated clock. The DAC's rate register (`ASP_SPRATE`) has codes only for 32, 44.1, 48, 88.2, 96, 176.4, 192, 352.8 and
384 kHz, and the code is needed in slave mode too: **8-24 kHz and 64/128 kHz cannot be played as such** and must be converted by a whole
number on core B or refused. An inexact 176.4 kHz is a SoC-side PLL question, not the DAC's. Stock declares `MCLK_INT` = 22.5792 MHz for
a crystal marked 24.576 MHz: an open mismatch.
**Status:** rate codes SETTLED (data sheet); MCLK_INT mismatch and slip behaviour WORKING (tests below); the 176.4 kHz clock OPEN C-43;
the conversion targets WORKING C-44. The SoC-side PLL rows live in C7.01.02 PLL chain and exact rates.



## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030105-1 | Stock selects direct XTAL mode: `0x010006` = 0x04 (`MCLK_SRC_SEL` = 00, `MCLK_INT` = 1 = "internal MCLK is 22.5792 MHz"), crystal bias `0x020052` = 0x02 (15 µA) | [V stock V1.7.8 (set-up steps 2, 15); V DS1156F2 § 7.1.6 p. 97, § 7.1.11 p. 98] | `DS:CS43198` · `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030105-2 | Y2 is marked 24.576 MHz; for 24.576 MHz the data sheet expects `MCLK_INT` = 0 | [M board photo (marking); V DS1156F2 § 7.1.6 p. 97, Table 4-3 p. 36] | `DS:CS43198` · `BOARD:recon` |
| F.030105-3 | Table 5-1 lists bias 0x06 for River's 24.576 MHz crystal, **0x02 for NDK NX2016SA (both 22.5792 and 24.576 MHz)**, 0x04 for TXC; so 0x02 is right if Y2 is an NDK NX2016SA-class part. The `MCLK_INT` mismatch stands | [V DS1156F2 Table 5-1 p. 55, Table 4-3 p. 36; D for the reading] | `DS:CS43198` |
| F.030105-4 | MUNIX writes `0x010006` = 0x04 or 0x00 from a `mclk_int` parameter, then waits 200 µs; the player passes `mclk_int` = 1 (as stock) and bias 0x02 | [V munix@8e4d7b4:drivers/cs43198/cs43198.c; services/player/player.c (`dac_start`)] | `CODE:munix@8e4d7b4` |
| F.030105-5 | The CS43198's own PLL (`0x03xxxx`) is never used by stock (its set-up routine has no caller) | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030105-6 | ASP is slave: SCLK/LRCK come from the SoC's audio PLL, a clock domain unrelated to Y2 | [V stock V1.7.8 (set-up step 7: slave); D for "unrelated" (two free crystals)] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030105-7 | `ASP_SPRATE` codes exist for 32, 44.1, 48, 88.2, 96, 176.4, 192, 352.8, 384 kHz; codes 1001-1111 are reserved; the register "must be programmed for both Master Mode and Slave Mode operation". No MCLK choice changes this; 64 and 128 kHz are missing | [V DS1156F2 § 7.1.7 p. 97; § 4.8.1 p. 39] | `DS:CS43198` |
| F.030105-8 | Of those, the SoC can make 32, 44.1, 48, 88.2, 96, 176.4, 192 kHz (its I2S goes to 192 kHz) | [V TRM V1.0 ch. 1 feature list p. 14-15; V DS1156F2 § 7.1.7 p. 97] | `TRM:RKNANOD-1.0` · `DS:CS43198` |
| F.030105-9 | Stock rate code per file rate: 44.1/22.05/11.025 → 1; 48/24/12 → 2; 88.2 → 3; 96 → 4; 176.4 → 5; 192 → 6; 8/16/32/64/128 → 0 (32 kHz) | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030105-10 | An open driver for another player with two CS43198 advertises 8 and 16 kHz but programs them with the 44.1 kHz code: no proof they sound right | [S (that driver's code as reported)] | `NOTES:research` |
| F.030105-11 | 176.4 kHz plays +0.68 % fast on the device with the stock PLL row (588/25), which asks for a 564.48 MHz VCO while every exactly-measured rate runs at 282-369 MHz | [M REC:M7b 2026-11-30; D for the VCO reading] | `REC:M7b` |
| F.030105-12 | No sample-rate converter is described for unrelated clocks; the ASP status bits EARLY/LATE count SCLKs per frame, so they cannot show slips; REC:M7b's clean status does not prove there are none | [V DS1156F2 § 4.8.9 p. 46; D for the consequence] | `DS:CS43198` |
| F.030105-13 | At 192 kHz the DAC's IIR filter requires MCLK_INT = 24.576 MHz | [V DS1156F2 § 4.13 p. 54] | `DS:CS43198` |
| F.030105-14 | The data sheet's power figures (Table 3-17) were taken with MCLK_INT = 1 (22.5792 MHz), MCLK_SRC_SEL = 00, in 44.1 kHz mode | [V DS1156F2 Table 3-17 p. 21 (conditions)] | `DS:CS43198` |
| F.030105-15 | In slave mode with MCLK_INT = 22.5792 MHz the data sheet wants DoP clocks synchronous to it; it says nothing for 24.576 MHz | [V DS1156F2 § 4.8.11 p. 46] | `DS:CS43198` |
| F.030105-16 | Jitter needed for 120 dB at 20 kHz: 8 ps; the conversion clock is the DAC's crystal, not the SoC's | [D: t_j = 10^(−120/20) / (2π · 20 kHz) = 8.0 ps] | `NOTES:research` |
| F.A30105-1 | Today's player clocks only 44.1, 48, 88.2, 96, 176.4 and 192 kHz (codes 1-6) and reports any other rate as not playable; its 176.4 kHz PLL row runs the VCO at 338.67 MHz, 63 ppm slow (at that commit the 176.4 kHz I2S divider was also 1, so the I2S clock ran at twice the rate; fixed in munix@f475d31) | [V munix@8e4d7b4:services/player/player.c (`rates`, `player_cant`); soc/rknanod/clk/clk.c (`audio_plls`)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. What "slave with its own crystal" implies.** The DAC samples SDIN on the SoC's SCLK but converts on Y2. Two free-running clocks
differ by their crystal tolerances (±20-50 ppm each [S]); without an ASRC the DAC must either follow LRCK (then the analog pitch follows
the SoC: a +0.68 % LRCK would give a 1006.8 Hz tone from a 1 kHz file) or resample to its crystal with occasional slips [D]. F.030105-12
means slips would be invisible to status polling. T.03.114-W decides which; REC:M7b's minutes without errors fit "follows LRCK" [M]. Breaks
if the DAC's internal MCLK is derived from SCLK in some mode not documented.

**D2. Rates without a code need integer conversion on core B.** The DAC has no code for them (F.030105-7); repeating samples puts images
into the audible band [D]. Whole-number factors reach supported rates (working position of C-44): 11.025/22.05 kHz ×4/×2 → 44.1 kHz;
12/24 kHz ×4/×2 → 48 kHz; 8/16 kHz ×4/×2 → 32 kHz; 64 kHz ×3 → 192 kHz. 128 kHz has no integer path to a rate ≤ 192 kHz (×3/2 is
fractional), and ÷4 to 32 kHz would cut the 16-20 kHz band, so it is refused [D]. Filter: polyphase FIR flat to ~0.45 of the file's
rate, image rejection 90 dB where affordable, 80 dB minimum; factors 2, 3, 4 can share one coefficient table; seek position and time count
in the file's frames. The filter design is C7.10.09 Rate conversion: integer ratios only.

**D3. 32 kHz natively.** `{32000, 40960000, 0x00, 0x60, 0x32, 0x8}`: VCO 368.64 MHz as at 48 kHz, ÷9, ÷5 = 8.192 MHz, MDIV 4,
`ASP_SPRATE` = 0; the ratio 768/50 equals 48 kHz's 384/25, so 0x00, 0x30, 0x19 with code 0x8 gives the same VCO with the reference
already proven: prefer it [D on the TRM's PLL fields]. Owned by C7.01.03 The rate table.

**D4. 176.4 kHz** is a SoC PLL question (C-43): 127/9 gives VCO 338.67 MHz, −63 ppm (ordinary crystal tolerance), f_PFD 2.67 MHz; 1764/125
gives exactly 338.688 MHz at f_PFD 192 kHz, for which the TRM gives no limit; a ÷1 divider would make it exact at a normal reference, if
the TRM's divider table holds [D]. The DAC side needs only code 5.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030105-1 | `ASP_SPRATE` must be written for every stream before the port is enabled, with one of the seven reachable codes; a file rate without a code must be converted (integer factor, C-44) or refused, never played with a wrong code. Which targets: choice in C7.01.04 Rates the DAC cannot take | F.030105-7..10, D2 | 7 B table · ≈ 40 B code [E] · one write (≈ 165 µs) per stream · 0 | wrong pitch or a silent / noisy DAC | SETTLED (forced by F.030105-7) for the code; WORKING C-44 for the targets |
| R.030105-2 | The DAC's MCLK is its crystal; the SoC's MCLK pin (GPIO1_0) is not used for the DAC | F.030101-9 ([A3.01.01 CS43198 DAC: identity and role on the board](01-identity-and-role.md)), F.030105-1 | 0 · 0 · 0 · saves 0.6-1.2 mA | an RF emitter and 0.6-1.2 mA for nothing | SETTLED (forced by F.030101-9) |
| R.030105-3 | Keep stock's `MCLK_INT` = 1 until T.03.108-W shows 0 plays all rates; if it does and CLKOUT reads 12.288 MHz, switch to 0 (needed for the IIR at 192 kHz) | F.030105-2, F.030105-13 | 0 · 0 · 0 · 0 | unknown internal timing vs IIR availability | WORKING |
| R.030105-4 | Clock slips cannot be detected from the ASP status; the played rate must be measured on the SoC side | F.030105-12; C7.01.05 Measuring the rate actually played | ≈ 16 B · ≈ 100 B code [E] · one DMA-position read per poll · 0 | silent pitch errors | SETTLED (forced by F.030105-12) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030105-1 | 8-24 kHz file (speech, old games) | integer conversion on core B (C-44) | T.03.105-W |
| E.030105-2 | 64 / 128 kHz file | 64 kHz ×3 to 192 kHz; 128 kHz refused (C-44) | T.03.105-W |
| E.030105-3 | 176.4 kHz | code 5 with an exact or −63 ppm PLL row; flagged inexact until C-43 closes | T.03.106-W, T.03.107-W |
| E.030105-4 | 352.8 / 384 kHz file | the DAC has codes, the SoC cannot clock them: decimate on core B or refuse | none (by construction) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030105-1 | One shared polyphase table for factors 2, 3, 4 | one table instead of three | the table size of the design in C7.10.09 · 0 · 0 · 0 | high | D2 | C7.10.09 Rate conversion: integer ratios only |
| O.030105-2 | 32 kHz with the proven 48 kHz VCO (0x00, 0x30, 0x19, code 0x8) | no new lock risk | 8 B table row · 0 · 0 · 0 | high | T.03.105-W | C7.01.03 The rate table |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030105-1 | pitch / speed of playback | wrong `ASP_SPRATE` or an inexact PLL row; no flag reports it | SoC-side rate measurement (R.030105-4) | re-clock with the right row | R.030105-1 |
| C.030105-2 | the DAC's clock state | MCLK source switched without the 150 µs wait | NAK | controller reset, re-write | [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) R.030102-5 |

## 8. Protection and security
None specific beyond the table: a hostile file can only ask for a rate; the player maps it through R.030105-1 (a table, no index from the
file without a check). K3 can mis-clock; the effect is wrong pitch, not harm, and nothing persists.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| 1 kHz at 8, 11.025, 22.05, 24, 32 kHz through the converter and the 32 kHz row | T.03.105-W | 1000 Hz ± 0.1 %, right song length | wrong pitch only at 32 kHz → PLL row; elsewhere → converter | R.030105-1 |
| 176.4 kHz with 127/9 | T.03.106-W | 176 389 Hz ± 20 | anything else → old row back | E.030105-3 |
| 176.4 kHz with 1764/125 at f_PFD 192 kHz | T.03.107-W | 176 400 Hz ± 15 ppm, no ASP error | > 100 ppm, drifting, NOLRCK | exact vs −63 ppm row (C-43) |
| MCLK_INT = 0 and the real crystal | T.03.108-W | read back 0x010006; CLKOUT (MCLK_INT/2) = 12.288 MHz; all six rates play with 0 | CLKOUT 11.2896 MHz (the part is 22.5792), or a rate silent/noisy with 0 | R.030105-3 |
| Does the pitch follow LRCK? | T.03.114-W | stock 176.4 kHz entry: 1006.8 Hz | 1000 Hz (the DAC resamples to its crystal; then look for slips) | D1 |
| Y2's maker and size | T.03.018-C | NDK NX2016SA-class → 0x02 listed | another maker → 0x04/0x06 | F.030105-3 |

## 10. Cross-links
- [A3.00.07 Clocks and crystals](../00-board/07-clocks-and-crystals.md) — Y2 and the board's other clocks.
- [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) — the physics behind the bias setting.
- [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md) — the SoC clock that drives SCLK/LRCK.
- C7.01.02 PLL chain and exact rates — which rates the SoC makes exactly.
- C7.01.03 The rate table — the PLL rows per rate.
- C7.01.04 Rates the DAC cannot take — what happens to a rate with no code.
- C7.00.02 Clock domains in the sound path — the two unrelated clocks in the audio path.
- C7.10.09 Rate conversion: integer ratios only — the converter's filter.
- [A3.01.08 CS43198: native DSD and DoP with unrelated clocks](08-dsd-and-dop.md) — DSD with the same clock split.
- [A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md) — the IIR's MCLK requirement at 192 kHz.
- [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) — OUT_FS and the other registers.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
