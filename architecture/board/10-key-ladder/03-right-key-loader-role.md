# A3.10.03 Key ladder: D-pad Right as the loader key

> A3.10.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** why is D-pad Right special, and what does its role in the boot loader impose on later software?
**Answer:** D-pad Right sits on the ladder's 0 V slot (a direct short, code 0). The stock boot loader, before any firmware runs, samples SAR-ADC channel 1
about 500 times and, if every sample is ≤ 0x40 (64) and VBUS is present, enters loader USB mode (Rockusb `2207:262d`). That is the recovery path that
makes a non-booting image recoverable: hold Power ~8 s (the external cut) with Right held and the cable in. The role is inherited from Rockchip's
reference design, where the 0 V slot is the MENU key, named the upgrade key in the SDK. So no destructive function may be bound to "Right held at boot",
and a key held through boot must be ignored until it has been read released (C-51).
**Status:** SETTLED (the entry is proven on the device, 2026-11-17/18).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031003-1 | The loader's button check: D-pad Right (SARADC channel 1 ≤ 0x40) for ~500 samples **and** VBUS → loader USB mode; it sets a boot marker that gives one extra loader-mode boot | [V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031003-2 | The check runs only after the loader's storage start (whose result it ignores); the loader sets up the converter itself (1 MHz conversion clock, reference and band-gap set) and waits a fixed 10 ms before the first sample | [V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031003-3 | Hardware entry confirmed on the device: with USB connected, hold D-pad Right + Power → loader USB mode, `2207:262d`, high-speed; the ~8 s Power long-press cut is a power-on-class reset that clears PMU_SYS_REG3; D-pad Right is only read afterwards by the loader; a hung image (patched to stop at its start) was recovered this way | [M project recovery tests 2026-11-17 and 2026-11-18] | `NOTES:loader-recovery` |
| F.031003-4 | Right's settled code is 0; stock slot 0-69; key code 0x004 (the SDK's fast-forward key bit) | [M REC:M5 2026-11-29; V stock V1.7.8] | `REC:M5` · `STOCK:V1.7.8` |
| F.031003-5 | Reference board: MENU on the 0 V slot; the SDK defines its upgrade key as the MENU key; Rockchip's tool manual: hold the upgrade key while plugging USB | [V EVK:rknanod schematic Sch22 p. 6; S SDK configuration; S Rockchip RKDevelopTool manual § 3.2 (no copy on file)] | `EVK:rknanod` |
| F.031003-6 | Right settles in 0 ms (direct short); with a residual 1 kΩ contact resistance it reads ~20 codes, still inside 0-64 | [M REC:M5 2026-11-29; D A3.10.02 § 3.1] | `REC:M5` |
| F.031003-7 | Without VBUS the check fails (the loader reports a VBUS error); in loader mode, when VBUS goes, the loader reports "power down" and spins with POWERHOLD high until the 8 s cut | [V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031003-8 | With no valid firmware at all the loader spins trying to boot and does not fall back to USB mode by itself: the button entry is the only way in | [V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031003-9 | MUNIX's board description names Right the loader key ("never an action key"); its input service reports a ladder key held through boot as a press after 20 ms (only Power held at start gives no press event, and the 2 s power-off hold needs a release first) (**MUNIX, not fixed**) | [V munix@8e4d7b4:boards/ap30/board.toml (keys.loader_key, comment lines 164-165); services/input/input.c lines 276-289, 500-502; services/power/pm.c:148-163] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Why the 0 V slot is a robust loader key.** The check compares against 64 codes (≈ 6 % of full scale), far above Right's worst settled code (~20 with
contact resistance) and far below Up (121) [D]. It tests by voltage, not by key code, so it is independent of the firmware's slot table and of whether the
ladder is ratiometric (0 V is 0 against any reference) [D].

**3.2 What later software sees.** Software after the loader never sees the loader entry (the loader takes it before any image runs) [D]. But a key held at
boot reaches the firmware in normal boots: Right held through a Power cycle **without** USB boots normally with Right pressed. If an action were bound to
"Right held at start", a user attempting recovery without the cable would trigger it [D]. A time-based mask (e.g. "ignore keys in the first second") expires
while the recovery gesture, held for seconds, is still held, and the gesture then turns into commands; a release-based rule covers any hold length [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031003-1 | D-pad Right is the loader key: no destructive function is bound to "Right held at boot" in any image | § 3.2 | 0 · 0 · 0 · 0 | a failed recovery attempt triggers an action | SETTLED (forced by F.031003-1) |
| R.031003-2 | A key held through boot is ignored until it has been read released once (release-based, not time-based); what held keys may choose at boot is B6.00.06's | § 3.2, C-51 | 1 B (held-at-boot mask) · ~24 B [E] · 0 · 0 | a boot-time hold acts as a press; a recovery gesture without the cable becomes commands | WORKING (C-51) |
| R.031003-3 | The 0 V slot stays wired to Right in any board or UI description the builder produces (the stock loader's check expects it there) | F.031003-1 | 0 · 0 · 0 · 0 | recovery path lost | SETTLED (forced by F.031003-1) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031003-1 | Right held through a Power cycle without USB | normal boot; Right ignored until released | T.09.157-E (emulator) |
| E.031003-2 | Right + Power with USB, firmware hung | loader mode after the 8 s cut | none |
| E.031003-3 | A stuck Right key (dirt) | every boot with USB lands in loader mode; without USB a normal boot with a stuck key that masks all others | none |

## 6. Optimisations
None: the stock loader's behaviour is fixed, and later software's part is only to ignore held keys (R.031003-2).

## 7. Corruption modes
None for data: a stuck Right key makes the player enter loader mode on USB boots; entering it writes nothing.

## 8. Protection and security
The button entry gives anyone holding the player with a cable flash access through the loader
(C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence); it needs physical presence and a power cycle. It is
also the owner's recovery path, so it is kept ([B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md)).
Nothing persists from the key itself. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Keys held through boot are ignored until released | T.09.157-E | no press for a key held through boot, in the emulator and on the device | a press reported | R.031003-2 |

The hardware entry itself is proven (F.031003-3). The stock firmware's software entry (a vendor command that sets the loader's marker) does not give a usable loader: stock leaves the
USB PHY asleep, so the screen goes black and no loader shows on USB (code V1.7.8; tried with V1.8.3, 3 of 3; [B2.00.04 Loader USB mode and MaskROM USB: what they expose](../../startup/02-loader/04-loader-usb-and-maskrom.md) F.120105-18). For MUNIX's own restart into loader mode it works without buttons under two
conditions: the USB PHY's GRF controls at their power-on values (loader without buttons 3/3, [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../../chip/06-grf/05-usb-phy-controls.md) F.020605-25)
and the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14); D-pad Right stays the way in when either fails.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 10. Cross-links
- [A3.10.01 Key ladder: the circuit](01-circuit.md) — the ladder and the 0 V slot.
- [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) — what runs before the loader.
- [B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md) — the loader's behaviour and what it leaves.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md) — the recovery procedure.
- [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md) — held keys as a boot choice.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — the physical-access threat.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the cut that precedes the check.
- R1.01.51 C-51 Keys held at boot: ignored for a time, or until released — release-based, not time-based.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:T40` | device record T40, run 2027-01-01, one unit: the USB PHY's GRF power-on values; loader without buttons 3/3 |
| `REC:M13a` | device record M13a (reboot and loader request), runs R5/R6 2027-01-01: the watchdog keeps running over a reset request |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
