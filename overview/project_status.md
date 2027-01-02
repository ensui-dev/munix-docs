# Where MUNIX stands

In plain words, for AP30 owners who found this site. State of 2 January 2027.

**[namix](https://namix.ensui.dev), the AP30 player built with MUNIX, is not ready to install.** You can make a firmware file of it [in your browser](https://munix.ensui.dev/builder)
and [try it in an emulator](https://munix.ensui.dev/try) on your computer. Please don't put that file on a player yet: there is no
release, no installer and no guide for it, and the file can contain changes that have never run on a real AP30. MUNIX is the
kernel project underneath; namix is the player made with it, and its firmware is called namixOS. Both are written from scratch, and
the player already works on the developer's own AP30. It still lacks things
that most people need every day, and a mistake while installing it can leave a player that does not start.

## What works today

Earlier versions have been in daily use on one AP30 since 26 December 2026. The version that the [builder page](https://munix.ensui.dev/builder) offered on the morning of 2 January (munix `99bdcd4`)
has run on that player, and its user reports that it seems to work well. They tried it in general use, without a test list and without apps, on one player with one card.
Favourites, the search and different formats worked fine with the versions of that day, they report.
What the player does:

* plays WAV, FLAC, MP3, DSD and Opus from the microSD card and the internal storage, without gaps between tracks (the formal test runs are still to be done; rare exceptions are in the
  [bug list](../milestones/bugs.md));
* browses folders, shows covers and track information;
* an equaliser, two colourings, text sizes, and a choice of what the keys do;
* keeps its settings and its place in the music when it is switched off;
* a computer can read the card and the internal storage over USB, but not write to them.

The player has a look of its own in two colourings, blue and pale. It has been in use on one player since 28 December 2026. The last
line of each screen names the keys that do something there. The player doesn't use theme files, and Left doesn't go back in
lists; the Back key does.

**New since 1 January 2027:**

* **The music library is on:** artists, albums, songs, genres, the playlists (`.m3u`, `.m3u8`) on the card and your favourites. Its list is one file in
  the hidden folder `.munix` on the card; your music is only read. It is now built with few songs by many different artists too; before, that failed. Music on the internal storage plays from Folders. Test
  versions with the library have run on one player with one card, most recently on 2 January: the list was built, was there again at a later start, and songs could be
  chosen and played. In a test version the card was pulled out three times, twice while the library was being read: each time the player
  found it again when it was back, and the library was ready again. Other cards have not been tried on a player.
* **Apps from the card:** a page lists the apps that lie as files on the card or the internal storage. Only apps for the built-in
  interpreter can start from there. Native apps have to be checked by the kernel first, and that check is still switched off. On 2 January a game for the
  interpreter ran from the card on a player, and a native version of it, which had not been checked, was refused.
  New: Left on an app shows what it uses, where it is stored, its version and its size. That has been tried in the emulator only.
  Such apps now run about twice as fast as before: a step of Snake with its drawing takes about a quarter of a millisecond at 200 MHz, measured on an AP30
  ([T47](../milestones/t47.md)). The player's image with the faster version has run in the emulator only.
* **Start and power-off screen:** it shows the name namix. Checked in the emulator; on a player nobody has reported on it separately.
* **Volume:** no start is louder than level 81 of 100, and after a crash or a loss of power the player waits for Play.
* **FLAC and the equaliser:** FLAC is decoded faster, and the bass bands of the equaliser add much less noise of their own. The
  equaliser has up to two bands for DSD64, none for DSD128, and one band for stereo FLAC with more than 16 bits above 96 kHz. FLAC now uses a filter built into the chip. The filter
  passed its own test on a player, and it's on in the versions that ran there on 2 January; how the heaviest files do with it hasn't been noted.
* **Bluetooth:** music on wireless headphones or a speaker, with its own screen in the settings and a volume of its own, never above level 81. Test versions of
  the player have been tried on a device with one speaker: it connects and plays music. Connecting during a song moves the music to the speaker; after a disconnect it pauses, and Play goes on by cable.
  Known problems: after the first connection the sound may stay on the cable (disconnecting and connecting again helped), and the sound paused briefly twice, for a reason we don't know yet. Once "No card." appeared after a disconnect.
  Play/pause on the speaker itself works. Its next and previous keys reach the player; they were the wrong way round, and whether the correction is right hasn't been checked. Headphones haven't been tried.
* **Music at 176.4 kHz** plays at its right speed again; by calculation, an earlier version of 1 January played it about twice as fast. The right speed was measured on a player with a
  [test program](../milestones/m7b.md).
* **DSD128** plays without dropouts. This was measured on a player with a [test program](../milestones/m12a.md).
* **After a hang** the player restarts by itself, and it now switches the headphone amplifier off first, so that the restart should not
  be heard. Tried in the emulator only.

Known faults are in the [bug list](../milestones/bugs.md); more about this version is on [the player's page](../milestones/ap30-player.md).

## What is missing

These come before the player's first test release ("alpha"):

* the library's full test on a player, step by step, favourites and the search (Left at home) included;
* copying music over USB (today the card goes into a card reader);
* AAC files (`.m4a`): the library lists them with "Can't play";
* the rest of Bluetooth's tests on a player (headphones, next and previous with a speaker's keys, range, battery life), and use as a USB sound card;
* an updater that goes back to the old version by itself when a new one fails;
* a way into the recovery mode from the computer that needs no administrator rights there. The way itself works: with the cable in and the player running, no button is needed
  ([how it was found](https://ap30re.ensui.dev/experiments/loader_entry)). A player that doesn't start still needs the buttons;
* two things in [the builder](https://munix.ensui.dev/builder): adding parts that a firmware doesn't have, and choosing by what you need.
  Leaving parts out works, in the browser and [on the command line](../milestones/builder.md);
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
| to see MUNIX without any risk | make a file [in your browser](https://munix.ensui.dev/builder) and [run it in the emulator](https://munix.ensui.dev/try) |
| to see how namix looks and works | [namix.ensui.dev](https://namix.ensui.dev), with a player to try in the browser |
| to build it from the source yourself | [Getting started](getting_started.md) |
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
