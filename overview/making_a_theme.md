# Making a theme

> [!WARNING]
> **The theme file format is going to change.** A theme you make now will probably have to be converted later. There is no date yet.

> [!IMPORTANT]
> **The AP30 player in today's source can't use theme files.** Since 28 December 2026 it has a look of its own in two
> colourings, blue and pale (**Settings**, then **Colours**). A theme file builds on MUNIX's dark or light theme, and the
> player no longer contains those, so it shows the file as "Damaged" even when nothing is wrong with it. Theme files stay a part of MUNIX, for
> firmwares that have the dark or the light theme. To try this page, use the source from just before the change (step 3).

A theme file changes the colours of a firmware built with MUNIX, and can add small one-colour drawings. It is a file on the
card: you do not build the firmware for it, and you need only Python 3.11 or newer and the
[munix source](https://github.com/ensui-dev/munix). This page makes one from start to finish.

## 1. Write the colours

Save this as `ocean.toml` anywhere you like:

```toml
[theme]
name = "Ocean"
base = "dark"
bg = "#0a1420"
surface = "#12263a"
select = "#1f4a66"
text = "#e8f1f5"
text_dim = "#8aa4b3"
accent = "#4fc3f7"
on_accent = "#0a1420"
divider = "#274156"
shadow = "#000000"
```

All eleven lines are required.

| Key | What it colours |
|---|---|
| `name` | the name in Settings: 1 to 15 plain ASCII characters |
| `base` | `"dark"` or `"light"`: which built-in theme gives the font, icons and sizes. The retro themes can't be a base |
| `bg` | the screen |
| `surface` | the status bar at the top and the now-playing bar at the bottom |
| `select` | the row that is selected |
| `text`, `text_dim` | main text; second lines, values and list icons |
| `accent`, `on_accent` | the selection stripe, the progress bar, the playing track; text on the accent colour |
| `divider` | thin lines, and the part of the progress bar that is still empty |
| `shadow` | the shadow under the cover |

**Choosing colours that work:** the screen is 2 inches wide and is often read outdoors. Keep a strong contrast between `text` and
all three of `bg`, `surface` and `select`, because text is drawn on each. `text_dim` must still be readable on them. The screen
shows 65,536 colours, so two very close shades can look the same.

## 2. Build the file

In the `munix` folder:

```
python3 -I tools/themefile.py build --board boards/ap30/board.toml --out OCEAN.mthm ocean.toml
```

It prints what it made:

```
Ocean on dark, version 1, columns, 144 bytes (144 for the app), sound
```

A wrong or missing key stops it with a message. `python3 -I tools/themefile.py show OCEAN.mthm` shows what is in a theme
file.

## 3. Look at it

The last source in which the player uses theme files is `87ae156`. Get it with `git checkout 87ae156` in the `munix`
folder and build the player from it ([how to build it and the emulator](getting_started.md)); `git checkout main` brings
you back afterwards. Then put the theme into the folder `MUNIX/THEMES` of a card folder and start the player:

```
mkdir -p card/MUNIX/THEMES
cp OCEAN.mthm card/MUNIX/THEMES/
../ap30emu/build/ap30emu build/ap30-player/AP30PLAY.IMG --sd-dir card
```

In the player, open **Settings**, then **Theme**, and choose your theme in the list (after the four built-in ones). To try the next version, build the file again and restart the emulator.

* The list has up to 32 theme files, sorted by name. The player also looks on its internal storage; if both places have a theme
  of the same name, the internal one is used.
* A file that is damaged is shown as "Damaged" and changes nothing.
* The player keeps a copy of the chosen theme, so it stays when the card is out.

## Optional parts

More colours, all in `[theme]`:

| Key | Effect |
|---|---|
| `on_surface` | one ink for everything on the two bars, for a theme with strongly coloured bars |
| `on_select` | one ink for the selected row; the row then has no accent stripe |
| `nowbar`, `on_nowbar` | a colour of its own for the now-playing bar, and the ink on it. `on_nowbar` needs `nowbar` and `on_surface` |
| `panel` | the menu's tiles and the volume box |
| `band_cut = true` | cuts the right end of the selected row at an angle |
| `progress = "segmented"` | a progress bar made of blocks; the normal one is `"line"` |

**Marks** are drawings in one colour, made from grey PGM pictures (white = ink):

```toml
[marks]
list = "glyph16.pgm"
big = "glyph32.pgm"
```

| Key | Where it shows |
|---|---|
| `list` | 16 pixels: on the row of the playing track |
| `big` | 32 pixels: on the menu's Now playing tile and on the start screen |
| `quiet` | a number or sign on the Now playing screen |
| `boot_number`, `charge_number` | on the start screen and the charging screen |

The paths are relative to the `.toml` file. A `[screens]` block sets the colours of the start and charging screens (`field`, `panel`,
`mark`, `ink`, `track`, `quiet`). One theme file holds at most 8 KiB, and the part the player keeps in memory at most 2 KiB.
The tool says when a drawing is too large.

What each part means in the design: [UI design system](../specs/ui.md), "Colour roles" and "Theme files".

## Sharing a theme

Draw your own marks. Do not put logos, characters or artwork of others into a theme that you give away.

## Changing the built-in colours

This means building the image again.

* **The AP30 player's** blue and pale are in `products/ap30-player/ui/look/tokens.toml`.
* **MUNIX's** four themes (dark, light, retro, retro LCD), for other firmwares, are in `ui/theme/tokens.toml`.
