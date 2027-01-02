# Milestones and test procedures

Each MUNIX milestone ends with a test image and a written procedure: what the image does, how to flash and
run it on an AP30, what passes, and the record of every device run. The pages are copied from the munix
repository's `docs/` folder; the run records themselves are in
[`tests/results/`](https://github.com/ensui-dev/munix/tree/main/tests/results).

**Before running any of them on a device**, read [Building](building.md) and [T0](t0.md), and have a
working recovery path (https://ap30.ensui.dev/guides/recovery).

## Build and project

| Page | Title |
|---|---|
| [building](building.md) | Building MUNIX |
| [new-firmware](new-firmware.md) | Writing a firmware with MUNIX |
| [builder](builder.md) | The builder |
| [releases](releases.md) | Releases: alpha, beta, v1 |
| [owners](owners.md) | Who owns what |
| [bugs](bugs.md) | Bugs |
| [ui_backlog](ui_backlog.md) | UI polish backlog |
| [design_review](design_review.md) | Design review: choices taken from the stock firmware |
| [device_queue](device_queue.md) | Device test queue |

## The player

| Page | Title |
|---|---|
| [ap30-player](ap30-player.md) | namix, the AP30 player (preset, phases 1 and 2) |
| [t23](t23.md) | T23: the UI as an app |
| [t19](t19.md) | T19: the UI shell on the device |
| [t18](t18.md) | T18: the UI screens on the device |
| [t17](t17.md) | T17: MUNIX Sans on the device |
| [t21](t21.md) | T21: the UI scene against full redraws |
| [t16](t16.md) | T16: cover art |

## Apps and services

| Page | Title |
|---|---|
| [m10b](m10b.md) | M10b: apps from the microSD, with music playing |
| [t29](t29.md) | T29: apps from the card |
| [m10a](m10a.md) | M10a: user tasks (M10 part 1; architecture § 4.6, § 5.3-5.5) |
| [m11a](m11a.md) | M11a: corruption detected and recovered |
| [m11b](m11b.md) | M11b: the interpreted tier (a WebAssembly VM) |
| [t26](t26.md) | T26: a service loaded on demand |

## Kernel and core B

| Page | Title |
|---|---|
| [t0](t0.md) | T0 "hello" |
| [m2](m2.md) | M2 self-test: the kernel core on the device |
| [m3](m3.md) | M3 self-test: core B |
| [m3b](m3b.md) | M3b: DMA reach, IRQ routing and the audio ring in HIGHRAM1 (T1 steps 5-6, AU-A13) |
| [t31](t31.md) | T31: a store to the boot ROM |
| [t32](t32.md) | T32: can the core watch for null pointers? |
| [t34](t34.md) | T34: what can an app reach without privilege? |
| [autorun](autorun.md) | Tests that need nobody |
| [t39](t39.md) | T39: clock changes, restarts and the watchdog |
| [t41](t41.md) | T41: does a test that hangs still end in the boot loader, with its log? |

## Audio

| Page | Title |
|---|---|
| [m7a](m7a.md) | M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5) |
| [m7b](m7b.md) | M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep) |
| [m7c](m7c.md) | M7c: soak, power cycle, microphone probe (T5 steps 9, 13; AU-A4, AU-A15) |
| [m7d](m7d.md) | M7d: microphone probe, second try (AU-A15) |
| [m8a](m8a.md) | M8a: WAV playback from the microSD, core A only (M8 first half; AU-A4) |
| [m8b](m8b.md) | M8b: the audio engine on two cores, WAV, FLAC and MP3 modules (M8; architecture § 3.4, § 7; D-014, D-015) |
| [m9](m9.md) | M9: gapless playback and robust codec modules (architecture § 7.2, § 11 M9; D-011, D-014, D-015) |
| [m12a](m12a.md) | M12a: the parametric EQ on core B |
| [t24](t24.md) | T24: USB power and the silent output |

## Storage, settings and USB

| Page | Title |
|---|---|
| [m6a](m6a.md) | M6a: storage, read-only (T4, part 1) |
| [m6b](m6b.md) | M6b: storage read-only, part 2: partitions, file systems, DMA (T4) |
| [t11](t11.md) | T11: storage read tuning |
| [t25](t25.md) | T25: the first files written on a microSD card |
| [t28](t28.md) | T28: how long writes to the internal flash take |
| [t30](t30.md) | T30: the first files written on the internal volume |
| [t33](t33.md) | T33: writing on the card while music plays from it |
| [t40](t40.md) | T40: does USB survive a restart, and does the boot loader then appear? |
| [m12b](m12b.md) | M12b: settings store, the first flash writes |
| [m13a](m13a.md) | M13a: USB mass storage, read-only |

## Display, keys and power

| Page | Title |
|---|---|
| [m4](m4.md) | M4 self-test: the display |
| [m4d](m4d.md) | M4 part 2 self-test: DMA display flushes and the 200 MHz clock |
| [m4n](m4n.md) | M4N self-test: native-orientation panel writes (DI-17) |
| [t13](t13.md) | T13: the display service |
| [m5](m5.md) | M5 self-test: live input and power monitor (T3) |
| [m5b](m5b.md) | M5b: input service, power-off and charge screen (M5 part 2, T3) |
| [t12](t12.md) | T12: input wake-ups |
| [t14](t14.md) | T14: core A's clock while the music plays |
| [t15](t15.md) | T15: the power manager (screen off, pocket control) |

## Measurements and Bluetooth

| Page | Title |
|---|---|
| [t10](t10.md) | T10: timing calibration, VOP CON after a store (Q18), I2S alignment after an underrun (A16) |
| [t22](t22.md) | T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated) |
| [t35](t35.md) | T35: core B's side with its power off |
| [t38](t38.md) | T38: what ap30emu still guesses |
| [t42](t42.md) | T42: how long a card takes for one sector |
| [t43](t43.md) | T43: the I2C controller's times, and a timer started at 0 |
| [t44](t44.md) | T44: what single instructions cost |
| [t45](t45.md) | T45: writes after the APB divider goes to 1, and what core B's accesses cost |
| [t46](t46.md) | T46: what single instructions cost, second set |
| [t47](t47.md) | T47: how fast apps run |
| [t49](t49.md) | T49: what single instructions cost, third set |
| [testlog](testlog.md) | The test images' shared log |
| [t20](t20.md) | T20: the Bluetooth module, listen only |
| [t27](t27.md) | T27: the talk with the Bluetooth module |
| [t36](t36.md) | T36: sound over Bluetooth |
| [t37](t37.md) | T37: play and pause over Bluetooth |
