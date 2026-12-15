const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

async function fixture(t) {
    const page = await editor(t)
    await page.locator('#id-canvas').evaluate(async canvas => {
        const tile = new OffscreenCanvas(100, 80)
        const context = tile.getContext('2d')
        for (const [i, color] of ['red', 'lime', 'blue', 'yellow'].entries()) {
            context.fillStyle = color
            context.fillRect(i % 2 * 50, Math.floor(i / 2) * 40, 50, 40)
        }

        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'colors.png', {type: 'image/png'}))
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 440, clientY: 220}))
    })

    await page.locator('.canvas-objects button').waitFor()
    await page.keyboard.press('r')
    await drag(page, [410, 190], [570, 330])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    return page
}

async function mirror(page, to, cancel = false) {
    await page.keyboard.down('Alt')
    await page.mouse.move(570, 330)
    await page.mouse.down()
    await page.mouse.move(...to, {steps: 7})
    if (cancel) {
        await page.keyboard.press('Escape')
    }

    await page.mouse.up()
    await page.keyboard.up('Alt')
}

async function download(page, action) {
    const [file] = await Promise.all([page.waitForEvent('download'), action()])
    return readFile(await file.path())
}

async function colors(page, png) {
    return page.locator('#id-canvas').evaluate(async (canvas, data) => {
        await new Promise(requestAnimationFrame)
        let context = canvas.getContext('2d')
        if (data) {
            const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)]))
            context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
            context.drawImage(bitmap, 0, 0)
        }

        const [x, y] = data ? [75, 70] : [465, 240]
        return [[x, y], [x + 50, y], [x, y + 40], [x + 50, y + 40]].map(([x, y]) => {
            const pixel = context.getImageData(x, y, 1, 1).data.join(',')
            return {
                '255,0,0,255': 'red',
                '0,255,0,255': 'green',
                '0,0,255,255': 'blue',
                '255,255,0,255': 'yellow',
            }[pixel] ?? pixel
        })
    }, png && [...png])
}

test('group flips mirror image pixels on each axis, cancel cleanly and survive undo and reload', async t => {
    const page = await fixture(t)
    const horizontal = ['green', 'red', 'yellow', 'blue']
    const both = ['yellow', 'blue', 'green', 'red']
    assert.deepEqual(await colors(page), ['red', 'green', 'blue', 'yellow'])
    await mirror(page, [410, 330])
    assert.deepEqual(await colors(page), horizontal)
    await mirror(page, [570, 190], true)
    assert.deepEqual(await colors(page), horizontal)
    await mirror(page, [570, 190])
    assert.deepEqual(await colors(page), both)
    await page.keyboard.press('Control+z')
    assert.deepEqual(await colors(page), horizontal)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await colors(page), both)
    await page.reload()
    await page.locator('.canvas-objects button').last().waitFor()
    assert.deepEqual(await colors(page), both)
})

for (const {axis, invalid} of cartesian({
    axis: [
        {flag: 'flipX', corner: [410, 330], expected: ['green', 'red', 'yellow', 'blue']},
        {flag: 'flipY', corner: [570, 190], expected: ['blue', 'yellow', 'red', 'green']},
    ],
    invalid: ['null', '"on"'],
})) {
    test(`PNG and board files preserve mirrored pixels and import rejects ${axis.flag}=${invalid}`, async t => {
        const source = await fixture(t)
        await mirror(source, axis.corner)
        const png = async page => {
            const file = await saveCanvasPng(page)
            return readFile(await file.path())
        }

        const exported = await png(source)
        assert.deepEqual(await colors(source, exported), axis.expected)
        const board = await download(source, () => source.keyboard.press('Control+s'))
        const page = await editor(t)
        const open = buffer => page.locator('#board-upload').setInputFiles({
            name: 'mirror.board',
            mimeType: 'application/octet-stream',
            buffer,
        })

        await open(board)
        await page.locator('.canvas-objects button').last().waitFor()
        assert.deepEqual(await png(page), exported)

        const header = board.subarray(4, 4 + board.readUInt32BE(0))
        const flag = header.indexOf(`"${axis.flag}":true`)
        assert.ok(flag >= 0)
        header.write(`"${axis.flag}":${invalid}`, flag)
        await open(board)
        await page.getByText('Could not open this board.', {exact: false}).waitFor()
        assert.deepEqual(await png(page), exported)
    })
}
