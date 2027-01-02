# B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)

> B6.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: when the start stage cannot load or verify its main image, or the kernel refuses the hand-over, how does the start stage use the other
slot without ever looping, and where does it stop?
Answer: an **attempt counter** in the start stage's two-copy attempt pair, incremented **before any branch that can fail**. It counts entries
whose last run failed before the kernel took over (START_FAIL, HANDOVER incl. END_NO_DOOR) and, in an update trial, every unclean end before the
trial accepts itself; a run that reached the kernel's RUNNING state outside a trial resets it (later crashes are the loop breaker's, B6.00.03).
On a start-stage failure the start stage asks the loader for the other slot through REG3, but only if that slot holds a MUNIX image for this
board; after **K = 3** attempts it switches slot once (this is also a trial's roll-back), and after K more it takes the **give-up path**: audio
silenced, POWERHOLD dropped; on battery the player is off; with VBUS the board stays powered, so it shows a fixed recovery screen or stays dark
and idle until the cable goes, and **never enters loader mode by itself**. It clears 0x18EF (the repeat marker) at entry and records FW2_FAILED.
**Claim 7: at most 2K + 2 = 8 start-stage entries per power session.** Status: WORKING; today's start stage has three load tries and enters loader mode by itself
when VBUS is present (**MUNIX, not fixed**).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120305-1 | Today the start stage tries the load three times; then, with VBUS present, it drives POWERHOLD and reboots into loader USB mode (marker 0x18AF); without VBUS it drops POWERHOLD; a fault or an unexpected interrupt in the start stage takes the same path (**MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:40, :109-120, :135-148] | MUNIX@8e4d7b4 |
| F.120305-2 | Markers at image entry: 0x18DF = FW1 booted normally; 0x18CF = FW2 booted (a trial, or FW1 failed its slot try); **0x18EF = a FW2 try failed and FW1 was booted** (turns the next soft reset into loader USB mode); another value = left by a tool or a bug. The start stage reads FW2's store when m = 0x18CF, else FW1's | [V AP30-LOADER-STUDY § boot markers; V MUNIX@8e4d7b4 soc/rknanod/first/first.c:79-80] | AP30-LOADER-STUDY, MUNIX@8e4d7b4 |
| F.120305-3 | PMU-SRAM survives SYSRESETREQ and the watchdog reset, and is lost at power loss | [M REC:M2, REC:M5b] | AP30-RECOVERY-RECORDS |
| F.120305-4 | The watchdog reset's effect on REG3 is not measured | [U → T.12.005-W] | — |
| F.120305-5 | A boot to start-stage entry takes ≈ 0.28-0.42 s (0.42 s in one device run, 0.28-0.38 s the 51-run median of restarts); a start-stage failure is detected within ≈ 0.1 s after that | [M one device run, 51-run median; D] | AP30-EMU-TIMELINE-2026-12 |
| F.120305-6 | An update trial's acceptance window is ≈ 20 s | [D design, C6.10.01] | — |
| F.120305-7 | Before an intentional reset: no write in flight (DAT0 high, ≥ 100 ms of card clock after the last command), REG3 set to the next boot's intent as the last write; for a loader request the watchdog stopped by a pulse on its own soft reset just before it (the watchdog has no documented off switch; B3.02.11 steps 7-8) | [D; V A2.10.01 (no off switch); M REC:M13a (the pulse)] | — |
| F.120305-8 | A watchdog reset keeps GPIO2's levels (measured), so POWERHOLD stays high and a watchdog reset on battery is expected to reboot, not power the player off; the board-level result is T.12.008-W | [M REC:T40; U → T.12.008-W] | AP30-RECOVERY-RECORDS |
| F.B60004-1 | The supply enable is the OR of PLAYON, POWERHOLD and VBUS: with VBUS present, dropping POWERHOLD cannot switch the board off | [S RKNANOD-EVK-SCH22 p. 8; M REC:M5b] | RKNANOD-EVK-SCH22 |
| F.B60004-2 | Stock booted from FW2 reads all its resources from FW1; a MUNIX FW1 under a stock FW2 makes stock read MUNIX bytes as fonts, strings and overlays | [V AP30-STOCK-FW resource reads] | AP30-STOCK-FW |
| F.B60004-3 | Loader USB mode gives any attached host read and write of the whole internal flash without authentication (**hardware** (no software can fix it)) | [V AP30-LOADER-STUDY § USB service mode] | AP30-LOADER-STUDY |

## 3. Derivation
**Policy [D].**
```
attempt pair P (two copies of 16 B in the PMU-SRAM block, sequence, CRC): {generation, attempts, breaker, flags TRIAL | FW2_FAILED | SWITCHED | SAFE_MODE_REQ, state}
1  m := REG3 & 0xFFFF; if m == 0x18EF: REG3 := 0, FW2_FAILED after step 2; if m is not 0x18DF/0x18CF/0x18EF: treat as FW1, REG3 := 0
2  P := newest valid copy; none valid: P := {0} only if force_jtag read 1 at entry (a power-on);
      otherwise P := {attempts = K}                                   -- damaged, not fresh (B4.00.03 Claim 4, OPEN:
                                                                         step 3 makes it K + 1, so step 4 switches at once,
                                                                         and SWITCHED is lost with the pair)
3  classify the last run (B6.00.02):
     last run reached RUNNING and TRIAL not set           -> attempts := 0 (later crashes are the breaker's, B6.00.03)
     TRIAL set and the trial accepted itself               -> (the install service cleared TRIAL and attempts)
     otherwise                                             -> attempts += 1
   generation += 1; update the breaker (B6.00.03); state := START; write P   -- before any branch that can fail
4  if attempts > K:
     if not SWITCHED and the other slot is a MUNIX image for this board (header pair, manifest, board id):
        SWITCHED := 1; TRIAL := 0; attempts := 0; REG3 := other slot's marker; teardown; reset      -- once; also a trial's roll-back
     else give_up
5  self-check (B3.01.04); load main from slot(m); verify (CRC, manifest build id)
   success: write the hand-over record in the start stage's RAM (generation, attempts and prev_end copied); r0 := its address; jump
   failure: if m != 0x18CF and not FW2_FAILED and FW2 is a MUNIX image for this board: REG3 := 0x18CF; teardown; reset
            elif m == 0x18CF and FW1 is a MUNIX image for this board:                 REG3 := 0;      teardown; reset
            else give_up
give_up = the named end state STOPPED_SILENT (B4.00.03): silence, masters stopped, core B held; POWERHOLD := 0 (off on battery);
           with VBUS: the fixed recovery screen if the door validated, else dark; muted, no writes, WFI woken by a timer to kick the
           watchdog (it cannot be disabled once armed) and re-checked on every edge; never a loader-mode marker, never a reset
```

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

**Claim 7 (termination).** Within one power session, the start-stage entries end after at most 2K + 2 entries in a running main image, a run
that reached RUNNING (then the breaker's bound applies, B6.00.03), or the give-up path. *Proof.* Every entry increments attempts before any
branch (step 3) unless its last run reached RUNNING outside a trial, which is not a start-stage failure. Attempts are reset otherwise only by a
trial's self-acceptance (which requires a run that reached RUNNING, i.e. a "good" boot), by power loss (which ends the session), or once by
step 4, which also sets SWITCHED so it cannot repeat. So without a good boot attempts reset at most once, and the entry after each run of K is
the switch or the terminal one. Every non-terminal path jumps to main or resets, which re-enters at step 1. Hence ≤ K + 1 entries up to and
including the switching one (K failing runs, then the switch) and ≤ K + 1 after it including the terminal one: 2K + 2. ∎ The proof needs one
valid copy of P at every entry. OPEN: with both copies lost, step 2's {attempts = K} plus step 3's increment switches slots at the same
entry, with no further run (B4.00.03 Claim 4 promised one), and SWITCHED is lost with the pair, so a fault that destroys both copies at
every boot alternates between two MUNIX slots for ever (E.B60004-5). Candidate (WORKING): {attempts = K − 1} for an invalid pair
without a power-on, and a "pair was lost once" bit in one of PMU_SYS_REG0-2 (kept over the watchdog reset and SYSRESETREQ, lost at power-off);
an invalid pair with the bit set → give_up; bound with one loss 3K + 4 = 13; which register is free is T.12.007-H. FW2_FAILED stops the one cycle the loader could add: FW1 fails, the start stage asks
for FW2, the loader cannot find or start it and returns to FW1 with 0x18EF; the flag stops the start stage from asking again [D].

**Claim 8 (never worse than today).** Every path that ends in give_up today either still does, or first boots the other slot, which the
loader validated by its own rule and which is a MUNIX image for this board; that slot's start stage applies the same policy with the same
pair. ∎ (Assumes the pair survives SYSRESETREQ, F.120305-3.)

**Claim 9: K from rates.** A switch or a give-up is wrong only if K consecutive entries fail for a reason that will not repeat. With a
spurious per-boot failure probability p ≤ 10⁻² [U → T.B6.005-D], K = 3 gives ≤ 10⁻⁶; K = 6 (the earlier choice) adds nothing measurable and
doubles the time (the table below) [D]. Times per power session with K = 3 (8 entries, each charged a full run: an upper bound):
| Failure | Per entry | 8 entries |
|---|---|---|
| found by the start stage (self-check, CRC, manifest) | ≈ 0.5 s | ≈ 4 s |
| kernel refuses the hand-over (END_* incl. END_NO_DOOR) | ≈ 0.55 s | ≈ 4.4 s |
| hang in the start stage or before RUNNING, caught by the start-up's watchdog (period ≈ 5-6 s) | ≈ 6.5 s | ≈ 52 s |
| trial failing inside its acceptance window | ≈ 20.5 s | ≈ 2.7 min |
| any of these on battery when a watchdog reset powers the player off | the session ends; the next power-on boots FW1 (REG3 and the pair lost) | safe (FW1 holds the last accepted image) |

**Claim 10: only a MUNIX image for this board is a fallback.** Stock in FW2 reads FW1's MUNIX bytes as its resources (F.B60004-2): a crash or
garbage, a loop that needs a computer. So steps 4 and 5 ask for the other slot only if it holds a MUNIX manifest with this board's id; a stock
FW2 is never selected [D].

**Claim 11: the give-up path must not open loader mode, and cannot always power off.** Loader USB mode offers the whole flash to any attached
host (F.B60004-3); entering it without a person present turns a failure into an open door for a kiosk or a hostile charger, so it is entered only
with a person present (today's start stage still enters it by itself, F.120305-1: **MUNIX, not fixed**). With VBUS present
POWERHOLD cannot switch the board off (F.B60004-1), so "power off" is only true on battery; with VBUS the start stage drops POWERHOLD anyway
(so the board turns off when the cable goes) and waits muted and dark, or shows the recovery instructions if the door validated. A person
reaches loader mode with D-pad Right + Power (B2.00.05) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120305-1 | Start-stage failure policy with the attempt counter in the two-copy attempt pair: switch slots through REG3 within K = 3 attempts, switch once more after K (a trial's roll-back), then give up | Claims 7-9 | 32 B PMU-SRAM (two copies) · ≈ 150 B · one pair write per boot (≈ 30 stores) · 0 | a healthy other slot unused, or an endless loop | WORKING |
| R.120305-2 | Clear 0x18EF (the repeat marker) at image entry and record FW2_FAILED (reported to the kernel) | F.120305-2 | 0 · ≈ 16 B · 2 stores · 0 | the next soft reset → loader USB mode ("power down" spin without a cable) | WORKING |
| R.120305-3 | The watchdog is armed in every boot by the start stage (B3.02.08), trial or not; a hang before RUNNING or before a trial's acceptance ends in a counted attempt | Claim 7 | see B3.02.08 | a hanging trial never rolls back | WORKING |
| R.120305-4 | Before intentional resets: REG3 set to the next boot's intent (closed set); writes finished (DAT0 high, ≥ 100 ms card clock); the watchdog stopped through its own soft reset as the last step before the marker, which stays the last write (never "disable the watchdog": it has no off switch; measured since: a running watchdog keeps counting over the reset request and cut the loader off after ≈ 1.9 s, and a pulse on its soft reset just before the request stopped it, [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | F.120305-7 | 0 · in the teardown (B3.02.11) · ≤ T_wb worst case (B3.02.06), normally < 1 ms · 0 | a watchdog reset inside the loader; a torn write; the wrong slot | WORKING |
| R.120305-5 | Treat an unknown REG3 value at entry as FW1 and clear it | F.120305-2 | 0 · ≈ 8 B · 0 · 0 | a stale marker steers a later reset | WORKING |
| R.120305-6 | A trial clears the counter only on self-acceptance, not on reaching RUNNING | Claim 7 | 0 | a late-crashing trial never rolls back | WORKING |
| R.B60004-1 | The start stage selects the other slot only if it holds a MUNIX manifest with this board's id; a stock or foreign image is never a fallback | Claim 10 | 0 · ≈ 40 B · one manifest read (≈ 1 ms) on the failure path · 0 | a crash loop into stock that needs a computer | WORKING |
| R.B60004-2 | give_up silences audio, drops POWERHOLD and never writes a loader-mode marker; with VBUS it shows the fixed recovery instructions if the door validated, else stays dark, muted, write-free in WFI until VBUS goes | Claim 11 | 0 · ≈ 40 B (+ the fixed screen table if used) · 0 · idle current with VBUS only | an unattended, unauthenticated flash door on any host (K4) | WORKING |
| R.B60004-3 | The attempt counter counts only failures before the kernel's RUNNING state (and, in a trial, every unclean end before acceptance); crashes after RUNNING belong to the loop breaker | Claim 7; B6.00.03 | 0 | two counters racing for the same boots (slot switch vs safe mode) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120305-1 | 0x18EF at image entry | clear at once; record FW2_FAILED | T.12.006-E |
| E.120305-2 | 0x18CF (the FW2 marker) left from a fallback; the next soft reset boots FW2 again | intended (sticky); MUNIX sets REG3 before every intentional reset | T.12.006-E |
| E.120305-3 | REG3 holds an unknown value | the loader boots normally; treated as FW1 and cleared | T.12.006-E |
| E.120305-4 | repeated cuts in quick succession (failing battery contact) (home: E.070501-3 in C6.05.01) | the counter limits ping-pong to K entries per session; power loss starts a new session | T.12.006-E |
| E.120305-5 | the owner powers off gracefully during a trial (home: E.120501-2 in C6.10.01) | REG3 and the pair lost: FW1 (the last accepted image) boots and offers to retry the trial | T.B6.007-E |
| E.120305-6 | watchdog reset during a trial on battery powers the player off | next power-on → FW1; as E.120305-5 | T.12.008-W |
| E.B60004-1 | the kernel finds no compatible door (END_NO_DOOR) at every boot | HANDOVER class, counted; after K a switch to the other slot (if a MUNIX image for this board); after K more the give-up path | T.S1-10 |
| E.B60004-2 | FW2 holds a stock image and FW1's MUNIX start stage fails | no switch to FW2 (Claim 10); give-up path after K | T.B6.007-E |
| E.B60004-3 | give-up with the cable in a kiosk or a charger | no loader mode; dark or the recovery screen; off when unplugged | T.B6.008-E |
| E.B60004-4 | reset while the attempt pair is written | the other copy is used; at worst the count is one lower (one extra entry, the bound becomes 2K + 3) | T.B6.003-E |
| E.B60004-5 | both attempt-pair copies destroyed at every boot, in both slots, no power-on | must end in the give-up path within a fixed number of entries; OPEN: the listing switches slots at every entry for ever (SWITCHED lost with the pair); with the candidate's "lost once" bit, give_up at the second loss | T.B4.006-E, T.12.007-H |

## 6. Optimisations
None: the policy adds ≈ 150 B of start-stage code [D estimate] and one PMU-SRAM pair write per boot.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120305-1 | the attempt pair | torn write, wild store | magic + CRC per copy | the other copy; both bad → {0} only if force_jtag read 1 at entry (a power-on), else {attempts = K} (step 2; B4.00.03 Claim 4: switches at once, SWITCHED lost, OPEN) | two copies; one writer (the start stage) |

## 8. Protection and security
A native-code attacker (K3) can set REG3 or the pair to steer the slot choice: availability only, since K3 can write the slots anyway (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Nothing
here authenticates. The give-up path no longer offers loader mode to an unattended host (Claim 11; not built at munix@8e4d7b4: **MUNIX, not fixed**), which closes a path for an attached host that a failure
(a worn card, a bad update) used to open.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Termination under injected faults: bad start-stage CRC, bad blob CRC, END_NO_DOOR, hang after the counter, hang before it, both slots bad (needs the emulator's loader model, T.B2.001-E) | T.12.006-E | ≤ 2K + 2 entries, then a running image or the give-up path; a hang before the counter needs the (emulated) 8 s hold | a longer loop, or any path into loader USB mode | R.120305-1 |
| Does the watchdog reset keep REG3? | T.12.005-W (= T.02.010-W, shortlist R1) | kept | cleared (both safe) | trial detail |
| Graceful power-off during a trial, and a stock FW2 behind a failing MUNIX FW1 | T.B6.007-E | FW1 boots and offers a retry; no switch into stock | a switch into stock | E.120305-5, E.B60004-2 |
| Give-up with VBUS present | T.B6.008-E | dark or recovery screen, no USB enumeration as a loader, off after unplug | loader-mode enumeration | R.B60004-2 |
| Spurious failure rate | T.B6.005-D | p ≤ 10⁻² | higher (raise K) | Claim 9 |
| Is one of PMU_SYS_REG0-2 unused by the stock firmware and the loader (home for the "pair was lost once" bit)? | T.12.007-H | one is free | all used | Claim 7's open case (B4.00.03 Claim 4) |

## 10. Cross-links
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — the kernel's END_* reasons and the same give-up end state.
- [B6.00.02 Reading the evidence and classifying the last reset](02-classification.md) — START_FAIL and HANDOVER.
- [B6.00.03 The boot-loop breaker](03-boot-loop-breaker.md) — the counter for crashes after RUNNING.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the marker semantics this policy steers.
- [B3.01.04 Start-stage self-check and the manifest build id](../03-start-stage/04-self-check.md) — the start-stage failures that trigger a switch.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — what runs before each reset here.
- [B7.00.02 Allowed slot pairs](../09-images-slots-recovery/02-allowed-pairs.md) — why a stock FW2 is never a fallback.
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — sets TRIAL and clears it on acceptance.
- C6.05.04 Proofs: two copies with the header last, and the firmware slots under a loader that checks only the header — the slot proofs this policy relies on.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../02-loader/05-recovery-path.md) — the person's way into loader mode after a give-up.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (boot markers, USB service mode); AP30-STOCK-FW (resource reads); AP30-RECOVERY-RECORDS (REC:M2, REC:M5b, REC:T40, REC:M13a);
AP30-EMU-TIMELINE-2026-12; RKNANOD-EVK-SCH22 ([S], supply OR); MUNIX@8e4d7b4 (soc/rknanod/first/first.c).
