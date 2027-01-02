# A3.05.05 TM3F04GUAI: lock and write-protect support

> A3.05.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

> ⚠ **Can make the player unusable for good:** a wrong password lock or a permanent write protection of the internal chip outlives every reset and every reflash. Never send it CMD27 or CMD42.

## 1. Summary
**Question.** Can the internal chip be locked by a password (CMD42) or frozen read-only (CMD27), the two SD-protocol harms that outlive every
reset and reflash?
**Answer.** The CSD measured on the device answers most of it: **CCC = 0x535 has no class 7 (lock) and no class 6 (group write protect)**,
so CMD42 and CMD28-30 should be illegal; **class 4 is present and CMD27 (PROGRAM_CSD) is a class-4 command**, and the data sheet marks
TMP_WRITE_PROTECT writable and **PERM_WRITE_PROTECT writable once** by CMD27; both bits read 0 today, WP_GRP_ENABLE is 0. What remains is
whether the controller obeys its own CCC (its family table even lists class 7; no safe test exists) and whether the card status reports
CARD_IS_LOCKED = 0 (a read). The defence is the same either way: a const command allow-list plus a read-only check at every init.
**Status:** SETTLED for the register facts; the rest is a confirmation read (T.03.207-W).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030505-1 | CCC = 0x535: classes 0, 2, 4, 5, 8, 10; **no class 6, no class 7** | [M REC:M6a 2026-11-30; D decode (A3.05.01 F.030501-12)] | `REC:M6a` |
| F.030505-2 | CSD PERM_WRITE_PROTECT = 0, TMP_WRITE_PROTECT = 0, WP_GRP_ENABLE = 0, WP_GRP_SIZE = 31 | [D decode of M REC:M6a 2026-11-30 (A3.05.01 F.030501-10)] | `REC:M6a` |
| F.A30505-1 | The data sheet's CSD table marks PERM_WRITE_PROTECT, COPY, FILE_FORMAT_GRP and FILE_FORMAT "R/W(1)" (writable once) and TMP_WRITE_PROTECT "R/W", and says the programmable part "can be changed by CMD27"; its generic CCC `01x110110101b` includes class 7 | [V DS:TM3F-V1.5 § 9.3 p. 12] | `DS:TM3F-V1.5` |
| F.030505-3 | Class 7 (lock), except CMD40, is mandatory for SDHC and SDXC: every microSD > 2 GB can be locked by a stray CMD42 | [S SPEC:SD-PL-3.01 § 4.7.3] | `SPEC:SD-PL-3.01` |
| F.030505-4 | CMD42 LOCK_UNLOCK with SET_PWD + LOCK: the card then answers only class 0 and class 7 commands, CMD16, ACMD41/42; every data command is illegal until unlocked; a forced erase (CMD42 ERASE) deletes all user data | [S Micron TN-SD-01] | `NOTES:research` |
| F.030505-5 | CMD27 PROGRAM_CSD with TMP_WRITE_PROTECT: the whole card read-only, reversible | [V DS:TM3F-V1.5 § 9.3 p. 12 (writable bit); S SPEC:SD-PL-3.01 § 5.3.2 (meaning)] | `DS:TM3F-V1.5` · `SPEC:SD-PL-3.01` |
| F.030505-6 | CMD27 with PERM_WRITE_PROTECT: "all write and erase commands for this card are permanently disabled"; one-time programmable, **not reversible** | [V DS:TM3F-V1.5 § 9.3 p. 12 (writable once); S SPEC:SD-PL-3.01 § 5.3.2 (meaning)] | `DS:TM3F-V1.5` · `SPEC:SD-PL-3.01` |
| F.030505-7 | CMD28 / 29 group write protect exists only if the card supports groups (WP_GRP_ENABLE); CMD38 erases ranges (irreversible) | [S SPEC:SD-PL-3.01 § 4.3.5, § 5.3.2] | `SPEC:SD-PL-3.01` |
| F.030505-8 | If the internal chip were locked: the boot ROM's internal read fails → it skips that backend → tries microSD → MaskROM USB; the loader lives on the locked flash, so D-pad Right recovery is gone | [D from S loader notes (ROM and loader order)] | `NOTES:loader-recovery` |
| F.030505-9 | If the internal chip were permanently write-protected: the player boots whatever is installed for ever; the loader's USB write command reports a good status whatever the storage did, so a recovery tool that does not read back would believe it succeeded | [D; S loader notes] | `NOTES:loader-recovery` |
| F.030505-10 | Who can issue these: K3 (native code writing the host's CMD register), or a data-only attacker if the driver takes the command index from RAM (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [D] | `NOTES:research` |
| F.030505-11 | "K3 issuing CMD27 PERM_WRITE_PROTECT" is not securable; recovery = chip replacement (if the chip implements it) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | [D] | `NOTES:research` |
| F.030505-12 | CMD56 (class 8, application-specific, present) is vendor-defined and could reflash or reformat the card controller | [U] | `NOTES:research` |

## 3. Derivation
**3.1 What the CCC proves and what it does not.** A card answers commands of classes it does not support as illegal [S SPEC:SD-PL-3.01
§ 4.7.3]. So, if the controller follows the specification, CMD42 is illegal on this chip and the lock harm does not exist here; CMD27 is
legal (class 4), and the data sheet confirms that it writes the protect bits (F.A30505-1). The family table lists class 7: the lock command
exists in this controller family, and a controller that deviates from its CCC is possible (it is a computer). The only test would send
CMD42 SET_PWD or CMD27 PERM to the player's only internal chip: **never run**. Therefore the rules are written as if both were possible.

**3.2 Residual risk ranking.** PERM_WP (CMD27) > lock (CMD42, likely impossible here) > TMP_WP (reversible) [D]. The PERM_WP freeze is the
strongest lasting harm the hardware allows.

**3.3 Cost of the defence.** A const bitmap or switch of allowed command indices in read-only memory plus one test before the host's CMD
register is written: 16-24 B [E]. It stops deputies (a bug, or a data-only attacker steering the driver), not K3 (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030505-1 | A driver for this chip must send only allow-listed command indices from a const table; never CMD27, CMD42, CMD28-30, CMD38, CMD56, CMD20, CMD23, ACMD23 (the list's contents: C-39, C6.01.03 The hard command allow-list) | § 3.1-3.3 | 0 · 16-24 B [E] · one compare per command · 0 | a permanent freeze of the internal chip (PERM_WP) | SETTLED (forced by F.A30505-1) |
| R.030505-2 | At every init: read the CSD (CCC, WP bits) and CMD13 (CARD_IS_LOCKED); a set WP bit or a locked card cannot be written, so the driver must report it plainly instead of retrying | F.030505-2, F.030505-9 | ~8 B · ~40 B [E] · one CMD13 at init · 0 | retry loops; a silently read-only chip looks like write failures | WORKING |
| R.030505-3 | A recovery tool must verify every write by read-back, because the loader's write status is no proof, and must report a permanently write-protected chip as such | F.030505-9 | tool side only | a "successful" restore that wrote nothing | WORKING (the public recovery tool changes only after a player retest) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030505-1 | Chip found with TMP_WP set (someone else's firmware) | message; offer nothing (clearing it needs CMD27, not allow-listed) | T.03.207-W |
| E.030505-2 | Chip found locked (possible only if it ignores its CCC) | message "internal storage locked"; the loader path is also dead | T.03.207-W |
| E.030505-3 | A production run with an SDHC-class chip (class 7 present) | the allow-list already covers it | none |

## 6. Optimisations
None known: the check rides on the init reads the driver already does (CSD, CMD13); no cheaper form exists.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030505-1 | The whole chip's writability, for ever | CMD27 PERM_WP | CSD bit at init | none (chip replacement) | R.030505-1 (deputies only) |
| C.030505-2 | Chip readable but read-only | CMD27 TMP_WP | CSD bit | a tool that sends CMD27 to clear it (not built) | R.030505-1 |

## 8. Protection and security
Reach: no MPU, so K3 native code can write the EMMC host directly [V ARM:M3-TRM+ARMv7-M ARMv7-M ARM § B3.5 (the MPU is optional; absent on
this SoC)]; no software defence exists against that (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Deputies (K1 data-only attackers, bugs) are stopped by the const allow-list (16-24 B).
Detection at init costs a few words. Persistence: PERM_WP by K3 is permanent; this is one reason apps from storage run only confined and
unchecked native code from storage is refused (C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Confirm at init: CCC, WP bits, CARD_IS_LOCKED, SCR (reads only) | T.03.207-W | CCC 0x535, WP 0, not locked | any WP bit or lock set: stop and report | R.030505-2 |
| CMD56's effect on this controller (F.030505-12) | none (never sent: no safe test) | — | — | R.030505-1 keeps it out |

## 10. Cross-links
- [A2.18.08 MSHC stray stores and dangerous commands](../../chip/18-mshc/08-stray-stores-and-dangerous-commands.md) — what a stray store to the host can send.
- [A3.05.01 TM3F04GUAI: identity and geometry](01-identity-and-geometry.md) — the CSD decode these facts rest on.
- C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends — lasting SD-protocol harms as a security matter.
- C6.01.03 The hard command allow-list — the allow-list's contents and cost.
- C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good — other lasting hardware harms.
- C1.01.26 Internal SD NAND (TM3F04GUAI) — the SD NAND driver contract.
- [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md) — on cards class 7 is mandatory and the lock harm is real.
- R1.01.39 C-39 Contents of the SD command allow-list — C-39, the list's contents.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5: § 9.3 (CSD register, CMD27-writable fields) |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `ARM:M3-TRM+ARMv7-M` | Arm Cortex-M3 TRM and ARMv7-M Architecture Reference Manual |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only) |
| `NOTES:research` | AP30 project research notes (private; Micron TN-SD-01, securable matrix); conclusions re-derived in § 3 |
