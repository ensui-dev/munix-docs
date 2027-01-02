# A2.04.07 Stock V1.7.8's CRU settings, decoded

> A2.04.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

What the Hidizs V1.7.8 firmware does to the CRU, decoded, so that MUNIX knows what the field-proven state is and what not to copy.
Answer: stock writes all ten gate and four reset registers in bulk at boot (most unused blocks gated and held, including the **boot ROM held
in reset**), opens blocks through its gate and reset routines with ~5 µs delays, runs a requirement-table clock policy (PLL ≤ 450 MHz,
core A ≤ 200, APB ≤ 75, core B ≤ 450 MHz; at or below 24 MHz from the crystal divider down to 375 kHz), switches the PLL with an unbounded
lock poll, does **read-modify-write on CLKGATE7** (a race) and lets **core B write the CRU directly**. Facts SETTLED ([V] stock image); the items not to copy are WORKING rules of [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md) and [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020407-1 | The stock start-up routine (clock and interrupt set-up, with the default-gate and default-reset writes inlined) writes CLKGATE0-9 and SOFTRST0-3 in bulk | [V] | stock-V1.7.8 |
| F.020407-2 | The stock gate routine (id, on) and reset routine (id, assert): masked write + a 5 µs delay loop; **group 7 is done read-modify-write** | [V] | stock-V1.7.8 |
| F.020407-3 | The stock PLL, slow-mode and core-divider routines write APLL_CON0-2, MODE_CON, CLKSEL0/1 (frequency changes) | [V] | stock-V1.7.8 |
| F.020407-4 | MODE_CON bit 5 (ACODEC PLL select) is set from the stock I2S initialisation; the I2S clock and master-clock-source routines write CLKSEL3/4 | [V] | stock-V1.7.8 |
| F.020407-5 | The UART clock routine writes CLKSEL9-12; the card-host pin/clock, divider and gate routines write CLKSEL7 and CLKGATE1; an SPI frequency routine writes CLKSEL8 (dead code on the AP30 as far as known); the timer-rate routine writes CLKSEL2; the SARADC divider routine writes CLKSEL6 | [V] | stock-V1.7.8 |
| F.020407-6 | The USB PHY reset routine and the reboot routine write SOFTRST0/1 and CLKGATE0/1 (PHY reset; reboot clean-up); the loader's storage shutdown step pulses SOFTRST1 bit 1 | [V] | stock-V1.7.8 |
| F.020407-7 | Core B's gate and reset routines (present in every codec module) write CLKGATE0.. / SOFTRST0.. with a computed index: **core B writes the CRU directly** (HIFI / DMA2 gates and resets) | [V] | stock-V1.7.8 |
| F.020407-8 | A data table in the stock image lists CLKSEL2, STCLK_CON0/1, GLB_SRST_FST_VALUE, GLB_CNT_TH addresses; never written | [V] | stock-V1.7.8 |
| F.020407-9 | **Default gates** (1 = off), decoded from the stock image's constant pool: G0 mask 0x7FFF / value 0x1FA4 → off: hclk_cal_core, clk_usbphy, clk_sfc, clk_saradc, clk_timer0, clk_timer1 (+2 reserved bits); G1 = 0xCF9F → off: i2s1 src, frac, out and clk, i2s0 src, ebc, sdmmc, emmc, spi0, spi1, uart2, test; on: i2s0 frac src, clk_i2s(0), uart0, uart1; G2 = 7 → uart3-5 off; G3 = 0x3FF → all HIGHRAM1 blocks, interface, hifi off; G4 = 0x1FFF → all HIGHRAM0, high bus, DMAC2, async bridge off; G5 mask 0x07EF / value 0x0606 → pvtm off, PMU-SRAM on; G6 = 0xEC00 → usbc, sdmmc, ebc, synth, sfc off, all SYSRAM1 on, emmc on; G7 = 0x4000 → imdct off, everything else on; G8 = 0xFCFE → i2s, i2c, spi, uart2-5, timer, wdt pclks off, uart0/1 and the PMU bridge on; G9 = 0x0004 → mailbox off | [V] [D] + decoding | stock-V1.7.8 |
| F.020407-10 | **Default resets** (1 = held): R0 = 0xE67F → usb otg/phy/glb, i2s0/1, spi0/1, uart2, **bootrom**, lcdc, imdct, synth held; R1 = 0xFE32 → sdmmc, timer0/1, sfc, i2c0-2, ebc, mailbox, wdt held, while sysdma, sdio, sysmatrix, saradc, pwm0/1 run; R2 = 0x00FF → PD_HIGH resets and uart3-5 held, gpio0/1 run; R3 = 0x00D4 → cal_core, async_brg, dma2 held | [V] [D] | stock-V1.7.8 |
| F.020407-11 | Stock holds the **boot ROM in reset** after boot and releases blocks only when a driver opens them | [V] [D] | stock-V1.7.8 |
| F.020407-12 | Stock clock policy: a requirement table of 36 "module" ids, each with six targets (PLL, system core, system bus, APB, core B, core-B bus); active modules' targets are **added**, then clamped: floors 96 MHz on the first four (except in the idle state), caps PLL 450, system core 200, system bus 200, APB 75, core B 450 MHz | [V] | stock-V1.7.8 |
| F.020407-13 | Examples (PLL/sys/bus/APB/coreB/coreB-bus, MHz): 2 base system 96/96/96/96/0/0 and 3 UI/display 200/200/200/75/0/0 (both on from boot); 0x1A pictures / e-book / cover art 450/200/200/75/0/0; 0x1E library rebuild and favourites 400/200/200/75/0/0; 0x23 file-system work 450/200/200/75/450/450; 0x1F USB VBUS service 400/200/200/75/400/400; 4 USB audio 48 MHz flat; 5-22 decoding profiles with core B at 300-480 MHz | [V] | stock-V1.7.8 |
| F.020407-14 | Configuration derivation: the smallest PLL frequency that both core targets divide (dividers 1-8, VCO search up to 1.6 GHz); core clocks = PLL/divider; bus = core; APB = bus/2^n (n ≤ 3) not above its target. With only the boot modules: PLL 200 MHz, core A 200 MHz, APB 50 MHz (the values a community firmware reads back on the sibling Echo Mini player [S]). At or below 24 MHz the code runs from the crystal through the MODE_CON divider, down to 375 kHz | [V] [S] | stock-V1.7.8 · EXT-echo-mini-newfw-ETUDE |
| F.020407-15 | Boot path: 48 MHz at image entry → 96 MHz → 200 MHz (VCO 400 MHz, APB 50 MHz); the VOP bus timing is set before the switch, and the lock wait runs with interrupts off and no timeout handling | [V] [M] | stock-V1.7.8 · REC:T0 |
| F.020407-16 | Stock sets the SRAM response cycles at ≥ 180 MHz (system side) and ≥ 300 MHz (core B), before raising the clock; both thresholds are above the TRM's ~150 MHz (register detail in [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) | [V] | stock-V1.7.8 |
| F.020407-17 | Stock runs core B up to 450 MHz (decoding profiles ask for up to 480; the cap is 450), above 300 MHz, the TRM's SRAM figure with the response cycle | [V] | stock-V1.7.8 · TRM-RKNanoD-1.0 ch12.3.1 |
| F.020407-18 | Stock's frequency-change protocol suspends DMAC1 ch 0-4 (polling up to 800 times), tells core B, keeps the I2S channel running, re-times SysTick to 10 ms and re-derives card and LCD timings | [V] | stock-V1.7.8 |



## 3. Derivation
**3.1 The RMW race in the stock gate routine, group 7** ([A2.04.01 CRU registers and write-mask semantics](01-registers.md) § 3.1): CLKGATE7 is masked, so a read-modify-write adds nothing but a
window in which another writer's update (stock's own core B writes the CRU, F.020407-7) is undone when the write's mask covers that bit.
Harmless in practice only because core B writes other groups (G3/G4 HIFI, DMA2) and RAM gates rarely change. MUNIX uses pure masked
stores.

**3.2 What the defaults say about the boot ROM and unused masters** [D]: SFC and EBC clocks gated and their resets held, boot ROM
held in reset, and IMDCT gated although stock *uses* IMDCT36 and SYNTH for MP3: it gates them by default and
opens them when a decoder needs them (F.020407-11). So the stock default is "closed unless opened", the same principle as the
unused-blocks policy (C1.01.21 Unused blocks: the keep-off policy and the reasons), but the table itself reflects stock's driver set, not MUNIX's.

**3.3 Thresholds** (detail in [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)): 180 MHz on the system side leaves a 150-180 MHz gap in which stock would run without the
response cycle; stock's steps (96 → 200 MHz) never land there, so it is a latent margin bug, harmless in practice.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020407-1 | Stock's default gate and reset masks (F.020407-9, -10) describe stock's driver set, not any other firmware's: blocks another firmware needs may be held there, and stock-only blocks may be running | § 3.2 | 0 as a fact; the builder generates the table from the driver list (≈ 112 B of masked words) [D] | blocks MUNIX needs left held, or stock-only blocks left running | SETTLED (forced by F.020407-9, -10) | C13 builder (gate/reset table from the driver list); B3.02.05 bus masters and DMA held in reset |
| R.020407-2 | Stock's field-proven behaviours include defects (RMW of CLKGATE7, core B writing the CRU, an unbounded lock poll with interrupts off, response-cycle thresholds above the TRM): being field-proven does not make them safe to copy | F.020407-2, -7, -15, -16 | 0 [D] | races, a hostile core B reaching every gate, a boot hang on a PLL fault, silent SRAM errors at 150-180 MHz | SETTLED (forced by F.020407-2, -7, -15, -16) | B5.00.07 precedents taken apart (stock as a precedent) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020407-1 | MUNIX entered by SYSRESETREQ from a stock image (or vice versa) | the CRU holds the previous firmware's state (not reset by SYSRESETREQ [D from REC:M13a]); full rewrite at entry; before rebooting into stock, restore the power-on state (stock assumes it): the CRU's TRM reset values, and for the GRF the values read after a power-on, which differ from the TRM in four USB registers ([A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-24) | REC:T40 |
| E.020407-2 | Stock idle state at ≤ 24 MHz from the crystal divider (down to 375 kHz) | a MUNIX image entered from there starts slow; its first set-up must not assume 48 MHz | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020407-1 | Hold the boot ROM in reset (stock does) and also gate hclk_bootrom after boot | small power; the ROM unreadable at run time (no ROM gadget for an attacker) | null reads may stall ([A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md) E.020404-5) | medium | DWT null watch armed | pending in C4.02.07 gate masks and C2 (null-read stall vs the DWT null-store guard) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020407-1 | a gate bit written by core B (stock) | the CLKGATE7 RMW race (§ 3.1) | none in stock | - | not copied (R.020407-2) |

## 8. Protection and security
Stock gives core B, which runs the codecs that parse hostile files, direct CRU access (F.020407-7): a compromised or faulty stock decoder reaches
every class of [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md). MUNIX removes it (core B has no CRU access; requests go through core A). Stock's bootrom-held-in-reset
default makes the ROM unreadable and so removes it as a read gadget (O.020407-1).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| None local: stock behaviour is read from the image. The thresholds' consequences (C-3) are tested under [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) / C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back | - | - | - | - |



## 10. Cross-links
- Up: [A2.04.01 CRU registers and write-mask semantics](01-registers.md), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md).
- Down: [A2.00.14 What stock V1.7.8 does with each block](../00-overview/14-stock-behaviour-per-block.md) (stock behaviour per block).
- Sideways: [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response-cycle thresholds), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused-blocks policy), R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it, C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler (core-B clock).

Findings in today's code live in: no owner table for gate/reset ids, no guard against usb480m and no clock-death guard in the API (the response-cycle threshold is fixed at 150 MHz in munix@8e4d7b4) **MUNIX, not fixed**; a lock timeout that must be fatal to the caller's plan (**MUNIX, partly fixed**).


## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): stock-V1.7.8, REC:T0, TRM-RKNanoD-1.0, REC:T40.
