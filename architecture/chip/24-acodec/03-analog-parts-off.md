# A2.24.03 ACODEC analog parts: reset states, power-down, what powering them would do

> A2.24.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which analog sections of the internal codec exist, in which power state reset leaves them, how they are kept off, and what happens if
something powers them. The codec's reference (bandgap, VAG), ADC, DAC, capless headphone driver, line outputs, mic amplifiers, input muxes
and mic-bias outputs are all unused on the AP30, and almost all reset to **off** (RTCFG2 = 7, ADCCFG0 = 0xD8, DACACFG2 = 7, HPLOCFG3 = 0x0F,
LICFG4 = 0x33 measured — the TRM prints 0x00). The exception on paper is the **line-out stage (HPLOCFG5 = 0 = "on")**, probably inert with
the reference off (a test is pending). Their currents are undocumented and the **board wiring of their balls is unknown**, so a powered
headphone or line driver could push up to ~62 mA peak into whatever the balls touch. What the hardware forces: a core-only reset keeps a
previous image's analog state, so the off state has to be written, not assumed; and nothing analog may be powered until the balls' wiring is
known. The PLL's power state is in A2.24.02. Status: reset states SETTLED; currents and wiring [U].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022403-1 | Reset power state: reference off (RTCFG2 = 7; measured 0x07 at image entry); ADC off and muted (ADCCFG0 0xD8, ADCCFG1 0xC0); DAC off (DACACFG2 = 7); headphone stages off and outputs shorted to VGND (HPLOCFG3 = 0x0F); line-out stage and buffer bits 0 = "power on" (HPLOCFG5 = 0) but with the reference off; mic/mux power-down LICFG4 = **0x33** (the TRM prints 0x00); DACPOPD 0xB0 = DAC automatic power control on, anti-pop on, DAC automatic power-down | [V] + [M REC:M7c, REC:M7d] | RK-TRM-1.0 register summary pp. 150-152 and detail pages |
| F.022403-2 | Reference registers: **RTCFG0** 0x080 reset 0: 7 HALF_ADC_BUF, 6 HALF_VAG_BUF, 5:4 IBIAS_ANA_SEL (100/80/120/140 %), 3:0 IBIAS_BIT opamp bias 33-200 % (debug). **RTCFG1** 0x084 reset 0: 7 BOOST_ADC_BUF, 6 BOOST_VAG_BUF, 5 REF_ADC_SEL (1.2/1.5 V), 4:3 VAG_SEL (1.6/1.47/1.745/1.92 V), 2:0 VBG_TRIM 1.189-1.292 V (debug). **RTCFG2** 0x088 reset 0x07: 2 IBIAS_PWD, 1 VAG_BUF_PWD, 0 REF_PWD (1 = off) | [V] + [S] | RK-TRM-1.0 9.4 |
| F.022403-3 | ADC power registers: **ADCCFG0** 0x0C0 reset 0xD8: 7 ADC_L_PWD, 6 ADC_R_PWD, 5 clock edge, 4 DEM, 3 DITH_OFF, 2:0 dither clock (debug). **ADCCFG1** 0x0C4 reset 0xC0: 7/6 ADC_MUTE_L/R, 5:0 bias/timing debug bits | [V] | RK-TRM-1.0 9.4 |
| F.022403-4 | DAC analog registers: **DACACFG0** 0x100 reset 0: 7 DAC_AMP_INC2DB, 6 clock edge, 5 DAC_MAX_OUT, 4 INC_DAC_RSTB, 3:2 NBIAS, 1:0 PBIAS (debug). **DACACFG1** 0x104: 2 INC_DAC_SWITCH, 1 STOP_DAC_RSTB, 0 STOP_DAC_SW (debug). **DACACFG2** 0x108 reset 0x07: 2 PWD_DACBIAS, 1 PWD_DACL, 0 PWD_DACR (1 = off). **DACPOPD** 0x140 reset 0xB0: 7 ATPCE auto power control, 6 HPSEL (0 line-out, 1 headphone), 5 SMTPO smart power-on, 4 ANTIPOP, 0 DACATPO (1 = auto power-on) | [V] | RK-TRM-1.0 9.4 |
| F.022403-5 | Input registers: **LICFG0** 0x180: 6:4 MICBIAS_SEL 1.5/1.8/2.0/2.2/2.5/2.8/3.0/3.3 V, 3:2 MIC_L_BOOST, 1:0 MIC_R_BOOST (0/10/20/30 dB). **LICFG1** 0x184: 5/4 MIC_L/R_DIFF_EN, 3:2 / 1:0 MUX_L/R_IN_SEL (line 1 / line 2 / mic). **LICFG2** 0x188 reset 0x66: MUX_L/R_GAIN −18..+27 dB in 3 dB steps (6 = 0 dB). **LICFG3** 0x18C: 3:2 CHOP_SEL 200/400/800 kHz, 1 MIC_CHOP_EN, 0 MUX_CHOP_EN. **LICFG4** 0x190: printed as a copy of LICFG3 (reset 0x00); really 5/4 mic amp L/R power-down, 1/0 input mux L/R power-down, 1 = off; reads 0x33 | [V] + [S] + [M REC:M7d] | RK-TRM-1.0 9.4 |
| F.022403-6 | Output registers: **HPLOCFG0** 0x1C0: 3:2 INC_LO_AMP 0/3/6/9 dB, 1 LO_VAG_RISE_SLOW, 0 LO_OUT_VAG. **HPLOCFG1** 0x1C4: 4:3 INC_HP_AMP, 2 HP_TWO_STAGE, 1 INC_OC_RANGE (higher over-current threshold), 0 HP_OPAMP_HALF_BIAS. **HPLOCFG2** 0x1C8: printed as a copy of HPLOCFG1 ("debug only"), real meaning unknown. **HPLOCFG3** 0x1CC reset 0x0F: 3 PWD_HP_OSTG, 2 PWD_HP_VGND, 1 PWD_HP_BUF (1 = off), 0 HP_SHORT_OUT (1 = outputs tied to VGND). **HPLOCFG4** 0x1D0: 4 HP_ANTIPOP_EN, 3:0 antipop gain 0..−15 dB. **HPLOCFG5** 0x1D4 reset 0: 6 PWD_LO_OSTG, 5 PWD_LO_BUF (1 = off; **reset 0 = on**), 4 LO_ANTIPOP_EN, 3:0 antipop gain | [V] | RK-TRM-1.0 9.4 pp. 175-176 |
| F.022403-7 | TRM errata: LICFG4 printed as a copy of LICFG3 (reset 0), really a power-down register reading 0x33; HPLOCFG2 printed as a copy of HPLOCFG1 — the same pattern, meaning unknown; HPLOCFG3 is marked "debug only, maintain default value" although it holds the main headphone power switches | [V] + [M REC:M7d] + [D suspicion] | RK-TRM-1.0 pp. 175-176 |
| F.022403-8 | The headphone output with an `HP_VGND` pin is **capless**: the headphone return is driven at VAG instead of ground, so the outputs need no DC-blocking capacitor; pop suppression therefore means moving VAG and the outputs together and slowly | [D from RK-TRM-1.0 fig. 9-1 (VAG → HP_VG → HP_GND) and the HP_VGND opamp power bit] | RK-TRM-1.0 fig. 9-1 |
| F.022403-9 | The headphone driver is rated 1 Vpeak into 16 or 32 Ω; the datasheet gives only levels and S/N (100 dB A-weighted DAC → HP); analog block currents are not documented | [V prelim] + [U currents] | RK-DS-1.8 table 3-8 |
| F.022403-10 | The board wiring of HPL_OUT (L5), HPR_OUT (K6), HP_VGND (L6), LINEOUT_L/R (L10/L9), MICBIAS_L/R (J7/J6) and VREF is unknown; a test image saw no DC change with the bias code (bias unconnected or not enabled) | [U] + [M REC:M7d] | test T.A2.544-C |
| F.022403-11 | Stock writes no DAC, headphone, ADC, mic, reference, I2S-port or test register anywhere | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022403-12 | Today's input-side driver (used only by test images): reference on (REF, 200 ms, then VAG buffer + bias), the ADC path per TRM 9.3.1, the LICFG4 power switches, I2S TX master 64 fs, and off paths; its reference-off call turns the reference off but leaves RTCFG0/1 and LICFG0 (the bias-voltage code) as written — harmless with the reference off. No product code calls it, and the product writes no power-down of the line-out stage (HPLOCFG5 stays at reset 0) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/acodec/acodec.c |
| F.022403-13 | The ADC path works but nothing on the board is wired to its inputs: the player's microphone is on the Realtek USB-audio chip | [M REC:M7d] | REC:M7d; A3.03 (ALC5686) |
| F.022403-14 | TRM analog power-up order (if the path were used): reference on with anti-pop (REF_PWD = 0, wait 200 ms, VAG buffer + bias on, **wait 6 s**), volume control (fade, zero cross), DACSR, clocks, I2S RX, 1 ms, DAC_EN, DACPOPD auto power-on; song switch: ATPO = 0, 1 ms, DAC off, I2S RX off, clocks off, PLL, I2S RX, DAC (no reference flow) | [V] | RK-TRM-1.0 9.3.1 pp. 149-150 |
| F.022403-15 | No current figures exist for the ACODEC's analog REF, ADC, DAC and headphone amp; the analog state the loader and stock hand over is an unknown of the SoC | [V (absence)] + [U figures] | RK-TRM-1.0 ch9; RK-DS-1.8 |

## 3. Derivation
**D1. Why write the off state instead of trusting reset.** Three paths leave analog parts on: (a) reset itself leaves the line-out stage
"on" on paper [F.022403-1]; (b) a core-only reset keeps every ACODEC register (A2.24.01 E.022401-3), so whatever a test image (which turns the
reference and ADC on, F.022403-12) or a previous firmware left powered stays powered into the player; (c) a stray write. Writing the off state
once at set-up costs 5 APB stores (≈ 10 pclk, ≈ 0.3-0.4 µs) and closes (b); (a) needs a sixth store, HPLOCFG5 = 0x60 (R.022403-3); a read-back (A2.24.01 R.022401-5) detects (c) [D]. A
write to a gated codec is lost silently (A2.24.01 F.022401-25), so the off state is only proven by a read-back with the register clock on.

**D2. What a powered output can do.** With the headphone driver, the DAC and the reference powered, the headphone driver drives
HPL_OUT/HPR_OUT/HP_VGND. Rated 1 Vpeak into 16 Ω → up to **62 mA peak** (I = V/R) [V prelim RK-DS-1.8 table 3-8; D]. Because the board wiring
is unknown [F.022403-10]: floating → only bias current; tied to ground → the output stage drives a short, limited only by its over-current
protection, whose limit can be raised; tied to another net → audio or VAG injected there [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The line-out stage at line level has the
same issue (LINEOUT_L/R driven at VAG ~1.6 V with DAC data or silence). Mic bias up to 3.3 V on MICBIAS_L/R goes into an unknown net [D]. So
nothing analog may be powered until the board is known (T.A2.544-C).

> ⚠ **Can make the player unusable for good:** the codec's headphone driver, once powered, drives balls whose wiring is unknown; tied to ground it drives a short at up to 62 mA, which held for long may damage the output stage or the net it is tied to (MUNIX keeps the analog parts powered down and reads them back).

**D3. The reference ramp (only if the path were ever used).** The VAG node and its decoupling capacitor are charged through a weak source so
that the capless outputs, which sit at VAG [F.022403-8], rise below the audible band: a ramp with time constant τ ≫ 1/(2π · 20 Hz) = 8 ms puts
the step's energy below 20 Hz; 6 s is the vendor's margin [D; law A1.06.03]. Not on the AP30.

**D4. Energy.** The analog currents are unknown [F.022403-9]; with the reference off, bias currents of the other blocks should be near zero
(their bias derives from the reference block) [D, U]. Whether the line-out stage draws anything with the reference off is exactly
T.A2.543-B. The clock side (clk_acodec, pclk_acodec, the I2S0 gates) belongs to the gate mask (C4.02.07) and the PLL to A2.24.02 R.022402-7.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022403-1 | Every analog section has no consumer on this board and drives balls of unknown wiring; the powered-down state is RTCFG2 = 7, ADCCFG0[7:6] = 11, DACACFG2 = 7, HPLOCFG3 = 0x0F, LICFG4 = 0x33, and none may be powered while the wiring is unknown | D2, F.022403-1/-10 | 0 at run time | current into unknown nets; possible heat or injected audio | SETTLED (forced by F.022403-10 and D2) | C1.01.21 reasons unused blocks; B3.02.05 unused blocks |
| R.022403-2 | A core-only reset keeps the analog state of the previous image (a test image or another firmware); the off state must be written at set-up and proven by a read-back with the register clock on | D1, F.022403-12 | 0 B · ~24 B · 5 stores + 5 loads ≈ 0.6 µs once | bias current drained all session after a test image | SETTLED (forced by A2.24.01 E.022401-3) | B3.02.10 board chips and SoC analog at start; B5.01.03 door op 3 |
| R.022403-3 | HPLOCFG5 resets to "line-out on"; whether that draws current with the reference off is unknown | F.022403-1/-6 | 0 · ~4 B · 1 store once | possible line-out bias current [U] | WORKING (T.A2.543-B) | B3.02.05 (write HPLOCFG5 = 0x60 once the test confirms it is harmless) |
| R.022403-4 | HPLOCFG2, RTCFG0/1 (trims and bias), the "debug only" fields of ADCCFG0/1 and DACACFG0/1, HPLOCFG1.INC_OC_RANGE, LICFG0.MICBIAS_SEL and DACPOPD shift references, raise the over-current limit or put bias on unknown nets | F.022403-2..-7, § 7 | 0 (a never-written list) | analog references shifted, over-current limit raised, bias on unknown nets | SETTLED (forced by F.022403-2..-7) | B5.00.03 register-ownership table |
| R.022403-5 | The capless headphone output sits at VAG; using the analog path at all requires the TRM order with the 6 s reference ramp and VAG and the outputs moved together | D3, F.022403-14 | 6 s per start | loud pops into the headphone | SETTLED (forced by F.022403-8/-14) | — (a later board's audio owner) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022403-1 | a test image left the reference or ADC on and the player starts | set-up writes RTCFG2 = 7, ADCCFG0 \|= 0xC0, LICFG4 = 0x33 (R.022403-2) | T.A2.545-D |
| E.022403-2 | someone writes the analog DAC/HP path (bug or app) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | power and unknown board effects (D2); kernel-only access; a read-back of RTCFG2/HPLOCFG3/DACACFG2/TMCFG0 | T.A2.544-C |
| E.022403-3 | warm start (SYSRESETREQ) from a firmware that used the analog path | state kept (core-only reset); R.022403-2 powers it down | — |
| E.022403-4 | the reference turned on alone (RTCFG2 = 0) | VAG appears on VREF and, if powered, on HP_VGND; bias currents on (unknown mA) | — |
| E.022403-5 | DACPOPD automatic power-on (DACATPO = 1) with a signal on the ACODEC's I2S RX | the DAC could power itself on signal detect; impossible while I2S0 is held in reset and GRF_IOMUX_CON[12] = 0 (A2.23.01) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022403-1 | HPLOCFG5 = 0x60 at boot | removes any line-out stage bias current, if the reset state really powers it [U] | 0 · ~4 B · 1 store · −? [U] | low (gain unknown) | T.A2.543-B | deferred: B3.02.05 |
| O.022403-2 | Write the whole off state in one burst at set-up, no per-block power management | 5 stores ≈ 0.4 µs once (6 with HPLOCFG5, ≈ 0.5 µs); no run-time code for unused parts | 0 · ~24 B · once · 0 | high | — | open: B3.02.10 |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022403-1 | headphone-driver power state | the headphone driver powered with the DAC and the reference on: drives balls L5/K6/L6, up to 62 mA peak into unknown wiring (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** a powered headphone driver tied to ground drives a short that, held for long, may damage the output stage or the net it is tied to. | none from software (no current-sense register); a read-back of HPLOCFG3 | power down again; damage if shorted for long [U] | R.022403-1; read-back |
| C.022403-2 | over-current limit | `HPLOCFG1.INC_OC_RANGE` = 1: with C.022403-1 into a short, more current, more heat ⚠ **Can make the player unusable for good:** a powered headphone driver tied to ground drives a short that, held for long, may damage the output stage or the net it is tied to. (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none | as C.022403-1 | never written (R.022403-4) |
| C.022403-3 | line-out power state | `HPLOCFG5` line-out on (its reset state) + `RTCFG2` reference on: LINEOUT_L/R driven at VAG ~1.6 V with DAC data or silence (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none | power down | reference off; O.022403-1 |
| C.022403-4 | reference / bias | `RTCFG2` = 0: bias currents on (unknown mA), VAG on VREF and on HP_VGND if powered (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | read-back | RTCFG2 = 7 | never in the product; test images turn it off |
| C.022403-5 | mic bias | `LICFG0.MICBIAS_SEL` up to 3.3 V with the reference on: voltage on MICBIAS_L/R (J7/J6) into an unknown net; a test image saw no DC change (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none | power down | never written |
| C.022403-6 | analog references | `RTCFG1.VBG_TRIM` / `VAG_SEL`, `RTCFG0` bias: no effect with the analog blocks off; on: wrong levels / distortion (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | rewrite | never written |

No lasting data corruption; possible hardware stress only if an output is shorted [U].

## 8. Protection and security
Reach: any code that can form 0x4009xxxx (A2.24.01 § 8). Worst effects here: analog outputs or bias powered into unknown board nets
(possible current or heat; the board side must be learned before this is rated; lasting-harm class C11.05.04); a battery drain by powering
the reference and ADC (class C11.05.02). **No eavesdropping path:** I2S0 can capture the ACODEC ADC, but the board's microphone is on the
Realtek chip, not on the ACODEC inputs [F.022403-13]; a hostile app could still start I2S0 + ACODEC to draw power or to sense whatever (if
anything) is wired to the ACODEC balls [U board] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Containment: kernel-only window; the power-down state written at set-up; a read-back
(detection). Weakest path: kernel bugs and core-B code. Persistence: the analog state survives a core-only reset (D1).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022403-1 | T.A2.543-B (meter): idle, HPLOCFG5 = 0x00 vs 0x60, reference off both times | no measurable difference with the reference off | a difference (then O.022403-1 is needed) | R.022403-3 |
| Q.022403-2 | T.A2.544-C (board continuity, power off): from each ball's nearest via (HPL_OUT, HPR_OUT, HP_VGND, LINEOUT_L/R, MICBIAS_L/R, VREF) to ground and to the jacks (needs the board reconstruction / photos) | all unconnected or grounded | connected to a jack or amp input (then C.022403-1/-3 become audible risks) | R.022403-1 strength; § 8 rating |
| Q.022403-3 | T.A2.545-D (device, read-only): read DACST, RTCFG0-2, ADCCFG0, DACACFG2, HPLOCFG3/5, LICFG4 at image entry after a stock boot and after a test image that used the input side | reset values of F.022403-1 after stock; test-image residue visible after one | unexpected powered bits after stock (stock or the loader powers something) | F.022403-15 (hand-over state), R.022403-2 |

## 10. Cross-links
- Up: [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](01-block.md) — registers, reset paths, the read-back set; [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md) — why the reference ramps slowly; [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) — the balls' (unknown) nets.
- Down: C1.01.21 Unused blocks: the keep-off policy and the reasons — the keep-off policy; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) and [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) — writing the off state at start-up; C4.02.07 Gate masks — the codec's clocks; C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good and C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software — harm classes.
- Sideways: [A2.24.02 The ACODEC audio PLL: I2S1's master clock](02-audio-pll.md) — the one part that runs; [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) — I2S0 held in reset; [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../../board/03-alc5686-usb-audio/01-identity-and-role.md) — where the microphone really is.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch9 (9.3.1 pp. 149-150; 9.4; register summary pp. 150-152; pp. 175-176; fig. 9-1).
- RK-DS-1.8 table 3-8 ([V prelim]).
- MUNIX@8e4d7b4: soc/rknanod/acodec/acodec.c (input-side driver, no product caller).
- STOCK-V1.7.8. REC:M7c, REC:M7d.
