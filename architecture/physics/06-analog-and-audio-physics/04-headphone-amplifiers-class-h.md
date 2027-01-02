# A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it

> A1.06.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a Class H output stage save power, what supply conditions does it need, and what does the amplifier after the DAC cost and protect
(or not)?
**Answer.** A linear output stage dissipates (V_rail − V_out)·I; Class H switches the rail with the signal so small signals run from a low rail. In the CS43198
the output runs from ± VCP (≈ ± 1.8 V) below ≈ −11 dBFS and from ± VP_LDO (± 3.0 V with HV_EN = 1) above, switching up in ≈ 20 µs and down after 5.5 s; the
2.0 Vrms full scale (2.83 V peak) needs the ± 3.0 V rail, which needs **VP ≥ 3.3 V** with HV_EN = 1, i.e. a loaded battery ≥ ≈ 3.45 V if VP sits on VSYS.
Quiescent DAC playback costs 26 mW (6.6-13.8 % of the 105-122 mA playback current, by regulator topology). The CS43198 drives only ≥ 600 Ω, so an op-amp
stage follows: the RT6863 is, per a relative's sheet, a **dual bipolar-input op-amp** with **no pop suppression, no turn-on time and no gain pin** stated,
so pop protection must come from sequencing and the mute line. Vendor output figures imply 1.40 Vrms single-ended / 2.09 Vrms balanced at 32 Ω, limited by
something other than the DAC level.
**Status:** Class H and DAC facts [V]; RT6863 [S rel] (C-25); balanced topology open (C-26).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010604-1 | CS43198 Class H: below −11 dBFS the output runs from ± VCP (≈ ± 1.8 V), above from ± VP_LDO (± 3.0 V with HV_EN = 1); up-switch ≈ 20 µs, down-switch after a 5.5 s hysteresis; brief clipping on a fast up-transient is "inaudible in listening tests"; ADPT_PWR / HV_EN in 0x0B0000; stock adaptive mode 0x1E. (home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) | [V] / [V stock V1.8.3 code] | CS43198 DS1156F2 §§ 4.3, 4.3.2; stock firmware |
| F.010604-2 | With HV_EN = 1, VP must be ≥ 3.3 V. | [V] | CS43198 DS1156F2 § 4.3 |
| F.010604-3 | DAC load ≥ 600 Ω, ≤ 1 nF; an external op-amp stage is required for headphone loads; output current limiter 120 mA typ / 160 mA max. | [V] | CS43198 DS1156F2 t3-4, t3-16, § 5.4 |
| F.010604-4 | DAC quiescent playback: VA 7.8 mA + VCP 3.8 mA + VD 2.8 mA at 1.8 V + VP 28 µA = **26.1 mW**, stated at VA = VCP = VD = VL = 1.8 V, VP = 3.6 V, 44.1 kHz, no signal, 600 Ω / 1 nF load, TA = +25 °C; standby with HP detect 0.58 mW; "off" (VA = VD = VL = VCP = 0 V, VP = 3.6 V, RESET low): 6 µA on VP. PSRR 75 dB (VA), 80 dB (VCP), 100 dB (VP) at 1 kHz. | [V] | CS43198 DS1156F2 t3-15, t3-17 |
| F.010604-5 | RT6863 (our "6863D", 10-pin DFN): per the second-source SRT6863 sheet: supply ± 2.5 to ± 17 V; 4.2 mA per amplifier = 8.4 mA per chip unloaded; enable on ≥ 1.6 V, off ≤ 0.6 V; no turn-on time, no shutdown current, no pop suppression, no gain pin stated (external resistors set the gain); Richtek's own sheet is not public. No inductor nearby (linear). (home: [A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md), C-25) | [S rel: SRT6863] / [M photo] | SRT6863 datasheet pp. 1-3; board photographs |
| F.010604-6 | Vendor output specification: single-ended 61 mW + 61 mW at 32 Ω (headphones of 8-100 Ω supported; the load is named in the maker's specification text), THD+N 0.0008 %, DR 122 dB; balanced 137 mW + 137 mW at 32 Ω, DR 130 dB. Both jacks are live at once with the same signal. | [V vendor specification] / [M REC:M7b] | vendor product specification; REC:M7b |
| F.010604-7 | The amplifier's rails on the AP30 are unknown; stock waits 8 ms after the amplifier enable at music start. | [U] / [V stock code] | stock firmware |
| F.010604-8 | Playback current ≈ 105-122 mA single-ended (battery side). | [D] | [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../08-energy-storage-and-heat/02-capacity-math.md) § 3.3 |

## 3. Derivation

### 3.1 Why Class H saves power
A linear stage delivering V_out with current I from rails ± V_rail dissipates ≈ (V_rail − |V_out|)·I; music's RMS level is mostly far below peak, so most of
the time the stage burns the rail headroom. Switching to a lower rail when the signal is small (below −11 dBFS here) cuts that dissipation roughly in
proportion to V_low/V_high (1.8/3.0 = 0.6) [S; D]. The cost is a switching transient and a hysteresis (5.5 s down) against chattering; the datasheet
reports the up-transient's clipping as inaudible (F.010604-1).

### 3.2 The VP condition and the battery
2.0 Vrms full scale = 2.83 V peak needs the ± 3.0 V rail (F.010604-1); HV_EN = 1 needs VP ≥ 3.3 V (F.010604-2). If VP sits on VSYS ≈ V_bat, the loaded cell
must stay ≥ 3.3 V + the path drop: the 3.45 V loaded cut-off leaves ≈ 140 mV ([A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) § 3.3) [D]. Below it the VP_LDO drops out and peaks clip [D].
Hence HV_EN = 1 is safe only while V_bat,loaded ≥ 3.45 V; below, the only clip-free setting is HV_EN = 0 (1.41 V full scale), changed at a pause (C-12).

### 3.3 PSRR decides which rail's noise matters
VP noise is attenuated 100 dB, the 1.8 V rails' only 75-80 dB: the 1.8 V regulator's quality matters more than the battery's [D from F.010604-4].

### 3.4 The DAC's power state is a large lever
26.1 mW quiescent (at the conditions of F.010604-4): 14.5 mA at the battery if the 1.8 V rails come from an LDO on VSYS, ≈ 8 mA through a buck at 85 % and
3.8 V: **6.6-13.8 % of the 105-122 mA playback current** (8 / 122 to 14.5 / 105) [D]. So the DAC's power state is one of the largest levers after the screen;
a long-pause power-down saves 8-14.5 mA at ≈ 35-195 ms of resume latency (≈ 35 ms without the analog switch's ramp, up to ≈ 195 ms with its relative's 160 ms mute-to-on ramp). The "off" figure (6 µA on VP) applies only if the 1.8 V supplies are really
removed (whether GPIO2_2 does that is [U], [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)).

### 3.5 The op-amp stage
The DAC cannot drive headphones (≥ 600 Ω, F.010604-3), so an op-amp stage follows; as an op-amp (F.010604-5) it has no internal pop suppression: its output
follows its bias as its supply and enable change, so every enable or disable must happen muted ([A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md) § 3.5). The order that keeps the DAC's own step
out of the amplifier is: mute, **amplifier off, then PDN_HP** (C-27 (a)); at start the reverse (DAC HP up and muted, then amplifier on). Idle: 8.4 mA per chip
× total rail voltage (example only: 84 mW at ± 5 V; rails unknown); turning it off on a long pause (GPIO1_4 = 0) may save more than the DAC step [S rel, D].
Never while Bluetooth plays: the module's signal is tapped on the amplifier side (C-28: the amplifier stays on during Bluetooth).

### 3.6 What the vendor figures say about the output
Single-ended: V = √(P·R) = √(0.061 × 32) = **1.40 Vrms** at 32 Ω; balanced: √(0.137 × 32) = **2.09 Vrms**. A true bridge of two single-ended outputs would
double the voltage (2.80 Vrms ⇒ 245 mW); 137 mW is 2.25× the single-ended power, not 4×. *If* the balanced output is a driven bridge (its − legs driven,
consistent with both jacks live), it is limited by something other than the DAC level (amplifier supply or current) [D, conditional: the topology is open,
C-26]. If it is a bridge, the 3.5 mm ground and the 4.4 mm L−/R− must never be joined by an adapter (that shorts the inverted outputs): a hardware fact, the
"output fault" edge case.

### 3.7 Gain staging
Going from OUT_FS 1.41 to 1.73 V gives +1.8 dB; whether the amplifier has room depends on its supply [U]; keeping 1.41 V and doing low gain digitally lowers
the noise floor at the jack and the Class H high-rail time for sensitive IEMs [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010604-1 | HV_EN = 1 needs VP ≥ 3.3 V: with VP on VSYS, peaks clip once the loaded cell falls below ≈ 3.45 V, and only HV_EN = 0 (1.41 V full scale, changed at a pause) stays clean below it. The rule and its threshold: C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20, C4.04.01 Battery cut-off and the write fence (C-12). | § 3.2 | RAM 0 · code ≈ 40 B [D] · cycles one I2C write at a pause · battery 0; −3 dB of maximum level near empty | clipped peaks near empty | WORKING (C-12) |
| R.010604-2 | The amplifier has no pop suppression (as far as known): every enable or disable must happen muted, in the order mute → amplifier off → PDN_HP (start: DAC up and muted → amplifier on); pop protection can never be assumed from the amplifier. The sequencing: [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md), C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.5 | RAM 0 · code ≈ 40 B · cycles: GPIO and I2C ordering · battery 0 | pops at every pause and start | WORKING (C-25, C-27, C-2) |
| R.010604-3 | The DAC's 26 mW and the amplifier's idle current are the largest audio levers: a long pause can power both down (mute, amplifier off, PDN_HP, PDN_DONE, later GPIO2_2), except that the amplifier must stay on while Bluetooth plays (C-28). The delay and policy: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.4-3.5 | RAM 4 B · code ≈ 60 B · cycles ≈ 10 I2C writes per pause · battery −8-14.5 mA (DAC) + the amplifier's idle [U] | 8-14.5 mA (DAC) + amplifier idle wasted | WORKING |
| R.010604-4 | Class H halves output-stage dissipation at normal levels only in adaptive mode: adaptive mode (stock 0x1E) should stay on. Register home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md). | § 3.1 | RAM 0 · code 0 · cycles 0 · battery gain only | more rail power at normal levels | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010604-1 | Battery near cut-off with high gain | VP_LDO dropout, clipping: R.010604-1 | — |
| E.010604-2 | Output short or overload (a shorted cable, a wrong adapter) | amplifier behaviour [U]; no current measurement; indirect: battery sag under music | — |
| E.010604-3 | A fast transient after ≥ 5.5 s of quiet (rail switched down) | ≈ 20 µs of possible clipping (the datasheet: inaudible) | — |
| E.010604-4 | Bluetooth playing during a long pause | the amplifier stays on (C-28) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010604-1 | DAC powered down on a long pause | 8-14.5 mA | RAM 0 · code ≈ 60 B · cycles ≈ 10 I2C writes · battery gain only; ≈ 35-195 ms resume | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier | WORKING |
| O.010604-2 | Amplifier off on pause (GPIO1_4 = 0), not during Bluetooth | up to 8.4 mA × rails [U] | RAM 0 · code ≈ 20 B · cycles one GPIO write · battery gain only; amplifier start time [U] | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier | PENDING T.01.610-B |
| O.010604-3 | Low gain (OUT_FS 1.41 V) for sensitive IEMs | a lower noise floor at the jack; less high-rail time | RAM 0 · code 0 · cycles 0 · battery small gain | C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20; [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010604-1 | output level (HV_EN / OUT_FS flipped) | I2C corruption / ESD | read-back at the next level change, unmute or silence (C-16) | rewrite while muted | the safety-register rule ([A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) |
| C.010604-2 | the amplifier (overload) | shorted outputs through an adapter | battery sag only | unplug | hardware; user documentation |

## 8. Protection and security

The gain registers (OUT_FS, HV_EN, +1 dB) raise the maximum level by up to ≈ 3 dB over low gain: they are written only at DAC initialisation from settings by
the kernel's DAC driver; programs cannot reach them ([A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md), C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Amplifier quiescent current and identity | **T.01.610-B**: battery current with GPIO1_4 0 vs 1, DAC off; then each pause step | a clear drop at the amplifier step, larger than the DAC step | < 1 mA for all (keep the simple pause) | O.010604-2, C-25 |
| Amplifier start-up time / turn-on pop | **T.03.120-W** (shared with [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md)) | no thump at 50-100 ms | a thump | the unmute delay |
| Balanced topology | board continuity of the 4.4 mm legs (C-26's test) | − legs driven by the second amplifier half | − legs at ground | § 3.6 |

## 10. Cross-links

- **Up:** [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) — the DAC and its role; [A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md) — the amplifier's identity and the vendor levels; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) — VP and the minimum battery voltage.
- **Down:** C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 — levels and headroom (HV_EN, OUT_FS); C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — holding the analogue path and the pause power-down; [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md) — the amplifier's
  sequencing; [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — the DAC's safety registers.
- **Sideways:** [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md) — steps and clicks; [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md) — SPL and the hearing dose at these output levels; R1.01.25 C-25 What the RT6863 is (headphone driver with pop suppression, or a plain dual op-amp) — conflict C-25; R1.01.26 C-26 The 4.4 mm balanced output: driven bridge or something else —
  conflict C-26; R1.01.27 C-27 Order of the amplifier enable and the DAC's output stage — conflict C-27.

## 11. Sources

- CS43198 DS1156F2 §§ 4.3, 4.3.2, 5.4, t3-4, t3-15, t3-16, t3-17; SRT6863 datasheet pp. 1-3 ([S rel]); the vendor's product specification; amplifier-class
  textbooks ([S]); REC:M7b.
