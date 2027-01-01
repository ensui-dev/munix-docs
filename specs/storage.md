# Storage: SD/MMC hosts, internal flash, microSD, file system, media library

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft (2026-11-23)
Sources: RKNanoD TRM V1.0 ch. 2.3-2.4 (IRQ and DMA request tables), ch. 3 (CRU `CLKSEL7`, `CLKGATE1`, `CLKGATE6`),
ch. 10 SDMMC & SDIO, ch. 11 EMMC; the AP30 documentation ([firmware](https://ap30.ensui.dev/firmware/): storage and
file system, persistent config, known bugs; [formats](https://ap30.ensui.dev/formats/): IDB and flash layout;
[guides](https://ap30.ensui.dev/guides/): recovery; [hardware](https://ap30.ensui.dev/hardware/): board photos,
firmware pins); the Echo Mini custom-firmware studies and official releases [EM]; user feedback (reviews, forums).
Cross-references: [dualcore.md](dualcore.md) (mailbox, core-B start), [audio.md](audio.md) (PCM path, I2S/DAC),
both written in parallel.

Tags: **[TRM]** RKNanoD TRM · **[AP30]** read in the V1.7.8 image or measured on the device · **[EM]** Echo Mini study ·
**[WEB]** web source · **[?]** inference or guess · **[est]** a calculated estimate (assumptions stated next to it).

## Summary

The RKNanoD has two copies of the same DesignWare-style SD/MMC host: **SDMMC** at `0x60020000` (4-bit pins, the
microSD slot on the AP30) and **EMMC** at `0x60030000` (8-bit capable pins, the internal flash) [TRM ch. 10/11, AP30].
On the AP30 the internal storage is an 8-pad LGA chip marked `TM3F4GUAI`, almost certainly an **SD-NAND** (SD protocol
on the EMMC controller), not an eMMC; the stock driver auto-detects SD vs MMC, so the firmware works with either
(§ Internal storage). The internal flash holds the boot loader (IDB, physical sectors 0x40..0x17FF), two 30 MiB
firmware slots, a 200 MiB "reserved" partition (settings, favourites, e-book bookmarks, media-library database) and a
216 MiB FAT32 user volume. The stock file system is the Rockchip SDK FAT layer (FAT16 / FAT32 / exFAT, VFAT long
names, one mounted volume at a time, a one-sector FAT cache, no data cache, data moved by the CPU, no DMA).

A kernel needs: a host driver for both controllers (PIO is enough at first, DMA later), SD init with HS 50 MHz and
4-bit, MMC init only as a fallback, a partition map that keeps every write out of physical 0..0x1FFF, a FAT32/exFAT
layer, and a card-detect poll on GPIO0_11.

**Gapless verdict (storage side, details in § Gapless):** the file system is **not** the main cause of the stock
gap. The stock player tears the whole pipeline down at every track end (fade, DMA drain, I2S reset, core-B reset,
codec module reload, file open, tag read, CPU clock change, DAC rate set, EQ reload). The storage part of that is
roughly 15-70 ms [est]; the rest is design, not I/O. Storage does constrain a gapless design (synchronous refills
that stall core B, I/O under an interrupt lock, no extent cache, slow next-file lookup in folder mode), and those are
fixable with the requirements listed at the end.

## [SoC] hardware

### Two host controllers [TRM ch. 10, 11]

| Item | SDMMC | EMMC |
|---|---|---|
| Base | `0x60020000` | `0x60030000` |
| IRQ (NVIC) | int4 `sdmmc_int` (vector 0x14) | int3 `emmc_int` (vector 0x13) [TRM ch. 2.3; AP30] |
| DMAC1 hardware request | 12 | 13 [TRM Table 2-2] |
| Protocols | SD 2.0, SDIO 2.0, MMC 4.41, 1/4-bit; no SPI mode | same IP; MMC 4.41 1/4/8-bit |
| Data pins (LFBGA121 / mux) | GPIO1_A5 CMD, A6 CLK, A7 D0, B0 D1, B1 D2, B2 D3 (datasheet pin table) | GPIO0_A0 PWREN, A1 CLK, A2 CMD, A3..A7 D0..D4, B0..B2 D5..D7, GPIO1_B3 RSTN [AP30 stock pin set-up] |
| Shared pins | SPI1A, UART3/4/5, I2C1B | I2S1B (D0/D1/CLK/CMD), SFC (D2..D7), JTAG1 (D5..D7), UART2C |
| FIFO | 32 words implied by the stock FIFOTH value (RX watermark 15, TX watermark 16) [AP30; TRM gives FIFO_DEPTH only symbolically] | same |
| Card-detect input | `CDETECT` register + debounce exist [TRM] but the AP30 does not route or use it (detect is a GPIO, see board) | n.a. |

No UHS-I: the TRM lists SD 2.0 only, no 1.8 V signalling, no tuning. The highest SD mode is High Speed, 50 MHz,
4-bit = 25 MB/s on the bus [TRM ch. 10.2; SD spec].

### Registers that matter [TRM ch. 10.4]
Standard DesignWare MSHC layout: `CTRL` +0x00 (bits 0-2 controller / FIFO / DMA reset, bit 4 global IRQ enable),
`PWREN` +0x04, `CLKDIV` +0x08 (card clock = cclk_in / (2 × div), div 0 = bypass), `CLKSRC` +0x0c, `CLKENA` +0x10,
`TMOUT` +0x14, `CTYPE` +0x18 (bus width), `BLKSIZ` +0x1c, `BYTCNT` +0x20, `INTMASK` +0x24, `CMDARG` +0x28, `CMD` +0x2c,
`RESP0-3` +0x30..0x3c, `MINTSTS` +0x40, `RINTSTS` +0x44 (write 1 to clear), `STATUS` +0x48 (bit 9 = data busy),
`FIFOTH` +0x4c, `CDETECT` +0x50, `DEBNCE` +0x64, `RST_n` +0x78, data FIFO window at +0x200.
The `CMD` word carries: index (bits 5:0), response expected (6), long response (7), check CRC (8), data expected (9),
write (10), stop/abort (14), wait for previous data (13), send-init 80 clocks (15), update-clock-only (21),
use_hold_reg (29), start (31). The TRM requires `use_hold_reg` = 1 in SDR12/SDR25 [TRM ch. 10.5.1, Table 10-1].

### Clocks and resets [TRM ch. 3]
* `CRU_CLKSEL7_CON` (CRU base `0x40180000`, offset 0x30): bits 4:0 SDMMC divider, bit 7 SDMMC source (0 = PLL,
  1 = 24 MHz); bits 12:8 EMMC divider, bit 15 EMMC source. `clk = src / (div + 1)`. Write-mask in bits 31:16.
* Gates: `CLKGATE1` bit 8 `clk_sdmmc`, bit 9 `clk_emmc`; `hclk_sdmmc` / `hclk_emmc` gates bits 11 / 12 of the
  register the firmware addresses as CRU ids 0x6b / 0x6c (id = register × 16 + bit, see the
  [hardware section](https://ap30.ensui.dev/hardware/) of the AP30 documentation).
* Soft reset: the firmware releases CRU reset id 0x11 for both controllers [AP30]; whether that is one shared reset
  or a selectable one (`sdmmc_srst_sel` in the TRM) is not settled [?]. The loader pulses `CRU_SOFTRST1` bit 1
  (`sdmmc_srst`) for 100 us before it starts the image, and the internal flash's host still had its registers at entry
  (M6a): that bit does not reach the internal flash's host [AP30, 2026-12-27].
* Clock change procedure (TRM ch. 10.5.1): wait for data not busy, disable `CLKENA` with an update-clock-only command,
  change `CLKDIV`/`CLKSRC` with another update command, re-enable with a third. The stock driver follows this order
  [AP30 stock SD bus-clock code].

### Stock host settings, for reference [AP30, stock SD host set-up]
Reset controller + FIFO + DMA and wait for the bits to clear; FIFOTH = burst 16, RX watermark 15, TX watermark 16;
1-bit bus; CLKSRC 0; debounce 600 000 clocks (25 ms at 24 MHz); TMOUT at its reset value; all raw interrupts cleared;
INTMASK = command done, data transfer over, TX request, RX request, host timeout, start-bit error; global IRQ enable.
Initial CRU divider 32 from 24 MHz (750 kHz); identification runs at 400 kHz.

Bus clock rule in the stock driver [AP30]: requests above 50 MHz are refused; the source is the
PLL unless the system clock is below 24 MHz (then 24 MHz); the CRU divider is the rounded-up ratio forced to an even
number (max 32), the MSHC divider covers the rest. The real card clock is therefore "PLL ÷ an even number, ≤ the
request"; it depends on the PLL frequency the power manager chose, which we have not pinned down [?].

### Data movement
The TRM offers DMAC1 requests 12/13. The stock firmware **does not use them**: a DMA start helper exists but nothing
references it [AP30]. Reads are interrupt-driven PIO: each RX-watermark interrupt moves 16 words (64 bytes) from the
FIFO to the buffer, the rest is drained after "data transfer over" [AP30 stock SD interrupt handler]. That is 8
interrupts per 512-byte sector.
* **Measured PIO throughput (munix M6a, polled, core at 48 MHz):** internal card CMD17 160-185 µs per sector,
  CMD18 about 10.3-10.6 MB/s for runs of 64+ sectors, the same at 24 MHz and at 48 MHz HS card clock (the CPU
  is the limit: about 4.5 cycles per byte); 28 MiB in 2.7 s. microSD (one 512 GB card): CMD17 730-905 µs,
  CMD18 up to 8.7-8.9 MB/s. At 400 kHz 1-bit: about 11-13 ms per sector. Higher core clocks are still to
  measure.
* **Measured DMA throughput (munix M6b, 2026-11-30, core at 48 MHz, both cards 4-bit HS):** 2 MiB as 16 reads of
  256 sectors (CMD18 + CMD12), DMAC1 request 13 (EMMC) / 12 (SDMMC), 32-bit items, burst 16 words (= the FIFO
  threshold), host `CTRL` bit 5 set for the transfer: **internal 19.8 MB/s** (PIO 10.6), **microSD 18.9 MB/s**
  (PIO 8.5). DMA roughly doubles the rate and leaves the CPU free during the transfer; it works with the FIFOTH
  value the loader leaves (0x300F0010) [measured].
* **Read path confirmed on the device (M6b):** partition map from IDB copy 0 (FW1 0x2000, FW2 0x11000, CFG
  0x20000-0x84000, USER 0x84000-0xF0000); user area = MBR with P1 type 0x0B at +64 (physical 0x84040), FAT32 with
  512-byte clusters (435 456 clusters); a microSD exFAT volume (256 KiB clusters) mounted and listed; a file read
  through its cluster runs had the same CRC32 as on the PC [measured].
* **Read rate by DMA burst and read size (munix T11, 2026-12-21)** [measured], KiB/s, best of 3 × 4 MiB, burst 4 / 8 / 16
  words gave the same rate within 0.5 % in every row, so only the read size matters:

  | Sectors per CMD18 | 8 | 32 | 128 | 256 | 256, CPU spinning instead of sleeping |
  |---|---|---|---|---|---|
  | internal | 8 000 | 16 000 | 18 287 | 19 350 | 19 696 |
  | microSD (Kingston Canvas Select Plus 512 GB, A1) | 4 007 | 11 160 | 17 289 | 19 717 | 19 940 |

  Per command the card costs about 1 ms extra (8 sectors take 1.0 ms), the internal device 0.5 ms; its 8- / 32- /
  128-sector reads come out as exactly 0.5 / 1.0 / 3.5 ms, but that roundness is T11's own 200 µs sleep steps landing
  on the scheduler, not the NAND's page timing (ap30emu reproduces the same cells with a plain 100 µs access + 3 µs a
  sector model, 2026-12-22; this line earlier read them as page timing [inferred], wrongly). The burst field is free
  to keep at the stock 16; a task sleeping in 200 µs steps during the DMA costs 1-2 % of the rate.
  Consequence for MUNIX [design]: a single-sector read costs nearly as much as an 8-sector one, so the file system
  reads the FAT 8 sectors at a time (munix storage.fat_window): a FAT32 chain walk of a 35 MB file drops from ~70 card
  commands (~44 ms on this card) to ~9. The same for directories (8 sectors at a time, storage.dir_window) and for the
  player's tag reads (16-sector groups, ID3v1 only as a fallback): a 64-file folder scan in ap30emu drops from 320
  reads / 303 ms to 128 / 152 ms [EMU].

## [board: AP30]

### Internal storage: SD-NAND on the EMMC controller

| Evidence | Points to | Tag |
|---|---|---|
| Package: 8-pad LGA, ~6 × 8 mm, 4 pads per long side; an **empty** BGA-153-style footprint next to it | SD-NAND (8 pads = VCC, GND, CLK, CMD, D0-D3); the BGA site is an alternate eMMC fit | [AP30 photo] |
| Marking `TM3F4GUAI` (board ref U2), logo stylised "TM" | Titan Micro **TM3F04GUAI**, 4 Gbit SD NAND, LGA-8, SD 2.0 / SPI mode; its datasheet says 1-4 Gbit parts are SD 2.0, max 50 MHz, 512-byte sectors. Pads: 1 DAT2, 2 DAT3, 3 CLK, 4 GND, 5 CMD, 6 DAT0, 7 DAT1, 8 VCC, so **4-bit at most** (no DAT4-7, the 8-bit mode of the EMMC host is unusable). Body measured 5.2 × 7.6 mm vs 6 × 8 mm in the datasheet: unresolved | [WEB: Titan Micro TM3FxxxUXX datasheet V1.5; AP30 photo; marking lookup 2026-12-06; high confidence on the family] |
| Capacity 983 040 sectors = 480 MiB | a 4 Gbit flash after spare/management area; eMMC parts this small are rare today | [AP30 `rfi`] + [?] |
| The stock driver identifies controller 1 with **auto-detect** (mode 0): CMD0, CMD8 (0x1AA), CMD5, CMD55 probes, then SD or MMC init; the forced-MMC mode (0x80, with an eMMC power cycle) has no caller | firmware does not assume eMMC | [AP30 stock card-identify code and its callers: internal-flash init and the two re-identify paths] |
| No eMMC boot partitions used: the only PARTITION_CONFIG switch sits behind an ioctl with no callers; the IDB lives in the user area at sector 64 | SD-style boot layout | [AP30] |
| The pin mux programs all 8 eMMC data lines + RSTN | generic SDK code, no evidence either way | [AP30 stock pin set-up] |
| `rockusb rfi` reports "Samsung eMMC" | the loader's flash-info vendor field; probably a default value, not a read CID [?] | [AP30, measured] |

**Measured (munix M6a, 2026-11-30):** the internal chip is an **SD physical layer 2.0, standard-capacity card**:
answers CMD55, echoes CMD8, OCR 0x80FF8000 with **CCS = 0, so byte addressing** (not SDHC block addressing as
guessed here before); CSD structure 1.0; 983 040 sectors = 480 MiB. CID (serial number and date left out):
MID 0xC8, OID 0x55AA, PNM "APPSD", PRV 0xC8 (none of these name Titan Micro; the package
marking stays the only vendor hint). SCR 02A50000 00000000: SD_SPEC 2, 1- and 4-bit. 4-bit (ACMD6) and the CMD6
switch to High Speed are both accepted [measured]. A FOSS kernel must therefore handle byte addressing (CCS = 0)
and still auto-detect, because the board has an eMMC footprint and another production run might fit it.
* **The loader's host state** at image entry [measured]: CTRL 0x10 (global IRQ enable), CTYPE 0 (1-bit), CLKDIV 0,
  CLKENA 0x10001 (low-power clock gating on), FIFOTH 0x300F0010 (the stock value; munix T11 measured bursts of 4 / 8 /
  16 words on the device: no difference, see the read-rate table above), PWREN 1, TMOUT 0xFFFFFF40; CRU
  CLKSEL7 0x8007: EMMC from the 24 MHz crystal, divider 1: **the loader reads the internal card at 24 MHz, 1-bit**.
* `PWREN` = 1 is card power on: the stock driver writes 1 to switch a card on and 0 to switch it off
  [AP30].

### SD and MMC init as the stock driver does it (own words) [AP30]
SD path: power on, 1-bit, 400 kHz, 80 init clocks + CMD0; CMD8 with pattern 0x1AA; ACMD41 loop with HCS until the
busy bit sets (bounded, ~2 s order); CMD2, CMD3 (card publishes RCA); CMD9 CSD → capacity (CSD v1 formula or v2
`(C_SIZE+1) × 1024` sectors) and TRAN_SPEED, clock set to min(TRAN_SPEED, 24 MHz); CMD7 select; CMD16 512; ACMD42
(disconnect the DAT3 pull-up); ACMD51 SCR; ACMD6 4-bit if the SCR allows it (verified by re-reading the SCR, falls
back to 1-bit); CMD6 check-then-set function group 1 = High Speed; if accepted, 50 MHz. Addressing: byte addresses
for standard-capacity cards, block addresses when OCR CCS is set [AP30].

MMC path (not used on this board as far as we can tell): CMD1 loop (OCR 0x40ff8000), CMD2, CMD3 with a host RCA, CMD9,
48 MHz (above the JEDEC 26 MHz legacy limit), CMD7, CMD16, CMD8 EXT_CSD, HS_TIMING if the card type allows it, bus test
CMD19/CMD14 for 4 then 8 bits, BUS_WIDTH switch.

Reads: CMD17 single / CMD18 multiple + CMD12; writes CMD24 / CMD25 [AP30]. A multi-sector request is one CMD18 for
the whole run.

### microSD
* Slot on SDMMC (controller 0) [AP30]. Card detect = **GPIO0_11 (GPIO0_B3), active low**, polled; there is no
  detect interrupt and the MSHC `CDETECT` pin is not muxed [AP30 stock card-detect code; pin mux covers GPIO1_A5..B2
  only].
* Change handling: a latch compares the GPIO with the last state and raises a "changed" flag that the media layer
  reads and clears; the USB mass-storage path polls it for LUN 1 media-change [AP30].
  If the card disappears while it is the playing disk, the player's stop path switches to the internal disk and
  posts a "disk changed" message [AP30 stock track-stop code]. A card change marks the library dirty
  via the Library menu and the rebuild runs on the newly selected disk (user-reported rescan trigger; the loss of
  favourites after a card swap is a side effect).
* Supported cards: SDSC, SDHC and SDXC by protocol (OCR with HCS accepted, CSD v2 capacity, u32 sector count, i.e.
  up to 2 TiB); no UHS-I modes; HS 50 MHz [AP30]. Power: `PWREN` only; no card-power switch GPIO seen [?].

### Partition and flash map (physical sectors; "loader LBA" = physical − 0x2000)

```
physical            loader LBA        size      content                                   write policy (FOSS)
0x000000-0x00003F   (hidden)          32 KiB    unknown, never read by us [?]             NEVER
0x000040-0x0017FF   (hidden)          ~3 MiB    "boot area": IDB copies 0-4 at 0x40+0x400·i NEVER (loader = recovery path)
                                                (loader 4.15/4.16, RC4 stages), sector 3 of copy 0 =
                                                place of a product identity (all zero on our
                                                unit), sector 0x38 = FLASH_INFO, FAT16 leftover;
                                                stock FW reads/writes copy 0 sectors 1-2 (FWUP tag)
0x001800-0x001BFF   (hidden)          512 KiB   "reserved area" (stock raw access code)   NEVER
0x001C00-0x001FFF   (hidden)          512 KiB   erased (all 0xFF, M6a)                    NEVER
0x002000-0x010FFF   0x00000-0x0EFFF   30 MiB    FW1 slot (RKnanoFW image + header copy)   updater discipline only
0x011000-0x01FFFF   0x0F000-0x1DFFF   30 MiB    FW2 slot (loader fallback if FW1 invalid) updater discipline only
           └ part 0 = "system zone" 60 MiB: size from IDB sector 1 (MiB << 11); FW2 offset = half of it
0x020000-0x083FFF   0x1E000-0x81FFF   200 MiB   part 1 = reserved/config partition         own data (see below)
0x084000-end        0x82000-0xEDFFF   216 MiB   part 2 = user volume: MBR, FAT32 at +0x40  normal FS writes
                                                (USB LUN 0)
```
Sources: the measured flash map (AP30 documentation, [formats](https://ap30.ensui.dev/formats/)); part sizes from the
stock partition code (system zone and FW2 offset from IDB sector 1; part 1 = 200 MiB, a constant in V1.7.8) [AP30].
The computed part 2 start (0x82000) and size (442 368 sectors) match the measured user volume exactly [AP30].
* **IDB fields the stock code reads [inferred from emulation of V1.7.8, 2026-11-25]:** it tries IDB copies 0-4 at
  physical 64 + 1024·i; sector 0 word 0 must hold the IDB magic as stored (0xFCDC8C3B); sector 1 carries the
  system-zone size in MiB (u16 at +0x02), the text "NANO" (+0x0A), the loader version (u16 at +0x16; 0x0416 on the
  device [AP30]) and a word of unknown use at +0x20 that the firmware keeps.

* The **stale MBR + FAT32 at loader LBA 0x71000** in the flash dump fits an older layout with part 1 = 166 MiB [?]: if
  a future firmware changes the part-1 constant, the user volume moves and is reformatted. A FOSS firmware that keeps
  the stock layout keeps the user's files across an install.
* **Part 1 layout** (block = 0x400 sectors = 512 KiB) [AP30]:

| part-1 offset (sectors) | loader LBA | content | writer |
|---|---|---|---|
| block 0 (0x0000) | 0x1E000 | settings: "SAVE"/"INFO" magics, settings image 0x2f5 B in a 0x800 B block, CRC-8 (poly 0x1d, init 0x0f) | the stock settings save at boot (clean flag cleared), settings changes, power-off |
| block 1 (0x0400) | 0x1E400 | e-book bookmarks, 0x188-byte records | e-book overlay |
| block 2 (0x0800) | 0x1E800 | favourites, internal disk: 500 × {u32 dir cluster, u32 entry index}, count, magic 0x55aa55aa (0x1000 B) | favourites popup, library rebuild |
| block 3 (0x0C00) | 0x1EC00 | favourites, microSD (same format) | same |
| block 4 | 0x1F000 | unused? [?] | — |
| 0x1400 + 0 | 0x1F400 | library: song records, 0x800 B each, 2 per 8-sector write | library rebuild (scan stage) |
| 0x1400 + 0x10000 | 0x2F400 | library: folder records (0x800 B) | library scan stage |
| 0x1400 + 0x40000.. | 0x5F400.. | library: 16-byte tree/index entries, a 0x20-sector directory map at +0x42000, group and sort tables at +0x44000 / +0x50000 / +0x51000 / +0x54000 (sort lists, favourites header area) | library scan / sort / rebuild stages, record delete |
| byte offsets 0xA600000 / 0xA800000 | — | u16 sort-order index per category | library sort stage |

  The DB base is "5 blocks"; the data islands in the flash dump (0x1F400, 0x2F400, 0x4DC00, 0x5F400, 0x5FC00, 0x60C00,
  0x61400) fall on these offsets [AP30]. There is one library at a time: it describes the disk that was scanned last.
* The stock firmware locks part 0 against writes unless a software key ("NAND", 0x444e414e) is set around the
  updater's writes [AP30]. A FOSS kernel should keep an equivalent guard, and add a hard one for physical 0..0x1FFF
  (the stock code has raw boot-area write functions; we should not).

### Brick rules for a FOSS firmware (see also the [recovery guides](https://ap30.ensui.dev/guides/))
1. Never write physical 0x0000-0x1FFF. Losing the IDB loses the D-pad Right loader mode; then only MaskROM tricks
   remain (untested).
2. Firmware slots: invalidate the destination header first, write the body, write the header last, read back each
   block. The loader only checks the magic and that the header equals its copy at `header.size` (no CRC), and falls
   back to FW2 only when FW1 fails that check. Keeping FW2 a known-good stock image while developing preserves that
   fallback; the stock updater overwrites both slots.
3. A FOSS firmware should read `PMU_SYS_REG3` early to learn which slot booted (0x18df FW1, 0x18cf FW2) and load its
   overlays from that slot; V1.7.8 always loads from FW1 (boot markers: [firmware](https://ap30.ensui.dev/firmware/)
   section of the AP30 documentation).
4. Part 1 and part 2 are safe to write. Wrong data there costs settings or the library, nothing worse.
5. **Validate the IDB system-zone value before computing any partition base.** With that field missing or zero the
   stock code places part 1 at physical 0x2000, and its first settings save (a 16-sector multi-block write) then lands
   on the FW1 header [inferred from emulation, 2026-11-25]. A FOSS kernel must reject a system zone that is
   zero, implausible (not the measured 60 MiB, or one that would put part 1 inside the firmware slots) or read from
   no valid IDB copy, and then refuse all writes to the internal flash instead of falling back to defaults.

## Behaviour

### Stock storage stack (behaviour, not API) [AP30]
```
 media library (part 1 records)     file browser / player
          │                                 │ open by (directory cluster, entry index); by 8.3 name for fixed files
          ▼                                 ▼
 FAT layer: FAT16 / FAT32 / exFAT, VFAT LFN, exFAT entry sets, 8 file handles, one mounted volume
          │   one-sector FAT cache (write-back), one-sector directory cache, no data cache
          ▼
 MemDev: device id → driver; 0x30000 firmware area, 0x30001 part 1, 0x30002 user volume, 0x40000 microSD
          │   byte-granular reader for part 0/1 (3-sector cache for part 1); every call with user ISRs disabled
          ▼
 SDM card layer (identify, CMD17/18/24/25, address mode) → host driver (PIO in the IRQ)
```
* **One volume at a time.** Disk 2/3 = internal user volume, disk 4 = microSD; switching disk remounts and resets FS
  state (the stock disk-change code has 21 callers). Playing from the SD while browsing internal means remounts.
* **Mount:** sector 0 → MBR (0x55AA) → partition → boot sector; exFAT recognised by its OEM name, FAT by BPB checks.
  The formatter writes an MBR with one partition at sector 0x40 [AP30].
* **First boot with factory defaults formats the user volume** [inferred from emulation of V1.7.8, 2026-11-25]: 3,414
  single-sector writes building a FAT32 volume of type 0x0B, OEM name "MSDOS5.0", 0 hidden sectors,
  1 sector per cluster, 32 reserved sectors, FAT size 3,408 sectors for 442,304 sectors. The host driver fills the
  32-word transmit FIFO before it issues CMD24 / CMD25 and tops it up on the TXDR interrupt. Card identification in the
  emulator followed § SD and MMC init exactly (SD path, ACMD41 with HCS, CMD6 high speed, 48 then 50 MHz, 4-bit).
* **Cluster chains:** a walk reads FAT entries through the single cached FAT sector (128 entries per sector for
  FAT32/exFAT); exFAT files flagged NoFatChain are treated as contiguous without touching the FAT [AP30].
* **Read:** the file read coalesces runs of consecutive clusters into one multi-sector read when the buffer is
  word-aligned and the position is cluster-aligned; unaligned heads/tails go through a one-sector bounce buffer
  [AP30]. Interrupt-level "user ISRs" (the core-B mailbox handlers and the PendSV audio service) are held off during
  the whole read.
* **Seek:** forward seeks walk from the current cluster; a backward seek walks again from the file's first cluster.
  There is no extent cache, except a fragment table used by two special seek helpers [AP30].
* **Names:** VFAT long names (13 UTF-16 units per entry) and exFAT name entries (15 per entry), up-case table and
  name hash for exFAT lookups; the library stores names truncated to 128 UTF-16 units [AP30].
* **Directory scan:** depth-first with an explicit stack of at most 8 levels; extension filters are lists of
  3-letter extensions (`MP1MP2MP3WMAWAVAPEFLAAACM4AOGGMP4DFFDSF`, plus CUE for the library) [AP30]. Folder-order
  playback finds "the N-th matching file" by walking folders from the root or the folder start each time [AP30].
* **Known FS bugs to avoid in our design** (see the known bugs in the [firmware](https://ap30.ensui.dev/firmware/)
  section of the AP30 documentation): exFAT bitmap writes lose earlier sectors and assume the bitmap at cluster 2;
  exFAT free-space maths wrong; 64-bit sector count truncated; invalid exFAT end-of-chain mark; exFAT label write
  garbage; DB-tree counts 0 on exFAT. Reading exFAT works; writing exFAT with the stock code is risky.

### Media library (MDB) [AP30]
* **Build** (task 13, three overlays): stage 1 walks every folder of the current disk, opens each audio file
  by location, reads tags (ID3v1/v2, Vorbis comments, APE, MP4, WAV, ASF; CUE sheets expand to tracks), takes the long
  file name, and writes 2 KiB records two at a time; it also rebuilds the favourites list (below). Stage 2
  sorts All Music / Artist / Album / Genre with GBK pinyin keys in chunks and writes index and group tables, filling
  the library counters in the settings block. Stage 3 resets the favourites header area. Progress screen
  "Updating Library…" (`MEIDASORTBAK0..3`) [AP30].
* **Limits:** at most **7 168 song records** (the scan stops once the counter passes 0x1BFF) and **28 672 entries**
  in total (files + folders, loop bound 0x7001); 8 folder levels; 500 favourites [AP30 library scan loop bounds].
  At a typical CD-FLAC size of ~35 MB per track, 7 168 tracks ≈ 250 GB: very likely where the marketed "256 GB
  library" limit comes from [?]. Cards are not refused above 256 GB; a 512 GB card working (a user report) fits the
  code.
* **Rebuild triggers:** a "library dirty" flag in the settings block, set by (a) boot with the clean-shutdown word
  ≠ 0x55aa, i.e. any unclean stop (the word is cleared and saved at every boot); (b) a format; (c) a USB File Transfer
  session that wrote; (d) UI paths: file delete in the browser, the update flow, Library menu on a disk change
  [AP30].
* **Favourites:** per disk, stored as {directory cluster, entry index} (a physical location, not a path), magic
  0x55aa55aa, count ≤ 500. Every rebuild keeps only list entries that it meets during the scan and saves to the
  current disk's block; the list in RAM is not reloaded on a disk switch → favourites lost after a card swap (also
  observed on the device). Location-based keys also break when files are moved or the volume is defragmented [?].
* **Scan speed** (reviews: 40 s to 10 min for ~5 000 songs / 256 GB): per file the scan opens, parses tags (ID3v2
  frames are read sequentially; large embedded art is skipped by seeking, and seeks walk the FAT through a one-sector
  cache), reads the long name, and does a synchronous 4 KiB write every two records. 8-120 ms per file is consistent
  with those costs [est]; cover-art-heavy libraries being slower (one review) points at tag parsing, not the
  directory walk [?].
* **Title vs file name:** which record field the song lists sort and display is not traced yet [?] (open question).
* **MUNIX (M12a part 2, 2026-12-20; emulator-checked):** tag readers of our own (ID3v2.2-2.4 with every text
  encoding, ID3v1, FLAC Vorbis comments, WAV RIFF INFO / "id3 " chunk), skipping pictures unread and reading at most
  64 KiB per file; the player reads tags while it scans a folder: 4 tagged files in 2 ms with 8 sector reads in the
  emulator, against the 8-120 ms per file estimated above for the stock scan. No library index yet: it needs a place
  to persist it (flash or a file on the card), i.e. writes (munix docs/m12a.md).

### Playback I/O path (stock) [AP30 + EM]
1. Core B (codec module) asks core A for data with a mailbox channel-2 message: read 0x6b {buffer address in core-B
   RAM, size, handle}; seek 0x69; close 0x73; reply codes are the request +1 [EM].
2. Core A serves it **inside the channel-2 mailbox interrupt** (vector 0x1b): file read straight into core-B RAM, then
   writes back the new position and replies [AP30 stock core-B file service, registered by the player's start-up
   code].
3. Core B's runtime keeps a **ping-pong pair** of input buffers. When one is used up it swaps and refills the other
   **synchronously**: it sets the "wait" flag and spins (up to 3 s) until core A has answered
   [AP30, SDK core-B runtime]. Core B decodes nothing during the refill.
4. Read sizes = one buffer per request:

| Codec | buffer (each of 2) | sectors per request | play time per buffer [est] |
|---|---|---|---|
| MP3 | 9 KiB (0x2400) | 18 | 320 kbps: ~230 ms |
| WMA | 16 KiB | 32 | 192 kbps: ~680 ms |
| AAC, OGG | 8 KiB | 16 | 256 kbps: ~250 ms |
| FLAC | 36 KiB (0x9000) | 72 | 16/44.1 (~110 KB/s): ~330 ms; 24/192 (~600-900 KB/s): 40-60 ms |
| ALAC, APE | 32 KiB | 64 | similar to FLAC |
| DSDIFF | 27.6 KiB (0x6e40) | ~55 | DSD64 (353 KB/s): ~78 ms; DSD256: ~20 ms |
| DSF | 32 KiB | 64 | DSD64: ~90 ms; DSD256 (1.41 MB/s): ~23 ms |
| WAV | size set elsewhere [?] | — | — |

   [AP30, each codec module's buffer-size function.] AAC/ALAC (MP4) use up to three handles on the same file,
   DSD one extra handle [AP30].
5. **End of track:** core B reports end; core A's player stops the track (fade if playing, wait for the I2S DMA to
   drain, I2S stop + I2S soft reset, close codec, **core B reset**, file-side overlay reload), then opens the next one:
   front-end overlay, **core-B codec module reload** from the firmware area (32-115 KiB code + data), core-B start
   handshake, file open, tag read, CPU clock selection, codec open (header parse via file requests), DAC rate and
   volume, EQ overlay, first decode, DMA restart [AP30 stock track-stop, track-change command 0x109, codec-open and
   start code; [audio.md](audio.md), [dualcore.md](dualcore.md)].
   The next file is found from the library record (direct location) or, in folder modes, by the N-th-file walk.

## Interfaces (proposed for the FOSS kernel, not the stock API)

* `blk` (per device: `int0` internal, `sd0` microSD): `read(lba, n, buf)`, `write(lba, n, buf)` asynchronous with a
  completion callback; `info()` (sectors, block-addressed, bus width, clock); `present()`; media-change event.
  Write guard table: physical ranges that refuse writes (0..0x1FFF always; part 0 unless an "update" capability is
  held).
* `part`: maps `fw1`, `fw2`, `cfg` (part 1), `user` (part 2) for `int0` from the IDB sector-1 system-zone field and a
  part-1 size constant (200 MiB to stay compatible with the stock layout); `sd0` = MBR partition 1 or superfloppy.
  The system-zone value is validated first (brick rule 5); a failed check leaves `int0` read-only.
* `fs`: FAT32 + exFAT read, FAT32 write (exFAT write only after testing), several volumes mounted at once, open by
  path or by (volume, directory cluster, entry index), `extents(handle)` returning the cluster runs.
* `stream`: a read-ahead service for audio: `stream_open(file, ring)`, ring-buffer fill in the background, prefetch of
  the next file's head, priority above UI I/O. Core-B file requests (or a shared ring, see [dualcore.md](dualcore.md))
  are served from the ring, not by synchronous card I/O.
* `cfgstore`: small records in part 1 (settings, favourites by path hash + location, bookmarks), written with a
  journal/two-copy scheme and never during a track transition. **Built (munix services/cfgstore, 2026-12-23):** see
  § Writes and the settings store.

## The file service (MUNIX, D-037, approved 2026-12-27; phases 1 and 2 built, in ap30emu)

### Why
Today the file system is a library (`services/storage/fs.c`, FAT32 and exFAT, read-only) that each user mounts on
its own: the browser has a volume view (with its 4 KiB FAT cache), the player another, the base borrows a third for
the resume and font lookups, and USB storage reads the raw blocks. That costs RAM (one FAT cache and directory buffer
per view), and nothing coordinates the views: on 2026-12-24 the font lookup had to be moved into the browser's task
because two tasks reading one view race, and the folder pager's shared heap raced between the browser and the player
(munix bugs M-005). Every later goal needs one owner per volume: writes (D-017), copying between volumes, USB flash
drives, file-level USB transfer and phone sync.

### Shape
```
 apps and services (player, browser, UI, a file manager, a copy or sync app)
        |  handles and folder capabilities (granted from the app's manifest)
 +------v--------------------------------------------------------------+
 | file service: complete listings (sorted, paged), extent leases,     |
 | server-side copy, change counters, the only writer                  |
 +--+---------------+----------------+---------------------------------+
    | internal      | microSD        | a USB drive (later: host mode)
    | block server  | block server   | block server
 exports to a computer or phone: USB mass storage (the volume detached) | MTP (file-level, later)
```

**Principles:**
1. **One owner per volume.** A server task per device holds the volume's state (`fs_vol`: the FAT cache, the
   directory buffers) and serves every request for it. Nobody else reads the volume's metadata, so no two tasks race
   on it, and there is one FAT cache per volume instead of one per user (D-030: SRAM).
2. **A listing is complete and truthful.** The service lists every entry of a folder (hidden ones flagged); filters
   (playable files only, no hidden names) and the sort order are the client's choice in the request, so the player's
   browser shows music while a file manager shows everything. The sorted, paged listing (today's folder pager,
   F-005) moves into the service, so every client pages a 4,000-entry folder at about one directory pass a page.
3. **Streaming does not pay a request per sector.** For playback the service hands out a file's extents (read-only,
   valid until a change counter moves), as `FSCTL_GET_RETRIEVAL_POINTERS` on Windows or FIEMAP on Linux do; the
   player and core B read them straight through the block server, which already gives the player's reads priority
   over listings (requirement L1). The font reader works this way today.
4. **Permissions by place, not per file.** FAT and exFAT have no owner or permission field, and a card must stay a
   plain card any computer reads. So a permission is a folder capability with rights (read; create; write), granted
   at an app's load from its manifest, as on Fuchsia and QNX (capabilities to directories) and in the spirit of
   Android's scoped storage and iOS's app containers:
   * `music/` and the volume roots for listing: shared, read for apps that ask;
   * `apps/<id>/`: an app's private folder (its saves and caches), read and write for that app only;
   * `.munix/` (hidden; the font files in `.munix/fonts`, the library index, the sync manifest): the system's; the user may add
     font files there by hand (from a computer), apps read fonts only through the font service.
   Ownership is the place an app was given; nothing is stored per file.
5. **Change counters per volume**, the generalisation of `BRS_VOLS` and the font set's counter: any client (the
   browser, the font cache, a sync app) knows when its view is stale after a card swap or a write. A change also
   raises an app event (`APP_EV_STORAGE`), so an app sleeps instead of polling (the UI app polls each second today for
   the volume list, a reopen after a swap and the font counter: the screen-off and battery work wants it asleep).
6. **The only writer** (when D-017's stages come): metadata in a power-cut-safe order (data, then the FAT or bitmap,
   then the directory entry; a copy goes to a temporary name and is renamed at the end), never during a track
   transition, and the volume detached first whenever a computer gets it block by block (USB mass storage).

### Phase 1 as built (2026-12-27, in ap30emu, not yet on the device)
Reading the code showed that one owner per volume needs no new task and no lock:

* **The owner is the device's block server.** It already does all of a device's reads, one after the other, with
  priority inheritance. `blk_run(b, fn, arg)` runs a step in its task, in turn with the reads. A step makes at most one
  short device access and uses at most 128 bytes of the server's stack, so the player waits for a step, never a pass.
* **What is shared is small:** only the window into the FAT (4 KiB) changes while a volume is mounted. A look into it
  is a step (`struct fs_share`); one step follows a chain to the window's end, up to 1,024 clusters. A folder pass
  keeps its state at the caller (`struct fs_dir`), so an open listing costs the service nothing.
* **One `struct fs_vol` per volume** for the browser, player, fonts, themes and resume lookup (`fs_mount_shared`).
  Users keep the pointer over a card swap. The player has no volume of its own any more (it was 4.2 KiB).
* **Two counters:** `gen` moves with each mount (odd: one is under way), and what was open before answers `FS_ESTALE`,
  also for entries already in its buffer. `changes` moves when files are created, removed or moved, or the FAT
  changes, not for writes in place; the caller compares it itself, so a pass is not lost to a change elsewhere.
  `fs_state`: no volume, ready, being mounted. After `FS_ESTALE` a folder is not tried again by its entry, whose
  cluster number is the old card's: it is found again by its path.
* **`fs_dir_turn`:** a caller's function runs before each read of a folder's sectors, so the player keeps the music
  going through a long pass.
* **Places where a card goes silent** (munix M-064) are remembered in the card's task for every reader
  (`deadspot.c`), FAT and folders included.
* **Different from the plan above:** the sorted, paged listing (principle 2) stays a library that each client runs in
  its own task on the shared volume. Order and identity are still defined once.
* **A folder's entry** gives the time of last change as stored (`struct fs_entry` `time`), for the library's "has this
  file changed".

### Phase 2 as built: MUNIX's own files (2026-12-27, in ap30emu, not yet on the device, not used by the player)
`fsw.c` creates folders and files, overwrites a file in place and deletes files, on FAT32 and exFAT. It is the groundwork
for D-017's first stage; the test image T25 is its only user so far.

* **A file has a fixed size and lies in one piece.** So it can be written by sector number like an area of the flash,
  which is what the library's index (8 MiB) needs. Without a free piece that long the answer is `FSW_EPIECES`, with too
  little space `FSW_ENOSPC`. Growing files, long names and larger folders are not there yet; copying music needs them.
* **Each write is a step of the block server's task** (`blk_run`) and looks at `gen` first: a card put in meanwhile gets
  nothing, the answer is `FS_ESTALE`. A write to the FAT, the bitmap or a folder moves `changes` and drops the FAT window;
  a write in place (`fsw_over`) does neither. One task writes at a time.
* **Order against power cuts:** clusters are marked used before an entry names them, and freed after the entry is gone.
  An exFAT entry's records come and go with one write. Every write to the FAT, the bitmap or a folder is read back.
* **What a cut leaves** (ap30emu, 78 cuts at 13 points, three kinds of torn sector): no other file harmed in any. exFAT:
  fsck finds nothing. FAT32: at worst unused clusters marked used, a wrong count of free ones, or two FATs that differ;
  a repair on a computer clears them.
* **Refused:** a volume that a computer left marked as not cleanly removed (`FSW_EDIRTY`), one marked as failing
  (`FSW_EROFS` on exFAT, `FSW_EDIRTY` on FAT32), one with only one of several FATs kept up to date, an exFAT volume with
  two FATs (`FSW_EROFS`). The boot sector is never written.
* **The write guard decides last:** an image without a guard for the card writes nothing there, whatever calls `fsw.c`.
* **Where the search for space looks on FAT32:** first for a run whose FAT sectors no other file uses, so that a torn FAT
  sector takes no other file's chain with it.
* **Open:** the time writes take on a real card (T25 measures 8 sectors at once and single sectors, in a row and
  scattered).

### Work that can wait, beside the music (D-050, on munix main since 76bf8dc, reworked in bcaf965, 2026-12-30; in ap30emu, not yet on the device)
**Problem.** The block server lets the most urgent caller go first, but a command that has begun can't be interrupted: a
write that takes the card 250 ms holds up the music's next read by 250 ms.

**Rule** (munix `services/storage/pace.c`). Whoever works on a device for something that can wait asks before each piece
(`pace_wait`), and gives its turn back afterwards (`pace_done`). The device's own read and write functions measure how long each command
takes (`struct blk_watch`): a caller's clock would count its waiting behind the music as slowness of the card. The piece may begin when the
reader that can't wait has enough in hand. Not at fixed times: the buffers say when.

| Quantity | Value |
|---|---|
| in hand | input ring (64 KiB) by the song's largest possible byte rate + PCM ring (8,192 frames) by the output rate, less 20 ms for the player's loop. Parts the decoder only skips (covers) count nothing (`player_hand`) |
| asked for | a write: 250 ms, on a card over 32 GB (SDXC) 500 ms (SD Physical Layer Simplified Specification 4.6.2.2); a read: 100 ms; with shorter buffers 7/8 of what they hold |
| at least | 50 ms, and the slowest piece of its kind seen on this device + 1/4 + 10 ms. If full buffers don't hold that: `PACE_NEVER`, and the caller decides (rest, or accept a gap) |
| nothing plays from the device, or paused | at once, but one piece at a time here too: the player looks before it starts (`pace_busy`) and waits for the end of a piece under way, 0.6 s at most |

```
 callers that can wait               pace.c (one per device)        player (its own reads: straight to the server)
   piece of a copy --- may I? --->  1. somebody else first?
   sector of an index ----------->  2. a piece on its way?
                                    3. sound in hand >= need? <---- player_hand(): ring levels, byte rate
        | GO = the turn                 | no: nap 1 or 5 ms, ask again
        v
   block server (one command at a time, most urgent caller first) ---> card
        |---- each command took N us -------->  slowest read / write of this card
        '---- piece done -------------------->  turn free
```

**Taken over from [jobq](https://github.com/ensui-dev/jobq), a job queue for shared Linux machines, which solves the same task for memory:**

| jobq | Here |
|---|---|
| one place decides, and a running job's reservation counts until it ends | `PACE_GO` is a turn; one background piece at a time is on its way. Two that ask at the same moment would both see the same sound in hand. In a model of the server that cost 253 gaps a minute (96 kHz / 24 bit, 95 ms); in ap30emu no gap, but the copy stopped for good, as each counted the other's piece as the card's slowness |
| sessions with fewer jobs go first, then arrival; nobody waits forever | who found the turn taken goes before the one who had it. A copy without a pause in it would else keep the second writer out. A write that waits for more sound keeps its place, but reads, which need less, may pass it |
| only the last 5 runs count, and only for 30 days | the slowest piece is forgotten after 10 to 20 minutes: one odd pause doesn't keep hi-res songs from ever having a copy beside them. The price is a possible gap once in that time |
| the estimate is per kind of command | reads and writes apart |
| a client that dies leaves the queue | a turn not given back is free again after 5 s, a place in the order after 50 ms |
| a job inside a job runs directly, or it would wait for itself | never wait while holding a lock the player may need, and never in the server's own task (munix/pace.h) |
| `job --status` says why a job waits | the caller learns "wait" or "not while this plays"; a copy's page can say so. |

Not taken over: pausing a job that runs (a command under way can't be paused, pieces are small instead), the wait after each start
for the readings to settle (the rings show a piece's effect at once), letting small jobs pass big ones (what counts is the card's
pause, not the size).

**Full buffers last** (stereo): 0.53 s at 44.1 kHz / 16 bit, 0.18 s at 96 kHz / 24 bit, 0.08 s at 192 kHz / 24 bit, after the 20 ms.

**Measured** ([T33](../milestones/t33.md) in ap30emu, 8 KiB pieces, every 50th write made longer): without asking 61 gaps in 26 s with pauses of
250 ms at 96 kHz, 102 with 95 ms at 192 kHz. With it none where the buffers can hold the pause, else one, the first, which teaches
the rule. Play pressed during a copy (192 kHz, pauses of 95 ms, 16 different moments): no gap.

**Changes to the file system** (creating, deleting, renaming) are several writes that can't stop half-way. Each takes its own turn
(`pace_step`); one that got none within the time given goes ahead. Whoever starts such a change asks first and leaves it if the answer
is `PACE_NEVER`.

**Limits.** The first long pause a card ever makes is only known afterwards: with short buffers (96 and 192 kHz) it can cost one gap.
When the next song can't be opened early (another output rate, the edge of a large folder), a piece that begins once the last buffers have
played out can make that pause longer. That comes from reading the code; no run has shown it, and the pause's length wasn't measured.

**Who uses it:** the test image T33 and, since munix 096eb89, the library when it writes its index. The library is on in the
player since 8e4d7b4 (2027-01-01). An index on the card is written beside music only with the option `library-task.card_beside_music`, which is off until T33 has
shown on the player that a card's pauses make no gaps. All results so far are from the emulator; there are no measurements from a device yet.
`ap30_pace(volume)` gives the one state per device. Settings saves stay as they are: they are short. Not built: copies over USB asking here,
and apps writing files at all.

### Agreed with the media and UI areas (before approval)
* **A listing brings its own memory.** A pager's state (its samples, counts and heap: 3.5-4.7 KiB today) is the
  client's: a service client passes a pointer, as today; apps get a small fixed pool in the service. The service's
  RAM does not grow with every open listing; the chunk slots stay with the client.
* **Priority inside the service.** Requests are served by the client's priority, and a pass (about 500 sectors for
  2,000 long names) runs in steps of a few directory sectors with a look at the queue between them: a player request
  waits one step, never a pass (requirement L1, F-004).
* **Extent leases for the player:** a lease may cover a file's first N extents, with "the next N from extent k" on
  request (fragmented files exist); a lease revoked by a card swap looks like today's card-out to the player (reads
  fail at once, no timeout); tag and picture reads (the first 64 KiB, an APIC / PICTURE block) use the same lease.
* **Listing by key as well as by position:** "the next entry after key K" and "the one before K", so the player
  steps to the next track across a chunk edge without loading a chunk (the gapless join there, F-005's last gap).
* **One order and one identity.** The order for a given filter and sort is defined once in the service, so the
  browser's position i is the player's position i; an entry's identity is `pg_name_hash` (FNV-1a of the name in
  capitals), on which resume points, favourites and the UI's kept path depend.

### What the later goals need from it
* **Copying between volumes** (a USB drive, the internal volume, the microSD): a copy engine inside the service,
  chunk by chunk through the block servers' DMA buffers, no file data through an app; resumable after a power cut
  (temporary name, rename at the end); progress on a status page. An app only asks for it with two folder
  capabilities.
* **USB flash drives:** one more volume provider. The controller supports host mode (4 channels, one root port; TRM
  ch14; `peripherals.md` § 2). The software is a DWC2 host driver plus the mass-storage class (bulk-only transport,
  SCSI), about the size of the device stack M13a built, and hot-plug like the microSD's. **Open hardware question:**
  the AP30 seems unable to power a drive (no PMIC; VBUS is only an input to the power diode-OR; no 5 V output seen),
  so a powered OTG adapter or hub may be needed; and the USB-C port's role pins are unknown.
* **Transfer to a computer or phone:** two exports over the same service.
  * USB mass storage (built, read-only): works with Windows, macOS, Linux, Android (OTG) and iPhone / iPad (Files
    app on USB-C models); block-level, so the volume is detached from MUNIX while the computer has it.
  * MTP (later): file-level, so the player keeps reading and writing the volume, and the permissions above apply
    (only `music/` and `fonts/` shown, say); native on Windows, Linux and Android, macOS through an app, not on
    iOS.
* **Phone sync:** over USB only (the Bluetooth chip carries audio and its own control protocol, not data;
  `peripherals.md` § 3). By files, not a custom protocol: MUNIX keeps a manifest in `.munix/` (files, sizes, times, the
  library index's ids), and a phone app reads and writes it through the platform's own file access (Files on iOS over
  mass storage; MTP or mass storage on Android). iOS apps cannot use a custom USB protocol without MFi.

### Cost (D-030), to measure when built
* RAM: one volume state per device (today 4.1 KiB a view with an 8-sector FAT window) instead of one per user: the
  AP30 player has four views today (browser, player, base, internal), so the service saves about 8 KiB; a server
  task stack each (~1 KiB); the listing chunk per client stays the client's memory.
* Time: a request is one message round trip (~30 µs measured for the display lease, T23); listings and lookups pay
  it per call, streaming does not (extents).

### Phases
1. **Read-only consolidation:** the service, its client interface for services (in the base), the browser, the
   player, the fonts and the resume lookup moved onto it, the pager inside it. No behaviour change for apps: the UI's
   folder list stays on the browser's requests (`BRS_*`, the music view, its chunk reply), and the font file's change
   counter feeds `FNT_INFO`'s. Less RAM; the races gone. Joint work: the service is the base's, its clients are
   media's and UI's.
2. **The app interface:** `svc_file.h` with folder capabilities from the manifest, and `APP_EV_STORAGE`; a
   file-manager view possible. Each listed entry carries its kind (folder, audio, picture, font, other) and its
   hidden flag, so a UI parses no extensions; the client chooses the name length per request (a list row's 40 bytes,
   or the full 255-byte name of one entry for details or a rename).
3. **Writes** in D-017's stages: MUNIX's own files (`.munix/`), then app folders, then copies between volumes, then
   USB writes from a computer. Copies and the USB export get a status page (the file, bytes done of the total, an
   error, a volume detached while a computer holds it) and a cancel request, its format agreed with the UI area.
4. Then MTP or USB host (the user's order), and the sync manifest.

## Writes and the settings store (MUNIX, decision D-017 stage 1)
**Where.** MUNIX keeps its own data in the **last 1 MiB of part 1** (physical 0x83800-0x83FFF on the AP30;
part-1 sectors 0x63800-0x63FFF), not in a file on the user volume:
* no FAT32 write code is needed for the alpha, and a power cut can never damage the user's volume;
* the data can't be deleted or damaged from the computer over USB, and it survives a reformat of the user volume;
* the stock layout is kept, so returning to the official firmware (D-010) loses nothing.

Stock's own part-1 data ends far below this area. Its settings, bookmarks and favourites are in blocks 0-3; the library
starts at 0x1400; its sort tables are at bytes 0xA600000 / 0xA800000. In one unit's factory backup (light use)
part 1 holds data up to byte 0x0B9C0000, and the last run (0x0A9C0000-0x0B9C0000, 16 MiB) looks like the stale older
layout's user volume (§ Partition and flash map). Bytes 0x0B9C0000-0x0C800000 were empty [AP30, backup
2026-11-17].

**Confirmed in ap30emu (2026-12-23, write logs on a fresh flash):** the setup was a first boot, a settings save, a
library build of 5,000 tagged tracks (250 artists × 4 albums × 5 tracks) and three favourites. Stock V1.8.3 and V1.7.8
write exactly the same part-1 runs:

| Part-1 sectors | What | Size |
|---|---|---|
| 0x00000-0x0000F | settings | every boot and every save |
| 0x00400-0x0040F | e-book bookmarks (3 slots) | each bookmark save, 4 times |
| 0x00800-0x0080F | | first boot |
| 0x00C00-0x00C0F | | each build and each favourite |
| 0x01400-0x0621F | | 4 per track |
| 0x11400-0x12787 | | 1 per track |
| 0x41400-0x414C7 | | grows with the track count |
| 0x43400-0x4341F | | |
| 0x53400-0x5376F | the sort tables | fixed size |
| 0x54400-0x5441F | | grows slowly |

The highest is part-1 0x5441F (byte 0xA883FFF); nothing at all is written from 0x5CE00 up. (The bookmark row comes
from a later ap30emu run of V1.8.3's e-book reader, 2026-12-23.) Stock caps its library at
7,168 songs (§ Media library). Extending the per-track runs linearly to that cap ends near part-1 0x13000, far below
MUNIX's 0x63800. Aerogel image D reads and writes no internal sector at all: its data goes to the microSD.

**Area layout (1 MiB = 2048 sectors).**
| Area sectors | Content |
|---|---|
| 0-63 | settings ring: 32 slots of 2 sectors |
| 64-79 | a copy of the chosen theme's file, for the start-up and power-off screens and for a start without its card |
| 80-2047 | reserved for MUNIX (favourites, later bookmarks). The library's index isn't here: it is a file on the card, in `.munix` |

**The theme's copy** (built, emulator; written only with the option `flash_settings`): the `.mthm` file as it is, from
sector 64, zeros after its end; one copy, no header. The file's own CRCs tell a copy cut short by a power loss, and it
counts only while its name equals setting 0x010A. The base writes it when the theme is chosen and when the UI reads a
changed file, only the sectors that differ (4 for a 1.6 KB theme). A chosen theme without a file leaves it as it is.

**Slot format** (little-endian):
| Offset | Size | Field |
|---|---|---|
| 0 | 4 | magic `MXST` |
| 4 | 2 | format version (1) |
| 6 | 2 | image length in bytes (at most 1008 with 2-sector slots) |
| 8 | 4 | sequence number, 1 upwards |
| 12 | 4 | CRC-32 (IEEE, reflected) over bytes 0-11 and the image |
| 16 | n | image: entries {u16 key, u16 length, bytes}; key 0 is invalid |

The rest of the slot is zero.

**Rules:**
* **Commit:** the whole image goes into the next slot with sequence + 1. It is then read back and compared. A slot
  that reads back wrong is skipped; up to 3 tries are made.
* **Last good slot:** the slot holding the last good image is never a write target. A power cut during a commit
  therefore loses at most that commit.
* **Open:** every slot is read (64 sectors, 32 KiB), and the valid slot with the highest sequence wins. A sequence is
  valid when its magic, length, CRC and entries are all well formed.
* **Keys:** keys this firmware doesn't know are kept and written back unchanged, so settings survive a round trip
  through an older firmware.
* **Newer format:** a slot whose version is higher than this firmware's makes the store read-only, with defaults in
  RAM, instead of being overwritten.
* **Unreadable slot:** a slot that can't be read is skipped like a torn one. A card whose FTL reports a torn sector as
  uncorrectable leaves exactly that after a power cut during a commit. The sequence then jumps by 4 × the slot count,
  past anything that slot could hold, and the slot is rewritten when the ring comes round to it. Only when no slot
  reads at all (a driver or card failure) does the store stay read-only. In ap30emu's ECC mode, the first version
  went read-only for good after one such cut (2026-12-23).
* **When to commit** is the caller's choice:
  * after the settings have been unchanged for a few seconds;
  * at power-off and before the low-battery power-off;
  * never during a track transition (§ Interfaces).

  At one commit per minute of use, the 32 slots are a rolling history; the card's own wear levelling spreads the
  writes.

**Write path** (munix `mshc_write`, `sd_write`; TRM ch10 / ch11 "Single-Block or Multiple-Block Write"):
* **Compiled in only on request.** The code exists only in images that set the component option `writes`. Every
  earlier image has no write code at all. `mshc_cmd` keeps refusing CMD24 / CMD25 and clears the write-direction bit
  in all cases.
* **Write guard.** Every `mshc_write` asks the controller's guard first. Without a guard nothing is written. For the
  internal flash in stage 1 the guard is `part_write_allowed_munix`: the general guard (`part_write_allowed`: never
  physical 0-0x1FFF, the firmware slots only for the updater) and, on top of it, only the MUNIX area.
* **Transfer.** PIO for 1-8 sectors:
  1. BYTCNT and BLKSIZ set, the FIFO filled, then CMD24 (one sector) or CMD25 + CMD12 (several).
  2. The FIFO is fed until "data transfer over".
  3. A host-starvation timeout (HTO) only pauses the card clock (TRM block-write step 7), so it is not an error for
     writes.
  4. The busy phase is waited out: STATUS data_busy, at most 600 ms, below the watchdog.
* **Measured [AP30, M12b, 2026-12-27]:** passed on the internal flash (100 timed commits, 1 power cut while idle, 6
  during commits; nothing outside the area changed). A commit of 2 sectors with its read-back takes 1.13 ms at least,
  5 to 6.5 ms on average and up to 95 ms, about one in 19 near that. A writer must let other tasks run meanwhile.
* **Card verdict.** After the write, CMD13 is polled until the card leaves the programming state. The write counts
  only if every R1 error bit is clear and the card is back in the transfer state. The internal card is byte-addressed
  (SD 2.0 standard capacity, § Internal storage), so the address is the sector × 512 there.

### Settings keys
The keys are part of the on-disk format. New keys are appended and a number is never reused. A value that is missing,
has the wrong length or is out of range gives that one setting its default at load; the others are kept. Keys below
0x0100 belong to test images (M12b uses 1-4). The settings service leaves them alone, and the store keeps them.

| Key | Setting | Encoding (little-endian) | Default |
|---|---|---|---|
| 0x0100 | volume before the levels | u8, attenuation 20-80 dB; read only when 0x010B is missing or invalid (the level with the same attenuation), deleted at the next write | none |
| 0x0101 | theme (D-025, D-029) | u8, 0 dark / 1 light / 2 retro (coloured) / 3 retro LCD | 0 (a product sets its own default: the AP30 product 2) |
| 0x0102 | wheel (D-025) | u8, 0 volume only / 1 volume on Now playing, lists scroll | 0 |
| 0x0103 | key actions (D-025, F-010) | up to 16 × {u8 from, u8 to}, codes 1-31. from: 1-8 a key's short press, 19-24 the long press of Left, Right, A, B, Function, Play (key + 16). to: 1-8 that key's own action (7, Function: Now playing; a long press: 5-8 only), 16 nothing, 17 next track, 18 previous, 19 forward 10 s, 20 back 10 s, 21 mute on / off, 22 up not used yet. from = to only from 17 up. An older image refuses more than 8 pairs and uses the default keys | none: short = the key's own action, long = nothing |
| 0x0104 | Now playing layout (D-026) | u8, 0 cover left / 1 cover top | 0 |
| 0x0105 | list row size (D-026) | u8, 0 compact / 1 normal / 2 large (row heights are UI tokens: 20 / 24 / 28 px, ui.md) | 1 |
| 0x0106 | accent colour (D-026) | u8, 0-5 (0 teal) | 0 |
| 0x0107 | font style (D-027) | u8, 0 smooth / 1 pixel | 0 |
| 0x0108 | battery percentage (UI backlog L-10) | u8, 0 off / 1 on: the percentage beside the battery icon | 0 |
| 0x0109 | text size (UI backlog F-5) | u8, 0 normal / 1 large: the UI maps it to its font sizes | 0 |
| 0x010A | theme file (UI backlog S-1) | the theme's short name, 1-15 printable ASCII characters without an end byte; when its file is gone, 0x0101 is the theme | none (absent) |
| 0x010B | volume | u8, level 0-100: 0 silent, 1-41 = −80 to −40 dB (1 dB a step), 41-81 = −40 to −20 dB (0.5 dB), 81-100 = −20 to −1 dB (1 dB); written by the player only, never above 0x010C | 41 (−40 dB) |
| 0x010C | highest volume | u8, level 1-100: the wheel stops there; an invalid value becomes the default, not 100 | 81 (−20 dB) |
| 0x010D | volume shown as | u8, 0 level / 1 dB / 2 level with a % sign | 0 |
| 0x010E | covers | u8, 0 in the look's own shades / 1 in full colour | 0 |
| 0x010F | Repeat | u8, 0 list / 1 song / 2 off; written by the player only, apps can read it; any other value counts as list | 0 |
| 0x0110 | EQ | u8 on, u8 bands (≤ 10), i16 preamp in 0.1 dB (−240-0), then per band u8 type (0 peak, 1 low shelf, 2 high shelf), u32 f0 (20-24000 Hz), i16 gain in 0.1 dB (±120), u16 Q × 100 (10-2000) | off |
| 0x0120 | resume point | u8 volume (0 internal, 1 microSD), u8 flags (bit 0 playing), u32 folder hash, u32 file-name hash (`player_name_hash`), u32 frame | none |
| 0x0121 | resume folder path | u8 n (0-8), n × u32: a hash of each level's folder name from the root (`player_name_hash` of its first 47 characters, as the browser keeps it); 0 = the root, or a point from before the path (then the folder hash above names a folder of the root). Written with the resume point (built 2026-12-24). | none |
| 0x0122 | resume source (built 2026-12-28) | 28 bytes: u8 kind of library list (0 none), u8 0, u16 row, then three 8-byte identities: what the list was opened from, a second one where a list needs two (else 0), the song. Volume and place are the resume point's (0x0120). Used only when its song is the resume point's: a version that doesn't know the key keeps it while the resume point moves on. Absent: none ([library.md](library.md)) |
| 0x0130 | screen off after | u16 seconds, 0 = never | 30 |
| 0x0131 | backlight | u8 percent, 5-100 | 60 |

**When the settings service writes** (munix services/settings):
* **A changed setting:** 3 s after the last change, so turning the wheel through 20 steps is one write. While the
  volume or its limit is below the stored one: 0.5 s after the last change (0.7 s with the player's looks every
  100 ms; ap30emu), without the 2 s between writes, so a power loss after that does not bring the louder one back. At most one
  write every 2 s.
* **The play position:** at pause, stop and track change, and once a minute while playing, so a power cut loses at most
  a minute of position.
* **During a track transition:** nothing.
* **At power-off and before the low-battery power-off:** everything pending, at once.
* **Unchanged bytes:** a change that leaves the bytes as they were writes nothing.

During playback that is about one write a minute: two sectors, which the card's wear levelling spreads.

## Constraints

* **RAM:** 1 MiB SRAM total (core A 320 KiB IRAM + 256 KiB DRAM, core B 128 KiB IRAM + 256 KiB DRAM; see
  [memory_map.md](memory_map.md)). Every buffer below competes with decoders, framebuffer and overlays.
* **CPU:** PIO costs CPU time in interrupts: ~100 cycles per 64 bytes [est] = ~1.6 cycles/byte; at 1 MB/s that is
  ~1.6 % of a 100 MHz core, but the whole read currently runs at interrupt level with user ISRs masked.
* **Latency:** SD read access time is spec-bounded at 100 ms worst case; typical first-block latency on microSD /
  SD-NAND is ~0.1-1 ms; writes can stall for tens to hundreds of ms (internal erase/GC) [SD spec / general, est].
* **Concurrency:** the stock design serialises all file I/O through one global FS state and an interrupt lock. UI
  reads (cover art, lyrics, tags) and audio refills block each other.
* **Power:** the stock code gates `hclk_emmc` around each access to the internal flash (CRU gate id 0x6c)
  and its shutdown hook powers an idle SD card down [AP30].

## Gapless: storage side

### What the stock firmware does at a track boundary (storage-relevant steps)
| Step | I/O | Estimate [est] |
|---|---|---|
| Core-B codec module reload (code + data from part 0) | FLAC 32 KiB, ALAC/APE/DSD 31-37 KiB, MP3 85 KiB, AAC 82 KiB, OGG 114 KiB, WMA 115 KiB (code + data), multi-sector reads | 3-12 ms |
| Overlay reloads (file-side overlay 2 KiB, front-end ~1 KiB, EQ overlay + tables) | small | 1-3 ms |
| Next-file lookup: library mode (record → location) | 1-3 directory sector reads | 1-3 ms |
| Next-file lookup: folder modes (N-th file walk) | all directory sectors from the folder/root start; LFN entries multiply the count | 5 ms (small folder) to 100s of ms (whole-card scope) |
| File open + tag read (ID3v2 / Vorbis / MP4 atoms; skipping embedded art means seeks = FAT walks) | a few to dozens of single-sector reads | 5-50 ms |
| Codec open: header parse by core B through mailbox requests; first buffer fill (both halves) | 2 × buffer (up to 72 KiB) | 2-8 ms |
| **Storage subtotal** | | **~15-70 ms** typical, more in folder mode with big folders |

Assumptions: 4-bit HS at an effective ~10-15 MB/s sequential (bus 25 MB/s minus PIO, command and interrupt
overhead), ~0.5 ms per command for first-block latency. Measure before trusting (open questions).

**Non-storage steps that dominate** (owned by [audio.md](audio.md) / [dualcore.md](dualcore.md)): the fade-out and
DMA drain, I2S stop and soft reset, core-B reset + start handshake (the Echo Mini study notes a fixed 5 ms delay plus a
"ready" wait), CPU clock reprogramming for the new codec/rate, DAC sample-rate change over I2C, and the PCM pipeline
starting empty. Each of these alone makes the output go silent; together they guarantee a gap even with an
infinitely fast card.

### Verdict
* **The file system is not the main reason the stock firmware (AP30 and Echo Mini) has no gapless playback.** The
  stop-everything-then-restart track change is. Even the storage part of the gap (~15-70 ms) is mostly the codec
  module reload and per-track metadata parsing, i.e. design choices, not FAT itself. [AP30 code + est]
* **Steady-state bandwidth is ample.** Highest stock stream rates: DSD256 ≈ 2.8 MB/s (DSF stereo), 24/192 PCM WAV
  ≈ 1.15 MB/s, hi-res FLAC ≤ ~1 MB/s, against ~10-15 MB/s effective [est]: 4-5× headroom for DSD256, >10× for
  everything else.
* **FAT chain walking is cheap when reading forward** (one FAT sector per 128 clusters = per 4 MiB with 32 KiB
  clusters, per 512 KiB with 4 KiB clusters). It becomes costly only for backward seeks (a walk from the start: a
  100 MB file with 4 KiB clusters ≈ 200 FAT-sector reads ≈ 100+ ms [est]) and for tag skipping on large files.
* **Storage still blocks a gapless design** as built: refills are synchronous (core B idles during each read),
  reads run in an interrupt with user ISRs masked (UI reads can delay audio refills and vice versa), there is no
  read-ahead beyond the 2 buffers, no next-file prefetch, and the next-file lookup in folder modes is O(folder size).
* The Echo Mini has no gapless strings in any release, and its stock modules share this runtime [EM, all official
  Echo Mini releases]; reviewers report no gapless on the AP30 (5 reviews).

### Requirements for a gapless-capable storage layer
1. **Asynchronous stream ring** per playing file, filled by a storage task (thread or deferred work, not an ISR),
   using DMAC1 (req 12/13) or at least PIO outside interrupt-masked sections. Decoders consume from RAM only.
2. **Buffer budget** [est]: cover the spec worst-case read latency (100 ms) plus a margin at the highest stream rate.
   Compressed rates make this cheap except for DSD: CD-FLAC 64 KiB ≈ 0.6 s; hi-res FLAC 128 KiB ≈ 150-200 ms;
   DSD256 needs ~384 KiB for 140 ms, which does not fit beside everything else, so DSD256 either gets a reduced
   guarantee or a dedicated large ring while other features are off. Suggested default: 128 KiB stream ring +
   32 KiB next-track head.
3. **Open the next track early**: when the current file's last byte has been queued (not played), resolve the next
   entry, open it, and prefetch its head (headers + first audio frames) into the head buffer.
4. **Next-track resolution in O(1)**: build the play queue as a list of (volume, directory cluster, entry index, first
   cluster, size) at queue time (from the library or one folder scan), never walk folders at track change.
5. **Extent (cluster-run) cache** per open file, built once at open (one pass over the FAT; trivial for exFAT
   NoFatChain), so reads and seeks never walk the FAT again. Multi-sector reads per extent.
6. **Metadata at scan time, not at play time**: store in the library what playback needs (codec, sample rate, bit
   depth, channels, audio-data offset, encoder delay / padding: LAME/Xing, iTunSMPB, FLAC total samples), so the
   track change neither parses tags nor guesses the gapless trim.
7. **Codec module stays loaded** when consecutive tracks use the same codec (the core-B protocol has OPEN/CLOSE
   commands, so reset + reload is not required by the interface); load a different module into the idle half of
   core-B RAM ahead of time if the next track needs it ([dualcore.md](dualcore.md)).
8. **I/O priority**: audio stream > next-track prefetch > UI (cover art, lyrics) > library scan > writes.
9. **No writes near a transition**: defer settings, resume position and favourites writes to idle periods; SD-NAND /
   microSD program and erase can stall reads for tens of ms.
10. **One FS instance per volume** so playing from the SD while browsing internal does not remount anything.

## Open questions

| Question | How to answer |
|---|---|
| ~~Internal chip protocol: SD or MMC?~~ **Answered (M6a): SD 2.0 standard capacity, byte addressing** (§ Internal storage) | — |
| Actual card clock during playback | Find the PLL frequency per stock clock-scaling module, compute PLL ÷ even divider; or measure the CLK test pad with a scope (side B `CLK`). |
| ~~Real read latency and throughput of the SD-NAND and of a typical microSD~~ **Answered (M6a PIO, M6b DMA):** see § Data movement (DMA ~19.8 / 18.9 MB/s at a 48 MHz core) | — |
| WAV module buffer size | Find where the stock WAV module's buffer size is set. |
| ~~Physical 0..0x3F and 0x1C00..0x1FFF content~~ **Answered (M6a): empty** (0..0x3F: 53 all-zero and 11 all-0xFF sectors; 0x1C00..0x1FFF: all 0xFF) | — |
| Which record field the song lists display/sort (title tag vs file name) | Compare the record fields the stock sort and list-display code read with the fields the library scan writes. |
| Track-change gap on the device, and its parts | Record the analogue output across a gapless album (e.g. a continuous sine split into tracks), measure the gap; repeat with library vs folder mode, FLAC vs MP3 (module size), with and without cover art. |
| Does the player save state to flash at each track change? | Check who calls the stock resume-info save and whether the settings save runs on the track-change command 0x109. |
| Was part 1 ever 166 MiB (stale MBR at 0x71000)? | Compare the part-1 size constant in the HIFIYF26 / HIFIYF05 images. |
| Debounce / glitch handling of the card-detect GPIO | Find who polls the stock card-change latch and how often (SysTick list). |

## Provenance

| Fact | Tag | Source |
|---|---|---|
| Two MSHC blocks, bases, IRQs, DMA request lines, SD 2.0 / MMC 4.41, register map, clock-change procedure, use_hold_reg | [TRM] | ch. 2.3-2.4, 10.1-10.5, 11.1-11.2 |
| CLKSEL7 fields, CLKGATE1 bits 8/9, hclk gates 11/12 | [TRM] | ch. 3 (CRU_CLKSEL7_CON, CLKGATE registers) |
| Pin functions SDMMC / EMMC | [TRM]/[DS] | datasheet pin table |
| Stock host init, FIFOTH, debounce, INTMASK | [AP30] | stock SD host set-up |
| PIO in IRQ, 64 B per interrupt, DMA helper unused | [AP30] | stock SD interrupt handler; DMA helper without references |
| Bus clock rules, 50 MHz cap, 24 MHz fallback | [AP30] | stock SD bus-clock code |
| Auto-detect identify, SD/MMC sequences | [AP30] | stock card-identify and card-init code |
| LGA-8 chip, empty BGA footprint, marking | [AP30 photo] | [hardware](https://ap30.ensui.dev/hardware/) section, board photos |
| TM3F = Titan Micro SD NAND, SD 2.0, 50 MHz for 1-4 Gb | [WEB, ?] | Titan Micro TM3FxxxUXX datasheet (file1.elecfans.com mirror), family match only |
| Capacity 983 040 sectors, user volume 442 368 sectors, measured map | [AP30] | measured flash layout ([formats](https://ap30.ensui.dev/formats/)) |
| Part sizes (system zone from IDB, part 1 = 200 MiB, part 2 = rest) | [AP30] | stock partition code |
| Reserved blocks 0-3, block size 0x400, DB base 5 blocks, record and table offsets | [AP30] | stock reserved-area, library scan and index code |
| Boot area / reserved area raw access, FWUP tag | [AP30] | [firmware](https://ap30.ensui.dev/firmware/) section (update process) |
| Write lock key "NAND" | [AP30] | stock write-protect check |
| Card detect GPIO0_11 active low, polled | [AP30] | stock card-detect code |
| FAT16/32/exFAT, LFN, caches, 8 handles, one volume | [AP30] | stock FAT layer ([firmware](https://ap30.ensui.dev/firmware/) section, storage) |
| exFAT bugs | [AP30] | known bugs ([firmware](https://ap30.ensui.dev/firmware/) section) |
| Library limits 0x1BFF / 0x7001, 2 KiB records, favourites format | [AP30] | stock library scan and favourites code |
| "256 GB library" = ~7 168 tracks | [?] | inference from the limit and typical FLAC size |
| Rebuild triggers, clean-shutdown word | [AP30] | stock settings load and library-build code; device observations |
| Mailbox file requests 0x69/0x6b/0x73, replies, info struct | [EM] + [AP30] | Echo Mini custom-firmware study; stock core-B file service |
| File service runs in the ch-2 mailbox IRQ | [AP30] | the player's start-up code registers vector 0x1b |
| Synchronous ping-pong refill | [AP30] | SDK core-B runtime in the codec modules |
| Buffer sizes per codec | [AP30] | buffer-size function of each codec module |
| Module sizes | [AP30] | stage3 section records |
| Track-change sequence | [AP30] | stock track-stop and track-change code (command 0x109), player service |
| No gapless / exFAT changes in Echo Mini releases | [EM] | all official Echo Mini releases |
| User complaints (256 GB, scan speed, gapless, file names) | [WEB] | user reviews and forum posts |
| All latency / throughput / gap figures | [est] | assumptions stated in § Gapless and § Constraints |
