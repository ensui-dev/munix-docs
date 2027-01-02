# B4.00.04 Who writes the hand-over record, when, and how two producers choose a version

> B4.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: who produces the record (today, with an own loader later, in test images), in which order are its fields filled, and when two
producers and two door versions exist, which is chosen?
Answer: exactly one producer per boot writes the record: the **image stage** now (the interim place), an **own loader** later if the project decides to write the loader area (none is authorised; open decision), or the **start code linked into a test image** (producer 3). The producer captures
entry evidence in its first instructions, fills the rest in its own zeroed RAM as its set-up proceeds, computes the CRC last, executes DSB,
puts the record's address in r0, then sets VTOR and jumps; the kernel copies the record before it reuses that RAM. When an own loader and an image stage both exist, the one that runs first decides: it uses its own door if
that door's major equals the kernel's required major and its minor is at least the kernel's minimum; otherwise it hands over to the image
stage, which uses the image's door. The kernel never knows where the door came from; the record names it. Status: WORKING; not built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B40004-1 | Today the stock loader copies the image's first three stage sections (MUNIX's first stage) and jumps to them; the first stage loads the kernel and jumps; no record is written | [V AP30-LOADER-STUDY § main flow; V MUNIX@8e4d7b4 soc/rknanod/first/first.c] | MUNIX@8e4d7b4 |
| F.B40004-2 | An own loader in IDB copy 0 is a plan, not authorised: it needs a loader-area write, which waits for the project's decision after the restore tool exists (open decision) | [D plan] | — |
| F.B40004-3 | Test images start from their own linked start code (no first stage in front) | [V MUNIX@8e4d7b4 products/stopwatch/image.toml] | MUNIX@8e4d7b4 |
| F.B40004-4 | The reset-state evidence (REG3 marker, force_jtag, PMU_PWRDN_ST, PMU_INT_ST) is changed by the start-up itself within its first steps | [D from B3.01.02] | — |

## 3. Derivation
**Claim 1: one producer per boot, and it writes last.** Two writers of one record in one boot could interleave (no atomic multi-word
store, no lock across a jump). The producer is whoever performed the first set-up in this boot; everything before it (ROM, stock loader)
writes nothing of ours. The producer fills fields in RAM as facts become known (entry evidence first, clocks after DOOR-1, card after
identification, t₀ at the panel edge, masters after the stop, door after its check) in a buffer of its own bss (zeroed by its start
code at this entry), computes the CRC over 0x00-0x7B, executes DSB so the stores complete before the jump, loads the buffer's address into
r0, then sets VTOR to the kernel's table and branches to its entry; the kernel keeps r0 and copies the record first (B4.00.01 Claims 1-2).
The buffer is word-aligned and lies wholly inside the producer window the kernel's build declares for this producer; an address outside
it is read by the kernel as "no record", never as an error (B4.00.01 Claim 2). The record needs to survive the jump only, so it takes no
PMU-SRAM [D].

**Claim 2: the generation ties the record to this boot.** The producer increments the generation in its attempt pair before any branch
that can fail (B4.00.03 step 3, B6.00.04) and copies it into `generation`; the kernel compares the two (B4.00.02 step 2). The kernel never
looks at a fixed place, so an earlier boot's record is not even found; a producer bug that points at an old copy carries an older
generation and is refused [D].

**Claim 3: version selection belongs to the producer, not the kernel.** The kernel can only accept or refuse what it is handed; it
cannot fetch another door (it holds no storage path to the IDB and must not carry set-up code). So the choice must be made before the
jump by the one party that can still act: an own loader that finds its door unfit for the kernel it is about to start continues into
the image stage (as the stock path does today), which installs the image's door into the same fixed block. Rule: own-loader door if
`major == kernel.required_major && minor >= kernel.required_minor`; else the image's door; if neither fits, the producer records
END_NO_DOOR itself and the counted path of B4.00.03 runs [D].

**Claim 4: the kernel's required versions must be readable before the kernel runs.** The producer reads them from the slot manifest
(the build id and the required door major/minor are fields of the image header the start stage already verifies), not from the
kernel's code [D].

**Claim 5: a test image uses the same start code.** The test image links the same start-up source as producer 3, so a kernel built for
tests checks records exactly as in a product; there is no second checking path to keep in step [D].

### Producers, one line each
| Producer | When | Writes | Door it provides | Record `producer` |
|---|---|---|---|---|
| Image stage (interim) | every boot, after the stock loader (planned; no record is written today) | all fields | the image's door, loaded from the slot into the fixed block | 1 |
| Own loader (plan, the project's decision) | every boot after an IDB write, instead of the image stage | all fields | its own IDB-stored door if it fits, else hands over to the image stage | 2 |
| Test-image start code | test images | all fields | the image's door | 3 |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B40004-1 | One producer per boot; fields filled in the producer's own zeroed RAM; CRC last; DSB; r0 = the record's address; VTOR; jump | Claim 1 | 128 B transient (producer bss) · ~150 B · ≈ 2 k cycles | torn or interleaved record; a record the kernel cannot find | WORKING |
| R.B40004-2 | `generation` = the attempt pair's generation after this boot's increment | Claim 2 | 4 B · ~8 B | stale records accepted | WORKING |
| R.B40004-3 | The producer selects the door by the kernel's required major/minor read from the slot manifest; if none fits it records END_NO_DOOR itself | Claims 3, 4 | ~40 B | the kernel started on a door it must refuse, one boot wasted per failure | WORKING |
| R.B40004-4 | Test images link the same start code and write producer 3 | Claim 5 | 0 | a second, untested check path | WORKING |
| R.B40004-5 | The image-stage code is written so it can move into an own loader unchanged (no dependence on the stock loader beyond POWERHOLD, the sections and the marker) | portability to the own-loader place | 0 | a rewrite when the own loader comes | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B40004-1 | Own loader's door is major 1, the kernel needs major 2 | the own loader continues to the image stage; the image's door is used; `producer` = 1, DOOR_FROM_LOADER clear | T.S1-10 |
| E.B40004-2 | Own loader with an older record minor than the kernel knows | missing fields default; optional behaviour off (B5.00.06) | T.S1-10 |
| E.B40004-3 | The producer crashes after writing half the fields | the CRC is written last, so the record is invalid → END_NO_RECORD, counted | T.S1-05 |
| E.B40004-4 | A test image built against an older record major | refused by its own kernel at once (same code) | T.B4.001-E |
| E.B40004-5 | An own loader's RAM is not a producer window declared by the kernel's build | "no record" (END_NO_RECORD, B4.00.02 step 0), not an error; the own loader must then hand over through the image stage | T.S1-10 |

## 6. Optimisations
None: writing the record costs ≈ 2 k cycles once per boot.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B40004-1 | the record during the jump | a master left running writes the producer's RAM before the kernel's copy | CRC (B4.00.02 step 1) | counted reset | masters stopped before the record is written (B3.02.05) |

## 8. Protection and security
An own loader keeps the stored original of its door outside the image (an update would need a loader-area write to change it); that
changes who can replace the door through the file layer, not what can reach the running copy (no MPU, B5.00.05).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Version selection with two providers in the emulator | T.S1-10 | the compatible door chosen, else END_NO_DOOR counted | loop or wrong door | R.B40004-3 |
| Test image writes a valid record | T.B4.001-E | accepted | refused | R.B40004-4 |
| Whether an own loader is built at all | — (the project's decision, open decision) | — | — | producer 2 |

## 10. Cross-links
- [B4.00.01 The hand-over record: layout, and why each field crosses](01-record-layout.md) — the fields each producer writes.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](03-failure-policy-and-end-state.md) — the counted path when no door fits.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](../06-setup-door/06-versioning-and-discovery.md) — the door's major/minor and probe rules.
- [B2.00.07 An own loader: the plan](../02-loader/07-own-loader-plan.md) — the plan for producer 2 and its brick case; no loader-area write is authorised.
- [B3.01.01 The start stage: role and border](../03-start-stage/01-role-and-border.md) — the image stage as the interim place.

## 11. Sources
### Public sources
MUNIX@8e4d7b4; AP30-LOADER-STUDY.
