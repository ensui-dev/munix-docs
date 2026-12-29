# MUNIX: service interfaces for apps (app ABI 1.3) and DSP modules (module ABI 1.5)

Draft 3, 2026-12-23 (draft 3: badges, the headers and servers built and host-tested; draft 2: the split kept from Linux's display model and what it leaves out, shared UI tables, the
flush state as a memory word, the UI app loaded from flash with its state kept by the base). Follows D-031 to D-034
(architecture.md § 6.6). Tags: **[P]** proposal, **[M]** measured.

The UI is an app (D-031), so everything a player UI needs has to be reachable through a service interface: the
display, keys and wheel, the player, the folder browser, settings, power and battery. This page fixes those
interfaces. They are MIT headers in the app SDK (`sdk/include/munix/svc_*.h`), served by base components
(`services/*`). Each one is a capability (§ 5.4): without the handle the service is unreachable.

## 1. Rules [P]
* **One message per request.** Every call is one `SYS_CALL` with a 6-word `sys_msg` (§ 5.3). The reply's word 0 is
  the status (`APP_OK` or a negative `SYS_E*`). A pointer in a request must lie inside the caller's region, or the
  service answers `SYS_EFAULT` (no MPU: this protects against bugs, § 4.6).
* **State is read from status pages, not polled by calls.** A service that changes often (player, battery)
  publishes a small read-only page. An app gets its address once and reads it as often as it likes, at no IPC
  cost. A page starts with a sequence word: odd while the service is writing it. A reader copies the page and keeps
  the copy only if the word was even and unchanged before and after the copy. The page also has a change counter
  per section, so a UI redraws only what changed. Services never read a page back: an app that scribbles on one
  only spoils its own view.
* **Events wake the app.** A service that has news sets a `sys_wait` bit in the front app (`APP_EV_*`). The app
  then reads the status page; the bit says only "look", not what changed.
* **Append-only.** Request numbers, status-page fields and event bits are only appended, never renumbered. A page
  carries its size, so an older app reads the prefix it knows.
* **Cost (D-030).** A UI calls services per user action, never per frame or per row. Drawing goes through the
  frame-buffer lease (§ 3), not IPC.

## 2. Capability slots and permissions (ABI 1.3) [built]
Slot n holds permission bit n (`MAPP_P_*`, `munix/mapp.h`), as in ABI 1.0.

**Badges.** Each slot is granted with a badge, slot + 1 (`k_cap_grant_badge`). The kernel writes it into bits 24-31 of
every request's word 0, over whatever the app put there; request numbers keep bits 0-23 (`SYS_REQ_MASK`). The
badge sits in the capability entry's padding, so it costs no RAM, and one store per call. One endpoint and one
server task (`services/appsrv`) can then serve several services and still know which capability each request came
through, as seL4's badged endpoints do. Services that block for long (the browser reads the card) run in a second
server with its own task, so they never hold up a flush.

| Slot | Permission (§ 5.4 name) | Service | Header |
|---|---|---|---|
| 0 | `MAPP_P_DISPLAY` (`display.window`, `display.fullscreen`) | display: window calls, the frame-buffer lease | `munix/app.h` |
| 1 | `MAPP_P_INPUT` (`input`) | keys, and the wheel when it is set to scroll | `munix/app.h` |
| 2 | `MAPP_P_PLAYER` (`audio.control`) | player: commands, open a folder, DSP chain, status page | `munix/svc_player.h` |
| 3 | `MAPP_P_MUSIC` (`fs.music.read`) | folder browser over the music volumes | `munix/svc_browser.h` |
| 4 | `MAPP_P_SETTINGS` (`settings.system`) | system settings keys 0x0100-0x0FFF | `munix/svc_settings.h` |
| 5 | `MAPP_P_SYSTEM` (`power.control`) | battery, USB, power-off, screen-off policy, status page | `munix/svc_system.h` |
| 6 | `MAPP_P_FONT` (`fonts.read`) | glyphs from the system's font files (D-035; ui.md § Text beyond ASCII) | `munix/svc_font.h` |
| 7 | reserved | USB modes, Bluetooth (D-022) | |

Slots 2, 4 and 5 are for system apps only: apps bundled in the image or signed by the product (the trust tiers of
§ 5.6). The UI app is one.

## 3. Display: the frame-buffer lease [built, emulator]
The window calls of ABI 1.0 (`APP_GFX_FILL / TEXT / BLIT`) stay. A fullscreen app with `display.fullscreen` may
also draw straight into the frame buffer:

| Request | Words | Reply |
|---|---|---|
| `APP_GFX_LEASE` = 5 | | w1 = frame-buffer address, w2 = format (`APP_FB_ROWS` 0, `APP_FB_COLUMNS_RTL` 1), w3 = w \| h << 16, w4 = the board's format id (`BOARD_UI_ID`), w5 = the display page: the flush word and the shared UI tables (below) |
| `APP_GFX_FLUSH` = 6 | w1 = up to 4 rectangles (x0, y0, x1, y1 as int16, in the caller's memory), w2 = count; count 0 = the whole screen | queued: the display task sends them |
| `APP_GFX_SYNC` = 7 | | returns once the last flush is on the panel: drawing over pixels still being sent shows half-drawn rows. Needed only when the display page's flush word says one is still running |
| `APP_GFX_RELEASE` = 8 | | the lease ends |

* **One holder.** Only the front app holds a lease. Leaving the front, exiting or crashing revokes it (§ 5.5).
* **The system never draws over a live lease** (as Linux's kernel never draws over the compositor that holds DRM
  master). Pop-ups that come from state belong to the UI app: the volume level, the low-battery warning and the
  USB prompt are status-page fields, and the app shows them in its own style. The volume itself still changes
  without the app (§ 4). The system takes the screen back only when the holder is gone or stuck: a crash, the kill
  chord, the recovery screen, power-off. That is the analogue of a VT switch or a kernel panic on fbcon. After a
  take-back it sets `APP_EV_LEASE`, and a still-running app calls `APP_GFX_LEASE` again and redraws everything.
* **Linux's model, for comparison.** DRM/KMS in the kernel owns the hardware: modes, buffers, page flips, and for
  panels with their own memory (`drm/tiny`, MIPI DBI: the AP30's kind of panel) sending the damaged rectangles
  (`FB_DAMAGE_CLIPS`). A user-space compositor holds DRM master and decides every pixel. MUNIX keeps that split. The
  differences come from 1 MB of SRAM and no MMU: no per-app buffers or compositing (one frame buffer is 142 KB), so
  one app at a time draws straight into the system's buffer, and `APP_GFX_SYNC` replaces the page flip.
* **The display page** (read-only, at w5) holds:
  * **the flush word:** the count of flushes queued and of flushes finished. While they are equal, nothing is being
    sent, and drawing needs no call. A UI redraws per key press, seconds apart, so the last flush (≤ 1.8 ms) has
    finished long before, and the sync is one memory read.
  * **the shared UI tables:** the base's one copy of the fonts and themes of this board (MUNIX Sans in both styles,
    icons, sprites, colours; about 50 KB in the AP30 build). The UI toolkit uses them through this pointer instead of
    linking its own copy. The UI app, games and the base's own screens then share one copy, and the base's
    take-over screens ("UI restarted", recovery, charging while off) look like the rest of the UI. The tables are MIT
    (D-034), versioned by the page's table id.
* **A build matches its board.** The UI toolkit's generated tables (fonts in the board's memory order, the
  panel's visible spans) are per board. The app checks the tables against the lease: their version (the page's
  `tables_id`), the panel size and the frame buffer's order (`ui_tables_use`), and refuses to draw on a mismatch.
  So the UI app itself is not per board: it carries no fonts or themes, only the toolkit's code.
* **Built (2026-12-24, munix T23):** `struct ui_tables` (ui/core: the metrics, the themes with their fonts and
  icons, the panel's corner insets), generated per product as `ui_tables_board`. In an app build (`MUNIX_APP`)
  ui/core reaches them through the pointer the display page gives (the metrics are copied in, about 30 bytes). The
  page also mirrors the last flush's own time (`flush_us`), so a UI can measure itself as T21 did.
* **Cost [M, ap30emu 200 MHz, T23]:** the same pixels and flushes as the built-in UI, plus one request per flush of
  31-35 µs (the call into the display server and back). Drawing as an app costs 1-3 % more than T21's built-in
  scene: a playback second 302 µs against 294, a navigation step 1883 µs against 1850. Without a card it is
  0.7-1.5 %, so most of that is the other tasks running beside the app, not the app path. The idle player polled
  every 2 ms (munix design review P5); since it sleeps while nothing plays, the run with the card matches the run
  without (0.7-1.9 % over T21).
* **What MUNIX keeps from Linux's split, and what it leaves out:**

  | Linux | MUNIX | Why |
  |---|---|---|
  | The kernel owns the hardware, user space every pixel | kept: the base owns the panel, DMA and the lease; the UI app draws | a replaceable UI; a UI bug can't stop the system |
  | Damage clips for panels with their own memory | kept: ≤ 4 rectangles per flush, from the scene's diff | the panel bus is the cost (66 ns a pixel, 125 µs a rectangle) |
  | The display survives the compositor | kept: audio, volume, power and the kill chord stay in the base | |
  | A buffer per client plus a compositor | left out: one frame buffer, one drawer | the panel keeps its own image, so there is nothing to composite; 142 KB per buffer |
  | Page flips | left out: the flush word | updates come seconds apart |
  | Fonts per process | left out: one shared copy | about 50 KB per app that draws text |


## 4. Input: keys and the wheel [P]
ABI 1.0 events stay. New in 1.3: `APP_KEY_WHEEL` = 9, type `APP_IN_TURN` = 5, w4 = signed detents.
* **The wheel's owner** follows setting 0x0102 (wheel). In **volume** mode (the default, D-025) the system turns the
  volume itself, so the volume works even with a stuck or crashed UI. In **scroll** mode the turns go to the front
  app as `APP_KEY_WHEEL`.
* **Kept by the system:** Power, and the kill chord Power + B held 1 s (§ 5.5).

## 5. Player (`MAPP_P_PLAYER`) [P]
| Request | Words | Reply / effect |
|---|---|---|
| `PL_STATUS` = 1 | | w1 = status-page address, w2 = its size, w3 = `PL_STATUS_VERSION` |
| `PL_CMD` = 2 | w1 = `PL_C_NEXT / PREV / SEEK / PAUSE / REPEAT / MUTE / VOLUME`, w2 = argument (as `player_cmd`) | |
| `PL_OPEN` = 3 | w1 = name hash of a file in the caller's current browser folder (0 = its first file) | that folder plays from that file |
| `PL_DSP_INFO` = 4 | w1 = stage index | w1 = the stage's id (FourCC, 0 = past the last), w2 = its parameter-block size, w3 = flags (on / off) |
| `PL_DSP_SET` = 5 | w1 = stage id, w2 = parameters (in the caller's memory), w3 = length; length 0 = stage off | taken within a few ms; `SYS_ENOSYS` when the stage isn't in this image |

`PL_OPEN` takes no cluster numbers from the app: the folder is the one the caller's browser session (§ 6) lists, so
an app can only name what the browser showed it. It plays from the session's volume (2026-12-24): the player
remounts when that is not the one it plays from, and while it plays from the internal user volume the card's swaps
leave it alone.

**The status page** (`struct pl_status`), updated by the player task when something changes, at most every 100 ms
for the position:
* seq, size, version;
* the play state (stopped, playing, paused, card out, failed; `fail` says why it failed), repeat, muted, the volume (level 0-100, its exact attenuation, the
  highest level allowed, and a counter of the steps that limit refused);
* the track's index and count, its length and position in ms, its format and rate;
* title, artist and album (UTF-8, 32 bytes each), and the file name (40 bytes);
* the folder's name (empty at a volume's top) and its id (`folder_id`, 2026-12-26: which folder it is, § 6;
  0: none);
* change counters: track, state, tags, volume, DSP, errors (the position has none);
* `dsp_off`, why the EQ runs fewer bands than chosen, or none (the format, or core B's time), and `card_swaps`, a
  counter that moves each time the card goes;
* the playback errors (underruns, skipped files) for a diagnostics screen.

`APP_EV_PLAYER` is set on every change of the track, state or tags, not of the position: the UI reads the position
when it redraws its progress bar each second.

## 6. Folder browser (`MAPP_P_MUSIC`) [P]
One browser session per app (`services/browser`, its current folder in chunks of 64 entries, up to BR_MAX = 4096 since 2026-12-24, F-005).

| Request | Words | Reply |
|---|---|---|
| `BRS_ROOT` = 1 | w1 = volume (0 = the microSD, 1 = the internal user volume) | w1 = entries, w2 = folders |
| `BRS_ENTER` = 2 | w1 = entry index | w1 = 1 entered / 0 a file; w2 = entries, w3 = folders |
| `BRS_UP` = 3 | | w1 = 1 / 0 at the root; w2 = entries, w3 = folders |
| `BRS_READ` = 4 | w1 = first entry, w2 = count, w3 = buffer, w4 = its size | w1 = entries copied, as `struct brs_item` {name[48], hash, size, kind} (60 bytes); `size` is a file's bytes, or a folder's id. w2 = the first index and w3 = the count of the chunk (up to 64 entries) that holds `first`: the copy stops at its end |
| `BRS_INFO` = 5 | w1 = buffer for the title (48 bytes: the folder's name; at the root the volume's name, or "microSD" / "Internal" without one) | w1 = depth, w2 = entries, w3 = folders, w4 = entries left out (past 4096), w5 = the last fs error |
| `BRS_VOLS` = 8 (2026-12-24) | (no session needed; nothing is read) | w1 = bit v set: volume v is there, w2 = a counter that changes whenever a volume goes or comes back |
| `BRS_ID` = 9 (2026-12-26) | | w1 = the id of the folder listed |

**Folder ids (2026-12-26):** two folders can share a name ("CD1" in two albums), so a UI that marks the folder or
track playing compares ids, not names. An id is volume << 31 | (first cluster + 1), with cluster 0 for a volume's
top; it is never 0. `BRS_ID` gives the listed folder's, `size` in a folder's row that folder's, and `folder_id` in
the player's status page (§ 5) the playing one's; the track counter there moves when the folder changes. Apps treat
the number as opaque. It holds only while the counter of `BRS_VOLS` stands: another card may give it to another folder.

A UI copies only the rows it shows: 10 rows are 600 bytes, one call. A volume that goes away (a card pulled) ends
the session only when the session is on it. A UI with a list of volumes asks `BRS_VOLS` to keep that list current:
the AP30 player's UI does so once a second while the list or a volume's root is on the screen.

**The playing track's picture (built 2026-12-24):** `BRS_PIC` = 6 returns its kind (none, JPEG, PNG, other), its
length and a token (the file's name hash; 0 for a track without a picture, so the player page's track counter is what
tells a track change); `BRS_PIC_READ` = 7 copies up to 512 bytes at an offset. The UI app
decodes the picture itself, row by row into its canvas, so neither side holds a whole picture: the base keeps only
where each track's picture is (the tag reader finds it). On the browser's server, whose task may block on the
card.

**Theme files (built 2026-12-26, host tests and ap30emu; UI backlog S-1).** The same capability serves requests from 32
(`BRS_MORE`) up for other files of the same volumes; today the `.mthm` theme files in `/.munix/themes`
(munix `svc_theme.h`, `services/appsrv/theme`). They share the capability because apps have eight slots and seven are
used. No session is needed.

| Request | In | Out |
|---|---|---|
| `THM_LIST` = 32 | w1 = index, w2 = a `struct thm_item`, w3 = its size | w1 = 1 filled / 0 past the last, w2 = the change counter (as `BRS_VOLS`) |
| `THM_READ` = 33 | w1 = the theme's name (16 bytes, zero-filled), w2 = offset, w3 = buffer, w4 = bytes | w1 = copied, w2 = the change counter |

* **Names:** a theme is known by the short name in its file, not by the file's name or a position, so a card swap
  cannot turn one theme into another. A name on both volumes is the internal volume's.
* **The list** is read once per change of the volumes (32 themes at most, sorted without case) and then answered from
  RAM. `THM_READ` is refused (`SYS_ESTATE`) when a volume changed during the read. While the chosen theme's file is on
  no volume, `THM_READ` answers from the internal copy (storage.md, area sectors 64-79); `THM_LIST` does not show it.
* **Checks:** the base checks the fixed fields (magic, version, frame-buffer order, lengths, name); the reader checks
  the CRCs before it draws anything.
* **Swaps:** the requests run on the browser's task inside its busy flag, so taking a volume from the browser and
  waiting for it covers them.
* **Open:** the internal volume's files change over USB once USB writes exist; that must move the counter too.

## 7. Settings (`MAPP_P_SETTINGS`) [P]
| Request | Words | Reply |
|---|---|---|
| `SET_GET` = 1 | w1 = key, w2 = buffer, w3 = its size | w1 = the value's length (0 = unset) |
| `SET_PUT` = 2 | w1 = key, w2 = value, w3 = length (≤ 96: the EQ is 4 + 10 × 9 bytes) | stored by the write policy (storage.md § Settings keys) |

Keys 0x0100-0x0FFF are the system's (storage.md). Per-app keys (`settings.own`) come later, with app ids in the
store.

## 8. System (`MAPP_P_SYSTEM`) [P]
| Request | Words | Reply |
|---|---|---|
| `SYSI_STATUS` = 1 | | w1 = status-page address, w2 = size, w3 = version |
| `SYSI_POWER_OFF` = 2 | | the system's power-off path (settings flushed, the player's resume point saved, the theme's power-off screen); no reply. `SYS_ENOSYS` in an image without one |
| `SYSI_POLICY` = 3 | w1 = screen-off after (s, 0 = never), w2 = backlight (0-100 %) | applied at once and saved as settings 0x0130 / 0x0131 |
| `SYSI_STATE_SAVE` = 4 | w1 = data, w2 = length (≤ 256) | kept in RAM by the base for the next start of the same app id (lost at power-off) |
| `SYSI_STATE_LOAD` = 5 | w1 = buffer, w2 = its size | w1 = the length kept (0 = none) |

The status page holds the battery (mV, percent, charging, low), USB (attached, mode), the screen state and uptime,
each with a change counter. `APP_EV_SYSTEM` is set on a change of percent, charging, USB or screen state. Appended
2026-12-24 under the same version 1 (fields are only ever appended; the page's size says which are there,
`SYSI_STATUS_HAS`): the kernel's and the product's versions (SemVer, D-024: `kernel/VERSION` and the product's
`[product] version`, which also sets the image header's x.y.z) and the storage read errors since boot. The AP30
player's UI shows them in Settings → About with the uptime, the battery and the player's underruns and skipped
files, for a tester's report. Appended 2026-12-26: `can`, what the image can do (`SYSI_CAN_POWER_OFF` = 1), fixed from
the start. Appended 2026-12-27: `resume_in_s`, the seconds until playback goes on after USB power arrived (0: not
waiting).

**Power held alone for 2 s** takes the same path in the AP30 player, with the screen on or off. A press with any other
key in it (the kill chord) does not count, nor does the press that started the player. Where USB power keeps the chip
on, the screen stays dark until Power is pressed anew.

## 9. The UI app's place [built in part, emulator]
* **Bundled, loaded from flash.** The UI app's container stays in the image file on the internal flash, outside the
  sections the boot loader copies. The base reads it into the app area at boot. With the fonts shared (§ 3), its code
  is about 16 KB of the AP30 UI's 66 KB: about 1 ms at the 19.7 MB/s measured in M6b. No second copy in SRAM.
  **Built (T23):** the app is 25 KB of code and 9 KB of data (the scene's 7 KB included). It is read at boot, and at
  every restart, from the resource store of the slot the loader booted (architecture.md § 8.1) straight into the
  app arena: 0.6 ms for the read [emulator]. The app's own check (SHA-256, relocations) then takes 19 ms, which is
  the next thing to make faster (munix design review K5).
* **Restarted with its state.** The base keeps a small state blob for the UI app in RAM (`SYSI_STATE_SAVE` /
  `SYSI_STATE_LOAD`, up to 256 bytes: screen, folder path, selection). If the app crashes:
  * the base logs it, shows "UI restarted" in MUNIX Sans from the shared tables, reads the app from flash again
    (clean memory, data re-initialised) and starts it;
  * the app reloads its state, so the user lands where they were;
  * after 3 crashes within 60 s it stops trying and shows the built-in recovery screen: battery, USB storage,
    power-off.

  Playback is untouched throughout (§ 5.5). **Built (T23):** the restart with the kept state, and the recovery
  screen after 3 ends within 60 s. The state holds the screen, the selections and the folder path. In the
  emulator the kill chord restarts the UI within about 0.6 s, and the music plays on without a gap.
* **Leaves room.** About 16 KB of code plus the scene's 7.2 KB and a stack, in the 109 KB app area. A game can run
  while the UI app stays loaded, so coming back to the UI needs no reload.
* **Replaceable.** Another UI app from the card can take its place: a setting names the UI app's id, and holding a
  key at boot (Function) falls back to the bundled one.
* **Who may hold the lease:** native apps that are bundled or signed. Interpreted (WebAssembly) apps get only the
  window calls, every pointer checked (§ 5.6). That mirrors Linux's Wayland clients against the compositor. Without an
  MPU, native apps are trusted, not isolated.

## 10. DSP stages on core B (module ABI 1.4) [built, emulator]
The EQ has left the core-B executive and is the first DSP module (D-032). Built 2026-12-24 (munix docs/m12a.md, "EQ
as a module").
* **Module type** `MMOD_TYPE_DSP` = 2 (the container of codec modules; its one format word is the stage's id), entry
  `struct coreb_dsp`:
  * magic `MDSP`, abi, id (FourCC: `PEQB` for the EQ);
  * `configure(params, len, rate, channels)`, called on core B between chunks: 0 = run, `COREB_DSP_IDENTITY` = the
    parameters make it a no-op (the executive skips it), < 0 = refused (the old parameters stay);
  * `run(pcm, frames, channels)`: in place, the executive's 32-bit samples;
  * `reset()`: at a flush or seek, so no tail rings into the next stream.
* **Where they live.** Up to 4 stages, packed in order: their code in the **DSP code area of HIGHRAM0**
  (0x01002000-0x01004FFF, 12 KiB, the area § 4.2 of architecture.md always kept for DSP code), their data in the
  **DSP data area of HIGHRAM1** (0x0105C000-0x0105FBFF, 15 KiB), with the 1 KiB parameter area at its end. The first
  draft put code and data together in HIGHRAM1; core B is only known to fetch code from HIGHRAM0, where its codec
  modules and executive run, so the code went there.
* **Protocol** (executive protocol 3.0): `COREB_R_DSP` SET (stage, entry address, checked against the code area and
  the magic) and CONFIG (stage, length, rate, channels; the block waits in the parameter area). Stages run in stage
  order on each decoded block; none running = the samples go straight to the PCM ring. `COREB_R_EQ` (2.2-2.3) is
  retired.
* **The core-A half.** A stage's settings are what `PL_DSP_SET` will pass. A core-A helper turns them into the block
  core B runs, for every new output rate and after each change: the EQ's is `services/eq` (`eq_set`, the
  coefficients by `eqcoef`, the 25 % budget of core B's time). The player places the stages its image lists
  (`player_cfg.dsp`) and asks each for its block; it knows nothing about what a stage does. The two halves are two
  components (`coreb/dsp/peq`, `services/eq`, which requires it): an image without the EQ carries neither.
* **Bit-perfect by absence.** No stage, or a stage that is an identity = the executive copies decoded PCM straight
  to the ring, as today with the EQ off.
* **Measured [emulator]:** output bit-identical to the built-in EQ through every preset; core B's EQ share 25 % ->
  22 % with five bands at 44.1 kHz (the stage's filter loop keeps everything in registers, the built-in one reloaded
  three values per sample). The executive is 5376 of its 8192 bytes; the EQ stage 700 bytes of code and 528 of state.

## 11. Built (2026-12-23, 2026-12-24)
* **Kernel:** badges (`k_cap_grant_badge`, `k_cap_stamp`, `SYS_ABI_VERSION` 1.3), host-tested in `test_kernel`.
* **SDK (MIT):**
  * `munix/app.h`: the lease, the display page, `app_page_read`, wheel detents in the input event's former padding;
  * `munix/mapp.h`: the four new permissions;
  * `munix/svc_player.h`, `svc_browser.h`, `svc_settings.h`, `svc_system.h`.
* **Servers (GPL):** `services/appsrv` and one component per service under it (display, input, player, browser,
  settings, system). An image links the services it offers.
* **Settings:** get and put by key, using the same encode and decode as the store, with lock hooks for the task
  apps reach it from.
* **Display:** the flush counters are mirrored into the display page (`disp_mirror`).
* **Host test** (`test_appsrv_host.py`, ASan + UBSan): grants and badges, dispatch, the front-app rule, pointer
  checks, the lease and its flushes, the input queue, the browser session with PL_OPEN of its folder, the player's
  page (sequence word, counters, events only for news), settings by key, the system page and the kept state.
* **DSP stages (2026-12-24):** module ABI 1.4 and executive protocol 3.0 (§ 10); the EQ as the stage `PEQB` with its
  core-A half `services/eq`; the player's DSP chain (`player_cfg.dsp`, `player_dsp_changed`); `tools/mkmod.py --type
  dsp` and the `dsp-module` layer. Host-tested (the stage against the filter, the budget, the containers, the
  manifests); bit-identical in ap30emu.
* **The UI as an app (2026-12-24, step 5):** `products/ap30-player/ui` (`apps/ui` until 2026-12-28; the player's shell with the scene, 25 KB of code), the shared UI tables
  (§ 3), the shell's own preferences (`struct ui_prefs`: it no longer needs the settings service), the SDK keys
  for them (`SETK_*`), the four ABI 1.3 permissions in mkapp and gen. The test image `T23` runs the servers with the
  app bundled: T21's script through the lease (§ 3's cost), the UI over the card with playback, restart and recovery
  (§ 9). The host test builds the UI as an app and compares every frame with the base build.
* **The DSP chain for apps (2026-12-24):** `PL_DSP_INFO` (a stage's id, its settings' size, whether it runs) and
  `PL_DSP_SET` (copied out of the caller, at most `PL_DSP_MAX` = 128 bytes) through the player server, to the
  stage's core-A half (`struct player_dsp` gains `id`, `set`, `set_max`). The EQ takes the settings key's own form
  (`SETK_EQ`: on, bands, preamp, 9 bytes a band), so a UI stores and sends the same bytes. Host-tested: the
  server's checks and refusals, and the block against `eq_set` (the same coefficients).
* **The UI app from the flash (2026-12-24):** the resource store (architecture.md § 8.1); T23 reads the app from the
  booted slot; the storage driver gives each controller its own DMA channel, so a restart's read and the music's
  card reads can run at once.
* **Folders as large as the browser's (2026-12-24, UI backlog A-2; folders of up to 4096 files since the pager, F-005):** the player kept 256 tracks then (a 16-byte entry
  each, the names in an 8 KB pool, the details of the four in use: tags read as a track opens), so every file the
  browser lists can be played; a track is named by the hash of its full name on both sides. `player_track()` copies
  one out for any task. The UI app keeps its folder path across a restart; the root is titled with the volume's
  name.
* **EQ presets in the UI (2026-12-24):** the shell's Settings has an EQ row of presets (`ui_eq_presets`: each a
  settings block of up to two bands, its preamp minus its largest boost); the UI app stores the block as `SETK_EQ`,
  and the base applies it on the key's change (as PL_DSP_SET would). A stored EQ that is no preset shows "Custom".
* **EQ bands on the screen (2026-12-24):** Settings → EQ bands, five fixed bands of 1 dB steps (`ui_eq_bands`),
  stored as the same `SETK_EQ` block (bands at 0 dB left out, the preamp minus the largest boost); a stored EQ in
  that form reads back as the editor's, any other as "Custom".
* **Key remaps (2026-12-24):** Settings → Keys. The D-pad, A, B, Function and Play each take one of eight actions; the
  map is stored as `SETK_KEYMAP` (0x0103, n × {u8 from, u8 to}, APP_KEY_* codes) and applied by the UI app to the
  events it receives. A map that leaves no key for Up, Down, OK or Back is never made (the screen skips such steps)
  and is dropped when read. Power and the wheel are not remappable; the base's chords use the physical keys. **Since
  2026-12-27** a key's long press has an action too, and the player's own actions can be chosen (next and previous
  track, 10 s forward and back, mute): the codes are in `munix/svc_settings.h`.

## 12. Optional parts of a firmware (2026-12-28) [built, emulator]
A firmware's main program used to name every service it had, so nothing could be left out without editing it. Now a part
starts itself:

* **`SVC_PART(name, stage, start)`** puts a pointer into the linker section `.munix_part.<name>`. A component that isn't in
  the image's list isn't linked, so its pointer and everything behind it are gone; no other file names it.
* **`parts_start(stage)`**, called by the main program: `PART_EARLY` (the settings can be read, before the first picture),
  `PART_READY` (storage and services run, before the first app), `PART_LATE` (parts that build on another part, such as the
  music library, which passes requests on to the theme files' service). Within a stage: by name.
* **`struct svc_hook`** (`munix/hooks.h`), what a running part can ask to be told: `tick`, `status` (the pages are about to
  be written), `setting` (a key changed), `card` (0 = the card went, no sector address on it is used once the call returns;
  1 = its volume can be read), and at switching off, in this order: `stopping` (start nothing new), the settings are
  written, `keep` (write what has to last), `busy` (wait for the last write, 300 ms at most), `off`.
* **The product's own header** (the player's `ap30_player.h`) holds what its parts need of it. A part that is only useful in
  this product is glue in `products/<product>/<part>/`; what a second firmware could use is a service (`services/usbdisk`,
  `services/powerloop`).
* **What the apps see:** `SYSI_CAN_*` in the system page, or a missing service; the UI hides the rows of what isn't there.
* **For the builder:** `[about]` (title and text for people), `helper = true` (of no use by itself: comes and goes with the
  parts that need it), `[without]` (what a product changes besides its list when it leaves the part out).

| Part of the player | Code saved without it | Fixed RAM saved | Note |
|---|---|---|---|
| USB drive | 9.4 KB | 19 KB PMU-SRAM | |
| favourites | 5.4 KB | 2.3 KB PMU-SRAM | |
| equaliser | 4.9 KB | | plus its module in the store |
| theme files | 2.9 KB | 1.5 KB PMU-SRAM | the built-in themes stay |
| font files | -18 KB (larger) | 5.3 KB | the store gets 60 KB smaller, but the sizes the screens need are then built in; with one font style nearly all of it comes back |

Each was built with and without and compared in ap30emu: with it, pictures and sound as before the split; without it, no
symbol of it left and the rest works. Nothing of this has run on the device yet.

### 12.1 Shared code that used to be in the player's main program (2026-12-28) [built, emulator]
Three helpers (`helper = true`: they come with the parts that need them), so that a second firmware doesn't copy them:

* **`services/apprun`**: one app at a time from the slot's store, as an unprivileged task. `apprun_start` reads, checks and
  places it; the firmware's `started` callback gives it its rights; after its end `apprun_ended` takes them back and says
  `APPRUN_AGAIN`, or `APPRUN_STOP` at the third end within a minute. What is then shown is the firmware's affair.
* **`services/cardslot`**: a memory card that may be pulled, put in or go silent at any time, as a block server's device.
  Every access, the identification too, runs in the server's task. Two watchers (the system and a reader such as the player)
  each see a silent card as a short removal, so neither misses it.
* **`services/inflash`**: the storage chip inside the device. It reads the chip's map, finds the files of the slot that was
  booted, mounts the user's volume and hands out MUNIX's own area for a settings store. Every access runs in one task.
  The write guard is set before anything can be written: MUNIX's own area only, and with the option `inflash.files` (off in
  every product until a test on the device; it was `ap30-player.internal_files`) the inside of the user's volume, never its
  boot sector. The firmware slots and the boot loader's area are never let through.

Compared in ap30emu with the player before the move: the app stopped three times by its key chord, the card silent three times
and pulled three times while music played. The same pictures (the recovery screen's log now says "app"), sound off and on at
the same times to 10 ms.
For `inflash`: settings changed, switched off and on, with the same data written to the storage chip; the USB drive; the card
silent and pulled as above.

**Apps from the card** (2026-12-28) [built, emulator; only in the test image
[T29](../milestones/t29.md); not on the device yet, and the player doesn't use it]. `services/appfiles` lists the
`.mapp` files in `.munix/apps` on both volumes, each with the reason when it can't run, and reads one. `apprun_start_from`
starts it: hashed every time, because nothing vouches for a file, and refused when it asks for more than the firmware allows (T29: the
screen and the keys). `services/appsrv/apps` serves the home app (`munix/svc_apps.h`: list, open, how the last one ended) on the browser's
task, without RAM of its own for the list, and tells the base what comes next when an app ends. The home app's end after an accepted
open counts for nothing in the 3-ends rule; one that doesn't leave is ended after 2 s. A key held during the change gives nothing
until it is pressed again. Measured in ap30emu: 4.4 ms from the key to the running app, 3.7 ms back.

## 13. Order of work
1. **SDK headers.** `svc_player.h`, `svc_browser.h`, `svc_settings.h`, `svc_system.h`, plus ABI 1.3 additions to
   `app.h` / `mapp.h` / `sysno.h`.
2. **Servers as base components.** `services/appsrv` (display with the lease, input with the wheel), and one
   endpoint per service. They replace the copies in the M10b / M11a / M11b test images.
3. **Host tests per protocol,** under the sanitizers: requests, refusals, pointer checks, the status-page sequence
   word.
4. ~~**The DSP module type and the EQ as a module,** in the emulator first: bit-identical output to today's
   built-in EQ.~~ Done 2026-12-24 (§ 10).
5. ~~**The UI app (the player's shell with the scene) on these interfaces,** in a test image with the bundled-app loader and
   the shared tables; T21's figures measured again through the lease.~~ Done 2026-12-24 (T23).
