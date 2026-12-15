const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function imageBoard(t, opacity, {sizePx = 160, ...frame} = {}) {
    const page = await editor(t)
    const asset = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}">
        <rect width="${sizePx}" height="${sizePx}" fill="yellow"/>
        <rect x="40" y="40" width="40" height="40" fill="red"/>
        <rect x="80" y="40" width="40" height="40" fill="lime"/>
        <rect x="40" y="80" width="40" height="40" fill="blue"/>
        <rect x="80" y="80" width="40" height="40" fill="white"/>
    </svg>`)

    return openImage(page, asset, 'image/svg+xml', {
        w: 120,
        h: 80,
        border: 6,
        rounded: true,
        opacity,
        flipX: true,
        flipY: true,
        crop: {x: 0.25, y: 0.25, w: 0.5, h: 0.5},
        ...frame,
    })
}

async function openImage(page, asset, type, frame) {
    const layer = {
        type: 'image',
        groupIds: [],
        x: -60,
        y: 90,
        border: 0,
        color: '#000000',
        opacity: 100,
        ...frame,
        source: {name: 'tile.png', file: {type, size: asset.length, id: 0}},
    }

    const header = Buffer.from(JSON.stringify({
        format: 'inktack',
        version: 5,
        name: 'Tile',
        layers: [layer],
        paper: {color: '#ffffff', grid: false},
    }))

    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'tile.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([size, header, asset]),
    })

    await page.locator('.canvas-objects button').waitFor()
    return page
}

for (const {opacity, flipX} of cartesian({opacity: [50, 100], flipX: [true, false]})) {
    test(`SVG embeds only the cropped pixels and preserves flips, rounded borders and opacity [opacity=${opacity}, flipX=${flipX}]`, async t => {
        const page = await imageBoard(t, opacity, {flipX})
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
        assert.deepEqual(result.size, [120, 80])
        const alpha = Math.round(opacity * 255 / 100)
        const white = [255, 255, 255, alpha]
        const blue = [0, 0, 255, alpha]
        const green = [0, 255, 0, alpha]
        const red = [255, 0, 0, alpha]
        const quadrants = flipX ? [white, blue, green, red] : [blue, white, red, green]
        assert.deepEqual(result.pixels, [[0, 0, 0, 0], [0, 0, 0, alpha], ...quadrants])
    })
}

async function savedPixels(page, format, points, scale = 1) {
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('Transparent').click()
    await button(format === 'SVG' ? 'SVG' : scale + '×').click()
    const [download] = await Promise.all([page.waitForEvent('download'), button('Save ' + format).click()])
    const bytes = await readFile(await download.path())
    const mime = format === 'SVG' ? 'image/svg+xml' : 'image/png'
    return page.evaluate(async ({src, points}) => {
        const image = new Image()
        image.src = src
        await image.decode()
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
        context.drawImage(image, 0, 0)
        return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
    }, {src: 'data:' + mime + ';base64,' + bytes.toString('base64'), points})
}

for (const {origin, angle} of cartesian({
    origin: [999999800, -1000000000],
    angle: [Math.PI / 2, -Math.PI / 2],
})) {
    test(`rotated SVG crop at the board limits preserves flipped quadrants [${origin}, ${angle}]`, async t => {
        const page = await imageBoard(t, 100, {x: origin, y: origin, angle})
        const points = [[40, 50], [80, 50], [40, 110], [80, 110], [22, 80], [19, 80]]
        const png = await savedPixels(page, 'PNG', points)
        assert.deepEqual(png.map(pixel => pixel[3]), [255, 255, 255, 255, 255, 0])
        assert.deepEqual(await savedPixels(page, 'SVG', points), png)
    })
}

for (const {rounded, flipX} of cartesian({rounded: [false, true], flipX: [true, false]})) {
    test(`transparent borders clip all four crop edges in PNG and SVG (rounded=${rounded}, flipX=${flipX})`, async t => {
        const page = await imageBoard(t, 100, {color: 'transparent', border: 4, rounded, flipX})
        const points = [[23, 40], [136, 40], [40, 23], [40, 96], [24, 40], [135, 40], [40, 24], [40, 95], [25, 25]]
        const white = [255, 255, 255, 255]
        const blue = [0, 0, 255, 255]
        const left = flipX ? white : blue
        const right = flipX ? blue : white
        const bottom = flipX ? [0, 255, 0, 255] : [255, 0, 0, 255]
        const clear = [0, 0, 0, 0]
        const png = await savedPixels(page, 'PNG', points)
        assert.deepEqual(png, [
            clear, clear, clear, clear, left, right, left, bottom, rounded ? clear : left,
        ])

        assert.deepEqual(await savedPixels(page, 'SVG', points), png)
    })
}

for (const {offset, stripeWidth} of cartesian({offset: [0.5, 2.5], stripeWidth: [20, 40]})) {
    test(`a fractional crop keeps alternating single-pixel stripes distinct in the downloaded SVG [offset=${offset}, stripe=${stripeWidth}px]`, async t => {
        const page = await editor(t)
        const asset = await page.evaluate(async () => {
            const context = new OffscreenCanvas(16, 16).getContext('2d')
            for (let x = 0; x < 16; x++) {
                context.fillStyle = x % 2 ? 'black' : 'white'
                context.fillRect(x, 0, 1, 16)
            }

            return [...new Uint8Array(await (await context.canvas.convertToBlob()).arrayBuffer())]
        })

        const stripes = 16 - 2 * offset
        await openImage(page, Buffer.from(asset), 'image/png', {
            w: stripes * stripeWidth,
            h: 320,
            crop: {x: offset / 16, y: 0, w: stripes / 16, h: 1},
        })

        const points = [[20 + stripeWidth, 120], [20 + 2 * stripeWidth, 120]]
        const [black, white] = await savedPixels(page, 'SVG', points)
        assert.ok(black[0] < 10 && white[0] > 245, JSON.stringify({black, white}))
    })
}

for (const {sourceSize, scale} of cartesian({sourceSize: [16, 32], scale: [1, 2]})) {
    test(`SVG rasterizes an enlarged vector source at the visible resolution [source=${sourceSize}px, scale=${scale}×]`, async t => {
        const asset = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sourceSize}" height="${sourceSize}" viewBox="0 0 320 320">
            <rect width="320" height="320" fill="white"/>
            <rect x="156" y="20" width="8" height="280" fill="black"/>
        </svg>`)

        const page = await editor(t)
        await openImage(page, asset, 'image/svg+xml', {w: 320 * scale, h: 320 * scale})
        const points = [158, 150].map(x => [20 + x * scale, 20 + 108 * scale])
        const pixels = await savedPixels(page, 'SVG', points)
        assert.deepEqual(pixels, [[0, 0, 0, 255], [255, 255, 255, 255]])
    })
}

for (const {size, portrait} of cartesian({
    size: [{long: 8001, short: 8000}, {long: 32768, short: 160}],
    portrait: [false, true],
})) {
    test(`enlarging a small SVG source cannot bypass the embedded pixel limit [${size.long}×${size.short}, portrait=${portrait}]`, async t => {
        const page = await editor(t)
        const asset = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>')
        const w = portrait ? size.short : size.long
        const h = portrait ? size.long : size.short
        await openImage(page, asset, 'image/svg+xml', {w, h})
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        assert.ok(await dialog.getByRole('button', {name: 'Save SVG'}).isDisabled())
        assert.match(await dialog.getByRole('alert').innerText(), /too large to embed/)
    })
}

for (const {left, top} of cartesian({left: [30, 1], top: [30, 1]})) {
    test(`3× PNG filtering stays inside the crop on every edge [left=${left}, top=${top}]`, async t => {
        const page = await editor(t)
        const asset = await page.evaluate(async ({left, top}) => {
            const context = new OffscreenCanvas(120, 120).getContext('2d')
            context.fillStyle = 'red'
            context.fillRect(0, 0, 120, 120)
            context.fillStyle = 'blue'
            context.fillRect(left, top, 60, 60)
            return [...new Uint8Array(await (await context.canvas.convertToBlob()).arrayBuffer())]
        }, {left, top})

        await openImage(page, Buffer.from(asset), 'image/png', {
            w: 60,
            h: 60,
            crop: {x: left / 120, y: top / 120, w: 0.5, h: 0.5},
        })

        const pixels = await savedPixels(page, 'PNG', [[60, 150], [239, 150], [150, 60], [150, 239]], 3)
        assert.deepEqual(pixels, Array(4).fill([0, 0, 255, 255]))
    })
}

for (const {sizePx, cropped} of cartesian({sizePx: [160, 18000], cropped: [true, false]})) {
    test(`fully transparent images leave no recoverable pixels inside SVG [source=${sizePx}px, cropped=${cropped}]`, async t => {
        const crop = cropped ? {x: 0.25, y: 0.25, w: 0.5, h: 0.5} : undefined
        const page = await imageBoard(t, 0, {sizePx, crop})
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const source = await dialog.getByAltText('SVG preview').evaluate(async image => (await fetch(image.src)).text())
        assert.doesNotMatch(source, /<image|data:image/)
    })
}

for (const {sizePx, fraction} of cartesian({sizePx: [18000, 16002], fraction: [0.5, 0.75]})) {
    test(`an oversized embedded image clears the old SVG preview until the selection is restored [source=${sizePx}px, crop=${fraction}]`, async t => {
        const crop = {x: 0.25, y: 0.25, w: fraction, h: fraction}
        const page = await imageBoard(t, 100, {sizePx, crop})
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
}
