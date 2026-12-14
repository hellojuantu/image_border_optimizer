const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {saveCanvasPng, boardPanel, editor, command, setGrid, drag, zoomAction, zoomPercent} = require('../test-support/editor.cjs')

async function download(page, action) {
    const [file] = await Promise.all([page.waitForEvent('download'), action()])
    return {name: file.suggestedFilename(), buffer: await readFile(await file.path())}
}

async function png(page, index = 0) {
    const file = await saveCanvasPng(page, index)
    return {name: file.suggestedFilename(), buffer: await readFile(await file.path())}
}

async function save(page, shortcut = false) {
    const file = await download(page, () => shortcut ? page.keyboard.press('Control+s') : command(page, 'Save board'))
    assert.match(file.name, /\.board$/)
    return {...file, mimeType: 'application/octet-stream'}
}

async function open(page, file, shortcut = false) {
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        shortcut ? page.keyboard.press('Control+o') : command(page, 'Open board'),
    ])

    assert.equal(await chooser.element().getAttribute('accept'), '.board')
    await chooser.setFiles(file)
}

async function drop(target, {name, buffer, mimeType}) {
    await target.evaluate((element, {name, bytes, type}) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([Uint8Array.from(bytes)], name, {type}))
        const box = element.getBoundingClientRect()
        element.dispatchEvent(new DragEvent('drop', {
            dataTransfer,
            bubbles: true,
            clientX: box.x + box.width / 2,
            clientY: box.y + box.height / 2,
        }))
    }, {name, bytes: [...buffer], type: mimeType})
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

test('the menu saves and reopens editable grouped connectors and image layers in a fresh workspace', async t => {
    const source = await editor(t)
    await setGrid(source, 'Dots')
    await draw(source, 'r', [300, 160], [400, 240], 'Start')
    await draw(source, 'd', [700, 160], [800, 240], 'End')
    await draw(source, 'a', [350, 200], [750, 200], 'Next')
    await source.keyboard.press('Control+a')
    await source.keyboard.press('Control+g')
    await source.keyboard.press('Control+Shift+l')
    assert.equal(await source.getByTitle('Unlock layer').count(), 3)
    await command(source, 'New canvas')
    await source.locator('#layer-upload').setInputFiles({
        name: 'map.png',
        buffer: await readFile('test/fixtures/tile.png'),
        mimeType: 'image/png',
    })

    await source.locator('.layer-label').waitFor()
    await source.getByLabel('Opacity').fill('42')
    await source.locator('.image-name').first().click()
    const first = await png(source)
    const second = await png(source, 1)
    await source.locator('.image-name').first().click()
    const board = await save(source)
    assert.equal(board.name, 'Whiteboard.board')
    const data = JSON.parse(board.buffer.subarray(4, 4 + board.buffer.readUInt32BE(0)))
    assert.equal(data.format, 'inktack')
    assert.equal(data.version, 4)
    for (const panel of data.panels) {
        assert.deepEqual(Object.keys(panel).sort(), ['layers', 'name', 'paper'])
    }

    const [connector, endNode, startNode] = data.panels[0].layers
    assert.deepEqual(connector.fromBinding, {nodeId: startNode.nodeId, mode: 'inside', x: 0.5, y: 0.5})
    assert.deepEqual(connector.toBinding, {nodeId: endNode.nodeId, mode: 'inside', x: 0.5, y: 0.5})
    assert.equal(data.panels[1].layers[0].source.name, 'map.png')

    const page = await editor(t)
    await open(page, board)
    await page.locator('.image-block').nth(1).waitFor()
    assert.deepEqual(await page.locator('.image-name').allInnerTexts(), ['Whiteboard.png', 'Canvas 2.png'])
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '0')
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'true')
    await page.keyboard.press('Escape')
    assert.deepEqual(await png(page), first)
    assert.deepEqual(await png(page, 1), second)
    await page.locator('.image-name').last().click()
    await page.locator('.layer-label').click()
    assert.equal(await page.getByLabel('Opacity').inputValue(), '42')
    await page.locator('.image-name').first().click()
    const labels = page.locator('.layer-label')
    assert.deepEqual(await labels.allInnerTexts(), ['Next', 'End', 'Start'])
    const unlock = page.getByTitle('Unlock layer')
    assert.equal(await unlock.count(), 3)
    await unlock.first().click()
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 3)
    await page.getByRole('button', {name: 'Ungroup', exact: true}).click()
    await labels.last().click()
    await page.keyboard.press('Shift+ArrowRight')
    const [arrow, , start] = (await boardPanel(page)).layers
    assert.equal(start.x, 310)
    assert.equal(arrow.fromX, connector.fromX + 10)
    assert.equal(arrow.toX, connector.toX)
    await labels.first().click()
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').innerText(), 'Next')
    await page.locator('#id-text').fill('Proceed')
    await page.keyboard.press('Escape')
    assert.equal(await labels.first().innerText(), 'Proceed')
})

test('a labeled line survives opening, saving and reopening a board', async t => {
    const line = {
        type: 'line',
        groupIds: [],
        fromX: 320,
        fromY: 180,
        toX: 480,
        toY: 260,
        color: '#202124',
        border: 2,
        pattern: 'Solid',
        opacity: 100,
        label: {text: 'Review', font: '20px Arial', color: '#202124', textAlign: 'center'},
    }

    const panel = {name: 'Review.png', paper: {color: '#ffffff', grid: false}, layers: [line]}
    const header = Buffer.from(JSON.stringify({format: 'inktack', version: 4, index: 0, panels: [panel]}))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    const page = await editor(t)
    await open(page, {name: 'Review.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header])})
    assert.equal(await page.locator('.layer-label').innerText(), line.label.text)
    const saved = await save(page)
    const target = await editor(t)
    await open(target, saved)
    const label = target.locator('.layer-label')
    await label.or(target.getByRole('alert')).waitFor()
    assert.deepEqual(await target.getByRole('alert').allInnerTexts(), [])
    assert.equal(await label.innerText(), line.label.text)
    assert.deepEqual((await boardPanel(target)).layers, [line])
})

test('board import and draft reload preserve independent inside and outline anchors', async t => {
    const source = await editor(t)
    await draw(source, 'r', [300, 160], [400, 240])
    await draw(source, 'r', [700, 160], [800, 240])
    await draw(source, 'a', [375, 180], [700, 220])
    const file = await save(source)
    const [arrow, right, left] = JSON.parse(file.buffer.subarray(4)).panels[0].layers
    assert.deepEqual(arrow.fromBinding, {nodeId: left.nodeId, mode: 'inside', x: 0.75, y: 0.25})
    assert.equal(arrow.toBinding.nodeId, right.nodeId)
    assert.equal(arrow.toBinding.mode, 'orbit')
    assert.ok(Math.abs(arrow.toBinding.x - 13 / 60) < 1e-8)
    assert.ok(Math.abs(arrow.toBinding.y - 47 / 60) < 1e-8)
    for (const key of ['fromId', 'toId', 'inside']) {
        assert.ok(!(key in arrow))
    }

    const page = await editor(t)
    await open(page, file)
    await page.locator('.layer-label').nth(2).waitFor()
    assert.deepEqual((await boardPanel(page)).layers[0], arrow)
    await page.reload()
    await page.locator('.layer-label').nth(2).waitFor()
    assert.deepEqual((await boardPanel(page)).layers[0], arrow)
})

test('Ctrl+S captures live text and image layers, Ctrl+O appends and one undo restores existing work', async t => {
    const source = await editor(t)
    await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await source.locator('.layer-label').waitFor()
    await source.keyboard.press('Control+d')
    await draw(source, 'p', [380, 200], [520, 320])
    await source.keyboard.press('t')
    await source.mouse.click(420, 250)
    await source.locator('#id-text').fill('Draft')
    const board = await save(source, true)
    assert.equal(await source.locator('#id-text').innerText(), 'Draft')
    const expected = await png(source)

    const page = await editor(t)
    await draw(page, 'o', [300, 160], [480, 240], 'Keep')
    const original = await png(page)
    await open(page, board, true)
    const panels = page.locator('.image-block')
    await panels.nth(1).waitFor()
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Draft', 'Pen stroke', 'tile.png', 'tile.png'])
    assert.deepEqual(await png(page, 1), expected)
    await page.keyboard.press('Control+z')
    assert.equal(await panels.count(), 1)
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Keep'])
    assert.deepEqual(await png(page), original)
    await page.keyboard.press('Control+Shift+z')
    await panels.nth(1).waitFor()
    assert.deepEqual(await png(page, 1), expected)
})

test('undo keeps the active canvas and its zoom when reopening a copy with the same name', async t => {
    const page = await editor(t)
    await draw(page, 'r', [320, 200], [500, 300])
    await open(page, await save(page))
    await page.locator('.image-block').nth(1).waitFor()
    assert.deepEqual(await page.locator('.image-name').allInnerTexts(), ['Whiteboard.png', 'Whiteboard.png'])
    await draw(page, 'o', [350, 200], [510, 300])
    await zoomAction(page, 'Zoom in')
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
    assert.equal(await zoomPercent(page), '125')
    await page.locator('.image-name').first().click()
    assert.equal(await zoomPercent(page), '100')
})

test('dropping a board restores its active canvas and both canvases survive a reload', async t => {
    const source = await editor(t)
    await draw(source, 'r', [320, 200], [500, 300], 'One')
    await command(source, 'New canvas')
    await draw(source, 'o', [350, 200], [510, 300], 'Two')
    const board = await save(source)
    const page = await editor(t)
    await drop(page.locator('#id-canvas'), board)
    await page.locator('.image-block').nth(1).waitFor()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Two'])
    await page.reload()
    await page.locator('.image-block').nth(1).waitFor()
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    await page.locator('.image-name').first().click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['One'])
})

test('malformed board files cannot replace a drawing or add an undo step', async t => {
    const page = await editor(t)
    await draw(page, 'r', [340, 220], [550, 350], 'Keep')
    const before = await save(page)
    await drop(page.locator('#id-canvas'), {...before, buffer: before.buffer.subarray(0, -1)})
    await page.getByText('Could not open this board.', {exact: false}).waitFor()
    assert.deepEqual(await save(page), before)
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('an unreadable image in a board rejects all panels before touching the current drawing', async t => {
    const source = await editor(t)
    const tile = await readFile('test/fixtures/tile.png')
    await draw(source, 'r', [300, 160], [460, 240], 'Imported')
    await command(source, 'New canvas')
    await source.locator('#layer-upload').setInputFiles({name: 'tile.png', mimeType: 'image/png', buffer: tile})
    await source.locator('.layer-label').waitFor()
    const board = await save(source)
    const offset = board.buffer.indexOf(tile)
    assert.ok(offset >= 0)
    board.buffer.fill(0, offset, offset + tile.length)

    const page = await editor(t)
    await draw(page, 'o', [340, 220], [550, 350], 'Keep')
    const before = await save(page)
    await open(page, board)
    await page.getByText('Could not open this board.', {exact: false}).waitFor()
    assert.deepEqual(await save(page), before)
    assert.equal(await page.locator('.image-block').count(), 1)
})

test('a cleared font and a decodable image with a generic MIME type can round-trip', async t => {
    const source = await editor(t)
    await draw(source, 'r', [320, 180], [480, 260], 'Review')
    await source.keyboard.press('Enter')
    await source.getByLabel('Font size', {exact: true}).fill('')
    await source.locator('#id-text').press('Escape')
    await command(source, 'New canvas')
    await source.locator('#layer-upload').setInputFiles({
        name: 'tile.bin',
        mimeType: 'application/octet-stream',
        buffer: await readFile('test/fixtures/tile.png'),
    })

    await source.locator('.layer-label').waitFor()
    const image = await png(source, 1)
    const page = await editor(t)
    await open(page, await save(source))
    await page.locator('.image-block').nth(1).waitFor()
    assert.deepEqual(await png(page, 1), image)
    await page.locator('.image-name').first().click()
    assert.equal(await page.locator('.layer-label').innerText(), 'Review')
    await page.locator('.layer-label').click()
    await page.keyboard.press('Enter')
    assert.equal(await page.getByLabel('Font size', {exact: true}).inputValue(), '20')
})

for (const [name, change] of [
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
]) {
    test('opening a board with ' + name + ' leaves the current drawing intact', async t => {
        const page = await editor(t)
        await draw(page, 'r', [300, 160], [460, 240], 'Start')
        await draw(page, 'o', [510, 160], [670, 240], 'End')
        await draw(page, 'a', [380, 200], [510, 200])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const before = await save(page)
        const data = JSON.parse(before.buffer.subarray(4))
        assert.equal(data.panels[0].layers[0].groupIds.length, 1)
        const [arrow, end, start] = data.panels[0].layers
        change({board: data, arrow, end, start})
        const header = Buffer.from(JSON.stringify(data))
        const buffer = Buffer.alloc(header.length + 4)
        buffer.writeUInt32BE(header.length)
        header.copy(buffer, 4)
        await open(page, {...before, buffer})
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await save(page), before)
    })
}

test('round edges persist on rectangles and diamonds through undo, board files and reload', async t => {
    const page = await editor(t)
    const button = name => page.getByRole('button', {name, exact: true})
    for (const [key, x] of [['r', 320], ['d', 520], ['o', 720]]) {
        await page.keyboard.press(key)
        await drag(page, [x, 170], [x + 140, 270])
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
    await other.locator('.layer-label').nth(2).waitFor()
    await other.reload()
    await other.locator('.layer-label').nth(2).waitFor()
    const {layers} = await boardPanel(other)
    assert.deepEqual(layers.map(layer => [layer.type, layer.rounded]), [['circle', undefined], ['diamond', true], ['rect', true]])
    assert.deepEqual((await png(other)).buffer, rounded.buffer)
})
