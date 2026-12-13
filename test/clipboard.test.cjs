const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, editor, command, drag} = require('../test-support/editor.cjs')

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

test('cut and paste a group across boards without flattening labels or mixing history', async t => {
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
    const rows = page.locator('.layer-label')
    assert.ok(await clipboard(page, 'cut'))
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    await rows.nth(2).waitFor()
    await command(page, 'New canvas')
    assert.ok(await clipboard(page, 'paste'))
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
    await rows.last().click()
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 3)
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
    await page.locator('.image-name').first().click()
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
})

test('plain text paste creates an editable layer while inputs retain native clipboard handling', async t => {
    const page = await editor(t)
    assert.ok(await clipboard(page, 'paste', 'Roadmap'))
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Roadmap'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').innerText(), 'Roadmap')
    await page.keyboard.press('Escape')
    await page.getByLabel('Font size', {exact: true}).focus()
    assert.equal(await clipboard(page, 'paste', '24px Arial'), false)
    assert.equal(await clipboard(page, 'cut'), false)
    assert.equal(await page.locator('.layer-label').count(), 1)
})

test('Insert image and an image paste add editable layers to the current canvas', async t => {
    const page = await editor(t)
    const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', {name: 'Insert image'}).click(),
    ])

    assert.ok(picker.isMultiple())
    await picker.setFiles('test/fixtures/tile.png')
    const rows = page.locator('.layer-label')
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
    assert.equal(await page.locator('.image-block').count(), 1)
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
    const rows = page.locator('.layer-label')
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
    await page.evaluate(() => window.finishDecode())
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.equal(await page.getByText('Canvas changed. Try importing again.').count(), 0)
    assert.deepEqual(await rows.allInnerTexts(), ['tile.png'])
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
})

test('switching canvases while an image decodes cancels the import', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    await startImageDecode(page)
    const canvases = page.locator('.image-name')
    await canvases.first().press('Space')
    assert.equal(await canvases.first().getAttribute('aria-current'), 'true')
    await page.evaluate(() => window.finishDecode())
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    const layers = page.locator('.layer-label')
    assert.equal(await layers.count(), 0)
    await page.getByText('Canvas changed. Try importing again.').waitFor()
    await canvases.last().click()
    assert.equal(await layers.count(), 0)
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
    const layer = page.locator('.layer-label')
    await layer.or(page.getByText('Nothing to paste.')).waitFor()
    assert.deepEqual(await layer.allInnerTexts(), ['Roadmap'])
})

test('only canvas Paste falls back to text when the advertised image is unavailable', async t => {
    const page = await editor(t, () => {
        navigator.clipboard.read = async () => [{
            types: ['image/png', 'text/plain'],
            async getType(type) {
                if (type === 'image/png') {
                    throw new DOMException('Unavailable', 'NotFoundError')
                }

                return new Blob(['Roadmap'], {type})
            },
        }]
    })

    const rows = page.locator('.layer-label')
    await command(page, 'Paste image')
    await page.getByText('The clipboard contains no images.').waitFor()
    assert.equal(await rows.count(), 0)

    await page.locator('#id-canvas').click({position: {x: 350, y: 180}, button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
    await rows.first().waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Roadmap'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').innerText(), 'Roadmap')
})

test('returning to the original canvas during image decoding still cancels the import', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    await startImageDecode(page)
    const canvases = page.locator('.image-name')
    await canvases.first().press('Space')
    await canvases.last().press('Space')
    assert.equal(await canvases.last().getAttribute('aria-current'), 'true')
    await page.evaluate(() => window.finishDecode())
    await page.getByText('Canvas changed. Try importing again.').waitFor()
    assert.equal(await page.locator('.layer-label').count(), 0)
})
