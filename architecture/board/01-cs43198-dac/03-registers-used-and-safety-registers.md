# A3.01.03 CS43198: registers used, and the safety registers

> A3.01.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which DAC registers does the player write, what do they mean, and which of them can hurt a listener if wrong?
**Answer:** about 40 registers at set-up (crystal, ASP slave frame, PCM path, Class H, OUT_FS, detect off, interrupt masks, MCLK
source), then at run time only volume (0x090001/2), PCM path control (0x090003: ramp mode and mute), rate (0x01000B) and power-down
(0x020000). **Safety registers** are those whose wrong value makes the output louder than chosen or unstable: PCM volume, OUT_FS /
`+1dB_EN`, HV_EN, the mute bits, the IIR coefficients and enables. They have one owner, are written with a read-back compare before the
output is unmuted or raised, and a mismatch forces silence. A single bit flip in a volume write can add up to +64 dB. Everything in the
playback chain except volume, mute and the PCM filter may change only with PDN_HP = 1.
**Status:** register meanings SETTLED (data sheet + stock); the read-back rule WORKING; when to re-read SETTLED C-16.




## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030103-1 | Reset values read on the device after power-up (= data-sheet reset values except 0x090000): 0x010006 06, 0x01000B 01, 0x020000 FE, 0x020052 04, 0x080000 30, 0x090000 0A (data sheet: 02; reserved bit 3 set), 0x090001/2 78, 0x0B0000 1E, 0x0D0000 04, 0x0D0001 00, 0x0F0000/1 00, 0x0F0010 FF | [M REC:M7a 2026-11-30 runs R2/R3] | `REC:M7a` · `NOTES:spec-audio` |
| F.030103-2 | PCM volume `PCM_VOLUME_A/B` (0x090002 / 0x090001): 0.5 dB per code, 0 dB … −127 dB, 0xFF = mute; reset 0x78 = −60 dB | [V DS1156F2 § 4.2.1 p. 27, § 7.5.3-7.5.4 p. 112; M REC:M7a 2026-11-30] | `DS:CS43198` · `REC:M7a` |
| F.030103-3 | PCM Path Signal Control 1 (0x090003): bit 7 PCM_RAMP_DOWN, bit 6 PCM_VOL_BEQA, bits 5:4 PCM_SZC, bit 3 PCM_AMUTE (mute after 8,192 consecutive static samples of +1, 0 or −1; one non-static sample releases it), bit 2 PCM_AMUTEBEQA (mute only when both channels are static), bit 1 MUTE_A, bit 0 MUTE_B | [V DS1156F2 § 7.5.5 p. 112] | `DS:CS43198` |
| F.030103-4 | Stock and MUNIX write 0x090003 = 0xEC: ramp-down on filter change, B follows A, soft ramp (SZC 10), auto-mute on (only when both channels are static), unmuted. With VOL_BEQA set, a write to volume B does nothing | [V stock V1.7.8 (set-up step 10); V munix@8e4d7b4:drivers/cs43198/cs43198.c (`cs43198_play_setup`); V DS1156F2 § 7.5.5 p. 112 (bit 6)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `DS:CS43198` |
| F.030103-5 | PCM_SZC: 00 immediate, 01 zero cross, 10 soft ramp (reset value), 11 soft ramp on zero crossings; the ramp moves in 1/8 dB steps at about 1 dB/ms. No rate or timeout is given for 01/11 | [V DS1156F2 § 4.2.1 p. 27, § 7.5.5 p. 112; U timeout] | `DS:CS43198` |
| F.030103-6 | OUT_FS (0x080000): 10 = 1.41 Vrms, 11 = 1.73 Vrms (4.90 Vpp), 11 + `+1dB_EN` = 2.0 Vrms (5.70 Vpp, only with HV_EN = 1); **00 and 01 reserved on the CS43198**; OUT_FS and `+1dB_EN` "must only be updated when PDN_HP is set" | [V DS1156F2 § 7.5.1 p. 111, Table 3-4 p. 13] | `DS:CS43198` |
| F.A30103-1 | "PDN_HP needs to be set before making any changes to the playback signal chain set-up", except volume and mute functions and the PCM filter settings; the programmable IIR "can only be programmed when PDN_HP is set" (otherwise "non-expected behavior") | [V DS1156F2 § 4.1.7 p. 26; § 4.13 p. 54] | `DS:CS43198` |
| F.030103-7 | Stock gain: "high" writes 0x31 (OUT_FS 11 + `+1dB_EN`, 2 Vrms, valid with HV_EN = 1); "low" writes 0x10 (OUT_FS 01, reserved); the settings menu writes it directly, not under PDN_HP = 1 | [V stock V1.7.8 (set-up step 12, settings menu)] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030103-8 | On the relative CS43131, OUT_FS 01 gives 2.81 Vpp = 1.0 Vrms, 3 dB below 1.41 V, so stock's low gain is probably 1.0 Vrms on a code Cirrus does not guarantee for the CS43198 | [S rel (CS43131 sheet DS1155F2, no copy on file); D for the reading] | `NOTES:research` |
| F.030103-9 | Class H register 0x0B0000 = 0x1E: adaptive supply (ADPT_PWR = 111), HV_EN = 1 (VP_LDO 3.0 V, needs VP ≥ 3.3 V and applies to loads ≥ 600 Ω; 2.6 V with HV_EN = 0) | [V stock V1.7.8 (set-up step 1); V DS1156F2 § 7.5.10 p. 114, § 4.3 p. 28, Table 3-16 p. 21] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030103-10 | Headphone detect disabled (0x0D0000 = 0x04); the DAC's detect input sees neither jack anyway | [V stock V1.7.8 (set-up step 13); M REC:M7a 2026-11-30 run R3] | `STOCK:V1.7.8` · `REC:M7a` |
| F.030103-11 | Filter 0x090000 from the user setting (HPF on in all): 0x02 fast/low latency, 0x42 fast/phase-compensated, 0x82 slow/low latency, 0xC2 slow/phase-compensated, 0x22 NOS; the data sheet enables NOS with an extra calibration sequence, stock writes the bit only | [V stock V1.7.8; V DS1156F2 § 7.5.2 p. 111, § 5.8 p. 60-61] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030103-12 | Stock volume mapping: user 0-100 (default 30) → v = volume × 6/5; v = 0 → 0xFF and GPIO2_1 = 1; v = 1..4 → codes 200/177/157/137; v ≥ 5 → code 122 − v (volume 100 = −1 dB, one user step 0.6 dB); with a Bluetooth receiver connected the code is lowered by 15/10/5 for codes ≥ 71 / 41-70 / 21-40 (up to 7.5 dB louder); default 30 → code 86 = −43 dB | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030103-13 | Stock's DAC set-up writes 0 dB volume at step 10 and the user volume only later | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030103-14 | MUNIX writes the target volume during the set-up, before the HP stage powers up | [V munix@8e4d7b4:drivers/cs43198/cs43198.c (`cs43198_play_setup` writes `p->volume`; `cs43198_output_on` clears PDN_HP later)] | `CODE:munix@8e4d7b4` |
| F.030103-15 | MUNIX's driver has `cs43198_ramp(how)` to select SZC 00/10/11 and `cs43198_mute` setting bits 1:0 by read-modify-write; `cs43198_set_volume` writes B then A; every write to PCM_VOL_A/B is clamped in the driver to no less attenuation than `loudest` (set from the volume limit before first use) | [V munix@8e4d7b4:drivers/cs43198/cs43198.c; services/player/player.c (`dac.loudest`)] | `CODE:munix@8e4d7b4` |
| F.030103-16 | Interrupt status is sticky and cleared by reading 0x0F0000/1; masks at 0x0F0010/11; the ASP error group (EARLY/LATE, NOLRCK), DAC_OVFL_INT, PDN_DONE, XTAL_READY/ERROR exist | [V DS1156F2 § 4.11 p. 50-51, § 7.6 p. 115] | `DS:CS43198` |
| F.030103-17 | DRE (dynamic range enhancement) is undocumented and on after reset; reached through the 0x99 test key: `0x0C0001` = 0 off, 1 on (+ 0x0C0056 = 0x2F) | [S (the writes as found in two open drivers; effect not measured)] | `NOTES:research` |
| F.030103-18 | Stock writes an undocumented test register: 0x010010 = 0x99, 0x180000 = 0x45, 0x010010 = 0 | [V stock V1.7.8 (set-up step 17)] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030103-19 | Today's player reads INT_STATUS2 every 500 ms while the DAC is up, also while music plays | [V munix@8e4d7b4:services/player/player.c (main loop, `t_int`)] | `CODE:munix@8e4d7b4` |
| F.A30103-2 | "To avoid potential interference problems, the I2C control-port pins must remain static if no operation is required" | [V DS1156F2 § 4.12 p. 51] | `DS:CS43198` |

## 3. Derivation
**D1. One flipped bit in a volume write.** Codes are 0.5 dB each [V F.030103-2]. Flipping bit 6 changes the code by 64 = 32 dB; bit 7 by
128 = 64 dB; 0x78 → 0x00 (reset value replaced by zero) is +60 dB [D]. I2C has no error detection [S, I2C specification UM10204]. So a
corrupted write is a hearing hazard, not a cosmetic error.

**D2. Worst level reachable by a hostile or buggy writer.** 0 dB, OUT_FS 11 + `+1dB_EN`, HV_EN = 1 → 2.0 Vrms at the DAC. Through the
amplifier the vendor's balanced figure is 137 mW at 32 Ω: on a 100 dB/mW headphone S + 10·log10(137) = 121.4 dB SPL [D from the vendor
figure, [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md)]. On a 110 dB/mW 16 Ω IEM, 2 Vrms would be 250 mW → ~134 dB SPL *if the
amplifier could deliver it* [D]; the amplifier's limit is in A3.02.01. Either is far above the ≈ 85 dB SPL 8 h reference [S]. Hence the
level registers are safety state ([A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md)).

**D3. Cost of a read-back.** One extra 4-byte header + 1-byte read ≈ 0.15 ms on the wire at 400 kHz, 201-216 µs measured with the
controller [M REC:T22 2027-01-01 page 9], per write. A volume step is user-paced (≤ ~10/s), so ≤ 2.2 ms of bus time per second while
the wheel turns [D].

**D4. Why volume stays in the DAC, not on core B** (summary; the rule lives in C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back, the open question
in C-45). With no MPU any bug can write the PCM ring; with the volume in the DAC the worst instantaneous signal at the ear is digital full
scale at the chosen setting; with software volume a stray ring write could reach 0 dB [D]. Noise does not decide: a digital gain before a
24-bit output costs ≤ 0.4 dB of noise floor at the levels used [D, summarised from the noise-floor study].

**D5. Why no periodic read-back (C-16).** The data sheet asks for static control pins when no operation is needed [V F.A30103-2]; periodic
I2C is a burst of edges every read (≈ 0.2 ms each). A read at level changes, before an unmute and in silence catches every upset that
follows a user action, a track boundary or a pause, with no bus activity during music [D]. What this leaves: an upset that *raises* the level
without a POR during steady playback stays until the next quiet moment (at most one track; one album when gapless). A POR lowers the level
(D6), so only register flips matter, and ESD-class soft upsets during steady playback are rare and uncounted (T.03.031-D). A low-rate
compare in album gaps may follow a measurement (T.17.154-W / T.08.016-B) [D].

**D6. A DAC reset fails towards silence.** After POR: volume 0x78 (−60 dB), all blocks powered down (0x020000 = 0xFE), OUT_FS 0x30
[M F.030103-1; V DS1156F2 § 7 reset values] [D]. So the dangerous upsets are register flips, not resets.

**D7. What a PDN_HP-gated change costs.** F.A30103-1 gates OUT_FS, HV_EN, `+1dB_EN`, the IIR and every other chain setting behind
PDN_HP = 1. A live change therefore costs a ramp to mute, PDN_HP → PDN_DONE (86.9-95.4 ms measured from −40 dB at every rate, 107.4 ms from −20 dB; a first run's 272.5 ms at 176.4 kHz was the I2S clock at twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31, corrected 86.9 ms: [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md)
F.A30104-4), the write, and the pop-free turn-on (≥ 12 ms) [D]: at least ≈ 100 ms of silence per change (87 + 12), at most ≈ 120 ms (107 + 12) plus the writes. This is why a DAC-side EQ edit
cannot be live ([A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md)).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030103-1 | Safety registers = PCM volume A/B, the 0x090003 mute/ramp bits, OUT_FS/`+1dB_EN`, HV_EN/Class H, 0x020000 power-down, IIR enables and coefficients. Exactly one driver may write them; apps and core B must have no path to them | D1, D2; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back | 0 · 0 · 0 · 0 | any writer can raise the level | WORKING |
| R.030103-2 | Every safety-register write is followed by a read-back compare before the mute is released or the level raised; a mismatch forces silence (GPIO1_4 low on the wired path; on the Bluetooth path the DAC's own mute and the module's gate; GPIO2_1 high as well) and a re-write | D1, D3, F.030103-2 | ≈ 16 B shadow [E] · ≈ 150 B code [E] · one read ≈ 0.2 ms per safety write [M REC:T22 2027-01-01 page 9] · 0 | a corrupted write plays at up to +64 dB | OPEN C-2 (the silencing line; the read-back itself WORKING) |
| R.030103-3 | The driver that writes the volume registers enforces the level limits itself (the lowest layer): no upward jump > 6 dB without a ramp, never 0 dB as an intermediate step (stock does at set-up, F.030103-13), the target volume written before the HP stage powers up (F.030103-14). The start level itself is a product policy (choice: D1.00.01 Start cap and wait for Play: the values, and what counts as a start); the clamp mechanism is C7.09.02 Start limit mechanism: the start clamp and the crash flag | F.030103-13, F.030103-14, D1 | 1 B limit · ≈ 20 B code [E] · one compare per write · 0 | a loud first second | WORKING |
| R.030103-4 | DAC registers are re-read only at level changes, before an unmute and in silence (pause, mute, re-clock, track end); never periodically while music plays, because the control pins must stay static when no operation is needed | F.A30103-2, D5 | 0 · ≈ 50 B code [E] · ≈ 5 reads ≈ 1 ms per event · 0 | interference from bus edges during music; or, with no re-reads at all, an undetected upset | SETTLED C-16 |
| R.030103-5 | Software must change OUT_FS, HV_EN, `+1dB_EN`, the IIR coefficients and enables, and any other playback-chain setting except volume, mute and the PCM filter only with PDN_HP = 1, i.e. with the full power-down / turn-on of [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md); "low gain" is OUT_FS 0x20 (1.41 Vrms), never the reserved 0x10 | F.030103-6, F.030103-7, F.A30103-1, D7 | 0 · 0 · ≥ 100 ms of silence per live change (D7) · 0 | undefined output level on an unguaranteed code; pop; "non-expected behavior" of the IIR | SETTLED (forced by F.030103-6, F.A30103-1) |
| R.030103-6 | With VOL_BEQA set, only volume A needs writing: one register write per step | F.030103-4 | 0 · 0 · saves one write ≈ 165 µs per step · 0 | a wasted access per step | SETTLED (forced by F.030103-4) |
| R.030103-7 | Every automatic DAC behaviour is set to a stated value for a stated reason: auto-mute, ramp mode, ramp-down on filter change, HPF (stays on: no DC into voice coils even from a stream with a DC offset), detect. The values are chosen in C7.06.05 The DAC's automatic behaviours, set deliberately | F.030103-3, F.030103-10, F.030103-11 | 0 · 0 (the set-up writes exist) · 0 · 0 | behaviour by accident | WORKING |
| R.030103-8 | After any DAC reset or re-power: full set-up with the output muted until the volume read-back matches | D6, R.030101-1 | as R.030101-1 + one read · 0 | a re-init at the wrong level | WORKING |
| R.030103-9 | Undocumented registers (0x18xxxx, 0x0Cxxxx behind the 0x99 key) have no stated analog effect: any write to them is an experiment. Whether to keep stock's single 0x180000 = 0x45 write is a choice (choice: C7.06.05 The DAC's automatic behaviours, set deliberately); DRE only as an experiment ([A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](09-errata.md)) | F.030103-17, F.030103-18 | 0 · 0 · 0 · 0 | unknown analog behaviour | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030103-1 | Volume 0 → 1 | mute/unmute in SZC 10, not a jump from code 0xFF | T.03.100-W |
| E.030103-2 | Gain setting changed while playing | ramp volume down, PDN_HP = 1, change OUT_FS, PDN_HP = 0, ramp back | T.03.023-B |
| E.030103-3 | Headphones plugged during playback | whether the start limit applies again is a product policy (D1.00.02 Headphone plug policy: what the player does after the debounce); the hardware part: the plug edge is the level change that triggers a read-back | none (decision) |
| E.030103-4 | Read-back mismatch on an idle DAC | mute, re-write, count; after 3 mismatches, full set-up | T.03.117-W |
| E.030103-5 | Bluetooth connected | the DAC level suits the module's analog input ([A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md)); the level policy is D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts | T.03.159-W |


## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030103-1 | SZC = 11 for volume steps while playing; 10 in the same write that mutes (mute and mode share 0x090003) | step spill at 440 Hz −36 → −54 dB, at 1.1 kHz −46 → −54 dB (simulation) | 0 B RAM · one extra bit field per write · 0 · 0 | medium (the model assumes one 1/8 dB step per half period) | T.03.100-W, T.03.101-W | C7.06.01 Ramps: no step without a ramp, no ramp inside music |
| O.030103-2 | Shadow copy of every safety register in RAM, compared on read-back | read-back without a second table lookup | ≈ 16 B RAM · ≈ 40 B code [E] · 0 · 0 | high | none | C10.05.03 Configuration scrubbing |
| O.030103-3 | Batch the set-up writes with auto-increment ([A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) O.030102-2) | ≈ 0.8 ms per set-up | 0 · ≈ 20 B code · saves ≈ 0.8 ms · 0 | high | none | C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030103-1 | volume register | I2C bit error, ESD, stray write | read-back vs shadow | mute, re-write | R.030103-2 |
| C.030103-2 | OUT_FS / HV_EN | same | read-back | mute, PDN_HP, re-write | R.030103-2, R.030103-5 |
| C.030103-3 | all registers | POR (VD below the POR threshold) | ASP error / NAK / mismatch | full set-up muted (R.030103-8) | supply margins ([A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md)) |
| C.030103-4 | IIR coefficients | stray write → unstable filter, oscillation to full scale | DAC_OVFL_INT count; read-back | disable sections, re-validate (under PDN_HP = 1) | [A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md) |

## 8. Protection and security
K3 native code reaches I2C1 and so every safety register (C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix); no
hardware stops it (no MPU). K1/K2 reach it only after an escape. Defence in layers, each called by its real name: one owner
(prevention against honest bugs only); read-back and event re-reads (detection, bounded by R.030103-4's events); the amplifier's
own output limit (the only bound that holds against K3; [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md)). A
Bluetooth frame never raises the volume above the driver's limit without a matching action on the device. Persistence: none in the chip;
a wrong level lasts until the next write or power cycle. Residual: K3 can play at 0 dB / 2 Vrms for as long as it runs (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Cost: ~0.2 ms bus
time per checked write; ~16 B shadow.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Level at OUT_FS 0x10 vs 0x20 vs 0x31 | T.03.023-B | 0x10 is 3.0 ± 0.3 dB below 0x20 | equal or silent | R.030103-5 |
| Does SZC 11 make detents softer? | T.03.100-W | mode 11 clearly softer | no difference → DRE off in the same image, then a core-B ramp | O.030103-1 |
| Zero-cross wait bound in mode 11 (F.030103-5) | T.03.101-W | 30 Hz tone: new level within 0.5 s | slower → mode 10 for large changes | O.030103-1 |
| Read-back recovery path works after a forced DAC reset | T.03.117-W | a 5 ms GPIO2_2 drop while playing is detected, output muted, set-up re-run at the limited level | re-init at the old level or not detected | R.030103-2, R.030103-8 |
| Do event reads alone leave the level upsets uncaught long enough to matter? | T.17.154-W / T.08.016-B | no upset counted during steady playback | upsets counted → a low-rate compare in album gaps | R.030103-4 |

## 10. Cross-links
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) — the bus these registers travel on.
- [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md) — why a level is a hazard.
- [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](../../physics/09-mathematics/04-error-detection-codes.md) — why I2C catches no bit error.
- C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the one writer of the level.
- C7.09.02 Start limit mechanism: the start clamp and the crash flag — the clamp at every start.
- C7.09.04 Electrical quiet: no periodic I2C while music plays — no bus activity while music plays.
- C7.06.05 The DAC's automatic behaviours, set deliberately — the chosen values of auto-mute, ramps, filter.
- C10.05.03 Configuration scrubbing — read-back as a fault mechanism.
- C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the driver interface.
- [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](06-ramps-and-auto-mute.md) — what the ramp bits do to the sound.
- [A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](07-internal-iir-filter.md) — the IIR registers and their PDN_HP rule.
- [A3.01.10 CS43198: faults, and scrubbing by read-back](10-faults-and-scrubbing.md) — what fails and how it is found.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — the lines that silence the output.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public); second run of the DAC power-down part 2027-01-01 with the 176.4 kHz I2S clock corrected |
