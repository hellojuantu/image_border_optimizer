const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

async function cover(page, tool) {
    if (tool === 'image') {
        await page.locator('#id-canvas').evaluate(async canvas => {
            const tile = new OffscreenCanvas(200, 160)
            tile.getContext('2d').fillRect(0, 0, 200, 160)
            const dataTransfer = new DataTransfer()
            dataTransfer.items.add(new File([await tile.convertToBlob()], 'tile.png', {type: 'image/png'}))
            canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 550, clientY: 160}))
        })

        await page.getByRole('button', {name: 'Crop image'}).waitFor()
    } else {
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill Rose', exact: true}).click()
        await drag(page, [550, 160], [750, 320])
    }
}

for (const {tool, end, locked} of cartesian({
    tool: ['r', 'o', 'd', 'image'],
    end: ['from', 'to'],
    locked: [false, true],
})) {
    test(`arrow binding stops at the visible cover [${tool}, ${end}, locked=${locked}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [650, 160], [820, 320])
        await cover(page, tool)
        if (locked) {
            await page.keyboard.press('Control+Shift+l')
        }

        const [front, back] = (await boardPanel(page)).layers
        assert.equal(!!front.locked, locked)
        await page.keyboard.press('a')
        const inside = [650, 240], outside = [270, 240]
        await drag(page, end === 'from' ? inside : outside, end === 'from' ? outside : inside)
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow.type, 'arrow')
        const binding = arrow[end + 'Binding']
        assert.notEqual(binding?.nodeId, back.nodeId)
        if (locked || tool === 'image') {
            assert.equal(binding, undefined)
        } else {
            assert.equal(binding.nodeId, front.nodeId)
        }
    })
}

for (const {fill, end} of cartesian({
    fill: ['Rose', 'Clear'],
    end: ['from', 'to'],
})) {
    test(`the middle ${fill} layer controls whether the ${end} tip can see the closest edge`, async t => {
        const page = await editor(t)
        for (const [x, color] of [[650, 'Clear'], [550, fill], [645, 'Clear']]) {
            await page.keyboard.press('r')
            await page.getByRole('button', {name: 'Fill ' + color, exact: true}).click()
            await drag(page, [x, 160], [820, 320])
        }

        const [front, , back] = (await boardPanel(page)).layers
        await page.keyboard.press('a')
        const inside = [650, 240], outside = [270, 240]
        await drag(page, end === 'from' ? inside : outside, end === 'from' ? outside : inside)
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow[end + 'Binding'].nodeId, fill === 'Rose' ? front.nodeId : back.nodeId)
    })
}

for (const {tool, end, x} of cartesian({
    tool: ['r', 'o', 'd'],
    end: ['from', 'to'],
    x: [589, 604],
})) {
    test(`the smaller overlapping ${tool} wins only inside both shapes [${end}, x=${x}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [600, 140], [880, 340])
        await page.keyboard.press(tool)
        await drag(page, [560, 200], [660, 280])
        const [small, large] = (await boardPanel(page)).layers
        await page.keyboard.press('a')
        const tip = [x, 240], outside = [270, 240]
        await drag(page, end === 'from' ? tip : outside, end === 'from' ? outside : tip)
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow[end + 'Binding'].nodeId, x > 600 ? small.nodeId : large.nodeId)
    })
}
