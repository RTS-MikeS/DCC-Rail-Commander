import { resolve } from 'aurelia'
import { IDialogService } from '@aurelia/dialog'
import { confirmAction, withAliasNote } from '../../utils/confirm-action'
import { ConfigEditorState } from '../../models/config-editor-state'
import { NEOPIXEL_SIGNAL_DEFAULT_COLOURS, signalId, type SignalEntry, type SignalInitialState } from '../../utils/myAutomationParser'
import { colourToCss, presetName } from '../../config/neopixel-colours'
import { computeVpinForChannel, getAvailableChannelOptions, getBoardSources } from '../../utils/vpin-picker-logic'
import { allFolderPaths } from '../../utils/folder-tree'
import { EditorDefaultViewService } from '../../services/editor-default-view.service'
import { ToastService } from '../../services/toast.service'

type SignalKind = SignalEntry['type']
type NeoColourKey = 'redColour' | 'amberColour' | 'greenColour'
/** First custom colour offered when a NeoPixel signal's Initial is switched to Custom. */
const DEFAULT_CUSTOM_COLOUR = 0xffffff

export class SignalsEditorCustomElement {
    readonly state = resolve(ConfigEditorState)
    private readonly dialogService = resolve(IDialogService)
    private readonly editorDefaultView = resolve(EditorDefaultViewService)
    private readonly toastService = resolve(ToastService)
    activeTab: 'visual' | 'raw' = 'visual'
    /** Set once the user explicitly clicks Visual/Raw for this file. Until then, attached() re-applies the current default-editor-view preference on every visit — see attached() below. */
    private _userChoseTab = false
    rawEditor: any = null

    /**
     * A signal's alias names its signalId() — a pin signal's red pin, else its own id — and the
     * pin/pixel pickers mutate that live (two-way) before updateSignal() runs. Like the sensors
     * editor, the row's `focusin` snapshots the entry first, so a commit can carry the alias to
     * the new id, or (strict aliases) revert an edit on a signal that has no alias yet. Both maps
     * are re-armed after every commit: a picker can commit several times without a new focusin.
     */
    private readonly _rowBeforeEdit = new Map<number, SignalEntry>()

    captureRowBeforeEdit(idx: number): void {
        if (this._rowBeforeEdit.has(idx)) return
        const s = this.state.signals[idx]
        if (s) this._rowBeforeEdit.set(idx, { ...s })
    }

    attached(): void {
        // Aurelia's if.bind caches and reuses this same component instance across
        // hide/show cycles — re-apply the current default-editor-view preference on
        // every visit (not just the first) so a setting change made while this
        // file's editor already existed still takes effect, as long as the user
        // hasn't manually picked a tab for it this session (_userChoseTab).
        this._applyDefaultViewIfUnset()
        this._ensureSelection()
        this._rowBeforeEdit.clear()  // signals may have changed elsewhere while this editor was hidden
    }

    setTab(t: 'visual' | 'raw') {
        this._userChoseTab = true
        this._applyTab(t)
    }

    /** Applies the current default-editor-view preference, unless the user has already picked a tab for this file this session. Called from attached() on every visit — see there for why. */
    private _applyDefaultViewIfUnset(): void {
        if (!this._userChoseTab) this._applyTab(this.editorDefaultView.value)
    }

    /** setTab()'s actual work, factored out so attached() can (re)apply the default-editor-view preference without marking it as a user choice. */
    private _applyTab(t: 'visual' | 'raw') {
        if (t === 'raw') this.rawSnapshot = this.state.signalsRaw
        this.activeTab = t
        if (t === 'visual') this._ensureSelection()
        if (t === 'raw') setTimeout(() => { try { this.rawEditor?.editor?.layout?.() } catch { } }, 50)
    }

    rawSnapshot = ''

    // ── Folders (logical grouping only — see folder-tree.ts) ─────────────────
    /** Folder selected in the tree ('' = none); new signals are created inside it. */
    selectedFolder = ''
    /** Index into state.signals of the signal being edited, or -1. The right pane shows only this one. */
    selectedIndex = -1

    get selectedIndices(): number[] {
        return this.selectedIndex >= 0 && this.selectedIndex < this.state.signals.length ? [this.selectedIndex] : []
    }

    get folderPaths(): string[] {
        return allFolderPaths(this.state.signals, this.state.signalFolders)
    }

    itemLabel = (item: SignalEntry, index: number): string => item.description || `Signal ${index + 1}`
    itemWarn = (item: SignalEntry): boolean => this.state.signalIdsNeedingAlias.has(signalId(item))

    addFolder = (path: string): boolean => this.state.addFolderTo('signals', path)
    renameFolder = (from: string, to: string): boolean => this.state.renameFolderIn('signals', from, to)
    removeFolder = (path: string): void => this.state.deleteFolderFrom('signals', path)
    moveToFolder = (idx: number, folder: string): void => this.state.moveToFolder('signals', idx, folder)

    /** Keeps the right pane useful: pick the first top-level signal when nothing valid is selected. */
    private _ensureSelection(): void {
        if (this.selectedFolder) return
        if (this.selectedIndex < 0 || this.selectedIndex >= this.state.signals.length) {
            // Only a top-level entry: opening one inside a folder would expand that folder in the tree.
            this.selectedIndex = this.state.signals.findIndex(x => !x.folder)
        }
    }

    onRawChange = (text: string) => {
        this.rawSnapshot = text
        this.state.setSignalsFromRaw(text)
        this._rowBeforeEdit.clear()  // the rows were just re-parsed; old baselines no longer apply
    }

    readonly signalKinds: { value: SignalKind; label: string }[] = [
        { value: 'PIN', label: 'Pins (red/amber/green)' },
        { value: 'DCC', label: 'DCC accessory' },
        { value: 'NEOPIXEL', label: 'NeoPixel (one pixel, 3 colours)' },
    ]

    /** The three aspects of a NeoPixel signal, in display order — read-only swatches (the aspect colours are fixed). */
    readonly neoAspects: { key: NeoColourKey; label: string }[] = [
        { key: 'redColour', label: 'Red' },
        { key: 'amberColour', label: 'Amber' },
        { key: 'greenColour', label: 'Green' },
    ]

    /**
     * Sets (or, for '', clears) a NeoPixel signal's power-up state — written to myStartup.h's
     * AUTOSTART block. 'CUSTOM' keeps the signal's custom colour (White the first time); any other
     * choice drops it, since a custom colour has nowhere to live on disk except that startup line.
     */
    setInitialState(idx: number, value: string, select?: HTMLSelectElement): void {
        const s = this.state.signals[idx]
        if (s?.type !== 'NEOPIXEL') return
        const { initialState: _state, customColour, ...rest } = s
        const next: SignalEntry = !value
            ? rest
            : value === 'CUSTOM'
                ? { ...rest, initialState: 'CUSTOM', customColour: customColour ?? DEFAULT_CUSTOM_COLOUR }
                : { ...rest, initialState: value as SignalInitialState }
        // A blocked edit leaves the model unchanged, so the one-way binding never re-pushes —
        // put the <select> back to what the signal really has.
        if (!this.updateSignal(idx, next) && select) {
            const current = this.state.signals[idx]
            select.value = current?.type === 'NEOPIXEL' ? current.initialState ?? '' : ''
        }
    }

    colourCss(c: number): string {
        return colourToCss(c)
    }

    /** Preset name (e.g. "Amber") or #rrggbb — for the aspect chips' tooltips. */
    colourLabel(c: number): string {
        return presetName(c) ?? colourToCss(c)
    }

    /** Passed to <neopixel-colour-picker on-change.bind>: sets the signal's custom (startup) colour. */
    makeCustomColourHandler(idx: number): (colour: number) => void {
        return (colour: number) => {
            const s = this.state.signals[idx]
            if (s?.type !== 'NEOPIXEL') return
            this.updateSignal(idx, { ...s, customColour: colour })
        }
    }

    /** First pixel on a NeoPixel driver not already used by a turnout/sensor/signal, or 0 when there's no driver (or no free pixel). */
    private _firstFreeNeoPixel(): number {
        const boards = getBoardSources(this.state.halDevices, 'light')
        const used = new Set<number>()
        for (const a of this.state.vpinAllocations) {
            if (a.kind !== 'consumer') continue
            for (let p = a.start; p < a.start + a.count; p++) used.add(p)
        }
        for (const b of boards) {
            const [ch] = getAvailableChannelOptions(b.instanceId, boards, used)
            if (ch !== undefined) return computeVpinForChannel(b.instanceId, ch, boards) ?? 0
        }
        return 0
    }

    addSignal() {
        const folder = this.selectedIndex >= 0 ? this.state.signals[this.selectedIndex]?.folder ?? '' : this.selectedFolder
        this.state.signals = [...this.state.signals, { type: 'PIN', red: 0, amber: 0, green: 0, description: '', ...(folder ? { folder } : {}) }]
        this.selectedFolder = ''
        this.selectedIndex = this.state.signals.length - 1
        this.state.syncAll()
    }

    async removeSignal(idx: number) {
        const entry = this.state.signals[idx]
        if (!entry) return
        if (!(await confirmAction(this.dialogService, `Delete "${entry.description ? entry.description : `Signal ${idx + 1}`}"?`, withAliasNote('Are you sure you want to remove this signal?', this.state.aliasRemovalNote(signalId(entry), 'Signal'))))) return
        this.state.removeAliasesOwnedBy(signalId(entry), 'Signal')
        this.state.signals = this.state.signals.filter((_, i) => i !== idx)
        // Baselines outlive a commit (see _rowBeforeEdit), so shift them down past the removed row.
        const baselines = [...this._rowBeforeEdit.entries()]
        this._rowBeforeEdit.clear()
        for (const [i, v] of baselines) if (i !== idx) this._rowBeforeEdit.set(i > idx ? i - 1 : i, v)
        this.selectedIndex = -1
        this.state.syncAll()
    }

    /**
     * Commits a signal edit. `previous` is the entry before this edit — by default the row's
     * focusin snapshot, since two-way pickers have usually already changed `state.signals[idx]`.
     */
    updateSignal(
        idx: number,
        s: SignalEntry,
        previous: SignalEntry | undefined = this._rowBeforeEdit.get(idx),
        { requireAlias = true }: { requireAlias?: boolean } = {},
    ): boolean {
        const entry = { ...s }
        const previousId = previous ? signalId(previous) : signalId(entry)
        if (requireAlias && this.state.strictAliases && !this.state.getPrimaryAliasNameForId(previousId, 'Signal')) {
            // Revert whatever the bindings already changed live, then explain why.
            if (previous) this.state.signals = this.state.signals.map((v, i) => i === idx ? { ...previous } : v)
            this.toastService.show({ title: 'Alias Required', content: 'This signal requires an alias when Strict aliases is enabled.', cssClass: 'e-toast-warning' })
            return false
        }
        this.state.signals = this.state.signals.map((v, i) => i === idx ? entry : v)
        const nextId = signalId(entry)
        // Carry the alias to the new id — unless another signal still uses the old one (e.g. a
        // freshly added signal starting on a pin another signal already has), whose alias it is.
        const previousIdStillInUse = this.state.signals.some((v, i) => i !== idx && signalId(v) === previousId)
        if (previousId !== nextId && !previousIdStillInUse) {
            const aliasName = this.state.getPrimaryAliasNameForId(previousId, 'Signal')
            if (aliasName) this.state.syncAliasForId(previousId, nextId, aliasName, 'Signal', aliasName)
        }
        this._rowBeforeEdit.set(idx, { ...entry })
        this.state.syncAll()
        return true
    }

    /** Passed to <alias-picker on-change.bind>. */
    makeAliasChangeHandler(idx: number): (name: string) => void {
        return (name: string) => {
            const s = this.state.signals[idx]
            if (!s) return
            const id = signalId(s)
            const result = this.state.syncAliasForId(id, id, name, 'Signal', this.state.getPrimaryAliasNameForId(id, 'Signal'))
            if (!result.ok) {
                this.toastService.show({ title: 'Alias Error', content: result.reason, cssClass: 'e-toast-warning' })
            }
        }
    }

    /**
     * Switches a row's kind, converting to that kind's shape with fresh defaults for any
     * newly-required fields, preserving only `description` (the kinds share no other field).
     */
    // The Kind <select> binds one-way and passes its new value here — a two-way binding would write
    // `type` onto the current object first, and the early-return below would then skip the conversion.
    changeSignalType(idx: number, type: SignalKind): void {
        const current = this.state.signals[idx]
        if (!current || current.type === type) return
        const description = current.description
        const folder = current.folder
        const placement = folder ? { folder } : {}
        const next: SignalEntry = type === 'DCC'
            ? { type: 'DCC', id: 0, addr: 0, subAddr: 0, description, ...placement }
            : type === 'NEOPIXEL'
                ? { type: 'NEOPIXEL', id: this._firstFreeNeoPixel(), ...NEOPIXEL_SIGNAL_DEFAULT_COLOURS, initialState: 'RED', description, ...placement }
                : { type: 'PIN', red: 0, amber: 0, green: 0, description, ...placement }
        // The kind <select> never mutates the entry, so `current` is the true pre-edit state.
        // Choosing the kind is part of setting a new signal up, so it doesn't need an alias first
        // (strict aliases would otherwise make a brand-new signal impossible to turn into a
        // NeoPixel/DCC signal); an existing alias still moves to the new id.
        this.updateSignal(idx, next, current, { requireAlias: false })
    }

    /** Passed to <vpin-picker on-commit.bind>, which needs a zero-arg callback rather than an event to trigger. */
    makeSignalCommitHandler(idx: number): () => void {
        return () => this.updateSignal(idx, this.state.signals[idx])
    }
}
