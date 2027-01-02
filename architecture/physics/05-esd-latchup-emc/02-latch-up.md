# A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off

> A1.05.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What is latch-up, what triggers it on a board like the AP30, and what can software do once a chip has latched?
**Answer.** Every bulk CMOS die contains parasitic PNP and NPN bipolar transistors (from the P+ / N-well / P-substrate / N+ layers) forming a
thyristor between supply and ground. Injected current (a pin driven beyond its rails, an ESD transient, a supply overshoot) can turn it on; once on,
it holds itself on as long as the supply can feed more than its holding current, drawing large current, heating the die and disabling the chip.
**Only removing that chip's supply clears it.** On the AP30 USB presence keeps the system powered whatever POWERHOLD does, so software cannot clear
a latch in a chip on the main rails while a cable is in. Software's part is prevention (never drive an unpowered chip's pins, keep pin directions
legal) and detection (a chip that stops answering; gross abnormal drain) followed by a power cycle of that chip where its supply is switchable.
**Status:** mechanism [S]; trigger class JESD78 ± 100 mA [S]; AP30 chip ratings mostly [U]; constraints WORKING or SETTLED per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010502-1 | Latch-up = a parasitic thyristor in a CMOS die conducting supply to ground; triggered by a pin driven beyond its rails; the JESD78 trigger class is ± 100 mA; cleared only by removing power. | [S] | JESD78 (latch-up test); Weste & Harris, *CMOS VLSI Design* |
| F.010502-2 | With USB present, POWERHOLD cannot remove power: the regulator enable is a diode-OR of PLAYON, POWERHOLD and VBUS on the reference board, and the AP30 behaves the same (VBUS alone powers it). (home: [A3.11.01 Power key and the power latch](../../board/11-power-key-and-latch/01-latch-circuit.md)) | [S EVK] / [M REC:M5, REC:M5b] | EVK schematic p. 8; REC:M5 |
| F.010502-3 | The CS43198 states that ± 100 mA transients on analogue inputs do not latch it. (home: [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md)) | [V] | CS43198 DS1156F2 t3-3 note |
| F.010502-4 | CS43198 VL-domain pins: VL ± 0.3 V is the **recommended** operating range (t3-2, where functional operation is guaranteed); the absolute maximum table (t3-3) gives ± 10 mA input current per pin and supplies ≤ 2.33 V. (home: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] | CS43198 DS1156F2 t3-2 p. 12, t3-3 p. 13 |
| F.010502-5 | Typical small-CMOS absolute-maximum injection is 5-10 mA per pin; the AC6956C's value is not published in its sheet. | [S] / [U] | typical CMOS datasheets; AC6956C V1.1 (no injection rating) |
| F.010502-6 | The RKNanoD has no brown-out detector and no reset-cause register. (home: [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)) | [V absence: TRM V1.0 ch. 3, 5] | RKNanoD TRM V1.0 ch. 3, 5 |
| F.010502-7 | Back-powered chips can sit half-reset, ignore RESET or produce garbage; latch-up at worst ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md)). | [S] | mixed-supply design notes |
| F.A10502-8 | Switchable supplies seen from the SoC: the DAC (GPIO2_2, if it switches its supplies [U]) and the Bluetooth module (GPIO2_7); the SoC itself, the SD NAND (no known switch) and the panel have none. (homes: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md), [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../../board/04-ac6956c-bluetooth/01-identity.md)) | [V stock code] / [M] / [U] | stock firmware pin use; [A3.00.05 Power tree](../../board/00-board/05-power-tree.md) |

## 3. Derivation

### 3.1 The mechanism
In bulk CMOS the PMOS sits in an N-well inside a P-substrate. P+ source (PMOS) / N-well / P-substrate form a vertical PNP; N+ source (NMOS) /
P-substrate / N-well form a lateral NPN. Each one's collector feeds the other's base through the well and substrate resistances: a positive-feedback
pair (an SCR) from VDD to VSS [S]. If injected current raises a well or substrate node enough to forward-bias a base-emitter junction, both transistors
conduct and each keeps the other on. *Holding condition:* the loop gain β_npn·β_pnp > 1 and the supply can deliver more than the holding current.
*Consequence:* the state persists after the trigger disappears; the current is limited only by parasitic resistances and the supply: heat, possible
metal fusing [S].

### 3.2 Triggers on this board
(a) A pin driven above its supply or below ground by more than a diode drop, with enough current ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md)): 3.3 V signals into a 1.8 V part (the
DAC case, if the SoC-side lines are 3.3 V and no translator exists [U], [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)), a UART TX into an unpowered Bluetooth module, I2S lines into an
unpowered DAC; (b) ESD transients at the contacts ([A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](01-esd.md)); (c) supply overshoot or reverse sequencing between the rails of one chip (e.g. VP before
VL on the CS43198, against its documented order) [D from F.010502-1 and [A1.04.09 back powering](../04-buses-and-signals/09-back-powering.md)].

### 3.3 Why software cannot clear it with USB present
*Statement.* If a chip on a main rail latches while VBUS is present, no software action removes its supply. *Proof.* The rail is fed through the
enable OR that includes VBUS (F.010502-2); POWERHOLD low removes only the POWERHOLD leg. ∎ Only chips with a switched supply (F.A10502-8) can be
power-cycled by software; the SoC itself, the SD NAND and the panel cannot [D]. Without USB, POWERHOLD low cuts everything, which clears any latch
(and everything else).

### 3.4 Detection
A latched chip shows as (a) a chip that stops answering or answers wrongly, (b) abnormal drain: a cell-voltage slope beyond the model at a known load
(resolution ≈ 60 mA absolute, 20-30 mA relative over an hour, [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../08-energy-storage-and-heat/02-capacity-math.md) § 3.7: gross cases only), (c) heat (no sensor, [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../08-energy-storage-and-heat/05-heat.md)) [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010502-1 | A pin driven beyond the receiving chip's rails can latch it: no high level may be driven into an unpowered chip, and each chip's supply order must be respected. Pin levels per chip: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md); the Bluetooth power order: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off. | § 3.2 | RAM 0 · code 0 (an order) · cycles 0 · battery 0 | latch-up: heat, dead function, possible damage | SETTLED (forced by F.010502-1, F.010502-4) |
| R.010502-2 | A latched chip recovers only if its supply goes away: where the supply is switchable, a chip that stops answering must be power-cycled with all its inputs low for at least its POR time before it is declared dead. The procedure: C10.05.02 Faults of the other chips, each on its own. | § 3.3 | RAM 0 · code ≈ 60 B [D] · cycles: the chip's POR time (≥ 1 ms DAC, ≥ 100 ms Bluetooth module) · battery 0 | a latched chip heats until power runs out | WORKING |
| R.010502-3 | Without USB, dropping POWERHOLD clears every latch, and it is the only way for a chip with no switched supply: gross abnormal drain must lead to a warning and a power-off. The reaction: C10.01.01 Brown-out. | § 3.3-3.4 | RAM 8 B · code ≈ 60 B [D] · cycles one comparison per battery reading · battery 0 | battery drained, heat | WORKING |
| R.010502-4 | Software is the reachable trigger (a pin driven in the wrong direction or level): the allowed direction and level of every pin must be known per board, and pin changes refused outside it. The pin table and its check: C1.01.04 Pins: functions, pulls and routes (GRF). | § 3.2 | RAM ≈ 4 B per pin (table) · code ≈ 80 B [D] · cycles ≈ 10 per pin change · battery 0 | software-triggered latch-up | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010502-1 | Latch in a main-rail chip with USB connected | cannot be cleared in software; the owner must unplug USB, then POWERHOLD low (or the 8 s Power-hold cut) removes power. The 8 s cut is external hardware and also fires with USB connected (measured as a power-on-class reset); whether it removes the VBUS-fed rails is [U] | T.01.504-B |
| E.010502-2 | Latch in the DAC | GPIO2_2 low with all DAC inputs low, ≥ 1 ms, re-init at the volume floor | — |
| E.010502-3 | Latch in the Bluetooth module | GPIO2_7 low, UART pins low, ≥ 100 ms | — |

## 6. Optimisations

None: latch-up handling has no performance trade-off; the constraints cost nothing at run time beyond the drain check of the battery service.

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010502-1 | the latched chip's function (and its silicon if prolonged) | parasitic SCR on | no answer; abnormal drain | supply removal | R.010502-1 |
| C.010502-2 | data being written when the system is powered off to clear a latch | a forced power-off mid-write | the torn-write model | C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move | write fences (C6.01.08 Write admission and fences) before a deliberate power-off |

## 8. Protection and security

Software self-harm (driving a pin beyond rails) is the reachable trigger; only the kernel may configure pins (C1.01.04 Pins: functions, pulls and routes (GRF)). An attacker with physical
access can inject current directly, outside what software can defend (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter). A hostile program cannot reach pin configuration without
native code (C5.00.01 What the silicon enforces).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the 8 s Power-hold cut remove the VBUS-fed rails with USB connected? | **T.01.504-B**: meter on a main rail (e.g. the 3.3 V decoupling next to VCC_PMU) while holding Power 8 s with USB in (device test) | the rail stays up (only the SoC resets) | the rail drops to 0 | whether a latch can be cleared without unplugging (E.010502-1) |
| Latch-up ratings of the AC6956C, RT6863 and panel | none (datasheet reading; the RT6863 and panel ratings are not published) | ratings found | not published | injection limits per chip |

## 10. Cross-links

- **Up:** [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md) — back-powering through protection diodes, the usual trigger; [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](01-esd.md) — ESD transients, the other trigger.
- **Down:** [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) — voltage domains and the level-translator question; C10.06.01 ESD while running — ESD and latch-up while running; C10.01.01 Brown-out — the
  brown-out and power-off path; C10.05.02 Faults of the other chips, each on its own — chip faults and power cycles; C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the Bluetooth module's power order.
- **Sideways:** [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../08-energy-storage-and-heat/05-heat.md) — no temperature sensor to see a latched chip heat; C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software — battery and power traps as physical harm.

## 11. Sources

- JESD78 (latch-up test, [S]); Weste & Harris, *CMOS VLSI Design* ([S]); CS43198 DS1156F2 t3-2, t3-3; EVK schematic p. 8 ([S EVK]); AC6956C V1.1;
  RKNanoD TRM V1.0 ch. 3, 5; REC:M5.
