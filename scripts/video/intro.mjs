import { record } from './recorder.mjs'

await record('intro', async ({ page, say, click, point, button, nav }) => {
    /** The clickable row of a tree node in the roster or turnouts pane. */
    const row = (text) => page.locator('.e-text-content', { hasText: text }).first()
        .locator('xpath=preceding-sibling::div[contains(@class,"e-fullrow")]')
    const expandAll = () => click(page.locator('[data-testid="tree-toggle-all"][title="Expand all"]').first())

    await say("Welcome to DCC Rail Commander! This is a quick overview of the M&W Railroad.")
    await say("It's a fictional railroad, and this video is a quick intro to how it is set up for EX-CommandStation.")
    await say("DCC Rail Commander makes it easy to set up and run a model railroad with DCC-EX,")
    await say("without having to write any EXRAIL, in most cases.")
    await say("Built by a software developer, the goal was to make a tool that was easy to use,")
    await say("but also easy to extend, for those who want to do more advanced things.")
    await say("Most things can be done visually, but when you do need to edit the raw EXRAIL,")
    await say("the application will try to ensure you are writing proper scripts.")
    await say("This is meant to be a replacement for the EX-Installer.")
    await say("It uses the same EXRAIL files, and can be used to edit existing layouts.")
    await say("Files that are created here should be usable in EX-Installer, and vice versa.")
    await say("DCC Rail Commander functions by special comments above the EXRAIL objects,")
    await say("so it can be used with any existing layout,")
    await say("even if it wasn't created with DCC Rail Commander.")
    await say("This is not an official DCC-EX project.")
    await say("It's currently only tested with the EX-CSB1,")
    await say("but should work with any EX command station.")
    await say("For hardware, I'm running an EX-CSB1 with a stacked motor shield.", async () => {
        await click(page.getByText('M&W Railroad').first())
        await page.getByTestId('nav-overview').waitFor({ timeout: 30_000 })
        // Close the bottom panel so the lists have the full height.
        await page.getByTitle('Close panel').click()
        await click(page.getByTestId('nav-general-wifi'))
    })
    await say("Here's a quick look at everything on the layout so far.", () => click(page.getByTestId('nav-overview')))
    await say('Under Accessories are my add-on boards, for servos, sensors and NeoPixel lights.', () =>
        click(page.getByTestId('nav-accessories')))
    await say('I gave each board a name, like Turnouts 1 or Block Sensor 1. That pays off when configuring the actual objects.', () =>
        point(page.getByText('Uses VPins').last()))
    await say('When setting up a turnout, just pick the board by name, then the channel.', async () => {
        await click(nav('Turnouts'))
        await click(row('NY reverse'))
    })
    await say('My crossovers are virtual turnouts. Open one up to see the turnouts it moves.', async () => {
        await expandAll()
        await click(row('Station Crossover'))
        await point(page.locator('.e-text-content', { hasText: 'yard_reverse_crossover_2' }).last())
    })
    await say('Sensors work the same way. Pick Block Sensor 1 and a channel, with no pin math.', async () => {
        await click(nav('Sensors'))
        await click(page.getByTestId('tree-item').first())
    })
    await say('My signal lights sit on the NeoPixel Driver, and show how each crossover is set.', async () => {
        await click(nav('Signals'))
        await expandAll()
        await click(page.getByTestId('tree-item').first())
    })
    await say("Event handlers use those sensors to set the turnouts, so I don't have to.", () =>
        click(nav('Event Handlers')))
    await say("They're built with Blockly, so you snap blocks together instead of typing.", () =>
        click(page.getByTestId('folder-row').filter({ hasText: 'Station Crossover' }).locator('span').first()))
    await say('Throwing my Station Crossover moves all four turnouts while its light blinks.', () =>
        click(page.getByTestId('tree-item').filter({ hasText: 'Station Crossover Thrown' })))
    await say('Closing it does the reverse, and the light goes back to green.', () =>
        click(page.getByTestId('tree-item').filter({ hasText: 'Station Crossover Closed' })))
    await say('On to the roster. Locos with the same decoder can share one list of functions.', async () => {
        await click(nav('Roster'))
        await expandAll()
        await click(row('AMTRAK_CHARGER_ALC_42'))
    })
    await say('Set it up once and every loco in the group gets it, like my Amtrak Chargers that only differ by address and name', () =>
        click(row('Amtrak Charger ALC-42 #301')))
    await say('For running trains, I have two routes defined: Yard Reverse, and Standard Loop.', () => click(nav('Routes')))
    await say('And at startup, the track power comes on and the turnouts move into place.', () =>
        click(page.getByTestId('nav-startup')))
    await say('Want to build your own? The next videos take it one step at a time, starting with setup.')
})
