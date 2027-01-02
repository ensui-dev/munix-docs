# Take part

You don't need to know embedded development, and for much of it you don't need a player. Pick what fits what you have; each
has a small thing to start with. Everything happens on GitHub, so you need an account there.

## You have a browser
**Smallest useful thing: tell us where a page lost you.** Say which page, which sentence, and what you expected.
Open [an issue for these docs](https://github.com/ensui-dev/munix-docs/issues/new/choose). A question counts too: if the docs should have
answered it, that is a fault in the docs.

## You have a computer
**Smallest useful thing: give the player an odd file.** [Build it and run it in the emulator](getting_started.md) with a folder of
your own music, covers and playlists ([how](running_in_the_emulator.md#the-card-and-the-internal-storage)). If something plays wrong,
looks wrong or stops, open [an issue](https://github.com/ensui-dev/munix/issues/new/choose) and say what kind of file it was and which
program made it. Attach a file only if you may share it, never commercial music.

Then, if you like:
* write [a small app](first_app.md);
* write [a firmware of your own](../milestones/new-firmware.md), in a repository of its own; four commands make a first one that runs;
* fix a fault from [the list of known bugs](../milestones/bugs.md), with a test that fails without the fix.

## You have an AP30
**Smallest useful thing: run a test that takes five minutes.** [T17](../milestones/t17.md) shows the letters of every font in three sets of
colours. It needs no card, saves nothing, and nobody has run it on a player yet. What we need is three photos and the times on the screen.

> **Before you install anything:** it is at your own risk. Make a backup and learn the way back first:
> [backup](https://ap30.ensui.dev/guides/backup) and [recovery](https://ap30.ensui.dev/guides/recovery). You have to build the test image
> yourself, install it in place of the player's firmware, and restore the firmware afterwards.

Other tests that are waiting, with how long each takes and what it needs, are in
[the list of device tests](../milestones/device_queue.md). Report a result with the form
[The result of a test on a device](https://github.com/ensui-dev/munix/issues/new/choose). A test that fails is as useful as one that passes.
Take photos without serial numbers.

## You have another board with an RKNanoD
**Smallest useful thing: tell us what it is.** Open [an issue](https://github.com/ensui-dev/munix/issues/new/choose) with the name of the
device, what is printed on the chips, and photos of the board if it is open anyway. Cover serial numbers. MUNIX keeps what belongs to the
chip apart from what belongs to a board, so that others can follow the AP30, but so far it runs on no other board.

## Before you send a change
The rules are in one place per project, and they are short:
* [Contributing to MUNIX](https://github.com/ensui-dev/munix/blob/main/CONTRIBUTING.md): the kernel, apps, builder and tools
* [Contributing to these docs](../CONTRIBUTING.md)
* [Reporting a security problem](https://github.com/ensui-dev/munix/blob/main/SECURITY.md), privately if somebody could be harmed

For anything bigger than a small fix, open an issue before you write it. Memory is scarce on this chip, and it would be a pity to turn
finished work down for its size.
