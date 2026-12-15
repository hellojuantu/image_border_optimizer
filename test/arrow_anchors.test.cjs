const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, choose, boardPanel, mouseInput} = require('../test-support/editor.cjs')

async function boxes(t) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        await drag(page, [x, 160], [x + 100, 240])
    }

    return page
}

async function connect(page, from, to) {
    await page.keyboard.press('a')
    await drag(page, from, to)
}

async function connectAt(page, end, point, opposite) {
    const points = end === 'to' ? [opposite, point] : [point, opposite]
    await connect(page, ...points)
}

function endpoints({fromX, fromY, toX, toY}) {
    return [fromX, fromY, toX, toY].map(Math.round)
}

for (const {top, bottom} of cartesian({top: [170, 180], bottom: [230, 220]})) {
    test(`three straight arrows retain distinct edge positions, gaps and hit targets after reload [${top}, ${bottom}]`, async t => {
        const page = await boxes(t)
        for (const y of [top, 200, bottom]) {
            await connect(page, [404, y], [696, y])
        }

        await page.reload()
        const rows = page.locator('.canvas-objects button')
        await rows.nth(4).waitFor()
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.slice(0, 3).map(endpoints), [[406, bottom, 694, bottom], [406, 200, 694, 200], [406, top, 694, top]])
        for (const [i, y] of [bottom, 200, top].entries()) {
            await page.mouse.click(550, y)
            assert.equal(await rows.nth(i).getAttribute('aria-pressed'), 'true')
            assert.equal(layers[i].fromBinding.mode, 'orbit')
            assert.equal(layers[i].toBinding.mode, 'orbit')
        }

        await drag(page, [750, 160], [350, 460])
        const [, middle] = (await boardPanel(page)).layers
        assert.ok(middle.fromY > 240 && middle.toY < 460)
        assert.deepEqual(middle.fromBinding, layers[1].fromBinding)
        assert.deepEqual(middle.toBinding, layers[1].toBinding)
    })
}

for (const {startX, endX} of cartesian({startX: [375, 325], endX: [725, 775]})) {
    test(`inside points on different nodes follow local coordinates through rotation and translation [${startX}, ${endX}]`, async t => {
        const page = await boxes(t)
        await connect(page, [startX, 180], [endX, 220])
        await page.mouse.click(300, 220)
        await page.keyboard.down('Shift')
        await drag(page, [350, 136], [450, 200])
        await page.keyboard.up('Shift')
        await drag(page, [750, 160], [850, 260])
        const [arrow, right, left] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(arrow), [370, 200 + (startX - 350), endX + 100, 320])
        assert.deepEqual(arrow.fromBinding, {nodeId: left.nodeId, mode: 'inside', x: (startX - 300) / 100, y: 0.25})
        assert.deepEqual(arrow.toBinding, {nodeId: right.nodeId, mode: 'inside', x: (endX - 700) / 100, y: 0.75})
    })

    test(`duplicating one box with the arrow remaps its anchor and releases the omitted end [${startX}, ${endX}]`, async t => {
        const page = await boxes(t)
        await connect(page, [startX, 180], [endX, 220])
        await page.locator('.canvas-objects button').last().press('Shift+Space')
        await page.keyboard.press('Control+d')
        const [copy, box, original, right, left] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(copy), [startX + 16, 196, endX + 16, 236])
        assert.notEqual(box.nodeId, left.nodeId)
        assert.deepEqual(copy.fromBinding, {...original.fromBinding, nodeId: box.nodeId})
        assert.equal(copy.toBinding, undefined)
        assert.equal(original.fromBinding.nodeId, left.nodeId)
        assert.equal(original.toBinding.nodeId, right.nodeId)
    })

    test(`mirroring a connected group flips each local anchor once and undo restores both [${startX}, ${endX}]`, async t => {
        const page = await boxes(t)
        await connect(page, [startX, 180], [endX, 220])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const [original] = (await boardPanel(page)).layers
        await page.keyboard.down('Alt')
        await drag(page, [800, 240], [300, 240], 1)
        await page.keyboard.up('Alt')
        const [flipped] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(flipped), [1100 - startX, 180, 1100 - endX, 220])
        assert.deepEqual(flipped.fromBinding, {...original.fromBinding, x: (400 - startX) / 100})
        assert.deepEqual(flipped.toBinding, {...original.toBinding, x: (800 - endX) / 100})
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers[0], original)
    })
}

for (const {insideX, releaseY} of cartesian({insideX: [725, 775], releaseY: [230, 170]})) {
    test(`rebinding one tip survives cancellation and undo of a Ctrl detach [${insideX}, ${releaseY}]`, async t => {
        const page = await boxes(t)
        await connect(page, [400, 170], [700, 170])
        const [initial, right] = (await boardPanel(page)).layers
        await drag(page, [694, 170], [insideX, 220])
        const [edited] = (await boardPanel(page)).layers
        assert.deepEqual(edited.toBinding, {nodeId: right.nodeId, mode: 'inside', x: (insideX - 700) / 100, y: 0.75})
        assert.deepEqual(edited.fromBinding, initial.fromBinding)
        await page.mouse.move(insideX, 220)
        await page.mouse.down()
        await page.mouse.move(700, releaseY)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.deepEqual((await boardPanel(page)).layers[0], edited)
        await page.locator('.canvas-objects button').first().press('Space')
        await page.mouse.move(insideX, 220)
        await page.mouse.down()
        await page.mouse.move(700, releaseY)
        await page.keyboard.down('Control')
        await page.mouse.up()
        await page.keyboard.up('Control')
        const [detached] = (await boardPanel(page)).layers
        assert.equal(detached.toBinding, undefined)
        assert.deepEqual([detached.toX, detached.toY], [700, releaseY])
        assert.deepEqual(detached.fromBinding, initial.fromBinding)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers[0], edited)
        await page.keyboard.press('Control+y')
        assert.deepEqual((await boardPanel(page)).layers[0], detached)
    })
}

for (const {edgeY, nearY} of cartesian({edgeY: [230, 170], nearY: [203, 195]})) {
    test(`an elbow retains the chosen edge offset and snaps a nearby point to the midpoint [${edgeY}, ${nearY}]`, async t => {
        const page = await boxes(t)
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Elbow')
        await drag(page, [405, 200], [695, 200])
        await drag(page, [694, 200], [700, edgeY])
        await drag(page, [406, 200], [400, nearY])
        await drag(page, [750, 160], [750, 280])
        const [arrow] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(arrow), [406, 200, 694, edgeY + 120])
    })
}

for (const {centerX, edgeX} of cartesian({centerX: [350, 750], edgeX: [404, 696]})) {
    test(`a click without a drag on a center or an edge creates no arrow or undo entry [${centerX}, ${edgeX}]`, async t => {
        const page = await boxes(t)
        await page.keyboard.press('a')
        for (const [x, y] of [[centerX, 200], [edgeX, 170]]) {
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
            await page.mouse.up()
            assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })
}

for (const {startX, route} of cartesian({startX: [350, 750], route: ['Straight', 'Elbow']})) {
    test(`Alt pins a center at either end and works without a further pointer move [${startX}, ${route}]`, async t => {
        const page = await boxes(t)
        await page.keyboard.press('a')
        if (route !== 'Straight') {
            await choose(page, 'Route', route)
        }

        const endX = 1100 - startX
        await page.mouse.move(startX, 200)
        await page.keyboard.down('Alt')
        await page.mouse.down()
        await page.keyboard.up('Alt')
        await page.mouse.move(endX, 200)
        await page.keyboard.down('Alt')
        await page.mouse.up()
        await page.keyboard.up('Alt')
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.mode, 'inside')
        assert.equal(arrow.toBinding.mode, 'inside')
        assert.deepEqual(endpoints(arrow), [startX, 200, endX, 200])
    })
}

for (const {diamond, ellipse} of cartesian({
    diamond: [{y: 180, local: 0.25}, {y: 220, local: 0.75}],
    ellipse: [{y: 176, local: 0.1}, {y: 224, local: 0.9}],
})) {
    test(`a diamond slope and a wide ellipse keep distinct edge points through resize and reload [${diamond.y}, ${ellipse.y}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await drag(page, [300, 160], [400, 240])
        await page.keyboard.press('o')
        await drag(page, [600, 180], [1000, 220])
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Elbow')
        await drag(page, [375, diamond.y], [680, ellipse.y])
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.mode, 'orbit')
        assert.equal(arrow.toBinding.mode, 'orbit')
        assert.deepEqual([arrow.fromBinding.x, arrow.fromBinding.y], [0.75, diamond.local])
        assert.ok(Math.abs(arrow.toBinding.x - 0.2) < 0.005)
        assert.ok(Math.abs(arrow.toBinding.y - ellipse.local) < 0.005)
        await page.locator('.canvas-objects button').last().press('Space')
        await drag(page, [400, 240], [500, 320])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        const [resized] = (await boardPanel(page)).layers
        assert.deepEqual(resized.fromBinding, arrow.fromBinding)
        assert.deepEqual(resized.toBinding, arrow.toBinding)
        assert.ok(Math.abs(resized.fromX - 453.75) < 0.1)
    })
}

for (const {steer, detachY} of cartesian({steer: [{y: 242, shaftY: 238}, {y: 200, shaftY: 204}], detachY: [325, 165]})) {
    test(`dragging the endpoint across a border reveals a separate focus handle that steers the outside shaft [${steer.y}, ${detachY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [344, 167], [466, 301])
        await page.keyboard.press('r')
        await drag(page, [734, 117], [862, 325])
        await connect(page, [471, 264], [728, 221])
        const latest = async () => (await boardPanel(page)).layers[0]
        const initial = await latest()
        const {mouse, keyboard} = page
        await mouse.move(initial.fromX, initial.fromY)
        await mouse.down()
        for (const [x, y] of [[492, 268], [480, 268], [474, 257], [468, 278], [442, 273], [460, 280], [471, 273]]) {
            await mouse.move(x, y)
        }

        await mouse.up()
        const placed = await latest()
        assert.deepEqual(endpoints(placed), [472, 273, 728, 222])
        const focus = a => [344 + a.fromBinding.x * 122, 167 + a.fromBinding.y * 134]
        const [x, y] = focus(placed)
        assert.ok(Math.abs(x - 445.16) < 0.1 && Math.abs(y - 278.11) < 0.1)
        const canvas = page.locator('#id-canvas')
        await mouse.move(x, y)
        assert.equal(await canvas.evaluate(c => getComputedStyle(c).cursor), 'pointer')
        const guide = () => canvas.evaluate(async c => {
            await new Promise(requestAnimationFrame)
            const ctx = c.getContext('2d')
            return Array.from({length: 12}, (_, i) => ctx.getImageData(451 + i, 277 - i / 5, 1, 1).data[3])
        })

        const pixels = await guide()
        assert.ok(pixels.some(v => v > 0) && pixels.some(v => !v))
        await keyboard.down('Shift')
        await mouse.down()
        for (const [u, v] of [[403, 225], [379, 251], [401, 245], [405, steer.y]]) {
            await mouse.move(u, v)
        }

        await mouse.up()
        await keyboard.up('Shift')
        const adjusted = await latest()
        assert.deepEqual(focus(adjusted).map(Math.round), [405, steer.y])
        assert.equal(adjusted.fromBinding.mode, 'orbit')
        assert.deepEqual(adjusted.toBinding, placed.toBinding)
        assert.deepEqual(endpoints(adjusted), [472, steer.shaftY, 728, 221])
        await mouse.move(405, steer.y)
        await mouse.down()
        await mouse.move(605, 300)
        await keyboard.press('Escape')
        await mouse.up()
        assert.deepEqual(await latest(), adjusted)
        await keyboard.press('Control+z')
        assert.deepEqual(await latest(), placed)
        await keyboard.press('Control+y')
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        assert.deepEqual(await latest(), adjusted)
        await page.locator('.canvas-objects button').first().press('Space')
        await drag(page, [405, steer.y], [555, detachY])
        const detached = await latest()
        assert.equal(detached.fromBinding, undefined)
        assert.deepEqual(endpoints(detached).slice(0, 2), [555, detachY])
        assert.deepEqual(detached.toBinding, placed.toBinding)
    })
}

for (const {y, releaseX} of cartesian({y: [180, 220], releaseX: [405, 400]})) {
    test(`a straight arrow crossing one box keeps distinct ends after release and rebinding [${y}, ${releaseX}]`, async t => {
        const page = await boxes(t)
        const send = await mouseInput(page)
        await page.keyboard.press('a')
        await send('mousePressed', 295, y)
        await send('mouseMoved', 360, y)
        await send('mouseReleased', releaseX, y)
        const [arrow, , box] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(arrow), [300, y, 400, y])
        assert.equal(arrow.fromBinding.nodeId, box.nodeId)
        assert.equal(arrow.toBinding.nodeId, box.nodeId)
        await drag(page, [400, y], [550, y])
        await drag(page, [550, y], [releaseX, y])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), [300, y, 400, y])
    })
}

for (const {startX, releaseX} of cartesian({startX: [695, 686], releaseX: [405, 414]})) {
    test(`a zero-length snap cannot swallow the opposite release point [${startX}, ${releaseX}]`, async t => {
        const page = await boxes(t)
        const send = await mouseInput(page)
        await page.keyboard.press('a')
        await send('mousePressed', startX, 200)
        await send('mouseMoved', startX + 1, 200)
        await send('mouseReleased', releaseX, 200)
        const [arrow] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(arrow), [694, 200, 406, 200])
    })
}

for (const {tool, axis} of cartesian({
    tool: [{name: 'arrow', key: 'a'}, {name: 'line', key: 'l'}],
    axis: [
        {name: 'horizontal', start: [500, 300], draw: [720, 319], tip: [720, 300], end: [800, 324], tail: [440, 274], expected: [440, 300, 800, 300]},
        {name: 'vertical', start: [500, 240], draw: [519, 460], tip: [500, 460], end: [524, 540], tail: [474, 180], expected: [500, 180, 500, 540]},
    ],
})) {
    test(`Shift keeps the ${tool.name} ${axis.name} when drawing and adjusting either endpoint`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool.key)
        await page.keyboard.down('Shift')
        await drag(page, axis.start, axis.draw)
        await drag(page, axis.tip, axis.end)
        await drag(page, axis.start, axis.tail)
        await page.keyboard.up('Shift')
        assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), axis.expected)
        await page.keyboard.press('Delete')
    })
}

for (const {end, dy} of cartesian({end: ['from', 'to'], dy: [150, -150]})) {
    test(`Shift snaps about the opposite binding focus regardless of drag samples [${end}, ${dy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 180], [540, 380])
        const bound = [544, 300]
        const free = [730, 300]
        const results = []
        for (const steps of [1, 20]) {
            await connectAt(page, end, free, bound)
            await page.keyboard.down('Shift')
            await drag(page, free, [670, 300 + dy], steps)
            await page.keyboard.up('Shift')
            results.push((await boardPanel(page)).layers[0])
            await page.keyboard.press('Delete')
        }

        const [arrow, sampled] = results
        assert.deepEqual(arrow, sampled)
        const slope = (arrow.toY - arrow.fromY) / (arrow.toX - arrow.fromX)
        assert.ok(Math.abs(slope - Math.sign(dy) * Math.tan(Math.PI / 6)) < 1e-9)
    })
}

function pixel(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data)
    }, [x, y])
}

for (const {end, focusY} of cartesian({end: ['from', 'to'], focusY: [300, 270]})) {
    test(`rebinding a focus handle lifts the arrow without highlighting the target outline [${end}, ${focusY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 180], [540, 380])
        await connectAt(page, end, [544, 300], [730, 300])
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [580, 240], [680, 360])
        const original = (await boardPanel(page)).layers
        await page.locator('.canvas-objects button').nth(1).press('Space')
        await page.mouse.move(460, 300)
        await page.mouse.down()
        await page.mouse.move(630, focusY)
        assert.deepEqual(await pixel(page, 630, 240), [30, 30, 30, 255])
        await page.mouse.up()
        const [arrow, target] = (await boardPanel(page)).layers
        assert.equal(arrow.type, 'arrow')
        assert.equal(target.nodeId, original[0].nodeId)
        assert.deepEqual(arrow[end + 'Binding'], {nodeId: target.nodeId, mode: 'orbit', x: 0.5, y: (focusY - 240) / 120})
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
    })
}

for (const {end, dropX} of cartesian({end: ['to', 'from'], dropX: [780, 820]})) {
    test(`rebinding lifts an older arrow just over its filled target in the same undo step [${end}, ${dropX}]`, async t => {
        const page = await editor(t)
        await connectAt(page, end, [650, 300], [500, 300])
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [700, 230], [860, 370])
        await page.keyboard.press('d')
        await drag(page, [400, 400], [500, 500])
        const original = (await boardPanel(page)).layers
        await page.mouse.click(550, 300)
        await page.mouse.move(650, 300)
        await page.mouse.down()
        await page.mouse.move(dropX, 300)
        assert.deepEqual(await pixel(page, 750, 300), [30, 30, 30, 255])
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.deepEqual((await boardPanel(page)).layers, original)
        await drag(page, [650, 300], [dropX, 300])
        await page.keyboard.press('Escape')
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(shape => shape.type), ['diamond', 'arrow', 'rect'])
        assert.deepEqual(layers[1][end + 'Binding'], {nodeId: layers[2].nodeId, mode: 'inside', x: (dropX - 700) / 160, y: 0.5})
        assert.deepEqual(await pixel(page, 750, 300), [30, 30, 30, 255])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
        await page.keyboard.press('Control+Shift+z')
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor({state: 'attached'})
        assert.deepEqual((await boardPanel(page)).layers, layers)
    })
}

for (const {startY, release} of cartesian({startY: [290, 270], release: [[750, 300], [790, 260]]})) {
    test(`pressing Shift during creation constrains the shaft from its snapped midpoint [${startY}, ${release}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 180], [540, 380])
        await page.keyboard.press('a')
        await page.mouse.move(545, startY)
        await page.mouse.down()
        await page.mouse.move(740, 310)
        await page.keyboard.down('Shift')
        await page.mouse.move(...release)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), [546, 280, release[0], 280])
    })
}

for (const {end, source, offset} of cartesian({
    end: ['from', 'to'],
    source: [
        {name: 'outline', press: 405, focus: 400, start: 406, gap: 12},
        {name: 'inside', press: 395, focus: 395, start: 395, gap: 6},
        {name: 'free', press: 416, focus: 416, start: 416, gap: 6},
    ],
    offset: [0, 15],
})) {
    test(`a moving diamond cannot invert a straight arrow at its ${end} end [${source.name}, dy=${offset}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [240, 185], [400, 315])
        await page.keyboard.press('d')
        await drag(page, [600, 160], [810, 340])
        await connectAt(page, end, [595, 250], [source.press, 250])
        const [original] = (await boardPanel(page)).layers
        const positions = arrow => {
            const {fromX, fromY, toX, toY} = arrow
            const points = [[fromX, fromY], [toX, toY]]
            return end === 'to' ? points : points.reverse()
        }

        assert.deepEqual(positions(original), [[source.start, 250], [594, 250]])
        const close = source.focus + source.gap
        await drag(page, [757, 295], [close + 157, 295])
        const [near] = (await boardPanel(page)).layers
        const spacing = source.name === 'outline' ? 1 : 0
        assert.deepEqual(positions(near), [[source.focus + spacing, 250], [close - spacing, 250]])
        await drag(page, [close + 157, 295], [467, 295 + offset])
        const [overlap] = (await boardPanel(page)).layers
        assert.deepEqual(positions(overlap), [[source.focus, 250], [310, 250 + offset]])
        assert.deepEqual(overlap.fromBinding, original.fromBinding)
        assert.deepEqual(overlap.toBinding, original.toBinding)
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        const [restored] = (await boardPanel(page)).layers
        assert.deepEqual(restored, overlap)
        await drag(page, [467, 295 + offset], [757, 295])
        const [separated] = (await boardPanel(page)).layers
        assert.deepEqual(separated, original)
    })
}

for (const {left, right, end} of cartesian({
    left: ['r', 'o', 'd'],
    right: ['r', 'o', 'd'],
    end: ['from', 'to'],
})) {
    test(`straight arrow stays visible at contact and follows both outlines after crossing [${left}, ${right}, ${end}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(left)
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.press(right)
        await drag(page, [600, 200], [700, 300])
        await connectAt(page, end, [595, 250], [405, 250])
        await drag(page, [650, 200], [450, 200])
        const [contact] = (await boardPanel(page)).layers
        const moving = end === 'to' ? contact.toX : contact.fromX
        const fixed = end === 'to' ? contact.fromX : contact.toX
        assert.ok(fixed < 400 && moving > 400, `contact at ${fixed} → ${moving}`)
        await page.mouse.move(450, 200)
        await page.mouse.down()
        await page.mouse.move(390, 200)
        const visible = await page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            return canvas.getContext('2d').getImageData(370, 250, 1, 1).data[3]
        })

        assert.ok(visible, 'The shaft should remain visible during overlap')
        await page.mouse.move(160, 200)
        await page.mouse.up()
        const [crossed] = (await boardPanel(page)).layers
        const expected = end === 'to' ? [294, 250, 216, 250] : [216, 250, 294, 250]
        assert.deepEqual(endpoints(crossed), expected)
        assert.deepEqual(crossed.fromBinding, contact.fromBinding)
        assert.deepEqual(crossed.toBinding, contact.toBinding)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers[0], contact)
    })
}
