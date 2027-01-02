# B5.01.04 Core-B start, stop and hold (door operation 4)

> B5.01.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: which code powers PD_HIGH, loads the CPU handler's dispatcher, starts core B, and stops it again so that nothing core B set going can
still write memory the kernel takes back? Answer: door operation 4 has four entries. `coreb_prepare` (core held throughout): hold core B
and every PD_HIGH block in reset, power PD_HIGH and poll, clocks on including `hclk_cal_core`, release the infrastructure resets, set core
B's divider for the chosen point (HIGHRAM response bits first if above the bound), reset the mailbox, copy the dispatcher from its resident
copy into HIGHRAM0 (which rewrites core B's two boot words at every start) and verify it; restarting a core instead reloads the dispatcher from
the firmware image in flash and checks it before release, else the core stays off and sound reports an error (design, not built; today every
start, restarts included, copies from the resident RAM copy). The kernel then initialises the control block
and its mailbox lines. `coreb_release`: clear both mailbox status registers, settle, release `cal_core`, stamp the time; the kernel awaits
READY. `coreb_stop(mode, claimed)`: **core first** (assert `cal_core`, wait the reset lag), then hold HIFIACC and DMAC2 in reset, disable
every enabled DMAC1 channel the kernel has not claimed, hold SFC and EBC in reset and gate them, hold bridge, matrix and HIGHRAM resets,
then either keep PD_HIGH on with clocks gated (hold; a later start still reloads from flash and checks, the warm-restart skip is withdrawn) or power it off. This is the order the TLA+ kill model checks; it
never waits on core B. `coreb_accel(on)` releases or holds HIFIACC and DMAC2 per mode. This page is the one home of the core restart
cost table. Resident. Status: WORKING; the stop order (C-34) is still open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.050612-1 | Core B's map: 0x00000000-0x0001FFFF = HIGHRAM0 alias (its reset vector table), 0x00020000-0x00FFFFFF reserved, RAM from 0x01000000 | [V] | TRM-RKNANOD-V1.0 fig. 2-1 |
| F.050612-2 | Core B's reset reads SP and PC from its address 0 = HIGHRAM0's first two words; VTOR = 0 at reset | [V] | ARMV7M-ARM-DDI0403E B1.5.5, B3.2.5 |
| F.050612-3 | Stock: module vector table at offset 0, stack top 0x01022000, reset address in the low alias; parameter block of 0x90 B at 0x01020000, never refreshed after clock changes; 5 ms after load, ready flag cleared, release; ready wait of 200,000 polls of ≥ 1 µs | [V] | AP30-STOCK-FW |
| F.050612-4 | MUNIX's dispatcher reset table: word 0 = its stack top 0x01022000, word 1 = the reset handler's low-alias address; the handler jumps to its linked 0x0100xxxx address | [V] | MUNIX@8e4d7b4 |
| F.050612-6 | Today's core-A side (`services/player/player.c` `coreb_start` over `soc/rknanod/coreb/coreb.c`): power off if on → power on (hold; reset HIFIACC, DMAC2 and the infrastructure; PD_HIGH on and poll; clocks incl. `hclk_cal_core`; 1 µs; release infrastructure) → core-B clock → mailbox init (gate on, reset 1 µs, INTEN 0, clear both status) → mailbox lines and NVIC → load (held? size ≤ 8 KiB, word copy, DSB, verify) → control block init → accelerators if the mode uses them → release (clear both status, DSB, 5 µs, stamp, release `cal_core`) → READY wait 500 ms | [V] | MUNIX@8e4d7b4 |
| F.050612-7 | `hclk_cal_core` must be on before core A touches HIGHRAM or the mailbox: with it gated (core B in reset) core A's first store to 0x01000000 never completed and no mailbox write raised a status bit | [M] | REC:M3 |
| F.B50104-16 | Later runs: accesses to core-B memory or the mailbox with PD_HIGH **off** do not hang, also with the clock off: reads return 0 and stores are lost (7 of 7); a store to an APB block whose pclk is gated is lost silently. They did not test PD_HIGH **on** with `hclk_cal_core` gated, the hang's condition, so they do not contradict it: both readings stand until T.B3.020-D (a hang is classified as a stuck program) | [M] | REC:T35; REC:T22 |
| F.B50104-17 | Loading a service (copy + checks) took 641-706 µs on the device | [M] | REC:M10a; REC:T26 |
| F.050612-8 | A restart without resetting HIFIACC, DMAC2 and the mailbox left stale interrupt enables and DMA and hung the second run | [S] | ECHO-MINI-STUDY |
| F.050612-9 | With core B in reset no mailbox write raised a status bit; with core B running, command-then-data doorbells work both ways | [M] | REC:M3 |
| F.050612-10 | Release → READY 21.5-22 µs at core B 100 MHz; power-up to READY 36 µs | [M] | REC:T10; REC:M3 |
| F.B50104-1 | `cal_core` (SOFTRST3 bit 2) resets to 1: core B is held after power-on; HIFIACC reset = SOFTRST2 bit 3, DMAC2 = SOFTRST3 bit 7; bridge = SOFTRST3 bit 6, matrix and HIGHRAM1/0 = SOFTRST2 bits 0-2; SFC = SOFTRST1 bit 9, EBC = SOFTRST1 bit 13 | [V] | TRM-RKNANOD-V1.0 ch3.7 CRU_SOFTRST_CON0-3 |
| F.B50104-2 | PD_HIGH holds core B, HIFIACC, HIGHRAM0/1, DMAC2 and the high matrix; PMU_PWRDN_CON (bit 1) has no write mask; down 1.4 µs, up 5.0 µs by PMU_PWRDN_ST; HIGHRAM lost after 10 ms off, kept after 1 ms with clocks gated | [V] [M] | TRM-RKNANOD-V1.0 table 5-1, ch5.4; REC:M3 |
| F.B50104-3 | No bus-idle handshake exists for PD_HIGH: the PMU clamps and stops clocks without waiting, so quiescence is a software duty | [V absence] | TRM-RKNANOD-V1.0 fig. 5-3, ch5.4 |
| F.B50104-4 | A DMA controller keeps running after a CPU reset: DMAC2 (and through it HIFIACC) runs on after `cal_core` until held in reset; a held DMAC2 reset clears its channels | [D] | TRM-RKNANOD-V1.0 ch8 (DMAC2 is a separate master); TLA-MODELS-2027-01 A-K1 |
| F.B50104-5 | Every master reaches every slave: core A, core B, DMAC1, DMAC2 and the unused SFC and EBC can write any RAM; core B can program DMAC1, the CRU, the GRF and the PMU (no block refuses it) | [V] [D] | TRM-RKNANOD-V1.0 ch2 bus matrix (no firewall, no per-master access control) |
| F.B50104-6 | DMAC1 channel stop: suspend → FIFO empty (bounded) → channel disable → enable bit clear (bounded); a disable takes effect at once but a running core can re-arm a channel | [V] | TRM-RKNANOD-V1.0 ch8.3 (ChEnReg) |
| F.B50104-7 | Kill model (TLA+, 37 configurations): core first, then HIFIACC + DMAC2 held, DSB, reclaim keeps revocation, clean prefix, quiescence and completion (k01-k03, k07, k22n); stop-DMA-first with a park request fails even with a cooperative core B (k08); park first holds only with a cooperative core B (k20, k21 fails); core reset alone or reclaim before the DMA reset fails (k10, k11) | [D] | TLA-MODELS-2027-01 model 3 |
| F.B50104-8 | Reset lag: the `cal_core` store plus DSB proves the store reached the CRU, not that core B stopped; with a lag, a DMAC1 channel disable (k18) or a bridge/matrix reset *pulse* (k15, k16) can be undone by core B in the gap; a short wait after the reset fixes it (k18n, k15n, k16n) | [D] [U] | TLA-MODELS-2027-01 model 3 P-3; T.05.203-W |
| F.B50104-9 | If an in-flight bridge write hangs at a core-B reset, a kill without a bridge + matrix reset never completes (k14n); with both held after an effective core reset it completes (k15n, k16n) | [D] [U] | TLA-MODELS-2027-01 model 3; T.05.110-W |
| F.B50104-10 | Today `rk_coreb_power_off`: hold core B, hold HIFIACC, DMAC2 and the infrastructure (bridge, matrix, HIGHRAM1/0), DSB, gate the HIGHRAM banks and infrastructure clocks incl. `hclk_cal_core`, PD_HIGH bit set, poll; no wait after the hold, no DMAC1 channel stop, no SFC/EBC step | [V] | MUNIX@8e4d7b4 |
| F.B50104-11 | Today every core-B start power-cycles PD_HIGH (cold start); the dispatcher blob (5,768 B in the pre-release build) stays in SYSRAM1 as the copy source | [V] [M] | MUNIX@8e4d7b4 |
| F.B50104-12 | Core-A copy of SYSRAM → HIGHRAM crosses the bridge at 10.4-12 cycles per word measured at 48 MHz | [M] | REC:M3b |
| F.B50104-13 | Both boot-ROM MaskROM paths release core B's reset with every clock on: if PD_HIGH is powered, core B runs whatever HIGHRAM holds | [V] | AP30-LOADER-STUDY |
| F.B50104-14 | SYSRESETREQ does not stop core B (it runs on, with a DMA copy, until the next start); PD_HIGH blocks keep running unless reset | [M REC:T39 (core B); D (other blocks)] | REC:T39; T.S1-07 |
| F.B50104-15 | Core B owns no global block (no CRU, GRF, PMU, GPIO, WDT or DMAC1 duty); core A powers, clocks and resets PD_HIGH | [D] | § 3 Claim 1 |

## 3. Derivation
**Claim 1: start and restart are one sequence with traps that forbid splitting it between owners.** (i) `hclk_cal_core` on before any
HIGHRAM or mailbox access: one run saw the first store never complete (F.050612-7), later runs see it lost with reads returning 0
(F.B50104-16); either way the access does nothing, so the order holds and every step is proven by a non-zero read-back (R.B50104-11). (ii) Control block and rings
valid before release and before core B's doorbells are enabled (a doorbell before enable stays pending and fires at enable). (iii) Mailbox
status cleared before release (F.050612-9: it cannot rise with core B held, so clearing then is sufficient). (iv) A HIGHRAM bank's
response bit before core B can exceed the single-cycle bound. (v) Every PD_HIGH master reset at every start (F.050612-8). (vi)
PMU_PWRDN_CON has no write mask: one writer (F.B50104-2). So one operation owns PD_HIGH, the PD_HIGH resets and gates, core B's divider and
HIGHRAM bits, the mailbox reset and the HIGHRAM load; the control block (a kernel protocol structure) is written by the kernel in the one
gap where core B is held and the domain is on — between `prepare` and `release` [D]. Assumption: no other code touches PD_HIGH blocks
(the guard flag of C3.06.09); breaks if a driver accesses HIGHRAM outside the flag.

**Claim 2: the boot words are fresh at every start.** Core B fetches SP and PC from HIGHRAM0 words 0/1 at every release (F.050612-2);
`prepare` copies the whole dispatcher, those two words included, and verifies it, so whatever happened to them (overflow, a null store,
the previous session) core B starts from the stored original. For the first start the stored original is the resident copy in SYSRAM1
(F.B50104-11). Restarting a core (design, not built) reloads the dispatcher from the firmware image in flash and checks it before release,
so a copy in RAM that a wild store or an implant changed is never the source of a restart; if the check fails the core stays off and sound
reports an error. That restart needs one storage read (2-5 ms, inside the fault path's silence); the stop still needs none
(R.B50104-8). Today every start, restarts included, copies from the resident copy and needs no storage access [D].

**Claim 3: the stop order.** Revocation means: after the stop no agent acting for core B can write memory the kernel reclaims. The agents
are core B, DMAC2 (and HIFIACC through it), any DMAC1 channel core B armed, and the SFC and EBC if core B released them (F.B50104-5).
(a) Core first: a held core can arm nothing new (k01-k03). (b) Wait the reset lag before anything that is not a *held* reset
(F.B50104-8): a DMAC1 disable is not sticky. (c) Hold HIFIACC and DMAC2 in reset (held, not pulsed) (F.B50104-4). (d) Disable **every
enabled DMAC1 channel the kernel has not claimed**: "the channels core B touched" is unknowable after a file-borne bug, so the set to stop
is the complement of core A's live claims, passed in as a bitmap; channel 5 (I2S) is claimed and keeps playing, and the kernel rebuilds its
ring descriptors itself. (e) Hold the SFC and the EBC in reset and gate them (core B may have released them through the CRU). (f) Hold the
bridge, the high matrix and the HIGHRAM resets: if a bridge write hung at the core reset, the held bridge reset lets the kill complete
(F.B50104-9). (g) DSB, then the kernel reclaims. Step (a)-(c) and (f) are today's power-off order, which the model checks (k02); (b), (d),
(e) are the additions the model requires. What is *not* covered: changes core B already made to CRU, GRF, PMU or NVIC state
before the stop, and core-A memory it already wrote — the kernel's shadow audit and its "against bugs, not after compromise" scope
[D; TLA-MODELS-2027-01 model 3 § 4].

**Claim 4: the door never asks core B to park.** A kill exists for a core B that may be hung or hostile; asking it first makes the kill fail
exactly when it is needed (k21) and adds a timeout. Power-off is different: a live, cooperative core B may be asked to park first so it
ends its accelerator work cleanly (k20 holds). That request is a kernel protocol step (C3.06.09) *before* the same `coreb_stop` call;
the door's sequence is identical in both cases and holds without cooperation [D]. This is the working position on C-34.

**Claim 5: the restart cost, one table (the quantities differ, so each row names its own).** From F.050612-6, -10, F.B50104-2, -12:

| Component (who) | Figure | Clock | Mark, record |
|---|---|---|---|
| PD_HIGH down (stop, door) | 1.4 µs | — | [M] REC:M3 |
| reset-lag wait (stop, door) | 1 µs (assumption) | — | [U] T.05.203-W |
| PD_HIGH up by PWRDN_ST (prepare, door) | 5.0 µs | — | [M] REC:M3 |
| infrastructure settle, mailbox reset pulse (prepare, door) | 1 µs + 1 µs | TIMER | [V] MUNIX@8e4d7b4 |
| dispatcher copy, 5,768 B = 1,442 words (prepare, door) | 15.0-17.3 k core-A cycles = 0.31-0.36 ms at 48 MHz; ≈ 0.1-0.15 ms at core A / core B 144 [D, bridge cost assumed to scale with both clocks] | core A + core B | [D from M] REC:M3b |
| verify read-back (prepare, door) | 1,442 cross-bank reads at 45-75 ns = 65-108 µs | — | [D from M] REC:T10 |
| settle before release (release, door) | 5 µs (stock: 5 ms) | TIMER | [V] MUNIX@8e4d7b4; AP30-STOCK-FW |
| release → READY (the CPU handler's dispatcher) | 21.5-22 µs at 100 MHz; 83-84 µs at 48 MHz | core B | [M] REC:T10; REC:M3b |
| power-up + READY, as one figure | 36 µs | 100 MHz | [M] REC:M3 |
| whole start on the development build | 295 µs | 48 MHz | [M] development build (earlier, smaller dispatcher) |
| codec module load (the kernel's module area, not op 4) | 0.2-2.2 ms per module; ≈ 5.4 ms in another run | — | [E] AP30EMU |
| warm restart, HIGHRAM intact and compared (not a design path: withdrawn) | 33-42 µs | — | [S] ECHO-MINI-STUDY |

So a cold restart is ≈ 0.2-0.5 ms of door work at the T-144 points plus READY, and the audible part is the module load and the stream's
reopen, not this operation [D]. The rows disagree in one place: 295 µs for a whole start at 48 MHz is less than the copy alone predicts for
today's 5,768 B dispatcher (≥ 0.31 ms); the development figure predates that dispatcher or used another copy path. `coreb_prepare` returns
its step times (TIMER1 ticks per step), so the table becomes a measurement on every start (T.B5.122-D).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.050612-1 | `prepare` copies and verifies the whole dispatcher (boot words included) before every release; core B never starts from a previous session's image | Claim 2; F.050612-6 | 0 · in op 4 · 0.2-0.5 ms per start at T-144 [D] · 0 | stale or corrupt boot words | SETTLED (forced by F.050612-2) |
| R.050612-2 | Start order: hold + resets (incl. HIFIACC, DMAC2, mailbox) → power + poll → clocks incl. `hclk_cal_core` → release infrastructure → core-B clock (response bits first) → mailbox known state → load + verify → [kernel: control block, mailbox lines] → clear status → release | Claim 1 | 0 · 0 · 0 · 0 | hangs, stale DMA, lost doorbells | SETTLED (forced by F.050612-7, -8, -9) |
| R.B50104-1 | Op 4 has four entries: `prepare(src, size, point, accel)` → OK + step times; `release`; `stop(mode ∈ {HOLD, OFF}, claimed_dmac1)`; `accel(on)`; plus a status read (held, powered, clocks) for the kernel's guard flag; READY is awaited by the kernel (asynchronous start, as a hart-start call) | Claim 1 | 0 · ≈ 1.0-1.1 KB resident [≈ 1,060 B today in the pre-release build of 2027-01-01] · 20-40 cycles per call · 0 | start logic split across the player and drivers | WORKING |
| R.B50104-2 | Argument checks for `prepare`: core held; `src`/`size` equal the build's dispatcher record (size ≤ the 8 KiB slot, word-aligned); point in the table; `release` only when the registers say a `prepare` can have completed (core held, PD_HIGH powered, `hclk_cal_core` on) and HIGHRAM0's two boot words equal the stored original's (two cross-bank reads; the door keeps no state) — else DENIED | Claim 1; the door's argument rule | 0 · ≈ 60 B · ≈ 30 cycles · 0 | a release into an unloaded HIGHRAM or a load into a running core | WORKING |
| R.B50104-3 | Stop order: assert `cal_core` + DSB → wait 1 µs on TIMER1 (reset lag, until T.05.203-W) → hold HIFIACC + DMAC2 → disable every enabled DMAC1 channel not in `claimed_dmac1`, bounded wait for its enable bit → hold SFC + EBC, gate them → hold bridge, matrix, HIGHRAM1/0 → DSB → HOLD: gate HIGHRAM banks and infrastructure clocks incl. `hclk_cal_core`; OFF: also PD_HIGH bit, poll | Claim 3; TLA-MODELS-2027-01 model 3 | 0 · ≈ 80 B over today's power-off · 1 µs + ≤ 8 channel stops (bounded) + 1.4 µs off · 0 | DMA writes into memory with a new owner; a kill that never completes | OPEN C-34 |
| R.B50104-4 | The door never requests a park and never waits on core B; the park request of a power-off is a kernel step before `stop` | Claim 4; k21 | 0 · 0 · 0 · 0 | the kill fails exactly when core B is stuck | OPEN C-34 |
| R.B50104-5 | HIFIACC and DMAC2 are released only by `accel(on)` and only while core B is held or for a mode that uses them; `accel(off)` holds and gates them | F.050612-8; Claim 3 | 0 · ≈ 90 B (today 88 B) · 1 µs · gating saves PD_HIGH clock power | stale accelerator state in the next run | WORKING |
| R.B50104-6 | Only op 4 writes PMU_PWRDN_CON and the PD_HIGH gates and resets (incl. `cal_core`); the kernel's panic path is the one exception: it may assert `cal_core`, DMAC2 and HIFIACC resets inline when the door itself may be damaged | F.B50104-2; the panic-path rule | 0 · 0 · 0 · 0 | lost bits in an unmasked register; a panic that depends on the damaged thing | WORKING |
| R.B50104-7 | `prepare` carries a per-operation CRC check (rare, ms-scale); `stop` does not (it must work when things fail; the idle audit covers it, and a flagged door sends the kernel to its panic path) | the door's CRC rule | 0 · 0 · ≈ 12 k cycles ≈ 84 µs at 144 MHz per start · 0 | a damaged load sequence, or a kill refused by its own check | WORKING |
| R.B50104-8 | Op 4 is resident; reloading `prepare`/`release` on demand is allowed only if `stop` stays resident | the door's residency rule; the kill needs no storage | ≈ 1.0 KB resident · 0 · 0 · 0 | a kill that waits for storage | WORKING |
| R.B50104-9 | Before any reset op 15 causes, PD_HIGH is off (op 15 calls `stop(OFF)`), so nothing can start core B on stale HIGHRAM after the reset (both boot-ROM MaskROM paths release core B's reset with every clock on) | F.B50104-13, B5.01.15 | 0 · 0 · 1.4 µs · 0 | core B runs stale HIGHRAM with every clock on | WORKING |
| R.B50104-10 | `prepare` returns per-step times (TIMER1 ticks); the kernel keeps them for the restart table and its restart budget | Claim 5 | 0 · ≈ 20 B · 8 TIMER reads ≈ 1 µs · 0 | three unreconciled restart figures | WORKING |
| R.B50104-11 | PD_HIGH on is proven by PMU_PWRDN_ST bit 1 = 0 **and** a non-zero read from the domain (the verify of the dispatcher reads back its first word, the stack top 0x01022000); off by PWRDN_ST bit 1 = 1; the mailbox reset by a status write read back; a store into PD_HIGH while it is off is lost and reads 0, which the verify catches; with power on and its clock gated it may stall (C-71), so the clock is ungated and proven before the first access, and the watchdog and step marker are the backstop | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 1-3 APB + the verify already counted · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.050612-1 | Verify after copy fails | no release; CORRUPT; the kernel reports | T.B5.123-E |
| E.050612-2 | Load attempted while core B runs | refused (DENIED) | T.B5.123-E |
| E.050612-4 | A doorbell status already set at release | cleared before release | — |
| E.B50104-1 | PMU_PWRDN_ST never reaches on (or off) | TIMEOUT; core B left held; the kernel never touches PD_HIGH addresses (guard flag stays clear) | T.B5.123-E |
| E.B50104-2 | SYSRESETREQ with core B running and DMAC2 writing | the start stage's first op-4 call is `stop(OFF)` before any RAM is zeroed | T.S1-07 |
| E.B50104-3 | Kill with a DMAC1 channel core B armed without a loan | disabled by the unclaimed-channel step | T.B5.121-E |
| E.B50104-4 | Core B released the SFC or EBC through the CRU before dying | held and gated again by `stop` | T.B5.124-E |
| E.B50104-5 | Kill during an in-flight bridge write | held bridge + matrix reset after the effective core reset lets the kill complete | T.05.110-W |
| E.B50104-6 | Core B writes a DMAC2 held in reset | the core-first order never lets a running core B see a held DMAC2 | T.05.204-W |
| E.B50104-7 | Stop while PD_HIGH is already off | OK, nothing written | T.B5.123-E |
| E.B50104-8 | Repeated kills in one file (crash loop) | the door counts nothing; the kernel's restart budget bounds it | C3.06.08 |
| E.B50104-10 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.123-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.050612-2 | 5 µs settle before release instead of stock's 5 ms | ≈ 5 ms per start | none | — | SETTLED (forced by F.050612-9: status cannot rise while core B is held, so no long settle is needed) |
| O.B50104-1 | Reload `prepare`/`release` on demand from the slot into a shared window | ≈ 0.7 KB resident | 641-706 µs per load measured for a service load (REC:M10a, REC:T26) + CRC per start; a window idle at core-B start | — | WORKING (not recommended while RAM allows) |
| O.B50104-2 | Gate only the HIGHRAM banks the build's layout uses | part of the 0.3-2 mW PD_HIGH clock share | bank map from the builder | C4.02.08 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.050612-2 | the dispatcher image | copy corrupted | verify after copy | `prepare` again from the stored original | R.050612-1 |
| C.050612-3 | the new image | a previous session's DMAC2/HIFIACC DMA | — | — | R.050612-2 (reset at every start) |
| C.B50104-1 | reclaimed memory | a DMA engine core B set going still writing after the stop | none after the fact | — | R.B50104-3 |
| C.B50104-2 | the stored original in SYSRAM1 | wild store or DMA | the door CRC does not cover it; the kernel's dispatcher compare does | planned reboot → reload from the slot | the build's dispatcher record CRC [U: T.B5.123-E] |
| C.B50104-3 | the dispatcher copy, or core A's progress | a store to HIGHRAM with PD_HIGH off: lost with reads of 0 (REC:T35); with PD_HIGH on and `hclk_cal_core` gated: lost, or a stall (REC:M3, older run; untested since, C-71) | the verify after the copy (reads 0); watchdog + step marker if it stalls | `prepare` again after the power-on is proven; reset if stalled | R.050612-2 order; R.B50104-11; the kernel's guard flag |

## 8. Protection and security
Decoder modules fed by hostile files run on core B (today) and it shares all memory (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**): the stop is the only containment the chip offers against it, always available
from core A, needing no cooperation. It ends every write path core B owns *at the time of the stop* (core, DMAC2/HIFIACC, unclaimed DMAC1
channels, SFC, EBC); it does not undo CRU, GRF, PMU or NVIC changes core B made before, nor core-A memory it already wrote. The kill theorem
is therefore stated "against bugs"; after a compromise the kernel's shadow audit and the planned reboot are the remedy. Core B never calls
the door. No persistence: PD_HIGH contents are lost after 10 ms off.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does SYSRESETREQ stop core B? | T.S1-07 | frozen | still counting | urgency of the start stage's `stop(OFF)` |
| Reset lag after the `cal_core` store | T.05.203-W | ≤ 2 core-B increments after the DSB | more | the 1 µs wait |
| Access to a held block | T.05.204-W | no hang | hang | core-first mandatory; matrix reset after the core reset |
| DMAC2 after the core reset (paced vs memory-to-memory) | T.05.126-W | DMAC2 reset stops both | a write after the DMAC2 reset | a ChEnReg poll before the reclaim |
| In-flight bridge access at the reset | T.05.110-W | no hang; no late landing after the bridge reset is released | hang or late landing | held bridge reset; reclaim after a read-back |
| Kill with an unclaimed DMAC1 channel armed by core B | T.B5.121-E | channel disabled before the reclaim; no write after | a write into reclaimed memory | R.B50104-3 |
| Per-step times of `prepare`/`release` on the device at 48 MHz and at T-144 | T.B5.122-D | copy 0.31-0.36 ms at 48 MHz; power-up 5 µs; release → READY 83 µs at 48 MHz | copy ≤ 0.2 ms (then the 295 µs figure stands and the bridge cost is lower) | the restart table |
| Refusals of `prepare`/`release`/`stop` and the power timeouts | T.B5.123-E | DENIED/TIMEOUT/CORRUPT as § 4–5 | another code or a hang | R.B50104-2 |
| SFC/EBC released by core B are held again by `stop` | T.B5.124-E | both in reset and gated after `stop` | either running | R.B50104-3 step (e) |
| The door's stop sequence in the TLA+ kill model with code on core B programming DMAC1 without a loan and releasing SFC | T.B5.125-H | revocation, quiescence and completion hold with the 1 µs lag wait | any violation | C-34 closing evidence |

## 10. Cross-links
- C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) — the kernel's half: control block, mailbox lines, READY wait and core B's own start; this page owns the mechanics.
- C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help — when to kill, silence first, the claim table, reclaim, restart budget (its number is still open).
- C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag — the guard flag and the park request before a power-off.
- C3.07.13 Message passing between the cores, the placement equation, the revocation proof — the revocation theorem this stop order serves.
- C4.02.08 PD_HIGH policy — when to hold, gate or power off.
- C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler — the point `prepare` is given.
- [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) — the PMU sequencer and timings.
- [A2.08.07 DMA after a CPU reset: stop the masters first](../../chip/08-dmac/07-dma-after-cpu-reset.md) — why masters outlive the core reset.
- [A2.01.14 Core B: how the second core differs](../../chip/01-cortex-m3-cores/14-core-b-differences.md) — address map and reset fetch.
- [B3.02.09 Core B at hand-over: held, PD_HIGH off, nothing loaded until the kernel asks DOOR-4](../04-first-set-up/09-core-b-held.md) — the start stage's `stop(OFF)` at hand-over.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](15-reset-prepare.md) — `stop(OFF)` before every planned reboot.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](01-clk-regime-and-operating-points.md) — core B's divider and HIGHRAM bits inside a relock.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · ARMV7M-ARM-DDI0403E · MUNIX@8e4d7b4 · TLA-MODELS-2027-01 · REC:M3 · REC:M3b · REC:T10 · REC:M10a · REC:T26 · AP30-STOCK-FW · · REC:T22 · REC:T35 · REC:T39
AP30-LOADER-STUDY · ECHO-MINI-STUDY · AP30EMU · SPEC:RISCV-SBI (HSM extension, for the asynchronous start shape)
