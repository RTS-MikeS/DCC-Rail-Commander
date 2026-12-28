# Signals

The Signals editor manages `mySignals.h` — signal heads driven by EX-RAIL: red/amber/green LEDs on pins, DCC
accessory signals, and NeoPixel signals.

![Signals editor, showing the list of signal rows with Kind, pin/address fields, and Description](../assets/screenshots/signals-editor.png)

## Visual and Raw views

!!! tip "Organize with folders"
    This editor's sidebar is a tree: group signals into folders and drag them around. See
    [Folders and the tree](folders.md).


Like other config files, Signals has a **Visual** tab (a tree of signals with a form for the selected one) and a **Raw** tab — a
Monaco text editor showing `mySignals.h` exactly as it will be written to disk. Edits made in either tab sync to
the other.

## Adding a signal

Click **+** above the tree. A new signal is created as a **Pins (red/amber/green)** signal with its Red, Amber, and
Green pins set to `0` and an empty description — choose its kind and set the real pins before saving. You can
fill in a new signal's kind, pins or pixel, description and alias in any order.

## Signal kinds

Each row has a **Kind** dropdown:

| Kind | Fields |
|---|---|
| **Pins (red/amber/green)** | **Red**, **Amber**, **Green** — three VPins that drive the signal's LEDs directly. Each has its own picker: type a raw pin number, or pick one of your configured accessory boards and a channel to have the VPin computed for you. See [Accessories](accessories.md). |
| **DCC accessory** | **ID**, **Address**, **Sub-Address** — identifies a DCC accessory decoder-controlled signal. |
| **NeoPixel (one pixel, 3 colours)** | **Pixel**, **Aspects**, **Initial** — one NeoPixel that shows each aspect in its own colour. See [NeoPixel signals](#neopixel-signals). |

Switching a row's Kind converts it to the new shape, keeping the **Description** and **Alias**. Every row
also has a **Description** field, an **Alias** field, and a **×** button to remove it.

## NeoPixel signals

A NeoPixel signal uses a single pixel on a [NeoPixel Driver](accessories.md) — either a multi-colour LED
(a searchlight signal) or three LEDs wired to one WS2812 chip. Add a NeoPixel Driver on the Accessories page
first; the **Pixel** picker only lists NeoPixel drivers, and defaults to the first pixel nothing else uses. The
pixel's VPin is the signal's ID, which `RED()`, `AMBER()`, `GREEN()` and the other signal commands use.

- **Aspects** shows the three colours — red, amber and green, as in DCC-EX's NeoPixel signals cookbook. They
  are fixed.
- **Initial** sets what the signal shows at power-up: **(none)**, **Red**, **Amber**, **Green**, or **Custom
  colour**, which opens a colour picker. It is written to an `AUTOSTART` block in `myStartup.h` (see
  [Startup](startup.md#raw-tab)).

To light any pixel in a colour from a route or automation, use the **Set NeoPixel colour** block — see
[NeoPixels in Blocks](routes.md#neopixels-in-blocks).

## Tutorial: the M&W Railroad

Two NeoPixels on the driver at VPin 180 show the state of the crossovers, filed in a folder called
`Turnout Control indicators`:

```cpp
NEOPIXEL_SIGNAL(180, 0xFF0000, 0xFF6400, 0x00FF00) // Station Crossover
NEOPIXEL_SIGNAL(181, 0xFF0000, 0xFF6400, 0x00FF00) // Rear Yard Crossover
```

Both start green (**Initial** = Green). The crossover [event handlers](event-handlers.md#tutorial-the-mw-railroad)
turn them red when thrown and blink them while the servos move.

## Aliases

Any signal can have an alias — a name EX-RAIL commands (`RED`, `AMBER`, `GREEN`, `IFRED`…) and other config
files can use instead of the signal's ID. Aliases must start with a letter or underscore and contain only
letters, numbers, and underscores; they can't collide with an EXRAIL command name. The alias follows the
signal if you change its pin, pixel or kind.

!!! note "Strict aliases"
    An app preference: when enabled, a signal without an alias is marked **required** on its row (plus an
    amber dot in the sidebar) until you give it one. Your other edits to the signal are kept meanwhile.

## Raw view

The Raw tab shows `mySignals.h` as `SIGNAL(red, amber, green)` lines for Pins signals,
`DCC_SIGNAL(id, addr, subAddr)` lines for DCC accessory signals, and `NEOPIXEL_SIGNAL(pixel, red, amber,
green)` lines for NeoPixel signals, with each colour written as web-style hex (`0xFF6400`). A signal's
description is written as a trailing `// comment` on its line.

When typing a `NEOPIXEL_SIGNAL` by hand, its colours can also be written as `NeoRGB(r, g, b)` or as a name you
`#define` — the editor's completions offer all three forms.
