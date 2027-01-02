# A3.02.02 RT6863: the enable line and the disputed mute line

> A3.02.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which SoC lines switch the amplifier and silence the output, and which one may software rely on as "the silencer"?
**Answer:** **GPIO1_4 high = amplifier on** (measured: low silences the wired output while the DAC keeps answering). On the **Bluetooth
path GPIO1_4 low is no mute**: the module listens behind it, the tone still passes at about −52 to −60 dB with the module's gates open,
and only the DAC turned down silenced it. **GPIO2_1 high = wired output muted** (measured), but *where* it acts is disputed: an inferred
route makes it the MUTE pin of the audio switch U7 ahead of the RT6863, while Bluetooth keeps sounding with GPIO2_1 high. The working
position: GPIO1_4 low is the first silencing store for the wired path on every fault and safety path, GPIO2_1 high follows (harmless under
both readings), no path relies on GPIO2_1 alone, on the Bluetooth path the DAC level and the module's gates do the silencing, GPIO1_4 stays
high while Bluetooth plays, and GPIO2_1 is released last.
**Status:** GPIO1_4's role SETTLED (measured); GPIO2_1's place OPEN C-2; GPIO2_1's level with software absent is open: it reads 0 although its pad pull is up (F.030202-7, -8).





## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030202-1 | GPIO1_4 (ball J1, IO2 domain, pad pull-down; alternate functions I2S1A_SDI input, UART1B_RTS, EBC_SDCE4): 1 → 0 while a tone plays silences the wired output; the DAC keeps answering | [M REC:M7b 2026-11-30 run R1; V DS1.8 Table 2-2 p. 22 (ball, pull, functions)] | `REC:M7b` · `DS:RKNANOD-1.8` · `BOARD:recon` |
| F.030202-2 | Bluetooth needs GPIO1_4 = 1: with GPIO1_4 low ("AMP OFF") the Bluetooth speaker gave static with the tone hardly there, the headphones were silent | [M REC:T36 2026-12-31 first build, setting 2] | `REC:T36` |
| F.A30202-1 | GPIO1_4 low is no mute on the Bluetooth path: with both of the module's gates open (the stream and its output gate) the tone still passed to the speaker at about −52 to −60 dB below the level with GPIO1_4 high; with GPIO1_4 low and the DAC turned down nothing was heard | [M REC:T37B 2027-01-01] | `REC:T37B` |
| F.030202-3 | Stock drives GPIO1_4 = 1 at the first music start and in USB DAC mode, 0 on player exit and in File Transfer | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030202-4 | GPIO2_1 (ball A5, PMU domain; alternates PWM3, I2C2A_SCL, EBC_SDCE0): 1 = muted, 0 = playing; the DAC keeps answering; it mutes the wired output only, Bluetooth keeps the sound | [M REC:M7b 2026-11-30 run R1, REC:T36 2026-12-31 first build setting 3; V DS1.8 Table 2-2 p. 20] | `REC:M7b` · `REC:T36` · `DS:RKNANOD-1.8` |
| F.030202-5 | Stock sets GPIO2_1 on volume 0, before a user stop, on USB DAC exit; clears it ~0.5 s after playback starts (after GPIO0_12 low + 10 ms) and on any non-zero volume while the player runs | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030202-6 | GPIO0_12 high silences the RK/CS43198 output (the source select away from the RK path) while the DAC keeps answering; GPIO2_14 high/low has no audible effect | [M REC:M7b 2026-11-30 run R1] | `REC:M7b` |
| F.030202-7 | At the loader's hand-over GPIO2_1, GPIO2_2, GPIO2_14 and GPIO1_4 are inputs reading 0; GPIO0_12 reads 1; GRF_IOMUX_CON 0 | [M REC:M7a 2026-11-30] | `REC:M7a` |
| F.030202-8 | Pad pulls per the SoC data sheet: GPIO2_1 up, GPIO1_4 down, GPIO0_12 up, GPIO2_14 up | [V DS1.8 Table 2-2 p. 20-22] | `DS:RKNANOD-1.8` |
| F.030202-9 | Moved: the analog switch U7's own properties (candidate part, timings, mute-to-on time, MUTE polarity and pull) have their one home in [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md); here only its board role: GPIO0_12 selects its input, GPIO2_1 may be its MUTE (C-2) | [D from A3.17.02] | `BOARD:recon` |
| F.030202-10 | Inferred route: USB D± → U8 (GPIO0_14 = 0) → ALC5686 HPO_L/R → U7 (GPIO0_12 = 1) → RT6863 (GPIO1_4 = 1) → both jacks; CS43198 → the other U7 input | [S (inferred from the board and stock)] | `NOTES:hardware` · `BOARD:recon` |
| F.030202-11 | Board nets: INF_AMP_EN U1.J1 → U6.EN (target pin unknown); INF_MUTE U1.A5 → U6.MUTE? ("the mute may act on a separate stage"); SRC_SEL U1.C6 single-ended (likely U7) | [S (inferred nets)] | `BOARD:recon` |
| F.030202-12 | The enable thresholds of the amplifier's relative (on ≥ 1.6 V, off ≤ 0.6 V) are F.030201-3 in [A3.02.01 RT6863: identity, outputs and the level it can deliver](01-identity-and-outputs.md); a 3.3 V GPIO output (VOH ≥ 2.4 V, VOL ≤ 0.4 V) meets them with 0.8 V and 0.2 V of margin | [D from F.030201-3 and DS1.8 Table 3-3 p. 36 (V prelim)] | `DS:SRT6863(rel)` · `DS:RKNANOD-1.8` |
| F.030202-13 | A pin driven against its pad pull costs ≈ 80 µA at 3.3 V (41 kΩ typ; 49-100 µA over 33-68 kΩ): the mute low while playing, the amplifier enable high while playing | [D from DS1.8 Table 3-3 p. 36 (V prelim): Rpu 33/41/62 kΩ, Rpd 33/42/68 kΩ] | `DS:RKNANOD-1.8` |
| F.030202-14 | MUNIX's board file: GPIO2_1 role `dac_mute`, GPIO2_2 `dac_power`, GPIO1_4 `amp_enable`, GPIO0_12 `usb_audio_sel` (held low for RK playback), each marked unconfirmed | [V munix@8e4d7b4:boards/ap30/board.toml] | `CODE:munix@8e4d7b4` |
| F.030202-15 | MUNIX's start switches the amplifier off (GPIO1_4 low) and then the DAC off (GPIO2_2 low) as its first step: entry hygiene uses the measured wired silencer | [V munix@8e4d7b4:boards/ap30/base/board.c (`board_early_init`)] | `CODE:munix@8e4d7b4` |
| F.A30202-2 | Today's line order: lines on = GPIO2_1 1, GPIO2_14 1, 2 ms, GPIO2_2 1, 1 ms, GPIO1_4 1, 8 ms + 10 ms; unmute = GPIO0_12 0, 10 ms, GPIO2_1 0, GPIO2_14 0; a failed stop = GPIO1_4 0, 5 ms, GPIO2_1 1, GPIO2_14 1, GPIO2_2 0; every reset MUNIX makes switches GPIO1_4 off first | [V munix@8e4d7b4:services/player/player.c (`audio_lines_stock_on`, `unmute_lines`, `dac_cut`); soc/rknanod/system/system.c (`end`)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. The two readings and what each implies.** (a) Mute ahead of the amplifier (U7 MUTE): a muted U7 silences the amplifier's input, so
it protects against source steps and DAC steps, but **not** against the amplifier's own enable transient (which is after the mute); and it
would silence any tap behind the amplifier, contradicting REC:T36 unless the Bluetooth tap is ahead of U7. (b) Mute after the Bluetooth
tap (between amplifier and jacks, or a mute FET on the jack lines): protects the headphones against the amplifier's enable transient too,
and matches REC:T36 [D]. Under both, GPIO1_4 low silences the headphones [M]. So "GPIO1_4 low + GPIO2_1 high" silences the wired output
under both readings. It does **not** silence the Bluetooth path: the module listens at a point that GPIO1_4 low attenuates by only
52-60 dB [M F.A30202-1]; there the silencer is the DAC (its mute or volume, or GPIO2_2 low) and the module's gates [D].

**D2. Why the level with software absent matters.** With software absent, the silence guarantee rests on GPIO1_4's pull-down (measured 0)
and GPIO2_2 at 0 (DAC off): the analog path is off twice even though GPIO2_1 reads 0 [D F.030202-7]. Counting GPIO2_1 as a third "off"
overcounts by one until that reading is explained. A hang that leaves pins **driven** keeps whatever was last driven [D].

**D3. Floating pins after a watchdog reset.** If a reset keeps GRF (pull settings) but resets GPIO (direction), a safety pin whose pull was
switched off to save 80 µA floats: the amplifier enable at an undefined level (with its own internal pull-down [U] it stays off, without
one it may turn on) [D]. The watchdog keeps the GRF and GPIO2 (REC:T40), so GPIO2_1 and GPIO2_2 stay driven; whether it resets GPIO0/1
(GPIO1_4, GPIO0_12) is open (C-21). Keeping the pad pull on while driving costs ~0.3-0.5 mA
for the set while playing [D from F.030202-13].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030202-1 | On every fault, reset and safety path the first silencing store for the wired output is GPIO1_4 low, then GPIO2_1 high; no path relies on GPIO2_1 alone; where Bluetooth may be playing, the DAC must be muted or powered down as well (GPIO1_4 low is no mute there) | D1, F.030202-1, F.A30202-1 | 0 · ≈ 10 B code · 2-3 GPIO writes per fault · 0 | a fault path that leaves the headphones or the Bluetooth stream live | OPEN C-2 |
| R.030202-2 | GPIO1_4 must stay high while Bluetooth streams (the module listens behind it); the wired output is silenced with GPIO2_1 high instead | F.030202-2, F.030202-4 | 0 · 0 · 0 · the amplifier's current for the whole Bluetooth session ([A3.02.04 RT6863: idle power, and when the amplifier may be off](04-idle-power.md)) | Bluetooth goes silent or gets static | SETTLED C-28 |
| R.030202-3 | Unmute (GPIO2_1 low) is the last step, after the chain is stable; "sound is there" only after the switch's mute-to-on time ([A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md)) | F.030202-9 | 0 · 0 · a wait of the switch's mute-to-on time per start · 0 | audible steps; the UI counting sound too early | WORKING |
| R.030202-4 | Keep the pad pull enabled on GPIO1_4 and GPIO0_12 even while driving them, until T.03.015-W (and C-21) shows what a watchdog reset leaves in GPIO0/1; GPIO2_1 and GPIO2_2 keep their driven level across it (REC:T40), so the pull there is a choice for C4.02.06 | D3 | 0 · 0 · 0 · ≈ 80 µA per pin driven against its pull, ≈ 0.3-0.5 mA for the set while playing | floating amplifier enable during a reboot | OPEN C-21 |
| R.030202-5 | The amplifier is enabled only while a stream (or Bluetooth) plays; whenever no audio flows the wired path is silenced | D2 | 0 · ≈ 20 B code · 0 · saves the amplifier's idle current while idle | pops and noise from a hung core | WORKING |
| R.030202-6 | GPIO1_4, GPIO2_1, GPIO0_12 stay GPIO outputs: never muxed to I2S1A_SDI, PWM3, I2C2A_SCL, EBC or UART functions | F.030202-1, F.030202-4 (alternate functions) | 0 · 0 · 0 · 0 | enable floats or toggles; unmuted bursts | SETTLED (forced by F.030202-1, F.030202-4) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030202-1 | Bluetooth connected, listener wants the wired output silent | GPIO2_1 high, GPIO1_4 high | T.03.032-C |
| E.030202-2 | Watchdog reset while playing | pins fall to pulls (if GPIO resets) or stay driven (if not): silence must not depend on software | T.03.123-W, T.03.015-W |
| E.030202-3 | USB power arrives while playing: 4.5 s of silence | pause and resume after ~5 s; cause unknown (an ALC5686 start holding a mute? a supply soft-start?) | T.03.020-B |
| E.030202-4 | K3 code muxes GPIO2_1 to PWM3 (or a stray IOMUX write selects another function on it): unmuted bursts at the PWM rate | never (the pin stays a GPIO); detection by a read-compare of the IOMUX register | none (C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix) |
| E.A30202-1 | A fault while Bluetooth plays | GPIO1_4 low is not enough (−52 to −60 dB remains on the speaker); the DAC must be muted or powered down too | T.03.032-C (with the stream open) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030202-1 | Drop the pad pull on driven safety pins | ≈ 80 µA per pin (0.3-0.5 mA for the set) | 0 · one GRF write per pin · 0 · gains the figure; risk: floating pins across some resets | low | T.03.015-W, C-21 | C1.01.23 Amplifier, mute and source lines (RT6863 and the source switch U7) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030202-1 | silence state | a stray GPIO write or mux change releases the mute or enables the amplifier | GPIO DR/DDR/IOMUX read-compare at events | re-assert | R.030202-6, read-compare |

## 8. Protection and security
K3 can drive any of these lines or remux them (no MPU; GRF and GPIO are ordinary memory). Consequences: loud output (with the DAC's level),
Bluetooth silenced, or bursts from PWM3 on the mute line (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Nothing persists past the next start (entry hygiene re-drives them). Defence: one
owner (C1.01.04 Pins: functions, pulls and routes (GRF)), board-file direction checks, and a GPIO/GRF read-compare at events (detection).
Residual: K3 acts between the checks.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Where does GPIO2_1 act; where does the module listen? (C-2) | T.03.032-C | GPIO2_1 reaches a mute after the amplifier, or the module's analog input taps ahead of U7 | GPIO2_1 = U7 MUTE and the tap behind the amplifier (then REC:T36 needs another explanation) | C-2, R.030202-1 |
| Pin states across a watchdog reset (GRF and GPIO2 answered, kept: REC:T40) | T.03.015-W (GPIO0/1 part) | GPIO0/1 reset (or not) | — | R.030202-4, GPIO2_1's level with software absent, C-21 |
| Silence during a SoC reset before the start code runs | T.03.123-W | silence until entry hygiene | sound or pop | R.030202-5 |
| What holds the 4.5 s silence on USB insertion | T.03.020-B | a line held ≈ 4.5 s by the ALC5686 or its supply | a supply dip + ramp on the amplifier's supply | E.030202-3 |
| Does the amplifier enable have an internal pull-down? | T.03.015-W (same run: the enable pin left floating) | pulled down: stays off | floats on | D3 |

## 10. Cross-links
- [A3.00.14 Control surface (every electrical lever)](../00-board/14-control-surface.md) — every line in one table.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — the pins and their domains.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — what each reset leaves on these lines.
- [A1.06.06 Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make](../../physics/06-analog-and-audio-physics/06-analog-switches-and-mute.md) — the physics of a mute.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the switch's own properties.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the USB switch at the start of the USB DAC route.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../03-alc5686-usb-audio/05-usb-switch-7227.md) — the USB data path.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the first stores at every start.
- C1.01.23 Amplifier, mute and source lines (RT6863 and the source switch U7) — the driver interface of these lines.
- C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — the plug edge and the mute.
- [A3.02.03 RT6863: pops, and its order with the DAC and the mute](03-pops-and-sequencing.md) — the order of these lines with the DAC.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — where the module listens.
- R2.04.01 Results ledger: device records and verdicts — the Bluetooth records behind F.A30202-1.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
