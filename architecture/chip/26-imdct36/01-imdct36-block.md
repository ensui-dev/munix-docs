# A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator

> A2.26.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
IMDCT36 (0x6001_0000, on the PD_LOGIC AHB peripheral window — not the APB, TRM ch28) computes the 36-point inverse MDCT of one MP3
subband: store 18 input words (the store to the 18th starts it), IRQ 7 0.4-1.5 µs later (no readable status), read 36 results; window,
overlap-add and odd-subband sign flips stay in software. 20-bit coefficient ROM; an optional pre-right-shift by 2; results within 1 LSB of
the scaled exact transform for 99.99 % of outputs. It is CPU-fed across the PD_HIGH → PD_LOGIC bridge, so the 54 crossing accesses cost
more than the arithmetic: ≈ 390-560 core-B cycles per transform, saving **≤ ~3.5 % of core B** on 44.1 kHz stereo MP3 at 100 MHz at best
(≤ 2.4 % at 144 MHz), at the price of a Q16-scaled output (about a quarter of the full-accuracy error power). Stock uses it; today's MUNIX does
not (accuracy) — but also never gates it, so it sits clocked and out of reset (**MUNIX, not fixed**). What the hardware forces: 72 bytes of writable storage outside
the memory model while clocked, and an executable Normal-memory window; so an unused block is held in reset and gated, and the window is
data-only in the address rules. Status: facts from the TRM + stock + a sister player; cost [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022601-1 | Base 0x60010000 (a 64 KiB window in the address map; the firmware uses it); the TRM's own figure 28-2 shows 0x6204_2000-0x6204_3FFC (an 8 KiB window, printed "0x6204_3fffc", one digit too many) | [V] + [V stock V1.7.8] | RK-TRM-1.0 fig. 2-1; fig. 28-2 p. 427; STOCK-V1.7.8 |
| F.022601-2 | TRM ch28 pp. 426-427: overview, features, block diagram, memory map; **no register descriptions**, no completion status | [V (absence)] | RK-TRM-1.0 ch28 |
| F.022601-3 | The IP is a Rockchip in-house MP3 helper | [V TRM] | RK-TRM-1.0 ch28 |
| F.022601-4 | It sits in the **AHB peripheral window of PD_LOGIC** (0x6000_0000 region, beside DMAC1 and SYNTH, fig. 1-1) — not under the APB; core B reaches it across the PD_HIGH → PD_LOGIC AHB-to-AHB bridge; power domain PD_LOGIC (clock in the `hclk_logic_pre` group) — it survives PD_HIGH off and is off only with VD_LOGIC | [V RK-TRM-1.0 fig. 1-1 p. 16, fig. 2-1, fig. 3-4, table 5-1] | RK-TRM-1.0 |
| F.022601-5 | Function: an "Imdct36 calculation cell" with a 54 × 32-bit memory-mapped SRAM and a 32 × 20-bit coefficient ROM; 18 inputs into the first 18 words, 36 results into the next 36; a "pre-right-shift" output mode shifts results right by 2; an interrupt signals completion | [V] | RK-TRM-1.0 28.1-28.2 |
| F.022601-6 | Transform: y[i] = Σ_{k=0..17} X[k]·cos(π/72·(2i + 1 + 18)(2k + 1)), i = 0..35, **without** window, overlap-add or odd-subband sign flip (software in stock); mode 3 returns the plain transform of the Q28 input × 2^−12; 99.99 % of outputs within 1 LSB | [S sister-player study] + [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022601-7 | A 32-entry ROM for 36 × 18 coefficients implies the core uses the cosine's symmetries (only distinct magnitudes stored) | [D] | — |
| F.022601-8 | Trigger/completion: no start register — the store to IN[17] (+0x044) starts the transform; completion is visible **only as IRQ 7** (+0x80C does not change when polled); the NVIC pending bit can be polled with the line masked, 0.4-1.5 µs after the last store | [V stock V1.7.8] + [S sister-player study] | STOCK-V1.7.8 |
| F.022601-9 | Clock `hclk_imdct`, gate CLKGATE7[14] (id 0x7e), reset 0 = on; soft reset SOFTRST0[14] `imdct_srst_sel` (id 0x0e), reset 0 = not in reset; the text extraction of fig. 3-4 misaligns gate labels by a row, the drawing shows G7_14 | [V RK-TRM-1.0 p. 44, p. 48, fig. 3-4 rendered] | RK-TRM-1.0 |
| F.022601-10 | IRQ 7 `imdct_int`, level, active high; **reaches core B's NVIC** (stock registers its handler as core-B exception 23 and MP3 plays on the device) — adds line 7 to the measured core-B set 6, 11, 12, 19, 20; reach to core A unknown; acknowledge = write 0 to +0x80C | [V RK-TRM-1.0 table 2-1] + [V stock V1.7.8] + [M by use] + [U core A] | RK-TRM-1.0; STOCK-V1.7.8; test T.A2.560-W |
| F.022601-11 | No DMA request; stock copies with the CPU | [V RK-TRM-1.0 table 2-2] + [V stock V1.7.8] | RK-TRM-1.0; STOCK-V1.7.8 |
| F.022601-12 | Register map: 0x000-0x044 IN[0..17] (RW; the store to 0x044 starts); 0x048-0x0D4 OUT[0..35] (RO); 0x0D8-0x7FC unmapped; 0x800 MODE (stock 3 at decoder start, 0 at stop; bit 0 on, bit 1 pre-right-shift); 0x804, 0x808 never written (two more of the "4 words" of registers); 0x80C ACK (write 0); above unmapped; whether the 64 KiB window aliases every 8 KiB is unknown | [V RK-TRM-1.0 fig. 28-2] + [V stock V1.7.8] + [S bit meanings] + [U] | RK-TRM-1.0; STOCK-V1.7.8; test T.A2.558-W |
| F.022601-13 | Memory attribute: 0x60000000-0x7FFFFFFF is the ARMv7-M External RAM region, **Normal, write-back write-allocate, executable** in the default map (no MPU) — not Device, not XN | [V] | ARM-M3-TRM-r2p0 § 4.1 table 4-2 |
| F.022601-14 | Bus cost from core B: each access crosses the bridge; core B's measured crossing into SYSRAM0 is 8.7-9.4 cycles at 48 MHz, 5.8-7.3 at 100 MHz (load 7.25 / store 5.75), 8.7-10.4 at 200 MHz; this slave's own waits are unknown; from core A ~1-2 cycles plus the slave's waits | [M REC:T10 rows G1/G2] + [U] + [D] | REC:T10 |
| F.022601-15 | Stock core A, at MP3 start: ungates SYNTH (0x6e) and IMDCT (0x7e), releases resets 0x0e and 0x0f, then starts core B; at stop: resets asserted, clocks gated | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022601-16 | Stock core B enables both accelerators at MP3 start (MODE = 3, SYNTH enabled) and disables them at exit; it feeds the 18 inputs with a forward word copy, so the trigger word (+0x044) is written last; its IRQ-7 handler acknowledges, copies the 36 results out and sets a done flag, and the layer-III loop windows the previous subband while it waits; 7 register accesses in a trace of the image | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022601-17 | Defects of the stock library on this path: mixed blocks decoded the wrong way round; a done flag not cleared before the mixed-block pipeline (a possible race with the accelerator) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022601-18 | Today: no driver, no gate, no reset of IMDCT36 anywhere (**MUNIX, not fixed**); the MP3 module uses a software IMDCT by design (accuracy) | [V munix@8e4d7b4 (absence)] | MUNIX@8e4d7b4 coreb/modules/mp3/mp3.c |
| F.022601-19 | LDM/STM are restarted in IT blocks or on faults; a single in-order write buffer on one bus | [V] | ARM-M3-TRM-r2p0 § 2.3.2, § 12.11 |
| F.A22601-1 | A store to an **APB** block with its clock gated is lost silently and a read returns the old value, without a stall; core-A accesses to HIGHRAM with **PD_HIGH off** read 0 without a hang; a **powered, clock-gated AHB target on core B's side** hung in an earlier run. For this AHB slave across the bridge with its clock gated the outcome is not measured: a stall is possible | [M REC:T22 2027-01-01] + [M REC:T35 2027-01-01] + [M REC:M3] + [U this block] | REC:T22; REC:T35; REC:M3; A2.02.07 |

## 3. Derivation
**D1. Cost and rate.** Per transform (FC-42): 18 stores × 5.75-8.7 + 36 loads × 7.25-10.4 + IRQ ~21-26 = 103.5-156.6 + 261-374.4 + 21-26 ≈ **390-560 core-B cycles**, i.e.
3.9-5.6 µs at 100 MHz, 2.7-3.9 µs at 144 MHz if the crossing stays ~7 cycles [D; the crossing cost at 144 MHz is not measured]; the block's
own 0.4-1.5 µs overlaps with windowing the previous subband [D]. 44.1 kHz stereo MP3, all long blocks: 44100/1152 = 38.28 frames/s × 2
granules × 2 channels × 32 subbands = **4,900 transforms/s** → 1.9-2.7 M cycles/s = 1.9-2.7 % of core B at 100 MHz, 1.3-1.9 % at 144 MHz [D].
Against a software IMDCT of 800-1,100 cycles the saving is ≤ (1,100 − 390) × 4,900 ≈ 3.5 M cycles/s ≤ 3.5 % at 100 MHz, ≤ 2.4 % at 144 MHz, and only
when all subbands are active [D]. The bridge traffic (54 crossings) dominates, not the arithmetic.

**D2. Accuracy price.** 20-bit coefficients bound the per-coefficient relative error near 2^−20 ≈ −120 dB, but the 1-LSB agreement refers
to outputs scaled by 2^−12 of a Q28 input; the Q16-scaled output takes about a quarter of the full-accuracy error power; for a 24-bit output
chain the pre-shift costs 2 bits of headroom/precision [D]. Hence the software IMDCT.

**D3. General accelerator rule.** T_acc,CPU-busy = C_setup + n·c_xfer,CPU (+ polling); CPU-fed blocks pay c_xfer ≈ 6-10 cycles per word
across the bridge, capping the gain for small jobs; accuracy is a fourth axis (an output-changing block must pass the same acceptance tests
as the CPU path) [D].

**D4. Normal-memory consequences.** The region is Normal and executable [F.022601-13]: unaligned/byte stores are split into byte/halfword
AHB writes (whether a partial write to word 17 triggers is unknown); a restarted STM writes the trigger twice (a second transform + a stray
IRQ taken as "done" for the next subband); a corrupt function pointer can branch into the SRAM and execute it over the System bus [D] (**app from storage: not reachable today · native app built into the image: MUNIX, partly fixed**). One
bus, an in-order write buffer → a DMB before the trigger is not needed for ordering (it costs 1 cycle unless the buffer is full) [V § 12.11].

**D5. Access to a gated slave.** The evidence splits by case [F.A22601-1]: quiet loss for a gated APB block and for an unpowered domain, a
hang for a powered, clock-gated AHB target on core B's side. IMDCT36 is an AHB slave reached across the bridge, so an access after its
clock is gated may stall core B (and possibly the bridge for its other PD_LOGIC accesses) [D, U]; the watchdog must treat that as a hang.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022601-1 | Left clocked and out of reset (its reset state, and what today leaves), the block burns its clock tree and offers 72 bytes of writable storage outside the memory model; the off-state is SOFTRST0[14] = 1 then CLKGATE7[14] = 1, re-asserted after every reset type incl. SYSRESETREQ (which keeps the CRU) | D1, D2, § 8 | 0 B · ~8 B · 2 masked stores per start · −µA [U] | idle clock power; a live scratch and fault target (**MUNIX, not fixed**) | SETTLED (forced by F.022601-9, F.022601-12) | B3.02.05 unused blocks keep-off policy; C1.01.21 reasons unused blocks |
| R.022601-2 | The block has one job slot, no status and a store-triggered start: one owner, one transform in flight, the handler acknowledging first, the trigger by a plain word STR after aligned word stores, no STM/LDM to the window inside IT blocks, MODE once per stream, a bounded wait for the last IRQ (e.g. 10 µs ≫ 1.5 µs) before MODE = 0 | D4, § 7 | ~60 B if ever used | livelock, early results, hang | SETTLED (forced by F.022601-8/-19) | C7.12.01 accelerator choice policy (if ever enabled) |
| R.022601-3 | MODE bit 1 alone (mode 1) gives outputs 4× larger, saturating | F.022601-12 | 0 | +12 dB clipping | SETTLED (forced by F.022601-12) | C7.12.01 |
| R.022601-4 | The window is Normal, executable memory reachable from both cores: the address rules treat it as data-only | D4, § 8, F.022601-13 | 0 at run time (checker range: data-only, never executable) | covert storage; executing SRAM (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.022601-13 and the absent MPU) | C5.03.01 the checker |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022601-1 | mixed-block granules | subbands 0-1 through the right transform (stock gets them the wrong way round) | — |
| E.022601-2 | results read before IRQ 7 | partial/old: completion only from IRQ 7 / the NVIC pending bit | — |
| E.022601-3 | two transforms in flight | the second overwrites OUT while it is copied: one in flight | — |
| E.022601-4 | core-B clock change mid-transform | unaffected (the block runs on hclk_logic) | — |
| E.022601-5 | hclk_logic lowered (today's 200 → 50 MHz core-A step; the planned divider steps) | the accelerator slows proportionally | — |
| E.022601-6 | PD_HIGH off with the block clocked | core B gone, the block idles: gate it in core-B teardown | — |
| E.022601-7 | chip sleep | the block is off; no state of value | — |
| E.022601-8 | SYSRESETREQ | the CRU is untouched [M REC:M13a]: it keeps its state; gate/reset again at start-up | — |
| E.A22601-1 | an access after the block was gated | possibly a stall (an AHB target, as in the earlier hang) [U]; never access it gated | T.A2.556-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022601-1 | Gate + reset at start-up | idle clock-tree power [U, small]; removes the covert store | 0 · ~8 B · 2 masked stores · −µA [U] | high | — | deferred: B3.02.05 unused blocks |
| O.022601-2 | A low-power MP3 mode through IMDCT36 (16-bit output acceptable) | ≤ ~3.5 % of core B at 100 MHz (≤ 2.4 % at 144) per 44.1 kHz stream | ~200 B driver · bridge traffic · accuracy (Q16) | low | an energy measurement | rejected (accuracy; a MUNIX codec-module choice, C7.11) |
| O.022601-3 | Feed by DMAC1 memory-to-memory from core A | frees core B's bridge cycles | per-subband cross-core coordination costs more than it saves | low | — | rejected |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022601-1 | one subband of one granule (an audible glitch ≤ 576 samples = 13 ms at 44.1 kHz) | a store to IN[17] at the wrong time with the handler active | none | next granule | single writer; R.022601-2 |
| C.022601-2 | core-B liveness | ACK never written / handler removed while IRQ 7 is enabled → level re-entry forever | core-B liveness (core A) | core restart | the handler acks first |
| C.022601-3 | output level (+12 dB, clipping) | MODE bit 1 changed mid-stream | none | — | MODE once per stream |
| C.022601-4 | core B (wait forever) | MODE = 0 / SOFTRST / gate while a transform is pending; stock waits without bound for IRQ 7, which never comes | liveness | restart | gate/reset only after the module stopped |
| C.022601-5 | core-B memory | a wrong-time trigger + the handler copies 36 words to a stale destination pointer (stock's global pointer): **original Hidizs firmware** (stock firmware V1.7.8: the fault is sure from the code; the trigger is unknown: it needs code already running on the player, and no path from a music file is known; V1.8.3 was not checked) | none | — | one in flight; the pointer valid for the transform's life |
| C.022601-6 | control flow | a branch into 0x6001xxxx | UsageFault likely | fault handler | R.022601-4 (no MPU) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) |

## 8. Protection and security
The block is a slave with no DMA: it cannot reach system memory. Reach: any code on either core (no MPU). **Unaccounted storage:** 18
writable words (72 bytes) that keep their value while clocked — a tiny covert channel between tasks or cores outside the memory model [D];
gating + reset removes it (whether reset clears the SRAM is unknown [U]); today nothing gates or resets it (**MUNIX, not fixed**). **Denial of service:** a core-B handler waiting for an IRQ 7 that a
gated block never raises hangs its core; the watchdog design must treat a stalled core B as a hang (C3.06.08). Containment: software
confinement of 0x6001xxxx and of the CRU; a start-up gate/reset (2 writes). Weakest path: core-B code (trusted) reaches it. Persistence:
none across power-off.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022601-1 | T.A2.556-W (device): core A, PD_HIGH off, IMDCT ungated, write and read IN[0]; then gate it and repeat | the value reads back (PD_LOGIC); gated: a stall → watchdog [U] | 0 with PD_HIGH off: it is in PD_HIGH; gated without a stall: the AHB case is quiet too | F.022601-4, E.A22601-1 |
| Q.022601-2 | T.A2.557-W (device): core A writes a pattern to 0x60010000 and reads 0x62042000 | the same pattern (alias) or a fault [U] | a different value without fault | F.022601-1 |
| Q.022601-3 | T.A2.558-W (device): a pattern at IN[0], read 0x60012000 | the pattern (an 8 KiB alias) | zero / bus error | F.022601-12 |
| Q.022601-4 | T.A2.559-W (device): a pattern to IN[0..16], pulse SOFTRST0[14], read back | kept [U] | zeros | whether a reset clears the block's memory (§ 8 covert storage) |
| Q.022601-5 | T.A2.560-W (device): core A enables line 7, core B triggers a transform, core A reads ISPR | not pending on core A [U] | pending: both cores mask it | F.022601-10 |
| Q.022601-6 | T.A2.561-W (device): time 1000 transforms from core B with TIMER1, at core B 100 and 144 MHz | 390-560 cycles | other: settles FC-42 | D1 |

## 10. Cross-links
- Up: [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) — the 0x6000_0000 AHB window; [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) — PD_LOGIC; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) — the bridge's cycles; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — quiet loss; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 7.
- Down: C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36) — why it stays unused; C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek — the MP3 module's choice; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — gate and reset at start-up; C5.03.01 The checker in the kernel: passes, tables, where it runs — data-only range.
- Sideways: [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) — its twin on the same window; [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) — the DMA-fed accelerator.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch28 (pp. 426-427), fig. 1-1, fig. 2-1, fig. 3-4, pp. 44, 48, tables 2-1, 2-2, 5-1.
- ARM-M3-TRM-r2p0 § 2.3.2, § 4.1 table 4-2, § 12.11.
- MUNIX@8e4d7b4 (coreb/modules/mp3/mp3.c: software IMDCT; no IMDCT36 code).
- STOCK-V1.7.8 (core-A codec start/stop; core-B MP3 accelerator paths).
- REC:T10, REC:M13a, REC:T22 (2027-01-01), REC:T35 (2027-01-01). A public study of the sister player [S].
