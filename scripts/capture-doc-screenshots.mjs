// One-off dev tool: launches the app (mock mode, same harness as tests/e2e/fixtures.ts) and
// captures real screenshots for docs/assets/screenshots/, used by the MkDocs user guide under docs/.
// Not part of the test suite — run manually: `pnpm docs:shots` (runs `pnpm build` first), or
// `node scripts/capture-doc-screenshots.mjs [--only=wizard|workspace]` against an existing build.
//
// The workspace shots are seeded from the tutorial layout in docs/assets/example-layout/ (the "M&W Railroad"
// project the user guide walks through), so the text and the pictures always show the same thing. That copy
// is published, so it holds made-up WiFi values only. Point DOCS_SEED_DIR at another folder to override.
import { _electron as electron } from 'playwright'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'fs'
import { join, resolve, dirname } from 'path'
import { tmpdir } from 'os'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '..')
const ELECTRON_MAIN = join(REPO_ROOT, 'out/main/index.js')
const SHOT_DIR = join(REPO_ROOT, 'docs/assets/screenshots')
mkdirSync(SHOT_DIR, { recursive: true })

const { ELECTRON_RUN_AS_NODE: _ern, ...ELECTRON_ENV } = process.env

const failures = []

async function shot(page, name) {
    try {
        await page.waitForTimeout(250)
        await page.evaluate(() => {
            // Clicking down the nav leaves the sidebar scrolled; show it from the top.
            document.querySelectorAll('*').forEach((el) => {
                if (el.scrollTop > 0 && el.getBoundingClientRect().left < 50 && el.getBoundingClientRect().width < 400) el.scrollTop = 0
            })
        }).catch(() => undefined)
        await page.screenshot({ path: join(SHOT_DIR, `${name}.png`) })
        console.log(`  ✓ ${name}.png`)
    } catch (err) {
        failures.push(name)
        console.log(`  ✗ ${name}.png — ${err.message.split('\n')[0]}`)
    }
}

async function step(label, fn) {
    try {
        await fn()
    } catch (err) {
        console.log(`  ! ${label} failed: ${err.message.split('\n').slice(0, 12).join(' | ').slice(0, 1800)}`)
        failures.push(`(step) ${label}`)
    }
}

/** Best-effort temp cleanup: Windows often holds a lock on Electron's profile dir for a moment after exit. */
function cleanup(dir) {
    try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    } catch (err) {
        console.log(`  (could not delete ${dir}: ${err.code ?? err.message})`)
    }
}

function launchArgs(testDataDir) {
    return [
        ELECTRON_MAIN,
        '--mock-device',
        '--mock-upload',
        '--skip-startup',
        `--test-data-dir=${testDataDir}`,
        '--disable-gpu',
        '--no-sandbox',
        '--offscreen',
        '--js-flags=--no-expose-wasm',
    ]
}

async function cleanDialog(page) {
    page.on('dialog', (dialog) => dialog.accept().catch(() => undefined))
    await page.waitForLoadState('domcontentloaded')
    await page.evaluate(() => {
        document.querySelectorAll('[id^="ej2-licensing"]').forEach((el) => el.remove())
    }).catch(() => undefined)
}

// ── Seed content: the tutorial layout ──

const SEED_DIR = process.env.DOCS_SEED_DIR ?? join(REPO_ROOT, 'docs/assets/example-layout')

const MOCK_SKETCH_INO = [
    '// CommandStation-EX.ino — minimal mock sketch',
    '#include "config.h"',
    '',
    'void setup() {}',
    'void loop() {}',
    '',
].join('\n')

function loadSeedFiles() {
    return readdirSync(SEED_DIR)
        .filter((name) => name.endsWith('.h'))
        .map((name) => ({ name, content: readFileSync(join(SEED_DIR, name), 'utf-8') }))
}

function seedWorkspace() {
    const configFiles = loadSeedFiles()
    const testDataDir = mkdtempSync(join(tmpdir(), 'dcc-rc-docshots-'))
    const scratchPath = join(testDataDir, 'scratch', 'CommandStation-EX')
    mkdirSync(scratchPath, { recursive: true })
    for (const { name, content } of configFiles) writeFileSync(join(scratchPath, name), content, 'utf-8')
    writeFileSync(join(scratchPath, 'CommandStation-EX.ino'), MOCK_SKETCH_INO, 'utf-8')

    const prefsDir = join(testDataDir, 'app-preferences')
    mkdirSync(prefsDir, { recursive: true })
    const savedConfig = {
        id: 'docshots-config',
        name: 'Docs Layout',
        deviceName: 'EX-CSB1',
        devicePort: '/dev/ttyACM0',
        deviceFqbn: 'esp32:esp32:esp32',
        deviceSerialNumber: 'DCCEX-CSB1-0001',
        product: 'ex_commandstation',
        productName: 'EX-CommandStation',
        version: 'v5.4.0-Prod',
        repoPath: join(testDataDir, 'scratch'),
        scratchPath,
        // No sourceFolder: Save must never write back into the tutorial layout.
        configFiles,
        lastModified: new Date().toISOString(),
    }
    writeFileSync(
        join(prefsDir, 'dcc-rail-commander-preferences.json'),
        JSON.stringify({ savedConfigurations: [savedConfig] }, null, 2),
        'utf-8',
    )
    return testDataDir
}

/**
 * Selects one entry in the current tree editor, so the right-hand pane shows a real form instead of the
 * empty "Select an entry to edit" placeholder. Works for both tree kinds: the Syncfusion tree (roster,
 * turnouts) and the shared folder-tree-panel (everything else). `text` picks a specific entry.
 */
async function selectEntry(page, text) {
    const sf = page.locator('.e-treeview li.e-list-item').filter({ hasText: text ?? /./ }).filter({ hasNot: page.locator('[data-uid^="folder:"]') })
    const panel = page.locator('[data-testid="tree-item"]').filter({ hasText: text ?? /./ })
    if (await panel.count() > 0) await panel.first().click()
    else if (await sf.count() > 0) await sf.first().locator('.e-fullrow').first().click()
    await page.waitForTimeout(400)
}

/** Opens every folder in the current tree editor (no-op if the toggle already reads "Collapse all"). */
async function expandTree(page) {
    const toggle = page.locator('[data-testid="tree-toggle-all"][title="Expand all"]').first()
    if (await toggle.count() > 0) {
        await toggle.click()
        await page.waitForTimeout(400)
    }
}

// ── Phase 1: onboarding + wizard ────────────────────────────────────────────────

async function captureOnboardingAndWizard() {
    console.log('\n== Onboarding + New Device Wizard ==')
    const testDataDir = mkdtempSync(join(tmpdir(), 'dcc-rc-docshots-onb-'))
    const app = await electron.launch({ args: launchArgs(testDataDir), chromiumSandbox: false, env: ELECTRON_ENV })
    try {
        const page = await app.firstWindow()
        await cleanDialog(page)
        await page.waitForSelector('text=New Device', { timeout: 15_000 })
        await shot(page, 'home-onboarding')

        await page.getByText('New Device', { exact: true }).click()
        await page.waitForSelector('text=Setup New Device', { timeout: 10_000 })
        await page.waitForTimeout(1500) // let device scan settle

        // ── Step 0: Select Device ──
        await step('select CSB1 board', async () => {
            const csb1 = page.locator('button', { hasText: /CSB1/i }).first()
            if (await csb1.count() > 0) await csb1.click()
            else await page.locator('div[if\\.bind] button').first().click().catch(() => undefined)
        })
        await shot(page, 'wizard-select-device')

        // ── Step 1: Select Version ──
        await step('advance to Select Version', async () => {
            await page.getByRole('button', { name: 'Next' }).click()
            // Wait for version list (network fetch of tags) — generous timeout.
            await page.waitForFunction(
                () => {
                    const sel = document.querySelector('select')
                    return sel && sel.querySelectorAll('option').length > 0
                },
                { timeout: 45_000 },
            ).catch(() => undefined)
            await page.waitForTimeout(300)
        })
        await shot(page, 'wizard-select-version')

        // ── Step 2: WiFi ──
        await step('advance to WiFi', async () => {
            await page.getByRole('button', { name: 'Next' }).click()
            await page.waitForSelector('text=Set up WiFi', { timeout: 5000 })
            await page.waitForTimeout(300)
        })
        await shot(page, 'wizard-wifi')

        // ── Step 3: Hardware ──
        await step('advance to Hardware', async () => {
            await page.getByRole('button', { name: 'Next' }).click()
            await page.waitForSelector('text=Hardware settings', { timeout: 5000 })
            await page.waitForTimeout(300)
        })
        await shot(page, 'wizard-hardware')

        // ── Step 4: Track Power ──
        await step('advance to Track Power', async () => {
            await page.getByRole('button', { name: 'Next' }).click()
            await page.waitForSelector('track-manager-form', { timeout: 5000 })
            await page.waitForTimeout(500)
        })
        await shot(page, 'wizard-track-power')

        // ── Step 5: Confirm ──
        await step('advance to Confirm', async () => {
            await page.getByRole('button', { name: 'Next' }).click()
            await page.waitForSelector('text=Review your selections', { timeout: 10_000 })
            await page.waitForTimeout(300)
        })
        await shot(page, 'wizard-confirm')
    } finally {
        await app.close().catch(() => undefined)
        cleanup(testDataDir)
    }
}

// ── Phase 2: workspace (everything else) ────────────────────────────────────────

async function captureWorkspace() {
    console.log('\n== Workspace ==')
    const testDataDir = seedWorkspace()
    const app = await electron.launch({ args: launchArgs(testDataDir), chromiumSandbox: false, env: ELECTRON_ENV })
    try {
        const page = await app.firstWindow()
        await cleanDialog(page)
        await page.waitForSelector('text=Docs Layout', { timeout: 15_000 })
        await shot(page, 'home-recent-devices')

        await page.getByText('Docs Layout').click()
        await page.waitForSelector('text=Roster', { timeout: 15_000 })
        await page.waitForTimeout(1000)
        await shot(page, 'workspace-overview')

        // ── Roster ──
        await step('Roster', async () => {
            await page.getByText('Roster', { exact: true }).first().click()
            await page.waitForSelector('[data-testid="tree-toggle-all"]', { timeout: 10_000 })
            await expandTree(page)
            await selectEntry(page, 'Penn Central')
        })
        await shot(page, 'roster-editor')

        // ── Turnouts + add-turnout dialog flow ──
        await step('Turnouts', async () => {
            await page.getByText('Turnouts', { exact: true }).first().click()
            await page.waitForTimeout(300)
            await expandTree(page)
            await selectEntry(page)
        })
        await shot(page, 'turnout-editor')

        await step('New Turnout kind picker', async () => {
            await page.getByTitle('Add new turnout').click()
            await page.waitForSelector('text=New Turnout', { timeout: 5000 })
        })
        await shot(page, 'turnout-new-kind-picker')

        await step('Select Pin dialog', async () => {
            await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click()
            await page.waitForSelector('text=Select Pin', { timeout: 5000 })
        })
        await shot(page, 'turnout-select-pin')

        await step('Calibrate Servo dialog', async () => {
            await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click()
            await page.waitForSelector('text=Calibrate Servo', { timeout: 5000 })
        })
        await shot(page, 'turnout-servo-calibration')

        await step('close turnout dialog', async () => {
            const cancelBtn = page.getByRole('dialog').getByRole('button', { name: 'Cancel' })
            if (await cancelBtn.count() > 0) await cancelBtn.click()
        })

        // ── Sensors ──
        await step('Sensors', async () => {
            await page.getByText('Sensors', { exact: true }).first().click()
            await page.waitForTimeout(300)
            await expandTree(page)
            await selectEntry(page)
        })
        await shot(page, 'sensors-editor')

        // ── Signals ──
        await step('Signals', async () => {
            await page.getByText('Signals', { exact: true }).first().click()
            await page.waitForTimeout(300)
            await expandTree(page)
            await selectEntry(page)
        })
        await shot(page, 'signals-editor')

        // ── Routes (Blocks then Raw) ──
        await step('Routes Blocks', async () => {
            await page.getByText('Routes', { exact: true }).first().click()
            await page.waitForSelector('.blocklySvg', { timeout: 10_000 })
            await page.waitForTimeout(500)
            await expandTree(page)
        })
        await shot(page, 'routes-editor-blocks')

        await step('Routes Raw', async () => {
            await page.getByTestId('row-tab-raw').click()
            await page.waitForTimeout(300)
        })
        await shot(page, 'routes-editor-raw')

        // Sequences and Automations are empty in the tutorial layout, so their existing screenshots are kept.

        // ── Event Handlers ──
        await step('Event Handlers', async () => {
            await page.getByText('Event Handlers', { exact: true }).first().click()
            await page.waitForTimeout(500)
            await expandTree(page)
            await selectEntry(page)
        })
        await shot(page, 'event-handlers-editor')

        // ── Aliases ──
        await step('Aliases', async () => {
            await page.getByText('Aliases', { exact: true }).first().click()
            await page.waitForTimeout(500)
            await expandTree(page)
            await selectEntry(page)
        })
        await shot(page, 'aliases-editor')

        await step('Add Alias dialog', async () => {
            await page.getByTitle('Add alias').click()
            await page.waitForSelector('[data-testid="add-alias-dialog"]', { timeout: 5000 })
            await page.waitForTimeout(300)
        })
        await shot(page, 'aliases-add-dialog')

        await step('close Add Alias dialog', async () => {
            await page.getByTestId('add-alias-dialog').getByRole('button', { name: 'Cancel' }).click()
            await page.waitForTimeout(300)
        })

        // ── Device Settings: General + WiFi ──
        await step('General + WiFi', async () => {
            await page.getByTestId('nav-general-wifi').click()
            await page.waitForTimeout(500)
        })
        await shot(page, 'general-wifi-editor')

        // ── Device Settings: Accessories (add one HAL board first) ──
        await step('Accessories', async () => {
            await page.getByTestId('nav-accessories').click()
            await page.waitForSelector('hal-devices-form', { timeout: 10_000 })
            await page.waitForTimeout(500)
        })
        await shot(page, 'accessories-hal-editor')

        // ── Device Settings: Startup ──
        await step('Startup', async () => {
            await page.getByTestId('nav-startup').click()
            await page.waitForTimeout(500)
        })
        await shot(page, 'startup-editor')

        // ── Device Settings: Advanced ──
        await step('Advanced', async () => {
            await page.getByTestId('nav-advanced').click()
            await page.waitForTimeout(500)
        })
        await shot(page, 'advanced-editor')

        // ── Compile (Output panel) ──
        await step('Compile', async () => {
            await page.locator('button:has-text("Compile")').first().click()
            // Real PlatformIO build: wait for it to finish so the Output panel shows the result and later
            // shots don't catch a half-compiled "Compiling…" header button.
            await page.waitForFunction(
                () => ![...document.querySelectorAll('button')].some((b) => /compiling/i.test(b.textContent ?? '')),
                undefined,
                { timeout: 240_000 },
            )
            await page.waitForTimeout(800)
        })
        await shot(page, 'compile-output')

        // ── Connect (for Throttle + Monitor) ──
        await step('Connect', async () => {
            // The seed project auto-connects (Preferences → Auto-connect); only click if it hasn't yet.
            const toggle = page.getByTestId('connect-toggle')
            if (!/disconnect/i.test((await toggle.textContent()) ?? '')) await toggle.click()
            await page.waitForTimeout(2000)
        })

        // ── Throttle ── (default Add mode is "Roster" — type into the roster combo and pick Thomas)
        await step('Throttle: acquire a loco', async () => {
            await page.getByTestId('throttle-nav-item').click()
            await page.waitForSelector('[data-testid="throttle-panel-root"]', { timeout: 10_000 })
            // Same approach as tests/e2e/throttle.spec.ts: click the Syncfusion `.e-ddl` wrapper (the real
            // <input> inside it is covered by the wrapper), then click the item in the popup list.
            await page.locator('.e-ddl', { has: page.getByTestId('throttle-roster-select') }).click()
            await page.waitForTimeout(300)
            await page.locator('li.e-list-item', { hasText: 'Thomas' }).first().click()
            await page.waitForTimeout(300)
            await page.getByTestId('throttle-add').click()
            await page.waitForTimeout(1000)
        })
        await shot(page, 'throttle-panel')

        // ── Serial Monitor ──
        await step('Monitor', async () => {
            await page.locator('button:has-text("Monitor")').first().click()
            await page.waitForTimeout(1500)
        })
        await shot(page, 'serial-monitor')

        // ── Preferences ──
        await step('Preferences', async () => {
            await page.getByTestId('settings-button').click()
            await page.waitForTimeout(500)
        })
        await shot(page, 'preferences-dialog')

        await step('Preferences (lower sections)', async () => {
            await page.getByTestId('settings-remember-tree-expansion').last().scrollIntoViewIfNeeded()
            await page.evaluate(() => {
                const dlg = document.querySelector('dialog') ?? document.body
                dlg.querySelectorAll('*').forEach((el) => {
                    if (el.scrollHeight > el.clientHeight + 20 && getComputedStyle(el).overflowY !== 'visible') el.scrollTop = el.scrollHeight
                })
            })
            await page.waitForTimeout(300)
        })
        await shot(page, 'preferences-dialog-lower')
    } finally {
        await app.close().catch(() => undefined)
        cleanup(testDataDir)
    }
}

async function main() {
    const only = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length)
    if (!only || only === 'wizard') await captureOnboardingAndWizard()
    if (!only || only === 'workspace') await captureWorkspace()

    console.log('\n== Done ==')
    if (failures.length > 0) {
        console.log(`${failures.length} screenshot(s)/step(s) had problems:`)
        for (const f of failures) console.log(`  - ${f}`)
        process.exitCode = 1
    } else {
        console.log('All screenshots captured cleanly.')
    }
}

main()
