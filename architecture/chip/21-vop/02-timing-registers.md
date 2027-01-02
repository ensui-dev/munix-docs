# A2.21.02 VOP timing register

> A2.21.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How fast does the VOP drive the panel bus, what does one byte cost, and how must the setting follow the AHB clock? `VOP_MCU_TIMING` holds
three fields (csrw 15:12, rwpw 10:5, rwcs 4:0; 0 acts as 1) counted in **hclk** cycles; a byte costs **t_B = (csrw + rwpw + rwcs + 3.5) /
f_hclk** (fit to every measurement within 1 %). A full 296×240 RGB565 frame is 142,080 bytes: 4.65 ms at 1/1/1 / 200 MHz, 10.4 ms at the
smallest legal setting on T-144's 144 MHz, 19.3 ms at 1/1/1 / 48 MHz. Because the fields count hclk, **every hclk change changes the bus
timing**; the monotonic order (slower timing written before a clock rise, faster only after a fall) keeps every instant legal. The panel
controller's preliminary datasheet asks for a write cycle ≥ 66 ns with WR low/high ≥ 15 ns (at IOVCC 1.8 V): 2/6/2 at 200 MHz, 2/3/2 at
144 MHz; stock's 1/2/1 (37.5 ns at 200 MHz) and 1/1/1 (32.5 ns) work on one unit at room temperature. The timing is also a tearing tool
(matched speed) and costs no energy by itself. Status: byte-time law SETTLED by device records; the legal range is open (C-48).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022102-1 | `VOP_MCU_TIMING` (0x08, reset 0 = 1/1/1): 15:12 `csrw`, 10:5 `rwpw`, 4:0 `rwcs`, each in "processor clock" cycles, 0 acts as 1 | [V TRM] | RK-TRM-1.0 ch15.4.2 |
| F.022102-2 | Write cycle: CSN falls, after csrw WRN falls for rwpw, WRN rises, rwcs later CSN rises; RS = 0 command / 1 data; D0-D7 carry the byte; the panel latches D0-D7 and RS on the rising edge of WRN (setup = csrw + rwpw before it, hold = rwcs after) | [V TRM] + [V prelim JD9853] | RK-TRM-1.0 fig. 15-6, ch15.4.2; JD9853-DS-1.01 fig. 10.1 |
| F.022102-3 | The counted clock is **hclk**: each rwpw step adds 20.8 ns at 48 MHz and 5 ns at 200 MHz | [M REC:M4 (48 MHz), REC:M4D (200 MHz)] | REC:M4; REC:M4D |
| F.022102-4 | Byte time **t_B = (csrw + rwpw + rwcs + 3.5) / f_hclk**; the 3.5 hclk are the sequencer's own overhead between strobes. Fit at 200 MHz, per 142,080 B: 1/1/1 4,650 µs, 1/2/1 5,366, 1/4/1 6,796, 2/8/2 11,089, 4/16/4 19,675 µs measured vs 4,618 / 5,328 / 6,749 / 11,011 / 19,536 predicted (< 1 % off); at 48 MHz 1/1/1 19,281 µs, 1/8/1 40,028 µs | [M REC:M4D fit] + [D prediction] | REC:M4D |
| F.022102-5 | Every setting from 1/1/1 at 200 MHz (32.5 ns per byte) up drew correctly on one unit at room temperature | [M REC:M4D] | REC:M4D |
| F.022102-6 | Panel controller write-cycle limits (8080 interface, TA = 25 °C, IOVCC = 1.8 V): cycle ≥ 66 ns, WR low and high ≥ 15 ns, data set-up and hold ≥ 10 ns, CS set-up ≥ 15 ns (chip facts: [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md)) | [V prelim JD9853] | JD9853-DS-1.01 § 10.3.1 |
| F.022102-7 | Stock's timing-for-clock routine (called from its PLL change): n = f_sys / 8 MHz, csrw ≈ n/16, rwpw ≈ n/12 (1..63), rwcs ≈ n/16 (1..31); at 200 MHz 1/2/1 = **0x1041**, written **before** the PLL switch while still on the 24 MHz crystal; untouched at 24 MHz | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022102-8 | MUNIX today: 2/8/2 at VOP init; the AP30 board code then sets **1/2/1** ("as the stock firmware; 1/1/1 drew right too") at every clock level | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/vop/vop.c, boards/ap30/screen/screen.c |
| F.022102-9 | CPU stores: at 48 MHz bus-bound above 1/2/1 and CPU-bound (~14 clocks per pixel, 20.7 ms per frame) at 1/1/1; at 200 MHz / 1/2/1 5.70 ms per frame (the CPU can saturate the bus too); a DMA flush leaves the CPU free (no measurable slowdown of a spinner) | [M REC:M4, REC:M4D] | REC:M4; REC:M4D |
| F.022102-10 | Panel refresh 59.95 Hz (16.68 ms ± 0.01), scan along screen columns right to left, crossing the visible width in ≈ 15 ms; native-order writes paced at 16.68 ms showed ~5 % visible tearing (residual phase drift ~0.01 ms per period) | [M REC:M4N] | REC:M4N; [A3.07.06 JD9853 panel: refresh and scan](../../board/07-jd9853-panel/06-refresh-and-scan.md) |
| F.022102-11 | The edge rate of the bus pads is set by the pad drive strength (GRF), not by the timing fields; the fields set the repetition rate (1/1/1 at 200 MHz = a 30.8 MHz strobe) | [D] | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) |
| F.022102-12 | Stock rewrites TIMING on every PLL change and suspends DMAC channels 0-4 around clock changes; today's clock code states that a clock change must quiesce DMA and drain the VOP first | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/clk (rk_clk.h) |

## 3. Derivation
**D1. Frame time and maximum frame rate** [D from F.022102-4]. T_frame = 142,080 × (csrw + rwpw + rwcs + 3.5) / f_hclk:

| hclk | Timing | t_B | T_frame derived | measured | f_max | Bus rate 1/t_B |
|---|---|---|---|---|---|---|
| 200 MHz (today) | 1/1/1 | 32.5 ns | 4.62 ms | 4.650 ms | 215 fps | 30.8 MB/s |
| 200 MHz | 1/2/1 (stock 0x1041; today's board setting) | 37.5 ns | 5.33 ms | 5.366 ms | 186 fps | 26.7 MB/s |
| 200 MHz | 1/4/1 | 47.5 ns | 6.75 ms | 6.796 ms | 147 fps | |
| 200 MHz | 2/6/2 (in datasheet) | 67.5 ns | 9.59 ms | — | 104 fps | 14.8 MB/s |
| 200 MHz | 2/8/2 | 77.5 ns | 11.0 ms | 11.089 ms | 90 fps | |
| 200 MHz | ~4/10/4 (scan-matched, D4) | 107.5 ns | 15.3 ms | — | 65 fps | 9.3 MB/s |
| 144 MHz (T-144) | 2/3/2 (in datasheet) | 72.9 ns | 10.36 ms | — | 97 fps | 13.7 MB/s |
| 144 MHz | 1/2/1 | 52.1 ns | 7.40 ms | — | 135 fps | 19.2 MB/s |
| 72 MHz (PV-36) | 1/2/1 (in datasheet) | 104 ns | 14.8 ms | — | 68 fps | 9.6 MB/s |
| 48 MHz | 1/1/1 | 135 ns | 19.2 ms | 19.281 ms | 52 fps | 7.4 MB/s |
| 48 MHz | 1/8/1 | 281 ns | 40.0 ms | 40.028 ms | 25 fps | |
| 36 MHz (PV-36) | 1/1/1 | 181 ns | 25.7 ms | — | 39 fps | 5.5 MB/s |
| 24 MHz | reset (1/1/1) | 271 ns | 38.5 ms | — | 26 fps | 3.7 MB/s |

The panel shows at most 59.95 frames/s, so at 200 MHz the bus has 3.6× (1/1/1) the needed rate; at 144 MHz in-spec 1.6×; at 72 MHz in-spec
the full frame nearly matches the scan (14.8 ms vs 15 ms: D4's tear-free speed for free); at 48 MHz and below a full frame takes longer than
one panel period, so full-screen animation cannot reach 60 fps (52 fps at 48 MHz, 39 at 36 MHz).

**D2. Minimum legal fields per hclk** [D from F.022102-4, F.022102-6]: need (S + 3.5) / f ≥ 66 ns with S = csrw + rwpw + rwcs, and rwpw / f ≥
15 ns.
- 200 MHz: (S + 3.5) × 5 ns ≥ 66 → S ≥ 9.7; rwpw ≥ 3. Smallest 2/6/2 (S = 10, 67.5 ns, WR low 30 ns) or 3/4/3. Full frame 9.59 ms.
- 150 MHz: (S + 3.5) × 6.67 ns ≥ 66 → S ≥ 6.4; rwpw ≥ 3 (20 ns). Smallest 2/3/2 (S = 7, 70 ns). Full frame 9.95 ms.
- 144 MHz (T-144): (S + 3.5) × 6.94 ns ≥ 66 → S ≥ 6.0 gives 65.97 ns, just short, so S ≥ 7: 2/3/2 = 72.9 ns, WR low 20.8 ns. Full frame
  10.36 ms.
- 100 MHz: S ≥ 3.1; rwpw ≥ 2: 1/2/1 (S = 4, 75 ns, WR low 20 ns). Frame 10.66 ms.
- 72 MHz (PV-36): S ≥ 1.25; rwpw ≥ 2 (27.8 ns): 1/2/1 (104 ns). Frame 14.8 ms.
- 48 MHz: S ≥ 0; 1/1/1 = 135 ns, WR low 20.8 ns. Frame 19.2 ms. 36 MHz: 1/1/1 = 181 ns, WR low 27.8 ns. Frame 25.7 ms.
One hclk step is 5 ns at 200 MHz (7.4 % of a 67.5 ns cycle), 6.9 ns at 144 MHz and 20.8 ns at 48 MHz: the quantisation is coarse at low
clocks. Why faster settings still work [S]: the datasheet guarantees at IOVCC 1.8 V; at a higher IOVCC (likely 2.8-3.3 V [U]) CMOS inputs
switch faster, and datasheet minimums carry margin. That is a per-unit observation, not a guarantee (T.03.009-W). Today's 1/2/1 is outside
the datasheet at 200 MHz (37.5 ns) and at 144 MHz (52.1 ns), inside at 72 MHz and below.

**D3. Retiming across a clock change: the monotonic-safety property (proof)** [D]. Claim: if TIMING is written *before* a clock increase and
*after* a clock decrease, the bus never runs faster (ns per strobe) than the setting chosen for the clock in force. Assumptions: the fields
count hclk [M]; for fixed counts the strobe width counts / f decreases in f; each setting is safe for its own clock (counts_new / f_new ≥
t_min, counts_old / f_old ≥ t_min); the switch happens between bus cycles or with the VOP drained (TRM note 1). Proof: increase f_old →
f_new: the new counts are written while f = f_old < f_new, giving counts_new / f_old > counts_new / f_new ≥ t_min; after the switch
counts_new / f_new ≥ t_min by choice. Decrease: the old counts remain while f = f_old (safe); after the switch, still with the old counts,
counts_old / f_new > counts_old / f_old ≥ t_min; then the new counts are written (safe by choice). In no interval is a count divided by a
clock faster than the one it was chosen for. ∎ This is stock's "0x1041 before the PLL switch, still on 24 MHz" (an increase). A fixed
setting satisfies it trivially as long as it is safe at the highest clock used. On T-144 the divider-only switches 144 ↔ 72 ↔ 36 MHz each
need the order (e.g. 72 → 144: write 2/3/2 first, then switch; 144 → 72: switch, then 1/2/1). What breaks it: a TIMING write while the FIFO
is busy, if that corrupts (T.A2.640-W; today's driver drains first); a glitching clock mux (CRU design); an hclk above 200 MHz. The DMAC must
be quiet too: a DMA beat during the switch-over meets the same hazard as a CPU store (F.022102-12). Home of the clock-change rule:
C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle.

**D4. The timing as a tearing tool (no TE)** [D from F.022102-10; theorem home C8.01.09 The tear-free theorem: F = 1 − (N − 1)|T_r − T_w| / T_f]. Let P = 16.68 ms, T_s ≈ 15 ms
(0.9 P) the scan crossing time, T_w the write's crossing time in the same direction (native order), t0 the write start after the scan front
leaves the first visible line.
- T_w < T_s: tear-free iff the write never meets the front: starting behind it, it catches it unless t0 ≥ T_s − T_w; starting ahead of the
  next scan (t0 ≤ P) it stays ahead. Window t0 ∈ [T_s − T_w, P], length **P − T_s + T_w**: at 1/1/1 / 200 MHz (T_w = 4.65 ms) 6.3 ms =
  **38 %** of random phases; at 1/2/1 (5.37 ms) 42 %; at 2/3/2 / 144 MHz (10.36 ms) 72 %.
- T_w = T_s: the fronts move together; a write starting behind never meets it, one starting ahead of the next front stays ahead: **every
  phase is tear-free** (except a start exactly on the front). Matched speed paced at P is the TE-less optimum (recorded: ~5 % residual).
- So choose (csrw, rwpw, rwcs) at the running hclk with T_w ≈ T_s: at 200 MHz T_w = 15 ms needs t_B = 15 ms / 142,080 ≈ 105.6 ns ≈ 21 hclk →
  fields summing to ≈ 17.6, e.g. 4/10/4 (18) → T_w = 15.3 ms; at 144 MHz ≈ 15.2 hclk → S ≈ 11.7, e.g. 3/6/3 (S = 12) → 142,080 × 15.5 / 144 MHz = 15.3 ms; at 72 MHz 1/2/1 gives
  14.8 ms already. Cost: the DMAC1 channel busy most of the period ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) D6); the CPU is free during DMA anyway. Partial (rectangle)
  updates scale the same way per region.

**D5. Energy of the panel bus** [D; C and V are U]. Per byte WRN makes 2 transitions and each data line about α = 0.5 (random pixels: 4 of 8
toggle, 2 rising); each transition costs ½ C V².
- With C ≈ 15 pF per line, V = 3.3 V: E_byte ≈ (2 + 8 × 0.5) × ½ × 15 pF × 10.9 V² ≈ 0.49 nJ; full frame ≈ 70 µJ; 60 full frames/s ≈ **4.2 mW**,
  10 frames/s (typical UI) ≈ 0.7 mW.
- With ~3 C V² per byte and C = 10-20 pF: 0.33-0.65 nJ per byte, **47-93 µJ per full frame, 2.8-5.6 mW** at 60 full fps (0.8-1.5 mA at 3.7 V:
  ~1 % of the playback draw, 3-5 % of the default backlight). A budget of 100-150 mJ therefore buys 100-150 mJ / 47-93 µJ ≈ **1,100-3,200**
  full-frame transfers.
- Energy is per transition, not per second: **a slower bus costs no energy**, so the timing is chosen for legality and tearing, never for
  energy. The panel's own drive dominates (not this block) [U]. Uses: C4.03.02 Screen on, [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md).

**D6. An upper clock for a fast setting** [D]: 1/1/1 or 1/2/1 at 200 MHz are measured good; at any faster hclk they would be shorter than
anything tested, so an hclk above 200 MHz must be refused while a fast setting is in force, or the timing must follow D3.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022102-1 | The panel datasheet's write cycle (≥ 66 ns, WR low ≥ 15 ns at IOVCC 1.8 V) gives per hclk a smallest in-spec setting (2/6/2 at 200 MHz, 2/3/2 at 144/150 MHz, 1/2/1 at 100 and 72 MHz, 1/1/1 at 48 and 36 MHz); anything faster is outside the guarantee | D2, F.022102-5/6 | 0 · 0 · longer frames (9.6 vs 5.3 ms at 200 MHz) · 0 | wrong pixels and corrupted command bytes on a marginal unit (panel register risk, [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) C.022101-1) | OPEN C-48 | C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option |
| R.022102-2 | The fields count hclk: the timing must be computed from the running hclk with the byte-time law (fields + 3.5 hclk), never a fixed table for one clock | F.022102-3/4 | 0 · ~40 B [E] · one division per clock change · 0 | timing off by the clock ratio after any clock change | SETTLED (forced by F.022102-3) | [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md): it retimes after a clock change |
| R.022102-3 | Retime by the monotonic order: before a clock rise write the setting legal at the higher clock; relax only after a fall | D3 | 0 · ~20 B · 1 drain + 1 store per clock change · 0 | a window of bus cycles faster than legal during the switch | SETTLED (proved in D3) | C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle, C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay |
| R.022102-4 | A TIMING write during a transfer changes the cycle mid-frame: TIMING is written only with the VOP drained and the display DMA idle | D3, F.022102-12 | 0 · 0 · a drain (≤ 10-50 µs) per write · 0 | unknown (T.A2.640-W); mid-frame timing change | WORKING | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022102-5 | Nothing faster than 1/1/1 at 200 MHz (32.5 ns) was ever tested: an hclk above 200 MHz must be refused while a fast setting is in force | D6 | 0 · ~8 B · one check per clock request · 0 | untested timing | WORKING | C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores |
| R.022102-6 | Bus energy is per transition: the timing is chosen for legality and tearing, never slowed to save energy | D5 | 0 · 0 · 0 · 0 | slower frames, no gain | SETTLED (forced by D5's law) | C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022102-1 | Clock change during a DMA flush | bus timing would change mid-frame; quiesce the display DMA and drain before the clock sequence; retime by R.022102-3 | — |
| E.022102-2 | hclk > 200 MHz with a fast setting | refuse or retime (R.022102-5) | — |
| E.022102-3 | 24 MHz (PLL off) with a full-screen animation | ≤ 26 fps (D1): animations degrade by design, or keep the PLL for UI | — |
| E.022102-4 | Tearing during scrolling | native-order writes paced at P with matched speed (D4) | — |
| E.022102-5 | TIMING written with 0 fields | acts as 1 (TRM): safe at 48 MHz, outside the datasheet at 200 MHz (32.5 ns) and 144 MHz (6.5 / 144 MHz = 45.1 ns) | T.A2.640-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022102-1 | Matched-speed timing for tear-free full-frame animation | tear-free at almost any phase | 0 · ~20 B · the flush takes ~15 ms instead of 5-10 ms; the DMA channel busy most of the period (CPU still free) · 0 | medium | animated views only | open: C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit |
| O.022102-2 | Lower the system clock while only the display flushes (48 MHz today; 72 MHz on T-144, which also matches the scan) | dynamic power of the core and buses | 0 · 0 · a full frame takes 19 ms at 48 MHz (~48-52 fps); 14.8 ms at 72 MHz (no loss) · saves core power | medium | — | open: C4.00.04 Slowest feasible clock |
| O.022102-3 | Use the fastest legal setting for static updates | shortest DMA occupancy and lowest stall bound ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)) | 0 · 0 · 0 · none in energy (D5) | high | R.022102-1 | adopted: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022102-1 | pixels, and **command bytes** | TIMING too short for the panel (or too fast after a clock change): setup / hold violations, random pixel errors, a byte slip in one rectangle, corrupted commands (panel register risk) | visual only | slower timing + panel reset + init; the next window re-synchronises | R.022102-1, R.022102-3 |
| C.022102-2 | frame rate only | TIMING too long: worst 15/63/31 = (109 + 3.5) hclk per byte = 562 ns at 200 MHz (781 ns at 144 MHz), 80 ms (111 ms) per frame; long store stalls ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)) | frame-time counters | rewrite | R.022102-2 |

The panel itself is not harmed by timing alone (no electrical overstress) [D].

## 8. Protection and security
A stray TIMING write can only slow the display (C.022102-2: 80 ms frames, long store stalls that inflate interrupt latency) or make it write
wrong bytes, including command bytes (C.022102-1), whose effect on panel registers persists until the next panel reset. Reach: any code
forming 0x60070008 (no MPU [M REC:T0, REC:M3]; no block refused an unprivileged read [M REC:T34]; weakest path: core-B code) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). Defence: the register is kernel-only and written only by the display
service inside the clock-change sequence; cost none. EMI: a faster strobe means a higher repetition rate (30.8 MHz at 1/1/1 / 200 MHz);
whether it couples into the audio path or the ADC is open (T.09.023-W). Residual: kernel bug or core-B code.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022102-1 | T.03.009-W: soak at 1/2/1 and 2/6/2 on battery ~3.5 V after 30 min in a fridge | no wrong pixel at 2/6/2; 1/2/1 likely fine too | any wrong pixel at 2/6/2: the 66 ns figure is optimistic for our IOVCC | R.022102-1, C-48 |
| Q.022102-2 | T.A2.640-W: DMA flush, write TIMING mid-flush (same value) at the recorded settings | picture right | corruption: drain-before-TIMING is mandatory (today's driver already drains) | R.022102-4 |
| Q.022102-3 | T.09.023-W: analog out into a quiet line input, FFT while flushing full frames at 60 fps with 1/1/1 vs 4/16/4 | no spur above the noise floor at the strobe or frame rates | a 60 Hz comb or a spur: slower edges (drive strength) or timing | § 8 EMI; [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../../physics/05-esd-latchup-emc/03-emc-and-coexistence.md) |
| Q.022102-4 | T.03.224-B: USB meter, backlight off, panel on: 60 fps full-frame flushes vs a static picture | 0.5-2 mA difference | > 5 mA: pad capacitance or the panel's write path costs more than modelled | D5 |

## 10. Cross-links
- Up: [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../../physics/04-buses-and-signals/07-i8080-parallel-bus.md); [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) — the block; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — hclk;
  [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md); [A3.07.06 JD9853 panel: refresh and scan](../../board/07-jd9853-panel/06-refresh-and-scan.md).
- Down: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option; C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle; C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f; C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit;
  C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen; C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back; [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md).
- Sideways: [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) — drain before TIMING; C4.03.02 Screen on; [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch15.4.2 (TIMING fields, fig. 15-6), ch15.6 note 1.
- JD9853-DS-1.01 — § 10.3.1 and fig. 10.1 (8080 write timing; preliminary).
- STOCK-V1.7.8 — timing-for-clock routine and its place in the PLL change.
- MUNIX@8e4d7b4 — soc/rknanod/vop/vop.c, boards/ap30/screen/screen.c, soc/rknanod/clk (rk_clk.h).
- REC:M4, REC:M4D, REC:M4N, REC:T34, REC:T0, REC:M3 (no MPU on either core).
