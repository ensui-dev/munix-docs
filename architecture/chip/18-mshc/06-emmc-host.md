# A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller

> A2.18.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What is specific to the host that drives the internal storage? The same DesignWare IP as the SDMMC host ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md)) with an 8-bit pad
set, a power-enable pad (`EMMC_PWREN`, GPIO0_A0) and a hardware-reset pad (`EMMC_RSTN`, GPIO1_B3); it holds the firmware and is the boot medium the ROM and the loader read before any kernel code runs. Behind it sits an SD NAND driven with the SD 2.0 protocol (the chip's own facts:
[A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md)): 4-bit at most, no reset pin, standard capacity with **byte addressing**, no region write protection, and
command classes that include CMD27 but not CMD42 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). What PWREN switches is unknown, so it must never be dropped casually. Stock's
shutdown waits for busy on the wrong host, drops PWREN before waiting and pulses the other host's reset. The host's soft reset is
SOFTRST1 bit 2 (derived), never bit 1. Status: facts SETTLED by the TRM, the stock image and device records; PWREN's role and the reset
bit are open.

> ⚠ **Can make the player unusable for good:** a CSD permanent write-protect bit (CMD27; class 4 is present on this card) makes the internal flash read-only; nothing recovers that short of replacing the chip.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021806-1 | Base 0x60030000, 64 KiB window (registers 0x000-0x104, FIFO from 0x200); TRM ch11 pp. 223-260 (a copy of ch10); pins table 11-7 pp. 259-260 | [V TRM] | RK-TRM-1.0 fig. 2-1, ch11 |
| F.021806-2 | IP as SDMMC (rk2928-class DesignWare host, external DMA, FIFO 32 words), with 1/4/8-bit capable pads, an `EMMC_PWREN` and an `EMMC_RSTN` pad | [V TRM] | RK-TRM-1.0 ch11.1, table 11-7 |
| F.021806-3 | It holds the firmware and is the **boot medium** the boot ROM and the loader read before any of our code runs | [M] + [V loader behaviour] | C6.03.02 The internal flash, sector by sector; [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |
| F.021806-4 | Bus/domain: PD_LOGIC AHB slave, `hclk_emmc` CLKGATE6 bit 12; line 3 (exception 19, vector 0x4C), core A only; DMAC1 request 13 | [V TRM] + [M REC:M3b] | RK-TRM-1.0 tables 2-1, 2-2; REC:M3b |
| F.021806-5 | Board statement: the SD NAND has four data lines, no RST pin and no card detect (chip pinout in [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md)) → the host runs **4-bit at most** (its D4-D7 have no partner) and its RST_n pad reaches no pin of this chip | [D from A3.05.01] | TM3F-DS-1.5 (pinout, via A3.05.01) |
| F.021806-6 | Measured identity as the host sees it: SD physical layer 2.0 (CMD8 echoed); OCR 0x80FF8000 → ready, **CCS = 0 → standard capacity, byte addresses**, window 2.7-3.6 V; RCA 0x2147; SCR 02A50000 00000000 (SD_SPEC 2, 1- and 4-bit); ACMD6 4-bit and the CMD6 High Speed switch accepted. The CID and the full CSD are the chip's ([A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md)) | [M REC:M6a] | REC:M6a |
| F.021806-7 | CSD `007F0032 535A80EF EEBBFF9F 168000BF` (RESP3..RESP0 = bits 127..0) decoded below; check: the decoded capacity equals the measured 983,040 sectors | [M REC:M6a] + [D] | REC:M6a |
| F.021806-8 | Host-facing consequence of the chip's write behaviour ([A3.05.02 TM3F04GUAI: write and read behaviour](../../board/05-tm3f04guai-sd-nand/02-write-behaviour.md), [A3.05.03 TM3F04GUAI: power loss and resets during a write](../../board/05-tm3f04guai-sd-nand/03-power-loss-during-write.md)): the host sees write busy up to 95 ms (about one commit in twenty) and must allow seconds; the chip says nothing about power loss | [D from A3.05.02] + [M REC:M12b] | REC:M12b |
| F.021806-9 | An **unpopulated ~153-ball BGA footprint** sits beside the SD NAND with a fan-out of ~8-12 traces towards the SoC: the alternate eMMC fit [U role]; the host's D4-D7, RSTN and perhaps PWREN may be routed only there | [S board notes, photo] + [U] | [A3.05.06 TM3F04GUAI: the layout found on one unit](../../board/05-tm3f04guai-sd-nand/06-layout-on-this-unit.md); § 5 E.021806-1 |
| F.021806-10 | `cclk_in`: CLKSEL7 bit 15 (0 PLL_MUX_CLK, 1 xin24m), bits 12:8 divider; gate `clk_emmc` CLKGATE1 bit 9; `hclk_emmc` CLKGATE6 bit 12; reset CLKSEL7 0x0707 → EMMC from PLL ÷ 8 | [V TRM] | RK-TRM-1.0 ch3 CLKSEL7, CLKGATE1/6 ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) |
| F.021806-11 | At image entry: CLKSEL7 **0x8007** (EMMC 24 MHz div 0; SDMMC PLL ÷ 8), CLKGATE1/6 = 0 (all on), CLKDIV 0, CLKENA 0x10001, CTYPE 0 → **the loader reads at 24 MHz, 1-bit** | [M REC:M6a] | REC:M6a |
| F.021806-12 | Host soft reset = CRU SOFTRST1 bit 2 (`sdio_srst`) [D medium]; never asserted by stock or MUNIX; the loader's bit-1 pulse misses this host (F.021801-16) | [D] + [M REC:M6a] | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-17 |
| F.021806-13 | Card supply = board 3.3 V whenever the player is on [D: no switch identified]; pad supply IO0 domain (`VCC_0`) | [D] + [V prelim DS] | RK-DS-1.8 pin table "IO0" |
| F.021806-14 | `EMMC_PWREN` = GPIO0_A0 (ball H10), pad function 01; reset function 00 = GPIO **input with the pad's pull-down**; stock muxes it to EMMC_PWREN and PWREN drives it (the loader does the same by the loader notes); at image entry the PWREN register is 1; whether the pad is muxed then is not read yet (Q.021806-4) | [V TRM] + [V prelim DS] + [M REC:M6a] | RK-TRM-1.0 ch4 GRF_GPIO0A_IOMUX; RK-DS-1.8 pin table ("down"); REC:M6a |
| F.021806-15 | What is behind `EMMC_PWREN` is **unknown** (no net found). Clues: (1) from power-on until muxed it sits low; if it drove an active-high supply switch the flash would be unpowered at reset and the ROM would have to mux and set it before its first read — not recorded (no new ROM disassembly) → no conclusion; (2) the SD NAND's eight pads include VCC but no enable; the BGA footprint's VCC/VCCQ could be switched | [U] + [D] | tests T.A2.610-W, T.A2.612-D |
| F.021806-16 | `EMMC_RSTN` = GPIO1_B3 (ball H11), pad function 01 (reset: GPIO input, pull-down). The SD NAND has no reset pin → on this board RST_n can only reach the empty footprint; register `RST_n` (+0x78) is harmless today and dangerous only with an eMMC fitted | [V TRM] + [V prelim DS] + [D] | RK-TRM-1.0 ch4 GRF_GPIO1B_IOMUX; RK-DS-1.8 pin table; test T.A2.611-W |
| F.021806-17 | `RST_n` register text: "1 – Active mode, 0 – Reset", then "CARD_RESET[0] should be set to 1'b1 to reset card"; 10.5.4 step 6 says write **0** to de-assert after step 4 wrote 0 to assert (TRM conflict). The bit table (0 = reset) is the consistent reading | [V TRM] + [D] | RK-TRM-1.0 ch10.4 RST_n, ch10.5.4 |
| F.021806-18 | Line 3: stock priority byte 0x40; MUNIX polls (INTMASK 0, CTRL bit 4 = 0). The loader leaves CTRL bit 4 = 1 with NVIC lines disabled: enabling NVIC line 3 before the host is reset could take a stale event | [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M6a] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; REC:M6a (CTRL 0x10) |
| F.021806-19 | Instance registers at image entry / after MUNIX init / what the hardware favours: CTRL 0x10 / 0 / 0 (or 0x10 with an ISR); PWREN 1 / 1 / 1 (never 0 until F.021806-15 is settled); CLKDIV 0 / 30 then 0 / same; CLKENA 0x10001 / 1 / **0x10001** after identification; TMOUT 0xFFFFFF40 / 0xFFFFFFFF / either; CTYPE 0 / 0 then 1 / 1 (bit 16 never); FIFOTH 0x300F0010 all; STATUS 0x8906 at entry (last response CMD17, DAT3 high, FIFO empty, not busy); RST_n not read / untouched (reset 1) / 1 | [M REC:M6a] + [V munix@8e4d7b4] + [D] | REC:M6a; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021806-20 | Stock's pin-and-clock routine for this host: gates on (clk_emmc, hclk_emmc); **releases SOFTRST1 bit 1** (SDMMC's); CLKSEL7 24 MHz ÷ 32; muxes GPIO0_A0-A7 (PWREN, CLK, CMD, D0-D4), GPIO0_B0-B2 (D5-D7) and GPIO1_B3 (RSTN) to the host: it muxes 8 data lines + RSTN for a chip that has 4 and no RST (generic SDK code) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-21 | Stock's card identification: PWREN on, 1-bit, 400 kHz; a forced-MMC mode adds the PWREN pulse of F.021806-28, but no caller selects it; CMD0 (80 init clocks, no response), CMD8 0x1AA, CMD5 probe, then SD or MMC init: auto-detect works with an SD NAND or an eMMC | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-22 | Stock gates `hclk_emmc` around every internal access (boot-area, reserved-area and partition reads/writes: clock on → access → off): the host's registers are unreachable most of the time | [V stock V1.7.8] | STOCK-V1.7.8; fail-stop: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) D3 |
| F.021806-23 | Stock: part 0 (firmware slots) is writable only while a key word ("NAND", 0x444E414E) is set: a software lock only | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-24 | Stock's partition write: part offsets, then a write at `lba + 0x2000`; refuses lba < part-0 base without the key; the +0x2000 keeps it above the hidden area | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-25 | Stock's boot-area write (called from its settings load) writes physical `0x40 + lba` with `lba + 0x40 + count < 0x1801`: **stock writes inside the IDB area** (copy 0, sectors 1-2: the update tag); MUNIX never does ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [V stock V1.7.8] | STOCK-V1.7.8; C6.03.02 The internal flash, sector by sector |
| F.021806-26 | Stock's reserved-area read/write: physical 0x1800-0x1BFF; the write has no callers in V1.7.8 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-27 | **Stock's internal-flash shutdown** (run on every reboot and power-down): hclk on; closes the card, which sets **PWREN = 0 and gates clk_emmc with no busy wait**; then **polls busy on host 0 = the SDMMC host 0x60020000**, not this one; then the PWREN pulse of F.021806-28; then **SOFTRST1 = 0x00020002, 100 µs, 0x00020000 = bit 1 `sdmmc_srst`** (the other host's reset); hclk off. Three slips; all three come from the SDK source | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-28 | **Stock's "eMMC reset" routine**: PWREN 0 for **10 µs**, PWREN 1, wait 500 µs; the SDK comment says PWREN drives the eMMC's RST_n. It ends with **PWREN = 1** (clk_emmc still gated): it leaves power on | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-29 | Stock's block write returns right after CMD12 without a busy wait (its CMD12 word 0x414C has no busy flag): a card can still be programming when the shutdown runs | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021806-30 | An SD power cycle needs VDD below 0.5 V for at least 1 ms | [S SD301] | SD301 § 6.4.1.2 |
| F.021806-31 | MUNIX host init for this host: gates on, **no pin or CRU-reset change** (the loader left the host clocked and its pins muxed), CTRL = 7, polled, PWREN = 1, 400 kHz | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021806-32 | MUNIX writes only with the option `writes` (on in the player image); the internal area is a **code constant** 0x83800..0x84000 (MUNIX's last 1 MiB of part 1) with a build-time check that it starts ≥ 0x2000, byte addressing checked as a constant; a partition-map guard sits on top | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/component.toml, services/storage/part.c, products/ap30-player/image.toml; C6.01.09 The write guard at the lowest layer |
| F.021806-33 | MUNIX reads the partition map from IDB copy 0 sector 1 (system zone 60 MiB) at boot, so **right after boot CMDARG holds an IDB address** (copy 0 at physical 0x40 → byte address 0x8000) until the next command (**MUNIX, not fixed**) | [M REC:M6b] + [V munix@8e4d7b4] | REC:M6b; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) C.021808-2 |
| F.021806-34 | MUNIX gaps today: CLKENA 1 (energy); no SOFTRST1 bit 2 handling (fine while the loader runs first; needed after SYSRESETREQ only if CTRL = 7 cannot recover a wedged host); CMDARG not parked (**MUNIX, not fixed**); `hclk` never gated (CLKENA, SOFTRST1 and `hclk`: **MUNIX, not fixed**, energy and recovery, no security effect). First-boot CMD0 is safe (the loader only read); later re-identification asks the busy check first (writes built in) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c |
| F.021806-35 | A device record found CCS = 0 (byte addressing) where an earlier specification had guessed SDHC; MUNIX then made the addressing a build constant | [M REC:M6a] + [V munix@8e4d7b4] | REC:M6a; MUNIX@8e4d7b4 soc/rknanod/mshc/component.toml |
| F.021806-36 | The loader: identification CMD0 without a busy check; waits without timeouts; prints per command | [V loader behaviour] | [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |
| F.021806-37 | Who else can drive the SD NAND's lines (GRF_GPIO0A_IOMUX codes 01 / 10 / 11): A0 PWREN emmc_pwren / i2s1b_clk / —; A1 CLK emmc_clk / **i2s1b_lrck** / uart2c_tx; A2 CMD emmc_cmd / **i2s1b_sclk** / uart2c_rx; A3 DAT0 emmc_d0 / i2s1b_sdo / uart2c_cts; A4 DAT1 emmc_d1 / i2s1b_sdi / uart2c_rts; A5 DAT2 emmc_d2 / sfc_d3 / i2c0c_sda; A6 DAT3 emmc_d3 / sfc_d2 / i2c0c_scl | [V TRM] | RK-TRM-1.0 ch4 GRF_GPIO0A_IOMUX; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md); [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| F.021806-38 | GPIO0_A7, B0-B2 (host D4-D7) are unconnected on the SD NAND; the ROM and the loader mux them to the SFC during their SPI probes | [D from F.021806-5] + [V loader behaviour] | F.021806-5; [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |

**CSD decoded** (host-facing meaning only; the chip's own page is [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md)) [D from M REC:M6a]:

| F-id | Statement (field · value · meaning for the host driver) | Mark | Source key |
|---|---|---|---|
| F.021806-39 | CSD_STRUCTURE 0 (v1.0): capacity = (C_SIZE + 1)·2^(C_SIZE_MULT + 2)·2^READ_BL_LEN = 960·512·1024 = **503,316,480 B = 983,040 sectors** ✓ | [D from M] | REC:M6a |
| F.021806-40 | TAAC / NSAC 0x7F (8.0 × 10 ms = 80 ms) / 0: beyond the SD cap → the 100 ms read limit applies [S SD301 § 4.6.2] | [D from M] + [S] | REC:M6a; SD301 |
| F.021806-41 | TRAN_SPEED 0x32 = 25 MHz: default speed; High Speed by CMD6 (accepted) | [D from M] | REC:M6a |
| F.021806-42 | CCC 0x535 = classes 0, 2, 4, 5, 8, 10: basic, block read, block write, **erase**, app-specific, switch; **no class 6** (write-protect groups), **no class 7** (lock) | [D from M] | REC:M6a |
| F.021806-43 | READ_BL_LEN / WRITE_BL_LEN 10 / 10 (1024 B): blocks of 512 used anyway (CMD16 512; READ_BL_PARTIAL = 1) | [D from M] | REC:M6a |
| F.021806-44 | WRITE_BL_PARTIAL 0: writes must be whole 512-byte blocks at 512-aligned byte addresses (else ADDRESS_ERROR) [S SD301] — basis of CMDARG parking ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) O.021808-1) | [D from M] + [S] | REC:M6a; SD301 |
| F.021806-45 | ERASE_BLK_EN / SECTOR_SIZE 1 / 127: erase unit = 128 × 1 KiB = **128 KiB**; single blocks erasable | [D from M] | REC:M6a |
| F.021806-46 | WP_GRP_SIZE / **WP_GRP_ENABLE** 31 / **0**: **no region write protection exists on this card** | [D from M] | REC:M6a |
| F.021806-47 | R2W_FACTOR 5 (× 32): beyond the cap → 250 ms write limit | [D from M] | REC:M6a |
| F.021806-48 | VDD_R/W_CURR_MIN/MAX 5/6, 5/6: 35 mA min, **80 mA max** in read and write | [D from M] | REC:M6a |
| F.021806-49 | PERM / TMP_WRITE_PROTECT 0 / 0: writable; **CMD27 could set either** (class 4 present): PERM is irreversible ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md); **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** a CSD permanent write-protect bit (CMD27; class 4 is present on this card) makes the internal flash read-only; nothing recovers that short of replacing the chip. | [D from M] | REC:M6a |
| F.021806-50 | COPY, FILE_FORMAT 0, 0 | [D from M] | REC:M6a |

## 3. Derivation
**D1. A 10 µs PWREN dip is not a reset** [D from F.021806-28, F.021806-30]. An SD power cycle needs VDD < 0.5 V for ≥ 1 ms; a 10 µs low
on an enable behind bulk decoupling cannot discharge the rail that far. So, if PWREN is wired to a supply switch at all, stock's PWREN
pulse is a **brown-out pulse, not a reset**; if it is not wired (or drives an eMMC's RST_n, as the SDK comment says), it does nothing to
the SD NAND. Either way "power cycle" is the wrong name; the routine's net state is PWREN = 1.

**D2. The three slips of stock's shutdown** (F.021806-27, F.021806-29). (1) The busy wait polls the SDMMC host's STATUS bit 9, so it
never sees the SD NAND programming. (2) It runs after PWREN has already been dropped and `clk_emmc` gated: too late even on the right
host, and with the clock gated a busy card cannot release DAT0 ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) F.021804-20). (3) The reset pulse hits bit 1 (the SDMMC host,
[A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D3), so the EMMC host is not reset either. Because stock's block write returns after CMD12 without a busy wait, a card can
still be programming when this runs. Effect: harmless if PWREN switches nothing; a cut of the last write's programming if it does [U]
(T.A2.610-W). A teardown avoids all three: busy wait on **this** host, PWREN left at 1 ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D4).

**D3. Why the normal boot may send CMD0 but a warm restart may not.** After the loader the card is idle in TRAN (it only read,
F.021806-11; F.021806-19: not busy), so CMD0 is safe. After SYSRESETREQ or a crash restart a commit may have been in flight, so R.021805-3 (busy wait ≤ 3 s,
CMD12, CMD0 last) applies. After a watchdog reset the ROM and loader run first and send CMD0 without a busy check (F.021806-36): a
programming card loses the block in flight, and the stock loader cannot be changed from the image. The kernel's part: keep commits short and fenced
(C6.01.08 Write admission and fences), never rely on the last write before a possible watchdog.

**D4. Teardown before reboot / power-off / update.** Finish writes, CMD12 if multi, **busy wait ≤ 3 s on this host** (stock waits on
the wrong one), leave PWREN = 1. POWERHOLD low cuts everything anyway: the busy wait is the only protection for the last write [D].

**D5. Pins after a crash restart.** MUNIX does not re-mux (the loader did); after SYSRESETREQ the GRF still holds them [M REC:M13a]. A
defensive re-set-up asserts GPIO0A = 0x3FFF1555 for A0-A6 only (EMMC) and leaves A7/B0-B2 alone, because those are free on this chip
[D from F.021806-5, F.021806-38].

**D6. A stray mux change on the SD NAND lines is not destructive, never silent** [D, worked case]. A stray write selecting function 10
on A1/A2 while audio plays puts I2S1's LRCK on the card's CLK and the bit clock on its CMD (F.021806-37). LRCK and SCLK are synchronous,
so at every LRCK rising edge CMD is sampled at the same SCLK phase: a constant level. A constant 0 gives start bit 0 *and* transmission
bit 0 (a command needs 1) and fails CRC7; a constant 1 is an idle line. The card most likely sees nothing valid, but its data lines are
driven by I2S SDO (A3) against the card, and the host loses the card until the mux is restored.

**D7. Confidentiality.** None possible on this card: no secure partition, no RPMB on SD 2.0 [D] (**hardware** (no software can fix it)).


## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021806-1 | PWREN's effect is unknown and a 10 µs dip is no reset: PWREN must stay 1 until T.A2.610-W is answered, and then drop only as a deliberate, busy-checked power cycle of ≥ 1 ms (better 100 ms) with CLKENA = 0 first | F.021806-15, D1 | 0 · 0 · 0 · 0 | if wired: flash supply cut during programming → torn page / FTL damage | WORKING | C6.01.12 No reliable card power cycle: re-insertion is the last resort |
| R.021806-2 | A busy card needs its own host's STATUS and a running clock: teardown waits busy ≤ 3 s on the EMMC host itself, after CMD12, before any clock gate or reboot; PWREN stays 1 | D2, D4 | 0 B · ~24 B [E] · ≤ 3 s asleep, normally < 1 ms · 0 | last commit cut (stock's pattern) | WORKING | [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md), C6.01.08 Write admission and fences |
| R.021806-3 | The loader boots FW1 with no CRC and the IDB at 0x40-0x17FF is the only loader: physical 0x0000-0x1FFF (the boot area) must never be written; the firmware slots (part 0, FW1/FW2) only by the update path; every other write only inside a fixed window | F.021806-32, C6.03.02 The internal flash, sector by sector | 0 B · ~16 B [E] (two constant compares) · 2 compares per write · 0 | persistence of hostile code or of a bad image ([B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](../../startup/02-loader/03-header-size-rule.md)), or a player that does not start (a bricked boot chain) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | SETTLED (forced by the loader's behaviour; window values are the kernel's) | C6.01.09 The write guard at the lowest layer |
| R.021806-4 | SOFTRST1 bit 1 does not reset this host and resets the microSD host: the EMMC host's reset can only be bit 2 (after T.02.154-W) | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D3 | 0 · 0 · 0 · 0 | the "reset" misses the host and resets the microSD host mid-transfer | WORKING (until T.02.154-W) | [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) |
| R.021806-5 | The chip has four data lines and no reset pin: CTYPE bit 16 (8-bit) never; RST_n stays 1; GPIO0_A7/B0-B2 left EMMC or GPIO with pulls on; GPIO0_A0-A6 written only by the pin set-up (write-masked) | F.021806-5, F.021806-16, F.021806-37 | 0 · 0 · 0 · 0 | every transfer fails (8-bit), or the card's lines change owner | SETTLED (forced by F.021806-5, -37) | [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md), [B5.01.10 Pin function changes with an owner check (door operation 10)](../../startup/07-door-operations/10-pin-function.md) |
| R.021806-6 | The loader leaves `int_enable` = 1: NVIC line 3 must stay disabled until CTRL = 7 has cleaned the host | F.021806-18 | 0 · 0 · 0 · 0 | stale event taken at enable | WORKING | [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md) |
| R.021806-7 | An eMMC on the empty footprint, or both chips answering, changes the layout and the protocol: internal writes must be refused when identification is inconsistent or the IDB partition map is implausible | E.021806-1..3 | 0 B · ~40 B [E] · one check at identification · 0 | writes landing on FW1 | WORKING | C6.01.09 The write guard at the lowest layer, C1.01.26 Internal SD NAND (TM3F04GUAI) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021806-1 | A later production run fits an **eMMC** on the empty footprint | MMC protocol: CMD1, host-assigned RCA, EXT_CSD; CMD6 SWITCH writes EXT_CSD incl. one-time fields (boot write protect, partitioning, RST_n function); legacy clock ≤ 26 MHz before HS_TIMING (stock clocks 48 MHz in legacy mode); boot partitions; RST_n pad live → keep auto-detect; MMC path read-only (no CMD6); 26 MHz until High Speed is switched; never RST_n = 0 during programming; the IDB may then live in boot partitions: re-derive the layout before any write | — |
| E.021806-2 | Both chips fitted (never seen) | bus contention; refuse writes if identification is inconsistent | — |
| E.021806-3 | IDB copy 0 unreadable / system zone implausible | partition map wrong → refuse all internal writes | — |
| E.021806-4 | Card busy at boot (watchdog during a commit) | the loader's CMD0 kills the block (the last write is lost); keep commits short and fenced (C6.01.08 Write admission and fences) | — |
| E.021806-5 | CMD13 shows state 6 (RCV) at any time | a lost write response: F1 ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md)) | — |
| E.021806-6 | Internal card silent after errors, no power control | R.021805-3 → re-identify → if still silent: read-only and ask the owner to restart (the 8 s power hold cuts the card's supply) | — |
| E.021806-7 | Settings-ring slots in one 128 KiB erase unit | one erase-unit failure loses all slots: second ring one erase unit away (F.021806-45) | — |
| E.021806-8 | `hclk_emmc` gated by another driver (stock style) | a register access may stall the bus (as clock-gated AHB targets did) or return a false value [U] → only the host's single writer gates it | — |
| E.021806-9 | Watchdog reset mid-programming: the card keeps power (the watchdog does not cut it [D]) and stays busy | R.021805-3 on the next start; the loader's own CMD0 does not wait (risk owned by the loader): the last write may be lost, so commits stay short and fenced | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021806-1 | CLKENA 0x10001 after identification (as stock and the loader) | as [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) O.021804-1: 1.5-6.4 mA while idle | as A2.18.04 D6 | medium | T.01.417-B, T.A2.607-W | deferred (tests): C4.02.02 SD clock gating |
| O.021806-2 | Gate `hclk_emmc` and `clk_emmc` when idle, as stock | energy + a gated host cannot act on a stray store ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) D3) | 0 · ~30 B [E] · 2 CRU stores per burst (≈ 160 ns at pclk 25) · small [U] | medium | T.A2.614-W (gated-hclk store behaviour) | open: C4.02.07 Gate masks |
| O.021806-3 | 50 MHz High Speed (CSD/CMD6 allow it) with an even PLL ratio | +4 % | 0 · 0 · 0 · +4 % pin-clock energy while running | high | an even ratio at the chosen PLL | adopted today (PLL 200); not reachable on T-144: [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) |
| O.021806-4 | DMA writes for the settings ring and the library index | CPU free during the 1-95 ms commits | as [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) O.021803-1 | medium | — | **refused (C-20)**: writes stay PIO (C6.01.08 Write admission and fences) |
| O.021806-5 | Skip the mux of the 8 unused pins at init | fewer GRF stores; A7/B0-B2 stay as left | 0 · −code · −3 GRF stores · 0 | high | — | adopted and built: munix@8e4d7b4 touches none of this host's pins ([B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md)) |
| O.021806-6 | ACMD42 (disconnect the card's DAT3 pull-up), as stock | ~66 µA only while DAT3 is driven low [D: 3.3 V / ≈ 50 kΩ] | 0 · ~16 B · one command at init · ≤ 66 µA | negligible either way | — | rejected (gain negligible): C1.01.26 Internal SD NAND (TM3F04GUAI) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021806-1 | the boot area: IDB copies (physical 0x40-0x17FF; 5 copies at 0x40 + 0x400·i) | any write there (stray CMD with a stale CMDARG: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) C.021808-2) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); in the original Hidizs firmware also its own update-tag write, torn by a power loss | ROM/loader at the next boot | other copies; all five lost = no loader, no D-pad-Right recovery: MaskROM only ([B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md)) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | never written by the kernel; the write window excludes it (R.021806-3, code-constant window) |
| C.021806-2 | the hidden area after the boot area (0x1800-0x1FFF) | writes there (stock reserved-area routines exist, unused) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | not needed by the loader (0x1C00-0x1FFF read erased [M REC:M6a]) | R.021806-3 |
| C.021806-3 | FW1/FW2 | wrong-address writes, torn updates; a body changed with its header intact boots as is (the loader checks magic + header copy only, **no CRC**) → corrupt or hostile code at every boot; a damaged header → FW2 fallback | loader magic/header-copy check | FW2 fallback; loader USB mode | update path only; header written last ([B7.00.03 Slot write order](../../startup/09-images-slots-recovery/03-slot-write-order.md)) ⚠ **A bad image leaves a player that does not start;** loader USB mode brings it back (D-pad Right and Power, cable in). |
| C.021806-4 | part 1 (settings, MUNIX area) | torn commits, stray FIFO stores (FIFO injection) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**), erase-unit loss | slot CRC-32, read-back | ring history | C6.06.01 The settings store: the kernel's small whole-image store and its instances |
| C.021806-5 | user FAT volume | as any card | file-system checks | PC repair | C6.02.07 The internal user volume is never reshaped |
| C.021806-6 | internal FTL tables | power loss during programming (a PWREN pulse if wired; power-off without busy wait) | not visible | none (the published SSD power-fault studies) | R.021806-1, R.021806-2 |
| C.021806-7 | the card's configuration | CMD27 (TMP/PERM write protect; class 4 present), CMD15 (inactive until power-off), CMD38 (128 KiB units) and the other commands that change the card's state (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | CMD13 errors, CSD read | CMD15: power-off; PERM: never (C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends) ⚠ **Can make the player unusable for good:** a CSD permanent write-protect bit (CMD27; class 4 is present on this card) makes the internal flash read-only; nothing recovers that short of replacing the chip. | allow-list (C6.01.03 The hard command allow-list); host address only in the driver |
| C.021806-8 | transfers in flight | CRU SOFTRST1 bit 2 asserted by a stray store → card left in RCV/PRG (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | USRID canary = 0 | re-init + R.021805-3 | write-masked; owner only |
| C.021806-9 | transfers in flight | CRU CLKSEL7 bits 15/12:8 (plain-mux glitch) or CLKGATE1 bit 9 (a latched stray CMD fires at ungate) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | DCRC, start stuck | controller reset | clock procedure only; check `start_cmd` after ungate |
| C.021806-10 | the card's lines | GRF_GPIO0A_IOMUX A0-A6 to a non-EMMC function (D6); pulls off (floating lines → false start bits) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | errors, RTO/CRC | restore mux/pulls | write-masked; only the pin set-up writes these bits; leave pulls on |

## 8. Protection and security
- **Persistence path for hostile code:** write FW1's body keeping its header → runs at every boot, no CRC, no signature [V loader
  behaviour; D]. Defence: only the update path writes part 0; the code-constant window keeps every other write in MUNIX's 1 MiB
  (cost 0) (R.021806-3; C6.01.09 The write guard at the lowest layer). Weakest path: core-B code (no MPU) can form the host address and bypass
  every software window.

> ⚠ **Can make the player unusable:** a bad image in the firmware slots leaves a player that does not start. It recovers: with the cable in, hold D-pad Right and Power for about 8 s to reach loader USB mode, then write a good image (the loader also tries FW2 when FW1's header check fails).

- **Brick + boot hijack:** destroy all five IDB copies → the boot ROM moves on to the microSD (order SFC NOR, SFC NAND, internal,
  **microSD**, MaskROM, [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md)) → a card carrying an IDB at sector 0x40 boots. Native code that can write both
  the IDB and the owner's card owns the player (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: never write 0-0x1FFF (constants); the ROM order itself cannot be changed. The
  same order makes a "rescue microSD" a possible recovery path for a player whose IDB is gone, before MaskROM tools (untested; a
  decision of the owner, [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md)).

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

- **Physical:** the storage clock test point shorted to ground at power-on → no boot medium → MaskROM; probing CLK/CMD/DAT reads
  everything (no encryption at rest; the IDB's RC4 key is public).
- **Lasting harm through the protocol:** CMD27 PERM_WRITE_PROTECT is reachable on this card (class 4), CMD42 is not (no class 7)
  (F.021806-42); every command that changes the card's state stays behind the allow-list
  (C6.01.03 The hard command allow-list); the full analysis is C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends, the chip's real support [A3.05.05 TM3F04GUAI: lock and write-protect support](../../board/05-tm3f04guai-sd-nand/05-lock-and-write-protect-support.md) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable for good:** a CSD permanent write-protect bit (CMD27; class 4 is present on this card) makes the internal flash read-only; nothing recovers that short of replacing the chip.

- **Confidentiality:** none (D7). Persistence is the card's nature: everything written survives every reset. Wear: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021806-1 | T.A2.610-W (no flash write; needs approval before a player run): card idle in TRAN, no write for 10 s: CLKENA = 0, PWREN = 0 for 100 ms, PWREN = 1, wait 2 ms, CMD13 with RCA 0x2147 | CMD13 answered: PWREN not wired to a switch | no answer, re-identify works: it switches power (then never 0 casually; use it as a real power cycle, C6.01.12 No reliable card power cycle: re-insertion is the last resort) | R.021806-1, D1, D2 |
| Q.021806-2 | T.A2.611-W: RST_n 0 for 1 ms with the card idle, then CMD13 | answered (no pin) | silent → something on the footprint resets the bus | F.021806-16 |
| Q.021806-3 | T.02.154-W | see [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) Q.021801-2 | | R.021806-4 |
| Q.021806-4 | T.A2.612-D: read GRF_GPIO0A_IOMUX bits 1:0 and GPIO0 DDR/DR bit 0 at image entry before any change | 01 (the loader set it) — says nothing about the ROM | 00 (the loader did not mux PWREN: the loader reading is wrong) | F.021806-14/15 |
| Q.021806-5 | T.A2.613-W | see [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) Q.021808-2 | | CMDARG parking |
| Q.021806-6 | T.A2.606-B | see [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) Q.021804-1 | | even ratio at High Speed |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — the IP; [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md) — the chip, its CID and CSD; [A3.05.02 TM3F04GUAI: write and read behaviour](../../board/05-tm3f04guai-sd-nand/02-write-behaviour.md) — commit times; [A3.05.03 TM3F04GUAI: power loss and resets during a write](../../board/05-tm3f04guai-sd-nand/03-power-loss-during-write.md) — what a cut does; [A3.05.06 TM3F04GUAI: the layout found on one unit](../../board/05-tm3f04guai-sd-nand/06-layout-on-this-unit.md) — the areas on the flash;
  [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — pin mux; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — gates, resets.
- Down: C6.03.02 The internal flash, sector by sector — the map; C6.01.09 The write guard at the lowest layer — the window; C6.01.12 No reliable card power cycle: re-insertion is the last resort; C6.01.08 Write admission and fences — short commits;
  C1.01.15 Storage host for the internal flash (EMMC controller) — driver contract; C1.01.26 Internal SD NAND (TM3F04GUAI) — the card interface; [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) — ROM order; [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md); [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../../startup/04-first-set-up/06-storage.md) — the card handed over in TRAN.
- Sideways: [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) — the other instance; [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) — SFC on the D4-D7 / DAT2-3 pads; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — stale CMDARG and the IDB; C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends;
  C10.01.04 The eight-second cut, as a fault; [B7.00.03 Slot write order](../../startup/09-images-slots-recovery/03-slot-write-order.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch2 fig. 2-1, tables 2-1, 2-2; ch3 CLKSEL7, CLKGATE1/6, SOFTRST1, fig. 3-3; ch4 GRF_GPIO0A/0B/1B_IOMUX; ch10.4 RST_n, ch10.5.4; ch11 (pp. 223-260), table 11-7.
- RK-DS-1.8 — pin tables (balls H10, H11; IO0 domain; pull directions) ([V prelim] electrical parts).
- TM3F-DS-1.5 — pinout (through A3.05.01).
- SD301 — §§ 4.6.2, 6.4.1.2; WRITE_BL_PARTIAL rule ([S], not read first-hand).
- STOCK-V1.7.8 — pin-and-clock routine, identification, partition/boot/reserved-area routines, shutdown, PWREN pulse, block write.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c, soc/rknanod/mshc/component.toml, services/storage/part.c, products/ap30-player/image.toml.
- REC:M6a, REC:M6b, REC:M12b, REC:M13a, REC:M3b.
