/**
 * Regression: looking at or editing one event handler must never change another one (or itself,
 * when only looked at). Blockly delivers its change events asynchronously, so simply loading a
 * handler into the Blocks canvas used to write back into state.
 *
 * Run: pnpm test:e2e --grep "Event handler isolation"
 */
import { test, expect, enterEditMode } from './fixtures'
import type { Page } from '@playwright/test'

const HANDLERS = [
    { name: 'Plain', text: 'ONTHROW(200)\nCLOSE(201)\nDONE' },
    { name: 'Commented', text: 'ONCLOSE(200)\nTHROW(201)\nDONE // trailing note' },
    { name: 'Lossy', text: 'ONTHROW(201)\nCLOSE(200)\nDONE\n// dangling comment' },
    { name: 'Unknown', text: 'ONCLOSE(201)\nFROBNICATE(1)\nDONE' },
    { name: 'HeaderOnly', text: 'ONTHROW(202)' },
    { name: 'Last', text: 'ONCLOSE(202)\nTHROW(200)\nDONE' },
]

async function openRaw(page: Page) {
    await page.getByTestId('editor-tab-raw').click()
    await page.locator('[data-testid="file-body-monaco"] .view-line').first().waitFor()
}

/** The whole file as the Raw editor shows it, blank lines included. Read from the rendered lines
 *  (in screen order), so these tests don't depend on the system clipboard. */
async function rawValue(page: Page): Promise<string> {
    const lines = await page.locator('[data-testid="file-body-monaco"] .view-line').evaluateAll(els => els
        .map(el => ({ top: parseFloat((el as HTMLElement).style.top), text: (el.textContent ?? '').replace(/\u00a0/g, ' ').trimEnd() }))
        .sort((a, b) => a.top - b.top)
        .map(l => l.text))
    return lines.join('\n')
}

async function replaceRaw(page: Page, text: string) {
    await page.locator('[data-testid="file-body-monaco"] .view-lines').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Delete')
    await page.keyboard.insertText(text)
    await page.waitForTimeout(600)
}

async function code(page: Page): Promise<string> {
    const lines = await page.locator('[data-testid="file-body-monaco"] .view-line').allTextContents()
    return lines.map(l => l.replace(/\u00a0/g, ' ').trimEnd()).filter(l => l && !/^\/\/ (=|DCC|This|but|Last|@id)/.test(l)).join('\n')
}

async function seed(page: Page) {
    await page.getByText('Event Handlers', { exact: true }).first().click()
    await openRaw(page)
    await replaceRaw(page, HANDLERS.map(h => h.text.replace(/^[^\n]*/, `$& // ${h.name}`)).join('\n\n'))
}

const row = (page: Page, name: string) =>
    page.locator('event-handlers-editor [data-testid="tree-item"]').filter({ hasText: name })

test.describe('Event handler isolation', () => {
    test('clicking through every handler in any order changes nothing', async ({ workspacePage: page }) => {
        await seed(page)
        await page.getByRole('button', { name: 'Visual' }).click()
        await openRaw(page)
        const before = await code(page)
        await page.getByRole('button', { name: 'Visual' }).click()

        const order = [0, 1, 2, 3, 4, 5, 0, 2, 0, 4, 1, 3, 5, 4, 3, 2, 1, 0]
        for (const i of order) {
            await row(page, HANDLERS[i].name).click()
            await page.waitForTimeout(150)
        }
        // and as fast as Playwright can click
        for (const i of order) await row(page, HANDLERS[i].name).click()
        await page.waitForTimeout(600)

        await openRaw(page)
        expect(await code(page)).toBe(before)
    })

    test('deleting a block changes only that handler', async ({ workspacePage: page }) => {
        await seed(page)
        await page.getByRole('button', { name: 'Visual' }).click()
        await openRaw(page)
        const before = await code(page)
        await page.getByRole('button', { name: 'Visual' }).click()

        await row(page, 'Commented').click()
        await row(page, 'Plain').click()
        await enterEditMode(page)
        await page.locator('.blocklyWorkspace .blocklyDraggable').filter({ hasText: /close/i }).last().click()
        await page.keyboard.press('Delete')
        await expect(page.getByTestId('exrail-output-text')).not.toContainText('CLOSE(201)')
        for (const name of ['Commented', 'HeaderOnly', 'Last', 'Plain']) await row(page, name).click()
        await page.waitForTimeout(600)

        await openRaw(page)
        expect(await code(page)).toBe(before.replace('CLOSE(201)\n', ''))
    })

    test('typing in a Raw-only handler reached from a Blocks one changes only that handler', async ({ workspacePage: page }) => {
        await seed(page)
        await page.getByRole('button', { name: 'Visual' }).click()
        await openRaw(page)
        const before = await code(page)
        await page.getByRole('button', { name: 'Visual' }).click()

        await row(page, 'Plain').click()
        await row(page, 'Unknown').click()
        const editor = page.getByTestId('row-body-monaco')
        await expect(editor.locator('.view-lines')).toContainText('FROBNICATE')
        await editor.locator('.view-line').filter({ hasText: 'FROBNICATE' }).click()
        await page.keyboard.press('End')
        await page.keyboard.type(' // typed')
        // switch away at once, inside the editor's debounce window
        await row(page, 'Commented').click()
        await row(page, 'Last').click()
        await page.waitForTimeout(600)

        await openRaw(page)
        expect(await code(page)).toBe(before.replace('FROBNICATE(1)', 'FROBNICATE(1) // typed'))
    })

    test('a whole-file Raw reorder does not leave the canvas writing into another handler', async ({ workspacePage: page }) => {
        await seed(page)
        await page.getByRole('button', { name: 'Visual' }).click()
        await row(page, 'Plain').click()
        await openRaw(page)
        const blocks = (await rawValue(page)).split('\n\n')
        const swapped = [blocks[0], ...blocks.slice(1).reverse()].join('\n\n')
        await replaceRaw(page, swapped)
        const before = await code(page)

        await page.getByRole('button', { name: 'Visual' }).click()
        await expect(page.getByTestId('selected-handler-name')).toHaveText('Plain')
        await expect(page.getByTestId('exrail-output-text')).toContainText('CLOSE(201)')
        await page.waitForTimeout(600)
        await openRaw(page)
        expect(await code(page)).toBe(before)
    })
})

test.describe('Event handler helper blocks', () => {
    test('the @type tag picks the block, also when switching between two ONBUTTON handlers', async ({ workspacePage: page }) => {
        await page.getByText('Event Handlers', { exact: true }).first().click()
        await openRaw(page)
        await replaceRaw(page, '// @type: sensor-active\nONBUTTON(202) // Active\nDONE\n\nONBUTTON(203) // Pressed\nDONE\n\nONBUTTON(204) // Old\nDONE // Added as "On sensor active"')
        await page.getByRole('button', { name: 'Visual' }).click()

        const canvas = page.locator('.blocklySvg').first()
        for (const [name, label] of [['Active', /sensor\s+active/i], ['Pressed', /button\s+pressed/i], ['Old', /sensor\s+active/i], ['Pressed', /button\s+pressed/i], ['Active', /sensor\s+active/i]] as const) {
            await row(page, name).click()
            await expect(canvas).toContainText(label)
        }

        await openRaw(page)
        const saved = await rawValue(page)
        expect(saved.match(/\/\/ @type: sensor-active/g)).toHaveLength(2)
        expect(saved).not.toContain('Added as')
    })
})
