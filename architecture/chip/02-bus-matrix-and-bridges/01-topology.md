# A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses

> A2.02.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** how are the RKNanoD's masters, slaves, matrices and bridges wired, and which bus of each Cortex-M3 carries which
traffic? **Answer:** two AHB domains — **PD_HIGH** (core B, DMAC2; slaves HIGHRAM0, HIGHRAM1, HIFIACC, DMAC2 registers) and
**PD_LOGIC** (core A, DMAC1, the hidden masters SFC and EBC; slaves SYSRAM0, SYSRAM1, PMU-SRAM, boot ROM, the AHB peripherals at
0x6000_0000 and two AHB-to-APB bridges) — joined by **one asynchronous AHB-to-AHB bridge** that every cross-domain access uses.
Each RAM is one AHB slave port. All RAM lies in the ARMv7-M Code region, so both cores fetch (ICode) and load/store (DCode)
RAM through the same ports and the System bus carries only peripheral traffic: Arm's three-way Harvard concurrency collapses
to "separate by RAM port". Status: the two-domain shape, the single bridge, the RAM-per-port structure and the Code-region
placement are **SETTLED** [V TRM fig. 1-1, 2-1, 12-1; M]; the internal wiring behind the gate names (which matrix stage, the
`1tom` bridge, the APB-level matrix) is **[U]**, inferred from clock-gate names.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020201-1 | Two AHB domains, "PD_HIGH AHB" and "PD_LOGIC AHB", joined by one "AHB2AHB Bridge" | [V] | TRM-RKNanoD-1.0 fig. 1-1, p. 16 |
| F.020201-2 | PD_HIGH masters: core B (ICode, DCode, System), DMAC2 (masters 1 and 2); slaves: HIGHRAM0 port (128 KiB, 4 macros), HIGHRAM1 port (256 KiB, 8 macros), HIFIACC registers 0x0106_0000, DMAC2 registers 0x0107_0000 | [V] | TRM-RKNanoD-1.0 fig. 1-1, fig. 2-1, ch8.1, table 5-1 |
| F.020201-3 | PD_LOGIC masters: core A (ICode, DCode, System), DMAC1 (two AHB master interfaces, selectable per channel side by SMS/DMS/LMS), the debug AHB-AP of each core; SFC and EBC are further masters (the "hidden" ones: SFC armed by the boot ROM/loader at every boot, EBC can fetch its own frames) | [V] | TRM-RKNanoD-1.0 fig. 1-1, ch8.3 |
| F.020201-4 | PD_LOGIC slaves: SYSRAM0 port (320 KiB, 10 macros), SYSRAM1 port (256 KiB, 8 macros), PMU-SRAM port (64 KiB, 2 macros; cells in PD_PMU), boot ROM (16 KiB), the AHB peripherals 0x6000_0000-0x600B_FFFF (DMAC1 regs, IMDCT36, SDMMC, EMMC, EBC, SYNTH, SFC, VOP "vop_ahb_slave", USB), `apb_brg` → PD_LOGIC APB 0x4002-0x4018, `pmuapb_brg` → PD_PMU APB 0x5001-0x5003 (GRF, PMU, GPIO2) | [V] [M] | TRM-RKNanoD-1.0 fig. 1-1, 2-1, ch15 · REC:T10 (PMU-SRAM costs as SYSRAM0) |
| F.020201-5 | PMU-SRAM is reached at SYSRAM0's cost (load 1.24 / 2.26 cycles at 48 / 200 MHz), so its port sits directly on the PD_LOGIC matrix, not behind the PD_PMU APB | [M] | REC:T10 |
| F.020201-6 | Each RAM = one `AHB2SRAM` converter in front of all its 32 KiB macros: five independent ports (SYSRAM0, SYSRAM1, HIGHRAM0, HIGHRAM1, PMU-SRAM); the 32 KiB blocks are clock-gating units only (home: [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md)) | [V] | TRM-RKNanoD-1.0 fig. "embedded SRAM architecture" p. 261 |
| F.020201-7 | Bus-fabric clock gates by name: PD_LOGIC `hclk_bus_matrix` (G7_10, id 0x7A), `hclk_ahb_brg` (G7_11, 0x7B), `hclk_1tom_brg` (G7_12, 0x7C), `hclk_apb_brg` (G6_9, 0x69), `hclk_pmuapb_brg` (G8_0, 0x80); PD_HIGH `hclk_high` (G4_9, 0x49), `hclk_high_matrix` (G4_10, 0x4A), `hclk_async_brg` (G4_12, 0x4C); APB side `pclk_async_brg` (G9_7, 0x97), `pclk_lgc_matrix` (G9_8, 0x98). Fig. 3-4 also names `hclk_sys_matrix` and `hclk_high_pre`. Soft resets: SOFTRST1 bit 3 `sysmatrix` (0x13), SOFTRST2 bit 0 `high_matrix` (0x20), SOFTRST3 bit 3 `brg_to_pmu` (0x33), bit 6 `async_brg` (0x36) (register home: [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md)) | [V] names; [D] roles from names; [U] wiring | TRM-RKNanoD-1.0 ch3.7 CLKGATE4/6/7/8/9, fig. 3-4, SOFTRST tables |
| F.020201-8 | `pclk_lgc_matrix` = "pd_logic bus matrix pclk": an APB-level matrix, i.e. the PD_LOGIC APB is reachable from two sides (core A's `apb_brg` and the async bridge's APB side used by core B) | [U] inference from names; [M] consistent with core B reaching TIMER and UART1 (rows G3, G4) | REC:T10 |
| F.020201-9 | The PD_HIGH bus clock (`hclk_high_pre`) is derived from core B's clock `fclk_cal_core`; the PD_LOGIC matrix, SYSRAM0/1, PMU-SRAM port and the AHB peripherals' bus side run on the system hclk = core A's clock (CLKSEL0 divider 1-8 from the PLL or 24 MHz); PD_LOGIC APB `pclk_logic` = hclk / 1, 2, 4, 8 (CLKSEL1 bits 9:8; reset ÷2; munix@8e4d7b4 runs ÷8 at 200 MHz = 25 MHz, T-144 fixes pclk at 36 MHz = PV-36); the bridge is clocked by both (asynchronous crossing in each direction) | [V] [M] | TRM-RKNanoD-1.0 fig. 3-4 p. 23, ch3.3, ch3.7 · name "async_brg" · REC:T10 |
| F.020201-10 | VOP strobe timing counts hclk; WDT and TIMER count pclk (TIMER may take 24 MHz) | [M] [V] | REC:M4D · TRM-RKNanoD-1.0 ch18, ch20 |
| F.020201-11 | All RAM (0x0100_0000-0x0309_FFFF) and the boot ROM lie in the ARMv7-M **Code** region (< 0x2000_0000); nothing sits in the SRAM region 0x2000_0000-0x3FFF_FFFF | [V] | TRM-RKNanoD-1.0 fig. 2-1 · v7M B3.1 |
| F.020201-12 | Cortex-M3 buses: **ICode** = instruction and vector fetches 0x0000_0000-0x1FFF_FFFF, word-wide, *all NONSEQ*, non-bufferable; **DCode** = data and debug accesses to the same range, converts unaligned accesses into 2-3 aligned ones, carries the exclusive sideband EXREQD/EXRESPD, no lock signal; **System** = 0x2000_0000-0xDFFF_FFFF and 0xE010_0000+, priority data > fetch > debug, handles unaligned, bit-band (RMW with HMASTLOCKS) and FPB remap, instruction fetches registered (2 cycles, no back-to-back); **PPB** = NVIC, SysTick, SCB, DWT, FPB, ITM, private per core | [V] | ARM-DDI0337H · ARM-DDI0337G ch12, table A-7 |
| F.020201-13 | Arm "strongly recommends" that any external arbitration between ICode and DCode gives DCode priority | [V] | ARM-DDI0337H §12.3, §12.4 |
| F.020201-14 | Arm's intended layout ("the ideal Harvard setup"): code on ICode, literals on DCode, stack and data in SRAM at 0x2000_0000 on the System bus, so three transfers proceed at once | [V] | ARM-DDI0337H §1.5 |
| F.020201-15 | Core B sees a HIGHRAM0 alias at 0x0000_0000-0x0001_FFFF; core A sees the boot ROM (remap 0) or a 64 KiB PMU-SRAM alias (remap 1) at 0 (homes: [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md), [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md)) | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020201-16 | Each peripheral window is 64 KiB; reserved gaps answer with a bus fault on core A (0x0200_0000; boot ROM beyond 16 KiB); stores to the boot ROM are ignored without a fault (home: [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) | [V] [M] | TRM-RKNanoD-1.0 fig. 2-1 · REC:T31 · REC:T32 |
| F.020201-17 | No MPU on either core; no bus firewall, TrustZone, IOMMU or per-master filter documented | [M] [V] | REC:T0 · REC:M3 · TRM-RKNanoD-1.0 ch1-8 absence |
| F.020201-18 | Every core sees every peripheral at the same address (no address decoder gives a block to one core); the mailbox and the interrupt wiring are the only per-core differences (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V] [M] | TRM-RKNanoD-1.0 ch2 absence · REC:T34 · REC:M3b |
| F.020201-19 | The AHB peripherals at 0x6000_0000 lie in the default map's Normal (write-back, executable) region, not Device (ordering consequences: [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md)) | [V] | v7M B3.1 table B3-1 |

Picture (reconstructed; [V] elements, [U] internal routing):
```
          PD_HIGH (clock = core B's)                     |              PD_LOGIC (clock = core A's hclk)                   | PD_PMU
 core B (I, D, S) ─┐                                     |  core A (I, D, S) ─┐   debug AHB-AP (each core)                 |
 DMAC2 (m1, m2) ───┼── high matrix (hclk_high_matrix)    |  DMAC1 (m1, m2) ───┼── bus matrix (hclk_bus_matrix)            |
                   ├── HIGHRAM0 port (128 KiB)           |  SFC, EBC ─────────┤   ├── SYSRAM0 port (320 KiB)             |
                   ├── HIGHRAM1 port (256 KiB)    async  |                    │   ├── SYSRAM1 port (256 KiB)             |
                   ├── HIFIACC regs 0x0106_0000 ◄═bridge═►                    │   ├── PMU-SRAM port (64 KiB) ────────────┼─ cells
                   └── DMAC2 regs  0x0107_0000   (hclk/  |                    │   ├── boot ROM (16 KiB)                  |
                                                 pclk_   |                    │   ├── 1tom_brg? → AHB slaves 0x6000-600B |
                                                 async_  |                    │   ├── apb_brg → PD_LOGIC APB (I2S…CRU)   |
                                                 brg)    |                    │   └── pmuapb_brg → PD_PMU APB ───────────┼─ GRF, PMU, GPIO2
```



## 3. Derivation
**D1. All RAM on ICode/DCode: separation only by RAM port.** Facts: every RAM < 0x2000_0000 (F.020201-11);
ICode and DCode both cover 0x0000_0000-0x1FFF_FFFF (F.020201-12); each RAM has one port (F.020201-6). So a core's fetches and its data
accesses both target RAM through ICode and DCode, which meet at whichever RAM port they address. Arm's three-way concurrency
(F.020201-14) needs data on the System bus at 0x2000_0000, where this chip has nothing. Concurrency of fetch and data is therefore
possible only when code and data sit in **different RAMs**. This is the hardware root of the bank-role rule (home of the placement rule:
C2.00.03 Code and data separation on core A (C-4); cost model: [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md)). Breaks if: a RAM had two ports (refuted by the TRM figure) or a RAM were mapped at 0x2000_0000.

**D2. No RAM bit-banding.** The SRAM bit-band region is 0x2000_0000-0x200F_FFFF and it is empty; the peripheral
bit-band region holds I2S0..PWM0 only; DCode has no lock signal (home: [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](09-bit-band.md)).

**D3. Exception entry keeps its parallelism only across RAMs.** The vector fetch uses ICode, stacking uses DCode
(home [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)); with the vector table and the stack in different RAMs they overlap, in the same RAM they serialise on one port
(vector placement C2.01.05 Core A's vector table; test T.02.064-W). C-31 settled for the same-RAM placement (table at 0x03004000 above the main stack): the +1-3 cycles are accepted for the DWT's detection before use.

**D4. Contention is per RAM port, not per bus.** A core reaches its own RAMs without meeting the other core, except
when the other core or a DMA crosses the bridge into them. Two masters going to different slaves never wait for each other in a
multi-layer interconnect (one layer per master, one arbiter per slave port [S AMBA AHB-Lite multi-layer]); two going to the same port
are served one after the other. Consequence: every contention bound is stated per port ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md)).

**D5. One bridge for everything cross-domain.** Core A ↔ HIGHRAM/HIFIACC/DMAC2, core B ↔ SYSRAM/PMU-SRAM/all peripherals
including the mailbox, DMAC1 ↔ HIGHRAM, DMAC2 ↔ SYSRAM all use it. Its latency is the price of every inter-core interaction
([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md)); whether one direction can block the other is unknown (T.02.106-W).

**D6. AHB peripherals are Normal memory.** DMAC1, SD/eMMC, VOP and USB registers at 0x6000_0000 are not Device; the M3 does
not reorder or merge in practice, but architecturally only barriers order them (rules: [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) R.020113-3, [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md)).

**D7. Every master reaches every slave.** No MPU, no firewall (F.020201-17, F.020201-18): reachability is a software
decision only ([A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)).

**D8. The PD_HIGH bus runs on core B's clock (F.020201-9).** Hence HIGHRAM response-cycle bits follow core B's clock and SYSRAM/PMU-SRAM
bits follow core A's ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)); and gating `hclk_cal_core` or core B's clock source stops the PD_HIGH matrix itself, not only the
core ([A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020201-1 | Every timing, contention or bandwidth statement in the kernel and the builder names the **RAM port** (and domain) it concerns, never "the bus" | D1, D4 | 0 · 0 · 0 · 0 (a wording rule for budgets and analysis) | wrong bounds: collisions missed or invented | SETTLED (forced by D1, D4) | C12.03.03 bus interference (per-port bounds); C2.05.02 DMA interference on code, data and stack ports |
| R.020201-2 | A core's hot code and hot data in one RAM collide at its single port (+0.63 / +1.22 cycles per data access at 48 / 200 MHz, T10 B3); separating them needs core A code SYSRAM1, data SYSRAM0/PMU-SRAM, core B code HIGHRAM0, data HIGHRAM1 | D1; [M REC:T10 B3] | RAM 0 (bank roles, no extra bytes) · code 0 · saves 0.63 / 1.22 cycles per hot data access · battery 0; builder placement work on the host | up to ~1/3 slower load-heavy code ([A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md)) | WORKING C-4 | C2.00.03 code and data separation (C-4); C13.02.01 bank, not order; C13.02.06 hot/cold split |
| R.020201-3 | The vector fetch (ICode) and exception stacking (DCode) overlap only when the vector table and the stack being pushed are in different RAMs; in one RAM they serialise on its port (+1-3 cycles per exception) | D3 | RAM 0 · code 0 · +1-3 cycles per exception when both share SYSRAM0 (≈ 0.02 % of core A, the price C-31 accepted) · battery 0 | +1-3 cycles per exception (T.02.064-W) | SETTLED C-31 (option (a): same RAM accepted for detection before use; BM-13 amended) | C2.01.05 core A's vector table; C2.07.04 DWT budget (sealed window) |
| R.020201-4 | Gating a bus-fabric clock or asserting a fabric reset (F.020201-7) outside the PD_HIGH power sequence has an unmeasured effect on every access behind it [U]: a stall until the watchdog is possible (the open stall case on this chip is PD_HIGH on with `hclk_cal_core` gated: REC:M3's hanging images, where HIGHRAM stores never completed; T35 did not test it), silent loss is what the block-level tests showed (REC:T35 2027-01-01, REC:T22 2027-01-01); either way the set-up owner of those CRU bits must refuse such writes (mechanism [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md), class "bus death" [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | F.020201-7; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md) | RAM 0 · code ≈ 8 B (one mask test per CRU write) · 1-2 cycles per CRU write · battery 0 | a frozen system until the watchdog [U], or every access behind the gate silently lost (reads 0 or old values) | SETTLED (forced by F.020201-7 and A2.02.07) | B5.00.03 register-ownership table of the door; C4.02.08 PD_HIGH policy |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020201-1 | Both cores cross the bridge in opposite directions at once (A → HIGHRAM, B → SYSRAM) | deadlock would need a shared resource held while waiting for the other; bridge internals undocumented; watchdog covers it until tested | T.02.106-W |
| E.020201-2 | A fabric clock or reset (F.020201-7) gated/asserted | every access behind it is lost (reads 0 or the old value) or stalls [U: fabric gates untested; block-level tests saw loss, REC:T35 / REC:T22; the possible stall, open, is REC:M3's PD_HIGH-on, clock-gated case] | — |
| E.020201-3 | Core B's pointer 0x0000_0xxx handed to core A or a DMA | on core A it is the boot ROM, not HIGHRAM0: translate (+0x0100_0000) first | — |
| E.020201-4 | Debugger attached (AHB-AP) | full master, lowest priority on the core's buses; reading a FIFO register consumes data | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020201-1 | Hot/cold code split so each core's hot code is in its code RAM (home C13.02.06 The builder's hot/cold split) | removes +0.63 / +1.2 cycles per data access in hot code that today runs from the data RAM | a profile + linker sections; layout change needs a device run | [D] from [M] B3 | R.020201-2 | adopted by C13.02.06 hot/cold split (R.020201-2); price: RAM 0 · code 0 (placement only) · −0.63 / −1.22 cycles per hot data access · battery: fewer cycles |
| O.020201-2 | Use PMU-SRAM as a fifth, independent port for DMA buffers (it sits on the PD_LOGIC matrix at SYSRAM0 speed, F.020201-5) | DMA traffic off both core-A ports | 64 KiB, 98 % full at munix@8e4d7b4 (not re-checked) | [M] T10 R3 | — | pending in C2.05.02 DMA interference (PMU-SRAM as a DMA port); price: up to 64 KiB of PMU-SRAM (98 % used) · 0 code · removes DMA slots from SYSRAM0/1 · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020201-1 | the whole system's progress (if the fabric stalls [U]), or every access behind the gate (silently lost: reads 0 or the old value) | gating a bus-fabric clock or resetting a fabric block (F.020201-7) | a stall: the watchdog (it counts pclk, which these gates don't stop if `pclk_logic` and `pclk_wdt` stay on) [D from TRM ch20, fig. 3-4]; a loss: read-back of a known non-zero value | watchdog reset; re-set-up | CRU access only through the kernel's function with a deny-list of fabric bits (one mask test per write) |

## 8. Protection and security
The topology gives no separation: every master in both domains reaches every slave through the matrices and the one bridge
(F.020201-17/18, matrix in [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)). The only hardware-private units are each core's PPB (NVIC, SCB, SysTick, DWT, FPB).
Hidden masters (SFC, EBC) exist on the PD_LOGIC matrix and can write memory outside any DMA check: held in reset from the first
instructions (C1.01.21 Unused blocks: the keep-off policy and the reasons, [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md)). A compromised core B reaches SYSRAM, the APB (CRU, PMU, GRF) and DMAC1 through the bridge:
whatever runs on core B reaches the whole system: a core-B compromise is a whole-system compromise (C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). Residual: none of this can be closed in hardware.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Opposite-direction crossings at once (core A 10^7 loads/stores on HIGHRAM1, core B 10^7 on SYSRAM0, WDT + step mark) | T.02.106-W ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md)) | completes; each side ≤ alone + 30 % | a hang → serialise cross-domain traffic in the kernel | E.020201-1 |
| Vector table in the same RAM as the stack | T.02.064-W ([A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)) | +1-3 cycles | no difference → R.020201-3 cost is 0 | R.020201-3; C-31's price |
| USB OTG as a bus master | answered: slave-only, GHWCFG2[4:3] = 0 read on one unit [S] (NOTES:specs; not in the hardware notes; no kernel record) | — | — | USB traffic is core-A load ([A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)) |



## 10. Cross-links
- Up: [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite), [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](../../physics/04-buses-and-signals/02-apb.md) (APB), [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md) (single-port arbitration), [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) (SoC overview), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) (clock domains).
- Down: A0.00.02 SoC and board at a glance: one line per chip and per block (SoC at a glance), C2.00.03 Code and data separation on core A (C-4) (code and data separation), C2.01.05 Core A's vector table (vector table), C13.02.06 The builder's hot/cold split (hot/cold split), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (gadgets).
- Sideways: [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md) (masters × slaves), [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) (arbitration), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) (crossing cost), [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md) (APB cost), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md) (hang on gated target), [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) (the five RAMs), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate and reset ids), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (memory model), R1.01.04 C-4 Code and data in the same RAM (C-4).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, REC:M4D, ARM-DDI0337H, REC:T31, REC:T32, REC:T0, REC:M3, REC:T34, REC:M3b, munix@8e4d7b4, ARM-DDI0337G, REC:T35 2027-01-01, REC:T22 2027-01-01, NOTES:hardware, NOTES:specs.
