# B5.00.05 Limiting the door's callers to the kernel without an MPU: what works and what cannot

> B5.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: with no MPU and no privilege check on any SoC block, what can keep the door's callers to the kernel, and what can nothing do?
Answer: four software measures, in order of strength: (1) **apps cannot form the door's address**: checked native apps are confined by the
app checker and VM apps have no native calls, and unchecked native code from storage is refused; this is the only real barrier; (2)
**the builder fails any image in which a non-kernel object references the door table** (a link-time scan of relocations and literal
pools); (3) **every entry checks its arguments** against the board description and refuses with a negative code; (4) **integrity and
ownership are audited**: CRCs on the block and a read-back of every register the door owns, so a stray call or write is found, named and
repaired by reboot. What nothing can do: stop trusted image code (kernel, services, firmware) or a DMA master from reaching the running
copy or the registers directly. An SVC-based door would add ≈ 44 cycles per call and no protection. Status: WORKING; not built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50005-1 | Without an MPU, unprivileged thread mode restricts only the System Control Space and a few instructions (MSR/MRS of special registers, CPS); memory and peripheral space stay open | [V ARMV7M-ARM-DDI0403E B1.3.1, B3.5 absence] | ARMV7M-ARM-DDI0403E |
| F.B50005-2 | No per-block privilege or access check is documented for any RKNanoD block (unprivileged access faults only in the PPB), and DMA masters reach peripheral space; no block refused an unprivileged read on the device [M REC:T34] (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V absence; V; M REC:T34] | TRM-RKNANOD-V1.0 (no privilege or access check in any block chapter; ch8 DMA) · ARMV7M-ARM-DDI0403E B3.1.1 · CM3-TRM-r2p0-DDI0337 § 3.2.3 · REC:T34 |
| F.B50005-3 | The app checker (native apps from storage) refuses any program that can form an address or branch target outside its confinement; VM apps reach hardware only through the kernel's system calls | [D design; checker proven on its instruction table] | C5.00.01 |
| F.B50005-4 | Exception entry plus exit on Cortex-M3 ≈ 12 + 10-12 cycles with zero wait states | [V CM3-TRM-r2p0-DDI0337 § 5.5 pre-emption, § 5.8 exit] | CM3-TRM-r2p0-DDI0337 |
| F.B50005-5 | Code inside an exception handler at or above the SVC priority cannot itself take an SVC (it would escalate to HardFault) | [V ARMV7M-ARM-DDI0403E B1.5.4] | ARMV7M-ARM-DDI0403E |

## 3. Derivation
**Claim 1: only the app barrier is a barrier.** Trusted image code runs privileged and can branch anywhere (F.B50005-1); DMA masters write
anywhere (F.B50005-2). The one party that *cannot* reach the door is code the checker has confined or the VM interprets (F.B50005-3),
and unchecked native code is never run. So the door's caller limit equals the app boundary, no more [D].

**Claim 2: inside the trusted image, the limit is a build check, not a run-time one.** Every trusted object is built by the builder; a
link-time scan that lists every relocation and literal-pool word resolving into the door table, and fails the build unless the
referencing object is on the kernel list, makes "only the kernel calls the door" a property of every shipped image. It costs nothing at
run time and is as strong as the builder's inputs (the same model as the scan that keeps peripheral base addresses out of non-driver
objects). A service that needs set-up asks the kernel (through the needs interface or a driver contract) [D].

**Claim 3: argument checks contain bugs, not parties.** Each entry validates its arguments against constant tables in the block (allowed
operating points, the pin-owner table, id ranges, the board's chip list) and refuses with NOT_SUPPORTED, INVALID or DENIED, as PSCI and
SBI do. This contains a kernel bug (a wrong argument) to "refused" instead of "misconfigured"; it cannot stop code that jumps past the
checks [D].

**Claim 4: an SVC door buys no protection and costs a lot.** Kernel and door both run privileged (Claim 1), so an SVC changes no privilege.
It adds exception entry/exit (≈ 24 cycles, F.B50005-4) and dispatch (≈ 20), and the door could then not be called from handler code at or
above the SVC priority (F.B50005-5). Direct calls through the table are ≈ 8-10 cycles plus the checks [D].

**Claim 5: detection closes the rest.** The idle audit compares the door block's CRC and every door-owned register with what the door
last set (B5.00.03). A stray call shows as a register that changed without a recorded door call; a stray write to the block shows as a CRC
mismatch. Both lead to a report and repair by reboot. Detection is after the fact and is called detection [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50005-1 | Apps never reach the door: checked native code cannot form its address; VM apps have no native calls; unchecked native code is refused | Claim 1 | 0 here (checker and VM costs are C5's) | the one real barrier gone | SETTLED (card apps run only checked or in the VM) |
| R.B50005-2 | The builder fails an image in which any non-kernel object references the door table symbol or its address range | Claim 2 | 0 run time · builder scan | hidden callers | WORKING |
| R.B50005-3 | One entry table at a fixed address; operation ids never reused; every entry validates its arguments and refuses with a negative code | Claim 3 | ≈ 10-30 B and 5-30 cycles per entry | misconfiguration instead of refusal | WORKING |
| R.B50005-4 | Direct calls from thread mode; no SVC door; interrupt handlers never call the door | Claim 4 | 0 | ≈ 44 cycles per call for nothing; handler-mode deadlocks | WORKING |
| R.B50005-5 | The door is not re-entrant: a busy flag returns BUSY | a second caller during a sequence | 1 B state in the caller's lock (the block is constant) | torn register sequences | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50005-1 | A firmware service (namix) links a call to the door | build fails, naming the object | T.B5.006-H |
| E.B50005-2 | A kernel bug passes a pin id owned by another driver to DOOR-10 | DENIED, logged | T.B5.007-E |
| E.B50005-3 | A trusted-image bug writes a door-owned register directly | the audit names the register and the mismatch; policy: reboot | T.B5.008-E |

## 6. Optimisations
None: the measures cost nothing at run time except the argument checks (B5.00.08).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50005-1 | a door-owned register | a direct write by trusted code | read-back audit | rewrite from derived state or reboot | builder scan for register addresses outside the door |

## 8. Protection and security
This page states the limit honestly: against trusted-image bugs the door gives detection; against apps it relies on the checker and
the VM; against DMA it relies on the kernel's DMA window checks (C1.01.06), which are not built yet (**MUNIX, not fixed**). Attacker classes and boundaries: C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Builder refuses a non-kernel reference to the door | T.B5.006-H | build fails | passes | R.B50005-2 |
| Wrong owner refused | T.B5.007-E | DENIED | performed | R.B50005-3 |
| Direct write found by the audit | T.B5.008-E | mismatch reported within one audit period | unnoticed | Claim 5 |

## 10. Cross-links
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](01-door-overview.md) — structure, not isolation.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](03-register-ownership-table.md) — the registers the audit compares.
- C5.00.01 What the silicon enforces — no MPU, no bus privilege.
- C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none — the real boundaries of the device.
- C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked — the DMA window checks that keep masters off the door.

## 11. Sources
### Public sources
ARMV7M-ARM-DDI0403E (B1.3.1, B1.5.4, B3.5); CM3-TRM-r2p0-DDI0337 § 5.5, § 5.8; ARMV7M-ARM-DDI0403E B3.1.1; CM3-TRM-r2p0-DDI0337 § 3.2.3; REC:T34 (device record T34 "T34: what can an app reach without privilege?", run 2026-12-31; munix docs/t34.md @21eced8, public).
