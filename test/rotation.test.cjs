const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, editor, drag, choose} = require('../test-support/editor.cjs')

async function layers(page) {
    return (await boardPanel(page)).layers
}

async function rectangle(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [400, 240], [600, 320])
    return page
}

test('rotated corners resize along local axes and leave the opposite corner fixed', async t => {
    const page = await rectangle(t)
    await drag(page, [500, 216], [564, 280])
    assert.equal((await layers(page))[0].angle, Math.PI / 2)
    await drag(page, [460, 380], [440, 420])
    const [{x, y, w, h, angle}] = await layers(page)
    assert.deepEqual([x, y, w, h, angle], [370, 250, 240, 100, Math.PI / 2])
    await page.keyboard.press('Control+z')
    const [original] = await layers(page)
    assert.deepEqual([original.x, original.y, original.w, original.h], [400, 240, 200, 80])
})

test('zoom keeps the rotation handle 24px above the shape and Shift snaps to 15 degrees', async t => {
    const page = await rectangle(t)
    await page.locator('#id-canvas').dispatchEvent('wheel', {clientX: 500, clientY: 280, ctrlKey: true, deltaY: -139})
    await page.keyboard.down('Shift')
    await drag(page, [500, 176], [575, 202])
    await page.keyboard.up('Shift')
    assert.equal((await layers(page))[0].angle, Math.PI / 4)
    await drag(page, [574, 206], [396, 280])
    assert.equal((await layers(page))[0].angle, -Math.PI / 2)
})

test('a group rotates about one pivot and Escape rolls back every member', async t => {
    const page = await rectangle(t)
    await page.keyboard.press('l')
    await drag(page, [700, 280], [800, 280])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const original = await layers(page)
    await page.mouse.move(600, 216)
    await page.mouse.down()
    await page.mouse.move(660, 280)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await layers(page), original)
    await page.keyboard.down('Shift')
    await drag(page, [600, 216], [660, 280])
    await page.keyboard.up('Shift')
    const [line, rect] = await layers(page)
    assert.equal(rect.angle, Math.PI / 2)
    assert.deepEqual([rect.x, rect.y], [500, 140])
    assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], [600, 380, 600, 480])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await layers(page), original)
})

test('multi-rotation hides the stale bounding box until routed arrows settle', async t => {
    const page = await rectangle(t)
    await page.keyboard.press('a')
    await choose(page, 'Route', 'Elbow')
    await drag(page, [600, 280], [800, 280])
    await page.keyboard.press('Control+a')
    const bluePixels = () => page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const data = canvas.getContext('2d').getImageData(300, 80, 640, 440).data
        let blue = 0
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] && data[i + 2] - data[i] > 100) {
                blue++
            }
        }

        return blue
    })

    assert.ok(await bluePixels() > 500)
    await page.mouse.move(600, 216)
    await page.mouse.down()
    await page.mouse.move(660, 220)
    assert.ok(await bluePixels() < 150)
    await page.mouse.up()
    assert.ok(await bluePixels() > 500)
})
