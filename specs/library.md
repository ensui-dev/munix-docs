# Music library, favourites and playlists (MUNIX)

**Status, 2027-01-02: on in the player** (munix d66ecfd). Artists, albums, genres, all songs, favourites, playlists from
the card and the search work in ap30emu; the search has a screen since 2027-01-02 (Left at home). The host tests go to 100,000 songs. **The library has
run on one player with one card** and was measured there once, in an older version ([below](#one-measurement-on-a-player)). The index is one file in the hidden folder `.munix` on the card, written only while no
music plays. Nothing is written on the internal volume: the fallback described below is built but switched off until its
writes have passed their device test (D-017). The favourites are not in the index: they are in MUNIX's own area of the
internal flash, as before. Only the card's music is in the library; an index of the internal volume's own music is not
built yet. Decisions: D-040 (part of the alpha). It builds on the file service (D-037,
[storage.md](storage.md), The file service).

[host] is counted by the host tests, [emu] measured in ap30emu with the write times of one player's internal flash (M12b),
[est] an estimate. None of them replaces a measurement on the device.

## One measurement on a player
A trial version of 2026-12-29, one run, an exFAT card, no music playing:

| What | Result |
|---|---|
| Songs on the card | 342 |
| Time until the first lists were on the home screen | 3.4 s, of which about 1.8 s went into looking through the folders |
| Size of the index | one file of 8 MiB, its smallest size; it says nothing about the space per song |

The time was read from a film at 30 frames per second, counted from pulling the USB cable, without a restart. Since then the library
also reads the tags of M4A files and the length of Opus files, so the first reading can take longer now. The present version hasn't
been measured on a player.

## What it must do
| Need | Source |
|---|---|
| Artists, albums, genres, all songs, favourites, playlists; a jump to a letter | D-040 |
| Songs shown and sorted by their tags, the file name only as a fallback | owner feedback |
| An artist's albums by year | owner feedback |
| No stop at a few thousand songs or at 256 GB | owner feedback |
| No rebuild after a power cut, none "out of nowhere" | owner feedback |
| Favourites survive a card swap | F-001 |
| Music never stutters while the library works; lists scroll smoothly at any size | F-004 |

## Overview
```
      microSD                    library task (low priority)              who asks
 +------------------+   walk    +----------------------------+  rows   +--------------+
 | folders, files   |---------->| 1 walk  2 tags of new files|-------->| UI: lists    |
 +------------------+           | 3 sort  4 write other copy |  next   | player: next |
 | .munix/ index    |<--------->|                            |-------->|        track |
 +------------------+           +------^--------------^------+         +--------------+
                                       :              |
                       +---------------v---+   +------v------------+
                       | internal volume:  |   | MUNIX area,       |
                       | .munix/ index, if |   | internal flash:   |
                       | the card can't be |   | favourites        |
                       | written to        |   |                   |
                       +-------------------+   +-------------------+
```
* **The index belongs on the card:** it then goes along to another player or another MUNIX firmware.
  The internal volume is the fallback when the index can't be made or written on the card: write-protected, full, no gap
  large enough, or not ejected and not found safe.
* **A card that has an index on the internal volume already** stays with it until "Read card again". An index on the
  internal volume is deleted once the card's own was found good at a later start and the internal volume may be written to. Tried by host tests and in ap30emu, with
  power cuts, the card pulled out and cards swapped.
* On the internal volume the file is named after the card's serial number and size, so several cards keep theirs side by side.
* **Favourites** are in the MUNIX area (288 sectors), for all cards together.
* **Not yet:** the internal volume's own music. The favourites are one list across both.
* The index is a cache: losing it costs a new build, never data. Favourites are the user's data: they get the
  stronger rules.

## The index
### Storage
* One file a card, created once at its full size, contiguous, afterwards only overwritten in place. The FAT or bitmap and the
  directory are written that one time, so a power cut during an update can't damage them.
* **Its place is never remembered across a gap.** A computer can delete, move or defragment the file, and cards are
  swapped; writing to old sectors would then destroy music. After every mount, card change and release by a computer
  the file is looked up by name, and its size and its being in one piece are checked. The write handle dies with the
  volume's change counter. A file of the wrong size or in pieces is not written to: it is deleted and created again.
* **Create** makes `.munix/` too (the hidden folder, D-048) if it is missing. Its answers are cases of their own: done, no room, room but not in one
  piece, no free entry in the folder, not writable, not ejected (below), I/O error, volume gone.
  The new file's sectors hold whatever was there before: pieces of deleted files, which anyone would get who copies the
  file from the card (M-111 in the [bug list](../milestones/bugs.md)). So all of it is cleared, 8 sectors at a time and with the same turns as the index itself; a
  mark in its last sector, written after that, makes the file count. Stopped in between, by music or because the memory is wanted
  back, it goes on where it was; after a restart or a card change from the start. 8 MiB take about 3.4 s in ap30emu. A file with the mark
  of an earlier build is cleared once. Until the mark is there, after a power cut too, old pieces can still be in it.
* **What a power cut costs while the file is created or enlarged** (host-tested). The new file is made
  as `.munix/NEW.TMP` in steps and renamed when it is complete; an old one is renamed
  to that name and then deleted in steps. At every moment an entry names all clusters but one step's, and the
  next start that creates a file takes `NEW.TMP` away first. So a cut leaves at most this much space marked used that no
  file has; other files aren't touched:
  * FAT32: 128 clusters, **64 KiB on the player's internal volume** (512-byte clusters), 512 KiB on a card with clusters of 4 KiB;
  * exFAT: 1 MiB, or one cluster if that is more.

  It adds up, and the pieces lie scattered. In a simulation on a volume the size of the internal one, about 140 cuts, each
  while the file was being created, used up 5 MB, and then no gap of 8 MiB was left ("room but not in one piece"). A
  repair on a computer gives the space back. If the file's chain isn't as its entry says, nothing is freed: the
  library asks for that repair. Not covered: a disk that writes a sector by half can leave a mix of the two names.
* **A volume that a computer didn't eject** is marked by the computer, and its free space can't be trusted then: a new
  file could land on someone's music. So it is looked at first. It is written to only if every cluster in use is marked used
  and nothing else shares the library's own; otherwise nothing is created until the user has ejected or repaired it on a
  computer (also refused: a marked disk error, or folders more than 24 deep). For a card, the index then goes to the
  internal volume; if that can't take it either, the library says what is needed. The mark stays, and nothing is repaired. Folders and playback work either way, and an index that is there already can be read.
* It holds two copies and a scratch part for sorting. The copy with the highest valid sequence number counts. An
  update writes the other copy and its header last, after everything else was read back.
* After a cut each sector may be old, new, mixed or unreadable. Each block of 8 sectors has a CRC in the copy's block
  table, and the header has a CRC over itself and that table. A copy with a wrong header is not used. A block that
  fails later makes the copy invalid and starts a build.
* What the library reads from its index file is checked (M-124). What doesn't fit is thrown away and built anew.
* **A write is at most 8 sectors**, the most the flash driver takes in one command by default (option
  `soc-rknanod-mshc.write_max`; the player doesn't build with less). The sort and the finished lists use
  that size, other parts are written a sector at a time.
* **A format number** (`IX_VERSION`, 7 since the readings came in) is in the header. A copy of another version isn't read; the index is
  built anew once.

**Size.** The file is at least 8 MiB and grows in steps of 1 MiB with the number of songs (an eighth more than there are
now), up to 40 times that. Two copies take four fifths of it, the scratch space for sorting the rest.
| 20,000 songs in 2,268 folders, no playlists [host] | One copy |
|---|---|
| a folder an album | 1.97 MB |
| one folder in random order | 2.90 MB |

The smallest file holds 12,000 songs [host: with 3,798 artists and 7,569 albums]. If there isn't enough room for
the wanted size, a smaller file is made, and songs past its capacity stay reachable through Folders; the library says how
many it left out.

| Part of a copy | An entry |
|---|---|
| folders | 32 bytes: identity, signature, name hash, place, parent, first song |
| songs | 32 bytes, below |
| texts: titles, and names once each | up to 63 bytes, cut at a character |
| artists, albums, genres | 32 bytes: identity, text, first row, link; numbered in name order, then "unknown" |
| orders by title, artist, album, genre | 4 bytes a song each |
| artists with songs of their own; an artist's and a genre's albums | 2 and 8 bytes |
| letter tables | 38 entries for each of four lists |
| songs by file name's hash | 8 bytes a song; finds a favourite or the playing song |
| playlists, and their songs | 128 bytes a list, 4 bytes a song in it |

**Songs are numbered in the order the walk finds them**, folder by folder, and their titles are stored in that order.
Every list, All songs too, is an order table of song numbers.
* **The price:** a page of 12 rows is up to about 66 single-sector reads instead of two runs [host, 20,000 songs; artists 17, albums 51]. Music
  mostly lies in a folder an album, so in the lists of artists and albums neighbours usually share their sectors.
* **The gain:** records and texts are written once, front to back, while the tags are read. Numbering by title would
  have put 1.4 MB in order through a small buffer at every update that changes one title.

**Names of artists, albums and genres** are stored once each, but which names are the same is only known after
everything was read, and there is no RAM for a table of 2,000 names.
* While the tags are read, each kind has a small table in RAM of the names met last (by the 64-bit hash of the folded name). A
  name in it is used again; any other gets a new **name entry** and its text is written, even if it occurred long before.
* Afterwards the entries are sorted by name. Entries of the same name get the same **final number**, its place in the
  alphabet. So a name stored twice costs only its bytes.
* The orders by artist, album and genre are then sorts of numbers alone, in the 16 bytes of a sort key: the final numbers, year,
  disc and track, and the first letters of the file's name for songs without a number. Only names and titles are
  compared as text.

Songs have numbers up to 4,194,303; folders and each kind of name have 16 bits.

### Track record (32 bytes)
| Bytes | Field |
|---|---|
| 4 | name hash (`pg_name_hash`, the same identity as the browser, player and resume point) |
| 4 | file size |
| 4 | modification time as the file system stores it, compared for equality only; its seconds (5 bits) are replaced by the **sound**: sampling rate and channels |
| 4 | first cluster (30 bits; a hint, checked against the name before use), 2 bits of the title's place |
| 2 + 2 + 2 + 2 | folder, artist, album, genre number |
| 4 | title's place in the texts, in units of 4 bytes (22 bits with the two above), the file's format (4 bits), year - 1900 (8 bits, 0: unknown) |
| 2 | track (10 bits), disc (5 bits), and whether the file lies in one piece as exFAT marks it (1 bit): such a file has no chain in the FAT |
| 2 | length in seconds (0: unknown) |

### Songs that can't be played
The library lists **every** music file it knows by its name's ending, also AAC, OGG Vorbis, WMA, APE and AIFF, which the
player has no decoder for today, and files with a sampling rate or a number of channels that it can't play.
* The index stores only facts: the format and the sound. **Whether a song can be played is worked out when its row is
  read**, by the decoders of the firmware that runs. So a firmware with one decoder more or less needs no new index.
* A row says so with a flag and the reason: no decoder, or a rate or channels that can't be played. A title made of the
  file's name keeps its extension for these formats.
* A list that plays goes past them: 3,000 in a row take 0.2 s [emu]. `LIB_PLAY` from such a row is refused.

### Identities
Numbers change with every new copy, so nothing outside the library keeps them. An identity is 64 bits:
* **Folder:** 64-bit FNV-1a, continued from the parent folder's identity over `/` and the four bytes of the folder's
  name hash (`pg_name_hash` of the whole name). A volume's top folder has the FNV start value.
* **Song:** continued from its folder's identity over `F` and the four bytes of the song's name hash. The browser and
  the player can form both: a list's row carries the whole name's hash, although it shows a shortened name.
* **Artist, genre:** the hash of the folded name. **Album:** of album artist and name. **Playlist:** as a song.

From identity to row: the UI gives back the number it last had as a hint. If it is stale, the records are read through
once (about 640 KB at 20,000 songs, 0.1 s [est]); that happens only after a new copy.

### Knowing what changed
1. When a volume appears, its index is opened by the volume's serial number and size. If it is valid, the library can
   be used at once.
2. A walk through all folders then runs in the background. It reads directories only, no files. Each folder gets a
   signature over its entries (names, sizes, times and places).
3. All signatures equal: done, **nothing is written**. This is the normal start, also after a power cut.
4. Otherwise only files whose name, size or time differ have their tags read. The rest is taken from the old copy.
   Then the orders are sorted and the other copy is written.
5. **A build that was cut off goes on:** every 256 songs, and between the later steps, its state is saved in the scratch
   space. If the folders are still the same, the next start continues there, also after a power cut.
   What was saved counts only for the index version that wrote it.

**One new song costs a new sort of everything.** With 4,009 songs that takes about 12 s in the background [emu], and the
old lists stay usable. Merging only the changed songs into the old orders was considered and left out: 1 to 2 KB of
code [est] for a few seconds that nobody waits for. To be looked at again if the device is much slower.

**While a computer has the volume** (USB), the library lets go of it, as the browser and the player do. On release it
starts again at step 1.

The time is compared without its seconds. A tag edited with the size and the minute left unchanged is not
noticed; a manual "Update library" reads everything again.

### Time
4,009 songs, first build, with small invented files [emu]:
| | Until the lists are there |
|---|---|
| nothing playing | 21 s |
| FLAC 44.1 kHz / 16 bit playing from the card | under 90 s, no gaps |

Real files take longer to read: covers are skipped unread, but each file costs its own seeks. **Target: 60 s for a first
build of 5,000 songs with nothing playing.** Measurements on a device decide whether it holds.

| Songs [host] | Reads | Writes | Sectors written |
|---|---|---|---|
| 5,000 | 11,258 | 1,798 | 4,017 |
| 20,000 | 90,154 | 7,586 | 20,079 |
| 100,000 | 1,026,762 | 38,336 | 100,141 |

These are accesses to the index alone, for music in a folder an album.

### What the user sees meanwhile
A small status page (`lib_status`) tells the UI all of this without a call: the state, songs read, songs to read (0
until the walk knows), the change counters of the library and of the favourites, and the last problem's code.
* **Index valid:** the library as it was, usable at once. No message during the walk. When something changed, the lists
  change once, at the end, and keep the selected row by its identity.
* **No index:** the Library screen shows how many songs have been read so far. Folders and playback work.
  Lists appear when complete: a list that grows while it is used moves under the cursor.
* **A song that is gone** (index older than the card): skipped, as an unreadable file is today.
* **The index can be written neither on the card nor on the internal volume:** the library says what is needed. Lists that
  are there already stay usable.
* **Folders** stay as the way to the music when there is no index, and a track can show where it is stored.

Problem codes, one each: no room (with the MB needed), room but not in one piece, not writable, not ejected
from the computer, failed while writing, no free entry in the folder, the internal storage can't be used, songs left
out (the count), favourites full, a favourite not kept (stays set until it is kept, as it can come after the request has answered). "Nothing found" is a state of its own, apart from "not finished".

### Playing comes first
* The library runs in its own task below the player, the browser and the UI. It reads at most 8 sectors at a time and
  looks for waiting requests in between.
* **When it writes:** each write (at most 8 sectors) asks first for its turn at the device (D-050, [storage.md](storage.md) § Work that can wait):
  it begins only while the music has more sound in hand than the slowest write seen on this device needs. A turn that doesn't come within
  about a second, or can't come beside this song, shows on the status page as waiting for a pause. The index file itself is made
  or removed only while nothing plays; if music starts meanwhile, each of those writes waits for its turn, 1 s at most, as
  a change of the file system can't stop half-way.
* **To the card beside music** only with the option `library-task.card_beside_music`, off until [T33](../milestones/t33.md) has passed on the
  device. In ap30emu, on a card made to pause for 95 ms at every 18th write: 12 songs added to 4,010 took 94.8 s beside a FLAC of
  44.1 kHz and 94.6 s without; the music was the same to the sample after its fade-in as without any writing, and so was a WAV of
  192 kHz. There are no measurements from a device yet.
* **RAM:** the task's stack of 2.4 KB (784 bytes of it never used [emu]) and four sectors for the reader are its own. The
  work itself needs 16 KiB, which it **borrows** while it looks or builds and gives back when someone else wants them; the work is then broken off and
  goes on later from its last saved state.
* **Sorting** is a merge sort through the scratch space: 25 entries of 20 bytes a sector, the first 16 bytes of the name's place in
  the alphabet and the song's number. Once the songs are read, the memory for reading tags goes to the sort as well: 21
  sectors instead of 7, so fewer passes.
* **Names that begin alike** (more than about 16 letters the same) are not compared during the sort: a test had
  49,000 such comparisons for 20,000 names, with up to two reads each. The sort leaves them side by side in a group, and
  the group is put in order afterwards, reading each of its names once a pass.

## Order of the lists
* **Artists:** by album artist, else artist. Inside: albums by year (those without one last), then name; tracks by disc, then number, then
  file name.
* **Albums:** by name; albums of the same name but different album artists stay apart. Without an album artist, songs
  of one album name in one folder are one album ("Various artists" when the artists differ).
* **Genres:** by name, then as Artists, with only the songs of that genre; an album opened there is the whole album. **All songs:** by title.
* No title tag: the file name without its extension. No artist, album or genre: one "Unknown" row at the end. "Various artists" stands at its
  place in the alphabet.
* Letters compare without case, and Latin letters with accents next to their base letter. Kana (hiragana, katakana, half-width) sort
  by the plain kana: small, voiced and half-voiced ones count as the plain one, a long mark as the vowel in front of it. Only names
  equal so far are told apart by the marks: small, plain, voiced, half-voiced (after JIS X 4061 as others describe it; the standard
  itself wasn't read).
* **Japanese readings (since 2027-01-02).** A kanji's code says nothing about its place in the alphabet, but many files
  carry a name to sort by: ID3 TSOT, TSOP, TSOA, TSO2 (v2.2: TST, TSP, TSA, TS2), Vorbis TITLESORT, ARTISTSORT, ALBUMSORT,
  ALBUMARTISTSORT, M4A sonm, soar, soal, soaa. It counts only for a name with a kanji in it whose first letter is a kana or a kanji
  (brackets and signs in front are skipped, a digit isn't), and only if it begins with a kana. So "24..." stays under #, "Love ..."
  under L. The list shows the name as it is. Other kanji names sort by code. It has run in host tests and ap30emu, not on a player.
  * Stored in the texts right behind its name, with a first byte of 1, so no record changes; at most 15 kana of it.
  * Files that disagree about a name: the reading that sorts first, and any is better than none. An update keeps the one it has.
  * Before entries are changed for that, the saved state is dropped: a cut in the sorting that follows then costs the reading of all
    tags again. Only with files that disagree.
  * Search finds a name by either text, once.
* **Favourites:** the newest first. **A text that is too long** is cut at a character and ends with "…", within its size.
* **Letter jump:** a table per list with the first row of each of #, A to Z, the ten kana rows, and "other" (38 entries),
  given whole in one call. Lists in another order (an artist's albums, an album's songs) have none.

The tag reader gives album artist, genre, disc number and longer texts for the index (64 bytes a text), also from Opus,
DSF and M4A files. An Opus song's length is read from the file's last page, an M4A file's from its header. APE tags and DSDIFF are not read.

## Favourites
### Identity
A favourite is a file, known by several features, not by its place on the card. Record (32 bytes):
| Bytes | Field |
|---|---|
| 8 | the song's identity (above) |
| 4 | name hash |
| 4 | file size |
| 4 | the volume's serial number |
| 4 | order (a counter when added) |
| 8 | flags and reserve, zero |

Two files are the same song when one of these holds:
1. the same path and size, on any volume (card reformatted, files copied back);
2. the same path on the same volume (tags edited, so the size changed);
3. the same name and size on the same volume (file moved to another folder; a copy in two folders is one song).

Removing a favourite removes every record that is this song.

**A favourite is never removed because its file wasn't found**; only the user removes one. The list shows those whose
volume is there. At 2,048 the player refuses a new one and says so.

### Storage: 288 sectors in two halves
| Sectors of a half | Content |
|---|---|
| 0 | header: magic, version, sequence, count, CRC over the records, CRC over the header |
| 1-128 | up to 2,048 records |
| 129-143 | change log: 15 sectors, one change each (add or remove, the record, the half's sequence, a number, CRC) |

* **Change:** one log sector is written and read back. One that reads back wrong is skipped and the next one used.
* **Log running full** (11 of 15 sectors, so that four changes still find room): the whole list goes into the other
  half: its old header is cleared first, then the records are written and read back, then the log is emptied, then
  comes the header with a new sequence. A change that arrives meanwhile goes into the old half's log first, and the
  move starts again later.
* **The other half can't be read at the start:** it may hold a later list and be readable again next time. So the next
  change goes into it as a whole new list, not into the log of the older one.
* **An empty log is really emptied:** before the header is written, the half's 15 log sectors are overwritten with zeros
  and read back; one that can't be cleared is marked unusable in the header. The new sequence is also higher than any
  found in a valid header or log entry of either half. Without this, a half whose header was lost could later get the
  same sequence again, and its old log entries would count as new changes.
* **Start:** the half with the highest valid header counts, plus its valid log entries in order. An unreadable or
  mixed log sector is one lost change at most. If a half fails, the other one still holds the state before the last
  15 changes or so, complete with its own log.
* **Looking one up:** no table in RAM (2,048 records are 64 KB). The records in use are read through once for a whole
  page of rows, and once for each new track; the log's changes are kept in RAM (15 × 32 bytes).
* **Dirty flash:** old bytes never pass magic and CRC. No valid half: an empty list.
* **A newer version than ours:** read-only, as the settings store.
* **Errors:** `AREA_EIO`: the change stays in RAM and is tried again later. `AREA_ENONE`: the change stays in RAM and
  the UI says that it isn't kept. `AREA_ERANGE`: a bug, logged.
* While the player plays from the internal volume, a write waits until its input buffer is full: the flash serves
  requests in turn.
* **Who writes:** the task that saves the settings, when it would save them too (0.4 s without a key or wheel step, 3 s
  at the latest). One call writes at most one sector and reads it back. A write takes up to 95 ms now and then [AP30,
  M12b]. Looking songs up (up to 128 sectors) belongs in the browser's task.
* **Before switching off** what waits is written, as a rule one sector a change; a move under way is given up, which
  is safe.

Marking favourites needs neither the index nor the file service: the player and the browser do it in an image without a
library too.

### The list
* It shows the favourites marked on this card, the newest first, also when their file isn't found: such a row can be
  removed, not played. It also shows those whose file lies at the same place with the same size here (a card copied
  to another).
* Which records those are is worked out once for each state of the store and of the library, a bit a record.
* **A list that plays keeps still:** a song marked meanwhile is not added to it.

## Playlists
Read-only, a part of their own that a firmware can leave out.
* The `.m3u` and `.m3u8` files on the card are lists of the library, by name, at most 256. They are read when the library is.
* **An entry is the song at its path**, relative or from the volume's root, with `/` or `\`. Paths an Android player wrote
  (`/storage/1A2B-3C4D/Music/...`) are taken from the card's top. If there is no song at the path, it is the song with
  that file name in a folder of that name, if there is only one. Other entries are left out, also when more than 32 folders
  have that name; so are playlist files over 4 MB or in UTF-16.
* With 4,010 songs, three lists, one of them of 2,000 songs, add 3 s to the 21 s of a first reading [emu].
* **Later:** creating and changing playlists on the player. That needs growing files on the card, a later kind of
  write (D-017).

## Search
A part of its own too. Left at home opens its screen ([B-20](../milestones/ui_backlog.md)); it has run in ap30emu, not on a player.
* It finds songs by title, and artists and albums, with the typed letters **anywhere** in their name, not genres and not the made-up "Various artists". Case, accents, spaces and
  signs don't count, and kana are alike with and without their marks.
* It needs no table of its own: a request reads through a part of the library and says where the next one goes on. So
  it can come back with few rows or none and still have more. Hits come folder by folder, not by name; an artist or
  album comes at the song that first brought its name.
* **Two groups** (since 2027-01-02): `LIB_S_BEGINS` gives the names with a word that begins with the letters, in the name or in its
  reading, `LIB_S_WITHIN` the others that have them; neither or both: all. A word begins after a space or a sign, not after an
  apostrophe in a word (It's). The screen shows the first group first. Each group is a pass of its own over the texts. A
  player from before the groups takes no notice of them and gives all each time. Run in host tests and ap30emu, not on a player.
* With 4,010 songs, 12 hits come after 31 to 222 ms, and a search without any takes 0.2 s [emu, before the groups].

## Playing from the library
The player's queue has a **source**: a folder, or a library list.
"Next" asks the source early enough for the gapless join. Shuffle and repeat work on the source.

**Who reads the list: the player, in its own task**, as it reads folders today. The reader is plain code without state
of its own: the caller gives it the volume, a sector buffer and the list. So nothing is handed from task to task, and
no task waits for another.

1. `LIB_PLAY` gives the player the list, the row and the low word of the song's identity. The player keeps the source
   by **identities**: kind of list, identities of its artist, album, genre or playlist, the song's identity and row.
2. It fills its track table with a chunk of the list around that row, as a chunk of a folder. A record has all it
   needs: first cluster, size, format, one piece or not, name hash. The table's 16 bytes an entry stay.
3. Near a chunk's end it loads the next one early, with the current song in it (`early_chunk`, as in large folders).
   A list needs up to one read a song, so its chunks are smaller than a folder's (32 [est]) and read in steps between two
   feeds; songs of one folder mostly lie side by side and share their sectors.
4. **Is the hint still right?** Once the walk has found the song's folder unchanged, its first cluster is used as it
   is. Before that the song is looked up by its name hash in its folder, one pass through that folder. A song that is
   gone is skipped, as an unreadable file is today.
5. **The library changes while the list plays:** what is in the track table plays on. For the next chunk the player
   finds the artist, album, genre or playlist and the current song again by their identities, and goes on from the
   song's new row. If the song is gone from the list, it goes on from the old row number, or the list's last row if
   that is smaller. If the whole list is gone, playback ends after the songs in the table.
6. **A copy is written over while someone reads it:** each copy has a counter in RAM that the library's task moves
   before its first write there. A reader compares it before each read and again after it, before it uses a byte, and
   starts again with the new copy when it moved. Nobody has to wait for a reader, not even for a player paused for days.

**What the rest of the system sees:**
* `pl_status`: `track` and `tracks` are the place in the list and its length. `folder` and `folder_id` stay those of the
  song's own folder, so Folders marks it as today. New: the source's kind, and the song's identity.
* `PL_WHERE` answers with the song's own folder, from the index's folder table: "Show in Folders" works from any list.
* **Resume point:** folder and song as today, and with them the source (kind, identities, row). At a start the song is
  found by folder and name first, so it can play before the index is open; the source is taken up again when the
  index is ready. If the list no longer exists, the song's folder is the source.
  When the card has to be read anew, that takes longer, and the end of a song, Next and Previous go on in the folder
  meanwhile: the source is then taken up with the song playing by the time the index is ready, if the list has it, and
  until then it is stored with that song. After a change of card it is taken up only for the very song that was kept.
  What the user opens meanwhile ends the source.
  At a start the source counts only when its song is the resume point's: an older firmware moves the resume point on and leaves
  the source behind. The volume is the resume point's too (which counts 0 internal, 1 microSD).
  The source is a settings key of its own (0x0122), 28 bytes, so an older firmware keeps it without knowing it: u8 kind of list,
  u8 zero, u16 row, then three identities of 8 bytes (what the list was opened from, the second one of
  `LIB_L_GENRE_ALBUMS`' kind or zero, the song), little-endian. No source: the key is absent or its kind is 0.

## Interface
| Request | Answer |
|---|---|
| `LIB_STATUS` | the status page: state, counts, songs left out, folders that couldn't be read |
| `LIB_LIST` | up to 12 rows from a position of a list |
| `LIB_FIND` | the row of an identity in a list |
| `LIB_LETTERS` | the list's letter table |
| `LIB_PLAY` | plays a list from a row: also playlists and favourites |
| `LIB_FAV` | asks, adds or removes a favourite by its row in a list |
| `LIB_UPDATE` | reads everything again |
| `LIB_SEARCH` | up to 12 rows that match a text, and where to go on |
| `BRS_FAV`, `BRS_FAVS` | favourites, built first: below |

* **A song is named** in one of three ways: the one playing, a row of the browser's open folder (its name hash), or an
  identity.
* **A row:** kind, identity, number, text, second text, songs in it, a song's length, an album's year, flags
  (favourite, playing, file missing, can't be played and why).
* **Target for a page of 12 rows:** 50 ms while music plays. A list of songs may need up to about 66 single reads (above). Whether 50 ms can be kept is open. To be measured.
* **The header:** `munix/svc_library.h`, requests 48 to 55. They go to the browser's service, `LIB_PLAY` to the
  player's. Asking and reading need the browser's permission; what changes something (`LIB_FAV` and `BRS_FAV` with add
  or remove, `LIB_UPDATE`) needs the player's as well, since other people's apps can have the first.
* **`lib_status` has two writers**, the browser's task (favourites) and the library's (volumes): each writes inside a
  short critical section. A new event, `APP_EV_LIBRARY`, comes with its `c_state`.

### Favourites' requests (step 1; agreed with the base and the UI)
They need no index and belong to the browser's service, whose task reads the store.
| Request | Asks | Answers |
|---|---|---|
| `BRS_FAV` = 10 | w1 = 0 the playing song, 1 a row of the open folder; w2 = the row; w3 = 0 ask, 1 add, 2 remove; w4 = what the caller saw: `c_track`, or the row's name hash | w1 = it is a favourite now; w2 = 0 no problem, 1 full, 2 busy (four changes wait; the user tries again), 3 can't be read now, 4 done, but not kept after switching off |
| `BRS_FAVS` = 11 | w1 = the first row, w2 = how many (at most 12) | w1 = a bit a row; w2 = the rows answered |

* An image without favourites answers `SYS_EINVAL` to both, before anything else is checked (the session, w4): a UI
  asks once at its start and leaves the menu's row and the marks out. The playing song needs no session, a row does.
* When w4 no longer fits, the answer is `SYS_ESTATE` and nothing changes: the song may have moved on between the menu
  and the press. A folder's row is never a favourite; adding one is `SYS_EINVAL`.
* No "switch": the UI sends the opposite of what it shows, so a repeated press can't undo itself.
* `BRS_FAVS` crosses a chunk's border by itself. It answers apart from `BRS_READ`, so a list draws first and its marks
  follow. A waiting lookup of the playing song shares its pass through the store.
* `pl_status` gains at its end: `fav` (bit 0 the playing song is a favourite, 1 a change isn't kept yet, 2 it
  can't be kept in this run, 3 not known yet, from a new track until its lookup), `c_fav`, a counter that moves with
  `fav` and with every change to the list, and `file_hash`, the playing file's name hash, as a folder's row has it.

## Order of work
| Step | State |
|---|---|
| 1. Favourites' store, `BRS_FAV` and `BRS_FAVS` | on main; host tests with power cuts, ap30emu |
| 2. Tags: album artist, genre, disc | on main; host tests, fuzzing |
| 3. Index format, walk, sort, reader | on main; host tests up to 100,000 songs, with power cuts |
| 4. Index file on the card or the internal volume | on the card: on in the player since 2027-01-01; on the internal volume: on main, switched off. Both in ap30emu. **Next: device tests of its writes** |
| 5. Player source, `LIB_*`, favourites' list, songs that can't be played | on main; gapless in ap30emu |
| 6. Screens | the UI's; first ones on main |
| 7. Playlists, read-only; search | on in the player since 2027-01-01; the search's screen since 2027-01-02 |

## Open
1. Should "The" at the start of a name be ignored in sorting? Proposed: no, a setting later if asked for.
2. A walk on every start costs battery and card time. If it takes more than a few seconds on a full card, a cheap sign
   for "this card wasn't changed elsewhere" is wanted; none is known that is reliable for both FAT32 and exFAT.
3. How long the internal flash takes for a write of 8 sectors, and whether music from the internal volume plays on
   beside them: ap30emu counts the same time for 1 and for 8 sectors. [T28](../milestones/t28.md) measures the first.
4. Covers in album lists (small pictures in the index) are left out of the first version.
5. CUE sheets: not in the first version.
6. **Writing to the card** has to pass its device test. On exFAT a power cut while the file is made can cost up to 1 MiB of space (above).
7. **The internal volume's music** in the library: not built yet.
