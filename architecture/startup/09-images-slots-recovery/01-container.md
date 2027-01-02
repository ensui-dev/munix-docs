# B7.00.01 The RKnanoFW container

> B7.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: what is the byte layout of a firmware image (file and slot), which parts does each reader check, and what must MUNIX images keep?
Answer: **header (0x200) · blobs back to back (stock: stage3, fonts, gbk, string table, images; MUNIX: stage3 + its resource store) · zero pad
to header.size · a copy of the header at header.size · zero pad to (header.size + 0x104000) & ~0xFFFFF · RKCRC32 (u32 LE)** over everything
before it. The loader and the stock updater check only the magic `RKnanoFW` at +0x1F8 and header == copy; **nobody on the device checks the
RKCRC32**. MUNIX images keep the layout (so both stock paths accept them), use header.size 0x1CFC000 (B2.00.03), and add their own checks
inside (start-stage self-check, per-blob CRC-32, manifest). Status: SETTLED (unpacked and packed again, the files are the same, byte for byte).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120401-1 | Header fields: u16 year, u8 mday, u8 month (BCD) · u16 major, minor, rev (BCD) · u8 unk6[6] (`00 00 10 32 54 76`) · char vendor[32] ("Rockchip") · char model[32] ("RKnano SDK 1.0") · six groups `u32 count; {u32 offset, size}[max]` (max 4 stage, 10 font, 5 gbk, 10 string table, 10 image, 10 unknown; unknown count 1, entry (0,0)) · u32 pad @0x1F0 · **u32 size @0x1F4** · **"RKnanoFW" @0x1F8** | [V AP30-STOCK-FW container format § 1] | AP30-STOCK-FW |
| F.120401-2 | V1.7.8: stage[3] code 0x188714 B at 0x200; stage[0..2] empty (size 0, offset 0x200), so an update carries no boot loader; blobs packed with no alignment; zeros up to an 8 KiB boundary = header.size 0x1B90000; copy at 0x1B90000; zeros to 0x1C00000; RKCRC32 at 0x1C00000; file 0x1C00004 = 29,360,132 B | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120401-3 | RKCRC32: poly 0x04C10DB7, init 0, MSB-first, no reflection, no final XOR, over everything before the last 4 bytes, stored LE | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120401-4 | Neither the loader nor the stock updater checks the RKCRC32; the SDK's own sample image carries none (ends at the aligned length with the last word 0) | [V AP30-STOCK-FW; S Rockchip SDK sample] | AP30-STOCK-FW |
| F.120401-5 | stage3: `u32 base (0x03050000), u32 count` + count × 8-u32 records `code_va/pa/sz, data_va/pa/sz, bss_pa/sz`; file offset = va − base; the loader uses the table at the offset in header +0x6C (stage[3].offset) and copies records 0-2 only | [V AP30-STOCK-FW § 2; V AP30-LOADER-STUDY] | AP30-STOCK-FW |
| F.120401-6 | Boot entry: the loader takes VTOR, SP and PC from the table at 0x03004000 (the start of section 0's data); in stock that reset vector is a trampoline into the firmware's main init | [V AP30-STOCK-FW; V MUNIX@8e4d7b4 soc/rknanod/soc.toml:63-70] | AP30-STOCK-FW, MUNIX@8e4d7b4 |
| F.120401-7 | The header date shows in stock's About screen; the loader and MUNIX ignore dates; the stock firmware's "newer date wins" check is never called in V1.7.8 or V1.8.3 | [M AP30-RECOVERY-RECORDS step 11; V AP30-STOCK-FW] | AP30-RECOVERY-RECORDS |
| F.120401-8 | Official files are recognised by the SHA-256 of their slot bytes; the public recovery tool lists four releases | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.120401-9 | A community image for the related Snowsky Echo Mini carries vendor "RECHO" and its own model string; the stock updater would install an image named `ECHOMINI.IMG` without question (no version, date or model check) | [V AP30-STOCK-FW update flow; V the image's header] | AP30-STOCK-FW |
| F.120401-10 | Unpacked and packed again, two images come out the same, byte for byte (V1.7.8 and the factory image) through the project's pack tool | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.B70001-1 | MUNIX's image builder writes the header, stage3, the resource store, the header copy at header.size and the RKCRC32 trailer, always with three stage3 records | [V MUNIX@8e4d7b4 tools/mkimage.py:396-420; soc/rknanod/soc.toml:75] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: which reader checks what [D from F.120401-1..5].**
| Part | Loader | Stock updater | MUNIX start stage | MUNIX install service / tools |
|---|---|---|---|---|
| magic @0x1F8 | yes | yes | — | yes |
| header == copy @size | yes | yes | — | yes |
| stage3 records 0-2 | copied, unchecked | — | self-check (B3.01.04) | per manifest |
| blobs | — | — | CRC-32 per store entry; build id | CRC-32 + SHA-256 per manifest entry |
| RKCRC32 trailer | no | no | no | yes (official and MUNIX files) |
| vendor / model | no | no | — | yes (identity, C6.10.03) |
| date / version | no | About screen | no | no (the floor is in the manifest, C11.04.06) |

**Claim 2: the length rule.** File length = ((header.size + 0x104000) & ~0xFFFFF) + 4; with header.size 0x1CFC000 that is 30 MiB + 4 (B2.00.03).
The zero padding between content and copy is never read by the loader (it reads header, copy, table, records), so the install service writes
only content + copy (B2.00.03 O.120104-1). The RKCRC32's mathematics lives in C6.04.03; it detects accidents in the **file** (transfer, storage
on a computer or a card), not on the device [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120401-1 | MUNIX images keep the RKnanoFW layout exactly (header, copy at header.size, padding rule, RKCRC32 trailer) | F.120401-1..4 | 0 | the stock updater or the loader refuses; tools refuse | SETTLED (forced by F.120401-1..5) |
| R.120401-2 | The RKCRC32 is correct in every file we make and is checked by every tool and by the install service before any write | F.120401-4 | 0 · ≈ 100 B · ≈ 11 cycles/B over the written bytes (O.120401-1) · 0 | a damaged file installed | SETTLED (forced by F.120401-4) |
| R.120401-3 | MUNIX images carry a fixed vendor/model pair per product; the install service refuses other pairs unless the file is an official AP30 release by SHA-256 or the owner confirms | F.120401-8/9 | 0 · ≈ 60 B · 0 · 0 | an Echo Mini or foreign image installed | WORKING |
| R.120401-4 | Dates are informational only; nothing decides by the header date | F.120401-7 | 0 | downgrade traps if a date check were ever enabled by us | SETTLED (forced by F.120401-7) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120401-1 | a file truncated by an interrupted copy over USB | refused by length and RKCRC32 (stock would accept it if the header copy survived) | T.B7.001-H |
| E.120401-2 | B's header date older than A's | irrelevant (the loader and MUNIX ignore dates) | none (no reader uses dates) |
| E.120401-3 | stage3 with fewer than three records | the builder always writes three (B2.00.01) | T.12.015-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120401-1 | Verify MUNIX files by the written bytes only (header, stage3, store blobs, copy) and fold each zero 4 KiB block into the RKCRC32 by one multiplication by x^32768 mod G (≈ 100 cycles), as the host builder does | ≈ 26 MiB less reading per check | 0 · ≈ 120 B · ≈ 100 cycles per zero block · saves battery | C6.10.01 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120401-1 | an update file | a copy error, truncation, rot on a card | length, RKCRC32 (2⁻³² for random damage), SHA-256 / manifest | refuse; ask for a new copy | R.120401-2 |
| C.120401-2 | a slot's header or copy | a torn write | loader: header ≠ copy → invalid | the other slot | B7.00.03 |

## 8. Protection and security
RKCRC32 is affine over GF(2): anyone can change a file and restore any CRC (C11.04.07); it is never an authenticity check. Authenticity is
checked at install time only (C11.04.05).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Truncated and mislabelled files are refused by the tools and the install service | T.B7.001-H: host test with a truncated file whose header copy survived, a wrong RKCRC32, a foreign vendor/model | all refused with a reason | any accepted | R.120401-2/3 |
| The 30 MiB total is accepted by stock | T.12.003-E (B2.00.03) | yes | no | B2.00.03 |

## 10. Cross-links
- [B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](../02-loader/03-header-size-rule.md) — the header.size every MUNIX image carries.
- [B3.01.04 Start-stage self-check and the manifest build id](../03-start-stage/04-self-check.md) — the start stage's own check.
- [B7.00.03 Slot write order](03-slot-write-order.md) — how a slot is written safely.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](07-ap30-recovery.md) — the tool's file checks.
- C6.04.03 RKCRC32, the container's check value — the CRC's mathematics.
- C6.10.03 The update envelope and the one manifest — identity and per-blob checks.
- C11.04.07 CRC is not integrity: the affine proof; HMAC or a signature against a party — why the trailer proves nothing against a party.
- C13.03.02 The packers and the loader's patch step — the builder side of the store.

## 11. Sources
### Public sources
AP30-STOCK-FW (container format § 1-2, update flow); AP30-LOADER-STUDY (slot try); AP30-RECOVERY-RECORDS (steps 11-12); AP30-RECOVERY-TOOL
(official hashes); MUNIX@8e4d7b4 (tools/mkimage.py, soc/rknanod/soc.toml).
