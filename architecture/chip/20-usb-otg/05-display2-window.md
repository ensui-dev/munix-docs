# A2.20.05 The 0x6009_0000 "DISPLAY2" window

> A2.20.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What lies at 0x6009_0000, the target of two uncalled stock routines labelled "DISPLAY2", and may the kernel ever touch it? 0x6009_0000 =
USB OTG base + 0x10000 = **FIFO window 15** of the DWC2 map, which belongs to no FIFO in this 4-endpoint, 4-channel core; it is **not**
the EBC (an earlier guess) and not the direct FIFO-RAM window (+0x20000). The routines were written for another chip or board (an LCD
interface with control at +4 and data at +0xC, fed by memory-to-memory DMA) and left in the image unused. An access there is at best
ignored; with the block gated it may stall the bus (as clock-gated AHB targets did) or complete [U]; with the
block running it may push into EP3's periodic FIFO if the decoder drops upper bits. The hardware forces: no code may form this window.
Status: decoding SETTLED by the TRM, the family map and the core's configuration; the effect of an access is untested.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022005-1 | Two stock routines with no callers set a GUI window and start a DMAC1 transfer of w·h/2 items to 0x6009000C; the second first stores 0x0E to 0x60090004 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022005-2 | Their DMA set-up: CTL low 0x02012112 (variant 2: 0x02012124) = memory-to-memory, DMAC flow control (TT_FC = 0), source increment / destination fixed, 16-bit items (variant 2: 32-bit), 32-item bursts, source on master 2, destination on master 1; CFG low 0xC00 (software handshake both sides), CFG high 7 (FCMODE, FIFO_MODE, PROTCTL 1): **no peripheral request** | [V stock V1.7.8] + [D from the DMAC1 CTL/CFG layout] | STOCK-V1.7.8; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) |
| F.022005-3 | The real VOP path uses CFG high 0x7007 = hardware handshake on request 14 | [V stock V1.7.8] | STOCK-V1.7.8; [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) |
| F.022005-4 | 0x60090000 = OTG base 0x60080000 + 0x10000 = FIFO window 15 (0x1000 · (15 + 1)) of the DWC2 map | [D from the public family map] | DWC2-public |
| F.022005-5 | This core has endpoints / channels 0-3 only (GHWCFG2): window 15 belongs to no FIFO | [M REC:M13a GHWCFG2] + [D] | REC:M13a; [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) F.022001-16 |
| F.022005-6 | The direct FIFO-RAM window starts at controller base + 0x20000 (family vendor maps): 0x60090000 is not it | [S public vendor maps] | DWC2-public |
| F.022005-7 | A FIFO window ignores the low address bits (any word in the 4 KiB window pushes), so a "control register at +4" and a "data register at +0xC" have no meaning there | [D from the public family map] | DWC2-public |
| F.022005-8 | The EBC lives at 0x60040000, is itself a bus master that fetches frames, has no data-push register; its +0x04 is `EBC_EPD_CTRL` | [V TRM] | RK-TRM-1.0 ch24.4; [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| F.022005-9 | Nothing on the AP30 decodes 0x60090000 as a display; the routines are most likely SDK display code for another chip or board variant | [U] | — |
| F.022005-10 | An earlier specification guess that 0x6009_0000 is the EBC is refuted by F.022005-4 and F.022005-8 | [D] | — |
| F.A22005-1 | Recorded behaviour of gated or unpowered targets on this chip, three recorded cases, kept apart: (a) HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); (b) a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; (c) an APB block (I2C0) with its pclk gated lost a store silently and returned the old value, no stall. The USB block is an AHB slave: case (c) does not cover it; gated it was not measured [U] | [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] + [U] | REC:T35; REC:M3; REC:T22 |
| F.A22005-2 | MUNIX today has no code for this window; its USB driver names only FIFO windows 0-3 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/usbotg.h |

## 3. Derivation
**D1. What an access would do** [D, inputs U]:
- `hclk_usbc` gated or the block in reset: a bus stall until the watchdog (as the clock-gated AHB precedent, F.A22005-1) or a completed
  access [U] ([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) F.022004-19).
- Block running: a push into a nonexistent FIFO — ignored, or aliased to FIFO 15 & 3 = 3 if the decoder drops upper bits (EP3's periodic
  FIFO: would corrupt a periodic IN transfer; mass storage has none today).
- By DMA (the routines' way): a memory-to-memory transfer of w·h/2 items with no handshake: the DMAC writes as fast as the slave accepts;
  with aliasing it overruns FIFO 3 (no space check, [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md) R.022003-8).
What would settle it: T.A2.636-W.

**D2. Why the routines are foreign code** [D from F.022005-4, F.022005-7]: a write-only push window has no register structure, so a
routine that writes a command byte at +4 and streams data at +0xC assumes a device with registers at those offsets; no block of the
RKNanoD has that layout at 0x6009_0000.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022005-1 | FIFO windows 4-15, the gap and the direct-RAM window (0x60085000-0x600BFFFF; window n starts at 0x60081000 + 0x1000·n, so window 4 at 0x60085000) back nothing or something undefined: no code may access them, except the direct-RAM debug window in a debug build with the core idle | F.022005-4..7, D1 | 0 run time · build-time scan · 0 · 0 | a lost store / stale read, FIFO corruption, or a stall | WORKING | C13.09.04 Generated artefacts: vectors, priorities, pins, gates, clock and door tables, regions, C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |
| R.022005-2 | The "DISPLAY2" routines DMA into a USB FIFO window: a port of stock display code must drop them | F.022005-1, D2 | 0 · 0 · 0 · 0 | DMA into a USB FIFO window | WORKING | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022005-1 | A stock-derived routine runs with the USB block gated | a stall → watchdog or a completed access [U] (D1) | T.A2.636-W |
| E.022005-2 | Same, with the block running and an aliasing decoder | pushes into FIFO 3 | T.A2.636-W |

## 6. Optimisations
None: the window has no use on this chip.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022005-1 | EP3 periodic FIFO contents / pointers | pushes to window 15 if the decoder aliases it to FIFO 3 [U] | GNPTXSTS / DIEPTXF1 state changes (the T.A2.636-W probe) | TX flush of FIFO 3, core reset | R.022005-1 |
| C.022005-2 | bus liveness / nothing | access with the block gated: a stall or a completed access [U] (F.A22005-1) | watchdog if it stalls | watchdog reset | R.022005-1 |

## 8. Protection and security
A bug or app that forms 0x6009xxxx can at worst stall the bus (watchdog reset, audio dropout) or corrupt a USB transfer; it gains nothing
else (the window reads nothing useful) and nothing persists. Defence: the whole USB window is kernel-only (C5.03.01 The checker in the kernel: passes, tables, where it runs); R.022005-1
makes even kernel code that touches it a build error. Residual and weakest path: core-B code (trusted, no MPU).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022005-1 | T.A2.636-W: with the block running and idle, store one word to 0x60090004 and read `GNPTXSTS` / `DIEPTXF1` state before and after | nothing changes (window 15 ignored) | a FIFO's free space drops (aliasing): treat the whole window as dangerous (R.022005-1 already does) | D1; [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) aliasing table |

## 10. Cross-links
- Up: [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) — the FIFO window map; [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md).
- Down: [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md); C13.09.04 Generated artefacts: vectors, priorities, pins, gates, clock and door tables, regions — builder-generated address checks.
- Sideways: [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) — the real display DMA path; [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md); [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) — CTL/CFG fields; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch24.4 (EBC registers), fig. 2-1.
- DWC2-public — FIFO window map (`0x1000 + 0x1000·n`), direct FIFO-RAM window in vendor maps.
- STOCK-V1.7.8 — the two uncalled routines and the VOP DMA configuration.
- MUNIX@8e4d7b4 — soc/rknanod/include/rknanod/usbotg.h.
- REC:M13a, REC:M3 (run 2), REC:T22 (2027-01-01), REC:T35 (2027-01-01).
