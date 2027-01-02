# A3.00.12 Hot-plug events

> A3.00.12 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what happens electrically, step by step, when USB, a microSD card, headphones or the battery connection change, and
what must software do at each step?
**Answer:** USB in: VBUS rises (possible overshoot), VSYS steps up by ≈ 0.5-1 V, the charger soft-starts (the battery reading jumps
by I·R ≈ +100-140 mV), the ALC5686 boots, B-session-valid rises in the same ms; measured side effects: a ≈ 197 ms PLAYON pulse in 2
of 3 insertions and **≈ 4.5 s of headphone silence** with all digital audio running. USB out: a body-diode dip on VSYS (a risk on a
low cell), and USB DAC mode loses its chip mid-stream. microSD in: an inrush dip on the shared rail, contact bounce, then ≥ 1 ms
stable VDD + 74 clocks. microSD out: the first sign can be a failed command rather than the detect edge. Headphones: contacts short
during the slide; only the 3.5 mm jack has a detect. Battery: protection trips look like a removal.
**Status:** WORKING; the PLAYON window WORKING C-9; the write blackout after VBUS edges WORKING C-40.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030012-1 | USB-C plugs make VBUS / GND contact before or with the data pins (longer power / ground contacts); VBUS rising into ceramic input capacitance through a long cable rings and can overshoot | [S USB Type-C specification (no copy on file); S hot-plug ringing] | `NOTES:research` |
| F.030012-2 | On USB-in the charger soft-starts; the cell reading jumps by I·R_path ≈ +100-140 mV | [M REC:M5 2026-11-29] | `REC:M5` |
| F.030012-3 | GRF_SOC_USB_STATUS bit 1 (B-session valid) rises "in the same ms" as the charger pin (GPIO2_3) changes | [M REC:M5 2026-11-29] | `REC:M5` |
| F.030012-4 | PLAYON reads 1 for ≈ 197 ms shortly after VBUS appears in 2 of 3 logged insertions (+4 to +201 ms and +178 to +375 ms after VBUS), without a key press; not in the third, nor in REC:M5 | [M REC:T24 2026-12-27] | `REC:T24` |
| F.030012-5 | The headphone output is silent for 4.53-4.59 s after USB power arrives (charger or laptop), with I2S, the DAC and its I2C running and no DAC error; unchanged with GPIO0_14 high and with GPIO1_0 high; unplugging is silent; the other audio lines were not varied; stock not tried | [M REC:T24 2026-12-27] | `REC:T24` |
| F.030012-6 | A host waits for the D+ pull-up and debounces 100 ms before enumerating (the USB attach debounce, as the Linux hub driver implements it); stock debounces VBUS for 50 ticks, then powers the PHY to detect a host; with a host answer it starts its USB task, after a 300-tick timeout its charging mode; no audio GPIO, DAC register or mute is touched on that path | [V USB 2.0 § 7.1.7.3 (attach debounce); V stock V1.7.8] | `SPEC:USB-2.0` · `STOCK:V1.7.8` |
| F.030012-7 | The ALC5686 powers up from VBUS and boots its own firmware; with GPIO0_14 = 1 its USB leg is off; its "smart hot unplug" pop logic acts when VBUS goes (the chip's own facts, A3.03.02 / A3.03.04) | [D from F.030302-2, F.030304-6; D from the switch's function table] | `DS:ALC5686-R0.10` |
| F.030012-8 | microSD detect GPIO0_11, active low, pull-up; slot VDD switching [U] (no switch seen); the bus pulls are the SoC's built-in pull-ups if there are no external ones; the Linux driver waits 200 ms after a detect change; the player at munix@8e4d7b4 attaches a card present for 500 ms and drops one absent for 50 ms | [V stock V1.7.8; V RKNanoD DS V1.8 table 2-2; S Linux driver; V munix@8e4d7b4:services/player/player.c CARD_IN_MS / CARD_OUT_MS] | `STOCK:V1.7.8` · `DS:RKNANOD-1.8` · `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030012-9 | microSD contacts are all the same length: VDD, GND and signals touch in an order set by how the card enters; the detect switch closes when the card is nearly seated, bouncing for ms; the card needs ≥ 1 ms of stable VDD and 74 clocks before CMD0 | [S microSD mechanics; S SD spec § 6.4.1] | `SPEC:SD-PL-3.01` · `NOTES:research` |
| F.030012-10 | On removal the detect switch may open after the data contacts break or before, depending on the slot | [S] | `NOTES:research` |
| F.030012-11 | File writes go straight through with read-back: the data in flight at a card yank is ≤ 1 transfer (pieces ≤ 64 KiB) plus whatever the card's FTL was moving (MLC / TLC paired pages) | [S storage notes; S FAST'13 power-fault study] | `NOTES:spec-storage` · `NOTES:research` |
| F.030012-12 | A 3.5 mm plug slides past the contacts: tip and ring touch the sleeve spring for ms, shorting an output to ground and the channels to each other; GPIO0_13 changes during the slide; the 4.4 mm jack has no detect the SoC can see | [S jack mechanics; M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` · `NOTES:research` |
| F.030012-13 | The cell is soldered; the protection IC can disconnect it (over-discharge, overcurrent, over-voltage); with VBUS present the system may keep running on the Schottky path with the cell disconnected, and the charger's status may behave oddly [U] | [M photo; D; U] | `BOARD:recon` |

## 3. Derivation
**D1 — USB plugged in, step by step** [D from the circuit of A3.00.05 plus the measurements]: (1) contact: VBUS rises into the
board's input capacitance, possible overshoot; protection in front of the 5 V-rated VBUS ball is board design. (2) power path: VSYS
switches from the cell (through Q1) to VBUS through the Schottky; Q1's gate is pulled off; every regulator sees a +0.5-1 V line
transient. (3) the charger soft-starts; the battery reading lifts by I·R. (4) the ALC5686 boots from VBUS; its USB leg is off
(GPIO0_14 = 1). (5) the SoC sees B-session valid. (6) side effects: the PLAYON pulse (F.030012-4), the 4.5 s silence (F.030012-5). (7)
a computer waits for our D+ pull-up and debounces 100 ms; our controller decides when to connect. (8) no write starts for 100 ms
(C-40; the rising edge adds an inrush step on VSYS).

**D2 — the PLAYON window.** The two observed pulses ran from +4 to +201 ms and from +178 to +375 ms (≈ 197 ms each), so they start by 178 ms
and the latest ended 375 ms after VBUS (until 2027-01-01 this page said "ends by ~572 ms", adding the length to an end). A 300 ms mask
misses the later pulse's tail (300-375 ms); a flat 500 ms mask covers both with 125 ms to spare; a 500 ms window plus a 400 ms minimum duration rejects every observed pulse while a real press that
starts in the window and lasts > 400 ms still counts [D]. The cost of the rule: a real press in the first 500 ms after a plug that is
shorter than 400 ms is lost. Candidate mechanisms and the test live in
[A3.11.03 PLAYON rising by itself after VBUS](../11-power-key-and-latch/03-playon-after-vbus.md) — what could raise the pin.

**D3 — the 4.5 s silence: candidates.** (a) the ALC5686 boots from VBUS and, through one of its GPIOs (GPIO8-11) or its smart hot
unplug logic, asserts a mute (U7's MUTE, the amplifier's shutdown) during its boot: length = its boot time, independent of charger and
battery; also with a computer; (b) a supply transient: VSYS jumps to ≈ V_BUS − 0.4 V and an amplifier / switch with an undervoltage
or pop-guard sequencer restarts its soft start: hundreds of ms more likely than 4.5 s; (c) U7 re-runs its mute-to-on sequence on a
supply change: ~160 ms (its relative, A3.17.02), not 4.5 s. 4.5 s fits (a) best; (a) is weaker since 2027-01-01: the ALC5686 data
sheet gives no multi-second start and its output is deselected while GPIO0_12 = 0, though it could still act through GPIO8-11 [D; the
chip's facts in A3.03.02; M REC:M7b]. T.03.020-B (scope) decides. Until known, the player pauses on VBUS arrival and resumes after
~5 s. Chip-level home: [A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode](../03-alc5686-usb-audio/04-suspend-and-unplug.md)
(the chip's unplug behaviour); link home:
C9.01.07 The 4.5 s silence after USB power arrives (how the kernel covers the silence).

**D4 — USB unplugged.** VBUS decays; the charger stops; VSYS hands over to the cell through Q1 after its gate discharges, with the
body-diode dip (≈ 0.6-0.7 V, 0.1-1 ms, A3.00.05 D7). On a low cell the 3.3 V rail can fall below 2.97 V for that time; with I·R and
the LDO dropout the risk window reaches ~3.9 V, so the write blackout applies at every battery level (C-40). In USB DAC mode the
ALC5686 loses power mid-stream; its pop logic and our mute decide what the jack hears. In mass-storage mode the host sees the device
vanish: a write in flight may be torn on card or flash [D].

**D5 — microSD inserted.** A signal pad touching before GND or VDD is fed through the SoC pull-ups (33-62 kΩ): ≤ 0.1 mA per line,
harmless. If the slot VDD is on, the card's decoupling charges from the 3.3 V rail through the contact: a spike and a **rail dip** on
whatever shares the supply (perhaps the SoC IO and the SD NAND); size [U], on a well-decoupled rail usually tens of mV [D].

**D6 — microSD removed.** A write in flight is torn on the card; the controller may wait for a busy that never ends (DAT0 floating high
through the pull-up = "not busy"; or low = busy forever without a clock). So "timeout + detect open within 200 ms" = removal, not a card
fault [D].

**D7 — headphones.** Plugging shorts outputs for ms (the amplifier's current limit protects it [U]); the listener hears a scratch at the
current volume. Unplugging while playing loud is harmless electrically (the amplifier unloads). Only the 3.5 mm jack's detect exists:
the start-volume cap is the only defence for a 4.4 mm insertion (A3.16.01;
C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — the plug mechanism) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030012-1 | A VBUS rising edge brings four hardware effects software must absorb: (a) a PLAYON pulse of ≈ 197 ms, ending by ≈ 375 ms in the runs measured (working rule C-9: no PLAYON decision for 500 ms unless the high lasts > 400 ms); (b) ≈ 4.5 s of silence on the wired output (cover it, e.g. a pause, unless T.03.020-B finds an avoidable cause); (c) a battery reading lifted by I·R (no decisions from it for ≥ 3 s, then treat it as lifted); (d) a bouncing B-session-valid on a weak charger (debounce before the USB stack starts). How each is covered is a choice (homes: C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press, C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce, C9.01.07 The 4.5 s silence after USB power arrives) | D1-D3 | ~16 B · ~200 B · one timestamp per edge · 0 | a false power-key press; a 4.5 s gap mid-song; wrong battery decisions | WORKING C-9 for (a); SETTLED (forced by F.030012-4 / -5 / -2) for the effects |
| R.030012-2 | On the first low VBUS sample in USB DAC mode: amplifier off (GPIO1_4 = 0) and mute (GPIO2_1 = 1) before anything else; then debounce, then leave the mode (home: C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell) | D4 | 0 · ~20 B · 2 GPIO writes · 0 | a pop at unplug | SETTLED (forced by D4) |
| R.030012-3 | After **either** VBUS edge, at any battery level: no new flash / card write for 100 ms (home: C6.01.08 Write admission and fences) | D1 (8), D4; A3.00.05 D7 | 0 · ~20 B · one timestamp per edge · 0 (a write delayed ≤ 100 ms) | a torn write during the dip | WORKING C-40 |
| R.030012-4 | Card insertion: wait out the contact bounce and ≥ 1 ms of stable VDD + 74 clocks before identification; an internal-flash write during the inrush dip (D5) is at risk. The debounce length (200-500 ms) and a write-free window after the detect edge (e.g. 50 ms) are choices (home: C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up) | D5; F.030012-9 | ~4 B · ~30 B · a debounce timer · 0 | a write during an inrush dip; a failed identification | SETTLED (forced by F.030012-9) |
| R.030012-5 | On a detect-open edge, or any command failure with the detect open: stop the card clock, abort DMA (the FIFO / DMA reset sequence), fail pending requests with "removed", never retry; with the detect still closed, re-identify once (homes: C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences, C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared) | D6 | 0 · ~80 B · a reset sequence per removal · 0 | hangs on a busy that never ends; retries against an empty slot | SETTLED (forced by D6) |
| R.030012-6 | A battery reading near 0 or wildly unstable with VBUS present means "no cell": show it, never calibrate from it (home: C4.04.03 The player cannot measure its own consumption) | F.030012-13 | 0 · ~20 B · one range check per sample · 0 | a bogus calibration; a false low-battery shutdown | SETTLED (forced by F.030012-13) |
| R.030012-7 | A 3.5 mm plug edge shorts the outputs for ms (D7): software must mute within one input-poll period (≤ 10 ms) of the detect edge and stay muted until the detect is stable; the debounce length (stock 0.5 s) and whether to pause (stock pauses) are choices (home: C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request; the plug policy is namix's, D1.00.02) | D7 | ~4 B · ~40 B · one sample per poll · 0 | a scratch at volume; surprise audio on re-plug | SETTLED (forced by F.030012-12) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030012-1 | USB plugged and unplugged within the PLAYON window | two VBUS edges; each restarts its windows | T.03.028-W |
| E.030012-2 | Weak charger: VBUS hovering near the charger's 4.45 V input limit; B-session-valid toggles | debounce it (stock 50 ticks) | — |
| E.030012-3 | Card inserted while the player boots | detect closed at entry: wait the insertion debounce anyway (the card may be ms old) | — |
| E.030012-4 | Card removed during a library scan | R.030012-5; the scan treats "removed" as a normal end | — |
| E.030012-5 | Cell disconnected by protection with VBUS present | the system may run on VBUS; "no cell" state (R.030012-6) | — |
| E.030012-6 | Card inserted while an internal-flash write loop runs | 0 mismatches expected; if not, the write-free window of R.030012-4 grows | T.03.029-W |

## 6. Optimisations
None beyond the windows' lengths: each window trades latency against safety, and the tests under the open questions size them; the lengths are chosen
in the C homes named in § 4.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030012-1 | host-written file data on card / flash | USB unplugged with a host write in flight | FS checks / record CRCs | host retries; FS repair (C6.02.01 FAT32: the update order and its proof) | the write-through policy (C9.03.04 Host writes: write-through (WCE = 0) or write-back, and what can be torn, an open decision) |
| C.030012-2 | card data (≤ 1 transfer + FTL pages) | card yanked mid-write | open-write record, CRCs | — | C9.06.04 The persistent "write open" record per card identity, and the card-identity rule |
| C.030012-3 | an internal-flash sector | the inrush dip at card insertion during a write [U size] | read-back | rewrite | R.030012-4 |

## 8. Protection and security
An electrically hostile card that shorts VDD drags the shared rail; if the slot shares the SoC's IO rail the whole system browns out.
No software defence beyond remembering "a card that causes resets" (count resets within seconds of an insertion; after two, refuse to
identify it until re-insertion), and refusing power only if the slot supply is switchable [U, T.03.040-C] [D]; the card itself keeps
whatever it carries (persistent). A hostile USB host can only power the player through VBUS (A3.00.05 § 8).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Why PLAYON pulses after VBUS | T.03.028-W | no pulse with the internal pull-down on | pulses remain: coupling or a timer circuit | C-9, R.030012-1 (a) |
| Cause of the 4.5 s silence | T.03.020-B | a line held by the ALC5686 (or its supply) for ≈ 4.5 s | a supply dip + a ramp on the amplifier supply | R.030012-1 (b) |
| Card insertion vs internal writes | T.03.029-W | 0 mismatches, 0 resets | a mismatch or a reset | R.030012-4 |
| Cable-pull brown-out at a low cell | T.03.012-W | no reset | a reset | R.030012-3, C-40 |
| Slot VDD switched? | T.03.040-C | not switched | switched | whether a card's supply can be refused (a card that causes resets) |

## 10. Cross-links
- [A3.00.05 Power tree](05-power-tree.md) — the power path behind D1 and D4.
- [A2.20.06 VBUS sensing](../../chip/20-usb-otg/06-vbus-sensing.md) — B-session valid.
- C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — VBUS handling in the link layer.
- C9.01.07 The 4.5 s silence after USB power arrives — covering the 4.5 s silence.
- C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up — the card insertion debounce.
- C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences — what a removal may leave.
- C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press — the PLAYON mask.
- C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — the plug mechanism.
- C10.06.03 Card removal (and insertion) in the middle of a transfer — the fault case of D6.
- C10.06.04 USB attach and detach during writes, updates and DAC mode — the fault cases of D1 / D4.
- [A3.11.03 PLAYON rising by itself after VBUS](../11-power-key-and-latch/03-playon-after-vbus.md) — the pulse's candidate mechanisms.
- [A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md) — the 3.5 mm detect.
- [A3.06.04 microSD slot and card detect](../06-microsd-cards/04-slot-and-detect.md) — the slot.
- R1.01.09 C-9 The PLAYON mask after a VBUS change — the open conflict.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `SPEC:USB-2.0` | USB-IF Universal Serial Bus Specification Revision 2.0 (2000-04-27) with errata, sha256 d39698a3…1f89f61 |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
