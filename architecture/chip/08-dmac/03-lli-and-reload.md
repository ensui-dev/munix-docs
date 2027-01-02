# A2.08.03 Linked lists, auto-reload and block size

> A2.08.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does a DW DMAC channel run more than one block, how big can a block be, what does the channel read from and write to
memory between blocks, and what must the kernel reserve? **Answer:** three ways, per TRM table 8-5 (10 rows): **linked lists** (the DMAC
fetches SAR, DAR, LLP, CTL of the next block from an LLI in memory), **auto-reload** (SAR and/or DAR reloaded from their initial values,
CTL/LLP too), or **contiguous** addresses. A block is at most **4,095 items** (BLOCK_TS, 12 bits; stock 4,088, MUNIX 4,080). Chaining is
on only if LLP_*_EN is set **and** LLP.LOC ≠ 0. An LLI is 6 words (SAR, DAR, LLP, CTL low, CTL high, DSTAT) or 7 with source status; if
`DMAH_CHx_CTL_WB_EN` is built in, the DMAC **writes back** into the LLI at each block end. Stock reserves 6 words per LLI; MUNIX reserves
**5** (no DSTAT slot): safe only if no status word is ever written back (**MUNIX, not fixed**). The kernel rule is a **7-word stride** (room for every write-back the TRM allows). The descriptor-free audio ring (row 4) is possible on paper, ≤ 4,095 items; test pending. Status: mechanisms
**SETTLED** [V TRM ch8.4.2]; write-back presence **[U] — key open item D-1** (T.02.250-W); row-4 ring **[U]** (T.02.257-W); 7-word rule
**WORKING**.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020803-1 | Multi-block methods for SAR/DAR: block chaining by linked lists, auto-reload, contiguous address between blocks; for CTL: linked lists or auto-reload. Multi-block needs `DMAH_CHx_MULTI_BLK_EN` = True; LLI chaining also `DMAH_CHx_HC_LLP` = False | [V] | TRM-RKNanoD-1.0 8.4.2, printed p. 142-143 |
| F.020803-2 | All channels of both DMACs support linked lists and auto-reload | [V] [M] | TRM-RKNanoD-1.0 ch8.1, 8.3, table 8-5 · DMAC1 lists in use |
| F.020803-3 | **Table 8-5**, columns LLP.LOC = 0 / LLP_SRC_EN / RELOAD_SRC / LLP_DST_EN / RELOAD_DST → CTL,LLP update / SAR update / DAR update / write-back: row 1 single block or last of multi-block: yes/0/0/0/0 → none / none / none / no; row 2 auto-reload, contiguous SAR: yes/0/0/0/1 → CTL, LLP reloaded from initial values / contiguous / auto-reload / no; row 3 auto-reload, contiguous DAR: yes/0/1/0/0 → reloaded / auto-reload / contiguous / no; **row 4 auto-reload both: yes/0/1/0/1 → reloaded / auto-reload / auto-reload / no**; row 5 single or last (LOC ≠ 0): no/0/0/0/0 → none / none / none / yes; row 6 LLI, contiguous SAR: no/0/0/1/0 → from next LLI / contiguous / linked list / yes; row 7 LLI, auto-reload SAR: no/0/1/1/0 → LLI / auto-reload / LLI / yes; row 8 LLI, contiguous DAR: no/1/0/0/0 → LLI / LLI / contiguous / yes; row 9 LLI, auto-reload DAR: no/1/0/0/1 → LLI / LLI / auto-reload / yes; row 10 LLI both: no/1/0/1/0 → LLI / LLI / LLI / yes. Footnote: the write-back column assumes `DMAH_CHx_CTL_WB_EN` = True; if False there is never write-back | [V] | TRM-RKNanoD-1.0 table 8-5 |
| F.020803-4 | For rows 6-10 LLI.CTL, LLI.LLP, LLI.SAR, LLI.DAR are "always affected at the start of every block transfer"; LLI.LLP and LLI.CTL always reprogram LLP and CTL; LLI.SAR/DAR may or may not reprogram SAR/DAR depending on the row | [V] | TRM-RKNanoD-1.0 |
| F.020803-5 | **Chaining condition:** "Block chaining is enabled on the source side only if the LLP_SRC_EN field is high and LLPx.LOC is non-zero" (same for the destination with LLP_DST_EN) | [V] | TRM-RKNanoD-1.0 CTL bits 28/27, printed p. 124 |
| F.020803-6 | **LLI layout:** a block descriptor is SARx, DARx, LLPx, CTLx (2 words), SSTATx, DSTATx; with `DMAH_CHx_STAT_SRC` = True the LLI is SAR, DAR, LLP, CTL[2], SSTAT, DSTAT = **7 words**; with it False, "no allocation is made for the source status": SAR, DAR, LLP, CTL[2], DSTAT = **6 words**. SAR, DAR, LLP and CTL are fetched on an LLI update | [V] | TRM-RKNanoD-1.0 printed p. 143, figs. 8-2..8-5 |
| F.020803-7 | **Write-back, two TRM sentences:** (a) "If configuration parameter DMAH_CHx_CTL_WB_EN = True, then the updated contents of the CTLx, SSTATx, and DSTATx registers are written back to memory on block completion"; (b) CTL_H.DONE: "If status write-back is enabled, the upper word of the control register, CTLx[63:32], is written to the control register location of the LLI … with the done bit set"; CFG_H.SS_UPD_EN / DS_UPD_EN: status is fetched from SSTATAR/DSTATAR, stored in SSTAT/DSTAT "and written out to the SSTATx / DSTATx location of the LLI if SS_UPD_EN / DS_UPD_EN is high". Read together: CTL_HI write-back whenever CTL_WB_EN exists; whether DSTAT is written back with DS_UPD_EN = 0 is ambiguous in the TRM | [V] [D] | TRM-RKNanoD-1.0 · reading |
| F.020803-8 | The DONE bit in the LLI's CTL_HI "should be cleared when the linked lists are set up in memory prior to enabling the channel"; software can poll it to see a block complete (only with write-back) | [V] | TRM-RKNanoD-1.0 |
| F.020803-9 | `DMAH_CHx_CTL_WB_EN`, `DMAH_CHx_STAT_SRC` are synthesis parameters not given for this chip | [V] [U] | TRM-RKNanoD-1.0 p. 126, 141 · values |
| F.020803-10 | **BLOCK_TS** CTL_H 11:0: items of SRC_TR_WIDTH per block, written before enable when the DMAC is flow controller; max **4,095**; read-back during a transfer = items already read from the source | [V] | TRM-RKNanoD-1.0 p. 126 |
| F.020803-11 | Block sizes in use: stock 0xFF8 = **4,088** (display LLIs, DMAC2 set-up); MUNIX **4,080** (a multiple of 16-item bursts; `RK_DMA_BLOCK_MAX`) | [V] | stock-V1.7.8 · munix@8e4d7b4:soc/rknanod/dmac/dmac.c |
| F.020803-12 | **Stock DMAC1 LLIs:** pool at 0x0300_5AD4 + ch · 0x1B0 (SYSRAM0), up to 18 items per channel of **6 words** (SAR, DAR, LLP, CTL_LO, CTL_HI written; **+0x14 never written**), 0xFF8 words per item; the **last item keeps LLP_SRC_EN / LLP_DST_EN set with LLP = 0** and works on the device; LMS = 0 (LLIs fetched by master 1); no barriers before enable | [V] [M] | stock-V1.7.8 |
| F.020803-13 | **Stock DMAC2 LLIs:** 6 words at stride 0x18; CTL low \| 0x18000000 (both LLP enables), CTL high = count; item 0's CTL/LLP go into the channel registers; a single block goes directly into the channel with LLP = 0 | [V] | stock-V1.7.8 · NOTES:specs |
| F.020803-14 | **MUNIX LLIs:** `struct rk_dma_lli { uint32_t sar, dar, llp, ctl_lo, ctl_hi; }` = **5 words, stride 20 bytes**, unchanged in the newest snapshot (**MUNIX, not fixed**); last LLI with LLP = 0 **and** its LLP enables cleared (TRM row 1); `chain` issues DSB, then LLP = first LLI \| LMS 0, CTL = template \| both LLP enables, CTL_H = 0 (first block from the LLI) | [V] | munix@8e4d7b4 (code) |
| F.020803-15 | **MUNIX audio ring** (`rk_dma_m2p_ring`, player.c:1406-1408): 16 LLIs, LLI[i].llp = &LLI[(i + 1) mod 16] (a self-looping ring), each block `items / nblk` ≤ 4,080; ring = 64 KiB in HIGHRAM1 (8,192 frames × 2 × 32 bit), 16 blocks of 512 frames; channel never stops, the CPU never re-arms it; each block end raises Block (IRQ 6) used to publish the play position | [V] | munix@8e4d7b4 (code) |
| F.020803-16 | LLI fetch cost: 4-5 (MUNIX 5, stock 6 with DSTAT slot) words read per block: ≈ 0.1 % extra for 4,080-item blocks; at a ring's block end the fetch is part of the I2S channel's Δ_DMA | [D] | — |
| F.020803-17 | Changes to a ring's LLIs while it runs take effect at the next lap (the DMAC re-reads every LLI every lap); the measured audio ring re-reads its LLIs every 186 ms (16 × 512 frames at 44.1 kHz) and keeps running after the app that wrote them ended (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [D] [E] | emulator test |
| F.020803-18 | **Descriptor-free ring** (row 4): LLP = 0, RELOAD_SRC = RELOAD_DST = 1: the same block repeats forever with one Block interrupt per lap; position from SAR or the CTL_H read-back count | [V] | TRM-RKNanoD-1.0 table 8-5 row 4, ch8.3 · untested |
| F.020803-19 | Row 3 (reload source, contiguous destination) does not fit a fixed FIFO destination | [V] | TRM-RKNanoD-1.0 table 8-5 |
| F.020803-20 | RELOAD_SRC / RELOAD_DST are CFG bits 30 / 31; CFG is writable while the channel is enabled (not in the illegal list) | [V] | TRM-RKNanoD-1.0 p. 130 · TRM-RKNanoD-1.0 8.4.1 |



## 3. Derivation
**D1. Why the last stock LLI works with its enables set.** By F.020803-5, chaining needs LLP_*_EN high **and** LLP.LOC ≠ 0; stock's last
LLI has LOC = 0, so the channel treats the block as the last (effectively table row 5/1) although it is not literally a table row. MUNIX
clears the enables anyway (row 1 literally) [V, D].

**D2. The LLI stride question (D-1), the key open item.** Let s = reserved words per LLI and let the DMAC write back w words starting at
word 4 (CTL_HI at +0x10) at each block end. A write-back stays inside the LLI iff 4 + w ≤ s.
* No `CTL_WB_EN` (w = 0): any s ≥ 5 is safe (MUNIX, stock).
* `CTL_WB_EN`, CTL_HI only (w = 1, reading (b) of F.020803-7 with DS_UPD_EN = 0): s ≥ 5 is safe; CTL_HI lands on +0x10, inside MUNIX's LLI.
* `CTL_WB_EN` with DSTAT written back even with DS_UPD_EN = 0 (reading (a), `STAT_SRC` False): w = 2, DSTAT at +0x14 → needs s ≥ 6:
  **MUNIX's 5-word LLI is overrun: DSTAT lands on the next LLI's SAR** (a ring then reads the status value as a source address next lap,
  streaming foreign memory to the DAC, or an M2P chain reads from a wrong address) **MUNIX, not fixed**. Stock (s = 6) is safe.
* `CTL_WB_EN` with `STAT_SRC` True: w = 3 (SSTAT +0x14, DSTAT +0x18) → needs s ≥ 7: both stock (6) and MUNIX (5) are overrun.
So **s = 7** is safe in every configuration the TRM allows; its cost is one word per LLI over stock's 6-word layout and 8 bytes per LLI over MUNIX's 5 words (a 16-LLI audio ring: 128 B; a
9-block frame chain: 72 B). ∎ What would break it: a write-back longer than 3 words (not in the
TRM). T.02.250-W (D-1) decides which case holds; T.02.252-D (encoded parameters, [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md)) may answer without a transfer.

**D3. Ring deadlines.** A ring of B blocks of n items at item rate r (I2S1 with 32-bit words per channel: r = 2 f_s): each block lasts n / r;
f_s = 44.1 kHz, n = 4,080: 46.3 ms per block; f_s = 192 kHz: 10.6 ms. The producer's refill deadline is one block ahead of the DMA: a ring
of B blocks gives (B − 1) · n / r of slack. The MUNIX ring (16 × 512 frames) laps in 186 ms at 44.1 kHz, 42.7 ms at 192 kHz [D; E].
(The audio-side design of the ring, its zero-behind invariant and depth: C7.02.03 The free-running LLP ring, C7.02.04 Zero-behind: every failure becomes silence.)

**D4. Descriptor-free ring length.** Row 4 repeats one block: ring ≤ 4,095 items. With 32-bit stereo items at 44.1 kHz: 4,095 / 88,200 =
46 ms; at 192 kHz: 10.7 ms; 16 KiB of 32-bit words. With 16-bit samples packed two per 32-bit item (if the I2S packs): 4,095 frames = 93 ms
/ 21 ms [D]. Gain: no LLI in RAM at all, so no LLI to overwrite, no LLI tampering surface (closes the retargeted-ring path) and no LLI fetch. Cost: one interrupt per lap only,
and at 192 kHz ~10 ms of lead in the DMA ring itself, so core B's PCM would have to be staged in a larger FIFO and copied into the 16 KiB
ring: one extra copy per sample (≈ 2 cycles/word in its own RAM) [D]. The choice: keep the LLP ring and protect the LLI
table (home C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block); row 4 stays an option decided by T.02.257-W.

**D5. RELOAD on a running single-block channel.** Because CFG writes are legal while enabled (F.020803-20), setting RELOAD_DST/SRC on a
running one-shot channel turns it into an endless loop at the same addresses: repeated writes into a buffer the owner may already have
released [V, D]. So RELOAD bits are set only in the one template where the reload returns to a validated range (row 4 audio ring), and CFG
is kernel-only (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked rule 4).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020803-1 | With `DMAH_CHx_CTL_WB_EN` and `DMAH_CHx_STAT_SRC` unknown for this chip (F.020803-9), write-back may land up to word 6 of an LLI: a stride below 7 words lets write-back overrun the next LLI | D2; F.020803-6, -7, -8 | RAM 28 B per LLI (7 words, 8 B more than MUNIX's 5) · code 0 [D] | write-back overruns the next LLI (memory corruption in the DMA chain) | SETTLED (forced by F.020803-6, -7, -9; stride conservative until T.02.250-W) | C1.01.06 DMAC1 service (LLI pool) |
| R.020803-2 | The DMAC fetches an LLI at each block start: an LLI changed or half-written while its chain is armed is fetched stale or torn | F.020803-17; [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) D4 | one DSB per arm [D] | DMAC fetches stale or half-written LLIs | SETTLED (forced by F.020803-1..-17, D1-D5) | C1.01.06 |
| R.020803-3 | BLOCK_TS is 12 bits (≤ 4,095): a larger value wraps silently to a short transfer | F.020803-10 | ≈ 3 cycles per check; one extra LLI per 4,080 items [D] | silent 12-bit wrap: a short or wrong-length transfer | SETTLED (forced by F.020803-1..-17, D1-D5) | C1.01.06 |
| R.020803-4 | Chaining stops only when LLP enables are cleared as well as LLP = 0 (row 1 of table 8-5) | F.020803-5; D1 | 0 [D] | none today (stock works), but row 1 is the documented form | SETTLED (forced by F.020803-1..-17, D1-D5) | C1.01.06 |
| R.020803-5 | Auto-reload repeats the block forever into the same addresses: on a one-shot channel it writes into released buffers | D5 | 0 [D] | endless writes into released buffers | SETTLED (forced by F.020803-1..-17, D1-D5) | C7.02.03 LLP ring |
| R.020803-6 | An LLI pool in app-writable memory lets the app retarget a running ring (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so it belongs in kernel memory; one in HIGHRAM disappears when PD_HIGH goes off | F.020803-17; "nothing the kernel needs in HIGHRAM"; home C2.05.03 Memory for DMA descriptors (linked-list items) | 0 (placement) [D] | an app retargets a running ring ([E]); the DMAC fetches descriptors from a powered-off RAM | SETTLED (forced by F.020803-1..-17, D1-D5) | C2 placement (kernel RAM); C1.01.06 |
| R.020803-7 | A ring's LLIs in RAM can be changed by any writer with access, a stray store included (no MPU) **MUNIX, not fixed**; only a shadow compare at every block notices it | F.020803-17 | ≈ 7 word compares per block (≈ 30 cycles per 10.6 ms block at 192 kHz) [D] | foreign memory streamed to the DAC; wrong audio or a stopped channel | SETTLED (forced by F.020803-1..-17, D1-D5) | C7.02.06 LLI verification |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020803-1 | LLIs of a running ring modified | the change takes effect at the next lap → LLIs immutable while armed | — |
| E.020803-2 | Request above 4,095 items in one block | 12-bit wrap if unchecked → split | T.02.263-H |
| E.020803-3 | Unchained single block with a non-null stale LLP in the channel | chaining needs LLP_*_EN too (F.020803-5): enables 0 → no chaining; every arm rewrites LLP anyway | — |
| E.020803-4 | An unchained block relying on an LLI / a chain whose first block is taken from the channel registers | the first block comes from the channel registers unless `chain` loads it from LLI 0 (MUNIX's form: CTL_H = 0, first block fetched from the LLI) | — |
| E.020803-5 | CTL_WB_EN present and MUNIX's 5-word LLI | DSTAT (or SSTAT) write-back overruns the next LLI (D2) | T.02.250-W |
| E.020803-6 | SAR found outside the ring in the block ISR | LLI corrupted: mute + stop + rebuild LLIs (home C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block) | T.08.103-E |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020803-1 | Descriptor-free audio ring (row 4) | no LLI memory, no LLI fetches, no LLI to overwrite (no LLI tampering surface) | ring ≤ 4,095 items (10.7 ms at 192 kHz): a staging copy by core B (≈ 2 cycles/word); one interrupt per lap | low until tested | T.02.257-W | pending in C7.02.03 (descriptor-free ring vs 10.7 ms cap at 192 kHz) |
| O.020803-2 | One validation per stream for rings; templates pre-validated at build time | per-arm cost ≈ 0 for audio | the builder generates templates | high | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked | pending in C13 builder (pre-validated templates) |
| O.020803-3 | One chain for all rectangles of a display flush | one interrupt per flush instead of one per 40 rows | command lists (C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only) | low | T.09.004-W | pending in C8.01.06 command lists |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020803-1 | LLIs (next LLI's SAR) | write-back beyond an LLI shorter than 7 words (MUNIX's 5-word LLI) if the chip writes DSTAT, or a writer outside the kernel (**MUNIX, not fixed**) | chain jumps → timeout / error; SAR-outside-ring check | mute, stop, rebuild (C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block) | R.020803-1, R.020803-6 |
| C.020803-2 | any RAM; the DAC output | a stray store or soft error in an LLI of a running ring: every later block writes/reads anywhere; foreign memory streamed to the DAC (loud noise) or the channel stops (**MUNIX, not fixed**) | per-block shadow compare (≈ 30 cycles) | mute-stop-rebuild | R.020803-6, R.020803-7 |
| C.020803-3 | a released buffer | RELOAD_DST/SRC set on a running single-block channel: endless loop at the same addresses (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | channel never completes (timeout) | abort | R.020803-5 |
| C.020803-4 | memory past a validated block | an LLI's BLOCK_TS larger than validated | — | — | validation per LLI (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked rule 2) |

## 8. Protection and security
LLIs are the DMAC's program in RAM. With no MPU, any code that can store to an LLI of an armed chain redirects every later block, and a
ring keeps executing the redirected LLI every lap, after the writer has gone ([E]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defences: LLIs only in kernel memory
(R.020803-6), immutable while armed (R.020803-2), shadow-checked every block for the audio ring (R.020803-7), the 7-word stride so the
hardware itself cannot corrupt a neighbour (R.020803-1); the row-4 ring removes LLIs altogether if T.02.257-W passes. Residual: a kernel
store bug into the pool (detected by the shadow compare within one block for the ring, not for one-shot chains).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| **D-1 (key):** is `CTL_WB_EN` built in and what does it write? Run a 2-block LLI chain with 7-word LLIs whose words 4-6 hold 0xA5A5A5A5, with CTL_HI.DONE = 0, SS/DS_UPD_EN = 0; read the LLIs after the transfer | T.02.250-W | words 4-6 unchanged (no write-back) | word 4 changed with DONE (bit 12) set: CTL write-back exists; word 5 and/or 6 changed: status write-back too (a stride below 7 words is overrun: MUNIX's 5-word stride corrupts the next LLI) | R.020803-1 urgency; the MUNIX fix in |
| Auto-reload ring (row 4) built in? A 4,000-word reload ring to I2S for 60 s | T.02.257-W | Block interrupts at the exact rate, 0 underruns | the channel stops after one block: the option is not built in; keep linked lists | O.020803-1 |
| Encoded parameters incl. CTL_WB_EN, STAT_SRC, MULTI_BLK_EN | T.02.252-D ([A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md)) | | | D2 without a transfer |
| Validator host test: BLOCK_TS bounds and splitting | T.02.263-H (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) | | | R.020803-3 |



## 10. Cross-links
- Up: [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) (channel registers, CTL/CFG fields), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (barriers).
- Down: C7.02.03 The free-running LLP ring (audio LLP ring), C7.02.04 Zero-behind: every failure becomes silence (zero-behind), C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block (LLI verification), C2.05.03 Memory for DMA descriptors (linked-list items) (descriptor memory), C8.01.08 LLI containment: descriptors from clipped rectangles, no caller-supplied DMA source
  (display LLI containment), C10.03.03 DMA runaway (DMA runaway) (MUNIX 5-word stride finding).
- Sideways: [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](04-priority-and-hold.md) (LLI fetch in the I2S channel's wait), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (invariant I rules 2-4), [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-quirks-and-stock-bugs.md) (stock LLI quirks), [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md)
  (DMAC2 passes of 4,088).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4.
