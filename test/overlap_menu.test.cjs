const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

test('right-clicking an overlap keeps a selected lower layer and its menu actions', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [320, 180], [520, 380])
    await page.keyboard.press('o')
    await drag(page, [400, 170], [600, 370])
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.mouse.click(350, 255)
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await page.mouse.click(455, 275, {button: 'right'})
    await page.getByRole('menuitem', {name: 'Move up'}).waitFor()
    await page.keyboard.press('Escape')
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])

    await page.mouse.click(555, 275, {button: 'right'})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
})

test('the hollow interior of a selected rectangle does not intercept another layer’s menu', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 180], [520, 380])
    await page.keyboard.press('o')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [400, 170], [600, 370])
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.mouse.click(320, 255)
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await page.mouse.click(455, 275, {button: 'right'})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
})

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
