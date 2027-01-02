# A2.09.01 Mailbox: registers and semantics

> A2.09.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the inter-core mailbox at 0x4011_0000, how do its registers behave, and what can (and cannot) it carry? **Answer:**
four one-slot channels per direction (A→B and B→A); each channel has a 32-bit command word, a 32-bit data word and one status flag that
raises the receiving core's interrupt line (lines 9-12) when enabled. It is a **signal, not a queue and not a lock**: a second send
overwrites the first, CMD and DAT are two separate stores (not atomic), and the INTEN registers have no write mask (read-modify-write:
one writer each). There is no TRM register chapter: the layout comes from stock code on both sides and the Rockchip mailbox layout of
sister chips. MUNIX uses it as a **doorbell** only ("look at ring N"); data travel in SPSC rings in RAM, published before the doorbell
with a barrier; the receiver clears the flag *before* draining its ring. Status: layout and behaviour **SETTLED** as far as [V stock]/
[M] reach; which write raises the flag, reset values, direction enforcement **[U]** (MB2-MB4).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020901-1 | Base 0x4011_0000, 64 KiB slot; registers 0x00-0x4C known; one instance used (stock drivers take an instance argument with stride 0x50, only instance 0 used) | [V] [S] | stock-V1.7.8 · Rockchip mailbox v1 layout |
| F.020901-2 | The TRM has no register chapter: only the ch1.1 feature list ("four mailbox elements, each one data word, one command word and one flag bit that can represent one interrupt; four interrupts to MCU core, four to MPU core") and table 2-1 lines 9-12 | [V] | TRM-RKNanoD-1.0 ch1.1, table 2-1 |
| F.020901-3 | IP: Rockchip mailbox, same layout as Linux `rockchip-mailbox` (rk3368/rk3399 class) | [S] | NOTES:hardware |
| F.020901-4 | A second send on a channel overwrites the first; there is no "full" indication to the sender other than reading the status bit. The TRM says only "four mailbox elements, each … one data word, one command word register and one flag bit": the overwrite follows from that layout and was seen on the device | [D] [M] | TRM-RKNanoD-1.0 ch1.1 · REC:M3 2026-11-25 · REC:M3b 2026-12-22 |
| F.020901-5 | Register map: 0x00 A2B_INTEN (RW; bit ch raises core B's line for A→B channel ch); 0x04 A2B_STATUS (RW1C; A→B pending); 0x08 + 8·ch A2B_CMD(ch); 0x0C + 8·ch A2B_DAT(ch); 0x28 B2A_INTEN; 0x2C B2A_STATUS (RW1C); 0x30 + 8·ch B2A_CMD(ch); 0x34 + 8·ch B2A_DAT(ch); 0x50-0xFF nothing known (the 0x50 instance stride points here) | [V] [S] | stock-V1.7.8 · Rockchip layout |
| F.020901-6 | INTEN reset value 0 ([U] for A2B_INTEN); STATUS reset 0 ([U] for A2B_STATUS); CMD/DAT reset values unknown | [U] | — |
| F.020901-7 | Which write raises the flag is unverified on the AP30; the Echo Mini study says DAT; both stock sides write CMD then DAT | [S] [V] [U] | EXT-echo-mini-newfw-ETUDE · stock-V1.7.8 |
| F.020901-8 | CMD/DAT keep their values after STATUS is cleared (stock core A clears first, reads after) | [V] | stock-V1.7.8 |
| F.020901-9 | Each line is level-high: asserted while STATUS bit ch AND INTEN bit ch; the handler must write 1 << ch to the receiving direction's STATUS before returning, or it re-enters at once | [S] [D] | Rockchip layout |
| F.020901-10 | No DMA request | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020901-11 | Stock core A: send routines (CMD then DAT, channels 0-3), interrupt enable/disable (RMW of B2A_INTEN), status clear and read routines; its core-B power-up routine clears and enables B→A channels 0 and 3 (lines 9 and 12); the stock music start adds channels 1, 2. Core B (every codec module): the stock mailbox routines (enable and clear the A2B interrupt, read the A2B command and data, write the B2A command and data) | [V] | stock-V1.7.8 |
| F.020901-12 | Stock channel roles: 0 system (ready / hold), 1 decoder control/status, 2 file service (core B asks core A to read file data; core A runs the file system **inside the mailbox interrupt**, IRQ 11), 3 debug print; no check that the previous message was consumed (lock-step protocol) | [V] | stock-V1.7.8 |
| F.020901-13 | MUNIX `coreb.c`: `rk_mbox_init` (gate on, reset pulse, both INTENs 0, both STATUS = 0xF), `rk_mbox_ring(ch, cmd, dat)` (CMD then DAT), `rk_mbox_enable` (RMW `B2A_INTEN \|=`), `rk_mbox_ack` (B2A_STATUS = 1 << ch); both STATUS cleared before releasing core B (coreb.c:281-286); doorbell only, payloads in SPSC rings with DMB/DSB before the doorbell. `rk_mbox_init` writes A2B_INTEN (core B's register) only while core B is in reset | [V] | munix@8e4d7b4 (code) |
| F.020901-14 | Access cost: APB ≈ 80 ns from core A; ≈ 12 core-B cycles from core B | [M] | REC:T10 |
| F.020901-15 | Doorbell send cost `DSB; STR CMD; STR DAT` ≈ 1 + drain + 2 APB stores; an APB store costs ≈ 2 pclk (row H8: 3.62 cycles at 48 MHz / ÷2, 15.50 at 200 MHz / ÷8), so the send is ≈ 10 cycles at 48 MHz and ≈ 2 × 15.5 + DSB ≈ 35 cycles at 200 MHz (≈ 2 × 8 + DSB ≈ 20 cycles at T-144 with pclk 36); receive on core B: IRQ entry/exit (core B unmeasured; core A 21.0 / 26.0 cycles at 48 / 200 MHz) + status clear 8.7 + `DSB` drain ≈ 40 cycles at 48 MHz; the whole cross-core message measured end to end: 42.9 µs (C1.00.05) | [D] [M] | REC:T10 2026-12-21/22 (rows H8, IRQ) |
| F.020901-16 | Doorbell latency core A → core B ≈ 0.3-0.5 µs (2 × ~80 ns APB stores, the second waiting for the bus; flag-to-line; core B entry 12 cycles at 100 MHz = 120 ns); measured protocol figures: ring echo round trip 42 µs including the dispatcher's work; start to READY 36 µs | [V] [D] [M] | ARM-DDI0337H 12-cycle entry · REC:M3 |
| F.020901-17 | As a data channel: 8 bytes per handshake; at ~1 µs per handshake ≈ 8 MB/s best case, in practice limited by the ISR on each side | [D] | — |



## 3. Derivation
**D1. Lemma D1 — doorbell after publication.** Sender: publish the ring entry (P2), `DSB`, then write CMD/DAT. The status bit
can rise only after the `DSB` finished, i.e. after the ring stores were performed; the receiver's ring loads happen after its interrupt,
hence see the data. A `DMB` suffices when ring and doorbell are both issued by the same core (ARMv7-M orders device accesses among
themselves but not normal-memory stores against device stores without a barrier) [V v7M-ARM A3.7; D]. ∎

**D2. Lemma D2 — clear before read.** Receiver: clear status, `DSB`, then load the ring head H. Case 1: the next doorbell's status rose
before the clear → its data was published before (D1) and the load after the clear sees it. Case 2: it rose after the clear → the IRQ
is pending again and the handler runs again (maybe for nothing). Without the `DSB`, the clear store (System bus, ~8.7 cycles) may still
be in the write buffer while the H load (DCode) is performed: the load sees old H, then the clear lands and erases a doorbell that came
between — a lost wake-up. So the `DSB` is a correctness requirement [D from M3-TRM 12.11 + bus split 12.4/12.5]. ∎ What would break it:
a mailbox whose flag could be cleared by the sender (MB3) — then a sender-side clear could still erase a doorbell; defended by "ring
index is the truth, flag is a hint" (R.020901-3).

**D3. Why the mailbox carries hints, not data.** From F.020901-4 (overwrite) and F.020901-7 (two non-atomic stores), a message of more
than one word, or two messages before the receiver runs, can be lost or torn; a doorbell that only says "something new in ring N" is
idempotent: losing or merging doorbells loses nothing, since the ring holds every entry (P7 in C3.07.10 P7: the mailbox as a doorbell).

**D4. Lemma D3 — sleep.** `CPSID i; if ring empty: DSB; WFI; CPSIE i`: an interrupt that pends after the check wakes WFI although
PRIMASK is set [V v7M B1.5.19], so check and sleep are atomic against the doorbell ([A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md)).

**D5. Doorbell suppression (optimisation).** Producer: publish H, `DMB`, load the consumer's `sleeping` word; ring only if it may
sleep. Consumer: store `sleeping = 1`, `DMB`, load H, sleep only if still empty. Store-buffering litmus: with both DMBs at least one
side sees the other's store, so either the producer rings or the consumer does not sleep (C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020901-1 | Each INTEN register is read-modify-written by software and the mailbox has no lock: two writers of one register lose updates; the hardware gives each direction's STATUS/INTEN to one side (A2B to core B, B2A to core A) | F.020901-5, -11 | 0 (ownership by code) [D] | enables silently flipped; lost doorbells | SETTLED (forced by F.020901-1..-8) | C1.01.08 mailbox contract; C3.07 cross-core |
| R.020901-2 | CMD, DAT and the flag are separate stores with no ordering of their own: a receiver woken by the flag sees stale ring data unless the sender's data are visible (DMB/DSB) before the doorbell | D1; F.020901-7 | one DMB/DSB + 2 APB stores per send (≈ 10 cycles at 48 MHz, ≈ 35 at 200 MHz) [D] | receiver sees stale ring data | SETTLED (proof, C12) | C3.07 cross-core (doorbell); C12 proofs |
| R.020901-3 | The flag is one bit per channel and a second send overwrites the first (F.020901-4): the flag can only be a hint; a wake-up can be lost between clear and drain unless the receiver clears first and drains after | D2, D3 | one store + DSB per receive + a ring drain; a timeout poll per receiver (≈ one check per tick) [D] | lost wake-up | SETTLED (proof; the doorbell's data waits can lose a wake-up bounded only by SysTick, TLA P-1) | C3.07 cross-core; C12.05.04 model-check results |
| R.020901-4 | A channel holds one CMD and one DAT word and no queue: any payload larger than that, or any second message before the receiver reads, is overwritten | D3 | RAM for the rings (≈ 64-256 B each) [D] | overwritten or torn messages | SETTLED (forced by F.020901-1..-8) | C3.07 (SPSC rings) |
| R.020901-5 | Core A's mailbox handler receives words core B wrote: the decoder modules on core B (today) process hostile files, so the words are untrusted input (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) and every word from core B is validated before use | F.020901-4; § 8 | a few dozen cycles per message (validation) [D] | confused deputy: core A acting on a bad word | WORKING | C1.01.08; C11 hostile inputs |
| R.020901-6 | After a core-B crash or restart CMD/DAT/flags and enables may hold stale values (no reset by the restart itself) | F.020901-8 | one reset pulse + ring invalidation per core-B start [D] | stale messages read as new | SETTLED (forced by F.020901-1..-8) | B5.01.04 door op 4 (mailbox reset before start); C3.06.08 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020901-1 | Two sends on one channel before the receiver runs | first doorbell lost; harmless (rings carry data) | — |
| E.020901-2 | Receiver clears STATUS after reading the ring while a new doorbell arrives | would miss it → clear before drain (R.020901-3) | — |
| E.020901-3 | Core B reset mid-send (CMD written, DAT not) | half message, flag maybe not raised; core A ignores the slot after restart (generation) | — |
| E.020901-4 | Handler forgets to clear | storm; neither kick path runs, so the WDT catches it | — |
| E.020901-5 | Core B rings at a rate that starves core A | core A masks the line and polls the ring on its own schedule (rate limit) | — |
| E.020901-6 | Stock runs the file system inside the mailbox interrupt | MUNIX never does long work in the doorbell handler (it wakes a thread) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020901-1 | One channel per direction as a doorbell, all traffic in rings | fewer ISRs, batching | — (MUNIX's design) | high | — | adopted by C3.07 (one doorbell per direction) |
| O.020901-2 | Doorbell suppression via a `sleeping` word (D5) | saves ~0.3-0.5 µs + one ISR (~40 cycles on core B) per message when the receiver is awake | one shared word, two DMBs | medium [D] | proof D5 | pending in C3.07 (sleeping word; TLA P-1) |
| O.020901-3 | Hardware locks at 0x100 (if present) | a real inter-core lock without Peterson | — | only after MB1 | [A2.09.02 Mailbox: the ATOMIC_LOCK question](02-atomic-lock-question.md) | pending in C3.07.11 (only if MB1 finds locks) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020901-1 | a doorbell | overwrite, or a wrong clear (sender clears its own flag) | ring sequence numbers + timeout poll | receiver drains on timeout | R.020901-3 |
| C.020901-2 | a control message | stale CMD/DAT after a core restart interpreted as new | generation counter | reset mailbox + rings, restart stream | R.020901-6 |
| C.020901-3 | a ring entry | core B stops mid-write | sequence number + checksum per control entry | discard entry, restart stream | prefix property of P2 (C3.07.05 P2: the SPSC ring (Lamport) with free-running counters) |

## 8. Protection and security
The mailbox is a cross-core injection point. A compromised core B (decoder exploited by a hostile file) can (a) spoof any request to
core A (e.g. "read file handle X at offset Y into address Z"), making core A a confused deputy; (b) clear or forge flags; (c) write the
A2B registers too (no direction enforcement in hardware, unless MB3 refutes) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: R.020901-5 (validate everything, never take a raw
pointer from core B), R.020901-3 (flags are hints). Residual: denial of service by flooding (rate limit, E.020901-5). Dangerous-register
rows: [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) class M.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| MB2: which write raises the flag? Core B in WFI with A2B_INTEN = 1; core A writes A2B_CMD(0) only, waits 100 µs, reads A2B_STATUS; then writes A2B_DAT(0) | T.02.281-D | flag after DAT only | flag after CMD (then send DAT first, CMD last) | R.020901-2 store order |
| MB3: can core A clear A2B_STATUS (its own outgoing flag)? Raise A2B ch1 with core B's IRQ masked; core A writes A2B_STATUS = 2; core B reads STATUS | T.02.282-D | cleared (no direction enforcement) | still set (direction enforced: a free defence) | § 8 (c) |
| MB4: reset values of CMD/DAT — read all 16 words after the reset pulse | T.02.283-D | 0 | non-zero (never trust them before the first write) | R.020901-6 |



## 10. Cross-links
- Up: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (lines 9-12), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (memory model), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) (write buffer).
- Down: C3.07.10 P7: the mailbox as a doorbell (P7 doorbell), C3.07.05 P2: the SPSC ring (Lamport) with free-running counters (SPSC ring), C3.06.02 The CPU handler's dispatcher: structure, size, place in the kernel image (dispatcher), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (core-B gadgets).
- Sideways: [A2.09.02 Mailbox: the ATOMIC_LOCK question](02-atomic-lock-question.md) (lock question), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](03-routing-and-power.md) (routing and power).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): stock-V1.7.8, TRM-RKNanoD-1.0, REC:M3, REC:M3b, EXT-echo-mini-newfw-ETUDE, munix@8e4d7b4, REC:T10, ARM-DDI0337H.
