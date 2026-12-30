import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// The real provider, not the `electron-updater` stub: what is under test is our patch to it
// (patches/electron-updater@*.patch), which teaches it that `rc` sits between `beta` and a release.
const require = createRequire(import.meta.url)
const providerPath = require.resolve('electron-updater/out/providers/GitHubProvider')
const { GitHubProvider } = require(providerPath)
// The copy of semver the provider itself loads: it doesn't recognise another copy's version objects,
// and would quietly treat the install as having no channel at all.
const semver = createRequire(providerPath)('semver')

/** The version an install of `current` is offered, given releases listed newest first. */
async function offered(current: string, releases: string[]): Promise<string> {
    const feed = `<?xml version="1.0"?><feed>${releases
        .map((v) => `<entry><link href="https://github.com/o/r/releases/tag/v${v}"/><title>${v}</title><content>notes</content></entry>`)
        .join('')}</feed>`
    const provider = new GitHubProvider(
        { provider: 'github', owner: 'o', repo: 'r' },
        { allowPrerelease: true, channel: null, currentVersion: semver.parse(current), fullChangelog: false },
        { isUseMultipleRangeRequest: false, platform: 'win32', executor: {} },
    )
    provider.httpRequest = async () => feed
    provider.executor = {
        // Only latest.yml is ever published, whatever the release's channel.
        request: async (options: { path: string }) => {
            const tag = /download\/v([^/]+)\/latest\.yml/.exec(options.path)?.[1]
            if (!tag) throw new Error('404')
            return `version: ${tag}\nfiles:\n  - url: setup.exe\n    sha512: x\npath: setup.exe\nsha512: x\n`
        },
    }
    return (await provider.getLatestVersion()).version
}

describe('update channels with release candidates', () => {
    const published = ['1.0.0-rc.1', '1.0.0-beta.2', '1.0.0-beta.1']

    it('reads the install as being on a channel', async () => {
        // An alpha listed first must be passed over, which only happens if `beta` was recognised.
        expect(await offered('1.0.0-beta.2', ['1.0.0-alpha.1', ...published])).toBe('1.0.0-rc.1')
    })

    it('offers a beta install the release candidate', async () => {
        expect(await offered('1.0.0-beta.2', published)).toBe('1.0.0-rc.1')
    })

    it('offers a release candidate the next one, then the release', async () => {
        expect(await offered('1.0.0-rc.1', ['1.0.0-rc.2', ...published])).toBe('1.0.0-rc.2')
        expect(await offered('1.0.0-rc.1', ['1.0.0', ...published])).toBe('1.0.0')
    })

    it('does not move a release candidate back to a beta', async () => {
        expect(await offered('1.0.0-rc.1', ['1.0.0-beta.3', ...published])).toBe('1.0.0-rc.1')
    })

    it('offers a beta install the release', async () => {
        expect(await offered('1.0.0-beta.2', ['1.0.0', ...published])).toBe('1.0.0')
    })
})
