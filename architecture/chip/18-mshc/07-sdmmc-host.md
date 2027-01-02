# A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller

> A2.18.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What is specific to the host that drives the microSD card? The same DesignWare IP ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md)) with a **4-bit pad set only** (CMD, CLK,
D0-D3): no PWREN, RSTN, card-detect or write-protect pad, so PWREN/RST_n/BACK_END_POWER reach no pin and CDETECT/WRTPRT read constants.
Card presence comes from GPIO0_11 (active low, polled by stock and MUNIX); card power comes from the board with no software switch
known, so a wedged card can be reset only by re-insertion or the 8 s power hold. The card is a separate, possibly hostile device that
leaves at any moment: every value it returns must be bounded, every wait limited, and the commands that would harm it (CMD42, CMD27,
CMD38, CMD15, S18R/CMD11 and the other state-changing commands) must never leave the driver (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Its host reset is SOFTRST1 bit 1. The hot-plug mechanisms are C9.06's; card
classes are [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md). Status: facts SETTLED by the TRM, the stock image, the board nets and device records;
slot power and detect timing are open.

> ⚠ **Can make the card unusable for good:** CMD27 PERM_WRITE_PROTECT makes a microSD card read-only forever, and a CMD42 lock makes it unreadable until a forced erase wipes it; the player itself is not harmed.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021807-1 | Base 0x60020000 ("SDMMC/SDIO"), 64 KiB window (registers 0x000-0x104, FIFO from 0x200); TRM ch10 pp. 185-222; pins table 10-7 pp. 221-222 | [V TRM] | RK-TRM-1.0 fig. 2-1, ch10 |
| F.021807-2 | IP: rk2928-class DesignWare host, external DMA, FIFO 32 words; SD 2.0 / SDIO 2.0 / MMC 4.41, 1/4-bit | [V TRM] | RK-TRM-1.0 ch10.1-10.2 |
| F.021807-3 | Bus/domain: PD_LOGIC AHB slave, `hclk_sdmmc` CLKGATE6 bit 11; line 4 (exception 20, vector 0x50), core A only; DMAC1 request 12 | [V TRM] + [M REC:M3b] | RK-TRM-1.0 tables 2-1, 2-2; REC:M3b |
| F.021807-4 | **No PWREN, RSTN, card-detect or write-protect pad** for this host: table 10-7 lists six signals; the SDIO table repeats the same six → PWREN, RST_n, BACK_END_POWER drive internal ports that reach no pin; CDETECT and WRTPRT read input ports with no pad (constants) | [V TRM] + [D] | RK-TRM-1.0 table 10-7; value: test T.A2.601-D |
| F.021807-5 | The TRM's power-control text ("card_voltage", "power enable to individual cards") describes the generic IP; ch10 lists an "SDIO interface" with the same six pads; fig. 1-1 draws a separate "SDIO" box with no pins | [V TRM] | RK-TRM-1.0 ch10.5.2, fig. 1-1 |
| F.021807-6 | Board nets: SD_CLK U1.F4, SD_CMD U1.E4, SD_D0 U1.G3, SD_D1 U1.F2, SD_D2 U1.F3, SD_D3 U1.G2, SD_DET U1.B6 (to the slot's CD contact) | [S board netlist] | [A3.06.04 microSD slot and card detect](../../board/06-microsd-cards/04-slot-and-detect.md) |
| F.021807-7 | Every card runs at 3.3 V, default speed (≤ 25 MHz) or High Speed (≤ 50 MHz); UHS modes are impossible (no 1.8 V pads, no tuning) | [V TRM] | RK-TRM-1.0 ch10.2 |
| F.021807-8 | Cards seen in the records: two 512 GB SDXC cards, block-addressed (CCS = 1; OCR 0xC0FF8000), 977,131,520 sectors, MBR type 0x07 at 65536, exFAT 256 KiB clusters; one of them UHS-I U3 V30 A1 | [M REC:M6a, REC:M6b, REC:T11, REC:T25] | card classes [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md) |
| F.021807-9 | Variety the host must survive: SDSC (byte addresses), SDHC/SDXC (block addresses), SDUC (> 2 TB, refused by the 32-bit sector clip), TLC/QLC cells (pages paired: a cut can damage older data), fake-capacity cards, slow cards (> 300 ms busy), cards locked by a password elsewhere, cards from other players with their own layout | [S] | [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md), [A3.06.02 microSD cards: fake capacity](../../board/06-microsd-cards/02-fake-capacity.md), [A3.06.03 microSD cards: cards from other players](../../board/06-microsd-cards/03-cards-from-other-players.md) |
| F.021807-10 | Card detect = **GPIO0_11 (GPIO0_B3, ball B6)**: pad UART2A_RTS / I2S0_SDI / EBC_VCOM / GPIO0_B3, default pull-up; the slot switch pulls it low with a card in (inserted = level 0) | [V prelim DS] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-DS-1.8 pin table; STOCK-V1.7.8; MUNIX@8e4d7b4 products/ap30-player/main.c; slot mechanics [A3.06.04 microSD slot and card detect](../../board/06-microsd-cards/04-slot-and-detect.md) |
| F.021807-11 | Stock polls detect (reads GPIO0 pin 11 twice; a change flag is latched when the level differs from the last, a read mode clears it) for the media layer and USB LUN 1; no detect interrupt; the MSHC CDETECT input is not used | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021807-12 | MUNIX today: the card-slot service lets an inserted card settle before identifying it (about 500 ms in, 50 ms out in the earlier design notes; today's constants not re-checked); with the option `presence` (on in the player image) data waits also look at the slot and end once it has read empty for 1 ms | [V munix@8e4d7b4] + [S for the settle values] | MUNIX@8e4d7b4 services/cardslot/cardslot.c, soc/rknanod/mshc/mshc.c, products/ap30-player/image.toml; C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up |
| F.021807-13 | STATUS bit 8 (DAT3) is **no substitute** for detect: the SoC pull-up on D3 holds it at 1 with or without a card | [D from the pad's default pull-up] | [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-50 |
| F.021807-14 | Card detect is not an MSHC interrupt; GPIO0's line 38 could take it (GPIO0_B3 edge) instead of polling; stock and MUNIX poll | [V TRM] | RK-TRM-1.0 table 2-1 (gpio0_int); [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) |
| F.021807-15 | `cclk_in`: CLKSEL7 bit 7 (0 PLL_MUX_CLK, 1 xin24m), bits 4:0 divider; gate `clk_sdmmc` CLKGATE1 bit 8; `hclk_sdmmc` CLKGATE6 bit 11. At image entry CLKSEL7 low byte 0x07 → PLL ÷ 8, gates on, host at reset values after the loader's SOFTRST1 bit-1 pulse (if T.02.154-W confirms bit 1 = SDMMC) | [V TRM] + [M REC:M6a] | RK-TRM-1.0 ch3 CLKSEL7; REC:M6a ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) |
| F.021807-16 | Host soft reset = CRU **SOFTRST1 bit 1** (`sdmmc_srst`) | [V TRM] + [D] | RK-TRM-1.0 ch3 SOFTRST1; [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D3 |
| F.021807-17 | Stock boot state: its boot table gates `hclk_sdmmc` (CLKGATE6 = 0xFFFFEC00) and holds SOFTRST1 bit 1 (0xFFFFFE32); its pin-and-clock routine reopens both | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021807-18 | Pad supply IO2 (`VCC_2`) | [V prelim DS] | RK-DS-1.8 pin table "IO2" |
| F.021807-19 | Card power: no PWREN pad and **no slot power switch identified** on the board (a small NPN and an unknown DFN sit near the slot with ~4 traces towards its contact side; roles unknown) | [V TRM] + [S board notes] + [U] | RK-TRM-1.0 table 10-7; test T.A2.615-W |
| F.021807-20 | A PWREN 0/1 test followed by CMD13 is answered by the TRM for this host: PWREN has no pin, so the card **will** still answer; the open question is only whether some GPIO switches the slot | [D] | RK-TRM-1.0 table 10-7 |
| F.021807-21 | Stock's pin-and-clock routine for this host: gates on, releases SOFTRST1 bit 1, CLKSEL7 24 MHz ÷ 32, GPIO1_A5-A7 and B0-B2 to function 01 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021807-22 | Stock's card shutdown (run at reboot / power-down): if a card is present and idle: PWREN = 0 (no pin), `clk_sdmmc` gated; card info cleared | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021807-23 | Stock: card gone while playing → switch to the internal disk, post "disk changed" | [V stock V1.7.8] | STOCK-V1.7.8; C9.06.06 Card lost while playing from it: fade within the smallest buffered time, then stop |
| F.021807-24 | Stock bus clock ≤ 50 MHz with an even CRU ratio (V1.7.8); the oldest public build clocked the card above 50 MHz | [V stock V1.7.8] | STOCK-V1.7.8; [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) F.021804-15 |
| F.021807-25 | MUNIX host init for this host: `hclk_sdmmc`, `clk_sdmmc` on; SOFTRST1 bit 1 released (release only, never assert); GPIO1_A5-A7 and B0-B2 to function 1 with write masks (A0-A4 and B3 untouched); CTRL = 7; polled; PWREN 1; 400 kHz | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021807-26 | MUNIX card writes go only through its file-write service into MUNIX's own files in a hidden folder, behind the driver's guard, the volume check and a pacer (no erase or trim while music plays); only with the options `cardslot.files` and `mshc.writes` | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/storage/fsw.c, services/storage/pace.c, services/cardslot/cardslot.c; C6.02.06 Host litter and cards from other players |
| F.021807-27 | MUNIX gaps today: as the common gaps (A2.18.01-05), plus no GPIO interrupt for detect (polling costs wake-ups); identification after insertion starts from 1-bit (through the host init) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c |
| F.021807-28 | Pin functions on the card's pads (GRF_GPIO1A/1B_IOMUX codes 01 / 10 / 11): GPIO1_A5 CMD sdmmc_cmd / spi1a_cs / uart3_tx; A6 CLK sdmmc_clk / spi1a_clk / uart3_rx; A7 D0 sdmmc_d0 / spi1a_rx / uart4_tx; B0 D1 sdmmc_d1 / spi1a_tx / uart4_rx; B1 D2 sdmmc_d2 / i2c1b_scl / uart5_tx; B2 D3 sdmmc_d3 / i2c1b_sda / uart5_rx | [V TRM] | RK-TRM-1.0 ch4 GRF_GPIO1A/1B_IOMUX; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) |
| F.021807-29 | Neighbours on the same two GRF registers: GPIO1_A0-A3 carry **I2S1A** (the DAC's audio), A4 i2s1a_sdi, GPIO1_B3 the EMMC RSTN: every store to these registers must use the write mask for its own bits only (today's host init does) | [V TRM] + [V munix@8e4d7b4] | RK-TRM-1.0 ch4; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) |
| F.021807-30 | The AP30 uses I2C1**C** for the DAC; GRF_IOMUX_CON bits 3:2 (`i2c1_sel`) selecting I2C1**B** would route I2C1 to the pads' function 10 of D2/D3 | [S hardware notes] + [D assuming the select routes the controller's pads] | test T.A2.618-W |
| F.021807-31 | Records: writes on the card with 6 power cuts and no damage; a further card test still open | [M REC:T25] | REC:T25; REC:T33 |
| F.021807-32 | The card's CID holds a serial number and a date, so it identifies one single card | [S SD301] | SD301 |

## 3. Derivation
**D1. Why the slot cannot be power-cycled by software** [D from F.021807-4, F.021807-19, F.021807-20]. No PWREN pad, no known switch:
a card stuck in an inactive state (CMD15), in 1.8 V signalling after a stray CMD11, or otherwise wedged stays unusable until it is
re-inserted or Power is held 8 s (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The owner must be told so; the block-layer rule is C6.01.12 No reliable card power cycle: re-insertion is the last resort.

**D2. Insertion sequence** (detect low for the settle time): CTRL = 7, 1-bit, 400 kHz, CMD0 with 80 clocks, CMD8, ACMD41 loop ≤ 1.5 s
with HCS only after CMD8 answered, **never S18R**, CMD2, CMD3, CMD9, CMD7, ACMD6 if SCR allows, CMD6 check then set High Speed, clock up
[V stock V1.7.8 order; S SD301 § 4.2]; today's card layer follows the same order. The settle time itself is C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up.

**D3. Removal** (detect high): stop issuing commands at once; abort the transfer in flight (FIFO + DMA reset, DMAC channel off);
**no CMD12** to an absent card; clock off (CLKENA 0 + update) so the open contacts are not driven [S SD301 § 6.4.2 "DAT, CMD and CLK low"
with power off]; bump the volume generation. The removal theorem is C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences.

**D4. After SYSRESETREQ**: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D4; the card may be programming (a copy was running): R.021805-3. **Teardown**: finish/stop,
busy wait ≤ 3 s (SDXC 500 ms by the rule, real cards longer), CLKENA 0, gate clocks; the card stays powered.

**D5. A hostile card's reach** [D]. It can return any CID/CSD/SCR/SD-status values → the identification parser must bound C_SIZE,
capacity, block lengths, claimed widths and speeds (capacity 0 or > 2^32 sectors; CSD v1 with READ_BL_LEN > 11); it can hold DAT0 busy
forever or never answer → every wait bounded (R.021802-4) → denial of service only (**MUNIX, partly fixed**; the attacker here is the card, not an app); it can deliver data blocks with valid CRCs that
attack the file-system and media parsers (C11.03.04 Filesystems, C11.03.01 Audio files; **MUNIX, not fixed**); it can **not** write RAM beyond the request: the host moves at
most BYTCNT bytes and the DMA descriptor bounds the destination ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) R.021803-3); electrically, over-voltage/ESD on the pins
([A3.00.11 ESD, connectors and EMC](../../board/00-board/11-esd-connectors-emc.md)).

**D6. A stray `i2c1_sel` store** [D, assuming the select routes the controller's pads]. With D2/D3 on function 01 the DAC's I2C loses
its pads and the card is untouched; only if the pad functions changed too would I2C1 drive D2/D3 (T.A2.618-W).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021807-1 | The host has no detect input and DAT3 is pulled up: card presence can come only from GPIO0_11 (with a settle time), never from DAT3 or CDETECT; a removal must stop commands within ~1 ms | F.021807-10..14 | 0 B · ~24 B [E] · 1 GPIO load (APB, ≈ 80 ns at pclk 25) per poll turn · polling wake-ups | late notice of a pulled card; retry storms | WORKING | C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared, C1.01.27 microSD card and slot |
| R.021807-2 | An absent card answers nothing and an open contact should not be driven: on removal abort locally (FIFO + DMA reset, channel off), no CMD12, CLKENA 0; on insertion restart identification from 1-bit / 400 kHz on any detect toggle | D2, D3, R.021803-7 | 0 B · ~40 B [E] · per event only · 0 | half-identified card; clock driven into open contacts | WORKING | C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card, C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences |
| R.021807-3 | No 1.8 V pads and no power switch: S18R in ACMD41, CMD bit 28, CMD15, CMD27, CMD42, CMD28-30, CMD38 and the other state-changing commands leave the card in a state only re-insertion (or nothing) undoes, so they must never reach it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | F.021807-7; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) | 0 B · ~40 B allow-list · 1 table check per command · 0 | card left in 1.8 V mode / inactive / locked / read-only forever, or erased ⚠ **Can make the card unusable for good:** CMD27 PERM_WRITE_PROTECT makes a microSD card read-only forever, and a CMD42 lock makes it unreadable until a forced erase wipes it; the player itself is not harmed. | SETTLED (forced by F.021807-7, -4) | C6.01.03 The hard command allow-list |
| R.021807-4 | The card is an independent device: every identification value must be bounded before use (capacity 1 … 2^32 sectors, READ_BL_LEN ≤ 11, widths and speeds from the supported set) | D5 | 0 B · ~60 B [E] · once per identification · 0 | hostile card drives the parser out of range | WORKING | C1.01.27 microSD card and slot |
| R.021807-5 | The card's pad bits share GRF_GPIO1A/1B_IOMUX with I2S1A and the EMMC RSTN: stores must carry write masks for the owner's bits only; pulls stay on | F.021807-28/29 | 0 · 0 (the mask is in the store) · 0 · 0 | I2S1 or EMMC RSTN changed; a UART/SPI drives the card's lines | SETTLED (forced by the TRM write masks) | [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md), [B5.01.10 Pin function changes with an owner check (door operation 10)](../../startup/07-door-operations/10-pin-function.md) |
| R.021807-6 | PWREN reaches no pin here but the same image on a board that wires it would cut the card: keep it 1 | F.021807-4 | 0 · 0 · 0 · 0 | none on the AP30 | WORKING | C1.01.16 Storage host for the card slot (SDMMC controller) |
| R.021807-7 | The card's CID is a unique serial: it must never go into logs that leave the device | F.021807-32 | 0 · 0 · 0 · 0 | identifies the owner's card | WORKING | C11.01.08 Covert channels between apps; data after power-off (remanence) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021807-1 | Card pulled mid-read | RTO/DRTO/SBE, or nothing until a limit: the presence check ends the wait in ~1-4 ms; report "card out", no retry storm | T.A2.616-W |
| E.021807-2 | Card pulled mid-write | torn sector(s), possibly older data damaged (TLC/QLC pairs): file-system orders + read-back; on re-insert treat the volume as possibly dirty | — |
| E.021807-3 | Card inserted while the player plays from the internal flash | identification at 400 kHz on the other host: independent [D]; only DMAC1 channels shared (the player gives each host its own) | — |
| E.021807-4 | Insertion bounce (detect toggles); brown-out moment at insertion | settle time; identification restarts on any toggle; retry after the settle time | — |
| E.021807-5 | Card answers CMD8 but never finishes ACMD41 | bounded loop 1.5 s (SD: ≤ 1 s) | — |
| E.021807-6 | Card claims 4-bit but D1-D3 are dirty | SBE/DCRC in 4-bit: fall back to 1-bit after repeated SBE (stock verifies the SCR read after ACMD6) | — |
| E.021807-7 | Card with unreadable sectors | CMD12 + CMD13; "no data here", not "silent card" | — |
| E.021807-8 | Locked card (CMD42 elsewhere); fake-capacity card (high addresses alias low ones: writing "free" space at the end overwrites the FAT) | report locked, never unlock or erase; never trust capacity for placing critical data; a write-pattern probe only if the fake-capacity probe is adopted (an open decision; **MUNIX, not fixed**) | — |
| E.021807-9 | SDUC / > 2 TB | refused (32-bit sector clip): show "unsupported" | — |
| E.021807-10 | Card from another player (exFAT, VolumeDirty) | read only, or write only into the hidden folder ([A3.06.03 microSD cards: cards from other players](../../board/06-microsd-cards/03-cards-from-other-players.md)) | — |
| E.021807-11 | Slot without card, host clock running | CLK pin toggles into an open contact: CLKENA 0 when empty (energy, EMI) (C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card) | T.A2.617-B |
| E.021807-12 | ESD on the slot | latch-up / reset: watchdog; nothing in software (C10.06.01 ESD while running) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021807-1 | CLKENA 0x10001 after identification; CLKENA 0 and gates off with **no card** | [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) O.021804-1 + the empty-slot pin load | 0 · ~40 B [E] · one clock procedure per insertion/removal · −1.5 to −6.4 mA with a card idle, more with none [U] | medium | T.A2.617-B | deferred (test): C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card |
| O.021807-2 | Detect by GPIO0 edge interrupt instead of polling | no polling wake-ups while the screen is off [D] | 0 · ~60 B [E] handler · one interrupt per edge · fewer wake-ups | high | a GPIO0 line-38 handler ([A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md)) | open: C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up |
| O.021807-3 | 64 KiB reads per command | +55 % on the measured card [M REC:T11] | 64 KiB buffer · 0 · fewer commands · less active time | high | buffer RAM | adopted as policy: C6.01.06 Read cost and large reads |
| O.021807-4 | Identification and directory scans on the 24 MHz source; High Speed only for streaming | no PLL dependence ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) O.021804-4) | 0 · ~20 B · half rate for scans · lower pin-clock energy | high | — | open: C4.02.02 SD clock gating |
| O.021807-5 | DMA writes for copies onto the card | as [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) O.021803-1 | as A2.18.03 | medium | — | **refused (C-20)**: card writes stay PIO (C6.01.08 Write admission and fences) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021807-1 | files / FAT / exFAT bitmap on the card | stray writes, torn writes on removal, wrong addressing (SDSC vs SDHC), stray FIFO stores (FIFO injection) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | read-back of metadata; a file-system check on a PC | PC repair; the owner's backups | write guard, file-system orders (C6.02.02 exFAT: the update order, checksums and the bitmap) |
| C.021807-2 | data written to the last-read card address (often a FAT or folder sector just read) | a stray write command with a stale CMDARG (**MUNIX, not fixed**) | read-back (file-system metadata) | — | CMDARG parking ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) O.021808-1) |
| C.021807-3 | older data in the same NAND cell group (TLC/QLC) | power loss or removal during programming | not visible | none (published flash power-fault studies) [S] | — |
| C.021807-4 | the card's configuration | CMD42 LOCK_UNLOCK with SET_PWD → unreadable everywhere until unlocked or force-erased; CMD27 PERM_WRITE_PROTECT → read-only forever; CMD32/33/38 → a range erased; CMD11 after S18R → 1.8 V mode until removed; CMD15 → inactive until removed; other state-changing commands (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | card status CARD_IS_LOCKED, CSD read, identify fails | password / erase (data lost); PERM: never (C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends); 1.8 V and CMD15: re-insert ⚠ **Can make the card unusable for good:** CMD27 PERM_WRITE_PROTECT makes a microSD card read-only forever, and a CMD42 lock makes it unreadable until a forced erase wipes it; the player itself is not harmed. | R.021807-3; the pacer's "no erase or trim while music plays" |
| C.021807-5 | the kernel's state about the card | swap between two reads | volume generation counter | re-open by path | C9.06.04 The persistent "write open" record per card identity, and the card-identity rule |
| C.021807-6 | transfers in flight | CRU SOFTRST1 bit 1 asserted, CLKSEL7 bits 7/4:0 changed (plain mux glitch), GRF pad functions changed (a UART or SPI drives CMD/CLK/DAT: garbage commands, guarded by CRC7), pulls off (false start bits) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | USRID canary, CRC errors | re-init + R.021805-3; restore mux | write-masked CRU/GRF; owner only; R.021807-5 |

## 8. Protection and security
- **The card is an untrusted device on a bus the kernel drives** (D5): parser bounds, bounded waits, and the host's BYTCNT/descriptor
  limits keep a malicious card (or an SD emulator) to denial of service and hostile data (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**); hostile data are C11.03.04 Filesystems's subject.
- **Boot path:** the boot ROM tries the microSD (card sector 0x40 + k·0x400) **after** the SFC probes and the internal flash fail, and can start a loader from it
  ([B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md)). With a healthy IDB the card never boots; with the IDB destroyed ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) § 8) any card
  carrying an IDB boots: attack and rescue path at once (**hardware** (no software can fix it)).
- **What hostile code reaches through this host:** all data on the card (read, modify, destroy, lock with CMD42, make read-only with
  CMD27), and it persists on the card, in other players too (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Weakest path: core-B code (no MPU) can form the host address directly.
  Defence: confinement + allow-list + guard ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8); that a card from another player goes back unharmed is enforced only
  by the write guard and the allow-list. Lasting-harm analysis: C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends.

> ⚠ **Can make the card unusable for good:** CMD27 PERM_WRITE_PROTECT makes a microSD card read-only forever, and a CMD42 lock makes it unreadable until a forced erase wipes it; the player itself is not harmed.

- **Privacy:** R.021807-7.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021807-1 | T.A2.615-W: with a card idle, toggle each candidate GPIO near the slot's transistor/DFN (from the board list, one per run) and send CMD13 | CMD13 always answered (no switch) | a GPIO that silences the card, identify works after → a real power cycle exists | D1, C6.01.12 No reliable card power cycle: re-insertion is the last resort |
| Q.021807-2 | T.A2.601-D | see [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) Q.021801-3 | | F.021807-4 |
| Q.021807-3 | T.A2.616-W (needs approval before a player run; the emulator cannot): log GPIO0_11 and the first failing command while pulling a card during a long read | detect opens before the contacts break (commands still answered 1-10 ms after) | commands fail before detect changes → presence alone is not enough; errors must also end waits | R.021807-1, C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared |
| Q.021807-4 | T.A2.617-B: USB meter, card out, CLKENA 1 vs 0 | measurable drop (pin charging the open trace) | none | O.021807-1 |
| Q.021807-5 | T.A2.618-W: with the DAC playing, read GRF_IOMUX_CON; set bits 3:2 = 1 for 1 ms (reads only on the DAC bus) | DAC I2C NAKs during the window, card unaffected | card errors → the select also routes into the SDMMC pins | D6 |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — the IP; [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md) — card variety; [A3.06.04 microSD slot and card detect](../../board/06-microsd-cards/04-slot-and-detect.md) — slot and detect switch; [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) — GPIO0_11; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — pin mux; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — gates, resets.
- Down: C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up; C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card; C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences; C9.06.04 The persistent "write open" record per card identity, and the card-identity rule; C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared;
  C9.06.06 Card lost while playing from it: fade within the smallest buffered time, then stop; C9.06.07 Verify the RAM copy, never re-read after verifying; cards from elsewhere come back unharmed; C1.01.16 Storage host for the card slot (SDMMC controller) — driver contract; C1.01.27 microSD card and slot — the card interface; C6.02.06 Host litter and cards from other players.
- Sideways: [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) — the other instance, boot hijack; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — dangerous commands; C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends; C11.03.04 Filesystems;
  [A3.06.02 microSD cards: fake capacity](../../board/06-microsd-cards/02-fake-capacity.md); [A3.06.03 microSD cards: cards from other players](../../board/06-microsd-cards/03-cards-from-other-players.md); [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) — EBC_VCOM on the detect pad.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch2 fig. 2-1, tables 2-1, 2-2; ch3 CLKSEL7, CLKGATE1/6, SOFTRST1; ch4 GRF_GPIO1A/1B_IOMUX, GRF_IOMUX_CON; ch10.1-10.2, ch10.5.2, table 10-7; fig. 1-1.
- RK-DS-1.8 — pin tables (GPIO0_B3 ball B6 and functions; IO2 domain) ([V prelim] electrical parts).
- SD301 — §§ 4.2, 6.4.2 ([S], not read first-hand).
- STOCK-V1.7.8 — pin-and-clock routine, detect polling, card shutdown, boot table, card-gone handling.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c, services/cardslot/cardslot.c, services/storage/fsw.c, services/storage/pace.c, products/ap30-player/main.c, products/ap30-player/image.toml.
- REC:M6a, REC:M6b, REC:M3b, REC:T11, REC:T25, REC:T33.
