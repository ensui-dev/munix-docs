# A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)

> A3.00.15 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the analog signal travel from the DAC to the jacks, what can switch or mute it, and at what levels?
**Answer:** the CS43198 (pseudo-differential, 1.41-2.0 Vrms full scale, ≥ 600 Ω loads) and, in USB DAC mode, the ALC5686 (0.94 Vrms)
feed U7 `A80Q` (an unidentified switch, select GPIO0_12), then the RT6863 dual op amp (enable GPIO1_4) drives **both jacks in
parallel**: 3.5 mm single-ended (vendor 61 mW at 32 Ω = 1.40 Vrms, headphones of 8-100 Ω supported; detect GPIO0_13) and 4.4 mm
"balanced" (vendor 137 mW at 32 Ω = 2.09 Vrms; topology unknown; no detect). GPIO2_1 mutes the wired output (exact position
disputed); the Bluetooth module takes its analog input behind GPIO1_4 and before GPIO2_1, and GPIO1_4 low is no mute for it (−52 to
−60 dB still passes). Any switching event must keep the DC step at the jack below ≈ 0.1 mV on sensitive IEMs (100 µV ≈ 50 dB SPL on a 115 dB/mW 32 Ω IEM). The DAC's
level registers are safety registers.
**Status:** WORKING (route inferred from photos and measurements); the mute position OPEN C-2; the balanced topology OPEN C-26.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030015-1 | The DAC's full scale at its outputs (its own facts, A3.01.01 / A3.01.03): OUT_FS = 11: 4.90 Vpp (1.73 Vrms); with +1 dB_EN 5.70 Vpp (2.0 Vrms, only with HV_EN = 1); 10 = 1.41 Vrms; 00 and 01 reserved. Stock's "low gain" writes 0x10 = OUT_FS 01 (on the relative CS43131, 01 = 1.0 Vrms) | [D from F.030101-7, F.030103-6 / -7 / -8; V stock V1.7.8] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030015-2 | The DAC needs an external op-amp stage for headphones (loads ≥ 600 Ω, ≤ 1 nF), clicks ±50 typ / ±100 µV max (A-weighted) at PDN_HP, turns on in ≤ 12 ms and limits its output current at 120 typ / 160 mA max (its own facts, A3.01.01 / A3.01.04 / A3.01.06); on this board that stage is U6 | [D from F.030101-5, F.030104-9; M photo (U6 after the DAC)] | `DS:CS43198` · `BOARD:recon` |
| F.030015-3 | U6 is the RT6863, a dual audio op amp with an enable pin (its own facts and the relative's figures, ±2.5 to ±17 V, 8.4 mA per chip unloaded, enable ≥ 1.6 V / ≤ 0.6 V, no pop suppression or gain pin: A3.02.01); on this board its rails are unknown and there is no inductor nearby (a linear stage) | [D from F.030201-3; M photo; U rails] | `DS:SRT6863(rel)` · `BOARD:recon` |
| F.030015-4 | U7 `A80Q`'s candidate part and its relative's timings (mute-to-on 160 ms, break-before-make 50 µs, MUTE active high) are U7's own facts: this id now lives in A3.17.02 | [D pointer] | `BOARD:recon` |
| F.030015-5 | The ALC5686's HPO_L / HPO_R (its pins 14 / 15) give 0.94 Vrms typ full scale into 10 kΩ (the chip's fact, A3.03.03); on the board the two traces from the 4th and 5th leads of its lower edge run ~7 mm to vias near (4.5, 41.2) and (4.7, 42.2) mm, where U7's edge-side vias sit (far end unproven) | [D from F.030303-12; M photo] | `DS:ALC5686-R0.10` · `BOARD:recon` |
| F.030015-6 | Measured with a tone playing: GPIO1_4 low silences the wired output; GPIO0_12 high takes the DAC off the jacks while the DAC keeps answering; GPIO2_1 high mutes the wired output, not Bluetooth; GPIO2_14 has no effect; both jacks are live at once with the same signal; the Bluetooth speaker needs GPIO1_4 high (low: "static, the tone hardly there"; measured −52 to −60 dB below high with both of the module's gates open; with GPIO1_4 low and the DAC turned down nothing was heard) | [M REC:M7b 2026-11-30 run R1; M REC:T36 2026-12-31 settings 2-3; M REC:T37B 2027-01-01 item 2; M REC:T37C 2027-01-01 item 1] | `REC:M7b` · `REC:T36` · `REC:T37B` · `REC:T37C` |
| F.030015-7 | Vendor output specs: single-ended 61 + 61 mW at 32 Ω (8-100 Ω supported; the load is named in the maker's specification text, A3.02.01 F.030201-5), THD+N 0.0008 %, DR 122 dB; balanced 137 + 137 mW at 32 Ω, DR 130 dB | [V vendor spec image] | `VENDOR:hidizs-ap30` |
| F.030015-8 | J3 small gold barrel (3.5 mm by size and by GPIO0_13), two tabs with `88` D11/D12; J4 larger barrel (4.4 mm), through-hole, 12-13 side-A oval legs vs 4 back pins + a tab on side B (not reconciled), two legs into their own 0402 networks (area 2), a 4-5-trace bundle toward U6; a pin 2-3 gold leaf, possibly the jack's internal detect switch | [M photo; M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `BOARD:recon` · `REC:M5` · `REC:M7a` |
| F.030015-9 | The 4.4 mm plug changes neither GPIO2_8 nor the DAC's HP_DETECT status; the DAC has no impedance measurement, only a presence pin (its fact, A3.01.02), which sees neither jack | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3; D from the DAC's pin list] | `REC:M5` · `REC:M7a` · `DS:CS43198` |
| F.030015-10 | Stock has no single-ended / balanced switch; its only output-stage choice is "Gain Adjustment", which writes the DAC's output register 0x080000 = 0x10 (low) or 0x31 (high) | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030015-11 | The DAC's Class H (its own fact, A3.01.04): below −11 dBFS the output runs from ±VCP (≈ ±1.8 V), above from ±VP_LDO (±3.0 V with HV_EN = 1); up-switch ~20 µs, down-switch after 5.5 s hysteresis; brief clipping on a fast up-transient "inaudible in listening tests"; a 2.0 Vrms full scale (2.83 V peak) needs the ±3.0 V rail | [D from F.030104-17 (DS1156F2 § 4.3.2)] | `DS:CS43198` |
| F.030015-12 | The DAC's PSRR at 1 kHz (its own fact, A3.01.04): 75 dB (VA), 80 dB (VCP), 100 dB (VP), at 25 °C | [D from F.030104-19] | `DS:CS43198` |
| F.030015-13 | USB power arriving silences the headphones for ≈ 4.5 s (A3.00.12); a rate change (mute → PDN_HP → PLL → I2S → PDN_HP → unmute) is already pop-free in MUNIX with 137-146 ms of output-off | [M REC:T24 2026-12-27; M REC:M7b 2026-11-30 run R1] | `REC:T24` · `REC:M7b` |
| F.030015-14 | The Bluetooth module samples the analog output with its own ADC (Bluetooth loudness follows the gain setting; stock changes the volume curve when a receiver connects); the speaker hears the same volume-step clicks as the headphones | [V stock V1.7.8; S reviewers; M REC:T36 2026-12-31] | `STOCK:V1.7.8` · `REC:T36` · `NOTES:research` |
| F.A30015-1 | On the device, the DAC's power-down (PDN_HP set → PDN_DONE) took **86.9-95.4 ms at every rate** from −40 dB (95.4 ms at 44.1 kHz) and 107.4 ms at 48 kHz from −20 dB, so a single power-down bound on this board is ≈ 95 ms from −40 dB, ≈ 107 ms from −20 dB, plus margin. At 176.4 kHz a first run measured 272.5 ms with the I2S clock at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31); corrected 86.9 ms | [M REC:T22 2027-01-01; second run 2027-01-01 (176.4 kHz)] | `REC:T22` |

## 3. Derivation
**D1 — the chain** (inferred route; C-2 marks the disputed points):
```
 SoC I2S1 ──(translator U9?)──► CS43198 ── AOUTA/REFA, AOUTB/REFB (pseudo-diff, 1.41-2.0 Vrms FS) ──┐   GPIO2_2 supply/reset; Y2
 ALC5686 (VBUS) ── HPO_L / HPO_R (0.94 Vrms FS) ─────────────────────────────────────────────┐      │
                                                                                             ▼      ▼
                                                     U7 `A80Q` stereo SPDT?, select GPIO0_12 (1 = ALC5686 side)
                                                                  │   (GPIO2_1 = MUTE here? C-2)
                                                                  ▼
                                                     U6 RT6863 dual op amp, EN GPIO1_4 (1 = on) ──► Bluetooth module's analog input (tap C-2)
                                                                  │
                                        ┌─────────────────────────┴──────────────────────┐
                                        ▼                                                ▼
                         J3 3.5 mm SE (detect GPIO0_13, 1 = plug)           J4 4.4 mm "balanced" (no detect; topology C-26)
```
The measurements place the Bluetooth tap behind what GPIO1_4 switches and before what GPIO2_1 mutes (F.030015-6). USB DAC mode:
USB-C → U8 (GPIO0_14 = 0) → ALC5686 → HPO → U7 (GPIO0_12 = 1) → RT6863 (GPIO1_4 = 1) → jacks, with the DAC off (GPIO2_2 = 0).
Evidence: the ALC5686 has a full stereo DAC and a headphone output; its HPO pins are routed away on the board; stock never powers the
DAC for this mode; GPIO0_12 = 1 is an analog source select [D from four independent pieces, high confidence, not measured]. A
reviewer's contrary claim carries no measurement [S]. Chip level:
[A3.03.06 Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)](../03-alc5686-usb-audio/06-feeding-the-cs43198.md)
— why the Realtek chip does not feed the DAC.

**D2 — levels from the vendor's power figures.** SE: V = √(P·R) = √(0.061 × 32) = **1.40 Vrms** [D from V F.030015-7: the
figure is at 32 Ω]; balanced: √(0.137 × 32) = **2.09 Vrms** at 32 Ω. A bridged output doubles each half's voltage:
2 × 1.40 = 2.80 Vrms would be 245 mW; 137 mW is 2.25× the SE power, not 4×: if the output is a bridge (C-26), it is **limited by
something other than the DAC level** (output-stage supply or current) [D]. A stereo bridge needs four amplifier channels and U6 has
two, so the bridge reading needs a second stage or the DAC's REF outputs; none is identified (C-26). Consequence if the "−" legs are
driven: joining the 3.5 mm ground and the 4.4 mm L−/R− contacts (adapter, cable) shorts the inverted outputs: hardware, not software;
it matters for the output-fault edge case [D]. T.03.037-C settles the J4 wiring, T.03.126-B whether the "−" legs are driven.

**D3 — what a step at the jack sounds like** (laws: [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md),
[A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md)).
Upper bound by the power a sustained ΔV would put into the transducer: SPL ≈ S + 10·log10(ΔV² / (R · 1 mW)) [S standard headphone
arithmetic]; check: 1 V rms into 32 Ω = 31.25 mW = +14.9 dB, so 114.9 dB at S = 100:

| ΔV at the jack | 32 Ω, S = 100 dB/mW | 32 Ω, S = 115 dB/mW (sensitive IEM) | 16 Ω, S = 115 |
|---|---|---|---|
| 100 µV (the DAC's own PDN_HP click spec) | 35 dB | 50 dB | 53 dB |
| 1 mV | 55 dB | 70 dB | 73 dB |
| 10 mV | 75 dB | 90 dB | 93 dB |
| 100 mV | 95 dB | 110 dB | 113 dB |
| 1 V (output jumps to a rail fraction) | 115 dB | 130 dB | 133 dB |

A click is short, so perceived loudness is lower, but anything above ~40-50 dB in a quiet ear is audible ⇒ every switching event must
keep the DC step at the jack below ≈ 0.1 mV on sensitive IEMs; ≤ 40-50 dB needs ≈ 30-100 µV [D]. Even the DAC's own PDN_HP click (≤ 100 µV,
≈ 50 dB) is audible in quiet on a sensitive IEM; a 1 mV step (70 dB) is clearly audible. (This table was 10 dB low before 2027-01-01 and set the
threshold at 1 mV; A1.06.03 § 3.4 carries the same corrected table.)

**D4 — step sources and their controls.**

| event | step source | control |
|---|---|---|
| output-stage enable / disable (GPIO1_4) | the op amp's output settling to its bias (no pop suppression in the relative's sheet) | amplifier off first on every end path (C-27); mute around it |
| source switch U7 (GPIO0_12) | the DC difference between the two sources' outputs | only while muted and with the amplifier off; U7's own pop suppression [relative, A3.17.02] |
| mute release (GPIO2_1) | the switch's mute-to-on ramp | relative: a 160 ms ramp by design (A3.17.02): wait it out before audio matters |
| DAC PDN_HP on / off | ±50-100 µV spec (≤ 35-53 dB SPL) | the data sheet's pop-free sequences ([A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md)); the power-down takes 87-95 ms at every rate from −40 dB, 107 ms from −20 dB (F.A30015-1) |
| DAC supply off (GPIO2_2) with PDN_HP = 0 | an uncontrolled collapse of the DAC output | never (A3.00.08 R.030008-4) |
| I2S stops with the output on | the DAC sees no LRCK: auto-mute after 8192 static samples, an ASP error; a DC step is possible | soft mute / PDN_HP before stopping the clocks |
| rate change | output off during the re-clock (137-146 ms measured) | already pop-free in MUNIX |
| USB power arrives | 4.5 s silence, cause unknown | A3.00.12 D3 |
| 8 s cut, protection trip, brown-out | rails collapse in an order set by capacitors | nothing at run time; the Power-hold fence (C-8) pre-empts the 8 s cut |

The two valid end orders trade different risks: the data sheet's order (the DAC's output down first, then the amplifier) keeps the
amplifier live through the DAC's ramp and power-down (PDN_DONE marks the ramp's end: 87-95 ms from −40 dB at every rate, 107 ms from
−20 dB, up to ≈ 127 ms from 0 dB, ≈ 140 ms at 44.1 kHz; F.A30015-1, A3.01.06); the amplifier-first
order (C-27's working position, and stock's) silences the wired output at once but switches the amplifier with the DAC still biased
[D].

**D5 — supply facts that bound the audio side.** HV_EN = 1 needs VP ≥ 3.3 V (A3.00.05 D5). PSRR: battery and load noise on VP is
attenuated 100 dB, noise on the 1.8 V rails only 75-80 dB ⇒ the 1.8 V regulator's quality matters more than the battery's [D]. The
DAC's quiescent playback power (its own figure, A3.01.11: VA 7.8 mA + VCP 3.8 mA + VD 2.8 mA at 1.8 V + VP 28 µA = **26 mW**, at 1.8 V
rails, VP 3.6 V, 44.1 kHz, no signal, 25 °C) ⇒ 14.4 mA at the battery through an LDO from VSYS, ≈ 8 mA through a buck at 85 % and 3.8
V ⇒ **7-12 % of the ≈ 115 mA playback current** [D from the DAC's table 3-17]; standby with HP detect 0.58 mW; "off" (supplies off, VP
on) 6 µA on VP — only if GPIO2_2 actually removes VA / VD / VL (T.03.002-C). Chip detail:
[A3.01.11 CS43198: energy per state](../01-cs43198-dac/11-energy.md) — the DAC's power in every state.

**D6 — interference into the audio band.** The backlight PWM switches 60-80 mA of LED current (stock 15 kHz; the board code at
munix@8e4d7b4 goes down to 3.75 kHz below 10 % brightness): a shared return impedance R_shared gives I·R at the jack: 80 mA × 1 mΩ = 80
µV (33-51 dB SPL), × 10 mΩ = 0.8 mV (53-71 dB SPL) [D, R_shared U]. At 15 kHz this is at the edge of hearing; at 3.75 kHz it sits where
the ear is most sensitive. SD writes, Bluetooth bursts (625 µs slots → 1.6 kHz) and the panel scan are current pulses of tens of mA;
the DAC rejects them on VP by 100 dB; the op amp's PSRR is [U]. MCLK on GPIO1_0 (12-25 MHz near the audio parts) can mix down through
non-linearities; removing it removes the question [D].

**D7 — the volume as a safety register.** I2C carries no error detection: one flipped bit in a volume write can raise the level by up to
64 steps × 0.5 dB = **32 dB** (bit 6), bit 7 by 64 dB; 0x78 → 0x00 is +60 dB. Code that reaches the DAC's I2C (no MPU: any native code)
can set 0 dB, high gain and +1 dB = the full 2.0 Vrms → up to ≈ 121 dB SPL on a 100 dB/mW 32 Ω headphone through the balanced output
(137 mW: S + 10·log10(137) = S + 21.4 dB) [D from the vendor figure]. The mechanism (one writer, start clamp, read-back) is the
kernel's (C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the one path to the DAC's
level; C7.09.02 Start limit mechanism: the start clamp and the crash flag — the clamp);
the values (the start cap, waiting for Play) are product policy
(D1.00.01 Start cap and wait for Play: the values, and what counts as a start).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030015-1 | Every analog-path switch (output-stage enable, source select, DAC supply, OUT_FS, HV_EN) changes only while muted, with the output stage off where the step is at its input and the DAC output off where the step is at the DAC; working position: the amplifier goes off first on every end path (C-27) (home: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier) | D3, D4 | 0 · ~60 B · the DAC's ramp (≤ 130 ms) + a few ms of line waits per change · 0 | an audible pop (70-130 dB SPL on IEMs, 1 mV-1 V) | WORKING C-27 |
| R.030015-2 | Mute is the default; unmute comes last, after the chain is stable, budgeting U7's mute-to-on ramp (relative 160 ms, A3.17.02) | D4 | 0 · ~20 B · up to 160 ms before audio matters · 0 | pops; clipped first notes | SETTLED (forced by D3, D4) |
| R.030015-3 | "Wired silent" in every fault path means GPIO1_4 low plus GPIO2_1 high; neither line silences the Bluetooth path (GPIO1_4 low leaves ≈ −52 to −60 dB; GPIO2_1 does nothing there), so on that path silence comes from the DAC level and the module's gates | F.030015-6 | 0 · ~20 B · 2 GPIO writes + a DAC write per fault · 0 | Bluetooth keeps playing during a "mute" | OPEN C-2 (working position) |
| R.030015-4 | The DAC's volume, OUT_FS, HV_EN and power-down registers belong to one driver; each write is read back at once, and the registers are read again only at level changes, before unmute and in silence (never periodically during music, C-16); a mismatch ⇒ silent + rewrite; the level caps are enforced at the lowest layer; their values are product policy (D1.00.01) (homes: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back, C7.09.02 Start limit mechanism: the start clamp and the crash flag) | D7 | ~8 B of shadows · ~150 B · ≈ 0.2 ms of I2C per register read (201-216 µs measured at pclk 25 MHz) · 0 | hearing damage | SETTLED C-16 (timing); WORKING (mechanism) |
| R.030015-5 | A 3.5 mm detect edge ⇒ mute within 10 ms; the 4.4 mm jack has no detect, so only the level caps protect it (home: C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request; the plug policy: D1.00.02) | F.030015-9 | ~4 B · ~40 B · one sample per poll · 0 | a scratch at volume; no protection on 4.4 mm | an open decision (re-applying the cap); SETTLED (forced by F.030015-9) for the rest |
| R.030015-6 | Backlight PWM current steps couple into the audio band through shared returns (D6): a PWM rate inside the audio band while audio plays must be measured inaudible; above the band (≥ 20 kHz) only if the LED driver passes pulses of the needed width. The rate is chosen in C8 (home: C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band) | D6 | 0 | an audible tone at 3.75 kHz | WORKING |
| R.030015-7 | "Low gain" = OUT_FS 0x20 (1.41 V), never the reserved 0x10 (home: [A3.01.03 CS43198: registers used, and the safety registers](../01-cs43198-dac/03-registers-used-and-safety-registers.md)) | F.030015-1 | 0 | an undefined output level | SETTLED (forced by F.030015-1) |
| R.030015-8 | GPIO1_4 must stay high while Bluetooth plays (the module's input is behind it); powering the output stage and the DAC down on a long pause saves 8-14 mA (+ the op amp's ≈ 8.4 mA expected, C-25); the delay is a UX choice (home: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier) | D5; F.030015-6 | 0 · ~40 B · a timer · saves 8-14 mA (+ op amp) | 8-14 mA (+ op amp) wasted; Bluetooth nearly silenced | SETTLED C-28 (Bluetooth keeps the path powered); the delay WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030015-1 | Shorted cable or wrong adapter joining SE ground and balanced "−" legs | overloads the output stage (if the legs are driven, C-26); no current measurement on the audio path; indirect sign: battery sag (a protection trip at worst): normal brown-out handling only | T.03.037-C |
| E.030015-2 | Battery near cut-off with high gain | HV_EN = 1 with VP < 3.3 V: the VP LDO drops out, peaks clip: switch HV_EN = 0 at a pause below 3.45 V | T.03.014-C |
| E.030015-3 | Headphone insertion mid-song | contacts short for ms (the op amp's current limit [U]); mute on the 3.5 mm edge; none on 4.4 mm | — |
| E.030015-4 | DAC reset or brown-out while playing (VD < 0.95 V) | the registers return to reset values: volume 0x78 (−60 dB), all blocks down (0x020000 = 0xFE), OUT_FS 0x30: **silence**, not loud; noticed by an ASP error / NAK / read-back mismatch at the next event point; re-run the power-up from GPIO2_2 | — |
| E.030015-5 | Bluetooth as the sink | the module's ADC samples the analog output: set the DAC to the level that fills its ADC range, do the volume in the Bluetooth protocol (pending [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md)); the level policy is product policy (D1.00.03) | — |
| E.030015-6 | Power-off while playing at 176.4 kHz | with the I2S clock right, the DAC's power-down takes 86.9 ms as at the other rates (F.A30015-1): the same bound (≈ 95 ms from −40 dB, ≈ 107 ms from −20 dB, plus margin) holds | REC:T22 |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030015-1 | DAC powered down on a long pause / stop (GPIO2_2 = 0) | 8-14 mA | 0 · ~40 B · resume latency ≈ 35 ms without the switch's ramp (the DAC ≈ 27 ms: crystal ≤ 6.5 ms, t_PUD 1.5 ms, set-up writes ≈ 7 ms, turn-on 12 ms; amplifier start [U], stock 8 ms), up to ≈ 195 ms if U7 has its relative's 160 ms mute-to-on ramp; the pop-free order; a power-down of 87-95 ms at every rate (107 ms from −20 dB) | high (the DAC's table 3-17) | — | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.030015-2 | Output stage off on pause | ≈ 8.4 mA per chip expected (C-25; × its rail voltage, e.g. 84 mW at ±5 V, an example only) | 0 · ~20 B · its start time [U] | low | T.03.022-B | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.030015-3 | Keep the DAC's Class H adaptive mode on (stock 0x1E) | rail power saved at normal listening levels (most music < −11 dBFS RMS) | 0 | high (DS1156F2 § 4.3) | — | C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 |
| O.030015-4 | Low gain (1.41 V) for sensitive IEMs | a lower noise floor at the jack, less Class H rail time | 0 | high | R.030015-7 | C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 |
| O.030015-5 | No MCLK on GPIO1_0 | 0.6-1.2 mA; removes an RF source near the audio parts | 0 | high | A3.00.10 (done at munix@8e4d7b4) | C4.02.03 MCLK and I2S pins |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030015-1 | DAC level / gain registers | a flipped I2C bit, ESD, a buggy or hostile write | read-back at the write and at the event points (C-16) | silent + rewrite | R.030015-4 |
| C.030015-2 | DAC register state after a VD dip | the DAC's POR | NAK, ASP error, read-back | full power-up | — (safe direction) |

## 8. Protection and security
Hearing is the one lasting harm software can cause through this chain (D7): up to ≈ 121 dB SPL from a hostile or buggy write. Defence:
a single-owner driver with read-back and caps in the kernel, only checked code runs natively
(C5.00.01 What the silicon enforces — why only
checked code runs natively); residual: an attacker of class K3 or above with the case open, or a kernel bug. Threat document:
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — harm to the listener. The microphone path (MK1 →
ALC5686) is reachable by a computer only through the USB switch
(C11.03.14 The USB switch and the microphone — when a host
can hear the microphone).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Route and mute position | T.03.032-C | ALC5686 HPO → U7; GPIO0_12 → U7 select; U7 → RT6863; mute found | another topology | C-2, D1 |
| J4 balanced vs parallel | T.03.037-C | separate L±, R± | parallel | D2, C-26 |
| Are the 4.4 mm "−" legs driven? | T.03.126-B | driven (inverted signal) or grounded | — | C-26 |
| Is the backlight PWM audible? | T.03.021-W | no tone at 15 kHz and off; maybe faint at 3.75 kHz | a tone at 15 kHz | R.030015-6 |
| Output-stage quiescent current | T.03.022-B | ≈ 8.4 mA per chip (C-25) | ≈ 1-3 mA (a headphone driver after all) or ≈ 0 | O.030015-2, C-25 |
| Stock "low gain" level | T.03.023-B | 0x10 ≈ 3.0 dB below 0x20 (± 0.3) | equal / silent / distorted | R.030015-7 |
| 4.5 s silence cause | T.03.020-B | a line held by the ALC5686 | a supply dip + ramp | A3.00.12 |
| VP on VSYS? | T.03.014-C | yes | a fixed rail | E.030015-2 |

## 10. Cross-links
- [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md) — the law behind D3.
- [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](../../physics/06-analog-and-audio-physics/04-headphone-amplifiers-class-h.md) — the output stage physics.
- [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md) — SPL arithmetic.
- [A1.06.06 Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make](../../physics/06-analog-and-audio-physics/06-analog-switches-and-mute.md) — U7's kind of part.
- [A3.01.01 CS43198 DAC: identity and role on the board](../01-cs43198-dac/01-identity-and-role.md) — the DAC.
- [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md) — the output stage.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — GPIO1_4 and GPIO2_1.
- [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../02-rt6863-amplifier/03-pops-and-sequencing.md) — the stage's pops and order.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — U7's candidate, ramp and timings.
- [A3.03.06 Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)](../03-alc5686-usb-audio/06-feeding-the-cs43198.md) — the Realtek chip in the path.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — the module's analog input.
- C7.00.01 Chips in the sound path, kept apart — the audio path from the kernel's side.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — the switching orders.
- C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the one path to the DAC's level.
- C7.09.04 Electrical quiet: no periodic I2C while music plays — no bus activity near the audio during music.
- [A3.00.03 Nets](03-nets.md) — the analog nets.
- [A3.00.14 Control surface (every electrical lever)](14-control-surface.md) — the audio levers among all levers.
- [A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md) — the 3.5 mm detect.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public); second run of the DAC power-down part 2027-01-01 with the 176.4 kHz I2S clock corrected |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
