# Architecture

How the AP30's hardware works and what follows from it for software, from the physics up. These pages are long and technical. For a
short view start with [the kernel in short](kernel/README.md), [the design in one page](../overview/README.md) or [where the architecture is going](../specs/direction.md).

| Part | What is in it |
|---|---|
| [Physics and mathematics](physics/README.md) | the laws and limits behind the chip, the memory, the sound, the keys, the screen and the battery |
| [The board](board/README.md) | every chip and circuit on the AP30's board: what it is, how it is wired, its limits and what it asks of software |
| [The main chip](chip/README.md) | the RKNanoD block by block: cores, buses, memory, clocks, power, pins and every controller |
| [Start-up](startup/README.md) | from power-on to the kernel: boot ROM, stock boot loader, start stage, firmware slots and recovery; partly a plan |
| [The kernel in short](kernel/README.md) | three short pages: what belongs to the kernel, how it shares the hardware, and what happens when |

The kernel's long pages follow later, once its parts are built. Where a page names a part of it, there is no link yet.

## How to read a page

Every page has the same sections: a summary, the facts, how the result follows from them, what it forces on the hardware's user, edge
cases, savings, what can be damaged, protection and security, open questions and sources. Each fact carries a mark:

| Mark | Meaning |
|---|---|
| V | stated in the maker's document; "prelim" means a preliminary data sheet |
| M | measured on a player; the record is named |
| E | seen in the emulator only |
| S | from a textbook, a standard or a study of the firmware |
| D | derived on the page |
| U | unknown; a test is usually named |

The codes in front of facts (F), constraints (R), edge cases (E), savings (O), damage (C) and tests (T) only serve to refer to them.

## Weaknesses, and how they are marked

Every page has a section "Protection and security". It says what a mistake, or somebody with bad intentions, could do with that part, and what
stands in the way. Known weaknesses are described here on purpose, the open ones too. They carry one of these marks:

| Mark | Meaning |
|---|---|
| MUNIX, fixed in main (commit) | corrected in MUNIX's public code since that commit |
| MUNIX, partly fixed | some of it is corrected; the page says what is missing |
| MUNIX, not fixed | known and still open |
| app from storage: not reachable (today) | an app on the card or the internal storage can't get there today, because only apps for the virtual machine start from storage. This has to be judged again when checked native apps are allowed, or if the virtual machine turns out to have a hole |
| reachable from a file | a damaged or hostile song could get there if a decoder has a fault, because decoders run without limits today |
| native app built into the image | an app that is part of the firmware itself. It runs with full access, so the firmware's maker has to trust it |
| original Hidizs firmware | a fault of the firmware or boot loader the player is sold with, not of MUNIX |
| hardware, or missing check: hardware | the chip has no protection for this, and no software can add it. The marks after it say who can get there |

A ⚠ stands where something can make a player or a card unusable.

Pages name the possible attacker by a letter and a number:

| Class | Who |
|---|---|
| K0 | nobody: bad luck, such as a power cut or a damaged card |
| K1 | whoever made a file on the card: a song, a cover, a font, a playlist |
| K2 | the maker of an app that runs in its limits |
| K3 | native code without limits, or a file or app that broke out of its limits |
| K4 | the computer or "charger" on the USB cable |
| K5 | somebody within Bluetooth range |
| K6 | somebody who holds the closed player |
| K7 | somebody who has opened the player |
| K8 | somebody who makes the firmware, the tools or the chips |

The attacker pages themselves, whose numbers begin with C11, belong to the kernel's long pages and follow with them.
