# B5.01.08 Chip sequences as data: the sequence runner (door operation 8)

> B5.01.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: how do the board chips' own command sequences (panel wake and ESD re-init, the Bluetooth module's power cycle, the DAC's
rate-independent power-up) get out of the kernel without putting a sleeping loop inside the door? Answer: door operation 8,
`seq_step(seq, &cursor)`, interprets builder-generated tables. Each table entry is one action: a panel command or parameter byte (a VOP
store), a board line level by role (checked against the caller's ownership), an I2C register write, a call of another door operation
(power lines, resets, bus recovery: level 1), or a delay. The runner executes actions until it meets a delay or an I2C write, and returns
**STEP** with "wait N ms" or "perform this I2C write" to the caller, which sleeps or lets its I2C driver do the transfer and calls again with
the cursor. The door keeps no state (the cursor is the caller's) and never sleeps. The panel's start from reset has 251 ms of fixed waits;
the runner lets the kernel spend them on other work, and the start stage's early reset pulse (t₀ in the hand-over record) shortens the
first wait. Sequences as data is the recommended answer to open decision. Resident. Status: an open decision (design WORKING under the recommendation).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50108-1 | Panel start (JD9853 controller): reset line high 10 ms, low 100 ms, high 10 ms, SWRESET + 10 ms, vendor table, SLPOUT + 120 ms, DISPON: 251 ms of fixed waits; the panel table is already data (command, count, parameters, DELAY) | [V] | MUNIX@8e4d7b4; JD9853-V1.01-prelim |
| F.B50108-2 | The panel's reset line GPIO2_15 is JTAG TCK while force_jtag (GRF_INTER_CON0 bit 0) = 1: it must not be driven before force_jtag is cleared | [V] | TRM-RKNANOD-V1.0 ch4 GRF_INTER_CON0 |
| F.B50108-3 | Overlap: reset low at start-up entry with t₀ recorded, the kernel waits max(0, L − elapsed): ≈ 34 ms saved [E]; a picture during SLPOUT and a shorter pulse: up to ≈ 0.09 s more (lit no earlier than ≈ entry + 240 ms under the warm-safe rule, B3.02.10) [U, no controller timing for it] | [E] [U] | AP30EMU; T.12.013-B |
| F.B50108-4 | The panel has no read line: its state cannot be read back; an ESD hit is repaired only by a blind re-init | [V] | JD9853-V1.01-prelim |
| F.B50108-5 | Bluetooth module start (stock-derived): power low, UART pads as GPIO low, 100 ms, UART set-up, pads to UART1, power high, wait for the module (≈ 1.3 s measured) | [V] [M] | AP30-STOCK-FW; REC:T27 |
| F.B50108-6 | DAC line order today: mute high, GPIO2_14 high, 2 ms, DAC supply on, 1 ms, amplifier enable, 8 ms + 10 ms; down: amplifier first, 5 ms, mute, supply off | [V] | MUNIX@8e4d7b4 |
| F.B50108-7 | Rate-dependent DAC set-up (`cs43198_play_setup`, 632 B) is driver code, not a table | [V] [M] | MUNIX@8e4d7b4 (nm) |
| F.B50108-8 | Sizes in the pre-release build of 2027-01-01: `panel_init` 176 B, panel table 165 B, panel sleep/wake 124 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: a chip sequence is data with three kinds of step.** Register-level actions the set-up layer owns (a VOP command store during a
panel sequence, a board line level, a call of a level-1 door operation), actions that are kernel operations (an I2C transfer: interrupt-
driven, with the driver's parked data phase and its bus lock), and waits. The first kind the runner performs; the second and third it
returns to the caller. So no long wait and no I2C transfer happens inside the door, and the kernel's drivers stay the only code that moves
bytes on I2C [D].

**Claim 2: the caller holds the cursor, so the door stays constant.** A cursor (table id, index, a small scratch word) lives in the
caller's memory; each call validates it (table id known, index in range) and returns the next one. Because the door holds no sequence
state, the whole block stays CRC-able, and a kernel restart of the calling task simply starts the sequence again (every table is
idempotent from its first entry: reset pulse first for the panel, power off first for the Bluetooth module) [D].

**Claim 3: what stays driver code.** Rate-dependent logic (DAC clock and format per stream, F.B50108-7) branches on stream parameters and is
not a fixed table; moving it would mean rewriting it as tables first. It stays with the audio driver until that is done and measured [D].

**Claim 4: cost.** A runner of ≈ 100 B plus the tables replaces per-chip start code; the panel table is already 165 B of data. Per action
≈ 20-60 cycles; a panel start is ≈ 40 actions ≈ 2 k cycles of CPU against 251 ms of waits [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50108-1 | Table entry kinds: VOP_CMD(byte), VOP_DATA(n, bytes), LINE(role, level), DOOR(op, args), I2C(bus, addr, reg, value) → returned to the caller, DELAY(ms) → returned as STEP; an END entry (the runner returns I2C steps to its caller; transfers stay with the kernel's driver) | Claim 1; the chip-sequences decision | tables ≈ 165 B panel + ≈ 20 B BT + ≈ 40 B DAC · runner ≈ 0.1 KB [D] · 20-60 cycles per action · 0 | chip start code in the kernel; sleeps inside the door | an open decision |
| R.B50108-2 | The caller passes and keeps the cursor; each call validates it; every table is idempotent from entry 0 | Claim 2 | 8 B per running sequence (caller's) · 0 · 0 · 0 | door state; a half-run sequence after a task restart | WORKING |
| R.B50108-3 | LINE actions name a board role; the door refuses (DENIED) a role the caller does not own in the pin-owner table | B5.01.10 | 0 · ≈ 20 B · ≈ 10 cycles · 0 | a sequence drives another owner's line | WORKING |
| R.B50108-4 | The panel table starts with the reset pulse and may only run after force_jtag = 0 (the start stage clears it first; the runner checks the bit) | F.B50108-2 | 0 · ≈ 8 B · 1 APB · 0 | a fight with a JTAG probe on TCK | SETTLED (forced by F.B50108-2) |
| R.B50108-5 | The first panel start after boot takes t₀ from the hand-over record and skips the part of the 100 ms low phase that has already passed | F.B50108-3 | 0 · ≈ 12 B · 0 · 0 | 34 ms more on the boot's critical path | WORKING |
| R.B50108-6 | The amplifier enable and the mute line are never in a table (they are the audio owner's level operations, time-critical with 5 ms settles) | B5.01.17 | 0 · 0 · 0 · 0 | pops; silence depending on set-up code | WORKING |
| R.B50108-7 | Resident, per-operation CRC on the first step of a sequence only | the door's CRC rule | ≈ 0.3 KB incl. tables · CRC ≈ 3.3 k cycles ≈ 23 µs at 144 MHz per sequence · 0 | a damaged table runs | WORKING |
| R.B50108-8 | Each LINE action is proven by reading the GPIO data bit back; a panel sequence starts only after op 7 has proven the VOP timing non-zero; the panel itself has no read line, so its state stays unproven (blind re-init is the only repair) | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 1 APB per LINE · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50108-1 | t₀ missing or in the future | full 100 ms low phase | T.12.021-E |
| E.B50108-2 | An I2C action fails (NAK) | the caller aborts the sequence, runs op 9 recovery, restarts from entry 0 | T.B5.144-E |
| E.B50108-3 | Cursor corrupted (index out of range, unknown table) | INVALID; the caller restarts from entry 0 | T.B5.144-E |
| E.B50108-4 | Bluetooth module does not answer after the power cycle | the Bluetooth service's policy (three tries, then off); the runner only ran the table | C9.05.04 |
| E.B50108-5 | ESD re-init while a frame flush runs | the display service stops its flush first; `vop_init` then the panel table | T.B5.146-E |
| E.B50108-6 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.144-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50108-1 | Reset low at start-up entry + t₀ | ≈ 34 ms off the boot | ≈ 30 B | B3.02.10 | WORKING |
| O.B50108-2 | A picture during SLPOUT and a shorter reset pulse | ≤ 0.09 s more | ≈ 100 B | C8.01.02 | PENDING (no controller timing; T.12.013-B) |
| O.B50108-4 | Load the runner and its tables on demand at a wake or ESD re-init | ≈ 0.3 KB resident | 641-706 µs per load (measured service load, REC:M10a, REC:T26) within the panel's 251 ms of waits | C8.01.02 | WORKING (optional) |
| O.B50108-3 | DAC rate set-up as tables | ≈ 0.4-0.6 KB of driver code → data [U] | a rewrite | C7.06 | WORKING (later) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50108-1 | panel state | ESD; nothing to read back | none (write-only panel) | blind re-init through this runner | — |
| C.B50108-2 | a table | wild store | door CRC, first-step CRC | refuse + planned reboot | R.B50108-7 |

## 8. Protection and security
Tables are part of the image (trusted), never loaded from a card. A table can drive only lines its caller owns. The Bluetooth module's
parser is another chip: MUNIX sends it nothing but its own commands. No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Runner + panel table give the same bus trace and start time as today's `panel_init`; I2C failure and bad cursor handled | T.B5.144-E | identical trace; INVALID on a bad cursor | any difference | R.B50108-1, -2 |
| Every table well-formed (known kinds, bounded length, delays summed, roles owned by the declared caller, idempotent start) | T.B5.145-H | builder check passes | a failure | R.B50108-1..3 |
| ESD re-init from a dark panel in the emulator | T.B5.146-E | picture restored | garbage | R.B50108-1 |
| Picture, song and start time unchanged by the move | T.12.021-E | same or shorter | longer | the migration step |

## 10. Cross-links
- [A3.07.03 JD9853 panel: the sleep state machine](../../board/07-jd9853-panel/03-sleep-state-machine.md) and [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../../board/07-jd9853-panel/04-reset.md) — the chip facts behind the panel table.
- C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last — the display service decides wake and ESD re-init and runs the table.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../04-first-set-up/10-board-chips.md) — reset low and t₀.
- [B5.01.07 VOP init and bus timing (door operation 7)](07-vop-init-and-timing.md), [B5.01.13 DAC supply and I2S1 set-up per stream (door operation 13)](13-dac-power-and-i2s-init.md), [B5.01.14 Bluetooth module power and UART1 set-up (door operation 14)](14-bt-power-and-uart1.md) — the level-1 operations tables call.
- [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](09-i2c-init-recover.md) — recovery after a failed I2C action.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · JD9853-V1.01-prelim · MUNIX@8e4d7b4 · AP30-STOCK-FW · AP30EMU · REC:T27 · REC:T22 · REC:T35 · REC:M10a · REC:T26
