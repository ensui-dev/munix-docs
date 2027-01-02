# B1.00.03 Rule: MUNIX calls no ROM routine at run time until six questions are answered

> B1.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: may MUNIX (kernel, services, start-up after boot, recovery paths) call a routine of the mask ROM while the player runs, and what
would have to be known first?
Answer: **no ROM routine is called at run time** until six questions about the ROM's storage routines are answered by a ROM reading
(none is started here), a device test passes, and the ROM's identity is verified at each boot. Until then a failed storage
driver is recovered by a reboot, which runs the ROM's reader in its designed context. Holding the ROM in reset after boot (which would also
close the ROM's USB download path to a running player) is an option once it is known whether a held ROM is unreadable; it would also end every
possible ROM call. The ROM's reset behaviour stays MUNIX's use of the ROM (B1.00.02). Status: WORKING; met today (no ROM call exists).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B10003-1 | The ROM's storage routines keep their variables at 0x03050000-0x0305005F, the start of MUNIX's kernel code | [V AP30-LOADER-STUDY (merged ROM notes); V MUNIX@8e4d7b4 soc/rknanod/ld/sections.ld] | AP30-LOADER-STUDY |
| F.B10003-2 | Every ROM vector but USB is a branch-to-self; ROM internal addresses are unversioned and the stock loader calls three that do not fit this ROM | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10003-3 | The study does not show the routines' calling convention, their global use, whether the eMMC init waits for busy before CMD0, their stack depth, their dependence on the delay word, or their interrupt use | [V AP30-LOADER-STUDY (merged ROM notes, open items)] | AP30-LOADER-STUDY |
| F.B10003-4 | Stock holds the ROM in reset after boot with its clock on; whether a ROM held in reset faults or returns garbage on read is not measured | [V AP30-STOCK-FW; U] | T.B3.004-D |
| F.B10003-5 | No MUNIX code at munix@8e4d7b4 calls a ROM routine; the kernel watches stores to the ROM range (0x0-0x3FFF) to catch null-pointer stores | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:98-102] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: a run-time ROM call is unsafe on present knowledge.** From B1.00.02 Claim 3: it would overwrite kernel code unless the layout
reserves the ROM's variables (F.B10003-1), hang on any other interrupt (F.B10003-2), possibly send CMD0 to a programming card (F.B10003-3),
and its contract is unknown (F.B10003-3) and unversioned (F.B10003-2). None of these costs buys more than avoiding one ≈ 0.45 s reboot in a
rare event [D].

**Claim 2: the six questions (one list).**
| Q | Question | Why the notes do not answer it | Decides |
|---|---|---|---|
| Q1 | The calling convention of the internal-flash (and microSD) init, header-read and stage-read routines: arguments, destination (parameter or fixed 0x03000000), return codes | the table gives entries only; callers traced, callees not written down | whether a run-time read is possible at all |
| Q2 | Which ROM variables in 0x03050000-0x0305005F those routines read and write, and whether a read works without the ROM's main routine having run init in the same chain | not in the notes | reserve size; call order |
| Q3 | Whether the eMMC init waits for card busy before CMD0, which card clocks it uses, and whether it opens clock gates, resets or pin mux for the EMMC host | that part of the init is not traced | data safety |
| Q4 | The stack depth of those routines | not in the notes | the caller's stack reserve |
| Q5 | Whether any of them depends on the delay (the MHz word) or on a timer | waits are "bounded", mechanism not written | word handling |
| Q6 | Whether the ROM enables or expects any interrupt on the storage paths | not stated for storage | the interrupt-masking rule |

**Claim 3: the rule costs nothing today and keeps one decision open.** MUNIX makes no ROM call (F.B10003-5), so the rule is already met;
stating it prevents a future "clean read from the fixed ROM after our driver failed" shortcut without the answers. If Q1-Q6 are answered and
a device test passes, only the storage reader may be used, only from a start-up or recovery path (never the kernel's run time), only after
the identity check of B1.00.02 Claim 4 [D].

**Claim 4: holding the ROM in reset after boot is the other way out.** If a held ROM is unreadable (T.B3.004-D), holding it in reset after
the hand-over closes the ROM's USB download entry to a running player and makes every ROM call impossible, which this rule already
assumes. Cost: one reset bit; loss: the null-store watch over the ROM range must then tolerate the held ROM's read behaviour. A project
decision once the test answers [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B10003-1 | MUNIX calls no ROM routine at run time (kernel, services, firmware) until Q1-Q6 are answered and a device test passes | Claims 1-3; the kernel's requirement | 0 | kernel code overwritten, card data lost, hang | WORKING |
| R.B10003-2 | Even then: only the storage reader, only from a start-up or recovery path, only after the ROM's identity check and with R.B10002-4's conditions | Claim 3 | 256 B reserve · ≈ 20 k cycles per boot | as above | WORKING |
| R.B10003-3 | The builder fails a build that references an address in the ROM range as a call target | enforcement of R.B10003-1 | 0 (builder scan) | a hidden ROM call | WORKING |
| R.B10003-4 | The ROM stays readable (not held in reset) until T.B3.004-D and a project decision say otherwise | Claim 4 | 0 | — | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B10003-1 | The storage driver fails mid-run and cannot recover | planned reboot (the ROM's reader runs at boot in its context) | T.B3.009-E |
| E.B10003-2 | A code path computes a ROM address as a function pointer | the builder refuses (R.B10003-3) | T.B1.002-H |

## 6. Optimisations
None: a run-time ROM read saves ≈ 0.45 s in a rare event and is refused by Claim 1.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B10003-1 | kernel code at 0x03050000 | a ROM routine's variables | code CRC | reboot | R.B10003-1 |

## 8. Protection and security
The ROM's USB download entry hands a running player to whoever is on USB if code can reach it; holding the ROM in reset would close that
(Claim 4). Its security side is C11.01.03.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Q1-Q6 of Claim 2 | — (a ROM reading; not started) | — | — | whether R.B10003-2 can ever apply |
| Is a ROM held in reset unreadable? | T.B3.004-D | a bus fault or zeros | ROM words | R.B10003-4 |
| Builder refuses a ROM call target | T.B1.002-H | build fails | passes | R.B10003-3 |

## 10. Cross-links
- [B1.00.02 The mask ROM as a start-up place: what it can do, what depending on it costs](02-rom-as-a-place.md) — what the ROM holds and what depending on it costs.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — the ROM's USB entry as an attack path.
- [B3.02.03 First set-up of the RAM: what is zeroed, what survives, what is gated](../04-first-set-up/03-ram.md) — the ROM's variables over the kernel's code base.
- C6.01.05 Recovery from an uncertain card state — the driver's own recovery, with a reboot as the fallback.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (merged ROM notes); AP30-STOCK-FW; MUNIX@8e4d7b4.
