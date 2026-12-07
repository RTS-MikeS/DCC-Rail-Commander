/**
 * E2E test: Accessories tab (Device Settings) for EX-CommandStation.
 *
 * Adds an RT I2C Isolated Multiplexer and an RT DCD-16 Block Sensor behind
 * one of its channels, then confirms the generated myAutomation.h HAL Devices
 * block matches the DCC-EX HAL() macro syntax from the vendor manuals
 * (rosscoe.com/Documents/RT_DCD_16_operation_manual.pdf,
 * RT_I2C_ISO_MUX_operation_manual.pdf) — see hal-devices.ts.
 *
 * Prerequisites: build the app with `pnpm build` before running.
 * Run: pnpm test:e2e --grep "Accessories"
 */

import { test, expect } from './fixtures'

// "Accessories" is a Device Settings tree child row (expanded by default —
// see workspace.ts's deviceSettingsExpanded), reachable directly without
// visiting General + WiFi first.
async function openAccessoriesTab(page: import('@playwright/test').Page) {
    await page.getByText('Accessories', { exact: true }).first().click()
    await expect(page.locator('hal-devices-form')).toBeVisible()
}

// automation-editor is always-raw now (no Visual/Raw tab bar) — HAL Devices
// content still physically lands in myAutomation.h's managed block. It's the
// "Advanced" row under Device Settings — not labeled "Automation", which
// would collide with EXRAIL's own AUTOMATION() blocks.
async function openAutomationRaw(page: import('@playwright/test').Page) {
    await page.getByText('Advanced', { exact: true }).first().click()
    await expect(page.locator('automation-editor')).toBeVisible()
    await expect(page.locator('automation-editor div.monaco-editor')).toBeVisible()
    await page.waitForTimeout(300)
}

test.describe('Accessories — HAL Devices', () => {
    test('adding a multiplexer and a block sensor behind it generates the correct HAL() lines', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage

        await openAccessoriesTab(page)

        // Add the multiplexer first, set its address to 0x71 (avoids the
        // 0x70 PCA9685 broadcast default per the RT_I2C_ISO_MUX manual).
        await page.locator('hal-devices-form select').first().selectOption({ label: 'RT I2C Isolated Multiplexer' })
        await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
        await page.getByTestId('hal-board-add-dialog').getByRole('button', { name: 'Create' }).click()

        const muxRow = page.locator('hal-devices-form [data-board-id="rt_i2c_iso_mux"]')
        await expect(muxRow).toBeVisible()
        await muxRow.locator('[data-field="address"]').selectOption({ label: '0x71' })

        // Add an RT DCD-16 behind the multiplexer, channel 2.
        await page.locator('hal-devices-form select').first().selectOption({ label: 'RT DCD-16 Block Sensor' })
        await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
        await page.getByTestId('hal-board-add-dialog').getByRole('button', { name: 'Create' }).click()

        const sensorRow = page.locator('hal-devices-form [data-board-id="rt_dcd_16"]')
        await expect(sensorRow).toBeVisible()
        await sensorRow.locator('[data-field="parentMux"]').selectOption({ label: 'RT I2C Isolated Multiplexer' })
        await sensorRow.locator('[data-field="muxChannel"]').selectOption({ label: '2' })

        const vpinStart = await sensorRow.locator('[data-field="vpinStart"]').inputValue()

        await openAutomationRaw(page)

        // Multiplexer itself: comment-only, no HAL() call (auto-detected by DCC-EX from its address).
        await expect(page.locator('automation-editor div.monaco-editor'))
            .toContainText('HAL-MUX(board=rt_i2c_iso_mux, address=0x71')
        await expect(page.locator('automation-editor div.monaco-editor'))
            .not.toContainText('HAL(MULTIPLEXER')

        // RT DCD-16 behind the mux: I2CMux_1 (0x71 - 0x70 = 1), SubBus_2, default address 0x20.
        await expect(page.locator('automation-editor div.monaco-editor'))
            .toContainText(`HAL(PCA9555, ${vpinStart}, 16, {I2CMux_1, SubBus_2, 0x20})`)
    })

    test('adding a NeoPixel driver with a chosen address and pixel count generates HAL(NeoPixel, ...)', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage
        await openAccessoriesTab(page)

        await page.locator('hal-devices-form select').first().selectOption({ label: 'NeoPixel Driver' })
        await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
        const dialog = page.getByTestId('hal-board-add-dialog')
        await dialog.locator('[data-field="add-label"]').fill('Platform lights')
        await dialog.locator('[data-field="add-address"]').fill('0x61')

        // Out of range (max 512) disables Create.
        await dialog.locator('[data-field="add-pinCount"]').fill('513')
        await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled()
        await dialog.locator('[data-field="add-pinCount"]').fill('24')
        await dialog.getByRole('button', { name: 'Create' }).click()

        const row = page.locator('hal-devices-form [data-board-id="neopixel"]')
        await expect(row).toBeVisible()
        await expect(row.locator('[data-field="pinCount"]')).toHaveValue('24')
        const vpinStart = Number(await row.locator('[data-field="vpinStart"]').inputValue())
        await expect(row).toContainText(`Uses VPins ${vpinStart}–${vpinStart + 23}`)

        // Editing the count in the row updates the VPin range shown.
        await row.locator('[data-field="pinCount"]').fill('512')
        await row.locator('[data-field="pinCount"]').blur()
        await expect(row).toContainText(`Uses VPins ${vpinStart}–${vpinStart + 511}`)

        await openAutomationRaw(page)
        const editor = page.locator('automation-editor div.monaco-editor')
        await expect(editor).toContainText('HAL(board=neopixel, label="Platform lights")')
        await expect(editor).toContainText(`HAL(NeoPixel, ${vpinStart}, 512, NEO_GRB, 0x61)`)
    })

    test('a NeoPixel signal picks a pixel on a NeoPixel driver and writes NEOPIXEL_SIGNAL with its colours', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage
        await openAccessoriesTab(page)
        await addPca9685(page)
        await page.locator('hal-devices-form select').first().selectOption({ label: 'NeoPixel Driver' })
        await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
        const dialog = page.getByTestId('hal-board-add-dialog')
        await dialog.locator('[data-field="add-label"]').fill('Signal pixels')
        await dialog.getByRole('button', { name: 'Create' }).click()
        const neoRow = page.locator('hal-devices-form [data-board-id="neopixel"]')
        await expect(neoRow).toBeVisible()
        const pixelStart = Number(await neoRow.locator('[data-field="vpinStart"]').inputValue())

        await page.getByText('Signals', { exact: true }).first().click()
        await page.getByRole('button', { name: 'Add Signal' }).click()
        const row = page.getByTestId('signal-row')

        // The plain Pins kind still lists every board (LED signals on expander outputs are common).
        const pinSource = row.locator('vpin-picker').first().locator('[data-field="pin-source"]')
        await expect(pinSource.locator('option', { hasText: 'PCA9685' })).toHaveCount(1)

        // Strict aliases is on by default — name the signal before any other edit can commit. The
        // alias then follows the signal's id through the kind change and the pixel pick below.
        await expect(row.getByTestId('alias-warning-dot')).toBeVisible()
        const aliasInput = row.locator('alias-picker input')
        await aliasInput.fill('HOME_SIG')
        await aliasInput.blur()
        await expect(row.getByTestId('alias-warning-dot')).toHaveCount(0)

        await row.locator('select').first().selectOption({ label: 'NeoPixel (one pixel, 3 colours)' })
        const pixel = row.getByTestId('neopixel-signal-pixel')
        await expect(pixel).toBeVisible()
        // Defaults to the first free pixel on the driver; only NeoPixel drivers are offered.
        const pixelSource = pixel.locator('[data-field="pin-source"]')
        await expect(pixelSource.locator('option', { hasText: 'Signal pixels' })).toHaveCount(1)
        await expect(pixelSource.locator('option', { hasText: 'PCA9685' })).toHaveCount(0)
        await pixel.locator('[data-field="pin-channel"]').selectOption({ label: 'Ch 3' })

        // The Kind select keeps showing NeoPixel (it used to fall back to "Pins"), and the fixed
        // aspect colours aren't shown at all.
        await expect(row.locator('[data-field="kind"]')).toHaveValue('NEOPIXEL')
        await expect(row.locator('[data-aspect]')).toHaveCount(0)

        // Initial defaults to Red; the custom-colour picker only appears for "Custom colour".
        const initial = row.locator('[data-field="initialState"]')
        await expect(initial).toHaveValue('RED')
        const picker = row.getByTestId('neopixel-colour-picker')
        await expect(picker).toHaveCount(0)
        await initial.selectOption({ label: 'Custom colour' })
        const preview = picker.locator('.e-split-preview')
        await expect(preview).toHaveCSS('background-color', 'rgb(255, 255, 255)') // starts White
        await picker.locator('.e-dropdown-btn').click()
        const yellowTile = page.locator('.e-colorpicker-popup.e-popup-open .e-tile[title="Yellow"]')
        await yellowTile.waitFor({ state: 'visible', timeout: 5_000 })
        await yellowTile.click()
        await expect(preview).toHaveCSS('background-color', 'rgb(255, 255, 0)')
        await page.keyboard.press('Escape')

        await page.getByRole('button', { name: 'Raw' }).first().click()
        await expect(page.locator('signals-editor div.monaco-editor'))
            .toContainText(`NEOPIXEL_SIGNAL(${pixelStart + 2}, 0xFF0000, 0xFF6400, 0x00FF00)`)

        // The initial aspect lands in myStartup.h's managed AUTOSTART block.
        await page.getByText('Startup', { exact: true }).first().click()
        await page.locator('startup-editor').getByRole('button', { name: 'Raw' }).click()
        const startup = page.locator('startup-editor div.monaco-editor')
        await expect(startup).toContainText('DCC-Rail-Commander Signal Defaults')
        // Named by its alias, like turnout defaults.
        await expect(startup).toContainText('NEOPIXEL(HOME_SIG, 255, 255, 0)')

        // The alias was carried along to the chosen pixel.
        await page.getByText('Aliases', { exact: true }).first().click()
        await page.locator('aliases-editor').getByRole('button', { name: 'Raw' }).click()
        await expect(page.locator('aliases-editor div.monaco-editor')).toContainText(`ALIAS(HOME_SIG, ${pixelStart + 2})`)
    })

    test('with Strict aliases on, a new NeoPixel signal can be set up before it has an alias, without losing anything', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage
        await openAccessoriesTab(page)
        await page.locator('hal-devices-form select').first().selectOption({ label: 'NeoPixel Driver' })
        await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
        await page.getByTestId('hal-board-add-dialog').getByRole('button', { name: 'Create' }).click()
        const pixelStart = Number(await page.locator('hal-devices-form [data-board-id="neopixel"] [data-field="vpinStart"]').inputValue())

        await page.getByText('Signals', { exact: true }).first().click()
        const row = page.getByTestId('signal-row')
        const pixel = row.getByTestId('neopixel-signal-pixel')
        const channel = pixel.locator('[data-field="pin-channel"]')
        const initial = row.locator('[data-field="initialState"]')

        const description = row.locator('input[placeholder="Description"]')
        const aliasRequired = row.getByTestId('alias-warning-dot')
        for (const [n, expectedChannel] of [[1, 'Ch 1'], [2, 'Ch 2']] as const) {
            await page.getByRole('button', { name: 'Add Signal' }).click()
            // No alias yet: each new NeoPixel signal still takes the next free pixel...
            await row.locator('select').first().selectOption({ label: 'NeoPixel (one pixel, 3 colours)' })
            await expect(pixel).toBeVisible()
            await expect(channel).toHaveValue(expectedChannel)

            // ...and nothing typed before the alias is thrown away; the row just says it's required.
            await description.fill(`Signal number ${n}`)
            await description.blur()
            await initial.selectOption({ label: 'Green' })
            await expect(description).toHaveValue(`Signal number ${n}`)
            await expect(initial).toHaveValue('GREEN')
            await expect(aliasRequired).toBeVisible()

            const aliasInput = row.locator('alias-picker input')
            await aliasInput.fill(`SIG_${n}`)
            await aliasInput.blur()
            await expect(aliasRequired).toHaveCount(0)
            await expect(description).toHaveValue(`Signal number ${n}`)
        }

        // Re-opening a NeoPixel signal from the tree renders its row afresh: the Kind select must
        // still say NeoPixel (it used to fall back to its first option, "Pins").
        const treeItem = (name: string) => page.locator('signals-editor [data-testid="tree-item"]', { hasText: name })
        await treeItem('Signal number 1').click()
        await expect(description).toHaveValue('Signal number 1')
        await expect(row.locator('[data-field="kind"]')).toHaveValue('NEOPIXEL')
        await treeItem('Signal number 2').click()
        await expect(description).toHaveValue('Signal number 2')
        await expect(row.locator('[data-field="kind"]')).toHaveValue('NEOPIXEL')

        // Once named, re-pointing works and the alias follows the pixel.
        await channel.selectOption({ label: 'Ch 9' })
        await page.getByRole('button', { name: 'Raw' }).first().click()
        const raw = page.locator('signals-editor div.monaco-editor')
        await expect(raw).toContainText('Signal number 1')
        await expect(raw).toContainText(`NEOPIXEL_SIGNAL(${pixelStart}, 0xFF0000, 0xFF6400, 0x00FF00)`)
        await expect(raw).toContainText(`NEOPIXEL_SIGNAL(${pixelStart + 8}, 0xFF0000, 0xFF6400, 0x00FF00)`)
        await page.getByText('Aliases', { exact: true }).first().click()
        await page.locator('aliases-editor').getByRole('button', { name: 'Raw' }).click()
        const aliases = page.locator('aliases-editor div.monaco-editor')
        await expect(aliases).toContainText(`ALIAS(SIG_1, ${pixelStart})`)
        await expect(aliases).toContainText(`ALIAS(SIG_2, ${pixelStart + 8})`)
    })
})

/** Adds a PCA9685 board (defaults to address 0x40, VPin 100) and returns once its row is visible. */
async function addPca9685(page: import('@playwright/test').Page) {
    await page.locator('hal-devices-form select').first().selectOption({ label: 'PCA9685' })
    await page.locator('hal-devices-form').getByRole('button', { name: 'Add Board' }).click()
    await page.getByTestId('hal-board-add-dialog').getByRole('button', { name: 'Create' }).click()
    const deviceRow = page.locator('hal-devices-form [data-board-id="pca9685_sh"]')
    await expect(deviceRow).toBeVisible()
    return deviceRow
}

/** Adds a new (always-SERVO) turnout, picks the given board's channel 1 in the pin-select popup, then saves calibration unchanged. */
async function addTurnoutOnBoardChannel(page: import('@playwright/test').Page, boardOptionLabel: string) {
    await page.getByText('Turnouts', { exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Visual' })).toBeVisible()
    await page.getByTitle('Add new turnout').click()

    // Turnout-kind picker (turnout-type-dialog.ts) shows first, defaulting to Servo —
    // accept the default to get to the pin picker.
    const typeDialog = page.getByRole('dialog')
    await expect(typeDialog.getByRole('heading', { name: 'New Turnout' })).toBeVisible()
    await typeDialog.getByRole('button', { name: 'Continue' }).click()

    const pinDialog = page.getByRole('dialog')
    await expect(pinDialog.getByText('Select Pin', { exact: true })).toBeVisible()
    await pinDialog.locator('[data-field="pin-source"]').selectOption({ label: boardOptionLabel })
    await pinDialog.getByRole('button', { name: 'Continue' }).click()

    await expect(pinDialog.getByText('Calibrate Servo', { exact: true })).toBeVisible()
    await pinDialog.getByRole('button', { name: 'Save' }).click()
    await expect(pinDialog).not.toBeVisible()
}

test.describe('Accessories — free-entry I2C address field', () => {
    test('accepts a hex address, generates it in the HAL() line, and reverts an out-of-range entry', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage

        await openAccessoriesTab(page)
        const deviceRow = await addPca9685(page)

        const addressField = deviceRow.locator('[data-field="address"]')
        await expect(addressField).toHaveValue('0x40')

        // Typing another in-range hex address commits on blur.
        await addressField.fill('0x41')
        await addressField.blur()
        await expect(addressField).toHaveValue('0x41')

        await openAutomationRaw(page)
        await expect(page.locator('automation-editor div.monaco-editor')).toContainText('HAL(PCA9685, 100, 16, 0x41)')

        // Out-of-range entry (PCA9685 range is 0x40-0x7f) is rejected and reverts to the last valid value.
        await openAccessoriesTab(page)
        const deviceRowAgain = page.locator('hal-devices-form [data-board-id="pca9685_sh"]')
        const addressFieldAgain = deviceRowAgain.locator('[data-field="address"]')
        await addressFieldAgain.fill('0x99')
        await addressFieldAgain.blur()
        await expect(addressFieldAgain).toHaveValue('0x41')
    })
})

test.describe('Accessories — VPin conflicts with consumers', () => {
    test('a turnout using a HAL board\'s own channel does not trigger a false VPin overlap warning', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage

        await openAccessoriesTab(page)
        const deviceRow = await addPca9685(page)
        await expect(deviceRow.locator('[data-field="vpinStart"]')).toHaveValue('100')

        // Channel 1 of a board starting at VPin 100 is VPin 100 itself.
        await addTurnoutOnBoardChannel(page, 'PCA9685')

        // Back on Accessories, the board's own row must show no conflict warning —
        // the new turnout is legitimately consuming one of its own channels.
        await openAccessoriesTab(page)
        await expect(
            page.locator('hal-devices-form [data-board-id="pca9685_sh"]', { hasText: 'VPin range overlaps' }),
        ).toHaveCount(0)
    })

    test('a turnout on a HAL board channel shows the board (not Direct MCU pin) as soon as it is added', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage

        await openAccessoriesTab(page)
        await addPca9685(page)

        await addTurnoutOnBoardChannel(page, 'PCA9685')

        // The newly-added turnout is auto-selected right after Save — this is
        // its very first render, which is exactly where the picker previously
        // fell back to showing "Direct MCU pin" instead of the board.
        const pinSourceSelect = page.locator('#turnout-splitter [data-field="pin-source"]')
        await expect(pinSourceSelect).not.toHaveValue('Direct MCU pin')
    })

    test('switching to another turnout and back still shows the board on the pin picker', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage

        await openAccessoriesTab(page)
        await addPca9685(page)

        await addTurnoutOnBoardChannel(page, 'PCA9685')

        const pinSourceSelect = page.locator('#turnout-splitter [data-field="pin-source"]')

        // Select a different (seeded, Direct-pin) turnout, then switch back —
        // this reuses the same picker instance (both are SERVO turnouts) and
        // re-derives its source/channel from the newly-bound value.
        await page.locator('#turnout-treeview li.e-list-item').filter({ hasText: 'Main Line Junction' }).first().locator('.e-fullrow').first().click()
        await expect(pinSourceSelect).toHaveValue('Direct MCU pin')

        await page.locator('#turnout-treeview li.e-list-item').filter({ hasText: 'New Turnout' }).first().locator('.e-fullrow').first().click()
        await expect(pinSourceSelect).not.toHaveValue('Direct MCU pin')
    })
})

test.describe('Accessories — scrolling', () => {
    test('the board list scrolls when it is taller than the panel', async ({ csb1StackedPage }) => {
        const page = csb1StackedPage
        await openAccessoriesTab(page)
        for (let i = 0; i < 8; i++) await addPca9685(page).catch(() => undefined)
        const scroller = page.getByTestId('accessories-scroll')
        const overflows = await scroller.evaluate(el => el.scrollHeight > el.clientHeight)
        expect(overflows).toBe(true)
        await scroller.evaluate(el => { el.scrollTop = el.scrollHeight })
        expect(await scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    })
})
