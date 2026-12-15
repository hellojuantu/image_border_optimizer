const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, mouseInput} = require('../test-support/editor.cjs')

const shapes = [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}]

for (const {grouped, pastAnchor} of cartesian({
    grouped: [false, true],
    pastAnchor: [0, 1],
})) {
    test(`a multi-selection at fractional zoom flips only after crossing the anchor [grouped=${grouped}, past=${pastAnchor}px]`, async t => {
        const page = await editor(t)
        await page.locator('#id-canvas').dispatchEvent('wheel', {
            ctrlKey: true,
            clientX: 640,
            clientY: 260,
            deltaY: -200 * Math.log(1.2),
        })

        for (const x of [400, 560]) {
            await page.keyboard.press('r')
            await drag(page, [x, 200], [x + 80, 260])
        }

        await page.keyboard.press('Control+a')
        if (grouped) {
            await page.keyboard.press('Control+g')
        }

        const before = (await boardPanel(page)).layers
        await page.mouse.move(641, 260)
        await page.mouse.down()
        await page.mouse.move(461, 260)
        await page.mouse.move(401 - pastAnchor, 260)
        await page.mouse.up()
        const [right, left] = (await boardPanel(page)).layers
        const freeScale = pastAnchor ? 1 / 240 : 1 / 4
        const scale = grouped ? 1 : freeScale
        assert.equal(right.x < left.x, Boolean(pastAnchor))
        assert.ok(Math.abs(right.w - before[0].w * scale) < 1e-9)
        assert.ok(Math.abs(left.w - before[1].w * scale) < 1e-9)
        const anchor = pastAnchor ? left.x + left.w : left.x
        assert.ok(Math.abs(anchor - before[1].x) < 1e-9)
    })
}

for (const {count, alt} of cartesian({
    count: [1, 2],
    alt: [false, true],
})) {
    test(`an out-of-range proportional resize preserves the entire last preview [count=${count}, Alt=${alt}]`, async t => {
        const page = await editor(t)
        const width = 1 / 32768
        for (let i = 0; i < count; i++) {
            await page.keyboard.press('r')
            await drag(page, [400, 200 + i * 100], [400 + width, 500])
        }

        await page.keyboard.press('Control+a')
        const before = (await boardPanel(page)).layers
        assert.equal(before.length, count)
        assert.ok(before.every(layer => layer.w === width))
        await page.keyboard.down('Shift')
        if (alt) {
            await page.keyboard.down('Alt')
        }

        await page.mouse.move(400, 200)
        await page.mouse.down()
        await page.mouse.move(400, 170)
        await page.mouse.move(250, 170)
        await page.mouse.up()
        if (alt) {
            await page.keyboard.up('Alt')
        }

        await page.keyboard.up('Shift')
        const after = (await boardPanel(page)).layers
        const scale = alt ? 1.2 : 1.1
        assert.deepEqual(after.map(layer => layer.h), before.map(layer => layer.h * scale))
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {shape, turn} of cartesian({
    shape: shapes,
    turn: [{x: 584, angle: Math.PI / 2}, {x: 416, angle: -Math.PI / 2}],
})) {
    test(`a single shape has only style controls and moves, resizes and rotates directly on the canvas [${shape.name}, angle=${turn.angle}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [340, 140], [540, 240])
        const inspector = page.getByRole('form', {name: shape.name})
        await inspector.waitFor()
        assert.equal(await page.locator('.attr-container').getByRole('heading').count(), 0)
        assert.equal(await inspector.getByRole('button', {name: 'Transform'}).count(), 0)
        assert.equal(await inspector.getByRole('spinbutton').count(), 0)
        assert.ok(await inspector.getByRole('button', {name: '4 px'}).isVisible())
        await drag(page, [440, 140], [480, 180])
        await drag(page, [580, 280], [620, 300])
        await drag(page, [500, 156], [turn.x, 240])
        const [{x, y, w, h, angle}] = (await boardPanel(page)).layers
        assert.deepEqual([x, y, w, h, angle], [380, 180, 240, 120, turn.angle])
    })
}

async function dragToFlatEdge(page, corner, edge) {
    const send = await mouseInput(page)
    const [x, y] = corner
    await send('mousePressed', 530, 355)
    await send('mouseMoved', x, y)
    if (edge === 'left') {
        await send('mouseMoved', 340, y)
        await send('mouseReleased', 300, y)
    } else {
        await send('mouseMoved', x, 200)
        await send('mouseReleased', x, 160)
    }
}

for (const {corner, edge} of cartesian({
    corner: [[410, 320], [625, 510]],
    edge: ['left', 'top'],
})) {
    test(`a fast corner drag preserves the last nonempty resize when the final move hits the opposite edge [corner=${corner}, ${edge}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 200], [530, 355])
        await dragToFlatEdge(page, corner, edge)
        const bounds = async () => (await boardPanel(page)).layers.map(({x, y, w, h}) => [x, y, w, h])
        assert.deepEqual(await bounds(), [[340, 200, corner[0] - 340, corner[1] - 200]])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await bounds(), [[340, 200, 190, 155]])
    })

    test(`a flat final move preserves the last nonempty resize for a multi-selection [corner=${corner}, ${edge}]`, async t => {
        const page = await editor(t)
        for (const x of [340, 460]) {
            await page.keyboard.press('r')
            await drag(page, [x, 200], [x + 70, 355])
        }

        await page.keyboard.press('Control+a')
        await dragToFlatEdge(page, corner, edge)
        const [right, left] = (await boardPanel(page)).layers
        assert.deepEqual([left.x, right.x + right.w, left.h, right.h], [340, corner[0], corner[1] - 200, corner[1] - 200])
    })
}

for (const {shape, recovery} of cartesian({
    shape: shapes,
    recovery: [{key: 'End', opacity: 100}, {key: 'ArrowRight', opacity: 1}],
})) {
    test(`zero opacity can be recovered through Layers after saving and reopening a board [${shape.name}, ${recovery.key}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [340, 140], [540, 240])
        const slider = page.getByRole('slider', {name: 'Opacity'})
        await slider.press('Home')
        assert.equal(await slider.getAttribute('aria-valuetext'), '0%')
        const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        await page.keyboard.press('Delete')
        const file = {name: 'Opacity.board', mimeType: 'application/octet-stream', buffer: await readFile(await download.path())}
        await page.locator('#board-upload').setInputFiles(file)
        await page.locator('.canvas-objects button').waitFor()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await slider.inputValue(), '0')
        await slider.press(recovery.key)
        assert.equal((await boardPanel(page)).layers[0].opacity, recovery.opacity)
    })
}

for (const {move, resize} of cartesian({
    move: [[150, 100], [-40, -40]],
    resize: [[20, 10], [-30, -15]],
})) {
    test(`move and resize accept a different release point without a pointermove [move=${move}, resize=${resize}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 200], [530, 355])
        const send = await mouseInput(page)
        const [dx, dy] = move
        const [dw, dh] = resize
        await send('mousePressed', 440, 265)
        await send('mouseReleased', 440 + dx, 265 + dy)
        await send('mousePressed', 530 + dx, 355 + dy)
        await send('mouseReleased', 530 + dx + dw, 355 + dy + dh)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [340 + dx, 200 + dy, 190 + dw, 155 + dh])
    })
}

for (const {action, sample, axis} of cartesian({
    action: ['move', 'resize'],
    sample: ['none', 'early', 'full'],
    axis: ['horizontal', 'vertical', 'diagonal'],
})) {
    test(`${action} follows the ${axis} release with move=${sample}`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 200], [530, 355])
        const send = await mouseInput(page)
        const moving = action === 'move'
        const [x, y] = moving ? [440, 265] : [530, 355]
        const vertical = axis === 'vertical'
        const horizontal = axis === 'horizontal'
        const dx = vertical ? 0 : 150
        const dy = horizontal ? 0 : 100
        await send('mousePressed', x, y)
        if (sample === 'early') {
            await send('mouseMoved', x + Math.sign(dx), y + Math.sign(dy))
        } else if (sample === 'full') {
            await send('mouseMoved', x + dx, y + dy)
        }

        await send('mouseReleased', x + dx, y + dy)
        const [box] = (await boardPanel(page)).layers
        const expected = moving ? [340 + dx, 200 + dy, 190, 155] : [340, 200, 190 + dx, 155 + dy]
        assert.deepEqual([box.x, box.y, box.w, box.h], expected)
        await page.keyboard.press('Control+z')
        const [original] = (await boardPanel(page)).layers
        assert.deepEqual([original.x, original.y, original.w, original.h], [340, 200, 190, 155])
    })
}

for (const {endpoint, releaseY} of cartesian({
    endpoint: ['to', 'from'],
    releaseY: [400, 480],
})) {
    test(`a line endpoint follows a fast release beyond the first move [${endpoint}, y=${releaseY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await drag(page, [300, 400], [500, 400])
        const send = await mouseInput(page)
        const atStart = endpoint === 'from'
        const x = atStart ? 300 : 500
        await send('mousePressed', x, 400)
        await send('mouseMoved', x + 20, 400)
        await send('mouseReleased', x + 120, releaseY)
        const [line] = (await boardPanel(page)).layers
        const expected = atStart ? [420, releaseY, 500, 400] : [300, 400, 620, releaseY]
        assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], expected)
    })
}

for (const {height, count} of cartesian({
    height: [4, 6],
    count: [1, 2],
})) {
    test(`overlapping corner handles resize from the nearest corner [${height}px, ${count} boxes]`, async t => {
        const page = await editor(t)
        const xs = [400, 560].slice(0, count)
        for (const x of xs) {
            await page.keyboard.press('r')
            await drag(page, [x, 200], [x + 80, 200 + height])
        }

        await page.keyboard.press('Control+a')
        const right = xs.at(-1) + 80
        await drag(page, [right, 200 + height], [right, 224 + height])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.reverse().map(({x, y, w, h}) => [x, y, w, h]), xs.map(x => [x, 200, 80, height + 24]))
    })
}

for (const {tool, span} of cartesian({
    tool: ['l', 'a'],
    span: [5, 6, 10],
})) {
    test(`overlapping endpoint handles move only the tip and retain the tail binding [${tool}, ${span}px]`, async t => {
        const page = await editor(t)
        for (const x of [300, 396 + span]) {
            await page.keyboard.press('r')
            await drag(page, [x, 180], [x + 100, 300])
        }

        await page.keyboard.press(tool)
        await drag(page, [398 + span, 240], [398, 240])
        const [before] = (await boardPanel(page)).layers
        if (tool === 'a') {
            assert.notEqual(before.fromBinding.nodeId, before.toBinding.nodeId)
        }

        await drag(page, [398, 240], [340, 240])
        const [after] = (await boardPanel(page)).layers
        assert.deepEqual([after.fromX, after.toX], [398 + span, 340])
        assert.deepEqual(after.fromBinding, before.fromBinding)
    })
}
