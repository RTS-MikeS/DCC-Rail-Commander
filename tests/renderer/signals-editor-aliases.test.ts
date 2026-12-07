import { describe, it, expect, vi } from 'vitest'

import { ConfigEditorState } from '../../src/renderer/src/models/config-editor-state'
import { SignalsEditorCustomElement } from '../../src/renderer/src/components/visual-editors/signals-editor'
import type { SignalEntry } from '../../src/renderer/src/utils/myAutomationParser'

// Real ConfigEditorState (built like dirty-state.test.ts's factory) so alias carry-forward goes
// through the real syncAliasForId().
function makeState(signals: SignalEntry[], aliases: Array<{ name: string; value: string; aliasType?: string }>, strictAliases = false): ConfigEditorState {
    const state = Object.create(ConfigEditorState.prototype) as ConfigEditorState
    for (const field of ['roster', 'turnouts', 'turnoutFolders', 'sensorFolders', 'eventHandlerFolders', 'aliasFolders', 'rosterFolders', 'signalFolders', 'routeFolders', 'sequenceFolders', 'automationFolders', 'sensors', 'signals', 'routes', 'automations', 'sequences', 'eventHandlers', 'aliases']) {
        Object.defineProperty(state, field, { value: [], writable: true, enumerable: true, configurable: true })
    }
    Object.assign(state, {
        installerState: { appVersion: '0.1.0', configFiles: [{ name: 'mySignals.h', content: '' }, { name: 'myAliases.h', content: '' }], selectedDevice: null },
        configHContent: '',
        hasChanges: false,
        strictAliases,
        aliasSortOrder: { value: 'name' },
        rosterPreservedComments: '',
        turnoutPreservedComments: '',
        preservedAutomationContent: '',
        generatedHalDevicesContent: '',
        generatedTrackManagerContent: '',
        generatedTurnoutDefaultsContent: '',
    })
    state.signals = signals
    state.aliases = aliases as ConfigEditorState['aliases']
    return state
}

function makeEditor(state: ConfigEditorState) {
    const toast = { show: vi.fn() }
    const editor = Object.create(SignalsEditorCustomElement.prototype) as SignalsEditorCustomElement
    Object.assign(editor, { state, toastService: toast, _rowBeforeEdit: new Map(), activeTab: 'visual', rawEditor: null, rawSnapshot: '' })
    return { editor, toast }
}

const neo = (id: number): SignalEntry => ({ type: 'NEOPIXEL', id, redColour: 0xff0000, amberColour: 0xff6400, greenColour: 0x00ff00 })

describe('SignalsEditor — signal aliases', () => {
    it('moves the alias to the new pixel when a NeoPixel signal is re-pointed', () => {
        const state = makeState([neo(1000)], [{ name: 'HOME_SIG', value: '1000', aliasType: 'Signal' }])
        const { editor } = makeEditor(state)

        editor.captureRowBeforeEdit(0)
        state.signals[0] = { ...state.signals[0], id: 1005 } as SignalEntry  // the picker's live two-way write
        editor.updateSignal(0, state.signals[0])

        expect(state.aliases).toEqual([expect.objectContaining({ name: 'HOME_SIG', value: '1005', aliasType: 'Signal' })])
    })

    it("follows a pin signal's red pin, and survives a kind change", () => {
        const state = makeState([{ type: 'PIN', red: 22, amber: 23, green: 24 }], [{ name: 'HOME_SIG', value: '22', aliasType: 'Signal' }])
        const { editor } = makeEditor(state)

        editor.changeSignalType(0, 'DCC')
        expect(state.aliases[0].value).toBe('0')
    })

    it('sets an alias from the row', () => {
        const state = makeState([neo(1000)], [])
        const { editor } = makeEditor(state)

        editor.makeAliasChangeHandler(0)('HOME_SIG')

        expect(state.aliases).toEqual([expect.objectContaining({ name: 'HOME_SIG', value: '1000', aliasType: 'Signal' })])
    })

    it('with Strict aliases on, reverts an edit to a signal that has no alias', () => {
        const state = makeState([neo(1000)], [], true)
        const { editor, toast } = makeEditor(state)

        editor.captureRowBeforeEdit(0)
        state.signals[0] = { ...state.signals[0], description: 'Changed' } as SignalEntry
        editor.updateSignal(0, state.signals[0])

        expect(state.signals[0].description).toBeUndefined()
        expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Alias Required' }))
    })

    it('with Strict aliases on, still lets a new signal change kind before it has an alias', () => {
        const state = makeState([{ type: 'PIN', red: 0, amber: 0, green: 0 }], [], true)
        const { editor, toast } = makeEditor(state)

        editor.changeSignalType(0, 'DCC')

        expect(state.signals[0].type).toBe('DCC')
        expect(toast.show).not.toHaveBeenCalled()
    })

    it('puts a refused Initial choice back in the <select>', () => {
        const state = makeState([{ ...neo(1000), initialState: 'RED' }], [], true)
        const { editor, toast } = makeEditor(state)
        const select = { value: 'GREEN' } as HTMLSelectElement

        editor.setInitialState(0, 'GREEN', select)

        expect(select.value).toBe('RED')
        expect(state.signals[0]).toMatchObject({ initialState: 'RED' })
        expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Alias Required' }))
    })
})
