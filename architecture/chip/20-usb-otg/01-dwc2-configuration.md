# A2.20.01 DWC2 configuration (the USB OTG controller as built)

> A2.20.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which USB controller does the RKNanoD carry, how is this instance configured, and what does that configuration forbid or force? A
Synopsys DesignWare HS OTG core ("DWC2") release **2.91a** at 0x6008_0000 with an Innosilicon UTMI+ PHY, built **slave-only** (no bus
master, no descriptor DMA, no DMA request line), with EP0 + 3 device endpoints (EP3 IN only), one periodic IN FIFO of 64 bytes, 4 host
channels, and **fixed FIFO sizes** (dynamic sizing off) in **shared TX FIFO mode**: RX 147 words, non-periodic TX 128 words (one
512-byte packet), periodic TX 16 words, 17 words unassigned of 308. Consequences: a USB host can reach memory only through firmware
parsing; every payload byte is moved by core A (or a memory-to-memory DMA); one 512-byte packet per direction is the most the controller
can hold, and no class can enlarge the FIFOs. The TRM gives no register list; names and bit positions are the public DWC2 family's [S],
checked against stock, MUNIX and values read on the device. Status: configuration SETTLED by device register reads; the fixed-size
reading rests on another SoC's manual and waits on a read-back test.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022001-1 | Base 0x60080000, 256 KiB window 0x60080000-0x600BFFFF (AHB, "USB" 0x6008-0x600B) | [V TRM] | RK-TRM-1.0 fig. 2-1 p. 17 |
| F.022001-2 | TRM chapter 14, pp. 280-283, gives **no register list** ("Please reference CH14 USB OTG.pdf", not available) | [V TRM] | RK-TRM-1.0 ch14 p. 283 |
| F.022001-3 | `GSNPSID` = 0x4F54291A = "OT" + core release **2.91a**: Synopsys DesignWare HS OTG | [M REC:M13a R1 2026-12-21]; meaning [S public driver] | REC:M13a; DWC2-public |
| F.022001-4 | PHY: Innosilicon ("INNO_USB_PHY" in the GRF text), UTMI+ level 3, 16-bit, 30 MHz | [V TRM] | RK-TRM-1.0 p. 92, ch14.2.2 |
| F.022001-5 | AHB slave only on the PD_LOGIC AHB; **no bus master**: `GHWCFG2` architecture field (4:3) = 0 = slave only | [M REC:M13a GHWCFG2 0x0820CC42]; field [S public driver] | REC:M13a; DWC2-public |
| F.022001-6 | **TRM conflict**: ch14.1.1 says "AHB slave port only, has no internal DMA"; ch14.2.1 speaks of "the internal DMA logic". This page builds on "slave only", decided by the device read of GHWCFG2 bits 4:3 = 0 (F.022001-5); a conclusion that needed internal DMA would be [U] | [V TRM] (both readings) + [M REC:M13a] | RK-TRM-1.0 ch14.1.1, ch14.2.1 |
| F.022001-7 | No DMA request line: DMAC1's 16 handshake lines go to I2S, SPI, UART, SD, eMMC and VOP | [V TRM] | RK-TRM-1.0 table 2-2 |
| F.022001-8 | Power domain PD_LOGIC (VD_LOGIC): powered whenever core A runs | [V TRM] | RK-TRM-1.0 table 5-1 |
| F.022001-9 | One controller, one PHY port; balls (LFBGA121): `USB_DP` L2, `USB_DM` L1, `VBUS` K4, `USB_ID` L4, `USB_EXTR` K1, supplies `USB_VDD12` L3, `USB_VCC33` K5 | [V prelim DS] | RK-DS-1.8 ball table |
| F.022001-10 | AP30 use: **device mode only** — stock File Transfer (mass storage), charger detection, vendor reboot commands; MUNIX's read-only mass storage. Host mode, OTG, the UART bypass and a USB audio class are never used: `GUSBCFG` / `HPRT0` are never addressed by stock; stock's audio-class overlay is never selected | [V stock V1.7.8] + [M REC:M13a R1/R2] | STOCK-V1.7.8; REC:M13a |
| F.022001-11 | Not this block: the USB-audio chip (USB DAC mode) and the analog data switch in front of both (chip facts in A3.03). Board statement: with GPIO0_14 = 0 the USB data lines go to the USB-audio chip and this controller is not on the bus at all | [D from A3.03.05] + [V stock V1.7.8] | [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../../board/03-alc5686-usb-audio/01-identity-and-role.md), [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) |
| F.022001-12 | Signal path: USB-C D+/D- → the data switch (GPIO0_14 = 1) → USB_DP/DM balls → INNO PHY (480 Mb/s serialiser, HS/FS transceivers, 1.5 kΩ D+ pull-up, 15 kΩ host pull-downs, VBUS/session comparators, 480 MHz PLL from `clk_usbphy` 24 MHz) → UTMI+ 16 bit 30 MHz (or GRF overrides of SUSPEND_N / OPMODE / XCVRSEL / TERMSEL / IDDIG) → DWC2 core (SIE, endpoint logic, 308-word FIFO RAM) → AHB slave on `hclk_usbc` → core A stores, or DMAC1 memory-to-memory into a FIFO window (stock only) | [V TRM] + [M REC:M13a] + [D from A3.03.05] | RK-TRM-1.0 fig. 14-1, ch14.2; USB2.0 § 7.1.5 (pull-up and pull-down values) |
| F.022001-13 | The PHY turns the 480 Mb/s NRZI stream into 16-bit words at 30 MHz; it does bit stuffing and clock recovery; PID and CRC generation belong to the controller ("The Transmit State Machine does NOT automatically generate Packet ID's (PIDs) or CRC") | [V TRM] | RK-TRM-1.0 ch14.2.2-14.2.3 |
| F.022001-14 | The controller recognises tokens addressed to it, moves payloads between wire and FIFO RAM, keeps per-endpoint state (data toggle, NAK, STALL), answers handshakes, raises interrupts; in slave mode the CPU (or a memory-to-memory DMA) moves every payload byte between RAM and the FIFO windows | [M REC:M13a GHWCFG2] + [S public driver] + [V USB2.0] | USB2.0 ch8 (protocol layer); DWC2-public |
| F.022001-15 | `GHWCFG1` = 0x00000040 (2 bits per endpoint: 0 bidirectional, 1 IN, 2 OUT): EP0, EP1, EP2 bidirectional; **EP3 IN only** | [M REC:M13a R1/R2]; decode [D]; fields [S public driver] | REC:M13a; DWC2-public |
| F.022001-16 | `GHWCFG2` = 0x0820CC42: 2:0 = 2 non-HNP, non-SRP capable OTG (agrees with TRM ch14.1.1); 4:3 = 0 slave only; 5 = 0 not point-to-point only; 7:6 = 1 UTMI+ HS PHY; 9:8 = 0 no dedicated FS PHY; 13:10 = 3 → **3 device endpoints besides EP0**; 17:14 = 3 → **4 host channels**; 18 = 0; **19 = 0 dynamic FIFO sizing disabled**; 23:22 = 0 non-periodic TX request queue depth **2**; 25:24 = 0 host periodic TX queue depth 2; 30:26 = 2 device IN token queue depth 2 | [M REC:M13a]; decode [D]; fields [S public driver] | REC:M13a; DWC2-public |
| F.022001-17 | `GHWCFG3` = 0x01340480: 3:0 = 0 → transfer-size counter **11 bits** (≤ 2047 bytes per `DxEPTSIZ`); 6:4 = 0 → packet counter **4 bits** (≤ 15 packets); 7 = 1 OTG function; 8 = 0 no I2C PHY interface; 9 = 0 no ULPI vendor control; 10 = 1 optional features; 14 = 0 no battery-charger detection in the core; 15 = 0 no LPM; 31:16 = 0x134 = **308 words** of FIFO RAM (= TRM "308 x 35bits") | [M REC:M13a]; decode [D]; fields [S public driver] | REC:M13a; DWC2-public; RK-TRM-1.0 ch14.1.1 |
| F.022001-18 | `GHWCFG4` = 0x09E04061: 3:0 = 1 → **1 device periodic IN endpoint** (TRM "1 periodic IN endpoint up to 64 bytes"); 4 = 0 no partial power-down option; 5 = 1 minimum-AHB-frequency option; 6 = 1 hibernation flag (meaning for 2.91a [U]); 15:14 = 1 UTMI 16-bit; 21-24 = 1 VBUS-valid, A-valid, B-valid, session-end input filters; **25 = 0 shared TX FIFO mode**; 29:26 = 2 → IN endpoints incl. EP0 = 3 (meaning in shared mode [U]); 30 = 0 no descriptor DMA | [M REC:M13a]; decode [D]; [U] bits 6, 29:26 | REC:M13a; DWC2-public |
| F.022001-19 | FIFO size registers after core reset: `GRXFSIZ` 0x00000093 (RX 147 words at offset 0); `GNPTXFSIZ` 0x00800093 (NP TX 128 words at word 147); `DIEPTXF1` 0x00100113 (periodic TX 1: 16 words = 64 bytes at word 275); `DIEPTXF2/3` read 0x0300_0000 (not implemented: only one periodic FIFO exists) | [M REC:M13a]; [D] for 2/3 | REC:M13a |
| F.022001-20 | `GNPTXSTS` = 0x00020080 at idle: 2 request-queue slots, 128 free words | [M REC:M13a] | REC:M13a |
| F.022001-21 | One FIFO word is 35 bits (32 data + control) | [V TRM] | RK-TRM-1.0 ch14.1.1 |
| F.022001-22 | TRM feature list "3 device mode endpoints … 1 periodic IN endpoint up to 64 bytes … 308 x 35bits … 4 host channels", UTMI 16-bit, non-HNP/SRP: all **confirmed** by GHWCFG1-4 and `DIEPTXF1` | [V TRM] + [M REC:M13a] | RK-TRM-1.0 ch14.1.1 |
| F.022001-23 | Global registers (offsets from 0x60080000; names/bits from the public family headers): 0x000 `GOTGCTL` (BSesVld 19, ASesVld 18, ConIDSts 16, override enables/values VBUS-valid 2/3, A-valid 4/5, B-valid 6/7); 0x004 `GOTGINT` (W1C: SesEndDet 2, SesReqSucStsChng 8, HstNegSucStsChng 9, HstNegDet 17, ADevTOUTChg 18, DbnceDone 19); 0x008 `GAHBCFG` (GlblIntrMsk 0, HBstLen 4:1 DMA only, DMAEn 5, NPTxFEmpLvl 7, PTxFEmpLvl 8); 0x00C `GUSBCFG` (TOutCal 2:0, PHYIf16 3, ULPI/UTMI sel 4, PHYSel 6, SRPCap 8, HNPCap 9, USBTrdTim 13:10, ForceHstMode 29, ForceDevMode 30); 0x010 `GRSTCTL` (CSftRst 0, HSftRst 1, FrmCntrRst 2, INTknQFlsh 3, RxFFlsh 4, TxFFlsh 5, TxFNum 10:6 with 0x10 = all, DMAReq 30, AHBIdle 31; reset AHBIdle = 1); 0x014 `GINTSTS`; 0x018 `GINTMSK`; 0x01C `GRXSTSR`; 0x020 `GRXSTSP` (EPNum 3:0, BCnt 14:4, DPID 16:15, PktSts 20:17); 0x024 `GRXFSIZ`; 0x028 `GNPTXFSIZ`; 0x02C `GNPTXSTS` (NPTxFSpcAvail 15:0, NPTxQSpcAvail 23:16, top of queue 30:24); 0x030 `GI2CCTL` (not present); 0x034 `GPVNDCTL` (not present); 0x038 `GGPIO` (integration-specific, Rockchip use [U]); 0x03C `GUID` (writable scratch in the family [S]); 0x040 `GSNPSID`; 0x044-0x050 `GHWCFG1-4`; 0x054 `GLPMCFG` (no LPM); 0x058 `GPWRDN` (no partial power-down); 0x05C `GDFIFOCFG` (DMA modes only); 0x100 `HPTXFSIZ`; 0x104 + 4(n−1) `DIEPTXFn` n = 1..15 | [S public driver] + [M REC:M13a values] + [V stock V1.7.8 / munix@8e4d7b4 use] | DWC2-public; RK312X-OTG (same IP, other SoC) |
| F.022001-24 | Host-mode registers 0x400-0x7FF: `HCFG` 0x400, `HFIR` 0x404, `HFNUM` 0x408, `HPTXSTS` 0x410, `HAINT`/`HAINTMSK` 0x414/0x418, **`HPRT0` 0x440** (ConnSts 0, PrtEna 2, PrtRst 8, LnSts 11:10, **PrtPwr 12**, PrtSpd 18:17), channel c = 0..3 at 0x500 + 0x20c: `HCCHARc`, `HCSPLTc` +4, `HCINTc` +8, `HCINTMSKc` +0xC, `HCTSIZc` +0x10, `HCDMAc` +0x14. Never used on the AP30 | [S public driver] + [V stock V1.7.8] | DWC2-public; STOCK-V1.7.8 |
| F.022001-25 | Device-mode registers 0x800-0xBFF: `DCFG` 0x800, `DCTL` 0x804, `DSTS` 0x808, `DIEPMSK` 0x810, `DOEPMSK` 0x814, `DAINT` 0x818, `DAINTMSK` 0x81C, `DTKNQR1/2` 0x820/0x824, `DVBUSDIS` 0x828, `DVBUSPULSE` 0x82C, `DTKNQR3`/`DTHRCTL` 0x830, `DTKNQR4`/`DIEPEMPMSK` 0x834, per endpoint n = 0..3: `DIEPCTLn` 0x900 + 0x20n, `DIEPINTn` +8, `DIEPTSIZn` +0x10, `DIEPDMAn` +0x14, `DTXFSTSn` +0x18; `DOEPCTLn` 0xB00 + 0x20n, `DOEPINTn` +8, `DOEPTSIZn` +0x10, `DOEPDMAn` +0x14. Fields and use: endpoint registers in [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md), DCFG/DCTL/DSTS/masks in [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) | [S public driver] | DWC2-public |
| F.022001-26 | 0xE00 `PCGCCTL` (power and clock gating; [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md)); 0x1000 + 0x1000·n, n = 0..15: FIFO window n — a 32-bit write anywhere in the 4 KiB window pushes to TX FIFO n, a read pops the **shared RX FIFO** whichever window is used; windows 0-3 only are backed on this core; 0x10000-0x10FFF = window 15, not implemented ([A2.20.05 The 0x6009_0000 "DISPLAY2" window](05-display2-window.md)); 0x20000-0x3FFFF: direct FIFO-RAM debug window bypassing the FIFO pointers in the family layout | [S public driver] + [V stock V1.7.8 reads through endpoint n's window]; direct window [S public vendor address maps], present here [U] | DWC2-public; STOCK-V1.7.8; test T.A2.628-W |
| F.022001-27 | Never touched by stock: `GUSBCFG`, `GOTGCTL`, `GRXFSIZ` / `GNPTXFSIZ` / `DIEPTXFn` (read nowhere, written nowhere), all host registers, `GRF_UOC_CON0`, `GRF_USBPHY_CON4-11`, the forced-session bits of `USBPHY_CON6`, `UOC_CON2` bits 1-6 (stock writes only bit 0), `UOC_CON1` bits 9/10 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022001-28 | MUNIX's driver today: one device-mode driver file (723 lines) plus a register header that names only the bits the driver uses; CPU FIFO copies only (no DMA); it reads GSNPSID, GHWCFG1-4, GRXFSIZ, GNPTXFSIZ, GNPTXSTS and DIEPTXF1-3 after the core reset and reports them; it writes none of the size registers and does not compare the configuration registers against expected values | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c, soc/rknanod/include/rknanod/usbotg.h |
| F.022001-29 | MUNIX's register header marks the size registers (GRXFSIZ / GNPTXFSIZ / DIEPTXFn) "never write" (decided in a MUNIX design review) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/usbotg.h (the size registers marked read only) |
| F.022001-30 | Interrupt line 5 (`usbc_int`), core A only; DMA: none; details in [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) | [V TRM] + [M REC:M3b] | RK-TRM-1.0 table 2-1; REC:M3b |
| F.A22001-1 | On the same DWC2 IP with dynamic FIFO sizing disabled, the FIFO size registers keep their power-on values and **cannot be changed** (other-SoC manual) | [S rel: RK312x OTG chapter] + [U for this core] | RK312X-OTG; test T.A2.627-W |
| F.A22001-2 | Gated or unpowered targets on this chip, three recorded cases, kept apart: (a) HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); (b) a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; (c) an APB block (I2C0) with its pclk gated lost a store silently and returned the old value, no stall. The USB core is an AHB slave: case (c) does not cover it; with `hclk_usbc` gated it may stall (as (b)) or read zeros [U] | [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] + [U] | REC:T35; REC:M3; REC:T22 |

## 3. Derivation
**D1. FIFO RAM map** [D from F.022001-17, F.022001-19]:
```
word   0 ................ 146 | 147 ............... 274 | 275 ... 290 | 291 ... 307
       RX FIFO (147 words)     | NP TX FIFO (128 words) | P TX FIFO 1 | unassigned
       shared by all OUT/SETUP | EP0 IN + every bulk IN | (16 words)  | (17 words)
```
Budget 147 + 128 + 16 = 291 of 308 words; 17 words (68 bytes) spare.

**D2. Fixed FIFOs force single buffering (proof).** Claim: a 512-byte high-speed bulk endpoint can have at most one packet in the
controller per direction, whatever software does. Assumptions: 308 words total [M]; dynamic sizing off [M GHWCFG2 bit 19 = 0; S
meaning]; the family's device RX-FIFO rule (two readings, FC-44): reading A, RX ≥ (4 × control EPs + 6) + (largest packet / 4 + 1) +
2 × OUT EPs + 1 with 3 OUT EPs = 10 + 129 + 6 + 1 = **146 words** ("147 leaves room for one packet"); reading B, (5 × control EPs + 8) +
(packet / 4 + 1) + 2 × OUT EPs + 1 with 2 OUT EPs (EP0 OUT + one bulk OUT) = **147** exactly ("the reset value is that formula for a
bulk-only device"; a second OUT endpoint breaks it by 2 words) [S DWC2-family programming rules reproduced for relatives; U for this
exact core]. Proof: under either reading the hardware's 147 words give room for exactly one 512-byte OUT packet with its status words (a
second needs 129 more: 275 > 147). TX: the NP TX FIFO is 128 words = one 512-byte packet. Even with dynamic sizing, two TX packets (256) +
RX (146) = 402 > 308. ∎ What would break it: nothing in sizing — a hidden dynamic-sizing ability (T.A2.627-W) changes only how the 17
spare words could be used; 17 words cannot hold a second packet either way. Reading B's warning (a second OUT endpoint breaks the formula)
is kept as a caution for any new class. The link-layer derivation lives in C9.02.01 The DWC2 as configured: FIFO layout, counters, queue, and why the RX FIFO is 147 words.

**D3. A class beyond mass storage is bounded by the fixed FIFO** [D from F.022001-16, F.A22001-1]. With isochronous OUT packets of up
to 1024 bytes the largest-packet term grows to 257 words, which does not fit 308 words beside a 128-word TX FIFO. With dynamic sizing off
the layout cannot be rewritten at all (F.A22001-1, [S rel]): a USB audio class on this controller must live inside RX 147 / NP TX 128 /
periodic TX 16 words: isochronous IN packets ≤ 64 bytes on the one periodic FIFO, OUT packets ≤ ~512 bytes through the shared RX FIFO.
At 125 µs microframes a 64-byte periodic IN packet per microframe is 512 KB/s (enough for 48 kHz 24-bit stereo = 288 KB/s, not for
192 kHz 24-bit stereo = 1.15 MB/s) [D, USB2.0 § 5.6]. This is the hardware input to the open decision on a USB audio class on the RKNanoD itself (C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline).

**D4. A host cannot reach memory by itself** [D from F.022001-5]: the core has no bus master, so everything an attached host does to
RAM goes through firmware code (control requests, CBWs/CDBs, OUT payloads): see § 8 and C11.03.08 USB host as a hostile input (and the player as a hostile device).

**D5. Shared TX FIFO** [D from F.022001-18 bit 25 = 0]: EP0 IN and every non-periodic IN endpoint feed one 128-word FIFO; only one IN
packet of any of them can wait at a time; the IN token learning queue (`DTKNQR1/2`) orders them. Throughput consequence: [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md).

**D6. Identity check and proof of life.** GSNPSID and GHWCFG1-4 are constants of the silicon [M] and all non-zero. A gated or held core
would read zeros or stale values or stall the bus (F.A22001-2); so reading GSNPSID = 0x4F54291A after the core reset both identifies
the core and proves its clock and reset are as intended (5 AHB loads; one suffices for the proof of life). The builder can check the same
constants against the ones the driver was compiled for.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022001-1 | Dynamic FIFO sizing is off: `GRXFSIZ`, `GNPTXFSIZ`, `DIEPTXFn` keep their reset layout (on the same IP they cannot be changed); no class may depend on rewriting them | F.022001-19, F.A22001-1, D2, D3 | 0 · 0 · 0 · 0 | a class that needs another layout does not work; a wrong layout (if writes took effect) corrupts FIFO contents | WORKING (until T.A2.627-W) | C9.02.01 The DWC2 as configured: FIFO layout, counters, queue, and why the RX FIFO is 147 words, C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline |
| R.022001-2 | The driver's counters, queue depths and FIFO sizes are this configuration's: at every start `GSNPSID` = 0x4F54291A and `GHWCFG1-4` = 0x40 / 0x0820CC42 / 0x01340480 / 0x09E04061 must be read and compared; a mismatch or a zero read (a core not clocked or held, F.A22001-2) refuses the start | F.022001-3, F.022001-15..18, F.A22001-2, D6 | 0 B · ~40 B [E] · 5 AHB loads per start · 0 | a driver running on assumptions that do not hold, or on a dead core | WORKING | [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md), C1.01.17 USB device controller |
| R.022001-3 | The core is slave-only: `GAHBCFG.DMAEn` (bit 5) must stay 0; HBstLen unused | F.022001-5 | 0 · 0 · 0 · 0 | undefined behaviour in a slave-only core | SETTLED (forced by F.022001-5) | C1.01.17 USB device controller |
| R.022001-4 | Host mode drops the pull-up and may ask the PHY to drive VBUS, and the board's VBUS/ID wiring is untraced: `GUSBCFG` bits 29/30, `HPRT0` and `GRF_UOC_CON1` bits 9/10 are never written, `GRF_UOC_CON2` bit 3 (ID pull-up) stays at its power-on 1 (at 0 the controller took itself for the host, measured: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-25), and after every core reset `GINTSTS.CurMod` (bit 0) = 0 is asserted (one read) | F.022001-24, § 5 E.022001-1 | 0 B · ~8 B · 1 AHB load per core reset · 0 | a device that drops its pull-up and may ask the PHY to drive VBUS ([A2.20.06 VBUS sensing](06-vbus-sensing.md)) | WORKING | C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset |
| R.022001-5 | The registers are read-modify-write (`DIEPCTLn`, `DCTL`, `GRSTCTL`) with no hardware arbitration and one shared RX FIFO: all controller registers, FIFO windows and IRQ 5 need a single owner; its handler only masks the line and signals it | F.022001-30 | 0 · 0 · 0 · 0 | lost configuration bits, racing FIFO pushes | WORKING | C1.01.17 USB device controller |
| R.022001-6 | Core B has no interrupt from the block and no clock authority over PD_LOGIC; with no MPU only placement keeps it and apps away | F.022001-30, § 8 | 0 · 0 · 0 · 0 | BadUSB (§ 8); clock-state hazards | WORKING | C11.03.08 USB host as a hostile input (and the player as a hostile device) |
| R.022001-7 | The controller can present any descriptors: they must be constants in the image, with only the classes the product declares | F.022001-10, § 8 | 0 · 0 · 0 · 0 | the controller can impersonate any USB device (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING | C9.02.06 The USB function set: fixed per image, in the manifest; no raw endpoint API; apps and a configured computer |
| R.022001-8 | `GUID`, `GGPIO`, `GI2CCTL`, `GPVNDCTL`, `GLPMCFG`, `GPWRDN`, `GDFIFOCFG`, `HPTXFSIZ`, `DVBUSDIS`, `DVBUSPULSE` belong to absent or integration-specific features: never written | F.022001-17, F.022001-18, F.022001-23 | 0 · 0 · 0 · 0 | undefined or integration-specific effects [U] | WORKING | C1.01.17 USB device controller |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022001-1 | Host mode entered by a bug: pull-up gone, host pull-downs on, possibly a VBUS drive request; `GRF_UOC_CON2` bit 3 (ID pull-up) must stay 1 for device mode; measured case: written 0, e.g. by restoring the TRM's reset value 0, it left USB dead until a power cut, the loader's too ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | detect by CurMod / ModeMis / ConIDStsChng and read-back of `UOC_CON1` and `UOC_CON2`; restore bit 3 = 1 and soft-reset the core; the board has no known 5 V source for VBUS and the USB-C CC wiring is unknown [U]; never enter host mode until the board is traced | T.A2.629-D; REC:T40 |
| E.022001-2 | An OTG adapter plugged in, if `USB_ID` is wired | the core could flip to host mode by IDDIG: unacceptable without host support; ID pull-up and IDDIG override stay untouched | T.A2.629-D |
| E.022001-3 | Core with a different configuration (another silicon revision, or a future RKNanoD board) | R.022001-2 refuses to start | — |
| E.022001-4 | Dynamic FIFO sizing secretly present | no change to D2's conclusion; R.022001-1 still holds | T.A2.627-W |
| E.A22001-1 | The core is started with `hclk_usbc` still gated or its reset held (a wrong id, a stray CRU store) | zeros or stale reads, or a bus stall (F.A22001-2): the GSNPSID read of R.022001-2 catches the first case before enumeration; the start stage keeps the gate state in the CRU shadow so the second does not happen | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022001-1 | Bigger FIFOs / double buffering | — | impossible (D2, F.A22001-1) | high | — | rejected (impossible): C9.02.01 The DWC2 as configured: FIFO layout, counters, queue, and why the RX FIFO is 147 words |
| O.022001-2 | Reuse the 17 unassigned FIFO words | nothing useful (68 bytes) | — | high | — | rejected (no gain) |

The throughput levers are in [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md) § 6, the power levers in [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) § 6.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022001-1 | the controller's mode (device → host) | stray write to `GUSBCFG` bit 29 or `UOC_CON1` bits 9/10, or `UOC_CON2` bit 3 written 0 (measured: REC:T40) (no MPU: any code on either core can form the address [M REC:T0, REC:M3]) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | CurMod = 1, ModeMis / ConIDStsChng interrupts, `UOC_CON1` / `UOC_CON2` read-back | restore the bit, core soft reset; across a reset the GRF keeps the wrong value, so the loader's USB stays dead until the 8 s cut ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | kernel-only addresses; R.022001-4 |
| C.022001-2 | FIFO layout | a write to the size registers (if it took effect) | packets corrupted, host CRC/data mismatch | core reset restores the hardware values [U: whether reset restores them] | R.022001-1 |
| C.022001-3 | nothing persistent | the block holds no persistent state | — | — | — |

Data-path corruption (FIFO overrun, flushes) is in [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md) § 7; state corruption in [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) § 7.

## 8. Protection and security
**What a bug or hostile app on the player can reach.** No MPU [M REC:T0, REC:M3], no peripheral privilege check [M REC:T34: no block refused an unprivileged read] [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter)]: any code that forms
0x60080000 controls the controller; the weakest path is core-B code, trusted and able to write every byte. The most serious threat is
**impersonating another USB device to the attached computer ("BadUSB")** [D]: re-enumerate as a HID keyboard and type commands into the
computer, or as a network adapter; the victim is another machine, and what it types there persists there (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: apps never get USB
access (confinement / checker, C5.03.01 The checker in the kernel: passes, tables, where it runs); the USB driver is in the permanent base; descriptors are image
constants (R.022001-7). Cost: none beyond confinement. Residual: a kernel bug or core-B code still reaches it. Denial of service, bus
hangs and VBUS hazards: [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) § 8, [A2.20.06 VBUS sensing](06-vbus-sensing.md) § 8; clock hazard: [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) § 8.

**What the attached computer can reach.** No direct memory access: the core has no bus master (D4). Everything goes through firmware
parsing — control requests (descriptors, SET_ADDRESS, class requests), CBWs and SCSI CDBs, OUT payloads. Defence: every field
range-checked before use (today's mass-storage service checks CBW length, LUN and block range, and is fuzzed on the host); stock lacks CBW
case checking. Timing / volume attacks (floods of resets or malformed requests) cost only CPU in the owner task, bounded by the service guard
([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md)). Threat model: C11.03.08 USB host as a hostile input (and the player as a hostile device); vendor reboot path: C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022001-1 | T.A2.627-W: with the core idle and flushed, write `GRXFSIZ` = 0x90, read back, restore 0x93 | reads 0x93 (fixed) | reads 0x90: sizing is dynamic despite GHWCFG2; D2 still holds | F.A22001-1, E.022001-4; D3's bound for that decision |
| Q.022001-2 | T.A2.629-D: read `GOTGCTL.ConIDSts` with an OTG adapter plugged | stays 1 (B-device) | 0: the ID pin is wired; an OTG adapter would flip the core to host mode | E.022001-1/2, R.022001-4 |
| Q.022001-3 | T.A2.628-W: read 0x60080000 + 0x20000 with the core idle after a known FIFO push | the pushed word appears (direct-RAM window present) | zeros or a stall | F.022001-26; a debug aid only |
| Q.022001-4 | none (documentation only): meaning of GHWCFG4 bit 6 (hibernation) and 29:26 in shared mode on 2.91a | — | — | F.022001-18; no constraint depends on it |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — block list; [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) — the 256 KiB window; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 5; [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) — none for USB; [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md);
  [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../../physics/04-buses-and-signals/06-usb-hs-fs-signalling.md) — the physics.
- Down: C9.02.01 The DWC2 as configured: FIFO layout, counters, queue, and why the RX FIFO is 147 words; C9.02.06 The USB function set: fixed per image, in the manifest; no raw endpoint API; apps and a configured computer; C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline; C1.01.17 USB device controller — driver contract; [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md) — door operation 6 starts and stops core and PHY per VBUS session.
- Sideways: [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md); [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md); [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md); [A2.20.05 The 0x6009_0000 "DISPLAY2" window](05-display2-window.md) — window 15; [A2.20.06 VBUS sensing](06-vbus-sensing.md);
  [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../../board/03-alc5686-usb-audio/01-identity-and-role.md) and [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) — the other USB chip and the switch; C11.03.08 USB host as a hostile input (and the player as a hostile device); R3.00.12 Register index.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch14 (pp. 280-283), ch14.1.1, ch14.2.1-14.2.3, fig. 14-1; fig. 2-1; tables 2-1, 2-2, 5-1; p. 92 (GRF USB PHY text).
- RK-DS-1.8 — LFBGA121 ball list.
- USB2.0 — ch8 (protocol layer), § 5.6 (isochronous bandwidth), § 7.1.5 (pull-up / pull-down).
- RK312X-OTG — same DWC2 IP on another SoC: fixed FIFO sizes with dynamic sizing off; register names ([S rel]).
- DWC2-public — public DWC2-family register headers (offsets, bit names; facts only) and public vendor address maps for the direct FIFO window.
- STOCK-V1.7.8 — register use (what is never touched), overlays.
- MUNIX@8e4d7b4 — soc/rknanod/usb/usbd.c, soc/rknanod/include/rknanod/usbotg.h.
- REC:M13a (R1 2026-12-21, R2 2026-12-22), REC:M3b, REC:T34, REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T22 (2027-01-01), REC:T35 (2027-01-01), REC:T40 (2027-01-01).
