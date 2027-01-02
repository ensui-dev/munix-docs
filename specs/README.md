# Specifications

MUNIX is implemented from these specifications, not from any vendor code. Each file describes one subsystem of the
RKNanoD and the AP30: **behaviour, interfaces, data formats, register sequences, timings and constraints**, in the
project's own words. Pseudocode appears only where it states a hardware requirement, such as an initialisation order.

## Two layers
Each specification separates **[SoC]** facts, true for every RKNanoD design (registers, clocks, interrupts, controller
behaviour), from **[board: AP30]** facts: what the AP30 wires and uses (pins, panel, DAC, keys). The code follows the
same split: SoC drivers and board support packages. Known Snowsky Echo Mini differences are marked [EM].

## Provenance tags
Every fact says where it comes from, so it can be checked and so independent creation can be shown:

| Tag | Source |
|---|---|
| [AP30] | observed in the stock AP30 firmware's behaviour or measured on the device |
| [AP30, measured] / device test | a MUNIX test image or an instrument on a real AP30 (the milestone pages hold the records) |
| [TRM] | Rockchip RKNanoD Technical Reference Manual |
| [DS] | datasheets: RKNanoD, Cirrus Logic CS43198, panel, storage parts |
| [SDK] | Rockchip's RKNanoD SDK (facts only; marked "not AP30-confirmed" until checked on the device) |
| [EVK] | Rockchip reference board documents |
| [EM] | Snowsky Echo Mini, the other RKNanoD player |
| [WEB] | public web sources, linked where used |
| [inferred] | a conclusion from the facts around it, not observed directly |
| [?] | unconfirmed |
| [P] / [est] | a design proposal or an estimate in the architecture, not a fact |

## Files
| File | Subsystem |
|---|---|
| [architecture.md](architecture.md) | the whole design: kernel, dual-core model, memory, apps, components, audio engine, roadmap |
| [direction.md](direction.md) | where the architecture is going: a draft in fourteen points, not today's code |
| [decisions.md](decisions.md) | the decision record |
| [platform.md](platform.md) | boot chain, image format, clocks, resets, power |
| [memory_map.md](memory_map.md) | SRAM regions, peripheral map, what the boot loader owns |
| [peripherals.md](peripherals.md) | RKNanoD blocks and AP30 external parts |
| [dualcore.md](dualcore.md) | core B: power, start, mailbox, shared memory, isolation |
| [display_input.md](display_input.md) | VOP, panel, backlight, keys, volume wheel |
| [storage.md](storage.md) | SD/MMC hosts, internal SD NAND, microSD, partitions, FAT32 / exFAT |
| [audio.md](audio.md) | audio clocks, I2S, DMA ring, CS43198, internal ACODEC |
| [opus_celt.md](opus_celt.md) | what the Opus standard's text leaves open in CELT: rules, formulas, tables and tests |
| [services.md](services.md) | service interfaces for apps (display, input, player, browser, settings, system), DSP modules |
| [library.md](library.md) | the music library, favourites, playlists and search: on in the player, the search with its own screen since 2027-01-02 |
| [ui.md](ui.md) | the UI design system: font, tokens, themes, components, screens, partial redraws |
| [test_images.md](test_images.md) | the test-image plan and the device-test rules |

The hardware itself is described for a general audience at [ap30.ensui.dev](https://ap30.ensui.dev); these
specifications are written for implementing firmware.
