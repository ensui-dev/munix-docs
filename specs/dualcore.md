# Dual core: core B start/stop, mailbox, shared memory, accelerators, isolation

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft     Sources: RKNanoD TRM V1.0 (ch1.1, ch1.2, ch2.1, ch2.3, ch2.4, ch3.4, ch3.7, ch4 GRF, ch5, ch6, ch7,
ch12, ch26-28); the AP30 documentation (https://ap30.ensui.dev/: hardware, firmware); the V1.7.8 stock image (core-A
code, core-B modules, stage3 section records); echo-mini-newfw (https://github.com/iamcheyan/echo-mini-newfw, MIT)
ETUDE.md §1.1-1.5, §13, §15.2, §16, §18, §21, §24, §66-§73, §113, §116, HIFIACC.md and MP3ACC.md.

Tags: [TRM] RKNanoD TRM V1.0 · [ARM] Arm's public Cortex-M3 / ARMv7-M documentation, which the TRM delegates to
(ch6.4, ch7.3: DDI0337G) · [AP30] V1.7.8 image (core-A code, the core-B modules, section records) · [EM] Echo Mini
study (ETUDE.md, measured on the Echo Mini with its own core A) · [?] guess / to verify. "Core A" = the TRM's
sys-core / core 0 / "MCU core"; "core B" = cal-core / core 1 / "MPU core" (TRM ch1.1 uses both naming pairs).

## Summary
The RKNanoD has two Cortex-M3 cores [TRM ch1.1, ch7.1]. Core A boots from ROM and runs the system. Core B sits in
reset after power-on (reset value of its reset bit = 1) and lives in its own power domain PD_HIGH together with
HIGHRAM0/1, the HIFI accelerator and DMAC2 [TRM ch3.7 SOFTRST3, ch5.2]. Core A powers the domain, copies a program
image into HIGHRAM, and releases core B, which fetches its vector table from HIGHRAM0 aliased at address 0
[TRM fig 2-1]. The two cores talk through a 4-channel mailbox at 0x40110000 (one command word + one data word + one
status bit per channel and direction, IRQs 9-12 on each side) and through shared RAM: every RAM bank is visible to
both cores at the same address. There are no caches, no documented hardware semaphores, no documented global exclusive
monitor, no bus firewall and no per-core peripheral protection: **core B can read and write all memory and every
peripheral, including the CRU that resets core A**. The stock firmware uses core B only as a per-track audio decoder:
one codec module per format (ten modules, linked at 0x01000000), **reloaded from flash and restarted for every
track**, driven by a lock-step request/response protocol in which core B also pulls compressed file data from
core A through the mailbox.

## [SoC] hardware

### Memory as seen by each core [TRM fig 2-1, ch12.1]
| Range | Size | Block | Power domain | Core A | Core B |
|---|---|---|---|---|---|
| `0x00000000` | 16 K / 64 K / 128 K | alias | | boot ROM (remap=0) or PMU-SRAM (remap=1); ch2.1 names the bit `GRF_SOC_CON0[8]`, ch4 documents it as `noc_remap`, bit 8 of `GRF_INTER_CON0` (0xc4) | **HIGHRAM0 alias (128 K)**: core B's reset vector table |
| `0x01000000-0x0101ffff` | 128 K | HIGHRAM0 ("IRAM for core 1") | PD_HIGH | yes | yes |
| `0x01020000-0x0105ffff` | 256 K | HIGHRAM1 ("DRAM for core 1") | PD_HIGH | yes | yes |
| `0x01060000` | 64 K | HIFIACC | PD_HIGH | yes (map) | yes |
| `0x01070000` | 64 K | DMAC2 (2 channels) | PD_HIGH | yes (map) | yes |
| `0x03000000-0x0304ffff` | 320 K | SYSRAM0 ("IRAM for core 0") | PD_LOGIC | yes | yes |
| `0x03050000-0x0308ffff` | 256 K | SYSRAM1 ("DRAM for core 0") | PD_LOGIC | yes | yes |
| `0x03090000-0x0309ffff` | 64 K | PMU-SRAM | PD_PMU (always on) | yes | yes |
| `0x40000000-0x6fffffff` | | APB / AHB peripherals | | yes | yes (one map, no per-core column in fig 2-1) |
| `0xE000E000` | | SCS (NVIC, SysTick, SCB, MPU if present) | | private per core [ARM] | private per core [ARM] |

* The only difference between the two views is what sits at address 0 [TRM fig 2-1]. Everything else is one shared
  map. TRM ch12.1 lists the "core 0 / core 1" RAMs, but this is a naming and power split, not an access restriction:
  the stock firmware has core A write HIGHRAM (module load, file data) and DMA out of it, and core B read a descriptor
  in SYSRAM [AP30, see Behaviour].
* All RAM is below 0x20000000, i.e. in the ARMv7-M **Code** region; there is no RAM in the 0x20000000 SRAM region, so
  **bit-banding is not available for any RAM** [ARM + TRM fig 2-1]. The peripheral bit-band window (0x40000000-0x400FFFFF)
  covers only the 0x400x_xxxx APB blocks (I2S, I2C, SPI, UART0-2, ACODEC, SARADC, TIMER, PWM0), not the mailbox
  (0x40110000), CRU or GRF [ARM + TRM fig 2-1].
* Core B reaches PD_LOGIC through an "AHB2AHB bridge" / async bridge (`hclk_async_brg`, reset `async_brg`) [TRM fig 1-1,
  ch3.7 CLKGATE4 bit 12, SOFTRST3 bit 6]. Accesses across it are slower [EM §16.3].
* **Crossing costs** [measured, munix T10 2026-12-21]: core A reaching HIGHRAM0 / HIGHRAM1 takes 7.8-9.4 cycles per access
  at 48 MHz and 11.7-14.5 at 200 MHz; core B reaching SYSRAM0 takes 8.7-9.4 cycles at 48 MHz and 5.8-7.3 at 100 MHz, its
  own HIGHRAM1 1.25; APB from core B 8.7-12.4 cycles. Full table: platform.md § measured access costs.
* RAM timing: each SRAM runs to ~150 MHz single-cycle; above that, "one more response cycle" must be enabled in
  `GRF_INTER_CON0` (0x50010000 + 0xc4, write-mask in the high half): bit 15 `caldram_resp_cycle` (HIGHRAM1), bit 14
  `caliram_resp_cycle` (HIGHRAM0), bits 13/12 system DRAM/IRAM, bit 6 PMU-SRAM [TRM ch12.3, ch4 GRF_INTER_CON0].

### Core B control: clock, reset, power
| What | Register | Bits | Notes |
|---|---|---|---|
| Core B reset | `CRU_SOFTRST3_CON` 0x401800cc | bit 2 `cal_core_srst_sel`, **reset value 1** | core B is held in reset after power-on [TRM ch3.7]; CRU id 0x32 in the firmware's numbering ([platform.md](platform.md) § CRU) |
| Core A reset | same register | bit 1 `sys_core_srst_sel` | reachable by core B too (see Isolation) [TRM ch3.7] |
| Core B bus clock gate | `CRU_CLKGATE0_CON` 0x40180080 | bit 2 `hclk_cal_core` (1 = disabled) | id 0x02 [TRM ch3.7] |
| Core B clock | `CRU_CLKSEL0_CON` 0x40180014 | bit 15 source (0 PLL, 1 USB PHY 480 MHz), bits 14:12 divider (`clk = src/(n+1)`), bits 10:8 core B SysTick-clock divider (reset 3) | write-mask in bits 31:16 [TRM ch3.7] |
| PD_HIGH power | `PMU_PWRDN_CON` 0x5002000c | bit 1 `pd_high_pwrdwn_en` (1 = power down) | status in `PMU_PWRDN_ST` bit 1; software must request, then poll the status [TRM ch5.4, ch5.6.3]. **Powering PD_HIGH down loses HIGHRAM contents** (HIGHRAM is in PD_HIGH, ch5.2 / ch12.1) |
| PD_HIGH clocks | `CRU_CLKGATE3/4_CON` | hdram0-7 + interface (ids 0x30-0x38), hiram0-3 + interface (0x40-0x43, 0x48), `hclk_high` 0x49, `hclk_high_matrix` 0x4a, `hclk_high_dma` (DMAC2) 0x4b, `hclk_async_brg` 0x4c, HIFIACC gate 0x39 [?] | per-32 KiB bank gating of HIGHRAM [TRM ch3.7, ch12.1] |
| PD_HIGH resets | `CRU_SOFTRST2_CON` bits 0-3, `SOFTRST3` bits 6-7 | high_matrix 0x20, highram1 0x21, highram0 0x22, hifi 0x23, async_brg 0x36, dma2 0x37 | [TRM ch3.7] |
| Mailbox clock / reset | `pclk_mailbox` gate id 0x92, reset id 0x1e (`SOFTRST1` bit 14) | | [TRM ch3.7; EM §18.1] |
| Core B status | `GRF_SOC_STATUS1` 0x500100e4 | bit 0 sleeping (RO), bit 1 sleepdeep, bit 2 **lockup**, bit 3 halted (debug) | core A can poll it to detect a locked-up core B [TRM ch4] |
| Which core am I | `GRF_CPU_ID` 0x500100fc | bit 0: 0 = core 0 (A), 1 = core 1 (B) | lets one binary branch per core [TRM ch4] |

CRU and GRF registers carry a per-bit write-enable mask in bits 31:16 [TRM ch3.7, ch4], so each core can change its own
bits with a single store, without a read-modify-write race against the other core. PMU_PWRDN_CON has no mask: only one
core should own it.

### Mailbox (0x40110000, 64 K window) [TRM ch1.1 feature list, ch2.3; layout AP30 + EM]
The TRM lists the mailbox only as a feature ("four mailbox elements, each element includes one data word, one command
word register and one flag bit that can represent one interrupt; four interrupts to MCU core, four interrupts to MPU
core"); there is **no register chapter** [TRM ch1.1; EM §1.1]. Layout from the stock drivers on both sides
[AP30 mailbox driver on core A and in every core-B module; EM §1.1], which is also the layout of Rockchip's Linux
`rockchip-mailbox` driver:

| Offset | Direction | Register | Meaning |
|---|---|---|---|
| `+0x00` | A→B | A2B_INTEN | bit *ch* = raise core B's IRQ for channel *ch* |
| `+0x04` | A→B | A2B_STATUS | bit *ch* = message pending; write 1 to clear |
| `+0x08 + 8·ch` | A→B | A2B_CMD(ch) | 32-bit command word |
| `+0x0c + 8·ch` | A→B | A2B_DAT(ch) | 32-bit data word |
| `+0x28` | B→A | B2A_INTEN | as above, for core A |
| `+0x2c` | B→A | B2A_STATUS | as above |
| `+0x30 + 8·ch` | B→A | B2A_CMD(ch) | |
| `+0x34 + 8·ch` | B→A | B2A_DAT(ch) | |

* 4 channels per direction, each a single slot (no FIFO). The stock drivers take an "instance" argument with a 0x50
  stride but only instance 0 exists [AP30; EM §1.1].
* Sending = write CMD, then DAT; both stock sides always write in that order. [EM] states that the DAT write is what
  raises the status bit; unverified on the AP30 (Open question 1).
* Receiving: the receiver's handler clears the status bit and reads CMD/DAT; core A sometimes clears first and reads
  afterwards, so CMD/DAT keep their values after the status is cleared [AP30].
* Nothing in the stock code checks whether the previous message on a channel was consumed before overwriting it: the
  protocol relies on strict request/response lock-step [AP30].
* IRQ numbers (both cores use the same numbers for the same channel; the line a core sees is the one for the
  direction *towards* it) [TRM table 2-1; AP30 core A registers vectors 0x19-0x1c for B→A, core-B modules register
  vectors 0x19-0x1c (exceptions 25-28) for A→B]:

| Channel | IRQ | Vector | Core A handler (stock) | Core B handler (stock module) |
|---|---|---|---|---|
| 0 | 9 `mailbox0_int` | 0x19 | system ch0 (ready, hold-ack) | hold handshake |
| 1 | 10 `mailbox1_int` | 0x1a | playback engine: decoder status | decoder control |
| 2 | 11 `mailbox2_int` | 0x1b | playback engine: file service | file replies |
| 3 | 12 `mailbox3_int` | 0x1c | debug print request | debug print done |

### Interrupt lines core B uses [TRM table 2-1; AP30 core-B modules]
All interrupt lines are level-high [TRM ch2.3]. Stock core-B modules register: SysTick (exception 15), mailbox 9-12,
SYNTH IRQ 1 and IMDCT IRQ 7 (MP3 module only), DMAC2 IRQ 40 (FLAC, ALAC, APE modules). **None registers IRQ 34
`hifiacc_int`**: HIFIACC completion is seen through DMAC2 and register polling [AP30]. TRM ch7.1.1 says each NVIC has
"20 external interrupts", which contradicts both table 2-1 (41 lines) and core B using IRQ 40 [TRM vs AP30]; whether
every peripheral line reaches both NVICs is not documented (Open question 4).

### DMA controllers [TRM ch1.1, ch2.4, ch8]
| | DMAC1 | DMAC2 |
|---|---|---|
| Base | `0x60000000` | `0x01070000` |
| Domain | PD_LOGIC | PD_HIGH (gone when core B's domain is off) |
| Channels | 6 | 2 |
| HW requests | 0-14: I2S0/1, SPI0/1, UART0/2, UART1, SDMMC, eMMC, VOP | 0 = hifi rx, 1 = hifi tx |
| IRQ | 6 `dmac_int` | 40 `dma2_int` |
| Stock user | core A only (I2S1 ch5, LCD, PCM copy out of HIGHRAM1; the SD/eMMC driver is PIO only, its DMA helper is never called: [storage.md](storage.md)) | core B only (HIFIACC feed, the SDK HIFI DMA driver) |
| Reach | reads HIGHRAM1 (stock GETBUFFER copy, [AP30]; also [EM §16.1, 0.15]); PMU-SRAM [EM, RECHO ring]; HIGHRAM0 untested | HIGHRAM, HIFIACC; SYSRAM untested |

Both controllers are on the shared map, so either core *can* program either; the hardware has no channel ownership.
Core B's MP3 module has DMA-to/from-IMDCT/SYNTH entry points but they are empty in this build: the MP3 accelerators are
fed by CPU stores [AP30].

### Accelerators on the core-B side
| Block | Base | Domain | IRQ | What it does | Stock driver |
|---|---|---|---|---|---|
| **HIFIACC** | `0x01060000` | PD_HIGH | 34 | Fixed-point engine [TRM ch26.1]: FFT/IFFT orders 64-1024 (in-place, CPU or DMA access); MAC 1-1024 taps, 32×32→64-bit result in a register; FLAC fixed-coefficient FIR (order 1-32); ALAC adaptive FIR (order 1-32); APE NN filters (compression 2000-5000 for version < 3990, 2000-4000 for < 3970), "192 k × 24 bit at 300 MHz"; 32×32-bit transmit/receive FIFOs; DMA bursts 2/4/8/16 | Core B, FLAC / ALAC / APE modules ([SDK] HIFI driver): register block stride 0x3c per instance; +0x00 DMA control, +0x04 interrupt control, +0x10 clear, +0x28 ALAC config (order, quantisation, bps), +0x2c FLAC LPC config (order, quantisation) [AP30 + EM §113]. FFT and MAC are not used by any stock module [AP30, no references]. The TRM has no HIFIACC register list [TRM ch26] |
| IMDCT36 | `0x60010000` | PD_LOGIC [?] (sits with DMAC1 in fig 1-1) | 7 | MP3 IMDCT-36: 18 input words, 36 result words (optional pre-shift by 2), 54-word SRAM window [TRM ch28] | Core B MP3 module; core A enables its clock (gate id 0x7e) and releases its reset (id 0x0e = SOFTRST0 bit 14, TRM; corrected 2026-11-23, was 0x0f) before starting the module, and undoes it after [AP30] |
| SYNTH | `0x60050000` | PD_LOGIC [?] | 1 | MP3 sub-band synthesis: 32-word I/O SRAM0, 1024×20-bit history SRAM1, channel/phase register [TRM ch27] | Core B MP3 module; core A gates id 0x6e / reset id 0x0f (SOFTRST0 bit 15, TRM; corrected 2026-11-23, was 0x0e; stock releases both together) [AP30] |

The TRM's IMDCT/SYNTH memory-map figures show 0x6204_xxxx addresses, which contradict fig 2-1 (0x60010000 /
0x60050000) and the firmware; trust fig 2-1 [TRM ch27-28 vs ch2.1, AP30]. Register offsets used by the stock MP3
module: enable +0x800, ack +0x80c, SYNTH channel/phase +0x804, SYNTH history +0x1000, IMDCT results +0x48 [EM §68/§113,
AP30].

Core B manages HIFIACC and DMAC2 itself: the FLAC/ALAC/APE/DSF modules write the CRU directly (clock gates 0x39 and
0x4b, soft resets 0x23 hifi and 0x37 dma2) [AP30: the core-B CRU gate / reset helpers in the FLAC, ALAC, APE and DSF
modules].

### Accelerator behaviour (for drivers and models)
This subsection describes what the three accelerators do at the register level, as far as it is known. It is
enough to write a driver or a behavioural model. The TRM gives no register list for any of them. The register
use below comes from the stock core-B modules: SYNTH and IMDCT36 from the MP3 module, HIFIACC from the FLAC,
ALAC and APE modules. The [EM] study found the same code in the Echo Mini modules and measured the blocks on its
device. Nothing here has been measured on an AP30 yet. All addresses are
core-B addresses. Core A sees SYNTH / IMDCT36 at `0x62044000` / `0x62042000` [EM §68, TRM ch27-28 figures] and
HIFIACC at the same `0x01060000` [EM §72].

**Bit-exactness.** None of the three blocks is known bit-exact against a formula. The SYNTH and IMDCT36 tables
(20-bit) and the FFT twiddles (about 14 bits) are not public. A model computes the exact maths and rounds, and gets
within 1-2 LSB on SYNTH (below). The FLAC and ALAC filters are integer filters and **are** exact: [EM] verified them
bit for bit on the device (see the order limits below).

#### SYNTH (`0x60050000`, IRQ 1): MP3 polyphase synthesis, final PCM out
| Offset | Access | Meaning |
|---|---|---|
| `+0x000`-`+0x07c` | W then R | SRAM0, 32 words. Write the 32 subband samples of one time slot. After completion it holds 32 PCM samples, one per word, **signed 16-bit in the low half-word** (stock reads the low half-words) [AP30, EM §69] |
| `+0x800` | W | 1 = block on, 0 = off (stock: 1 at decoder start, 0 at stop) [AP30] |
| `+0x804` | W | `channel | (15 - phase) << 1`: bit 0 channel (0 left, 1 right), bits 4:1 the inverted slot phase. Written before each slot [AP30] |
| `+0x80c` | R/W | Reads non-zero once the slot is done; polling it works [EM §69, 8 M slots]. Write `0x11` to acknowledge (stock does this in its DMA-path handler; [EM] after each polled slot) |
| `+0x810` | W | Written 0 at start-up and in the stock IRQ 1 handler, as the interrupt acknowledge [AP30]. Which write drops the IRQ line is not separated: a model should drop it on either write [inferred] |
| `+0x1000`-`+0x1ffc` | R/W | SRAM1, the synthesis history: 1024 entries of 20 bits in 32-bit slots. Software zeroes all 4 KiB at every decoder reset (open, seek, mute after an error) [EM §68, §71] |

Sequence per slot: write `+0x804`, then store the 32 inputs. **The store of the 32nd word (`+0x07c`) starts the
computation; there is no start register** [AP30, EM §68]. Then wait for IRQ 1 or for `+0x80c` ≠ 0, acknowledge, and
read the 32 outputs. Stock flow [AP30]: the stock code starts the first slot of a granule. The IRQ 1
handler writes `+0x810` = 0, copies the 32 output words out, stores them as PCM and starts the next
slot. It runs from the interrupt until the granule's slot count is used up, so the CPU decodes the next granule
meanwhile. Each channel keeps its own phase counter, starting at 0 and advancing by 1 modulo 16 per slot.

Maths: the standard MPEG-1 layer III subband synthesis, with all of it in hardware. The hardware does the matrixing of
the 32 inputs into the 64-value vector, the 1024-deep history shift per channel (the phase selects the position),
the 512-tap window and the sum to 32 output samples. Scale: the input is libmad fixed point **Q28** (1.0 =
2^28), as the stock module writes it unchanged. The output is 16-bit PCM with 1.0 = 32768, i.e. `out =
saturate16(round(y × 2^-13))`, where `y` is the synthesis result in input units [EM §69: a decoder whose samples are
1/16 of Q28 needs `<< 4` to match; EM model `Synth`]. Accuracy against a floating-point reference: 99.99 % of
samples within 1 LSB, 2 LSB at most [EM §69-70]. Mono: stock runs only channel 0 and duplicates each sample to both
outputs [AP30].

**Where the window comes from: hardware.** The 512-tap window and the matrixing coefficients come from the block's own
ROM; software never loads them. TRM ch27 lists a 1024 × 20-bit coefficient ROM. The stock code only does four
things with SYNTH:
* writes the 32 inputs to SRAM0;
* writes `+0x800`, `+0x804`, `+0x80c` and `+0x810`;
* zeroes all of SRAM1 (4 KiB) in its frame-init and frame-mute code;
* reads SRAM0 back.

No other SYNTH address is written by the MP3 module, by the core-B runtime or by core A. Core A only ungates the
block and releases its reset. The MP3 module has no software synthesis: its libmad-style synthesis entry points are only
bookkeeping around the hardware, with no DCT and no window table [AP30, all references to 0x6005xxxx].

**For a model:** use the standard MPEG-1 layer I/II/III synthesis window D[i] (ISO 11172-3 annex B, table 3-B.3).
* **Accepted sources for its values:** the ISO table itself, or a public-domain / CC0 decoder's copy of it, for
  example minimp3 (CC0). The values are a standard's numeric facts.
* **Not accepted:** values copied from GPL decoders such as libmad, or from the vendor module.
* **Precision:** the device's ROM holds them in 20 bits. Rounding D to 20 bits (or computing in double) and the
  output rule above match the device within the stated 1-2 LSB [EM §69-70]; bit-exactness is not known for any
  model.

Latency: a few µs per slot. IRQ 1 goes pending at the end of every slot (165 456 of 165 456 checked) [EM §116]. With
the CPU feeding 32 words and reading 32 back, SYNTH was busy about 7 % of real time on 44.1 kHz stereo [EM §70].

#### IMDCT36 (`0x60010000`, IRQ 7): 36-point inverse MDCT only
| Offset | Access | Meaning |
|---|---|---|
| `+0x000`-`+0x044` | W | 18 input words (one subband's 18 frequency lines). **The store of the 18th word starts the transform** [AP30: one 72-byte copy, no start register] |
| `+0x048`-`+0x0d4` | R | 36 output words (read-only) [TRM ch28; AP30: the IRQ 7 handler copies 0x90 bytes from `+0x48`] |
| `+0x800` | W | Mode. Stock writes 3 at decoder start and 0 at stop. Bit 0 = on; bit 1 = the TRM's "pre-right-shift" output mode [AP30, EM §70] |
| `+0x80c` | W | Interrupt acknowledge: the stock IRQ 7 handler writes 0 before reading the outputs. **No completion status is readable**: it never changes when polled [EM §70, §113] |

Completion is only visible as **IRQ 7**. With the interrupt masked, `NVIC_ISPR0` bit 7 sets at the end of every
transform, 0.4-1.5 µs after the last input store (113 000 transforms checked) [EM §116]. Polling the pending bit and
clearing it through `NVIC_ICPR0` after the acknowledge works.

Maths: `y[i] = Σ_{k=0..17} X[k] · cos(π/72 · (2i + 1 + 18) · (2k + 1))`, i = 0..35: the plain transform without
window. **The window (by block type), overlap-add and odd-subband sign flip stay in software** [AP30, EM §68]. Scale in mode 3: the stock code multiplies the outputs by a window in Q12 with 32-bit
integer multiplies (for example `<< 12` for a window of 1.0). That only fits if mode 3 returns the transform of the
Q28 input **× 2^-12** [inferred from the AP30 layer III windowing code; matches EM §70 ("÷ about 4096") and the EM model].
EM §116 reports "reference × 2^-8" in mode 3, measured with inputs pre-scaled by 16. That is the same thing:
2^-12 × 16 = 2^-8 [inferred]. Mode 1 (no shift) gives larger outputs that seem to saturate, and only 6-9 % of them
are exact [EM §116]. The stock code never uses mode 1. Accuracy in mode 3: 99.99 % within 1 LSB of the scaled exact
transform [EM §116].

Stock flow [AP30]: the stock IMDCT start routine records the destination and copies the 18 inputs in. The IRQ 7
handler writes `+0x80c` = 0, copies the 36 results to the recorded destination and sets a done flag. The layer III
loop waits for that flag before each subband, then windows and overlaps the previous subband while the next
transform runs.

#### Shared for SYNTH and IMDCT36
* **Clocks, resets and IRQ wiring.** Core A ungates and releases both blocks before loading the MP3 module and
  undoes it afterwards (table above). Core B registers the handlers through its RAM vector table: IRQ 1 → exception
  17, IRQ 7 → exception 23 (vector entries 0x11 / 0x17). It clears both pending bits first, then enables them
  [AP30].
* **No DMA.** The DMA-to/from-IMDCT/SYNTH hooks return "not done" and the CPU copies the data [AP30, § DMA
  controllers]. Neither block has a DMAC request line in TRM table 2-2.
* **Stop.** The stock code waits for the outstanding slots (at most 0x400 or 0x5000 polls), then
  writes `+0x80c` = 0, `+0x810` = 0 and both enables 0 [AP30].

#### HIFIACC (`0x01060000`, IRQ 34 unused): LPC filters, FFT, MAC
Register block (one instance in practice: the SDK driver takes an instance number, stride 0x3c, and every stock
caller passes 0) [AP30]:

| Offset | Meaning |
|---|---|
| `+0x00` | DMA control. Stock writes `0x01080108` once per stream; likely the FIFO DMA enables and watermarks (8) of both directions [?] [AP30] |
| `+0x04` | Interrupt control. Stock writes `0x00830083` at stream start. **Bit 15 = enable the "function done" flag**: set before each block, cleared after [AP30] |
| `+0x08` | Status. **Bit 15 = block done**: it only reads 1 while `+0x04` bit 15 is set, and a FFT run with that bit clear leaves it 0 [EM §73]. Bit 0 = the input FIFO has room for 8 more words; bit 16 = 8 output words ready (CPU-driven FIFO mode, found only in an unused stock routine) [EM §113] |
| `+0x0c` | Function and transfer. Bits 31:29 select the function: 0 APE channel X, 1 APE channel Y, 2 FFT, 3 ALAC, 4 MAC, 5 FLAC. Bits 27:15 = block length n in samples (13 bits, ≤ 8191). Bits 1:0 = 3 start. The function is written without the start bits first, then again with `| 3` [AP30, EM §73, §113] |
| `+0x10` | Clear: stock writes 3 once per stream [AP30] |
| `+0x20` | APE filter configuration (below) |
| `+0x24` | FFT configuration: bits 31:29 size (64 → 0 … 1024 → 4); bit 27 = no scaling (0: result ÷ N); bit 20 = real input [EM §73] |
| `+0x28` | ALAC: `bps << 24 | order << 16 | lpc_quant << 8` [AP30, EM §113] |
| `+0x2c` | FLAC: `order << 16 | shift << 8` [AP30] |
| `+0x30` / `+0x34` / `+0x38` | MAC configuration (term count at bit 18) / 64-bit result low / high. No working sequence is known [EM §73] |
| `+0x40` | Input FIFO (write): the DMA destination |
| `+0xa0` | Output FIFO (read): the DMA source |
| `+0x1000` / `+0x2000` | FFT imaginary / real parts, 1024 × 32-bit each, result in place [EM §73] |
| `+0x3000`-`+0x8fff` | Does not hold written values; probably the APE filter state [EM §72] |
| `+0x9000` | ALAC coefficients, 32-bit words [AP30, EM §113] |
| `+0xb000` | FLAC coefficients, 32-bit words, **reversed**: `COEF[k] = qlp[order-1-k]` (TRM ch26.3.3 `H(i) = h(N-1-i)`) [AP30] |

**FLAC filter (function 5).** Input = the `order` warm-up samples followed by the n − order residuals. Output:
`y[i] = x[i]` for i < order; for i ≥ order, `y[i] = x[i] + ((Σ_{k=0..order-1} COEF[k] · y[i-order+k]) >> shift)`, with a
64-bit sum and an arithmetic shift. Exact on the device for orders 3-32, 16 and 24 bit, coefficient precision 5-15
bits [EM §66]. **Orders 1 and 2 give wrong results** (the filter behaves as if it always had three taps). The stock
FLAC module computes those in software [AP30: orders 1-2 → software LPC, ≥ 3 → HIFIACC; EM §66].
Stock sequence per LPC subframe [AP30]:
1. `+0x0c` = `0xa0000000 | n << 15`.
2. `+0x04` |= `0x8000`.
3. `+0x2c` = order and shift.
4. Copy the coefficients to `+0xb000`.
5. `+0x0c` = `0xa0000000 | n << 15 | 3`.
6. Run the DMA transfer (below), in place: output buffer = input buffer.
7. Poll `+0x08` bit 15 with no timeout.
8. `+0x04` &= ~`0x8000`.

Each output sample follows its input sample through the FIFO, which is why in place works. Stock limits the FLAC
block size to 4608 [AP30]. Longer blocks need passes, each pass taking the last `order` outputs as
its warm-up [EM].

**ALAC filter (function 3).** The hardware runs ALAC's whole adaptive predictor, coefficient updates included [EM
§113; exact on the device, §116]. The input is the first `order + 1` *decoded* samples, then the residuals. Software
computes the first ones: sample 0 = residual 0, then each = sign-extend to `bps` bits of (previous + residual). The
coefficients go to `+0x9000` in the decoder's array order, i.e. reversed from the bit-stream order. For each later
sample i, with base `d = y[i-order-1]`:
* prediction `p = (Σ_{j=0..order-1} c[j] · (y[i-order+j] - d) + 2^(lpc_quant-1)) >> lpc_quant`;
* output `y[i] = sign_extend_bps(p + d + e[i])`, where `e[i]` is the residual;
* then, if `e[i] ≠ 0`, update the coefficients in order j = 0, 1, … while the remaining error keeps the sign of the
  original `e[i]`: `s = sign(d - y[i-order+j]) × sign(e[i])`, `c[j] -= s`, and the remaining error
  `-= ((d - y[i-order+j]) × s >> lpc_quant) × (j + 1)`.

Software reads the adapted coefficients from the next frame's header and never reads them back. **Orders 1 and 2 are
wrong** here too [EM §116]. The stock ALAC module uses the hardware only for `lpc_quant` < 12. It does not avoid
orders 1-2, but Apple's encoder only writes orders 4 and 8 [EM §113, §116]. Sequence:
1. `+0x0c` = `0x60000000 | n << 15`.
2. `+0x04` |= `0x8000`.
3. Write `+0x28`.
4. Write the coefficients.
5. `| 3` start.
6. The same DMA transfer as for FLAC.
7. Wait for `+0x08` bit 15.
8. Clear `+0x04` bit 15.

**APE NN filters (functions 0 / 1).** One channel per run (X or Y); prediction and entropy decoding stay in software;
used when the compression level is above 1000 [AP30, EM §113]. `+0x20` = bit 31 if the file version is ≥ 3980,
plus a per-level word: 2000 `0x040b0000`, 3000 `0x100b0000`, 4000 `0x280ad000`, 5000 `0x440bdf00` [AP30]. The low fields look like the Monkey's Audio filter shifts (nibbles at bits 19:16, 15:12 and
11:8) and the high bits like the filter orders (bit 26 = 16 taps, 27 = 32, 28 = 64, 29 = 256, 30 = 1024). Level 5000
lacks bit 29 although its decoder has a 256-tap stage [?].
* Stream start: `+0x0c` = `0x1000 << 15`; `+0x20` = config; `+0x20` |= `0x200000` (probably clears the filter
  memories [?]); `+0x10` = 3; `+0x00` = `0x01080108`; `+0x04` = `0x830083`; `+0x0c` |= 3.
* Each block: `+0x0c` = `n << 15` (X) or `0x20000000 | n << 15` (Y); `+0x20` = config; `| 3`; then the in-place DMA
  transfer.

**MUNIX (2026-12-20):** the FLAC filter is implemented from this section as an executive service (passes of
≤ 4088 samples for DMAC2's block limit, polled, a 30 ms limit; HIFIACC and DMAC2 released by core A only for a mode
that uses them). ap30emu: bit-identical to the CPU path; the device run (munix M12a, verify mode) checks exactness
[EMU; device pending].

**Not on the device yet** [EM]: a model can implement the Monkey's Audio NN filter semantics per level and channel,
but it is unverified.

**FFT (function 2), unused by stock** [AP30: no references; EM §73 measured]:
1. `+0x24` = size and options.
2. `+0x0c` = `0x40000000`, then `0x40000003`.
3. **Write `+0x0c` = 0 before reading the result.** While the function field still says FFT, every data-memory read
   returns the same value.

Inputs go in bit-reversed order and the output comes out in natural order. It computes the forward DFT, divided by N
unless bit 27 is set. There is no inverse mode. Done well under 1 ms.

**DMA transfer (DMAC2, IRQ 40)** [AP30: the FLAC module's HIFI DMA code and its channel table; the values match
EM §1.5]:
* **Order.** The input channel is programmed first, then the output channel, and each is enabled as it is
  programmed. Software then waits for the output channel's transfer-complete interrupt (DMAC2 IRQ 40; its handler
  runs a per-channel callback that sets a flag).
* **Input channel.** Memory → `+0x40`. CTL low `0x02109125`: interrupt on; 32-bit words both sides; source
  increments, destination fixed; bursts of 8; memory-to-peripheral, flow control by the DMAC. CFG `0x800` /
  CFG_H `0x807`: destination hardware request **1** ("hifi tx").
* **Output channel.** `+0xa0` → memory. CTL low `0x00a09425`: source fixed, destination increments; bursts of 8;
  peripheral-to-memory. CFG `0x400` / CFG_H `0x007`: source hardware request **0** ("hifi rx").
* **Chaining.** Blocks longer than 0xff8 words are split into linked-list items of 0xff8 words, 0x18 bytes each
  (`SAR, DAR, LLP, CTL low | 0x18000000, CTL high = count`). The channel's own registers get item 0's CTL and LLP. A
  single block goes directly in the channel registers with LLP = 0 [AP30].
  [EM] pitfalls: an unchained block must not rely on an LLI; a chain starts from the item LLP points to.
* **Addresses.** The stock FLAC module passes buffer addresses in the shared-map form `0x0103xxxx` (for example
  its stream buffer and the sample buffers derived from it), not core B's low alias at 0
  [AP30]. DMAC2 therefore works with the 0x01000000 HIGHRAM
  addresses. Whether it also decodes core B's alias at 0 is not known [?]: a model should accept the
  0x0100xxxx-0x0105xxxx form.
* **Channel numbers.** Input on channel 1 and output on channel 0 [EM §1.5]. Stock keeps them in variables set when
  the channels are registered [AP30].
* **Sizes.** A third table entry (CTL `0x00812025`, CFG `0xc00`) is the memory-to-memory copy used by
  the HIFI driver's memory-to-accelerator path [AP30].

**Latency.** HIFIACC runs at core B's clock and does about one multiply-accumulate per cycle. A FLAC block of 8191
samples at order 32 takes about 5 ms at 50 MHz and 1.3 ms at 200 MHz. [EM §67] raised its timeout from 5 ms to 30 ms
after timeouts at low clocks. A model can complete instantly. If it wants timing, the end should be roughly
n × order core-B cycles after the input DMA finishes [inferred].

**Clock and reset.** Before each stream, core B ungates CRU id 0x39 (HIFIACC) and 0x4b (DMAC2). It pulses resets
0x23 (HIFIACC = SOFTRST2 bit 3) and 0x37 (DMAC2) for 1 ms, then registers and enables IRQ 40
[AP30]. Note: [EM] names the HIFIACC clock gate differently (G7_15). The AP30 code uses 0x39.

### What the TRM does **not** provide (checked)
* No cache on either core (Cortex-M3 has none; the TRM mentions none) [TRM ch7, ARM]. Memory is coherent between the
  cores; only each core's write buffer needs a barrier.
* No hardware semaphore / spinlock block, no "inter-processor lock" register (nothing in ch2.1's map, ch4 GRF or ch5
  PMU) [TRM].
* No global exclusive monitor documented [TRM ch7 only references DDI0337G]. The Cortex-M3 has a local monitor and
  bus-side exclusive signalling that needs a system monitor to make STREX fail on another master's write [ARM]. Without
  one, LDREX/STREX is atomic only against the same core's interrupts, not against the other core (Open question 2).
* No MPU listed: the CPU feature list (TRM ch1.1, ch7.1.1) does not mention the optional Cortex-M3 MPU. Presence must
  be probed (`MPU_TYPE` 0xE000ED90, DREGION field) on each core; see [platform.md](platform.md) for the MPU verdict
  (Open question 3).
* No bus firewall, TrustZone, address filter or per-master protection [TRM ch2.1, ch4, ch5].

## [board: AP30]
* Nothing board-specific in the mailbox, the core-B control or the accelerators: all of the above is [SoC].
* Debug: core B's SWD (JTAG1, `GPIO2_12/13`, `GRF_GPIO2B_IOMUX[11:8]`) shares pins with the CS43198's I2C1C bus, so
  core B cannot be debugged while the DAC is in use [TRM ch6.5 table 6-2; AP30].
* Core-B text output: core B's print requests (mailbox ch3) are forwarded by core A to UART0, which V1.7.8 never
  initialises; core-B fault dumps go to UART1, which on the AP30 is the Bluetooth module link [AP30].
* Core-B clock levels per codec are selected by core A after the codec opened (clock-requirement ids 5-0x16, by codec,
  sample rate, bitrate, channels) [AP30]; values: [platform.md](platform.md) (clock tree) and [audio.md](audio.md).

## Behaviour

### 1. Bringing core B up (required order) [TRM + AP30 + EM]
1. **Power PD_HIGH**: clear `pd_high_pwrdwn_en`, wait for `PMU_PWRDN_ST` bit 1 = 0 [TRM ch5.6.3; the stock code does
   not poll, AP30]. Nothing in HIGHRAM, HIFIACC or DMAC2 is accessible before this [EM §1.4]. The stock code gets
   away without polling: its first mailbox write comes about 38 µs (core-A time) after the power request [inferred
   from emulation of V1.7.8, 2026-11-25], far past the 5 µs power-up measured on the device (munix M3), so
   there is no race. Our driver polls anyway.
2. **Clocks on**: `pclk_mailbox`, async bridge, all HIGHRAM bank gates, `hclk_high`, high matrix, `hclk_cal_core`
   [AP30 stock core-B power-up code]. Stock order: 0x92, 0x4c, 0x30-0x38, 0x40-0x43, 0x48-0x4a, 0x4c again,
   `hclk_cal_core` (0x02) last; each gate write is followed by a short delay loop, each reset write by 5 µs [AP30]. **`hclk_cal_core` must be on before core A touches HIGHRAM or uses the
   mailbox:** with it gated (and core B in reset), core A's first store to 0x01000000 never completed and no mailbox
   write raised a status bit [AP30 device, munix M3 runs 2026-11-25]. Stock leaves it on from power-up until
   PD_HIGH goes down and holds core B by `cal_core` reset only, also during the module copy [AP30].
3. **Release the infrastructure resets, keep core B in reset**: mailbox, async bridge, high matrix, HIGHRAM1, HIGHRAM0
   released; `cal_core` stays asserted [AP30]. Also reset HIFIACC and DMAC2 when restarting after a previous session:
   [EM §18.1] found that a re-start without resetting the mailbox, DMAC2 and HIFIACC left stale state (IRQ enables,
   DMA) and hung the second run.
4. **Mailbox to a known state**: clear B2A status, enable the B2A channel IRQs core A wants, register and enable the
   NVIC lines [AP30]. Stock order: ch0 (status 1, INTEN |= 1, IRQ 9), ch3 (8, IRQ 12), then ch1 and ch2 when the player
   starts. Core A never writes `A2B_INTEN` [AP30]. **The mailbox needs PD_HIGH powered:** core A's first mailbox access
   with PD_HIGH off hung the bus so badly that the watchdog did not reset the player either [AP30 device, munix M3
   2026-11-25].
5. **Clock speed and RAM timing**: choose core B's divider in `CRU_CLKSEL0`; if core B's clock is ≥ 300 MHz the stock
   firmware sets `GRF_INTER_CON0` bits 15:14 (HIGHRAM multi-cycle) [AP30 stock clock-change code]. [EM §18.2] saw random
   imprecise bus faults when core A wrote HIGHRAM1 with core B at 200 MHz and single-cycle HIGHRAM; with core B at
   100 MHz and multi-cycle enabled the faults stopped. Treat multi-cycle as required above ~150 MHz [TRM ch12.3].
   **Design note (munix design review C4, 2026-12-20):** 100 MHz is the stock firmware's level, not a limit. With the
   200 MHz system PLL the steps are PLL / 1 = 200 MHz (with the response cycle) and PLL / 2 = 100 MHz. ap30emu, which
   models the response cycle: about 1.3× core B's capacity at 200 MHz (MP3 320 kbit/s 37 % → 28 %); the device run
   (munix M12a, Up held at start) decides [EMU; device pending].
6. **Load the image** (core B still in reset): code at 0x01000000 (seen by core B at 0), initialised data at
   0x01020000. Word 0 = initial SP, word 1 = reset handler; the stock modules use SP = 0x01022000 and a reset address
   in the low alias (a Thumb address below 0x00020000) [AP30 stage3 section records of the codec modules]. The stock image keeps the first 0x90 bytes of its
   data section zero: that is where the parameter block goes (step 7).
7. **Parameter block**: core A writes a 0x90-byte clock-information block at 0x01020000. The stock modules read only
   +0x20 (core-B SysTick clock, Hz) and +0x24 (core-B bus clock, Hz) for their delay loops and SysTick period
   [EM §1.4; AP30 copies the whole block]. The stock firmware never refreshes it after a clock change, so core B's
   delays are wrong after any later frequency change [AP30 + EM §1.4].
8. **Settle, then release**: the stock firmware waits 5 ms after the load, clears its "ready" flag, then releases
   `cal_core` [AP30]. Its start path is: `hclk_cal_core` on again, `cal_core` reset asserted, module copy into HIGHRAM,
   5 ms, parameter block (0x90 bytes at 0x01020000), ready flag cleared, `cal_core` released [AP30 stock core-B
   start code]. RECHO waits 5 µs and clears both mailbox status registers before release [EM §1.4].
9. **Ready handshake**: core B's runtime clears its BSS, sets its RAM vector table (VTOR = 0x01022000), enables its
   mailbox IRQs, then sends B→A ch0 command 1 "ready". Core A waits for it (stock: 200 000 polls of ≥ 1 µs, so
   ≥ 0.2 s; [EM §1.4] reads this as 200 000 × 1 ms, the AP30 code uses a 1 µs delay) [AP30].

### 2. Stopping core B [AP30]
* **Per track**: core A asks the runtime to shut its hardware down (A→B ch2 command 0x74, data 1; core B de-inits its
  accelerator IRQs/DMA and answers B→A ch2 0x75), then asserts `cal_core` reset and gates `hclk_cal_core`. For the MP3
  module core A also re-asserts the IMDCT/SYNTH resets and gates their clocks. PD_HIGH stays powered, HIGHRAM keeps its
  contents (but is overwritten by the next load).
* **When the player service ends**: resets for high matrix, HIGHRAM0/1, core B and the mailbox
  asserted; all PD_HIGH clocks, `hclk_cal_core` and `pclk_mailbox` gated; PD_HIGH powered down; mailbox ch0/ch3 IRQs
  disabled and unregistered. Core B therefore runs only while the music player (or BT Music) service exists
  [AP30].

### 3. Stock lifecycle and costs [AP30]
* PD_HIGH on: when the player service starts. Core B started: at **every track start** (the playback engine's track
  start → the codec start → load + release). Core B stopped: at **every track stop**, including the automatic advance
  at the end of a track and a skip by the listener (the track-stop routine; the end-of-track path re-opens the next file
  from inside the stop routine). PD_HIGH off: when the player service ends.
* Module per codec (code / data bytes copied from flash for each start) [AP30 stage3 section records]:

| Codec id | Format | Code | Data | Total load |
|---|---|---|---|---|
| 0 | MP3 | 0x8f68 | 0xc648 | 85 KiB |
| 1 | WMA | 0x1626c | 0x67c0 | 115 KiB |
| 2 | AAC (MP4) | 0x12184 | 0x24dc | 82 KiB |
| 3 | WAV | 0x8dd0 | 0x4e30 | 55 KiB |
| 4 | OGG Vorbis | 0xf5d8 | 0xd184 | 114 KiB |
| 6 | FLAC | 0x5af4 | 0x24b8 | 32 KiB |
| 7 | ALAC (MP4) | 0x7180 | 0x23a4 | 37 KiB |
| 5 | APE | 0x5978 | 0x2464 | 31 KiB |
| 8 | DSDIFF | 0x5ad8 | 0x2290 | 31 KiB |
| 9 | DSF | 0x59d8 | 0x2308 | 31 KiB |

  BSS is not loaded; each module's runtime zero-fills it at start (MP3: 0x1d0e8 bytes from 0x0102c648) [AP30].
  Highest RAM used per module (Echo Mini builds of the same modules): up to ~0x0105f2bc, i.e. close to all of HIGHRAM1
  for WAV, mostly because of the runtime's 88 KiB (0x15c00) compressed-file buffer and two PCM buffers [EM §15.2; AP30
  file-buffer size 0x15c00 in the MP3 module].
* Time per start: load of 31-115 KiB from eMMC (2-4 ms at the ~17 MB/s [EM §21] measured with their own driver; the
  stock module loader's speed is unmeasured) + fixed 5 ms + BSS clear + ready + descriptor handshake + OPEN (header
  parse; [EM §18.2/§21]: ~5 ms WAV/FLAC, ~20-100 ms MP3 depending on file scanning, ~65 ms Vorbis setup).

### 4. The stock protocol (message specification) [AP30 both sides; EM §1.2 agrees where it covers it]
Notation: `A→B chN cmd [data]`. Every message is one command word + one data word. Pointers in data words are
absolute addresses valid for both cores (core A's buffers in SYSRAM, core B's in HIGHRAM1).

#### Channel 0: system (both directions)
| Dir | Cmd | Data | Meaning |
|---|---|---|---|
| B→A | 1 | 0 | READY: runtime initialised (once per core-B start) |
| A→B | 2 | 0 | HOLD: core A is about to change clocks |
| B→A | 3 | 0 | HOLD_ACK: core B is parked inside its ch0 handler |
| A→B | 4 | 0 | HOLD_EXIT: clocks changed, continue |

Hold handshake: sent only while core B is running. Core A waits ≥ 50 ms (50 000 polls) for HOLD_ACK, then suspends its
DMAC1 channels 0-4, reprograms the PLL/dividers, sends HOLD_EXIT, resumes the DMA channels. Core B spins in its handler
polling A2B_CMD(0) for 4 at most 1000 × 5 µs = 5 ms, then gives up, sets a "FreqChange timeout" flag (logged later)
and continues, possibly while the clock is still changing [AP30 stock clock-change code / core-B ch0 handler].
Note that the "core B is busy" signal is the A2B_CMD register itself being re-read by polling, not a new interrupt.

#### Channel 1: decoder control
A→B (core A's codec front-ends):
| Cmd | Data | Meaning | Reply (B→A ch1) | Core-A wait |
|---|---|---|---|---|
| 1 | 0 | OPEN: parse the stream described by the last ch2 descriptor | 3 opened (data = &info) or 2 failed | ≥ 20 s (2·10⁷ polls) |
| 4 | 0 | DECODE the next block | 5 decoded (data = &info) or 6 end-of-stream / decode error | none (asynchronous) |
| 0xb | position, ms | SEEK | 0xc (data 0 = ok, 1 = failed) | ≥ 0.2 s |
| 0xd | 0 | CLOSE decoder | 0xe | ≥ 3 s |
| 7 | | re-initialise the runtime's file buffer, no reply | | not sent by the stock core A |
| 9, 0xcb, 0xcd | | accepted by the runtime, no action in the stock modules | | not sent |

B→A extra messages on ch1:
| Cmd | Data | Meaning | Core-A answer |
|---|---|---|---|
| 8, 10 | &info | full info copies, answers to 7 / 9 in some module builds [?] | flags only |
| 0xf | &{u32 pos, u32 aux, u32 handle} | set handle's file position (and a second per-file field) in core A's file table | A→B **ch2** 0x10, data 0 |
| 0x11 | handle | read back handle's position fields into the block given by the last 0xf | A→B **ch2** 0x12, data = that block |

0xf / 0x11 look like a save/restore of file positions for fast seeking (FLAC seek helpers live next to them) [?]. Their
replies travel on channel 2, so channel 2 carries traffic from two protocol layers [AP30].

OPEN failure causes in V1.7.8 modules: more than 2 channels (not checked by WAV/ALAC/APE), APE above 96 kHz, DSF
above ~DSD512 (0x1588b1f; DSDIFF unchecked), and any library open error [AP30].

**Info struct** (in core-B RAM; core A copies it into its own RAM in its ch1 handler on 3 / 5 / 8 / 10) [AP30; EM §1.2]:
| Off | Field | Notes |
|---|---|---|
| +0x00 | current time, ms | |
| +0x04 | total length, ms | |
| +0x08 | bitrate | |
| +0x0c | bits per sample | |
| +0x10 | sample rate, Hz | |
| +0x14 | channels | |
| +0x18 | (unused) | |
| +0x1c | PCM pointer (core-B address) | source of the GETBUFFER copy |
| +0x20 | PCM frames in that buffer | |
| +0x24 | buffer-ready flag | set to 1 by core A on 3 / 5 / 6 |
| +0x28 | decode-requested flag | core A's book-keeping |
| +0x2c | end-of-stream flag | set by core A on 6 |

The first OPEN reply already carries a decoded block (WAV: 4096 frames of silence) [EM §1.2]; core A zero-fills its
first output buffer as well [AP30].

#### Channel 2: file service (core B pulls the compressed stream from core A)
A→B descriptor:
| Cmd | Data | Meaning | Reply |
|---|---|---|---|
| 0x65 | &descriptor (in core-A SYSRAM) | "here is the file to decode"; core B reads the struct itself | B→A 0x66 (taken), core-A wait ≥ 5 s |
| 0x74 | 1 | stop: core B de-inits accelerator IRQs/DMA | B→A 0x75, core-A wait ≥ 2 s |

Descriptor layout [AP30; EM §1.2]: `u8 handle0, u8 handle1, u8 handle2, u8 pad | u32 file size |
u32 position of handle0 | u32 position of handle1 | u32 position of handle2 | u32 codec id`. Extra handles: AAC (2) and
ALAC (7) open the MP4 three times (sample table, chunk offsets, data); DSDIFF (8) and DSF (9) fill handle1 as well
[AP30], but the runtime reads the extra handles only for codecs 2 and 7 [AP30 core-B file service].

B→A requests, each answered on A→B ch2:
| B→A cmd | Data → block in core-B RAM | Core A action | A→B reply cmd / data | Core-B wait |
|---|---|---|---|---|
| 0x69 seek | {i32 offset, u32 whence, u8 handle} | seek the open file | 0x6a / result (0 = ok); core A also writes the resulting absolute position into word 0 of the block | 3 s |
| 0x6b read | {u32 dest, u32 size, u8 handle} | read straight into core-B RAM at *dest* | 0x6c / bytes read; core A writes the new position into word 1 | 3 s |
| 0x6d write | {u32 handle, u32 src, u32 size} | write | 0x6e / result | 3 s |
| 0x6f tell | handle | | 0x70 / current offset | |
| 0x71 length | handle | | 0x72 / file size | |
| 0x73 close | handle | close the file | 0x74 / result | |
| 0x66 | 0 | ack of 0x65 | (none) | |
| 0x75 | 0 | ack of stop | (none) | |
| 0x68 | 0 | after a runtime file-layer re-init [?] | ignored by core A | |
| 0xd3 | 0 | answer to A→B 0xd1 (never sent by the stock core A) | ignored | |

The "write the resulting position back into the request block" rule is mandatory: the runtime copies it into its
per-handle position table; without it the stream resumes at the wrong offset [EM §1.2]. Core A's handler runs the
file system **inside the mailbox interrupt** (IRQ 11) [AP30].

**Ambiguity**: A→B ch2 0x74 means both "close result" (data = the file-close result) and "stop" (data = 1); the runtime
treats data 0 as a plain completion and any non-zero value as the stop request, so a failing close that returns
non-zero would be read as "stop" [AP30, both sides] (a possible stock bug).

#### Channel 3: debug text
| Dir | Cmd | Data | Meaning |
|---|---|---|---|
| B→A | 5 | pointer to a NUL-terminated string in core-B RAM | print request; core B keeps a busy flag |
| A→B | 6 | 0 | printed, buffer free |

Core A services print requests from all its wait loops (every poll iteration) [AP30].

#### Error handling (stock)
* Every core-A wait is a counted poll loop (1 µs delay + watchdog kick + print service per iteration). On timeout it
  logs (compiled out in V1.7.8) and **carries on as if the reply had arrived**; no core-B reset, no retry [AP30].
* OPEN failure (B→A 2) is the only error reported upward: front-end returns failure, the track start posts message
  0x4f ("Codec Open Error1") [AP30].
* Core B timeouts on file requests print a "…: timeout!!" message (to nowhere) and return whatever is in the reply slot
  [AP30]. Core-B faults go to an endless-loop handler or a UART1 dump; core A never checks core B's lockup status
  [AP30]. Five core-B hangs/faults from malformed files are known [AP30].

### 5. PCM path between the cores [AP30]
1. Core B decodes one block into one of its two PCM buffers in HIGHRAM1 and reports B→A ch1 5 with &info.
2. Core A's ch1 handler copies the info words and, when the audio service is waiting for data, pends PendSV.
3. GETBUFFER (front-end cmd 10): if a block is ready, core A takes its frame count, immediately sends DECODE (core B
   starts the next block into its other buffer), then copies the ready block with **DMAC1 memory-to-memory from core-B
   RAM into one of two 0x9000-byte (36 KiB) ping-pong buffers** in SYSRAM, waiting with WFI
   until the copy is done. Copy length = bits-per-sample × frames / 16 DMA units.
4. PendSV widens to 32-bit samples in place; DMAC1 channel 5 feeds I2S1 TX; its completion re-arms and requests the next
   buffer ([audio.md](audio.md)).

Decode block sizes: set by the module (MP3 1152 frames per layer-III frame, AAC 1024, WAV 4096 [EM §1.2/§18]); a 36 KiB
buffer holds at most 4608 stereo frames of 32-bit samples (~104 ms at 44.1 kHz) [AP30 size, arithmetic]. Core B's
compressed input buffer is 88 KiB, refilled through ch2 reads [AP30].

## Interfaces (proposed for our kernel, not the stock API)
*Implemented in munix M3 (2026-11-25): https://github.com/ensui-dev/munix/blob/main/soc/rknanod/coreb/
(`rk_coreb_power_on/off`, `rk_coreb_load`, `rk_coreb_release`, `rk_coreb_hold` = kill, `rk_coreb_hw_status`,
`rk_mbox_*`) and the doorbell + SPSC-ring protocol of [architecture.md](architecture.md) § 3.3
(https://github.com/ensui-dev/munix/blob/main/coreb/include/munix/coreb_proto.h); heartbeat from core B's SysTick for now.*
* **`coreb_power(on)`**: PD_HIGH + clocks + infrastructure resets (Behaviour §1 steps 1-4), idempotent. Off path asserts
  all PD_HIGH resets first, then gates, then powers down and polls `PMU_PWRDN_ST`.
* **`coreb_load(image)`**: core B in reset; copy code/data; write the parameter block; optional checksum.
  **`coreb_start(timeout)`** / **`coreb_reset()`** (re-start without reload when HIGHRAM still holds a clean copy:
  [EM §21] measured 33-42 µs for "reset, re-copy initialised data, release"). **`coreb_kill()`**: assert reset, no
  handshake (always works from core A).
* **`coreb_health()`**: `GRF_SOC_STATUS1` lockup / sleeping bits + a heartbeat counter in shared RAM.
* **Mailbox driver**: `mbox_send(ch, cmd, data)` (barrier, then CMD, then DAT), per-channel receive callback,
  `mbox_busy(ch)` (own-direction status bit still set = receiver has not consumed the last message).
* **Recommended own protocol**: keep the mailbox as a doorbell only (one channel per direction for "ring has work",
  one for control/urgent) and move data through single-producer/single-consumer rings in shared RAM: compressed input
  ring (A writes, B reads), PCM output ring (B writes, A's DMA reads), command/response rings. SPSC rings need only
  aligned 32-bit loads/stores plus barriers, no atomics (fits Open question 2). Echo Mini prior art does exactly this
  (shared block at 0x01020000, input ring in HIGHRAM1, PCM ring read by DMA; [EM §1.4, §13.2, §16]).
* **Clock-change hook**: either our own hold handshake with a bounded spin and an explicit "resumed" acknowledgement, or
  (simpler) core B's timebase from TIMER1 (24 MHz, independent of core clocks; [EM §24]) so clock changes need no
  handshake, and the parameter block is rewritten whenever core B's clock changes.

## Constraints
* **Memory**: HIGHRAM 384 KiB is core B's natural home (local, not through the bridge). Anything in PD_HIGH is lost
  when the domain powers down; state that must survive belongs in SYSRAM (lost in deep sleep) or PMU-SRAM (survives
  reset and deep sleep, not power-off [EM §18.2]). Stock budget on core A while playing: 74.6 KiB playback-engine
  window, 72 KiB of it the two PCM buffers [AP30].
* **Latency**: mailbox one-slot channels serialise everything on a channel; the stock file service runs FAT reads
  inside IRQ 11, so a slow card read blocks other core-A interrupts of equal/lower priority ([storage.md](storage.md)).
  The stock waits are busy-polls that also block core A's main loop (up to seconds on a dead core B).
* **Concurrency**: no cross-core atomics proven; CRU/GRF write-masks make per-bit updates safe; PMU_PWRDN_CON, the
  NVIC of the *other* core (not reachable: SCS is private), and DMAC channel ownership need a software rule. Put a
  DSB before ringing the doorbell (stores to normal memory may sit in the write buffer) [ARM].
* **Gapless**: the stock design cannot be gapless: each track change fades out, drains DMA, stops and resets I2S,
  closes the decoder, stops and resets core B, reloads the module, re-opens, re-inits I2S/DAC and waits 80 ms before
  restarting output. A gapless design needs: module resident across tracks, a "next stream" message (or a reset-without-
  reload), output DMA kept running, a PCM ring long enough to cover the open time of the next file (Vorbis setup ~65 ms
  is the worst case measured [EM §21]), and drain-and-retune only when the sample rate changes ([EM §13.3, §21-22]:
  ~8 ms retune with a pre-armed ring).
* **Power**: PD_HIGH can be off whenever nothing decodes (TRM ch5.6.1 "system mode"); the stock firmware does this
  outside the player. Core B's clock divider can change while running ([EM §24]: 50-200 MHz steps, load-based governor).
* Cross-references: platform / clock tree / MPU verdict [platform.md](platform.md); I2S, DAC and output DMA
  [audio.md](audio.md); file system and eMMC read speed (module load time) [storage.md](storage.md); DMAC1, TIMER, UART
  [peripherals.md](peripherals.md).

## Isolation (privilege-separation verdict)
**Hardware gives no isolation between the cores.** [TRM ch2.1, ch4, ch5, ch7; AP30]
* One shared address map; the only per-core difference is the alias at address 0. No firewall, no TrustZone (ARMv7-M),
  no master-ID filtering, no per-core peripheral enables.
* Core B can write the CRU (the stock modules do), hence it can reset core A (`SOFTRST3` bit 1), trigger a global reset
  (`CRU_GLB_SRST_FST_VALUE` = 0xfdb9, ch3.4), gate core A's clocks, reprogram the PLL, write GRF pin muxes and PMU power
  control. It can also program DMAC1/DMAC2, whose transfers bypass any CPU-side MPU.
* What core A *can* rely on: it can always stop core B (assert `cal_core` reset, gate `hclk_cal_core`, power PD_HIGH
  down), it can see core B's lockup state, and core B's NVIC/SCS (including its MPU, if any) is private to core B, so
  core A cannot program it (and vice versa). That is fault containment by "kill switch", not protection.
* What a privilege-separated design could build: **if** core B implements the Cortex-M3 MPU (Open question 3), a small
  trusted privileged kernel on core B could run codecs unprivileged in an MPU sandbox (HIGHRAM regions only; no CRU,
  GRF, PMU, DMAC, SYSRAM outside a shared window). The same applies on core A. The trusted computing base then includes
  both cores' privileged code; DMA programming must stay privileged on whichever core owns a controller.
* Without an MPU, separation is software-only (trusted code, checked message formats, watchdog + kill switch from core
  A). A misbehaving codec can still corrupt any RAM or peripheral; the design should at least validate every pointer
  that crosses the mailbox (stock core A trusts every pointer core B sends and writes file data wherever the request
  says [AP30]).

## Open questions
1. **Which mailbox write raises the status bit** (CMD or DAT)? *Partly answered (M3, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml):* with core B in reset
   no write (CMD only, DAT only, INTEN 0 or 1) raised `A2B_STATUS`, and core A writing the B→A registers did not raise
   `B2A_STATUS`; CMD/DAT keep their values, write-1 clears. With core B running, CMD-then-DAT doorbells work both ways.
   Still open: CMD vs DAT with core B running. Test: with core B in reset, core A writes A2B_CMD(0)
   only and reads A2B_STATUS; then DAT only. Same on B2A from a minimal core-B image.
2. **Answered (M3, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml): no global exclusive monitor.** STREX succeeded after the other core stored to the word,
   in HIGHRAM1, SYSRAM0, SYSRAM1 and PMU-SRAM; cross-core locks must not rely on LDREX/STREX. Original question:
   **Cross-core exclusives**: does STREX fail when the other core wrote the location after LDREX? Test: core A does
   LDREX on a SYSRAM word, core B stores to it (sequenced by a mailbox message), core A does STREX; result 0 = no
   global monitor (expected), 1 = monitor present. Repeat for a HIGHRAM word. Also test bit-band atomicity on a
   0x400x_xxxx register from both cores [ARM; TRM silent].
3. **MPU present on either core?** **No on both:** core A DREGION = 0 (T0 2026-11-25), core B DREGION = 0 (M3, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml). Read `MPU_TYPE` (0xE000ED90) on core A and on core B (DREGION = bits 15:8; 0 = no
   MPU). Coordinate with [platform.md](platform.md).
4. **Interrupt routing**: does every peripheral line reach both NVICs (e.g. can core B take DMAC1 IRQ 6, can core A
   take DMAC2 IRQ 40)? Is the NVIC really limited to 20 external lines on core A (TRM ch7.1.1)? Test: pend each line
   from the peripheral side and read `NVIC_ISPR` on both cores; probe `ICTR` (0xE000E004) on each core.
5. **DMA reach**: can DMAC2 read/write SYSRAM and PMU-SRAM? Can DMAC1 read HIGHRAM0? Test: memory-to-memory transfers
   with a pattern, both directions ([EM §16.4] lists the DMAC1 case as untested).
6. **Answered (M3, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml):** HIGHRAM loses all banks across a 10 ms PD_HIGH power-down and keeps all banks with
   only their clocks gated (1 ms); `PMU_PWRDN_ST` reports down after 1.4 µs and up after 5 µs; PD_HIGH is powered at
   image entry. Original question: **PD_HIGH power-down state**: does HIGHRAM really lose its contents (TRM implies it), and how long does power-up take
   (`PMU_CORE_PWRUP_CNT` default 0x5dc0 cycles of 24 MHz ≈ 1 ms? [?])? Test: write a pattern, power-cycle the domain,
   read back; time `PMU_PWRDN_ST`.
7. **Stock track-change gap**: measure the audible gap and the track-stop → first sample time on the device (scope on
   I2S LRCK or a recording). Expected from the code: fade 1/32 s (~31 ms) + DMA drain (≤ one 36 KiB buffer) + module
   load (31-115 KiB) + 5 ms + OPEN + 80 ms fixed delay before output restarts: on the order of 130-250 ms [estimate].
8. **Core-A write faults into HIGHRAM** at high core-B clock ([EM §18.2]): reproduce on the AP30 and find the exact
   clock threshold for `GRF_INTER_CON0` bits 15:14 (TRM says ~150 MHz, stock firmware switches at 300 MHz).
9. **Meaning of B→A ch1 8/10, A→B ch1 7/9/0xcb/0xcd, B→A ch2 0x68, A→B ch2 0xd1**: only needed if we keep the stock
   modules; read the SDK's core-B runtime headers (message enums) or trace in an emulator ([EM] `tools/emu_host.py`).
10. **IMDCT36/SYNTH power domain**: fig 1-1 draws them near DMAC1 (PD_LOGIC), but they only serve core B. Test: access
    them with PD_HIGH off.
11. **Accelerators on the AP30**: every register fact in § Accelerator behaviour is from the stock code plus [EM]
    measurements. Repeat the key points on an AP30 before a driver depends on them. For SYNTH: the `+0x80c` poll and
    the scale. For IMDCT36: the IRQ 7 pending bit and mode-3 scale 2^-12. For HIFIACC: FLAC/ALAC exactness for orders
    ≥ 3, and the wrong results at orders 1-2.
12. **SYNTH acknowledge**: which of `+0x80c` (`0x11`) and `+0x810` (0) drops IRQ 1 and clears the done status, and what
    the history layout in SRAM1 is (needed only to save/restore it across a seek).
13. **HIFIACC IRQ 34 and the `+0x00` / `+0x04` / `+0x10` words** (`0x01080108`, `0x830083`, 3): field meanings; whether
    `+0x04` bit 15 also raises IRQ 34 (would allow sleeping during long blocks instead of polling).
14. **APE NN filters** on the device (level 5000's missing bit 29, the meaning of `+0x20` bit 21); the MAC function
    (no working sequence known).

## Provenance
| Fact | Tag | Source |
|---|---|---|
| Two Cortex-M3, mailbox feature description, RAM sizes per core | [TRM] | ch1.1 |
| Per-core address maps, alias at 0, peripheral bases | [TRM] | ch2.1 fig 2-1 |
| IRQ numbers (mailbox 9-12, synth 1, imdct 7, dmac 6, hifiacc 34, dma2 40), level-high | [TRM] | ch2.3 table 2-1 |
| DMAC1/DMAC2 domains and request lines | [TRM] | ch2.4 table 2-2 |
| Global soft reset value 0xfdb9 | [TRM] | ch3.4 |
| CLKSEL0 core-B fields, SOFTRST2/3 bits, CLKGATE bits, cal_core reset value 1 | [TRM] | ch3.7 |
| GRF_INTER_CON0 multi-cycle bits, GRF_SOC_STATUS1, GRF_CPU_ID, noc_remap | [TRM] | ch4 |
| PD_HIGH contents, PWRDN_CON / PWRDN_ST, power-down rule | [TRM] | ch5.2, ch5.4, ch5.6 |
| JTAG1 = cal-core pins | [TRM] | ch6.5 table 6-2 |
| CPU features, NVIC "20 external interrupts", no MPU/cache listed | [TRM] | ch7.1 |
| SRAM banks, domains, 150 MHz single-cycle limit | [TRM] | ch12 |
| HIFIACC features; SYNTH / IMDCT36 descriptions | [TRM] | ch26, ch27, ch28 |
| Bit-band regions, local/global exclusive monitor, private SCS per core, write buffer | [ARM] | ARMv7-M ARM, Cortex-M3 TRM DDI0337 |
| Mailbox register layout and send order | [AP30] + [EM] | stock mailbox drivers on core A and in the core-B modules; ETUDE §1.1 |
| Core-B power-up / power-down sequences | [AP30] | stock core-B power-up, power-down and PD_HIGH power-down code |
| Start sequence (gate, reset, load, 5 ms, 0x90-byte block, release, 200 000 polls) | [AP30] | stock core-B start code and its clock-information block |
| Parameter block fields used (+0x20, +0x24), never refreshed | [EM] + [AP30] | ETUDE §1.4; no write to 0x01020000 outside the stock core-B start code |
| Multi-cycle HIGHRAM at core-B clock ≥ 300 MHz | [AP30] | stock clock-change code (GRF_INTER_CON0 0xc000) |
| HIGHRAM bus faults / multi-cycle fix; reset of mailbox/DMAC2/HIFIACC on restart | [EM] | ETUDE §18.1, §18.2 |
| Per-track start/stop, IMDCT/SYNTH gates for MP3 | [AP30] | stock playback engine: codec start / stop / wait-for-stop, track start / stop, player service init / de-init |
| Module sizes, SP 0x01022000, reset in low alias | [AP30] | stage3 section records of the codec modules, module vector tables |
| Core-B runtime: VTOR 0x01022000, BSS clear, READY, file buffer 0x15c00, open-fail checks | [AP30] | core-B runtime start-up, scatter loader and buffer sizing in the MP3 module |
| Channel 0 hold handshake, timeouts | [AP30] | stock clock-change pre/post notification; core-B ch0 handler |
| Channel 1 commands and replies, info struct copy | [AP30] + [EM] | core-A codec front-ends and ch1 handler; core-B decoder service; ETUDE §1.2 |
| Channel 2 descriptor, requests/replies, position write-back | [AP30] + [EM] | core-A codec command and file-service code; core-B file layer and file service; ETUDE §1.2 |
| Channel 3 print service | [AP30] | core-A ch3 handler and print service |
| Core-B IRQ registrations, no HIFIACC IRQ, CRU writes by core B | [AP30] | handler registrations in all core-B modules; core-B CRU gate / reset helpers |
| HIFIACC register usage | [AP30] + [EM] | FLAC, ALAC and APE modules; ETUDE §113 |
| SYNTH / IMDCT36 register sequence, IRQ 1 / 7 handlers, CPU copy, phase register, PCM out | [AP30] | MP3 module: accelerator init / exit, IRQ set-up, synthesis slot start, IRQ 1 / 7 handlers, synthesis output, IMDCT start, layer III windowing |
| SYNTH / IMDCT36 completion, scale, accuracy, latency | [EM] | ETUDE §68-§71, §113, §116; MP3ACC.md |
| IMDCT36 mode-3 scale 2^-12 | [inferred] | Q12 window multiplies in the AP30 layer III windowing code; agrees with EM §70 |
| HIFIACC FLAC sequence, order-1/2 software path, coefficient order, block limit 4608 | [AP30] | FLAC module: LPC subframe decoding, HIFIACC helpers, decoder init |
| HIFIACC DMAC2 channel table (CTL / CFG words), chaining at 0xff8 words, IRQ 40 wait | [AP30] | FLAC module: HIFI DMA code, DMAC2 configuration, channel table, DMA registration |
| HIFIACC APE configuration words | [AP30] + [EM] | APE module: filter configuration and filter-memory reset; ETUDE §113 |
| HIFIACC function codes, FFT map, FIFO status bits, ALAC predictor exactness, order-1/2 defect, timing | [EM] | ETUDE §1.5, §66, §67, §72, §73, §113, §116; HIFIACC.md |
| PCM ping-pong 2 × 0x9000, DMA copy from core B, length formula | [AP30] | MP3 front-end, command 10 (GETBUFFER) |
| Load / reset / open timings, gapless measurements, governor | [EM] | ETUDE §21, §22, §24 |
| Track-change gap estimate | [?] | derived from the [AP30] sequence above; not measured |
