# A3.13.02 Battery: the protection PCB

> A3.13.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What protects the cell, what trips it, and what does a trip look like to the system?
**Answer.** A strip PCB on the cell carries two 3+3-lead packages, by layout a DW01-class protection IC and an 8205-class dual MOSFET
(under kapton, unreadable). Such boards disconnect the cell on over-charge, over-discharge (~2.4-2.5 V) and over-current or short, and
draw a few µA themselves. A trip is electrically a battery removal: without VBUS every rail collapses at once (like the 8 s cut, without
warning); with VBUS the system may run on through the Schottky path while the charger sees no battery. After an over-discharge trip the
cell stays disconnected until USB arrives, and the RTC has lost its time if it sits on the cell side. Left off after an automatic
power-off, the cell reaches that point in 14-27 days (40-67 days from the off-state drain alone). Software can neither read nor control
the protection.
**Status:** WORKING (class by layout; thresholds typical of the class).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031302-1 | Protection strip PCB on the cell: two 3+3-lead packages (protection IC + dual MOSFET by layout), resistors marked `101`, `201` / `102`, one empty footprint; DW01 + 8205 class by layout only | [M photo; S class; U part] | `BOARD:recon` |
| F.031302-2 | U20: battery protection, unreadable, under kapton | [M photo] | `BOARD:recon` |
| F.031302-3 | Protection IC drain ~3-6 µA (DW01 class) | [S class sheets; U part] | `NOTES:research` |
| F.031302-4 | Over-discharge threshold ~2.4-2.5 V for DW01-class parts | [S class] | `NOTES:research` |
| F.031302-5 | A protection trip without VBUS is an instant power loss; the soldered cell cannot be removed by the owner, so a trip is the only "battery removal" | [D; S class behaviour] | `NOTES:research` |
| F.031302-6 | With VBUS present the system may keep running on the Schottky path while the cell is disconnected; what the charger's status does then is unknown | [D; U charger status] | `NOTES:research` |
| F.031302-7 | Over-discharged cell (protection open): nothing is powered until USB arrives; the charger then trickles at I_CC / 10 below 2.9 V (U11's own figures: F.031201-3 in [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md)); the first start on USB finds RTC VL = 1 (if the RTC is on the cell side, F.031501-10) and PMU-SRAM empty | [D from F.031201-3, F.031501-10] | `DS:SC70562x` · `NOTES:research` |
| F.031302-8 | Over-current trip under a short (e.g. a damaged headphone cable shorting the amplifier output): the cell disconnects for a moment and all rails collapse | [D] | `NOTES:research` |
| F.031302-9 | Off-state drain on the cell, estimate ≈ 15-25 µA: protection 3-6 µA (F.031302-3); charger 0.25 µA (F.031201-3); RTC 0.25-0.55 µA (relative, F.031501-7); battery divider ≈ 10.5 µA (if on BAT+ unswitched: 4.2 V / 400 kΩ); DAC VP ≈ 6 µA (if VP sits on VSYS before the latch); regulators in shutdown 0.1-1 µA each (F.031401-12); Bluetooth module unknown | [D from S / V-for-the-candidate figures; U which parts sit on the cell] | `NOTES:research` |
| F.031302-10 | **Shelf time** after an automatic power-off at 3.45 V (≈ 2 % = 24 mAh left) until the protection disconnects: from the drain alone 24 mAh / 15-25 µA = 960-1,600 h = **40-67 days**; with self-discharge of 1-3 %/month (12-36 mAh/month) plus the drain (20 µA = 14.4 mAh/month) **14-27 days** (§ 3.1) | [D] | `NOTES:research` |
| F.031302-11 | The vendor's "Standby 60 days" cannot mean "off" (a full cell at 20 µA lasts ~7 years); it means "screen off, running", or is a marketing value | [S vendor specification image; D] | `VENDOR:hidizs-ap30` |

## 3. Derivation
**3.1 Shelf time is a cut-off parameter.** T_shelf = Q_reserve / (I_off + I_self) [D]. Q_reserve = 24 mAh at a 3,450 mV loaded cut-off
(≈ 2 %, A3.13.04 F.031304-1). Drain alone: 24 mAh / 25 µA = 960 h = 40 days; 24 mAh / 15 µA = 1,600 h = 67 days. With self-discharge:
1-3 %/month of 1,200 mAh = 12-36 mAh/month, plus 20 µA × 720 h = 14.4 mAh/month → 26.4-50.4 mAh/month → 24 / 50.4 = 0.48 month ≈ 14 days
to 24 / 26.4 = 0.91 month ≈ 27 days [D]. Conditions: the drain estimate F.031302-9 (which parts sit on the cell is unknown); self-discharge
as a share of rated capacity (at a low state of charge it may be lower [U]); room temperature. Lowering the software cut-off gains minutes
of play and costs days of shelf life: at 3,350 mV (≈ 1 %, 12 mAh) the reserve halves, 7-14 days [D]. After the protection opens, the RTC
loses its time and the cell ages faster [S class].
**3.2 A trip looks like a cut.** The protection's MOSFETs open BAT−; with no VBUS the rails decay on their capacitors in ~73 µs
([A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md)) [D]. Nothing can be
finished; integrity relies on write ordering
([A3.05.03 TM3F04GUAI: power loss and resets during a write](../05-tm3f04guai-sd-nand/03-power-loss-during-write.md)).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031302-1 | The start code must cope with a cold start at any instant: a protection trip is a power loss without warning | § 3.2 | 0 · 0 · 0 · 0 (the cost sits in the record formats) | torn state treated as valid | SETTLED (forced by F.031302-5) |
| R.031302-2 | After a start from an over-discharged cell on USB the RTC time is invalid (VL) and the cell cannot yet carry load steps: nothing may trust the time, and heavy loads (amplifier, backlight) risk a brown-out until the cell has recovered (the threshold and what starts: C10.01.03 Battery disconnect: no cell, protection trips; stock waits for 3,300 mV) | F.031302-7 | ~4 B RAM [E] · ~40 B code [E] · one reading per start step · 0 | brown-outs on load steps, a wrong clock | WORKING |
| R.031302-3 | The loaded cut-off also sets the shelf time (§ 3.1): a cut-off below 3,450 mV loaded shortens the time to a protection trip in proportion to the reserve it removes | § 3.1 | 0 · 0 · 0 · gives up ≈ 2 % of the cell for 14-27 days of shelf | days of shelf life lost for minutes of play | WORKING C-12 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031302-1 | No cell with USB present | a reading near 0 or unstable → "no cell"; no calibration, no low-battery shutdown ([A3.12.03 Charger: charge safety lives outside software](../12-charger/03-safety-outside-software.md)) | none |
| E.031302-2 | A short on the headphone output trips the protection | the same as a cut; nothing at run time (no current sense on the audio path) | none |
| E.031302-3 | Player left off for weeks after an automatic power-off | the protection disconnects after 14-27 days (40-67 without self-discharge); the first start needs USB; RTC time lost | none (weeks of waiting; covered by the arithmetic) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031302-1 | RTC CLKOUT off (register 0Dh = 0) | 0.3 µA off-state (≈ 1-2 % of the off drain) | 0 · ~10 B code [E] · one I²C write per start · saves ≈ 0.2 mAh/month | high | A3.15.01 | C4.03.04 Off and shelf |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031302-1 | a write in flight | a trip during a write | record CRCs at the next start | the older copy | A3.05.03 rules |
| C.031302-2 | RTC time | the cell disconnected (RTC on the cell side) | VL flag | the owner sets the time | [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md) |

## 8. Protection and security
The protection PCB is pure hardware; no software can disable it, which is the point
([A3.12.03 Charger: charge safety lives outside software](../12-charger/03-safety-outside-software.md)). A physical attacker can short
outputs to trip it: equal to a power cut, covered by R.031302-1. No persistence beyond a lost RTC time. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Protection IC identity and thresholds | T.03.255-C | lift the kapton, read the markings: a DW01 / 8205 pair or equivalent | a different protection scheme | F.031302-1, F.031302-3, F.031302-4 |
| Bench undervoltage behaviour | T.03.254-B | supply on the BAT pads, music + settings writes, step down 50 mV/min: clean power-off at 3,450 mV, no corrupt slot | reset or corruption above 3,450 mV | R.031302-3 |
| What the charger's STAT does with the cell disconnected on USB | T.03.248-W (STAT column, if a trip occurs) | STAT toggling or open | steady low | F.031302-6 |
| Off-state drain | T.03.254-B (bench supply with a µA meter, player off) | 15-25 µA | > 40 µA (shelf < 25 days from the drain alone) | F.031302-9, F.031302-10 |

## 10. Cross-links
- [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../../physics/08-energy-storage-and-heat/01-li-ion-cells.md) — self-discharge and ageing below the protection threshold.
- [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../../physics/08-energy-storage-and-heat/02-capacity-math.md) — the off-state arithmetic.
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — where the protection sits between the cell and BAT+.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — battery events among the hot-plug cases.
- C10.01.03 Battery disconnect: no cell, protection trips — what the system does after a trip.
- C4.03.04 Off and shelf — the off-state budget that uses § 3.1.
- C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software — physical harm and the power path.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](04-low-voltage-and-peaks.md) — the cut-off that sets the reserve.
- [A3.12.03 Charger: charge safety lives outside software](../12-charger/03-safety-outside-software.md) — the protection as the last line.
- [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md) — the VL flag after a trip.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
