# B3.02.09 Core B at hand-over: held, PD_HIGH off, nothing loaded until the kernel asks DOOR-4

> B3.02.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: in what state does the start-up leave core B, and who starts it later?
Answer: core B is held in reset by the CRU's reset value after power-on, with PD_HIGH powered. Neither the ROM's normal path nor the stock
loader touches it, but both MaskROM-entry paths release it with every clock on, and after a SYSRESETREQ it may still run. The kernel and
its early services have no use for core B; what they need is certainty that it is **not** running and that its bus master (DMAC2) and the
accelerator are reset. So the start-up leaves core B **held**, the PD_HIGH blocks reset and PD_HIGH off (B3.02.02), loads nothing into
HIGHRAM, and records it. Starting, stopping and restarting core B is one door operation (DOOR-4, the analogue of PSCI CPU_ON and SBI HSM
hart_start) called when the kernel decides; the READY wait stays with the kernel. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30209-1 | `cal_core` (CRU_SOFTRST3 bit 2) resets to 1: core B is held after power-on | [V TRM-RKNANOD-V1.0 ch3.7] | TRM-RKNANOD-V1.0 |
| F.B30209-2 | Core B fetches its vector table from HIGHRAM0 aliased at address 0; MUNIX places its dispatcher code at 0x01000000 (8 KiB slot) and its control block at 0x01020000 (4 KiB) | [V TRM-RKNANOD-V1.0 fig 2-1; V MUNIX@8e4d7b4 coreb/include/munix/coreb_proto.h] | TRM-RKNANOD-V1.0 |
| F.B30209-3 | Start order today: resets held → PD_HIGH on (polled) → clocks incl. hclk_cal_core → infrastructure resets released → divider and response bits → mailbox reset, status cleared → dispatcher copied and verified → control block → accelerators → `cal_core` released → READY awaited (500 ms) | [V MUNIX@8e4d7b4 soc/rknanod/coreb/coreb.c:123-288, services/player/player.c:216-247] | MUNIX@8e4d7b4 |
| F.B30209-4 | An earlier record: with hclk_cal_core gated, core-A stores into HIGHRAM never completed and the watchdog reset the player; newer records show core-B memory and the mailbox with PD_HIGH off (also with the clock off) read 0 and drop stores without hanging. The newer records did not test PD_HIGH on with the clock gated, so they do not refute the earlier hang; both readings stand. (C-71) | [M REC:M3 run 2; M REC:T35 7/7] | AP30-RECOVERY-RECORDS |
| F.B30209-5 | A restart that did not reset the mailbox, DMAC2 and the accelerator left stale state and hung the second run (observed on the sister device with the same SoC) | [S Echo Mini study] | ECHO-MINI-STUDY |
| F.B30209-6 | Core B owns nothing global (no CRU, GRF, PMU, GPIO, watchdog, DMAC1); core A powers, clocks and resets PD_HIGH | [D] | — |
| F.B30209-7 | Both MaskROM-entry paths release core B's reset with every clock on; with PD_HIGH powered core B runs whatever HIGHRAM holds | [V AP30-LOADER-STUDY § MaskROM hand-over] | AP30-LOADER-STUDY |
| F.B30209-8 | PD_HIGH switches up in ≈ 5 µs; core B reports READY ≈ 36 µs after the load | [M REC:M3] | AP30-RECOVERY-RECORDS |
| F.B30209-9 | The dispatcher image (≈ 5.8 KB) is kept in the resident image as the copy source; the load verifies the copy word by word | [M nm; V MUNIX@8e4d7b4 soc/rknanod/coreb/coreb.c] | MUNIX@8e4d7b4 |
| F.B30209-10 | SYSRESETREQ does not stop core B: it ran on until the next start, 417 ms later | [M REC:T39] | REC:T39 |

## 3. Derivation
**Claim 1: core B needs a defined state at hand-over, not a start.** The kernel's start has no use for core B (audio starts on first use,
seconds later); what it needs is certainty that core B is not running (F.B30209-10) and that DMAC2 and the accelerator are reset (masters,
B3.02.05). Holding `cal_core` and powering PD_HIGH down gives that for the cost of DOOR-4's stop path, already present [D].

**Claim 2: start and restart are the same operation, and belong behind the door as one call.** The order (F.B30209-3) has traps that hang
the bus or silently drop the dispatcher's copy (F.B30209-4) or the second run (F.B30209-5) if split between owners; a restart after a core-B fault repeats it exactly. So one call
`coreb_start(image, size, clock floor, control block)` returns the achieved clock, and `coreb_stop` / `coreb_hold` end it; the READY
wait is the caller's (asynchronous, as PSCI CPU_ON and SBI HSM), so the door never waits on core B [D].

**Claim 3: the stored original of the dispatcher already exists.** Its source copy sits in the resident image (F.B30209-9) and the load
verifies the copy; a restart reloads from it with no storage access [D].

**Claim 4: the start-up need not start core B early.** An own loader could start core B during boot, but nothing needs it before
the first playback, and a running core B during the kernel's start would be a live master beside RAM the kernel is still taking over. So even with
an own loader, core B stays held at hand-over [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30209-1 | The start-up leaves `cal_core` asserted, the PD_HIGH blocks reset and PD_HIGH off; records `masters` b5 and `ram_zeroed` b30 | Claim 1 | 0 new code (DOOR-4's stop) · ≈ 3 µs | an unknown core B during the kernel's start | WORKING |
| R.B30209-2 | Start, stop and restart only through DOOR-4; READY awaited by the kernel | Claim 2 | ≈ 1.06 KB moved into the door | bus hang, stale mailbox | WORKING |
| R.B30209-3 | No job calls the door or writes a global register; it asks the kernel. The line runs between roles, not cores: it holds on whichever core the CPU handler places a job | F.B30209-6 | 0 | hostile-file code reaching set-up (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced: jobs read untrusted data) |
| R.B30209-5 | "Held" is confirmed by reading `cal_core` = 1 and PWRDN_ST off = 1 (non-zero evidence), never by the absence of activity | F.B30209-4 | 2 APB reads | an unpowered core B reads as "quiet" whatever its state | WORKING |
| R.B30209-4 | Nothing is loaded into HIGHRAM by the start-up | Claim 4 | 0 | a live dispatcher beside the kernel's start | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30209-1 | SYSRESETREQ with core B running | the start-up holds it before any RAM work | T.S1-07: answered (REC:T39) |
| E.B30209-2 | A restart after a core-B fault | the same DOOR-4 path: mailbox, DMAC2 and accelerator reset | (C3.06.08's tests) |
| E.B30209-3 | After a MaskROM session core B ran stale HIGHRAM, then the player was reset | held and powered off at the next start-up | T.S1-07 |

## 6. Optimisations
None: holding core B costs only DOOR-4's stop path.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30209-1 | the dispatcher in HIGHRAM | a wild store, a fault | the copy verify at start; the READY timeout | restart from the resident copy | — |

## 8. Protection and security
Decoder modules fed by hostile files run as jobs (today on core B, which shares all memory; **app from storage: not reachable · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**); no job is a place for set-up code or a trusted caller, on either core (R.B30209-3).
Holding it at hand-over ends any activity a hostile file started in the previous run.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): does SYSRESETREQ stop core B? No | T.S1-07 | frozen | running (the result) | urgency of R.B30209-1: needed |

## 10. Cross-links
- [B5.01.04 Core-B start, stop and hold (door operation 4)](../07-door-operations/04-coreb-start-stop-hold.md) — the operation that starts core B when the kernel asks.
- [B3.02.02 First set-up of the power domains: PD_HIGH defined off, PD_LOGIC and PD_PMU untouched](02-power-domains.md) — PD_HIGH off at hand-over.
- C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) — the READY protocol the kernel keeps.
- C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help — when the kernel stops or restarts core B.
- [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) — the domain's timings.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3.7, fig 2-1); AP30-RECOVERY-RECORDS (REC:M3, REC:T39); ECHO-MINI-STUDY ([S]);
MUNIX@8e4d7b4.
