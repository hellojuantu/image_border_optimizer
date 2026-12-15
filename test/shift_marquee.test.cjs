const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

for (const {horizontal, vertical} of cartesian({
    horizontal: [
        {start: 280, far: 720, middle: 492, near: 308, retained: 'Rectangle'},
        {start: 720, far: 280, middle: 508, near: 692, retained: 'Diamond'},
    ],
    vertical: [[150, 340], [340, 150]],
})) {
    const {start, far, middle, near, retained} = horizontal
    const [fromY, toY] = vertical
    test(`Shift adds to the latest marquee preview from (${start}, ${fromY}) to (${far}, ${toY}) until released`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 200], [450, 300])
        await page.keyboard.press('d')
        await drag(page, [550, 200], [650, 300])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.move(start, fromY)
        await page.mouse.down()
        await page.mouse.move(far, toY)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
        await page.keyboard.down('Shift')
        await page.mouse.move(500, toY)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
        await page.keyboard.up('Shift')
        await page.mouse.move(middle, toY)
        assert.deepEqual(await selected.allInnerTexts(), [retained])
        await page.keyboard.down('Shift')
        await page.mouse.move(near, toY)
        assert.deepEqual(await selected.allInnerTexts(), [retained])
        await page.mouse.move(far, toY)
        await page.mouse.move(near, toY)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
    })
}

for (const {vertical, outside} of cartesian({
    vertical: [[150, 300], [300, 150]],
    outside: [{key: 'o', name: 'Ellipse'}, {key: 'l', name: 'Line'}],
})) {
    const [fromY, toY] = vertical
    test(`Shift marquee stays within the edited group until Select all exits the group [${fromY} to ${toY}, ${outside.name}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [420, 260])
        await page.keyboard.press('d')
        await drag(page, [500, 180], [600, 260])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press(outside.key)
        await drag(page, [680, 180], [780, 260])
        await page.mouse.dblclick(320, 220)

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await page.keyboard.down('Shift')
        await page.mouse.move(460, fromY)
        await page.mouse.down()
        await page.mouse.move(810, toY)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
        await page.keyboard.up('Shift')
        await page.mouse.move(800, toY)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.down('Shift')
        await page.mouse.move(480, toY)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.press('Control+a')
        assert.deepEqual(await selected.allInnerTexts(), [outside.name, 'Diamond', 'Rectangle'])
    })
}

for (const {shape, reverse} of cartesian({
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
    reverse: [false, true],
})) {
    test(`half-turn keeps exact marquee edges on a wide ${shape.name} [reverse=${reverse}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [310, 160], [1030, 260])
        await drag(page, [670, 136], [670, 310])
        await page.keyboard.press('Escape')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const marquee = top => {
            const start = [290, top], end = [1050, 285]
            return reverse ? drag(page, end, start) : drag(page, start, end)
        }

        await marquee(161)
        assert.deepEqual(await selected.allInnerTexts(), [])
        await marquee(160)
        assert.deepEqual(await selected.allInnerTexts(), [shape.name])
    })
}
