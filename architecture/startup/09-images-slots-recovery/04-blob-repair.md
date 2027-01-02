# B7.00.04 Blob repair from the other slot

> B7.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: when a blob (a font, an app, a module, a resource) fails its CRC at run time, what may MUNIX do?
Answer: read the same blob from the **other** slot if, and only if, both slots carry the same build id; report it; repair the damaged copy later
by the scrub's rules (C6.06.09): never while running from that slot's resources, and never toward an image of another build. Cost: one extra
read. The rule needs two slots of the same build, which only the copy-back update order gives in the steady state (B7.00.02, the update-order decision). Status:
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120404-1 | After every completed copy-back update both slots hold the same image (FW1 = FW2 = B, plus A's roll-back copy in FW2's tail) | [D design, C6.10.01] | — |
| F.120404-2 | Each blob has a CRC-32 in its store entry and a CRC-32 + SHA-256 in the manifest; build id = the first 8 bytes of SHA-256 over the entry list | [D design, C6.10.03] | — |
| F.120404-3 | Rot and read disturb can damage a blob after it was verified | [S C6.08.02; D] | — |
| F.120404-4 | A difference between the slots during an update is not damage | [D] | — |

## 3. Derivation
**Claim 1: same build id ⇒ identical blob bytes.** The build id is a hash of the entry list including each blob's size, CRC-32 and SHA-256
(F.120404-2); two manifests with the same build id name the same bytes for every blob, up to a SHA-256 collision [D]. So substituting the other
slot's copy changes nothing but the damage. With different build ids (during an update, after a failed one, or in the loader-native steady
state) the other copy is another version: substitution would mix builds, hence refused (F.120404-4).

**Claim 2: repair timing.** The running slot is never written while its resources are read from it. A blob in the running slot is repaired only
after the next boot from the other slot; a blob in the other slot may be repaired at once by the install service's copy steps (no trial: same
build) [D].

**Claim 3: the two copies are in different erase groups.** The slots are 30 MiB apart (B7.00.05), so one erase-group failure cannot damage both
copies of a blob [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120404-1 | A blob failing its CRC at run time is read from the other slot when the build ids match; else the load fails with a visible reason | Claim 1 | 0 · ≈ 40 B in the resource reader · one extra read on the failure path · 0 | a damaged blob used, or builds mixed | WORKING |
| R.120404-2 | Repair only toward the same build id; never write the running slot's resources while running from it | Claims 1, 2 | 0 | a running slot changed under its readers | WORKING |
| R.120404-3 | Every substitution and repair is reported (the system record and the firmware's About view) | F.120404-3 | ≈ 4 B counter | silent degradation | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120404-1 | rot in a blob loaded at run time (font, app, module) | load the other slot's copy if the build id matches | T.12.024-E |
| E.120404-2 | both copies bad | the load fails; that component degrades; reported | T.12.024-E |
| E.120404-3 | during an update (slots differ) | no substitution | T.12.024-E |

## 6. Optimisations
None: one extra read, on the failure path only.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120404-1 | a blob in one slot | rot, read disturb | CRC-32 at load; scrub | the other slot's copy; scrub repair | two copies in different erase groups (Claim 3) |

## 8. Protection and security
None: accidents only; a hostile writer edits both slots.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Emulator: corrupt one blob in the running slot, then in both, then during an update | T.12.024-E | the other copy loads and is reported; both bad → visible failure; during an update → no substitution | a silent wrong blob | R.120404-1/2 |

## 10. Cross-links
- C6.06.09 Scrub: reading both firmware slots before rot wins, under either update order — the repair rules.
- C6.10.03 The update envelope and the one manifest — the build id.
- [B7.00.02 Allowed slot pairs](02-allowed-pairs.md) — which update order keeps two same-build slots.
- [B7.00.03 Slot write order](03-slot-write-order.md) — how a repair writes.
- C6.04.02 One check per use: CRC-32/IEEE for records, SHA-256 only for identity, no MAC assumed — the per-blob check.

## 11. Sources
### Public sources
MUNIX@8e4d7b4 (services/res/res.c: per-blob CRC, no fallback); the tree's documents named above.
