# Overview

## What MUNIX is
A kernel, an SDK, services and modules, and a builder that makes a firmware out of them, for RKNanoD-based devices.
Written from scratch and released as free software:
* an **own nanokernel** with microkernel-style interfaces: tasks with fixed priorities, IPC with priority
  inheritance, tickless timers, a watchdog check-in;
* a **dual-core design**: core A runs the kernel, the system services and apps; core B runs a small audio executive
  that hosts codec modules and talks to core A through shared-memory rings;
* a **component system**: TOML manifests describe each part (SoC drivers, board support, services, test images) and a
  generator turns a product manifest into the configuration, linker script, memory and licence reports;
* a strict **split between the SoC layer and board support**, so other RKNanoD boards can follow the AP30 (the
  Snowsky Echo Mini is the next candidate).

The goal of MUNIX: anyone can build a firmware of their own from its parts.

**[namix](https://namix.ensui.dev)**, the AP30 player, is a firmware built with it, a separate project with goals and version numbers of its own; the
firmware itself is called **namixOS**. It is to be a gapless music player that is pleasant to use every day, with third-party apps and games loaded
from the microSD card, and an update path that keeps a way back. The goals of both are in
[Releases](../milestones/releases.md).

## Design in one page
The full design is in [the architecture specification](../specs/architecture.md); the short version:
* **Kernel:** a small privileged core (scheduler, IPC, time, interrupts) and privileged drivers. System services are
  separate tasks that talk only through IPC, so they can later be moved to unprivileged mode without changing their
  API. Apps run unprivileged behind one versioned system-call ABI.
* **Core B:** asymmetric multiprocessing. Core A powers, loads, starts and, if needed, kills core B; the mailbox is
  only a doorbell; data moves through single-producer / single-consumer rings. The hardware gives no isolation between
  the cores, so the split contains faults (a crashed core B is detected and restarted), it is not a security
  boundary.
* **No MPU:** the RKNanoD's Cortex-M3 cores have no memory protection unit (measured with the first test image).
  Protection therefore rests on unprivileged mode, a checked ABI, watchdogs, and an interpreted tier for untrusted
  apps.
* **Memory:** a fixed layout in 1 MiB of SRAM: kernel, app arena and a full frame buffer on core A's side; the audio
  executive, two codec slots and the rings in the SRAM that core B owns while it is powered.
* **Audio:** the I2S output never stops between tracks of the same rate: one continuous DMA ring is fed ahead of the
  play position. Only a sample-rate change re-clocks the output.
* **Updates** (designed, not built yet): a new version is written to FW2 and started from there on trial; only when it has
  shown itself good is it copied over FW1. Until then the old version stays whole in FW1. Images are written header-last.
  Today the stock boot loader and its loader USB mode are left as they are, so a firmware can be put back through them; on the
  one AP30 used for the tests that has worked every time so far.

## Roadmap and status
Each milestone ends with a test image that shows something on the device. The procedures and the record of every
device run are in [Milestones and tests](../milestones/README.md).

| M | Name | Status |
|---|---|---|
| M0 | Tooling: manifests, generator, image builder, host tests | done |
| M1 | T0: startup, reset and CPU-feature report | passed on the device |
| M2 | Kernel core | passed on the device |
| M3 | Core B: control, rings, executive | passed on the device |
| M4 | Display: VOP, panel, backlight, console, DMA flushes, 200 MHz clock | passed on the device |
| M5 | Input and power: key ladder, wheel, power-off, charge screen | passed on the device (two open points: 4.4 mm jack detect, wake from power-off) |
| M6 | Storage, read-only: internal SD NAND and microSD, FAT32 / exFAT | passed on the device |
| M7 | Audio out: I2S, DMA ring, CS43198, six sample rates, soak, power cycle | passed on the device (the rate-reading check is redone in M8a) |
| M8 | First playback: WAV on core A (M8a); the two-core engine with WAV and our own FLAC and MP3 decoders on core B (M8b); DSD and CELT-only Opus added since | built and emulator-checked; used on the device in the player image, the formal test runs are pending |
| M9 | Gapless across tracks and codecs; every codec module fuzzed | built and emulator-checked (the M8b image is its test); the formal device run is pending |
| M10 | App runtime: container, loader, system-call ABI, SDK | M10a (user tasks, syscalls, crash containment) and M10b (`.mapp` container, `mkapp`, loader from the microSD, display / input services, kill chord, three sample apps, all while the player service plays) passed on the device (2026-12-21) |
| M11 | Protection without an MPU | M11a (guard zones, task seals, integrity monitor, controlled reboot that resumes the music) and M11b (the interpreted tier: our own WebAssembly VM, hostile modules trapped) passed on the device (2026-12-21) |
| M12 | The player: library, UI, settings, FAT32 writes, EQ | M12b (the settings store, MUNIX's first flash writes) passed on the device (2026-12-27); M12a (the parametric EQ on core B, fixed-point coefficients, time budget; tag readers) is built and emulator-checked, its device run pending; the [player image](../milestones/ap30-player.md) with the UI as an app has been in use on one AP30 since 2026-12-26 and keeps its settings and its place after switching off since 2026-12-27; the UI shell passed a device run with a fake library (T19, 2026-12-23); the library index and FAT32 writes come with the alpha (D-040) |
| M13 | USB mass storage and the updater | M13a (our own USB device driver, the internal volume and the microSD as read-only USB disks, the reboot-to-loader command): USB storage passed on the device (2026-12-21), the loader command failed there and its fix waits for a new run; writing and the updater come with the alpha (D-040) |
| M14 | Second board: Snowsky Echo Mini | planned |

## Licence
* Kernel, SoC layer, drivers, board support, services, tools: **GPL-2.0-only**, with the **MUNIX module and
  application exception**: separately built apps and codec modules that use only the documented module interface may
  carry any licence. The exception is a **draft** that has not had a legal review yet; it can only add permissions.
* SDK (public app headers, system library, app linker script, app packer), and the interface building blocks
  (`ui/core`, `ui/scene`, `ui/pages`, the themes and MUNIX Sans): **MIT**.
* The AP30 player's own interface (`products/ap30-player/ui/`): its `screens/` and `scenes/` are **MIT**, the rest is
  **GPL-2.0-only**.
* The Opus module links constant tables from RFC 6716 under **BSD-3-Clause**, a recorded exception.
* Contributions: Developer Certificate of Origin (`Signed-off-by:`), no CLA.

## Clean room
MUNIX contains no code from the stock firmware or from vendor SDKs. It is written from the
[specifications](../specs/README.md), which describe behaviour, register sequences, timings and data formats in the
project's own words, from the public Rockchip TRM and part datasheets, and from the Arm architecture manuals. Each
fact carries a tag that says where it comes from.
