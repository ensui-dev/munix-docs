# Your first app

An app is a small C program in a `.mapp` file. MUNIX loads it from the `APPS` folder of the microSD card, gives it a part
of the screen and the keys, and keeps it away from the rest of the system. In this tutorial you write a counter, build
it, and run it in the emulator.

> **Where apps run today:** the launcher is part of the test images M10b, M11a and M11b. A newer test image,
> [T29](../milestones/t29.md), has a home screen that opens apps from the hidden folder `.munix/apps` and comes back when they end; so far it has only run in
> the emulator. The [player image](../milestones/ap30-player.md) does not start apps from the card yet. The app interface has version 1.4
> and can still change until [kernel v1](../milestones/releases.md).

You need the tools and the source from [Getting started](getting_started.md). Run every command in the `munix` folder.

## 1. Write the program

Make the folder `apps/counter` with the file `counter.c`:

```c
/* SPDX-License-Identifier: MIT */
#include "munix/app.h"

#define BG APP_RGB(0, 0, 48)
#define FG APP_RGB(255, 255, 255)

static int count;

static void draw(void)
{
    char s[2] = { (char)('0' + count), 0 };
    app_gfx_text(120, 80, s, FG, BG, 4);
}

int app_main(const struct app_start *st)
{
    (void)st;
    int w, h;
    if (app_gfx_info(&w, &h) != APP_OK)
        return 2;
    app_gfx_fill(0, 0, w, h, BG);
    app_gfx_text(60, 40, "UP / DOWN: COUNT   B: QUIT", FG, BG, 1);
    draw();
    for (;;) {
        struct app_event e;
        app_input_wait(SYS_FOREVER);
        while (app_input_get(&e) == 1) {
            if (e.type != APP_IN_PRESS)
                continue;
            if (e.key == APP_KEY_UP && count < 9)
                count++;
            if (e.key == APP_KEY_DOWN && count > 0)
                count--;
            if (e.key == APP_KEY_B)
                return 0;
            draw();
        }
    }
}
```

What happens here:

* The program starts in `app_main`. When it returns, the app ends and the number is its exit code.
* The app asks for the size of its window, and does not assume it. (0, 0) is the top left corner. What lies outside the window is cut off.
* Text is drawn in cells of 6 × 8 pixels, times the last number (1 to 4). One call takes up to 64 characters.
* `app_input_wait` sleeps until a key arrives. An app that waits this way uses no processor time.

## 2. Describe it

Next to it, `component.toml`:

```toml
[component]
name = "app-counter"
layer = "app"
origin = "own"
licence = "MIT"
sources = ["counter.c", "../../sdk/src/crt0.c", "../../sdk/src/libc.c"]
ldscript = "../../sdk/app.ld"

[app]
file = "counter"
name = "Counter"
id = "org.example.counter"
version = "1.0.0"
perms = ["display", "input"]
stack = 2048
```

| Key | Rule |
|---|---|
| `file` | the file's name without `.mapp`: 1 to 8 characters, lower-case letters, digits and `_`, a letter first |
| `name` | what the launcher shows, up to 16 ASCII characters |
| `id` | a name of your own in reverse-domain form, up to 32 characters |
| `perms` | what the app may use: `display`, `input`, `player`, `music`, `settings`, `system`, `font`. Ask only for what you need. `player`, `settings` and `system` are meant for system apps |
| `stack` | bytes, a multiple of 8, at least 1024 |

`crt0.c`, `libc.c` and `app.ld` come with the SDK: the start code, a few memory functions, and the linker script.

## 3. Build it

Apps are built as part of an image. Make the folder `products/my-app`, copy `tests/images/m10b/image.toml` into it, and
change three things in the copy: the name, the list of components (add `"apps/counter"`), and the output file.

```toml
name = "my-app"
# in components, after "apps/snake":  "apps/counter",
image = "MYAPP.IMG"
```

```
make PRODUCT=products/my-app/image.toml
```

This writes the image `build/my-app/MYAPP.IMG` and your app `build/my-app/apps/counter.mapp`.

## 4. Run it

Make a folder that plays the card, and start the emulator with it:

```
mkdir -p card/APPS
cp build/my-app/apps/*.mapp card/APPS/
../ap30emu/build/ap30emu build/my-app/MYAPP.IMG --sd-dir card
```

The list is sorted by name, so Counter is at the top and already selected. Up and Down choose another app, A (X on the
keyboard) starts it. Put some music into `card/MUSIC` and it plays
on while your app runs.

If an app hangs, hold **Power + B** for one second: the system ends it. A crash ends only the app. The launcher shows a
message when it cannot use a file:

| Message | Meaning |
|---|---|
| `NO DATA` | the file could not be read |
| `NOT AN APP` | not a `.mapp` file |
| `WRONG ABI` | built for a newer or different app interface |
| `HASH MISMATCH` | the file is damaged |
| `TOO BIG` | does not fit into the app memory (160 KiB in M10b, for code, data, heap and stack together) |
| `BAD RELOCATION` | damaged, or not built with the SDK's linker script |

## What an app has to work with

* **No C library.** Only what the SDK has: no `printf`, no `malloc`, no files. The free memory between your data and the stack is yours; the start block passed to
  `app_main` says where it is (`heap_base`, `heap_size`).
* **No floating point and no 64-bit division.** The processor has no floating-point unit, and the helper functions a compiler would call are not linked.
* **Time:** `sys_time_ms()` is a clock, `sys_sleep(ms)` waits. For an animation, wait for input with a timeout: `app_input_wait(33)`.
* **Pictures:** `app_gfx_blit(x, y, w, h, pixels)` draws RGB565 pixels.
* **Messages for you:** `sys_log(text, length)`.
* **Pointers** that you hand to the system must point into your app's own memory, or the call fails.

The full list is in [`sdk/include/munix/app.h`](https://github.com/ensui-dev/munix/blob/main/sdk/include/munix/app.h), and
the other services (player, folder browser, fonts) are in the `svc_*.h` files next to it. How they are meant to be
used: [Service interfaces](../specs/services.md). For a complete game with a score and a timer, read
[`apps/snake`](https://github.com/ensui-dev/munix/tree/main/apps/snake).

## The same app in the WebAssembly tier

The AP30's processor has no memory protection unit. A native app runs without privileges, but a badly behaved one can still
write where it should not; MUNIX detects much of that and recovers ([M11a](../milestones/m11a.md)). The second way to
run an app is stricter: it is compiled to WebAssembly and interpreted, and every memory access is checked
([M11b](../milestones/m11b.md)). It is slower, has 64 KiB of memory, and works with whole numbers only.

The counter needs no change. Make `apps/counter_vm/component.toml`:

```toml
[component]
name = "app-counter-vm"
layer = "app"
origin = "own"
licence = "MIT"
sources = ["../counter/counter.c", "../../sdk/src/libc.c"]

[app]
file = "countvm"
name = "Counter (VM)"
id = "org.example.counter.vm"
version = "1.0.0"
perms = ["display", "input"]
vm = "wasm"
```

There is no `crt0.c` and no `ldscript` here. Start from a copy of `tests/images/m11b/image.toml` instead of
M10b's, and add `"apps/counter_vm"` to its list of components. This build needs `clang` and `wasm-ld`. Afterwards copy **all** the
`.mapp` files to the card folder again: `wasmvm.mapp` is the interpreter that runs the others.
