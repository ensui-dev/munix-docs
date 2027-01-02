# Components and images

MUNIX is not one program with switches. It is a set of **components**, and an **image** is a list of the ones you want.
Two kinds of small text files (TOML) describe this:

* a **`component.toml`** in each part's folder says what the part is, what it needs and what it takes;
* an **`image.toml`** lists the components of one image and sets their options.

The generator `tools/gen.py` reads them, checks that everything fits together, and writes the configuration, the linker
script and the reports. You never edit the generated files. This page explains the two files by example; the full
rules are in [Building MUNIX](../milestones/building.md) and in the [architecture](../specs/architecture.md), § 6.

## An image

This is all of `tests/images/t0/image.toml`, the smallest image (comments left out):

```toml
[product]
name = "t0"
board = "boards/ap30/board.toml"
components = ["soc/rknanod", "tests/images/t0"]
image = "T0.IMG"
mkimage_flags = "--forbid-storage"

[options]
```

| Key | Meaning |
|---|---|
| `name` | the image's name. The build folder is named after the folder that holds `image.toml`, so keep both the same |
| `board` | what is wired where |
| `components` | the folders of the parts, seen from the top of the repository |
| `image` | the name of the output file |
| `mkimage_flags` | checks for the image builder; this one refuses an image that can reach the storage controllers |
| `[options]` | values for options that the components offer, as `"component.option" = value` |

Larger images also have `[[resource]]` blocks: files that lie in the firmware after the code and are read only when they
are needed. The player keeps its interface and its codec modules there:

```toml
[[resource]]
name = "flac.mmod"
module = "flac"
```

Read `products/ap30-player/image.toml` next: it is the real thing, with comments.

## A component

This is `services/input/component.toml`, the keys and the volume wheel (comments left out):

```toml
[component]
name = "input"
layer = "service"
origin = "own"
licence = "GPL-2.0-only"
provides = ["input"]
requires = ["kernel", "port-soc", "adc"]
sources = ["input.c"]
include = ["include"]
uses = ["power_key", "wheel_a", "wheel_b"]

[options.lowwake]
type = "int"
default = 1

[[irq]]
line = 36

[about]
title = "Keys and wheel"
text = "Reads the keys and the volume wheel."
```

| Key | Meaning |
|---|---|
| `layer` | what kind of part it is. It decides which licences are allowed and where the part is linked |
| `origin`, `licence` | `own` or `third-party`, and the licence. The build stops when they do not fit the layer |
| `provides`, `requires` | names that connect parts. Something in the image must provide each required name |
| `sources`, `include` | the files to compile and the header folders |
| `uses` | roles from the board file. Only one component may use a role |
| `[options.x]` | a setting with a type and a default. An image can change it |
| `[[irq]]`, `[[pin]]`, `[[dma]]`, `[[buffer]]` | the interrupt lines, pins, DMA channels and fixed memory the part takes for itself |
| `[about]` | optional: a title and one or two plain sentences for people who choose parts. Nothing of it goes into the image |

The code never says "pin 5 of port 2". It uses the role, and `boards/ap30/board.toml` says which pin that is. A second
board then needs a new board file and not new code.

## Three kinds of parts

| Kind | Examples | Where it ends up |
|---|---|---|
| linked into the image | kernel, drivers, services | in the image itself |
| app (`layer = "app"`) | `apps/snake`, the player's interface (`products/ap30-player/ui`) | its own file `build/<image>/apps/*.mapp`, loaded into the app memory |
| module for the second core (`layer = "codec-module"` or `"dsp-module"`) | `coreb/modules/flac`, `coreb/dsp/peq` | its own file `build/<image>/modules/*.mmod`, loaded on core B |

Apps and modules can carry other licences than the kernel; see the [overview](README.md#licence).

A new codec module is not a drop-in file today. Besides the module itself (interface: `coreb/include/munix/coreb_module.h`),
the player service must know the format and its file extensions, the folder browser must list those files, and the
image must carry the module as a resource. `coreb/modules/wav` is the smallest example.

## Make your own image

1. Copy the folder of an image that is close to what you want, for example `tests/images/m10b` to `products/my-app`.
   You need only its `image.toml`.
2. Change `name` and `image`, and add or remove components.
3. `make PRODUCT=products/my-app/image.toml`.

[Your first app](first_app.md) does exactly this.

To write a firmware of your own instead of an app, give it a folder and a repository of its own, with MUNIX inside it. Four
commands make a complete one: [Writing a firmware with MUNIX](../milestones/new-firmware.md). A longer example is
`products/stopwatch`, which is older and lies in MUNIX's own folder. Both have run in ap30emu only, not on a device.

To leave parts out of a firmware that exists, use [the builder](../milestones/builder.md): it shows which parts can go and what
each choice does to the limits, then builds the image. It is a command line for developers today.

## When the build stops

The generator reports a problem as `gen: error: ...` and builds nothing. The usual ones:

| The message is about | Cause |
|---|---|
| a pin, interrupt line or DMA channel claimed twice | two components want the same hardware; an image can have only one of them |
| a missing provider | a component `requires` something that no component in the list `provides`: add the part that does |
| an unknown option | a typing error in `[options]`, or the component is not in the list |
| a memory range | the image or a buffer is too large, or lies in memory the boot loader uses |
| a licence | the component's licence is not allowed in its layer, or two licences in one unit do not go together |

Two pins on the AP30 are always refused, GPIO0_14 (the USB switch) and GPIO1_0 (charge control), because charging and the recovery over USB depend on them. Do not work around
that check.

## What the build writes

| File in `build/<image>/` | Content |
|---|---|
| `<IMAGE>.IMG`, `<IMAGE>.IMG.sha256` | the image and its hash |
| `gen/memory.txt` | **who has which memory, pins, interrupts and DMA channels.** Read this first when something does not fit |
| `gen/licences.txt`, `NOTICE.generated` | every part with its origin and licence |
| `gen/config.h`, `gen/image.ld` | the generated configuration and linker script |
| `<image>.elf`, `.map`, `.lst` | the linked program, the link map and the disassembly |
| `apps/*.mapp`, `modules/*.mmod` | the apps and modules |
