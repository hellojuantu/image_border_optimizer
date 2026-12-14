const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {boardPanel, saveCanvasPng, zoomPercent, editor, zoomAction, drag, command, setZoom} = require('../test-support/editor.cjs')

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

test('return to content recovers a visible shape when the whole drawing cannot fit at minimum zoom', async t => {
    const page = await editor(t)
    const pan = deltaX => page.locator('#id-canvas').dispatchEvent('wheel', {deltaX})
    for (const offset of [0, 200000]) {
        await pan(offset)
        await page.keyboard.press('r')
        await drag(page, [400, 220], [520, 320])
        await page.keyboard.press('Escape')
    }

    await pan(-100000)
    const back = page.getByRole('button', {name: 'Return to content'})
    await back.click()
    assert.ok(await hasInk(page))
    assert.ok(await back.isHidden())
})

test('an empty interior or a boundary touch does not count as visible ink', async t => {
    const page = await editor(t)
    const back = page.getByRole('button', {name: 'Return to content'})
    await page.keyboard.press('r')
    await drag(page, [300, 155], [900, 550])
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 900})
    assert.equal(await hasInk(page), false)
    await back.click()
    assert.ok(await hasInk(page))
    await setZoom(page, 400)
    assert.equal(await hasInk(page), false)
    await back.click()
    assert.ok(await hasInk(page))
    assert.ok(await back.isHidden())
})

test('an outline larger than the minimum zoom extent opens on its stroke', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 180], [520, 380])
    const panel = await boardPanel(page)
    panel.layers[0].w = panel.layers[0].h = 200000
    const header = Buffer.from(JSON.stringify({format: 'inktack', version: 4, index: 0, panels: [panel]}))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'large.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([size, header]),
    })

    await page.locator('.image-block').nth(1).waitFor()
    assert.ok(await hasInk(page))
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaY: 100000})
    await page.getByRole('button', {name: 'Return to content'}).click()
    assert.ok(await hasInk(page))
})

test('the compact crop toolbar cannot hide an entire image without a way back', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 390, height: 844})
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    const button = name => page.getByRole('button', {name, exact: true})
    await button('Properties').click()
    await button('Crop image').click()
    const crop = await page.locator('.image-crop').boundingBox()
    const center = await page.locator('.center').boundingBox()
    await page.locator('#id-canvas').dispatchEvent('wheel', {
        deltaY: center.y + center.height / 2 - crop.y - crop.height / 2,
    })

    await button('Return to content').click()
    assert.ok(await hasInk(page))
    assert.ok(await button('Return to content').isHidden())
    await button('Cancel crop').click()
})

test('return to content fits distant group members only on request, including the empty space between them', async t => {
    const page = await editor(t)
    const back = page.getByRole('button', {name: 'Return to content'})
    const pan = deltaX => page.locator('#id-canvas').dispatchEvent('wheel', {deltaX})
    assert.ok(await back.isHidden())
    await page.keyboard.press('r')
    await drag(page, [400, 220], [520, 320])
    await pan(5000)
    await back.waitFor()
    await page.keyboard.press('r')
    await drag(page, [400, 220], [520, 320])
    await back.waitFor({state: 'hidden'})
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await pan(-2500)
    await back.waitFor()
    assert.equal(await zoomPercent(page), '100')
    await back.click()
    await back.waitFor({state: 'hidden'})
    assert.ok(Number(await zoomPercent(page)) < 100)
    assert.equal(await page.locator('.layer-row.grouped').count(), 2)
    await page.getByTitle('Undo').click()
    assert.equal(await page.locator('.layer-row.grouped').count(), 0)
})

test('return to content accounts for the visible panels without treating the entire side columns as covered', async t => {
    const page = await editor(t)
    const back = page.getByRole('button', {name: 'Return to content'})
    const pan = (deltaX, deltaY = 0) => page.locator('#id-canvas').dispatchEvent('wheel', {deltaX, deltaY})
    await page.keyboard.press('r')
    await drag(page, [400, 110], [460, 170])
    await page.keyboard.press('Escape')
    await pan(350)
    await back.waitFor()
    await pan(0, -120)
    await back.waitFor({state: 'hidden'})
    await pan(0, 120)
    await back.waitFor()
    await page.getByRole('button', {name: 'Canvases and layers'}).click()
    await back.waitFor({state: 'hidden'})
    await page.getByRole('button', {name: 'Canvases and layers'}).click()
    await back.waitFor()
    await page.locator('.layer-label').click()
    await pan(-950)
    await back.waitFor({state: 'hidden'})
    await pan(-100)
    await back.waitFor()
    await page.keyboard.press('Escape')
    await back.waitFor({state: 'hidden'})
})

test('an image fits on import and keeps independent zoom and PNG bounds after navigation', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await zoomAction(page, 'Zoom in')
    await command(page, 'New canvas')
    const pixels = await page.evaluate(async () => {
        const tile = document.createElement('canvas')
        tile.width = 1600
        tile.height = 800
        const context = tile.getContext('2d')
        context.fillStyle = '#2080c0'
        context.fillRect(0, 0, tile.width, tile.height)
        return tile.toDataURL().split(',')[1]
    })

    await page.locator('#layer-upload').setInputFiles({
        name: 'wide.png',
        mimeType: 'image/png',
        buffer: Buffer.from(pixels, 'base64'),
    })

    await page.locator('.layer-label').waitFor()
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
    assert.ok(Math.abs(rectangle.x - image.x - 800) < 2)
    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 1640)
    assert.equal(png.readUInt32BE(20), 840)
    await page.keyboard.press('h')
    await drag(page, [x, y], [x + 80, y + 40])
    await zoomAction(page, 'Zoom in')
    const after = await zoomPercent(page)
    await page.locator('.image-name').first().click()
    assert.equal(await zoomPercent(page), '125')
    await page.locator('.image-name').last().click()
    await page.reload()
    await page.locator('.image-block').nth(1).waitFor()
    assert.equal(await zoomPercent(page), after)
    await canvas.click({position: {x: x + 120, y: y + 70}})
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
    assert.deepEqual(await exportPng(page), png)
})

test('the old workspace resets once and new whiteboard edits survive reload', async t => {
    const page = await editor(t, () => {
        if (sessionStorage.seeded) {
            return
        }

        sessionStorage.seeded = 'yes'
        const request = indexedDB.open('image-border-optimizer', 5)
        request.onupgradeneeded = () => {
            const workspace = request.result.createObjectStore('workspace')
            workspace.createIndex('revisionOf', 'revisionOf', {unique: true})
            const panel = {
                id: 'old',
                name: 'Whiteboard.png',
                paper: {color: '#ffffff', grid: false},
                view: {x: 0, y: 0, zoom: 100},
                layers: [
                    {type: 'arrow', fromId: 'box', fromX: 116, fromY: 40, toX: 220, toY: 40, route: 'Straight', groupIds: []},
                    {type: 'rect', nodeId: 'box', x: 30, y: 20, w: 80, h: 40, color: '#123456', border: 2, groupIds: []},
                ],
            }

            workspace.put({panels: [panel], index: 0}, 'current')
            workspace.put({panels: [panel], index: 0}, 'demo/release')
        }

        request.onsuccess = () => request.result.close()
    })

    const layers = page.locator('.layer-label')
    assert.equal(await layers.count(), 0)
    assert.ok(await page.locator('.canvas-panel').isHidden())
    assert.ok(await page.getByLabel('Canvas width').isHidden())
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.ok(await page.getByRole('switch', {name: 'Grid'}).isVisible())
    await page.keyboard.press('Escape')
    await page.waitForFunction(() =>
        getComputedStyle(document.querySelector('#id-canvas-wrapper')).backgroundColor === 'rgb(255, 255, 255)')

    const result = await page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('image-border-optimizer')
        request.onsuccess = () => {
            const db = request.result
            const previous = db.transaction('workspace').objectStore('workspace').get('demo/release')
            previous.onsuccess = () => resolve({version: db.version, removed: previous.result === undefined})
            db.close()
        }
    }))

    assert.deepEqual(result, {version: 6, removed: true})
    await page.keyboard.press('r')
    await drag(page, [350, 220], [450, 280])
    await layers.waitFor()
    assert.equal(await page.locator('.image-name').innerText(), 'Whiteboard.png')
    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 140)
    assert.equal(png.readUInt32BE(20), 100)
    await page.reload()
    await layers.waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    const keys = await page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('image-border-optimizer')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
            const db = request.result
            const draft = db.transaction('workspace').objectStore('workspace').get('current')
            draft.onerror = () => reject(draft.error)
            draft.onsuccess = () => resolve(Object.keys(draft.result.panels[0]).sort())
            db.close()
        }
    }))

    assert.deepEqual(keys, ['id', 'layers', 'name', 'paper', 'view'])
    assert.deepEqual(await exportPng(page), png)
})

test('dragging the image corner resizes the layer and exports its padded bounds', async t => {
    const page = await editor(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor()
    const {x, y, w, h} = (await boardPanel(page)).layers[0]
    await drag(page, [x + w, y + h], [x + 340, y + 180])
    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 380)
    assert.equal(png.readUInt32BE(20), 220)
})

test('resizing a fitted desktop board keeps the drawing visible without overriding manual zoom', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 1440, height: 900})
    await page.goto('https://editor.test/?demo=release')
    await page.locator('.layer-label').nth(7).waitFor()
    assert.equal(await zoomPercent(page), '100')
    await page.setViewportSize({width: 701, height: 610})
    const settled = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await settled()
    const fit = Number(await zoomPercent(page))
    assert.ok(fit > 0 && fit < 100)
    await page.keyboard.press('Shift+1')
    assert.equal(Number(await zoomPercent(page)), fit)
    await page.setViewportSize({width: 1440, height: 900})
    await settled()
    assert.equal(await zoomPercent(page), '100')
    await zoomAction(page, 'Zoom in')
    await page.setViewportSize({width: 800, height: 610})
    await settled()
    assert.equal(await zoomPercent(page), '125')
})

test('return to content notices a label behind either the tools or zoom controls', async t => {
    const page = await editor(t)
    const back = page.getByRole('button', {name: 'Return to content'})
    await page.keyboard.press('t')
    await page.mouse.click(400, 400)
    await page.locator('#id-text').fill('Hi')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    let x = 410, y = 400
    for (const name of ['Drawing tools', 'Zoom']) {
        const box = await page.getByRole('group', {name, exact: true}).boundingBox()
        const cx = box.x + box.width / 2, cy = box.y + box.height / 2
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: x - cx, deltaY: y - cy})
        await back.waitFor()
        await back.click()
        await back.waitFor({state: 'hidden'})
        const center = await page.locator('.center').boundingBox()
        x = center.x + center.width / 2
        y = center.y + center.height / 2
    }
})

test('transparent layers do not hide the return to content action after reload', async t => {
    const page = await editor(t)
    const back = page.getByRole('button', {name: 'Return to content'})
    const rectangle = async () => {
        await page.keyboard.press('r')
        await drag(page, [400, 200], [520, 300])
    }

    await rectangle()
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 200000})
    await rectangle()
    await page.getByLabel('Opacity').fill('0')
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('.layer-label').first().waitFor()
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
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 5000})
    assert.ok(await back.isHidden())
})

test('a label counts as content only while it is visible inside a magnified outline', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [300, 155], [900, 550])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('ABC')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await setZoom(page, 800)
    const back = page.getByRole('button', {name: 'Return to content'})
    assert.ok(await hasInk(page))
    assert.ok(await back.isHidden())
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 900})
    assert.equal(await hasInk(page), false)
    await back.click()
    assert.ok(await hasInk(page))
})
