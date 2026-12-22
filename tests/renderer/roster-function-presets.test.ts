import { describe, it, expect } from 'vitest'
import { buildBasicFunctions } from '../../src/renderer/src/utils/roster-function-presets'

describe('buildBasicFunctions', () => {
    it('returns nothing when neither option is chosen', () => {
        expect(buildBasicFunctions({ lights: false, sound: false })).toEqual([])
    })

    it('lights only gives F0 headlight', () => {
        expect(buildBasicFunctions({ lights: true, sound: false })).toEqual([
            { name: 'Headlight', isMomentary: false, noFunction: false },
        ])
    })

    it('sound + lights gives headlight, bell, momentary horn', () => {
        const fns = buildBasicFunctions({ lights: true, sound: true })
        expect(fns.map(f => f.name)).toEqual(['Headlight', 'Bell', 'Horn'])
        expect(fns.map(f => f.isMomentary)).toEqual([false, false, true])
    })

    it('sound without lights keeps bell/horn on F1/F2 via an empty F0 slot', () => {
        const fns = buildBasicFunctions({ lights: false, sound: true })
        expect(fns[0].noFunction).toBe(true)
        expect(fns.map(f => f.name)).toEqual(['', 'Bell', 'Horn'])
    })
})
