# A3.12.01 Charger: identity and behaviour

> A3.12.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** Which charger is on the board, how does it behave, and what can software control?
**Answer.** U11 (8 gull-wing leads, right behind the battery pads) is most likely a Southchip SC70562B-class linear Li-ion charger
(B = 4.35 V float, which this cell needs); the identity stays unknown because the sheet lists only a DFN2×2-8 package. If it is that
part: current set by one resistor (1000 / R_ISET, ≤ 800 mA), trickle at 1/10 below 2.9 V, CV at 4.35 V ± 1 %, end at 1/10, restart 120 mV
low, input-voltage loop at 4.45 V, die-temperature fold-back at 120 °C, NTC window, EN pulled up (charges without the SoC), STAT open
drain, no timer. Software has no control over the charge current (no I²C, no known control line), so it cannot keep the USB 100 mA
pre-configuration limit. Being linear, the charger is thermally limited to about 0.55-0.72 A, so its current rises during CC as the cell
voltage rises, and a full charge takes 1.75-2.5 h, not "about 1 h".
**Status:** WORKING (identity unknown, candidate numbers from its sheet; no code may depend on the part).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031201-1 | U11 marking read as `705628` / `70562B` / `70562A` (last glyph unsure) over `B1KUR` (first and last glyphs cut by glare on later photos); 8 gull-wing leads, 4 + 4 (MSOP-8 / SOP-8 / TSOT-23-8 class), pin-1 dot; top-left corner of side A, right behind the battery pads J6 | [M photo] | `BOARD:recon` |
| F.031201-2 | Candidate **SC70562B** (the 4.35 V version): for = the number, B = 4.35 V (what the cell needs, A3.13.01), an NTC input (the board has an NTC pad), the STAT behaviour (A3.12.02); against = the sheet lists only DFN2×2-8 (2 × 2 × 0.75 mm) for all four versions A/B/C/D and no leaded package, and no marking table was found | [V DS:SC70562x § 2 p. 1, § 4 p. 2 for the candidate; U identity] | `DS:SC70562x` · `BOARD:recon` |
| F.031201-3 | If SC70562B: I_CC = 1000 / R_ISET (R_ISET 1.25-20 kΩ → 800-50 mA; 1 A with 1 kΩ "if the PCB thermal performance is good enough"; ± 9 % at 800 mA: 728-872 mA); trickle at I_CC / 10 while V_BAT is below the TC→CC threshold (2.8 / 2.9 / 3.0 V min / typ / max rising, 130 mV hysteresis; § 9.3.1 says "lower than 2.8 V"); termination at I_CC / 10 (0.085-0.115) after a 1 s deglitch; auto-restart 120 mV below the float after a 0.5 s deglitch; input-voltage loop (VINDPM) holds 4.45 V, drawing less from a weak port; thermal regulation at 120 °C die, shutdown at 150 °C (back at 130 °C); NTC window 45 % (hot) to 80 % (cold) of VIN, disabled below 5 %; EN internal 600 kΩ pull-up (charging runs without the SoC), EN low ≤ 0.4 V / high ≥ 1.3 V; battery drain 250 nA typ / 350 nA max without input; no charge timer in the sheet | [V DS:SC70562x § 6 p. 3, § 7.5 pp. 5-6, § 9.1 p. 7, § 9.3 p. 8, § 9.7-9.8 p. 9 for the candidate; U identity] | `DS:SC70562x` |
| F.031201-4 | If SC70562B: float 4.35 V, 4.306-4.393 V (± 1 %; § 9.1 says ± 0.8 %); the charge ends at 1/10 of the set current | [V DS:SC70562x § 7.5 p. 5, § 9.1 p. 7, § 9.3.3-9.3.5 p. 7-8 for the candidate] | `DS:SC70562x` |
| F.A31201-1 | If SC70562B, further figures: VIN operating 4.5-6 V, UVLO 3.55-4.1 V rising (500 mV hysteresis), input over-voltage lock-out 6.5-7 V rising (200 mV hysteresis), VIN abs max 26.5 V; charger on only while VIN − V_BAT > 100 mV (70 mV hysteresis); pass device 600 mΩ; input current 100 µA in standby after the end of charge, 40 µA shut down; BAT current 2 µA in standby at 4.2 V; soft start 100 µs; an ISET short clamps the current to about 850 mA; recommended junction ≤ 125 °C, ambient −40 to 85 °C; θ_JA 118 °C/W, θ_JC 25 °C/W (DFN2×2 on a 4-layer JESD51-7 board); STAT low ≤ 0.6 V at 5 mA; a second open-drain pin STDBY goes low at the end of charge | [V DS:SC70562x § 6 p. 3, § 7.1 p. 4, § 7.3 p. 4, § 7.4-7.5 pp. 5-6, § 9.9 p. 9 for the candidate; U identity] | `DS:SC70562x` |
| F.031201-5 | Charging works without the SoC ever driving GPIO1_0 (MUNIX never drives it), consistent with an EN pulled up inside the charger; GPIO1_0 stays on the board's never-touch list ("charge control") | [M REC:M5b 2026-11-29 (charging with MUNIX images); V munix@8e4d7b4 boards/ap30/board.toml `[board.never_touch]`, charger `blocked_pins`] | `REC:M5b` · `CODE:munix@8e4d7b4` |
| F.031201-6 | Stock drives GPIO1_0 high when no USB host answers within its detect window (then it starts its charge path; role unknown); driving GPIO1_0 high does not stop the sound | [V stock V1.7.8; M REC:T24 2026-12-27] | `STOCK:V1.7.8` · `REC:T24` |
| F.031201-7 | Stock forces GPIO1_0 = 0 in USB DAC mode and never reports "full" there; the reason is unknown. If GPIO1_0 were the candidate's EN, 0 would be its shutdown (charging off, STAT open), which would fit | [V stock V1.7.8; D reading, U wiring] | `STOCK:V1.7.8` · `DS:SC70562x` |
| F.031201-8 | Heat: (5.0 − 3.7) V × 0.8 A = 1.04 W, which at θ_JA 118 °C/W (the DFN2×2 figure) is a 123 °C rise: more than the 120 °C regulation point allows at any ambient | [D, § 3.1] | `DS:SC70562x` |
| F.031201-9 | A reviewer reports "full in about 1 h"; that does not fit even 0.8 A into 1200 mAh with a CV tail | [S review; D] | `NOTES:research` |
| F.031201-10 | VBUS starts the board (diode-OR of the regulator enable); the charger runs before any software starts, also in loader mode | [M device observation, project notes] | `NOTES:research` |
| F.031201-11 | USB charger-type detection is impossible from this board: the SoC documents no BC1.2 detection (its home: F.022006-15 in [A2.20.06 VBUS sensing](../../chip/20-usb-otg/06-vbus-sensing.md)) and the AP30 cannot read the USB-C CC lines | [D from F.022006-15; M board: no CC line to the SoC] | `TRM:RKNANOD-1.0` · `BOARD:recon` |
| F.031201-12 | Peak VBUS draw ≈ 0.8 A (charger, if set to 800 mA) + ~0.2 A (system, with load sharing) ≈ 1.0 A, whatever is configured or declared | [D] | `NOTES:research` |
| F.031201-13 | The power path beside the charger (Q1 P-FET at BAT+, D1-D3 Schottky diodes: the usual load-sharing circuit, not traced) is a board fact: see [A3.00.05 Power tree](../00-board/05-power-tree.md) | [D from A3.00.05] | `BOARD:recon` |
| F.031201-14 | Other unidentified power parts (`S2ZQ`, `06T2`, `D00HAV`, `DP1 165`; nothing in marking databases) are listed in [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) (F.031401-7/-8) | [U identities] | `BOARD:recon` |

## 3. Derivation
**3.1 Thermal limit.** A linear charger dissipates P = (V_BUS − V_BAT) × I_CHG. The thermally limited current is
I_max = (T_reg − T_amb) / (θ_JA × (V_BUS − V_BAT)). With T_reg 120 °C, θ_JA 118 °C/W, V_BUS 5.0 V [conditions: θ_JA of the DFN2×2 on a
4-layer test board, F.A31201-1; our leaded part on this board is U]:

| V_BAT | P at 0.8 A | rise at 0.8 A | I_max, 35 °C case | I_max, 25 °C case | state |
|---|---|---|---|---|---|
| 3.0 V | 1.6 W | +189 °C | 0.36 A | 0.40 A | regulating |
| 3.7 V | 1.04 W | +123 °C | **0.55 A** | 0.62 A | regulating |
| 3.8 V | 0.96 W | +113 °C | **0.60 A** | **0.67 A** | regulating |
| 4.0 V | 0.8 W | +94 °C | **0.72 A** | 0.80 A | regulating in a 30 °C case: 30 + 94 = 124 °C > 120 °C |
| 4.3 V (CV) | — | — | — | — | current already falling (CV) |

[D]. So at 4.0 V in a 30 °C case the charger is **already regulating** its junction temperature, not merely "at the limit"; 0.8 A is
reached only near the top or with a cool case. Board copper may lower θ_JA (perhaps 60-80 °C/W for a leaded package on a ground pour
[U]), reaching 0.8 A earlier. So the current **rises** during CC as V_BAT rises, the opposite of the textbook picture, and the case
temperature sets the charge time [D]. The thermally limited range used elsewhere is **0.55-0.72 A** (0.60 A at 35 °C and 0.67 A at 25 °C
for a 3.8 V cell).
**3.2 Charge time.** 1200 mAh at ≤ 0.55-0.8 A in CC plus a CV tail of 20-45 min (A3.13.01 § 3.3) → 1.75-2.5 h [D].
**3.3 The USB current limit cannot be kept.** (a) The charge current is set by a resistor and the charger's own loops (F.031201-3);
(b) software has no line that sets or stops it (GPIO1_0 unknown and never touched; EN pulled up, F.031201-5); (c) the charger runs
before software starts (F.031201-10). Then the draw before SET_CONFIGURATION exceeds 100 mA whenever the cell is below termination,
whatever software does [D]. Breaks if GPIO1_0 is a charge-enable or current-select line (T.03.250-B, which needs the DAC-mode exception).
**3.4 Software levers, all indirect.** Heat: the player's own ~0.5 W in the same case raises the charger's ambient; lowering it raises
I_max (§ 3.1). Weak port: with load sharing, I_charge ≈ I_port,max − I_system [D]. Hence a minimal charge path: lowest clock, screen off
after its timeout, core B off (the charge screen's home: D3.00.03).
**3.5 What the sheet's other figures mean on this board (if the part is the candidate).** The 100 mV VIN − V_BAT sleep threshold and the
600 mΩ pass device mean a port sagging towards V_BAT + 0.5 V under 0.8 A already limits the current before VINDPM does; the 6.5-7 V
input lock-out protects the charger from a bad adapter, not the other VBUS-fed chips (their own limits live in their homes) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031201-1 | Software that interprets the charger depends only on "linear, self-terminating, STAT low while charging", never on the part being an SC70562B | F.031201-2 | 0 · 0 · 0 · 0 | wrong behaviour on a different part | SETTLED (forced by F.031201-2) |
| R.031201-2 | No software drives GPIO1_0 or any other charger-related line without a measured reason; GPIO2_3 stays an input | F.031201-5, F.031201-6, F.031201-7 | 0 · 0 · 0 · 0 | unknown effect on charging | an open decision |
| R.031201-3 | Heat in the case lowers the charge current (§ 3.1), so any screen shown while charging costs charge time in proportion to its power (choice of what runs: D3.00.03 The charge screen: what namix shows and does while the player only charges) | § 3.1, § 3.4 | 0 · 0 · 0 · 0 (the levers' costs are D3.00.03's) | slower charging in a warm case | WORKING |
| R.031201-4 | No cut-off or level decision uses a battery reading taken while charging: it is inflated by I_chg × R_path ≈ 100-140 mV (A3.13.01) | A3.13.01 F.031301-8, F.031301-13 | 0 · 0 · 0 · 0 | wrong power-off or percentage | SETTLED (forced by F.031301-8) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031201-1 | Phone as host (≤ 500 mA, may cut VBUS on over-current) | the input loop backs off, or VBUS cycles: count reconnects and say so (C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower)) | none (no device test yet) |
| E.031201-2 | Power bank that switches off at low current after termination | an ordinary unplug | none |
| E.031201-3 | Dead cell below the protection cut-off | trickle at 1/10 below 2.9 V; the board may start on VBUS with no cell support: keep the load minimal | none |
| E.031201-4 | VBUS above 5.5 V (bad adapter) | the candidate charger locks out only at 6.5-7 V (F.A31201-1; U for the real part); nothing for software to do | none |
| E.031201-5 | Charging in USB DAC mode | stock suppresses it (GPIO1_0 low); MUNIX leaves GPIO1_0 undriven in every mode, USB DAC mode included, until T.03.250-B gives a measured reason (R.031201-2); whether charging then runs in DAC mode is for that test | T.03.250-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031201-1 | Minimal charge path on a VBUS start (no core B, no storage mount, lowest clock) | cooler case → higher charge current (§ 3.1); less energy from the port | a start-path variant · ~0.2-0.5 KiB code [E] · 0 · saves ≈ 0.3 W in the case [E] | high | B6.00.07 | [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md) |

## 7. Corruption modes
None known: the charger holds no data; its only failure visible to software is a wrong reading of STAT
([A3.12.02 Charger: the STAT pin (GPIO2_3)](02-stat-pin.md)).

## 8. Protection and security
Charge safety is enforced outside software ([A3.12.03 Charger: charge safety lives outside software](03-safety-outside-software.md)).
A hostile USB host or adapter can only supply power; the charger's input loop and over-voltage lock-out (candidate 6.5-7 V) are the
defence; software would react too slowly anyway. No persistence. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Charge current from ~3.6 V (identity check; also the current behind the charge lift, A3.13.01) | T.03.249-B | USB meter, screen off: 0.6-0.95 A total at the start, rising slightly through CC, falling only in the last half hour | > 1.1 A: a switching charger, not SC70562 | F.031201-2, § 3.1 |
| GPIO1_0's role | T.03.250-B | cell ≈ 3.7 V, GPIO1_0 driven 1 then 0 for 30 s each: no current change (not a charge line), or a clean change (its role) | — | R.031201-2, § 3.3 |
| U11 marking and pins | T.03.251-C | macro photo of the top mark; continuity of pins to BAT+, VBUS, GPIO2_3 (STAT), the NTC pad, an ISET resistor (its value gives I_CC) | pins not matching the SC70562 pinout | F.031201-2, F.031201-3 |
| Board θ_JA of U11 | T.03.249-B | current at 3.7 V in a 25 °C room ≈ 0.6 A (118 °C/W) | ≈ 0.8 A at once (θ_JA well below 118 °C/W, or a lower ISET setting caps it) | § 3.1 |

## 10. Cross-links
- [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](../../physics/08-energy-storage-and-heat/03-charging.md) — the physics of CC/CV and of the thermal limit.
- [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../../physics/08-energy-storage-and-heat/05-heat.md) — why the case temperature sets the charge current.
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — where the charger sits between VBUS, the cell and VSYS; the load-sharing parts.
- [A3.00.13 Thermal](../00-board/13-thermal.md) — the case as one thermal node with the player's own heat.
- [A2.20.06 VBUS sensing](../../chip/20-usb-otg/06-vbus-sensing.md) — what the SoC can and cannot detect about the port (no BC1.2).
- C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower) — what to declare given § 3.3.
- D3.00.03 The charge screen: what namix shows and does while the player only charges — the product's screen while charging and its power.
- C4.03.05 On USB and charging — the energy budget on USB power.
- C1.01.33 Charger status (one wire) — the driver entry that reads STAT.
- [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md) — the minimal start path of O.031201-1.
- [A3.12.02 Charger: the STAT pin (GPIO2_3)](02-stat-pin.md) — what STAT says and how to decode it.
- [A3.12.03 Charger: charge safety lives outside software](03-safety-outside-software.md) — why no safety function moves into software.
- [A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md) — the cell, the charge lift and the CV tail.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
