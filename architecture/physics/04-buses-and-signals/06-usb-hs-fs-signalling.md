# A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations

> A1.04.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does the USB 2.0 electrical layer tell a device kernel about presence, speed and timing, and what does an analog switch in
the D+/D− path change?
**Answer.** At full speed a device is present because it pulls D+ up (1.5 kΩ); at high speed the pull-up is off and both ends terminate 45 Ω
to ground, so a HS host sees a device leave only through its disconnect envelope detector: a device that stops answering while still
terminated looks **present but dead** and is reset again and again. So every "stop" is a soft-disconnect, never silence. The SGM7227-class
switch (R_ON ≤ 9 Ω over temperature, 500 MHz) raises the HS amplitude to ≤ 436 mV against a 440 mV limit (**4 mV of margin**) and slows edges
(0.86 ns of a 2.083 ns unit interval), which is why stock's lowest amplitude trim and its pre-emphasis must be kept. Bulk and control
transfers cannot lose data to a slow device (NAK/retry), so the USB interrupt is not hard real-time.
**Status:** USB law [V USB2.0]; board facts (CC Rd, pair wiring) [U]; constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010406-1 | Chain: USB-C J2 (16-pin, USB 2.0 only) → TVS `88` D13-D15, U10 `mBJ3H` [U role], U22 [U role] → U8 `7227` DPDT switch (S = GPIO0_14: 1 → RKNanoD, 0 → ALC5686) → RKNanoD USB PHY (UTMI+ level 3, 16-bit, 30 MHz) → DWC2-class OTG controller in device mode, base 0x60080000, IRQ 5. (homes: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md), [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md)) | [M photo] / [U] / [V] / [M REC:M13a] | board photographs; RKNanoD TRM V1.0 § 14.2.2, GRF_UOC_CON0; REC:M13a |
| F.010406-2 | Full speed (12 Mb/s): voltage mode, 28-44 Ω drivers, J/K/SE0; device pull-up 1.5 kΩ on D+ to 3.0-3.6 V; host pull-downs 15 kΩ on both lines. | [V] | USB 2.0 § 7.1.2, § 7.1.5 |
| F.010406-3 | High speed (480 Mb/s ± 500 ppm): current mode, 17.78 mA steered into D+ or D−, 45 Ω termination to ground at both ends; 400 mV differential nominal, 360-440 mV at the transmitter; unit interval 2.083 ns; squelch ≤ 100 mV indicated, ≥ 150 mV not; a HS edge may be as fast as 500 ps. | [V] | USB 2.0 § 7.1.1.3, § 7.1.7.2, § 7.1.11, t7-3, t7-8 |
| F.010406-4 | Attach: the device pulls D+ high and the host sees J. The controller's soft-disconnect bit (DCTL.SftDiscon) removes the pull-up; PHY OPMODE 01 (non-driving) also disables it. | [V] | USB 2.0 § 7.1.7.3; RKNanoD TRM V1.0 § 14.3 step 2 |
| F.010406-5 | Switch (SGM7227): R_ON 5 Ω typ, 8 Ω max at 25 °C, 9 Ω max at −40…85 °C (VCC 3.0 V, 8 mA); −3 dB bandwidth 500 MHz (CL 5 pF); break-before-make 0.5 / 4 / 8 ns; t_ON 20 ns typ (35 max), t_OFF 18 ns typ (30 max); VIH ≥ 1.6 V, VIL ≤ 0.3 V; power-off leakage on D± ≤ 1 µA. (home: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [V] | SGM7227 DS Rev B.2 p. 4 |
| F.010406-6 | One unit enumerates at HS through the switch and moved gigabytes without errors. | [M REC:M13a 2026-12-21/22 R1/R2, one unit, room temperature] | REC:M13a |
| F.010406-7 | Stock writes `hs_eye_height[2:0] = 000` (lowest) in GRF_USBPHY_CON1 and `hs_eye_diag_adjust = 100` (pre-emphasis in the non-chirp state) in GRF_USBPHY_CON0. | [V stock V1.7.8 code] / [V] field names | stock firmware (analysed); RKNanoD TRM V1.0 ch. 4 GRF_USBPHY_CON0/1 |
| F.010406-8 | Type-C: a sink presents Rd = 5.1 kΩ on CC; a Type-C source keeps VBUS at vSafe0V until it sees Rd; an A-to-C cable carries Rp 56 kΩ and VBUS is always on. Advertised current by the CC voltage at Rd: 0.25-0.61 V default, 0.70-1.16 V 1.5 A, 1.31-2.04 V 3.0 A. Whether the AP30 has Rd is unknown; the SoC cannot read CC. | [S] (Type-C spec not read first-hand) / [U] board | USB Type-C Cable and Connector Specification 2.x § 4.5.1.2, § 4.11, § 4.11.3 |
| F.010406-9 | No 5 V output (no boost, no VBUS switch seen): host mode cannot power a device. | [M photo] | board photographs |
| F.010406-10 | Timing constants (device side): host attach debounce ≥ 100 ms; bus reset SE0 ≥ 10 ms, recognised after > 2.5 µs; a HS device reverts to FS after 3.0-3.125 ms idle and checks SE0/J; chirp K 1.0-7.0 ms after reset detection; reset recovery 10 ms; SetAddress 2 ms; a standard request without data 50 ms; with data 500 ms per packet, status 50 ms; suspend current within 10 ms of idle; resume K ≥ 20 ms, usable 10 ms after; SETUP always ACKed. | [V] | USB 2.0 § 7.1.7.3-7.1.7.7, § 8.5.3, § 9.2.6.2-9.2.6.4 |
| F.010406-11 | UART0 over the USB pins (PHY bypass): with `otgdisable0`, `bypassdmen0`, `bypasssel0` set, the D− driver transmits uart0_sout and the D+ single-ended receiver gives uart0_sin; entry: OTG disable, OPMODE 01, COMMONONN = 1, PHY suspend, then bypass select; exit in reverse after "no activity on the USB". (home: [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md)) | [V] | RKNanoD TRM V1.0 § 14.3 |
| F.010406-12 | A low-speed device's attach signature is D− pulled up. | [V] | USB 2.0 § 7.1.5.1 |

## 3. Derivation

### 3.1 Presence is the pull-up
At FS the host sees the device by the D+ pull-up (F.010406-2, F.010406-4). At HS the pull-up is off and the host detects a disconnect by the
envelope detector, not by a level. A HS device that merely stops responding stays terminated: the host sees "present but dead", resets,
retries, then disables it after its error budget. So **stop = soft-disconnect**, and every hand-over of the lines (USB DAC mode, UART0
bypass, reboot) starts with it [D from F.010406-3, F.010406-4].

### 3.2 Amplitude with the switch
V = I·(45 ∥ (45 + R_ON)). R_ON = 0 → 400 mV; R_ON = 5 → 17.78 mA × 23.7 Ω = 421 mV; R_ON = 8 (25 °C max) → 17.78 × 24.3 = 433 mV; R_ON = 9 (max over
temperature) → 17.78 × 24.5 = **436 mV** vs the 440 mV limit: 4 mV of margin [D from F.010406-3, F.010406-5]. A raised amplitude trim could
leave the eye mask.

### 3.3 Reflection
Line 90 Ω differential = 45 Ω per side; device end 45 + R_ON = 50-54 Ω: Γ = (54 − 45)/(54 + 45) = 0.09 at worst → 36 mV of a 400 mV edge,
under the 100-150 mV squelch (it cannot fake activity) but it eats eye height [D].

### 3.4 Rise time and pre-emphasis
The switch alone: t_r = 0.35/BW = 0.70 ns; in series with a 500 ps edge (root-sum-square) √(0.5² + 0.7²) = 0.86 ns = 41 % of the unit interval
[D]. Pre-emphasis boosts the first bit after a transition and compensates this low-pass: the reason for stock's setting (F.010406-7).

### 3.5 Theorem: bulk and control transfers cannot lose data to a slow device
*Statement.* For every bulk and control transfer the device's response time affects only throughput and host-side timeouts, never data
integrity. *Basis* [V USB 2.0 § 8.4.6, § 8.5]: a device not ready answers IN/OUT with NAK (HS OUT: NYET/PING) and the host retries without
limit within the transfer. *Assumption:* the device never ACKs a packet it has not stored (the controller ACKs OUT only with FIFO space) [V
USB 2.0 for the handshake; S for this controller's behaviour, from the IP family]. *Breaks if:* (a) software discards a packet it already took
(a bug, not timing); (b) the transfer is isochronous (no handshake). A full RX FIFO makes the controller NAK. *Consequence:* the USB device
interrupt is not a hard real-time source (except isochronous); it can run below audio.

### 3.6 Timing obligations translated to the kernel
From F.010406-10 [D]: debounce VBUS 100 ms before the pull-up (the data pins are mated by then); a task-level SETUP handler within 50 ms; EP0
IN data from RAM, never from a storage read (500 ms per packet); the address written before the status stage (2 ms); the controller reserves
RX FIFO space for SETUPs (always ACK); a PHY clock not yet stable fails the chirp (stock waits 10 ms after PHY power-up [V stock code]); if the
controller clock was gated it must be back within 20 ms of resume signalling. Suspend current within 10 ms is not achievable on the AP30 while
the charger draws from VBUS (C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower)).

### 3.7 UART0 bypass hazards
D− driven high with D+ low is a low-speed attach (F.010406-12): a real host debounces, then drives SE0 for 10 ms; its 28-44 Ω FS driver fights
our D− pad: I ≈ 3.3 V / (≈ 40 + R_pad) ≈ tens of mA [D, R_pad U]: far outside normal operation, it stresses both pads. So the bypass is safe
only with VBUS absent (no host without VBUS) and GPIO0_14 = 1 (else the console goes into the ALC5686), and it must be left at once if VBUS
appears, before the host's 100 ms debounce ends. It is also a console on the connector (§ 8), so it belongs only in builds marked for
development. 115,200-1.5 MBd through a 500 MHz switch is trivially within bandwidth.

### 3.8 ESD at the connector
A discharge on the shell: ns of hundreds of mA into the clamp and ground plane; a residual spike on D± and ground bounce. Seen as a bit error
(retried by the host, § 3.5), a false SE0 > 2.5 µs (a spurious bus reset: the class must accept a reset at any moment), or a VBUS glitch (a
false VBUS-lost edge: debounce the "lost" side). Worst case latch-up or an SoC reset ([A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../05-esd-latchup-emc/02-latch-up.md)). Duty: every USB state is re-enterable
from "detached" [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010406-1 | Every detach, hand-over or reboot starts with a soft-disconnect; never "go silent" while terminated. The hand-over: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back. | § 3.1 | RAM 0 · code ≈ 10 B · cycles: one read-modify-write of DCTL on the controller's AHB slave (a few hclk; the controller is not on APB, A2.20.01 F.022001-1) per hand-over · battery 0 | host reset loops; the device disabled by the host | SETTLED (forced by F.010406-3, F.010406-4) |
| R.010406-2 | HS amplitude never above the stock trim; stock pre-emphasis and bias kept (4 mV of amplitude margin, 41 % of the unit interval in the switch). The setting: C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass, [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md). | § 3.2-3.4 | RAM 0 · code 0 · cycles 0 · battery 0 | eye-mask failure, link errors | SETTLED (forced by F.010406-3, F.010406-5) |
| R.010406-3 | The UART0 bypass drives D− into a possible host driver and exposes a console on the connector: it is allowed only with VBUS absent and GPIO0_14 = 1, must be left within 100 ms of VBUS appearing, and only in a build marked development-only (never in a product image). The marking and the check: C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass, C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module. | § 3.7; F.010406-11, F.010406-12 | RAM 0 · code ≈ 60 B (VBUS check + exit path) [D] · cycles: one VBUS check per poll · battery 0 | pad fight of tens of mA with a host's driver; a console open on a product | OPEN C-57 |
| R.010406-4 | There is no 5 V output and no CC controller: the host role is a board question first; no kernel work on it until the board tests answer. | F.010406-8, F.010406-9 | RAM 0 · code 0 · cycles 0 · battery 0 | effort on an impossible feature | SETTLED (forced by F.010406-9) |
| R.010406-5 | Every USB state is re-enterable from "detached"; a bus reset is accepted at any moment, mid-transfer. The state machine: C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset. | § 3.8 | RAM 0 · code ≈ 0 (a state-machine property) · cycles 0 · battery 0 | a stuck class state after ESD or a glitch | SETTLED (forced by F.010406-10) |
| R.010406-6 | The USB interrupt need not be hard real-time (§ 3.5); EP0 data never waits on storage (500 ms per packet). The priority: C3.01.01 The priority table (one table for both cores). | § 3.5-3.6 | RAM ≈ 64 B (EP0 data from RAM) [D] · code 0 · cycles 0 · battery 0 | audio deadline misses for no integrity gain; a failed control transfer | SETTLED (forced by F.010406-10 + § 3.5) |
| R.010406-7 | Plug classification (host vs charger) is never cached across replugs (one-pair wiring would flip it with plug orientation). The classifier: C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on. | F.010406-8; § 3.1 | RAM 0 · code 0 · cycles 0 · battery 0 | a host treated as a charger after the plug is flipped | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010406-1 | Cable in, data pins mate after VBUS | 100 ms VBUS debounce before the pull-up | — |
| E.010406-2 | Cable pulled slowly: data breaks before VBUS | suspend-then-VBUS-lost within 50 ms = unplug, not suspend | — |
| E.010406-3 | Power-only cable | classified "charger", revisable | — |
| E.010406-4 | One data pair wired | classification not cached (C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on) | T.01.415-D |
| E.010406-5 | Long or poor cable: chirp fails, FS fall-back | class works at FS (bulk MPS 64, other-speed descriptors) | — |
| E.010406-6 | A bus-powered hub gives 100 mA per port | bMaxPower > 100 mA fails configuration there (C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower)) | — |
| E.010406-7 | ESD on the shell | spurious reset or CRC errors; the host retries | — |
| E.010406-8 | A weak host port sags under charger current | B-session valid stays (threshold ≤ 4.0 V): no false unplug | — |
| E.010406-9 | C-to-C charger with no Rd on the board | VBUS never appears; documentation only | T.01.416-D |
| E.010406-10 | Switch S toggled with the SoC's pull-up on | never: soft-disconnect first | — |
| E.010406-11 | Switch supply absent (brown-out of its rail) | the host sees a disconnect and re-enumerates later; no software signal | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010406-1 | A VBUS debounce of exactly the host's 100 ms, not more | faster attach (every ms above 100 is pure delay) [D] | RAM 0 · code 0 · cycles 0 · battery 0 | C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce | WORKING |
| O.010406-2 | USB interrupt below audio | no audio cost from USB bursts [D from § 3.5] | RAM 0 · code 0 · cycles 0 · battery 0 | C3.01.01 The priority table (one table for both cores) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010406-1 | a packet on the wire | a bit error (ESD, marginal eye) | CRC/PID check in hardware | host retry (bulk/control) | R.010406-2 |
| C.010406-2 | data the host thinks stored | software drops an OUT packet after the ACK | none on the wire | none | never ACK before storing; the write-through question in C9.03.04 Host writes: write-through (WCE = 0) or write-back, and what can be torn |
| C.010406-3 | enumeration state | a spurious bus reset mid-transfer | the controller's reset interrupt | class back to its default state | R.010406-5 |

## 8. Protection and security

The USB cable is an attack surface (C11.03.08 USB host as a hostile input (and the player as a hostile device)): every byte from the host is hostile. Electrically: the UART0 bypass exposes a console on
the connector (R.010406-3, C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module); the vendor reboot command is a protocol matter (C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button). The switch gives no isolation once
GPIO0_14 points at the RKNanoD. Residual: none at this layer beyond physical access. Persistence: none in the electrical layer.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Are both D± pairs wired? | T.01.415-D: enumerate in both plug orientations | works both ways | only one | the weight of R.010406-7 |
| Does the board present Rd on CC? | T.01.416-D: plug a C-to-C charger / a computer's C port | charges and enumerates | 0 V, nothing | user-facing text; charging with C-to-C |

## 10. Cross-links

- **Up:** [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](03-signal-integrity.md) — the rise-time sum and reflection through the switch; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) — pad
  drivers and pulls.
- **Down:** C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass — the connector, the switch select and the PHY settings; C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — VBUS debounce and classification;
  C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the hand-over to the USB audio chip with a soft-disconnect first; [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) — the PHY, its suspend and the UART0 bypass
  bits; [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) — the switch chip's datasheet facts.
- **Sideways:** [A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](05-uart-electrical.md) — the UART the bypass carries; [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md) — ESD at the connector.

## 11. Sources

- Universal Serial Bus Specification Revision 2.0 (2000-04-27) § 7.1.1.3, 7.1.2, 7.1.5, 7.1.5.1, 7.1.7.2-7.1.7.7, 7.1.11, 8.4.6, 8.5, 8.5.3,
  9.2.6.2-9.2.6.4, t7-3, t7-8; USB Type-C Cable and Connector Specification 2.x § 4.5.1.2, 4.11, 4.11.3 (not held: [S]).
- RKNanoD TRM V1.0 § 14.2.2, § 14.3, ch. 4 (GRF_USBPHY_CON0/1, GRF_UOC_CON0); SGM7227 DS Rev B.2 p. 4.
- Device record REC:M13a (munix@8e4d7b4: tests/results/); munix@8e4d7b4: soc/rknanod/usb/usbd.c:215, :245.
