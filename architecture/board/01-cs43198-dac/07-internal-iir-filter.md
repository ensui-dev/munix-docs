# A3.01.07 CS43198: the internal IIR filter (a hardware EQ)

> A3.01.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** can the DAC's own programmable filter serve as an EQ, and what must software check before it writes coefficients?
**Answer:** the CS43198 has one first-order and three second-order IIR sections running at the input rate, coefficients in Q1.17 over I2C
(0x09000C-0x090041), enabled per section (0x09000A/0B). It offers three parametric bands plus a shelf at zero core-B cycles and zero
latency relative to the ring. Limits: **it can be programmed only with PDN_HP = 1**, so every change costs the full output power-down and
turn-on (≥ 12 ms turn-on plus the power-down wait: after a plain mute ≈ 108-128 ms of silence = 86.9-107 ms power-down + ≈ 9 ms of writes + 12 ms; after a stepped fade ≈ 24 ms plus the fade): no live EQ edits. Q1.17
cannot resolve low-frequency poles at high rates (bass bands ≫ 27 Hz at 44.1 kHz but ≫ 120 Hz at 192 kHz); at 192 kHz it needs
MCLK_INT = 24.576 MHz; it is off in wideband-flatness mode. Quantised coefficients can be unstable and oscillate to full scale, so software
checks the stability triangle on the quantised values and a gain bound.
**Status:** data-sheet facts SETTLED; whether it works on rev A1 is unknown (T.03.112-W). Its use as the player's EQ is decided in
C7.10.08 The DAC's programmable IIR filter as a hardware EQ.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030107-1 | One first-order and three second-order IIR sections ("effectively a seventh-order system") at the input sample rate; each coefficient is an LSB, an MSB and a sign byte, format Q1.17, at 0x09000C-0x090041; each section is enabled at 0x09000A/0B, and a section not in use must have its enable bit cleared | [V DS1156F2 § 4.13 p. 54, § 7.5.7-7.5.9 p. 113-114] | `DS:CS43198` |
| F.030107-2 | Usable for normal PCM playback at single/double/quad speed; at 192 kHz MCLK_INT must be 24.576 MHz (stock declares 22.5792); off in wideband-flatness and impedance-measurement modes | [V DS1156F2 § 4.13 p. 54] | `DS:CS43198` |
| F.030107-3 | "The filter can only be programmed when PDN_HP is set. Program the filter coefficients when PDN_HP is cleared will result in non-expected behavior." A live update while playing is therefore outside the specification | [V DS1156F2 § 4.13 p. 54; § 4.1.7 p. 26] | `DS:CS43198` |
| F.030107-4 | The DAC reports `DAC_OVFL_INT` on internal overflow | [V DS1156F2 § 4.11 p. 50] | `DS:CS43198` |
| F.030107-5 | Neither stock nor MUNIX uses the filter (stock writes no register 0x09000A-0x090041 in its DAC set-up; MUNIX's driver defines none of them) | [V stock V1.7.8 (set-up table); V munix@8e4d7b4:drivers/cs43198/include/munix/cs43198.h] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `NOTES:spec-audio` |
| F.030107-6 | The chip is specified with 32-bit resolution and a 32-bit modulator ([A3.01.01 CS43198 DAC: identity and role on the board](01-identity-and-role.md) F.A30101-1); the width of the volume and IIR multipliers and accumulators is not stated | [V DS1156F2 p. 2 for the 32 bits; U for the multiplier width] | `DS:CS43198` |

## 3. Derivation
**D1. Coefficient resolution vs low frequencies at high rates.** A biquad's pole angle θ = 2π f₀ / fs; the denominator a₁ = −2r cos θ must
resolve 1 − cos θ ≈ θ²/2. With 2⁻¹⁷ ≈ 7.6·10⁻⁶ resolution (Q1.17, F.030107-1), θ²/2 ≫ 7.6·10⁻⁶ ⇒ θ ≫ 3.9·10⁻³ ⇒ f₀ ≫ 3.9·10⁻³ · fs / 2π:
≫ 27 Hz at 44.1 kHz, ≫ 120 Hz at 192 kHz [D]. So direct-form bass bands at 96/192 kHz are badly quantised; at 44.1/48 kHz usable. Breaks if
the filter keeps more fraction bits internally than the register shows (no sign of that).

**D2. Stability is software's job.** For each section 1 + a₁z⁻¹ + a₂z⁻²: stable ⇔ |a₂| < 1 and |a₁| < 1 + a₂ (Jury / stability triangle),
checked on the **quantised** register values, plus a bound on the cascade's maximum gain [D, standard result]. An unstable section
oscillates to full scale: a hearing hazard and a DAC_OVFL storm [D].

**D3. Why it is attractive.** It acts after the ring like the volume, costs no core-B cycles and adds no latency; the core-B EQ costs cycles
that grow with rate and bit depth [D; stock switches its EQ off at high rates for that reason].

**D4. What a change costs (from F.030107-3).** Every coefficient or enable change needs PDN_HP = 1: ramp to mute, PDN_HP → PDN_DONE (≈ 3 ms
after a stepped fade; 86.9-95.4 ms after a plain mute from −40 dB at every rate, 107.4 ms from −20 dB; a first run's 272.5 ms at 176.4 kHz was the I2S clock at
twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31, corrected 86.9 ms: [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) F.A30104-4), up to 54 coefficient bytes + 2 enables (0x09000C-0x090041 = 54 bytes = 18 coefficients × 3 bytes: 3 for the first-order section +
3 × 5 for the second-order ones; ≈ 56 writes ≈ 9 ms at 165 µs), then
the pop-free turn-on (≥ 12 ms) [D]. A preset switch between songs fits in a track gap; dragging a band while music plays does not (a silent
gap per step). Before the data sheet's sentence was read, the update behaviour was thought undocumented; the rule no longer needs a test,
only the question whether the filter works on rev A1 does (T.03.112-W) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030107-1 | IIR coefficients and enables are safety registers: only the DAC driver writes them, after the stability-triangle check on the quantised values and a cascade gain bound | D2; [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) R.030103-1 | ≈ 60 B coefficients shadow · ≈ 300 B code for the checks [E] · ≈ 20 multiplies per section check · 0 | oscillation to full scale | SETTLED (forced by F.030107-1, D2) |
| R.030107-2 | Coefficients and enables are written only with PDN_HP = 1, i.e. inside the full power-down / turn-on of [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md); a section not in use has its enable cleared | F.030107-1, F.030107-3, D4 | 0 · 0 · per change: the PDN_DONE wait (≈ 3 ms after a stepped fade to ≈ 107 ms) + ≈ 9 ms of writes + 12 ms turn-on · 0 | "non-expected behavior": a click or a transient unstable state at each update | SETTLED (forced by F.030107-3) |
| R.030107-3 | A direct-form section cannot hold a pole much below the D1 limit at the current rate; a band below ~5× that limit (≈ 135 Hz at 44.1 kHz … ≈ 600 Hz at 192 kHz, the safe side) must not be put into the DAC's IIR. Where such bands go instead is a choice (choice: C7.10.08 The DAC's programmable IIR filter as a hardware EQ) | D1 | 0 · ≈ 20 B code · one compare per band · 0 | a wrong or unstable bass curve | WORKING |
| R.030107-4 | At 192 kHz the IIR may be used only with MCLK_INT = 24.576 MHz (after T.03.108-W) | F.030107-2 | 0 · 0 · 0 · 0 | the filter does not work as specified | SETTLED (forced by F.030107-2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030107-1 | Rate change with the IIR on | recompute and re-validate the coefficients for the new fs inside the re-clock's PDN_HP window, before unmute | T.03.112-W |
| E.030107-2 | DSD/DoP path | IIR off (DoP must be bit-exact, [A3.01.08 CS43198: native DSD and DoP with unrelated clocks](08-dsd-and-dop.md)) | T.03.110-W |
| E.030107-3 | DAC_OVFL_INT counts rise | disable the sections (under PDN_HP = 1), count, report | T.03.112-W |
| E.A30107-1 | The listener drags an EQ band while music plays | each step would need a silent gap (D4): the DAC's IIR cannot follow live; live edits belong to the core-B EQ, the DAC's IIR takes the result at the next gap | none (by construction) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030107-1 | Use the DAC IIR for 3 parametric bands + shelf at 44.1/48 kHz, changed only at track gaps or pauses | zero core-B cycles and zero added latency for that EQ | ≈ 60 B RAM · ~0.5-1 KiB code for design + checks on core A · ≈ 56 I2C writes plus the PDN_HP sequence per change · saves the core-B EQ's share of core-B energy | medium | T.03.112-W | C7.10.08 The DAC's programmable IIR filter as a hardware EQ |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030107-1 | output signal | unstable coefficients (stray write, bad quantisation) or coefficients written with PDN_HP = 0 | DAC_OVFL_INT; read-back | mute, PDN_HP, disable sections | R.030107-1, R.030107-2 |

## 8. Protection and security
K3 can write unstable coefficients (full-scale oscillation at the current volume and gain) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Detection: overflow interrupt counts and
read-back. Prevention only against honest bugs (R.030107-1). Volume still bounds the level. Nothing persists across a DAC power cycle.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Does the filter work on rev A1? | T.03.112-W | at 48 kHz one SOS +6 dB at 1 kHz, programmed under PDN_HP = 1: a +6 dB step visible | no effect (not available on this revision) → core-B EQ only | O.030107-1 |
| Volume/IIR multiplier width (F.030107-6) | T.03.116-B | floor unchanged in µV | floor rises | limit-cycle risk of the DAC's own filter |

## 10. Cross-links
- [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) — the IIR registers among the safety registers, and the PDN_HP rule.
- [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) — the sequence every IIR change must run inside.
- [A3.01.05 CS43198: clocking and sample rates](05-clocking-and-rates.md) — the MCLK_INT requirement at 192 kHz.
- [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](../../physics/09-mathematics/04-error-detection-codes.md) — why a stray write goes unnoticed on I2C.
- C7.10.08 The DAC's programmable IIR filter as a hardware EQ — whether the player uses it.
- C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding — the core-B EQ it would relieve.
- C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 — gain bounds on the chain.
- [A3.01.08 CS43198: native DSD and DoP with unrelated clocks](08-dsd-and-dop.md) — DoP, where the IIR stays off.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
