# A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch

> A1.08.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How do the board's regulators turn the cell into rails, what limits the lowest usable battery voltage, how long does a rail
live after its supply goes, and what happens to the SoC as the supply sags?
**Answer.** An LDO burns V_in − V_out (battery current = rail current + quiescent) and stops regulating within its dropout; a buck converts
energy (80-90 % at tens of mA, worse at light load). The AP30's discrete regulators are not controllable by the SoC: **no DVFS**. The
binding low-voltage limit is the SoC's 3.3 V IO class (≥ 2.97 V), which sets the one minimum-battery-voltage formula; the DAC's VP needs
≥ 3.3 V with HV_EN = 1 — two independent reasons the 3450 mV loaded cut-off has little room below it. A rail lives on its output
capacitance for **t_hold = C·ΔV/I ≈ 73 µs** (22 µF, 0.33 V, 100 mA), far shorter than an SD-NAND write (1-95 ms): no warning can save a
write in progress. Removing the cable on a low cell can dip the system by a MOSFET body-diode drop for 0.1-1 ms. The RKNanoD has **no
brown-out detector**. The power latch is a diode-OR of PLAYON, POWERHOLD and VBUS, so the SoC cannot switch itself off while the cable
is in or the key is held, and a watchdog reset on battery may be a power-off.
**Status:** physics [S]/[V]; board values WORKING ([U] parts, rail capacitances, nets); C-8, C-12, C-40 open or working.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010804-1 | Board power parts: switching regulators U13 `06T2` (SOT-23-6) + L1, U14 `DP1 165` (leadless) + L2 + L3, U21 = the inductor at the ALC5686's buck pin; linear-type U12 `S2ZQ`, U15/U16 `D00HAV` (SOT-23-5); no PMIC (as on the reference board). Roles [U]. Power path: Q1 `AFCP` = an AO3415-class 20 V P-MOSFET at BAT+, D1-D3 `SL` = B5819W-class 40 V 1 A Schottky diodes (the common "USB feeds the system through a diode, a P-FET connects the cell" circuit; topology [D], not traced). (homes: [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md), [A3.00.05 Power tree](../../board/00-board/05-power-tree.md)) | [M photo] / [U] / [D] | board photographs and markings |
| F.010804-2 | Rails the chips need: RKNanoD core 1.2 V typ (1.08-1.32 V recommended, 1.32 V absolute maximum: no headroom); IO domains VCC_0 (SD-NAND bank), VCC_1 (LCD bus, GPIO0_B), VCC_2 (microSD, I2S1A), VCC_PMU (GPIO2): 3.3 V class 2.97-3.6 V or 1.8 V class 1.62-1.98 V (abs max 3.6 V); analog VDD_PLL 1.2 V, VCC_PLL 3.3 V, ADC_VCC33, USB_VDD12, AVDD_IO/USB_VCC33, AVDD (home [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../../chip/00-overview/04-power-domains.md)). CS43198 VA/VCP/VD/VL 1.66-1.94 V (supplies abs max 2.33 V), VP 3.0-5.25 V (HV_EN = 0) or **3.3-5.25 V (HV_EN = 1; stock sets 1)** (home [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)). ALC5686 VBUS 3.0-5.5 V; SD NAND / microSD 2.7-3.6 V; RTC 1.0-5.5 V (relative); backlight 4 LEDs in parallel, Vf 3.0 V typ / 3.2 V max at 60 mA; JD9853 IO timing stated at IOVCC 1.8 V, IOVCC range 1.65-3.3 V. At least four supplies: VSYS, 3.3 V, 1.2 V, 1.8 V. | [V prelim] (RKNanoD DS) / [V] (CS43198) / [V prelim] (ALC5686, JD9853) / [S SD301] / [S rel] (RTC) / [D] | RKNanoD DS V1.8 t2-2, t2-6, t3-1, t3-2; CS43198 DS1156F2 t3-2, t3-3, § 4.3; ALC5686-CG Rev 0.10; JD9853 V1.01 § 10.3.1; SD Physical Layer 3.01; PCF8563 Rev 11.1 |
| F.010804-3 | Nothing on the SoC sets any regulator output (no DVFS possible). | [V absence: TRM V1.0 ch. 3-5 have no regulator control] | RKNanoD TRM V1.0 ch. 3-5 |
| F.010804-4 | Latch: regulator enable = diode-OR of PLAYON (GPIO2_5), POWERHOLD (GPIO2_6) and VBUS on the reference board; on the AP30 VBUS alone powers the board, the loader raises POWERHOLD first, the wheel press is PLAYON. Power-off with USB goes to the charge screen; the board stays on while the wheel is held and drops when released. (home: [A3.11.01 Power key and the power latch](../../board/11-power-key-and-latch/01-latch-circuit.md)) | [S EVK] / [M REC:M5, REC:M5b] | EVK schematic p. 8; REC:M5, REC:M5b; [B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md) |
| F.010804-5 | POWERHOLD's pad A1 has a built-in pull-down of **42 kΩ typ (33-68 kΩ)** at 3.3 V → 79 µA typ (49-100 µA) while driven high; "All of GPIOs are always in input direction in default after power-on-reset". | [V prelim] | RKNanoD DS V1.8 t2-2, t3-3, § 1.2 |
| F.010804-6 | External long-press cut: ~8 s after Power is pressed, repeating ~10.5 s while held, also under the loader; clears PMU_SYS_REG3; not under software control. PLAYON is high for the whole time (a warning). (home: [A3.11.02 The eight-second power cut](../../board/11-power-key-and-latch/02-eight-second-cut.md)) | [M] | recovery tests 0.1/0.4 (2026-11-18); vendor manual ("long press the power button to reset") |
| F.010804-7 | Reset tree ≈ 160 µs on power-on (PLL reset 1.3 µs + the chip-reset wait ≈ 138 µs + 21.3 µs IP-reset count, fig. 3-7; the TRM gives 256 cycles in fig. 3-5 and 512 in § 3.8); a watchdog reset joins **after** the chip-reset stage, so its tree is shorter; ROM and loader time to `main` [U] (milliseconds at least). | [V] / [D] / [U] | RKNanoD TRM V1.0 § 3.8, fig. 3-5, fig. 3-7 |
| F.010804-8 | Path resistance 0.15-0.20 Ω new and warm (× 1.5 per 10 °C colder, × 2 aged); I_peak ≈ 0.3 A order of magnitude (storage write 80 mA + backlight 80 mA + cores + amplifier) [U]; SOT-23-5 LDO dropout typ 0.1-0.3 V at 100-300 mA [S]. | [M+D] / [U] / [S] | F.010801-8; typical LDO datasheets |
| F.010804-9 | The cut-off in use at munix@8e4d7b4 is 3450 mV under load, and no flash write starts below 3400 mV (home C4.04.01 Battery cut-off and the write fence). | [V code] | munix@8e4d7b4:services/power/include/munix/battery.h:35, :56 |
| F.010804-10 | CS43198: below VP 3.3 V with HV_EN = 1 its internal 3.0 V LDO (VP_LDO) drops out and peaks above −11 dBFS (Class H mode 0) can clip; its typical connection shows "Battery (3.0 V-5.25 V)" on VP; the AP30's VP wiring [U]. An AO3415-class R_DS(on) ≈ 0.05 Ω [S]. On VD < 0.95 V its own POR returns it to reset values (muted, −60 dB volume code 0x78, all blocks powered down). (home: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)) | [V] / [U] / [S] | CS43198 DS1156F2 § 4.3, t3-2, t4-2, fig. 2-1, t3-16 |
| F.010804-11 | SD-NAND write busy phase 1-95 ms. (home: [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md)) | [M REC:M12b] | REC:M12b |
| F.010804-12 | No on-chip brown-out detector: the only power-on reset input is the external NPOR pin; no BOR register. | [V absence] | RKNanoD TRM V1.0 §§ 3.4, 3.8 (fig. 3-5, 3-7) |
| F.010804-13 | The RKNanoD's VBUS ball (K4) has a 5 V absolute maximum; a USB source may deliver up to 5.25 V steady state and more during hot-plug; software sees only GRF_SOC_USB_STATUS bit 1 (B-session valid); no over-voltage information reaches it. | [V prelim] (DS) / [V] (USB, TRM) | RKNanoD DS V1.8 t3-1; USB 2.0 § 7.2.1; RKNanoD TRM V1.0 ch. 4 |
| F.010804-14 | Light-load buck efficiency 80-90 % at tens of mA, 50-70 % below ~1 mA; quiescent current tens of µA. | [S] / [U] | typical buck datasheets |

## 3. Derivation

### 3.1 LDO vs buck: what each does with the difference
*Statement.* An LDO passes the load current through a series element: I_in = I_out + I_q, η = V_out·I_out/(V_in·I_in) ≈ V_out/V_in; it
regulates only while V_in ≥ V_out + V_dropout(I). A buck switches an inductor: P_in = P_out/η with η set by switching and conduction losses
(high at moderate load, lower at light load because fixed losses dominate).
*Consequences* [D]: from a 3.8 V cell an LDO to 1.2 V is 32 % efficient, to 1.8 V 47 %, to 3.3 V 87 %; a battery-side budget for an LDO rail
is charge-limited (t = Q/I), for a buck rail energy-limited (t = E/P); rail → battery factors 1/η ≈ 1.1-1.25 (buck) or V_bat/V_rail ≈ 1.15 /
2.1 / 3.2 (LDO to 3.3 / 1.8 / 1.2 V); at light load the buck's fixed losses and every regulator's quiescent current set a floor, so deep idle
saves less at the battery than at the rail. Battery arithmetic: [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](02-capacity-math.md) § 3.2.

### 3.2 No DVFS
*Statement.* With every regulator output fixed by board parts the SoC cannot command (F.010804-3), the only electrical levers left to
software are frequency, clock gating and switching consumers off; the energy consequence is [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../01-cmos-and-logic/03-fixed-vdd-no-dvfs.md)'s theorem.

### 3.3 The lowest usable battery voltage (one formula, one reference)
*Statement.* With the 3.3 V IO rail as an LDO from VSYS [U], the rail at the worst load peak is
V_rail,peak = V_bat,loaded − (I_peak − I_ref)·R_path − V_do, where V_bat,loaded is a reading under the reference load I_ref ≈ 115 mA (the
load at which every threshold is stated, [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) § 3.3). It must stay ≥ 2.97 V (the SoC's 3.3 V IO minimum; SD parts need only 2.7 V).
*Derivation from the 3450 mV loaded cut-off* [D], I_peak 0.3 A:

| Case | R_path | V_do | V_rail,peak | Margin over 2.97 V |
|---|---|---|---|---|
| new cell, 25 °C | 0.15 Ω | 0.15 V | 3450 − 28 − 150 = 3272 mV | **≈ 0.30 V** |
| aged or cold | 0.45 Ω | 0.25 V | 3450 − 83 − 250 = 3117 mV | **≈ 0.15 V** |

*Equivalent floor* [D]: the lowest loaded reading that still keeps the rail legal is 2.97 V + V_do + (I_peak − I_ref)·R_path = **3.15 V**
(new) to **3.30 V** (aged, cold). (The first version added the whole I_peak·R_path to an already-loaded reading and compared an open-circuit
type floor with a loaded threshold; three documents then quoted three different margins. The formula above, with its reference load, is the
only one; the margin table lives in [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md) and every document links it.)
*Second, independent reason* [D]: with HV_EN = 1 the DAC needs VP ≥ 3.3 V; if VP is on VSYS, VP ≈ V_bat − I·R_Q1 (≈ 0.05 Ω): at the 3.45 V
cut-off VP ≈ 3.44 V, 140 mV to spare; below 3.3 V VP_LDO drops out and peaks above −11 dBFS can clip (F.010804-10). A design that ever runs
below that must switch to HV_EN = 0 (1.41 V full scale) at a pause (the sequence: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)).
*Breaks if* the 3.3 V rail is a buck (no dropout term; the limit becomes its under-voltage lock-out) or VP is on a fixed rail (T.01.809-C):
the thresholds then move, the direction does not.

### 3.4 Hold-up time: nothing can be finished after the supply goes
*Statement.* After a cut (8 s hold, protection trip, brown-out at cable removal) each rail lives on its output capacitance:
t_hold = C_rail·(V_nom − V_min)/I_load.
*Derivation* [D]: 3.3 V rail, C = 22 µF [U, typical], V_min = 2.97 V, I = 100 mA → t_hold = 22e-6 × 0.33/0.1 = **73 µs**; even 100 µF gives
0.33 ms. An SD-NAND write busy phase lasts 1-95 ms (F.010804-11). ∎
*Consequence.* No power-fail detection can save a write in progress; integrity comes from write ordering and redundant copies
(C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move). The only early warnings are behavioural: low battery voltage, VBUS falling on a low cell, and PLAYON held toward the 8 s cut.

### 3.5 The cable-removal dip on a low cell
*Statement.* In the diode/P-FET load-sharing circuit, when VBUS goes the P-FET's gate must discharge before it turns on; meanwhile the load
runs through its body diode: VSYS ≈ V_bat − 0.6-0.7 V [S, generic body diode].
*Derivation* [D]: at V_bat = 3.6 V, VSYS ≈ 2.9-3.0 V; through an LDO the 3.3 V rail sits at VSYS − V_do ≈ 2.7-2.9 V, **below 2.97 V** for the
dip. Duration τ_gate = R_gate × C_iss (AO3415 ~1 nF class [S], R_gate [U]): 100 kΩ → ~0.1 ms; 1 MΩ → ~1 ms; plus the VBUS decay on the input
capacitors. Rail capacitance covers a 0.1 ms dip at 100 mA only if C_rail ≥ 0.1e-3 × 0.1/0.33 ≈ 30 µF. Shorter than an SD write, long enough
to corrupt a bus transaction or trip a slow brown-out. The electrical risk window exists only on a low cell (V_bat below ~3.7 V, where
V_bat − 0.7 − V_do < 2.97 V); a rising VBUS edge also steps VSYS (from V_bat to ≈ VBUS − V_diode) and the rails' load transients with it.
*Consequence.* A new write should not start in the first ~0.1-1 ms after a VBUS edge on a low cell; the rule actually chosen is broader (no
new write for 100 ms after either VBUS edge at any battery level, C-40), because the cost of waiting is at most 100 ms of delay
(C6.01.08 Write admission and fences).

### 3.6 No brown-out detector: two cases
*Statement.* Without a BOD (F.010804-12), what happens as VDD falls depends on whether a regulator's power-good or UVLO resets the SoC.
*Cases* [D]: (a) a regulator holds the SoC in reset below a threshold → clean stop; (b) nothing does → as VDD falls toward and below 1.08 V
the logic slows until setup times fail ([A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md)) and the SoC **executes wrong instructions or stores wrong data before it stops**; a
write in progress can be given garbage, not merely cut short. A slow sag that stops just above the regulators' dropout can leave the 3.3 V
IO rail below 2.97 V while the 1.2 V core still runs: weaker outputs, shifted input thresholds, SD CRC errors. Defence in either case:
thresholds (no commit below the loaded write fence), short and rare commits, self-validating records (length + CRC + sequence), the
clean-shutdown mark at boot. T.01.114-B tells which case holds.

### 3.7 The power latch
*Statement.* EN = PLAYON ∨ POWERHOLD ∨ VBUS (F.010804-4).
*Consequences* [D]: the SoC cannot switch itself off while VBUS is present or while the key is held; POWERHOLD is a GPIO, so its level
depends on GPIO/GRF state: after any reset that resets GPIO2's direction register it falls to the pad pull-down until software drives it
(the loader does so first); the 8 s cut cannot be disabled but is announced by PLAYON (high throughout).
*Watchdog reset on battery* [D]: the board stays powered only if EN stays above threshold from the moment POWERHOLD stops being driven until
the loader drives it again: t_gap = t_reset_tree (< 160 µs for a watchdog reset, which joins after the chip-reset stage, F.010804-7) +
t_ROM + t_loader_to_main [U]; meanwhile POWERHOLD is an input with its pull-down (33-68 kΩ; the slow-decay corner is 68 kΩ) if the watchdog
resets GPIO2's direction, and EN decays with τ = (R_pd ∥ R_ext)·C_EN [U]. If GPIO2 (PMU domain) is not reset by the watchdog, POWERHOLD stays
high and the question disappears (the stock firmware's watchdog path suggests the vendor expected GRF to survive; the reset
scope is disputed in [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md)). Prediction: either a reboot or a **power-off** — both data-safe if the flash is idle when the watchdog
fires — so no crash record may rely on surviving a watchdog reset on battery (T.01.806-W).

### 3.8 VBUS at the SoC ball
*Statement.* A 5 V absolute-maximum ball facing a 5.25 V (and hot-plug transient) source needs a series resistor or divider on the board;
software cannot help and sees only B-session valid (F.010804-13).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010804-1 | A rail outlives its supply by ≈ 73 µs while a write takes 1-95 ms: nothing can "finish the write when power fails", so every persistent update must be safe against a cut at any instant. The mechanisms: C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move. | § 3.4 | RAM 0 · code 0 here (the cost is in the storage mechanisms) · cycles 0 · battery 0 | torn data believed complete | SETTLED (forced by F.010804-11, § 3.4 from typical capacitances) |
| R.010804-2 | The battery voltage below which the 3.3 V IO rail leaves its range under a 0.3 A peak is 3.15 V (new) to 3.30 V (aged, cold) loaded (§ 3.3), and the DAC's VP needs ≥ 3.3 V with HV_EN = 1: a loaded cut-off at ≈ 3.45 V leaves about 0.15 V for the IO rail on an aged cell and ≈ 0.14 V for VP, and none is left below 3.30 V loaded [D]. Battery decisions use a loaded reading. The value: C4.04.01 Battery cut-off and the write fence (C-12). | § 3.3 | RAM 0 · code 0 · cycles 0 · battery: ≈ 2 % of the cell (≈ 24 mAh) left unused | the SoC's IO rail below spec; DAC clipping | OPEN C-12 (value) |
| R.010804-3 | Without a brown-out detector a sag can make the SoC write garbage before it stops (§ 3.6 case b): every persistent record must be self-validating, and a low-voltage event is treated as possibly having written garbage until T.01.114-B shows a clean undervoltage reset. Record formats: C6.04.01 Hamming distances of every CRC in the system. | § 3.6; F.010804-12 | RAM 0 · code ≈ 100 B per record type for CRC + length + sequence checks [D] · cycles ≈ 30 per byte checked (CRC-32 table-less) [U] · battery 0 | garbage records trusted | WORKING |
| R.010804-4 | On a low cell (V_bat < ~3.7 V) a falling VBUS edge can pull the 3.3 V rail below 2.97 V for 0.1-1 ms, and a rising edge steps VSYS: a write that starts in that window can be torn. The rule chosen (no new flash or card write for 100 ms after **either** VBUS edge, at **any** battery level): C6.01.08 Write admission and fences (C-40). | § 3.5 | RAM 4 B (edge timestamp) · code ≈ 30 B [D] · cycles < 20 per write admission · battery 0; a write delayed by ≤ 100 ms | brown-out during a write | WORKING (C-40) |
| R.010804-5 | EN = PLAYON ∨ POWERHOLD ∨ VBUS: power-off by software succeeds only without VBUS and PLAYON, and a watchdog reset on battery may power the board off (POWERHOLD falls to its pull-down). So a "powered off" player may still be running, and "no crash record" never means "no crash". The sequence: C4.05.03 Power-off is a request, C4.05.02 The power-off sequence; the evidence: C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM. | § 3.7 | RAM 0 · code 0 here · cycles 0 · battery 0 | a "powered off" player still running with audio on; lost crash evidence misread | WORKING (T.01.806-W) |
| R.010804-6 | The external cut lands ~8 s (−25 % → 6 s worst) after Power is pressed and cannot be stopped, while a card write can take up to ~3.2 s: writes must stop being admitted early enough that every write in flight ends before the cut (the working fence: no write after 4 s of continuous PLAYON, audio silenced; power-off begins at 2 s). The fence: C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running, C10.01.04 The eight-second cut, as a fault (C-8). | § 3.4, § 3.7; F.010804-6 | RAM 4 B · code ≈ 40 B [D] · cycles < 20 per PLAYON poll · battery 0 | a write started late and cut by the 8 s reset | OPEN C-8 (working position 4 s) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010804-1 | Power key held through a boot | PLAYON keeps EN high; the 8 s timer runs from the press; a power-off "at 2 s of hold" may start before hand-over completes; anything held at boot is ignored until it has been read released once, and no flash write starts before that (C-51, [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md)) | T.09.157-E (keys held through boot) |
| E.010804-2 | USB plugged with the board off | VBUS in the OR boots the board → a charge state, never playback with the amplifier on | — |
| E.010804-3 | USB unplugged on the charge screen | EN loses VBUS; POWERHOLD keeps the board on if driven high: decide explicitly (power off after 2 s, as stock) | — |
| E.010804-4 | Cable pulled at low battery | body-diode dip § 3.5; a reset here is a brown-out; boot handles a half-written settings slot | T.01.804-W |
| E.010804-5 | Cell over-discharged (protection open) | nothing powered until USB; trickle at I/10 below 2.9 V; first boot on USB: RTC VL = 1, PMU-SRAM empty; no UI with the amplifier on until V_bat > 3300 mV | — |
| E.010804-6 | Protection over-current trip under a short (a damaged headphone cable shorting the amplifier output) | the cell disconnects for a moment; all rails collapse: same as an 8 s cut; boot must cope | — |
| E.010804-7 | USB arrives while POWERHOLD is high | diode-OR: no conflict | — |
| E.010804-8 | The DAC's VD dips below 0.95 V | the DAC returns to reset values (muted, −60 dB, blocks powered down): a safe failure direction; re-init by the configuration check at the next level change or unmute (C-16) | — |
| E.A10804-9 | Brown-out that leaves a valid-looking record (a sag rewrites the reset-evidence record as well-formed garbage, or the record survives a short cut) | the reset classifier must not count such a reset as an unrecorded crash; the classification rule: [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) | T.01.806-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010804-1 | Turn off POWERHOLD's pad pull-down while it is driven high | 79 µA typ (49-100 µA) at 3.3 V | RAM 0 · code ≈ 8 B (one masked GRF write) · cycles ≈ 10 once · battery −79 µA; loses the safe default if GPIO resets but GRF does not | [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) (first set-up of board lines) | PENDING T.01.806-W |
| O.010804-2 | RTC CLKOUT off (register 0Dh = 0) | 0.3 µA in the off state (≈ 1-3 % of the off drain) | RAM 0 · code ≈ 20 B (one I2C write) · cycles one transfer at boot · battery −0.3 µA | C1.01.35 Clock chip (AT85163S on I²C bus 0) | WORKING |
| O.010804-3 | Switch consumers off while playing (DAC blocks, amplifier, panel, backlight, Bluetooth, storage clocks) | mA-scale each | per lever; latency and pop risk | C4.02.01 Ranked levers | WORKING |
| O.010804-4 | Charging while playing | None: the linear charger sets its own current ([A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md)) | — | — | None: no lever |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010804-1 | the sector being programmed and possibly the card's mapping | brown-out during an SD-NAND or card write (cable removal at a low cell, 8 s cut, protection trip) | afterwards only: record CRCs | redundant copies, logs (C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move) | R.010804-1/4/6 |
| C.010804-2 | SD transfers, IO levels | slow sag leaving the 3.3 V IO rail below 2.97 V while the core runs (no BOD) | rising CRC error rate; battery near cut-off | stop writes | R.010804-2 |
| C.010804-3 | data written during the sag | logic out of specification before the regulator collapses (case (b) of § 3.6) | record CRC + sequence; clean-shutdown mark | discard | R.010804-3 |
| C.010804-4 | DAC configuration (safe direction) | VD below 0.95 V → DAC POR | register read-back at the next level change, before unmute or in silence (never periodically during music, C-16) | re-init | C10.05.03 Configuration scrubbing |

## 8. Protection and security

- **Hostile or broken charger (VBUS above spec):** protection is the charger's input limit and whatever sits in front of the SoC's VBUS ball;
  software cannot react faster than hardware.
- **Voltage glitching (attacker class K7 on BAT+ or VBUS):** with no on-chip BOD a short dip can corrupt execution without resetting the
  chip; the chip offers no defence; a music player holds little worth this (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter). Detection only.
- A hostile USB host cannot switch the player off, nor on except through VBUS (which only powers it).
- POWERHOLD (GPIO2_6) reachable by native code or DMA powers the player off on battery (power and battery lines;
  **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): GPIO2 belongs to the kernel with one writer ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md)).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Watchdog reset on battery: reboot or power-off? | **T.01.806-W**: cable out, key released; an image writes a boot counter to PMU-SRAM, starts the watchdog in reset mode (≈ 3 s) and stops kicking | either the image boots again with counter + 1, or the player is off | a hang with the backlight on > 10 s (no reset on this path) | R.010804-5; crash-record design |
| Cable pull at a low cell: brown-out? | **T.01.804-W**: at 3.55-3.60 V with music, pull the cable 10 times; the image counts boots and logs the minimum battery code in the 2 ms after VBUS falls; one more run at ≈ 3.85 V | no reset; minimum code dips ≤ 1-2 LSB | a reset (boot counter + 1, no clean-shutdown mark) | R.010804-4 (C-40) |
| Is the DAC's VP on VSYS or a regulator? | **T.01.809-C**: continuity (power off) from CS43198 pin 26 (VP) to BAT+/Q1 drain vs regulator outputs | VP on VSYS (≈ BAT+ through Q1) | VP on a fixed rail: the battery dependence of HV_EN disappears | § 3.3 second reason |
| Which part makes which rail? | **T.01.811-C**: continuity of U12-U16 outputs | rails identified | — | § 3.1 factors, § 3.3 dropout term |
| Clean undervoltage reset or out-of-spec execution? | **T.01.114-B** (bench supply on the battery pads) | clean reset, no pattern error before | pattern errors first | R.010804-3 |

## 10. Cross-links

- **Up:** [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md) — which parts might make which rail, and the one margin table of § 3.3; [A3.14.02 Hold-up time and the missing brown-out detector](../../board/14-regulators-and-rails/02-hold-up-and-no-bod.md) — hold-up and the missing
  brown-out detector on this board; [A3.00.05 Power tree](../../board/00-board/05-power-tree.md) — the power tree; [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) — the cell's loaded voltage and R_path.
- **Down:** C4.04.01 Battery cut-off and the write fence — the cut-off that R.010804-2 bounds; C4.04.04 Current peaks on a low or cold cell — staggered peaks and the write fence; C4.05.02 The power-off sequence — the
  power-off sequence; C4.05.03 Power-off is a request — power-off as a request; C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move — crash consistency instead of a power-fail warning;
  C6.01.08 Write admission and fences — write admission and the VBUS blackout (C-40); C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running — the Power-hold write fence (C-8); C10.01.01 Brown-out —
  what a brown-out does; C10.01.02 Power loss at every point — power loss at every point; C10.01.04 The eight-second cut, as a fault — the 8 s cut; C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input — the 8 s wall seen from the
  key; C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — reset evidence that may not survive.
- **Sideways:** [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](02-capacity-math.md) — the battery arithmetic of both regulator types; [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) — why fixed VDD makes cycles the only energy
  lever; [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — corners of supply and temperature; R1.01.08 C-8 The Power-hold write fence: 4 s, 4.8 s bound or 5 s — conflict C-8; R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — conflict C-12; R1.01.40 C-40 The 100 ms write blackout around VBUS edges: when it applies —
  conflict C-40.

## 11. Sources

- RKNanoD DS V1.8 t2-2, t2-6, t3-1, t3-2, t3-3, § 1.2 (electrical tables preliminary); RKNanoD TRM V1.0 §§ 3.4, 3.8, fig. 3-5, 3-7, ch. 4;
  CS43198 DS1156F2 § 4.3, t3-2, t3-3, t3-16, t4-2, fig. 2-1; JD9853 Preliminary V1.01 § 10.3.1; ALC5686-CG Rev 0.10; USB 2.0 § 7.2.1;
  typical LDO and buck datasheets; AO3415 and B5819W class datasheets; munix@8e4d7b4 services/power/include/munix/battery.h; REC:M5,
  REC:M5b, REC:M12b.
