import { describe, expect, it } from 'vitest'
import { computeVpinAllocations } from '../../src/renderer/src/config/hal-devices'

import {
    parseSignalsFromFile,
    serializeSignalsToFile,
    signalId,
    parseNeoColour,
    formatNeoColour,
    NEOPIXEL_SIGNAL_DEFAULT_COLOURS,
    signalInitialLine,
    parseSignalInitialStates,
    collectObjectIdReferences,
    listObjectIdsForType,
    parseAliasTypeComment,
    type SignalEntry,
} from '../../src/renderer/src/utils/myAutomationParser'

describe('parseSignalsFromFile — SIGNAL (pin-driven)', () => {
    it('parses red/amber/green pins and description', () => {
        const signals = parseSignalsFromFile('SIGNAL(22, 23, 24) // Home')
        expect(signals).toEqual([{ type: 'PIN', red: 22, amber: 23, green: 24, description: 'Home' }])
    })
})

describe('parseSignalsFromFile — DCC_SIGNAL (DCC accessory)', () => {
    it('parses id, addr, subAddr, and description', () => {
        const signals = parseSignalsFromFile('DCC_SIGNAL(5, 100, 0) // Yard exit')
        expect(signals).toEqual([{ type: 'DCC', id: 5, addr: 100, subAddr: 0, description: 'Yard exit' }])
    })

    it('does not get swallowed by the plain SIGNAL parser, or vice versa', () => {
        const file = 'SIGNAL(22, 23, 24) // Home\nDCC_SIGNAL(5, 100, 0) // Yard exit'
        const signals = parseSignalsFromFile(file)
        expect(signals).toEqual([
            { type: 'PIN', red: 22, amber: 23, green: 24, description: 'Home' },
            { type: 'DCC', id: 5, addr: 100, subAddr: 0, description: 'Yard exit' },
        ])
    })
})

describe('serializeSignalsToFile — SIGNAL / DCC_SIGNAL', () => {
    it('emits DCC_SIGNAL for a DCC entry, not SIGNAL', () => {
        const signals: SignalEntry[] = [{ type: 'DCC', id: 5, addr: 100, subAddr: 0, description: 'Yard exit' }]
        expect(serializeSignalsToFile(signals)).toBe('DCC_SIGNAL(5, 100, 0) // Yard exit')
    })

    it('round-trips a mixed file, each kind grouped by its own parse pass', () => {
        const signals: SignalEntry[] = [
            { type: 'PIN', red: 22, amber: 23, green: 24, description: 'Home' },
            { type: 'DCC', id: 5, addr: 100, subAddr: 0, description: 'Yard exit' },
        ]
        const file = serializeSignalsToFile(signals)
        // The description is written as a trailing // comment, so it survives too.
        expect(parseSignalsFromFile(file)).toEqual([
            { type: 'PIN', red: 22, amber: 23, green: 24, description: 'Home' },
            { type: 'DCC', id: 5, addr: 100, subAddr: 0, description: 'Yard exit' },
        ])
    })
})

describe('NEOPIXEL_SIGNAL (one multicolour NeoPixel)', () => {
    it('parses the three colour forms from the DCC-EX cookbook: NeoRGB, hex, and decimal', () => {
        const file = [
            'NEOPIXEL_SIGNAL(1000,NeoRGB(255,0,0),NeoRGB(255,100,0),NeoRGB(0,255,0)) // Up main',
            'NEOPIXEL_SIGNAL(1002,0xFF0000,0xFF6400,0x00FF00)',
            'NEOPIXEL_SIGNAL(1003, 16711680, 16737280, 65280)',
        ].join('\n')
        const expected = { type: 'NEOPIXEL', redColour: 0xff0000, amberColour: 0xff6400, greenColour: 0x00ff00 }
        expect(parseSignalsFromFile(file)).toEqual([
            { ...expected, id: 1000, description: 'Up main' },
            { ...expected, id: 1002, description: '' },
            { ...expected, id: 1003, description: '' },
        ])
    })

    it('is not mistaken for a plain SIGNAL, and plain SIGNAL is not mistaken for it', () => {
        const signals = parseSignalsFromFile('SIGNAL(22, 23, 24)\nNEOPIXEL_SIGNAL(1000, 0xFF0000, 0xFF6400, 0x00FF00)')
        expect(signals.map(s => s.type)).toEqual(['PIN', 'NEOPIXEL'])
    })

    it('skips a line whose colours are unresolved names rather than guessing', () => {
        expect(parseSignalsFromFile('NEOPIXEL_SIGNAL(1001,REDLAMP,AMBERLAMP,GREENLAMP)')).toEqual([])
    })

    it('serializes colours as 0xRRGGBB and round-trips', () => {
        const signals: SignalEntry[] = [{ type: 'NEOPIXEL', id: 1000, ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS, description: '' }]
        const file = serializeSignalsToFile(signals)
        expect(file).toBe('NEOPIXEL_SIGNAL(1000, 0xFF0000, 0xFF6400, 0x00FF00)')
        expect(parseSignalsFromFile(file)).toEqual(signals)
    })

    it('keeps a // @tree folder on round-trip', () => {
        const signals: SignalEntry[] = [{ type: 'NEOPIXEL', id: 1000, ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS, description: '', folder: 'Yard' }]
        expect(parseSignalsFromFile(serializeSignalsToFile(signals))).toEqual(signals)
    })

    it('colour helpers clamp and pad', () => {
        expect(parseNeoColour('NeoRGB(300, 0, 1)')).toBe(0xff0001)
        expect(parseNeoColour('0x1000000')).toBeNull()
        expect(parseNeoColour('AMBERLAMP')).toBeNull()
        expect(formatNeoColour(0xff)).toBe('0x0000FF')
    })

    it('signal id is the pixel VPin, and only that one VPin is allocated (colours are not pins)', () => {
        const sig: SignalEntry = { type: 'NEOPIXEL', id: 1005, ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS, description: 'Up main' }
        expect(signalId(sig)).toBe(1005)
        expect(computeVpinAllocations([], [], [sig], [])).toEqual([
            { start: 1005, count: 1, source: 'Signal (NeoPixel): Up main', kind: 'consumer' },
        ])
    })
})

describe('signal aliases', () => {
    const neo = { type: 'NEOPIXEL' as const, id: 1000, ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS }
    const aliases = [{ name: 'HOME_SIG', value: '1000', aliasType: 'Signal' as const }]

    it('names the signal by its alias in a startup line when given one', () => {
        expect(signalInitialLine({ ...neo, initialState: 'RED' }, 'HOME_SIG')).toBe('RED(HOME_SIG)')
        expect(signalInitialLine({ ...neo, initialState: 'CUSTOM', customColour: 0x0000ff }, 'HOME_SIG')).toBe('NEOPIXEL(HOME_SIG, 0, 0, 255)')
        expect(signalInitialLine({ ...neo, initialState: 'GREEN' })).toBe('GREEN(1000)')
    })

    it('reads startup lines that name the signal by alias back to its id', () => {
        const states = parseSignalInitialStates('AUTOSTART\n  AMBER(HOME_SIG)\n  NEOPIXEL(1001, 0, 0, 255)\n  RED(UNKNOWN)\nDONE', aliases)
        expect(states.get(1000)).toEqual({ state: 'AMBER' })
        expect(states.get(1001)).toEqual({ state: 'CUSTOM', colour: 0x0000ff })
        expect(states.size).toBe(2)
    })

    it('treats signals as an alias target, addressed by signalId()', () => {
        const data = { roster: [], turnouts: [], signals: [{ type: 'PIN' as const, red: 22, amber: 23, green: 24, description: 'Home' }, neo] }
        expect(collectObjectIdReferences(22, data)).toEqual([{ type: 'Signal', id: 22, label: 'Home' }])
        expect(collectObjectIdReferences(23, data)).toEqual([])
        expect(listObjectIdsForType('Signal', data)).toEqual([{ id: 22, label: '22 - Home' }, { id: 1000, label: '1000' }])
        expect(parseAliasTypeComment('type: signal')).toBe('Signal')
    })
})

describe('signal descriptions', () => {
    it('survive a serialize/parse round trip for every kind', () => {
        const signals: SignalEntry[] = [
            { type: 'PIN', red: 22, amber: 23, green: 24, description: 'Home' },
            { type: 'DCC', id: 30, addr: 100, subAddr: 0, description: 'Distant' },
            { type: 'NEOPIXEL', id: 1000, ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS, description: 'Yard exit' },
            { type: 'PIN', red: 25, amber: 26, green: 27, description: '' },
        ]
        const text = serializeSignalsToFile(signals)
        expect(text).toContain('SIGNAL(22, 23, 24) // Home')
        expect(text).toContain('NEOPIXEL_SIGNAL(1000, 0xFF0000, 0xFF6400, 0x00FF00) // Yard exit')
        expect(text.split('\n')).toContain('SIGNAL(25, 26, 27)')  // no empty trailing comment
        const byId = new Map(parseSignalsFromFile(text).map(s => [signalId(s), s.description]))
        expect(Object.fromEntries(byId)).toEqual({ 22: 'Home', 30: 'Distant', 1000: 'Yard exit', 25: '' })
    })
})
