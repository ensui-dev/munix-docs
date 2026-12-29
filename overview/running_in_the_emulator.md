# Running MUNIX in the emulator

[ap30emu](https://ap30emu.ensui.dev) emulates the whole AP30: both processor cores, the screen, the keys, the DAC and the
cards. MUNIX images run in it unchanged. It is the quickest way to try a change, and it cannot harm a player. This page
has the commands that matter for MUNIX; the emulator's own site explains every option.

The commands assume that the two repositories lie next to each other and that you are in the `munix` folder.

## In a window

```
../ap30emu/build/ap30emu build/ap30-player/AP30PLAY.IMG --sd-dir ~/Music/some-album
```

| Key | On the player |
|---|---|
| arrows | D-pad |
| X / Z | A / B |
| Tab | Function |
| Space | Play |
| P or W | Power |
| mouse wheel, Page Up / Page Down | volume wheel |
| F8 | microSD card out / in |
| F11 / F10 | save / load the state of the whole machine |
| F1 | help |
| Esc | quit |

## The card and the internal storage

| Option | Effect |
|---|---|
| `--sd-dir DIR` | puts a microSD card with the contents of `DIR` into the slot |
| `--internal-dir DIR` | fills the player's own storage from `DIR` |
| `--persist DIR` | keeps what the firmware writes (MUNIX's settings) in `DIR` for the next start; make the folder first. Without this option, writes are lost at exit |

What MUNIX looks for:

| Folder on the card | Used by |
|---|---|
| any folder with music | the player |
| `MUNIX/THEMES` | the player up to munix `87ae156`: [theme files](making_a_theme.md). Today's player can't use them |
| `APPS` | the launchers M10b, M11a and M11b: [apps](first_app.md). The player does not start apps from the card yet |
| `.munix/apps` (hidden) | the test image [T29](../milestones/t29.md), whose home screen opens apps |

Two images to know:

* **`build/ap30-player/AP30PLAY.IMG`** is the player.
* **`build/m10b/M10B.IMG`** is the launcher for apps. `python3 -I tools/m10b_card.py DEST` puts the sample apps into the
  folder `DEST/APPS`. Give `DEST` to `--sd-dir`.

## Without a window: scripted runs

For checks that you repeat, let a text file press the keys. Each line is a time and an action:

```
3s dump start.png
4s tap a
5s dump after_a.png
```

```
../ap30emu/build/ap30emu build/m10b/M10B.IMG --headless --sd-dir card --until 6s --input keys.txt
```

The run writes the two pictures and ends after 6 seconds of the player's time. `--wav out.wav` records the sound. Actions, options and exit codes: [scripted runs](https://ap30emu.ensui.dev/guide/headless).

`make HEADLESS=1` in the emulator's folder builds it without the window.

## What the emulator cannot tell you

A pass in the emulator is not a pass on the player. Times, the feel of the keys, the sound itself, power use and
unknown behaviour of the chip need the device. For this reason the [milestone pages](../milestones/README.md) list
emulator runs and device runs separately, and so does the emulator's own
[site](https://ap30emu.ensui.dev).
