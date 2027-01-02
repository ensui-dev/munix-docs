# A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode

> A3.03.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what happens when the computer suspends or the cable is pulled while the ALC5686 owns the USB lines, and what can the
RKNanoD do about it?
**Answer:** with GPIO0_14 = 0 the RKNanoD **cannot see the bus**: no suspend, reset or host-gone information reaches it, only VBUS. A
sleeping computer that keeps VBUS on looks like an active session. What the ALC5686 does with its output in suspend is not documented.
On unplug the ALC5686 (if VBUS-fed) loses its supply and its output collapses within its capacitor discharge time: a step of up to
~1.3 V peak before the amplifier, a pop unless the path is silenced first. So in DAC mode VBUS is the only signal, the silencing has
to land on its first low sample, and "no audio" is never evidence that the computer left. Stock only debounces (0.5 s).
**Status:** WORKING: the USB rules are primary (USB 2.0 § 7.1.7.6), the chip's behaviour is unknown (T.03.132-W, T.03.135-D); the order of
the silencing lines follows OPEN C-2.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030304-1 | A USB 2.0 device begins the transition to suspend after 3.0 ms of constant idle on its upstream lines and must be suspended, drawing only suspend current, after no more than 10 ms of bus inactivity (T2SUSP = 10 ms) | [V SPEC:USB-2.0 § 7.1.7.6 and Table 7-14] | `SPEC:USB-2.0` |
| F.030304-2 | What the ALC5686 does with its output in suspend is not documented | [U; V prelim DS:ALC5686-R0.10, absence] | `DS:ALC5686-R0.10` |
| F.030304-3 | Linux disabled autosuspend for the Lenovo P620's USB audio (`17aa:1046`, `17aa:104d`) because jack detection stopped; the patch does not name the chip (a hint only) | [S research reading of the kernel patch, Aug 2020] | `NOTES:research` |
| F.030304-4 | With GPIO0_14 = 0 the RKNanoD sees only VBUS: S = 0 disconnects its PHY from D± | [D from F.030305-3 (A3.18.01) and F.030305-6 (A3.03.05)] | `DS:SGM7227-B.2` · `BOARD:recon` |
| F.030304-5 | The SoC's VBUS comparator works with the PHY powered down: re-plugs after "PHY off" were detected and reconnected | [M REC:M13a 2026-12-21 run R1] | `REC:M13a` |
| F.030304-6 | The chip has "smart hot USB unplug detection for avoiding headphone pop noise" and a de-pop function (DC offset < 100 µV); its effect after U7 and the amplifier is unknown | [V prelim DS:ALC5686-R0.10 § 3 (p. 4); U effect] | `DS:ALC5686-R0.10` |
| F.030304-7 | Stock only debounces a VBUS loss in DAC mode (0.5 s) before it leaves the mode | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030304-8 | The ALC5686's supply decay time after VBUS loss (its input capacitance against its own draw) is unknown | [U] | `NOTES:research` |
| F.030304-9 | Whether the USB controller's session-end / VBUS interrupt fires with the controller in reset is unknown | [U] | `NOTES:research` |
| F.030304-10 | A cable pulled slowly breaks the data pins before VBUS (VBUS stays present ms longer) | [D from the connector's contact order] | `SPEC:USB-2.0` · `NOTES:research` |

## 3. Derivation
**D1. Silencing latency bound.** Latency = VBUS sample period + handler; with a 1 ms sample the silencing lands ≤ ~1 ms after VBUS falls
[D]. Whether that beats the ALC5686's output collapse depends on F.030304-8: the collapse from full level to 0 is a step of up to
0.94 Vrms × √2 ≈ 1.3 V peak (F.030301-7) before the amplifier, far above the ≈ 0.1 mV audibility threshold
([A3.02.03 RT6863: pops, and its order with the DAC and the mute](../02-rt6863-amplifier/03-pops-and-sequencing.md) D1) [D]. So silencing
first is necessary, and whether it is enough is a test (T.03.132-W, unplug case). Conditions: pin 44 on VBUS (A3.03.02 F.030302-3); with
the chip on the battery rail there is no collapse at unplug. F.030304-10 does not help: in a slow pull the data pins break first, and the
RKNanoD cannot see them (F.030304-4); VBUS, which it does see, falls last.

**D2. Suspend is invisible.** The RKNanoD cannot tell a sleeping computer from a silent one (F.030304-4), so "no audio for N minutes" is
not evidence of anything; only VBUS loss and the user are [D]. Idle screen-off still applies.

**D3. The order of the two lines.** On the wired path the working position of C-2 silences with GPIO1_4 low (amplifier off) first and
GPIO2_1 high second; both are single GPIO writes, so the pair costs two writes on the first low sample [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030304-1 | In DAC mode VBUS is the only signal of an unplug, and the wired output must be silenced (GPIO1_4 = 0, then GPIO2_1 = 1) before the ALC5686's output collapses; a VBUS interrupt may replace sampling only once F.030304-9 is proven; if VBUS returns within the debounce the path may be restored (the sample period, debounce and exit: C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell) | D1, D3 | ≈ 8 B RAM [E] · ≈ 60 B code [E] · one register read per sample (1 ms: ≈ 20 k cycles/s, ≈ 0.01 % of core A at 144 MHz [E]) · 1000 wake-ups/s if the core would otherwise sleep [U] | a pop at every unplug | OPEN C-2 |
| R.030304-2 | The RKNanoD cannot learn that the computer slept: leaving DAC mode may follow only VBUS loss, an error or a user request, never silence (the product's idle behaviour: D6.00.06 DAC-mode exit and Bluetooth return: silent until a key, the earlier radio choice back, no music by itself) | D2 | 0 · 0 · 0 · 0 | the mode drops while the computer plays quietly | SETTLED (forced by F.030304-4) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030304-1 | The computer sleeps with VBUS on | stay in DAC mode; screen off after the idle timeout | T.03.135-D |
| E.030304-2 | Cable pulled | silence on the first low sample (R.030304-1), then exit | T.03.132-W |
| E.030304-3 | A VBUS glitch (kiosk, poor cable) shorter than the debounce | silenced for the glitch, then restored; no exit | T.03.132-W |
| E.030304-4 | The user pulls the headphones in DAC mode | nothing to do for USB; the Realtek's output goes nowhere | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030304-1 | Use the VBUS / session-end interrupt instead of a 1 ms sample | removes ≈ 20 k cycles/s and 1000 wake-ups/s in DAC mode; lower latency (µs) | ≈ 40 B code [E] for the handler | medium | F.030304-9 proven (T.A3.301-W) | C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell |

## 7. Corruption modes
None: no stored data is involved in suspend or unplug.

## 8. Protection and security
A K4 "charger / kiosk" toggling VBUS fast can make the player silence and restore repeatedly: harmless (no persistence, no data path).
No data path exists from the ALC5686 to the RKNanoD.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Enter / leave 5× with host silence, once by unplugging | T.03.132-W | headphones on the plug, not on a head: no click louder than play / stop; `0bda:4a35` listed within 2 s | a click at the unplug → silencing too late (F.030304-8 shorter than the sample period) | R.030304-1 |
| Host suspend with VBUS on in DAC mode | T.03.135-D | stock: no click at suspend or resume; audio resumes after wake | a pop or dead audio after wake | E.030304-1, F.030304-2 |
| Does the VBUS / session-end interrupt fire with the controller in reset? | T.A3.301-W (new: a test image holds the controller in reset, counts the interrupt over 10 plugs) | it fires on each edge | no interrupt → sampling stays | F.030304-9, O.030304-1 |

## 10. Cross-links
- [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](02-pins-reset-power.md) — why the chip lives and dies with VBUS.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) — why the RKNanoD is off the bus in this mode.
- [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../02-rt6863-amplifier/03-pops-and-sequencing.md) — the audibility threshold and the amplifier's order.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — GPIO1_4 and GPIO2_1 and the C-2 dispute.
- [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../../physics/04-buses-and-signals/06-usb-hs-fs-signalling.md) — the USB timing obligations behind suspend.
- [A2.20.06 VBUS sensing](../../chip/20-usb-otg/06-vbus-sensing.md) — how the SoC senses VBUS and with what latency.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — every plug and unplug event on the board.
- C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell — the kernel's sample period, debounce and exit.
- C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — VBUS handling in the kernel.
- C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug — suspend when the SoC owns the bus.
- D6.00.06 DAC-mode exit and Bluetooth return: silent until a key, the earlier radio choice back, no music by itself — what the product does after leaving DAC mode.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `SPEC:USB-2.0` | USB-IF Universal Serial Bus Specification Revision 2.0 (2000-04-27) with errata, sha256 d39698a3…1f89f61 |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:M13a` | device record M13a "M13a: USB mass storage, read-only", run 2026-12-21; munix docs/m13a.md @8e4d7b4 (public) |
