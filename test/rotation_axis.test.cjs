const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel, setWidth} = require('../test-support/editor.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {tool, grouped, turn, reverse, width} of cartesian({
    tool: ['a', 'l'],
    grouped: [true, false],
    turn: [1, -1],
    reverse: [true, false],
    width: [1, 4],
})) {
    test(`rotation ignores stroke and arrow wings [${tool}, group=${grouped}, ${turn * 90}°, reverse=${reverse}, ${width}px]`, async t => {
        const page = await editor(t)
        if (grouped) {
            await page.keyboard.press('r')
            await drag(page, [300, 200], [400, 360])
        }

        await page.keyboard.press(tool)
        await setWidth(page, width)
        const left = [460, 280], right = [780, 288]
        await drag(page, reverse ? right : left, reverse ? left : right)
        if (grouped) {
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }

        const before = (await boardPanel(page)).layers
        const cx = grouped ? 540 : 620
        const cy = grouped ? 280 : 284
        const handleY = grouped ? 176 : 252
        await page.keyboard.down('Shift')
        await drag(page, [cx, handleY], [cx + turn * 95, cy])
        await page.keyboard.up('Shift')
        const [line] = (await boardPanel(page)).layers
        for (const end of ['from', 'to']) {
            const x = before[0][end + 'X'], y = before[0][end + 'Y']
            assert.ok(Math.abs(line[end + 'X'] - (cx - turn * (y - cy))) < 1e-8)
            assert.ok(Math.abs(line[end + 'Y'] - (cy + turn * (x - cx))) < 1e-8)
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}
