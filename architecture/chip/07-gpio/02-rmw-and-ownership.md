# A2.07.02 GPIO: the read-modify-write hazard and one owner per pin

> A2.07.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** the GPIO registers have no write mask, no set/clear register and no bit-band alias; how can several drivers, interrupt handlers
and two cores change different pins of one bank without losing updates? **Answer:** they cannot by themselves: a load-store pair is two bus
transactions and nothing on this chip makes it atomic (no global exclusive monitor, no bit-banding at these addresses), so a preempting writer's
bit can be overwritten (proof in § 3). Rule: **only core A touches GPIO**; every RMW of DR, DDR or an interrupt-configuration register of
one bank runs inside **one kernel critical section** whose ceiling is the highest priority of any context that writes that bank; **RAM shadows**
of DR/DDR are authoritative, so an update is one store without the APB read; ISRs that only write EOI need no lock. Each pin has one owner from
the builder's pin table; input-only pins refuse DDR = 1. Kernel-level pin operations (not a server task) serve every context, fault handlers
included, because POWERHOLD must be writable from a crash path. Cost per update (an APB access ≈ 2 pclk): ≈ 37-39 cycles = 0.19 µs at
200 MHz / APB 8, ≈ 21 cycles = 0.15 µs at T-144 (pclk 36), ≈ 21 / 13 cycles with the shadow (no APB read); that is the added interrupt
latency too. munix@8e4d7b4 already does every DR/DDR change in one function with interrupts masked. Proof **SETTLED** [V, M REC:M3];
rule **WORKING**.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020702-1 | Every single-bit change of DR, DDR, INTEN, INTMASK, INTTYPE_LEVEL, INT_POLARITY, DEBOUNCE is a read-modify-write: no set/clear register, no write mask, no bit-band alias (the banks lie outside 0x4000_0000-0x400F_FFFF) | [V] | TRM-RKNanoD-1.0 ch19 · ARM-DDI0337H bit-band map |
| F.020702-2 | No global exclusive monitor: LDREX/STREX give no cross-core atomicity on this chip | [S] | NOTES:hardware (device test 2026-11-25; no kernel record) |
| F.020702-3 | Registers without a write mask (PMU_PWRDN_CON, GPIO DR/DDR, DMAC channel CTL/CFG/SAR/DAR/LLP, mailbox INTEN) need one owner core; CRU/GRF bits may be shared because bits 31:16 mask each store | [V] | TRM-RKNanoD-1.0 ch3.7, ch4, ch5.4, ch8.3 |
| F.020702-4 | Core B owns nothing global (no CRU, GRF, PMU, GPIO, WDT, DMAC1); stock lets core B write the CRU | [V] [D] | stock-V1.7.8 (a core-B clock-gate routine) |
| F.020702-5 | PORT_EOI is write-1-to-clear: writing a mask with zeros elsewhere has no effect on other bits, so it needs no read | [V] | TRM-RKNanoD-1.0 p. 323-324 |
| F.020702-6 | munix@8e4d7b4 `services/input/input.c`: wheel edges on GPIO2_0/2_9 armed as mask → edge type → polarity → EOI → INTEN → unmask, re-check EXT_PORT after arming; IRQ 36 at `PRIO_FAST` (0x20), **the same priority as SysTick** (`input.c:28, 139, 151`), and both RMW INTMASK/INTEN directly (`input.c:79-96, 158-159`), not through the masked helper: correct on one core at equal priority (they never preempt each other), would break if any other context of higher priority wrote GPIO2 interrupt registers; a bank's RMWs are correct only under the ceiling rule of D4 | [V] | munix@8e4d7b4 |
| F.020702-7 | munix@8e4d7b4 does every DR/DDR read-modify-write in one function with interrupts masked by PRIMASK (`soc/rknanod/src/gpio.c:6-12`, used by `gpio_write`/`gpio_drive`/`gpio_set_input` in `soc/rknanod/include/rknanod/gpio.h`); no bank owner is enforced beyond that function (**MUNIX, not fixed**), and the interrupt-configuration registers are RMW'd directly by their users (F.020702-6) | [V] | munix@8e4d7b4 |
| F.020702-8 | Stock's GPIO helpers (set direction, set level) RMW DDR/DR with no masking seen in the helpers | [V] [U] callers' context | stock-V1.7.8 |
| F.020702-9 | Measured timer lateness on MUNIX: max 20.8 µs | [M] | REC:M2 |
| F.020702-10 | GRF writes from two cores are safe for different bits thanks to the mask; GPIO DR/DDR are read-modify-write and need one owner | [V] | TRM-RKNanoD-1.0 |



## 3. Derivation
**D1. The lost-update proof.** Claim: without a lock, two contexts that update different bits of the same GPIO register by
read-modify-write can lose an update. Proof: context X executes `r = DR` (LDR), is preempted by Y which writes `DR = DR | m_y`, then X resumes
and stores `r | m_x`, which does not contain m_y: Y's bit is lost. The same with two cores: the load and the store are separate bus transactions
and nothing on this chip makes a load-store pair atomic (F.020702-2; F.020702-1). ∎ The general law (lost update under interleaving) is
[A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../../physics/09-mathematics/07-concurrency-theory.md); this is its instance on a register that cannot be updated any other way.

**D2. The defences and their cost.**

| Option | Works on | Cost per update | Notes |
|---|---|---|---|
| (a) One owner per **bank register** (all writers of GPIO2 DR in one task) | one core | an IPC per change | too coarse: POWERHOLD, wheel, DAC mute share GPIO2 |
| (b) Critical section around the RMW: PRIMASK, or BASEPRI at the highest priority of any GPIO writer of that bank | one core | CPSID + LDR + ORR/BIC + STR + CPSIE ≈ 2 + 2k(+1) + 1 + 2k + 2 cycles for APB = hclk/k: ≈ 37-39 cycles = 0.19 µs at 200 MHz / APB 8; ≈ 21 cycles = 0.15 µs at T-144 144 MHz (pclk 36); ≈ 13 cycles = 0.27 µs at 48 MHz / APB 2; GPIO2 adds the PMU bridge [U] | adds ≤ t_cs to interrupt latency |
| (c) RAM shadow of DR/DDR updated inside the critical section, then one store | one core | saves the APB read (2 pclk): ≈ 21 cycles at 200 / APB 8, ≈ 13 at T-144 | the shadow is the truth; re-sync from DR at boot |
| (d) Peterson lock between cores | two cores | tens of cycles + bridge stores | unnecessary if (e) holds |
| (e) **Only core A touches GPIO** | — | 0 | makes (d) unnecessary |

t_cs = t_cpsid + t_read + t_op + t_write + t_cpsie ≈ 2 + 2k(+1) + 1 + 2k + 2 cycles, with an APB access ≈ 2 pclk = 2k hclk cycles
(A2.02.05; GPIO2's extra PMU-bridge cost [U], T.02.185-W) [D]. The added worst-case interrupt latency t_cs (≤ 0.27 µs at any working
clock) is small against the measured timer lateness of up to 20.8 µs (F.020702-9). With a shadow: 2 + 1 + 2k + 2 cycles. ∎

**D3. Why not "GPIO in one server task".** POWERHOLD must be writable by the fault path (power-off from a crash handler, or *not*
dropping it); a fault handler cannot wait for a task. Kernel-level pin operations with a short critical section serve every context, including
fault handlers (which run with interrupts masked anyway). The server-task design (option a) also costs an IPC per pin change (≈ 10-14 µs per round trip in the kernel's call-cost figures,
C1.00.05 What a call costs, and what follows) against 0.1-0.2 µs [D].

**D4. Correct by construction, not by priority coincidence.** munix@8e4d7b4's input path is correct today only because the wheel ISR and SysTick share a
priority (F.020702-6). The ceiling rule (option b with the bank's highest writer priority) keeps a bank's RMWs correct whatever the priorities of its writers,
also when priorities change or a new
writer of GPIO2 interrupt registers appears (e.g. a card-detect or jack interrupt at a higher level) [D]. Under the stack resource policy of
C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values the bank is a resource and its ceiling is computed by the builder from the pin table.

**D5. Why input-only marks are needed.** A DDR bit set on a pin wired to an external driver (jack detect, charger status,
card detect, wheel, PLAYON) makes two push-pull stages fight (current in [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](01-banks.md) D3); on PLAYON a driven high holds the regulator enable on
(no soft power-off), a driven low shorts the key (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Only the pin table knows which pins have external drivers; the pin service must refuse DDR = 1
for them [D].

> ⚠ **Can make the player unusable for good:** PLAYON driven low against the pressed Power key shorts the key's line through the pad, which can damage the pad and take the Power key away.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020702-1 | A load-store pair on a GPIO register is two bus transactions and nothing makes it atomic across cores (no global exclusive monitor, no write mask, no bit-band alias); so only core A reads or writes GPIO registers; core B never (no pin has a core-B role) | D1, D2 (e); F.020702-4 | 0 · 0 · 0 · 0 (core B has no pin role) | cross-core lost updates; core B (hostile decoder input) reaching POWERHOLD | WORKING | C1.00.06 block ownership table; C3.06.02 dispatcher |
| R.020702-2 | Every RMW of DR, DDR or an interrupt-configuration register of one bank runs inside one kernel critical section whose ceiling is the highest priority of any context that writes that bank; the builder computes the ceiling from the pin table | D1, D2, D4 | RAM 0 · code ≈ 10 B per RMW site (mask save/restore) · t_cs ≈ 37-39 cycles at 200/APB 8, ≈ 21 at T-144 per update, added to interrupt latency · battery 0 | lost updates between ISR and thread (a mute bit or POWERHOLD lost) | WORKING | C3.01.02 ceilings (SRP, bank as a resource); C1.01.05 GPIO; C12.01.03 shared state and ceilings |
| R.020702-3 | DR/DDR shadows in RAM are authoritative: updated inside the critical section, then one store of the shadow; re-synced from the hardware once at boot | D2 (c) | RAM 24 B (3 banks × 2 words) · code ≈ 20 B · saves 2 pclk per update · battery 0 | the APB read per update; with the shadow wrong, every store spreads the error (hence R.020702-8) | WORKING | C1.01.05 GPIO |
| R.020702-4 | ISRs that only write EOI need no lock (write-1-to-clear) | F.020702-5 | 0 · 0 · 0 · 0 | none (over-locking costs latency only) | SETTLED (forced by F.020702-5) | C1.01.05 GPIO |
| R.020702-5 | The pin table marks input-only pins (jack detects, charger status, card detect, wheel phases, PLAYON, RTC I2C except during recovery); the pin service must refuse DDR = 1 for them (today's code doesn't: E.020701-7) | D5 | RAM 0 · code ≈ 8 B (a table lookup in the pin service) · 2-3 cycles per DDR change · battery 0 | contention, PLAYON held high (no soft power-off) | WORKING | C13.09.02 board and SoC description (pin table); C1.01.05 GPIO |
| R.020702-6 | Per-pin owner from the builder's pin table ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md)); drivers call kernel pin operations, never form a GPIO address. GPIO2's owner is the kernel's power core (POWERHOLD, PLAYON: K-pwr only) plus delegated pins (wheel, jack, charger, backlight, BT, DAC, LCD reset), all through one GPIO2 access routine | § 2.1 of [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md); [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) | RAM 0 · code: the owner table (generated) · 0 at run time · battery 0 | pin writes outside the owner table | WORKING | C1.00.06 block ownership table; C13.09.02 board and SoC description |
| R.020702-7 | Pin operations are kernel functions usable from any context, fault handlers included; no GPIO server task | D3 | 0 · 0 · 0 · 0 (kernel functions instead of a task: saves ≈ 10-14 µs per pin change) | a crash path that cannot keep or drop POWERHOLD | WORKING | C1.01.05 GPIO; C10.00.02 silence first (crash path) |
| R.020702-8 | The idle task compares DR/DDR of each bank with the shadows (1 load per bank) and checks GPIO2 DR6 = DDR6 = 1; mismatch: log + rewrite from the shadows | R.020702-3 | RAM 0 · code ≈ 20-30 B · 3 APB loads per idle pass (≈ 6 pclk) · battery 0 | a bypassing writer or a stray store undetected | WORKING | C10.05.03 configuration scrubbing |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020702-1 | Two cores writing one bank | lost updates (D1): core A only | — |
| E.020702-2 | ISR and thread writing one bank | lost updates: bank critical section | — |
| E.020702-3 | A fault handler changes POWERHOLD while a thread is inside the bank critical section on GPIO2 | a HardFault (fixed priority −1, not masked by BASEPRI) or a configurable fault escalated to it can preempt mid-RMW [V DDI 0403E B1.5.4; D]: it must write **from the shadow** and leave a "dirty" flag so the interrupted section re-reads the shadow before its store, or the fault path must end in power-off / reset (it does: no return to the thread) | — |
| E.020702-4 | Batching several pins of one bank in one RMW (O.020701-2) | all pins in the batch must have the same owner or the batch is done by the pin service on behalf of each owner inside one section | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020702-1 | Shadows instead of the APB read | 2 pclk per update (≈ 16 cycles at 200 / APB 8, ≈ 8 at T-144) | shadow RAM (3 banks × 2 words = 24 B), boot re-sync, idle compare | high | R.020702-3, -8 | adopted by C1.01.05 GPIO (R.020702-3); price: 24 B RAM · −2 pclk per update · boot re-sync + idle compare |
| O.020702-2 | BASEPRI at the bank ceiling instead of PRIMASK | higher-priority, non-GPIO interrupts (audio DMA control, core-B urgent doorbell) keep running during the section | one BASEPRI write pair (MSR) instead of CPSID/CPSIE | high | ceiling from the builder (C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values) | adopted by C3.01.02 ceilings (bank ceiling from the builder); price: one MSR pair instead of CPSID/CPSIE (≈ 2-4 cycles more) · higher-priority non-GPIO interrupts keep running |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020702-1 | audio enables | RMW race (D1) or stray store | heard / periodic compare with shadows | rewrite from shadows | R.020702-2, -8 |
| C.020702-2 | pin shadows vs hardware | a writer that bypasses the pin layer | periodic compare DR vs shadow (1 load per bank) | log + rewrite | R.020702-6 |
| C.020702-3 | POWERHOLD | a lost POWERHOLD update by a read-modify-write race (a stale read never happens in normal operation, but a shadow corrupted in RAM does; a direct store by native code clears it at once) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | idle check of the POWERHOLD level and direction (too late if already low on battery) | — | shadow in the kernel's data bank; R.020702-3 stores only from the shadow; canary/CRC on the shadow block (C2.07.01 Memory corruption modes) |

## 8. Protection and security
The RMW hazard is a correctness problem inside the kernel, not an attack surface by itself: only kernel code reaches the GPIO
([A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](01-banks.md) R.020701-1). It becomes a safety problem because the lost bit may be a mute, an amp enable or POWERHOLD. The defence is structural
(one core, one ceiling, one shadow) and costs ≤ 0.23 µs per update; detection is the idle compare. A hostile native app or core-B code that
escapes confinement bypasses all of this (it can store directly) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**: [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](01-banks.md) § 8, C11.03.15 Containment analysis.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| APB access cost to GPIO2 vs GPIO0 | T.02.185-W ([A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md)) | GPIO0 ≈ 2 pclk (8 cycles at T-144, 16 at 200/APB 8); GPIO2 a few cycles more | > 40 cycles: revise D2 | t_cs and O.020702-1's gain |



## 10. Cross-links
- Up: [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](01-banks.md) (registers, no mask, no bit-band), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (ARMv7-M memory model, exclusives), [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../../physics/09-mathematics/07-concurrency-theory.md) (concurrency theory),
  [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (which master can reach which block; the ownership table itself is C1.00.06).
- Down: C1.01.05 GPIO: levels, directions and pin interrupts (kernel GPIO interface), C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values (ceilings, SRP), C3.01.03 Critical sections: every masked section bounded and listed (critical sections), C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR (single-core primitives),
  C3.07.18 The exclusives ban: no LDREX/STREX or C11 RMW atomics on cross-core objects (exclusives ban), C12.01.03 Shared state and ceilings: the kernel-unaware band's closure (B3), interrupt-shared objects (B4), stack resource policy (B5) (shared state and ceilings checked by the builder), C12.01.05 Cross-core single writer, the exclusives ban, and the bus-master write-set table (B8) (cross-core single writer).
- Sideways: [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (why the GRF does not need this: write mask), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) (pin owners), [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md) (interrupt-register RMW in the arm
  sequence).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, ARM-DDI0337H, REC:M3, munix@8e4d7b4, stock-V1.7.8, REC:M2, NOTES:hardware.
