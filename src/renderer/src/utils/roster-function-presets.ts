import type { RosterFunction } from './myAutomationParser'

/**
 * Basic function-key layout for a new loco. Only F0 (headlight) is defined by the NMRA
 * (S-9.2.1); F1 bell / F2 horn (momentary — sounds only while the key is held) is the
 * de-facto sound-decoder convention, not a standard.
 *
 * Sound without lights still reserves F0 as an empty slot so the bell/horn land on F1/F2.
 */
export function buildBasicFunctions(opts: { lights: boolean; sound: boolean }): RosterFunction[] {
    if (!opts.lights && !opts.sound) return []
    const fns: RosterFunction[] = [
        opts.lights
            ? { name: 'Headlight', isMomentary: false, noFunction: false }
            : { name: '', isMomentary: false, noFunction: true },
    ]
    if (opts.sound) {
        fns.push({ name: 'Bell', isMomentary: false, noFunction: false })
        fns.push({ name: 'Horn', isMomentary: true, noFunction: false })
    }
    return fns
}
