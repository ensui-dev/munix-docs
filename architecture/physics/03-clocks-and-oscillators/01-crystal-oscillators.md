# A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY

> A1.03.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a crystal oscillator start and stay stable, what sets its start-up time and drive level, and what do the five
crystals on the AP30 force on the kernel?
**Answer.** A quartz crystal is a very-high-Q series resonator (motional R_m, L_m, C_m in parallel with C_0); a Pierce oscillator puts
it in the feedback of an inverting amplifier with two load capacitors. Oscillation builds up from noise only if the amplifier's
negative resistance exceeds R_m; the envelope grows with time constant τ_s = 2L_m/(|R_neg| − R_m), so start-up takes ~10-20 τ_s:
**≈ 0.5-10 ms** at 24 MHz, which is why the PMU's default oscillator wait is 24,000 PMU-clock cycles (1 ms only on a 24 MHz PMU clock)
and the CS43198 guarantees its crystal ready within 6.5 ms. The amplifier bias sets the amplitude and the **drive level** P = I²·R_m;
too much ages the quartz and shifts its frequency. The board has five crystals (SoC 24 MHz, DAC 24.576 MHz, ALC5686 24 MHz,
Bluetooth 24 MHz, RTC 32.768 kHz) and four independent clock domains that matter; two unrelated crystals sit in one audio path.
Forced: readiness by flag with a timeout, the DAC's clock source switched only in the documented order, the field-proven bias kept,
the RTC treated as drifting ±tens of ppm.
**Status:** physics SETTLED (forced by F.010301-3, -6); chip facts [V]; Y2's maker [U] (T.01.303-C).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010301-1 | Crystal inventory: Y1 24.000 MHz 4-pad → RKNanoD XIN24M (D1) / XOUT24M (E2), PMU-domain pad type B ("crystal oscillator with internal register"), the only SoC clock source, PLL input fixed at 24 MHz [V]. Y2 24.576 MHz 4-pad → CS43198 XTI/XTO (direct XTAL mode). Y3 24.000 MHz → ALC5686 (runs whenever VBUS is present). Y4 24.000 MHz → the Bluetooth chip (runs while powered). Y5 `AQQT` 2-pad → RTC, 32.768 kHz by position [board photos] (home: A3.00.07 clocks and crystals). | [V prelim] + [S board photos] | RKNanoD DS V1.8 t2-2, t2-8, t3-2; A3.00.07 |
| F.010301-2 | Five crystals, four independent clock domains that matter to the player (SoC, DAC, RTC, the USB-audio codec), plus the Bluetooth chip's. | [D] | F.010301-1 |
| F.010301-3 | CS43198 crystal requirements: CL 5-8 pF, ESR ≤ 100 Ω, C0 ≤ 0.8 pF, start-up ≤ 6.5 ms, the crystal must take ≥ 200 µW drive (home: A3.01.05 clocking and rates). | [V] | CS43198 DS1156F2 t3-14 |
| F.010301-4 | After re-enabling the oscillator in the low-power mode the PMU waits OSC_CNT (reset 0x5DC0 = 24,000) cycles of the **PMU clock**; PLLLOCK_CNT also resets to 0x5DC0. 24,000 cycles = 1 ms only while PD_PMU runs on 24 MHz; with the low-frequency clock selected (PWRMODE_CON bit 3, SOFT_CON bit 1: 24M divider or PVTM) the same count lasts up to 0.51 s, and WAIT 24M is exactly the stage at which the 24 MHz oscillator is not yet stable (home: A2.05.03 sleep flow). | [V] + [D times] | RKNanoD TRM V1.0 § 5.4, ch. 5 register tables |
| F.010301-5 | CS43198 crystal bias register 0x20052: stock 0x02 (15 µA). Data-sheet table 5-1: 0x02 for NDK NX2016SA (its row covers 22.5792 and 24.576 MHz), 0x06 (7.5 µA) for River's 24.576 MHz part, 0x04 (12.5 µA) for TXC. Y2's maker [U]. | [V] + [AP30 stock] + [U] | CS43198 DS1156F2 t5-1; test T.01.303-C |
| F.010301-6 | "A source to MCLK_INT must be provided as long as CS43198 is operating; otherwise the CS43198 will enter a non-responsive state. The only way to recover … is a reset or POR event." Switching sources during playback causes audible artifacts. After POR/reset the RC oscillator (RCO) is the source. After changing MCLK_SRC_SEL, wait ≥ 150 µs before the next I2C transaction. | [V] | CS43198 DS1156F2 § 4.5.1, t3-20 |
| F.010301-7 | XTAL_READY / XTAL_ERROR interrupt bits report crystal start ≤ 6.5 ms after PDN_XTAL = 0 [V]; stock waits a fixed 80 ms instead of reading them [AP30 stock]; a test image saw XTAL_READY at the first poll [M]. | [V] + [AP30 stock] + [M REC:M7b 2026-11-30, one unit] | CS43198 DS1156F2 § 4.5.1, t3-14; REC:M7b |
| F.010301-8 | Stock uses direct XTAL mode (`MCLK_SRC_SEL = 00`) and writes `MCLK_INT = 1` ("nominal 22.5792 MHz") although Y2 is 24.576 MHz (table 4-3: MCLK_INT = 0 ⇔ 24.576 MHz, 1 ⇔ 22.5792 MHz). Playback works at all six tested rates with no ASP error bits. | [V] + [AP30 stock] + [M REC:M7b] | CS43198 DS1156F2 t4-3; REC:M7b |
| F.010301-9 | CS43198 on-chip RC oscillator (RCO) runs the control port and HP detect when no crystal runs; default MCLK_INT source after POR/reset. The CS43198 fractional-N PLL is unused by stock (lock 620 typ / 1000 µs max). | [V] + [AP30 stock] | CS43198 DS1156F2 § 4.5.1, t3-13 |
| F.010301-10 | RTC (PCF8563 family; the AP30 part is an AT85163S): oscillator runs from 1.0 V ("use VDD greater than 1.3 V" for reliable start); CLKOUT on after power-up costs 0.3 µA extra (550 vs 250 nA typ at 3.0 V, 25 °C, interface inactive); no digital trim register; VL flag set below V_low 0.9 V typ (1.0 V max), time invalid. Gap: the AT85163S data sheet is not held; the relative's figures are assumed. Whether CLKOUT is routed anywhere is [U] (photo: none seen) (home: A3.15.01 identity and registers). | [S rel: PCF8563] + [U] | NXP PCF8563 Rev 11.1 (IDD table, V_low row, note [1]) |
| F.010301-11 | 32.768 kHz tuning-fork crystal: parabolic temperature curve ≈ −0.034 ppm/°C² × (T − 25 °C)², initial tolerance ±10-20 ppm. | [S] | typical tuning-fork crystal data sheets |
| F.010301-12 | Consumer crystal tolerance typically ±10-30 ppm each (±20-50 ppm in some sources) [S]; every exact audio rate measured within the method's ±15 ppm limit (both clocks derive from Y1) [M]. | [S] + [M REC:M7b 2026-11-30, one unit] | crystal makers' data sheets; REC:M7b |
| F.010301-13 | Panel controller: internal 10 MHz RC oscillator ±5 % at 25 °C [V prelim]; measured scan 59.95 Hz against our 24 MHz [M] (law of RC oscillators: A1.03.05 rc and ring oscillators; home A3.07.06). | [V prelim] + [M REC:M4N 2026-11-25, one unit] | JD9853 Preliminary V1.01 § 8.4; REC:M4N |

## 3. Derivation

### 3.1 The crystal as a resonator
*Statement.* Near its series resonance a crystal behaves as R_m–L_m–C_m in series, shunted by the electrode capacitance C_0; it is
inductive only in the narrow band between series resonance f_s = 1/(2π√(L_m C_m)) and parallel resonance f_p ≈ f_s(1 + C_m/(2C_0));
Q = 2πf_s·L_m/R_m is typically 10^4-10^5 [S].
*Assumptions.* Butterworth-Van Dyke model [S: Vittoz, *Low-Power Crystal and MEMS Oscillators*, 2010; crystal-maker application
notes]; C_0 ≤ 0.8 pF and ESR ≤ 100 Ω for the DAC's crystal (F.010301-3) [V].
*Consequence.* In a Pierce circuit the crystal runs in that inductive band against a load C_L (the series combination of the two load
capacitors plus strays); the frequency is pulled by Δf/f ≈ C_m/(2(C_0 + C_L)) [S]: a wrong C_L is a fixed ppm error, not jitter.
This is why data sheets specify C_L (5-8 pF for Y2).
*Breaks if* the crystal is driven on an overtone or a spurious mode (not the case for fundamental-mode 24 MHz parts) [S].

### 3.2 Start-up: why milliseconds
*Statement.* Oscillation starts from noise iff the amplifier presents a negative resistance |R_neg| > R_m (ESR); the amplitude
envelope then grows as e^(t/τ_s) with τ_s = 2L_m/(|R_neg| − R_m) = 2Q/(ω_s·(|R_neg|/R_m − 1)); start-up time ≈ τ_s·ln(A_ss/A_noise)
≈ 10-20 τ_s.
*Assumptions.* § 3.1 model [S]; a negative-resistance margin |R_neg|/R_m of ~3-5 (the usual design rule) [S]; Q 10^4-10^5 [S, U
for Y1/Y2].
*Derivation* [D]: at 24 MHz (ω ≈ 1.5 × 10^8 s⁻¹), 2Q/ω = 0.13-1.3 ms; with a margin |R_neg|/R_m − 1 = 2-4, τ_s ≈ 33-670 µs;
× 10-20 → **≈ 0.5-10 ms**, typically a few ms. The PMU's default wait (F.010301-4) is 1 ms only on a 24 MHz PMU clock: enough for
a fast crystal, tight for a slow one; the DAC guarantees ≤ 6.5 ms (F.010301-3).
*What would break it.* A crystal with high ESR (aged, cracked, a bad joint) or an amplifier with too little gain (too low bias):
|R_neg| ≤ R_m → no start at all (XTAL_ERROR, F.010301-7). Cold raises ESR somewhat [S].

### 3.3 Bias, amplitude and drive level
*Statement.* The amplifier's bias current sets the oscillation amplitude and so the drive level P = I_rms²·R_m dissipated in the
quartz; more bias = faster start and larger margin, but more drive.
*Assumptions.* § 3.1 [S]; F.010301-3, -5 [V].
*Consequences* [D/S]: over-biasing a crystal raises its drive level: the frequency shifts slightly with drive level, ageing speeds
up, and above the crystal's rated maximum the quartz can be damaged over time [S]. The DAC data sheet states only a floor (the
crystal must tolerate ≥ 200 µW). Without Y2's data sheet the risk of 0x02 is [U]; 0x02 is the listed value for NDK NX2016SA
(F.010301-5) and is field-proven on this board. The DAC driver's documentation called stock's 0x02 a mismatch against 0x06; the
table shows 0x06 only for one other maker, so 0x02 is right **if** Y2 is an NX2016SA-class part (a fact-level correction, R1.05.01).
*Breaks if* Y2 is identified as a part with a lower listed bias (T.01.303-C).

### 3.4 A clock source must never vanish under a running digital block
*Statement.* A synchronous block whose clock stops while its state machine is mid-operation can be left in a state from which only a
reset recovers (F.010301-6); switching between two unrelated clocks mid-stream produces a phase/frequency step the data path sees as
artifacts.
*Assumptions.* F.010301-6, -9 [V].
*Consequence (the DAC).* PDN_XTAL = 1 while MCLK_SRC_SEL selects the crystal hangs the DAC: the order is switch to the RCO first,
wait ≥ 150 µs, then stop the crystal. At power-up the reverse: start the crystal, wait for XTAL_READY (timeout; XTAL_ERROR = fault),
switch, wait 150 µs. A wrong order leaves the DAC unresponsive until GPIO2_2 cycles its supply/reset (home A3.01.05 clocking and
rates).

### 3.5 Read the ready flag instead of waiting a fixed time
*Statement.* A fixed wait must cover the slowest crystal at the worst corner and still gives no fault detection; a ready flag with a
timeout is both faster on average and diagnostic.
*Assumptions.* F.010301-7 [V/M].
*Derivation.* Stock waits 80 ms; the guarantee is ≤ 6.5 ms and a test image saw ready at the first poll: reading XTAL_READY with a
10 ms timeout saves ~75 ms on every DAC power-up and turns a dead crystal (which otherwise looks like a silent DAC) into a reported
fault.

### 3.6 Two unrelated crystals in one audio path
*Statement.* If a converter re-timed samples into its own crystal's domain at a fixed ratio, two crystals differing by Δ = t1 + t2
would slip one sample every 1/(Δ·fs) seconds.
*Assumptions.* F.010301-8, -12 [V/M].
*Derivation* [D]: Δ = 40 ppm at 48 kHz → every **0.52 s**. No ASP error (EARLY/LATE/NOLRCK) appeared over several minutes at every
rate [M REC:M7b], and the 44.1 kHz family has a non-integer MCLK_INT/fs ratio (24.576 MHz / 44.1 kHz = 557.3) yet plays, so the DAC
must track LRCK rather than run a fixed ratio [D]. Whether the analog conversion clock is effectively the SoC's audio PLL (via LRCK
tracking) or Y2 is [U] (T.03.114-W); its jitter consequence is A1.03.04 jitter and phase noise. The MCLK_INT mismatch (F.010301-8):
the DAC is told 22.5792 MHz while it runs at 24.576 MHz (+8.84 %); which internal function uses the nominal value (rate detection,
filter coefficients, CLKOUT dividers, headphone impedance measurement) is [U]; stock's measured-good value stays until T.03.108-W
decides.

### 3.7 Accuracy that follows from Y1
*Derivation* [D], Y1 assumed ±30 ppm:

| Function | Requirement | With Y1 at ±30 ppm | Mark of the requirement |
|---|---|---|---|
| UART 115200 from 24 MHz | ±2-3 % total for 8N1 | divisor 24e6/(16 × 115200) = 13.02 → 13 → 115,384.6 baud = **+0.16 %** | [S] UART practice |
| USB high speed | ±500 ppm | ±30 ppm: fine | [V] USB 2.0 § 7.1.11 |
| I2S rates | inaudible below ~0.1 % pitch | ±30 ppm = 0.05 cents | [S] |
| Timer / scheduler | relative only | ±2.6 s/day | — |
| Panel scan vs our timer | panel RC oscillator 10 MHz ±5 % | pacing must track the panel (59.95 Hz measured), not assume 60 Hz | [V prelim] JD9853; [M REC:M4N] |

*Assumptions.* Y1's tolerance [S, U for the part].

### 3.8 The RTC crystal
*Derivation* [D]: 20 ppm = **1.73 s/day = 52 s/month**; at 0 °C the parabola adds −0.034 × 25² ≈ **−21 ppm**. The RTC has no trim
register (F.010301-10), so drift can only be corrected by setting the time; the SoC crystal cannot calibrate it usefully (both are
±tens of ppm); a host connection (time from the install tool) can. CLKOUT on after power-up costs 0.3 µA: off if nothing uses it
(register 0Dh = 0). VL set → time invalid (home A3.15.02 vl flag and trust).
*Assumptions.* F.010301-10 [S rel], F.010301-11 [S].

Harmonics of these crystals in the Bluetooth band (24 MHz × 101-103, 24.576 MHz × 98-100) are derived in A1.05.03 emc and
coexistence.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010301-1 | A crystal's readiness is known only from its ready flag: a wait must cover the worst start-up (≤ 6.5 ms guaranteed for the DAC) and a timeout is a fault; a fixed wait gives no fault detection. The timeout value: A3.01.04 power sequences. | § 3.2, § 3.5 | RAM 0 · code ≈ 20-40 B (poll with timeout) [D] · cycles: one I2C read per poll (the DAC's bus) · battery 0 | ~75 ms per DAC power-up; a dead crystal seen as a silent DAC | SETTLED (forced by F.010301-3, -7) |
| R.010301-2 | A clock source may not be removed from a running synchronous block: switch to a safe source first, wait the documented settle time (≥ 150 µs for the DAC), then stop the old one. The sequence: A3.01.05 clocking and rates. | § 3.4; F.010301-6 | RAM 0 · code ≈ 10-20 B [D] · cycles: a 150 µs wait per switch · battery 0 | DAC non-responsive until a supply/reset cycle | SETTLED (forced by F.010301-6) |
| R.010301-3 | Crystal drive is set by the bias value; only a value listed for the identified crystal (or the field-proven one) is safe from over-drive. The setting: A3.01.05. | § 3.3; F.010301-5 | RAM 0 · code 0 (one register value) · cycles 0 · battery ≈ 15 µA of DAC crystal bias while the DAC runs (0x02) [V] | accelerated ageing or a slow/no start | WORKING (T.01.303-C) |
| R.010301-4 | RTC time is valid only while its oscillator flag is clean, and drifts ±tens of ppm (≈ 1 min/month). The trust rule: A3.15.02 vl flag and trust, C3.03.06 wall clock. | § 3.8 | RAM 0 · code ≈ 10-20 B (flag check) · cycles: one I2C read at boot · battery 0 | wrong time shown after an empty battery or over months | SETTLED (forced by F.010301-10, -11) |

Rules that apply this law (home elsewhere): the DAC clock order and ready wait (A3.01.05 clocking and rates, A3.01.04 power
sequences); RTC trust and host time (A3.15.02 vl flag and trust, C3.03.06 wall clock); display pacing from the measured period
(A3.07.06 refresh and scan).

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010301-1 | Y2 does not start (cracked crystal, solder) | XTAL_ERROR; DAC cannot play; control port still works on RCO → report "DAC clock fault", keep the amp off | T.03.113-W |
| E.010301-2 | DAC crystal stopped with MCLK_SRC_SEL on it | DAC non-responsive (NAK) until reset/POR → cycle GPIO2_2 low ≥ 1 ms, re-init | None: data-sheet statement |
| E.010301-3 | RTC oscillator stopped (VL set) | time frozen or invalid → treat as unset; show no time rather than a wrong one | None: covered by A3.15.02 |
| E.010301-4 | Temperature extremes | crystals shift tens of ppm (irrelevant except the RTC); RC oscillators shift by % (pace the display from the measured period) | T.03.229-W |
| E.010301-5 | SoC oscillator restarted from the PMU low-power mode | the PMU waits 24,000 PMU-clock cycles by default (1 ms only on 24 MHz); a slow crystal at the cold corner may need more: never shorten OSC_CNT | None: no low-power mode in use |
| E.010301-6 | 44.1 kHz family played with MCLK_INT declared as 22.5792 MHz on a 24.576 MHz crystal | plays without ASP errors [M]; keep until T.03.108-W | T.03.108-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010301-1 | Read XTAL_READY instead of waiting 80 ms | ~75 ms per DAC power-up (resume latency) | RAM 0 · code ≈ 20-40 B · cycles: a few I2C reads · battery 0 | A3.01.04 power sequences; C7.06.04 analog hold | WORKING |
| O.010301-2 | DAC crystal off while the DAC is unused (part of the DAC power-down) | crystal amplifier bias (15 µA class at 0x02) + DAC digital clocking | RAM 0 · code 0 (in the power-down sequence) · cycles: the order of R.010301-2 (≥ 150 µs) · battery 0 | C7.06.04 analog hold | WORKING |
| O.010301-3 | RTC CLKOUT off (0Dh = 0) | 0.3 µA in the off state (≈ 1 % of the off drain) | RAM 0 · code ≈ 8 B · cycles: one I2C write · battery 0 | C3.03.06 wall clock | PENDING CLKOUT routing [U] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010301-1 | DAC control state | crystal stopped under MCLK_SRC_SEL = crystal | I2C NAK | supply/reset cycle (GPIO2_2) | R.010301-2 |
| C.010301-2 | the quartz itself (slow) | sustained over-drive from a too-high bias | none in software (frequency drift over years) | none | R.010301-3 |
| C.010301-3 | wall-clock time and file dates | RTC oscillator stopped or drifted | VL flag; comparison with host time | set from a host | R.010301-4 |

## 8. Protection and security

- Clock glitching by an attacker needs access to Y1's pads; no on-chip clock monitor exists [V absence, RKNanoD TRM V1.0] (C11.01.06 fault injection; **hardware** (no software can fix it)). Detection only; effects end at reset, damage written meanwhile persists.
- The DAC's clock-source registers sit on the DAC's I2C bus, owned by the kernel's audio driver (a wrong order from a stray write
  silences the DAC until a supply cycle: availability, not safety). Detection is the I2C NAK.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Y2's maker and size (bias choice) | **T.01.303-C**: macro photo of Y2's marking and outline | NX2016SA-class (2.0 × 1.6 mm, NDK) → 0x02 is the listed value | another maker → listed bias 0x04 / 0x06 | R.010301-3; the fact-level correction (R1.05.01) |
| DAC crystal start time | **T.03.113-W** | XTAL_READY within ≤ 6.5 ms | later or XTAL_ERROR | R.010301-1 timeout |
| MCLK_INT declared vs real | **T.03.108-W** | CLKOUT = 12.288 MHz; both settings play | 11.2896 MHz (the part is 22.5792) | § 3.6 |
| Does the analog pitch follow LRCK or Y2? | **T.03.114-W** | 1006.8 Hz at the stock 176.4 kHz entry: follows LRCK | 1000 Hz: resamples to its crystal | § 3.6; A1.03.04 |
| RTC drift on this board | **T.01.307-D**: set the RTC from the host, read it against host time after 7 days of normal use | within ±20 ppm (≤ 12 s/week) | > ±50 ppm: a crystal/load problem; correct from the host more often | R.010301-4 |
| PMU wait on the slow clock | None: the low-power mode is not used; derive from the chosen divider if it ever is (A2.05.03) | — | — | E.010301-5 |

## 10. Cross-links

- **Up:** [A3.00.07 Clocks and crystals](../../board/00-board/07-clocks-and-crystals.md) — the five crystals and
  their nets; [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../../chip/05-pmu/03-sleep-flow.md) — the PMU's oscillator and lock counters and their clock.
- **Down:** [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md) — the DAC's source
  order, MCLK_INT and bias; [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — where the
  XTAL_READY wait sits in the power-up; [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../../board/15-at85163s-rtc/02-vl-flag-and-trust.md)
  — when RTC time may be used; C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time — kernel time
  of day and host correction; C7.06.02 Rate switching: the sequence and its floor — the
  waits a rate change must respect; C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the
  DAC (and its crystal) powers down.
- **Sideways:** [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](02-plls.md) — the PLLs fed by Y1; [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](04-jitter-and-phase-noise.md)
  — what the audio clocks' jitter does to the DAC; [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](05-rc-and-ring-oscillators.md) — the panel's
  and the DAC's RC oscillators; [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../05-esd-latchup-emc/03-emc-and-coexistence.md) — crystal harmonics
  in the Bluetooth band; R1.05.01 Fact-level corrections
  — the crystal-bias correction.

## 11. Sources

- CS43198 data sheet DS1156F2 § 4.5.1, t3-13, t3-14, t3-20, t4-3, t5-1; RKNanoD TRM V1.0 § 5.4 and ch. 5 registers; RKNanoD
  datasheet V1.8 t2-2, t2-8, t3-2 (preliminary); NXP PCF8563 Rev 11.1 (relative of the AT85163S); JD9853 Preliminary V1.01 § 8.4;
  USB 2.0 specification § 7.1.11.
- [S] E. Vittoz, *Low-Power Crystal and MEMS Oscillators* (Springer, 2010); crystal-maker application notes (drive level, pulling).
- Device records REC:M7b (2026-11-30), REC:M4N (2026-11-25); munix@8e4d7b4: drivers/cs43198/cs43198.c:74-110.
