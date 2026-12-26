# Audio: I2S, DAC, amplifier, playback pipeline, codec modules, gapless

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft     Sources: RKNanoD TRM V1.0 ch. 3 (CRU), 8 (DMAC), 9 (ACODEC), 13 (I2S); Cirrus Logic CS43198 data
sheet DS1156F2 (Dec 2022, [WEB], `statics.cirrus.com/pubs/proDatasheet/CS43198_DS1156F2.pdf`, not kept in the repo);
the AP30 firmware and hardware notes ([firmware](https://ap30.ensui.dev/firmware/),
[hardware](https://ap30.ensui.dev/hardware/): audio path, core B, codec modules, third-party code, pin table, board
photos); notes on the Echo Mini FOSS and official firmware; echo-mini-newfw `ETUDE.md` §3.5, §4.1, §13 ([EM]);
reviewer and forum feedback; our own reading of the V1.7.8 image (facts only, restated in our words).

Related specs (written in parallel): `storage.md` (file open / next-file selection / read-ahead), `dualcore.md` (core-B
start, mailbox protocol, module loading). This file cross-references them instead of repeating them.

## Summary
* Audio leaves the SoC on **I2S1, port A (GPIO1_0-1_3)**, with the SoC as **clock master**, I2S (Philips) format,
  **32-bit slots, 64 SCLK per frame, 24 significant bits**. Clocks come from the **ACODEC's PLL** (not the system PLL),
  divided in the CRU and in the I2S block. The internal ACODEC itself (DAC, headphone driver) is unused. [AP30]
* The DAC is a **Cirrus Logic CS43198** on **I2C1 pin group C (GPIO2_13 SCL / GPIO2_12 SDA), 8-bit address 0x66**,
  24-bit register addresses. It runs as an **I2S slave** and takes its **internal master clock from a local
  crystal/oscillator (the 24.576 MHz part next to it)**, not from the SoC. Filters (5, incl. NOS), output full scale
  ("gain") and digital volume are DAC registers. [AP30 + DS]
* Headphone amp **Richtek RT6863** (no public data sheet found). Several GPIOs switch audio power, mute and the
  source; their exact roles are inferred, not proven. [AP30 + ?]
* Pipeline: decoder on **core B** (codec module) → packed 16/24-bit PCM block in HIGHRAM1 → **memcpy-DMA
  into one of two 36 KiB ping-pong buffers on core A** → PendSV service: widen to 24-in-32, EQ (core A, software),
  fade → **DMAC1 channel 5 → I2S1 TX FIFO** → CS43198. One block of look-ahead only. [AP30]
* **DSD** (DSF / DSDIFF) is **converted to 44.1 kHz PCM on core B**; there is no DoP or native DSD output although
  the CS43198 supports both. [AP30, DS]
* **No gapless:** every track boundary tears down the whole chain (I2S stop + reset, core B stopped and its module
  reloaded from eMMC, file re-opened and re-parsed, tags re-read), adds a **fixed 80 ms wait** before I2S restarts,
  and the previous track's last ~250 ms are **faded out on purpose**. Our estimate: **~130-300 ms of silence**, plus
  the fade. The file system is a minor share in the common case (see § Gapless: audio side).

## [SoC] hardware

### Blocks and addresses
| Block | Base | Notes |
|---|---|---|
| I2S0 | `0x40020000` | 2-channel I2S/PCM, 32×32-bit TX and RX FIFOs [TRM 13.1]; unused for playback on the AP30 [AP30] |
| I2S1 | `0x40030000` | same IP; the AP30's audio output [AP30] |
| ACODEC | (TRM ch. 9; the PLL config registers `ACODEC_PLLCFG0..5` are at ACODEC +0x200..+0x214 [EM ETUDE §4.1]) | internal 24-bit codec + **one PLL**; on the AP30 only its PLL is used, as the audio clock source [AP30] |
| DMAC1 | `0x60000000` | DesignWare DMAC, 6 channels, LLP + auto-reload on all channels [TRM 8.1]; max block 4095 items (`BLOCK_TS` 12 bits) [TRM 8.3] |
| CRU | | `CRU_MODE_CON` bit 5 `acodec_pll_sel`, `CRU_CLKSEL3_CON` (I2S1 clock), `CRU_CLKSEL4_CON` (I2S0) [TRM ch. 3] |

### I2S controller (TRM ch. 13)
Registers (offsets): `TXCR` 0x00, `RXCR` 0x04, `CKR` 0x08, `FIFOLR` 0x0c, `DMACR` 0x10, `INTCR` 0x14, `INTSR` 0x18,
`XFER` 0x1c, `CLR` 0x20, `TXDR` 0x400-0x7fc, `RXDR` 0x800-0xbfc [TRM 13.4]. **`TXDR` is also decoded at 0x24**: the
stock playback DMA writes to `I2S1` + 0x24 (0x40030024) [AP30 DMAC1 channel 5 setup] and the player plays, so the
hardware accepts it there (older Rockchip I2S blocks put `TXDR` / `RXDR` at 0x24 / 0x28) [inferred from the stock code
and emulation, 2026-11-25]. Facts that matter for a driver [TRM 13.4]:
* `TXCR`: `VDW` (bits 4:0) = data width − 1 (15 = 16 bit … 31 = 32 bit); `TFS` I2S vs PCM; `IBM` normal / left / right
  justified; `FBM` MSB/LSB first; `SJM` justification of 16-31-bit data in the 32-bit FIFO word; `HWT` (bit 14) matters
  only with 16-bit data (`VDW` = 15): **0 = each 32-bit bus word carries both channels** (left in bits 15:0, right in
  31:16), **1 = only the low 16 bits are valid** (one sample per word) [TRM 13.4.2]. Writable only while `XFER.TXS` = 0.
  Stock playback runs `VDW` = 32-bit slots with bit 14 set (no effect then), 16-bit audio in the upper half of each
  word, one word per channel [inferred from emulation of V1.7.8, 2026-11-25].
* `CKR`: `MSS` bit 27 (0 = master, SCLK output), `CKP` SCLK polarity, `TLP`/`RLP` LRCK polarity, `MDIV` bits 23:16
  (MCLK / SCLK = MDIV + 1 rounded up to even, 2..256), `RSD` 15:8 and `TSD` 7:0 (SCLK per frame − 1, 32..256 fs).
  Writable only while the transfer bits are 0.
* `DMACR`: `TDE` bit 8 enables the TX DMA request; `TDL` 4:0 = request when TX FIFO level ≤ TDL.
* `XFER`: bit 0 TX start, bit 1 RX start, bit 2 LRCK sync. `CLR`: self-clearing reset of the SCLK-domain logic.
* **Underrun keeps the frame alignment** [measured, munix T10 2026-12-21, A16]: 32-bit stereo slots fed in L / R pairs,
  a left-only tone heard on the left in all 9 trials: after the DAC set-up (which itself underran) and after 8 deliberate
  underruns of 2 ms + 1..8 slots (odd and even gaps). After the FIFO runs dry the next word goes to the left slot again,
  so an empty-FIFO start or an underrun cannot swap the channels; recovery needs no realignment step.
* Up to 192 kHz [TRM 13.1]; master mode SCLK = MCLK / even divider.
* Reset: CRU soft-reset id 3 = I2S0, 4 = I2S1; clock gates 0x10/0x12/0x13 (clk_i2s1_src / _out / clk_i2s1),
  0x14/0x16 (I2S0), 0x81/0x82 pclk_i2s0/1, 0x0e clk_acodec, 0x96 pclk_acodec [AP30 + TRM names].

### Audio clock tree (TRM Fig. 3-2, 9.3.1; ETUDE §4.1 [EM])
```
24 MHz xtal ─► ACODEC PLL ─► clk_acodec_pll ─(MODE_CON.5 = 1)─► CLKSEL3: i2s1_pll_sel = acodec PLL,
               (per-rate table)                                  clk_sel = PLL, div_con = 4 (÷5)
                                                                   └► clk_i2s1 = I2S1 MCLK (also driven on the
                                                                      I2S1A CLK pin, CLKSEL3.12 = 0)
                                                                         └► I2S1 CKR.MDIV ─► SCLK = 64 fs, LRCK = fs
```
* ACODEC PLL: VCO = 24 MHz × POSDIV / PREDIV; POSDIV is 11 bits (8 high bits in `PLLCFG2`, 3 low bits in `PLLCFG1`
  bits 2:0), PREDIV in `PLLCFG3`, an output-divider **code** in `PLLCFG4` bits 7:4 (codes seen: 3 → ÷5, 8 → ÷9,
  9 → ÷3, 10 → ÷6) [TRM 9.3.1; code meaning measured by ETUDE §4.1, EM]. Programming order the TRM requires: output
  divider off + PLL reset + power-down, set the source and dividers, power up and release reset, **wait ≥ 200 µs for
  lock**, enable the output divider [TRM 9.3.1]. The stock firmware waits 5 ms instead [AP30].
* TRM targets: 40.96 MHz (8 k family), 56.448 MHz (44.1 k family), 61.44 MHz (48 k family) [TRM 9.3.1].
* The stock firmware keeps a 5-entry table per family (rate index 0..4 = base, ×2, ×4, ×8, ×16 of 8 k / 11.025 k /
  12 k). Each entry holds the input (24 000 kHz), the intended PLL output in kHz and the four register values. It
  skips reprogramming when family and index are unchanged [AP30]. Resulting clocks (our arithmetic from the table, the
  CRU ÷5 and `CKR`):

| Rate (Hz) | PLL out (MHz) | MCLK (MHz) | MCLK/fs | CKR (MDIV / TSD) | Note |
|---|---|---|---|---|---|
| 8 000 / 16 000 | 20.48 | 4.096 | 512 / 256 | ÷8 / ÷4, 64 fs | |
| 32 000 | 40.96 | 8.192 | 256 | ÷4, 64 fs | |
| 64 000 | 81.92 | 16.384 | 256 | **÷2**, 64 fs | MDIV gives 128 kHz LRCK on paper [?, our arithmetic]; EM measured this PLL entry far off (VCO 737 MHz) |
| 128 000 | 81.92 | 16.384 | 128 | ÷2, 64 fs | same PLL entry as 64 k |
| 11 025 / 22 050 | 28.224 | 5.6448 | 512 / 256 | ÷8 / ÷4 | EM: VCO 141 MHz, PLL does not lock [EM ETUDE §4.1] |
| 44 100 | 56.448 | 11.2896 | 256 | ÷4 | emulated V1.7.8 [inferred from emulation]: VCO 282.24 MHz, output code 3 = ÷5 → 56.448, CRU ÷5, MDIV ÷4, 64 fs |
| 88 200 | 56.448 | 11.2896 | 128 | ÷2 | |
| 176 400 | 112.896 | 22.5792 | 128 | ÷2 | EM: −0.28 % (VCO 564 MHz) |
| 12 000 / 24 000 | 30.72 | 6.144 | 512 / 256 | ÷8 / ÷4 | |
| 48 000 | 61.44 | 12.288 | 256 | ÷4 | |
| 96 000 | 122.88 | 24.576 | 256 | ÷4 | inconsistent divider vs 88.2 k (stock bug) |
| 192 000 | 122.88 | 24.576 | 128 | ÷2 | |

* **Stock register values per rate** [AP30]. The
  firmware does not compute PLL settings: it keeps three tables (one per family) of five entries, index n = 0..4 for
  base, ×2, ×4, ×8, ×16. Each entry gives PLLCFG1 (POSDIV bits 2:0, whole register), PLLCFG2 (POSDIV bits 10:3),
  PLLCFG3 (PREDIV) and PLLCFG4[7:4] (output divider **code**):

  | Rates | CFG1 | CFG2 | CFG3 | CFG4[7:4] | VCO (MHz) | PLL out (MHz) |
  |---|---|---|---|---|---|---|
  | 8 k, 16 k | 0x00 | 0x30 | 0x32 | 0x8 (÷9) | 184.32 | 20.48 |
  | 32 k | 0x00 | 0x60 | 0x32 | 0x8 | 368.64 | 40.96 |
  | 64 k, 128 k | 0x00 | 0x60 | 0x19 | 0x8 | 737.28 | 81.92 |
  | 11.025 k, 22.05 k | 0x03 | 0x12 | 0x19 | 0x3 (÷5) | 141.12 | 28.224 |
  | 44.1 k, 88.2 k | 0x06 | 0x24 | 0x19 | 0x3 | 282.24 | 56.448 |
  | 176.4 k | 0x04 | 0x49 | 0x19 | 0x3 | 564.48 | 112.896 (the table's own target column says 56.448, the dividers give 112.896) |
  | 12 k, 24 k | 0x00 | 0x18 | 0x19 | 0xA (÷6) | 184.32 | 30.72 |
  | 48 k | 0x00 | 0x30 | 0x19 | 0xA | 368.64 | 61.44 |
  | 96 k, 192 k | 0x00 | 0x30 | 0x19 | 0x9 (÷3) | 368.64 | 122.88 |

  VCO = 24 MHz × POSDIV / PREDIV [TRM 9.3.1]. **The PLLCFG4[7:4] value is a code, not the plain divider the TRM's
  wording and example suggest**: bits 7:6 give ÷5 / ÷10 / ÷3 / ÷6 (00 / 01 / 10 / 11) and bits 5:4 a second factor
  (÷3 / ÷1 / ÷2 / ÷1), so 3 → ÷5, 8 → ÷9, 9 → ÷3, 0xA → ÷6 [?: SDK comment, agrees with every table target and with
  the EM measurements; a plain divider would make 48 kHz play at the wrong pitch]. PLLCFG4[3:0] is never written.
  The table is applied only when (n, family) changes from the last call; the remembered pair starts as 8 kHz, so a
  first-ever 8 kHz call would skip the PLL (latent: the player programs 48 kHz first) [AP30].
* **Stock PLL programming order** [AP30]: PLLCFG0 bit 2 (output divider enable) off; PLLCFG5 bit 2
  (reset) on; PLLCFG0 bits 4:3 = 2 (24 MHz input); PLLCFG1, 2, 3 as plain stores (CFG1 bits 7:3, the filter resistor
  and current selectors, become 0); PLLCFG4[7:4]; PLLCFG5 bit 0 (power-down) off, then bit 2 (reset) off; a fixed
  5 ms wait, no lock poll; PLLCFG0 bit 2 on. (The TRM asks for ≥ 200 µs and documents no lock bit for this PLL: the
  5 ms is the stock firmware's margin, a quarter of a MUNIX re-clock. munix design review C2 tries 0.5 ms on the
  device: M12a, Down held at start.) The output-divider enable is PLLCFG0 bit 2, as in the TRM register list
  (the TRM 9.3.1 example names a PLLCFG5 bit that does not exist there). The PLL is never powered down.
* **Stock CRU and I2S1 set-up, every track start** [AP30]: I2S1 held in reset;
  DAC rate; the four I2S1A pin writes (GPIO1_0, 1_2, 1_1, 1_3 to mux 1) and GRF_IOMUX_CON bit 13 = 0; gates clk_acodec
  and pclk_acodec on; MODE_CON bit 5 = 1; CLKSEL3: I2S1 from the ACODEC PLL, divider ÷5 (fixed for every rate),
  source = PLL, CLK pin = clk_i2s1; gates clk_i2s1_src, clk_i2s1_out, clk_i2s1, pclk_i2s1 on; I2S1 reset released;
  XFER = 0, CLR = 1 (polled); TXCR = RXCR = 0x401F (32-bit, I2S normal, MSB first); the PLL (only if changed);
  CKR = 0x00073F3F (8 / 11.025 / 12 k), 0x00013F3F (64, 88.2, 128, 176.4, 192 k) or 0x00033F3F (all others), i.e.
  master, 64 SCLK per frame, MCLK / SCLK = 8, 2 or 4; INTCR = 0x01F00100 (interrupts off); DMA channel 5 started;
  80 ms; DMACR |= 0x110 (TX request at FIFO level ≤ 16); XFER |= 1. With CKR MDIV 1 at 64 kHz the clock chain gives
  128 kHz LRCK, the AU-A11 suspicion [our arithmetic].
* **First music start only** [AP30]: GPIO0_12 = 0, GPIO1_4 = 1, GPIO2_14 = 1,
  GPIO2_2 = 1, waits 2 + 1 + 8 ms, DAC init, I2S1 at 48 kHz for 100 ms, then I2S1 stopped and held in reset.

* **Measured on the AP30 [measured, munix M7b R1, 2026-11-30]** with these settings (CLKSEL3 ÷5, CKR as stock, 64 SCLK
  per frame), frame rate against the crystal timer: 44.1, 48, 88.2, 96 and 192 kHz exact within the method's
  ±15 ppm (both clocks come from the same crystal); **176.4 kHz runs at 177 606 Hz, +0.68 % (about 12 cents sharp)**:
  the VCO 564.48 MHz entry does not run at its nominal frequency on this unit (EM measured −0.28 % on theirs). A
  rate change (mute, output off with PDN_DONE, PLL, I2S restart, pop-free output on) took 137-146 ms with the 5 ms
  PLL wait. No I2S underrun and no CS43198 ASP error bit (EARLY / LATE / NOLRCK) in several minutes across all rates,
  with the DAC on its own crystal and the SoC clocks from the ACODEC PLL.
  The table values in the AP30 image equal the Echo Mini's [AP30 vs EM ETUDE §3.5/§4.1], so the EM device
  measurements (VCO usable range ~184-369 MHz) very likely apply [?]. **For our kernel: keep the VCO in 184-369 MHz
  and change only downstream dividers for higher rates** [EM].

### DMA for audio
* **DMAC1 channel 5, hardware request 2 = I2S1 TX** (request 12 = SDMMC, 13 = eMMC, 14 = VOP) [AP30].
  Stock channel settings [AP30]: 32-bit items, burst 8 on both sides, memory
  to peripheral with the DMAC as flow controller, **memory on AHB master 1 and the I2S on master 2** (the opposite of
  the VOP transfers), software handshake on the memory side, hardware request 2 on the I2S side, channel priority 2,
  FIFO mode and flow-control mode set; destination 0x40030024; blocks of up to 4088 items chained by LLIs.
  Destination = `I2S1_TXDR` (fixed address), 32-bit items. A block of up to 9216 words exceeds `BLOCK_TS` (4095), so
  the driver must chain LLI descriptors [TRM 8.3; the stock DMA start code handles it, AP30].
* The stock firmware uses **one DMA transfer per PCM block**, re-armed from the completion interrupt (IRQ 6), not a
  self-looping ring [AP30]. The DMAC supports LLP rings with auto-reload [TRM 8.1], which the Echo Mini FOSS firmware
  uses for a continuous 48 KiB ring [EM ETUDE §13].
* A second, dynamically chosen DMAC1 channel copies decoded PCM from core-B memory (HIGHRAM1) into the core-A
  ping-pong buffer (memory-to-memory) [AP30 front-ends, cmd 10].
* DMAC2 (2 channels) is in the HIGH power domain with core B [TRM 8.1]; unused for audio by the stock firmware [?].

### Internal ACODEC (TRM ch. 9)
24-bit sigma-delta DAC/ADC, headphone + line out, ALC/limiter/noise gate, rates 8-192 kHz in three families, jack
detect input, own I2S slave port [TRM 9.1-9.2]. The AP30 uses only its PLL (above) [AP30]. A board without an external
DAC could use it; out of scope here.

**Input side (for the microphone question, AU-A15).** Two differential mic inputs (MIC1P/N, MIC2P/N; MIC2 shares its
balls with line-in 1), two line inputs per channel, mic bias outputs MICBIAS_L/R, boost 0/10/20/30 dB, a MUX gain of
-18..+27 dB, an ADC with ALC, noise gate and high-pass filter [TRM 9.2, 9.4; DS V1.8 pin table: LFBGA121 balls K8/L7
MIC1, K9/L8 MIC2, J6/J7 MICBIAS]. The ADC data leaves through the ACODEC's own I2S transmitter, which reaches I2S0 when
GRF_IOMUX_CON bit 12 = 1 [TRM 4, 13.5]. TRM gaps: no bias power bit is described (only the voltage, LICFG0[6:4]),
LICFG4 is printed as a copy of LICFG3, and I2STXCMD contradicts itself on the start bit [TRM 9.4]. **The stock
firmware never uses any of it** [AP30, 2026-11-30]: the only ACODEC registers it touches are the PLL
(0x200-0x214); the SDK record / ADC functions compile to empty stubs; I2S0 is never set up for receive and bit 12 is
never set; the record menus, the core-B encoder commands and the ADPCM encoder set-up are unreachable; no GPIO acts as a
mic power enable; the JieLi UART protocol has no call or microphone command. So the stock image cannot say which chip
owns the capsule; munix M7c probes the ACODEC input side directly. **[measured] M7c R1 (2026-12-06): inconclusive.** The ACODEC I2S transmitter and the I2S0 receiver run (RX data register at I2S0 + 0x28, about 48 kHz, no overrun, registers read back as written), but the words are the same for mic and line, +20 and +30 dB boost and 2.5 and 3.3 V bias (one slot DC about +25 400 counts, RMS -62 dBFS; the other near 0, RMS -87 dBFS), and taps or voice change nothing. Either an analogue enable the TRM does not describe is missing, or the words are read at the wrong bit position; which chip owns the capsule stays open (test_images.md N16, N14). **[measured] M7d R1 (2026-12-06):**
the cause was LICFG4 (below). With the inputs powered the whole path works (inputs, boost, mux, ADC, ACODEC I2S TX,
I2S0 RX; samples right-justified 24-bit, one channel per 32-bit word, the receiver can start on either word), but
taps and voice raise nothing on MIC1 / MIC2 and the bias code (2.5 vs 3.3 V) does not change the DC: no working
microphone on the ACODEC inputs.
**[measured] Answered 2026-12-06 (test_images.md N14): the capsule is the Realtek USB-audio chip's microphone.** In
USB DAC mode the Realtek device (`0bda:4a35`) declares two microphone input terminals (type 0x0201) besides the
headphone output, and Linux lists an "AP30" capture device. An 8 s capture (48 kHz, 16-bit, nothing in either
jack) idles at -66 .. -70 dBFS RMS and rises to -15 .. -25 dBFS RMS (peaks -5 .. -10 dBFS) with taps next to the
capsule and voice, 45-50 dB above the idle level; left and right are sample-identical (one mono mic). So the mic
is usable only in USB DAC mode, through the Realtek chip; the RKNanoD cannot record it (its ACODEC inputs are not
connected to it, M7d). Whether the JieLi BT chip also reaches it is open (no call commands in the BT protocol).

**Rockchip SDK record path (the only vendor-side reference)** [SDK, not AP30-confirmed; from the RKNanoD SDK V1.3
codec, I2S and record sources]:
* **LICFG4 (0x190) is a power-down register, not a copy of LICFG3:** bit 5 / 4 = mic amp L / R, bit 1 / 0 = input
  mux L / R, 1 = off. The mic set-up clears all four for stereo (MIC1 = bits 5 and 1, MIC2 = 4 and 0, line = 1 and 0);
  the exit writes 0x33. munix M7c never writes it: the prime suspect for the input-independent M7c data.
  **[measured] munix M7d R1 (2026-12-06): LICFG4 reads 0x33 after reset on the AP30, and clearing it makes the ADC
  data follow the source and the boost** (mic DC x3 from +20 to +30 dB). So the SDK meaning holds and the TRM page is
  wrong (it prints LICFG4 as a copy of LICFG3). A driver must clear the mic / mux bits it needs before any ADC use.
* No bias enable bit in the SDK either: LICFG0[6:4] selects the voltage (SDK: 6 = 3.0 V), then 50 ms, then LICFG1
  and LICFG4. All mic modes are differential; MIC1 = left / ADC L, MIC2 = right / ADC R; stereo LICFG1 = 0x3A.
* RTCFG2 bits 2:0 = IBIAS / VAG buffer / REF power-down, 1 = off (matches the TRM and munix). Boot sequence: RTCFG1 =
  0x07, then RTCFG2 0x07 → 200 ms → 0x06 → 200 ms → 0x04 → 500 ms → 0x00, then RTCFG1 = 0x01.
* ADC set-up order: ACODEC I2S TX (I2SCKM master + SCK_EN, I2STXCR3/2/1/0 = 0 / 0x17 (24-bit) or 0x0F / 0 / 0, CLKE
  ADC_CKE + I2STX_CKE, DIGEN I2STX_EN, I2STXCMD = 0x02) → DIGEN ADC_EN → VCTL (ADCBYPS off, ADCFADE, ADCCZDT) → ALC /
  noise gate / HPF (mic: ADCHPF = 0xD0, HPF on at 60 Hz; all modes: ADCNG |= 0xE0) → ADCCFG1 unmute → ADCCFG0 power-on
  → bias select → 50 ms → LICFG1 → LICFG4; then mic gain (LICFG0[3:0] = 0xA, +20 dB), LICFG2 = 0x66, ADCVCTLL/R = 0,
  MIXCTRL = 0; the PLL, ADCSR and SCK_DIV (= 64·fs) last.
* I2S0 receive: slave, GRF_IOMUX_CON bit 12 = 1, CKR 0x08007CBA, RXCR 0x000F (16-bit, sample in the low half-word) or
  0x401F (24-bit path: valid width 32, HWT on); one channel per 32-bit word, even = left; RX data at I2S0 + 0x28, DMA
  request 1. munix M7c uses RXCR = 0x17 (valid width 24).

### Rates and formats the SoC side can do
PCM 8-192 kHz in the three families; 16-32-bit slots; I2S / LJ / RJ / PCM modes [TRM 13.1]. **No DSD interface on the
SoC**; DSD can only leave as DoP inside 24-bit PCM frames (176.4 kHz for DSD64) [DS 4.8.11 for the receiving side].

## [board: AP30]

### Wiring and pins
| Signal | Pin | Use | Source |
|---|---|---|---|
| I2S1A CLK / LRCK / SCLK / SDO | GPIO1_0 / 1_1 / 1_2 / 1_3 (mux 1) | audio to the CS43198. CLK = MCLK output; whether it is wired to the DAC is unknown (the DAC runs from its own crystal, below) | [AP30, stock I2S set-up, pin group 2] |
| I2C1C SCL / SDA | GPIO2_13 / GPIO2_12 | CS43198 control, 400 kHz. **Shares the pins with UART0A and JTAG1**, so neither is usable while the DAC is in use | [AP30] |
| Mute line | GPIO2_1 (output) | **1 = muted, 0 = playing** ([measured] M7b: 1 silences the tone, the DAC keeps answering): set on volume 0, before a user stop, in USB DAC exit; cleared ~0.5 s after playback starts and on any non-zero volume while the player runs | [AP30]; role name [?] (DAC, amp or a mute FET) |
| Audio power A | GPIO2_2 (output) | 1 before DAC init (first music start), 0 when the player exits. **Switches the CS43198 supply or holds its reset**: low → the DAC stops answering on I²C and comes back with reset values; GPIO1_4, GPIO2_14, GPIO2_1 low do neither | [AP30]; [measured] munix M7a R2/R3 2026-11-30 |
| Audio line B | GPIO2_14 (output, also JTAG0 TMS) | high before DAC init and when idle; driven **low ~0.5 s after each track start**; back high on player exit. **[measured] M7b: 0 → 1 while playing changes nothing audible** and does not affect the DAC (M7a) | [AP30]; role still [?] (not in the audio path while playing) |
| Amp enable | GPIO1_4 (output) | 1 at first music start and in USB DAC mode, 0 on player exit and in File Transfer. **[measured] M7b: 1 → 0 while playing silences the output; the DAC keeps answering** (M7a: no effect on the DAC): the headphone amplifier enable, active high | [AP30] + [measured] |
| Source select | GPIO0_12 (output) | 0 for RK playback (set again ~0.5 s after each start), 1 ~0.5 s after entering USB DAC mode. **[measured] M7b: 0 → 1 while playing silences the RKNanoD / CS43198 output** | [AP30] + [measured]; which part switches [?]. Not the `7227` (a USB data switch would not silence audio): an audio-path select, part unknown (U7 candidate, board reading 2026-12-06) [?] |
| USB data switch | GPIO0_14 (output) | 1 = USB to the RKNanoD, 0 = USB to the Realtek chip. Board: U8 `7227`, likely an SGM7227 USB 2.0 DPDT switch, drawn with GPIO0_14 (ball A7) on its S pin, S = 1 → RKNanoD leg, S = 0 → Realtek leg (continuity not yet checked) | [AP30, role ?]; board [?, 2026-12-06] |
| Headphone detect | GPIO2_8 and GPIO0_13 (inputs, pull-up) | polled together, 0.5 s debounce, one "headphone changed" event for either jack. GPIO0_13 = 3.5 mm, 1 = plugged; GPIO2_8 does not follow the 4.4 mm plug | [AP30]; [measured] M5, M7a R3 |

### CS43198 DAC [DS + AP30]
* **On the device [measured, munix M7a R2/R3, 2026-11-30]:** ID 43 19 80, revision A1, sub-revision 06; it answers
  at 7-bit 0x33 on I2C1C (100 kHz tested) with the read form "header write + STOP, then a 1-byte read". Unpowered at
  boot: the loader leaves GPIO2_1 / 2_2 / 2_14 / 1_4 as inputs reading 0 (GPIO0_12 reads 1, GRF_IOMUX_CON 0), so
  the DAC NAKs until GPIO2_2 goes high; after the stock order (GPIO2_1 = 1, GPIO2_14 = 1, 2 ms, GPIO2_2 = 1, 1 ms,
  GPIO1_4 = 1) it answers within 20 ms. Register values after power-up = the data-sheet reset values, except 0x090000 (0x0A read, 0x02 in DS 7.5.2: reserved bit 3 set): 0x010006 06,
  0x01000B 01, 0x020000 FE, 0x020052 04, 0x080000 30, 0x090000 0A, 0x090001/2 78, 0x0B0000 1E, 0x0D0000 04,
  0x0D0001 00, 0x0F0000/1 00, 0x0F0010 FF. A NAK leaves the SoC's I2C controller unusable until the block is reset.
* **Control port:** I2C write = chip address, 3 MAP bytes (register address high/mid/low), **control byte**
  (bit 0 = auto-increment, bits 2:1 = access size, 0 = 8 bit), then data [DS 4.12, Table 4-13]. The firmware sends
  control byte 0x01 and one data byte per transaction; a read sends the 4 header bytes, then reads 1 byte. Each
  register access opens and closes the I2C controller (~0.15 ms on the wire at 400 kHz, plus driver overhead). The
  driver stops talking to the DAC after 2 failed writes [AP30]. 8-bit 0x66 = 7-bit 0x33: the ADR pin is strapped to
  VL with 0 Ω (last two address bits 11) [DS Table 4-12].
* **Reset / power:** no GPIO pulse on a dedicated reset line is seen before init. The first music start sets GPIO2_14,
  GPIO2_2 (and GPIO1_4), then waits 2 + 1 + 8 ms: the same waits as the Echo Mini sequence, whose middle 1 ms is a
  reset pulse on GPIO2_1 that the AP30 dropped [AP30 vs EM ETUDE §3.5]. How RESET is driven on the AP30 is open [?].
  Data sheet rule: VP first, release RESET last, ≥ 1.5 ms before the first I2C access [DS 5.2, 5.12.1].
* **Clocking:** the firmware selects **direct XTAL mode** (`0x010006` = 0x04: `MCLK_SRC_SEL` = 00, `MCLK_INT` = 1,
  i.e. "internal MCLK is 22.5792 MHz") with crystal bias `0x020052` = 0x02 (15 µA) [AP30, DS 7.1.6 / 7.1.11]. The part
  on the board is marked **24.576 MHz** [AP30 photo], for which the data sheet expects
  `MCLK_INT` = 0 and lists bias 0x06 [DS Table 5-1, 7.1.6]. **Mismatch: open question.** The CS43198 PLL (`0x03xxxx`)
  is never used: the PLL setup routine has no caller [AP30]. ASP is slave; SCLK/LRCK come from the SoC's ACODEC PLL,
  an unrelated clock domain [AP30 + ?].
* **Answer to "who uses the 24.576 MHz crystal": the CS43198** (XTI/XTO, direct XTAL mode). Neither the RKNanoD
  (24.000 MHz) nor the ALC5686 / JieLi (own 24.000 MHz parts) uses it [AP30 photo + DS 5.3].

**Init sequence the stock firmware writes** (the stock DAC init, run on the first music start and by the unused USB-audio code;
meanings from DS ch. 7) [AP30 + DS]:

| Step | Register = value | Meaning |
|---|---|---|
| 1 | `0x0B0000` = 0x1E | Class H: adaptive supply (`ADPT_PWR` = 111), `HV_EN` = 1 (VP_LDO 3.0 V) |
| 2 | `0x020052` = 0x02 | crystal bias 15 µA |
| 3 | read `0x0F0000`; `0x0F0010` = 0xE7 | clear sticky interrupts; mask all but XTAL ready/error |
| 4 | `0x020000` = 0xF6 | start the crystal (`PDN_XTAL` = 0); everything else powered down |
| 5 | `0x01000C` = 0x04 | ASP slot size 32 bit, XSP 24 bit |
| 6 | `0x040010..17` = 01 00 08 00 1F 00 3F 00 | ASP fractional N/M = 1/8, LRCK high = 32 SCLK, period = 64 SCLK |
| 7 | `0x040018` = 0x0C, `0x040019` = 0x0A | ASP **slave**, SCLK polarity inverted (in and out); 50/50 LRCK, 1-SCLK frame delay (I2S) |
| 8 | `0x050000/01` = 0; `0x05000A/0B` = 0x07 / 0x0F | channels at slot 0; ch1 24-bit enabled, active LRCK low; ch2 24-bit enabled, active LRCK high (the write routine forces these two values whatever the caller passes) |
| 9 | `0x090000` = filter (below) | from the stored "Filter" setting |
| 10 | `0x090001/02` = 0, `0x090003` = 0xEC, `0x090004` = 0 | volume 0 dB; ramp-down on filter change, B = A, soft ramp, auto-mute on; no invert/swap |
| 11 | `0x0B0000` = 0x1E again, **wait 80 ms** | (crystal start-up covered by this wait; the XTAL-ready interrupt is not polled) |
| 12 | `0x080000` = 0x10 (low gain) or 0x31 (high gain) | from the stored "Gain" setting; see Gain |
| 13 | `0x0D0000` = 0x04, `0x0D0001` = 0 | **DAC headphone detect disabled**; the second is a read-only register |
| 14 | read `0x0F0000/01`; `0x0F0010` = 0x87, `0x0F0011` = 0x07 | interrupt masks as in the DS example |
| 15 | `0x010006` = 0x04 | switch internal MCLK from the RC oscillator to the crystal |
| 16 | `0x01000D` = 0x02 | ASP clocks out of tri-state |
| 17 | `0x010010` = 0x99, `0x180000` = 0x45, `0x010010` = 0 | undocumented test-register access (unlock key 0x99 as in the DS pop-free sequences) |
| 18 | read-modify-write `0x020000` &= ~0x40 (200 µs between read and write) | power up the ASP |
| 19 | `0x010010` = 0x99, `0x080032` = 0x20; `0x020000` &= ~0x10; wait 10 ms; `0x080032` = 0, `0x010010` = 0 | DS "PCM power-up sequence" (pop-free amp power-up; DS asks for 12 ms) |

Steps 1-16 follow the DS example "Power-up sequence to I2S playback" with these AP30 choices: slave ASP, 32-bit slots,
bias 0x02, HP detect off, no wait for XTAL-ready [DS 5.12.1, 5.6.1]. A 73-entry register table
is in the image but **has no caller in V1.7.8** [AP30]. After init, the first music start runs I2S1 at 48 kHz for
100 ms and then stops and resets I2S1 (clock warm-up for the DAC [?]) [AP30]. During that warm-up the DAC's sample-rate
code is still 0 (32 kHz), which the data sheet calls a mismatch with the 48 kHz clocks [inferred from emulation of
V1.7.8, 2026-11-25; DS].

* **Sample rate:** before each track the firmware writes `0x05000A` = 0x07, `0x05000B` = 0x0F and `0x01000B`
  (`ASP_SPRATE`): 44.1 k / 22.05 k / 11.025 k → 1 (44.1 k); 48 k / 24 k / 12 k → 2 (48 k); 88.2 k → 3; 96 k → 4;
  176.4 k → 5; 192 k → 6; 8 k / 16 k / 32 k / 64 k / 128 k → 0 (32 k) [AP30; codes DS 7.1.7]. The DS lists only
  32-384 kHz, so rates below 32 kHz and 64/128 kHz are out of the DAC's documented range [DS]. The DS wants the rate
  set **before** the port is enabled [DS 4.8.1]; the firmware rewrites it with the ASP powered [AP30].
* **Filters** (`0x090000`, high-pass on in all): 0 → 0x02 fast roll-off, low latency; 1 → 0x42 fast, phase-compensated;
  2 → 0x82 slow, low latency; 3 → 0xC2 slow, phase-compensated; 4 → 0x22 **NOS emulation** [AP30 + DS 7.5.2]. This
  matches the five names in reviews ("fast/slow, minimum/linear phase, NOS") [WEB].
  The DS enables/disables NOS with an extra calibration sequence (DS 5.8); the firmware writes the bit only [AP30].
* **Gain:** `0x080000` = 0x31 sets `OUT_FS` = 1.73 V plus `+1dB_EN` → **2 Vrms full scale** (valid with `HV_EN` = 1);
  0x10 sets `OUT_FS` = 01, which the DS marks **reserved** (the documented low option is 0x20 = 1.41 V) [AP30 + DS
  7.5.1]. The DS allows `OUT_FS` changes only while `PDN_HP` = 1; the settings menu writes it directly [AP30]. Whether
  the RT6863 also has a gain pin is unknown [?].
* **Volume:** digital, `PCM_VOLUME_A/B` (`0x090002/01`), 0.5 dB steps, 0xFF = mute [DS 7.5.3]. User volume 0-100
  (stored setting, default 30). Mapping [AP30]: v = volume × 6 / 5; v = 0 → both registers 0xFF and GPIO2_1 = 1;
  v = 1..4 → 200 / 177 / 157 / 137 (−100 … −68.5 dB); v ≥ 5 → 122 − v, so volume 100 = code 2 = −1 dB and one user
  step = 0.6 dB. **When a Bluetooth receiver is connected** the code is reduced by 15 / 10 / 5 (i.e. up to 7.5 dB
  louder) for codes ≥ 71 / 41-70 / 21-40. Two further curves exist behind flags that are never set (dead) [AP30].
  Check: the default volume 30 gives v = 36, code 86 = −43.0 dB at the DAC [AP30 arithmetic; the same in emulation].
* **Power-down** (player exit): mask all interrupts, `PDN_HP` only, then everything (`0x0F0000` is written 0xFF on the
  way, a read-only status register), then ASP only [AP30]. The DS sequence waits for `PDN_DONE` between amp and port
  power-down [DS 5.5.1]; the firmware does not.

### RT6863 headphone amplifier
QFN marked `6863D` / `2616C` between the left jack and USB-C, no inductor nearby [AP30 photo]. No public data sheet
found (Richtek site / distributors, 2026-11-23 [WEB]). Enable / mute / gain pins and whether it drives the balanced
output are unknown [?]; candidates are GPIO1_4, GPIO2_14 and GPIO2_1 (table above).

### Headphone detect, jacks
* Two jacks (left gold, smaller barrel; right larger) [AP30 photo]; vendor spec: 3.5 mm SE + 4.4 mm balanced; reviews
  measure 10-11 h on 3.5 mm vs 8-9 h balanced [WEB].
* The firmware polls GPIO2_8 and GPIO0_13 every main-loop pass, combines them into one state ("both low" vs "not both
  low"), debounces 0.5 s and sends one message; the player **pauses on that message**. **It does not tell the jacks
  apart**, and the DAC's own HP detect is disabled [AP30]. The volume routine reads both pins and discards the result
  (leftover) [AP30]. **Measured (munix M5, 2026-11-29, pulls as the loader leaves them):** GPIO0_13 = the 3.5 mm detect, 0 empty, 1 with a plug; GPIO2_8 stays 1 and the 4.4 mm plug changes no GPIO0-2 input and no SAR-ADC channel 2-7, so the 4.4 mm detect is still unknown; the same with the stock pull-ups on GPIO2_8 and GPIO0_13 (munix M5b). Either the 4.4 mm jack has no detect switch wired to the SoC, or it reaches it some other way (continuity test on the jack's pins next). Hypotheses (2026-11-30): the detect is wired to another chip: most likely the **CS43198's own headphone-detect
input**, which the stock firmware switches off in the DAC (init entry 13 above), so it would never show on an SoC pin;
the Realtek USB-audio chip is less likely (it only serves USB DAC mode); or the balanced output needs a switch.
The V1.7.8 string table has no balanced / single-ended setting, only "Gain Adjustment" low / high [AP30]. Test in
T5: read the CS43198 detect status over I²C with the 4.4 mm plug in and out. **Done (munix M7a R3, 2026-11-30)
[measured]:** with HPDETECT_CTRL = 11 and headphones attached (not worn, output off), HP_STATUS stayed 0x20
(UNPLUG_DBC) with either jack plugged; one sticky plug event at enable only; the sticky unplug bit re-sets on every
read while unplugged (level-like). So the DAC's detect input sees neither jack, which rules out that hypothesis; the
4.4 mm detect still reaches no SoC input or DAC register found so far. Next: continuity on the 4.4 mm jack's pins.
**Output [measured, M7b R1]:** the tone plays on the 4.4 mm jack alone and on both jacks at once: the two outputs are
driven in parallel, nothing switches between them. The rest of this point was: which pin is which jack, and the polarity, are open [?] (Echo Mini: GPIO2_8 = 4.4 mm, GPIO0_13 =
  3.5 mm [EM]).

### Mute and pop avoidance (stock behaviour) [AP30]
* **Start of playback:** GPIO2_1 stays muted from the previous stop; DAC volume set; DMA started; **80 ms wait**;
  I2S TX enabled. About 0.5 s after the start, the player service drives GPIO0_12 low, waits 10 ms, unmutes GPIO2_1
  and drives GPIO2_14 low (once per start).
* **After a resume/restart** (not at a natural track boundary, see open questions): the first 3 PCM blocks are zeroed,
  then volume is applied and a **fade-in of fs/32 samples (~31 ms)** runs on core A (SDK FADE library).
* **User stop / pause / seek:** fade-out of fs/32 samples, wait for it (≤ fs ms), GPIO2_1 = 1 (stop only), wait for the
  DMA to finish (≤ 20 s timeout), I2S TX off.
* **End of a track:** when the remaining time drops below ~300 ms, a **fade-out of fs/4 samples (250 ms)** starts, and
  later blocks are zeroed. This fade is applied to every track end, including gapless albums.
* **Player exit:** GPIO1_4 = 0, GPIO2_1 = 1, DAC power-down sequence, GPIO2_14 = 1, GPIO2_2 = 0.
* The CS43198's own soft ramp (`PCM_SZC` = soft ramp, `PCM_RAMP_DOWN`) and auto-mute (8192 static samples) are on [DS].

### Bluetooth and gain [AP30 + ?]
Bluetooth is a JieLi transmitter on UART1A ([hardware](https://ap30.ensui.dev/hardware/)). No digital audio path to it was found in the RK
firmware (no second I2S, no audio over UART) [AP30, absence]. Reviewers say BT loudness follows the gain setting
[WEB], and the firmware changes the DAC volume curve while BT
is connected. Both fit **the JieLi chip sampling the analog output** (DAC/amp) with its own ADC [?]. To confirm on
the board (probe) or by measurement.

### USB DAC hand-over (Realtek ALC5686) [AP30 + ?]
Entering "USB audio decoding": USB-DAC flag set, GPIO1_4 = 1, GPIO0_14 = 0 (USB to Realtek), GPIO2_1 = 0 (unmute),
GPIO1_0 (I2S1A CLK pin) switched to GPIO, driven low, then GPIO0_12 = 1 after 0.5 s; the RK USB stack is not started
and the RK sends nothing to the CS43198 [AP30, stock USB DAC entry]. Exit reverses it (GPIO1_4 = 0, GPIO0_14 = 1,
GPIO2_1 = 1, GPIO0_12 = 0, GPIO1_0 = 1) [AP30, stock USB DAC exit]. The ALC5686 has its own DAC and headphone driver
[WEB, product class], so in this mode the analog output may come from the ALC5686 through the switch, not from the
CS43198 [?]. The SDK USB-audio class (UAC1 48 kHz/16-bit → I2S1 → CS43198) is present but never selected on
the AP30; the Echo Mini uses it as its USB DAC [AP30, EM].

## Behaviour

### Playback pipeline (stock) [AP30]
```
 core B (codec module, HIGHRAM)         core A, PendSV (priority 0xe0)                 hardware
 ┌────────────────────────┐ msg 5 "decoded"  ┌───────────────────────────┐
 │ decode 1 block → PCM in│─────────────────►│ GETBUFFER: memcpy-DMA the │
 │ HIGHRAM1 (packed 16/24)│◄──── cmd 4 ──────│ block into ping-pong A/B  │
 │ file data: mailbox file│ "decode next"    │ (2 × 36 KiB, SYSRAM)      │
 │ service (core A reads) │                  │ widen → 24-in-32          │
 └────────────────────────┘                  │ EQ / effects (if enabled) │
                                             │ fade in/out               │
                                             │ << 8 (left-justify)       │──► DMAC1 ch5 ──► I2S1 TX FIFO ──► CS43198
                                             └───────────────────────────┘     one transfer per block;
                                                       ▲                          done IRQ re-arms with the
                                                       └──── PendSV request ──────  next ready block
```
* **Hand-off:** when core B reports a decoded block, the core-A front-end copies it out (DMA, CPU sleeps until done),
  alternates between the two buffers and immediately sends "decode next" to core B. If core B is not ready, it
  reports "pending" and the output keeps the previous block in flight; if the stream has ended, it reports "end"
  [AP30 front-ends, cmd 10]. **Look-ahead = one block.**
* **Block size:** whatever the decoder produces (MP3 1152 frames; FLAC up to its block size; WAV 4096) up to the
  36 KiB buffer = 4608 frames at 32-bit stereo (≈ 104 ms at 44.1 kHz, 24 ms at 192 kHz) [AP30 + format facts].
* **Sample format to I2S:** stereo, 32-bit words, 24 significant bits left-justified; 16-bit sources are shifted up,
  32-bit sources lose their low 8 bits [AP30].
* **EQ / effects** run on core A on the 24-in-32 data: RockEQ 24-bit (presets NOR, BASS, HEAVY, POP, JAZZ, UNIQUE,
  USER (5-band custom), CLASS, ROCK; coefficient tables loaded by sample-rate class, a pre-gain step chosen
  from preset and volume) [AP30]. **V1.7.8 skips EQ when the rate is 192 kHz, the codec is DSD, or the stream
  is ≥ 24-bit** (5.0.0 did not), probably a CPU-budget fix [AP30].
* **CPU clock:** the player enters a frequency module chosen from codec, rate, bit rate and channels; EQ adds modules
  0x17-0x19 [AP30]. (Clock management: `platform.md` / `dualcore.md`.)
* **Sample-rate change:** happens only at track start (the chain is rebuilt anyway): DAC `ASP_SPRATE` over I2C,
  ACODEC PLL reprogrammed only if family/index changed (+5 ms), CRU and `CKR` rewritten while I2S1 is held in reset
  [AP30].
* **DSD:** the DSF / DSDIFF modules convert every DSD rate (64/128/256) to **44.1 kHz PCM** on core B (dsd2pcm-style
  FIR, gain in dB via `pow`) [AP30]. V1.7.8 refuses DSD above ~DSD256 (DSF) [AP30].
* **Error / skip:** if decoding ends before half of the track length, the track counts as an error and is skipped;
  otherwise it is a normal end [AP30].

### What happens at a track boundary (stock V1.7.8) [AP30]
Natural end of track, same or different format; each step with our time estimate:

| # | Step | Est. time | Basis |
|---|---|---|---|
| 0 | Remaining time < ~300 ms → **250 ms fade-out** on core A, then zeroed blocks | (audible dip, ~250 ms) | [AP30] |
| 1 | Core B reports end; PendSV zeroes the block, marks output stopped, posts "track end"; handled in the **main loop** player service, not in the interrupt | 0-20 ms (one main-loop pass, depends on UI work) | [AP30 + ?] |
| 2 | Wait until the in-flight DMA block finishes | ≤ 1 block (26-104 ms at 44.1 k; usually already drained) | [AP30] |
| 3 | I2S TX off; **CRU reset of I2S0** (a stock bug: the wrong port; I2S1 is held in reset later by the start path); effect clock module exit | < 1 ms | [AP30] |
| 4 | Load the player-control code (2.2 KB), codec CLOSE to core B, **stop core B** (mailbox stop + wait, core B into reset, its clock gated; for MP3 the accelerators are gated too), close file handles, PendSV IRQ unregistered | 1-3 ms | [AP30] |
| 5 | Pick the next file by play mode (folder walk / library index / shuffle) | 1-50 ms (directory size, card) | [AP30] → `storage.md` |
| 6 | Load that code again, register PendSV IRQ, **open the file**, codec type from extension + content sniff, extra handles for DSD / MP4 | 2-20 ms | [AP30] → `storage.md` |
| 7 | **Re-read tags** with a second open (not for WMA) | 2-30 ms (ID3/Vorbis size) | [AP30] |
| 8 | **Load the front-end overlay and the core-B module from eMMC** (23-91 KB code + 9-54 KB data), hold-reset-copy-release core B, fixed 5 ms delay, wait for "ready", send the file descriptor | 8-20 ms | [AP30]; eMMC speed [?] → `dualcore.md` |
| 9 | OPEN_DEC: core B parses headers, filling its input buffer (2 × 8-36 KiB) through the mailbox file service; first block | 5-40 ms | [AP30 + ?] |
| 10 | Seek to the start position; CPU frequency selection; DAC rate (3 I2C writes); EQ code load + coefficient reads if EQ on; volume (2 I2C writes) | 2-10 ms | [AP30] |
| 11 | First block copied, widened (its first buffer is cleared), DMA idle check, **I2S1 re-initialised** (pins, CRU, ACODEC PLL if needed +5 ms, CKR, FIFO clear) | 0.5-6 ms | [AP30] |
| 12 | DMA started, **fixed 80 ms wait**, then I2S TX enabled | **80 ms** | [AP30] |
| 13 | UI notified (now-playing screen, cover art decode in the main loop) | runs in parallel; delays step 1 of the next boundary only | [AP30] |

**Total silence ≈ 100-280 ms, typically ~130-180 ms** for local FLAC/MP3 on internal storage, on top of the 250 ms
fade-out of the previous track's tail. The DAC stays powered and keeps its configuration across tracks (no DAC
re-init, no GPIO power cycling) [AP30]. The same path runs for user next/previous (with an additional fade-out of
the current track) [AP30].

### Gapless: audio side
Verdict: **the file system is not what dominates.** The stock gap is dominated by architecture and two deliberate
timing choices: (1) the fixed 80 ms wait before I2S restarts, (2) the full teardown and reload of core B and its
module per track, (3) the 250 ms end-of-track fade (a level dip rather than silence, but it alone makes gapless albums
audibly broken). File selection, open and the duplicate tag read add perhaps 5-80 ms; they become dominant only with
very large directories, slow microSD cards or exFAT fragmentation (to quantify in `storage.md`). Requirements for our
firmware:

1. **I2S never stops between tracks of the same rate.** Output = a DMA ring (LLP, auto-reload) of N periods in SRAM,
   refilled by core A or written by core B directly; underruns are filled with zeros, not by stopping the port.
2. **No fades at track boundaries.** Fade only on user pause / stop / seek / skip, never at a natural end.
3. **Pre-decode the next track.** The player announces the next track to core B before the current one ends (at least
   `T_open + T_first_block + margin` ahead, e.g. 2-5 s). Core B (or core A for the file side, `dualcore.md`) opens it,
   parses headers, and continues writing PCM into the same ring right after the last sample of the current track.
4. **Same-format fast path:** same codec, rate, channels and output bit depth → the decoder instance is reset, the
   module stays loaded, no clock or DAC change. This is the gapless case (albums).
5. **Different codec, same rate:** a module switch is needed. The stock HIGHRAM layout cannot hold two modules (APE
   alone uses ~232 KB of the 256 KB HIGHRAM1). Either keep our decoders small enough for two to coexist, or pre-decode
   ≥ (module load + open) ≈ 50 ms of the next track before the switch, or accept a short gap. Recommended scope (as the
   Echo Mini FOSS project chose): gapless only for same format and rate [EM ETUDE §13.3].
6. **Sample-rate change:** cannot be gapless. Sequence: let the ring drain to the boundary, soft-mute the DAC
   (`PCM_MUTE_A/B` with soft ramp, or volume 0xFF), stop I2S TX, reprogram the ACODEC PLL (≥ 200 µs lock), CRU divider
   and `CKR`, set `ASP_SPRATE` with the ASP powered down (DS order), power the ASP up, restart I2S with a few ms of
   zeros, unmute. Target < 30 ms, click-free. **The DAC sets the floor** [DS1156F2 § 4.1.7, § 5.5.1, § 5.6.1]: the
   serial port (and so `ASP_SPRATE`) may change only after `PDN_HP` and PDN_DONE, and power-up ends with a fixed
   12 ms wait; skipping either risks the "unresponsive state" the DS warns of. Measured: M7b R1 137-146 ms (30 ms
   soft-ramped mute wait, then PDN_DONE ~50 ms later, PLL 5 ms, I2S start 38 ms with a 20 ms FIFO wait, output on
   16 ms) [AP30 device]; M7c R1 saw PDN_DONE at once after a 150 ms mute wait [AP30 device], so the PDN_DONE time
   looks like the mute ramp finishing [inferred]. munix M8b (2026-12-19) mutes immediately (`PCM_SZC` = 00; volume
   and mute may change with the output on, § 4.1.7; the input is already silent at a re-clock), polls PDN_DONE
   every 0.5 ms, waits 1 ms for the FIFO and uses I2C at 400 kHz as stock: ~20-25 ms if PDN_DONE then comes at
   once, ~70 ms if not. The M8b device run measures each phase.
7. **Encoder delay and padding** (core B trims; core A or the parser supplies the counts):
   * MP3: LAME/Xing/Info header (12-bit encoder delay + 12-bit padding; add the decoder's own delay, 529 samples for
     libmad/mpg123-style decoders) or iTunes `iTunSMPB`; without them MP3 cannot be gapless.
   * AAC (M4A): `iTunSMPB` (priming, usually 2112, + padding + valid length) or the `edts`/`elst` edit list.
   * Vorbis: Ogg granule positions (end trim from the last page's granule). Opus: `pre-skip` + end granule.
   * FLAC, WAV, APE, ALAC, WavPack: sample-exact, no padding (FLAC `STREAMINFO` total samples; ALAC in MP4 may still
     carry an edit list).
   * DSF: the header's sample count trims the zero-padded last block; DSDIFF: frame count.
8. **Buffer budget** (stereo, 32-bit slots): 44.1 kHz = 352.8 KB/s, 48 kHz = 384 KB/s, 96 kHz = 768 KB/s, 192 kHz =
   1.536 MB/s. A 128 KiB ring lasts 371 ms at 44.1 kHz, 85 ms at 192 kHz; packing 16-bit sources two per FIFO word
   (16-bit mode with `HWT` = 0) halves that cost. Stock spends 72 KiB (2 × 36 KiB) on core A plus core-B output buffers in HIGHRAM1. A
   ring of 96-128 KiB plus core-B decoding ahead is enough for same-format gapless at ≤ 96 kHz; at 192 kHz the
   pre-decode must finish within the ring time or use the larger HIGHRAM1-based ring (DMAC1 access to HIGHRAM1 is
   claimed by EM, unverified [EM]).
9. **Refill must not depend on the main loop.** Stock already services the output from PendSV; keep the boundary logic
   in that path or in core B, with the UI only told afterwards.

### DAC driver states (proposed, from DS ch. 5 and stock behaviour)
```
OFF ──power/reset──► RESET_WAIT(≥1.5 ms) ──I2C init (xtal start, ASP, filter, volume, gain)──► READY
READY ──ASP up, HP up (pop-free key, 12 ms)──► PLAYING ◄──► MUTED (soft-ramp mute / volume 0xFF)
PLAYING ──rate change: mute, PDN_ASP, ASP_SPRATE, ASP up, unmute──► PLAYING
PLAYING/MUTED ──idle timeout: PDN_HP, wait PDN_DONE, PDN_ASP──► READY ──PDN all, reset──► OFF
gain (OUT_FS) changes only in READY or with PDN_HP = 1 (DS 7.5.1)
```

## Interfaces (proposed, not the stock API)
* **SoC `i2s`**: `open(port, pins, role=master, fmt=i2s, slot_bits=32, data_bits=24)`, `set_rate(fs)` (PLL family +
  dividers; returns the exact achieved fs), `start()`, `stop()`, `underrun_count()`.
* **SoC `audio_ring`**: DMA ring on DMAC1 (channel and request from board data): `alloc(bytes, periods)`,
  `write_ptr()/read_ptr()` (from the DMAC's current source address), period IRQ callback, `fill_zero()`.
* **Board `dac` (CS43198 driver)**: `init()`, `power(on)`, `set_rate(fs)`, `set_volume_db(x)` (0.5 dB),
  `mute(on, soft)`, `set_filter(id)` (5 ids), `set_gain(low|high)`, `suspend()`. Board data: I2C bus/pins/address,
  strap and clock mode, GPIO roles (power, mute, amp, source select).
* **Board `amp`**: `enable(on)`, `mute(on)` (GPIO roles once confirmed).
* **Board `jack`**: event `plug_changed(jack_id, inserted)`; the AP30 can only report "some jack changed" until the
  pins are mapped.
* **Codec module contract (core B)** (protocol details in `dualcore.md`):
  * Inputs: a byte source (read/seek/size on file handles served by core A, ≥ 1 extra handle for MP4 and DSD layouts),
    start position (ms or samples), trim counts (start skip, end keep) for gapless.
  * Outputs: stream info once (rate, channels, bits, length in samples, bit rate), then PCM blocks
    (interleaved stereo, fixed output format agreed per session, ≤ one ring period each), end-of-stream with exact
    sample count; errors as codes.
  * Commands: open, decode-next / run, seek, close, **queue next track** (new), **flush**.
  * Resources: HIGHRAM0 code ≤ 128 KiB, HIGHRAM1 data + input buffers (stock modules use 2 × 8-36 KiB input
    buffering), declared up front so the loader can check fit; accelerators used (Imdct36/SYNTH for MP3, HIFIACC for
    FLAC/ALAC/APE).

### Stock codec modules (for reference and sizing) [AP30]
| Codec id | Format | Code | Data | Input buffer | Highest HIGHRAM1 use | Upstream / licence |
|---|---|---|---|---|---|---|
| 0 | MP1/2/3 | 36.7 KB | 50.8 KB | 2 × 9 KiB | ~139 KB | libmad 0.15.1b, GPL-2+ (+ Imdct36/SYNTH accelerators) |
| 1 | WMA | 90.7 KB | 26.6 KB | 2 × 16 KiB | ~115 KB | Microsoft porting kit (assumed), proprietary, DRM inside |
| 2 | AAC / M4A / MP4 / 3GP | 74.1 KB | 9.4 KB | 2 × 8 KiB | ~141 KB | Helix fixed-point AAC (LC only), RPSL/RCSL |
| 3 | WAV (PCM, MS/IMA-ADPCM) | 36.3 KB | 20.0 KB | ? | ? | Rockchip + libsndfile ADPCM (LGPL-2.1+), Speex NS (BSD) |
| 4 | OGG Vorbis | 62.9 KB | 53.6 KB | 2 × 8 KiB | ~141 KB | Xiph Tremor lowmem, BSD |
| 5 | APE | 22.9 KB | 9.3 KB | 2 × 32 KiB | ~232 KB | FFmpeg v0.6 apedec, LGPL-2.1+ (+ HIFIACC) |
| 6 | FLAC | 23.3 KB | 9.4 KB | 2 × 36 KiB | ~99 KB | FFmpeg n0.8 flacdec, LGPL-2.1+ (+ HIFIACC) |
| 7 | ALAC (in M4A) | 29.1 KB | 9.1 KB | 2 × 32 KiB | ~215 KB | FFmpeg n2.1 alac, LGPL-2.1+ (+ HIFIACC) |
| 8 | DSDIFF (.dff) | 23.3 KB | 8.8 KB | 2 × 27.6 KiB | ~98 KB | SACD-decoder-derived + dsd2pcm [?], LGPL-2.1+ / BSD |
| 9 | DSF | 23.0 KB | 9.0 KB | 2 × 32 KiB | ~98 KB | same [?] |

Codec choice: by extension list `MP1 MP2 MP3 WMA WAV APE FLA AAC M4A OGG MP4 3GP DFF DSF`, MP4 family sniffed for AAC vs
ALAC [AP30]. Front-ends (~1 KB each, on core A) all load at one window; core-B modules at HIGHRAM0 (code) /
HIGHRAM1 (data) [AP30]. Sizes from the stage3 section table; "highest use" = top of the input buffers − 0x01020000.

### FOSS decoder options per format (licence facts [WEB, upstream projects])
| Format | Options | Licence | Notes |
|---|---|---|---|
| MP3 | minimp3; dr_mp3; libmad; Helix MP3 | CC0; public domain / MIT-0; GPL-2+; RPSL | minimp3/dr_mp3 are permissive and small; libmad is fixed-point (good on M3) but GPL; gapless needs a LAME-header parser either way |
| AAC-LC | faad2; fdk-aac; Helix AAC | GPL-2+; Fraunhofer FDK licence (not OSI-free); RPSL | no permissive fixed-point AAC decoder known; faad2 (GPL) is the free option; patents on AAC-LC largely expired [?] |
| FLAC | libFLAC; dr_flac; FFmpeg flacdec | BSD-3; public domain / MIT-0; LGPL-2.1+ | dr_flac single-file, integer-only |
| ALAC | Apple ALAC decoder; FFmpeg alac | Apache-2.0; LGPL-2.1+ | |
| APE | Monkey's Audio SDK; FFmpeg apedec | BSD-3 for recent SDK releases [?]; LGPL-2.1+ | CPU-heavy at high compression; HIFIACC NN filters help |
| WAV / AIFF | dr_wav; own parser | public domain / MIT-0 | trivial |
| Vorbis | Tremor (lowmem); stb_vorbis | BSD-3; public domain / MIT | Tremor is integer-only |
| Opus | libopus (fixed-point build) | BSD-3 | not supported by stock; EchoPod runs it on the same SoC [EM]. **MUNIX writes its own from the RFC's prose instead (D-036): § Opus decoder below** |
| WavPack | libwavpack (tiny decoder) | BSD-3 | not supported by stock |
| DSD | dsd2pcm (Gesemann); or **DoP pass-through** | BSD-style [?]; none needed | CS43198 accepts DoP on the ASP (24-bit frames, DSD64 at 176.4 kHz) [DS 4.8.11], so DSD64/128 could go bit-perfect without conversion if the I2S rate can reach 176.4/352.8 kHz (SoC I2S max 192 kHz → DoP DSD64 only) [TRM 13.1] |
| WMA | FFmpeg wmadec (v1/v2) | LGPL-2.1+ | WMA Pro / Lossless / DRM out of scope |

### Opus decoder (F-007, D-036) [RFC + own tests]
Our own core-B module, written from the prose of RFC 6716 (Opus), RFC 8251 (its updates), RFC 7845 (Opus in Ogg) and
RFC 3533 (Ogg). Whoever writes the decoder does not read the reference code in RFC 6716's appendix A (D-036, amended
2026-12-24). For CELT, the steps the prose leaves open are described in a CELT spec of our own,
[opus_celt.md](opus_celt.md). A separate party that had read the appendix's CELT decoder (nearly all of it, more than
the open steps) wrote that spec (D-036, amended 2026-12-25), and the decoder's writer works from the prose and that
spec only. The appendix's comparison tool (opus_compare) is read by no one: the PCM measure is our own
([M](opus_celt.md#m-the-tests)). Module path `coreb/modules/opus/`.

**How it is proven without the reference code.**
* *Bit exactness of the parsing.* Each record of an official test vector (`testvectorNN.bit`, the SHA-1s in
  RFC 6716 A.4) is a 4-byte big-endian packet length, the encoder's final range coder state (`rng`, 4 bytes
  big-endian), then the packet. RFC 6716 § 6 requires the decoder's final `rng` to equal it. A single wrong symbol,
  table entry, bit allocation or `ec_tell` value changes `rng`, so agreement on all ~20,000 packets proves every
  parsing decision exactly. This proof uses only the bitstreams.
* *The range decoder on its own:* `tools/tests/test_opus_ec_host.py`. A range encoder written in the test from § 5.1's
  prose encodes random frames of every symbol kind. The decoder must give back each symbol and the encoder's final
  `rng`, and match the encoder's `ec_tell` and `ec_tell_frac` after every symbol (§ 5.1.6). The fast binary and table
  methods must agree with the general one. Runs under ASan + UBSan. **Passes (2026-12-24).**
* *The signal:* the decoded PCM is compared with the vectors' `.dec` files (the conformance package's expected
  output) by our own measure. The pass level is § 6.1's: noise at 48 dB SNR. The aim is quality above 90 at 48 kHz.
  The `.dec` files only say whether we pass. They are never used to work out how a step is done: every step comes
  from the prose and has its own unit test.
* *Our own unit tests per step:* the inverse MDCT against a direct O(N²) sum, the PVQ codeword index against
  enumeration of all small cases, the energy and allocation steps against the formulas written out in the test, and
  the post-filter and the de-emphasis against their difference equations.

**Found so far in the prose.**
* § 5.1.1's `rng` update for `fl = 0` is wrong in RFC 6716. Verified erratum 4853 fixes it to `rng - rng/ft * (ft - fh)`,
  as in the decoder.
* A test frame must be sized from the encoder's `ec_tell`, not from the bytes written: § 5.1.5's `end` can have more
  trailing zero bits than its free `b` bits, and the decoder reads those bits. The range decoder test proves both
  points.
* RFC 3533 gives the Ogg CRC's polynomial (0x04c11db7) and nothing else. Settled on pages of a real file: MSB first,
  initial value 0, no final XOR; the five other usual variants fail (`tools/tests/test_ogg_host.py`).
* RFC 7845 § 6 lets a demuxer refuse an audio packet only above 61,440 bytes, but a valid packet without padding needs
  at most 7,664 bytes per stream and the padding comes last. The Ogg reader therefore joins packets across pages up to
  8 KiB and reports the full length of a longer one; the packet parser reads only the bytes at hand and decodes the
  packet when all its frames lie inside them (the "partial processing" § 6 allows), without a 61 KB buffer.

**What CELT's prose leaves open** is in [opus_celt.md](opus_celt.md), a behaviour-only spec: rules, formulas,
the format's data tables and tests, with no code structure or names. It replaces the gap register this section
held until 2026-12-25 (D-036, amended: the CELT layer is written in two parties; see above).

**What the vectors cover** (from their TOC bytes, § 3.1):

| Vector | Packets | Modes | Notes |
|---|---|---|---|
| 01, 07, 11 | 2147, 4186, 553 | CELT only | 01 and 11 use framing codes 1-3 (several frames a packet); 07 mono + stereo |
| 02, 03, 04 | 1185, 998, 1265 | SILK only | mono + stereo, code 0 |
| 05, 06 | 2037, 1876 | hybrid only | |
| 08, 09, 10, 12 | 1247, 1337, 1912, 1332 | mixed | mode switches (§ 4.5): CELT + SILK, CELT + hybrid, SILK + hybrid |

**Order of work.**
1. Range decoder (§ 4.1): **done**, `opus_ec.c`.
2. Packets (§ 3): TOC, framing codes 0-3, padding, the § 3.4 validity rules (`R1`-`R7`): **done**, `opus_packet.c`.
   Tested against a second parser written in the test from the same prose (6,000 random and hand-made packets, the
   § 3.2.5 padding examples), and every packet of the 12 official vectors parses as well formed.
3. Ogg demux (RFC 3533) + `OpusHead` / `OpusTags` (RFC 7845): **done** (the output gain and seeking are in the module: step 6).
   * `ogg.c`: one logical stream, chosen by the magic of its first packet. **Streaming (2026-12-25):** only a page's
     header and one packet are held, and the packets go out as the body is read. Each page's CRC is checked when its
     last byte has been read: a damaged page is counted, and a packet it left open is dropped. So a damaged page's
     packets can reach the decoder; the decoder takes any bytes safely (fuzzed). Other streams' pages, false capture
     patterns and lost sync are passed by scanning for the next capture pattern, never by trusting an unverified
     length. A packet over 8 KiB is cut to 8 KiB with its full length (RFC 7845 § 6's partial processing).
     - Why it streams: the first design buffered a whole page (up to 64 KB) to check its CRC first. The Opus module
       then needed 120.5 KB of data against core B's 48 KB slot.
     - The continuation rules of RFC 7845 § 3 are applied.
     - Tested on written files (packets returned exactly) and on 200 damaged copies (bytes changed, pages lost, junk,
       cut files) against a streaming model reader written in the test.
   * `opus_ogg.c`: the ID header (family 0, and family 1 with one stream), the comment header's place, and per audio
     packet the samples to drop (pre-skip, § 4.2) and to keep (end trimming, § 4.4), with § 4.5's validity rules.
     Tested against a whole-stream model on 250 written files (cropped starts, end trims, invalid streams), and on
     files ffmpeg wrote: the samples kept equal the source's length to the sample (7 s, 1.2345 s, 10 ms, 3.3 s).
   * The output gain and seeking by granule (a bisection over pages, then the pre-roll of RFC 7845 § 4.6, 400 ms
     here) are done in the module: step 6.
     Bisection reads the file at several offsets per seek: module ABI 1.5's `svc->read_at` (in open() and seek()),
     which the player answers from core A. Tags go through `services/library` (Vorbis comments, as FLAC already does).
   * Memory: 9,268 bytes (one packet of 8 KiB, a header, a 794-byte look-ahead). The CRC uses a 64-byte nibble
     table, kept as constants.
4. CELT (§ 4.3) until vectors 01, 07 and 11 match `rng` on every packet and pass the PCM measure. Music Opus is
   almost always CELT, so this step plays most `.opus` files.
   * A first CELT layer (2026-12-25) was written with the reference code in view. It was never committed and has
     been deleted. CELT is now written again in two parties from the prose and [opus_celt.md](opus_celt.md), and is proven on the
     vectors' final range values and the PCM measure ([M](opus_celt.md#m-the-tests), against RFC 8251's vectors).
   * **The CELT layer is done (2026-12-25)**, written by a separate implementer that worked only from the RFC prose
     and [opus_celt.md](opus_celt.md), and did not have the reference code.
     - **Final range:** equal on all 11,058 CELT packets (01, 07, 11 and the CELT packets of 08, 09, 10).
     - **PCM at 48 kHz stereo** against RFC 8251's outputs, whole file / worst 20 ms window:
       01: 97.9 / 69.0 dB; 07: 88.4 / 63.5 dB; 11: 97.3 / 69.4 dB (pass 48 dB). It is within 1 LSB on every
       sample.
     - **Cost:** estimated at about 490 k cycles per 20 ms stereo frame (about 25 MHz of core B). **ap30emu measured
       about 63 MHz** (2026-12-26): 628 ms of decode() per second of 48 kHz stereo at 88 kbit/s, about 37 million
       instructions per second of audio, so the estimate was off by 2.5 times. The IMDCT alone took 25.5 MHz, and
       above about 240 kbit/s the decoder no longer kept up (bug M-019).
     - **The faster signal half (2026-12-26),** written by a second clean implementer: the IMDCT as a 15 x p
       prime-factor FFT with 3-multiply twiddles, PVQ codewords from a V(n,k) table, a two-samples-a-pass comb, SSAT
       outputs. The bitstream half is still bit-exact and the PCM still within 1 LSB (whole-file SNR 97.6 / 88.1 /
       97.0 dB, 0.3 dB lower). ap30emu, core B at 100 MHz:

       | kbit/s | Before | After |
       |---|---|---|
       | 88 | 62.8 % | 33.5 % |
       | 129 | 69.8 % | 37.6 % |
       | 193 | 81.8 % | 41.0 % |
       | 257 | too slow | 44.1 % |
       | 513 | too slow | 48.2 % |
       | VBR tones, 238 | too slow | 61.6 % |

       The IMDCT went from 25.3 to 10.1 MHz, and PVQ at 257 kbit/s from 38.1 to 4.6. M-019 is fixed. Not yet
       measured on the device. Code 48.5 KB of the 56 KB slot, data 39.8 KB.
     - **Not yet:** packet-loss concealment (§ 4.4), redundancy frames, the § 4.5 mode-switch resets, and a check of
       hybrid frames (`start` = 17), which needs SILK.
5. SILK (§ 4.2), then hybrid and mode switches (§ 4.5): vectors 02-06, then 08-12.
6. The module on the device: cost per second of audio on core B (the player's budget), then the browser and the
   player stop leaving `.opus` out.
   * **The module is built (2026-12-25)**: `coreb/modules/opus/opus.c`, written by the CELT implementer. It joins
     opus_ogg and the CELT layer, and `requires` the third-party tables component (D-038).
     - **Output:** 48 kHz, 1-2 channels; pre-skip, end trimming and output gain in fixed point.
     - **SILK and hybrid** are refused cleanly: COREB_DEC_EFORMAT at open() if the first audio packet is one, or at
       the packet mid-stream. The player then marks the track "FORMAT NOT SUPPORTED" and moves on. Low-bitrate and
       speech files are skipped until SILK.
     - **Size:** now 48.5 KB of code (56 KB slot) and 39.8 KB of data (48 KB slot), with seeking and the faster
       signal half; when the module was first built, 38.7 KB and 41.4 KB (Ogg 9.3 KB, CELT state 9.7 KB, scratch
       18 KB, PCM 3.8 KB).
     - **Cost:** 33.5-61.6 % of core B in ap30emu with the faster signal half (above). The EQ runs on Opus with a
       smaller share of core B than for the PCM formats (24 %: four bands at 48 kHz), so the costliest file seen stays
       near 85 %; with five bands chosen, the one with the smallest gain is left out, and pl_status.dsp_off tells the
       UI why.
   * **Tests:** host decodes of Ogg files made from the vector packets are exact in length and within 1 LSB of
     RFC 8251's outputs. Files ffmpeg's libopus wrote decode to the source's length to the sample, at about 45 dB
     against the source at 128 kbit/s. A 24 kbit/s file is refused as hybrid. libFuzzer ran 5 minutes, clean.
   * **ap30emu**, the ap30-player image with the module, a card with
     Opus 128k / Opus 24k (hybrid) / Opus low-delay / WAV 44.1 kHz:
     - the two CELT files play at 48 kHz, gaplessly, 14 s of the right tones;
     - the hybrid file between them is skipped;
     - the output re-clocks to 44.1 kHz for the WAV, and back for the next Opus file.
   * **Length and seeking (2026-12-25, not yet on the device).** Both use `svc->read_at` with a fixed number of reads, so
     no stream, however damaged, holds the player longer: at most 12 in open(), 32 in a seek.
     - **The length** comes from the first audio page (the initial granule position, RFC 7845 § 4.5) and the last page
       (§ 4.4). It is exact, also for a cropped stream that starts above granule 0. With a second stream chained after
       the first it is unknown (0), because the search from the end gives up within its reads.
     - **A seek** bisects over pages, weighted by the granule positions, for the latest page at least 400 ms before
       the target. The input restarts there. Whole packets up to 400 ms before the target are passed without decoding;
       the rest is decoded from the reset state, and its samples before the target are dropped. Each probe scans at most
       4 windows of 8.3 KB, so pages of other streams or junk cost a few reads, not the budget. A pre-roll that begins
       within a second of the start, a failed read, or a spent budget restarts from the first audio page instead
       (from the first byte when the comment header does not finish its page). The seek always lands on the frame asked
       for.
     - **The pre-roll is 400 ms**, not § 4.6's minimum of 80 ms, because of what we measured. Started 80 ms early, our
       decoder still differs from a decode of the whole stream by 20-37 dB over the first 300 ms, while the coarse
       energies converge. A pause and resume reopens the track and seeks, so this would be heard there. The worst
       first 20 ms after the target, over 30 random targets (libopus file / CELT vectors):

       | Pre-roll | libopus file | CELT vectors |
       |---|---|---|
       | 80 ms | 25.4 dB | 19.8 dB |
       | 200 ms | 61.3 dB | 35.0 dB |
       | 400 ms | 85.7 dB | 94.5 dB |
       | 600 ms | 93.6 dB | bit for bit |

       The cost is the decoding at a seek: in ap30emu 139-149 ms of core B at 100 MHz for an 88 kbit/s file with the
       faster signal half (253-272 ms before it). seek() itself takes 3-63 ms, mostly waiting for read_at. Before the
       faster decoder a resume gave sound 379-476 ms after the key, against 212-215 ms for WAV and FLAC. A target in the first 400 ms is decoded from
       the start, bit for bit (§ 4.6).
     - **In ap30emu** (the ap30-player image with seeking and the M-018 fix; 240 s files with 1 s, 3 s and 20 ms
       pages):
       - every seek starts on the exact frame, and its first 20 ms are 85.6 dB or better against a straight play;
       - read_at per seek: 3, 5-10, 10-23;
       - the length shows 4:00;
       - 30 of 30 pauses resume within 0.3 ms;
       - no underrun, no fault.
     - **Size of the seeking:** code 41.5 KB (+2.8), data 41.5 KB (+0.1), before the faster signal half.
     - **Host tests** (tests/host/test_opus_seek.c counts the reads), under ASan and UBSan:
       - files made from the vector packets, and a 60 s libopus file;
       - cropped, interleaved and chained streams;
       - every read_at failing;
       - a comment header sharing its page;
       - 40 damaged and crafted streams: random, falling or missing granules, lost pages, junk, floods of fake
         headers with the stream's serial, cuts.

       Every seek lands exactly and plays to the exact end, at 87.8 dB or better over its first 20 ms. Reads per
       seek at most: 18 on the vector streams, 5 on the 60 s libopus file (the tests); and on 240 s libopus files,
       57 seeks each: 9 with 1 s pages, 24 with 3 s pages, 1 with 20 ms pages (worst 90.4 dB over the first 200 ms).
       Damaged streams stay within the budgets.
   * **Next:** the device (the decoder's cost, the pre-roll's time, the EQ's share for Opus), then SILK and hybrid
     (§ 4.2, § 4.5).

**Built for the RKNanoD (D-030).**
* Cortex-M3: 32 × 32 → 64-bit multiply (`SMULL` / `SMLAL`), a hardware divide (`UDIV`, 2-12 cycles), no DSP or SIMD
  extension, no FPU. Fixed point throughout. Q formats are chosen per step so the 48 dB floor is far below the
  rounding noise, and are proven in the unit tests.
* Division: one `UDIV` per general symbol, none for binary or table symbols (shown in `opus_ec.c`: the search compares
  `val` with `rng/ft * icdf[k]`).
* Output is always 48 kHz (CELT's native rate), which the DAC takes as is: no resampling for CELT. SILK at 8-16 kHz
  needs upsampling to 48 kHz. RFC 6716 leaves the resampler to the implementation (§ 4.2.9), so MUNIX picks one for
  its cost and quality. Its delay must stay within the normative limit of Table 54, or the CELT output is delayed by
  the excess.
* The MDCT sizes are 120-960 coefficients, so the FFT is mixed radix (2, 3, 5). Twiddle and window tables are
  generated at build time (D-030) and stay in HIGHRAM.
* Loss concealment matters less for files than for calls: a corrupt packet in a file gets the simplest concealment
  the prose allows, measured, and is reported as an error count.

## Constraints
* **Memory:** 1 MB SRAM total. Stock core A uses 72 KiB for ping-pong output; core-B modules use up to ~232 KB of the
  256 KB HIGHRAM1 [AP30]. Rings and two-module residency must be planned against `platform.md`'s map.
* **Latency:** output refill runs at PendSV level; the DMA re-arm happens in the DMAC1 IRQ. With one transfer per
  block, a PendSV that misses the block end leaves the I2S FIFO (32 words = 16 frames, 0.36 ms at 44.1 kHz) to
  underrun. A self-looping ring removes that hazard [TRM 13.1, 8.1].
* **I2C1C pins = UART0A / JTAG1:** no UART0 console or JTAG1 debugging while the DAC is in use [AP30].
* **Clocks:** ACODEC PLL VCO only reliable at ~184-369 MHz [EM measurements]; rates 11.025 / 22.05 / 64 / 128 kHz and
  176.4 kHz need non-stock settings; rates < 32 kHz are outside the CS43198's documented ASP rates [DS 7.1.7].
* **Core interaction:** core B decodes; core A serves file reads for core B over the mailbox (`dualcore.md`) and owns
  I2S, DMA, DAC, EQ. EQ cost on core A grows with rate and bit depth (the reason for the V1.7.8 gate).
* **Power:** the DAC stays powered while the player task is alive (also when paused); stock powers it down only when
  the music task exits [AP30]. The Echo Mini FOSS firmware powers the DAC's HP stage and port down after 10 s of pause
  [EM ETUDE].
* **Pop:** follow the DS pop-free power-up (key 0x99 + 0x080032 = 0x20, ≥ 12 ms) and power-down (`PDN_HP`, wait
  `PDN_DONE`, then ports); mute GPIO before any clock stop.

## Echo Mini differences [EM]
* **DAC:** two **CS43131** in dual mono on **I2C0** (GPIO2_10/11), 8-bit addresses 0x60 ("Left") and 0x66 ("Right"); the
  write routine sends every register to both and forces `ASP_CHx_SZ_EN` 7 (left chip) / 0x0F (right chip); balance is
  done on each chip's PCM volume [EM ETUDE §3.5]. The AP30 kept the routine but has one CS43198 on I2C1C at 0x66, so
  the forced 7 / 0x0F now simply enable both channels of the single chip [AP30 vs EM].
* EM pulses GPIO2_1 low for 1 ms as the DACs' reset; the AP30 uses GPIO2_1 as a mute line and keeps only the waits
  [EM ETUDE §3.5 vs AP30]. EM init writes a 4-group undocumented `0x18xxxx` block (mono-mode calibration in the DS)
  and Class H = 0x1F; the AP30 writes a single `0x180000` = 0x45 and Class H = 0x1E [EM vs AP30].
* Same I2S1 setup (32-bit slots, 64 fs, `CKR` 0x33f3f at 44.1/48 k) and **identical ACODEC PLL tables** [EM vs AP30].
* **26 Echo Mini releases: no gapless strings**, no exFAT, no new codecs; audio-related release notes: power-off pop
  (V1.4.0), "audio clipping at track start" (V1.6.2), DAC DRE parameters (V2.4.0), occasional noise (V2.5.0), USB DAC
  through the RKNanoD's own USB-audio class at 48 kHz (V2.4.0).
* **Gapless on this SoC is proven by the FOSS Echo Mini firmware** (echo-mini-newfw / RECHO): continuous LLP DMA ring
  (48 KiB in PMU-SRAM), next track announced to core B ahead, encoder-delay trimming from LAME headers, drain and
  reclock only on a rate change; tested sample-exact on WAV/FLAC/mixed [EM ETUDE §13, test log].

## Open questions
| # | Question | How to answer |
|---|---|---|
| A1 | Which GPIO drives the CS43198 RESET? Roles of GPIO2_2, GPIO2_14, GPIO1_4, GPIO0_12, GPIO2_1 (DAC mute, amp mute, amp enable, source switch) | board probe with the case open; or toggle one line at a time from a test image while playing a tone, watching output and I2C ACKs |
| A2 | `MCLK_INT` = 22.5792 MHz with a 24.576 MHz crystal: misconfiguration, or is the part really 22.5792? | read back `0x010006` and the crystal: enable CLKOUT (`PDN_CLKOUT` = 0 → MCLK_INT/2 on the CLKOUT pin, DS 5.3) and measure; try `MCLK_INT` = 0 and compare THD/rate behaviour |
| A3 | Is the SoC's I2S1A CLK (MCLK) pin wired to the DAC at all? | continuity / scope on GPIO1_0 vs DAC XTI; the USB DAC path drives it low |
| A4 | How does the CS43198 cope with SCLK/LRCK from an unrelated clock (slave, own crystal)? Any ASRC or slip behaviour? | DS ch. 4 again; long-run test with a sine and an analyser, watch `ASP_EARLY/LATE` interrupt bits (`0x0F0001`) |
| A5 | Which detect pin is which jack, active level, and does the 4.4 mm output have a separate path (second amp channel pair)? | multimeter on plug insert; read both GPIOs from a test image; board trace |
| A6 | RT6863 function and pins (gain? shutdown? balanced?) | find a data sheet (Richtek FAE / distributor); trace pins on the board |
| A7 | Does the JieLi BT chip take audio from the analog output (ADC) or digitally? | probe its pins; play a tone with BT connected and change Gain/Filter: if BT follows the filter (e.g. NOS imaging), it samples the DAC output |
| A8 | Real stock gap per format (and whether the next track starts with silence/fade-in at a natural boundary: the fade flag reset path is unclear) | record the line output at 192 kHz across album tracks (WAV/FLAC/MP3), measure silence length and the tail fade; repeat on internal vs microSD and big vs small folders to split FS vs fixed costs |
| A9 | eMMC read throughput for module loads (step 8) | time the stock module load with SysTick in a test build, or measure in our kernel |
| A10 | Do 11.025 / 22.05 / 64 / 128 / 176.4 kHz play at the right speed on the AP30 (EM measured failures)? | test files with a 1 kHz tone, measure the output frequency |
| A11 | Is 64 kHz additionally mis-clocked by `CKR` (MDIV 2 with a 256 fs MCLK)? | same test; read I2S1 `CKR` while playing |
| A12 | Gain "low" writes a reserved `OUT_FS` code (0x10): what level results? | measure full-scale output at both gains; compare with 0x20 (1.41 V) |
| A13 | Can DMAC1 reach HIGHRAM1 for a large ring? | DMA test transfer from HIGHRAM1 to I2S1 in our kernel |
| A14 | WAV module input-buffer size (helper not found under the usual name) | read the WAV module's runtime init in the stock image |
| A16 | ~~I2S1 TX frame alignment after an underrun~~ **Answered (munix T10, 2026-12-21): alignment is kept** (9 / 9 trials on the left, odd and even gaps), § I2S controller | — |

## Provenance
| Fact | Tag | Source |
|---|---|---|
| I2S register map, field meanings, FIFO 32×32, ≤ 192 kHz | [TRM] | TRM ch. 13.1, 13.4 |
| ACODEC PLL formula, family targets, lock wait | [TRM] | TRM 9.3.1 |
| CRU `MODE_CON.5`, `CLKSEL3/4` fields, clock tree | [TRM] | TRM ch. 3, Fig. 3-2 |
| DMAC1 6 ch, LLP / auto-reload, `BLOCK_TS` 12 bits | [TRM] | TRM 8.1, 8.3 |
| I2S1A pins, master, 32-bit slots, `CKR` per rate, DMACR/XFER use | [AP30] | the stock I2S set-up, clock and DMA start code |
| PLL table values per family/index, skip when unchanged, 5 ms wait | [AP30] | the stock ACODEC PLL set-up and its tables (image data) |
| PLL output-divider code meaning, usable VCO range, failing rates | [EM] | ETUDE §4.1 (device measurements) |
| DMAC1 ch5, request 2 for I2S1 TX; one transfer per block | [AP30] | the stock I2S1 DMA completion handler and PendSV audio service |
| CS43198 at I2C1C 0x66, frame with control byte 0x01, 2-failure cut-off | [AP30] | the stock DAC register access and I2C code |
| CS43198 register meanings, control-byte format, address strap, power sequences | [DS] | DS1156F2 ch. 4.12, 5, 6, 7 |
| Init sequence values, filter / gain / rate / volume mappings, power-down | [AP30] | the stock DAC init, filter, gain, rate, volume and power-down code |
| 73-entry DAC table and CS43198 PLL routine have no callers | [AP30] | absence of callers in the image |
| Filter / gain settings stored in the system configuration; BT-connected flag | [AP30] | the stock configuration and status-bar code |
| 24.576 MHz part next to the DAC; crystal list | [AP30 photo] | board photos ([hardware](https://ap30.ensui.dev/hardware/)) |
| Mute / power / source GPIO sequences in player init, service, exit, USB DAC | [AP30] | the stock player init, service and exit code, board pin set-up, USB DAC entry / exit; roles [?] |
| Headphone detect: two pins combined, 0.5 s debounce, pause on change | [AP30] | the stock jack poll and player service |
| Ping-pong buffers (2 × 36 KiB), GETBUFFER via DMA, one-block look-ahead | [AP30] | the codec front-ends, cmd 10 |
| Widening / left-justify, EQ gate, fades (fs/32 in, fs/4 out near end) | [AP30] | the stock PCM widening code and PendSV audio service; SDK FADE library |
| Track-boundary sequence (stop, core-B stop, overlay loads, re-open, tags, 80 ms wait) | [AP30] | the stock track stop, codec open and track start code; core-B codec start / stop and core-B boot |
| Step time estimates | [?] | our estimates from the code paths, sizes and I2C/DMA arithmetic; to be measured (A8, A9) |
| DSD → 44.1 kHz PCM; DSD limits | [AP30] | the DSF / DSDIFF modules and the stock codec checks |
| Module sizes, input buffer sizes, HIGHRAM use | [AP30] | stage3 section table; the buffer-size query in each core-B module |
| Upstream decoders and licences of stock modules | [AP30] | [firmware](https://ap30.ensui.dev/firmware/) (third-party code) |
| FOSS decoder licences | [WEB] | the projects' licence files (general knowledge, to re-check before choosing) |
| Echo Mini dual CS43131, reset pulse, init differences, gapless design | [EM] | ETUDE §3.5, §13; Echo Mini FOSS and official firmware notes |
| Reviewer claims (5 filters, gain/BT, no gapless, battery SE vs BAL) | [WEB] | reviews and forum posts |
