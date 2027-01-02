# A2.25.03 HIFIACC failure, reset and residue

> A2.25.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What a failed or abandoned HIFIACC block leaves behind and how the block returns to a known state. Today a failed pass force-disables
both DMAC2 channels (clearing `ChEnReg` mid-burst) and does **not** reset the block; the service then stays off until the dispatcher
restarts, and the frame whose residuals were filtered in place is lost (**MUNIX, partly fixed**). A forced stop can leave stale FIFO words or a half-finished
function for the **next** pass; the clean path is suspend → FIFO empty (bounded) → disable, CLR = 3, and a reset pulse of HIFIACC
(SOFTRST2[3]) and DMAC2 (SOFTRST3[7]) from core A; the lost frame can be re-decoded on the CPU from the bitstream still in the input ring
(C-46). Clock gate, reset and PD_HIGH belong to core A, in the verified power-off order: core B parked first, then DMA stopped, then reset
and power (C-34). After SYSRESETREQ or a core restart the block may still be mid-block (the CRU is not reset). With PD_HIGH off an access
reads 0 and drops writes without a hang (one run); with PD_HIGH on and the clock gated a stall remains possible. Memories keep data across modules unless zeroed (~20-40 µs).
Status: today's behaviour SETTLED; memory reset effects [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022503-1 | Today's pass on failure (a DMAC2 error or 30 ms) force-disables both channels (`ChEnReg` = 0x0300) and returns; the service marks itself broken and is not used again until the dispatcher restarts (its reset call runs only then) (**MUNIX, partly fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/exec/hifi.c |
| F.022503-2 | The DW DMAC's clean stop is suspend → FIFO empty → disable | [V] | RK-TRM-1.0 ch8.3 |
| F.022503-3 | Today's FLAC decoder on an accelerator failure returns "corrupt block" — "the residuals are gone": the frame is lost; the service's own comment promises nothing else ("s holds neither residuals nor samples") | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/modules/flac/flac.c, coreb/exec/hifi.c |
| F.022503-4 | Reset defaults: CLKGATE3[9] = 0 (clocked), SOFTRST2[3] = 0 (not in reset); PD_HIGH on at image entry → after any CRU reset the block is clocked and idle until core A gates it | [V reset values] + [M REC:M3] | RK-TRM-1.0; REC:M3 |
| F.022503-5 | SYSRESETREQ does not reset the CRU → HIFIACC and DMAC2 may still be running into the next image | [D from REC:M13a] | REC:M13a |
| F.022503-6 | Stock pulses SOFTRST2[3] (0x23) and SOFTRST3[7] (0x37, DMAC2) for 1 ms before each stream from core B; today core A pulses both for ≈ 1 µs when it enables them; a few hclk cycles suffice by the usual synchronous-reset rule | [V stock V1.7.8] + [V munix@8e4d7b4] + [U] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/coreb/coreb.c |
| F.022503-7 | Three cases, kept apart: (a) **PD_HIGH off**: core-A accesses to HIGHRAM and the mailbox read 0 and stores are lost, without a hang (one run, 7/7) — a hang is refuted only for this case, and HIFIACC in the same domain is expected to behave alike [D]; (b) **PD_HIGH on, the AHB clock gated** (hclk_cal_core gated): the earlier images **hung** until the watchdog; no run since contradicts it, so a stall on a clock-gated HIFIACC stays possible [U]; (c) an **APB** block with its pclk gated drops the write and returns the old value without a stall (I2C0) — APB evidence, not applicable to this AHB slave | [M REC:T35 2027-01-01] + [M REC:M3 run 2] + [M REC:T22 2027-01-01 item 10] + [D] + [U] | REC:T35; REC:M3; REC:T22; A2.02.07 |
| F.022503-8 | Today core A clocks HIFIACC and DMAC2 and releases their resets only while a mode uses them (pulse, then release; off = reset held, clocks gated); power-off = hold core B, reset HIFIACC, DMAC2 and the PD_HIGH infrastructure, gate the RAM and clocks, PD_HIGH off; core B does not check that the block is clocked and powered before its first access | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/coreb/coreb.c, coreb/exec/hifi.c |
| F.022503-9 | The FFT memories (8 KiB at 0x1000-0x2FFF) and the coefficient memories keep values after a module ends unless reset or overwritten; whether SOFTRST clears them is unknown | [S sister-player study: FFT memories hold values] + [U] | T.A2.549-W |
| F.022503-10 | INTCR = 0x00830083 sets bits of unknown meaning; IRQ 34 stays disabled in core B's NVIC | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/exec/hifi.c |
| F.022503-11 | For app safety, DMAC2 and HIFIACC should be in reset when no module needs them | [D] | — |
| F.A22503-1 | A model check of the core-B stop order found that stopping DMA before parking core B races (core B can restart a channel), while parking core B first, then stopping DMA, then resetting holds | [M model check] | C12.05.04 (model-check results) |

## 3. Derivation
**D1. Stale state after a forced stop.** A channel disabled mid-burst can leave words in HIFIACC's TX or RX FIFO and the filter's internal
counter mid-block [D from F.022503-1/-2]; the next pass then starts with stale input words (outputs shifted) or stale results (the first
outputs belong to the old block), silently [D]. Today this cannot happen within one executive run because the service stays off after a
failure [F.022503-1]; it can happen after an executive restart if nothing resets the block — today's enable path pulses the resets
[F.022503-6], which closes it. CLR = 3 (probably both FIFOs / state, meaning partly [?]) plus the reset pulse restores a known state; the
pulse also clears DMAC2.

**D2. Why the frame cannot be recomputed from the buffer.** The filter runs **in place**: on a timeout the buffer holds a mix of residuals
and filtered samples; which samples are which is unknown [D]. The frame's coded bytes are still intact in the input ring, so a CPU re-decode
of that one frame is exact (cost: one CPU frame decode, e.g. ~405 cycles/sample/channel at order 32, 24/192 — over budget for long, fine for
one frame within the ring's margin) [D]; keeping a residual copy would cost ≤ 32 KiB for 8192 samples — too much [D].

**D3. Reset scope by reset type** [D from F.022503-4/-5]:

| Reset | State | Action |
|---|---|---|
| Power-on, watchdog, CRU global | PD_HIGH on [M], HIFIACC clocked and out of reset [V RK-TRM-1.0 reset values] (the watchdog reset joins after the chip-reset counter; the CRU gate settings after it [U]) | core A gates + holds reset at boot; enable on demand |
| PD_HIGH power cycle | registers, memories, FIFOs lost | full set-up (the dispatcher's `ready` cleared) |
| Core restart only (domain kept) | HIFIACC may be mid-block from the crashed module | core A pulses SOFTRST2[3] + SOFTRST3[7] before releasing core B (the dispatcher's flag in RAM cannot know) |
| SYSRESETREQ (core A) | CRU not reset → HIFIACC/DMAC2 may still run | as a core restart |

**D4. Zeroing cost.** A SOFTRST pulse + zeroing 0x1000-0x2FFF and the coefficient areas ≈ 2100 word stores ≈ 2-4 k cycles ≈ **20-40 µs at
100 MHz, 15-30 µs at 144 MHz** [D].

**D5. Gating and power order.** Gating CLKGATE3[9] while DMAC2 streams stops the slave answering mid-burst: DMAC2's transfer cannot
complete and data are lost; with the domain powered and the clock gated a bus stall is possible (case (b) of F.022503-7) [D, U]. The verified
order for power-off is: park core B (so no code restarts a channel), then stop DMA, then reset, gate and power down [F.A22503-1]; a kill
never waits on core B (no park request), and its one home is C3.06.08 [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022503-1 | A forced stop can leave stale FIFO words and a half-finished function that corrupt the next pass silently; a known state needs a clean channel stop (suspend → FIFO empty, bounded → disable), CLR = 3 and a reset pulse of HIFIACC and DMAC2 before the next use | D1 | 0 B · ~60 B · ≈ 1 µs + the bounded drain per failure | silent corruption of the next block | SETTLED (forced by F.022503-2 and the FIFO design) | B5.01.04 door op 4 (HIFIACC/DMAC2 reset); C3.06 dispatcher |
| R.022503-2 | A core restart or SYSRESETREQ does not reset the CRU, so a new image or module can meet a running block; both resets must be pulsed before core B is released, and held with clocks gated until a mode needs the block | D3 | ≈ 1 µs per start | a new image or module meets a running block | SETTLED (forced by F.022503-5) | B5.01.04 door op 4; B3.02.09 core B held |
| R.022503-3 | The in-place filter destroys the residuals on a failure; only the input ring still holds the frame, so only a re-decode from it avoids a gap | D2, C-46 | one CPU frame decode per failure | an audible gap per failure | WORKING (C-46) | C7.04 core-B decode (failure path); C7.12.01 |
| R.022503-4 | Stopping DMA before parking core B races; gating the block while DMAC2 streams loses the transfer: the order is park core B → stop DMA → reset → gate → PD_HIGH off, and gating only after the dispatcher reports idle | D5, F.A22503-1 | 0 | DMAC2 restarted by core B / lost data | SETTLED (forced by the model check; C-34) | B5.01.04 door op 4; C3.06.08 liveness and kill (kill never waits on core B) |
| R.022503-5 | An unpowered block answers reads with 0 and drops writes without a fault (core B cannot tell from the access); a powered but clock-gated block may stall the bus; so core B needs a "clocks on, PD_HIGH on" flag from core A before the first access in a session, and a set-up is proven by a non-zero read-back | F.022503-7/-8 | 4 B · ~8 B · 1 load per session | a silently dead accelerator (every block "done" with garbage, or timeouts) | SETTLED (forced by REC:T35 and REC:M3) | C3.06 dispatcher; C1.01.07 dmac2 and hifiacc contract |
| R.022503-6 | The FFT and coefficient memories may keep data across modules; a reset pulse and zeroing (~20-40 µs) at a module switch remove it unless the reset is shown to clear them | D4 | 0 · ~30 B · 20-40 µs per module switch | residual data / a covert channel between modules (**MUNIX, not fixed**: nothing resets or zeroes the memories at a module switch) | WORKING (T.A2.549-W) | C3.06 dispatcher (module switch); C11 covert channels |
| R.022503-7 | IRQ 34's source and clear are unknown; enabling it risks a storm | F.022503-10 | 0 | a possible interrupt storm | SETTLED (forced by F.022503-10) | C3 interrupt-line ownership |
| R.022503-8 | A clocked, out-of-reset block is a live target and burns its clock tree | F.022503-4, F.022503-8 | 0 · 0 · 2 masked stores per enable/disable | idle clock power; a live target | SETTLED | B5.01.04 door op 4 |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022503-1 | timeout fires | channels stopped cleanly, block reset, frame re-decoded on the CPU | T.A2.546-W |
| E.022503-2 | core B crashes mid-block | core A stops DMAC2 (its registers reachable from core A), pulses the resets, reclaims (C3.06.08) | — |
| E.022503-3 | core-A diagnostics read HIFIACC with PD_HIGH off | the read returns 0 without a hang (REC:T35 on HIGHRAM): check the "HIGH on" flag first so a 0 is not taken as a value | T.A2.547-W |
| E.022503-4 | CLR or SOFTRST mid-block by a stray writer | FIFO and state cleared; counts mismatch → timeout; APE filter memories lost | — |
| E.022503-5 | PD_HIGH switched off while a block runs | the block is gone; accesses end quietly with 0s: forbidden by R.022503-4 | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022503-1 | Gate HIFIACC + DMAC2 clocks whenever no stream uses them | their idle clock-tree power [U] | 0 · ~20 B · per stream · −µA [U] | medium | — | adopted, built @ munix@8e4d7b4 (B5.01.04) |
| O.022503-2 | Skip memory zeroing if the reset is shown to clear the SRAMs | 20-40 µs per module switch | 0 · 0 · −20-40 µs · 0 | — | T.A2.549-W | deferred: C3.06 |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022503-1 | the next block's first samples | stale FIFO content after a forced stop | none (silent) | reset | R.022503-1 |
| C.022503-2 | the current frame | the in-place buffer half filtered at timeout | timeout | a CPU re-decode | R.022503-3 |
| C.022503-3 | another module's data confidentiality | leftovers in FFT/coefficient memories (**MUNIX, not fixed**) | — | — | R.022503-6 |
| C.022503-4 | whole-chip blocks (in stock) | core-B code writing the CRU (gates, resets) | — | — | core B never writes CRU/GRF/PMU (A2.25.01 R.022501-6) |

## 8. Protection and security
- Residual data / covert storage: a later module can read an earlier module's leftovers (decoded audio fragments: low sensitivity), or two
  cooperating modules can pass data outside the kernel's channels [D] (**MUNIX, not fixed**). Defence R.022503-6; cost 20-40 µs per switch.
- In stock a hostile module could gate core A's peripherals or reset blocks through the CRU; today core A does these writes. Core B
  never writes CRU/GRF/PMU.
- Core B runs only checked image code; these rules contain bugs, not attackers. Weakest path: a decoder module bug reaches the block, DMAC2 and
  every byte (C11) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Persistence: none beyond PD_HIGH's power (memories lost at power-off).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022503-1 | T.A2.549-W (device): write a pattern to 0xB000 and 0x1000, pulse SOFTRST2[3], read back | pattern kept (SRAM not reset) [U] | zeros: no zeroing needed | R.022503-6, O.022503-2 |
| Q.022503-2 | T.A2.554-W (device; the emulator cannot show it): force-disable both channels mid-pass, then run a known pass without CLR/reset and compare with the CPU | a mismatch in the first samples (stale words) | exact: CLR/reset not needed after a forced stop | R.022503-1 cost |
| Q.022503-3 | T.A2.555-W (device, watchdog armed, step mark): read and write HIFIACC with PD_HIGH off, then with PD_HIGH on and hclk_hifiacc gated | PD_HIGH off: 0, writes lost, no stall (as T35); clock gated: a stall → watchdog reset [U] (as M3) | clock gated without a stall: then case (b) is quiet too | F.022503-7 (b), R.022503-5 |

## 10. Cross-links
- Up: [A2.25.01 HIFIACC: the block and its modes](01-block-and-modes.md) — registers and ownership; [A2.25.02 HIFIACC DMA feed and the wait for a block](02-dma-and-wait.md) — how a pass runs and fails; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — quiet loss instead of a hang; [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md) — suspend, drain, disable.
- Down: [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) — core-B start, stop and hold incl. the accelerators' resets; C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help — the kill path; C12.05.04 Model-check results: the SPSC ring holds, the data waits can lose a wake-up, today's kill order holds — the stop order; C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36) — failure fallback.
- Sideways: R1.01.34 C-34 Order of stopping core B and its bus masters (kill vs power-off) — stop order; R1.01.46 C-46 What happens to a frame when the HIFIACC accelerator fails — the lost frame; C11.06.01 The app-security study's 56 roots, ranked by harm, with their status — accelerators in reset when unused.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch8.3, reset values of CLKGATE3/SOFTRST2/SOFTRST3.
- MUNIX@8e4d7b4: coreb/exec/hifi.c, coreb/modules/flac/flac.c, soc/rknanod/coreb/coreb.c.
- STOCK-V1.7.8 (reset pulses from core B).
- REC:M3, REC:M13a, REC:T22 (2027-01-01), REC:T35 (2027-01-01); the core-B stop-order model check (C12.05.04).
