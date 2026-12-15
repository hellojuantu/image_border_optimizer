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

test('dragging a single image past its opposite corner mirrors pixels from the initial orientation', async t => {
    const page = await imagePage(t)
    await drag(page, [440, 320], [590, 170])
    const [both] = (await boardPanel(page)).layers
    assert.deepEqual([both.x, both.y, both.w, both.h, both.flipX, both.flipY], [540, 170, 50, 50, true, true])
    const pixel = await page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        return [...canvas.getContext('2d').getImageData(578, 208, 1, 1).data]
    })

    assert.deepEqual(pixel, [255, 0, 0, 255])
    await page.mouse.move(540, 170)
    await page.mouse.down()
    await page.mouse.move(640, 170, {steps: 5})
    await page.mouse.move(590, 170)
    await page.mouse.up()
    const [vertical] = (await boardPanel(page)).layers
    assert.deepEqual([vertical.x, vertical.w, vertical.flipX, vertical.flipY], [590, 50, undefined, true])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, [both])
})

test('a rotated image mirrors across its local axis from the center and Escape restores it', async t => {
    const page = await imagePage(t)
    await drag(page, [490, 196], [564, 270])
    const original = (await boardPanel(page)).layers
    assert.equal(original[0].angle, Math.PI / 2)
    await page.keyboard.down('Alt')
    await page.mouse.move(440, 320)
    await page.mouse.down()
    await page.mouse.move(440, 220)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.keyboard.up('Alt')
    assert.deepEqual((await boardPanel(page)).layers, original)
    await page.keyboard.down('Alt')
    await drag(page, [440, 320], [440, 220])
    await page.keyboard.up('Alt')
    const [image] = (await boardPanel(page)).layers
    assert.deepEqual([image.x, image.y, image.angle, image.flipX, image.flipY], [440, 220, Math.PI / 2, true, undefined])
})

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

test('resizing about a stationary tip keeps it bound to the unselected target', async t => {
    const page = await selectArrowAndLeftBox(t, 200, 200)
    const [original] = (await boardPanel(page)).layers
    await page.keyboard.down('Alt')
    await drag(page, [300, 160], [300, 140])
    await page.keyboard.up('Alt')
    const [arrow, right, left] = (await boardPanel(page)).layers
    assert.equal(left.h, 120)
    assert.equal(arrow.toBinding?.nodeId, right.nodeId)
    assert.deepEqual(arrow, original)
    await drag(page, [750, 160], [800, 160])
    const [moved] = (await boardPanel(page)).layers
    assert.deepEqual([moved.toX, moved.toY], [775, 200])
})

test('resizing from the left keeps a bound arrow tip at the fixed right edge', async t => {
    const page = await selectArrowAndLeftBox(t, 200, 200)
    const original = (await boardPanel(page)).layers
    await drag(page, [300, 160], [350, 160])
    const [arrow, right, left] = (await boardPanel(page)).layers
    assert.equal(left.x, 350)
    assert.equal(arrow.fromBinding.nodeId, left.nodeId)
    assert.equal(arrow.toBinding?.nodeId, right.nodeId)
    assert.deepEqual([arrow.toX, arrow.toY], [725, 200])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
})

test('moving the tip along the fixed right edge by half a pixel releases its binding', async t => {
    const page = await selectArrowAndLeftBox(t, 200, 200)
    await drag(page, [300, 160], [350, 161])
    const [arrow] = (await boardPanel(page)).layers
    assert.equal(arrow.toY, 200.5)
    assert.equal(arrow.toBinding, undefined)
})

test('reflecting an arrow with one target releases only the external binding and undo restores it', async t => {
    const page = await selectArrowAndLeftBox(t, 180, 220)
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
    assert.deepEqual(arrow.fromBinding, {...original[0].fromBinding, y: 0.75})
    assert.equal(arrow.toBinding, undefined)
    assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [375, 220, 725, 180])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
})
