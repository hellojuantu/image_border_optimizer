const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, choose, boardPanel} = require('../test-support/editor.cjs')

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
    const rows = page.locator('.layer-label')
    await rows.nth(4).waitFor()
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.slice(0, 3).map(endpoints), [[406, 230, 694, 230], [406, 200, 694, 200], [406, 170, 694, 170]])
    for (const [i, y] of [230, 200, 170].entries()) {
        await page.mouse.click(550, y)
        assert.equal(await rows.nth(i).getAttribute('aria-pressed'), 'true')
        assert.equal(layers[i].fromBinding.mode, 'orbit')
        assert.equal(layers[i].toBinding.mode, 'orbit')
    }

    await drag(page, [750, 200], [350, 500])
    const [, middle] = (await boardPanel(page)).layers
    assert.ok(middle.fromY > 240 && middle.toY < 460)
    assert.deepEqual(middle.fromBinding, layers[1].fromBinding)
    assert.deepEqual(middle.toBinding, layers[1].toBinding)
})

test('inside points on different nodes follow local coordinates through rotation and translation', async t => {
    const page = await boxes(t)
    await connect(page, [375, 180], [725, 220])
    await page.mouse.click(340, 220)
    await page.keyboard.down('Shift')
    await drag(page, [350, 136], [450, 200])
    await page.keyboard.up('Shift')
    await drag(page, [750, 180], [850, 280])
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
    await page.locator('.layer-label').first().click()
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
    await connect(page, [350, 200], [750, 200])
    await choose(page, 'Route', 'Elbow')
    await drag(page, [694, 200], [700, 230])
    await drag(page, [406, 200], [400, 203])
    await drag(page, [750, 180], [750, 300])
    const [arrow] = (await boardPanel(page)).layers
    assert.deepEqual(endpoints(arrow), [406, 200, 694, 350])
})

test('duplicating one box with the arrow remaps its anchor and releases the omitted end', async t => {
    const page = await boxes(t)
    await connect(page, [375, 180], [725, 220])
    await page.locator('.layer-label').last().click({modifiers: ['Shift']})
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
        assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle', 'Rectangle'])
    }

    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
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
    await connect(page, [375, 180], [680, 176])
    const [arrow] = (await boardPanel(page)).layers
    assert.equal(arrow.fromBinding.mode, 'orbit')
    assert.equal(arrow.toBinding.mode, 'orbit')
    assert.deepEqual([arrow.fromBinding.x, arrow.fromBinding.y], [0.75, 0.25])
    assert.ok(Math.abs(arrow.toBinding.x - 0.2) < 0.005)
    assert.ok(Math.abs(arrow.toBinding.y - 0.1) < 0.005)
    await page.locator('.layer-label').last().click()
    await drag(page, [400, 240], [500, 320])
    await page.reload()
    await page.locator('.layer-label').nth(2).waitFor()
    const [resized] = (await boardPanel(page)).layers
    assert.deepEqual(resized.fromBinding, arrow.fromBinding)
    assert.deepEqual(resized.toBinding, arrow.toBinding)
    assert.ok(Math.abs(resized.fromX - 456) < 1)
})
