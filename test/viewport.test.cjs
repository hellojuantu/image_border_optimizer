const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, saveCanvasPng, zoomPercent, editor, zoomAction, drag, setZoom} = require('../test-support/editor.cjs')

async function exportPng(page) {
    const download = await saveCanvasPng(page)

    return readFile(await download.path())
}

async function hasInk(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)
    })
}

for (const {axis, separation} of cartesian({
    axis: ['deltaX', 'deltaY'],
    separation: [200000, -200000],
})) {
    test(`return to content recovers a shape beyond minimum zoom with ${axis}=${separation}`, async t => {
        const page = await editor(t)
        const pan = offset => page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: offset})
        for (const offset of [0, separation]) {
            await pan(offset)
            await page.keyboard.press('r')
            await drag(page, [400, 220], [520, 320])
            await page.keyboard.press('Escape')
        }

        await pan(-separation / 2)
        const back = page.getByRole('button', {name: 'Return to content'})
        await back.click()
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Shift+2')
        await page.keyboard.press('Escape')
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
    })
}

for (const {edge, height} of cartesian({
    edge: ['Sharp', 'Round'],
    height: [680, 706],
})) {
    test(`fit and return reach the outline of an oversized diamond [${edge}, ${height}px]`, async t => {
        const page = await editor(t)
        await setZoom(page, 1)
        await page.keyboard.press('d')
        await page.getByRole('button', {name: edge, exact: true}).click()
        await drag(page, [100, 4], [850, 4 + height])
        await page.keyboard.press('Escape')
        await page.keyboard.press('Shift+1')
        assert.ok(await hasInk(page))
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaY: -5000})
        const back = page.getByRole('button', {name: 'Return to content'})
        await back.click()
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
    })
}

for (const {side, width} of cartesian({
    side: [44, 59],
    width: [812, 844],
})) {
    test(`landscape fit respects the mobile safe area [${width}px, ${side}px inset]`, async t => {
        const page = await editor(t, null, {isMobile: true, hasTouch: true, viewport: {width, height: 390}})
        await page.locator('.home').evaluate((node, inset) => node.style.setProperty('--side', inset + 'px'), side)
        await setZoom(page, 64)
        await page.getByRole('button', {name: 'Rectangle', exact: true}).tap()
        await drag(page, [80, 145], [width - 80, 234])
        await page.keyboard.press('Escape')
        await page.getByRole('button', {name: 'Fit', exact: true}).tap()
        assert.ok(await hasInk(page))
        const inkOutside = await page.locator('#id-canvas').evaluate((canvas, inset) => {
            const context = canvas.getContext('2d')
            return [0, canvas.width - inset].some(x => context.getImageData(x, 0, inset, canvas.height).data.some(Boolean))
        }, side)

        assert.equal(inkOutside, false)
    })
}

for (const {edge, zoom} of cartesian({
    edge: [{axis: 'deltaX', offset: 900}, {axis: 'deltaY', offset: 550}],
    zoom: [400, 800],
})) {
    test(`an empty interior or a boundary touch does not count as visible ink [${edge.axis}=${edge.offset}, ${zoom}%]`, async t => {
        const page = await editor(t)
        const back = page.getByRole('button', {name: 'Return to content'})
        await page.keyboard.press('r')
        await drag(page, [300, 155], [900, 550])
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').dispatchEvent('wheel', {[edge.axis]: edge.offset})
        assert.equal(await hasInk(page), false)
        await back.click()
        assert.ok(await hasInk(page))
        await setZoom(page, zoom)
        assert.equal(await hasInk(page), false)
        await back.click()
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
    })
}

for (const {width, height} of cartesian({
    width: [200000, 140000],
    height: [200000, 4000],
})) {
    test(`an outline larger than the minimum zoom extent opens on its stroke [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [520, 380])
        const panel = await boardPanel(page)
        panel.layers[0].w = width
        panel.layers[0].h = height
        const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, ...panel}))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'large.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header]),
        })

        await page.locator('.canvas-objects button').first().waitFor()
        assert.ok(await hasInk(page))
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaY: height / 2})
        await page.getByRole('button', {name: 'Return to content'}).click()
        assert.ok(await hasInk(page))
    })
}

for (const {width, deltaX} of cartesian({
    width: [390, 700],
    deltaX: [0, 100],
})) {
    test(`the compact crop toolbar cannot hide an entire image without a way back [${width}px, x=${deltaX}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width, height: 844})
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        const button = name => page.getByRole('button', {name, exact: true})
        await button('Properties').click()
        await button('Crop image').click()
        const crop = await page.locator('.image-crop').boundingBox()
        const center = await page.locator('.center').boundingBox()
        await page.locator('#id-canvas').dispatchEvent('wheel', {
            deltaX,
            deltaY: center.y + center.height / 2 - crop.y - crop.height / 2,
        })

        await button('Return to content').click()
        assert.ok(await hasInk(page))
        assert.ok(await button('Return to content').isHidden())
        await button('Cancel crop').click()
    })
}

for (const {axis, separation} of cartesian({
    axis: ['deltaX', 'deltaY'],
    separation: [5000, -5000],
})) {
    test(`return to content fits distant group members only on request, including the empty space between them [${axis}=${separation}]`, async t => {
        const page = await editor(t)
        const back = page.getByRole('button', {name: 'Return to content'})
        const pan = offset => page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: offset})
        assert.ok(await back.isHidden())
        await page.keyboard.press('r')
        await drag(page, [400, 220], [520, 320])
        await pan(separation)
        await back.waitFor()
        await page.keyboard.press('r')
        await drag(page, [400, 220], [520, 320])
        await back.waitFor({state: 'hidden'})
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await pan(-separation / 2)
        await back.waitFor()
        assert.equal(await zoomPercent(page), '100')
        await back.click()
        await back.waitFor({state: 'hidden'})
        assert.ok(Number(await zoomPercent(page)) < 100)
        assert.equal((await boardPanel(page)).layers.filter(layer => layer.groupIds.length).length, 2)
        await page.getByTitle('Undo').click()
        assert.ok((await boardPanel(page)).layers.every(layer => !layer.groupIds.length))
    })
}

for (const {size, offset} of cartesian({
    size: [60, 30],
    offset: [700, 640],
})) {
    test(`return to content accounts for the visible panels without treating the entire side columns as covered [${size}px, x=${offset}]`, async t => {
        const page = await editor(t)
        const back = page.getByRole('button', {name: 'Return to content'})
        const pan = deltaX => page.locator('#id-canvas').dispatchEvent('wheel', {deltaX})
        await page.keyboard.press('r')
        await drag(page, [400, 110], [400 + size, 110 + size])
        await pan(-offset)
        await back.waitFor()
        await page.keyboard.press('Escape')
        await back.waitFor({state: 'hidden'})
        await page.keyboard.press('r')
        await back.waitFor()
        await pan(offset + 350)
        await back.waitFor({state: 'hidden'})
    })
}

for (const {width, height} of cartesian({
    width: [1600, 2000],
    height: [800, 1200],
})) {
    test(`an image fits on import and keeps zoom and PNG bounds after navigation [${width}×${height}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const pixels = await page.evaluate(({width, height}) => {
            const tile = document.createElement('canvas')
            tile.width = width
            tile.height = height
            const context = tile.getContext('2d')
            context.fillStyle = '#2080c0'
            context.fillRect(0, 0, tile.width, tile.height)
            return tile.toDataURL().split(',')[1]
        }, {width, height})

        await page.locator('#layer-upload').setInputFiles({
            name: 'wide.png',
            mimeType: 'image/png',
            buffer: Buffer.from(pixels, 'base64'),
        })

        await page.locator('.canvas-objects button').waitFor()
        const fit = Number(await zoomPercent(page))
        assert.ok(fit > 0 && fit < 100)
        const [x, y] = await page.evaluate(() => {
            const area = document.querySelector('.center').getBoundingClientRect()
            const bottom = document.querySelector('footer').getBoundingClientRect().top
            return [area.x + area.width / 2, (area.y + bottom) / 2]
        })

        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [x, y], [x + 50, y + 50])
        const [rectangle, image] = (await boardPanel(page)).layers
        assert.ok(Math.abs(rectangle.x - image.x - width / 2) < 2)
        const png = await exportPng(page)
        assert.equal(png.readUInt32BE(16), width + 40)
        assert.equal(png.readUInt32BE(20), height + 40)
        await page.keyboard.press('h')
        await drag(page, [x, y], [x + 80, y + 40])
        await zoomAction(page, 'Zoom in')
        const after = await zoomPercent(page)
        const point = await canvas.evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            const context = canvas.getContext('2d')
            const {width, height} = canvas
            const {data} = context.getImageData(0, 0, width, height)
            for (let i = 0; i < data.length; i += 4) {
                if (data[i] === 165 && data[i + 1] === 216 && data[i + 2] === 255) {
                    return {x: i / 4 % width + 5, y: Math.floor(i / 4 / width) + 5}
                }
            }
        })

        assert.ok(point)
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()
        assert.equal(await zoomPercent(page), after)
        await canvas.click({position: point})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
        assert.deepEqual(await exportPng(page), png)
    })
}

async function readWorkspace(page, name) {
    return page.evaluate(async name => {
        const read = request => new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
        })

        const db = await read(indexedDB.open(name))
        try {
            const store = db.transaction('workspace').objectStore('workspace')
            const [keys, values] = await Promise.all([read(store.getAllKeys()), read(store.getAll())])
            return {version: db.version, entries: keys.map((key, index) => [key, values[index]])}
        } finally {
            db.close()
        }
    }, name)
}

for (const {shape, width} of cartesian({
    shape: [
        {key: 'r', type: 'rect', name: 'Rectangle'},
        {key: 'o', type: 'circle', name: 'Ellipse'},
    ],
    width: [100, 60],
})) {
    test(`old drafts stay isolated and new whiteboard edits survive reload [${shape.name}, ${width}px]`, async t => {
        const page = await editor(t, () => {
            if (sessionStorage.oldDrafts) {
                return
            }

            const panel = {
                id: 'old',
                name: 'Whiteboard.png',
                paper: {color: '#ffffff', grid: false},
                view: {x: 0, y: 0, zoom: 100},
                layers: [
                    {
                        type: 'arrow',
                        fromX: 110,
                        fromY: 40,
                        toX: 220,
                        toY: 40,
                        route: 'Straight',
                        groupIds: [],
                        fromBinding: {nodeId: 'box', mode: 'inside', x: 1, y: 0.5},
                    },
                    {type: 'rect', nodeId: 'box', x: 30, y: 20, w: 80, h: 40, color: '#123456', border: 2, groupIds: []},
                ],
            }

            const entries = [
                ['current', {panels: [panel], index: 0}],
                ['demo/release', {panels: [{...panel, id: 'demo', name: 'Release.png'}], index: 0}],
                [['current', 'revision-a'], {revisionOf: 'current'}],
                [['demo/release', 'revision-b'], {revisionOf: 'demo/release'}],
            ]

            sessionStorage.oldDrafts = JSON.stringify(entries)
            const request = indexedDB.open('image-border-optimizer', 6)
            request.onupgradeneeded = () => {
                const workspace = request.result.createObjectStore('workspace')
                workspace.createIndex('revisionOf', 'revisionOf', {unique: true})
                for (const [key, value] of entries) {
                    workspace.put(value, key)
                }
            }

            request.onsuccess = () => request.result.close()
        })

        const entries = await page.evaluate(() => JSON.parse(sessionStorage.oldDrafts))
        const checkOldDrafts = async () => {
            assert.deepEqual(await readWorkspace(page, 'image-border-optimizer'), {version: 6, entries})
        }

        const layers = page.locator('.canvas-objects button')
        assert.equal(await layers.count(), 0)
        assert.ok(await page.locator('.canvas-panel').isHidden())
        assert.ok(await page.getByLabel('Canvas width').isHidden())
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.ok(await page.getByRole('switch', {name: 'Grid'}).isVisible())
        await page.keyboard.press('Escape')
        await page.waitForFunction(() =>
            getComputedStyle(document.querySelector('#id-canvas-wrapper')).backgroundColor === 'rgb(255, 255, 255)')

        await checkOldDrafts()
        await page.keyboard.press(shape.key)
        await drag(page, [350, 220], [350 + width, 280])
        await layers.waitFor()
        assert.equal((await boardPanel(page)).name, 'Whiteboard.png')
        const png = await exportPng(page)
        assert.equal(png.readUInt32BE(16), width + 40)
        assert.equal(png.readUInt32BE(20), 100)
        const checkSavedDrafts = async () => {
            const saved = await readWorkspace(page, 'inktack')
            const current = new Map(saved.entries).get('current')
            assert.deepEqual(Object.keys(current).sort(), ['id', 'layers', 'name', 'paper', 'view'])
            assert.equal(current.layers[0].type, shape.type)
            await checkOldDrafts()
        }

        await checkSavedDrafts()
        await page.reload()
        await layers.waitFor()
        assert.deepEqual(await layers.allInnerTexts(), [shape.name])
        await checkSavedDrafts()
        assert.deepEqual(await exportPng(page), png)
    })
}

for (const {width, height} of cartesian({
    width: [340, 100],
    height: [180, 240],
})) {
    test(`dragging the image corner resizes the layer and exports its padded bounds [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor()
        const {x, y, w, h} = (await boardPanel(page)).layers[0]
        await drag(page, [x + w, y + h], [x + width, y + height])
        const png = await exportPng(page)
        assert.equal(png.readUInt32BE(16), width + 40)
        assert.equal(png.readUInt32BE(20), height + 40)
    })
}

for (const {width, manual} of cartesian({
    width: [701, 760],
    manual: [{action: 'Zoom in', percent: '125'}, {action: 'Zoom out', percent: '80'}],
})) {
    test(`resizing a fitted desktop board keeps the drawing visible without overriding manual zoom [${width}px, ${manual.action}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width: 1440, height: 900})
        await page.goto('https://editor.test/?demo=release')
        await page.locator('.canvas-objects button').nth(7).waitFor()
        assert.equal(await zoomPercent(page), '100')
        await page.setViewportSize({width, height: 610})
        const settled = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
        await settled()
        const fit = Number(await zoomPercent(page))
        assert.ok(fit > 0 && fit < 100)
        await page.keyboard.press('Shift+1')
        assert.equal(Number(await zoomPercent(page)), fit)
        await page.setViewportSize({width: 1440, height: 900})
        await settled()
        assert.equal(await zoomPercent(page), '100')
        await zoomAction(page, manual.action)
        await page.setViewportSize({width: 800, height: 610})
        await settled()
        assert.equal(await zoomPercent(page), manual.percent)
    })
}

for (const {label, offset} of cartesian({
    label: ['Hi', 'Undo'],
    offset: [0, 16],
})) {
    test(`return to content notices a label behind either the tools or zoom controls [${label}, x=${offset}]`, async t => {
        const page = await editor(t)
        const back = page.getByRole('button', {name: 'Return to content'})
        await page.keyboard.press('t')
        await page.mouse.click(400, 400)
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        let x = 410, y = 400
        for (const name of ['Drawing tools', 'Zoom']) {
            const box = await page.getByRole('group', {name, exact: true}).boundingBox()
            const cx = box.x + box.width / 2 + offset, cy = box.y + box.height / 2
            await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: x - cx, deltaY: y - cy})
            await back.waitFor()
            await back.click()
            await back.waitFor({state: 'hidden'})
            const center = await page.locator('.center').boundingBox()
            x = center.x + center.width / 2
            y = center.y + center.height / 2
        }
    })
}

for (const {axis, separation, method} of cartesian({
    axis: ['deltaX', 'deltaY'],
    separation: [200000, -200000],
    method: ['opacity', 'clear stroke'],
})) {
    test(`transparent layers do not hide the return to content action after reload [${axis}=${separation}, ${method}]`, async t => {
        const page = await editor(t)
        const back = page.getByRole('button', {name: 'Return to content'})
        const rectangle = async () => {
            await page.keyboard.press('r')
            await drag(page, [400, 200], [520, 300])
        }

        await rectangle()
        await page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: separation})
        await rectangle()
        if (method === 'opacity') {
            await page.getByLabel('Opacity').fill('0')
        } else {
            await page.getByLabel('Stroke color').click()
            await page.keyboard.press('q')
            await page.keyboard.press('Escape')
        }

        await page.keyboard.press('Escape')
        await page.reload()
        await page.locator('.canvas-objects button').first().waitFor()
        await back.waitFor({timeout: 1500})
        await back.click()
        await back.waitFor({state: 'hidden'})
        assert.equal(await zoomPercent(page), '100')
        await page.keyboard.press('Shift+1')
        assert.equal(await zoomPercent(page), '100')
        assert.ok(await hasInk(page))
        await page.getByRole('button', {name: 'Minimap', exact: true}).click()
        assert.ok((await page.locator('.minimap-viewport').boundingBox()).width > 100)
        await page.getByRole('button', {name: 'Minimap', exact: true}).click()
        await page.keyboard.press('Control+a')
        await page.getByLabel('Opacity').fill('0')
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: 5000})
        assert.ok(await back.isHidden())
    })
}

for (const {axis, zoom} of cartesian({
    axis: ['deltaX', 'deltaY'],
    zoom: [800, 1000],
})) {
    test(`a label counts as content only while it is visible inside a magnified outline [${axis}, ${zoom}%]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 155], [900, 550])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('ABC')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        await setZoom(page, zoom)
        const back = page.getByRole('button', {name: 'Return to content'})
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
        await page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: 900})
        assert.equal(await hasInk(page), false)
        await back.click()
        assert.ok(await hasInk(page))
    })
}

for (const {stroke, reverse} of cartesian({
    stroke: [
        {points: [[340, 480], [560, 120], [780, 480]], top: 209, pan: {deltaY: -535}, visible: false},
        {points: [[900, 630], [900, 110], [380, 110]], top: 109, pan: {deltaX: -384, deltaY: 114}, visible: true},
    ],
    reverse: [false, true],
})) {
    test(`pen curve controls marquee edges and viewport visibility [top=${stroke.top}, reverse=${reverse}]`, async t => {
        const page = await editor(t)
        const [start, middle, end] = reverse ? stroke.points.toReversed() : stroke.points
        await page.keyboard.press('p')
        await page.mouse.move(...start)
        await page.mouse.down()
        await page.mouse.move(...middle)
        await page.mouse.move(...end)
        await page.mouse.up()
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await drag(page, [300, stroke.top + 1], [950, 645])
        assert.equal(await selected.count(), 0)
        await drag(page, [300, stroke.top], [950, 645])
        assert.equal(await selected.count(), 1)
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').dispatchEvent('wheel', stroke.pan)
        assert.equal(await hasInk(page), stroke.visible)
        assert.equal(await page.getByRole('button', {name: 'Return to content'}).isVisible(), !stroke.visible)
    })
}
