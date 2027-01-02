# A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings

> A2.08.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** where do the TRM, the stock firmware and today's MUNIX code get the DMACs wrong or odd, and what follows? **Answer:**
TRM: a summary-table offset typo (CTL4_H), a self-contradicting CH_PRIOR reset value, mislabelled SSTATAR rows, registers the IP has but
the TRM omits, a wrong UART0/2 request sentence, two TRM sentences that disagree on what write-back writes, and page citations in an
input drifting from the printed footers. Stock: a core-B DMA handler whose exit test reads the wrong controller (dead code), an SDK
helper that would build an LLI chain at address 0 (dead code), a display blit that hangs when no channel is free, display channels at
priority 0, no barriers, silent give-up of suspends. MUNIX at munix@8e4d7b4: **5-word LLIs (the key open item, T.02.250-W)**, no address
validation inside the DMAC1 driver, a detector instead of a validator, and a DMAC2 stop without drain or HIFIACC reset after a timeout.
**Status:** each item marked [V]/[M]/[D]; the stock defects are recorded in the project's bug log and named here in words; today's
MUNIX gaps are findings in — a list of code defects in today's release, with the step that fixes each.

**Where MUNIX stands (munix@e578cf4).** This page was written against munix@8e4d7b4; the labels give the state at
2027-01-02 and win over older status words on the page. The stock defects here are dead code or a latent hang in V1.7.8 and carry no label.
- 5-word LLIs: a status write-back, if the chip does one, overwrites the next entry (F.020808-9, -16, D3, C.020808-1; T.02.250-W): **MUNIX, not fixed**
- No address validation inside the DMAC1 driver; `rk_dma_writes` is a detector, not a validator (F.020808-16): **MUNIX, not fixed**
- DMAC2 after a 30 ms timeout or an error: channels stopped without suspend or drain, HIFIACC not reset (F.020808-17): **MUNIX, partly fixed**
- A failed HIFI pass loses the frame, silence for that block (F.020808-17): **MUNIX, not fixed**

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020808-1 | **TRM typo:** DMAC1 `DWDMA_CTL4_H` listed at 0x18C in the summary, correct 0x17C (detail table; stride 0x58: 0x178 + 4) | [V] | TRM-RKNanoD-1.0 p. 120 vs 125 |
| F.020808-2 | **TRM contradiction, CH_PRIOR reset:** field text "Reset Value: Channel Number" vs the field table's reset column 0x0 vs the summary's CFG = 0x00000E00 for every channel; device evidence favours channel number (M3b R1/R2, indirect); home [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md) | [V] [M] | TRM-RKNanoD-1.0 |
| F.020808-3 | **TRM labels:** the SSTATAR offset list names all six "DWDMA_SSTATAR0" | [V] | TRM-RKNanoD-1.0 p. 128 |
| F.020808-4 | **Missing registers:** software-handshake registers (0x368-0x390), DmaIdReg (0x3A8), DmaTestReg (0x3B0), DMA_COMP_PARAMS (0x3C8-0x3F4) are absent from the TRM, though 8.4.1 item 7 names DmaIdReg and the Component ID | [V] [S] | Linux regs.h |
| F.020808-5 | **UART0/2 request numbers:** table 2-2 gives 8/9; the ch2.4 sentence says "5 and 6" (those are SPI's in the same table): the sentence is the error | [V] | TRM-RKNanoD-1.0 ch2.4 |
| F.020808-6 | **Write-back wording:** one TRM sentence says CTL, SSTAT and DSTAT are written back whenever `CTL_WB_EN`; the CFG_H field text says status is written to the LLI only if SS_UPD_EN / DS_UPD_EN; a research input reads only the second. The difference decides whether MUNIX's 5-word LLI is overrun with DS_UPD_EN = 0 ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) D2) | [V] [D] | TRM-RKNanoD-1.0 |
| F.020808-7 | **Citation drift:** a research input's TRM page numbers for ch8 run 1-2 pages below the printed footers from about p. 123 on (e.g. CH_PRIOR cited p. 131, printed p. 133; 8.4.1 cited p. 140, printed p. 142; table 8-5 cited p. 141-142, printed p. 144; chapter end cited p. 143, printed p. 145); v1 documents cite TRM.txt line numbers for these | [V] | TRM-RKNanoD-1.0 footers|
| F.020808-8 | **Last LLI with LLP enables set** (stock) works on the device although table 8-5 row 1 asks for them cleared: consistent with "chaining is enabled only if LLP_*_EN is high **and** LLP.LOC is non-zero"; MUNIX clears them anyway | [V] [M] | TRM-RKNanoD-1.0 |
| F.020808-9 | **LLI layout:** TRM gives 7 words with STAT_SRC, 6 without; stock reserves 6 words and never writes +0x14; MUNIX uses 5 (`struct rk_dma_lli`, stride 20 bytes), **unchanged at munix@8e4d7b4** **MUNIX, not fixed** | [V] | TRM-RKNanoD-1.0 p. 141-142 (printed 143) · munix@8e4d7b4 (code) |
| F.020808-10 | **Stock SDK defect, the HIFI-handler exit test:** the core-B HIFI DMA handler (in the FLAC, ALAC, APE and DSF codec modules) reads and clears **DMAC2**'s transfer status in its outer loop but its exit test reads **DMAC1's** StatusTfr (the SDK source names the DMAC1 register where the DMAC2 one is meant). Installed as the DMAC2 interrupt handler it would loop while core A's DMAC1 channels 0-2 show a transfer status. **Never reached in V1.7.8:** no code or data holds its address; DMAC2's vector gets a different completion handler. Latent for anyone reusing the SDK driver | [V] | stock-V1.7.8 (codec modules) |
| F.020808-11 | **Stock SDK defect, the null-pool helper:** an SDK memory-to-accelerator helper calls the DMAC2 set-up routine with a null LLI pool. For more than 4,088 words (the block size) that routine builds its linked list at address **0** — on core B the HIGHRAM0 alias holding its vector table and code — and points LLP at it (LLP.LOC = 0, so by F.020808-8 chaining would not even engage: the channel would run one block with a stale count while the list overwrote vectors). **No caller and no stored pointer** in the four codec modules: nothing triggers it in V1.7.8 | [V] [D] | stock-V1.7.8 (codec modules) |
| F.020808-12 | **Stock defect, the blit hang:** if no DMAC1 channel 0-4 is free, the stock channel search returns 0xFF, the stock DMAC1 start rejects it ("Dma Channel error") and the panel blit still waits in WFI for a done flag that never comes: a hang (latent) | [V] | stock-V1.7.8 |
| F.020808-13 | **Stock display channels at CH_PRIOR 0** (CFG 0x800), i.e. equal to each other and below their reset priorities; DmaCfgReg = 1 rewritten on every transfer; ChEnReg written as read \| 0x101 << ch (harmless, [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) D3); **no barriers** before CH_EN | [V] | stock-V1.7.8 |
| F.020808-14 | **Stock clock-change suspend** of ch 0-4 polls FIFO_EMPTY up to 800 times and **gives up silently**, then changes the clock anyway | [V] | platform.md change protocol |
| F.020808-15 | **Stock lets core B write the CRU** for HIFIACC/DMAC2 gates and resets (the SDK's core-B gate and soft-reset routines, in every codec module) | [V] | stock-V1.7.8 |
| F.020808-16 | **MUNIX DMAC1 driver gaps:** no address validation (callers pass `uintptr_t`); `dma_start` now refuses MSIZE codes above 3 and blocks above `RK_DMA_BLOCK_MAX` (earlier snapshots accepted 0-7); `rk_dma_writes` is a detector, not a validator; no per-channel register wipe at init (covered by the sysdma reset pulse); the DMAC header has no names for SSTATAR/DSTATAR/SGR/DSR, RELOAD_SRC, LOCK_*, MAX_ABRST (fine: never used); the LLI is 5 words (`struct rk_dma_lli`). Validation: **MUNIX, not fixed**; the 5-word LLI: **MUNIX, not fixed** | [V] | munix@8e4d7b4:soc/rknanod/dmac/dmac.c · munix@8e4d7b4:soc/rknanod/dmac/include/munix/rk_dmac.h |
| F.020808-17 | **MUNIX DMAC2 gaps:** after a 30 ms timeout or an error the HIFI pass disables both channels by writing ChEnReg without suspend/drain and does not reset HIFIACC (the accelerator is marked broken until core restarts); the address translation passes any address ≥ 0x0100_0000 unchanged, but the caller checks [s, s + 4n) against the module's own slots before the call (`own`, C-47); a failed pass loses the frame (silence for that block). The stop without drain or reset: **MUNIX, partly fixed**; the lost frame: **MUNIX, not fixed** | [V] | munix@8e4d7b4:coreb/exec/hifi.c · munix@8e4d7b4:coreb/exec/exec.c |
| F.020808-18 | **Input correction:** one research file treated USB OTG as a possible DMA master [U]; the OTG block is slave-only (GHWCFG2 read on one unit, A2.20.01; the read has no kernel record) | [S] | A2.20.01 · NOTES:specs |



## 3. Derivation
**D1. Why the HIFI-handler exit test would have mattered, and why it does not.** Installed as the DMAC2 ISR (line 40), a loop whose exit test reads DMAC1's
StatusTfr would keep running while core A's display channels 0-2 show Tfr (core A clears them in its own ISR, at priority 0), coupling the
two cores' interrupt timing across the bridge (each iteration a bridge read, 6-15 cycles). Because the function's address is stored nowhere
(F.020808-10), the handler actually installed is the stock HIFI DMA completion handler: no effect in V1.7.8. v1 consequence: none beyond "do not reuse the SDK
driver unreviewed" (MUNIX has its own dispatcher). [V, D]

**D2. Why the null-pool helper is a pattern to ban, not a bug to fix.** A DMA helper that builds LLIs in a caller-supplied pool with a null default
turns "pool not supplied" into "LLIs at address 0" — on core B, the vector table. Invariant I rule 3 (LLIs only in the kernel's pool) and a
non-null pool contract make the pattern impossible; stock's instance is dead code (no callers). [V, D]

**D3. The MUNIX LLI stride is the one DMAC item that can corrupt memory today.** Of the findings above, only the 5-word stride can damage
memory on correctly written code paths, and only if the chip writes a status word back (D-1). The derivation is in [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) D2; the fix
(7-word stride, 8 B per LLI) costs 128 B for the audio ring. Until T.02.250-W (or T.02.252-D) answers, the safe assumption is "write-back
may exist". [D]

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020808-1 | The TRM's register summary has at least one wrong offset (DMAC1 CTL4_H at 0x18C; the detail table gives 0x17C): the detail tables are the reliable offsets | F.020808-1 | 0 [D] | wrong register written | SETTLED (forced by F.020808-1) | C1.01.06 DMAC1 service |
| R.020808-2 | The CH_PRIOR reset value is self-contradictory in the TRM (channel number vs 0): a design that relies on it relies on an unknown | F.020808-2 | 6 CFG writes at init [D] | undefined priority order | SETTLED (forced by F.020808-2) | C1.01.06 (templates); A2.08.04 R.020804-1 |
| R.020808-3 | The vendor SDK's DMA helpers contain latent defects (wrong-controller status test, a null default LLI pool that lands on core B's vectors): reuse without review imports them | D1, D2 | review time only; RAM 0 [D] | the two SDK defect patterns | SETTLED (forced by F.020808-10, -11) | C13 toolchain (no unreviewed vendor code); C1.01.07 |
| R.020808-4 | The DMAC's waits (suspend drain, CH_EN clear, completion) can last forever when a peripheral stops requesting; stock gives up silently | F.020808-12, -14 | a bounded poll + a report per wait (≈ 10-30 cycles) [D] | hangs or clock changes under live DMA | SETTLED (forced by F.020808-12, -14) | C1.01.06; C1.01.07 |
| R.020808-5 | Today's code deviates from these constraints in five places (5-word LLI stride, no driver-side validation, DMAC2 stop without drain or HIFIACC reset after a timeout, the detector-not-validator, the LLI wipe): they are faults of today's code, not hardware facts | F.020808-9, -16, -17 | — (register of findings) [D] | as each row | — (pointer to R4.02.01) | R4.02.01 findings register |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020808-1 | Display blit when no DMA channel is free | return an error or wait with a bound, never WFI for a flag nobody sets | — |
| E.020808-2 | Clock change while a suspend does not drain | keep the clock or abort the channel, report; never change the clock under a live channel | — |
| E.020808-3 | DMA request number taken from the ch2.4 sentence (5/6 for UART0/2) | the table's 8/9 | — |



## 6. Optimisations
None known: this document lists defects; their fixes and costs live in the rows of [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md)-C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked and in.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020808-1 | the next LLI (MUNIX) | status write-back past a 5-word LLI (if built in) | chain jumps; SAR outside ring | mute-stop-rebuild | 7-word stride ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) R.020803-1) |
| C.020808-2 | core B's vectors/code | SDK LLI chain at address 0 | crash | core restart | R.020808-3 (dead code in stock) |

## 8. Protection and security
None of the stock bugs here is reachable in V1.7.8 as shipped (the HIFI-handler exit test and the null-pool helper are dead code; the blit hang is a hang, not an escape). The security-relevant
finding is structural: stock lets core B write the CRU and program DMAC2 with unchecked addresses, so any core-B code defect is a
system-wide writer (F.020808-15; [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) D1). MUNIX's open items (validation not built: **MUNIX, not fixed**; 5-word LLIs: **MUNIX, not fixed**) are the ones that matter for v1
(C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| D-1 write-back (key) | T.02.250-W ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md)) | no write-back | write-back of CTL_HI and/or status | urgency of the 7-word fix |
| D-2 CH_PRIOR reset values | T.02.251-W ([A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md)) | channel numbers | all 0 | F.020808-2 resolution |
| Encoded parameters | T.02.252-D ([A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md)) | | | F.020808-4, -6 without transfers |



## 10. Cross-links
- Up: [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md), [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md) (the facts these quirks modify).
- Down: [A2.00.14 What stock V1.7.8 does with each block](../00-overview/14-stock-behaviour-per-block.md) (stock behaviour per block), R1.05.01 Fact-level corrections (fact-level corrections: TRM internal errors).
- Sideways: [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) (HIFIACC DMA), [A2.25.03 HIFIACC failure, reset and residue](../25-hifiacc/03-failure-and-reset.md) (HIFIACC failure and reset), [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) (VOP queue and DMA).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4, stock-V1.7.8, NOTES:specs.
