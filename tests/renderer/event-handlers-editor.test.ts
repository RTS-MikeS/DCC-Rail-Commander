import { describe, it, expect, vi } from 'vitest'
import { EventHandlersEditorCustomElement } from '../../src/renderer/src/components/visual-editors/event-handlers-editor'
import type { ConfigEditorState } from '../../src/renderer/src/models/config-editor-state'
import type { EventHandlerEntry } from '../../src/renderer/src/utils/myAutomationParser'
import { makeDialogService } from './dialog-service-stub'

function makeEditor(eventHandlers: EventHandlerEntry[], turnouts: { id: number; description?: string }[] = []) {
    const editor = Object.create(EventHandlersEditorCustomElement.prototype) as EventHandlersEditorCustomElement

    const state = {
        eventHandlers,
        roster: [],
        turnouts,
        sensors: [],
        signals: [],
        routes: [],
        sequences: [],
        aliases: [],
        hasStackedMotorShield: false, halDevices: [],
        syncAll: vi.fn(),
        eventHandlersRaw: '',
        setEventHandlersFromRaw: vi.fn(),
    } as unknown as ConfigEditorState

    Object.assign(editor, {
        state,
        dialogService: makeDialogService('ok'),
        editorDefaultView: { value: 'visual' as const },
        activeTab: 'visual' as const,
        _userChoseTab: false,
        rawEditor: null,
        rawSnapshot: '',
        selectedIndex: null,
        addSelection: '',
        rowTab: {},
        rowRawEditor: null,
        rowRawSnapshot: '',
    })

    return { editor, state }
}

describe('EventHandlersEditorCustomElement.getDisplayName', () => {
    it('combines the registry label with the header line args', () => {
        const { editor } = makeEditor([])
        const name = editor.getDisplayName({ command: 'ONSENSOR', text: 'ONSENSOR(200)\nDONE' })
        expect(name).toBe('On sensor changed (200)')
    })

    it('omits the parens entirely for a zero-arg handler', () => {
        const { editor } = makeEditor([])
        const name = editor.getDisplayName({ command: 'ONRAILSYNCON', text: 'ONRAILSYNCON\nPOWERON' })
        expect(name).toBe('On rail sync signal valid')
    })
})

describe('EventHandlersEditorCustomElement.canUseBlocks', () => {
    it('is true for a well-formed handler block', () => {
        const { editor } = makeEditor([])
        expect(editor.canUseBlocks({ command: 'ONSENSOR', text: 'ONSENSOR(200)\nDONE' })).toBe(true)
    })

    it('is false for a body line the registry does not recognize', () => {
        const { editor } = makeEditor([])
        expect(editor.canUseBlocks({ command: 'ONSENSOR', text: 'ONSENSOR(200)\nFROBNICATE(1)' })).toBe(false)
    })
})

describe('EventHandlersEditorCustomElement.addableGroups', () => {
    it('gates a turnout-scoped handler behind hasTurnouts', () => {
        const { editor: withoutTurnouts } = makeEditor([])
        const noTurnoutIds = withoutTurnouts.addableGroups.flatMap(g => g.defs.map(d => d.id))
        expect(noTurnoutIds).not.toContain('ONCLOSE')
        // Zero-arg / unmodeled-object handlers have no gating collection, so they're always offered.
        expect(noTurnoutIds).toContain('ONRAILSYNCON')
    })

    it('includes a turnout-scoped handler once a turnout is defined', () => {
        const { editor } = makeEditor([], [{ id: 200, description: 'Yard switch' }])
        const ids = editor.addableGroups.flatMap(g => g.defs.map(d => d.id))
        expect(ids).toContain('ONCLOSE')
        expect(ids).toContain('ONTHROW')
    })

    it('includes a sensor-gated handler once a sensor is defined', () => {
        const state = { eventHandlers: [], roster: [], turnouts: [], sensors: [{ id: 1, description: '' }], signals: [], routes: [], sequences: [], aliases: [], hasStackedMotorShield: false, halDevices: [] } as unknown as ConfigEditorState
        const editor = Object.create(EventHandlersEditorCustomElement.prototype) as EventHandlersEditorCustomElement
        Object.assign(editor, { state })
        const ids = editor.addableGroups.flatMap(g => g.defs.map(d => d.id))
        expect(ids).toContain('ONSENSOR')
    })
})

describe('EventHandlersEditorCustomElement.addEventHandler', () => {
    it('appends a new entry seeded with default param values and selects it', () => {
        const { editor, state } = makeEditor([])
        editor.addSelection = 'ONRAILSYNCON'
        editor.blockCanvas = { reload: vi.fn(), refreshSize: vi.fn() }
        editor.rowRawEditor = { flush: vi.fn(), switchModel: vi.fn() }

        editor.addEventHandler()

        expect(state.eventHandlers).toMatchObject([{ command: 'ONRAILSYNCON', text: 'ONRAILSYNCON\nDONE' }])
        expect(state.syncAll).toHaveBeenCalled()
        expect(editor.selectedIndex).toBe(0)
        expect(editor.blockCanvas.reload).toHaveBeenCalledWith('ONRAILSYNCON\nDONE', true, 'ONRAILSYNCON')
    })

    it('seeds a number param to 0 when nothing else provides a default', () => {
        const { editor, state } = makeEditor([])
        editor.addSelection = 'ONBLOCKENTER'
        editor.blockCanvas = { reload: vi.fn(), refreshSize: vi.fn() }
        editor.rowRawEditor = { flush: vi.fn(), switchModel: vi.fn() }

        editor.addEventHandler()

        expect(state.eventHandlers).toMatchObject([{ command: 'ONBLOCKENTER', text: 'ONBLOCKENTER(0)\nDONE' }])
    })

    it('stores "On sensor active" as an ONBUTTON with a type, and draws it as the helper', () => {
        const { editor, state } = makeEditor([])
        ;(state as any).sensors = [{ id: 5 }]
        const reload = vi.fn()
        Object.assign(editor, { state, addSelection: 'ONSENSORACTIVE', blockCanvas: { reload, refreshSize: vi.fn() }, rowRawEditor: { flush: vi.fn(), switchModel: vi.fn() } })

        editor.addEventHandler()

        const entry = state.eventHandlers[0]
        expect(entry).toMatchObject({ command: 'ONBUTTON', type: 'sensor-active', text: 'ONBUTTON(5)\nDONE' })
        expect(editor.getDisplayName(entry)).toBe('On sensor active (5)')
        expect(reload).toHaveBeenCalledWith(entry.text, true, 'ONSENSORACTIVE')
    })
})

describe('EventHandlersEditorCustomElement.removeEventHandler', () => {
    const handlers = (): EventHandlerEntry[] => [
        { command: 'ONRAILSYNCON', text: 'ONRAILSYNCON\nDONE' },
        { command: 'ONRAILSYNCOFF', text: 'ONRAILSYNCOFF\nDONE' },
        { command: 'ONBLOCKENTER', text: 'ONBLOCKENTER(1)\nDONE' },
    ]

    it('re-selects the nearest remaining entry when the selected row is removed', async () => {
        const { editor, state } = makeEditor(handlers())
        editor.selectedIndex = 2
        editor.blockCanvas = { reload: vi.fn(), refreshSize: vi.fn() }
        editor.rowRawEditor = { flush: vi.fn(), switchModel: vi.fn() }

        await editor.removeEventHandler(2)

        expect(state.eventHandlers.length).toBe(2)
        expect(editor.selectedIndex).toBe(1)
    })

    it('decrements selectedIndex when a row before it is removed, keeping the same logical entry selected', async () => {
        const { editor, state } = makeEditor(handlers())
        editor.selectedIndex = 2 // ONBLOCKENTER
        editor.blockCanvas = { reload: vi.fn(), refreshSize: vi.fn() }
        editor.rowRawEditor = { flush: vi.fn(), switchModel: vi.fn() }

        await editor.removeEventHandler(0) // remove ONRAILSYNCON, before the selection

        expect(state.eventHandlers).toEqual([handlers()[1], handlers()[2]])
        expect(editor.selectedIndex).toBe(1)
        expect(state.eventHandlers[editor.selectedIndex!]).toEqual(handlers()[2])
    })

    it('clears selectedIndex when removing the last remaining entry', async () => {
        const { editor, state } = makeEditor([handlers()[0]])
        editor.selectedIndex = 0
        editor.blockCanvas = { reload: vi.fn(), refreshSize: vi.fn() }
        editor.rowRawEditor = { flush: vi.fn(), switchModel: vi.fn() }

        await editor.removeEventHandler(0)

        expect(state.eventHandlers).toEqual([])
        expect(editor.selectedIndex).toBeNull()
    })
})

describe('EventHandlersEditorCustomElement.selectedTab / setRowTab', () => {
    it('defaults to blocks for a parseable handler', () => {
        const { editor } = makeEditor([{ command: 'ONSENSOR', text: 'ONSENSOR(200)\nDONE' }])
        editor.selectedIndex = 0
        expect(editor.selectedTab).toBe('blocks')
    })

    it('falls back to text when the handler body does not parse', () => {
        const { editor } = makeEditor([{ command: 'ONSENSOR', text: 'ONSENSOR(200)\nFROBNICATE(1)' }])
        editor.selectedIndex = 0
        expect(editor.selectedTab).toBe('text')
    })

    it('respects an explicit per-row choice over the parseability fallback', () => {
        const { editor } = makeEditor([{ command: 'ONSENSOR', text: 'ONSENSOR(200)\nDONE' }])
        editor.selectedIndex = 0
        editor.setRowTab(0, 'text')
        expect(editor.selectedTab).toBe('text')
    })
})

describe('EventHandlersEditorCustomElement.flushPending', () => {
    it('flushes both the whole-file and per-row Monaco editors', () => {
        const { editor } = makeEditor([])
        const rawFlush = vi.fn()
        const rowFlush = vi.fn()
        editor.rawEditor = { flush: rawFlush }
        editor.rowRawEditor = { flush: rowFlush, switchModel: vi.fn() }

        editor.flushPending()

        expect(rawFlush).toHaveBeenCalled()
        expect(rowFlush).toHaveBeenCalled()
    })
})

describe('EventHandlersEditorCustomElement - editing one handler never touches another', () => {
    const entries = (): EventHandlerEntry[] => [
        { command: 'ONTHROW', uid: 'aaaaaa', text: 'ONTHROW(1)\nCLOSE(2)\nDONE' },
        { command: 'ONCLOSE', uid: 'bbbbbb', text: 'ONCLOSE(1)\nTHROW(2)\nDONE' },
        { command: 'ONTHROW', uid: 'cccccc', text: 'ONTHROW(3)\nFROBNICATE(1)' },
    ]

    it('updateHandlerText changes only the addressed entry', () => {
        for (let target = 0; target < 3; target++) {
            const { editor, state } = makeEditor(entries())
            editor.updateHandlerText(target, 'ONTHROW(9)\nDONE')
            state.eventHandlers.forEach((h, i) => expect(h.text).toBe(i === target ? 'ONTHROW(9)\nDONE' : entries()[i].text))
        }
    })

    it('has the new content ready before the selection moves, so a Raw editor created by it is not seeded with the old one', () => {
        const { editor } = makeEditor(entries())
        const seen: string[] = []
        let index: number | null = null
        Object.defineProperty(editor, 'selectedIndex', { get: () => index, set: (v: number) => { index = v; seen.push(editor.rowRawSnapshot) } })
        editor.selectEntry(0)
        editor.selectEntry(2)
        expect(seen).toEqual([entries()[0].text, entries()[2].text])
    })

    it('flushes a pending Raw edit into the outgoing handler before switching', () => {
        const { editor, state } = makeEditor(entries())
        editor.selectedIndex = 0
        editor.rowRawEditor = { flush: () => { editor.applyRowRawChange('ONTHROW(1)\nDONE'); return '' }, switchModel: vi.fn() }
        editor.selectEntry(1)
        expect(state.eventHandlers.map(h => h.text)).toEqual(['ONTHROW(1)\nDONE', entries()[1].text, entries()[2].text])
    })

    it('treats a body the blocks would rewrite as Raw-only', () => {
        const { editor } = makeEditor([])
        expect(editor.canUseBlocks({ command: 'ONTHROW', text: 'ONTHROW(1)\nDONE\n// dangling' })).toBe(false)
    })

    it('follows the same handler after a whole-file Raw edit reorders the list', () => {
        const { editor, state } = makeEditor(entries())
        const reload = vi.fn()
        editor.blockCanvas = { reload, refreshSize: vi.fn() }
        editor.selectedIndex = 0
        editor.setTab('raw')
        state.eventHandlers = [entries()[1], entries()[0]]
        editor.setTab('visual')
        expect(editor.selectedIndex).toBe(1)
        expect(reload).toHaveBeenLastCalledWith(entries()[0].text, false, 'ONTHROW')
    })
})
