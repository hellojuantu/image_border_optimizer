const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

test('50 nudges evict rectangle creation and can all be undone and redone', async t => {
    const page = await editor(t)
    const undo = page.getByRole('button', {name: 'Undo', exact: true})
    const redo = page.getByRole('button', {name: 'Redo', exact: true})
    const limit = 50

    await page.keyboard.press('r')
    await drag(page, [350, 180], [460, 260])
    const [rectangle] = (await boardPanel(page)).layers
    assert.equal(rectangle.type, 'rect')

    async function expectOffset(dx) {
        assert.deepEqual((await boardPanel(page)).layers, [{...rectangle, x: rectangle.x + dx}])
    }

    await undo.click()
    assert.deepEqual((await boardPanel(page)).layers, [])
    await redo.click()
    await expectOffset(0)
    await page.locator('.canvas-objects button').press('Space')
    for (let i = 0; i < limit; i++) {
        await page.keyboard.press('ArrowRight')
    }

    await expectOffset(limit)

    for (const [key, button, before, after] of [
        ['z', undo, 1, 0],
        ['y', redo, limit - 1, limit],
    ]) {
        await page.keyboard.down('Control')
        for (let i = 0; i < limit - 1; i++) {
            await page.keyboard.press(key)
        }

        await page.keyboard.up('Control')
        await expectOffset(before)
        assert.ok(await button.isEnabled())
        await page.keyboard.press('Control+' + key)
        assert.ok(await button.isDisabled())
        await expectOffset(after)
        await page.keyboard.press('Control+' + key)
        await expectOffset(after)
    }
})
