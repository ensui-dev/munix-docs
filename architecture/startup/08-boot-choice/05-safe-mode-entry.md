# B6.00.05 Safe-mode entry: when start-up chooses it, and what is skipped

> B6.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: when does start-up choose safe mode, which inputs does a safe-mode boot skip (persistent ones included), how is it kept from being
outrun, and what stops safe mode's roll-back offer from being turned against the owner?
Answer: the start stage sets SAFE_MODE_REQ in its attempt pair and in the hand-over record when the loop breaker reaches 3 consecutive
unhealthy unclean boots outside an update trial (B6.00.03), or when a request written by the running system asks for it (a possible owner
gesture, an open decision). The flag stays set across resets until safe mode's exit clears it. A safe-mode boot uses **only what is in the image**: the image
font, the built-in look, default settings, the start-up's first operating point; it skips the card, every file and store on the internal
volume, every copy of card-derived data in MUNIX's own area (a kept theme, fonts, indexes), the resume point, installed apps and the Bluetooth
module. Because the breaker counts by milestone, a loop of any period reaches safe mode. Safe mode never accepts an update trial, and its
"restore the previous version" offer runs the version-floor check first. The state itself is C10.08.02; its screens are D6.00.02. Status:
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B60005-1 | A deterministic boot loop comes from an input that is the same at every boot; besides card files, such inputs live on the internal volume (fonts and themes looked up there first, indexes), in MUNIX's own area (a kept theme, stored as card bytes and parsed at every start and power-off) and in the settings (**MUNIX, not fixed**) | [D; S C11.03.02, C11.03.15 (kept theme, lookup order)] | — |
| F.B60005-2 | The hand-over record has a SAFE_MODE_REQ flag (flags bit 2) | [V B4.00.01 § 3.2] | — |
| F.B60005-3 | Recovery over USB needs a host-writable session, which today needs an on-device choice; volumes are read-only to a host otherwise | [V MUNIX@8e4d7b4 services/usbdisk/usbdisk.c; D] | MUNIX@8e4d7b4 |
| F.B60005-4 | An update trial's acceptance criteria (a run of ≈ 20 s with the checks passed) can be met inside safe mode | [D from C6.10.01] | — |
| F.B60005-5 | A roll-back copy is verified only against its own manifest; its version may be below the stored version floor | [D from C6.10.01, C11.04.06] | — |
| F.B60005-6 | Safe mode as a state (what runs, how it is left, behaviour per event) is defined in C10.08.02; its screens and wording are the firmware's (D6.00.02) | [D tree layout] | — |

## 3. Derivation
**Claim 1: safe mode must skip every input that is the same at every boot, not the ones that differ.** An input that differs between boots
cannot cause a deterministic loop; one that is the same at every boot can (F.B60005-1). So the skip list is "everything persistent that is not
in the image": card content, internal-volume files and stores, MUNIX-area copies of card-derived data, settings beyond a minimal default set,
the resume point, installed apps, the Bluetooth module (its pairing state is persistent and its protocol is a parser) [D]. What remains is the
image itself, which the start stage verified (B3.01.04). Breaks if: the image itself carries the fault (then safe mode crashes too; the breaker
goes on to 5 and the minimal path, B6.00.03).

**Claim 2: start-up's share is to choose and to pass on; the kernel and the firmware apply it.** The start stage reads no persistent input
besides its own pair, the breadcrumb, the IDB and the slot's store, so its own behaviour in safe mode changes only in three points: it sets
SAFE_MODE_REQ in the record, it leaves the first operating point in force (no stored clock settings exist at start-up, and the clock handler in
safe mode keeps to the start-up point, C4.01.01), and it keeps the flag across resets. The kernel enters the safe-mode state from the flag
(C10.08.02) and refuses the skipped inputs to every service; the firmware shows its safe-mode screens from image resources (D6.00.02) [D].

**Claim 3: the breaker cannot be outrun.** It counts consecutive unclean boots with no healthy milestone between them (B6.00.03); the milestone
comes only after every automatic boot input has been consumed once, so any loop driven by a boot input, whatever its period, is counted at every
boot and reaches safe mode on the third [D].

**Claim 4: the flag is sticky across resets.** If a reset inside safe mode cleared it, a crash in safe mode would start a normal boot, loop three
times and come back: an endless four-boot cycle without a person. So SAFE_MODE_REQ is cleared only by safe mode's exit (a person's action or a
normal power-off, C10.08.02); a reset inside safe mode keeps it, and the breaker keeps counting towards the minimal path [D].

**Claim 5: safe mode and update trials.** If safe mode could accept a trial (F.B60005-4), a failed update could be accepted by the mode meant to
recover from it; if it blocked the roll-back, the trial would be stuck. So: while TRIAL is set the start stage does not enter safe mode (the
attempt counter's roll-back runs, B6.00.04), and safe mode never accepts a trial [D].

**Claim 6: the version floor on the roll-back offer.** A hostile file that crash-loops image B for three boots steers the owner to safe mode,
where a one-key roll-back to an older image A would follow; if A is below the version floor, the same file may then exploit A's known problem
(F.B60005-5). So the offer runs the floor check: below the floor it says that the older version has
known problems and asks explicitly (the floor and its prompt are an open decision's and C11.04.06's) [D].

**Claim 7: a way to repair from safe mode that does not need the crashing part.** Recovery by a computer needs a host-writable session, which
needs an on-device choice (F.B60005-3). In safe mode that choice is offered on a screen drawn from image resources only, before any
internal-volume lookup, so the owner can delete a crashing file or theme from a computer [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B60005-1 | The start stage sets SAFE_MODE_REQ (pair and record) when the breaker count reaches 3 and TRIAL is not set, or when a request flag written by the running system is present | Claims 3, 5; B6.00.03 | 1 bit · ≈ 20 B · 0 · 0 | no way out of a data-driven loop | WORKING |
| R.B60005-2 | A safe-mode boot uses only image resources: image font, built-in look, default settings, the start-up's first operating point; it skips card content, internal-volume files and stores, MUNIX-area copies of card-derived data (a kept theme, fonts, indexes), the resume point, installed apps and the Bluetooth module | Claim 1 | 0 in start-up · the checks in the kernel's services (C10.08.02) · 0 · 0 | a persistent input crashes safe mode too | WORKING |
| R.B60005-3 | Safe mode's "restore the previous version" runs the version-floor check; below the floor it states the known problems and asks explicitly | Claim 6 | 0 · ≈ 40 B (compare + prompt id) · 0 · 0 | a hostile file steers the owner into a vulnerable image | an open decision (an open decision) |
| R.B60005-4 | SAFE_MODE_REQ survives resets and is cleared only by safe mode's exit | Claim 4 | 0 | an endless normal/safe cycle without a person | WORKING |
| R.B60005-5 | Safe mode never accepts an update trial; with TRIAL set the start stage rolls back instead of entering safe mode | Claim 5 | 0 · one test · 0 · 0 | a failed trial accepted, or the roll-back blocked | WORKING |
| R.B60005-6 | Safe mode offers a host-writable session of the internal volume from a screen drawn with image resources only, before any internal-volume lookup, and only on the owner's choice on the device | Claim 7 | 0 in start-up | recovery over USB needs the part that crashes | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B60005-1 | a kept theme crashes its parser at every start | safe mode uses the built-in look; the theme is not parsed; the owner can remove it | T.B6.009-E |
| E.B60005-2 | a font on the internal volume crashes its reader | safe mode uses the image font | T.12.022-E (extended) |
| E.B60005-3 | a reset inside safe mode | safe mode again (flag kept); the breaker counts on towards the minimal path | T.B6.011-E |
| E.B60005-4 | a trial image crash-loops | roll-back, no safe mode | T.12.006-E |
| E.B60005-5 | roll-back target below the version floor | explicit prompt with the reason; no one-key restore | T.B6.010-E |
| E.B60005-6 | the fault is in the image itself | safe mode crashes; at count 5 the minimal path (B6.00.03) | T.B6.006-E |

## 6. Optimisations
None: entry costs one flag; the cost of safe mode lies in the kernel's refusals (C10.08.02).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B60005-1 | the SAFE_MODE_REQ flag | torn pair write, wild store | pair CRC | the other copy; lost → the breaker counts again (3 more boots) | two copies |

## 8. Protection and security
Safe mode is the containment answer to persistence: an attacker's file that made itself persistent (a kept theme, an internal font, an index)
cannot run in safe mode, and a roll-back cannot be used to downgrade into a known problem without the owner being told (Claim 6). A native-code
attacker can clear the flag (availability only; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Safe mode's skip list: every persistent input replaced by image resources | T.B6.009-E: emulator boots with a crashing kept theme, internal font, index, settings record, card file and Bluetooth pairing record in turn | safe mode at the 3rd boot, then a stable safe-mode run in each case | a crash in safe mode | R.B60005-2 |
| Roll-back below the floor | T.B6.010-E | explicit prompt, no one-key restore | silent restore | R.B60005-3 |
| Reset inside safe mode | T.B6.011-E | safe mode kept; minimal path at count 5 | a normal boot | R.B60005-4 |
| An owner gesture to request safe mode | none until a gesture is decided | — | — | open decision (a safe-mode gesture) |

## 10. Cross-links
- C10.08.02 Safe mode as a kernel state: what runs, what is refused, how each event is handled, how it ends — safe mode as a state: what runs, exits, events.
- D6.00.02 Safe-mode UI: what the owner sees and can do when the player starts with its built-in parts only — the firmware's screens, from image resources.
- [B6.00.03 The boot-loop breaker](03-boot-loop-breaker.md) — the count that leads here.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](04-attempt-counter-and-slot-switch.md) — the trial's roll-back that wins over safe mode.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — SAFE_MODE_REQ in the record's flags.
- C11.04.06 Manifest and rollback: the security floor and the downgrade prompt — the version floor.
- C11.03.02 Tags, covers and themes — the kept theme as a persistent input.
- C9.03.03 LUN ownership: KERNEL / SHARED-RO / HOST-RW, taking a volume back, one writer of capacity — the host-writable session offered in safe mode.
- C7.09.02 Start limit mechanism: the start clamp and the crash flag — applies at every start, safe mode included; not a start-up rule.

## 11. Sources
### Public sources
MUNIX@8e4d7b4 (services/usbdisk/usbdisk.c); the tree's documents named above.
