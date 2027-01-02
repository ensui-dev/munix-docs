# A3.14.02 Hold-up time and the missing brown-out detector

> A3.14.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** when the supply goes, how long do the rails last, and does the chip notice a sagging supply?
**Answer:** a rail lives on its output capacitance: t_hold = C × (V_nom − V_min) / I_load; for the 3.3 V rail with an assumed 22 µF at
100 mA that is 73 µs (0.33 ms with 100 µF), against 1-95 ms of SD NAND write busy, so no power-fail warning could ever finish a write.
The RKNanoD has no brown-out detector: its only power-on reset is the external NPOR pin, no brown-out or low-voltage register exists and
there is no reset-cause register. A slow sag can leave the 3.3 V IO rail below 2.97 V while the 1.2 V core still runs: weaker outputs,
shifted thresholds, SD transfers failing with CRC errors, and no reset. Integrity must therefore come from write ordering and copies, and
the system must be kept out of the low region by voltage thresholds.
**Status:** absence of a brown-out detector SETTLED (primary source); the hold-up figure rests on an assumed capacitance (T.03.256-B).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031402-1 | t_hold = C_rail × (V_nom − V_min) / I_load; 3.3 V rail, C = 22 µF (assumed), V_min 2.97 V, I 100 mA → 73 µs; with 100 µF → 0.33 ms | [D; U capacitance] | `NOTES:research` |
| F.031402-2 | SD NAND write busy: 1-95 ms (short commits to merges) | [M REC:M12b 2026-12-27] | `REC:M12b` |
| F.031402-3 | Brown-out detector: none documented; no brown-out or low-voltage register; the only power-on reset is NPOR (ball B2, PMU domain, pad pull-down) | [V TRM:RKNANOD-1.0 § 3.4 p. 23-24, § 3.8 p. 54 (absence); V DS:RKNANOD-1.8 Table 2-2 p. 20] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.031402-4 | No reset-cause register in the clock, reset and power chapters | [V TRM:RKNANOD-1.0 ch. 3-5 (absence)] | `TRM:RKNANOD-1.0` |
| F.031402-5 | Reset sequence: NPOR → glitch filter → sysrstn; the PLL reset held ≥ 1 µs; lock within 1,500 reference cycles; then about 138 µs → chiprstn (clocks start) → a counter → rstn_pre (power-on reset of all IP); the watchdog's reset (soc_wdt_rstn) joins after the chip-reset stage, at that counter | [V TRM:RKNANOD-1.0 § 3.4 Fig 3-5 p. 24, § 3.8 Fig 3-7 p. 54] | `TRM:RKNANOD-1.0` |
| F.A31402-1 | **TRM conflict:** the counter before rstn_pre is "wait 256 cycles" in Fig 3-7 but "512 cycles (21.3 µs)" in the text of § 3.8 (21.3 µs / 512 = 41.6 ns = one 24 MHz cycle; 256 cycles would be 10.7 µs). Nothing here depends on which is right; the power-on timeline uses the longer | [V TRM:RKNANOD-1.0 § 3.8 p. 54, both readings; D] | `TRM:RKNANOD-1.0` |
| F.031402-6 | What drives NPOR on the AP30 is unknown (an RC, or a supervisor with a threshold) | [U] | `BOARD:recon` |
| F.031402-7 | The SoC's supply limits that matter here (core 1.08-1.32 V; 3.3 V GPIO ≥ 2.97 V; SAR-ADC input ≤ 2.75 V; DP/DM/VBUS ≤ 5 V; junction ≤ 125 °C; ambient −10 to 85 °C) are board needs listed in [A3.14.01 Regulators and rails](01-ldo-and-rails.md) (F.031401-1..-3) | [D from V prelim DS:RKNANOD-1.8 Tables 3-1, 3-2 p. 35] | `DS:RKNANOD-1.8` |
| F.031402-8 | The cable-removal dip on a low cell (the power path's body diode, 0.6-0.7 V, about 0.1-1 ms) can take the 3.3 V rail below 2.97 V; the rail capacitors bridge a 0.1 ms dip at 100 mA only if C ≥ 30 µF | [D] | `NOTES:research` |
| F.031402-9 | The DAC has its own power-on reset on VD (1.15 V rising / 0.95 V falling): a dip resets it to its safe defaults (muted, −60 dB, blocks powered down) — its home: [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) | [D from DS:CS43198 Table 3-16] | `DS:CS43198` |
| F.031402-10 | The only early warnings that exist are behavioural: a low battery voltage, VBUS falling on a low cell, PLAYON held towards the 8 s cut | [D] | `NOTES:research` |
| F.031402-11 | PMU-SRAM survives a watchdog reset and SYSRESETREQ, not a power loss; PMU_SYS_REG0-3 are "always on" but cleared by the 8 s cut | [M REC:M2 (date not stated); M REC:M5b 2026-11-29; V TRM:RKNANOD-1.0 § 5.6.2] | `REC:M2` · `REC:M5b` · `TRM:RKNANOD-1.0` |

## 3. Derivation
**D1. No write can be rescued.** t_hold (≤ 0.33 ms for any plausible C, F.031402-1) is far below the shortest commit (1.13 ms) and the
merge (95 ms) (F.031402-2) [D]. Even a perfect power-fail interrupt would arrive with < 0.33 ms left. So every persistent update must be
safe against a cut at any instant [D; condition: C_rail ≤ 100 µF, T.03.256-B].
**D2. The sag region (no brown-out detector).** Without a detector the chip keeps executing as long as the core rail is in range, whatever
the IO rail does. If the core comes from a buck and the IO rail from a linear regulator from the cell (an assumption: the rail mapping is
unknown, T.03.035-C), a cell sagging towards V_3V3 + V_do takes the IO rail out of range first [D; U topology]. Effects: weaker output
highs, shifted input thresholds, SD CRC errors, I²C glitches; a write in progress can be corrupted without any reset [D]. Detection is
indirect (a rising CRC error rate, the battery near cut-off); prevention is the cut-off.
**D3. The margin.** The IO-rail margin at the loaded cut-off is the one table in [A3.14.01 Regulators and rails](01-ldo-and-rails.md) (D2):
0.30 V with a new cell, 0.15 V with an aged or cold one, at a 0.3 A peak. The cable-removal dip (F.031402-8) subtracts another 0.6-0.7 V
from the cell side for up to 1 ms: on any cell below about 3.9 V loaded the rail can leave its range for that time [D from A3.14.01 D2 and
F.031402-8] — the reason for a write blackout after a VBUS edge (its length and rule live in C-40, C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce).
**D4. Fault injection.** With no brown-out detector a short dip on the battery or VBUS can corrupt execution without resetting the chip
[D from F.031402-3] (**hardware** (no software can fix it)); whether that matters is C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter's question.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031402-1 | No "finish the write when power fails" logic can work; every persistent update must be safe against a cut at any instant | D1 | 0 · 0 · 0 · 0 (the cost sits in the record formats of C6) | false safety; torn state | SETTLED (forced by F.031402-1, F.031402-2) |
| R.031402-2 | Nothing in the chip resets it in the sag region, so software must keep the system out of it by voltage thresholds (cut-off, write fence); the values are C-12's | D2, D3 | 0 · 0 · one battery reading per check · 0 | silent corruption near empty | WORKING C-12 |
| R.031402-3 | There is no reset-cause register: whatever reads the cause at start must infer it from what it finds (PMU_SYS_REG3 marker, a PMU-SRAM record with magic and CRC, VBUS, PLAYON) and accept "unknown" (the classifier: [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md)) | F.031402-4, F.031402-11 | 0 · 0 · 0 · 0 | mis-classified resets | SETTLED (forced by F.031402-4) |
| R.031402-4 | After an unexplained cold start, external chips may have seen a different dip than the SoC (the DAC resets itself at 0.95 V on VD): nothing may assume their registers survived; re-initialise them before use | F.031402-9 | 0 · 0 · the chips' normal start sequences · 0 | external chips left in a wrong state | SETTLED (forced by F.031402-9) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031402-1 | Cut during a 95 ms merge | the torn-write model of [A3.05.03 TM3F04GUAI: power loss and resets during a write](../05-tm3f04guai-sd-nand/03-power-loss-during-write.md) | none (covered by A3.05.03's tests) |
| E.031402-2 | Slow sag near empty without a reset | CRC errors rise; power off early | T.03.254-B |
| E.031402-3 | Cable pull on a low cell | no write in the dip (C-40's blackout) | T.03.012-W |
| E.031402-4 | A card insertion dips the rail | no internal write in the first 50 ms after a detect edge ([A3.06.04 microSD slot and card detect](../06-microsd-cards/04-slot-and-detect.md)) | T.03.029-W |

## 6. Optimisations
None: hold-up cannot be extended in software, and adding capacitance is a hardware change.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031402-1 | writes in flight | any supply loss | record CRCs | older copies | R.031402-1 |
| C.031402-2 | computation and transfers | IO-rail sag without a reset | CRC error rate | power off | R.031402-2 |

## 8. Protection and security
Voltage glitching is possible for anyone with the case open or a modified charger; the chip offers no defence (no brown-out detector)
[D]. The weakest path is physical and needs no code; it leaves no persistence by itself, only whatever a glitched write left. Integrity
checks (CRCs) catch accidental corruption; against a party, only signatures checked at install time (C11.01.06). Cost: none beyond the
existing checks.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Real hold-up of the 3.3 V rail | T.03.256-B | scope the rail (a test pad or a decoupling capacitor) at an 8 s cut with ~100 mA load: 3.3 → 2.97 V in 50-350 µs → C_rail = I × t / 0.33 V | > 1 ms (much larger capacitance) | F.031402-1, D1 |
| Bench undervoltage behaviour | T.03.254-B | a clean power-off at 3,450 mV, no corrupt slot | a reset or corruption above 3,450 mV | R.031402-2 |
| What drives NPOR | T.03.017-C | an RC or a supervisor | a supervisor with a threshold (then a board-level brown-out detector exists) | F.031402-3, F.031402-6 |
| 256 or 512 cycles before rstn_pre | none (no effect on any rule; a scope on a reset line would show it) | 512 (the text) | 256 (the figure) | F.A31402-1 |

## 10. Cross-links
- [A3.14.01 Regulators and rails](01-ldo-and-rails.md) — the rails, the board needs and the one IO-rail margin table.
- [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../../physics/08-energy-storage-and-heat/04-regulators.md) — dropout and hold-up laws.
- [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md) — the missing detectors and registers, chip-wide.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — what each reset leaves on the board.
- [A3.05.03 TM3F04GUAI: power loss and resets during a write](../05-tm3f04guai-sd-nand/03-power-loss-during-write.md) — the storage side of a cut.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — the cell side of the sag.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the hardware cut that clears PMU_SYS_REG0-3.
- C10.01.01 Brown-out — the kernel's answer to the sag.
- C10.01.02 Power loss at every point — the cut-anywhere analysis.
- [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) — how start-up lives without a reset cause.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022) |
| `REC:M12b` | device record M12b "settings store, the first flash writes", run 2026-12-27 (public) |
| `REC:M2` | device record M2 "the kernel core on the device" (public; run date not stated) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (private) |
