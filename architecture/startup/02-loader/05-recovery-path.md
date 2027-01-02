# B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut

> B2.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: how does a person get a player that runs a crashing or hanging image back, without opening it, and where does that path end?
Answer: hold **Power** (about 8 s → an external, power-on-class reset that also clears REG3) **and D-pad Right** (the key ladder's 0 V slot)
with the USB cable in: the stock loader's button check sees ≤ 0x40 on SAR-ADC channel 1 for about 500 samples with VBUS and enters loader
USB mode; a tool then rewrites the slots. Proven on the device: entry on 2026-11-17, recovery from an image patched to hang at the
firmware's main init on 2026-11-18. It fails only if (a) the loader's own storage start hangs before the button check, (b) the IDB is
damaged, or (c) something writes outside FW1/FW2. "Implemented" here means it needs no MUNIX code: MUNIX only has to keep its conditions
true. Status: SETTLED (device-proven).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120106-1 | The ≈ 8 s Power long-press reset is external hardware: it fires ≈ 8 s after Power is pressed and repeats ≈ 10.5 s apart while Power stays held, the same with the loader or the stock firmware running | [M AP30-RECOVERY-RECORDS 2026-11-18] | AP30-RECOVERY-RECORDS |
| F.120106-2 | It is power-on-class: it clears PMU_SYS_REG3 (after a button entry had left 0x18EF, the loader booted the firmware) | [M AP30-RECOVERY-RECORDS; V AP30-LOADER-STUDY § what this explains] | AP30-RECOVERY-RECORDS |
| F.120106-3 | Button check: D-pad Right = key code 0x004, ADC channel 1 ≤ 0x40 (< 70), ≈ 500 samples, needs VBUS; runs only after the storage start | [V AP30-LOADER-STUDY; M AP30-RECOVERY-RECORDS step 4] | AP30-LOADER-STUDY |
| F.120106-4 | Entry proven: from any state with the cable in, hold D-pad Right + Power → high-speed 2207:262D, reported as "Loader" by a Rockusb client; re-plugging re-enumerates at once | [M AP30-RECOVERY-RECORDS step 4, 2026-11-17] | AP30-RECOVERY-RECORDS |
| F.120106-5 | Recovery from a non-booting image proven: FW1 patched to hang at the firmware's main init, 8 s Power + D-pad Right → loader, slot rewrite through op 0x15 with read-back, normal boot ⚠ **A bad image leaves a player that does not start;** loader USB mode brings it back (D-pad Right and Power, cable in). | [M AP30-RECOVERY-RECORDS recovery test, 2026-11-18] | AP30-RECOVERY-RECORDS |
| F.120106-6 | Why D-pad Right: the check tests the ladder's 0 V slot, on Rockchip's reference design the MENU / upgrade key; the AP30 puts D-pad Right there | [V AP30-STOCK-FW key table; S RKNANOD-EVK-SCH22] | AP30-STOCK-FW |
| F.120106-7 | POWERHOLD is set by the loader at the start of its main routine; a hung image stays powered until the ≈ 8 s reset | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120106-8 | Brick risk = only (a) an image crashing at boot **and** the button path not working, or (b) writing outside FW1/FW2 | [D from F.120106-1..5, -9, -10] | — |
| F.120106-9 | When the internal flash hangs while the loader starts it: no way by keys (the button check comes after that start, whose waits have no timeout); a fault that happens once is gone after the long press, one that stays hangs at the same place | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120106-10 | Last resort for that case and for a destroyed IDB: make the ROM's own start of the flash fail (its clock held low at power-on, case open) → microSD or MaskROM USB; untested on the AP30 | [V AP30-LOADER-STUDY ROM boot order; S RKNANOD-EVK-SCH22] | AP30-LOADER-STUDY |
| F.120106-11 | The 8 s hold may be a SoC reset rather than a supply cut for the SD NAND (not visible from firmware) | [U → T.B2.004-M] | — |

## 3. Derivation
**Claim 1: the path needs no working image.** The long press is external hardware (F.120106-1) and power-on-class (F.120106-2), so no
software state can block it; the ROM then starts the stock loader from the IDB, which updates never write; the button check reads only the
ADC and VBUS (F.120106-3) [D]. Breaks if: the IDB is damaged (the ROM may still find copy 1, B1.00.01), or the loader's storage start
hangs (F.120106-9).

**Claim 2: the start stage's attempt counter makes this path the last resort, not the first.** With the counter of B6.00.04, a slot whose
start stage fails falls back by itself within a bounded number of entries; only a hang before the counter (in the loader, or in the start
stage's first ≈ 40 instructions) needs the 8 s hold, and if FW1 is that hanging image, D-pad Right + a computer [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120106-1 | Never write outside FW1/FW2 and MUNIX's own area (the IDB and the loader's zones stay untouched) | F.120106-8 | 0 · the write guard (B2.00.06) · one compare per write · 0 | the recovery path itself can be lost | SETTLED (forced by F.120106-8) |
| R.120106-2 | The first ≈ 40 instructions of every start stage are minimal and tested with injected faults (a hang there is the one case only the computer path covers) | Claim 2 | 0 · 0 · 0 · 0 (test effort only) | a hang before the counter on every boot | WORKING |
| R.120106-3 | Owner-facing text names the path exactly ("cable in, hold D-pad Right, hold Power about 8 s") and says the screen stays black in loader mode | F.120106-4 | 0 | owners think the player is dead | WORKING |
| R.120106-4 | The boot-loop breaker's give-up and safe-mode screens show how to reach loader mode | B6.00.03, B6.00.05 | 0 · one string · 0 · 0 | no way out shown | WORKING |
| R.120106-5 | A test of "power cut" behaviour states whether it used the 8 s hold (possibly not a supply cut for the SD NAND) | F.120106-11 | 0 | torn-program claims resting on resets | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120106-1 | a slot passes the loader but its start stage hangs every boot | 8 s hold → FW1; if FW1 is the culprit: D-pad Right + computer | T.12.006-E |
| E.120106-2 | Power held through a restart without D-pad Right | power cut without the goodbye screen, then boot; an unclean shutdown (stock rebuilds its library) | none (observed) |
| E.120106-3 | cable not in | the button check fails (needs VBUS); the player boots normally | none (follows from F.120106-3) |
| E.120106-4 | battery empty during loader mode | as the 8 s hold, once charged | none |

## 6. Optimisations
None within the stock loader. An own loader's button check *first* is the structural improvement (B2.00.07).

## 7. Corruption modes
None written by the path itself: it reads the ADC and VBUS and writes only REG3. The restore it enables is covered by B7.00.07 (what a cut
does to a restore).

## 8. Protection and security
The path gives a person holding the player with a cable full read and write of the internal flash without authentication (**hardware** (no software can fix it)); this is the
owner override kept on purpose (C11.01.03). It cannot be reached by a computer alone.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does the 8 s hold remove the SD NAND's supply? | T.B2.004-M: scope the SD NAND's VCC across the 8 s hold (also listed under C6.05.01's persistence model) | VCC < 0.5 V for ≥ 1 ms | stays at 3.3 V | which device "cut" results count as power cuts |
| Does the 8 s press leave MaskROM (and a hung PLL)? | T.12.017-W | yes | no exit | MaskROM recovery steps |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the button check inside the loader's flow.
- [B2.00.04 Loader USB mode and MaskROM USB: what they expose](04-loader-usb-and-maskrom.md) — what the mode then exposes.
- [B2.00.07 An own loader: the plan](07-own-loader-plan.md) — a button check first would close the storage-hang gap.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — why this path is the last resort.
- [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../08-boot-choice/06-keys-held-at-boot.md) — Right held without a cable means nothing to MUNIX.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](../09-images-slots-recovery/07-ap30-recovery.md) — the tool that uses this path.
- [A3.10.03 Key ladder: D-pad Right as the loader key](../../board/10-key-ladder/03-right-key-loader-role.md) — the ladder slot the loader tests.
- [A3.11.02 The eight-second power cut](../../board/11-power-key-and-latch/02-eight-second-cut.md) — the external reset.
- C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move — what counts as a power cut for stores.

## 11. Sources
### Public sources
AP30-RECOVERY-RECORDS (device results steps 4 and 14, recovery test of 2026-11-18, brick analysis); AP30-LOADER-STUDY (button check,
what this explains, ROM boot order); AP30-STOCK-FW (key table); RKNANOD-EVK-SCH22 ([S], reference design key ladder);
MUNIX@8e4d7b4 (services/storage/part.c).
