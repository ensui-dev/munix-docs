# A2.08.01 DMAC1: six channels, two masters, transfer types

> A2.08.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is DMAC1, how is it programmed at register level, and what does the kernel do with each register? **Answer:** a
Synopsys DW_ahb_dmac at 0x6000_0000 in PD_LOGIC with **six channels**, **two AHB master interfaces** chosen per channel side (SMS,
DMS, LMS), a FIFO per channel, hardware or software handshake, DMAC or peripheral flow control (TT_FC), multi-block transfers by linked
lists, auto-reload or contiguous addresses ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md)), five interrupt types per channel ORed onto **line 6** (level, reaches core B too), and 15
request numbers ([A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md)). It is the AP30's one working DMA engine for display, audio and (in MUNIX) card reads and memory copies. A wrong
register write is a potential arbitrary memory write (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so DMAC1 belongs to the **core-A kernel's DMA service only** and every arm passes
invariant I (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked). Init pulses `sysdma_srst`, masks everything and wipes every channel; abort is CH_SUSP → FIFO_EMPTY → CH_EN off, each
wait bounded. Status: register map **SETTLED** [V TRM ch8]; software-handshake / ID / encoded-parameter registers **[S]** (absent from
the TRM); whether peripheral flow control exists, the FIFO depth and the illegal-access response **[U]** (T.02.252-D, T.02.253-W,
T.02.254-W); usage rules **WORKING**.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020801-1 | DMAC1 base 0x6000_0000, 64 KiB slot; TRM ch8 "DMAC", printed pages 118-145 | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17, ch8 |
| F.020801-2 | IP: Synopsys **DW_ahb_dmac**; the TRM quotes its register names (`DWDMA_*`) and configuration parameters (`DMAH_*`) | [V] | TRM-RKNanoD-1.0 ch8.3, 8.4 |
| F.020801-3 | AHB slave on the PD_LOGIC bus; **two AHB master interfaces** ("AHB master 1 / 2"), selected per channel side by CTL.SMS (source), CTL.DMS (destination) and LLP.LMS (LLI fetch); which bus/matrix port each master sits on is not documented | [V] [U] | TRM-RKNanoD-1.0 CTL/LLP fields p. 123-125 · wiring |
| F.020801-4 | Power domain PD_LOGIC (VD_LOGIC): lost only in the sleep flow's VD_LOGIC cut | [V] | TRM-RKNanoD-1.0 table 5-1 |
| F.020801-5 | Clock `hclk_dma` = CLKGATE7 bit 13 (gate id 0x7D); reset `sysdma_srst` = SOFTRST1 bit 0 (reset id 0x10) | [V] | TRM-RKNanoD-1.0 p. 44, 49 |
| F.020801-6 | Stock never pulses `sysdma_srst`: its boot table writes SOFTRST1 with bit 0 = 0 (released) and CLKGATE7 with bit 13 = 0 (clock on); stock boot R1 = 0xFE32 leaves sysdma running | [V] | stock-V1.7.8 |
| F.020801-7 | Six channels, per-channel register block stride **0x58**, channel x at base + 0x58·x | [V] | TRM-RKNanoD-1.0 ch8.1, 8.3 |
| F.020801-8 | Per channel: two bus sides with own width (8/16/32 bit used here; table 8-2 encodes up to 256), burst length MSIZE (table 8-1: 000 = 1, 001 = 4, 010 = 8, 011 = 16, 100 = 32, 101 = 64, 110 = 128, 111 = 256 items), address mode increment / decrement / fixed | [V] | TRM-RKNanoD-1.0 tables 8-1, 8-2 |
| F.020801-9 | Handshake: a peripheral side waits for its request line (hardware, CFG.HS_SEL = 0, number in CFG_H.SRC_PER / DEST_PER) or for software requests (HS_SEL = 1; the request registers are not documented in this TRM); a memory side ignores HS_SEL | [V] | TRM-RKNanoD-1.0 p. 130 |
| F.020801-10 | Flow control, table 8-3: TT_FC 000 M→M DMAC; 001 M→P DMAC; 010 P→M DMAC; 011 P→P DMAC; 100 P→M peripheral; 101 P→P source peripheral; 110 M→P peripheral; 111 P→P destination peripheral. With DMAC flow control the block length is BLOCK_TS, known in advance; with a peripheral as flow controller the peripheral ends the block | [V] | TRM-RKNanoD-1.0 table 8-3 |
| F.020801-11 | A FIFO per channel between the two sides; CFG.CH_SUSP stops the source side so the FIFO can drain (CFG.FIFO_EMPTY); depth = synthesis parameter `DMAH_CHx_FIFO_DEPTH`, not given | [V] [U] | TRM-RKNanoD-1.0 p. 131 · depth |
| F.020801-12 | **Physics of the danger:** a DMA master's writes are AHB writes like a CPU's; slaves cannot tell them apart; no MPU, no bus firewall on this chip (no block refused an unprivileged read on the device [M REC:T34]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; the core's privilege and DWT watchpoints see only the core's own accesses ("DWT comparators compare the *processor's* accesses") | [V] [M] | TRM-RKNanoD-1.0 (no firewall chapter) · REC:T34 · v7M-ARM |
| F.020801-13 | Interrupt types per channel: Tfr (whole transfer done), Block (one block done), SrcTran / DstTran (one source / destination burst done), Err (error response). Per type k = 0 Tfr, 1 Block, 2 SrcTran, 3 DstTran, 4 Err: Raw 0x2C0 + 8k (RO), Status = Raw & Mask 0x2E8 + 8k (RO; writes illegal), Mask 0x310 + 8k (bits 7+n:8 write enable, n−1:0 1 = unmasked; reset 0 = all masked), Clear 0x338 + 8k (write 1; reads illegal); StatusInt 0x360 (4 ERR, 3 DSTT, 2 SRCT, 1 BLOCK, 0 TFR); CTL.INT_EN = 1 enables the channel's sources at all | [V] | TRM-RKNanoD-1.0 p. 125, 134-139 |
| F.020801-14 | Output = OR of all unmasked status bits → **line 6**, level, active high, stays asserted until software clears the status; **line 6 reaches core B's NVIC** as well as core A's | [V] [D] [M] | TRM-RKNanoD-1.0 table 2-1 · level semantics · REC:M3b |
| F.020801-15 | Requests: level, high, one line per peripheral (list: [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md)); CFG.SRC/DST_HS_POL invert them (reset 0 = active high); "only one peripheral (source or destination) should be assigned to the same handshaking interface" | [V] | TRM-RKNanoD-1.0 p. 130, 132 · TRM-RKNanoD-1.0 table 2-2 |
| F.020801-16 | Per-channel registers (offset + 0x58·x; 64-bit in the IP, upper words at +4 reserved or the `_H` halves; stock writes the upper word of SAR/DAR/LLP as 0): SAR 0x00 (reset 0; current source address, updated after each source transfer); DAR 0x08 (0; current destination); LLP 0x10 (0; 31:2 LOC next LLI, 1:0 LMS 00 master 1 / 01 master 2); CTL 0x18 (**0x00304801**: 28 LLP_SRC_EN, 27 LLP_DST_EN, 26:25 SMS, 24:23 DMS, 22:20 TT_FC, 18 DST_SCATTER_EN, 17 SRC_GATHER_EN, 16:14 SRC_MSIZE, 13:11 DEST_MSIZE, 10:9 SINC, 8:7 DINC (00 inc, 01 dec, 1x fixed), 6:4 SRC_TR_WIDTH, 3:1 DST_TR_WIDTH, 0 INT_EN); CTL_H 0x1C (0x00000002: 12 DONE, 11:0 BLOCK_TS); SSTAT 0x20, DSTAT 0x28 (0; status fetched from SSTATAR / DSTATAR); SSTATAR 0x30, DSTATAR 0x38 (0; addresses the DMAC **reads** status from); CFG 0x40 (**0x00000E00**: 31 RELOAD_DST, 30 RELOAD_SRC, 29:20 MAX_ABRST, 19 SRC_HS_POL, 18 DST_HS_POL, 17 LOCK_B, 16 LOCK_CH, 15:14 LOCK_B_L, 13:12 LOCK_CH_L, 11 HS_SEL_SRC, 10 HS_SEL_DST, 9 FIFO_EMPTY (RO), 8 CH_SUSP, 7:5 CH_PRIOR); CFG_H 0x44 (0x00000004: 14:11 DEST_PER, 10:7 SRC_PER, 6 SS_UPD_EN, 5 DS_UPD_EN, 4:2 PROTCTL → HPROT[3:1], HPROT[0] tied 1, 1 FIFO_MODE, 0 FCMODE); SGR 0x48 (0; 31:20 SGC, 19:0 SGI); DSR 0x50 (0; 31:20 DSC, 19:0 DSI) | [V] | TRM-RKNanoD-1.0 p. 122-133 |
| F.020801-17 | Reset decode of CTL 0x00304801: INT_EN 1, widths 8 bit, both increment, MSIZE 4 / 4, **TT_FC 011** (P→P, DMAC flow control), masters 1 / 1, no chaining. By the TRM's configuration formula (TT_FC[0] = 1, TT_FC[1] = FC[1] ∨ ¬FC[0], TT_FC[2] = FC[1] ⊕ FC[0]) 011 means `DMAH_CHx_FC` = 0 (DMA_FC_ONLY: TT_FC[2] does not exist and reads 0) or 3 (any flow controller): whether modes 100-111 exist is unknown | [V] [D] | TRM-RKNanoD-1.0 p. 124 |
| F.020801-18 | Reset decode of CFG 0x00000E00: HS_SEL_SRC = HS_SEL_DST = 1, FIFO_EMPTY = 1, CH_PRIOR 0 (the text says "channel number": contradiction, home [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md)) | [V] | TRM-RKNanoD-1.0 p. 118-120 vs 131 |
| F.020801-19 | BLOCK_TS read-back during a transfer = items already read from the source (whatever the flow controller); with a peripheral flow controller the read-back saturates at `DMAH_CHx_MAX_BLK_SIZE`; CTL_H reset value BLOCK_TS = 0x002 | [V] | TRM-RKNanoD-1.0 |
| F.020801-20 | Common registers (n = 6): Raw*/Status*/Mask*/Clear* as F.020801-13; StatusInt 0x360; 0x368-0x390 ReqSrcReg, ReqDstReg, SglRqSrcReg, SglRqDstReg, LstSrcReg, LstDstReg (software handshake) **not in this TRM** but present in the IP; **DmaCfgReg 0x398** (reset 0; bit 0 DMA_EN); **ChEnReg 0x3A0** (reset 0; 7+n:8 CH_EN_WE write-only, n−1:0 CH_EN, cleared by hardware after the last destination transfer); DmaIdReg 0x3A8 (not in this TRM; writes illegal, named in 8.4.1 item 7); DmaTestReg 0x3B0 (IP slave-interface test mode; not in this TRM); DMA_COMP_PARAMS 0x3C8-0x3F4 (encoded configuration: channels, masters, data widths, per-channel MAX_BLK_SIZE, CTL_WB_EN, FC, …; exist only if `DMAH_ADD_ENCODED_PARAMS`); Component ID 0x3F8 (named in 8.4.1 item 7; writes illegal) | [V] [S] | TRM-RKNanoD-1.0 p. 134-140 · Linux `drivers/dma/dw/regs.h` for the registers the TRM omits |
| F.020801-21 | Per DW, clearing DMA_EN while channels run reads back 1 until all activity has ended (Linux `dw_dma_off` polls it) | [S] | Linux dw core |
| F.020801-22 | **Illegal accesses** (TRM 8.4.1): a transfer wider than 64 bits; an address that decodes to nothing; **a write to SAR, DAR, LLP, CTL, SSTAT, DSTAT, SSTATAR, DSTATAR, SGR or DSR of an enabled channel**; a read of Clear*; a write of Status*, StatusInt, DmaIdReg or Component ID. Response: an AHB ERROR if `DMAH_RETURN_ERR_RESP` is true, else OKAY with reads 0 and writes ignored; which one this chip has is unknown. **CFG is not on the list**: writes to CFG of a running channel are legal and take effect | [V] | TRM-RKNanoD-1.0 8.4.1 (printed p. 142) |
| F.020801-23 | Width rule: CTL.SRC/DST_TR_WIDTH must not exceed the master's data width (`DMAH_Mx_HDATA_WIDTH`); 32 bit is the widest stock and MUNIX use and works | [V] [M] | TRM-RKNanoD-1.0 p. 125 |
| F.020801-24 | Unaligned SAR/DAR are aligned down to the width ("done for alignment to the next TR_WIDTH boundary"); a length not a multiple of the burst ends with single transfers ("exceptions at the end of a burst / block") | [V] | TRM-RKNanoD-1.0 p. 125, 133 |
| F.020801-25 | Register access: DMAC1 is an AHB slave on the PD_LOGIC matrix; core A's access cost is "a few cycles", unmeasured. AHB peripherals sit at 0x6000_0000, inside the ARMv7-M default map's **Normal** (write-back) region, not Device: only barriers order their accesses against RAM stores | [U] [V] | cost · v7M B3.1 table B3-1 |
| F.020801-26 | Data-path cost, 48 MHz, 1,024 words: PMU-SRAM ↔ SYSRAM0 2.2-3.1 cycles/word (47-67 µs; fastest with source and destination on different masters, 47-50 µs); SYSRAM0 → SYSRAM0 3.1-4.3 (66-92 µs: both on master 2 66 µs, both on master 1 86-92 µs); with HIGHRAM0 9.3-10.8 (198-231 µs); with HIGHRAM1 10.4-12 (222-257 µs) (the bridge dominates) | [M] | REC:M3b |
| F.020801-27 | A channel moves data **store-and-forward per burst** (reads MSIZE items into its FIFO, then writes them), so its floor is 2 bus cycles per item even with source and destination on different RAMs and masters; the best measured case (PMU-SRAM ↔ SYSRAM0, different masters, MSIZE 4: 2.25 cycles/word) sits on that floor plus ~1 cycle of handshake per 4-word burst | [S] [D] [M] | DW behaviour · REC:M3b |
| F.020801-28 | **Stock (V1.7.8) use of DMAC1:** display on ch 0-4 (request 14, linked lists), I2S1 audio on ch 5 (request 2, re-armed by its I2S completion routine), a PCM copy out of HIGHRAM1; the SD/eMMC driver is PIO only (its DMA helper is never called) | [V] | NOTES:hardware · NOTES:specs |
| F.020801-29 | Stock display path: the lowest free channel of 0-4; source (memory) on master 2 with software handshake, incrementing; destination the VOP MCU data register on master 1, fixed address, hardware request 14; 32-bit items in bursts of 16, DMAC flow control (M→P), **CH_PRIOR 0**; one block, or a linked list for longer runs; DMA_EN set on every transfer; the channel enabled by a read-modify-write of ChEnReg; **no barriers** | [V] | stock-V1.7.8 |
| F.020801-30 | Stock completion: Tfr only; its DMAC1 handler (IRQ 6, NVIC priority 0) clears each pending Tfr and runs one-shot callbacks until no channel has Tfr pending; Block / Src / Dst / Err never unmasked | [V] | — |
| F.020801-31 | Stock clock changes: CH_SUSP on ch 0-4 with up to 800 polls of FIFO_EMPTY (gives up silently), resume after; ch 5 runs on (its clock is the ACODEC PLL) | [V] | stock-V1.7.8 |
| F.020801-32 | MUNIX `rk_dmac1_init` (`soc/rknanod/dmac/dmac.c`): SFC, EBC, DMA2 held in reset; hclk on; sysdma reset pulse (~100-iteration loop); DmaCfgReg 0; ChEnReg 0xFF00; all five Mask = 0xFF00; all Clear = 0xFF; DMA_EN = 1; DSB. Templates: memory side on **AHB master 2**, peripheral side on **master 1**, LLIs fetched by master 1 (LMS 0), as stock; priority = channel number; FCMODE, FIFO_MODE, PROTCTL 1; memory side software handshake; 4,080-item blocks; DSB before CH_EN; `ChEnReg = 0x101 << ch` (no RMW) | [V] | munix@8e4d7b4 (code) |
| F.020801-33 | MUNIX's driver has no address validation (callers pass `uintptr_t`) **MUNIX, not fixed**; `dma_start` refuses MSIZE codes above 3 (16 items) and blocks above the block maximum (the header documents 0-3; earlier snapshots accepted 0-7); `rk_dma_m2m_start` takes any address pair and any masters (kernel-internal only); interrupt path: Tfr + Err per channel, Block per ring, IRQ 6 at NVIC priority 0xA0 (kernel-aware band), status bits cleared before callbacks, Err recovery = abort | [V] | munix@8e4d7b4 (code) |
| F.020801-34 | MUNIX `rk_dma_abort` (dmac.c:243-257): CH_SUSP → FIFO_EMPTY (≤ 1 ms) → CH_EN off → wait (≤ 1 ms); a channel that does not stop stays suspended and "busy" (M-122 note) | [V] | munix@8e4d7b4 (code) |
| F.020801-35 | The loader's MaskROM branch zeroes DMAC1 ch 0's +0x04, LLP0 and CTL0_H only, never ChEnReg; its normal boot path does not touch the DMACs | [V] | NOTES:loader |



## 3. Derivation
**D1. Why DMAC1 has one owner.** Whoever can write one DMAC1 channel register can make the chip write any value to any address the masters
reach, unseen by core A's debug watch: a DMA master's writes are not checked by any block on this chip (F.020801-12: no firewall, slaves do not distinguish
masters [V/M]), DWT sees only processor accesses [V], and the masters reach all RAMs and peripherals ([A2.08.05 What each DMA controller reaches](05-reachability.md) [M/D]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. So a channel programmed
with any data as its source writes anywhere the masters reach, and a wrong descriptor can reach any memory; every descriptor is therefore built and range-checked by the
kernel (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked).

**D2. Why writes to a running channel must never be needed.** The TRM makes them illegal (F.020801-22) with an unknown response: either
a bus fault on the writing core (imprecise, BFAR invalid for buffered stores) or a silent drop. Either way the kernel cannot
rely on the new value. CFG is the exception (legal while enabled): CH_SUSP is how a running channel is stopped, and RELOAD/LOCK/PRIOR
writes also take effect at once, which makes CFG dangerous rather than safe ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) D4, [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md)).

**D3. Masked registers need no read-modify-write.** ChEnReg and Mask* carry write-enable bits (7+n:8); a store of `0x101 << ch` changes
only channel ch. So two contexts enabling different channels never race, and stock's `ChEnReg = read | 0x101 << ch`
is harmless but needless: the value read carries other channels' CH_EN bits, but their write-enable bits are 0 in the stored word (only
channel ch's enable bit is set), so the hardware ignores them, even for a channel that finished between the read and the store [D]. CTL/CFG/SAR/DAR/LLP have no mask: one owner
per channel.

**D4. Register ordering on this chip.** DMAC1 registers are Normal memory in the default map (F.020801-25), so the channel-enable
store is architecturally unordered against the preceding RAM stores (data, LLIs) and the core's one-entry write buffer may hold the last
of them (v7M A3.7). A `DSB` (plus a compiler barrier) before ChEnReg makes the data and LLIs visible at the RAM port before the
DMAC can fetch them ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md)); after a completion interrupt no barrier is needed on the M3 because the DMAC raises Tfr after its
last destination beat got its response [S DW; D] (confirmation for HIGHRAM destinations: T.05.107-W). Stock issues no barriers
(F.020801-29): it works because the M3 drains its write buffer quickly in practice, not by guarantee.

**D5. Abort time bound.** After CH_SUSP the source side stops; the FIFO drains at the destination's pace: ≤ FIFO-depth items. For the
VOP at its MCU write timing a 16-word FIFO drains in µs; MUNIX bounds it at 1 ms (F.020801-34). The depth is a synthesis parameter
(F.020801-11), so the bound is a design margin until T.02.252-D reads `DMA_COMP_PARAMS` [D].

**D6. Block counts.** BLOCK_TS is 12 bits: ≤ 4,095 items per block (home [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md)). For N items, ⌈N / 4,080⌉ blocks with MUNIX's
burst-aligned 4,080: a full 296 × 240 RGB565 frame (35,520 words) = 9 blocks; a 512-byte sector (128 words) = 1.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020801-1 | Every DMAC1 channel reaches every slave (A2.08.05) and the block has no privilege check: whoever can store to DMAC1 registers can copy any memory anywhere (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), and a wrong descriptor is executed like any other, so descriptors are checked before the arm | D1; F.020801-12 | validation ≈ 130 cycles per request (range + alignment + owner checks) · code ≈ 300-500 B (service) [D] | arbitrary memory writes, memory corruption anywhere the masters reach | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06 DMAC1 service (validated-DMA invariant) |
| R.020801-2 | After reset the channel registers hold undefined-looking state and DMA_EN may be set by a previous image: a known state needs hclk on, a sysdma reset pulse, all channels disabled and masked and all status cleared before the first arm | F.020801-6; [A2.08.07 DMA after a CPU reset: stop the masters first](07-dma-after-cpu-reset.md) | ≈ 60 APB/AHB writes at init (once) [D] | stale foreign descriptors re-armed by one stray CH_EN | SETTLED (forced by F.020801-6..-24, D1-D5) | B3.02.05 first set-up: bus masters and DMA |
| R.020801-3 | Writing SAR, DAR, LLP, CTL, SSTAT, DSTAT, SSTATAR, DSTATAR, SGR or DSR of an enabled channel is an illegal access (TRM 8.4.1); descriptors must be complete in memory (DSB) before the enable | D4; F.020801-22 | ≈ 10 AHB stores + 2 DSB per arm (≈ 20-40 cycles) [D] | DMAC fetches stale LLIs; illegal writes | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06 |
| R.020801-4 | A channel stopped without CH_SUSP and a FIFO drain loses the data in its FIFO; CH_EN may stay set if the peripheral never requests: the stop must be bounded and the memory kept until the channel really stopped | D5; F.020801-11 | two bounded polls per abort (≤ one burst drain, ≈ µs) [D] | lost FIFO data; memory released under a live channel | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06; C3.06.08 kill |
| R.020801-5 | DMAC1's interrupt (line 6) reaches both cores: the core that clears the status takes the completion from the other | F.020801-14 | 0 [D] | core A misses completions (status cleared by core B) | SETTLED (forced by F.020801-6..-24, D1-D5) | B3.02.07 interrupts, vectors, debug (core B's NVIC) |
| R.020801-6 | A transfer that fails raises only Err; with Err masked a failed transfer looks done | F.020801-13; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked | one extra mask bit per channel; ≈ 5 cycles per completion check [D] | a failed transfer looks done | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06; C10.03.03 DMA runaway |
| R.020801-7 | ChEnReg and Mask* take write-enable bits: a masked store changes only one channel, so a read-modify-write is needless (the stored word carries only that channel's write-enable bit) | D3 | 0 (saves one read per change) [D] | none (one wasted read) | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06 |
| R.020801-8 | DmaCfgReg.DMA_EN stops every channel at once; DmaTestReg and the software-handshake registers have undefined effects in this integration | F.020801-20, -21 | 0 [D] | all channels stop at once / undefined test mode | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06; B3.02.11 planned-reboot teardown |
| R.020801-9 | SRC/DST_TR_WIDTH above the master width (32 bit) is illegal and addresses are silently aligned down to the width | F.020801-23, -24 | ≈ 3 cycles per validation [D] | silently aligned-down addresses outside the validated range | SETTLED (forced by F.020801-6..-24, D1-D5) | C1.01.06 |
| R.020801-10 | A core-clock change moves the clocks of PLL-clocked DMA consumers (VOP, card host) mid-transfer; the I2S stream is on the ACODEC PLL and unaffected | F.020801-31; [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) | per clock change: suspend/resume ≈ 4 AHB writes per channel + a bounded drain wait [D] | garbage on the panel, card CRC errors | SETTLED (forced by F.020801-6..-24, D1-D5) | C4.01.06 quiesce path |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020801-1 | Length not a multiple of the burst | allowed; the DMAC ends with single transfers | — |
| E.020801-2 | Unaligned SAR/DAR for the width | aligned down by the DMAC → validation requires alignment | T.02.263-H |
| E.020801-3 | SRC_TR_WIDTH ≠ DST_TR_WIDTH | packing in the FIFO; BLOCK_TS counts source items → validation converts to destination items | — |
| E.020801-4 | Peripheral never raises its request (dead I2S clock, card removed) | channel waits forever → per-transfer timeout → abort | — |
| E.020801-5 | Peripheral requests too fast | nothing at the DMAC (it serves at its pace); FIFO overrun is the peripheral's error flag | — |
| E.020801-6 | Error response from a slave (unmapped address, hole after PMU-SRAM at 0x030A_0000, PD_HIGH off) | IntErr; the channel is disabled [S DW] → Err unmasked, abort + report | T.02.260-W |
| E.020801-7 | CH_SUSP set but the FIFO never empties (destination stalled) | abort cannot complete: keep the channel busy, never release its memory, reset the DMAC when all other channels are idle | — |
| E.020801-8 | Write to a running channel's SAR/DAR/LLP/CTL | illegal (bus fault or ignored) → never; abort first | T.02.254-W |
| E.020801-9 | Two channels on one request line | both answer one peripheral; FIFO data split or doubled → request numbers owned per driver | — |
| E.020801-10 | Core B takes IRQ 6 | core A misses completions → R.020801-5 | T.02.056-W |
| E.020801-11 | Clock change while channels run | R.020801-10 plus the response-cycle order ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) | — |
| E.020801-12 | `cru_reset` of a block whose DMA request is asserted / reset of a block mid-DMA | the DMAC waits forever for a handshake that never comes; buffers half-written → stop the channel first | — |
| E.020801-13 | DMA write to a region a core reads at the same time | no cache: the core sees an old or new word, never a mix within a word; across words torn multi-word records → rings publish indices after DSB, records carry sequence numbers (C3.07.16 DMA coherence without a cache) | — |
| E.020801-14 | Source or target in a gated bank / PD_HIGH off | the stall holds a DMAC master: every other channel on that master stops too → the I2S channel's memory side on its own master limits the damage ([A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md)) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020801-1 | Source and destination on different AHB masters for RAM-to-RAM; SYSRAM0 memory sides on master 2 | 47-50 µs instead of 63-67 µs per 4 KiB (~25 %); 66 vs 92 µs for SYSRAM0 → SYSRAM0 (master 2/2 vs 1/1, −28 %) | none (per-channel fields) | high [M M3b R2] | — | pending in C7.02.02 DMAC1 priority and hold (masters per channel) |
| O.020801-2 | Block interrupt per ring block instead of polling | precise play position without polling | one IRQ per block (≤ 100 Hz) | high | home of the position rule C7.02.05 The play position: who reads it and how long it stays valid | adopted by C7.02.05 position |
| O.020801-3 | SAR read-back for the play position between interrupts | sample-accurate position at any time | one AHB read | high | — | adopted by C7.02.05 position |
| O.020801-4 | Copy small buffers with the core, large ones (≥ a few hundred words; above ~64 words only with other work to do) with DMA while the core sleeps or works | DMA copies no faster than the core (≈ 10 cycles/word either way across the bridge); it buys parallelism | set-up ≈ 10 APB/AHB stores + one completion IRQ ≈ 50-100 cycles | medium [D, M M3b] | — | pending in C2 memory copies (copy policy) |
| O.020801-5 | Card data by DMAC1 (requests 12/13) instead of PIO | frees core A per sector (card 20 MB/s = 5 M words/s) | a channel, validation ≈ 130 cycles per 64 KiB read | medium | [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md); card writes by DMA refused (C-20, C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) | pending in C6.01 block layer (card DMA) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020801-1 | storage read buffers / audio | ChEnReg CH_EN = 0 on a running channel without CH_SUSP: FIFO contents lost (partial writes, torn read buffer, underrun) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | CRC / file checks; underrun counter | retry | R.020801-4 |
| C.020801-2 | waiter state / buffers | stray Mask*/Clear* write: lost completion (a waiter sleeps forever) or spurious completion (a buffer released while still written) **app from storage: not reachable · native app built into the image: MUNIX, not fixed** | timeouts | timeouts | kernel-only registers; completion checked against CH_EN = 0 (R.020801-6) |
| C.020801-3 | every stream at once | DmaCfgReg.DMA_EN = 0 at run time: audio, display, storage stop together (reads back 1 until activity ends [S]) **app from storage: not reachable · native app built into the image: MUNIX, not fixed** | everything times out | re-init | R.020801-8 |
| C.020801-4 | DMAC behaviour | a DmaTestReg write (IP slave-interface test mode, undefined for the system) **app from storage: not reachable · native app built into the image: MUNIX, not fixed** | — | power-on reset | never written; excluded from targets (R.020801-8) |
| C.020801-5 | a slave's bus state | CRU: `hclk_dma` gated or `sysdma_srst` asserted while a channel runs: DMAC stops mid-burst, a slave may see an unterminated burst, register accesses stall (gate) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | — | DMAC reset | CRU owner gates/resets DMAC1 only at init/shutdown with all channels idle ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)) |
| C.020801-6 | buffer ownership | CFG.CH_SUSP left set: channel frozen, CH_EN stays 1, the owner's buffer "in DMA use" forever (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | busy flag never clears | abort path clears CH_SUSP only when CH_EN fell | R.020801-4 |

## 8. Protection and security
Any code that can form an address in 0x6000_0000-0x6000_FFFF can program DMAC1 and so write anywhere the masters reach (D1), invisibly to
core A's DWT; core B can too, across the bridge [D; E, emulator run] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). The DMAC1-specific defences: registers kernel-only
(R.020801-1), enforced by confinement of all native app code (stores masked out of the DMAC windows, C5.00.01 What the silicon enforces) and by keeping
untrusted code off core B or confined there too; every arm validated (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked, ≈ 20 cycles per block); line 6 on core A only; the idle
audit compares ChEnReg with the kernel's shadow (a stray writer shows up as an enabled channel the kernel did not arm,
~1 µs per pass); the build lists every DMAC store in the image (only the DMA service may contain them). Residual: a kernel bug in the
service (TCB); hardware behaviour outside the TRM (test mode, undocumented registers: R.020801-8). The full dangerous-register list
is split by family: addresses and stale state → C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; reload → [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md); LOCK, priority, burst limit → [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md); reach of the PMU bus
and PD_HIGH → [A2.08.05 What each DMA controller reaches](05-reachability.md); the rows above (§ 7) → here.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Encoded parameters (FC options, MAX_BLK_SIZE, FIFO depth, masters, CTL_WB_EN): read DMAC1 0x3A8-0x3FC once | T.02.252-D | non-zero COMP_PARAMS words, decoded per the DW layout | all zero: `DMAH_ADD_ENCODED_PARAMS` false → run T.02.253-W | TT_FC template set, abort bound (D5), LLI stride ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md)) |
| Peripheral flow control built in? Write CTL.TT_FC = 100 on an idle channel, read back | T.02.253-W | reads 000 or 100 | — | 000 = DMA_FC_ONLY (TT_FC[2] absent); 100 = peripheral flow control exists and the template exclusion is load-bearing |
| Is a write to a running channel's DAR an error response? Start a long M2M copy, write its DAR, read CFSR | T.02.254-W | a BusFault (`DMAH_RETURN_ERR_RESP` true) or none with DAR unchanged | DAR changed: "illegal" not enforced; re-targeting a running channel works (worst case) | D2; whether the running-channel rule is hardware-backed |
| Does DMA_EN read back 1 while a channel is still active after it is cleared? Start a slow ring, write DmaCfgReg = 0, read it until 0 ([S] Linux `dw_dma_off`) | T.02.259-W | reads 1 until the FIFO drains, then 0 | reads 0 at once | whether shutdown can poll DMA_EN as the "all idle" proof |
| Error response: M2M of one word to 0x030A_0000 (hole after PMU-SRAM) and one to the boot ROM ([S] DW: IntErr disables the channel) | T.02.260-W | hole: RawErr bit set, CH_EN cleared; ROM: no error, ROM word unchanged | no error and CH_EN stays 1 (the channel hangs: abort path needed) | R.020801-6 and E.020801-6 |
| DMAC1 register access cost from core A: time 1,000 reads of ChEnReg at 48 and 200 MHz ("a few cycles" is an unmeasured estimate [U]) | T.02.262-D | 3-6 AHB cycles per read | ≥ 10 cycles (a bridge or wait states in the path) | validation and audit cost figures (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) |
| Which lines reach core B (line 6 confirmed) | T.02.056-W ([A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md)) | | | R.020801-5 |
| DMA complete ⇒ data in RAM via the bridge | T.05.107-W (C3.07.16 DMA coherence without a cache) | | | D4 |



## 10. Cross-links
- Up: [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) (request lines), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (line 6), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (PD_LOGIC), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate 0x7D, reset 0x10), [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) (masters and
  slaves), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (memory model, barriers).
- Down: C7.02.02 DMAC1 priority, hold times and master choice for the audio channel (audio channel priority and hold rules), C7.02.03 The free-running LLP ring (audio LLP ring), C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4 (display DMA vs audio), C2.05.01 DMA straight into the consumer's ring (DMA into consumer rings),
  C3.07.16 DMA coherence without a cache (DMA coherence), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (DMAC1 service, kernel owner).
- Sideways: [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) (DMAC2), [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) (LLIs, reload), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md) (priority, hold), [A2.08.05 What each DMA controller reaches](05-reachability.md) (reach), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (invariant I), [A2.08.07 DMA after a CPU reset: stop the masters first](07-dma-after-cpu-reset.md)
  (after CPU reset), [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-quirks-and-stock-bugs.md) (quirks), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (class M), [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) (orders).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T34, REC:M3b, munix@8e4d7b4.
