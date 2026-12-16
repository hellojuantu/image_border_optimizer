const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

const limit = 50
for (const {nudges, command: [nudge, step]} of cartesian({
    nudges: [limit, limit + 1],
    command: [['ArrowRight', 1], ['Shift+ArrowRight', 10]],
})) {
    test(`${nudges} ${nudge} nudges evict rectangle creation and allow exactly ${limit} undos and redos`, async t => {
        const page = await editor(t)
        const undo = page.getByRole('button', {name: 'Undo', exact: true})
        const redo = page.getByRole('button', {name: 'Redo', exact: true})

        await page.keyboard.press('r')
        await drag(page, [350, 180], [460, 260])
        const [rectangle] = (await boardPanel(page)).layers
        assert.equal(rectangle.type, 'rect')

        async function expectOffset(count) {
            assert.deepEqual((await boardPanel(page)).layers, [{...rectangle, x: rectangle.x + count * step}])
        }

        await undo.click()
        assert.deepEqual((await boardPanel(page)).layers, [])
        await redo.click()
        await expectOffset(0)
        await page.locator('.canvas-objects button').press('Space')
        for (let i = 0; i < nudges; i++) {
            await page.keyboard.press(nudge)
        }

        await expectOffset(nudges)

        for (const [key, button, before, after] of [
            ['z', undo, nudges - limit + 1, nudges - limit],
            ['y', redo, nudges - 1, nudges],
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
}
