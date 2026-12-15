const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {drag, editor, boardPanel, setZoom} = require('../test-support/editor.cjs')

for (const {zoom, count} of cartesian({
    zoom: [100, 200],
    count: [2, 3],
})) {
    test(`image shortcuts reuse the same picker and one undo removes each batch [${zoom}%, ${count} images]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 180], [460, 240])
        await setZoom(page, zoom)
        const rows = page.locator('.canvas-objects button')
        const buffer = await readFile('test/fixtures/tile.png')
        const names = ['first.png', 'second.png', 'third.png'].slice(0, count)
        const expected = names.toReversed()
        const files = names.map(name => ({name, mimeType: 'image/png', buffer}))
        const input = page.locator('input[type=file][accept="image/*"]')
        assert.equal(await input.count(), 1)
        const original = await input.elementHandle()
        for (const key of ['i', '9']) {
            const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#id-canvas').press(key)])
            assert.ok(await original.evaluate((node, chosen) => node === chosen, picker.element()))
            assert.ok(picker.isMultiple())
            await picker.setFiles(files)
            await rows.nth(count).waitFor()
            assert.deepEqual(await rows.allInnerTexts(), [...expected, 'Rectangle'])
            assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), expected)
            const {layers} = await boardPanel(page)
            const [left, right, bottom] = layers.slice(0, count).reverse()
            const gap = 50 * 100 / zoom
            assert.equal(right.x - left.x - left.w, gap)
            assert.equal(right.y, left.y)
            if (count === 3) {
                assert.equal(bottom.y - left.y - left.h, gap)
            }

            await page.keyboard.press('Control+z')
            await rows.nth(1).waitFor({state: 'detached'})
            assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
            assert.equal(await input.evaluate(node => node.files.length), 0)
        }
    })
}

for (const {zoom, brokenIndex} of cartesian({
    zoom: [200, 100],
    brokenIndex: [0, 2],
})) {
    test(`drop at ${zoom}% skips broken image ${brokenIndex} and centers uneven rows at the pointer with scaled gaps`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.locator('#id-canvas').evaluate(async (canvas, index) => {
            const dataTransfer = new DataTransfer()
            const files = []
            for (const [w, h] of [[40, 60], [80, 20], [50, 40]]) {
                const tile = new OffscreenCanvas(w, h)
                tile.getContext('2d').fillRect(0, 0, w, h)
                const blob = await tile.convertToBlob()
                files.push(new File([blob], w + '.png', {type: 'image/png'}))
            }

            files.splice(index, 0, new File(['bad'], 'broken.png', {type: 'image/png'}))
            for (const file of files) {
                dataTransfer.items.add(file)
            }

            const bounds = canvas.getBoundingClientRect()
            canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: bounds.x + 640, clientY: bounds.y + 364}))
        }, brokenIndex)

        await page.getByText('Could not open broken.png.').waitFor()
        await page.locator('.canvas-objects [aria-pressed=true]').nth(2).waitFor()
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(layer => layer.source.name), ['50.png', '80.png', '40.png'])
        const [bottom, right, left] = layers
        const gap = 50 * 100 / zoom
        assert.equal(right.y, left.y)
        assert.equal(right.x - left.x - left.w, gap)
        assert.equal(bottom.y - left.y - left.h, gap)
        assert.equal(bottom.x + bottom.w / 2, 640)
        assert.equal((left.x + right.x + right.w) / 2, 640)
        assert.equal((left.y + bottom.y + bottom.h) / 2, 364)
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, layers)
    })
}

for (const {size, mixed} of cartesian({
    size: [[0, 6000], [6000, 0.1]],
    mixed: [true, false],
})) {
    test(`SVG with no drawable area skips layout and history [${size.join('×')}, mixed=${mixed}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 180], [460, 240])
        const [w, h] = size
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/></svg>`
        const files = [{name: 'empty.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg)}]
        if (mixed) {
            files.push({name: 'tile.png', mimeType: 'image/png', buffer: await readFile('test/fixtures/tile.png')})
        }

        await page.locator('#layer-upload').setInputFiles(files)
        await page.getByText('Could not open empty.svg.').waitFor()
        const layers = page.locator('.canvas-objects button')
        if (mixed) {
            await layers.nth(1).waitFor()
            assert.deepEqual(await layers.allInnerTexts(), ['tile.png', 'Rectangle'])
            await page.keyboard.press('Control+z')
            await layers.nth(1).waitFor({state: 'detached'})
        }

        assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
        await page.keyboard.press('Control+z')
        await layers.first().waitFor({state: 'detached'})
    })
}

for (const {entry, shape} of cartesian({
    entry: ['paste', 'drop'],
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
})) {
    test(`image decode completing on Delete preserves the deletion as a separate edit [${entry}, ${shape.name}]`, async t => {
        const page = await editor(t, () => {
            const decode = HTMLImageElement.prototype.decode
            HTMLImageElement.prototype.decode = async function () {
                await decode.call(this)
                await new Promise(resolve => {
                    window.finishDecode = resolve
                })
            }
        })

        await page.keyboard.press(shape.key)
        await drag(page, [300, 180], [460, 240])
        await page.locator('#id-canvas').evaluate(async (canvas, entry) => {
            const data = new DataTransfer()
            const tile = new OffscreenCanvas(40, 30)
            tile.getContext('2d').fillRect(0, 0, 40, 30)
            data.items.add(new File([await tile.convertToBlob()], 'late.png', {type: 'image/png'}))
            if (entry === 'drop') {
                canvas.dispatchEvent(new DragEvent('drop', {dataTransfer: data, clientX: 520, clientY: 380}))
            } else {
                canvas.dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}))
            }
        }, entry)

        await page.waitForFunction(() => !!window.finishDecode)
        await page.keyboard.press('Control+a')
        await page.evaluate(() => window.addEventListener('keydown', () => window.finishDecode(), {once: true}))
        await page.keyboard.press('Delete')
        await page.getByText('Image imported', {exact: true}).waitFor()
        const rows = page.locator('.canvas-objects button')
        assert.deepEqual(await rows.allInnerTexts(), ['late.png'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), [])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), [shape.name])
    })
}

for (const {index, x} of cartesian({index: [0, 1], x: [8, 600]})) {
    test(`a failed decode cannot shift the surviving image on drop [broken=${index}, x=${x}]`, async t => {
        const page = await editor(t)
        await page.locator('#id-canvas').evaluate(async (canvas, {x, index}) => {
            const dataTransfer = new DataTransfer()
            const source = new OffscreenCanvas(100, 80)
            source.getContext('2d').fillRect(0, 0, 100, 80)
            const tile = await source.convertToBlob()
            const files = [new File([tile], 'tile.png', {type: 'image/png'})]
            files.splice(index, 0, new File(['broken'], 'broken.png', {type: 'image/png'}))
            for (const file of files) {
                dataTransfer.items.add(file)
            }

            const bounds = canvas.getBoundingClientRect()
            canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: bounds.x + x, clientY: bounds.y + 200}))
        }, {x, index})

        await page.getByText('Could not open broken.png.').waitFor()
        await page.locator('.canvas-objects button').waitFor()
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        assert.deepEqual([layers[0].x, layers[0].y], [x, 200])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}
