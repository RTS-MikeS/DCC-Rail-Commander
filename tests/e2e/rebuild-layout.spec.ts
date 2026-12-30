/**
 * Rebuilds a whole real-world layout (tests/e2e/layouts/mw-railroad) through the GUI alone,
 * starting from "New Device", then compares the saved files with the originals. Covers the paths a
 * single-feature spec rarely reaches: many boards, nested virtual turnouts, shared roster function
 * lists, folders, and hand-shaped event handlers.
 *
 * Differences that have no effect on firmware are normalised away — see the comparison helpers at
 * the bottom. The layout's WiFi credentials are placeholders.
 *
 * Run: pnpm test:e2e --grep "Rebuild layout"
 */

import { readFileSync } from 'fs'
import { join } from 'path'
import type { Locator, Page } from '@playwright/test'
import { test, expect, cleanupDir, enterEditMode } from './fixtures'

const LAYOUT = join(__dirname, 'layouts', 'mw-railroad')

// ── The layout ──────────────────────────────────────────────────────────────

/** [board id, name, hex address, pixel count]. Added in this order, so VPins run from 100. */
const BOARDS: [string, string, string, number?][] = [
    ['pca9685_sh', 'Turnouts 1', '0x40'],
    ['rt_dcd_16', 'Block Sensor 1', '0x20'],
    ['pca9685_sh', 'Turnouts 2', '0x41'],
    ['pca9555_sh', 'Sensors 1', '0x21'],
    ['pca9555_sh', 'PCA9555', '0x22'],
    ['neopixel', 'NeoPixel Driver', '0x60', 100],
]

interface TurnoutSpec {
    id: number
    alias: string
    /** Servo only. */
    pin?: number
    closed?: number
    thrown?: number
    profile?: 'Slow' | 'Instant'
    /** Omitted = "Hidden from throttles". */
    description?: string
    comment?: string
    startThrown?: boolean
    virtual?: boolean
}

const servo = (id: number, pin: number, thrown: number, closed: number, alias: string, extra: Partial<TurnoutSpec> = {}): TurnoutSpec =>
    ({ id, pin, thrown, closed, alias, profile: 'Slow', ...extra })

const TURNOUTS: TurnoutSpec[] = [
    servo(1, 100, 270, 340, 'North_Siding', { description: 'Station Siding North' }),
    servo(2, 101, 300, 371, 'yard_reverse_crossover_1', { comment: 'yard_reverse_crossover_1' }),
    servo(3, 102, 280, 320, 'yard_reverse_crossover_2', { comment: 'yard_reverse_crossover_2' }),
    servo(4, 103, 275, 330, 'NY_Reverse', { description: 'NY reverse' }),
    servo(5, 104, 340, 280, 'WY_1', { description: 'WY 1', startThrown: true }),
    servo(6, 105, 335, 270, 'Reverse_Loop', { description: 'Reverse Loop' }),
    servo(8, 106, 299, 378, 'Reverse_Loop_Entry', { description: 'Reverse Loop Entry', comment: 'Entry off the mainline', startThrown: true }),
    servo(7, 105, 335, 270, 'Reverse_Loop_Instant', { profile: 'Instant', comment: 'Reverse Loop Instant' }),
    servo(9, 106, 299, 378, 'Reverse_Loop_Entry_Instant', { profile: 'Instant', comment: 'Reverse Loop Entry Instant', startThrown: true }),
    servo(10, 104, 340, 280, 'WY_1_Instant', { profile: 'Instant', startThrown: true }),
    servo(11, 100, 270, 340, 'Station_Siding_North_Instant', { profile: 'Instant' }),
    servo(12, 107, 400, 261, 'station_crossover_1_1'),
    servo(13, 108, 277, 409, 'station_crossover_1_2'),
    servo(15, 109, 406, 336, 'station_crossover_1_3', { comment: 'crossover_1_3' }),
    servo(16, 110, 331, 414, 'station_crossover_1_4', { comment: 'crossover_1_4' }),
    servo(18, 111, 320, 400, 'rear_yard_crossover_1'),
    servo(20, 112, 400, 320, 'rear_yard_crossover_2'),
    servo(21, 113, 400, 320, 'rear_yard_crossover_3'),
    servo(22, 114, 345, 400, 'rear_yard_crossover_4'),
    { id: 14, alias: 'crossover_1', description: 'Station Crossover', virtual: true },
    { id: 17, alias: 'yard_reverse_crossover', description: 'Yard Reverse Crossover', comment: 'Yard reverse crossover', virtual: true },
    { id: 19, alias: 'rear_yard_crossover', description: 'Rear Yard Crossover', virtual: true },
]

/** Virtual parent → children, in the order their CLOSE/THROW lines appear in its handlers. */
const NESTING: [number, number[]][] = [
    [14, [12, 13, 15, 16]],
    [17, [3, 2]],
    [19, [18, 20, 21, 22]],
]

/** [VPin, description, alias] */
const SENSORS: [number, string, string][] = [
    [116, 'Reverse loop turnout diverging approach sensor', 'ReverseLoop_Diverging'],
    [117, 'Reverse loop turnout through approach sensor', 'ReverseLoop_Through'],
    [120, 'Inner Loop Main Reverse Loop entry', 'InnerLoopWest'],
    [121, 'Inner Loop Main  yard approach', 'InnerLoopNorth'],
    [128, 'North Siding turnout through approach', 'North_Siding_Main_Turnout'],
    [129, 'North siding turnout diverging approach', 'North_Siding_Diverging_Turnout'],
    [148, "Toggle 'Station Crossover' button", 'Crossover_Station_Toggle'],
]

const SIGNAL_FOLDER = 'Turnout Control indicators'
/** [pixel VPin, description, alias] — all NeoPixel, default colours, starting Green. */
const SIGNALS: [number, string, string][] = [
    [180, 'Station Crossover', 'station_crossover'],
    [181, 'Rear Yard Crossover', 'rear_yard_crossover_status'],
]

// Function lists exactly as they appear in myRoster.h: "/" separates, "*" is momentary, empty = no function.
const LOKSOUND5 = 'Lights/Bell/Airhorn/*Coupler/Dyn Brake///Squeal/Sound/Drive Hold/Loco Brake/Radiator/Dimmer//Handbrake/Isolation Switch/Air Dryers/Auto Brake/Sanding Valve/Short Air Let Off/Compressor/Air Dryer/Cab Door/Engine Compart Doors/Reverser Center/ Shutters/Notch Up/Notch Down/Notch logic/Auto Brake Emergency/Auto Brake/Sound Fader'
const ALC_42 = 'Headlights/Bell/Horn/*Short Horn/*Whoosh/Train Brake/Prime Mover Ignition/Headlight Dimmer/Mute/Dynamic Brakes/*Notch Up/*Notch Down/*Coupler Close/*Coupler Release/Brake Release/Traction Motor Blower/Momentum/*Crew Alert/Random Whoosh/*Grade-Crossing Quill/*Forward Quill/*Reverse Quill/Stop Horn/Rotate Horn/Windshield Wipers/*Departing Announcement/*Arriving Announcement'
const ES44AC = 'Lights/Bell/Airhorn/*Short Horn/Dyn Brake/RPM + Startup/RPM-  Shutdown/Dimmer/Mute/Grade Crossing/Straight-to-Eight/Train Brake/Brake Select/Coupler/Switching Mode/Handbrake/HEP Mode/Fuel Loading/General Service/Straigh-to-idel/Auxillary HEP Gen/Sander Valve/Cab Chatter/All Aboard/Light 1/Cab Light/Light 2/Light 3/Light 4'

interface LocoSpec {
    address: number
    name: string
    alias: string
    folder: string
    functions?: string
    comment?: string
    /** Name of a shared function list; `of` = clone this earlier loco rather than type the list again. */
    shared?: { macro: string; friendlyName?: string }
    cloneOf?: number
}

const LOCOS: LocoSpec[] = [
    { address: 1, name: 'Thomas', alias: 'thomas', folder: 'Steam', functions: '//Whistle/*Short Whistle/Blowdown////Mute', comment: 'F2/F3/F4/F8' },
    { address: 6211, name: 'CSX GP40 #6211', alias: 'csx_6211', folder: 'Diesel/CSX', functions: LOKSOUND5, comment: 'Bachman with ESU LokSound 5', shared: { macro: 'LokSound5' } },
    { address: 801, name: 'CSX SD80MAC #801', alias: 'csx_801', folder: 'Diesel/CSX', comment: 'Kato with ESU LokSound 5', cloneOf: 6211 },
    { address: 301, name: 'Amtrak Charger ALC-42 #301', alias: 'amtrack_301', folder: 'Diesel/Amtrak', functions: ALC_42, comment: 'TCS WOWSound', shared: { macro: 'AMTRAK_CHARGER_ALC_42' } },
    { address: 305, name: 'Amtrak Charger ALC-42 #305', alias: 'amtrak_305', folder: 'Diesel/Amtrak', comment: 'TCS WOWSound', cloneOf: 301 },
    { address: 53, name: 'B&O E8/9 #53', alias: 'b_o_53', folder: 'Diesel', functions: 'Lights', comment: 'Motor control only with lights. Lights currently don\'t work' },
    { address: 6262, name: 'Penn Central SD40 #6262', alias: 'penn_cent_6262', folder: 'Diesel', functions: 'Lights/Bell/Horn/*Short Horn/Dynamic Brakes///Dimmer/Mute///Brake Set//Couple or Uncouple/Momentum Drive/////////All Aboard///Notch Up/ Notch Down' },
    { address: 1601, name: 'C&0 Allegheny #1601', alias: 'c_o_1601', folder: 'Steam', functions: 'Lights/Bell/Air Horn/Coupler/Coast Mode/Fader/Disable Brake Squeal/Shunting Mode/Drive Sounds/Heavy Load/Independent Brake/Coal Shoveling/Dimmer/Curve Squeal/Air Pump/Slow Spitter Valve/Injector/Auto Brakes/Dumping Ash/Blowdown/Safety Valve/Sanding Valve/Dumping/Dynamo/Stoker/Water Refill' },
    { address: 1869, name: ' CSX #1869, C&O Heritage Paint', alias: 'csx_1869', folder: 'Diesel/CSX', functions: ES44AC, comment: 'Tsunami 2', shared: { macro: 'CSX_1869_C_O_HERITAGE_PAINT_F', friendlyName: 'Tsunami 2 GE ES44AC' } },
    { address: 1973, name: 'CSX #1973, Chessie System Heritage Paint', alias: 'csx_1973', folder: 'Diesel/CSX', comment: 'Tsunami 2', cloneOf: 1869 },
    { address: 611, name: 'N&W 611', alias: 'n_w_611', folder: 'Steam', functions: 'Headlights/Bell/Whistle/Steam/Coast Mode/Class Lights/Cab Light/Water REfill/Sounds/Heavy Load/Independent Brake/Grade Crossing/Disable Brake Squeal/Coupler Crank/Air Pump variable/Air pump slow/Injector/Auto Brakes/Ash Dump/Blowdown/Safety Valve/Curve Squeal/Rod Clank Off/Oil Headlight/Stoker/Sanding Valve////Sound Fader', comment: 'N&W 611' },
    { address: 1000, name: 'Amtrak Switcher', alias: 'Amtrak_Switcher', folder: 'Diesel/Amtrak', functions: 'Light/Bell/Horn/*Short Horn/Dynamic Brakes/*RPM +/*RPM -//Mute/*Grade Crossing/Straight to 8/Brake Squeal/Brake Select/*Couple & Uncouple/Half-speed & momentum override/Handbrake Set/Head End Power Mode/Fuel Loading/General Service/*Straight to Idle/Aux HEP Generator/Sander Valve/Cab Chatter/*All Aboard' },
]

/** [id, description, alias, body blocks] */
const ROUTES: [number, string, string, BlockStep[]][] = [
    [1, 'Yard Reverse', 'yard_reverse', [['THROW', 'yard_reverse_crossover'], ['THROW', 'NY_Reverse'], ['CLOSE', 'WY_1']]],
    [2, 'Standard Loop', 'standard_loop', [['THROW', 'WY_1'], ['THROW', 'Reverse_Loop_Entry'], ['CLOSE', 'NY_Reverse']]],
]

// ── GUI helpers ─────────────────────────────────────────────────────────────

/** A block to add: its command, then the value for each of its fields in order. */
type BlockStep = [string, ...(string | number)[]]

/** Palette category and flyout label of each block used here. */
const BLOCKS: Record<string, { category: string; label: string }> = {
    THROW: { category: 'Turnouts', label: 'Throw turnout' },
    CLOSE: { category: 'Turnouts', label: 'Close turnout' },
    TOGGLE_TURNOUT: { category: 'Turnouts', label: 'Toggle turnout' },
    RED: { category: 'Signals', label: 'Signal red' },
    GREEN: { category: 'Signals', label: 'Signal green' },
    BLINK: { category: 'Output', label: 'Blink pin' },
    DELAY: { category: 'Control', label: 'Delay' },
    PRINT: { category: 'Messages', label: 'Print diagnostic message' },
}

const workspaceBlocks = (page: Page): Locator =>
    page.locator('[data-testid="canvas-viewport"] svg.blocklySvg .blocklyBlockCanvas .blocklyBlock').filter({ visible: true })

/** Drags a block from the palette so it lands directly under the block at `after` (0 = the hat). */
async function insertBlock(page: Page, command: string, after: number): Promise<void> {
    const { category, label } = BLOCKS[command]
    await page.getByTestId('exrail-palette').getByRole('button', { name: category, exact: true }).click()
    const source = page.locator('.blocklyFlyout .blocklyDraggable').filter({ hasText: label }).first()
    await expect(source).toBeVisible()
    const flyout = (await page.locator('.blocklyFlyout').filter({ visible: true }).first().boundingBox())!
    let from = (await source.boundingBox())!
    for (let i = 0; i < 20 && from.y + 20 > flyout.y + flyout.height; i++) {
        await page.mouse.move(flyout.x + flyout.width / 2, flyout.y + flyout.height / 2)
        await page.mouse.wheel(0, 150)
        await page.waitForTimeout(100)
        from = (await source.boundingBox())!
    }
    const count = await workspaceBlocks(page).count()
    const above = (await workspaceBlocks(page).nth(after).locator(':scope > path.blocklyPath').boundingBox())!
    await page.mouse.move(from.x + 12, from.y + 8)
    await page.mouse.down()
    await page.mouse.move(above.x + 12, above.y + above.height + 8, { steps: 12 })
    await page.mouse.up()
    await expect(workspaceBlocks(page)).toHaveCount(count + 1)
}

/** Fills the fields of the block at `index`, left to right. */
async function setFields(page: Page, index: number, values: (string | number)[]): Promise<void> {
    for (let f = 0; f < values.length; f++) {
        const field = workspaceBlocks(page).nth(index).locator('g.blocklyEditableField').nth(f)
        const value = String(values[f])
        if (((await field.textContent()) ?? '').replace(/\u00a0/g, ' ').replace('▾', '').trim() === value) continue
        await field.click()
        const input = page.locator('.blocklyHtmlInput')
        const menuItem = page.locator('.blocklyMenuItem').filter({ hasText: new RegExp(`^${value}(\\s|$)`) }).first()
        await expect(input.or(menuItem).first()).toBeVisible()
        if (await input.isVisible()) {
            await input.fill(value)
            await input.press('Enter')
        } else {
            await menuItem.click()
        }
    }
}

/** Inserts `steps` as consecutive blocks below the block at `after`, then returns the canvas output. */
async function addBlocks(page: Page, after: number, steps: BlockStep[]): Promise<void> {
    for (const [i, [command, ...values]] of steps.entries()) {
        await insertBlock(page, command, after + i)
        await setFields(page, after + i + 1, values)
    }
}

async function fillAndBlur(input: Locator, value: string): Promise<void> {
    await input.fill(value)
    await input.blur()
}

async function openSection(page: Page, name: string): Promise<void> {
    await page.getByText(name, { exact: true }).first().click()
}

/** Creates `path` (each segment inside the one before) in a FolderTreePanel editor and leaves it selected. */
async function createTreeFolder(page: Page, editor: string, name: string): Promise<void> {
    await page.locator(editor).getByTestId('new-folder').click()
    await submitTextDialog(page, name)
}

async function submitTextDialog(page: Page, value: string): Promise<void> {
    const input = page.getByTestId('text-input-dialog').getByRole('textbox')
    await input.fill(value)
    await input.press('Enter')
    await expect(page.getByTestId('text-input-dialog')).toHaveCount(0)
}

async function drag(page: Page, source: Locator, target: Locator): Promise<void> {
    await source.scrollIntoViewIfNeeded()
    const s = (await source.boundingBox())!
    const t = (await target.boundingBox())!
    await page.mouse.move(s.x + 40, s.y + s.height / 2)
    await page.mouse.down()
    await page.mouse.move(s.x + 40, s.y + s.height / 2 - 8, { steps: 4 })
    await page.mouse.move(t.x + 40, t.y + t.height / 2, { steps: 10 })
    await page.mouse.up()
    await page.waitForTimeout(300)
}

// ── Build steps ─────────────────────────────────────────────────────────────

async function createDevice(page: Page): Promise<void> {
    const next = () => page.getByRole('button', { name: 'Next' }).click()
    await page.getByText('New Device', { exact: true }).click()
    await page.locator('button', { hasText: 'EX-CSB1' }).first().click()
    await next()
    await expect(page.locator('au-dialog-container').getByRole('combobox').first()).toBeVisible({ timeout: 60_000 })
    await next()

    await expect(page.getByText('Set up WiFi for this EX-CSB1.')).toBeVisible({ timeout: 30_000 })
    await page.getByLabel('Station (join existing network)').check()
    await page.getByTestId('wizard-wifi-ssid').fill('TestNetwork')
    await page.locator('label', { hasText: 'Password' }).locator('xpath=following-sibling::div[1]//input').fill('test-password')
    await next()

    await expect(page.getByText('Hardware settings for this EX-CSB1')).toBeVisible()
    await page.getByText('This EX-CSB1 has a stacked motor shield').click()
    await next()

    // Track dropdowns: [0] startup power, then mode/power pairs for A–D.
    const form = page.locator('track-manager-form')
    await expect(form.getByText('Track D', { exact: true })).toBeVisible()
    const pick = async (ddl: number, option: string) => {
        await form.locator('.e-ddl').nth(ddl).click()
        await page.waitForTimeout(300)
        await page.locator('.e-popup-open li.e-list-item').filter({ hasText: new RegExp(`^${option.replace(/[()]/g, '\\$&')}$`) }).click()
        await page.waitForTimeout(300)
    }
    await pick(0, 'All tracks on (POWERON)')
    await pick(3, 'MAIN_AUTO')
    await next()

    await page.getByTestId('wizard-device-nickname').fill('M&W Railroad')
    await page.getByRole('button', { name: 'Finish' }).click()
    await expect(page.getByTestId('nav-general-wifi')).toBeVisible({ timeout: 60_000 })
}

async function addBoards(page: Page): Promise<void> {
    await page.getByTestId('nav-accessories').click()
    const form = page.locator('hal-devices-form')
    for (const [boardId, name, address, pixels] of BOARDS) {
        await form.locator('select').first().selectOption(boardId)
        await form.getByRole('button', { name: 'Add Board' }).click()
        const dialog = page.getByTestId('hal-board-add-dialog')
        await dialog.locator('[data-field="add-label"]').fill(name)
        const addr = dialog.locator('[data-field="add-address"]')
        if (await addr.evaluate((el) => el.tagName === 'SELECT')) await addr.selectOption({ label: address })
        else await addr.fill(address)
        if (pixels) await dialog.locator('[data-field="add-pinCount"]').fill(String(pixels))
        await dialog.getByRole('button', { name: 'Create' }).click()
        await expect(dialog).toHaveCount(0)
    }
}

/** Picks a VPin in any <vpin-picker>: the board whose range holds it, then the channel. */
async function pickVpin(picker: Locator, vpin: number): Promise<void> {
    const ranges = [['Turnouts 1', 100, 16], ['Block Sensor 1', 116, 16], ['Turnouts 2', 132, 16], ['Sensors 1', 148, 16], ['PCA9555', 164, 16], ['NeoPixel Driver', 180, 100]] as const
    const [board, start] = ranges.find(([, s, n]) => vpin >= s && vpin < s + n)!
    await picker.locator('[data-field="pin-source"]').selectOption({ label: board })
    await picker.locator('[data-field="pin-channel"]').selectOption({ label: `Ch ${vpin - start + 1}` })
}

async function addTurnouts(page: Page): Promise<void> {
    await openSection(page, 'Turnouts')
    const editor = page.locator('turnout-editor')
    const field = (label: string) => editor.locator(`label:text-is("${label}") + input`).filter({ visible: true })
    const kinds = { servo: 'Servo motor driven', virtual: 'No hardware — driven entirely' }

    for (const t of TURNOUTS) {
        await test.step(`turnout ${t.id} ${t.alias}`, async () => {
            // A new turnout goes under a selected virtual one, so step off it first.
            if (t.virtual) await editor.locator('li[data-uid="t:0"] > .e-fullrow').click()
            await editor.getByTitle('Add new turnout').click()
            await page.getByText(t.virtual ? kinds.virtual : kinds.servo).click()
            await page.getByRole('button', { name: 'Continue' }).click()

            if (!t.virtual) {
                // The pin prompt only offers free channels; several turnouts here deliberately share
                // a servo (a Slow and an Instant entry), so take the offered pin and set it afterwards.
                await expect(page.getByRole('heading', { name: 'New Turnout' }).or(page.locator('vpin-picker')).first()).toBeVisible()
                await page.getByRole('button', { name: 'Continue' }).click()
                await expect(page.getByText('Calibrate Servo')).toBeVisible()
                const position = (label: string) => page.locator(`label:text-is("${label}") + * input, label:text-is("${label}") ~ * input`).filter({ visible: true }).first()
                await fillAndBlur(position('Closed position'), String(t.closed))
                await fillAndBlur(position('Thrown position'), String(t.thrown))
                await page.locator('select', { has: page.locator('option:text-is("Instant")') }).last().selectOption({ label: t.profile! })
                await page.getByRole('button', { name: 'Save', exact: true }).last().click()
                await expect(page.getByText('Calibrate Servo')).toHaveCount(0)
            }

            await fillAndBlur(field('Alias'), t.alias)
            await fillAndBlur(field('ID'), String(t.id))
            if (!t.virtual) await pickVpin(editor.locator('vpin-picker').filter({ visible: true }), t.pin!)
            if (t.description) await fillAndBlur(field('Description'), t.description)
            else await editor.getByLabel('Hidden from throttles').filter({ visible: true }).check()
            if (t.comment) await fillAndBlur(field('Comment'), t.comment)
            if (t.startThrown) await editor.locator('label:text-is("Default State") + select').filter({ visible: true }).selectOption({ label: 'THROWN' })
        })
    }
}

async function nestUnderVirtualTurnouts(page: Page): Promise<void> {
    await openSection(page, 'Turnouts')
    const editor = page.locator('turnout-editor')
    const row = (id: number) => editor.locator(`li[data-uid="t:${TURNOUTS.findIndex((t) => t.id === id)}"] > .e-fullrow`)
    for (const [parent, children] of NESTING) {
        for (const child of children) await drag(page, row(child), row(parent))
    }
}

async function addSensors(page: Page): Promise<void> {
    await openSection(page, 'Sensors')
    const editor = page.locator('sensors-editor')
    for (const [pin, description, alias] of SENSORS) {
        await editor.getByTestId('tree-add-item').click()
        const row = editor.getByTestId('sensor-row')
        await pickVpin(row.locator('vpin-picker'), pin)
        await fillAndBlur(row.getByPlaceholder('Optional alias'), alias)
        await fillAndBlur(row.getByPlaceholder('Description'), description)
    }
}

async function addSignals(page: Page): Promise<void> {
    await openSection(page, 'Signals')
    const editor = page.locator('signals-editor')
    await createTreeFolder(page, 'signals-editor', SIGNAL_FOLDER)
    for (const [pixel, description, alias] of SIGNALS) {
        await editor.getByTestId('tree-add-item').click()
        const row = editor.getByTestId('signal-row')
        await row.locator('[data-field="kind"]').selectOption('NEOPIXEL')
        await pickVpin(row.getByTestId('neopixel-signal-pixel').locator('vpin-picker'), pixel)
        await row.locator('[data-field="initialState"]').selectOption('GREEN')
        await fillAndBlur(row.getByPlaceholder('Description'), description)
        await fillAndBlur(row.getByTestId('signal-alias').locator('input'), alias)
    }
}

async function addRoster(page: Page): Promise<void> {
    await openSection(page, 'Roster')
    const editor = page.locator('roster-editor')
    const tree = editor.locator('#roster-treeview')
    const field = (label: string) => editor.locator(`label:text-is("${label}") ~ input, label:text-is("${label}") ~ div input`).filter({ visible: true }).first()
    const folderRow = (name: string) => tree.locator('li', { has: page.getByText(name, { exact: true }) }).last().locator('> .e-fullrow')
    const made = new Set<string>()

    async function dragToRoot(row: Locator): Promise<void> {
        const s = (await row.boundingBox())!
        await page.mouse.move(s.x + 40, s.y + s.height / 2)
        await page.mouse.down()
        await page.mouse.move(s.x + 40, s.y + s.height / 2 - 8, { steps: 4 })
        const t = (await editor.getByTestId('roster-root-drop').boundingBox())!
        await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 10 })
        await page.mouse.up()
        await page.waitForTimeout(500)
    }

    async function selectFolder(path: string): Promise<void> {
        const parts = path.split('/')
        for (let i = 0; i < parts.length; i++) {
            const sub = parts.slice(0, i + 1).join('/')
            if (made.has(sub)) continue
            if (i === 0) {
                await editor.getByTitle('New folder').click()
            } else {
                await folderRow(parts[i - 1]).click({ button: 'right' })
                await page.getByRole('menuitem', { name: 'New Folder…' }).click()
            }
            await submitTextDialog(page, parts[i])
            // "New folder" nests inside whatever folder is selected, so a later top-level one has to
            // be dragged back out.
            if (i === 0 && made.size > 0) await dragToRoot(folderRow(parts[0]))
            made.add(sub)
        }
        await folderRow(parts[parts.length - 1]).click()
    }

    for (const loco of LOCOS) {
        await test.step(`loco ${loco.address}`, async () => {
            const source = LOCOS.find((l) => l.address === loco.cloneOf)
            if (source) {
                // Found by searching, the way you would in a long roster.
                const search = editor.getByPlaceholder(/Search name/)
                await search.fill(source.name.trim())
                await tree.locator('li').filter({ hasText: source.name.trim() }).last().locator('> .e-fullrow').click({ button: 'right' })
                await page.getByRole('menuitem', { name: 'Clone' }).click()
                await search.fill('')
                // Cloning a loco with an inline list moves both into a shared group, which starts
                // collapsed. Left on the original's form, what is typed next would overwrite it.
                const closed = tree.locator('.e-icon-expandable').filter({ visible: true })
                while (await closed.count()) await closed.first().click()
                await tree.locator('li').filter({ hasText: '(copy)' }).last().locator('> .e-fullrow').click()
            } else {
                await selectFolder(loco.folder)
                await editor.getByTitle('Add new roster entry').click()
                await expect(field('DCC Address'), `adding loco ${loco.address} opens its form`).toBeVisible()
            }
            await fillAndBlur(field('DCC Address'), String(loco.address))
            await fillAndBlur(field('Alias'), loco.alias)
            await fillAndBlur(field('Name'), loco.name)
            if (loco.comment) await fillAndBlur(field('Comment'), loco.comment)

            if (source) return
            for (const fn of loco.functions!.split('/')) {
                if (fn === '') {
                    await editor.getByLabel('No Fn').filter({ visible: true }).check()
                    await editor.getByTitle('Add function').filter({ visible: true }).click()
                } else {
                    const input = editor.getByPlaceholder('New function name').filter({ visible: true })
                    await input.fill(fn)
                    await input.press('Enter')
                }
            }
        })

        // Turn the list into a named shared one as soon as its clone exists.
        const owner = LOCOS.find((l) => l.address === loco.cloneOf)
        if (owner) {
            await test.step(`shared list ${owner.shared!.macro}`, async () => {
                await editor.getByRole('button', { name: '→ Edit function list' }).click()
                await editor.getByRole('button', { name: 'Edit', exact: true }).filter({ visible: true }).click()
                await editor.locator('span:text-is("#define") + input').filter({ visible: true }).fill(owner.shared!.macro)
                await editor.getByRole('button', { name: 'Save', exact: true }).click()
                if (owner.shared!.friendlyName) await fillAndBlur(editor.getByPlaceholder(/Optional display name/), owner.shared!.friendlyName)
            })
        }
    }
}

async function addRoutes(page: Page): Promise<void> {
    await openSection(page, 'Routes')
    const editor = page.locator('routes-editor')
    for (const [id, description, alias, body] of ROUTES) {
        await test.step(`route ${id}`, async () => {
            await editor.getByTestId('tree-add-item').click()
            await enterEditMode(page)
            await fillAndBlur(editor.getByLabel('Route description'), description)
            // The hat block's own fields are ID then Alias.
            await setFields(page, 0, [id, alias])
            await addBlocks(page, 0, body)
        })
    }
}

async function addEventHandlers(page: Page): Promise<void> {
    await openSection(page, 'Event Handlers')
    const editor = page.locator('event-handlers-editor')
    const items = editor.getByTestId('tree-item')
    const folder = (name: string) => editor.getByTestId('folder-row').filter({ hasText: name })

    async function addHandler(folderName: string, hat: string, sensorOrTurnout: string, name: string, body: BlockStep[], comment?: string) {
        await test.step(`${hat}(${sensorOrTurnout})`, async () => {
            await folder(folderName).click()
            await editor.getByTestId('tree-add-item').click()
            const dialog = page.getByTestId('add-event-handler-dialog')
            await dialog.getByTestId('add-handler-select').selectOption(hat)
            await dialog.getByTestId('add-handler-confirm').click()
            await expect(dialog).toHaveCount(0)
            await enterEditMode(page)
            await setFields(page, 0, [sensorOrTurnout])
            await addBlocks(page, 0, body)
            await fillAndBlur(editor.getByLabel('Event handler name'), name)
            if (comment) await fillAndBlur(editor.getByLabel('Event handler comment'), comment)
        })
    }

    for (const name of ['Auto Turnout Actions', 'Station Crossover', 'Yard Reverse Crossover', 'Yard Crossover', 'Console']) {
        // The folder button nests inside the selected folder; the menu on empty space doesn't.
        const nav = editor.locator('nav[aria-label="Event Handlers"]')
        // Its own top padding is the only spot certain not to be a row.
        await nav.click({ button: 'right', position: { x: 20, y: 2 } })
        await page.getByRole('menuitem', { name: 'New Folder…' }).click()
        await submitTextDialog(page, name)
    }
    await createTreeFolder(page, 'event-handlers-editor', 'Buttons') // inside Console, still selected

    const auto = 'Auto Turnout Actions'
    await addHandler(auto, 'ONSENSORACTIVE', 'InnerLoopWest', "Throw 'Reverse Loop Entry'", [['THROW', 'Reverse_Loop_Entry_Instant']])
    await addHandler(auto, 'ONSENSORACTIVE', 'InnerLoopNorth', "Throw 'WY_1'", [['THROW', 'WY_1_Instant']])
    await addHandler(auto, 'ONSENSORACTIVE', 'North_Siding_Main_Turnout', "Close 'Siding North'", [['CLOSE', 'Station_Siding_North_Instant']])
    await addHandler(auto, 'ONSENSORACTIVE', 'North_Siding_Diverging_Turnout', "Throw 'Siding North'", [['THROW', 'Station_Siding_North_Instant']])
    await addHandler('Buttons', 'ONBUTTON', 'Crossover_Station_Toggle', 'Station Crossover toggle',
        [['PRINT', 'button pressed with 2 second delay'], ['TOGGLE_TURNOUT', 'crossover_1'], ['DELAY', 2000], ['PRINT', 'Post  delay']],
        'Toggle Station Crossover')
    await addHandler(auto, 'ONSENSOR', 'ReverseLoop_Diverging', 'Auto reverse loop (diverging track approach)',
        [['THROW', 'Reverse_Loop_Instant'], ['CLOSE', 'Reverse_Loop_Entry_Instant']])
    await addHandler(auto, 'ONSENSOR', 'ReverseLoop_Through', 'Auto reverse loop (through track approach)',
        [['CLOSE', 'Reverse_Loop_Entry_Instant'], ['CLOSE', 'Reverse_Loop_Instant']])

    // ── The handlers nesting the turnouts already created ──────────────────
    // They hold the CLOSE/THROW lines; file them, name them and add the signal/delay blocks around those.
    async function finishGenerated(header: string, folderName: string, name: string, childCount: number, before: BlockStep[], after: BlockStep[]) {
        await test.step(header, async () => {
            const item = items.filter({ hasText: header }).first()
            await item.click()
            await enterEditMode(page)
            await addBlocks(page, 0, before)
            await addBlocks(page, before.length + childCount, after)
            await fillAndBlur(editor.getByLabel('Event handler name'), name)
            await drag(page, items.filter({ hasText: name }).first(), folder(folderName))
        })
    }

    const signalled = (colour: 'RED' | 'GREEN', signal: string, pixel: string): [BlockStep[], BlockStep[]] => [
        [[colour, signal], ['BLINK', pixel, 250, 250]],
        [['DELAY', 2000], [colour, signal]],
    ]
    await finishGenerated('On turnout thrown (crossover_1)', 'Station Crossover', 'On Virtual Station Crossover Thrown', 4, ...signalled('RED', 'station_crossover', 'station_crossover'))
    await finishGenerated('On turnout closed (crossover_1)', 'Station Crossover', 'On Virtual Station Crossover Closed', 4, ...signalled('GREEN', 'station_crossover', 'station_crossover'))
    await finishGenerated('On turnout closed (yard_reverse_crossover)', 'Yard Reverse Crossover', 'Yard Crossover Close', 2, [], [])
    await finishGenerated('On turnout thrown (yard_reverse_crossover)', 'Yard Reverse Crossover', 'Yard Crossover Thrown', 2, [], [])
    await finishGenerated('On turnout closed (rear_yard_crossover)', 'Yard Crossover', 'On Virtual Rear Yard Crossover Closed', 4, ...signalled('GREEN', 'rear_yard_crossover_status', 'rear_yard_crossover_status'))
    await finishGenerated('On turnout thrown (rear_yard_crossover)', 'Yard Crossover', 'On Virtual Rear Yard Crossover Thrown', 4, ...signalled('RED', 'rear_yard_crossover_status', 'rear_yard_crossover_status'))
}

// ── Comparison ──────────────────────────────────────────────────────────────

/** Trimmed, non-blank lines with the save timestamp and banner dropped. */
function lines(text: string): string[] {
    return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^\/\/ (=+$|DCC-Rail-Commander v|This file \(|but may be|Last saved:)/.test(l))
}

/** For files where the GUI offers no control over entry order. */
const sorted = (text: string): string[] => lines(text).sort()

/** config.h: only the settings; the original also carries an old device-header comment. */
const defines = (text: string): string[] => lines(text).filter((l) => l.startsWith('#define')).sort()

/** The GUI trims function names, so " Shutters" can only be re-entered as "Shutters". */
const roster = (text: string): string[] => sorted(text).map((l) => l.replace(/\/[ \t]+/g, '/')).sort()

/** Blocks compare as a set (handler order has no effect), without the random `@id`s. */
function handlers(text: string): string[] {
    return text.split(/\r?\n\s*\r?\n|(?<=\nDONE)\r?\n/)
        .map((block) => lines(block).filter((l) => !l.startsWith('// @id:')).join('\n'))
        .filter(Boolean)
        .sort()
}

const COMPARISONS: [string, (text: string) => string[]][] = [
    ['config.h', defines],
    ['myAutomation.h', sorted],
    ['myStartup.h', lines],
    ['myTurnouts.h', sorted],
    ['mySensors.h', lines],
    ['mySignals.h', lines],
    ['myRoster.h', roster],
    ['myRoutes.h', lines],
    ['myEvents.h', handlers],
    ['myAliases.h', sorted],
]

// ── Test ────────────────────────────────────────────────────────────────────

test('Rebuild layout: the M&W Railroad entered through the GUI saves matching files', async ({ onboardingApp, onboardingPage: page }, testInfo) => {
    test.setTimeout(20 * 60_000)
    page.setDefaultTimeout(15_000)
    await onboardingApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1600, 1000))

    let scratchPath = ''
    try {
        await test.step('new EX-CSB1', () => createDevice(page))
        scratchPath = await page.evaluate(async () =>
            ((await (window as any).preferences.get('savedConfigurations')) as { scratchPath: string }[])[0].scratchPath)
        await page.getByTitle('Close panel').click()

        await test.step('accessory boards', () => addBoards(page))
        await test.step('turnouts', () => addTurnouts(page))
        await test.step('sensors', () => addSensors(page))
        await test.step('signals', () => addSignals(page))
        await test.step('roster', () => addRoster(page))
        // Sensors must exist first so their handlers come ahead of the ones nesting generates.
        await test.step('routes', () => addRoutes(page))
        await test.step('nest turnouts and write event handlers', async () => {
            await nestUnderVirtualTurnouts(page)
            await addEventHandlers(page)
        })

        await test.step('save', async () => {
            await page.getByRole('button', { name: 'Save', exact: true }).first().click()
            await page.getByTestId('file-changes-save-button').click()
            await expect(page.getByTestId('file-changes-save-button')).toHaveCount(0)
        })

        for (const [name, normalise] of COMPARISONS) {
            const actual = readFileSync(join(scratchPath, name), 'utf-8')
            await testInfo.attach(name, { body: actual, contentType: 'text/plain' })
            expect.soft(normalise(actual), name).toEqual(normalise(readFileSync(join(LAYOUT, name), 'utf-8')))
        }
    } finally {
        // The wizard puts build folders under the real home directory; don't leave this one there.
        // The app is still running and Windows may hold the folder; a leftover isn't a test failure.
        try { if (scratchPath) cleanupDir(join(scratchPath, '..')) } catch { /* ignore */ }
    }
})

// ── Found while rebuilding the layout ───────────────────────────────────────

test('Rebuild layout: a turnout added under a virtual turnout opens its own form', async ({ workspacePage: page }) => {
    await openSection(page, 'Turnouts')
    const editor = page.locator('turnout-editor')
    const add = async (kind: RegExp) => {
        await editor.getByTitle('Add new turnout').click()
        await page.getByText(kind).click()
        await page.getByRole('button', { name: 'Continue' }).click()
    }
    const id = editor.locator('label:text-is("ID") + input').filter({ visible: true })
    const description = editor.locator('label:text-is("Description") + input').filter({ visible: true })

    await add(/No hardware — driven entirely/)
    await fillAndBlur(description, 'Parent')
    const parentId = await id.inputValue()
    await add(/No hardware — driven entirely/) // lands under the selected parent

    await expect(id).not.toHaveValue(parentId)
})

test('Rebuild layout: a loco added with a nested folder selected opens its own form', async ({ workspacePage: page }) => {
    await openSection(page, 'Roster')
    const editor = page.locator('roster-editor')
    const tree = editor.locator('#roster-treeview')
    await editor.getByTitle('New folder').click()
    await submitTextDialog(page, 'Diesel')
    await tree.locator('li').filter({ hasText: 'Diesel' }).first().locator('> .e-fullrow').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'New Folder…' }).click()
    await submitTextDialog(page, 'CSX')
    await tree.locator('li').filter({ hasText: 'CSX' }).last().locator('> .e-fullrow').click()

    await editor.getByTitle('Add new roster entry').click()

    await expect(editor.locator('label:text-is("DCC Address") ~ input').filter({ visible: true }).first()).toBeVisible()
})

for (const searched of [false, true]) {
    test(`Rebuild layout: cloning a loco ${searched ? 'found by searching ' : ''}leaves the original form`, async ({ workspacePage: page }) => {
        await openSection(page, 'Roster')
        const editor = page.locator('roster-editor')
        if (searched) await editor.getByPlaceholder(/Search name/).fill('Thomas')
        await editor.locator('#roster-treeview li').filter({ hasText: 'Thomas' }).last().locator('> .e-fullrow').click({ button: 'right' })
        await page.getByRole('menuitem', { name: 'Clone' }).click()
        await page.waitForTimeout(1_000)

        // The new shared list is what should be showing.
        await expect(editor.getByPlaceholder(/Optional display name/)).toBeVisible()
    })
}

test('Rebuild layout: a new route given one step still ends in DONE', async ({ workspacePage: page }) => {
    await openSection(page, 'Routes')
    const editor = page.locator('routes-editor')
    await editor.getByTestId('tree-add-item').click()
    await enterEditMode(page)
    await fillAndBlur(editor.getByLabel('Route description'), 'Fall through')
    // Strict aliases (on by default) won't store a route's blocks until it has an alias.
    await setFields(page, 0, [2, 'fall_through'])
    await addBlocks(page, 0, [['THROW', 'Main Line Junction']])
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await page.getByTestId('file-changes-save-button').click()
    await expect(page.getByTestId('file-changes-save-button')).toHaveCount(0)

    const scratch = await page.evaluate(async () =>
        ((await (window as any).preferences.get('savedConfigurations')) as { scratchPath: string }[])[0].scratchPath)
    const route = lines(readFileSync(join(scratch, 'myRoutes.h'), 'utf-8'))
    // Without it EXRAIL runs straight on into whatever follows in the compiled script.
    expect(route.slice(route.findIndex((l) => l.includes('"Fall through"')) + 1)).toContain('DONE')
})

for (const [section, host, file] of [
    ['Routes', 'routes-editor', 'myRoutes.h'],
    ['Sequences', 'sequences-editor', 'mySequences.h'],
    ['Automations', 'automations-editor', 'myAutomations.h'],
]) {
    test(`Rebuild layout: ${section} warns that an alias is needed, then saves the steps already added`, async ({ workspacePage: page }) => {
        await openSection(page, section)
        const editor = page.locator(host)
        await editor.getByTestId('tree-add-item').click()
        const banner = editor.getByTestId('alias-required-banner')
        await expect(banner).toBeVisible()
        await addBlocks(page, 0, [['THROW', 'Main Line Junction']])

        await page.getByRole('button', { name: /^Edit text:/ }).click()
        await page.keyboard.type('late_alias')
        await page.keyboard.press('Enter')
        await expect(banner).toHaveCount(0)

        await page.getByRole('button', { name: 'Save', exact: true }).first().click()
        await page.getByTestId('file-changes-save-button').click()
        await expect(page.getByTestId('file-changes-save-button')).toHaveCount(0)
        const scratch = await page.evaluate(async () =>
            ((await (window as any).preferences.get('savedConfigurations')) as { scratchPath: string }[])[0].scratchPath)
        expect(lines(readFileSync(join(scratch, file), 'utf-8'))).toContain('THROW(200)')
    })
}
