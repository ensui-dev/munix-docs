# A3.07.05 JD9853 panel: bus timing limits

> A3.07.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How fast may the 8-bit i8080 bus to the panel run, and how far are today's settings from the controller's limits?
**Answer.** The JD9853 data sheet guarantees a write cycle **≥ 66 ns**, WR low and high **≥ 15 ns**, data set-up and hold **≥ 10 ns**, CS set-up
15 ns, edges ≤ 15 ns, all specified at **25 °C, IOVCC 1.8 V, VCI 2.8 V**; its IO supply may be 1.65-3.3 V. The VOP counts its timing fields in
hclk: byte time t_B = (csrw + rwpw + rwcs + 3.5) / f_hclk, confirmed to < 1 % at 48 and 200 MHz. At 200 MHz the smallest legal setting is
**2/6/2 = 67.5 ns** (frame 9.59 ms); stock's and today's 1/2/1 is **37.5 ns** and 1/1/1 **32.5 ns**, about half the minimum; both draw
correctly on one unit at room temperature. So the fast settings can only be a per-unit, measured option; timing must be recomputed whenever
hclk changes; and a panel IO supply above 3.3 V would leave the controller's recommended range.
**Status:** SETTLED (limits from the sheet, formula measured); the default setting is C-48's (WORKING).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030705-1 | 8080 write timing, **at TA = 25 °C, IOVCC = 1.8 V, VCIP = VCI = 2.8 V**: write cycle twc ≥ 66 ns; WR low twrl ≥ 15 ns, WR high twrh ≥ 15 ns; data set-up tdst ≥ 10 ns, hold tdht ≥ 10 ns; CS set-up tcs ≥ 15 ns, CS wait tcsf ≥ 10 ns, CS hold tcsh ≥ 10 ns; DCX set-up tast ≥ 0, hold taht ≥ 10 ns; input rise / fall ≤ 15 ns (30 %-70 %); the table lists the CSX high pulse width twice (0 ns and 40 ns) | [V prelim DS:JD9853-V1.01 § 10.3.1 p. 157 (table and Figure 10.1), Figure 10.2 p. 158] | `DS:JD9853-V1.01` |
| F.030705-2 | VOP_MCU_TIMING fields csrw (15:12), rwpw (10:5), rwcs (4:0) in "processor clock" cycles, 0 acts as 1; the clock counted is **hclk** (each rwpw step 20.8 ns at 48 MHz, 5 ns at 200 MHz) | [V TRM:RKNANOD-1.0 ch. 15.4 p. 287 ff.; M REC:M4 2026-11-25 R1-R8; M REC:M4d 2026-11-25] | `TRM:RKNANOD-1.0` · `REC:M4` · `REC:M4d` |
| F.030705-3 | t_B = (csrw + rwpw + rwcs + 3.5) / f_hclk; measured per 142,080 B at 200 MHz: 1/1/1 4,650 µs, 1/2/1 5,366, 1/4/1 6,796, 2/8/2 11,089, 4/16/4 19,675; predicted 4,618 / 5,328 / 6,749 / 11,011 / 19,536 (< 1 % off) | [M REC:M4d 2026-11-25; D fit] | `REC:M4d` |
| F.A30705-1 | The same formula at 48 MHz: full-frame DMA 19,281 / 22,245 / 28,172 / 40,028 µs at 1/1/1, 1/2/1, 1/4/1, 1/8/1 = 135.7 / 156.6 / 198.3 / 281.7 ns a byte against 135.4 / 156.3 / 197.9 / 281.3 predicted; and per CPU store of one 16-bit pixel (two bytes): 15.50 cycles at 48 MHz and 1/2/1 (2 × 7.5 predicted), 55.06 cycles at 200 MHz and 4/16/4 (2 × 27.5 predicted) | [M REC:M4d 2026-11-25; M REC:T22 2027-01-01 (part 4, V1); D] | `REC:M4d` · `REC:T22` |
| F.030705-4 | Minimum legal fields: 200 MHz: (S + 3.5) × 5 ns ≥ 66 → S ≥ 9.7, rwpw ≥ 3 → **2/6/2** (S = 10, 67.5 ns, WR low 30 ns) or 3/4/3; frame 142,080 × 67.5 ns = **9.59 ms**. 100 MHz: S ≥ 3.1, rwpw ≥ 2 → 1/2/1 (75 ns), frame 10.66 ms. 48 MHz: S ≥ 0 → 1/1/1 = 135 ns, WR low 20.8 ns, frame 19.2 ms | [D § 3.1] | `DS:JD9853-V1.01` · `REC:M4d` |
| F.030705-5 | Stock: 1/2/1 at 200 MHz ≈ 37.5 ns (5.4 ms a frame). Today: the init table is sent at 2/8/2, then 1/2/1 is set (37.5 ns at 200 MHz); 1/1/1 (32.5 ns, 33 ns measured) drew right too. Both fast settings (1/2/1, 1/1/1) are outside the data sheet; both draw right on one unit at room temperature | [V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/vop/vop.c (rk_vop_init 2/8/2), boards/ap30/screen/screen.c (1/2/1); M REC:M4d 2026-11-25] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `REC:M4d` |
| F.030705-6 | Stock recomputes the timing whenever hclk changes; today the player only switches core A between full speed and a quarter with the display held and never re-times (the quarter speed only lengthens each cycle) | [V stock V1.7.8; V munix@8e4d7b4:products/ap30-player/main.c (h_clock_low), soc/rknanod/coreclk/coreclk.c] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030705-7 | IOVCC on the board: likely 2.8-3.3 V [U]; CMOS input stages switch faster at higher IOVCC and data-sheet minimums carry margin, which explains why faster settings work; not a guarantee | [S CMOS behaviour; U board] | `NOTES:research` |
| F.A30705-2 | JD9853 supplies: IOVCC 1.65-3.3 V, VCI 2.6-3.3 V recommended (−40 to 85 °C); absolute maximum −0.3 to +3.6 V for both; inputs VIH ≥ 0.7 IOVCC, VIL ≤ 0.3 IOVCC. The SoC's LCD-bus IO bank VCC_1 may be a 3.3 V-class rail of 2.97-3.6 V | [V prelim DS:JD9853-V1.01 § 10.1 p. 155, § 10.2 p. 156; V prelim DS:RKNANOD-1.8 Table 3-2 p. 35] | `DS:JD9853-V1.01` · `DS:RKNANOD-1.8` |
| F.030705-8 | The panel latches data on the rising WR edge (set-up and hold are drawn around it) | [V prelim DS:JD9853-V1.01 Figure 10.1 p. 157; D reading] | `DS:JD9853-V1.01` |
| F.030705-9 | Strobe repetition rate: 1/1/1 at 200 MHz = 30.8 MHz (1 / 32.5 ns), 1/2/1 = 26.7 MHz; the edge rate is set by the pad drive strength (GRF), not by the timing fields | [D] | `NOTES:research` |
| F.030705-10 | Bus energy is per transition: ~3 C V² per byte (4 of 8 data lines toggle on average, 2 rising, plus WR once); C = 10-20 pF, V = 3.3 V → 0.33-0.65 nJ per byte, 47-93 µJ per full frame; independent of bus speed | [D; C and V U] | `NOTES:research` |
| F.030705-11 | CPU stores: a full frame takes 5.70 ms at 200 MHz / 1/2/1 (bus-bound like DMA), 20.7 ms at 48 MHz / 1/1/1 (~14 clocks a pixel, CPU-bound) | [M REC:M4 2026-11-25; M REC:M4d 2026-11-25] | `REC:M4` · `REC:M4d` |

## 3. Derivation
**3.1 Legal settings per clock.** Cycle = (S + 3.5) / f_hclk ≥ 66 ns with S = csrw + rwpw + rwcs, and WR low = rwpw / f_hclk ≥ 15 ns [D from
F.030705-1/3]. One hclk step at 200 MHz is 5 ns = 7.4 % of a 67.5 ns cycle, at 48 MHz 20.8 ns [D]: timing is quantised and must be re-derived
at every hclk change (the nanosecond limits are absolute). The table in F.030705-4 is the result. Conditions: the limits hold at 25 °C, IOVCC
1.8 V, VCI 2.8 V only; the sheet gives no figures across −40..85 °C or at IOVCC 3.3 V, so the 66 ns is a guarantee at one operating point and
a design floor elsewhere.

**3.2 Set-up and hold.** With csrw, rwcs ≥ 1 hclk (5 ns at 200 MHz) and the VOP's fixed ~3.5 hclk overhead, set-up / hold of 10 ns need ≥ 2 hclk
around the strobe at 200 MHz [D; U: where the overhead cycles sit in the strobe is not documented]. 2/6/2 gives 2 hclk = 10 ns each side:
exactly at the limit; 3/4/3 gives 15 ns [D]. Both are legal by the cycle rule; 3/4/3 has more set-up / hold margin at the same cycle time.

**3.3 Why slower can be better.** Tearing without TE is fixed by writing as fast as the scan, no faster
(C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f); energy per frame is
independent of speed (F.030705-10). So the fast illegal settings buy nothing but a shorter DMA burst [D].

**3.4 The IO supply limit.** The sheet's inputs switch at fractions of IOVCC (F.A30705-2), and its recommended IOVCC stops at 3.3 V. If the panel's
IOVCC is the SoC's VCC_1 and that rail sits anywhere in the SoC's allowed 3.3-3.6 V, the panel runs above its recommended range though within
its absolute maximum [D]. Which rail feeds the panel is unknown ([A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md));
T.03.004-B measures it.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030705-1 | Only a bus cycle ≥ 66 ns with WR low / high ≥ 15 ns and set-up / hold ≥ 10 ns is guaranteed, and only at the sheet's conditions (25 °C, IOVCC 1.8 V): any faster setting has unknown margin in the cold, hot, or at another IOVCC (choice of the default: C-48, C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option) | F.030705-1, F.030705-4, F.030705-5 | 0 · 0 · 4.2 ms more bus per full frame at 200 MHz (9.59 against 5.37 ms) · 0 (energy per byte unchanged) | pixel errors on other units, in the cold, at low battery | SETTLED (forced by F.030705-1) |
| R.030705-2 | The timing fields are counts of hclk: whenever hclk rises, fields legal for the higher clock must be written before the raise | § 3.1 | 0 · ~40 B [E] · one register write per clock change · 0 | a too-fast bus for one instant during a clock change | SETTLED (forced by F.030705-2) |
| R.030705-3 | A unit that fails at a fast setting can recover only at an in-spec setting: safe mode must use it (2/6/2) whatever per-unit option is stored (choice: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option) | F.030705-5 | 0 · ~8 B [E] · 0 · 0 | a unit that fails cold cannot recover | WORKING C-48 |
| R.A30705-1 | The panel's IO supply must stay within IOVCC 1.65-3.3 V: if it is the SoC's 3.3 V-class VCC_1 (allowed up to 3.6 V for the SoC), the rail's actual value must not exceed 3.3 V | F.A30705-2, § 3.4 | 0 · 0 · 0 · 0 | the panel outside its recommended supply (within its 3.6 V absolute maximum): timing and levels unspecified | WORKING (T.03.004-B) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030705-1 | Cold (fridge 30 min) and battery ~3.5 V at 1/2/1 | expected clean; if not, the default stays 2/6/2 | T.03.009-W |
| E.030705-2 | hclk lowered to 48 MHz | 1/1/1 is legal (135 ns) | none |
| E.030705-3 | Clock change while a transfer streams | VOP and DMA idle first (C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030705-1 | Scan-matched timing (t_B ≈ T_r / 480, e.g. 4/10/4 at 200 MHz) for animation | tear-free fraction ~98 % | a longer DMA burst per frame | high | C8.01.09, A3.07.06 | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f |
| O.030705-2 | Per-unit calibrated fast setting for static updates | a shorter DMA burst frees the bus sooner | a stored board setting, a calibration screen | medium | T.03.009-W | C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030705-1 | Pixels / commands on the panel | bus timing below the margin of the player at hand (cold, low or high IOVCC) | visual only (write only) | full redraw; safe-mode timing | R.030705-1/3 |

## 8. Protection and security
The timing register is writable by any native code (no MPU); a stray write gives a garbled screen, not damage. Shadow + scrub
(C8.08.01 Corruption and scrub across display and input: one owner per register, shadow and scrub every second and on wake). EMI: a 27-31 MHz strobe is a
possible coupling source into audio ([A3.00.09 Signal integrity](../00-board/09-signal-integrity.md)). Cost: none. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Margin of 1/1/1, 1/2/1 and 2/6/2 cold and at low battery | T.03.009-W | no wrong pixel at 1/2/1 and 2/6/2 | errors at 1/2/1 → default 2/6/2; errors at 2/6/2 → the 66 ns figure is optimistic for this IOVCC | R.030705-1, C-48 |
| Panel IO supply voltage and its rail (F.030705-7, F.A30705-2) | T.03.004-B | VCC_1 at 3.3 V or below | above 3.3 V (R.A30705-1 broken) or 1.8 V (timing margin smaller, bus energy × 0.3) | R.A30705-1, § 3.4 |
| Placement of the VOP's overhead cycles around the strobe (§ 3.2) | none yet (proposed for R2: scope WR against D0 at 2/6/2 and 3/4/3) | ≥ 10 ns set-up and hold at 3/4/3 | < 10 ns | 2/6/2 against 3/4/3 as the default |

## 10. Cross-links
- [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../../physics/04-buses-and-signals/07-i8080-parallel-bus.md) — the bus in general.
- [A2.21.02 VOP timing register](../../chip/21-vop/02-timing-registers.md) — the VOP's timing fields.
- [A3.00.09 Signal integrity](../00-board/09-signal-integrity.md) — edges, coupling, the strobe as an emitter.
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — which rail might feed the panel's IOVCC.
- C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option — the default chosen from these limits.
- C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle — re-timing around clock changes.
- C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f — why matching the scan beats speed.
- R1.01.48 C-48 Default panel bus cycle: in the JD9853's spec, or near stock's fast setting — C-48, the default cycle.
- [A3.07.06 JD9853 panel: refresh and scan](06-refresh-and-scan.md) — the scan period the timing can match.
- [A3.07.08 JD9853 panel: energy](08-energy.md) — bus energy per frame.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 10.1, § 10.2, § 10.3.1 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 3-2) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 15 VOP) |
| `REC:M4` | device record M4 "M4 self-test: the display", runs 2026-11-25 |
| `REC:M4d` | device record M4D "DMA display flushes and the 200 MHz clock", run 2026-11-25 |
| `REC:T22` | device record T22 "T22: emulator calibration probes", part 4 (VOP stores), run 2027-01-01 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); conclusions re-derived in § 3 |
