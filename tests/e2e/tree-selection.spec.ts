/**
 * E2E regression: clicking another leaf in the shared folder tree moves the highlight
 * and swaps the right pane to that entry.
 */

import { test, expect } from './fixtures'

test('Tree selection: clicking another signal in a folder moves the highlight and the right pane', async ({ workspacePage: page }) => {
    await page.getByText('Signals', { exact: true }).first().click()
    await page.getByTestId('new-folder').click()
    const dialog = page.getByTestId('text-input-dialog')
    await dialog.getByLabel('Folder name').fill('Yard')
    await dialog.getByRole('button', { name: 'Create' }).click()

    const description = page.getByTestId('signal-row').getByPlaceholder('Description')
    const items = page.getByTestId('tree-item')
    for (const name of ['Alpha', 'Bravo']) {
        // Adding with an entry selected puts the new one in the same folder.
        await page.getByTestId('tree-add-item').click()
        await description.fill(name)
        await description.blur()
        await expect(items.filter({ hasText: name })).toBeVisible()
    }

    const selected = /bg-blue-600/
    for (const name of ['Alpha', 'Bravo', 'Alpha']) {
        await items.filter({ hasText: name }).click()
        await expect(description).toHaveValue(name)
        await expect(items.filter({ hasText: name })).toHaveClass(selected)
        await expect(page.locator('[data-testid="tree-item"].font-medium')).toHaveCount(1)
    }
})
