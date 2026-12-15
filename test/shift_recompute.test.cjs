const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag} = require('../test-support/editor.cjs')

async function pauseDrag(page, from, to) {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to)
}

test('pressing Shift after the last move previews and saves a square', async t => {
    const page = await editor(t)
    const edge = () => page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(350, 350, 1, 1).data[3]
    })

    await page.keyboard.press('r')
    await pauseDrag(page, [350, 200], [550, 260])
    assert.equal(await edge(), 0)
    await page.keyboard.down('Shift')
    assert.ok(await edge() > 0)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    const [rect] = (await boardPanel(page)).layers
    assert.deepEqual([rect.w, rect.h], [200, 200])
})

for (const {axis, direction} of cartesian({
    axis: ['horizontal', 'vertical'],
    direction: ['forward', 'reverse'],
})) {
    test(`Shift uses the latest pointer after a ${direction} ${axis} drag with no box preview`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        const origin = [350, 200]
        const horizontal = axis === 'horizontal'
        const end = horizontal ? [550, 200] : [350, 400]
        const forward = direction === 'forward'
        const [from, to] = forward ? [origin, end] : [end, origin]
        await pauseDrag(page, from, to)
        await page.keyboard.press('Shift')
        await page.mouse.up()
        const [rect] = (await boardPanel(page)).layers
        assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [350, 200, 200, 200])
    })
}

test('pressing Shift on a stationary rotation handle snaps the angle in the same undo step', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [400, 240], [600, 320])
    const original = (await boardPanel(page)).layers
    await pauseDrag(page, [500, 216], [524, 221])
    await page.keyboard.down('Shift')
    await page.mouse.up()
    await page.keyboard.up('Shift')
    assert.equal((await boardPanel(page)).layers[0].angle, Math.PI / 12)
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
})

test('Shift does not trigger an Alt duplicate while a selection drag is paused', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [350, 200], [550, 260])
    await pauseDrag(page, [450, 200], [530, 220])
    await page.keyboard.down('Alt')
    await page.keyboard.press('Shift')
    await page.keyboard.up('Alt')
    await page.mouse.up()
    assert.equal((await boardPanel(page)).layers.length, 1)
})
