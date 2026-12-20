/** An app version with the architecture it was built for, when that is known: "1.2.3 (arm64)". */
export function versionLabel(version: string, arch?: string): string {
    return arch ? `${version} (${arch})` : version
}
