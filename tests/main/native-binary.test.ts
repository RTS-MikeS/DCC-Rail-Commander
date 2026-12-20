/**
 * Unit tests for scripts/native-binary.mjs — reading which CPU a packaged native addon was built for.
 */
import { describe, it, expect } from 'vitest'
import { peArch } from '../../scripts/native-binary.mjs'

/** The smallest buffer with a DOS header pointing at a PE header with the given Machine value. */
function pe(machine: number): Buffer {
    const buffer = Buffer.alloc(0x80)
    buffer.write('MZ', 0, 'latin1')
    buffer.writeUInt32LE(0x40, 0x3c)
    buffer.write('PE\0\0', 0x40, 'latin1')
    buffer.writeUInt16LE(machine, 0x44)
    return buffer
}

describe('peArch', () => {
    it('recognises x64 and arm64', () => {
        expect(peArch(pe(0x8664))).toBe('x64')
        expect(peArch(pe(0xaa64))).toBe('arm64')
    })

    it('returns null for anything else', () => {
        expect(peArch(pe(0x014c))).toBeNull()
        expect(peArch(Buffer.from('\x7fELF'.padEnd(0x80, '\0'), 'latin1'))).toBeNull()
        expect(peArch(Buffer.alloc(0))).toBeNull()
    })
})
