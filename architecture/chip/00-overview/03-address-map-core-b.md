# A2.00.03 Address map, core B

> A2.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does core B ("calculation core") see, how does it differ from core A's view, and what can it reach?
**Answer:** one shared map with a single difference: at address 0 core B sees a **128 KiB alias of HIGHRAM0** (its reset vector
table), followed by a reserved gap 0x0002_0000-0x00FF_FFFF, then the same cells at 0x0100_0000. Everything else — SYSRAM0/1,
PMU-SRAM, every peripheral, DMAC1, DMAC2, HIFIACC — is at the same address as for core A, and core B can read and write all of
it (no MPU, no firewall). Its private PPB (own NVIC, SysTick, SCB, DWT) is at 0xE000_0000 like core A's. It reaches PD_LOGIC
only through the asynchronous AHB2AHB bridge (5.8-9.4 core-B cycles per SYSRAM0 access at 48-100 MHz, 10.4 load / 8.7 store at
200 MHz with the response cycle; T10 rows). Status: **SETTLED** for the map ([V] TRM fig. 2-1, [M] REC:T10, REC:M3b); hole behaviour on core B's side is **[U]** (HU3).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020003-1 | Core B: 0x0000_0000-0x0001_FFFF = HIGHRAM0 alias (128 KiB, the same cells as 0x0100_0000); 0x0002_0000-0x00FF_FFFF reserved | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020003-2 | The only difference between the two cores' views is what sits at address 0; TRM ch12.1's "core 0 / core 1" RAM names are a naming and power split, not an access restriction: stock has core A write HIGHRAM (module load, file data) and DMA out of it, and core B read descriptors in SYSRAM | [V] | TRM-RKNanoD-1.0 fig. 2-1 · stock-V1.7.8 |
| F.020003-3 | Core B's reset reads SP and PC from its address 0 = HIGHRAM0's first two words; stock puts the codec module's vector table at offset 0 (modules linked at 0x0100_0000) and moves to a RAM vector table at 0x0102_2000 (also its initial SP) | [V] | stock-V1.7.8 |
| F.020003-4 | PMU-SRAM at 0x0309_0000 is visible to core B under remap 0 ("reserved" under remap 1, which is core A's remap) | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020003-5 | Peripherals are at the same addresses for both cores as far as tested: core B reaches TIMER, SARADC, mailbox and the DMAC1 line | [M] | REC:M3b |
| F.020003-6 | Core B reaches PD_LOGIC through the AHB2AHB asynchronous bridge (`hclk_async_brg` CLKGATE4 bit 12, reset `async_brg` SOFTRST3 bit 6) | [V] | TRM-RKNanoD-1.0 fig. 1-1, ch3.7 |
| F.020003-7 | Measured crossing costs (T10 rows G1/G2, G3, F1-F4; 2026-12-21/22), each with its clock: core B to SYSRAM0 8.65-9.41 cycles at core-B 48 MHz, 5.76-7.26 at 100 MHz, load 10.4 / store 8.7 at 200 MHz with the response cycle; core B to its own HIGHRAM 1.25 at 48/100 MHz, 2.25 at 200 MHz with the response cycle; APB load from core B (G3) 12.4 cycles at 48 MHz (259 ns), 12.1 at 100 MHz (121 ns); core A to HIGHRAM0/1 7.76-9.37 cycles at 48 MHz, 11.76-14.51 at 200 MHz. No row was measured at T-144 [U]. The one table of T10 rows is in A2.02.04. Inside a short loop (REC:T45): own RAM 4 cycles per load and 3 per store, a timer load 11-21 cycles, up to 8 more while core A reads the timer (A2.02.04 F.020204-10) | [M] | REC:T10 · REC:T45 |
| F.020003-8 | Core B's PPB (SCS with NVIC, SysTick, SCB; DWT; FPB; ROM table) is private: core A cannot reach core B's SCS and vice versa | [V] | ARM-DDI0337H : PPB internal to each core |
| F.020003-9 | A core-B pointer to HIGHRAM0 formed through the alias (address < 0x0002_0000) must be translated (+0x0100_0000) before core A or a DMA controller uses it; stock links modules at 0x0100_0000 for this reason | [V] [D] | NOTES:hardware |
| F.020003-10 | Null pointers on core B: address 0 plus small offsets alias HIGHRAM0's start (vector table or stack), so a null store on core B silently writes live memory unless watched | [D from F.020003-1] | — |
| F.020003-11 | Core B's own DWT compares the data addresses core B issues (it sees core B's view, not core A's) | [V] [D] | v7M C1.8 |
| F.020003-12 | The words right below the RAMs (0x00FF_FFFC for HIGHRAM0 at 0x0100_0000 on core B, 0x02FF_FFFC below SYSRAM0) lie in reserved gaps; 0x0200_0000 is measured to bus-fault on core A, the words right below the RAMs are not measured | [V] [M] [U] | TRM-RKNanoD-1.0 fig. 2-1 · REC:T31 · for the others |
| F.020003-13 | Which interrupt lines core B's NVIC sees is partly known: 6 (DMAC1), 11, 12 (mailbox A→B), 19 (TIMER0), 20 (SARADC) measured; 1 (SYNTH), 7 (IMDCT), 40 (DMAC2) implied by stock modules | [M] [V] | REC:M3b · stock-V1.7.8 |
| F.020003-14 | `GRF_CPU_ID` (0x5001_00FC) bit 0 tells the running core: 0 = core A, 1 = core B (lets one binary branch per core) | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020003-15 | `GRF_SOC_STATUS1` (0x5001_00E4): core B bit 0 sleeping, bit 1 sleepdeep, bit 2 **lockup**, bit 3 halted (debug) — core A can poll it to detect a locked-up core B | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020003-16 | Core B can write every SoC register, the CRU included (CRU `SOFTRST3` bit 1 is core A's reset); stock lets core B write the CRU (a stock core-B clock-gate routine) | [V] | TRM-RKNanoD-1.0 ch3.7 · stock-V1.7.8 |

**The map** (core B view):

```
0x0000_0000  HIGHRAM0 alias 128 KiB   (same cells as 0x0100_0000; boot SP, PC = words 0, 1)
0x0002_0000  reserved (untested on core B: HU3)
0x0100_0000  HIGHRAM0 128 KiB   own code port  (1.25 cycles at 48/100 MHz; 2.25 at 200 + response)
0x0102_0000  HIGHRAM1 256 KiB   own data port  (1.25 cycles at 48/100 MHz; 2.25 at 200 + response)
0x0106_0000  HIFIACC, 0x0107_0000 DMAC2   (local, PD_HIGH)
0x0108_0000  reserved
0x0300_0000  SYSRAM0, 0x0305_0000 SYSRAM1, 0x0309_0000 PMU-SRAM   (across the async bridge: 5.8-9.4 cycles at 48/100 MHz, 8.7-10.4 at 200)
0x4000_0000 .. 0x600B_FFFF  all peripherals, same as core A   (across the bridge: ≈ 12 cycles per APB load at 48/100 MHz)
0xE000_0000  core B's own PPB (NVIC, SysTick, SCB, DWT, FPB)
```



## 3. Derivation
**D1. Core B's free stack guard (position (a) of C-6).** Assumptions: core B's map has HIGHRAM0 directly above a reserved gap
(F.020003-1) [V]; a push below 0x0100_0000 would address 0x00FF_FFFC [D]; the gap faults (expected, F1-T14 [U]). If the dispatcher
image starts with only the two boot words and the stack grows down to 0x0100_0008, an overflow overwrites two dead words and
then faults (BusFault on the push; STKERR during exception entry). Cost: the first ~4 KiB of HIGHRAM0 become stack, not code;
core A must rewrite the boot words before every core-B start (it copies the dispatcher anyway); every stack access is a data
access on the code port (the BM-1 cost that position (b) avoids). What would break it: the gap not faulting (F1-T14 refuting).

**D2. Pointer translation.** A core-B pointer p < 0x0002_0000 denotes the cell at p + 0x0100_0000 for every other master; a
pointer ≥ 0x0100_0000 is the same for all. Hence any value core B hands to core A or a DMA descriptor is normalised or rejected
(R.020003-2). ∎

**D3. Why core B is a trusted agent only.** From F.020003-2 and -16 core B can write any byte core A can (including core A's
reset and vector table) and nothing on core A can watch it (core A's DWT sees core A's accesses only, F.020003-8/-11). Hence only
trusted code runs on core B (the trusted-core rule of the kernel design; C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help for kill, C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention for gadgets).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020003-1 | Core B can write every SoC register (including core A's reset and vector table) and core A cannot see its stores: whatever code runs on core B has the whole chip. So only trusted code may run there, and no global block (CRU, GRF, PMU, GPIO, WDT, DMAC1) may depend on core B for its state | D3; F.020003-2, -16 | RAM 0 · code 0 · cycles 0 · battery 0 in the hardware; the price is a design restriction (codecs are image code checked at build) [D] | a fault in core-B code, or core B fed by hostile files, can rewrite the whole chip (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced by F.020003-2, -16) | C3.06.01 One kernel, two cores: work reaches a core as a job with a contract; C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention |
| R.020003-2 | A core-B address below 0x0002_0000 names a different cell for every other master (boot ROM or PMU-SRAM at 0 on core A): an address core B hands to core A or a DMA descriptor is valid only after normalising it to the 0x0100_0000 form (or rejecting it) and range-checking it against the owner window | D2; F.020003-9 | RAM 0 · code ≈ 12-20 B · cycles ≈ 3-5 per pointer (compare, add, range check) · battery 0 [D] | DMA or core A reads the wrong RAM (boot ROM / PMU-SRAM at 0 on core A) | SETTLED (forced by F.020003-9); the check's placement WORKING | C3.07.17 The kernel trusts no value written from the other core; C1.01.07 DMAC2 and the HIFI accelerator |
| R.020003-3 | Only core-B code linked at 0x0100_0000 produces addresses that are the same for every master; code linked at the alias (0) leaks alias pointers into shared data. Core B still boots from the alias, so its first two words must sit at HIGHRAM0 offset 0 | F.020003-3, -9; D2 | RAM 0 · code 0 · cycles 0 · battery 0 (a link address) [D] | alias pointers leak into shared data | SETTLED (forced by F.020003-3, -9) | C3.06.07 Placement: which core a job runs on; C13.02.03 Placement contracts |
| R.020003-4 | A null store on core B writes live HIGHRAM0 (its vectors or stack) without any fault, and only core B's own DWT sees core B's addresses: null stores on core B are detectable only by one of core B's own DWT comparators | F.020003-10, -11 | RAM 0 · code ≈ 20 B (comparator set-up) · cycles 0 per access (hardware compare), ≈ 20 once per core-B start · one of core B's four comparators · battery 0 [D] | silent null stores into its stack / vectors | WORKING (comparator budget in C2.07.04 The DWT budget: four comparators, five wishes) | C2.07.05 Null and low addresses on both cores |
| R.020003-5 | Lines reach both NVICs and are level sources: a line enabled in both cores makes both race to clear one source. Each shared-peripheral line may be enabled in one core only; core B's own lines are mailbox A→B, DMAC2 and the accelerators it drives | F.020003-13 | RAM 0 · code ≈ 8 B (one NVIC_ISER write of a fixed mask) · cycles ≈ 2 once per core-B start · battery 0 [D] | both cores race on one level source | SETTLED (forced by F.020003-13) | C3.06.02 The CPU handler's dispatcher: structure, size, place in the kernel image; C3.01.01 The priority table (one table for both cores) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020003-1 | Core B null store | DWT event on core B → fault path → core A kills core B | — |
| E.020003-2 | Core B overflows its stack (position b: into the control block above) | canary check + DWT guard; silent otherwise | T.02.012-D (F1-T14, C-6) |
| E.020003-3 | Core B reads a hole (0x0002_0000, 0x0200_0000) | expected bus fault on core B | T.02.005-D (HU3, [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md)) |
| E.020003-4 | Core B reads SYSRAM while PD_LOGIC is busy with DMA | crossing cost grows with contention; no deadline < ~1 µs may depend on it | see [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) |
| E.020003-5 | Core B writes CRU SOFTRST3 bit 1 (core A reset) | core A restarts; nothing prevents it in hardware | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020003-1 | Core-B code in HIGHRAM0, data and stack in HIGHRAM1 | cycles: fetch and data on separate ports (BM-1: +0.63 cycles per same-port data access at 48 MHz avoided) | RAM 0 · code 0 · cycles 0 · battery 0 (placement only) | high [M REC:T10] | — | adopted by C3.06.07 Placement: which core a job runs on (munix@8e4d7b4 places it so) |
| O.020003-2 | Shared fields on the side of the more frequent accessor, mirror on change for the other side | cycles: a crossing per change instead of per access (6-15 cycles per poll saved, depending on the clock pair) | RAM a few words · code ≈ 8 B per mirrored field · cycles +1 crossing store per change · battery ≈ 0 | high | single writer per word | pending in C3.07.19 The shared control block |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020003-1 | core B's vectors / stack base | null store through the alias | DWT on core B (if armed) | kill + reload core B | R.020003-4 |
| C.020003-2 | core A memory or any SoC register | faulty or hostile core-B code (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | idle audit on core A (late) | kill core B, reset masters, re-init | R.020003-1 |
| C.020003-3 | a DMA transfer's source/target | alias pointer passed unnormalised | window check fails | reject | R.020003-2 |

## 8. Protection and security
Core B is equivalent to core A in reach (D3). Whatever code runs on core B has the whole chip: a hostile decode input that gains code execution on
core B has the chip (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**), and core A
cannot detect its stores at once (no cross-core DWT). Defences: core B runs only image code checked at build; codec inputs are
bounded by the readers' design (08, C11.03.01); kill = reset core B then its masters (C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help). Residual: a codec bug that
runs wild on core B reaches the whole chip; one that yields code execution = K3 (**app from storage: not reachable · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does core B fault on holes (0x0002_0000, 0x0200_0000)? | T.02.005-D | bus fault | silent value | whether core B's wild pointers fault |
| Do 0x00FF_FFFC and 0x02FF_FFFC fault? | T.02.012-D | bus fault both | silent | C-6 position (a) viability |
| Which lines reach core B's NVIC? | T.02.056-W | see [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md) | | R.020003-5 list |



## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md), [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../02-bus-matrix-and-bridges/01-topology.md) (bridge), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) (crossing cost).
- Down: C2.01.03 Core B's map: today's layout and the design's changes (core B placement), C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) (start sequence), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help (liveness and kill), C2.07.04 The DWT budget: four comparators, five wishes (DWT budget).
- Sideways: [A2.00.02 Address map, core A](02-address-map-core-a.md) (core A map), [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) (core B as a core), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md) (lines), R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1 (C-6).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, REC:M3b, REC:T10, ARM-DDI0337H, REC:T31, munix@8e4d7b4, REC:T45.
