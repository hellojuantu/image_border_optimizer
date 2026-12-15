const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, choose, boardPanel, mouseInput} = require('../test-support/editor.cjs')

async function startArrow(t, route) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [360, 170], [560, 370])
    await page.keyboard.press('a')
    await choose(page, 'Route', route)
    return page
}

function insideArrow([arrow, rect], route, y) {
    assert.equal(arrow.type, 'arrow')
    assert.equal(arrow.route, route)
    assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [480, 270, 520, y])
    assert.deepEqual(arrow.fromBinding, {nodeId: rect.nodeId, mode: 'inside', x: 0.6, y: 0.5})
    assert.deepEqual(arrow.toBinding, {nodeId: rect.nodeId, mode: 'inside', x: 0.8, y: (y - 170) / 200})
}

test('a straight arrow near a midpoint discards a drag back but keeps a preview on release alone', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await drag(page, [300, 160], [400, 240])
    await page.keyboard.press('a')
    await send('mousePressed', 405, 210)
    await send('mouseMoved', 660, 210)
    await send('mouseReleased', 405, 210)
    const [preview] = (await boardPanel(page)).layers
    assert.equal(preview.toX, 660)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('a')
    await send('mousePressed', 405, 210)
    await send('mouseMoved', 660, 210)
    await send('mouseMoved', 405, 210)
    await send('mouseReleased', 405, 210)
    assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.type), ['rect'])
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers.length, 0)
})

for (const {axis, direction} of cartesian({
    axis: ['horizontal', 'vertical'],
    direction: ['backward', 'forward'],
})) {
    test(`a ${direction} ${axis} straight arrow keeps both box midpoints when switching route`, async t => {
        const page = await startArrow(t, 'Straight')
        const horizontal = axis === 'horizontal'
        const point = offset => horizontal ? [460 + offset, 270] : [460, 270 + offset]
        const binding = (nodeId, fraction) => {
            const [x, y] = horizontal ? [fraction, 0.5] : [0.5, fraction]
            return {nodeId, mode: 'inside', x, y}
        }

        const backward = direction === 'backward'
        const start = backward ? 1 : -1
        await drag(page, point(start * 105), point(-start * 105))
        await choose(page, 'Route', 'Elbow')
        const [arrow, rect] = (await boardPanel(page)).layers
        assert.equal(arrow.route, 'Elbow')
        assert.deepEqual(arrow.fromBinding, binding(rect.nodeId, backward ? 1 : 0))
        assert.deepEqual(arrow.toBinding, binding(rect.nodeId, backward ? 0 : 1))
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [...point(start * 100), ...point(-start * 100)])
    })
}

for (const route of ['Elbow', 'Loopback']) {
    test(route + ' keeps distinct points inside one box through save, reload and a box move', async t => {
        const page = await startArrow(t, route)
        await drag(page, [480, 270], [520, 270])
        const {layers} = await boardPanel(page)
        insideArrow(layers, route, 270)
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()
        assert.deepEqual((await boardPanel(page)).layers, layers)
        await page.mouse.click(500, route === 'Elbow' ? 270 : 360)
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Arrow'])
        await drag(page, [460, 170], [560, 210])
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.fromX, moved.fromY, moved.toX, moved.toY], [580, 310, 620, 310])
    })

    test(route + ' discards a click and a drag back to the original point', async t => {
        const page = await startArrow(t, route)
        await page.mouse.click(480, 270)
        await page.mouse.move(480, 270)
        await page.mouse.down()
        await page.mouse.move(520, 270)
        await page.mouse.move(480, 270)
        await page.mouse.up()
        assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.type), ['rect'])
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers.length, 0)
    })
}

test('an elbow restores both internal points on re-entry and Ctrl detaches just the dragged tip', async t => {
    const page = await startArrow(t, 'Elbow')
    const {mouse, keyboard} = page
    await mouse.move(480, 270)
    await mouse.down()
    await mouse.move(700, 270)
    await mouse.move(520, 290)
    await mouse.up()
    const {layers} = await boardPanel(page)
    insideArrow(layers, 'Elbow', 290)
    await mouse.move(520, 290)
    await mouse.down()
    await mouse.move(520, 270)
    await keyboard.down('Control')
    await mouse.up()
    await keyboard.up('Control')
    const [detached] = (await boardPanel(page)).layers
    assert.deepEqual(detached.fromBinding, layers[0].fromBinding)
    assert.equal(detached.toBinding, undefined)
    assert.deepEqual([detached.toX, detached.toY], [520, 270])
    await drag(page, [520, 270], [520, 290])
    assert.deepEqual((await boardPanel(page)).layers, layers)
})

test('an elbow ending outside keeps its edge anchor on later rebinding', async t => {
    const page = await startArrow(t, 'Elbow')
    await drag(page, [480, 270], [700, 270])
    const [arrow, rect] = (await boardPanel(page)).layers
    assert.deepEqual(arrow.fromBinding, {nodeId: rect.nodeId, mode: 'orbit', x: 1, y: 0.5})
    assert.equal(arrow.toBinding, undefined)
    await drag(page, [700, 270], [460, 210])
    const [rebound] = (await boardPanel(page)).layers
    assert.deepEqual(rebound.fromBinding, arrow.fromBinding)
    assert.deepEqual(rebound.toBinding, {nodeId: rect.nodeId, mode: 'orbit', x: 0.5, y: 0})
})

test('holding Ctrl at only one end of a loopback leaves the other end inside', async t => {
    const page = await startArrow(t, 'Loopback')
    const {mouse, keyboard} = page
    await mouse.move(480, 270)
    await mouse.down()
    await mouse.move(520, 270)
    await keyboard.down('Control')
    await mouse.up()
    await keyboard.up('Control')
    const [arrow, rect] = (await boardPanel(page)).layers
    assert.deepEqual(arrow.fromBinding, {nodeId: rect.nodeId, mode: 'inside', x: 0.6, y: 0.5})
    assert.equal(arrow.toBinding, undefined)
    assert.deepEqual([arrow.toX, arrow.toY], [520, 270])
})
