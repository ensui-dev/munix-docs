# A2.08.05 What each DMA controller reaches

> A2.08.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** which memories and registers can each DMA controller read and write, and what does that force on placement and
protection? **Answer:** **DMAC1** reaches SYSRAM0, HIGHRAM0, HIGHRAM1 and PMU-SRAM in both directions from both masters (measured),
SYSRAM1 by inference (same bus), APB and AHB peripherals (I2S1 TXDR and the VOP are written in every playback / frame), and probably its
own registers; the PMU bus (GRF, PMU, GPIO2) is untested. **DMAC2** certainly reaches HIGHRAM0/1 and HIFIACC; SYSRAM and peripherals
through the bridge are likely but untested. **Neither** reaches a core's private SCS (NVIC, SCB, SysTick, DWT, VTOR sit on each core's PPB)
nor can write the boot ROM. A DMA into a hole gets an error; into PD_HIGH while it is off, zeros and lost stores for core accesses (REC:T35) and an untested outcome for DMA. So for protection both controllers are
treated as reaching **everything** except the PPB; for design use only measured paths count. Status: DMAC1 RAM reach **SETTLED** [M];
SYSRAM1 **[D]**; PMU bus, self-programming, DMAC2 beyond PD_HIGH **[U]** (T.02.205-W, T.02.255-W, T.02.256-W, T.02.258-W).

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020805-1 | DMAC1 reaches **all of SYSRAM0, HIGHRAM0, HIGHRAM1 and PMU-SRAM**, both directions, with every pair of its two AHB masters (64 copies) | [M] | REC:M3b |
| F.020805-2 | DMAC1 reach of **SYSRAM1**: not in the M3b matrix; same bus as SYSRAM0 | [D] | — |
| F.020805-3 | DMAC1 writes APB peripherals: I2S1 TXDR (0x4003_0024) is written by DMA in every playback; AHB peripherals: the VOP MCU data register (0x6007_002C) in every display frame; any APB address can be an M2M target | [M] [D] | — |
| F.020805-4 | Stock reads HIGHRAM1 by DMAC1 (the GETBUFFER PCM copy); [EM]: PMU-SRAM ring (RECHO) and HIGHRAM1 | [V] [S] | stock-V1.7.8 · EXT-echo-mini-newfw-ETUDE |
| F.020805-5 | DMAC1 reach of the **PMU bus** (GRF 0x5001, PMU 0x5002, GPIO2 0x5003): untested | [U] | — |
| F.020805-6 | DMAC1 reach of **its own registers** (self-programming through an M2M into 0x6000_xxxx): derived possible, untested | [D] [U] | — |
| F.020805-7 | The cores' private SCS (0xE000_0000-0xE00F_FFFF: NVIC, SCB, SysTick, DWT, FPB, VTOR) is **not** reachable by any DMA: it sits on each core's internal PPB, accessible only to the processor and its debug port | [V] | ARM-DDI0337H ch2 · v7M-ARM B3.1 |
| F.020805-8 | The boot ROM is not writable: CPU stores ignored [M T31]; DMA writes ignored [D]; reads return ROM | [M] [D] | REC:T31 |
| F.020805-9 | DMAC2 is a master on the PD_HIGH bus (fig. 1-1 p. 16); that bus has the bridge to PD_LOGIC; core B itself crosses it (measured loads/stores to SYSRAM0, TIMER, UART1) → DMAC2 to SYSRAM "should work, slowly" | [V] [M] | TRM-RKNanoD-1.0 fig. 1-1 p. 16 · REC:T10 (rows G1-G4, core B's crossings) · untested |
| F.020805-10 | DMAC2 reaches HIGHRAM (stock FLAC/ALAC/APE streams in HIGHRAM, 0x0103xxxx addresses) and HIFIACC's FIFOs (+0x40 / +0xA0) | [V] | stock-V1.7.8 |
| F.020805-11 | Whether DMAC2 decodes core B's HIGHRAM0 alias at 0 is unknown | [U] | — |
| F.020805-12 | No MPU on either core, **no bus firewall, TrustZone or IOMMU** documented; no SoC block documents a check by master or privilege (documented: no per-block check), and on the device no block refused an unprivileged read [M REC:T34] **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** (whether any slave decodes HPROT[1] is unknown) | [M] [V] [U] | REC:T0 · REC:M3 · REC:T34 · TRM-RKNanoD-1.0 (absence: searched, not found) · HPROT (T.02.108-W) |
| F.020805-13 | USB OTG is **slave-only** (GHWCFG2[4:3] = 0 read on one unit; the read has no kernel record): not a DMA master; the TRM's "internal DMA logic" sentence is wrong for this build | [S] [V] | NOTES:specs (GHWCFG2 read; not in the hardware notes) · TRM-RKNanoD-1.0 contradiction |
| F.020805-14 | Other bus masters that write memory on their own: SFC (armed by the boot ROM / loader at every boot, IMR unmasked at reset) and EBC; the SD/EMMC hosts and the VOP are slaves fed by DMAC1 | [V] [M] | TRM-RKNanoD-1.0 ch25 (SFC_AHB_MST; SFC_DMATR / SFC_DMAADDR) · TRM-RKNanoD-1.0 ch24 ("AHB master for frame data transfer (DMA)") · REC:T0 |
| F.020805-15 | Speeds by endpoint, 48 MHz, 1,024 words: PMU-SRAM ↔ SYSRAM0 47-67 µs (2.2-3.1 cycles/word); SYSRAM0 → SYSRAM0 66-92 µs (3.1-4.3); HIGHRAM0 198-231 µs (9.3-10.8); HIGHRAM1 222-257 µs (10.4-12) | [M] | REC:M3b |
| F.020805-16 | With core B loading HIGHRAM1 at 35 MB/s, DMA copies there got 8-12 % slower; in HIGHRAM0 (core B's code RAM) 32-38 % slower | [M] | REC:M3b |
| F.020805-17 | The audio ring ran clean at 192 kHz from HIGHRAM1, PMU-SRAM and SYSRAM0 under 35 MB/s core-B load (I2S FIFO minimum 16 of 32) | [M] | REC:M3b |
| F.020805-18 | A transfer crossing a RAM boundary (SYSRAM0 → SYSRAM1 at 0x0305_0000) is legal: the matrix routes each beat, the port changes mid-transfer; crossing the end of PMU-SRAM (0x030A_0000) hits a reserved gap → DMA error | [D] | — |
| F.020805-19 | PD_HIGH off (or its clocks gated) while DMAC1 has a channel on HIGHRAM, or DMAC2 runs: DMAC1 stalls, bus-errors or writes into nothing on HIGHRAM [U: DMA untested]; core A's own HIGHRAM accesses with PD_HIGH off return 0 and lose stores (REC:T35 2027-01-01, no stall); a stalled channel would hold its master; the emulator models a stall | [E] [M] [U] | REC:T35 2027-01-01 · REC:M3 run 2 · the emulator |
| F.020805-20 | PD_HIGH contents: lost after ≥ 10 ms power-off (all 12 banks); kept with clocks gated (1 ms tested) | [M] | REC:M3 |



## 3. Derivation
**D1. The reachability matrix.**

| Master ↓ / target → | SYSRAM0 | SYSRAM1 | PMU-SRAM | HIGHRAM0/1 | APB (CRU, WDT, mailbox, GPIO0/1, I2S, …) | PMU bus (GRF, PMU, GPIO2) | AHB periph. (DMAC1 regs, MSHC, VOP, USB) | DMAC2 regs, HIFIACC | own SCS / PPB | boot ROM |
|---|---|---|---|---|---|---|---|---|---|---|
| DMAC1 | yes [M] | yes [D] | yes [M] | yes [M] | yes [M I2S; D rest] | ? [U T.02.205-W] | yes [M VOP]; own regs [D, T.02.255-W] | via bridge [D] | no [V] | read only [M/D] |
| DMAC2 | via bridge [I, T.02.256-W] | same [I] | same [I] | yes [V] | likely [D] | ? | likely [D] | yes [V] | no [V] | read only [D] |

**D2. Protection reads the matrix pessimistically, design optimistically.** A DMA-reach question matters in two opposite ways: for
*protection* a possible path must be assumed open (the validator and confinement must exclude every peripheral range and every RAM the
requester does not own, whether or not the DMAC can actually reach it: costing one range compare); for *design use* only measured paths
may carry product data (a buffer placed where DMAC2 might not reach fails in the field). So: protection = "everything except the PPB and
ROM writes"; design = F.020805-1 plus tested additions [D]. This is why the open tests below change no protection rule, only what designs
may use.

**D3. Placement consequences.**
* PCM ring in **HIGHRAM1** (the producer core B writes at 1.25 cycles/store vs 6-9 across the bridge; the DMA reader barely cares: 0.4 % of a
  port at 192 kHz): measured clean [M]. Fallback PMU-SRAM (measured clean).
* Input ring in HIGHRAM1, filled by DMAC1 from the card FIFO or a staging buffer (one crossing per word, no double handling).
* Storage sector buffers: **PMU-SRAM** if room, else SYSRAM0, not SYSRAM1 (card DMA writes would steal 2.5-10 % of the code port's slots).
  MUNIX's card reads into PMU-SRAM / HIGHRAM0 by DMA await T.04.113-W (home C2.05.01 DMA straight into the consumer's ring).
* LLIs in kernel RAM in SYSRAM0 / PMU-SRAM, never in HIGHRAM (PD_HIGH may be off; nothing the kernel needs to survive or diagnose lives
  in HIGHRAM), never app-writable ([A2.08.03 Linked lists, auto-reload and block size](03-lli-and-reload.md) R.020803-6).
* DMAC2 buffers: HIGHRAM in the 0x0100_xxxx form only, until T.02.256-W / T.02.261-W.
(Placement home: C2.00.04 DMA reachability and what it forces on placement.)

**D4. Power-off order follows from F.020805-19.** A channel touching HIGHRAM must be stopped before PD_HIGH loses power or clocks, else
its master stalls with the channel "enabled" forever and every other channel on that master stops too. Order:
(1) core B parked (its dispatcher stops issuing work and acknowledges; a running core B could re-arm DMAC2 after step 2); (2) abort every
DMAC1 channel whose SAR, DAR or LLI lies in HIGHRAM and DMAC2, wait for their ChEnReg bits to clear; (3) `cal_core` reset; (4) mailbox use
stopped on core A; (5) "PD_HIGH off" flag set, DSB; (6) resets of HIFIACC, DMAC2, mailbox, HIGHRAMs, matrix, bridge; (7) gate clocks;
(8) PWRDN bit, poll status. (PD_HIGH switching home: [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md).) ∎

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020805-1 | Both DMACs reach every slave except the PPB (F.020805-5, -6, -9): a descriptor pointing into 0x4000_0000-0x600B_FFFF (peripherals, CRU, GRF) or 0x0106_0000-0x0107_FFFF, or into RAM the requester does not own, is executed like any other (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so descriptor ranges must exclude them | D2; F.020805-5, -6, -9 | ≈ 4-6 compares per validated window (≈ 10 cycles) [D] | DMA write into the CRU / GRF / PMU / the DMAC itself | SETTLED (forced by F.020805-1..-19, D1-D4) | C1.01.06 DMAC1 service (validated-DMA invariant) |
| R.020805-2 | Measured DMA paths: DMAC1 on SYSRAM0, PMU-SRAM, HIGHRAM0/1; SYSRAM1 unmeasured (T.02.258-W); DMAC2 only with HIGHRAM in the 0x0100_xxxx form, SYSRAM unmeasured (T.02.256-W) | D2; F.020805-1, -2, -9, -11 | 0 [D] | untested path in the product | WORKING (until T.02.258-W / T.02.256-W) | C2 placement (DMA buffers); C1.01.06 |
| R.020805-3 | A DMA channel whose SAR, DAR or LLI lies in HIGHRAM stalls its master when PD_HIGH loses power or clocks; DMAC2 sits in PD_HIGH itself. The power-off order that handles it (park core B → stop DMA → reset, C-34) lives in C3.06.09 | D4; F.020805-19 | ≈ 6 channel checks + disables + bounded CH_EN polls before each PD_HIGH off (≈ µs) [D] | stalled master, watchdog or 8 s reset | SETTLED C-34 (order in C3.06.09) | C3.06.09 power-off order; B5.01.04 door op 4 |
| R.020805-4 | A buffer that straddles two RAMs (0x0305_0000) or reaches a hole (0x030A_0000) changes port mid-transfer or faults at the hole | F.020805-18 | 0 at run time · builder check [D] | port change mid-transfer (legal but breaks the placement model); DMA error at a hole | SETTLED (forced by F.020805-1..-19, D1-D4) | C13 builder check; C2 |
| R.020805-5 | SFC (armed by the boot ROM / loader at every boot, interrupt mask unmasked at reset) and EBC are bus masters that write memory on their own, outside any DMA service's checks, unless held in reset | F.020805-14 | 3 masked CRU stores in the start stage [D] | hidden writers outside the DMA service's checks | SETTLED (forced by F.020805-1..-19, D1-D4) | B3.02.05 first set-up: bus masters and DMA (held in reset from start) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020805-1 | Buffer crossing from SYSRAM0 into SYSRAM1 | legal; forbidden by R.020805-4 | — |
| E.020805-2 | Transfer running past 0x030A_0000 | DMA error → Err handling ([A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) R.020801-6) | T.02.260-W |
| E.020805-3 | DMA write to the boot ROM | ignored; reads return ROM | T.02.260-W |
| E.020805-4 | DMAC1 writes into HIGHRAM while core B is reset or PD_HIGH clocks gated | gated: stall; core B in reset only: data lands (the SRAM is not reset) → HIGHRAM transfers only while PD_HIGH is on and clocked | — |
| E.020805-5 | PD_HIGH switched off under a running HIGHRAM DMA | stall, or bus error [U which]; in the emulator the watchdog ends it; not tried on the device → R.020805-3 | — |
| E.020805-6 | Timing channel: a program measures its own access latency on a port the DMA also uses | learns roughly when DMA (audio, display) is active; of little value for a music player (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020805-1 | DMA buffers in PMU-SRAM (separate port, SYSRAM speed) | no DMA collisions with core A's code and data ports | PMU-SRAM 64 KiB, 98 % used today: competes with folder tables and records | medium [M T10 R3; D] | room in PMU-SRAM | pending in C2 placement (PMU-SRAM nearly full) |
| O.020805-2 | Keep core B off PD_LOGIC in inner loops; data in by DMA (DMAC1 into HIGHRAM1, or DMAC2 from a staging buffer) | each avoided crossing saves 6-9 core-B cycles | DMA set-up per block (~20-50 cycles of core A) | medium [M G rows] | — | pending in C3.06 dispatcher (data in by DMA) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020805-1 | peripheral state (GRF, CRU, GPIO2, mailbox) | DMA write into peripheral space (PMU-bus reach open: T.02.205-W) | read-back of critical registers ([A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) R.020601-6) | rewrite / reboot | R.020805-1 |
| C.020805-2 | PMU-SRAM crash record | a DMA transfer into the record (0x0309_xxxx) | checksum on the record (today's record has none) **MUNIX, not fixed** | treat as no record | windows exclude the record |
| C.020805-3 | a running channel's own registers | self-programming M2M into 0x6000_xxxx: a transfer whose destination is a DMAC's own register file (if T.02.255-W shows it possible) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | idle audit of channel registers vs shadow | abort, re-init | windows exclude both DMACs' register files |

## 8. Protection and security
With no firewall and no IOMMU (F.020805-12), what a DMA master reaches is what a DMA fault or a hijacked DMA can damage: all RAM
(including the CPU handler's dispatcher, core A's code and vectors, kernel records, the crash record), all peripherals including the clock, reset
and (if reachable) power and pin registers, and probably the DMAC itself. Only the PPB and the boot ROM are physically out of reach
[V/M]. The defence is not reach reduction (impossible) but the validated-DMA invariant (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) and keeping every other master in
reset. DMAC reach of the PMU bus decides only whether a DMA fault can also hit GRF/PMU/GPIO2 (e.g. POWERHOLD, boot markers); the windows
exclude it either way.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| DMAC1 reach of the PMU bus | T.02.205-W ([A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md)) | — | — | whether a DMA fault can hit GRF/PMU/GPIO2 (C.020805-1 severity) |
| DMAC1 reach of its own registers: M2M of one word from SYSRAM0 to DMAC1 ch 4's SAR (idle channel) | T.02.255-W | value appears in SAR (self-programming possible) | error / unchanged | window exclusion of the DMACs' own space becomes load-bearing |
| DMAC2 reach of SYSRAM | T.02.256-W ([A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md)) | data right, ≈ 200-260 µs at 48 MHz | StatusErr / timeout | R.020805-2; scope of the DMAC2 address checks (a security requirement) |
| DMAC1 reach of SYSRAM1: 4 KiB M2M SYSRAM1 → SYSRAM0 and back, both masters | T.02.258-W | data right, ≈ SYSRAM0 speed (3-4 cycles/word) | error / timeout / wrong data | whether SYSRAM1 may hold DMA buffers (declared exception of C-15: 46,336 B of DMA targets sit in SYSRAM1 today) |
| DMAC2 decodes core B's alias at 0? | T.02.261-W ([A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md)) | no | yes | windows below 0x0100_0000 for DMAC2 |
| Card read by DMAC1 into PMU-SRAM / HIGHRAM0 | T.04.113-W (C2.05.01 DMA straight into the consumer's ring) | | | card DMA placement |



## 10. Cross-links
- Up: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../02-bus-matrix-and-bridges/01-topology.md) (topology), [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) (masters and slaves), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) (core A map), [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md) (core B map), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching), [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) (five RAMs and ports).
- Down: C2.00.04 DMA reachability and what it forces on placement (DMA reachability and placement), C2.05.01 DMA straight into the consumer's ring (DMA into consumer rings), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (DMA and core-B gadgets), C2.01.01 The placement table: every region's bank, role and owner (placement table).
- Sideways: C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (windows), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](02-dmac2.md) (DMAC2), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (GRF, T.02.205-W), [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) (EBC hidden master), [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md) (USB slave-only).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M3b, stock-V1.7.8, EXT-echo-mini-newfw-ETUDE, ARM-DDI0337H, REC:T31, TRM-RKNanoD-1.0, REC:T0, REC:M3, REC:T34, NOTES:specs, REC:T22 2027-01-01, REC:T35 2027-01-01.
