# B5.01.07 VOP init and bus timing (door operation 7)

> B5.01.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code sets up the display controller (VOP, in its 8080-style MCU mode) and its strobe timing, and what must happen to that
timing when core A's clock (= hclk) changes? Answer: door operation 7 has two entries. `vop_init(timing)` muxes the LCD bus pins, ungates
`hclk_vop`, pulses the controller's soft reset, waits for the FIFO to drain and writes the strobe timing, leaving byte mode for commands.
`vop_timing(timing)` drains the FIFO (bounded, ≤ 100 µs) and writes the new timing; the kernel calls it before an hclk rise and after a fall
only if its timing is clock-dependent. With the 1/1/1 timing measured good up to hclk 200 MHz, **no T-144 point needs a timing write at a
clock change**. Command and pixel stores, mode changes per frame and the panel's command sequences are not set-up: they stay with the
display driver and door operation 8. The door reads its drain bound from the live timing and mode registers instead of remembering them.
Resident, no per-operation CRC. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50107-1 | VOP clock = hclk = core A; one byte on the 8080 bus takes (csrw + rwpw + rwcs + 3.5) / hclk (fit of measurements); 1/1/1 drew correctly up to hclk 200 MHz | [M] [D] | REC:M4D |
| F.B50107-2 | Full 296 × 240 frame (142,080 B at 16 bpp) at 1/1/1: 6.4 ms at 144 MHz, 12.8 ms at 72, 25.6 ms at 36; 60 fps needs hclk ≥ 55.4 MHz at 1/1/1 | [D] | § 3 Claim 2 |
| F.B50107-3 | The STATUS busy bit never reads 1 during CPU writes; the FIFO keeps sending after the last store (up to ≈ 44 µs at 2/8/2 in four-phase mode); a CON write (mode change) while words are queued corrupts what follows, and so did a read right after a command | [M] | REC:M4 |
| F.B50107-4 | Today `rk_vop_init` (`soc/rknanod/vop/vop.c`): GPIO0_B7 (CSN), GPIO0_C0..C7 (D0..D7), GPIO0_D0/D1 (WRN, RS) to function 1; `hclk_vop` on; LCDC reset pulse; timing 2/8/2 ("conservative until measured"); byte mode; the screen set-up then writes 1/2/1 as the stock firmware does | [V] | MUNIX@8e4d7b4 |
| F.B50107-5 | Today `rk_vop_timing` drains the FIFO with a bound computed from a remembered cycle count and the time of the last entry, then writes MCU_TIMING | [V] | MUNIX@8e4d7b4 |
| F.B50107-6 | Monotonic rule for a clock-dependent timing: write the new value before an hclk rise, after a fall, with the FIFO drained | [D] | § 3 Claim 2 |
| F.B50107-7 | Sizes in the pre-release build of 2027-01-01: init 136 B, timing 76 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: init and timing are set-up; mode changes and stores are operations.** Init chooses the block's configuration once per display
start (and after an ESD re-init); timing changes at most at a clock change. Mode changes (byte for commands, 16-bit pixels for data) happen
around every window write and every command, and stores happen per byte or row: thousands per frame. A door call on those would double
their cost, so they stay with the driver [D].

**Claim 2: at 1/1/1 no T-144 point needs a timing write.** From F.B50107-1 the 1/1/1 setting is good up to hclk 200 MHz; every T-144 and
PV-36 level is ≤ 144 MHz, so the timing is valid at all of them and a clock change needs nothing. The cost is only speed at low clocks
(F.B50107-2: 25.6 ms per full frame at 36 MHz, which the display service accepts with the screen off) [D]. If a future panel or timing
is clock-dependent, the monotonic rule applies (F.B50107-6).

**Claim 3: the drain bound can be read back.** Today's bound uses remembered state (F.B50107-5). The door reads MCU_TIMING (cycles per byte)
and CON (bytes per entry) and computes the worst case "a full FIFO at the current mode" plus 10 µs, so it keeps no RAM state. The time of
the last entry, which shortens the wait, is passed by the driver as an argument (it knows when it last stored) [D]. Bound at 2/8/2,
four-phase: ≈ 44 µs + 10 µs, inside the door's 100 µs busy-wait limit.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50107-1 | `vop_init(timing)`: LCD pins to function 1 → `hclk_vop` on → LCDC reset asserted, ≥ 100 loop cycles, released → DSB → timing (drained) → byte mode | F.B50107-4 | 0 · ≈ 0.15 KB · ≈ 5 µs · 0 | a VOP in an unknown state | WORKING |
| R.B50107-2 | `vop_timing(timing, last_entry_time)`: bounded drain computed from MCU_TIMING and CON read-back, then one store; TIMEOUT if the FIFO does not drain in the bound | Claim 3; F.B50107-3 | 0 · ≈ 0.08 KB · ≤ 54 µs worst case · 0 | corrupted windows after a timing write | WORKING |
| R.B50107-3 | The display service keeps 1/1/1 (or the stock 1/2/1) for all T-144 points and calls `vop_timing` at a clock change only if a board's timing is clock-dependent, then before a rise and after a fall | Claim 2; F.B50107-6 | 0 · 0 · 0 · 0 | strobes too short at a high hclk | WORKING |
| R.B50107-4 | Mode changes, command and data stores stay driver operations; panel command sequences run through op 8 | Claim 1 | 0 · 0 · 0 · 0 | a door call per byte | WORKING |
| R.B50107-5 | Resident, no per-operation CRC (short; ESD re-init must not depend on storage) | the door's CRC rule | ≈ 0.2 KB resident · 0 · 0 · 0 | — | WORKING |
| R.B50107-6 | `vop_init` and `vop_timing` prove the write by reading MCU_TIMING back equal to the non-zero value written (a store with `hclk_vop` gated is lost and reads 0) | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 1 AHB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50107-1 | Timing write while a frame flush runs | the driver stops its DMA flush first; the door drains and writes | T.B5.140-E |
| E.B50107-2 | FIFO never drains (VOP hung) | TIMEOUT; the display service re-inits through `vop_init` | T.B5.140-E |
| E.B50107-3 | ESD re-init (panel lost its state) | `vop_init` then op 8's panel sequence | C8.01.02 |
| E.B50107-4 | hclk 36 MHz with a full-frame animation | 25.6 ms per frame (≤ 39 fps): the display service's choice (screen usually off at 36) | — |
| E.B50107-5 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.140-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50107-1 | 1/1/1 instead of the stock 1/2/1 | full frame 7.4 → 6.4 ms at 144 MHz | 0 · 0 · 0 · 0 | C8.01.05 | PENDING T.B5.141-D |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50107-1 | displayed windows | CON or timing write with words queued | visible only (the panel is write-only) | redraw; re-init | R.B50107-2 |

## 8. Protection and security
The VOP is a DMA target reachable by any master; a stray write shows wrong pixels (a photosensitivity concern is the display service's,
not this operation's). No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Drain from read-back and TIMEOUT behaviour | T.B5.140-E | bound as computed; no corrupted window in the emulator's VOP model | corruption | R.B50107-2 |
| 1/1/1 at hclk 144 over a 10-minute animation (visual check against a reference frame sequence) | T.B5.141-D | no wrong pixel | wrong pixels | O.B50107-1 |

## 10. Cross-links
- [A2.21.02 VOP timing register](../../chip/21-vop/02-timing-registers.md) — MCU_TIMING, CON and the drain facts.
- C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle — when the kernel needs a timing write.
- [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](08-chip-sequences-runner.md) — the panel's command tables.
- [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md) — the panel side of the strobe limits.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · JD9853-V1.01-prelim · MUNIX@8e4d7b4 · REC:M4 · REC:M4D · REC:T22 · REC:T35
