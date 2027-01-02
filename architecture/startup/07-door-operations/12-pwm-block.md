# B5.01.12 PWM block start and stop for the backlight (door operation 12)

> B5.01.12 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code starts and stops the PWM block that dims the backlight, and which part is the kernel's brightness control? Answer:
door operation 12 starts a channel (clock gate on, reset released, channel disabled, prescale and mode written while disabled, counter
cleared, period from the live pclk and the requested frequency, first duty, polarity, enable) and then asks op 10 to mux the backlight pad
to `pwm0_out`; it stops a channel by muxing the pad back to GPIO driven to the off level **first**, then disabling the channel. The duty —
every brightness change, including the low-brightness frequency steps — is the kernel's operation, written while the channel runs. The
control word's polarity bits are decoded correctly here: `duty_pol` 0 and `inactive_pol` 0, prescale 0, scale unused; the duty phase is
therefore low (the duty register holds the off time) and a disabled but still-muxed channel drives the pad low, which with this board's
backlight (lit while the pad is high) is **dark**. The teardown drives the off level explicitly anyway, so the disabled level never matters.
Resident, no per-operation CRC. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50112-1 | PWMx_CTRL fields: bit 0 enable, 2:1 mode (01 continuous), 3 `duty_pol` (0 negative), 4 `inactive_pol` (0 low), 8 `lp_en`, 9 `clk_sel`, 14:12 prescale (÷2^N), 23:16 scale (used only with `clk_sel` 1) | [V] | TRM-RKNANOD-V1.0 ch21.4.2 |
| F.B50112-2 | The stock control word 0x10003 decodes to: enabled, continuous, `duty_pol` 0, `inactive_pol` 0, `clk_sel` 0, prescale 0, scale 1 (unused) | [V] [D] | TRM-RKNANOD-V1.0 ch21.4.2; AP30-STOCK-FW |
| F.B50112-3 | The backlight is lit while the pad is high (its pad pull is down = dark at reset); with `duty_pol` 0 the duty phase is low, so the duty register is the off time; the measured brightness rises with on-time | [V] [M] | DS-RKNANOD-V1.8 pin table (GPIO2_4 pull-down = dark); REC:M4 |
| F.B50112-4 | The counter clock is pclk ÷ 2^prescale; there is no separate function clock; a prescale, scale or `clk_sel` change is done with the channel disabled and `lp_en` set | [V] | TRM-RKNANOD-V1.0 ch21.4.2, ch21.6.4 |
| F.B50112-5 | At 15 kHz: 2,400 counts at pclk 36 MHz (11.2 bits), 1,600 at pclk 24 MHz | [D] | § 3 Claim 3 |
| F.B50112-6 | Today `rk_pwm_start` (`soc/rknanod/pwm/pwm.c`): block 0 gate on and reset released; if the channel already runs with the same control word, PERIOD and DUTY are updated in the order that keeps the duty within the period; else CTRL 0, CNT 0, PERIOD, DUTY, CTRL = enable + continuous + polarity; `rk_pwm_stop` writes CTRL 0 and does not gate the clock | [V] | MUNIX@8e4d7b4 |
| F.B50112-7 | Today the board passes polarity 0 and duty = 1000 − on-time, muxes the pad after the start, and on the way down writes the pad's GPIO off level, muxes it back, then stops the channel; below 10 % on-time the pulse stays 6.7 µs and the frequency falls from 15 kHz to 3.75 kHz | [V] | MUNIX@8e4d7b4 |
| F.B50112-8 | The stock firmware pulses the whole PWM block reset for 1 ms on every start; MUNIX only releases it | [V] | AP30-STOCK-FW; MUNIX@8e4d7b4 |
| F.B50112-9 | Sizes in the pre-release build of 2027-01-01: start 148 B, pad mux 36 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: the decode settles the disabled level, the board settles what it means.** From F.B50112-1/2 the stock word has `inactive_pol` 0:
a disabled channel drives its output low. From F.B50112-3 the backlight is lit while high. So a disabled, still-muxed channel is dark, and
the earlier reading "inactive_pol 1 → any disable turns the backlight fully on" was a decode error. The consequence depends on the board's
drive direction, which is measured (brightness rises with on-time, with duty = off time) [D]. Breaks if a board revision drives the
backlight active-low; the board description carries the direction and the builder checks it.

**Claim 2: start/stop is set-up, duty is an operation.** Start and stop choose the block's configuration and the pad's function, at
backlight on/off and mode changes; the duty changes at every brightness step and fade frame and is written glitch-free into a running
channel (PERIOD/DUTY take effect at the period end). So the duty stays the kernel's [D].

**Claim 3: figures at T-144 points.** PV-36 keeps pclk at 36 MHz, so the period words never change with core A's clock: 15 kHz = 2,400
counts (11.2 bits). T-144's other menu (pclk 24) would need a rescale by op 2 (1,600 counts) [D].

**Claim 4: the teardown order makes the polarity irrelevant.** Pad to GPIO at the off level first, then CTRL = 0: the pad is driven dark by
the GPIO before the channel stops, so no inactive level ever reaches the backlight, whatever the polarity bits [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50112-1 | `pwm_start(ch, freq, duty, pol)`: gate on, reset released (never pulsed) → CTRL 0 → `lp_en` + prescale/`clk_sel` (disabled) → CNT 0 → PERIOD = pclk/freq → DUTY → CTRL = enable + continuous + the board's polarity; then op 10 muxes the pad | Claim 2; F.B50112-4 | 0 · ≈ 0.15 KB · ≈ 1 µs · 0 | undefined counter state; a lit flash | WORKING |
| R.B50112-2 | `pwm_stop(ch)`: op 10 muxes the pad to GPIO at the off level first, then CTRL = 0; gate the clock when no channel of the block runs | Claim 4; Claim 1 | 0 · ≈ 20 B · ≈ 0.3 µs · gating saves the block's clock share [U] | a flash at the polarity's inactive level | SETTLED (forced by Claim 4's order) |
| R.B50112-3 | The duty (PERIOD/DUTY writes into a running channel, the low-brightness frequency steps, fades) is the kernel's operation, never a door call | Claim 2 | 0 · 0 · 0 · 0 | a door call per fade frame | WORKING |
| R.B50112-4 | Polarity and drive direction come from the board description (this board: `duty_pol` 0, `inactive_pol` 0, lit while high); the builder rejects a table whose disabled level would be lit | Claim 1 | 0 · 0 · 0 · 0 | full-on backlight on a disable on another board | WORKING |
| R.B50112-5 | After a pclk change (not under PV-36) op 2 rescales PERIOD and DUTY of a running channel in the safe order | Claim 3; I5 | 0 · in op 2 · 2 APB · 0 | wrong frequency and brightness | WORKING |
| R.B50112-6 | Resident, no per-operation CRC | the door's CRC rule | ≈ 0.2 KB · 0 · 0 · 0 | — | WORKING |
| R.B50112-7 | `pwm_start` proves the channel by reading PERIOD back (non-zero) and the CTRL enable bit; a store with `pclk_pwm0` gated is lost silently | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50112-1 | Start while the channel runs with the same control word | update PERIOD/DUTY only (no disable), in the order that keeps DUTY ≤ PERIOD | T.B5.161-E |
| E.B50112-2 | Fault while the backlight runs | the panic path drives the pad's GPIO off level inline (no door call) | T.B5.161-E |
| E.B50112-3 | Backlight 100 % (on-time 1000) | no PWM: pad as GPIO driven lit, channel stopped | — |
| E.B50112-4 | Block reset asserted while a channel runs | output to the reset polarity (low = dark); never done by MUNIX | — |
| E.B50112-5 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.161-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50112-1 | Gate `pclk_pwm0` when the backlight is off or at 100 % | the block's clock share [U, µA class] | ≈ 8 B | C8.02.04 | WORKING |
| O.B50112-2 | No block reset pulse per start (stock pulses 1 ms) | 1 ms per start; no blip | 0 | — | SETTLED (today's code, forced by F.B50112-6: release-only works) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50112-1 | brightness or a flash | stray CTRL/PERIOD write | visible; the audit of CTRL | restart the channel | one owner of CTRL (op 12) |

## 8. Protection and security
A stray store can flash the backlight (photosensitive harm is the display service's concern and limit). The teardown order keeps the
dark state independent of the channel. No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Start/stop order in the emulator: the pad never shows a lit level while the channel is disabled or reconfigured | T.B5.161-E | no lit sample | a lit sample | R.B50112-1, -2 |
| Disabled but muxed channel on the device: write CTRL 0 with the pad on `pwm0_out` | T.B5.162-W | backlight dark | lit | Claim 1 on this board |
| Duty/period latch at the period end | T.A2.501-W | change at the next period start | mid-period | R.B50112-3's glitch-free claim |

## 10. Cross-links
- [A2.12.02 PWM0 channel 0: the backlight channel](../../chip/12-pwm/02-backlight-channel.md) — the control-word decode and the drive direction.
- [A3.08.02 Backlight driver: from PWM setting to LED current and light](../../board/08-backlight-driver/02-pwm-to-current.md) — what the pad drives.
- C8.02.04 Kernel-owned backlight policy: programs cannot override it — the limiter and the duty, which stay kernel operations.
- C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second — backlight only after the first complete frame.
- [B5.01.10 Pin function changes with an owner check (door operation 10)](10-pin-function.md) — the pad mux.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · REC:M4 · AP30-STOCK-FW · REC:T22 · REC:T35
