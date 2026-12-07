import { ColorPicker } from '@syncfusion/ej2-inputs'
import type { ColorPickerEventArgs, PaletteTileEventArgs } from '@syncfusion/ej2-inputs'
import { NEOPIXEL_PRESET_COLOURS, colourToCss, cssToColour } from '../config/neopixel-colours'

/**
 * Creates a Syncfusion ColorPicker on `input` for one 24-bit NeoPixel colour: opens on the palette
 * of NEOPIXEL_PRESET_COLOURS (the signal aspects plus primaries), with the mode switcher for any
 * other colour. Shared by <neopixel-colour-picker> and the block canvas's colour field so both
 * offer the same presets. No SF templates (CSP — see CLAUDE.md); preset tooltips are set in
 * `beforeTileRender`, as `title` only — SF reads a tile's colour back from its aria-label on click.
 *
 * `onChange` receives the new colour and whether it came from clicking a palette tile (a finished
 * choice) rather than dragging in the full picker (still choosing).
 */
export function createNeopixelColourPicker(
    input: HTMLInputElement,
    value: number,
    opts: { inline?: boolean; onChange: (colour: number, fromTile: boolean) => void },
): ColorPicker {
    const names = new Map(NEOPIXEL_PRESET_COLOURS.map(p => [p.colour, p.name]))
    const picker = new ColorPicker({
        value: colourToCss(value),
        mode: 'Palette',
        modeSwitcher: true,
        showButtons: false,
        enableOpacity: false,
        inline: opts.inline ?? false,
        columns: 5,
        presetColors: { neopixel: NEOPIXEL_PRESET_COLOURS.map(p => colourToCss(p.colour)) },
        beforeTileRender: (args: PaletteTileEventArgs) => {
            const colour = cssToColour(args.value)
            const name = colour === null ? undefined : names.get(colour)
            if (name) args.element.title = name
        },
        change: (args: ColorPickerEventArgs) => {
            const colour = cssToColour(args.currentValue.hex)
            if (colour === null) return
            const fromTile = !!(args.event?.target as HTMLElement | undefined)?.classList?.contains('e-tile')
            opts.onChange(colour, fromTile)
        },
    })
    input.value = colourToCss(value)
    picker.appendTo(input)
    return picker
}
