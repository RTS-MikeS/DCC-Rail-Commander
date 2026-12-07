import { describe, expect, it, vi } from 'vitest'

import {
    ConfigEditorState,
    MANAGED_TRACK_MANAGER_TAG,
    MANAGED_TURNOUT_DEFAULTS_TAG,
    MANAGED_SIGNAL_DEFAULTS_TAG,
} from '../../src/renderer/src/models/config-editor-state'

function trackManagerBlock(body: string): string {
    return [
        MANAGED_TRACK_MANAGER_TAG,
        '// This TrackManager block is managed by DCC-Rail-Commander.',
        '// Do not edit inside this block manually.',
        body,
        MANAGED_TRACK_MANAGER_TAG,
    ].join('\n')
}

function turnoutDefaultsBlock(body: string): string {
    return [
        MANAGED_TURNOUT_DEFAULTS_TAG,
        '// This turnout-defaults block is managed by DCC-Rail-Commander.',
        '// Do not edit inside this block manually.',
        body,
        MANAGED_TURNOUT_DEFAULTS_TAG,
    ].join('\n')
}

const TRACK_MANAGER_BODY = 'AUTOSTART\nSET_TRACK(A,MAIN)\nSET_TRACK(B,PROG)\nDONE'
const TURNOUT_DEFAULTS_BODY = 'AUTOSTART\n  THROW(5)\nDONE'

function makeState(configFiles: Array<{ name: string; content: string }>) {
    const state = {
        installerState: { appVersion: '0.1.0', configFiles },
        roster: [],
        turnouts: [],
        sensors: [],
        signals: [],
        routes: [],
        automations: [],
        sequences: [],
        aliases: [],
        generatedTrackManagerContent: '',
        generatedTurnoutDefaultsContent: '',
        generatedHalDevicesContent: '',
        preservedAutomationContent: '',
        _syncGeneratedTurnoutDefaultsContent: vi.fn(),
        getPrimaryAliasNameForId: ConfigEditorState.prototype.getPrimaryAliasNameForId,
        isCustomFile: ConfigEditorState.prototype.isCustomFile,
        _snapshotFiles: (ConfigEditorState.prototype as any)._snapshotFiles,
        reconcileChanges: ConfigEditorState.prototype.reconcileChanges,
    }
    Object.defineProperty(state, 'generatedSignalDefaultsContent', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'generatedSignalDefaultsContent')!)
    Object.defineProperty(state, 'startupPreview', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'startupPreview')!)
    Object.defineProperty(state, 'automationPreview', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'automationPreview')!)
    Object.defineProperty(state, 'automationsRaw', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'automationsRaw')!)
    Object.defineProperty(state, 'customFileNames', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'customFileNames')!)
    Object.defineProperty(state, 'hasStackedMotorShield', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'hasStackedMotorShield')!)
    return state
}

describe('ConfigEditorState — myStartup.h', () => {
    it('rehydrates TrackManager/TurnoutDefaults from an existing myStartup.h on load', () => {
        const startupContent = [trackManagerBlock(TRACK_MANAGER_BODY), '', turnoutDefaultsBlock(TURNOUT_DEFAULTS_BODY)].join('\n')
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myStartup.h', content: startupContent },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).generatedTrackManagerContent).toBe(TRACK_MANAGER_BODY)
        expect((state as any).hasChanges).toBe(false)
        expect(state.installerState.configFiles.filter(f => f.name === 'myStartup.h')).toHaveLength(1)
    })

    it('hasStackedMotorShield reflects config.h MOTOR_SHIELD_TYPE — false by default, true for EXCSB1_WITH_EX8874', () => {
        const singleShieldState = makeState([
            { name: 'config.h', content: '#define MOTOR_SHIELD_TYPE STANDARD_MOTOR_SHIELD\n' },
        ])
        ConfigEditorState.prototype.loadFromInstallerState.call(singleShieldState as any)
        expect((singleShieldState as any).hasStackedMotorShield).toBe(false)

        const stackedShieldState = makeState([
            { name: 'config.h', content: '#define MOTOR_SHIELD_TYPE EXCSB1_WITH_EX8874\n' },
        ])
        ConfigEditorState.prototype.loadFromInstallerState.call(stackedShieldState as any)
        expect((stackedShieldState as any).hasStackedMotorShield).toBe(true)
    })

    it('leaves TrackManager/TurnoutDefaults empty when there is nothing to migrate and no myStartup.h', () => {
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            // Custom EXRAIL with no AUTOSTART block and no AUTOMATION(...) block either — not
            // TrackManager-shaped, and nothing for the separate AUTOMATION migration to find.
            { name: 'myAutomation.h', content: '// just a hand-written comment, nothing to migrate' },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).generatedTrackManagerContent).toBe('')
        expect(state.installerState.configFiles.some(f => f.name === 'myStartup.h')).toBe(false)
        expect((state as any).hasChanges).toBe(false)
    })

    it('migrates legacy TrackManager/TurnoutDefaults blocks out of myAutomation.h into a new myStartup.h', () => {
        // Genuinely unrelated custom code — not AUTOMATION-shaped, so the separate AUTOMATION
        // migration (see the dedicated test below) has nothing to do with it; this test is only
        // about TrackManager/TurnoutDefaults not clobbering whatever else is in the file.
        const customCode = '// a genuinely custom comment\nPRINT("hello")\nDONE'
        const legacyAutomationContent = [
            trackManagerBlock(TRACK_MANAGER_BODY),
            '',
            turnoutDefaultsBlock(TURNOUT_DEFAULTS_BODY),
            '',
            customCode,
        ].join('\n')

        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myAutomation.h', content: legacyAutomationContent },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        // Split out into a new myStartup.h with both blocks intact.
        const startupFile = state.installerState.configFiles.find(f => f.name === 'myStartup.h')
        expect(startupFile).toBeDefined()
        expect(startupFile!.content).toContain(TRACK_MANAGER_BODY)
        expect(startupFile!.content).toContain(TURNOUT_DEFAULTS_BODY)
        expect((state as any).generatedTrackManagerContent).toBe(TRACK_MANAGER_BODY)

        // myAutomation.h's custom content must not retain the migrated blocks,
        // and must not lose the user's genuinely custom code.
        expect((state as any).preservedAutomationContent).toContain(customCode)
        expect((state as any).preservedAutomationContent).not.toContain('SET_TRACK')
        expect((state as any).preservedAutomationContent).not.toContain('THROW(5)')

        // Regression: the myAutomation.h *file entry itself* (what the Advanced
        // raw editor actually displays) must be rewritten immediately too — not
        // just the in-memory preservedAutomationContent — otherwise the editor
        // keeps showing the pre-split AUTOSTART blocks verbatim right alongside
        // the new Startup editor showing the same blocks, until some unrelated
        // action (a Save, or editing another form) happens to trigger a resync.
        const automationFile = state.installerState.configFiles.find(f => f.name === 'myAutomation.h')
        expect(automationFile!.content).toContain(customCode)
        expect(automationFile!.content).not.toContain('SET_TRACK')
        expect(automationFile!.content).not.toContain('THROW(5)')
        expect(automationFile!.content).toContain('#include "myStartup.h"')

        // The split must be visible/reviewable in the next Save diff.
        expect((state as any).hasChanges).toBe(true)
    })

    it('migrates a hand-typed AUTOMATION(...) block out of myAutomation.h into myAutomations.h', () => {
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myAutomation.h', content: 'AUTOMATION(1,"My custom automation")\n  DONE' },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).automations).toEqual([{ id: 1, description: 'My custom automation', body: 'DONE' }])
        // Moved out, not merely copied — myAutomation.h's own custom content no longer has it.
        expect((state as any).preservedAutomationContent).not.toContain('AUTOMATION(1')
        const automationsFile = state.installerState.configFiles.find(f => f.name === 'myAutomations.h')
        expect(automationsFile).toBeDefined()
        expect(automationsFile!.content).toContain('AUTOMATION(1, "My custom automation")')
        expect((state as any).hasChanges).toBe(true)
    })

    it('migrates a hand-typed AUTOMATION(...) block out of a custom file (created via the + button) into myAutomations.h', () => {
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myCustomStuff.h', content: 'ALIAS(SOME_THING, 5)\nAUTOMATION(2,"Another one")\nDONE\n' },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).automations).toEqual([{ id: 2, description: 'Another one', body: 'DONE' }])
        const customFile = state.installerState.configFiles.find(f => f.name === 'myCustomStuff.h')
        expect(customFile!.content).toContain('ALIAS(SOME_THING, 5)')
        expect(customFile!.content).not.toContain('AUTOMATION(2')
        expect((state as any).hasChanges).toBe(true)
    })

    it('leaves myAutomations.h alone (no spurious migration) when no AUTOMATION(...) block exists anywhere', () => {
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myAutomation.h', content: '// just a comment' },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).automations).toEqual([])
        expect((state as any).hasChanges).toBe(false)
    })

    it('migrates a pre-tag untagged legacy TrackManager block (no MANAGED_TRACK_MANAGER_TAG at all)', () => {
        // Mirrors tests/e2e/fixtures.ts's MOCK_AUTOMATION_STACKED — a bare
        // AUTOSTART block with no managed-tag wrapper at all, predating the
        // tag system itself.
        const legacyContent = [
            '// myAutomation.h - Generated by DCC-Rail-Commander',
            '',
            'AUTOSTART',
            'SET_TRACK(A,MAIN)',
            'SET_TRACK(B,PROG)',
            'SET_TRACK(C,MAIN)',
            'SET_TRACK(D,MAIN)',
            'DONE',
            '',
        ].join('\n')

        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myAutomation.h', content: legacyContent },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        const startupFile = state.installerState.configFiles.find(f => f.name === 'myStartup.h')
        expect(startupFile).toBeDefined()
        expect(startupFile!.content).toContain('SET_TRACK(C,MAIN)')
        expect(startupFile!.content).toContain('SET_TRACK(D,MAIN)')
        expect((state as any).generatedTrackManagerContent).toContain('SET_TRACK(C,MAIN)')
        expect((state as any).hasChanges).toBe(true)
    })

    it('does not re-migrate or duplicate content when myStartup.h already exists', () => {
        const startupContent = trackManagerBlock(TRACK_MANAGER_BODY)
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            // A legacy-shaped myAutomation.h that (hypothetically) still has the
            // tag text lying around must NOT trigger a second migration once
            // myStartup.h is already present.
            { name: 'myAutomation.h', content: trackManagerBlock(TRACK_MANAGER_BODY) },
            { name: 'myStartup.h', content: startupContent },
        ])

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect(state.installerState.configFiles.filter(f => f.name === 'myStartup.h')).toHaveLength(1)
        expect((state as any).hasChanges).toBe(false)
    })

    it('syncTrackManager() targets myStartup.h, not myAutomation.h', () => {
        const state = {
            signals: [],
            installerState: {
                configFiles: [
                    { name: 'myAutomation.h', content: 'preexisting' },
                ],
            },
            generatedTrackManagerContent: '',
            generatedTurnoutDefaultsContent: '',
            _baseline: new Map([['myAutomation.h', 'preexisting']]),
            _ensureStartupFile: (ConfigEditorState.prototype as unknown as Record<string, unknown>)._ensureStartupFile,
            reconcileChanges: ConfigEditorState.prototype.reconcileChanges,
            _snapshotFiles: (ConfigEditorState.prototype as any)._snapshotFiles,
        }
        Object.defineProperty(state, 'generatedSignalDefaultsContent', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'generatedSignalDefaultsContent')!)
        Object.defineProperty(state, 'startupPreview', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'startupPreview')!)

        ConfigEditorState.prototype.syncTrackManager.call(state as any, TRACK_MANAGER_BODY)

        expect((state as any).hasChanges).toBe(true)
        expect((state as any).generatedTrackManagerContent).toBe(TRACK_MANAGER_BODY)
        const startupFile = state.installerState.configFiles.find(f => f.name === 'myStartup.h')
        expect(startupFile).toBeDefined()
        expect(startupFile!.content).toContain(TRACK_MANAGER_BODY)
        // myAutomation.h must be untouched by this call.
        expect(state.installerState.configFiles.find(f => f.name === 'myAutomation.h')!.content).toBe('preexisting')
    })

    it('regression: _syncToInstallerState() does not clobber a fresh generatedTurnoutDefaultsContent with stale on-disk content', () => {
        // Unlike generatedTrackManagerContent/generatedHalDevicesContent (which
        // have their own write paths — syncTrackManager()/syncHalDevices() —
        // that bypass _syncToInstallerState() entirely), generatedTurnoutDefaultsContent
        // is set by _syncGeneratedTurnoutDefaultsContent() immediately before
        // every turnout mutator calls _syncToInstallerState() itself. Re-deriving
        // it from the *stale* on-disk myStartup.h inside _syncToInstallerState()
        // (as generatedTrackManagerContent legitimately is) would silently undo
        // the very change the mutator was trying to persist — e.g. flipping a
        // turnout's defaultState from THROWN back to CLOSED would never actually
        // clear the THROW() line, since the stale re-derivation would keep
        // resurrecting it from the myStartup.h content written just before.
        const state = {
            signals: [],
            installerState: { configFiles: [] as Array<{ name: string; content: string }> },
            roster: [],
            turnouts: [],
            customFileNames: [] as string[],
            generatedHalDevicesContent: '',
            generatedTrackManagerContent: '',
            generatedTurnoutDefaultsContent: '',
            _ensureAutomationFile: (ConfigEditorState.prototype as unknown as Record<string, unknown>)._ensureAutomationFile,
            _ensureStartupFile: (ConfigEditorState.prototype as unknown as Record<string, unknown>)._ensureStartupFile,
            reconcileChanges: ConfigEditorState.prototype.reconcileChanges,
            _snapshotFiles: (ConfigEditorState.prototype as any)._snapshotFiles,
        }
        Object.defineProperty(state, 'generatedSignalDefaultsContent', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'generatedSignalDefaultsContent')!)
        Object.defineProperty(state, 'startupPreview', Object.getOwnPropertyDescriptor(ConfigEditorState.prototype, 'startupPreview')!)

        // 1) Turnout set to THROWN: _syncGeneratedTurnoutDefaultsContent() sets the
        //    fresh value, then the mutator calls _syncToInstallerState().
        state.generatedTurnoutDefaultsContent = TURNOUT_DEFAULTS_BODY
        ;(ConfigEditorState.prototype as unknown as Record<string, unknown>)._syncToInstallerState.call(state)

        expect(state.installerState.configFiles.find(f => f.name === 'myStartup.h')!.content).toContain('THROW(5)')

        // 2) Turnout set back to CLOSED: _syncGeneratedTurnoutDefaultsContent()
        //    now sets '', then _syncToInstallerState() runs again.
        state.generatedTurnoutDefaultsContent = ''
        ;(ConfigEditorState.prototype as unknown as Record<string, unknown>)._syncToInstallerState.call(state)

        expect(state.generatedTurnoutDefaultsContent).toBe('')
        expect(state.installerState.configFiles.find(f => f.name === 'myStartup.h')!.content).not.toContain('THROW(5)')
    })

    it('_syncGeneratedTurnoutDefaultsContent emits THROW(aliasName) instead of THROW(id) when a Turnout alias exists', () => {
        const state = {
            turnouts: [
                { type: 'SERVO', id: 5, pin: 25, activeAngle: 410, inactiveAngle: 205, profile: 'Slow', description: 'Aliased', comment: '', defaultState: 'THROWN' },
                { type: 'SERVO', id: 6, pin: 26, activeAngle: 410, inactiveAngle: 205, profile: 'Slow', description: 'Unaliased', comment: '', defaultState: 'THROWN' },
            ],
            aliases: [{ name: 'MyTurnout', value: '5', aliasType: 'Turnout' }],
            generatedTurnoutDefaultsContent: '',
            getPrimaryAliasNameForId: ConfigEditorState.prototype.getPrimaryAliasNameForId,
        }

        ;(ConfigEditorState.prototype as unknown as Record<string, unknown>)._syncGeneratedTurnoutDefaultsContent.call(state)

        expect(state.generatedTurnoutDefaultsContent).toBe('AUTOSTART\n  THROW(MyTurnout)\n  THROW(6)\nDONE')
    })

    it('resolves an alias-name THROW() in myStartup.h back to the turnout it targets on load', () => {
        // loadFromInstallerState() resets this.aliases to [] before parsing files (so a
        // reopened session never retains a stale list), so myAliases.h must be a real file
        // in this test's config files for the alias to survive to the THROW()-resolution step —
        // see parseDefaultThrownTurnoutIdsFromAutomation's own dedicated tests in
        // load-from-folder.test.ts for the resolution logic in isolation.
        const startupContent = turnoutDefaultsBlock('AUTOSTART\n  THROW(MyTurnout)\nDONE')
        const state = makeState([
            { name: 'config.h', content: '// empty\n' },
            { name: 'myTurnouts.h', content: 'SERVO_TURNOUT(5, 25, 410, 205, Slow, "Aliased")\nSERVO_TURNOUT(6, 26, 410, 205, Slow, "Unaliased")' },
            { name: 'myAliases.h', content: 'ALIAS(MyTurnout, 5) // type: Turnout' },
            { name: 'myStartup.h', content: startupContent },
        ])
        ;(state as any).normalizeAliasesLenient = (ConfigEditorState.prototype as unknown as Record<string, unknown>)['normalizeAliasesLenient']
        ;(state as any).normalizeAliasEntry = (ConfigEditorState.prototype as unknown as Record<string, unknown>)['normalizeAliasEntry']
        ;(state as any).validateAliasTargetId = ConfigEditorState.prototype.validateAliasTargetId
        ;(state as any).getObjectIdReferences = ConfigEditorState.prototype.getObjectIdReferences
        ;(state as any).sensors = []
        ;(state as any).routes = []
        ;(state as any).sequences = []
        ;(state as any).automations = []

        ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

        expect((state as any).turnouts).toEqual([
            expect.objectContaining({ id: 5, defaultState: 'THROWN' }),
            expect.objectContaining({ id: 6, defaultState: 'CLOSED' }),
        ])
    })

    describe('NeoPixel signal initial aspect (signal-defaults AUTOSTART block)', () => {
        const NEO = 'NEOPIXEL_SIGNAL(1000, 0xFF0000, 0xFF6400, 0x00FF00)\nNEOPIXEL_SIGNAL(1001, 0xFF0000, 0xFF6400, 0x00FF00)\nSIGNAL(22, 23, 24)'
        const colours = { redColour: 0xff0000, amberColour: 0xff6400, greenColour: 0x00ff00 }

        it('generates one AUTOSTART block forcing each NeoPixel signal that has an initial aspect', () => {
            const state = makeState([])
            ;(state as any).signals = [
                { type: 'NEOPIXEL', id: 1000, ...colours, initialState: 'RED' },
                { type: 'NEOPIXEL', id: 1001, ...colours },
                { type: 'NEOPIXEL', id: 1002, ...colours, initialState: 'GREEN' },
                { type: 'NEOPIXEL', id: 1003, ...colours, initialState: 'CUSTOM', customColour: 0xffc800 },
                { type: 'PIN', red: 22, amber: 23, green: 24 },
            ]
            const preview = (state as any).startupPreview as string
            expect(preview.split(MANAGED_SIGNAL_DEFAULTS_TAG)).toHaveLength(3) // open + close tag
            expect(preview).toContain('AUTOSTART\n  RED(1000)\n  GREEN(1002)\n  NEOPIXEL(1003, 255, 200, 0)\nDONE')
            expect(preview).not.toContain('(1001)')
        })

        it('emits no block when no signal has an initial aspect', () => {
            const state = makeState([])
            ;(state as any).signals = [{ type: 'NEOPIXEL', id: 1000, ...colours }]
            expect((state as any).generatedSignalDefaultsContent).toBe('')
            expect((state as any).startupPreview).not.toContain(MANAGED_SIGNAL_DEFAULTS_TAG)
        })

        it("restores each NeoPixel signal's initial aspect from myStartup.h on load", () => {
            const startup = [MANAGED_SIGNAL_DEFAULTS_TAG, '// This signal-defaults block is managed by DCC-Rail-Commander.',
                'AUTOSTART', '  AMBER(1001)', '  NEOPIXEL(1000, 255, 200, 0)', '  RED(22)', 'DONE', MANAGED_SIGNAL_DEFAULTS_TAG].join('\n')
            const state = makeState([
                { name: 'config.h', content: '// empty\n' },
                { name: 'mySignals.h', content: NEO },
                { name: 'myStartup.h', content: startup },
            ])

            ConfigEditorState.prototype.loadFromInstallerState.call(state as any)

            const signals = (state as any).signals
            expect(signals.find((s: any) => s.id === 1001).initialState).toBe('AMBER')
            expect(signals.find((s: any) => s.id === 1000)).toMatchObject({ initialState: 'CUSTOM', customColour: 0xffc800 })
            // Only NeoPixel signals carry an initial aspect — a pin signal's RED(22) is ignored.
            expect(signals.find((s: any) => s.type === 'PIN').initialState).toBeUndefined()
        })

        it('a raw mySignals.h re-parse keeps initial aspects (the file has no field for them)', () => {
            const state = makeState([])
            ;(state as any).signals = [
                { type: 'NEOPIXEL', id: 1000, ...colours, initialState: 'GREEN' },
                { type: 'NEOPIXEL', id: 1001, ...colours, initialState: 'CUSTOM', customColour: 0x0000ff },
            ]
            ;(state as any)._syncToInstallerState = vi.fn()
            ConfigEditorState.prototype.setSignalsFromRaw.call(state as any, NEO)
            const byId = (id: number) => (state as any).signals.find((s: any) => s.type === 'NEOPIXEL' && s.id === id)
            expect(byId(1000).initialState).toBe('GREEN')
            expect(byId(1000).customColour).toBeUndefined()
            expect(byId(1001)).toMatchObject({ initialState: 'CUSTOM', customColour: 0x0000ff })
        })

        it('names an aliased signal by its alias, and reads the alias back on load', () => {
            const state = makeState([])
            ;(state as any).aliases = [{ name: 'HOME_SIG', value: '1000', aliasType: 'Signal' }]
            ;(state as any).signals = [{ type: 'NEOPIXEL', id: 1000, ...colours, initialState: 'AMBER' }]
            expect((state as any).generatedSignalDefaultsContent).toBe('AUTOSTART\n  AMBER(HOME_SIG)\nDONE')

            const startup = [MANAGED_SIGNAL_DEFAULTS_TAG, 'AUTOSTART', '  GREEN(HOME_SIG)', 'DONE', MANAGED_SIGNAL_DEFAULTS_TAG].join('\n')
            const loaded = makeState([
                { name: 'config.h', content: '// empty\n' },
                { name: 'myAliases.h', content: 'ALIAS(HOME_SIG, 1000) // type: Signal\n' },
                { name: 'mySignals.h', content: NEO },
                { name: 'myStartup.h', content: startup },
            ])
            // Loading myAliases.h needs the alias-normalising helpers too — borrow the real prototype for them.
            Object.setPrototypeOf(loaded, ConfigEditorState.prototype)
            ConfigEditorState.prototype.loadFromInstallerState.call(loaded as any)
            expect((loaded as any).aliases).toEqual([expect.objectContaining({ name: 'HOME_SIG', aliasType: 'Signal' })])
            expect((loaded as any).signals.find((s: any) => s.id === 1000).initialState).toBe('GREEN')
        })
    })
})
