const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function save(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    return readFile(await download.path())
}

function layers(board) {
    return JSON.parse(board.subarray(4, 4 + board.readUInt32BE(0))).layers
}

async function open(page, board) {
    await page.locator('#board-upload').setInputFiles({name: 'drawing.board', mimeType: 'application/octet-stream', buffer: board})
}

function withAngles(board, angles) {
    const offset = 4 + board.readUInt32BE(0)
    const header = JSON.parse(board.subarray(4, offset))
    for (const layer of header.layers) {
        layer.angle = angles[layer.type]
    }

    const data = Buffer.from(JSON.stringify(header))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(data.length)
    return Buffer.concat([size, data, board.subarray(offset)])
}

for (const {shape, edge} of cartesian({
    shape: ['r', 'o'],
    edge: [
        {flat: [750, 150], shift: [350, 150], expected: {x: 325, y: 175, w: 250, h: 200}},
        {flat: [550, 550], shift: [550, 90], expected: {x: 496, y: 96, w: 60, h: 48}},
    ],
})) {
    test(`a rotated flat corner keeps the last visible size for the next proportional resize [${shape}, ${edge.flat}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape)
        await drag(page, [400, 200], [600, 300])
        await drag(page, [500, 176], [574, 250])
        await page.mouse.move(450, 350)
        await page.mouse.down()
        await page.mouse.move(470, 250)
        await page.mouse.move(...edge.flat)
        await page.mouse.up()
        const [preview] = layers(await save(page))
        assert.deepEqual([preview.x, preview.y, preview.w, preview.h, preview.angle], [460, 160, 100, 80, Math.PI / 2])
        await page.keyboard.down('Shift')
        await drag(page, [470, 250], edge.shift)
        await page.keyboard.up('Shift')
        const board = await save(page)
        const expected = [{...preview, ...edge.expected}]
        assert.deepEqual(layers(board), expected)
        const reopened = await editor(t)
        await open(reopened, board)
        await reopened.locator('.canvas-objects button').waitFor()
        assert.deepEqual(layers(await save(reopened)), expected)
    })
}

for (const {shape, turn} of cartesian({
    shape: ['r', 'd'],
    turn: [{x: 376, angle: -Math.PI / 2}, {x: 504, angle: Math.PI / 2}],
})) {
    test(`one undo reverses a rotation and redo restores the angle across reload and grouped copies [${shape}, ${turn.angle} rad]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape)
        await drag(page, [360, 180], [520, 260])
        const before = layers(await save(page))
        assert.equal(Object.hasOwn(before[0], 'angle'), false)
        await drag(page, [440, 156], [turn.x, 220])
        const rotated = layers(await save(page))
        assert.ok(Math.abs(rotated[0].angle - turn.angle) < 1e-6)
        assert.deepEqual(rotated, [{...before[0], angle: rotated[0].angle}])
        await page.keyboard.press('Control+z')
        assert.deepEqual(layers(await save(page)), before)
        await page.keyboard.press('Control+y')
        await page.reload()
        await page.locator('.canvas-objects button').waitFor()
        assert.deepEqual(layers(await save(page)), rotated)
        await page.locator('.canvas-objects button').press('Space')
        await page.keyboard.press('Control+d')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.evaluate(() => {
            const clipboardData = new DataTransfer()
            for (const type of ['copy', 'paste']) {
                document.body.dispatchEvent(new ClipboardEvent(type, {bubbles: true, cancelable: true, clipboardData}))
            }
        })

        const copies = layers(await save(page))
        assert.equal(copies.length, 4)
        assert.ok(copies.every(layer => layer.angle === rotated[0].angle && layer.groupIds[0]))
        assert.equal(copies[0].groupIds[0], copies[1].groupIds[0])
        assert.equal(copies[2].groupIds[0], copies[3].groupIds[0])
        assert.notEqual(copies[0].groupIds[0], copies[2].groupIds[0])
    })
}

for (const {textAngle, segments} of cartesian({
    textAngle: [-0.31, Math.PI / 2],
    segments: [{arrow: 0.75, line: 0.9}, {arrow: -0.75, line: -0.9}],
})) {
    test(`board files preserve signed rotations and live text without rotating line or arrow coordinates twice [text ${textAngle}, arrow ${segments.arrow}, line ${segments.line}]`, async t => {
        const source = await editor(t)
        for (const [i, key] of ['r', 'o', 'd', 'p', 'l', 'a'].entries()) {
            await source.keyboard.press(key)
            const x = 300 + i * 110
            await drag(source, [x, 150], [x + 75, 230])
        }

        await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await source.locator('.canvas-objects button').nth(6).waitFor()
        await source.keyboard.press('t')
        await source.mouse.click(360, 380)
        await source.locator('#id-text').fill('Original')
        await source.keyboard.press('Escape')
        const board = await save(source)
        const angles = {rect: -0.42, circle: 0.25, diamond: 0.34, pen: -1.25, image: 1.4, text: textAngle}
        const expected = layers(board)
        assert.deepEqual(expected.map(layer => layer.type), ['text', 'image', 'arrow', 'line', 'pen', 'diamond', 'circle', 'rect'])
        for (const layer of expected) {
            if (Object.hasOwn(angles, layer.type)) {
                layer.angle = angles[layer.type]
            }
        }

        const page = await editor(t)
        await open(page, withAngles(board, {...angles, ...segments}))
        await page.locator('.canvas-objects button').nth(7).waitFor()
        assert.deepEqual(layers(await save(page)), expected)
        await page.locator('.canvas-objects button').first().press('Space')
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('Pending')
        expected[0].text = 'Pending'
        const pending = await save(page)
        assert.deepEqual(layers(pending), expected)
        const reopened = await editor(t)
        await open(reopened, pending)
        await reopened.locator('.canvas-objects button').nth(7).waitFor()
        assert.deepEqual(layers(await save(reopened)), expected)
        await page.reload()
        await page.locator('.canvas-objects button').first().waitFor()
        assert.deepEqual(layers(await save(page)), expected)
    })
}

for (const {shape, angle} of cartesian({
    shape: [{key: 'd', type: 'diamond'}, {key: 'r', type: 'rect'}],
    angle: ['45', null],
})) {
    test(`rejecting ${shape.type} angle ${JSON.stringify(angle)} keeps the current board and history`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [340, 180], [450, 240])
        const before = await save(page)
        await open(page, withAngles(before, {[shape.type]: angle}))
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await save(page), before)
        await page.keyboard.press('Control+z')
        assert.deepEqual(layers(await save(page)), [])
    })
}

for (const {end, span} of cartesian({
    end: ['from', 'to'],
    span: [5, 200],
})) {
    test(`a line keeps its grab offset when dragging the ${end} handle [${span}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await drag(page, [400, 200], [400 + span, 200])
        const [original] = layers(await save(page))
        const direction = end === 'to' ? -1 : 1
        const grab = original[end + 'X'] + direction * 2
        await drag(page, [grab, 200], [grab + direction * 3, 200], 1)
        assert.deepEqual(layers(await save(page)), [{...original, [end + 'X']: original[end + 'X'] + direction * 3}])
        await page.keyboard.press('Control+z')
        assert.deepEqual(layers(await save(page)), [original])
    })
}

for (const {creating, shift} of cartesian({
    creating: [false, true],
    shift: [false, true],
})) {
    test(`a line preserves the last in-range endpoint at the board edge [creating=${creating}, Shift=${shift}]`, async t => {
        const page = await editor(t)
        const line = {
            type: 'line',
            groupIds: [],
            color: '#202124',
            border: 2,
            pattern: 'Solid',
            opacity: 100,
            fromX: 999999800,
            fromY: 320,
            toX: 1000000000,
            toY: 320,
        }

        const header = Buffer.from(JSON.stringify({
            format: 'inktack',
            version: 5,
            name: 'Edge',
            paper: {color: '#ffffff', grid: false},
            layers: [line],
        }))

        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await open(page, Buffer.concat([size, header]))
        await page.locator('.canvas-objects button').waitFor()
        const {x, y, width, height} = await page.locator('.center').boundingBox()
        const right = Math.round(x + width / 2) + 100
        const top = Math.round(y + height / 2)
        await page.keyboard.press(creating ? 'l' : 'Control+a')
        await page.mouse.move(creating ? right - 200 : right, top)
        await page.mouse.down()
        await page.mouse.move(right - 2, top + 77)
        if (shift) {
            await page.keyboard.down('Shift')
        } else {
            await page.mouse.move(right + 10, top + 77)
        }

        await page.mouse.up()
        if (shift) {
            await page.keyboard.up('Shift')
        }

        const saved = layers(await save(page))
        assert.equal(saved.length, creating ? 2 : 1)
        assert.deepEqual([saved[0].fromX, saved[0].fromY, saved[0].toX, saved[0].toY], [line.fromX, line.fromY, line.toX - 2, line.toY + 77])
        await page.keyboard.press('Control+z')
        assert.deepEqual(layers(await save(page)), [line])
    })
}
