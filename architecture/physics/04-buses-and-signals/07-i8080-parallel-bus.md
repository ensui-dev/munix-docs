# A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte

> A1.04.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What is one i8080 write cycle physically, how long does it take on this SoC, and what does that force on clock changes,
interrupt latency and energy?
**Answer.** Each byte is one WR strobe: data and RS driven, WR low for a programmed time, the panel latches on the rising edge. On the
RKNanoD VOP the fields count **hclk** cycles, and the measured byte time fits **t_B = (csrw + rwpw + rwcs + 3.5) / f_hclk** within 1 % over
five settings. The panel's limits are absolute (cycle ≥ 66 ns, WR low/high ≥ 15 ns at 25 °C, IOVCC 1.8 V), so the legal fields depend on
hclk: 2/3/2 at 144 MHz, 1/2/1 at 72 MHz, 1/1/1 at 36 MHz, 2/6/2 at 200 MHz; the timing must be legal for the **higher** clock before hclk
rises (monotonic safety). Energy is per transition (≈ 3·C·V² per random byte), so a slower bus costs no energy. A CPU streaming stores into a
full VOP FIFO inflates every interrupt's latency by up to one FIFO entry's drain time.
**Status:** law [M]-fitted on one unit; the datasheet-margin question OPEN C-48 (T.03.009-W); constraints SETTLED or OPEN per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010407-1 | VOP output: 8-bit i8080 (a 16-bit field exists); 11 pads CSN, WRN, RS, D0-D7; **no RDN, no TE**; base 0x60070000, AHB slave. (home: [A2.21.02 VOP timing register](../../chip/21-vop/02-timing-registers.md)) | [V] | RKNanoD TRM V1.0 § 15.1.1, t15-1 |
| F.010407-2 | Timing register: csrw (15:12), rwpw (10:5), rwcs (4:0) in "processor clock" cycles; 0 acts as 1. | [V] | RKNanoD TRM V1.0 § 15.4 VOP_MCU_TIMING |
| F.010407-3 | The fields count **hclk** (each rwpw step adds 20.8 ns at 48 MHz, 5 ns at 200 MHz). | [M REC:M4 2026-11-25 R1-R8, REC:M4D; 48 / 200 MHz, one unit] | REC:M4, REC:M4D |
| F.010407-4 | Measured per 142,080 B (296 × 240 × 2) at 200 MHz: 1/1/1 4,650 µs; 1/2/1 5,366; 1/4/1 6,796; 2/8/2 11,089; 4/16/4 19,675 µs. The law predicts 4,618 / 5,328 / 6,749 / 11,011 / 19,536 µs (< 1 % off). | [M REC:M4D 2026-11-25, 200 MHz, one unit, room temperature] + [D] fit | REC:M4D |
| F.010407-5 | JD9853 8080 write: t_wc ≥ 66 ns, WR low and high ≥ 15 ns, data set-up / hold ≥ 10 ns, CS set-up ≥ 15 ns, CS high ≥ 40 ns; stated at TA = 25 °C, IOVCC = 1.8 V, VCI = 2.8 V. The panel latches on the rising edge (the i8080 convention; the datasheet figure shows it). (home: [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md)) | [V prelim] | JD9853 V1.01 § 10.3.1 p. 157, fig. 10.1 |
| F.010407-6 | 1/2/1 at 200 MHz = 37.5 ns per byte (stock, and munix@8e4d7b4 after the panel start) and 1/1/1 = 32.5 ns: both outside the datasheet; both draw correctly on one unit at room temperature. | [M REC:M4D] / [V code] | REC:M4D; stock firmware (analysed); munix@8e4d7b4:boards/ap30/screen/screen.c:14 |
| F.010407-7 | The VOP slave accepts a store only when its FIFO has room; when full, the AHB data phase waits (data always arrived correctly). The M3 has a one-entry write buffer; a stalled store sits in it and the next bus access stalls. | [D] from [M REC:M4] + AHB; [V] | REC:M4; DDI 0337G § 12.11 |
| F.010407-8 | FIFO depth undocumented; the drain after the last CPU store in four-phase mode took ≈ 44 µs at 2/8/2 @ 48 MHz ≈ 136 B ≈ 34 words. (home: [A2.21.03 VOP write queue, drain and DMA target](../../chip/21-vop/03-queue-and-dma.md)) | [V absence] / [M REC:M4 R4] / [D] | RKNanoD TRM V1.0 ch. 15; REC:M4 |
| F.010407-9 | Full frame by CPU stores: 5.70 ms at 200 MHz / 1/2/1 (bus-bound like DMA), 20.7 ms at 48 MHz / 1/1/1 (≈ 14 clocks per pixel, CPU-bound). | [M REC:M4, REC:M4D] | REC:M4, REC:M4D |
| F.010407-10 | Stock recomputes the timing whenever hclk changes and suspends DMA channels 0-4 around clock changes. | [V stock V1.7.8 code] | stock firmware (analysed) |
| F.010407-11 | 0x60070000 lies in the ARMv7-M default-map "RAM" region (Normal, write-back write-allocate), not the Device region. | [V] | DDI 0403E.e t B3-1 p. B3-592 |

## 3. Derivation

### 3.1 The byte-time law
*Statement.* t_B = (csrw + rwpw + rwcs + 3.5) / f_hclk. *Basis:* the fields count hclk (F.010407-3), plus a fixed VOP overhead of ≈ 3.5 hclk
[M, fitted]. *Fit:* < 1 % off at five settings (F.010407-4). *Quantisation:* one step = 5 ns at 200 MHz (7.4 % of a 67.5 ns cycle), 6.9 ns at
144 MHz, 20.8 ns at 48 MHz. *Breaks if:* the VOP clock is ever decoupled from hclk (no such option known), or the overhead differs in other
split modes (only four-phase and byte mode were fitted), or at T-144 points (fitted at 48 and 200 MHz only: [U], T.02.101-W image can carry the
check).

### 3.2 Smallest legal fields per clock
Constraints: cycle ≥ 66 ns and WR low ≥ 15 ns (F.010407-5); assumed WR low = rwpw hclk and data set-up/hold ≥ csrw / rwcs hclk ≥ 10 ns [D;
the mapping of the fields to set-up and hold is not documented: U]. S = csrw + rwpw + rwcs:

| hclk | one step | cycle ≥ 66 ns needs | WR low ≥ 15 ns needs | smallest in-spec setting | byte time | full frame (142,080 B) |
|---|---|---|---|---|---|---|
| 144 MHz (T-144) | 6.94 ns | S + 3.5 ≥ 9.51 → S ≥ 7 (S = 6 gives 65.97 ns) | rwpw ≥ 3 | **2/3/2** (set-up/hold 13.9 ns) | 72.9 ns | 10.36 ms |
| 72 MHz | 13.9 ns | S ≥ 2 (fields ≥ 1 → S ≥ 3) | rwpw ≥ 2 | **1/2/1** | 104 ns | 14.8 ms |
| 36 MHz | 27.8 ns | S ≥ 3 | rwpw ≥ 1 | **1/1/1** | 181 ns | 25.7 ms |
| 200 MHz (measured point) | 5 ns | S ≥ 10 | rwpw ≥ 3 | **2/6/2** (or 3/4/3) | 67.5 ns | 9.59 ms |
| 100 MHz | 10 ns | S ≥ 4 | rwpw ≥ 2 | **1/2/1** | 75 ns | 10.66 ms |
| 48 MHz | 20.8 ns | S ≥ 3 | rwpw ≥ 1 | **1/1/1** | 135 ns | 19.2 ms |

### 3.3 Why faster settings work, and why that is not a guarantee
The datasheet minima are stated at 25 °C and IOVCC 1.8 V (F.010407-5); at a higher IOVCC (possibly 2.8-3.3 V, [U]) input stages switch faster
and the minima carry margin [S]. Margin is lost cold or hot, with a low IO rail or a different panel batch ([A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) on corners). So a
setting below the minima (1/2/1 or 1/1/1 at 200 MHz) is something a unit proves by a soak test, never a default [D].

### 3.4 Monotonic safety across clock changes
*Claim.* If, before hclk rises, the VOP is idle and TIMING already holds values legal at the new (higher) clock, and after hclk falls TIMING
is relaxed only afterwards, then at every instant cycle_ns = (S + 3.5)/f_hclk ≥ 66 ns. *Proof:* S is chosen for the larger of the two clocks
during the switch, and (S + 3.5)/f is decreasing in f. ∎ [D] Cost: a few frames at a slower setting. The DMAC must be quiet too (a DMA beat
during the PLL switch-over meets the same hazard as a CPU store).

### 3.5 Latency inflation from CPU streaming
*Claim.* While the core streams stores into a full VOP FIFO, every interrupt's entry latency grows by up to dL ≤ w × t_B, w = bytes per FIFO
entry in the current mode [D]. *Assumptions:* the slave stalls on a full FIFO (F.010407-7); exception entry waits for the buffered store
(interrupt processing is a barrier, DDI 0337G § 12.11); one store outstanding. *Numbers:* four-phase (4 B per entry) at 2/3/2 @ 144 MHz:
292 ns = 42 cycles; at 1/2/1 @ 200 MHz: 150 ns = 30 cycles; at 2/6/2 @ 200 MHz: 270 ns; at 4/16/4 @ 48 MHz: 4 × 27.5 × 20.8 ns = 2.3 µs.
*Breaks if:* a second outstanding store or a matrix that holds the bus for the whole burst (the bound grows); an ERROR-returning slave (stores
lost; none seen). *Consequence:* CPU pixel streaming adds jitter to every interrupt, the I2S DMA's included; bounded, but it also keeps the
core 100 % busy (5.7 ms per frame at 200 MHz). DMA removes both.

### 3.6 Energy per byte and per frame
Each 0 → 1 transition on a line of capacitance C draws C·V² from the supply (half heats the driver on the rise, half on the fall) [S]. Random
pixel data toggles 4 of 8 data lines per byte (2 rising) and WR rises once: ≈ 3·C·V² per byte [D]. With C = 10-20 pF per line [U] and V = 3.3 V
[U]: **0.33-0.65 nJ per byte, 47-93 µJ per full frame, 2.8-5.6 mW at 60 full frames/s** [D]. Counting WR as one full cycle per byte plus data
lines at 2 cycles per byte (426,240 C·V² per frame) with C = 25 pF gives **116 µJ per frame** (7.0 mW at 60 frames/s, 2.1 mA at the battery
through an LDO): the same law with a different C and counting convention; both sit in [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md). Independent of bus speed: a slower bus
costs no energy. A flat colour toggles almost nothing; dithered or noisy images the most.

### 3.7 Repetition rate, edges and EMI
The edge rate is set by the pad (no drive-strength control on this SoC, [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md)); the timing fields set the repetition rate: 1/1/1 at
200 MHz is a 30.8 MHz strobe (1/32.5 ns), 2/3/2 at 144 MHz a 13.7 MHz one [D]. Simultaneous switching of 8 lines produces ≈ 0.16 V of ground
bounce ([A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](03-signal-integrity.md) § 3.5). Whether it couples into audio or the ADC is [U] (T.09.023-W).

### 3.8 Restarted multi-stores duplicate FIFO bytes
An STM (or a compiler's multi-word store) can be abandoned at an exception and restarted (DDI 0337G § 5.10 t5-9 for the continue rules; inside
an IT block it restarts), and the architecture allows an abandoned multi-access instruction to repeat accesses to Normal memory (DDI 0403E.e
§ A3.5); 0x60070000 is Normal (F.010407-11). Into a FIFO register every repeat is an extra byte: a byte slip for the rest of the rectangle [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010407-1 | The bus timing is a function of hclk: it is recomputed at every clock change; before raising hclk the VOP is idle and TIMING legal at the higher clock; it is relaxed only after lowering. The rule in the switch: C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle. | § 3.2, § 3.4 | RAM 0 · code ≈ 60 B [D] · cycles: one VOP idle wait (≤ one FIFO drain, ≈ 44 µs worst measured) + 1 store per switch · battery 0 | sub-minimum strobes: wrong pixels, byte slips | SETTLED (forced by F.010407-3, F.010407-5) |
| R.010407-2 | The datasheet minima (25 °C, IOVCC 1.8 V) are the only guarantee; below them margin exists only as measured on one unit. So the default strobe is the smallest in-spec setting at the current hclk (§ 3.2: 2/3/2 at 144 MHz); stock's 1/2/1 at 200 MHz or faster only per unit after a soak (cold, hot, low battery). The choice and the soak: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option. | § 3.2, § 3.3; F.010407-5, F.010407-6 | RAM 0 · code 0 · cycles: a longer flush by DMA (10.4 ms per frame at 144 MHz in spec vs ≈ 5.3 ms at 200 MHz 1/2/1), CPU free · battery ≈ 0 (energy is per transition, § 3.6) | unit-dependent corruption | OPEN C-48 |
| R.010407-3 | Bulk pixel data by DMA, not CPU stores (latency inflation § 3.5, CPU time). The pipeline: C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4. | § 3.5 | RAM 0 · code 0 (DMA path exists) · cycles: saves 5.7 ms of core time per frame at 200 MHz · battery: the core can sleep during a flush | interrupt jitter up to w·t_B; core 100 % busy | SETTLED (forced by F.010407-7, F.010407-9) |
| R.010407-4 | CPU writes to VOP data/command registers only as single STR/STRH through volatile accessors; never memcpy, STM, STRD. The accessors: C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain. | § 3.8 | RAM 0 · code 0 · cycles ≈ 1 per word more than STM [D] · battery 0 | a byte slip per restart | SETTLED (forced by F.010407-11 + DDI 0403E.e § A3.5) |
| R.010407-5 | Energy is per transition: writing an unchanged frame costs its full energy for nothing. What to skip: C4.02.03 MCLK and I2S pins. | § 3.6 | RAM ≈ dirty-region state [U] · code [U] · cycles: region tracking [U] · battery: saves ≈ 2 mA at 60 frames/s | ≈ 2 mA at 60 frames/s for nothing | SETTLED (forced by § 3.6) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010407-1 | TIMING written with 0 fields | acts as 1: legal at 36-48 MHz, illegal at 144 MHz (45 ns) and 200 MHz (32.5 ns) | — |
| E.010407-2 | hclk raised while bytes are queued | VOP idle first, then raise | — |
| E.010407-3 | DMA beat during a PLL switch | DMAC quiet around clock changes | — |
| E.010407-4 | A fault handler touches the VOP | forbidden except blanking the backlight | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010407-1 | Slower (scan-matched) strobe for tear-free pacing | tear-free at almost any phase; no energy cost (§ 3.6) | RAM 0 · code ≈ 0 · cycles: a flush of ≈ 15 ms instead of 5-10 ms (DMA channel busy longer) · battery 0 | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | WORKING |
| O.010407-2 | Dirty-region updates (a 40-row band at 10 frames/s) | battery: ≈ 0.2 mW instead of 7 mW [D] | RAM: region state [U] · code [U] · cycles: region tracking [U] · battery: the gain | C4.02.03 MCLK and I2S pins | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010407-1 | picture (one rectangle) | a strobe below the panel minimum after a clock change | none (no read line) | next flush / redraw | R.010407-1 |
| C.010407-2 | picture (rest of a rectangle) | a repeated store from a restarted multi-store | none | next window | R.010407-4 |
| C.010407-3 | panel registers | a false WR strobe from ground bounce on a command byte | none | periodic re-assert (C10.05.03 Configuration scrubbing) | R.010407-2 |

No electrical overstress of the panel from timing alone [D].

## 8. Protection and security

The bus can only emit bytes to the panel: a hostile writer of VOP registers can spoof or blank the screen, nothing more (the VOP reads nothing
by itself on the register path). Flooding the VOP stalls only the flooder (plus the § 3.5 latency bound). Containment: one owner (the display
service); no MMIO for apps (C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none). Cost at run time: none. Persistence: panel registers hold until the panel's reset or power loss.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Strobe margin across temperature and battery | T.03.009-W | no wrong pixel at 1/2/1 @ 200 MHz | errors at 1/2/1 → the in-spec setting everywhere | the per-unit exception of R.010407-2 |
| Panel bus noise in the audio output | T.09.023-W: analog out into a quiet line input, FFT while flushing full frames at 60 frames/s with 1/1/1 vs 4/16/4 | no spur above the floor | a 60 Hz comb or a spur at the strobe rate | slower edges/timing in audio modes |
| FIFO depth | T.09.010-W | 32 entries | 64 | the drain bound halves |
| The byte-time law at T-144 points | T.02.101-W (same image, a flush at 144/72/36 MHz) | (S + 3.5)/f within 1 % | a different overhead | § 3.2 table at T-144 |

## 10. Cross-links

- **Up:** [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](01-ahb-lite.md) — a full slave stalls its master: the reason for latency inflation; [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md) — C·V² per
  transition; [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — how timing margins move with temperature and supply.
- **Down:** [A2.21.02 VOP timing register](../../chip/21-vop/02-timing-registers.md) — the VOP timing register and its hclk counting; [A2.21.03 VOP write queue, drain and DMA target](../../chip/21-vop/03-queue-and-dma.md) — the VOP queue, FIFO and DMA path; C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option —
  the chosen default strobe and the soak test; C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle — the clock-change rule in the display pipeline; [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md) — the panel's bus
  timing facts.
- **Sideways:** [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](03-signal-integrity.md) — ground bounce of 8 lines switching together;
  [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md) — the bus's energy in the IO budget; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../07-electromechanics-and-perception/04-lcd-physics.md) — what the panel does with the bytes.

## 11. Sources

- RKNanoD TRM V1.0 ch. 15 (§ 15.1.1, § 15.4, t15-1); JD9853 Preliminary V1.01 § 10.3.1 p. 157, fig. 10.1; Arm DDI 0337G § 5.10 t5-9,
  § 12.11; DDI 0403E.e § A3.5, t B3-1.
- Device records REC:M4, REC:M4D (munix@8e4d7b4: tests/results/); munix@8e4d7b4: boards/ap30/screen/screen.c:14.
