const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

async function exportPixel(page, format) {
    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('Canvas').click()
    await button(format).click()
    const preview = format === 'PNG' ? dialog.locator('canvas') : dialog.getByAltText('SVG preview')
    const pixel = await preview.evaluate(async image => {
        if (image instanceof HTMLImageElement) {
            await image.decode()
        }

        const ctx = new OffscreenCanvas(650, 200).getContext('2d')
        ctx.drawImage(image, 0, 0, 650, 200)
        return [...ctx.getImageData(520, 100, 1, 1).data]
    })

    await page.keyboard.press('Escape')
    return pixel
}

for (const {format, target, front} of cartesian({
    format: ['PNG', 'SVG'],
    target: ['r', 'o', 'd'],
    front: [true, false],
})) {
    test(`a bound arrow keeps its stack position in ${format} after reload [${target}, front=${front}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [260, 160], [500, 320])
        await page.keyboard.press(target)
        await page.getByRole('button', {name: 'Fill Rose', exact: true}).click()
        await drag(page, [630, 160], [850, 320])
        await page.keyboard.press('a')
        await drag(page, [840, 240], [505, 240])
        const [arrow, right, left] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.nodeId, right.nodeId)
        assert.equal(arrow.toBinding.nodeId, left.nodeId)
        await page.getByRole('button', {name: 'Send to back', exact: true}).click()
        if (front) {
            await page.getByRole('button', {name: 'Bring to front', exact: true}).click()
        }

        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        const expected = front ? [arrow, right, left] : [right, left, arrow]
        assert.deepEqual((await boardPanel(page)).layers, expected)
        const pixel = await exportPixel(page, format)
        assert.deepEqual(pixel, front ? [30, 30, 30, 255] : [255, 201, 201, 255])
    })
}
