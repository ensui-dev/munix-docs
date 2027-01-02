# A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator

> A2.27.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
SYNTH (0x6005_0000, on the PD_LOGIC AHB peripheral window, TRM ch27) performs MPEG-1 layer III polyphase synthesis: software writes a
channel/phase word and the 32 subband samples of one slot (Q28; the store to the 32nd starts it); the block matrixes them, shifts the vector
into a 1024 × 20-bit history SRAM, applies the 512-tap window from its ROM and returns 32 **signed 16-bit PCM** samples,
`saturate16(round(y·2^−13))`, 99.99 % within 1 LSB of a floating-point reference, 2 LSB at most. Completion raises IRQ 1 (which reaches core
B) and makes +0x80C non-zero. It is CPU-fed across the bridge: ≈ 500-660 core-B cycles per slot against ~3,400-4,400 for software synthesis,
so it **saves ~8-10 % of core B** at 100 MHz on 44.1 kHz stereo MP3 — at the price of a 16-bit saturated output that fails ISO/IEC 11172-4
full accuracy and a ≥ 24-bit lossy-output chain, and of a cross-domain dependency (core B using a block whose clock and reset core A
controls). Stock does all MP3 synthesis here; today's MUNIX uses software and never gates it (**MUNIX, not fixed**). What the hardware forces: 4 KiB of history
storage outside the memory model while clocked; so an unused block is held in reset and gated, and the window is data-only in the address rules. Status: facts from the TRM + stock + a sister player; cost [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022701-1 | Base 0x60050000 (a 64 KiB window in the address map; the firmware uses it); the TRM's figure 27-2 shows 0x6204_4000-0x6204_5FFC (8 KiB); the sister-player study reports core A reaching it at 0x62044000, unverified here | [V] + [V stock V1.7.8] + [S sister-player study] | RK-TRM-1.0 fig. 2-1; fig. 27-2 p. 425; STOCK-V1.7.8 |
| F.022701-2 | TRM ch27 pp. 424-425: overview, features, block diagram, memory map, **no register descriptions** | [V (absence)] | RK-TRM-1.0 ch27 |
| F.022701-3 | The IP is a Rockchip in-house MP3 helper | [V TRM] | RK-TRM-1.0 ch27 |
| F.022701-4 | It sits in the **AHB peripheral window of PD_LOGIC** (fig. 1-1, beside DMAC1 and IMDCT36) — not under the APB; core B reaches it across the AHB-to-AHB bridge; power domain PD_LOGIC (`hclk_logic_pre` group), unaffected by PD_HIGH off | [V] | RK-TRM-1.0 fig. 1-1 p. 16, fig. 3-4, table 5-1 |
| F.022701-5 | Structure: an "MP3 Subband Synthesis calculation cell" with SRAM0 (32 × 32-bit, input of the first stage and result of the last), SRAM1 (1024 × 20-bit, "a fifo buffer" = the synthesis history), a 1024 × 20-bit coefficient ROM, a controller, an AHB slave interface and an interrupt output; "the process depends on the channel & phase which are set in register before" | [V] | RK-TRM-1.0 27.1-27.2 |
| F.022701-6 | Function: 32 subband samples of one time slot → 32 PCM samples (matrixing into a 64-value vector, a shift into a per-channel history, a 512-tap window, a sum); all in hardware; output signed 16-bit in the low half-word, `out = saturate16(round(y · 2^-13))`; accuracy 99.99 % within 1 LSB of a floating-point reference, 2 LSB at most | [S ISO 11172-3 structure] + [S sister-player study] + [V stock V1.7.8 output path] | STOCK-V1.7.8 |
| F.022701-7 | 1024 history entries = 2 channels × 16 phases × 32 values (the standard's 1024-entry V vector per channel shrinks to 512 by symmetry); the block's layout is unknown | [D] + [U] | — |
| F.022701-8 | Trigger/completion: the store of the 32nd input word (+0x07C) starts the computation (no start register); completion raises IRQ 1 and makes +0x80C read non-zero (pollable) | [V stock V1.7.8] + [S sister-player study] | STOCK-V1.7.8 |
| F.022701-9 | Clock `hclk_synth`, gate CLKGATE6[14] (id 0x6e), reset 0 = on; soft reset SOFTRST0[15] `synth_srst_sel` (id 0x0f), reset 0 = released | [V] | RK-TRM-1.0 p. 43, p. 48, fig. 3-4 G6_14 |
| F.022701-10 | IRQ 1 `synth_int`, level, active high; **reaches core B's NVIC** (stock registers it as core-B exception 17; MP3 plays); core A unknown; IRQ 1 goes pending at the end of **every** slot (165,456 of 165,456 checked in the sister-player study); acknowledge: stock's handler writes +0x810 = 0; +0x80C = 0x11 is written in the unused DMA-path handler and after each polled slot in the study; which write drops the line is not separated | [V RK-TRM-1.0 table 2-1] + [V stock V1.7.8] + [M by use] + [S] + [U] | RK-TRM-1.0; STOCK-V1.7.8; test T.A2.564-W |
| F.022701-11 | No DMA request; stock copies with the CPU | [V RK-TRM-1.0 table 2-2] + [V stock V1.7.8] | RK-TRM-1.0; STOCK-V1.7.8 |
| F.022701-12 | Register map: 0x0000-0x007C SRAM0[0..31] (write 32 subband samples; the store to 0x007C starts; afterwards 32 PCM samples, 16-bit low half); 0x0080-0x07FC unmapped; 0x0800 EN (1 on, 0 off); 0x0804 CHPH = `channel \| (15 − phase) << 1` (bit 0 channel, bits 4:1 the inverted slot phase), written before each slot; 0x0808 never written (the third of "5 words"); 0x080C STAT/ACK (reads non-zero when done; write 0x11 to acknowledge); 0x0810 IACK (written 0 at start-up and in the IRQ-1 handler); 0x0814-0x0FFC unmapped; 0x1000-0x1FFC SRAM1[0..1023] history (20 bits in 32-bit slots), zeroed by software (all 4 KiB) at every decoder reset (open, seek, mute after an error); 0x2000-0xFFFF aliasing unknown | [V RK-TRM-1.0] + [V stock V1.7.8] + [S sister-player study] + [U] | RK-TRM-1.0; STOCK-V1.7.8; test T.A2.563-W |
| F.022701-13 | Memory attribute: the External RAM region, **Normal WBWA, executable** (default map, no MPU) | [V] | ARM-M3-TRM-r2p0 § 4.1 table 4-2 |
| F.022701-14 | Bus cost from core B: each access crosses the bridge — core B's crossing into SYSRAM0 is 8.7-9.4 cycles at 48 MHz, 5.8-7.3 at 100 MHz (load 7.25 / store 5.75), 8.7-10.4 at 200 MHz — plus unknown slave waits; IRQ entry+exit 21.0-26.0 cycles on core A (core B not measured) | [M REC:T10 rows G1/G2, C2] + [U] | REC:T10 |
| F.022701-15 | Stock core A ungates (0x6e) and releases (0x0f) SYNTH with IMDCT36 before loading the MP3 module, and undoes it after | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022701-16 | Stock core B enables the block at MP3 start (with IMDCT36) and disables it at exit; a granule's first slot is started by writing the channel and phase, then the 32 inputs in ascending order (the trigger word last); the IRQ-1 handler acknowledges, copies the 32 results out, converts them to PCM (mono duplicates channel 0) and starts the next slot — running from the interrupt until the granule's slots are used up, so the CPU decodes the next granule meanwhile; its waits are bounded; 79 register accesses in a trace of the image; no software synthesis fallback in that module | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022701-17 | A library quirk on this path: a synthesis function called with 4 arguments but defined with 3 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022701-18 | The accelerator itself was busy ~7 % of real time on 44.1 kHz stereo MP3 | [S sister-player study] | — |
| F.022701-19 | Today nothing touches SYNTH; MP3 synthesis runs in software for 24-bit accuracy; today's sample chain is 24-in-32 | [V munix@8e4d7b4 (absence)] | MUNIX@8e4d7b4 coreb/modules/mp3/mp3.c |
| F.022701-20 | TRM slips: a garbled feature line "One 32x32-bits and SRAM0"; "SRAM1 … used as a fifo buffer" while software zeroes it as a history; five register words, +0x808 of unknown use | [V] | RK-TRM-1.0 pp. 424-425 |
| F.A22701-1 | A store to a gated **APB** block is lost silently and a read returns the old value; HIGHRAM with **PD_HIGH off** reads 0 — both without a hang; a **powered, clock-gated AHB target on core B's side** hung in an earlier run; for this AHB slave across the bridge with its clock gated the outcome is not measured: a stall is possible | [M REC:T22 2027-01-01] + [M REC:T35 2027-01-01] + [M REC:M3] + [U this block] | REC:T22; REC:T35; REC:M3; A2.02.07 |

## 3. Derivation
**D1. Cost per slot (CPU-fed from core B).** One estimate: 1 CHPH store + 32 stores × ~8.7 + 32 loads × ~9.4 + 2 acks × ~8.7 + IRQ ~26 +
32 local stores of the copy ≈ 9 + 278 + 301 + 17 + 26 + 32 ≈ **660 cycles ≈ 6.6 µs at 100 MHz** [D]. Another: 64 × ~6.5 ≈ 420 + the
interrupt + bookkeeping ≈ **500-650 cycles** [D]. (The same structure; per-access cost assumed 6.5 vs 8.7-9.4 cycles — the 100 MHz vs the
48/200 MHz rows of REC:T10; both rest on an unmeasured slave wait [U]; FC-42.) Slots/s at 44.1 kHz stereo = 44100/32 × 2 = 2,756 →
≈ 1.4-1.8 M cycles/s = **1.4-1.8 % of core B at 100 MHz, 1.0-1.3 % at 144 MHz** [D]; the block's compute overlaps the CPU's granule decoding
(IRQ-chained).

**D2. Gain.** Software synthesis ≈ 3,400-4,400 cycles per slot and channel → SYNTH **saves ~8-10 % of core B at 100 MHz (~6-7 % at
144 MHz)** on 44.1 kHz stereo MP3 [D]. Break-even: the hardware path wins if software costs more than ~660 cycles per slot (~21 cycles per
output sample) [D].

**D3. Accuracy price.** A 16-bit saturated output → at most ~96 dB dynamic range (6.02·16) and no headroom above full scale; a 1-2 LSB
error fails ISO/IEC 11172-4 full accuracy and a ≥ 24-bit lossy-output chain [D]. Hence the software path.

**D4. Cross-domain edge.** SYNTH sits in PD_LOGIC; its clock and reset are core A's (`hclk_synth`, SOFTRST0 bit 15) while core B is its
user: a cross-core ownership edge (core A must sequence gate/reset around core B's use) [D].

**D5. History damage radius.** The 512-tap window covers 16 slots: a damaged history entry distorts up to 16 × 32 = 512 samples ≈
**11.6 ms at 44.1 kHz**, at up to full-scale amplitude, then heals [D].

**D6. Zeroing cost.** SRAM1 = 1024 word stores across the bridge ≈ 6-9 k core-B cycles ≈ **60-90 µs at 100 MHz** per stream start [D].

**D7. Access to a gated block.** The evidence splits by case [F.A22701-1]: quiet loss on the APB and with PD_HIGH off, a hang for a powered,
clock-gated AHB target on core B's side. SYNTH is an AHB slave behind the bridge, so an access after gating may stall core B [D, U]; if it
does not, the damage is a handler waiting for an IRQ 1 that never comes, or garbage PCM [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022701-1 | Left clocked and out of reset, the block burns its clock tree and offers 4 KiB of history storage outside the memory model; the off-state is SOFTRST0[15] = 1 then CLKGATE6[14] = 1, re-asserted after every reset incl. SYSRESETREQ | D3, § 8 | 0 B · ~8 B · 2 masked stores per start · −µA [U] | idle power; 4 KiB unaccounted RAM (**MUNIX, not fixed**) | SETTLED (forced by F.022701-9/-12) | B3.02.05 unused blocks keep-off policy; C1.01.21 |
| R.022701-2 | The output is 16-bit saturated with a 1-2 LSB error: it is usable only where that accuracy is acceptable, and its energy gain is unmeasured | D2, D3 | 0 | 16-bit output where 24-bit is promised | SETTLED (forced by F.022701-6) | C7.12.03 SYNTH and IMDCT36 opt-in (a MUNIX codec module chosen and paid for by the firmware) |
| R.022701-3 | One history per channel, a store-triggered start, a level interrupt with an unseparated acknowledge: one owner and one stream; the handler acknowledges first (both +0x810 = 0 and +0x80C = 0x11 until the test separates them); trigger by a plain STR, never STM/LDM in IT blocks; word stores only; a bounded wait for outstanding slots before EN = 0 | D4, D5, § 7 | ~80 B if ever used | livelock, a corrupt history, mixed streams | SETTLED (forced by F.022701-8/-10/-12) | C7.12.03 |
| R.022701-4 | The history keeps the previous stream's samples; unzeroed, the first 16 slots of a new stream mix with it | D5 | 60-90 µs per stream start | a click / smear of ~11.6 ms | SETTLED (forced by F.022701-5/-12) | C7.12.03 |
| R.022701-5 | The window is Normal, executable memory reachable from both cores: the address rules treat it as data-only | § 8, F.022701-13 | 0 at run time (checker: data-only range) | covert storage; executing SRAM (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.022701-13 and the absent MPU) | C5.03.01 the checker |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022701-1 | seek / stream switch without zeroing SRAM1 | the first 16 slots mix with the old history (~11.6 ms click/smear): zero | — |
| E.022701-2 | mono stream | channel 0 only, duplicated (stock); a consistent channel bit | — |
| E.022701-3 | outputs read before completion | partial: completion from IRQ 1 or STAT ≠ 0 | — |
| E.022701-4 | core B late in the handler | the slot chain stalls; no data loss in the block (one slot in flight); the PCM ring absorbs it | — |
| E.022701-5 | two streams (a future crossfade) | a shared history per channel → mixed: one stream, or software for the second | — |
| E.022701-6 | overflowing inputs | saturate16 at the output: keep Q28 headroom in software | — |
| E.022701-7 | hclk_logic lowered (core-A clock steps) | the block slows proportionally; per-slot latency grows | — |
| E.022701-8 | PD_HIGH off while clocked | its only user (core B) is gone, the block idle: gate it in core-B teardown | — |
| E.022701-9 | SYSRESETREQ | the CRU as it was [M REC:M13a]: gate/reset at start-up | — |
| E.A22701-1 | an access after the block was gated | possibly a stall (an AHB target) [U]; otherwise a waiting handler hangs on a missing IRQ 1 | T.A2.562-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022701-1 | Gate + reset at start-up | idle clock power (small) [U]; removes 4 KiB of covert storage | 0 · ~8 B · 2 masked stores · −µA [U] | high | — | deferred: B3.02.05 unused blocks |
| O.022701-2 | Hardware MP3 synthesis for a low-power profile | ~8-10 % of core B at 100 MHz on 44.1 kHz stereo MP3 | ~300 B driver · 60-90 µs per stream start · 16-bit output, 1-2 LSB error | medium | T.08.035-W (energy) | open: C7.12.03 (a module a firmware may choose) |
| O.022701-3 | Zero SRAM1 by DMAC1 from core A instead of 1024 bridge stores from core B | ~60-90 µs of core B per stream start | cross-core sequencing | low | — | rejected (coordination costs more) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022701-1 | ≤ 11.6 ms of audio (up to full scale) per damaged entry | SRAM1 written mid-stream | none | heals after 16 slots | single writer; zero at stream start |
| C.022701-2 | ≥ 16 slots (distortion, crosstalk) | CHPH wrong (phase or channel) | none | heals | only the slot loop writes it |
| C.022701-3 | one history entry + slot-chain sync | a wrong-time or repeated trigger (a restarted STM in an IT block / after a fault): the previous PCM taken as subband inputs, a stray IRQ starts the next slot early; in stock's global "next slot" state this can lead to out-of-range slot-index writes into PCM buffers (the fault is sure, from the code; the trigger is unsure: it needs code already running on the player, and no path from a music file is known) (**original Hidizs firmware**) | none | heals (audio); a software hazard | a plain STR trigger |
| C.022701-4 | core-B liveness | IACK/ACK not written → level IRQ 1 re-enters forever | liveness (core A) | core restart | the handler acks first |
| C.022701-5 | playback (silence) / core B waiting | EN = 0, SOFTRST0[15] or CLKGATE6[14] while a slot is pending; an access to a gated block (no IRQ 1 ever) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | liveness | core restart | gate/reset only after the module stopped |
| C.022701-6 | SRAM1 entries | byte/unaligned stores (Normal memory), effect on a 20-bit entry unknown | none | zero | word stores only |
| C.022701-7 | control flow | a branch into 0x6005xxxx (executable) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | fault record | fault handler | R.022701-5 |

## 8. Protection and security
A slave without DMA: no access to system memory. Reach: any code on either core (no MPU). **Unaccounted storage: SRAM1 is 4 KiB** (2.5 KiB
of 20-bit payload) outside the kernel's memory model, reachable by both cores while clocked: a covert channel or a hiding place across task
lifetimes [D], and today nothing gates or resets the block (**MUNIX, not fixed**); whether SOFTRST clears it is unknown [U]; gating makes it unreachable (an access may stall, or read stale values). A core-B handler waiting for an IRQ 1 from a gated block hangs its core; the watchdog must treat a stalled core B as a hang
(C3.06.08). Containment: R.022701-1/-5 (2 CRU writes; software confinement of 0x6005xxxx and of the CRU). Weakest path: core-B code
(trusted) reaches it. Persistence: none across power-off.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022701-1 | T.A2.562-W (device): core A, PD_HIGH off, SYNTH ungated: write/read SRAM1[0]; then gate and repeat | reads back; gated: a stall → watchdog [U] | 0 with PD_HIGH off: it is in PD_HIGH; gated without a stall: the AHB case is quiet too | F.022701-4, E.A22701-1 |
| Q.022701-2 | T.A2.563-W (device): write 0xFFFFFFFF to SRAM1[0], read | 0x000FFFFF or a 20-bit sign extension [U which] | the full 32 bits kept | F.022701-12 |
| Q.022701-3 | T.A2.564-W (device): line masked, run one slot, write only +0x810 = 0, clear ICPR, read pending | stays cleared (IACK is the one) [U] | pending returns: +0x80C = 0x11 needed | R.022701-3 |
| Q.022701-4 | T.A2.565-W (device): a pattern in SRAM1, pulse SOFTRST0[15], read | kept [U] | zeros | whether a reset clears SRAM1 (§ 8) |
| Q.022701-5 | T.A2.566-W (device): core A writes SRAM0[0] at 0x60050000, reads 0x62044000 | the same value or a fault [U] | a different value without fault | F.022701-1 |
| Q.022701-6 | T.A2.567-W (device): core A enables line 1, core B runs one slot | not pending on core A [U] | pending | F.022701-10 |
| Q.022701-7 | T.08.035-W (meter + device): core-B share and current draw with and without SYNTH on an MP3 stream | ~8-10 % core B saved; a measurable current difference | no measurable energy gain: drop the option | R.022701-2 |

## 10. Cross-links
- Up: [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) — the AHB window; [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) — PD_LOGIC; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) — bridge cycles; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — quiet loss; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 1.
- Down: C7.12.03 SYNTH and IMDCT36: accuracy cost vs battery (opt-in only) — when it may be used; C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek — the MP3 module's choice; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — gate and reset at start-up; C5.03.01 The checker in the kernel: passes, tables, where it runs — data-only range.
- Sideways: [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) — its twin; [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) — the DMA-fed accelerator.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch27 (pp. 424-425), fig. 1-1, fig. 2-1, fig. 3-4, pp. 43, 48, tables 2-1, 2-2, 5-1.
- ARM-M3-TRM-r2p0 § 4.1 table 4-2. ISO/IEC 11172-3 / 11172-4 [S].
- MUNIX@8e4d7b4 (coreb/modules/mp3/mp3.c: software synthesis; no SYNTH code).
- STOCK-V1.7.8 (core-A codec start/stop; core-B MP3 synthesis paths).
- REC:T10, REC:M13a, REC:T22 (2027-01-01), REC:T35 (2027-01-01). A public study of the sister player [S].
