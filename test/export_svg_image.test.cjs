const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag, command} = require('../test-support/editor.cjs')

async function imageBoard(t, opacity, sizePx = 160) {
    const page = await editor(t)
    const asset = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}">
        <rect width="${sizePx}" height="${sizePx}" fill="yellow"/>
        <rect x="40" y="40" width="40" height="40" fill="red"/>
        <rect x="80" y="40" width="40" height="40" fill="lime"/>
        <rect x="40" y="80" width="40" height="40" fill="blue"/>
        <rect x="80" y="80" width="40" height="40" fill="white"/>
    </svg>`)

    const layer = {
        type: 'image', groupIds: [], x: -60, y: 90, w: 120, h: 80, border: 6, color: '#000000',
        rounded: true, opacity, flipX: true, flipY: true, crop: {x: 0.25, y: 0.25, w: 0.5, h: 0.5},
        source: {name: 'tile.svg', file: {type: 'image/svg+xml', size: asset.length, id: 0}},
    }

    const header = Buffer.from(JSON.stringify({
        format: 'inktack', version: 3, index: 0,
        panels: [{name: 'Tile', layers: [layer], paper: {color: '#ffffff', grid: false}}],
    }))

    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'tile.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header, asset]),
    })

    await page.locator('.layer-label').waitFor()
    return page
}

test('SVG embeds only the cropped pixels and preserves flips, rounded borders and opacity', async t => {
    const page = await imageBoard(t, 50)
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('SVG').click()
    await button('Transparent').click()
    const [download] = await Promise.all([page.waitForEvent('download'), button('Save SVG').click()])
    const markup = await readFile(await download.path(), 'utf8')
    const result = await page.evaluate(async markup => {
        const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
        const tile = new Image()
        tile.src = doc.querySelector('image').href.baseVal
        await tile.decode()
        const image = new Image()
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
        await image.decode()
        const context = new OffscreenCanvas(160, 120).getContext('2d')
        context.drawImage(image, 0, 0, 160, 120)
        const pixels = [[21, 21], [23, 60], [40, 40], [120, 40], [40, 80], [120, 80]].map(([x, y]) =>
            [...context.getImageData(x, y, 1, 1).data])

        return {embedded: tile.src.startsWith('data:image/png;base64,'), size: [tile.width, tile.height], pixels}
    }, markup)

    assert.ok(result.embedded)
    assert.deepEqual(result.size, [80, 80])
    assert.deepEqual(result.pixels, [
        [0, 0, 0, 0], [0, 0, 0, 128], [255, 255, 255, 128],
        [0, 0, 255, 128], [0, 255, 0, 128], [255, 0, 0, 128],
    ])
})

test('fully transparent images leave no recoverable pixels inside SVG', async t => {
    const page = await imageBoard(t, 0)
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    const source = await dialog.getByAltText('SVG preview').evaluate(async image => (await fetch(image.src)).text())
    assert.doesNotMatch(source, /<image|data:image/)
})

test('an oversized embedded image clears the old SVG preview until the selection is restored', async t => {
    const page = await imageBoard(t, 100, 18000)
    await page.keyboard.press('r')
    await drag(page, [360, 180], [470, 280])
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('SVG').click()
    const preview = dialog.getByAltText('SVG preview')
    await preview.evaluate(image => image.decode())
    await button('Canvas').click()
    await dialog.getByRole('alert').waitFor()
    assert.ok(await preview.isHidden())
    assert.ok(await button('Save SVG').isDisabled())
    await button('Selection').click()
    await preview.evaluate(image => image.decode())
    assert.ok(await button('Save SVG').isEnabled())
})

test('All checks embedded SVG images outside the preview before saving', async t => {
    const page = await imageBoard(t, 100, 18000)
    await command(page, 'New canvas')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('SVG').click()
    assert.ok(await button('Save SVG').isEnabled())
    await button('All').click()
    assert.ok(await button('Save ZIP').isDisabled())
    assert.match(await dialog.getByRole('alert').innerText(), /too large to embed/)
    await button('PNG').click()
    assert.ok(await button('Save ZIP').isEnabled())
})
