# B5.01.16 Info, version and probe: discovery at kernel entry (door operation 16)

> B5.01.16 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary

Question: how does the kernel, at entry, find out which set-up door it got (from the image stage today, possibly from an own loader
later), whether it can use it, and which optional operations it offers? Answer: door operation 16 has three entries that only read the
door's constant header and entry table: `version` returns the major and minor version and the provider; `probe(fid)` says whether an
operation is present and usable on this board; `info(fid)` returns its descriptor (resident or loadable, per-operation CRC or not, whether
it may return STEP, its stack bound, its worst-case time class). The kernel first checks the hand-over record's door fields and the
header itself (magic, size, CRC against the record), then calls `version` and refuses another major version; then it probes each
optional operation it wants and switches off the features whose operations are missing. A missing door or a wrong major ends in a
recorded, counted reset, never in the kernel carrying its own copy of set-up code. Every answer rests on a non-zero value read from the
block (the magic, the version word), so an empty or unpowered region can never look like a door. Resident. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50116-1 | Door header (proposed): magic "MXSU", u16 major, u16 minor, u16 header_size, u16 count, u32 code_size, u32 crc32 (over the block with this field zero), u64 build_id or provider id, u32 supported[2] (bitmap by operation id), then `count` entry words; operation ids are stable for ever, a major bump changes the interface, a minor bump only adds ids | [D] | § 3 Claim 2 |
| F.B50116-2 | The hand-over record carries the door's address and CRC; the record is checked before the door | [D] | § 3 Claim 1 |
| F.B50116-3 | Calling convention: AAPCS, r0-r3 arguments, r0 result (≥ 0 value, < 0 error: NOT_SUPPORTED −1, INVALID −2, DENIED −3, BUSY −4, TIMEOUT −5, CORRUPT −6, STEP −7 with N in r1); thread mode; caller's stack; not re-entrant; no upcalls | [D] | § 3 Claim 2 |
| F.B50116-4 | Public precedents for discovery: a versioned table header with signature, revision, size and CRC32 plus a supported-services bitmap (UEFI runtime services, RT properties table); `get_spec_version` / `probe_extension` (RISC-V SBI base extension); `PSCI_VERSION` / `PSCI_FEATURES` (Arm PSCI) | [V] | SPEC:UEFI-2.8; SPEC:RISCV-SBI; SPEC:PSCI-DEN0022 |
| F.B50116-5 | A region that is unpowered or simply zeroed reads as 0 with no error on this chip (a powered core-B region with its clock gated is untested and may stall, C-71; the door block is SYSRAM, never core-B memory) | [M] | REC:T35; REC:T22 |
| F.B50116-6 | CRC-32 by table ≈ 11 cycles per byte: a 5 KB block ≈ 56 k cycles ≈ 0.39 ms at 144 MHz (0.28 ms at 200 MHz) | [D] | § 3 Claim 3 |

## 3. Derivation
**Claim 1: discovery must be a call for operations, a read for the header.** The header and the CRC are checked by plain reads before
anything in the block is trusted (calling into an unchecked block would run it). After that, `version`, `probe` and `info` are calls
because an own loader's door may know board facts the header alone does not express (an operation present but unusable on a board without
the chip it drives); a call lets the provider answer from its board description [D].

**Claim 2: the answers a kernel needs, and nothing more.** Major/minor and provider decide acceptance; per operation: present and usable,
resident or loadable (a loadable operation costs a load of ≈ 0.64-0.71 ms the first time), per-operation CRC (the caller plans its time),
may-STEP (the caller must be able to wait), stack bound (the caller's stack budget), worst-case time class (µs / ms / s, for the caller's
deadline reasoning). A descriptor of 8 B per operation carries it [D].

**Claim 3: costs.** Header check + CRC ≈ 0.39 ms at 144 MHz for ≈ 5 KB; 16 probes × ≈ 30 cycles ≈ 3 µs; once per boot [D].

**Claim 4: a zero is never an answer.** From F.B50116-5 an empty region reads 0. The magic and the version word are non-zero by
construction (major ≥ 1), and `probe` returns a bitfield whose "present" bit is 1, so a zeroed header or table yields "no door", never
"door with nothing in it" [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50116-1 | Kernel entry order: record valid → door header by plain reads (magic, header_size, count, code_size within the record's size, CRC equals the record's door CRC and the header's) → `version`: major equal to the kernel's required major, minor ≥ its minimum → `probe` each optional operation | Claim 1 | 0 · kernel side · ≈ 0.39 ms at 144 MHz per boot · 0 | the kernel runs an unchecked or foreign door | WORKING |
| R.B50116-2 | `version` → r0 = major << 16 \| minor (major ≥ 1), r1 = provider (1 image stage, 2 own loader); `probe(fid)` → bitfield (bit 0 present = 1, bit 1 usable on this board, bit 2 loadable, bit 3 per-op CRC, bit 4 may STEP) or NOT_SUPPORTED; `info(fid)` → pointer to an 8-byte descriptor (flags, stack bound in words, time class, reserved) in the door's constant block | Claims 2, 4 | 8 B per operation · ≈ 60 B code [D] · ≈ 30 cycles per call · 0 | a kernel that cannot plan its stack or time for a door call | WORKING |
| R.B50116-3 | Missing door or wrong major: the kernel records END_NO_DOOR and resets, counted by the start stage's attempt counter, which ends in the other slot and then the named give-up state; it never carries its own set-up code | B4.00.03 | 0 · 0 · 0 · 0 | set-up code back in the kernel, or a boot loop | WORKING |
| R.B50116-4 | Older minor: the kernel switches off the features whose operations are absent (for example, no panel sequence runner → the screen stays on instead of sleeping) and reports it; newer minor: accepted (additive) | B5.00.06 | 0 · 0 · 0 · 0 | a feature that calls an absent operation | WORKING |
| R.B50116-5 | Operation ids are never reused or renumbered; the builder compares the entry table with the previous release's and fails on a removed or moved id within a major version | F.B50116-1 | 0 · 0 · 0 · 0 | an old kernel calling the wrong operation | WORKING |
| R.B50116-6 | Op 16 is resident and never CRC-gated by itself (it runs right after the whole-block CRC) | Claim 3 | ≈ 60 B · 0 · 0 · 0 | — | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50116-1 | Kernel built for major 2, the own loader provides major 1 | the record's producer chose the image's door; if none fits → END_NO_DOOR | T.S1-10 |
| E.B50116-2 | Door region reads all zeros (never loaded, or gated) | magic 0 → no door → END_NO_DOOR | T.B5.180-E |
| E.B50116-3 | CRC mismatch at entry | END_NO_DOOR (counted); the next boot reloads the door from the slot | T.B5.180-E |
| E.B50116-4 | An operation present but unusable on this board (no Bluetooth module fitted) | `probe` bit 1 = 0; the kernel does not offer the feature | T.B5.180-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50116-1 | Skip the entry CRC when the start stage checked it < 50 ms earlier | ≈ 0.39 ms per boot | a trust step | — | WORKING (not recommended: the check is the point) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50116-1 | the door header or entry table | wild store, stale block | header CRC, record CRC | END_NO_DOOR → reload from the slot | R.B50116-1 |

## 8. Protection and security
Discovery proves integrity against accidents (CRC + build id), not against a party that can rewrite both the slot and the record. It
binds the kernel to a door version, not to a provider; an own loader's door is accepted on the same terms (the own-loader decision).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Version selection with two providers | T.S1-10 | image door chosen on a major mismatch | loop or wrong door | R.B50116-3 |
| Entry checks: zeroed region, wrong CRC, wrong major, older and newer minor, unusable operation | T.B5.180-E | END_NO_DOOR / features off / accepted as § 4–5 | another outcome | R.B50116-1..4 |
| Operation ids stable across builds | T.B5.181-H | build fails on a removed or moved id | passes | R.B50116-5 |
| CRC of a 5 KB block on the device | T.S1-09 | ≈ 0.28 ms at 200 MHz (≈ 0.39 ms at 144) | > 1 ms | audit period, entry cost |

## 10. Cross-links
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](../06-setup-door/06-versioning-and-discovery.md) — the version policy this operation reports.
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](../06-setup-door/01-door-overview.md) — the header and calling convention.
- [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../05-handover-record/02-checks-and-read-back.md) — the record checks that come first.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — END_NO_DOOR and the named end state.
- C1.01.38 Door client: the kernel's only way to the set-up door — the kernel's side of discovery and every door call.

## 11. Sources
### Public sources
SPEC:UEFI-2.8 · SPEC:RISCV-SBI · SPEC:PSCI-DEN0022 · MUNIX@8e4d7b4 · REC:T22 · REC:T35
