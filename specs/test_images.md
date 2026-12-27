# Bare-metal test images (plan)

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft (plan only, no code yet)     Sources: the seven specs in this directory ([platform.md](platform.md),
[memory_map.md](memory_map.md), [dualcore.md](dualcore.md), [storage.md](storage.md), [audio.md](audio.md),
[display_input.md](display_input.md), [peripherals.md](peripherals.md)); the public AP30 documentation
(<https://ap30.ensui.dev/>: recovery, boot loader, image format, test pads); the RKnanoFW image packer (`build_image`),
the firmware tool and the Rockusb tool.

Tags as in the other specs: [AP30] V1.7.8 image, loader dump or device observation · [TRM] / [DS] Rockchip TRM V1.0,
datasheets · [ARM] Arm Cortex-M3 / ARMv7-M documents · [EM] Echo Mini study · [EVK] Rockchip reference board ·
[WEB] public source · [?] guess / to verify.

## Summary
* A short series of small RKnanoFW images, built with `arm-none-eabi-gcc` and our own startup code and linker
  script, packed with the image packer's `build_image`. Each one answers a group of open questions from the specs **on the device**.
  They follow the specs' own rule: register sequences come from the specs and the TRM, no SDK or firmware code.
* Order: **T0 hello/probes → T1 core B → T2 display → T3 input → T4 storage (read-only) → T5 audio**. T0 and T1 only
  read registers and RAM, and their writes are volatile. T2 and T3 drive the panel and read the keys. T4 reads the
  flash. T5 is last because it drives the analogue output.
* **No test image ever writes the flash** (internal SD-NAND or microSD). The only flash writes in this plan are the
  ones the Rockusb tool's `wl` makes into slot FW1, already proven on the device [AP30, measured].
* **Recommended loading method: the Rockusb tool's `wl` into FW1 only, from loader mode, with the USB cable connected the
  whole time.** Not the copy-file updater (see § Loading and recovery).
* **Device session queue (2026-12-19):** every built image that waits for the device, in order, with the shared
  FW1 backup / flash / restore routine: munix `docs/device_queue.md` (M3b → T10 → M8a → M8b, then the non-image
  checks).
* Many questions need no image at all: a multimeter, a USB-UART adapter, a USB power meter or a recording of the stock
  firmware answers them (§ Checks without a test image). The UART check comes first, because it gives every image a
  text console.

## 1. All open questions in one table
"Image" = which test image or check answers it. Methods: **img** (test image) · **mm** (multimeter) · **scope** ·
**LA** (logic analyser) · **UART** (USB-UART capture) · **rec** (recording / measuring the stock firmware's output,
no image) · **code** (static analysis of the stock firmware, no device). Risk: **none** (reads only) · **low** (volatile
writes, worst case a hang, recovered by loader mode) · **med** (could hang in a way that needs loader mode every time,
or could make a pop / loud sound) · **high** (could damage hardware or the listener's ears, or needs a flash write: **not
in this series**).

### platform.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| PL-1 | ~~MPU on core A / core B; CPUID, ICTR, 5 priority bits~~ **done (T0 + M3, 2026-11-25): no MPU on either core (DREGION 0); both CPUID 0x412FC230 = Cortex-M3 r2p0; NVIC_IPR read-back 0xF8 = 5 priority bits; ICTR INTLINESNUM 7 on both cores** | img | T0 (A), T1 (B) | kernel isolation design, optional `mpu` component | none |
| PL-2 | Clock state at handoff (CRU PLL/MODE/CLKSEL0/1), ROM words (**partly**: core clock 48 MHz at entry (T0); CLKSEL0[15:12] = 0, core-B clock = PLL / 1 (M3); a full CRU dump and the ROM words are open) | img | T0 | clock driver baseline | none |
| PL-3 | Reset semantics: WDT vs SYSRESETREQ vs global soft reset (not run in T0: its key actions report over UART only, needs N1) | img | T0 (key-triggered) | crash recovery, reset-cause report | low |
| PL-4 | All 41 IRQ lines reach core B? (open; M3: core B reads GRF_CPU_ID = 1 and ICTR 7, the same NVIC size as core A) | img | T1 | which core may own which peripheral | low |
| PL-5 | Safe max clocks (200/250 MHz sys, 400-500 MHz core B) with SRAM response bits | img (stress) | later (T6+) | DVFS table | med |
| PL-6 | `force_jtag` / SWD usable at entry | SWD probe + mm | later (needs pads) | debug route without UART1 | low |
| PL-7 | UART0/UART2 DMA request numbers (5/6 or 8/9) | img | T1 (optional) | UART DMA driver | low |
| PL-8 | `CRU_STCLK_CON0/1`, SysTick external reference | img | T0 | tick source choice | none |
| PL-9 | PMU low-power mode (GPIO2 wake, PLL/crystal off) | img | later (own power spec) | suspend | med |
| PL-10 | SOFTRST2/3 bit 4, CLKGATE0 bits 5/9 (reserved bits stock sets) | code + img | T0 dumps their state | clean boot baseline | none |

### memory_map.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| MM-1 | Boot ROM handoff words saved at 0x03088000 | img | T0 | `soc_boot_info()` | none |
| MM-2 | SYSRAM0 gating map (8 gate bits for 10 × 32 KiB); does a gated bank keep its contents | img | T0 (key-triggered) | RAM power management | med |
| MM-3 | What WDT reset and CRU global soft reset preserve (not run in T0, UART-only; needs N1) | img | T0 (key-triggered) | crash logs, reset cause | low |
| MM-4 | Who uses `noc_remap` = 1 | code + img | later (power spec) | low-power wake | low |
| MM-5 | Does SYSRESETREQ reset peripherals or only the cores (not run in T0, UART-only; needs N1) | img | T0 (key-triggered) | reboot path | low |
| MM-6 | Is PMU-SRAM kept over a power-on reset with battery present (8 s test not run in T0, UART-only; needs N1) | img | T0 (+ 8 s long press) | persistent scratch | none |
| MM-7 | Peripheral bit-band alias at 0x42000000 wired? | img | T0 | atomic bit ops on APB blocks | low |

### dualcore.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| DC-1 | Which mailbox write (CMD or DAT) raises the status bit (**partly, M3**: with core B running the doorbells work in both directions; with core B in reset CMD / DAT keep their values and write-1 clears, but no write raises a status bit, and core A writing the B→A side does not either; which register alone raises it is open) | img | T1 | mailbox driver | none |
| DC-2 | Cross-core LDREX/STREX (global monitor?); bit-band atomicity from both cores (**exclusives done, M3**: no global exclusive monitor: STREX succeeds after the other core stored to the word, in HIGHRAM1, SYSRAM0, SYSRAM1 and PMU-SRAM; bit-band atomicity open) | img | T1 | locking primitives between cores | low |
| DC-3 | ~~MPU on either core (= PL-1)~~ **done (T0 + M3): neither core has an MPU** | img | T0, T1 | isolation | none |
| DC-4 | Interrupt routing, "20 vs 41 lines" (= PL-4) | img | T1 | IRQ ownership | low |
| DC-5 | DMA reach: DMAC2 → SYSRAM / PMU-SRAM, DMAC1 → HIGHRAM0 | img | T1 | buffer placement | low |
| DC-6 | PD_HIGH power-down loses HIGHRAM? power-up time (**contents done, M3**: all 12 HIGHRAM banks kept with clocks gated for 1 ms, all lost across a 10 ms power-down; power-down / power-up times recorded as PMU_PWRDN_ST ticks 0x21 / 0x79, unit not confirmed. Core-B start to READY under 2.7 ms) | img | T1 | core-B lifecycle, `pd_high_acquire()` | low |
| DC-7 | Stock track-change gap (fade, drain, module load, delays) | rec (stock) | non-image | gapless design target | none |
| DC-8 | Core-A write faults into HIGHRAM at high core-B clock | img (stress) | T1 option / later | RAM timing rule | med |
| DC-9 | Meaning of unexplained stock mailbox messages | code / emulator | — | only for stock-module reuse | none |
| DC-10 | IMDCT/SYNTH power domain (usable with PD_HIGH off?) | img | T1 (key-triggered) | MP3 accelerator use | med (bus hang) |

### storage.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| ST-1 | ~~Internal chip: SD or MMC protocol~~ **done (M6a): SD 2.0 standard capacity, byte addressing** | UART (loader banner `BootDevType=`) or img | non-image first, T4 | storage driver | none |
| ST-2 | Card clock during stock playback | code, or scope on the `CLK` pad | non-image | clock budget | low |
| ST-3 | Real read latency / throughput, SD-NAND and microSD; PIO vs DMA (**done**: PIO ~10.6 / 8.5-8.9 MB/s CPU-bound at 48 MHz (M6a, M6b); DMA 19.8 / 18.9 MB/s internal / microSD (M6b)) | img | T4 | gapless buffer sizing | low |
| ST-4 | WAV module buffer size | code | — | stock comparison only | none |
| ST-5 | ~~Content of physical 0..0x3F and 0x1C00..0x1FFF~~ **done (M6a): empty** | img (read-only) | T4 | brick rules | low |
| ST-6 | Which record field the song lists show/sort | code | — | library design | none |
| ST-7 | Track-change gap and its parts (= DC-7, AU-A8) | rec (stock) | non-image | gapless | none |
| ST-8 | Does stock save state to flash at each track change | code | — | flash wear design | none |
| ST-9 | Was part 1 ever 166 MiB | code (comparing firmware versions) | — | history only | none |
| ST-10 | Card-detect debounce | code | — | SD hot-plug | none |

### audio.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| AU-A1 | Roles of GPIO2_2, GPIO2_14, GPIO1_4, GPIO0_12, GPIO2_1; which line resets the CS43198 (**answered, M7a + M7b**: GPIO2_2 = DAC supply / reset; GPIO1_4 = amp enable, active high; GPIO2_1 = mute, 1 = muted; GPIO0_12 = output source switch, 0 = RKNanoD path; GPIO2_14: no audible effect while playing, role open) | img (toggle one line at a time) + board probe | T5 | DAC/amp power sequence | med |
| AU-A2 | `MCLK_INT` = 22.5792 setting with a 24.576 MHz crystal | img + scope / frequency counter on CLKOUT | T5 | DAC clock config | low |
| AU-A3 | Is I2S1A CLK (MCLK, GPIO1_0) wired to the DAC | mm (continuity) / scope | non-image | clock design | low |
| AU-A4 | CS43198 behaviour with SCLK/LRCK from an unrelated clock (slips?) (M7b R1: no ASP error bit in several minutes; **M7c R1: 10 minutes at 48 kHz with no ASP bit, underrun or ring stop**; the 30-minute run at 44.1 k open) | img (long run, `ASP_EARLY/LATE` bits) | T5 | clock-domain design | low |
| AU-A5 | Which detect pin is which jack, polarity, separate 4.4 mm path (M5: 3.5 mm = GPIO0_13, 1 = plug in; 4.4 mm changes no GPIO0-2 input and no ADC 2-7, with loader pulls (M5 R2) and with the stock pull-ups (M5b); M7a R3: the CS43198 HP detect sees neither jack, with a load too; M7b R1: both jacks play the same signal at once; next: continuity on the 4.4 mm jack's switch pins) | img + mm | T3, non-image | jack handling | none |
| AU-A6 | RT6863 function and pins | board trace, data sheet | non-image | amp driver | none |
| AU-A7 | JieLi audio input: analogue or digital | rec (stock: BT on, change Filter) + probe | non-image | BT design | none |
| AU-A8 | Stock gap per format, fade-in at natural boundaries | rec (stock) | non-image | gapless | none |
| AU-A9 | eMMC throughput for module loads (= ST-3; PIO: a 115 KiB module in ~11 ms at 48 MHz, M6a) | img | T4 | gapless | low |
| AU-A10 | 11.025 / 22.05 / 64 / 128 / 176.4 kHz at the right speed (**176.4 kHz answered, M7b R1: +0.68 % fast** with the stock PLL entry; 44.1 / 48 / 88.2 / 96 / 192 exact; the low rates and 64 / 128 k open) | rec (stock, test files) + img | non-image, T5 | rate table | none |
| AU-A11 | 64 kHz mis-clocked by `CKR` MDIV | rec (stock) + img (read `CKR`) | non-image, T5 | rate table | none |
| AU-A12 | Gain "low" writes a reserved `OUT_FS` code: what level | rec (stock, AC voltmeter) + img | non-image, T5 | gain setting | low |
| AU-A13 | Can DMAC1 reach HIGHRAM1 for a big ring (= DC-5) | img | T1, T5 | buffer placement | low |
| AU-A14 | WAV module input-buffer size (= ST-4) | code | — | stock comparison | none |
| AU-A15 | Is there a microphone, and which chip owns it: the RKNanoD ACODEC (MIC1/MIC2 inputs, MICBIAS), the Realtek ALC5686 (USB DAC side) or the JieLi BT chip? (2026-11-30: a ~4 mm three-hole capsule on side B, read from photos as an electret mic whose input network seems to run towards the ALC5686 [?]; the RK image holds SDK record leftovers, all unreachable [AP30]. **M7c R1 (2026-12-06), inconclusive:** the ACODEC ADC data reaches I2S0 at 48 kHz but does not depend on input, boost or bias and does not follow taps or voice, so the ACODEC input path is not shown to work. **M7d R1 (2026-12-06):** the cause was LICFG4 (input power-down bits, 0x33 after reset); with them cleared the path works, but nothing on MIC1 / MIC2 follows taps or voice and the bias code does not move the DC: **no working mic on the RKNanoD ACODEC** [measured], owner most likely the ALC5686 or the BT chip [inferred]. **Answered by N14 (2026-12-06): the capsule is the Realtek USB-audio chip's mic** (two 0x0201 microphone terminals, capture in USB DAC mode follows taps and voice 45-50 dB above idle, mono) [measured]; audio.md § Internal ACODEC) | img (M7c ACODEC ADC probe) + mm (N16) + host (N14 capture terminal) | T5, non-image | recording / voice features | low |

### display_input.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| DI-1 | Exact controller part (JD9853?) | data sheet comparison; ID read needs RD (after DI-2) | later | panel driver | low |
| DI-2 | 22-pin FPC pinout (RD, TE, backlight, supplies) | mm (continuity, panel unplugged) | non-image | DI-1, DI-3 | low (connector handling) |
| DI-3 | TE routed to a SoC pin? frame rate | scope | non-image | tear-free flushes | low |
| DI-4 | WR timing in ns, which clock `VOP_MCU_TIMING` counts | img (time a frame with TIMER) or LA | T2 | display timing rule | low; **answered** at 48 and 200 MHz (M4, M4D 2026-11-25) |
| DI-5 | Byte / half-word order in 2- and 4-phase modes, swap bit | img (test pattern) | T2 | pixel path | none; **answered** (M4 R8) |
| DI-6 | Backlight polarity, real on-time, UI level → index | img (duty sweep) + scope + code | T2 | brightness table | none; polarity **answered** (M4 R1/R2) |
| DI-7 | A stock settings field and the {80, 100} key filter gate | code | — | stock comparison | none |
| DI-8 | ~~Encoder edges per detent, detents per turn, direction~~ **done, M5 2026-11-29** | img | T3 | wheel decoder | none |
| DI-9 | ~~Wheel push on PLAYON?~~ **done: yes (M5)** | img / mm | T3, non-image | power key design | none |
| DI-10 | Why Power is masked 5 s after VBUS insertion (T24: PLAYON rises by itself for about 197 ms in two of three insertions; M5: not seen) | img (log GPIO2_5) / scope | T3 | power key design | none |
| DI-11 | Role of GPIO2_14 | img (toggle with panel running) + mm | T2 (and T5) | pin ownership | low; not panel-related (M4 R1); role open |
| DI-12 | ~~Real ladder timings~~ **done (M5): settle 0-13 ms, downward ramp** | img | T3 | key scan rate | none |
| DI-13 | Key mapping across YF26 / YF05 / YF18 | code (comparing firmware versions) | — | compatibility | none |
| DI-14 | Do the 24-column offset and MADCTL 0xA0 cover the whole glass | img | T2 | window math | none; **answered: yes**, corner radius 60 ±1 px (M4 R1, R9-R11) |
| DI-15 | Full 142 KB frame buffer possible in a FOSS memory map | design (memory budget) | — | UI architecture | none |
| DI-16 | Stock media shortcuts in lock mode 0 | stock device test | non-image | compatibility | none |
| DI-17 | Native-orientation writes: tear-free updates, scan direction and phase, native geometry (**high priority**) | img (240 fps video, MADCTL sweep) | T2b | display service, research | none; **answered** (M4N R1 / R2): geometry, off-glass rows 296..319, scan right → left, 16.68 ms, native-order paced writes near tear-free |

### peripherals.md
| id | Question | Method | Image | Unblocks | Risk |
|---|---|---|---|---|---|
| PW-1 | Charger IC, charge current, GPIO1_0 role | marking + USB power meter + mm | non-image | power driver | low |
| PW-2 | Where the battery NTC goes | mm (continuity, power off) | non-image | thermal design | low |
| PW-3 | Part behind the 8 s reset; power cut or reset pull | scope on POWERHOLD / reset | non-image | recovery understanding | low |
| PW-4 | pclk in normal operation (watchdog period) (pclk measured 24 MHz at a 48 MHz sys clock, M7a; the watchdog period itself not run in T0, UART-only) | img (WDT timeout at a known pclk) | T0 (key-triggered) | WDT driver | low |
| PW-5 | ADC `CTRL` bit order: **resolved 2026-11-23 from the stock driver = TRM order** (bit 3 power, bit 4 start, bit 5 IRQ enable, bit 6 status); keep only as a sanity check | img + code | T3 | ADC driver | low |
| PW-6 | VD_LOGIC power-down, resume vector, what is lost | img | later (power spec) | suspend | med |
| PW-7 | Standby and off current | battery-side current meter | later (case open) | battery life | med (battery handling) |
| US-1 | `7227` switch wiring (U8, likely SGM7227 USB 2.0 DPDT: S selects HSD1 / HSD2, /OE = 1 off [WEB; board: AP30, 2026-12-06]): continuity GPIO0_14 (ball A7) → U8 S, and which leg is the SoC (drawn: S = 1 → RKNanoD) | mm | non-image | USB driver | low |
| US-2 | What GPIO1_4 and GPIO0_12 enable | mm / scope during stock mode switches | non-image (+ T5) | audio/USB power | low |
| US-3 | Who configures the CS43198 in USB DAC mode | LA on DAC I2C/I2S in stock DAC mode | non-image | DAC-mode design | low |
| US-4 | ALC5686 capabilities | `lsusb -v` (deferred task) | non-image | DAC mode | none |
| US-5 | Why charging is off in DAC mode | img forcing GPIO1_0 high | **not in this series** | power | **high** (unknown reason) |
| US-6 | Rockusb command set beyond those tried | code (loader analysis) | — | tooling | none |
| US-7 | OTG DMA usable | img | later (USB stack) | USB throughput | low |
| BT-1 | JieLi part number / capabilities | marking decode | non-image | BT plans | none |
| BT-2 | JieLi audio input source | mm (continuity) | non-image | BT plans | low |
| BT-3 | Meaning of `CY0`, `CC00`, `CH06`/`CL06`, `CKKK`, `CD`/`CU`/`CM` | UART capture of the stock link | non-image | BT driver | none |
| BT-4 | PIN / passkey pairing | UART capture | non-image | BT driver | none |
| BT-5 | JieLi update path on the board | photos, docs | non-image | BT plans | none |
| BT-6 | Wired outputs muted during BT playback | rec (listen) + scope GPIO2_14 / GPIO2_2 | non-image | audio routing | none |
| RT-1 | AT85163S = PCF85163 in every register | img (read all 16 registers, no writes) | T3 | RTC driver | none |
| RT-2 | RTC supply when off | mm (continuity from RTC VDD) / VL bit after a flat battery | non-image + T3 | timekeeping | none |
| RT-3 | RTC INT / CLKOUT wired (alarm wake)? | mm (continuity) | non-image | alarm wake | low |
| SE-1 | Is the `TX` pad GPIO2_16 | UART (loader banner) | non-image | console for every image | none |
| SE-2 | Does a powered JieLi misbehave on console text | img (module on + text) | later | console policy | low |
| SE-3 | UART0 over the USB PHY bypass | img + USB-C breakout | later | no-solder console | low |
| SE-4 | Any SWD pads | mm (continuity to GPIO2_14/15) | non-image | debugging | low |

**Count:** 94 questions. 47 involve T0-T5 (some together with a non-image check), 25 are answered without an image
only (measurement, capture, continuity, recording), 11 by code reading only, and 11 are left for later images or
need a decision first (stress, low power, USB, forcing charge lines).

## 2. The test images

### Common design (all images)
**Toolchain and image** [design; container facts AP30, platform.md § RKnanoFW image, [image format](https://ap30.ensui.dev/formats/)]
* `arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -Os -ffreestanding -nostdlib`, our own startup file, linker script and
  register headers written from the TRM and the specs (no SDK headers, no newlib needed).
* One ELF becomes **stage3 with three records** (records 1 and 2 have zero sizes; the loader always copies three
  records and never reads `count` [AP30], so all three must be there): `base` = 0x03050000, section 0 code at
  `code_pa` 0x03050000, section 0 data at `data_pa` **0x03004000 starting with our vector table** (word 0 = SP,
  word 1 = reset handler | 1), bss after it. `*_va` = 0x03050000 + file offset, past the 0x68-byte record table.
* The image packer's `build_image(header_raw, [("stage", 3, stage3)])` with the HIFIYF18 header as template; the other blobs stay
  empty (the loader reads only stage[3]) [AP30 loader]. It writes the header copy at `size` and the CRC.
  Set a new header date (as the firmware tool's `pack --date` does): not needed by V1.7.8, harmless [AP30].
* **Pre-flight check before every write** (to be part of the future packer script): magic and header copy equal;
  every loaded byte (code, data, zeroed bss) outside **0x0304A000-0x0304FFFF** and **0x03088000-0x0308FFFF**
  [memory_map.md]; vector table exactly at 0x03004000, SP inside RAM, reset address odd (Thumb) and inside section 0
  code; image ≤ one slot (28 MiB); T0-T3 and T5 must contain no SD/eMMC command code at all (T4 checks its allow-list,
  § T4).

**Startup, the same in every image** [platform.md § Behaviour 1]
1. Disable interrupts, stop SysTick, clear SHCSR, disable and un-pend all NVIC lines.
2. **Read the handoff state before anything else overwrites it**: `PMU_SYS_REG0..3`, the three ROM words at
   0x03088000, the T0 PMU-SRAM block (§ T0).
3. Keep **POWERHOLD (GPIO2_6) high**. Drive **GPIO2_7 low** (Bluetooth module off, as stock does at boot) so console
   text on GPIO2_16 reaches no powered receiver [AP30 peripherals.md § 3].
4. Time everything from **TIMER channel 1 on the 24 MHz crystal** (ungate and release it explicitly), not from
   SysTick: the core clock at entry is not known yet (PL-2) [platform.md § SysTick, TIMER].
5. Leave the watchdog off unless a test needs it. A hung image then stays hung, which is fine with USB connected; a
   watchdog would only restart the same image.

**Report channels** (one small library, used by every image)
* **UART1A TX on GPIO2_16, 115200 8N1**: the loader has already set the clock, divisor and pin mux, so polling
  `USR` bit 1 and writing `THR` is enough [AP30 loader, peripherals.md § 5]. Line format
  `T0 KEY=0xVALUE`, one value per line, ending with `T0 END n=<count>` so a host script can check completeness.
  Needs SE-1 (adapter on the `TX` pad). Nothing is received: GPIO2_17 is not used.
* **Backlight blink code on GPIO2_4** (plain GPIO output, high = lit [?: polarity is DI-6, but low = dark is known
  AP30]): the backlight glows even with an uninitialised panel. Per value: a 2 s steady "start" flash, then for each
  nibble, MSB first, *nibble + 1* short flashes (150 ms on, 250 ms off), 1 s dark between nibbles. One 32-bit word
  takes about 40 s, so blink codes carry only a short **verdict list**; full dumps need UART or the LCD. Film it with
  the phone, as for the earlier 480 ms measurement.
* **LCD text** once T2 passes: a public-domain 8×8 font (our own or a PD font, not the stock fonts), 37 × 30
  characters on 296×240. From T3 on, the LCD is the main report channel.

**Run-time keys, not boot-time keys.** Risky probes (resets, RAM gating, bus-hang candidates) start only **when a
key is pressed while the image runs**, never automatically at boot. That way a probe that resets or hangs the chip
cannot turn into a reboot loop: the next boot runs the safe default path again. The keys come from SAR-ADC channel 1
(the loader leaves the ADC powered [AP30 platform.md § Boot handoff]); ladder ranges from display_input.md
§ Key ladder. **D-pad Right is never an action key** (it is the loader key, and holding it through a reset with USB
plugged in enters loader mode).

**Power-off in every image:** Power (GPIO2_5 high) held 2 s → backlight off, POWERHOLD low. On battery the player
switches off; with USB the board stays powered by VBUS [EVK Sch22 p.8; AP30 platform.md § 4]. Without this, an image
running on battery can only be stopped by the 8 s reset, which boots the same image again.

**Memory placement, shared by all images**
```
0x03000000 ┌──────────────────────────┐
           │ main stack (16 KiB)      │  SP = 0x03004000 (full-descending), like stock
0x03004000 ├──────────────────────────┤  section 0 data: vector table (16 + 41 words, 256-byte aligned) + .data
           │ .data, .bss              │  bss zeroed by the loader (counts as loaded: must stay below 0x0304A000)
           │ big buffers (T2-T5)      │  frame band / sector buffers / audio ring
0x0304A000 ├──────────────────────────┤
           │ LOADER CODE: never load  │  NOLOAD use allowed after entry (we don't need it)
0x03050000 ├──────────────────────────┤  section 0 code (.text, .rodata) from 0x03050000
           │ code ≤ 224 KiB           │
0x03088000 ├──────────────────────────┤
           │ LOADER DATA: never load  │  0x03088000-0x0308000B = ROM words: read them first
0x03090000 ├──────────────────────────┤  PMU-SRAM (always-on): 0x03090000-0x030900FF = T0 persistence block
           │                          │  never touch 0x0309FFF0-0x0309FFFF (a stock reboot flag)
0x030A0000 └──────────────────────────┘
0x01000000   HIGHRAM0 (T1: core-B stub, copied at run time)     0x01020000  HIGHRAM1 (T1: core-B stack + shared block)
```

**Never touched by any test image:** any SD/eMMC write or erase command (all images); `PMU_SYS_REG3` except the one
optional loader-entry write in T0 (`0xFFFF18AF`); `noc_remap`; GPIO0_14 (USB data switch: loader mode depends on
the USB lines reaching the RKNanoD); GPIO1_0 (charge control); GPIO0_12 except as stock drives it for RK playback
(low); the PMU low-power mode. Reasons: [storage.md § Brick rules], [peripherals.md § 2], [audio.md § USB DAC
hand-over].

---

### T0 "hello": core A probes and loader handoff
**Goal.** Prove that our own image boots, and read what needs no setup: CPU features on core A, the state the loader
leaves, and what each kind of reset keeps.
**Answers.** PL-1 (core A), PL-2, PL-3, PL-8, PL-10 (state only), MM-1, MM-2, MM-3, MM-5, MM-6, MM-7, PW-4; side
effect: the first proof that `count` = 3 / zero-size records and our vector table work.
**Prerequisites.** Recovery setup as in the [AP30 guides](https://ap30.ensui.dev/guides/) (USB autosuspend off, an `rk`
shell function that runs the Rockusb tool, `dmesg -w`, battery ≥ 60 %, chipset USB port). A FW1 backup
`fw1_before.bin` present and equal to the official FW1 (sha256 `1c5db427…`). Best with
SE-1 done (adapter on the `TX` pad); it also works with blink codes alone.

**Steps (what the image does).**
1. Startup as above. Read and keep: `PMU_SYS_REG0..3`; the ROM words at 0x03088000-0x0308000B; the PMU-SRAM block
   (magic, boot counter, "last action" code, pattern).
2. **Persistence report:** if the PMU-SRAM magic is there, report the boot counter and the "last action" that the
   previous boot recorded before it reset, plus which of REG0-2, PMU-SRAM and the CRU/GRF marker values (step 7)
   survived. Then write a fresh magic, counter + 1, a 64-word pattern, and patterns in REG0-2. (Answers MM-6 and,
   together with step 7, MM-3 / MM-5 / PL-3.)
3. **CPU probes (core A):** `CPUID` 0xE000ED00, `ICTR` 0xE000E004, `MPU_TYPE` 0xE000ED90; with PRIMASK set, write
   0xFF to one `NVIC_IPR` byte and read it back; write all ones to `NVIC_ISER0..1` and read back (implemented line
   count), then write `ICER0..1`. `GRF_CPU_ID` (expect 0), `GRF_SOC_STATUS0/1`, `GRF_PRJ_ID`.
4. **Handoff dump:** CRU 0x40180000-0x401800F8 (PLL, MODE, CLKSEL0-12, gates, soft resets, STCLK), GRF
   0x50010000-0x500100FC (iomux, pulls, INTER_CON0 incl. `force_jtag`, USB status), PMU 0x50020000-0x5002004C, GPIO0/1/2
   `DR`/`DDR`/`EXT_PORT`, `VTOR`, `SHCSR`, PRIMASK / FAULTMASK / BASEPRI / CONTROL as found, the SAR-ADC registers.
   Optional, UART only: the ROM word at 0x8C and a full 16 KiB boot ROM dump (Rockchip code: keep it private,
   never in git).
5. **Clock math:** compute the core clock from the dumped CRU values; measure it too: SysTick with `CLKSOURCE` = 1
   against TIMER ch1 over 100 ms, then with `CLKSOURCE` = 0 (external reference, PL-8).
6. **Bit-band alias (MM-7):** write TIMER ch0's load-low register (timer disabled) through 0x42000000 +
   (offset × 32) + bit × 4 and read the normal address back.
7. **Report**, then the idle loop: blink the verdict list (MPU `DREGION`, `ICTR`, IPR read-back, CPUID, boot slot from
   REG3, core clock in MHz), stream the full dump on UART once a second, poll the keys every 10 ms.
8. **Key-triggered actions** (each first stores its code in the PMU-SRAM "last action" field and in REG0, and sets a
   distinctive value in one harmless CRU field (the test-clock divider `CLKSEL11`) and one GRF pull bit of an unused
   pin, so the next boot can see what the reset cleared):
   * **Up:** SYSRESETREQ (AIRCR = 0x05FA0007), after the stock pre-reset order (SysTick off, NVIC off) [platform.md § 4].
   * **Down:** watchdog reset: TORR = 0 (2^16 pclk), response mode "reset directly", enable, stop kicking. Time from
     enable to reset → pclk (PW-4), reported on the next boot from a TIMER count saved in PMU-SRAM every 1 ms.
   * **Left:** CRU global soft reset (0xFDB9 to `CRU_GLB_SRST_FST_VALUE`).
   * **B:** SYSRAM0 gating map (MM-2): first move SP to PMU-SRAM and VTOR to a copy of the table at the start of
     section 0 code (0x03050000), because stack and table live in SYSRAM0. Then for each `iramN` gate bit: write a
     pattern to every 32 KiB block of SYSRAM0, gate bit N, read each block (a block that faults or reads back
     differently belongs to bit N), ungate, check whether the pattern survived. Arm the watchdog around each step, so a
     bus stall ends in a WDT reset whose "last action" names the bit.
   * **A (optional, a deferred project decision):** reboot into loader USB mode by writing
     `PMU_SYS_REG3` = 0xFFFF18AF and SYSRESETREQ, the path the stock reboot-to-loader code uses [AP30]. It
     would make the edit-load cycle faster (no button chord). Off by default.
   * **Power 2 s:** power off (common design).
9. The tester also does **one 8 s Power long press** (USB connected, no other key) and lets the image boot again: step 2
   then shows whether PMU-SRAM survived a power-on-class reset (MM-6). Expected: REG0-3 cleared [AP30, measured].

**Expected.** Thumb reset entered; backlight blinks. CPUID part number 0xC23 (Cortex-M3) with a revision nibble
[ARM]; `ICTR` = 1 (33-64 lines) and 41 implemented line bits [TRM table 2-1]; IPR reads 0xF8 [AP30 inference];
`MPU_TYPE` 0 or 0x800 (no MPU / 8 regions). REG3 low half 0x18DF (FW1 boot) [AP30]. PLL 48 MHz, APB /2, UART1A muxed
[AP30 loader]. ROM word 0 = 0x30 [AP30 loader comparison]. After SYSRESETREQ: REG0-3 and PMU-SRAM kept [AP30, measured
for REG3; EM]. After the long press: REG0-3 cleared; PMU-SRAM unknown.
**Result (2026-11-25, first run on the device, V1.8.3 restored afterwards) [AP30, measured]:** boots from FW1 via
the stock loader (`wl` of the 1 MiB body, 2048 sectors; second `reset` booted it). Blink code decoded from a phone
video (two identical full rounds): `MPU_TYPE.DREGION` = **0x00 → core A has no MPU**; `ICTR.INTLINESNUM` = **7**
(NVIC configured for 225-256 lines, not the expected 1: how many lines are really implemented needs the
`NVIC_ISERn_READBACK` UART lines [?]); IPR read-back 0xF8 (5 priority bits, confirmed); CPUID **0x412FC230**
(Cortex-M3 r2p0); boot marker 0x18DF (FW1); core clock 0x030 = 48 MHz. Not yet run: the key actions and the 8 s long
press (their results are UART-only; needs a USB-UART on the `TX` pad). **Answered since by the M2 image
(2026-11-25):** PMU-SRAM keeps its contents across a **watchdog** reset (boot counter and record survived; the
loader booted FW1 again normally).
**Pass.** The image boots, all values are reported, every key action ends in a new boot of T0 that reports the
previous action (or a documented hang), and the long-press result is recorded. **Fail.** No blink after `rk reset`
×2 → the image did not start (check the pre-flight log, the vector table and `count` = 3); recover.
**Safety.** Reads, volatile writes and resets only. The worst case is a hang in action B, ended by the armed watchdog
or by loader mode. No flash access. `PMU_SYS_REG3` is written only by the optional action A.
**Size / placement.** Code ~6-10 KiB at 0x03050000; data ~1 KiB at 0x03004000; bss ~4 KiB; stack 0x03000000-0x03004000;
PMU-SRAM 0x03090000-0x030900FF. The packed image is under 64 KiB plus the header copy (padded to 1 MiB by
`build_image`).

---

### T1 core B: second-core probes, mailbox, exclusives, IRQ routing, DMA reach, PD_HIGH
**Status (2026-11-25):** steps 1-4 and 8 (without the per-bank change counts) are in the munix **M3** image, which
**passed on the device** (munix [tests/results/2026-11-25-m3-ap30.toml](https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml); answers in dualcore.md Open questions 1-3 and 6)
([tests/images/m3](https://github.com/ensui-dev/munix/tree/main/tests/images/m3), [docs/m3.md](https://github.com/ensui-dev/munix/blob/main/docs/m3.md)), together with the core-B executive, an echo benchmark and a deliberate core-B fault
with restart. Steps 5-7 and 9 (IRQ routing, DMA reach, PL-7, DC-10) are still open for a later image.
**Goal.** Run our own code on core B and answer the questions that decide the kernel's two-core design.
**Answers.** PL-1 (core B), PL-4, PL-7 (optional), DC-1, DC-2, DC-3, DC-4, DC-5, DC-6, DC-10 (key-triggered),
AU-A13; prepares DC-8.
**Prerequisites.** T0 passed (boot, report library, clock values). UART strongly recommended; otherwise run T2 first
and report on the LCD (see § 4).

**Steps.**
1. **Mailbox with core B still in reset (DC-1):** ungate `pclk_mailbox` (gate 0x92), release reset 0x1E. Read all
   registers. Write `A2B_CMD(0)` only, read `A2B_STATUS`; clear (write 1); write `A2B_DAT(0)` only, read again. Repeat
   with `A2B_INTEN` = 0 and = 1 (does INTEN gate the status bit, or only the IRQ?). Repeat on the B→A side from core A
   (does a write by the "wrong" core still raise it?).
2. **Bring up core B** in the order of [dualcore.md § Behaviour 1]: PD_HIGH on (clear `PMU_PWRDN_CON` bit 1, poll
   `PMU_PWRDN_ST` bit 1 with a timeout, **time it with TIMER**: DC-6), clocks on, infrastructure resets released,
   `cal_core` still held, core B's divider at a low clock (≤ 100 MHz, single-cycle HIGHRAM is then safe [EM §18.2]).
   Copy the stub (embedded in section 0 code, ~1 KiB) to 0x01000000 (its vector table: SP 0x01022000, reset handler
   in the low alias). Clear both mailbox status registers, wait 5 µs, release `cal_core`.
3. **Stub on core B:** reads the same probes as T0 step 3 (CPUID, ICTR, `MPU_TYPE`, IPR, ISER read-back) plus
   `GRF_CPU_ID` (expect 1), writes them to a result block at 0x01030000, then signals core A through a shared flag in
   SYSRAM0 **and** a B→A mailbox message written in the order chosen by step 1. Then it polls a command word for the
   next tests. Core A also polls `GRF_SOC_STATUS1` (lockup bit) with a timeout, so a crashed stub is reported as such.
4. **Cross-core exclusives (DC-2):** for a word in SYSRAM0, SYSRAM1, PMU-SRAM and HIGHRAM1: core A `LDREX`; core B
   stores to the word (sequenced by the command word); core A `STREX`. Result 0 = no global monitor (expected), 1 =
   monitor present. Then the reverse roles. Optional: bit-band read-modify-write on a TIMER register from both cores
   in a tight loop, count lost updates.
5. **IRQ routing (PL-4, DC-4):** with every line **disabled** on both NVICs (pending bits still latch for level lines
   [ARM]), make one source assert at a time and read `NVIC_ISPR0..1` on both cores. Sources that need no external
   hardware: DMAC1 (6, memory-to-memory done), mailbox (9-12, both directions), PWM0/1 (17/16, one-shot mode), TIMER
   (19/18), SAR-ADC (20), UART1 (25, THR-empty interrupt), GPIO2/1/0 (36/37/38, level interrupt on an input pin at a
   known level, e.g. GPIO2_5 low = Power not pressed), LCDC (39, FIFO-empty interrupt), DMAC2 (40). Clear each source
   before the next. Finally take one IRQ end to end on core B (TIMER ch1 with a handler in the stub).
6. **DMA reach (DC-5, AU-A13):** memory-to-memory with a pattern and a timeout, each direction: DMAC1 SYSRAM0 ↔
   HIGHRAM0, HIGHRAM1, PMU-SRAM; DMAC2 HIGHRAM1 ↔ SYSRAM0, SYSRAM1, PMU-SRAM. Report done / error status / timeout and
   the compare result.
7. **PL-7 (optional):** UART2 TX DMA with request 8, then 5, and `GRF_INTER_CON0` bit 1 both ways; UART2's pins stay
   unmuxed (the data go nowhere, only the request matters).
8. **PD_HIGH retention (DC-6):** stop core B (`cal_core` reset, gate), write a pattern to all of HIGHRAM0/1, gate the
   HIGHRAM bank clocks only, ungate, compare (gated retention). Then the full power-down: gates off, PD_HIGH down,
   time `PMU_PWRDN_ST`, power up, clocks, resets, compare. Report the number of changed words per 32 KiB bank and the
   two transition times.
9. **Key-triggered, DC-10:** with PD_HIGH **off**, read an IMDCT36 (0x60010000) and a SYNTH (0x60050000) register with
   their own gate/reset released, under an armed watchdog (bus stall possible).

**Expected.** Core B CPUID like core A; `MPU_TYPE` as on core A [?]; [EM] says the DAT write raises status;
`STREX` = 0 (no global monitor) [TRM silent, dualcore.md]; most lines visible on both NVICs [?]; DMAC1 reaches
HIGHRAM1 [AP30, stock core-B buffer copy]; HIGHRAM lost after PD_HIGH power-down [TRM ch5.2] and kept while only gated [?];
power-up in about 1 ms [? `PMU_CORE_PWRUP_CNT`].
**Pass.** The stub runs and reports; each step gives a definite answer (including "error"/"timeout" as a result).
**Fail.** No ready signal within 0.5 s → report `GRF_SOC_STATUS1`, stop core B, power PD_HIGH down; check the copy
address and the low-alias reset vector.
**Safety.** Core B can write the CRU, GRF and PMU [dualcore.md § Isolation]: keep the stub tiny, no peripheral writes
except those a step names. DMA tests use only RAM addresses inside our own buffers. Step 9 is the only bus-hang
candidate and is key-triggered. No flash access, no audio.
**Size / placement.** Core A code ~16 KiB at 0x03050000 (stub included); core B stub at 0x01000000 (~1 KiB), core-B
stack top 0x01022000, result block 0x01030000-0x010300FF, DMA buffers 4 KiB each in SYSRAM0 bss, HIGHRAM0
(0x01010000), HIGHRAM1 (0x01040000) and PMU-SRAM (0x03091000).

---

### T2 display: panel bring-up, test patterns, timing, backlight
**Goal.** Light the panel with the stock init (as data), settle orientation and byte order, measure the bus timing,
and give later images a text console.
**Answers.** DI-4, DI-5, DI-6 (polarity / on-time), DI-11, DI-14; a frame-time figure for DI-15.
**Status (2026-11-25).** Steps with CPU writes done by the MUNIX M4 image ([docs/m4.md](https://github.com/ensui-dev/munix/blob/main/docs/m4.md), revisions R1-R8): the
panel lights with the stock init; DI-5 and DI-14 answered, DI-4 answered (at 200 MHz too, M4D), DI-6 polarity answered,
DI-11 narrowed (not panel-related); panel refresh 59.95 Hz (M4N; the R10 estimate of ~63 Hz was wrong), hardware scroll (horizontal), idle mode, GRAM kept in
sleep, backlight low end, colour ramps and a 30 s random-window soak done (R10). The VOP needs commands in byte
mode and a drained FIFO at every mode change (display_input.md § Window). DMA flushes and the 200 MHz step done by
the M4D image ([docs/m4d.md](https://github.com/ensui-dev/munix/blob/main/docs/m4d.md)): DI-4 answered at both clocks, every 200 MHz strobe width down to 1/1/1 works,
tearing seen (the panel scans across our row writes), CPU free during DMA; inputs for DI-15 measured.
**Prerequisites.** T0 passed. Optional: scope on GPIO2_4 (backlight) for DI-6.

**Steps.**
1. **Clear `force_jtag`** (`GRF_INTER_CON0` bit 0): with it set, JTAG0 owns GPIO2_14/15, and GPIO2_15 is the LCD
   reset [platform.md § Boot handoff; AP30 stock clears it in its board pin set-up].
2. Bring-up in the order of [display_input.md § Display bring-up]: LCD pins function 1, GPIO2_15 output, backlight GPIO
   low; release `lcdc` reset 0x0D, ungate `hclk_vop` 0x7F; **conservative timing** first (`rwpw` well above the reset
   value, e.g. 8 cycles at the handoff clock); reset pulse, SWRESET, the stock init table (byte mode, write-data
   bypass), SLPOUT 120 ms, DISPON.
3. Clear the 296×240 window to black with CPU writes (two-phase split), **then** backlight on as GPIO high.
4. **Edge test (DI-14):** a 1-pixel white frame at x = 0 / 295, y = 0 / 239, plus single red pixels at the four
   corners and green at x = −1 / 296 (window columns 23 and 320, i.e. outside the glass). Look for missing or extra
   lines.
5. **Byte order (DI-5):** four horizontal bands, each drawn with one method: (a) CPU two-phase, pixels 0xF800 /
   0x07E0 / 0x001F / 0xFFFF (red, green, blue, white bars); (b) DMA four-phase, no half-word swap, stock layout (even-x
   pixel in the upper half-word); (c) DMA four-phase with the swap bit set, natural layout; (d) DMA with a one-pixel
   red/blue checker. A band with wrong colours or swapped neighbours shows which combination is right.
6. **Timing (DI-4):** full-frame DMA flush (9 chained blocks) timed with TIMER ch1 for 3-4 `VOP_MCU_TIMING` values;
   then raise the PLL to 200 MHz following [platform.md § Behaviour 2] (SRAM response bits first) and repeat with the
   stock rule's value (0x1041). The slope says which clock the VOP counts. LA on WRN optional.
7. **Backlight (DI-6):** PWM0 ch0 at 15 kHz; sweep DUTY 5 % → 95 % in 10 % steps with polarity as stock ("negative"),
   2 s per step, the duty printed on screen. If brightness falls as DUTY rises, DUTY is the off-time (as on the Echo
   Mini [EM]). Scope on GPIO2_4 confirms the on-time.
8. **GPIO2_14 (DI-11):** toggle it every 2 s with the panel running and a static pattern; note any change (panel
   flicker, reset, nothing).
9. Leave a text console on screen with the T0 dump, and keep the key actions of T0 (shared library).

**Expected.** Stock init lights the panel; columns 24..319 visible, rows 0..239 [AP30]; band (b) correct if the stock
reading is right, (c) correct if the TRM's is [AP30 vs TRM]; frame time some tens of ms [?]; DUTY = off-time [EM].
**Pass.** Readable text and correct colours in at least one DMA mode; the edge test answered; frame times recorded;
polarity known. **Fail.** Backlight on but white/garbage → init not taking: lengthen timing, check the pin mux and
the reset line (and `force_jtag`).
**Safety.** The init values are the stock ones, so no new voltages are set in the panel. The PLL change is the first
clock change: if it hangs, recover; then retry with the TRM-required delays. No flash, no audio pins.
**Size / placement.** Code ~20 KiB (init table, font 2 KiB); **no full frame buffer**: a 296 × 40 band buffer
(23.7 KiB) in SYSRAM0 bss at about 0x03008000, enough for the DMA tests; the full frame (142,080 B) would also fit
in SYSRAM0 (0x03005000-0x03027B00) if needed later.

---

### T3 input and slow sensors: live monitor
**Goal.** A live screen of every input the board has, to measure the keys, wheel, power key, jacks and sensors.
**Answers.** DI-8, DI-9, DI-10, DI-12, PW-5, AU-A5, RT-1, RT-2 (VL bit); confirms the ladder table and the
card-detect, charger-full and VBUS pins.
**Prerequisites.** T2 passed (LCD console). A microSD card and a 3.5 mm / 4.4 mm plug (nothing connected to them).

**Steps.**
1. **ADC (PW-5, resolved: TRM order, display_input.md):** use the TRM bit order (bit 3 power, bit 4 start); the old "stock order" reading was wrong. Original plan text: try both orders for
   one conversion each; keep the one that completes. Show raw codes of channel 1 (ladder) and channel 0 (battery,
   mV = code × 5000 / 1024 [AP30]) at 100 Hz, with min/max per key press.
2. **Keys (DI-12):** for each press, the time from the first code leaving "released" (≥ 950) to the first stable code
   in a slot, and the bounce count; log to a 64-entry ring on screen.
3. **Wheel (DI-8):** GPIO2_0 (A) and GPIO2_9 (B) polled every 100 µs from TIMER ch0; count A and B edges per detent
   (the tester turns one detent at a time) and per full turn; show which phase leads for each direction.
4. **Power key / wheel push (DI-9, DI-10):** GPIO2_5 level live, with a timestamped log. The tester presses the wheel
   (short) and the other places that might be Power, then plugs and unplugs USB: does GPIO2_5 go high on insertion,
   and for how long?
5. **Other inputs:** VBUS (`GRF_SOC_USB_STATUS` bits 0-3), headphone detect GPIO2_8 and GPIO0_13 (AU-A5: plug into
   each jack in turn), card detect GPIO0_11, charger "full" GPIO2_3. Inputs only; pulls as stock (pull-up on the
   detect pins).
6. **RTC (RT-1, RT-2):** I2C0 route A (GPIO2_10/11), 100 kHz, address 0x51: **read** registers 0x00-0x0F once and show
   them, including VL (0x02 bit 7) and the CLKOUT register. No write (stock clears STOP with a write at boot; we
   don't need to).

**Expected.** Ladder codes near 0 / 120 / 241 / 365 / 488 / 610 / 733 / 855 and ≥ 950 released [WEB: hidizs-ap30-game-emu
FINDINGS]; wheel 2 or 4 edges per detent [?]; GPIO2_5 high while the wheel is pressed if the wheel switch is PLAYON
[?]; one detect pin per jack, active low [EM: GPIO2_8 = 4.4 mm, GPIO0_13 = 3.5 mm].
**Pass.** Every listed input changes as expected or is shown not to; a table per input goes into the specs.
**Safety.** Inputs only, plus I2C reads. Keep in mind that holding Power ~8 s fires the hardware reset (and with
D-pad Right also held, enters loader mode with USB).
**Size / placement.** As T2 plus ~6 KiB; the log rings in bss.

---

### T4 storage, read-only: SD vs MMC, identification, throughput
**Goal.** Identify the internal chip, read the parts of the flash that loader mode cannot, and measure what a
gapless player can rely on.
**Answers.** ST-1, ST-3, ST-5, AU-A9; card info for storage.md.
**Prerequisites.** T2 (console), T3 (card detect works). A microSD card with known content (any FAT card; nothing on
it is written). Read the safety rules below first.

**Steps.**
1. Dump the EMMC controller state the loader left (CTRL, CLKDIV, CTYPE, STATUS) [platform.md: card probably in
   transfer state, ?].
2. **Identify (ST-1):** reset the controller, 400 kHz, 1-bit; 80 clocks + CMD0; CMD8 (0x1AA); CMD55. An answer to CMD55
   means SD. SD path: ACMD41 with HCS → OCR (CCS bit), CMD2 (CID), CMD3 (RCA), CMD9 (CSD → capacity), CMD7, ACMD51
   (SCR), ACMD13 (SD status). If CMD55 gets no answer: CMD1 loop → OCR, CMD2, CMD3 (host RCA), CMD9, CMD7, CMD8 =
   EXT_CSD **read**. Show every register in hex.
3. **Content check:** read physical sector 0x2000 (FW1 header): `RKnanoFW` at +0x1F8 proves the addressing [AP30]. Read physical 0x0000-0x003F and 0x1C00-0x1FFF (ST-5) and show a CRC32 per 8 sectors plus the
   first 32 bytes of each run. The host compares them with an IDB dump read earlier in loader mode (Rockusb op 0x04).
4. **Bus setup:** ACMD6 4-bit, then CMD6 mode 1 group 1 = High Speed (volatile on SD), clock 25 then 50 MHz (needs the
   PLL from T2's step 6, card clock = PLL ÷ even divider [storage.md]).
5. **Benchmark (ST-3):** CMD17 × 64 and CMD18 runs of 1 / 8 / 64 / 256 sectors from the FW1 slot, at 400 kHz, 25 MHz,
   50 MHz, each in PIO (FIFO polling) and DMAC1 (request 13). Report µs per command and MB/s, timed with TIMER ch1.
   Integrity: a CRC32 over loader LBA 0..0xDFFF (the FW1 slot, 28 MiB, all official bytes) read by PIO and by DMA;
   the host computes the same CRC from the FW1 backup `fw1_before.bin`.
6. **microSD:** the same identification (controller 0, pins GPIO1_A5..B2) and benchmark on the tester's card.

**Expected.** SD answers (SD 2.0, SDHC-style, CCS = 1) [storage.md: high confidence, unproven]; capacity near
480 MiB [AP30 `rfi` 983,040 sectors]; CID manufacturer of Titan Micro [? WEB]; HS 50 MHz 4-bit about 20 MB/s on
large CMD18s [SD spec ceiling 25 MB/s]; matching CRCs.
**Pass.** Protocol known, CID/CSD/SCR recorded, ST-5 runs read and compared, a throughput table per mode, CRCs equal.
**Fail.** No answer to CMD0/CMD8/CMD55/CMD1 → report the raw interrupt status; leave the card alone and end with the
long press.

**Safety (T4 is the only image that talks to the flash).**
* **Allow-list in the command encoder**, checked at build time and at run time: CMD0, 1, 2, 3, 6 (SD mode only), 7, 8,
  9, 10, 12, 13, 16, 17, 18, 55, and ACMD6, 13, 41, 42, 51. Everything else is refused, above all **CMD24/25 (write),
  CMD27, 28/29 (write protect), CMD32/33/38 (erase), CMD42 (LOCK_UNLOCK: a password lock could make the chip
  unreadable), CMD56 write, ACMD23**, and **CMD6 on an MMC card** (SWITCH writes EXT_CSD, where some fields are
  one-time-programmable). The driver has no write path at all; the `CMD` register's write-direction bit (bit 10) is
  never set, and the pre-flight check rejects a T4 binary in which it could be.
* **Leave T4 with the 8 s Power long press (USB in), not with a soft reset.** The long press cuts the power, so the
  card restarts in its default state for the loader. A SYSRESETREQ would leave it in 4-bit HS mode, and whether the
  loader copes with that is unknown. If the loader cannot read the card, both the normal boot and `wl` would fail.
* The IDB area (physical 0x0000-0x1FFF) is only read, and the SD protocol itself cannot write without the commands
  that are refused.
**Size / placement.** Code ~24 KiB; a 128 KiB sector buffer (256 sectors) in SYSRAM0 bss at 0x03010000-0x0302FFFF;
DMA descriptors in bss.

---

### T5 audio: CS43198 bring-up, sine at four rates, gapless pattern, reclock time
**Goal.** Make sound through I2S1 and the CS43198 with our own driver, measure the rate behaviour, find the role of
the audio GPIOs, and measure the costs a gapless design must hide.
**Answers.** AU-A1, AU-A2, AU-A4, AU-A10, AU-A11, AU-A12 (with non-image checks), AU-A13 (ring in HIGHRAM1);
partly US-2.
**Prerequisites.** T3 (keys drive the menu), T1 step 6 (DMA reach). **Measurement setup, not ears:** the line output
into an audio interface or a phone recorder through an attenuator, or a 32 Ω resistor load with a multimeter (AC V) or
a scope. Never test with headphones on the head.

**Steps.**
1. **T5a, silent:** I2C1C (GPIO2_12/13, 400 kHz, address 0x33): read the CS43198 device-ID and revision registers
   (page 0x01, DS § 7.1). No power-up. Pass = ACK and the part's ID [DS]. This also proves the bus and address.
2. **Power sequence as stock** [audio.md § CS43198]: GPIO2_1 = 1 (muted) first; GPIO2_14 = 1, GPIO2_2 = 1, GPIO1_4 = 1
   with the 2 / 1 / 8 ms waits; GPIO0_12 stays low (RK playback value). GPIO0_14 and GPIO1_0 are not touched.
3. **Clocks:** ACODEC PLL for the 44.1 k family (VCO kept in 184-369 MHz [EM]; ≥ 200 µs lock wait [TRM 9.3.1]),
   `MODE_CON` bit 5, `CLKSEL3` ÷5; I2S1 master, 64 fs, 32-bit slots, data 24-bit; DMAC1 request 2 with an
   **LLP ring that loops on itself** (no per-block re-arm) over a 16 KiB buffer.
4. **DAC init** = steps 1-19 of the stock table in [audio.md](audio.md), with the volume at **−40 dB** (`PCM_VOLUME`
   code 80) instead of 0 dB, and gain low (0x20, the documented 1.41 V option).
5. **Tones:** sines with a whole number of samples per period (no seam in the ring): 1102.5 Hz at 44.1 k (40 samples),
   1 kHz at 48 k (48), 96 k (96) and 192 k (192); the sample tables are generated on the host at build time. Unmute
   (GPIO2_1 = 0) 80 ms after I2S starts. Keys step through the rates; the screen shows the rate, `CKR`, the PLL
   values and the measured LRCK (TIMER capture of DMA block completions).
6. **AU-A10 / AU-A11:** also 64 k, 128 k, 176.4 k, and (optional, the DAC does not document them) 11.025 / 22.05 k;
   record each, measure the frequency in the recording. Read back `CKR` at 64 k.
7. **Gapless pattern:** a continuous phase-accumulator sine refilled by the CPU into the ring while it plays; any
   missed refill shows as a click and as a discontinuity in the recording. Also the stock-style variant (one DMA per
   block, re-armed in the IRQ) to compare.
8. **Reclock time:** switch 44.1 k → 48 k → 96 k → 44.1 k on a key: ramp down (DAC soft ramp), stop I2S, new PLL,
   `ASP_SPRATE`, restart. Report the TIMER time per phase; the recording shows the silent gap.
9. **AU-A1:** with the tone at −40 dB, toggle one of GPIO2_14, GPIO2_2, GPIO1_4, GPIO2_1 at a time (2 s off, 2 s on);
   note the effect on the output and whether the DAC still ACKs on I2C (a line that removes the DAC's power or holds
   its reset makes the ACK disappear).
10. **AU-A2:** `MCLK_INT` = 1 (stock) vs 0 (data sheet for 24.576 MHz); optional: enable CLKOUT and measure it with a
    scope or frequency counter at the DAC's CLKOUT pin.
11. **AU-A4:** a 30-minute run at 44.1 k and at 48 k; poll the sticky `ASP_EARLY` / `ASP_LATE` bits (`0x0F0001`)
    once a second and count them.
12. **AU-A12:** full-scale 1 kHz into the **resistor load only**, measure AC volts at gain 0x10, 0x20, 0x31.
13. Exit: DAC power-down per DS 5.5.1 (wait for `PDN_DONE`), mute, GPIOs back as stock's player exit.

**Expected.** ID read OK; clean tones at the exact frequencies for 44.1 / 48 / 96 / 192 k [AP30 table]; 176.4 k about
0.28 % low and 64 k possibly at the wrong speed [EM, audio.md]; reclock in the 5-10 ms range [? stock waits 5 ms for
the PLL]; 2 Vrms at 0x31 [DS].
**Pass.** Tones at all four main rates, a table of measured frequencies, a click-free 10-minute ring run, reclock
times, GPIO roles narrowed down. **Fail.** No ACK → check the I2C1C mux (`GRF_IOMUX_CON`) and the power lines; no
sound with ACK → check `PDN` bits, mute line, `ASP_SPRATE`.
**Safety.** Hearing and equipment: start at −40 dB, raise only with a load, never full scale into headphones. Pops are
possible while toggling lines in step 9: do it with nothing connected or with the load. Do not touch GPIO0_14 (USB
switch) or GPIO1_0 (charge control). No flash access. The DAC returns to power-down on exit; a hard reset removes
power anyway.
**Size / placement.** Code ~20 KiB; sine tables ≤ 2 KiB; the 16 KiB ring in SYSRAM0 bss (0x03030000); for AU-A13 a
second variant puts the ring in HIGHRAM1 (0x01040000, PD_HIGH powered, core B left in reset).

---

### Later images (not in this series)
| Image | Questions | Why later |
|---|---|---|
| T6 clocks / stress | PL-5, DC-8 | needs T0-T2's clock code first; deliberately goes past the stock caps |
| T7 low power | PL-9, MM-4, PW-6 | needs a power spec; wake only from GPIO2 |
| T8 UART0 bypass / USB | SE-3, US-7 | touches the USB PHY that recovery depends on; plan it separately |
| T9 Bluetooth console | SE-2 | powers the JieLi module |
| T10 timing calibration + Q18 + A16 | (emulator accuracy), display Q18, audio A16 | **built 2026-12-19 (munix `tests/images/t10`, docs/t10.md; emulator-checked), device runs: R1 passed 2026-12-21, R2 passed 2026-12-22, R3 passed 2026-12-26.** Also carries display_input.md Q18 (page 3: three squares at the slowest bus timing) and audio.md A16 (page 2: CPU-fed left / right pairs, nine trials after underruns of 2 ms + k slots, answered by ear). Queued 2026-12-19 for the emulator: loops of 1000 timed with TIMER ch1 at 48 MHz and at 200 MHz with the SRAM response-cycle bits: (a) back-to-back APB register loads, (b) LDR / STR in SYSRAM0 and loads from SYSRAM1, (c) SVC entry + return, (d) two pended exceptions (tail-chain), (e) taken-branch loops with 16- and 32-bit instructions at aligned and unaligned targets, (f) core A loads and stores to HIGHRAM0 / HIGHRAM1 (back-to-back LDRs; back-to-back STRs ending in a DSB), (g) core B loads and stores to SYSRAM0 and to an APB register (the async bridge in the other direction). (f) / (g) price the cross-domain access, which dualcore.md only describes as slower: the emulator's M3 restart (171 us vs 295 us on the device) suggests about 8 extra cycles per access [inferred from emulation] |
| (none) | US-5 (force charging in DAC mode) | unknown reason for the stock behaviour: only after US-1 / PW-1 are understood |

## 3. Checks without a test image
Written for a first-time prober. General rules: **continuity and resistance only with the player switched off** (hold
Power until it is off, unplug USB); **voltages only with the player on**, black probe on a `G` pad or the USB-C shell.
Touch one point at a time, steady your hand on the table, and never let a probe tip bridge two pads. Work on a
non-slippery mat, touch a grounded metal object before handling the board (static). The battery stays soldered:
nothing here needs it removed.

| # | Check | Answers | Tools | How |
|---|---|---|---|---|
| N1 | **Loader banner on the `TX` pad** | SE-1, ST-1, and a console for every image | 3.3 V USB-UART adapter (CP2102 / CH340 / FT232 set to 3.3 V, **not 5 V**), 2 wires | Case open. Adapter **GND → a `G` pad**, adapter **RX → `TX` pad**. Leave the adapter's TX unconnected. `picocom -b 115200 /dev/ttyUSB0`. Power the player on. Expect "Boot Release Time: …", `BootDevType=` (the boot device type answers ST-1), `IDBAddr=`. Tack a thin wire to the pad, or hold a pogo pin. No banner → swap nothing, check 115200 and GND first |
| N2 | **Output level and speed per sample rate (stock)** | AU-A10, AU-A11, AU-A12 | test WAV/FLAC files with a 1 kHz sine at full scale and at −20 dBFS, at every rate; a recorder (audio interface or phone with a line adapter) and/or a multimeter on AC V | Play each file; record the output and read the frequency in an analyser (Audacity's spectrum). For AU-A12: −20 dBFS file, gain low vs high, multimeter AC V across the 3.5 mm tip and sleeve with a 32 Ω resistor as load, not headphones |
| N3 | **Track-change gap (stock)** | DC-7, ST-7, AU-A8 | a gapless test album (one long sine cut into tracks), recorder | Record across 5 track changes per format (WAV, FLAC, MP3), internal vs microSD; measure silence and fade lengths |
| N4 | **Charge current and the charger part** | PW-1 | USB-C power meter (inline), magnifier/phone macro photo | Meter between charger and player: idle, playing, screen off, USB DAC mode. Photograph the `DP1 165` / SOT-23 candidates. Then continuity (off) from GPIO1_0's net and GPIO2_3's net if a pad on those nets is found |
| N5 | **Jack detect switches** | AU-A5 | multimeter (continuity) | Player off. On each jack, find the detect pin (the contact that moves when a plug goes in): continuity to ground with and without a plug. Tells which jack has a switch and whether it opens or closes on insertion. T3 then maps the pins |
| N6 | **Wheel push = PLAYON** | DI-9 | multimeter (DC V) | Player **on**. Find the encoder's two switch pins (the pair that shorts when the wheel is pressed; check with continuity while off). Then, on: one pin should sit at 0 V and jump to the supply (~3 V) when pressed, the way PLAYON does. T3 confirms by reading GPIO2_5 |
| N7 | `TX` pad = GPIO2_16 (alternative to N1) | SE-1 | multimeter (continuity) | Off: continuity from `TX` to the JieLi chip's RX pin (the far end of GPIO2_16) |
| N8 | Bluetooth link capture (stock) | BT-3, BT-4 | the N1 setup | With N1 in place, enter Bluetooth, scan, pair, play, pause, press headphone buttons; save the log. Only the SoC → module direction is on `TX` |
| N9 | Card clock on the `CLK` pad (stock) | ST-2 | scope | Probe `CLK` with ground on `G` during playback. **Never short `CLK` to ground at power-on** (that is the MaskROM trick [EVK], untested here) |
| N10 | MCLK pin wired to the DAC | AU-A3 | multimeter | Off: continuity from the DAC's XTI pin (crystal side) to any via on the I2S1A CLK trace; or scope GPIO1_0 during playback |
| N11 | GPIO roles in the stock firmware | US-2, BT-6, AU-A1 | multimeter DC V / scope | Measure the pads/vias of GPIO1_4, GPIO0_12, GPIO2_14, GPIO2_2 (once located) while switching stock modes: idle, play, pause, BT, USB DAC |
| N12 | RTC wiring | RT-2, RT-3 | multimeter | Off: continuity from AT85163S pin 8 (VDD) to the battery side or a switched rail; pins 3 (INT) and 7 (CLKOUT) to anything |
| N13 | FPC pinout, TE | DI-2, DI-3 | multimeter, scope | Panel FPC unplugged (fragile latch: lift the flap, don't pull the cable): continuity from FPC pins to SoC-side vias; then, plugged in and running, scope the TE pin for a frame-rate pulse |
| N14 | ALC5686 descriptors | US-4, AU-A15 | `lsusb -v -d 0bda:4a35`, `/proc/asound`, `arecord -l` | USB DAC mode on the PC. Already a deferred task. For AU-A15: an input terminal (type 0x0201 microphone) and a capture stream in the descriptors / `arecord -l` would mean the ALC5686 owns the mic. **Done 2026-12-06 (AU-A15 part):** two 0x0201 microphone terminals, one 0x0302 headphone output, 10 streaming interfaces + HID; capture card "AP30"; a capture follows taps / voice at the capsule. The rest (US-4: full descriptor dump, rates and formats) open |
| N15 | 8 s reset source | PW-3 | scope (2 channels) | POWERHOLD and the SoC reset net during a long press: power cut (supply drops) or reset pulse? |
| N16 | **Round capsule: microphone or buzzer, and where it goes** | AU-A15 | multimeter (resistance, diode test, continuity) | Player **off**, battery disconnected if possible. Across the capsule's two pads: resistance both ways and the diode test (an electret mic's FET reads high or diode-like and differs by polarity; a buzzer coil reads tens of ohms). Then continuity from each pad (and through the small `88` / capacitor group next to it) to the ALC5686 pins and to the RKNanoD side (MIC1P/N = balls K8/L7, MIC2P/N = K9/L8, MICBIAS = J6/J7: reach them through nearby vias, not the BGA). Photograph the probe points. Board photos (2026-12-06) [board: AP30]: no surface trace reaches the capsule (MK1); its terminals go into vias or inner layers, and nothing visible ties it to U5 (ALC5686), U7 or U1, so continuity is the only way to decide. Done unpowered at the second teardown |

**The five most valuable:** N1 (console for every image + ST-1), N2 (three audio questions with the stock firmware),
N4 (charger and charge current: decides whether test images must drive GPIO1_0 to keep charging), N5 + T3 (jack
detect), N6 (Power key design). N3 is next: it sets the gapless target before any audio code is written.

## 4. Order of work and the loading / recovery procedure

### Order
```
N1 UART banner ─┬─ T0 hello ── T1 core B ── T2 display ── T3 input ── T4 storage ── T5 audio
 (if possible)  └─ (no UART) ─ T0 ── T2 ── T1 ── T3 ── T4 ── T5     (the LCD becomes the report channel early)
non-image checks N2-N6 at any time, with the stock firmware (restore FW1 first)
```
One image per session at first. Keep a results table per image in this file's sibling specs (answers go into the
spec that asked the question, with the [AP30, measured] tag and the date).

### Loading method: trade-off
| | **Copy-file update** (`ECHOMINI.IMG` or `HIFIYFnn.IMG` on the user volume) | **Rockusb tool `wl` to FW1** (loader mode) |
|---|---|---|
| Needs | the stock firmware running (its updater does the install) | USB cable, loader mode (D-pad Right + Power), root, the Rockusb tool |
| Writes | **both** slots (FW2 first, then copied to FW1), plus FAT writes (the .IMG is deleted) [AP30] | only the sectors of the test image at the start of FW1; FW2 untouched |
| Next image | impossible from a test image (it has no USB disk and no updater): every iteration needs a full stock restore through loader mode first | write the next image directly, still in loader mode |
| Header date | a stock date check (newer date wins) exists but **is not called in V1.7.8**, so the date does not decide anything; `pack --date` is harmless [AP30, correcting the older note] | irrelevant |
| Proven | device-proven with a modified stock image (2026-11-17) | device-proven: full FW1 / FW2 rewrites and the hang-test rescue (2026-11-18) |
| Exercises | the path backers use | the path a rescue uses |

**Recommendation: `wl` into FW1 only**, cable in for the whole session. The copy-file path would replace FW2 too and
cannot load a second test image anyway. Keep FW2 on the official image, untouched. Note that FW2 does **not** rescue a
bad FW1: the loader falls back only when FW1's header check fails, and even then stock section 0 would read its
overlays from FW1 [AP30]. The copy-file path is for the end, when an image is meant
for other people.

### Procedure for every test image
Before the session: the recovery setup (see the [AP30 guides](https://ap30.ensui.dev/guides/)): autosuspend off, the `rk`
function, `dmesg -w` in a second terminal, chipset USB port, battery ≥ 60 %, phone ready to film.
1. **Build and pre-flight** (the checks in § Common design). Keep the build log and the image's sha256.
2. **Enter loader mode** (Procedure L): cable in, hold D-pad Right, then also Power, keep both held until dmesg shows
   `2207:262d`, release. `rk tur` → status 0.
3. **First session only:** `rk rr 0 0xe000 fw1_check.bin` and confirm the sha256 `1c5db427…` (FW1 = official).
4. **Write:** `rk wl 0 build/test/Tn.img --yes --fw-zone` → `wrote + verified N sectors at lba 0x0`. Only loader LBA 0
   upwards (FW1). Never LBA 0xF000+ (FW2), never `--op 0x04` writes, never another `--sub`, never `rkdeveloptool
   ef/db/ul`.
5. **Boot:** `rk reset`, and again if it comes back as `2207:262d` (the `0x18ef` marker from the button entry gives
   one extra loader boot) [AP30].
6. **Observe** (UART log, film the backlight/screen), press the keys the image section lists.
7. **Get back:** Procedure L again. In T4 always through the 8 s long press (see T4 safety). From a hung image: hold
   D-pad Right, then Power; after ~8 s the reset fires; let go of Power but keep D-pad Right until `2207:262d`
   appears, then let go (proven 2026-11-18 [AP30, measured]).
8. **Next image:** go to step 4. **End of session:** `rk wl 0 fw1_before.bin --yes --fw-zone`, then
   `rk rr 0 0xe000 fw1_restored.bin` and the sha256 check, then `rk reset` (twice) → stock boots, About shows 10-19.
   A test image overwrites only its first few hundred sectors and the sector of its header copy, so writing just
   those sectors back from `fw1_before.bin` also works, but the full write plus sha256 check is the proven path.

**If something goes wrong.**
* **`wl` fails half-way:** FW1 then has our header without a matching copy, or a broken body. The loader rejects it and
  boots FW2's stock section 0, which reads overlays from FW1 and probably crashes. Nothing about loader mode depends on
  FW1, so: Procedure L, repeat the write. (The Rockusb tool writes in LBA order; writing the header sector last, as the
  stock updater does, would be a later improvement to the tool.)
* **No loader mode after a test image:** follow the recovery fallbacks (hold D-pad Right longer; battery drain;
  then decide on MaskROM/SWD). Test images change nothing the loader depends on: no flash writes, no IDB access,
  `PMU_SYS_REG3` only through the optional T0 action A, and every image ends in a power-on-class reset when you use the
  long press.
* **Player running a test image on battery:** hold Power 2 s (the images' power-off). If it hangs, plug USB in and use
  the step 7 chord.

## Provenance
| Fact | Tag | Where |
|---|---|---|
| Loader checks magic + header copy only, copies sections 0-2, jumps via the table at section 0 data | [AP30] | stock boot loader; platform.md § RKnanoFW image |
| Loader footprint 0x0304A000-0x0304FFFF, 0x03088000-0x0308FFFF; ROM words at 0x03088000 | [AP30] | memory_map.md § What the IDB loader occupies |
| Handoff: POWERHOLD high, PLL 48 MHz, UART1A on GPIO2_16 115200, ADC powered, REG3 0x18DF/0x18CF | [AP30] | platform.md § Boot handoff |
| `wl` full FW1/FW2 rewrites, hang-test rescue, `rk reset` ×2 behaviour | [AP30, measured] | device recovery tests (2026-11-17/18) |
| Copy-file updater writes FW2 then FW1, deletes the .IMG; FwCheck unused in V1.7.8 | [AP30] | stock updater |
| FW2 fallback only on a failed header check; stock reads overlays from FW1 | [AP30] | stock loader boot markers |
| `build_image` writes header copy at `size` and the CRC; stage3 record layout | [AP30 tooling] | the image packer; [image format](https://ap30.ensui.dev/formats/) |
| Panel init, window offset 24, backlight PWM 15 kHz, key ladder, wheel pins, PLAYON | [AP30] | display_input.md |
| Ladder device values | [WEB ext] | [hidizs-ap30-game-emu](https://github.com/nkahoang/hidizs-ap30-game-emu) FINDINGS.md via display_input.md |
| Backlight DUTY = off-time | [EM] | display_input.md § Backlight |
| `force_jtag` reset 1, JTAG0 on GPIO2_14/15, stock clears it | [TRM ch4, ch6.5; AP30] | platform.md |
| Core B bring-up order, mailbox layout, DMA controllers, HIGHRAM in PD_HIGH | [TRM; AP30; EM] | dualcore.md |
| SD-NAND evidence, stock SD init, allow-list basis (write/erase/lock commands) | [AP30; WEB SD spec] | storage.md |
| CS43198 init table, I2C 0x33, audio GPIOs, PLL VCO range | [AP30; DS; EM] | audio.md |
| UART1A TX = loader console; `TX` pad candidate | [AP30 loader; photo] | peripherals.md § 5; [AP30 hardware](https://ap30.ensui.dev/hardware/) (test pads) |
| Run-time key actions, blink code, pre-flight check, report format, placement choices | design | this plan |
