import { describe, expect, it } from 'vitest'

import { ConfigEditorState } from '../../src/renderer/src/models/config-editor-state'
import { renameIdentifierInCode } from '../../src/renderer/src/utils/rename-alias-refs'

describe('renameIdentifierInCode', () => {
    it('renames whole-word uses only', () => {
        const src = 'THROW(YARD_A)\nCLOSE(YARD_A)\nIFTHROWN(YARD_AB)'
        expect(renameIdentifierInCode(src, 'YARD_A', 'YARD_B')).toBe('THROW(YARD_B)\nCLOSE(YARD_B)\nIFTHROWN(YARD_AB)')
    })

    it('leaves string literals and comments untouched', () => {
        const src = 'ONTHROW(YARD_A) // YARD_A note\nROUTE(1, "YARD_A route")'
        expect(renameIdentifierInCode(src, 'YARD_A', 'NEW')).toBe('ONTHROW(NEW) // YARD_A note\nROUTE(1, "YARD_A route")')
    })

    it('returns the same string when nothing matches', () => {
        const src = 'DONE'
        expect(renameIdentifierInCode(src, 'X', 'Y')).toBe(src)
    })
})

describe('ConfigEditorState.renameAliasReferences', () => {
    it('rewrites uses in routes, sequences, automations, events, preserved code and custom files', () => {
        const custom = { name: 'myCustom.h', content: 'ONCLOSE(OLD)\n  DONE\n' }
        const cpp = { name: 'myHal.cpp', content: 'int OLD;' }
        const state: any = {
            routes: [{ id: 1, description: 'OLD', body: 'THROW(OLD)\nDONE' }, { id: 2, description: '', body: 'DONE' }],
            automations: [{ id: 3, description: '', body: 'CLOSE(OLD)' }],
            sequences: [{ id: 4, body: 'IFTHROWN(OLD)' }],
            eventHandlers: [{ command: 'ONTHROW', text: 'ONTHROW(OLD)\n  CLOSE(OLD)\nDONE' }],
            preservedAutomationContent: 'AUTOMATION(9, "x") THROW(OLD) DONE',
            installerState: { configFiles: [custom, cpp] },
            isCustomFile: (n: string) => n.startsWith('my') && n !== 'myRoutes.h',
        }
        const untouched = state.routes[1]
        ;(ConfigEditorState.prototype as any).renameAliasReferences.call(state, 'OLD', 'NEW')
        expect(state.routes[0].body).toBe('THROW(NEW)\nDONE')
        expect(state.routes[0].description).toBe('OLD')
        expect(state.routes[1]).toBe(untouched)
        expect(state.automations[0].body).toBe('CLOSE(NEW)')
        expect(state.sequences[0].body).toBe('IFTHROWN(NEW)')
        expect(state.eventHandlers[0].text).toBe('ONTHROW(NEW)\n  CLOSE(NEW)\nDONE')
        expect(state.preservedAutomationContent).toContain('THROW(NEW)')
        expect(custom.content).toBe('ONCLOSE(NEW)\n  DONE\n')
        expect(cpp.content).toBe('int OLD;')
    })
})
