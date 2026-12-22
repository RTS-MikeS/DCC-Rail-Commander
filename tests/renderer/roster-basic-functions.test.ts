import { describe, it, expect, vi } from 'vitest'
import { RosterEditorCustomElement } from '../../src/renderer/src/components/visual-editors/roster-editor'
import { ConfigEditorState } from '../../src/renderer/src/models/config-editor-state'

function makeState(): ConfigEditorState {
    const state = Object.create(ConfigEditorState.prototype) as ConfigEditorState
    for (const field of ['roster', 'turnouts', 'turnoutFolders', 'sensorFolders', 'eventHandlerFolders', 'aliasFolders', 'rosterFolders', 'signalFolders', 'routeFolders', 'sequenceFolders', 'automationFolders', 'sensors', 'signals', 'routes', 'automations', 'sequences', 'eventHandlers', 'aliases']) {
        Object.defineProperty(state, field, { value: [], writable: true, enumerable: true, configurable: true })
    }
    Object.assign(state, {
        installerState: { appVersion: '0.1.0', configFiles: [{ name: 'myRoster.h', content: '' }], selectedDevice: null },
        configHContent: '',
        hasChanges: false,
        // Object.create skips field initializers; the real default is true, which is what users run with.
        strictAliases: true,
        rosterPreservedComments: '',
        turnoutPreservedComments: '',
        preservedAutomationContent: '',
        generatedHalDevicesContent: '',
        generatedTrackManagerContent: '',
        generatedTurnoutDefaultsContent: '',
    })
    return state
}

function makeEditor(state: ConfigEditorState) {
    const editor = Object.create(RosterEditorCustomElement.prototype) as RosterEditorCustomElement
    Object.assign(editor, {
        state,
        ea: { publish: vi.fn(), subscribe: vi.fn() },
        toastService: { show: vi.fn() },
        editorDefaultView: { value: 'visual' as const },
        splitterObj: null,
        activeTab: 'visual' as const,
        _userChoseTab: false,
        editBuffer: null,
        editBufferIndex: null,
        rawEditor: null,
        rawSnapshot: '',
        _rawText: '',
        errorMessage: '',
        dccAddressInput: '',
        aliasInput: '',
        appendedFunctionsList: [],
        selectedNodeType: null,
        selectedMacroName: null,
        quickLights: false,
        quickSound: false,
    })
    // Tree rebuild needs the Syncfusion widget; irrelevant here.
    ;(editor as unknown as { _rebuildTree: () => void })._rebuildTree = () => {}
    ;(editor as unknown as { _defaultFolder: () => string }) ._defaultFolder = () => ''
    return editor
}

describe('adding a loco with the basic functions', () => {
    it('writes Headlight/Bell/*Horn into the raw roster', () => {
        const state = makeState()
        const editor = makeEditor(state)

        editor.addEntry()
        editor.quickLights = true
        editor.quickSound = true
        editor.applyBasicFunctions()

        expect(state.roster[0].functions.map(f => f.name)).toEqual(['Headlight', 'Bell', 'Horn'])

        editor.setTab('raw')
        expect(editor.rawSnapshot).toContain('"Headlight/Bell/*Horn"')
    })

    it('pre-fills a name_address alias on a new loco so strict aliases does not block the edit', () => {
        const state = makeState()
        const editor = makeEditor(state)

        editor.addEntry()

        expect(editor.aliasInput).toBe('New_Loco_1_1')
        expect(editor.errorMessage).toBe('')
        expect(state.aliases.map(a => a.name)).toContain('New_Loco_1_1')
    })

    it('lets the user clear the pre-filled alias when strict aliases is off', () => {
        const state = makeState()
        ;(state as unknown as { strictAliases: boolean }).strictAliases = false
        const editor = makeEditor(state)

        editor.addEntry()
        editor.clearAlias()

        expect(editor.aliasInput).toBe('')
        expect(state.aliases).toEqual([])
    })

    it('sound only leaves F0 empty in the raw roster', () => {
        const state = makeState()
        const editor = makeEditor(state)

        editor.addEntry()
        editor.quickSound = true
        editor.applyBasicFunctions()

        editor.setTab('raw')
        expect(editor.rawSnapshot).toContain('"/Bell/*Horn"')
    })
})
