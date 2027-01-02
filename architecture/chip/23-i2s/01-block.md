# A2.23.01 I2S block (I2S0 / I2S1)

> A2.23.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What are the two I2S blocks at register level, what do they raise, which DMA requests do they drive, and what does a stray store do?
Two identical Rockchip I2S/PCM controllers (I2S0 at 0x4002_0000, I2S1 at 0x4003_0000), each with a 32 × 32-bit TX FIFO, a 32 × 32-bit RX
FIFO, a clock generator (MCLK → SCLK → LRCK) and master/slave transmitter and receiver, on the PD_LOGIC APB (the TRM also calls it AHB).
Each raises one combined level interrupt (I2S1 = line **32**, I2S0 = line **33**, inverted order) and drives DMAC1 requests 0-3; DMAC2
cannot serve it. On the AP30 **I2S1 is the only digital audio output** (master, I2S normal, 32-bit slots, 64 SCLK per frame, DMAC1
channel 5 on request 2); **I2S0 is unused** (a test image borrowed it once to capture the internal ADC). No I2S interrupt is used. Every
register except the self-clearing CLR is a plain read-modify-write register, so the hardware forces one writer. The block is a bus slave
only: it cannot reach memory, but a stray store can stop, retune, swap or inject noise into the audio stream. Status: facts SETTLED by the
TRM, the stock image and device records; rules WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022301-1 | Bases: I2S0 0x40020000, I2S1 0x40030000, 64 KiB window each | [V TRM] | RK-TRM-1.0 fig. 2-1 p. 17 |
| F.022301-2 | TRM chapter 13, printed pp. 262-279; pins ch13.5 pp. 276-277 | [V TRM] | RK-TRM-1.0 ch13 |
| F.022301-3 | IP = Rockchip I2S/PCM controller of the `rockchip,rk3066-i2s` register family (TXCR/RXCR/CKR/FIFOLR/DMACR/INTCR/INTSR/XFER/CLR, data at +0x24/+0x28); `XFER` bit 2 (LRCK sync) is RKNanoD-only | [V TRM] + [S Linux rockchip_i2s register layout] | RK-TRM-1.0 ch13.4 |
| F.022301-4 | **TRM conflict on the bus:** fig. 1-1 (p. 16) and fig. 13-1 show the block on the PD_LOGIC **APB**; ch13.1.1 and 13.2 call it an "AHB bus interface". The measured access cost is an APB cost (≈ 2 pclk) | [V TRM] (both readings) + [M REC:T10 2026-12-21] | RK-TRM-1.0 fig. 1-1, fig. 13-1, ch13.1.1, ch13.2; REC:T10 |
| F.022301-5 | Power domain PD_LOGIC (VD_LOGIC), which is off in the chip's sleep mode: no playback in sleep | [V TRM] | RK-TRM-1.0 table 5-1 |
| F.022301-6 | AP30 use: **I2S1 USED**, the only audio path to the DAC: master, I2S normal, 32-bit slots, 64 SCLK per frame, 24 significant bits, DMAC1 channel 5, request 2 | [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M7b, REC:T10, REC:M3b] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/player/player.c |
| F.022301-7 | **I2S0 UNUSED** by stock (never set up for receive, `GRF_IOMUX_CON` bit 12 never set); test images used it once as the slave receiver of the internal ACODEC ADC | [V stock V1.7.8] + [M REC:M7c, REC:M7d] | STOCK-V1.7.8; REC:M7c; REC:M7d |
| F.022301-8 | Two instances with identical register sets; I2S0 can be routed to the internal ACODEC (`GRF_IOMUX_CON[12]` = 1) or to pads; I2S1 has two pad groups A/B (`GRF_IOMUX_CON[13]`) | [V TRM] | RK-TRM-1.0 ch13.5 |
| F.022301-9 | Each instance: one 32-bit × 32-entry TX FIFO, one 32-bit × 32-entry RX FIFO, a clock generator dividing the input master clock `MCLK_I2S` into SCLK and LRCK, a transmitter and a receiver (each master or slave), a DMA/interrupt "system interface" | [V TRM] | RK-TRM-1.0 ch13.1-13.2 pp. 262-263 |
| F.022301-10 | Up to **192 kHz** sample rate ("Support up to 192kHz"); separate TX and RX LRCK, optionally synchronised by `XFER[2]`. Any higher rate (352.8 / 384 / 768 kHz) is beyond the TRM's stated range | [V TRM] + [D] | RK-TRM-1.0 ch13.1.1 |
| F.022301-11 | Pads: I2S1A = GPIO1_0 (I2S1A_CLK = MCLK out), GPIO1_1, GPIO1_2, GPIO1_3 on mux 1; GPIO1_4 = I2S1A_SDI, which on the AP30 is the **amplifier enable**; GPIO1_A1/A2 (SCLK/LRCK) default pull "down". I2S1B = GPIO0_0..0_4 = the SD NAND controller's pins (EMMC PWREN/CLK/CMD/D0/D1). I2S0 pads = the GPIO0_11..0_15 group (GPIO0_11 = microSD detect, GPIO0_13 = 3.5 mm detect on the AP30). Stock muxes GPIO1_0..1_3; today's driver muxes GPIO1_1..1_3 only | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch13.5; MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c |
| F.022301-12 | Register clock `pclk_i2s1` = pclk_logic_pre → CLKGATE8[2]; `pclk_i2s0` → CLKGATE8[1]. (The MCLK path is in [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md).) | [V TRM] | RK-TRM-1.0 pp. 45-46, fig. 3-4 p. 23 |
| F.022301-13 | Soft resets: `CRU_SOFTRST0_CON` bit 3 = I2S0, bit 4 = I2S1 (ids 3 / 4), write-masked, 1 = held in reset | [V TRM] | RK-TRM-1.0 pp. 48-49 |
| F.022301-14 | The block reset clears every register to the table's reset values; whether it also empties the FIFOs is not stated | [V TRM] + [U] | RK-TRM-1.0 ch13.4; test T.A2.650-W |
| F.022301-15 | `CLR` is a self-clearing clear of the SCLK-domain logic; it does not touch the APB-side registers | [V TRM] | RK-TRM-1.0 ch13.4 CLR |
| F.022301-16 | Access cost from core A: APB load ≈ 4.1 cycles at 48 MHz and 15.5 at 200 MHz, store 3.6 / 15.5: ≈ 2 pclk (+≤ 1 hclk) = 80 ns at pclk 25, ≈ 56 ns at pclk 36 [D]. From core B: load 8.7-12.4 cycles | [M REC:T10 2026-12-21, 48 / 200 MHz] + [D] | REC:T10 rows R1/R2 |
| F.022301-17 | I2S0 and I2S1 lie in the Cortex-M3 peripheral bit-band region (0x40000000-0x400FFFFF): alias = 0x42000000 + (addr − 0x40000000)·32 + bit·4, e.g. I2S1 `XFER.TXS` = 0x42600380; a bit-band write is a locked read-modify-write of the whole word | [V Arm] + [D] | ARM-M3-TRM-r2p0 § 4.2, table A-8 |
| F.022301-18 | Interrupt lines: **I2S1 → 32** (`i2s1_int`), **I2S0 → 33** (`i2s0_int`), level, active high, not programmable; each line is the OR of four sources | [V TRM] | RK-TRM-1.0 table 2-1, ch13.1.1 |
| F.022301-19 | Whether lines 32/33 also reach core B's NVIC is not measured (the routing record showed only lines 6, 11, 12, 19, 20 on core B) | [U] + [M REC:M3b] | REC:M3b; test T.02.056-W |
| F.022301-20 | Interrupt sources (INTSR, enables in INTCR): bit 0 **TXEI** = TX FIFO level ≤ TFT, a *level* (clears only when the FIFO is filled above TFT or TXEIE is cleared; not a latched event); bit 1 **TXUI** = TX underrun, sticky, cleared by writing 1 to INTCR[2] TXUIC; bit 16 **RXFI** = RX level ≥ RFT + 1, level, cleared by reading the FIFO; bit 17 **RXOI** = RX overrun, sticky, cleared by INTCR[18] RXOIC | [V TRM] | RK-TRM-1.0 pp. 273-275 |
| F.022301-21 | DMA requests, DMAC1 only: 0 = I2S0 TX, 1 = I2S0 RX, 2 = I2S1 TX, 3 = I2S1 RX, high level. DMAC2 has no I2S request (its only requests are HIFIACC's) | [V TRM] | RK-TRM-1.0 table 2-2 |
| F.022301-22 | Stock uses no I2S interrupt: `INTCR` = 0x01F00100 (thresholds only, every enable 0); progress comes from DMAC1's block interrupt (line 6) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022301-23 | Today's driver sets TXUIE only so that INTSR latches underruns; NVIC line 32 stays off; the player polls the flag on its tick, counts and clears it | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c; services/player/player.c |
| F.022301-24 | All registers 32-bit, word access. "Gated" fields: the TRM says they "can be written only when" the named XFER bit is 0; whether the hardware ignores such a write otherwise is untested | [V TRM] + [U] | RK-TRM-1.0 ch13.4.1 pp. 265-266; test T.A2.649-W |
| F.022301-25 | 0x000 **TXCR** reset 0x0000000F RW: 22:17 RCNT (RJ slave TX delay, gated XFER[0]); 16:15 CSR "must be 00"; 14 HWT (16-bit packing: 0 = two samples per word, low = left; 1 = one sample in the low half; gated); 12 SJM (16-31-bit data: 0 right-justified, 1 left-justified in the word; gated); 11 FBM (0 MSB first); 10:9 IBM (0 I2S, 1 LJ, 2 RJ, 3 reserved; gated); 8:7 PBM (PCM delay 0-3); 5 TFS (0 I2S, 1 PCM); 4:0 VDW (n → n + 1 bits, 15..31; 0-14 reserved) | [V TRM] | RK-TRM-1.0 ch13.4.2 |
| F.022301-26 | 0x004 **RXCR** reset 0x0000000F RW: as TXCR without RCNT/CSR, gated by XFER[1] | [V TRM] | RK-TRM-1.0 ch13.4.2 |
| F.022301-27 | 0x008 **CKR** reset 0x00071F1F RW: 27 MSS (0 master: SCLK/LRCK are outputs; 1 slave); 26 CKP (0 = drive on falling, sample on rising); 25 RLP, 24 TLP (LRCK polarity); 23:16 MDIV; 15:8 RSD, 7:0 TSD (n → n + 1 SCLK per frame, 31..255; 0-30 reserved). Write gate printed as "XFER[1] **or** XFER[0] is 0" (TRM ambiguity: with "or", CKR is writable while TX runs if RX is stopped) | [V TRM] + [D] | RK-TRM-1.0 pp. 270-272 |
| F.022301-28 | 0x00C **FIFOLR** reset 0 RO: 29:24 RFL, 5:0 TFL (entries) | [V TRM] | RK-TRM-1.0 ch13.4.2 |
| F.022301-29 | 0x010 **DMACR** reset 0x001F0000 RW: 24 RDE; 20:16 RDL; 8 TDE; 4:0 TDL (semantics in [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md)) | [V TRM] | RK-TRM-1.0 p. 273 |
| F.022301-30 | 0x014 **INTCR** reset 0 RW with write-only bits: 24:20 RFT; 18 RXOIC (W1C, WO); 17 RXOIE; 16 RXFIE; 8:4 TFT; 2 TXUIC (W1C, WO); 1 TXUIE; 0 TXEIE | [V TRM] | RK-TRM-1.0 pp. 273-274 |
| F.022301-31 | 0x018 **INTSR** reset 0 RO: 17 RXOI, 16 RXFI, 1 TXUI, 0 TXEI | [V TRM] | RK-TRM-1.0 p. 275 |
| F.022301-32 | 0x01C **XFER** reset 0 RW: 2 LRCK sync TX/RX; 1 RXS; 0 TXS | [V TRM] | RK-TRM-1.0 ch13.4.2 |
| F.022301-33 | 0x020 **CLR** reset 0 RW self-clearing: 1 RXC, 0 TXC (write 1 to clear the SCLK-domain logic) | [V TRM] | RK-TRM-1.0 ch13.4.2 |
| F.022301-34 | 0x024 **TXDR** WO: next TX FIFO word; 0x028 **RXDR** RO: RX FIFO word. TX at +0x24 proven by stock and today's playback (DMA destination 0x40030024); RX at I2S0 + 0x28 measured (≈ 48 kHz data) | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M7c] | RK-TRM-1.0 pp. 266, 276; MUNIX@8e4d7b4 soc/rknanod/i2s/include/munix/rk_i2s.h |
| F.022301-35 | **TRM conflict on the data offsets:** the register summary places TXDR at 0x400-0x7FC and RXDR at 0x800-0xBFC; the detail pages give 0x24 / 0x28. The windows are unverified and unused (today's I2S0 test receiver probes both and picks the one whose read takes a word out; the capture settled on 0x28). Reserved offsets: never accessed, behaviour unknown | [V TRM] (both readings) + [V munix@8e4d7b4] + [M REC:M7c] + [U] | RK-TRM-1.0 ch13.4.1 vs pp. 266/276; MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c; test T.A2.651-W |
| F.022301-36 | **TRM conflict on channels:** features say 2-channel; the transmitter text says "up to 7.1 channel"; the flowcharts say "(8 channel)"; CSR "must be 2'b00" while DMACR/INTCR text refers to TXFIFO1-3 for CSR = 01..11. Treated as 2-channel | [V TRM] + [D] | RK-TRM-1.0 pp. 262-279 |
| F.022301-37 | The register notes say "x = 1, 2" while the instances are I2S0/I2S1 (TRM typo) | [V TRM] | RK-TRM-1.0 p. 266 |
| F.022301-38 | **TRM conflict on the group select:** ch13.5 says `GRF_IOMUX_CON[13]` selects I2S1 group A/B; the GRF register table marks bits 15:13 reserved. Stock writes bit 13 (with its mask) = 0; group A works at 0 = reset | [V TRM] (both readings) + [V stock V1.7.8] + [M REC:M7b] | RK-TRM-1.0 p. 96 vs p. 276 |
| F.022301-39 | Stock register values: TXCR = RXCR = 0x401F on the AP30 (HWT set, no effect at 32 bits); CKR master 0x00073F3F / 0x00033F3F / 0x00013F3F by rate, slave 0x08007CBA; INTCR 0x01F00100; DMACR sets the TX or RX DMA enable and level; XFER starts TX, RX or both by mode | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022301-40 | Today's register values: TXCR = bits − 1 = 0x1F (VDW 31, SJM 0, HWT 0, MSB first, I2S normal); RXCR left at reset on I2S1; DMACR 0x110 (TDE, TDL 16, set by the player); INTCR TXUIE \| TXUIC; CKR = MDIV from MCLK / (64 · fs), TSD = RSD = 63; I2S0 test receiver CKR 0x08003F3F | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c; services/player/player.c |
| F.022301-41 | Stock touches the blocks from 12 (0x4002xxxx) and 32 (0x4003xxxx) register accesses, all inside its I2S routines of the resident section | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022301-42 | XFER, TXCR, CKR, DMACR, INTCR have no write mask (RMW registers); DMAC1's channel registers are RMW too; the CRU bits of the I2S are write-masked | [V TRM] | RK-TRM-1.0 ch13.4, ch3.7 |
| F.022301-43 | The I2S system interface is a bus **slave** with DMA request lines; the block has no master port and cannot read or write memory | [V TRM] | RK-TRM-1.0 ch13 |
| F.022301-44 | Ownership as recorded in the ownership table: I2S1 with CLKSEL3, MODE_CON[5] and the ACODEC PLL to the audio-out owner, clocks via the clock manager on its behalf, line 32 off (DMA-driven), request 2 via the DMAC1 service on channel 5; I2S0 = boot-time keep-off, line 33 off, no request, unused | [D] | [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) |
| F.022301-45 | Headphone (un)plug while playing has no effect on the I2S (both jacks are driven in parallel after the DAC) | [M REC:M7b] | REC:M7b |
| F.A22301-1 | A gated APB block on this chip lost a store silently and returned the old value, no stall (measured on I2C0 behind the same APB bridge); with PD_HIGH off, reads returned 0. So neither a gated `pclk_i2s1` nor a block held in reset shows as an error: only a read-back of a non-zero value just written proves the block is clocked and out of reset | [M REC:T22 2027-01-01, I2C0] + [M REC:T35 2027-01-01] + [D for I2S] | REC:T22; REC:T35 |

## 3. Derivation
**D1. TXEI is a level, so enabling it without a feeder is a storm.** TXEI is asserted while TFL ≤ TFT [F.022301-20]; the line is
level-sensitive [F.022301-18]. A handler can only make it go away by writing data into TXDR or by clearing TXEIE. With the NVIC line on
and no DMA filling the FIFO, the handler re-enters at once after every return (entry + exit ≈ 21.0 cycles at 48 MHz, 26.0 at 200 MHz
[M REC:T10 row C2]): an interrupt storm that starves every lower priority and livelocks core A; the watchdog fires only if its kicker is
starved [D]. Hence R.022301-4. Class of fault: C10.05.05 Interrupt storms: the breaker.

**D2. W1C and the write buffer.** TXUIC/RXOIC are write-only W1C bits [F.022301-30]. The clearing store may still sit in the write
buffer at exception return, so a level line could still be high and the handler re-enter once [D, same argument as for the TIMER
([A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md)) and the PWM ([A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) D5)]. This matters only if a future driver enables TXUIE *with* line 32 on; today the flag is polled.

**D3. Bit-band on I2S registers.** A bit-band write is a locked RMW of the whole word [F.022301-17]. On INTCR it rewrites the W1C bits
with the value they read, which is 0 (write-only bits read 0): harmless. On TXDR it is a *store of a whole word*: one extra FIFO word
(the channel-swap mechanism of [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) D4). On XFER/CKR/TXCR it is an ordinary RMW that races any other writer of the word [D].
Hence R.022301-5.

**D4. Unaligned or byte stores to TXDR.** The peripheral region is Device memory; an unaligned word store is split into byte or
halfword bus writes, and each write to TXDR pushes one FIFO entry [D; Device memory per ARM-M3-TRM-r2p0 table 4-2]. Result: several
partial words in the FIFO, i.e. an odd word count (channel swap) plus garbage samples. Only aligned word stores are legal (the DMA does that).

**D5. One writer, traced.** (a) XFER/TXCR/CKR/DMACR/INTCR are RMW without a write mask [F.022301-42]: two writers lose each other's
bits. (b) The only DMA engine with I2S requests is DMAC1 [F.022301-21], a core-A-domain block whose channel registers are also RMW.
(c) The I2S1 clock and the I2S0 capture path share the one ACODEC PLL, one frequency family at a time ([A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md)): whoever
retunes the PLL must control every consumer's start and stop. (d) The CRU bits are write-masked [F.022301-42], so the I2S's CRU bits can be
written without racing the clock manager. So the hardware forces a single writer of I2S1 + its DMAC1 channel + CLKSEL3 + MODE_CON[5] + the
ACODEC PLL registers; which driver that is, is decided in C1.01.19 Sound port (I2S1). Today that writer is the player service on core A; core B
only writes PCM into the ring the DMA reads [V munix@8e4d7b4].

**D6. Readback cost.** A periodic comparison of XFER, CKR, TXCR, DMACR with the driver's shadow is 4 APB loads ≈ 8 pclk = **0.32 µs at
pclk 25, ≈ 0.22 µs at pclk 36** per check [D from F.022301-16]; with the DMA-progress check (2 loads, [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) D6) ≈ 0.5 µs
every 10 ms at pclk 25, i.e. 0.005 % of core A.

**D7. Level of a "loud" fault.** What a stray I2S write can do to the ear is bounded by the DAC's digital volume, applied after the I2S
inside the DAC ([A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) D6 gives the numbers on the AES17 scale): the I2S rows are ear-safety issues only at high volume settings, and the
volume cap (C7.09.02 Start limit mechanism: the start clamp and the crash flag) is part of the defence (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

**D8. A set-up that did not take.** If `pclk_i2s1` were gated or SOFTRST0[4] still held, the configuring stores would vanish and the
read-back would show the reset value or 0 [F.A22301-1]; nothing traps. The reset values of TXCR (0x0000000F) and CKR (0x00071F1F) are
non-zero and differ from the written values (0x1F, 0x0003_3F3F etc.), so one TXCR load after the configuring store decides it: cost
1 APB load ≈ 80 ns at pclk 25, ≈ 56 ns at pclk 36 [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022301-1 | The stream registers, DMAC1's channel registers and the ACODEC PLL are RMW and shared by one clock family: I2S1, its DMAC1 channel, CLKSEL3, MODE_CON[5], CLKGATE1[0..3], CLKGATE8[2], SOFTRST0[4] and the ACODEC PLL registers need one writer on core A; core B writes only the PCM ring | D5, F.022301-42/44 | 0 · 0 · 0 · 0 | lost RMW updates, PLL retuned under a running consumer | WORKING | C1.01.19 Sound port (I2S1) |
| R.022301-2 | I2S0's pads carry microSD and jack detect: I2S0 stays held in reset (SOFTRST0[3]), clocks gated, `GRF_IOMUX_CON[12]` = 0, pads never muxed to I2S0; a test image may borrow it with the ACODEC | F.022301-7, F.022301-11 | 0 · ~8 B · 2 CRU stores once · removes idle clock power | detect lines fight an I2S output; wasted clock power | WORKING | C1.01.21 Unused blocks: the keep-off policy and the reasons, [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) |
| R.022301-3 | I2S1B is the SD NAND bus: `GRF_IOMUX_CON[13]` stays 0 and GPIO0_0..0_4 never take the I2S mux | F.022301-11, F.022301-38 | 0 · 0 · 0 · 0 | internal storage bus broken mid-transfer | SETTLED (forced by F.022301-11) | [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) |
| R.022301-4 | TXEI and RXFI are levels: TXEIE and RXFIE are never set; NVIC lines 32/33 stay disabled; underruns are observed by polling the latched TXUI | D1, F.022301-20/23 | 0 · 0 · 1 APB load per tick · 0 | interrupt storm, core-A livelock | WORKING | [B3.02.07 First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over](../../startup/04-first-set-up/07-interrupts-vectors-debug.md), C1.01.19 Sound port (I2S1) |
| R.022301-5 | Every TXDR write pushes one FIFO entry: no bit-band access to I2S registers; TXDR only through the DMA with aligned word stores; the CPU never writes TXDR while a stream runs | D3, D4 | 0 · 0 · 0 · 0 | permanent L/R swap, clicks up to full scale | WORKING | C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block |
| R.022301-6 | A W1C clear may still be in the write buffer at exception return: clears (TXUIC/RXOIC) by a word store, read back before returning if ever done from a handler | D2 | 0 · ~4 B · 1 APB load · 0 | one spurious re-entry | WORKING | C1.01.19 Sound port (I2S1) |
| R.022301-7 | GPIO1_4 (I2S1A_SDI) is the amplifier enable: the I2S set-up never claims it | F.022301-11 | 0 · 0 · 0 · 0 | amp off abruptly (pop, silence) | SETTLED (forced by F.022301-11) | [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) |
| R.022301-8 | No register reports a stray change: XFER, CKR, TXCR, DMACR must be compared with a shadow periodically (≈ 0.32 µs at pclk 25) together with the DMA-progress check of [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) R.022304-6 | D6 | ~16 B · ~60 B · 4 APB loads per 10 ms · 0 | stray format/clock change heard until the next restart | WORKING | C10.05.03 Configuration scrubbing |
| R.022301-9 | No MPU: the I2S0/I2S1 windows (0x40020000-0x4003FFFF) and their bit-band aliases must be kernel-only addresses for the checker and the VM | F.022301-17, § 8 | 0 run time · checker table entries · 0 · 0 | DoS, pitch change, full-scale noise into the DAC (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING | C5.03.01 The checker in the kernel: passes, tables, where it runs |
| R.022301-10 | I2S1 = line 32, I2S0 = line 33 (inverted): lines are indexed by table, not by 32 + instance | F.022301-18 | 0 · 0 · 0 · 0 | wrong line enabled | SETTLED (forced by table 2-1) | [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| R.022301-11 | The summary windows are unverified: only the detail-page data offsets (TXDR 0x24, RXDR 0x28) are used; the summary windows and reserved offsets are never accessed | F.022301-34/35 | 0 · 0 · 0 · 0 | unknown | WORKING | C1.01.19 Sound port (I2S1) |
| R.022301-12 | With `pclk_i2s1` (CLKGATE8[2]) gated, stores are lost and reads return old values (APB precedent, F.A22301-1): the gate stays open while DMAC1 channel 5 is live or any core may touch the block | § 7 C.022301-5 | 0 · 0 · 0 · 0 | DMA words lost silently, a stalled or garbled stream; configuration silently not applied | WORKING | C4.02.07 Gate masks |
| R.A22301-1 | A set-up store that did not land gives no error (F.A22301-1): every I2S set-up is confirmed by reading back a non-zero value just written (TXCR after the format store) before the stream starts | D8 | 0 · ~8 B · 1 APB load per set-up (≈ 80 ns at pclk 25) · 0 | a stream "started" on a block that is gated or in reset: silence with no error | WORKING | C1.01.19 Sound port (I2S1) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022301-1 | TXEIE enabled by mistake with line 32 on | never happens by R.022301-4; if it does: the storm ends only when the watchdog fires or TXEIE is cleared | — |
| E.022301-2 | Bit-band write to an I2S register | forbidden (R.022301-5): on INTCR harmless, on TXDR it injects a word | — |
| E.022301-3 | Two writers of CKR/TXCR (driver + a test) | one writer (R.022301-1) | — |
| E.022301-4 | XFER bit 2 set | syncs TX/RX LRCK; harmless for TX-only; not needed on the AP30 | — |
| E.022301-5 | Unaligned or byte store to TXDR | never (D4) | — |
| E.022301-6 | Register write while the block is held in SOFTRST0 | expected ignored (F.A22301-1 pattern); the driver releases reset before configuring and reads back (R.A22301-1) | T.A2.650-W |
| E.022301-7 | Headphone (un)plug while playing | none on the I2S [M REC:M7b] | — |
| E.022301-8 | Access to a reserved offset (0x2C-0x3FC, summary windows) | never (R.022301-11) | T.A2.651-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022301-1 | Poll TXUI at the audio driver's tick instead of enabling the I2S interrupt | no interrupt entry per underrun; no storm risk | 0 · ~12 B · one APB load per tick (80 ns at pclk 25) · 0 | high | — | adopted: C1.01.19 Sound port (I2S1) (done today) |
| O.022301-2 | Readback only of the four registers that change the stream (XFER, CKR, TXCR, DMACR) | 0.32 µs per check at pclk 25 instead of a full-block scan | 16 B shadow · ~60 B · 4 loads · 0; misses INTCR changes (harmless: enables unused) | high | — | adopted: C10.05.03 Configuration scrubbing |

Block-level optimisations of the frame, the FIFO and the start path are in [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) § 6, [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) § 6 and [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) § 6.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022301-1 | stream register state (XFER, CKR, TXCR, DMACR, INTCR) | a stray store (no MPU: any code on either core can form 0x4003xxxx) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | readback against the shadow (R.022301-8) | stream restart: mute → stop → re-init → start, ~20 ms | kernel-only addresses (R.022301-9) |
| C.022301-2 | FIFO word alignment (L/R order) | a stray store to TXDR or its bit-band alias: one extra word enters; from then on left and right are swapped while the FIFO never runs dry, plus one sample of arbitrary value (a click up to full scale) [D] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | not visible in any register; only audible | heals at the next underrun (an underrun re-aligns to the left slot [M REC:T10 2026-12-21]) or restart | R.022301-5, R.022301-9 |
| C.022301-3 | interrupt service | `INTCR.TXEIE` = 1 with line 32 enabled: uncleared level → storm, lower priorities starved, core-A livelock (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | IRQ rate counter | watchdog; clear TXEIE | R.022301-4 |
| C.022301-4 | amplifier enable | `GRF_GPIO1A_IOMUX` GPIO1_4 → mux 1 (I2S1A_SDI): the output becomes an input with its pull-down → amp off abruptly (pop, silence) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | GPIO/mux readback | restore the mux | R.022301-7; GRF writes kernel-only ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md)) |
| C.022301-5 | bus progress / stream | `CRU_CLKGATE8[2]` (pclk_i2s1) = 1: by the APB precedent (F.A22301-1) core stores are lost and loads return old values without a stall; DMA writes to TXDR are lost the same way, so the FIFO is not refilled and the stream underruns or stops; whether the request line or the DMAC channel then hangs is [U] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | XFER/TXCR readback shows nothing (old values); DMA progress check; underrun count | ungate + restart | R.022301-12; CRU kernel-only |
| C.022301-6 | internal storage transfer | I2S1 routed to its other pad set, the SD NAND controller's pins: the storage bus is broken mid-transfer, possible torn write (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** I2S1's outputs then drive against the SD NAND's lines, which can damage the pads, and a write broken mid-way can leave the internal flash torn. | storage errors ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md)) | storage re-init; data maybe not | R.022301-3; GRF kernel-only |
| C.022301-7 | I2S0 source selection | `GRF_IOMUX_CON[12]` flip: harmless for I2S1; switches I2S0's source for a capture user (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | rewrite | I2S0 untouched (R.022301-2) |
| C.022301-8 | nothing persistent | the block holds no state across a power cycle | — | — | — |

Consequences of wrong framing/clock values are in [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) § 7; threshold faults in [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) § 7; start/stop controls
in [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) § 7. PCM ring and descriptor corruption belong to the pipeline: C7.13.01 Audio corruption, C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block.

## 8. Protection and security
**Reach.** Any code on either core that can form 0x4002xxxx/0x4003xxxx or the bit-band aliases [F.022301-17] (no MPU [M REC:T0, REC:M3], no peripheral
privilege [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter)]; no block refused an unprivileged read on the device [M REC:T34]); core-B code is the weakest path and reaches every byte. **What it can do:** stop audio (a stray XFER = 0 by an
app stalled the stream for good in the emulator attack study [S emulator study]), retune it, swap channels, or inject full-scale noise into
the DAC (rows in [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) § 7) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). **What it cannot do:** the I2S is a slave with request lines only [F.022301-43]; it is not a path to
memory, secrets or code, and nothing persists past a restart. **Ear safety:** the worst I2S-only attack is full-scale noise at the I2S;
its acoustic level is bounded by the DAC volume on I2C1 (an app raised that too in the same study, +40 dB), so the cap must be enforced
where I2C1 is owned (C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back, C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit); the I2S readback (R.022301-8) catches
format changes within one check period. **Defences and cost:** (1) no app access to APB peripherals at all (the software address rules,
R.022301-9; the only real protection, zero run-time cost; attacker classes C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix); (2) readback + DMA-progress
check ≈ 0.5 µs per 10 ms at pclk 25 (detection, not prevention); (3) the silencing line owned by the kernel and set in the panic path
([B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md)); (4) CRU/GRF writes kernel-only. **Residual:** a kernel bug or core-B code (trusted, can write every byte)
still reaches the block.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022301-1 | T.A2.649-W (trial image): during a −40 dBFS 1 kHz tone at 48 kHz write CKR with MDIV 1 (separately TXCR with VDW 15) once, read back | readback unchanged, pitch and level unchanged | readback shows the new value, or the pitch doubles / noise appears | whether the TRM write gate protects the framing registers (F.022301-24/27; [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) § 7) |
| Q.022301-2 | T.A2.651-W: XFER = 0, write 4 words to 0x40030400, read TFL | 4 (the summary is right) | 0 (only 0x24 decodes) | F.022301-35, R.022301-11 |
| Q.022301-3 | T.02.056-W: core B enables line 32; core A sets TXUIE and starts XFER with an empty FIFO; core B reads its ISPR | no prediction from documents [U]; pending on core A | — (either answer settles it) | F.022301-19; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| Q.022301-4 | T.A2.652-W: storage idle, tone playing on group A, set `GRF_IOMUX_CON[13]` = 1 with GPIO0A muxes untouched | no audible change (pad routing comes from the per-pin mux) | sound stops (the bit routes the block) | F.022301-38; C.022301-6 severity |
| Q.022301-5 | T.A2.650-W: XFER = 0, CPU-write 10 words to TXDR, read TFL; pulse SOFTRST0[4]; read TFL; then hold reset, write TXCR = 0x1F, release, read TXCR | TFL 0 after the pulse; TXCR reset value (writes in reset ignored) | TFL 10 (reset keeps the FIFO) or TXCR 0x1F | F.022301-14, E.022301-6 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — block list; [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) — PD_LOGIC; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — lines 32/33; [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) — requests 0-3;
  [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE8, SOFTRST0; [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md); [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md); [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) and
  [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) — pad mux, pin ownership; [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md).
- Down: [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) — frame and clock; [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) — FIFO and DMA request semantics; [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) — start/stop;
  C7.02.01 The FIFO deadline: the only hard deadline in the system; C1.01.19 Sound port (I2S1) — the I2S1 driver contract; C1.01.21 Unused blocks: the keep-off policy and the reasons — why I2S0 stays off; C4.02.07 Gate masks.
- Sideways: [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](../24-acodec/01-block.md) — I2S0's internal partner; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md); [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) and [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) — the same W1C rule;
  [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) — the DAC's side of the link; [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) — GPIO1_4; [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md); C10.05.05 Interrupt storms: the breaker;
  C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit; R3.00.12 Register index.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch13 pp. 262-279 (13.1-13.5, fig. 13-1), ch3 CLKGATE8 (pp. 45-46), SOFTRST0 (pp. 48-49), fig. 3-4 (p. 23), § 3.7; ch4 GRF_IOMUX_CON (p. 96); tables 2-1, 2-2; fig. 1-1 (p. 16), fig. 2-1; table 5-1.
- ARM-M3-TRM-r2p0 — § 4.1 table 4-2, § 4.2 (bit-band), table A-8.
- STOCK-V1.7.8 — I2S set-up, configuration, rate and DMA-start routines; register-access list.
- MUNIX@8e4d7b4 — soc/rknanod/i2s/i2s.c, soc/rknanod/i2s/include/munix/rk_i2s.h, services/player/player.c.
- REC:T10 (2026-12-21), REC:M3b (2026-12-22), REC:M7b, REC:M7c, REC:M7d, REC:T22 (2027-01-01), REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T34 (2026-12-31), REC:T35 (2027-01-01).
- Linux rockchip_i2s driver register layout ([S]).
