# UI design system

Status: draft 10 (2026-12-28: the AP30 player has a look of its own; draft 9: the scene, declarative updates,
prototyped and measured (T21)). Decisions: D-025 (alpha UI basics), D-026 (layouts), D-027 (own font, two styles),
D-028 (generic UI, configured), D-029 (retro themes). The architecture is in architecture.md § 6.5.

The AP30 player has a look of its own since 2026-12-28, run in the emulator so far, not on a device:
[The AP30 player's look](#the-ap30-players-look-munix-productsap30-playeruilook-2026-12-28). The other sections describe
MUNIX's building blocks and its four themes, for other firmwares, and the player's screens as they are drawn in those themes.

Every screen in every theme is built from **one set of tokens** and **one set of components**. A theme maps the
colour roles and picks a style (modern or retro) and a font style (smooth or pixel). The tokens are configuration, not
code. They are written in TOML, the form a product's UI configuration takes, and the draft is munix
`ui/theme/tokens.toml`. Drafts of every screen and component are rendered from that file on a board's panel
(`tools/uidraft.py TOKENS BOARD OUTDIR`), so a change to a token shows on every screen at once.

## Font
**MUNIX Sans** (D-027) is munix `ui/fonts/munix-sans.strokes`: our own monoline sans.
* **Source format:** each glyph is drawn once as strokes (lines, arcs, ellipses, dots) on a 14-unit em: ascent 10.5,
  descent 3.5, cap height 10, x-height 7, tracking 0.7. The stroke width is 1.15 units (regular) or 1.7 (bold).
* **Rendering:** `tools/strokefont.py` renders it at every size the type roles use. **Smooth** is 8 × 8 supersampled
  down to 4-bit coverage. **Pixel** snaps the strokes to the pixel grid, with the width rounded to whole pixels.
* **Characters:** ASCII plus the UI's own · … − – (D-023). Digits share one width, so times line up.
* **Letters with marks (2026-12-28):** é, ã, š, ł and the signs ’ “ « ¿ € are drawn in MUNIX Sans too, for the pixel sizes in
  bold: a letter's own pixels with a hand-drawn mark over or under it (`ui/fonts/munix-sans.marks`), put together by
  Unicode's table. A product whose tokens name that file has them in the image's font file, at every text size; the glyph
  cache takes a letter from there first, and what isn't there from the card's font.
* **Pixel rendering:** every coordinate snaps to the grid by one rule. Ellipses and arcs are drawn on their snapped
  bounding box, so curves are symmetric, and every glyph keeps at least one empty column after its ink.
* **Hand fixes:** pixel glyphs that still don't read well get a hand-drawn bitmap for their size and weight, in munix
  `ui/fonts/munix-sans.pixfix`. So far that covers g j & @ at 12 px regular, e # $ * = @ & % at 12 px bold, and
  # $ * @ & at 14 px bold.

### On the device (D-030)
* **Generated per product and board** by the build (`ui/core` component, `[[generated]]`): only the sizes the
  product's themes use. A modern theme gets both styles, because the user's font-style setting (D-027) may switch
  it. The output follows the board's frame-buffer order (`board.toml display.fb`). On the AP30 the buffer keeps
  screen columns contiguous (`columns-rtl`), so glyph lines are columns and drawing writes consecutive memory.
* **Formats chosen for the Cortex-M3:**
  * *Pixel fonts:* one bit mask (16 or 32 bits) per glyph line; the draw loop visits only the set bits (RBIT + CLZ).
  * *Smooth fonts:* per line the first inked pixel, the inked length, then 4-bit coverage for that span, byte-aligned.
  * Measured: run-length encoding was larger (49 against 34 KB); the line formats cost about 6 KB more (40.8 KB for
    all 11 fonts) and visit 27-70 % fewer pixels.
* **Drawing (ui/core):**
  * The canvas addresses pixels by steps in the board's order, and each string uses a copy of the draw loop
    specialised for that order.
  * On a known background (`ui_text_bg`, the UI's usual case), the 15 blended colours are computed once per string,
    so a pixel is a lookup and a store, with no frame-buffer read.
  * Over pictures, `ui_text` blends with one multiply per field pair (RGB565 spread into a 32-bit word).
  * Host-tested pixel-exact against the Python renderer, in both orders.
* **Cost (T17 in ap30emu at 200 MHz, a 20-character string):**

  | Font | µs |
  |---|---|
  | smooth 11 / 13 / 13 bold | 133 / 161 / 193 |
  | pixel 12 / 14 | 53 / 57 |
  | pixel 12 bold / 14 bold | 86 / 91 |

  Before these changes, smooth 13 took 254 µs and pixel 12 took 123 µs. A list screen of about 200 characters is
  about 1.6 ms smooth or 0.5 ms pixel, against a panel frame of 16.7 ms. Device figures come with T17.

### Text beyond ASCII (F-006, D-023, D-035) [P, design 2026-12-24]
Japanese (and every other script) arrives as UTF-8: file and folder names from the file system (always valid,
cut at a character), tags from the tag readers (copied as found: possibly malformed). The image keeps only ASCII and
the four symbols (D-023); everything else comes from **font files** on the internal user volume or the microSD.

**Lookup, per character:** the built-in font for the role, then the font file's strike for the role's style and
size, then a **replacement box** (a hollow rectangle the size of the font's digits), also for a malformed byte (one
box per bad byte). The '?' fallback goes. **Large text** (F-5, D-039): a Large size the
image has no table for keeps only its metrics built in, so measuring and fitting never fetch. Its built-in characters
are drawn from the image's own font file, `large.mfnt` in the slot's resource store (a complete strike of that style
and size), and only from it; every other character's lookup never goes to a complete strike. The same file holds the
lines of the larger normal sizes (smooth 17 and 24 bold, pixel 16 and 32 bold; the tokens' `type.stored`, UI backlog
F-7), whose metrics are built in as well; "MUNIX" and all the volume says ("40", "62%", "-12.5 dB", "Off") are built in whole in the two largest, so the start
and charging screens and the volume never read the flash. A strike is found by style, size and weight. Without that file
Large is not offered, and a heading takes the bar titles' size.

**The fonts (D-035):**
| Style | Source | Strikes | Covers |
|---|---|---|---|
| pixel (retro themes, the pixel setting) | GNU Unifont (16 px bitmaps, OFL 1.1) | 16 px, for every role (rows are 20 px and up) | its whole BMP: CJK, kana, Hangul, Latin with accents, Greek, Cyrillic, ... |
| smooth | Noto Sans CJK JP (outlines, OFL 1.1) | 11, 13, 17 px (caption, body / label / title, heading), regular; bold later | Japanese: kana, the JIS kanji, CJK punctuation, full-width forms |

The word mark's 24 / 32 px hero stays ASCII. CJK glyphs are full width (the em) beside narrower Latin ones.

**Font file** (`/.munix/fonts/*.mfnt`, built by our tool from the downloaded fonts, with the licence text beside it;
little-endian; the glyph data in the formats the draw loop takes, § On the device, in the board's order):
* header: magic `MXFN`, version 1, the board order it was built for (`columns-rtl` / `rows`), the strike count;
* per strike: size, bpp (1 / 4), style, weight, ascent, descent, line height, the offset of its block table;
* **block table:** per block of 256 code points (only blocks present), its offset: 4 bytes a block, 256 blocks for
  the BMP = 1 KiB, two sectors;
* **per block, one sector of glyph offsets** (256 x u16, relative to the block's data: 0 = no glyph), then the
  block's glyph records: the 8-byte `ui_glyph` header (advance, ink box, ink offset) and its line data.

So a glyph not yet in RAM costs at most two reads (the block's offset sector, then the record, usually in one sector)
and a cached block sector makes it one. Japanese text keeps returning to the same blocks: kana in two (U+30xx), the
common kanji in a few dozen.

**Who reads it:** the base (only it reads files) through a font service on the app ABI (svc_font.h, capability
`APP_CAP_FONT`, permission `MAPP_P_FONT`; agreed with the base 2026-12-24). It runs in a server task of its own
(its requests read the card), and reads the files through the block servers only:
* `FNT_INFO` w1 = strike -> w1 = 1 if there, w2 = size | bpp << 8 | style << 16 | weight << 24, w3 = ascent |
  descent << 8 | line height << 16, and for strike 0 a **change counter** (w4): the font set changes with a card
  swap or new files on the card, and a glyph cache built under another counter is dropped;
* `FNT_GLYPHS` w1 = strike, w2 = up to 16 u32 code points, w3 = their count, w4 = the out buffer, w5 = its size ->
  w1 = bytes written, w2 = code points done: per code point a 16-byte header {u32 cp; u8 adv; i8 dx; i8 top; u8 w; u8 h; u8 bpp;
  u8 flags (bit 0: missing); u8 pad; u16 len, padded to 4; u16 mask bits} and len bytes of line data, so the next
  header is word-aligned;
* errors: SYS_EINVAL (strike, count), SYS_EFAULT (buffers), SYS_ESTATE (no font file, or a read error before
  any glyph was done; after one, the reply is partial).
The first `.mfnt` in `.munix/fonts` is used, looked for on the internal user volume, then the microSD; a card swap
drops the card's file and bumps the counter, and a new card is searched again in the browser's server task (the
service shares it: every volume read stays in one task; `fontapp_finder`/`fontapp_rescan`). The base keeps the
file's extents and 4 cached sectors (0xC00 bytes of PMU-SRAM, a NOLOAD buffer of the product).
One request per string, not per character: the screen asks for every glyph of a string it is about to draw that the
cache lacks (`ui_text_prefetch`).

**Built so far (2026-12-24, ui/core):** text is decoded to code points (`ui_next_cp`: a malformed byte is one
replacement), each character resolves to the built-in glyph, the installed fallback (`ui_font_set_ext`, a glyph in
its strike's own format) or the replacement box, in drawing, measuring, cutting and the scene's ink and diff; the
ASCII paths are inlined, and T21 got slightly faster (scene SECOND 335 -> 322 µs).
**Step 2 (2026-12-24):** the file format and its reader (`services/res/fontfile.c`, 768 B: a 256-entry block table
per strike, one sector of offsets per block, a small sector LRU), the generator (`tools/fontfile.py`: Unifont 16 px
and Noto Sans CJK JP 11/13/17 px, the board's line order; `--chars` for a subset), the service (`services/appsrv/
font`, 328 B, on the browser's server) and the UI app's cache (`ui/glyphs/glyph_cache.c`: records as they arrive in a
ring, a 128-slot hash index, the oldest go first; the ring has 6 KiB of its own since 2026-12-26, because a cover is
now decoded between frames that draw text, so it can no longer share the JPEG decoder's work buffer). The cache asks again once a second whether the font set
changed. Host tests: the file against the generator record for record, and the cache's pictures against
a direct read in a pixel and a smooth font, both line orders, with evictions. In ap30emu with the 16.3 MB file
(Unifont + 3 Noto sizes, 42,121 glyphs each) on the internal volume, the Japanese folder and file names draw in both
themes, and a new 4-line Japanese list is complete in under 50 ms. Still to measure on the player: cold and warm
screens and the hit rate.

**In the UI app:** characters a file could not give for a moment are boxes only until the text is drawn again, after 0.25 s and then at growing gaps up to 32 s (M-069). A glyph cache of 10 KiB, the oldest glyphs out first (6 KiB until F-7: at Large, the smooth themes'
letters then pushed each other out at every track change). ui/core's `ui_font` gains an
optional fallback (`ui_font_ext`: a function from a code point to a glyph and its line data); the app's
fallback is the cache. Text measuring (`ui_text_width`, `ui_text_fit`) uses the same lookup, so cutting and
ellipses work for any script.

**Cost to measure (a test image, emulator and device):** a glyph from the cache (as built-in ones: ~8 µs smooth);
a miss (the request, one or two sector reads); a full list screen of Japanese names, cold and warm; the cache's hit
rate while scrolling a Japanese folder.

## Tokens
| Group | Tokens (draft 3 values) | Rule |
|---|---|---|
| grid | unit 4 | Every size and position is a multiple of 4, except type sizes and 1 px lines |
| space | xs 2, s 4, m 8, l 12, xl 16 | Gaps and paddings come only from this scale |
| type | caption 11/12, body 13/14, label 13/14 bold, title 13/14 bold, heading 17/16 bold, hero 24/32 bold (smooth / pixel px); Large text (Settings > Text size, F-5, D-039): caption 13/14, body 17/16, label 17/16 bold, heading 24/16 bold, title and hero as they are; the bars (status, now-playing) keep their Normal text | Text uses a role, never a size; Large moves each content role one step up this scale, never to a size off it |
| bars | status_h 20, now_h 24 (with the progress line), progress_h 4, status_percent off (the Battery % setting's default), now_artist off | Every screen has the same two bars |
| list | row_h 20 / 24 / 28 (compact / normal / large, D-026), 32 (large with Large text: Large text takes the next row height, so it keeps its spacing), icon 16 (12 until UI backlog L-8), icon_gap 8, pad 12, value_gap 8, scrollbar_w 3 | Every list is one component. A value takes at most what its label leaves (beside a long label, half the row) and is cut with an ellipsis there |
| content | margin 12 | The minimum gap between content and the panel edge, on top of the panel's own corner spans |
| cover | a 112, b 96 | The two Now playing layouts |
| progress | h 4, segment 8, handle 10 | |
| radius | row 6, cover 6, track 2 | Modern style only; retro is square everywhere |

The row heights move from D-026's first 18 / 22 / 26 px to the 4 px grid: 20 / 24 / 28 px.

## Colour roles
| Role | Used for |
|---|---|
| `bg` | the screen |
| `surface` | the status bar and the now-playing bar |
| `window` | retro windows |
| `select` | the selected row's fill |
| `text`, `text_dim` | primary and secondary text, icons in lists |
| `accent`, `on_accent` | the selection stripe, progress, the playing state; text on the accent |
| `divider` | hairlines, empty progress, empty segments |
| `border_out`, `border_in` | retro window borders (2 px outer, 1 px gap, 1 px inner) and the bars' edge line |
| `shadow` | the cover's drop shadow (modern), the word mark's shadow (retro) |
| retro only | `cursor`, a colour per sprite, `segments` (progress colours by position), `word` (word-mark letters), `eq`, `palette` (covers are ordered-dithered to it) |
| `panel` | raised panels that are not bars: the menu's tiles, the volume overlay; the `surface` unless a theme sets it |
| a theme's own (UI backlog S-4, S-5; the built-in themes set none) | `on_surface` (everything on the status bar and the now bar in this one ink, for a theme whose bars take its colour), `on_select` (the selected row's or tile's label, value and icon; such a band has no accent stripe, it is the mark), `band_cut` (the selection band's right end cut at 1:4, the top the longer edge), `nowbar` (the now bar's fill under a 2 px hem of the `surface`) and `on_nowbar` (the one ink on it; `on_surface` by default), `progress = "segmented"` (retro's segments, the unplayed ones filled in `divider`, with the round handle in `text` at the played end) |

**Themes (draft 3):**
* **dark** and **light:** modern style, smooth font.
* **retro:** coloured, MUNIX's own 16-colour palette; the retro default (D-029).
* **retro LCD:** MUNIX's own 4-tone palette.

**Theme files (UI backlog S-1, S-6; the format is going to change):** `.mthm` files in `.munix/themes` on the microSD or the internal volume. A file
names a smooth built-in theme as its base (fonts, icons, type sizes) and brings every colour role, the parts above and
up to five **marks**, each a one-colour coverage mask: the theme's glyph at 16 px (the playing track's row) and 32 px
(the menu's Now playing tile), its number for Now playing, and two numbers for the boot and charging screens. The app
checks the whole of its part (CRC-32, every length and box) before it uses any of it; a damaged file changes nothing.
The quiet number is drawn in the file's `quiet` shade, right-aligned on the content edge with its foot on the cover's,
always in the same place and size, with every title in every text setting (2026-12-27). A line of text that reaches its
height ends space.l before it, so nothing overlaps: in practice a long album name with Large text, and a long year line
gives up its year, never a figure of the track. A track without an album does not keep that line's height.

A product names its themes in its tokens file; the first one is what a fresh player starts with. MUNIX's four above stay
with MUNIX. The AP30 player, which started in retro until 2026-12-28 (D-029), has its own two, blue and pale.

A theme file needs its base theme in the image. An image with the theme files' service but without dark and light lists a file
and says "Damaged" when it is chosen, though the file is sound. The AP30 player has neither since 2027-01-01.

A theme may set `weight = "bold"`, which puts every text role in the bold weight. Both retro themes do, for the
chunkier pixel look.

## Components
| Component | Spec |
|---|---|
| **Status bar** | `status_h` tall, `surface` fill (retro: plus a `border_in` line). **Left:** the playback state (play / pause icon, `accent`). **Right:** the battery, sized from the icon box (22 × 12 at 16 px icons, the outline plus a 2 px tip), filled (modern) or in 3 segments (retro); the percent beside it when the user's Settings > Battery % is on (UI backlog L-10; a fresh store starts from `status_percent`). Before the battery, space.m apart (two groups: twice the gap inside one): the **volume**, a speaker icon (a muted one when muted, the level then `text_dim`), space.s, and the level, 0 to 100, in role caption, or with a percent sign, or the dB ("-38.5", level 0 "Off"), by Settings > Volume unit (UI backlog L-9, L-14; when the volume changes, whoever changes it, an overlay over the content band shows the same in role hero (dB with its unit) above 30 progress segments for the whole scale, those past Settings > Max volume only 2 px high; a detent that the limit refuses puts "Max volume" in the segments' place. A changed limit opens no overlay, it would hide the row being set. It stands in a `surface` panel of radius `row` (retro: a window), until `UI_VOL_OVERLAY_MS` after the last change; the same panel counts down the pause at a USB plug-in, "Resuming playback in 5 s" in role title over "Press Play to resume now" in role caption, both `text`, until the music goes on, and the volume takes the panel while it changes (UI backlog L-15)). **Title** (role title) centred between the two sides, cut with an ellipsis; a title that would be cut beside the play / pause icon takes the icon's room (the now-playing bar shows that state too, M-051). Now playing has none (the screen is self-evident, and the bar holds its state). Retro text is in capitals. |
| **Now-playing bar** | `now_h` tall at the bottom of every screen except Now playing. The play icon, the track title (role body; artist too if `now_artist`), and the time on the right (role caption): elapsed / length, or only the elapsed time when the theme sets `now_time = "elapsed"` (both retro themes, which leaves room for the bold title). Its last `progress_h` rows hold the progress: a 2 px line (modern) or segments (retro). With nothing loaded: no icon, no time, no progress; while the track's length is not known, the elapsed time alone. |
| **List** | Rows of `row_h`, each with an optional icon, a label (role body; the selected row's label is role label in modern) and an optional value (role caption, right-aligned). The text column is shared by all rows: the deepest corner span among them plus `pad`. **Selected:** modern = `select` fill with radius `row` and a 3 px `accent` stripe; retro = the 8 × 8 cursor sprite plus a `select` fill. **Disabled:** `text_dim`. Dividers (modern only) run between unselected rows. Scrollbar: `scrollbar_w` wide, rounded (modern) or a dotted track (retro). |
| **Window** | Retro only. 2 px `border_out`, 1 px gap, 1 px `border_in`, `window` fill. A list inside it uses the window's inner box instead of the panel spans. |
| **Cover** | Modern: corners of radius `cover` with a shadow 2 px right and 3 px down. Retro: a 2 px `border_out` frame with a 1 px `border_in` inside it, and the picture ordered-dithered (4 × 4 Bayer) to the theme's palette. The picture is centred in the box (letterboxed) and drawn row by row as the JPEG decoder produces it (`ui_cover_row` is a `jpeg_row_fn`), with no picture buffer. Dithering: through a generated 512-entry table (3 bits per channel to the nearest palette colour, 1 KB) for a larger palette, by brightness for 4 tones; no division per pixel. Without a picture: a note icon in the empty box, which has the `select` shade, or the `panel` shade when the theme's selection is its own colour (the icon, in `accent`, would vanish on it). |
| **Progress (Now playing)** | Modern: a `progress.h` track with radius `track`, the played part in `accent`, and a `handle`-sized knob in `text`. Retro: `segment`-pitch blocks, played ones in the `segments` colours and the rest outlined in `divider`. The times sit below it, role caption. With nothing loaded the band stays empty (UI backlog L-6); while the track's length is not known, there is no time left. |
| **Info line** | Format, rate and bit depth of the file on the left (short since 2026-12-28, "FLAC 96 / 24", the depth for lossless formats only; UI backlog L-11); the processing state on the right ("EQ" when the EQ is on, empty when the path is bit-perfect; the volume is in the status bar). Role caption, `text_dim` (retro: `text`). |
| **Icons** | Modern: drawn 12 × 12 (folder, note, play, pause, settings, library). Retro: 8 × 8 sprites of our own, centred in the 12 × 12 box. |
| **Equalizer sprite** | 4 bars, 2 px wide at a 3 px pitch, up to 10 px tall; `accent` (modern) or the `eq` colours (retro). |

## Screen template
A screen is: the status bar, a content area, then the now-playing bar. The content area runs from `status_h + s` to
`H − now_h − s`, and across each row from the content columns: the panel's visible span, then `margin`.

| Screen | Content |
|---|---|
| Main menu | Modern (since UI backlog L-4): a 2 × 2 grid of tiles, each the item's icon at twice the icon size above its label, the selected tile in `select`, the others in `surface`; Up / Down change the row, Left / Right the column. Retro: a list of large rows: the word mark (role hero, one `word` colour per letter, shadow 2 px), then the list in a window. Library is disabled in an image without the library service (value "soon"). |
| Library | Lists opened one from another, up to four deep; Back returns to the row each was opened from. First screen: Favourites, Artists, Albums, Songs, Genres, Playlists with their counts; Storage only when both volumes hold music. Artist: "All songs", then albums by year. Genre: its artists, "All songs" on top. Album: track order, number and title, length as the value. Songs: the artist as the value, left out where only a scrap would fit; the title gets the room first. Favourites: newest first. The playing song has the play icon, as in Folders. OK on a song plays it and goes on through the list. Holding Up / Down: rows, then letters in lists sorted by name; Left opens A-Z in the long ones (see the player's look); Folders goes by pages. While a volume is read for the first time: "Reading your music", n of m songs, "You can play from Folders meanwhile". When the lists change, the selected row is found again by its identity. |
| Folders | One list of normal rows: folders first, then tracks with their length as the value. The row of the track the player has open has the play icon, or the theme file's glyph, in place of the note; the folder that holds that track has the same mark in place of the folder icon in the list above it (told by the folder's exact id, once a track is open; the levels above it stay unmarked, UI backlog A-9). Back goes up a level and selects the folder just left, its neighbours in view (from a volume's top: that volume in the list of the two), also after a restart or a card swap. When the card comes back, or stopped answering for a moment, and the same folder has as many rows as before, the selection stays on its row (M-057). A folder without music, or no volume to read, shows one dimmed row, "No music here", that nothing selects or opens (L-17). A folder that can't be read says "Can't read this folder" in the same place and is tried three more times, a second apart; after that only when it is opened again or a card comes or goes (M-066). Scrollbar. The title is the current folder's name. A frame never waits for the card (UI backlog C-9): a row not read yet draws empty and the selection moves at once, then the rows are read and the page drawn again before any key that came meanwhile; while a key repeats or the wheel turns, rows are read as they are drawn, so each page passed shows its names. |
| Now playing (a, cover left) | The cover of size `cover.a` at the content's left. To its right: the title (role heading, up to two lines), the artist (body), the album (body, `text_dim`), year and track (caption, `text_dim`), and the equalizer sprite at the cover's bottom edge. The title is cut last, since it names the track: when two title lines and every line under them do not fit beside the cover, the year line gives way, then the album line, before the title is cut to one line (Large text: "Morning / Light", the artist, the album). Below: the progress, then the info line. No now-playing bar. |
| Now playing (b, cover top) | The cover of size `cover.b`, centred. Below, centred: the title (heading) and artist · album (body, `text_dim`). Then the progress and the info line. |
| Now playing (the player failed) | In place of the track, centred in the content band: "Can't play" (heading), the cause (body) and the fix (body, `text_dim`), wrapped at spaces and never cut (UI backlog L-12). No progress, no cover. A folder asked for that could not be opened says it here too: "This folder can't be read" or "The storage can't be read", with "Choose another in Folders" (M-066). |
| Now playing (nothing loaded) | After 2 s with nothing loaded: "Nothing playing" (heading) and "Choose a track in Folders" (body), placed as the message above (UI backlog L-16). The 2 s keep it away while the player opens the track to go on with. |
| Track menu | Holding Function (as set at first) opens it over any screen, for the track playing: Favourite (Yes / No), Repeat track (On / Off), EQ (the preset, as in Settings) and Show in Folders, which lists the track's folder with the track selected in the middle of the page; it is dimmed while no track is open or its card is out. OK acts; Left and Right step the others. Favourite is there only in an image that keeps favourites, from the start, dimmed while no track is open; when a change can't be made or kept, its value says why: "List full", "Busy", "Can't read" or "Yes, unsaved". Back, or Function held again, closes it: the screen under it is as it was left. Function's short press goes on to Now playing. The now-playing bar names the track, so the title is "Track menu" (UI backlog B-8). |
| Settings | One list of normal rows with each setting's value: the look first (Theme, Font, Text size, Row size, Cover, Battery %), then Volume unit, Max volume, Wheel, Screen off, Backlight, EQ, EQ bands, Keys, Long press, About and Power off. Max volume steps by one (a held Left or Right repeats), and going past 81, the loudest level before the scale reached the DAC's full output, needs a second OK: the row then reads "Hearing risk" and "OK?", any other key is a no. Power off needs two presses of OK: the first shows "Press again", any other key takes it back; the row is there only where the system can switch off. OK on Keys lists the eight keys, each with the action of its short press: a key's own action, one of the player's (Next, Previous, Forward 10 s, Back 10 s, Mute), Track menu or Nothing (Up, Down, OK and Back each stay on some key). OK on Long press, the row below, lists Left, Right, A, B, Function and Play with the action of a long press (400 ms): OK, Back, Now playing, Play / pause, one of the player's, Track menu or Nothing; at first Function's is Track menu and the others' Nothing. A key with a long action does its short one when it is released before that; every other key acts when pressed. Up and Down have no long press, since held they scroll, and on Max volume Left and Right repeat instead. Each list ends with its own reset (UI backlog B-7). With the screen off the system applies the same two lists itself, for the player's actions and Play / pause only (UI backlog B-9): Left, Right and Play without an entry keep Previous, Next and Play / pause, and every other key does nothing. Until munix 56cf283 Function's own action was Nothing, so another key set to Nothing before then takes Now playing until it is set again (no release had it). Function's own action is Now playing: it opens that screen from any other, and pressed there it goes back to the screen, list and row left, as Back does. About's values are read again each second while it is open. While the file playing runs fewer EQ bands than chosen, or none, the EQ row's value gives the player's reason after the preset: "Bass · off (DSD)", "Bass · reduced" (UI backlog L-13; no count, which is the player's). OK on Theme opens the list of themes: the built-in ones, then the theme files by name, each with a 16 × 16 swatch (left half the ground, right half the theme's colour, framed in the row's ink), "In use" on the current one and "Damaged" on one that was refused; Left / Right on the Theme row step through the same list. |

## The AP30 player's look (munix `products/ap30-player/ui/look`, 2026-12-28)
One look in two colourings, **blue** (`#222d63`, `#3b4b8e`, `#9caee6`, `#f6edd3`; the default, stored as 5) and **pale**
(`#d3d8c6`, `#abb29e`, `#535b49`, `#1b1f1b`; stored as 4): ground, light shade, second text, ink. Numbers 0 to 3 stay
MUNIX's and are never used again for another theme; a number the image doesn't have shows its first theme. Where this
section says nothing, the tables above hold. Host tests: `test_ui_look_host.py`.

| Part | Rule |
|---|---|
| Sheet | Flat, on cells of 8 px. A band of 24 px at the top and one at the foot, in the light shade; eight rows of 24 px between them, the last for the playing song. Areas may run under the glass's round corners, text and signs never: text starts 16 px from the straight side |
| Head | Where you are, in capitals; at the right the volume and the battery, each behind its sign, also when the battery shows its number |
| Foot | What the keys do now, in the order they have under the glass: left pill, D-pad, right pill, B, A. A key without a use here is not named |
| Selection | The row with its shades turned round. No icons in rows, but in lists of songs and folders two small signs before the name: the triangle, which means "playing" and nothing else, and a small folder for a row that holds more |
| Home | The library's first screen: Artists, Albums, Songs, Genres, Playlists, Folders, Settings. The playing song's line under them can be chosen like a row and opens the song. Where the library is not switched on, home is a menu of Now playing, Folders and Settings |
| Function | Home from anywhere. Pressed again there it returns to the screen, list and row it was pressed at; when home was reached another way, it goes to the song. The foot says which: BACK or SONG |
| Back from the song | To the list it was opened from, at the song that plays now, when it is in that list |
| Song | The cover in the four shades, each picture spread over all of them, or in full colour (Settings > Covers). It is there at once when the screen comes back; after a skip its box is empty until the new one is decoded. Then the title, artist and album; the time in segment digits, the dark segments showing; 37 whole progress cells; the format line. At the foot's left "Next" and the title of the song that follows by itself: empty until the player knows it, and with the song on repeat |
| Format line | "FLAC 96 / 24": the format, kHz, and the depth for lossless formats only. No "HR" flag: the figures say it |
| Volume | A sheet from the bottom edge, 48 px high, in the bands' shade, only while it changes. It covers the last row and the foot |
| Notes | What the player has to say stands on the foot, one row, or three with the reason; the foot names the key that answers |
| A-Z | A list sorted by name and longer than the screen names Left for A-Z in its foot. It opens every letter at once, ten in a row, those without names faint, the kana only where there are such names, with the first name at the chosen letter and how many there are. OK goes there, Back closes it. Up / Down held goes by rows, then by letters, with the letters round the current one on the sheet. Left never goes back; Back does |
| Settings | Five groups: Sound, Screen, Buttons, Music, System; under a group's rows stands what the chosen one is for. Theme is called "Colours". Row size and Cover are not there (one row size, one place for the cover), nor Font (pixel letters only) |
| Level | A setting in percent (Brightness, Highest volume; both from 1 to 100) is set on a sheet that stands on the foot, 48 px high like the volume's: name, number, bar. The wheel and all four arrows change it and it acts at once; OK or Back closes it. Brightness goes in steps of 5, below 10 in steps of 1, and stops at both ends; it is never 0. The bar shows a block from 1 % on. The question about a loud highest volume is asked on the sheet, with YES and NO in the foot |
| Brightness below 10 % | Lower than what was kept, it is shown at once but only tried, not saved. Two seconds after the last step, or with OK, the sheet becomes a question: "Keep 5 %?", "Hard to see in bright light", and two boxes, Keep and "Back to 40 %" with the seconds left. Back is chosen from the start and answers for itself after 15 s; Left and then OK keeps the new value. An OK within 0.4 s of the question is ignored, as it was meant for the sheet. Back, Function and the screen going off bring the old value back, and so does the system alone if the app is gone |
| Equaliser | One screen: five columns of 48 px, 60 Hz to 12 kHz, 12 pieces of 4 px up and down from a middle line, a piece per dB; the chosen column has its shades turned round. The preset's name at the left, the chosen band and its level at the right. Left / Right choose a band, Up / Down change it, OK is the next preset, after the last the listener's own. A preset's columns are its filters' real curve at the five bands; a change there begins from it |

## Implementation (munix ui/core, the player's ui/screens)
The building blocks are MUNIX's: `ui/core`, `ui/scene`, `ui/pages`, the fonts and the themes. The music player's own
screens belong to the AP30 player and are in `products/ap30-player/ui/` (since 2026-12-28): `screens`, `scenes`, `shell`
and the UI app. Below they are called the player's ui/screens, ui/scenes and ui/shell.

* **Generated per product and board** (the `[[generated]]` entries of ui/core; D-030):
  * the fonts (`tools/strokefont.py`);
  * the themes, sizes, icons and sprites (`tools/uitheme.py`): colours already in RGB565, each text role resolved to
    its generated font (both styles for a modern theme), the modern icons rendered smooth from
    `ui/fonts/munix-icons.strokes`, and the retro sprites from `ui/theme/sprites.txt`;
  * all in the board's frame-buffer order.
* **ui/core** draws the components above onto a canvas inside the panel's visible row spans; the product passes in
  the board's corner insets.
  * Fills write two pixels per 32-bit store, eight words per loop.
  * Text on a component's own fill uses `ui_text_bg`.
* **The player's ui/screens** builds the screen template's screens from those components, and holds what only a music player needs
  (`player.c`, 2026-12-28): the now-playing bar, the volume and plug-in popups, the progress, the cover. A firmware that
  plays nothing leaves it out. `munix/ui_draw.h` has what a firmware's own components are drawn with, and `ui_popup()`
  is the general popup: a title, a line more, one key with what it does.
* **ui/pages** (2026-12-28): the screens of a small firmware, so that a second one doesn't write them again. A page
  is a constant table: what it shows now (which also says when that changes by itself), what its keys do, its key hints,
  or its rows (settings with a value and choices, or a list made as it is shown). A stack of up to 6 with Back; a popup
  that takes the keys. It builds nodes of ui/scene, so only what changed is drawn and sent. It knows no kernel, display
  or board: the owner waits, passes events on and sends the rectangles. What a held key does in a list is one piece of
  code for it and the player's shell (`munix/ui_nav.h`). Not in it yet: key remapping, rows left out.
  * **Key hints** stand in the band under the content, where the player has its now-playing bar: a fixed place, centred as
    one group, a cap for the key and a word for what it does now. While a popup asks something they are the popup's.
  * Code 1.4 KB, with the nodes 1.9 KB and the scene 7.5 KB; RAM 2.6 to 5.9 KB by the scene's size [measured, -Os], which
    the product sets (`[ui] scene = { nodes, arena }`).
* **A product's choice** (`[ui]` in its image.toml, 2026-12-28; without it everything is made, as before): `name` (shown
  on screen), `themes`, `styles`, `large_text`, `chars` (per text role, the only characters made; one that is missing
  shows as an empty box). Settings leaves out a row without a choice; the theme's stays while an app offers
  theme files. Measured for one theme, one style, no Large text and
  a clock's characters at the hero size: fonts and themes 21.3 KB in place of 58.5 KB. The name must fit the
  screen at the hero size; the build says so.
* **Host test:** every screen in every theme and both font styles is drawn on a row-major and a column-major canvas.
  The two must be identical, and every pixel must be drawn (`tools/tests/test_ui_screens_host.py`;
  `UI_SHOTS=DIR` keeps the screens as images).
* **Cost:** one full screen in ap30emu at 200 MHz (T18).

  | Screen | Retro | Dark |
  |---|---|---|
  | Main menu | 2.3 ms | 2.0 ms |
  | Folders | 2.7 ms | 3.1 ms |
  | Now playing | 1.7 ms | 2.0-2.2 ms |
  | Settings | 2.5 ms | 2.6 ms |

  That is 10-18 % of a panel frame. Before word-wide fills and no overdraw under windows it was 4.3-7.0 ms.
  The next saving is for the screens' owner: redraw only what changed, e.g. two rows for a selection move.
* **Covers (T18):** a 240 × 240 JPEG decoded into the 112 px box takes 55 ms in ap30emu, almost all of it the
  decoder (T16 measured a 150 × 150 cover at 96 ms on the device). So a cover is decoded once per track, and never inside a frame (2026-12-26):
  Now playing is drawn at once with the empty box, then the app decodes a slice a pass of its loop (`jpeg_slice`) and
  keeps them packed (4 bits a pixel, in colour), with keys, the time and track changes served in between. Once whole it is
  drawn, and again from the packed copy each time the screen comes back, without a read (2026-12-28; before, each return
  decoded again). A decode stops when the track changes and waits while a list has its memory. The next track with the same
  picture (its length and 192 bytes from inside the coded data, hashed) keeps the cover on the screen. When Now
  playing updates its progress, only the progress area is redrawn, never the cover; that is partial redrawing, for
  the screens' owner.
* **Info line:** keeps its case in every theme, so units read "kHz" in retro too.
* **The shell (the player's ui/shell, T19):**
  * owns the screens and turns input events into navigation;
  * takes data and playback from its owner through callbacks, and keeps its own UI preferences (`struct ui_prefs`),
    handing each change to its owner: the settings service in the base, `SET_PUT` in the UI app (since 2026-12-24,
    so the shell builds into an app; services.md § 9, T23);
  * in a list, a held Up / Down moves a row each repeat, then a page each repeat after 1.2 s (stopping at the ends);
    the wheel turned fast moves 2-3 rows a detent (UI backlog B-2);
  * redraws only what changed, through the scene (below; since UI backlog C-8, 2026-12-25): an event only marks the
    screen changed, and the scene rebuilds it and paints the pixels that differ. `ui_shell_draw` draws the whole
    screen: the reference, and the way of an image without the player's ui/scenes. Until C-8 the shell had hand-written partial
    redraws (four list rows for a selection move, the progress band each second, the status bar for the battery).

  Every scene draw is host-tested against a full redraw of the same state (`test_ui_shell_host.py`,
  `test_ui_scene_host.py`). In ap30emu a selection move takes 1.1 ms to draw and 1.5 ms to flush (T19).
* **Only the drawn rectangles go to the panel (D-030):**
  * The shell reports the boxes it drew, and the display service keeps up to four dirty rectangles.
  * A band shorter than 4/5 of the screen goes as a gather DMA of just its pixels: one panel window and one mode change
    for the whole rectangle, the native rows as linked blocks (40 descriptors, 800 bytes), and one drain at the end.
    A mode change drains the VOP FIFO for at least about 10 us, which per-batch windows had multiplied.
  * A selection move's flush: 4.8 ms (the whole frame) became 1.8 ms in ap30emu (T19).
  * The host tests check that a draw changes nothing outside the boxes it reports.

## Declarative updates: the scene (ui/scene, the player's ui/scenes) [P, prototyped]
The idea taken from React: a screen is a function of the state. The UI rebuilds the whole screen's description on
every change, and the toolkit works out which pixels differ. The hand-written dirty flags and their dependencies
go away. They had needed two fixes (the divider depends on the selection; the highlight runs under the scrollbar).
React's descendants Svelte and Solid show that the diff itself should be cheap and specialized. On the RKNanoD it is
built to be more efficient than the hand-written redraws, not only easier.

**How it works:**
1. **Build.** A screen's builder adds nodes in painting order. A node is a box, a key, a paint function and its
   arguments: values and inline strings, never pointers into per-build memory. A node's arguments hold what it shows
   in pixels, not the state behind it. The progress bar holds its end x, which moves one pixel every few seconds, not
   the elapsed seconds. A list row holds only whether it and the row below it are selected (its divider), not the
   selection index. So a node changes only when its pixels do.
2. **Diff.** Nodes are matched by key and compared by a hash of their arguments:
   * a changed node damages its old and new boxes;
   * a text node damages only the ink boxes of the glyphs that differ: "1:23" to "1:24" is one digit;
   * a node may bring a diff hook: the progress bar reports only the segments or the stretch of bar between its old
     and new ends.
3. **Merge.** The damage is merged into at most 4 rectangles by the board's flush cost: about 125 µs per rectangle
   sent and 66 ns per pixel (T21). An expensive node, a cover's 55 ms decode, is never pulled into a merge.
4. **Paint.** For each rectangle, every node that meets it is painted, back to front, clipped, and minus whatever a
   later opaque node covers. No pixel is painted that a later node paints over. A node may be opaque on the
   background (`UI_NODE_ON_BG`, 2026-12-24, UI backlog C-4): a list row whose background is what the nodes under it
   paint there. It stays opaque for the diff and the scroll, but a paint pass does not count it as covering: the
   background under it is painted first and the row skips its own fill. On the AP30's column-ordered frame buffer a
   fill across the screen is one run per column, so each row filling its own band had cost a screen change 80 % of
   its extra time over the hand-written path (ap30emu profile). T21: a screen change 3191 -> 2535 µs (the
   hand-written path 2510), navigation 1217 -> 1025 µs.
   An overlay is drawn over the screen as it is (`UI_NODE_OVER`, 2026-12-26): when such a node appears, nothing
   under it is repainted, only it and the nodes after it in its box, after the rectangles and sent as one more
   (joined to the last if there are 4 already). When it goes, its box is damage as any node's. The volume overlay is
   two nodes: that frame, whose arguments leave the level out, and an opaque core (the box less its rounded corner
   rows) that holds the level, so a detent repaints the core alone and never a cover under it.
5. **Scroll (2026-12-24, UI backlog C-1).** A builder may say that an area's pixels move by dy rows
   (`ui_scene_scroll`). The commit moves them in the frame buffer (per column on the AP30, where columns are
   contiguous), and moves the previous build's movable nodes (`UI_NODE_MOVES`: a list row, whose hash leaves out
   its position) with them. A moved node that matches its next one by key, hash and box is not repainted. The rest
   is damage: the strip that comes in, a row that leaves the area, the parts of other nodes (the scrollbar) the move
   carried along. Inside the area nothing is merged, since the area is sent whole. Rows are keyed by their item,
   and the list builder finds dy from where its first or last item was. Skipping a node needs its hash and box to
   match, so a wrong dy costs only time, never a wrong pixel. A selected row of the modern themes follows the
   panel's rounded edge at its height, so it is not movable. T21: a scroll draws in 2489 µs instead of 3323 µs and
   sends the same pixels. The sending cannot shrink, since the panel runs in landscape (MADCTL MV), so a
   controller scroll would move columns.
6. **Memo (2026-12-25, UI backlog C-4).** A builder may wrap a group of nodes that changes rarely in
   `ui_scene_memo(key, hash of its inputs)`. When the previous build (same epoch, built without overflow) had the
   group with the same hash, its nodes and arguments are copied with their hashes and the builder skips them
   (React's memo). Now playing's background, cover and track texts and the now bar's icon and title are such groups:
   a playback second then builds only its times, the progress bar, the info line and the status bar. The epoch also
   holds the font set's generation (`ui_font_gen`): the text diff compares code points, so a new font file under
   the same names repaints the whole screen. T21: a playback second 323 -> 220 µs (the hand-written path 453), an
   unchanged rebuild 192 -> 105 µs.

**What it costs:**
* Fixed memory: two node lists of 48 nodes and 1536 bytes of arguments each, no heap. Since 2026-12-24 (UI backlog
  C-5) a node is 20 bytes on the M3 (16-bit boxes, the paint and diff functions by a one-byte kind index), 5 KB for
  both lists instead of 7.2 KB.
* Optional: an image without the player's ui/scenes carries none of it and draws whole screens (`ui_shell_draw`).
* Stack: the scene's draw needs 4.4 KB at worst (gcc `-fstack-usage`: `ui_shell_draw_scene` and `ui_scene_commit`
  1.6 KB each), so a task that draws has 6 KB (the UI app, T19, T21).

**Correctness:** the host test (`test_ui_scene_host.py`) runs the shell's script through the scene and a full redraw
after every step, in all four themes and both layouts. Both must be identical, and nothing may change outside the
scene's rectangles. (Until C-8 it ran the hand-written path too.)

**Measured** (T21, ap30emu 200 MHz; means per step, draw + flush):

| Kind | Hand-written | Scene | Saved |
|---|---|---|---|
| Playback second (the steady state: hours) | 1069 µs, 8169 px | 559 µs, 397 px | 48 % (CPU 29 %, bus 59 %) |
| Play / pause, battery, new track | 2162 µs | 1419 µs | 34 % |
| Navigation | 4304 µs | 3862 µs | 10 % (CPU +4 %) |
| Screen change | 7080 µs | 7464 µs | −5 % |

A screen change paints everything either way. The scene then adds its build, the hashes and rows that clear their
own band.

The table is from the first prototype (draw + flush). Later T21 figures (draw only, ap30emu, 2026-12-24) are in the
UI backlog and munix `docs/t21.md`: with the scroll move (C-1) and the rows on the background (C-4) the scene is
faster than the hand-written path on navigation (1025 against 1499 µs) and level with it on a screen change (2535
against 2510 µs).

**It replaced the hand-written path** (UI backlog C-8, 2026-12-25): the shell has one incremental path. T21 now
compares the scene with full redraws (a navigation step 981 µs to draw against 2881, 15696 pixels sent against
71040). **Next:**
* **A device run of T21,** to calibrate the cost model on the real panel path.
* **Further on:** "nothing changes until t" from the nodes, so the UI sleeps until the next visible change. The
  progress bar knows when its next pixel is due.

## Rules
* **Panel shape:** content stays inside the visible span of its own rows (architecture.md § 6.5). Bars fill the
  whole width; their content sits inside the span.
* **Fitting:** text that doesn't fit is cut with an ellipsis, never wrapped. Two exceptions: the Now playing
  title, which may take two lines; and the fix on the failed player's screen (UI backlog L-12), wrapped at spaces
  and never cut, since it says what to do and must read whole.
* **Case:** retro shows text in capitals; modern keeps it as written. The info line keeps its case everywhere
  (units).
* **One source:** a new screen uses these components. A new visual need becomes a token or a component here first.
* **Review:** drafts are rendered by `tools/uidraft.py` from the tokens file and the board file. Drafts 1-2 were
  exploratory; draft 3 is the first built only from tokens (2026-12-23).
