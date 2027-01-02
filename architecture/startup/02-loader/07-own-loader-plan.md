# B2.00.07 An own loader: the plan

> B2.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

> **This is a plan, and plans can change.** Nothing on this page is built, and nothing here is a guide: don't write to the loader area of your player.

## 1. Summary
Question: if MUNIX gets its own loader (the project's goal, to be taken only after a safe install and restore tool exists), what is the
only shape that cannot brick the player, and in which order is it proven?
Answer: **IDB copy 0 = stock stage A + our stage C; copies 1-4 stay stock for good; our stage C's first act is a button check that returns
to the ROM when D-pad Right is held**, so the ROM falls through to copy 1 (the stock loader, with its own button check and USB mode). It is
proven behind the stock loader first, then from RAM (MaskROM download), then in copy 0. It gains ≈ 0.3-0.4 s per cold boot and removes the
stock loader's harms (B2.00.08). The one brick case is a hang **before** the button check on every boot. **No loader-area or IDB write is
authorised by this document**: every such step needs an explicit decision at that step. Status: an open decision (when and which items); the
shape is WORKING; nothing built. Ends with: the restore tool's release plus an explicit decision per proving step.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120107-1 | The ROM starts the first copy whose scrambled first word is 0xFCDC8C3B and whose stage carries the tag `RK26`; when stage C returns or fails, the next copy follows | [V AP30-LOADER-STUDY § IDB choice] | AP30-LOADER-STUDY |
| F.120107-2 | A tagged stage that hangs is no "failure" to the ROM: it never moves on; MaskROM USB comes only after every storage backend fails; the 8 s press boots copy 0 again | [V AP30-LOADER-STUDY; D] | AP30-LOADER-STUDY |
| F.120107-3 | A read error in a copy's header ends the internal backend (no copy 1) | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120107-4 | The stock loader's physical write op always answers a good status, so a read-back is mandatory | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120107-5 | What the ROM asks of a stage: the first word as in the stock copies (scrambled header), ≤ 0x280 sectors a stage, the end tag in each stage's last 4 bytes | [V AP30-LOADER-STUDY § recovery plan] | AP30-LOADER-STUDY |
| F.120107-6 | The +0x50 CRC-16 words (poly 0x1021, init 0xFFFF, MSB first) cover stage A's stored sectors 4-0x0B; nobody checks them | [V AP30-LOADER-STUDY § field names] | AP30-LOADER-STUDY |
| F.120107-7 | Sector 3 (product identity, all zero on the players examined) and the upgrade counter (sector 1 +0x20) are kept from the player's own copy, never another player's; flash size and geometry belong to the flash part | [V AP30-LOADER-STUDY; M] | AP30-LOADER-STUDY |
| F.120107-8 | A generic `rksd`-format IDB is a different format (no +0x38 stage table; a chip tag expected): never use it | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120107-9 | The IDB dumps of 2026-11-18 (three, identical, re-read unchanged 2026-11-24) are the only copy of that player's boot area | [M AP30-RECOVERY-RECORDS step 13] | AP30-RECOVERY-RECORDS |
| F.120107-10 | Stock loader faults an own loader removes: 115,200-baud output into the Bluetooth module's RX at every boot; the FW2 search quirk; the 0x18EF traps; AIRCR 0x05FA0007 with both reset bits set (unpredictable per Arm) | [V AP30-LOADER-STUDY; V CM3-TRM-r2p0-DDI0337 p. 8-24] | AP30-LOADER-STUDY |
| F.B20007-1 | Code in the IDB is copied into SYSRAM during boot and overwritten by the image; nothing of a loader stays resident unless it installs a copy into RAM the image does not use | [V AP30-LOADER-STUDY § RAM footprint] | AP30-LOADER-STUDY |
| F.B20007-2 | The IDB is hidden from the file layer only: MUNIX's start stage and the stock firmware both read IDB sectors themselves | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:77; V AP30-STOCK-FW] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the shape.** Copy 0 = stock stage A + our stage C (tagged `RK26`, header written last).
1. **Button check first:** D-pad Right (ADC channel 1 ≤ 0x40, after the 10 ms ADC start). Held → return to the ROM, which tries copy 1:
   the stock loader with its button check and USB mode [V F.120107-1].
2. PLL, panel reset begun, one 4-bit high-speed identification with a busy check before CMD0.
3. Read main.code and main.data straight from the slot's store (the image's start stage is skipped).
4. Write the hand-over record (B4.00.01) and jump.
No USB code, no UART output. The start stage's code moves into it unchanged, so both loaders can boot the same image (start stage in stage3,
main image in the store) (B3.01.01). Breaks if: the ROM does not fall through to copy 1 when stage C returns (T.12.019-W, forbidden for now).

**Claim 2: risk table [D].**
| Failure | What happens | Brick? |
|---|---|---|
| write interrupted | bad magic in copy 0 → the ROM uses copy 1 [V logic, untested] | no |
| bad write reported as good | the write op always answers good → read-back mandatory | no, if read back |
| our stage C faults or returns | the ROM moves on to copy 1 | no |
| hang after the button check | the key gets out (hold D-pad Right + 8 s) | no |
| **hang before the button check, on every boot** | the ROM never moves on (F.120107-2); the 8 s press repeats it; only making the SD NAND fail at power-on gets out, and the AP30's test points are unknown | **yes** |
So the first ≈ 50 instructions decide everything: run the same code behind the stock loader, then through MaskROM download (RAM only), and
only then from copy 0.

**Claim 3: why copies 1-4 stay stock for good.** They are the fallback the button check returns to; if any were ours, a fault shared by all
our copies would remove the way out. Also F.120107-3: a read error in copy 0's header skips every copy, so the IDB's physical health is
checked read-only first (B7.00.07) [D].

**Claim 4: it adds no security.** A key embedded in our loader raises nothing against K3, K6 or K7 (native code, a person with the
player, a person with the case open), who rewrite loader and key together.
Its values are elsewhere: a correct FW2 fallback for small images, a boot counter with a watchdog over the loader, faster boot, quiet UART,
a busy check before CMD0, an open boot chain. It must keep an unauthenticated, presence-gated install path: an own loader that locks owners
out breaks the project's purpose (C11.04.04) [D].

**Claim 5: the set-up door in the IDB gives storage, not isolation.** An own loader can carry the set-up door's stored original in the IDB
and install it into the door's RAM block (B5.00.04). At run time that copy is as reachable as any RAM (no MPU, F.B20007-1/2); what the IDB
adds is a place outside the image and outside the file layer to reload from [D].

**Costs.** 0 RAM at run time; ≈ 4-10 KB in the IDB [U → T.B2.006-H]; battery ≈ 0; time: restore tool + bench. **Saves** ≈ 0.3-0.4 s per cold
boot; reset → light ≈ ROM + 0.36 s instead of 0.79 s [U → T.B2.006-H], panel waits overlapping loading.

**Order of proof (each a separate decision).** (0) read-only: ROM, sectors 0-63, five copies compared (done 2026-12-27); (1) MaskROM by
software (the firmware's direct path, never 0x18BF), list identity, leave; (2) a tiny RAM program from MaskROM (sign of life, restart);
(3) a rescue program in RAM that reads and compares with the backup; (4) a rescue program writes FW1 and verifies; (5) writing the loader
area: only on a spare or an already dead player. Before the first IDB write: a request that brings the next start up in USB mode so a cut
write can be finished (the planned restart's loader request, marker 0x18AF, is the candidate: for MUNIX's restart it reached the loader without buttons with the USB PHY's GRF controls at their power-on values, 3/3 ([B2.00.04 Loader USB mode and MaskROM USB: what they expose](04-loader-usb-and-maskrom.md) F.120105-19), and stays only with the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14); the stock firmware's own path does not bring the loader up on USB, B2.00.04 F.120105-18); one copy at a
time (write, read back, compare, one retry), never fewer than two good copies; built only from the player's own backup.

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

> ⚠ **Can make the player unusable:** in MaskROM USB the internal flash is unreachable until a loader is downloaded into RAM, and a wrong download or a loader upgrade can overwrite the loader area. Holding Power for about 8 s leaves MaskROM when the loader area is intact.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120107-1 | One shape only: copy 0 ours, copies 1-4 stock for good, button check first returning to the ROM | Claim 2 | 0 run-time · ≈ 4-10 KB IDB [U] · ≈ 10 ms ADC start · 0 | a brick on a hang before the check | WORKING |
| R.120107-2 | No IDB or loader-area write without an explicit decision at that step; the restore tool first | the own-loader decision | 0 | — | SETTLED (a decision) |
| R.120107-3 | Every IDB write: one copy at a time, read-back, ≥ 2 good copies always, from the player's own backup only (sector 3 and the upgrade counter kept) | F.120107-4/7/8 | host only | an unrecoverable boot area | WORKING |
| R.120107-4 | The own loader keeps a presence-gated, unauthenticated install path | Claim 4 | 0 | owners locked out | WORKING |
| R.B20007-2 | The own loader's stage C is the start stage's code plus the button check; it writes the same hand-over record, so the kernel never knows which loader ran | Claim 1; B4.00.04 | 0 · ≈ 100 B button check · 10 ms · 0 | two start-up codes drift apart | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120107-1 | the ROM does not fall through to copy 1 after our stage C returns | the shape fails; only an IDB write tests this, so after the restore tool | T.12.019-W (forbidden until writes outside FW1/FW2 are decided) |
| E.120107-2 | D-pad Right stuck (case, pocket) | our loader returns to the ROM → stock loader → its button check needs VBUS → without a cable it boots FW1 normally | T.B2.006-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B20007-1 | Own loader reads main straight from the store (the image's start stage skipped), 4-bit high speed, no UART | ≈ 0.3-0.4 s per cold boot [U] | 0 RAM · ≈ 4-10 KB IDB · − · saves boot energy | B0.00.05 | an open decision |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120107-1 | IDB copy 0 | an interrupted or lost write | magic/tag check by the ROM | the ROM uses copy 1 | header last; read-back; R.120107-3 |

## 8. Protection and security
None added (Claim 4): the plan is about recoverability and speed, not trust. The presence-gated owner path stays (R.120107-4).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does the ROM move to copy 1 when copy 0's stage C returns? | T.12.019-W (only after the restore tool and an explicit decision; forbidden today) | yes | no: the shape fails | the whole plan |
| MaskROM by software works and the 8 s press exits it | T.12.017-W | yes | no | proving steps 2-4 |
| Size and timing of stage C, and the stuck-key path, in the emulator with a loader model | T.B2.006-H: build stage C from the start-stage sources + button check; measure size; run in the emulator's ROM/loader model with Right held, released, stuck | ≤ 10 KB; Right held → copy 1 path; ≈ 0.36 s to light | > 10 KB or no fall-through in the model | the cost figures of Claim 5 |

## 10. Cross-links
- [B2.00.08 Loader harms: what only an own loader can undo](08-loader-harms.md) — the items only a replacement loader could change.
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the stock loader that copies 1-4 keep.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](05-recovery-path.md) — the path the fallback preserves.
- [B1.00.02 The mask ROM as a start-up place: what it can do, what depending on it costs](../01-mask-rom/02-rom-as-a-place.md) — what the ROM does with copies.
- [B3.01.01 The start stage: role and border](../03-start-stage/01-role-and-border.md) — the start stage is written to become stage C unchanged.
- [B4.00.04 Who writes the hand-over record, when, and how two producers choose a version](../05-handover-record/04-producers-and-versions.md) — an own loader is producer 2 of the same record.
- [B5.00.04 Where the door lives, its stored original, and repair by reload](../06-setup-door/04-placement-and-stored-original.md) — the door's stored original could live in the IDB.
- C11.04.04 No boot-time authenticity: the theorem and its consequence — why a loader key adds nothing.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (IDB choice, field names, recovery plan, RAM footprint); AP30-RECOVERY-RECORDS (step 13); CM3-TRM-r2p0-DDI0337 (p. 8-24,
VECTRESET with SYSRESETREQ); MUNIX@8e4d7b4 (soc/rknanod/first/first.c).
