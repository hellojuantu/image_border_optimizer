const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, choose, mouseInput} = require('../test-support/editor.cjs')

function canvasPixel(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [px, py]) => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return Array.from(canvas.getContext('2d').getImageData(px, py, 1, 1).data)
    }, [x, y])
}

async function dragTip(page, from, to, checkMid) {
    const box = await page.locator('#id-canvas').boundingBox()
    await page.mouse.move(box.x + from[0], box.y + from[1])
    await page.mouse.down()
    await page.mouse.move(box.x + to[0], box.y + to[1], {steps: 4})
    if (checkMid) {
        await checkMid()
    }

    await page.mouse.up()
}

for (const {tool, fill, gesture} of cartesian({
    tool: ['r', 'o'],
    fill: ['Rose', 'Clear'],
    gesture: ['inside', 'orbit', 'focus'],
})) {
    test(`adjusting the ${gesture} endpoint on the same ${fill} ${tool} brings the arrow over the target`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await drag(page, [600, 160], [800, 320])
        await page.keyboard.press('a')
        const orbitPoint = tool === 'r' ? [595, 200] : [608, 200]
        await drag(page, [350, 240], gesture === 'inside' ? [700, 240] : orbitPoint)
        await page.getByRole('button', {name: 'Send to back', exact: true}).click()
        const before = (await boardPanel(page)).layers
        const [shape, arrow] = before
        assert.equal(arrow.type, 'arrow')
        assert.equal(arrow.toBinding.nodeId, shape.nodeId)

        let from = [arrow.toX, arrow.toY]
        let to = [arrow.toX, arrow.toY + 6]
        if (gesture === 'inside') {
            to = [arrow.toX + 20, arrow.toY]
        } else if (gesture === 'focus') {
            from = [shape.x + shape.w * arrow.toBinding.x, shape.y + shape.h * arrow.toBinding.y]
            to = [from[0] + 10, from[1] + 10]
        }

        let checkMid = null
        if (gesture === 'inside' && fill === 'Rose') {
            checkMid = async () => assert.deepEqual(await canvasPixel(page, 650, 240), [30, 30, 30, 255])
        }

        await dragTip(page, from, to, checkMid)
        const after = (await boardPanel(page)).layers
        assert.deepEqual(after.map(layer => layer.type), ['arrow', shape.type])
        assert.equal(after[0].toBinding.nodeId, shape.nodeId)
        if (gesture === 'inside' && fill === 'Rose') {
            assert.deepEqual(await canvasPixel(page, 650, 240), [30, 30, 30, 255])
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {route, tool, fill} of cartesian({
    route: ['Elbow', 'Loopback'],
    tool: ['r', 'o'],
    fill: ['Rose', 'Clear'],
})) {
    test(`nudging the ${route} auto-bound endpoint behind a ${fill} ${tool} raises it when the binding changes`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await drag(page, [600, 160], [800, 320])
        await page.keyboard.press('a')
        await choose(page, 'Route', route)
        await drag(page, [350, 240], [700, 240])
        await page.getByRole('button', {name: 'Send to back', exact: true}).click()
        const before = (await boardPanel(page)).layers
        const [shape, arrow] = before
        assert.equal(arrow.toBinding.mode, 'auto')
        await dragTip(page, [arrow.toX, arrow.toY], [arrow.toX + 1, arrow.toY])
        const after = (await boardPanel(page)).layers
        assert.deepEqual(after.map(layer => layer.type), ['arrow', shape.type])
        assert.equal(after[0].toBinding.mode, 'orbit')
        assert.deepEqual([after[0].toX, after[0].toY], [arrow.toX, arrow.toY])
    })
}

for (const {tool, fill} of cartesian({
    tool: ['r', 'o'],
    fill: ['Rose', 'Clear'],
})) {
    test(`binding a free arrow behind a ${fill} ${tool} still previews and commits above it`, async t => {
        const page = await editor(t)
        await page.keyboard.press('a')
        await drag(page, [350, 240], [520, 240])
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await drag(page, [600, 160], [800, 320])
        const before = (await boardPanel(page)).layers
        assert.equal(before[1].type, 'arrow')
        await page.locator('.canvas-objects button').nth(1).press('Space')
        let checkMid = null
        if (fill === 'Rose') {
            checkMid = async () => assert.deepEqual(await canvasPixel(page, 650, 240), [30, 30, 30, 255])
        }

        await dragTip(page, [520, 240], [700, 240], checkMid)
        const after = (await boardPanel(page)).layers
        assert.deepEqual(after.map(layer => layer.type), ['arrow', before[0].type])
        assert.equal(after[0].toBinding.nodeId, before[0].nodeId)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {tool, end, delta} of cartesian({
    tool: ['r', 'o', 'd'],
    end: ['from', 'to'],
    delta: [1, 2, 3],
})) {
    test(`release-only movement on an arrow handle respects the click tolerance [${tool}, ${end}, ${delta}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill Rose', exact: true}).click()
        await drag(page, [600, 160], [800, 320])
        await page.keyboard.press('a')
        const inside = [700, 240], outside = [350, 240]
        await drag(page, end === 'from' ? inside : outside, end === 'from' ? outside : inside)
        await page.getByRole('button', {name: 'Send to back', exact: true}).click()
        const before = (await boardPanel(page)).layers
        const send = await mouseInput(page)
        await send('mousePressed', ...inside)
        await send('mouseReleased', 700 + delta, 240)
        const after = (await boardPanel(page)).layers
        if (delta < 3) {
            assert.deepEqual(after, before)
            await page.keyboard.press('Control+z')
            assert.deepEqual((await boardPanel(page)).layers, [...before].reverse())
        } else {
            assert.equal(after[0].type, 'arrow')
            assert.equal(after[0][end + 'X'], 700 + delta)
            await page.keyboard.press('Control+z')
            assert.deepEqual((await boardPanel(page)).layers, before)
        }
    })
}
