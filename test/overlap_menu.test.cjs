const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

for (const {filled, upper} of cartesian({
    filled: [true, false],
    upper: [{key: 'o', name: 'Ellipse'}, {key: 'd', name: 'Diamond'}],
})) {
    test(`right-clicking a ${filled ? 'filled' : 'hollow'} selected rectangle beneath ${upper.name} targets the painted layer`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        if (filled) {
            await page.getByRole('button', {name: 'Fill Sky'}).click()
        }

        await drag(page, [320, 180], [520, 380])
        await page.keyboard.press(upper.key)
        if (!filled) {
            await page.getByRole('button', {name: 'Fill Sky'}).click()
        }

        await drag(page, [400, 170], [600, 370])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(filled ? 350 : 320, 255)
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await page.mouse.click(455, 275, {button: 'right'})
        if (filled) {
            await page.getByRole('menuitem', {name: 'Move up'}).waitFor()
            await page.keyboard.press('Escape')
            assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
            await page.mouse.click(555, 275, {button: 'right'})
        }

        assert.deepEqual(await selected.allInnerTexts(), [upper.name])
    })
}

test('a context menu event cannot interrupt drawing or panning', async t => {
    const page = await editor(t)
    const checkSuppressed = async selector => {
        const native = await page.locator(selector).evaluate(node => node.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            button: 2,
            buttons: 3,
            clientX: 420,
            clientY: 260,
        })))

        assert.equal(native, false)
        assert.equal(await page.getByRole('menu').count(), 0)
    }

    await page.keyboard.press('r')
    await page.mouse.move(320, 180)
    await page.mouse.down()
    await page.mouse.move(420, 260)
    await checkSuppressed('#id-canvas')
    await page.mouse.move(520, 300)
    await page.mouse.up()
    const [{w, h}] = (await boardPanel(page)).layers
    assert.deepEqual([w, h], [200, 120])

    await page.keyboard.down('Space')
    await page.mouse.move(380, 240)
    await page.mouse.down()
    await page.mouse.move(420, 260)
    await checkSuppressed('#id-canvas-area')
    await page.mouse.up()
    await page.keyboard.up('Space')
    await page.mouse.click(420, 260, {button: 'right'})
    await page.getByRole('menu', {name: 'Layer actions'}).waitFor()
})
