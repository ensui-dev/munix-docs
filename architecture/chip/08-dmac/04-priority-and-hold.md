# A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel

> A2.08.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** how does DMAC1 decide between channels, how long can one channel hold a master, and what is the worst wait of the audio
channel? **Answer:** each channel has a **CH_PRIOR** (0 … channels − 1, 7 highest; reset = channel number by the text, 0 by the summary —
TRM contradiction, device evidence favours channel number). At each **burst boundary** the arbiter of each master interface grants the
highest-priority requester (ties to the lower channel number) [S/M]; source and destination sides arbitrate separately. A channel holds
its master for one burst of MSIZE items unless **LOCK_CH / LOCK_B** extend it to a block or the whole transfer; MAX_ABRST = 0 sets no burst
limit. With channel 5 (I2S1) at priority 5, no LOCK bits and bursts ≤ 16, its wait for a master is at most one burst of another channel:
without a VOP burst on that master **3.5-4.7 µs at 48 MHz** and ≤ 2.44 µs at 200 MHz, against the FIFO deadline of **41.7 µs** at 192 kHz
(TDL 16): margin ≥ 8.9× (41.67 / 4.67 µs, unrounded); with the VOP's side on that master 8.6 µs at 48 MHz (4.8×) and 36.7 µs at the slow panel timing 4/16/4 (1.14×), so
the VOP burst limit (A2.21.03) is a precondition. A LOCK over a
4,080-item block would hold ~255 µs: an underrun, so LOCK bits are banned. Equal priorities were measured to cause an underrun. Status:
field facts **SETTLED** [V]; reset value **[U]** (T.02.251-W); arbitration granularity **[S/U]** (T.08.004-W); hold bounds **[D]** from [M];
rules **WORKING** (audio-side rules home C7.02.02 DMAC1 priority, hold times and master choice for the audio channel).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020804-1 | CFG.CH_PRIOR (bits 7:5): "A priority of 7 is the highest priority, and 0 is the lowest. This field must be programmed within the following range: 0 : (DMAH_NUM_CHANNELS − 1). A programmed value outside this range will cause erroneous behavior. Reset Value: Channel Number. for example: Chan0=0 Chan1=1" — while the same detail table's reset column shows **0x0**, and the register summary lists CFG = 0x00000E00 for every channel (channel 1 would read 0x00000E20) | [V] | TRM-RKNanoD-1.0 (printed p. 133), summary|
| F.020804-2 | So the maximum CH_PRIOR on DMAC1 (6 channels) is **5**, on DMAC2 (2 channels) 1; 7 is not allowed on this build | [V] [D] | — |
| F.020804-3 | **Device evidence:** all DMAC1 channels at priority 0 + a 4 KiB M2M copy on ch 2 (≈ 225 µs per copy, 225-352 µs in R1) → one underrun and an audible click per rerun at 192 kHz (R1); each channel at its reset priority (ch 5 = 5) → 0 underruns (R2). Indirect evidence that the reset value is the channel number | [M] | REC:M3b · munix@8e4d7b4 (code) |
| F.020804-4 | Source and destination sides of a channel arbitrate separately | [V] [S] | TRM-RKNanoD-1.0 ch8.3 · Synopsys IP guide |
| F.020804-5 | Arbitration: at each burst boundary the channel arbiter picks the highest-priority requester on that master; ties go to the lower channel number; a channel holds its master for one burst unless LOCK_CH / LOCK_B. The exact DW granularity (per burst or per block) is not in the TRM; the Synopsys databook could not be obtained | [S] [M] [U] | DW_ahb_dmac behaviour · consistent with M3b R1 · granularity |
| F.020804-6 | CFG.LOCK_CH (bit 16): the channel holds the **master interface** for the locked span; CFG.LOCK_B (bit 17): the channel asserts **HLOCK on the bus** for the span; LOCK_CH_L (13:12) / LOCK_B_L (15:14): span 00 = whole transfer, 01 = block, 1x = one burst; reset 0 | [V] | TRM-RKNanoD-1.0 p. 130 |
| F.020804-7 | CFG.MAX_ABRST (29:20): maximum AMBA burst length; 0 = no limit | [V] | TRM-RKNanoD-1.0 p. 130 |
| F.020804-8 | Bursts: MSIZE 1-256 items (table 8-1); AHB-Lite transfers are single beats or fixed bursts (≤ 16 beats) that software cannot stretch, unless a slave inserts wait states; the M3 asserts HMASTLOCK only for bit-band read-modify-write pairs, and no RAM on this chip is bit-band-mapped | [V] | TRM-RKNanoD-1.0 table 8-1 · ARM DDI 0337 bit-banding |
| F.020804-9 | **Hold time of one burst** = MSIZE × cost per item on that master: M2M within PD_LOGIC, MSIZE 4: 2-3 cycles/item → 8-12 cycles = 0.2 µs at 48 MHz, < 0.1 µs at 200 MHz; M2M crossing the bridge, MSIZE 16: ≈ 10.5 cycles/item at 48/48 MHz, ≈ 78 ns at 200/100 (62.5 ns core crossing × 1.25, A2.02.03) → 168 cycles = **3.5 µs** at 48 MHz, 16 × 78 ns ≈ **1.25 µs** at 200 MHz; I2S feed from HIGHRAM1 (crossing + APB write), MSIZE 16: 10 + 2n cycles → ≈ 14 × 16 = 224 cycles = 4.7 µs at 48 MHz, at 200 MHz with the ring in HIGHRAM1 (72.5 ns per crossing) and APB ÷8 (2 pclk = 80 ns per write): (72.5 + 80) ns × 16 = **2.44 µs**; VOP from SYSRAM0, MSIZE 16: ≈ 2-3 cycles per item only while the VOP FIFO has room; **a request-14 burst into a part-full VOP FIFO is paced by the panel-bus wait states**: H = 16 × 4 × t_B = 2.1 µs (timing 1/1/1, 200 MHz), 8.6 µs (1/1/1, 48 MHz), 36.7 µs (4/16/4, 48 MHz) (A2.21.03 D7) | [D] from [M] | REC:M3b · REC:T10 · A2.21.03 D7 |
| F.020804-10 | I2S1 TX FIFO 32 words (16 stereo frames), request when level ≤ TDL = 16 (stock and MUNIX), bursts of 8 (MSIZE 8): deadline D_FIFO = TDL / (2 f_s) = **41.7 µs at 192 kHz**, 83 µs at 96 kHz, 181 µs at 44.1 kHz, 10.4 µs at 768 kHz; TDL 24 gives 62.5 µs at 192 kHz (home C7.02.01 The FIFO deadline: the only hard deadline in the system) | [V] [D] | TRM-RKNanoD-1.0 13.1, 13.4 · munix@8e4d7b4 (code) |
| F.020804-11 | **Channel assignment (AP30):** ch 5 = I2S1 TX ring (priority 5, highest of six; equal priorities caused an underrun); ch 4 = spare / USB (if ever); ch 3 = card reads (SDMMC req 12) or NAND (req 13); ch 1-2 = storage second channel / memory copies; ch 0 = display (VOP req 14: bulk, latency-tolerant). MUNIX today: I2S on 5, **card reads on 1**, display on 0 (dmac.c comment) | [M] [V] | REC:M3b · munix@8e4d7b4 (code) |
| F.020804-12 | **Master choice today:** MUNIX templates put the memory side on AHB master 2 and the peripheral side on master 1 (display VOP, card, M2P default), LLIs fetched by master 1; the audio ring sets `swap_masters = 1`: **ring memory on master 1, I2S1 TXDR on master 2** (as stock), MSIZE code 2 = 8 items. Stock display: SMS master 2 (memory), DMS master 1 (VOP) | [V] | munix@8e4d7b4 (code) · stock-V1.7.8 |
| F.020804-13 | DMAC1 master time share, worst scenario W at 200 MHz (24-bit/192 kHz playback from a card, full-frame flushes, a 19.8 MB/s card burst): I2S 384 k × (72.5 + 80) ns = 5.9 % (F.020804-9); card 4.95 M × ≈ 20 ns ≈ 10 %; display during a flush 7.64 M × ≈ 15 ns ≈ 11 % → ≈ **27 % of one master**; at 48 MHz the I2S feed alone takes 11 % (14 cycles per word) | [D] | — |
| F.020804-14 | Bus share per RAM port: at most one port access per item per side; I2S 192 kHz stereo 32-bit = 384 k words/s = 0.8 % of a port at 48 MHz (0.4 % at 200 MHz, 2 cycles); card at 20 MB/s = 10 % (5 %); panel 296 × 240 × 16 bit at 60 fps = 4.4 % (2.1 %) | [V] [D] | REC:M3b |



## 3. Derivation
**D1. Worst wait of the I2S channel.** Claim: with ch 5 at the highest priority, no LOCK bits and every other
channel's MSIZE ≤ 16, the I2S channel waits for a master at most one burst of one other channel on that master.
Assumptions: per-burst re-arbitration with priority (F.020804-5 [S], consistent with M3b [M]); LOCK bits 0 (template); MSIZE ≤ 16 (template).
Proof sketch: when ch 5 requests, the master is either idle (wait 0) or in the middle of one burst of another channel, which cannot be
interrupted (AHB burst) but ends within MSIZE items; at the boundary ch 5 wins (highest priority). ∎
Bound = max(other channels' bursts on the ring's master, the VOP-paced burst if the VOP's peripheral side shares that master).
Without the VOP on master 1: 3.5 µs (bridge M2M, MSIZE 16) or 4.7 µs (I2S-like APB traffic from HIGHRAM at MSIZE 16) at 48 MHz, ≤ 2.44 µs
at 200 MHz. **With the VOP on master 1 (the placement of D4):** 8.6 µs at 1/1/1 and 48 MHz, 36.7 µs at 4/16/4 and 48 MHz, 2.1 µs at 1/1/1 and
200 MHz. Margins against D_FIFO = 41.7 µs at 192 kHz (TDL 16): 1/1/1 at 48 MHz **4.8×**; 4/16/4 at 48 MHz **1.14×**; at 768 kHz (10.4 µs):
1/1/1 at 48 MHz **1.2×**, 4/16/4 fails. With the sustained limit of every burst (each burst within MSIZE/(2·fs) = 20.8 µs at 192 kHz, C7.02.01
"every burst late") the 4/16/4 case fails outright. So the bound holds only under a stated precondition: the VOP burst limit
b·w·t_B ≤ t_m/4 (A2.21.03), or the VOP's peripheral side off master 1. At T-144 core A 144 MHz the 1/1/1 VOP burst is ≈ 2.9 µs (14×); at core A
48 MHz as above. The comparison is with the time from the request (FIFO at TDL = 16 words), 41.7 µs, not with the 83 µs a full 32-word FIFO
lasts.
What would break it: per-block arbitration (then a block, not a burst, is the hold unit: see D3), a LOCK bit, MSIZE > 16, a stalled
slave holding the master (E.020801-14).

**D2. LOCK is incompatible with audio.** With LOCK_CH over a whole 4,080-item block at ~3 cycles/item the master is held 4,080 × 3 /
48 MHz ≈ **255 µs** > 41.7 µs (and > 83 µs): an underrun. LOCK_B additionally asserts HLOCK on the bus, which may stall other bus masters
(both cores' accesses to the same slave) for the span [V p. 130; D]. So LOCK bits stay 0 everywhere. ∎

**D3. If arbitration is per block.** M3b R1 (a 225 µs copy starving ch 5 at equal priority) is consistent with both granularities at
equal priority (ties go to the lower channel). If the DW arbiter re-arbitrates only at block ends even with distinct priorities, an M2M
block must itself last < D_FIFO: 41.7 / 225 × 4,096 = **759 B** per block at 192 kHz with the measured ~225 µs / 4 KiB [D] (a 1 KiB block takes
56 µs > 41.7 µs); ≤ 512 B at TDL 16 for a single late burst; with the sustained limit (≈ 20.8 µs per burst) ≈ **256-370 B** (C7.02.02). T.08.004-W decides; the cap costs nothing until then.

**D4. Hold is per master interface, not per side [D].** The DW arbiter grants a *master interface*; a burst on master 1 holds
master 1 whichever side (source or destination) of its channel uses it. The ideal is "the I2S channel's memory side on a master no bulk
channel uses". Today the audio ring reads memory on **master 1** while the display writes the VOP and the card channel reads the MSHC FIFO
on **master 1** (F.020804-12): bulk channels' *peripheral* sides share master 1 with the audio memory side. So the intended isolation is
not complete: the I2S memory read can wait one VOP write burst (16 words paced by the VOP's wait states: 8.6 µs at 1/1/1 and 48 MHz, 36.7 µs at
4/16/4, F.020804-9) or one MSHC burst. D1's bound already counts this burst, so it holds under D1's precondition (the VOP burst limit of
A2.21.03, or the VOP's side off master 1); full isolation would put *both* sides of every
bulk channel on master 2 and only the audio channel on master 1, at the price of the measured 25-28 % M2M gain of splitting masters
(O.020801-1). Working position: keep today's split (the bound holds under D1's precondition), revisit if T.08.004-W shows per-block arbitration.

**D5. Equal priorities are a failure, not a fairness choice.** With ties to the lower channel number, any channel below 5 with equal
priority wins every tie against ch 5; a bulk channel then holds the master burst after burst: the R1 underrun. Distinct priorities with
I2S highest are therefore a correctness rule (reset values give exactly that if the reset value is the channel number: T.02.251-W). ∎

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020804-1 | CH_PRIOR must lie in 0 … channels − 1 (DMAC1 ≤ 5, DMAC2 ≤ 1; "erroneous behaviour" outside) and its reset value is disputed (channel number by the text, 0 by the summary): equal priorities let a copy starve the I2S channel (measured click, M3b R1) | D1, D5; F.020804-1..3 | 6 masked CFG writes at init [D] | underrun clicks (measured); "erroneous behaviour" out of range | SETTLED (forced by F.020804-1, measured M3b) | C1.01.06 DMAC1 service (templates); B3.02.05 |
| R.020804-2 | LOCK_CH over a 4,080-item block holds the master ≈ 255 µs (> 41.7 µs D_FIFO) and LOCK_B stalls other masters on the slave | D2 | 0 (template bits) [D] | ~255 µs hold → underrun; core stalls | SETTLED (forced by F.020804-1..-14, D1-D5) | C1.01.06 |
| R.020804-3 | A burst cannot be interrupted: MSIZE bounds the hold of one burst (16 items ≤ 3.5-4.7 µs at 48 MHz on the bridge); larger codes break the D1 bound | D1; F.020804-7 | 0; MSIZE 16 costs ≈ 4× more arbitration rounds than 64 for bulk copies [D] | unbounded hold, broken D1 bound | SETTLED (forced by F.020804-1..-14, D1-D5) | C1.01.06 |
| R.020804-4 | Arbitration is per master interface, not per side (D4): a bulk channel whose memory side shares the I2S channel's master adds its burst (and a VOP-paced burst) to the I2S wait | D4; O.020801-1 | 0 (per-channel fields); split masters gain ≈ 25 % on copies [D] | longer I2S waits; slower copies | WORKING (VOP master placement: C7.02.02) | C7.02.02 DMAC1 priority and hold (master assignment) |
| R.020804-5 | If the arbiter re-arbitrates only at block ends, an M2M block longer than D_FIFO (> 759 B at 192 kHz) underruns the I2S FIFO | D3 | copies split into ≤ 759 B blocks while audio plays (≈ 5 extra LLIs per 4 KiB) until T.08.004-W [D] | an underrun if arbitration is per block | WORKING (until T.08.004-W) | C7.02.02; C1.01.06 |
| R.020804-6 | A master held longer than D_FIFO on the ring's port or the I2S path (a gated or unpowered target, a locked transfer, a stalled slave) underruns the I2S FIFO or stalls until the watchdog | F.020804-8 | 0 [D] | underrun, or a stall that only the watchdog ends | SETTLED (forced by F.020804-1..-14, D1-D5) | C7.02.01 FIFO deadline |
| R.020804-7 | Priority is the only preemption the DMAC has: a requester-chosen priority at or above the I2S channel causes priority inversion | D5 | 0 [D] | priority inversion: clicks | SETTLED (forced by F.020804-1..-14, D1-D5) | C1.01.06 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020804-1 | Equal channel priorities | ties to the lower channel; a long M2M copy starves ch 5 → R.020804-1 | T.08.004-W |
| E.020804-2 | CH_PRIOR outside 0 … n − 1 | "erroneous behaviour" (undefined arbitration) → never | — |
| E.020804-3 | A bulk channel's slave stalls (gated bank, PD_HIGH off) mid-burst | the master is held indefinitely: every channel on that master stops, I2S included if it shares the master → guard accesses; I2S memory side on its own master limits the damage | — |
| E.020804-4 | Two bulk channels on two masters copying into the ring's RAM | could take the whole port under fixed-priority port arbitration (home [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)) → never schedule two bulk copies into a RAM that holds a deadline consumer | T.02.100-W |
| E.020804-5 | 768 kHz or DSD-over-PCM rates | D_FIFO 10.4 µs at TDL 16: margin 2.2× at 48 MHz without a VOP burst on the ring's master (10.4 / 4.7 µs), 1.2× with it at 1/1/1; the 4/16/4 timing fails (D1) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020804-1 | MSIZE 16 for display/storage and M2M | fewer arbitration rounds; SYSRAM0 → SYSRAM0 3.1 → ≈ 2.3 cycles/word (−26 %) | a burst holds port/master 4× longer: core share under fixed-priority port arbitration ≥ 35 % → ≥ 13 % during the copy; I2S wait stays inside D_FIFO under D1's precondition | medium [D] | T.02.107-W | pending in C7.02.02 (hold vs arbitration) |
| O.020804-2 | I2S TDL 24 instead of 16 | D_FIFO 41.7 → 62.5 µs at 192 kHz (+50 % slack) at no cost | none | high [D] | T.08.005-W (home C7.02.01 The FIFO deadline: the only hard deadline in the system) | pending in C7.02.01 (TDL 24: D_FIFO 62.5 µs at 192 kHz) |
| O.020804-3 | Full master isolation (D4): both sides of every bulk channel on master 2 | I2S never waits for a foreign burst on master 1 | loses the 25-28 % split-master M2M gain for copies; the display's VOP side moves to master 2 | low (not needed while D1 holds) | T.08.004-W | pending in C7.02.02 (isolation vs the split-master copy gain) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020804-1 | audio continuity; core progress | a stray CFG write sets LOCK_CH / LOCK_B with span 00 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): the channel holds its master or the bus for a whole transfer | underrun counter | abort the channel | R.020804-2; CFG kernel-only; idle audit of channel CFGs |
| C.020804-2 | audio | CH_PRIOR of ch 5 lowered or all equal (CFG writes are legal while running) **app from storage: not reachable · native app built into the image: MUNIX, not fixed** | underrun; per-block read-back of ch 5's CFG.CH_PRIOR (home C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block) | rewrite CFG (legal while running) | R.020804-1 |

## 8. Protection and security
CFG is writable while a channel runs (TRM 8.4.1 does not list it), so a stray or hostile CFG store changes priority or sets LOCK at once:
the cheapest audible denial of service on the chip **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** (clicks, or a stalled core with LOCK_B) [V, D]. Defences: CFG kernel-only (DMA service),
templates with LOCK = 0 and fixed priorities, per-block read-back of the audio channel's CFG (C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block), requesters never choose priority
(R.020804-7). Detection is detection: a LOCK set between two checks can still cost one underrun.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| CH_PRIOR reset values: read CFG of channels 0-5 right after `sysdma_srst` | T.02.251-W | bits 7:5 = 0, 1, 2, 3, 4, 5 | all 0: the summary is right; the code's "reset priority" comment is wrong and M3b R2 needs another explanation | whether R.020804-1's explicit write is a fix or only hygiene |
| Arbitration granularity (per burst or per block) | T.08.004-W (C7.02.02 DMAC1 priority, hold times and master choice for the audio channel) | underruns start when one block lasts > D_FIFO: per block | no underrun at any size: per burst | D3, R.020804-5 |
| Port arbitration between a core and DMA | T.02.100-W ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)) | | | E.020804-4 |
| DMA cost vs MSIZE and master pair | T.02.107-W ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)) | MSIZE 16 ≈ 2.3 cycles/word | ≥ 3 | O.020804-1; which bus each master sits on |



## 10. Cross-links
- Up: [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) (CFG fields), [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) (port arbitration and contention), [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md) (bandwidth per port), [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md) (I2S FIFO thresholds).
- Down: C7.02.02 DMAC1 priority, hold times and master choice for the audio channel (audio priority and hold rules), C7.02.01 The FIFO deadline: the only hard deadline in the system (FIFO deadline), C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4 (display DMA vs audio), C2.05.02 DMA interference on code, data and stack ports (DMA interference).
- Sideways: [A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) (LLI fetch at a block end), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (templates), R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it (C-3).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3b, munix@8e4d7b4.
