# A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)

> A2.18.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What does each host raise, how are the events cleared, and what must follow each error so that neither the host nor the card is left
waiting? One level-sensitive line per host (EMMC 3, SDMMC 4), core A only; `int = CTRL.int_enable ∧ OR(RINTSTS ∧ INTMASK)`; bits clear
by writing 1, and an ISR that returns without clearing re-enters at once (storm). RINTSTS logs every event, masked or not, so polling
works. The error bits split into command-phase (RE, RCRC, RTO) and data-phase (DCRC, DRTO, SBE, EBE) errors; HTO on a write is not an
error. The recovery state machine (§ 3 D1) covers two driver faults the hardware invites: a CMD25 whose response is lost must still be
stopped (CMD12 → CMD13), and CMD0 must never reach a card that is still programming. Stock has both faults; today's MUNIX code handles
both. Stock's INTMASK enables FRUN, not HTO, and masks SBE forever after the first one. Status: facts SETTLED by the TRM and the stock
image; recovery constraints WORKING (they rest on the SD specification [S]); MINTSTS bit 16 (a busy-end event?) open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021805-1 | NVIC lines: SDMMC **4** (`sdmmc_int`, exception 20, vector offset 0x50), EMMC **3** (`emmc_int`, exception 19, 0x4C); level, active high, not programmable; core A only | [V TRM] + [V stock V1.7.8] + [M REC:M3b] | RK-TRM-1.0 table 2-1, ch2.3; STOCK-V1.7.8 (registers 0x14 / 0x13); REC:M3b; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| F.021805-2 | Stock priority byte for both lines 0x40 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-3 | Line equation: `int = CTRL.int_enable ∧ OR_i(RINTSTS[i] ∧ INTMASK[i])` (+ the SDIO bit gated by its mask); MINTSTS = RINTSTS ∧ INTMASK | [V TRM] | RK-TRM-1.0 ch10.4 CTRL bit 4, MINTSTS |
| F.021805-4 | Clearing: write 1 to the RINTSTS bit; 0 leaves it. RINTSTS bits are logged **whether masked or not** | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-5 | RXDR/TXDR are threshold events; in PIO-interrupt mode stock moves data, then clears the bit (moves 16 words, then `RINTSTS = 0x20`). Whether the bit sets again while the level condition persists is not stated; stock's order works on the device | [V stock V1.7.8] + [U] | STOCK-V1.7.8; RK-TRM-1.0 ch10.4 |
| F.021805-6 | After a response timeout DTO is never set (by design) | [V TRM] | RK-TRM-1.0 ch10.5.2 ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-15) |
| F.021805-7 | On a negative CRC status during a multi-block write (DCRC) the controller **continues sending all remaining blocks** | [V TRM] | RK-TRM-1.0 ch10.5 note under "Error Handling" ([A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md)) |
| F.021805-8 | Bit 16 confusion: INTMASK bit 16 "sdio_int_mask" listed RO; RINTSTS bit 16 = SDIO interrupt (RO but "writes clear"); MINTSTS bit 16 = "new_int_status, 0: data_no busy int" (RW) while MINTSTS bit 24 = SDIO. Rockchip hosts in the public Linux driver use bit 24 for SDIO, this one bit 16. A busy-end interrupt may exist | [V TRM] + [S public driver] + [U] | RK-TRM-1.0 ch10.4 INTMASK, RINTSTS, MINTSTS; DW-MSHC-public; test T.A2.608-W |
| F.021805-9 | Stock's host init sets INTMASK = **0x283C** = bits 2 CD, 3 DTO, 4 TXDR, 5 RXDR, **11 FRUN**, 13 SBE; HTO (bit 10) is not enabled (an earlier specification note that called it "host timeout" was wrong) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-10 | Stock's interrupt service: RXDR moves 16 words, clears; TXDR moves ≤ 16 words, clears; CD/DTO set event bits; **SBE also clears INTMASK bit 13 and never sets it again until the next host init**; FRUN/HLE just cleared | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-11 | Stock's host init enables the NVIC line right after registering the ISR (line 4 for controller 0, line 3 for controller 1) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-12 | Stock's request error decode maps RTO, DCRC, EBE, SBE and DRTO to its own error codes (EBE not for CMD14 reads); it clears all statuses afterwards and checks the response CRC and RE only above 400 kHz | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-13 | Stock's block read/write routines: CMD17 0x2351 / CMD18 0x2352; CMD24 0x2758 / CMD25 0x2759; CMD12 = **0x414C** (stop, CRC, response, no wait-prev, no busy wait) after a multi-block transfer **only if** the result was OK / EBE / DCRC (/ DRTO for reads); **after a response timeout on CMD25 no CMD12 is sent** | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021805-14 | MUNIX polls: INTMASK 0, CTRL bit 4 = 0 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021805-15 | MUNIX CMD12: stop bit, wait CD/RTO ≤ 50 ms, then busy ≤ 500 ms (sleeping between looks after 0.5 ms when block writes are built in) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021805-16 | MUNIX abort = FIFO + DMA reset (+ CMD12 when asked); the TRM's full sequence is controller + FIFO, wait `dma_req` = 0, FIFO again, clear RINTSTS; the public Linux driver adds a clock-update command after every controller reset | [V munix@8e4d7b4] + [V TRM] + [S public driver] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; RK-TRM-1.0 ch10.5 "Controller/DMA/FIFO Reset Usage"; DW-MSHC-public |
| F.021805-17 | **Fault 1 (lost write response)**: stock sends no CMD12 after a command-phase failure of CMD25 (F.021805-13), a pattern inherited from the SDK. MUNIX today aborts **with** CMD12 on all three command-phase failures of a write (start timeout, command-phase timeout, RTO/RCRC/RE), for single-block writes too, then polls CMD13 until the card leaves PRG (≤ 600 ms) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c |
| F.021805-18 | **Fault 2 (CMD0 under busy)**: a write timeout followed by re-identification sends CMD0 without a look at busy (stock; MUNIX snapshots before today). MUNIX today, with block writes built in, asks "may the card be reset?" before CMD0 in identification and in going idle: it waits ≤ 500 ms per call and up to 3 s in all; a card still busy gets no CMD0 | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/sdcard.c, soc/rknanod/mshc/mshc.c |
| F.021805-19 | SD rule: a reset (CMD0) "will terminate any pending or active programming operation. This may destroy the data contents on the card" | [S SD301] | SD301 § 4.3 |
| F.021805-20 | MUNIX after a failed read: CMD12 first (also after a single-block read), then CMD13; a timeout with the card back in TRAN is reported as "no data at that place", not as a silent card; CRC and data errors are read again twice at most, timeouts not | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/sdcard.c |

**RINTSTS / MINTSTS / INTMASK bits**:

| F-id | Statement (bit · name · set when · what it means for the driver) | Mark | Source key |
|---|---|---|---|
| F.021805-21 | 0 CD card detect: `card_detect_n` changes (after debounce); no pad → keep masked | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-22 | 1 RE response error: response bad (index / end bit) → command failed; retry ≤ 2, then recover (D1) | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-23 | 2 CD command done: response received **or** response timeout → completion of the command phase | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-24 | 3 DTO data transfer over: data phase ended or terminated; never after RTO → read: drain FIFO remainder; DMA: only after the DMA flushed | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-25 | 4 TXDR: count ≤ TX_WMark → PIO write: fill | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-26 | 5 RXDR: count > RX_WMark → PIO read: drain | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-27 | 6 RCRC: response CRC bad → command failed (stock ignores it at ≤ 400 kHz) | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-28 | 7 DCRC: read data CRC bad / **negative CRC status on a write** → read: CMD12 + retry; write: stop at once (FIFO reset + CMD12), F.021805-7 | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-29 | 8 RTO response timeout (boot: BAR): no response within TMOUT[7:0] → command not answered; for a write command → F1 | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-30 | 9 DRTO data read timeout (boot: BDS): no start bit within TMOUT[31:8] → read failed; CMD12 | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-31 | 10 HTO host starvation (or volt-switch): FIFO empty (write) / full (read) for TMOUT[31:8] while the card clock is stopped → **not an error on writes** (refill continues the clock, TRM block-write step 7); on PIO reads a symptom of a starved CPU | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS, ch10.5.2 block-write step 7 |
| F.021805-32 | 11 FRUN: software read an empty / wrote a full FIFO → a software bug or a stray FIFO access ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md)) | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-33 | 12 HLE hardware locked write: CMD written while two commands are queued (or start set) → retry after `start_cmd` clears; repeated HLE = a second writer ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-34 | 13 SBE start-bit error: no start bit on all data lines in a read (wrong width / a line stuck) → read failed | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-35 | 14 ACD auto-command done: auto-stop finished (only with CMD bit 12) | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-36 | 15 EBE end-bit error / write no CRC: read end bit missing / **card answered no CRC status on a write** → the card did not take the block; stop + CMD13 | [V TRM] | RK-TRM-1.0 ch10.4 RINTSTS |
| F.021805-37 | 16 sdio_interrupt (RINTSTS) / "new_int_status, 0: data_no busy int" (MINTSTS only, RW): SDIO card interrupt / possibly a busy-end event → masked / [U] (T.A2.608-W) | [V TRM] + [U] | RK-TRM-1.0 ch10.4 MINTSTS |
| F.021805-38 | 24 sdio_interrupt (MINTSTS): masked | [V TRM] | RK-TRM-1.0 ch10.4 MINTSTS |

## 3. Derivation
**D1. Recovery state machine** (the driver must drive it; assumptions: SD card states per [S SD301 § 4.3]).
```
 command phase:  RTO ─┬─ read cmd (17/18)        → nothing was started → retry ≤ 2, then "silent card"
                      ├─ write cmd (24/25)        → card may be in RCV (response lost) → F1
                      └─ other                    → retry ≤ 2
                 RCRC / RE                         → response unreliable; for 24/25 → F1; else retry
 data phase:     DCRC / SBE / EBE / DRTO (read)    → CMD12 (stop bit, no wait-prev) → CMD13 until TRAN → retry
                 DCRC / EBE (write)                → FIFO reset (the host keeps sending otherwise, F.021805-7) → CMD12
                                                     → CMD13 until TRAN (≤ 3 s) → ACMD22 (blocks well written) → retry the rest
                 timeout without any bit           → full reset sequence → CMD12 → CMD13
 F1 (fault 1):    CMD12 with stop bit → wait CD/RTO (RTO is fine: card already in TRAN) → busy ≤ 3 s → CMD13: state 6
                  (RCV) → CMD12 again; state 7 (PRG) → wait; TRAN → done
 full reset sequence (TRM "Controller/DMA/FIFO Reset Usage", DMA mode): CTRL = controller | FIFO → wait 0 →
                  wait STATUS.dma_req = 0 → CTRL = FIFO → wait 0 → RINTSTS = all → reset + reprogram the DMAC channel
                  → clock update command (re-sync the CIU clock registers; the public Linux driver does it after every reset)
 "silent card" (CMD13 unanswered after the above): R.021805-3 → re-identify. Never CMD0 under busy.
```
Why F1 is needed [D]: the card may have taken CMD25 although its response was lost or corrupted (the public Linux driver history reports
"many hangs when CMD25 response contained a CRC error", and this IP goes on to the data phase after a response CRC error —
[A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md)). Without a stop the card stays in RCV, the next command fails, the card is re-identified, and the
re-identification sends CMD0 (fault 2). A CMD12 to a card already in TRAN is illegal there and gets no answer: cost ≤ 50 ms, accepted.
Why TCBCNT cannot replace ACMD22: it counts what the host sent, not what the card programmed ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) F.021803-17).

**D2. Why a level line forces "clear, then return"** [D from F.021805-1 level type + NVIC behaviour: a level input stays pending while
asserted, ARM-v7M-ARM B3.4]. An ISR that returns without clearing the bit it serviced re-enters at once: an interrupt storm that starves
every lower priority. Each re-entry costs 21.0 cycles at 48 MHz, 26.0 at 200 MHz (IRQ entry + exit [M REC:T10]) plus the ISR's host loads.
RINTSTS bits are logged whether masked or not (F.021805-4), so an ISR must clear every bit it read, and INTMASK stays minimal (CD and SDIO
always masked). The general storm analysis: C10.05.05 Interrupt storms: the breaker, C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound.

**D3. Reading stock's INTMASK.** With HTO masked and FRUN enabled (F.021805-9), stock gets an interrupt for a software FIFO fault but
none for starvation; with SBE masked after the first one (F.021805-10) a second start-bit error is seen only through the 5 s data
timeout. Neither is a data risk (back-pressure keeps data intact, [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) D4), but both hide evidence.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021805-1 | The host goes on after a lost or corrupted write response and the card may be in RCV: after any failed write command (RTO, RCRC, RE on CMD24/25) a CMD12 with the stop bit must follow, then CMD13 until TRAN; also whenever CMD13 reports state 6 (RCV) | D1 F1, F.021805-17 | 0 B · ~40 B [E] · ≤ 50 ms + busy per failure (rare) · 0 | card left in RCV; next command fails; re-identify with CMD0 → possible data loss | WORKING (card states [S]) | C6.01.05 Recovery from an uncertain card state |
| R.021805-2 | On DCRC/EBE during a write the host keeps sending the remaining blocks: FIFO reset at once, CMD12, CMD13 until TRAN, ACMD22 to learn how many blocks landed | F.021805-7, D1 | 0 B · ~60 B [E] (ACMD22 adds one 4-byte read) · per failure only · 0 | the host keeps sending the rest of the blocks after a rejected one | SETTLED (forced by F.021805-7) | C6.01.01 A write counts only when the card says it is finished |
| R.021805-3 | CMD0 terminates programming and may destroy data: after any reset or error where the card may have been programming, busy (STATUS bit 9) must be waited ≤ 3 s before CMD0; if still busy, CMD12; CMD0 only as the last resort | F.021805-18/19 | 0 B · ~40 B [E] · ≤ 3 s asleep, rare · 0 | the block being programmed destroyed | WORKING (SD rule [S]) | C6.01.05 Recovery from an uncertain card state, [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md) (the start stage's first CMD0) |
| R.021805-4 | The lines are level-sensitive and RINTSTS logs masked events: an ISR must clear every RINTSTS bit it read (W1C) and read back before returning; INTMASK never enables CD or SDIO; CTRL bit 4 only after the ISR exists and RINTSTS is clear | D2, F.021805-3/4 | 0 B · ~24 B [E] · 2 AHB accesses per interrupt · 0 | interrupt storm on line 3/4 | SETTLED (forced by F.021805-1, -4) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021805-5 | A short abort (FIFO + DMA reset) does not reset the CIU or wait for `dma_req`: if it is followed by another failure, the full reset sequence of D1 must run, then a clock-update command | F.021805-16 | 0 B · ~60 B [E] · per repeated failure only · 0 | a CIU left half-reset; DMA interface stuck with `dma_req` high | WORKING | C6.01.05 Recovery from an uncertain card state, [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) |
| R.021805-6 | HTO is not an error on writes and SBE needs re-arming: an interrupt mask, if ever used, enables HTO only for reads and keeps SBE enabled after the first occurrence | D3 | 0 · 0 · 0 · 0 | hidden starvation / start-bit evidence | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021805-1 | Response lost on CMD25 | F1 (CMD12, CMD13) before anything else | — |
| E.021805-2 | Negative CRC status mid-CMD25 | stop at once; ACMD22 | — |
| E.021805-3 | Card busy beyond 500 ms (a slow card) | wait asleep up to 3 s | — |
| E.021805-4 | Software timeout, then CMD0 while still busy | R.021805-3 | — |
| E.021805-5 | Interrupt storm from an unmasked sticky bit | clear all read bits; mask CD/SDIO | — |
| E.021805-6 | TMOUT data field reached during a long write busy | unknown whether DRTO fires on writes; write paths ignore DRTO only after measuring | T.A2.609-W |
| E.021805-7 | A read that ends in an error while auto-stop is on | care: the auto-stop result lands in RESP1/ACD ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) O.021802-1) | — |
| E.021805-8 | Card with unreadable sectors | error without data: CMD12 + CMD13, report "no data here", not "silent card" | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021805-1 | Interrupt-driven completion (CD, DTO, error bits) instead of sleep-polling | exact wake-up, fewer wake-ups (energy), lower latency than 0.25-2 ms sleep steps | 0 B · ~150 B [E] ISR · one interrupt (21-26 cycles + service) per command instead of poll turns · small gain [U] | medium | R.021805-4 discipline | open: C6.01.04 Every storage wait is bounded, and waits sleep |
| O.021805-2 | Skip the trailing CMD13 after successful reads | one command per read | 0 · −code · −1 command per read · 0; CMD13 still needed after errors | high | — | adopted and built: munix@8e4d7b4 sends CMD12/CMD13 only after a failed read (C6.01.05 Recovery from an uncertain card state) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021805-1 | the block being programmed | CMD0 to a busy card (fault 2) | later read-back / checksum | redundancy above the block layer | R.021805-3 |
| C.021805-2 | the card's state (left in RCV) | lost CMD25 response without CMD12 (fault 1) | CMD13 state 6 | F1 | R.021805-1 |
| C.021805-3 | blocks after a rejected one | host keeps sending after a negative CRC status | DCRC; ACMD22 count | retry the rest | R.021805-2 |
| C.021805-4 | evidence of a fault | masking or clearing an error bit another waiter needed | none | — | one writer per host ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) R.021801-1) |

## 8. Protection and security
Interrupt lines 3/4 reach core A only; a stray INTMASK/CTRL bit 4 store with a stuck bit causes a storm (availability only, caught by
the watchdog). Error handling matters for integrity, not confidentiality: the two driver faults (C.021805-1/2) turn a transient bus error
into data loss that persists on the card. Weakest path: core-B code (no MPU) can clear RINTSTS bits or store INTMASK and hide an error
from the driver. A hostile card can hold DAT0 busy forever or never answer; with every wait bounded (R.021802-4) that is denial of service
only ([A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) § 8) (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021805-1 | T.A2.608-W: CMD7 (R1b) with INTMASK = 0xFFFF; read MINTSTS/RINTSTS bit 16 after STATUS bit 9 falls | bit 16 stays 0 (no busy-end event) | bit 16 sets → interrupt-driven busy end possible | F.021805-8; O.021805-1 |
| Q.021805-2 | T.A2.609-W: write 1 sector with TMOUT data = 0x1000 clocks at 400 kHz (10 ms) to the MUNIX area while the card is slow | no DRTO during busy | DRTO set → write paths must ignore it | E.021805-6 |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — the host; [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) — command bits, busy, timeouts; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — lines 3/4; [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md) — level inputs; C6.00.02 SD protocol facts the kernel stands on — card states and R1 bits.
- Down: C6.01.05 Recovery from an uncertain card state — the kernel's recovery; C6.01.04 Every storage wait is bounded, and waits sleep — bounded waits; C6.01.01 A write counts only when the card says it is finished — CMD13 after writes;
  (faults 1 and 2 are fixed in MUNIX); C1.01.15 Storage host for the internal flash (EMMC controller), C1.01.16 Storage host for the card slot (SDMMC controller) — driver contracts.
- Sideways: [A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md) — the IP faults behind these constraints; C10.05.05 Interrupt storms: the breaker; C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound; [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) — DTO/HTO on data.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch2 table 2-1, § 2.3; ch10.4 RINTSTS/MINTSTS/INTMASK, CTRL bit 4; ch10.5.2; "Error Handling" note; "Controller/DMA/FIFO Reset Usage".
- ARM-v7M-ARM — B3.4.
- SD301 — § 4.3 ([S], not read first-hand).
- DW-MSHC-public — SDIO bit 24 on other Rockchip hosts; clock update after reset; Linux commits 43592c8736e8 (CMD25 response CRC hangs) and 46d179525a1f (data phase after a response CRC error).
- STOCK-V1.7.8 — host init, interrupt service, request error decode, block read/write routines.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c.
- REC:M3b, REC:T10 (IRQ rows).
