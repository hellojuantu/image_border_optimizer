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

function assertCoordinates(actual, expected) {
    assert.equal(actual.length, expected.length)
    for (const [index, value] of actual.entries()) {
        assert.ok(Math.abs(value - expected[index]) < 0.05, `Expected [${expected}], received [${actual}]`)
    }
}

for (const {end, source, offset} of cartesian({
    end: ['from', 'to'],
    source: [
        {name: 'outline', press: 405, focus: 400, start: 406, close: 412, forward: [406, 250.5, 412.26, 251], reverse: [400, 250.01, 406.28, 250.52]},
        {name: 'inside', press: 395, focus: 395, start: 395, close: 412, forward: [395, 250.01, 412.26, 251], reverse: [395, 250.01, 406.27, 250.66]},
        {name: 'free', press: 416, focus: 416, start: 416, close: 428, forward: [416, 250, 428.26, 251], reverse: [416, 250, 428.26, 251]},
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
            return end === 'to' ? [fromX, fromY, toX, toY] : [toX, toY, fromX, fromY]
        }

        assertCoordinates(positions(original), [source.start, 250, 594.27, 250.97])
        const {close} = source
        await drag(page, [757, 295], [close + 157, 295])
        const [near] = (await boardPanel(page)).layers
        const expected = end === 'to' ? source.forward : source.reverse
        assertCoordinates(positions(near), expected)
        await drag(page, [close + 157, 295], [467, 295 + offset])
        const [overlap] = (await boardPanel(page)).layers
        assertCoordinates(positions(overlap), [source.focus, 250, 310.26, 251 + offset])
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

async function shaftAlpha(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3]
    }, [x, y])
}

for (const {left, right, end} of cartesian({
    left: ['r', 'o', 'd'],
    right: ['r', 'o', 'd'],
    end: ['from', 'to'],
})) {
    test(`straight arrow follows its anchors through contact and updates each end independently [${left}, ${right}, ${end}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(left)
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.press(right)
        await drag(page, [600, 200], [700, 300])
        await connectAt(page, end, [595, 250], [405, 250])
        await drag(page, [650, 200], [450, 200])
        const [contact] = (await boardPanel(page)).layers
        const leftY = left === 'd' ? 251 : 250
        const rightY = right === 'd' ? 251 : 250
        const startY = end === 'to' ? leftY : rightY
        const tipY = end === 'to' ? rightY : leftY
        assert.deepEqual(endpoints(contact), [400, startY, 400, tipY])
        await page.mouse.move(450, 200)
        await page.mouse.down()
        await page.mouse.move(390, 200)
        assert.ok(await shaftAlpha(page, 370, 250), 'The shaft should remain visible during overlap')
        await page.mouse.move(265, 200)
        await page.mouse.up()
        const [partial] = (await boardPanel(page)).layers
        const overlap = end === 'to' ? [294, tipY, 215, tipY] : [321, tipY, 400, tipY]
        assert.deepEqual(endpoints(partial), overlap)
        await drag(page, [265, 200], [160, 200])
        const [crossed] = (await boardPanel(page)).layers
        const expected = end === 'to' ? [294, startY, 216, tipY] : [216, startY, 294, tipY]
        assert.deepEqual(endpoints(crossed), expected)
        assert.deepEqual(crossed.fromBinding, contact.fromBinding)
        assert.deepEqual(crossed.toBinding, contact.toBinding)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers[0], partial)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers[0], contact)
        await drag(page, [450, 200], [650, 200])
        const initial = end === 'to' ? [406, startY, 594, tipY] : [594, startY, 406, tipY]
        assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), initial)
    })
}

for (const {end, dy} of cartesian({end: ['from', 'to'], dy: [-15, 15]})) {
    test(`a diagonal diamond crossing keeps the tip on its focus and paints the shaft during the drag [${end}, ${dy}]`, async t => {
        const page = await editor(t)
        for (const x of [300, 600]) {
            await page.keyboard.press('d')
            await drag(page, [x, 200], [x + 100, 300])
        }

        await connectAt(page, end, [595, 250], [405, 250])
        await drag(page, [650, 200], [462, 200 + dy])
        const [close] = (await boardPanel(page)).layers
        const tip = end === 'to' ? [412.13, 251 + dy] : [399.87, 251]
        assertCoordinates([close.toX, close.toY], tip)
        await page.mouse.move(462, 200 + dy)
        await page.mouse.down()
        await page.mouse.move(240, 200 + dy)
        const x = end === 'to' ? 245 : 345
        const alpha = await shaftAlpha(page, x, Math.floor(251 + dy * (400 - x) / 210))
        assert.ok(alpha, 'The shaft should cross the inside of the diamond with the tip')
        await page.mouse.up()
        const [crossed] = (await boardPanel(page)).layers
        const crossedTip = end === 'to' ? [190.13, 251 + dy] : [399.87, 251]
        assertCoordinates([crossed.toX, crossed.toY], crossedTip)
    })
}

for (const {source, target, press} of cartesian({
    source: ['r', 'o', 'd'],
    target: ['o', 'r', 'd'],
    press: [558, 560, 565],
})) {
    test(`fixed and orbit tails follow distinct paths across the far edge [${source}, ${target}, x=${press}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(source)
        await drag(page, [300, 200], [560, 420])
        await page.keyboard.press(target)
        await drag(page, [700, 227], [866, 393])
        await connect(page, [press, 310], [701, 310])
        const [original] = (await boardPanel(page)).layers
        const fixed = press === 558 || (source === 'r' && press === 560)
        const start = fixed ? press : 566
        assert.equal(original.fromBinding.mode, fixed ? 'inside' : 'orbit')
        const snappedDiamond = source === 'd' && press === 565
        const startY = snappedDiamond ? 311 : 310
        assert.deepEqual(endpoints(original), [start, startY, 701, 310])
        await page.mouse.move(783, 227)
        await page.mouse.down()
        await page.mouse.move(403, 227)
        assert.ok(await shaftAlpha(page, 506, 310))
        await page.mouse.move(343, 227)
        const ink = await shaftAlpha(page, 506, 310)
        assert.equal(ink > 0, fixed)
        assert.ok(await shaftAlpha(page, 280, 310))

        await page.mouse.up()
        const [nested] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(nested), [fixed ? press : 294, 310, 261, 310])
        assert.deepEqual(nested.fromBinding, original.fromBinding)
        assert.deepEqual(nested.toBinding, original.toBinding)
        await drag(page, [343, 227], [783, 227])
        assert.deepEqual((await boardPanel(page)).layers[0], original)
    })
}

for (const {order, fill} of cartesian({
    order: ['front', 'back'],
    fill: ['Rose', 'Clear'],
})) {
    test(`the ${order} rectangle with ${fill} fill affects arrow visibility without moving either endpoint`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 250], [510, 370])
        await page.keyboard.press('r')
        await drag(page, [340, 105], [585, 275])
        await connect(page, [509, 310], [341, 190])
        const [original] = (await boardPanel(page)).layers
        await page.mouse.click(300, 310)
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        if (order === 'front') {
            await page.getByRole('button', {name: 'Bring to front', exact: true}).click()
        }

        await page.keyboard.press('Escape')
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.find(layer => layer.type === 'arrow'), original)
        const covered = order === 'front' && fill === 'Rose'
        const ink = [30, 30, 30, 255]
        const color = covered ? [255, 201, 201, 255] : ink
        assert.deepEqual(await pixel(page, 454, 270), color)
        assert.deepEqual(await pixel(page, 370, 274), color)
        assert.deepEqual(await pixel(page, 356, 200), ink)
    })
}

for (const {press, y} of cartesian({press: [560, 561], y: [100, 520]})) {
    test(`a vertical pass distinguishes a border start from an outside snap [x=${press}, y=${y}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 200], [560, 420])
        await page.keyboard.press('o')
        await drag(page, [700, 227], [866, 393])
        await connect(page, [press, 310], [701, 310])
        await drag(page, [783, 227], [408, y - 83])
        const [arrow] = (await boardPanel(page)).layers
        const edgeY = y < 310 ? 194 : 426
        const tail = press === 560 ? [560, 310] : [431, edgeY]
        assert.deepEqual(endpoints(arrow), [...tail, 326, y])
        assert.equal(arrow.fromBinding.mode, press === 560 ? 'inside' : 'orbit')
    })
}

for (const {fill, order} of cartesian({fill: ['Rose', 'Clear'], order: ['front', 'back']})) {
    test(`a moved ${fill} circle at the ${order} changes only the covered part of a bound arrow`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 250], [510, 370])
        await page.keyboard.press('o')
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await drag(page, [600, 135], [760, 295])
        await connect(page, [509, 310], [601, 215])
        await drag(page, [680, 295], [410, 224])
        const [arrow] = (await boardPanel(page)).layers
        assert.deepEqual(endpoints(arrow), [509, 310, 331, 144])
        const action = order === 'front' ? 'Bring to front' : 'Send to back'
        await page.getByRole('button', {name: action, exact: true}).click()
        await page.keyboard.press('Escape')
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.find(layer => layer.type === 'arrow'), arrow)
        const covered = order === 'front' && fill === 'Rose'
        const ink = [30, 30, 30, 255]
        assert.deepEqual(await pixel(page, 391, 200), covered ? [255, 201, 201, 255] : ink)
        assert.deepEqual(await pixel(page, 430, 237), ink)
    })
}

for (const {tool, end} of cartesian({tool: ['r', 'o', 'd'], end: ['from', 'to']})) {
    test(`a free end leaves ten pixels of shaft on either side of its target [${tool}, ${end}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await drag(page, [600, 200], [700, 300])
        await connectAt(page, end, [595, 250], [416, 250])
        let handle = 650
        for (const [left, expected] of [[433, 427], [432, 426], [431, 431], [301, 301], [300, 406], [299, 405]]) {
            await drag(page, [handle, 200], [left + 50, 200])
            handle = left + 50
            const [arrow] = (await boardPanel(page)).layers
            const xs = end === 'to' ? [arrow.fromX, arrow.toX] : [arrow.toX, arrow.fromX]
            assert.deepEqual(xs.map(Math.round), [416, expected], `left edge at ${left}`)
        }
    })
}

for (const {end, target} of cartesian({
    end: ['from', 'to'],
    target: [
        {tool: 'r', handle: [360, 320], expected: [358, 306, 352, 314]},
        {tool: 'o', handle: [472, 200], expected: [406, 250, 416, 250]},
    ],
})) {
    test(`two bound ends keep their outlines at the minimum shaft length [${end}, ${target.tool}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.press(target.tool)
        await drag(page, [600, 200], [700, 300])
        await connectAt(page, end, [595, 250], [405, 250])
        await drag(page, [650, 200], target.handle)
        const [arrow] = (await boardPanel(page)).layers
        const [x, y, u, v] = endpoints(arrow)
        const actual = end === 'to' ? [x, y, u, v] : [u, v, x, y]
        assert.deepEqual(actual, target.expected)
    })
}

for (const {end, source} of cartesian({
    end: ['from', 'to'],
    source: [
        {
            tool: 'r',
            contact: {from: [397.13, 252.7, 400, 250.01], to: [340.13, 306, 340.13, 306]},
            crossed: {from: [284.46, 282.21, 400, 250.01], to: [294, 279.56, 199.13, 306]},
        },
        {
            tool: 'o',
            contact: {from: [397.13, 252.7, 400, 250.01], to: [340.92, 305.26, 340.13, 306]},
            crossed: {from: [284.46, 282.21, 301.24, 277.54], to: [301.24, 277.54, 284.46, 282.21]},
        },
    ],
})) {
    test(`a diamond passes the opposite outline without losing either binding [${end}, ${source.tool}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(source.tool)
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.press('d')
        await drag(page, [600, 200], [700, 300])
        await connectAt(page, end, [595, 250], [405, 250])
        const [original] = (await boardPanel(page)).layers
        const verify = async expected => {
            const [arrow] = (await boardPanel(page)).layers
            assertCoordinates([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], expected)
            assert.deepEqual(arrow.fromBinding, original.fromBinding)
            assert.deepEqual(arrow.toBinding, original.toBinding)
        }

        await drag(page, [650, 200], [390, 255])
        await verify(source.contact[end])
        await drag(page, [390, 255], [249, 255])
        await verify(source.crossed[end])
        await page.keyboard.press('Control+z')
        await verify(source.contact[end])
    })
}

for (const {source, target} of cartesian({
    source: [{key: 'r', point: [431.67, 273.33]}, {key: 'o', point: [455.01, 275.79]}],
    target: [{key: 'r', point: [400, 250.01]}, {key: 'd', point: [399.87, 251]}],
})) {
    test(`the starting focus follows the pointer before the tip snaps [${source.key}, ${target.key}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(target.key)
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.press(source.key)
        await drag(page, [600, 200], [700, 300])
        await connect(page, [595, 270], [405, 250])
        await drag(page, [650, 200], [455, 200])
        const [arrow] = (await boardPanel(page)).layers
        assertCoordinates([arrow.fromX, arrow.fromY], source.point)
        assertCoordinates([arrow.toX, arrow.toY], target.point)
    })
}

for (const {end, rotated} of cartesian({end: ['from', 'to'], rotated: [false, true]})) {
    test(`a tangent drag binds at the pointer instead of the ellipse axis [${end}, rotated=${rotated}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('o')
        await drag(page, [480, 340], [960, 380])
        if (rotated) {
            await page.keyboard.down('Shift')
            await drag(page, [720, 316], [820, 360])
            await page.keyboard.up('Shift')
        }

        const opposite = rotated ? [690, 135] : [495, 330]
        const near = rotated ? [690, 515] : [875, 330]
        const far = rotated ? [689, 515] : [875, 329]
        await connectAt(page, end, far, opposite)
        await connectAt(page, end, near, opposite)
        const [bound, free, ellipse] = (await boardPanel(page)).layers
        assert.equal(free[end + 'Binding'], undefined)
        assert.equal(bound[end + 'Binding'].nodeId, ellipse.nodeId)
        assert.equal(bound[end + 'Binding'].mode, 'orbit')
        assertCoordinates([bound[end + 'X'], bound[end + 'Y']], near)
    })
}

for (const {end, height} of cartesian({end: ['from', 'to'], height: [160, 300]})) {
    test(`an exterior focus stays attached after stretching a flat ellipse [${end}, ${height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('o')
        await drag(page, [500, 300], [660, 320])
        await connectAt(page, end, [540, 290], [300, 290])
        const [initial] = (await boardPanel(page)).layers
        assert.equal(initial[end + 'Binding'].mode, 'orbit')
        const row = page.locator('.canvas-objects button').nth(1)
        await row.press('Space')
        await drag(page, [660, 320], [660, 300 + height])
        await page.reload()
        await row.waitFor()
        const [arrow, ellipse] = (await boardPanel(page)).layers
        assert.equal(ellipse.h, height)
        assert.deepEqual(arrow[end + 'Binding'], initial[end + 'Binding'])
        const x = arrow[end + 'X'] - 580
        const y = arrow[end + 'Y'] - 300 - height / 2
        assert.ok(Math.abs(Math.hypot(x / 86, y / (height / 2 + 6)) - 1) < 0.01)
    })
}

for (const {end, width} of cartesian({end: ['from', 'to'], width: [10, 12]})) {
    test(`overlapping midpoint ranges snap to the nearer side of a narrow box [${end}, ${width}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await drag(page, [500, 160], [500 + width, 440])
        const opposite = [470, 100]
        await connectAt(page, end, [500 + width - 17, 300], opposite)
        await connectAt(page, end, [500 + width - 16, 300], opposite)
        const [near, far, box] = (await boardPanel(page)).layers
        assert.deepEqual(near[end + 'Binding'], {nodeId: box.nodeId, mode: 'orbit', x: 0, y: 0.5})
        assert.deepEqual(endpoints(near), endpoints(far))
    })
}

for (const {axis, position} of cartesian({
    axis: ['x', 'y'],
    position: [
        {x: 384, tailY: 302.12},
        {x: 383, tailY: 303},
        {x: 380, tailY: 305.15},
    ],
})) {
    test(`a straight arrow enters a rectangle from an outside focus [${axis}, ${position.x}]`, async t => {
        const page = await editor(t)
        const point = (x, y) => axis === 'x' ? [x, y] : [y, x - 100]
        await page.keyboard.press('o')
        await drag(page, point(300, 190), point(391, 311))
        await page.keyboard.press('r')
        await drag(page, point(600, 217), point(801, 284))
        await connect(page, point(590, 280), point(396, 250))
        const [original] = (await boardPanel(page)).layers
        await drag(page, point(700, 217), point(position.x + 100, 255))
        const [arrow] = (await boardPanel(page)).layers
        assertCoordinates([arrow.fromX, arrow.fromY], point(position.x - 6, position.tailY))
        assertCoordinates([arrow.toX, arrow.toY], point(391, 250.51))
        assert.deepEqual(arrow.fromBinding, original.fromBinding)
        assert.deepEqual(arrow.toBinding, original.toBinding)
    })
}

for (const {axis, rounded} of cartesian({axis: ['x', 'y'], rounded: [false, true]})) {
    test(`a straight arrow follows the corner exit past a side entry [${axis}, rounded=${rounded}]`, async t => {
        const page = await editor(t)
        const point = (x, y) => axis === 'x' ? [x, y] : [y, x - 100]
        await page.keyboard.press('r')
        if (rounded) {
            await page.getByRole('button', {name: 'Round', exact: true}).click()
            await drag(page, point(600, 200), point(800, 400))
            await connect(page, point(590, 500), point(590, 240))
        } else {
            await drag(page, point(300, 190), point(391, 311))
            await page.keyboard.press('r')
            await drag(page, point(600, 217), point(801, 284))
            await connect(page, point(590, 280), point(396, 250))
        }

        const [original] = (await boardPanel(page)).layers
        const [x, y] = rounded ? [400, 284] : [258, 184]
        await drag(page, point(700, rounded ? 200 : 217), point(x, y))
        const [side] = (await boardPanel(page)).layers
        await drag(page, point(x, y), point(x, y - 1))
        const [corner] = (await boardPanel(page)).layers
        if (rounded) {
            assertCoordinates([side.toX, side.toY], point(506, 450.72))
            assertCoordinates([corner.toX, corner.toY], point(506, 450.44))
        } else {
            assertCoordinates([side.fromX, side.fromY], point(365, 250.14))
            assertCoordinates([corner.fromX, corner.fromY], point(365, 250.03))
        }

        assert.deepEqual(corner.fromBinding, original.fromBinding)
        assert.deepEqual(corner.toBinding, original.toBinding)
    })
}
