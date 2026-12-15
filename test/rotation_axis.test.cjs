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
        const handleY = await page.locator('#id-canvas').evaluate(async (canvas, cx) => {
            await new Promise(requestAnimationFrame)
            const {data} = canvas.getContext('2d').getImageData(cx, 0, 1, 280)
            for (let offset = 0; offset < data.length; offset += 4) {
                if (data[offset + 2] - data[offset] > 100 && data[offset + 3] > 64) {
                    return offset / 4 + 5
                }
            }

            throw new Error('Missing rotation handle')
        }, cx)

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

for (const {width, turn, reverse} of cartesian({
    width: [1, 4],
    turn: [1, -1],
    reverse: [true, false],
})) {
    test(`a pen stroke contributes its points to the group pivot [${width}px, ${turn * 90}°, reverse=${reverse}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [400, 240], [600, 320])
        await page.keyboard.press('p')
        await setWidth(page, width)
        const left = [700, 280], right = [800, 280]
        await drag(page, reverse ? right : left, reverse ? left : right)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const before = await boardPanel(page)
        await page.keyboard.down('Shift')
        await drag(page, [600, 216], [600 + turn * 95, 280])
        await page.keyboard.up('Shift')
        const rectangle = (await boardPanel(page)).layers.find(layer => layer.type === 'rect')
        assert.deepEqual([rectangle.x, rectangle.y], [500, 240 - turn * 100])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await boardPanel(page), before)
    })
}
