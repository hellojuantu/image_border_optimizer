const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, drag, editor} = require('../test-support/editor.cjs')

for (const {grouped, strokePath} of cartesian({
    grouped: [false, true],
    strokePath: [
        {slope: 'falling', from: [400, 200], to: [500, 300], horizontal: [[1, 0], [0, 1]], vertical: [[0, 1], [1, 0]]},
        {slope: 'rising', from: [400, 300], to: [500, 200], horizontal: [[1, 1], [0, 0]], vertical: [[0, 0], [1, 1]]},
    ],
})) {
    test(`a ${grouped ? 'grouped' : 'single'} ${strokePath.slope} pen stroke mirrors from its initial vertices across each axis`, async t => {
        const page = await editor(t)
        await page.keyboard.press('p')
        await drag(page, strokePath.from, strokePath.to, 1)
        await page.keyboard.press('v')
        if (grouped) {
            await page.keyboard.press('r')
            await drag(page, [420, 220], [460, 260])
        }

        await page.keyboard.press('Control+a')
        if (grouped) {
            await page.keyboard.press('Control+g')
        }

        const original = (await boardPanel(page)).layers
        await page.mouse.move(500, 300)
        await page.mouse.down()
        await page.mouse.move(300, 100)
        await page.mouse.move(500, 300)
        await page.mouse.up()
        assert.deepEqual((await boardPanel(page)).layers, original)

        const checkMirror = async (corner, expected) => {
            await page.keyboard.press('Control+a')
            await drag(page, [500, 300], corner)
            const stroke = (await boardPanel(page)).layers.find(layer => layer.vertices)
            assert.deepEqual(stroke.vertices, expected)
            await page.keyboard.press('Control+z')
            assert.deepEqual((await boardPanel(page)).layers, original)
        }

        await checkMirror([300, 300], strokePath.horizontal)
        await checkMirror([500, 100], strokePath.vertical)
    })
}

async function imagePage(t) {
    const page = await editor(t)
    await page.locator('#id-canvas').evaluate(async canvas => {
        const tile = new OffscreenCanvas(100, 100)
        const context = tile.getContext('2d')
        context.fillStyle = 'red'
        context.fillRect(0, 0, 50, 50)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'corner.png', {type: 'image/png'}))
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 440, clientY: 220}))
    })

    await page.locator('.canvas-objects button').waitFor()
    return page
}

for (const {width, height} of cartesian({
    width: [50, 100],
    height: [50, 100],
})) {
    test(`dragging a single image past its opposite corner mirrors pixels from the initial orientation [${width}x${height}]`, async t => {
        const page = await imagePage(t)
        const right = 540 + width
        const top = 220 - height
        await drag(page, [440, 320], [right, top])
        const [both] = (await boardPanel(page)).layers
        assert.deepEqual([both.x, both.y, both.w, both.h, both.flipX, both.flipY], [540, top, width, height, true, true])
        const pixel = await page.locator('#id-canvas').evaluate(async (canvas, x) => {
            await new Promise(requestAnimationFrame)
            return [...canvas.getContext('2d').getImageData(x, 208, 1, 1).data]
        }, right - 12)

        assert.deepEqual(pixel, [255, 0, 0, 255])
        await page.mouse.move(540, top)
        await page.mouse.down()
        await page.mouse.move(right + width, top, {steps: 5})
        await page.mouse.move(right, top)
        await page.mouse.up()
        const [vertical] = (await boardPanel(page)).layers
        assert.deepEqual([vertical.x, vertical.w, vertical.flipX, vertical.flipY], [right, width, undefined, true])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, [both])
    })
}

for (const {rotation, mirror} of cartesian({
    rotation: [{x: 564, angle: Math.PI / 2}, {x: 416, angle: -Math.PI / 2}],
    mirror: [
        {axis: 'x', to: [440, 220], flipX: true, flipY: undefined},
        {axis: 'y', to: [540, 320], flipX: undefined, flipY: true},
    ],
})) {
    test(`a rotated image mirrors across its local axis from the center and Escape restores it [angle=${rotation.angle}, axis=${mirror.axis}]`, async t => {
        const page = await imagePage(t)
        await drag(page, [490, 196], [rotation.x, 270])
        const original = (await boardPanel(page)).layers
        assert.equal(original[0].angle, rotation.angle)
        await page.keyboard.down('Alt')
        await page.mouse.move(440, 320)
        await page.mouse.down()
        await page.mouse.move(...mirror.to)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        await page.keyboard.up('Alt')
        assert.deepEqual((await boardPanel(page)).layers, original)
        await page.keyboard.down('Alt')
        await drag(page, [440, 320], mirror.to)
        await page.keyboard.up('Alt')
        const [image] = (await boardPanel(page)).layers
        assert.deepEqual([image.x, image.y, image.angle, image.flipX, image.flipY], [440, 220, rotation.angle, mirror.flipX, mirror.flipY])
    })
}

async function selectArrowAndLeftBox(t, fromY, toY) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        await drag(page, [x, 160], [x + 100, 240])
    }

    await page.keyboard.press('a')
    await drag(page, [375, fromY], [725, toY])
    await page.locator('.canvas-objects button').last().press('Shift+Space')
    return page
}

for (const {top, moveBy} of cartesian({
    top: [140, 170],
    moveBy: [50, -50],
})) {
    test(`resizing about a stationary tip keeps it bound to the unselected target [top=${top}, target dx=${moveBy}]`, async t => {
        const page = await selectArrowAndLeftBox(t, 200, 200)
        const [original] = (await boardPanel(page)).layers
        await page.keyboard.down('Alt')
        await drag(page, [300, 160], [300, top])
        await page.keyboard.up('Alt')
        const [arrow, right, left] = (await boardPanel(page)).layers
        assert.equal(left.h, 2 * (200 - top))
        assert.equal(arrow.toBinding?.nodeId, right.nodeId)
        assert.deepEqual(arrow, original)
        await drag(page, [750, 160], [750 + moveBy, 160])
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.toX, moved.toY], [725 + moveBy, 200])
    })
}

for (const {leftX, tipY} of cartesian({
    leftX: [350, 280],
    tipY: [200, 180],
})) {
    test(`resizing from the left keeps a bound arrow tip at the fixed right edge [left=${leftX}, tip y=${tipY}]`, async t => {
        const page = await selectArrowAndLeftBox(t, 200, tipY)
        const original = (await boardPanel(page)).layers
        await drag(page, [300, 160], [leftX, 160])
        const [arrow, right, left] = (await boardPanel(page)).layers
        assert.equal(left.x, leftX)
        assert.equal(arrow.fromBinding.nodeId, left.nodeId)
        assert.equal(arrow.toBinding?.nodeId, right.nodeId)
        assert.deepEqual([arrow.toX, arrow.toY], [725, tipY])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
    })
}

for (const {leftX, dy} of cartesian({
    leftX: [350, 280],
    dy: [1, -1],
})) {
    test(`moving the tip along the fixed right edge by half a pixel releases its binding [left=${leftX}, dy=${dy}]`, async t => {
        const page = await selectArrowAndLeftBox(t, 200, 200)
        await drag(page, [300, 160], [leftX, 160 + dy])
        const [arrow, , left] = (await boardPanel(page)).layers
        assert.equal(left.x, leftX)
        assert.equal(arrow.toY, 200 + dy / 2)
        assert.equal(arrow.toBinding, undefined)
    })
}

for (const {start, tip} of cartesian({
    start: [{y: 180, reflected: 220, binding: 0.75}, {y: 220, reflected: 180, binding: 0.25}],
    tip: [{y: 220, reflected: 180}, {y: 180, reflected: 220}],
})) {
    test(`reflecting an arrow with one target releases only the external binding and undo restores it [fromY=${start.y}, toY=${tip.y}]`, async t => {
        const page = await selectArrowAndLeftBox(t, start.y, tip.y)
        const original = (await boardPanel(page)).layers
        assert.equal(original[0].toBinding.nodeId, original[1].nodeId)
        await page.keyboard.down('Alt')
        await page.mouse.move(300, 160)
        await page.mouse.down()
        await page.mouse.move(300, 240)
        await page.mouse.move(300, 160)
        await page.mouse.up()
        await page.keyboard.up('Alt')
        assert.deepEqual((await boardPanel(page)).layers, original)
        await page.keyboard.down('Alt')
        await drag(page, [300, 160], [300, 240])
        await page.keyboard.up('Alt')
        const [arrow, right] = (await boardPanel(page)).layers
        assert.deepEqual(right, original[1])
        assert.deepEqual(arrow.fromBinding, {...original[0].fromBinding, y: start.binding})
        assert.equal(arrow.toBinding, undefined)
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [375, start.reflected, 725, tip.reflected])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
    })
}
