# A2.00.06 Interrupt lines: all 41, source, type, reach, owner

> A2.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which interrupt lines exist, how do they behave electrically, which core's NVIC sees each, and who owns each?
**Answer:** 41 lines (0-40; 13-15 reserved), all **level, active high, not programmable**. Each reaches core A; several also reach
core B (measured: 6 DMAC1, 11-12 mailbox A→B, 19 TIMER0, 20 SARADC; implied by stock modules: 1 SYNTH, 7 IMDCT36,
40 DMAC2); mailbox lines go only to the receiving core. A level line stays asserted until the block's own status is cleared, so a
handler that returns without clearing re-enters at once (storm), and a lost NVIC pend is re-raised by the level (helps against
erratum 838469). Rule: each line is enabled in exactly one NVIC (its owner core). Status: **SETTLED** for type and numbering ([V]
TRM table 2-1); reach of 28 lines to core B is **[U]** (the "?" rows of the table) (test T.02.056-W).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020006-1 | All 41 lines are level, active high, fixed (not programmable) | [V] | TRM-RKNanoD-1.0 ch2.3, table 2-1 |
| F.020006-2 | A level line stays asserted until the block's own status is cleared: a handler that returns without clearing it re-enters at once (interrupt storm); a lost NVIC pend is re-raised by the level (mitigates erratum 838469) | [V] [D] | v7M-ARM B3.4 level behaviour |
| F.020006-3 | TRM ch7.1.1 says "20 external interrupts": wrong against table 2-1 (41 lines), against core A's ICTR = 7 (built for up to 256 lines) and against core B using line 40 | [V] [M] | REC:T0 · stock-V1.7.8 |
| F.020006-4 | Lines reaching core B, measured: 6 (DMAC1), 11 and 12 (mailbox, A→B flags), 19 (TIMER0), 20 (SARADC) | [M] | REC:M3b |
| F.020006-5 | Lines reaching core B, implied by stock: 1 (SYNTH: the MP3 module registers it and MP3 plays), 7 (IMDCT36: MP3 module), 40 (DMAC2: FLAC, ALAC, APE modules register it) | [V] | stock-V1.7.8 |
| F.020006-6 | Mailbox lines 9-12: core A gets the B→A flags, core B the A→B flags (one line per channel) | [M] | REC:M3b |
| F.020006-7 | Stock modules register SysTick (exception 15), mailbox 9-12, SYNTH 1 and IMDCT 7 (MP3 only), DMAC2 40 (FLAC, ALAC, APE); none registers line 34 `hifiacc_int` — HIFIACC completion is seen through DMAC2 and register polling | [V] | stock-V1.7.8 |
| F.020006-8 | SFC's interrupt mask register resets to 0 = **unmasked**: with the SFC left armed by the ROM/loader, line 0 may be high at entry (SF1) | [V] [U] | TRM-RKNanoD-1.0 ch SFC · at entry |
| F.020006-9 | The loader leaves NVIC lines disabled but pending bits kept | [V] | NOTES:loader |

**The table** (source [V TRM table 2-1]; reach [M]/[V] as marked, "?" = untested; the owner column is the working assignment, whose home is C1.00.06 Block ownership table; reach in [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md)):

| Line | Source | Reaches core B | Owner core (working) | Notes |
|---|---|---|---|---|
| 0 | sfc_int | ? | off (SFC held in reset) | IMR resets unmasked (F.020006-8) |
| 1 | synth_int | yes [V stock] | off (MUNIX decodes MP3 in software); B if SYNTH used | missing acknowledge = core-B livelock ([A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md)) |
| 2 | ebc_int | ? | off | EBC held in reset |
| 3 | emmc_int | ? | A (block driver) | |
| 4 | sdmmc_int | ? | A (block driver) | |
| 5 | usbc_int | ? | A (USB driver) | |
| 6 | dmac_int (DMAC1) | **yes** [M M3b] | A only | one line for all six channels; core B keeps it disabled |
| 7 | imdct_int | yes [V stock] | off; B if IMDCT36 used | |
| 8 | wdt_int | ? | A | pre-warning in interrupt-first mode |
| 9-12 | mailbox0-3 | A→B flags to B, B→A flags to A [M] | receiving side | one line per channel |
| 13-15 | reserved | - | - | |
| 16 | pwm1_int | ? | off | |
| 17 | pwm0_int | ? | off (backlight needs no interrupt) | |
| 18 | timer1_int | ? | A (time base channel) | |
| 19 | timer0_int | **yes** [M M3b] | A; B masked | |
| 20 | saradc_int | **yes** [M M3b] | A; B masked | |
| 21-26 | uart5, uart4, uart3, uart2, uart1, uart0 (descending) | ? | 25 (UART1): A; others off | |
| 27, 28 | spi1, spi0 | ? | off | SPI_IPR = 1 on an idle controller may assert 27 (test T-SP3, A2.16.01) |
| 29-31 | i2c2, i2c1, i2c0 | ? | 30 (I2C1, DAC): A; 31 (I2C0, RTC): A; 29 off | |
| 32, 33 | i2s1, i2s0 | ? | off (I2S1 is DMA-driven) | |
| 34 | hifiacc_int | ? | B (stock does not use it) | |
| 35 | pmu_int | ? | off | |
| 36-38 | gpio2, gpio1, gpio0 | ? | A | |
| 39 | lcdc_int | ? | A or off | |
| 40 | dma2_int | yes [V stock] | B only | reach of core A open |



## 3. Derivation
**D1. Why one NVIC per line.** Assumptions: the line is level (F.020006-1); both NVICs see it (e.g. line 6, F.020006-4);
the clear is a store to the block's status register, not atomic with the read that decides the work. If both cores enable it, both
take the interrupt for one event; each reads status, both act (double handling), and one clears while the other still works from
a stale read (lost event). With one NVIC enabled, only one handler runs per level assertion. ∎

**D2. Why the epilogue must clear, read back, then return.** An APB store completes ≈ 2 pclk after issue (≈ 56 ns at pclk
36 MHz, the T-144 PV-36 point; ≈ 80 ns at pclk ≈ 25 MHz) ([A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md)); a handler that clears the status and returns at once may exit before the clear lands, the level is still high, and
the NVIC re-pends → a spurious second entry. Clearing, reading back (or `DSB` after a read-back), then returning removes this
(home of the epilogue rule C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020006-1 | A level line that reaches both NVICs (6, 19, 20, … measured) is handled twice or lost if both cores enable it, because the status clear is not atomic with the read: each line may be enabled in exactly one NVIC, and core B keeps the shared-peripheral lines disabled | D1; F.020006-1, -4 | RAM 0 · code ≈ 8 B per core (one ISER mask write) · cycles ≈ 2 once per core start · battery 0 [D] | double handling / lost events | SETTLED (forced by F.020006-1, -4) | C3.01.01 The priority table (one table for both cores); C3.06.02 The CPU handler's dispatcher: structure, size, place in the kernel image |
| R.020006-2 | A level line stays high until the source is cleared and an APB clear lands ≈ 2 pclk after issue: a handler ends without a spurious re-entry only if it clears at the source and reads back (or `DSB` after a read-back) before returning; a re-entry that does happen must find nothing to do (idempotent) | D2; F.020006-2 | RAM 0 · code ≈ 4-6 B per handler (read-back + barrier) · cycles ≈ 2 pclk + 1 per interrupt (≈ 9 cycles at T-144 PV-36) · battery 0 [D] | re-entry, storm | SETTLED (forced by F.020006-2) | C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 |
| R.020006-3 | The loader leaves NVIC lines disabled but keeps pending bits: a pend from the previous image fires on the first enable unless every line is disabled (ICER0/1) and every pend cleared (ICPR0/1) before any line is enabled | F.020006-9 | RAM 0 · code ≈ 16 B · cycles ≈ 4 stores once per boot · battery 0 [D] | stale pend from the previous image fires | SETTLED (forced by F.020006-9; step E0 in [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md)) | [B3.02.07 First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over](../../startup/04-first-set-up/07-interrupts-vectors-debug.md) |
| R.020006-4 | A held-off block can still drive its level line (SFC's mask resets unmasked, SPI_IPR may assert on an idle controller): lines of held-off blocks (0 SFC, 2 EBC, 16/17 PWM, 21-24/26 UARTs, 27/28 SPI, 29 I2C2, 32/33 I2S, 35 PMU, 1/7 unless the accelerator is used) must stay disabled in both NVICs | F.020006-8; C1.01.21 Unused blocks: the keep-off policy and the reasons | RAM 0 · code 0 (they are never enabled) · cycles 0 · battery 0 [D] | storms from unmasked reset states (SFC) | SETTLED (forced by F.020006-8); the held-off list WORKING (C1.01.21) | C1.01.21 Unused blocks: the keep-off policy and the reasons |
| R.020006-5 | R.020006-1 and R.020006-2 are properties of the whole build (which core enables which line, which handler clears which source); no run-time check can see both cores' NVICs, so they are checkable only at build time | R.020006-1, -2 | RAM 0 · code 0 on the device · cycles 0 · battery 0 (a builder check) [D] | storms, races | WORKING (check in C13.09.02) | C13.09.02 The board and SoC descriptions: every block and every chip with a driver or a written reason; C12.01.06 Exception configuration: one generated priority table (B1), claims equal handlers (B2), and run-time verification |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020006-1 | A line enabled on both cores | forbidden (R.020006-1) | — |
| E.020006-2 | A level source that cannot be cleared (held input, missing acknowledge, SFC unmasked) | line stays disabled; if it storms, the health path runs neither from idle nor from the timer path (both masked) → no kick → WDT reset | legacy id SF1, no test number yet (home [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md)) |
| E.020006-3 | Pending bit from the previous image at enable time | cleared at entry (R.020006-3) | — |
| E.020006-4 | Interrupt arrives while its block's clock is gated | the status read of a gated APB block returns the old value and a clear is lost silently (REC:T22, one run; no stall), so the level stays and the line storms → owner gates only after disabling the line | [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020006-1 | Builder-generated direct vectors, one per line, no common interrupt entry (C-11 position) | cycles: no dispatch cost per interrupt (≈ 5-10 cycles of table load + indirect call saved); security: no RAM function pointer called from privileged code | RAM 0 · code ≈ 8-12 B per stub for loadable-module lines · cycles: the stub's gate-count check on module lines · battery 0 | high | C-11 | adopted by C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules (SETTLED C-11) |
| O.020006-2 | Use DMA completion instead of per-FIFO interrupts for I2S1 (line 32 off) | cycles: no interrupt every 41.7 µs at 192 kHz (≈ 24,000 entries/s × ≈ 30-50 cycles) | RAM 0 · code 0 · cycles 0 · battery 0 | high [V stock] | DMAC1 ring (C7.02.03 The free-running LLP ring) | adopted by C7.02.03 The free-running LLP ring |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020006-1 | liveness of one core | interrupt storm from an uncleared level | the health path starves (idle and timer path both masked) → no kick → WDT | reset | R.020006-2, R.020006-4 |
| C.020006-2 | shared device state | two cores handling one line | state audit | re-init block | R.020006-1 |
| C.020006-3 | protection (class S) | NVIC ICER/IPR stores by a stray writer | idle audit of NVIC ISER/IPR against shadows | restore shadow | [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) §5 |

## 8. Protection and security
NVIC registers are in the PPB: unprivileged code cannot write them (bus fault), except STIR when CCR.USERSETMPEND = 1 (kept 0)
([A2.01.12 Privilege, CONTROL and the configuration register CCR](../01-cortex-m3-cores/12-privilege-and-control.md)). Privileged code on a core can change only its own NVIC; a peripheral's status bits (which drive the levels) are
reachable by any native code on either core, so a stray store can raise or clear a level for the other core's handler. Defence:
ownership and audit; residual: detection.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Which lines reach core B's NVIC (and does line 40 reach core A)? Core B enables lines 0-40 one at a time with interrupts masked, core A raises each source where harmless (TIMER, PWM, GPIO by DDR loopback, DMAC software request, UART loopback), core B reads ISPR | T.02.056-W | core B sees at least the lines stock implies (1, 7, 40, mailbox A→B) and the measured ones (6, 19, 20) | core B sees none of the shared peripheral lines (then 6/19/20 were special wiring) | R.020006-1 lists; which lines core B must keep disabled |
| Is anything wired to NMI? | T.02.078-W (home [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md)) | nothing | an NMI source | NMI handler requirement |



## 10. Cross-links
- Up: [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md) (NVIC as silicon), [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md).
- Down: C3.01.01 The priority table (one table for both cores) (priority table), C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 (epilogue), C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules (direct vectors), C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound (storms).
- Sideways: [A2.00.07 DMA request lines](07-dma-request-lines.md) (DMA requests), [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md) (owners), R1.01.11 C-11 Interrupts of loadable kernel modules: run-time registration or generated vectors, R1.01.14 C-14 One priority table for every interrupt and handler level.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T0, stock-V1.7.8, REC:M3b, v7M-ARM, munix@8e4d7b4, REC:T22, REC:M3.
