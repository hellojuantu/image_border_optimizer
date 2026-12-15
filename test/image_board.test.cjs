const {test} = require('node:test')
const assert = require('node:assert/strict')
const {mkdtemp, readFile, rm, unlink, writeFile} = require('node:fs/promises')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

async function download(page, action) {
    const [file] = await Promise.all([page.waitForEvent('download'), action()])
    return readFile(await file.path())
}

async function save(page) {
    const bytes = await download(page, () => page.keyboard.press('Control+s'))
    const start = 4 + bytes.readUInt32BE(0)
    return {data: JSON.parse(bytes.subarray(4, start)), assets: bytes.subarray(start)}
}

async function fixture(t) {
    const page = await editor(t)
    const buffer = Buffer.from(await page.evaluate(async () => {
        const context = new OffscreenCanvas(200, 100).getContext('2d')
        for (const [index, color] of ['red', 'blue', 'lime', 'lime'].entries()) {
            context.fillStyle = color
            context.fillRect(index * 50, 0, 50, 100)
        }

        return [...new Uint8Array(await (await context.canvas.convertToBlob()).arrayBuffer())]
    }))

    await page.locator('#layer-upload').setInputFiles({name: 'bands.png', mimeType: 'image/png', buffer})
    await page.locator('.canvas-objects button').waitFor()
    const {data, assets} = await save(page)
    return async (target, changes, index = 0) => {
        const board = structuredClone(data)
        board.layers[index] = {...board.layers[0], ...changes}
        const header = Buffer.from(JSON.stringify(board))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await target.locator('#board-upload').setInputFiles({
            name: 'image.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header, assets]),
        })
    }
}

for (const {flipX, opacity} of cartesian({
    flipX: [true, false],
    opacity: [50, 100],
})) {
    test(`crop precedes mirroring and rounded borders match the pixels inside with flipX=${flipX} opacity=${opacity}`, async t => {
        const open = await fixture(t)
        const page = await editor(t)
        const crop = {x: 0, y: 0, w: 0.5, h: 1}
        await open(page, {
            crop,
            w: 100,
            flipX,
            opacity,
            color: '#000000',
            border: 6,
            rounded: true,
            link: 'HTTPS://EXAMPLE.ORG',
        })

        await page.locator('.canvas-objects button').waitFor()
        await page.reload()
        await page.locator('.canvas-objects button').waitFor()
        const [image] = (await save(page)).data.layers
        assert.deepEqual(image.crop, crop)
        assert.equal(image.link, 'https://example.org/')
        const file = await saveCanvasPng(page)
        const png = await readFile(await file.path())
        const colors = await page.evaluate(async bytes => {
            const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
            const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
            context.drawImage(bitmap, 0, 0)
            return [[21, 21], [23, 70], [45, 70], [95, 70]].map(([x, y]) =>
                [...context.getImageData(x, y, 1, 1).data].slice(0, 3))
        }, [...png])

        const shade = Math.round(255 * (100 - opacity) / 100)
        const blue = [shade, shade, 255]
        const red = [255, shade, shade]
        const bands = flipX ? [blue, red] : [red, blue]
        const expected = [[255, 255, 255], [shade, shade, shade], ...bands]
        colors.forEach((pixel, i) => {
            assert.ok(pixel.every((value, j) => Math.abs(value - expected[i][j]) <= 1), pixel.join(','))
        })
    })
}

for (const {invalid, index} of cartesian({
    invalid: [
        {name: 'unsafe link', changes: {link: 'javascript:alert(1)'}},
        {name: 'string rounded', changes: {rounded: 'true'}},
        {name: 'missing opacity', changes: {opacity: undefined}},
        {name: 'negative opacity', changes: {opacity: -1}},
        {name: 'missing file', changes: {source: {name: 'missing.png'}}},
        {name: 'crop overflow', changes: {crop: {x: 0.6, y: 0, w: 0.5, h: 1}}},
        {name: 'zero crop height', changes: {crop: {x: 0, y: 0, w: 1, h: 0}}},
    ],
    index: [0, 1],
})) {
    test(`invalid image fields reject the entire board [${invalid.name}, layer ${index}]`, async t => {
        const open = await fixture(t)
        const page = await editor(t)
        await open(page, invalid.changes, index)
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {shape, opacity} of cartesian({
    shape: [{key: 'r', type: 'rect'}, {key: 'd', type: 'diamond'}],
    opacity: [100, 1],
})) {
    test(`pasting a transparent image style keeps non-image strokes visible [${shape.type}, ${opacity}%]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [330, 150], [470, 230])
        if (opacity !== 100) {
            await page.getByLabel('Opacity').fill(String(opacity))
            await page.locator('#id-canvas').focus()
        }

        for (let i = 0; i < 2; i++) {
            await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
            await page.locator('.canvas-objects button').nth(i + 1).waitFor()
        }

        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await page.getByLabel('Opacity').fill('0')
        await page.locator('#id-canvas').focus()
        await page.keyboard.press('Control+Alt+c')
        const [, image, target] = (await save(page)).data.layers
        assert.equal(target.type, shape.type)
        assert.equal(target.opacity, opacity)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+Alt+v')
        const [, pasted, roundedTarget] = (await save(page)).data.layers
        assert.deepEqual(pasted, {...image, rounded: true, opacity: 0})
        assert.deepEqual(roundedTarget, {...target, rounded: true})
    })
}

for (const {input, copies} of cartesian({
    input: ['image', 'board'],
    copies: [1, 2],
})) {
    test(`removing the local ${input} file preserves images through undo, save and reload [copies=${copies}]`, async t => {
        const dir = await mkdtemp(join(tmpdir(), 'inktack-images-'))
        t.after(() => rm(dir, {recursive: true, force: true}))
        const tile = await readFile('test/fixtures/tile.png')
        const image = join(dir, 'tile.png')
        await writeFile(image, tile)
        let page = await editor(t)
        const layers = () => page.locator('.canvas-objects button')
        await page.locator('#layer-upload').setInputFiles(image)
        await layers().first().waitFor()
        if (copies === 2) {
            await page.keyboard.press('Control+d')
            await layers().nth(1).waitFor()
        }

        if (input === 'board') {
            const file = join(dir, 'tiles.board')
            await writeFile(file, await download(page, () => page.keyboard.press('Control+s')))
            page = await editor(t)
            await page.locator('#board-upload').setInputFiles(file)
            await layers().nth(copies - 1).waitFor()
            await unlink(file)
        } else {
            await unlink(image)
        }

        await page.keyboard.press('Control+a')
        await page.keyboard.press('Delete')
        await layers().first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        await layers().nth(copies - 1).waitFor()
        const restored = await save(page)
        assert.deepEqual(restored.assets, tile)
        assert.deepEqual(restored.data.layers.map(layer => layer.source.file.id), Array(copies).fill(0))
        await page.reload()
        await layers().nth(copies - 1).waitFor()
        assert.deepEqual(await save(page), restored)
    })
}

for (const {input, secondName} of cartesian({
    input: ['image', 'board'],
    secondName: ['tile.png', 'copy.png'],
})) {
    test(`restoring a draft detaches shared images from the local ${input} file [${secondName}]`, async t => {
        const dir = await mkdtemp(join(tmpdir(), 'inktack-draft-'))
        t.after(() => rm(dir, {recursive: true, force: true}))
        const page = await editor(t)
        const tile = await readFile('test/fixtures/tile.png')
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        const rows = page.locator('.canvas-objects button')
        await rows.first().waitFor()
        const board = await download(page, () => page.keyboard.press('Control+s'))
        const start = 4 + board.readUInt32BE(0)
        const path = join(dir, input === 'image' ? 'tile.png' : 'tiles.board')
        await writeFile(path, input === 'image' ? tile : board)

        await page.route('https://editor.test/', route => route.fulfill({contentType: 'text/html', body: '<input type="file">'}), {times: 1})
        await page.reload()
        await page.locator('input').setInputFiles(path)
        await page.evaluate(({input, start, secondName}) => new Promise((resolve, reject) => {
            const file = document.querySelector('input').files[0]
            const asset = input === 'image' ? file : file.slice(start, file.size, 'image/png')
            const request = indexedDB.open('inktack')
            request.onerror = () => reject(request.error)
            request.onsuccess = () => {
                const transaction = request.result.transaction('workspace', 'readwrite')
                transaction.oncomplete = () => resolve()
                transaction.onabort = () => reject(transaction.error)
                const store = transaction.objectStore('workspace')
                const draft = store.get('current')
                draft.onsuccess = () => {
                    const {layers} = draft.result
                    const [layer] = layers
                    layer.source.file = asset
                    layers.push({...layer, x: layer.x + 30, source: {name: secondName, file: asset}})
                    store.put(draft.result, 'current')
                }

                request.result.close()
            }
        }), {input, start, secondName})

        await page.reload()
        await rows.nth(1).waitFor()
        await unlink(path)
        await page.keyboard.press('r')
        await drag(page, [330, 150], [470, 230])
        const restored = await save(page)
        assert.deepEqual(restored.assets, tile)
        assert.deepEqual(restored.data.layers.slice(1).map(layer => layer.source.name), ['tile.png', secondName])
        await page.reload()
        await rows.nth(2).waitFor()
        assert.deepEqual(await save(page), restored)
    })
}

for (const {type, parameters} of cartesian({
    type: ['image/svg+xml', 'image/png'],
    parameters: [';charset=utf-8', '; charset=utf-8'],
})) {
    test(`image MIME parameters are removed when saving ${type}${parameters}`, async t => {
        const page = await editor(t)
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"><rect width="90" height="60"/></svg>'
        const buffer = type === 'image/png' ? await readFile('test/fixtures/tile.png') : Buffer.from(svg)
        await page.locator('#layer-upload').setInputFiles({name: 'tile', mimeType: type + parameters, buffer})
        await page.locator('.canvas-objects button').waitFor()
        const board = await download(page, () => page.keyboard.press('Control+s'))
        const header = JSON.parse(board.subarray(4, 4 + board.readUInt32BE(0)))
        assert.equal(header.layers[0].source.file.type, type)
        const target = await editor(t)
        await target.locator('#board-upload').setInputFiles({name: 'tile.board', mimeType: 'application/octet-stream', buffer: board})
        await target.locator('.canvas-objects button').waitFor()
        const {data, assets} = await save(target)
        assert.equal(data.layers[0].source.file.type, type)
        assert.deepEqual(assets, buffer)
    })
}
