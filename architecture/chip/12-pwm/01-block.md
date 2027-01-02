# A2.12.01 PWM block (PWM0 / PWM1)

> A2.12.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the two PWM blocks of the RKNanoD are at register level, how they are clocked, what they raise and what any software on the
chip can rely on. Two Rockchip "v2"-layout blocks of four channels each (PWM0 at 0x400F_0000, PWM1 at 0x4010_0000); five outputs
are bonded (PWM0 ch0-3, PWM1 ch0). Each channel is a 32-bit counter on **pclk** (there is no function clock), with continuous,
one-shot and capture modes, shadow-buffered period and duty, no update-lock bit, no DMA request, and interrupts only from one-shot
and capture. Because the counter runs on pclk, **every APB clock change changes every PWM frequency at once** while the duty ratio is
kept. On the AP30 only PWM0 ch0 is used (the backlight, A2.12.02); the rest is spare and reaches board pins only through the pad mux
(A2.12.03). The TRM contradicts itself on what `lp_en` gates and on the channel count; both readings are recorded. Status: register
facts SETTLED; the write-order and clock-change constraints are WORKING until the latch-point test.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021201-1 | Bases: PWM0 0x400F0000, PWM1 0x40100000, 64 KiB windows each, registers at 0x00-0x44 | [V] | RK-TRM-1.0 fig. 2-1 p. 17; ch21.4.1 p. 334 |
| F.021201-2 | The block is described in TRM chapter 21 "Pulse Width Modulation (PWM)", printed pp. 331-349 | [V] | RK-TRM-1.0 ch21 |
| F.021201-3 | Register layout = Rockchip PWM "v2": per channel CNT / PERIOD_HPR / DUTY_LPR / CTRL at stride 0x10, then INTSTS 0x40, INT_EN 0x44; 3-bit prescale and 8-bit scale | [V] | RK-TRM-1.0 ch21.4 |
| F.021201-4 | CTRL has **no lock / update bit** (bits 7:6 reserved) | [V] | RK-TRM-1.0 ch21.4.2 |
| F.021201-5 | Bus: APB; clocks `pclk_pwm0` (CRU_CLKGATE9_CON bit 0) and `pclk_pwm1` (bit 1), both from `pclk_logic`; reset value 0 = clock on | [V] | RK-TRM-1.0 ch3 CLKGATE9 p. 47; fig. 3-4 p. 23 |
| F.021201-6 | Soft resets: PWM0 = CRU_SOFTRST1_CON bit 7, PWM1 = bit 8; reset value 0 (not read first-hand) | [V] | RK-TRM-1.0 ch3 SOFTRST1 p. 49 |
| F.021201-7 | Power domain PD_LOGIC | [V] | RK-TRM-1.0 table 5-1 |
| F.021201-8 | Two blocks × 4 channels; **5 outputs bonded**: PWM0 ch0-3 = pads pwm0-pwm3, PWM1 ch0 = pad pwm4 ("only 1 channel of PWM1 is used"); PWM1 ch1-3 exist as registers but reach no pad | [V] | RK-TRM-1.0 ch21.5 p. 348 |
| F.A21201-1 | **TRM conflict (channel count):** the feature list says "5-built-in PWM channels", the address map and register chapter give two blocks of four channel register sets. Reading used: 8 register sets, 5 bonded (F.021201-8); nothing depends on the other reading | [V] both | RK-TRM-1.0 ch21.1.1 vs ch21.4.1 |
| F.021201-9 | The stock firmware maps its logical PWM channels 0-4 to pads GPIO2_4, 2_3, 2_2, 2_1, 2_0 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021201-10 | Interrupt lines: PWM0 → **17**, PWM1 → **16**; level, active high, not programmable | [V] | RK-TRM-1.0 table 2-1, ch2.3 |
| F.021201-11 | Whether lines 16/17 also reach core B is untested: a core-B interrupt-routing run saw only lines 6, 11, 12, 19, 20 pending on core B, and 16/17 were never asserted in that run | [U] | REC:M3b; test T.A2.505-W |
| F.021201-12 | There is **no separate function clock**: the counter clock is pclk ÷ 2^prescale (÷1 … ÷128), optionally then ÷ (2·scale), scale 0 → ÷512 | [V] | RK-TRM-1.0 ch21.4.2 CTRL fields; ch21.6.1; fig. 3-4 shows only pclk_pwm0/1 |
| F.021201-13 | Modes: **continuous** (period PERIOD_HPR counts; left-aligned: duty polarity for DUTY_LPR counts then the opposite; or center-aligned: half duty, gap, half duty); **one-shot** (same waveform for rpt + 1 periods, rpt 8-bit → 1-256 periods, then one interrupt and `pwm_en` clears itself); **capture** ("reference mode": measures high and low durations of `pwm_in` in PWM-clock cycles, interrupts at each polarity change) | [V] | RK-TRM-1.0 ch21.3 |
| F.021201-14 | The capture input is double-buffered (filtered against short glitches): the interrupt comes a few cycles after the edge | [V] | RK-TRM-1.0 ch21.3.1 |
| F.021201-15 | "Period and duty cycle are shadow buffered. Change takes effect when the end of the effective period is reached or when the channel is disabled"; the same holds for the output mode | [V] | RK-TRM-1.0 ch21.1.1, ch21.6.4 |
| F.021201-16 | Continuous mode raises **no** interrupt ("do not generates any interrupts") | [V] | RK-TRM-1.0 ch21.1.1 |
| F.021201-17 | No DMA request line for either block | [V] | RK-TRM-1.0 table 2-2 |
| F.021201-18 | **TRM conflict (`lp_en`):** the CTRL bit-8 description says that with `lp_en` set and the channel inactive "the path to PWM Clock prescale module is blocked"; the application note § 21.6.3 says "the APB bus clock to the PWM channel is gated". Reading used: only the counter/prescaler path stops and register access keeps working (the channel can be re-programmed and re-enabled with `lp_en` set, as § 21.6.4's own sequence does); if the APB clock really stops, an inactive low-power channel would read back old values and drop writes, as a gated block does on the device (A2.12.03 F.A21203-1) | [V] both + [D reading] | RK-TRM-1.0 ch21.4.2 bit 8 vs ch21.6.3 p. 348 |
| F.021201-19 | Recommended sequence to change prescale / scale / clk_sel: disable, set `lp_en`, change, clear `lp_en`, enable | [V] | RK-TRM-1.0 ch21.6.4 |
| F.021201-20 | Register map per channel n at base + 0x10·n: 0x00 `CNT` (RO, reset 0, 31:0 counter); 0x04 `PERIOD_HPR` (RW, 0; period in counts; center mode ignores bit 0; capture: high-time count); 0x08 `DUTY_LPR` (RW, 0; duty-phase length; capture: low-time count); 0x0C `CTRL` (RW, 0). Block: 0x40 `PWM_INTSTS` (bits 3:0 W1C `CHx_IntSts`, bits 11:8 RO `CHx_Pol`), 0x44 `PWM_INT_EN` (3:0 per-channel enable). All word access | [V] | RK-TRM-1.0 ch21.4.1-21.4.2 |
| F.021201-21 | CTRL fields: 31:24 `rpt`; 23:16 `scale` (÷2·N, N = 0 → ÷512); 15 res.; 14:12 `prescale` (÷2^N); 11:10 res.; 9 `clk_sel` (0 prescaled, 1 prescaled then scaled); 8 `lp_en`; 7:6 res.; 5 `output_mode` (0 left, 1 center); 4 `inactive_pol` (0 low, 1 high); 3 `duty_pol` (0 negative, 1 positive); 2:1 `pwm_mode` (00 one-shot, 01 continuous, 10 capture, 11 reserved); 0 `pwm_en` (cleared by hardware at the end of a one-shot) | [V] | RK-TRM-1.0 ch21.4.2 |
| F.021201-22 | Capture: `CHx_Pol` = 1 means PERIOD_HPR holds the new high count, else DUTY_LPR holds the new low count (application-note reading; the register text is wrong, F.021201-27) | [V] | RK-TRM-1.0 ch21.6.1 step 6 |
| F.021201-23 | In capture mode the channel releases the pad's output enable (`oe_n`) | [V] | RK-TRM-1.0 fig. 21-1 |
| F.021201-24 | An APB access costs ≈ 2 pclk (+ ≤ 1 hclk), not a fixed time: core-A APB store 3.62 cycles at 48 MHz with pclk 24 and 15.50 cycles at 200 MHz with pclk 25; loads 4.12 / 15.51 cycles (measured on the TIMER block, same bridge). So ≈ 80 ns at pclk 24-25 MHz, ≈ 56 ns at pclk 36 MHz (the PV-36 point) | [M REC:T10 2026-12-21/22, rows A, H8] + [D] | REC:T10 |
| F.021201-25 | PWM0 lies in the Cortex-M3 peripheral bit-band region (alias 0x43E00000 + 32·offset + 4·bit); PWM1 at 0x40100000 is above 0x400FFFFF and has no alias | [V] + [D § 3: 0x42000000 + 0xF0000·32] | ARM-M3-TRM-r2p0 ch4.2 |
| F.021201-26 | The period field is called `PERIOD_LPR` in every channel's detail table (should be HPR); the application notes say `PERIODx_HPC` / `DUTY_LPC`, the summary `PERIOD_HPR` / `DUTY_LPR` | [V] | RK-TRM-1.0 ch21.4.2, ch21.6.1 |
| F.021201-27 | `CHx_Pol` text says "effective high cycle of **Channel 0**" for every channel and refers to PERIOD_HPR for both cases | [V] | RK-TRM-1.0 ch21.4.2 (INTSTS) |
| F.021201-28 | INTSTS bits 3:0 are "RW" in the table; the write-1-to-clear rule is stated only inside the Pol descriptions ("Write 1 to CHx_IntSts will clear this bit"); the Pol flags clear with them | [V] | RK-TRM-1.0 ch21.4.2 |
| F.021201-29 | The interface table and the datasheet list the five pads as **outputs only**, while the block diagram shows `pwm_in[3:0]` and `oe_n[3:0]`: whether capture can see the pad level is not stated | [V] + [U] | RK-TRM-1.0 ch21.5, fig. 21-1; RK-DS-1.8 pin table "O"; test T.A2.503-W |
| F.021201-30 | The stock loader and stock's boot table leave CLKGATE9 = 0x01FF0004 (both pclk_pwm on) and SOFTRST1 = 0xFFFFFE32 (PWM0/1 out of reset: bits 7, 8 = 0). These are also the reset values, so after a power-on the same state is found at image entry; after SYSRESETREQ it is as the previous image left it (B0.00.02) | [V stock V1.7.8] + [V RK-TRM-1.0 reset values] | STOCK-V1.7.8 (boot-time gate table); RK-TRM-1.0 ch3 CLKGATE9, SOFTRST1; B0.00.02 |
| F.021201-31 | MUNIX's CRU ids: `CLK_PCLK_PWM0` 0x90, `RST_PWM0` 0x17; PWM1's would be 0x91 / 0x18 and are not defined | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/cru.h |
| F.021201-32 | Today's kernel keeps pclk at 25 MHz in both core-A states (200 MHz ÷ 8 and 50 MHz ÷ 2, the PLL untouched); the stock firmware's APB moves between its policy floors and caps (75-96 MHz). The T-144 table under PV-36 holds pclk at 36 MHz in every core-A state | [V munix@8e4d7b4]; [S platform notes] for stock; [S] the clock table | MUNIX@8e4d7b4 soc/rknanod/coreclk/coreclk.c; A2.04.09 |
| F.021201-33 | A register-access trace row at 0x400FEB85 in the stock image-scaler code is a constant (unaligned scaler parameter), not a PWM access | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021201-34 | The vendor's evaluation-kit documents disagree on the backlight channel (the kit's guide says PWM2, its schematic PWM0); the AP30 uses PWM0 ch0 | [S EVK] + [V stock V1.7.8] | EVK documents; STOCK-V1.7.8 |

## 3. Derivation
**D1. Frequency and resolution.** f_pwm = pclk / (2^P · S · PERIOD), S = 1 if clk_sel = 0 else 2·scale (scale 0 → 512)
[F.021201-12, F.021201-21]. Duty step = 1/PERIOD.
- At pclk 25 MHz (today, F.021201-32), P = 0, S = 1, target 15 kHz: PERIOD = 25·10⁶ / 15·10³ = 1666.7 → 1666 (integer division) →
  f = 15,006 Hz; step 1/1666 = 0.060 % ≈ 10.7 bits [D]. At 3.75 kHz: PERIOD 6666, step 0.015 % [D].
- At pclk 36 MHz (PV-36): PERIOD = 2400 exactly → 15,000 Hz, step 0.042 % ≈ 11.2 bits; at 3.75 kHz PERIOD 9600 [D]. At pclk
  24 MHz (the {144, 48, 24} variant at 48/24): PERIOD 1600, ≈ 10.6 bits [D].
- Highest frequency with one count of resolution: PERIOD = 2 → pclk/2 (12.5 MHz at pclk 25, 18 MHz at pclk 36); today's driver
  refuses f > pclk/2 [V munix@8e4d7b4 pwm.c].
- Lowest: pclk / (2⁷ · 512 · (2³² − 1)) = 25·10⁶ / 2.8·10¹⁴ ≈ 8.9·10⁻⁸ Hz, one period per ~130 days [D].
- Count resolution = 1/pclk: 40 ns at 25 MHz, 27.8 ns at 36 MHz.
- Assumption that would break it: the period is PERIOD or PERIOD + 1 counts (off-by-one unknown, T.A2.504-W, Q.021201-5): changes
  the 15 kHz figure by 0.06 %, irrelevant for the backlight, relevant for any timing use.

**D2. pclk dependence.** PERIOD and DUTY count the same clock, so duty ratio = DUTY/PERIOD is independent of pclk; frequency and
absolute pulse widths scale with pclk [D from F.021201-12]. A change of pclk by factor k multiplies f by k and divides every pulse
width by k, at once, with no notification from the hardware. The consequence for the backlight (an absolute minimum pulse of the
LED driver) is in A2.12.02 D1. Under PV-36 pclk never changes in normal operation, so the constraint bites only at the regime switch
to the 200 MHz way back (pclk 25) or to the crystal (pclk ≤ 24).

**D3. Mixed period on a two-store update.** PERIOD and DUTY are two words latched at the period end [F.021201-15]; two APB stores
are ≈ 2 pclk apart [F.021201-24]: 80 ns at pclk 25, 56 ns at pclk 36. If a period ends between them, one period runs with
(new PERIOD, old DUTY) or (old PERIOD, new DUTY) [D]. Probability per update ≈ t_between / T: 0.08 µs / 66.7 µs ≈ **0.12 %** at
15 kHz and pclk 25; 0.08 % at pclk 36 [D]. Every intermediate state is valid (DUTY ≤ PERIOD) if **shrinking the period writes DUTY
first, then PERIOD; growing writes PERIOD first, then DUTY** [D]. No lock bit makes it atomic [F.021201-4]; bit-band cannot help
(two different words). What would break it: the hardware latching both words from one internal event triggered by the PERIOD write
(then order would not matter): T.A2.501-W (Q.021201-1) tests the latch point. The conflict between "any order within one period"
and this derivation is C-24; the safe order costs nothing and is correct under both readings.

**D4. Bit-band on W1C.** A bit-band write is a read-modify-write of the whole word [V ARM-M3-TRM-r2p0 ch4.2]; on INTSTS (W1C) the
read returns every pending bit as 1 and the write-back clears them all [D]. So the alias must never be used on INTSTS; on a stopped
channel's PERIOD it is harmless (the cross-core bit-band test uses that register, Q.021201-8).

**D5. Interrupt completion.** The lines are level-sensitive [F.021201-10]; a W1C store to INTSTS can still sit in the write buffer
when the handler returns, so the line may still be high at exception return and the handler re-enters once [D, the same argument as
for TIMER in A2.11.01]: read INTSTS back after the clearing store (one APB load, ≈ 2 pclk).

**D6. No DMA → waveform playback costs CPU.** Without a DMA request [F.021201-17] PERIOD/DUTY cannot be streamed from a table; PWM
"audio" or arbitrary waveforms cost one interrupt per period (one-shot) or CPU-timed stores [D]. At 21.0-26.0 cycles IRQ entry+exit
(REC:T10 row C2, 48 / 200 MHz) plus ~20 cycles of handler, a 15 kHz waveform would take ≈ 0.7 M cycles/s ≈ 0.5 % of core A at
144 MHz [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021201-1 | PERIOD and DUTY of a running channel are written in the order that keeps every intermediate period valid (shrinking: DUTY then PERIOD; growing: PERIOD then DUTY); only clock-field changes need the channel disabled | D3, F.021201-15, F.021201-19 | 0 B RAM · ~8 B code (one compare) [E] · 1 APB load + 2 stores ≈ 6 pclk per change · 0 | one mixed period (67 µs at 15 kHz) per ~800-1,250 updates; invisible on the backlight, a wrong pulse for any timing use | WORKING (C-24) | A2.12.02 R.021202-2; C1.01.11 pwm backlight contract |
| R.021201-2 | prescale / scale / clk_sel change only with the channel disabled and `lp_en` set, per the TRM sequence | F.021201-19 | 0 B · ~12 B · 4 stores per change · 0 | undefined counter state during the change [U] | SETTLED (forced by F.021201-19) | C1.01.11 pwm backlight contract |
| R.021201-3 | A change of pclk moves every running channel's frequency and pulse widths at once; PERIOD/DUTY must be recomputed for the new pclk, or pclk held constant while a channel runs | D2 | 0 B · ~40 B (recompute from µs) [E] · one recompute + 2 stores per pclk change · 0; with pclk held (PV-36) 0 | wrong frequency; absolute pulse widths scale, so the backlight can go dark (A2.12.02) | WORKING | C4.01.01 clock handler (pclk is part of the operating point); B5.01.02 door op 2 divider (a divider step that moves pclk re-times the PWM) |
| R.021201-4 | PERIOD = 0 is undefined and must never be programmed; DUTY is kept ≤ PERIOD; center mode only with even values | F.021201-20, § 5 | 0 B · ~8 B clamp · 0 · 0 | undefined output / 100 % polarity for a period | WORKING | C1.01.11 pwm backlight contract |
| R.021201-5 | INTSTS is cleared by a word store of the bit(s) to clear, read back before the handler returns; never through the bit-band alias | D4, D5 | 0 B · ~6 B · 1 APB load per interrupt ≈ 2 pclk · 0 | spurious re-entry; lost events of other channels | SETTLED (forced by F.021201-28, ARM bit-band RMW) | C1.01.11 pwm backlight contract |
| R.021201-6 | Continuous mode needs no interrupt: lines 16/17 can stay NVIC-disabled unless a one-shot or capture user exists | F.021201-16 | 0 · 0 · 0 · 0 | an unclaimed-interrupt storm if a stray INT_EN write meets an enabled line | SETTLED (forced by F.021201-16) | C3 interrupt-line ownership (generated vector table) |
| R.021201-7 | PWM0, PWM1 and the PWM0 bit-band alias (0x43E00000-0x43E008FF) can be reached by any code on either core, a stray write included (no MPU, no peripheral privilege) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; only address checks in the checker/VM keep apps away, so they have one owner, the kernel | F.021201-25, § 8 | 0 at run time (checker range table) | photosensitive, battery and board-signal hazards; wrong brightness or board signals (A2.12.02, A2.12.03) | SETTLED (forced by the absent MPU) | C5.03.01 the checker in the kernel; C8.02.04 kernel-owned backlight policy |
| R.021201-8 | CNT is read-only; a store to it is ignored and wastes an APB access | F.021201-20 | saves 1 store ≈ 2 pclk per start | none (ignored) | SETTLED (forced by F.021201-20) | C1.01.11 pwm backlight contract |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021201-1 | DUTY > PERIOD | duty polarity for the whole period (100 % / 0 %) [D from the left-aligned rule ch21.3.2]; driver clamps | — |
| E.021201-2 | DUTY = 0 | inverse polarity for the whole period: use only deliberately | — |
| E.021201-3 | PERIOD = 0 | undefined (the counter compares against 0) [U]: never program | T.A2.504-W |
| E.021201-4 | center mode, odd PERIOD/DUTY | bit 0 ignored [V RK-TRM-1.0 ch21.4.2]: even values only | — |
| E.021201-5 | one-shot completes | `pwm_en` clears itself, one interrupt [V RK-TRM-1.0 ch21.3]; a driver re-arms and never assumes the channel still runs | — |
| E.021201-6 | capture of a signal faster than the PWM clock / input filter | edges lost [V ch21.3.1]; choose the PWM clock ≥ 10× the fastest edge rate | T.A2.503-W |
| E.021201-7 | pclk changed while running | frequency changes at once, ratio kept (D2); recompute or keep pclk constant | T.09.014-W |
| E.021201-8 | block reset while a channel runs | output → reset polarity (inactive_pol 0 = low) | — |
| E.021201-9 | SYSRESETREQ | the CRU is not reset by it [D, A2.04.01 F.020401-29] and the GRF is kept [D, A2.06.01 F.020601-12; M REC:T34]; the PWM itself kept (one register of PWM1 measured, REC:T39; a running channel not watched [U]): a running channel keeps running into the loader and the next image | T.02.010-W (add PWM0 CTRL/PERIOD rows) |
| E.021201-10 | Watchdog reset | the watchdog reset joins **after** the chip-reset counter and drives the IP reset (`rstn_pre`): the PWM registers reset with the other IP logic [D RK-TRM-1.0 fig. 3-5]; whether CRU clock settings survive is [U]; the pads revert to their GPIO defaults | T.02.010-W |
| E.021201-11 | block held in soft reset receives a register write | expected ignored [U]; if not, reset is no defence and gating must be | T.A2.502-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021201-1 | Update running channels by PERIOD/DUTY only (no disable/enable) | saves 3 stores and the period restart per change; removes a ~0.4 µs inactive blip | 0 · ~8 B · −3 stores per change · 0 | high | R.021201-1 | adopted, built @ munix@8e4d7b4 (C1.01.11 pwm backlight contract) |
| O.021201-2 | `lp_en` on every inactive channel | prescaler clocks of idle channels stopped | 0 · ~8 B · 1 store per channel at start-up · gain [U], µA class | medium (F.A21201-1's conflict on what it gates) | T.A2.502-W-style register test with `lp_en` set | deferred: B3.02.05 first set-up of unused blocks (C1.01.21 reasons unused blocks) |
| O.021201-3 | Prescale 0 unless a very low frequency is needed | best resolution (0.06 % at 15 kHz, pclk 25; 0.04 % at pclk 36) | 0 · 0 · 0 · 0 | high | — | adopted @ munix@8e4d7b4 (C1.01.11) |
| O.021201-4 | Reset pulse of ≥ 2 pclk instead of stock's 1 ms | ~1 ms of boot / brightness-on time | 0 · 0 · −1 ms per start · 0 | high | — | adopted: today's start path releases reset without a pulse (B3.02.05; C1.01.11) |
| O.A21201-1 | Drop the store to the read-only CNT in the start path | 1 APB store ≈ 2 pclk per start | 0 · −4 B · −1 store · 0 | high | — | open: C1.01.11 pwm backlight contract (the migration "driver by driver") |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021201-1 | channel configuration (CTRL/PERIOD/DUTY) | stray store (no MPU: any code on either core can form the address [M REC:T0, REC:M3, REC:T34]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | owner's periodic read-back against its shadow (1 APB load ≈ 2 pclk: 15.5 cycles at 200 MHz / pclk 25, ≈ 8 cycles at 144 MHz / pclk 36) | rewrite from the shadow | kernel-only addresses (R.021201-7) |
| C.021201-2 | pending interrupt state | bit-band read-modify-write on INTSTS | lost one-shot/capture events | re-arm | R.021201-5 |
| C.021201-3 | nothing persistent | the block holds no persistent state | — | — | — |

The consequences of corruption are physical, not data: A2.12.02 § 7 (backlight) and A2.12.03 § 7 (pads of the spare channels).

## 8. Protection and security
A PWM register alone moves nothing outside the chip; it reaches a pin only through the GRF pad mux (A2.06.02). Reach: any code
that can form 0x400F0000-0x400F0044, 0x40100000-0x40100044 or the alias 0x43E00000-0x43E008FF (no MPU [M REC:T0, REC:M3], no peripheral privilege
[V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter); M REC:T34]). A bug or hostile app reaching PWM0 ch0 can strobe the screen at 3-30 Hz (physical
harm: photosensitive seizures), drain the battery at full brightness, or blank it (A2.12.02 § 8); with GRF access too, the spare
channels toggle board signals fast without CPU involvement (A2.12.03 § 8) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: the addresses are kernel-only in the checker and
the VM (R.021201-7), no run-time cost; detection (not prevention): the owner's periodic read-back. Weakest path: a kernel bug or
core-B code (trusted, can write every byte) still reaches the block, so containment is only as strong as the trusted code.
Persistence: none (no state survives a watchdog reset, E.021201-10).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021201-1 | T.A2.501-W (device, trial image): ch0 at 10 Hz (prescale 7 + scale), DUTY 10 %; at a random moment write DUTY 90 %; film the backlight at 240 fps | the change appears only at the next period start | change mid-period | the latch model behind D3, R.021201-1, C-24 |
| Q.021201-2 | T.A2.502-W (device, register read/write only): hold PWM1 in reset, write 0x1234 to ch0 PERIOD, release, read | 0 (write ignored) | 0x1234: reset does not block APB writes; rely on gating | E.021201-11, A2.12.03 R.021203-2 |
| Q.021201-3 | T.A2.503-W (device): PWM1 ch0 capture with GPIO2_A0 muxed to pwm4 as input (wheel phase A), turn the wheel | PERIOD_HPR/DUTY_LPR change per detent, INTSTS bit 0 sets | no change: capture is internal only | F.021201-29, O.021203-3 |
| Q.021201-4 | T.09.014-W (device): scope GPIO2_4 at each clock point the kernel uses | frequency as programmed (15.0 kHz ± 1 %) | off by the APB divider ratio: R.021201-3 violated | R.021201-3 |
| Q.021201-5 | T.A2.504-W (device): ch0 PERIOD 999 at prescale 0, measure the frequency (scope or another channel's capture) | pclk / 999 or pclk / 1000 | other value | D1 off-by-one; E.021201-3 |
| Q.021201-6 | T.A2.505-W (device): one-shot on a spare channel with INT_EN set, core B's NVIC lines 16/17 enabled | core B sees no pending bit (lines not routed) | pending on core B | F.021201-11; A2.00.06 |
| Q.021201-7 | T.02.010-W (reset-survival run): read PWM0 CTRL/PERIOD after SYSRESETREQ and after a watchdog reset | kept after SYSRESETREQ, reset values after the watchdog | otherwise | E.021201-9/-10; A2.00.12 |
| Q.021201-8 | T.02.113-W (device): each core toggles its own bit of a stopped PWM0 channel's PERIOD through the bit-band alias 10⁶ times | 0 lost bits | any loss: the matrix ignores HMASTLOCK | bit-band as a cross-core primitive (A2.02.09, C3.07.12) |
| Q.A21201-1 | T.A2.502-W (same image): set `lp_en` on an inactive channel, then read and write its PERIOD | read/write work (only the prescaler path stops) | old values read, writes lost: the § 21.6.3 reading holds | F.021201-18, O.021201-2 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — the block list and where PWM sits; [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) — pclk_logic in the clock tree; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) and [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE9, SOFTRST1; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../04-cru/09-reachable-operating-points.md) — which pclk each point gives.
- Up: [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) — ≈ 2 pclk per access; [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) — the alias is a word read-modify-write; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — lines 16/17.
- Up (physics): [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../../physics/07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — why frequency and minimum pulse matter.
- Down: [A2.12.02 PWM0 channel 0: the backlight channel](02-backlight-channel.md) — the one used channel; [A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](03-spare-channels.md) — the four unused outputs; C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band; C1.01.11 PWM for the backlight — the driver contract (block start/stop by door op 12, duty stays with the driver); [B5.01.12 PWM block start and stop for the backlight (door operation 12)](../../startup/07-door-operations/12-pwm-block.md) — block start/stop; C4.02.07 Gate masks — gating unused blocks.
- Sideways: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) — the same W1C / write-buffer rule; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) — a PWM reaches a pin only through the mux; C11.05.05 Photosensitive harm: backlight or screen flashing at 3-30 Hz; flash limits — why strobing is a harm; C5.00.01 What the silicon enforces — no MPU, no peripheral privilege; R3.00.12 Register index.

## 11. Sources

### Public sources
- RK-TRM-1.0: Rockchip RKNanoD TRM V1.0, ch21 (pp. 331-349), ch3 (CLKGATE9, SOFTRST1, CLKSEL1, fig. 3-4, fig. 3-5), table 2-1, table 2-2, table 5-1, fig. 2-1.
- RK-DS-1.8: RKNanoD datasheet V1.8, PWM pin list.
- ARM-M3-TRM-r2p0: Cortex-M3 TRM DDI 0337H ch4.2 (bit-band).
- MUNIX@8e4d7b4: soc/rknanod/pwm/pwm.c, soc/rknanod/include/rknanod/cru.h, soc/rknanod/coreclk/coreclk.c, boards/ap30/base/board.c.
- STOCK-V1.7.8: the official firmware image (HIFIYF18.IMG).
- REC:T10 (APB and IRQ costs), REC:M3b (core-B interrupt routing), REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T34 (reach without an MPU: every block read without privilege; munix docs/t34.md).
