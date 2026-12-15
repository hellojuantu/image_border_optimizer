const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

async function groupedArrow(t, end) {
    const page = await editor(t)
    await page.keyboard.press('a')
    const head = end === 'to'
    await drag(page, [head ? 400 : 600, 300], [head ? 600 : 400, 300])
    await page.keyboard.press('d')
    await drag(page, [420, 380], [540, 500])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Escape')
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [700, 230], [860, 370])
    await page.keyboard.press('Escape')
    return page
}

function shaftPixel(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(750, 300, 1, 1).data)
    })
}

for (const {end, pin} of cartesian({
    end: ['to', 'from'],
    pin: [
        {dropX: 780, x: 0.5},
        {dropX: 820, x: 0.75},
    ],
})) {
    test(`binding outside a group previews and commits the whole group above the target in one undo step [${end}, x=${pin.dropX}]`, async t => {
        const page = await groupedArrow(t, end)
        const original = (await boardPanel(page)).layers
        const [rect, diamond, arrow] = original
        await page.mouse.dblclick(500, 300)
        await page.mouse.move(600, 300)
        await page.mouse.down()
        await page.mouse.move(pin.dropX, 300)
        assert.deepEqual(await shaftPixel(page), [30, 30, 30, 255])
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.deepEqual((await boardPanel(page)).layers, original)

        await drag(page, [600, 300], [pin.dropX, 300])
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allTextContents(), ['Arrow'])
        assert.ok(await page.getByRole('button', {name: 'Send backward'}).isDisabled())
        await page.keyboard.press('Escape')
        assert.deepEqual(await shaftPixel(page), [30, 30, 30, 255])
        const {layers} = await boardPanel(page)
        assert.deepEqual([layers[0], layers[2]], [diamond, rect])
        assert.deepEqual(layers[1].groupIds, arrow.groupIds)
        assert.deepEqual(layers[1][end + 'Binding'], {nodeId: rect.nodeId, mode: 'inside', x: pin.x, y: 0.5})
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, layers)
    })
}

for (const {end, binding} of cartesian({
    end: ['to', 'from'],
    binding: [
        {mode: 'inside', dropX: 780, x: 0.5},
        {mode: 'orbit', dropX: 695, x: 0},
    ],
})) {
    test(`binding the ${end} endpoint in ${binding.mode} mode between sibling groups moves only the intact subgroup at their common parent`, async t => {
        const page = await groupedArrow(t, end)
        await page.keyboard.press('o')
        await drag(page, [720, 410], [840, 510])
        await page.keyboard.press('Escape')
        await drag(page, [660, 180], [900, 550])
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Escape')
        const [circle, rect, diamond, arrow] = (await boardPanel(page)).layers
        assert.equal(rect.groupIds.length, 2)
        assert.equal(arrow.groupIds.length, 2)
        await page.mouse.dblclick(500, 300)
        await page.mouse.dblclick(500, 300)
        await drag(page, [600, 300], [binding.dropX, 300])
        const {layers} = await boardPanel(page)
        assert.deepEqual([layers[0], layers[2], layers[3]], [diamond, circle, rect])
        assert.deepEqual(layers[1].groupIds, arrow.groupIds)
        assert.deepEqual(layers[1][end + 'Binding'], {nodeId: rect.nodeId, mode: binding.mode, x: binding.x, y: 0.5})
    })
}
