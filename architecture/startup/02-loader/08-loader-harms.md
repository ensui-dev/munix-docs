# B2.00.08 Loader harms: what only an own loader can undo

> B2.00.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which things does the stock IDB loader do on every boot that no code in the image can prevent, what does each cost, and what can
the image do to bound them until an own loader exists?
Answer: six harms sit between the reset and our first instruction: (1) **CMD0 to the internal card with no busy check**, so a block being
programmed when a watchdog reset or power loss hit can be destroyed; (2) **UART text into the Bluetooth module's RX line** while the module
is unpowered, back-powering it through its input; (3) **≈ 0.35-0.4 s of loader time per boot**, about 95 % of it UART printing; (4) the
**force_jtag window**: the debug port on GPIO2_14/15 stays live for those ≈ 0.4 s; (5) **no watchdog over ROM + loader**, so a hang there
ends only with the 8 s press; (6) **late POWERHOLD**: the supply is held only by the key, VBUS or the old GPIO level until the loader's main
routine sets it. Beside them the loader has faults described in § 3 Claim 7. The image bounds each harm (pre-reset teardown, early entry
stores, a watchdog from the start stage's entry), but removing them needs an IDB write: the own-loader decision, still open. No loader-area write
is authorised. Status: WORKING (facts from the loader study; costs derived; three costs need device tests).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B20008-1 | The stock loader identifies the internal card starting with CMD0, with no card-busy check before it; whether the ROM checks busy before its own CMD0 is not in the notes | [V AP30-LOADER-STUDY § storage; U ROM → B1.00.02 question 3] | AP30-LOADER-STUDY |
| F.B20008-2 | A card reset (CMD0) may destroy the data contents if the card is still programming | [S SD-PLS-3.01 § 4.3] | SD-PLS-3.01 |
| F.B20008-3 | The loader muxes UART1A TX onto GPIO2_16, the Bluetooth module's RX, and prints a banner and one line per SD command at 115,200 Bd while the module's supply is off | [V AP30-LOADER-STUDY § hardware bring-up] | AP30-LOADER-STUDY |
| F.B20008-4 | A line idling high into the unpowered module feeds it through its input; MUNIX therefore drives the Bluetooth supply off and both UART pads low as GPIO, with a comment naming the loader's text as the reason | [V MUNIX@8e4d7b4 boards/ap30/base/board.c:14-23] | MUNIX@8e4d7b4 |
| F.B20008-5 | Reset → start-stage entry ≤ 0.42 s; about 95 % of the loader's stage C is UART printing; sectors are read one CMD17 each in 1-bit mode at 24 MHz; bss is zeroed byte by byte | [M one device run; V AP30-LOADER-STUDY § boot time] | AP30-EMU-TIMELINE-2026-12, AP30-LOADER-STUDY |
| F.B20008-6 | force_jtag (GRF_INTER_CON0 bit 0) resets to 1, connecting core A's debug port to GPIO2_14 (TMS) / GPIO2_15 (TCK, also the panel reset); the loader never writes it (**hardware** (no software can fix it)); MUNIX clears it in its board start-up today, i.e. after the start stage (≈ 31 ms) as well | [V TRM-RKNANOD-V1.0 ch4; V AP30-LOADER-STUDY; V MUNIX@8e4d7b4 boards/ap30/base/board.c:39] | TRM-RKNANOD-V1.0, MUNIX@8e4d7b4 |
| F.B20008-7 | Neither the ROM nor the loader touches the watchdog or the timers; the watchdog is not running at image entry; MUNIX arms it only at the end of the kernel's start (**MUNIX, not fixed**) | [V AP30-LOADER-STUDY; V MUNIX@8e4d7b4 soc/rknanod/system/system.c:113] | AP30-LOADER-STUDY, MUNIX@8e4d7b4 |
| F.B20008-8 | The loader sets POWERHOLD (GPIO2_6 out high) at the start of its main routine (stage C), after the ROM and stage A; the supply is the OR of PLAYON (Power key), POWERHOLD and VBUS | [V AP30-LOADER-STUDY; S RKNANOD-EVK-SCH22] | AP30-LOADER-STUDY |
| F.B20008-9 | After SYSRESETREQ the GPIO and CRU keep their state (the previous image's POWERHOLD, amp and DMA stay as left); the watchdog reset enters the reset tree at the CRU/IP stage and keeps GPIO2's levels (measured), so POWERHOLD stays high; the rails hold for ≈ 73 µs-0.33 ms after the supply opens | [M REC:M13a (failure-derived, see A2.00.12); M REC:T40 (GPIO2 over the watchdog reset); V TRM-RKNANOD-V1.0 fig 3-5; D rail hold-up] | AP30-RECOVERY-RECORDS, TRM-RKNANOD-V1.0 |
| F.B20008-10 | The loader's storage waits have no timeout, and they run before its button check | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.B20008-11 | The player draws ≈ 0.5 W while booting (≈ 115 mA × 3.7 V plus backlight) | [D from measured currents] | AP30-RECOVERY-RECORDS |

## 3. Derivation
**Claim 1: harm 1 (CMD0 without a busy check) can only be prevented by an own loader; the image can only shrink its exposure.** After a
watchdog reset or power loss during a write, the ROM and then the loader send CMD0 before our first instruction (F.B20008-1). The card rule
"never CMD0 to a programming card" (F.B20008-2) therefore cannot be kept by any image. The image can keep it for every reset *it* causes:
finish writes, CMD12 if multi-block, wait busy ≤ T_wb (B3.02.06), then reset (B3.02.11). What remains is the uncontrolled reset during a write: the
watchdog (bounded by admitting no long write when the watchdog may bite, C10.04.01) and a power cut (not software's to prevent; stores are
torn-write-safe, C6.01.05) [D]. Cost of the fix in an own loader: ≈ 40 B (one status poll loop before CMD0).

**Claim 2: harm 2 (UART text into the unpowered module) starts before our code on every boot.** The text is sent in the ≈ 0.4 s of F.B20008-5
with the module's supply off (F.B20008-3/4). The image can end it at its first stores (Bluetooth supply low, pads low) but not prevent it.
The size of the back-powering current and whether it harms the module over years are not known [U → T.B2.007-M]. Cost in an own loader: 0
(no UART code) [D].

**Claim 3: harm 3 (time) is mostly printing and costs little energy but shows on every boot.** 0.35-0.4 s × ≈ 0.5 W (F.B20008-11) ≈ 0.2 J per
boot; at 10 boots a day that is ≈ 2 J, about 0.01 % of a 1200 mAh × 3.7 V ≈ 16 kJ cell [D]. The cost is user-visible latency: about half of
the ≈ 0.79 s from reset to a lit menu (B0.00.05). An own loader saves ≈ 0.3-0.4 s (B2.00.07) [D].

**Claim 4: harm 4 (force_jtag window) is functional more than security.** While force_jtag = 1, GPIO2_15 belongs to the debug port, so the panel reset
must not be driven before the clear (B3.01.06). For a probe the window adds little: a probe that can attach in 0.4 s can
also halt the core at reset (a probe controls the chip regardless; **hardware** (no software can fix it)). The image moves the clear into its entry steps, before GPIO2_14/15 are driven (from the kernel to the start stage:
31 ms earlier); only a replacement loader could close the remaining ≈ 0.4 s [D].

**Claim 5: harm 5 (no watchdog over ROM + loader) makes a loader hang an "until the 8 s press or empty" event.** The loader's storage waits
have no timeout (F.B20008-10) and the watchdog is not running (F.B20008-7). A hang there with POWERHOLD high keeps the player on and dark
until someone holds Power for 8 s or the cell is empty. On battery at an assumed 0.1-0.2 W while hung [U → T.B2.008-D] the cell lasts
≈ 20-45 h [D]. The image can guard itself from its own entry (start stage arms the watchdog first, B3.02.08), which bounds every hang after
the loader; only an own loader can guard the loader's time [D].

**Claim 6: harm 6 (late POWERHOLD) shapes two behaviours.** (a) A cold boot by the Power key holds the supply only through PLAYON until the
loader's main routine runs (ROM time + stage A): a press shorter than that ends in "off" [U duration → T.B2.008-D]. (b) A watchdog reset on
battery: it keeps GPIO2 (measured, F.B20008-9), so POWERHOLD stays high and the player is expected to reboot; had it reset GPIO2,
the rails would hold only ≈ 73 µs-0.33 ms, far less than ROM + stage A, and the player would go off [M REC:T40; board-level result T.12.008-W]. A SYSRESETREQ keeps GPIO (F.B20008-9), so the resetting
code must leave POWERHOLD driven high (B2.00.04 R.120105-5). An own loader can set POWERHOLD in its first instructions; it cannot shorten
the ROM's time [D].

**Claim 7: the loader's other faults, in words** (from the loader study; each bounded as noted):
| Fault | Effect | Bounded today by |
|---|---|---|
| FW2 search takes the first magic in a 16-position window | a stale header earlier in the window hides FW2 | header.size window (B2.00.03) |
| its reset op writes AIRCR with both VECTRESET and SYSRESETREQ, which Arm calls unpredictable | the external reset request may be missed | nothing (only the tools' restart path uses it) |
| its jump writes AIRCR with VECTCLRACTIVE and keeps NVIC pending bits | stale interrupts at first enable | start stage clears pending bits (B2.00.01) |
| storage waits without timeout before the button check | no button entry when the card hangs | nothing but the 8 s press (B2.00.05) |
| a "shutdown" pulse that does not reset the storage host | host state left for the image | start stage sets the host up again |
| a failed probe read keeps FW1's header in the buffer | FW2 "found" at the probed position | same window (the probed position is FW2's) |
| a USB-mode request of ≈ 62 sectors or more overruns its buffer into the live stack and PMU-SRAM (**original Hidizs firmware**) ⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer (about 62 sectors or more) overwrites its live stack and wedges it. Holding Power for about 8 s restarts the player; send at most 16 sectors per command. | the loader wedges; the PMU-SRAM breadcrumb and attempt pair damaged (the hand-over record is not there: it is written later, in the start stage's RAM) | tools send ≤ 16 sectors (B2.00.04) |
| one USB op (0xFE) jumps into the middle of a ROM flash routine (**unconfirmed:** the effect was never tested) (**original Hidizs firmware**) ⚠ **Can make the player unusable:** what op 0xFE does was never tested; at the least it crashes the loader until Power is held for about 8 s. Never send it. | undefined | tools never send it |
| marker 0x18EF left after a failed FW2 try turns the next soft reset into loader USB mode; VBUS loss there spins with POWERHOLD high | a dark player until re-plug or the 8 s press | start stage clears 0x18EF at entry (B6.00.04) |
| records 1-2 copied without reading `count`; no check of image sections against its own RAM (**original Hidizs firmware**) | garbage records; self-overwrite | builder always writes three records and refuses overlaps (B2.00.01) |
| the MaskROM branch (marker 0x18BF) stores Hz where the ROM expects MHz and leaves the CPU on a PLL the ROM powers down; both MaskROM paths release core B | probable hang; core B runs stale HIGHRAM | never used (B2.00.04) |
None of these can be fixed without an IDB write; all are listed for the own-loader decision.

**What breaks this analysis.** A device reading that shows the ROM or the loader checking busy (harm 1 smaller), or the watchdog reset
keeping GPIO2 (harm 6b smaller).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B20008-1 | The six harms and the faults of Claim 7 are listed for the own-loader decision and are not worked around by anything that writes the loader area | Claims 1-7 | 0 | an unauthorised IDB write | SETTLED (a decision) |
| R.B20008-2 | Before every reset MUNIX causes: writes finished, CMD12 if multi-block, busy wait ≤ T_wb (B3.02.06), audio silenced, masters stopped, POWERHOLD left driven high; for a loader request the watchdog stopped by a pulse on its own soft reset, then the marker as the last write (B3.02.11 steps 7-8) | Claims 1, 6 | 0 · in the teardown (B3.02.11) · ≤ T_wb worst case, normally < 1 ms · 0 | a block lost to the loader's CMD0; noise or off during the loader | WORKING |
| R.B20008-3 | The start stage's entry steps end harms 2 and 4 as early as the image can: Bluetooth supply low and pads low with the silence step, force_jtag cleared right after the bus masters stop, both before the pin table and before GPIO2_14/15 are driven (B3.01.07 E0-E5) | Claims 2, 4 | 0 · ≈ 40 B moved from the kernel · ≈ 50 cycles · 0 | 31 ms more of back-powering and debug window per boot | WORKING |
| R.B20008-4 | The start stage arms the watchdog at entry with a period longer than its worst case | Claim 5 | 0 · ≈ 40 B · ≈ 20 cycles · 0 | a start-stage hang needs the 8 s press | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B20008-1 | watchdog reset while the internal card programs a block | the loader's CMD0 may destroy the block; stores recover from their last good copy | T.B2.009-E |
| E.B20008-2 | loader hangs in its storage start with no one near the player | player stays on, dark, until the 8 s press or an empty cell | T.B2.008-D (current while hung) |
| E.B20008-3 | a very short Power press on a switched-off player | off again if the press ends before the loader's POWERHOLD | T.B2.008-D |
| E.B20008-4 | watchdog reset on battery, cable out | expected to reboot (Claim 6b); if it powers off instead, the next power-on is a power-on class | T.12.008-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B20008-1 | Move the board's safety stores (Bluetooth off, force_jtag clear, amp off) from the kernel into the start stage's first instructions | 31 ms less exposure per boot; ≈ 196 B of code leaves the kernel | 0 · 0 net · 0 · 0 | B3.02.04, B3.01.02 | WORKING |
| O.B20008-2 | Own loader (B2.00.07) | all six harms removed or bounded; ≈ 0.3-0.4 s per boot | 0 RAM · 4-10 KB IDB · − · ≈ 0.2 J per boot saved | — | an open decision |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B20008-1 | an internal-flash block being programmed | the loader's CMD0 after a watchdog reset or power loss mid-write | store CRCs | store recovery from the older copy | R.B20008-2 for resets MUNIX causes; only an own loader closes the rest |
| C.B20008-2 | the PMU-SRAM breadcrumb and attempt pair | a USB-mode request overrunning the loader's buffer (**original Hidizs firmware**) | magic + CRC per copy | the attempt pair treated as damaged, not fresh (counted as K, B4.00.03 Claim 4); the breadcrumb as UNKNOWN (B6.00.02) | tools ≤ 16 sectors |

## 8. Protection and security
Harm 2 is a channel from the loader into another chip's parser; its content is fixed loader text, not attacker data, so it is a wear and
power question, not an injection path. Harm 4 gives a probe-holding attacker (K7) nothing it does not already have. No harm here is a remote
path.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| How much current flows into the unpowered Bluetooth module's RX during the loader's text? | T.B2.007-M: meter in the module's supply path, module unpowered, record a boot | a small back-feed current during the text, zero after the start stage's first stores | zero throughout (harm 2 only theoretical) | weight of harm 2 for the own-loader decision |
| How long must a Power press last to keep the player on, and what does a hung loader draw? | T.B2.008-D: short presses of rising length on a switched-off player, cable out; current while held in the loader's storage start (emulated by a card held in reset is not possible; measure the loader-mode idle instead) | a threshold of tens of ms; 0.1-0.2 W | no threshold (PLAYON holds long enough) | harm 5/6 figures |
| What a CMD0 during programming does, in the emulator's card model | T.B2.009-E | the block in flight is lost or torn; stores recover | store corruption not recovered | R.B20008-2's priority |
| Watchdog reset on battery: reboot or off? | T.12.008-W | reboots (GPIO2 kept, POWERHOLD stays high) | off | Claim 6b |

## 10. Cross-links
- [B2.00.07 An own loader: the plan](07-own-loader-plan.md) — the shape that would remove these harms.
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the state the loader leaves.
- [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../04-first-set-up/04-pins-and-board-lines.md) — the first stores that end harms 2 and 4.
- [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../04-first-set-up/06-storage.md) — the card hand-over after the loader's identification.
- [B3.02.08 First set-up of the watchdog and the timers: armed early with a start-up period, TIMER1 started once](../04-first-set-up/08-watchdog-and-timers.md) — the watchdog from the start stage's entry.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — what every MUNIX reset does first.
- [B0.00.05 Boot timeline: from reset to a lit menu, and from Play to the first sample](../00-front/05-boot-timeline.md) — the loader's share of the boot time.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../../board/04-ac6956c-bluetooth/07-power-and-back-powering.md) — the chip fact behind harm 2.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what each reset kind keeps.
- C6.01.05 Recovery from an uncertain card state — how stores survive the lost block.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (storage, hardware bring-up, boot time, handed to the image); AP30-EMU-TIMELINE-2026-12; AP30-RECOVERY-RECORDS (REC:M13a,
currents); TRM-RKNANOD-V1.0 (ch4 GRF_INTER_CON0, fig 3-5 reset tree); SD-PLS-3.01 ([S]); RKNANOD-EVK-SCH22 ([S], supply OR);
MUNIX@8e4d7b4 (boards/ap30/base/board.c, soc/rknanod/system/system.c); REC:T40.
