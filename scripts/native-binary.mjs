/** Checks on the native addons that go into the Windows ARM64 installer. */

import { readFile } from 'node:fs/promises'

/** PE `Machine` values (IMAGE_FILE_MACHINE_*) for the Windows architectures this app is built for. */
const PE_MACHINES = { 0x8664: 'x64', 0xaa64: 'arm64' }

/** The CPU a Windows .exe/.dll/.node was compiled for, or null if it isn't an x64/arm64 PE file. */
export function peArch(buffer) {
    if (buffer.length < 0x40 || buffer.toString('latin1', 0, 2) !== 'MZ') return null
    const header = buffer.readUInt32LE(0x3c)
    if (buffer.length < header + 6 || buffer.toString('latin1', header, header + 4) !== 'PE\0\0') return null
    return PE_MACHINES[buffer.readUInt16LE(header + 4)] ?? null
}

/** Throws unless the file exists and was compiled for ARM64. */
export async function assertArm64Binary(path) {
    const arch = peArch(await readFile(path))
    if (arch !== 'arm64') throw new Error(`${path} is ${arch ?? 'not a Windows'} binary, expected arm64`)
}
