# Memory map (RKNanoD address space, RAM banks, stock RAM division)

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft     Sources: RKNanoD TRM V1.0 ch1.1 (memory organisation), ch2.1 fig 2-1 (address mapping), ch3.7
(CRU_CLKGATE3-7), ch4 (GRF_INTER_CON0), ch5.2 (power domains), ch12 (embedded SRAM); the AP30 documentation
([hardware](https://ap30.ensui.dev/hardware/), [firmware](https://ap30.ensui.dev/firmware/),
[formats](https://ap30.ensui.dev/formats/)); section records of the `HIFIYF18.IMG` stage3; the stock IDB loader's
main stage (stage C); [echo-mini-newfw](https://github.com/iamcheyan/echo-mini-newfw) ETUDE.md §2.2, §9 (MIT, prior art).

Companion of [platform.md](platform.md) (boot, clocks, interrupts, timers, pins, DMA). Per-core views, core B
control and isolation are in [dualcore.md](dualcore.md); this file does not repeat them.

Tags: [TRM] RKNanoD TRM V1.0 · [DS] RKNanoD datasheet V1.8 · [ARM] Arm's public Cortex-M3 / ARMv7-M documentation
(the TRM delegates CPU details to DDI0337G, ch6.4 / ch7.3) · [AP30] V1.7.8 image, the IDB loader dump, or a device
observation · [EM] Echo Mini study (ETUDE.md) · [?] guess / to verify.

## Summary
* The RKNanoD has **1 MiB of on-chip SRAM in five blocks** plus a 16 KiB boot ROM, and no external memory interface
  for RAM [TRM ch1.1, ch12.1]. All RAM sits below 0x20000000, i.e. in the ARMv7-M *Code* region [TRM fig 2-1; ARM].
* Both cores see **one shared map**; the only per-core difference is what appears at address 0 (boot ROM or PMU-SRAM
  for core A, a HIGHRAM0 alias for core B) [TRM fig 2-1]. See [dualcore.md](dualcore.md) § Memory as seen by each core.
* RAM is clock-gated in **32 KiB sub-blocks** (TRM ch12.1; the ch1.1 feature list says "64KB/bank"), through
  `CRU_CLKGATE3..7_CON` [TRM ch3.7, ch12.1].
* HIGHRAM (384 KiB) is in the switchable power domain PD_HIGH together with core B: it is only usable after PD_HIGH is
  powered and its clocks and resets are released, and it loses its contents when PD_HIGH is switched off [TRM ch5.2,
  ch12.1; AP30 core-B power-up code].
* What a kernel must respect from day one: the IDB loader's own footprint while it loads the image
  (0x0304A000-0x0304FFFF and 0x03088000-0x0308FFFF), and the fixed placement of the image's vector table at the start
  of section 0's data (0x03004000) [AP30 loader; EM].

## [SoC] hardware

### Address map
Addresses as seen by core A with `noc_remap` = 0 (the reset state). "Gate" = clock-gate bits in the CRU (1 = clock off,
write-mask in bits 31:16) [TRM ch3.7].

| Range | Size | Block | Power domain | Gate bits (32 KiB each) | Notes |
|---|---|---|---|---|---|
| `0x00000000-0x00003FFF` | 16 KiB | boot ROM (MaskROM) | PD_LOGIC | `hclk_bootrom` CLKGATE7 bit 9 | `GRF_INTER_CON0` bit 8 (`noc_remap`) = 1 replaces it with a 64 KiB PMU-SRAM alias at 0 and leaves 0x03090000 unmapped [TRM fig 2-1, ch4]. Core B instead sees a 128 KiB HIGHRAM0 alias at 0 [TRM fig 2-1] |
| `0x01000000-0x0101FFFF` | 128 KiB | HIGHRAM0 ("IRAM for core 1") | PD_HIGH | `hiram0..3` CLKGATE4 bits 0-3, interface bit 8 | soft resets `highram0` (SOFTRST2 bit 2) [TRM ch3.7, ch12.1] |
| `0x01020000-0x0105FFFF` | 256 KiB | HIGHRAM1 ("DRAM for core 1") | PD_HIGH | `hdram0..7` CLKGATE3 bits 0-7, interface bit 8 | soft reset `highram1` (SOFTRST2 bit 1) [TRM ch3.7, ch12.1] |
| `0x01060000-0x0106FFFF` | 64 KiB | HIFIACC (lossless-audio accelerator) | PD_HIGH | `hclk_hifi` CLKGATE3 bit 9 | registers: [dualcore.md](dualcore.md) [TRM fig 2-1, ch26] |
| `0x01070000-0x0107FFFF` | 64 KiB | DMAC2 (2 channels) | PD_HIGH | `hclk_high_dma` CLKGATE4 bit 11 | [TRM fig 2-1, ch8] |
| `0x01080000-0x02FFFFFF` | | reserved | | | [TRM fig 2-1] |
| `0x03000000-0x0304FFFF` | 320 KiB | SYSRAM0 ("IRAM for core 0") | PD_LOGIC | `iram0..7` CLKGATE7 bits 0-7, interface bit 8 | 8 gate bits for 10 × 32 KiB: mapping open (Open question 2) [TRM ch3.7, ch12.1]. Soft reset `sysram0` SOFTRST0 bit 12 |
| `0x03050000-0x0308FFFF` | 256 KiB | SYSRAM1 ("DRAM for core 0") | PD_LOGIC | `dram0..7` CLKGATE6 bits 0-7, interface bit 8 | soft reset `sysram1` SOFTRST0 bit 11 [TRM ch3.7, ch12.1] |
| `0x03090000-0x0309FFFF` | 64 KiB | PMU-SRAM | PD_PMU (always-on domain) | `pmu_ram0/1` CLKGATE5 bits 7/8, interface bit 6 | "for low power sleep mode" [TRM ch1.1, ch12.1]; survives a soft reset [EM: log ring kept across reset] |
| `0x030A0000-0x03FFFFFF` | | reserved | | | [TRM fig 2-1] |
| `0x40000000-0x4018FFFF` | | APB peripherals, PD_LOGIC | PD_LOGIC | per block | table below [TRM fig 2-1] |
| `0x50010000-0x5003FFFF` | | GRF, PMU, GPIO2 | PD_PMU | `pclk_grf`, `pclk_pmu`, `pclk_gpio2` (CLKGATE5) | [TRM fig 2-1, ch5.2] |
| `0x60000000-0x600BFFFF` | | AHB peripherals | PD_LOGIC | per block | table below [TRM fig 2-1] |
| `0xE000E000-0xE000EFFF` | 4 KiB | System Control Space (NVIC, SysTick, SCB) | per core | | private to each core [ARM]; MPU registers 0xE000ED90-0xE000EDB8 only if the MPU is implemented ([platform.md](platform.md) § Privilege and protection) |

**Bus and timing facts that shape a kernel:**
* **Code region:** every RAM is in 0x00000000-0x1FFFFFFF, so instruction fetches go over the I-Code bus and data over
  the D-Code bus; both work from any RAM [ARM; TRM fig 7-1]. The stock firmware puts code in SYSRAM1 and data/stack in
  SYSRAM0, which keeps fetches and data accesses on different SRAM blocks [AP30 section records; benefit = [?]].
* **No RAM bit-banding:** there is nothing at 0x20000000, so the SRAM bit-band window maps to nothing [TRM fig 2-1;
  ARM]. The peripheral bit-band window 0x40000000-0x400FFFFF covers only I2S0 ... PWM0 (0x40020000-0x400FFFFF), not the
  mailbox, WDT, CRU or GPIO0/1 [TRM fig 2-1; ARM]. Whether the alias at 0x42000000 is wired is untested (Open question
  7); the stock firmware never uses alias addresses [AP30]. CRU and GRF registers have per-bit write masks
  instead [TRM ch3.7, ch4].
* **SRAM response cycles:** each SRAM block is single-cycle up to about 150 MHz. Above that, the matching
  "one more response cycle" bit must be set in `GRF_INTER_CON0` (0x500100C4, write-enable in bits 31:16): bit 12 system
  IRAM (SYSRAM0), bit 13 system DRAM (SYSRAM1), bit 14 core-B IRAM (HIGHRAM0), bit 15 core-B DRAM (HIGHRAM1), bit 6
  PMU-SRAM, bit 5 boot ROM [TRM ch12.3.1, ch4]. The stock firmware sets bits 12/13/6 together when the system core runs
  at ≥ 180 MHz and bits 14/15 when core B runs at ≥ 300 MHz, before raising the clock [AP30 stock PLL set-up code].
* **Default memory attributes:** without an MPU, the ARMv7-M default map applies: 0x40000000-0x5FFFFFFF is *Device*
  (execute-never), 0x60000000-0x9FFFFFFF is *Normal* memory (executable, write-back), 0xE0000000+ is
  *Strongly-ordered* [ARM]. So the AHB peripherals at 0x6000_0000 (DMAC1, SD/eMMC, VOP, USB) are mapped as Normal
  memory: a kernel must put a `DSB` between a register write and anything that depends on its side effect (starting
  DMA, sleeping, polling a status set by another master) [ARM; consequence = [?], no fault seen in the stock code].
* **Execute-never:** code cannot run from 0x40000000-0x5FFFFFFF or the SCS [ARM]. RAM and the boot ROM are executable.
* **A store to the boot ROM is ignored, without a fault** (remap = 0): word, half word and byte at 0x0000, 0x008C and
  0x3FFC with the write buffer off, a word at 0x0000 also with it on; the ROM is the same afterwards. A read behind it (0x4000, 0xFFFC) and any
  access at 0x02000000 end in a bus fault; a store there with the write buffer on is imprecise, taken 6 instructions
  later (`adds`; the very next one if that is an `sdiv`), BFAR not valid; stores at 0x4000 and 0xFFFC answer the same way. Core A
  only; core B not tried [AP30 device: [T31](../milestones/t31.md) R1, [T32](../milestones/t32.md) R1, 2026-12-29].
  So a store through a null pointer goes unseen: the kernel watches for it (D-049, [architecture.md](architecture.md) § 4.6).

### Peripheral bases [TRM fig 2-1]
Every block occupies a 64 KiB window. IRQ numbers and DMA requests: [platform.md](platform.md) § Interrupts and § DMA.
Clock-gate / soft-reset ids use the stock numbering `id = register × 16 + bit` (see the
[hardware section](https://ap30.ensui.dev/hardware/) of the AP30 documentation).

| Base | Block | Owning spec | Base | Block | Owning spec |
|---|---|---|---|---|---|
| `0x40020000` | I2S0 | [audio.md](audio.md) | `0x400F0000` | PWM0 (4 ch) | platform.md / [display_input.md](display_input.md) |
| `0x40030000` | I2S1 | [audio.md](audio.md) | `0x40100000` | PWM1 (1 ch used) | platform.md |
| `0x40040000` | I2C0 | [peripherals.md](peripherals.md) | `0x40110000` | Mailbox | [dualcore.md](dualcore.md) |
| `0x40050000` | I2C1 | [peripherals.md](peripherals.md) | `0x40120000` | WDT | platform.md |
| `0x40060000` | I2C2 | [peripherals.md](peripherals.md) | `0x40130000` | UART3 | [peripherals.md](peripherals.md) |
| `0x40070000` | SPI0 | [peripherals.md](peripherals.md) | `0x40140000` | UART4 | [peripherals.md](peripherals.md) |
| `0x40080000` | SPI1 | [peripherals.md](peripherals.md) | `0x40150000` | UART5 | [peripherals.md](peripherals.md) |
| `0x40090000` | ACODEC | [audio.md](audio.md) | `0x40160000` | GPIO0 | platform.md |
| `0x400A0000` | UART0 | [peripherals.md](peripherals.md) | `0x40170000` | GPIO1 | platform.md |
| `0x400B0000` | UART1 | [peripherals.md](peripherals.md) | `0x40180000` | CRU | platform.md |
| `0x400C0000` | UART2 | [peripherals.md](peripherals.md) | `0x50010000` | GRF | platform.md |
| `0x400D0000` | SAR-ADC | platform.md | `0x50020000` | PMU | platform.md |
| `0x400E0000` | TIMER (2 ch) | platform.md | `0x50030000` | GPIO2 | platform.md |
| `0x60000000` | DMAC1 (6 ch) | platform.md | `0x60050000` | SYNTH (MP3) | [dualcore.md](dualcore.md) |
| `0x60010000` | IMDCT36 (MP3) | [dualcore.md](dualcore.md) | `0x60060000` | SFC (SPI flash) | [storage.md](storage.md) |
| `0x60020000` | SDMMC / SDIO | [storage.md](storage.md) | `0x60070000` | LCDC / VOP | [display_input.md](display_input.md) |
| `0x60030000` | eMMC | [storage.md](storage.md) | `0x60080000-0x600BFFFF` | USB OTG (256 KiB) | [peripherals.md](peripherals.md) |
| `0x60040000` | EBC (e-ink) | — (unused on the AP30) | `0x01060000` / `0x01070000` | HIFIACC / DMAC2 | [dualcore.md](dualcore.md) |

The stock firmware references every base above that it drives as a literal [AP30]; every base and IRQ derived from its
code matches the TRM [AP30].

## [board: AP30]

### How the stock firmware divides RAM [AP30 section records]
Nothing here is required by the hardware except the vector-table position and the loader footprint (next section).

| Range | Size | Stock use |
|---|---|---|
| `0x03000000-0x03003FFF` | 16 KiB | main stack (initial SP 0x03004000, full-descending) |
| `0x03004000-0x03005A89` | 6.6 KiB | resident section (section 0) `.data`; **starts with the boot vector table**, later rebuilt in place as the live 57-entry RAM vector table ([platform.md](platform.md) § Interrupts) |
| `0x03005A8C-0x03023B43` | 120 KiB | resident section `.bss` |
| `0x03023B44-0x03048B50` | 148 KiB | overlay data/bss windows (shared by overlay groups; playback engine window 0x030360E8-0x03048B50) |
| `0x03050000-0x0307E2FF` | 185 KiB | resident section code; **starts with the runtime vector table** that the reset trampoline switches to |
| `0x03080E9C-0x0309F7CC` | 123 KiB | overlay code windows; they run past the end of SYSRAM1 into PMU-SRAM |
| `0x0309FFF0-0x0309FFFF` | 16 B | the text `NanoCRebootFlag` written by the stock reboot path just before it resets [AP30]; who reads it is unknown [?] |
| `0x01000000-0x0101FFFF` | 128 KiB | core-B codec module code (linked at 0x01000000, its vector table at offset 0) |
| `0x01020000-0x0105FFFF` | 256 KiB | core-B data; 0x01020000 receives a 0x90-byte clock-info block before core B starts; core B's RAM vector table is at 0x01022000 (also its initial SP) [AP30 codec module vector table] |

Core-B layout and lifetime: [dualcore.md](dualcore.md).

### What the IDB loader occupies while it loads the image [AP30 loader stage C; EM §2.2, §9]
* The loader's main stage keeps its stack top at 0x03090000 and its variables from 0x03088000 up [AP30: stage C vector
  table SP = 0x03090000; variables addressed at 0x03088000+].
* It runs with `VTOR` = 0x0304A000 [AP30], i.e. from a copy at 0x0304A000 (stage C is 18 KiB, so up to
  about 0x0304E800) [AP30 size; EM gives 0x0304A000-0x0304DFFF for the Echo Mini build].
* Its RAM-test strings name exactly the three ranges outside its footprint: 0x03000000-0x0304A000,
  0x03050000-0x03088000, 0x03090000-0x030A0000 [AP30].
* So **loaded sections (code + data copies, zeroed bss) must not overlap 0x0304A000-0x0304FFFF or
  0x03088000-0x0308FFFF.** Space there may be used after entry, as uninitialised (NOLOAD) memory [EM §9: their DAC ring
  and folder list sit on the loader area and are neither loaded nor cleared]. The stock sections 0-2 respect this
  [AP30 section records: highest loaded byte 0x03082C68].
* Before the loader overwrites 0x03050000 with section 0, it saves the first three words it finds there (left by the
  boot ROM) to 0x03088000 [AP30 loader]. The first word is compared with 0x30 (= 48, the PLL MHz the loader sets) [AP30
  loader; meaning "MHz" = [?], EM §2.1 says the ROM path stores the CPU frequency at 0x03050000].

## Behaviour

### Memory lifecycle across a boot
1. **Power-on:** RAM contents undefined [?]. Core B is held in reset (`SOFTRST3` bit 2 resets to 1) [TRM ch3.7].
   Whether PD_HIGH is powered at reset: `PMU_PWRDN_CON` resets to 0 (= not powered down) [TRM ch5.4]; the stock
   firmware powers it **down** early in boot and up again only for playback [AP30 stock clock / interrupt set-up and
   core-B power-up code].
2. **Loader:** copies the code and data of stage3 sections 0, 1 and 2 to their load addresses and zeroes their bss
   [AP30 loader boot path]. Nothing else is initialised for the image.
3. **Entry:** `SP` and `PC` come from the vector table at the start of section 0's data ([platform.md](platform.md)
   § Boot handoff). The stock entry code zeroes section 0's bss **again** (0x03005A8C, 0x1E0B8 bytes) before it moves
   `VTOR` to the code-side table [AP30 reset trampoline]. A kernel must not rely on the loader for anything beyond
   sections 0-2.
4. **Overlays:** everything else in the image is read from FW1 on demand by the firmware's own storage driver [AP30];
   that is policy, not hardware.

### What survives which reset
| Reset | PMU_SYS_REG0-3 | PMU-SRAM | SYSRAM / HIGHRAM | Source |
|---|---|---|---|---|
| Power cut / ~8 s Power long-press | cleared | lost [?] | lost [?] | [AP30, measured: `0x18ef` gone after the long press] |
| `SYSRESETREQ` (AIRCR 0x05FA0007) | kept | kept [EM] | not cleared by hardware [?]; the loader then overwrites its own areas and the loaded sections | [AP30, measured: loader markers survive `rk reset`] |
| WDT reset | unknown | unknown | unknown | Open question 3 |
| CRU global soft reset (`CRU_GLB_SRST_FST_VALUE` = 0xFDB9) | unknown (resets "all logic except GRF and GPIOs") | unknown | unknown | [TRM ch3.4]; Open question 3 |

### HIGHRAM access sequence [TRM ch5, ch3.7; AP30 core-B power-up code; EM §1.4]
In words: power PD_HIGH (clear `PMU_PWRDN_CON` bit 1, then wait for `PMU_PWRDN_ST` bit 1 to read 0), ungate the PD_HIGH
bus clocks (`hclk_high`, `hclk_high_matrix`, `hclk_async_brg`) and the HIGHRAM bank clocks you need, then release the
`highram0` / `highram1` / `high_matrix` / `async_brg` soft resets. Only then read or write 0x01000000-0x0105FFFF.
The stock code does this without polling the status bit [AP30]; full order and the core-B side: [dualcore.md](dualcore.md)
§ Behaviour 1.

### RAM bank gating
Gating a bank stops its clock; the stock firmware never gates SYSRAM or PMU-SRAM banks (CLKGATE5 bits 7/8 and
CLKGATE6/7 bits 0-8 are left on at boot) and gates all HIGHRAM banks whenever core B is off [AP30 boot gate values,
core-B power-down code]. Whether a gated bank keeps its contents is not stated [TRM ch12.1: "can be disabled to save power
when the corresponding address area is not used"]; treat gated banks as content-lost until tested (Open question 2).

## Interfaces (proposed, not the stock API)
* **Linker regions** (SoC layer, per board overridable):
  `ROM 0x00000000 16K` (read-only, boot ROM), `SYSRAM0 0x03000000 320K`, `SYSRAM1 0x03050000 256K`,
  `PMUSRAM 0x03090000 64K`, `HIGHRAM0 0x01000000 128K`, `HIGHRAM1 0x01020000 256K`, plus two reserved holes
  `LOADER_CODE 0x0304A000-0x0304FFFF` and `LOADER_DATA 0x03088000-0x0308FFFF` that only NOLOAD sections may use.
* **Fixed symbols:** the image vector table at 0x03004000 (first word = initial SP, second = reset handler) and the
  stage3 base 0x03050000 (section 0 code load address) ([platform.md](platform.md) § RKnanoFW image).
* **Memory-domain service** (kernel): `ram_bank_enable(region, on)` for the 32 KiB banks; `pd_high_acquire()/release()`
  with a reference count shared by core-B start/stop and any core-A use of HIGHRAM as extra RAM.
* **Persistent scratch:** reserve a small PMU-SRAM block (the top 16 bytes are used by the stock reboot path) and the
  PMU_SYS_REG0-2 words for crash logs / boot counters; PMU_SYS_REG3 belongs to the loader protocol
  ([platform.md](platform.md) § Reset and reboot paths).

## Constraints
* Total core-A RAM is 640 KiB (SYSRAM0 + SYSRAM1 + PMU-SRAM); HIGHRAM adds 384 KiB only while PD_HIGH is on, and is
  shared with whatever runs on core B [TRM ch12.1].
* Per-bank gating is 32 KiB granular; place hot code/data so idle banks can be gated, and keep the stack and vector
  table in an always-on bank [TRM ch12.1; design advice].
* Above ~150 MHz on any bus clock that feeds an SRAM, set the response-cycle bit **before** raising the clock and clear it
  only after lowering it [TRM ch12.3.1; AP30 order].
* Shared RAM between cores has no caches to maintain (Cortex-M3 has none [ARM]), but ordering does: write data, `DSB`,
  then signal the other core (mailbox) [ARM; dualcore.md].
* The 0x6000_0000 AHB peripherals are Normal memory in the default map; see Bus and timing facts.

## Open questions
1. **Is the boot ROM's handoff block at 0x03050000 documented anywhere?** The loader saves three words from there; the
   first looks like a PLL frequency in MHz. Answer: dump 0x03088000-0x0308000B from a minimal image right after entry
   (before touching that area), on a cold boot and after a soft reset.
2. **SYSRAM0 gating map:** 8 `iram` gate bits for 10 × 32 KiB. Answer: from a minimal image running in SYSRAM1, gate
   `iramN` one at a time and probe each 32 KiB of SYSRAM0 for bus faults / stuck reads; then ungate and check whether the
   contents survived (also answers "does gating keep contents" for all banks).
3. **What WDT reset and the CRU global soft reset preserve** (PMU_SYS_REG*, PMU-SRAM, GPIO2/POWERHOLD state). Answer:
   write patterns to PMU_SYS_REG0-2 and PMU-SRAM, trigger each reset, read back from the next boot of a test image
   (keep USB connected; the loader path is unaffected).
4. **Remap use:** what software uses `noc_remap` = 1 (PMU-SRAM at 0)? Stock only ever writes 0 there (crash handler,
   WDT ISR, reboot path) [AP30]. Probably for wake-up from the PMU low-power mode [?]. Answer: PMU low-power chapter
   test, together with the power spec.
5. **Does SYSRESETREQ reset peripherals or only the cores?** The stock reboot path ungates every clock, releases every
   soft reset and clears all pin muxes and pulls itself before requesting the reset, which suggests the request does not
   reset those blocks [AP30 stock reboot path; inference]. **Evidence (munix M13a R1 / R2, 2026-12-21/22):** a reboot to the
   loader with the USB block gated and in reset, its PHY suspended from the GRF, left the loader invisible on USB:
   consistent with "neither CRU nor GRF is reset". Direct answer still open: set a distinctive CRU/GRF value, request
   the reset, read it in the next image.
6. **Is PMU-SRAM really retained over a power-on reset with battery present?** Answer: pattern + long-press reset +
   readback.
7. **Peripheral bit-band alias:** write through 0x42000000 + offset to a PWM0 or TIMER register and check the effect.

## Provenance
| Fact | Tag | Where |
|---|---|---|
| RAM blocks, sizes, addresses, power domains, 32 KiB sub-blocks, gating registers | [TRM] | ch1.1, ch12.1 table 12-1, ch3.7 CLKGATE3-7 |
| Address-map columns (core B, remap 0/1), peripheral bases | [TRM] | ch2.1 fig 2-1 |
| `noc_remap` is GRF_INTER_CON0 bit 8 (ch2.1 says GRF_SOC_CON0[8]) | [TRM] | ch4 GRF_INTER_CON0 |
| SRAM response cycles, 150 MHz | [TRM] | ch12.3.1, ch4 |
| Stock response-cycle thresholds 180 / 300 MHz | [AP30] | stock PLL set-up code |
| Bit-band windows, default memory attributes, XN, no caches | [ARM] | ARMv7-M ARM B3.1, Cortex-M3 TRM |
| Stock RAM division | [AP30] | stage3 section records 0-3 |
| Reset trampoline re-zeroes bss and switches VTOR to 0x03050000 | [AP30] | stock reset trampoline |
| `NanoCRebootFlag` at 0x0309FFF0 | [AP30] | stock reboot path |
| Core-B vector table at module offset 0, RAM table and SP at 0x01022000 | [AP30] | codec module first words; core-B interrupt registration |
| Loader footprint (SP 0x03090000, VTOR 0x0304A000, vars 0x03088000, RAM-test ranges, ROM words saved) | [AP30] | loader stage C |
| Loader copy at 0x0304A000-0x0304DFFF, NOLOAD use of the loader area | [EM] | ETUDE.md §9 |
| PMU-SRAM kept across reset | [EM] | ETUDE.md §9 (log ring) |
| Loader markers survive soft reset, cleared by long press | [AP30, measured] | device tests |
| Stores to the boot ROM ignored, bus faults behind it and at 0x02000000 | [AP30 device] | munix T31 R1, T32 R1, 2026-12-29 |
