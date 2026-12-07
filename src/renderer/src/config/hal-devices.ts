/**
 * hal-devices.ts — generator/parser for the HAL Devices managed block inside
 * myAutomation.h (see MANAGED_HAL_DEVICES_TAG in config-editor-state.ts), plus
 * the cross-device VPin registry.
 *
 * Round-tripping: DCC-EX's `HAL(chip, vpin, pinCount, address)` macro has no
 * room for DCC-Rail-Commander-only metadata (a stable instance id, a user-editable
 * friendly name, which catalog board produced it — e.g. PCA9555+16 pins could
 * be either RT DCD-16 or RT PCA9555). Each device therefore gets a leading
 * `// HAL(board=..., label="...")` comment immediately above its real `HAL(...)`
 * line; multiplexers produce no `HAL(...)` line at all (DCC-EX auto-detects
 * them from their I2C address), so they get a comment-only
 * `// HAL-MUX(board=..., address=..., label="...")` line instead. Both are
 * plain comments — harmless to the compiler, ignored by DCC-EX, parsed back by
 * this file on load so the block round-trips byte-for-byte.
 */
import type { Turnout, SensorEntry, SignalEntry } from '../utils/myAutomationParser'
import { getHalBoard, HAL_BOARD_CATALOG, type HalBoardDefinition } from './hal-boards'

export interface HalDeviceInstance {
    instanceId: string
    boardId: string
    /** User-editable friendly name, e.g. "Yard block detector". */
    label: string
    address: number
    /** null for multiplexer instances — they consume no vpins. */
    vpinStart: number | null
    parentMuxInstanceId?: string
    /** 0-based sub-bus channel on the parent multiplexer. */
    muxChannel?: number
    /** True when `label` is still the generic catalog board name because nothing gave it a real
     *  one — the untagged bare-`HAL(...)`-line parse (third pass below), the normal case for a
     *  hand-written project being imported. Lets a caller (the existing-project importer) prompt
     *  for a real label instead of leaving indistinguishable devices like "MCP23017 16-Channel
     *  I/O Expander" x5. Never set for a first/second-pass parse — those come from this app's own
     *  `// HAL(-MUX)(...)` comment, which always carries a real, previously-chosen label. */
    isDefaultLabel?: boolean
    /** Per-instance VPin count, only for boards with `pinCountRange` (e.g. NeoPixel pixel count).
     *  Ignored for fixed-size boards — always read through `devicePinCount()`. */
    pinCount?: number
    /** Pixel mode (e.g. NEO_GRB) for boards with `defaultPixelMode`; unset means the board default. */
    pixelMode?: string
}

/** VPins this instance consumes: its own `pinCount` for variable-size boards, else the board's fixed count. */
export function devicePinCount(device: HalDeviceInstance): number {
    const board = getHalBoard(device.boardId)
    if (!board) return 0
    return board.pinCountRange ? (device.pinCount ?? board.pinCount) : board.pinCount
}

/**
 * Deterministic id for a device parsed back out of myAutomation.h — the same text must always
 * parse to the same ids. `ConfigEditorState.halDevices` is a getter that re-parses the raw text
 * fresh on every access (see hal-devices-form.ts's doc comment), so a random id here would change
 * between one access and the next; a consumer that reads it twice in quick succession — e.g.
 * vpin-picker deriving `source` from one read, then rendering its `<option>` list from a second —
 * would then never find a match, and silently fall back to "Direct MCU pin" even when the value
 * is really a board+channel. `index` is the device's position in parse order, which is stable for
 * identical input text.
 */
function parsedInstanceId(boardId: string, address: number, index: number): string {
    return `hal-${boardId}-${formatHex(address)}-${index}`
}

function formatHex(n: number): string {
    return '0x' + n.toString(16).padStart(2, '0')
}

function escapeLabel(label: string): string {
    return label.replace(/"/g, '\\"')
}

function unescapeLabel(label: string): string {
    return label.replace(/\\"/g, '"')
}

/**
 * Generates the comment(+HAL line) for a single device. Returns '' if the
 * device's board can't be found (stale/removed catalog entry).
 */
export function generateHalDeviceLine(device: HalDeviceInstance, devices: HalDeviceInstance[]): string {
    const board = getHalBoard(device.boardId)
    if (!board) return ''

    if (board.isMultiplexer) {
        return `// HAL-MUX(board=${device.boardId}, address=${formatHex(device.address)}, label="${escapeLabel(device.label)}")`
    }

    let addressArg = formatHex(device.address)
    if (device.parentMuxInstanceId) {
        const parent = devices.find(d => d.instanceId === device.parentMuxInstanceId)
        if (parent) {
            const muxIndex = parent.address - 0x70
            addressArg = `{I2CMux_${muxIndex}, SubBus_${device.muxChannel ?? 0}, ${formatHex(device.address)}}`
        }
    }

    const comment = `// HAL(board=${device.boardId}, label="${escapeLabel(device.label)}")`
    const modeArg = board.defaultPixelMode ? `${device.pixelMode ?? board.defaultPixelMode}, ` : ''
    const line = `HAL(${board.chip}, ${device.vpinStart}, ${devicePinCount(device)}, ${modeArg}${addressArg})`
    return `${comment}\n${line}`
}

/** Generates the full body of the managed HAL Devices block. */
export function generateHalDevicesBlock(devices: HalDeviceInstance[]): string {
    return devices
        .map(d => generateHalDeviceLine(d, devices))
        .filter(l => l.length > 0)
        .join('\n')
}

// Exported so callers outside this file (the existing-project importer) can classify a line the
// same way this parser does, without re-deriving the pattern — e.g. to tell a bare HAL(...) line
// this parser resolved from one it left untouched (ambiguous/unrecognized chip+pinCount).
export const HAL_MUX_COMMENT_RE = /^\/\/\s*HAL-MUX\(board=([\w-]+),\s*address=(0x[0-9a-fA-F]+),\s*label="((?:[^"\\]|\\.)*)"\)\s*$/
export const HAL_DEVICE_COMMENT_RE = /^\/\/\s*HAL\(board=([\w-]+),\s*label="((?:[^"\\]|\\.)*)"\)\s*$/
// Groups: 1 chip, 2 vpin, 3 pinCount, 4 pixel mode (optional, NeoPixel only — must start with a
// letter so it can't swallow a hex address), then the optional address: 5 plain address, or
// 6 mux index / 7 sub-bus / 8 address. The optional tail covers DCC-EX's documented short form
// `HAL(NeoPixel, 1000, 20)`; whether a given chip may omit them is decided by `halLineFitsBoard`.
export const HAL_LINE_RE = /^HAL\(\s*(\w+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([A-Za-z_]\w*)\s*)?(?:,\s*(?:(0x[0-9a-fA-F]+)|\{\s*I2CMux_(\d+)\s*,\s*SubBus_(\d+)\s*,\s*(0x[0-9a-fA-F]+)\s*\}))?\s*\)\s*$/

interface ParsedHalLine {
    chip: string
    vpinStart: number
    pinCount: number
    mode?: string
    /** Undefined when the line omitted it (NeoPixel short form). */
    address?: number
    muxIndex?: number
    muxChannel?: number
}

function parseHalLine(line: string): ParsedHalLine | null {
    const hm = HAL_LINE_RE.exec(line)
    if (!hm) return null
    const parsed: ParsedHalLine = {
        chip: hm[1],
        vpinStart: parseInt(hm[2], 10),
        pinCount: parseInt(hm[3], 10),
        mode: hm[4] || undefined,
    }
    if (hm[5]) {
        parsed.address = parseInt(hm[5], 16)
    } else if (hm[8]) {
        parsed.muxIndex = parseInt(hm[6], 10)
        parsed.muxChannel = parseInt(hm[7], 10)
        parsed.address = parseInt(hm[8], 16)
    }
    return parsed
}

/** Whether a parsed HAL(...) line is a valid declaration of `board`: chip, pin count (exact, or
 *  within `pinCountRange`), and argument shape — fixed boards need an address and take no mode;
 *  NeoPixel-style boards may omit both trailing args, but not the mode alone (DCC-EX's argument
 *  order would then read the address as the mode). */
function halLineFitsBoard(p: ParsedHalLine, board: HalBoardDefinition): boolean {
    if (board.isMultiplexer || board.chip !== p.chip) return false
    if (board.pinCountRange) {
        if (p.pinCount < board.pinCountRange[0] || p.pinCount > board.pinCountRange[1]) return false
    } else if (p.pinCount !== board.pinCount) {
        return false
    }
    if (board.defaultPixelMode) return p.address === undefined || p.mode !== undefined
    return p.mode === undefined && p.address !== undefined
}

function uniqueBoardForLine(p: ParsedHalLine): HalBoardDefinition | null {
    const candidates = HAL_BOARD_CATALOG.filter(b => halLineFitsBoard(p, b))
    return candidates.length === 1 ? candidates[0] : null
}

/** True when a bare, untagged `HAL(...)` line resolves to exactly one catalog board — the same
 *  test `parseHalDevicesFromAutomation`'s own bare-line pass uses. An ambiguous or unrecognized
 *  chip is left for the caller to treat as unrecognized/leftover content rather than guessed at. */
export function hasUniqueHalCandidate(line: string): boolean {
    const p = parseHalLine(line)
    return p != null && uniqueBoardForLine(p) != null
}

/** Parses the managed HAL Devices block body back into instances. */
export function parseHalDevicesFromAutomation(content: string): HalDeviceInstance[] {
    const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0)
    const devices: HalDeviceInstance[] = []

    // First pass: multiplexers, so device rows below can resolve parentMuxInstanceId by address.
    for (const line of lines) {
        const m = HAL_MUX_COMMENT_RE.exec(line)
        if (!m) continue
        const address = parseInt(m[2], 16)
        devices.push({
            instanceId: parsedInstanceId(m[1], address, devices.length),
            boardId: m[1],
            label: unescapeLabel(m[3]),
            address,
            vpinStart: null,
        })
    }

    // Second pass: paired "// HAL(board=...)" comment + "HAL(...)" line.
    for (let i = 0; i < lines.length; i++) {
        const m = HAL_DEVICE_COMMENT_RE.exec(lines[i])
        if (!m) continue
        const halLine = lines[i + 1]
        const p = halLine ? parseHalLine(halLine) : null
        if (!p) continue
        const taggedBoard = getHalBoard(m[1])
        const address = p.address ?? taggedBoard?.defaultAddress
        if (address === undefined) continue

        let parentMuxInstanceId: string | undefined
        if (p.muxIndex !== undefined) {
            const muxAddress = 0x70 + p.muxIndex
            const parent = devices.find(d => d.address === muxAddress && getHalBoard(d.boardId)?.isMultiplexer)
            parentMuxInstanceId = parent?.instanceId
        }

        devices.push({
            instanceId: parsedInstanceId(m[1], address, devices.length),
            boardId: m[1],
            label: unescapeLabel(m[2]),
            address,
            vpinStart: p.vpinStart,
            parentMuxInstanceId,
            muxChannel: p.muxChannel,
            ...variableFields(taggedBoard, p),
        })
    }

    // Third pass: bare, untagged HAL(...) lines — no DCC-Rail-Commander comment tag at all (the
    // normal case for a hand-written project, e.g. importing an existing one). Resolved only
    // when (chip, pinCount) matches exactly one catalog board — see hal-boards.ts's own note on
    // chip+pinCount ambiguity (PCA9555 alone maps to two different catalog boards). An
    // unrecognized chip or an ambiguous match is left unparsed here rather than guessed at; it
    // stays as plain text the caller is free to treat as unrecognized/leftover content.
    for (let i = 0; i < lines.length; i++) {
        const p = parseHalLine(lines[i])
        if (!p) continue
        const prevLine = lines[i - 1]
        if (prevLine && HAL_DEVICE_COMMENT_RE.test(prevLine)) continue // already handled above

        const board = uniqueBoardForLine(p)
        if (!board) continue

        const vpinStart = p.vpinStart
        // halLineFitsBoard only lets the address be omitted for boards that have a documented default.
        const address = p.address ?? board.defaultAddress
        const muxChannel = p.muxChannel
        let parentMuxInstanceId: string | undefined

        if (p.muxIndex !== undefined) {
            const muxAddress = 0x70 + p.muxIndex
            // No comment tag means no record of the multiplexer's own identity either (DCC-EX
            // needs no HAL(...) line at all for a mux — it's auto-detected — so there's nothing
            // in the file for an untagged project to have recorded it under). Losing this link
            // isn't harmless, though — generateHalDeviceLine only emits the {I2CMux_N,SubBus_M,addr}
            // form when parentMuxInstanceId resolves to a real parent, so leaving it undefined
            // would silently flatten the device back to a bare address and change the wiring
            // topology (which sub-bus it's actually on) on the very next regeneration. There's
            // exactly one multiplexer board in the whole catalog today, so — unlike the
            // chip+pinCount ambiguity above — synthesizing one here from muxAddress alone is a
            // confident inference, not a guess; only skip it if the catalog ever grows a second
            // multiplexer type, at which point which one it is genuinely can't be known.
            let parent = devices.find(d => d.address === muxAddress && getHalBoard(d.boardId)?.isMultiplexer)
            if (!parent) {
                const muxBoards = HAL_BOARD_CATALOG.filter(b => b.isMultiplexer)
                if (muxBoards.length === 1) {
                    parent = {
                        instanceId: parsedInstanceId(muxBoards[0].id, muxAddress, devices.length),
                        boardId: muxBoards[0].id,
                        label: muxBoards[0].label,
                        address: muxAddress,
                        vpinStart: null,
                        isDefaultLabel: true,
                    }
                    devices.push(parent)
                }
            }
            parentMuxInstanceId = parent?.instanceId
        }

        devices.push({
            instanceId: parsedInstanceId(board.id, address, devices.length),
            boardId: board.id,
            label: board.label,
            address,
            vpinStart,
            parentMuxInstanceId,
            muxChannel,
            isDefaultLabel: true,
            ...variableFields(board, p),
        })
    }

    return devices
}

/** Per-instance fields a parsed line carries only for variable-size / pixel-mode boards. */
function variableFields(board: HalBoardDefinition | undefined, p: ParsedHalLine): Pick<HalDeviceInstance, 'pinCount' | 'pixelMode'> {
    const fields: Pick<HalDeviceInstance, 'pinCount' | 'pixelMode'> = {}
    if (board?.pinCountRange) fields.pinCount = p.pinCount
    if (board?.defaultPixelMode && p.mode) fields.pixelMode = p.mode
    return fields
}

/** A run of NeoPixel VPins provided by one `HAL(NeoPixel, ...)` driver — one VPin per pixel. */
export interface NeoPixelRange {
    start: number
    count: number
    /** The driver's friendly label, e.g. "Yard lights". */
    label: string
}

/** Every NeoPixel driver's pixel range, in declaration order. */
export function neoPixelRanges(devices: HalDeviceInstance[]): NeoPixelRange[] {
    return devices.flatMap((d) => {
        const board = getHalBoard(d.boardId)
        if (board?.chip !== 'NeoPixel' || d.vpinStart == null) return []
        return [{ start: d.vpinStart, count: devicePinCount(d), label: d.label }]
    })
}

// ── VPin registry ───────────────────────────────────────────────────────────

export interface VpinAllocation {
    start: number
    count: number
    /** Human-readable owner, shown in conflict warnings. */
    source: string
    /**
     * 'device' = the whole VPin range a HAL board makes available; 'consumer' = a single VPin
     * actually claimed by a turnout/sensor/signal. A consumer sitting inside a device's range is
     * the normal, expected way of using that board's channels — not a conflict — so callers that
     * want genuine double-use detection for a device's own range (see `onlyKind` below) must
     * compare it only against other devices, never against consumers.
     */
    kind: 'device' | 'consumer'
}

/** Aggregates every VPin-consuming thing in the config into one flat list. */
export function computeVpinAllocations(
    turnouts: Turnout[],
    sensors: SensorEntry[],
    signals: SignalEntry[],
    halDevices: HalDeviceInstance[],
): VpinAllocation[] {
    const allocations: VpinAllocation[] = []

    for (const t of turnouts) {
        if ('pin' in t && t.pin > 0) {
            allocations.push({ start: t.pin, count: 1, source: `Turnout: ${t.description}`, kind: 'consumer' })
        }
    }

    for (const s of sensors) {
        allocations.push({ start: s.id, count: 1, source: `Sensor: ${s.description}`, kind: 'consumer' })
    }

    for (const sig of signals) {
        // DCC_SIGNAL is a DCC accessory address, not a VPin-driven device — nothing to allocate.
        if (sig.type === 'DCC') continue
        // NEOPIXEL_SIGNAL drives one pixel — its id is that pixel's VPin; the rest are colours.
        if (sig.type === 'NEOPIXEL') {
            allocations.push({ start: sig.id, count: 1, source: `Signal (NeoPixel): ${sig.description ?? ''}`, kind: 'consumer' })
            continue
        }
        const aspects: Array<[string, number]> = [['red', sig.red], ['amber', sig.amber], ['green', sig.green]]
        for (const [role, pin] of aspects) {
            if (pin > 0) {
                allocations.push({ start: pin, count: 1, source: `Signal (${role}): ${sig.description ?? ''}`, kind: 'consumer' })
            }
        }
    }

    for (const d of halDevices) {
        const board: HalBoardDefinition | undefined = getHalBoard(d.boardId)
        const count = devicePinCount(d)
        if (!board || count === 0 || d.vpinStart == null) continue
        allocations.push({ start: d.vpinStart, count, source: `${board.label}: ${d.label}`, kind: 'device' })
    }

    return allocations
}

function rangesOverlap(aStart: number, aCount: number, bStart: number, bCount: number): boolean {
    return aStart < bStart + bCount && bStart < aStart + aCount
}

/**
 * Returns every allocation that overlaps the candidate range, excluding one by source (e.g. the
 * row being edited). Pass `onlyKind` to restrict the comparison to allocations of that kind —
 * e.g. a HAL device checking its own range for conflicts should pass `onlyKind: 'device'` so it's
 * only flagged against other boards' overlapping ranges, not against every consumer legitimately
 * using one of its own channels (see `VpinAllocation.kind`). Omit it for the "is this candidate
 * VPin free" case (auto-picking a new pin), which should still avoid both.
 */
export function findVpinConflicts(
    allocations: VpinAllocation[],
    candidateStart: number,
    candidateCount: number,
    excludeSource?: string,
    onlyKind?: VpinAllocation['kind'],
): VpinAllocation[] {
    return allocations.filter(
        a =>
            a.source !== excludeSource &&
            (!onlyKind || a.kind === onlyKind) &&
            rangesOverlap(a.start, a.count, candidateStart, candidateCount),
    )
}

/**
 * Counts distinct VPins covered by `allocations`, not the raw sum of their `count`s — a
 * turnout/sensor/signal using a channel on a HAL device (the normal case) claims a VPin that's
 * already counted in that device's own range, so a plain sum double-counts it. See
 * `computeVpinAllocations`'s `kind` doc.
 */
export function countDistinctVpins(allocations: VpinAllocation[]): number {
    const pins = new Set<number>()
    for (const a of allocations) {
        for (let p = a.start; p < a.start + a.count; p++) pins.add(p)
    }
    return pins.size
}

/**
 * Finds the first free VPin at or after `minimum`. Defaults to 100 — DCC-EX's
 * own examples (and RT_DCD_16's manual) reserve 0-99 for physical MCU pins
 * referenced directly by things like SERVO_TURNOUT/PIN_TURNOUT, and start
 * HAL/virtual device vpins at 100+.
 */
export function findNextFreeVpin(allocations: VpinAllocation[], minimum = 100): number {
    let candidate = minimum
    let moved = true
    while (moved) {
        moved = false
        for (const a of allocations) {
            if (candidate >= a.start && candidate < a.start + a.count) {
                candidate = a.start + a.count
                moved = true
            }
        }
    }
    return candidate
}
