# A2.00.02 Address map, core A

> A2.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does core A ("system core") find at every address, what does an access there do, and which ranges carry
hardware meaning a kernel must respect? **Answer:** below 0x0400_0000 the five RAMs and the boot ROM (ROM at 0 under
`noc_remap` = 0, PMU-SRAM at 0 under remap = 1); PD_LOGIC APB peripherals at 0x4002_0000-0x4018_FFFF, PD_PMU APB (GRF, PMU,
GPIO2) at 0x5001_0000-0x5003_FFFF, AHB peripherals at 0x6000_0000-0x600B_FFFF, PD_HIGH blocks (HIGHRAM, HIFIACC, DMAC2) at
0x0100_0000-0x0107_FFFF, and the core-private PPB at 0xE000_0000. Every slot is 64 KiB. All RAM lies in the ARMv7-M **Code**
region, so there is no RAM bit-banding and the SRAM region 0x2000_0000-0x3FFF_FFFF is empty. Status: **SETTLED** for the map
([V] TRM fig. 2-1 + [M] T31/T32); hole behaviour beyond the tested addresses is **[U]** (A2.00.08).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020002-1 | 0x0000_0000-0x0000_3FFF: boot ROM 16 KiB when `noc_remap` = 0 (reset state; the loader leaves remap = 0); under remap = 1 a 64 KiB PMU-SRAM alias sits at 0 and 0x0309_0000 reads as "reserved" | [V] [M] | TRM-RKNanoD-1.0 fig. 2-1, ch4 · REC R0 |
| F.020002-2 | `noc_remap` is **GRF_INTER_CON0[8]** (0x5001_00C4, write-enable bit 24); TRM ch2.1 says GRF_SOC_CON0[8] — the register chapter and stock code agree on INTER_CON0 | [V] | TRM-RKNanoD-1.0 ch4 vs ch2.1 · stock-V1.7.8 |
| F.020002-3 | A store to the boot ROM (remap 0) is ignored without a fault: word, halfword, byte at 0x0000, 0x008C, 0x3FFC with the write buffer off; a word at 0x0000 also with it on; ROM unchanged afterwards | [M] | REC:T31 |
| F.020002-4 | 0x0000_4000-0x0000_FFFF (inside the 64 KiB remap window) and 0x0200_0000: read, store and buffered store end in a bus fault; a store with the write buffer on is **imprecise**, taken 6 instructions later (`adds`; the very next one if that is an `sdiv`), BFAR not valid; stores at 0x4000 and 0xFFFC answer the same way. Core A only | [M] | REC:T31 · REC:T32 |
| F.020002-5 | 0x0100_0000 HIGHRAM0 128 KiB, 0x0102_0000 HIGHRAM1 256 KiB, 0x0106_0000 HIFIACC 64 KiB, 0x0107_0000 DMAC2 64 KiB — all PD_HIGH; 0x0108_0000-0x02FF_FFFF reserved | [V] | TRM-RKNanoD-1.0 fig. 2-1, table 5-1 |
| F.020002-6 | 0x0300_0000 SYSRAM0 320 KiB, 0x0305_0000 SYSRAM1 256 KiB (PD_LOGIC); 0x0309_0000 PMU-SRAM 64 KiB (cells in PD_PMU; its port sits on the PD_LOGIC matrix); 0x030A_0000-0x03FF_FFFF reserved | [V] | TRM-RKNanoD-1.0 fig. 2-1, table 12-1 |
| F.020002-7 | Core A's RAM total: 640 KiB (SYSRAM0 + SYSRAM1 + PMU-SRAM); HIGHRAM adds 384 KiB only while PD_HIGH is powered, clocked and released, shared with core B | [V] | TRM-RKNanoD-1.0 ch12.1 |
| F.020002-8 | PD_LOGIC APB peripherals, 64 KiB each: 0x4002 I2S0, 0x4003 I2S1, 0x4004 I2C0, 0x4005 I2C1, 0x4006 I2C2, 0x4007 SPI0, 0x4008 SPI1, 0x4009 ACODEC, 0x400A UART0, 0x400B UART1, 0x400C UART2, 0x400D SARADC, 0x400E TIMER, 0x400F PWM0, 0x4010 PWM1, 0x4011 MAILBOX, 0x4012 WDT, 0x4013 UART3, 0x4014 UART4, 0x4015 UART5, 0x4016 GPIO0, 0x4017 GPIO1, 0x4018 CRU (each base = the listed upper 16 bits, lower 16 bits 0) | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020002-9 | PD_PMU APB: 0x5001_0000 GRF, 0x5002_0000 PMU, 0x5003_0000 GPIO2 | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020002-10 | AHB peripherals (PD_LOGIC): 0x6000 DMAC1, 0x6001 IMDCT36, 0x6002 SDMMC/SDIO, 0x6003 EMMC, 0x6004 EBC, 0x6005 SYNTH, 0x6006 SFC, 0x6007 LCDC (VOP), 0x6008-0x600B USB OTG (256 KiB) | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020002-11 | 0x6009_0000 (inside the USB window), labelled "DISPLAY2" by a stock routine with no callers (it writes +0x04, +0x0C), is the FIFO window of a non-existent endpoint 15, not the EBC | [V] [D] | stock-V1.7.8 |
| F.020002-12 | 0xE000_0000-0xE00F_FFFF: Cortex-M3 Private Peripheral Bus (ITM, DWT, FPB, SCS, ROM table), one copy per core; ITM writes never fault; unprivileged access to the PPB bus-faults (except STIR with CCR.USERSETMPEND = 1) | [V] [M] | v7M-ARM B3.1.1, C1.7 · ARM-DDI0337H §3.2.3 · REC:T34 |
| F.020002-13 | 0xE010_0000-0xFFFF_FFFF: Arm vendor system region, nothing documented; execution never allowed (XN by architecture) | [V] | v7M-ARM B3.1 |
| F.020002-14 | Default memory map attributes without an MPU: 0x0000_0000-0x1FFF_FFFF Code (Normal, executable: all RAM and the ROM); 0x4000_0000-0x5FFF_FFFF Device, execute-never; 0x6000_0000-0x9FFF_FFFF **Normal** (executable; write-back up to 0x7FFF_FFFF, write-through from 0x8000_0000); 0xE000_0000+ Strongly-ordered | [V] | v7M-ARM B3.1 |
| F.020002-15 | So the AHB peripherals at 0x6000_0000 (DMAC1, SD/eMMC, VOP, USB) are mapped as **Normal** memory: ordering of their register writes against later side-effect-dependent actions needs a `DSB` | [V] [D] | v7M-ARM |
| F.020002-16 | Bit-band: only 0x4000_0000-0x400F_FFFF is alias-capable (I2S0 … PWM0); PWM1, mailbox, WDT, UART3-5, GPIO0/1, CRU lie above 0x400F_FFFF and have no alias; no RAM bit-band (RAM is in the Code region); whether the peripheral alias at 0x4200_0000 is wired is untested; stock never uses alias addresses | [V] [U] | ARM-DDI0337H · TRM-RKNanoD-1.0 fig. 2-1 · wiring |
| F.020002-17 | Instruction fetches from the Code region go over ICode, data over DCode; both work from any RAM | [V] | v7M-ARM · TRM-RKNanoD-1.0 fig. 7-1 |
| F.020002-18 | One APB access costs ≈ 2 pclk periods (+ ≤ 1 hclk), i.e. ≈ 2·k core cycles when APB = hclk/k: core-A load 4.12 cycles at 48 MHz with APB = hclk/2 (2.06 pclk), 15.51 at 200 MHz with APB = hclk/8 (1.94 pclk); core-A store 3.62 / 15.50. Both points come to ≈ 80-85 ns only because pclk ≈ 24-25 MHz at both; at T-144 with pclk 36 MHz (PV-36) an access is ≈ 2/36 MHz = 56 ns = 8 core cycles (+ ≤ 1) [D]. Law and the full table: A2.02.05 | [M] [D] | REC:T10 (rows A, H8) |
| F.020002-19 | The image's boot vector table must sit at the start of section 0's data, **0x0300_4000** (the loader reads SP and PC there); the stock reset trampoline then sets VTOR = 0x0305_0000 | [V] | stock-V1.7.8 · NOTES:loader |
| F.020002-20 | While it loads the image, the stock loader occupies 0x0304_A000-0x0304_FFFF (its code copy, VTOR 0x0304_A000, stage C 18 KiB → up to ~0x0304_E800) and 0x0308_8000-0x0308_FFFF (variables from 0x0308_8000, stack top 0x0309_0000); its RAM-test strings name exactly the three ranges outside this footprint (0x0300_0000-0x0304_A000, 0x0305_0000-0x0308_8000, 0x0309_0000-0x030A_0000). Loaded sections must not overlap the footprint; NOLOAD use after entry is possible | [V] | stock-V1.7.8 |
| F.020002-21 | Before the loader overwrites 0x0305_0000 with section 0 it saves the first three words found there (left by the boot ROM) to 0x0308_8000; the first is compared with 0x30 (= 48, probably the PLL MHz) | [V] [U] | NOTES:loader · meaning |
| F.020002-22 | Stock's reboot path writes a text marker into PMU-SRAM's last 16 bytes just before reset; neither loader stage reads it; no other reader is known | [V] [U] | stock-V1.7.8 · reader |
| F.020002-23 | The 0x4000_0000-0x4001_FFFF "accesses" in stock are constants (key event words, float 2.0 = 0x4000_0000, CRU values), not a peripheral | [V] | NOTES:hardware |

**The map** (core A view, remap = 0) [V TRM fig. 2-1; M where noted]:

```
0x0000_0000  BOOT ROM 16 KiB (stores ignored [M])      | remap=1: PMU-SRAM 64 KiB alias
0x0000_4000  reserved: bus fault [M T32]               | remap=1: reserved from 0x0001_0000
0x0001_0000  reserved (untested, expected bus fault)
0x0100_0000  HIGHRAM0 128 KiB     PD_HIGH
0x0102_0000  HIGHRAM1 256 KiB     PD_HIGH
0x0106_0000  HIFIACC  64 KiB      PD_HIGH
0x0107_0000  DMAC2    64 KiB      PD_HIGH
0x0108_0000  reserved (0x0200_0000: bus fault [M T31/T32])
0x0300_0000  SYSRAM0  320 KiB     PD_LOGIC
0x0305_0000  SYSRAM1  256 KiB     PD_LOGIC
0x0309_0000  PMU-SRAM 64 KiB      PD_PMU (reserved under remap=1)
0x030A_0000  reserved .. 0x3FFF_FFFF (Arm SRAM region 0x2000_0000-0x3FFF_FFFF empty)
0x4000_0000  nothing drawn (0x4000-0x4001: constants in stock, not a block)
0x4002_0000  I2S0 .. 0x4018_0000 CRU  (PD_LOGIC APB, 64 KiB slots; bit-band alias only up to 0x400F_FFFF)
0x4019_0000  nothing
0x5001_0000  GRF, 0x5002_0000 PMU, 0x5003_0000 GPIO2   (PD_PMU APB)
0x6000_0000  DMAC1 .. 0x6007_0000 VOP, 0x6008-0x600B USB   (PD_LOGIC AHB, Normal memory attributes)
0x600C_0000  nothing
0xE000_0000  PPB (this core's SCS, DWT, FPB, ROM table)
0xE010_0000  vendor region (XN)
```



## 3. Derivation
**D1. Why there is no RAM bit-band and no FPB remap.** The Cortex-M3's SRAM bit-band region is 0x2000_0000-0x200F_FFFF with its
alias at 0x2200_0000 [V M3-TRM]; the FPB remap target must lie in 0x2000_0000-0x3FFF_FFFF [V v7M-ARM]. The TRM places no memory
there (F.020002-6). Hence neither mechanism can touch RAM. ∎ (Consequences: [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md).)

**D2. Why register writes to the 0x6000_0000 blocks need barriers.** Normal memory allows the write buffer to hold a store
while later loads proceed (v7M-ARM A3.5); a store that starts a DMA, followed by a WFI or a poll of another master's status,
may otherwise act before the store reaches the slave. On Device memory (0x4000-0x5FFF) the ordering of device accesses is
kept but completion is still not guaranteed before the next instruction. Rule R.020002-2 follows; the memory-model home is
[A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md), the write-buffer behaviour [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md).

**D3. Why remap stays 0.** Under remap = 1, address 0 is PMU-SRAM, so a NULL store really writes the crash-record RAM (F.020002-1)
and a surviving remap bit after SYSRESETREQ makes core A boot from PMU-SRAM before the loader (class R, [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md)). Under
remap = 0 NULL stores are dropped by the ROM (F.020002-3) and detectable only by a DWT watch (C-7 budget, C2.07.04 The DWT budget: four comparators, five wishes).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020002-1 | With `noc_remap` = 0, stores to 0x0000_0000-0x0000_3FFF are dropped without a fault; with `noc_remap` = 1 they land in PMU-SRAM. Nothing placed there can be written, and only remap = 0 keeps a NULL store away from the crash record, so the bit must read 0 at every entry | F.020002-1, -3; D3 | RAM 0 · code ≈ 8-12 B (one GRF read + compare at entry) · cycles ≈ 3 pclk + 2 once per boot · battery 0 [D] | NULL stores write the crash record; boot path changes | SETTLED (forced by F.020002-1, -3) | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); C2.07.05 Null and low addresses on both cores |
| R.020002-2 | The AHB blocks at 0x6000_0000+ are Normal memory by the default map: a register write there may still sit in the write buffer when a later action that depends on it runs (DMA start, WFI, a poll of another master); only a `DSB` between them guarantees the order | F.020002-14, -15; D2 | RAM 0 · code 4 B per dependent write (one `DSB`) · cycles ≈ 1 + the write-buffer drain (≤ one bus write, ≈ 2-15 cycles) per use · battery 0 [D] | action before the configuration lands | SETTLED (forced by F.020002-14, -15) | C1.01.01 The driver contract: template and the rules every driver inherits; C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams |
| R.020002-3 | Holes do not answer uniformly (some fault precisely, some imprecisely, the ROM drops stores, untested ones are [U]), so a hole cannot serve as a guard: an address check is safe only as an explicit allow-list (RAM windows, owned peripheral slots) that rejects every other address, holes included | F.020002-3, -4; [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) | RAM ≈ 8 B per allowed window · code ≈ 20-40 B · cycles ≈ 4-6 per checked pointer (one range compare) · battery 0 [D] | wild store hits a register or is silently dropped | SETTLED (forced by F.020002-3, -4); the validator design WORKING | C5.00.01 What the silicon enforces; C12.06.03 Wrap-free range checks: pointer + length against a range, without overflow, proven per check |
| R.020002-4 | While the stock loader copies the image it occupies 0x0304_A000-0x0304_FFFF and 0x0308_8000-0x0308_FFFF and reads SP/PC at 0x0300_4000: an image boots only if no loaded section overlaps that footprint and its boot vector table sits at 0x0300_4000 (NOLOAD use after entry is free) | F.020002-19, -20 | RAM: 52 KiB unusable for loaded bytes (free for NOLOAD after entry) · code 0 · cycles 0 · battery 0 (a builder/linker check) [D] | loader overwrites itself: no boot | SETTLED (forced by F.020002-19, -20) | C13.02.03 Placement contracts; C2.01.05 Core A's vector table; [B7.00.01 The RKnanoFW container](../../startup/09-images-slots-recovery/01-container.md) |
| R.020002-5 | An access to HIGHRAM / HIFIACC / DMAC2 works only while PD_HIGH is powered and its clocks run; with the domain off (also with its clock off) HIGHRAM reads return 0 and stores are lost without a fault (REC:T35, one run); with the domain on and the clock gated a stall until the watchdog is possible and open (REC:M3's hanging images were in that state; T35 did not test it) [U]. A missing power or clock never shows up as a fault (zeros, or possibly a stall), so a power-up is proven only by reading back a known non-zero value | F.020002-5, -7; [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md) | RAM ≈ 1 B (the state flag) · code ≈ 8 B per access path · cycles 2-3 per access (one load + compare) · battery 0 [D] | silent zeros / lost stores; a stall in the clock-gated case [U] | SETTLED (forced by F.020002-5, -7; REC:T35) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020002-1 | NULL pointer store, remap 0 | silently dropped by the ROM: detection only by a DWT watch | — |
| E.020002-2 | NULL store with remap 1 left by a previous image | writes PMU-SRAM (crash record) | — |
| E.020002-3 | Read past the ROM (0x4000-0xFFFF) | precise bus fault (read) | REC:T32 |
| E.020002-4 | Buffered store to a hole | imprecise bus fault several instructions later, BFAR invalid; a diagnostic build can set ACTLR.DISDEFWBUF to make it precise ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md)) | REC:T32 |
| E.020002-5 | Access to PD_HIGH addresses with the domain off / clocks gated | domain off (and clock off): reads 0, stores lost, no fault (REC:T35, one run); domain on, clock gated: a possible stall and WDT reset, open (REC:M3 run 2; not tested by T35) [U] | see [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) |
| E.020002-6 | Bit-band alias write to a block above 0x400F_FFFF (e.g. CRU) | no alias exists: the address is a hole | HU2 ([A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md)) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020002-1 | Use the loader footprint 0x0304_A000-0x0304_FFFF and 0x0308_8000-0x0308_FFFF after entry for NOLOAD buffers | RAM +20 KiB + 32 KiB of otherwise idle RAM | RAM 0 · code 0 · cycles 0 · battery 0 (a builder placement rule) | high [V stock sections respect it; S Echo Mini prior art places DAC ring and folder list there] | R.020002-4 | pending in C2.01.01 The placement table: every region's bank, role and owner |
| O.020002-2 | Shadow copies of slow / write-only registers in RAM | one APB read saved per use: ≈ 2 pclk (≈ 56 ns = 8 cycles at T-144 with pclk 36; ≈ 80 ns at pclk ≈ 25 MHz) against 1-2 cycles for an own-RAM load | RAM a few words per block · code ≈ 4 B per shadowed write · cycles +1-2 per write (the shadow store) · battery ≈ 0 | high | one owner per register | pending in C1.01.01 The driver contract: template and the rules every driver inherits |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020002-1 | PMU-SRAM crash record | NULL stores under remap 1 | record CRC fails | discard record | R.020002-1 |
| C.020002-2 | a peripheral register | wild store into an aliasing 64 KiB slot (if slots alias: HU1) | idle audit of shadows | re-init block | R.020002-3 |

## 8. Protection and security
The map is flat and shared by every agent (A2.00.01 D2). What an attacker class can reach: any native code — every address in
this table (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); DMA masters — every RAM and peripheral they reach ([A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md)); USB host — nothing directly (slave-only core,
F.020001-22 in [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md)). The PPB is the one hardware-enforced boundary (unprivileged access faults). Defence: the
allow-list validator (R.020002-3), cost one range compare per accepted pointer.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What are the three words the boot ROM leaves at 0x0305_0000? | T.02.011-D | dump 0x0308_8000-0x0308_800B from a minimal image right after entry, cold boot and after a soft reset: first word 0x30 on both | varying or zero words | whether a ROM hand-off block can be used as a hardware record source |
| Is the peripheral bit-band alias at 0x4200_0000 wired? | see [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) | | | |
| Hole behaviour beyond the tested addresses | HU1-HU4 in [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) | | | |



## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md); [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md).
- Down: C2.01.02 Core A's map: today's layout and the design's changes (core A placement map), C2.01.05 Core A's vector table (vector table), C2.07.05 Null and low addresses on both cores (null and low addresses), A0.00.03 Memory maps at a glance: both cores' address maps and the five RAMs as hardware.
- Sideways: [A2.00.03 Address map, core B](03-address-map-core-b.md) (core B), [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) (holes), [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) (bit-band), [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) (remap), [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) (ROM paths).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, REC:T31, REC:T32, REC:T34, ARM-DDI0337H, REC:T10, v7M-ARM, munix@8e4d7b4, REC:T35, REC:M3, NOTES:hardware.
