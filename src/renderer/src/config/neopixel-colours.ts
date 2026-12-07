/**
 * neopixel-colours.ts — preset swatches for the NeoPixel colour picker (signals editor).
 *
 * The three signal aspects come first, using the exact values from DCC-EX's NeoPixel signals
 * cookbook (so they match NEOPIXEL_SIGNAL_DEFAULT_COLOURS); then the primary/secondary colours a
 * WS2812 can show at full brightness, plus Off (all channels 0) for a dark aspect.
 */
import { NEOPIXEL_SIGNAL_DEFAULT_COLOURS } from '../utils/myAutomationParser'

export interface NeoPixelPreset {
    name: string
    /** 24-bit 0xRRGGBB. */
    colour: number
}

export const NEOPIXEL_PRESET_COLOURS: NeoPixelPreset[] = [
    { name: 'Red', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.redColour },
    { name: 'Amber', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.amberColour },
    { name: 'Green', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.greenColour },
    { name: 'Yellow', colour: 0xffff00 },
    { name: 'Blue', colour: 0x0000ff },
    { name: 'Cyan', colour: 0x00ffff },
    { name: 'Magenta', colour: 0xff00ff },
    { name: 'White', colour: 0xffffff },
    { name: 'Lunar white', colour: 0xc8d2ff },
    { name: 'Off', colour: 0x000000 },
]

/** `#rrggbb` (lowercase) for a 24-bit colour — the form Syncfusion's ColorPicker and `<input type=color>` use. */
export function colourToCss(c: number): string {
    return '#' + (c & 0xffffff).toString(16).padStart(6, '0')
}

/** Parses `#rrggbb` or `#rrggbbaa` (alpha ignored) back to a 24-bit colour; null if malformed. */
export function cssToColour(css: string): number | null {
    const m = /^#?([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/.exec(css.trim())
    return m ? parseInt(m[1], 16) : null
}

/** Preset name for a colour, if it is one — used for swatch tooltips and the aspect chips. */
export function presetName(c: number): string | undefined {
    return NEOPIXEL_PRESET_COLOURS.find(p => p.colour === (c & 0xffffff))?.name
}
