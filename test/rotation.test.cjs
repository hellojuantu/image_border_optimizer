const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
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

for (const {degrees, corner} of cartesian({
    degrees: [90, -90],
    corner: [
        {name: 'bottom left', from: [460, 380], to: [440, 420], origin: [370, 250]},
        {name: 'top right', from: [540, 180], to: [560, 140], origin: [390, 210]},
    ],
})) {
    test(`resizing the ${corner.name} corner after a ${degrees} degree turn fixes the opposite corner`, async t => {
        const page = await rectangle(t)
        const expectedAngle = Math.sign(degrees) * Math.PI / 2
        await drag(page, [500, 216], [500 + Math.sign(degrees) * 64, 280])
        assert.equal((await layers(page))[0].angle, expectedAngle)
        await drag(page, corner.from, corner.to)
        const [{x, y, w, h, angle}] = await layers(page)
        assert.deepEqual([x, y, w, h, angle], [...corner.origin, 240, 100, expectedAngle])
        await page.keyboard.press('Control+z')
        const [original] = await layers(page)
        assert.deepEqual([original.x, original.y, original.w, original.h], [400, 240, 200, 80])
    })
}

for (const {zoom, direction} of cartesian({
    zoom: [
        {percent: 200, deltaY: -139, radius: 104},
        {percent: 50, deltaY: 139, radius: 44},
    ],
    direction: [1, -1],
})) {
    test(`zoom keeps the rotation handle 24px above the shape and Shift snaps to 15 degrees [${zoom.percent}%, ${direction * 45}°]`, async t => {
        const page = await rectangle(t)
        await page.locator('#id-canvas').dispatchEvent('wheel', {clientX: 500, clientY: 280, ctrlKey: true, deltaY: zoom.deltaY})
        await page.keyboard.down('Shift')
        await drag(page, [500, 280 - zoom.radius], [500 + direction * 75, 202])
        await page.keyboard.up('Shift')
        assert.equal((await layers(page))[0].angle, direction * Math.PI / 4)
        const offset = Math.round(zoom.radius / Math.SQRT2)
        await drag(page, [500 + direction * offset, 280 - offset], [500 - direction * zoom.radius, 280])
        assert.equal((await layers(page))[0].angle, -direction * Math.PI / 2)
    })
}

for (const {endX, direction} of cartesian({
    endX: [800, 840],
    direction: [1, -1],
})) {
    const pivot = (400 + endX) / 2
    test(`a group rotates about one pivot and Escape rolls back every member [end x=${endX}, ${direction * 90}°]`, async t => {
        const page = await rectangle(t)
        await page.keyboard.press('l')
        await drag(page, [700, 280], [endX, 280])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const original = await layers(page)
        await page.mouse.move(pivot, 216)
        await page.mouse.down()
        await page.mouse.move(pivot + direction * 60, 280)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.deepEqual(await layers(page), original)
        await page.keyboard.down('Shift')
        await drag(page, [pivot, 216], [pivot + direction * 60, 280])
        await page.keyboard.up('Shift')
        const [line, rect] = await layers(page)
        assert.equal(rect.angle, direction * Math.PI / 2)
        assert.deepEqual([rect.x, rect.y], [pivot - 100, 240 - direction * (pivot - 500)])
        const fromY = 280 + direction * (700 - pivot)
        const toY = 280 + direction * (endX - pivot)
        assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], [pivot, fromY, pivot, toY])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
    })

    test(`multi-rotation hides the stale bounding box until routed arrows settle [end x=${endX}, ${direction * 45}°]`, async t => {
        const page = await rectangle(t)
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Elbow')
        await drag(page, [600, 280], [endX, 280])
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
        await page.mouse.move(pivot, 216)
        await page.mouse.down()
        await page.mouse.move(pivot + direction * 60, 220)
        assert.ok(await bluePixels() < 150)
        await page.mouse.up()
        assert.ok(await bluePixels() > 500)
    })
}

for (const {height, dx} of cartesian({
    height: [38, 40],
    dx: [30, -30],
})) {
    test(`rotation handle clears the vertical arrow focus [height=${height}, dx=${dx}]`, async t => {
        const page = await editor(t)
        const bottom = 220 + height / 2
        await page.keyboard.press('r')
        await drag(page, [420, 220 - height / 2], [580, bottom])
        await page.keyboard.press('a')
        await page.keyboard.down('Shift')
        await drag(page, [500, bottom + 5], [500, 490])
        await page.keyboard.up('Shift')
        await page.mouse.move(500, bottom + 5 - 48)
        assert.equal(await page.locator('#id-canvas').evaluate(canvas => canvas.style.cursor), 'grab')
        await drag(page, [500, 220], [500 + dx, 220])
        const [arrow] = await layers(page)
        assert.equal(arrow.fromBinding.x, 0.5 + dx / 160)
        assert.deepEqual([arrow.toX, arrow.toY], [500, 490])
    })
}

for (const {width, dx} of cartesian({
    width: [160, 180],
    dx: [25, -25],
})) {
    test(`coincident arrow endpoints retain both bindings when rotation has no direction [width=${width}, dx=${dx}]`, async t => {
        const page = await editor(t)
        for (const y of [170, 410]) {
            await page.keyboard.press('r')
            await drag(page, [500 - width / 2, y], [500 + width / 2, y + 100])
        }

        await page.keyboard.press('a')
        await page.keyboard.down('Shift')
        await drag(page, [500, 275], [500, 405])
        await page.keyboard.up('Shift')
        const [original] = await layers(page)
        await page.keyboard.press('Escape')
        await drag(page, [435, 410], [435, 170])
        await page.locator('.canvas-objects button').first().press('Space')
        await drag(page, [500, 195], [500 + dx, 220])
        await page.mouse.click(850, 400)
        await drag(page, [435, 170], [435, 410])
        assert.deepEqual((await layers(page))[0], original)
    })
}
