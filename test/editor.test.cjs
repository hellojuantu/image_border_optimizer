const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {
    setWidth,
    zoomPercent,
    editor,
    boardPanel,
    zoomAction,
    setZoom,
    command,
    choose,
    saveCanvasPng,
    setGrid,
    drag: dragOnCanvas,
    getBrowser,
} = require('../test-support/editor.cjs')

async function importTile(page) {
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.canvas-objects button[aria-pressed=true]').filter({hasText: 'tile.png'}).waitFor()
}

async function exportPanel(page) {
    const download = await saveCanvasPng(page)
    return readFile(await download.path())
}

async function readPixels(page, png, points) {
    return page.evaluate(async ({data, points}) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
        context.drawImage(image, 0, 0)
        return points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data))
    }, {data: png.toString('base64'), points})
}

async function overlapImages(page) {
    await page.locator('#id-canvas').evaluate(async canvas => {
        const tile = document.createElement('canvas')
        tile.width = tile.height = 100
        const context = tile.getContext('2d')
        const dataTransfer = new DataTransfer()
        for (const color of ['blue', 'green']) {
            context.fillStyle = color
            context.fillRect(0, 0, 100, 100)
            const blob = await new Promise(resolve => tile.toBlob(resolve))
            dataTransfer.items.add(new File([blob], color + '.png', {type: 'image/png'}))
        }

        const box = canvas.getBoundingClientRect()
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 445, clientY: box.top + 220}))
    })

    await page.getByText('2 images imported').waitFor()
    await page.keyboard.press('Escape')
    await dragOnCanvas(page, [520, 220], [390, 240])
}

async function overlapPixel(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(370, 220, 1, 1).data)
    })
}

test('selecting a lower layer keeps the top image visible and hit-testable', async t => {
    const page = await editor(t)
    await overlapImages(page)
    const canvas = page.locator('#id-canvas')
    assert.deepEqual(await overlapPixel(page), [0, 128, 0, 255])
    await canvas.click({position: {x: 332, y: 220}})
    await page.waitForFunction(() => document.querySelector('#id-canvas').getContext('2d').getImageData(320, 170, 1, 1).data[2] > 150)
    assert.deepEqual(await overlapPixel(page), [0, 128, 0, 255])
    const selected = page.locator('.canvas-objects [aria-pressed=true]')
    assert.equal(await selected.innerText(), 'blue.png')
    await canvas.click({position: {x: 370, y: 220}})
    await page.getByRole('button', {name: 'green.png', pressed: true}).waitFor()
})

test('layer controls change the exported order', async t => {
    const page = await editor(t)
    await overlapImages(page)
    const layers = page.locator('.canvas-objects button')
    assert.deepEqual(await layers.allInnerTexts(), ['green.png', 'blue.png'])
    await layers.last().press('Space')
    await page.getByRole('button', {name: 'Bring forward'}).click()
    assert.deepEqual(await layers.allInnerTexts(), ['blue.png', 'green.png'])
    assert.ok(await page.getByRole('button', {name: 'Bring forward'}).isDisabled())
    const [pixel] = await readPixels(page, await exportPanel(page), [[70, 70]])
    assert.deepEqual(pixel, [0, 0, 255, 255])
    await page.getByRole('button', {name: 'Send backward'}).click()
    assert.deepEqual(await layers.allInnerTexts(), ['green.png', 'blue.png'])
    await command(page, 'Clear')
    assert.equal(await layers.count(), 0)
})

test('editing text keeps its position behind a newer shape', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    const entry = page.locator('#id-text')
    await page.getByTitle('Text', {exact: true}).click()
    await canvas.click({position: {x: 400, y: 210}})
    await entry.fill('Original')
    await canvas.click({position: {x: 500, y: 350}})
    await page.getByTitle('Rectangle', {exact: true}).click()
    await dragOnCanvas(page, [590, 230], [640, 290])
    const layers = page.locator('.canvas-objects button')
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle', 'Original'])
    await page.getByTitle('Select', {exact: true}).click()
    await canvas.dblclick({position: {x: 412, y: 220}})
    await entry.fill('Revised')
    await canvas.click({position: {x: 500, y: 350}})
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle', 'Revised'])
})

async function drawShape(page, tool, from, to) {
    await page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name: tool, exact: true}).click()
    await dragOnCanvas(page, from, to, 8)
    await page.locator('.canvas-objects button[aria-pressed=true]').waitFor()
}

for (const {tool, reverse} of cartesian({
    tool: ['Rectangle', 'Ellipse'],
    reverse: [
        {axes: 'both axes', from: [530, 330], to: [410, 250]},
        {axes: 'x only', from: [530, 250], to: [410, 330]},
        {axes: 'y only', from: [410, 330], to: [530, 250]},
    ],
})) {
    test(`${tool} normalizes a drag reversed on ${reverse.axes} before moving and resizing`, async t => {
        const page = await editor(t)
        await drawShape(page, tool, reverse.from, reverse.to)
        const [shape] = (await boardPanel(page)).layers
        assert.deepEqual([shape.x, shape.y, shape.w, shape.h], [410, 250, 120, 80])
        await dragOnCanvas(page, [470, 290], [390, 290])
        await dragOnCanvas(page, [450, 330], [410, 330])
        const [resized] = (await boardPanel(page)).layers
        assert.deepEqual([resized.x, resized.y, resized.w, resized.h], [330, 250, 80, 80])
        await command(page, 'Clear')
    })
}

async function resizeTile(page, width, height) {
    await importTile(page)
    const [{x, y, w, h}] = (await boardPanel(page)).layers
    await dragOnCanvas(page, [x + w, y + h], [x + width, y + height])
}

test('a resized image layer survives deleting and restoring a neighbor', async t => {
    const page = await editor(t)
    await resizeTile(page, 360, 240)
    await zoomAction(page, 'Zoom to fit')
    await drawShape(page, 'Rectangle', [560, 290], [670, 340])
    await page.keyboard.press('Delete')
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'tile.png'])
    const [, image] = (await boardPanel(page)).layers
    assert.deepEqual([image.w, image.h], [360, 240])
})

test('a settled editor stops repainting and redraws after a property change', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        const clear = CanvasRenderingContext2D.prototype.clearRect
        window.clears = 0
        CanvasRenderingContext2D.prototype.clearRect = function (...args) {
            if (this.canvas.id === 'id-canvas') {
                window.clears++
            }

            return clear.apply(this, args)
        }
    })

    const paints = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        window.clears = 0
        for (let i = 0; i < 10; i++) {
            await new Promise(requestAnimationFrame)
        }

        return window.clears
    })

    assert.equal(paints, 0)
    await setGrid(page, 'Dots')
    await page.waitForFunction(() => window.clears > 0 && document.querySelector('#id-canvas-wrapper.grid'))
})

test('image properties align below their labels and Fit keeps the image in view', async t => {
    const page = await editor(t)
    await resizeTile(page, 1000, 800)
    const [image] = (await boardPanel(page)).layers
    assert.deepEqual([image.w, image.h], [1000, 800])
    for (const width of [1440, 1201, 1024, 931, 840, 701]) {
        await page.setViewportSize({width, height: 760})
        await zoomAction(page, 'Zoom to fit')
        const rows = await page.locator('.gen-attribute > .property-row').evaluateAll(items => items.map(item => {
            const label = item.children[0].getBoundingClientRect()
            const field = item.querySelector('.image-buttons, .stroke-options, .ink-palette, .opacity-slider').getBoundingClientRect()
            return [label.x, field.x, field.y - label.bottom, field.right]
        }))

        assert.equal(rows.length, 4)
        for (const [x, field, delta, right] of rows) {
            assert.equal(x, rows[0][0])
            assert.equal(field, x)
            assert.ok(right < width && delta === 6, 'misaligned property at ' + width)
        }

        const bounds = await page.locator('.center').boundingBox()
        const zoom = Number(await zoomPercent(page)) / 100
        assert.ok(zoom > 0 && 1000 * zoom <= bounds.width && 800 * zoom <= bounds.height)
        assert.ok(await page.locator('.toolbar').evaluate(bar => bar.scrollWidth <= innerWidth))
    }

    await page.setViewportSize({width: 390, height: 700})
    await page.getByRole('button', {name: 'Fit', exact: true}).click()
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.ok(await page.locator('#file-menu').getByRole('link', {name: 'GitHub', exact: true}).isVisible())
})

test('switching tools keeps image style and text scales with the canvas', async t => {
    const page = await editor(t)
    await importTile(page)
    await page.getByLabel('Opacity').fill('42')
    await page.getByRole('button', {name: 'Text', exact: true}).click()
    await page.locator('#id-canvas').click({position: {x: 420, y: 230}})
    await page.locator('#id-text').fill('Zoom')
    await choose(page, 'Font family', 'Arial')
    await page.getByLabel('Font size', {exact: true}).fill('30')
    const fullSize = await page.locator('#id-text').boundingBox()
    await setZoom(page, 50)
    const center = await page.locator('.center').boundingBox()
    const footer = await page.locator('footer').boundingBox()
    const text = await page.locator('#id-text').boundingBox()
    assert.ok(Math.abs(text.width - fullSize.width / 2) <= 1)
    assert.equal(await page.locator('#id-text').evaluate(input => input.dataset.font), '30px Arial')
    assert.equal(await page.locator('#id-text').evaluate(input => input.style.fontFamily), 'Arial')
    const x = center.x + center.width / 2
    const y = (center.y + footer.y) / 2
    assert.ok(Math.abs(text.x - (420 + x) / 2) <= 1)
    assert.ok(Math.abs(text.y + text.height / 2 - (230 + y) / 2) <= 1)
    await page.locator('#id-canvas').click({position: {x: 740, y: 470}})
    await page.getByRole('button', {name: 'Select', exact: true}).click()
    await page.locator('.canvas-objects button').filter({hasText: 'tile.png'}).press('Space')
    assert.equal(await page.getByLabel('Opacity').inputValue(), '42')
    assert.equal(await page.locator('.tools [aria-pressed=true]').count(), 1)
})

test('HiDPI export defaults to the display scale and respects the saved setting', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    for (const scale of [2, 1]) {
        if (scale === 1) {
            await page.evaluate(() => localStorage.setItem('HIDPI_CANVAS_ENABLED', JSON.stringify({value: 'false'})))
            await page.reload()
            await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
            await command(page, 'Clear')
        }

        await drawShape(page, 'Rectangle', [350, 190], [510, 320])
        const png = await exportPanel(page)
        assert.equal(png.readUInt32BE(16), 200 * scale)
        assert.equal(png.readUInt32BE(20), 170 * scale)
        const [pixel] = await readPixels(page, png, [[50 * scale, 20 * scale]])
        assert.deepEqual(pixel, [30, 30, 30, 255])
    }
})

test('a drop on the board and the picker produce independently styled image layers', async t => {
    const page = await editor(t)
    await importTile(page)
    const buffer = await readFile('test/fixtures/tile.png')
    const width = buffer.readUInt32BE(16)
    const original = await exportPanel(page)
    assert.equal(original.readUInt32BE(16), width + 40)
    await page.locator('#id-canvas').evaluate((canvas, data) => {
        const bytes = Uint8Array.from(atob(data), value => value.charCodeAt(0))
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([bytes], 'dropped.png', {type: 'image/png'}))
        const box = canvas.getBoundingClientRect()
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2}))
    }, buffer.toString('base64'))

    const rows = page.locator('.canvas-objects button')
    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['dropped.png', 'tile.png'])
    assert.equal(await page.getByLabel('Line widths').locator('[aria-pressed=true]').count(), 0)
    const {layers: [dropped, picked]} = await boardPanel(page)
    assert.deepEqual([dropped.x, dropped.y], [640, 360])
    assert.notDeepEqual([dropped.x, dropped.y], [picked.x, picked.y])
    assert.equal((await exportPanel(page)).readUInt32BE(16), width + 40 + Math.abs(picked.x - dropped.x))
    await setWidth(page, 4)
    await rows.last().press('Space')
    assert.equal(await page.getByLabel('Line widths').locator('[aria-pressed=true]').count(), 0)
    await rows.first().press('Space')
    assert.equal(await page.getByRole('button', {name: '4 px'}).getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Delete')
    await rows.nth(1).waitFor({state: 'detached'})
    assert.deepEqual(await exportPanel(page), original)
})

test('reload restores editable layers, pen strokes and grid without prompting', async t => {
    const page = await editor(t)
    const dialogs = []
    page.on('dialog', dialog => {
        dialogs.push(dialog.type())
        dialog.accept()
    })

    await setGrid(page, 'Dots')
    await overlapImages(page)
    await page.locator('.canvas-objects button').last().press('Space')
    await page.getByRole('button', {name: 'Bring forward'}).click()
    await drawShape(page, 'Rectangle', [560, 230], [645, 300])
    await page.getByTitle('Pen', {exact: true}).click()
    await dragOnCanvas(page, [480, 335], [535, 335], 10)
    await page.getByTitle('Text', {exact: true}).click()
    await page.locator('#id-canvas').click({position: {x: 455, y: 385}})
    await page.locator('#id-text').fill('Draft')
    await page.reload()
    await page.locator('.canvas-objects button').nth(4).waitFor()
    assert.deepEqual(dialogs, [])
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'true')
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Draft', 'Pen stroke', 'Rectangle', 'blue.png', 'green.png'])
    assert.deepEqual(await overlapPixel(page), [0, 0, 255, 255])
    const ink = await page.locator('#id-canvas').evaluate(canvas => canvas.getContext('2d').getImageData(512, 335, 1, 1).data[3])
    assert.ok(ink > 0)
    assert.equal((await boardPanel(page)).layers[2].w, 85)
    await command(page, 'Clear')
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
})

test('settings keep actions visible and only offer local export preferences', async t => {
    const page = await editor(t)
    await command(page, 'Settings')
    const dialog = page.getByRole('dialog', {name: 'Settings'})
    assert.deepEqual(await dialog.locator('.setting-row label').allTextContents(), ['Resolution'])
    for (const [width, height] of [[760, 280], [320, 570]]) {
        await page.setViewportSize({width, height})
        const box = await dialog.getByRole('button', {name: 'Save'}).boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)
    }

    await dialog.getByRole('button', {name: 'Save'}).click()
    await dialog.waitFor({state: 'detached'})
})

test('a failed settings save preserves the previous resolution and leaves the dialog open', async t => {
    const page = await editor(t)
    await command(page, 'Settings')
    const mode = page.getByRole('combobox', {name: 'Resolution'})
    await choose(page, 'Resolution', 'false')
    await page.evaluate(() => {
        const set = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
            if (key === 'HIDPI_CANVAS_ENABLED') {
                throw new DOMException('Quota reached', 'QuotaExceededError')
            }

            return set.call(this, key, value)
        }
    })

    await page.getByRole('button', {name: 'Save'}).click()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('HIDPI_CANVAS_ENABLED')), null)
    await page.getByRole('button', {name: 'Close'}).click()
    await command(page, 'Settings')
    assert.equal(await mode.getAttribute('value'), 'true')
})

test('releasing a lower layer over another keeps the dragged layer selected', async t => {
    const page = await editor(t)
    await overlapImages(page)
    await dragOnCanvas(page, [332, 220], [370, 220])
    assert.deepEqual(await overlapPixel(page), [0, 128, 0, 255])
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'blue.png')
    assert.equal((await boardPanel(page)).layers[1].x, 358)
    await page.keyboard.press('Delete')
    await page.getByRole('button', {name: 'blue.png'}).waitFor({state: 'detached'})
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['green.png'])
})

test('a rectangle handle keeps its original anchor across both axes', async t => {
    const page = await editor(t)
    await drawShape(page, 'Rectangle', [400, 250], [500, 310])
    await dragOnCanvas(page, [400, 250], [560, 360])
    const [{x, y, w, h}] = (await boardPanel(page)).layers
    assert.deepEqual([x, y, w, h], [500, 310, 60, 50])
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('single clicks and two-point pen strokes leave separate marks', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await page.getByTitle('Pen', {exact: true}).click()
    await setWidth(page, 4)
    await canvas.click({position: {x: 360, y: 230}})
    await dragOnCanvas(page, [440, 230], [480, 230], 1)
    const alpha = await canvas.evaluate(async element => {
        await new Promise(requestAnimationFrame)
        const context = element.getContext('2d')
        return [360, 400, 460].map(x => context.getImageData(x, 230, 1, 1).data[3])
    })

    assert.deepEqual(alpha, [255, 0, 255])
})

test('long strokes have precise hit targets and independent endpoints', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    for (const tool of ['Line', 'Arrow']) {
        await drawShape(page, tool, [360, 250], [760, 250])
        await dragOnCanvas(page, [760, 250], [760, 350])
        await page.getByTitle('Select', {exact: true}).click()
        await canvas.click({position: {x: 560, y: 308}})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
        await canvas.click({position: {x: 560, y: 300}})
        await page.getByRole('button', {name: tool, exact: true, pressed: true}).waitFor()
        await command(page, 'Clear')
    }
})

test('marquee selection groups layers, moves them together and restores the group', async t => {
    const page = await editor(t)
    await drawShape(page, 'Rectangle', [380, 220], [460, 270])
    await drawShape(page, 'Ellipse', [510, 220], [590, 270])
    await drawShape(page, 'Line', [670, 240], [750, 250])
    await page.getByRole('button', {name: 'Select', exact: true}).click()
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    const canvas = page.locator('#id-canvas')
    await dragOnCanvas(page, [620, 300], [360, 195])
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.keyboard.press('Control+g')
    const ungroup = page.getByRole('button', {name: 'Ungroup', exact: true})
    assert.ok(await ungroup.isEnabled())
    await dragOnCanvas(page, [400, 235], [440, 265])
    await page.reload()
    await page.locator('.canvas-objects button').first().waitFor()
    await canvas.click({position: {x: 420, y: 265}})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await ungroup.click()
    await canvas.click({position: {x: 770, y: 370}})
    const row = name => page.locator('.canvas-objects').getByRole('button', {name, exact: true})
    const [, ellipse, rectangle] = (await boardPanel(page)).layers
    assert.deepEqual([ellipse.x, ellipse.y], [550, 250])
    assert.deepEqual([rectangle.x, rectangle.y], [420, 250])
    await row('Rectangle').press('Space')
    await row('Ellipse').press('Shift+Space')
    assert.equal(await selected.count(), 2)
    await page.getByRole('button', {name: 'Group', exact: true}).click()
    await page.keyboard.press('Control+Shift+g')
    await canvas.click({position: {x: 420, y: 265}, modifiers: ['Shift']})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
    await canvas.click({position: {x: 420, y: 265}, modifiers: ['Shift']})
    await page.keyboard.press('Delete')
    await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Line'])
})

test('saving resolution updates the current canvas and the PNG preview scale without a reload', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await drawShape(page, 'Rectangle', [360, 200], [470, 275])
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await setZoom(page, 80)
    let navigations = 0
    page.on('framenavigated', () => navigations++)
    for (const [value, scale] of [['false', 1], ['true', 2]]) {
        await command(page, 'Settings')
        await choose(page, 'Resolution', value)
        assert.doesNotMatch(await page.getByRole('dialog').innerText(), /reload/i)
        await page.getByRole('button', {name: 'Save', exact: true}).click()
        assert.equal(await page.locator('#id-canvas').evaluate(el => el.width / el.clientWidth), scale)
        const png = await exportPanel(page)
        assert.equal(png.readUInt32BE(16), 150 * scale)
        assert.equal(png.readUInt32BE(20), 115 * scale)
        assert.equal(await zoomPercent(page), '80')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 1)
    }

    assert.equal(navigations, 0)
})

test('a bad drop leaves the editor usable and keeps the valid image', async t => {
    const page = await editor(t)
    await page.evaluate(async () => {
        const dataTransfer = new DataTransfer()
        const canvas = document.createElement('canvas')
        const blob = await new Promise(resolve => canvas.toBlob(resolve))
        dataTransfer.items.add(new File(['broken'], 'broken.png', {type: 'image/png'}))
        dataTransfer.items.add(new File([blob], 'photo.png', {type: 'image/png'}))
        document.querySelector('#id-canvas').dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 320, clientY: 170}))
    })

    await page.locator('#app[aria-busy=true]').waitFor({state: 'hidden'})
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['photo.png'])
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
})

test('a high-resolution minimap keeps its size across frames without a second overview', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await drawShape(page, 'Rectangle', [360, 200], [470, 275])
    assert.equal(await page.locator('.canvas-panel').count(), 0)
    await page.getByRole('button', {name: 'Minimap', exact: true}).click()
    const size = await page.locator('.minimap canvas').evaluate(async canvas => {
        for (let i = 0; i < 8; i++) {
            await new Promise(requestAnimationFrame)
        }

        return [canvas.width, canvas.height]
    })

    assert.deepEqual(size, [400, 280])
})

test('clipboard import accepts an image followed by a text item', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        navigator.clipboard.read = async () => [
            {types: ['image/png'], getType: () => new Promise(resolve => document.createElement('canvas').toBlob(resolve))},
            {types: ['text/plain']},
        ]
    })

    await command(page, 'Paste image')
    await page.locator('.canvas-objects button').waitFor()
    assert.match(await page.locator('.canvas-objects button').innerText(), /^clipboard_.+\.png$/)
    assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
})

test('copy reports a rejected clipboard write and releases the editor', async t => {
    const page = await editor(t)
    await drawShape(page, 'Rectangle', [360, 200], [470, 275])
    await page.evaluate(() => {
        navigator.clipboard.write = async () => {
            throw new Error('Access denied')
        }
    })

    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Copy PNG'}).click()
    await dialog.getByText(/Could not copy the image/).waitFor()
    assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled())
    await page.keyboard.press('Escape')
    await dialog.waitFor({state: 'hidden'})
    assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
    assert.equal(await page.getByText('Image copied').count(), 0)
    await page.keyboard.press('Delete')
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
})

test('a canvas drop and a drawn rectangle survive PNG export', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await canvas.evaluate(async target => {
        const tile = document.createElement('canvas')
        tile.width = tile.height = 48
        const context = tile.getContext('2d')
        context.fillStyle = '#0088ff'
        context.fillRect(0, 0, 48, 48)
        const file = new File([await new Promise(resolve => tile.toBlob(resolve))], 'tile.png', {type: 'image/png'})
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(file)
        const box = target.getBoundingClientRect()
        target.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 320, clientY: box.top + 170}))
    })

    await page.getByText('Image imported').waitFor()
    await page.click('[data-shape=rect]')
    await dragOnCanvas(page, [400, 210], [480, 270], 8)
    const download = await saveCanvasPng(page)
    assert.equal(download.suggestedFilename(), 'Whiteboard.png')
    const pixels = await readPixels(page, await readFile(await download.path()), [[40, 40], [140, 60]])
    assert.deepEqual(pixels, [[0, 136, 255, 255], [30, 30, 30, 255]])
})
