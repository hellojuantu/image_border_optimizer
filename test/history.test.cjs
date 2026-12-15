const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {zoomPercent, editor, zoomAction, drag, command} = require('../test-support/editor.cjs')

async function rectangle(page) {
    await page.getByTitle('Rectangle', {exact: true}).click()
    await drag(page, [350, 180], [460, 260])
    await page.locator('.canvas-objects button').first().waitFor()
}

test('one gesture is one edit, zoom stays put and branching discards redo', async t => {
    const page = await editor(t)
    const layers = page.locator('.canvas-objects button')
    const undo = page.getByTitle('Undo')
    const redo = page.getByTitle('Redo')
    assert.ok(await undo.isDisabled())
    await rectangle(page)
    await zoomAction(page, 'Zoom in')
    const zoom = await zoomPercent(page)
    await undo.click()
    assert.equal(await layers.count(), 0)
    assert.ok(await undo.isDisabled())
    assert.equal(await zoomPercent(page), zoom)
    await redo.click()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+z')
    assert.equal(await layers.count(), 0)
    await page.keyboard.press('Control+Shift+z')
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await command(page, 'Clear')
    await page.keyboard.press('Meta+z')
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await page.getByTitle('Ellipse', {exact: true}).click()
    await drag(page, [440, 300], [580, 370])
    assert.ok(await redo.isDisabled())
    assert.deepEqual(await layers.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await undo.click()
    await page.reload()
    await layers.first().waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    assert.ok(await undo.isDisabled())
})

test('text entry and property typing each produce one history entry', async t => {
    const page = await editor(t)
    await page.getByTitle('Text', {exact: true}).click()
    await page.locator('#id-canvas').click({position: {x: 340, y: 170}})
    await page.locator('#id-text').pressSequentially('Caption')
    await page.getByTitle('Select', {exact: true}).click()
    const layers = page.locator('.canvas-objects button')
    assert.deepEqual(await layers.allInnerTexts(), ['Caption'])
    await layers.first().press('Space')
    const size = page.getByLabel('Font size', {exact: true})
    const original = await size.inputValue()
    await size.selectText()
    await size.pressSequentially('42')
    assert.equal(await size.inputValue(), '42')
    await size.press('Control+z')
    assert.equal(await layers.count(), 1)
    await size.fill('36')
    await page.getByTitle('Undo').click()
    await layers.first().press('Space')
    assert.equal(await size.inputValue(), original)
    await page.keyboard.press('Control+z')
    assert.equal(await layers.count(), 0)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await layers.allInnerTexts(), ['Caption'])
})

for (const {modifier, redo} of cartesian({
    modifier: ['Control', 'Meta'],
    redo: [
        {key: 'y', shiftKey: false},
        {key: 'z', shiftKey: true},
    ],
})) {
    const shortcut = redo.shiftKey ? 'Shift+z' : 'y'
    test(`rapid ${modifier}+z and ${modifier}+${shortcut} reuse decoded images and preserve layer order`, async t => {
        const page = await editor(t)
        await rectangle(page)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').nth(1).waitFor()
        await page.evaluate(({modifier, redo}) => {
            HTMLImageElement.prototype.decode = () => {
                throw new Error('History should reuse the original decoded image')
            }

            const keys = {ctrlKey: modifier === 'Control', metaKey: modifier === 'Meta', bubbles: true}
            const undoKey = {key: 'z'}
            for (const action of [undoKey, undoKey, redo, redo]) {
                document.body.dispatchEvent(new KeyboardEvent('keydown', {...keys, ...action}))
            }
        }, {modifier, redo})

        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['tile.png', 'Rectangle'])
        await page.keyboard.press(`${modifier}+z`)
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

test('history works in memory when browser storage is unavailable', async t => {
    const page = await editor(t, () => Object.defineProperty(window, 'indexedDB', {value: undefined}))
    await rectangle(page)
    await page.getByTitle('Undo').click()
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
    await page.getByTitle('Redo').click()
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('panning is independent of undo and keeps the hand tool active', async t => {
    const page = await editor(t)
    await rectangle(page)
    const hand = page.getByTitle('Hand', {exact: true})
    await hand.click()
    await drag(page, [380, 200], [460, 280])
    await page.getByTitle('Undo').click()
    assert.equal(await hand.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
    await page.getByTitle('Redo').click()
    await page.waitForFunction(() => {
        const ctx = document.querySelector('#id-canvas').getContext('2d')
        return ctx.getImageData(431, 300, 1, 1).data[3] && !ctx.getImageData(351, 220, 1, 1).data[3]
    })
})
