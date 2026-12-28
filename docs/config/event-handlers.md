# Event Handlers

The Event Handlers editor manages `myEvents.h` — EX-RAIL blocks that run in response to something happening
(a sensor changing, a DCC accessory being activated, a fast clock tick, and similar), rather than being
called by ID like a [Route](routes.md), [Sequence](sequences.md), or [Automation](automations.md). An event
handler has no ID, alias, or separate description field — the whole on-disk block, header line included, is
edited as one unit.

![Event Handlers editor, showing the handler list with its Add dropdown on the left and a handler's Blocks canvas on the right](../assets/screenshots/event-handlers-editor.png)

## Layout

!!! tip "Organize with folders"
    This editor's sidebar is a tree: group event handlers into folders and drag them around. See
    [Folders and the tree](folders.md).


The left sidebar lists the handlers already in your file. Each row shows a friendly label built from the
handler type and its arguments (for example "On sensor changed (200)"). Click a row to load it, or the **×**
on a row to remove it.

## Adding an event handler

Click **+** above the tree. In the **Add Event Handler** dialog, pick a handler type (grouped by category) and
click **Add**. The new entry is seeded with default field values and a bare `DONE` body, and is selected for
editing immediately.

## Available handler types

The dialog lists every handler type available given your current configuration. Some examples:

| Type | Label | Arguments |
|---|---|---|
| `ONSENSOR` | On sensor changed | Sensor |
| `ONCHANGE` | On rotary encoder changed | Sensor |
| `ONBUTTON` | On button pressed | Sensor |
| `ONBUTTON` (as "On sensor active") | On sensor active | Sensor |
| `ONBITMAP` | On bitmap sensor changed | Sensor |
| `ONBLOCKENTER` / `ONBLOCKEXIT` | On loco enters/exits block | Block ID |
| `ONACTIVATE` / `ONDEACTIVATE` | On DCC accessory activate/deactivate | Address, Sub-address |
| `ONACTIVATEL` / `ONDEACTIVATEL` | On DCC accessory activate/deactivate (linear) | Linear address |
| `ONCLOSE` / `ONTHROW` | On turnout closed/thrown | Turnout |
| `ONRED` / `ONAMBER` / `ONGREEN` | On signal red/amber/green | Signal |
| `ONCLOCKTIME` / `ONCLOCKMINS` / `ONTIME` | On fastclock time/minutes/minute-of-day | Hours+Minutes, Minutes, or Minute in day |
| `ONOVERLOAD` | On track overload | Track |
| `ONROTATE` | On turntable rotated | Turntable |
| `ONACON` / `ONACOF` | On MERG CBUS event received | Event ID |

A handler that needs a turnout, sensor, signal, or similar reference is only offered once at least one of that
kind exists in your project.

!!! tip "Handlers for Virtual turnouts can be generated"
    When you place turnouts under a Virtual turnout in the [Turnouts](turnouts.md#virtual-turnouts-as-groups) tree,
    the matching `ONCLOSE` / `ONTHROW` handlers are created and kept up to date for you. You can edit them here
    like any other handler.

"On sensor active" is a logical helper: it makes the "active" idea easier to find, but it compiles to the same
`ONBUTTON` command as "On button pressed" — there is no separate EXRAIL command. The editor records your
choice in a `// @type: sensor-active` comment above the handler, so the block keeps its "On sensor active" face
after you save, reload or edit the body. The firmware ignores the comment.

## Tutorial: the M&W Railroad

The layout's handlers are filed in folders by job.

**Set the turnout ahead of an approaching train** (`Auto Turnout Actions`):

```cpp
ONBUTTON(InnerLoopWest) // Throw 'Reverse Loop Entry'
THROW(Reverse_Loop_Entry_Instant)
DONE
```

**Work the reverse loop automatically:**

```cpp
ONSENSOR(ReverseLoop_Diverging)
THROW(Reverse_Loop_Instant)
CLOSE(Reverse_Loop_Entry_Instant)
DONE
```

**Toggle a crossover from a panel button** (`Console/Buttons`):

```cpp
ONBUTTON(Crossover_Station_Toggle)
TOGGLE_TURNOUT(crossover_1)
DELAY(2000)
DONE
```

**Show progress on the indicator light** (`Station Crossover`, first lines):

```cpp
ONTHROW(crossover_1)
RED(station_crossover)
BLINK(station_crossover, 250, 250)
THROW(station_crossover_1_1)
THROW(station_crossover_1_2)
```

## Blocks and Raw, per handler

Each event handler has its own independent **Blocks** / **Raw** toggle, using the same underlying canvas as
[Routes](routes.md#the-blocks-canvas): a nested category palette, an always-visible flyout, and a read-only
output pane showing the compiled EXRAIL text. If a handler's hand-typed Raw text can't be converted to blocks,
its **Blocks** tab is disabled and greyed out with an explanatory tooltip ("This block can't be edited
visually yet — switch to Raw.") rather than losing or altering the text. The canvas only writes to a handler
when you change something on it, so just opening handlers never rewrites them.

## Whole-file Raw view

The **Raw** tab at the top of the editor shows the entire `myEvents.h` file in a Monaco editor. A handler's
own **Raw** tab, by contrast, shows just that handler's full text — header line and body together, since an
event handler has no separate structured header to split out.
