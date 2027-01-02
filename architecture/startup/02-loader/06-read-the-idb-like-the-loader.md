# B2.00.06 Read the IDB like the loader

> B2.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: how must MUNIX read the IDB (for the firmware-area size and the slot positions) so that it boots whenever the loader boots?
Answer: try copies 0-4 at physical 64 + 1,024·i and take the first whose sector 0 word is 0xFCDC8C3B (as stored), whose sector 1 carries
"NANO" at +0x0A and whose firmware area is 60 MiB. If none validates, **reads** may use the measured constants (FW1 at physical 0x2000, FW2
at 0x11000, MUNIX area at 0x83800), because a wrong read cannot brick; **writes** stay refused. Today MUNIX reads copy 0 only (in the start
stage and in the internal-flash service), so a damaged copy 0 sector 1 stops MUNIX from booting although the loader boots fine (**MUNIX, not fixed**). Status:
WORKING (a code change).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120108-1 | Five identical IDB copies at physical 0x40 + 0x400·i; the loader accepts a copy when sector 0 word 0 = 0xFCDC8C3B (compared as stored) and sector 1 holds "NANO" at +0x0A; the u16 at sector 1 +0x02 (60) is the firmware area in MiB, so the FW2 default = loader LBA 0xF000 | [V AP30-LOADER-STUDY § storage, § layout] | AP30-LOADER-STUDY |
| F.120108-2 | MUNIX reads the IDB from copy 0 only: two sectors at physical 64 in the start stage and in the internal-flash service (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:77; services/inflash/inflash.c:10, :54] | MUNIX@8e4d7b4 |
| F.120108-3 | Stock writes copy 0's sectors 1-2 when it finds the tag `FWUP` there (overwrites the 4 bytes with 0xFF and writes the block back); not set on the players examined | [V AP30-STOCK-FW boot-marker flags] | AP30-STOCK-FW |
| F.120108-4 | The partition-map routine fails when copy 0 sector 1 is damaged ("IDB MAGIC" / "IDB NANO"); the start stage then gives up (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4 services/storage/part.c:13-18; first.c:77-78] | MUNIX@8e4d7b4 |
| F.120108-5 | MUNIX's write guard refuses any write overlapping physical 0-0x1FFF, any write past the card's end or wrapping, and the firmware slots except to the updater | [V MUNIX@8e4d7b4 services/storage/part.c:42-54; services/storage/include/munix/part.h:19] | MUNIX@8e4d7b4 |
| F.120108-6 | The stock firmware's own boot-area writer writes physical 0x40 + lba, limited to 0x1800, sharing the area with the IDB copies; its reserved-area writer covers physical 0x1800-0x1BFF | [V AP30-STOCK-FW § writes inside the loader's hidden area] | AP30-STOCK-FW |
| F.120108-7 | Measured constants: FW1 at physical 0x2000 (loader LBA 0), FW2 at physical 0x11000 (loader LBA 0xF000), MUNIX area at physical 0x83800; capacity 983,040 sectors | [M AP30-RECOVERY-RECORDS full dump 2026-11-17] | AP30-RECOVERY-RECORDS |
| F.120108-8 | A read that runs past the IDB area can wrap back into copy 0 and show a copy that is not there (seen in Rockchip's own boot-loader code) | [S AP30-LOADER-STUDY § recovery notes] | AP30-LOADER-STUDY |

## 3. Derivation
**Claim 1: reading copy 0 only makes MUNIX less available than the loader.** The loader and the ROM try all five copies (F.120108-1,
B1.00.01); MUNIX tries one (F.120108-2). A torn stock write-back of the `FWUP` tag (F.120108-3) or rot in copy 0 sector 1 makes the map
fail (F.120108-4): the loader boots the slot, MUNIX's start stage gives up [D] (**MUNIX, not fixed**). If MUNIX accepts a copy iff the loader would, MUNIX boots
whenever the loader boots from a copy MUNIX can read [D].

**Claim 2: reads and writes are asymmetric.** A read with a wrong map returns wrong bytes, which the start stage's CRCs reject (B3.01.04,
C6.10.03); it cannot change the flash. A write with a wrong map can land in the IDB or in another slot. Hence reads may fall back to the
constants (F.120108-7); writes need a validated map [D].

**Cost.** Up to 8 more sector reads (2 per copy × 4), only when copy 0 fails: ≈ 4 × 2 × 0.1 ms at 4-bit high speed, under 1 ms [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120108-1 | Read the IDB like the loader: copies 0-4 at 64 + 1,024·i, first with sector 0 word 0xFCDC8C3B, "NANO" at sector 1 +0x0A and a 60 MiB zone | Claim 1 | 0 (reuses the 1 KiB read buffer) · ≈ 40 B loop · < 1 ms on the failure path only · 0 | MUNIX fails to boot while the loader is fine | WORKING |
| R.120108-2 | No valid copy: reads use the measured constants; all writes refused with a visible reason | Claim 2 | 0 · ≈ 30 B · 0 · 0 | a write through a wrong map | WORKING |
| R.120108-3 | Never write physical 0-0x1FFF; the guard sits in the driver and in every tool | F.120108-5/6 | 0 · in place · one compare per write · 0 | the recovery path itself | SETTLED (forced by F.120106-8) |
| R.120108-4 | Read exactly the five copies by physical sector, each on its own; never a read that runs past the area | F.120108-8 | 0 | a phantom copy | WORKING |
| R.120108-5 | MUNIX never writes the `FWUP` path or any sector in 0x40-0x1BFF (unlike the stock firmware's boot-area writer) | F.120108-3/6 | 0 | IDB copy 0 damage | SETTLED (forced by F.120106-8) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120108-1 | IDB copy 0 damaged, copies 1-4 good | the ROM and the loader use copy 1; MUNIX must scan the copies too | T.12.006-E |
| E.120108-2 | no IDB copy validates in MUNIX's reader but the loader booted | reads with the measured constants; all writes refused | T.12.006-E |
| E.120108-3 | the internal flash's capacity reads differently (another production run, an eMMC fitted) (home: E.070109-2 in C6.01.09) | refuse all writes; read only what validates | T.B2.005-E |
| E.120108-4 | stock finds `FWUP` and writes copy 0 sectors 1-2; a cut tears it | copies 1-4 unaffected; MUNIX uses copy 1 under R.120108-1 | T.12.006-E |

## 6. Optimisations
None needed: the cost is only on the failure path.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120108-1 | IDB copy 0 sector 1 | torn stock `FWUP` write-back; rot | "NANO" / zone check fails | next copy | MUNIX never writes there |
| C.120108-2 | IDB copies (slow degradation) | rot | stage-A CRC-16 words recomputed, copies compared with each other and the backup, read-only | none (MUNIX writes no IDB) | early warning through the read-only player check (B7.00.07) |

## 8. Protection and security
Nothing in hardware protects the IDB; MUNIX's guard stops bugs, not hostile native code (K3 can drive the EMMC host directly;
**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). See C6.01.09
(write guard) and C11.04.04.

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Are the five copies still identical to the backup dumps of 2026-11-18? | T.12.018-D (read-only, op 0x04, compared with the backup, never with the last write) | identical | any difference | early warning |
| A different capacity in the emulator refuses every write and boots read-only | T.B2.005-E | writes refused, boot continues from validated copies | a write accepted | E.120108-3 |

## 10. Cross-links
- [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../01-mask-rom/01-rom-paths.md) — the ROM also walks the five copies.
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the loader's acceptance test reused here.
- [B3.01.04 Start-stage self-check and the manifest build id](../03-start-stage/04-self-check.md) — the CRCs that make fallback reads safe.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](../09-images-slots-recovery/07-ap30-recovery.md) — the read-only player check.
- C6.03.02 The internal flash, sector by sector — the map built from this read.
- C6.01.09 The write guard at the lowest layer — the driver-level refusal of boot-area writes.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (layout, storage, recovery notes); AP30-STOCK-FW (boot-marker flags, writes inside the hidden area); AP30-RECOVERY-RECORDS
(full dump 2026-11-17); MUNIX@8e4d7b4 (soc/rknanod/first/first.c, services/inflash/inflash.c, services/storage/part.c,
services/storage/include/munix/part.h).
