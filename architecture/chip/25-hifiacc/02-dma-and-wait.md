# A2.25.02 HIFIACC DMA feed and the wait for a block

> A2.25.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How a HIFIACC block is fed and how long core B may wait for it. Two DMAC2 channels stream in place: memory → TX FIFO (+0x40) on request
1, RX FIFO (+0xA0) → the same buffer on request 0, burst 8, 32-bit; ≤ 0xFF8 words per DMAC2 block (today: passes of 4088 with an
`order`-sample overlap; stock: linked lists, FLAC ≤ 4608). Completion = output channel idle **and** INTSR[15]. Stock waits in WFI and polls
with **no timeout**; today's service polls with a fixed **30 ms** limit per pass. Because decode runs as a handler that never waits (C-1),
the wait needs a tight bound derived from the block: filter time ≈ n·order cycles of core B per channel (≈ 1 MAC per cycle) — n = 4096,
order 32: 1.31 ms at 100 MHz, 0.91 ms at 144 MHz, **per channel** (stereo twice that). DMA traffic is ~0.4 % of HIGHRAM1's port for 96 kHz
stereo. Buffer addresses must be in the 0x0100xxxx form and lie inside the calling module's memory (C-47; checked today). Status:
DMA words SETTLED; the tight bound open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022502-1 | DMAC2 requests 0 = hifi rx (results out of the RX FIFO +0xA0), 1 = hifi tx (samples into the TX FIFO +0x40), high level | [V] | RK-TRM-1.0 table 2-2 |
| F.022502-2 | Stock channel set-up: input channel CTL_LO `0x02109125` (32-bit, source increment, destination fixed, burst 8, M2P, interrupt enable), CFG_HI `0x807` (destination request 1); output channel CTL_LO `0x00A09425` (P2M), CFG_HI `0x007` (source request 0); blocks > 0xFF8 words chained by 24-byte linked-list items | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022502-3 | Today's service uses the same words, polled, with both channels' interrupts masked | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/exec/hifi.c |
| F.022502-4 | Stock passes HIGHRAM buffers in the 0x0103xxxx form, not core B's alias at 0; today's service converts aliases (adds 0x01000000 below it); whether DMAC2 decodes the alias at 0 is unknown | [V stock V1.7.8] + [V munix@8e4d7b4] + [U] | STOCK-V1.7.8; MUNIX@8e4d7b4 coreb/exec/hifi.c; test T.A2.552-W |
| F.022502-5 | Stock sees completion through DMAC2's interrupt (IRQ 40, core-B exception 56) and by polling `+0x08` bit 15; IRQ 34 is never registered | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022502-6 | Stock FLAC LPC subframe (order ≥ 3): it selects the FLAC function with the sample count, enables the done interrupt, writes the configuration and the coefficients (from 0xB000), starts, streams the buffer into the TX FIFO (+0x40) and back from the RX FIFO (+0xA0) by DMA, waits in `WFI` for the output channel **with no timeout**, then polls the done bit **with no timeout**. Block size capped at 4608 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022502-7 | Stock stream set-up (FLAC init): function off, interrupt and DMA watermarks set, FIFOs cleared. ALAC (lpc_quant < 12): the ALAC function with the sample count, its configuration, coefficients from 0x9000, the same DMA and waits. APE: APECFG per level/version, the memory-reset bit, X/Y function per channel, the same DMA. DSF: a memory-to-memory DMAC2 copy | [V stock V1.7.8] + [S sister-player study] | STOCK-V1.7.8 |
| F.022502-8 | Stock gates clock, reset and interrupt from core B: its DMA register helpers gate 0x39 (HIFIACC) and 0x4b (CLKGATE4[11] hclk_high_dma = DMAC2) on, pulse resets 0x37 (DMAC2, SOFTRST3[7]) and 0x23 (HIFIACC) for 1 ms, register and enable IRQ 40; the unregister helpers disable IRQ 40 and gate both clocks | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022502-9 | Today's set-up (once per dispatcher start): CLR = 3, DMACR = 0x01080108, INTCR = 0x00830083, DMAC2 enabled, both channels' transfer/error interrupts masked and cleared. One pass: FUNC = `0xA0000000 \| n << 15`, INTCR \|= 0x8000, FLACCFG, reversed coefficients to 0xB000, FUNC \|= 3, input channel 1 then output channel 0 programmed and enabled; poll until output channel idle **and** INTSR[15], or any DMAC2 error, or **30 ms**; then INTCR &= ~0x8000; on failure both channels are stopped. The whole call: orders 3-32, n ≤ 65,535, passes ≤ 0xFF8 words with an `order`-sample overlap; the service first checks that the buffer lies inside the calling module's memory | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/exec/hifi.c, coreb/exec/exec.c |
| F.022502-10 | Filter time ≈ n·order cycles of core B (one MAC per cycle) | [S sister-player study] | T.A2.550-W |
| F.022502-11 | The sister-player study raised its time limit from 5 to 30 ms after timeouts at low clocks | [S] | sister-player study |
| F.022502-12 | Block limits: n ≤ 8191 (13-bit FUNC field) [S]; one DMAC2 block ≤ 4095 items (12-bit BLOCK_TS) [V RK-TRM-1.0 ch8.3]; stock FLAC ≤ 4608; today's passes 4088 | mixed | RK-TRM-1.0 ch8.3 |
| F.022502-13 | One RAM port per HIGHRAM bank | [V] | RK-TRM-1.0 ch12; A2.03 |
| F.022502-14 | Interrupt entry+exit 21.0 / 26.0 cycles on core A at 48 / 200 MHz; on core B not measured | [M REC:T10 row C2] + [U core B] | REC:T10 |
| F.A22502-1 | Emulator, today's accelerator path, order-32 24/192 FLAC at core B 100 MHz: the longest decode step 14.3 ms against a 42.7 ms PCM ring, no gaps | [E emulator] | emulator measurements |

## 3. Derivation
**D1. Filter time and a block-derived bound.** t_filter ≈ n·N / f_coreB **per channel** [F.022502-10]: n = 4096, N = 32 → 131,072 cycles =
**1.31 ms at 100 MHz, 0.91 ms at 144 MHz, 0.66 ms at 200 MHz**; a stereo block takes twice that (2.62 / 1.82 / 1.31 ms); a 24-bit FLAC block
of 8192 samples at order 32 takes 2.6 ms per channel, **≈ 5.2 ms stereo at 100 MHz, 10.5 ms at 50 MHz** [D]; the worst field values
n = 8191, N = 32 at 36 MHz (T-144's lowest core-B point) → 7.3 ms per channel [D]. A bound of the form limit = 2 · n / r_measured (r = the
measured filter rate at the current core-B clock, T.A2.550-W), or analytically limit = k · n · N / f_coreB + t_DMA with k ≈ 2 as margin,
replaces the fixed 30 ms [D]. It must be computed from the **current** core-B clock (E.022502-3). Under C-1 this bound is part of the decode
handler's WCET: 5.2 ms per stereo block at 100 MHz against a PCM-ring margin of 40-80 ms; the emulator's longest step was 14.3 ms with a
42.7 ms ring [F.A22502-1] [D].

**D2. The polled wait is a busy handler.** The service polls for the whole filter time; as a handler step that time is lost to jobs [D].
Overlap (O.022502-1) or an interrupt-driven wait turns it into useful time.

**D3. DMA traffic.** One word in and one word out per sample, both on HIGHRAM1's single port [F.022502-13]: 2 words/sample; 96 kHz stereo
24-bit = 192 k samples/s → 384 k words/s ≈ **0.4 % of a 100 MHz port** at 1 cycle each (0.27 % at 144 MHz) [D]. Negligible, but it contends
with the CPU if the CPU decodes in the same bank meanwhile (overlap).

**D4. Pass overhead.** ~20 register writes + `order` coefficient writes + 12 DMAC2 register writes ≈ 70 accesses at 2-3 cycles (the figure
A2.25.01 uses) ≈ 140-210 cycles, plus `order` recomputed warm-up samples per extra pass [D]; negligible against n·N.

**D5. Burst granularity.** With burst 8 and n mod 8 ≠ 0 a pass ends on single requests, which HIFIACC may not raise [U]; not seen failing in
the emulator → T.A2.551-W.

**D6. Address validation.** The alias conversion passes any address ≥ 0x01000000 unchanged; without a range check DMAC2 writes up to 4n
bytes (256 KiB for n = 65,535) wherever it reaches — HIGHRAM certainly, SYSRAM likely [D]. Today the service checks [s, s + 4n) against the
calling module's memory before programming DMAC2 (C-47) [F.022502-9] (**MUNIX, fixed in main (at 8e4d7b4)**); n ≤ 8191 per FUNC run is the other bound.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022502-1 | A block takes ≈ n·order core-B cycles per channel and the block may never finish (wrong count, lost request); every wait needs a limit computed from n, order and the current core-B clock, with a fixed outer guard only until the rate is measured | D1 | 8 B · ~40 B · one multiply per pass | an unbounded handler (stock hangs core B) or a 30 ms handler step | WORKING (C-1; T.A2.550-W) | C3.06 dispatcher (decode handler WCET); C7.04 core-B decode |
| R.022502-2 | FUNC's length and the DMA item count must be equal, n ≤ 8191 per run and ≤ 0xFF8 per DMAC2 block; a mismatch leaves the filter or the input channel waiting forever | F.022502-12 | 0 (one variable) | the filter waits for input forever / the input channel stalls | SETTLED (forced by F.022502-12) | C3.06 |
| R.022502-3 | DMAC2 writes wherever the address points (no MPU on its side); [s, s + 4n) must lie inside the calling module's memory, in the 0x0100xxxx form | D6, F.022502-4 | 0 B · ~40 B · 4 compares per call | silent corruption anywhere DMAC2 reaches (**MUNIX, fixed in main (at 8e4d7b4)**) | SETTLED (C-47) | C1.01.07 dmac2 and hifiacc contract; C1.01.06 validated-DMA invariant |
| R.022502-4 | DMAC2 → SYSRAM is untested and a clock-gated HIGHRAM bank may stall the access (an earlier hang) [U]; buffers stay in clocked, powered HIGHRAM | E.022502-4/-5 | 0 | a DMAC2 or bus stall | WORKING (T.A2.553-W) | C2 memory (core-B buffer placement); C4.02.12 RAM bank gating |
| R.022502-5 | A pass whose length is not a multiple of the burst (8) ends on single requests that HIFIACC may not raise | D5 | 0 · ~8 B (round the pass) | a stall on the last words | WORKING (T.A2.551-W) | C3.06 |
| R.022502-6 | The output channel can finish before the filter flags done, and the flag can come while the last words are in flight: completion needs both (output channel idle AND INTSR[15]), or a DMAC2 error, or the limit | F.022502-9 | 2 loads per poll | reading a half-written buffer | SETTLED (forced by F.022502-5/-9) | C3.06 |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022502-1 | block > 0xFF8 words | passes with an `order` overlap, or linked lists | — |
| E.022502-2 | `FUNC` length ≠ DMA count | n > count: the filter waits forever; n < count: the input channel stalls on a full FIFO | — |
| E.022502-3 | core-B clock lowered mid-block | the filter is slower: the limit computed from the current clock | T.A2.550-W |
| E.022502-4 | PD_HIGH bank gating of the buffer's HIGHRAM bank | a clock-gated HIGHRAM bank with PD_HIGH on is the case that hung in an earlier run (a stall is possible, [U]); never gate a bank holding a live buffer | — |
| E.022502-5 | buffer in SYSRAM | DMAC2 → SYSRAM untested [U] | T.A2.553-W |
| E.022502-6 | buffer address in core B's alias (0x0000xxxx) | alias decoding unknown: always 0x0100xxxx | T.A2.552-W |
| E.022502-7 | pass with n mod 8 ≠ 0 | may stall [U] | T.A2.551-W |
| E.A22502-1 | a pass fails (timeout or DMAC2 error) | the in-place buffer holds neither residuals nor samples: today the frame is lost and the block is off until the dispatcher restarts; the working position re-decodes the frame from the input ring on the CPU (C-46) | T.A2.546-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022502-1 | Asynchronous service (start / wait) + overlap of the other channel's residual decode | hides most of the filter time (≈ 0.05 cycles/sample of set-up) | a second buffer · ~100 B · HIGHRAM1 port contention · 0 | medium | a service split | open: C7.12.01 accelerator choice policy; C3.06 two contexts |
| O.022502-2 | An event instead of polling: DMAC2 IRQ 40 + WFI with the limit as a timer | core B sleeps instead of spinning | 0 · ~60 B · one interrupt per block (~21-26 cycles entry+exit, core-A figure) · core-B energy saved | medium | C-1: a handler cannot sleep, so this applies to the thread-context paths or as an end-of-block interrupt | open: C3.06 |
| O.022502-3 | A tight per-block bound instead of 30 ms | the decode handler's failure-case WCET shrinks by up to ~25 ms | 16 B rate table · ~40 B · 0 · 0 | high | T.A2.550-W | open: C3.06 / C7.04 |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022502-1 | HIGHRAM (or beyond) memory | a wrong count or linked list makes DMAC2 write past the buffer | none at run time | core restart, reclaim | R.022502-2/-3; the validated-DMA invariant (C1.01.06) |
| C.022502-2 | in-place buffer | a CPU or stray store to TXFIFO while streaming: every later output one sample late; counts mismatch at the end | timeout | CPU re-decode of the frame (A2.25.03) | confinement |
| C.022502-3 | in-place buffer | a CPU read of RXFIFO while streaming: the output channel one word short, hangs on the last word; a gap | timeout | the same | confinement |
| C.022502-4 | stream | `DMACR` wrong: requests never asserted or watermarks inconsistent with burst 8 → FIFO over/underflow, a misaligned in-place stream (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | timeout / verify | reset | written once, read back |

## 8. Protection and security
DMAC2 is the reason HIFIACC matters for memory safety: code that could program DMAC2 reaches every byte DMAC2 reaches (HIGHRAM certainly,
SYSRAM probably) (A2.08.05). Containment: only the dispatcher programs DMAC2 (the validated-DMA invariant, C1.01.06), the buffer check
R.022502-3 and the module import check; cost: four compares per call. Core B runs only checked image code, so this guards against bugs, not
attackers on core B; but decoder modules are the cheapest path for hostile data (a decoder bug reaches every byte), so the weakest path
sits in the decoders, not in this block (C11) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Hostile **files** reach only parameters
(n, order, shift), which R.022502-2 and the order checks bound. Persistence: none.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022502-1 | T.A2.550-W (device): time 100 passes of n = 4088 at orders 4/16/32, core B at 100 and 200 MHz (and 144 with the T-144 table) | ≈ n·order cycles (± 20 %) | far slower (memory-bound) or faster (parallel MACs) | R.022502-1, the C-1 bound |
| Q.022502-2 | T.A2.551-W (device): one pass with n = 4085 at order 8 | completes, exact | the output channel stalls on the last 5 words | R.022502-5 |
| Q.022502-3 | T.A2.553-W (device): one pass with the buffer in SYSRAM0 | exact, slower | error/stall | R.022502-4 |
| Q.022502-4 | T.A2.552-W (device): one pass with the buffer given as 0x0000xxxx | exact (alias decoded) or an error | — | E.022502-6 |

## 10. Cross-links
- Up: [A2.25.01 HIFIACC: the block and its modes](01-block-and-modes.md) — registers and semantics; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) and [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) — what DMAC2 reaches; [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) — one port per bank.
- Down: C1.01.07 DMAC2 and the HIFI accelerator — the contract; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked — the validated-DMA invariant; C3.06.01 One kernel, two cores: work reaches a core as a job with a contract — the owner and the handler WCET; C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36) — when it is used.
- Sideways: [A2.25.03 HIFIACC failure, reset and residue](03-failure-and-reset.md) — what a failed pass leaves; R1.01.01 C-1 A job on the second core: one stack, or two contexts (decode as a handler) — decode never waits.

## 11. Sources

### Public sources
- RK-TRM-1.0 table 2-2, ch8.3, ch12.
- MUNIX@8e4d7b4: coreb/exec/hifi.c, coreb/exec/exec.c.
- STOCK-V1.7.8 (FLAC/ALAC/APE/DSF modules, DMA helpers).
- REC:T10. A public study of the sister player [S]. Emulator measurements [E].
