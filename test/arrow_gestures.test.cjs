const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function diagram(t) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        await drag(page, [x, 160], [x + 100, 240])
    }

    await page.keyboard.press('a')
    return page
}

async function cancel(page, action) {
    if (action === 'Escape') {
        await page.keyboard.press(action)
    } else {
        await page.locator('#id-canvas').dispatchEvent(action, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
    }

    await page.mouse.up()
}

async function hasInk(page, x) {
    return page.locator('#id-canvas').evaluate(async (canvas, x) => {
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(x, 200, 1, 1).data[3] > 0
    }, x)
}

for (const {action, source} of cartesian({
    action: ['Escape', 'pointercancel', 'lostpointercapture'],
    source: [
        {name: 'bound', creationX: 350, rebindX: 405},
        {name: 'free', creationX: 450, rebindX: 450},
    ],
})) {
    test(`${action} discards a new connector with a ${source.name} start without adding an undo step`, async t => {
        const page = await diagram(t)
        await page.mouse.move(source.creationX, 200)
        await page.mouse.down()
        await page.mouse.move(750, 200, {steps: 4})
        assert.ok(await hasInk(page, 550))
        await cancel(page, action)
        assert.equal(await hasInk(page, 550), false)
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })

    test(`${action} restores a dragged endpoint and its binding with a ${source.name} start`, async t => {
        const page = await diagram(t)
        await drag(page, [source.rebindX, 200], [695, 200])
        await page.mouse.move(694, 200)
        await page.mouse.down()
        await page.mouse.move(560, 330, {steps: 4})
        assert.equal(await hasInk(page, 650), false)
        await cancel(page, action)
        assert.ok(await hasInk(page, 650))
        await drag(page, [750, 160], [850, 160])
        assert.ok(await hasInk(page, 745))
        await page.keyboard.press('Control+z')
        assert.equal(await hasInk(page, 745), false)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
    })
}
