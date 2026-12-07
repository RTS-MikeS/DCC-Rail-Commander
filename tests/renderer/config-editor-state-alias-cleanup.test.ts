import { describe, it, expect, vi } from 'vitest'

import { ConfigEditorState } from '../../src/renderer/src/models/config-editor-state'
import { SignalsEditorCustomElement } from '../../src/renderer/src/components/visual-editors/signals-editor'
import { SensorsEditorCustomElement } from '../../src/renderer/src/components/visual-editors/sensors-editor'
import { withAliasNote } from '../../src/renderer/src/utils/confirm-action'
import { makeDialogService } from './dialog-service-stub'

// Real ConfigEditorState, built like dirty-state.test.ts's factory (Object.create skips the
// constructor's DI; @observable fields need defineProperty to become writable own properties).
function makeState(fields: Record<string, unknown>): ConfigEditorState {
    const state = Object.create(ConfigEditorState.prototype) as ConfigEditorState
    for (const field of ['roster', 'turnouts', 'turnoutFolders', 'sensorFolders', 'eventHandlerFolders', 'aliasFolders', 'rosterFolders', 'signalFolders', 'routeFolders', 'sequenceFolders', 'automationFolders', 'sensors', 'signals', 'routes', 'automations', 'sequences', 'eventHandlers', 'aliases']) {
        Object.defineProperty(state, field, { value: [], writable: true, enumerable: true, configurable: true })
    }
    Object.assign(state, {
        installerState: { appVersion: '0.1.0', configFiles: [], selectedDevice: null },
        configHContent: '',
        hasChanges: false,
        strictAliases: false,
        aliasSortOrder: { value: 'name' },
        rosterPreservedComments: '',
        turnoutPreservedComments: '',
        preservedAutomationContent: '',
        generatedHalDevicesContent: '',
        generatedTrackManagerContent: '',
        generatedTurnoutDefaultsContent: '',
    })
    Object.assign(state, fields)
    return state
}

const names = (state: ConfigEditorState) => state.aliases.map(a => a.name)

describe('ConfigEditorState — alias cleanup when an object is deleted', () => {
    it("removes a deleted object's alias, and only that one", () => {
        const state = makeState({
            sensors: [{ id: 30, description: '' }, { id: 31, description: '' }],
            aliases: [
                { name: 'YARD', value: '30', aliasType: 'Sensor' },
                { name: 'MAIN', value: '31', aliasType: 'Sensor' },
            ],
        })
        expect(state.removeAliasesOwnedBy(30, 'Sensor')).toEqual(['YARD'])
        expect(names(state)).toEqual(['MAIN'])
        expect(state.hasChanges).toBe(true)
    })

    it("keeps an alias of another type on the same number", () => {
        const state = makeState({
            sensors: [{ id: 30, description: '' }],
            turnouts: [{ type: 'DCC', id: 30, addr: 1, subAddr: 0, description: '', defaultState: 'CLOSED' }],
            aliases: [
                { name: 'YARD_SENSOR', value: '30', aliasType: 'Sensor' },
                { name: 'YARD_POINTS', value: '30', aliasType: 'Turnout' },
            ],
        })
        state.removeAliasesOwnedBy(30, 'Sensor')
        expect(names(state)).toEqual(['YARD_POINTS'])
    })

    it('keeps the alias while another object of the same type still has that id', () => {
        const state = makeState({
            sensors: [{ id: 30, description: 'a' }, { id: 30, description: 'b' }],
            aliases: [{ name: 'YARD', value: '30', aliasType: 'Sensor' }],
        })
        expect(state.removeAliasesOwnedBy(30, 'Sensor')).toEqual([])
        expect(names(state)).toEqual(['YARD'])
    })

    it('removes an untyped alias only when nothing else has that number', () => {
        const shared = makeState({
            sensors: [{ id: 30, description: '' }],
            routes: [{ id: 30, description: '', body: '' }],
            aliases: [{ name: 'THIRTY', value: '30' }],
        })
        shared.removeAliasesOwnedBy(30, 'Sensor')
        expect(names(shared)).toEqual(['THIRTY'])

        const sole = makeState({ sensors: [{ id: 30, description: '' }], aliases: [{ name: 'THIRTY', value: '30' }] })
        sole.removeAliasesOwnedBy(30, 'Sensor')
        expect(names(sole)).toEqual([])
    })

    it("addresses a pin signal by its red pin", () => {
        const state = makeState({
            signals: [{ type: 'PIN', red: 22, amber: 23, green: 24 }],
            aliases: [{ name: 'HOME_SIG', value: '22', aliasType: 'Signal' }],
        })
        state.removeAliasesOwnedBy(22, 'Signal')
        expect(names(state)).toEqual([])
    })

    it('removeRosterEntry / removeTurnoutEntry take their alias with them', () => {
        const state = makeState({
            roster: [{ dccAddress: 3, name: 'Loco', functions: [], comment: '' }],
            turnouts: [{ type: 'DCC', id: 200, addr: 1, subAddr: 0, description: '', defaultState: 'CLOSED' }],
            aliases: [
                { name: 'BLUE_ENGINE', value: '3', aliasType: 'Roster' },
                { name: 'JUNCTION', value: '200', aliasType: 'Turnout' },
            ],
        })
        state.removeRosterEntry(0)
        state.removeTurnoutEntry(0)
        expect(state.roster).toEqual([])
        expect(state.turnouts).toEqual([])
        expect(names(state)).toEqual([])
    })

    describe('aliasRemovalNote', () => {
        it('is empty for an object with no alias', () => {
            const state = makeState({ sensors: [{ id: 30, description: '' }] })
            expect(state.aliasRemovalNote(30, 'Sensor')).toBe('')
        })

        it('names the alias, and every place it is still used (code only, not comments/strings)', () => {
            const state = makeState({
                sensors: [{ id: 30, description: '' }],
                aliases: [{ name: 'YARD', value: '30', aliasType: 'Sensor' }],
                routes: [{ id: 1, description: '', body: 'AT(YARD)' }],
                sequences: [{ id: 2, body: '// waits for YARD\nPRINT("YARD")' }],
                eventHandlers: [{ text: 'ONSENSOR(YARD)\nDONE' }],
            })
            expect(state.aliasRemovalNote(30, 'Sensor')).toBe(
                'Its alias YARD will also be removed. It is still used in Routes, Event Handlers — those lines will need updating.',
            )
        })

        it('is appended to the confirm message', () => {
            expect(withAliasNote('Remove it?', '')).toBe('Remove it?')
            expect(withAliasNote('Remove it?', 'Its alias X will also be removed.')).toBe('Remove it? Its alias X will also be removed.')
        })
    })
})

describe('editor deletes clean up aliases', () => {
    it('signals editor: deleting a signal removes its alias and says so in the confirm dialog', async () => {
        const state = makeState({
            signals: [{ type: 'NEOPIXEL', id: 1000, redColour: 0xff0000, amberColour: 0xff6400, greenColour: 0x00ff00 }],
            aliases: [{ name: 'HOME_SIG', value: '1000', aliasType: 'Signal' }],
        })
        const dialogService = makeDialogService('ok')
        const editor = Object.create(SignalsEditorCustomElement.prototype) as SignalsEditorCustomElement
        Object.assign(editor, { state, dialogService, _rowBeforeEdit: new Map() })

        await editor.removeSignal(0)

        expect(dialogService.open).toHaveBeenCalledWith(expect.objectContaining({
            model: expect.objectContaining({ message: 'Are you sure you want to remove this signal? Its alias HOME_SIG will also be removed.' }),
        }))
        expect(state.signals).toEqual([])
        expect(names(state)).toEqual([])
    })

    it('cancelling the delete keeps the alias', async () => {
        const state = makeState({
            sensors: [{ id: 30, description: '' }],
            aliases: [{ name: 'YARD', value: '30', aliasType: 'Sensor' }],
        })
        const editor = Object.create(SensorsEditorCustomElement.prototype) as SensorsEditorCustomElement
        Object.assign(editor, { state, dialogService: makeDialogService('cancel'), _idBeforeEdit: new Map(), _rowBeforeEdit: new Map(), toastService: { show: vi.fn() } })

        await editor.removeSensor(0)

        expect(state.sensors).toHaveLength(1)
        expect(names(state)).toEqual(['YARD'])
    })
})
