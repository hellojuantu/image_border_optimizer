const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

async function dropTile(page, includeGeneric = false) {
    await page.locator('#id-canvas').evaluate(async (canvas, includeGeneric) => {
        const tile = new OffscreenCanvas(120, 80)
        tile.getContext('2d').fillRect(0, 0, 120, 80)
        const png = await tile.convertToBlob()
        const dataTransfer = new DataTransfer()
        if (includeGeneric) {
            dataTransfer.items.add(new File([png], 'ignored.png', {type: 'application/octet-stream'}))
        }

        dataTransfer.items.add(new File([png], 'tile.bin', {type: 'image/png'}))
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 440, clientY: 220}))
    }, includeGeneric)

    await page.getByRole('button', {name: 'tile.png', exact: true}).waitFor()
}

test('a mixed drop skips decodable PNG bytes with a generic MIME type', async t => {
    const page = await editor(t)
    await dropTile(page, true)
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(layer => layer.source.name), ['tile.png'])
    const [{x, y, w, h}] = layers
    assert.deepEqual([x, y, w, h], [440, 220, 120, 80])
})

for (const action of ['Cancel crop', 'Apply crop']) {
    test(`a delayed paste leaves the pending crop on its original image through ${action}`, async t => {
        const page = await editor(t, () => {
            navigator.clipboard.read = () => new Promise(resolve => {
                window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Late paste'])}])
            })
        })

        await dropTile(page)
        const [original] = (await boardPanel(page)).layers
        await page.mouse.click(350, 430, {button: 'right'})
        await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
        await page.mouse.dblclick(500, 260)
        await drag(page, [440, 260], [500, 260])
        const button = page.getByRole('button', {name: action, exact: true})
        await button.waitFor()
        await page.evaluate(() => window.finishPaste())
        await page.getByRole('button', {name: 'Late paste', exact: true}).waitFor()
        await button.click()

        const [paste, ...images] = (await boardPanel(page)).layers
        assert.equal(paste.type, 'text')
        assert.equal(paste.text, 'Late paste')
        const cropped = {...original, x: 500, w: 60, crop: {x: .5, y: 0, w: .5, h: 1}}
        assert.deepEqual(images, [action === 'Cancel crop' ? original : cropped])
    })
}
