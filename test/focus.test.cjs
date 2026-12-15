const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function style(locator) {
    return locator.evaluate(element => {
        const {outlineStyle, borderColor, boxShadow, backgroundColor, color} = getComputedStyle(element)
        return {outlineStyle, borderColor, boxShadow, backgroundColor, color}
    })
}

async function checkFieldFocus(input) {
    await input.waitFor()
    const focused = await style(input)
    await input.press('Tab')
    const idle = await style(input)
    assert.equal(focused.backgroundColor, idle.backgroundColor)
    assert.notEqual(focused.borderColor, idle.borderColor)
    return focused
}

const colorSchemes = ['light', 'dark']

for (const {colorScheme, tool} of cartesian({
    colorScheme: colorSchemes,
    tool: ['r', 'o'],
})) {
    test(`${colorScheme} keeps the board clear until a tool or selection needs the right inspector [${tool}]`, async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        const inspector = page.locator('.attr-container')
        assert.ok(await inspector.isHidden())
        await page.keyboard.press(tool)
        await drag(page, [330, 210], [450, 320])
        const box = await inspector.boundingBox()
        assert.equal(box.x + box.width, page.viewportSize().width - 16)
        assert.equal(await page.locator('[data-panel=canvases], .canvas-panel').count(), 0)
        await page.keyboard.press('Escape')
        assert.ok(await inspector.isHidden())
    })
}

for (const {colorScheme, entry} of cartesian({
    colorScheme: colorSchemes,
    entry: [{key: 'ArrowDown', command: 'in'}, {key: 'ArrowUp', command: 'reset'}],
})) {
    test(`${colorScheme} returns focus after Escape and highlights the font stepper as a unit [${entry.key}]`, async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        await page.keyboard.press('r')
        await drag(page, [330, 210], [450, 320])
        await page.getByTitle('Minimap').click()
        const zoom = page.locator('[data-zoom-menu]')
        const idle = await style(zoom)
        await zoom.press(entry.key)
        await page.locator(`[data-zoom=${entry.command}]:focus`).waitFor()
        await page.keyboard.press('Escape')
        assert.ok(await zoom.evaluate(button => button === document.activeElement))
        assert.deepEqual(await style(zoom), idle)
        await page.keyboard.press('Tab')
        assert.ok(await page.locator('[data-minimap]:focus').isVisible())
        await page.keyboard.press('Shift+Tab')
        assert.notEqual((await style(zoom)).backgroundColor, idle.backgroundColor)
        for (const control of ['[data-minimap]', '[data-history=undo]', '.menu-trigger', '.tools [data-icon=select]']) {
            const button = page.locator(control)
            await button.focus()
            assert.equal((await style(button)).outlineStyle, 'none')
        }

        await page.keyboard.press('t')
        const size = page.getByLabel('Font size', {exact: true})
        const stepper = page.locator('.font-stepper')
        const before = await style(size)
        const idleStepper = await style(stepper)
        await size.click()
        const focused = await style(size)
        assert.equal(focused.backgroundColor, 'rgba(0, 0, 0, 0)')
        assert.notEqual((await style(stepper)).outlineStyle, idleStepper.outlineStyle)
        assert.equal(focused.outlineStyle, 'none')
        assert.equal(focused.borderColor, before.borderColor)
        assert.equal(focused.boxShadow, before.boxShadow)
    })
}

for (const {colorScheme, control} of cartesian({
    colorScheme: colorSchemes,
    control: ['Stroke color', 'Fill'],
})) {
    test(`${colorScheme} ${control} HEX focus and sampling keep a continuous field background`, async t => {
        const page = await editor(t, null, {colorScheme})
        await page.keyboard.press('r')
        await page.getByRole('button', {name: control, exact: true}).click()
        const field = page.locator('.hex-input')
        const input = page.getByLabel('Hex color')
        const dropper = page.getByRole('button', {name: 'Pick color from canvas'})
        const idle = await style(field)
        await input.click()
        await input.selectText()
        const focused = await style(field)
        assert.equal((await style(input)).backgroundColor, 'rgba(0, 0, 0, 0)')
        assert.equal(focused.backgroundColor, idle.backgroundColor)
        assert.notEqual(focused.borderColor, idle.borderColor)
        await dropper.hover()
        assert.equal((await style(dropper)).backgroundColor, 'rgba(0, 0, 0, 0)')
        await input.press('Tab')
        assert.ok(await dropper.evaluate(node => node === document.activeElement))
        assert.equal((await style(dropper)).backgroundColor, 'rgba(0, 0, 0, 0)')
        assert.notEqual((await style(dropper)).outlineStyle, 'none')

        await input.fill('bad')
        assert.equal(await input.getAttribute('aria-invalid'), 'true')
        assert.notEqual((await style(field)).borderColor, focused.borderColor)
        await input.fill('1e1e1e')
        assert.equal((await style(field)).borderColor, focused.borderColor)
    })
}

for (const {colorScheme, width} of cartesian({
    colorScheme: colorSchemes,
    width: [390, 700],
})) {
    test(`${colorScheme} link and search fields keep their fill on focus and zoom frames the percent sign [${width}px]`, async t => {
        const page = await editor(t, null, {colorScheme})
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.getByRole('button', {name: 'Add link'}).click()
        const url = page.getByLabel('URL', {exact: true})
        const focused = await checkFieldFocus(url)
        await url.fill('bad')
        await url.press('Enter')
        assert.notEqual((await style(url)).borderColor, focused.borderColor)
        await page.getByRole('button', {name: 'Cancel'}).click()
        await page.keyboard.press('Control+f')
        await checkFieldFocus(page.getByRole('searchbox'))

        await page.keyboard.press('Escape')
        await page.setViewportSize({width, height: 844})
        const zoom = page.getByLabel('Zoom percentage')
        await zoom.focus()
        assert.equal((await style(zoom)).backgroundColor, 'rgba(0, 0, 0, 0)')
        assert.notEqual((await style(page.locator('#zoom-options label'))).outlineStyle, 'none')
    })
}
