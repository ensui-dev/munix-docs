# A3.02.03 RT6863: pops, and its order with the DAC and the mute

> A3.02.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** in which order do the amplifier enable, the DAC's output stage, the source switch and the mute move, so that nothing audible
reaches the headphones, even when the power collapses half-way through a power-off?
**Answer:** a step of ΔV at the jack is audible above ≈ 0.1 mV on a sensitive IEM (100 µV ≈ 50 dB SPL on a 115 dB/mW 32 Ω IEM); the RT6863 has no pop suppression, so every
step must happen while the path is silent or the amplifier is off. Working order — **up:** mute on, amplifier off → DAC up and its output
stage on (12 ms) with zeros → amplifier on → wait its start (unspecified; stock 8 ms) → unmute last → ramp volume. **Down:** fade to zero →
mute → amplifier off → DAC PDN_HP, PDN_DONE → the rest of [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md). The source switch (GPIO0_12) and the DAC
supply move only with the amplifier off and muted. Amplifier first on the way down also bounds the pop window if the power collapses during
a power-off to the fade alone; a collapse after the amplifier is off is quiet.
**Status:** WORKING C-27 (the order; today's power-off runs the DAC first); OPEN C-2 decides whether the mute also covers the amplifier's
own transient.



## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030203-1 | The RT6863's relative data give no turn-on time, shutdown current or pop suppression; pop protection must come from the order and the silencing lines | [S rel] | `DS:SRT6863(rel)` |
| F.030203-2 | The DAC alone clicks ±50 µV typ / ±100 µV max at PDN_HP ([A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) F.030104-16); anything clearly audible comes from the amplifier, the supply or the signal | [D from F.030104-16] | `DS:CS43198` |
| F.030203-3 | Stock start of playback: GPIO2_1 muted from the previous stop; DAC volume set; DMA started; 80 ms wait; I2S TX on; ~0.5 s later GPIO0_12 low, 10 ms, GPIO2_1 = 0, GPIO2_14 low | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030203-4 | Stock first music start: GPIO2_1 = 1, GPIO2_14 = 1, 2 ms, GPIO2_2 = 1, 1 ms, GPIO1_4 = 1 (amplifier on before the DAC set-up), then 8 ms after the enable | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030203-5 | Stock player exit: GPIO1_4 = 0, GPIO2_1 = 1, DAC power-down sequence, GPIO2_14 = 1, GPIO2_2 = 0 | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030203-6 | Stock waits 500 ms before unmuting at first play; the DAC needs 12 ms; the amplifier's need is unspecified | [V stock V1.7.8; V DS1156F2 Table 3-4 p. 14; U amplifier] | `STOCK:V1.7.8` · `DS:CS43198` |
| F.030203-7 | Stock does not use the GPIO2_1 mute at a rate change | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030203-8 | The MUNIX rate change is pop-free: DAC mute → PDN_HP → PLL → I2S → PDN_HP cleared → unmute, 137-146 ms of output off in the REC:M7b test image | [M REC:M7b 2026-11-30] | `REC:M7b` |
| F.030203-9 | Stock USB DAC entry: GPIO1_4 = 1, GPIO0_14 = 0, GPIO2_1 = 0, GPIO1_0 = 0 within 4 µs, then GPIO0_12 = 1 after ~0.5 s: amplifier on and unmuted for 0.5 s with the unpowered CS43198 selected, then a live source switch (pop risk); the exit is better: amplifier off first | [V stock V1.7.8; E emulator trace] | `STOCK:V1.7.8` |
| F.030203-10 | Moved: the analog switch's own timings (mute-to-on, on-to-mute, break-before-make) have their one home in [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md); here only: a mute release is heard only after the switch's mute-to-on time | [D from A3.17.02] | `BOARD:recon` |
| F.030203-11 | Another open driver for the same DAC family does not wait for PDN_DONE and only mutes at stop; after power-up it waits 10 + 12 ms | [S (that driver as reported)] | `NOTES:research` |
| F.030203-12 | MUNIX's first step at every start is amplifier off (GPIO1_4 low), then DAC off (GPIO2_2 low), before anything else touches the audio path | [V munix@8e4d7b4:boards/ap30/base/board.c (`board_early_init`)] | `CODE:munix@8e4d7b4` |
| F.A30203-1 | Today's power-off (the listener's and the empty-battery one) runs **the DAC first**: soft ramp to mute (130 ms), GPIO2_1 = 1, 2 ms, PDN_HP → PDN_DONE (≤ 80 ms, else the supply is cut without it), then GPIO1_4 = 0, 5 ms, then the DAC supply. An amplifier-first order exists as an option (GPIO1_4 = 0 and 5 ms right after the ramp). A failed stop, and every reset the kernel makes, drop GPIO1_4 first. The lines-on order switches the amplifier on before the DAC's set-up, as stock does | [V munix@8e4d7b4:products/ap30-player/main.c (`AP30_SOUND_OFF_ORDER` = `PLAYER_OFF_DAC_FIRST`, `sound_off` in `power_off` and `battery_off`); services/player/player.c (`off_now`, `dac_cut`, `audio_lines_stock_on`); soc/rknanod/system/system.c (`end`)] | `CODE:munix@8e4d7b4` |
| F.A30203-2 | The DAC's PDN_HP → PDN_DONE takes 87-95 ms at every rate from −40 dB and 107 ms from −20 dB ([A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) F.A30104-4; a first run's 272.5 ms at 176.4 kHz was the I2S clock at twice the rate, the divider error of munix@8e4d7b4, fixed in munix@f475d31, corrected 86.9 ms): a power-down bound of ≈ 95 ms from −40 dB, ≈ 107 ms from −20 dB | [D from F.A30104-4 (M REC:T22 2027-01-01 page 8; second run 2027-01-01)] | `REC:T22` |

## 3. Derivation
**D1. How big a step is audible.** Upper-bound measure: SPL ≈ S + 10·log10(ΔV² / (R · 1 mW)), S = sensitivity in dB SPL/mW, R = impedance
[S standard arithmetic; D]; check: 1 V rms into 32 Ω = 31.25 mW = +14.9 dB, so 114.9 dB at S = 100:

| ΔV at the jack | 32 Ω, S = 100 | 32 Ω, S = 115 (sensitive IEM) | 16 Ω, S = 115 |
|---|---|---|---|
| 100 µV (the DAC's own PDN_HP figure) | 35 dB | 50 dB | 53 dB |
| 1 mV | 55 dB | 70 dB | 73 dB |
| 10 mV | 75 dB | 90 dB | 93 dB |
| 100 mV | 95 dB | 110 dB | 113 dB |
| 1 V (output jumps to a rail fraction) | 115 dB | 130 dB | 133 dB |

A click is short, so perceived loudness is below the steady-state value, but above ~40-50 dB in a quiet ear it is audible: **keep every DC
step at the jack below ≈ 0.1 mV on sensitive IEMs** (≤ 40-50 dB needs ≈ 30-100 µV) [D]. On a 105 dB/mW headphone the same 40-50 dB bound
sits at ≈ 0.1-0.3 mV [D]. The DAC's own PDN_HP click (≤ 100 µV ≈ 50 dB) is audible in quiet on a sensitive IEM; a 1 mV step (70 dB) clearly.
(This table was 10 dB low before 2027-01-01 and set the threshold at 1 mV; A1.06.03 § 3.4 carries the same corrected table.)

**D2. Step sources and their controls** (chip-side; the board chain is [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md)):

| Event | Step source | Control |
|---|---|---|
| Amplifier enable/disable (GPIO1_4) | output settling to bias (no pop suppression) | muted around it if the mute is after the amplifier (C-2 b); otherwise unavoidable, so do it with a stable zero input |
| Source switch (GPIO0_12) | DC difference between the sources | only with the amplifier off and muted |
| Mute release (GPIO2_1) | the switch's mute-to-on ramp (A3.17.02) | wait it out before sound is expected |
| DAC PDN_HP on/off | ±50-100 µV → ≤ 35-53 dB SPL | the data sheet's pop-free sequences; amplifier off (working order) |
| DAC supply off with PDN_HP = 0 | uncontrolled collapse | never ([A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md)) |
| I2S stop with the output on | auto-mute after 8,192 samples; ASP error; DC step possible | mute / PDN_HP first |
| SoC reset | pins fall to pulls, order at ns scale undefined | E.030203-3 |
| Power collapse during a power-off | the amplifier's rails collapse with its output live | amplifier off before any step longer than the fade (D5) |

**D3. Why the working order keeps the amplifier outside the DAC's window.** With the amplifier off while the DAC's output stage changes, the
DAC's transients (small but real, plus the pop-free key's internal switching) are never amplified; the amplifier's own transient then
meets a DAC already at a stable zero output, the smallest input step it can see [D]. The other order keeps the amplifier on through
PDN_HP's ramp; the DAC ramp is pop-free, so the audible difference may be nil — hence a test (T.03.125-W), not a decision by argument.

**D4. Rate change and Bluetooth.** At a rate change the samples are zero first (the old rate's ring has played out) and the DAC mutes and
powers its output down; GPIO2_1 high before PDN_HP and low after the 12 ms adds protection for the headphones only, and no path relies on
it alone (C-2). It does not protect Bluetooth, whose tap sits before that line [M REC:T36 2026-12-31]; there only the zero samples and the
DAC's mute protect [D].

**D5. A power collapse in the middle of a power-off (the pop window).** A power-off walks through steps of known length; the supply can still
collapse during it (battery protection trip, the 8 s hardware cut, a brown-out), and the empty-battery power-off is the case where that is
most likely [D]. What is heard depends on where the collapse lands:
- **before the amplifier is off:** the amplifier's rails collapse with its output enabled: the same as a cut during playback (a step up to a
  rail fraction, D1's last row), reduced only by what the fade has already taken out of the signal [D];
- **after the amplifier is off:** the output is disabled before its rails go; the collapse is quiet, provided a disabled output does not
  jump (not known for this part [U]; T.03.013-W) [D].
So the exposure window is the time from the start of the power-off to GPIO1_4 low. **Amplifier first:** the fade alone (130 ms today's soft
ramp; ≈ 5 ms with a fade in the samples). **DAC first (today's default, F.A30203-1):** the fade + 2 ms + the PDN_DONE wait, which is up to
80 ms with today's cap and ≈ 95 ms (≈ 107 ms from −20 dB) if waited out (F.A30203-2) [D]. The amplifier-first order therefore bounds the window to the
fade; the DAC-first order makes it up to ≈ 1.6× longer today ((130 + 2 + 80) / 130) and ≈ 1.8× if waited out ((130 + 2 + 107) / 130), with no
bound from the chip's own figures. The DAC's pop-free sequence after the
amplifier is off costs nothing audible (D3).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030203-1 | Up: mute on, amplifier off, source = RK (only with the amplifier off) → DAC up → output stage on (12 ms) with zeros → GPIO1_4 = 1 → wait the amplifier's start (stock 8 ms until T.03.120-W) → unmute last → ramp the volume to the limited target | D1-D3 | 0 · 0 (the same steps reordered) · the amplifier's start wait per start · 0 | pops at start | WORKING C-27 |
| R.030203-2 | Down: fade to zero → mute → GPIO1_4 = 0 → PDN_HP → PDN_DONE → … | D3, D5 | 0 · 0 · 0 · 0 | pops at stop; a longer window for a collapse pop | WORKING C-27 |
| R.A30203-1 | On every power-off, GPIO1_4 must be low before any step whose length is not bounded by the fade (the PDN_DONE wait, the supply cut), so that a power collapse after the fade is quiet; this holds above all for the empty-battery power-off | D5, F.A30203-2 | 0 · 0 · 0 · 0 | a jack pop at every collapse that lands in the PDN_DONE wait (up to 80 ms today, ≈ 107 ms at most if waited) | WORKING C-27 |
| R.030203-3 | Every analog-path switch (amplifier enable, source select, DAC supply, OUT_FS, HV_EN) changes only while silent, with the amplifier off where the step is at the amplifier's input and the DAC output off where the step is at the DAC | D2 | 0 · 0 · 0 · 0 | audible steps up to 100+ dB SPL | WORKING |
| R.030203-4 | Rate changes: the samples are zero and the DAC muted before PDN_HP; GPIO2_1 high before PDN_HP and low after the 12 ms HP wait may be added, never as the only protection | D4, F.030203-7 | 0 · ≈ 10 B code for the optional GPIO2_1 step · 2 GPIO writes per re-clock · 0 | a headphone tick at every rate change | OPEN C-2 (for the GPIO2_1 part; the rest WORKING) |
| R.030203-5 | Stock's 500 ms first-play wait stays until T.03.120-W; then the shortest tested value that gives no thump | F.030203-6 | 0 · 0 · 500 ms per first play · 0 | a thump at first play | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030203-1 | Headphones plugged into 3.5 mm while playing (tip/ring short the sleeve for ms) | mute within ≤ 10 ms of the detect edge, keep muted until stable for 0.5 s and resumed ([A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md)) | none (the detect home) |
| E.030203-2 | USB DAC mode entry/exit | amplifier off and muted across the GPIO0_12, GPIO0_14, GPIO2_2 changes | T.03.132-W |
| E.030203-3 | SoC reset with the DAC on | GPIO2_2 and the I2S pins fall; the amplifier enable falls to its pull-down in the same reset: order undefined at ns scale; possible click | T.03.123-W |
| E.030203-4 | Power collapse during a power-off (8 s hardware cut, protection trip, brown-out) | the amplifier already off when the collapse lands (D5, R.A30203-1); rails then collapse in an order set by capacitors, with nothing at run time (the 4 s write fence pre-empts the 8 s cut) | T.03.013-W (extended: a cut at each power-down step, the jack scoped) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030203-1 | First play: 500 ms → 100 or 50 ms before unmute | ~0.4 s faster first sound | 0 · 0 · 0 · 0 | medium | T.03.120-W | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.A30203-1 | Fade in the samples (≈ 5 ms) instead of the DAC's 130 ms soft ramp before GPIO1_4 low at power-off | the collapse window shrinks from ≈ 130 ms to ≈ 5 ms; the power-off is ≈ 125 ms faster | 0 · ≈ 100 B code on core B · ≈ fs · 5 ms multiplies once · 0 | medium (core B must still run at power-off) | R.A30203-1 | C7.06.03 Fades in the ring: pause in 5 ms, not up to 90 |

## 7. Corruption modes
None: sequencing errors make sound (pops), not damaged state; the DAC-side lock-up case is in [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md).

## 8. Protection and security
K3 code can pop on purpose (toggle GPIO1_4 or GPIO0_12 with audio live). Level of harm: steps up to ~1 V at the jack (≈ 105-123 dB SPL
peak, D1) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). No hardware prevents it; the pins service and the read-compare at events detect stray states. Nothing persists. K1/K2 cannot
reach the pins without an escape.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| First-play wait 500 / 100 / 50 ms | T.03.120-W | silent track then music: no difference in the headphones | a thump at a shorter time → next longer one | R.030203-5 |
| Amplifier step inside vs outside the DAC's output-stage window | T.03.125-W | IEM on the plug (not on a head), record the jack: the working order ≤ the other in click level | the other quieter → adopt it (C-27) | R.030203-1, R.030203-2 |
| A power collapse at each power-down step (D5): during the fade, after GPIO2_1, during the PDN_DONE wait, after GPIO1_4 low, after the supply cut | T.03.013-W (extended: bench supply cut at each step, IEM load, the jack scoped) | a pop for cuts before GPIO1_4 low, silence after | a pop after GPIO1_4 low too (the disabled output jumps) | R.A30203-1, C-27; the window length for the power-fault home |
| Silence through a SoC reset | T.03.123-W | silence until entry hygiene | sound or pop | E.030203-3 |
| Mute location (C-2) | T.03.032-C | the mute after the amplifier | the mute ahead of it | whether the mute covers the amplifier's transient |

## 10. Cross-links
- [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md) — the physics behind D1.
- [A1.06.06 Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make](../../physics/06-analog-and-audio-physics/06-analog-switches-and-mute.md) — mutes and their transients.
- [A3.02.02 RT6863: the enable line and the disputed mute line](02-enable-and-mute-lines.md) — the lines this page orders.
- [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) — the DAC's own order and its power-down times.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the switch's timings.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the path goes down.
- C7.06.02 Rate switching: the sequence and its floor — the re-clock.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the USB DAC hand-over.
- C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — the plug edge.
- C10.01.01 Brown-out — where the length of the pop window is used.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the board chain.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../03-alc5686-usb-audio/05-usb-switch-7227.md) — the USB side of the hand-over.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public); second run of the DAC power-down part 2027-01-01 with the 176.4 kHz I2S clock corrected |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
