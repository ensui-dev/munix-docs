# B5.01.11 RAM macro clock gate (door operation 11)

> B5.01.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary

Question: when the kernel's memory manager gives a whole SYSRAM macro back (nothing lives in it any more), which code stops its clock, and
what stops that code from gating memory still in use? Answer: door operation 11, `ram_gate(gate, on)`, writes one masked CRU store to a
SYSRAM bank gate, after checking that the gate is in the builder's gateable set (never the bank holding the vector table, kernel code, the
door block, the emergency stack or a DMA ring; never PMU-SRAM, which holds the breadcrumb and the start-up's attempt pair). The decision that a macro is free is the
kernel's; the door cannot see allocations. A load from a gated bank does not fault, so the memory manager's
claim is the real guard and the door's check only catches a wrong id. What a wrong gate does is itself disputed: the latest device
runs see stores to a gated block lost and reads returning 0 (silent corruption), an older run saw a stall until the watchdog; either
way nothing faults. Which of the eight SYSRAM0 gates covers which of its ten 32 KiB
macros, and whether contents survive gating, are still unmeasured. HIGHRAM bank gates belong to door operation 4 (PD_HIGH). The energy gain
is small (µW class) and unmeasured. Resident. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50111-1 | SYSRAM0 0x0300_0000, 320 KiB in 10 macros with 8 clock gates (CLKGATE7 bits 0-7); SYSRAM1 0x0305_0000, 256 KiB; PMU-SRAM 0x0309_0000, 64 KiB (PD_PMU); HIGHRAM0/1 gates are PD_HIGH's | [V] | TRM-RKNANOD-V1.0 table 12-1, ch3.7 CLKGATE7 |
| F.B50111-2 | Which SYSRAM0 gate covers which macro is not stated (8 gates for 10 macros) | [U] | T.B5.157-W |
| F.B50111-3 | One run saw an access to PD_HIGH with its bus clock gated never complete (watchdog reset); later runs see accesses to unpowered core-B memory (PD_HIGH off, clock on or off) complete with reads of 0 and lost stores (7 of 7), and a store to a gated APB block lost; a powered bank with its clock gated (a gated SYSRAM macro is exactly that) was not in those runs, so both readings stand (C-71) | [M] | REC:M3; REC:T35; REC:T22 |
| F.B50111-4 | HIGHRAM contents were kept after 1 ms with clocks gated; SYSRAM contents under gating are untested | [M] [U] | REC:M3; T.B5.157-W |
| F.B50111-5 | The live vector table after boot is at 0x0300_4000 (start of section 0 data, in SYSRAM0); kernel code starts at 0x0305_0000 (SYSRAM1) | [V] | MUNIX@8e4d7b4 |
| F.B50111-6 | PMU-SRAM holds the reset evidence (two breadcrumb copies and the start-up's attempt pair); the hand-over record lives for one jump in the start stage's RAM, which is run-once RAM the memory manager may later give back; the door block is planned as a fixed SYSRAM block | [D] | B4.00.01 Claims 1, 4 |
| F.B50111-7 | Energy of gating unused macros: small, µW class, not measured | [D] [U] | T.B5.158-M |

## 3. Derivation
**Claim 1: gating is set-up with a guard the door cannot complete.** The gate decides whether a bank is clocked, once per give-back; it is
rare and tiny (one store). Whether the bank is free is allocation state that only the memory manager knows. So the door checks what is
static (the gate is in the builder's gateable set) and the kernel checks what is dynamic (no live allocation, no DMA descriptor or ring in
the bank, no stack) before it calls [D].

**Claim 2: the failure of a wrong gate is silent, not a fault.** From F.B50111-3 a load from a gated bank returns 0 and a store is lost
(latest runs), or the bus stalls until the watchdog (older run); neither raises a fault. Silent zeros are the worse case: code and data
in the bank are corrupted with no trace. So a wrong gate costs corrupted data or a reset with little evidence; the memory manager writes a step marker to PMU-SRAM before gating, and the
builder keeps everything the kernel needs at all times out of the gateable set [D].

**Claim 3: the gain does not justify risk yet.** The clock power of an idle SRAM macro is small; until the gate map and the gain are
measured, the kernel gates only macros the build leaves unused from boot (a static gain) and treats run-time gating as an option [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50111-1 | `ram_gate(gate, on)`: gate in the builder's gateable set → else DENIED; one masked CLKGATE7 store; DSB; return | Claim 1 | set ≈ 4 B · ≈ 40 B [D] · ≈ 0.2 µs · µW-class gain [U] | a hung bus on the next access | WORKING |
| R.B50111-2 | The gateable set never contains the bank of the vector table, kernel code, the door block, the emergency stack, the frame store while the display runs, or any DMA ring; PMU-SRAM gates are never written | Claim 2; F.B50111-5, -6 | 0 · 0 · 0 · 0 | a stall on the next exception or DMA burst | WORKING |
| R.B50111-3 | The memory manager decides, writes a step marker to PMU-SRAM, then calls; it ungates (on) before any allocation in that bank | Claim 2 | 0 · 0 · 1 store · 0 | a hang without evidence | WORKING |
| R.B50111-4 | Until the gate map is measured, only macros unused by the build from boot are gated (by the start stage, with the same entry) | Claim 3; F.B50111-2 | 0 · 0 · 0 · 0 | gating a macro that shares a gate with a live one | WORKING |
| R.B50111-5 | Resident, no per-operation CRC | the door's CRC rule | ≈ 50 B · 0 · 0 · 0 | — | WORKING |
| R.B50111-6 | The gate state is proven by reading CLKGATE7 back; after ungating, the memory manager proves the macro with a non-zero write/read pattern before its first use (a gated macro reads 0 and loses stores) | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 1 APB + 2 RAM accesses · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50111-1 | One gate covers two macros, one still used | refused by the gateable set (the builder marks a gate gateable only if all its macros are free) | T.B5.157-W |
| E.B50111-2 | A lent buffer (core B, USB) sits in the macro | the memory manager's ledger refuses the give-back | C4.02.12 |
| E.B50111-3 | Contents lost under gating | the memory manager treats a re-ungated macro as uninitialised (zero before use) | T.B5.157-W |
| E.B50111-4 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.157-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50111-1 | Gate macros the build never uses, once at start | static µW-class gain [U] | table only | B3.02.03 | PENDING T.B5.158-M |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50111-1 | data in the macro, or core A's progress | access to a gated macro: reads 0, stores lost (REC:T35), or a stall (REC:M3) | the memory manager's non-zero pattern check; watchdog + step marker if it stalls | ungate, zero, rebuild; reset if stalled | R.B50111-2, -3, -6 |
| C.B50111-2 | data in a re-ungated macro | contents not kept under gating [U] | — | zero before use | E.B50111-3 |

## 8. Protection and security
Any code can gate a macro (no MPU): a denial of service by stall. The watchdog is the last line; the audit compares CLKGATE7 with the
memory manager's view. No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Gate map of SYSRAM0 and survival of contents: gate one gate at a time with the watchdog armed and a step marker in PMU-SRAM, read one word per macro (non-zero pattern), read back after ungating | T.B5.157-W | each gate turns a known macro set to reads of 0 (or stalls it); contents kept after ungating | other mapping; contents lost | R.B50111-4, E.B50111-3 |
| Battery current with the build's unused macros gated vs ungated, screen off, idle | T.B5.158-M | a difference below the meter's resolution to a few tens of µA | ≥ 0.1 mA | O.B50111-1 |

## 10. Cross-links
- [A2.03.03 Sub-block (32 KiB) clock gating](../../chip/03-sram-and-boot-rom/03-sub-block-gating.md) — the SRAM gate facts.
- [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — why a wrong gate stalls.
- C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated — the kernel's decision to give a macro back.
- [B3.02.03 First set-up of the RAM: what is zeroed, what survives, what is gated](../04-first-set-up/03-ram.md) — zeroing and gating from the build map.
- [B5.01.04 Core-B start, stop and hold (door operation 4)](04-coreb-start-stop-hold.md) — HIGHRAM bank gates.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · REC:M3 · REC:T22 · REC:T35
