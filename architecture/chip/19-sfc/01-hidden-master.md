# A2.19.01 SFC: the serial flash controller as a hidden bus master

> A2.19.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What is the SPI-flash controller, why does an unused block matter, and how is it kept harmless? A Rockchip SFC (not DesignWare) at
0x6006_0000 with an AHB slave **and its own AHB master**: once out of reset and clocked, one store to `SFC_DMATR` moves up to 16,383
bytes to or from any address in `SFC_DMAADDR`, outside every DMAC1 check. The firmware never uses it, but the boot ROM tries SPI NOR and
SPI NAND on it at every power-on and the loader probes SPI NOR at every boot, so at image entry it is clocked, out of reset and holds
whatever the failed probe left; its interrupt mask resets to **all unmasked** (line 0, the highest-precedence line at equal priority).
Its six pads are the EMMC host's D2-D7, two of them the SD NAND's DAT2/DAT3, so quad mode is impossible on the AP30. The hardware
forces: hold it in reset before any RAM it could reach is live, then gate both clocks, keep line 0 disabled (planned for the start stage; today the reset is held),
and the builder proves no code references it. Status: facts SETTLED by the TRM, the stock image and loader behaviour; the loader's
leftover state and what an access to the gated slave does are open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021901-1 | Base 0x60060000, 64 KiB window; registers 0x000-0x024, 0x080-0x084, 0x100-0x108 | [V TRM] | RK-TRM-1.0 fig. 2-1, ch25.4 |
| F.021901-2 | TRM chapter 25 "Serial Flash Controller (SFC)" pp. 409-420, figs. 25-1 to 25-6 | [V TRM] | RK-TRM-1.0 ch25 |
| F.021901-3 | IP: Rockchip's own SFC: AHB slave + **AHB master (DMA)**, TX/RX FIFOs, x1/x2/x4, "up to 4 chip select", SPI mode 0/3. The same register names appear in the SFC of later Rockchip SoCs | [V TRM] + [S public Linux driver, recalled, not re-checked] | RK-TRM-1.0 ch25.1.1 |
| F.021901-4 | Bus/domain: PD_LOGIC AHB (slave and master); `hclk_sfc` CLKGATE6 bit 15; SPI clock `clk_sfc` CLKGATE0 bit 8 | [V TRM] | RK-TRM-1.0 fig. 1-1, ch3 CLKGATE0/6 |
| F.021901-5 | Interrupt: NVIC line **0** (`sfc_int`, exception 16, vector 0x40), level, active high, core A (not among the lines that reach core B); **no DMAC request** (its own master; "DMA finish" = ISR bit 7) | [V TRM] + [M REC:M3b] | RK-TRM-1.0 tables 2-1, 2-2; REC:M3b; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| F.021901-6 | AP30 use: **unused by stock and by MUNIX** — no access to 0x6006xxxx in the stock image's register-access list, no SFC routine named | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 (no SFC driver) |
| F.021901-7 | **Driven at every boot** by the boot ROM (boot order 1 SPI NOR, 2 SPI NAND, 3 internal flash, 4 microSD, 5 MaskROM USB); the ROM's SFC set-up reprograms GRF_GPIO0A/0B iomux to SFC functions | [V ROM behaviour] | [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |
| F.021901-8 | The loader's last stage probes SPI NOR first at every boot: ~2 ms, one log line, GPIO0_A7/B0-B2 muxed to the SFC during the probe; the eMMC probe muxes them back to EMMC afterwards (handed to the image: GPIO0_A0..A7 and GPIO0_B0..B2 = EMMC) | [V loader behaviour] | [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |
| F.021901-9 | One loader opcode (op 0xFE of its USB mode) jumps into the middle of the ROM's SFC routine with a bad base (never to be used) (**unconfirmed:** the effect was never tested) (**original Hidizs firmware**) ⚠ **Can make the player unusable:** what op 0xFE does was never tested; at the least it crashes the loader until Power is held for about 8 s. Never send it. | [V loader behaviour] | C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence |
| F.021901-10 | Function: SPI-flash command frames (command byte, optional 24/32-bit address, dummy bits, data) in 1, 2 or 4 lanes per phase (CTRL CMDB/ADRB/DATB); data through the AHB slave (SFC_DATA, FIFO-backed: "slave mode") or through the **own AHB master** to/from SFC_DMAADDR, started by writing SFC_DMATR ("master mode", INCR4 or INCR bursts of 32-bit words) | [V TRM] | RK-TRM-1.0 ch25.1.1, ch25.3.1, figs. 25-4..25-6 |
| F.021901-11 | A command moves at most **16,383 bytes** (TRB, CMD bits 29:16 = 2^14 − 1) | [V TRM] + [D] | RK-TRM-1.0 ch25.4 SFC_CMD |
| F.021901-12 | Pins (table 25-1) and the AP30: sio3 GPIO0_A5 (ball D9, `GRF_GPIO0A_IOMUX[11:10]` = 10; emmc_d2 = 01) = **SD NAND DAT2**; sio2 GPIO0_A6 (E10, [13:12] = 10; emmc_d3) = **SD NAND DAT3**; sio1 GPIO0_A7 (C10, [15:14]; emmc_d4), sio0 GPIO0_B0 (D10, `GRF_GPIO0B_IOMUX[1:0]`; emmc_d5), clk GPIO0_B1 (D11, [3:2]; emmc_d6), csn GPIO0_B2 (E11, [5:4]; emmc_d7) = no partner on the SD NAND, maybe routed to the empty eMMC footprint [U] | [V TRM] + [V prelim DS] + [U] | RK-TRM-1.0 table 25-1, ch4 GRF_GPIO0A/0B_IOMUX; RK-DS-1.8 pin table; [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md) F.021806-9 |
| F.021901-13 | Only one chip-select pad exists although the IP supports four | [V TRM] | RK-TRM-1.0 table 25-1 vs ch25.1.1 |
| F.021901-14 | Other functions on these pads: I2C0C (A5/A6), JTAG1 TDI/TDO/TRST (B0-B2) | [V TRM] | RK-TRM-1.0 ch4 GRF_GPIO0A/0B_IOMUX |
| F.021901-15 | SPI clock: `CRU_CLKSEL10_CON` bit 15 `sfc_pll_sel` (0 PLL_MUX_CLK, 1 xin24m), bits 12:8 `sfc_div_con`, `clk = src / (div + 1)`, reset div **3** (÷ 4), source PLL | [V TRM] | RK-TRM-1.0 ch3 CLKSEL10 |
| F.021901-16 | Gates `clk_sfc` CLKGATE0 bit 8, `hclk_sfc` CLKGATE6 bit 15, reset value 0 = **running**; soft reset `SOFTRST1` bit 9 `sfc_srst_sel`, reset value 0 = **released** | [V TRM] | RK-TRM-1.0 ch3 CLKGATE0/6, SOFTRST1 |
| F.021901-17 | After power-on: clocked and out of reset (CRU reset values). After a watchdog reset the SFC's IP logic is reset (rstn_pre), but whether the CRU gates and SOFTRST1 return to their reset values is [U] (the watchdog joins the reset chain after the chip-reset counter, which drives the CRU) → the SFC may be held or released as the previous image left it | [V TRM] + [D] + [U] | RK-TRM-1.0 ch3 reset values, fig. 3-5, ch3.8; test T.02.010-W; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) |
| F.021901-18 | At image entry: the loader opened no gates and asserted no resets (it relies on the ROM and reset state) and its SPI NOR probe has run → **clocked, released, registers as the failed probe left them** (CLKGATE6 = 0 measured; SFC registers not read) | [V loader behaviour] + [M REC:M6a] + [U] | REC:M6a; test T.A2.622-D |
| F.021901-19 | Stock's boot clock set-up gates both clocks (CLKGATE0 0x1FA4 includes bit 8, CLKGATE6 0xEC00 includes bit 15) and holds SOFTRST1 bit 9 (0xFE32) once, and never touches the block again | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021901-20 | MUNIX today holds SOFTRST1 bit 9 in its DMAC1 set-up, together with the EBC and DMAC2 ("until then none of them can write to memory"); the first stage runs that set-up as its fourth step (after interrupts off, the vector table, its timer and the 200 MHz clock set), and the main image runs it again. The DMAC1 service's write check answers "may write" while the SFC is out of reset (**MUNIX, not fixed**). **Clocks left running** (no clock id for the SFC) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c, soc/rknanod/first/first.c, soc/rknanod/include/rknanod/cru.h |
| F.021901-21 | TRM software notice: "sfcsclk need to be kept under 200 MHz. It's better to soft reset the sfc before data transfer" | [V TRM] | RK-TRM-1.0 ch25.6.4 |
| F.021901-22 | SFC_IMR bit = 1 **masks**; reset 0 = **every source unmasked** (the opposite polarity of the MSHC's INTMASK) | [V TRM] | RK-TRM-1.0 ch25.4 SFC_IMR |
| F.021901-23 | TXFTLR resets to 0 and "when the number of transmit FIFO entries is less than or equal to this value, the transmit FIFO empty interrupt is triggered"; the TX FIFO is empty at reset (FSR TXES = 1) → an SFC out of reset may hold `sfc_int` high with nothing to do | [V TRM] + [D] + [U whether TXE fires without a transfer] | RK-TRM-1.0 ch25.4 SFC_FTLR, SFC_FSR; test T.A2.621-D |
| F.021901-24 | Line 0 is the lowest-numbered: at equal priority it wins over every other line; stock leaves it disabled (priority byte 0x90 in the default table) | [V Arm] + [V stock V1.7.8] | ARM-v7M-ARM B1.5.4; STOCK-V1.7.8; [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md) |
| F.021901-25 | The SFC can **not** issue SD commands (no SD protocol) or reach the microSD (different pads) | [D] | RK-TRM-1.0 ch25, table 25-1 |
| F.021901-26 | The EVK's UPGRADE key shorts `SFC_CLK` or `EMMC_CLK` to force MaskROM ⚠ **Can make the player unusable:** a wrong download or a loader upgrade can overwrite the loader area. | [S EVK] | [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md) |
| F.021901-27 | The ROM records which medium booted (BootDevType) in a RAM word the image can read | [V ROM behaviour] | [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |
| F.A21901-1 | What an access to a gated or unpowered target does on this chip, three recorded cases, kept apart: (a) HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); (b) a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; (c) an APB block (I2C0) with its pclk gated lost a store silently and returned the old value, no stall. The SFC is an AHB slave: case (c) does not cover it; its behaviour with `hclk_sfc` gated is [U], a stall as in (b) possible | [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] + [U] | REC:T35; REC:M3; REC:T22; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |

**Register map** (TRM ch25.4):

| F-id | Statement (offset · name · reset · TRM attribute · fields · what it means here) | Mark | Source key |
|---|---|---|---|
| F.021901-28 | 0x000 SFC_CTRL · 0 · RW · 13:12 DATB, 11:10 ADRB, 9:8 CMDB (00 x1, 01 x2, 10 x4), 7:4 IDLE_CYCLE, 1 SHIFTPHASE, 0 SPIM (0 mode 0, 1 mode 3); not writable while SR busy (25.3.1) · unused (held in reset) | [V TRM] | RK-TRM-1.0 ch25.4, ch25.3.1 |
| F.021901-29 | 0x004 SFC_IMR · 0 · RW · 7 DMA finish, 6 SPI error, 5 AHB error, 4 transfer finish, 3 TX empty, 2 TX overflow, 1 RX underflow, 0 RX full; **1 = masked** · if ever released: 0xFF first | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-30 | 0x008 SFC_ICLR · 0 · W1C · same bits | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-31 | 0x00C SFC_FTLR · 0 · RW · 15:8 RXFTLR, 7:0 TXFTLR | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-32 | 0x010 SFC_RCVR · 0 · RO (as printed) · 0: "write 1 to recover the SFC state machine, FIFO state and other logic state" (TRM conflict, F.021901-44) | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-33 | 0x014 SFC_AX · 0 · RO · 7:0 the continuous-read (XIP enhance-mode) byte | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-34 | 0x018 SFC_ABIT · 0 · RW · 0 "flash address bits" (1-bit field as printed); used when CMD ADDRB = 11 | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-35 | 0x01C SFC_ISR · 0 · RW · same 8 sources, 1 = active | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-36 | 0x020 SFC_FSR · 0x2 · RO / RW · 20:16 RXWLVL (entries used; listed RW), 12:8 TXWLVL ("0: fifo is full, 1: left 1 entry"), 3 RXFS, 2 RXES, 1 TXES (reset 1), 0 TXFS; FIFO ≤ 31 entries by field width [D] | [V TRM] + [D] | RK-TRM-1.0 ch25.4 |
| F.021901-37 | 0x024 SFC_SR · 0 · "WO" (as printed) · 0: 0 idle, 1 busy | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-38 | 0x080 SFC_DMATR · 0 · W1C · 0: **write 1 starts the master transfer** · the dangerous store | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-39 | 0x084 SFC_DMAADDR · 0 · RW · 31:0 memory address of the master transfer | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-40 | 0x100 SFC_CMD · 0 · RW / WO · 31:30 CS (0-3), 29:16 TRB bytes, 15:14 ADDRB (00 none, 01 24-bit, 10 32-bit, 11 from ABIT), 13 CONT, 12 WR (0 read, 1 write), 11:8 DUMM (WO), 7:0 CMD opcode (WO) | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-41 | 0x104 SFC_ADDR · 0 · RW · flash address | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-42 | 0x108 SFC_DATA · 0 · RW · slave-mode data port (field named "ADDR" in the TRM) | [V TRM] | RK-TRM-1.0 ch25.4 |
| F.021901-43 | Other offsets: not documented (later Rockchip SFCs have RAWISR 0x28, VER 0x2C) · never touched | [V TRM] (absent) + [S recalled] | RK-TRM-1.0 ch25.4 |
| F.021901-44 | **TRM conflicts**: fig. 3-3 feeds the SFC from mux "S4_8" and divider "S0_0 1~64" (gate G0_8, output "clk_spi") while the register table puts it in CLKSEL10 bit 15 / bits 12:8 (÷ 1..32); S4_8 and S0_0 are I2S0 and core fields → the register table is the one built on (it matches the CLKSEL7 pattern). SFC_RCVR attribute RO with text "write 1 to recover"; SFC_SR attribute WO for a status bit; SFC_FSR RXWLVL listed RW, TXWLVL counts free entries while RXWLVL counts used ones; SFC_CMD DUMM and CMD listed WO, the rest RW; SFC_DATA field named "ADDR"; SFC_ABIT printed as a 1-bit field although ADDRB = 11 takes "the address bits from the ABIT register" (a count needs several bits) [D]; "up to 4 chip select" vs one CS pad; IMR polarity reversed against the MSHC (an easy porting error); the overview and datasheet list SFC boot ("SPI nor or nand") and the ROM tries both. No conclusion here depends on the unresolved sides: the block is held in reset | [V TRM] + [D] | RK-TRM-1.0 fig. 3-3, ch3 CLKSEL10, ch25.4, table 25-1 |

## 3. Derivation
**D1. A second DMA engine outside DMAC1** [D from F.021901-3, F.021901-10, F.021901-11]. An out-of-reset, clocked SFC can write up to
16 KiB anywhere its master reaches, and nothing in DMAC1's descriptor checks sees it. With WR = 0 (flash → memory) it **writes RAM at
DMAADDR** with whatever its inputs read: with no flash and the pads on other functions, constant or pad-level data [U] (T.A2.626-W); with
WR = 1 it reads RAM and shifts it out (to nowhere unless pins are muxed). So the validated-DMA invariant (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) holds
only while the SFC is in reset, which is why today's DMAC1 write check already counts it as a writer.

**D2. Quad mode is impossible; x1/x2 is pin-compatible** [D from F.021901-12]. sio2/sio3 are the SD NAND's DAT3/DAT2, so x4 would take
the internal flash's lines. x1/x2 uses only sio0, sio1, clk, csn = EMMC D4-D7, which the 4-bit SD NAND does not use: electrically the
SFC then reaches only stubs (or the empty footprint). This is exactly what the ROM and the loader exploit when they probe for SPI NOR
without disturbing the SD NAND (the loader re-muxes A7/B0-B2, not A5/A6).

**D3. Keep-off order** (each step with its hardware reason; the start stage's "stop all masters" step of [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md), held
through [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md)):
1. **As early as possible after entry** (before any RAM the SFC master could target holds live data, i.e. before DMA buffers or stacks
   beyond the boot stack are in use): `SOFTRST1 = (1<<25) | (1<<9)` — *stops any master transfer and freezes its registers at reset values*
   (its reset is its only off switch; IMR resets unmasked).
2. Then gate: `CLKGATE0 = (1<<24) | (1<<8)`, `CLKGATE6 = (1<<31) | (1<<15)` — *reset first, gate second: gating a master mid-burst could
   leave it holding the bus; a reset first leaves it idle* [D].
3. NVIC line 0 disabled and its pending bit cleared.
4. Pins: GPIO0_A5/A6 stay EMMC (01); A7/B0-B2 EMMC (as the loader left them) or GPIO with pulls on.
Re-init: after power-on the CRU is back to all-on and released → repeat 1-3 [V CRU reset values]; after a watchdog reset the CRU state is
[U] (F.021901-17) → repeat 1-3; after SYSRESETREQ the CRU is not reset [M REC:M13a] → state as the previous image left it; repeat 1-3
anyway (a previous image might have released it); after a CRU global soft reset (0xFDB9) the CRU resets → repeat [V TRM ch3.4]. Teardown:
nothing (keep held); before a reboot into the loader nothing is needed: the ROM/loader reconfigure it. Cost: 3 write-masked CRU stores +
1 NVIC store ≈ 4 APB stores (≈ 320 ns at pclk 25, ≈ 224 ns at pclk 36). The held state can be confirmed only by reading SOFTRST1 back
(a CRU register, always clocked), not by reading the SFC: a gated or held block may answer with old values or zeros, or stall (F.A21901-1).

**D4. The gap today** [D from F.021901-18, F.021901-20]. Today's first stage asserts the reset in its fourth step, after interrupts off,
the vector table, its timer and a PLL relock to 200 MHz; between image entry and that step the SFC is live as the loader left it, and the
PLL change moves its SPI clock (PLL ÷ 4) under it. Harmless as long as the loader started no master transfer (T.A2.622-D) (**MUNIX, not fixed**). Clocks not
gated costs energy. Whether gating gives a fail-stop is open: the only clock-gated AHB precedent hung the bus until the watchdog (a fail-stop), while the
silent-loss result recorded for an APB block does not apply to this AHB slave (F.A21901-1); T.A2.624-W decides (with the reset held,
T.A2.623-W).

**D5. Bounds** [D]. Max bytes per command / DMA 16,383. Throughput if a flash were attached: x1 at f: f/8 B/s; x4: f/2 B/s (100 MHz →
12.5 / 50 MB/s), capped by "sclk < 200 MHz" (F.021901-21) and the flash. SPI clock at reset: PLL_MUX_CLK / 4: 6 MHz from 24 MHz before
the PLL runs; 50 MHz from today's PLL of 200 MHz; 36 MHz from T-144's 144 MHz. Idle clock power `P ≈ α·C_tree·V²·f` inside the chip,
C_tree unknown → order of µW-mW [U]; gating removes it. Boot time spent on it per boot: ~2 ms (the loader's probe).

**D6. Owner.** Nobody at run time: the start stage holds it off and the builder proves nobody references it. Traced: no board use (pins
collide with the internal flash or reach only stubs, D2), and an unowned bus master must not be live (D1). A future board with an SPI
flash on GPIO0_A7/B0-B2 would make it a kernel driver of its own (x1/x2 only), and the kernel must then know which medium booted
(BootDevType, F.021901-27).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021901-1 | The SFC is a bus master whose only off switch is its reset: SOFTRST1 bit 9 must be asserted before any RAM beyond the boot stack is live and before DMAC1 or any other master is enabled; then both clocks gated (reset first, gate second); the held state is confirmed by reading SOFTRST1 back | D1, D3, D4 | 0 B · ~20 B · 3 CRU stores + 1 CRU load once per boot (≈ 320 ns at pclk 25) · removes idle clock power | a loader-left or stray master transfer writes kernel RAM outside every DMA check | WORKING | [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) |
| R.021901-2 | The interrupt mask resets to all unmasked on the highest-precedence line: NVIC line 0 must stay disabled while the SFC is unused, with its pending bit cleared at boot | F.021901-22..24 | 0 · ~8 B · 2 NVIC stores once · 0 | interrupt storm on the highest-precedence line | WORKING | [B3.02.07 First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over](../../startup/04-first-set-up/07-interrupts-vectors-debug.md) |
| R.021901-3 | A single CRU store re-arms the master: the held state (SOFTRST1 bit 9, CLKGATE0 bit 8 / CLKGATE6 bit 15) must be read back periodically and before the DMA write check is trusted (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | D1, C.021901-1 | 0 · ~16 B · 3 APB loads per audit (≈ 240 ns at pclk 25) · 0 | a live, unowned bus master: a released SFC turns the DMA-write checks blind | WORKING | [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| R.021901-4 | No MPU: the master stays unreachable only if the builder rejects any literal or symbol in 0x6006_0000-0x6006_FFFF outside an explicitly owned driver | D6 | 0 run time · build-time scan · 0 · 0 | a kernel bug or a gadget reaches the master | WORKING | C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |
| R.021901-5 | sio2/sio3 are the SD NAND's DAT3/DAT2: GRF_GPIO0A_IOMUX bits 13:10 must never select 10 (SFC); A7/B0-B2 stay EMMC or GPIO | F.021901-12, D2 | 0 · 0 · 0 · 0 | the internal flash loses DAT2/DAT3; contention if the SFC runs | SETTLED (forced by table 25-1) | [B5.01.10 Pin function changes with an owner check (door operation 10)](../../startup/07-door-operations/10-pin-function.md) |
| R.021901-6 | Three unused blocks (SFC, EBC, DMAC2 until core B wants it) can write RAM on their own: they must be stopped together, from one list, so a new unused master cannot be forgotten | D3, [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) | 0 · ~16 B table · 0 · 0 | one master forgotten live | WORKING | C1.01.21 Unused blocks: the keep-off policy and the reasons, [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021901-1 | The loader left a master transfer running (not expected for a failed probe) | RAM written after entry: reset at the first opportunity (D3 step 1) | T.A2.622-D |
| E.021901-2 | SFC released by a stray CRU store, IRQ 0 enabled (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | storm on line 0: line 0 never enabled; audit | T.A2.621-D |
| E.021901-3 | SFC released + stray DMATR (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | RAM corruption: audit SOFTRST1 bit 9 before trusting the DMA write check | T.A2.626-W |
| E.021901-4 | Access to SFC registers with `hclk` gated | unmeasured [U]: a stall until the watchdog (as the clock-gated AHB precedent, F.A21901-1) or a completed access; nobody accesses it, and nothing may rely on either outcome | T.A2.624-W |
| E.021901-5 | Someone muxes A5/A6 to the SFC | internal flash fails in 4-bit; refuse in the GRF owner; the EMMC host recovers after the mux is restored | — |
| E.021901-6 | A future board with SPI NOR on A7/B0-B2 | the ROM boots from it **before** the internal flash: a driver of its own; the kernel reads BootDevType | — |
| E.021901-7 | Development hardware with an SPI NOR carrying an IDB | boots independently of the internal flash | — |
| E.A21901-1 | Watchdog reset: CRU state after the bite unknown (F.021901-17) | repeat D3 steps 1-3 regardless of what SOFTRST1 reads | T.02.010-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021901-1 | Gate both clocks (as stock) | idle clock-tree power removed; a stray access then stalls (a fail-stop) or completes harmlessly [U, F.A21901-1] | 0 · ~8 B · two write-masked CRU stores at boot · ≤ 0.1 mA expected [U] | high (power magnitude [U]) | T.A2.625-B | open: [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md), C4.02.07 Gate masks |
| O.021901-2 | Combine the three unused bus masters into one early step with a build-time list (R.021901-6) | a new unused master cannot be forgotten | ~16 B table · 0 · 0 · 0 | high | — | open: C1.01.21 Unused blocks: the keep-off policy and the reasons |
| O.021901-3 | Builder address check for 0x6006xxxx (R.021901-4) | no code path reaches the master | build time only | high | — | open: C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021901-1 | the hidden master's off state | its reset released by a stray CRU store: the master can run again (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | the DMA write check / SOFTRST1 audit | re-assert | R.021901-3 |
| C.021901-2 | any RAM its master reaches (a kernel stack, the vector table, a DMA descriptor) | a released SFC started as a master by stray stores: it writes RAM outside every DMAC1 check (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | nothing in hardware; maybe the AHB-error / DMA-finish bits; stack/heap canaries, table CRCs | restart (RAM overwritten) | R.021901-1; clocks gated (a store to the gated slave then stalls or is lost [U]) |
| C.021901-3 | an SPI frame on whatever pads are muxed to the SFC | SFC_CMD (+ slave writes); with none muxed nothing leaves the chip | SR busy | — | reset held |
| C.021901-4 | internal flash transfers | GRF_GPIO0A_IOMUX bits 13:10 = 10 (A5/A6 → sfc_d3/d2): every 4-bit transfer fails; if the SFC runs it drives the card's DAT lines (contention) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** a running SFC drives the SD NAND's DAT2/DAT3 lines against the card; a lasting contention may damage the pads of the SoC or of the SD NAND, and with them the internal flash. | DCRC/SBE on the EMMC host | restore mux | R.021901-5 (GRF write-masked, pin set-up only) |
| C.021901-5 | nothing (stubs) | GRF_GPIO0A [15:14], GPIO0B [5:0] = 10: the SFC reaches the D4-D7 stubs; in reset: idle levels only (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | — | leave EMMC or GPIO |
| C.021901-6 | timing of a running SFC | CRU CLKSEL10 bits 15, 12:8: SPI clock above the 200 MHz limit — only matters if running (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | — | leave reset value; gate |
| C.021901-7 | energy | CLKGATE0 bit 8 / CLKGATE6 bit 15 cleared: clocks back on, slave reachable again (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | audit | re-gate | R.021901-3 |
| C.021901-8 | availability | SFC_IMR = 0 (reset) + NVIC line 0 enabled: possible storm on the highest-precedence line (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | watchdog / starved tasks | — | R.021901-2 |
| C.021901-9 | the boot | a foreign SPI flash on the pads (physical) (**hardware** (no software can fix it)) | — | remove it | — |

A released SFC could write RAM, so it is held in reset, its clocks are gated, and the held state is read back (R.021901-1, R.021901-3).

## 8. Protection and security
- **Software: a hidden DMA master.** Any code that can store to the CRU (to release SOFTRST1 bit 9) and to 0x6006_0000 gets an
  arbitrary-address write of up to 16 KiB (data it does not choose, unless it controls the pads physically): enough to corrupt the kernel.
  No MPU and no peripheral privilege check means no hardware stops it [M REC:T34: no block refused an unprivileged read; CRU writes not tried]; the weakest path is core-B code, which can do both
  stores (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defences: the address rules for app code (no CRU, no peripheral addresses), reset + gating at boot, periodic audit of SOFTRST1 bit 9
  and the two gates (3 loads), the builder check (R.021901-4). The gadget view: C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention; DMA runaway as a fault class: C10.03.03 DMA runaway.
  Persistence: none by itself (RAM only); it lasts until the next reset unless it corrupts something that is later written to flash.
- **Physical:** the boot ROM tries SPI NOR on GPIO0_A7/B0-B2 **first** (F.021901-7). Someone who can solder four wires (CS, CLK, DI, DO — all on
  pads the SD NAND does not use, balls C10, D10, D11, E11, or the empty footprint if routed) and an SPI NOR carrying an IDB gets their code
  run before the internal flash is even read: every software defence on the internal flash is bypassed [D from the ROM order + table 25-1].
  Nothing in software can prevent it (the ROM is fixed) (**hardware** (no software can fix it)); a player is a low-value target, but it means **no secret on the device can rely on
  "only our loader runs"** ([A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021901-1 | T.A2.621-D: read NVIC ISPR0 bit 0 at entry, before any SFC/CRU change (the loader keeps pending bits) | 0 (no event without a transfer) | 1 → the reset-state SFC asserts line 0: line 0 must never be enabled, and holding reset early matters for interrupts too | F.021901-23, R.021901-2 |
| Q.021901-2 | T.A2.622-D: at entry read SFC_SR, SFC_CMD, SFC_CTRL, SFC_ISR, SFC_DMAADDR (clocks are on) | SR = 0 (idle), CMD holds the probe opcode (READ ID-like), DMAADDR 0 | SR = 1 or DMAADDR ≠ 0 → a master transfer may have been set up: reset must be the first instruction | F.021901-18, D3 |
| Q.021901-3 | T.A2.623-W: read SFC_FSR with SOFTRST1 bit 9 = 1 | a value (0 or 0x2), no stall | stall → a stray access is a hang | D4 |
| Q.021901-4 | T.A2.624-W: watchdog running, step mark in PMU-SRAM; gate `hclk_sfc`; write then read a scratch-like field | stall, watchdog reset (as the clock-gated AHB precedent) | value returned (0 or stale): gating gives no fail-stop | O.021901-1, E.021901-4, [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| Q.021901-5 | T.A2.625-B: USB meter, screen off, gating both SFC clocks on vs off, 1 min each | ≤ 0.1 mA (below meter resolution) | ≥ 0.5 mA (the unused-block gating list matters for the battery) | O.021901-1, C4.02.07 Gate masks |
| Q.021901-6 | T.A2.626-W (needs approval before a player run): release reset, DMA-read 64 bytes into a dedicated RAM buffer surrounded by guard words, re-hold reset | constant bytes (0x00 or 0xFF), guards intact | data varying with pad states, or guards overwritten (master overran TRB) | D1 (the attack primitive; what a released SFC writes) |
| Q.A21901-1 | T.02.010-W: after a watchdog reset read SOFTRST1 bit 9, CLKGATE0 bit 8, CLKGATE6 bit 15 before any write | reset values (released, running) or the previous image's values | — (either outcome is handled by E.A21901-1) | F.021901-17 |

## 10. Cross-links
- Up: C1.01.21 Unused blocks: the keep-off policy and the reasons — why unused blocks are held; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 0; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE0/6, SOFTRST1; [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md);
  [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — GPIO0A/0B iomux; [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) — the ROM's probe order.
- Down: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — stop all masters; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — SFC held from the start stage on; C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention;
  C10.03.03 DMA runaway; C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width; C4.02.07 Gate masks.
- Sideways: [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) — the other hidden master; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md);
  [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md) — shared pads; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md); [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) — no root of trust.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch1 fig. 1-1 (p. 16); ch2 tables 2-1, 2-2, fig. 2-1; ch3 CLKSEL10, CLKGATE0/6, SOFTRST1, fig. 3-3 (p. 22), fig. 3-5, § 3.4, § 3.8; ch4 GRF_GPIO0A/0B_IOMUX; ch25 (pp. 409-420), ch25.4 register map, table 25-1, ch25.6.4.
- RK-DS-1.8 — pin tables (balls D9, E10, C10, D10, D11, E11).
- ARM-v7M-ARM — B1.5.4.
- STOCK-V1.7.8 — boot clock and reset set-up; default IRQ priority table; register-access list (no SFC access).
- MUNIX@8e4d7b4 — soc/rknanod/dmac/dmac.c, soc/rknanod/first/first.c, soc/rknanod/include/rknanod/cru.h.
- REC:M6a, REC:M3b, REC:M3, REC:M13a, REC:T34, REC:T22 (2027-01-01), REC:T35 (2027-01-01).
