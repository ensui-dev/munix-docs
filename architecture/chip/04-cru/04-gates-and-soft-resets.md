# A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them

> A2.04.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Every clock gate and soft-reset bit of the CRU, the block each one serves, and the order in which a kernel must use them. Answer: ten
gate registers (ids 0x00-0x98, id = register × 16 + bit, 1 = clock off) and four soft-reset registers (ids 0x00-0x37, 1 = held in reset),
all write-masked; PD_PMU's own resets (PMU-SRAM, GPIO2, GRF, PVTM) live in the PMU ([A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md)). A gated block keeps its state but
**cannot answer a bus access**: with the core-B side powered and its clock gated the access may stall (REC:M3 run 2; possible, open), a gated APB block loses the store silently and returns the old value (REC:T22), and PD_HIGH-off accesses return 0 (REC:T35) [U]; a reset block holds its flip-flops at reset values while SRAM cells keep their contents. Order at
boot: needed clocks on → needed resets released → unused resets asserted → unused clocks off, then read back; per block: clock on, wait,
release reset; close: quiesce, assert reset, gate. The TRM contradicts itself on several gate numbers (use the register table) and on two
reset bits (tests). Facts SETTLED for the table, [U] for the contradicted rows; rules WORKING.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020404-1 | A clock gate is an integrated clock-gating cell (latch + AND) that stops clock edges reaching a block; the block keeps its state (flip-flops hold, SRAM cells hold) but cannot respond, so a gated slave cannot answer; what the bus then does is [U]: a possible stall, open (PD_HIGH on, `hclk_cal_core` gated, REC:M3 run 2; T35 did not test it), one silent loss seen (a gated APB store lost, the read returning the old value, REC:T22 2027-01-01) | [S] [M] | REC:M3 run 2 · REC:T22 2027-01-01 |
| F.020404-2 | A soft reset holds the block's flip-flops at their reset values while the bit is 1; SRAM cell contents are not part of the reset (SRAM macros have no reset input; TRM fig. 12-1 shows none) | [V] [D] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-3 | Gate id = register × 16 + bit, CLKGATEn at 0x80 + 4n; reset value 0 = all clocks on | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-4 | **G0**: 0 (0x00) **clk_sys_core**, 1 (0x01) **hclk_sys_core**, 2 (0x02) hclk_cal_core, 3 (0x03) **hclk_logic**, 4 (0x04) **pclk_logic**, 6 (0x06) hclk_pmu, 7 (0x07) clk_usbphy, 8 (0x08) clk_sfc, 10 (0x0A) clk_saradc, 11 (0x0B) clk_timer0, 12 (0x0C) clk_timer1, 13 (0x0D) **pclk_pmu** (PD_PMU APB), 14 (0x0E) clk_acodec | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-5 | **G1** (0x10-0x1F): 0 clk_i2s1_src, 1 clk_i2s1_frac_src, 2 clk_i2s1_out, 3 clk_i2s1, 4 clk_i2s0_src, 5 clk_i2s(0)_frac_src, 6 clk_i2s(0), 7 dclk_ebc_src, 8 clk_sdmmc, 9 clk_emmc, 10 clk_spi0, 11 clk_spi1, 12 clk_uart0, 13 clk_uart1, 14 clk_uart2, 15 clk_test | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-6 | **G2**: 0-2 clk_uart3..5 (0x20-0x22) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-7 | **G3**: 0-7 hdram0-7 = HIGHRAM1 32 KiB blocks (0x30-0x37), 8 hdram interface (0x38), 9 hclk_hifi (0x39) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-8 | **G4**: 0-3 hiram0-3 = HIGHRAM0 blocks (0x40-0x43), 8 hiram interface (0x48), 9 hclk_high (0x49), 10 hclk_high_matrix (0x4A), 11 hclk_high_dma = DMAC2 (0x4B), 12 hclk_async_brg (0x4C) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-9 | **G5**: 0 **pclk_pmu** (PMU APB bus) (0x50), 3 **pclk_grf** (0x53), 4 **pclk_gpio2** (0x54), 5 **clk24m** (0x55), 6 pmu_ram interface (0x56), 7 pmu_ram0 (0x57), 8 pmu_ram1 (0x58), 10 clk_pvtm (0x5A) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-10 | **G6**: 0-7 dram0-7 = SYSRAM1 blocks (0x60-0x67), 8 dram interface (0x68), 9 **hclk_apb_brg** (0x69), 10 hclk_usbc (0x6A), 11 hclk_sdmmc (0x6B), 12 hclk_emmc (0x6C), 13 hclk_ebc (0x6D), 14 hclk_synth (0x6E), 15 hclk_sfc (0x6F) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-11 | **G7**: 0-7 iram0-7 = SYSRAM0 gates (0x70-0x77), 8 iram interface (0x78), 9 hclk_bootrom (0x79), 10 **hclk_bus_matrix** (0x7A), 11 **hclk_ahb_brg** (0x7B), 12 **hclk_1tom_brg** (0x7C), 13 hclk_dma = DMAC1 (0x7D), 14 hclk_imdct (0x7E), 15 hclk_lcdc (0x7F) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-12 | **G8**: 0 **hclk_pmu_apb_brg** (0x80), 1 pclk_i2s0, 2 pclk_i2s1, 3-5 pclk_i2c0-2, 6-7 pclk_spi0/1, 8-13 pclk_uart0-5, 14 pclk_timer (0x8E), 15 **pclk_wdt** (0x8F) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-13 | **G9**: 0 pclk_pwm0 (0x90), 1 pclk_pwm1, 2 pclk_mailbox (0x92), 3 pclk_saradc, 4 pclk_gpio0, 5 pclk_gpio1, 6 pclk_acodec (0x96), 7 pclk_async_brg (0x97), 8 **pclk_lgc_matrix** (0x98). Bold ids in F.020404-4..-13 are those whose closing severs core A from its code, its bus, the PMU bus or the watchdog ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-14 | Reset id = register × 16 + bit, SOFTRSTn at 0xC0 + 4n; reset values 0, 0, 0, 0x4 (core B held) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-15 | **R0** (0x00-0x0F): 0 usbotg, 1 usbphy, 2 usbglb, 3 i2s0, 4 i2s1, 5 spi0, 6 spi1, 7 uart0, 8 uart1, 9 uart2, 10 bootrom, 11 **sysram1**, 12 **sysram0**, 13 lcdc, 14 imdct, 15 synth | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-16 | **R1** (0x10-0x1F): 0 sysdma (DMAC1), 1 sdmmc, 2 sdio, 3 **sysmatrix**, 4 timer0, 5 timer1, 6 saradc, 7 pwm0, 8 pwm1, 9 sfc, 10-12 i2c0-2, 13 ebc, 14 mailbox, 15 **wdt** | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-17 | **R2** (0x20-0x29): 0 high_matrix, 1 highram1, 2 highram0, 3 hifi, 5-7 uart3-5, 8 gpio0, 9 gpio1 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-18 | **R3** (0x30-0x37): 0 acodec, 1 **sys_core** (core A), 2 cal_core (core B, reset value 1), 3 **brg_to_pmu**, 5 "pmu_srst_sel" (described as "acodec software reset"), 6 async_brg, 7 dma2 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020404-19 | Resets of PD_PMU blocks live in the PMU: PMU-SRAM, GPIO2, GRF, PVTM (PMU_SOFTRST_CON) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020404-20 | Fig. 3-3's gate numbers differ from the register table (figure: SARADC G0_11, timer0 G0_12, timer1 G0_13, UART3-5 G0_13-15; table: SARADC bit 10, timer0 11, timer1 12, UART3-5 in CLKGATE2). Stock and MUNIX ids follow the table | [V] both | TRM-RKNanoD-1.0 fig. 3-5 (p. 24), § 3.8 |
| F.020404-21 | Fig. 3-4 names G6_x "hclk_sysram0_x" and G7_x "hclk_sysram1_0..9" (ten gates) where the table has CLKGATE6 dram0-7 and CLKGATE7 iram0-7 (eight each); SYSRAM0 is 320 KiB = ten 32 KiB blocks, so eight gates cannot cover it one-to-one; ch1.1 says "64KB/bank clock gating" (a third version); fig. 3-4 also swaps HIGHRAM0/1 against the table. Resolution and test live in [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) | [V] all | — |
| F.020404-22 | SOFTRST3 bit 5 is named `pmu_srst_sel` but described as "acodec software reset"; bit 0 is also ACODEC: one of them is wrong | [V] | — |
| F.020404-23 | SOFTRST1 bit 1 "sdmmc" and bit 2 "sdio": the map has an "SDMMC/SDIO" host at 0x6002 and an "EMMC" host at 0x6003. The loader pulses bit 1 (the loader's storage shutdown step, 100 µs) before jumping and the EMMC host registers were intact at image entry; stock releases bit 2 at boot and keeps bit 1 held until the card is used. Inference: bit 2 resets the EMMC host, bit 1 the SDMMC host (medium confidence). CLKSEL7 says "emmc"/"sdmmc" for the CIU clocks while fig. 3-3 says "SDMMC"/"SDIO" | [V] [M] [D] | REC:M6a |
| F.020404-24 | Reset architecture (fig. 3-5): NPOR → glitch filter → sysrstn → chip reset counter (waits for PLL lock) → chiprstn → IP reset counter → rstn_pre; `soc_wdt_rstn` joins **after** the chip reset counter: it is ANDed (through sync logic) with chiprstn, the stage that "is used to generate output clocks in CRU", and drives the IP reset counter and rstn_pre ("power on reset of all IP"). So a watchdog reset re-runs the IP reset but not the chiprstn / PLL-lock stage; whether CRU registers and the PLL configuration return to reset values after a watchdog reset is [U] (possibly kept, [D]); T.02.010-W reads APLL_CON0/1, MODE_CON, CLKSEL0 after a watchdog reset; rstn_pre does not reach PD_PMU: the GRF, GPIO2 levels and PMU_SYS_REG0-2 were measured kept across a watchdog reset and across `glb_srstn` (REC:T40, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)); `xxx_softrstn_req` and `glb_srstn` feed each block's synchroniser. Fig. 3-5 says the IP counter waits 256 cycles, fig. 3-7 / ch3.8 says 512 cycles (21.3 µs) | [V] both / [M REC:T40] (PD_PMU kept) | REC:T40 |
| F.020404-25 | Stock inserts delays after gate/reset changes (two stock delay routines, each called with 5); the TRM gives no figure for how long a synchronous reset must be held | [V] | stock-V1.7.8 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020404-26 | Gating a block's clocks while it is idle saves its clock-tree power: slow peripherals of order 10-100 µW each at 25-75 MHz APB, the unused set 0.2-2 mW; each transition costs one masked write (~2-5 APB cycles); a stray access to a gated block is lost (measured for an APB block) or may stall (the core-B side, open) instead of acting | [D/U] | — |
| F.020404-27 | Never gate while running: `pclk_wdt` (stops the watchdog), `pclk_grf`, `pclk_pmu`, `hclk_pmu`; `hclk_bootrom` only if the ROM is never read (null-pointer reads land there at munix@8e4d7b4, measured in REC:T31 and REC:T32) | [V] [D] | — |



## 3. Derivation
**3.1 Why the boot order is "clocks on → resets released → unused resets asserted → unused clocks off"** [D]: the soft
resets are synchronised to each block's clock (fig. 3-5 "sync logic"), so a block needs its clock while its reset is asserted or released;
gating before asserting reset can freeze a block mid-transfer with its bus handshake pending (an access to the gated slave is then lost or
may stall, F.020404-1). Assumptions: synchronous reset per fig. 3-5 [V]. Breaks if a block has an asynchronous reset (then order matters
less, the rule stays harmless).

**3.2 How long to wait.** A synchronous reset needs a few cycles of the block's own clock. Stock's 5 µs at the 750 kHz SARADC clock is
~4 cycles: barely enough [D]. Rule: ≥ 10 cycles of the block's slowest clock, computed from the clock tree ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)), from the 24 MHz
timer.

**3.3 Read-back catches stray writers.** With one writer per id ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)) the ten gate and four reset registers must equal the
manager's table after the boot sequence; one read of each (14 × ~80 ns ≈ 1.1 µs) proves it [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020404-1 | A block opened or closed in the wrong order freezes mid-handshake or runs released without its clock: at start every needed gate is on before its reset is released, and every unused reset is asserted before its gate goes off (MODE_CON and CLKSEL0/1 known first) | § 3.1 | RAM 0 · code ≈ 40-60 B + a table of ≈ 28 masked words (≈ 112 B) · ≈ 28 APB writes ≈ 56 pclk at start [D] | a block frozen mid-handshake; a block released without its clock | SETTLED (forced by F.020404-1..-3, § 3.1-3.3) | B3.02.02 first set-up: power domains; B3.02.05 bus masters and DMA; B3.01.07 bring-up order |
| R.020404-2 | A masked CRU store leaves no trace: a stray or mistaken gate or reset write is visible only by reading the register back | § 3.3 | RAM 0 · code ≈ 30 B · 14 APB reads ≈ 28 pclk at start [D] | a stray or mistaken masked write stays unnoticed | SETTLED (forced by F.020401-7) | B4.00.02 record checks and read-back; C10.05.03 configuration scrubbing |
| R.020404-3 | A block needs its clock running for ≥ 10 cycles of its slowest clock around a reset change (gate on → wait → release; quiesce → assert reset → gate off); a reset asserted or a clock cut mid-transfer freezes the block or leaves it half-configured | § 3.1, § 3.2 | ≈ 10 slow-clock cycles per open or close (≤ 0.4 µs at 24 MHz; longer for 32 kHz-class clocks) · code ≈ 8 B per sequence [D] | reset not taken; block frozen mid-transfer | SETTLED (forced by F.020404-1..-3, § 3.1-3.3) | B5.00.03 (every door operation that opens or closes a block) |
| R.020404-4 | A DMA channel waiting on a block's request line waits forever once the block is held in reset: the channel must be stopped before the block's reset is asserted | F.020404-2 | one channel-disable write + its drain wait before the reset (≤ one burst) [D] | the DMAC waits forever for a request that never comes | SETTLED (forced by F.020404-1..-3, § 3.1-3.3) | B5.01.05/06/07/13 (host, USB, VOP, I2S operations); C1.01.06 DMAC1 service |
| R.020404-5 | A gated RAM block cannot answer: an access to it may stall (REC:M3 run 2; open) or returns nothing useful (REC:T35: zeros, stores lost) [U]; either way a fetch of code or vectors from it fails; the banks holding the vector table and the stacks must never be gated while an exception can occur | F.020404-1 | 0 as a fact; the gating that respects it is C4.02.12's (a DMA-ownership check per gate change) [D] | DMA stalls on the bank; the next exception's vector fetch fails (stall or garbage) | SETTLED (forced by F.020404-1..-3, § 3.1-3.3) | C4.02.12 RAM bank gating; B5.01.11 door op 11 RAM gate; C2.01.07 |
| R.020404-6 | No privilege check guards the CRU: core B (which runs the hostile-file decoders) can write every gate and reset if its code stores there (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**), so core A performs core B's gate and reset changes on request; stock's core B writes the CRU itself | stock's core B writes CRU (its gate routine) [V stock-V1.7.8]; [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) | core A serves core B's HIFI/DMA2 toggles by request: ≈ one mailbox round trip (≈ 43 µs measured cross-core) per toggle [D] | core B (hostile-file decoders) reaches every gate; two writers on the CRU | SETTLED (forced by F.020401-33) | B5.01.04 door op 4 core-B start/stop/hold; C1.01.07 DMAC2 and HIFIACC |

E-GATE (builder-generated boot gate mask, drivers gate in close) is an energy rule with its home in C4.02.07 Gate masks; this document gives the
ids and the order it uses.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020404-1 | Gating a RAM block that DMA still uses | refused by the memory manager (R.020404-5) | - |
| E.020404-2 | Gating the iram block holding the vector table | refused; the next exception's vector fetch would fail (the bank may stall or return garbage) before the handler | - |
| E.020404-3 | `cru_reset(id, 1)` on a block whose DMA request is asserted | stop the channel first (R.020404-4) | - |
| E.020404-4 | SOFTRST0 bits 0-2 (USB) while connected | host sees a disconnect and the PHY reference is lost; USB driver only | - |
| E.020404-5 | hclk_bootrom gated and a null-pointer read happens | the read may stall or return garbage instead of ROM data (open); acceptable only if the fault path covers a stall (watchdog) and the DWT null watch stays armed | - |
| E.020404-6 | SOFTRST3 bit 5 pulsed while its meaning is unknown | never, until T.02.152-W (may reset the PMU: PWRDN_CON, possibly SYS_REG) | T.02.152-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020404-1 | Gate every unused block at boot from the builder's driver list (stock does, with its own masks) | 0.2-2 mW for the unused set [D/U]; a stray access is lost or may stall instead of acting | an owner table in the clock manager | medium (T.01.107-B measures it) | [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) owner table | adopted by B3.02.05 (held in reset from start) and C4.02.07 gate masks |
| O.020404-2 | Gate RAM blocks the build map leaves unused | SRAM clock power per 32 KiB block (0.01-0.5 mW each, wide [U]) | needs the SYSRAM0 gate map settled ([A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md)) | low until measured | R.020404-5 | pending in C4.02.12 RAM bank gating (needs the SYSRAM0 gate map, A2.03.03) |
| O.020404-3 | Gate hclk_bootrom and hold the bootrom reset after boot (stock holds the reset; its clock stays on) | small power; the ROM is no longer readable at run time, which removes it as a readable gadget for an attacker | null reads may stall (E.020404-5); the DWT null-store watch still works | medium | E.020404-5 covered | pending in C4.02.07 gate masks (null reads then may stall: E.020404-5; DWT null-store guard C2) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020404-1 | buffers half-written; a DMA channel left enabled waiting for a handshake | block reset while its DMA runs | channel never completes (timeout) | abort the channel | R.020404-3, -4 |
| C.020404-2 | the bus (stall) | a RAM bank or slave gated while still in use | watchdog reset [M] | reset | R.020404-5 |

## 8. Protection and security
Any store to CLKGATEn/SOFTRSTn by K3 code or a DMA descriptor can gate a RAM block, a bridge or the watchdog (bus death or silent
protection loss, [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: owner table and never-ids in the clock manager ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)), CRU window excluded from DMA
targets ([A2.04.01 CRU registers and write-mask semantics](01-registers.md) R.020401-4), read-back audit (detection). Gating and resetting the boot ROM after boot makes the ROM unreadable
and so removes a readable gadget (O.020404-3).

> ⚠ **Can make the player unusable until reset:** a gated watchdog clock or bus clock leaves a hung player that no watchdog reset ends. Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What does SOFTRST3 bit 5 reset? | T.02.152-W | after writing a mark to PMU_SYS_REG0 and a known PMU_PWRDN_CON, a 10 µs pulse of bit 5 resets the ACODEC registers and leaves the PMU untouched | PMU registers back to reset values (it is the PMU reset: add to the never set) | the never-touch set; E.020404-6 |
| Which host does SOFTRST1 bit 2 ("sdio") reset? | T.02.154-W | reading EMMC host CTYPE/CLKDIV, pulsing bit 2, reading again shows the EMMC host reset; bit 1 resets the SDMMC host | the reverse (swap the ids in munix@8e4d7b4:soc/rknanod/include/rknanod/cru.h) | the reset ids of both MSHC drivers ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md)) |
| Is SYSRAM0's gate map 8 gates for 10 blocks? | test id owned by [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) | two gates each cover two blocks, or blocks 8-9 are ungateable | each gate covers exactly one 40 KiB range | R.020404-5's never-gate set |



## 10. Cross-links
- Up: [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](../../physics/01-cmos-and-logic/04-clock-gating.md) (clock gating), [A2.04.01 CRU registers and write-mask semantics](01-registers.md) (registers), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership table), [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) (init and teardown orders), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused-blocks policy), C4.02.07 Gate masks (gate masks),
  C2.01.07 Aligning rarely live regions to 32 KiB sub-blocks (sub-block alignment), [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md), [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md).
- Sideways: [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) (sub-block gating), [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) (PMU resets), [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) (MSHC hosts), [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) (watchdog).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M3, TRM-RKNanoD-1.0, REC:M6a, stock-V1.7.8, REC:T22 2027-01-01, REC:T35 2027-01-01, REC:T40 2027-01-01.
