/**
 * The block canvas must only write back to its host for a real edit. Blockly delivers change events
 * asynchronously (after the load that caused them has finished), so these tests replay such late
 * events against a real headless Blockly workspace.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest'
import * as Blockly from 'blockly/core'
import { ExrailBlockCanvasCustomElement } from '../../src/renderer/src/components/visual-editors/exrail-block-canvas'
import { registerExrailBlocks } from '../../src/renderer/src/components/visual-editors/exrail-blockly-blocks'

const defined = {
    roster: [], turnouts: [{ id: 200 }, { id: 201 }, { id: 202 }], sensors: [{ id: 300 }], signals: [],
    routes: [], sequences: [], aliases: [], tracks: [], pixels: [],
}

// Pulled in through the canvas's services; needs a DOM and plays no part here.
vi.mock('monaco-editor', () => ({}))

beforeAll(() => registerExrailBlocks())

function makeCanvas(kind: string, body: string) {
    const onFullTextChange = vi.fn()
    const onBodyChange = vi.fn()
    const canvas = Object.create(ExrailBlockCanvasCustomElement.prototype) as any
    Object.assign(canvas, {
        kind, initialBody: body, defined, editing: true, headerId: 1, headerAlias: '', headerDescription: '',
        workspace: new Blockly.Workspace(), parseError: null, outputText: '', _suppressChange: false, _baseline: '', _loadCount: 0,
        onFullTextChange, onBodyChange,
    })
    canvas._loadInto(canvas.workspace)
    const lateEvent = () => canvas._onWorkspaceEvent({ type: Blockly.Events.BLOCK_CREATE })
    const load = (next: string) => { canvas.initialBody = next; canvas.workspace.clear(); canvas._loadInto(canvas.workspace) }
    return { canvas, onFullTextChange, onBodyChange, lateEvent, load }
}

const HANDLERS = [
    'ONTHROW(200)\nCLOSE(201)\nDONE',
    'ONCLOSE(200)\nTHROW(201)\nDONE // trailing note',
    'ONBUTTON(300)\nCLOSE(200)\nCLOSE(201)\nDONE',
    'ONTHROW(202)',
    'ONTHROW(200)\nONTHROW(201)\nCLOSE(202)\nDONE',
    // Not representable as blocks:
    'ONTHROW(201)\nCLOSE(200)\nDONE\n// dangling comment',
    'ONCLOSE(201)\nFROBNICATE(1)\nDONE',
    '',
]

describe('block canvas - loading never writes back', () => {
    it.each(HANDLERS)('late events after loading %j are ignored', (text) => {
        const { onFullTextChange, lateEvent } = makeCanvas('ONTHROW', text)
        lateEvent()
        lateEvent()
        expect(onFullTextChange).not.toHaveBeenCalled()
    })

    it('late events after switching between every pair of handlers are ignored', () => {
        const { onFullTextChange, lateEvent, load } = makeCanvas('ONTHROW', HANDLERS[0])
        for (const a of HANDLERS) {
            for (const b of HANDLERS) {
                load(a)
                load(b)
                lateEvent()
            }
        }
        expect(onFullTextChange).not.toHaveBeenCalled()
    })

    it('normalizing references never writes the stand-in for an unrepresentable body', () => {
        const { canvas, onFullTextChange } = makeCanvas('ONTHROW', 'ONCLOSE(201)\nFROBNICATE(1)\nDONE')
        canvas.defined = { ...defined, aliases: [{ name: 'first', value: '200', aliasType: 'Turnout' }] }
        canvas._normalizeExistingBlocks()
        expect(onFullTextChange).not.toHaveBeenCalled()
    })

    it('does the same for ROUTE bodies', () => {
        const { onBodyChange, lateEvent, load } = makeCanvas('ROUTE', 'THROW(200)\nDONE')
        for (const body of ['CLOSE(201)\nDONE', 'FROBNICATE(1)', 'THROW(200)\nDONE']) {
            load(body)
            lateEvent()
        }
        expect(onBodyChange).not.toHaveBeenCalled()
    })
})

describe('block canvas - real edits are written back', () => {
    it('rewrites an aliased id in the loaded handler, and only for the entry still loaded', async () => {
        const { canvas, onFullTextChange, load } = makeCanvas('ONTHROW', 'ONTHROW(200)\nCLOSE(201)\nDONE')
        canvas.defined = { ...defined, aliases: [{ name: 'siding', value: '201', aliasType: 'Turnout' }] }
        load('ONTHROW(200)\nCLOSE(201)\nDONE')
        load('ONTHROW(202)\nTHROW(201)\nDONE')
        await Promise.resolve()
        expect(onFullTextChange.mock.calls).toEqual([['ONTHROW(202)\nTHROW(siding)\nDONE']])
    })

    it('reports an edit once, with only the loaded handler changed', () => {
        const { canvas, onFullTextChange, lateEvent } = makeCanvas('ONTHROW', 'ONTHROW(200)\nCLOSE(201)\nDONE')
        canvas.workspace.getAllBlocks(false).find((b: Blockly.Block) => b.type === 'CLOSE').dispose(true)
        lateEvent()
        lateEvent()
        expect(onFullTextChange.mock.calls).toEqual([['ONTHROW(200)\nDONE']])
    })

    it('adds DONE when every block is removed, so it cannot fall through into the next handler', () => {
        const { canvas, onFullTextChange, lateEvent } = makeCanvas('ONTHROW', 'ONTHROW(200)\nCLOSE(201)\nDONE')
        canvas.workspace.getTopBlocks(false)[0].getNextBlock().dispose(false)
        lateEvent()
        expect(onFullTextChange).toHaveBeenCalledExactlyOnceWith('ONTHROW(200)\nDONE')
    })
})
