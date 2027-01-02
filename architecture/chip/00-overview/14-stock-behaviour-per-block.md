# A2.00.14 What stock V1.7.8 does with each block

> A2.00.14 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the stock Hidizs firmware V1.7.8 drive each SoC block, and which of its habits are bugs or hazards a kernel
must not copy? **Answer:** one row per block below, read from the stock V1.7.8 image. Stock is a useful witness of *working* sequences (APLL switch order, VOP timing before a clock rise, the ACODEC PLL
tables, the core-B start order) but it also carries defects: response cycles set above the TRM's threshold (180 / 300 MHz instead of
~150), PD_HIGH powered up without polling, core B writing the CRU, whole-register RMW of GPIO2's direction register, POWERHOLD left
undriven before reboot, a storage shutdown that waits on the wrong host, a core-B ISR that polls DMAC1's status, a timer start that
resets both channels, PWM defects for channels ≥ 4, a core-B crash handler that writes into the Bluetooth link, an AIRCR value with
debug-only bits. Fixes for today's code are tracked in MUNIX's bug list. Status: **SETTLED** as [V stock] facts; "not to copy" verdicts
**WORKING**.

## 2. Facts
Per block [V stock V1.7.8 unless marked; routines described by what they do; addresses are SoC register addresses]:

| F-id | Block | What stock does | Source |
|---|---|---|---|
| F.020014-1 | CRU | the start-up routine writes bulk gate/reset defaults (CLKGATE0-9, SOFTRST0-3); the gate and soft-reset helpers do a masked write followed by a short delay loop (≈ 5 µs), **except group 7, done read-modify-write**; separate routines switch the APLL, put it in slow mode and change the CLKSEL0 divider; the I2S set-up selects the ACODEC PLL through MODE_CON bit 5; helpers write CLKSEL3/4 (I2S clock and MCLK source), CLKSEL9-12 (UART clocks), CLKSEL7 and CLKGATE1 (SD host mux, divider, gate), CLKSEL2 (timers), CLKSEL6 (SARADC 24 MHz divider); an SPI frequency routine is dead code; the USB-PHY reset and the reboot routine write SOFTRST0/1 and CLKGATE0/1 (decoded defaults: A2.04.07) | stock-V1.7.8 |
| F.020014-2 | PMU | one routine does a read-modify-write of PWRDN_CON bit 1; the start-up routine calls it to power PD_HIGH down (core B off at boot) and the core-B power-up calls it to power PD_HIGH up **without polling PWRDN_ST, without a delay, without read-back**, then turns the clock gates on; the reboot routine writes SYS_REG3 = 0xFFFF18AF (loader mode); nothing else: no PWRMODE_CON, wake-up, SOFT_CON, SYS_REG0-2; SYS_REG3 is never read or cleared | stock-V1.7.8 |
| F.020014-3 | GRF | the board pin set-up writes the iomux with its write-enable bits and sets pulls; order: GPIO2_7 out 0 (BT off) → GPIO2_17, 2_16 out 0 (UART1A pins low while the module is off) → GPIO2_6 out 1 (POWERHOLD) …; it clears force_jtag (INTER_CON0 bit 0); the APLL switch sets INTER_CON0 bits 12, 13, 6 when the new system clock is ≥ **180 MHz** and bits 14, 15 when core B is ≥ **300 MHz**; the reboot routine sets every pin of banks 0-2 to GPIO with its pull on, **DDR = 0 for GPIO0, 1 and 2 (POWERHOLD becomes an input)**, clears the remap bit, VTOR = 0; the default exception handler and the watchdog interrupt handler clear the remap bit (**bit 8**) first, then print and hang; the USB PHY init writes the four PHY control registers, and a mode routine switches it; a UART0 route routine sets the UART bypass (UART0 is never initialised); other route helpers; the I2S1 route writes bit 13 | stock-V1.7.8 |
| F.020014-4 | GPIO | direction, level and read helpers do a read-modify-write of DDR / DR through a table of bank bases, with no interrupt masking seen; one helper writes a whole DDR, used only by the reboot routine; the GPIO interrupt dispatcher reads INT_STATUS, writes EOI and calls per-pin handlers; only IRQ 36 (GPIO2) is registered; EOI has no effect on level sources | stock-V1.7.8 |
| F.020014-5 | DMAC1 | display on channels 0-4 (a free-channel search, then SAR, DAR = 0x6007_002C VOP data; CFG 0x800, **CH_PRIOR 0**; CFG_H 0x7007 (DEST_PER 14, FCMODE, FIFO_MODE, PROTCTL 1); CTL 0x0210D925 single or 0x1A10D925 chained; DmaCfgReg = 1 on every transfer; ChEnReg = read \| 0x101 << ch; **no barriers**); LLIs in a static SYSRAM0 array, 0x1B0 bytes per channel, up to 18 items of **6 words**, +0x14 never written, the last item keeps the LLP enables with LLP = 0 (works); I2S1 on channel 5; the DMAC1 interrupt handler (IRQ 6, NVIC priority 0) handles Tfr only | stock-V1.7.8 |
| F.020014-6 | DMAC2 / HIFIACC (core B) | the HIFIACC register-transfer and memory-to-memory set-up routines: **core B writes the CRU** (gates 0x39, 0x4B on; resets 0x37, 0x23 pulsed 1 ms), IRQ 40 registered; FLAC LPC (order ≥ 3) through HIFIACC: the transfer waits in WFI for completion **with no timeout**, then polls INTSR bit 15 **with no timeout**; ALAC (lpc_quant < 12), APE (levels > 1000), DSF memory copy; FFT and MAC never used; a DMAC2 interrupt routine (dead code, never installed) reads DMAC1's StatusTfr (0x6000_02E8) in its exit test instead of DMAC2's; a memory-to-accelerator routine with no callers passes LLI base 0 | stock-V1.7.8 |
| F.020014-7 | Mailbox | core A: send command then data, B2A interrupt enable/disable by read-modify-write of B2A_INTEN, clear, read; core B: the mirror functions; channel roles 0 system, 1 decoder control, 2 file service (core A runs the file system **inside the mailbox interrupt**, IRQ 11), 3 debug print; no check that the previous message was consumed (lock-step protocol) | stock-V1.7.8 |
| F.020014-8 | WDT | start: TORR = 13 and CR = 0x16 (pulse 64 pclk, RMOD 1, EN 0), kick, then a CR read-modify-write sets EN; TORR 13 → 2^29 pclk ≈ 10.7 s at the 50 MHz boot APB, ≈ 21 s to reset; the kick routine has ≈ 60 callers, including inside long loops; the main-menu service rewrites TORR at run time; the stop routine clears CR.EN by read-modify-write **and** gates pclk_wdt | stock-V1.7.8 |
| F.020014-9 | TIMER | the timer start routine ungates **both** counter clocks (0x0B, 0x0C) and pclk_timer (0x8E) and pulses **both** soft resets 1 ms each, whatever the channel; 24 MHz clock; the key set-up starts TIMER0 at 200 µs (wheel polled at 5 kHz), relying on mode 0 reloading | stock-V1.7.8 |
| F.020014-10 | PWM | start: block reset pulse 1 ms, enable, **always** muxes GPIO2_4 to pwm0 and read-modify-writes GPIO2_DDR; for ch ≥ 4 CTRL is addressed at base + 0xC + ch (channel not reduced by 4); stop: ch − 4 before the block test (always PWM0's clock); set-duty: 0 or 100 % clears enable (output → inactive polarity = full brightness for the backlight); CTRL 0x10003; backlight duty table 85 80 70 60 40 95 (% off-time) at 15 kHz | stock-V1.7.8 |
| F.020014-11 | SARADC | init: GRF_VREF_CON = 0x57 (vbg 5, trim 3, bit 0 = 1, the loader's values); a 10 ms tick rotates channels 1, 1, 1, 0; stop: three read-modify-writes, then gates the clocks and clears VREF bit 0; V1.8.3 reads the ADC after gating its clock at every switch-off | stock-V1.7.8 · stock-V1.8.3 |
| F.020014-12 | UART | init pulses the soft reset 1 ms, baud clock 24 MHz, DLL = 1,500,000 / baud; the Bluetooth link is UART1A at 115200 8N1; the core-B crash handler and core A's default exception handler print on UART1, i.e. into the Bluetooth link | stock-V1.7.8 |
| F.020014-13 | I2C | open with a soft-reset pulse (config, slave, kHz); read/write poll with a 1,000,000-poll timeout; the DAC register write opens and closes I2C1C around every access; the RTC read/write use I2C0 address 0xA2 | stock-V1.7.8 |
| F.020014-14 | SPI | no register access; dead SDK code; gated and held in reset at boot | stock-V1.7.8 |
| F.020014-15 | RTC (external) | boot read, STOP cleared, fallback date 2026-08-19 09:00:00; software clock on SysTick 10 ms, re-programmed after every clock change (loses up to 10 ms per change); never re-read | stock-V1.7.8 |
| F.020014-16 | MSHC | PIO only; host init sets INTMASK = **0x283C** (CD, DTO, TXDR, RXDR, FRUN, SBE; not HTO); SBE handling clears INTMASK bit 13 and never sets it again until the next host init; the bus-clock routine refuses > 50 MHz, CRU ratio made even ≤ 32; the routine named "disable IRQ" actually **enables** the IRQ; EMMC hclk gated between accesses (fail-stop); stock writes inside the IDB area (FWUP tag); the EMMC shutdown drops PWREN = 0 with no busy wait, then waits on the **SDMMC** host; the power-cycle routine gives a 10 µs PWREN pulse and pulses SOFTRST1 bit 1 (the SDMMC reset) | stock-V1.7.8 |
| F.020014-17 | SFC | nothing in the firmware; gated and held in reset once at start-up; the ROM tries SPI NOR/NAND on it at every power-on; the loader probes SPI NOR (≈ 2 ms) and muxes GPIO0_A7/B0-B2 back to EMMC | stock-V1.7.8 · NOTES:loader |
| F.020014-18 | USB OTG | core soft reset, PHY modes, device stack (one packet per transfer, DMAC1 memory-to-memory for ≥ 512 aligned bytes), the USB-audio path never selected; vendor reboot CDB accepted without a key press | stock-V1.7.8 |
| F.020014-19 | VOP | CON/CMD/DATA stores without barriers; the only VOP read is a CON read-modify-write; the MCU timing is set for the new clock before the APLL switch (TIMING 0x1041 before a rise); panel init on GPIO2_15; window + DMA blits, WFI until done; never LCD_SIZE, FIFO_WATERMARK, INT_*, STATUS, START | stock-V1.7.8 |
| F.020014-20 | EBC | nothing; boot defaults (gated, reset held); no GRF write selects an EBC function | stock-V1.7.8 |
| F.020014-21 | I2S | init of group I2S1A: pins GPIO1_0-1_3 (GPIO1_4 untouched: amp enable), ACODEC clocks on, MODE_CON bit 5, CLKSEL3 = ACODEC PLL / 5; configure: XFER = 0, CLR polled ≤ 20,000; DMA channel 5; fixed 80 ms at track start; for port 0 it also gates I2S1's clocks (quirk); the de-init routine has no callers | stock-V1.7.8 |
| F.020014-22 | ACODEC | only PLLCFG0-5 through one PLL routine, skipped when the same family/index was set last (the remembered pair starts as 8 kHz, so a first-ever 8 kHz request would skip the PLL); tables for the 12 k, 11.025 k, 8 k families; the 176.4 kHz entry (VCO 564.48 MHz) runs +0.68 % fast; ACODEC clocks never gated off; no DAC/HP/ADC register ever written | stock-V1.7.8 |
| F.020014-23 | IMDCT36, SYNTH | core A ungates and releases both before the MP3 module, undoes it after; core B feeds them by CPU stores (DMA entry points empty); IRQ 7 / IRQ 1 handlers; bounded waits for SYNTH (0x400 / 0x5000 polls) | stock-V1.7.8 |
| F.020014-24 | Core-private | SCB, NVIC, SysTick literals only; no DEMCR, DWT, ITM, FPB use; PRIGROUP 5 (4 preemption levels) | stock-V1.7.8 |
| F.020014-25 | SRAM, boot ROM | all SYSRAM and PMU-SRAM banks on; HIGHRAM banks off until core B starts; boot ROM held in reset after boot (SOFTRST0 bit 10 = 1), clock left on | stock-V1.7.8 |
| F.020014-26 | Reset | the reboot routine and the loader write AIRCR = 0x05FA0007 (VECTRESET and VECTCLRACTIVE are debug-only; the combination is UNPREDICTABLE, and VECTRESET may clear SYSRESETREQ in the same cycle) | stock-V1.7.8 · NOTES:loader |



## 3. Derivation
**D1. Why stock's working sequences are evidence but not specifications.** A stock sequence that runs on every unit is [V] evidence
that the hardware tolerates it under stock's conditions (clock values, timing, the board); it does not prove the sequence is within
the TRM's stated limits (the response thresholds are not) or that its error paths are right (storage shutdown, core-B ISR). So this document
takes stock as a witness for *what works* and the TRM + Arm manuals for *what is allowed*; where they differ, the home document flags it
(R.020001-3 in [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md)).

**D2. Which stock habits are hazards** (each traced to its home):
1. Response cycles at 180 / 300 MHz (stock's thresholds) instead of ~150 → class G risk when clocks sit in 150-180 (system) or
   150-300 (core B) MHz ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)). munix@8e4d7b4 uses 150 MHz with `>=` on both sides
   (soc/rknanod/clk/clk.c `RESP_SYS_HZ`; soc/rknanod/coreb/coreb.c); at T-144 no response cycle is needed at all.
2. PD_HIGH up without polling PWRDN_ST ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)).
3. Core B writes the CRU (the hardware allows it: [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md) D1 (d)).
4. Whole-register or unguarded RMW of GPIO2 DDR/DR (POWERHOLD) ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md)).
5. POWERHOLD undriven (GPIO2 DDR = 0) before reboot ([A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) § 5).
6. Unbounded waits in the HIFIACC path ([A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md)).
7. AIRCR 0x05FA0007 (debug-only bits; may swallow SYSRESETREQ).
8. Timer start resets both channels ([A2.11.04 TIMER: stock quirks](../11-timers/04-stock-quirks.md)); PWM ch ≥ 4 defects ([A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](../12-pwm/03-spare-channels.md)).
9. Crash output on the Bluetooth UART ([A2.14.03 Unused UARTs and the serial consoles](../14-uart/03-unused-uarts-and-consoles.md)).
10. MSHC: INTMASK without HTO, SBE masked after the first, EMMC shutdown waits on the wrong host and drops PWREN before waiting
    ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md), [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md)).
11. Watchdog kicked from inside long loops (~60 callers) — defeats it as a hang detector; a kick must follow a health check (from idle and from the timer path, C-33) ([A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020014-1 | A stock sequence that runs on every unit proves only that the hardware tolerates it under stock's conditions, not that it is within the TRM/Arm limits (the response thresholds are not): a sequence is safe to reuse only after it is checked against those limits, with each deviation from stock named | D1 | RAM 0 · code 0 · cycles 0 · battery 0 (a documentation duty) [D] | copying a stock defect | SETTLED (forced by D1) | — (fact); deviations recorded in each block document |
| R.020014-2 | Each of the eleven stock habits of D2 breaks a hardware limit or an error path (silent corruption, stall, lost update, power loss, unbounded wait, UNPREDICTABLE reset, data to another chip, card damage, blind watchdog): none can be reused as is; each has its constraint in its home document | D2 | per item, priced in the home documents [D] | as per item | SETTLED (forced by D2's traces) | (today's code); each home document's § 4 |
| R.020014-3 | A stock defect is a fact about stock, not about the chip: it is stated once, in words, in its block document, and a fix for today's code is tracked once in MUNIX's bug list | D1 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | duplicated or lost findings | SETTLED (one home per fact) | |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020014-1 | Booting MUNIX after stock (warm SYSRESETREQ from the stock firmware's reboot routine) | entry sees GPIO2 DDR = 0 (POWERHOLD input), all pulls on, remap 0, CRU all-on; entry step E1 re-drives POWERHOLD at once | T.02.208-W (test G-2b; home [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md)) |
| E.020014-2 | Stock's first-ever 8 kHz PLL request skipped | never cache "last PLL" without a valid flag | — |



## 6. Optimisations
None specific: the stock-derived opportunities (the ACODEC PLL tables, divider-based frequency changes) are priced in their blocks' documents (A2.24.02, A2.04.06) and decided in C7.01.02 and C4.01.01.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020014-1 | IDB area copy 0 sectors 1-2 | stock writes the FWUP tag there (its boot-area write routine) | — | another loader copy (the ROM tries the next); none tested if all copies are damaged | never write the IDB area ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md)) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). |
| C.020014-2 | SD NAND contents | stock's EMMC shutdown cuts PWREN without a busy wait | next mount | FS recovery | bounded busy wait before power-down |

## 8. Protection and security
Stock accepts the vendor reboot CDB from any USB host without a key press (meant as → loader mode → whole flash rewritable; in fact stock leaves the USB PHY asleep, so no loader shows on USB: code V1.7.8, V1.8.3 3 of 3): an open decision for MUNIX
(C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button).
Stock prints crash dumps on UART1 (the Bluetooth module's RX line): information sent to another chip.

## 9. Open questions
None new here; block questions are in the block documents and [A2.00.15 Open questions of the SoC: pointer list with test ids](15-open-questions-soc.md).



## 10. Cross-links
- Up: every block document 02.01-02.27.
- Down: [A2.04.07 Stock V1.7.8's CRU settings, decoded](../04-cru/07-stock-defaults.md) (CRU defaults decoded).
- Sideways: [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) (orders), [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) (dangerous registers).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): stock-V1.7.8, stock-V1.8.3, munix@8e4d7b4.
