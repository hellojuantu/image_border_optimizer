const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

for (const {direction, extension: {side, left, right, target}} of cartesian({
    direction: ['right', 'left'],
    extension: [
        {side: 'right', left: 400, right: 480, target: 700},
        {side: 'left', left: 620, right: 700, target: 400},
    ],
})) {
    test(`extending a ${direction}-pointing arrow to the ${side} opens a centered gap and undo restores the raised label`, async t => {
        const page = await editor(t)
        await page.keyboard.press('a')
        const forward = direction === 'right'
        const [from, to] = forward ? [left, right] : [right, left]
        const center = (left + right) / 2
        await drag(page, [from, 300], [to, 300])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('H H')
        await page.keyboard.press('Escape')

        async function rendering() {
            await page.keyboard.press('Escape')
            return page.locator('#id-canvas').evaluate(async (canvas, center) => {
                await new Promise(requestAnimationFrame)
                const ctx = canvas.getContext('2d')
                const ink = (x, y, w = 1, h = 1) => ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v)
                return {
                    raised: ink(center - 24, 230, 48, 50),
                    shaft: [center, 510, 550, 590].map(x => ink(x, 300)),
                    letters: [530, 553].map(x => ink(x, 290, 17, 6)),
                }
            }, center)
        }

        const short = await rendering()
        assert.deepEqual(short, {raised: true, shaft: [true, false, false, false], letters: [false, false]})
        await page.mouse.click(center, 300)
        const extendingRight = side === 'right'
        const start = extendingRight ? right : left
        await drag(page, [start, 300], [target, 300])
        assert.deepEqual(await rendering(), {raised: false, shaft: [true, true, false, true], letters: [true, true]})
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rendering(), short)
        const [arrow] = (await boardPanel(page)).layers
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [from, 300, to, 300])
    })
}
