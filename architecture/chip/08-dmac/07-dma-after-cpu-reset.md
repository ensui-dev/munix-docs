# A2.08.07 DMA after a CPU reset: stop the masters first

> A2.08.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what happens to running DMA channels when a core is reset, and what must the next code do about it? **Answer:** a DMA
controller is a separate bus master: **SYSRESETREQ restarts only core A** — the GRF and the peripheral blocks keep their registers and a DMAC1
channel and core B run on into the next image [M REC:T39], the CRU is taken to be kept too [D from M13a]; a **core-B reset** leaves DMAC2 and HIFIACC running [D]. The loader does not stop DMAC1 channels
(its MaskROM branch touches three words of channel 0 only). So every image's first instructions silence audio and **stop every bus master**
(I2S1 XFER = 0, DMAC1 ch 5 suspend → disable, all DMAC1 channels off with write-enable stores, DMAC2 reset held, SFC and EBC reset held, USB
soft reset) before any RAM is reused, and DMAC1 init pulses `sysdma_srst`; a core-B kill resets DMAC2 and HIFIACC; before a reset we cause
and before PD_HIGH off, all channels are aborted. A DMAC1 channel was measured running on over SYSRESETREQ (T.02.009-W answered); the order is kept
either way, and MUNIX's own restart now stops core B and the DMA first. Status: behaviour **[M]** (REC:T39), the CRU part [D] from [M M13a]; entry order **WORKING**; MUNIX does the reset pulse and the DMA2/SFC/EBC holds.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020807-1 | SYSRESETREQ (AIRCR = 0x05FA0004 from core A) is core A's local reset (Cortex-M3 SYSRESETn); the GRF is **not** reset (measured across MUNIX's reset request, REC:T40) and the CRU, by inference, not either (USB PHY GRF state kept across it). The CRU part rests on the M13a reboot failure (its record names this the likely cause) and on stock restoring reset values before it reboots (clocks, soft resets and pins, but not the USB PHY: its reboot into loader USB mode leaves the PHY suspended (it wakes the PHY only on its MaskROM branch), the GRF outlives the reset and the loader does not wake it, so the stock command gives a black screen and no loader on USB, a stock defect [V stock V1.7.8] + [M, device V1.8.3, 3 of 3]); stock and the loader write 0x05FA0007 (VECTRESET + SYSRESETREQ; DDI 0337G: VECTRESET in the same write may clear SYSRESETREQ). ⚠ **Can make the player unusable until reset:** after the stock command the screen stays black with no loader on USB; holding Power for about 8 s cuts the power and restarts the player. | [M REC:T40] (GRF) / [D] (CRU) / [V stock V1.7.8] + [M] (stock PHY defect) | REC:M13a · REC:T40 · stock-V1.7.8 · ARM-DDI0337G p. 8-24/8-25 |
| F.020807-2 | Peripheral registers (DMAC, MSHC, I2S, UART …) are not reset by SYSRESETREQ: one register in each of twelve blocks, every one that took its test value kept it; a DMAC1 channel kept copying and core B kept running until the next start, 417 ms later. Whether I2S keeps clocking was not watched (its register never took the test value) | [M REC:T39] / [U] (I2S, MSHC) | REC:T39 |
| F.020807-3 | Watchdog reset joins the reset tree **after** the chip-reset counter (TRM fig. 3-5: ANDed with chiprstn, then rstn_pre = "power on reset of all IP"): IP logic (peripheral registers, DMAC included) reset; CRU registers and PLL configuration [U] (T.02.010-W); CRU global soft reset (0xFDB9): "all logic except GRF and all GPIOs"; both reset peripheral registers (DMAC included): measured, after either one the DMAC1 channel's register was changed, the DMA off and core B held (what the DMA shows may be the boot ROM's and the loader's doing, not the reset alone) | [V] [D] [M REC:T39] | TRM-RKNanoD-1.0 fig. 3-5, § 3.8, ch3.4, 3.10.3 · REC:T39 |
| F.020807-4 | Core B reset = CRU SOFTRST3 bit 2 (`cal_core`): core B only; HIGHRAM contents kept; DMAC2 and HIFIACC (separate masters / slaves) are not reset by it | [V] [M] [D] | — |
| F.020807-5 | PD_HIGH power-up: the PMU sequencer asserts reset on the domain's blocks (DMAC2 included) before releasing the clamp; power-off loses all PD_HIGH state | [V] [M] | TRM-RKNanoD-1.0 fig. 5-3 p. 112 · REC:M3 |
| F.020807-6 | DMAC1 at entry per reset type: power-on → reset values; watchdog / CRU global → changed, the DMA off (measured, F.020807-3); **SYSRESETREQ → whatever the previous image left** (a foreign configuration; a channel was measured running on through the 417 ms until the next image, the loader's time included, REC:T39); MUNIX's own restart stops the DMA first (measured: the channel off, 396 ms; the copy that was cut off most likely left one wrong word at its destination, REC:T39) **MUNIX, fixed in main (e578cf4; M-215)**; PD_HIGH power-up → DMAC2 reset by the sequencer. Every observation labelled "across SYSRESETREQ" must name the AIRCR value used (0x05FA0004 vs 0x05FA0007) | [D] [M REC:T39] | REC:M13a · REC:T39 |
| F.020807-7 | The loader's MaskROM branch zeroes DMAC1 ch 0's +0x04, LLP0 and CTL0_H only, **never ChEnReg**; its normal boot path does not touch the DMACs | [V] | NOTES:loader |
| F.020807-8 | Stock never pulses `sysdma_srst` (boot table: SOFTRST1 bit 0 = 0, released); MUNIX `rk_dmac1_init` pulses it and holds SFC, EBC, DMA2 in reset first | [V] | stock-V1.7.8 · munix@8e4d7b4 (code) |
| F.020807-9 | SFC is armed by the boot ROM / loader at every boot with its IMR unmasked at reset; its reset is its only off switch; EBC likewise a hidden master: both can write memory outside any DMA-service check | [V] | — |
| F.020807-10 | Reset survival of the memories a running channel could write: SYSRAM0/1 cells survive watchdog, global reset and SYSRESETREQ (the loader re-copies its sections and zeroes bss); PMU-SRAM cells survive all but power-on (M2, M5b); HIGHRAM cells survive while PD_HIGH stays on | [M] [D] | REC:M2 · REC:M5b · REC:M3 |
| F.020807-11 | SYSRESETREQ does not stop core B: it ran on until the next start (answered); MUNIX's own restart holds it first (**MUNIX, fixed in main (e578cf4; M-215)**) | [M REC:T39] | REC:T39 |



## 3. Derivation
**D1. Why a DMA channel outlives a CPU reset.** SYSRESETREQ drives the Cortex-M3's SYSRESETn: it resets the processor (and its SCS), not
the system's other bus masters [V M3-TRM reset; D]. On this chip the CRU does not turn it into a chip reset (F.020807-1, M13a). A DMAC channel
is an autonomous state machine clocked by `hclk_dma`; with its clock on and no reset, it continues its programmed address sequence: a ring
(LLP cycle or row-4 reload) forever, a one-shot chain until BLOCK_TS of the last block [V TRM ch8; D]. The same reasoning applies to core B's
reset and DMAC2 (F.020807-4). ∎ What would have refuted it: T.02.009-W finding ChEnReg = 0 at entry (the reset reached the DMAC after all); measured instead, the channel ran on (REC:T39).

**D2. Why the entry order is "silence → stop masters → then RAM".** After SYSRESETREQ the new image (and the loader before it) reuses SYSRAM
for code, data and bss; a surviving channel writes into that RAM by its old DAR (corrupting the new image's code or data at a rate of up to
one word per few bus cycles), or an I2S ring keeps streaming whatever the new image places in the old ring (noise at the jack) [D]. RAM init
before the stop would be overwritten; a stop after the first use of the RAM may be too late. Silencing first bounds the audible damage to
the ~µs until the stores land. Order: **E1** keep POWERHOLD → **E2** silence (GPIO1_4 low until C-2) →
**E3** I2S1 XFER = 0, DMAC1 ch 5 CH_SUSP → disable; all DMAC1 channels disabled (ChEnReg = 0xFF00, write enables); DMAC2 reset asserted; SFC
reset asserted; EBC reset asserted; USB core soft reset / PHY suspend → then RAM init, then DMAC1 init with the `sysdma_srst` pulse
([A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) R.020801-2). ∎ Entry hygiene home: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md).

**D3. Why the reset pulse, not only ChEnReg = 0.** ChEnReg = 0 stops channels but leaves SAR/DAR/LLP/CTL/CFG of the foreign configuration in
place: one later stray CH_EN (or a stale-register bug) re-runs them (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked). The pulse returns every channel register to reset values
(the loader's MaskROM branch does not: F.020807-7). Cost: a few cycles plus the ~100-iteration wait MUNIX uses [V; D].

**D4. Kill of core B.** Core B's stores stop with `cal_core`; DMAC2/HIFIACC run on (F.020807-4) → assert `dma2_srst`
(SOFTRST3 bit 7) and the HIFIACC reset (SOFTRST2 bit 3); a DMAC1 channel core B armed (forbidden) would also be disabled; then reclaim.
(Home C3.07.13 Message passing between the cores, the placement equation, the revocation proof; rule here: [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) R.020802-3.)

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020807-1 | After a SYSRESETREQ (and possibly other reset kinds) bus masters keep running (F.020807-2, -6): a foreign DMA channel, I2S, DMAC2, SFC, EBC, USB and a still-running core B (with HIFIACC) can write into the new image's RAM before its RAM initialisation. The first instructions after any reset must therefore keep POWERHOLD, silence audio, stop every master (I2S1 XFER 0; DMAC1 ch 5 suspend → disable; ChEnReg = 0xFF00; DMAC2, SFC, EBC resets asserted; USB soft reset) **and assert `cal_core` + HIFIACC reset** before RAM init; this is start-up work (entry hygiene), not the kernel's | D1, D2 | ≈ 12-15 stores in the first instructions (≈ 30 pclk, < 2 µs at 24 MHz) · code ≈ 60 B [D] | a foreign channel writes into the new image's RAM or streams noise | SETTLED (conservative: holds whether or not peripherals survive; SYSRESETREQ behaviour measured: a DMAC1 channel and core B run on, REC:T39) | B3.01.02 entry hygiene (start stage); B3.02.05 bus masters and DMA |
| R.020807-2 | Only a sysdma reset pulse returns DMAC1's registers to known values after a reset that does not reset peripherals | D3; F.020807-8 | one reset pulse (≈ 100 cycles) per init [D] | stale foreign registers re-armable | SETTLED (forced by F.020807-1..-8, D1-D4) | B3.02.05; C1.01.06 |
| R.020807-3 | A reset the firmware causes passes running DMA and pin states to the next image (or the loader): channels must be aborted, DmaCfgReg = 0 and core B parked before it; a planned restart restores the CRU and the USB PHY's power-on values and, for a loader request, stops the watchdog first | D1 | ≈ 20-40 stores before a planned reset [D] | the next image (or the loader) inherits running DMA | SETTLED (forced by F.020807-1..-8, D1-D4) | B3.02.11 planned-reboot teardown; B5.01.15 door op 15 |
| R.020807-4 | A crash can happen while DMA streams audio: the panic path can stop the I2S stream and DMAC1 with direct stores and no waits; touching DMAC2 with PD_HIGH off does nothing (reads 0, stores lost), with PD_HIGH on and only its clock gated it may stall the panic handler | D2; [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) F.020802-6 | 2 stores in the panic path [D] | noise during the crash; a possible stall in the panic handler | SETTLED (forced by F.020807-1..-8, D1-D4) | C10 fault path (panic silence, a kernel duty) |
| R.020807-5 | After core B is reset, DMAC2 and HIFIACC keep their state and DMAC2 can keep writing: reclaiming core B's memory is safe only after `dma2_srst` + HIFIACC reset (and, because core B may have armed any DMAC1 channel, after every DMAC1 channel not owned by a live core-A driver is disabled); the kill sequence has one home, C3.06.08 (it never waits on core B) | D4 | ≈ 4 resets + a 6-channel disable scan per kill [D] | DMAC2 writes into reclaimed memory | SETTLED C-34 (kill in C3.06.08; its steps WORKING until T.05.110-W) | C3.06.08 core-B liveness and kill |
| R.020807-6 | A DMAC1 channel with SAR, DAR or LLI in HIGHRAM stalls when PD_HIGH goes off (A2.08.05 R.020805-3); the power-off order lives in C3.06.09 | [A2.08.05 What each DMA controller reaches](05-reachability.md) D4 | see A2.08.05 R.020805-3 [D] | stalled master | SETTLED C-34 (order in C3.06.09) | C3.06.09 power and PD_HIGH |
| R.020807-7 | A block held in reset never raises its DMA request again: a channel waiting on it waits forever | E.020801-12 | one disable + drain per block reset [D] | endless channel, half-written buffer | SETTLED (forced by F.020807-1..-8, D1-D4) | C1.01.06; B5.00.03 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020807-1 | Warm reset (SYSRESETREQ) during a running transfer / ring | the DMAC keeps running into memory the new image reuses (measured, F.020807-2) → R.020807-1, R.020807-2 | T.02.009-W: answered (REC:T39) |
| E.020807-2 | DMAC2 still running after core B's reset | writes into reclaimed memory → R.020807-5 | — |
| E.020807-3 | The loader runs while a foreign DMAC1 ring writes SYSRAM | the loader copies the image over the ring's target area; the ring may overwrite freshly loaded code before the image's entry code runs | T.02.009-W |
| E.020807-4 | SYSRESETREQ while core B runs | core B keeps running (measured, F.020807-11), writing HIGHRAM, peripherals, possibly programming DMAC2 → park core B before the reset (R.020807-3) | T.02.008-W: answered (REC:T39) |
| E.020807-5 | Watchdog reset | DMAC registers reset with the IP logic (F.020807-3); entry order still applied (harmless) | — |
| E.020807-6 | PD_HIGH powered down with DMAC2 armed | DMAC2 loses its state (reset on next power-up by the sequencer); any DMAC1 channel on HIGHRAM stalls → R.020807-6 | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020807-1 | Skip the entry ChEnReg stop after a proven power-on (PMU-SRAM signature absent) | a few stores | a misclassified reset would leave a foreign channel running | low: not worth it (the stop costs < 2 µs) | T.02.009-W | rejected by B3.01.02 (a misclassified reset would leave a foreign channel running; the stop costs < 2 µs) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020807-1 | the new image's code, data, bss in SYSRAM | a channel surviving SYSRESETREQ writes by its old DAR | self-check of the image after load ([B3.01.04 Start-stage self-check and the manifest build id](../../startup/03-start-stage/04-self-check.md)); crash | reboot via a path that stops DMA | R.020807-1, R.020807-3 |
| C.020807-2 | audio output | a surviving I2S ring streams whatever the new image writes into the old ring area (noise) | audible | silence first | R.020807-1 (E2 before E3) |
| C.020807-3 | reclaimed memory after a core-B kill | DMAC2 / HIFIACC left running | none | — | R.020807-5 |

## 8. Protection and security
A running channel left by a previous image is an arbitrary writer the new image did not program and cannot validate: after a crafted
image or a crash it can overwrite the new kernel before its first checks run (**MUNIX, not fixed**). Because only the new image's first instructions can stop it,
the stop belongs in entry hygiene, ahead of everything else but POWERHOLD and silencing (R.020807-1). The same holds for the hidden masters
SFC and EBC (armed by the boot ROM/loader) [V]. Residual: the window between reset and the image's first instructions (the loader runs
in it) cannot be protected by the image (E.020807-3); planned resets close it by stopping DMA first (R.020807-3).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): does a DMAC1 channel keep running across SYSRESETREQ? Yes: its copy still ran at the next start, 417 ms later (F.020807-2) | T.02.009-W ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)) | ChEnReg bit still set, pattern still changing (the result) | channel off (0: the reset reached the DMAC) | entry master-stop necessity: needed (kept anyway) |
| Answered 2027-01-02 (REC:T39): does SYSRESETREQ stop core B? No: it still ran at the next start (F.020807-11) | T.02.008-W ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)) | counter frozen | still counting (the result) | E.020807-4 |
| Can an in-flight bridge transfer hang the bridge at a core-B reset? | see C3.07.13 Message passing between the cores, the placement equation, the revocation proof | | | D4 |



## 10. Cross-links
- Up: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset-survival matrix), [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) (init and teardown orders), [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) (DMAC1 init), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) (DMAC2), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching).
- Down: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene), [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) (no cause register), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help (core-B liveness and kill), C3.07.13 Message passing between the cores, the placement equation, the revocation proof (kill proof), C10.03.03 DMA runaway (DMA runaway).
- Sideways: C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (stale channels, teardown), [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) (EBC), [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) (SFC), C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching (debug units survive reset), R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path (C-2).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M13a, TRM-RKNanoD-1.0, REC:M3, munix@8e4d7b4, REC:M2, REC:M5b, REC:T40, REC:T39.
