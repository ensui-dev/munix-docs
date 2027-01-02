# A3.01.04 CS43198: power-up and power-down sequences

> A3.01.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** in what order must the DAC's supply, reset, clocks, serial port and output stage be brought up and down so that it neither
pops nor locks up?
**Answer:** up: VP first, RESET asserted at least once after VP, VD together with VL and VA → supply/reset (GPIO2_2) → ≥ 1.5 ms → I2C
set-up with PDN_HP = 1 (crystal started and ready, rate set before the port is enabled, OUT_FS now) → I2S running with zeros → pop-free
output-on (0x99 key, 0x080032 = 0x20, PDN_HP = 0, ≥ 12 ms, restore). Down: mute → PDN_HP = 1 → **wait PDN_DONE with the clocks still
running** → PDN_ASP → I2S off and pins low → MCLK to the RCO, 150 µs, PDN_XTAL → I2C idle → GPIO2_2 low. Breaking the register order
makes the chip unresponsive; stopped clocks stop the ramp, so PDN_DONE never comes. With HV_EN = 1, VP must stay ≥ 3.3 V. The amplifier's
place in these orders is in [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../02-rt6863-amplifier/03-pops-and-sequencing.md).
**Status:** DAC-internal order SETTLED (data sheet + measured); the battery threshold tied to HV_EN WORKING C-12.



## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030104-1 | Supplies: VP powered up first; all other supplies may come up in any order before RESET is released; after RESET is asserted, VA/VCP/VL/VD can be removed in any order, VP last | [V DS1156F2 § 5.2 p. 55] | `DS:CS43198` |
| F.A30104-1 | "Before normal operation can begin, RESET must be asserted at least once after the VP supply is first brought up" | [V DS1156F2 § 4.1.6 p. 26] | `DS:CS43198` |
| F.A30104-2 | "When the VD supply is turned on, the VL and VA supplies must also be turned on at the same time" | [V DS1156F2 § 4.1.6 p. 26] | `DS:CS43198` |
| F.030104-2 | t_PUD (RESET released → first I2C) ≥ 1500 µs; stock waits 8 + 10 ms; MUNIX waits 1 + 8 + 10 ms; another open driver for the same family waits 10 + 12 ms after power-up | [V DS1156F2 Table 3-20 p. 23; V stock V1.7.8; V munix@8e4d7b4:services/player/player.c (`audio_lines_stock_on`); S for the other driver] | `DS:CS43198` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030104-3 | RESET low pulse width ≥ 1000 µs | [V DS1156F2 Table 3-11 p. 19] | `DS:CS43198` |
| F.030104-4 | Stock power-up: GPIO2_1 = 1, GPIO2_14 = 1, 2 ms, GPIO2_2 = 1, 1 ms, GPIO1_4 = 1; the DAC answers within 20 ms. On the Echo Mini the middle 1 ms is a reset pulse on GPIO2_1, which the AP30 dropped | [V stock V1.7.8; M REC:M7a 2026-11-30; S for the Echo Mini comparison] | `STOCK:V1.7.8` · `REC:M7a` · `NOTES:spec-audio` |
| F.030104-5 | Crystal start-up ≤ 6.5 ms (TA = +25 °C, 1.8 V rails); on the device ready at the first poll | [V DS1156F2 Table 3-14 p. 20; M REC:M7b 2026-11-30] | `DS:CS43198` · `REC:M7b` |
| F.030104-6 | Stock does not poll XTAL_READY: it waits 80 ms (step 11). MUNIX polls XTAL_READY/ERROR every 2 ms for up to 500 ms and records the time | [V stock V1.7.8; V munix@8e4d7b4:drivers/cs43198/cs43198.c (`cs43198_play_setup`)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030104-7 | The data sheet wants ASP_SPRATE set before the port is enabled; stock rewrites it with the ASP powered. MUNIX writes it in the set-up, before ASP power-up | [V DS1156F2 § 4.8.1 p. 39; V stock V1.7.8; V munix@8e4d7b4:drivers/cs43198/cs43198.c] | `DS:CS43198` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030104-8 | Output on: 0x010010 = 0x99, 0x080032 = 0x20, PDN_HP = 0, wait 12 ms, 0x080032 = 0, 0x010010 = 0. Stock waits 10 ms; MUNIX 12 ms | [V DS1156F2 § 5.6.1 p. 57; V stock V1.7.8 (step 19); V munix@8e4d7b4:drivers/cs43198/cs43198.c (`cs43198_output_on`)] | `DS:CS43198` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030104-9 | DAC turn-on time (PDN_HP = 0 → signal) ≤ 12 ms | [V DS1156F2 Table 3-4 p. 14] | `DS:CS43198` |
| F.030104-10 | Output off: PDN_HP = 1, wait PDN_DONE, then PDN_ASP; clocks off only after PDN_DONE | [V DS1156F2 § 4.1.7 p. 26, § 5.5.1 p. 56] | `DS:CS43198` |
| F.030104-11 | **Register order:** before ASP, XSP or DSDIF is powered down, PDN_HP must be set and PDN_DONE_INT present; with the crystal or PLL as the internal MCLK, PDN_HP first and the MCLK source switched away before PDN_XTAL or PDN_PLL. "If the steps described above are not followed, the CS43198 enters an unresponsive state" | [V DS1156F2 § 4.1.7 p. 26] | `DS:CS43198` |
| F.A30104-3 | **Stopped clocks:** with the serial clocks stopped right after the mute, PDN_DONE does not come (the TX restart at 500 ms brought it at 630.3 ms); with the ramp over before the stop it came after 0.2 ms, and after 100 ms of stopped clocks and a restart, also 0.2 ms. So the ramp to mute runs on the serial clocks and PDN_DONE marks its end | [M REC:T22 2027-01-01 page 8] | `REC:T22` |
| F.030104-12 | Setting PDN_HP soft-ramps the outputs to mute. PDN_DONE came at once after a 150 ms mute, ~50 ms after a 30 ms mute (≈ 81 ms total), and never within 100 ms with SCLK stopped first | [V DS1156F2 § 7.1.10 p. 98; M REC:M7b 2026-11-30, REC:M7c 2026-12-06] | `DS:CS43198` · `REC:M7b` · `REC:M7c` |
| F.A30104-4 | PDN_HP → PDN_DONE (clocks running, polled every 1 ms; one run, core 200 MHz) from a settled −40 dB, volume set to mute just before: 44.1 kHz 95.4 ms, 48 / 88.2 / 96 / 176.4 / 192 kHz 86.9 ms, so **86.9-95.4 ms at every rate**; 48 kHz from −20 dB 107.4 ms; from −14 dB a single mute write 113.4 ms (48 kHz) / 123.1 ms (44.1 kHz), a stepped fade (+6 codes every 3 ms) leaves 2.6 ms. At 176.4 kHz a first run measured 272.5 ms with the I2S clock at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31); corrected 86.9 ms (second run; the other rates repeated within 0.1 ms) | [M REC:T22 2027-01-01 page 8; second run 2027-01-01] | `REC:T22` |
| F.030104-13 | Crystal off: PDN_HP, then MCLK to the RCO, at least 150 µs, then PDN_XTAL | [V DS1156F2 § 5.12.7 p. 82; § 4.1.7 p. 26] | `DS:CS43198` |
| F.030104-14 | Stock power-down at player exit: mask all interrupts, PDN_HP only, then everything (writing 0xFF to the read-only 0x0F0000 on the way), then ASP only; no PDN_DONE wait. An earlier MUNIX build wrote PDN = 0xFE at once in a routine with no caller | [V stock V1.7.8; S for the earlier build] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030104-15 | MUNIX's `cs43198_output_off` clears a stale PDN_DONE, unmasks it, sets PDN_HP, polls every 0.5 ms for up to 300 ms, and returns failure **without** setting PDN_ASP if PDN_DONE never came; `cs43198_power_down_all` switches MCLK to the RCO first (0x010006 = 0x06), spends two reads (> 150 µs), then PDN = 0xFE, and has no caller. The player's power-off path does its own PDN_HP → PDN_DONE wait (≤ 80 ms, 1 ms polls, at 8e4d7b4; 400 polls since 9b1920e), then PDN_HP + PDN_ASP, stops I2S and drops GPIO2_2 without switching the crystal off first | [V munix@8e4d7b4:drivers/cs43198/cs43198.c; services/player/player.c (`off_dac`, `off_now`, `dac_cut`)] | `CODE:munix@8e4d7b4` |
| F.030104-16 | Click of the DAC alone at PDN_HP enable or disable: ±50 µV typ, ±100 µV max (A-weighted) | [V DS1156F2 Table 3-4 p. 14] | `DS:CS43198` |
| F.030104-17 | With HV_EN = 1, VP must be ≥ 3.3 V; below −11 dBFS the output runs from ±VCP (≈ ±1.8 V), above from ±VP_LDO (±3.0 V with HV_EN = 1, ±2.6 V with HV_EN = 0); up-switch ~20 µs, down-switch after 5.5 s hysteresis | [V DS1156F2 § 4.3 p. 28-31, § 4.3.2 p. 30, § 7.5.10 p. 114, Table 3-16 p. 21] | `DS:CS43198` |
| F.030104-18 | VD power-on reset threshold 1.15 V rising, 0.95 V falling; after POR all registers default | [V DS1156F2 Table 3-16 p. 21, § 4.1.6 p. 26] | `DS:CS43198` |
| F.030104-19 | PSRR (TA = +25 °C, 1.8 V rails, VP 3.6 V, zero data): 75 dB (VA), 80 dB (VCP), 100 dB (VP) | [V DS1156F2 Table 3-15 p. 20] | `DS:CS43198` |
| F.030104-20 | Filter to or from NOS: soft mute, 150 ms, change, unmute | [V DS1156F2 § 5.8 p. 60-61] | `DS:CS43198` |
| F.030104-21 | A rate change took 137-146 ms in the MUNIX test image of REC:M7b (stock's PLL settings; mute + output off / PLL / I2S start / output on = 81 / 5 / 38 / 16 ms, 146 ms for 48 kHz; the 81 ms mostly the PDN_DONE wait after a 30 ms soft ramp); the emulator with a DAC model shaped by REC:M7b/M7c: 22 ms; the DAC's share of the floor is its 12 ms HP power-up (total floor ≈ 15 ms) | [M REC:M7b 2026-11-30 (MUNIX test image); E emulator model; D floor] | `REC:M7b` · `NOTES:research` |
| F.030104-22 | Today's start switches the amplifier off (GPIO1_4 low) and then the DAC off (GPIO2_2 low) as its first step, so every boot begins from a powered-down DAC and runs the full power-up of R.030104-1 | [V munix@8e4d7b4:boards/ap30/base/board.c (`board_early_init`)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Why PDN_DONE must precede any clock stop.** PDN_HP starts a ramp to mute that runs on the DAC's serial clocks [M F.A30104-3];
stopping SCLK/LRCK before PDN_DONE freezes the ramp (PDN_DONE never comes while they are stopped), and powering down ASP/XSP/DSDIF or the
MCLK source out of order is the data sheet's unresponsive state [V F.030104-11]. So the stop order is a correctness rule, not a pop
refinement [D].

**D2. What to do when PDN_DONE never comes; how the unresponsive state ends.** The safe state is "output stage possibly still on, clocks
running": keep PDN_ASP = 0 and I2S running with zeros, silence the path downstream (GPIO1_4 low on the wired path; on the Bluetooth path
the module's gate; GPIO2_1 as well), count it; then either continue (rate change) or cut GPIO2_2; after a supply cut always run the full
set-up. **Recovery [D]:** the data sheet names no exit from the unresponsive state; RESET and POR set "all registers and state machines"
to defaults [V § 4.1.6], so a reset (RESET low ≥ 1 ms, or VD below 0.95 V, F.030104-18) is the only recovery known to reach a locked state
machine; a supply cut works even if GPIO2_2 turns out not to be RESET. MUNIX's driver already returns without PDN_ASP [V F.030104-15].

**D3. HV_EN and the battery.** With HV_EN = 1, the ±3.0 V VP_LDO rail needs VP ≥ 3.3 V [V F.030104-17]. If VP sits on VSYS (T.03.014-C),
VSYS ≈ V_bat − (load-sharing drop), so the loaded cell must stay above 3.3 V plus that drop; the power study derives 3.45 V loaded as
sufficient (C-12) [D]. Full scale 2.0 Vrms = 2.83 V peak needs the ±3.0 V rail; with HV_EN = 0 (±2.6 V) the 1.41 Vrms OUT_FS (2.0 V
peak) still fits [D]. Breaks if VP is on a fixed rail (then the battery dependence disappears, but VP ≥ 3.3 V must still hold).

**D4. Resume latency after a full power-down.** Crystal ≤ 6.5 ms + t_PUD 1.5 ms + set-up ≈ 32 writes × 0.165 ms + ≈ 10 reads × 0.2 ms ≈
7 ms + turn-on 12 ms ≈ 27 ms for the DAC alone [D from F.030104-5, F.030102-3, REC:T22 page 9 I2C times]; the amplifier's start and the
audio switch's mute-to-on time ([A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md)) add the rest: ≈ 35 ms with the amplifier's start (stock waits 8 ms) and no switch ramp, up to ≈ 195 ms if U7 has its relative's
160 ms mute-to-on ramp [D]. (Until 2027-01-01 this said "100-150 ms", less than the 160 ms ramp alone.) The
DAC is not the long pole.

**D5. Supply noise.** PSRR 100 dB on VP vs 75-80 dB on the 1.8 V rails at 25 °C [V F.030104-19]: battery and load noise on VP is attenuated
more than noise on the 1.8 V regulator, so the 1.8 V regulator's quality matters more than the battery's [D].

**D6. The power-up rules of § 4.1.6 on this board.** If GPIO2_2 switches a regulator (the expected answer of T.03.002-C), the chip's VP
comes up before or with GPIO2_2, and something must still assert RESET once after VP (F.A30104-1): an RC on the RESET pin, a supervisor, or
the regulator's own ramp holding RESET low. Which one is a board fact not yet known [U]. If GPIO2_2 drives RESET, asserting it is software's
job at every power-up. F.A30104-2 makes any back-powering of VL through the I2S or I2C pins while VD is off a sequencing violation, not only
an overstress ([A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) R.030102-1) [D].

**D7. The power-down wait dominates a re-clock and any PDN_HP-gated change.** PDN_DONE takes 86.9-95.4 ms at every rate from −40 dB and
107.4 ms at 48 kHz from −20 dB [M F.A30104-4], so a bound on the DAC's power-down without a fade in front is ≈ 95 ms from −40 dB and
≈ 107 ms from −20 dB (plus margin). From −40 dB the ramp covers only 87 dB (to the −127 dB bottom), so 86.9 ms is the data sheet's 1 dB/ms
(87 / 86.9 = 1.00 dB/ms; from −20 dB 107 dB in 107.4 ms, the same); only a ramp from 0 dB would take ≈ 127 ms [D from F.A30104-4 and the data
sheet's 1 dB/ms]. 44.1 kHz is ≈ 8.5 ms slower (87 dB in 95.4 ms = 0.91 dB/ms): the ramp's rate depends on the sample-rate family in a way the data
sheet does not state [D]. (Until 2027-01-01 this paragraph compared 86.9 ms with 127 dB and concluded the ramp ran faster than the data sheet.) The 272.5 ms of a first run at 176.4 kHz was the
I2S clock at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31); corrected, 86.9 ms. A stepped fade that reaches mute before PDN_HP leaves 2.6 ms. So a fade done
by volume steps before PDN_HP shortens the wait to ≈ 3 ms; the cost of every OUT_FS, HV_EN or IIR change (F.A30103-1 in
[A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md)) is this wait + the write + 12 ms.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030104-1 | Power-up: VP first, VD together with VL and VA, RESET asserted at least once after VP (by the board or by software, D6; T.03.002-C) → GPIO2_2 high → ≥ 1.5 ms → ID check → set-up with PDN_HP = 1 (crystal started; XTAL_READY polled with a limit; MCLK source switch + 150 µs; rate and slot set before the port is enabled; OUT_FS now) → I2S running with zeros → pop-free output-on, ≥ 12 ms | F.030104-1..9, F.A30104-1, F.A30104-2 | 0 · 0 (the set-up exists) · ≈ 27 ms per power-up (D4) · 0 | NAK / stuck controller; pop; rate mismatch; a chip never properly reset | SETTLED (forced by F.030104-1, F.A30104-1) |
| R.030104-2 | Power-down: mute → PDN_HP = 1 → wait PDN_DONE (clocks running, bounded wait) → PDN_ASP → I2S off, pins to GPIO low → MCLK to RCO, 150 µs, PDN_XTAL → I2C idle → GPIO2_2 low. Never toggle GPIO2_2 with I2S running except as the recovery of R.030104-3 | D1, F.030104-10, F.030104-11, F.A30104-3, F.030104-13 | 0 · ≈ 60 B code [E] · the PDN_DONE wait (≈ 87-95 ms from −40 dB at every rate, ≈ 107 ms from −20 dB; ≈ 3 ms after a stepped fade, F.A30104-4) + 150 µs · 0 | unresponsive chip; back-powering of VL | SETTLED (forced by F.030104-11, F.A30104-3) |
| R.030104-3 | PDN_DONE missing: keep PDN_ASP = 0 and the clocks running while waiting, silence downstream, count; to recover, stop the clocks and pull the DAC's inputs low, then GPIO2_2 low ≥ 1 ms (RESET width), then a full set-up ([A3.01.10 CS43198: faults, and scrubbing by read-back](10-faults-and-scrubbing.md) R.030110-2) | D2, F.030104-3 | ≈ 4 B counter · ≈ 60 B code [E] · 1 ms + a full set-up ≈ 27 ms · 0 | a locked DAC until reboot | WORKING |
| R.030104-4 | HV_EN = 1 requires VP ≥ 3.3 V; if VP follows the battery, HV_EN must be 0 (with OUT_FS 1.41 V) below the loaded threshold of C-12, changed at the next pause (PDN_HP-gated) | D3, F.030104-17 | 0 · ≈ 40 B code [E] · one battery compare per pause + the PDN_HP sequence when it changes · 0; the highest level drops to 1.41 Vrms near empty | peak clipping when VP_LDO drops out | WORKING C-12 |
| R.030104-5 | NOS on/off only with soft mute, 150 ms, change, unmute (and the data sheet's calibration sequence, which stock skips) | F.030104-20 | 0 · ≈ 30 B code [E] · 150 ms of silence per change · 0 | pop at the filter change | SETTLED (forced by F.030104-20) |
| R.030104-6 | The DAC is re-powered only by a full set-up; no partial "resume" after GPIO2_2 low | F.030104-18 | 0 · 0 · ≈ 27 ms per re-power · 0 | registers at defaults (−60 dB, powered down) | SETTLED (forced by F.030104-18) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030104-1 | PDN_DONE after an immediate mute (signal already zero) | expected ≤ 1 ms (F.A30104-3: 0.2 ms when the ramp is over); budget 70 ms if a fixed ~50 ms turns up | T.03.103-W |
| E.030104-2 | Stop with the serial clock already stopped (as stock's player exit does) | forbidden; if it happens, PDN_DONE comes only after the clocks restart (F.A30104-3) | T.03.102-W |
| E.030104-3 | VD dip while playing (brown-out, ESD) | DAC POR → silence at −60 dB; detect via ASP error / NAK / read-back; re-run from the supply step | T.03.117-W |
| E.030104-4 | Battery near cut-off with HV_EN = 1 | peaks clip as VP_LDO drops out; switch HV_EN off at the next pause | T.03.014-C |
| E.030104-5 | Stock 100 ms warm-up: after its set-up the player runs I2S1 at 48 kHz for 100 ms with ASP_SPRATE still 0 (32 kHz), a mismatch in the data sheet's terms | rate set in the set-up | none |
| E.030104-6 | Crystal fails to start (XTAL_ERROR or no READY in 500 ms) | abort the set-up, power down, report; no audio | T.03.113-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030104-1 | Replace stock's fixed 80 ms crystal wait with the XTAL_READY poll (done in MUNIX) | ~80 ms less first-play latency | 0 · ≈ 40 B code · 2 ms polls · 0 | high (ready at the first poll, REC:M7b) | none | C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences |
| O.030104-2 | First play: shrink stock's 500 ms before unmuting; the DAC needs 12 ms, the amplifier is unspecified | up to ~450 ms faster first sound | 0 · 0 · 0 · 0 | medium | T.03.120-W | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.030104-3 | Long pause: output off (PDN_HP, PDN_DONE) but keep registers and supply; after minutes, GPIO2_2 low | 26 mW → 0.58 mW (standby) or ≈ 0 (off) ([A3.01.11 CS43198: energy per state](11-energy.md)) | 0 · ≈ 50 B code · resume pays 12 ms (HP) or ~27 ms (full) · saves up to ≈ 8 mA at the cell | high | the hold timing chosen in C7.06.04 | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.A30104-1 | Fade by volume steps to mute before PDN_HP, so PDN_DONE follows in ≈ 3 ms instead of 87-107 ms (F.A30104-4) | ≈ 85-105 ms shorter re-clock and power-off | 0 · ≈ 30 B code · ≈ 40 I2C writes over the fade (≈ 7 ms of bus) · 0 | high (measured at 44.1 and 48 kHz) | a fade curve that does not click ([A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](06-ramps-and-auto-mute.md)) | C7.06.02 Rate switching: the sequence and its floor |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030104-1 | DAC control logic (unresponsive state) | ASP/XSP/DSDIF or the MCLK source powered down before PDN_HP/PDN_DONE | NAK or no PDN_DONE | GPIO2_2 low ≥ 1 ms, full set-up | R.030104-2 |
| C.030104-2 | VL rail (half-powered chip) | GPIO2_2 low with I2S or pull-ups driving high | wrong or no answers after power-up | all inputs low, supply off, full set-up | R.030104-2; [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) R.030102-1 |

## 8. Protection and security
K3 code can run any order (e.g. stop the clocks under a live output), locking the DAC until a supply cut (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the damage is loss of audio,
not of hardware, and does not persist: GPIO2_2 always recovers it [D]. No K1/K2 path without an escape. The defence is code review and one
driver (prevention against bugs only). No security-relevant state lives in these sequences.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| PDN_DONE with clocks vs stopped (partly answered by F.A30104-3; its 176.4 kHz timing part answered (REC:T22 second run), F.A30104-4) | T.03.102-W | soft mute 130 ms + PDN_HP, clocks on: ≤ 5 ms; clocks stopped: none in 500 ms, then ≤ 130 ms after restart | PDN_DONE without clocks: the order does not matter | R.030104-2 |
| PDN_DONE after an immediate mute | T.03.103-W | ≤ 1 ms | ~50 ms fixed | re-clock budget (C7.06.02 Rate switching: the sequence and its floor) |
| Why did the ramp take 272.5 ms at 176.4 kHz in a first run (F.A30104-4)? **Answered (REC:T22 second run):** the I2S clock ran at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31); with the clock corrected, 86.9 ms like the other rates | T.03.103-W (extended part): answered (REC:T22 second run) | — | — | D7: the power-down bound is ≈ 95 ms from −40 dB, ≈ 107 ms from −20 dB |
| Crystal start time | T.03.113-W | a few ms (first poll, REC:M7b) | > 80 ms | O.030104-1 |
| VP on VSYS or a regulator? | T.03.014-C | VSYS | fixed rail | R.030104-4 |
| GPIO2_2 = RESET or regulator EN; if EN, what asserts RESET after VP (F.A30104-1)? | T.03.002-C (extended to pin 28's net) | regulator EN, RESET held by an RC or supervisor | RESET pin on GPIO2_2 (VIH in the VP domain), or RESET tied high | R.030104-1, D6 |

## 10. Cross-links
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) — pins, levels and t_PUD.
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — where VP, VA, VD and VL come from.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — what each reset leaves on the board.
- [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md) — why a step in the output is heard.
- C7.06.02 Rate switching: the sequence and its floor — the re-clock that runs these sequences.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the output goes down while idle.
- C7.06.06 LRCK runs whenever the DAC's port is up — keeping the clocks running.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) — the DAC's safe state at start.
- [B5.01.13 DAC supply and I2S1 set-up per stream (door operation 13)](../../startup/07-door-operations/13-dac-power-and-i2s-init.md) — the set-up door operation that powers the DAC.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the first stores at every entry.
- C10.01.01 Brown-out — what a supply dip does.
- [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../02-rt6863-amplifier/03-pops-and-sequencing.md) — the amplifier's place in these orders.
- [A3.01.05 CS43198: clocking and sample rates](05-clocking-and-rates.md) — the clock sources these steps switch.
- [A3.01.11 CS43198: energy per state](11-energy.md) — what each powered state draws.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public); second run of the DAC power-down part 2027-01-01 with the 176.4 kHz I2S clock corrected |
| `REC:M7c` | device record M7c "M7c: soak, power cycle, microphone probe (T5 steps 9, 13; AU-A4, AU-A15)", run 2026-12-06; munix docs/m7c.md @8e4d7b4 (public) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
