# Architecture of the FOSS nanokernel and firmware (first draft)

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

**Status: DRAFT FOR DISCUSSION.** This is a first proposal (2026-11-23), not a decision record. Nothing
here is decided until the project decides it and it shows up in [decisions.md](decisions.md). The decisions it asks for are
listed in § 12.

Sources: the specs in this directory, [platform.md](platform.md), [memory_map.md](memory_map.md),
[dualcore.md](dualcore.md), [storage.md](storage.md), [audio.md](audio.md), [display_input.md](display_input.md),
[peripherals.md](peripherals.md), [test_images.md](test_images.md) and [decisions.md](decisions.md) (D-001..D-003);
the collected feedback from reviews and forums (pains, desires); the feature wishlist; the licensing notes; the project brief. Arm
architecture facts are tagged [ARM] (ARMv7-M Architecture Reference Manual, Cortex-M3 TRM). Facts about other
kernels are tagged [WEB] (their public documentation; re-check before relying on them).

Tags: facts keep the specs' tags ([SoC], [board: AP30], [TRM], [AP30], [EM], [ARM], [WEB], [?]). **[P] = proposal
made in this document.** Everything without a fact tag is a proposal too. No stock or SDK code is
used or paraphrased here, only the specs' behavioural facts (README rules).

---

## 0. Summary

* **Kernel model [P]:** our **own nanokernel** with microkernel-style interfaces and pragmatic trust. A small
  privileged core (scheduler, IPC, time, interrupts, memory regions) and privileged drivers. System services run as
  separate tasks that talk only through IPC, so they can later be moved to unprivileged mode without changing their
  API. Apps always run unprivileged and reach the system through one versioned SVC ABI. Existing kernels were weighed
  (§ 2); Zephyr is the best fallback if writing our own proves too slow.
* **Dual core [P]:** asymmetric multiprocessing (AMP). Core A runs the kernel, services and apps. Core B runs a small
  **audio executive** that hosts codec and DSP modules, exchanges data with core A through single-producer /
  single-consumer (SPSC) rings in HIGHRAM1, and uses the mailbox only as a doorbell. The hardware gives **no
  isolation** between the cores ([dualcore.md](dualcore.md) § Isolation). So the split buys **fault containment** (core
  A detects, kills and restarts a crashed core B), not a security boundary. Core B's executive is part of the trusted
  computing base.
* **No MPU on either core [AP30 device, T0 and M3, 2026-11-25]:** protection is unprivileged mode alone, a checked ABI,
  watchdogs, and an interpreted app tier for untrusted code (§ 4.6). The variants "with an MPU" below date from before
  the measurement; they stay for a board that has one.
* **Gapless [P]:** I2S never stops between tracks of the same rate. One continuous DMA ring is fed by core B. Core B
  decodes ahead, and the queued PCM covers the next track's open time (and, if needed, a module switch). Only a
  sample-rate change re-clocks the output (target < 30 ms, click-free).
* **Memory [P]:** a fixed layout. Core A gets 64 KiB for the kernel, ~117 KiB of app arena and a full 139 KiB frame
  buffer that a fullscreen app can borrow; 224 KiB of SYSRAM1 for code. Core B keeps 384 KiB of HIGHRAM for its
  executive, two codec slots and the rings. The loader's areas take only buffers that are not loaded (§ 4).
* **Roadmap [P]:** 15 milestones from the T0 blink to a gapless player with third-party apps, each one checkable on
  the device (§ 11).

---

## 1. Goals, constraints and the layering

### 1.1 What the project asked for (inputs to this design)
| # | Requirement | Source |
|---|---|---|
| G1 | Modular, component-based nanokernel for the RKNanoD. SoC drivers kept apart from board support packages (BSPs); components picked per product at build time. | D-001; project brief |
| G2 | "Keep only what is needed, while providing the necessary backbones to build secure, safe and stable applications outside of the kernel." | project brief |
| G3 | Third-party apps loaded at runtime from microSD, maybe from USB storage through USB host mode. So: unprivileged execution plus a stable, versioned app ABI. | D-002 |
| G4 | Use the two Cortex-M3 cores for a privilege-controlled design. | project brief |
| G5 | Gapless playback is a must. | audio.md § Gapless; storage.md § Gapless; dualcore.md § Constraints |
| G6 | Licence: GPL-2.0-only with the MUNIX module and application exception for our own code (D-003, decided 2026-11-25; the Linux model); the SDK is MIT; third-party decoders keep their own licence in separate modules. | D-003 |
| G7 | Never endanger the recovery path (loader mode, FW slots, IDB). | storage.md § Brick rules; test_images.md |
| G8 | Everything as optimized as possible for the hardware. Every choice carries hardware-level overhead: code, data layouts, generated tables (fonts, themes), tool output and protocols, not only hot loops. Weigh SRAM bytes (the image runs from the 1 MiB), Cortex-M3 cycles (no FPU, no cache), and memory order against the frame buffer and DMA. Measure the alternatives; the cheapest on the device wins. | D-030 |

### 1.2 Hardware facts that shape everything
| Fact | Consequence for the design | Source |
|---|---|---|
| 2 × Cortex-M3: no cache, no FPU; 5 priority bits; 41 level-triggered IRQ lines; private SCS (NVIC, SysTick, SCB) per core | fixed-point DSP; cache maintenance never needed; 32 IRQ priority levels | platform.md § CPU cores |
| **No MPU on either core** (undocumented; measured on the device, 2026-11-25) | protection has to work without it | platform.md § Privilege and protection (PL-1) |
| Unprivileged thread mode cannot write PRIMASK / BASEPRI / FAULTMASK, cannot execute `CPS`, and cannot access the SCS (NVIC, SysTick, SCB, MPU), except `STIR` when `CCR.USERSETMPEND` is set. This holds **with or without an MPU** | even without an MPU, an app cannot disable interrupts or reprogram the NVIC/VTOR, so the kernel can always pre-empt it, unless the app corrupts RAM or peripherals | [ARM] |
| 1 MiB SRAM in five blocks; HIGHRAM (384 KiB) exists only while PD_HIGH is powered | fixed memory layout; HIGHRAM belongs to core B | memory_map.md § Address map |
| Loader areas 0x0304A000-0x0304FFFF and 0x03088000-0x0308FFFF must not be loaded | NOLOAD buffers only | memory_map.md § What the IDB loader occupies |
| Vector table at 0x03004000 (start of section 0 data); section 0 code at 0x03050000; only stage3 records 0-2 are loaded | image layout fixed by the loader | platform.md § RKnanoFW image |
| No bus firewall, no TrustZone; core B can write the CRU (and so reset core A), the GRF, the PMU and every RAM; DMA bypasses any MPU | core B privileged code and all DMA programming belong to the trusted computing base | dualcore.md § Isolation |
| No hardware semaphore; no proven global exclusive monitor | cross-core data sharing through SPSC rings only (aligned 32-bit loads/stores plus barriers) | dualcore.md § What the TRM does not provide (DC-2) |
| Mailbox: 4 one-slot channels per direction, no FIFO | doorbell only, data in rings | dualcore.md § Mailbox |
| TIMER: 2 × 64-bit down-counters on the 24 MHz crystal; SysTick and WDT depend on core / APB clocks | time base on the TIMER, independent of DVFS | platform.md § SysTick, TIMER, WDT |
| DMAC1 (6 ch, core A side) serves I2S, SD/eMMC, VOP, UART, SPI; DMAC2 (2 ch) only for HIFIACC | the audio DMA channel must never starve; one owner per controller | platform.md § DMA controllers; display_input.md § Constraints |
| Display 296×240 RGB565 = 142,080 B per full frame | a full frame buffer costs ~14 % of all RAM | display_input.md § How the stock UI draws |
| Bluetooth = JieLi SoC with its own stack; audio reaches it in analogue form (most likely); codecs are its own | BT codec and receiver complaints are outside our reach | peripherals.md § 3 |

### 1.3 The layering [P]

```
 ┌────────────────────────────────────────────────────────────────────────────────────────────┐
 │ APPS (unprivileged, loaded at runtime from microSD / internal / USB storage)               │  any licence
 │  player UI shell* · file browser* · e-book · games · emulators · VM-hosted apps            │  (* = system apps,
 ├──────────────────────────────── app ABI: SVC + libsys (versioned) ─────────────────────────┤   shipped in FW)
 │ APP RUNTIME: loader + relocator · syscall dispatcher · capability table · app manager      │
 ├────────────────────────────────────────────────────────────────────────────────────────────┤
 │ SYSTEM SERVICES (tasks, IPC only; privileged at first, MPU-ready)                          │
 │  storage/FS · stream · library · audio engine (core-A half) · UI/display · input · power/  │
 │  clock · USB (MSC / UAC / host) · BT link · settings store · log                           │
 ├────────────────────────────────────────────────────────────────────────────────────────────┤
 │ DRIVERS (privileged, components)                                                           │
 │  SoC drivers: gpio pinmux cru pmu timer wdt adc pwm dmac1 i2s acodec-pll sdmmc vop uart    │
 │  i2c spi usb-otg mailbox coreb-ctl                                                         │
 │  Device drivers: cs43198 · cs43131 · panel-jd9853 · panel-st7789 · pcf85163 · jieli-link   │
 ├────────────────────────────────────────────────────────────────────────────────────────────┤
 │ BSP (board: AP30 | Echo Mini): device-instance table, pins, GPIO roles, keymap, memory     │
 │ budget overrides, power sequences as data                                                  │
 ├────────────────────────────────────────────────────────────────────────────────────────────┤
 │ KERNEL CORE (privileged): scheduler · IPC (endpoints, notifications, leases) · time        │
 │ (TIMER-based, tickless) · interrupt dispatch · memory regions / MPU (optional) · faults    │
 ├────────────────────────────────────────────────────────────────────────────────────────────┤
 │ SoC HAL (RKNanoD): register headers from the TRM, startup, vector table, CRU/GRF masked    │
 │ access, barriers, core id                                                                  │
 └────────────────────────────────────────────────────────────────────────────────────────────┘
          core A                                  ║ shared HIGHRAM1 rings + mailbox doorbell
                                                  ║
 ┌───────────────────────────────────────────────╨─────────────────────────────────────────────┐
 │ CORE B: audio executive (privileged) · module ABI · DSP chain · HIFIACC / IMDCT / SYNTH /    │
 │ DMAC2 drivers · codec modules in 2 slots (unprivileged if core B has an MPU)                 │
 └─────────────────────────────────────────────────────────────────────────────────────────────┘
```

```mermaid
flowchart TB
  subgraph A[core A]
    APPS[Apps - unprivileged] -->|SVC ABI| RT[App runtime]
    RT -->|IPC| SVC[System services]
    SVC -->|calls / IPC| DRV[Drivers]
    DRV --> BSP[BSP data]
    DRV --> K[Kernel core]
    K --> HAL[SoC HAL]
  end
  subgraph B[core B]
    EXEC[Audio executive] --> MOD[Codec / DSP modules]
  end
  SVC <-->|SPSC rings in HIGHRAM1 + mailbox doorbell| EXEC
  DRV -.->|kill switch: cal_core reset, PD_HIGH| B
```

Rules [P]:
1. **Downward calls only.** A layer calls the layer below; upward traffic goes through IPC messages, notifications
   or callbacks that a driver registers at init.
2. **SoC code knows nothing about boards** (D-001). An SoC driver takes all board facts (pins, bus numbers,
   addresses, GPIO roles) from the BSP's device-instance table.
3. **Device drivers** (DAC, panel, RTC, BT link) are their own components. A BSP picks them, so the CS43198 driver
   is reusable on any board that has one.
4. **Services own policies, drivers own mechanisms.** The DAC driver can set a sample rate; the audio engine decides
   when.
5. **The app ABI and the core-B module ABI are the only interfaces third parties build against.** Both are versioned
   and documented (§ 3.4, § 5.3). Internal kernel APIs may change freely.

---

## 2. The kernel model

### 2.1 Options compared
| | A. Own nanokernel, microkernel-style (services as tasks) | B. Own monolithic small RTOS | C1. FreeRTOS (+ MPU port) | C2. Zephyr | C3. NuttX |
|---|---|---|---|---|---|
| Fit for G1 (components, SoC/BSP split) | designed for it | designed for it | kernel only; components and build system ours | very good (Kconfig + devicetree, SoC/board split is native) | good (arch/chip/board tree, Kconfig) |
| G3 (runtime apps, unprivileged) | our loader + SVC ABI | possible, but services share the app-facing trust level | "restricted tasks" with per-task MPU regions [WEB]; no app loader, no stable syscall ABI | userspace (requires an MPU) + LLEXT loadable ELF extensions [WEB] | protected build (kernel/user split, requires an MPU) + ELF modules [WEB] |
| Without an MPU | same API, less protection (§ 4.6) | same | the MPU port needs an MPU; else plain tasks | **userspace unavailable without an MPU** [WEB] | protected build unavailable without an MPU [WEB] |
| Fault containment of services | yes (with MPU: real; without: restartable tasks) | no | partial | partial (user threads) | partial |
| Footprint (code) | ~8-12 KiB core [est] | ~6-10 KiB [est] | ~6-10 KiB [WEB, typical] | ~40-150 KiB with userspace, LLEXT, FS [est] | ~60-200 KiB [est] |
| RKNanoD port effort | none extra (it is the work) | same | small (CM3 port exists) | SoC + board port, devicetree bindings for every block | chip + board port |
| Learning goal ("my own nanokernel", project brief) | full | full | low | low (lots of framework to learn) | low |
| Licence | GPL-2.0-only + module exception (D-003) | same | MIT | Apache-2.0 (incompatible with GPLv2-only code in one binary [WEB]: Zephyr code cannot be taken into MUNIX) | Apache-2.0 (same remark) |
| Audio real-time class | designed in | designed in | priorities only | priorities + meta-IRQ [WEB] | priorities + POSIX RT |

Not candidates: **seL4** needs an MMU and has no M-profile port. **Tock** (Rust, MIT/Apache-2.0) and **Hubris**
(Rust, MPL-2.0) are good design references (Tock: MPU-isolated apps in a separate binary format loaded at runtime;
Hubris: static tasks, synchronous IPC, buffer "leases"), but Tock requires an MPU and Hubris has no runtime loading
[WEB].

### 2.2 Recommendation [P]
**Option A, our own nanokernel with microkernel interfaces and pragmatic trust.** Reasons:

1. **It is the only option that works the same with and without an MPU.** Zephyr userspace and NuttX's protected
   build both stop at "no MPU". Option A defines one task/IPC/SVC model; the MPU only adds hardware enforcement
   underneath (§ 4.5, § 4.6).
2. **It matches G2 literally.** The core holds only scheduling, IPC, time, interrupts and memory regions. Everything
   else is a component, and services sit outside the core behind IPC, so they can be removed, restarted or dropped to
   unprivileged mode later without API changes.
3. **The memory budget is tight** (§ 4): 224 KiB of code space for everything on core A. A framework kernel's fixed
   cost would eat most of the room the UI, FS and USB need.
4. **Learning and ownership** (project brief: "my own 100 % FOSS nanokernel"), and licence freedom for D-003: no
   inherited licence constraints from the kernel.
5. **Trust is pragmatic:** drivers, including all DMA programming, stay privileged in the kernel image (DMA bypasses
   any MPU, so an "unprivileged DMA driver" would be a fiction). Services start privileged as well, but are written
   as tasks with private state and IPC-only interfaces from day one.

**Fallback [P]:** if the own-kernel path stalls (e.g. after M2 in § 11), **Zephyr** is the closest fit: Kconfig,
devicetree, SoC/board separation, LLEXT for loadable code. That holds only with an MPU, and it brings Apache-2.0
into D-003. FreeRTOS is the minimal fallback for the kernel core alone.

### 2.3 Kernel objects and the core API [P]
| Object | Purpose | Notes |
|---|---|---|
| **Task** | thread of execution with a priority, a stack, a memory domain and a capability table | static tasks (kernel, services) declared at build time; dynamic tasks for apps |
| **Endpoint** | synchronous request/reply IPC (rendezvous) | `call(ep, msg, reply)`, `recv(ep)`, `reply(token, msg)`. Short messages (up to 6 words) in registers; bulk data through leases. The server inherits the caller's priority for the duration of the call (no unbounded priority inversion) |
| **Notification** | 32-bit event word per task; `signal(task, bits)`, `wait(mask, timeout)` | IRQ → task, driver → service, timer expiry; never blocks the sender (seL4 / Hubris-style) |
| **Lease** | lend a memory range (RO or RW) to a server for one call | the kernel checks bounds; with an MPU it maps the range for the server only while the call lasts |
| **Park** | a wait inside a driver call: `park(timeout)` blocks the calling task until `unpark(task)` (also from an interrupt) | apart from the notification bits, which belong to the task's service: a driver used by many tasks (storage) wakes its caller on its interrupt without taking one of their bits. One unpark that comes first is kept; the caller rechecks its condition (added 2026-12-25, munix design review D9) |
| **Timer** | one-shot / periodic, delivered as a notification bit | tickless, on the TIMER (§ 2.6) |
| **IRQ handle** | binds an IRQ line to a task's notification bit | the top half lives in the driver; the rest is task work |
| **Memory domain** | the set of regions a task may touch | MPU regions if present; a bounds table otherwise |

Size goal: kernel core ≤ 12 KiB code, ≤ 4 KiB data plus per-task control blocks (~128 B each) [est].

### 2.4 Scheduler [P]
* **Fixed-priority pre-emptive, 32 levels, O(1)** (a 32-bit ready bitmap and `CLZ`, which the Cortex-M3 has
  [ARM]). Round-robin with a time slice inside one level (apps only).
* **Priority bands:**

| Band | Levels | Who | Rule |
|---|---|---|---|
| ISR, kernel-unaware | above `BASEPRI` (pre-emption levels 0x00-0x38) | audio DMA period ISR (I2S ring), core-B doorbell top half, WDT pre-warning | never calls the kernel; only lock-free index updates; never masked by kernel critical sections |
| ISR, kernel-aware | 0x40-0xB8 | storage, USB, mailbox (other channels), GPIO, ADC, TIMER deadline, UART, I2C, DMAC1 (non-audio) | may `signal()` only |
| **RT audio** (task) | 31-28 | audio engine control (track transitions, ring watermarks, re-clocking) | bounded work per wake-up, no blocking file I/O |
| System high | 27-24 | storage / stream service (feeds the input ring) | |
| System | 23-16 | power and clock, input, USB, BT link, log | |
| Services | 15-8 | UI / display, library, settings | |
| Apps | 7-1 | all apps, time-sliced (default 10 ms) | an app can never outrank a service |
| Idle | 0 | `WFI`; checks the per-task software watchdog before kicking the hardware WDT | |

* Kernel critical sections use **`BASEPRI`, not `cpsid i`**, so the audio ISR is never delayed by kernel work
  (contrast: the stock firmware uses global `cpsid i` with a nesting counter [AP30 platform.md § Stock interrupt and
  OS-layer timing]).
* PRIGROUP: all 5 implemented bits as pre-emption bits (no sub-priority); SVCall at a kernel-aware level; **PendSV at
  the lowest level** for context switches [ARM; platform.md § Interrupt setup].
* Optional later: a CPU budget per app (sporadic-server style), so a busy-looping app cannot starve the other apps.
  Services are already protected by the bands.

### 2.5 IPC patterns [P]
* **Request/reply** for service calls (FS open/read, settings get/set, display flush). Clients block; servers run
  at the caller's priority while they serve it.
* **Notifications** for events (IRQs, "input event queued", "track changed", "battery low"). Event payloads sit in
  per-subscriber SPSC queues in the service's memory, and the notification is only the doorbell.
* **Leases** for bulk data (file reads into an app buffer, frame-buffer flushes). Zero copies: the server writes
  into the client's buffer through the lease.
* **No shared mutable state between services**, apart from documented SPSC queues. That is what makes it possible
  to move a service to unprivileged mode later (G2).

### 2.6 Time [P]
* **TIMER ch1 = global monotonic clock**: free-running 64-bit down-counter on the 24 MHz crystal, reloaded with
  the maximum value, never stopped. Both cores read it (time = max − value; read high, low, high again and retry if
  high changed). It does not depend on DVFS [platform.md § SysTick, TIMER].
* **Core A deadlines (tickless):** TIMER ch0 in one-shot mode is programmed to the next timer expiry and fires IRQ 19.
  When nothing is due, the CPU sleeps in `WFI` with no periodic tick. **Open point:** the TRM contradicts itself on
  the mode bit (the stock code shows that 0 = periodic reload) [platform.md § SysTick, TIMER]. T0 confirms the
  one-shot behaviour; if it turns out awkward, SysTick serves as the deadline source and is re-timed on every clock
  change.
* **Core B** reads ch1 for time and uses its own SysTick for deadlines (re-programmed from the parameter block when
  its clock changes), unless T1 shows that TIMER IRQs reach core B (PL-4).
* Wheel and keys: GPIO edge interrupts on GPIO2_0 / GPIO2_9 (GPIO2 supports edge mode [platform.md § GPIO]) instead
  of the stock 200 µs polling interrupt, which costs CPU time at low clocks [display_input.md § Constraints]. The
  ladder ADC is sampled from a kernel timer (10 ms while a key is down, slower when idle).
* **Watchdog [P]:** the hardware WDT (it counts pclk, so it is re-programmed on every APB clock change) is kicked only
  by the idle task, and only after every task registered as critical (audio engine, storage, input) has checked in
  within its period. The WDT runs in interrupt-first mode: the pre-warning ISR writes a crash record to PMU-SRAM
  (§ 4.1), and the second timeout resets.

### 2.7 Interrupt handling [P]
* One vector table in RAM at 0x03004000 (it must be there for the loader [platform.md § RKnanoFW image]); entries
  point to the kernel's dispatcher or to direct handlers in the kernel-unaware band.
* Top half in the driver: clear the level-triggered source (else it re-enters at once [TRM ch2.3]), take what the
  hardware needs, `signal()` the owning task. Everything else runs in task context.
* Clock changes (DVFS) follow the platform protocol: notify subscribers (`pre_change`/`post_change`), re-time WDT,
  UART, SD, VOP and SysTick, and tell core B [platform.md § Changing the PLL / core clocks]. **Core B is not held
  [P]:** its time base is the TIMER and its delays come from the parameter block, which is rewritten on every change
  (dualcore.md § Interfaces), so the stock-style hold handshake is not needed. The audio ring keeps running, because
  I2S clocks come from the ACODEC PLL, not the system PLL [AP30 platform.md § Stock clock policy].

---

## 3. The dual-core model: AMP

### 3.1 Roles [P]
| | Core A | Core B |
|---|---|---|
| Runs | kernel, drivers, services, apps | audio executive + codec / DSP modules |
| Owns | DMAC1 (incl. the I2S ring), I2S1, ACODEC PLL, DAC (I2C), storage, display, USB, all GPIO | HIFIACC, DMAC2, IMDCT36, SYNTH (core A releases their clocks and resets when a module needs them, as stock does for the MP3 blocks [AP30 dualcore.md § Accelerators]) |
| Power | always on | PD_HIGH on only while something decodes or modules are kept resident (§ 3.5) |
| Trust | kernel and drivers = trusted computing base (TCB) | executive = TCB (core B can write anything [dualcore.md § Isolation]); modules = untrusted-input processors |
| Debug | SWD JTAG0 (GPIO2_14/15, shared with the LCD reset) | JTAG1 shares pins with the DAC's I2C, so core B cannot be debugged while the DAC is in use [dualcore.md § board] |

Why not put apps on core B? Core B cannot be isolated from core A either, and the gapless design needs it for
decoding and DSP. Rejected [P].

### 3.2 Trust map (what "privilege-controlled" can and cannot mean here)
| Component | Privilege | Can it harm the system? | Containment |
|---|---|---|---|
| Kernel core, drivers, DMA programming | privileged, core A | yes (TCB) | review, tests, static analysis |
| System services | privileged at first (unprivileged later, if an MPU exists) | yes until moved | IPC-only interfaces, per-task watchdog, restartable |
| Apps | **unprivileged** always | with an MPU: no (only through allowed syscalls). Without one: through stray writes only; cannot mask IRQs or touch the NVIC [ARM] | MPU regions, or checked ABI plus fault recovery (§ 4.6); VM tier for untrusted code (§ 5.6) |
| Core-B executive | privileged, core B | yes (TCB): can reset core A through the CRU | small, reviewed, no file parsing in the executive |
| Codec modules | unprivileged on core B **if** core B has an MPU; otherwise privileged functions | parse untrusted files. A crafted file that exploits a decoder bug compromises core B and with it the whole SoC if there is no core-B MPU | core-B MPU sandbox if present; fuzzing on the host; bounds-checked builds; heartbeat + kill switch |
| Core A's view of core B | | core A must not trust any value core B writes | offsets only, no pointers, in shared structures; every index checked against the ring size; no core-A action on core-B data without validation (the stock code trusts every pointer [AP30 dualcore.md § Isolation]) |

**Honest verdict:** the kill switch (core A can always assert core B's reset, gate its clock and power PD_HIGH down
[dualcore.md § Isolation]) gives **fault containment**: a decoder that hangs or crashes on a bad file stops the
music, but not the system. It is **not a security boundary**, because privileged code on core B can reset core A.
"Privilege-controlled" therefore means: (1) apps unprivileged on core A, (2) codec modules unprivileged on core B if
its MPU exists, (3) the smallest possible privileged code on both cores.

### 3.3 Shared memory and the doorbell [P]
Everything shared lives in **one shared window at the start of HIGHRAM1** (0x01020000, 4 KiB control block) plus the
rings (§ 4.2). Layout of the control block:

| Item | Writer | Notes |
|---|---|---|
| ABI magic + version of the core A ↔ executive protocol | A | the executive refuses a mismatch and reports it |
| Parameter block: core-B clock, bus clock, TIMER ch1 frequency | A | rewritten on every clock change (dualcore.md § Interfaces) |
| Command ring (A → B), event ring (B → A): SPSC, fixed 32-byte records | one writer each | open, close, queue next stream, seek, flush, set DSP, module loaded in slot N, shutdown |
| Input ring header (compressed bytes) | A writes data / write index; B advances the read index | stream boundaries as in-band records (§ 7.2) |
| PCM ring header + segment queue | B writes PCM and segments; A's DMA consumes | § 7.2 |
| Heartbeat counter, state, fault record (PC, LR, cause) | B | core A checks it periodically |
| Log ring (text) | B | replaces stock's channel-3 print protocol |

Mailbox use: doorbell only. A write rings the other core's IRQ; the payload is just a hint (a ring id). The
receiver always re-reads the ring indices, so a lost or merged doorbell costs nothing.

| Channel | A → B | B → A |
|---|---|---|
| 0 | control: command ring has entries | event ring has entries (incl. READY, FAULT) |
| 1 | input ring advanced (data added / stream queued) | PCM ring advanced past a watermark; input ring below its low watermark |
| 2 | urgent: flush / stop now | urgent: fatal fault |
| 3 | spare | log ring has text |

Ordering rule: write the data, `DSB`, then write the index, `DSB`, then ring the doorbell [ARM; memory_map.md
§ Constraints]. DC-1 (which mailbox write raises the status bit) only changes the driver's write order; the driver
writes CMD and then DAT either way [dualcore.md § Mailbox].

### 3.4 The core-B module ABI [P]
A **module** is a relocatable code + data unit with a header, built from an ELF by our host tool (the same container
as apps, § 5.1, with a different type field). Core A loads it, relocates it to the slot's address, writes it into
HIGHRAM0 (code) / HIGHRAM1 (data), zeroes its bss, then sends `MODULE_READY(slot)`.

Header fields: magic, type (decoder / DSP / test), **module ABI major.minor**, name, version, formats handled
(four-character codes plus a probe hook), code / data / bss / stack sizes, accelerators needed (bitmask: HIFIACC,
IMDCT36, SYNTH, DMAC2), entry-table offset, relocation table, licence id string (for the licence report, § 1.3 /
§ 8.4), content hash.

Entry table (called by the executive; each call bounded):
| Entry | Purpose |
|---|---|
| `probe(head_bytes, len) → score` | format sniffing (MP4 AAC vs ALAC, etc.) |
| `open(ctx, stream_desc) → info` | parse headers through the executive's input-ring reader; returns rate, channels, bits, total samples, encoder delay / padding if the format carries them |
| `decode(ctx, out, max_frames) → frames / EOS / error` | one block into the executive's scratch buffer |
| `seek(ctx, sample) → byte position request` | the executive asks core A to reposition the input ring |
| `reset_stream(ctx, stream_desc)` | **next track with the same codec**: keep the module, reset its state (gapless fast path) |
| `close(ctx)` | free state |

Executive services offered to modules (a jump table, versioned with the ABI): input-ring read / skip / peek, scratch
allocation inside the module's data slot, accelerator calls (HIFIACC FIR/LPC/NN filters, IMDCT36, SYNTH, DMAC2
transfers), log, time. **Modules never touch the CRU, GRF, PMU, DMAC1 or SYSRAM**; they can't reach the outside
world except through these services. With a core-B MPU this is enforced; without one it is a coding rule plus review.

Fault policy: a module fault (HardFault, MemManage, BusFault, UsageFault on core B, a watchdog miss, or a `decode`
call that overruns its time budget) → the executive writes a fault record, rings channel 2 and spins. Core A asserts
the `cal_core` reset, marks the track as failed, restarts core B (reset, re-copy the initialised data, release:
33-42 µs measured on the Echo Mini [EM dualcore.md § Interfaces]), re-loads the modules if needed, and skips to the
next track. Core A also watches `GRF_SOC_STATUS1` (lockup bit) and the heartbeat [dualcore.md § Core B control].

**Implemented (munix, M8b part 1, 2026-12-19; built and checked in the emulator, device run pending):** module ABI
1.0 in `coreb/include/munix/coreb_module.h`, container `.mmod` from `tools/mkmod.py`, loader
`rk_coreb_module_place`, executive protocol 2.0. Differences from the proposal above: one stream per module, so
the entry points keep their state in the module and take no `ctx`; `open()` doubles as `reset_stream()`; `seek()`
takes and returns 32-bit frames; the service table is `read`, `skip`, `pos`, `log`, `time_us` (accelerators come
with FLAC); the header has no licence string or content hash yet (CRC-32 instead); FLUSH / SEEK abort a module call
that waits for input instead of a time budget. Engine details: munix docs/m8b.md. Protocol 2.1 (2026-12-19) adds
the test command `COREB_R_TIME` (timed load / store loops on core B, for T10's cross-domain timings; with the
executive's option `time_rows`, T22's arithmetic and pipeline rows too, linked into that image's executive only).
**Module ABI 1.3 (munix, 2026-12-22):** `svc->continues()`, valid during `open()`: 1 when the stream continues the
previous one with no gap (the same module decoded the previous stream to its end; no flush, seek, error or idle
silence came between). Filters that span samples keep their state then (the DSD module: its output lags by the
filters' delay instead of dropping it, so a gapless join is sample-exact; host-tested bit-exact against the whole
stream, and in ap30emu through the executive). Modules built for 1.2 keep working (same major).
**Module ABI 1.4 (munix, 2026-12-24):** DSP stages (`MMOD_TYPE_DSP`, `struct coreb_dsp`: configure / run / reset;
services.md § 10), placed by core A into the DSP code area (HIGHRAM0) and DSP data area (HIGHRAM1) and registered with
`COREB_R_DSP` (executive protocol 3.0, which retires `COREB_R_EQ`). Codec modules built for 1.2-1.3 keep working.
**Module ABI 1.5 (executive protocol 3.1):** `svc->read_at(off, dst, n)`, valid only during `open()` and `seek()`: n bytes
of the stream at any offset, while core B waits for core A. It returns fewer bytes only at the stream's end, and 0 when
core A can't answer. The sequential stream does not move. For lengths and exact seeks in files without an index (Ogg).

### 3.5 Module residency for gapless [P]
* **HIGHRAM0 = executive (8 KiB) + DSP library (12 KiB) + two module code slots (56 + 52 KiB).** HIGHRAM1 holds a data
  slot per code slot (§ 4.2).
* **Same codec next** → `reset_stream()`, no reload: the gapless fast path (audio.md § Gapless req. 4).
* **Different codec next, both fit in one slot each** → core A loads the next module into the idle slot while the
  current track still plays (a slot is ≤ 52-56 KiB code + ≤ 48 KiB data: ~5-10 ms at 10-15 MB/s [est storage.md
  § Gapless]).
* **A "wide" module** (needs both slots, e.g. a large AAC or WMA decoder) → the switch waits until the current
  decoder has decoded its last frame, then reloads. It is still gapless **if the queued PCM covers load + open**: a
  64 KiB PCM ring holds ~185 ms at 44.1 kHz / 32-bit slots, against an expected ~10 ms load + 5-65 ms open [EM
  dualcore.md § Gapless]. At 192 kHz the ring holds only ~42 ms, so wide-module switches there may gap.
* **When idle (paused, stopped)**, modules stay resident while PD_HIGH is on. Power policy: after N minutes of pause,
  power PD_HIGH down (HIGHRAM contents lost [TRM ch5.2]; DC-6 confirms) and reload on resume.

---

## 4. Memory

### 4.1 Budget (core A side) [P]
Sizes in KiB. "NOLOAD" = not part of the loaded image, cleared or filled by our code after entry (allowed in the
loader areas [memory_map.md § What the IDB loader occupies]).

| Range | Size | Use | Loaded? |
|---|---|---|---|
| **SYSRAM0** 0x03000000-0x03003FFF | 16 | MSP (exceptions, kernel) 4 KiB + static kernel/service task stacks 12 KiB | no (stack) |
| 0x03004000-0x0300FFFF | 48 | vector table (57 words, 256-byte aligned at 0x03004000), kernel + driver + service `.data` / `.bss`: task control blocks, IPC queues, FS caches (FAT sector cache, directory cache, per-file extent caches: ~10 KiB), input event queue, UI state, library page cache | yes (`.data`), zeroed by the loader (`.bss`) |
| 0x03010000-0x0302D4FF | 117.3 | **app arena** (code + data + stack + heap of the running app, or of a system app: library scanner, settings, USB mode screen) | no (app loader) |
| 0x0302D500-0x0304FFFF | 138.75 | **frame buffer** 296 × 240 × 2 = 142,080 B; its top 24 KiB lies in the loader area 0x0304A000-0x0304FFFF, which is fine because it is NOLOAD | NOLOAD |
| **SYSRAM1** 0x03050000-0x03087FFF | 224 | all core-A code + rodata (kernel ~12, SoC + device drivers ~40, FS ~24, audio engine + DAC ~12, UI toolkit + font renderer ~40, USB device stack ~16, BT link ~4, app runtime ~10, library ~16, settings / log / libc ~12: ~186 KiB [est], ~38 KiB spare) | yes (section 0 code) |
| 0x03088000-0x0308FFFF | 32 | loader area, NOLOAD: storage scratch (cluster bounce buffer, USB MSC sector buffers), cover-art decode input | NOLOAD |
| **PMU-SRAM** 0x03090000-0x0309BFFF | 48 | **fallback PCM ring** (DMAC1 streams from HIGHRAM1: M3b, 2026-12-22, so it is not needed for that; § 10 R2; the Echo Mini FOSS firmware puts its ring here [EM audio.md]); otherwise glyph / thumbnail cache | NOLOAD |
| 0x0309C000-0x0309EFFF | 12 | kernel log ring (survives soft resets [EM memory_map.md]) | NOLOAD |
| 0x0309F000-0x0309FFEF | 4 | persistent record: boot counter, last crash record, update trial state, resume position | NOLOAD |
| 0x0309FFF0-0x0309FFFF | 0.02 | left alone (stock reboot flag area) [memory_map.md] | — |

* **Core A total: 640 KiB.** Loaded bytes stay outside both loader areas (the pre-flight check in test_images.md
  § Common design becomes a build step, § 6.3).
* **Full frame buffer vs band [P]:** keep the **full** 296×240 buffer for the system UI (simple partial updates,
  transitions, cover art, no re-render per band). When a **fullscreen app** runs, the frame buffer is **lent** to it
  (§ 5.5): the app's arena then grows to 0x03010000-0x0304FFFF = **256 KiB contiguous**, and the system UI redraws
  everything when the app returns. The **band alternative** (296 × 40 × 2 = 23 KiB) frees ~115 KiB for apps
  permanently, at the price of re-rendering per band. **Decided after T2 (2026-11-25): full buffer** (D-006
  confirmed; full-frame DMA flush ~5 ms at 200 MHz, CPU free meanwhile). **Implemented (munix services/display,
  2026-12-21; emulator-checked; T13 passed on the device the same day):** the buffer in the panel's native order (MADCTL 0x00, so
  flushes run with the scan, display_input.md § Tearing), dirty screen-column ranges flushed as contiguous native
  rows, at most once per panel period (16.68 ms), the task sleeping during the DMA. ap30emu: at the same 60 fps it
  leaves ~65 % more CPU than drawing through panel windows.
* **Code space is the tightest budget** (224 KiB). Relief valve [P]: rarely used services (library scanner, USB mass
  storage mode screen, settings UI, BT pairing UI) are built as **system apps**: same container as apps, shipped in
  the firmware slot, trusted, loaded into the app arena only when needed (§ 4.3).

**As built (the AP30 player, 2026-12-27; core A).** The table above is the first plan; this is what the image uses.
The buffers' places are in the product's `component.toml`, the build checks them.

| Range | Size (KiB) | Use |
|---|---|---|
| 0x03000000-0x03003FFF | 16 | main stack, from 0x03004000 down |
| 0x03004000-0x03011FFF | 56 | vector table; data and bss of the kernel, the drivers and the services (about 2 KiB free) |
| 0x03012000-0x03034AFF | 138.75 | frame buffer |
| 0x03034B00-0x0304FFFF | 109.25 | app area: the UI app |
| 0x03050000-0x03083FFF | 208 | code and constants (173 used) |
| 0x03084000-0x03087FFF | 16 | the player's sector buffer |
| 0x03088000-0x0308FFFF | 32 | image fonts, the browser's chunk and its app side |
| 0x03090000-0x0309FFFF | 64 | the player's folder tables, fonts, themes, settings store, USB buffers, resume lookup, internal volume; largest hole about 4.5 |

### 4.2 Budget (core B side, HIGHRAM, only while PD_HIGH is on) [P]
| Range | Size | Use |
|---|---|---|
| **HIGHRAM0** 0x01000000-0x01001FFF | 8 | core-B executive: vector table at offset 0 (core B sees HIGHRAM0 at address 0 [TRM fig 2-1]), scheduler for its two contexts, mailbox, ring code, fault handler |
| 0x01002000-0x01004FFF | 12 | DSP code area: the DSP stages' code, packed (module ABI 1.4, services.md § 10; the EQ stage uses 700 bytes) |
| 0x01005000-0x01012FFF | 56 | module code slot A |
| 0x01013000-0x0101FFFF | 52 | module code slot B |
| **HIGHRAM1** 0x01020000-0x01020FFF | 4 | shared control block (§ 3.3) |
| 0x01021000-0x01022FFF | 8 | core-B stacks (executive + module context) |
| 0x01023000-0x0102EFFF | 48 | module data slot A (data + bss + scratch) |
| 0x0102F000-0x0103AFFF | 48 | module data slot B |
| 0x0103B000-0x0104AFFF | 64 | **input ring** (compressed stream bytes, written by core A's stream service) |
| 0x0104B000-0x0105AFFF | 64 | **PCM output ring** (read by DMAC1 → I2S1), DMAC1 streaming from HIGHRAM1 works (M3b, 2026-12-22 and 26) |
| 0x0105B000-0x0105BFFF | 4 | decode scratch: one block of 512 stereo frames, where the stages run in place |
| 0x0105C000-0x0105FBFF | 15 | DSP data area: the stages' data and bss, packed |
| 0x0105FC00-0x0105FFFF | 1 | DSP parameter area (`COREB_R_DSP` CONFIG) |

* 64 KiB of PCM = ~185 ms at 44.1 kHz with 32-bit slots, ~370 ms when 16-bit sources are packed two per FIFO word
  (I2S `HWT` [audio.md § I2S controller]), ~42 ms at 192 kHz.
* 64 KiB of input = ~0.6 s of CD-quality FLAC, ~0.2 s of DSD64; DSD256 (2.8 MB/s) gets a reduced guarantee
  (storage.md § Requirements 2).
* The stock modules use up to ~232 KiB of HIGHRAM1 (APE) [AP30 audio.md]. Our slot sizes assume small FOSS decoders
  (§ 7.7). A decoder that does not fit a slot pair is not in scope.

### 4.3 Overlays vs a fixed layout [P]
* **Fixed layout for the kernel and resident services**: no stock-style overlay windows. Stock overlays exist
  because the SDK packs ~4,000 functions into 640 KiB [AP30 memory_map.md § How the stock firmware divides RAM]; we
  can choose what to keep.
* **Loadable units instead of overlays:** apps, system apps and core-B modules, all in one relocatable container
  format, loaded into dedicated areas (app arena, module slots). Unlike overlays they have a defined ABI, so they
  can be built and versioned separately.
* **Resources** (fonts, images, strings, system apps, modules) are read from a read-only resource store inside the
  booted firmware slot (§ 8.2) and streamed, never fully loaded (fonts ~2 MiB, images ~29 MB in stock
  [display_input.md § Constraints]).

### 4.4 Per-app memory [P]
* **One foreground app at a time** in the arena (the device has one screen and one input focus), plus resident
  services. Background apps are out of scope for v1. A "music keeps playing while a game runs" scenario needs no
  background app, because the player is a service.
* Inside the arena: `code | rodata | data | bss | heap → … ← stack`, with a guard (MPU no-access region, or a canary
  word checked on every context switch) between heap and stack.
* An app declares its code, data, bss, stack and heap needs in its header. The loader refuses an app that does not
  fit (or asks for a fullscreen lease when it needs more than 117 KiB).

### 4.5 MPU region plan, for a chip that has one; the AP30's cores have none (ARMv7-M PMSA: up to 8 regions, power-of-two sizes ≥ 32 B aligned to their size, 8 subregions per region ≥ 256 B, higher region number wins on overlap, `PRIVDEFENA` keeps the default map for privileged code [ARM]) [P]
**Core A, app task (normal mode)**:
| Region | Range | Attributes | Why |
|---|---|---|---|
| 0 | 64 KiB @ 0x03010000 | RW, XN, unprivileged | arena, first part |
| 1 | 64 KiB @ 0x03020000, subregions 0-5 enabled (to 0x0302BFFF) | RW, XN | arena, second part (the last 5.3 KiB stay kernel slack) |
| 2 | app code segment, aligned by the loader to its power-of-two size | RO, executable | W^X for the app's code (overlaps 0/1, higher number wins) |
| 3 | stack guard, 32 B at the stack limit | no access | catches stack overflow |
| 4-6 | leases (a kernel buffer the app may read, a shared event queue, a resource page) | per lease | mapped per call or per session |
| 7 | spare | | |

**Core A, fullscreen app:** regions 0-1 become 64 KiB @ 0x03010000 + 128 KiB @ 0x03020000 + 64 KiB @ 0x03040000 (RW, XN),
covering the arena and the lent frame buffer.
**Privileged kernel:** `PRIVDEFENA` = 1, plus (optionally) an XN region over SYSRAM0 data and a read-only region over
the kernel's code, to catch kernel bugs too.
**Services moved to unprivileged mode (later):** own data region + leases. Peripheral access stays in the drivers
(the services call them through IPC), because the drivers program DMA.
**Core B, if it has an MPU:** executive privileged; module context unprivileged with: its code slot (RO, X), its data
slot (RW, XN), the input ring (RO, XN), the executive's PCM scratch (RW, XN), the accelerator window it declared
(Device, RW, XN), and a stack guard.
Context-switch cost: up to 8 `RBAR`/`RASR` pairs ≈ 16 stores, a few hundred nanoseconds at 200 MHz [est].

### 4.6 Fallback without an MPU [P]
**Applies to both cores: neither has an MPU (T0 and M3, 2026-11-25).** This section is the protection design, not a
fallback.
Layered, each layer cheap:
1. **Unprivileged mode anyway.** Apps run in unprivileged thread mode on PSP: they still cannot mask interrupts, use
   `CPS`, or touch the NVIC, SysTick, SCB or VTOR [ARM]. Kernel pre-emption, time slicing and the per-app watchdog
   keep working **unless the app corrupts memory**.
2. **Checked ABI.** Every syscall argument is validated: pointer ranges must lie inside the caller's arena or a
   lease, handles must be in its capability table, sizes are bounded. A buggy app cannot use the kernel as a
   confused deputy.
3. **Corruption detection.** Canaries at the arena edges and stack limits, checked on every context switch and
   syscall; a checksum of the vector table and of the kernel's critical tables, checked by the idle task. A detected
   corruption → kill the app; if kernel state is affected → controlled reboot.
4. **Fast recovery.** The hardware watchdog plus a persistent resume record (PMU-SRAM, § 4.1): after a reboot the
   player resumes the track and position within a few seconds ("reboot to music").
5. **Trust tiers for apps** (§ 5.6): native apps are installed only with the user's explicit consent ("this app
   runs with full access to the device"); untrusted code runs in the **interpreted tier**, which isolates in software
   at a CPU cost.
6. **Core B without an MPU:** codec modules are trusted code compiled from known sources and fuzzed on the host;
   third-party codec modules are allowed only after the user opts in.

**Implemented (munix M10a, 2026-12-19; passed on the device 2026-12-21):** layers 1-2 and the stack part of
layer 3. User tasks (`K_TASK_USER`, `k_task_create_user`) run unprivileged with a region; `SVC #0` switches the
task to privileged thread mode and resumes it in a trampoline that calls the kernel like any function (so syscalls
block normally), `SVC #1` returns; the context switch keeps each task's privilege. A fault in a user task's own
code ends that task (`fault_user_hook` ahead of the image's fault handler; the task's stack pointer is not trusted),
a fault in kernel code still resets. Stack canary: a **64-byte zone** at the bottom of the stack, checked whenever
the task leaves the CPU (a one-word canary was stepped over by a recursion in the emulator pre-check), and the
stack pointer itself compared with that zone on every system call (built 2026-12-24: a task that yields when no
other task is ready never leaves the CPU, and once input stopped waking every 500 µs M10a's recursion ran 36 KB
into its own task struct; four instructions a call). A stack pointer moved far past the bottom between two calls
stays undetectable without an MPU. The hardware watchdog is also
kicked from the watchdog timer while every critical task is on time, so a CPU-bound app (a game, a hang) starving
the idle task does not reset the device. Details: munix docs/m10a.md.

**Null pointers (D-049, built 2026-12-29; the watch itself measured on the device with [T32](../milestones/t32.md), the kernel's use of it
only in the emulator so far):** a store to 0x0000-0x3FFF goes to the boot ROM, which ignores it ([memory_map.md](memory_map.md)). One of core A's four data
watchpoints [AP30 device: DWT_CTRL 0x4F000000, largest range 2^15 bytes] covers the 16 KiB for writes and raises
DebugMonitor, priority 0, 1 to 3 instructions after the store; without privilege and inside critical sections too. It
goes the way of a fault: `fault_user_hook` ends the app, else the run ends. The event can overtake an `SVC` right behind
the store; the hook takes that call back (SHCSR.SVCALLPENDED). With PRIMASK set the event is lost, only the
watchpoint's MATCHED bit tells. A watchpoint is no MPU: it reports after the store, for a few power-of-two ranges, for all
code alike. Interface: `port_watch_stores()` (munix/port_watch.h).

**Implemented (munix M11a, 2026-12-20; passed on the device 2026-12-21):** layers 3 and 4.
* Arena canaries = **guard zones** of 64 bytes below and above the app's region (address-dependent pattern),
  checked with the stack canary whenever the app leaves the CPU; a hit ends the app (GUARD).
* Instead of a checksum of "the kernel's critical tables", which change all the time: a **seal** (hash of the fixed
  fields and the address) on every task struct, checked at every switch for the task switched in and for a user task
  leaving (both tasks until the design review's K6, 2026-12-25), and for every task by the monitor; and the
  **integrity monitor** (CRC-32 per 4 KiB chunk of the code, read-only data and vector tables), run by a task one
  priority step above the apps rather than by the idle task, which a CPU-bound app starves. 88 KiB per 477 ms.
* Kernel state found corrupted → controlled reboot (reason and address kept in PMU-SRAM, DAC muted); the player
  resumes the track and frame saved twice a second: the music was back 0.72 s after each reboot in the emulator.
* Not caught: stores into data that changes (kernel variables, buffers); shown by the test. Only an MPU or the
  interpreted tier (M11b) close it. Details: munix docs/m11a.md.
* **Base tasks too** (built 2026-12-27, ap30emu only): the saved stack pointer of every task is compared with its
  stack's start at each switch. An app below it ends (STACK), a base task below it means that a neighbour's RAM is
  gone: controlled reboot (`K_CORRUPT_STACK`), the task recorded. The canary alone missed a real case: a call chain
  stepped over the zone without writing to it. It finds a task only if it is switched out while it is that deep; a
  deep call that has returned by then is not seen.

---

## 5. Apps

### 5.1 Container format [P]
**Recommendation: our own small container, generated on the host from a normal ELF.** Rejected alternatives:
loading ELF directly on the device (the parser costs code and RAM on every load; every relocation type must be
supported); pure position-independent code with a GOT (`-fpic -msingle-pic-base`, r9 as the data base: needs a
pinned register, toolchain quirks, and a GOT for data pointers anyway).

* The app is linked at address 0 (code) and at a separate base (data) with relocations kept (`--emit-relocs` / `-q`).
  The host tool (`mkapp`) keeps only `R_ARM_ABS32` (word relocations, tagged code-relative or data-relative); PC-relative
  branches need nothing. It **rejects** any other relocation type (`MOVW`/`MOVT` absolute pairs, TLS, etc.) and
  prints which object caused it. GCC's default literal pools for Cortex-M3 produce only ABS32 [ARM toolchain behaviour;
  verify with our build].
* Layout: `header | code | rodata | data image | relocation table | resources (icon, strings) | signature block
  (optional)`.
* Header: magic, container version, type (app / system app / core-B module / VM bytecode), **app ABI major.minor**,
  id (reverse-DNS string), name, version, required permissions (§ 5.4), sizes (code, rodata, data, bss, stack, heap
  minimum), entry offset, fullscreen flag, minimum SoC / board features (e.g. `display≥296x240`, `keys:dpad,a,b`),
  SHA-256 of the body.
* Prior art (design ideas only): Flipper Zero's FAP (ELF-based, relocated on the device), Tock's TBF (header +
  binary, MPU-sandboxed), Pebble's app bundles [WEB].
* **Implemented (munix M10b, 2026-12-20; emulator-checked):** container version 1, a 128-byte header (magic, version,
  type, ABI, flags, permissions, app version, code / data / bss / stack sizes, entry, relocation count, 32-byte id,
  16-byte name, SHA-256 of the body) | code image | data image | relocation words (bit 31 word in the data image,
  bit 30 points into it, low 30 bits the offset), as the core-B modules. ABS32 only confirmed for GCC's default
  Cortex-M3 output; `-mpure-code` produces MOVW / MOVT and is refused. Resources, the signature block, the
  minimum-feature list and the heap minimum are not in version 1.

### 5.2 Loader [P]
1. Read the header from storage, check the magic, container version, ABI range, hash and fit (sizes vs arena or
   fullscreen arena).
2. Check permissions against the user's grants (stored per app id in the settings store); ask on first launch.
3. Copy code and data into the arena, apply the relocations (ABS32: add the code or data base), zero the bss, set up
   the stack and the guard.
4. Create the task (app band, unprivileged, PSP), build its capability table from the granted permissions, program
   its memory domain (MPU or bounds table), start at the entry with `argc/argv`-style launch parameters.
5. Loader code goal: ≤ 2 KiB [est]. The same loader (minus the task creation) places core-B modules.

**Implemented (munix M10b):** steps 1, 3 and 4 in place: the whole file is read into the arena, checked and laid
out where it lies (header | code | data | bss over the relocation words | start block | heap | stack); nothing is
copied. Step 2 waits for permissions that ask (display and input are default-yes). The core-B module loader stays
separate (different slots, CRC-32). Measured in the emulator at 48 MHz: placing a 1.6 KiB app 11-12 ms, mostly the
SHA-256 (about 1.65 µs per byte) and zeroing a 160 KiB arena.

### 5.3 Syscall ABI and versioning [P]
* `SVC #0` with the syscall number in r12; arguments r0-r3 (further arguments through a pointer to a struct the
  kernel validates); results in r0 (status) and r1. The SVC handler validates everything before it touches anything
  (§ 4.6).
* **Stable numbering, append only.** A syscall is never renumbered; a changed semantic gets a new number.
* **ABI version = major.minor.** Minor = new syscalls only (an app built for 1.3 runs on a kernel that implements
  1.5). Major = a breaking change; the kernel keeps support for the previous major for at least one release
  through a compatibility table.
* **`libsys`**: a small static library that wraps the SVCs and gives C prototypes, so apps never hard-code numbers.
  It is the SDK's core, together with the headers, the linker script, `mkapp` and an emulator target (later).
* **Implemented (munix M10a / M10b):** ABI 1.1 = 1.0's eight calls (ABI, exit, yield, sleep, time in µs, wait,
  IPC call, log) + `SYS_TIME_MS` (apps link no libgcc, so no 64-bit division). Display and input are service
  protocols on capability slots 0 and 1 (`munix/app.h`); a service checks request pointers against the caller's
  region through `k_caller(token)`. Capabilities belong to a task's life, not to its reply-token generation (the
  first M10a version mixed them up: only an app's first call got through; found in the M10b pre-check).
* **ABI 1.3 (2026-12-23):** capability badges: the kernel stamps a slot's badge into bits 24-31 of a request's word 0,
  so one server endpoint can serve several services (services.md § 2). Also the frame-buffer lease, and the service
  capabilities 2-5 (player, browser, settings, system; `munix/svc_*.h`). Apps built for 1.0-1.2 run unchanged.
* **Small syscall set** (~25): task (exit, sleep, yield, time), IPC to granted endpoints (call, wait), memory (heap
  grow inside the arena), and thin stubs for the service protocols (file, display, input, audio control, settings).
  Service protocols are versioned per endpoint, so the kernel syscall set stays small and the services can evolve.

### 5.4 Permissions = capabilities [P]
Each permission grants one or more **endpoint handles** in the app's capability table. Without the handle, the
service is unreachable. The kernel checks nothing else: the capability is the permission.

| Permission | Grants | Default |
|---|---|---|
| `display.window` | draw into a window through the UI service (system toolkit, fonts) | yes |
| `display.fullscreen` | frame-buffer lease + flush, exclusive input focus | ask |
| `input` | key and wheel events while in the foreground (system keys stay with the system, § 5.5) | yes |
| `fs.private` | the app's own directory `/apps/<id>/` (read/write) | yes |
| `fs.music.read` | read-only access to the music library volumes | ask |
| `fs.all.read` / `fs.all.write` | whole volumes (file managers) | ask (write: explicit warning) |
| `audio.control` | play / pause / queue / volume of the system player | ask |
| `audio.pcm` | an app PCM stream (game sound), see § 5.5 | ask |
| `library.read` | query the media library (titles, artists, covers) | ask |
| `settings.own` / `settings.system` | own settings / system settings | yes / system apps only |
| `bt.control`, `usb.control`, `power.control` | BT link, USB mode, power and sleep | system apps only |

Grants are stored per app id and hash: a new app version with new permissions asks again. **Without an MPU, only the
interpreted tier enforces permissions against a hostile app.** For native apps, permissions protect against bugs and
make intent visible (§ 4.6).

### 5.5 Crashes, hangs and games [P]
* **Crash** (MemManage, BusFault or UsageFault in the app's unprivileged context, a canary hit, an invalid
  syscall): the kernel stops the task, revokes its handles and leases (incl. the frame-buffer lease), frees the
  arena, gives input focus back to the shell, logs a crash record (PMU-SRAM ring), and the shell shows "app stopped".
  **Audio is untouched:** the player service and core B don't depend on apps.
* **Hang:** apps are pre-emptible (time slice), so the system stays responsive. An app that stops taking input
  events for N s is flagged; the user can kill the foreground app with a **system key chord**. The ladder reads only one
  key at a time (two held ladder keys read as the lower-voltage one [display_input.md § Key ladder]), so a chord must
  pair Power (its own GPIO) with one ladder key. Proposal: Power + B held 1 s, decided well before the 2 s power-off
  hold and the 8 s hardware reset, which cannot be disabled [display_input.md § Power key; peripherals.md § 1
  Constraints]. Never D-pad Right (the loader key).
  **Implemented (munix M10b, emulator):** Power + B held 1 s kills the app in front (1001 ms measured); Power must
  go down first, every key is kept from the app while Power is held; N = 5 s (the oldest unread event's age) turns
  the status bar red. Passed on the device (M10b R1, 2026-12-21).
* **Audio is untouched, implemented (munix M10b part 2, emulator):** the player is a service task (priority 16,
  above the display service and every app) that owns core B and the output; apps never reach it (no `audio.*`
  capability yet). The card is shared through a block server task, so the app loader's reads queue behind the
  player's at most one read long. Emulator: a 441 Hz tone recorded unbroken (no irregular period in 53 s) through
  ten crash tests, app loads, two chord kills and Snake; passed on the device (M10b R1, 2026-12-21).
* **Display for games:** `display.fullscreen` gives the app the frame buffer (296×240 RGB565, its address in the
  app's memory map) and a `flush(rect)` call that the display driver turns into DMA bursts on DMAC1 request 14,
  asynchronously, with a completion notification. Frame pacing: TE sync if T2 / DI-3 show that TE reaches a SoC
  pin, else a timer. Window apps use the UI service's drawing calls (text, images, rectangles) and never see pixels.
* **Input for games:** an event queue (press, release, long press, repeat, with timestamps) plus lossless wheel
  deltas [display_input.md § Interfaces]. **System keys** stay with the system: Power / wheel press (screen, power
  menu), the volume wheel (unless the app holds `input` + the wheel-as-input option), and the kill chord.
  Everything else goes to the foreground app.
* **Game sound (`audio.pcm`), later:** the app writes 16-bit PCM at a fixed rate into a lease-backed ring; core B
  mixes it into the output after the music DSP (linear resampling to the current output rate). Out of scope for v1.
* Emulators (e.g. the Game Boy emulator that the public [hidizs-ap30-game-emu](https://github.com/nkahoang/hidizs-ap30-game-emu) project runs in a stock game slot [WEB]) need
  native speed and the fullscreen lease: they are the reason the native tier exists.

### 5.6 Trust tiers [P]
| Tier | Runs as | Isolation with MPU | Isolation without MPU | Use |
|---|---|---|---|---|
| **System apps** | native, unprivileged, shipped in the FW slot | MPU | trusted (same source as the kernel) | library scanner, settings, USB mode, file browser |
| **Native apps** | native, unprivileged | MPU + capabilities | checked ABI + recovery only; installed with an explicit "full access" consent | games, emulators, e-book with heavy rendering |
| **Interpreted apps** | bytecode inside a VM, which is itself a system app | MPU around the VM | **software isolation by the VM** | untrusted small apps, widgets, scripts |

VM candidates (to evaluate on code size, RAM and speed): a WebAssembly interpreter (e.g. wasm3, MIT), Lua 5.4 (MIT),
Berry (MIT), MicroPython (MIT) [WEB]. Because the VM is an app in the arena, it costs nothing in the kernel's code
budget.

**Built (munix M11b, 2026-12-20; passed on the device 2026-12-21):** our own interpreter
for the integer subset of WebAssembly 1.0, written from the W3C Core Specification (D-016, approved 2026-12-23:
the interpreted tier's VM; the third-party candidates above are no longer pursued). The VM is a native app (10 KiB code,
52 KiB bss), embedded in the image as a system app; a `.mapp` of type 2 carries a module, run with the module's own
permissions. **Isolation by run-time checks, no validator:** every memory, stack, index and signature access is
checked when it happens, so a module's stores stay in its 64 KiB memory; the M11a limit (a store into kernel data)
becomes an out-of-bounds trap. The SDK headers built for `__wasm__` give a module the same API as a native app, so
one source builds for both tiers (Snake). Emulator: ten hostile attempts trapped or refused with the music playing;
host: 52 results equal to native, 1,500 mutated modules clean under the sanitizers. Details: munix docs/m11b.md.

---

## 6. The component system

### 6.1 Build-time configuration [P]
**Recommendation: TOML manifests + a small Python generator** (stdlib `tomllib`, no extra dependency), not Kconfig,
for now. Reasons: a small project, readable files that double as documentation, and simple dependency rules. Kconfig (e.g. via `kconfiglib`) stays an option if the configuration
space grows.

* **`components/<name>/component.toml`** declares: `name`, `layer` (`hal | kernel | soc-driver | device-driver |
  service | app-runtime`), `provides` (interfaces, e.g. `dac`, `panel`, `blk`), `requires`, `options` (typed, with
  defaults), `sources`, **resources** it claims (IRQ lines, DMA channel / request, NOLOAD buffers with sizes and a
  region, a priority band), and `licence` (SPDX id; feeds the licence report, § 8.4).
* **`products/<product>.toml`** selects a BSP and the optional components (e.g. `codec-flac`, `codec-mp3`,
  `dsp-peq`, `usb-uac`, `bt-jieli`, `app-runtime`, `vm-wasm`) and overrides options.
* **The generator** resolves dependencies and writes: `config.h`, the init table (driver init levels, service task
  table), the device-instance table from the BSP, the linker script with every region and buffer placed, and a
  **memory report** (budget vs use per region). It fails the build on: two components claiming the same pin, IRQ,
  DMA channel or request; any loaded byte in a loader area; a region over budget; a missing provider.
* The pre-flight rules of test_images.md § Common design (vector table at 0x03004000, SP inside RAM, odd reset
  address, three stage3 records, image ≤ one slot) become generator and packer checks.

### 6.2 How a BSP declares its parts [P]
A BSP is data plus a few board hooks:
* `board.toml`: product name, display geometry, memory-budget overrides, **device instances** (`compatible`, bus,
  address, pins, GPIO roles) and the **keymap** (ADC ranges → logical keys, encoder pins and direction, power-key
  pin and polarity).
* `board.c`: only sequences that can't be expressed as data (e.g. a power-up order with waits), written against the
  driver APIs.

Example (AP30, abridged; values from the specs):
```toml
[board]
name = "hidizs-ap30"
display = { w = 296, h = 240, format = "rgb565" }

[[device]]
id = "dac0"
compatible = "cirrus,cs43198"
bus = "i2c1"
pins = "group-c"
addr7 = 0x33
gpio = { mute = "GPIO2_1", power = "GPIO2_2", line_b = "GPIO2_14", amp = "GPIO1_4" }   # roles [?], AU-A1

[[device]]
id = "panel0"
compatible = "jadard,jd9853"
bus = "vop-i8080-8bit"
reset = "GPIO2_15"
col_offset = 24

[[device]]
id = "bl0"
compatible = "pwm-backlight"
pwm = "pwm0.0"
pin = "GPIO2_4"
freq_hz = 15000

[keys.ladder]
adc = 1
released = 950
ranges = [ [0, 69, "RIGHT"], [100, 183, "UP"], [200, 309, "LEFT"], [320, 429, "DOWN"],
           [442, 559, "SELECT"], [560, 679, "START"], [700, 849, "B"], [850, 949, "A"] ]

[keys]
power = { pin = "GPIO2_5", active = "high" }
wheel = { a = "GPIO2_0", b = "GPIO2_9" }
loader_key = "RIGHT"     # never an action at boot (recovery)
```
(display_input.md § Key ladder, § Power key, § Volume wheel; audio.md § Wiring; display_input.md § Backlight.)

### 6.3 Driver discovery [P]
* **Static binding:** the generator emits a const device table. Each driver registers a `compatible` string and an
  init level in a dedicated linker section; at boot the kernel walks the levels (HAL → SoC drivers → device
  drivers → services) and binds instances to drivers. No runtime bus scanning.
* **Identification, not discovery:** drivers may read chip IDs (CS43198 device ID [audio.md T5a], panel ID) to pick
  a variant or to fail loudly. This also covers the Echo Mini's two panel variants [EM display_input.md].

### 6.4 Echo Mini differences known so far [EM]
| Part | AP30 | Echo Mini | Effect on components |
|---|---|---|---|
| Panel | 296×240, JD9853-class controller, 8-bit i8080 via VOP, DMA flushes | 320×170 ST7789-type, two variants (ID read), row offset 35, CPU-written pixels in stock | separate `panel-st7789` driver; geometry from the BSP; the UI must not hard-code 296×240 |
| DAC | 1 × CS43198 on I2C1C, 7-bit 0x33 | 2 × CS43131 dual mono on I2C0 (GPIO2_10/11), 8-bit 0x60 / 0x66 | separate `cs43131` driver with a dual-mono mode; balance via per-chip volume |
| DAC reset / mute | GPIO2_2 = DAC supply / reset [measured M7a]; GPIO2_1 = mute line [AP30 ?] | GPIO2_1 = 1 ms reset pulse | BSP GPIO roles |
| Backlight | PWM0 ch0 15 kHz | PWM, 10 kHz in later FOSS work, DUTY = off time | BSP options |
| USB DAC | Realtek ALC5686 behind a switch | RKNanoD's own USB audio class | `usbdac-ext-realtek` (AP30 only) vs `usb-uac` (both possible) |
| Headphone detect | GPIO0_13 = 3.5 mm, 1 = plugged [measured]; 4.4 mm detect not found (not GPIO2_8, not the DAC) | GPIO2_8 = 4.4 mm, GPIO0_13 = 3.5 mm | BSP |
| Keys | ladder above + wheel | different layout, **not documented in our specs yet** | BSP keymap; to collect once an Echo Mini is available |
| SoC, RAM, loader, core B | same | same (stock modules = AP30 + 2) | everything below the BSP is shared |
Sources: audio.md § Echo Mini differences; display_input.md § Echo Mini differences; peripherals.md § 2.

---

### 6.5 The UI layer: generic code, the board's shape, the product's configuration (D-028) [P]
The design system (tokens, colour roles, components, the screen template) is in [ui.md](ui.md).
MUNIX is built for hardware devices in general, not for one product (D-001). The UI follows the same split as the
kernel: generic code, data from the board, choices from the product.

| Layer | Holds | Where |
|---|---|---|
| **Board** | The panel as a fact: size, pixel format, and its visible shape (rounded corners: `corner_radius` measured, `corner_margin` kept clear; later other shapes such as a notch or a round panel). The build turns the shape into the hidden span of every row (`BOARD_DISPLAY_INSET_*`). | `boards/<board>/board.toml` |
| **UI core** | Generic layout and drawing. It asks for the visible columns of a band of rows (`span(y0, y1)`) and never names a product. It provides bars, lists, text, progress and cover widgets, text fitting with an ellipsis, the themes (palette, accent), the row sizes (D-026) and the two font styles (D-027). | `ui/core` |
| **Screens** | One component per screen: main menu, folders, Now playing (both layouts), settings. They are built from the core's widgets. A music player's screens belong to the player, not to MUNIX; `ui/pages` has the general ones for a small firmware. | `products/ap30-player/ui/`, `ui/pages` |
| **Product** | Which screens, which theme defaults, the metrics (bar heights, row sizes, cover sizes, text sizes), and any product-specific screen, module or app as its own component. | the product manifest and its UI options (generated into C tables by `tools/gen.py`) |

**Rules:**
* Nothing in `ui/` names a board or a product. A product-specific variant (a screen, a theme, an app) is a separate
  component that the product manifest chooses.
* Layout follows the panel's shape:
  * content stays inside the visible span of its own rows;
  * a list keeps one text column across its rows (the column of its deepest inset), while row highlights may taper
    into the corner;
  * text that doesn't fit is cut with an ellipsis;
  * bar titles are centred between the bar's side elements.
* Metrics and colours are configuration, not code: a product changes them in its manifest, and a user changes the
  exposed ones in Settings (D-025, D-026, D-027).
* **Review:** host-rendered drafts apply the same span function as the build (`tools/gen.py display_insets`).
  ap30emu's window shows the glass mask and the 62 px circle over a running image (F2 / F3, `--mask` / `--lines`); its
  headless frame dumps are the raw panel.

On the AP30 (radius 60 px, margin 2): row 0 loses 62 px at each end, row 9 loses 30, row 30 loses 9, and row 62 onwards
is full width (display_input.md DI-14).

### 6.6 Services, apps and optional modules (D-031, D-032, D-033) [P]
MUNIX ships nothing a user didn't choose. It is built from three kinds of parts (a fourth, services loaded on demand:
§ 6.7):

| Part | What it is | Examples | How it is chosen |
|---|---|---|---|
| **Base** | The kernel, the drivers and the core services, each behind a versioned service interface | storage (block server, file systems), player engine, settings, power, input, display, USB, the folder browser's data | every image of a board |
| **Apps** | Unprivileged programs on the app ABI (§ 5). They reach services only through system calls and IPC, each behind a capability. | the UI (D-031), games, an e-book reader, a library view | bundled by a preset or installed from the card |
| **Core-B modules** | Codecs and DSP stages loaded into core B through the module ABI (§ 3) | WAV, FLAC, MP3, DSD; EQ, crossfeed, ReplayGain (D-032) | bundled by a preset or installed; the player runs only those present |

**Rules:**
* **No reaching inside.** An app uses a service only through its interface, never through its internals or symbols, so
  another UI app can do everything the bundled one does. A service interface is append-only, like the system calls
  (§ 5.3).
* **Cost per call (D-030).** An IPC round trip is about 30 us at 48 MHz (M2), a few microseconds at 200 MHz. A UI
  calls per action, not per frame:
  * frequently read state (the play position, the track, levels) comes from a read-only status page the service
    updates, polled without a call;
  * drawing goes straight into the frame buffer under the frame-buffer lease (§ 5.4 `display.fullscreen`;
    specified, built with app ABI 1.3: services.md § 3). Until then apps draw only through the window calls.
* **The toolkit is MIT (D-034).** The drawing toolkit, the general pages and the generated fonts and themes are part of
  the app SDK, so another UI app can reuse them under any licence. The player's screens are the player's own, not part of
  the SDK; their code is MIT too.
* **Optional means absent.** Without the EQ module there is no EQ code on core B and no EQ RAM. A UI shows the EQ
  only when the player reports the module.
* **Presets and a configurator (D-033).** Presets such as "AP30 player" bundle a set of apps and modules on the base.
  Later a tool lets a user choose by needs, and computes live from the component manifests and the build's memory
  report whether the result fits: flash, RAM, image size.

The interfaces themselves: **services.md** (app ABI 1.3, module ABI 1.5).

**Order of work:**
1. Service interfaces for the player (commands, the DSP chain, a status page), settings, browser data, power and USB,
   with app capabilities.
2. The EQ out of the core-B executive into a DSP module, with a DSP-stage slot in the module ABI.
3. The UI (ui/core and the player's screens and shell) built as the default UI app against those interfaces.
4. The "AP30 player" preset: the base, the UI app, the codec modules and the EQ module.
5. The configurator.

The integrated alpha image (gate A-2) is step 4. **Steps 1-3 built (munix, 2026-12-23 / 24: services.md), step 4
phase 1 built (2026-12-24, `products/ap30-player`) [emulator]:** the base with the UI app and the codec modules (four then, five since Opus) from the slot's
resource store (the modules read on demand into core B's code slots: the base's code 56 KB smaller), the EQ stage (the stored setting applied at boot and on change) and the power manager
(screen off by Power and timeout, pocket control, panel sleep and 50 MHz while off; the app draws nothing and its
flushes are held). **Phase 2 (same day):** USB storage mode, read-only, with the music playing on, and the vendor
reboot into loader mode (gate item 5) [emulator]. Still to come for A-2: the journaled settings store on the
internal flash (after M12b). Resume at boot is built (the folder found again by its path from the root, up to 8
levels; through resets now, power-offs with the flash store), card swaps at any time (the card identified
again inside its block server's task; the browser, the player and USB follow it), and cover art (phase 3: the UI app decodes the playing track's embedded JPEG itself from bytes the
browser server hands out, services.md § 6).

### 6.7 Services loaded on demand (D-041) [P]
Codecs, DSP stages and the UI are read from the slot's resource store (§ 8.1) already; the base's own services are
linked in. A service that is used rarely, Bluetooth first, is a fourth kind of part: it costs flash always, but RAM and
code space only while it is switched on.

| Part | Where | What it does |
|---|---|---|
| **Host** | in the base, small | takes the apps' requests, keeps the state they see (a status page), owns the hardware lines that must be right with the service gone (power, pins), decides when to load and to stop |
| **Service** | a container of type 3 in the resource store; the layout of an app (§ 5.2) | the protocol and its logic; an unprivileged task that reaches the system through system calls only, with its host at capability slot 0 |
| **Slot** | a named buffer of the product, with guard zones | RAM for one service at a time; two services that never run together may share one |

* **Direction of calls.** An app talks to the host only, never to the service. The service asks its host for work and
  hands results back, so it needs no endpoint of its own and no new system calls, and nothing waits for a service that
  hangs.
* **Start:** found in the store, read into the slot, checked against the store's CRC-32, laid out, started. Its
  container type keeps it apart from apps: a launcher refuses it, and a service is never read from a card.
* **Stop:** the service gets a stop bit and returns. If it does not within its limit, it is ended by force. The host then
  puts the hardware into its off state in every case.
* **Crash:** a fault ends the service, the host sees it and the slot is free again. Neither core has an MPU, so a wild
  write can still reach other memory; the guard zones find only the near ones (§ 4.6).
* **Interrupts** stay in the base: a driver there fills a buffer, the service fetches it.
* **Absent means absent.** An image without the container answers "not there", and a UI hides the entry.

### 6.8 A second system app for rare screens (D-042; so far only its font step is built)
**Decided, not built** and not tried on the device, except for moving the large fonts, which is built and has run in ap30emu.

The UI app has one arena (111,744 bytes usable), and with the library's screens about 5 KB of it are left. The arena
lies between the frame buffer and the base's code, so it can't grow today.

* **Change-over:** the UI app asks the base for the other app and ends. The base loads that one from the resource store
  into the same arena. When it ends, the UI app is started again with its kept state, as after a crash. One word of state
  goes each way (why it was opened, how it ended).
* **What it costs:** its own copy of the drawing code in the firmware slot, and the time to read it (to be measured).
* **What it gives:** the whole arena, and a crash there leaves the UI app alone. Music and the status bar's data live in
  the base, so they go on as far as the mode allows it.
* **Why no overlays:** parts loaded into a running app need relocation at run time, shared state, and a rule for every
  pointer into a part that may be gone.
* **Fonts out of the code region** (first step built 2026-12-27, services/appsrv/font): fonts and icons linked into the base take 56,446 bytes. First step: the four large
  sizes (26,401 bytes of bitmaps) went to the resource store, and a small set of 17 characters stays
  for the start and charging screens. The list sizes stay built in, so scrolling doesn't depend on the flash. Later
  steps only after the glyph cache was measured with them.
* **A store that can't be read:** the app then has no letters and must end with an error, so that the base's recovery
  screen, which has its own font, takes over.

**Interface (draft 2026-12-27, not built).** Modes: updater, computer (it has the
player's volume), USB DAC. All three are screens of ONE second app, `modes.mapp` in the resource store. Four calls are
added to the system service (svc_system.h), and nothing changes for an app that doesn't use them.

| Call | Who | What |
|---|---|---|
| `SYSI_OPEN` (mode, and what asked for it) | the UI app | Checks first: the mode can run now, the app is in the store, its header is good and it fits the arena. An error comes back at once and nothing has happened. OK: the UI app saves its state and returns from `app_main` within 1 s, else it is ended |
| `SYSI_LAUNCH` -> why, mode, how, reason | both, at the start | Why this start: first of a boot, after a crash of its own, opened as a mode, or back from one. A call instead of the start block's `arg`, so the loader stays as it is |
| `SYSI_READY` | the second app | Theme and settings are read and the first frame is drawn. Only now does the base hand over the volume or start the mode |
| `SYSI_MODE_END` | the second app | The user wants to leave. Refused (busy) while the updater writes |

`how` in the way back: left by the user, ended from outside (cable; `reason` says if the computer had written and not ejected), finished, failed (with
`reason`), crashed or stopped, could not start (with `reason`). The status page gets, appended: the mode, its phase
(opening, ready, runs, ending) and a progress value; a change comes as `APP_EV_SYSTEM`.

Rules for the base:
1. **Change-over:** the UI app's end after an accepted `SYSI_OPEN` is no crash: it doesn't count for the "3 ends in
   60 s" rule and shows no "UI RESTARTED". The last frame and the backlight stay until the new app's first frame.
2. **Kept state:** the 256 bytes belong to the UI app. The second app's save is refused, so it can't overwrite them.
3. **Keys:** the queue is emptied, and a key held during the change-over gives nothing until it was released.
4. **If the second app fails to start or crashes,** the UI app is started again with that reason. The second app is
   never restarted by itself. The mode is ended first: the volume back, the USB device closed.
5. **`SYSI_READY` has a limit** of 5 s, then rule 4.
6. **Way back:** the mode ends, the volume is mounted again (at most 3 s, the player's own limit for a slow card), then
   the UI app starts.
7. **Volume wheel, screen timeout, backlight and Power** stay the base's in every mode, as today; only the pictures
   are an app's.
8. **The updater writes in a base task.** The app shows its progress, so a crash of the app doesn't stop the writing.
   While it writes, `SYSI_MODE_END` and Power through the software are refused and a pulled cable changes nothing; it
   starts only with enough battery (level: open). The 8 s hold of Power is hardware and can't be refused. The slot that
   runs is never the one being written (§ 8.3), so the resource store stays readable and rule 4 holds all the time.
   **`SYSI_READY` starts no writing here:** the app asks for the list first and the user confirms.
9. **Checked once per boot for each app:** the SHA-256 at its first start, the CRC after that (as for the UI app, K5),
   so two entries instead of one.

**Updater, own calls** (a service of its own, granted only to `modes.mapp`): the list (running version; the version kept
for a return, if any; each update file with name, version, usable or why not); install entry n; return to the kept
version. Steps on its status page, each with a progress value: checking, writing, reading back, restarting for the trial,
trial, finishing, done; failed + reason. The trial's start opens this app by itself. Afterwards `SYSI_LAUNCH` tells the UI
app once: updated, or went back + reason.

**Computer mode:** music stops for that time: one state for the player's files instead of two. How a computer is offered at
plug-in, and which volume it gets, is still being designed. On the status page: waiting for a computer, connected, the
computer wrote in the last 2 s (a bit), ejected or not. Eject is what a computer reports with START STOP UNIT; one that only
goes silent counts as connected. "Safe to unplug" = ejected. `SYSI_MODE_END` is obeyed in any state; asking first is the app's
part. An eject doesn't end the mode: it stays, "safe to unplug", until the cable goes or the user leaves, and is "connected"
again if the computer loads the volume. Cable out after a write that was not followed by an eject: `how` = outside with a
reason of its own, so the UI app can say once that a copy may be incomplete. Until T25 has passed, the microSD is read-only
here.

**USB DAC mode:** the base ignores the wheel and leaves the stored volume alone (peripherals.md § 2.5: no way to tell the
Realtek chip). The base doesn't know whether sound arrives. Charging is off as in stock.

To measure: the time from `SYSI_OPEN` to the first frame. Over 0.3 s the UI app draws a waiting text before it ends.

**Built for apps from the card (2026-12-28, services.md § 12.1), and usable here:** rules 1 (not counted), 3 and 4, and the
answer to "how did it end". It has only run in the emulator. The change itself takes about 4 ms in ap30emu for a small app; the
UI app's own size decides the rest.

## 7. The audio engine (gapless)

### 7.1 Pipeline [P]
```
 core A                                   HIGHRAM1 (shared)                   core B
 ┌───────────────────────┐   writes  ┌────────────────────────┐  reads  ┌──────────────────────────────┐
 │ stream service (task, │──────────►│ INPUT RING 64 KiB      │────────►│ executive: module.decode()   │
 │ System-high band):    │           │ bytes + in-band stream │         │  → trim (delay / padding)    │
 │ extents, read-ahead,  │           │ boundary records       │         │  → int32 → preamp / RG       │
 │ next-file prefetch    │           └────────────────────────┘         │  → PEQ (biquads) → fades     │
 └──────────▲────────────┘                                              │  → dither / pack (24-in-32 or│
            │ blk async (PIO → DMAC1 req 12/13 later)                   │    16+16 HWT)                │
  SD-NAND / microSD                  ┌────────────────────────┐ writes  │                              │
                                     │ PCM RING 64 KiB        │◄────────┤ + segment queue entry per    │
 ┌───────────────────────┐   reads   │ (DMAC1 LLP ring, loops │         │   track / format change      │
 │ DMAC1 ch "audio",     │◄──────────│ on itself)             │         └──────────────────────────────┘
 │ request 2 → I2S1 TX   │           └────────────────────────┘
 │ period ISR (above     │
 │ BASEPRI): fill level, │──► I2S1 (master, 64 fs, 32-bit slots) ──► CS43198 (slave, own crystal) ──► amp ──► jacks
 │ underrun → zero-fill  │                ▲ clocks: ACODEC PLL → CRU ÷5 → CKR
 └───────────────────────┘                │
 audio engine task (RT band): queue, transitions, re-clock, DAC volume / mute (I2C), segment tracking
```
* **The output never stops between same-rate tracks.** The DMA runs a self-looping LLP ring (DMAC1 supports LLP with
  auto-reload [TRM 8.1]); the stock "one transfer per block, re-armed in the IRQ" pattern is gone (audio.md
  § Constraints, underrun hazard).
* **Underrun handling:** the period ISR compares the DMA read position (current source address) with core B's
  committed write index. If the next period is not committed, it zero-fills it and counts an underrun. No stale audio
  is ever replayed.
* **Position = what is heard:** play position = DMA read position mapped through the segment queue, not "frames
  decoded".
* **Fallback placement (R2; not needed, M3b passed 2026-12-22):** if DMAC1 cannot stream from HIGHRAM1 reliably, the PCM ring moves to PMU-SRAM (48 KiB)
  and core B writes it across the bridge (the Echo Mini prior art [EM audio.md]); the HIGHRAM1 PCM space then
  becomes a decode-ahead FIFO in front of it.

### 7.2 Track transition state machine [P]
In-band markers: the stream service appends the next file's bytes to the input ring after a **boundary record**
`{stream id, codec, start trim, end trim, total samples, rate, channels, bits}` taken from the library (metadata at
scan time, storage.md § Requirements 6). Core B appends a **segment entry** to the PCM segment queue whenever it
starts writing a new stream or format.

```
            queue(next) from player policy (≥ T_lead before the end of the current track)
 PLAYING(cur) ─────────────────────────────────────────────► NEXT_RESOLVED
     ▲                                     stream service opens next (O(1) from the play queue),
     │                                     builds its extent list, prefetches its head
     │                                                            │ cur bytes all queued
     │                                                            ▼
     │                                                     NEXT_STREAMING (boundary record + next bytes
     │                                                            │         follow cur in the input ring)
     │                       core B: cur EOS (end trim applied)   ▼
     │                                                     DECODER_SWITCH
     │                  same codec ─► reset_stream()              │ different codec ─► module in idle slot
     │                                                            │   (or wide-module reload, § 3.5)
     │                                                            ▼
     │                                                     DECODING_NEXT (start trim; PCM appended right
     │                                                            │        after cur's last sample)
     │       DMA read position crosses the segment boundary       ▼
     └───────────── same rate & format ◄─────────────────── BOUNDARY_REACHED ──── rate / format differs ──► RECLOCK
                    (gapless; UI told "now playing")                                                    (§ 7.3)
```
* **T_lead** = time to resolve, open and prefetch the next track + margin: proposal **5 s** before the end of the
  current track's *bytes* (not its playback), which is far more than needed (open + tags ≈ 5-80 ms in stock
  [audio.md § Track boundary]).
* **No fades at natural boundaries**; fades only for user pause, stop, seek and skip (audio.md § Gapless req. 2).
* **Skip / seek / stop:** command `FLUSH(stream)`: core B drops the queued input and PCM after the current play
  position (DAC soft-mute first, so the cut is click-free), the stream service repositions, decoding resumes.
* **Gapless scope v1:** same rate and output format, any codec pair whose switch fits the PCM ring (§ 3.5). The Echo
  Mini FOSS firmware proved this same-format path sample-exact on this SoC [EM audio.md § Echo Mini differences].
* **Taking back what is queued** (`COREB_R_UNQUEUE`, protocol 3.2, 2026-12-30, for Repeat changed in a song's last seconds, M-107):
  the newest queued stream leaves the queue as long as core B hasn't begun it. Core B has read none of its bytes then, as the
  current stream ends where that one starts, so core A sets the input position back and queues the right song there, gapless.
  Begun already (its first sound is at most one PCM ring away): the song heard plays out and the player jumps; 76 ms of silence in
  ap30emu. No answer within 1 s is neither yes nor no: flush and open the song heard anew at its place. Only in ap30emu so far.

### 7.3 Sample-rate change [P]
Cannot be gapless (one I2S clock). Sequence (audio.md § Gapless req. 6, made concrete):
1. Core B stops writing at the boundary; the DMA plays up to it, then the period ISR zero-fills.
2. DAC soft-mute (CS43198 soft ramp), wait for the ramp.
3. Stop I2S TX; reprogram the ACODEC PLL **only if the family changes** (VCO kept in ~184-369 MHz [EM audio.md]; lock
   wait ≥ 200 µs [TRM 9.3.1]); CRU divider; `CKR`.
4. DAC: power the ASP down, set `ASP_SPRATE`, power it up (the data sheet wants the rate set before the port is
   enabled [DS audio.md]).
5. Restart I2S with a few ms of zeros, unmute.
Target < 30 ms, click-free; T5 step 8 measures it. Option for later: an optional **resampler** on core B (e.g. to
keep 44.1 ↔ 48 kHz changes gapless at the cost of bit-perfection), off by default.

### 7.4 DSP and volume placement [P]
* **DSP on core B**, after decode and before the PCM ring: trim → convert to int32 → preamp / ReplayGain → **PEQ**
  (cascaded biquads, Q-format coefficients, 64-bit accumulation with `SMLAL` [ARM]) → fades → dither / pack. Core B
  has the clock headroom (stock caps: core B 450 MHz vs core A 200 MHz [platform.md]), and stock had to switch EQ off
  at 192 kHz / 24-bit for lack of core-A budget [audio.md].
* Cost estimate: ~25-30 cycles per biquad per channel per sample [est] → 10 bands stereo ≈ 26 M cycles/s at 44.1 kHz,
  ≈ 115 M cycles/s at 192 kHz. That fits next to a FLAC decode at 300-450 MHz; T6 confirms (PL-5).
* **Implemented (munix M12a, 2026-12-20; emulator-checked, device run pending):** preamp + up to 10 biquads per
  channel on core B (Q3.28, 64-bit accumulation, saturation; off = bit-perfect), coefficients computed on core A in
  fixed point from the Audio EQ Cookbook (W3C Note) and sent with `COREB_R_EQ` (executive protocol 2.2) at every
  rate change. **Since 2026-12-24 a DSP stage** (D-032, services.md § 10): its own core-B module (`PEQB`) and core-A
  half (`services/eq`), sent with `COREB_R_DSP` (protocol 3.0); bit-identical output, 22 % of core B instead of 25 %
  for five bands at 44.1 kHz [emulator]. **Measured cost [emulator]: ~48 cycles per biquad, channel and sample** (five long multiply-
  accumulates of 4-7 cycles each on the M3), so 10 bands at 44.1 kHz take 42 % of core B at 100 MHz, not ~13 %; with
  a 320 kbit/s MP3 (56-66 %) the ring ran dry. The player therefore budgets 25 % of core B for the EQ (5 bands at
  44.1 / 48 kHz, 2 at 96 kHz, 1 at 192 kHz; the smallest gains are left out); the budget waits on T10's device
  timings and a project decision (munix docs/m12a.md, "Open"). The recorded tone in the emulator matched the computed
  responses to 0.001-0.035 dB. **MP3 speed work (2026-12-20) [emulator]:** the hardest 320 kbit/s file went from 77 %
  to 37 % of core B (synthesis window with register sums and shared loads, word-wide bit reader, single-rounding
  IMDCT rotations, per-band requantisation); a trial build with all ten bands and that file ran at 87 % without an
  underrun.
* **Volume in the DAC** (CS43198 `PCM_VOLUME`, 0.5 dB steps [audio.md § CS43198]): the digital path stays
  bit-perfect at 0 dB EQ. The DSP preamp only provides headroom when EQ boosts. A volume limiter (R-IN-10) applies
  where wheel steps become volume.
* **Pause / resume:** DAC soft-ramp mute, then (after a delay) stop feeding; resume reverses. The pipeline state stays
  intact, so resume is instant.
* **Filters and gain** (5 CS43198 filters, OUT_FS gain): DAC driver settings; gain changes only with the headphone
  stage powered down, as the data sheet requires (audio.md § CS43198).

### 7.5 DSD [P]
| Mode | How | Limits | Proposal |
|---|---|---|---|
| **PCM conversion** on core B | DSD → PCM low-pass + decimation | CPU; not bit-perfect | default; better than stock's fixed 44.1 kHz [AP30]: every DSD rate → **88.2 kHz** (96 kHz for the 48 kHz family), because 176.4 kHz runs 0.68 % fast on the AP30 [measured, audio.md]. **Built 2026-12-22** (munix `coreb/modules/dsd`, design review A5): DSF + DSDIFF (raw DSD, not DST), own Kaiser-window filters, 110 dB, flat to 20 kHz within 0.0001 dB, nothing aliased into 0-20 kHz (20-44.1 kHz left ultrasonic, as native DSD playback behind a ~50 kHz filter); a byte-table FIR decimating by 16 (one lookup per 8 taps, no multiplies), then one half-band (DSD64) or two (DSD128). Cost [EMU]: DSD64 80 % of core B at 100 MHz, 70 % at 200; DSD128 does not keep up (memory-bound in the emulator's model); DSD256 refused. The EQ is off while DSD is decoded (as stock). Device figures: M12a A5 |
| **DoP** (DSD over PCM) | 24-bit frames with DoP markers at 176.4 kHz for DSD64; the CS43198 detects DoP [DS audio.md] | SoC I2S max 192 kHz → **DSD64 only**; needs an exact 176.4 kHz clock (EM measured −0.28 % with the stock setting [EM audio.md]) | optional `dsd-dop` component after T5 verifies 176.4 kHz |
| Native DSD | CS43198 has DSD input modes, but the SoC has no DSD interface [audio.md § Rates and formats] | needs hardware the SoC lacks | out of scope |

### 7.6 USB DAC mode [P]
Two components, chosen per product:
* **`usbdac-ext-realtek` (AP30 only):** keeps the stock hand-over (GPIO switch order as in peripherals.md § 2.5).
  The RKNanoD shows the UI and does nothing in the audio path. Its known limits stay (no wheel volume, no charging,
  24/48) [peripherals.md § 2].
* **`usb-uac` (own USB audio class on the RKNanoD OTG):** USB isochronous OUT → a ring → the same PCM ring / I2S /
  CS43198 path; asynchronous feedback IN; DAC volume follows the host and the wheel. The OTG has only 3 device
  endpoints besides EP0, so UAC (iso OUT + feedback IN) + HID (or a vendor endpoint) uses all of them; CPU FIFO copies
  only (OTG DMA unproven) [peripherals.md § 2 Constraints]. This would address three complaints (wheel dead, no
  charging, 24/48) and the desire for higher DAC rates, within I2S ≤ 192 kHz. The Echo Mini uses its RKNanoD for USB
  audio already [AP30/EM peripherals.md]. Risk: high-speed isochronous timing on a core that also runs the UI.
  Planned after the player works.

### 7.7 Codec modules (licence-relevant, D-003) [P]
Candidates per format (audio.md § FOSS decoder options): FLAC (**our own decoder, D-014**; was dr_flac / libFLAC), WAV /
AIFF (own parser or dr_wav), MP3 (**our own decoder, D-015**; was minimp3 / dr_mp3 / libmad), Vorbis (Tremor BSD-3), Opus (**our own decoder, D-036**, from RFC 6716's prose; not libopus),
ALAC (Apple, Apache-2.0), APE (FFmpeg LGPL-2.1+ or Monkey's Audio SDK [?]), AAC (**our own decoder, D-021**, AAC-LC first;
was D-013: libxaac as an interim module, faad2 as fallback), WavPack (BSD-3), DSD (own conversion or dsd2pcm). Each is a separate module with its own
licence id. That is the licence boundary (§ 8.4).

---

## 8. Boot, update, rollback, licence boundaries

### 8.1 Our image [P]
* **RKnanoFW container**, built by our packer (extending our existing RKnanoFW packing tool): header + **stage3 with three records**
  (record 0 = kernel: code at 0x03050000, data at 0x03004000 starting with the vector table; records 1-2 zero-sized
  unless needed) + **resource store** + header copy at `size` + RKCRC32 (optional for the loader, cheap to keep)
  [platform.md § RKnanoFW image; test_images.md § Common design].
* **Resource store** (after stage3, inside the slot): a read-only table of contents + blobs: fonts (our own: e.g.
  GNU Unifont / WenQuanYi Bitmap Song with a 2-4 bpp anti-aliased variant for Latin, display_input.md R-DSP-2), images,
  strings, the core-B executive image, codec modules, system apps. The kernel reads it from the **booted slot**
  (`PMU_SYS_REG3` low half: 0x18DF = FW1, 0x18CF = FW2 [platform.md § Boot handoff]). Stock always reads FW1, which
  breaks its own FW2 fallback [storage.md § Brick rules 3].
* **Built (munix, 2026-12-24) [emulator]:** `tools/mkimage.py --res NAME=FILE` (an image lists them as `[[resource]]`:
  a built app or module). The store follows stage3 at a sector boundary, before the header copy:
  * a 32-byte head (magic `MRES`, version 1, count, size);
  * 32-byte entries (name[16], offset, size, CRC-32), so no entry straddles a sector;
  * the blobs, each on a sector boundary, so a blob is read straight into its destination.

  The header names the store in its `unk` group's entry 1 (entry 0 stays (0, 0) as in stock images); the loader is
  not known to read that group. The reader (`services/res`) checks no blob's bytes: the consumer does (an app's
  SHA-256, a module's CRC-32). First user: T23's UI app (26 KB). Reading it from the internal flash costs 0.6 ms
  [emulator]; the base's code is 25 KB smaller. Device check pending: that the loader boots an image with the second
  `unk` entry, in T23.
* No stock artwork, fonts or strings in our image.

### 8.2 Coexisting with recovery [P]
* Never write physical sectors 0x0000-0x1FFF: a hard guard in the `blk` layer, not a convention [storage.md
  § Brick rules 1].
* Firmware-slot writes only through the updater, with an explicit "update" capability (the stock code uses a
  software key around its writes [AP30 storage.md]).
* D-pad Right is never an action at boot; holding it with USB plugged in always reaches the loader [display_input.md
  § Constraints].
* Keep the **Rockchip vendor SCSI commands** in our USB mass-storage mode (reboot to loader / MaskROM, info) so
  existing host tools and the stock tooling keep working [peripherals.md § 2.3].
* A **"reboot to loader"** menu entry (`PMU_SYS_REG3` = 0xFFFF18AF, then `SYSRESETREQ`). The stock path is known but
  untested on the device; it stays behind a developer option until tested.

### 8.3 FW1 / FW2 policy, install, update, rollback [P]
Loader facts: it boots FW1 if FW1's header passes the check, else FW2; FW2 then stays preferred across soft resets
(marker 0x18CF); a runtime crash never triggers the fallback [platform.md § Boot chain].

**The update below is a design:** it is not built, and nothing of it has been tried on the device.

| Event | What happens |
|---|---|
| **First install** (from stock) | the user copies our image as `HIFIYFnn.IMG` (or `ECHOMINI.IMG`) to the internal volume. The stock updater writes FW2, then copies it over FW1, so both slots hold ours [AP30 test_images.md § Loading method]. Advanced users / developers: a Rockusb write (`wl`) to FW1 only, keeping the official image in FW2 |
| **Update** (our updater; order changed 2026-12-27, below) | (1) write the new version into **FW2** (invalidate its header, body, read back, header copy, header **last**); FW1, which runs, isn't touched; (2) trial: marker 0x18CF and a soft reset, so the loader starts FW2; (3) when the trial is good, the new version, now running from FW2, writes itself over FW1 in the same way; (4) restart from FW1 |
| Power loss in (1) | FW1 starts as if nothing had happened; FW2 is invalid until the next try |
| Power loss in (2), or the user holds Power 8 s | the marker is lost with the power -> FW1 = the old version |
| Power loss in (3) | FW1's header is invalid -> the loader starts FW2 = the new version, already found good; it repeats (3) |
| **Trial fails** | the new version's early boot code counts its starts (persistent record); at the fourth, or on a found fault, it writes marker 0 and resets -> FW1 = the old version, which says so. **An image that dies before that code** restarts from FW2 again and again or hangs: 8 s of Power clears the marker -> the old version, without a computer |
| **Return to the version before** | step (3) overwrites it, so a copy is kept before that in the free part of FW2's slot (ours are a few MiB, the slot has 30), with its magic broken so that no search takes it for a firmware. A stock image (28 MiB) doesn't fit there: back to stock needs its file |
| **Rollback to stock** | our updater always accepts the official `HIFIYF*.IMG` files and writes them exactly like the stock updater: the escape hatch for backers. It must never break |
| Total failure (both slots bad, or an early crash before rollback) | loader mode (D-pad Right + Power with USB) + a Rockusb write (`wl`) of any image ([recovery guides](https://ap30.ensui.dev/guides/)). A small host tool / guide for end users is part of the release (a project goal: helping Kickstarter backers) |

**Why this order** (2026-12-27): the earlier one (FW1 copied to FW2, then FW1 overwritten while it
runs) took the resource store away under the running system, and a new image that dies early needed a computer. Now the
slot that runs is never written, the old version stays complete until the new one has shown itself good, and early
failures have a way back by hand.

Conditions, all from the loader's code [AP30, [boot loader](https://ap30.ensui.dev/firmware/boot_loader)], **none tried on the device yet**:
* The loader looks for FW2 from the end of FW1 on, in 16 steps of 1 MiB. With a valid FW1 whose `header.size` is below
  0xDFC000 it doesn't reach FW2: marker 0x18CF would then lead back to FW1. So **our images state at least that size**;
  the header copy goes there, the space between is not written. FW2's place is found the same way with FW1 valid.
* Marker 0x18CF written by the firmware, not by the loader, has the same effect (the loader only compares it).
* The marker is gone after an 8 s hold [AP30: the hold clears `PMU_SYS_REG3`].
* An installed version with a small `header.size` can't start its own trial; the first padded one comes from the
  computer or the stock updater.

"Good" = the UI app is up, storage and DAC answer, no reset for a short time (about 20 s), all while the update screen
still shows; the user sees one process with one restart in the middle and one at the end.

### 8.4 Licence boundaries (D-003 decided: GPL-2.0-only + module exception for our own code) [P]
| Unit | Boundary | Why it matters |
|---|---|---|
| Kernel core + SoC HAL + drivers + BSPs | one binary (section 0) | GPL-2.0-only (D-003): source of the whole kernel image must be published, changes included; third-party code only under GPL-2.0-compatible permissive licences (no Apache-2.0, GPLv3 or LGPLv3; no third-party GPL, which would not carry our exception) |
| System services | same binary (or system apps) | GPL-2.0-only (system apps: any licence through the exception) |
| **SDK** (`libsys`, headers, linker script, `mkapp`) | linked into apps | MIT (D-003a): apps of any licence, notice only; public headers must not pull in GPL kernel files (the exception's boundary) |
| **Apps** | separate files, SVC ABI | any licence, by the module exception (the project's goal) |
| **Core-B executive** | separate image in the resource store | GPL-2.0-only; it defines the module ABI (part of the module interface) |
| **Codec modules** | separate files, module ABI, one per decoder | our own decoders (FLAC D-014, MP3 D-015, AAC D-021, Opus D-036) are GPL-2.0-only; a third-party one keeps its upstream licence (Apache-2.0 ALAC, BSD Vorbis, LGPL FFmpeg parts). A GPL module ships with its source; an Apache-2.0 module (ALAC) is fine because the module exception covers modules under any licence; the generator refuses a module that mixes GPL-2.0-only with Apache-2.0 / GPLv3 / LGPLv3 (per-unit check) |
| Fonts, images, strings | resource store | font licences with embedding exceptions |
The component manifests carry SPDX ids, so the generator can print a per-image licence report and refuse
combinations a product forbids (§ 6.1).

---

## 9. User pains and desires → architecture
Counts from the project's feedback collection of reviews and forum posts (distinct author + thread, 2026-11-23). "HW" = hardware-limited; the architecture can't
fix it.

| Pain / desire (count) | Verdict | Architecture feature |
|---|---|---|
| BT limited to SBC (17); better BT codecs (1) | **HW** | codecs belong to the JieLi firmware [peripherals.md § 3]. We can only offer a separate BT volume curve and a clean BT link driver |
| Output power limited (16); more power (3) | **HW** | CS43198 2 Vrms max + RT6863. We can fix the gain codes (stock "low" writes a reserved code [audio.md § Gain], AU-A12) |
| No BT sink mode (14, desire 4) | **HW** (most likely) | needs JieLi firmware support and an audio return path, neither known (AU-A7, BT-2) |
| microSD / library limited to 256 GB (13); larger cards (2) | software | FS: SDXC up to 2 TiB, exFAT read [storage.md]; **library DB without the stock 7,168-track cap**: paged index on the volume, path-keyed records (§ storage service) |
| No parametric EQ (7, desire 1) | software | core-B PEQ (§ 7.4) |
| Controls with the screen off (7, desire 2) | software | input service: screen-off policy with an allowed action set (R-IN-3) |
| Firmware bugs (7), software immature (6) | software | open source, fault containment (§ 3.2, § 5.5), host tests + fuzzed decoders, bug log |
| No touch (7), no Wi-Fi / streaming (7), plastic build (6), ports (3, desire 2) | **HW** | — |
| E-book on a small screen (5), TXT only (2); EPUB / PDF (1) | apps | app runtime + anti-aliased fonts; e-book as a third-party or system app |
| **No gapless (5, desire 1)** | software | § 7 |
| Cover art slow / failing (5); browse by covers (1) | software | thumbnails generated at scan time and stored in the library; async decode in the UI service with scratch in a loader area (§ 4.1). **Built 2026-12-22 (munix services/image, T16):** a streaming JPEG decoder (sequential; DCT-domain scaling to the box, so a 1400 px cover needs a 3 KiB work buffer and no full-size buffer) and the cover's byte range from the tag readers (APIC, FLAC PICTURE); [EMU] 80-490 ms per cover at 200 MHz; progressive JPEG and thumbnails in the library still to do |
| Slow library scan (5), rescans unprompted (2) | software | incremental background scan (system app at low priority, library usable meanwhile); journaled settings store, so an unclean shutdown doesn't force a rebuild (stock rebuilds on any unclean stop [storage.md § Media library]) |
| Menu / UI polish (5), slow UI (4); faster UI (2) | software | full frame buffer + asynchronous DMA flush (stock flushes synchronously and sleeps in WFI [display_input.md]), dirty rectangles, clock requests per activity |
| Games on the small screen (4), games unresponsive (2); more games (1) | partly HW | key remap, fullscreen lease, native app tier, SDK |
| Screen in sunlight (4) | partly HW | backlight up to ~100 % on-time (R-DSP-1) |
| Sorted by file name (4) | software | library stores and sorts by tags with a file-name fallback |
| No dark theme (4, desire 1) | software | theme resources in the resource store |
| Buttons stiff / small (3 + 1) | partly HW | act on press, configurable debounce / long-press / repeat (R-IN-7) |
| Low resolution, soft text (3) | partly HW | 2-4 bpp anti-aliased fonts (R-DSP-2) |
| Tiny internal storage (3) | partly HW | option: a smaller config partition (stock reserves 200 MiB [storage.md]) to grow the user volume; costs a reformat, so a later, explicit opt-in |
| No USB audio output to an external DAC (3) | unknown HW | USB host (D-002) needs VBUS output on the board (open); UAC host is then software |
| USB DAC: battery drain (2), wheel dead (2, desire 1), prompt times out (2, desire 2), higher rates (1) | software (with `usb-uac`) | § 7.6; the USB mode prompt waits for the user |
| No search (2) | software | prefix index in the library |
| Volume limiter (1), accidental wheel turns (1), wheel scroll (1 + 1), wake from any key (1) | software | input service (R-IN-4, -5, -8, -10) |
| Auto-off max too short (1, desire 1) | software | power service setting |
| Phone remote app (1) | unknown HW | depends on JieLi data channels (BT-3) |
| favourites lost after a card swap | software | favourites keyed by volume id + path (hash), loaded per volume (storage.md `cfgstore`). **The swap itself, built 2026-12-22** (munix services/player, design review S3): playback held at its place when the card goes, no file marked bad; when it is back, remount, rescan and the same file resumes at the same frame [EMU] |
| play/pause on a reachable key | software | per-context key remap table (R-IN-1, R-IN-2) |

---

## 10. Risks and unknowns
Each risk is tied to the test image (test_images.md) or measurement that retires it.

| # | Risk / unknown | Impact on this design | Retired by |
|---|---|---|---|
| **R1** | **No MPU on core A and/or core B** (**core A: confirmed, no MPU**, T0 2026-11-25) | app isolation shrinks to § 4.6 (checked ABI, recovery, VM tier for untrusted code); codec sandbox on core B impossible | **T0** (PL-1, core A: done), **T1** (DC-3, core B) |
| **R2** | **DMAC1 cannot stream from HIGHRAM1** (continuous, glitch-free) | PCM ring moves to PMU-SRAM (48 KiB, shorter cover at high rates); core B writes across the bridge | **T1** step 6 (DC-5), **T5** (AU-A13 HIGHRAM1 ring variant) |
| **R3** | **Interrupt routing: TIMER / DMAC2 / mailbox lines don't reach core B as assumed**; NVIC line count | core-B time base (polling ch1 instead of IRQs), which core owns which accelerator IRQ | **T1** step 5 (PL-4 / DC-4) |
| **R4** | **Storage latency / throughput** lower than assumed (10-15 MB/s, ~0.5 ms first block) | ring sizes, module-switch time, DSD256 support, scan speed | **T4** (ST-3 / AU-A9); stock recording N3 (DC-7 / AU-A8) for the gap baseline |
| **R5** | **RAM and code budget**: 224 KiB code for core A; the frame buffer vs the app arena; decoders larger than a ~52 KiB code slot | system apps from the resource store; band frame buffer; drop or "wide" modules | measured continuously by the generator's memory report; **T2** frame time (DI-4) decides full vs band (DI-15) |
| R6 | ACODEC PLL rates: 176.4 kHz −0.28 %, 11.025 / 22.05 / 64 / 128 kHz failing [EM] | rate table; DoP DSD64 feasibility; optional resampling | **T5** steps 5-6 (AU-A10, AU-A11) |
| R7 | DAC clocking: `MCLK_INT` setting vs the 24.576 MHz crystal; unrelated clock domains (slips?) | bit-perfect claim, long-run stability | **T5** steps 10-11 (AU-A2, AU-A4) |
| R8 | Audio GPIO roles unknown (mute, amp, power, source); DAC reset line | BSP power sequence, pops | **T5** step 9 (AU-A1) + board probe (US-2) |
| R9 | Cross-core atomics absent (expected) / mailbox semantics | design already assumes SPSC only; driver write order | **T1** steps 1, 4 (DC-1, DC-2) |
| R10 | HIGHRAM retention when gated / after PD_HIGH off; power-up time | module residency policy during pause | **T1** step 8 (DC-6) |
| R11 | Reset semantics (WDT, SYSRESETREQ, global soft reset): what PMU registers / PMU-SRAM keep | crash records, boot counter, update rollback (§ 8.3) | **T0** key actions (PL-3, MM-3, MM-5, MM-6) |
| R12 | Loader accepts our 3-record stage3, our vector table; TIMER one-shot mode | boot at all; tickless timer | **T0** |
| R13 | Display frame time, VOP timing, TE availability | game frame rate, tear-free flushes | **T2** (DI-4, DI-5), board probe (DI-3) |
| R14 | Safe clock limits with SRAM response bits; core-A writes into HIGHRAM at high core-B clock | PEQ at 192 kHz + decode headroom | **T6** (PL-5, DC-8) |
| R15 | Debug console: is the `TX` pad UART1A TX? (it is also the BT module's RX) | development speed for everything | non-image check **N1** (SE-1) |
| R16 | USB host on the AP30 board (VBUS out, ID, switch routing) | USB-storage app loading (D-002), USB audio out | board probe (US-1) + a later USB image (T8) |
| R17 | Third-party code linked into the GPL-2.0-only kernel image must be permissive and GPL-2.0-compatible; Apache-2.0 / GPLv3 code only in separately built modules | which code ships in which image; the module exception is a draft until reviewed | generator licence matrix + per-unit check, after a comparison of licence options |
| R18 | Own-kernel effort larger than expected | schedule | M2 review point (**passed 2026-11-25, D-004 confirmed**); Zephyr fallback (§ 2.2) no longer planned |

---

## 11. Phased roadmap [P]
Each milestone is small, ends with something visible on the device, and keeps the recovery path untouched (loading
by a Rockusb `wl` write into FW1, official image in FW2, test_images.md § 4).

| M | Name | Contents | Verified on the device by |
|---|---|---|---|
| **M0** | Tooling | repo skeleton for the kernel (separate repo), component manifests + generator, packer with pre-flight checks, host unit-test harness | the T0 image built by the new build system boots (next row) |
| **M1** | **T0 blink** | startup, vector table, TIMER ch1 clock, UART1A / blink report, fault handler → PMU-SRAM record, power-off on a 2 s Power hold | T0 pass criteria: values reported, key-triggered resets reported on the next boot, MPU verdict on core A |
| **M2** | Kernel core (**done 2026-11-25**: passed on the device; IPC round trip 30 µs, notification round trip 16.5 µs, timer lateness ≤ 21 µs at 48 MHz; watchdog chain works; munix [docs/m2.md](https://github.com/ensui-dev/munix/blob/main/docs/m2.md)) | scheduler (bands, `BASEPRI` critical sections), endpoints, notifications, tickless timers on TIMER ch0/ch1, idle + watchdog check-in | on-device self-test: two tasks ping-pong over IPC; context-switch and IPC round-trip times measured with the TIMER and printed; WDT fires when a task stops checking in. **Review point** for the own-kernel decision (R18) |
| **M3** | **T1 core B** | coreb-ctl (power, load, start, kill), mailbox doorbell, SPSC rings, executive skeleton with heartbeat and fault record | core B echoes ring records; a deliberate core-B fault is detected, core B is restarted, core A keeps running; T1 answers (DC-1..DC-6, MPU on core B) recorded. **Done 2026-11-25** (munix `soc/rknanod/coreb/`, `coreb/`, test image `tests/images/m3`, [docs/m3.md](https://github.com/ensui-dev/munix/blob/main/docs/m3.md); passed on the device, munix [tests/results/2026-11-25-m3-ap30.toml](https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml): echo round trip 42 µs, core-B fault detected and restarted in 295 µs); the M3 image covers DC-1, DC-2, DC-3, DC-6, the rest of T1 (DC-4, DC-5, PL-7, DC-10) follows as a later image |
| **M4** | **T2 display** | VOP driver, AP30 panel driver (init table as data), backlight, frame buffer, text console | text and colour bars correct; frame time measured (DI-4); full-vs-band decision taken. **Done 2026-11-25** (munix `soc/rknanod/vop/`, `soc/rknanod/pwm/`, `soc/rknanod/dmac/`, `soc/rknanod/clk/`, `boards/ap30/panel/`, `ui/console/`, test images `tests/images/m4` and `m4d`, [docs/m4.md](https://github.com/ensui-dev/munix/blob/main/docs/m4.md), [docs/m4d.md](https://github.com/ensui-dev/munix/blob/main/docs/m4d.md); passed on the device, munix [tests/results/2026-11-25-m4-ap30.toml](https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m4-ap30.toml) and [-m4d-ap30.toml](https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m4d-ap30.toml): full-frame DMA flush 5.4 ms at 200 MHz, stock bus timing has margin; full frame buffer confirmed, D-006). Next, high priority: native-orientation writes (display_input.md open question 17) |
| **M5** | **T3 input + power** | ADC, ladder, wheel edges, power key, input service with an event queue, battery, VBUS | live input monitor; wheel loses no steps on a fast spin; power-off and charge screen work. **Passed 2026-11-29 (M5 R1/R2, M5b R1)** |
| **M6** | **T4 storage (read-only)** | sdmmc driver (PIO, then DMA), partition map with the write guard, FAT32 + exFAT read, extent cache | file list of the microSD and the user volume on screen; throughput table (ST-3). **Passed 2026-11-30 (M6a R1, M6b R1)**: map + write guard, FAT32 / exFAT listings, file CRC = PC, DMA 19.8 / 18.9 MB/s (munix [docs/m6a.md](https://github.com/ensui-dev/munix/blob/main/docs/m6a.md), [docs/m6b.md](https://github.com/ensui-dev/munix/blob/main/docs/m6b.md)); the extent list per file (`fs_extents`) is in, a cache over it comes with the stream service (M8) |
| **M7** | **T5 audio out** | ACODEC PLL, I2S1, DMAC1 LLP ring, CS43198 driver, audio-engine skeleton | sines at 44.1 / 48 / 96 / 192 kHz, 10-minute click-free ring run, re-clock time measured. **In progress 2026-11-30:** M7a (DAC over I2C, power lines) and M7b R1 (sound at six rates, rates exact except 176.4 k +0.68 %, re-clock 137-146 ms, line roles) passed. **M7c R1 (2026-12-06):** 10-minute ring run at 48 kHz clean (no underrun, ring stop or DAC ASP bit) and the power-down / power-up passed twice (PDN_DONE, DAC NAK after GPIO2_2 = 0, plays again); the DMA-position rate reading spreads to +-120 ppm in M7c's busier loop (method, not clock). The ACODEC mic probe was inconclusive (audio.md § Internal ACODEC). M7 audio out is done; the 30-minute AU-A4 run stays open |
| **M8** | First playback (**built 2026-12-19, device runs pending:** M8a WAV on core A; M8b the two-core engine with a WAV module, our own FLAC decoder (D-014), bit-exact on the host against the reference encoder, and our own MP3 decoder (D-015), within the full-accuracy limits on the host, emulator-checked with core B at 100 MHz) | stream service → input ring; core-B executive with WAV, FLAC and MP3 modules; play a folder | WAV / FLAC / MP3 from microSD play continuously; skip / pause / seek work; a corrupted file only skips |
| **M9** | **Gapless** (**built 2026-12-19, device run pending:** the M8b image is the test image; iTunSMPB added; every codec module fuzzed (libFuzzer + ASan / UBSan) and built with `-fwrapv`; munix docs/m9.md) | boundary records, segment queue, `reset_stream`, T_lead prefetch, re-clock path; MP3 module with LAME / iTunSMPB trim | a split continuous sine (WAV, FLAC, MP3) recorded across track boundaries: sample-exact (no gap, no click) for same-rate tracks; rate changes < 30 ms and click-free (the DAC's PDN_DONE and 12 ms power-up set the floor: audio.md § Gapless 6; M8b measures the phases) |
| **M10** | App runtime v0 (**M10a built 2026-12-19, passed on the device 2026-12-21:** user tasks, SVC entry, app ABI 1.0 with 8 syscalls, capability table, fault / stack / hang containment. **M10b built 2026-12-20, passed on the device 2026-12-21:** `.mapp` container + `mkapp`, in-place loader with SHA-256 from the microSD, app ABI 1.1, display and input services, kill chord, hello / crash test / Snake, all while the player service (the M8b engine as a task) plays; the success criterion met in the emulator: the recorded tone unbroken through ten crash tests, app loads, chord kills and a game) | container + `mkapp`, loader / relocator, SVC ABI 1.0, `libsys`, capability table, fullscreen lease, kill chord | a "hello" app and a small game run from microSD; a crash-test app (null write, infinite loop, stack overflow) is stopped while the music keeps playing |
| **M11** | Protection (**built 2026-12-20, both passed on the device 2026-12-21:** M11a the § 4.6 fallback: guard zones, task seals, integrity monitor, controlled reboot with the music resumed; M11b the VM tier: our own WebAssembly interpreter (integer subset, run-time checks; D-016, approved 2026-12-23), hostile modules trapped while the music plays) | MPU domains (if R1 is retired positively), or the § 4.6 fallback + a VM-tier proof of concept | the crash-test app can't corrupt kernel data (MPU), or corruption is detected and recovered (fallback) |
| **M12** | Player product (**M12a built 2026-12-20, device run pending:** the PEQ on core B with a time budget, tag readers in the player's scan; **M12b built 2026-12-23, device run pending:** the settings store (a ring of checksummed slots in MUNIX's own area, the last 1 MiB of part 1) and the first write path (D-017 stage 1, through the write guard; storage.md § Writes and the settings store); the library index and FAT32 writes come with the beta) | library (incremental scan as a system app, tag-based sorting, favourites by path), player UI, settings store (journaled), FAT32 writes, PEQ on core B, screen-off policy, key remap | daily use for a week without a reboot; an unclean power cut doesn't force a library rebuild; favourites survive a card swap (F-001) |
| **M13** | Update + USB (**M13a built 2026-12-20; device runs 2026-12-21 and 2026-12-22: USB storage passed, the loader reboot did not (fixed since); R3 pending:** our own USB OTG device driver from peripherals.md § 2.7 and read-only mass storage, the internal user volume and the microSD as two LUNs, every write refused with DATA PROTECT, the loader-reboot vendor command; emulator: enumeration and the mass-storage probe of the built-in PC, 150 random reads equal to the images over USB/IP, every Bulk-Only error case; writes and the updater wait for the storage-write decision) | USB mass storage with the vendor reboot commands, our updater (FW2 = previous good, header-last writes, trial boot, rollback), stock-image escape hatch | update, interrupted update (power cut), failed trial → rollback, and a return to the official firmware, all on the device |
| **M14** | Echo Mini BSP | `panel-st7789`, `cs43131` dual mono, keymap, `usb-uac` | the same product manifest with the Echo Mini BSP boots and plays gapless (once an Echo Mini is available) |
| later | | `usb-uac` on the AP30, DoP DSD64, game sound mixing, USB host + app loading from USB storage (D-002), low-power suspend (T7), BT link driver | each with its own test image |

### 11.1 Release stages (added 2026-12-22)
The milestones above are engineering steps. Releases are counted separately. The status of each gate, and the decisions
it waits for, are tracked in munix `docs/releases.md`.

Two things are versioned on their own:
* **The kernel**: everything apps and codec modules are built against, and the drivers behind it. This means the app ABI
  (§ 5), the core-B module ABI (§ 3), the system call numbers, the `.mapp` and `.mmod` containers, the image format and
  the updater (§ 8.3).
* **The player**: the product that runs on the kernel (UI, library, settings).

The kernel can reach v1 before the player does.

| Stage | What it is | Gates (all on the device unless marked) |
|---|---|---|
| **Alpha** | A complete player (D-040, 2026-12-27; before that: no library index). For the developer and a few people who know the recovery path (D-019). | 1. Device runs passed: M8a, M8b, M12a, M13a, T14, T15, plus M3b R2 (the DMA priority fix). 2. One integrated image: player service, power manager, USB mass storage (read-only), EQ, cover art, battery monitor. 3. A minimal player UI: folder and file browser, now-playing screen, volume, play / pause / skip / seek. 4. A 2-hour mixed-use soak without a reboot or an underrun. 5. The vendor reboot reaches loader mode, so an alpha can always be left without the button combination. 6. The journaled settings store (D-017 stage 1). 7. A tagged release with published hashes and an install / recovery guide. 8. Added by D-040: storage writes (D-017), the library index and favourites that survive a card swap (F-001), the actions menu for a track, USB writes from the computer; our updater (FW2 = previous good, header-last writes, trial boot, rollback, D-010) and the return to the official firmware; our own AAC decoder (D-021); Bluetooth and the USB DAC hand-over (D-022); loader mode from the computer without administrator rights; the build tool with the configurator (D-033). |
| **Beta** | The alpha proven in longer use (D-040). For testers beyond the developer. | 1. M12's criteria: a week of daily use without a reboot; an unclean power cut does not force a library rebuild; favourites survive a card swap (F-001). 2. The format decisions settled (DSD128, EQ band budget). 3. A released USB identity from pid.codes (D-020), in place of the test PID. |
| **Kernel v1** | The kernel's interfaces frozen: after v1, anything built for 1.x keeps working (append-only, as § 5 already requires for system calls). | 1. A beta in use long enough to show what the ABIs miss, then the freeze: app ABI, module ABI, containers, settings and library on-disk formats. 2. The updater proven repeatedly: interrupted updates (power cut at random points, dozens of runs), failed trial boots rolling back, the return to the official firmware. 3. Robustness: multi-day soaks, power cuts during writes, a real battery rundown (thresholds now use stock's figures), fuzzing of everything that parses card data (FAT32 / exFAT, tag readers, JPEG; the codec modules are fuzzed already). 4. More than one AP30 unit (flash, panel and DAC can differ between batches). 5. Every design-review experiment answered on the device; no release-blocking item in the bug list. 6. Reproducible release images with published hashes, and recovery documentation for users. |
| **Player v1** | Kernel v1, plus a finished player. | What the beta's testers find in the player, settled; presets on the base image (D-033); non-ASCII text from font files on the card or the user volume, the image keeping ASCII only (D-023). |

---

## 12. Decisions this draft asks for
All accepted as proposed on 2026-11-23 (decisions.md D-004..D-011).

| Proposed id | Question | This draft's proposal |
|---|---|---|
| D-004 | Kernel: own nanokernel vs Zephyr / FreeRTOS | own nanokernel, microkernel interfaces, pragmatic trust; review at M2 (§ 2.2) |
| D-005 | Core-B role and protocol | AMP audio executive, SPSC rings in HIGHRAM1, mailbox as doorbell, no hold handshake (§ 3) |
| D-006 | Frame buffer: full (lendable) vs band | full, lendable to fullscreen apps; revisit after T2 (§ 4.1) |
| D-007 | App container and ABI | own container generated from ELF (ABS32 relocations only), SVC ABI with append-only numbering, capability-based permissions (§ 5) |
| D-008 | Untrusted code without an MPU | interpreted tier (VM as a system app); native apps only with explicit consent (§ 5.6) |
| D-009 | Configuration format | TOML manifests + a Python generator; Kconfig only if needed (§ 6.1) |
| D-010 | FW slot policy | the new version is tried in FW2, then copied over FW1 (order changed 2026-12-27); before: FW1 = current, FW2 = previous good, header-last writes, trial boot with rollback, stock escape hatch always kept (§ 8.3) |
| D-011 | Gapless scope v1 | same rate and format, any codec pair whose switch fits the PCM ring; re-clock otherwise (§ 7.2) |

---

## Provenance
| Statement | Tag | Where |
|---|---|---|
| CPU features, 5 priority bits, 41 IRQs, no MPU, unused CONTROL / SVC in stock | [TRM] / [AP30] | platform.md § CPU cores, § Privilege and protection |
| Unprivileged restrictions (PRIMASK / BASEPRI / FAULTMASK, CPS, SCS access), MPU region rules, `PRIVDEFENA`, `CLZ`, `SMLAL` | [ARM] | ARMv7-M Architecture Reference Manual (B1.4, B3.2, B3.5); Cortex-M3 TRM |
| RAM blocks, sizes, PD_HIGH, loader areas, vector table placement, stage3 records 0-2 | [TRM] / [AP30] | memory_map.md § Address map, § What the IDB loader occupies; platform.md § RKnanoFW image |
| No isolation between the cores, kill switch, no hardware semaphore / global monitor, mailbox layout | [TRM] / [AP30] / [EM] | dualcore.md § Isolation, § What the TRM does not provide, § Mailbox |
| Core-B restart time 33-42 µs, gapless prior art (LLP ring in PMU-SRAM, trim, re-clock on rate change only) | [EM] | dualcore.md § Interfaces; audio.md § Echo Mini differences |
| TIMER 24 MHz 64-bit down-counters, mode-bit contradiction; WDT counts pclk | [TRM] / [AP30] | platform.md § SysTick, TIMER, WDT |
| Stock clock-change protocol, I2S clock from the ACODEC PLL | [AP30] | platform.md § Stock clock policy |
| Stock track-change sequence and gap estimate; gapless requirements | [AP30] / [?] | audio.md § Track boundary, § Gapless; storage.md § Gapless; dualcore.md § Constraints |
| Module sizes, stock HIGHRAM use (APE ~232 KiB) | [AP30] | audio.md § Stock codec modules; dualcore.md § Stock lifecycle |
| I2S, DMAC1 LLP / auto-reload, ACODEC PLL lock, CS43198 register facts, DoP support, SoC I2S ≤ 192 kHz | [TRM] / [DS] | audio.md § SoC hardware, § CS43198, § FOSS decoder options |
| ACODEC PLL usable VCO range, 176.4 kHz error | [EM] | audio.md § Audio clock tree |
| Frame buffer size, stock synchronous flush, key ladder, wheel, power key, input requirements R-IN / R-DSP | [AP30] / [WEB] | display_input.md |
| USB OTG endpoint limits, Realtek DAC hand-over, vendor SCSI commands, BT = JieLi with analogue input | [TRM] / [AP30] / [WEB] | peripherals.md § 2, § 3 |
| Brick rules, partition map, library limits, storage gapless requirements | [AP30] | storage.md |
| Test images T0-T5 and the question ids (PL, MM, DC, ST, AU, DI, PW, US, BT, RT, SE) | — | test_images.md |
| Echo Mini panel / DAC / USB-audio differences | [EM] | audio.md, display_input.md, peripherals.md (Echo Mini sections) |
| Pain and desire counts | [WEB] | the project's feedback collection (pains, desires; 2026-11-23) |
| Zephyr userspace / LLEXT, NuttX protected build, FreeRTOS-MPU, Tock, Hubris, seL4 platform support, VM licences, Flipper FAP | [WEB] | the projects' public documentation (to re-check before deciding) |
| All budgets, sizes, priorities, protocols, formats, state machines and milestones not tagged otherwise | [P] / [est] | this document |
