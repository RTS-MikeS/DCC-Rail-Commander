import { record } from './recorder.mjs'

await record('setup', async ({ page, say, click, point, button, nav }) => {
    await say("Welcome to DCC Rail Commander! Today we'll set up a brand new EX-CSB1.")
    await say("Quick note: it works with DCC-EX products, but it isn't an official DCC-EX project.")

    await say('First, plug your CSB1 in with a USB cable, then click New Device.', () => click(page.getByText('New Device').first()))
    await say("The app finds your CSB1 for you, so just pick it from the list.", () =>
        click(page.locator('button', { hasText: 'EX-CSB1' }).first()))
    await say("Now choose a firmware version. The recommended one is already picked, so we're good.", async () => {
        await click(button('Next'))
        await page.waitForFunction(() => document.querySelector('select')?.options.length > 0, undefined, { timeout: 60_000 })
    })
    await say('For WiFi, your CSB1 can make its own network, or hop onto the one you already have.', async () => {
        await click(button('Next'))
        await page.getByText('Set up WiFi').waitFor()
    })
    await say("Here's the hardware. Check your display type, and whether you've got a stacked shield.", async () => {
        await click(button('Next'))
        await page.getByText('Hardware settings').waitFor()
    })
    await say("Track Power is where you set each track's mode, and if it powers up on its own.", async () => {
        await click(button('Next'))
        await page.locator('track-manager-form').waitFor()
    })
    await say('Last step! Look everything over, give your device a name, and hit Finish.', async () => {
        await click(button('Next'))
        await page.getByText('Review your selections').waitFor()
    })

    await say('And there it is. A new device starts with a clean slate, ready for your locomotives.', async () => {
        await click(button('Finish'))
        await page.getByTestId('nav-overview').waitFor({ timeout: 60_000 })
    })
    await say("That's setup done! Next up, adding your first locomotive to the roster.")
})
