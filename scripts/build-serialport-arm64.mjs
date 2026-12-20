#!/usr/bin/env node
/**
 * Compiles the Windows ARM64 serialport addon from the patched source (patches/) and puts it where
 * the published prebuild was. That prebuild fails every read and write on Windows on ARM with
 * "GetOverlappedResult: Invalid handle" (serialport/bindings-cpp#241). The x64 prebuild works and
 * is left alone.
 *
 * Needs Visual Studio Build Tools with the C++ ARM64 component (RELEASE.md).
 * `pnpm release --arm64` runs this.
 */

import { spawnSync } from 'node:child_process'
import { copyFile, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { assertArm64Binary } from './native-binary.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = join(ROOT, 'node_modules', '@serialport', 'bindings-cpp')
const PREBUILD = join(PACKAGE, 'prebuilds', 'win32-arm64', '@serialport+bindings-cpp.armv8.node')
const BUILD = join(PACKAGE, 'build')

async function main() {
    if (process.platform !== 'win32') throw new Error('This has to run on Windows.')

    const source = await readFile(join(PACKAGE, 'src', 'serialport_win.cpp'), 'utf-8')
    if (!source.includes('serialport/bindings-cpp#241')) {
        throw new Error('The serialport patch is not applied. Run `pnpm install` and check patchedDependencies.')
    }

    try {
        const nodeGyp = join(ROOT, 'node_modules', 'node-gyp', 'bin', 'node-gyp.js')
        const { status } = spawnSync(process.execPath, [nodeGyp, 'rebuild', '--arch=arm64'], {
            cwd: PACKAGE,
            stdio: 'inherit',
        })
        if (status !== 0) {
            throw new Error(
                'node-gyp failed. Check that Visual Studio Build Tools with the C++ ARM64 component is installed (RELEASE.md).',
            )
        }

        const built = join(BUILD, 'Release', 'bindings.node')
        await assertArm64Binary(built)
        // Delete first: the old file may be a hard link into the pnpm store, which must not change.
        await rm(PREBUILD, { force: true })
        await copyFile(built, PREBUILD)
        console.log(`[serialport-arm64] replaced ${PREBUILD}`)
    } finally {
        // node-gyp-build loads build/ in preference to prebuilds/, so leaving an ARM64 binary there
        // would break serial ports in x64 development and packaging.
        await rm(BUILD, { recursive: true, force: true })
    }
}

main().catch((err) => {
    console.error(`[serialport-arm64] ${err.message}`)
    process.exit(1)
})
