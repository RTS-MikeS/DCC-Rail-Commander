import { describe, it, expect } from 'vitest'
import { defaultRosterAlias } from '../../src/renderer/src/utils/default-roster-alias'

describe('defaultRosterAlias', () => {
    it('joins name and address with an underscore', () => {
        expect(defaultRosterAlias('Thomas', 3)).toBe('Thomas_3')
    })
    it('replaces spaces and punctuation, collapsing repeats', () => {
        expect(defaultRosterAlias('GP38-2  #5', 12)).toBe('GP38_2_5_12')
    })
    it('never starts with a digit', () => {
        expect(defaultRosterAlias('3801', 3801)).toMatch(/^[A-Za-z_]/)
    })
    it('falls back when the name has nothing usable', () => {
        expect(defaultRosterAlias('  ', 7)).toBe('Loco_7')
    })
})
