# A2.21.04 VOP paths and features the AP30 does not use

> A2.21.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which parts of the VOP stay unused, what would each do, what could a stray write to them start, and which are worth a test? The **read
path** and the **16-bit bus** are physically impossible on this package (no RDN, no D8-D15); the **YUV420 path** (line buffer, BT.601/709
conversion, dither to RGB565) and the **FIFO frame model** (`LCD_SIZE`, `START`, `frame_done`) work on paper but were never exercised by stock
or MUNIX; `VOP_MCU_SRT`, `sw_auto_ckg`, `sw_mcu_burst` masking and `idle_dir` are unused. Two are candidates: YUV420 for cover art / video
(−25 % source RAM, no CPU colour conversion) and `frame_done` as an exact drain signal. Until tested they stay at reset values; bit 3 (16-bit)
and reads of CMD/DATA are kept out of every image. Status: register facts SETTLED by the TRM; every use is untested.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022104-1 | YUV420 path: UV rows wait in `vop_linebuffer`, Y is fetched with them, BT.601/709 conversion to RGB888, optional dither to RGB565, then out; never used by stock or MUNIX | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch15.2 fig. 15-1 |
| F.022104-2 | CON fields of the path: bit 8 `sw_mcu_input_format` (1 = YUV420), 7:6 `sw_mcu_y2r_mode` (00 BT601 limited, 01 BT709 limited, 10 BT601 full), bit 10 `sw_dither_down_en`, bit 9 `sw_mcu_uv_swap` | [V TRM] | RK-TRM-1.0 ch15.4 |
| F.022104-3 | YUV420 needs two-phase (note 15.6.3 note 3); layout of fig. 15-3: two rows of Y with one row of UV; width ≤ 400 | [V TRM] | RK-TRM-1.0 ch15.6.3, fig. 15-3, ch15.1.1 |
| F.022104-4 | TRM note 15.6.4 "set sw_mcu_uv_swap to be 2'b00" refers to a 1-bit field (TRM erratum) | [V TRM] | RK-TRM-1.0 p. 294 |
| F.022104-5 | Read path: command / data reads on the i8080 bus (`VOP_MCU_CMD` read = panel status byte, `VOP_MCU_DATA` read = panel data byte); unusable on the AP30: the pin list has no RDN | [V TRM] | RK-TRM-1.0 ch15.2, ch15.4, table 15-1 |
| F.022104-6 | 16-bit bus mode (CON bit 3 `sw_mcu_bits` = 1) exists while the feature list says "8-bit data bus width" (TRM conflict); not usable with 8 data pins | [V TRM] + [D] | RK-TRM-1.0 ch15.1.1, ch15.4 |
| F.022104-7 | `VOP_MCU_LCD_SIZE` (0x0C, reset 0): 20:12 height − 1, 8:0 width − 1, max 400; never written (an SDK setter exists, uncalled) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch15.4; STOCK-V1.7.8 |
| F.022104-8 | `VOP_MCU_START` (0x30, reset 0): bit 0 start (FIFO-path frame); TRM note 3 requires START before each new picture, yet stock never writes it and pictures arrive, so START governs only the FIFO path's frame model (frame_done / line counters) | [V TRM] + [V stock V1.7.8] + [D] | RK-TRM-1.0 ch15.6.1 |
| F.022104-9 | `frame_done` = INT bit 0 (raw bit 3 in INT_STATUS); whether it needs LCD_SIZE + START and whether it marks the last bus cycle of a window is unknown | [V TRM] + [U] | RK-TRM-1.0 ch15.4.2; test T.A2.643-W |
| F.022104-10 | `VOP_MCU_SRT` (0x14): bit 0 block soft reset, self-clearing (W1C in the table); never used (stock uses the CRU reset) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch15.4.2 |
| F.022104-11 | `sw_auto_ckg` (CON bit 12): the VOP gates `hclk_vop` itself while idle; never used; effect not measured | [V TRM] + [U] | RK-TRM-1.0 ch15.4 |
| F.022104-12 | `sw_mcu_burst` (CON 15:13): dummy-write masking for INCR4/8/16 burst stride (000 single, 001 INCR4, 010 INCR8, 111 INCR16); left 000 | [V TRM] | RK-TRM-1.0 ch15.4 |
| F.022104-13 | `sw_mcu_idle_dir` (CON bit 0): 0 = data pins input when idle, 1 = output; left 0. The LCD pads have pull-ups of 33-62 kΩ at 3.3 V | [V TRM] + [V prelim DS] | RK-TRM-1.0 ch15.4; RK-DS-1.8 electrical table |
| F.022104-14 | `sw_mcu_byte_swap` (CON bit 5) and `sw_mcu_hw_swap` (bit 4): the TRM describes both as "half-word swap"; only bit 4 is used (today's four-phase DMA mode) | [V TRM] + [V munix@8e4d7b4] | RK-TRM-1.0 p. 288; MUNIX@8e4d7b4 soc/rknanod/vop/vop.c; [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) |
| F.022104-15 | `VOP_MCU_FIFO_WATERMARK` is never written; its role in request 14 is in [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) | [V stock V1.7.8] + [V munix@8e4d7b4] | — |

## 3. Derivation
**D1. YUV420 value** [D; cycle cost U]. A JPEG cover or a video frame is YCbCr; the CPU's YUV→RGB costs an assumed 10-20 cycles per pixel →
0.7-1.4 M cycles per 71,040-pixel screen = 3.5-7 ms at 200 MHz, 4.9-9.9 ms at 144 MHz, 14.8-29.6 ms at 48 MHz. With the VOP path the source
buffer is 12 bits per pixel: 106,560 bytes instead of 142,080 for a full screen (−25 %), and hardware dither replaces truncation. Limits: the
fig. 15-3 layout (UV row + Y rows), two-phase split (16-bit items: double the AHB beats of four-phase), width ≤ 400, no alpha / overlay, and
the FIFO path needs LCD_SIZE and START per picture (F.022104-8) — the frame model no one has exercised on this board.

**D2. `frame_done` as a drain signal** [D]: if raw `frame_done` rises at the last bus cycle of a window whose size is in LCD_SIZE, the timed
drain ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) D2) becomes an exact event; cost: LCD_SIZE per window + START + an IRQ 39 handler. If it rises early (as raw fifo_empty does)
or if the FIFO stops accepting data after W × H pixels, it is useless or harmful.

**D3. `idle_dir` and the pull-ups** [D from F.022104-13]: while the VOP drives D0-D7 low during writes, each low line sinks its pull-up:
≤ 8 × 3.3 V / 33 kΩ = 0.8 mA during writes × low-bit fraction × duty ≈ 0.1 mA at 28 % duty (a 1/1/1 / 200 MHz full frame per panel period;
≈ 0.2 mA at 2/3/2 / 144 MHz, 62 % duty). Driving the lines also when idle (`idle_dir` = 1) with pull-ups off avoids it; with no RD from the VOP
the panel never drives the lines, so there is no contention on the AP30 — only a small extra current against the pull-ups if `idle_dir` = 1
is set while pull-ups stay on.

**D4. Why SRT stays unused** [D]: the CRU reset is proven (init sequence, [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md)); SRT mid-transfer loses the FIFO and shifts later pixels
([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) C.022103-3) with no advantage.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022104-1 | The YUV, dither, auto-gating, burst-masking and idle-direction bits change the picture path in untested ways: CON bit 8, 7:6, 9, 10, 12, 15:13 and 0 stay 0 until their test passes | F.022104-1..13 | 0 · 0 · 0 · 0 | untested picture paths | WORKING | C1.01.18 Panel bus (VOP) |
| R.022104-2 | The FIFO frame model is unexercised: `LCD_SIZE` and `START` stay untouched until T.A2.643-W | F.022104-7..9 | 0 · 0 · 0 · 0 | the FIFO might stop accepting data after W × H pixels, or count frames [U] | WORKING | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022104-3 | SRT mid-transfer shifts later pixels: `VOP_MCU_SRT` is never written; the CRU reset is the only reset used | D4 | 0 · 0 · 0 · 0 | partial byte stream, shifted pixels | WORKING | [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md) |
| R.022104-4 | No RDN and no D8-D15: the read path is never used ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) R.022103-1) and CON bit 3 is never set ([A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) R.022101-2) | F.022104-5/6 | 0 · 0 · 0 · 0 | corrupted transfers; garbage on absent pins | SETTLED (forced by F.022104-5, -6) | C1.01.18 Panel bus (VOP) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022104-1 | A stray write sets CON bit 8 (YUV420) during RGB565 transfers | colours wrong for the rest of the rectangle; the driver's CON shadow rewrites CON at the next window | — |
| E.022104-2 | A stray write to LCD_SIZE / START | unknown effect on the FIFO path [U]; probably recoverable by a CRU reset + re-init | T.A2.643-W |
| E.022104-3 | `auto_ckg` set by a stray write | may interact with the drain timing [U] | T.09.030-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022104-1 | YUV420 input with hardware conversion and dither | 1.5 B/px in RAM instead of 2 (−25 %, 35,520 B per full screen); no CPU colour conversion (3.5-7 ms per full screen at 200 MHz, 4.9-9.9 ms at 144 MHz); dither instead of truncation | layout and frame-model work · ~300 B [E] · two-phase items (double beats) · 0; width ≤ 400; no alpha | low | T.09.020-W | deferred (test): C8.01.11 Frame-buffer strategies: memory vs CPU vs energy |
| O.022104-2 | `sw_auto_ckg` | VOP clock gated between bursts: the block's dynamic power while idle | 0 · 1 bit · 0 · small gain; unknown side effects | low | T.09.030-W, a current meter | deferred (test): C4.02.07 Gate masks |
| O.022104-3 | `frame_done` as the drain signal | no timed drains | 0 · ~100 B · LCD_SIZE per window + START + handler · 0 | low | T.A2.643-W | deferred (test): C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| O.022104-4 | `idle_dir` = 1 and pull-ups off on D0-D7 | ≈ 0.1-0.2 mA while flushing (D3) | 0 · ~8 B · lines driven while idle, set before the iomux · −0.1-0.2 mA | low: worth it only inside a tight budget | — | open: C4.02.06 Pin table |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022104-1 | pixels of one rectangle | a stray write enabling YUV / dither / swap bits | visual | CON shadow rewrite at the next window | R.022104-1; CON written only by the driver |
| C.022104-2 | FIFO acceptance | LCD_SIZE / START written [U] | frames stop or shift | CRU reset + re-init | R.022104-2 |

Other unused-feature corruption (SRT, reads, bit 3) is covered in [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) § 7 and [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) § 7.

## 8. Protection and security
None of these paths gives a new capability: the read path has no pin, the YUV path only changes how given pixels are shown, the frame model
only counts. A stray write can garble or stop the picture (C.022104-1/2), nothing persists past a re-init. Weakest path and defence as for the
whole block (core-B code can reach it; apps only through the display service, CON only through the driver's shadow: [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) § 8).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022104-1 | T.A2.643-W: one window of known size in four-phase at 2/8/2, LCD_SIZE set, START, poll raw bit 3 and log STATUS; compare with the timed drain | raw frame_done rises at the end of the drain (± 1 entry) | rises early, never, or the FIFO stops accepting data after W × H: keep the timed drain | D2, O.022104-3, R.022104-2 |
| Q.022104-2 | T.09.020-W: one 64 × 64 YUV420 test block per fig. 15-3 layout A, LCD_SIZE 64 × 64, CON yuv420 + two-phase, START, DMA; photograph | correct colours (BT.601 limited) | wrong layout or colours (note the real layout), or nothing drawn: path unusable without more documentation | O.022104-1 |
| Q.022104-3 | T.09.030-W: flush soak with CON bit 12 set, USB meter | identical pictures, small current drop | lost bytes, stalls or glitches: leave it off | O.022104-2 |

## 10. Cross-links
- Up: [A2.21.01 VOP in MCU mode: the i8080 display controller](01-mcu-mode.md) — CON fields, register list; C1.01.21 Unused blocks: the keep-off policy and the reasons.
- Down: C8.01.11 Frame-buffer strategies: memory vs CPU vs energy — YUV as an option; C1.01.18 Panel bus (VOP); C4.02.07 Gate masks.
- Sideways: [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) — drain, watermark, reads; [A2.21.02 VOP timing register](02-timing-registers.md); [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch15.1.1, ch15.2 (fig. 15-1), ch15.4 (CON, LCD_SIZE, SRT, START, INT), ch15.6.1 / 15.6.3 / 15.6.4 (notes, fig. 15-3), table 15-1.
- RK-DS-1.8 — electrical table (pull-ups) ([V prelim]).
- STOCK-V1.7.8 — never touches these registers; an uncalled LCD_SIZE setter.
- MUNIX@8e4d7b4 — soc/rknanod/vop/vop.c.
