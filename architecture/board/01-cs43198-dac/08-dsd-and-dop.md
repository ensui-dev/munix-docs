# A3.01.08 CS43198: native DSD and DoP with unrelated clocks

> A3.01.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** can the player send DSD to the CS43198 directly instead of converting it to PCM on core B?
**Answer:** the chip takes DSD up to 256 Fs on its separate DSD pins and DoP (24-bit frames, marker byte 0x05/0xFA; DSD64 in 176.4 kHz,
DSD128 in 352.8 kHz frames). The SoC has no DSD pins and its I2S stops at 192 kHz, so only **DoP64 at 176.4 kHz** is possible, and it must
reach the DAC bit-exact (no EQ, no gain; the DAC's own volume still works). The data sheet wants DoP clocks synchronous to MCLK_INT when
that is 22.5792 MHz and says nothing for 24.576 MHz; here they are unrelated. The working position keeps converting DSD to 88.2 kHz PCM;
DoP64 stays a later option, mainly to save core-B time, after the 176.4 kHz clock is exact.
**Status:** WORKING (PCM conversion the default); DoP feasibility unknown (T.03.110-W); the 176.4 kHz clock OPEN C-43.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030108-1 | DSD up to 256 Fs on separate pins (DSDA/SDIN2 pin 40, DSDB/LRCK2 pin 29, DSDCLK/SCLK2 pin 32); DoP on the ASP or XSP, 24-bit samples, DSD64 in 176.4 kHz and DSD128 in 352.8 kHz frames | [V DS1156F2 p. 1 (features), § 4.1.3 p. 25, § 4.8.11 p. 46, § 4.9 p. 47, Table 1-1 p. 6] | `DS:CS43198` |
| F.030108-2 | The SoC has no DSD output; its I2S goes to 192 kHz | [V TRM V1.0 ch. 1 feature list p. 14-15] | `TRM:RKNANOD-1.0` |
| F.030108-3 | "To use the DoP interface in Slave Mode, if MCLK_INT = 22.5792 MHz, the DoP interface clocks are required to be synchronous to MCLK_INT"; nothing is said for 24.576 MHz; the SoC's clock and Y2 are independent | [V DS1156F2 § 4.8.11 p. 46; D for the board] | `DS:CS43198` |
| F.030108-4 | The DAC's own volume works in the DSD path (it ramps at 1 dB/ms for DSD too) | [V DS1156F2 § 4.2.1 p. 27] | `DS:CS43198` |
| F.030108-5 | DSD64 → PCM on core B takes ~80 % of core B at 100 MHz (emulator figure) | [E emulator; S design review] | `NOTES:research` |
| F.030108-6 | 176.4 kHz played +0.68 % fast with the stock PLL row, so DoP64 first needs the exact or −63 ppm row (MUNIX uses the −63 ppm row; at munix@8e4d7b4 with an I2S divider of 1 at that rate, fixed in munix@f475d31) | [M REC:M7b 2026-11-30; V munix@8e4d7b4:soc/rknanod/clk/clk.c] | `REC:M7b` · `CODE:munix@8e4d7b4` |
| F.030108-7 | DoP markers: the 8 most significant bits of each 24-bit sample alternate 0x05 / 0xFA from sample to sample, the same in both channels; the lower 16 bits carry DSD, oldest bit first | [V DS1156F2 § 4.8.11 p. 46-47 (Fig. 4-25)] | `DS:CS43198` |
| F.A30108-1 | Today's player plays DSD by decoding it to PCM on core B; because that decode takes most of the core, it tells the DSP stages so and keeps its EQ off while DSD runs; it sends no DoP | [V munix@8e4d7b4:services/player/player.c (`dsp_heavy`)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Only DoP64 fits.** DoP128 needs 352.8 kHz frames (> the SoC's 192 kHz limit); native DSD needs pins the SoC does not have
[D F.030108-1, F.030108-2].

**D2. Why bit-exactness matters.** The DAC recognises DoP by the alternating 0x05/0xFA markers [V F.030108-7]; any gain, EQ, dither or
resampling destroys them and the DAC plays the frame as PCM: loud full-band noise [D]. So DoP bypasses the whole DSP chain and the IIR
([A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md)).

**D3. The clock condition.** If the DAC's DSD path needs its internal MCLK locked to the incoming frame rate, unrelated clocks give slips
(clicks) or mute; the data sheet's silence for 24.576 MHz leaves it open [D, F.030108-3].

**D4. What DoP64 would save and cost.** DSD64 = 2.8224 Mbit/s per channel; in DoP each 176.4 kHz frame carries 16 DSD bits per channel:
2 × 24-bit slots × 176.4 kHz, twice the I2S data rate of 88.2 kHz PCM [D]. Packing is a shift and an OR per sample (~100 B code) on core A
or B, against ~80 % of core B at 100 MHz for the PCM conversion [E F.030108-5] [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030108-1 | DSD can reach this DAC only as DoP64 at 176.4 kHz or as PCM converted on core B; which is the default is a choice (choice: C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost); the working position is 88.2 kHz PCM | F.030108-1, F.030108-2, F.030108-5 | 0 · 0 · ~80 % of core B at 100 MHz for DSD64 as PCM · core-B energy while DSD plays | — | WORKING |
| R.030108-2 | A DoP path must deliver the samples bit-exact (no sample-modifying stage at all) and may start only after the 176.4 kHz clock is exact (C-43) and T.03.110-W has shown DoP with unrelated clocks, with MCLK_INT decided (T.03.108-W) | D2, D3, F.030108-3, F.030108-7 | 0 · ≈ 100 B packing [E] · a shift and OR per sample · 0 | loud noise into the headphones | OPEN C-43 |
| R.030108-3 | The first DoP test runs at volume level 1 with no headphones on anyone's head | D2 | 0 · 0 · 0 · 0 | hearing damage if wrong | SETTLED (forced by D2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030108-1 | DSD128/256 file | PCM conversion on core B (or refuse if over budget) | none (C7.11.09 DSD: DSF, DSDIFF and DoP) |
| E.030108-2 | DoP stream with a broken marker sequence | the DAC drops to PCM: noise; the player must not emit partial DoP (e.g. after a seek mid-frame) | T.03.110-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030108-1 | DoP64 instead of DSD→PCM on core B | up to ~80 % of core B at 100 MHz freed for DSD64 | 0 · DoP packing (~100 B) · 2× the I2S data rate of 88.2 kHz PCM · saves most of core B's DSD energy | low | R.030108-2 | C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030108-1 | output (noise burst) | DoP words altered on the way | none on the SoC side | stop, fall back to PCM | R.030108-2 |

## 8. Protection and security
A hostile file can imitate DoP markers inside PCM; the DAC would then switch to DSD decoding of that PCM. The level stays bounded by the DAC
volume and nothing persists. Mitigation if it matters: the player sends DoP markers only when it chose the DoP path (PCM paths never produce
exact 0x05/0xFA runs except by content). Residual: content-borne marker runs in PCM (cost of masking: one AND per sample; not proposed).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| DoP with unrelated clocks (F.030108-3) | T.03.110-W | after the exact 176.4 kHz row: DoP DSD64 tone at the right frequency, no noise, with MCLK_INT 24.576 then 22.5792 | noise, mute or ASP errors | R.030108-2 |

## 10. Cross-links
- [A3.01.05 CS43198: clocking and sample rates](05-clocking-and-rates.md) — the clock split and the 176.4 kHz question.
- [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../../chip/23-i2s/02-framing-and-formats.md) — what the SoC's I2S can carry.
- C7.11.09 DSD: DSF, DSDIFF and DoP — the DSD decoder on core B.
- C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost — PCM conversion or DoP.
- [A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md) — off on the DoP path.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
