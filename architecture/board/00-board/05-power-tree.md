# A3.00.05 Power tree

> A3.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does energy flow from the cell (or USB) to each rail, what holds the board on, and which bounds follow for software?
**Answer:** cell (1200 mAh, 4.35 V class) → protection strip (DW01 + 8205 class) → BAT+ → P-FET Q1 (AO3415?) → VSYS, with USB
feeding VSYS through a Schottky (B5819W?) and a linear charger (SC70562B?) charging the cell; the regulators' enable is a diode-OR
of PLAYON (wheel push), POWERHOLD (GPIO2_6) and VBUS; two switchers and three LDO-class parts make the 3.3 V, 1.2 V and 1.8 V rails
(which part makes which rail is unknown). An external part cuts power ~8 s after Power is pressed. The SoC has no voltage control
(no DVFS) and no brown-out detector. Bounds: at the 3,450 mV loaded cut-off the 3.3 V IO rail keeps 0.30 V (new cell) /
0.15 V (aged or cold) of margin in a 0.3 A peak, so **the 3450 mV loaded cut-off must not be lowered**; rail hold-up after a cut ≈ 73 µs, so **no
power-fail rescue of a write**; a 0.6-0.7 V dip on VSYS when USB leaves a low cell.
**Status:** WORKING (topology inferred from parts and the reference board; nets untraced); the write fence WORKING C-8.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030005-1 | Cell `923033`, 3.8 V nominal, 1200 mAh, 4.56 Wh, Li-polymer, soldered, three wires (red BAT+, black BAT−, white NTC); 3.8 V nominal = 4.35 V charge class; a full cell reads 4.29 V on battery, 4.30 V with the cable | [M photo (label); S charge class from relatives; M battery reading, project notes] | `BOARD:recon` · `NOTES:research` |
| F.030005-2 | Protection strip on the cell: two 3+3-lead packages (protection IC + dual MOSFET by layout), resistors `101`, `201`/`102`, empty footprints ⇒ DW01 + 8205 class by layout only | [M photo; S class; U part] | `BOARD:recon` · `NOTES:research` |
| F.030005-3 | The board's charger is U11, the candidate SC70562B; as a board fact it charges the cell from VBUS without any SoC line (its EN has an internal pull-up), reports on STAT (GPIO2_3, open drain) and limits its own current; the candidate's figures (4.35 V ± 1 %, ≤ 800 mA by 1000/RISET, trickle below 2.9 V, restart 120 mV low, VINDPM 4.45 V, foldback at 120 °C, NTC window, 0.25 µA battery drain, no timer) are U11's own facts in A3.12.01 | [D from F.031201-2 / -3 / -4 / -5] | `DS:SC70562x` · `BOARD:recon` |
| F.030005-4 | Power path: Q1 `AFCP` = AO3415 20 V P-MOSFET at BAT+ (pin 3 toward BAT+ by copper, medium); D1-D3 `SL` = B5819W 40 V 1 A Schottky; D3 in one column with Q1, R3 `0` and U15 along the top edge ⇒ the common "USB feeds the system through a diode, a P-FET connects the cell" load-sharing circuit | [M photo; S marking lookup; D topology, not traced] | `BOARD:recon` · `NOTES:research` |
| F.030005-5 | Power latch: regulator enable = diode-OR of PLAYON (key), POWERHOLD and VBUS on the reference board (schematic sheet 22 p. 8); on this board VBUS alone powers it (charge-screen boot), the loader raises POWERHOLD first thing, the wheel press is PLAYON | [V EVK schematic sheet 22 p. 8; M REC:M5 2026-11-29; M REC:M5b 2026-11-29; S loader notes] | `EVK:rknanod` · `REC:M5` · `REC:M5b` · `NOTES:loader-recovery` |
| F.030005-6 | Long-press cut: an unknown part outside the SoC; cuts power ~8 s after Power is pressed, repeats ~10.5 s apart while held, also under the loader; clears PMU_SYS_REG3 and PMU-SRAM (power-on class); the vendor spec says "Long Press the Power Button to Reset"; the reference board has no such timer | [M 2026-11-18 (project notes; the cut's home A3.11.02); V vendor spec image; V EVK schematic (absence)] | `NOTES:hardware` · `VENDOR:hidizs-ap30` · `EVK:rknanod` |
| F.030005-7 | Switching regulators: U13 `06T2` (SOT-23-6) + L1; U14 `DP1 165` + L2 + L3; U21 = inductor at the ALC5686's buck pin. Linear: U12 `S2ZQ`, U15 / U16 `D00HAV` (SOT-23-5). Roles [U]. No PMIC | [M photo; U roles] | `BOARD:recon` · `NOTES:research` |
| F.030005-8 | The board must supply the SoC with a 1.2 V class logic rail (the SoC's 1.08 / 1.2 / 1.32 V, abs max 1.32: A2.00.01) and, per IO domain, a 3.3 V class (2.97-3.6 V) or 1.8 V class (1.62-1.98 V) rail (A2.06.06), plus the 1.2 V and 3.3 V analog supplies (PLL, ADC, USB, ACODEC; A2.06.06) | [D from F.020001-13, F.020606-3, F.020606-9] | `DS:RKNANOD-1.8` |
| F.030005-9 | The board must supply the DAC's VA, VCP, VD, VL from one 1.8 V class rail (1.66-1.94 V; A3.01.02) and its VP from a rail ≥ 3.3 V whenever HV_EN = 1 (stock sets HV_EN = 1; A3.01.04) | [D from F.030102-10, F.030104-17; V stock V1.7.8 (HV_EN = 1)] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030005-10 | The other loads on the rails: the ALC5686 makes its own rails from its VBUS pin (3.0-5.5 V; A3.03.02); SD NAND and microSD need VDD 2.7-3.6 V with no 1.8 V signalling here (A3.05.01, A3.06.01); the RTC runs down to ~1.0 V on its relatives (A3.15.01); the backlight is 4 white LEDs in parallel, Vf 3.0 V typ / 3.2 V max at 60 mA (A3.08.01); the panel's bus timing is specified at IOVCC 1.8 V (A3.07.05) | [D from F.030302-2, F.030501-24, F.031501-7, F.030801-1, F.030705-1] | `DS:ALC5686-R0.10` · `DS:TM3F-V1.5` · `DS:PCF8563-R11.1(rel)` · `DS:JD9853-V1.01` |
| F.030005-11 | Path resistance cell + protection + wires ≈ 0.15 Ω: 3789-3803 mV without, 3912-3930 mV with the cable (~125-140 mV over a ~0.9 A step); ×1.5 per 10 °C colder; ≈ ×2 after ~100 cycles (low-frequency part) | [M REC:M5 2026-11-29 run R1; D; S TI SLYP819 for the temperature and ageing factors] | `REC:M5` · `NOTES:research` |
| F.030005-12 | Average playback current ≈ 115 mA (1200 mAh / 10-11 h, reviewers) | [S reviews; D] | `NOTES:research` |
| F.030005-13 | 3450 mV under ~115 mA ≈ 2 % left, 3350 mV ≈ 1 %; the curve falls off a cliff below 3640 mV (5 % → 2 % is 180 mV); warning at 3620 mV ≈ 5 % ≈ 30 min | [D from the cell curve, A3.13.01] | `NOTES:research` |
| F.030005-14 | The SoC's VBUS ball (K4) is rated 5 V absolute maximum (A2.20.06); a USB source may deliver 5.25 V steady and more in a hot-plug transient; software sees only GRF_SOC_USB_STATUS bit 1 (B-session valid) | [V RKNanoD DS V1.8 table 3-1; V USB 2.0 § 7.2.1; V TRM V1.0 ch. 4; M REC:M5 2026-11-29] | `DS:RKNANOD-1.8` · `SPEC:USB-2.0` · `TRM:RKNANOD-1.0` · `REC:M5` |
| F.030005-15 | GPIO direction resets to input on a power-on reset; pad A1 (POWERHOLD) has a pull-down of 33 / 42 / 68 kΩ at 3.3 V | [V RKNanoD DS V1.8 § 1.2, table 2-2 ball A1, table 3-3 Rpd] | `DS:RKNANOD-1.8` |
| F.030005-16 | SD-NAND write busy phase 1-95 ms (one 2-sector commit incl. read-back: 1.13 ms best, ~6 ms average, 95 ms worst) | [M REC:M12b 2026-12-27] | `REC:M12b` |
| F.030005-17 | No on-chip brown-out detector and no BOR/LVD register; the only power-on reset is the external NPOR pin | [V TRM V1.0 § 3.4, § 3.8 (absence)] | `TRM:RKNANOD-1.0` |
| F.030005-18 | Nothing on the SoC sets any regulator output: no DVFS is possible | [V TRM V1.0 ch. 3-5 (absence)] | `TRM:RKNANOD-1.0` |

## 3. Derivation
**D1 — rails that must exist.** From F.030005-8..10: VSYS (battery or USB; feeds VP, the charger's load side, the backlight),
3.3 V (SoC 3.3 V parts, SD NAND, microSD), 1.2 V (core, PLL, USB digital), 1.8 V (the DAC's VA/VD/VL/VCP, possibly some IO
domains). Two switchers + three LDOs are enough parts; **which makes which rail is [U]** (T.03.035-C) [D].

**D2 — the latch.** Model:
```
  key (wheel press) ──┬──────────────► GPIO2_5 (PLAYON, input)
                      └──|>|──┐
  GPIO2_6 (POWERHOLD) ──|>|───┼──► EN of the regulators ──► rails ──► SoC
  VBUS ─────────────────|>|───┘
  ~8 s timer (part unknown) ─────────► pulls EN low or cuts the supply [U how]
```
Consequences: (a) the SoC cannot switch itself off while VBUS is present [V EVK schematic; M REC:M5b: power-off with USB goes to the
charge screen; stock does the same]; (b) nor while the key is held [M REC:M5b run R1: the board stays on while the wheel is held and
drops when it is let go]; (c) POWERHOLD is a GPIO: after any reset that resets GPIO2's direction register it falls to the
pull-down until software drives it again (the loader does so first) [V F.030005-15]; (d) the 8 s cut cannot be disabled, but
PLAYON is high the whole time: a warning [M; D].

**D3 — does a watchdog reset on battery keep the board on?** On battery, key released, the board stays powered only if the enable
node stays above threshold from the moment POWERHOLD stops being driven until the loader drives it again. t_gap = t_reset_tree +
t_ROM + t_loader_to_main; the reset tree is ~160 µs (1.3 µs + 138 µs + 21.3 µs, TRM V1.0 fig. 3-7, § 3.8; the tree's own home
is A3.14.02); ROM + loader to its main loop is [U] (ms at least). During t_gap POWERHOLD is an input with its pull-down (42 kΩ typ,
33-68 kΩ) **if** the watchdog resets GPIO2's direction; the enable node decays with τ = (R_pd ∥ R_ext) · C_EN [U both]; the slow
corner is R_pd = 68 kΩ. If GPIO2 (PMU domain) is not reset by the watchdog, POWERHOLD stays high and the question disappears;
it is not: GPIO2's levels (and the GRF) were measured kept across a watchdog reset (REC:T40), the stock handler's side of C-21.
Prediction: a reboot on battery, not a power-off (T.03.011-W confirms at board level). Both are safe for data if the
flash is idle when the watchdog fires; they differ for the listener and for crash records. Test T.03.011-W.

**D4 — lowest usable battery voltage.** The binding limit is the SoC's 3.3 V IO class, VCC ≥ 2.97 V (F.030005-8; storage parts need
only 2.7 V). The one formula and margin table for this bound live in [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md)
(D2): with the measured loaded cut-off 3,450 mV at ≈ 115 mA as the reference, V_rail,peak = 3,450 − (I_peak − 0.115) · R_path − V_do
leaves **0.30 V** of margin with a new cell (R_path 0.15-0.20 Ω, V_do 0.15 V) and **0.15 V** with an aged or cold one (0.45 Ω, 0.25 V) at a
0.3 A peak [D; conditions: the 3.3 V rail is a linear regulator from VSYS (U), I_peak ≈ 0.3 A (U: SD write 80 mA + backlight 80 mA + core +
amplifier)]. So the 3,450 mV loaded cut-off must not be lowered without the rail mapping (T.03.035-C). An at-rest reading overstates the
loaded voltage by I · R_path, so the threshold is measured under a typical load [D]. (Open-circuit floors such as 3.17 / 3.36 V
are not comparable with a loaded reading.)

**D5 — a second, independent reason for 3.45 V (the DAC's VP).** With HV_EN = 1 the DAC needs VP ≥ 3.3 V (F.030005-9). If VP sits on
VSYS (the pin's role as the battery supply in the DAC's sheet suggests it; this board's wiring [U], T.03.014-C), VP ≈ V_bat −
I·R_Q1 (R_DS(on) ≈ 0.05 Ω [S]); at the 3.45 V cut-off VP ≈ 3.44 V: 140 mV to spare. Below 3.3 V the DAC's internal VP LDO drops out
and peaks above −11 dBFS can clip (the DAC's own fact, F.030104-17 in A3.01.04) [D]. The level consequence is used in
C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20.

**D6 — hold-up: nothing can be finished after the supply goes.** t_hold = C_rail · (V_nom − V_min) / I_load; 3.3 V rail, C = 22 µF
[U typical], V_min 2.97 V, I = 100 mA ⇒ 22e-6 × 0.33 / 0.1 = **73 µs**; 100 µF ⇒ 0.33 ms (the formula's home: A3.14.02). An
SD-NAND write busy lasts 1-95 ms (F.030005-16). So no power-fail detection can save a write in progress: integrity must come from
write ordering and redundant copies (storage and boot parts), not from a warning. The only early warnings are behavioural: low
battery, VBUS falling on a low cell, PLAYON held towards the 8 s cut [D].

**D7 — cable-removal dip.** In the diode / P-FET circuit, when VBUS goes the P-FET's gate must discharge before it turns on;
meanwhile the load runs through its body diode: VSYS ≈ V_bat − 0.6-0.7 V [S]. At V_bat = 3.6 V VSYS ≈ 2.9-3.0 V; through an LDO
the 3.3 V rail sits ≈ 2.7-2.9 V, **below 2.97 V**, for the dip. Duration τ_gate = R_gate · C_iss [U: C_iss ~1 nF class for an
AO3415; R_gate unknown]: 100 kΩ ⇒ 0.1 ms, 1 MΩ ⇒ 1 ms, plus VBUS decay on the input capacitors. Rail capacitors cover a 0.1 ms
dip at 100 mA only if C_rail ≥ 0.1e-3 × 0.1 / 0.33 ≈ 30 µF. Without the I·R term the risk window lies below
V_bat = 2.97 + V_diode + V_do: ~3.7 V only for an ideal regulator (2.97 + 0.7, V_do = 0), **~3.8-3.9 V** with V_do = 0.15-0.2 V
(3.82-3.87 V at a 0.7 V diode); with the I·R term (≈ 0.14 V) and V_do = 0.2 V it reaches **~3.9 V** (2.97 + 0.2 + 0.14 = 3.31, + a 0.6 V
diode) [D]. (Until 2027-01-01 the first figure was given as ~3.7 V with V_do in the formula.) So the blackout of R.030005-4 applies at every
battery level (C-40). This also explains why a full cell reads the same with and without the cable: no charge current, the
system is not on the cell [M]. Test T.03.012-W.

**D8 — off-state drain and shelf time.** "Off" = regulators disabled; the loads on the cell remain:

| load on the cell while off | current | mark |
|---|---|---|
| protection IC (DW01 class) | ~3-6 µA | [S; U part] |
| charger battery drain (the candidate, no input) | 0.25 µA | [D from F.031201-3 (for the candidate)] |
| RTC, CLKOUT on / off | 0.55 / 0.25 µA | [S rel (A3.15.01); U on the cell] |
| battery divider 200k + 200k on BAT+ unswitched | 4.2 V / 400 kΩ = 10.5 µA | [D from the reference board's values; this board U] |
| DAC VP in "off" (RESET low, other supplies 0) | 6 µA, if VP sits on VSYS/VBAT before the latch | [D from F.030111-3; wiring U] |
| regulator shutdown currents | ~0.1-1 µA each, if on the cell | [S; U] |
| JieLi chip, if supplied from the cell and only "enabled" by GPIO2_7 | [U] | |
| **sum (estimate)** | **≈ 15-25 µA** | [D] |

T_shelf = Q_reserve / I_off: after an automatic power-off at 3.45 V ≈ 2 % = 24 mAh remain ⇒ 24 mAh / 20 µA = 1200 h ≈ **50 days**
until the protection IC disconnects (DW01-class over-discharge ~2.4-2.5 V [S]), shortened by self-discharge of a few % per month
(at 3 %/month of 1200 mAh ≈ 36 mAh/month, the 24 mAh reserve alone lasts ~3 weeks even at zero drain) [S; D]. A full cell:
1200 mAh / 20 µA ≈ 7 years from drain alone, well under that with self-discharge; the vendor's "Standby 60 days" cannot mean "off"
[D]. **The cut-off is also a shelf-life parameter**: lowering it gains minutes of play and costs weeks before the cell drops into
protection (after which the RTC loses time if it is on the cell side and the cell ages faster) [D].

**D9 — VBUS at the SoC ball.** 5 V abs max vs up to 5.25 V steady plus transients ⇒ the board needs a series resistor or divider in
front of K4 [D]; software cannot help.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030005-1 | "Power off" can succeed only without VBUS and PLAYON: software that drops POWERHOLD must then keep a safe idle state (backlight off, muted, amplifier off, no writes) until the power actually goes, and re-evaluate on every VBUS / PLAYON change (home: C4.05.03 Power-off is a request) | D2 | 0 · ~50 B (the idle loop) · 0 · the idle current until VBUS / the key goes | "off" with USB leaves a live system in an undefined state | SETTLED (forced by D2, REC:M5b) |
| R.030005-2 | Software never lowers the loaded cut-off below 3450 mV and measures it under a typical load; warning at ≥ 3620 mV (home: C4.04.01 Battery cut-off and the write fence) | D4, D5, D8 | 0 · ~40 B of constants and a mean · one ADC sample per period (priced in C4.04.01) · 0 | brown-out of the IO domain, DAC clipping; weeks of shelf life | WORKING C-12 |
| R.030005-3 | No "finish the write when power fails" logic: every persistent update must be safe against a cut at any instant (home: C6.01.02 The torn-write model and the damage radius) | D6 | 0 (the cost sits in the ordering and copies of the storage part) | torn data believed safe | SETTLED (forced by F.030005-16, F.030005-17) |
| R.030005-4 | After **either** VBUS edge, at any battery level, no flash or card write starts for 100 ms; a write already in flight finishes (home: C6.01.08 Write admission and fences) | D7; C-40 | 0 · ~20 B · one timestamp per VBUS edge · 0 (at most a 100 ms delay of a write) | a torn write during the dip | WORKING C-40 |
| R.030005-5 | The 8 s cut cannot be stopped: software must have no write open when it lands. Working fence: power-off starts at ≤ 2 s of continuous PLAYON; no microSD write starts after that decision; from 4 s no new write of any kind, sound muted, amplifier off (home: C6.01.08 Write admission and fences, C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input) | D2 (d); the bound t_start < 4.8 s | 0 · ~30 B · a key-held timer · 0 | a write cut by the 8 s timer | WORKING C-8 |
| R.030005-6 | The watchdog is expected to reboot on battery, not to power off (GPIO2 kept, REC:T40), but until T.03.011-W confirms it at board level: crash records go to PMU-SRAM before the risky step and may be lost; "no record" never means "no crash" (home: C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM) | D3; C-21 | 0 · 0 · 0 · 0 (an interpretation rule) | a wrong reset diagnosis | OPEN C-21 |
| R.030005-7 | Charging needs no software: software never drives GPIO1_0 or any charger-related line without a measured reason and keeps GPIO2_3 an input | F.030005-3 (EN pull-up); charging works with GPIO1_0 never driven | 0 | contention or a charger side effect | SETTLED (forced by F.030005-3) |
| R.030005-8 | No voltage control exists: no DVFS design; the energy levers are frequency, gating and switching consumers off | F.030005-18 | 0 | design effort on an impossible lever | SETTLED (forced by F.030005-18) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030005-1 | Power key held through a boot | PLAYON keeps EN high; the 8 s timer runs from the press; the held key is ignored, and starts no write, until it has been read released once (C-51, release-based); stock's 2 s power-off may run before the hand-over completes | T.03.013-W |
| E.030005-2 | USB plugged with the board off | VBUS in the OR boots the board: boot to a charge state, never to playback with the amplifier on | — |
| E.030005-3 | USB unplugged on the charge screen | EN loses VBUS; POWERHOLD keeps the board on if driven: decide explicitly (stock: power off after 2 s) | — |
| E.030005-4 | Cable pulled at low battery | body-diode dip (D7); a reset here is a brown-out: boot must handle a half-written settings slot | T.03.012-W |
| E.030005-5 | Cell over-discharged (protection open) | nothing powered until USB; the charger trickles below 2.9 V; first boot: RTC VL = 1, PMU-SRAM empty; no UI with the amplifier on until V_bat > the boot threshold | — |
| E.030005-6 | Charger stops on temperature | STAT open with USB present and V < 4.2 V: show "not charging", not "full" | — |
| E.030005-7 | Protection overcurrent trip (e.g. a damaged headphone cable shorting the amplifier) | the cell disconnects, rails collapse: like an 8 s cut, boot copes | — |
| E.030005-8 | Battery reading on USB | inflated by charge current × R_path (~100-140 mV): never decide cut-off or level while charging | — |
| E.030005-9 | USB arrives while POWERHOLD is high | diode-OR, no conflict | — |
| E.030005-10 | Repeated watchdog resets on battery | if each is a power-off, a boot loop cannot drain the battery; if each reboots, count boots in PMU-SRAM and stop after N with the amplifier off | T.03.011-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030005-1 | RTC CLKOUT off (register 0Dh = 0) | 0.3 µA off-state (≈ 1-2 % of the off drain) | 0 · ~8 B · one I2C write at RTC set-up · − 0.3 µA | medium (relative's figure; RTC on the cell [U]) | [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) | none yet (the RTC driver is not written) |
| O.030005-2 | POWERHOLD pull off while driven | 79 µA (3.3 V / 42 kΩ) | 0 · ~8 B · one GRF write · would lose the safe default only if GPIO2 reset while the GRF did not, which the watchdog does not do (REC:T40) | medium | met for the watchdog (REC:T40); C4.02.06 decides | C4.02.06 Pin table |
| O.030005-3 | Charging while playing: nothing to gain (the linear charger sets its own current) | — | — | high (the candidate's behaviour, A3.12.01) | — | none (no lever) |
| O.030005-4 | Switching consumers off while playing (DAC, amplifier, panel, backlight, Bluetooth, SD clocks) | mA each | latency, pop risk | — | A3.00.10 | C4.02.01 Ranked levers |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030005-1 | the sector being programmed, possibly the controller's mapping (SD NAND or card) | brown-out during a write (cable removal at a low cell, the 8 s cut, a protection trip) | only afterwards: record CRCs, read-back | redundant copies, A/B stores | R.030005-3 / -4 / -5 |
| C.030005-2 | SD transfers, IO behaviour | a slow sag stopping just above dropout: 3.3 V IO below 2.97 V while the 1.2 V core runs (no BOD): weaker outputs, shifted thresholds, CRC errors | a rising CRC error rate; battery near cut-off | — | R.030005-2 keeps the system out of the region |
| C.030005-3 | DAC registers | VD dips below the DAC's POR level: it returns to reset values (muted, all blocks down) | read-back mismatch at the next level change, NAK | full re-init ([A3.01.10 CS43198: faults, and scrubbing by read-back](../01-cs43198-dac/10-faults-and-scrubbing.md)) | — (safe failure direction: silence) |

## 8. Protection and security
- A hostile or broken charger (VBUS above spec): protection is the charger's input limit and whatever sits in front of K4;
  software cannot react faster than hardware [D].
- Voltage glitching (attacker class K3 or above, on BAT+ or VBUS): with no on-chip BOD a short dip can corrupt execution without
  resetting the chip [D from F.030005-17]; the chip offers no defence; a glitched write persists in flash. Whether it matters:
  C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter — the glitching threat and its
  limits.
- A hostile USB host cannot switch the player on or off except by VBUS, which only powers it [D].
- Lasting harm through the power path: none reachable by software except driving GPIO2_3 / GPIO1_0 against the charger
  (R.030005-7; C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software
  — what software could do to the cell and charger) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable for good:** GPIO2_3 or GPIO1_0 driven as outputs against the charger's lines fight its drivers, which can damage the charger or the pads; only native code built into the image can do it, and MUNIX's pin service refuses directions the board file does not list.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Watchdog on battery: reboot or power-off? | T.03.011-W | either, repeatably | a hang > 10 s with the backlight on | R.030005-6, crash records, C-21 |
| Cable-pull brown-out at a low cell | T.03.012-W | no reset, the minimum code dips ≤ 1-2 LSB | a reset (boot counter + 1, no clean mark) | R.030005-4, C-40 |
| 8 s cut spread | T.03.013-W | 8 s ± < 1 s | spread > 2 s or < 6 s | R.030005-5 fence, C-8 |
| VP on VSYS or a regulator? | T.03.014-C | on VSYS (≈ BAT+ via Q1) | a fixed rail | D5, A3.01.04 |
| Rail mapping, latch EN node, NTC path | T.03.035-C | each regulator mapped | — | D1 |
| Battery ADC reference | T.03.024-W | ∓4 % shift with the trim | no change ⇒ the ADC is rail-referenced and cannot see its own supply sag | C-12 |
| What a watchdog reset keeps: answered for the GRF and GPIO2 (kept, REC:T40); left: GPIO0/1 and the CRU | T.03.015-W (narrowed) | GPIO0/1: no prediction | — | D3, O.030005-2 |

## 10. Cross-links
- [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../../physics/08-energy-storage-and-heat/01-li-ion-cells.md) — the cell physics behind F.030005-11.
- [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../../physics/08-energy-storage-and-heat/04-regulators.md) — the laws behind D4, D6, D7.
- [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../../chip/05-pmu/04-sys-reg-boot-markers.md) — what the 8 s cut clears.
- [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) — the latch circuit in detail.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the cut's measurements.
- [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) — the charger candidate's figures.
- [A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md) — the curve behind F.030005-13.
- [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) — the protection strip.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — peaks and cold cells.
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the regulators and their rails.
- [A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md) — hold-up and the reset tree.
- C4.04.01 Battery cut-off and the write fence — the cut-off rule that uses D4 / D5.
- C4.05.03 Power-off is a request — how power-off handles VBUS and PLAYON.
- C10.01.01 Brown-out — the brown-out fault and its handling.
- C10.01.04 The eight-second cut, as a fault — the cut as a fault.
- C6.01.08 Write admission and fences — the write fences of R.030005-4 / -5.
- [A3.00.06 Resets and safe states](06-resets-and-safe-states.md) — what each reset leaves.
- [A3.00.12 Hot-plug events](12-hot-plug.md) — VBUS and plug events.
- R1.01.08 C-8 The Power-hold write fence: 4 s, 4.8 s bound or 5 s — the fence conflict.
- R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — the threshold conflict.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5 (lists TM3F04GUAI), sha256 3b882705…1d40 |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative of the AT85163S ([S rel]); with HT85163A and HGSEMI PCF85163 sheets (relatives) |
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11), sha256 468044ed…90df; § 9.1.2 vendor commands "TBD" ([V prelim]) |
| `SPEC:USB-2.0` | USB-IF Universal Serial Bus Specification Revision 2.0 (2000-04-27) with errata, sha256 d39698a3…1f89f61 |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
| `REC:M12b` | device record M12b "M12b: settings store, the first flash writes", run 2026-12-27; munix docs/m12b.md @8e4d7b4 (public) |
