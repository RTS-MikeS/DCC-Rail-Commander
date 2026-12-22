/**
 * Default alias for a newly created roster entry: the loco name and DCC address joined by
 * underscores (e.g. "Thomas", 3 -> "Thomas_3"). Aliases must start with a letter or
 * underscore, so the name goes first. Only used once, at creation — never re-derived later.
 */
export function defaultRosterAlias(name: string, dccAddress: number): string {
    const cleaned = name
        .trim()
        .replace(/[^A-Za-z0-9_]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
    if (!cleaned) return `Loco_${dccAddress}`
    const base = /^[0-9]/.test(cleaned) ? `Loco_${cleaned}` : cleaned
    return `${base}_${dccAddress}`
}
