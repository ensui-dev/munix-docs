# A2.00.07 DMA request lines

> A2.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which peripherals can pace a DMA transfer, on which controller, and how does the handshake work? **Answer:** DMAC1
(6 channels, PD_LOGIC) has 16 request numbers, 15 of them wired (TRM §2.4: "15 hardware request ports are used in DMAC1"): 0/1 I2S0 tx/rx, 2/3 I2S1 tx/rx, 4/5 SPI0, 6/7 SPI1, 8/9 UART0-or-UART2 tx/rx
(selected by GRF_INTER_CON0[1]), 10/11 UART1, 12 SDMMC, 13 EMMC, 14 VOP, 15 reserved. DMAC2 (2 channels, PD_HIGH) has two:
0 HIFIACC rx, 1 HIFIACC tx. Requests are **level, active high, fixed**, one line per peripheral; the SD/EMMC hosts have one line
for both directions. A channel follows a request number chosen in CFG_H.SRC_PER/DEST_PER with hardware handshake (HS_SEL = 0);
only one channel may be assigned to one request number. Status: **SETTLED** ([V] TRM table 2-2, ch8).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020007-1 | DMAC1 requests: 0 i2s0 tx · 1 i2s0 rx · 2 i2s1 tx · 3 i2s1 rx · 4 spi0 tx · 5 spi0 rx · 6 spi1 tx · 7 spi1 rx · 8 uart0/2 tx · 9 uart0/2 rx · 10 uart1 tx · 11 uart1 rx · 12 sdmmc · 13 emmc · 14 vop · 15 reserved (16 numbers, 15 wired: "15 hardware request ports are used in DMAC1") | [V] | TRM-RKNanoD-1.0 §2.4, table 2-2 p. 18-19 |
| F.020007-2 | DMAC2 requests: 0 hifi rx · 1 hifi tx | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020007-3 | All requests are high level, fixed | [V] | TRM-RKNanoD-1.0 ch2.4 |
| F.020007-4 | The sentence under TRM table 2-2 ("request 5 and 6 … UART0 and UART2") contradicts the table; the table is right by the request names (5 and 6 belong to SPI in the same table) | [V] | TRM-RKNanoD-1.0 ch2.4 |
| F.020007-5 | UART0 / UART2 share requests 8/9, selected by GRF_INTER_CON0[1] | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020007-6 | The SD and EMMC hosts each have one request line for both directions | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020007-7 | Handshake: the peripheral side waits for the request line (hardware handshake, CFG.HS_SEL = 0, number in CFG_HI.SRC_PER / DEST_PER) or for software requests (HS_SEL = 1; software-request registers 0x368-0x390 not in this TRM, present in the IP); a memory side ignores HS_SEL | [V] [S] | TRM-RKNanoD-1.0 ch8 p. 130 · Linux drivers/dma/dw/regs.h |
| F.020007-8 | CFG.SRC/DST_HS_POL can invert a request (reset 0 = active high) | [V] | TRM-RKNanoD-1.0 p. 130 |
| F.020007-9 | "Only one peripheral (source or destination) should be assigned to the same handshaking interface": two channels on the same request number race for the same FIFO | [V] | TRM-RKNanoD-1.0 p. 132 |
| F.020007-10 | Flow control: the DMAC counts BLOCK_TS items per block (TT_FC 000-011) or the peripheral ends the block (TT_FC 100-111, existence on this build unknown) | [V] [U] | TRM-RKNanoD-1.0 table 8-3 |
| F.020007-11 | The VOP in MCU mode reaches RAM only through DMAC1 request 14; SD/EMMC only through DMAC1 (no IDMAC in this MSHC class); the USB OTG core is slave-only (no request line, no DMA) | [V] [S] | NOTES:specs (GHWCFG2 read, not recorded) |
| F.020007-12 | Stock use: I2S1 on DMAC1 channel 5 (request 2); display on channels 0-2 (request 14, memory side software handshake, CH_PRIOR 0); the SD/EMMC driver is PIO only (its DMA helper is never called); DMAC2 only on core B for HIFIACC | [V] | stock-V1.7.8 · NOTES:specs |



## 3. Derivation
**D1. Why request ownership is exclusive.** Two channels with the same SRC_PER (or DEST_PER) both see the same level request; each
moves a burst when it wins arbitration, so the FIFO's data is split between two destinations, or the FIFO is overfilled (tx) —
loss either way (F.020007-9). Hence the builder assigns each request number to one driver and one channel. ∎

**D2. Why 8/9 need a GRF owner.** The UART0/UART2 select bit lives in GRF_INTER_CON0 with other boot-critical bits (force_jtag,
remap, response cycles): a store changing bit 1 must not touch the others, which the GRF write mask guarantees; the *meaning*
(which UART is served) needs one owner ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md)). On the AP30 both UARTs are unused, so the bit is boot-fixed.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020007-1 | Two channels on one request number both answer the same level request and split or overfill the FIFO: each request number may be programmed into exactly one channel at a time and claimed by one driver (checkable at build time) | D1; F.020007-9 | RAM ≈ 2 B per request (claim table) · code ≈ 20 B (claim check) · cycles ≈ 3 per channel set-up · battery 0 [D] | FIFO data split, underruns | SETTLED (forced by F.020007-9) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C13.09.05 The check registry: every build check, the rule it enforces, its home, and whether it exists at munix@8e4d7b4 |
| R.020007-2 | A channel's length is bounded by the DMAC only under DMAC flow control (TT_FC 0xx); under peripheral flow control (TT_FC 1xx, existence [U]) the peripheral ends the block, and HS_POL = 1 inverts the request: a bounded, correctly paced transfer needs hardware handshake on the peripheral side with a fixed request number, HS_POL 0 and TT_FC 0xx | F.020007-7, -8, -10 | RAM 0 · code 0 (fixed template bits) · cycles 0 · battery 0 [D] | unbounded writes; inverted requests | SETTLED (forced by F.020007-7, -8, -10); templates WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block |
| R.020007-3 | Request 15 is not wired and the software-request registers (0x368-0x390, present in the IP, absent from the TRM) let a transfer program DMA requests itself: a DMA target inside 0x368-0x390 of either DMAC is a self-programming path, so validation refuses those addresses | F.020007-1, -7 | RAM 0 · code ≈ 8 B (one range compare) · cycles ≈ 3 per validated descriptor · battery 0 [D] | self-programming paths (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.020007-7); validation WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C2.05.03 Memory for DMA descriptors (linked-list items) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020007-1 | SD host one line for both directions: read and write on the same channel type | channel direction from the template, never both at once | — |
| E.020007-2 | I2S1 request asserted while the channel is disabled (XFER on, DMA off) | FIFO underruns; I2S keeps frame alignment [M REC:T10 row A16] | see [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md) |
| E.020007-3 | Request line of a peripheral that is held in reset | stays low (expected) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020007-1 | Move SD/EMMC data by DMAC1 (requests 12/13) instead of PIO | cycles: core A freed from the FIFO copy (card at 20 MB/s = 5 M words/s, ≥ 5 M load/store pairs per s under PIO) | RAM one LLI set per controller (≈ 24 B per LLI) · code channel + LLI management [U] · cycles: channel set-up per request · battery ≈ 0 | medium | validated DMA (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) | pending in C6.01.06 Read cost and large reads (munix@8e4d7b4 already reads by DMAC1 where enabled) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020007-1 | audio / display / card data | a channel answering the wrong request number (stray CFG_H write) | underrun / timeout | abort channel | R.020007-1; CFG kernel-only |

## 8. Protection and security
The request lines are wires; what matters is who programs channels (class M, [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md)): DMAC registers are reachable by any
native code. Defence in C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; residual: a kernel bug.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Encoded parameters: is peripheral flow control built in? | T.02.252-D, fallback T.02.253-W (home [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md)) | — | — | whether TT_FC 1xx exists (template exclusion either way) |



## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md).
- Down: [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) (DMAC1), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md) (DMAC2), C7.02.03 The free-running LLP ring (audio ring), C2.00.04 DMA reachability and what it forces on placement (DMA reachability).
- Sideways: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md) (interrupt lines), [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md) (reach); owners in C1.00.06 Block ownership table.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, REC:T10, NOTES:specs.
