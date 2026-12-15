const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

for (const {axis, left} of cartesian({axis: ['horizontal', 'vertical'], left: [208, 209]})) {
    test(`a straight arrow across a thin diamond stays on the rectangle focus after a one-pixel move [${axis}, ${left}]`, async t => {
        const page = await editor(t, null, {viewport: {width: 1280, height: 1050}})
        const point = (x, y) => axis === 'horizontal' ? [x, y] : [y + 200, x]
        await page.keyboard.press('d')
        await drag(page, point(300, 240), point(700, 260))
        await page.keyboard.press('r')
        await drag(page, point(800, 190), point(920, 310))
        await page.keyboard.press('a')
        await drag(page, point(705, 250), point(795, 250))
        const [initial] = (await boardPanel(page)).layers
        await drag(page, point(860, 190), point(left + 60, 198))
        const [before] = (await boardPanel(page)).layers
        assert.deepEqual([before.toX, before.toY], point(left, 258))
        await drag(page, point(left + 60, 198), point(left + 60, 199), 1)
        const [after] = (await boardPanel(page)).layers
        assert.deepEqual([after.toX, after.toY], point(left, 259))
        assert.deepEqual(after.fromBinding, initial.fromBinding)
        assert.deepEqual(after.toBinding, initial.toBinding)
    })
}

for (const {axis, end} of cartesian({axis: ['horizontal', 'vertical'], end: ['from', 'to']})) {
    test(`a stretched diamond keeps the nearest edge when an exterior focus aligns with the free end [${axis}, ${end}]`, async t => {
        const page = await editor(t, null, {viewport: {width: 1280, height: 950}})
        const point = (x, y) => axis === 'horizontal' ? [x, y] : [y, x]
        await page.keyboard.press('d')
        await drag(page, point(300, 300), point(700, 320))
        await page.keyboard.press('a')
        const focus = point(580, 290)
        const free = point(850, 290)
        await drag(page, end === 'from' ? focus : free, end === 'from' ? free : focus)
        const [initial] = (await boardPanel(page)).layers
        await page.locator('.canvas-objects button').nth(1).press('Space')
        await drag(page, point(700, 320), point(700, 520))
        await page.keyboard.press('Escape')
        await drag(page, point(500, 520), point(500, 619))
        const [before] = (await boardPanel(page)).layers
        await page.keyboard.press('Escape')
        await drag(page, point(500, 619), point(500, 620), 1)
        const [after] = (await boardPanel(page)).layers
        assert.deepEqual(after[end + 'Binding'], initial[end + 'Binding'])
        const [x, y] = point(517.86, 402.98)
        assert.ok(Math.abs(after[end + 'X'] - x) < 0.01)
        assert.ok(Math.abs(after[end + 'Y'] - y) < 0.01)
        const [dx, dy] = point(0, 1)
        assert.ok(Math.abs(after[end + 'X'] - before[end + 'X'] - dx) < 0.01)
        assert.ok(Math.abs(after[end + 'Y'] - before[end + 'Y'] - dy) < 0.01)
    })
}

for (const {end, move} of cartesian({
    end: ['from', 'to'],
    move: [{x: 530, entry: [595.39, 362.12]}, {x: 535, entry: [598.35, 360.04]}],
})) {
    test(`an outside focus uses the entry edge when a diamond covers the free end [${end}, ${move.x}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await drag(page, [300, 200], [500, 400])
        await page.keyboard.press('a')
        const focus = [460, 245]
        const free = [610, 395]
        await drag(page, end === 'from' ? focus : free, end === 'from' ? free : focus)
        await drag(page, [400, 400], [move.x, 505])
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow[end + 'Binding'].mode, 'orbit')
        assert.ok(Math.abs(arrow[end + 'X'] - move.entry[0]) < 0.01)
        assert.ok(Math.abs(arrow[end + 'Y'] - move.entry[1]) < 0.01)
    })
}
