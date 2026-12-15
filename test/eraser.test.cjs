const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, editor, drag, mouseInput} = require('../test-support/editor.cjs')

async function board(t) {
    const page = await editor(t)
    await page.getByTitle('Pen', {exact: true}).click()
    await setWidth(page, 4)
    for (const x of [380, 520]) {
        await drag(page, [x, 180], [x, 300])
    }

    await page.keyboard.press('e')
    return page
}

async function alpha(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3]
    }, [x, y])
}

async function sweep(page) {
    await page.mouse.move(320, 240)
    await page.mouse.down()
    await page.mouse.move(580, 240)
}

test('a fast sweep previews the whole stroke and commits on release as one undo step', async t => {
    const page = await board(t)
    const canvas = page.locator('#id-canvas')
    const rows = page.locator('.canvas-objects button')
    assert.match(await canvas.evaluate(el => getComputedStyle(el).cursor), /url\(/)
    await sweep(page)
    assert.equal(await rows.count(), 2)
    for (const x of [380, 520]) {
        const preview = await alpha(page, x, 200)
        assert.ok(preview > 0 && preview < 128)
    }

    await page.mouse.up()
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    assert.equal(await rows.count(), 2)
    assert.equal(await alpha(page, 380, 200), 255)
    await page.keyboard.press('Control+Shift+z')
    assert.equal(await rows.count(), 0)
})

test('Escape and pointer cancellation clear the preview without creating history', async t => {
    const page = await board(t)
    for (const type of ['Escape', 'pointercancel', 'lostpointercapture']) {
        await sweep(page)
        assert.ok(await alpha(page, 380, 200) < 128)
        if (type === 'Escape') {
            await page.keyboard.press(type)
        } else {
            await page.locator('#id-canvas').dispatchEvent(type, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
        }

        assert.equal(await alpha(page, 380, 200), 255)
        await page.mouse.up()
        assert.equal(await page.locator('.canvas-objects button').count(), 2)
    }

    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 1)
})

test('Alt recovers only retraced objects and erasing one grouped object includes its siblings', async t => {
    const page = await board(t)
    const rows = page.locator('.canvas-objects button')
    await sweep(page)
    await page.keyboard.down('Alt')
    await page.mouse.move(480, 240)
    await page.keyboard.up('Alt')
    await page.mouse.up()
    await rows.nth(1).waitFor({state: 'detached'})
    assert.equal(await alpha(page, 380, 200), 0)
    assert.equal(await alpha(page, 520, 200), 255)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('e')
    await page.mouse.click(380, 240)
    await rows.first().waitFor({state: 'detached'})
})

test('hollow shapes survive interior passes and preserve opacity after a cancelled edge hit', async t => {
    const page = await editor(t)
    await page.getByTitle('Rectangle', {exact: true}).click()
    await drag(page, [340, 180], [580, 340])
    await page.getByLabel('Opacity').fill('50')
    await page.getByTitle('Eraser', {exact: true}).click()
    await drag(page, [380, 250], [540, 250])
    const normal = await alpha(page, 340, 200)
    assert.ok(normal > 120 && normal < 135)
    await page.mouse.move(340, 250)
    await page.mouse.down()
    const preview = await alpha(page, 340, 200)
    assert.ok(preview > 0 && preview < normal / 2)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.equal(await alpha(page, 340, 200), normal)
})

for (const {direction, move} of cartesian({
    direction: ['right', 'left'],
    move: ['partial', 'none'],
})) {
    test(`eraser sweeps ${direction} through release with move=${move}`, async t => {
        const page = await board(t)
        const send = await mouseInput(page)
        const right = direction === 'right'
        const [start, end] = right ? [320, 590] : [590, 320]
        await send('mousePressed', start, 240)
        if (move === 'partial') {
            await send('mouseMoved', 440, 240)
        }

        await send('mouseReleased', end, 240)
        const rows = page.locator('.canvas-objects button')
        await rows.first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 2)
    })
}
