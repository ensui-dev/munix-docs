# A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)

> A1.03.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What do oscillators without a crystal (RC oscillators, CMOS ring oscillators) guarantee, and what can the kernel use
them for on the AP30?
**Answer.** An RC oscillator's frequency is set by an on-chip resistor, capacitor and comparator thresholds, so it spreads by percent
across parts and drifts with temperature and supply; a ring oscillator's frequency is set by gate delays, so it tracks process,
voltage and temperature. Two matter here. (1) The **JD9853 panel controller** scans its own GRAM from a 10 MHz RC oscillator, **±5 %
at 25 °C**: measured 16.68 ms per frame (59.95 Hz) on one unit, drifting ≤ 0.01 ms per period, so its phase walks through a whole
frame relative to any timer of ours in ~28 s; with no TE and no RD wired, every display synchronisation is open-loop and must use the
**measured** period. (2) The SoC's **PVTM** ring oscillator with a counter gives a number that moves with the chip's speed corner,
supply and die temperature: usable as a **relative** indicator (a boot fingerprint; a temperature drift after calibration) and as a
**weak entropy source** (credit 0.5 bit per 5 ms sample until measured), never as a control input or an absolute thermometer.
**Status:** physics SETTLED (forced by F.010305-5, -10, -12); panel facts [V prelim]/[M]; PVTM frequency, jitter and temperature
coefficient [U] (T.01.304-W, T.01.305-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010305-1 | JD9853 internal oscillator: 10 MHz RC, ±5 % at 25 °C; its figure across temperature is not given (home: A3.07.06 refresh and scan). | [V prelim] + [U over temperature] | JD9853 Preliminary V1.01 § 8.4 |
| F.010305-2 | Refresh measured against our 24 MHz crystal: 16.68 ± 0.01 ms (59.95 Hz), one sawtooth, scan along native rows from row 0 (screen right) to the left; drift ≤ 0.01 ms per period (6 × 10⁻⁴) over 29 s; from 5,500 located scan fronts in 29 s of 240 fps video. | [M REC:M4N 2026-11-25, one unit, room temperature] | REC:M4N |
| F.010305-3 | Frame-rate register page 0 `C4` byte 1: 00 = 60 Hz, 04 = 53 Hz, 08 = 42 Hz; byte 3 0x94 = 296 lines (vendor registers marked "TBD" in the JD data sheet) (home: A3.07.06 refresh and scan). | [S] | a related RKNanoD firmware's panel header comment; JD9853 Preliminary V1.01 (register marked TBD) |
| F.010305-4 | The panel's bus is write-only on this board: no RD and no TE reach a SoC pin, so the scan line (45h) and state registers cannot be read: panel state is believed, never known. | [V] + [AP30 board] | RKNanoD TRM V1.0 ch. 15 t15-1 p. 286; A3.00.04 pin table |
| F.010305-5 | An RC oscillator's frequency moves with temperature and supply (resistor and capacitor temperature coefficients, threshold voltages). | [S] | general RC-oscillator behaviour (e.g. Sedra & Smith, *Microelectronic Circuits*, relaxation oscillators) |
| F.010305-6 | CS43198 on-chip RC oscillator (RCO): runs the control port and headphone detect when no crystal runs; default MCLK_INT source after POR/reset (A1.03.01 crystal oscillators). | [V] | CS43198 DS1156F2 § 4.5.1 |
| F.010305-7 | PVTM ("speed monitor"): a ring oscillator whose frequency is counted against a reference; it moves with process, voltage and temperature. Registers: GRF_PVTM_CON0 (0x060: 10:4 `pvtm_div_con`, 1 `pvtm_func_osc_en`, 0 `pvtm_func_start`; start = write 0, wait 1 µs, write 1, wait 1 µs), CON1 (0x064: 31:0 `pvtm_func_cal_cnt`, the window, no write mask), CON2 (0x068: 24 MHz divider for the PMU low clock), STATUS0 (0x06C: bit 0 `pvtm_func_freq_done`), STATUS1 (0x070: 31:0 `pvtm_func_freq_cnt`). The ring is in pd_core (home: A2.05.06 pvtm). | [V] | RKNanoD TRM V1.0 ch. 4 pp. 81-82 |
| F.010305-8 | f_ring = freq_cnt × f_ref / cal_cnt, assuming the counter counts ring edges during `cal_cnt` cycles of a 24 MHz reference (the reference is not named in the TRM); with cal_cnt = 24,000 (1 ms) the resolution is 1 count per kHz of ring frequency. | [D] + [U reference] | § 3.3; test T.01.305-W |
| F.010305-9 | The PVTM can also clock the PMU in the chip's low-power mode (CLOCK_LF: 24 MHz divider or PVTM; PMU_SOFT_CON low_clk_sel); then the PMU counters (OSC_CNT etc., 24,000 cycles) last 24,000 ring-derived periods [D]. PVTM power is not given [U]. | [V] + [D] + [U] | RKNanoD TRM V1.0 t5-2, ch. 5 registers |
| F.010305-10 | A CMOS ring oscillator slows as temperature rises and speeds up with supply voltage; with a regulated core supply its count tracks die temperature; absolute calibration is impossible without a reference; a relative reading (now vs a cool boot) is possible. | [S] + [D] | standard device physics (Rabaey 2nd ed. ch. 5); § 3.3 |
| F.010305-11 | No temperature sensor on the SoC or the board that software can read; the NTC goes to the charger only (home: A1.08.05 heat). | [V absence] | RKNanoD TRM V1.0; A3.00.13 thermal |
| F.010305-12 | RO-TRNG analysis: for white period jitter with relative deviation κ = σ_T/T, the timing error after N periods has standard deviation κ·T·√N (random walk); the count C ≈ f_ro·T_w varies with σ_C ≈ κ·√C. κ is typically of order 10⁻³ for small CMOS rings [S]; for this ring [U]. | [S] + [U] | M. Baudet, D. Lubicz, J. Micolod, A. Tassiaux, J. Cryptology 24(2), 2011 |
| F.010305-13 | Min-entropy H_min = −log₂ max_x P(x); NIST SP 800-90B health tests: Repetition Count Test (cutoff 1 + ⌈20/H⌉ for false-alarm 2⁻²⁰) and Adaptive Proportion Test (window 512) (home: A1.09.06 entropy). | [S] | NIST SP 800-90B §§ 2, 4.4 |

## 3. Derivation

### 3.1 Why an RC oscillator spreads by percent
*Statement.* f_RC = 1/(k·R·C) with k set by comparator thresholds; every factor has a process spread and a temperature/supply
coefficient, so the frequency is known only to a few percent and moves with conditions.
*Assumptions.* F.010305-5 [S]; F.010305-1 (±5 % at 25 °C) [V prelim].
*Derivation for the panel* [D]: if the ±5 % spread applies to the period, T_frame ∈ [16.68 × 0.95, 16.68 × 1.05] = **[15.85, 17.51]
ms** per unit; the temperature coefficient adds an unknown further spread [U] (T.03.229-W).
*Breaks if* the controller trims its oscillator per unit (not documented); then the spread across units is smaller, the temperature
drift unchanged.

### 3.2 Phase walk between two free-running clocks
*Statement.* Two clocks of periods T and T + dT drift through a full period relative to each other in T²/dT.
*Assumptions.* Both periods constant over the interval [D].
*Proof.* After n periods the offset is n·dT; a full period T is reached when n = T/dT, i.e. after time n·T = T²/dT. ∎
*Instance* [D]: 16.68²/0.01 ms ≈ **27.8 s** at the measured drift. No fixed phase between the panel's scan and any timer of ours can be
held without feedback; with no TE/RD (F.010305-4) there is none, so display pacing is open-loop from a measured period and must
tolerate the phase walking (tear-free theorem: C8.01.09 tear free theorem; scan facts: A3.07.06 refresh and scan).
*What would break it.* A TE line reaching a SoC pin (T.03.222-B): then pacing can close the loop.

### 3.3 Ring oscillator: a delay line that measures its own corner
*Statement.* An N-stage (odd N) inverter ring oscillates at f = 1/(2N·t_d); t_d depends on process, VDD and temperature exactly as the
critical paths do (A1.01.08 pvt corners § 3.1), so f_ring is a proxy for the chip's speed corner.
*Assumptions.* F.010305-7, -10 [V/S]; the core supply regulated by the board (fixed VDD, A1.01.03 fixed vdd no dvfs).
*Consequences* [D]: (a) at boot, the count is a **fingerprint** of slow/fast silicon and of supply sag at low battery (diagnosis in
rare-fault reports, ~1 ms once); (b) with the core supply regulated, count drift over time tracks die temperature (F.010305-10):
relative only, after calibration (T.01.304-W); (c) it is never a control input: no voltage can be adjusted (A1.01.03 F.010103-2), and
the absolute relation to temperature is unknown.
*Breaks if* the core rail is not regulated tightly (then the count mixes supply and temperature; T.01.811-C finds the topology).

### 3.4 Ring-oscillator jitter as entropy
*Statement.* Over a counting window the count's random part grows as κ·√C; min-entropy per sample ≈ log₂(σ_C·√(2π)) for a Gaussian
with σ ≥ 1 rounded to integers.
*Assumptions.* F.010305-12 (white jitter, κ ≈ 10⁻³ [U]); f_ro unknown [U].
*Derivation* [D]: C = 10⁶ (5 ms at a 200 MHz ring) → σ_C ≈ 1 → H_min ≈ 1.3 bits; C = 10⁷ → σ_C ≈ 3.2 → H_min ≈ 3.0 bits. Slow drift
with temperature and supply is not entropy: only the **difference of consecutive counts** is. Supply noise from periodic digital
activity can pull the ring (injection locking), making counts more regular; an attacker would need physical access to the supply
(attacker class K7). Credit until measured: **0.5 bit per 5 ms sample**; 256 credited bits → 512 samples → ~2.6 s, once per device.
Health tests on the differences (F.010305-13) discard a failing batch. The pool, conditioning and the other sources are in C11.04.02
entropy sources and C11.04.03 pool and health tests; the entropy mathematics in A1.09.06 entropy.
*Breaks if* the ring is locked to a periodic supply disturbance (counts constant or periodic: health tests fail, credit 0).

### 3.5 RC oscillators as fallback clocks
*Statement.* An RC oscillator is the clock of last resort inside a chip: always starts, no external part, poor accuracy.
*Assumptions.* F.010305-6, -9 [V].
*Instances.* The CS43198 RCO keeps the control port alive when no crystal runs, which is why a dead Y2 still answers on I2C
(XTAL_ERROR readable: A1.03.01 E.010301-1); the PVTM may clock the PMU in the low-power mode instead of the 24 MHz divider, which
changes the PMU counters' real duration by the ring's unknown frequency [U] (A1.01.05 F.010105-12).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010305-1 | Anything paced against an RC oscillator has a period known only to ±5 % per unit plus temperature drift, and its phase against our clocks walks a full period in ~28 s: pacing needs the measured period and cannot hold a phase without feedback. The pacing: C8.01.09 tear free theorem, A3.07.06 refresh and scan. | § 3.1, § 3.2; F.010305-1, -2 | RAM 4 B (the measured period) [D] · code ≈ 20-40 B [D] · cycles: one timestamp per flush · battery 0 | tearing and judder that wander every ~28 s; wrong timing on another unit (±5 %) or temperature | SETTLED (forced by F.010305-1, -4) |
| R.010305-2 | A ring-oscillator count has an unknown scale against temperature and supply: it can serve only as a relative indicator (boot fingerprint, temperature drift after calibration), never as a control input or an absolute temperature. Its use: C10.06.02 overheating. | § 3.3; F.010305-10, -11 | RAM ≈ 4-8 B (reference count) [D] · code ≈ 40-80 B [D] · cycles: a ~1 ms window per read (≈ 1.1 µs of register work) · battery: PVTM power while sampling [U] + T.01.305-W | decisions on a number with unknown scale | SETTLED (forced by F.010305-10, -11) |
| R.010305-3 | Ring-oscillator entropy is unmeasured (κ and f_ro [U]) and injection-lockable: only consecutive-count differences carry it, and only a conservative credit (0.5 bit per 5 ms sample until measured) with health tests is defensible, never as the only source. The pool: C11.04.02 entropy sources, C11.04.03 pool and health tests. | § 3.4; F.010305-12, -13 | RAM ≈ 1 KiB for a 512-sample health window [D] · code ≈ 200-400 B [D] · cycles: 512 samples × 5 ms ≈ 2.6 s once per device · battery: PVTM power for 2.6 s [U] | a key with far less entropy than assumed | SETTLED (forced by F.010305-12) for the law; credit WORKING |
| R.010305-4 | The PVTM's standing current is undocumented; only powering it while sampling bounds it. The register use: A2.05.06 pvtm. | F.010305-9 | RAM 0 · code ≈ 8 B (one enable/disable) · cycles: the 1 µs start sequence per sample · battery 0 | an unknown standing current | SETTLED (forced by F.010305-9) |

Rules that apply this law (home elsewhere): display pacing from the measured period (A3.07.06 refresh and scan, C8.01.09 tear free
theorem); PVTM as a relative heat indicator after calibration (C10.06.02 overheating); PVTM as one entropy source (C11.04.02 entropy
sources, C11.04.03 pool and health tests); PVTM register use (A2.05.06 pvtm).

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010305-1 | Panel oscillator at the edge of its spread (±5 %: 57-63 Hz scan) | pace from the measured period, not a constant | T.03.229-W |
| E.010305-2 | Cold or hot device | RC drifts by % (period re-measured periodically); LC response slows in the cold (ghosting, A1.07.04 lcd physics) | T.03.229-W |
| E.010305-3 | Frame rate changed with C4 (42 Hz for still screens) | pacing constant changes (≈ 23.8 ms, to be measured); flicker risk | T.03.223-W |
| E.010305-4 | PVTM ring not running or locked to supply noise | constant counts → credit 0; health tests fail → discard | T.01.305-W |
| E.010305-5 | PVTM read while charging + loud playback + full backlight | count drifts with temperature (expected a few %): use only as a relative indicator | T.01.304-W |
| E.010305-6 | PMU low clock taken from the PVTM in the sleep mode | wake counters last an unknown time (ring frequency [U]); the 24 MHz divider is the known choice | None: no low-power mode in use |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010305-1 | PVTM fingerprint at boot, logged with fault records | diagnoses slow chips / sagging supply in rare-fault reports | RAM 4 B in the record · code ≈ 40 B · cycles: ~1 ms once at boot · battery 0 | C10.08.01 breadcrumb record | WORKING |
| O.010305-2 | PVTM-based brightness throttle when the count shows the device hot while charging and playing loud (the largest kernel-controlled heat source after the charger) | lower case temperature → higher charger current (A1.08.03 charging) | RAM ≈ 8 B · code ≈ 80 B · cycles: one ~1 ms window every 10 s · battery: PVTM power 0.01 % of the time [U] | C10.06.02 overheating | PENDING T.01.304-W |
| O.010305-3 | Re-measure the panel period every N minutes from frame-flush timestamps | pacing stays phase-correct under temperature drift | RAM 8 B · code ≈ 40 B · cycles: a few per flush · battery 0 | C8.01.09 tear free theorem | WORKING |

## 7. Corruption modes

None that damages state: an RC oscillator's drift only mistimes open-loop synchronisation (tearing, visible, self-healing), and a ring
oscillator is read-only. The related hazard of a mis-set PMU low clock (counters stretched to seconds) is a register hazard of GRF/PMU
(A2.05.03 sleep flow, A2.06.01 registers).

## 8. Protection and security

- **Entropy manipulation (attacker class K7).** An attacker with supply access can pull the ring by injection (more regular counts);
  health tests detect the gross case; the credit is conservative; the installer's CSPRNG is the preferred source (C11.04.02 entropy
  sources). Weakest path: a subtle lock that passes the health tests lowers the real entropy silently; persistent only in keys made
  during it.
- PVTM registers are GRF registers: kernel-only (a stray write to PVTM_CON2 can stretch the PMU's wake counters to seconds,
  A2.06.01 registers).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is PVTM a usable thermometer? | **T.01.304-W**: PVTM count every 10 s from a cold start through 30 min of charging + loud playback + full backlight | a monotonic drift of a few % in the count | no change above noise: PVTM useless as a thermometer | R.010305-2; O.010305-2 |
| PVTM frequency, stability and entropy | **T.01.305-W**: read-only image collects 10⁶ consecutive count differences at three window lengths; `pvtm_func_freq_cnt` for cal_cnt = 24,000; host runs NIST SP 800-90B `ea_non_iid` | tens to hundreds of MHz; counts vary by a few LSBs; ≥ 0.5 bit per 5 ms sample | constant count (ring not running or locked): credit 0 | R.010305-3 credit; F.010305-8 |
| Panel period against temperature | **T.03.229-W**: 240 fps video of the scan after 30 min in a fridge and after 30 min warm in a pocket, same method as REC:M4N | period within ±2 % of 16.68 ms | > ±5 %: re-measure the period periodically (O.010305-3) | R.010305-1 |
| Does C4 set the frame rate? | **T.03.223-W** (home A3.07.06 refresh and scan) | 16.7 / 18.9 / 23.8 ms ± 5 % | unchanged | E.010305-3 |
| Is a TE line reachable? | **T.03.222-B** | no TE at any SoC pin (as drawn) | TE routed | § 3.2 (closed-loop pacing) |

## 10. Cross-links

- **Up:** [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../../chip/05-pmu/06-pvtm.md) — the PVTM registers and start sequence; [A3.07.06 JD9853 panel: refresh and scan](../../board/07-jd9853-panel/06-refresh-and-scan.md)
  — the panel's scan direction, period and frame-rate register; [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) —
  how process, voltage and temperature move gate delays.
- **Down:** C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f —
  open-loop pacing against the measured period; C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits
  — the PVTM among the entropy sources; C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs
  — conditioning and health tests; C10.06.02 Heat: no sensor, indirect signs, margins — heat
  handling without a thermometer.
- **Sideways:** [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](01-crystal-oscillators.md) — the crystals these oscillators are compared with, and the
  DAC's RCO; [A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](../09-mathematics/06-entropy.md) — min-entropy and the health-test cutoffs; [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../08-energy-storage-and-heat/05-heat.md)
  — the heat sources and the missing sensor; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../07-electromechanics-and-perception/04-lcd-physics.md) — LC
  response slowing in the cold.

## 11. Sources

- JD9853 Preliminary V1.01 § 8.4; RKNanoD TRM V1.0 ch. 4 pp. 81-82 (GRF_PVTM_*), ch. 15 t15-1, t5-2 and ch. 5 registers; CS43198
  DS1156F2 § 4.5.1.
- [S] M. Baudet, D. Lubicz, J. Micolod, A. Tassiaux, "On the security of oscillator-based random number generators", J. Cryptology
  24(2), 2011; NIST SP 800-90B; Rabaey 2nd ed. ch. 5; Sedra & Smith, *Microelectronic Circuits* (relaxation oscillators).
- Device record REC:M4N (2026-11-25); munix@8e4d7b4: services/display/disp.c:21.
