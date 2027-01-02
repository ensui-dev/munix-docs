# A2.21.03 VOP write queue, drain and DMA target

> A2.21.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How do stores reach the panel through the VOP's queue, how does the kernel know the queue is empty, and what does the display DMA
(request 14) do to the rest of the chip? CMD, DATA and CON stores form **one in-order queue** drained at the bus rate; only two things break
it — a VOP register **read** while the queue is not empty (corrupts the transfer) and a **CON write** with bursts queued (cuts them). The
busy bit never reads 1 and the raw FIFO-empty bit rises early, so "empty" is known only **by time**: t_drain ≤ depth × bytes per entry ×
t_B, counted from the last entry. The FIFO depth is undocumented: ≥ 34 entries measured, 64 words assumed. A store to a full FIFO is held in
the core's write buffer, which inflates every interrupt's latency by up to one entry's bus time (18.75 µs worst); only single `STR`/`STRH`
may target the data register. DMAC1 writes `VOP_MCU_DATA` on request 14 through the same master as the audio channel's peripheral side, so a
VOP-paced burst can hold that master for up to 16 × 4 × t_B (2.1 µs at 1/1/1 / 200 MHz, 36.7 µs at 4/16/4 / 48 MHz): the display burst size
is bounded by the audio FIFO's slack. Status: queue behaviour SETTLED by device records; depth, request semantics and held-store interrupts
are open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022103-1 | Stores to CMD, DATA and CON stay in order with the FIFO (back-to-back windows are safe without a drain) | [M REC:M4 R4, REC:T10 Q18] | REC:M4; REC:T10 |
| F.022103-2 | A VOP **register read** right after a command store with the FIFO not empty corrupted the transfer; reads after data stores did not | [M REC:M4 R3/R4] | REC:M4 |
| F.022103-3 | A **CON write** while the FIFO is busy drops queued bursts; a single queued byte behind a CON write right after a RAMWR on the bus went out unharmed; a deeper queue may still be cut [U] | [M REC:M4 R5, REC:T10 Q18] + [U] | REC:M4; REC:T10 |
| F.022103-4 | `VOP_MCU_STATUS` (0x24, reset 0): 24:16 current line, 12:4 current row, 0 `sw_mcu_working`; **the busy bit never reads 1** during CPU writes; the line field keeps moving while the FIFO drains | [V TRM] + [M REC:M4 R3/R4] | RK-TRM-1.0 ch15.4; REC:M4 |
| F.022103-5 | Interrupt registers: `INT_EN` (0x18: 2 fifo_full, 1 fifo_empty, 0 frame_done), `INT_CLEAR` (0x1C, write 1), `INT_STATUS` (0x20: 5:3 raw, 2:0 masked); line 39, level, core A. Never used by stock or MUNIX | [V TRM] + [M REC:M3b] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch15.4.2; REC:M3b |
| F.022103-6 | Raw INT bits read 0x38 (all three set) and stay set when never cleared; the raw FIFO-empty bit rose **1 µs into a 44 µs drain**: fifo_empty is not a "last byte on the bus" signal | [M REC:M4 R3, R4] | REC:M4 |
| F.022103-7 | TRM notes 15.6.1: (1) registers may be configured again only when `sw_mcu_working` = 0; (2) no data/command read and no command write until the VOP is idle | [V TRM] | RK-TRM-1.0 ch15.6.1 |
| F.022103-8 | `VOP_MCU_FIFO_WATERMARK` (0x10, reset 0): 12:8 almost-empty level (≤ 16 recommended), 4:0 almost-full level (≤ 16; < 2 acts as 2); never written by stock or MUNIX | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch15.4 |
| F.022103-9 | FIFO depth not documented; four-phase drain after the last CPU store ≈ 44 µs at 2/8/2, 48 MHz; two-phase settle ≈ 4 µs; unit of the FIFO (words / entries / bytes) unknown; MUNIX assumes 64 32-bit words | [M REC:M4 R4] + [U] + [V munix@8e4d7b4] | REC:M4; MUNIX@8e4d7b4 soc/rknanod/vop/vop.c |
| F.022103-10 | MUNIX's drain today: STATUS stable 2 µs **and** a bound of a full FIFO at the current timing, counted from the last FIFO entry when known; the bound divides by a fixed 48 MHz (not the running hclk) and omits the 3.5-hclk term; an aborted DMA gets the full-bound drain | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/vop/vop.c, services/display/disp.c |
| F.022103-11 | DMA request 14 (`vop`) on DMAC1, high level; DMAC1 writes `VOP_MCU_DATA` with destination hardware handshake | [V TRM] | RK-TRM-1.0 table 2-2 |
| F.022103-12 | Stock display DMA: 32-bit items, bursts of 16 on both sides, source master 2, destination master 1, CTL low 0x0210D925, CFG low 0x800, CFG high 0x7007 (DEST_PER = 14). MUNIX: memory on master 2, peripheral and LLIs on master 1, msize 3 (16 items), 32-bit items, FIFO mode, flow-control mode, request 14, channel 0 (the lowest priority) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c, services/display/disp.c, products/ap30-player/main.c |
| F.022103-13 | What raises and drops request 14 (FIFO level against the watermark; reset 0 → almost-full acts as 2) is not described | [U] | RK-TRM-1.0 ch15 (absent) |
| F.022103-14 | Stock's DMA blit: window, CON four-phase, DMA1 of w·h/2 words to DATA, WFI until the done flag; its strip flush: rows 0-189, 1 ms, rows 190-239; stock picks the lowest free DMAC1 channel and sleeps forever without one | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022103-15 | Bus cost of a store to `VOP_MCU_DATA`: device not measured alone [U]; the emulator models 15.5 cycles at 48 MHz, 55 at 200 MHz | [E emulator] + [U] | — |
| F.022103-16 | 0x60070000 lies in the Armv7-M default-map region 0x60000000-0x7FFFFFFF, attribute Normal WBWA, not in the Device region 0x40000000-0x5FFFFFFF | [V Arm] | ARM-v7M-ARM table B3-1 p. B3-592 |
| F.022103-17 | The Cortex-M3 has no cache, issues data accesses in order and holds at most one buffered store; a stalled store sits in the write buffer and the next bus access of the core stalls until it drains | [V Arm] | ARM-M3-TRM-r2p0 (DDI 0337H) § 3.5 p. 3-14 |
| F.022103-18 | An LDM/STM is restarted rather than continued if it is inside an IT block or faults; the architecture lets an abandoned multi-access instruction repeat accesses to Normal memory on return ("one or more of the memory locations might be accessed multiple times") | [V Arm] | ARM-M3-TRM-r2p0 § 5; ARM-v7M-ARM § A3.5 |
| F.022103-19 | DMAC1: DesignWare AHB DMAC, 6 channels, two AHB masters; block ≤ 4,095 items (12-bit count), longer by LLIs (5 words used per item); channel priority reset value = channel number, higher number wins; source and destination sides arbitrate separately; equal priorities cost an audio underrun, reset priorities none; audio on channel 5 (highest of 0-5), its peripheral side on master 1 like the VOP's | [V TRM] + [S public IP guide] + [M REC:M3b R1/R2] | RK-TRM-1.0 ch8, table 8-5; REC:M3b; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) |
| F.022103-20 | I2S1 TX FIFO 32 × 32 bit; DMA request at level ≤ 16 with today's threshold (DMACR 0x110) | [V TRM] + [V munix@8e4d7b4] | RK-TRM-1.0 ch13.1; [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| F.022103-21 | Flush times: full frame 4.65 ms (1/1/1) / 5.37 ms (1/2/1) at 200 MHz, 19.3 ms at 48 MHz; dirty rectangles 3.8 ms typical; display service vs direct drawing 57-75 % more free CPU at 60 fps (emulator 65 %); audio clean during display flushes | [M REC:M4D, REC:T13 R1/R2, REC:M3b] + [E] | REC:M4D; REC:T13; REC:M3b |
| F.022103-22 | Frame buffer in SYSRAM0, 142,080 B; LLI table 40 × 20 B = 800 B; LLIs fetched through master 1, five reads per block | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/display/disp.c, products/ap30-player/main.c |
| F.022103-23 | Core B's DMAC2 cannot reach the VOP usefully (other bus domain) | [D from the bus map] | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) |
| F.022103-24 | An earlier display service wrote through a null frame buffer (**app from storage: MUNIX, fixed in main (3c07e84; M-114) · native app built into the image: MUNIX, partly fixed**) | [V munix history] | — |

## 3. Derivation
**D1. Ordering model and correctness** [D]. The VOP behaves as one in-order queue fed by CMD, DATA and CON stores and drained by the T-CON
at the bus rate (F.022103-1). The region is Normal memory (F.022103-16), so the architecture alone would allow reordering; this core has no
cache, issues in order and holds one buffered store (F.022103-17), so program order is kept. A DMB before a store that must follow another
(the last pixel before a CON write timed from it) costs ~1-3 cycles and documents the dependency for any other core or compiler. The only
operations that reorder, drop or re-split entries are a read with the queue busy (F.022103-2; hypothesis [U]: the read path shares the T-CON
or the bidirectional data pins and turns the bus around mid-transfer) and a CON write with bursts queued (F.022103-3; hypothesis [U]: entries
already split continue, the rest are reinterpreted or dropped — the constraint does not depend on which). Excluding both, the panel receives
exactly the program-order byte sequence with the split mode in force when each entry was enqueued. ∎

**D2. The drain bound** [D]. Because the busy bit never reads 1 and raw FIFO-empty is early (F.022103-4, F.022103-6), empty is known only by
time: t_drain ≤ N_fifo × b_entry × t_B, N_fifo = depth in entries, b_entry = bytes per entry (1 byte mode, 2 two-phase, 4 four-phase), t_B
from [A2.21.02 VOP timing register](02-timing-registers.md). Count from the last FIFO entry (the CPU's last store, or the DMA completion interrupt). With N = 64 four-phase entries (256 B):
8.3 µs at 1/1/1 / 200 MHz, 9.6 µs at 1/2/1 / 200 MHz (today's setting), 13.3 µs at 1/2/1 / 144 MHz, 18.7 µs at 2/3/2 / 144 MHz, 26.7 µs at
1/2/1 / 72 MHz, 34.7 µs at 1/1/1 / 48 MHz. Today's bound is 64 × 4 × S / 48 + 10 µs with S = fields summed and no 3.5 term: at today's 1/2/1
31.3 µs at every clock — 3.3× too long at 200 MHz (vs 9.6 µs) and **shorter** than a 64-entry drain at 48 MHz (40 µs at 1/2/1); still long
enough if the FIFO holds ≤ 50 entries at 48 MHz, and the measured lower bound is 34: right by margin, not by derivation.

**D3. FIFO depth from measurements** [D; readings differ, FC-45]: four-phase settle 44 µs at 2/8/2, 48 MHz; per entry 4 × (12 + 3.5) / 48 MHz =
1.29 µs → **≥ 34 entries** were queued (the CPU was faster than the bus, so the FIFO was full "or nearly": a lower bound). The other reading
(44 µs / (15.5 × 20.8 ns) ≈ 136 B ≈ 34 words, "suggesting 32 entries", so the bound "can halve") is inconsistent with its own number (34 >
32). Two-phase settle 4 µs (≈ 6 entries of 0.65 µs) does not fit a single depth in entries: the FIFO unit is unknown. Position: keep the
64-entry bound (safe under both readings: it over-waits if the depth is 32-34) until T.09.010-W measures it.

**D4. Held stores and interrupt latency** [D]. A store to a full FIFO waits (AHB wait states; data always arrived, so the slave stalls, it
does not drop). It sits in the one-entry write buffer; exception entry stacks eight words through the same load/store unit, so while the core
streams into a full FIFO every interrupt's entry latency grows by up to one entry's bus time: ΔL ≤ w × t_B (w = bytes per entry). Four-phase
at 1/2/1 / 200 MHz: 150 ns = 30 cycles; 2/6/2 / 200 MHz: 270 ns; 2/3/2 / 144 MHz: 292 ns = 42 cycles; 1/2/1 / 72 MHz: 417 ns; 4/16/4 / 48 MHz:
4 × 27.5 × 20.8 ns = 2.3 µs; worst 15/63/31 at 24 MHz: 4 × 112.5 / 24 MHz = **18.75 µs**. Whether the core can take an interrupt at all while
its store is held on the System bus is not established for this integration [U] (T.A2.641-W); if not, these figures add to the worst-case
latency. Consequence for the interrupt-latency bound: the longest non-abandonable transfer core A may issue is the maximum over its access
classes — an APB access (≈ 2 pclk), a HIGHRAM load, and this held VOP store; a "≤ 0.25 µs hardware latency" holds only if core A never
streams to the VOP by CPU in preemptible code ([A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) holds the bound). CPU pixel streaming also keeps the core 100 %
busy (5.7 ms per frame at 200 MHz). Limiting CPU stores to ≤ 1/2/1 bounds the stall at 4 × 7.5 / 24 MHz = 1.25 µs even at 24 MHz.

**D5. Repeated stores** [D from F.022103-18]: a restarted STM / STRD / memcpy into `VOP_MCU_DATA` repeats stores, and into a FIFO register
every repeat is an extra pixel: a byte slip for the rest of the rectangle. Single `STR`/`STRH` cannot be half-done.

**D6. DMA share of the bus** [D; metrics named each time]. Full frame by DMA = 35,520 words read from SRAM + 35,520 AHB writes to the VOP. At
60 frames/s that is 2.13 M words/s: **share of one SRAM port's access slots** 4.4 % at 48 MHz, 1.5 % at 144 MHz, 1.1 % at 200 MHz (port clock
= core A's clock). In steady state the DMA moves only what the VOP drains (R_vop = 1/t_B): AHB beats/s with 32-bit items = 0.5 per byte:
15.4 M at 1/1/1 / 200 MHz, 13.3 M at 1/2/1 / 200 MHz, 7.4 M at 2/6/2 / 200 MHz, 6.9 M at 2/3/2 / 144 MHz, 4.65 M scan-matched, 4.8 M at
1/2/1 / 72 MHz, 3.7 M at 1/1/1 / 48 MHz. As **share of the master's cycles while the display streams** (1-2 cycles per beat [U VOP wait
states]): 7.7-15 % at 1/1/1 / 200 MHz (outside the panel datasheet), 3.7-7.4 % at 2/6/2 / 200 MHz, 4.8-9.6 % at 2/3/2 / 144 MHz, 6.7-13 % at
1/2/1 / 72 MHz, 7.7-15 % at 1/1/1 / 48 MHz. With audio (192 kHz × 2 × 4 B = 1.54 MB/s = 0.77 M beats/s) and storage (~19.7 MB/s peak = 9.9 M
beats/s) the sum is ~26 M beats/s = 13-26 % of 200 MHz, 18-36 % of 144 MHz: **bandwidth is not the constraint; the latency of single requests
is**. The display channel is busy T_frame / P = 4.65 / 16.68 = **28 %** of the time at 200 MHz / 1/1/1, 62 % at 2/3/2 / 144 MHz, and 15.0-15.3 / 16.68 ≈ 90 %
with matched-speed timing; one channel of six; 16-bit items (two-phase command lists) double the beats.

**D7. Burst hold against audio: the worst wait of the I2S channel** [D]. The display's peripheral side (the VOP) and the audio channel's
peripheral side (I2S1) share master 1 (F.022103-12, F.022103-19). With channel 5 (audio) above the display channel, the display holds master 1
against a pending audio request for at most one burst (the DMAC arbitrates at burst boundaries, LOCK unset [S]). Two cases:
- the VOP never stalls a beat: H = 16-32 cycles = 0.08-0.16 µs at 200 MHz, 0.11-0.22 µs at 144 MHz, 0.33-0.67 µs at 48 MHz;
- request 14 starts a 16-word burst with fewer free entries (F.022103-13): the burst is paced by wait states, **H = 16 × 4 × t_B**:

| point | timing | t_B | H | margin vs t_m = 41.7 µs (192 kHz, TDL 16) | vs 10.4 µs (768 kHz, beyond the TRM's 192 kHz) |
|---|---|---|---|---|---|
| 200 MHz | 1/1/1 | 32.5 ns | 2.1 µs | 20× | 5.0× |
| 200 MHz | 1/2/1 (today) | 37.5 ns | 2.4 µs | 17× | 4.3× |
| 200 MHz | 2/6/2 | 67.5 ns | 4.3 µs | 9.7× | 2.4× |
| 144 MHz | 2/3/2 | 72.9 ns | 4.7 µs | 8.9× | 2.2× |
| 200 MHz | ~4/10/4 scan-matched | 107.5 ns | 6.9 µs | 6.0× | 1.5× |
| 72 MHz | 1/2/1 | 104 ns | 6.7 µs | 6.2× | 1.6× |
| 48 MHz | 1/1/1 | 135 ns | 8.6 µs | 4.8× | 1.2× |
| 36 MHz | 1/1/1 | 181 ns | 11.6 µs | 3.6× | 0.90×: fails (b = 4 there) |
| 48 MHz | 4/16/4 | 573 ns | **36.7 µs** | 1.14× | fails |

The I2S1 FIFO slack t_m is measured from the request point: with the threshold at 16 words, 16 / (2 × 192,000) = **41.7 µs** (a TDL-16 choice;
62.5 µs with TDL 24; the whole 32-entry FIFO is 83 µs) ([A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md)). The worst wait of the I2S channel is therefore **max(the longest
non-VOP burst on master 1, the VOP-paced burst)**, not the "≈ 1 µs per display item" of a non-stalling slave; the VOP-paced case dominates
at every point in the table. Precondition that makes the bound safe: **b × w × t_B ≤ t_m / 4** (b = burst items, w = 4 bytes): b = 16 is
allowed at t_B ≤ 163 ns for 192 kHz (every in-spec setting above 36 MHz), else b = 4; for 768 kHz (beyond the TRM) b = 16 only at t_B ≤ 41 ns.
The I2S channel's own refill also counts against t_m: 16 single transfers of (HIGHRAM1 load 72.5 ns + APB store ≈ 80 ns at pclk 25) = 2.44 µs
at today's point ([A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md)). Plausibly the watermark reset 0 means "request when empty" (32-64 free entries ≥ 16):
then no burst stalls [D, U] (T.09.005-W decides). The alternative that removes the case: put the display's peripheral side on master 2.

**D8. Level interrupt storm** [D from F.022103-5]: enabling `fifo_empty` with an empty FIFO and NVIC 39 on gives an interrupt storm at line
39's priority: everything below it starves.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022103-1 | A VOP register read with the queue busy corrupts the transfer: no VOP register reads while drawing; `VOP_MCU_CMD` / `VOP_MCU_DATA` never read; STATUS read only inside the drain, never within one command cycle after a CMD store, and not from fault handlers unless the queue is known empty | D1, F.022103-2 | 0 · 0 · 0 · 0 | corrupted transfer in flight | SETTLED (forced by F.022103-2, F.022103-7) | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022103-2 | Empty is known only by time and a CON write cuts queued bursts: a CON or TIMING write, a CRU gate / reset of the VOP and SLPIN only after a provable drain — elapsed time since the last entry ≥ N_fifo × b_entry × t_B(now) + margin, plus STATUS stable 2 µs as confirmation; after a DMA abort the full bound | D2, F.022103-3, F.022103-7 | 0 · ~60 B · one drain (8-35 µs) per such write · 0 | lost or re-split bursts; mid-frame timing change | SETTLED (forced by F.022103-3, -4, -6) | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022103-3 | The byte time scales with hclk and carries 3.5 sequencer cycles: the drain bound must use the running hclk and the 3.5-hclk term; N_fifo = 64 until T.09.010-W | D2, D3 | 0 · ~8 B · one multiply per drain · 0 | at 48 MHz a bound shorter than a full drain; at 200 MHz ~22 µs wasted per drain | WORKING | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022103-4 | A restarted multi-store repeats accesses into a FIFO register: from the CPU only single `STR`/`STRH` to VOP registers through `volatile` accessors; never `memcpy`, `STM` or `STRD` to `VOP_MCU_DATA`/`CMD`; a DMB before a store whose timing depends on an earlier one | D1, D5 | 0 · 0 · ~1-3 cycles per DMB · 0 | byte slip for the rest of a rectangle | SETTLED (forced by F.022103-18) | C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only |
| R.022103-5 | The FIFO has one input: the DMA owns `VOP_MCU_DATA` from the window command to the drain; no CPU pixel stores interleave with a running display DMA | D1 | 0 · 0 · 0 · 0 | bytes interleave and corrupt both streams | SETTLED (forced by D1) | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022103-6 | A held store adds up to w × t_B to every interrupt (D4): no CPU pixel stores with timing above 1/2/1 at any clock; bulk pixels (runs > ~64 px) by DMA | D4 | 0 · 0 · 0 · 0 | interrupt latency inflated by up to 18.75 µs per held store | WORKING | C3.02.03 Event-to-thread latency: ~1-2.5 µs plus masking; faster needs run in handlers, C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only |
| R.022103-7 | The VOP's interrupt is a level from sticky raw bits (D8): `INT_EN` stays 0 unless the display service owns a handler and NVIC 39; `INT_CLEAR` written 1 before enabling; `INT_EN` read back (queue empty) in the service's sanity check | D8, F.022103-5 | 0 · ~12 B · 1 load at init · 0 | level-interrupt storm | WORKING | C10.05.05 Interrupt storms: the breaker |
| R.022103-8 | What a store or DMA beat to a gated VOP (an AHB slave) does is unmeasured: it may stall DMAC1's master (blocking audio on the same master), as clock-gated AHB targets on core B's side did; the VOP's clock gate / reset change only after its DMA channel is idle and the drain is done | § 7 C.022103-4 | 0 · 0 · a wait ≤ 20 ms (one flush) + drain · 0 | audio underrun and a watchdog reset if it stalls | WORKING | C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last |
| R.022103-9 | The VOP-paced burst holds the master the audio channel's peripheral side uses (D7): the display uses a fixed DMAC1 channel below audio's channel 5, never channel 5, and its burst size obeys b × w × t_B ≤ t_m / 4 | D7, F.022103-19 | 0 · 0 · 4× more bursts when b = 4 · 0 | audio underrun; stock's sleep-forever without a channel | WORKING | C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4, C7.02.02 DMAC1 priority, hold times and master choice for the audio channel |
| R.022103-10 | The DMA reads wherever its LLIs point: LLIs are built by the display service from clipped rectangles inside the frame buffer and live in kernel memory; no caller supplies a source, count or LLI pointer; the frame buffer is owned by the service for a flush's lifetime and kept out of the bank the drawing code runs from | F.022103-22, F.022103-24 | 800 B LLIs · ~200 B [E] · building 1 LLI per row · 0 | DMA reads beyond the buffer (memory shown on screen); freed buffers shown (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING | C8.01.08 LLI containment: descriptors from clipped rectangles, no caller-supplied DMA source, C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022103-1 | Mode change with pixels queued | drain first (R.022103-2) | — |
| E.022103-2 | Display DMA channel aborted (timeout) | the last entry time unknown: full-bound drain | — |
| E.022103-3 | No free DMAC1 channel | a reserved display channel, or a CPU fallback | — |
| E.022103-4 | Frame buffer freed by an app while a flush runs | DMA reads freed memory → garbage pixels (not a fault); the service owns the buffer | — |
| E.022103-5 | Interrupts from the VOP enabled by a bug | storm; INT_EN read-back | — |
| E.022103-6 | Reading VOP CMD/DATA from debug code | corrupted transfer; forbidden | — |
| E.022103-7 | Long CPU-store bursts at slow timing with interrupts that matter | R.022103-6 | T.A2.641-W |
| E.022103-8 | `hclk_vop` gated while the FIFO holds data (screen-off racing a flush) | the queue freezes and resumes after ungating, or the entries are lost, or the next access stalls [U]; wait for the flush before gating | — |
| E.022103-9 | CPU single-pixel writes interleaved with a running DMA to DATA | R.022103-5 | — |
| E.022103-10 | A restarted multi-store into DATA | R.022103-4 | — |
| E.022103-11 | Screen-off while a chain runs | wait for completion (≤ 20 ms at the slowest timing) before SLPIN and gating | — |
| E.022103-12 | A flush larger than the LLI table | batches of 40 rows with one window; the panel's write pointer continues | — |
| E.022103-13 | Flush requested during a clock change | the clock owner waits for the display; the display task re-reads the timing afterwards | — |
| E.022103-14 | Core B wants to draw | not possible usefully (F.022103-23): the display stays a core-A function | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022103-1 | Drain bound from the running hclk with the 3.5-hclk term | ~22 µs less per drain at 200 MHz (31 → 9.6 µs at 1/2/1); several drains per UI frame | 0 · ~8 B · one multiply per drain · less active time | high | — | open: C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| O.022103-2 | Halve the bound once the depth is measured | a further ~50 % if the depth is 32 | 0 · 0 · 0 · 0 | — | T.09.010-W | deferred (test) |
| O.022103-3 | `frame_done` as the drain signal ([A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md)) | no timed drains, exact | 0 · ~100 B [E] · LCD_SIZE per window + START + an IRQ 39 handler · 0 | low | T.A2.643-W | deferred (test): C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| O.022103-4 | DMA instead of CPU stores for any run > ~64 px | CPU free (100 % at 48 MHz); no latency inflation | 800 B LLIs · ~300 B · a completion interrupt per batch · less active time | high | — | adopted and built |
| O.022103-5 | One window and one mode change per rectangle, one drain per flush | each avoided drain saves ~8-35 µs plus a task switch | 0 · 0 · 0 · 0 | high | — | adopted and built |
| O.022103-6 | Full native rows when a rectangle is tall (> 4/5 of the height): one plain block chain | fewer LLIs, fewer beats on master 1 | 0 · 0 · a few unchanged pixels sent · 0 | high | — | adopted and built |
| O.022103-7 | One chain for all rectangles of a flush | one interrupt per flush instead of one per 40 rows | needs single-mode command lists ([A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) O.022101-3) | low | T.09.004-W | deferred (test): C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only |
| O.022103-8 | Auto-reload / circular chain for a fixed animated region | no CPU per frame for the transfer | rarely useful: the pixels still change in RAM | low | — | rejected (little use) |
| O.022103-9 | Two DMA channels for the display | none: the VOP is a single serial sink | — | high | — | rejected (no gain) |
| O.A22103-1 | Put the display's peripheral side on master 2 (away from the audio channel's peripheral side) | removes the VOP-paced hold from the I2S channel's worst wait (D7) | 0 · 1 constant · 0 · 0; the memory side then shares master 2 with audio's ring reads [U effect] | medium | T.09.005-W | open: C7.02.02 DMAC1 priority, hold times and master choice for the audio channel |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022103-1 | pixels / windows in GRAM | CON change with queued data: lost windows, glyphs in the wrong window, byte-swapped colours | not from the SoC (no panel read-back) | redraw (the service keeps the frame buffer); the next window re-synchronises | R.022103-2 |
| C.022103-2 | the transfer in flight | a VOP read with the queue busy | visual | next window | R.022103-1 |
| C.022103-3 | a partial byte stream | `VOP_MCU_SRT` or the CRU reset mid-transfer: the FIFO content is lost; the panel sees a truncated RAMWR (harmless by DCS), its write pointer keeps its position and later pixels land shifted until the next window command | visual | next window | SRT never used; reset only after drain |
| C.022103-4 | bus liveness, audio | CRU gate / reset of the VOP while a DMA or CPU store targets it: unmeasured for this AHB slave [U]; clock-gated AHB targets on core B's side hung the bus, so the AHB write may never complete and the stalled DMAC1 master would block every channel on it, I2S1 included (the silent-loss result recorded for a gated APB block does not cover AHB slaves) | audio underrun, watchdog | watchdog only if stalled | R.022103-8 |
| C.022103-5 | one rectangle | DMA error interrupt from a bad address in an LLI (stray write) | the error bit (unmasked by MUNIX; stock never unmasks it) | abort, re-mark dirty, flush again; three in a row → rebuild the LLI table | R.022103-10 |
| C.022103-6 | display task progress | lost completion interrupt, stuck handshake | the 50 ms timeout of the flush wait | abort the channel, full-bound drain, continue | — |
| C.022103-7 | one rectangle | DMA item width not matching the CON split mode | none | the mode is set by the same function that builds the chain (built) | — |
| C.022103-8 | secrecy of RAM | LLI built from an unclipped rectangle: memory contents shown on screen (information leak) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | an assert: every LLI source within [fb, fb + size) | — | R.022103-10 |
| C.022103-9 | one frame | renderer writes a rectangle while the DMA reads it (mix of old and new) | none needed: it was re-marked dirty | next flush | ownership protocol (C8.01.11 Frame-buffer strategies: memory vs CPU vs energy) |
| C.022103-10 | DMA linked lists | rewritten by a bug → DMA reads or writes elsewhere | DMA error bit, wrong pictures | rebuild | lists in kernel memory; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |

## 8. Protection and security
The VOP itself reads nothing from memory; on the FIFO path the DMA does the reading, so the request-14 channel and its LLIs are the
security-relevant part: a hostile LLI turns the display into a memory reader (C.022103-8) or, with a writable destination, a memory writer
(C.022103-10), and what it writes persists in RAM until overwritten (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: LLIs are kernel data from clipped rectangles (R.022103-10), the
channel belongs to the display service; cost none at run time. A program that floods the VOP with CPU stores stalls only itself and inflates
interrupt latency by the D4 bound; a program that writes CON at random breaks others' drawing; gating the block during a DMA may stall audio
(C.022103-4). All are kernel-only addresses (C5.03.01 The checker in the kernel: passes, tables, where it runs); native apps are checked for MMIO stores, VM apps cannot reach MMIO.
Residual and weakest path: a kernel bug or core-B code, which can program DMAC1 directly (C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022103-1 | T.09.005-W: 192 kHz playback, display flushes at 4/16/4 or 15/63/31 @ 48 MHz with msize 16 vs 4; log the lowest I2S TX FIFO level and, with core A, load latency from SYSRAM0 and a DMAC1 register (master-port probe) | minimum ≥ 12 of 32 in both; DMAC register reads stay fast (handshake paces bursts) | minimum near 0 / underrun with msize 16, or reads stall for µs: bursts held by wait states, keep b = 4 | D7, R.022103-9, O.A22103-1 |
| Q.022103-2 | T.09.010-W: four-phase at 15/63/31 / 48 MHz (or 2/8/2), CPU-store 8-200 entries back to back, timestamp each store / time the STATUS line field until stable; the first store that waits marks the depth | ≥ 34 entries; drain time grows with N up to the depth, then flat | < 34, or still growing at 64 | D3, R.022103-3, FC-45 |
| Q.022103-3 | T.A2.641-W: at 15/63/31 / 24 MHz, CPU stores to a full FIFO while TIMER1 fires; measure interrupt entry latency | ≈ normal (the measured IRQ entry + jitter) | latency includes the store stall (µs): R.022103-6 becomes mandatory | D4 |
| Q.022103-4 | T.09.101-W: DMA memory-to-VOP at the fastest bus vs a memory-to-memory copy of the same size, AHB busy time seen by a core-A load spinner in SYSRAM0 | the same slowdown per beat | a much larger slowdown for the VOP: count 2+ cycles per beat in D6 | D6 |

## 10. Cross-links
- Up: [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) — registers, modes; [A2.21.02 VOP timing register](02-timing-registers.md) — t_B; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md); [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md); [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md); [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md);
  [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) — request 14; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 39; [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) — the latency bound the held store enters.
- Down: C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain; C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only; C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4; C8.01.08 LLI containment: descriptors from clipped rectangles, no caller-supplied DMA source;
  C7.02.02 DMAC1 priority, hold times and master choice for the audio channel; C1.01.18 Panel bus (VOP); C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked.
- Sideways: [A2.20.05 The 0x6009_0000 "DISPLAY2" window](../20-usb-otg/05-display2-window.md) — the unrelated "DISPLAY2" DMA; [A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md) — frame_done, LCD_SIZE, START; C7.02.01 The FIFO deadline: the only hard deadline in the system; C10.05.05 Interrupt storms: the breaker; [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch15.4 (STATUS, INT_*, FIFO_WATERMARK), ch15.6.1 notes 1-2, tables 2-1/2-2, ch8 (DMAC, table 8-5), ch13.1 (I2S FIFO).
- ARM-M3-TRM-r2p0 — DDI 0337H § 3.5 p. 3-14, § 5. ARM-v7M-ARM — table B3-1 p. B3-592, § A3.5.
- STOCK-V1.7.8 — display DMA set-up, blit and strip flush, channel choice.
- MUNIX@8e4d7b4 — soc/rknanod/vop/vop.c, soc/rknanod/dmac/dmac.c, services/display/disp.c, products/ap30-player/main.c.
- REC:M4 (R1-R5), REC:T10 (Q18), REC:M4D, REC:T13 (R1/R2), REC:M3b, REC:M3, REC:T22 (2027-01-01).
