# A3.05.04 TM3F04GUAI: sleep and energy

> A3.05.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What does the internal chip cost in energy, when does it sleep, and what can the kernel do about it?
**Answer.** The chip goes to sleep **by itself when no command arrives for 5 ms, at about 100 µA**; the host sends nothing for it. Active
current is 40 mA typical by the data sheet (30 mA quoted for a bigger sibling at 50 MHz) and up to 80 mA by the CSD's current code. Energy
per byte read is 5-13 nJ in the chip plus 0.3-1.5 nJ in the pins; each burst costs a fixed 26-425 µJ (command plus the 5 ms awake tail).
So **few, large bursts** are the lever. A second lever is the host clock: with the clock running between commands the host pins alone burn
5-21 mW, so the low-power clock bit (clock stopped while idle) matters more than anything the chip does. There is no power switch, so the
chip always draws at least its sleep current while the board is on.
**Status:** WORKING (data-sheet and relative figures; T.03.209-B and T.03.010-B measure).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030504-1 | Enters sleep by itself when no command arrives within 5 ms, about 100 µA; "the host does not have to take any action"; exit is automatic on the next command | [V DS:TM3F-V1.5 § 8.3 p. 9] | `DS:TM3F-V1.5` |
| F.030504-2 | Operating current 40 mA typical, standby 100 µA typical (family feature list); read and write 30 mA typical at 50 MHz, given for the 32 Gbit part only | [V DS:TM3F-V1.5 § 2 p. 1, § 10.2 p. 14] | `DS:TM3F-V1.5` |
| F.030504-3 | CSD VDD_W_CURR_MAX code 6 = 80 mA; VDD_R_CURR_MAX code 6 = 80 mA; MIN codes 5 (35 mA) | [M REC:M6a 2026-11-30; code meaning S SPEC:SD-PL-3.01 § 5.3.2 (decoded here)] | `REC:M6a` · `SPEC:SD-PL-3.01` |
| F.030504-4 | Relatives quote standby **with the clock stopped**: one 70 µA typ / 100 µA max, another 0.05 mA | [S relatives' sheets] | `NOTES:research` |
| F.030504-5 | The host's low-power clock mode (CLKENA bit 16: clock stops while the card is idle) "should be normally set to only MMC and SD memory cards"; Linux sets it for every SD card; the loader leaves CLKENA 0x10001; MUNIX writes 1 (clock always on) | [V TRM:RKNANOD-1.0 ch. 10.4.2 p. 188 (cclk_low_power); V Linux drivers/mmc/host/dw_mmc.c; M REC:M6a 2026-11-30; V munix@8e4d7b4:soc/rknanod/mshc/mshc.c (mshc_set_clock)] | `TRM:RKNANOD-1.0` · `REC:M6a` · `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.030504-6 | Read energy in the chip: 5-13 nJ/B (30-80 mA × 3.3 V / 19.8 MB/s) | [D from F.030504-2, F.030504-3, A3.05.02 F.030502-1] | `DS:TM3F-V1.5` |
| F.030504-7 | Read energy in the host pins (4 data + clock at 3.3 V, 10-40 pF): 0.3-1.5 nJ/B | [D; capacitance U] | `NOTES:research` |
| F.030504-8 | Per command (CMD17/18 plus an access latency of 0.1-1 ms at active current): 10-260 µJ | [D; latency U] | `NOTES:research` |
| F.030504-9 | Awake tail before the chip sleeps (5 ms at 1-10 mA awake-idle): 16-165 µJ; **per-burst overhead E_b = 26-425 µJ** | [D; awake-idle current U] | `NOTES:research` |
| F.030504-10 | Asleep: ~0.1 mA × 3.3 V ≈ 0.3 mW | [D from F.030504-1] | `DS:TM3F-V1.5` |
| F.030504-11 | Card clock running with no command, the host pin alone: 5.2-21 mW at 48 MHz (C V² f with C 10-40 pF, 3.3 V) | [D; capacitance U] | `NOTES:research` |
| F.030504-12 | Write energy 10-26 nJ/B (10 MB/s, 30-80 mA); a commit that hits the 95 ms clean-up: up to 25 mJ; a normal commit ≈ 0.8 mJ; a merge ≈ 16 mJ at ~50 mA [U current] | [D from V DS:TM3F-V1.5 § 12 p. 16 and M REC:M12b 2026-12-27] | `DS:TM3F-V1.5` · `REC:M12b` |
| F.030504-13 | CD FLAC (~110 kB/s) at 19 MB/s is 0.6 % read duty → ≈ 0.3-0.5 mA average if the chip sleeps between bursts | [D] | `NOTES:research` |
| F.030504-14 | DAT3 card pull-up of 50 kΩ after power-up: if the bus holds DAT3 low it draws 3.3 V / 50 kΩ = 66 µA; stock disconnects it with ACMD42, MUNIX does not; whether DAT3 sits low is unknown | [V DS:TM3F-V1.5 § 4.2 p. 3; D current; V stock V1.7.8; U level] | `DS:TM3F-V1.5` · `STOCK:V1.7.8` |
| F.030504-15 | No power switch for the chip is known: it is powered whenever the board is | [U board] | `NOTES:research` |
| F.030504-16 | Decoding FLAC on core B costs ~7 nJ per compressed byte; reading that byte costs about the same (5-13 nJ) plus burst overhead: storage is not negligible next to decoding | [D] | `NOTES:research` |
| F.A30504-1 | IO leakage ≤ 5 µA per direction (input and output) | [V DS:TM3F-V1.5 § 10.2 p. 14] | `DS:TM3F-V1.5` |

## 3. Derivation
**3.1 Burst energy law.** Statement: for a stream of rate r read in bursts of B bytes, the storage power is
P = r × (e_B + e_pin) + (r / B) × E_b, with e_B = 5-13 nJ/B, e_pin = 0.3-1.5 nJ/B, E_b = 26-425 µJ [D]. For CD FLAC (r ≈ 110 kB/s): the
per-byte term is 0.6-1.6 mW; the overhead term at B = 4 KiB is 27 bursts/s × 26-425 µJ = 0.7-11 mW, at B = 64 KiB 1.7 bursts/s × E_b =
0.04-0.7 mW [D]. So bursts ≥ 64 KiB bring the overhead below the per-byte term. Conditions: the chip sleeps after 5 ms (F.030504-1); the
host clock is stopped between bursts (else F.030504-11 dominates). Breaks if the chip's awake-idle current is far below 1 mA (then E_b
shrinks): T.03.209-B.

**3.2 The sleep threshold.** The chip sleeps 5 ms after the last command, independent of the host [V DS:TM3F-V1.5 § 8.3 p. 9]. A burst
pattern with gaps < 5 ms keeps it awake; gaps ≫ 5 ms let it sleep. At 0.6 % read duty the gaps are hundreds of ms: it sleeps > 99 % of the
time if nothing else touches it [D].

**3.3 The host clock dominates.** With CLKENA = 1 the host drives the clock pin continuously: C V² f ≈ 5.2-21 mW at 48 MHz [D], which is
17-70× the chip's sleep power. With the low-power bit the clock stops while idle; the SD rule that a busy release needs a clock edge
(SD spec § 4.4) is kept because the controller restarts the clock for a command, and Linux polls busy with low power on [V Linux
drivers/mmc/host/dw_mmc.c]. So the lever is the host's; the chip's only duty is to sleep, which it does by itself. Condition: the
controller's low-power gating must still give edges during a write busy (T.03.203-W).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030504-1 | Every command to the internal chip restarts its 5 ms awake tail: streams read in large bursts (≥ 64 KiB) and no polling keep it asleep (choice of burst size: C4.00.06 Storage bursts) | § 3.1, § 3.2 | ring RAM for the burst · 0 · fewer commands · saves up to ~10 mW | up to ~10 mW of overhead during playback from it | WORKING |
| R.030504-2 | The host's pin power while idle is removed only by the low-power clock bit (CLKENA 0x10001); it may be used only once T.03.203-W shows busy release works with it (choice: C4.02.02 SD clock gating) | § 3.3 | 0 · ~8 B [E] (one register value) · 0 · saves 5-21 mW idle | 5-21 mW wasted in the pins | WORKING |
| R.030504-3 | Count the chip's sleep current in the always-on floor (no switch) | F.030504-15 | 0 · 0 · 0 · 0.1 mA always | standby budget under-estimated | SETTLED (forced by F.030504-1) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030504-1 | Low-power clock on and a busy that never ends | back to CLKENA 1 for that chip | T.03.203-W |
| E.030504-2 | Playback from the card while the internal chip is idle | internal chip asleep the whole time; no periodic internal reads | none |
| E.030504-3 | Theme or settings commit during playback | one burst; the 95 ms case costs ≤ 25 mJ | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030504-1 | CLKENA 0x10001 on both hosts | pin power 5-21 mW → ~0 while idle [D]; with the audio MCLK lever, 4-8 mA together [E] | 0 RAM · ~8 B [E] · 0 · risk of a stuck busy | medium | T.03.203-W, T.03.010-B | C4.02.02 SD clock gating |
| O.030504-2 | ACMD42 (DAT3 pull-up off) | ≤ 66 µA if DAT3 sits low | 0 RAM · ~16 B [E] (command + allow-list entry) · one command at init | low | T.03.209-B | C4.02.02 SD clock gating |
| O.030504-3 | Bigger read-ahead for internal-volume playback | fewer bursts (§ 3.1) | ring RAM · 0 · fewer commands · up to ~10 mW | high | C7.03.02 | C7.03.02 Sizing the input ring (the home of C-5) |

## 7. Corruption modes
None known: the chip enters sleep by itself after commands complete and keeps its state while asleep [V DS:TM3F-V1.5 § 8.3 p. 9]. The only
risk is indirect (a stopped clock during a busy, E.030504-1), which causes a timeout, not damage, if R.030503-4 holds.

## 8. Protection and security
Energy denial: a program that issues a command every < 5 ms keeps the chip awake (mA) and the pins toggling; the defence is the block server
owning the host (no raw access for apps, C5.06.10) and per-task energy accounting (C4.03.07). Cost: none beyond the design. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Internal chip currents: active read, active write, awake idle, asleep; ACMD42 on / off (F.030504-9, -14, -15) | T.03.209-B | active 30-80 mA; asleep ~0.1 mA after 5 ms; ACMD42 difference 0-66 µA | sleep > 1 mA (the chip does not sleep: keep bursts even larger) | § 3.1, O.030504-2 |
| Low-power clock safe for busy release | T.03.203-W | writes finish as with CLKENA 1 | busy never ends | R.030504-2 |
| Pin power of running SD clocks (F.030504-7, -11) | T.03.010-B | 4-8 mA saved together with MCLK | < 1 mA | O.030504-1 priority |

## 10. Cross-links
- [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../../physics/01-cmos-and-logic/01-switching-energy.md) — the C V² f law behind the pin figures.
- [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md) — IO power of toggling lines.
- [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — the host's low-power clock bit.
- C4.00.06 Storage bursts — bursts chosen from § 3.1.
- C4.02.02 SD clock gating — the clock-gating lever.
- A4.01.02 Per-chip power: what each part draws in each state — the measured power of each consumer.
- C4.03.01 Playback, screen off — the playback budget this feeds.
- [A3.05.02 TM3F04GUAI: write and read behaviour](02-write-behaviour.md) — read and write timing.
- [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md) — card energy varies by make.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5: § 2, § 4.2, § 8.3, § 10.2, § 12 |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 10 CLKENA) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `REC:M12b` | device record M12b "M12b: settings store, the first flash writes", run 2026-12-27 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private; relatives' sheets, Linux dw_mmc); conclusions re-derived in § 3 |
