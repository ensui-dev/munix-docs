# Where MUNIX stands

In plain words, for AP30 owners who found this site. State of 28 December 2026.

**The AP30 player built with MUNIX is not ready to install.** There is no download, no installer and no release. MUNIX is the
kernel project underneath; the player is a firmware made with it and will get its own name. Both are written from scratch, and
the player already works on the developer's own AP30. It still lacks things
that most people need every day, and a mistake while installing it can leave a player that does not start.

## What works today

On one AP30, in daily use since 26 December 2026:

* plays WAV, FLAC, MP3, DSD and Opus from the microSD card and the internal storage, without gaps between tracks (the formal test runs are still to be done; rare exceptions are in the
  [bug list](../milestones/bugs.md));
* browses folders, shows covers and track information;
* an equaliser, themes, text sizes, and a choice of what the keys do;
* keeps its settings and its place in the music when it is switched off;
* a computer can read the card and the internal storage over USB, but not write to them.

**New in the source since 28 December 2026, so far only run in the emulator:** the player has a look of its own in two
colourings, blue and pale, instead of the themes it had before. The last line of each screen names the keys that do something
there. Theme files don't work with this look, and Left no longer goes back in lists; the Back key does.

**Also new, and also only run in the emulator:** a home screen can open apps that lie as files on the card, and comes back when they
end. Only a test image, [T29](../milestones/t29.md), does this so far; the player doesn't yet.

## What is missing

These come before the player's first test release ("alpha"):

* the music library: artists, albums, search and playlists. Its screens, without search, and the part that sorts the music
  for them are written and have run in the emulator with up to 20,000 songs. It is still switched off, so the player shows
  "Not in this version" there: it has to write to the internal storage, and that is tried on a player first. A test image for it, [T30](../milestones/t30.md),
  is ready but has only run in the emulator; it puts the files on the internal storage at risk, so its page starts with two copies. Search and playlists are still missing;
* favourites: in the newest source you can mark the playing track in the track menu, and it stays marked after a restart. This has
  run in the emulator only, not on a player yet. The list of your favourites is written too and is switched on together with the
  library;
* copying music over USB (today the card goes into a card reader);
* AAC files (`.m4a`);
* Bluetooth, and use as a USB sound card;
* an updater that goes back to the old version by itself when a new one fails;
* a way into the recovery mode from the computer, without holding buttons;
* a build tool for choosing the parts you want. [The builder](../milestones/builder.md) can already leave parts out of a firmware, on
  the command line; adding parts is still missing, and a version in the browser is planned;
* an install and recovery guide;
* the device tests that are still open, and a two-hour test of the alpha itself in mixed use.

The exact list, with the state of every point: [Releases](../milestones/releases.md). There is no date.

## Who gets the first versions

The player's alpha is for the developer and a few people who know the recovery path. The beta after it is for more testers. A version for
everyone comes only when it has been used for longer, and when updates have proved that they can fail without harm.

## What can I do now?

| You want | Look here |
|---|---|
| help with your AP30 and its official firmware | [ap30.ensui.dev](https://ap30.ensui.dev) |
| to see MUNIX without any risk | build it and run it on your computer: [Getting started](getting_started.md) |
| to see other firmware for the AP30, made by others | [community projects](https://ap30.ensui.dev/related/community_projects). The same care applies: a backup and a practised way back first |
| to report something or help | [the project on GitHub](https://github.com/ensui-dev/munix) |

## Questions

**Will it cost anything?** No. It is free software; see the [licence](README.md#licence).

**Is it from Hidizs?** No. MUNIX is not connected to Hidizs or Rockchip, and they do not support it.

**Will it run on other players?** The design allows for other players with the same chip. The Snowsky Echo Mini is the next
candidate; that is planned, not done.

**Can the official firmware come back afterwards?** Yes. The firmware on the player is saved before each installation, and it can be put back through the player's own boot
loader, which MUNIX does not touch today. That has been done after many test runs. It takes a computer and the
[recovery procedure](https://ap30.ensui.dev/guides/recovery), which is not a beginner's task.
