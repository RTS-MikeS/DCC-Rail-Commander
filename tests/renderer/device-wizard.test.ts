import { describe, it, expect, vi } from 'vitest'
import { DeviceWizard } from '../../src/renderer/src/components/device-wizard'

// ── Factory ───────────────────────────────────────────────────────────────────
// Built like tests/renderer/device-picker-dialog.test.ts: a bare prototype
// instance with fields assigned manually, avoiding a full Aurelia DI bootstrap.

function makeWizard(opts: { repoExists: boolean; checkoutSuccess?: boolean; tags?: string[]; product?: string }) {
    const wizard = Object.create(DeviceWizard.prototype) as DeviceWizard

    const git = {
        checkout: vi.fn().mockResolvedValue({ success: opts.checkoutSuccess ?? true }),
        pull: vi.fn().mockResolvedValue({ success: true }),
        clone: vi.fn().mockResolvedValue({ success: true }),
        listTags: vi.fn().mockResolvedValue(opts.tags ?? ['v5.6.4-Prod', 'v5.6.7-Prod']),
    }
    const files = {
        getInstallDir: vi.fn().mockResolvedValue('/home/user/ex-commander/repos'),
        exists: vi.fn().mockResolvedValue(opts.repoExists),
    }

    Object.assign(wizard, {
        git,
        files,
        selectedProduct: opts.product ?? 'ex_commandstation',
        versions: [],
        selectedVersion: null,
        versionBusy: false,
        versionStatus: '',
        versionError: null,
    })

    return { wizard, git, files }
}

describe('DeviceWizard.loadVersions', () => {
    it('checks out the default branch before pulling an existing repo', async () => {
        // Regression: a prior device setup checks out a version tag (device-wizard.ts
        // confirm step), leaving the repo in detached HEAD. Pulling straight away then
        // fails with git's "You are not currently on a branch" error. Returning to the
        // default branch first keeps `pull` working on repeat setups.
        const { wizard, git } = makeWizard({ repoExists: true })

        await wizard.loadVersions()

        expect(git.checkout).toHaveBeenCalledWith(expect.stringContaining('CommandStation-EX'), 'master')
        expect(git.pull).toHaveBeenCalled()
        expect(git.clone).not.toHaveBeenCalled()
        expect(wizard.versionError).toBeNull()
        expect(wizard.versions).toHaveLength(2)
    })

    it('surfaces an error if returning to the default branch fails', async () => {
        const { wizard, git } = makeWizard({ repoExists: true, checkoutSuccess: false })

        await wizard.loadVersions()

        expect(git.pull).not.toHaveBeenCalled()
        expect(wizard.versionError).toBeTruthy()
    })

    it('clones instead of pulling when the repo does not exist yet', async () => {
        const { wizard, git } = makeWizard({ repoExists: false })

        await wizard.loadVersions()

        expect(git.clone).toHaveBeenCalled()
        expect(git.checkout).not.toHaveBeenCalled()
        expect(git.pull).not.toHaveBeenCalled()
        expect(wizard.versionError).toBeNull()
    })

    it('offers only EX-CommandStation 5.6.x releases', async () => {
        const { wizard } = makeWizard({ repoExists: false, tags: ['v5.9.33-devel', 'v5.7.0-Prod', 'v5.6.7-Prod', 'v5.6.0-Devel', 'v5.4.0-Prod'] })

        await wizard.loadVersions()

        expect(wizard.versions).toEqual(['v5.6.7-Prod'])
    })

    it('still offers Devel tags for products that only publish those', async () => {
        const { wizard } = makeWizard({ repoExists: false, tags: ['v0.0.23-Devel'], product: 'ex_ioexpander' })

        await wizard.loadVersions()

        expect(wizard.versions).toEqual(['v0.0.23-Devel'])
    })
})
