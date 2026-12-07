import { describe, it, expect, vi } from 'vitest'

vi.mock('monaco-editor', () => ({
    MarkerSeverity: { Hint: 1, Info: 2, Warning: 4, Error: 8 },
    editor: {
        setModelMarkers: vi.fn(),
        getModels: () => [],
        onDidCreateModel: vi.fn(),
    },
}))

import {
    optionsForRefKind,
    parseBody,
    compileBody,
    hasNeoPixels,
    vpinSuggestions,
    type DefinedObjects,
} from '../../src/renderer/src/components/visual-editors/exrail-block-compiler'
import { BLOCK_REGISTRY } from '../../src/renderer/src/components/visual-editors/exrail-block-registry'
import { neoPixelRanges, parseHalDevicesFromAutomation } from '../../src/renderer/src/config/hal-devices'
import { _runValidatorsForTest } from '../../src/renderer/src/config/dccex-validators'

const EMPTY: DefinedObjects = { roster: [], turnouts: [], sensors: [], signals: [], routes: [], sequences: [], aliases: [] }

/** A 4-pixel driver at 1000-1003, with 1001 also a NeoPixel signal, and an alias on pixel 1002. */
const DEFINED: DefinedObjects = {
    ...EMPTY,
    signals: [
        { type: 'PIN', red: 5, amber: 6, green: 7 },
        { type: 'NEOPIXEL', id: 1001, redColour: 0xff0000, amberColour: 0xff6400, greenColour: 0x00ff00, description: 'Home' },
    ],
    aliases: [{ name: 'PLATFORM_LAMP', value: '1002' }],
    pixels: [{ start: 1000, count: 4, label: 'Yard' }],
}

const neopixelBlock = BLOCK_REGISTRY.find((b) => b.id === 'NEOPIXEL')!

describe('neoPixelRanges', () => {
    it('lists only NeoPixel drivers, with their own pixel count', () => {
        const devices = parseHalDevicesFromAutomation([
            '// HAL(board=neopixel, label="Yard")',
            'HAL(NeoPixel, 1000, 8, NEO_GRB, 0x60)',
            '// HAL(board=pca9685_sh, label="Servos")',
            'HAL(PCA9685, 100, 16, 0x40)',
        ].join('\n'))
        expect(neoPixelRanges(devices)).toEqual([{ start: 1000, count: 8, label: 'Yard' }])
    })
})

describe('pixelRef options', () => {
    it('offers every driver pixel, labels signal pixels as signals, and prefers aliases', () => {
        expect(optionsForRefKind('pixelRef', DEFINED, undefined)).toEqual([
            { value: 1000, label: 'Yard pixel 1 (1000)' },
            { value: 1001, label: 'Home (1001)' },
            { value: 1003, label: 'Yard pixel 4 (1003)' },
            { value: 'PLATFORM_LAMP', label: 'PLATFORM_LAMP (1002)' },
        ])
    })

    it('counts a driver or a NeoPixel signal as having NeoPixels', () => {
        expect(hasNeoPixels(EMPTY)).toBe(false)
        expect(hasNeoPixels({ ...EMPTY, pixels: [{ start: 1000, count: 4, label: 'Yard' }] })).toBe(true)
        expect(hasNeoPixels({ ...EMPTY, signals: [DEFINED.signals[1]] })).toBe(true)
    })
})

describe('Set NeoPixel colour block', () => {
    it('sits in Output with the general Set/Reset/Blink blocks', () => {
        for (const id of ['NEOPIXEL', 'SET', 'RESET', 'BLINK']) {
            expect(BLOCK_REGISTRY.find((b) => b.id === id)!.category).toBe('Output')
        }
    })

    it('is offered for a NeoPixel driver with no NeoPixel signals', () => {
        expect(neopixelBlock.isAvailable(EMPTY)).toBe(false)
        expect(neopixelBlock.isAvailable({ ...EMPTY, pixels: [{ start: 1000, count: 1, label: 'x' }] })).toBe(true)
    })

    it('lets the general Set/Reset/Blink pin take any number or alias, suggesting the NeoPixels', () => {
        for (const id of ['SET', 'RESET', 'BLINK']) {
            expect(BLOCK_REGISTRY.find((b) => b.id === id)!.params[0].kind).toBe('vpin')
        }
        expect(vpinSuggestions(DEFINED).map((o) => o.value)).toEqual([1000, 1001, 1003, 'PLATFORM_LAMP'])
        const body = 'BLINK(PLATFORM_LAMP, 250, 750)\nSET(25)\nRESET(STATION_LED, 3)'
        const result = parseBody(body, 'ROUTE', BLOCK_REGISTRY)
        if (!result.ok) throw new Error(result.reason)
        const blink = result.graph.nodes.find((n) => n.info.blockTypeId === 'BLINK')!
        expect(blink.info.paramValues.vpin).toBe('PLATFORM_LAMP')
        expect(compileBody(result.graph, BLOCK_REGISTRY)).toBe(body)
    })

    it('round-trips alongside plain SET/RESET/BLINK on the same pixel', () => {
        const body = 'NEOPIXEL(1000, 255, 100, 0)\nRESET(1000)\nSET(1000)\nBLINK(1000, 250, 750)'
        const result = parseBody(body, 'ROUTE', BLOCK_REGISTRY)
        if (!result.ok) throw new Error(result.reason)
        expect(compileBody(result.graph, BLOCK_REGISTRY)).toBe(body)
    })
})

describe('EXRAIL editor validation of NeoPixel code', () => {
    it('raises no diagnostics for NEOPIXEL with SET/RESET/BLINK on pixels', () => {
        const text = [
            'ROUTE(1, "Lamps")',
            '  NEOPIXEL(1000, 255, 100, 0)',
            '  NEOPIXEL(1000, 0, 0, 255, 4)',
            '  RESET(1000)',
            '  SET(1000, 4)',
            '  BLINK(1000, 250, 750)',
            'DONE',
        ].join('\n')
        expect(_runValidatorsForTest('myRoutes.h', text, { ...DEFINED, tracks: [] })).toEqual([])
    })
})
