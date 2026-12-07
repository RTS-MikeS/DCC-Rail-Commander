import { resolve } from 'aurelia'
import { IDialogController, IDialogCustomElementViewModel } from '@aurelia/dialog'

export interface AddEventHandlerGroup {
    category: string
    defs: { id: string; label: string }[]
}

export interface AddEventHandlerModel {
    groups: AddEventHandlerGroup[]
    /** Pre-selected handler id (the last one added), else the first available. */
    selected?: string
}

export interface AddEventHandlerResult {
    id: string
}

/** Picks which event handler (ONTHROW, ONSENSOR, …) the event-handlers tree's "+" adds. */
export class AddEventHandlerDialog implements IDialogCustomElementViewModel {
    readonly $dialog = resolve(IDialogController)

    groups: AddEventHandlerGroup[] = []
    selected = ''

    activate(model: AddEventHandlerModel): void {
        this.groups = model.groups
        const ids = model.groups.flatMap(g => g.defs.map(d => d.id))
        this.selected = model.selected && ids.includes(model.selected) ? model.selected : ids[0] ?? ''
    }

    ok(): void {
        if (!this.selected) return
        const result: AddEventHandlerResult = { id: this.selected }
        void this.$dialog.ok(result)
    }

    onKeydown(event: KeyboardEvent): boolean {
        if (event.key === 'Enter') { this.ok(); return false }
        return true
    }

    cancel(): void {
        void this.$dialog.cancel()
    }
}
