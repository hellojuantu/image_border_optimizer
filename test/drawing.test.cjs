const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, setZoom, boardPanel, editor, drag, mouseInput} = require('../test-support/editor.cjs')

function tool(page, name) {
    return page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name, exact: true}).click()
}

test('pen strokes remain separate, editable layers after a resize and reload', async t => {
    const page = await editor(t)
    await tool(page, 'Pen')
    await setWidth(page, 4)
    await drag(page, [360, 180], [440, 260])
    await drag(page, [360, 260], [440, 180])
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Pen stroke'])
    await tool(page, 'Select')
    const canvas = page.locator('#id-canvas')
    await canvas.click({position: {x: 375, y: 220}})
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    await canvas.click({position: {x: 375, y: 195}})
    assert.equal(await rows.last().getAttribute('aria-pressed'), 'true')
    await drag(page, [440, 260], [520, 260])
    await setWidth(page, 1)
    await page.reload()
    await rows.last().press('Space')
    assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.w), [80, 160])
    assert.equal(await page.getByRole('button', {name: '1 px'}).getAttribute('aria-pressed'), 'true')
    await rows.first().press('Space')
    assert.equal(await page.getByRole('button', {name: '4 px'}).getAttribute('aria-pressed'), 'true')
})

test('diamond corners miss and a continuous eraser gesture removes crossed layers', async t => {
    const page = await editor(t)
    await tool(page, 'Diamond')
    await drag(page, [320, 140], [420, 240])
    await tool(page, 'Pen')
    await drag(page, [490, 140], [490, 240])
    await tool(page, 'Eraser')
    await page.locator('#id-canvas').click({position: {x: 325, y: 145}})
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
    await drag(page, [300, 180], [540, 180], 1)
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
})

test('duplicate preserves grouping and arrow keys nudge only the copies', async t => {
    const page = await editor(t)
    await tool(page, 'Diamond')
    await drag(page, [310, 160], [380, 240])
    await tool(page, 'Pen')
    await drag(page, [410, 180], [480, 210])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Control+d')
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowLeft')
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond', 'Pen stroke', 'Diamond'])
    await rows.first().press('Space')
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
    const [penCopy, diamondCopy, pen, diamond] = (await boardPanel(page)).layers
    assert.deepEqual([pen.x, diamond.x], [410, 310])
    assert.deepEqual([penCopy.x, diamondCopy.x], [pen.x + 25, diamond.x + 25])
    assert.equal(pen.groupIds.length, 1)
    assert.equal(penCopy.groupIds.length, 1)
    assert.equal(pen.groupIds[0], diamond.groupIds[0])
    assert.equal(penCopy.groupIds[0], diamondCopy.groupIds[0])
    assert.notEqual(penCopy.groupIds[0], pen.groupIds[0])
})

test('a pen tap is selectable and can be dragged as a single mark', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await tool(page, 'Pen')
    await canvas.click({position: {x: 340, y: 170}})
    await tool(page, 'Select')
    await canvas.click({position: {x: 340, y: 170}})
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Pen stroke')
    const [mark] = (await boardPanel(page)).layers
    await drag(page, [340, 170], [410, 170])
    assert.equal((await boardPanel(page)).layers[0].x, mark.x + 70)
    await tool(page, 'Eraser')
    await canvas.click({position: {x: 410, y: 170}})
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
})

test('Shift draws squares and snaps a near-horizontal line onto its axis', async t => {
    const page = await editor(t)
    await tool(page, 'Rectangle')
    await page.keyboard.down('Shift')
    await drag(page, [320, 140], [440, 200])
    await page.keyboard.up('Shift')
    const [square] = (await boardPanel(page)).layers
    assert.deepEqual([square.w, square.h], [120, 120])
    await tool(page, 'Line')
    await page.keyboard.down('Shift')
    await drag(page, [320, 310], [490, 325])
    await page.keyboard.up('Shift')
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas').click({position: {x: 435, y: 310}})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Line'])
})

for (const name of ['Rectangle', 'Ellipse', 'Diamond']) {
    test(name + ' picks the outline until selected, filled or labeled', async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const cursor = async (x, y) => {
            await canvas.hover({position: {x, y}})
            return canvas.evaluate(node => getComputedStyle(node).cursor)
        }

        await tool(page, name)
        await drag(page, [400, 200], [640, 400])
        await page.keyboard.press('Escape')
        assert.equal(await cursor(520, 300), 'default')
        await canvas.click({position: {x: 520, y: 300}})
        assert.equal(await selected.count(), 0)
        await drag(page, [500, 280], [540, 320])
        assert.equal(await selected.count(), 0)
        assert.equal((await boardPanel(page)).layers[0].x, 400)

        assert.equal(await cursor(520, 197), 'move')
        await drag(page, [520, 200], [550, 210])
        assert.deepEqual(await selected.allInnerTexts(), [name])
        assert.equal(await cursor(550, 310), 'move')
        await drag(page, [550, 310], [570, 330])
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.x, moved.y], [450, 230])

        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('Escape')
        assert.equal(await cursor(570, 227), 'move')
        assert.equal(await cursor(570, 330), 'move')
        await drag(page, [570, 330], [580, 350])
        assert.equal((await boardPanel(page)).layers[0].x, 460)
        await page.getByRole('button', {name: 'Fill Clear'}).click()
        await page.keyboard.press('Escape')
        assert.equal(await cursor(580, 350), 'default')
        await canvas.dblclick({position: {x: 580, y: 350}})
        await page.locator('#id-text').fill('Ready?')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        assert.equal(await cursor(580, 320), 'move')
        await canvas.click({position: {x: 580, y: 320}})
        assert.deepEqual(await selected.allInnerTexts(), ['Ready?'])
    })
}

for (const {stroke, shape} of cartesian({
    stroke: ['Arrow', 'Line'],
    shape: ['Ellipse', 'Rectangle', 'Diamond'],
})) {
    test(`${stroke} can be picked through the empty interior of a hollow ${shape}`, async t => {
        const page = await editor(t)
        await tool(page, stroke)
        await drag(page, [310, 300], [650, 300])
        await tool(page, shape)
        await drag(page, [430, 200], [710, 400])
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').click({position: {x: 550, y: 300}})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [stroke])
    })
}

test('the stroke hit area stays in screen pixels across zoom and fill changes', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    for (const zoom of [50, 200]) {
        await setZoom(page, zoom)
        await tool(page, 'Rectangle')
        await drag(page, [400, 200], [640, 400])
        const layer = page.locator('.canvas-objects button')
        for (const name of ['Fill Clear', 'Fill Sky']) {
            await page.getByRole('button', {name}).click()
            await page.keyboard.press('Escape')
            for (const [y, expected] of [[190, 'default'], [197, 'move']]) {
                await canvas.hover({position: {x: 520, y}})
                assert.equal(await canvas.evaluate(node => getComputedStyle(node).cursor), expected)
            }

            await layer.press('Space')
        }

        await page.keyboard.press('Delete')
        await layer.waitFor({state: 'detached'})
    }
})

test('a live marquee contains the diamond without selecting its crossing arrow', async t => {
    const page = await editor(t)
    for (const x of [310, 700]) {
        await page.keyboard.press('d')
        await drag(page, [x, 200], [x + 180, 360])
    }

    await page.keyboard.press('a')
    await drag(page, [420, 280], [780, 280])
    await page.keyboard.press('Escape')
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    const panel = page.locator('.attr-container')
    await page.mouse.move(560, 420)
    await page.mouse.down()
    await page.mouse.move(370, 270)
    assert.deepEqual(await selected.allInnerTexts(), [])
    await page.mouse.move(290, 180)
    assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
    assert.ok(await panel.isVisible())
    await page.mouse.move(320, 180)
    assert.deepEqual(await selected.allInnerTexts(), [])
    assert.ok(await panel.isHidden())
    await page.mouse.move(290, 180)
    await page.mouse.up()
    assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
    await page.keyboard.press('ArrowLeft')
    const layers = (await boardPanel(page)).layers
    assert.deepEqual(layers.slice(1).map(shape => shape.x), [700, 309])
})

test('Shift marquee shrinks back to its starting selection and cancellation restores it', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [305, 180], [420, 300])
    await page.keyboard.press('o')
    await drag(page, [600, 180], [750, 300])
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.keyboard.down('Shift')
    await page.mouse.move(260, 160)
    await page.mouse.down()
    await page.mouse.move(480, 345)
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.mouse.move(380, 245)
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
    await page.mouse.move(475, 345)
    await page.keyboard.press('Delete')
    await page.mouse.up()
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.mouse.move(260, 150)
    await page.mouse.down()
    await page.mouse.move(480, 340)
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Escape')
    await drag(page, [260, 150], [480, 340])
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
})

async function checkSelectedFrame(page, left, top, right, bottom) {
    const edges = await page.locator('#id-canvas').evaluate(async (canvas, [left, top, right, bottom]) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        const pixel = (x, y) => context.getImageData(2 * x, 2 * y, 1, 1).data
        const edge = (x, y, dx, dy) => {
            const [r, g, b, alpha] = pixel(x, y)
            const [inkR, inkG, inkB, opacity] = pixel(x + dx, y + dy)
            return b > g && g > r && alpha === 255 && inkR > 180 && inkR === inkG && inkG === inkB && opacity === 255
        }

        return [
            edge(left, 250, 1, 0), edge(right, 250, -1, 0),
            edge(420, top, 0, 1), edge(420, bottom, 0, -1),
        ]
    }, [left, top, right, bottom])

    assert.deepEqual(edges, [true, true, true, true])
}

test('fast marquee resolves the release point and leaves the handles on the selected rectangle', async t => {
    const page = await editor(t, null, {colorScheme: 'dark', deviceScaleFactor: 2})
    await page.keyboard.press('r')
    await drag(page, [330, 180], [575, 406])
    await page.keyboard.press('a')
    await drag(page, [540, 315], [655, 338])
    await page.keyboard.press('Escape')
    const send = await mouseInput(page)
    await send('mousePressed', 605, 440)
    await send('mouseMoved', 420, 260)
    await send('mouseReleased', 300, 155)
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await checkSelectedFrame(page, 330, 180, 575, 406)
    await drag(page, [330, 180], [300, 160])
    await checkSelectedFrame(page, 300, 160, 575, 406)
    const [, box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y, box.w, box.h], [300, 160, 275, 246])
})

test('a marquee follows Shift on each move and never carries a locked layer into the edit', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [305, 180], [420, 300])
    await page.keyboard.press('o')
    await drag(page, [600, 180], [750, 300])
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.keyboard.down('Shift')
    await page.mouse.move(260, 160)
    await page.mouse.down()
    await page.mouse.move(480, 345)
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.keyboard.up('Shift')
    await page.mouse.move(485, 345)
    await page.mouse.up()
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+Shift+l')
    await page.keyboard.down('Shift')
    await drag(page, [570, 150], [790, 340])
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
    await page.keyboard.press('Delete')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('dragging through overlap moves the selection and clicking switches to the top shape', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [320, 160], [540, 360])
    await page.keyboard.press('o')
    await drag(page, [410, 200], [670, 400])
    await page.mouse.click(350, 260)
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await drag(page, [475, 300], [515, 320])
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(({x, y}) => [x, y]), [[410, 200], [360, 180]])
    await page.mouse.click(475, 300)
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
    await page.keyboard.press('Control+a')
    await page.mouse.click(390, 250)
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
})

test('Shift drag locks the axis and only a click toggles membership', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 160], [540, 360])
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.keyboard.down('Shift')
    await drag(page, [400, 160], [460, 175])
    await page.keyboard.up('Shift')
    const [box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y], [380, 160])
    await page.keyboard.down('Shift')
    await page.mouse.move(460, 160)
    await page.mouse.down()
    assert.equal(await selected.count(), 1)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.equal(await selected.count(), 1)
    await page.mouse.click(460, 160)
    await page.keyboard.up('Shift')
    assert.equal(await selected.count(), 0)
})
