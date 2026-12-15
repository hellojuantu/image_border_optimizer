const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, openEmptyBoard, command, drag} = require('../test-support/editor.cjs')

async function clipboard(page, type, text) {
    return page.evaluate(({type, text}) => {
        if (type !== 'paste' || text) {
            window.transfer = new DataTransfer()
        }

        if (text) {
            window.transfer.setData('text/plain', text)
        }

        const event = new ClipboardEvent(type, {bubbles: true, cancelable: true, clipboardData: window.transfer})
        document.activeElement.dispatchEvent(event)
        return event.defaultPrevented
    }, {type, text})
}

test('cut and paste a group after clearing the board without flattening labels or mixing history', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [300, 180], [460, 240])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('Node')
    await page.keyboard.press('Escape')
    await page.keyboard.press('o')
    await drag(page, [660, 180], [820, 240])
    await page.keyboard.press('a')
    await drag(page, [380, 210], [740, 210])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const rows = page.locator('.canvas-objects button')
    assert.ok(await clipboard(page, 'cut'))
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    await rows.nth(2).waitFor()
    await command(page, 'Clear')
    assert.ok(await clipboard(page, 'paste'))
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
    await rows.last().press('Space')
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
})

test('plain text paste creates an editable layer while inputs retain native clipboard handling', async t => {
    const page = await editor(t)
    assert.ok(await clipboard(page, 'paste', 'Roadmap'))
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Roadmap'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').innerText(), 'Roadmap')
    await page.keyboard.press('Escape')
    await page.getByLabel('Font size', {exact: true}).focus()
    assert.equal(await clipboard(page, 'paste', '24px Arial'), false)
    assert.equal(await clipboard(page, 'cut'), false)
    assert.equal(await page.locator('.canvas-objects button').count(), 1)
})

test('Insert image and an image paste add editable layers to the current canvas', async t => {
    const page = await editor(t)
    const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', {name: 'Insert image'}).click(),
    ])

    assert.ok(picker.isMultiple())
    await picker.setFiles('test/fixtures/tile.png')
    const rows = page.locator('.canvas-objects button')
    await rows.first().waitFor()
    const {x, y, w, h} = (await boardPanel(page)).layers[0]
    await drag(page, [x + w / 2, y + h / 2], [x + w / 2 + 60, y + h / 2])
    await page.locator('#id-canvas').focus()
    await page.evaluate(async () => {
        const canvas = document.createElement('canvas')
        const image = await new Promise(resolve => canvas.toBlob(resolve))
        const data = new DataTransfer()
        data.setData('text/plain', 'Text alternative')
        data.items.add(new File([image], 'pasted.png', {type: 'image/png'}))
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, clipboardData: data}))
    })

    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['pasted.png', 'tile.png'])
    await page.keyboard.press('Control+z')
    await rows.nth(1).waitFor({state: 'detached'})
    assert.equal((await boardPanel(page)).layers[0].x, x + 60)
})

async function startImageDecode(page) {
    await page.evaluate(() => {
        const decode = HTMLImageElement.prototype.decode
        HTMLImageElement.prototype.decode = async function () {
            await decode.call(this)
            await new Promise(resolve => window.finishDecode = resolve)
        }
    })

    const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', {name: 'Insert image'}).click(),
    ])

    await picker.setFiles('test/fixtures/tile.png')
    await page.waitForFunction(() => !!window.finishDecode)
}

test('undo while an image decodes keeps the import on the same canvas as a new undo step', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [300, 180], [460, 240])
    await startImageDecode(page)
    const rows = page.locator('.canvas-objects button')
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
    await page.evaluate(() => window.finishDecode())
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.equal(await page.getByText('Canvas changed. Try importing again.').count(), 0)
    assert.deepEqual(await rows.allInnerTexts(), ['tile.png'])
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
})

test('opening a board while an image decodes cancels the import', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 140], [520, 230])
    await startImageDecode(page)
    await openEmptyBoard(t, page)
    await page.evaluate(() => window.finishDecode())
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    const layers = page.locator('.canvas-objects button')
    assert.equal(await layers.count(), 0)
    await page.getByText('Canvas changed. Try importing again.').waitFor()
})

test('context paste uses the plain text of copied layers from another tab', async t => {
    const source = await editor(t)
    assert.ok(await clipboard(source, 'paste', 'Roadmap'))
    assert.ok(await clipboard(source, 'copy'))
    const data = await source.evaluate(() => Object.fromEntries(
        window.transfer.types.map(type => [type, window.transfer.getData(type)])
    ))

    const page = await editor(t)
    await page.evaluate(data => {
        navigator.clipboard.read = async () => [{
            types: Object.keys(data),
            getType: async type => new Blob([data[type]], {type}),
        }]
    }, data)

    await page.locator('#id-canvas').click({position: {x: 350, y: 180}, button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
    const layer = page.locator('.canvas-objects button')
    await layer.or(page.getByText('Nothing to paste.')).waitFor()
    assert.deepEqual(await layer.allInnerTexts(), ['Roadmap'])
})

for (const {image, layers} of cartesian({
    image: ['unavailable', 'absent'],
    layers: ['absent', 'unavailable'],
})) {
    test(`only canvas Paste falls back to text with image ${image} and layers ${layers}`, async t => {
        const page = await editor(t)
        const types = []
        if (image === 'unavailable') {
            types.push('image/png')
        }

        if (layers === 'unavailable') {
            types.push('application/x-inktack')
        }

        await page.evaluate(types => {
            window.readTypes = []
            navigator.clipboard.read = async () => [{
                types: [...types, 'text/plain'],
                async getType(type) {
                    window.readTypes.push(type)
                    if (type !== 'text/plain') {
                        throw new DOMException('Unavailable', 'NotFoundError')
                    }

                    return new Blob(['Roadmap'], {type})
                },
            }]
        }, types)

        const rows = page.locator('.canvas-objects button')
        await command(page, 'Paste image')
        await page.getByText('The clipboard contains no images.').waitFor()
        assert.equal(await rows.count(), 0)
        assert.deepEqual(await page.evaluate(() => window.readTypes.splice(0)), types.filter(type => type === 'image/png'))

        await page.locator('#id-canvas').click({position: {x: 350, y: 180}, button: 'right'})
        await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
        await rows.first().waitFor()
        assert.deepEqual(await page.evaluate(() => window.readTypes), [...types, 'text/plain'])
        assert.deepEqual(await rows.allInnerTexts(), ['Roadmap'])
        await page.keyboard.press('Enter')
        assert.equal(await page.locator('#id-text').innerText(), 'Roadmap')
    })
}
