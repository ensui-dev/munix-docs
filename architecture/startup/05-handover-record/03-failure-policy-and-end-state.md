# B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop

> B4.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: when the kernel refuses the hand-over (no record, which includes an r0 outside the build-declared producer window, stale, foreign, wrong clock, running master, wrong pin, no usable set-up
door), what happens, and why can that never become an endless reset loop?
Answer: the kernel writes a named end reason into the breadcrumb and resets through the door's reset operation (or, if the door itself
is the problem, through its own minimal reset path). The start-up counts every entry **before** any branch that can fail; after K
failed hand-overs in one slot (counted in its two-copy attempt pair in PMU-SRAM) it tries the other slot once, and after K more it enters the named end state **STOPPED_SILENT**: audio
silenced, every master stopped, core B held, POWERHOLD dropped, no further reset requested. On battery the player is then off; with a
cable the board stays powered (VBUS holds the supply), so it waits dark and silent, or on a fixed recovery screen if its door validated,
kicking its own watchdog, until the cable goes; it never enters loader mode by itself (recovery is the hardware path: D-pad Right +
Power with the cable). Safe
mode is **not** a remedy here: safe mode runs the same kernel on the same door, so it is for crash loops after a valid hand-over
(B6.00.03, B6.00.05). Bound: ≤ 2K + 2 start-up entries per power session (K = 3: 8 entries ≈ 4.4 s). Status: WORKING; not built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B40003-1 | Every reset kind passes ROM → stock loader → start stage; the kernel is entered only from the start stage | [V AP30-LOADER-STUDY § main flow] | AP30-LOADER-STUDY |
| F.B40003-2 | PMU-SRAM survives the watchdog reset and SYSRESETREQ and is lost at power-off, so a counter there (the attempt pair) bounds one power session | [M REC:M2, REC:M5b] | AP30-RECOVERY-RECORDS |
| F.B40003-3 | GRF_INTER_CON0 bit 0 (force_jtag) resets to 1 at power-on; MUNIX clears it in every start-up; SYSRESETREQ does not reset the GRF | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0; M REC:T40 (first inferred from REC:M13a), see A2.00.12] | TRM-RKNANOD-V1.0; REC:T40 |
| F.B40003-4 | The watchdog reset keeps the GRF, and so force_jtag (measured) | [M] | REC:T40 |
| F.B40003-5 | Once enabled, the watchdog cannot be switched off except by a reset of its block; it can only be kicked or re-armed | [V TRM-RKNANOD-V1.0 ch20 WDT_CR] | TRM-RKNANOD-V1.0 |
| F.B40003-6 | A boot takes about 0.5 s from reset to kernel entry (ROM + loader ≈ 0.28-0.42 s, start stage ≈ 31 ms) | [M one device run; E] | AP30-EMU-TIMELINE-2026-12 |
| F.B40003-7 | Holding Power ≈ 8 s cuts the supply in hardware, independent of firmware, and clears PMU-SRAM and REG3 | [M REC:recovery 0.1/0.4] | AP30-RECOVERY-RECORDS |
| F.B40003-8 | Today the first stage's give-up path, after three failed loads, enters loader USB mode whenever VBUS is present and powers off otherwise (**MUNIX, not fixed**: Claim 6 is not built) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:109-120] | MUNIX@8e4d7b4 |
| F.B40003-9 | Loader USB mode gives whatever computer is attached read and write access to the internal flash, with no authentication (B2.00.04) | [V AP30-LOADER-STUDY § USB mode] | AP30-LOADER-STUDY |

## 3. Derivation
### 3.1 Why "reset, counted" and not "repair"
**Claim 1: the kernel may not repair a hard mismatch.** A hard mismatch (B4.00.02 steps 0-10) means damaged start-up code, damaged RAM,
or a stale or foreign producer. Guessing a clock or a slot risks wrong SRAM timing (silent corruption) or reading the wrong slot;
running its own set-up code would put start-up back into the kernel, against the layer boundary. The only act left that uses no
set-up knowledge is a reset, which sends the boot back through the ROM, the loader and the start stage [D].

**Claim 2: END_NO_DOOR needs a reset path that does not use the door.** When the door is missing, of another major version or fails its
CRC, door operation 15 (reset-prepare) cannot be trusted. The kernel then takes the same minimal path its panic code uses (C10.00.02):
amp off and mute by direct stores, I2S and every DMAC1 channel stopped, end reason written, SYSRESETREQ alone (PRIGROUP kept). The
start stage re-applies the full safe state at the next entry (B3.01.02), so nothing is lost by skipping the door's teardown [D].

### 3.2 The counted path and the end state
```
start-up entry (every boot):
 1  capture entry evidence (B3.01.02); read the breadcrumb B (two copies, kernel-written, C10.08.01) and the attempt pair P
    (two copies, start-up-written, B6.00.04)
 2  if neither copy of P is valid:
        if force_jtag was 1 at entry (GRF reset: a power-on)      → P := fresh (attempts 0)
        else                                                       → P := {attempts = K}   (unknown, not fresh)
 3  P.generation += 1; P.attempts += 1, or P.attempts := 0 if the last run reached RUNNING outside a trial (B6.00.04 step 3);
    write both copies of P                                          -- before any branch that can fail
 4  if P.attempts > K (B6.00.04 step 4):
        if not SWITCHED and the other slot holds a MUNIX image for this board: SWITCHED := 1; P.attempts := 0; select it; reset
        else: enter STOPPED_SILENT                                  -- never returns, never resets
 5  … normal start-up (B6.00.04 owns slot and trial rules); record in the start stage's RAM; r0 := its address; jump
kernel: copy and check the record (B4.00.02); on a hard mismatch: B.prev_end := END_*; reset (door op 15, or the minimal path for END_NO_DOOR)
kernel: a run that reaches RUNNING outside a trial clears the counter at the next entry (step 3; HEALTHY is the loop breaker's milestone, B6.00.03)
```
**STOPPED_SILENT** (the named end state):
1. Silence and stop: amp enable low, mute high, DAC supply low, Bluetooth power low with its pads low, backlight low; I2S and every DMAC1
   channel stopped; DMAC2, SFC, EBC held; core B held, PD_HIGH off (the same safe-state routine as B3.01.02).
2. Record it: STOPPED_SILENT in P's state, the last hard end reason kept in the breadcrumb beside it (for the recovery tool to read).
3. Drop POWERHOLD. On battery (no VBUS) the player turns off.
4. With VBUS the supply stays on (it is the OR of PLAYON, POWERHOLD and VBUS): stay dark and muted, or show the fixed recovery screen
   ("hold D-pad Right and Power with the cable in") if the door validated; sleep in WFI, woken by a timer to kick the watchdog (the loop
   *is* the start-up, so the kick is honest; the watchdog cannot be switched off); no writes; VBUS gone → the supply ends. No loader-mode
   marker is ever written here; the 8 s Power hold (with D-pad Right: loader mode, the hardware path) ends it at any time (F.B40003-7).

**Claim 3 (termination): within one power session the start stage is entered at most 2K + 2 times before the system runs a kernel that
reached RUNNING, or rests in STOPPED_SILENT.** *Proof.* Every entry increments `attempts` in the attempt pair in PMU-SRAM before any branch
(step 3), and PMU-SRAM survives every reset of the session (F.B40003-2). `attempts` is reset only by (a) a run that reached RUNNING outside a
trial (or a trial that accepted itself), which ends the failing sequence, (b) power loss, which ends the session, (c) step 2's "fresh" branch,
taken only when force_jtag read 1 at entry, and (d) the slot switch of step 4, which also sets SWITCHED and so happens at most once. Within a
session MUNIX clears force_jtag at every start-up (F.B40003-3) and nothing sets it again; SYSRESETREQ and the watchdog reset both keep the
GRF (F.B40003-3, F.B40003-4, measured), so (c) happens only after a power-on, which starts a new session. Without (a), the entries therefore
count attempts 1 … K + 1 in the first slot, the (K + 1)-th switching, and 1 … K + 1 in the other slot, the (K + 1)-th entering STOPPED_SILENT,
which requests no reset (its own watchdog kicks keep the watchdog from resetting it): K failing runs per slot, one switching entry and one
terminal entry, 2K + 2 in all. ∎ A torn write of the pair can lose one increment (the other copy is used), which adds at most one entry
(B6.00.04 E.B60004-4). The proof assumes at least one copy of the pair stays valid: with both copies lost the listing does not keep the
bound (Claim 4, OPEN). Breaks if: the attempt pair's writer itself is what fails at every boot *and* a reset within the session resets the
GRF; the watchdog keeps the GRF (F.B40003-4, measured), so this residual case does not occur; had it, the 8 s hold would be the bound, as today.

**Claim 4 (OPEN, what the listing does today): an invalid attempt pair never counts as a fresh start unless the hardware says
"power-on", but it switches slots at once and forgets SWITCHED.** A power-on is the only event that both randomises PMU-SRAM and resets
force_jtag to 1, so force_jtag = 1 at entry is positive evidence that an invalid pair is random and not damaged. Any other entry with an
invalid pair gets {attempts = K} in step 2; step 3 adds 1, so step 4 sees K + 1 > K at the same entry and switches to the other slot at
once (or enters STOPPED_SILENT if that slot holds no MUNIX image for this board): no further run in the current slot, where the earlier
wording promised one. The count never restarts from 0, and keeping the counter in the start-up's own pair, apart from the kernel-written
breadcrumb and from the hand-over record (which now lives only in the producer's RAM for one jump), means no writer of another layer can
tear it. But SWITCHED is lost with the pair: a fault that destroys both copies at every boot (no power-on) makes every entry switch again,
so the start alternates between two MUNIX slots for ever (E.B40003-8); only a power-off or the 8 s hold ends it. It needs both copies lost
at every boot, so it is rare, but the loop is not closed as the listing stands [D]. A candidate fix (WORKING, not yet in the listing): an invalid pair without a power-on sets {attempts = K − 1}, so step 3's increment gives K and the entry still runs once; and one bit "the pair was lost once" is kept outside the pair, in one of PMU_SYS_REG0-2 (kept over the watchdog reset and SYSRESETREQ, lost at power-off, REC:T40); an invalid pair with that bit already set goes to give_up. Bound with one loss: ≤ 2K + 1 entries before it, then one run, one switching entry, K runs and one terminal entry (K + 3), so 3K + 4 = 13 with K = 3. Open: which of PMU_SYS_REG0-2 neither the stock firmware nor the loader uses (T.12.007-H). Until then this claim
stays OPEN.

**Claim 5: STOPPED_SILENT, not safe mode, is the end state for hand-over failures.** Safe mode is a kernel state (C10.08.02): it needs the
same kernel to accept the same hand-over and call the same door. A hand-over failure means exactly that this kernel cannot run on what
the start-up produced; only another slot (a different start-up and door) can change that, and after both slots the only safe thing left
is to stop with silence [D].

**Claim 6: no software entry into loader USB mode from the end state.** Loader USB mode hands the whole flash to any host
(F.B40003-9), so it is entered only with the owner present. Entering it unattended whenever a cable is present (today, F.B40003-8) offers that
to a kiosk or a charger with data lines (**MUNIX, not fixed**). The owner keeps recovery through the hardware path (D-pad Right + Power held
with the cable enters loader mode without any of our code), which the recovery screen names; so the end state writes no loader marker at
all [D].

### 3.3 Figures
K = 3 (shared with the load-failure counter and derived from the spurious-failure rate in B6.00.04): ≤ 8 entries × ≈ 0.55 s ≈ 4.4 s from the
first failure to STOPPED_SILENT (F.B40003-6). The wait loop costs one ADC sample and one watchdog kick per ≈ 100 ms at 24 MHz core clock; with the backlight and panel
off, the player draws roughly its idle floor until the cable is pulled [D; the current itself is not measured].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B40003-1 | A hard hand-over mismatch ends with a named end reason in the breadcrumb and a reset; the kernel never repairs it | Claim 1 | ~40 B kernel code · 0 · 0 | guessed clocks or slots; set-up in the kernel | WORKING |
| R.B40003-2 | END_NO_DOOR resets by the kernel's minimal silence-and-reset path, not by door operation 15 | Claim 2 | shares the panic path (0 extra) | a damaged door asked to tear down | WORKING |
| R.B40003-3 | The start-up increments `attempts` (and `generation`) in both copies of its attempt pair before any branch that can fail; an invalid pair with force_jtag = 0 at entry counts as K attempts used | Claims 3, 4 | 32 B PMU-SRAM (the pair, shared with B6.00.04) · ~60 B · ≈ 3 k cycles · 0 | a loop that restarts its own count | WORKING |
| R.B40003-4 | After K failures in a slot (at the (K + 1)-th entry), the other slot once with the counter reset; after K more, STOPPED_SILENT (B6.00.04 step 4) | Claim 3 | ~80 B · 0 | endless resets; the battery drained by a boot loop | WORKING |
| R.B40003-5 | STOPPED_SILENT silences audio and stops every master first, drops POWERHOLD, requests no reset; with VBUS it waits dark (or on the fixed recovery screen if the door validated) in WFI with timer-woken watchdog kicks | Claim 3; § 3.2 | ~120 B · one ADC sample + kick per 100 ms · idle floor while cabled | noise, DMA into RAM, or a watchdog loop in the end state | WORKING |
| R.B40003-6 | No start-up or end-state path writes a loader-mode marker; loader USB mode is reached by the hardware path (D-pad Right + Power) or by a user-confirmed request from a running system, through the planned restart (B3.02.11), with the USB PHY's GRF controls at their power-on values and the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | Claim 6 | 0 | loader mode without the owner present: an unattended read/write device on any host | WORKING |
| R.B40003-7 | Safe mode is never the end state of a hand-over failure | Claim 5 | 0 | safe mode on a kernel that cannot run | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B40003-1 | Both slots carry a kernel that needs door major 2; the start-up provides major 1 | END_NO_DOOR × K per slot → STOPPED_SILENT | T.S1-10 |
| E.B40003-2 | A run that damages both attempt-pair copies once (no power-on) | invalid + force_jtag 0 → never a fresh count; the listing switches slots at the same entry (K, then + 1 > K) and SWITCHED is lost; the candidate (K − 1 and the "lost once" bit, Claim 4) gives one more run first, bound 3K + 4 | T.B4.006-E |
| E.B40003-8 | A fault destroys both attempt-pair copies at every boot, in both slots, with no power-on | must end in STOPPED_SILENT within a fixed number of entries; OPEN: the listing as written switches between the two MUNIX slots at every entry for ever (SWITCHED is lost with the pair); the candidate's "lost once" bit in PMU_SYS_REG0-2 ends it with give_up at the second loss | T.B4.006-E, T.12.007-H |
| E.B40003-3 | Power-on with random PMU-SRAM | force_jtag 1 → fresh count | T.S1-05 |
| E.B40003-4 | A hand-over failure only on battery below the PLL's lock voltage (CLK_ENOLOCK every boot) | not a hard mismatch: 24 MHz with the flag is accepted (B4.00.02 step 5); the kernel's degraded policy runs | T.S1-04 |
| E.B40003-5 | User plugs the cable while in STOPPED_SILENT on battery (it already powered off) | the VBUS start begins a fresh session (B6.00.07) | — |
| E.B40003-6 | STOPPED_SILENT with VBUS, nobody touches the player for hours | stays silent; the watchdog kicked by the loop; draws the idle floor from the cable | T.B4.007-M |
| E.B40003-7 | The watchdog fires during the minimal reset path (END_NO_DOOR) | the next entry counts it like any other (the end reason is written before the reset) | T.B4.006-E |

## 6. Optimisations
None: the path runs only after a failure, and its cost is bounded by K (≈ 4.4 s worst case with K = 3).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B40003-1 | the attempt counter | wild store, torn write during the increment | two copies with CRC (B6.00.04) | the valid copy; if none, Claim 4 (switch at once today; OPEN: SWITCHED is lost) | R.B40003-3 |
| C.B40003-2 | the start stage itself (both slots) | a bad update of both slots | hand-over refused in both | STOPPED_SILENT; recovery by D-pad Right + loader mode and the recovery tool (B7.00.07) | the update never writes both slots without an accepted trial (B7.00.03) |

## 8. Protection and security
The end state removes an unattended path to the loader's whole-flash USB device (Claim 6). A forged breadcrumb (trusted-image bug
only, B4.00.01 § 8) can at most move a player into STOPPED_SILENT early, a denial of service the 8 s hold or the recovery path ends.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Answered 2027-01-01: does the watchdog reset reset the GRF (force_jtag)? No, kept (REC:T40) | T.S1-03 (its GRF part) | GRF reset | kept (the result) | the one residual case of Claim 3: closed |
| Emulator: every hard end reason counted, slot switched once, STOPPED_SILENT after K more | T.S1-05, T.S1-10 | ≤ 2K + 2 entries, then silence | more entries or a loop | R.B40003-4 |
| Emulator: both attempt-pair copies damaged at every boot | T.B4.006-E | with the candidate of Claim 4: STOPPED_SILENT at the second loss | fresh count each time, or endless slot switching (what the listing as written does) | R.B40003-3; Claim 4 (OPEN) |
| Which of PMU_SYS_REG0-2 is free for the "pair was lost once" bit (does the stock firmware or the loader use them?) | T.12.007-H | one register unused by both | all used (the bit needs another home that survives SYSRESETREQ and the watchdog reset but not power-off) | Claim 4's candidate |
| Current in STOPPED_SILENT on the cable | T.B4.007-M | ≈ idle floor | much higher (a block left running) | R.B40003-5 |
| The recovery screen in STOPPED_SILENT drawn correctly from the door's panel sequence (emulator) | T.B4.008-E | the fixed screen when the door validated, dark otherwise | garbage or a hang | R.B40003-5 |

## 10. Cross-links
- [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](02-checks-and-read-back.md) — which mismatches are hard.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — the shared counter, K, trial roll-back and load failures.
- [B6.00.03 The boot-loop breaker](../08-boot-choice/03-boot-loop-breaker.md) — crash loops after a valid hand-over lead to safe mode instead.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../03-start-stage/02-entry-hygiene.md) — the safe-state routine STOPPED_SILENT reuses.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../07-door-operations/15-reset-prepare.md) — the normal reset path when the door is sound.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — two copies, end reasons, the "healthy" reset of the counter.
- C10.08.02 Safe mode as a kernel state: what runs, what is refused, how each event is handled, how it ends — safe mode as a kernel state, not used here.
- C10.00.02 Silence first — the kernel's minimal silence-and-reset path used for END_NO_DOOR.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — why an unattended loader-mode entry is a security hole.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (GRF_INTER_CON0, ch20 watchdog); MUNIX@8e4d7b4; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:M2, REC:M5b, REC:T40, recovery
tests 0.1/0.4); AP30-EMU-TIMELINE-2026-12.
