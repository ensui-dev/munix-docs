# A2.00.09 Reach table: which master and core can reach each block

> A2.00.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which core and which bus master can reach each SoC block and memory, and what does that reach force?
**Answer:** no hardware limits reach: both cores see every block at the same address (core B through the bridge), privileged or
not; DMAC1 reaches all RAMs and the peripherals (measured), DMAC2 at least PD_HIGH; the hidden masters SFC and EBC reach whatever
they are armed to; only each core's private PPB is out of reach of everything but that core, and the USB host reaches nothing
directly. So "who may write a block" is decided only by which code can form its address. Registers without a write mask admit
one writer; masked CRU/GRF/PMU registers let several writers change different bits; a DMA keeps writing after its CPU is reset.
Who owns each block is a kernel-interface choice kept in C1.00.06 block ownership table. Status: **SETTLED** (facts [V], [M]
REC:T34, REC:T0, REC:M3, REC:M3b); cells marked [U] have tests in A2.08.05.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020009-1 | No hardware enforces ownership of any SoC block: every peripheral answers both cores, privileged or not, and DMA (measured: no block refused an unprivileged read; documented: no per-block privilege check) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [M] [V] | REC:T34 · TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) · REC:T0 · REC:M3 · stock-V1.7.8 |
| F.020009-2 | Registers without a write mask (GPIO DR/DDR, PMU_PWRDN_CON, DMAC CTL/CFG, all IP control registers) are read-modify-write; there is no atomic RMW between cores on this chip | [V] [M] | TRM-RKNanoD-1.0 ch3.7, ch4, ch19 · REC:M3 |
| F.020009-3 | Write-masked registers (CRU, GRF, some PMU): bits 31:16 are per-bit write enables for bits 15:0, so a store changes only its own bits — several writers for different bits never race, but it is not a test-and-set | [V] | TRM-RKNanoD-1.0 ch3.7, ch4 |
| F.020009-4 | DMAC ChEnReg has write-enable bits in its upper byte (channel enable without RMW) | [V] | TRM-RKNanoD-1.0 ch8.3 |
| F.020009-5 | Stock lets core B write the CRU (a stock core-B clock-gate routine) | [V] | stock-V1.7.8 |
| F.020009-6 | Several interrupt lines reach both cores (6, 19, 20 measured) | [M] | REC:M3b |



## 3. Derivation
**The reach table** (who can issue an access that lands in each target; [V]/[M]/[D]/[U] per cell; "bridge" = through the
asynchronous PD_HIGH ↔ PD_LOGIC bridge; no cell is limited by privilege, since no SoC slave refuses an unprivileged or DMA access):

| Target | Core A | Core B | DMAC1 | DMAC2 | SFC / EBC (hidden masters) | USB host | Source |
|---|---|---|---|---|---|---|---|
| SYSRAM0 | yes [V] | yes, bridge [M REC:T10] | yes, both masters, both directions [M REC:M3b] | likely, bridge [U] | yes when armed [V D] | no (slave-only core) [S] | F.020009-1; A2.08.05 |
| SYSRAM1 | yes [V] | yes, bridge [V] | same bus as SYSRAM0 [D] | [U] | yes when armed [D] | no | A2.08.05 |
| PMU-SRAM | yes [V] | yes, bridge [V] | yes [M REC:M3b] | [U] | [D] | no | A2.08.05 |
| HIGHRAM0/1 | yes while PD_HIGH on and clocked [M REC:M3] | yes, own ports (HIGHRAM0 also at alias 0) [V] | yes [M REC:M3b] | yes [V stock] | [D] | no | A2.00.03; A2.08.05 |
| Boot ROM | read; stores ignored [M REC:T31] | read [V] | read; writes ignored [D] | [U] | [D] | no | A2.03.04 |
| PD_LOGIC APB (I2S, I2C, SPI, ACODEC, UARTs, SARADC, TIMER, PWM, mailbox, WDT, GPIO0/1, CRU) | yes [V] | yes, bridge [M REC:M3b: TIMER, SARADC, UART1] | yes (I2S1 TXDR every playback) [M] | [U] | [D] | no | A2.00.02; A2.08.05 |
| PD_PMU APB (GRF, PMU, GPIO2) | yes [V] | yes [V same map; stock core B writes the CRU] | [U] (T.02.205-W) | [U] | [D] | no | A2.08.05 |
| AHB peripherals (DMAC1, MSHC ×2, VOP, USB, SFC, EBC, IMDCT36, SYNTH) | yes [V] | yes, bridge [V] | yes (VOP data register every frame [M]); its own registers [D, U] | [U] | [D] | no | A2.08.05 |
| HIFIACC, DMAC2 registers | yes while PD_HIGH on [V] | yes [V] | [U] | yes (HIFIACC FIFOs) [V stock] | [D] | no | A2.08.02 |
| Core-private PPB (SCS, NVIC, SysTick, DWT, FPB) | own core only; unprivileged access faults [V] | own core only [V] | no [V] | no [V] | no [V] | no | A2.01.12 |

Interrupt reach per line (which NVIC each of the 41 lines reaches) is the table in [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md)
(measured on core B: 6, 11-12, 19, 20; implied: 1, 7, 40). DMA request reach (which controller a peripheral can pace) is
[A2.00.07 DMA request lines](07-dma-request-lines.md) (DMAC1 requests 0-14, DMAC2 requests 0-1 for HIFIACC).

**Who owns each block** (door operation, driver or nobody) is a kernel-interface choice, not a hardware fact: it lives in
C1.00.06 Block ownership table, and the owner of each set-up register in [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md).

**D1. What the reach facts force on any ownership scheme** (each traced; the schemes built on them are C1.00.06 and B5.00.03):
- (a) Reach = what code can form the address (F.020009-1): no block is protected by hardware from any core, privilege level or
  armed master; only code that never obtains a block's address is kept out of it.
- (b) A register without a write mask is read-modify-write, and there is no cross-core atomic RMW (F.020009-2): two writers lose
  an update (lost-update race; proof for GPIO in [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md)).
- (c) A write-masked register (CRU, GRF, some PMU) changes only the bits whose enable is set (F.020009-3): writers of different bits
  never race, but no write is a test-and-set and two meanings can still collide on one bit.
- (d) Core B reaches every global block (F.020009-5; A2.00.03 F.020003-16): stock lets core B write the CRU, so nothing in the
  hardware keeps core B away from clocks, pins or power.
- (e) A bus master writes memory whenever it is armed (SFC armed by the ROM / loader at every boot, EBC, DMAC2), and an unused
  block's clock still draws power: an unused block is not inert.
- (f) Several lines reach both NVICs (F.020009-6): a line enabled on both cores is handled twice (A2.00.06 D1).
- (g) A DMA controller keeps running after the CPU that armed it is reset ([A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md)): a dead core's
  transfers go on writing until the controller itself is stopped or reset.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020009-1 | Same constraint as R.020001-1 (its home, [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md)): reach is limited only by which code can form a block's address, so a block is kept from code only if that code never obtains its address (e.g. drivers get handles, not bases) | D1 (a) | RAM 0 · code 0 in this constraint (confinement priced in C5/C12) · cycles 0 · battery 0 [D] | a stray write can reach any block; any escape = whole chip (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.020009-1) | C1.00.06 Block ownership table; C5.00.01 What the silicon enforces |
| R.020009-2 | A register without a write mask is read-modify-write and no cross-core atomic RMW exists: two writers lose updates, so each such register can have only one writer at a time (one core, one task, or writers serialised by one lock) | D1 (b); F.020009-2 | RAM 0 · code 0 for a single owner (≈ 8-12 B and ≈ 0.2 µs per RMW if a per-bank critical section is used instead) · battery 0 [D] | lost updates (e.g. POWERHOLD dropped) | SETTLED (forced by F.020009-2) | C1.00.06 Block ownership table; [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md) |
| R.020009-3 | A masked CRU/GRF/PMU write changes only its enabled bits, so writers of different bits never race; but no masked write is a test-and-set and one bit can still carry two meanings: every masked field needs exactly one meaning-owner, which only a whole-build table can show | D1 (c); F.020009-3 | RAM 0 · code 0 on the device (a build-time table) · cycles 0 · battery 0 [D] | two meanings for one bit | SETTLED (forced by F.020009-3); the table WORKING | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C1.00.06 Block ownership table |
| R.020009-4 | Core B reaches every global block (CRU, GRF, PMU, GPIO, WDT, DMAC1) and PD_HIGH's own power, clock and reset controls sit in core A's domain: global state stays under core A's control only if nothing global depends on core B's writes and core B's requests arrive through a channel core A checks (mailbox = doorbell, rings = data) | D1 (d); F.020009-5 | RAM: the request ring (see C3.07) · code ≈ 20-40 B per checked request type · cycles ≈ 5-10 per request check · battery 0 [D] | core-B code, or a hostile decode input that takes it over, controls clocks/pins (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced by F.020003-16, F.020009-5) | C3.06.01 One kernel, two cores: work reaches a core as a job with a contract; C3.07.17 The kernel trusts no value written from the other core |
| R.020009-5 | An armed bus master (SFC left armed by the ROM / loader, EBC, DMAC2) writes memory at any time, and an unused block's clock draws power: each unused block is safe only once held (reset asserted, clocks gated, line disabled, pins unmuxed), bus masters first, before anything depends on RAM contents | D1 (e) | RAM 0 · code ≈ 8-16 B per held block · cycles ≈ 4-10 per block once at start · battery: saves ≈ 0.2-2 mW for the unused set [D] | arbitrary writers; power | SETTLED (forced by D1 (e)); the held-off list WORKING (C1.01.21) | [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) (start-up holds them); C1.01.21 Unused blocks: the keep-off policy and the reasons |
| R.020009-6 | Same constraint as R.020006-1 (its home, [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md)): a line reaching both NVICs may be enabled on one core only | D1 (f); F.020009-6 | as R.020006-1: code ≈ 8 B per core, cycles ≈ 2 once · RAM 0 · battery 0 [D] | races | SETTLED (forced by F.020009-6) | C3.01.01 The priority table (one table for both cores) |
| R.020009-7 | DMAC1 and DMAC2 reach everything except the PPB, with no privilege or window check in the hardware: a transfer is bounded only if its source, target and LLI windows are checked before it is armed, by code that no untrusted caller can bypass | D1 (a); reach table | RAM 0 · code ≈ 20-40 B · cycles ≈ 20 per DMA block · battery 0 [D] | DMA writes anywhere (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by the reach table); the service WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C1.01.07 DMAC2 and the HIFI accelerator |
| R.020009-8 | A CPU reset does not stop a DMA controller, and core B can arm DMAC2, HIFIACC and DMAC1 channels: after core B is reset, every master it may have programmed keeps writing until that master is itself stopped or reset, and the words core B wrote are stale. The kill sequence built on this (never waits on core B; stops every DMAC1 channel not owned by a live core-A driver; re-asserts SFC/EBC reset and gate; re-scrubs CRU/GRF/PMU) has one home, C3.06.08 | D1 (g); [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md) | RAM 0 · code ≈ 40-80 B (kill sequence, priced in C3.06.08) · cycles: a bounded channel-stop wait per master, once per kill · battery 0 [D] | a dead core's DMA keeps writing | SETTLED (forced by D1 (g)); the order WORKING (C-34) | C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020009-3 | Core B writes a CRU bit (stock habit) | the hardware allows it (reach); whether it is forbidden is C1.00.06's choice (working position: forbidden, detected by the idle audit) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020009-1 | Build-time ownership proofs instead of run-time locks for masked registers (possible because masked writes never race, D1 (c)) | cycles: no lock per CRU/GRF access (≈ 0.2 µs saved per access) | RAM 0 · code 0 on the device (a builder table) · cycles 0 · battery 0 | high | R.020009-3 | pending in [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020009-1 | a non-masked register (GPIO DR, PMU_PWRDN_CON) | two writers' RMW interleave | idle audit against shadow | rewrite shadow | R.020009-2 |
| C.020009-2 | any block | a stray writer (bug, escape) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | idle audit (~1 µs per pass) | policy: reboot into a known state | R.020009-1 |

## 8. Protection and security
Ownership is not protection against native code (F.020009-1); it is the discipline that makes bugs detectable and confinement
meaningful. Against K3 only confinement (C2/VM) and physical boundaries count (C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none).

## 9. Open questions
None new here: the open reach cells (PMU bus and own registers by DMAC1, DMAC2 beyond PD_HIGH, interrupt lines to core B) have
their tests in [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md) and [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md).



## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](01-soc-overview.md), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md), [A2.00.07 DMA request lines](07-dma-request-lines.md).
- Down: C1.00.04 The rule: every chip and block has an interface or a reason (every-chip rule), C1.01.02 Clock manager: the CRU and the system PLL (clock manager), C13.09.02 The board and SoC descriptions: every block and every chip with a driver or a written reason (board and SoC description), C2.02.07 The owner table (owner table of memory).
- Sideways: [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) (dangerous registers), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T34, REC:T0, REC:M3, stock-V1.7.8, TRM-RKNanoD-1.0, REC:M3b, REC:T10, REC:T31, munix@8e4d7b4.
