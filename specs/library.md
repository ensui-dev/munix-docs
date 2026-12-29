# Music library, favourites and playlists (MUNIX)

**Status, 2026-12-28: a design agreed with the base and the UI on 2026-12-27; its first version is built and switched off.**
On MUNIX's main branch: the index, the service behind the library's screens, the player's source for its lists, the screens,
the favourites' store, their list, and Favourite in the track menu for the playing song. Tried in ap30emu with up to 20,000 songs and with
power cuts; there are no measurements from a device yet. It stays off until writing to a volume has been tried on one ([T30](../milestones/t30.md): its first run on a player stopped before the first write). Playlists
(`.m3u` and `.m3u8`, read only) and the search are in the source since then, tried in ap30emu; the search has no screen yet. This page is the design; the code may differ from it in places. Decisions: D-040 (part of the alpha), D-017 (each kind of write passes
on the device before the next). It builds on the file service (D-037, [storage.md](storage.md), The file service).
Every size and time marked [est] is an estimate and has to be measured.

For now the index is kept on the internal storage (see [Releases](../milestones/releases.md), A-9).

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
 card or internal volume          library task (low priority)              who asks
 +------------------+   walk    +----------------------------+  rows   +--------------+
 | folders, files   |---------->| 1 walk  2 tags of new files|-------->| UI: lists    |
 +------------------+           | 3 sort  4 write other copy |  next   | player: next |
 | .munix/ index    |<--------->|                            |-------->|        track |
 +------------------+           +-------------+--------------+         +--------------+
                                              | favourites
                                +-------------v--------------+
                                | MUNIX area, internal flash |
                                +----------------------------+
```
* The **card's index** is a file in `.munix/` on that card: each card brings its own.
* The **internal volume's index** is in the MUNIX area: 256 sectors for two copies, and 128 for sorting (area sectors
  416-799).
* **Favourites** are in the MUNIX area (288 sectors), for all cards together.
* **Card and internal volume stay two libraries:** every request names a volume, and the UI offers the choice as
  Folders does. A merged one would need its own orders, written again whenever either side changes; the internal
  volume holds a few hundred songs at most, so the first version leaves it out. Favourites are one list across both.
* The index is a cache: losing it costs a new build, never data. Favourites are the user's data: they get the
  stronger rules.

## The index
### Storage
* One file, created once at its full size, contiguous, afterwards only overwritten in place. The FAT or bitmap and the
  directory are written that one time, so a power cut during an update can't damage them.
* **Its place is never remembered across a gap.** A computer can delete, move or defragment the file, and cards are
  swapped; writing to old sectors would then destroy music. After every mount, card change and release by a computer
  the file is looked up by name, and its size and its being in one piece are checked. The write handle dies with the
  volume's change counter. A file of the wrong size or in pieces is not written to: it is deleted and created again.
* **Create** makes `.munix/` too if it is missing. Its answers are cases of their own: done, no room, room but not in one
  piece (an old, full card), no free entry in the folder, not writable, not ejected (below), I/O error, volume gone.
  The new file's sectors hold whatever was there before, so only magic and CRC count.
* **A card pulled out of a computer without ejecting it** is marked by the computer. Its free space can't be trusted
  then, so a new file could land on someone's music: nothing is created until the user has ejected or repaired it on a
  computer. Folders and playback work, and an index that is there already can be read.
* It holds two copies and a scratch part for sorting. The copy with the highest valid sequence number counts. An
  update writes the other copy and its header last, after everything else was read back.
* After a cut each sector may be old, new, mixed or unreadable. Each block of 8 sectors has a CRC in the copy's block
  table, and the header has a CRC over itself and that table. A copy with a wrong header is not used. A block that
  fails later makes the copy invalid and starts a build.

Size at 20,000 tracks [est]:
| Part of one copy | Per item | Size |
|---|---|---|
| Track records | 32 bytes | 640 KB |
| Texts (title, and artist / album / genre once each), up to 63 bytes, cut at a character | about 40 bytes a track | 800 KB |
| Orders: artist, album, genre | 2 bytes a track each | 120 KB |
| Folders (parent, name, signature) | about 64 bytes | 130 KB at 2,000 folders |
| Artist, album and genre tables | 16 bytes | 100 KB |
| **One copy** | | **about 1.8 MB** |
| **File: two copies and 0.4 MB scratch** | | **4 MiB** |

**Tracks are numbered in title order**, and their titles are stored in that order. So a page of All songs is one run of
records and one run of texts, and needs no order table. Artists, albums and genres are numbered in name order likewise.

Track numbers are 16 bits, so the format goes to 65,535 tracks with a larger file. Songs past the file's capacity stay
reachable through Folders, and the library says how many it left out.

### Track record (32 bytes)
| Bytes | Field |
|---|---|
| 4 | name hash (`pg_name_hash`, the same identity as the browser, player and resume point) |
| 4 | file size |
| 4 | modification time as the file system stores it |
| 4 | first cluster (a hint, checked against the name before use) |
| 2 + 2 + 2 + 2 | folder, artist, album, genre number |
| 3 | title's place in the texts, in units of 4 bytes (20 bits), and the file's format (4 bits) |
| 1 | year - 1900 (0: unknown) |
| 2 | disc (5 bits), track (10 bits), and whether the file lies in one piece as exFAT marks it (1 bit): such a file has no chain in the FAT |
| 2 | length in seconds (0: unknown), from `tags_format()` |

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
   signature over its entries (name hash, size, time).
3. All signatures equal: done, **nothing is written**. This is the normal start, also after a power cut.
4. Otherwise only files whose name, size or time differ have their tags read. The rest is copied from the old copy.
   Then the orders are sorted and the other copy is written.

**While a computer has the volume** (USB), the library lets go of it, as the browser and the player do. On release it
starts again at step 1.

A tag edited with both the size and the time left unchanged is not noticed; a manual "Update library" reads
everything again.

### Time
| Step | 5,000 songs [est] | Basis |
|---|---|---|
| Index valid: first list on screen | under 0.2 s after the card is ready | a header and one page |
| Walk | 1 to 3 s | about 2,000 directory sectors, 8 at a time, plus one seek a folder |
| Tags, first build | 25 to 50 s | 5 to 10 ms a file; large covers are skipped unread |
| Sort and write | 5 to 10 s | about 0.5 MB written |
| **First build in all** | **about 30 to 65 s, longer while music plays** | |

Target: 60 s for a first build of 5,000 songs with nothing playing. The first device run decides whether it holds.

### What the user sees meanwhile
A small status page (`lib_status`) tells the UI all of this without a call: the state, songs read, songs to read (0
until the walk knows), the change counters of the library and of the favourites, and the last problem's code.
* **Index valid:** the library as it was, usable at once. No message during the walk. When something changed, the lists
  change once, at the end, and keep the selected row by its identity.
* **No index:** the Library screen shows how many songs have been read so far. Folders and playback work normally.
  Lists appear when complete: a list that grows while it is used moves under the cursor.
* **A song that is gone** (index older than the card): skipped, as an unreadable file is today.
* **Card full or not writable:** Library says what is needed, Folders work as today. It doesn't retry until the card
  is inserted again or the user asks.

Problem codes, one each: no room (with the MB needed), room but not in one piece, card not writable, card not ejected
from the computer, card failed while writing, songs left out (the count), favourites full, a favourite not kept (stays
set until it is kept, as it can come after the request has answered). "Nothing found" is a state of its own, apart from "not finished".

### Playing comes first
* The library runs in its own task below the player, the browser and the UI. It reads at most 8 sectors at a time and
  looks for waiting requests in between.
* While music plays from the same card, it works only when the player's input buffer is well filled. A card may stay
  busy after a write for up to 250 ms or more, so index writes while playing from that card wait until this has been
  measured; until then they happen when playback is paused or stopped, or from the internal volume.
* **RAM**, in buffers the product names (agreed with the base; places in the AP30 player of 2026-12-27):

  | Part | Size | Where |
  |---|---|---|
  | Favourites: store 1,704 bytes, and the requests' buffers | about 2.2 KB | PMU-SRAM, the hole at 0x03093B00-0x03094CFF |
  | Library task's stack | 1.5 KB [est] | the rest of that hole |
  | Sector buffer (DMA) 4 KB, sort state 2 KB, reader and page 0.5 KB | 6.5 KB [est] | SYSRAM1, 0x03082000-0x03083FFF, once the code's size is known |

  The sector buffer's size is one constant and may go down to 1 KB, for a slower first build. The view of a volume
  (`fs_vol`, about 4.1 KB) is the file service's, one for all: the index is built on that service, not before it.
* Sorting is a merge sort through the scratch part, for the card and for the internal volume.

## Order of the lists
* **Artists:** by album artist, else artist. Inside: albums by year (those without one last), then name; tracks by disc, then number, then
  file name.
* **Albums:** by name; albums of the same name but different album artists stay apart. Without an album artist, songs
  of one album name in one folder are one album ("Various artists" when the artists differ).
* **Genres:** by name, then as Artists, with only the songs of that genre; an album opened there is the whole album. **All songs:** by title.
* No title tag: the file name without its extension. No artist, album or genre: one "Unknown" row at the end. "Various artists" stands at its
  place in the alphabet.
* Letters compare without case, and Latin letters with accents next to their base letter. Kana sort in their code
  order, kanji by code: the tags carry no readings, so a true Japanese order isn't possible.
* **Favourites:** the newest first. **A text that is too long** is cut at a character and ends with "…", within its size.
* **Letter jump:** a table per list with the first row of each of #, A to Z, the ten kana rows, and "other" (38 entries),
  given whole in one call. Lists in another order (an artist's albums, an album's songs) have none.

`tags.c` gives album artist, genre, disc number and longer texts for the index (`tags_read_lib()`, 64 bytes a text),
also from Opus and DSF files: written and host-tested, in no image yet. APE tags and DSDIFF are not read.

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

Favourites need neither the index nor the file service, so they can be built first. Until the index exists, the player
and browser can mark favourites and toggle them; the Favourites list needs the walk to find the files.

## Playlists
* **First:** `.m3u` and `.m3u8` files on the volume are listed and played. Paths may be relative or from the volume's
  root, with `/` or `\`; a drive letter is dropped. Entries that aren't found are skipped, and the count is shown.
* **Later:** creating and changing playlists on the player. That needs growing files on the card, a later kind of
  write (D-017).

## Playing from the library
Today the player steps through one folder. It gets a **source** for its queue: a folder (as today), or a library list.
"Next" asks the source early enough for the gapless join. Shuffle and repeat work on the source.

**Who reads the list: the player, in its own task**, as it reads folders today. The reader is plain code without state
of its own: the caller gives it the volume, a sector buffer and the list. So nothing is handed from task to task, and
no task waits for another.

1. `LIB_PLAY` gives the player the list, the row and the low word of the song's identity. The player keeps the source
   by **identities**: kind of list, identities of its artist, album, genre or playlist, the song's identity and row.
2. It fills its track table with a chunk of the list around that row, as a chunk of a folder. A record has all it
   needs: first cluster, size, format, one piece or not, name hash. The table's 16 bytes an entry stay.
3. Near a chunk's end it loads the next one early, with the current song in it (`early_chunk`, as in large folders).
   Songs, and an artist's or album's songs in the records' order, are one run: 128 records are 8 KB. Other lists need
   up to one read a song, so their chunks are smaller (32 [est]) and read in steps between two feeds.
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
  The source counts only when its song is the resume point's: an older firmware moves the resume point on and leaves
  the source behind. The volume is the resume point's too (which counts 0 internal, 1 microSD).
  The source is a settings key of its own (0x0122), 28 bytes, so an older firmware keeps it without knowing it: u8 kind of list,
  u8 zero, u16 row, then three identities of 8 bytes (what the list was opened from, the second one of
  `LIB_L_GENRE_ALBUMS`' kind or zero, the song), little-endian. No source: the key is absent or its kind is 0.

## Interface (a draft of the header is agreed with the base and the UI)
| Request | Answer |
|---|---|
| `LIB_STATUS` | the status page (`lib_status`, above) |
| `LIB_LIST` | up to 12 rows from a position of a list |
| `LIB_FIND` | the row of an identity in a list |
| `LIB_LETTERS` | the list's letter table |
| `LIB_PLAY` | plays a list from a row: also playlists and favourites |
| `LIB_UPDATE` | reads everything again |
| `BRS_FAV`, `BRS_FAVS` | favourites, built first: below |

* **A song is named** in one of three ways: the one playing, a row of the browser's open folder (its name hash), or an
  identity.
* **A row:** kind, identity, number, text, second text, songs in it, a song's length, an album's year, flags
  (favourite, playing or holding the playing song, file missing).
* **Target for a page of 12 rows:** 50 ms while music plays. All songs, artists and albums are runs (above); an album's
  songs may lie apart, up to about 24 single reads. To be measured.
* **Draft of the header:** `svc_library.h`, requests 48 to 54. They go to the browser's service, `LIB_PLAY` to the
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
* `pl_status` gains two bytes at its end: `fav` (bit 0 the playing song is a favourite, 1 a change isn't kept yet, 2 it
  can't be kept in this run, 3 not known yet, from a new track until its lookup) and `c_fav`, a counter that moves with
  `fav` and with every change to the list.

## Order of work
| Step | Needs | Proof |
|---|---|---|
| 1. Favourites' store, `BRS_FAV` and `BRS_FAVS` | `struct area` | host tests with cuts at every sector write in all four states, and a header lost after the log moved, then 15 more changes; then ap30emu; then the device |
| 2. Tags: album artist, genre, disc | nothing | host tests, fuzzing |
| 3. Index format, walk, sort, reader | nothing (host) | host tests on generated volumes up to 20,000 songs, cuts as above, RAM and read counts |
| 4. Index file on the card | create + overwrite in place | ap30emu, then a device page: times, write latencies while playing |
| 5. Player source, `LIB_*` | 3 | gapless joins from library lists bit-exact in ap30emu |
| 6. Screens | 5 | the UI |
| 7. Playlists, read-only | 5 | host tests for path forms |

## Open
1. Should "The" at the start of a name be ignored in sorting? Proposed: no, a setting later if asked for.
2. A walk on every start costs battery and card time. If it takes more than a few seconds on a full card, a cheap sign
   for "this card wasn't changed elsewhere" is wanted; none is known that is reliable for both FAT32 and exFAT.
3. Whether index writes can run while playing from the same card: measured in step 4.
4. Covers in album lists (small pictures in the index) are left out of the first version.
5. CUE sheets: not in the first version.
