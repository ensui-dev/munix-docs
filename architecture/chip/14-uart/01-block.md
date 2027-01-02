# A2.14.01 UART blocks (DW_apb_uart, six instances)

> A2.14.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Six Synopsys DW_apb_uart 3.07a instances (16550-compatible plus DW extensions), each with a 32-byte RX and TX FIFO, its own APB clock
and baud clock, one level interrupt, and — for UART0/2 (shared) and UART1 only — DMAC1 requests. The reset baud source is the **PLL
÷ 8**, so a UART left at reset values drifts with every PLL change; the 24 MHz crystal (÷1) gives exact or +0.16 % rates up to 115200
and at 500 k / 750 k / 1.5 M, but not 230400-921600. UART1 alone can also take the USB PHY's 480 MHz, which reaches 921,600 Bd at
−1.36 % and 460,800 / 230,400 at +0.16 %, but only while the PHY clock runs. LCR and the divisor can be written only while the UART is
idle (TX **or RX**): a write during activity is dropped and raises a busy-detect interrupt that only a USR read clears. The FIFO test
mode can inject bytes into the RX FIFO (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); it has no production use. On the AP30 only UART1 route A is used (the Bluetooth link, A2.14.02); the rest stays off
(A2.14.03). Status: register facts SETTLED; busy detect [S] pending its test.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021401-1 | Bases UART0 0x400A0000, UART1 0x400B0000, UART2 0x400C0000, UART3 0x40130000, UART4 0x40140000, UART5 0x40150000; 64 KiB windows, registers 0x00-0xFC | [V] | RK-TRM-1.0 fig. 2-1 p. 17, ch23.4.1 p. 367 |
| F.021401-2 | TRM chapter 23 "UART", printed pp. 364-391 | [V] | RK-TRM-1.0 ch23 |
| F.021401-3 | The IP is Synopsys DW_apb_uart: `UART_UCV` reset printed 0x0330372A; the version word of 3.07a is 0x3330372A = ASCII "307*" (the printed leading 0x03 cannot be the ASCII "3", 0x33: a misprint), `UART_CTR` 0x44570110 = "DW" + 0x0110; the 16550 register set plus USR, TFL/RFL, SRR, shadows, FAR, HTX, DMASA, CPR | [V] + [D ASCII decode] | RK-TRM-1.0 ch23.4.2 |
| F.021401-4 | APB; `pclk_uartN` = CLKGATE8 bits 8-13; baud clock `clk_uartN` = CLKGATE1 bits 12-14 (UART0-2), CLKGATE2 bits 0-2 (UART3-5) | [V] | RK-TRM-1.0 ch3 CLKGATE1/2/8 |
| F.021401-5 | Baud clock select/divider (clk = src/(div + 1), div 0-63), reset (PLL, 7): UART0 `CLKSEL9` bit 15 (0 PLL, 1 24 MHz), bits 13:8; UART1 `CLKSEL9` bits 7:6 (00 PLL, 01 24 MHz, 10 USB PHY 480 MHz), bits 5:0; UART2 `CLKSEL10` bit 7, 5:0; UART3 `CLKSEL11` bit 15, 13:8; UART4 `CLKSEL12` bit 7, 5:0; UART5 `CLKSEL12` bit 15, 13:8 | [V] | RK-TRM-1.0 ch3 CLKSEL9-12 p. 34 |
| F.021401-6 | Soft resets: UART0-2 = SOFTRST0 bits 7-9; UART3-5 = SOFTRST2 bits 5-7 | [V] | RK-TRM-1.0 ch3 SOFTRST0/2 |
| F.021401-7 | Power domain PD_LOGIC | [V] | RK-TRM-1.0 table 5-1 |
| F.021401-8 | FIFOs: 32 bytes RX + 32 bytes TX in every UART; the THR text says "default=16" (misprint) | [V] | RK-TRM-1.0 ch23.1.1, 23.3, 23.4.2 |
| F.021401-9 | Interrupt lines UART0 26, UART1 25, UART2 24, UART3 23, UART4 22, UART5 21; level, active high; core A; reach to core B untested (a core-B routing run saw only lines 6, 11, 12, 19, 20 there) | [V] + [U] | RK-TRM-1.0 table 2-1, ch2.3; REC:M3b; test T.A2.520-W |
| F.021401-10 | DMAC1 requests 8/9 = UART0 **or** UART2 TX/RX (selected by `GRF_INTER_CON0[1]`, 0 = UART0); 10/11 = UART1 TX/RX; UART3-5 have no DMA request. The sentence below table 2-2 naming "5 and 6" is wrong (those are SPI0 RX / SPI1 TX) | [V] | RK-TRM-1.0 table 2-2, GRF INTER_CON0 p. 97 |
| F.021401-11 | UART0-2 lie in the peripheral bit-band region, UART3-5 (0x4013-0x4015) outside it | [V] | ARM-M3-TRM-r2p0 ch4.2 |
| F.021401-12 | Serial format: start bit 0, 5-8 data bits LSB first, optional parity, 1/1.5/2 stop bits; idle = 1; the receiver oversamples 16× and samples mid-bit timed from the start edge; errors per character: parity, framing, break, overrun | [V] | RK-TRM-1.0 ch23.3 fig. 23-2, LCR, LSR |
| F.021401-13 | FIFO mode: RX trigger 1 / 8 / 16 / 30 bytes; a character-timeout interrupt when bytes wait and the line is quiet for 4 character times | [V FCR, IIR id 1100] + [S 16550 convention for "4"] | RK-TRM-1.0 ch23.4.2 |
| F.021401-14 | Interrupt sources (IIR id / enable / clear): 0110 line status / IER2 / read LSR; 0100 data available / IER0 / read RBR below the trigger; 1100 char timeout / IER0 / read RBR; 0010 THRE (with IER7 threshold mode) / IER1 / write THR or read IIR; 0000 modem status / IER3 / read MSR; 0111 **busy detect** (LCR written while USR.BUSY) / always enabled / read USR; 0001 none | [V IER, IIR] + [S DW databook behaviour; Linux 8250_dw for 0111] | RK-TRM-1.0 ch23.4.2 |
| F.021401-15 | DMA: `dma_tx_req` when the TX FIFO is empty (or at the threshold with THRE mode), `dma_rx_req` at the RX trigger; `UART_DMASA` is a software acknowledge to end a transfer after an error | [V] | RK-TRM-1.0 ch23.3 "DMA Support" |
| F.021401-16 | Register map (word access; the IP accepts 8/16/32-bit APB): 0x00 RBR (read pops) / THR (write; writes to a full FIFO lost) / DLL (DLAB 1; DLL = DLH = 0 disables the baud clock); 0x04 DLH (wait ≥ 8 cycles of the slowest UART clock after setting) / IER (7 THRE mode, 3 modem, 2 line, 1 THRE, 0 data + timeout); 0x08 IIR (read; 7:6 FIFOs on, 3:0 id; read clears THRE) / FCR (write; 7:6 RX trigger, 5:4 TX empty trigger, 3 DMA mode, 2 TX reset, 1 RX reset, 0 FIFO enable — changing it resets both FIFOs); 0x0C LCR (7 DLAB, 6 break, 4 even parity, 3 parity enable, 2 stop, 1:0 length; bits 7, 4:0 writable only when not busy); 0x10 MCR (6 SIR, 5 AFCE, 4 loopback, 3 out2, 2 out1, 1 RTS, 0 DTR); 0x14 LSR (7 RX FIFO error, 6 TEMT, 5 THRE, 4 break, 3 framing, 2 parity, 1 overrun, 0 DR; read clears 1-4); 0x18 MSR (read clears deltas); 0x1C SCR | [V] | RK-TRM-1.0 ch23.4.2 |
| F.021401-17 | DW extensions: 0x30-0x6C SRBR (16 words, shadow RBR for burst reads, reads pop); 0x6C STHR; 0x70 FAR (1 = FIFO test mode); 0x74 TFR (test: pops the TX FIFO); 0x78 RFW (test: byte 7:0 + parity error 8 + framing error 9 pushed into the RX FIFO); 0x7C USR (4 RFF, 3 RFNE, 2 TFE, 1 TFNF, 0 BUSY; read clears busy detect); 0x80 TFL, 0x84 RFL (4:0 levels: 5 bits, a full FIFO of 32 reads 0 [D]); 0x88 SRR (2 TX reset, 1 RX reset, 0 UART reset, asynchronous assert / synchronous release); 0x8C SRTS; 0x90 SBCR; 0x94 SDMAM; 0x98 SFE; 0x9C SRT; 0xA0 STET; 0xA4 HTX (halt TX); 0xA8 DMASA; 0xF4 CPR (build parameters: 23:16 FIFO_MODE, 13 DMA_EXTRA, 12 ADD_ENCODED_PARAMS, 11 SHADOW, 10 FIFO_STAT, 9 FIFO_ACCESS, 8 NEW_FEAT, 7 SIR_LP, 6 SIR, 5 THRE_MODE, 4 AFCE_MODE, 1:0 APB width); 0xF8 UCV; 0xFC CTR | [V] + [D] | RK-TRM-1.0 ch23.4.2 |
| F.021401-18 | IIR reset 0 and LSR reset 0 in the TRM; a 16550 reads IIR 0x01 and LSR 0x60 when idle | [V] + [U] | RK-TRM-1.0 ch23.4.2; test T.A2.516-D |
| F.021401-19 | TRM slips: `TFL` marked RW (a level is RO); `STHR` marked RO (a shadow transmit register is written); `SRT`/`STET` drawn 1-bit (shadows of 2-bit FCR fields); fig. 3-3 labels the UART3-5 gates G0_13/14/15 (table: CLKGATE2 bits 0-2; G0_13/14 are timer1 and acodec); the FCR bit-3 text is garbled; `CPR` reset 0 is a placeholder | [V] + [D] | RK-TRM-1.0 ch23.4.2, fig. 3-3 |
| F.021401-20 | "UART1 / UART2 support auto flow-control" (RTS/CTS) | [V] | RK-TRM-1.0 ch23.1.1 |
| F.021401-21 | Pad routes: UART0A on the DAC's I2C1C pads (GPIO2_12/13); UART0B on the USB D+/D− pads through the PHY bypass (`GRF_UOC_CON0[2:0]` = 111); UART1A GPIO2_16/17; UART1B on GPIO1_1..1_4 = the I2S1A pads to the DAC and GPIO1_4 (route = `GRF_IOMUX_CON` bit 9); UART2C on the EMMC (SD NAND) CMD/CLK/D0/D1 pads; UART3/4 on SDMMC pads; UART5 on SDMMC D2/D3 | [V] | RK-TRM-1.0 ch23.5 tables 23-1..23-10; GRF p. 92, 96 |
| F.021401-22 | Bus access: a core-A store to UART1 SCR costs 3.6 cycles at 48 MHz (pclk 24) and 15.5 at 200 MHz (pclk 25), i.e. ≈ 2 pclk; core-B loads 8.70 / 7.63 cycles at 48 / 100 MHz | [M REC:T10 rows H8, G4] | REC:T10 |
| F.021401-23 | SYSRESETREQ leaves the GRF pin mux and the UART registers as they were (one register of UART0 measured kept; a running transfer not watched) | [D, A2.06.01 F.020601-12; M REC:T34 GRF kept] + [M REC:T39 UART0] | A2.06.01 F.020601-12; REC:T34; test T.02.010-W |
| F.A21401-1 | Today's UART1 driver selects the 24 MHz crystal ÷ 1, pulses the block reset for 2 µs, programs LCR/DLL/DLH without reading them back, FCR = 0x47 (FIFOs on, RX interrupt at 8 bytes or after a pause), IER = data + timeout only; its handler reads USR first ("clears a busy detect, which nothing else would"), drains while LSR shows data or errors; a send waits ≤ 2 ms per byte for TX-not-full; switching off gates both UART1 clocks | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/uart/uart.c |

## 3. Derivation
**D1. Baud rates.** From the 24 MHz crystal: N = 24·10⁶/(16 · baud), integer; actual = 1.5·10⁶/N [D]:

| Target | N | Actual | Error |
|---|---|---|---|
| 9600 / 19200 / 38400 / 57600 / **115200** | 156 / 78 / 39 / 26 / **13** | 9615.4 / 19230.8 / 38461.5 / 57692.3 / **115384.6** | +0.16 % each |
| 230400 | 7 / 6 | 214285.7 / 250000 | −7.0 % / +8.5 % (unusable) |
| 460800 | 3 | 500000 | +8.5 % (unusable) |
| 500000 / 750000 / 1500000 | 3 / 2 / 1 | exact | 0 |
| 921600 | 2 | 750000 | −18.6 % (unusable) |

From UART1's 480 MHz USB-PHY source (N = 480·10⁶/(16 · baud), the divider and DLL combined) [D]: 921,600 → 32.55 → N = 33 gives
909,091 Bd (**−1.36 %**), N = 32 gives 937,500 (+1.73 %); 460,800 → N = 65 gives 461,538 (**+0.16 %**); 230,400 → N = 130 gives 230,769
(+0.16 %). So 921,600 *is* reachable within 2 % — but only while the USB PHY's 480 MHz clock runs, which ties UART1 to the PHY's power
state (suspended when no cable is in, A2.20.02), and the TRM gives no maximum UART sclk [U].
From the system PLL (PLL ÷ (div + 1)): at T-144 (PLL 144 MHz) 921,600 is −2.3 % at best, at T-150 +1.7 %; under T-144 the PLL output
stays fixed in every operating point (divider-only switching), so a PLL-sourced UART would drift only at a relock to the way back
[D from the T-144 clock table].
Tolerance: the stop-bit sample of 8N1 is 9.5 bit times after the start edge, the start found within 1/16 bit; the sample stays inside
the stop bit while the total mismatch < (0.5 − 1/16)/9.5 = **4.6 %** (both ends together) [D]; the usual budget is ≤ 2 % per side [S].

**D2. PLL default.** The reset source is PLL ÷ 8 [F.021401-5] → baud ∝ PLL: a UART at reset values changes rate whenever the PLL is
reprogrammed [D]. Hence the crystal select (R.021401-1).

**D3. Busy detect.** LCR bits 7, 4:0 (so also DLL/DLH access) are writable only when USR.BUSY = 0 [V RK-TRM-1.0 ch23.4.2 LCR]; BUSY is 1 while a character is
transmitted **or received** [V USR "serial transfer in progress"; S Linux 8250_dw]; a write during BUSY is dropped and raises IIR 0111
[S]. With an unsolicited sender on RX, any reconfiguration may be silently lost [D]. Remedies: reconfigure with the far end silent, or
read back and retry (bounded) with an RX FIFO reset between tries; handlers read USR to clear 0111 (today's does). Breaks if the IP is
built 16550-compatible without the check (T.A2.517-W).

**D4. FIFO latency budget (115200 8N1).** Character time = 10 bits / 115,385 Bd = **86.7 µs**; 32 bytes = 2.77 ms. With the RX trigger
at 8, the handler must run within (32 − 8) × 86.7 µs = **2.08 ms** of the trigger to avoid overrun [D]. Character timeout = 4 characters
≈ **347 µs** [S]. Throughput ceiling 11.5 kB/s. DMA brings nothing at this rate (one interrupt per 8 bytes ≈ 1.4 k interrupts/s at full
line rate, ~60-100 cycles each ≈ 0.1 % of core A at 144 MHz) [D]. At 1.5 Mbaud the FIFO lasts 213 µs: RX DMA (request 11) with a ring
and the character timeout becomes worth it [D].

**D5. THRE storm.** THRE is level: enabled with nothing to send, THR stays empty and the line stays high forever [D]: disable IER bit 1
when the queue empties.

**D6. Bit-band on a UART.** A bit-band write is a locked read-modify-write: on offset 0 it reads RBR (**pops a byte**) then writes THR;
on LSR/IIR/MSR/USR the read clears status [D].

**D7. Cost.** TX of a 5-byte frame = 5 APB stores ≈ 10 pclk: ≈ 78 cycles at 200 MHz / pclk 25 [M REC:T10 H8], ≈ 40 cycles at 144 MHz
/ pclk 36 [D]; RX ≈ 3 APB loads per byte ≈ 6 pclk (47 / 24 cycles) [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021401-1 | At reset values the baud clock follows the PLL; a stable link needs the 24 MHz crystal (or the USB PHY clock while it runs) and a rate with ≤ 2 % error | D1, D2 | 0 (one masked store at set-up) | the rate drifts with clock changes; framing errors | SETTLED (forced by F.021401-5 and D1) | C1.01.13 uart1 contract; B5.01.14 door op 14 (UART1 set-up) |
| R.021401-2 | LCR/divisor writes during RX or TX activity are dropped silently (busy detect); configuration needs a quiet line or a read-back with bounded retries, and the busy-detect interrupt is cleared only by reading USR | D3 | ~4 B · ~40 B · ≤ 3 retries of 4 stores + 1 load | silently lost configuration; a handler spinning on IIR 0111 | WORKING (busy detect [S] until T.A2.517-W) | C1.01.13 uart1 contract; B5.01.14 door op 14 |
| R.021401-3 | THRE is a level source: enabled with an empty queue it fires forever | D5 | 0 (IER bit 1 only with queued TX) | a storm → watchdog | SETTLED (forced by F.021401-14) | C1.01.13 |
| R.021401-4 | FAR/RFW/TFR/HTX, loopback, break and AFCE change what the link carries (forged RX bytes, stolen or halted TX); they have no production use | § 8; F.021401-17 | 0 | forged RX bytes, stolen TX, a halted link | SETTLED (forced by F.021401-17) | C1.01.13; C5.03.01 checker ranges |
| R.021401-5 | A bit-band write to a UART register pops a byte or clears a status | D6 | 0 | popped bytes, cleared statuses | SETTLED (forced by the ARM bit-band RMW) | C1.01.13 |
| R.021401-6 | IIR, LSR, MSR and USR clear on read: only the owner's handler may read them; a diagnostic snapshot must be taken just before a reset | F.021401-16/17 | 4 B snapshot | lost errors / interrupts | SETTLED (forced by F.021401-16/-17) | C1.01.13 |
| R.021401-7 | The lines are level-sensitive: drain/clear at the source and confirm (LSR shows no data) before returning | F.021401-9 | 1 APB load per exit | spurious re-entry | SETTLED (forced by F.021401-9) | C1.01.13 |
| R.021401-8 | Which DW options exist on this build (shadow registers, AFCE, THRE mode) is only visible in `CPR` | F.021401-17/19 | ~16 B · 1 load per UART at set-up | assumptions about SRBR, AFCE, THRE mode unchecked | WORKING | C1.01.13 |
| R.021401-9 | All six UARTs and the UART0-2 alias can be reached by any code (no peripheral privilege, no hardware access protection) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; each UART needs one owner | § 8; F.021401-1 | 0 at run time (checker range) | link hijack, forged input; a second writer on the link | SETTLED (forced by the absent MPU) | C5.03.01 the checker |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021401-1 | the far end sends while the UART is configured | LCR/DLL writes dropped: configure with it silent, read back | T.A2.517-W |
| E.021401-2 | RX overrun (handler late > 2 ms) | bytes lost, LSR.OE; count | — |
| E.021401-3 | TX FIFO full forever (HTX, AFCE without CTS, clock gated) | sends time out (per-byte bound), then re-init | — |
| E.021401-4 | diagnostics read IIR/LSR/USR | statuses cleared: snapshot only before a reset | — |
| E.021401-5 | DLL = DLH = 0 | baud clock disabled [V RK-TRM-1.0 ch23.4.2 DLL] | — |
| E.021401-6 | FCR FIFO-enable changed | both FIFOs reset [V RK-TRM-1.0 ch23.4.2 FCR] | — |
| E.021401-7 | AFCE on with `cts_n` not muxed | the internal level decides; if deasserted TX stops forever [U] | — |
| E.021401-8 | APB access with pclk gated | the old value read, writes lost, no stall [D from REC:T22 on I2C0] (A2.02.07); a blocking put-char spins forever on a TFNF that never changes | T.A2.518-W |
| E.021401-9 | SYSRESETREQ | registers and pad mux kept [U/M]: full re-init | T.02.010-W |
| E.021401-10 | Watchdog reset | the UART resets with the IP logic (the watchdog reset joins after the chip-reset counter, A2.00.12); the CRU baud select after it [U]; the pad mux (GRF) is kept (measured, REC:T40; A2.00.12 F.020012-21) | T.02.010-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021401-1 | Interrupt only on data/timeout, never THRE, for TX of short frames (≤ 10 bytes fit the 32-byte FIFO at once) | no TX interrupts | 0 · 0 · 0 · 0 | high | — | adopted, built @ munix@8e4d7b4 (C1.01.13) |
| O.021401-2 | Burst drain with SRBR (one LDM of up to 16 words from 0x30-0x6C) | a few cycles per byte | 0 · ~20 B · −2 cycles/byte · 0 | low value | T.A2.516-D (CPR.SHADOW = 1) | rejected at 115200 (gain negligible, D4); revisit for ≥ 500 kbaud |
| O.021401-3 | RX DMA (request 11) only for ≥ 500 kbaud links | handler load at high rates | 256 B ring · ~150 B · a DMAC1 channel · 0 | medium | a faster far end | deferred: C9.05 Bluetooth link (today 115200) |
| O.021401-4 | Gate clk and pclk of every UART not in use | baud-clock-tree power [D, µA class] | 0 · ~8 B · 2 stores · −µA [U] | high | — | partly built @ munix@8e4d7b4 (UART1 gated when off); UART0/2-5: B3.02.05 keep-off policy |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021401-1 | link format | `LCR.DLAB` left set: RX returns the divisor, TX writes change the baud (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | frames stop, the error counter rises | rewrite | owner read-back of LCR (1 APB load per poll) |
| C.021401-2 | baud (DLL/DLH) | stray store | the error count jumps | rewrite | single owner |
| C.021401-3 | RX stream integrity | FAR = 1 + RFW writes inject bytes with chosen error bits (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | none at the UART level | — | confinement only (R.021401-9) |
| C.021401-4 | TX stream | TFR reads in test mode steal queued bytes; HTX halts TX (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | missing answers, send timeouts | re-init | R.021401-4 |
| C.021401-5 | in-flight character | SRR bit 0 mid-frame: a truncated TX character, the RX FIFO lost (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | errors | re-init | single owner |
| C.021401-6 | DMA pairing | `GRF_INTER_CON0[1]` flipped: DMA set up for UART0 serves UART2 or vice versa (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | the DMA never completes | rewrite | GRF owner (A2.06.04) |
| C.021401-7 | baud source | `CRU_CLKSEL9..12` changed (a PLL source follows PLL changes; ÷64) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | errors | rewrite | single-owner CRU, write-masked |
| C.021401-8 | data on other buses | a GRF route/pad field moves a UART onto storage, DAC or USB pads (F.021401-21) | storage errors, audio stop, USB disconnect | rewrite; torn data stays torn | A2.14.03 § 7 |

## 8. Protection and security
No UART register is privileged [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter); M REC:T34: an unprivileged write to UART1's scratch register arrived]. Reach through any UART block: forging received bytes (FIFO
test mode — the only UART feature that lets software fake the far end without touching a pin), halting or stealing TX, changing the
format, flooding interrupts. Through the GRF route/pad fields (not UART registers): moving a UART onto the SD NAND, microSD, DAC
I2C/I2S or USB pads (A2.14.03 § 8) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Containment: checker/VM address rules (C5.03.01); no run-time cost. Detection: owner read-back of
LCR/MCR/FAR/HTX. Link-level hostile input (what the far end sends): A2.14.02 § 8 and C9.05.06. Weakest path: kernel bugs and core-B
code. Persistence: none in the block (reset by the watchdog); the GRF route fields survive a warm reset (A2.14.03).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021401-1 | T.A2.516-D (device, read-only): read `CPR`, IIR and LSR of UART0 and UART1 once, show on screen | FIFO_MODE 0x02 (32), AFCE 1 on UART1, THRE_MODE 1, SHADOW 1, FIFO_STAT 1; idle IIR 0x01, LSR 0x60 | other: adjust F.021401-17/-18, O.021401-2 | R.021401-8 |
| Q.021401-2 | T.A2.517-W (device; module on): write LCR 0x03 ↔ 0x83 in a tight loop during the module's answers, read back each | some writes dropped, IIR 0111 seen | never dropped: a 16550-compatible build; read-back retries unnecessary | D3, R.021401-2 |
| Q.021401-3 | T.A2.519-W (device): see A2.14.02 Q.021402-3 (break on the live link) | — | — | break safety |
| Q.021401-4 | T.A2.518-W (device, watchdog armed): gate `pclk_uart1`, read UART1 `CTR` | the old value, no stall (as measured on I2C0) | a stall + watchdog reset | E.021401-8 |
| Q.021401-5 | T.02.010-W (reset-survival run): read UART1 LCR/DLL after SYSRESETREQ and a watchdog reset | kept / reset | otherwise | E.021401-9/-10, A2.00.12 |
| Q.021401-6 | T.A2.520-W (device): trigger a UART1 char-timeout interrupt with core B's NVIC line 25 enabled | not pending on core B | pending | F.021401-9, A2.00.06 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — the six UARTs among the blocks; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — CLKSEL9-12 sources; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE1/2/8, SOFTRST0/2; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) — requests 8-11; [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) — the UART0/2 DMA select; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — pad routes; [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) — ≈ 2 pclk per access; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../04-cru/09-reachable-operating-points.md) — the PLL outputs a PLL-sourced UART would see.
- Down: [A2.14.02 UART1 route A: the link to the Bluetooth module](02-uart1-for-bluetooth.md) — the one used UART; [A2.14.03 Unused UARTs and the serial consoles](03-unused-uarts-and-consoles.md) — why the others stay off; C1.01.13 UART1: the byte pipe to the Bluetooth module — the driver contract; [B5.01.14 Bluetooth module power and UART1 set-up (door operation 14)](../../startup/07-door-operations/14-bt-power-and-uart1.md) — UART1 set-up behind the door; C9.05.06 The Bluetooth parser is the trust boundary: what a compromised module can reach, and the parser's invariants — what the far end may send.
- Sideways: [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) — the 480 MHz source UART1 could use; C5.03.01 The checker in the kernel: passes, tables, where it runs — address ranges.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch23 (pp. 364-391), ch3 (CLKGATE1/2/8, CLKSEL9-12, SOFTRST0/2, fig. 3-3), table 2-1, table 2-2, table 5-1, GRF pp. 92, 96, 97.
- ARM-M3-TRM-r2p0 ch4.2. Linux 8250_dw driver behaviour (busy detect) [S].
- MUNIX@8e4d7b4: soc/rknanod/uart/uart.c.
- STOCK-V1.7.8 (UART1 put-char routine).
- REC:T10, REC:M3b, REC:T40, RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T34 (unprivileged reads of every block, one unprivileged write to UART1's scratch register; munix docs/t34.md).
