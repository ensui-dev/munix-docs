# MUNIX documentation

MUNIX is a free, modular nanokernel for the Rockchip **RKNanoD** (dual Cortex-M3, 1 MiB SRAM), with an SDK and a builder
for making your own firmware. [namix](https://namix.ensui.dev), the AP30 player, is a firmware built with it. MUNIX's first board is the
**Hidizs AP30** music player. This site documents how MUNIX is designed, the specifications it is
written from, and how each milestone was tested on a real device.

* **Code:** [ensui-dev/munix](https://github.com/ensui-dev/munix) (GPL-2.0-only with the MUNIX module and application
  exception, a draft; SDK MIT).
* **The device itself** (hardware, stock firmware, formats, recovery): [ap30.ensui.dev](https://ap30.ensui.dev), a
  separate project.
* **How the device was reverse engineered** (methods, experiments, board tracing):
  [ap30re.ensui.dev](https://ap30re.ensui.dev), a separate project.
* **The emulator** most milestone pages cite ("ap30emu" runs): [ap30emu.ensui.dev](https://ap30emu.ensui.dev), code at
  [ensui-dev/ap30emu](https://github.com/ensui-dev/ap30emu), a separate project.
* **Aerogel** ([mime-r/aerogel](https://github.com/mime-r/aerogel)): community firmware for the AP30, by others. The
  device pages mention it because it is what the test AP30 runs between MUNIX test runs (the FW1 image restored
  after each one).
* Other AP30 projects: [ap30.ensui.dev, community projects](https://ap30.ensui.dev/related/community_projects).
* **Status:** a developer project. Kernel, core B, display, input, storage (read-only), audio output, apps from the
  microSD card and crash containment have passed on an AP30. The [player image](milestones/ap30-player.md) plays music
  from the microSD card and has been in use on one AP30 since 2026-12-26; its formal playback tests (M8, M9) are still
  to be run. There is no release for end users yet.

**Before you flash anything:** MUNIX test images replace the AP30's firmware in its FW1 slot. Have a working recovery
path first ([AP30 recovery guide](https://ap30.ensui.dev/guides/recovery)). The software comes with no warranty; you
can brick or damage your device. MUNIX and this site are not affiliated with Hidizs or Rockchip.

## Start here
| You are… | Read |
|---|---|
| an AP30 owner who wants to know if MUNIX is ready | [Where MUNIX stands](overview/project_status.md) |
| new here and want to build it and see it run | [Getting started](overview/getting_started.md) |
| writing an app | [Your first app](overview/first_app.md) |
| changing the colours of a firmware | [Making a theme](overview/making_a_theme.md) |
| putting an image together or adding a part | [Components and images](overview/components_and_images.md) |
| looking for a way to help, with or without a player | [Take part](overview/take_part.md) |

* [Overview](overview/README.md): goals, design in one page, the roadmap and where it stands.
* [Specifications](specs/README.md): architecture, decisions, and one specification per subsystem.
* [Architecture](architecture/README.md): how the hardware works and what follows from it, from the physics up. Long and
  technical; physics and mathematics, the board, the main chip and start-up are there so far.
* [Milestones and tests](milestones/README.md): building MUNIX, and each milestone's test image, procedure and
  device results.

## Layout
```
overview/
  README.md            goals, design summary, roadmap and status, licence, clean-room rules
  project_status.md    for owners: what works, what is missing, can I install it
  getting_started.md   tools, build, first run in the emulator
  running_in_the_emulator.md  card folders, keys, scripted runs
  first_app.md         a small app, step by step
  making_a_theme.md    a theme file, step by step
  components_and_images.md  component.toml and image.toml by example, build errors
  take_part.md         ways to help: with a browser, a computer, an AP30 or another board
specs/
  README.md            what the specifications are and how facts are tagged
  architecture.md      kernel, dual-core model, memory, apps, components, audio engine, roadmap
  direction.md         where the architecture is going: a draft, not today's code
  decisions.md         the design decision record
  platform.md          boot chain, image format, clocks, resets, power
  memory_map.md        SRAM regions, peripheral map, what the boot loader owns
  peripherals.md       the RKNanoD blocks MUNIX drives, and the AP30's external parts
  dualcore.md          core B: power, start, mailbox, shared memory, isolation
  display_input.md     VOP, panel, backlight, keys, volume wheel
  storage.md           SD/MMC hosts, internal SD NAND and microSD, partitions, FAT32 / exFAT
  audio.md             audio clocks, I2S, DMA ring, CS43198 DAC, internal ACODEC
  library.md           the music library, favourites, playlists and search
  opus_celt.md         Opus CELT decoding: what RFC 6716's prose leaves open
  services.md          service interfaces for apps, the UI as an app, DSP modules on core B
  ui.md                the UI design system: tokens, themes, components, screens, partial redraws
  test_images.md       the test-image plan: what each image proves on the device
architecture/          working drafts: how the hardware works and what follows from it
  README.md            the parts and how to read a page
  physics/             physics and mathematics, 60 pages (README.md lists them)
  board/               the board and its parts, 91 pages (README.md lists them)
  chip/                the main chip, block by block, 130 pages (README.md lists them)
  startup/             from power-on to the kernel, 80 pages, partly a plan (README.md lists them)
milestones/            copied from the munix repo's docs/ (tools/sync_munix.py)
  README.md            index of the milestone pages
  COMMIT.txt           the munix commit they were copied from
site/                  the website's own pages, with the builder that runs in the browser (tools/build_site.py)
```

## Licence
Text and diagrams: [CC BY 4.0](LICENSES/CC-BY-4.0.txt). Data tables and snippets, and the site configuration:
[CC0 1.0](LICENSES/CC0-1.0.txt). The pages in `milestones/` are copies of munix files and keep their licence,
GPL-2.0-only. In `site/` the texts are CC BY 4.0, the builder's program and `parts.zip` GPL-2.0-only. Details: [LICENSE](LICENSE). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
