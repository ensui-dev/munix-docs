# Getting started: build MUNIX and see it run

This page takes you from an empty folder to MUNIX running on your computer in the
[ap30emu](https://ap30emu.ensui.dev) emulator. You need no AP30, and nothing here writes to one.

MUNIX has no release for end users. To choose parts and get a file without installing any tools, use
[the builder in your browser](https://munix.ensui.dev/builder). If you own an AP30 and want to know whether MUNIX is for you, read
[Where MUNIX stands](project_status.md) first.

## 1. Get the tools

| Tool | Needed for |
|---|---|
| `arm-none-eabi-gcc` and its binutils | everything that runs on the chip (tested with 16.2; the public build check uses Ubuntu 24.04's package) |
| GNU make | the build |
| Python 3.11 or newer | the generator and the image tools; standard library only, nothing to install with pip |
| `clang` and `wasm-ld` (LLVM's `lld`) | only for apps in the WebAssembly tier (test image M11b) |
| a C compiler for your computer, `flac`, `lame`, `ffmpeg` | only for the full host test run (`make test`) |

On Ubuntu 24.04, this is what the project's own build check installs:

```
sudo apt install gcc-arm-none-eabi binutils-arm-none-eabi flac lame ffmpeg clang lld
```

The build is used on Linux. Windows and macOS are not tested.

## 2. Build

```
git clone https://github.com/ensui-dev/munix
cd munix
make
```

A plain `make` builds the smallest image, T0, into `build/t0/T0.IMG`. To build another image, name its `image.toml`:

| Command | Result |
|---|---|
| `make PRODUCT=products/ap30-player/image.toml` | the music player: `build/ap30-player/AP30PLAY.IMG` |
| `make PRODUCT=tests/images/m10b/image.toml` | a launcher for apps from the card: `build/m10b/M10B.IMG` |
| `make PRODUCT=tests/images/m11b/image.toml` | the same with the WebAssembly tier: `build/m11b/M11B.IMG` |
| `make test` | the tests that run on your computer |
| `make clean` | removes `build/` |

The build ends with a check of the image against the boot loader's rules (`verdict: OK, all loader constraints met`)
and prints the image's SHA-256. The image carries the build date in its header. For the same file on every day, set a
fixed date: `SOURCE_DATE_EPOCH=1795564800 make PRODUCT=...`. The hash also depends on the compiler version.

If the build stops with a line that starts with `gen: error:`, a manifest is wrong: see
[Components and images](components_and_images.md#when-the-build-stops).

## 3. Run it in the emulator

```
git clone https://github.com/ensui-dev/ap30emu
```

Build it as its [building page](https://ap30emu.ensui.dev/guide/building) says, or take a binary from its
[releases](https://github.com/ensui-dev/ap30emu/releases). Then give it the image and a folder of music:

```
ap30emu/build/ap30emu munix/build/ap30-player/AP30PLAY.IMG --sd-dir ~/Music/some-album
```

The arrow keys are the D-pad, X is A, Z is B, Space is Play, and the mouse wheel is the volume wheel. F1 shows all keys.
More: [Running MUNIX in the emulator](running_in_the_emulator.md).

## 4. Pick what to do next

| You want to… | Read |
|---|---|
| write an app | [Your first app](first_app.md) |
| change the colours | [Making a theme](making_a_theme.md); today's player has its own two colourings and can't use theme files |
| understand how an image is put together, or add a part | [Components and images](components_and_images.md) |
| know why it is built this way | [Overview](README.md), then the [architecture](../specs/architecture.md) |
| see what works and what does not | [Where MUNIX stands](project_status.md), [bugs](../milestones/bugs.md) |
| send a change | [CONTRIBUTING.md](https://github.com/ensui-dev/munix/blob/main/CONTRIBUTING.md): sign-off, licence headers, clean-room rules |

## Where things are in the source

| Folder | Holds |
|---|---|
| `kernel/`, `arch/` | the nanokernel and the Cortex-M3 code |
| `soc/`, `drivers/`, `boards/` | the RKNanoD's blocks, the parts around it, and what is wired where on the AP30 |
| `services/` | input, display, storage, player, settings and the other system services |
| `coreb/` | what runs on the second core: the executive, the codec modules, the equaliser |
| `ui/` | the interface building blocks: drawing, lists, pages, themes and the font |
| `apps/` | the sample apps |
| `sdk/` | the headers and start-up code for apps |
| `products/`, `tests/images/` | the images you can build; the AP30 player's own screens are in `products/ap30-player/ui/` |
| `builder/` | leaves parts out of a firmware, shows what each limit has left, and can join ready-made parts without a compiler: [the builder](../milestones/builder.md) |
| `tools/` | generator, image builder, theme and font tools |
| `docs/` | the milestone and test pages, shown here under [Milestones](../milestones/README.md) |

## Before you think about a real player

> **Warning**
> A MUNIX image replaces the firmware in the player's FW1 slot. It is for people who test it knowingly: you need a
> [backup](https://ap30.ensui.dev/guides/backup) and a [recovery path](https://ap30.ensui.dev/guides/recovery) that you
> have practised. There is no warranty, and you can damage your device. The procedure and the pass criteria of each
> test are on that test's page under [Milestones](../milestones/README.md).
