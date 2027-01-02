# A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)

> A2.18.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How does a command leave the host, and how does the driver know it went? The driver writes CMDARG (and, for data commands,
BLKSIZ, BYTCNT, the FIFO pre-fill), then one store to CMD with bit 31 `start_cmd`; the card side latches the command and clears
`start_cmd`; the command-done bit (RINTSTS bit 2) follows a response **or** a response timeout. The host holds one command in progress
plus one buffered; a third store, or a store while `start_cmd` is still set, raises HLE and is not taken. The host does **not** wait for
a busy card (DAT0 low) before a command, even with `wait_prvdata_complete`: STATUS bit 9 is the only busy indicator and the driver must
poll it. There is no hardware busy timer: every wait needs a software limit. Status: facts SETTLED by the TRM and the stock image;
whether a CMDARG store under HLE replaces a queued command's argument is open (test T.A2.603-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021802-1 | `start_cmd` (CMD bit 31) is the handshake bit: software sets it, the CIU clears it once it has latched the command; while it is set software must not write the command registers, a write raises HLE | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 31 |
| F.021802-2 | The CIU holds **one command in progress plus one buffered**; a third raises HLE | [V TRM] | RK-TRM-1.0 ch10.5.2 "No-Data Command" step 3, "Clock Programming" |
| F.021802-3 | A normal command copies CMD, CMDARG, TMOUT, CTYPE, BLKSIZ, BYTCNT into the CIU at the moment it is taken | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 21 ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-11) |
| F.021802-4 | Lines: CLK (host output), CMD (bidirectional, push-pull here; open-drain only for MMC identification, which this register set cannot select), DAT0-3 (EMMC pads up to DAT7) | [V TRM] | RK-TRM-1.0 ch10.6 / ch11.6 pin tables; [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-26 |
| F.021802-5 | Every command and response carries a CRC7; the host checks the response CRC if CMD bit 8 is set; the card checks the command CRC | [S SD301] + [V TRM] | SD301 § 4.7; RK-TRM-1.0 ch10.4 CMD bit 8 |
| F.021802-6 | `use_hold_reg` (CMD bit 29) must be 1 for SDR12/SDR25 (= default / high speed) with a non-zero drive phase; this chip has no phase registers, so the drive-clock relation is fixed by the silicon | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 29, table 10-1; absence in the map |
| F.021802-7 | Stock and MUNIX set bit 29 on every card command and both run 4-bit at 48-50 MHz without errors; MUNIX's clock-update command (no card traffic) goes without it | [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M6a, REC:M6b] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; REC:M6a; REC:M6b |
| F.021802-8 | `wait_prvdata_complete` (bit 13) does **not** wait for card busy on DAT0 on this host family; the stock loader was seen failing at once with status 0x400 on a wait-previous command sent under busy | [S public driver] + [V TRM] + [V loader behaviour] | DW-MSHC-public; RK-TRM-1.0 ch10.4 CMD bit 13 |
| F.021802-9 | Bit 21 `update_clock_registers_only`: no command-done follows | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 21 |
| F.021802-10 | Bit 15 `send_initialization` sends 80 clocks before the command | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 15 |
| F.021802-11 | Bit 14 `stop_abort_cmd` for CMD12 (and SDIO abort), with bit 13 = 0 so that it goes out during data | [V TRM] | RK-TRM-1.0 ch10.5 "Sending Stop" |
| F.021802-12 | Bit 12 `send_auto_stop`: the TRM says "set according to Table xx" and ch10 refers to "Table 11-3/11-4": the auto-stop table is missing | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 12 |
| F.021802-13 | RESP0 holds a short response; a long response R3..R0 = bits 127..0 (including CRC7 and bit 0); RESP1 holds the auto-stop response | [V TRM] + [M CSD decode] | RK-TRM-1.0 ch10.5.2; [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) |
| F.021802-14 | TMOUT (+0x14): 31:8 data / host-timeout in `cclk_out` periods, 7:0 response timeout; reset 0xFFFFFF40; the TRM recommends response 0x64 while resetting to 0x40 | [V TRM] | RK-TRM-1.0 ch10.4 TMOUT, ch10.5.2 step 6 |
| F.021802-15 | After a **response timeout, DTO is never set** (by design) | [V TRM] | RK-TRM-1.0 ch10.5.2 "Data Transfer Over" ([A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md)) |
| F.021802-16 | The register set has no busy timer: write busy (DAT0 low after a write) is covered by no hardware timeout on this host | [V TRM] (absence) + [D § 3 D3] | RK-TRM-1.0 ch10.4 |
| F.021802-17 | STATUS reset value 0x406 = `data_state_mc_busy` 1 + FIFO empty + TX watermark; measured at image entry 0x8906 (bit 10 = 0) | [V TRM] + [M REC:M6a] | RK-TRM-1.0 ch10.4 STATUS; REC:M6a |
| F.021802-18 | At image entry STATUS `response_index` read 17 (CMD17): (0x8906 >> 11) & 0x3F = 0x11 | [M REC:M6a] + [D] | REC:M6a |
| F.021802-19 | Stock's request routine waits for card busy when asked (≤ 5 s), refuses a command while `start_cmd` is still set, resets a non-empty FIFO, pre-fills ≤ 32 words for a write, sends, waits for command-done (≤ 1 s) and for data-over (≤ 5 s), decodes errors ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) and clears all statuses | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021802-20 | Stock uses bit 16 of its own flag word as "wait busy afterwards" and clears it before the CMD store; CMD bits 20:16 (`card_number` in the generic IP) are reserved here | [V stock V1.7.8] + [V TRM] | STOCK-V1.7.8; RK-TRM-1.0 ch10.4 CMD |
| F.021802-21 | MUNIX has exactly two stores to CMD: the general one, which strips the write-direction bit, and the write store, compiled only with the block-write option | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021802-22 | MUNIX writes CMDARG/CMD without first checking `start_cmd` = 0: after a 50 ms start-bit timeout the next call writes command registers while start may still be set → HLE, and the argument of the queued command is possibly replaced [U] (**MUNIX, not fixed**) | [V munix@8e4d7b4] + [U] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; test T.A2.603-W |
| F.021802-23 | MUNIX stores RINTSTS, CMDARG, CMD with no barrier (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021802-24 | MUNIX waits for R1b busy only after CMD7 / CMD12 (and, with writes built in, after every write and before the next): the correct set for its allowed commands | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021802-25 | MUNIX response timeout 0xFF (TMOUT = 0xFFFFFFFF: 255 clocks; 0.64 ms at 400 kHz) | [V munix@8e4d7b4] + [D] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |

**CMD (+0x2C) fields** (dangers of bits 24-28 and of any stray store: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md)):

| F-id | Statement (bit · name · the value the hardware allows or requires) | Mark | Source key |
|---|---|---|---|
| F.021802-26 | 31 `start_cmd`: 1 to send; cleared by the CIU (polled with a software limit) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-27 | 30: reserved, 0 | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-28 | 29 `use_hold_reg`: 1 for every card command on this chip (F.021802-6) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-29 | 28 `volt_switch` (CMD11): **0 always**: no 1.8 V on these pads | [V TRM] + [V DS] | RK-TRM-1.0 ch10.4 CMD; RK-DS-1.8 pad supplies |
| F.021802-30 | 27 / 26 / 25 `boot_mode` (alternate) / `disable_boot` / `expect_boot_ack`: 0 | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-31 | 24 `enable_boot` (mandatory boot: holds CMD low): **0 always** | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-32 | 23:22 reserved, 20:16 (`card_number` in the generic IP): 0 | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-33 | 21 `update_clock_registers_only`: 1 only in the clock procedure ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-34 | 15 `send_initialization`: 1 on the first command after power-on (CMD0) only | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-35 | 14 `stop_abort_cmd`: 1 for CMD12; then bit 13 = 0 | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-36 | 13 `wait_prvdata_complete`: 1 for every other command (table 10-2); does not cover busy (F.021802-8) | [V TRM] | RK-TRM-1.0 ch10.4 CMD, table 10-2 |
| F.021802-37 | 12 `send_auto_stop`: 0 today (stock and MUNIX send CMD12 themselves); O.021802-1 | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-38 | 11 `transfer_mode` (stream): 0 always (stream is MMC 1-bit only) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-39 | 10 `wr`: 1 only for CMD24/25 | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-40 | 9 `data_expected`: 1 for data commands | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-41 | 8 `check_response_crc`: 1 except R3 (ACMD41 / CMD1 OCR) | [V TRM] + [S SD301] | RK-TRM-1.0 ch10.4 CMD; SD301 § 4.9 |
| F.021802-42 | 7 `response_length`: 1 for R2 (CMD2, CMD9, CMD10) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-43 | 6 `response_expect`: 0 for CMD0 (and CMD4, CMD15) | [V TRM] | RK-TRM-1.0 ch10.4 CMD |
| F.021802-44 | 5:0 `cmd_index` | [V TRM] | RK-TRM-1.0 ch10.4 CMD |

**STATUS (+0x48)**:

| F-id | Statement (bits · field · what it tells) | Mark | Source key |
|---|---|---|---|
| F.021802-45 | 31 / 30 `dma_req` / `dma_ack`: the TRM's DMA reset sequence waits until `dma_req` = 0 ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-46 | 29:17 `fifo_count` (13 bits): words in the FIFO; drives a polled PIO loop ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-47 | 16:11 `response_index`: index of the last response (incl. auto-stop): useful for forensics (F.021802-18) | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-48 | 10 `data_state_mc_busy`: data state machine busy; reset value listed 1 (F.021802-17) | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-49 | 9 `data_busy` = NOT DAT0: the card is programming when 1: **the only busy indicator** | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-50 | 8 `data_3_status` = DAT3: 1 with the pull-up; not a presence indicator on the AP30 ([A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md)) | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-51 | 7:4 `command_fsm_states`: 0 idle … 15 (+3 states shown as 0); forensics after a hang | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-52 | 3 / 2 `fifo_full` / `fifo_empty` | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |
| F.021802-53 | 1 / 0 TX / RX watermark reached: not qualified by a transfer | [V TRM] | RK-TRM-1.0 ch10.4 STATUS |

## 3. Derivation
**D1. Command timing** [D; frame lengths S SD301]. Command 48 bits; response R1/R3/R6/R7 48 bits, R2 136 bits; NCR (command end →
response) 2..64 clocks; NCC 8 clocks. `t_cmd,max = (48 + 64 + 48 + 8) / f_card` → **420 µs at 400 kHz, 3.5 µs at 48 MHz** (card clock,
independent of the core clock); R2 adds 88/f. The response-timeout field 0x40 = 64 clocks = exactly the SD NCR limit; MUNIX's 0xFF =
255 clocks (0.64 ms at 400 kHz); the TRM's suggested 0x64 = 100 clocks. Any of the three is legal; 0x40 is the tightest that still
covers NCR.

**D2. Timeouts from TMOUT** [D]. Data / host timeout = `TMOUT[31:8] / f_card`: 0xFFFFFF clocks = **41.9 s at 400 kHz, 0.70 s at 24 MHz,
0.35 s at 48 MHz, 0.34 s at 50 MHz**. SD read limit 100 ms, write 250/500 ms [S SD301 § 4.6.2]: at 48-50 MHz the hardware read timeout
(0.34 s) lies above the SD read limit (it never fires early), but write busy is covered by no hardware timeout at all (F.021802-16) → a
software limit (real cards need up to 3 s). The host timeout shares the counter: a PIO reader that leaves the FIFO full for 0.34 s at
50 MHz gets HTO [V TRM TMOUT] ([A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md)).

**D3. Why the driver must poll busy itself.** DAT0 low = card programming [S SD301]; the host exposes it only as STATUS bit 9
(F.021802-49); `wait_prvdata_complete` waits for the *host's* previous data phase, not for the card (F.021802-8; the stock loader fails on exactly this). A command sent to a busy card other than CMD12/CMD13 is illegal in PRG [S SD301 § 4.3]. So: R.021802-1.

**D4. Ordering of the setup stores.** 0x6000_0000+ is Normal memory ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-8); Armv7-M allows reordering of Normal
accesses to different addresses [V ARM-v7M-ARM A3.7]. Cortex-M3 r2p0 issues stores in order through a one-entry write buffer
[V ARM-M3-TRM-r2p0 (DDI 0337G) 12.11], so a barrier-less sequence (F.021802-23) works on this core; a `DMB` before the CMD store makes
it architectural at ~1 cycle, and a `DSB` before sleeping on an interrupt the store causes ensures the store has left the core
([A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md)).

**D5. The handshake under a dead CIU.** If `cclk_in` is gated or the CIU hangs, `start_cmd` never clears (F.021802-1) and every
command times out; the store stays latched ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D1 item 3). Recovery needs `cclk_in` (CTRL bit 0 self-clears only with it):
check CLKGATE1 first, then controller reset (E.021802-2).

**D6. Core-clock cost of one command** [D; APB/AHB figures from REC:T10]. One command from the driver's side = about 4 setup stores +
1 CMD store + a poll loop on CMD and RINTSTS (AHB loads on the host). The card-side time (D1) dominates: 3.5 µs at a 48 MHz card clock
is ≈ 700 core cycles at 200 MHz, ≈ 500 at 144 MHz, ≈ 170 at 48 MHz; the host loads in the poll loop are not separately recorded [U].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021802-1 | The host does not wait for card busy: before any command except CMD12/CMD13, STATUS bit 9 must read 0, within a bounded wait | D3, F.021802-8, F.021802-49 | 0 B · ~16 B [E] · ≥ 1 AHB load per command (more while busy) · 0 | command refused or an illegal command in PRG; loader-style spurious failures | SETTLED (forced by F.021802-8, -49; SD rule [S]) | C6.01.04 Every storage wait is bounded, and waits sleep, C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021802-2 | A store to the command registers while `start_cmd` = 1 raises HLE: before writing CMDARG/CMD, `start_cmd` must be 0; if it does not clear within the limit, a controller reset, never a second store on top | F.021802-1, F.021802-2, F.021802-22 | 0 B · ~12 B [E] · 1 AHB load per command · 0 | HLE; argument of a queued command possibly replaced (T.A2.603-W) | WORKING (mandatory if T.A2.603-W refutes) | C1.01.15 Storage host for the internal flash (EMMC controller), C1.01.16 Storage host for the card slot (SDMMC controller) |
| R.021802-3 | The host window is Normal memory: only a `DMB` between the setup stores and the CMD store, and a `DSB` before sleeping on the interrupt it causes, make the order architectural | D4 | 0 B · 4-8 B · ~1-3 cycles per command · 0 | works on r2p0 by implementation only; breaks on a reordering implementation | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021802-4 | No hardware event is guaranteed (no DTO after RTO, no busy timer): every wait on `start_cmd`, command-done, data-over and busy needs its own software limit (start ≤ 50 ms, command phase ≤ 200 ms, write busy ≤ 3 s are today's values) | F.021802-15, F.021802-16, D2, [A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md) | 0 B · ~8 B per wait [E] · 1 timer read per poll turn · 0 | a hung driver on a missing event | SETTLED (forced by F.021802-15, -16) | C6.01.04 Every storage wait is bounded, and waits sleep, C3.02.05 Every wait is bounded, and sleeps when longer than ~1 ms |
| R.021802-5 | CMD bits with lasting or card-changing effects: bit 29 = 1 for card commands; bits 24-28 = 0 always; bit 21 only in the clock procedure; bit 10 only for CMD24/25 | F.021802-6, F.021802-26..44; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) | 0 B · 0 B (constants) · 0 · 0 | boot-mode stuck CMD line, 1.8 V card, clock glitch mid-block, a read turned into a write | SETTLED (forced by the TRM CMD table) | C6.01.03 The hard command allow-list |
| R.021802-6 | STATUS bit 10 resets to 1 with no card activity: card busy can be read only from bit 9 | F.021802-17, F.021802-48 | 0 · 0 · 0 · 0 | false waits on the reset value of bit 10 | SETTLED (forced by F.021802-17) | C1.01.15 Storage host for the internal flash (EMMC controller) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021802-1 | HLE on a command store | retry once after `start_cmd` clears; a second HLE = a foreign writer → fail-stop and report | T.A2.603-W |
| E.021802-2 | `start_cmd` stuck at 1 (no `cclk_in`, or CIU hung) | every command times out: check CLKGATE1, then controller reset (needs `cclk_in`) | — |
| E.021802-3 | STATUS bit 10 reset value 1 read as "busy" | use bit 9 for card busy | — |
| E.021802-4 | Response timeout on any command | DTO will never come (F.021802-15): do not wait for it; for CMD24/25 follow the write-error path of [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021802-1 | `send_auto_stop` (bit 12) for CMD18 | one command round trip (~5-50 µs incl. software at a 48 MHz card clock) per multi-block read | 0 B · ~20 B [E] (RESP1 read, ACD bit) · −1 command per read · ≈ 0; an auto-stop on a read that ended in error needs care; the TRM's auto-stop table is missing (F.021802-12) | medium | a device test of auto-stop after an error | open: C6.01.06 Read cost and large reads |
| O.021802-2 | Response timeout 0x40 (NCR exact) instead of 0xFF | faster failure on a silent card (0.48 ms less at 400 kHz per try) | 0 · 0 (a different constant) · 0 · 0 | high | — | open: C1.01.15 Storage host for the internal flash (EMMC controller) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021802-1 | the argument of a queued command | CMDARG written while `start_cmd` = 1 (F.021802-22) [U whether replaced] | HLE bit; STATUS response_index ≠ expected | controller reset, re-issue | R.021802-2 (**MUNIX, not fixed**) |
| C.021802-2 | the block being programmed | a command other than CMD12/CMD13 (or CMD0) to a busy card | card status errors | none for the lost block | R.021802-1, R.021805-3 |

Stray CMD stores and their lasting effects on the cards: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 7.


## 8. Protection and security
The CMD register is the one store that acts on the card; whoever can write it issues any command with the current CMDARG, and with
no MPU on either core that is any code that can form the host address (core-B code included). What the card stores persists across
every reset. The command-path defences that cost nothing: the single general CMD store site that strips the write bit (F.021802-21),
the bit rules of R.021802-5, and HLE as a detector of a second writer (E.021802-1: detection, not prevention). Reach, parking of
CMDARG and the fail-stop gate: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021802-1 | T.A2.603-W: CLKENA = 0 without update (card clock off), store CMD13, then CMDARG = X before start clears | HLE set, queued command keeps its argument | argument replaced (then R.021802-2 is mandatory, not just safe) | R.021802-2, C.021802-1 |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — two clock domains, register map; C6.00.02 SD protocol facts the kernel stands on — card states, CMD13, R1 bits, spec limits;
  [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) — ordering of Normal accesses; [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) — when a store has left the core.
- Down: C6.01.04 Every storage wait is bounded, and waits sleep — the limits; C6.01.05 Recovery from an uncertain card state — after a timeout; C6.01.03 The hard command allow-list — which indices may be sent; C1.01.15 Storage host for the internal flash (EMMC controller),
  C1.01.16 Storage host for the card slot (SDMMC controller) — driver contracts; C3.02.05 Every wait is bounded, and sleeps when longer than ~1 ms — sleeping waits.
- Sideways: [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) — what the command bits raise; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — stray CMD stores; [A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md) — missing command-done on
  this host family; [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) — the update-only command.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch10.4 CMD, STATUS, TMOUT; ch10.5.1, ch10.5.2; tables 10-1, 10-2; "Sending Stop"; ch10.6 / ch11.6 pin tables.
- RK-DS-1.8 — pad supply voltages (no 1.8 V signalling on the storage pads).
- ARM-v7M-ARM — A3.7. ARM-M3-TRM-r2p0 — DDI 0337G 12.11.
- SD301 — §§ 4.3, 4.6.2, 4.7, 4.9 ([S], not read first-hand).
- DW-MSHC-public — wait_prvdata_complete does not cover card busy (public driver behaviour).
- STOCK-V1.7.8 — request routine, busy wait, flag word.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c.
- REC:M6a, REC:M6b.
