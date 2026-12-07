import { bindable, BindingMode } from 'aurelia'
import type { ColorPicker } from '@syncfusion/ej2-inputs'
import { colourToCss, cssToColour } from '../config/neopixel-colours'
import { createNeopixelColourPicker } from './neopixel-colour-picker-factory'

/**
 * neopixel-colour-picker — Syncfusion ColorPicker (split-button popup) for a single 24-bit
 * NeoPixel colour. The widget is created in attached() and destroyed in detaching(), so a parent
 * `if.bind` recreating this element is safe.
 */
export class NeopixelColourPickerCustomElement {
    @bindable({ mode: BindingMode.twoWay }) value = 0
    /** Called after the user picks a colour (value already updated). */
    @bindable onChange: ((colour: number) => void) | null = null

    inputEl!: HTMLInputElement
    private picker: ColorPicker | null = null
    private suppress = false

    attached(): void {
        this.picker = createNeopixelColourPicker(this.inputEl, this.value, {
            onChange: (colour) => {
                if (this.suppress || colour === this.value) return
                this.value = colour
                this.onChange?.(colour)
            },
        })
    }

    valueChanged(): void {
        if (!this.picker) return
        if (cssToColour(this.picker.value ?? '') === (this.value & 0xffffff)) return
        this.suppress = true
        this.picker.value = colourToCss(this.value)
        this.picker.dataBind()
        this.suppress = false
    }

    detaching(): void {
        this.picker?.destroy()
        this.picker = null
    }
}
