const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, mouseInput} = require('../test-support/editor.cjs')

async function fixture(t) {
    const page = await editor(t)
    await page.locator('#id-canvas').evaluate(async canvas => {
        const tile = new OffscreenCanvas(120, 80)
        const context = tile.getContext('2d')
        context.fillStyle = 'red'
        context.fillRect(0, 0, 60, 80)
        context.fillStyle = 'blue'
        context.fillRect(60, 0, 60, 80)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'colors.png', {type: 'image/png'}))
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 440, clientY: 220}))
    })

    await page.getByRole('button', {name: 'Crop image'}).waitFor()
    return page
}

async function layer(page) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await file.path())
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers.find(item => item.type === 'image')
}

test('compact crop actions stay reachable with Properties closed and survive a return to content', async t => {
    const page = await fixture(t)
    const before = await layer(page)
    await page.setViewportSize({width: 320, height: 568})
    const button = name => page.getByRole('button', {name, exact: true})
    await button('Fit').click()
    const center = await page.locator('.center').boundingBox()
    const y = Math.round(center.y + center.height / 2)
    for (const action of ['Cancel crop', 'Apply crop']) {
        await button('Properties').click()
        await button('Crop image').click()
        assert.ok(await page.locator('.attr-container').isHidden())
        await drag(page, [100, y], [160, y])
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 5000})
        await button('Return to content').click()
        await button(action).click()
        await page.getByRole('group', {name: 'Drawing tools'}).waitFor()
        const image = await layer(page)
        if (action === 'Cancel crop') {
            assert.deepEqual(image, before)
        } else {
            assert.equal(image.w, 60)
        }
    }
})

test('several crop drags commit as one edit and re-opening can recover the entire source', async t => {
    const page = await fixture(t)
    const initial = await layer(page)
    await page.mouse.dblclick(500, 260)
    await drag(page, [440, 260], [500, 260])
    await drag(page, [530, 220], [530, 240])
    await page.keyboard.press('Enter')
    const cropped = await layer(page)
    assert.deepEqual(cropped, {...initial, x: 500, y: 240, w: 60, h: 60, crop: {x: .5, y: .25, w: .5, h: .75}})
    await page.keyboard.press('Control+z')
    assert.deepEqual(await layer(page), initial)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await layer(page), cropped)
    await page.mouse.click(530, 270)
    await page.keyboard.press('Enter')
    await drag(page, [500, 240], [400, 190])
    await page.mouse.click(600, 380)
    assert.deepEqual(await layer(page), initial)
})

for (const {edge, moves} of cartesian({
    edge: [
        {name: 'right', start: [560, 260], move: [545, 260], expected: {w: 60, crop: {x: 0, y: 0, w: .5, h: 1}}},
        {name: 'top', start: [500, 220], move: [500, 230], expected: {y: 260, h: 40, crop: {x: 0, y: .5, w: 1, h: .5}}},
    ],
    moves: [0, 1],
})) {
    test(`the ${edge.name} crop edge follows release after ${moves ? 'one move' : 'no moves'}`, async t => {
        const page = await fixture(t)
        const initial = await layer(page)
        await page.keyboard.press('Enter')
        const send = await mouseInput(page)
        await send('mousePressed', ...edge.start)
        if (moves) {
            await send('mouseMoved', ...edge.move)
        }

        await send('mouseReleased', 500, 260)
        await page.keyboard.press('Enter')
        assert.deepEqual(await layer(page), {...initial, ...edge.expected})
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layer(page), initial)
    })
}

test('crop previews can be cancelled even mid-drag, and rotated handles track zoom and local axes', async t => {
    const page = await fixture(t)
    await drag(page, [500, 196], [564, 260])
    const initial = await layer(page)
    assert.equal(initial.angle, Math.PI / 2)
    await page.getByRole('button', {name: 'Crop image'}).click()
    await drag(page, [540, 200], [520, 230])
    await page.mouse.move(460, 320)
    await page.mouse.down()
    await page.mouse.move(480, 300)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await layer(page), initial)
    await page.keyboard.press('Enter')
    await page.locator('#id-canvas').dispatchEvent('wheel', {clientX: 500, clientY: 260, ctrlKey: true, deltaY: -139})
    await drag(page, [580, 140], [540, 200])
    await page.getByRole('button', {name: 'Apply crop'}).click()
    assert.deepEqual(await layer(page), {
        ...initial,
        x: 445,
        y: 245,
        w: 90,
        h: 60,
        crop: {x: .25, y: .25, w: .75, h: .75},
    })
})

test('moving the crop stays inside the source, and cancelling leaves the last committed frame intact', async t => {
    const page = await fixture(t)
    await page.keyboard.press('Enter')
    await drag(page, [560, 300], [500, 260])
    await drag(page, [470, 240], [620, 360])
    await page.keyboard.press('Enter')
    const image = await layer(page)
    assert.deepEqual(image.crop, {x: .5, y: .5, w: .5, h: .5})
    await page.keyboard.press('Enter')
    await drag(page, [530, 280], [450, 220])
    await page.getByRole('button', {name: 'Cancel crop'}).click()
    assert.deepEqual(await layer(page), image)
})

test('mirrored crop maps the visible left edge to the right side of the source', async t => {
    const page = await fixture(t)
    await page.keyboard.press('r')
    await drag(page, [410, 310], [590, 330])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.down('Alt')
    await drag(page, [590, 330], [410, 330])
    await page.keyboard.up('Alt')
    await page.mouse.dblclick(500, 260)
    await page.keyboard.press('Enter')
    await drag(page, [440, 260], [500, 260])
    await page.keyboard.press('Enter')
    const image = await layer(page)
    assert.equal(image.flipX, true)
    assert.deepEqual(image.crop, {x: 0, y: 0, w: .5, h: 1})
    const pixel = await page.locator('#id-canvas').evaluate(canvas =>
        Array.from(canvas.getContext('2d').getImageData(510, 250, 1, 1).data))

    assert.deepEqual(pixel, [255, 0, 0, 255])
})

test('panning and browser shortcuts do not commit a crop', async t => {
    const page = await fixture(t)
    const before = await layer(page)
    await page.mouse.dblclick(500, 260)
    await drag(page, [440, 260], [500, 260])
    await page.keyboard.down('Space')
    await drag(page, [500, 360], [530, 380])
    await page.keyboard.up('Space')
    assert.ok(await page.locator('.image-crop').isVisible())
    await page.keyboard.press('Control+f')
    assert.ok(await page.locator('.image-crop').isVisible())
    await page.keyboard.press('Escape')
    assert.deepEqual(await layer(page), before)
})

test('opening a different layer menu applies the pending crop', async t => {
    const page = await fixture(t)
    await page.keyboard.press('r')
    await drag(page, [480, 320], [550, 390])
    await page.mouse.dblclick(500, 260)
    await drag(page, [440, 260], [500, 260])
    await page.mouse.click(480, 340, {button: 'right'})
    await page.locator('.layer-menu').waitFor()
    await page.keyboard.press('Escape')
    assert.equal((await layer(page)).w, 60)
})

test('a context click in the discarded area targets the canvas after applying the crop', async t => {
    const page = await fixture(t)
    await page.getByRole('button', {name: 'Crop image'}).click()
    await drag(page, [560, 260], [500, 260])
    await page.mouse.click(530, 260, {button: 'right'})
    assert.equal(await page.locator('.layer-menu').getAttribute('aria-label'), 'Canvas actions')
    await page.keyboard.press('Escape')
    assert.equal((await layer(page)).w, 60)
})
