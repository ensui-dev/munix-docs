# B5.01.10 Pin function changes with an owner check (door operation 10)

> B5.01.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary

Question: which code changes what a pad *is* (GPIO or a peripheral function) while the player runs, and how is a change by the wrong owner
caught on a chip with no protection unit? Answer: door operation 10, `pin_func(role, func, owner)`, changes one pad's function by one
masked GRF store, after setting the pad's GPIO level to the function's idle level so the pad does not glitch, and only if the builder's
pin-owner table gives that role to the calling owner and allows that function. The run-time changes are few: the backlight pad between
GPIO and PWM0, the Bluetooth UART pads between GPIO-low and UART1, the I2C pads to GPIO and back for bus recovery (inside op 9), and, only if the project allows it (open decision, the DAC-mode exception), the USB-audio switch for DAC mode. Plain level changes by a pad's owner (amplifier enable, mute,
POWERHOLD drop at power-off) are operations of that owner and stay out of the door: they are time-critical and ordered. The DAC supply and
the Bluetooth power are switched by their own door operations (op 13, op 14), whose sequences own them.
Two pads are never written at all until the DAC-mode exception (U8) is decided. Resident. Status: WORKING; the mute line's role waits on C-2.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50110-1 | GRF_IOMUX registers take a per-bit write mask (single masked stores); GPIO DR/DDR have no write mask and need read-modify-write in a critical section | [V] | TRM-RKNANOD-V1.0 ch4, ch7 |
| F.B50110-2 | Safe levels by pad pulls: GPIO2_6 POWERHOLD down; GPIO2_5 PLAYON down; GPIO2_4 backlight down; GPIO2_1 mute up; GPIO2_2 DAC supply down; GPIO1_4 amplifier enable down; GPIO0_12 source select up; GPIO0_14 USB switch up; GPIO2_7 Bluetooth power down; GPIO2_15 panel reset up; GPIO1_0 down; GPIO2_3 charger STAT up | [V prelim] [M] | DS-RKNANOD-V1.8 pin table; REC:M7a; REC:M7b; REC:M4; REC:M5 |
| F.B50110-3 | GPIO1_4 low is the measured silencer of the wired path; GPIO2_1 high with GPIO1_4 high lets the speaker play and the headphones stay silent; GPIO1_4 low is no mute for the Bluetooth path (the tone still comes through at about −52 to −60 dB with both Bluetooth gates open) | [M] | REC:M7b; REC:T36; REC:T37B |
| F.B50110-4 | Never written: GPIO0_14 (USB data switch, needed by recovery), GPIO1_0 (charge control) | [V] | MUNIX@8e4d7b4 (board description) |
| F.B50110-5 | Run-time function changes today: backlight GPIO2_A4 to `pwm0_out` after the PWM starts and back to GPIO before it stops (`boards/ap30/base/board.c`); GPIO2_16/17 to UART1A and back (`soc/rknanod/uart/uart.c`, route select GRF_IOMUX_CON bit 9); I2C pads to GPIO and back in recovery | [V] | MUNIX@8e4d7b4 |
| F.B50110-6 | A Bluetooth module without supply is back-powered through its RX input by a line idling high (the UART TX idle level) | [D] | § 3 Claim 2 |
| F.B50110-7 | Driving a pad against its pull costs ≈ 80 µA | [V prelim] [D] | DS-RKNANOD-V1.8 electrical table |
| F.B50110-8 | The watchdog reset keeps the GRF (pin functions and pulls) and GPIO2's levels, as the stock watchdog handler, which clears `noc_remap`, assumed; whether it clears GPIO0/1 is unknown | [M] [U] (GPIO0/1) | REC:T40; T.S1-03 |

## 3. Derivation
**Claim 1: function is set-up, level is an operation.** A function change chooses what a pad is and happens a few times a minute at most;
a level change by a pad's owner is part of an ordered sequence (amplifier last on, first off, 5 ms settles; POWERHOLD drop last at
power-off) and must not wait for a door call or depend on a door that may be damaged (silence must work on the panic path) [D].

**Claim 2: the order inside a function change avoids glitches and back-powering.** To a peripheral: write the GPIO output latch and
direction to the function's idle level first, then mux (the pad never floats or flips). To GPIO: write the safe level to DR/DDR first, then
mux back. For the Bluetooth UART the module must be powered before the pads become UART (TX idles high, F.B50110-6): that order belongs to
op 14, which calls op 10 for the mux [D].

**Claim 3: an owner check catches bugs, not attacks.** With no MPU any code can store to the GRF directly. The owner table still turns a
wrong call by a kernel service into a refusal and names it, and the builder's scan keeps non-kernel objects from the door's table; an
attacker who can run native code bypasses both (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The check is named "checked", never "protected" [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50110-1 | `pin_func(role, func, owner)`: role in the pin-owner table, owner = the table's owner, func in the role's allowed set → else DENIED/INVALID; then idle level to DR/DDR (critical section), then one masked GRF_IOMUX store | Claims 2, 3 | table ≈ 4 B per role (≈ 20 roles) · ≈ 60 B [D] · ≈ 0.3 µs · 0 | contention, back-powering, glitches | WORKING |
| R.B50110-2 | Level changes of configured lines (amplifier, mute, POWERHOLD) stay with each line's owner; the DAC supply and the Bluetooth power belong to op 13 and op 14 (ownership table); the door toggles the other lines only inside op 15's teardown (safe levels) | Claim 1 | 0 · 0 · 0 · 0 | silence depending on set-up code | WORKING |
| R.B50110-3 | GPIO0_14 and GPIO1_0 are absent from the table (no role, no function change) until the DAC-mode exception (U8) is decided | F.B50110-4 | 0 · 0 · 0 · 0 | recovery path or charging lost | SETTLED (forced by F.B50110-4; U8 may add a DAC-mode role) |
| R.B50110-4 | Safety pulls on the safety pads of GPIO0/1 stay as reset left them until T.S1-03 answers the watchdog question for GPIO0/1 (GPIO2 pads keep their driven level across it, F.B50110-8) | F.B50110-8 | 0 · 0 · 0 · ≈ 80 µA only if driven against a pull | an unsafe level if GPIO resets under a kept GRF | WORKING |
| R.B50110-5 | The pin-owner table is builder-generated from the board description, one owner per pad; it serves the start stage's pin table, this operation and the kernel's idle audit | Claim 3 | as R.B50110-1 · 0 · 0 · 0 | two owners of one pad | WORKING |
| R.B50110-6 | Resident, no per-operation CRC (one store; the audit covers it) | the door's CRC rule | ≈ 0.1 KB incl. table · 0 · 0 · 0 | — | WORKING |
| R.B50110-7 | A function change is proven by reading the GRF_IOMUX field back (the function written) and the DR/DDR bits of the idle level | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50110-1 | Backlight to PWM while the PWM block is stopped | op 12 starts the block first; then the mux (the pad would otherwise output the stopped channel's inactive level) | T.B5.153-E |
| E.B50110-2 | Bluetooth pads to UART with the module unpowered | refused by op 14's order (power first); op 10 alone cannot know the module's state | T.B5.153-E |
| E.B50110-3 | A development image keeping SWD | builder-marked; GPIO2_14 never driven low while force_jtag = 1 | T.B5.154-H |
| E.B50110-4 | Watchdog resets GPIO0/1 but not the GRF (the GRF and GPIO2 are kept, measured) | GPIO0/1 outputs become inputs with the pulls left on (R.B50110-4) | T.S1-03 |
| E.B50110-5 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.153-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50110-1 | One builder table of (register, mask, value) triples for the start stage's pin table and the audit | one source for start-up, run time and audit | ≈ 4 B per entry | B3.02.04, C10.05.03 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50110-1 | a pad's level | unmasked DR/DDR read-modify-write race | idle audit against the table | rewrite | critical section |
| C.B50110-2 | a pad's function | stray GRF store | idle audit | rewrite from the table | one owner per pad |

## 8. Protection and security
Detection only (Claim 3). The weakest path is a direct GRF store by native code, seen at the next audit. The safety of the audio path does
not rest on this operation: silence is the owners' level operation and the panic path's inline stores.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Owner and function refusals; idle level before mux | T.B5.153-E | as § 4 | a glitch or a missed refusal | R.B50110-1 |
| Pin-owner table consistent with the board description (one owner per pad, never-touch pads absent, SWD marking) | T.B5.154-H | builder check passes | a failure | R.B50110-3, -5 |
| Watchdog and GPIO0/1 survival (the GRF and GPIO2 are kept: REC:T40) | T.S1-03 | GPIO0/1 reset | kept | R.B50110-4 |
| Is GPIO2_1 a second silencer (C-2)? | R2.03.03 row A1 (jack measurement) | — | — | the mute role |

## 10. Cross-links
- [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../../chip/06-grf/02-pin-mux-and-pulls.md) and [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../../chip/06-grf/03-pin-ownership-56-pins.md) — the pad facts.
- [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md) — why DR/DDR need a critical section.
- [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) — what each pad drives.
- [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../04-first-set-up/04-pins-and-board-lines.md) — the power-on pin table.
- [B5.01.12 PWM block start and stop for the backlight (door operation 12)](12-pwm-block.md), [B5.01.14 Bluetooth module power and UART1 set-up (door operation 14)](14-bt-power-and-uart1.md) — the callers of run-time function changes.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · DS-RKNANOD-V1.8 · MUNIX@8e4d7b4 · REC:M4 · REC:M5 · REC:M7a · REC:M7b · REC:T36 · REC:T37B · REC:T22 · REC:T35 · REC:T40
