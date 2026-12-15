const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

for (const {shapeTool: [key, type], dragSize: [width, height]} of cartesian({
    shapeTool: [['o', 'circle'], ['d', 'diamond']],
    dragSize: [[120, 60], [60, 120]],
})) {
    test(`Shift constrains a ${width} × ${height} drag to a 120 × 120 ${type}`, async t => {
        const page = await editor(t)
        await page.keyboard.press(key)
        await page.keyboard.down('Shift')
        await drag(page, [320, 140], [320 + width, 140 + height])
        await page.keyboard.up('Shift')

        const [shape] = (await boardPanel(page)).layers
        assert.deepEqual([shape.type, shape.w, shape.h], [type, 120, 120])
    })
}

for (const {gap: [distance, bound], end} of cartesian({
    gap: [[10, true], [14, true], [15, false]],
    end: ['to', 'from'],
})) {
    test(`an arrow with its ${end} endpoint ${distance}px outside a box ${bound ? 'follows it' : 'stays put'} when moved`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [700, 160], [800, 240])
        await page.keyboard.press('a')
        const forward = end === 'to'
        const other = forward ? 'from' : 'to'
        const [start, finish] = forward ? [350, 700 - distance] : [700 - distance, 350]
        await drag(page, [start, 200], [finish, 200])
        await drag(page, [750, 160], [850, 160])

        const [arrow, box] = (await boardPanel(page)).layers
        assert.equal(box.x, 800)
        assert.deepEqual([arrow[other + 'X'], arrow[other + 'Y']], [350, 200])
        assert.equal(arrow[end + 'Binding']?.nodeId, bound ? box.nodeId : undefined)
        assert.deepEqual([arrow[end + 'X'], arrow[end + 'Y']], [bound ? box.x - 6 : 700 - distance, 200])
    })
}

for (const {horizontal: [x, left, width], vertical: [y, top, height]} of cartesian({
    horizontal: [[450, 340, 110], [250, 250, 90]],
    vertical: [[295, 200, 95], [120, 120, 80]],
})) {
    test(`returning to the starting vertical axis keeps the last nonempty rectangle [${x}, ${y}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.mouse.move(340, 200)
        await page.mouse.down()
        await page.mouse.move(x, y)
        await page.mouse.move(340, 355)
        await page.mouse.up()
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').textContent(), 'Rectangle')
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [left, top, width, height])
    })
}
