# B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)

> B5.01.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: which code sets up the two SD/MMC host controllers (the internal SD NAND's host and the microSD host) at first use, after an
error and at a speed step, and where does the line to the storage driver run? Answer: door operation 5, `mshc_host(id, op, arg)`, owns the
controller's set-up: clock gates and the release-only soft reset, pin function (microSD host only; the loader leaves the internal host's
pins muxed), the controller/FIFO/DMA reset, interrupt mask, FIFO thresholds, timeout, bus width, card power enable and the card clock
through the host's three-step update handshake with the card idle. It is **always resident and never CRC-gated**: it must work exactly when
storage is the thing that failed, and it cannot be fetched from the storage it is about to reset. Everything that talks to the card — every
command, the busy rule before CMD0, identification, CMD12 — stays with the storage driver (the recommended answer to the card-identification decision), because card
identification is a protocol conversation over the same command engine the driver needs for the card slot and for recovery. Status:
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50105-1 | Host rules: every wait bounded; data-busy (STATUS bit 9) clear before any command but CMD12/CMD13; `start_cmd` clear before writing CMDARG/CMD; the card clock changes only through the "update clock registers only" command with the CIU idle; cclk_in running for any CTRL reset; a barrier before the CMD store; after a possible programming reset: busy ≤ 3 s, CMD12, CMD0 last | [V] [S] | TRM-RKNANOD-V1.0 ch10; SD-PLS-3.01 § 4.3 |
| F.B50105-2 | cclk_in = (PLL_MUX_CLK or 24 MHz) / (div + 1), div 0-31 (CLKSEL7: bits 12:8 + select bit 15 for the internal host, bits 4:0 + bit 7 for the microSD host); card clock = cclk_in / (2·CLKDIV), CLKDIV 0 = bypass | [V] | TRM-RKNANOD-V1.0 ch3.7 CLKSEL7, ch10 CLKDIV |
| F.B50105-3 | Card limits: ≤ 25 MHz default speed, ≤ 50 MHz high speed; a bypassed clock needs an even CRU ratio for a clean duty; T-144 gives 36 MHz clean (144/4), 48 MHz only through the odd ÷3 | [V] [S] [D] | SD-PLS-3.01; TRM-RKNANOD-V1.0 ch3.7 |
| F.B50105-4 | The internal SD NAND (SDSC, byte addressing, 4-bit high speed by CMD6) sits on the internal host at 0x6003_0000 | [M] | REC:M6a |
| F.B50105-5 | At image entry the stock loader leaves the internal host clocked (24 MHz, 1-bit, CTRL 0x10, CLKENA 0x10001, PWREN 1: powered), its pins muxed and the card selected in TRAN; the microSD host at reset values | [M] [V] | REC:M6a; AP30-LOADER-STUDY |
| F.B50105-6 | The loader's storage shutdown pulses SOFTRST1 bit 1, which leaves the internal host's registers intact (measured): whether any CRU reset reaches the internal host is open; MUNIX only releases the microSD host's reset, never asserts it | [M] [V] [U] | REC:M6a; MUNIX@8e4d7b4; T.B5.131-W |
| F.B50105-7 | Today `mshc_init` (`soc/rknanod/mshc/mshc.c`): internal host → gates on only; microSD host → gates on, release reset, GPIO1_A5..A7 and B0..B2 to function 1; then CTRL = 7 with a bounded wait, INTMASK 0, RINTSTS cleared, FIFOTH (burst 16, RX 15, TX 16), TMOUT max, CTYPE 1-bit, PWREN 1, card clock 400 kHz | [V] | MUNIX@8e4d7b4 |
| F.B50105-8 | Today `mshc_set_clock`: waits for the card not busy (write builds) or data not busy (read-only builds), CLKENA 0 + update, CLKSEL7 source and divider (≤ 24 MHz from the crystal with CLKDIV; above, from the PLL with CLKDIV bypass and the CRU divider rounded so the card clock ≤ the request), CLKSRC 0, CLKDIV, update, CLKENA 1, update | [V] | MUNIX@8e4d7b4 |
| F.B50105-9 | On T-144 today's rule turns a 50 MHz request into 48 MHz through the odd ÷3 ratio | [D] | § 3 Claim 3 |
| F.B50105-10 | Sizes in the pre-release build of 2027-01-01: `mshc_init` 184 B, `mshc_set_clock` 212 B, abort ≈ 60 B; `sd_identify` 884 B and the command engine 1,408 B (driver) | [M] | MUNIX@8e4d7b4 (nm) |
| F.B50105-11 | The "update clock registers only" handshake needs cclk_in edges plus synchronisation: 0.3 / 1 / 3 µs (low / nominal / high) | [U] | T.B5.132-E |

## 3. Derivation
**Claim 1: the host's set-up must be resident and unconditional.** A reset of the storage host cannot be fetched from that storage: the
fetch needs the controller it is about to reset, and the card may be mid-programming (rule R7 puts CMD0 last). So op 5 is in the resident
block and carries no per-operation CRC: a CRC failure would refuse the one recovery path left; the idle audit covers it, and a planned
reboot (the ROM's reader, in its designed context) is the fallback [D].

**Claim 2: the line between host set-up and card protocol.** Set-up chooses how the controller is configured (gates, reset, thresholds,
width register, power enable, card clock source and divider, pins); it runs at first use, after an error and at a speed step. The card
conversation (CMD0/8/41/2/3/9/7/6, CMD12/13, the busy check) is a sequence over the command engine with card-dependent branches and sleeps.
Moving it behind the door means moving the command engine, i.e. the whole driver; the storage driver is kept in the permanent kernel. So
op 5 holds the host, the driver holds the card [D; the recommended answer to open decision].

**Claim 3: the card clock is a table value, not an arithmetic result.** From F.B50105-2/3 a clean high-speed clock on the PLL select needs
an even CRU ratio; on T-144 that is 36 MHz (÷4) with CLKDIV bypass, +50 % over default speed; 48 MHz from ÷3 is odd and waits on a CRC test
at that clock; default speed is 24 MHz from the crystal. Today's rounding picks 48 (F.B50105-9). So op 5 takes a clock class (DS, HS) and
the board description's allowed value for the current point, and refuses others [D].

**Claim 4: the clock change shares one register with op 1, as a declared pair.** CLKSEL7's host fields are written here at a speed step
and by op 1 inside a relock (in slow mode, card idle), because a relock changes the PLL output under the ratio. The ownership table
(B5.00.03) names op 5 the owner and the clock performer the "also" writer (decided 2027-01-02), under three conditions
that keep invariant I3 (no stale divider on the PLL after a relock): (a) op 5 computes the ratio and writes it while it holds the clock lock, so the PLL output cannot change in between; (b) op 5 stores the card-clock limit it was asked for (Hz, per host) where op 1 can read it, and op 1 derives the new ratio from that limit and the new PLL output, never from the old ratio; (c) each write touches only its host's half through the write mask (b15 + b12:8 for the internal host, mask 0x9F00; b7 + b4:0 for the microSD host, mask 0x009F). With (a) the PLL output op 5 divides is the one that
runs; with (b) a relock gives the card the largest clock within the asked limit on the new PLL output, where a ratio carried over would
give new-PLL / old-ratio (72 MHz after 144 → 288); with (c) a write for one host never changes the other's clock. The alternative, op 5
asking op 1 for every host-clock change, would put card speed classes into the clock performer [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50105-1 | Op 5 entries: INIT, RESET (CTRL controller/FIFO/DMA, bounded), ABORT (FIFO + DMA reset, bounded), CLOCK(class), WIDTH(1 or 4), POWER(on) — host registers, CLKSEL7 host fields, host gates, microSD host reset release and its pins only | Claim 2 | 0 · ≈ 0.45 KB resident [184 + 212 + 60 B today] · ≥ 0.1 ms INIT · 0 | set-up and card protocol mixed; a storage reset fetched from storage | WORKING |
| R.B50105-2 | Always resident, never reloaded, no per-operation CRC | Claim 1 | ≈ 0.45 KB resident · 0 · 0 · 0 | no storage recovery | WORKING |
| R.B50105-3 | CLOCK runs only with the data path idle: data-busy clear (bounded, else BUSY); CLKENA 0 → update → CLKSEL7 → CLKSRC → CLKDIV → update → CLKENA 1 → update; each update bounded (TIMEOUT) | F.B50105-1 | 0 · 0 · 3 handshakes ≈ 1-9 µs · 0 | a clock change during a data phase: CRC errors, a lost block | SETTLED (forced by F.B50105-1) |
| R.B50105-4 | Card clocks from the board description per point: DS = 24 MHz from the crystal; HS = 36 MHz on T-144 (÷4, bypass); 48 MHz only after the odd-ratio CRC test; any other request → INVALID | Claim 3 | 0 · ≈ 10 B · 0 · 0 | 48 MHz from an odd ratio untested; a card clock above its limit | WORKING |
| R.B50105-5 | The microSD host's soft reset is released, never asserted; the internal host's reset is never written (no reset is known to reach it); INIT of the internal host changes no pin and no CRU reset | F.B50105-5, -6 | 0 · 0 · 0 · 0 | cutting the internal card mid-programming | WORKING |
| R.B50105-6 | Op 5 sends no card command and keeps no card state; identification, the busy check before CMD0, CMD12/13 and the write guard are the storage driver's | Claim 2; the card-identification decision | 0 · 0 · 0 · 0 | the command engine duplicated in the door | an open decision |
| R.B50105-7 | The start stage's first host set-up is an op-5 INIT/CLOCK/WIDTH sequence, then it hands the card over selected in TRAN; the kernel confirms with CMD13 and calls op 5 only for a speed step or recovery | B3.02.06 | 0 · 0 · ≈ 7.5 ms off the kernel's start | a second identification in the kernel | WORKING |
| R.B50105-9 | CLOCK computes the CLKSEL7 source and ratio and writes them while holding the kernel's clock lock; it stores the asked card-clock limit (Hz, per host) where op 1 reads it; each CLKSEL7 store carries only its host's write-mask half (0x9F00 internal, 0x009F microSD) | Claim 4; B5.00.03 Claim 2 | 8 B (two limits) · ≈ 10 B · one lock take/release · 0 | a ratio computed for a PLL output that changed meanwhile; a relock that keeps a stale ratio; one host's store changing the other's clock | WORKING |
| R.B50105-8 | INIT is proven by FIFOTH read back equal to the non-zero value written and the host's version register read non-zero; CLOCK by CLKENA = 1 and the CLKSEL7 field read back; a lost store (host clock gated) is never taken for success | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-3 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50105-1 | CLOCK requested while the card programs | BUSY after the bounded wait; the driver retries after its busy check | T.B5.132-E |
| E.B50105-2 | CTRL reset never clears (cclk_in stopped) | TIMEOUT; the driver escalates (planned reboot) | T.B5.132-E |
| E.B50105-3 | A relock of the PLL while the card is on the PLL select | op 1 rewrites the CLKSEL7 ratio in slow mode from the limit op 5 stored (not from the old ratio), only that host's half; op 5 not called | SC-6 |
| E.B50105-4 | The door's CRC fails while a storage error needs recovery | op 5 still runs (no per-op gate); the kernel finishes recovery, then plans the reboot | T.S1-09 |
| E.B50105-5 | Record says card live in TRAN but CMD13 disagrees | the driver identifies through op 5 INIT + its protocol | T.S1-08 |
| E.B50105-6 | Card removed during CLOCK | bounded waits end; TIMEOUT; the slot service handles removal | T.B5.132-E |
| E.B50105-7 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.132-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50105-1 | Card live hand-over (no second identification) | ≈ 7.5 ms off the kernel's start | ≈ 64 B record fields · ≈ 40 B CMD13 check | C6.01.05 | WORKING |
| O.B50105-2 | 48 MHz from T-144 if the odd ratio is clean | +33 % card clock | 0 · 0 · 0 · 0 | C6.01 | PENDING T.B5.133-W |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50105-1 | a block in flight | clock changed or FIFO reset during a data phase | DCRC/RCRC, the store's CRCs | the driver's retry/recovery | R.B50105-3 |
| C.B50105-2 | host configuration | stray writer (no MPU) | the kernel's idle audit of FIFOTH/CTYPE/CLKDIV against the last op-5 result | op 5 RESET + INIT | one owner |

## 8. Protection and security
The host reaches the IDB and both firmware slots; the only run-time barrier against writes there is the driver's write guard (software).
Op 5 never issues a command, so it adds no write path. A stray store to the host's CMD register bypasses both (no MPU); detection only.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does any CRU soft reset reach each host (SOFTRST1 bit 1 vs the two hosts)? | T.B5.131-W | bit 1 resets the microSD host only | it resets the internal host too | R.B50105-5 |
| Op 5 bounded waits, BUSY on a busy card, TIMEOUT on a stopped cclk_in, no storage access during recovery | T.B5.132-E | as § 4–5 | a hang | R.B50105-2, -3 |
| Card and SD NAND at 48 MHz from the odd ÷3 ratio | T.B5.133-W | 0 CRC errors over 1 GiB each at 48 and 36 MHz | any error at 48 | R.B50105-4 |
| Live hand-over in TRAN on the device | T.S1-08 | TRAN, RCA match | error | R.B50105-7 |

## 10. Cross-links
- [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../../chip/18-mshc/06-emmc-host.md) and [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../../chip/18-mshc/07-sdmmc-host.md) — the controller facts.
- [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — cclk_in, CLKDIV, the update handshake.
- C6.01.05 Recovery from an uncertain card state — the driver's card protocol that calls op 5 for the host part.
- C6.01.04 Every storage wait is bounded, and waits sleep — every wait has a bound.
- [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../04-first-set-up/06-storage.md) — the card handed over live in TRAN.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](01-clk-regime-and-operating-points.md) — rewrites the CLKSEL7 ratio inside a relock.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · SD-PLS-3.01 · MUNIX@8e4d7b4 · REC:M6a · AP30-LOADER-STUDY · REC:T22 · REC:T35
