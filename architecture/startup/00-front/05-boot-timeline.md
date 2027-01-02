# B0.00.05 Boot timeline: from reset to a lit menu, and from Play to the first sample

> B0.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: where do the ≈ 0.65-0.79 s from reset to a lit menu go, which of it can a boot-chain choice remove, and how long from Play to
sound?
Answer: every figure here is measured from **one origin, the reset** (relative figures in brackets). The stock loader takes **≈ 0.28-0.42 s**
(the upper bound from one device run, the range from a 51-run median of restarts), the start stage ≈ 31 ms, the kernel's base task ready
at (+48 ms), ≈ 17 ms after it, and the panel's fixed waits 251 ms from (+33.6 ms), which are the **critical path** inside the image. Lit
menu at (+367 ms), **≈ 0.65-0.79 s** from reset; with the
panel reset begun by the start stage (≈ 34 ms less) **≈ 0.62-0.75 s**. Removing the loader's share needs an own loader (no loader-area write is authorised). Play → first sample is ≈ 45-85 ms (derived, not yet summed on the device). Status: WORKING; the image part is
emulator-measured, the loader part device-measured, a cold power-on never measured.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120001-1 | At a power press, PLAYON feeds the regulator; Power must stay pressed until the loader's stage C sets POWERHOLD (GPIO2_A6) high, before image entry | [V AP30-LOADER-STUDY § main flow] | AP30-LOADER-STUDY |
| F.120001-2 | ROM: the SPI NOR and SPI NAND probes fail, then the internal flash; loader copy 0; stage A (4 sectors) and stage C (36 sectors), each sector descrambled with the public RC4 key | [V AP30-LOADER-STUDY § boot ROM dump] | AP30-LOADER-STUDY |
| F.120001-3 | Stage A sets the APLL to 48 MHz with a fixed 1 ms wait (lock bit never checked) | [V AP30-LOADER-STUDY § hardware bring-up] | AP30-LOADER-STUDY |
| F.120001-4 | Stage C: a banner over UART1 at 115,200 Bd, ADC start (fixed 10 ms), SPI probe, card identification at 375 kHz with one UART line per SD command, key check (≈ 500 ADC samples, only with VBUS) | [V AP30-LOADER-STUDY § main flow] | AP30-LOADER-STUDY |
| F.120001-5 | ROM start to the end of stage C ≈ 0.2-0.3 s: 0.62 s loader → loader restart (median of 51 device runs) − 0.2 s disconnect wait − host attach | [D from M] | AP30-RECOVERY-RECORDS |
| F.120001-6 | The loader's image copy reads ≈ 23 sectors at ≈ 3.56 ms each (header, copy, table, the 9,896 B first stage) ≈ 0.08 s: one command per 512 B sector, 1-bit bus at 24 MHz, a printed line per command | [V AP30-LOADER-STUDY § boot time] | AP30-LOADER-STUDY |
| F.120001-7 | Reset → first-stage entry ≤ 0.42 s = 1.53 s to USB [M device, 1 run] − 0.915 s (first stage → USB configured) [M emulator] − 0.2 s; the 51-run median gives 0.28-0.38 s | [D from M] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-8 | First stage: 200 MHz, 4-bit high-speed identification (7.5 ms), read + CRC of the kernel, jump: 31 ms | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-9 | Kernel: base task 32 ms; the internal card is identified **again**; ready at (+48 ms) | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-10 | Panel task from (+33.6 ms): 251 ms of fixed waits (reset low 100 ms, SWRESET 10 ms, SLPOUT 120 ms …), ends at (+285 ms) | [E; V MUNIX@8e4d7b4 boards/ap30/panel/panel.c:57-81] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-11 | Display, power, card screen, player, core B at (+289-299 ms); 40 ms for the picture to settle, then the backlight at (+367 ms) | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-12 | Total reset → lit menu ≈ 0.65-0.79 s (loader 0.28-0.42 s + 0.367 s); shares at the upper bound: loader ≈ 53 %, panel waits 32 %, first stage 4 %, rest 11 % | [D from M + E] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-13 | The kernel's base task waits 237 ms for the panel: the panel is the critical path; the second card identification is off it | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-14 | Stock images: ≈ 2.7 s from a loader restart to the player; stage C with prints ≈ 1.5 s, ≈ 95 % of it UART output; the stock image copy reads 402 sectors at ≈ 3.56 ms each ≈ 1.43 s; without prints the reads would take ≈ 0.1 s | [V AP30-LOADER-STUDY § boot time; M host logs: 2.71-2.73 s loader restart → player; D] | AP30-LOADER-STUDY |
| F.120001-15 | MUNIX's small first stage already took 1.2 s off: 2.72 → 1.53 s to USB | [M device] | AP30-EMU-TIMELINE-2026-12 |
| F.120001-16 | Not measured: the stock boot to menu; a real cold power-on (all figures start at a reset with the cable in, or in the emulator) | — | — |
| F.B00005-1 | Play → first sample, derived: first format read ≈ 2.9 ms + first decode step ≤ 40 ms + ring lead 23 ms + DAC start ≥ 13.5 ms + fade 5 ms ≈ 45-85 ms | [D] | C7 (audio start path) |
| F.B00005-2 | A reboot costs the loader's share again (≈ 0.28-0.42 s) on every soft reset, because every reset runs the ROM and the loader | [V AP30-LOADER-STUDY; D] | AP30-LOADER-STUDY |

## 3. Derivation
### 3.1 One timeline, origin = reset
| t from reset | Part | Event |
|---|---|---|
| 0 | A | reset (power press: POWERHOLD not yet set) |
| 0 → ≈ 0.2-0.3 s | B1/B2 | ROM, loader stage A (48 MHz), stage C (banner, ADC 10 ms, card identification with prints, key check) |
| ≈ 0.28-0.42 s | B2 | loader copies the first stage (≈ 0.08 s), jumps |
| ≈ 0.28-0.42 s (+0) | B3 | start stage entry |
| (+31 ms) | B3 → C | start stage done (clock, identification, load, CRC), jump to the kernel |
| (+33.6 ms) | C/D | panel task starts its 251 ms of waits (today in the kernel) |
| (+48 ms) | C | kernel base task ready |
| (+285 ms) | C | panel waits end |
| (+289-299 ms) | C/D | display, power, card screen, player, core B |
| (+367 ms) ≈ 0.65-0.79 s | D | backlight on: lit menu |
| Play + 45-85 ms | C/D | first sample at the jack (F.B00005-1) |

**Claim 1: the loader share cannot be removed without a loader-area write.** Stage C's fixed costs (banner, 10 ms ADC start, SPI probe,
identification at 375 kHz with a printed line per command, 1-bit 24 MHz single-sector reads) are code in the loader area (F.120001-4/6),
and updates never write it. Only the *amount* the loader copies is ours: the first stage is ≈ 9.9 KB, so ≈ 23 sectors instead of stock's
402 (F.120001-6/14). Breaks if: an own loader replaces stage C (B2.00.07) [D].

**Claim 2: inside the image the panel is the critical path, so storage speed-ups do not shorten the boot.** The base task is ready at
(+48 ms) but the panel ends at (+285 ms) (F.120001-9/10); anything on the storage path that finishes before that is hidden. The live card
hand-over's value is order, not time (0 ms to the menu). Breaks if: a real card takes > 0.25 s to identify (T.12.013-B) [D].

**Claim 3: an earlier panel reset saves what it overlaps.** If the start stage pulls the panel reset low at its entry and records t₀,
the display service waits max(0, L − elapsed) instead of L. With start-stage entry → panel task ≈ 33.6 ms, the saving is ≈ 34 ms [E]. A
first picture during SLPOUT's 120 ms and a reset pulse cut to the controller's real minimum save up to ≈ 0.09 s more (lit no earlier than
≈ entry + 240 ms under the warm-safe rule, B3.02.10 Claim 3) [U: the controller's
user commands are undocumented]. Cost: 8 B of record + ≈ 30 B code; ≈ 100 B code + a device check [D].

**Claim 4: a warm re-entry stub is not worth it today.** Of a reboot's ≈ 0.72 s, ≈ 0.28-0.42 s is the loader. The only warm path that skips
it needs the remap bit (refused, B1.00.01: 10-13 KB of PMU-SRAM for good, null stores into the stub). A minimal PMU-SRAM stub of ≈ 1-2 KB
[U] that re-reads the kernel would still need the remap bit to be entered before the ROM, so it has the same refusal; an own loader
removes the loader share on *every* boot instead. Gain of a stub: ≈ 0.3-0.4 s × the reboot rate (reboots are rare: faults, updates); cost:
1-2 KB of PMU-SRAM permanently (of 1,264 B free today), plus the remap hazard. Rejected [D].

**Claim 5: every boot-chain option states its saving per cold boot and per soft restart separately**, because ROM and loader run on both
(F.B00005-2) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120001-1 | The start stage begins the panel (reset low, time stamp) and hands over a deadline; it does not run a full panel init without a scheduler | Claims 2, 3 | 8 B record · ≈ 30 B | +0.25 s per boot | WORKING |
| R.120001-2 | Boot-time work is judged against the critical path (the panel), not its own length | Claim 2 | 0 | effort for nothing | WORKING |
| R.120001-3 | Every boot-chain option states its saving per cold boot and per soft restart separately | Claim 5 | 0 | false claims | WORKING |
| R.B00005-1 | Every timeline figure in the tree has one origin (reset), with relative figures in brackets | one origin | 0 | figures that cannot be added | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120001-1 | Boot with VBUS present | the loader adds its ≈ 500-sample key check; a ≈ 2 s full-speed USB burst of unknown source appears first; the boot is longer | T.12.013-B |
| E.120001-2 | A slow or large microSD card at boot | its identification stays off the panel's critical path (card screen after the panel) | T.12.013-B |
| E.120001-3 | Boot from FW2 (trial or fallback) | the same timeline plus the loader's FW2 search probes (B2.00.02, B2.00.03) | T.12.004-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120001-1 | Start stage pulls the panel reset low first and records when; the display service subtracts | ≈ 34 ms | 8 B record, ≈ 30 B code | B3.02.10 | WORKING |
| O.120001-2 | Picture during SLPOUT's 120 ms, light after; reset pulse cut to the controller's need | up to ≈ 0.09 s more | ≈ 100 B code; a device check for flashes | C8.01.02 | WORKING (pending the panel check) |
| O.120001-3 | Hand-over record: no second identification on the critical path | 0 ms to the menu; order | 128 B record, ≈ 200 B code | B4.00.01 | WORKING |
| O.120001-4 | remap-bit warm path | ≈ 0.4 s per soft restart, nothing on a cold boot | 10-13 KB PMU-SRAM for good | — | rejected (B1.00.01) |
| O.120001-5 | Own loader | ≈ 0.3-0.4 s per boot, cold and soft | a loader-area write | B2.00.07 | an open decision |
| O.B00005-1 | PMU-SRAM warm re-entry stub | ≈ 0.3-0.4 s × reboot rate | 1-2 KB PMU-SRAM for good + the remap hazard | — | rejected (Claim 4) |

## 7. Corruption modes
None: the timeline writes nothing persistent. Corruption during boot is in B7.00.09.

## 8. Protection and security
None of the timeline is a security boundary. Fact relevant elsewhere: the loader prints its banner (build date, version, boot device) into
the Bluetooth module's receive line on every boot (C11.01.03).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Is the loader ≈ 0.3-0.4 s and the panel critical on the device? | T.12.013-B (camera on the backlight or GPIO pulses beside the host log, a cold power-on without cable) | loader ≈ 0.3-0.4 s, lit at ≈ 0.65-0.79 s | loader outside the range, or a card identification > 0.25 s | the value of O.120001-1..3 and of an own loader |
| Stock boot to menu | T.12.013-B (same run with stock) | longer | — | comparison only |
| Play → first sample on the device | T.B0.004-D | 45-85 ms | > 100 ms | F.B00005-1 |

## 10. Cross-links
- [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) — lock and clocks behind the start stage's figures.
- [A3.00.06 Resets and safe states](../../board/00-board/06-resets-and-safe-states.md) — the board during the loader's window.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — what the loader does in its ≈ 0.3-0.4 s.
- [B3.01.05 Parallel start: panel and storage together](../03-start-stage/05-parallel-start.md) — overlapping the panel with storage.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../04-first-set-up/10-board-chips.md) — the panel reset edge and t₀.
- D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix — the first picture (firmware hook).

## 11. Sources
### Public sources
AP30-LOADER-STUDY (boot ROM dump, main flow, hardware bring-up, boot time); AP30-EMU-TIMELINE-2026-12; AP30-RECOVERY-RECORDS; MUNIX@8e4d7b4.
