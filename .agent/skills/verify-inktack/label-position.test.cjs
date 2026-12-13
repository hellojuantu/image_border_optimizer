const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

test('lengthening a labeled arrow opens a centered gap and undo restores the raised label', async t => {
    const page = await editor(t)
    await page.keyboard.press('a')
    await drag(page, [400, 300], [480, 300])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('H H')
    await page.keyboard.press('Escape')

    async function rendering() {
        await page.keyboard.press('Escape')
        return page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const ctx = canvas.getContext('2d')
            const ink = (x, y, w = 1, h = 1) => ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v)
            return {
                raised: ink(416, 230, 48, 50),
                shaft: [440, 510, 550, 590].map(x => ink(x, 300)),
                // The two Hs straddle the new midpoint, with clear space between them.
                letters: [530, 553].map(x => ink(x, 290, 17, 6)),
            }
        })
    }

    const short = await rendering()
    assert.deepEqual(short, {raised: true, shaft: [true, false, false, false], letters: [false, false]})
    await page.mouse.click(440, 300)
    await drag(page, [480, 300], [700, 300])
    assert.deepEqual(await rendering(), {raised: false, shaft: [true, true, false, true], letters: [true, true]})
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rendering(), short)
    const [arrow] = (await boardPanel(page)).layers
    assert.deepEqual([arrow.toX, arrow.toY], [480, 300])
})
