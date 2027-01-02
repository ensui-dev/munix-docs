# A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)

> A2.18.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What are the two storage hosts of the RKNanoD, how are they built inside, how are they reset, and who may touch them? One
Synopsys DesignWare Mobile Storage Host in Rockchip's old "rk2928" configuration, instantiated twice: **SDMMC** at 0x6002_0000
(the microSD slot) and **EMMC** at 0x6003_0000 (the internal SD NAND). Each host is an AHB slave in PD_LOGIC with two clock
domains (bus side on `hclk`, card side on `cclk_in`), one card, an external-DMA handshake to DMAC1, **no bus master of its own**, a
32-word FIFO and no version or configuration registers. The two clock domains explain most programming rules: the card side copies
register values only when it takes a command, and nothing happens on the pins without `cclk_in`. The hardware forces one writer per
host (registers are not write-masked, a command is a multi-register transaction); the kernel places that writer on core A. Status:
block facts SETTLED by the TRM and the stock image; which CRU soft-reset bit resets the EMMC host is derived, not yet tested.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021801-1 | Instances: **SDMMC** 0x60020000 and **EMMC** 0x60030000, 64 KiB windows each; registers 0x000-0x104, FIFO window from 0x200 | [V TRM] | RK-TRM-1.0 fig. 2-1 p. 17 ("SDMMC/SDIO" at 0x6002) |
| F.021801-2 | TRM chapter 10 "SDMMC & SDIO" (pp. 185-222) and chapter 11 "EMMC" (pp. 223-260) describe the two hosts | [V TRM] | RK-TRM-1.0 ch10, ch11 |
| F.021801-3 | Chapter 11 is a copy of chapter 10: a normalised text diff shows only renumbered steps, the pin table and "8-bit" in the overview; the EMMC registers keep the names `SDMMC_*`; list numbering restarts mid-way ("5. Before disable the clocks", "7. Check if the card is connected") | [V TRM] + [D diff] | RK-TRM-1.0 ch10 vs ch11 |
| F.021801-4 | IP = DesignWare mobile storage host, "rk2928" class: one card per host, **external DMA interface only (no internal descriptor DMA)**, no VERID / HCON / UHS registers in the map, no drive/sample phase clocks, FIFO 32 words of 32 bit | [V TRM] register summary + [D § 3 D2] + [S public driver] | RK-TRM-1.0 ch10.4; DW-MSHC-public |
| F.021801-5 | Bus: AHB slave on the PD_LOGIC AHB; the bus-interface unit is clocked by `hclk_sdmmc` / `hclk_emmc`, gates of `hclk_logic` (CLKGATE6 bits 11 / 12) | [V TRM] | RK-TRM-1.0 fig. 1-1 p. 16, figs. 3-2/3-3, CLKGATE6 |
| F.021801-6 | Power domain PD_LOGIC (VD_LOGIC), on whenever core A runs: there is nothing to power-switch for the hosts | [V TRM] | RK-TRM-1.0 table 5-1 |
| F.021801-7 | AP30 use: **both hosts used**. EMMC = the internal TM3F04GUAI SD NAND (SD 2.0, standard capacity, 4-bit); SDMMC = the microSD slot | [V stock V1.7.8] + [M REC:M6a, REC:M6b] | STOCK-V1.7.8; REC:M6a; REC:M6b |
| F.021801-8 | The region 0x6000_0000-0x7FFF_FFFF is **Normal, write-back write-allocate, executable** in the Armv7-M default map; with no MPU that applies to every host register and to the FIFO window | [V Arm] | ARM-v7M-ARM B3.1 table B3-1 p. B3-592; ARM-M3-TRM-r2p0 (DDI 0337G) table 4-2 |
| F.021801-9 | **BIU** (bus interface unit): the AHB slave registers, the interrupt logic, the data FIFO (RAM) and the external-DMA handshake (`dma_req` / `dma_ack`, visible in STATUS bits 31/30); clocked by `hclk` | [V TRM] | RK-TRM-1.0 ch10.3.2 |
| F.021801-10 | **CIU** (card interface unit): command path, data path, card clock generator (`CLKDIV`, `CLKENA`), CRC7/CRC16 generators and checkers, timeouts; clocked by `cclk_in` from the CRU (`clk_sdmmc` / `clk_emmc`) | [V TRM] | RK-TRM-1.0 ch10.3.2 |
| F.021801-11 | BIU and CIU are in **different clock domains**. The CIU copies register values across only when it takes a command: a normal command copies CMD, CMDARG, TMOUT, CTYPE, BLKSIZ, BYTCNT; an "update clock registers only" command copies CLKDIV, CLKSRC, CLKENA | [V TRM] | RK-TRM-1.0 ch10.4 CMD bit 21 |
| F.021801-12 | Writing CLKDIV or CLKENA does nothing on the pins until an update command has been accepted | [D § 3 D1] | from F.021801-11 |
| F.021801-13 | The host has no descriptor registers: **it can never write RAM on its own**; only DMAC1 (requests 12/13) or the CPU move its data | [V TRM] register map + [D § 3 D2] | RK-TRM-1.0 ch10.4, ch10.1 ("Supports DMA controller for data transfers") |
| F.021801-14 | CTRL bit 0 `controller_reset` resets the BIU/CIU interface, the CIU state machines, CTRL bits 6-8 and CMD `start_cmd`; **not** the registers, the FIFO, the DMA interface or the interrupt bits; self-clears after 2 hclk + 2 cclk_in | [V TRM] | RK-TRM-1.0 ch10.4 CTRL bit 0 |
| F.021801-15 | CTRL bit 1 `fifo_reset` resets FIFO pointers and counters and self-clears when done; bit 2 `dma_reset` resets the external-DMA interface logic, "abruptly terminates any DMA transfer", and self-clears after 2 hclk | [V TRM] | RK-TRM-1.0 ch10.4 CTRL bits 1, 2 |
| F.021801-16 | CRU `SOFTRST1` bit 1 `sdmmc_srst` resets the SDMMC host. The loader pulses it before jumping, yet the EMMC host was intact at image entry, so bit 1 is **not** the EMMC host | [V TRM] + [M REC:M6a] + [D § 3 D3] | RK-TRM-1.0 ch3 SOFTRST1; REC:M6a |
| F.021801-17 | CRU `SOFTRST1` bit 2 `sdio_srst` is, by elimination and by naming, the **EMMC** host's reset: fig. 3-3 calls the block fed by `emmc_pll_sel` (CLKSEL7 bit 15, gate G1_9) "SDIO"; the address map calls 0x6002 "SDMMC/SDIO" | [V TRM] figures + [D § 3 D3, medium] | RK-TRM-1.0 fig. 3-3 p. 22, fig. 2-1; test T.02.154-W |
| F.021801-18 | Stock never asserts SOFTRST1 bit 2: its boot table writes SOFTRST1 = 0xFE32 (bit 2 = 0); its pin-and-clock routine releases bit 1 for **both** hosts | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021801-19 | Fig. 1-1 draws a separate "SDIO" box under SDMMC with no pins; SOFTRST1 bit 2 is named "sdio"; fig. 3-3's "SDIO" block is the EMMC clock | [V TRM] | RK-TRM-1.0 fig. 1-1, fig. 3-3 |
| F.021801-20 | **Power-on** resets the hosts completely (registers included). A **watchdog** reset joins the reset chain *after* the chip-reset counter (soc_wdt_rstn is ANDed with chiprstn through sync logic) and drives rstn_pre, which "is used to generate power on reset of all IP": the host's IP logic and registers are reset [D from the figure]. The CRU (the host's clock selects in CLKSEL7, its gates) is driven by chiprstn, which a watchdog bite does not re-run: CRU/PLL state after a watchdog reset is [U] | [V TRM] fig. 3-5 + § 3.8 text + [D] + [U] | RK-TRM-1.0 fig. 3-5 p. 23, ch3.8 p. 24; test T.02.010-W |
| F.021801-21 | SYSRESETREQ: not documented for this block; CRU and GRF were seen **not** reset by it and the USB PHY kept its state → the hosts and DMAC1 keep theirs too: a host can be mid-transfer and a DMA channel running when the new image starts | [M REC:M13a] + [D] | REC:M13a; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
| F.021801-22 | `PWREN` drives an output port `card_power_en`; "programming depends on the implemented external circuitry". Only the EMMC host has a pad for it (GPIO0_A0, iomux 01); the SDMMC host has **no power, reset, detect or write-protect pad at all** (table 10-7: CMD, CLK, D0-D3; table 11-7 adds PWREN and RSTN) | [V TRM] | RK-TRM-1.0 ch10.4 PWREN, ch10.5.2 "Power Control", tables 10-7, 11-7 |
| F.021801-23 | Register accesses are AHB slave accesses on the PD_LOGIC AHB from core A's System bus (0x6000_0000 is not the Code region); no access figure for this block was measured | [V Arm] + [U] | ARM-M3-TRM-r2p0 (DDI 0337G) ch12; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) holds the general numbers |
| F.021801-24 | Upper bound from a measurement: polled PIO reads reached 10.6 MB/s with core A at 48 MHz → ≈ **18 core cycles (375 ns at 48 MHz) per 32-bit word** for the whole loop (STATUS read, up to 4 FIFO loads, 4 stores, loop and limit checks), so one FIFO load costs well under 18 cycles at 48 MHz | [D from M REC:M6a, 48 MHz] | REC:M6a |
| F.021801-25 | Core B reaches the hosts only through the bridge and gets **no MSHC interrupt** (lines 3/4 are not among those that reach core B). Core B's cost for a host register was **not measured**; the nearest recorded rows are core B → SYSRAM0 at 8.7-9.4 cycles (core B 48 MHz), 5.8-7.3 (100 MHz), 8.7-10.4 (200 MHz + response cycle), and an APB access ≈ 12 core-B cycles back to back, 11-21 inside a loop over the bridge and up to 8 more while core A uses the same block (REC:T45) | [M REC:T10 2026-12-21/22, clocks as given] + [M REC:T45] + [M REC:M3b] + [U for the MSHC itself] | REC:T10; REC:T45; REC:M3b; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| F.021801-26 | TRM text references CTRL bit 24 `enable_OD_pullup`, `card_voltage_a/b` and `use_internal_dmac` (init step 1, "Power Control", alternative boot step 3), but CTRL bits 31:9 are "reserved" → MMC open-drain identification cannot be selected; stock's MMC path uses single-device push-pull | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch10.4 CTRL, ch10.5; STOCK-V1.7.8 |
| F.021801-27 | The overview (ch1) says "SD/MMC SPI mode" and "8-bit pre-scale register in SCU block"; ch10.2 says "except SPI mode"; no SCU exists | [V TRM] | RK-TRM-1.0 ch1 (feature list), ch10.2 |
| F.021801-28 | "CE-ATA" and descriptor-DMA sentences (IDSTS, IDINTEN, RI) are left over from the IP's generic manual; boot-mode step "write 0xffff_ffff to IDSTS @0x8C" (10.5.3 step 2) addresses nothing | [V TRM] + [D] | RK-TRM-1.0 ch10.5.3 |
| F.021801-29 | Stock: one driver for both hosts (controller 0 = SDMMC, 1 = EMMC), one state block per host | [V stock V1.7.8] | STOCK-V1.7.8 (debug strings) |
| F.021801-30 | Stock host init: clock on, a full controller reset polled for ≤ 1 ms, FIFOTH 0x300F0010, 1-bit, TMOUT at its reset value, all statuses cleared, the command, data and error interrupts unmasked ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)), its handler and NVIC line enabled, then the interrupt enable | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021801-31 | MUNIX host init today: hclk and cclk gates on; SDMMC only: reset release (never assert) and pins GPIO1_A5-A7, B0-B2 to function 1; EMMC: no reset and no pin change (relies on the set-up found at image entry); CTRL = 7 with a 50 ms poll; INTMASK 0 and CTRL bit 4 clear (polled); RINTSTS cleared; FIFOTH 0x300F0010 (stock's); TMOUT 0xFFFFFFFF; CTYPE 0; PWREN 1; card clock 400 kHz. No USRID canary (**MUNIX, partly fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.A21801-1 | A missing clock or power on this chip, three recorded cases, kept apart: (a) HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); (b) a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; (c) an APB block (I2C0) with its pclk gated lost a store silently and returned the old value, no stall. The hosts are AHB slaves: case (c) does not cover them, and what a host register access with `hclk` gated does is [U] — a stall as in (b) stays possible; a missing power or clock shows as zeros, old values or a hang, never as a correct answer | [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] + [U] | REC:T35; REC:M3; REC:T22; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| F.021801-32 | DEBNCE reset value: the register table says 0x00FFFFFF; ch10.5.2 says "default: 0x0fffff" (TRM conflict; no consequence, no detect pad) | [V TRM] | RK-TRM-1.0 ch10.4 DEBNCE, ch10.5.2 |

**Register map** (both instances; offsets from the instance base; reset values from the TRM register summary; field tables in the
documents named):

| F-id | Statement (offset · name · reset · access · what the hardware means for its use) | Mark | Source key |
|---|---|---|---|
| F.021801-33 | 0x000 CTRL · 0 · RW, bits 0-2 self-clearing: resets at init and on error ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)); bit 4 `int_enable`; bit 5 `dma_enable` only around a DMA transfer ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)); bits 6-8 (SDIO) unused | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-34 | 0x004 PWREN · 0 · RW bit 0: drives `card_power_en`; stock and MUNIX write 1 to power a card ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-35 | 0x008 CLKDIV · 0 · RW 7:0: changed only through the clock procedure ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-36 | 0x00C CLKSRC · absent from the summary · access unknown: stock and MUNIX write 0; with one divider, 0 is the only meaningful value [D] | [V stock V1.7.8] + [V munix@8e4d7b4] + [D] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021801-37 | 0x010 CLKENA · 0 · RW bits 0, 16: card clock on / low-power stop ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-38 | 0x014 TMOUT · 0xFFFF_FF40 · RW: 31:8 data / host timeout, 7:0 response timeout ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-39 | 0x018 CTYPE · 0 · RW bits 0, 16: bus width ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-40 | 0x01C / 0x020 BLKSIZ / BYTCNT · 0x200 / 0x200 · RW: block size / byte count ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-41 | 0x024 INTMASK · 0 · RW 15:0; bit 16 listed RO ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-42 | 0x028 / 0x02C CMDARG / CMD · 0 / 0 · RW: the command; a CMD store is the one store that acts on the card ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md), [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-43 | 0x030-0x03C RESP0-3 · 0 · RO: responses ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-44 | 0x040 / 0x044 MINTSTS / RINTSTS · 0 · RO (bit 16 RW) / write-1-to-clear ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-45 | 0x048 STATUS · 0x0000_0406 · RO ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-46 | 0x04C FIFOTH · 0 · RW ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-47 | 0x050 CDETECT · 0 · RO bit 0: the `card_detect_n` input has **no pad on either host** (SDMMC none in table 10-7, EMMC none in 11-7) → constant, unused [D]; its value [U] (test T.A2.601-D) | [V TRM] + [D] + [U] | RK-TRM-1.0 ch10.4, tables 10-7, 11-7 |
| F.021801-48 | 0x054 WRTPRT · 0 · listed RW bit 0: the `card_write_prt` input has no pad → no hardware write protection exists [D] | [V TRM] + [D] | RK-TRM-1.0 ch10.4 |
| F.021801-49 | 0x058 (GPIO register in the generic IP) · absent · unknown: never touched [U] | [V TRM] (absent) | RK-TRM-1.0 ch10.4 |
| F.021801-50 | 0x05C / 0x060 TCBCNT / TBBCNT · 0 · RO: byte counters ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-51 | 0x064 DEBNCE · 0x00FF_FFFF · RW 23:0: card-detect debounce in hclk cycles; no detect pad → irrelevant; stock writes 600000 | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch10.4; STOCK-V1.7.8 |
| F.021801-52 | 0x068 USRID · 0 · RW: "can also be used as scratch pad" → usable as a reset canary ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) O.021808-2) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-53 | 0x06C-0x074 (VERID, HCON, UHS_REG in the generic IP) · absent · unknown: nothing to read depth or features from; depth 32 and FIFO offset 0x200 must be build constants [S public driver behaviour] (test T.A2.600-D) | [V TRM] (absent) + [S] | RK-TRM-1.0 ch10.4; DW-MSHC-public |
| F.021801-54 | 0x078 RST_n · 0x1 · RW bit 0: card hardware reset, `rstn` pad on EMMC only ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md)) | [V TRM] | RK-TRM-1.0 ch10.4, table 11-7 |
| F.021801-55 | 0x080-0x09C (descriptor-DMA registers BMOD, PLDMND, DBADDR, IDSTS, IDINTEN, DSCADDR, BUFADDR in the generic IP) · absent: nothing there [D] (F.021801-28) | [V TRM] (absent) + [D] | RK-TRM-1.0 ch10.4 |
| F.021801-56 | 0x104 BACK_END_POWER · 0 · RW bit 0: output port without a pad → no effect [D] | [V TRM] + [D] | RK-TRM-1.0 ch10.4 |
| F.021801-57 | 0x200 FIFO window · 0 · RW: data window; **reads pop, writes push** ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md), [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md)) | [V TRM] | RK-TRM-1.0 ch10.4 |
| F.021801-58 | Any other offset: unknown; never touched | [V TRM] (absent) | RK-TRM-1.0 ch10.4 |

## 3. Derivation
**D1. Two clock domains → four programming consequences** [D from F.021801-9..11, TRM CMD bit 31].
1. A clock-register store takes effect only through an update command (F.021801-12) → the clock procedure of [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md).
2. `start_cmd` is a cross-domain handshake: software sets it, the CIU clears it after latching → no command register may be written
   while it is set ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)).
3. The handshake needs `cclk_in`: a command store while `cclk_in` is gated stays latched in the BIU and goes out when the clock
   returns (nothing in the TRM discards it) → E.021804-1 and the fail-stop caveat in [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md).
4. `controller_reset` self-clears only after 2 hclk + 2 cclk_in (F.021801-14): **any CTRL reset or command needs `cclk_in` running**
   (R.021801-2). What would break it: a CIU that resets asynchronously (not stated anywhere) [U].

**D2. Why the host cannot corrupt RAM by itself.** No descriptor registers, no master port (F.021801-4, F.021801-13): every RAM write
caused by a storage transfer is a DMAC1 transfer or a CPU store. So the RAM-safety argument for storage reduces to DMAC1's validated
transfers (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked: every DMAC1 transfer is checked against the caller's buffer before it starts) plus the BYTCNT/BLKSIZ bounds ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)). Contrast with the SFC and the EBC, which are bus masters and can write RAM on their own ([A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md),
[A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md)).

**D3. Which soft reset belongs to which host.** Facts: the loader pulses SOFTRST1 bit 1 before the jump, and at image entry the
EMMC host's registers still held the loader's settings (CLKENA 0x10001, CTRL 0x10, STATUS response index 17) [M REC:M6a]; so bit 1
did not reset the EMMC host. Bit 1 is named `sdmmc_srst`, bit 2 `sdio_srst`; fig. 3-3's "SDIO" block is driven by the EMMC clock
select. Conclusion: bit 1 = SDMMC, bit 2 = EMMC [D medium]. What would break it: bit 2 resetting nothing or the SDMMC host (test
T.02.154-W). Consequence: stock and the loader "reset the EMMC host" with bit 1, which misses it ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md)).

**D4. Lifecycle orders** (each step with its hardware reason; the per-path rules are in A2.18.02-05; the owner of each step is the
start stage's bring-up or door operation 5, see § 4 "Applied in").
- *Init from power-on* (host registers at reset values; after a watchdog reset the host registers are at reset values too, but the
  CRU clock select and gates must be re-read, F.021801-20):
  1. CRU: ungate `hclk_*` then `clk_*` (CLKGATE6 bit 11/12, CLKGATE1 bit 8/9); release the host's SOFTRST1 bit. *The BIU needs
     hclk to accept register writes; the CIU needs cclk_in for step 4* (R.021801-2).
  2. CLKSEL7: 24 MHz source, divider 0 (one write-masked store). *A known 24 MHz before any divider math; the crystal does not depend
     on the PLL* ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)).
  3. GRF iomux for the instance's pins ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md)); pulls left on. *Before the first clock edge reaches the card.*
  4. CTRL = 7; poll bits 2:0 = 0 (≤ 10 ms). *Clean state machines, FIFO and DMA interface.*
  5. RINTSTS = 0xFFFFFFFF; INTMASK per design; FIFOTH = 0x300F0010; TMOUT = 0xFFFFFF40 (or 0xFFFFFFFF); CTYPE = 0; CLKSRC = 0;
     USRID = canary. *TRM 10.5.2 steps 3, 6.*
  6. PWREN = 1; wait the card's power ramp ("wait for regulator/switch ramp-up time"); on the AP30 both cards are powered by the
     board whenever the player is on [D, no switch known] → no wait beyond the board's own.
  7. Card clock 400 kHz by the clock procedure with CLKENA bit 0 = 1, bit 16 = 0 during identification (the 74-clock rule needs a
     running clock [S SD301 § 6.4.1]).
  8. First command CMD0 with `send_initialization` (80 clocks) [V TRM CMD bit 15].
  9. CTRL bit 4 only after the ISR exists and RINTSTS is clear [V TRM 10.5.2 step 3].
- *Init after the stock loader (normal boot)* [M REC:M6a for EMMC]: the loader leaves the EMMC host at 24 MHz 1-bit, CTRL 0x10
  (`int_enable` 1 but NVIC lines disabled), CLKENA 0x10001, FIFOTH stock, PWREN 1, card selected in TRAN after CMD17 reads. Do: NVIC
  line off → CTRL = 7 → init from step 5. The card is not busy (the loader only reads), so CMD0 is safe. The SDMMC host was pulsed by
  SOFTRST1 bit 1 and is at reset values (if T.02.154-W confirms bit 1 = SDMMC).
- *Re-init after SYSRESETREQ or a crash restart* (CRU and GRF not reset, F.021801-21). The previous image may have left a DMA channel
  running into RAM this image now uses, a host mid-transfer, a card in RCV or PRG. Order: (1) **DMAC1: disable every channel first**
  (ChEnReg with write enables) — *a running channel writes RAM* ([A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md)); (2) each host: CTRL = 7 (ungate `cclk_in` first if
  CLKGATE1 has it gated, R.021801-2); clear CTRL bit 5; (3) each card: busy wait ≤ 3 s, CMD12 if stuck, then CMD0 (R.021805-3);
  (4) init from step 5.
- *Teardown* (before SYSRESETREQ, power-off, an update reboot, handing the card to USB): (1) stop accepting requests; finish or stop
  the transfer in flight (CMD12); (2) busy wait ≤ 3 s per card — *the 8 s power cut gives no warning; an orderly power-off must not
  cut a programming card*; (3) CTRL bit 5 = 0; DMAC channel off; (4) leave PWREN = 1, card selected or idle; the loader re-identifies
  with CMD0 anyway; (5) optional energy step: CLKENA = 0 + update, gate `clk_*` and `hclk_*` (only after 1-4). System-wide order:
  [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (the start stage stops masters and quiesces storage before anything else).

**D5. Why one writer per host, and why on core A** (traced): (1) only core A receives lines 3/4 [M REC:M3b]; only DMAC1 has requests
12/13 [V TRM table 2-2], and DMAC1 is core A's; (2) most registers are not write-masked (CTRL, CMD, CMDARG, FIFOTH …) → a
read-modify-write needs one writer per host [V TRM register descriptions]; (3) a command is a multi-register transaction (BLKSIZ,
BYTCNT, CMDARG, FIFO fill, CMD, then a data phase) and the card is a state machine (tran / data / rcv / prg): an interleaved second
writer breaks both [D]; (4) the shared CRU (`CLKSEL7`, `CLKGATE1/6`, `SOFTRST1`) and GRF (`GPIO1B_IOMUX` holds SDMMC D1-D3 **and**
EMMC RSTN) are write-masked, so two per-host writers never race on them [V TRM ch3/ch4]; and (5) core B has no interrupt from the hosts
and a slower path to them (F.021801-25) [D]; (6) unprivileged code has no peripheral privilege check to stop it (§ 8) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Two hosts run
from two tasks share nothing the kernel must serialise (C6.00.03 The two hosts are independent).

**D6. Figures at the operating points.** The only timed figure of this document is F.021801-24 (measured at core A 48 MHz): 18
cycles per word = 375 ns. Today (core A 200 MHz + response cycle) and on T-144's points the loop is bounded by the host's AHB
slave and the card clock, not by core cycles; the per-word figure at 144 / 200 MHz was not recorded [U] (transfer rates per clock are
in [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md)).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021801-1 | A host's registers are not write-masked and a command is a multi-register transaction against a card state machine: each host needs exactly one writer at a time; only core A receives its interrupt and owns its DMA requests | D5, F.021801-25 | 0 B · 0 B · 0 cycles · 0 (structural; one caller) | interleaved transactions, broken card state machine; a second writer shows as HLE ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md)) | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller), C1.01.16 Storage host for the card slot (SDMMC controller) (the kernel's single writer per host) |
| R.021801-2 | `cclk_in` must run whenever a CTRL reset or a command is issued; after any ungate of `clk_*`, a latched `start_cmd` can fire: check `start_cmd` = 0 or reset the controller before CLKENA | D1 item 4, F.021801-14 | 0 B · ~12 B [E] · 1 CRU load (APB, ≈ 2 pclk = 80 ns at pclk 25, ≈ 56 ns at pclk 36) + 1 AHB load per ungate · 0 | reset never completes; a latched stray command fires at ungate (E.021804-1) | SETTLED (forced by F.021801-14) | [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) (host init, reset, clock) |
| R.021801-3 | SYSRESETREQ resets neither the hosts nor DMAC1 (F.021801-21): after it, DMAC1 channels must be disabled before any host or RAM work, then the orders of D4 | D4, F.021801-21 | 0 B · ~24 B [E] · ≈ 8 stores at entry · 0 | DMA writes into RAM the new image uses; CMD0 to a programming card | WORKING | [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md), [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md), [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md) |
| R.021801-4 | There are no VERID / HCON / descriptor-DMA / GPIO registers: FIFO depth 32 and FIFO base 0x200 are build constants | F.021801-53, F.021801-55 | 0 B · 0 B · 0 · 0 | generic auto-detection reads depth 1 or a wrong FIFO offset | SETTLED (forced by F.021801-53, -55) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.A21801-1 | A gated, held or unpowered block reads zeros or old values or hangs (F.A21801-1), and the reset poll "CTRL bits 2:0 = 0" passes at once on a host that is not clocked: a host set-up is proven only by reading back a **non-zero** value just written (a USRID canary, FIFOTH) | F.A21801-1, D4 step 4 | 0 B · ~12 B [E] · 1 AHB store + 1 AHB load per set-up · 0 | a dead or gated host taken as set up; the first command then times out or vanishes | WORKING | [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md), [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) |
| R.021801-5 | An access to a host whose `hclk` is gated may stall the AHB (as clock-gated AHB targets did, F.A21801-1) or return a false value; neither is measured for the hosts: every accessor must know the gate state (only the owner gates) | F.021801-5, F.A21801-1, E.021808-3 | 0 B · ~8 B [E] · 1 CRU load per diagnostic read (≈ 80 ns at pclk 25) · 0 | AHB stall → watchdog reset, or a false reading | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021801-1 | SYSRESETREQ while a DMA transfer for a host runs | DMAC1 channels off first, then CTRL = 7 (D4) | T.A2.602-W |
| E.021801-2 | Two tasks use one host | forbidden: one caller per host | — |
| E.021801-3 | EMMC host needs a reset but SOFTRST1 bit 2 is unconfirmed | CTRL = 7 (needs `cclk_in`) recovers a wedged CIU without the CRU reset; use bit 2 only after T.02.154-W | T.02.154-W |
| E.021801-4 | Watchdog reset: host registers at reset values, CRU clock select unknown, card may still be programming | the ROM and loader run first and send CMD0 without a busy check; the kernel's part is short fenced commits ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md)); the start stage re-reads CLKSEL7 and the gates instead of assuming TRM defaults | T.02.010-W |
| E.A21801-1 | Host set up while its `hclk` or `cclk_in` is gated (a wrong gate id, a stray CRU store) | the reset poll reads 0 and "succeeds"; only a non-zero read-back (R.A21801-1) reveals it before the first command | — |
| E.021801-5 | CDETECT / WRTPRT read as if they meant something | ignore: no pad on either host | T.A2.601-D |

## 6. Optimisations
None at the block level: every optimisation belongs to one path (command [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) O.021802-1, data [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md), clocks
[A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md), interrupts [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021801-1 | host state (registers, state machines) | stray CTRL/CMD/CLK stores, a CRU soft reset behind the driver's back (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | USRID canary, start bit, timeouts | full reset sequence ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) | R.021801-1; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) |
| C.021801-2 | RAM | host data moved past a buffer by DMAC1/CPU (BYTCNT/BLKSIZ too large) | canaries, the DMAC1 service's write check | restart | [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) R.021803-3 |

All card- and sector-level corruption through a host: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 7 (stray stores), [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) § 7 (internal flash areas),
[A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) § 7 (the microSD card).

## 8. Protection and security
Reach: any code on either core that can form 0x6002_xxxx / 0x6003_xxxx drives a host (no MPU [M REC:T0, REC:M3], no peripheral privilege check
[M REC:T34: every block read without privilege; writes to the hosts not tried] [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter)]) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Through a host it reaches every sector and the cards' configuration; containment therefore rests on who can form the
address, not on the host. The weakest path is core-B code (it reaches every byte and every peripheral address; no MPU on either core).
Persistence: whatever a host writes persists on the card across every reset and power cut. The full analysis, defences and
residuals are in [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8. The structural facts that make a defence possible: the host has no
master port (D2), so RAM is safe as long as DMAC1 is validated; one writer per host (R.021801-1) lets the builder prove that only the
host driver's functions hold a host address (today's image check does this for the functions named after the driver).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021801-1 | T.A2.600-D: read 0x6C/0x70 on both hosts | 0 (absent) | a version word (0x5342xxxx) / HCON → depth and features readable | R.021801-4 |
| Q.021801-2 | T.02.154-W: assert SOFTRST1 bit 2, read EMMC registers (e.g. a USRID canary) | bit 2 resets the EMMC registers | bit 1 does, or neither | F.021801-17, D3; reset ids in [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) |
| Q.021801-3 | T.A2.601-D: read CDETECT and WRTPRT on both hosts with and without a microSD | constant, independent of the card | follows the card → a detect/WP pad is wired after all | F.021801-47/48 |
| Q.021801-4 | T.A2.602-W: read host CTRL/CLKENA/STATUS after a SYSRESETREQ from a test image | values as the previous image left them | reset values → SYSRESETREQ resets the hosts | F.021801-21, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
| Q.A21801-1 | T.02.010-W: after a watchdog reset read CLKSEL7, CLKGATE1/6 and the host registers | host registers at reset values; CRU either at TRM defaults or kept | host registers kept → the watchdog does not reach rstn_pre for this block | F.021801-20, E.021801-4 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — the block list; [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) — where the two windows sit; [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) — PD_LOGIC; [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) — hclk_logic and the card clocks; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE1/6, SOFTRST1;
  [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) — the one table of recorded access costs per clock; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what each reset clears; [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) — Normal memory for 0x6000_0000.
- Down: [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) — the command handshake; [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) — FIFO, DMA, widths; [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) — card clock procedure; [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) — status bits and recovery; [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) — the internal flash's host;
  [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) — the microSD host; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — what one bad store does; [A2.18.09 Known DesignWare MSHC faults and their covers](09-known-dw-faults.md) — IP faults; C6.00.01 The storage stack: from charge in a cell to the stores — the kernel's layers above the hosts; C6.00.03 The two hosts are independent — why two tasks may use them at once;
  C1.01.15 Storage host for the internal flash (EMMC controller) and C1.01.16 Storage host for the card slot (SDMMC controller) — the driver contracts; [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) — who may reach each block; [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) — system-wide orders; [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) — host re-set-up behind the door.
- Sideways: [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) and C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked — the only engine that moves host data into RAM; [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) and [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) — blocks that, unlike the hosts, can write RAM; [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md) — the SD NAND; [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md) — card variety; R3.00.12 Register index.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch1 fig. 1-1 (p. 16); ch2 fig. 2-1 (p. 17), tables 2-1, 2-2; ch3 CLKGATE1/6, SOFTRST1, figs. 3-2/3-3 (pp. 21-22), fig. 3-5 (p. 23), § 3.8 (p. 24); ch10 (pp. 185-222), ch11 (pp. 223-260); table 5-1.
- ARM-v7M-ARM — B3.1 table B3-1.
- ARM-M3-TRM-r2p0 — DDI 0337G ch12, table 4-2.
- SD301 — § 6.4.1 (74 clocks), [S] (not read first-hand).
- DW-MSHC-public — generic IP register set, auto-detection behaviour.
- STOCK-V1.7.8 — host init, boot table, MMC path.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c, soc/rknanod/include/rknanod/cru.h.
- REC:M6a, REC:M6b, REC:M3b, REC:M3, REC:M13a, REC:T10 (2026-12-21/22), REC:T34, REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T22 (2027-01-01), REC:T35 (2027-01-01), REC:T45 (munix docs/t45.md @e578cf4).
