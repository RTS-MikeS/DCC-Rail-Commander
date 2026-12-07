/**
 * E2E tests: renaming an alias carries every existing use of it along.
 *
 * Routes (and sequences, events, custom code...) reference objects by alias name, so a
 * rename that leaves them behind would silently break the config. Covered paths: the
 * turnout editor's Alias field and the Aliases editor's Name field.
 *
 * Prerequisites: build the app with `pnpm build` before running.
 * Run: pnpm test:e2e tests/e2e/alias-rename.spec.ts
 */

import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

async function setMonacoContent(page: Page, text: string) {
    const editor = page.locator('div.monaco-editor').first()
    await editor.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Delete')
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
        await page.keyboard.type(lines[i])
        if (i < lines.length - 1) await page.keyboard.press('Enter')
    }
    await page.waitForTimeout(500)
}

async function getMonacoContent(page: Page): Promise<string> {
    return page.evaluate(() => {
        const editorEl = document.querySelector('routes-editor div.monaco-editor')
        if (!editorEl) return ''
        const lines = Array.from(editorEl.querySelectorAll('.view-line'))
        return lines.map(l => (l.textContent ?? '').replace(/ /g, ' ')).join('\n')
    })
}

/** Gives turnout "Main Line Junction" (id 200) an alias via the turnout editor. */
async function setTurnoutAlias(page: Page, alias: string) {
    await page.getByText('Turnouts', { exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Visual' })).toBeVisible()
    await page.locator('#turnout-treeview li.e-list-item').filter({ hasText: 'Main Line Junction' }).first()
        .locator('.e-fullrow').first().click()
    const input = page.locator('div:has(> label:has-text("Alias")) input[type="text"]').first()
    await input.fill(alias)
    await input.blur()
    await page.waitForTimeout(300)
}

/** Replaces the Routes raw text with a route that uses `alias` for turnout 200. */
async function writeRouteUsing(page: Page, alias: string) {
    await page.getByText('Routes', { exact: true }).first().click()
    await expect(page.locator('routes-editor')).toBeVisible()
    await page.getByTestId('editor-tab-raw').click()
    await expect(page.locator('routes-editor div.monaco-editor')).toBeVisible()
    await page.waitForTimeout(400)
    await setMonacoContent(page, `ROUTE(1, "Main Route")\nTHROW(${alias})\nDONE`)
}

async function readRoutesRaw(page: Page): Promise<string> {
    await page.getByText('Routes', { exact: true }).first().click()
    await expect(page.locator('routes-editor')).toBeVisible()
    await page.getByTestId('editor-tab-raw').click()
    await expect(page.locator('routes-editor div.monaco-editor')).toBeVisible()
    await page.waitForTimeout(500)
    return getMonacoContent(page)
}

test.describe('Alias rename updates references', () => {
    test('renaming a turnout alias in the turnout editor rewrites its use in routes', async ({ workspacePage: page }) => {
        await setTurnoutAlias(page, 'OLD_JUNCTION')
        await writeRouteUsing(page, 'OLD_JUNCTION')

        await setTurnoutAlias(page, 'NEW_JUNCTION')

        const routes = await readRoutesRaw(page)
        expect(routes).toContain('THROW(NEW_JUNCTION)')
        expect(routes).not.toContain('OLD_JUNCTION')
        // The description string is not an identifier use and must stay as written.
        expect(routes).toContain('"Main Route"')
    })

    test('renaming an alias in the Aliases editor rewrites its use in routes', async ({ workspacePage: page }) => {
        await setTurnoutAlias(page, 'OLD_JUNCTION')
        await writeRouteUsing(page, 'OLD_JUNCTION')

        await page.getByText('Aliases', { exact: true }).first().click()
        await expect(page.locator('aliases-editor')).toBeVisible()
        const items = page.locator('aliases-editor [data-testid="tree-item"]')
        // Auto-created aliases are filed under a collapsed "Turnouts" folder.
        if (await items.filter({ hasText: 'OLD_JUNCTION' }).count() === 0) {
            await page.getByTestId('tree-toggle-all').click()
        }
        await items.filter({ hasText: 'OLD_JUNCTION' }).click()
        const name = page.locator('aliases-editor input[placeholder="NAME"]').first()
        await name.fill('RENAMED_JUNCTION')
        await name.blur()
        await page.waitForTimeout(300)

        const routes = await readRoutesRaw(page)
        expect(routes).toContain('THROW(RENAMED_JUNCTION)')
        expect(routes).not.toContain('OLD_JUNCTION')
    })
})
