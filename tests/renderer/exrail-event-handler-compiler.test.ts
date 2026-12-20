import { describe, it, expect, vi } from 'vitest'
import * as Blockly from 'blockly/core'

// exrail-blockly-blocks.ts (imported below) imports the real monaco-editor package (for
// ExrailCodeField's Monaco popup) — that package touches `window` at module scope, which
// crashes under vitest's node environment. Not exercised by these tests, but the import itself
// still runs at module load — same reason dccex-validators.test.ts mocks it.
vi.mock('monaco-editor', () => ({
    editor: { create: vi.fn() },
}))

import {
    parseEventHandlerBlock,
    compileEventHandlerBlock,
    eventHatId,
} from '../../src/renderer/src/components/visual-editors/exrail-block-compiler'
import { parseEventHandlersFromFile, serializeEventHandlersToFile } from '../../src/renderer/src/utils/myAutomationParser'
import type { DefinedObjects } from '../../src/renderer/src/components/visual-editors/exrail-block-compiler'
import { BLOCK_REGISTRY } from '../../src/renderer/src/components/visual-editors/exrail-block-registry'
import { registerExrailBlocks, setWorkspaceDefined } from '../../src/renderer/src/components/visual-editors/exrail-blockly-blocks'
import { buildWorkspaceFromGraph, buildGraphFromWorkspace } from '../../src/renderer/src/components/visual-editors/exrail-blockly-bridge'

registerExrailBlocks()

const DEFINED: DefinedObjects = {
    roster: [],
    turnouts: [{ id: 201, description: 'Yard switch', comment: '', type: 'SERVO', pin: 1, activeAngle: 0, inactiveAngle: 0, profile: 'Slow', defaultState: 'CLOSED' }],
    sensors: [{ id: 200, description: 'Entry sensor' }],
    routes: [],
    sequences: [],
    aliases: [],
    signals: [],
}

describe('parseEventHandlerBlock / compileEventHandlerBlock', () => {
    it('parses a header line + body into a graph with the hat node carrying the header params', () => {
        const text = 'ONSENSOR(200)\nTHROW(201)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const hat = result.graph.nodes.find((n) => n.id === result.graph.hatNodeId)
        expect(hat?.info.blockTypeId).toBe('ONSENSOR')
        expect(hat?.info.paramValues).toEqual({ sensorId: 200 })
    })

    it('round-trips header + body text unchanged', () => {
        const text = 'ONSENSOR(200)\nTHROW(201)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })

    it('round-trips a zero-arg event handler (ONRAILSYNCON)', () => {
        const text = 'ONRAILSYNCON\nPOWERON'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })

    it('round-trips a two-arg event handler (ONACTIVATE)', () => {
        const text = 'ONACTIVATE(100, 4)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const hat = result.graph.nodes.find((n) => n.id === result.graph.hatNodeId)
        expect(hat?.info.paramValues).toEqual({ addr: 100, subaddr: 4 })
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })

    it('rejects a header line naming an id/alias-flavored hat (ROUTE has no params)', () => {
        const result = parseEventHandlerBlock('ROUTE(5, "desc")\nDONE', BLOCK_REGISTRY)
        expect(result.ok).toBe(false)
    })

    it('rejects a header line naming an ordinary stack command', () => {
        const result = parseEventHandlerBlock('THROW(201)\nDONE', BLOCK_REGISTRY)
        expect(result.ok).toBe(false)
    })

    it('rejects wrong arity on the header line', () => {
        const result = parseEventHandlerBlock('ONACTIVATE(100)\nDONE', BLOCK_REGISTRY)
        expect(result.ok).toBe(false)
    })

    it('peels a leading run of stacked ON* headers into trigger-marker nodes sharing the hat body', () => {
        const text = 'ONTHROW(1)\nONTHROW(2)\nONTHROW(3)\nTHROW(9)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const hat = result.graph.nodes.find((n) => n.id === result.graph.hatNodeId)
        expect(hat?.info.paramValues).toEqual({ turnoutId: 1 })
        const markers = result.graph.nodes.filter((n) => n.info.blockTypeId === 'ONTHROW__ALSO')
        expect(markers.map((n) => n.info.paramValues)).toEqual([{ turnoutId: 2 }, { turnoutId: 3 }])
    })

    it('round-trips stacked ON* headers back to the exact same text', () => {
        const text = 'ONTHROW(1)\nONTHROW(2)\nONTHROW(3)\nTHROW(9)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })

    it('round-trips stacked headers of two different event types sharing one body', () => {
        const text = 'ONTHROW(1)\nONCLOSE(2)\nTHROW(9)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })

    it('treats a lone stacked header with no further body as a marker chain ending the task', () => {
        const text = 'ONTHROW(1)\nONTHROW(2)\nDONE'
        const result = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(text)
    })
})

describe('event-handler hat through the Blockly bridge', () => {
    it('builds a workspace and reads the hat params back out unchanged', () => {
        const text = 'ONSENSOR(200)\nTHROW(201)\nDONE'
        const parsed = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(parsed.ok).toBe(true)
        if (!parsed.ok) return

        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            buildWorkspaceFromGraph(workspace, parsed.graph, BLOCK_REGISTRY)
            const rebuilt = buildGraphFromWorkspace(workspace, BLOCK_REGISTRY)
            expect(compileEventHandlerBlock(rebuilt, BLOCK_REGISTRY)).toBe(text)
        } finally {
            workspace.dispose()
        }
    })

    it('connects a trigger-marker block directly under the hat, then round-trips through the workspace', () => {
        const text = 'ONTHROW(1)\nONTHROW(2)\nTHROW(9)\nDONE'
        const parsed = parseEventHandlerBlock(text, BLOCK_REGISTRY)
        expect(parsed.ok).toBe(true)
        if (!parsed.ok) return

        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            buildWorkspaceFromGraph(workspace, parsed.graph, BLOCK_REGISTRY)
            const hatBlock = workspace.getTopBlocks(true).find((b) => b.type === 'ONTHROW')
            const markerBlock = hatBlock?.getNextBlock()
            expect(markerBlock?.type).toBe('ONTHROW__ALSO')
            const rebuilt = buildGraphFromWorkspace(workspace, BLOCK_REGISTRY)
            expect(compileEventHandlerBlock(rebuilt, BLOCK_REGISTRY)).toBe(text)
        } finally {
            workspace.dispose()
        }
    })

    it('refuses to connect a trigger-marker block inside a branch\'s THEN input', () => {
        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            const marker = workspace.newBlock('ONTHROW__ALSO')
            const branch = workspace.newBlock('IF')
            const thenConnection = branch.getInput('THEN')!.connection!
            const checker = thenConnection.getConnectionChecker()
            expect(checker.canConnect(thenConnection, marker.previousConnection, false)).toBe(false)
        } finally {
            workspace.dispose()
        }
    })

    it('refuses to connect a trigger-marker block after an ordinary body block', () => {
        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            const marker = workspace.newBlock('ONTHROW__ALSO')
            const throwBlock = workspace.newBlock('THROW')
            const checker = throwBlock.nextConnection!.getConnectionChecker()
            expect(checker.canConnect(throwBlock.nextConnection, marker.previousConnection, false)).toBe(false)
        } finally {
            workspace.dispose()
        }
    })

    it('allows connecting a trigger-marker directly under a param-flavored hat', () => {
        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            const marker = workspace.newBlock('ONTHROW__ALSO')
            const hat = workspace.newBlock('ONTHROW')
            const checker = hat.nextConnection!.getConnectionChecker()
            expect(checker.canConnect(hat.nextConnection, marker.previousConnection, false)).toBe(true)
        } finally {
            workspace.dispose()
        }
    })

    it('still builds a zero-param ROUTE hat with empty paramValues (no regression)', () => {
        const workspace = new Blockly.Workspace()
        setWorkspaceDefined(workspace, DEFINED)
        try {
            buildWorkspaceFromGraph(
                workspace,
                { nodes: [{ id: 'hat', info: { blockTypeId: 'ROUTE', paramValues: {} } }], connectors: [], hatNodeId: 'hat' },
                BLOCK_REGISTRY,
            )
            const rebuilt = buildGraphFromWorkspace(workspace, BLOCK_REGISTRY)
            const hat = rebuilt.nodes.find((n) => n.id === rebuilt.hatNodeId)
            expect(hat?.info.paramValues).toEqual({})
        } finally {
            workspace.dispose()
        }
    })
})

describe('helper hat "On sensor active" round trip', () => {
    const legacy = 'Added as "On sensor active" — a logical helper for ONBUTTON, which is what this actually compiles to.'

    it('is chosen by the @type tag, and compiles to plain ONBUTTON with nothing added', () => {
        const [entry] = parseEventHandlersFromFile('// @type: sensor-active\nONBUTTON(5) // Siding\nTHROW(1)\nDONE')
        expect(entry).toMatchObject({ command: 'ONBUTTON', type: 'sensor-active', name: 'Siding', text: 'ONBUTTON(5)\nTHROW(1)\nDONE' })
        expect(entry.comment).toBeUndefined()
        const result = parseEventHandlerBlock(entry.text, BLOCK_REGISTRY, eventHatId(entry.command, entry.type, BLOCK_REGISTRY))
        if (!result.ok) throw new Error(result.reason)
        expect(result.graph.nodes.find(n => n.id === result.graph.hatNodeId)!.info.blockTypeId).toBe('ONSENSORACTIVE')
        expect(compileEventHandlerBlock(result.graph, BLOCK_REGISTRY)).toBe(entry.text)
    })

    it('survives a whole-file round trip, without disturbing the neighbouring handlers', () => {
        const file = '// @id: aaaaaa\nONBUTTON(1)\nDONE\n\n// @id: bbbbbb\n// @type: sensor-active\n// a note\nONBUTTON(2)\nDONE\n\n// @id: cccccc\nONBUTTON(3)\nDONE'
        const entries = parseEventHandlersFromFile(file)
        expect(entries.map(e => e.type)).toEqual([undefined, 'sensor-active', undefined])
        expect(serializeEventHandlersToFile(entries)).toBe(file)
    })

    it.each([
        [`ONBUTTON(5)\nDONE // ${legacy}`, 'ONBUTTON(5)\nDONE'],
        [`ONBUTTON(5)\n// ${legacy}\nTHROW(1)\nDONE`, 'ONBUTTON(5)\nTHROW(1)\nDONE'],
        [`ONBUTTON(5)\nTHROW(1) // ${legacy}\nDONE`, 'ONBUTTON(5)\nTHROW(1)\nDONE'],
    ])('moves the old comment marker in %j to the tag', (file, text) => {
        const entries = parseEventHandlersFromFile(file)
        expect(entries).toMatchObject([{ type: 'sensor-active', text }])
        const saved = serializeEventHandlersToFile(entries)
        expect(saved).toBe(`// @type: sensor-active\n${text}`)
        expect(parseEventHandlersFromFile(saved)).toEqual(entries)
    })

    it('leaves other handlers and comments alone', () => {
        const [entry] = parseEventHandlersFromFile('ONBUTTON(5)\nDONE // sensor active')
        expect(entry.type).toBeUndefined()
        expect(entry.text).toBe('ONBUTTON(5)\nDONE // sensor active')
    })

    it('ignores the tag when the command no longer matches', () => {
        expect(eventHatId('ONSENSOR', 'sensor-active', BLOCK_REGISTRY)).toBe('ONSENSOR')
    })
})
