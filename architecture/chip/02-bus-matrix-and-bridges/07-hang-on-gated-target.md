# A2.02.07 Gated or unpowered target: silent loss or a possible stall

> A2.02.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what happens when a master accesses a block whose clock is gated, whose reset is held or whose power domain is off, and how
must the kernel guard against it? **Answer:** AHB-Lite has **no timeout, no retry and no split**: only the slave can end a data phase; a
slave that never raised HREADY would stall its master for ever, and on a Cortex-M3 that would also block exception entry, leaving only the
watchdog. **Measured on this chip, three cases kept apart:** (1) **power off**: core A's stores to HIGHRAM0/1 and mailbox reads with
PD_HIGH **off**, also with its clock off, all came back (7/7): reads 0, stores lost, no bus fault, no reset, so no hang (REC:T35
2027-01-01, one run); (2) **an APB block with its pclk gated**: a store was lost silently and its read gave the old value, no stall
(REC:T22 2027-01-01, one run), which shows no stall for that APB case only; (3) **the core-B side powered with its clock gated**
(PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state: in run 2 the HIGHRAM
stores never completed until the watchdog reset the player, and the early image behind "the mailbox with PD_HIGH off hangs past the
watchdog" in fact ran with PD_HIGH on (F.020207-6). T35 did not test this case, so it refutes neither image; the case stays open until
T.02.284-W / T.A2.111-W / T.B3.020-D. The consequence is a double danger: **a missing power-on or clock never looks like a fault**
(zeros or the old value in cases 1 and 2, possibly a stall in case 3), so every set-up is proven by reading back a known non-zero or
changed value, and every access path to a switchable or gateable target still goes through a **guard** (PD_HIGH on, clocks on, resets
released, checked by the accessor) with the watchdog always running for the stall case. Status: AHB-Lite mechanism **SETTLED** [V];
cases 1 and 2 [M, one run each]; case 3 a possible stall **[U], open** (REC:M3); gated SYSRAM bank, HIFIACC/DMAC2 with PD_HIGH off,
fabric gates **[U]** (T.02.131-W, T.02.186-W, T.02.284-W, T.A2.111-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020207-1 | AHB-Lite: a slave extends the data phase by holding HREADY low; while HREADY is low the next address phase is held too; there is no timeout, retry or split: nothing but the slave (HREADY high, or an ERROR response) can end a data phase | [V] [D] | AMBA 3 AHB-Lite IHI 0033A |
| F.020207-2 | A store to HIGHRAM with the domain **on** but `hclk_cal_core` gated never completed; the watchdog **did** reset the player. REC:M3's hanging images were in this state (PD_HIGH on, `hclk_cal_core` gated; the early image too, F.020207-6). T35 tested PD_HIGH off and T22 an APB block with pclk gated, so neither refutes or supersedes this case: a possible stall, open until T.02.284-W / T.A2.111-W / T.B3.020-D | [M] one run · [U] open | REC:M3 run 2 |
| F.020207-3 | The M3 takes an interrupt only between transfers: a transfer in its data phase must complete; exception entry (stacking) needs the bus | [V] | ARM-DDI0337H §12.2 · AHB-Lite |
| F.020207-4 | Access with PD_HIGH powered off, measured: core A's stores to HIGHRAM0 and HIGHRAM1 and its mailbox reads, with PD_HIGH off and also with the domain's clock off, all returned (7/7): reads 0, stores lost, no bus fault, no reset. The TRM is silent; an earlier inference "clamped outputs read 'not ready', so a stall is likeliest" is refuted for these accesses (power off only; the powered, clock-gated case is F.020207-2). HIGHRAM loads by core A, HIFIACC and DMAC2 registers, core B and DMA accesses are not in the record [U] | [M] one run · [U] rest | REC:T35 2027-01-01 · TRM-RKNanoD-1.0 ch5, ch12 |
| F.020207-5 | The mailbox sits in PD_LOGIC by address but its function needs PD_HIGH powered and core-B clocks running; with PD_HIGH off (± clock) core A's mailbox reads returned 0, no fault, no hang (REC:T35). An earlier "the stall is proven" for the mailbox is refuted for PD_HIGH off only; PD_HIGH on with core-B clocks gated, the state the early M3 image was really in (F.020207-6), is untested: a possible stall, open [U] (T.02.284-W) | [M] one run · [U] | REC:T35 2027-01-01 · REC:M3 |
| F.020207-6 | The early M3 image behind "the mailbox with PD_HIGH off hung past the watchdog" was read from a steady backlight; later M3 runs found PD_HIGH **on** at entry (value 7 = 1) and the image had not switched it off as its note says, so it ran with PD_HIGH on and `hclk_cal_core` gated, the case of F.020207-2; it had no progress marks: neither "no reset" nor "hang" may be used as a fact. Its "PD_HIGH off" label is wrong; T35 (PD_HIGH off, 7/7 accesses returned) tested another case and does **not** refute this image: its possible stall stays open with F.020207-2 | [M] [D] · [U] open | REC:M3 · REC:T35 2027-01-01 |
| F.020207-7 | The PMU's own sequencer does clamp, reset and clock on a PD_HIGH switch (down: stop clock, clamp, open switch, set status; up: close switch, assert reset, start clock, release clamp, release reset, clear status last); no sign that it waits for the bus to be idle (no idle register, none in fig. 5-3) | [V] | TRM-RKNanoD-1.0 fig. 5-3 p. 112, ch5.4 absence · relative: Linux `rockchip_pd_power` |
| F.020207-8 | Bus-fabric gates (`hclk_bus_matrix`, `hclk_ahb_brg`, `hclk_1tom_brg`, `hclk_apb_brg`, `hclk_pmuapb_brg`, `pclk_lgc_matrix`, `hclk_async_brg`, `pclk_async_brg`, `hclk_high_matrix`, `hclk_high`): what gating any of them does to the accesses behind it is untested [U]: silent loss (as the block-level tests showed) or a stall (as M3 run 2 once showed) (class "bus death", [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | [V] names · [U] effect | TRM-RKNanoD-1.0 CLKGATE4-9 |
| F.020207-9 | The watchdog counts pclk; the fabric and RAM gates do not stop it while `pclk_logic` and `pclk_wdt` stay on; gating core A's clock or the PLL in the wrong way stops pclk too (clock death escapes the WDT, [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md), test T.02.150-W) | [V] [D] | TRM-RKNanoD-1.0 ch20, fig. 3-4 |
| F.020207-10 | If a DMAC master stalls on a dead target, it holds that master and every other channel on it stops too; whether a DMA access to a dead target stalls or moves zeros / loses data is untested (the CPU accesses of REC:T35 did not stall) | [D] [U] | — |
| F.020207-11 | Undecoded holes on core A's PD_LOGIC side return an AHB **error** (bus fault), not a hang (0x4000-0xFFFF, 0x0200_0000) | [M] | REC:T31 · REC:T32 |
| F.A20207-1 | **An access to an APB block with its pclk gated** (the one fact of this class): the store is lost silently, the read returns the old value, no stall, no fault [M, one run: I2C0 CLKDIV]. An earlier position held this [U] with "suspected stall" (and one block page "probably a stall until the WDT"); another held "a gated block ignores all APB traffic", which the store result supports. T.02.321-W is now the repeat across blocks | [M] one run | REC:T22 2027-01-01 |



## 3. Derivation
**D1. Why a stall, if one happens, is unbounded and un-interruptible.** By F.020207-1 a gated, unpowered or reset-held slave that
never raised HREADY would leave its master's data phase open for ever. The tested dead blocks do answer (F.020207-4, F.A20207-1: the
interconnect or the block's wrapper completes the transfer with 0 or the old value), so this argument applies only where a slave really
fails to answer: possible, and open, with PD_HIGH on and `hclk_cal_core` gated, the state of REC:M3's hanging images (F.020207-2, -6). By F.020207-3 the core cannot take an exception in the middle of it:
stacking would need the same bus, and AHB-Lite gives no way to abandon the transfer. So no interrupt latency bound holds on that core
(R = ∞ in the latency sum of [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) D5) and no fault handler runs. Only an agent outside the core ends it: the watchdog (if its pclk
runs, F.020207-9) or the external 8 s power cut. What would break it: a slave that answers ERROR when unclocked (then a BusFault, better for
us; T.02.186-W refuting case) or an interconnect that completes the transfer itself (what REC:T35 and REC:T22 saw for their cases).

**D2. Classifying the hang afterwards (home [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md)).** If the WDT resets in interrupt-first mode and the PMU-SRAM record
holds no pre-warning entry, the core was stalled on the bus, locked up, or had interrupts masked for ≥ the period: a running core would have
taken the WDT interrupt and written the entry. The "bus stall" branch keeps one possible trigger, open: PD_HIGH on with
`hclk_cal_core` gated (REC:M3's hanging images, F.020207-2, -6); power off (REC:T35) and an APB block with pclk gated (REC:T22) are not
triggers; lockup and masked interrupts remain. A "step" breadcrumb written before each risky access names which access it was.

**D2a. A dead block looks alive.** From F.020207-4 and F.A20207-1: reads of a powered-off block (case 1) or of an APB block with its
pclk gated (case 2) return 0 or the last value and stores vanish, with no fault; the third case, the core-B side powered with its clock
gated, may stall instead (D1; open) and raises no fault either. So the absence of a fault proves nothing about a set-up: a power-on that did not happen, a clock left
gated or a reset left asserted produce plausible-looking zeros or stale values. Every set-up step must be proven by reading back a value
that the step changed and that cannot be the dead-block answer (a non-zero ID or status, a written pattern read back) [D].

**D3. Why a guard per access path, not a fault handler.** A dead block raises no fault (D2a) and, in the possible stall case (3), no exception can
run (D1): either way recovery by exception is impossible, so prevention must come before the access: every accessor of a switchable target reads a "PD_HIGH on and clocks on" state that only the power owner (core A) writes, with
`DSB` after setting/clearing it ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md)). Cost: one load and compare per access path (session), not per access, because the state is
stable while a path runs under the owner's reference count. The watchdog remains the net for bugs in the guard.

**D4. An inconsistency in the inputs, narrowed (not settled) by a record.** An earlier specification stated that an access "with
PD_HIGH off hung the bus so badly that the watchdog did not reset the player either" (from the early M3 image). A re-reading found its
label wrong (F.020207-6): the image ran with PD_HIGH **on** and `hclk_cal_core` gated. REC:T35 (2027-01-01, one run) answers only the
PD_HIGH-off case: core A's HIGHRAM stores and mailbox reads returned at once (reads 0, stores lost), no hang, no reset. It does not refute
the early image or M3 run 2, which both had PD_HIGH **on** and the clock gated; that case is a possible stall, open until T.02.284-W /
T.A2.111-W / T.B3.020-D.

**D5. DMA makes it worse (F.020207-10).** A channel whose source, target or LLI lies in a gated bank or in HIGHRAM with PD_HIGH off either
moves zeros / loses data silently (as the CPU accesses of REC:T35 suggest) or, if it stalls, holds its DMAC master so that every channel
sharing it, including the I2S feed, stops [U]. Either way a channel touching HIGHRAM must be stopped and drained before PD_HIGH goes off,
and the I2S channel keeps a master of its own.

**D6. The hardware facts that force the PD_HIGH off/on order (register home [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)).**
(a) A core-B reset does not stop DMAC2 or a DMAC1 channel core B armed; a channel still running into HIGHRAM when the domain goes off
moves zeros or loses data, or stalls its master [U] (D5); a channel's end is seen by its ChEnReg bit clearing. (b) A core-B reset during a
bridge access has an unknown outcome for that access, so a cooperative stop (park) comes first on a planned power-off. (c) Every accessor
of the domain must see the "HIGH is off" state before the domain goes (`DSB` after setting it), because a dead domain answers with zeros,
not faults (D2a). (d) The PMU sequencer clamps, resets and clocks by itself (F.020207-7) but does not wait for the bus to be idle. (e) On
power-up: resets held, PWRDN = 0, poll status = 0, clocks on **including `hclk_cal_core`** (the M3 run-2 stall case), 1 µs, release
resets, core B last. The order itself: power-off = park core B → stop DMA (DMAC2, then any DMAC1 channel core B could have armed, wait for
ChEnReg) → reset core B → mask mailbox use on core A → set the off flag, `DSB` → resets of HIFIACC, DMAC2, mailbox, HIGHRAMs, matrix,
bridge → gate clocks → PWRDN = 1, poll (home C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; the order was model-checked); a kill never waits on core B (home C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help). munix@8e4d7b4's `rk_coreb_power_off` holds core B in reset,
resets HIFIACC, DMAC2 and the PD_HIGH infrastructure, gates the RAM and infrastructure clocks, sets PWRDN and polls (`soc/rknanod/coreb/coreb.c:150-165`);
it has no park, no DMAC1 stop and no off flag for callers.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020207-1 | Every access path to a switchable or gateable target (HIGHRAM, HIFIACC, DMAC2, the mailbox, a gated 32 KiB bank, a gated peripheral) checks the guard state (PD_HIGH on, clocks on, resets released), owned and written by core A only; the watchdog runs always | D1, D3; F.020207-2 | RAM 4 B (the guard state word) · code ≈ 8 B per access path · one load + compare per access path (session), 2-3 cycles · battery 0 [D] | silent zeros or lost stores (REC:T35, REC:T22), or, with PD_HIGH on and `hclk_cal_core` gated (REC:M3), a possible stall until the watchdog (or the 8 s cut if pclk dies) | SETTLED (mechanism, forced by F.020207-2/-4, F.A20207-1) / WORKING (guard form) | C3.06.09 core-B power and the PD_HIGH guard flag; C4.02.08 PD_HIGH policy; C4.02.12 RAM bank gating |
| R.020207-2 | Nothing the kernel needs to survive or to diagnose lives in HIGHRAM: locks, records, control-block mirrors, linked lists of a running stream | F.020207-4; [M REC:M3] | RAM: the listed items live in SYSRAM/PMU-SRAM instead (bytes owned by C2.01) · code 0 · 0 · battery 0 | zeros or lost data after core B stops (REC:T35), or [U] a stall | WORKING | C2.01.03 core B's map; C3.07.19 control-block layout |
| R.020207-3 | A step breadcrumb is written to PMU-SRAM (with `DSB`) before each risky access; the pre-warning WDT handler writes its own entry | D2 | RAM: one PMU-SRAM word per step (the record band is C10.08.01's) · code ≈ 8 B per site · one store + `DSB` per risky access (≈ 2-4 cycles) · battery 0 | hang unclassifiable | WORKING | C10.08.01 breadcrumb record; B6.00.02 classification |
| R.020207-4 | A DMA channel whose source, target or LLI is in HIGHRAM when PD_HIGH goes off moves zeros / loses data or stalls its master [U]; so before PD_HIGH off every such channel is stopped and drained (ChEnReg clear), in the power-off order of C3.06.09 (park core B → stop DMA → reset core B) | D5 | RAM 0 · code ≈ 20-40 B (walk the channels, wait for ChEnReg) · ≤ one burst per channel to drain (≤ 1-9 µs by clock, A2.02.03) · battery 0 | DMAC master stalled (I2S stops) or silent data loss | WORKING C-34 | C3.06.09 core-B power and PD_HIGH; B5.01.04 door op 4 core-B start/stop/hold |
| R.A20207-1 | A missing power-on, clock or reset release looks like zeros or the old value, never like a fault: every set-up step (power domain on, clock ungated, reset released, block configured) is proven by reading back a value the step changed and that the dead-block answer cannot give (a non-zero ID or status, a written pattern read back) | D2a; F.020207-4, F.A20207-1 | RAM 0 · code ≈ 8-12 B per checked step [E] · one read + compare per step (≈ 2 pclk + 2 cycles on the APB; 1-2 cycles on RAM) · battery 0 | a set-up believed done that is not: silent zeros, lost stores, wrong audio or storage data | SETTLED (forced by F.020207-4, F.A20207-1) | B3.01.04 self-check (start stage); C1.01.38 door client (checks every door operation's result); C3.06.12 core-B start sequence (READY) |
| R.020207-5 | The CRU owner refuses fabric gates/resets outside the PD_HIGH sequence and refuses gating a RAM bank the builder has not proven unused ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md), [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md)) | F.020207-8 | RAM 0 · code ≈ 8 B (one mask test per CRU write) · 1-2 cycles per CRU write · battery 0 | every access behind the gate lost, or a system freeze [U] | WORKING | B5.00.03 register-ownership table of the door; C13.09.04 generated artefacts (the builder's proven-unused bank list) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020207-1 | Access to HIGHRAM, HIFIACC, DMAC2 or the mailbox with PD_HIGH off | core-A HIGHRAM stores lost, mailbox reads 0, no fault (REC:T35); HIFIACC/DMAC2 untested → guard; power-off order D6; read-back proof of power-on (R.A20207-1) | T.02.186-W ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) |
| E.020207-2 | Access to a gated 32 KiB bank | unknown (stall, zeros or stale data) for SYSRAM; HIGHRAM store with PD_HIGH on and `hclk_cal_core` gated never completed (M3 run 2; possible stall, open) → builder proves banks unused before gating | T.02.131-W ([A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md)) |
| E.020207-3 | Gating a bridge or matrix clock | deny-list (R.020207-5) | — |
| E.020207-4 | PD_HIGH off with a DMAC1 channel on HIGHRAM still running | the channel moves zeros / loses data, or stalls its master on the bridge and never ends [U] → R.020207-4 | — |
| E.020207-5 | DMA source or target in a gated bank / PD_HIGH off | as E.020207-1/2; if it stalls it holds a DMAC master and every channel on it stops [U] → I2S on its own master | — |
| E.020207-6 | Interrupt during a stalled access | taken after the access completes; never if the slave never answers → watchdog ([U]: possible only in case 3, PD_HIGH on with `hclk_cal_core` gated, REC:M3; open) | — |
| E.020207-7 | APB read or write with the block's pclk gated | read returns the old value, store lost, no stall, no fault (F.A20207-1, one run) → a set-up is proven by read-back of a changed value | T.02.321-W (repeat; [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md)) |
| E.020207-8 | Core B stalled on a gated target (e.g. HIFIACC), core A asserts `cal_core` reset | unknown whether the bus recovers; expected: the stall persists and the WDT resets the chip | T.02.120-W |
| E.020207-9 | Pre-warning WDT handler itself touches a dead target | a dead target answers with zeros / old values (REC:T35, REC:T22), so the handler's accesses complete but may do nothing; in the possible stall case (PD_HIGH on, clock gated; open) it would hang and the second timeout resets anyway. So its accesses go only to blocks that are live by construction, and it proves the silencing writes by read-back where it can; its scope (C-62, home C10.04.02): silence, stop the sound masters, breadcrumb, fence, then a bounded DAT0 wait | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020207-1 | Between tracks gate PD_HIGH clocks but keep the power; power off only when nothing in HIGHRAM is needed | avoids reload cost (far more than the 5 µs switch) while saving dynamic power | guard must cover "gated" as well as "off"; "gated with the domain on" is exactly the possible-stall case of REC:M3 (open) | [M REC:M3 switch times]; [D] | R.020207-1 | pending in C4.02.08 PD_HIGH policy; price: 0 RAM · 0 code · saves the reload (ms) per track change · battery: leakage of powered HIGHRAM vs reload energy [U] |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020207-1 | data (reads 0, stores lost, REC:T35/T22); progress only in the stall case [U]; HIGHRAM contents after power-off [M] | bank clock gated or PD_HIGH off while a master still uses it | read-back checks (R.A20207-1); watchdog reset and step mark for a stall | reboot; HIGHRAM content reloaded | guard flag checked by every accessor; builder-proven unused banks only; full off order (D6) |
| C.020207-2 | every access behind the gate (lost / zeros) or the whole system (if the fabric stalls [U]) | gating a bus-fabric clock or resetting a fabric block | read-back checks; watchdog (if pclk lives) | re-set-up; watchdog reset | CRU deny-list (one mask test per write) |
| C.020207-3 | a storage write in flight | watchdog reset after a hang tears it | next boot's consistency checks | crash-consistent formats (C6.01.02 The torn-write model and the damage radius) | "reset at any instruction" treated as normal |

## 8. Protection and security
Any code that can form an address in HIGHRAM, the mailbox or a gateable block while the domain is off, or that can write a CRU gate, can
make accesses vanish silently (REC:T35, REC:T22) or, in the possible stall case (PD_HIGH on, clock gated; open), freeze the chip until the watchdog: a denial of
service and a silent-corruption path available to any native code, core B included (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). The defence is the same as for every
peripheral: only kernel code forms these addresses (R.020202-3 in [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)) and the CRU owner refuses fabric ids. A hostile gating of
core A's clock or the PLL escapes the watchdog entirely (clock death, [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md), C10.02.02 Clock death): only the external 8 s cut recovers.

> ⚠ **Can make the player unusable until reset:** a stall on a gated domain freezes the chip until the watchdog, and core A's clock or the PLL gated stops the watchdog's rescue too. Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| PD_HIGH off through the full order, step in PMU-SRAM, WDT running and seen counting, one load from HIGHRAM0; then HIGHRAM1, HIFIACC, DMAC2, mailbox, one per start (may need the 8 s hold). Partly answered by REC:T35 2027-01-01 (core-A HIGHRAM0/1 stores and mailbox reads, PD_HIGH off ± clock: 7/7 returned, reads 0, stores lost, no fault, no reset); left: HIGHRAM loads, HIFIACC, DMAC2 | T.02.186-W ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) | (after T35) zeros / no fault for the rest too | a stall or a bus fault on HIFIACC/DMAC2 | E.020207-1, D4 |
| Mailbox access with PD_HIGH off (answered for core-A reads by REC:T35: 0, no hang; writes and PD_HIGH on with clocks gated left) | home [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) | 0 / no effect, no hang | a stall with PD_HIGH on and clocks gated → guard needed for that state too | F.020207-5 |
| APB read with pclk gated (answered once by REC:T22 2027-01-01 on I2C0: old value, store lost, no stall; repeat across blocks) | T.02.321-W ([A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md)) | old value, no stall (as T22) | a stall or BusFault on another block | E.020207-7, F.A20207-1 |
| Core B loads from a gated HIFIACC; core A asserts `cal_core` reset (may hang) | T.02.120-W | stall persists, WDT resets the chip | bus recovers → core-B kill can clear a stuck core-B access | E.020207-8, kill order |
| Repeat of the possible stall case (with T.02.284-W, the mailbox variant, and T.B3.020-D in [B3.02.02 First set-up of the power domains: PD_HIGH defined off, PD_LOGIC and PD_PMU untouched](../../startup/04-first-set-up/02-power-domains.md)): PD_HIGH **on**, `hclk_cal_core` gated, one core-A store to HIGHRAM0, step mark in PMU-SRAM, WDT running (may need the 8 s hold) | T.A2.111-W | stall, WDT reset, next boot names the step | the store returns: no access on this chip stalls; the stall branch of D1/D2 has no trigger at all | F.020207-2; D1, D2 |
| Does a gated SYSRAM bank stall or return garbage? | T.02.131-W ([A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md)) | zeros / stale data, no stall (by analogy with T35/T22) | a stall → WDT reset | E.020207-2 |



## 10. Cross-links
- Up: [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite: why a gated target hangs for ever), [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (fabric gates), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching), [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) (clock death).
- Down: C10.03.01 Stuck bus: the access that never completes (stuck bus), [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) (hang classification), C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core B power and PD_HIGH), C10.04.03 Watchdog blind spots (watchdog blind spots).
- Sideways: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) (latency bound), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md) (DSB before gating), [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) (bank gating), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) (mailbox routing and power), [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) (watchdog).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M3, ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T31, REC:T32, REC:T35 2027-01-01, REC:T22 2027-01-01, munix@8e4d7b4.
