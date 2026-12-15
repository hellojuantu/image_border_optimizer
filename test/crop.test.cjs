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

for (const {width, pan} of cartesian({
    width: [320, 390],
    pan: [
        {name: 'horizontal', wheel: {deltaX: 5000}},
        {name: 'vertical', wheel: {deltaY: 5000}},
    ],
})) {
    test(`compact crop actions stay reachable with Properties closed and survive a return to content [${width}px, ${pan.name}]`, async t => {
        const page = await fixture(t)
        const before = await layer(page)
        await page.setViewportSize({width, height: 568})
        const button = name => page.getByRole('button', {name, exact: true})
        await button('Fit').click()
        const center = await page.locator('.center').boundingBox()
        const x = Math.round(center.x + center.width / 2)
        const y = Math.round(center.y + center.height / 2)
        for (const action of ['Cancel crop', 'Apply crop']) {
            await button('Properties').click()
            await button('Crop image').click()
            assert.ok(await page.locator('.attr-container').isHidden())
            await drag(page, [x - 60, y], [x, y])
            await page.locator('#id-canvas').dispatchEvent('wheel', pan.wheel)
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
}

for (const {action, left} of cartesian({
    action: ['Control+Shift+l', 'Meta+Shift+l', 'save from zoom input'],
    left: [30, 60],
})) {
    test(`a pending crop is committed before locking or saving [${action}, left ${left}]`, async t => {
        const page = await fixture(t)
        const initial = await layer(page)
        await page.keyboard.press('Enter')
        await drag(page, [440, 260], [440 + left, 260])
        const lock = action !== 'save from zoom input'
        if (lock) {
            await page.keyboard.press(action)
        } else {
            await page.setViewportSize({width: 390, height: 568})
            await page.getByRole('button', {name: 'Fit', exact: true}).click()
            await page.locator('.canvas-zoom input').click()
            assert.ok(await page.locator('.image-crop').isVisible())
        }

        const cropped = {...initial, x: 440 + left, w: 120 - left, crop: {x: left / 120, y: 0, w: 1 - left / 120, h: 1}}
        assert.deepEqual(await layer(page), lock ? {...cropped, locked: true} : cropped)
        assert.ok(await page.locator('.image-crop').isHidden())
        await page.locator('#id-canvas').focus()
        if (lock) {
            await page.keyboard.press('Control+z')
            assert.deepEqual(await layer(page), cropped)
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual(await layer(page), initial)
    })
}

for (const {rotated, flipX} of cartesian({
    rotated: [false, true],
    flipX: [false, true],
})) {
    test(`cropping at the board limit keeps the last valid frame [rotated=${rotated}, flipX=${flipX}]`, async t => {
        const page = await editor(t)
        const asset = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80"/></svg>')
        const image = {
            type: 'image',
            groupIds: [],
            color: '#000000',
            opacity: 100,
            border: 0,
            x: 999999985,
            y: 0,
            w: 120,
            h: 80,
            angle: rotated ? Math.PI / 2 : 0,
            flipX,
            source: {name: 'tile.png', file: {type: 'image/svg+xml', size: asset.length, id: 0}},
        }

        const header = Buffer.from(JSON.stringify({
            format: 'inktack',
            version: 5,
            name: 'Edge',
            layers: [image],
            paper: {color: '#ffffff', grid: false},
        }))

        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'edge.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header, asset]),
        })

        await page.locator('.canvas-objects button').waitFor()
        const before = await layer(page)
        const {x, y, width, height} = await page.locator('.center').boundingBox()
        const cx = Math.round(x + width / 2), cy = Math.round(y + height / 2)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Enter')
        const trim = rotated ? 30 : 15
        const send = await mouseInput(page)
        const edge = (event, delta) => rotated ? send(event, cx, cy - 60 + delta) : send(event, cx - 60 + delta, cy)
        await edge('mousePressed', 0)
        await edge('mouseMoved', trim)
        await edge('mouseReleased', 40)
        assert.deepEqual(await layer(page), {
            ...before,
            x: 1000000000,
            y: rotated ? 15 : 0,
            w: 120 - trim,
            crop: {x: flipX ? 0 : trim / 120, y: 0, w: 1 - trim / 120, h: 1},
        })

        await page.keyboard.press('Control+z')
        assert.deepEqual(await layer(page), before)
    })
}

for (const {left, top} of cartesian({
    left: [60, 30],
    top: [20, 40],
})) {
    test(`several crop drags commit as one edit and re-opening can recover the entire source [left ${left}, top ${top}]`, async t => {
        const page = await fixture(t)
        const initial = await layer(page)
        const x = 440 + left, y = 220 + top
        const w = 120 - left, h = 80 - top
        const center = x + w / 2
        await page.mouse.dblclick(500, 260)
        await drag(page, [440, 260], [x, 260])
        await drag(page, [center, 220], [center, y])
        await page.keyboard.press('Enter')
        const cropped = await layer(page)
        assert.deepEqual(cropped, {...initial, x, y, w, h, crop: {x: left / 120, y: top / 80, w: w / 120, h: h / 80}})
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layer(page), initial)
        await page.keyboard.press('Control+y')
        assert.deepEqual(await layer(page), cropped)
        await page.mouse.click(center, y + h / 2)
        await page.keyboard.press('Enter')
        await drag(page, [x, y], [400, 190])
        await page.mouse.click(600, 380)
        assert.deepEqual(await layer(page), initial)
    })
}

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

for (const {zoom, inset} of cartesian({
    zoom: [{scale: 2, deltaY: -139}, {scale: 1.5, deltaY: -81}],
    inset: [
        {left: 30, x: 445, y: 245, w: 90},
        {left: 60, x: 460, y: 260, w: 60},
    ],
})) {
    test(`crop previews can be cancelled even mid-drag, and rotated handles track zoom and local axes [${zoom.scale}×, left ${inset.left}]`, async t => {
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
        await page.locator('#id-canvas').dispatchEvent('wheel', {clientX: 500, clientY: 260, ctrlKey: true, deltaY: zoom.deltaY})
        const start = [500 + 40 * zoom.scale, 260 - 60 * zoom.scale]
        const end = [500 + 20 * zoom.scale, 260 - (60 - inset.left) * zoom.scale]
        await drag(page, start, end)
        await page.getByRole('button', {name: 'Apply crop'}).click()
        assert.deepEqual(await layer(page), {
            ...initial,
            x: inset.x,
            y: inset.y,
            w: inset.w,
            h: 60,
            crop: {x: inset.left / 120, y: .25, w: inset.w / 120, h: .75},
        })
    })
}

for (const {width, height} of cartesian({
    width: [60, 90],
    height: [40, 60],
})) {
    test(`moving the crop stays inside the source, and cancelling leaves the last committed frame intact [${width}×${height}]`, async t => {
        const page = await fixture(t)
        await page.keyboard.press('Enter')
        await drag(page, [560, 300], [440 + width, 220 + height])
        await drag(page, [440 + width / 2, 220 + height / 2], [620, 360])
        await page.keyboard.press('Enter')
        const image = await layer(page)
        assert.deepEqual(image.crop, {x: 1 - width / 120, y: 1 - height / 80, w: width / 120, h: height / 80})
        await page.keyboard.press('Enter')
        await drag(page, [560 - width / 2, 300 - height / 2], [450, 220])
        await page.getByRole('button', {name: 'Cancel crop'}).click()
        assert.deepEqual(await layer(page), image)
    })
}

for (const {left, handle} of cartesian({
    left: [
        {x: 500, width: .5, pixel: [255, 0, 0, 255]},
        {x: 470, width: .75, pixel: [0, 0, 255, 255]},
    ],
    handle: [
        {name: 'edge', startY: 260, endY: 260, top: 0},
        {name: 'corner', startY: 220, endY: 240, top: .25},
    ],
})) {
    test(`mirrored crop maps the visible left edge to the right side of the source [x=${left.x}, ${handle.name}]`, async t => {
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
        await drag(page, [440, handle.startY], [left.x, handle.endY])
        await page.keyboard.press('Enter')
        const image = await layer(page)
        assert.equal(image.flipX, true)
        assert.deepEqual(image.crop, {x: 0, y: handle.top, w: left.width, h: 1 - handle.top})
        const pixel = await page.locator('#id-canvas').evaluate((canvas, x) =>
            Array.from(canvas.getContext('2d').getImageData(x, 250, 1, 1).data), left.x + 10)

        assert.deepEqual(pixel, left.pixel)
    })
}

for (const {pan, shortcut} of cartesian({
    pan: [[530, 380], [460, 330]],
    shortcut: ['Control+f', 'Meta+f'],
})) {
    test(`panning and browser shortcuts do not commit a crop [pan to ${pan}, ${shortcut}]`, async t => {
        const page = await fixture(t)
        const before = await layer(page)
        await page.mouse.dblclick(500, 260)
        await drag(page, [440, 260], [500, 260])
        await page.keyboard.down('Space')
        await drag(page, [500, 360], pan)
        await page.keyboard.up('Space')
        assert.ok(await page.locator('.image-crop').isVisible())
        await page.keyboard.press(shortcut)
        assert.ok(await page.locator('.image-crop').isVisible())
        await page.keyboard.press('Escape')
        assert.deepEqual(await layer(page), before)
    })
}

for (const {target, left} of cartesian({
    target: [
        {key: 'r', name: 'rectangle', end: [550, 390]},
        {key: 'l', name: 'line', end: [480, 390]},
    ],
    left: [60, 30],
})) {
    test(`opening a different layer menu applies the pending crop [${target.name}, left ${left}]`, async t => {
        const page = await fixture(t)
        await page.keyboard.press(target.key)
        await drag(page, [480, 320], target.end)
        await page.mouse.dblclick(500, 260)
        await drag(page, [440, 260], [440 + left, 260])
        await page.mouse.click(480, 340, {button: 'right'})
        await page.locator('.layer-menu').waitFor()
        assert.equal(await page.locator('.layer-menu').getAttribute('aria-label'), 'Layer actions')
        await page.keyboard.press('Escape')
        assert.equal((await layer(page)).w, 120 - left)
    })
}

for (const {edge, trim} of cartesian({
    edge: [
        {name: 'right', x: 560, direction: -1},
        {name: 'left', x: 440, direction: 1},
    ],
    trim: [60, 30],
})) {
    test(`a context click in the discarded area targets the canvas after applying the crop [${edge.name}, trim ${trim}]`, async t => {
        const page = await fixture(t)
        await page.getByRole('button', {name: 'Crop image'}).click()
        const delta = edge.direction * trim
        await drag(page, [edge.x, 260], [edge.x + delta, 260])
        await page.mouse.click(edge.x + delta / 2, 260, {button: 'right'})
        assert.equal(await page.locator('.layer-menu').getAttribute('aria-label'), 'Canvas actions')
        await page.keyboard.press('Escape')
        assert.equal((await layer(page)).w, 120 - trim)
    })
}

for (const {entry, left} of cartesian({
    entry: ['Control+z', 'Meta+z', 'toolbar'],
    left: [30, 60],
})) {
    test(`undoing a pending crop keeps the image and redo restores the crop [${entry}, ${left}]`, async t => {
        const page = await fixture(t)
        const initial = await layer(page)
        await page.keyboard.press('Enter')
        await drag(page, [440, 260], [440 + left, 260])
        if (entry === 'toolbar') {
            await page.locator('[data-history=undo]').click()
        } else {
            await page.keyboard.press(entry)
        }

        assert.ok(await page.locator('.image-crop').isHidden())
        assert.deepEqual(await layer(page), initial)
        await page.keyboard.press('Control+Shift+z')
        const restored = await layer(page)
        assert.equal(restored.w, 120 - left)
        assert.equal(restored.crop.x, left / 120)
    })
}
