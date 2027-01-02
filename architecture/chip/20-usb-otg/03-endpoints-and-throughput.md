# A2.20.03 USB endpoints, FIFO windows and throughput

> A2.20.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How does data move through the controller's endpoints, and what rate does the silicon allow? Every payload goes through the 4 KiB FIFO
windows by CPU stores (or a memory-to-memory DMA that must check space first); one `DIEPTSIZ` programming moves at most 2047 bytes and
15 packets (3 packets of 512 bytes); the non-periodic request queue holds 2 entries; and the FIFOs hold **one 512-byte packet per
direction** ([A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) D2). With one packet of buffering, a refill slower than the host's intra-microframe retry gap gives **≤ 512 B
per microframe = 4.1 MB/s** — exactly the measured 3.8-4.1 MB/s. Only a faster refill (the packet store time t_f) raises it, to ≈ 12.6-12.8
MB/s at the emulator's 25-30 µs store time and toward the storage rate if t_f is a few µs. The link-level theorem is C9.02.02's; this page
holds the block's endpoint facts, the rate derivation and the register-level constraints. Status: configuration facts SETTLED by device
records; the rate bound is derived and waits on the packet store time measured on the device.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022003-1 | `DIEPCTLn` (0x900 + 0x20n, n = 0..3): MPS 10:0 (EP0: code 1:0), USBActEP 15, DPID 16, EPType 19:18, Stall 21, TxFNum 25:22, CNAK 26, SNAK 27, SetD0PID 28, SetD1PID 29, EPDis 30, EPEna 31; `DOEPCTLn` (0xB00 + 0x20n) as DIEPCTL without TxFNum, with NAK status | [S public driver] | DWC2-public |
| F.022003-2 | `DIEPINTn` / `DOEPINTn` (+8): W1C, bits as the masks (XferCompl 0, EPDisbld 1, AHBErr 2, TimeOUT 3 / SETUP 3, INTknTXFEmp 4, INTknEPMis 5, INEPNakEff 6; TxFEmp 7 only in dedicated mode) | [S public driver] | DWC2-public |
| F.022003-3 | `DIEPTSIZn` (+0x10): XferSize (10:0 here: 11-bit counter), PktCnt (from bit 19, 4 bits here), MC (30:29); `DOEPTSIZn`: XferSize, PktCnt, SUPCnt (30:29; EP0: SETUP packets); EP0 OUT armed with 0x20080040 | [S public driver] + [M REC:M13a GHWCFG3] + [V stock V1.7.8] | DWC2-public; REC:M13a; STOCK-V1.7.8 |
| F.022003-4 | `DIEPDMAn` / `DOEPDMAn` (+0x14) and `DTXFSTSn` (+0x18) have no function here (no DMA; shared-FIFO mode); `DTKNQR1/2` (0x820/0x824) = IN token sequence learning queue of shared-FIFO mode (useful to diagnose an IN-endpoint mismatch); `DIEPEMPMSK` (0x834) only in dedicated mode (stock reads it) | [S public driver] + [M REC:M13a GHWCFG4 bit 25 = 0] | DWC2-public; REC:M13a |
| F.022003-5 | Transfer counters: ≤ 2047 bytes and ≤ 15 packets per `DxEPTSIZ` programming; a 64 KiB `DIEPTSIZ` wrapped and the transfer never completed (the host timed out and reset) | [M REC:M13a R2 2026-12-22] | REC:M13a |
| F.022003-6 | Non-periodic request queue depth 2: a multi-packet IN that assumed 8 never completed | [M REC:M13a R2] + [M GHWCFG2 23:22 = 0] | REC:M13a |
| F.022003-7 | A 32-bit write anywhere in FIFO window n (0x60081000 + 0x1000·n) pushes to TX FIFO n; a read pops the shared RX FIFO whichever window is used; windows 0-3 are the backed ones | [S public driver] + [V stock V1.7.8] | DWC2-public; STOCK-V1.7.8 |
| F.022003-8 | `GRXSTSP` pop: EPNum 3:0, BCnt 14:4, DPID 16:15, PktSts 20:17; `GRXSTSR` reads without pop (MUNIX pops only) | [S public driver] + [V munix@8e4d7b4] | DWC2-public; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022003-9 | Stock's endpoint write and FIFO read routines: read `GNPTXSTS`, poll ≤ 11 times 1 µs apart for space, one packet per transfer, **DMAC1 memory-to-memory (software handshake) into the FIFO window for ≥ 512 aligned bytes** after a CPU space check | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022003-10 | Stock's endpoint activation: `DAINTMSK`, `DIEPCTLn` = 0x18008000 \| type << 18 \| MPS, `DOEPCTLn` = 0x94008000 \| …, `DCTL` bit 8 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022003-11 | Stock's audio-class endpoint handler (in an overlay that is never selected): `DOEPCTL2` (0xB40), the `DOEPINT2` area 0xB50: isochronous OUT even/odd frame toggle | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022003-12 | MUNIX today: multi-packet IN cut into chunks of whole packets that fit GHWCFG3's counters (3 packets on the AP30); each chunk's XferCompl starts the next one in the handler or the task; one RX buffer of 512 bytes, OUT handed to the class at XferCompl; an OUT packet larger than the buffer is popped and dropped; NP queue slots checked too; the handler refills the next packet on NPTxFEmp without waking the task | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022003-13 | OUT packets must be handed to the class at the endpoint's XferCompl, not at the RX status, or the re-arm is lost (found in the emulator; stock does the same) | [E emulator] + [V stock V1.7.8] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022003-14 | Measured bulk IN read rate: **3.8 MB/s** (one packet per transfer, a task wake per packet, core A at 48 MHz), **4.1 MB/s** (64 KiB storage reads); overall 3.6-4.1 MB/s | [M REC:M13a R1/R2] | REC:M13a |
| F.022003-15 | Store cost of a 512-byte packet (128 words) into the FIFO window on the device: **not measured** [U]; the emulator models ≈ 25 µs (pre-check "STORE 25 / 26 / 180 µs"; 25-32 µs elsewhere) | [E emulator] + [U] device | test T.A2.631-W |
| F.022003-16 | Register and FIFO-window accesses go to an AHB slave in the 0x6000_0000 region, through the Cortex-M3 System bus (0x60000000-0x9FFFFFFF default-map "external RAM") | [V Arm] | ARM-v7M-ARM B3.1; ARM-M3-TRM-r2p0 ch2 |
| F.022003-17 | For comparison (recorded rows): an APB store ≈ 2 pclk + ≤ 1 hclk = 3.6 core cycles at 48 MHz, 15.5 at 200 MHz (≈ 80 ns at pclk 25); IRQ entry + exit 21.0 cycles at 48 MHz, 26.0 at 200 MHz (the SVC row is 25.5-28.5) | [M REC:T10 2026-12-21, rows C1/C2 and APB, clocks as given] | REC:T10; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) |
| F.022003-18 | DMAC1 word copies in RAM cost 2.2-4.3 cycles per word at 48 MHz | [M REC:M3b, 48 MHz] | REC:M3b |
| F.022003-19 | Core-A load costs (recorded): own RAM 1.24 cycles at 48 MHz, 2.26 at 200 MHz + response cycle; HIGHRAM 7.8-9.4 cycles at 48 MHz, 11.8-14.5 at 200 MHz | [M REC:T10 2026-12-21/22, rows by clock] | REC:T10; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) |
| F.022003-20 | Class state + 2 transfer buffers: 36 KiB in SYSRAM0 in the first mass-storage test, 2 × 64 KiB chunks later; the player lends the library's work RAM to USB; USB task stacks in PMU-SRAM ("neither runs a hot loop") | [M REC:M13a] + [V munix@8e4d7b4] | REC:M13a; MUNIX@8e4d7b4 services/usbdisk/usbdisk.c |
| F.022003-21 | USB IRQ priority in MUNIX: 0xA0, "kernel-aware band, below the timer" | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022003-22 | Storage rates that cap the USB path: internal 17-19.8 MB/s and card 19.7 MB/s at 128 KiB reads; internal flash ≈ 10 MB/s sequential write by datasheet with single 95 ms pauses every ≈ 19 commits; a 512 GB exFAT card wrote 64 KiB in 10.5 ms = 6.2 MB/s | [M REC:T11, REC:M6b] + [V TM3F-DS] + [M REC:M12b] + [M REC:T25] | REC:T11; REC:M6b; TM3F-DS-1.5 ordering table; REC:M12b; REC:T25 |
| F.022003-23 | One periodic IN endpoint ≤ 64 bytes exists (periodic TX FIFO 1, 16 words) | [V TRM] + [M REC:M13a DIEPTXF1] | RK-TRM-1.0 ch14.1.1; REC:M13a |
| F.022003-24 | USB 2.0 HS bulk ceiling: 13 packets of 512 bytes per microframe = 6,656 B / 125 µs = 53.2 MB/s | [V USB2.0] | USB2.0 § 5.8.4 table 5-10 |
| F.022003-25 | Stock's USB audio class has several defects; the class is never selected | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.A22003-1 | `GRSTCTL.TxFNum` is sticky: a flush that only ORs `TxFFlsh` onto the register uses the FIFO number written before, so after a value of 0x10 ("all") an endpoint flush flushes **all** TX FIFOs (periodic FIFO 1 included). MUNIX today ORs `TxFNum` = 0x10 ("all") into `GRSTCTL` at device init and later flushes with `GRSTCTL \|= TxFFlsh` without clearing the field, so its endpoint flush flushes all TX FIFOs, although the code comment says "TxFNum 0" (**MUNIX, not fixed**) | [S public driver] + [D] + [V munix@8e4d7b4] | DWC2-public; F.022001-23; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |

## 3. Derivation
**D1. IN pipeline and bound** [D]. Per packet: host IN token → the core sends 512 bytes from the FIFO → ACK → FIFO empty → NPTxFEmp →
CPU (or DMA) refills 128 words → ready. R ≤ 512 B / (t_w + t_i + t_f + t_r):
- t_w = wire time of a 512-byte HS packet: 512 + PID + CRC16 + sync/EOP ≈ 520-532 bytes, ≈ 607 bytes with worst bit stuffing (1/6) →
  **8.7-10.4 µs** at 480 Mb/s [D from USB2.0 §§ 8.3, 7.1.9] (the spread is the overhead byte count assumed; it changes nothing below).
- t_i = interrupt entry + exit (21.0 cycles at 48 MHz, 26.0 at 200 MHz, F.022003-17) + prologue + register reads ≈ 0.3-1 µs at 48-200 MHz
  [D]; at T-144's 144 MHz ≈ 0.3-0.7 µs.
- t_f = 128 word stores: emulator ≈ 25-32 µs [E]; device [U]. A core store is ≥ 1 cycle plus the slave's wait states: even 4 cycles per
  word at 200 MHz gives **2.6 µs** (3.6 µs at 144 MHz) [D]. The gap between 2.6 and 30 µs is the whole question (T.A2.631-W).
- t_r = the host's retry gap after a NAK: host-controller dependent [U]; EHCI/xHCI retry within the same microframe when bandwidth allows,
  otherwise in the next (125 µs) [S].

**D2. Single-buffer ceiling** [D]. With one packet of FIFO (F.022001-19) and refill t_f + t_i greater than the host's intra-microframe
retry gap g, the FIFO is empty at the host's first poll in nearly every microframe (p_NAK ≈ 1, t_r ≈ one microframe), so R ≤ 512 B / 125 µs
= **4.096 MB/s**, independent of CPU speed above that threshold. Measured 4.1 MB/s ⇒ T ≈ 125-135 µs per packet (512 / 4.1·10⁶ = 125 µs) —
one packet per microframe, consistent. Assumption: the host retries a NAKed IN at most once per microframe after a NAK [U, host-specific].
Breaks if: the host polls more often (then R grows smoothly as t_f falls) or the FIFO holds two packets (impossible here). Theorem home:
C9.02.02 USB throughput: the single-buffer ceiling (≤ 512 B per microframe = 4.1 MB/s) and the only lever.

**D3. Bound when refills beat the retry gap** (p_NAK → 0): R_max = 512 / (t_f + t_i + t_w [+ t_r]):

| t_f | R_max | What limits |
|---|---|---|
| 30 µs | 512 / (30 + 1 + 10) µs ≈ 12.5 MB/s | store speed |
| 25 µs | 512 / (10 + 2 + 25 + 3) µs ≈ 12.8 MB/s (with t_r ≈ 3 µs) | store speed |
| 10 µs | ≈ 20 MB/s (with t_r) / 25 MB/s (without) | storage (17-19.8 MB/s, F.022003-22) |
| 2.6 µs | 41 MB/s | storage |
| 13 packets per microframe | 53.2 MB/s | the bus (F.022003-24); unreachable here |

**D4. Transfer counters and interrupt load** [D from F.022003-5]. One `DIEPTSIZ` programming moves ≤ min(2047 B, 15 packets) = **3 packets
(1,536 bytes)** at 512-byte MPS; a 64 KiB SCSI read = 43 chunk programmings, each ending in XferCompl, plus one NPTxFEmp per packet
(shared mode). At rate R: packets/s = R/512 ≈ NPTxFEmp/s; XferCompl ≈ R/1536.
- At 12 MB/s: 7,800 re-programmings/s plus 23,400 NPTxFEmp/s; entries alone at 26 cycles: 23,400 × 26 / 200 MHz = **0.30 %** of core A
  (0.42 % at 144 MHz).
- CPU share including the packet stores (t_f + 1 µs overhead per packet):

| R | packets/s (NPTxFEmp) + XferCompl/s | CPU at t_f = 2.6 µs | at t_f = 30 µs |
|---|---|---|---|
| 4.1 MB/s | 8.0 k + 2.7 k | (3.6 µs × 8,008) = 3 % | (31 µs × 8,008) = 25 % |
| 15 MB/s | 29.3 k + 9.8 k | (3.6 µs × 29,297) = 11 % | (31 µs × 29,297) = **91 %** (impossible in practice) |

(t_f here is wall time, so the shares hold at any core clock only if t_f is bus-bound; a core-bound t_f scales with 1/f.) Hence the order
of work: measure t_f first; move to DMA into the FIFO if t_f ≫ 3 µs.

**D5. OUT direction** (host writes; needed for copying music onto the player) [D]. Symmetric: the RX FIFO holds one 512-byte packet plus
status; while full the core NAKs/NYETs and the HS host PINGs [V USB2.0 § 8.5.1]. T_out = t_pop + t_i + t_w + p_NAK × t_r, t_pop = 128 loads
from a FIFO window + the status pop. Ceiling ≈ min(4.1 MB/s if single-buffered at one packet per microframe, storage rate); with t_pop small
≈ the storage rate, 6-10 MB/s (F.022003-22). Copy time for 4 GB: 1000 s (17 min) at 4 MB/s, 500 s at 8 MB/s; on battery ≈ 15-20 min of high
clock (C4.03.05 On USB and charging).

**D6. Isochronous (only for a future audio class, an open decision)** [D]. No handshake: a late device loses samples [V USB2.0 §§ 5.6, 8.5.5]. Data per
(micro)frame: 48 kHz × 2 ch × 3 B = 288 B/ms (FS, one packet per 1 ms frame); 192 kHz × 2 × 4 B = 1,536 B/ms → HS, 192 B per microframe. RX
FIFO 147 words = 588 B = 2.0 ms of 48/24 at FS, ≈ 3 microframes of 192/32 at HS, so the pop deadline is ≈ 1 frame (FS) or 2 microframes
(HS) = **250 µs at 192 kHz**, without fail, with the shared RX FIFO also holding any second OUT endpoint's packets. Feedback endpoint = the
one periodic IN ≤ 64 B (F.022003-23); without it the clock mismatch drops/duplicates samples at |Δf| (50 ppm of 48 kHz = 2.4 samples/s).
Endpoints: EP0 + iso OUT + feedback IN + HID IN = 3 besides EP0 = **exactly the limit**; mass storage alongside is impossible. HS 192-byte
iso packets fit the 512-byte slot; 1024-byte packets do not fit the fixed layout ([A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) D3).

**D7. Why the buffers sit in core A's RAM** [D from F.022003-19]: the packet store loop reads the buffer; from HIGHRAM each word read costs
7.8-9.4 cycles instead of 1.24 at 48 MHz (× 6.3-7.6) and 11.8-14.5 instead of 2.26 at 200 MHz (× 5.2-6.4), multiplying t_f's read half.

**D8. Memory-to-memory DMA into a window is safe only after a space check** [D from F.022001-7]: the core has no DMA request line, so it
cannot pace a memory-to-memory DMA; stock checks space with the CPU first (F.022003-9). Cost estimate: channel set-up ~20-40 stores + a
completion interrupt per 512 bytes, one channel of six taken; at 2.2-4.3 cycles/word (F.022003-18, 48 MHz) ≈ 300-550 cycles per packet with
the CPU free meanwhile.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022003-1 | The transfer counters are 11 and 4 bits: every `DIEPTSIZn`/`DOEPTSIZn` programming has XferSize ≤ 2047 and PktCnt ≤ 15; at MPS 512 a chunk is ≤ 3 packets | F.022003-5, D4 | 0 · ~60 B [E] · one re-programming per 3 packets · 0 | the counter wraps, the transfer never completes, the host resets | SETTLED (forced by F.022001-17, F.022003-5) | C1.01.17 USB device controller |
| R.022003-2 | The NP TX FIFO holds one packet and the queue 2 entries: before every IN packet `GNPTXSTS` must show NPTxFSpcAvail ≥ packet words and NPTxQSpcAvail ≥ 1 | F.022003-6, F.022001-20 | 0 · ~16 B · 1 AHB load per packet · 0 | FIFO overrun (corrupted packets, misaligned FIFO pointers) or a lost queue entry | SETTLED (forced by F.022003-6) | C1.01.17 USB device controller |
| R.022003-3 | The FIFO window takes 32-bit words: payload moves by aligned word stores/loads; no byte packing | F.022003-7 | 0 · 0 · 128 stores per packet · 0 | ~4× more bus operations | WORKING | C9.03.07 MSC buffers: sized by the current USB ceiling, streaming, lent memory, placement in core A's RAM |
| R.022003-4 | The re-arm is lost if OUT data is taken at the RX status: OUT data goes to the class at the endpoint's XferCompl, then re-armed; an RX status reporting more bytes than armed is dropped | F.022003-12, F.022003-13 | 0 · ~20 B · 0 · 0 | lost re-arm (transfer stalls); buffer overrun | WORKING | C9.03.01 Bulk-Only Transport and SCSI: the invariants, and what real hosts send |
| R.022003-5 | `GRSTCTL.TxFNum` is sticky: TX FIFO flushes must write the field explicitly (`(v & ~(0x1F << 6)) \| n << 6 \| TxFFlsh`), never by OR onto the previous value | F.022001-23, F.A22003-1 | 0 · ~8 B · 0 · 0 | an endpoint flush flushes all TX FIFOs: harmless for mass storage, wrong for any class with an interrupt or isochronous IN endpoint | WORKING | C1.01.17 USB device controller |
| R.022003-6 | One packet of FIFO bounds what a handler can usefully do: the USB handler stores at most one packet per invocation (bounded C = t_f + overhead) | D1, D4 | 0 · 0 · C per interrupt = t_f + ~1 µs · 0 | the longest handler in the system grows with the FIFO size of a future chip | WORKING | C9.02.03 The USB handler: not a hard deadline, ≤ 1 packet per invocation |
| R.022003-7 | HIGHRAM loads cost 5-8× own-RAM loads (D7): transfer buffers and class state belong in core A's RAM (SYSRAM0/1), never HIGHRAM | D7 | 0 · 0 · 0 · 0 | t_f's read half multiplied by ~6 | WORKING | C9.03.07 MSC buffers: sized by the current USB ceiling, streaming, lent memory, placement in core A's RAM |
| R.022003-8 | The core has no DMA request line: a DMA into a FIFO window only after the CPU's space check for the whole transfer (D8), never with a peripheral handshake | D8, F.022001-7 | 0 · 0 · 1 AHB load per DMA · 0 | FIFO overrun the core cannot throttle | WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| R.022003-9 | Three endpoints besides EP0 and one 64-byte periodic FIFO: an audio class uses all of them (never composite with mass storage) and carries a ≤ 250 µs pop deadline | D6 | ~600 B RX handling [E] · code [U] · one pop per 2 microframes · 0 | endpoint budget exceeded; samples lost | an open decision | C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022003-1 | Back-to-back SETUPs (host retries) | SUPCnt counts down; always use the last SETUP data | — |
| E.022003-2 | OUT packet larger than armed (malformed host) | drop it, stall at class level (R.022003-4) | — |
| E.022003-3 | IN transfer needing > 2047 bytes | chunk (R.022003-1) | — |
| E.022003-4 | NP request queue full (2 entries) while FIFO space exists | check `NPTxQSpcAvail` too (R.022003-2) | — |
| E.022003-5 | Card removed during a host read | storage error → SCSI sense "medium not present" (UNIT ATTENTION / NOT READY): storage layer, C9.03.05 USB identity (VID/PID, INQUIRY, serial) and media-change signalling | — |
| E.022003-6 | A phone or tablet as host over USB-C | nothing block-specific; the class follows BOT exactly (stock File Transfer works with a phone's file app) | — |
| E.022003-7 | A class with a periodic IN endpoint flushed by an endpoint flush (F.A22003-1) | R.022003-5 | — |
| E.022003-8 | IN endpoint mismatch in shared mode (host tokens for an endpoint whose data is not at the FIFO head) | `DTKNQR1/2` read for diagnosis; INTknEPMis interrupt | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022003-1 | Refill the NP FIFO from the interrupt (multi-packet transfers in 3-packet chunks) | from ~4 MB/s toward D3's bound (≈ 10-20 MB/s if t_f is 10-25 µs) | ~40 B state · ~300 B [E] · one interrupt per packet · shorter sessions | high | — | adopted and built: munix@8e4d7b4 (C9.02.02 USB throughput: the single-buffer ceiling (≤ 512 B per microframe = 4.1 MB/s) and the only lever) |
| O.022003-2 | Word stores, aligned buffers | ~4× fewer bus operations than byte packing | 0 · 0 · −3/4 of the bus operations · 0 | high | — | adopted and built |
| O.022003-3 | DMAC1 memory-to-memory into the FIFO window (stock's way) | frees ~128 core-A stores per packet (≈ 300-550 DMA cycles, CPU free) | ~40 B · ~150 B [E] · set-up ~20-40 stores + a completion interrupt per 512 B; a channel of the shared six; space check first · 0 | not worth it at 128 words [D]; revisit if t_f on the device > 25 µs | T.A2.631-W | deferred (test): C9.02.02 USB throughput: the single-buffer ceiling (≤ 512 B per microframe = 4.1 MB/s) and the only lever |
| O.022003-4 | Mass-storage read pipeline (two 64 KiB buffers, reader task) | overlaps storage and USB | 128 KiB lent RAM · code in the disk service · 0 · shorter sessions | high | — | adopted and built: C9.03.07 MSC buffers: sized by the current USB ceiling, streaming, lent memory, placement in core A's RAM |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022003-1 | data the host reads | FIFO overrun (write without space), DMA into the wrong window, a flush racing a packet | **USB CRC protects the wire, not our FIFO writes**: a CRC-good but wrong payload is undetected by the link; mass storage has no end-to-end checksum [D] | none at the link; file-level checksums only | R.022003-2, R.022003-8; one owner |
| C.022003-2 | data the host writes | RX popped into the wrong buffer, a packet handed to the class twice or not at all (lost re-arm), a torn command on VBUS loss | BOT residue / CSW status; a lost packet stalls the transfer and the host resets | the host re-issues the command after reset recovery; a torn FAT update is storage's problem (C6.02.01 FAT32: the update order and its proof) | R.022003-4 |
| C.022003-3 | FIFO pointers | writes beyond `GNPTXSTS` space by CPU or DMA: possibly misaligned FIFO pointers until a flush or core reset [S family; U exact effect] | host CRC / data mismatch | core reset | R.022003-2, R.022003-8 |
| C.022003-4 | periodic IN data | a flush with a stale TxFNum (F.A22003-1) | lost interrupt/iso IN packets | re-send | R.022003-5 |

## 8. Protection and security
The FIFO windows are the data path between RAM and a foreign computer. A bug or app that can store to 0x60081000-0x60084FFF injects
packets into whatever transfer is in flight (data the host trusts and may write to its disk: persistent there; C.022003-1) or pops OUT data
meant for the storage layer; a read of the RX window steals host-written data. Weakest path: core-B code (no MPU) can do all of it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**).
Defence: the windows are kernel-only addresses (C5.03.01 The checker in the kernel: passes, tables, where it runs), one owner task (R.022001-5); cost none at run time. From the
host side, payloads are only data handed to the class parsers (BOT/SCSI: C9.03.01 Bulk-Only Transport and SCSI: the invariants, and what real hosts send); the size fields the host
controls (OUT length) are bounded by R.022003-4 before any copy. Residual: a kernel bug or core-B code.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022003-1 | T.A2.631-W: time a 512-byte FIFO fill on the device (the mass-storage test's packet-store row), at core A 200 and 144 MHz | ~25 µs (emulator model) | much larger: DMA into the FIFO becomes worth testing; much smaller (~3 µs): D3's storage-limited regime | D1, D3, O.022003-3 |
| Q.022003-2 | T.A2.632-W: with t_f known, measure read rate with interrupt refill against two hosts (EHCI, xHCI) | rate > 4.1 MB/s on a host that retries within the microframe | 4.1 MB/s flat on both: the retry gap, not t_f, limits | D2's host assumption |

## 10. Cross-links
- Up: [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) — configuration, FIFO map, single buffering; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) — the recorded access costs by clock; [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md); [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md).
- Down: C9.02.02 USB throughput: the single-buffer ceiling (≤ 512 B per microframe = 4.1 MB/s) and the only lever; C9.02.03 The USB handler: not a hard deadline, ≤ 1 packet per invocation; C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline; C9.03.07 MSC buffers: sized by the current USB ceiling, streaming, lent memory, placement in core A's RAM;
  C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set — the USB handler's C; C1.01.17 USB device controller.
- Sideways: [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) — NPTxFEmp / RxFLvl handling; C4.03.05 On USB and charging — energy of a copy; C11.03.08 USB host as a hostile input (and the player as a hostile device).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch14.1.1 (endpoint features, FIFO size); table 2-2.
- ARM-v7M-ARM — B3.1. ARM-M3-TRM-r2p0 — ch2, ch5.
- USB2.0 — §§ 5.6, 5.8.4 (table 5-10), 7.1.9, 8.3, 8.5.1, 8.5.5.
- DWC2-public — endpoint, transfer-size, RX status and FIFO-window fields.
- TM3F-DS-1.5 — sequential write rate.
- STOCK-V1.7.8 — endpoint write/read routines, activation, audio-class handler.
- MUNIX@8e4d7b4 — soc/rknanod/usb/usbd.c, services/usbdisk/usbdisk.c.
- REC:M13a (R1 2026-12-21, R2 2026-12-22), REC:T10, REC:M3b, REC:T11, REC:M6b, REC:M12b, REC:T25.
