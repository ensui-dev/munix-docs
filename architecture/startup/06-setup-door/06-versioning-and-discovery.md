# B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal

> B5.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: how does the kernel find the door, know what it can do, and what happens when the door is missing, older or of another major
version, with one provider today and possibly two later?
Answer: the kernel finds the door **only through the hand-over record** (`door_addr`, `door_crc`), checks the block's header (magic "MXSU",
major equal to the one it requires, minor at least its minimum, size, CRC), and then asks for optional operations by **probe** (DOOR-16,
or the header's supported-operations bitmap). Operation ids are stable for ever; a **minor** bump only adds operations or optional
arguments; a **major** bump changes the calling contract. Missing door or wrong major: the kernel does not guess and does not carry a copy
of its own; it records END_NO_DOOR and resets, counted (B4.00.03). Older minor: the features whose operations are absent are switched off
and reported. Newer door than the kernel: fine. With two providers, the producer of the record chooses (B4.00.04). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50006-1 | Arm's PSCI defines PSCI_VERSION and PSCI_FEATURES so an OS can discover which functions exist before calling them; unknown function ids return NOT_SUPPORTED | [S SPEC:PSCI DEN0022] | SPEC:PSCI-DEN0022 |
| F.B50006-2 | The RISC-V SBI Base extension offers get_spec_version, get_impl_id and probe_extension; extensions are probed before use | [S SPEC:RISCV-SBI Base] | SPEC:RISCV-SBI |
| F.B50006-3 | UEFI's runtime-services table carries a header {Signature, Revision, HeaderSize, CRC32}; since UEFI 2.8 a properties table says which runtime services stay supported | [S SPEC:UEFI-2.8 § 4.2, § 4.6] | SPEC:UEFI-2.8 |

## 3. Derivation
**Claim 1: discovery only through the record makes the kernel provider-blind.** The record is written by whichever producer performed the
first set-up; it names where the door is and what its CRC was at hand-over. The kernel therefore needs no address constant for the door,
no knowledge of whether the image stage or an own loader installed it, and no second discovery path that could disagree [D].

**Claim 2: ids stable, minor additive, major breaking.** An operation id, once given, keeps its meaning for ever and is never reused, so a
kernel built against minor n keeps working on minor n + k (the same ids mean the same). A minor bump adds ids or optional trailing
arguments that default to the old behaviour. A major bump is the only way to change an existing contract, and it is refused by any kernel
built for another major [D; the rule of F.B50006-1/2].

**Claim 3: the kernel must not fall back to its own set-up code.** If the door is missing or of another major, the kernel cannot change
clocks, start core B, reset storage or wake the panel. Carrying a spare copy in the kernel would put set-up back into it (against the
layer boundary) and create a second implementation to keep equal. So the outcome is END_NO_DOOR and a counted reset (B4.00.03), which
gives the start-up, or the other slot, the chance to provide a fitting door [D].

**Claim 4: an older minor degrades features, not safety.** Every operation the kernel needs to *run safely* (DOOR-1, 2, 5, 15, 16) is in
minor 0 of major 1 and so always present; optional ones (e.g. a panel re-init sequence, DOOR-8) may be absent from an older door. The
kernel probes them at entry, switches the dependent features off (example: without the panel sequence, the screen stays on instead of sleeping) and reports it [D].

### 3.1 The header and the probe
```
magic "MXSU" · u16 major · u16 minor · u16 header_size · u16 count · u32 code_size · u32 crc32 · u64 build_id or provider id
u32 supported[2]  (bit n = operation id n present)   · u32 entry[count]
```
DOOR-16 answers `version` → (major, minor, provider), `info(id)` → the operation's declared stack bound and worst-case time, and
`probe(id)` → present / absent. Probing all optional operations at entry costs < 1 µs.

### 3.2 Minimum set of major 1, minor 0
DOOR-1 clk_regime, DOOR-2 clk_core_div, DOOR-5 mshc_host, DOOR-15 reset_prepare, DOOR-16 info/version/probe. All others are optional in
the sense of Claim 4; a product build's kernel declares which optional operations it requires (e.g. a player requires DOOR-4 and DOOR-13,
and every product that reads the battery or the key ladder requires DOOR-17, the SAR-ADC operation),
and the producer refuses a door lacking them with END_NO_DOOR (B4.00.04).

### 3.3 Result codes (this page is their one home)
| Code | Value | Meaning | Caller's reaction |
|---|---|---|---|
| OK / value | ≥ 0 | done; the value is operation-specific (e.g. measured ticks, achieved clock) | — |
| NOT_SUPPORTED | −1 | the operation id is absent or an optional argument is unknown | switch the feature off (Claim 4) |
| INVALID | −2 | an argument is outside the board description; r1 may carry the best offer (B5.00.02) | re-decide with the offer |
| DENIED | −3 | the caller does not own the resource (e.g. a pin owned by another driver) | a kernel bug: log |
| BUSY | −4 | another door call is running (not re-entrant) | retry from thread context |
| TIMEOUT | −5 | a bounded wait expired; r1 carries a detail (e.g. ENOLOCK for a PLL that did not lock, PD_STUCK) | the operation's own fallback (B5.01.nn) |
| CORRUPT | −6 | the operation's CRC failed, **or** a step's read-back did not match (including a missing non-zero proof: an unpowered or unclocked block reads 0); r1 names the register | no retry: refuse set-up of that block; report; planned reboot by policy (B5.00.04) |
| STEP | −7 | call again after the wait in r1 (µs) | the kernel waits (timer) and calls the next step |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50006-1 | The kernel finds the door only through the hand-over record | Claim 1 | 8 B of record | the kernel tied to one provider | WORKING |
| R.B50006-2 | Operation ids are stable and never reused; minor bumps are additive; major bumps change contracts | Claim 2 | 0 | silent ABI breaks | WORKING |
| R.B50006-3 | Missing door or wrong major → END_NO_DOOR + counted reset; no kernel-side fallback | Claim 3 | 0 | set-up code back in the kernel | WORKING |
| R.B50006-4 | Optional operations are probed at entry; absent ones switch their features off and are reported | Claim 4 | < 1 µs · ~40 B | a call into a missing operation | WORKING |
| R.B50006-5 | The minimum set of § 3.2 is present in every door of major 1 | Claim 4 | 0 | a kernel that cannot run safely on an accepted door | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50006-1 | Kernel built for major 2; own loader provides major 1 | the producer selects the image's door; if none fits → END_NO_DOOR (B4.00.04) | T.S1-10 |
| E.B50006-2 | Door of minor 3, kernel built for minor 5 requiring an operation added in minor 4 | producer refuses (END_NO_DOOR) if required; if optional, feature off | T.S1-10 |
| E.B50006-3 | Door newer than the kernel (minor 7, kernel minor 5) | accepted; unknown operations never called | T.S1-10 |

## 6. Optimisations
None: discovery runs once per boot in < 1 µs.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50006-1 | the supported bitmap or the entry table | wild store | header CRC | END_NO_DOOR at entry; CORRUPT + reboot at run time | B5.00.04 |

## 8. Protection and security
None: versioning is a correctness mechanism; the header CRC detects accidents only.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Version selection with two providers, older/newer minors (emulator) | T.S1-10 | compatible door chosen; optional features off when absent | loop or a call into a missing operation | R.B50006-3/4 |

## 10. Cross-links
- [B4.00.04 Who writes the hand-over record, when, and how two producers choose a version](../05-handover-record/04-producers-and-versions.md) — the producer chooses between two doors.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — END_NO_DOOR, counted, and STOPPED_SILENT.
- [B5.01.16 Info, version and probe: discovery at kernel entry (door operation 16)](../07-door-operations/16-info-version-probe.md) — the discovery operation.
- [B5.00.07 Precedents for a set-up interface, taken apart: PSCI, SCMI, SBI, UEFI runtime services, ROM API tables](07-precedents-taken-apart.md) — where the header and probe shapes come from and what was not taken.
- C1.01.38 Door client: the kernel's only way to the set-up door — the kernel's entry checks and refused-call behaviour.

## 11. Sources
### Public sources
SPEC:PSCI-DEN0022; SPEC:RISCV-SBI (Base extension); SPEC:UEFI-2.8 (EFI_TABLE_HEADER, EFI_RT_PROPERTIES_TABLE). Public specifications not held locally: marked [S] until a copy is stored (R3.00.15).
