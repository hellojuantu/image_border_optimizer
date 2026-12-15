const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, setZoom, boardPanel, editor, drag, mouseInput} = require('../test-support/editor.cjs')

function tool(page, name) {
    return page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name, exact: true}).click()
}

for (const {width, right} of cartesian({width: [4, 2], right: [520, 400]})) {
    test(`pen strokes remain separate, editable layers after a resize and reload [${width}px, right=${right}]`, async t => {
        const page = await editor(t)
        await tool(page, 'Pen')
        await setWidth(page, width)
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
        await drag(page, [440, 260], [right, 260])
        await setWidth(page, 1)
        await page.reload()
        await rows.last().press('Space')
        assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.w), [80, right - 360])
        assert.equal(await page.getByRole('button', {name: '1 px'}).getAttribute('aria-pressed'), 'true')
        await rows.first().press('Space')
        assert.equal(await page.getByRole('button', {name: width + ' px', exact: true}).getAttribute('aria-pressed'), 'true')
    })
}

for (const {corner, sweep} of cartesian({
    corner: [[325, 145], [415, 235]],
    sweep: [[300, 540], [540, 300]],
})) {
    test(`diamond corners miss and a continuous eraser gesture removes crossed layers [corner=${corner}, sweep=${sweep}]`, async t => {
        const page = await editor(t)
        await tool(page, 'Diamond')
        await drag(page, [320, 140], [420, 240])
        await tool(page, 'Pen')
        await drag(page, [490, 140], [490, 240])
        await tool(page, 'Eraser')
        await page.locator('#id-canvas').click({position: {x: corner[0], y: corner[1]}})
        const rows = page.locator('.canvas-objects button')
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
        await drag(page, [sweep[0], 180], [sweep[1], 180], 1)
        await rows.first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        await rows.nth(1).waitFor()
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
    })
}

for (const {large, small} of cartesian({
    large: [{key: 'Shift+ArrowRight', dx: 10}, {key: 'Shift+ArrowLeft', dx: -10}],
    small: [{key: 'ArrowLeft', dx: -1}, {key: 'ArrowRight', dx: 1}],
})) {
    test(`duplicate preserves grouping and arrow keys nudge only the copies [${large.key}, ${small.key}]`, async t => {
        const page = await editor(t)
        await tool(page, 'Diamond')
        await drag(page, [310, 160], [380, 240])
        await tool(page, 'Pen')
        await drag(page, [410, 180], [480, 210])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+d')
        await page.keyboard.press(large.key)
        await page.keyboard.press(small.key)
        const rows = page.locator('.canvas-objects button')
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond', 'Pen stroke', 'Diamond'])
        await rows.first().press('Space')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        const [penCopy, diamondCopy, pen, diamond] = (await boardPanel(page)).layers
        assert.deepEqual([pen.x, diamond.x], [410, 310])
        const offset = 16 + large.dx + small.dx
        assert.deepEqual([penCopy.x, diamondCopy.x], [pen.x + offset, diamond.x + offset])
        assert.equal(pen.groupIds.length, 1)
        assert.equal(penCopy.groupIds.length, 1)
        assert.equal(pen.groupIds[0], diamond.groupIds[0])
        assert.equal(penCopy.groupIds[0], diamondCopy.groupIds[0])
        assert.notEqual(penCopy.groupIds[0], pen.groupIds[0])
    })
}

for (const {width, destination} of cartesian({width: [2, 4], destination: [[410, 170], [340, 255]]})) {
    test(`a pen tap is selectable and can be dragged as a single mark [${width}px, to=${destination}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await tool(page, 'Pen')
        await setWidth(page, width)
        await canvas.click({position: {x: 340, y: 170}})
        await tool(page, 'Select')
        await canvas.click({position: {x: 340, y: 170}})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Pen stroke')
        const [mark] = (await boardPanel(page)).layers
        assert.equal(mark.border, width)
        const [x, y] = destination
        await drag(page, [340, 170], destination)
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.x, moved.y, moved.border], [mark.x + x - 340, mark.y + y - 170, width])
        await tool(page, 'Eraser')
        await canvas.click({position: {x, y}})
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    })
}

for (const {box, lineY} of cartesian({
    box: [{end: [440, 200], size: 120}, {end: [380, 250], size: 110}],
    lineY: [325, 290],
})) {
    test(`Shift draws squares and snaps a near-horizontal line onto its axis [box=${box.end}, lineY=${lineY}]`, async t => {
        const page = await editor(t)
        await tool(page, 'Rectangle')
        await page.keyboard.down('Shift')
        await drag(page, [320, 140], box.end)
        await page.keyboard.up('Shift')
        const [square] = (await boardPanel(page)).layers
        assert.deepEqual([square.w, square.h], [box.size, box.size])
        await tool(page, 'Line')
        await page.keyboard.down('Shift')
        await drag(page, [320, 310], [490, lineY])
        await page.keyboard.up('Shift')
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').click({position: {x: 435, y: 310}})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Line'])
    })
}

for (const {name, width} of cartesian({
    name: ['Rectangle', 'Ellipse', 'Diamond'],
    width: [2, 4],
})) {
    test(`${name} picks the outline until selected, filled or labeled [${width}px]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const cursor = async (x, y) => {
            await canvas.hover({position: {x, y}})
            return canvas.evaluate(node => getComputedStyle(node).cursor)
        }

        await tool(page, name)
        await setWidth(page, width)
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

for (const {zoom, shape, width} of cartesian({
    zoom: [50, 200],
    shape: ['Rectangle', 'Ellipse', 'Diamond'],
    width: [2, 4],
})) {
    test(`the stroke hit area stays in screen pixels across zoom and fill changes [${zoom}%, ${shape}, ${width}px]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await setZoom(page, zoom)
        await tool(page, shape)
        await setWidth(page, width)
        await drag(page, [400, 200], [640, 400])
        const layer = page.locator('.canvas-objects button')
        for (const name of ['Fill Clear', 'Fill Sky']) {
            await page.getByRole('button', {name}).click()
            await page.keyboard.press('Escape')
            const outside = zoom === 200 && width === 4
            const cursor = outside ? 'default' : 'move'
            for (const [y, expected] of [[190, 'default'], [197, cursor], [198, 'move']]) {
                await canvas.hover({position: {x: 520, y}})
                assert.equal(await canvas.evaluate(node => getComputedStyle(node).cursor), expected)
            }

            await layer.press('Space')
        }

        await page.keyboard.press('Delete')
        await layer.waitFor({state: 'detached'})
    })
}

for (const {left, top} of cartesian({left: [290, 310], top: [180, 200]})) {
    test(`a live marquee contains the diamond without selecting its crossing arrow [left=${left}, top=${top}]`, async t => {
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
        await page.mouse.move(left, top)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        assert.ok(await panel.isVisible())
        await page.mouse.move(320, top)
        assert.deepEqual(await selected.allInnerTexts(), [])
        assert.ok(await panel.isHidden())
        await page.mouse.move(left, top)
        await page.mouse.up()
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.press('ArrowLeft')
        const layers = (await boardPanel(page)).layers
        assert.deepEqual(layers.slice(1).map(shape => shape.x), [700, 309])
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: [[260, 480], [480, 260]],
    vertical: [[160, 345], [345, 160]],
})) {
    const [startX, endX] = horizontal
    const [startY, endY] = vertical
    test(`Shift marquee shrinks back to its starting selection and cancellation restores it [from=${startX},${startY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [305, 180], [420, 300])
        await page.keyboard.press('o')
        await drag(page, [600, 180], [750, 300])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.keyboard.down('Shift')
        await page.mouse.move(startX, startY)
        await page.mouse.down()
        await page.mouse.move(endX, endY)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await page.mouse.move(380, 245)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
        await page.mouse.move(endX - 5, endY)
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

    test(`a marquee follows Shift on each move and never carries a locked layer into the edit [from=${startX},${startY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [305, 180], [420, 300])
        await page.keyboard.press('o')
        await drag(page, [600, 180], [750, 300])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.keyboard.down('Shift')
        await page.mouse.move(startX, startY)
        await page.mouse.down()
        await page.mouse.move(endX, endY)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await page.keyboard.up('Shift')
        await page.mouse.move(endX + 5, endY)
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
}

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

for (const {release, resize} of cartesian({
    release: [[300, 155], [330, 180]],
    resize: [[300, 160], [350, 200]],
})) {
    test(`fast marquee resolves the release point and leaves the handles on the selected rectangle [release=${release}, resize=${resize}]`, async t => {
        const page = await editor(t, null, {colorScheme: 'dark', deviceScaleFactor: 2})
        await page.keyboard.press('r')
        await drag(page, [330, 180], [575, 406])
        await page.keyboard.press('a')
        await drag(page, [540, 315], [655, 338])
        await page.keyboard.press('Escape')
        const send = await mouseInput(page)
        await send('mousePressed', 605, 440)
        await send('mouseMoved', 420, 260)
        await send('mouseReleased', ...release)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await checkSelectedFrame(page, 330, 180, 575, 406)
        const [left, top] = resize
        await drag(page, [330, 180], resize)
        await checkSelectedFrame(page, left, top, 575, 406)
        const [, box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [left, top, 575 - left, 406 - top])
    })
}

for (const {dx, dy} of cartesian({dx: [40, -20], dy: [20, -20]})) {
    test(`dragging through overlap moves the selection and clicking switches to the top shape [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [320, 160], [540, 360])
        await page.keyboard.press('o')
        await drag(page, [410, 200], [670, 400])
        await page.mouse.click(350, 260)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await drag(page, [475, 300], [475 + dx, 300 + dy])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), [[410, 200], [320 + dx, 160 + dy]])
        await page.mouse.click(475, 300)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
        await page.keyboard.press('Control+a')
        await page.mouse.click(390, 250)
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    })
}

for (const {startX, motion} of cartesian({
    startX: [400, 500],
    motion: [
        {dx: 60, dy: 15, left: 380, top: 160},
        {dx: 15, dy: 60, left: 320, top: 220},
    ],
})) {
    test(`Shift drag locks the axis and only a click toggles membership [x=${startX}, drag=${motion.dx},${motion.dy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 160], [540, 360])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.keyboard.down('Shift')
        await drag(page, [startX, 160], [startX + motion.dx, 160 + motion.dy])
        await page.keyboard.up('Shift')
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y], [motion.left, motion.top])
        const hitX = startX + motion.left - 320
        await page.keyboard.down('Shift')
        await page.mouse.move(hitX, motion.top)
        await page.mouse.down()
        assert.equal(await selected.count(), 1)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await selected.count(), 1)
        await page.mouse.click(hitX, motion.top)
        await page.keyboard.up('Shift')
        assert.equal(await selected.count(), 0)
    })
}
