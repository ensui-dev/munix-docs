# A1.02.04 SRAM soft errors

> A1.02.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How often does a particle flip a bit in the RKNanoD's 1 MiB of SRAM, what happens when it does, and what does that force?
**Answer.** The RAM has no parity and no ECC, so an upset is invisible to hardware. Bulk-CMOS SRAM upsets at ~10²-10³ FIT/Mbit at sea
level; 1 MiB = 8.39 Mbit gives ≈ 840-8,400 FIT: **one upset per 14-136 years of continuous power per player**, a few to a few dozen a
year across 10,000 players. About 40 % of RAM is overwritten soon (rings, frame buffer), ~20-22 % is code and read-only data. The rate
justifies only **cheap detection** (a CRC-32 scan of immutable code and data, check values on long-lived decision state, an end-to-end
CRC before a value is persisted) and **one recovery**, a controlled restart with resume; software ECC is not worth its cost.
**Status:** WORKING (rates [S]; the process's soft-error rate is unpublished [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010204-1 | No parity, no ECC, no error response for a data upset in any RAM (home: A2.03.06 no ECC, no parity) | [V absence] | RKNanoD TRM V1.0 ch12; A1.02.01 F.010201-8 |
| F.010204-2 | Neutron soft-error rate of bulk-CMOS SRAM ≈ 10²-10³ FIT/Mbit at sea level (130-40 nm generations), reference flux 13 n·cm⁻²·h⁻¹ (> 10 MeV, New York); 1 FIT = one failure per 10⁹ device-hours | [S] | Baumann, IEEE TDMR 5(3) 2005 and IEEE Design & Test 2005; JEDEC JESD89A |
| F.010204-3 | The SRAM macros are "SMIC55" (the logic node is assumed the same, not stated); the soft-error rate of that process is not published | [V macro] + [D logic] + [U rate] | RKNanoD TRM V1.0 § 12.2 p. 261 |
| F.010204-4 | Altitude multiplies the neutron flux ≈ ×3-4 at 1.5-2 km and ≈ ×300 in an airliner | [S] | JEDEC JESD89A annex |
| F.010204-5 | 1 MiB = 8.39 Mbit | [D] | arithmetic |
| F.010204-6 | Code + read-only data ≈ 224 KiB of 1,024 (22 %); an image ≈ 203 KB (≈ 20 %); audio rings and frame buffer ≈ 40 % of RAM (v1 figures: v1 snapshot) | [S] | our architecture notes and image size at the v1 snapshot |
| F.010204-7 | munix@8e4d7b4 integrity monitor: memory that never changes after boot (code, read-only data, vector tables) is registered in regions; its CRC-32 (IEEE 802.3, reflected, four bits at a time from a 64-byte table) is kept **per 4 KiB chunk**; a monitor task one priority step above the apps checks one chunk and every task struct's seal per period (default 20 ms; the player image 100 ms); at most 4 regions and 64 chunks (256 KiB) | [V] | munix@8e4d7b4:kernel/guard/include/munix/kguard.h:3-19; kernel/guard/src/guard.c:14-28, :30-44, :46-71, :87-92; products/ap30-player/guard/guard.c:19-29 |
| F.010204-8 | Monitor cost as stated with the defaults: one 4 KiB chunk per 20 ms covers 100 KiB every half second for about 1.5 % of the CPU at 200 MHz (≈ 15 cycles per byte for the nibble loop) | [E] | munix@8e4d7b4:kernel/guard/include/munix/kguard.h:8-9 (comment; not a device record) |
| F.010204-9 | CRC-32/IEEE Hamming distance: 6 up to 268 data bits, 5 up to 2,974, **4 up to 91,607**, 3 beyond; random escape 2⁻³² | [D] + [S] | computed (A1.09.04 § 3.2); agrees with Koopman, DSN 2002 |
| F.010204-10 | CRC-32 from a 1 KiB byte table ≈ 11 cycles/byte from SYSRAM (ap30emu) [E]; with a 64-byte nibble table ≈ 15 cycles/byte (F.010204-8) [E]; a word loop measured 28.0 cycles per 4 bytes with the table in the data RAM, 32.0 in the code RAM (48 MHz) [E] | [E] | munix@8e4d7b4:soc/rknanod/src/crc32.c:6 (comment); toolchain study (table placement) |
| F.010204-11 | After a controlled restart the music is back in 0.72 s | [E] | ap30emu, REC:M11a image 2026-12-23 |
| F.010204-12 | munix@8e4d7b4 task seal: FNV-1a over the words fixed at task creation (address, id/priority/flags, stack base and size, region, owner, life…) plus a final mix, checked at every switch-in and when a user task leaves; a single changed word always changes the seal, several escape with ~2⁻³²; stack canary words per task. A dispatcher compare every 500 ms is described for an older snapshot [S] | [V] + [S] | munix@8e4d7b4:kernel/src/sched.c:120-133, :164-190 |
| F.010204-13 | A check that finds corruption records the reason (`k_corrupt_report`) and then waits for the watchdog reset (`k_corrupt`) | [V] | munix@8e4d7b4:kernel/src/sched.c:194-200 |
| F.010204-14 | Errors that reach our records from outside the card's ECC are 1-2-bit flips (SRAM upsets in our buffers, DMA or CPU faults); after the card's ECC, errors are sector-shaped | [D] | § 3.2; A1.09.04 § 3.4 |
| F.010204-15 | A value damaged in RAM between its decision and its commit is written with a valid CRC computed over the damaged bytes (no MPU) | [D] | § 3.5 |

## 3. Derivation

### 3.1 Expected upsets per device and per fleet (a bound, not a measurement)

**Statement.** A player sees one SRAM upset per 14-136 years of continuous power.
**Assumptions and conditions.** The SER range of F.010204-2 applies to this process [U, F.010204-3]; uniform rate over all cells; sea level.
**Derivation [D].** λ = 8.39 Mbit × (100…1,000) FIT/Mbit = 839…8,390 FIT = 839…8,390 upsets per 10⁹ h ⇒ MTBF = 10⁹ / λ = 1.2 × 10⁶ … 1.2 × 10⁵ h =
**14-136 years**. Fleet of 10,000 players: at 1,000 h of use a year → 10⁷ h/yr × λ = **8-84 upsets a year**; at 2 h a day (7.3 × 10⁶ h/yr) →
**6-60 a year**. At 1.5-2 km altitude ×3-4; in an airliner ×300 (a 10 h flight ≈ 3,000 h-equivalent: still ≈ 0.003-0.03 upsets per flight per
player). ∎
**Rounding note.** Other rounded forms of the same range ("one upset per 10-50 years", "one per 10⁵-10⁶ device-hours" = 11-114 years) come from
coarser bit counts; this document uses 8.39 Mbit.
**What would break it.** A process with a much higher SER (unknown for SMIC55), multi-cell upsets (one particle, several adjacent bits: then
a word may take 2+ flips at once; still within CRC-32's HD per 4 KiB chunk), a failing cell (a permanent fault looks like a repeated soft error:
§ 3.4).

### 3.2 Where the flip lands, and what it does

**Statement.** Only upsets in code, read-only data and long-lived decision state matter; those in streaming buffers are harmless.
**Derivation [D] from F.010204-6.** ≈ 40 % of RAM (PCM ring, input ring, frame buffer) is overwritten within milliseconds to seconds: a flip is
an inaudible sample error or an invisible pixel, or is overwritten before use. ≈ 20-22 % is code and read-only data: a flip there changes an
instruction or a constant that runs until detected, so it may crash, corrupt data, or do nothing (a cold path). The rest is free space
(harmless), stacks and heaps (short-lived), and **long-lived state that drives decisions** (settings image in RAM, ownership tables, crash
records, DMA descriptors): a flip there is acted on. Per device, the chance that a given upset hits code ≈ 0.2, long-lived state a few percent.
**Condition:** the shares move with the memory layout (today's figures, F.010204-6); the law (share × rate) does not. ∎

### 3.3 Why detection, and only cheap detection

**Statement.** The rate justifies cheap detection and no prevention.
**Argument [D].** (1) Soft errors are rarer than software faults by orders of magnitude (one per decades per device vs software faults per
release). (2) Prevention (ECC) does not exist in hardware; software ECC on data would cost a multiply-accumulate per word on every access and
RAM for syndromes, against one event per decades: not worth it. (3) Detection of code damage is already paid for: the integrity monitor exists
for other reasons (the proofs assume unchanged code; privileged code is not proven; stray stores are possible without an MPU: **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), and it catches upsets too.
(4) Recovery is the same as for every other detected fault: a controlled restart with resume (0.72 s, F.010204-11). **General rule: a proof
removes the need to prevent at run time, never the need to detect hardware faults.** ∎

### 3.4 Detection power and latency of the code scan

**Statement.** A CRC-32 scan finds every 1-3-bit change of a chunk ≤ 91,607 bits within one pass; a random multi-bit change escapes with
≈ 2⁻³² (2.3 × 10⁻¹⁰).
**Proof.** By F.010204-9: a 4 KiB chunk (32,768 bits, F.010204-7) is below 91,607 bits, so HD 4 holds per chunk (all 1-, 2- and 3-bit errors
detected); over one CRC of a range longer than 91,607 bits (≈ 11.2 KiB) only HD 3 would hold. A random error passes with (2^(n−32) − 1)/(2^n − 1)
≈ 2⁻³² (A1.09.04 § 3.1). ∎
**Latency [D].** Pass time = registered bytes / 4 KiB × period. 224 KiB at one chunk per 20 ms: 56 × 20 ms = **1.1 s**; at the player's 100 ms:
**5.6 s**. CPU share = cost per byte × bytes per second / f: at ≈ 15 cycles/byte (F.010204-8), 4 KiB per 20 ms at 144 MHz ≈ 2.1 % of core A;
per 100 ms ≈ 0.43 %. An upset in code runs undetected for at most one pass; the period trades CPU and energy against that window.
**Repeated detection = permanent fault.** A dead or weak cell fails again after every restart: the detector must count restarts per boot record
and degrade (minimal mode, report) after N, instead of looping (B6.00.03).

### 3.5 End to end: a flip before a write becomes a valid record

**Statement.** Without an end-to-end check an upset (or a stray store) in a value between decision and commit is persisted with a valid CRC
(F.010204-15).
**Remedy [D] (Saltzer, Reed & Clark 1984).** Keep a CRC of the RAM image from the moment a value is decided, update it at every set, check it
before commit; a mismatch means RAM was damaged: reload from flash instead of committing. Cost ≤ 1 KB × 11-15 cycles/B ≈ 11,000-15,000 cycles
per commit, ≈ 0.1 ms at 144 MHz. Where it applies: C6.04.05 end to end.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010204-1 | An SRAM upset is visible only to software: detection means a CRC scan of immutable code and read-only data, a check value on every long-lived value that drives decisions, and an end-to-end CRC on values before they are persisted; hardware offers no prevention | § 3.3; F.010204-1, -2 | RAM: 4 B per 4 KiB chunk (≤ 256 B for 256 KiB) + 4 B per protected object · code: one CRC routine with a 64 B table (F.010204-7) · cycles ≈ 15 per byte scanned (≈ 0.4-2 % of core A at 144 MHz by period) · battery: the same share of core-A active power | undetected wrong behaviour (rare) | WORKING (rates [S]) · the choice: C10.03.02 soft errors; C2.00.05 lifetimes vs survival |
| R.010204-2 | Every detector needs a recovery that works after any upset: a controlled restart with resume, tested by forcing each detector | § 3.3; F.010204-11 | RAM 0 · code: the restart path exists for other faults · cycles 0 until fired · battery 0 | an untested recovery path | WORKING · the choice: C10.03.02 soft errors; C12.07.01 five reasons |
| R.010204-3 | A detector that fires again after restart signals a permanent fault; restarts must be counted across resets and end in a degraded mode, not a loop | § 3.4 | RAM: a counter in the reset record (≤ 4 B) · code: a compare at boot · cycles: negligible · battery 0 | reboot loop on a dead cell | SETTLED (forced by F.010204-1) · the choice: B6.00.03 boot-loop breaker |
| R.010204-4 | A CRC scan covers only ranges that never change while scanned; its own code and table are checked first; it runs at low priority in steps whose size is part of the timing table | § 3.4 | RAM 0 · code 0 beyond R.010204-1 · cycles: one 4 KiB step ≈ 61 k cycles ≈ 0.43 ms at 144 MHz [D] per step · battery 0 | false alarms on DMA buffers; a blind scan; a deadline miss | SETTLED (forced by F.010204-9 and the step arithmetic) · the choice: C2.07.03 guard, monitor, seals |
| R.A10204-1 | A value decided in RAM and persisted later must carry a CRC from decision to commit, or an upset in between is stored with a valid CRC | § 3.5 | RAM 4 B per image · code: update on set, check on commit · cycles ≈ 11,000-15,000 per 1 KB commit · battery negligible | a corrupt value persisted with a valid CRC | SETTLED (forced by F.010204-15 [D] on F.010204-1) · the choice: C6.04.05 end to end |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010204-1 | The monitor's own code or its CRC table is hit | it may report nothing; it checks its own range first; the watchdog covers a monitor that stops; a monitor that "passes" while corrupt needs two faults | T.01.215-E |
| E.010204-2 | CRC computed while DMA legitimately writes a listed range | false alarm; only immutable ranges are registered, buffers never | — |
| E.010204-3 | A seal check finds corruption inside a critical section | record the reason, then wait for the watchdog; dead time bounded by the watchdog period | — |
| E.010204-4 | The scan's own cost breaks a deadline | scan at low priority in steps | T.15.010-W |
| E.010204-5 | A permanent fault (dead cell) fires the detector after every restart | count restarts; after N, minimal mode with a report | — |
| E.010204-6 | Upset in PCM ring or frame buffer | nothing to do: one wrong sample or pixel | — |
| E.010204-7 | Upset in the CPU handler's dispatcher or modules (HIGHRAM) | core A's periodic compare finds dispatcher changes; modules need their own CRC in the registered list (or a reload on mismatch) | — |
| E.010204-8 | Upset in a DMA descriptor or the I2S ring configuration | DMA writes somewhere else or stops: descriptors kept in kernel data, checked at build; the zero-behind ring keeps a failure silent | — |
| E.010204-9 | Player used at altitude or in flight | rate ×3-4 / ×300: still rare; nothing changes | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010204-1 | CRC table in the data RAM, code in the code RAM | cycles: 28.0 instead of 32.0 per 4 bytes (−12.5 %) at 48 MHz; more at 200 MHz + response | RAM 0 (placement) · code 0 · cycles: the gain · battery 0 | C2.07.03 guard, monitor, seals; C2.00.02 bank roles | WORKING [E] |
| O.010204-2 | Choose the scan period from the acceptable undetected window, not by habit | cycles: halving the rate halves the share (≈ 2.1 % → 1.1 % at 144 MHz with 4 KiB per 20 → 40 ms) | RAM 0 · code 0 · cycles: the gain · battery: the gain; cost = a longer window in which a flipped instruction can run | C2.07.03 guard, monitor, seals | WORKING [D] |
| O.010204-3 | Register each confined app's code window and module images while they are loaded | detection of upsets and stray stores there | RAM: 4 B per 4 KiB · code 0 · cycles ≈ 15 per byte per pass (a 16 KiB window ≈ 246 k cycles ≈ 1.7 ms at 144 MHz per pass) · battery: proportional | C2.07.03; C5 app loading | WORKING [D] |
| O.010204-4 | A byte table (1 KiB) instead of the nibble table (64 B) | cycles ≈ 11 instead of ≈ 15 per byte (≈ −27 %) [E] | RAM/code +960 B read-only · cycles: the gain · battery: the gain | C2.07.03 | WORKING [E] (T.15.010-W measures) |
| O.010204-5 | Offload CRC to a hardware unit | — | — | — | None: no CRC or hash unit in the TRM block list |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010204-1 | one bit anywhere in RAM | particle strike (neutron, alpha) in a 6T cell; no ECC | none in hardware; CRC scan (code and read-only data), seals (task structs), check values (decision state) | controlled restart with resume; code reloads from flash | none possible; keep detection cheap |
| C.010204-2 | a persisted record | an upset in the RAM image before commit, written with a fresh valid CRC | end-to-end CRC mismatch at commit | reload from flash; skip the commit | R.A10204-1 |
| C.010204-3 | a flash sector read into RAM | 1-2-bit flip in our buffer after the card's ECC passed | the record's CRC-32 (all 1-3-bit errors up to 91,607 bits) | re-read | CRC on every own record (C6.04.01) |

## 8. Protection and security

Soft errors are not an attack surface worth defending: a party able to cause upsets on purpose (heat, radiation, voltage) has physical access
(K7) and cheaper paths (read the flash, reflash in loader mode), so the weakest path is elsewhere; glitch countermeasures are not justified
(C11.01.06). The detectors are **detection** and are called so: they also catch stray stores by buggy privileged code, which without an MPU is
the larger benefit. Persistence: an upset lasts until the cell is rewritten or power is removed; a restart reloads code from flash.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does every detector end in a correct restart with resume? | T.01.215-E — in ap30emu flip one bit in (a) registered code, (b) a task struct, (c) the settings RAM image before a commit, (d) the CPU handler's dispatcher; observe detection time and the restart | detected within one scan pass / next switch / at commit / ≤ 0.5 s; music back ≈ 0.72 s; no corrupt record written | any undetected persisted corruption or a restart loop | R.010204-2; E.010204-1 |
| Real scan cost per byte | T.15.010-W — time `kg_step` over a known range at 144 and 200 MHz | ≈ 15 cycles/byte (nibble table) | > 20 cycles/byte → O.010204-1/-2/-4 matter more | scan period |
| SER of SMIC55 SRAM | none (not measurable per device; vendor data not public) | — | — | stays [S]/[U] |

## 10. Cross-links

- **Up:**
  - [A1.02.01 SRAM cell and array](01-sram-cell-and-array.md) — the 6T cell and the absence of ECC and parity.
  - [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](../09-mathematics/04-error-detection-codes.md) — CRC algebra, Hamming distances and the 2⁻³² residual.
- **Down:**
  - C10.03.02 Soft errors in SRAM — the kernel's scan, checks and reaction.
  - [A2.03.06 No ECC, no parity: silent corruption and what detects it](../../chip/03-sram-and-boot-rom/06-no-ecc-no-parity.md) — the absence as a block fact.
  - C2.07.03 Guard, monitor and seals: detecting damage to kernel memory — the integrity monitor, seals and canaries as kernel mechanisms.
  - C6.04.05 End to end: a value's CRC from the moment it is decided — the CRC kept from decision to commit.
  - C6.04.06 The undetected-error budget, per store and per year — the undetected-error budget over a life.
  - [B6.00.03 The boot-loop breaker](../../startup/08-boot-choice/03-boot-loop-breaker.md) — counts restarts and stops a loop on a permanent fault.
  - C12.07.01 Why run-time checks stay where proofs exist: the five reasons — why run-time checks stay even where proofs exist.
- **Sideways:**
  - [A1.02.02 The SRAM response-cycle model](02-response-cycle-model.md) — a late read gives the same silent symptom as an upset.
  - [A1.02.05 SRAM power-up state and data remanence](05-sram-power-up-state-and-remanence.md) — RAM that survives a reset is input, not evidence.

## 11. Sources

- RKNanoD TRM V1.0 ch12 (§ 12.2 p. 261).
- Baumann, IEEE TDMR 5(3) 2005 and IEEE Design & Test 2005; JEDEC JESD89A (and annex); Koopman, DSN 2002; Saltzer, Reed & Clark, ACM TOCS 1984.
- munix@8e4d7b4: kernel/guard/include/munix/kguard.h, kernel/guard/src/guard.c, products/ap30-player/guard/guard.c, kernel/src/sched.c,
  soc/rknanod/src/crc32.c.
- ap30emu (public emulator) restart timing.
