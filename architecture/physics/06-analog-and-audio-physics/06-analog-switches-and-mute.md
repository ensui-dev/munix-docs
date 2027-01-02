# A1.06.06 Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make

> A1.06.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does an analog switch do to the signal when it changes state, and what must a kernel do around the two switches on the AP30's
signal paths (U7, the audio source selector with a mute input; U8, the USB data switch)?
**Answer.** An analog switch is a MOSFET pair driven by logic. Changing state (1) injects gate charge into the signal node, a step ΔV = Q/C; (2) opens
both throws for the break-before-make gap, so the output floats; (3) joins two sources whose DC levels differ. A pop-suppressed switch also releases
its mute through an RC (the candidate part: **160 ms** mute-to-on). U7 picks CS43198 or ALC5686 (GPIO0_12) and probably takes the mute (GPIO2_1). U8
routes USB D± (GPIO0_14): break-before-make 0.5-8 ns, over 250× shorter than the 2 µs a host needs to see a disconnect. So: switch audio only while
muted with the amplifier off, allow for the mute ramp, pick the Realtek source only with VBUS, soft-disconnect before flipping U8. GPIO1_4 low is no
mute on the Bluetooth path.
**Status:** switch physics [S]/[D]; U8 facts [V]; U7 facts [S rel]; which line mutes OPEN C-2.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010606-1 | U7, marked `A80Q`: the candidate WSP6580Q is a stereo SPDT audio switch with pop suppression in QFN1826-16L, 3.0-4.5 V; its datasheet was not found and the marking is not proven. (home: [A3.17.01 Unidentified chips and the GPIO2_14 line](../../board/17-unidentified-parts/01-unknown-chips-and-gpio2-14.md)) | [S] distributor text · [U] part identity | WSP6580Q distributor listing |
| F.010606-2 | The relative WSP6582C: select on 60 µs, break-before-make 50 µs, off 60 ns; MUTE input active high with a pull-up; mute-to-on 160 ms with 0.1 µF; on-to-mute 50 ns. Gap: a sister part, not U7; timings of U7 unknown. (home: [A3.17.01 Unidentified chips and the GPIO2_14 line](../../board/17-unidentified-parts/01-unknown-chips-and-gpio2-14.md)) | [S rel: WSP6582C] | WSP6582C datasheet Rev. 1.4 |
| F.010606-3 | GPIO2_1 high silences the wired output while the DAC keeps answering on I2C; it does not silence Bluetooth; it behaves like U7's MUTE input, whose release may be a slow ramp by design (that it is U7's MUTE is an inference). (home: [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md)) | [M REC:M7b 2026-11-30, one unit, room temperature] · [M REC:T36 2026-12-31, one unit] · [D] (MUTE reading) | REC:M7b R1; REC:T36; AP30 hardware notes |
| F.010606-4 | GPIO0_12 selects the source: 0 = the RKNanoD/CS43198 path, 1 = the ALC5686; GPIO0_12 high silences a tone played through the CS43198. (home: [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../../board/00-board/15-analog-audio-chain.md)) | [M REC:M7b 2026-11-30, one unit] | REC:M7b R1 |
| F.010606-5 | U8, marked `7227`: SGM7227 in UTQFN-1.8×1.4-10L is marked exactly `7227` (ordering table); other makers' 7227 parts share the type, so the maker is not proven. Function table: OE = 1 both throws off; OE = 0: S = 0 → HSD1, S = 1 → HSD2 (on the AP30 HSD1 = ALC5686, HSD2 = RKNanoD). (home: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [V] function and marking · [U] maker | SGM7227 DS Rev B.2 p. 4 (function table), ordering table |
| F.010606-6 | SGM7227 at VCC 3.3 V, −40 to +85 °C: tON 20 ns typ (1-35), tOFF 18 ns typ (1-30), break-before-make tD 4 ns typ (0.5-8); VIH ≥ 1.6 V, VIL ≤ 0.3 V; RON 5 Ω typ, 8 Ω max at 25 °C, 9 Ω max over temperature (VCC 3.0 V, 8 mA); −3 dB bandwidth 500 MHz (CL 5 pF); crosstalk −26 dB and off-isolation −51 dB at 250 MHz; charge injection 1.5 pC (1 nF); CON 11 pF typ; ICC ≤ 1 µA; D± leakage with VCC = 0 V ≤ 1 µA; supply 1.8-4.3 V. (home: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [V] | SGM7227 DS Rev B.2 p. 5 (electrical characteristics) |
| F.010606-7 | GPIO0_14 drives S by polarity; at reset the pin is an input with a pull-up reading 1, so a reset hands the USB lines back to the RKNanoD; the loader relies on that state. (home: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [D] (polarity) · [M] loader state | AP30 hardware notes; loader observation |
| F.010606-8 | ALC5686: full scale 0.94 Vrms into 10 kΩ; every rail from VBUS, so it is unpowered without USB; no RESET or ENABLE pin. (home: [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](../../board/03-alc5686-usb-audio/02-pins-reset-power.md)) | [V prelim] | ALC5686-CG DS Rev 0.10 (preliminary) |
| F.010606-9 | CS43198 headphone output: pseudo-differential, 2 Vrms full scale at high gain; click at PDN_HP ± 50 µV typ / ± 100 µV max (A-weighted, TA = +25 °C). (home: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)) | [V] | CS43198 DS1156F2 t3-4 |
| F.010606-10 | With S = 1 the HSD1 leg is off and high-impedance (source off leakage ≤ 1 µA), so the unpowered ALC5686 is not fed from the bus. | [V] + [D] | SGM7227 DS Rev B.2 p. 5 (IHSD1(OFF)) |
| F.010606-11 | A full-speed host sees a disconnect only after SE0 persists for TDDIS = 2-2.5 µs; a high-speed host detects disconnection by the differential envelope (≥ 625 mV) at the end of a start-of-frame packet. | [V] | USB 2.0 § 7.1.7.3, t7-13; § 7.1.7.3 (HS disconnect) |
| F.010606-12 | RKNanoD GPIO at 3.3 V: VOL ≤ 0.4 V, VOH ≥ 2.4 V (no load current stated); at 1.8 V: VOL ≤ 0.45 V, VOH ≥ 1.35 V. The GPIO0 domain voltage on the AP30 is not known. | [V prelim] · [U] domain | RKNanoD DS V1.8 t3-3 (preliminary) |
| F.010606-13 | With a Bluetooth speaker connected: GPIO1_4 low left the speaker nearly silent in one run and still passed the tone at about −52 to −60 dB in another, so it is no mute on that path; with GPIO1_4 low and the DAC turned down nothing of the tone was heard. GPIO2_1 high with GPIO1_4 high: the speaker plays, the headphones are silent. (home: [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md)) | [M REC:T36 2026-12-31, REC:T37B 2027-01-01, one unit, room temperature] | REC:T36; REC:T37B item 2; AP30 hardware notes |
| F.010606-14 | After USB power arrives the headphone output is silent for 4.53-4.59 s with a charger or a computer alike; the state of GPIO0_14 and GPIO1_0 makes no difference. | [M REC:T24 2026-12-27, one unit] | REC:T24 |

## 3. Derivation

### 3.1 Charge injection
When a MOSFET switch turns off or on, part of its channel charge and the gate-overlap capacitance couple the gate swing into the signal node:
ΔV ≈ Q_inj/C_node [S, analog switch texts]. U8 as a worked case (F.010606-6): 1.5 pC into its own 11 pF and a host's ≈ 50 pF gives ≈ 25 mV on D±,
harmless against USB's 0.3 V / 2.8 V single-ended thresholds; into the datasheet's 1 nF it is 1.5 mV. On the audio path a pC-class charge into the
µF-class node behind a coupling capacitor is µV; into a high-impedance node (an op-amp input, or the output floating during break-before-make) it can be
mV [D, orders of magnitude]. It is a step, so it clicks ([A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md): 100 µV ≈ 50 dB SPL on a sensitive IEM): switch only while muted downstream.
*Condition:* the node capacitance; U7's injection charge is unknown (no datasheet).

### 3.2 Break-before-make
Both throws are open for t_BBM, so two sources are never shorted; meanwhile the output floats towards whatever bias holds it [S]. U7's relative: 50 µs;
U8: 0.5-8 ns (F.010606-2, -6). On the audio path a 50 µs float is a step of the output's bias drift, then a step to the new source's DC level [D]. On
USB, 8 ns is ≥ 250× shorter than TDDIS (2 µs, F.010606-11), and a high-speed host samples the envelope only at each start of frame: the switch cannot
signal a detach, so the controller must soft-disconnect first ([A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../04-buses-and-signals/06-usb-hs-fs-signalling.md) § 3.1) [D]. *Condition:* the host follows USB 2.0 § 7.1.7.3.

### 3.3 Source DC mismatch
The CS43198 output is pseudo-differential, referred to its REF; the ALC5686 output (0.94 Vrms full scale) has its own bias (F.010606-8, -9). With the
ALC5686 unpowered (no VBUS) its outputs sit near ground: selecting it joins the amplifier's input to an unpowered chip: silence and possibly a DC
step, and the switch's own signal pins above an unpowered chip's rail can back-feed it ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md)) [D].

### 3.4 Pop-suppressed mute and its ramp
A pop-suppressed switch releases mute through an RC (0.1 µF → 160 ms, F.010606-2): the output fades in by design. Audio expected right after unmute is
attenuated for ≈ 0.1-0.2 s; a sequence must unmute before the first audible sample, not at it [D]. *Condition:* U7 behaves like its relative; measured
by T.01.613-B.

### 3.5 Logic levels at the switch's control inputs
A CMOS input driven by a CMOS output draws ≤ 1 µA (F.010606-6), so the real output low is a few mV; but the datasheet corners do not close: at 3.3 V the
SoC guarantees only VOL ≤ 0.4 V while SGM7227 needs VIL ≤ 0.3 V; if the GPIO0 domain runs at 1.8 V, VOH ≥ 1.35 V does not meet VIH ≥ 1.6 V either
(F.010606-12) [D]. So whether GPIO0_14 drives S directly, through a level shifter, or from another domain matters for a worst-case proof; the measured
behaviour (the switch follows GPIO0_14 on the stock hand-over) shows it works on one unit at room temperature [D from AP30 notes]. The pull-up state
at reset reads 1 at the pin's domain voltage, which meets VIH at 3.3 V and at 1.8 V (1.8 > 1.6 V).

### 3.6 The audio switch sequence
Preconditions for moving GPIO0_12: muted downstream and the amplifier off (the two lines under C-2: GPIO2_1 mutes the wired output; GPIO1_4 low
silences it too but not the Bluetooth path, F.010606-13); then move GPIO0_12; power the CS43198 down before deselecting it (no point keeping 8-14 mA);
select the Realtek only with VBUS present; unmute last with the ramp allowed for [D]. The amplifier's line stays high while Bluetooth plays (C-28).

### 3.7 The USB switch sequence
Soft-disconnect (D+ pull-up and high-speed terminations off) → wait until the host has seen the detach (SE0 > 2.5 µs, then the host's own handling:
ms) → flip GPIO0_14 → the other chip attaches; reverse for the return. Never toggle S with the RKNanoD's pull-up on: at full speed the host sees the
device change identity without a disconnect [D from F.010606-11].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010606-1 | Moving the audio source select (GPIO0_12) joins two DC levels and floats the output for up to 50 µs: it may change only while the path downstream is muted and the amplifier is off. The sequence: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier; the USB DAC hand-over: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back. | § 3.1-3.3 | RAM 0 · code ≈ 20 B (line order) [D] · cycles ≈ 3 GPIO stores (≈ 2 pclk each) per switch · battery 0 | a step at the jack (pop) | WORKING (C-2 for which line mutes) |
| R.010606-2 | The ALC5686 is unpowered without VBUS: its source may be selected only with VBUS present and the path muted. The choice of when: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back. | § 3.3; F.010606-8 | RAM 0 · code ≈ 10 B (one VBUS test) · cycles ≈ 2 pclk (one GPIO read) per switch · battery 0 | DC step; silence; back-feeding an unpowered chip | SETTLED (forced by F.010606-8, F.010606-4) |
| R.010606-3 | A pop-suppressed mute fades in over ≈ 160 ms (relative part): audible audio may be expected only after the ramp. The wait: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0; up to 160 ms of start latency [S rel] | the first 0.1-0.2 s attenuated | WORKING (T.01.613-B) |
| R.010606-4 | U8's break-before-make (≤ 8 ns) is invisible to a host (TDDIS ≥ 2 µs): the controller must soft-disconnect and wait for the host's detach before S changes, and S must never change with the RKNanoD's pull-up on. The hand-over: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back. | § 3.2, § 3.7 | RAM 0 · code ≈ 20 B · cycles ≈ 0 (a wait of ≥ 2.5 µs plus the host's ms) · battery 0 | the host sees a changed device without a detach | SETTLED (forced by F.010606-6, F.010606-11) |
| R.010606-5 | Recovery over USB needs the RKNanoD on the USB lines after any reset, which the reset pull-up on GPIO0_14 provides: nothing may replace that default (no external pull-down, no early drive low before the loader's check). The pin list: C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode. | F.010606-7 | RAM 0 · code 0 · cycles 0 · battery: pull-up current only while driven low (≈ 79 µA typ at 3.3 V) | recovery over USB impossible after a reset | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010606-1 | USB plugged in while the Realtek source is selected without VBUS | a forbidden state; never entered (R.010606-2) | — |
| E.010606-2 | ESD flips the GPIO0_12 or GPIO0_14 mux to another function | source switching at a clock rate / USB lines flipping: pin scrub and rewrite | — |
| E.010606-3 | The switch's supply is absent (brown-out of its rail) | U8: D± leak ≤ 1 µA with VCC = 0 (F.010606-6): the lines float, the host sees a disconnect; U7: unknown | — |
| E.010606-4 | USB power arrives: 4.5 s of silence whatever GPIO0_14 and GPIO1_0 do (F.010606-14) | pause on VBUS, resume after ≈ 5 s | T.01.606-B |
| E.010606-5 | Bluetooth plays and a fault path drops GPIO1_4 to silence | the speaker still gets the tone at about −52 to −60 dB (F.010606-13): silence the Bluetooth path in the samples and by the module's own gate, not by GPIO1_4 | — |
| E.010606-6 | GPIO0_14 driven low at a worst-case VOL (0.4 V) against VIL 0.3 V | not guaranteed by the sheets (§ 3.5); in practice a CMOS input load keeps VOL at mV | T.A1.005-W |

## 6. Optimisations

None: the switches have no power lever the SoC controls (their supply is not switched by a GPIO [U]), and the sequences above are already the minimum.

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010606-1 | audio path state | a stray GPIO/GRF write on GPIO0_12 / GPIO2_1 | pin scrub | rewrite | [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) R.010408-4 |
| C.010606-2 | USB routing | a stray write on GPIO0_14 | pin scrub; host disconnect | rewrite, re-attach | [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) R.010408-4 |

## 8. Protection and security

GPIO0_12, GPIO0_14 and GPIO2_1 are safety pins (audio path, recovery path): only the kernel writes them, and it scrubs them (C10.05.03 Configuration scrubbing). A hostile
native writer could route USB to the ALC5686, denying recovery over USB until the next reset (the reset pull-up restores it: not persistent), or unmute
bursts (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the defence is the checker/VM boundary (C11.03.01 Audio files).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is GPIO2_1 U7's MUTE, and which outputs does it mute? | T.01.612-C: continuity GPIO2_1 ↔ U7 MUTE (unpowered board, multimeter) | GPIO2_1 reaches U7's MUTE input | it reaches something else | C-2 |
| U7's mute-to-on ramp on this board | T.01.613-B: tone playing, unmute, record the output envelope | a 0.1-0.2 s ramp | instant | R.010606-3's wait |
| Cause of the 4.5 s USB silence | T.01.606-B: scope the amplifier enable and U7's mute during USB insertion | a mute held for the ALC5686's boot time | a short dip and ramp (a supply transient) | E.010606-4 |
| GPIO0 domain voltage and the drive of S (direct or shifted) | T.A1.005-W (new): trace GPIO0_14 to U8 S and measure its high and low levels with the pin driven | 3.3 V domain, direct drive, VOL < 50 mV | 1.8 V domain or VOL near 0.3 V | § 3.5 worst-case margin |

## 10. Cross-links

- **Up:** [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md) — a step at the jack is a click; 100 µV ≈ 50 dB SPL on a sensitive IEM; [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../04-buses-and-signals/06-usb-hs-fs-signalling.md) — full- and high-speed signalling and
  how a host detects attach and detach; [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md) — a pin driven above an unpowered chip's rail feeds it through its ESD diode.
- **Down:** [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) — U8's part, marking and pins on this board; [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) — the amplifier enable and the mute line as measured;
  [A3.17.01 Unidentified chips and the GPIO2_14 line](../../board/17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — U7's unproven identity and its relative; C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the USB DAC hand-over sequence built on R.010606-1/-2/-4; C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode —
  pins the kernel never touches (GPIO0_14); C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — holding the analogue path during switches, with the mute ramp.
- **Sideways:** R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — conflict C-2 (which line mutes; GPIO1_4 low is no mute on the Bluetooth path); R1.01.28 C-28 The analog path while Bluetooth or USB DAC mode plays — conflict C-28 (the
  amplifier stays on during Bluetooth and USB DAC mode); [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../../board/00-board/15-analog-audio-chain.md) — the analogue chain from the DACs to the jacks; C10.05.03 Configuration scrubbing —
  scrubbing safety pins.

## 11. Sources

- SGM7227 DS Rev B.2 (SG Micro, April 2024) pp. 4-5; USB 2.0 Specification § 7.1.7.3, t7-13; RKNanoD DS V1.8 t3-3 (preliminary); ALC5686-CG DS Rev 0.10
  (preliminary); CS43198 DS1156F2 t3-4; WSP6582C datasheet Rev. 1.4 ([S rel]); WSP6580Q distributor listing ([S]); analog switch texts on charge
  injection ([S]); REC:M7b, REC:T24, REC:T36 (munix test record T36, munix docs/t36.md), REC:T37B (the second build of T37; public record: the munix test record T37, munix docs/t37.md); munix@8e4d7b4 boards/ap30/board.toml, services/power/plug.c, services/player/player.c.
