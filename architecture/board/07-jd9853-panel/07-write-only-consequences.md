# A3.07.07 JD9853 panel: consequences of a write-only bus

> A3.07.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** With no RD and no TE wired, what can the system never know about the panel, and what follows?
**Answer.** The SoC can never read the frame memory, the power-mode / MADCTL / ID registers, or the scan line. **Panel state is believed,
never known.** ESD or a supply dip can reset the controller to its defaults (sleep-in, display off, MADCTL 00, 18-bit pixels, vendor registers
back to their defaults) with nothing reported. So: (1) the driver must keep a **shadow of every register it set** as the only truth; (2) it must
**re-assert the cheap state** (MADCTL, COLMOD, NORON / scroll off, SLPOUT where needed, DISPON: ~11-20 bytes, ≤ 1 µs of bus) on every wake and
every few seconds while lit; (3) it must run a **blind full re-init** (reset pulse + table + 120 ms, ≤ ~250 ms) after any SoC reset, a recorded
brown-out, or a "repair screen" action. No panel failure here is permanent; each one is repaired by a full re-init.
**Status:** SETTLED (facts); the re-assert period is WORKING (T.03.227-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030707-1 | No RD and no TE reach a SoC pin; the VOP has no RDN output | [V TRM:RKNANOD-1.0 ch. 15 Table 15-1 p. 286] | `TRM:RKNANOD-1.0` |
| F.030707-2 | Without RD the kernel cannot (a) read back the frame memory, (b) read the power mode 0Ah, MADCTL 0Bh or the ID, (c) learn the scan line | [D from F.030707-1; V prelim DS:JD9853-V1.01 § 9.2.5 p. 100, § 9.2.6 p. 102, § 9.2.33 p. 149] | `DS:JD9853-V1.01` |
| F.030707-3 | ESD can reset the panel's registers ⇒ sleep-in, a blank or white screen; with no RD nothing detects it | [D; S display notes (no RD)] | `NOTES:spec-display` |
| F.A30707-1 | Hardware-reset defaults: sleep-in, display off, MADCTL 00h, COLMOD 18 bits / pixel; SWRESET leaves COLMOD and MADCTL unchanged | [V prelim DS:JD9853-V1.01 § 9.2.11 p. 111, § 9.2.18 p. 120, § 9.2.26 p. 136, § 9.2.30 p. 143] | `DS:JD9853-V1.01` |
| F.030707-4 | Cheap re-assert: MADCTL, COLMOD, NORON / scroll off, DISPON = 11 bytes ≈ 0.4 µs at 1/2/1 (11 × 37.5 ns) or 0.74 µs at 67.5 ns; ≈ 20 bytes ≈ 1 µs including SLPOUT | [D] | `NOTES:research` |
| F.030707-5 | Full re-init ≤ ~250 ms: reset 1 ms + 5 ms + table ~0.1 ms + 120 ms + a frame write | [D from A3.07.04 F.030704-1] | `DS:JD9853-V1.01` |
| F.030707-6 | Vendor registers (gamma, power) are restored only by the full init | [D] | `NOTES:research` |
| F.030707-7 | The panel keeps registers and picture across an SoC reset (powered; reset pin pulled up) | [D from A3.07.04 F.030704-4; M REC:M13a 2026-12-21] | `REC:M13a` |
| F.030707-8 | GPIO_SWPORT_DR is readable: the kernel's GPIO shadow can be compared with the register (GPIO2_15, GPIO2_4 mux) | [V TRM:RKNANOD-1.0 ch. 19.4.1] | `TRM:RKNANOD-1.0` |
| F.A30707-2 | Today's driver: MADCTL 00 once at display start, COLMOD 05 and the rest in the start table; the wake path sends SLPOUT and DISPON only; nothing is re-sent periodically (**MUNIX, not fixed**) | [V munix@8e4d7b4:services/display/disp.c (disp_init), boards/ap30/panel/panel.c (init_seq, panel_sleep)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Shadow as the only truth.** Let S be the set of registers the driver wrote. With no read path, the panel's true state P is unknown; the best
estimate is S as long as no disturbing event occurred [D]. Disturbing events: ESD, a supply dip below the controller's reset threshold, a
GPIO2_15 glitch, a bug. None is signalled. Hence periodic idempotent re-writes of S bound the time P ≠ S to one period for the re-asserted
subset, and the full init restores the rest [D].

**3.2 What a silent reset looks like today.** After a controller reset the defaults of F.A30707-1 apply: MADCTL 00 happens to equal today's
value, but COLMOD falls back to 18 bits, the module sleeps with the display off, and the vendor registers lose the table's tuning [D]. So the
cheap re-assert must include COLMOD, SLPOUT (with its 120 ms rules) and DISPON, and only the full init restores gamma and power tuning [D].

**3.3 Cost of re-asserting.** ≤ 1 µs of bus per re-assert [D]; once per second ≈ 1 ppm of the bus; the only cost that matters is a possible
visible flash if a re-sent DISPON / MADCTL disturbs the picture. If a flash is seen, re-assert only on events.

**3.4 Bound on damage.** Every failure mode listed (controller reset, byte slip, command eaten, stale frame memory, wrong orientation, held in
reset) is cured by a full re-init within ≤ 250 ms; only image retention is lasting (prevented by sleep) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030707-1 | With no read path, a shadow of every panel register set (MADCTL, COLMOD, sleep / display state, scroll, frame-rate page) is the only record of the panel's state | § 3.1 | ~8 B · ~20 B [E] · 0 · 0 | decisions on a state that is not there | SETTLED (forced by F.030707-2) |
| R.030707-2 | A silent controller reset is cured only by re-sending: MADCTL, COLMOD, NORON / scroll off, DISPON (and SLPOUT if asleep) on every wake and every N s while lit (choice of N: C8.01.01 Panel shadows: the shadow is the only truth) | § 3.1-3.3 | 0 · ~40 B [E] · ≤ 1 µs of bus per re-assert · ≈ 0 | a wrong screen for minutes after an ESD hit | WORKING (N from T.03.227-W) |
| R.030707-3 | Vendor registers are restored only by the full init: after any system reset, a recorded brown-out, and on an explicit "repair screen" action | F.030707-6, F.030707-7 | 0 · ~30 B [E] · ~130 ms per re-init · 0 | vendor registers wrong until reboot | SETTLED (forced by F.030707-6) |
| R.030707-4 | Anything to be composed needs a RAM copy (no read-modify-write against the frame memory) | F.030707-2 | the frame buffer (142,080 B) or smaller tiles · 0 · 0 · 0 | impossible blending | SETTLED (forced by F.030707-2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030707-1 | ESD resets the controller while lit | within N s the re-assert restores orientation, format and display-on; gamma only by repair or reboot | T.03.227-W |
| E.030707-2 | Supply sag at low battery resets the panel | a recorded brown-out triggers a full re-init | none |
| E.030707-3 | Idle or partial mode left on after a crash | full re-init at reboot | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030707-1 | Re-assert only on events if T.03.227-W shows a visible flash | no flicker | slower recovery from silent resets | medium | T.03.227-W | C8.01.01 Panel shadows: the shadow is the only truth |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030707-1 | All panel registers back to defaults | ESD, supply dip, reset glitch | none directly; indirectly: a recorded brown-out, a reset of the SoC, the owner | re-assert (cheap part), full re-init (all) | R.030707-2/3 |
| C.030707-2 | Rectangle content | byte slip / aborted DMA | the driver knows it aborted | mark dirty again | A3.07.02 R.030702-3 |
| C.030707-3 | Panel held in reset | a stray GPIO2_15 write, or force_jtag set again | GPIO shadow against the register | rewrite + full re-init | A3.07.04 R.030704-5 |

## 8. Protection and security
A write-only panel cannot leak anything back to the SoC; the only threats are a program drawing spoofed screens
(C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over) or corrupting the shadow (no MPU: trusted code
only). Defence: single owner, scrub. Cost: ≤ 1 µs per re-assert. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Re-assert cost and effect | T.03.227-W | an image corrupting MADCTL every 30 s recovers within 2 s; no flicker on the re-assert itself; no artefact in a soak with a re-init every 1 s | a visible flash when MADCTL is re-sent unchanged | R.030707-2, O.030707-1 |

## 10. Cross-links
- [A3.07.01 JD9853 panel: identity and glass](01-identity-and-glass.md) — the controller and its default orientation.
- [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md) — the VOP has no read strobe.
- C10.05.03 Configuration scrubbing — periodic re-writes of chip configuration.
- C8.01.01 Panel shadows: the shadow is the only truth — the shadow and its re-assert period.
- C8.08.01 Corruption and scrub across display and input: one owner per register, shadow and scrub every second and on wake — display corruption and its repair.
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](04-reset.md) — the reset pulse of a full re-init.
- [A3.07.02 JD9853 panel: commands used and commands forbidden](02-commands-used-and-forbidden.md) — the commands a re-assert may use.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 9.2 (defaults of SLPIN, DISPON, MADCTL, COLMOD; read commands) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 15, ch. 19) |
| `REC:M13a` | device record M13a "M13a: USB mass storage, read-only", run 2026-12-21 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:spec-display` | AP30 project notes: display and input specification (private) |
| `NOTES:research` | AP30 project research notes (private); conclusions re-derived in § 3 |
