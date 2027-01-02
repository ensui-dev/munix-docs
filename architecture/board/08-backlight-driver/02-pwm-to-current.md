# A3.08.02 Backlight driver: from PWM setting to LED current and light

> A3.08.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does a PWM setting turn into LED current and perceived light on this board?
**Answer:** the driver switches the LEDs at a fixed peak current (~60-80 mA module total, from a relative's sheet), so the average current is
≈ I_peak × the **effective** on-fraction, and light follows the same fraction (the eye averages above ~60-90 Hz). The driver's turn-on delay
t_d (3.3-6.7 µs) eats the start of every pulse: effective fraction = f × (t_on − t_d). PERIOD and DUTY are shadowed and applied at a period end,
so a change can produce one mixed period (the write order keeps it inside the bounds). Resolution at pclk 25 MHz and 15 kHz is 1,666 counts
(0.06 % steps), 16× finer than ~100 perceptual steps. MUNIX maps 1-100 to on-time by a cubic curve: 1 → 2.5 % (3.75 kHz), 50 → 26.4 %,
**70 (the default) → 48.4 % ≈ 29-39 mA**, 100 → GPIO high.
**Status:** WORKING (peak current from a relative; T.03.231-B measures the current per level, T.03.230-B the delay).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030802-1 | LED light output is close to proportional to forward current at moderate currents; efficacy falls slowly with current (droop) and junction temperature | [S LED physics] | `NOTES:research` |
| F.030802-2 | Above the flicker-fusion frequency (~60-90 Hz for steady fixation) the eye perceives the time average: luminance ≈ duty × L_peak (Talbot-Plateau); PWM keeps the colour point fixed, analogue dimming would not | [S vision science] | `NOTES:research` |
| F.030802-3 | The backlight channel (PWM0 channel 0) has its period and duty shadow-buffered: a change takes effect at the end of the current period or when the channel is disabled; left- or centre-aligned (block facts: A2.12.01) | [V TRM:RKNANOD-1.0 § 21.1.1 p. 331, § 21.6.4 p. 349] | `TRM:RKNANOD-1.0` |
| F.030802-4 | The channel counts pclk_pwm0 after a prescaler ("pre-scaled operation to bus clock and then further scaled"); MUNIX runs it at prescale 1 on a 25 MHz pclk (200 MHz / 8 and 50 MHz / 2); an earlier 200 MHz self-test used APB / 8 = 25 MHz, stock APB / 4 | [V TRM:RKNANOD-1.0 § 21.1.1 p. 331; V munix@8e4d7b4:soc/rknanod/pwm/pwm.c, soc/rknanod/coreclk/coreclk.c; M REC:M4d; V stock V1.7.8] | `TRM:RKNANOD-1.0` · `CODE:munix@8e4d7b4` · `REC:M4d` · `STOCK:V1.7.8` |
| F.030802-5 | Resolution: at pclk 25 MHz and 15 kHz PERIOD = 1,666 counts (integer division): 0.06 % steps; a perceptual step of ~1 L* unit needs ~100 steps over the range: the hardware has 16× more | [D from F.030802-4; S CIE L*] | `NOTES:research` |
| F.030802-6 | MUNIX mapping: t = (33660 + 820 × (p − 1)) / 99, on‰ = t³ / 1,560,896 (= 1000 × (t/1160)³), both in integer arithmetic; frequency = on‰ × 150 Hz below 100 ‰, else 15 kHz; 100 % = GPIO high | [V munix@8e4d7b4:boards/ap30/base/include/munix/backlight.h lines 11-19; boards/ap30/base/board.c board_backlight] | `CODE:munix@8e4d7b4` |
| F.030802-7 | Computed from F.030802-6: level 1 → 25 ‰ at 3.75 kHz; 10 → 45 ‰ at 6.75 kHz; 20 → 78 ‰ at 11.7 kHz; 30 → 125 ‰ at 15 kHz; 50 → 264 ‰; 60 → 363 ‰; **70 → 484 ‰**; 80 → 629 ‰; 90 → 800 ‰; 100 → 1000 ‰ (GPIO high) | [D] | `CODE:munix@8e4d7b4` |
| F.030802-8 | Player default brightness = 70 (settings default and the UI's preferences); the stopwatch product uses 60 | [V munix@8e4d7b4:services/settings/settings.c:26; products/ap30-player/ui/shell/shell.c:36; products/stopwatch/main.c:26] | `CODE:munix@8e4d7b4` |
| F.030802-9 | Stock levels: DUTY 85/80/70/60/40/95 % (off-time) = on 15/20/30/40/60/5 %, linear in duty | [V stock V1.7.8 (duty table); M polarity F.030802-10] | `STOCK:V1.7.8` · `REC:M4` |
| F.030802-10 | With stock settings DUTY is the off time | [M REC:M4 2026-11-25 R1/R2] | `REC:M4` |

Earlier figures corrected here: "default 60 % (on 33 %) ≈ 20 mA" came from an older scale; the default is 70 (F.030802-8) = 48.4 % on, level 60 is
36.3 % and level 50 is 26.4 % (the header comment says "267 at 50"; the integer function returns 264 (t = 745, 745³ / 1,560,896 = 264.9), exact arithmetic
gives 265.8 (t = 745.86), so 267 matches neither).

## 3. Derivation
**3.1 Transfer function.** I_avg ≈ I_peak × d_eff with d_eff = f × max(0, t_on − t_d) = d − f t_d [D]. Condition: a fixed peak current set by the driver
(not by the supply: § 3.4). At 15 kHz and t_d = 5 µs [U], d_eff = d − 7.5 %: level 30 (12.5 % on) gives 5 % effective light; below 10 % on-time the
scheme keeps t_on = 6.7 µs and lowers f, so d_eff = f × (6.7 − t_d): the light at the low end is set by the frequency, not the duty [D]. The by-eye
calibration of backlight.h absorbs t_d without knowing it; an explicit t_d (T.03.230-B) would let C8.02.01 map perceived lightness exactly.

**3.2 Current per level (I_peak = 60-80 mA, t_d ignored).** Level 1: 1.5-2.0 mA; 50: 15.8-21.1 mA; 60: 21.8-29.0 mA; **70: 29.0-38.7 mA**; 80:
37.7-50.3 mA; 100: 60-80 mA [D from F.030802-7 and F.030801-1]. With t_d the low levels draw slightly less. Condition: the relative module's LED
current; T.03.231-B replaces it.

**3.3 Shadow registers and mixed periods.** Both registers apply at a period end; two stores ≈ 0.08 µs apart straddle a period end in ≈ 0.12 % of
updates at 15 kHz, giving one mixed period [D from F.030802-3]. With DUTY = off time, the order "shrinking: DUTY first, growing: PERIOD first" makes
the mixed period's pause the old (shorter) one and its pulse longer, so the A3.08.01 bounds hold; a disable/enable for a level change would restart
the counter and cut a pulse or a pause short [D]. A disable mid-pulse truncates the pulse, harmless (shorter than t_d: no light). TRM § 21.6.4
recommends "disable, gate, change the clock, re-enable" for a *frequency* change; at the low end the frequency changes with the level, and the
ordered live write is used instead because the disable path leaves the LEDs dark for the re-enable time [D; choice: C8.02.03].

**3.4 Supply headroom.** If the LEDs run from the cell through a linear sink, efficiency = V_f / V_s = 3.0 / (3.45-4.2) = 71-87 %; from a 3.3 V
rail 3.0/3.3 = 91 % (a resistor string wastes the same 9 %); near 3.45 V the 0.25 V headroom shrinks the peak current, so maximum brightness falls
towards the end of the charge [D]. Which supply: [U] (T.03.232-B).

**3.5 Counts at other clocks.** PERIOD = pclk / f: 1,666 at 25 MHz; at the other operating points (the clock table of C4.01.01) the count follows the pclk that C4.01.01
chooses (e.g. 2,400 at 36 MHz, 1,200 at 18 MHz for 15 kHz), still ≥ 12× the perceptual need [D; label: pclk, not the core clock].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030802-1 | A level change on a running channel writes PERIOD and DUTY live (no disable/enable) in the order of A3.08.01 R.030801-6; the mixed period that can follow must keep the A3.08.01 bounds | § 3.3, C-24 | 0 · ~12 B [E] · 2 stores per change · 0 | a cut pulse or pause, a visible flash at the low end | WORKING (C-24) |
| R.030802-2 | Brightness is specified in perceived lightness and mapped to an on-time; the mapping must account for t_d once measured (curve: C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay) | § 3.1 | 0 · ~60 B [E] (the cubic) · ~20 cycles per change · 0 | uneven steps, a dark low end | WORKING |
| R.030802-3 | 100 % is a plain GPIO high with the channel stopped; the PWM clock can then be gated | F.030802-6, F.030801-11 | 0 · ~8 B [E] · 1 CRU store · saves the PWM clock tree (µA, [U]) | PWM clock running for nothing | SETTLED (forced by F.030802-6) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030802-1 | Screen-off while a brightness fade runs | the fade is cancelled, off wins | none |
| E.030802-2 | pclk changed with the PWM running | reprogram from µs (A3.08.01 R.030801-2) | T.03.233-B |
| E.030802-3 | Near-empty cell at full level | the peak current is limited by headroom; a cap below ~3.5 V is policy (D6.00.05) | T.03.232-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030802-1 | Perceptual curve (built) instead of linear duty | the same perceived level at a lower current than stock's linear levels (70 = 48.4 % on vs stock's brightest 60 %) | 0 · ~60 B [E] · 0 · saves mA at equal perceived light | high | built | C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay |
| O.030802-2 | Gate pclk_pwm0 (or use the channel's low-power mode) whenever the backlight is off or at 100 % | a few µA (leakage + clock tree) [U] | 0 · ~16 B [E] · re-init on wake (4 stores) · −µA | low | none | C4.02.10 Screen |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030802-1 | Brightness | stray write to DUTY / PERIOD | shadow compare | rewrite | C8.08.01 Corruption and scrub across display and input: one owner per register, shadow and scrub every second and on wake |

## 8. Protection and security
A program must not hold full brightness (battery drain) or flash the backlight (photosensitive risk): kernel-owned policy with a rate limit on large
transitions (C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second,
C8.02.04 Kernel-owned backlight policy: programs cannot override it). The transfer function itself has no
security aspect; nothing persists. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Current per level | T.03.231-B | levels 1 / 50 / 70 / 100, 10 min each, screen white, music: 100 costs 60-80 mA more than 1 | < 30 mA (a smaller LED current than the relative's) | § 3.2 |
| Turn-on delay | T.03.230-B | 4-6 µs | other | § 3.1 |
| LED supply | T.03.232-B | see A3.08.01 | — | § 3.4 |

## 10. Cross-links
- [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../../physics/07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — LED physics and the averaging law.
- [A2.12.01 PWM block (PWM0 / PWM1)](../../chip/12-pwm/01-block.md) — the shadowing and prescaler facts used in § 3.3 and § 3.5.
- [A3.08.01 Backlight driver: identity and limits](01-identity-and-limits.md) — the pulse and pause bounds and the write order.
- [A3.08.03 Backlight: energy](03-energy.md) — runtime share of each level.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — why full brightness near empty matters.
- C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay — the curve that uses § 3.1.
- C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band — frequency per brightness.
- C1.01.11 PWM for the backlight — the driver contract.
- D6.00.05 Screen time and brightness: the largest energy choices the user sees — the default level and any low-battery cap (policy).

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M4` | device record M4 "the display" (R1, R2 on 2026-11-25; public) |
| `REC:M4d` | device record M4d "DMA display flushes and the 200 MHz clock" (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
