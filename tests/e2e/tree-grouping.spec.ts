/**
 * E2E tests: folder grouping in the tree-nav list editors (signals, routes, sequences, automations).
 * Folders are logical only — stored as `// @tree:` comments above the entry, never altering the
 * EXRAIL macro lines. Sensors are covered in sensors-editor.spec.ts; the shared panel is
 * folder-tree-panel.
 *
 * Prerequisites: build the app with `pnpm build` before running.
 * Run: pnpm test:e2e --grep "Tree grouping"
 */

import { test, expect, answerConfirmDialog } from './fixtures'
import type { Page } from '@playwright/test'

async function openEditor(page: Page, label: string) {
    await page.getByText(label, { exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Visual' })).toBeVisible()
}

async function createFolder(page: Page, name: string) {
    await page.getByTestId('new-folder').click()
    const dialog = page.locator('[data-testid="text-input-dialog"]')
    await dialog.waitFor({ state: 'visible', timeout: 5_000 })
    await dialog.getByLabel('Folder name').fill(name)
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(page.getByTestId('folder-row').filter({ hasText: name })).toBeVisible()
}

async function rawText(page: Page): Promise<string> {
    await page.getByRole('button', { name: 'Raw' }).first().click()
    await expect(page.locator('div.monaco-editor').first()).toBeVisible()
    await page.waitForTimeout(400)
    return (await page.locator('div.monaco-editor').first().innerText()).replace(/ /g, ' ')
}

const cases = [
    { label: 'Routes', add: 'routes-editor button[title="Add new route"]', macro: 'ROUTE(' },
    { label: 'Sequences', add: 'sequences-editor button[title="Add new sequence"]', macro: 'SEQUENCE(' },
    { label: 'Automations', add: 'automations-editor button[title="Add new automation"]', macro: 'AUTOMATION(' },
]

test.describe('Tree grouping', () => {
    for (const c of cases) {
        test(`${c.label}: a folder holds new entries as tree leaves and writes a // @tree comment above the untouched macro`, async ({ workspacePage: page }) => {
            await openEditor(page, c.label)
            await createFolder(page, 'Yard')

            // Some fixtures seed entries already — count relative to what's there.
            const before = await page.getByTestId('tree-item').count()
            await page.locator(c.add).click()
            const folder = page.getByTestId('folder-row').filter({ hasText: 'Yard' })
            await expect(folder).toContainText('1')
            await expect(page.getByTestId('tree-item')).toHaveCount(before + 1)
            // The new entry's header shows its folder read-only, like every other editor.
            await expect(page.getByTestId('entry-folder')).toContainText('Yard')
            await expect(page.getByTestId('entry-folder').locator('select, input')).toHaveCount(0)

            const raw = await rawText(page)
            expect(raw).toContain('// @tree: Yard')
            expect(raw).toContain(c.macro)
        })
    }

    test('Signals: tree is the nav, the right pane shows the one selected signal, and the folder is written to the raw file', async ({ workspacePage: page }) => {
        await openEditor(page, 'Signals')
        await createFolder(page, 'Yard')

        await page.getByRole('button', { name: 'Add Signal' }).click()
        await expect(page.getByTestId('tree-item')).toHaveCount(1)
        await expect(page.getByTestId('folder-row')).toContainText('1')
        await expect(page.getByTestId('signal-row')).toHaveCount(1)
        await expect(page.getByTestId('signal-folder')).toContainText('Yard')
        await expect(page.getByTestId('signal-folder').locator('select, input')).toHaveCount(0)

        await page.getByRole('button', { name: 'Add Signal' }).click()
        await expect(page.getByTestId('tree-item')).toHaveCount(2)
        await expect(page.getByTestId('signal-row')).toHaveCount(1)

        const raw = await rawText(page)
        expect(raw).toContain('// @tree: Yard')
        expect(raw).toContain('SIGNAL(')
    })
    test('Signals: Add sits beside the New folder button in the tree header; a signal deletes via its × icon or the right-click menu', async ({ workspacePage: page }) => {
        await openEditor(page, 'Signals')
        const header = page.getByTestId('folder-tree-panel')
        await expect(header.getByTestId('tree-add-item')).toHaveAttribute('title', 'Add signal')
        // No separate Add button left in the right pane.
        await expect(page.locator('signals-editor').getByRole('button', { name: 'Add Signal', exact: true })).toHaveCount(0)

        await header.getByTestId('tree-add-item').click()
        await header.getByTestId('tree-add-item').click()
        await expect(page.getByTestId('tree-item')).toHaveCount(2)

        // × icon on the leaf.
        await page.getByTestId('tree-item').first().getByTestId('tree-item-delete').click()
        await answerConfirmDialog(page, 'confirm')
        await expect(page.getByTestId('tree-item')).toHaveCount(1)

        // Right-click → Delete.
        await page.getByTestId('tree-item').first().click({ button: 'right' })
        await page.getByTestId('tree-context-menu').getByTestId('tree-menu-delete').click()
        await expect(page.getByTestId('tree-context-menu')).toHaveCount(0)
        await answerConfirmDialog(page, 'confirm')
        await expect(page.getByTestId('tree-item')).toHaveCount(0)
        expect(await rawText(page)).not.toContain('SIGNAL(')
    })
    test('Right-click a folder: Add signal puts the new signal in that folder', async ({ workspacePage: page }) => {
        await openEditor(page, 'Signals')
        await createFolder(page, 'Yard')
        await page.getByTestId('folder-row').filter({ hasText: 'Yard' }).click({ button: 'right' })
        const menu = page.getByTestId('tree-context-menu')
        await expect(menu).toContainText('Rename Folder')
        await menu.getByTestId('tree-menu-add').click()
        await expect(page.getByTestId('folder-row').filter({ hasText: 'Yard' })).toContainText('1')
        await expect(page.getByTestId('signal-folder')).toContainText('Yard')
    })
    test('Event handlers: a folder holds new handlers, and each gets a unique // @id: comment', async ({ workspacePage: page }) => {
        await openEditor(page, 'Event Handlers')
        await createFolder(page, 'Safety')

        // "+" sits in the tree header beside New folder and opens a picker; the dialog remembers the last pick.
        const dialog = page.getByTestId('add-event-handler-dialog')
        await page.getByTestId('tree-add-item').click()
        await dialog.waitFor({ state: 'visible', timeout: 5_000 })
        await page.getByTestId('add-handler-select').selectOption('ONRAILSYNCON')
        await dialog.getByTestId('add-handler-confirm').click()
        await expect(dialog).toHaveCount(0)
        await page.getByTestId('tree-add-item').click()
        await dialog.waitFor({ state: 'visible', timeout: 5_000 })
        await expect(page.getByTestId('add-handler-select')).toHaveValue('ONRAILSYNCON')
        await dialog.getByTestId('add-handler-confirm').click()
        await expect(page.getByTestId('folder-row').filter({ hasText: 'Safety' })).toContainText('2')
        await expect(page.getByTestId('entry-folder')).toContainText('Safety')

        const raw = await rawText(page)
        expect(raw).toContain('// @tree: Safety')
        expect(raw).toContain('ONRAILSYNCON')
        const ids = [...raw.matchAll(/\/\/ @id: (\S+)/g)].map(m => m[1])
        expect(ids).toHaveLength(2)
        expect(new Set(ids).size).toBe(2)
    })
    test('Drag and drop: an entry drags onto a folder (highlighting it on the way), then back to the top level', async ({ workspacePage: page }) => {
        await openEditor(page, 'Routes')
        const before = await page.getByTestId('tree-item').count()
        await page.locator('routes-editor button[title="Add new route"]').click()
        await expect(page.getByTestId('tree-item')).toHaveCount(before + 1)
        await createFolder(page, 'Yard')
        const folder = page.getByTestId('folder-row').filter({ hasText: 'Yard' })
        await expect(folder).toContainText('0')

        // Folders show an icon.
        await expect(folder.getByTestId('folder-icon')).toBeVisible()

        // Drag the new route (last leaf) onto the folder.
        const leaf = page.getByTestId('tree-item').last()
        await leaf.dragTo(folder)
        await expect(folder).toContainText('1')
        expect(await rawText(page)).toContain('// @tree: Yard')
        await page.getByRole('button', { name: 'Visual' }).first().click()

        // Drag it back out onto blank space in the panel: top level again.
        const moved = page.getByTestId('tree-item').first() // folders sort first, so this is the one inside Yard
        const nav = page.getByTestId('folder-tree-panel').locator('nav')
        const box = (await nav.boundingBox())!
        await moved.dragTo(nav, { targetPosition: { x: 20, y: box.height - 4 } })
        await expect(folder).toContainText('0')
        expect(await rawText(page)).not.toContain('// @tree: Yard')
    })

    test('Drag and drop: a drag cancelled outside any folder moves nothing and leaves no highlight stuck', async ({ workspacePage: page }) => {
        await openEditor(page, 'Routes')
        await page.locator('routes-editor button[title="Add new route"]').click()
        await createFolder(page, 'Yard')
        const folder = page.getByTestId('folder-row').filter({ hasText: 'Yard' })
        const leaf = page.getByTestId('tree-item').last()

        // Hover over the folder mid-drag: it is highlighted; then release elsewhere.
        await leaf.hover()
        await page.mouse.down()
        await folder.hover()
        await page.mouse.move(5, 5)
        await page.mouse.up()
        await expect(folder).toContainText('0')
        await expect(folder).not.toHaveClass(/outline-blue-500/)
    })
})
