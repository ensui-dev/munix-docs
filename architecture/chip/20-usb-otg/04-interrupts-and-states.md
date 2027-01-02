# A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences

> A2.20.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What does the controller raise, how is each source cleared, and in which order is the block started, stopped, reset by the host, handed
to the USB-audio chip and left before a reboot? One level-sensitive line (5) to core A only, the OR of `GINTSTS & GINTMSK`; some sources
are write-1-to-clear latches, others are **levels that no write clears** (RxFLvl, NPTxFEmp, IEPInt/OEPInt, OTGInt), so an unmasked level
whose condition persists re-enters forever: the handler masks the NVIC line and hands the work to one owner task. The task must answer
the host within 10 ms of a bus reset (the strictest enumeration limit). Every register access needs the block clocked and out of reset:
a gated or held block may stall the bus (as clock-gated AHB targets did) or answer with stale values [U], so
a `powered` flag must guard all entry points either way. SYSRESETREQ resets neither the CRU nor the GRF, so a planned restart restores
the CRU and the USB PHY's power-on values and stops the watchdog first (the TRM's GRF values differ: its `UOC_CON2` = 0 turns the
controller into a host). Status: sources and clearing from the DWC2 family [S], checked against stock, MUNIX and device records; sequences
WORKING.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022004-1 | Interrupt line 5 (`usbc_int`), level, active high, **core A's NVIC only** (not among the lines reaching core B); stock vector 0x15 (= 16 + 5) | [V TRM] + [M REC:M3b] + [V stock V1.7.8] | RK-TRM-1.0 table 2-1; REC:M3b; STOCK-V1.7.8 |
| F.022004-2 | The line is the OR of `GINTSTS & GINTMSK` once `GAHBCFG.GlblIntrMsk` (bit 0) is set | [S public driver] + [V stock V1.7.8] | DWC2-public; STOCK-V1.7.8 |
| F.022004-3 | Latched `GINTSTS` bits, cleared by writing 1: ModeMis 1, SOF 3, ErlySusp 10, USBSusp 11, USBRst 12, EnumDone 13, ResetDet 23, ConIDStsChng 28, DisconnInt 29, **SessReqInt 30** ("new session detected", VBUS rise), WkUpInt 31 | [S public driver] | DWC2-public |
| F.022004-4 | **Level bits that no write clears**: RxFLvl 4 (RX FIFO not empty: pop `GRXSTSP`), NPTxFEmp 5 (NP TX FIFO empty to the level of `GAHBCFG` bit 7), PTxFEmp 26, IEPInt 18 / OEPInt 19 (OR of the per-endpoint `DIEPINTn` / `DOEPINTn` bits, which are W1C), OTGInt 2 (OR of `GOTGINT`, W1C), PrtInt 24 (host), HChInt 25 (host); CurMod = bit 0 (1 = host) | [S public driver] | DWC2-public |
| F.022004-5 | `GINTSTS` bit 30 is SessReqInt: the "VBUS INT" in the stock log; MUNIX's register header still names it `GINT_BIT30` | [S public driver] + [V munix@8e4d7b4] | DWC2-public; MUNIX@8e4d7b4 soc/rknanod/include/rknanod/usbotg.h |
| F.022004-6 | Masks written by stock (and MUNIX): `GINTMSK` 0xC00C3C10; `DIEPMSK` 0x2F (bits 0-3, 5); `DOEPMSK` 0x0F; `DAINTMSK` 0x00010001 at reset, then per opened endpoint; both also write all ones to `DAINT` (read-only in the family, harmless) | [V stock V1.7.8] + [V munix@8e4d7b4] + [S public driver] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022004-7 | `DCFG` (0x800): DevSpd 1:0 (0 HS, 1 FS, 3 FS48), NZStsOUTHShk 2, DevAddr 10:4, PerFrInt 12:11. `DCTL` (0x804): RmtWkUpSig 0, **SftDiscon 1**, GNPINNakSts 2, GOUTNakSts 3, **TstCtl 6:4**, SGNPInNak 7, **CGNPInNak 8** (MUNIX's "DCTL_BIT8"), SGOUTNak 9, CGOUTNak 10, PWROnPrgDone 11. `DSTS` (0x808): SuspSts 0, EnumSpd 2:1, ErrticErr 3, SOFFN 21:8 | [S public driver] | DWC2-public |
| F.022004-8 | `GRSTCTL` bit 3 = INTknQFlsh (IN-token-queue flush: MUNIX's "meaning open" bit); `PCGCCTL` low four bits = StopPclk \| GateHclk \| PwrClmp \| RstPdwnModule | [S public driver] | DWC2-public |
| F.022004-9 | Attach physics: a FS/HS device pulls D+ to 3.3 V through 1.5 kΩ; the host sees D+ high on its 15 kΩ pull-down, waits its attach debounce (100 ms), drives SE0 (reset); during reset the device chirps K, the host answers K-J chirps, both switch to 45 Ω terminated 400 mV differential signalling. The chirp runs in core and PHY without software; software sees `USBRst` then `EnumDone` with the speed in `DSTS` | [V USB2.0] + [S public driver] + [V stock V1.7.8] | USB2.0 §§ 7.1.5, 7.1.7.3, 7.1.7.5 |
| F.022004-10 | Soft disconnect = `DCTL.SftDiscon`: the core sets the PHY non-driving (OPMODE) and drops the pull-up; to the host identical to unplugging the data lines | [S public driver] + [V stock V1.7.8] | DWC2-public; STOCK-V1.7.8 |
| F.022004-11 | Stock's core reset (15 steps): SftDiscon; AHBIdle poll (≤ 10000); CSftRst + poll; `PCGCCTL` = 0xF 10 ms then 0; NPTxFEmpLvl; DCFG HS / address 0; TX flush all + poll; RX flush + poll; INTknQFlsh (not polled); EP0 disable + NAK; masks 0x2F / 0x0F / 0x00010001; clear all; `GINTMSK` 0xC00C3C10; global interrupt enable; connect | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022004-12 | Stock's detect-mode handler: suspend then reset = host; masks IRQ 5 after the reset. Its device-mode handler (in an overlay): early suspend, suspend / disconnect, reset (steps 5-14 again), enumeration, RxFLvl, IEP/OEP, resume. Stock masks RxFLvl while popping | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022004-13 | Stock's standard-request handler: `DCFG` address; `DCTL` test modes 1-5 via SET_FEATURE(TEST_MODE) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022004-15 | MUNIX's handler masks NVIC line 5 and signals the owner task, which unmasks it after serving the controller; NPTxFEmp is in `GINTMSK` only while a multi-packet transfer is in flight (the handler refills it itself); the service loop is bounded to 64 passes | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022004-16 | MUNIX power-up: gates, resets PHY / glb / OTG 5 µs apart, PHY up, 10 ms, tuning, core reset, device init, NVIC priority 0xA0, connect (stock order). Stop: NVIC off, cancel TX, SftDiscon, PHY down, resets asserted, gates off | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022004-18 | Stock polls `GRSTCTL.AHBIdle` only once, before the core reset | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022004-19 | Access with `hclk_usbc` gated or the controller in reset: not measured for this block [U]. Recorded cases, kept apart: HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; an APB block (I2C0) with its pclk gated lost a store silently and returned the old value. The USB core is an AHB slave: the APB result does not cover it, a stall stays possible | [U] + [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] | REC:T35; REC:M3; REC:T22; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| F.022004-20 | The three core-reset writes of unknown meaning (the `PCGCCTL` pulse among them) can be left out: enumeration works | [M REC:M13a R1] | REC:M13a |
| F.022004-21 | SYSRESETREQ resets neither CRU nor GRF on this chip. Restoring the TRM's reset values clears the ID pull-up (`utmi_idpullup`, 1 after a power-on) and the controller then takes itself for the host; with the GRF controls restored to their power-on values instead, USB answered after each of five restarts ([A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-24, -25). A planned restart restores the CRU and the USB PHY's power-on values and stops the watchdog first | [M REC:M13a R2] + [M REC:T40 2027-01-01] | REC:M13a; REC:T40 |
| F.022004-22 | Measured attach in the emulator: 0.73 s from cable to HS enumeration | [E emulator] | — |
| F.022004-23 | Enumeration limits: attach debounce ≥ 100 ms (host); reset 10-20 ms (root port ≥ 50 ms) (core + PHY); reset recovery ≥ 10 ms before the first request; request without data stage (incl. SET_ADDRESS): status within 50 ms; request with data IN: first data within 500 ms, each further within 500 ms, status within 50 ms; SET_ADDRESS recovery: new address accepted 2 ms after the status stage; suspend after 3 ms idle, suspend current within 10 ms; resume: host K ≥ 20 ms, device ready 10 ms after; remote wake-up only after ≥ 5 ms idle, K for 1-15 ms | [V USB2.0] | USB2.0 §§ 7.1.7, 9.2.6 |
| F.022004-24 | DWC2-family minimum soft-disconnect times: 3 ms + 2.5 µs (idle), 1 ms + 2.5 µs (suspended), 125 µs (active) | [S public family notes] | DWC2-public |
| F.022004-25 | The RX FIFO's 147 words keep 10 words for up to 3 back-to-back SETUPs, so a SETUP arriving before EP0 is armed is held, not lost | [S family RX sizing rule] | DWC2-public; [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) D2 |
| F.022004-26 | PMU-SRAM survives a soft reset; the class zeroes its state at start (else a stale "configured" flag claims a configuration the host never made) | [M REC:M2] + [V munix@8e4d7b4] | REC:M2; MUNIX@8e4d7b4 services/usb/msc.c |

## 3. Derivation
**D1. Level sources storm** [D from F.022004-2, F.022004-4]: an unmasked level source whose condition persists (NPTxFEmp with an empty
FIFO, RxFLvl not drained) re-enters the handler forever; a W1C store cannot clear it. Each re-entry costs IRQ entry + exit (21.0 cycles at
48 MHz, 26.0 at 200 MHz [M REC:T10]). Two cures, both used: mask the NVIC line in the handler and let the task serve (MUNIX), and keep a
level source in `GINTMSK` only while its condition is meant to be served (NPTxFEmp during a multi-packet IN; RxFLvl masked while popping,
stock). The task-side guard (64 passes) bounds the service loop.

**D2. The owner task's response bound** [D from F.022004-23]. The strictest row is the reset recovery: EP0 must be armed within 10 ms of
`USBRst`/`EnumDone`, so the USB task's worst-case response ≤ **10 ms**; requests without data need ≤ 50 ms. Audio decode on core B does
not compete; on core A the display flush (≤ 5.4 ms at 200 MHz, [A2.21.02 VOP timing register](../21-vop/02-timing-registers.md)) and storage reads (blocks ≤ 64 KiB) must not hold a priority above
the USB task for longer. An early SETUP is held by F.022004-25, so the 10 ms is a deadline for correctness of the reply, not for data
loss. Input to C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set.

**D3. Poll bounds** [D]: AHB-idle / reset / flush polls of 10,000 reads at ~10 cycles per read [U, AHB slave cost] = 100,000 cycles =
0.5 ms at 200 MHz, 0.7 ms at 144 MHz, 2 ms at 48 MHz — too long to run with interrupts masked (audio DMA refill interrupts arrive every
block). The IN-space poll is ≤ 11 × 1 µs [V stock].

**D4. Stop order** [D]: the pull-up must drop while the controller still controls OPMODE (so SftDiscon before PHY down); resets are
asserted with the clock still on so they propagate synchronously (usual synchronous-reset practice; stock order); `powered` = 0 first so
no new access starts after the gate. If a gated access stalls (F.022004-19), the flag is what stops a watchdog reset; if it completes, the flag stops
a late class callback from "succeeding" against a dead block with a stale read.

**D5. Why a planned restart restores the power-on state** [D from F.022004-21, F.022002-36]: SYSRESETREQ restarts core A but not the
CRU or GRF; the next image expects the block as a power-on leaves it (clocks on, resets released, PHY not overridden, ID pull-up on);
a block left held in reset and gated, or with the ID pull-up off, does not enumerate (both measured). So a planned restart restores the
CRU and the USB PHY's power-on values and stops the watchdog first; for the GRF that state is what a read after a power-on shows, not
the TRM's table.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022004-1 | Level sources cannot be cleared by a write: the USB handler masks NVIC line 5 and signals the owner task; the task unmasks after serving; the service loop is bounded | D1, F.022004-15 | 0 · ~20 B · 2 NVIC stores per event · 0 | interrupt storm starves core A below the USB priority | SETTLED (forced by F.022004-4) | C9.02.03 The USB handler: not a hard deadline, ≤ 1 packet per invocation, C10.05.05 Interrupt storms: the breaker |
| R.022004-2 | Level sources are enabled in `GINTMSK` only while their condition is to be served (NPTxFEmp only during a multi-packet IN; RxFLvl masked while popping); W1C sources cleared by a word store of exactly their bits | D1, F.022004-3, F.022004-4 | 0 · ~16 B · 1 AHB read-modify-write per transfer · 0 | storm or lost latched events | SETTLED (forced by F.022004-3, -4) | C1.01.17 USB device controller |
| R.022004-3 | A gated or held block may stall the bus or answer with stale values (F.022004-19, unmeasured for this block): a `powered` flag is set after clocks are on and resets released (before the core reset) and cleared first in stop; every driver entry point checks it | F.022004-19, D4 | 1 B · ~30 B [E] · one load + branch per call · 0 | a lost store / false reading against a dead block, or a bus stall recovered only by the watchdog | WORKING | C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset |
| R.022004-4 | The PHY, clocks and core must be live, in this order, before the pull-up: start (VBUS stable, file-transfer mode): (1) VBUS stable for the debounce ([A2.20.06 VBUS sensing](06-vbus-sensing.md)); (2) board: GPIO0_14 = 1 and ≥ 100 ms since any USB-audio session ended; (3) clocks on, resets released PHY / glb / controller 5 µs apart; (4) PHY up ([A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) R.022002-4); (5) PLL wait 100 µs + 10 ms; (6) tuning; (7) `DCTL.SftDiscon` = 1, AHBIdle poll ≤ 10000, CSftRst and poll ≤ 10000 (`PCGCCTL` pulse optional); (8) identity and proof of life ([A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) R.022001-2: a non-zero GSNPSID) + CurMod = 0; (9) device init: NPTxFEmpLvl, DCFG HS / address 0, AHB-idle then flush TX (explicit TxFNum 0x10) and RX, INTknQFlsh, EP0 disabled + NAK, sizes 0, interrupts cleared, masks, `GINTMSK`, global enable; (10) NVIC priority, clear pending, enable; (11) `DCTL.SftDiscon` = 0 (pull-up on; the host's 100 ms debounce starts). "Connected" only at EnumDone | F.022004-11, F.022004-16, D4 | 0 · ~400 B [E] · ≈ 40 stores + polls, 10.1 ms waiting (sleeping) per start · PHY active from here | a controller started on a dead PHY, or touching a gated slave | WORKING | B5.01.06 USB controller and PHY start and stop (door operation 6), C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on |
| R.022004-5 | The pull-up must drop while the controller still drives OPMODE: stop (VBUS gone, mode change, power-off) is `powered` = 0, NVIC line off, cancel the IN transfer → `DCTL.SftDiscon` = 1 → PHY down → resets asserted → gates off | D4, F.022004-10 | 0 · ~60 B · ≈ 12 stores · saves the PHY current | pull-up left on a dead controller; gated-slave access | WORKING | B5.01.06 USB controller and PHY start and stop (door operation 6) |
| R.022004-6 | SYSRESETREQ resets neither CRU nor GRF: before any software reboot (update, SYSRESETREQ, power-off with VBUS) the block is stopped (R.022004-5) with ≥ 1 ms of soft disconnect; a planned restart restores the CRU and the USB PHY's power-on values and stops the watchdog first | D5, F.022004-21 | 0 · ~60 B · ≈ 10 stores + ~0.2 ms settle at 24 MHz · 0 | USB dead after the restart; recovery needs the button path | WORKING (device result, REC:T40) | B5.01.15 Reset prepare: teardown before a planned reboot (door operation 15) |
| R.022004-7 | A bus reset may come at any time and the host waits only 10 ms: on `USBRst` cancel the IN transfer, redo step (9) of R.022004-4 (address 0), unconfigure the class, acknowledge; on `EnumDone` speed from `DSTS`, EP0 MPS code (64 bytes HS/FS, 8 LS), arm `DOEPTSIZ0` = 0x20080040, enable EP0 OUT, `DCTL.CGNPInNak`; EP0 armed within 10 ms; `DCFG.DevAddr` written at SET_ADDRESS before the status stage | D2, F.022004-23 | 0 · code in the driver · one device init per reset · 0 | enumeration failures, host resets | WORKING | C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset, C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set |
| R.022004-8 | The data switch moves the host's lines between two devices: USB DAC hand-over, SoC side — enter = R.022004-5 with **≥ 10 ms of soft disconnect** before GPIO0_14 = 0, controller stays stopped while GPIO0_14 = 0 (its pull-up and HS terminations would sit on lines the switch no longer connects); exit = GPIO0_14 = 1, controller kept disconnected 100 ms so the host sees the USB-audio chip leave first, then R.022004-4; one line owner among {RK controller, USB-audio chip, UART0 bypass}; the driver refuses to start while the board state says "USB-audio chip" | F.022004-24, F.022001-11 | 0 · ~30 B · 110 ms of waits per hand-over · 0 | the host sees a device vanish without disconnect and a new one appear (errors, a port reset) | WORKING (an open decision) | C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back, C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port |
| R.022004-9 | Polls of up to 10,000 reads last 0.5-2 ms (D3): never with interrupts masked; `GRSTCTL.AHBIdle` is polled before every FIFO flush (~1 µs) | D3, F.022004-18 | 0 · ~8 B · ~1 µs per flush · 0 | 0.5-2 ms of masked interrupts (audio refill missed); a flush racing the core's own FIFO access (low risk in slave mode) | WORKING | C1.01.17 USB device controller |
| R.022004-10 | `DCTL.TstCtl` leaves the device in a test mode until reset: only through SET_FEATURE(TEST_MODE) in a compliance build, otherwise the request is STALLed; `DCTL.RmtWkUpSig` never set (remote wake-up not declared); `DCFG.DevAddr` only from SET_ADDRESS | F.022004-7, F.022004-13, F.022004-23 | 0 · 0 · 0 · 0 | device stuck in test mode until reset / power cycle; wrong address → host re-enumerates | WORKING | C9.03.01 Bulk-Only Transport and SCSI: the invariants, and what real hosts send |
| R.022004-11 | The host owns the bus and may reset without end: bus resets are counted, and after N resets in T seconds the condition is reported | E.022004-1 | 4 B · ~20 B · one increment per reset · 0 | endless silent re-enumeration loops | WORKING | C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset |
| R.022004-12 | PMU-SRAM survives soft resets and a bus reset may arrive at any time: the class zeroes its state at every start; no storage I/O on the EP0 path; a bus reset aborts every endpoint while buffers of storage reads already issued stay owned by the class | F.022004-26, F.022004-23 | 0 · 0 · 0 · 0 | stale configured flag; EP0 limits missed; orphaned buffers reused | WORKING | C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022004-1 | Broken host: endless resets | re-init each time; count (R.022004-11) | — |
| E.022004-2 | SETUP before EP0 is armed | held in the RX FIFO (10 words); arm within 10 ms | T.A2.635-W |
| E.022004-3 | Interrupt storm from a level source | NVIC mask in the handler; 64-pass guard | — |
| E.022004-4 | USB-audio path active (GPIO0_14 = 0) and the driver started by a bug | pull-up and terminations on a disconnected side: no effect on the host, wasted current; R.022004-8 refuses | — |
| E.022004-5 | GPIO0_14 switched without soft disconnect | R.022004-8 order | — |
| E.022004-6 | Planned reboot with the cable kept | the block returned to its power-on state first (R.022004-6) | T.A2.634-W; REC:T40 |
| E.022004-7 | Watchdog reset while connected | the host sees the device drop when the core's logic resets; the start stage puts the block into the known off state ([A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) E.022002-6) | — |
| E.022004-8 | Access to the block while gated (bug) | a stall → watchdog, or a stale read [U] (F.022004-19); R.022004-3 | T.A2.633-W |
| E.022004-9 | SET_FEATURE(TEST_MODE) from a host | STALL unless a compliance build | — |
| E.022004-10 | A pending notification bit when the owner calls stop, or a class callback writing after a VBUS-loss stop | R.022004-3 makes the access a no-op | — |
| E.022004-11 | Bus reset while a storage read for the old command is in flight | class keeps the buffer until the read completes, then drops the packet (Bulk-Only reset) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022004-1 | Leave out the three unknown core-reset writes (incl. the 10 ms `PCGCCTL` pulse, [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) O.022002-3) | ~10 ms per connect | 0 · −code · −10 ms · 0 | high (the skip passed on the device) | — | open: B5.01.06 USB controller and PHY start and stop (door operation 6) |

The service structure (mask + task) is already the minimum; throughput levers are in [A2.20.03 USB endpoints, FIFO windows and throughput](03-endpoints-and-throughput.md).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022004-1 | kernel state (the IN transfer state) | the interrupt handler racing the owner task | invariant violations (MUNIX's host tests with a fake controller check them) | — | the handler touches the transfer state only while the task masks IRQ 5 (done) |
| C.022004-2 | in-flight packets | a core reset or FIFO flush at a random time: a mass-storage command times out, the host resets the device (BOT reset recovery), a write may be torn at the host-visible level | resets counter, BOT phase errors | the host recovers | one owner; flushes only in reset handling and endpoint flush |
| C.022004-3 | bus liveness / driver view | the block's resets or clock gate changed while the driver runs: the next access may stall or return stale values [U] | stale reads (e.g. GSNPSID ≠ constant), watchdog if it stalls | restart the block; watchdog reset if stalled | R.022004-3 |
| C.022004-4 | device operation | a test mode selected: normal operation stops until a port reset / power cycle | host sees a dead device | write 0, or unplug | R.022004-10 |
| C.022004-5 | device address | a wrong device address: the device stops answering, the host resets and re-enumerates | resets counter | automatic | R.022004-10 |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022004-1 | T.A2.633-W: watchdog running and seen counting, step mark in PMU-SRAM, gate `hclk_usbc`, read `GSNPSID`, write and read back `GUID` | stall → watchdog reset, step reported (as the clock-gated AHB precedent) | 0 or a stale value read with no hang, or an immediate bus fault | F.022004-19, R.022004-3 ([A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md)) |
| Q.022004-2 | T.A2.635-W: log time from `USBRst` to EP0 armed while the display flushes full frames and storage reads 64 KiB blocks | ≤ 10 ms in every sample | > 10 ms: raise the USB task's priority or split the blockers | D2, R.022004-7 |

## 9. Cross-links
- Up: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 5; [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md); [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md); [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md);
  [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../../physics/04-buses-and-signals/06-usb-hs-fs-signalling.md) — attach and chirp physics.
- Down: C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on; C9.02.05 USB controller states and their invariants: OFF in bounded time, reset at any time, no storage on EP0, clocks up, quiesce before a chip reset; C9.03.06 The Rockchip vendor reboot command: whether to obey it, and the confirmation; C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back;
  C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set; C1.01.17 USB device controller; C1.02.08 USB for programs: drive states and DAC mode; B5.01.06 USB controller and PHY start and stop (door operation 6); B5.01.15 Reset prepare: teardown before a planned reboot (door operation 15).
- Sideways: [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) — PHY steps; [A2.20.06 VBUS sensing](06-vbus-sensing.md) — VBUS events; C10.05.05 Interrupt storms: the breaker; C10.06.04 USB attach and detach during writes, updates and DAC mode;
  C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port.

## 10. Sources

### Public sources
- RK-TRM-1.0 — table 2-1.
- USB2.0 — §§ 7.1.5, 7.1.7 (7.1.7.3, 7.1.7.5), 9.2.6.
- DWC2-public — GINTSTS/GINTMSK/DCFG/DCTL/DSTS/GRSTCTL/PCGCCTL fields; soft-disconnect minimums; RX sizing rule.
- STOCK-V1.7.8 — core reset, handlers, standard requests.
- MUNIX@8e4d7b4 — soc/rknanod/usb/usbd.c, soc/rknanod/include/rknanod/usbotg.h, services/usb/msc.c, services/usbdisk/usbdisk.c, soc/rknanod/include/rknanod/pmu.h.
- REC:M13a (R1, R2), REC:M3b, REC:M3 (run 2), REC:M2, REC:T10, REC:T0, REC:M3 (no MPU on either core), REC:T22 (2027-01-01), REC:T35 (2027-01-01), REC:T40 (2027-01-01).
