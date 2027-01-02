# B6.00.06 Keys held at boot: what they choose, and why everything else means nothing

> B6.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which keys held at boot choose what starts, and what does MUNIX do with keys that are already down when it starts?
Answer: exactly two key states choose anything, and both are read before our code: **D-pad Right + VBUS** makes the stock loader enter loader
USB mode (the ladder's 0 V slot), and **Power held** is the owner's power-on press (and, after ≈ 8 s, the external cut). Everything else held
at boot chooses nothing: the start stage records whether PLAYON was high at its entry, and the kernel ignores every key that reads pressed at
its first sample until it has been read released once; its release produces no event. "Right held at boot" without a cable is a failed
recovery attempt and must never mean anything. A Power press held since boot never counts toward the power-off hold, and while PLAYON has been
high since entry no write starts. There are no boot-time key gestures; a possible safe-mode gesture would be a press after the start screen,
never on Right (an open decision). Status: WORKING (release-based, C-51).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.090305-1 | The loader checks D-pad Right before any firmware runs: SAR-ADC channel 1 ≤ 0x40 for ≈ 500 samples (3 high samples in a row abort) **and** VBUS → loader USB mode (marker 0x18EF) | [V AP30-LOADER-STUDY § button check] | AP30-LOADER-STUDY |
| F.090305-2 | Why Right: the check tests the ladder's 0 V slot, the MENU / upgrade key of Rockchip's reference design; the AP30 puts D-pad Right there | [S RKNANOD-EVK-SCH22; V AP30-STOCK-FW key table] | AP30-STOCK-FW |
| F.090305-3 | Hardware recovery gesture: with USB connected hold Right + Power; the ≈ 8 s external cut reboots the board and the loader sees Right → loader mode | [M AP30-RECOVERY-RECORDS 2026-11-18] | AP30-RECOVERY-RECORDS |
| F.090305-4 | Without VBUS the loader boots the firmware normally, with Right still held | [D from F.090305-1] | — |
| F.090305-5 | Stock ignores the wheel for 3 s after boot | [V AP30-STOCK-FW input handling] | AP30-STOCK-FW |
| F.090305-6 | Today's kernel: a ladder key down at start counts as a press after 20 ms; a Power key held since start produces no press event and does not count toward the power-off hold until it was seen up | [V MUNIX@8e4d7b4 services/input/input.c:501; services/power/pm.c:151] | MUNIX@8e4d7b4 |
| F.090305-7 | While PLAYON is held the board's 8 s timer runs from the press; a player powered on by a long press may already be seconds into the countdown when the kernel starts | [S RKNANOD-EVK-SCH22; M AP30-RECOVERY-RECORDS] | AP30-RECOVERY-RECORDS |
| F.090305-8 | With a jammed Power (wheel) press the board cuts and reboots every ≈ 10.5 s: a boot loop while held, unavoidable by software | [M AP30-RECOVERY-RECORDS; D] | AP30-RECOVERY-RECORDS |
| F.090305-9 | The public recovery tool uses D-pad Right + Power only, not the vendor reboot command | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.090305-10 | The wheel's first sample sets the decoder's reference; no 3 s mask is needed | [D C8.05.02] | — |
| F.B60006-1 | The supply enable is the OR of PLAYON, POWERHOLD and VBUS: while PLAYON is electrically high, dropping POWERHOLD cannot switch the board off | [S RKNANOD-EVK-SCH22 p. 8] | RKNANOD-EVK-SCH22 |

## 3. Derivation
**Claim 1: when does "Right held at boot" reach MUNIX?** Only when the owner does the recovery gesture without USB (F.090305-4): with USB
the loader takes over and MUNIX never runs (F.090305-1/3). That owner wanted the loader and did not get it; any action bound to Right at that
moment (a shortcut, a safe-mode key, a confirmation) would fire against their intent. So nothing, not even something harmless, is bound to a
key held at boot [D].

**Claim 2: release-based, not time-based.** An event needs a released → pressed transition the kernel observed. A key already down at the
first sample has none, so it creates no event until it is released and pressed again. Under this rule no key held through boot produces an
event, whatever its duration. *Proof:* events start only from the state "released", which needs ≥ 3 released samples (C8.03.04); a key down
since the first sample never passed through it. ∎ A time-based mask (e.g. 1 s) holds only while the hold is shorter: the recovery gesture
lasts up to ≈ 8 s and repeats every 10.5 s (F.090305-3/8), so after 1 s Right and Power would become live and Power would start the power-off
inside the gesture [D]. Cost: a key truly pressed at the boot instant needs a release and a new press; the Power press that powered the player
on makes no event on release (correct: the owner meant "on").

**Claim 3: Power held at boot, the fence and the stuck key.** With PLAYON high at entry the age of the press is unknown: the external countdown
may be seconds old (F.090305-7). So a hold seen at entry counts as ≥ 4 s: the write fence and the mute are active until the first release;
after 12 s of PLAYON with no cut the key is declared broken and POWERHOLD is dropped; if the board stays powered (PLAYON holds the supply,
F.B60006-1), it waits in a safe idle (backlight off, muted, no writes, WFI), re-evaluated on every edge. One rule, homed in C8.04.03; the
earlier "no writes in the first second after boot" is withdrawn in favour of "no write while PLAYON has been high since entry" [D].

**Claim 4: start-up's share.** The start stage samples PLAYON at entry (one GPIO read) and hands it to the kernel, because the kernel's first
sample comes ≈ 31 ms later and cannot tell "held since reset" from "pressed just now"; the ladder is sampled by the kernel's first input pass,
which is still before any event [D].

**Claim 5: no boot gestures.** Right belongs to the loader, Power to the cut, and every key held at boot is ignored (Claim 2). If a gesture is
ever wanted (e.g. a manual way into safe mode, an open decision), it must be a press **after** the start screen is up, on a key other than Right, and it
writes a request that the start stage honours at the next boot (B6.00.05) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.090305-1 | No function, harmless or not, is bound to any key (Right above all) being held at boot | Claim 1 | 0 | a failed recovery attempt triggers an action | SETTLED (forced by F.090305-1, F.090305-4) |
| R.090305-2 | Every key (ladder and Power) that reads pressed at the input service's first sample is ignored until read released (3 samples); its release produces no event | Claim 2 | 1 bit per key · ≈ 20 B · 0 · 0 | Right becomes a command after the loader; off right after on | OPEN C-51 (working position: release-based) |
| R.090305-3 | A Power press held since boot never counts toward the power-off hold | Claim 2; F.090305-6 | 0 | power-off inside a recovery gesture or on a long power-on press | WORKING |
| R.090305-4 | No boot-time key gestures; any future one is a press after the start screen, never on Right | Claim 5 | 0 | a gesture colliding with the loader or the cut | WORKING |
| R.090305-5 | The wheel needs no boot mask: its first sample sets the reference | F.090305-10 | 0 | 3 s of dead wheel | WORKING |
| R.B60006-1 | The start stage records PLAYON at entry in the hand-over record; the kernel treats a hold seen at entry as ≥ 4 s old (fence and mute until the first release; broken after 12 s; safe idle while the board stays powered) | Claims 3, 4; C8.04.03 | 1 bit · ≈ 8 B · one GPIO read · 0 | a write during an unknown-age hold; a power-off by POWERHOLD that cannot happen | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.090305-1 | Right held at boot without USB (failed recovery) | ignored until released; nothing happens | T.09.157-E |
| E.090305-2 | Right + Power with USB at boot | loader entry by the loader; MUNIX never sees it | none (loader behaviour, proven in B2.00.05) |
| E.090305-3 | Power still held after power-on | ignored until released; no power-off counted; no write starts meanwhile | T.09.157-E |
| E.090305-4 | jammed Power (wheel) press: a cut every ≈ 10.5 s | each boot ignores PLAYON, starts no write and no power-off hold; after 12 s of PLAYON the key is declared broken (C8.04.03); the loop ends when the press is freed | T.09.157-E |
| E.090305-5 | a ladder key jammed at boot | ignored until released; after 30 s declared stuck (C8.03.04); higher keys hidden by the ladder | T.09.157-E |
| E.090305-6 | warm restart (watchdog, fault) with a key held | the same rule: the new kernel's first sample decides, with the start stage's PLAYON bit | T.09.157-E |
| E.090305-7 | VBUS-caused boot with a ghost PLAYON pulse | the VBUS-boot rule decides (B6.00.07) | T.09.155-H |
| E.090305-8 | Right held at boot is read by the loader first | the loader takes it; nothing for MUNIX | none (loader behaviour) |

## 6. Optimisations
None: the rule costs one bit per key and no time; removing it gains nothing.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.090305-1 | "held since boot" bits | stray store | none needed | a wrongly set bit ignores a key until its next release (safe direction); a wrongly cleared bit on a held key can produce one press after the debounce time | one writer; the 30 s and 12 s stuck rules bound the damage |

## 8. Protection and security
The loader path (Right + Power with USB → loader mode → the whole flash readable and writable) is a documented recovery path and an attacker
path for anyone holding the device (C11.01.03; **hardware** (no software can fix it)). MUNIX cannot block it (it runs before MUNIX) and must not pretend to; these rules only ensure
MUNIX adds no second meaning to the gesture. No software attacker can simulate "held at boot" (it is sampled from the pin and the ADC before
any program runs).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Keys held through boot are inert | T.09.157-E: the emulator boots with Right, with A, with Power held for 0.5 s, 3 s and 12 s after the first sample, then released and pressed again | no event and no power-off while held; no write while PLAYON high since entry; a normal press after the release; "broken" after 12 s of PLAYON | any event, power-off or write while held | R.090305-2, R.090305-3, R.B60006-1; C-51 |
| A safe-mode gesture after the start screen | none until a gesture is decided | — | — | open decision (a safe-mode gesture) |

## 10. Cross-links
- C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input — the single home of the held-Power rule (fence, broken key, safe idle).
- C8.03.04 Press/release pairing: one release for every press, early releases, stuck keys — the 3-sample release and the 30 s stuck rule.
- C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it — why the wheel needs no mask.
- C1.01.31 Key ladder (eight keys on one converter channel) — the driver that implements the ladder part.
- C1.01.32 Power key and power hold (PLAYON, POWERHOLD) — the driver that implements the Power part.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../02-loader/05-recovery-path.md) — what Right + Power with USB does.
- [B6.00.05 Safe-mode entry: when start-up chooses it, and what is skipped](05-safe-mode-entry.md) — where a gesture's request would be honoured.
- [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](07-vbus-boot.md) — the ghost PLAYON pulse after a cable.
- [A3.11.02 The eight-second power cut](../../board/11-power-key-and-latch/02-eight-second-cut.md) — the external countdown.
- [A3.10.03 Key ladder: D-pad Right as the loader key](../../board/10-key-ladder/03-right-key-loader-role.md) — the ladder slot the loader tests.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (button check); AP30-STOCK-FW (key table, input handling); AP30-RECOVERY-RECORDS; AP30-RECOVERY-TOOL; RKNANOD-EVK-SCH22
([S]); MUNIX@8e4d7b4 (services/input/input.c, services/power/pm.c).
