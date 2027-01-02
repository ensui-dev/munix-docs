# A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off

> A2.12.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the four unused bonded PWM outputs could do, why they are dangerous, and what the hardware forces on whoever owns them. Every
spare PWM pad (pwm1-pwm4 = GPIO2_A3, A2, A1, A0) already carries a board signal — the charger status line, the DAC supply/reset,
a line in the analog mute path, the wheel's phase A — so selecting a PWM function on any of them makes a SoC output drive or toggle
that signal. The PWM registers are harmless by themselves; **the GRF pad mux is the real gate** (A2.06.07). The strongest off-state
is a gated clock plus a held reset (a write to a gated block is dropped silently and a read returns the old value, measured on another APB block). The stock
firmware carries latent defects in the paths for these channels that never trigger because only ch0 is used; today's MUNIX never
ungates or releases PWM1. Status: pad and register facts SETTLED (TRM, stock image, board records); harm magnitudes WORKING.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021203-1 | Bonded spare outputs: PWM0 ch1 → pad pwm1 = GPIO2_A3, ch2 → pwm2 = GPIO2_A2, ch3 → pwm3 = GPIO2_A1; PWM1 ch0 → pwm4 = GPIO2_A0; PWM1 ch1-3 reach no pad | [V] + [V stock V1.7.8 pad map] | RK-TRM-1.0 ch21.1.1, ch21.5; STOCK-V1.7.8 |
| F.021203-2 | GPIO2_A3 carries the **charger status line** (open-drain STAT with a pull-up; low while charging) | [S → A3.12.02] + [V munix@8e4d7b4 role `charger_stat`, input] | A3.12.02 (chip home); MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021203-3 | GPIO2_A2 switches the **CS43198 supply/reset** | [M REC:M5, REC:M7a] → chip home | A3.01.01; A3.01.04 |
| F.021203-4 | GPIO2_A1 is a line in the analog mute path; its exact role is disputed (one record reads it as a DAC/amp mute, high = muted; another found the speaker playing and the headphones silent with it high): C-2 | [M REC:M7b] + [S hardware notes, not recorded] | R1.01.02 |
| F.021203-5 | GPIO2_A0 is the **volume wheel's phase A** input (phase B is GPIO2_9, not a PWM pad) | [V munix@8e4d7b4 board.toml] + [S → A3.09.01] | MUNIX@8e4d7b4 boards/ap30/board.toml; A3.09.01 |
| F.021203-6 | The CS43198 can be left unresponsive by a wrong power-down order; its one home is the chip's page (register order [V CS43198-DS § 4.1.7], stopped external clocks [M], recovery only by reset [D]) | [S → A3.01.04] | A3.01.04 |
| F.021203-7 | Stock latent defect (a): its PWM start routine does not subtract 4 for ch ≥ 4 (its duty and stop routines do): it would write 0x4010004C, outside the channel registers | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021203-8 | Stock latent defect (b): the start routine muxes GPIO2_4 to pwm0 whatever the channel | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021203-9 | Stock latent defect (c): the start routine pulses the whole block's reset, which would stop the other channels of PWM0 if any ran | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021203-10 | Stock latent defect (d): it sets a GPIO2 direction bit by a read-modify-write of a register shared by every GPIO2 user (no write mask), run from the main loop | [V stock V1.7.8] | STOCK-V1.7.8; A2.07.02 |
| F.021203-11 | Only ch0 is ever used by stock, so (a)-(c) never trigger | [V stock V1.7.8: callers] | STOCK-V1.7.8 |
| F.021203-12 | Today's PWM start call ungates and releases only block 0; a block-1 call writes the registers of a block in whatever state the boot left (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/pwm/pwm.c |
| F.021203-13 | Today's code sets no `lp_en` and gates no unused channel or PWM1 (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/pwm/pwm.c, boards/ap30/base/board.c |
| F.021203-14 | The loader and stock's boot table leave both pclk_pwm on and both blocks out of reset (also the reset values, found at image entry after a power-on; after SYSRESETREQ as the previous image left them) | [D from CLKGATE9 0x01FF0004, SOFTRST1 0xFFFFFE32 (stock's boot table) and the TRM's reset values] | A2.12.01 F.021201-30 |
| F.021203-15 | In capture mode a channel releases its pad's output enable; whether capture sees the pad at all is not stated (pads "O" only in the interface table) | [V RK-TRM-1.0 fig. 21-1] + [U] | A2.12.01 F.021201-23, F.021201-29; test T.A2.503-W |
| F.A21203-1 | What an APB access to a block with its pclk gated does is not stated by the TRM; on the device a store to a gated I2C block was lost silently and a read returned the old value, with no stall; HIGHRAM with its power domain off reads 0 and drops stores, also without a hang. The one home of this fact is A2.02.07 | [M REC:T22 2027-01-01] + [M REC:T35 2027-01-01] + [D same bridge for PWM] | A2.02.07; REC:T22; REC:T35 |
| F.A21203-2 | Today's early board init re-muxes GPIO2_A4/A5/A7 and GPIO2_A0 as GPIO and sets GPIO2_A3 as an input; the mux fields of GPIO2_A1 and A2 were not re-asserted at 8e4d7b4 (**MUNIX, fixed in main (9b1920e)**: mask 0xCF3C in the early board init; the rest of the row, remap bit, USB PHY controls and gates, stays (**MUNIX, partly fixed**):) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 boards/ap30/base/board.c |

## 3. Derivation
**D1. Contention on the charger STAT line.** STAT is open-drain with a pull-up [F.021203-2]. If pwm1 drives high while the charger's
transistor pulls low, current flows from the SoC pad into that transistor, limited only by the pad's drive strength (mA class; the
datasheet gives no IOH/IOL) [D]: damage unlikely but not certified [U]; the charging indication is lost meanwhile.

**D2. Shorting the wheel input.** The encoder's phase-A contact closes to ground [F.021203-5; encoder mechanics A3.09.01]. With pwm4
driving high, each closure shorts the pad driver to ground through the switch [D]; wheel decoding sees impossible sequences; pad
overstress over long times [U].

**D3. Toggling DAC supply/reset.** pwm2 at the PWM rate cycles the CS43198's supply/reset [F.021203-3]: repeated brown-outs and
resets, loud pops, I2C NAKs, and possibly a state that needs a clean power cycle [F.021203-6].

**D4. Chopping the mute path.** pwm3 toggles GPIO2_A1 [F.021203-4]; whatever its exact role (C-2), chopping a mute/enable line at kHz
rates modulates the output: an audible tone or buzz in the headphones or speaker [D].

**D5. Why gating + reset is the stronger off-state.** A block held in reset should ignore register writes [U, T.A2.502-W]. A gated
block receives no pclk, so its registers cannot update: the access completes, the write is dropped and a read returns the old value
[F.A21203-1] — gating protects the block's state without turning a stray access into a hang, but it also makes a gated block look
configured: only a read-back that differs from the old value proves the clock is on [D]. With gating and reset
both applied, a stray PWM1 write changes nothing in the block; with only the pad mux as gate, a stray GRF write plus a stray PWM write
(two independent failures) are needed for board harm [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021203-1 | Selecting a PWM function on GPIO2_A0..A3 makes a SoC output fight or toggle the charger, DAC, mute and wheel lines; those mux values are forbidden on this board | D1-D4 | 0 at run time; one build-time pin-table check | contention or toggling of charger, DAC, mute and wheel lines | SETTLED (forced by F.021203-1..-5) | C1.01.04 pins contract; C13 builder pin table |
| R.021203-2 | An unused channel left clocked and out of reset accepts stray writes and keeps its prescaler clocked; the off-state for PWM1 is gate (CLKGATE9 bit 1 = 1) + reset (SOFTRST1 bit 8 = 1), for PWM0 ch1-3 `lp_en` only (the block stays on for ch0) | D5, F.021203-12/13/14 | 0 B · ~16 B · 5 stores once at start-up · µA gain [U] | stray writes configure live channels; idle prescaler clocks | WORKING (T.A2.502-W) | B3.02.05 first set-up of unused blocks; C1.01.21 reasons unused blocks |
| R.021203-3 | Both existing start paths are ch0-only (stock: wrong offset, block reset, fixed GPIO2_4 mux; today: block 0 only); a spare channel needs its own per-channel start path | F.021203-7..9, F.021203-12 | ~60 B code when a user appears | writes outside the channel registers, stopped neighbours, wrong pad | SETTLED (forced by F.021203-7..-12) | C1.01.11 pwm backlight contract |
| R.021203-4 | Lines 16 (PWM1) and 17 (PWM0) raise nothing in continuous mode, so no user needs them enabled | A2.12.01 R.021201-6 | 0 | an unclaimed-interrupt storm | SETTLED (forced by F.021201-16) | C3 interrupt-line ownership |
| R.021203-5 | A stray GRF write to the mux fields of GPIO2_A0..A4 drives board lines until the next boot (nothing in the GRF resets them; a warm reset keeps them) | § 7, E.021203-5 | 4 B shadow · ~24 B · 1 GRF load per check | a stray mux write drives board lines until the next boot | SETTLED (forced by the GRF's reset behaviour, A2.00.12) | C10.05.03 configuration scrubbing; B3.02.04 pins and board lines (re-assert at entry) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021203-1 | A stray GRF write selects pwm1-pwm4 while the channel is idle | the pad shows the idle channel's inactive level (0 = low after reset): drives the line low — against the STAT pull-up harmless, against the wheel equal to a closed contact, on the DAC supply = DAC off, on the mute path = muted/unmuted | — |
| E.021203-2 | A block held in reset receives a write | expected ignored [U] | T.A2.502-W |
| E.021203-3 | Stock start routine called for channel 4..7 | writes 0x4010004C etc. (defect a) | — |
| E.021203-4 | A spare channel started while ch0 runs (stock path) | the block reset stops ch0 (defect c): the backlight goes off for the pulse | — |
| E.021203-5 | SYSRESETREQ after a previous image misconfigured a spare channel | GRF and PWM state kept [D, A2.06.01 F.020601-12; M REC:T34 for the GRF]: the next image must re-assert the pads at entry | T.02.010-W |
| E.A21203-1 | Code reads or writes a gated PWM1 register | the read returns the old value, the write is lost, no stall [D from REC:T22]; a driver that reads back the same value it meant to write is fooled | T.02.321-W (confirms for PWM) |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021203-1 | `lp_en` on PWM0 ch1-3 (3 stores at start-up) and PWM1 gated + held in reset (2 masked stores) | prescaler clocks of seven idle channels saved [U, small]; stray PWM1 writes change nothing | 0 · ~16 B · 5 stores once · −µA [U] | medium | T.A2.502-W | deferred: B3.02.05 first set-up of unused blocks |
| O.021203-2 | Use a spare channel as a hardware timer without its pad (one-shot interrupt, pad left GPIO) | an extra timer source | 0 · ~80 B · one interrupt per period · 0 | low value (TIMER suffices, A2.11.01) | — | rejected: TIMER covers it (C3 time base) |
| O.021203-3 | Capture mode as a hardware edge timer on PWM1 ch0 / GPIO2_A0 (wheel phase A): 28-40 ns edge timing (1/pclk), no CPU between edges; bounce rejected by the captured duration, phase B read as GPIO in the capture interrupt | at 5 rev/s × 24 detents × (1 + ≤ 7 bounce edges) ≈ ≤ 1,000 interrupts/s × ~50 cycles ≈ 50 k cycles/s, about 10× less than a 10 kHz sampler's 0.5-0.6 M cycles/s while moving; no retiming at clock changes beyond the PWM clock | 0 · ~150 B · ≈ 50 k cycles/s while turning · µA [U] | low until the pad test | T.A2.503-W (capture sees the pad); pad mux as input only (never output, D2) | open: C8.05.02 wheel sampling weighs it against the SysTick sampler and a TIMER ch0 sampler (C-13) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021203-1 | charger status indication; SoC pad / STAT transistor stress | PWM0 ch1 running + GPIO2_A3 mux = pwm1 | GRF iomux read-back | re-mux to GPIO | R.021203-1 |
| C.021203-2 | DAC state (repeated brown-outs, unresponsive part) | PWM0 ch2 + GPIO2_A2 mux = pwm2 | DAC I2C errors | a clean GPIO2_2 power cycle (A3.01.04) | R.021203-1 |
| C.021203-3 | the listener's comfort (buzz at the PWM rate) | PWM0 ch3 + GPIO2_A1 mux = pwm3 | audible only | re-mux | R.021203-1 |
| C.021203-4 | wheel decoding; pad overstress over time [U] | PWM1 ch0 + GPIO2_A0 mux = pwm4 | the decoder sees impossible sequences (C8.05.03) | re-mux | R.021203-1 |
| C.021203-5 | nothing persistent inside the block | — | — | — | — |

## 8. Protection and security
Reach: PWM0 ch1-3 registers (0x400F0010-0x400F003C, bit-band alias), PWM1 (0x40100000-0x40100044), and the GRF mux fields of
GPIO2_A0..A3. Combined with GRF access, the spare channels let a bug or hostile code toggle the DAC supply, the mute path, the
charger status line and the wheel input **fast and without CPU involvement** (one set-up, then the hardware keeps toggling) — the GRF
is the higher-value target; PWM adds speed and persistence within a boot (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Containment: GRF and PWM kernel-only in the checker and the
VM (C5.03.01); the build-time pad table (R.021203-1); PWM1 gated + held in reset so a lone PWM1 write does nothing. Cost: none at run
time; 5 stores at start-up. Detection: a periodic GRF audit (R.021203-5). Lasting-harm class: pin fights (C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good). Weakest path:
kernel bugs and core-B code reach all of it. Persistence: the GRF mux survives a warm reset (E.021203-5), so a planted mux value
outlives the image that set it until the next image re-asserts the pads.

> ⚠ **Can make the player unusable for good:** a PWM function on GPIO2_A0..A3 drives a SoC output against the charger, DAC-supply and mute lines, which can damage those pins or the chips on them.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021203-1 | T.A2.502-W (see A2.12.01 Q.021201-2) | writes ignored in reset | accepted: rely on gating | D5, R.021203-2 |
| Q.021203-2 | T.A2.503-W (see A2.12.01 Q.021201-3) | capture sees GPIO2_A0 | internal only | O.021203-3 |
| Q.021203-3 | the C-2 board continuity checks (R1.01.02's closing test) | GPIO2_1's net identified | — | F.021203-4, C.021203-3 wording |
| Q.021203-4 | T.A2.506-B (bench, not planned while R.021203-1 holds): pad drive against the STAT transistor and the wheel contact, current and stress | mA class, no damage | damage or > 10 mA | D1, D2 residual [U] |
| Q.A21203-1 | T.02.321-W (device, watchdog armed): read and write a register of gated PWM1 | the old value, the write lost, no stall (as measured on I2C0) | a stall or a landed write | F.A21203-1, E.A21203-1, D5 |

## 10. Cross-links
- Up: [A2.12.01 PWM block (PWM0 / PWM1)](01-block.md) — block facts; [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) — who owns each bonded pin; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) — a mux value is the real gate; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — what an access to a gated block does; [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) — what each pad carries; chips: [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md) — open-drain status line; [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) and [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — supply/reset and the unresponsive state; [A3.09.01 ALPS wheel: mechanics and states](../../board/09-alps-wheel/01-mechanics-and-states.md) — phase A contact; [A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md) — the analog path behind the mute line.
- Down: C1.01.21 Unused blocks: the keep-off policy and the reasons — the policy for blocks no one uses; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — gating and resets at start-up; C4.02.07 Gate masks — gating unused blocks; C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good — pin fights as a harm class — today's gaps (no PWM1 gating, no lp_en).
- Sideways: [A2.12.02 PWM0 channel 0: the backlight channel](02-backlight-channel.md) — the used channel; C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it — where the capture option is decided; C10.05.03 Configuration scrubbing — periodic GRF audit.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch21.1.1, ch21.5, fig. 21-1.
- CS43198-DS § 4.1.7 (via A3.01.04).
- MUNIX@8e4d7b4: soc/rknanod/pwm/pwm.c, boards/ap30/base/board.c, boards/ap30/board.toml.
- STOCK-V1.7.8 (PWM start / stop / duty routines).
- REC:M5, REC:M7a, REC:M7b, REC:M3, REC:T34 (munix docs/t34.md).
