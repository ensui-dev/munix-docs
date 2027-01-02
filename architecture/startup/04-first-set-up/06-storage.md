# B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel

> B3.02.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who brings the two SD/MMC hosts and the internal card to a usable state before the kernel, and what recurs?
Answer: today the internal SD NAND is identified **three or four times per boot**: by the ROM (to read the loader), by the stock loader
(1-bit at 24 MHz, no busy check before its first CMD0; it leaves the card selected), by the first stage (4-bit, high speed, then sent back to idle with CMD0), and by the
kernel again. **Proposed:** the start-up identifies the internal card once, brings it to 4-bit high speed, and hands it over **selected
in the transfer state (TRAN)** with its facts in the record (CCS, RCA, width, clock, sectors, a CID check value); the kernel confirms with
one CMD13 and identifies again only on a mismatch. Host set-up (clocks, controller reset, FIFO, card clock, width, pins, abort) is DOOR-5,
resident, because it must work when storage is what failed; card identification stays in the storage driver (a protocol, needed for the
card slot and recovery). The microSD host is left at reset values for the kernel's card-slot service. The rule "never CMD0 to a card that
is still programming" cannot be kept after a watchdog reset or power loss during a write, because the stock loader sends CMD0 before any
of our code runs: only an own loader could change that. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30206-1 | The internal SD NAND is SDSC: CCS = 0 (byte addressing), 4-bit high speed via CMD6, on the EMMC host at 0x60030000 | [M REC:M6a] | AP30-RECOVERY-RECORDS |
| F.B30206-2 | The ROM's internal-flash backend initialises and reads in 4-bit with CMD17/CMD18 and bounded waits; whether it checks busy before CMD0 is not in the notes | [V AP30-LOADER-STUDY § boot ROM storage; U] | B1.00.02 |
| F.B30206-3 | The stock loader probes SPI flash first (EMMC D4-D7 muxed to the SFC meanwhile), then identifies the card with the standard SD sequence starting with CMD0, with no busy check first; no bus-width switch: 1-bit at 24 MHz; command and data waits without timeout; its shutdown pulses a reset bit that does not reset the EMMC host | [V AP30-LOADER-STUDY § storage; M REC:M6a] | AP30-LOADER-STUDY |
| F.B30206-4 | At image entry the EMMC host is clocked (24 MHz, 1-bit), its pins muxed, the card selected in TRAN after the loader's reads; the SDMMC host at reset values | [M REC:M6a; V] | AP30-RECOVERY-RECORDS |
| F.B30206-5 | A reset (CMD0) of a card still programming may destroy the data contents | [S SD-PLS-3.01 § 4.3] | SD-PLS-3.01 |
| F.B30206-6 | Host rules: every wait bounded; the busy bit clear before any command but CMD12/13; start_cmd clear before writing CMDARG/CMD; card clock changed only through the update-clock command with the CIU idle; cclk_in running for any controller reset; a barrier before the command store; after a possible programming reset: busy wait, CMD12, CMD0 last | [V TRM-RKNANOD-V1.0 ch10 MSHC; S SD-PLS-3.01] | TRM-RKNANOD-V1.0 |
| F.B30206-7 | The card's longest write-busy is bounded by the SD specification's write timeout (250 ms for SDSC/SDHC, 500 ms for SDXC) and by an allocation-unit merge (≈ AU size / internal copy rate, e.g. 4 MiB / 20 MB/s ≈ 0.2 s); the often-quoted 3 s is a Linux driver timeout, a "dead card" bound, not a card property | [S SD-PLS-3.01 § 4.6.2; S Linux limit; D] | SD-PLS-3.01 |
| F.B30206-8 | Today's first stage: identify → width 4 → 25 MHz → high speed → 50 MHz → DMA reads → the IDB partition map → the slot by marker → kernel data and code with CRC → CMD0 at 400 kHz before the jump; built without the write path, so its identification's busy check is absent (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:66-86, :137; soc/rknanod/mshc/sdcard.c:109-118, :305-320] | MUNIX@8e4d7b4 |
| F.B30206-9 | Today's kernel identifies the internal card again (retried while busy, with watchdog check-ins), and the card slot identifies the microSD on insertion | [V MUNIX@8e4d7b4 services/inflash/inflash.c:47, services/cardslot/cardslot.c:25] | MUNIX@8e4d7b4 |
| F.B30206-10 | Sizes today: identification 884 B, host init 184 B, card clock 212 B, width 64 B, high speed 72 B, command engine 1,408 B (build measured for the start-up study) | [M nm] | MUNIX-BUILD-SIZES-2027-01 |
| F.B30206-11 | The second identification is off the boot's critical path (the panel is): 0 ms to the menu; a 4-bit high-speed identification takes ≈ 7.5 ms | [E] | AP30-EMU-TIMELINE-2026-12 |

## 3. Derivation
**Claim 1: the busy rule after an unclean reset is an own-loader matter.** After a watchdog reset or a power loss during a write, the ROM
and then the stock loader identify the card starting with CMD0 before our first instruction (F.B30206-2/3), which F.B30206-5 warns against.
No image code can apply the rule there. Mitigations inside the image: short fenced commits (C6) and, for resets MUNIX causes, finishing the
write, CMD12 if multi-block and a bounded busy wait before the reset (B3.02.11). The complete fix is an own loader that checks busy before
its CMD0 (B2.00.08) [D].

**Claim 2: handing the card over live saves the kernel's identification without losing recovery.** The first stage already brings the
card to 4-bit 50 MHz and then throws that away with CMD0 (F.B30206-8); the kernel repeats it (F.B30206-9). With RCA, CCS, width, clock and
sectors in the record, the kernel needs one CMD13 (R1 status: TRAN, matching RCA, no error bits, ≤ 0.1 ms) and falls back to
identification on any mismatch. Identification code stays in the storage driver for the card slot and recovery, so the gain is order and
≈ 7.5 ms off the kernel's base task, not bytes (F.B30206-11) [D].

**Claim 3: the host operations must be resident.** A host reset in a block reloaded from storage would need the controller it is about to
reset. So DOOR-5 (host init/reset, clock, width, pins, power, abort) is in the resident block (B5.00.04) [D].

**Claim 4: identification is protocol, not controller set-up, and stays with the storage driver.** It is a conversation over the command
engine (1,408 B) with card-dependent branches (SD/MMC, CCS, CMD8, ACMD41 polling with sleeps). Putting it behind the door means moving the
command engine, i.e. the whole storage driver, which stays in the permanent kernel base. So the door holds the host's set-up, the
driver holds the card conversation; the project may decide otherwise (open decision: card identification) [D].

**Claim 5: one write-busy bound, derived per card, not 3 s.** The bound used before a reset MUNIX causes is T_wb = max(the spec's write
timeout for the card's class, an allocation-unit merge estimate from ACMD13, the measured per-card maximum); 3 s remains only as the
"dead card" limit after which the start-up stops waiting and records it (F.B30206-7). The same T_wb is used by the reset teardown, the
power-off fence and pacing (C6.01.04) [D].

### 3.1 The step
1. Host: DOOR-5 `init` on the EMMC host (clocks, controller reset with cclk_in running, FIFO threshold, timeout, power enable, pins; the
   loader left it clocked and muxed, F.B30206-4, but after an unprepared reset the start-up does not rely on that).
2. Card: if the card reports busy at entry (DAT0 low), wait up to T_wb, then CMD12 + CMD13; record `card_flags` b2 (busy seen).
3. Identify (the driver's protocol linked into the start-up), width 4, high speed, 48 MHz from the T-144 ratio (or 50 MHz on the way back).
4. Read the IDB partition map, choose the slot (B6.00.04), read and check the door and the kernel.
5. **Do not send CMD0**: leave the card selected in TRAN; record host, state 2 (TRAN live), width, CCS/HS flags, RCA, clock, sectors, CID CRC.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30206-1 | The start-up identifies the internal card once and hands it over selected in TRAN, with its facts in the record | Claim 2 | 16 B of record · −CMD0 call · 0 | ≈ 7.5 ms and duplicate work | WORKING |
| R.B30206-2 | The kernel confirms with CMD13 and identifies again only on a mismatch | Claim 2 | ≈ 40 B in the kernel · ≤ 0.1 ms | a stale card state trusted | WORKING |
| R.B30206-3 | Host operations (DOOR-5) are resident | Claim 3 | ≈ 0.45 KB resident | no way to recover storage | WORKING |
| R.B30206-4 | Before every reset MUNIX causes: finish the write, CMD12 if multi-block, busy wait ≤ T_wb | Claims 1, 5 | ≤ T_wb once per planned reset | a block in flight lost to the loader's CMD0 | WORKING |
| R.B30206-5 | The busy check before the loader's CMD0 is listed for the own-loader decision, not worked around | Claim 1 | 0 | — | SETTLED (forced: no image code runs first) |
| R.B30206-6 | One write-busy bound T_wb per card, derived as in Claim 5; 3 s only as the dead-card limit | Claim 5 | 4 B per card · ACMD13 read once | three inconsistent figures (250 ms, 500 ms, 3 s) | WORKING |
| R.B30206-7 | The microSD host is left at reset values; the kernel's card-slot service sets it up (DOOR-5) and identifies on insertion | hot-plug is a run-time event | 0 | start-up work for a card that may not be there | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30206-1 | The record's RCA differs from CMD13's answer | full identification (soft) | T.S1-08 |
| E.B30206-2 | The internal card does not answer at start-up | record "storage failed"; three tries; then the counted path (B4.00.03, B6.00.04) | T.B3.009-E |
| E.B30206-3 | The ROM booted from the microSD (boot device code 5) | recorded; the kernel treats the internal flash as suspect | T.S1-01 |
| E.B30206-4 | The card is busy at start-up entry (a planned reset skipped its wait) | wait ≤ T_wb, CMD12 + CMD13, record busy seen | T.B3.010-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30206-1 | Live hand-over (no CMD0 before the jump, no second identification) | ≈ 7.5 ms off the kernel's base task; order | ≈ 16 B of record, ≈ 40 B CMD13 check | C6.01.05 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30206-1 | a block in flight | the loader's CMD0 on a programming card after a watchdog reset or power loss | store CRCs | store recovery (C6) | own loader; R.B30206-4 for planned resets |

## 8. Protection and security
The storage write guard in the kernel's block layer is the only barrier against writes into the loader area or the slots at run time;
software only. The live hand-over adds no new path: the card is the same card the start-up just read.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Live hand-over works on the device | T.S1-08 | TRAN, RCA match | error | R.B30206-1 |
| Card not answering at start-up (emulator) | T.B3.009-E | counted path, no loop | loop | E.B30206-2 |
| Busy at entry handled (emulator) | T.B3.010-E | wait, CMD12 + CMD13 | CMD0 sent | E.B30206-4 |
| Which reset bit resets the SDMMC host? | T.B3.011-D | the TRM's SOFTRST1 bit 1 | another | the microSD host's entry state |

## 10. Cross-links
- [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../07-door-operations/05-mshc-host.md) — the resident host operations.
- C6.01.05 Recovery from an uncertain card state — the driver's identification used on a mismatch.
- C6.01.04 Every storage wait is bounded, and waits sleep — T_wb used everywhere.
- [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../../chip/18-mshc/06-emmc-host.md) — the host's registers and rules.
- [B2.00.08 Loader harms: what only an own loader can undo](../02-loader/08-loader-harms.md) — what only a replacement loader could change.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — the card fields.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch10 MSHC); SD-PLS-3.01 (§ 4.3, § 4.6.2) [S, not held]; AP30-LOADER-STUDY (storage); AP30-RECOVERY-RECORDS (REC:M6a);
MUNIX@8e4d7b4; MUNIX-BUILD-SIZES-2027-01; AP30-EMU-TIMELINE-2026-12.
