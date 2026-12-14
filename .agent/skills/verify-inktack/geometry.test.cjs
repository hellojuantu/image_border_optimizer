const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

for (const [key, type] of [['o', 'circle'], ['d', 'diamond']]) {
    test('Shift constrains a 120 × 60 drag to a 120 × 120 ' + type, async t => {
        const page = await editor(t)
        await page.keyboard.press(key)
        await page.keyboard.down('Shift')
        await drag(page, [320, 140], [440, 200])
        await page.keyboard.up('Shift')

        const [shape] = (await boardPanel(page)).layers
        assert.deepEqual([shape.type, shape.w, shape.h], [type, 120, 120])
    })
}

for (const [distance, bound] of [[10, true], [14, true], [15, false]]) {
    test(`an arrow dropped ${distance}px outside a box ${bound ? 'follows it' : 'stays put'} when moved`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [700, 160], [800, 240])
        await page.keyboard.press('a')
        await drag(page, [350, 200], [700 - distance, 200])
        await drag(page, [750, 160], [850, 160])

        const [arrow, box] = (await boardPanel(page)).layers
        assert.equal(box.x, 800)
        assert.deepEqual([arrow.fromX, arrow.fromY], [350, 200])
        assert.equal(arrow.toBinding?.nodeId, bound ? box.nodeId : undefined)
        assert.deepEqual([arrow.toX, arrow.toY], [bound ? box.x - 6 : 700 - distance, 200])
    })
}

test('returning to the starting vertical axis keeps the last nonempty rectangle', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.mouse.move(340, 200)
    await page.mouse.down()
    await page.mouse.move(450, 295)
    await page.mouse.move(340, 355)
    await page.mouse.up()
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').textContent(), 'Rectangle')
    const [box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y, box.w, box.h], [340, 200, 110, 95])
})
