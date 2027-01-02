# B5.01.06 USB controller and PHY start and stop (door operation 6)

> B5.01.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code brings the USB OTG controller and its PHY up when a cable session begins and down when it ends, and where does the
USB driver take over? Answer: door operation 6 does the set-up half of a VBUS session: clock gates, the three USB soft resets, the PHY out
of GRF suspend in the documented order with the ID pull-up on (`UOC_CON2` bit 3 = 1, its power-on value; at 0 the controller is a host), the PHY tuning fields, the controller's core soft reset and clock-gating control, and on stop the
reverse (soft disconnect, PHY back under GRF suspend, resets held, gates off). The PHY's PLL needs about 10 ms twice, so the start is a
three-step call that returns **STEP** instead of sleeping inside the door. Everything after the core reset — endpoint and FIFO set-up, the
interrupt line, the connect bit, enumeration and the classes — is the USB driver's. The kernel's USB session decides when a session starts
(VBUS classification), raises core A's 48 MHz floor before calling, and forbids a PLL relock while the controller runs. Resident (a
loaded variant is allowed). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50106-1 | The OTG controller is device-only on the measured unit (GHWCFG2[4:3] = 0) and a bus slave, not a master | [M] [V] | REC:M13a; TRM-RKNANOD-V1.0 ch2 |
| F.B50106-2 | PHY controls in the GRF: UOC_CON1 (UTMI source, SUSPEND_N, OPMODE), UOC_CON2 (`usbphy_commonon` bit 0; `utmi_idpullup` bit 3: **1 after a power-on**, the TRM says 0; at 0 the controller takes itself for the host and USB is dead until a power cut, the loader's too), USBPHY_CON0-3 (tuning: pre-emphasis, eye height, squelch, bias, compensation bypass), USBPHY_CON6 bit 2 (differential receiver). Power-on values: USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008 (four differ from the TRM) | [V] [M] | TRM-RKNANOD-V1.0 ch4 GRF_UOC_CON1/2, GRF_USBPHY_CON0-6; REC:T40 |
| F.B50106-3 | CRU: `clk_usbphy` (CLKGATE0 bit 7), `hclk_usbc` (CLKGATE6 bit 10); resets OTG controller SOFTRST0 bit 0, PHY bit 1, USB global bit 2 | [V] | TRM-RKNANOD-V1.0 ch3.7 |
| F.B50106-4 | USB HS needs hclk ≥ 48 MHz while the controller runs; hclk = core A | [S] [D] | USB-2.0; TRM-RKNANOD-V1.0 fig. 3-2 |
| F.B50106-5 | Today `rk_usbd_start` (`soc/rknanod/usb/usbd.c`): gates on, resets released, PHY on (commonon 0, SUSPEND_N 1 with OPMODE 00, receiver on, UTMI from the PHY, 100 µs), sleep 10 ms, tuning, soft disconnect, wait AHB idle, core soft reset (polled), PCGCCTL low bits set, sleep 10 ms, cleared; read the configuration words; endpoint and FIFO set-up; interrupt line; connect | [V] | MUNIX@8e4d7b4 |
| F.B50106-6 | Today `rk_usbd_stop`: interrupt line off, transfers cancelled, soft disconnect, PHY off (UTMI from the GRF, suspend with OPMODE 01, commonon 1, receiver off, 100 µs), resets held, gates off | [V] | MUNIX@8e4d7b4 |
| F.B50106-7 | After the stop above (controller held, clocks gated, PHY suspended under GRF control) a reboot with the loader-request marker left the loader invisible on USB; restoring the PHY's GRF controls to the TRM's reset values did not fix it (UOC_CON2 = 0 clears the ID pull-up); restoring them to their **power-on values** (F.B50106-2) before the reset did: USB after 5/5 restarts, the loader without buttons 3/3; a software loader entry also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M] | REC:M13a; REC:T40 |
| F.B50106-8 | Today's start calls the kernel's sleep twice (an upcall the door must not make) | [V] | MUNIX@8e4d7b4 |
| F.B50106-9 | A PLL relock puts hclk on the 24 MHz crystal for up to ≈ 124 µs: below the 48 MHz floor | [D] | § 3 Claim 4 |
| F.B50106-10 | Sizes in the pre-release build of 2027-01-01: start 376 B, stop 152 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: the session has a set-up half and a protocol half.** Gates, resets, PHY suspend/resume, PHY tuning and the core soft reset
choose how the block is configured and run once per VBUS session; endpoint, FIFO and interrupt set-up, connect, enumeration and classes
are the driver's protocol and depend on the classes the kernel offers. The line falls after the core soft reset: at that point the
controller is in its reset state with the PHY running, which is a defined hand-over [D].

**Claim 2: the PHY PLL waits leave the door.** The door busy-waits only up to 100 µs and returns STEP for longer waits. The start has two
≈ 10 ms waits (PHY PLL after resume, and the clock-gating control pulse, F.B50106-5), so it becomes `start_begin` → STEP(10 ms) →
`start_mid` → STEP(10 ms) → `start_end`; each step re-checks the state from the registers, so the door keeps no state [D]. The 100 µs
settle after the PHY's GRF writes stays inside (≤ 100 µs).

**Claim 3: stop must leave the PHY in a state the loader can use, and that end state is op 15's.** F.B50106-7: a PHY suspended under GRF
control at reboot hides the loader's USB mode. The run-time stop may leave it suspended (lowest current between sessions); op 15
(reset-prepare) restores the PHY's GRF controls to their power-on values (not the TRM's: the ID pull-up must stay on) before every planned
reset, so the next start, the loader's USB mode included, finds USB as after a power-on. So op 6 stop and op 15 each own one end state, and
the ownership table marks the PHY GRF fields as shared by op 6 and op 15 [D].

> ⚠ **Can make the player unusable until reset:** with this set, USB (loader USB mode included) stays dead until the 8 s Power hold cuts power.

**Claim 4: the clock floor and the relock ban are the handler's, the door checks the hardware-visible part.** The handler raises core A's
floor to 48 MHz and waits for its grant before it calls `start_begin` (floors before arms), and releases it after stop. The door refuses
`start_begin` if core A is below 48 MHz (one CRU read) and op 1 refuses a relock while the controller is out of reset (F.B50106-9) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50106-1 | Start in three steps: `start_begin` (gates on, PHY, global and controller resets released, PHY resume: commonon 0 with the ID pull-up on (UOC_CON2 bit 3 = 1) → SUSPEND_N 1/OPMODE 00 → receiver on → UTMI from the PHY → 100 µs) → STEP 10 ms → `start_mid` (tuning fields, soft disconnect, wait AHB idle bounded, core soft reset bounded, PCGCCTL low bits set) → STEP 10 ms → `start_end` (PCGCCTL cleared) → OK; the driver then does endpoints, interrupt line and connect | Claims 1, 2 | 0 · ≈ 0.35 KB · ≈ 20.2 ms wall, µs of CPU · PHY PLL current for the session | sleeps inside the door; protocol in set-up code | WORKING |
| R.B50106-2 | Stop: soft disconnect → PHY to GRF control (UTMI from the GRF → suspend, OPMODE 01 → commonon 1 → receiver off → 100 µs) → PHY, global and controller resets held → gates off; the driver cancels its transfers and disables its interrupt line first | F.B50106-6 | 0 · ≈ 0.15 KB · ≈ 0.1 ms · PHY off between sessions | PHY current between sessions; a transfer on a dying controller | WORKING |
| R.B50106-3 | `start_begin` refuses (DENIED) with core A below 48 MHz; op 1 refuses a relock while the controller is out of reset | Claim 4; I1, I4 | 0 · ≈ 12 B · 1 APB · 0 | USB HS AHB underrun | WORKING |
| R.B50106-4 | Tuning writes only the documented fields (compensation bypass, eye height, squelch trigger, bias reference, pre-emphasis), by masked GRF stores | F.B50106-2 | 0 · 0 · 0 · 0 | undocumented PHY state | WORKING |
| R.B50106-5 | The PHY's end state before a reset is op 15's (GRF power-on values, F.B50106-2), not op 6's | Claim 3 | 0 · 0 · 0 · 0 | the loader's USB mode invisible after a loader request | WORKING |
| R.B50106-6 | Resident with a per-operation CRC in `start_begin`; a reload-on-demand variant is allowed because nothing needs op 6 while storage is failing | the door's residency rule | ≈ 0.5 KB resident or loaded · CRC ≈ 5.5 k cycles ≈ 38 µs at 144 MHz per session · 0 | a damaged start sequence runs | WORKING |
| R.B50106-7 | `start_mid` proves the controller by reading its ID register (non-zero) after the core reset and the PHY fields back; stop proves the held resets by SOFTRST0 bits 0-2 = 1 | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-4 APB/AHB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50106-1 | Cable pulled between `start_begin` and `start_end` | the driver calls stop; each step re-reads the state and stop works from any step | T.B5.136-E |
| E.B50106-2 | Core soft reset never completes | TIMEOUT; the driver calls stop; the kernel reports | T.B5.136-E |
| E.B50106-3 | VBUS present at boot | the kernel's USB session decides (boot choice for a VBUS-caused start is the start-up's); op 6 is called only by the session | — |
| E.B50106-4 | A relock wanted while a session runs | op 1 DENIED; the handler leaves OP-4 before granting USB | SC-7 |
| E.B50106-5 | Loader request from USB (vendor reboot command) | the driver stops; op 15 restores the PHY's GRF to its power-on values, leaves the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14), and writes the marker ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | T.B5.137-D |
| E.B50106-6 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.136-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50106-1 | Load op 6 on demand into a shared window at VBUS | ≈ 0.5 KB resident | 641-706 µs per load (measured service load, REC:M10a, REC:T26) + CRC per session, within the 20 ms PHY wait | C9.02.04 | WORKING (optional) |
| O.B50106-2 | Measure whether the second 10 ms (clock-gating pulse) is needed | up to 10 ms per attach | 0 · 0 · 0 · 0 | C9.02 | PENDING T.B5.136-E (emulator) then device |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50106-1 | the host's view of the device | a relock or clock floor breach during a session | bulk errors, resets by the host | the driver's re-enumeration | R.B50106-3 |
| C.B50106-2 | PHY configuration | stray GRF write | the kernel's audit of UOC/USBPHY fields | stop + start | one owner per field |

## 8. Protection and security
USB is the outward-facing port: what a computer may see is decided by the kernel's session and a project choice, not by this operation.
Op 6 adds no data path; it only brings the block up and down. A stray store can suspend the PHY (denial of service). No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Three-step start and stop from any step, bounded waits, refusal below 48 MHz | T.B5.136-E | as § 4–5 | a hang or a missing refusal | R.B50106-1, -3 |
| PHY state at a loader-request reboot after a session (read the PHY's GRF fields in the loader's view: is it enumerated?) | T.B5.137-D | the loader enumerates after op 15's restore | invisible | R.B50106-5 |
| USB during a forced relock | SC-7 | errors (confirms the ban) | clean (ban kept anyway) | R.B50106-3 |

## 10. Cross-links
- [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) — PHY facts and the GRF controls.
- [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../../chip/06-grf/05-usb-phy-controls.md) — the GRF fields.
- C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on — the kernel decides that a session begins and calls op 6.
- [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../04-first-set-up/05-bus-masters-and-dma.md) — the controller held and the PHY suspended at hand-over.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](15-reset-prepare.md) — PHY GRF power-on values before every reset.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](01-clk-regime-and-operating-points.md) — no relock while the controller runs.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · REC:M13a · USB-2.0 · REC:T22 · REC:T35 · REC:M10a · REC:T26 · REC:T40
