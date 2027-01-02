# A3.08.01 Backlight driver: identity and limits

> A3.08.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what drives the four backlight LEDs, and which pulse widths and pauses does that driver accept?
**Answer:** four white LEDs in parallel (3.0 V typ, 60 mA typ / 80 mA max for the module, from a relative's sheet), switched from GPIO2_4 =
PWM0 channel 0 through an unidentified driver that behaves like an IC with a turn-on delay and an idle shut-off: a 3.3 µs pulse gives no
light, 6.7 µs does; a 260 µs pause still lights, and the shut-off lies between 311 and 344 µs on a full battery (364-386 µs at 3.87 V).
Forced consequence: every pulse ≥ 6.7 µs and every pause ≤ 260 µs at every brightness, during every change and clock step; so the lowest
on-time fraction is 6.7 / 266.7 ≈ 2.5 %, reachable only at 3.75 kHz, and every higher frequency raises the floor (10 % at 15 kHz, 13.4 % at
20 kHz, 16.75 % at 25 kHz). Which frequency at which brightness is C8.02.02's choice.
**Status:** bounds measured (SETTLED, C-18); exact delay and shut-off time, the part and its supply open (T.03.230-B, T.03.232-B).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030801-1 | LEDs: 4 white LEDs in parallel, 3.0 V typical (3.2 V max), 60 mA typical, 80 mA max (module total); half brightness after 20,000 h at 60 mA | [S rel: ER-TFT020A1-4 module specification § 4.4 (same glass and tuning, another module; no copy on file)] | `NOTES:hardware` · `NOTES:research` |
| F.030801-2 | Reference circuit of the relative module: low-side MOSFET + 3.3 Ω from 3.3 V | [S rel: ER-TFT020A1-4 wiring document (no copy on file)] | `NOTES:research` |
| F.030801-3 | Our driver: not identified; 4-channel SOT-23-6 drivers looked at (LP3360, IS31BL3212, SN3212) have no data sheet with these numbers | [U] (T.03.230-B characterises the behaviour) | `NOTES:research` |
| F.030801-4 | Pulses of 3.3 µs give **no** light, 6.7 µs do (at 15 kHz nominal: on-time 10 % lit, 5 % dark) | [M REC:M4 2026-11-25 R10] | `REC:M4` |
| F.030801-5 | Pauses after a 6.7 µs pulse: 260 µs (3.75 kHz) always lit; 311 µs (3.15 kHz) lit and 344 µs (2.85 kHz) dark on the first day and at 4.30 V with the cable in; at 3.87 V on battery 364 µs (2.7 kHz) lit and 386 µs (2.55 kHz) dark; an earlier summary gave "gaps above ~315-350 µs give none" | [M munix@8e4d7b4 player log `docs/ap30-player.md` "The low end and the default, corrected" and "0 is never saved", 2026-12-28/29; D pauses from f = on‰ × 150 Hz] | `CODE:munix@8e4d7b4` · `NOTES:hardware` |
| F.030801-6 | MUNIX scheme: below 100 ‰ on-time the pulse stays 6.7 µs and the frequency falls (f = on‰ × 150 Hz: 15 kHz → 3.75 kHz at the 25 ‰ floor); the header's comments say "around 3.15 kHz and below such pulses give no light" (the dated log above saw 3.15 kHz lit) and "on the device the light goes out around 21" (an older scale: at level 21 the mapping gives 82 ‰ at 12.3 kHz, which lights) | [V munix@8e4d7b4:boards/ap30/base/include/munix/backlight.h lines 8-19; D level 21] | `CODE:munix@8e4d7b4` |
| F.030801-7 | Control pin GPIO2_4 (GPIO2_A4, ball A3) as PWM0 channel 0; pad pull "down", so the line is low (dark) while nothing drives it | [V DS:RKNANOD-1.8 Table 2-2 p. 20 (ball A3, pull down) fact; D dark when undriven] | `DS:RKNANOD-1.8` |
| F.030801-8 | With the stock settings DUTY is the **off** time (polarity) | [M REC:M4 2026-11-25 R2] | `REC:M4` |
| F.030801-9 | Usable range at 15 kHz: 10 % to 100 % on-time; dark at ≤ 5 % | [M REC:M4 2026-11-25 R10] | `REC:M4` |
| F.030801-10 | Stock levels: DUTY 85/80/70/60/40/95 % = on-times 15/20/30/40/60/5 %; the interface's levels 1-5 are the first five entries, default level 4 (40 % on), the 5 % entry is never selected (A2.12.02 F.021202-22); brightest stock level ~60 % on | [V stock V1.7.8 (duty table); M polarity F.030801-8] | `STOCK:V1.7.8` · `REC:M4` |
| F.030801-11 | 100 % = GPIO2_4 driven high as a GPIO with the PWM channel stopped (CTRL = 0); pclk_pwm0 stays ungated | [V munix@8e4d7b4:boards/ap30/base/board.c board_backlight; soc/rknanod/pwm/pwm.c rk_pwm_stop] | `CODE:munix@8e4d7b4` |
| F.030801-12 | Light at the low end depends on battery and cable: with the cable in the light is weaker below ~10 % of the older scale; the extinction step moved by one step between a full and a 3.87 V battery | [M munix@8e4d7b4 player log `docs/ap30-player.md` "0 is never saved", 2026-12-29] | `CODE:munix@8e4d7b4` |
| F.030801-13 | LED supply: cell or regulated rail unknown; 3.2 V LEDs on a 3.45 V cell leave 0.25 V headroom | [U] (T.03.232-B); [D headroom] | `NOTES:research` |
| F.030801-14 | GPIO2_4 is JTAG0 TDI while force_jtag = 1 (its reset value) | [V TRM:RKNANOD-1.0 GRF_INTER_CON0 bit 0 force_jtag, reset 1 (p. 98); V DS:RKNANOD-1.8 Table 2-2 p. 20 (A3: PWM0 / JTG0_TDI)] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |

The PWM block's own behaviour (counts pclk after a prescaler; PERIOD and DUTY shadow-buffered, applied at the end of the current period or
on disable; "disable, gate, change the clock, re-enable" recommended for a frequency change, TRM § 21.6.4) is described in
[A2.12.01 PWM block (PWM0 / PWM1)](../../chip/12-pwm/01-block.md); this page uses it in § 3.5 and E.030801-2.

## 3. Derivation
**3.1 Two limits of the driver.** Claim: the driver needs a pulse t_on > t_d with 3.3 µs < t_d < 6.7 µs (F.030801-4), and shuts down after an idle
pause g > g_off with 311 µs < g_off ≤ 344 µs at ~4.1-4.3 V and 364 µs < g_off ≤ 386 µs at 3.87 V (F.030801-5) [D]. Interpretation: an LED driver
taking PWM on its enable pin, with a soft-start (t_d) and an auto-shutdown timer whose time grows as the supply falls [S general driver
behaviour; D]. Conditions: room temperature, the pulse counted on the 24 MHz-derived pclk (25 MHz), one unit. The header comment that
3.15 kHz gives no light (F.030801-6) disagrees with the dated log; the log (dated, with the battery state) is taken. What breaks it: a bare
transistor would show neither limit; T.03.230-B measures both on a scope.

**3.2 Brightness transfer (chip view).** Each pulse delivers light for ≈ t_on − t_d; so B ∝ f × max(0, t_on − t_d), not f × t_on [D]. At 15 kHz a 10 %
pulse (6.7 µs) gives only (6.7 − t_d)/6.7 of the expected light: the low end is darker than the duty says. Restart from shutdown takes longer than
t_d [M low-end behaviour; D].

**3.3 The feasible region.** For a requested on-time fraction d at frequency f:
- pulse constraint: t_on = d / f ≥ t_min = 6.7 µs (the smallest pulse known to light) → f ≤ d / t_min;
- pause constraint: g = (1 − d) / f ≤ g_max = 260 µs (the largest pause known to light in every observed condition) → f ≥ (1 − d) / g_max.
Both hold iff (1 − d) / g_max ≤ d / t_min ⟺ **d ≥ t_min / (t_min + g_max) = 6.7 / 266.7 = 2.51 %**, and then only at f = 1/(t_min + g_max) = 3.75 kHz
[D]. For d above the floor, f ∈ [(1 − d)/g_max, d/t_min]. Examples: d = 5 %: 3.65-7.5 kHz; d = 10 %: 3.46-14.9 kHz; d = 16.75 %: 3.2-25 kHz; d ≥
13.4 % is the least that allows 20 kHz [D]. So an ultrasonic PWM (≥ 20-25 kHz, wanted against coupling into the audio output) is only possible
above 13.4-16.75 % on-time; below that the frequency must enter the audio band. With the true t_d and g_off (T.03.230-B) the floor may move lower
(e.g. t_d ≈ 4 µs with a 5 µs pulse and g_off ≈ 310 µs → d_min ≈ 1.6 %) [D]. The band design is C8.02.02's.

**3.4 Margins used today.** MUNIX's floor (pause 260 µs, 3.75 kHz) keeps ≥ 51 µs (≥ 19.6 %) against the smallest pause seen lit without margin
(311 µs), and more at 3.87 V [D from F.030801-5]. IEEE 1789 allows 100 % modulation from 1,250 Hz (low risk) and 3,000 Hz (no observable effect):
3.75 kHz is inside both [S IEEE 1789-2015 as summarised in a DOE LightFair 2015 talk; D]. The floor is a chip limit that happens to sit just above
the flicker limit.

**3.5 pclk dependence and mixed periods.** PERIOD and DUTY count pclk_pwm cycles after a prescaler (A2.12.01). A pclk change without
reprogramming scales the pulse: halving pclk doubles the pulse and halves f (1.9 kHz: below the flicker margin and, with a 520 µs pause, dark);
doubling pclk halves the pulse to 3.35 µs: **the light goes out** [D]. The limits are in µs, so the program must be in µs. A running channel takes
new PERIOD and DUTY at the end of a period; two stores can straddle that end (≈ 0.08 µs apart, ≈ 0.12 % of updates at 15 kHz), giving one
**mixed period** (new PERIOD with old DUTY or the reverse) [D from the block's shadowing]. With DUTY = the off time (F.030801-8) and the order
"shrinking: DUTY first, growing: PERIOD first", the mixed period has the old (shorter) pause and a longer pulse: both bounds hold. In the other
order, dimming at the floor (e.g. 3.9 → 3.75 kHz) can write an off time (260 µs) longer than the old period (256 µs): the output stays off a whole
period and the pause reaches ≈ 516 µs: a dark flash [D]. So "no runt pulse" is never a property of the hardware; only the order keeps the
mixed period inside the bounds (C-24).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030801-1 | Software that drives the backlight PWM must keep every pulse ≥ 6.7 µs and every pause ≤ 260 µs in time, at every brightness, during every change and clock step (f ≥ 3.75 kHz at the 2.5 % floor) until T.03.230-B widens the range | § 3.1, § 3.3, C-18 | 0 · 0 · 0 · 0 (a property of the level table) | the light flickers or goes out at low levels | SETTLED (forced by F.030801-4, F.030801-5) |
| R.030801-2 | The PWM program is computed in microseconds from the current pclk and recomputed whenever pclk_pwm0 changes | § 3.5 | 0 · ~40 B [E] · one recompute (2 stores) per pclk change · 0 | light out, or below the flicker limit, after a clock change | SETTLED (forced by F.030801-4, F.030801-5) |
| R.030801-3 | An ultrasonic PWM is possible only where d ≥ t_min × f (13.4 % at 20 kHz, 16.75 % at 25 kHz); below that the frequency is in the audio band (choice of band: C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band) | § 3.3 | 0 · 0 · 0 · 0 | pulses shorter than t_d: no light | SETTLED (forced by F.030801-4) |
| R.030801-4 | Every reset and fault path leaves GPIO2_4 low or lets it fall to its pull-down (a plain GPIO write, no PWM set-up); the order among the silence steps is the power-off sequence's (the amplifier first) | F.030801-7 | 0 · ~8 B [E] · 1 GPIO write · 0 | light on over a broken screen; ~30-80 mA drain during a hang | SETTLED (forced by F.030801-7) |
| R.030801-5 | force_jtag is cleared before GPIO2_4 is used as PWM (otherwise it is the TAP's TDI) | F.030801-14 | 0 · 4 B [E] · 1 GRF store at start · 0 | TAP interaction, a backlight driven by the debug port | SETTLED (forced by F.030801-14) |
| R.030801-6 | A level change on a running channel writes DUTY first when the period shrinks and PERIOD first when it grows, and the table's neighbouring levels are checked so that the mixed period keeps R.030801-1 | § 3.5, C-24 | 0 · ~12 B [E] (one compare) · 0 · 0 | one dark or over-long period per level change near the floor | WORKING (C-24) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030801-1 | Very low levels in the cold: t_d may grow, the floor may go dark | keep the margin of § 3.4 or raise the floor below 0 °C | T.03.230-B |
| E.030801-2 | Frequency and duty changed together near the low end | both are shadowed; a period end between the two stores gives one mixed period, kept inside the bounds by the order (R.030801-6); a disable mid-pulse truncates it (harmless: shorter than t_d gives no light) | none (C-24's film test) |
| E.030801-3 | USB plugged / unplugged: the LED supply may change (cell vs VBUS-fed system) | brightness may shift at the low end (F.030801-12); nothing to do unless visible | T.03.232-B |
| E.030801-4 | Fault during PWM set-up | the pin may be left as PWM with a wrong period; the next start drives GPIO2_4 low before anything else touches it | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030801-1 | Measure t_d and g_off per unit (and per supply) and widen the range (lower floor) | a darker usable minimum (d_min possibly ≈ 1.6 %) | 2 B RAM · ~100 B code [E] · one calibration step · 0 | low | T.03.230-B | C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band |
| O.030801-2 | Brightness mapped through the effective on-time (t_on − t_d) | perceptually even steps at the low end | 0 RAM · ~200 B table [E] · 0 · 0 | high | C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay | C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030801-1 | Brightness (off or full) | stray write to DUTY / PERIOD or the GPIO2_4 mux (no MPU) | shadow vs register at each policy tick (one APB read, ~15.5 cycles) | rewrite from the shadow | C8.08.01 Corruption and scrub across display and input: one owner per register, shadow and scrub every second and on wake |
| C.030801-2 | LED life | hours at high current | none | — | irrelevant: 20,000 h = 13.7 years at 4 h/day |

## 8. Protection and security
Full brightness at a near-empty battery deepens the sag (earlier brown-out): the hardware consequence is a higher peak load below ~3.5 V; the cap
itself is policy (D6.00.05 Screen time and brightness: the largest energy choices the user sees).
Flash safety (≤ 3 large transitions per second, WCAG 2.3.1) and app limits are
C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second and
C8.02.04 Kernel-owned backlight policy: programs cannot override it. A panic screen turns the light on
with a plain GPIO write, fewest dependencies [D]. Only code that can write GPIO2 or the PWM block (attacker class K3) can change the light;
nothing persists. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Driver turn-on delay and shut-off time (room and cold, full and low battery); with them, which part it is | T.03.230-B | scope GPIO2_4 and LED current with single pulses 2-10 µs and pauses 100-500 µs: t_d 4-6 µs, shut-off 311-390 µs, longer at lower supply | other numbers: retune R.030801-1 | § 3.1, § 3.3 floor, F.030801-3 |
| PWM frequency as programmed at every clock level | T.03.233-B | 15.0 kHz ± 1 % | off by the APB divider ratio (R.030801-2 broken somewhere) | R.030801-2 |
| LED supply source | T.03.232-B | maximum brightness unchanged at 4.1 vs 3.5 V (regulated rail) or lower at 3.5 V (cell) | — | F.030801-13, A3.08.03 efficiency |
| Does the PWM reach the audio output | T.03.021-W | no tone at 15 kHz; possibly faint at 3.75 kHz | a tone at 15 kHz | C8.02.02 band design |

## 10. Cross-links
- [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../../physics/07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — the flicker law and the general driver behaviour behind § 3.
- [A2.12.02 PWM0 channel 0: the backlight channel](../../chip/12-pwm/02-backlight-channel.md) — the channel's registers, shadowing and clock.
- [A2.12.01 PWM block (PWM0 / PWM1)](../../chip/12-pwm/01-block.md) — the block facts used in § 3.5.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — ball, domain and pull of GPIO2_4.
- [A3.08.02 Backlight driver: from PWM setting to LED current and light](02-pwm-to-current.md) — the transfer function and the level table.
- [A3.08.03 Backlight: energy](03-energy.md) — what each level costs.
- [A3.07.03 JD9853 panel: the sleep state machine](../07-jd9853-panel/03-sleep-state-machine.md) — the backlight goes on last and off first around panel sleep.
- C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band — which frequency at which brightness, inside § 3.3's region.
- C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay — levels that look evenly spaced.
- C1.01.11 PWM for the backlight — the PWM driver contract.
- C1.01.29 Backlight (LEDs and their driver chip) — the backlight driver contract that enforces R.030801-1.
- R1.01.18 C-18 The backlight PWM pause bound — the settled pause bound.
- R1.01.24 C-24 PWM PERIOD/DUTY update order on a running channel — the write order and the mixed period.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M4` | device record M4 "the display" (R1, R2, R10 on 2026-11-25; public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main), incl. its dated player log `docs/ap30-player.md` |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
