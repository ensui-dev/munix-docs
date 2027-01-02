# B7.00.09 Boot edge cases

> B7.00.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which situations during boot need a defined behaviour (cuts during boot, bad records, stale markers, both slots bad, a stale header,
a reboot that leaves the power hold to a pull) and where is each handled?
Answer: the table in § 5 lists every boot case: power loss at each point of the boot, the stock loader's rules, the IDB and start-stage cases.
Rows whose mechanism has a home document are listed by that home; rows without a single mechanism are homed here. Every row has a test id.
Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120701-1 | The loader writes nothing persistent (only REG3) | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120701-2 | Power loss clears REG3 and PMU-SRAM | [M REC:M5b, AP30-RECOVERY-RECORDS] | AP30-RECOVERY-RECORDS |
| F.120701-3 | After a power-on the amp and mute pins are inputs with their pulls (the board's safe state) until the entry stores; after SYSRESETREQ they stay driven as the previous image left them through the loader's ≈ 0.4 s. | [V DS-RKNANOD-V1.8 (pad pulls, [V prelim]); V AP30-LOADER-STUDY (the loader touches no other pin); D] | AP30-LOADER-STUDY |
| F.B70009-1 | The stock firmware's reboot routine sets all GPIO ports to input before its exits, so POWERHOLD is left to its pull ("off") until the loader drives it again | [V AP30-STOCK-FW reboot routine; V AP30-LOADER-STUDY § long press (corrected 2027-01-01)] | AP30-STOCK-FW |
| F.B70009-2 | A stale factory header at loader LBA 0xE000 is present on players updated from the factory image (re-read 2027-01-01); it defeats the forward FW2 search for starts 13-28 | [M REC:T.03.220-D; D B2.00.02] | AP30-RECOVERY-RECORDS |

## 3. Derivation
None beyond the rows: each row's behaviour follows from its home document.

## 4. Design rules
None new: the rules live in the homes named in § 5.

## 5. Edge cases
**Homed here:**
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120701-1 | power loss while the loader runs | nothing written; normal boot next time | T.12.006-E |
| E.120701-2 | power loss or reset at start-stage entry before the entry stores | after power-on: pins on their pulls (safe); after SYSRESETREQ: driven as left for ≈ 0.4 s, so the resetting code silences first (B3.02.11); the start stage's first stores silence again (B3.01.02) | T.12.012-B |
| E.120701-3 | power loss during the start stage's self-check or load | nothing written but the attempt pair; next boot repeats; the pair lost (new session) | T.12.006-E |
| E.120701-4 | both slots invalid | the loader hangs without USB mode; D-pad Right + computer (B2.00.01 E.120102-1) | T.B2.001-E |
| E.120701-5 | stale RKnanoFW magic at loader LBA 0xE000 (home: E.120103-1 in B2.00.02) | the header.size window always; clear once only after the stale-header decision | T.12.001-D |
| E.120701-6 | boot with a card inserted that carries an IDB at sector 64 while the SD NAND works | ignored (the ROM reaches the card only after the internal backend failed, B1.00.01) | T.B7.009-E |
| E.120701-7 | boot with USB in and D-pad Right held unintentionally | loader USB mode; looks dead until unplug or the 8 s reset; owner documents explain it | none (loader behaviour, B2.00.05) |
| E.120701-8 | bad hand-over record | the kernel stops and resets, counted by the start stage (B4.00.03, B6.00.04) | T.S1-05 |
| E.B70009-1 | a stock firmware reboot on battery (e.g. into loader mode by its vendor command, or a restart) | the supply may drop before the loader re-drives POWERHOLD: the player may be off instead of rebooting; MUNIX's own reboots keep POWERHOLD driven (B2.00.04 R.120105-5) | T.B2.003-W |
| E.B70009-2 | watchdog reset on battery during the boot | expected to reboot (the watchdog keeps GPIO2, so POWERHOLD stays high, B2.00.08 Claim 6); if it powers off, the next boot is a power-on class | T.12.008-W |

**Homed elsewhere (case → home):**
| Case | Home |
|---|---|
| FW1 with header.size < 0xDFC000 | B2.00.02 E.120103-2 |
| header.size ≥ 0x1DFC000 | B2.00.03 E.120104-1 |
| a probe read fails during the FW2 search | B2.00.02 E.120103-3 |
| 0x18EF (the repeat marker) at image entry | B6.00.04 E.120305-1 |
| 0x18CF (the FW2 marker) left from a fallback | B6.00.04 E.120305-2 |
| REG3 holds an unknown value | B6.00.04 E.120305-3; B1.00.01 |
| a slot passes the loader but its start stage hangs every boot | B2.00.05 E.120106-1 |
| the loader's storage wait hangs before the button check | B2.00.01 E.120102-2 |
| a section overlapping the loader's RAM | B2.00.01 E.120102-3 |
| stage3 with fewer than three records | B2.00.01 E.120102-4 |
| backward search meets a header copy on a 1 MiB boundary | B2.00.02 E.120103-4; B2.00.03 E.120104-2 |
| rot in the running slot's start stage | B3.01.04 E.120205-1 |
| IDB copy 0 damaged, copies 1-4 good | B2.00.06 E.120108-1 |
| no IDB copy validates in MUNIX's reader | B2.00.06 E.120108-2 |
| repeated cuts in quick succession | B6.00.04 E.120305-4 |
| the 8 s hold by surprise during a write | C6.01.08 (no write in flight after 4 s of Power) |
| USB removal on a low cell at boot (a dip, a possible brown-out) | C6.01.08; C10.01.01 |
| a slot torn by a firmware update | B7.00.03; C6.10.01 |
| a boot loop of a running image | B6.00.03 |
| a kernel that finds no compatible door | B6.00.04 E.B60004-1; B4.00.03 |
| a watchdog reset while the internal card programs | B2.00.08 E.B20008-1 |

## 6. Optimisations
None: edge cases only.

## 7. Corruption modes
See the homes above; boot itself writes only REG3 (the loader), the attempt pair (the start stage) and the hand-over record.

## 8. Protection and security
See B2.00.04 (loader and MaskROM paths) and B1.00.01 § 8 (ROM paths, the card IDB).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| All boot faults terminate (start-stage policy) | T.12.006-E | ≤ 2K + 2 entries | longer | B6.00.04 |
| A card carrying an IDB is ignored while the internal flash works | T.B7.009-E (emulator, ROM model) | the internal IDB boots | the card's IDB runs | E.120701-6 |
| A stock reboot on battery | T.B2.003-W | off when POWERHOLD is left as an input | reboots | E.B70009-1 |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the loader's rules behind most rows.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../02-loader/02-fw2-search-and-stale-header.md) — the stale header.
- [B2.00.08 Loader harms: what only an own loader can undo](../02-loader/08-loader-harms.md) — late POWERHOLD and CMD0 without a busy check.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../03-start-stage/02-entry-hygiene.md) — the first stores after any reset.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — termination.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — a bad record.
- C10.01.02 Power loss at every point — the running system's cases.
- C6.10.05 Update edge cases — cases during an update.

## 11. Sources
### Public sources
AP30-LOADER-STUDY; AP30-STOCK-FW (reboot routine); AP30-RECOVERY-RECORDS (REC:M5b, REC:T.03.220-D); DS-RKNANOD-V1.8 ([V prelim] pad pulls).
