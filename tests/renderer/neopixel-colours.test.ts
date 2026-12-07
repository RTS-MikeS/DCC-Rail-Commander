import { describe, expect, it } from 'vitest'
import {
    NEOPIXEL_PRESET_COLOURS,
    colourToCss,
    cssToColour,
    presetName,
} from '../../src/renderer/src/config/neopixel-colours'
import { NEOPIXEL_SIGNAL_DEFAULT_COLOURS } from '../../src/renderer/src/utils/myAutomationParser'

describe('NeoPixel colour presets', () => {
    it('leads with the signal aspects, using the default NEOPIXEL_SIGNAL colours', () => {
        expect(NEOPIXEL_PRESET_COLOURS.slice(0, 3)).toEqual([
            { name: 'Red', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.redColour },
            { name: 'Amber', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.amberColour },
            { name: 'Green', colour: NEOPIXEL_SIGNAL_DEFAULT_COLOURS.greenColour },
        ])
    })

    it('includes the primaries, secondaries, white and off, with no duplicate colours', () => {
        const names = NEOPIXEL_PRESET_COLOURS.map(p => p.name)
        expect(names).toEqual(expect.arrayContaining(['Blue', 'Yellow', 'Cyan', 'Magenta', 'White', 'Off']))
        expect(new Set(NEOPIXEL_PRESET_COLOURS.map(p => p.colour)).size).toBe(NEOPIXEL_PRESET_COLOURS.length)
    })

    it('converts between 24-bit colours and #rrggbb, ignoring an alpha suffix', () => {
        expect(colourToCss(0xff6400)).toBe('#ff6400')
        expect(colourToCss(0x0000ff)).toBe('#0000ff')
        expect(cssToColour('#FF6400')).toBe(0xff6400)
        expect(cssToColour('#ff6400ff')).toBe(0xff6400)
        expect(cssToColour('red')).toBeNull()
    })

    it('names preset colours only', () => {
        expect(presetName(0xff6400)).toBe('Amber')
        expect(presetName(0x123456)).toBeUndefined()
    })
})
