# A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control

> A1.08.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a linear Li-ion charger charge the cell, what limits its current, what does the charge state look like from the
SoC, and what can software control?
**Answer.** The charger (most likely an SC70562B-class linear part, 4.35 V; home [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md)) runs **trickle → constant current →
constant voltage**. A linear pass element dissipates P = (V_BUS − V_BAT)·I, so with θ_JA ≈ 118 °C/W and die regulation at 120 °C the
current is **thermally limited**: I_max = (T_reg − T_amb)/(θ_JA·ΔV) ≈ 0.55 A at 3.7 V and 0.72 A at 4.0 V in a 35 °C case. The current
therefore *rises* through the CC phase as the cell voltage rises, and the case temperature sets the charge time (≈ 1.75-2.5 h). The SoC
sees only the STAT line (GPIO2_3: low = charging; high = full **or** temperature-stopped **or** fault) and a battery reading lifted by
I·R_path (≈ 100-140 mV). No line from the SoC sets or stops the charge current and no write path reaches any charge-safety function, so
software cannot keep the USB power contract (≤ 100 mA before configuration, ≤ 2.5 mA in suspend); its only lever is heat.
**Status:** physics [S]/[D]; the charger's numbers are [V] for the candidate part only (identity medium confidence); two project decisions are open.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010803-1 | Charger U11 marked `70562B` / `B1KUR`, 8 gull-wing leads, behind the battery pads. Candidate SC70562B (4.35 V): for = the number and letter (B = 4.35 V, which the cell needs), an NTC input (the board has an NTC pad), the STAT behaviour; against = its datasheet lists only DFN2×2-8 for all four versions, no leaded version or marking table. Confidence medium; nothing may depend on it. (home: [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md)) | [M photo] / [U] | board photographs; SC70562x DS ordering table |
| F.010803-2 | If SC70562B: charge current 1000/R_ISET, up to 800 mA (1 A with good cooling); trickle at 1/10 below 2.9 V; ends at 1/10; restarts 120 mV lower; an input loop holds 4.45 V (draws less from a weak port); current cut back at 120 °C die temperature; NTC window 45-80 % of VIN; EN has a 600 kΩ pull-up (charges without the SoC); battery drain 0.25 µA without USB; no charge timer mentioned; charge voltage 4.35 V ± 1 %. | [V SC70562x DS, for the candidate; identity U] | SC70562x DS (© 2022, no revision printed) §§ 7.3-9.8 |
| F.010803-3 | STAT / STDBY (the candidate's table 1): charging → STAT low, STDBY open; charge ended → open / low; no input, input out of range, disabled → open / open; **battery too hot or too cold → open / open**. Ours (GPIO2_3) reads 0 with the cable in and 1 without it, changing in the same ms as USB: STAT with a pull-up (STDBY would read 1 in both cases). (home: [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md)) | [V SC70562x DS, candidate] / [M REC:M5 2026-11-29] / [D] | SC70562x DS table 1; REC:M5 |
| F.010803-4 | θ_JA 118 °C/W is the DFN2×2 package figure; a leaded package on a ground pour may be 60-80 °C/W. | [V SC70562x DS] (DFN figure) / [S] / [U] (ours) | SC70562x DS thermal table |
| F.010803-5 | During charge the reading is lifted: ~100 mV near 4.15 V (4234-4262 mV with the cable, 4140-4158 mV just after); ~125-140 mV at lower charge; the lift goes to 0 when the current stops. A rule that shows 100 % once the reading reaches 4290 mV (the value of a full cell at rest) shows it with the cell at 4150-4190 mV = **85-88 %**. From ~4.32 V the reading stands still while the last ~10 % go in. munix@8e4d7b4 instead waits for the charger to stop with the cell ≥ 4200 mV (or 90 min at ≥ 4310 mV) and subtracts a measured lift (60-200 mV, default 140 mV). | [M REC:M5b, REC:M5 R1] / [D] / [V code] | REC:M5b 2026-11-29; REC:M5; munix@8e4d7b4:services/power/include/munix/battery.h:45-52 |
| F.010803-6 | Charging works without the SoC driving anything: the firmware never drives GPIO1_0 and charging works, in loader mode too. At munix@8e4d7b4 GPIO1_0 is on the board's never-touch list ("charge control") and the I2S driver deliberately leaves it unmuxed (its alternate function is I2S1's master clock, which the DAC does not need: it runs on its own crystal). | [M] / [V code] | munix@8e4d7b4:boards/ap30/board.toml:30-32, soc/rknanod/i2s/i2s.c:34-36 |
| F.010803-7 | USB rules: a device draws ≤ 1 unit load (100 mA) before configuration, ≤ bMaxPower (≤ 500 mA) after SET_CONFIGURATION, ≤ 2.5 mA averaged over 1 s while suspended (2007 ECN); a bus-powered hub port supplies 100 mA. Type-C Rp may advertise 1.5 A or 3.0 A (the AP30 cannot read CC). BC1.2 DCP detection needs VDP_SRC on D+ and a comparator on D−: not documented on the RKNanoD (only D± pull-down enables in GRF_UOC_CON2 bits 1-2, VBUS charge/discharge bits 5-6, and PHY "battery_charging_related" fields the TRM asks to keep at default). (home: C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower)) | [V] (USB 2.0, TRM) / [S] (Type-C, BC 1.2: not read first-hand) | USB 2.0 §§ 7.2.1, 7.2.3, 9.6.3 and the suspend ECN; USB Type-C § 4.6.2; BC 1.2 §§ 3.2, 4; RKNanoD TRM V1.0 GRF_USBPHY_CON, GRF_UOC_CON2 |
| F.010803-8 | What the AP30 draws from VBUS: the charger up to 800 mA (cut back at 120 °C, input loop ≈ 4.45 V) + the system ≈ 115 mA playing, more with screen and backlight (29-39 mA at the default brightness, [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../07-electromechanics-and-perception/05-led-backlight-and-flicker.md)) → peak ≈ **1.0 A**, regardless of configuration, BC1.2 or CC (if the load-sharing topology is right, the system current comes from VBUS too). | [D] | § 3.5 |
| F.010803-9 | Published "full in about 1 h" does not fit 0.55-0.8 A into 1200 mAh. | [S] / [D] | published reviews; § 3.3 |
| F.010803-10 | The cell has three wires (white = NTC); whether the NTC net reaches the charger is not traced; no firmware reads the NTC (only ADC0 and ADC1 are ever used). | [M photo] / [U] / [V code] | board photographs; T.01.807-C |
| F.010803-11 | STAT and VBUS change in the same millisecond on plug and unplug. | [M REC:M5 2026-11-29] | REC:M5 |

## 3. Derivation

### 3.1 CC/CV and why the voltage says nothing at the top
*Statement.* A Li-ion charger regulates current until the terminal voltage reaches V_CV, then holds V_CV while the current decays as the
cell's polarisation relaxes; termination at I_term = I_CC/10.
*Assumptions.* F.010803-2 [V, candidate]; terminal voltage = OCV + I·R_path + η_pol ([A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) § 3.3) [S].
*Consequences* [D]: during CC the reading is OCV + I·R (lift 100-140 mV, F.010803-5), so a "full" threshold measured at rest (4290 mV) is
crossed at 85-88 % true charge; in CV the reading stands at ~4.32-4.35 V while the last ~10 % go in: voltage says nothing there. Expected
CV phase ≥ 20 min (R 0.15-0.20 Ω, 0.93 Ah/V at the top, 2.3 time constants), more likely 30-45 min because of diffusion. After
termination the charger restarts 120 mV below target (~4.23 V), so STAT can go low again on a long stay on the cable.

### 3.2 A linear charger's dissipation
*Statement.* P = (V_BUS − V_BAT)·I_CHG (physics of a series pass element) [S].
*Table* [D], θ_JA 118 °C/W (the DFN figure):

| V_BAT | ΔV at 5.0 V | P at 0.8 A | Die rise | Die in a 30 °C case |
|---|---|---|---|---|
| 3.0 V (trickle ends 2.9 V) | 2.0 V | 1.6 W | +189 °C | → thermal regulation |
| 3.7 V | 1.3 V | 1.04 W | +123 °C | → thermal regulation |
| 4.0 V | 1.0 V | 0.8 W | +94 °C | 124 °C > 120 °C → **already regulating** |
| 4.3 V (CV) | 0.7 V | current already falling | — | — |

So 0.8 A is not reached at any cell voltage in a 30 °C case on the package figure: expect less than 0.8 A throughout the CC phase.

### 3.3 The thermal current limit
*Statement.* With die-temperature regulation at T_reg, I_max = (T_reg − T_amb)/(θ_JA·ΔV).
*Proof.* Steady state T_die = T_amb + θ_JA·P = T_amb + θ_JA·ΔV·I ≤ T_reg ⇒ I ≤ (T_reg − T_amb)/(θ_JA·ΔV). ∎
*Instances* [D]: T_reg 120 °C, T_amb 35 °C (inside a warm case), θ_JA 118 °C/W: 3.7 V → 85/(118 × 1.3) = **0.55 A**; 4.0 V → **0.72 A**; at
25 °C: 0.62 / 0.81 A (the latter capped at 0.8 A). Board copper may lower θ_JA well below the package figure (60-80 °C/W [U]) → 0.8 A
reached earlier. **The charge current rises during the CC phase as the cell voltage rises** — the opposite of the textbook picture — and
the case temperature sets the charge time: ≈ **1.75-2.5 h** to full (F.010803-9: "1 h" cannot be). This thermally limited current is
also what the path-resistance estimate of [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) rests on (R_path 0.15-0.20 Ω).
*Breaks if* the part is a switching charger (then dissipation ≈ (1 − η)·P_out and no thermal foldback at these currents): T.01.805-B's
refuting branch (> 1.1 A total).

### 3.4 What software can still influence
*Statement.* Only T_amb and, on a weak port, the system's share of the port current.
*Derivation* [D]: the player's own ≈ 0.5 W (≈ 115 mA × 3.7 V + backlight) and the charger's ≈ 1 W heat the same small case; lowering the
player's power while charging lowers T_amb at the charger and so raises I_max (§ 3.3): each 1 K of case temperature is 1/85 ≈ 1.2 % of
I_max at a 35 °C case. On a weak port with the charger's input loop active, I_charge = I_port_max − I_system (if the load-sharing
topology is as inferred).

### 3.5 Theorem: software cannot keep the USB power contract
*Claim.* The current drawn from VBUS before SET_CONFIGURATION exceeds 100 mA whenever the cell is below charge termination, and nothing
software does changes that.
*Assumptions.* (a) the charger's current is set by a resistor and its own thermal and input regulation (F.010803-2) [V candidate];
(b) no line from the SoC sets or stops the charge current (GPIO1_0's role unknown and never touched; EN has an internal pull-up)
[M]/[V candidate]; (c) the charger runs before any firmware (VBUS boots the board; charging works in loader mode and while GPIO1_0 is never
driven) (F.010803-6) [M].
*Proof.* By (c) charging starts at VBUS arrival; by (a) its current is I_CC or the thermal limit (hundreds of mA below termination, § 3.3);
by (b) no software action alters it. ∎
*Breaks if* GPIO1_0 is a charge-enable or current-select line (then software could honour 100 mA before configuration): T.10.005-W,
which waits on an open decision. *Corollaries:* the 2.5 mA suspend limit cannot be met while charging; what to declare (bMaxPower 400 / 500 / self-powered
100 mA) changes only which hosts accept the configuration, not the draw (the choice: C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower), an open decision; suspend behaviour: C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug).

### 3.6 Safety property: no software behaviour can overcharge the cell
*Claim.* Termination voltage and current are enforced by the charger alone (4.35 V ± 1 %, end at 1/10, restart at −120 mV); the
temperature window by the charger's NTC input wired to the cell's NTC (likely, [U]); the cell's protection board is the last line
[M photo]; software has no write path to any of these (no I²C to the charger, no ADC on the NTC).
*Breaks if* GPIO1_0 drives a current select (a stuck-high line could then double the current, still within the IC's own limits) or the
NTC is not wired to the charger (then a hot cell charges at full current: a hardware question, T.01.807-C).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010803-1 | Charge safety (voltage, current, temperature) is enforced by the charger and the cell's protection board alone; the SoC has no write path to it, and GPIO1_0, whose role is unknown, must stay undriven until measured. Keeping charge safety out of software for good is the choice of [A3.12.03 Charger: charge safety lives outside software](../../board/12-charger/03-safety-outside-software.md) / C4.04.05 Charge indication. | § 3.6; F.010803-2, F.010803-6 | RAM 0 · code 0 · cycles 0 · battery 0 (a pin left alone) | a software bug becomes a cell-safety bug | SETTLED (forced by F.010803-2, F.010803-6 for the "no write path" part) |
| R.010803-2 | STAT high means full **or** temperature-stopped **or** a fault, and STAT changes together with VBUS: "full" cannot be read from STAT alone; it needs STAT high with USB present and a battery reading at the top (the candidate rule: ≥ 4200 mV held ≥ 5 s; STAT high below it for 60 s = "not charging"), STAT and VBUS taken as one sample. The rule: C4.04.05 Charge indication. | § 3.1; F.010803-3/11 | RAM 8 B · code ≈ 80 B [D] · cycles < 50 per sample · battery 0 | "full" shown on a hot or cold cell that stopped charging | WORKING |
| R.010803-3 | While current flows the reading is lifted by I·R_path (100-140 mV) and the last ~10 % go in at a standing voltage: no level decision from a charging reading without a lift correction, and no "100 %" from voltage alone. The display rules (lift 60-200 mV, cap 99 % while charging, count up from 4310 mV, fallback after 90 min): C4.04.05 Charge indication. | § 3.1; F.010803-5 | RAM 8 B · code ≈ 100 B [D] · cycles < 50 per sample · battery 0 | 100 % shown at ~86 % | WORKING |
| R.010803-4 | The charge current is set by the charger's die temperature, which the player's own dissipation raises: every watt the player spends while charging slows the charge (§ 3.4). How the charge screen keeps its heat down: C4.03.05 On USB and charging / D3.00.03 The charge screen: what namix shows and does while the player only charges. | § 3.3, § 3.4 | RAM 0 · code 0 · cycles 0 · battery: charge time shortened by ≈ 1.2 % of I_max per K of case temperature saved [D] | slower charging in a warm case | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010803-1 | Charger stops on temperature (STAT open, USB present, V < 4.2 V) | show "not charging", not "full" | T.01.802-B |
| E.010803-2 | Long stay on the cable after termination | STAT may go low again at the 120 mV restart: short changes ignored; display stays at 100 % until the cable goes | T.01.802-B (overnight) |
| E.010803-3 | Cell below the protection cut-off (dead), USB plugged | the charger trickles at I/10 below 2.9 V; the board may boot on VBUS alone with no cell support: brown-out on load steps likely; keep the load minimal; first boot: RTC VL = 1, PMU-SRAM empty; no UI with the amplifier on until V_bat > 3300 mV | — |
| E.010803-4 | Hot pocket + charging | charge time grows; a naive STAT reading shows "full" wrongly (R.010803-2) | T.01.810-B |
| E.010803-5 | Phone as host (≤ 500 mA in host mode, some cut VBUS on over-current) | the charger's input loop backs off, or connect/disconnect loops; after N reconnects (e.g. 3 in 30 s) tell the owner "the phone can't power the player" and stop enumerating until replug | L-T6 (home C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower)) |
| E.010803-6 | Charging in USB DAC mode | stock suppresses it (GPIO1_0 low, "full" never reported); keep stock's level until GPIO1_0's role is known | T.10.005-W |
| E.010803-7 | Host suspends with VBUS on | charging continues at up to 0.8 A: the 2.5 mA contract cannot be met; keep the session, stop servicing | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010803-1 | Minimal heat on the charge screen (R.010803-4) | faster charging in a warm case (I_max ∝ T_reg − T_amb) | RAM 0 · code 0 (uses existing clock and screen levers) · cycles 0 · battery 0 | C4.03.05 On USB and charging | PENDING T.01.810-B |
| O.010803-2 | Learn the battery ADC's gain at end of charge (the CV voltage 4.35 V ± 1 % is a reference point when STAT rises) | battery-reading calibration to ≈ ± 1 % | RAM 4 B · code ≈ 60 B [D] · cycles one sample per charge · battery 0 | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation (with [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md)) | WORKING |
| O.010803-3 | Nothing on the charge current itself (no control line) | — | — | — | None: no lever exists |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010803-1 | the displayed level and the owner's decisions | STAT misread as "full" on a hot or cold cell; 100 % from a lifted reading | — | — | R.010803-2/3 |
| C.010803-2 | a flash write on a weak VBUS with a dead cell | board running on VBUS alone; load steps brown out | boot without the clean-shutdown mark | discard invalid records | minimal load on a VBUS-caused boot (C4.05.01 State machine) |

## 8. Protection and security

- **Hostile or broken charger (VBUS above spec):** protection is the charger's input limit / over-voltage protection [U for the candidate]
  and whatever sits in front of the SoC's VBUS ball (5 V absolute maximum, DS V1.8 t3-1, preliminary); software cannot react faster than
  hardware (C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce).
- **Overcharge by software:** impossible by § 3.6 (no write path); R.010803-1 keeps it so.
- A hostile USB host can power the player on (VBUS is in the regulator enable OR) but not off (C4.05.03 Power-off is a request).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Charge curve, STAT timing, CV phase | **T.01.802-B**: charge from below 50 % with the player on, log mV and GPIO2_3 each minute; then overnight on the cable at full | mV rises to 4310-4360, stands 20-60 min, then GPIO2_3 0 → 1 and mV falls to ~4300 within minutes; display stays 100 % overnight | GPIO2_3 high below 4250 mV, or 0 for > 2 h at the top | R.010803-2/3 |
| Charger current (and which kind of charger) | **T.01.805-B**: USB meter, charge from ~3.6 V, screen off | 0.55-0.95 A total at the start, rising with the cell voltage, falling only in the last half hour | > 1.1 A: a switching charger, not this part | § 3.3; F.010803-1; R_path in [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) |
| Thermal foldback lever | **T.01.810-B**: USB meter at the same V_bat, player off vs player busy (screen full, loud playback) | charge current lower when the player is busy | no difference: θ_JA low enough that the case temperature does not bind | R.010803-4 |
| GPIO1_0's role | **T.10.005-W** (needs an exception and a meter): cell ≈ 3.7 V, charger attached, GPIO1_0 driven 1 then 0 for 30 s each | no current change (not a charge line) | a clean change (its role) | Theorem § 3.5 |
| NTC wired to the charger? | **T.01.807-C**: continuity NTC pad ↔ charger pins | connected | open: no hardware temperature guard | § 3.6 |

## 10. Cross-links

- **Up:** [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md) — the charger's identity and the candidate's behaviour; [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md) — the STAT line and how it reads;
  [A3.12.03 Charger: charge safety lives outside software](../../board/12-charger/03-safety-outside-software.md) — why charge safety stays outside software; [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) — the cell, its lift under charge and R_path.
- **Down:** C4.04.05 Charge indication — the charge-indication rules that apply R.010803-2/3; C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower) — what to declare to the host, given that
  the draw cannot be changed; C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug — suspend while charging; C4.03.05 On USB and charging — the USB and charging budget and the charge screen's
  heat; C10.06.02 Heat: no sensor, indirect signs, margins — what overheating does and what may react.
- **Sideways:** [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](05-heat.md) — heat paths and the case temperature that sets the charge current; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md) — the power path and the
  regulators.

## 11. Sources

- SC70562x datasheet (Southchip, © 2022, no revision printed; for the candidate part); USB 2.0 Specification §§ 7.2.1, 7.2.3, 9.6.3 and
  the suspend-current ECN; USB Type-C Specification § 4.6.2 and Battery Charging 1.2 §§ 3.2, 4 (not held: [S]); RKNanoD TRM V1.0
  GRF_USBPHY_CON, GRF_UOC_CON2; RKNanoD DS V1.8 t3-1; munix@8e4d7b4 boards/ap30/board.toml, soc/rknanod/i2s/i2s.c,
  services/power/include/munix/battery.h; REC:M5, REC:M5b.
