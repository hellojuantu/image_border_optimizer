const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, boardPanel, editor, confirmOpenBoard, command, setGrid, drag} = require('../test-support/editor.cjs')

async function download(page, action) {
    const [file] = await Promise.all([page.waitForEvent('download'), action()])
    return {name: file.suggestedFilename(), buffer: await readFile(await file.path())}
}

async function png(page) {
    const file = await saveCanvasPng(page)
    return {name: file.suggestedFilename(), buffer: await readFile(await file.path())}
}

async function save(page, shortcut = false) {
    const file = await download(page, () => shortcut ? page.keyboard.press('Control+s') : command(page, 'Save board'))
    assert.match(file.name, /\.board$/)
    return {...file, mimeType: 'application/octet-stream'}
}

function withHeader(file, data) {
    const header = Buffer.from(JSON.stringify(data))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    const assets = file.buffer.subarray(4 + file.buffer.readUInt32BE())
    return {...file, buffer: Buffer.concat([size, header, assets])}
}

async function open(page, file, {replace = false, shortcut = false} = {}) {
    const choose = () => shortcut ? page.keyboard.press('Control+o') : command(page, 'Open board')
    let chooser
    if (replace) {
        await choose()
        chooser = await confirmOpenBoard(page)
    } else {
        const [picker] = await Promise.all([page.waitForEvent('filechooser'), choose()])
        chooser = picker
    }

    assert.equal(await chooser.element().getAttribute('accept'), '.board')
    await chooser.setFiles(file)
}

async function drop(target, {name, buffer, mimeType}, {shiftKey = false, dx = 0, dy = 0} = {}) {
    await target.evaluate((element, {name, bytes, type, shiftKey, dx, dy}) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([Uint8Array.from(bytes)], name, {type}))
        const box = element.getBoundingClientRect()
        element.dispatchEvent(new DragEvent('drop', {
            dataTransfer,
            bubbles: true,
            shiftKey,
            clientX: box.x + box.width / 2 + dx,
            clientY: box.y + box.height / 2 + dy,
        }))
    }, {name, bytes: [...buffer], type: mimeType, shiftKey, dx, dy})
}

async function draw(page, key, from, to, label) {
    await page.keyboard.press(key)
    await drag(page, from, to)
    if (label) {
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')
    }
}

for (const {grid, opacity} of cartesian({
    grid: ['Dots', 'None'],
    opacity: ['42', '1'],
})) {
    test(`the menu saves and reopens editable grouped connectors and image layers in a fresh workspace [${grid}, ${opacity}%]`, async t => {
        const source = await editor(t)
        await setGrid(source, grid)
        await draw(source, 'r', [300, 160], [400, 240], 'Start')
        await draw(source, 'd', [700, 160], [800, 240], 'End')
        await draw(source, 'a', [350, 200], [750, 200], 'Next')
        await source.keyboard.press('Control+a')
        await source.keyboard.press('Control+g')
        await source.keyboard.press('Control+Shift+l')
        assert.equal(await source.locator('[aria-description="Locked"]').count(), 3)
        await source.locator('#layer-upload').setInputFiles({
            name: 'map.png',
            buffer: await readFile('test/fixtures/tile.png'),
            mimeType: 'image/png',
        })

        await source.getByRole('button', {name: 'map.png'}).waitFor()
        await source.getByLabel('Opacity').fill(opacity)
        const first = await png(source)
        const board = await save(source)
        assert.equal(board.name, 'Whiteboard.board')
        const data = JSON.parse(board.buffer.subarray(4, 4 + board.buffer.readUInt32BE(0)))
        assert.equal(data.format, 'inktack')
        assert.equal(data.version, 5)
        assert.deepEqual(Object.keys(data).sort(), ['format', 'layers', 'name', 'paper', 'version'])
        const [image, connector, endNode, startNode] = data.layers
        assert.deepEqual(connector.fromBinding, {nodeId: startNode.nodeId, mode: 'inside', x: 0.5, y: 0.5})
        assert.deepEqual(connector.toBinding, {nodeId: endNode.nodeId, mode: 'inside', x: 0.5, y: 0.5})
        assert.equal(image.source.name, 'map.png')

        const page = await editor(t)
        await open(page, board)
        await page.locator('.canvas-objects button').nth(3).waitFor()
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), String(grid === 'Dots'))
        await page.keyboard.press('Escape')
        assert.deepEqual(await png(page), first)
        const labels = page.locator('.canvas-objects button')
        await labels.first().press('Space')
        assert.equal(await page.getByLabel('Opacity').inputValue(), opacity)
        assert.deepEqual(await labels.allInnerTexts(), ['map.png', 'Next', 'End', 'Start'])
        await labels.nth(1).press('Space')
        await page.getByRole('button', {name: 'Unlock', exact: true}).click()
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
        await page.getByRole('button', {name: 'Ungroup', exact: true}).click()
        await labels.last().press('Space')
        await page.keyboard.press('Shift+ArrowRight')
        const [, arrow, , start] = (await boardPanel(page)).layers
        assert.equal(start.x, 310)
        assert.equal(arrow.fromX, connector.fromX + 10)
        assert.equal(arrow.toX, connector.toX)
        await labels.nth(1).press('Space')
        await page.keyboard.press('Enter')
        assert.equal(await page.locator('#id-text').innerText(), 'Next')
        await page.locator('#id-text').fill('Proceed')
        await page.keyboard.press('Escape')
        assert.equal(await labels.nth(1).innerText(), 'Proceed')
    })
}

for (const {pattern, textAlign} of cartesian({
    pattern: ['Solid', 'Dashed'],
    textAlign: ['center', 'right'],
})) {
    test(`a labeled line survives opening, saving and reopening a board [${pattern}, ${textAlign}]`, async t => {
        const line = {
            type: 'line',
            groupIds: [],
            fromX: 320,
            fromY: 180,
            toX: 480,
            toY: 260,
            color: '#202124',
            border: 2,
            pattern,
            opacity: 100,
            label: {text: 'Review', font: '20px Arial', color: '#202124', textAlign},
        }

        const panel = {name: 'Review.png', paper: {color: '#ffffff', grid: false}, layers: [line]}
        const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, ...panel}))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        const page = await editor(t)
        await open(page, {name: 'Review.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header])})
        assert.equal(await page.locator('.canvas-objects button').innerText(), line.label.text)
        const saved = await save(page)
        const target = await editor(t)
        await open(target, saved)
        const label = target.locator('.canvas-objects button')
        await label.or(target.getByRole('alert')).waitFor()
        assert.deepEqual(await target.getByRole('alert').allInnerTexts(), [])
        assert.equal(await label.innerText(), line.label.text)
        assert.deepEqual((await boardPanel(target)).layers, [line])
    })
}

for (const {source, stroke} of cartesian({
    source: ['board', 'draft'],
    stroke: [
        {family: 'Blue', color: '#1971C2'},
        {family: 'Green', color: '#2F9E44'},
    ],
})) {
    test(`a ${source} with mixed-case hex colors selects one ${stroke.family} palette shade across layers`, async t => {
        const page = await editor(t)
        const rect = {
            type: 'rect',
            groupIds: [],
            x: 310,
            y: 100,
            w: 160,
            h: 100,
            border: 2,
            pattern: 'Solid',
            opacity: 100,
            color: stroke.color,
            fill: '#A5d8FF',
            label: {text: 'Note', font: '20px Arial', color: '#AbCdEf'},
        }

        const panel = {
            name: 'Colors.png',
            paper: {color: '#FFFFFF', grid: false},
            layers: [
                {...rect, nodeId: 'a'},
                {...rect, nodeId: 'b', x: 620, color: stroke.color.toLowerCase(), fill: '#a5d8ff'},
            ],
        }

        if (source === 'board') {
            const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, ...panel}))
            const size = Buffer.alloc(4)
            size.writeUInt32BE(header.length)
            await open(page, {name: 'Colors.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header])})
        } else {
            await page.route('https://editor.test/', route => route.fulfill({contentType: 'text/html', body: ''}), {times: 1})
            await page.reload()
            await page.evaluate(data => new Promise((resolve, reject) => {
                const request = indexedDB.open('inktack')
                request.onsuccess = () => {
                    const transaction = request.result.transaction('workspace', 'readwrite')
                    transaction.oncomplete = () => resolve()
                    transaction.onabort = () => reject(transaction.error)
                    transaction.objectStore('workspace').put({...data, view: {x: 0, y: 0, zoom: 1}}, 'current')
                    request.result.close()
                }

                request.onerror = () => reject(request.error)
            }), panel)

            await page.reload()
        }

        const button = name => page.getByRole('button', {name, exact: true})
        const objects = page.locator('.canvas-objects button')
        await objects.first().press('Space')
        await button('Stroke color').click()
        assert.equal(await button(stroke.family + ' color').getAttribute('aria-pressed'), 'true')
        assert.equal(await button('Shade 5').getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Escape')
        await objects.last().press('Shift+Space')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        assert.equal(await button(stroke.family).getAttribute('aria-pressed'), 'true')
        assert.equal(await button('Fill Sky').getAttribute('aria-pressed'), 'true')
        const saved = await boardPanel(page)
        assert.equal(saved.paper.color, '#ffffff')
        assert.deepEqual(saved.layers.map(layer => layer.label.color), ['#abcdef', '#abcdef'])
    })
}

for (const {width, outline} of cartesian({
    width: [100, 150],
    outline: [
        {y: 220, anchorX: 13 / 60, anchorY: 47 / 60},
        {y: 180, anchorX: 0.25, anchorY: 0.25},
    ],
})) {
    test(`board import and draft reload preserve independent inside and outline anchors [width ${width}, outline y=${outline.y}]`, async t => {
        const source = await editor(t)
        await draw(source, 'r', [300, 160], [300 + width, 240])
        await draw(source, 'r', [700, 160], [800, 240])
        await draw(source, 'a', [375, 180], [700, outline.y])
        const file = await save(source)
        const [arrow, right, left] = JSON.parse(file.buffer.subarray(4)).layers
        assert.deepEqual(arrow.fromBinding, {nodeId: left.nodeId, mode: 'inside', x: 75 / width, y: 0.25})
        assert.equal(arrow.toBinding.nodeId, right.nodeId)
        assert.equal(arrow.toBinding.mode, 'orbit')
        assert.ok(Math.abs(arrow.toBinding.x - outline.anchorX) < 1e-8)
        assert.ok(Math.abs(arrow.toBinding.y - outline.anchorY) < 1e-8)
        for (const key of ['fromId', 'toId', 'inside']) {
            assert.ok(!(key in arrow))
        }

        const page = await editor(t)
        await open(page, file)
        await page.locator('.canvas-objects button').nth(2).waitFor()
        assert.deepEqual((await boardPanel(page)).layers[0], arrow)
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        assert.deepEqual((await boardPanel(page)).layers[0], arrow)
    })
}

for (const {text, existing} of cartesian({
    text: ['Draft', 'Q&A <2>'],
    existing: ['o', 'd'],
})) {
    test(`Ctrl+S captures live text and image layers, Ctrl+O replaces the drawing and one undo restores existing work [${text}, existing ${existing}]`, async t => {
        const source = await editor(t)
        await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await source.locator('.canvas-objects button').waitFor()
        await source.keyboard.press('Control+d')
        await draw(source, 'p', [380, 200], [520, 320])
        await source.keyboard.press('t')
        await source.mouse.click(420, 250)
        await source.locator('#id-text').fill(text)
        const board = await save(source, true)
        assert.equal(await source.locator('#id-text').innerText(), text)
        const expected = await png(source)

        const page = await editor(t)
        await draw(page, existing, [300, 160], [480, 240], 'Keep')
        const original = await png(page)
        await open(page, board, {replace: true, shortcut: true})
        const objects = page.locator('.canvas-objects button')
        await objects.nth(3).waitFor()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [text, 'Pen stroke', 'tile.png', 'tile.png'])
        assert.deepEqual(await png(page), expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Keep'])
        assert.deepEqual(await png(page), original)
        await page.keyboard.press('Control+Shift+z')
        await objects.nth(3).waitFor()
        assert.deepEqual(await png(page), expected)
    })
}

for (const {action, undo} of cartesian({
    action: ['insert', 'replace'],
    undo: ['edit', 'board change'],
})) {
    test(`a pending board import belongs to the canvas that started it [${action}, undo ${undo}]`, async t => {
        const source = await editor(t)
        await draw(source, 'o', [580, 220], [720, 340])
        const ellipse = await save(source)
        await source.keyboard.press('Delete')
        await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await source.getByRole('button', {name: 'tile.png'}).waitFor()
        const image = await save(source)

        const page = await editor(t)
        const objects = page.locator('.canvas-objects button')
        await draw(page, 'r', [320, 180], [460, 300])
        if (undo === 'board change') {
            await open(page, ellipse, {replace: true})
            await objects.filter({hasText: 'Ellipse'}).waitFor()
        } else {
            await draw(page, 'o', [580, 220], [720, 340])
        }

        await page.evaluate(() => {
            const decode = HTMLImageElement.prototype.decode
            HTMLImageElement.prototype.decode = async function () {
                await decode.call(this)
                await new Promise(resolve => window.finishDecode = resolve)
            }
        })

        if (action === 'insert') {
            await drop(page.locator('#id-canvas'), image, {shiftKey: true})
        } else {
            await open(page, image, {replace: true})
        }

        await page.waitForFunction(() => !!window.finishDecode)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await objects.allInnerTexts(), ['Rectangle'])
        await page.evaluate(() => window.finishDecode())
        if (undo === 'board change') {
            await page.getByText('Canvas changed. Try importing again.').waitFor()
            assert.deepEqual(await objects.allInnerTexts(), ['Rectangle'])
            await page.keyboard.press('Control+y')
            assert.deepEqual(await objects.allInnerTexts(), ['Ellipse'])
        } else {
            await objects.filter({hasText: 'tile.png'}).waitFor()
            assert.deepEqual(await objects.allInnerTexts(), action === 'insert' ? ['tile.png', 'Rectangle'] : ['tile.png'])
            await page.keyboard.press('Control+z')
            assert.deepEqual(await objects.allInnerTexts(), ['Rectangle'])
        }
    })
}

for (const {order, offset} of cartesian({
    order: [
        {first: 'r', second: 'o', layers: ['circle', 'rect']},
        {first: 'o', second: 'r', layers: ['rect', 'circle']},
    ],
    offset: [30, 210],
})) {
    test(`dropping a board restores its layers in order across a reload [${order.layers.join('/')}, offset ${offset}]`, async t => {
        const source = await editor(t)
        await draw(source, order.first, [320, 200], [500, 300], 'One')
        await draw(source, order.second, [320 + offset, 200], [480 + offset, 300], 'Two')
        const board = await save(source)
        const page = await editor(t)
        await drop(page.locator('#id-canvas'), board)
        const labels = page.locator('.canvas-objects button')
        await labels.nth(1).waitFor()
        assert.deepEqual(await labels.allInnerTexts(), ['Two', 'One'])
        await page.reload()
        await labels.nth(1).waitFor()
        assert.deepEqual(await labels.allInnerTexts(), ['Two', 'One'])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(layer => layer.type), order.layers)
        assert.equal(layers[0].x - layers[1].x, offset)
    })
}

for (const {shape, damage} of cartesian({
    shape: [
        {key: 'r', name: 'Rectangle'},
        {key: 'o', name: 'Ellipse'},
    ],
    damage: [
        {name: 'truncated header', corrupt: bytes => bytes.subarray(0, -1)},
        {name: 'trailing byte', corrupt: bytes => Buffer.concat([bytes, Buffer.alloc(1)])},
        {name: 'invalid UTF-8 in label', corrupt: bytes => {
            const damaged = Buffer.from(bytes)
            const offset = damaged.indexOf('Keep')
            assert.ok(offset >= 4)
            damaged[offset] = 0xff
            return damaged
        }},
    ],
})) {
    test(`malformed board files cannot replace a drawing or add an undo step [${shape.name}, ${damage.name}]`, async t => {
        const page = await editor(t)
        await draw(page, shape.key, [340, 220], [550, 350], 'Keep')
        const before = await save(page)
        await drop(page.locator('#id-canvas'), {...before, buffer: damage.corrupt(before.buffer)})
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await save(page), before)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [shape.name])
    })
}

for (const {copies, damage} of cartesian({
    copies: [1, 2],
    damage: ['whole image', 'PNG signature'],
})) {
    test(`an unreadable image in a board rejects all layers before touching the current drawing [copies ${copies}, ${damage}]`, async t => {
        const source = await editor(t)
        const tile = await readFile('test/fixtures/tile.png')
        await draw(source, 'r', [300, 160], [460, 240], 'Imported')
        await source.locator('#layer-upload').setInputFiles({name: 'tile.png', mimeType: 'image/png', buffer: tile})
        await source.getByRole('button', {name: 'tile.png'}).waitFor()
        if (copies === 2) {
            await source.keyboard.press('Control+d')
            await source.getByRole('button', {name: 'tile.png'}).nth(1).waitFor()
        }

        const board = await save(source)
        const offset = board.buffer.indexOf(tile)
        assert.ok(offset >= 0)
        const length = damage === 'whole image' ? tile.length : 8
        board.buffer.fill(0, offset, offset + length)

        const page = await editor(t)
        await draw(page, 'o', [340, 220], [550, 350], 'Keep')
        const before = await save(page)
        await open(page, board, {replace: true})
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await save(page), before)
    })
}

for (const {shape, stem} of cartesian({
    shape: ['r', 'o'],
    stem: ['tile', 'tile.v2'],
})) {
    test(`a cleared font and a decodable image with a generic MIME type can round-trip [${shape}, ${stem}.bin]`, async t => {
        const source = await editor(t)
        await draw(source, shape, [320, 180], [480, 260], 'Review')
        await source.keyboard.press('Enter')
        await source.getByLabel('Font size', {exact: true}).fill('')
        await source.locator('#id-text').press('Escape')
        await source.locator('#layer-upload').setInputFiles({
            name: stem + '.bin',
            mimeType: 'application/octet-stream',
            buffer: await readFile('test/fixtures/tile.png'),
        })

        await source.getByRole('button', {name: stem + '.png'}).waitFor()
        const image = await png(source)
        const page = await editor(t)
        await open(page, await save(source))
        await page.locator('.canvas-objects button').nth(1).waitFor()
        assert.equal(await page.locator('.canvas-objects button').first().innerText(), stem + '.png')
        assert.deepEqual(await png(page), image)
        const label = page.locator('.canvas-objects button').last()
        assert.equal(await label.innerText(), 'Review')
        await label.press('Space')
        await page.keyboard.press('Enter')
        assert.equal(await page.getByLabel('Font size', {exact: true}).inputValue(), '20')
    })
}

for (const {invalid: [name, change], shortcut} of cartesian({
    invalid: [
        ['version 4', ({board}) => board.version = 4],
        ['version 2', ({board}) => board.version = 2],
        ['version 3', ({board}) => board.version = 3],
        ['conflicting group locks', ({arrow}) => arrow.locked = true],
        ['invalid label alignment', ({end}) => end.label.textAlign = 'top'],
        ['a legacy start ID', ({arrow, start}) => arrow.fromId = start.nodeId],
        ['a legacy end ID', ({arrow, end}) => arrow.toId = end.nodeId],
        ['a legacy inside field', ({arrow}) => arrow.inside = null],
        ['a missing anchor target', ({arrow}) => arrow.toBinding.nodeId = 'missing'],
        ['an unknown anchor mode', ({arrow}) => arrow.fromBinding.mode = 'edge'],
        ['an incomplete anchor', ({arrow}) => delete arrow.fromBinding.x],
        ['an out-of-range anchor', ({arrow}) => arrow.toBinding.y = 10.01],
        ['an anchor outside the ellipse', ({arrow}) => Object.assign(arrow.toBinding, {mode: 'inside', x: 0, y: 0})],
        ['an off-center auto anchor', ({arrow}) => Object.assign(arrow.fromBinding, {mode: 'auto', x: 0.25})],
        ['an anchor on a rectangle', ({arrow, start}) => start.toBinding = arrow.toBinding],
        ['a resolved anchor outside board limits', ({start}) => start.x = 1e9],
    ],
    shortcut: [false, true],
})) {
    test(`opening a board with ${name} leaves the current drawing intact [shortcut=${shortcut}]`, async t => {
        const page = await editor(t)
        await draw(page, 'r', [300, 160], [460, 240], 'Start')
        await draw(page, 'o', [510, 160], [670, 240], 'End')
        await draw(page, 'a', [380, 200], [510, 200])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const before = await save(page)
        const data = JSON.parse(before.buffer.subarray(4))
        assert.equal(data.layers[0].groupIds.length, 1)
        const [arrow, end, start] = data.layers
        change({board: data, arrow, end, start})
        await open(page, withHeader(before, data), {replace: true, shortcut})
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await save(page), before)
    })
}

for (const {axis, shiftKey} of cartesian({
    axis: ['x', 'y'],
    shiftKey: [false, true],
})) {
    test(`a board at the coordinate limits is valid until the drop moves it beyond them [${axis}, shift=${shiftKey}]`, async t => {
        const page = await editor(t)
        await draw(page, 'r', [320, 180], [420, 260], 'café')
        await draw(page, 'o', [520, 180], [620, 260])
        const before = await save(page)
        const data = JSON.parse(before.buffer.subarray(4))
        data.layers[0][axis] = -1e9
        data.layers[1][axis] = 1e9
        await drop(page.locator('#id-canvas'), withHeader(before, data), {shiftKey})
        if (shiftKey) {
            await page.getByText('Could not open this board.', {exact: false}).waitFor()
            assert.deepEqual(await save(page), before)
        } else {
            await page.getByText('Board replaced.', {exact: false}).waitFor()
            assert.deepEqual(await boardPanel(page), data)
            await page.keyboard.press('Control+a')
            const keys = axis === 'x' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp']
            for (const key of keys) {
                await page.keyboard.press(key)
                assert.deepEqual(await boardPanel(page), data)
            }
        }
    })
}

for (const {width, height} of cartesian({
    width: [140, 72],
    height: [100, 60],
})) {
    test(`round edges persist on rectangles and diamonds through undo, board files and reload [${width}×${height}]`, async t => {
        const page = await editor(t)
        const button = name => page.getByRole('button', {name, exact: true})
        for (const [key, x] of [['r', 320], ['d', 520], ['o', 720]]) {
            await page.keyboard.press(key)
            await drag(page, [x, 170], [x + width, 170 + height])
        }

        assert.ok(await button('Round').isHidden())
        await page.keyboard.press('Control+a')
        const sharp = await png(page)
        await button('Round').click()
        const rounded = await png(page)
        assert.notDeepEqual(rounded.buffer, sharp.buffer)
        const saved = await save(page)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await png(page)).buffer, sharp.buffer)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await png(page)).buffer, rounded.buffer)
        const other = await editor(t)
        await open(other, saved)
        await other.locator('.canvas-objects button').nth(2).waitFor()
        await other.reload()
        await other.locator('.canvas-objects button').nth(2).waitFor()
        const {layers} = await boardPanel(other)
        assert.deepEqual(layers.map(layer => [layer.type, layer.rounded]), [['circle', undefined], ['diamond', true], ['rect', true]])
        assert.deepEqual((await png(other)).buffer, rounded.buffer)
    })
}

for (const {shape, shortcut} of cartesian({
    shape: ['r', 'd'],
    shortcut: ['Meta+o', 'Control+o'],
})) {
    test(`Open board offers a backup before picking a replacement and Cancel leaves history intact [${shape}, ${shortcut}]`, async t => {
        const page = await editor(t)
        await draw(page, shape, [320, 200], [480, 320])
        const original = await save(page, true)
        const dialog = page.getByRole('dialog', {name: 'Open board'})
        let prompts = 0
        page.on('filechooser', () => prompts++)
        await command(page, 'Open board')
        await dialog.waitFor()
        assert.equal(await dialog.locator(':focus').innerText(), 'Cancel')
        const backup = await download(page, () => dialog.getByRole('button', {name: 'Save a copy'}).click())
        assert.deepEqual(backup.buffer, original.buffer)
        assert.ok(await dialog.isVisible())
        await page.keyboard.press('Escape')
        await dialog.waitFor({state: 'hidden'})
        await page.keyboard.press(shortcut)
        await dialog.getByRole('button', {name: 'Cancel'}).click()
        assert.equal(prompts, 0)
        assert.deepEqual(await save(page, true), original)
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

function boardTransfer(page, withText = false) {
    return page.evaluateHandle(includeText => {
        const data = new DataTransfer()
        if (includeText) {
            data.setData('text/plain', 'drawing.board')
        }

        data.items.add(new File([''], 'drawing.board'))
        return data
    }, withText)
}

for (const {withText, mode} of cartesian({
    withText: [false, true],
    mode: [
        {shiftKey: false, hint: 'Drop a .board file'},
        {shiftKey: true, hint: 'Drop to add to this drawing'},
    ],
})) {
    test(`a board drag hides the welcome actions until the file leaves the canvas [text=${withText}, shift=${mode.shiftKey}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const welcome = page.getByRole('button', {name: 'Open images'})
        const transfer = await boardTransfer(page, withText)
        await welcome.waitFor()
        await canvas.dispatchEvent('dragover', {dataTransfer: transfer, shiftKey: mode.shiftKey})
        assert.ok(await welcome.isHidden())
        assert.ok(await page.getByText(mode.hint, {exact: false}).isVisible())
        await canvas.dispatchEvent('dragleave', {dataTransfer: transfer, shiftKey: mode.shiftKey})
        assert.ok(await welcome.isVisible())
    })
}

for (const {dx, dy} of cartesian({
    dx: [0, 150],
    dy: [0, -120],
})) {
    test(`Shift-drop inserts a separate copy with local bindings, plain drop replaces and one undo recovers both [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editor(t)
        await draw(page, 'r', [320, 180], [420, 260])
        await draw(page, 'o', [520, 180], [620, 260])
        await draw(page, 'a', [370, 220], [570, 220])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const file = await save(page, true)
        const canvas = page.locator('#id-canvas')
        const objects = page.locator('.canvas-objects button')
        const hint = page.getByRole('status').filter({hasText: 'Drop a .board file'})
        const transfer = await boardTransfer(page)

        await canvas.dispatchEvent('dragover', {dataTransfer: transfer})
        assert.match(await hint.innerText(), /replace this drawing/)
        await canvas.dispatchEvent('dragover', {dataTransfer: transfer, shiftKey: true})
        assert.equal(await hint.innerText(), 'Drop to add to this drawing')
        await drop(canvas, file, {shiftKey: true, dx, dy})
        assert.ok(await hint.getByText('Drop to add to this drawing').isHidden())
        await objects.nth(5).waitFor()
        const merged = await boardPanel(page)
        const [arrow, ellipse, rect, original] = merged.layers
        assert.equal(await page.locator('.canvas-objects [aria-pressed=true]').count(), 3)
        assert.deepEqual([rect.x, rect.y, ellipse.x, ellipse.y], [490 + dx, 320 + dy, 690 + dx, 320 + dy])
        assert.notEqual(arrow.groupIds[0], original.groupIds[0])
        assert.notEqual(arrow.fromBinding.nodeId, original.fromBinding.nodeId)
        assert.equal(arrow.fromBinding.nodeId, rect.nodeId)
        assert.equal(arrow.toBinding.nodeId, ellipse.nodeId)
        await page.keyboard.press('Control+z')
        assert.equal(await objects.count(), 3)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await boardPanel(page), merged)
        await drop(canvas, file)
        await page.getByText('Board replaced.', {exact: false}).waitFor()
        assert.equal(await objects.count(), 3)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await boardPanel(page), merged)
    })
}

async function interleavedBoard(t, groupIds, platform) {
    const source = await editor(t)
    for (let index = 0; index < 6; index++) {
        const x = 280 + 100 * index
        await source.keyboard.press('r')
        await drag(source, [x, 180], [x + 70, 260])
    }

    const file = await save(source)
    const data = JSON.parse(file.buffer.subarray(4))
    data.layers.forEach((layer, index) => {
        layer.groupIds = groupIds[index]
    })

    const page = await editor(t, null, {platform})
    await open(page, withHeader(file, data))
    await page.locator('.canvas-objects button').nth(5).waitFor({state: 'attached'})
    return page
}

async function enterBoardGroup(page, index) {
    const [x, y] = await page.locator('#id-canvas').evaluate((canvas, index) => {
        const {width, height} = canvas
        const {data} = canvas.getContext('2d').getImageData(0, 0, width, height)
        const first = data.findIndex((value, i) => i % 4 === 3 && value > 0) >> 2
        return [first % width + (5 - index) * 100, Math.floor(first / width) + 40]
    }, index)

    await page.mouse.dblclick(x, y)
}

for (const {groups, direction} of cartesian({
    groups: [
        {ids: 'cabaaa', front: '103452', back: '021345'},
        {ids: 'ababcc', front: '021345', back: '130245'},
    ],
    direction: ['front', 'back'],
})) {
    test(`moving interleaved group a toward the ${direction} shifts each selected run in ${groups.ids}`, async t => {
        const page = await interleavedBoard(t, Array.from(groups.ids, group =>
            groups.ids.indexOf(group) === groups.ids.lastIndexOf(group) ? [] : [group]))

        const rows = page.locator('.canvas-objects button')
        await rows.nth(groups.ids.indexOf('a')).press('Space')
        const before = (await boardPanel(page)).layers
        const action = direction === 'front' ? 'Bring forward' : 'Send backward'
        await page.getByRole('button', {name: action, exact: true}).click()
        const expected = Array.from(groups[direction], index => before[Number(index)])
        assert.deepEqual((await boardPanel(page)).layers, expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {direction, edge} of cartesian({
    direction: [
        {step: 'Bring forward', edge: 'Bring to front', index: 4, once: '014235', all: '401235'},
        {step: 'Send backward', edge: 'Send to back', index: 0, once: '120345', all: '123405'},
    ],
    edge: [false, true],
})) {
    const action = edge ? direction.edge : direction.step
    test(`${action} reaches the next group member across an unrelated layer`, async t => {
        const page = await interleavedBoard(t, [['group'], [], ['group'], [], ['group'], []])
        const before = (await boardPanel(page)).layers
        await enterBoardGroup(page, direction.index)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.equal(await selected.count(), 1)
        await page.getByRole('button', {name: action, exact: true}).click()
        const order = edge ? direction.all : direction.once
        assert.deepEqual((await boardPanel(page)).layers, Array.from(order, index => before[Number(index)]))
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {direction, input} of cartesian({
    direction: [
        {action: 'Bring forward', shortcut: 'BracketRight', index: 0, order: '420135'},
        {action: 'Send backward', shortcut: 'BracketLeft', index: 5, order: '024531'},
    ],
    input: [
        {name: 'button'},
        {name: 'keyboard on Mac', platform: 'MacIntel', modifier: 'Meta'},
        {name: 'keyboard on Windows', platform: 'Win32', modifier: 'Control'},
    ],
})) {
    test(`${direction.action} respects inner groups across intervening layers [${input.name}]`, async t => {
        const groups = [['middle', 'outer'], [], ['inner', 'middle', 'outer'], [], ['inner', 'middle', 'outer'], ['outer']]
        const page = await interleavedBoard(t, direction.index === 0 ? groups : groups.reverse(), input.platform)
        const before = (await boardPanel(page)).layers
        await enterBoardGroup(page, direction.index)
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
        if (input.modifier) {
            await page.keyboard.press(input.modifier + '+' + direction.shortcut)
        } else {
            await page.getByRole('button', {name: direction.action, exact: true}).click()
        }

        const expected = Array.from(direction.order, index => before[Number(index)])
        assert.deepEqual((await boardPanel(page)).layers, expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, expected)
    })
}

for (const {tool, grouped} of cartesian({
    tool: ['r', 'o'],
    grouped: [false, true],
})) {
    test(`Shift-drop preserves the source board locks through redo [${tool}, grouped=${grouped}]`, async t => {
        const page = await editor(t)
        await draw(page, tool, [320, 180], [420, 260])
        if (grouped) {
            await draw(page, 'd', [500, 180], [600, 260])
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }

        await page.keyboard.press('Control+Shift+l')
        await draw(page, 'l', [340, 300], [500, 320])
        const original = await boardPanel(page)
        const locks = original.layers.map(layer => !!layer.locked)
        assert.deepEqual(locks, grouped ? [false, true, true] : [false, true])
        const file = await save(page, true)
        await drop(page.locator('#id-canvas'), file, {shiftKey: true})
        await page.locator('.canvas-objects button').nth(2 * locks.length - 1).waitFor()
        const merged = await boardPanel(page)
        assert.deepEqual(merged.layers.map(layer => !!layer.locked), [...locks, ...locks])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await boardPanel(page), original)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await boardPanel(page), merged)
    })
}
