import { record } from './recorder.mjs'

await record('intro', async ({ page, say, click, nav, button, point }) => {
    /** The clickable row of a tree node in the roster or turnouts pane. */
    const row = (text) => page.locator('.e-text-content', { hasText: text }).first()
        .locator('xpath=preceding-sibling::div[contains(@class,"e-fullrow")]')
    const expandAll = () => click(page.locator('[data-testid="tree-toggle-all"][title="Expand all"]').first())

    await say('Welcome to DCC Rail Commander! Here is a quick tour, using my fictional M&W Railroad.')
    await say('It runs on an EX-CSB1 with a stacked motor shield.', async () => {
        await click(page.getByText('M&W Railroad').first())
        await page.getByTestId('nav-overview').waitFor({ timeout: 30_000 })
        // Close the bottom panel so the lists have the full height.
        await page.getByTitle('Close panel').click()
        await click(page.getByTestId('nav-general-wifi'))
    })
    await say('Under Accessories, you give each add-on board a name.', async () => {
        await click(page.getByTestId('nav-accessories'))
        await point(page.getByText('Uses VPins').last())
    })
    await say('Then just pick the board by name when you set up a turnout.', async () => {
        await click(nav('Turnouts'))
        await click(row('NY reverse'))
    })
    await say('Virtual turnouts move several turnouts from one button.', async () => {
        await expandAll()
        await click(row('Station Crossover'))
    })
    await say('Sensors and signals work the same way.', async () => {
        await click(nav('Sensors'))
        await click(page.getByTestId('tree-item').first())
        await click(nav('Signals'))
        await expandAll()
        await click(page.getByTestId('tree-item').first())
    })
    await say('Automate your layout by snapping blocks together.', async () => {
        await click(nav('Event Handlers'))
        await click(page.getByTestId('folder-row').filter({ hasText: 'Station Crossover' }).locator('span').first())
        await click(page.getByTestId('tree-item').filter({ hasText: 'Station Crossover Thrown' }))
    })
    await say('Locos with the same decoder can share one list of functions.', async () => {
        await click(nav('Roster'))
        await expandAll()
        await click(row('AMTRAK_CHARGER_ALC_42'))
        await click(row('Amtrak Charger ALC-42 #301'))
    })
    await say('Prefer code? Switch to the Raw view and edit the EXRAIL directly.', async () => {
        await click(nav('Turnouts'))
        await click(button('Raw'))
        const line = page.locator('.view-line', { hasText: 'reverse' }).filter({ hasText: 'NY' }).first()
        await click(line)
        // Step back over the closing quote and bracket to add to the name.
        await page.keyboard.press('End')
        await page.keyboard.press('ArrowLeft')
        await page.keyboard.press('ArrowLeft')
        await page.keyboard.type(' siding', { delay: 180 })
        await page.waitForTimeout(800)
    })
    await say('Switch back, and your change is right there.', async () => {
        await click(button('Visual'))
        await click(row('NY reverse siding'))
    })
    await say('Thanks for watching! Next up, setting up your own CSB1.')
})
