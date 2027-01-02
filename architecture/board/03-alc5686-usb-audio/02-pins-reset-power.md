# A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)

> A3.03.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how can the RKNanoD start, stop or reset the ALC5686, and where does its power come from?
**Answer:** it cannot: the 48-pin list has **no RESET, ENABLE or mode pin**. Every rail comes from pin 44 (VBUS, 3.0-5.5 V) through an
internal 3.3 V LDO and a 1.8-2.0 V buck. If pin 44 is wired to USB VBUS (probable, unproven), the chip runs whenever a cable is in, in
every mode, and is unpowered without one; only removing VBUS resets it. GPIO0_12 is therefore not a Realtek enable (it is the analog
source select). Start-up time and supply current are not in the data sheet. The 4.5 s of silence when USB power arrives (REC:T24) is not
explained by this chip on present evidence.
**Status:** the pin facts SETTLED (forced by F.030302-1, F.030302-2); pin 44's net WORKING (VBUS) until T.03.039-C; GPIO1_0 in the mode
waits on an open decision (the DAC-mode exception, open).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030302-1 | The 48-pin list (plus the exposed pad, pin 49 = digital ground) has no RESET, ENABLE or mode pin | [V prelim DS:ALC5686-R0.10 Fig. 5 (p. 10), Tables 1-4 (pp. 11-13)] | `DS:ALC5686-R0.10` |
| F.030302-2 | VBUS (pin 44) is the power source of every rail: 3.0-5.5 V (typ. 5.0 V; 5 V with 3.5 % duty bouncing to 7 V is acceptable); an internal LDO makes DV33 = 3.3 V (pin 35) and an internal buck makes VOUT_SWR = 1.8-2.0 V (pin 40; 200 mA, > 80 % efficient at 100 µA, up to 85 %); the core, analog, charge-pump and headphone rails (1.6-1.98 V) come from these | [V prelim DS:ALC5686-R0.10 § 3 (p. 3), Table 4 (p. 13), Table 5 notes 1-2 and Table 6 (p. 16)] | `DS:ALC5686-R0.10` |
| F.030302-3 | Whether the board feeds pin 44 from USB VBUS or from the battery rail is unknown; pin 44 is the 10th lead from the right on the upper edge in the reference board photo (pin 35 rightmost) | [U; M photo orientation] | `BOARD:recon` |
| F.030302-4 | U21 beside pin 43 (SW, the buck's switch/feedback node) fits the buck converter's inductor | [M photo; V prelim DS:ALC5686-R0.10 Table 3 (p. 12); D] | `BOARD:recon` · `DS:ALC5686-R0.10` |
| F.030302-5 | Supply current while playing is not in the data sheet; its "VBUS < 100 µA" is only for a USB-to-3.5 mm dongle with the jack unplugged and must not be used for this board | [U; V prelim DS:ALC5686-R0.10 § 3 (p. 3)] | `DS:ALC5686-R0.10` |
| F.030302-6 | The start-up time from VBUS to enumeration is not in the data sheet | [U; V prelim DS:ALC5686-R0.10, absence] | `DS:ALC5686-R0.10` |
| F.030302-7 | Reviewers say USB DAC mode drains the battery; the amplifier, the SoC and the screen would explain that alone | [S reviews; D] | `NOTES:research` |
| F.030302-8 | The headphone output goes silent for 4.53-4.59 s after USB power arrives (charger or computer, no data), with I2S, the DAC and its I2C running and no DAC error; GPIO0_14 and GPIO1_0 high or low make no difference; unplugging is silent | [M REC:T24 2026-12-27] | `REC:T24` · `NOTES:research` |
| F.030302-9 | The data sheet gives no reason for a 4-5 s start, and the ALC5686's audio output is deselected while GPIO0_12 = 0; it could still act through one of its GPIO8-11 pins (their use is its firmware's) | [V prelim DS:ALC5686-R0.10 Table 1 (p. 11), absence; D] | `DS:ALC5686-R0.10` |
| F.030302-10 | Its USB pins reach the connector only through U8's HSD1 leg (inferred); with GPIO0_14 = 1 that leg is off and high-impedance, so the unpowered ALC5686 is not fed from the bus | [D from F.030305-3, F.030305-14 (A3.18.01) and F.030305-6 (A3.03.05)] | `DS:SGM7227-B.2` · `BOARD:recon` |
| F.030302-11 | With GPIO0_12 = 1 and no VBUS, U7 connects the amplifier input to the outputs of an unpowered chip: silence, possibly a DC offset step at the switch (U7's side: A3.17.02 D4) | [D] | `NOTES:research` |
| F.030302-12 | The kernel cannot reset the chip; only VBUS removal does | [D from F.030302-1, F.030302-2] | `DS:ALC5686-R0.10` |
| F.030302-13 | Stock forces GPIO1_0 = 0 in DAC mode and charging stops there ("full" is never reported); the reason is not found. The kernel's board file lists GPIO1_0 as never-touch "charge control" | [V stock V1.7.8; M charging stops (stock); V munix@8e4d7b4:boards/ap30/board.toml (board.never_touch)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `NOTES:research` |

## 3. Derivation
**D1. What "no reset pin" forces.** A hung ALC5686 (its own firmware) can be recovered only by VBUS removal: "unplug to recover" [D from
F.030302-1, F.030302-12]. Software on the RKNanoD must never assume a fresh Realtek state on entering DAC mode; the chip may have been
running since the cable went in [D]. Condition: pin 44 on VBUS (F.030302-3); on the battery rail it would never restart at all short of a
battery disconnect.

**D2. The 4.5 s silence — candidates.** (a) The ALC5686 boots from VBUS and asserts a mute somewhere (U7's MUTE, the amplifier's enable)
through a GPIO or its "smart hot unplug" logic: predicts a fixed length independent of charger and battery; it also happens with a
computer [M REC:T24]. (b) A supply transient: the system rail jumps from V_bat to ≈ V_BUS − 0.4 V and an under-voltage / pop-guard
sequencer restarts its soft-start: predicts a dip plus a ramp of hundreds of ms, not 4.5 s. (c) U7 re-runs its mute-to-on sequence on a
supply change: ~160 ms (relative's figure). 4.5 s fits (a) best [D]; the data sheet gives no reason for (a) (F.030302-9), so the suspicion
is weak [D]. Only a scope settles it (T.03.020-B). Condition: REC:T24 is one unit, one run per source; the lengths are by ear plus
reaction time.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030302-1 | Software that selects the Realtek source (GPIO0_12 = 1) must do it only with VBUS present and the output silenced (amplifier off, or muted) | F.030302-11 | 0 · 0 · ordering only · 0 | a DC step at the switch; silence | WORKING |
| R.030302-2 | No software on the RKNanoD may wait on the ALC5686 or try to restart it: a hung chip recovers only by VBUS removal, so the mode must always be leavable from the RKNanoD side (how the exit is offered: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D1 | 0 · 0 · 0 · 0 | a player stuck in a mode it cannot end | WORKING |
| R.030302-3 | The wired output is silent for ≈ 4.5 s after USB power arrives, whatever the source: audio played in that window is lost until T.03.020-B explains it (what the player does about it: C9.01.07 The 4.5 s silence after USB power arrives) | F.030302-8 | ≈ 40 B RAM [E] · ≈ 0.5 KB code [E] · one VBUS read per loop · 0 | 4.5 s of silence mid-song that looks like a fault | WORKING |
| R.030302-4 | GPIO1_0 keeps stock's level (0 in DAC mode, 1 with VBUS otherwise) until its role is measured (T.03.250-B); changing it needs the board file's never-touch exception (open decision) | F.030302-13 | 0 · 0 · 0 · 0 | unknown effect on charging | an open decision |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030302-1 | Cable in, not in DAC mode | the chip runs (if pin 44 = VBUS) without data lines; nothing to do; its output is deselected | T.03.039-C |
| E.030302-2 | Player rebooting with USB present | GPIO0_12 reads 1 at reset (Realtek path selected) while the amplifier is off: silent | none |
| E.030302-3 | Charging wanted in DAC mode | unknown (stock suppresses it) | T.03.250-B |

## 6. Optimisations
None: the chip's power is VBUS's (if pin 44 = VBUS), not the battery's; battery savings in DAC mode come from the RKNanoD's side (screen
off, lowest clock, core B and its power domain off), which the power-state documents price.

## 7. Corruption modes
None on our side: its flash and state are unreachable from the RKNanoD.

## 8. Protection and security
No control path from the SoC: attacker class K3 cannot touch the chip itself, only switch the USB lines (GPIO0_14) and the audio source
(GPIO0_12). See [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md). Persistence: none on our side; the
chip's own state ends with VBUS.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Pin 44 on VBUS or on the battery rail | T.03.039-C | VBUS | the battery rail (then it drains the cell without VBUS: check for a switch) | F.030302-3, energy |
| Cause of the 4.5 s silence | T.03.020-B | a line held ≈ 4.5 s by the ALC5686 or its supply | a supply dip and ramp (b) | R.030302-3 |
| GPIO1_0's role | T.03.250-B | cell ≈ 3.7 V, charger on, GPIO1_0 1 then 0 for 30 s each with a USB meter: a clean current change → a charge line | no change → not a charge line | R.030302-4 (needs the DAC-mode exception, open decision) |
| Start-up time from VBUS to enumeration; supply current while playing | T.03.131-D (timestamps of the enumeration) and T.03.039-C (current once pin 44 is known) | enumeration within ~2 s of the switch; current unknown | — | F.030302-5, F.030302-6 |

## 10. Cross-links
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — the board's rails and where VBUS goes.
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — back-powering across the chips' boundaries, including the unpowered USB chip.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — what a USB plug or unplug does to the board.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the source select and what an unpowered input means at the switch.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the off leg's high impedance and power-off protection.
- [A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode](04-suspend-and-unplug.md) — what the loss of VBUS means while the chip plays.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) — which line hands the USB pair to this chip.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the entry and exit steps of USB DAC mode.
- C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode — the never-touch rule for GPIO0_14 / GPIO1_0 and its DAC-mode exception.
- C9.01.07 The 4.5 s silence after USB power arrives — what the player does with the 4.5 s of silence.
- C10.05.02 Faults of the other chips, each on its own — how chip faults the kernel cannot reset are handled.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
