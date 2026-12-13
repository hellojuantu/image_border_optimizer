const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag} = require('../test-support/editor.cjs')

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
    await page.locator('.layer-label').waitFor()
    const {data, assets} = await save(page)
    return async (target, changes) => {
        const board = structuredClone(data)
        Object.assign(board.panels[0].layers[0], changes)
        const header = Buffer.from(JSON.stringify(board))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await target.locator('#board-upload').setInputFiles({
            name: 'image.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header, assets]),
        })
    }
}

test('crop precedes mirroring and rounded borders have the same opacity as the pixels inside', async t => {
    const open = await fixture(t)
    const page = await editor(t)
    const crop = {x: 0, y: 0, w: 0.5, h: 1}
    await open(page, {
        crop, w: 100, flipX: true, opacity: 50, color: '#000000', border: 6, rounded: true, link: 'HTTPS://EXAMPLE.ORG',
    })

    await page.locator('.layer-label').waitFor()
    await page.reload()
    await page.locator('.layer-label').waitFor()
    const [image] = (await save(page)).data.panels[0].layers
    assert.deepEqual(image.crop, crop)
    assert.equal(image.link, 'https://example.org/')
    const png = await download(page, () => page.getByTitle('Export PNG').click())
    const colors = await page.evaluate(async bytes => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        context.drawImage(bitmap, 0, 0)
        return [[21, 21], [23, 70], [45, 70], [95, 70]].map(([x, y]) =>
            [...context.getImageData(x, y, 1, 1).data].slice(0, 3))
    }, [...png])

    const expected = [[255, 255, 255], [128, 128, 128], [128, 128, 255], [255, 128, 128]]
    colors.forEach((pixel, i) => {
        assert.ok(pixel.every((value, j) => Math.abs(value - expected[i][j]) <= 1), pixel.join(','))
    })
})

test('older image records default to full opacity', async t => {
    const open = await fixture(t)
    const page = await editor(t)
    await open(page, {opacity: undefined})
    await page.locator('.layer-label').click()
    assert.equal(await page.getByLabel('Opacity').inputValue(), '100')
})

test('invalid image fields reject the entire board', async t => {
    const open = await fixture(t)
    for (const changes of [
        {link: 'javascript:alert(1)'},
        {rounded: 'true'},
        {opacity: -1},
        {crop: {x: 0.6, y: 0, w: 0.5, h: 1}},
        {crop: {x: 0, y: 0, w: 1, h: 0}},
    ]) {
        const page = await editor(t)
        await open(page, changes)
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.equal(await page.locator('.layer-label').count(), 0)
    }
})

test('pasting a transparent image style keeps non-image strokes visible', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 150], [470, 230])
    for (let i = 0; i < 2; i++) {
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.layer-label').nth(i + 1).waitFor()
    }

    await page.getByRole('button', {name: 'Round', exact: true}).click()
    await page.getByLabel('Opacity').fill('0')
    await page.locator('#id-canvas').focus()
    await page.keyboard.press('Control+Alt+c')
    const [, image, rect] = (await save(page)).data.panels[0].layers
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+Alt+v')
    const [, pasted, unchanged] = (await save(page)).data.panels[0].layers
    assert.deepEqual(pasted, {...image, rounded: true, opacity: 0})
    assert.deepEqual(unchanged, rect)
})
