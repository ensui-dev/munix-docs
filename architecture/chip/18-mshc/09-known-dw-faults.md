# A2.18.09 Known DesignWare MSHC faults and their covers

> A2.18.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which faults of the DesignWare host family (as Rockchip uses it) must a driver assume, and which constraint covers each? Rockchip hosts
of this family sometimes never raise command-done or data-over; data-over is never set after a response timeout (by design, stated in
this chip's TRM); the controller goes on to the data phase after a response CRC error and keeps sending blocks after a negative CRC
status; `wait_prvdata_complete` does not wait for card busy; starvation and read timeout share one counter; and the public Linux
driver's conventions (auto-detected FIFO depth, FIFO offset from VERID, SDIO bit 24) break on this instance. The faults from the public
driver history were reported on other Rockchip chips; whether the RKNanoD shares each is [U], but every cover costs nothing on a healthy
bus, so all are assumed. Status: the faults this TRM states are SETTLED; the others are [S] from other chips, so their covers are
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021809-1 | **Rockchip hosts of this family: command-done or response-timeout sometimes never comes**, reported for "all the existing rockchip Socs using dwmmc" (2017) | [S public driver, other Rockchip chips] | DW-MSHC-public (Linux commit 03de19212ea3) |
| F.021809-2 | **RK3288: data-over never comes** after command-done, or after a data error | [S public driver, other chip] | DW-MSHC-public (Linux commit 57e104864bc4) |
| F.021809-3 | After a response timeout data-over is **never** set, by design | [V TRM] | RK-TRM-1.0 ch10.5.2 ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-15) |
| F.021809-4 | No CMD12 after a data timeout or end-bit error makes a card test suite fail on RK3288 | [S public driver, other chip] | DW-MSHC-public (Linux commit bdb9a90b3d12) |
| F.021809-5 | Data commands must not start while the card is busy; `wait_prvdata_complete` does not wait for DAT0 busy on this host family; the stock loader fails such a command at once with status 0x400 | [S public driver] + [V TRM] (no busy wait described) + [V loader behaviour] | DW-MSHC-public (Linux commit 0bdbd0e88cf6); RK-TRM-1.0 ch10.4 CMD bit 13 |
| F.021809-6 | Starvation (HTO) and the read timeout share one counter value (TMOUT[31:8]) | [V TRM] | RK-TRM-1.0 ch10.4 TMOUT |
| F.021809-7 | FIFO marks: RX ≤ depth − 2, half advised; the DMA burst must match FIFOTH MSIZE | [V TRM] | RK-TRM-1.0 ch10.4 FIFOTH |
| F.021809-8 | On a bad CRC status during CMD25 the controller **goes on sending** all blocks | [V TRM] | RK-TRM-1.0 ch10.5 note under "Error Handling" ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) F.021805-7) |
| F.021809-9 | The controller goes on to the data phase after a response CRC error | [S public driver, other chips] | DW-MSHC-public (Linux commit 46d179525a1f) |
| F.021809-10 | "Many hangs when CMD25 response contained a CRC error" were reported; the hang itself was a fault in the Linux driver, which never sent its stop | [S public driver, other chips] | DW-MSHC-public (Linux commit 43592c8736e8) |
| F.021809-11 | The public Linux driver performs a clock-update command after every CTRL reset | [S public driver] | DW-MSHC-public |
| F.021809-12 | Public-driver conventions that break on the RKNanoD: (1) FIFO depth auto-detect reads the reset RX_WMark, but FIFOTH resets to 0 → depth must be a constant (32); (2) the FIFO offset comes from VERID, which this map does not have → 0x200 a constant; (3) other Rockchip hosts use bit 24 for SDIO, this one bit 16 | [V TRM] + [S public driver] | RK-TRM-1.0 ch10.4; DW-MSHC-public; [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-53, [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) F.021803-12, [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) F.021805-8 |
| F.021809-13 | F.021809-1, -2, -4, -9, -10 were observed on other Rockchip chips; whether the RKNanoD shares them is unknown | [U] | test T.A2.620-H |

## 3. Derivation
**D1. Why assume every fault.** Each cover is a software limit or an extra stop command that costs a few bytes and, on a healthy bus,
no time (a limit that never expires; a CMD12 that is illegal in TRAN costs ≤ 50 ms only on the error path). Not covering a fault that is
present means a hung block server (no command-done, no data-over) or a card left in RCV (no stop after a lost response). The asymmetry
decides: assume all. Assumption that would change it: a cover that costs time on the healthy path (none of the listed ones does).

**D2. How the covers map onto the driver's state machine** ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) D1): F.021809-1/2/3 → every wait limited (command phase 200 ms,
data phase 200 ms + 2 × bus ≤ 1 s, busy ≤ 3 s); F.021809-4 → CMD12 after any data error, expecting "no answer" if the card is already in
TRAN (the card may still be in DATA after an unreadable sector); F.021809-9/10 → F1 (CMD12 + CMD13 after a failed CMD25 response);
F.021809-8 → FIFO reset at once + CMD12 on DCRC/EBE during a write; F.021809-5 → explicit STATUS bit 9 look before writes **and reads**;
F.021809-6 → HTO is no error on writes; on PIO reads it fires after 0.34 s at a 50 MHz card clock, so a task held off that long fails the
read and reads again; F.021809-11 → clock update after the full reset sequence.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021809-1 | Data-over never follows a response timeout and no busy timer exists: no wait for command-done, data-over or busy may be without a software limit (other Rockchip hosts also lose command-done and data-over) | F.021809-1/2/3, F.021802-16 | 0 B · ~8 B per wait [E] · 1 timer read per poll turn · 0 | hung block server | SETTLED (forced by F.021809-3, F.021802-16) | C6.01.04 Every storage wait is bounded, and waits sleep |
| R.021809-2 | A card may stay in DATA or RCV after a data error or a lost write response: CMD12 must follow a data timeout or end-bit error and any failed write command, accepting "no answer" | F.021809-4, F.021809-9, F.021809-10 | 0 B · ~40 B [E] · ≤ 50 ms on the error path only · 0 | card left in DATA/RCV; next command fails | WORKING (rests on [S] reports) | C6.01.05 Recovery from an uncertain card state ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) R.021805-1) |
| R.021809-3 | `wait_prvdata_complete` does not cover card busy: STATUS bit 9 must be looked at before reads as well as writes | F.021809-5 | 0 B · ~8 B · 1 AHB load per read command · 0 | spurious failures after a write (the loader's pattern) | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) R.021802-1) |
| R.021809-4 | HTO shares the read-timeout counter and only pauses a write: it must be ignored on writes and counted as a read failure only on PIO reads | F.021809-6 | 0 · 0 · 0 · 0 | false write errors | SETTLED (forced by the TRM block-write step 7) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021809-5 | The register set lacks the fields the public driver auto-detects from: FIFO depth 32, FIFO at 0x200 and SDIO at bit 16 must be constants | F.021809-12 | 0 · 0 · 0 · 0 | wrong depth/offset from a port of the public driver | SETTLED (forced by F.021801-53, F.021803-12) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021809-6 | After the full CTRL reset sequence, a clock-update command re-synchronises the CIU's clock registers | F.021809-11 | 0 B · ~8 B · one update command per full reset · 0 | CIU clock registers out of sync after reset [S] | WORKING | C6.01.05 Recovery from an uncertain card state |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021809-1 | Command-done never comes | 200 ms limit, then the full reset sequence | T.A2.620-H |
| E.021809-2 | Data-over never comes after RTO (by design) or after a data error (RK3288 report) | every data wait limited; never wait for DTO after RTO | — |
| E.021809-3 | CMD12 after a data error gets no answer (card already in TRAN) | accept (≤ 50 ms), go on to CMD13 | — |
| E.021809-4 | PIO reader held off > 0.34 s at a 50 MHz card clock | HTO → read fails → read again | — |

## 6. Optimisations
None: every cover is already at its minimum cost (a limit, or one command on the error path only); removing any of them would save
nothing measurable on a healthy bus.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021809-1 | blocks after a rejected one | the controller keeps sending after a negative CRC status (F.021809-8) | DCRC, ACMD22 count | retry the rest | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) R.021805-2 |
| C.021809-2 | the card's state | data phase run after a corrupted CMD25 response (F.021809-9) without a stop | CMD13 state 6 | F1 | R.021809-2 |
| C.021809-3 | the block being programmed | a missing event read as "card silent" → re-identify → CMD0 under busy | later read-back | none | R.021809-1 + [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) R.021805-3 |

## 8. Protection and security
These are reliability faults of the IP. Their security relevance is indirect: a hostile card can trigger the same paths deliberately
(never answer, hold busy, corrupt a CRC), so the covers double as denial-of-service bounds ([A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) § 8) (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**). Weakest path and
persistence: as the host's ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8); a fault here leaves nothing persistent except through C.021809-3.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021809-1 | T.A2.620-H (host-side analysis of device logs, no device write): count software-limit expiries per fault class in the block server's statistics over long playback and copy runs | zero or rare missing-event expiries | frequent missing command-done / data-over → the Rockchip fault is present on the RKNanoD; shorten limits to keep the stall budget | F.021809-13; limits in C6.01.04 Every storage wait is bounded, and waits sleep |

## 10. Cross-links
- Up: [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) — command path, busy, timeouts; [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) — error bits and recovery; [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) — FIFO, HTO.
- Down: C6.01.04 Every storage wait is bounded, and waits sleep; C6.01.05 Recovery from an uncertain card state; C1.01.15 Storage host for the internal flash (EMMC controller),
  C1.01.16 Storage host for the card slot (SDMMC controller).
- Sideways: C10.05.01 The SoC fault catalogue — the chip-wide fault list; C6.01.07 The stall budget and the pacing of work that can wait — how long a limit may hold a host.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch10.4 TMOUT, FIFOTH, CMD bit 13; ch10.5.2; "Error Handling" note.
- DW-MSHC-public — Linux dw_mmc commits 03de19212ea3, 57e104864bc4, bdb9a90b3d12, 0bdbd0e88cf6, 46d179525a1f, 43592c8736e8 (facts only); clock update after reset; depth/offset auto-detection; SDIO bit 24.
- STOCK-V1.7.8 — event waits (1 s, 5 s).
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c.
