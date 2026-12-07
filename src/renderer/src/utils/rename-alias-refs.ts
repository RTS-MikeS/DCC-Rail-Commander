/**
 * Renames every use of an alias in EXRAIL/C++ source text: whole-word matches of `oldName`
 * become `newName`, but string literals and comments are left alone (a description like
 * "Yard throat" or a `// @tree:` folder must not be rewritten just because it happens to
 * contain the alias name). Returns the original string unchanged when nothing matched.
 */
export function renameIdentifierInCode(text: string, oldName: string, newName: string): string {
    if (!text || !oldName || oldName === newName) return text
    // Alternation order matters: strings and comments are consumed whole, so only bare code
    // reaches the identifier branch.
    const re = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_][A-Za-z0-9_]*/g
    let changed = false
    const out = text.replace(re, (m) => {
        if (m === oldName) {
            changed = true
            return newName
        }
        return m
    })
    return changed ? out : text
}

/** True when `name` is used as an identifier in `text`, outside strings and comments (same rules as renameIdentifierInCode). */
export function codeUsesIdentifier(text: string, name: string): boolean {
    return !!name && renameIdentifierInCode(text, name, `${name}_`) !== text
}
