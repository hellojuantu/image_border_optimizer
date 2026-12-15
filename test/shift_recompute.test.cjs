const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag, mouseInput} = require('../test-support/editor.cjs')

async function pauseDrag(page, from, to) {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to)
}

for (const {tool, release} of cartesian({
    tool: ['r', 'l', 'a'],
    release: ['drift', 'move', 'far', 'plain', 'held'],
})) {
    test(`Shift preview survives only release drift [tool=${tool}, release=${release}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        const resize = tool === 'r'
        await page.keyboard.press(tool)
        if (resize) {
            await drag(page, [340, 200], [540, 300])
        }

        const [x, y] = resize ? [640, 201] : [530, 220]
        const endX = x + (release === 'far' ? 40 : 1)
        await send('mousePressed', resize ? 540 : 340, resize ? 300 : 200)
        if (release !== 'plain') {
            await page.keyboard.down('Shift')
        }

        await send('mouseMoved', x, y, release === 'plain' ? 0 : 8)
        if (release !== 'plain' && release !== 'held') {
            await page.keyboard.up('Shift')
        }

        if (release === 'move') {
            await send('mouseMoved', endX, y)
        }

        await send('mouseReleased', endX, y, release === 'held' ? 8 : 0)
        if (release === 'held') {
            await page.keyboard.up('Shift')
        }

        const [layer] = (await boardPanel(page)).layers
        const expectedX = release === 'drift' ? x : endX
        const constrained = release === 'drift' || release === 'held'
        if (resize) {
            const width = expectedX - 340
            assert.deepEqual([layer.w, layer.h], [width, constrained ? width / 2 : 1])
        } else {
            assert.deepEqual([layer.toX, layer.toY], [expectedX, constrained ? 200 : y])
        }
    })
}

for (const {axis, size} of cartesian({
    axis: ['wide', 'tall'],
    size: [200, 160],
})) {
    test(`pressing Shift after the last move previews and saves a square [${axis}, ${size}px]`, async t => {
        const page = await editor(t)
        const wide = axis === 'wide'
        const end = wide ? [350 + size, 260] : [410, 200 + size]
        const probe = wide ? [350, 200 + size * 0.75] : [350 + size * 0.75, 200]
        const edge = () => page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
            await new Promise(requestAnimationFrame)
            return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3]
        }, probe)

        await page.keyboard.press('r')
        await pauseDrag(page, [350, 200], end)
        assert.equal(await edge(), 0)
        await page.keyboard.down('Shift')
        assert.ok(await edge() > 0)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        const [rect] = (await boardPanel(page)).layers
        assert.deepEqual([rect.w, rect.h], [size, size])
    })
}

for (const {axis, direction} of cartesian({
    axis: ['horizontal', 'vertical'],
    direction: ['forward', 'reverse'],
})) {
    test(`Shift uses the latest pointer after a ${direction} ${axis} drag with no box preview`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        const origin = [350, 200]
        const horizontal = axis === 'horizontal'
        const end = horizontal ? [550, 200] : [350, 400]
        const forward = direction === 'forward'
        const [from, to] = forward ? [origin, end] : [end, origin]
        await pauseDrag(page, from, to)
        await page.keyboard.press('Shift')
        await page.mouse.up()
        const [rect] = (await boardPanel(page)).layers
        assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [350, 200, 200, 200])
    })
}

for (const {direction, snap} of cartesian({
    direction: [1, -1],
    snap: [
        {dx: 24, y: 221, degrees: 15, angle: Math.PI / 12},
        {dx: 36, y: 228, degrees: 30, angle: Math.PI / 6},
    ],
})) {
    test(`pressing Shift on a stationary rotation handle snaps the angle in the same undo step [${direction * snap.degrees}°]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [400, 240], [600, 320])
        const original = (await boardPanel(page)).layers
        await pauseDrag(page, [500, 216], [500 + direction * snap.dx, snap.y])
        await page.keyboard.down('Shift')
        await page.mouse.up()
        await page.keyboard.up('Shift')
        assert.equal((await boardPanel(page)).layers[0].angle, direction * snap.angle)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
    })
}

for (const {count, keys} of cartesian({
    count: [1, 2],
    keys: [['Shift', 'Alt'], ['Alt', 'Shift']],
})) {
    test(`paused corner resize uses both modifiers in either order [${count} boxes, ${keys}]`, async t => {
        const page = await editor(t)
        for (const x of [400, 560].slice(0, count)) {
            await page.keyboard.press('r')
            await drag(page, [x, 200], [x + 80, 260])
        }

        await page.keyboard.press('Control+a')
        const width = count === 1 ? 80 : 240
        await pauseDrag(page, [400 + width, 260], [400 + width * 1.25, 260])
        for (const key of keys) {
            await page.keyboard.down(key)
        }

        await page.mouse.up()
        for (const key of keys) {
            await page.keyboard.up(key)
        }

        const {layers} = await boardPanel(page)
        const expected = count === 1 ? [[380, 185, 120, 90]] : [[580, 185, 120, 90], [340, 185, 120, 90]]
        assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), expected)
    })
}

for (const {axis, distance, key} of cartesian({
    axis: ['horizontal', 'vertical'],
    distance: [80, -80],
    key: ['Shift', 'Control', 'Meta'],
})) {
    test(`${key} does not trigger an Alt duplicate while a selection drag is paused [${axis}, ${distance}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [350, 200], [550, 260])
        const horizontal = axis === 'horizontal'
        const end = horizontal ? [450 + distance, 220] : [470, 200 + distance]
        await pauseDrag(page, [450, 200], end)
        await page.keyboard.down('Alt')
        await page.keyboard.press(key)
        await page.keyboard.up('Alt')
        await page.mouse.up()
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), [[end[0] - 100, end[1]]])
    })
}
