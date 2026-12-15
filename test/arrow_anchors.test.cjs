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

function endpoints({fromX, fromY, toX, toY}) {
    return [fromX, fromY, toX, toY].map(Math.round)
}

test('three straight arrows retain distinct edge positions, gaps and hit targets after reload', async t => {
    const page = await boxes(t)
    for (const y of [170, 200, 230]) {
        await connect(page, [404, y], [696, y])
    }

    await page.reload()
    const rows = page.locator('.canvas-objects button')
    await rows.nth(4).waitFor()
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.slice(0, 3).map(endpoints), [[406, 230, 694, 230], [406, 200, 694, 200], [406, 170, 694, 170]])
    for (const [i, y] of [230, 200, 170].entries()) {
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

test('inside points on different nodes follow local coordinates through rotation and translation', async t => {
    const page = await boxes(t)
    await connect(page, [375, 180], [725, 220])
    await page.mouse.click(300, 220)
    await page.keyboard.down('Shift')
    await drag(page, [350, 136], [450, 200])
    await page.keyboard.up('Shift')
    await drag(page, [750, 160], [850, 260])
    const [arrow, right, left] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(arrow), [370, 225, 825, 320])
    assert.deepEqual(arrow.fromBinding, {nodeId: left.nodeId, mode: 'inside', x: 0.75, y: 0.25})
    assert.deepEqual(arrow.toBinding, {nodeId: right.nodeId, mode: 'inside', x: 0.25, y: 0.75})
})

test('rebinding one tip survives cancellation and undo of a Ctrl detach', async t => {
    const page = await boxes(t)
    await connect(page, [400, 170], [700, 170])
    const [initial, right] = (await boardPanel(page)).layers
    await drag(page, [694, 170], [725, 220])
    const [edited] = (await boardPanel(page)).layers
    assert.deepEqual(edited.toBinding, {nodeId: right.nodeId, mode: 'inside', x: 0.25, y: 0.75})
    assert.deepEqual(edited.fromBinding, initial.fromBinding)
    await page.mouse.move(725, 220)
    await page.mouse.down()
    await page.mouse.move(700, 230)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual((await boardPanel(page)).layers[0], edited)
    await page.locator('.canvas-objects button').first().press('Space')
    await page.mouse.move(725, 220)
    await page.mouse.down()
    await page.mouse.move(700, 230)
    await page.keyboard.down('Control')
    await page.mouse.up()
    await page.keyboard.up('Control')
    const [detached] = (await boardPanel(page)).layers
    assert.equal(detached.toBinding, undefined)
    assert.deepEqual([detached.toX, detached.toY], [700, 230])
    assert.deepEqual(detached.fromBinding, initial.fromBinding)
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers[0], edited)
    await page.keyboard.press('Control+y')
    assert.deepEqual((await boardPanel(page)).layers[0], detached)
})

test('an elbow retains the chosen edge offset and snaps a nearby point to the midpoint', async t => {
    const page = await boxes(t)
    await page.keyboard.press('a')
    await choose(page, 'Route', 'Elbow')
    await drag(page, [405, 200], [695, 200])
    await drag(page, [694, 200], [700, 230])
    await drag(page, [406, 200], [400, 203])
    await drag(page, [750, 160], [750, 280])
    const [arrow] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(arrow), [406, 200, 694, 350])
})

test('duplicating one box with the arrow remaps its anchor and releases the omitted end', async t => {
    const page = await boxes(t)
    await connect(page, [375, 180], [725, 220])
    await page.locator('.canvas-objects button').last().press('Shift+Space')
    await page.keyboard.press('Control+d')
    const [copy, box, original, right, left] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(copy), [391, 196, 741, 236])
    assert.notEqual(box.nodeId, left.nodeId)
    assert.deepEqual(copy.fromBinding, {...original.fromBinding, nodeId: box.nodeId})
    assert.equal(copy.toBinding, undefined)
    assert.equal(original.fromBinding.nodeId, left.nodeId)
    assert.equal(original.toBinding.nodeId, right.nodeId)
})

test('a click without a drag on a center or an edge creates no arrow or undo entry', async t => {
    const page = await boxes(t)
    await page.keyboard.press('a')
    for (const [x, y] of [[350, 200], [404, 170]]) {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        await page.mouse.up()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
    }

    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('Alt pins a center at either end and works without a further pointer move', async t => {
    const page = await boxes(t)
    await page.keyboard.press('a')
    await page.mouse.move(350, 200)
    await page.keyboard.down('Alt')
    await page.mouse.down()
    await page.keyboard.up('Alt')
    await page.mouse.move(750, 200)
    await page.keyboard.down('Alt')
    await page.mouse.up()
    await page.keyboard.up('Alt')
    const [arrow] = (await boardPanel(page)).layers
    assert.equal(arrow.fromBinding.mode, 'inside')
    assert.equal(arrow.toBinding.mode, 'inside')
    assert.deepEqual(endpoints(arrow), [350, 200, 750, 200])
})

test('a diamond slope and a wide ellipse keep distinct edge points through resize and reload', async t => {
    const page = await editor(t)
    await page.keyboard.press('d')
    await drag(page, [300, 160], [400, 240])
    await page.keyboard.press('o')
    await drag(page, [600, 180], [1000, 220])
    await page.keyboard.press('a')
    await choose(page, 'Route', 'Elbow')
    await drag(page, [375, 180], [680, 176])
    const [arrow] = (await boardPanel(page)).layers
    assert.equal(arrow.fromBinding.mode, 'orbit')
    assert.equal(arrow.toBinding.mode, 'orbit')
    assert.deepEqual([arrow.fromBinding.x, arrow.fromBinding.y], [0.75, 0.25])
    assert.ok(Math.abs(arrow.toBinding.x - 0.2) < 0.005)
    assert.ok(Math.abs(arrow.toBinding.y - 0.1) < 0.005)
    await page.locator('.canvas-objects button').last().press('Space')
    await drag(page, [400, 240], [500, 320])
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor()
    const [resized] = (await boardPanel(page)).layers
    assert.deepEqual(resized.fromBinding, arrow.fromBinding)
    assert.deepEqual(resized.toBinding, arrow.toBinding)
    assert.ok(Math.abs(resized.fromX - 453.75) < 0.1)
})

test('dragging the endpoint across a border reveals a separate focus handle that steers the outside shaft', async t => {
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
    for (const [u, v] of [[403, 225], [379, 251], [401, 245], [405, 242]]) {
        await mouse.move(u, v)
    }

    await mouse.up()
    await keyboard.up('Shift')
    const adjusted = await latest()
    assert.deepEqual(focus(adjusted).map(Math.round), [405, 242])
    assert.equal(adjusted.fromBinding.mode, 'orbit')
    assert.deepEqual(adjusted.toBinding, placed.toBinding)
    assert.deepEqual(endpoints(adjusted), [472, 238, 728, 221])
    await mouse.move(405, 242)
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
    await drag(page, [405, 242], [555, 325])
    const detached = await latest()
    assert.equal(detached.fromBinding, undefined)
    assert.deepEqual(endpoints(detached).slice(0, 2), [555, 325])
    assert.deepEqual(detached.toBinding, placed.toBinding)
})

test('mirroring a connected group flips each local anchor once and undo restores both', async t => {
    const page = await boxes(t)
    await connect(page, [375, 180], [725, 220])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const [original] = (await boardPanel(page)).layers
    await page.keyboard.down('Alt')
    await drag(page, [800, 240], [300, 240], 1)
    await page.keyboard.up('Alt')
    const [flipped] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(flipped), [725, 180, 375, 220])
    assert.deepEqual(flipped.fromBinding, {...original.fromBinding, x: 0.25})
    assert.deepEqual(flipped.toBinding, {...original.toBinding, x: 0.75})
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers[0], original)
})

test('a straight arrow crossing one box keeps distinct ends after release and rebinding', async t => {
    const page = await boxes(t)
    const send = await mouseInput(page)
    await page.keyboard.press('a')
    await send('mousePressed', 295, 180)
    await send('mouseMoved', 360, 180)
    await send('mouseReleased', 405, 180)
    const [arrow, , box] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(arrow), [300, 180, 400, 180])
    assert.equal(arrow.fromBinding.nodeId, box.nodeId)
    assert.equal(arrow.toBinding.nodeId, box.nodeId)
    await drag(page, [400, 180], [550, 180])
    await drag(page, [550, 180], [405, 180])
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor()
    assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), [300, 180, 400, 180])
})

test('a zero-length snap cannot swallow the opposite release point', async t => {
    const page = await boxes(t)
    const send = await mouseInput(page)
    await page.keyboard.press('a')
    await send('mousePressed', 695, 200)
    await send('mouseMoved', 696, 200)
    await send('mouseReleased', 405, 200)
    const [arrow] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(arrow), [694, 200, 406, 200])
})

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

test('Shift snaps about the opposite binding focus regardless of drag samples', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 180], [540, 380])
    for (const end of ['from', 'to']) {
        const bound = [544, 300]
        const free = [730, 300]
        const points = end === 'to' ? [bound, free] : [free, bound]
        const results = []
        for (const steps of [1, 20]) {
            await connect(page, ...points)
            await page.keyboard.down('Shift')
            await drag(page, free, [670, 450], steps)
            await page.keyboard.up('Shift')
            results.push((await boardPanel(page)).layers[0])
            await page.keyboard.press('Delete')
        }

        const [arrow, sampled] = results
        assert.deepEqual(arrow, sampled)
        const slope = (arrow.toY - arrow.fromY) / (arrow.toX - arrow.fromX)
        assert.ok(Math.abs(slope - Math.tan(Math.PI / 6)) < 1e-9)
    }
})

function pixel(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data)
    }, [x, y])
}

test('rebinding a focus handle lifts the arrow without highlighting the target outline', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 180], [540, 380])
    await connect(page, [544, 300], [730, 300])
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [580, 240], [680, 360])
    const original = (await boardPanel(page)).layers
    await page.locator('.canvas-objects button').nth(1).press('Space')
    await page.mouse.move(460, 300)
    await page.mouse.down()
    await page.mouse.move(630, 300)
    assert.deepEqual(await pixel(page, 630, 240), [30, 30, 30, 255])
    await page.mouse.up()
    const [arrow, target] = (await boardPanel(page)).layers
    assert.equal(arrow.type, 'arrow')
    assert.equal(target.nodeId, original[0].nodeId)
    assert.deepEqual(arrow.fromBinding, {nodeId: target.nodeId, mode: 'orbit', x: 0.5, y: 0.5})
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
})

test('rebinding lifts an older arrow just over its filled target in the same undo step', async t => {
    const page = await editor(t)
    await connect(page, [500, 300], [650, 300])
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [700, 230], [860, 370])
    await page.keyboard.press('d')
    await drag(page, [400, 400], [500, 500])
    const original = (await boardPanel(page)).layers
    await page.mouse.click(550, 300)
    await page.mouse.move(650, 300)
    await page.mouse.down()
    await page.mouse.move(780, 300)
    assert.deepEqual(await pixel(page, 750, 300), [30, 30, 30, 255])
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual((await boardPanel(page)).layers, original)
    await drag(page, [650, 300], [780, 300])
    await page.keyboard.press('Escape')
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(shape => shape.type), ['diamond', 'arrow', 'rect'])
    assert.equal(layers[1].toBinding.nodeId, layers[2].nodeId)
    assert.deepEqual(await pixel(page, 750, 300), [30, 30, 30, 255])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
    await page.keyboard.press('Control+Shift+z')
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor({state: 'attached'})
    assert.deepEqual((await boardPanel(page)).layers, layers)
})

test('pressing Shift during creation constrains the shaft from its snapped midpoint', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 180], [540, 380])
    await page.keyboard.press('a')
    await page.mouse.move(545, 290)
    await page.mouse.down()
    await page.mouse.move(740, 310)
    await page.keyboard.down('Shift')
    await page.mouse.move(750, 300)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    assert.deepEqual(endpoints((await boardPanel(page)).layers[0]), [546, 280, 750, 280])
})
