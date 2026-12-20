import { describe, it, expect } from 'vitest'
import { versionLabel } from '../../src/renderer/src/utils/version-label'

describe('versionLabel', () => {
    it('appends the architecture', () => {
        expect(versionLabel('0.1.0-alpha.14', 'arm64')).toBe('0.1.0-alpha.14 (arm64)')
    })

    it('is just the version when the architecture is unknown', () => {
        expect(versionLabel('0.1.0-alpha.14', undefined)).toBe('0.1.0-alpha.14')
    })
})
