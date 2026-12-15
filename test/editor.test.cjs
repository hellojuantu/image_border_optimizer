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

async function overlapImages(page, topColor = 'green', centerX = 390) {
    await page.locator('#id-canvas').evaluate(async (canvas, topColor) => {
        const tile = document.createElement('canvas')
        tile.width = tile.height = 100
        const context = tile.getContext('2d')
        const dataTransfer = new DataTransfer()
        for (const color of ['blue', topColor]) {
            context.fillStyle = color
            context.fillRect(0, 0, 100, 100)
            const blob = await new Promise(resolve => tile.toBlob(resolve))
            dataTransfer.items.add(new File([blob], color + '.png', {type: 'image/png'}))
        }

        const box = canvas.getBoundingClientRect()
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 445, clientY: box.top + 220}))
    }, topColor)

    await page.getByText('2 images imported').waitFor()
    await page.keyboard.press('Escape')
    await dragOnCanvas(page, [520, 220], [centerX, 240])
}

async function overlapPixel(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(370, 220, 1, 1).data)
    })
}

for (const {top, centerX} of cartesian({
    top: [
        {name: 'green', rgba: [0, 128, 0, 255]},
        {name: 'red', rgba: [255, 0, 0, 255]},
    ],
    centerX: [390, 405],
})) {
    test(`selecting a lower layer keeps the top image visible and hit-testable [${top.name}, x=${centerX}]`, async t => {
        const page = await editor(t)
        await overlapImages(page, top.name, centerX)
        const canvas = page.locator('#id-canvas')
        assert.deepEqual(await overlapPixel(page), top.rgba)
        await canvas.click({position: {x: 332, y: 220}})
        await page.waitForFunction(() => document.querySelector('#id-canvas').getContext('2d').getImageData(320, 170, 1, 1).data[2] > 150)
        assert.deepEqual(await overlapPixel(page), top.rgba)
        const selected = page.locator('.canvas-objects [aria-pressed=true]')
        assert.equal(await selected.innerText(), 'blue.png')
        await canvas.click({position: {x: 370, y: 220}})
        await page.getByRole('button', {name: top.name + '.png', pressed: true}).waitFor()
    })

    test(`layer controls change the exported order [${top.name}, x=${centerX}]`, async t => {
        const page = await editor(t)
        await overlapImages(page, top.name, centerX)
        const layers = page.locator('.canvas-objects button')
        assert.deepEqual(await layers.allInnerTexts(), [top.name + '.png', 'blue.png'])
        await layers.last().press('Space')
        await page.getByRole('button', {name: 'Bring forward'}).click()
        assert.deepEqual(await layers.allInnerTexts(), ['blue.png', top.name + '.png'])
        await page.getByRole('button', {name: 'Bring forward'}).click()
        assert.deepEqual(await layers.allInnerTexts(), ['blue.png', top.name + '.png'])
        const [pixel] = await readPixels(page, await exportPanel(page), [[70, 70]])
        assert.deepEqual(pixel, [0, 0, 255, 255])
        await page.getByRole('button', {name: 'Send backward'}).click()
        assert.deepEqual(await layers.allInnerTexts(), [top.name + '.png', 'blue.png'])
        await command(page, 'Clear')
        assert.equal(await layers.count(), 0)
    })
}

for (const {tool, revision} of cartesian({tool: ['Rectangle', 'Ellipse'], revision: ['Revised', 'A longer revision']})) {
    test(`editing text keeps its position behind a newer shape [${tool}, ${revision}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const entry = page.locator('#id-text')
        await page.getByTitle('Text', {exact: true}).click()
        await canvas.click({position: {x: 400, y: 210}})
        await entry.fill('Original')
        await canvas.click({position: {x: 500, y: 350}})
        await page.getByTitle(tool, {exact: true}).click()
        await dragOnCanvas(page, [590, 230], [640, 290])
        const layers = page.locator('.canvas-objects button')
        assert.deepEqual(await layers.allInnerTexts(), [tool, 'Original'])
        await page.getByTitle('Select', {exact: true}).click()
        await canvas.dblclick({position: {x: 412, y: 220}})
        await entry.fill(revision)
        await canvas.click({position: {x: 500, y: 350}})
        assert.deepEqual(await layers.allInnerTexts(), [tool, revision])
    })
}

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

for (const {tool, size} of cartesian({tool: ['Rectangle', 'Ellipse'], size: [[360, 240], [240, 360]]})) {
    test(`a resized image layer survives deleting and restoring a neighbor [${tool}, ${size.join('x')}]`, async t => {
        const page = await editor(t)
        await resizeTile(page, ...size)
        await zoomAction(page, 'Zoom to fit')
        await drawShape(page, tool, [560, 290], [670, 340])
        await page.keyboard.press('Delete')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [tool, 'tile.png'])
        const [, image] = (await boardPanel(page)).layers
        assert.deepEqual([image.w, image.h], size)
    })
}

for (const {scene, grid} of cartesian({scene: ['empty', 'rectangle'], grid: ['Dots', 'Off']})) {
    test(`a settled editor stops repainting and redraws after a property change [${scene}, ${grid}]`, async t => {
        const page = await editor(t)
        if (scene === 'rectangle') {
            await drawShape(page, 'Rectangle', [360, 200], [470, 275])
        }

        if (grid === 'Off') {
            await setGrid(page, 'Dots')
        }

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
        await setGrid(page, grid)
        await page.waitForFunction(enabled => window.clears > 0 && document.querySelector('#id-canvas-wrapper').classList.contains('grid') === enabled, grid === 'Dots')
    })
}

for (const {width, size} of cartesian({width: [1440, 1201, 1024, 931, 840, 701], size: [[1000, 800], [800, 1000]]})) {
    test(`image properties align below their labels and Fit keeps the image in view [${width}px, ${size.join('x')}]`, async t => {
        const page = await editor(t)
        await resizeTile(page, ...size)
        const [image] = (await boardPanel(page)).layers
        assert.deepEqual([image.w, image.h], size)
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
        assert.ok(zoom > 0 && image.w * zoom <= bounds.width && image.h * zoom <= bounds.height)
        assert.ok(await page.locator('.toolbar').evaluate(bar => bar.scrollWidth <= innerWidth))

        await page.setViewportSize({width: 390, height: 700})
        await page.getByRole('button', {name: 'Fit', exact: true}).click()
        assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.ok(await page.locator('#file-menu').getByRole('link', {name: 'GitHub', exact: true}).isVisible())
    })
}

for (const {opacity, fontSize} of cartesian({opacity: ['42', '1'], fontSize: ['30', '16']})) {
    test(`switching tools keeps image style and text scales with the canvas [${opacity}%, ${fontSize}px]`, async t => {
        const page = await editor(t)
        await importTile(page)
        await page.getByLabel('Opacity').fill(opacity)
        await page.getByRole('button', {name: 'Text', exact: true}).click()
        await page.locator('#id-canvas').click({position: {x: 420, y: 230}})
        await page.locator('#id-text').fill('Zoom')
        await choose(page, 'Font family', 'Arial')
        await page.getByLabel('Font size', {exact: true}).fill(fontSize)
        const fullSize = await page.locator('#id-text').boundingBox()
        await setZoom(page, 50)
        const center = await page.locator('.center').boundingBox()
        const footer = await page.locator('footer').boundingBox()
        const text = await page.locator('#id-text').boundingBox()
        assert.ok(Math.abs(text.width - fullSize.width / 2) <= 1)
        assert.equal(await page.locator('#id-text').evaluate(input => input.dataset.font), fontSize + 'px Arial')
        assert.equal(await page.locator('#id-text').evaluate(input => input.style.fontFamily), 'Arial')
        const x = center.x + center.width / 2
        const y = (center.y + footer.y) / 2
        assert.ok(Math.abs(text.x - (420 + x) / 2) <= 1)
        assert.ok(Math.abs(text.y + text.height / 2 - (230 + y) / 2) <= 1)
        await page.locator('#id-canvas').click({position: {x: 740, y: 470}})
        await page.getByRole('button', {name: 'Select', exact: true}).click()
        await page.locator('.canvas-objects button').filter({hasText: 'tile.png'}).press('Space')
        assert.equal(await page.getByLabel('Opacity').inputValue(), opacity)
        assert.equal(await page.locator('.tools [aria-pressed=true]').count(), 1)
    })
}

for (const {deviceScaleFactor, width} of cartesian({deviceScaleFactor: [2, 3], width: [160, 161]})) {
    test(`HiDPI export defaults to the display scale and respects the saved setting [${deviceScaleFactor}×, ${width}px]`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor})
        t.after(() => page.close())
        await page.goto('file://' + path.resolve('dist/index.html'))
        for (const scale of [deviceScaleFactor, 1]) {
            if (scale === 1) {
                await page.evaluate(() => localStorage.setItem('HIDPI_CANVAS_ENABLED', JSON.stringify({value: 'false'})))
                await page.reload()
                await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
                await command(page, 'Clear')
            }

            await drawShape(page, 'Rectangle', [350, 190], [350 + width, 320])
            const png = await exportPanel(page)
            assert.equal(png.readUInt32BE(16), (width + 40) * scale)
            assert.equal(png.readUInt32BE(20), 170 * scale)
            const [pixel] = await readPixels(page, png, [[50 * scale, 20 * scale]])
            assert.deepEqual(pixel, [30, 30, 30, 255])
        }
    })
}

for (const {offsetX, border} of cartesian({offsetX: [0, 120], border: [4, 1]})) {
    test(`a drop on the board and the picker produce independently styled image layers [dx=${offsetX}, ${border}px]`, async t => {
        const page = await editor(t)
        await importTile(page)
        const buffer = await readFile('test/fixtures/tile.png')
        const width = buffer.readUInt32BE(16)
        const original = await exportPanel(page)
        assert.equal(original.readUInt32BE(16), width + 40)
        await page.locator('#id-canvas').evaluate((canvas, {data, offsetX}) => {
            const bytes = Uint8Array.from(atob(data), value => value.charCodeAt(0))
            const dataTransfer = new DataTransfer()
            dataTransfer.items.add(new File([bytes], 'dropped.png', {type: 'image/png'}))
            const box = canvas.getBoundingClientRect()
            canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, bubbles: true, clientX: box.x + box.width / 2 + offsetX, clientY: box.y + box.height / 2}))
        }, {data: buffer.toString('base64'), offsetX})

        const rows = page.locator('.canvas-objects button')
        await rows.nth(1).waitFor()
        assert.deepEqual(await rows.allInnerTexts(), ['dropped.png', 'tile.png'])
        assert.equal(await page.getByLabel('Line widths').locator('[aria-pressed=true]').count(), 0)
        const {layers: [dropped, picked]} = await boardPanel(page)
        assert.deepEqual([dropped.x, dropped.y], [640 + offsetX, 360])
        assert.notDeepEqual([dropped.x, dropped.y], [picked.x, picked.y])
        assert.equal((await exportPanel(page)).readUInt32BE(16), width + 40 + Math.abs(picked.x - dropped.x))
        await setWidth(page, border)
        await rows.last().press('Space')
        assert.equal(await page.getByLabel('Line widths').locator('[aria-pressed=true]').count(), 0)
        await rows.first().press('Space')
        assert.equal(await page.getByRole('button', {name: border + ' px'}).getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Delete')
        await rows.nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await exportPanel(page), original)
    })
}

for (const {tool, strokeY} of cartesian({tool: ['Rectangle', 'Ellipse'], strokeY: [335, 315]})) {
    test(`reload restores editable layers, pen strokes and grid without prompting [${tool}, y=${strokeY}]`, async t => {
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
        await drawShape(page, tool, [560, 230], [645, 300])
        await page.getByTitle('Pen', {exact: true}).click()
        await dragOnCanvas(page, [480, strokeY], [535, strokeY], 10)
        await page.getByTitle('Text', {exact: true}).click()
        await page.locator('#id-canvas').click({position: {x: 455, y: 385}})
        await page.locator('#id-text').fill('Draft')
        await page.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', {cancelable: true})))
        await page.reload()
        await page.locator('.canvas-objects button').nth(4).waitFor()
        assert.deepEqual(dialogs, [])
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'true')
        await page.keyboard.press('Escape')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Draft', 'Pen stroke', tool, 'blue.png', 'green.png'])
        assert.deepEqual(await overlapPixel(page), [0, 0, 255, 255])
        const ink = await page.locator('#id-canvas').evaluate((canvas, y) => canvas.getContext('2d').getImageData(512, y, 1, 1).data[3], strokeY)
        assert.ok(ink > 0)
        assert.equal((await boardPanel(page)).layers[2].w, 85)
        await command(page, 'Clear')
        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {width, height} of cartesian({width: [760, 320], height: [280, 570]})) {
    test(`settings keep actions visible and only offer local export preferences [${width}×${height}]`, async t => {
        const page = await editor(t)
        await command(page, 'Settings')
        const dialog = page.getByRole('dialog', {name: 'Settings'})
        assert.deepEqual(await dialog.locator('.setting-row label').allTextContents(), ['Resolution'])
        await page.setViewportSize({width, height})
        const box = await dialog.getByRole('button', {name: 'Save'}).boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)

        await dialog.getByRole('button', {name: 'Save'}).click()
        await dialog.waitFor({state: 'detached'})
    })
}

for (const {resolution, failure} of cartesian({
    resolution: [
        {previous: 'true', next: 'false', stored: null},
        {previous: 'false', next: 'true', stored: JSON.stringify({value: 'false'})},
    ],
    failure: [
        {message: 'Quota reached', name: 'QuotaExceededError'},
        {message: 'Storage blocked', name: 'SecurityError'},
    ],
})) {
    test(`a failed settings save preserves the previous resolution and leaves the dialog open [${resolution.previous}, ${failure.name}]`, async t => {
        const page = await editor(t)
        if (resolution.stored) {
            await page.evaluate(value => localStorage.setItem('HIDPI_CANVAS_ENABLED', value), resolution.stored)
            await page.reload()
            await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        }

        await command(page, 'Settings')
        const mode = page.getByRole('combobox', {name: 'Resolution'})
        await choose(page, 'Resolution', resolution.next)
        await page.evaluate(({message, name}) => {
            const set = Storage.prototype.setItem
            Storage.prototype.setItem = function (key, value) {
                if (key === 'HIDPI_CANVAS_ENABLED') {
                    throw new DOMException(message, name)
                }

                return set.call(this, key, value)
            }
        }, failure)

        await page.getByRole('button', {name: 'Save'}).click()
        await page.getByRole('alert').waitFor()
        assert.equal(await page.evaluate(() => localStorage.getItem('HIDPI_CANVAS_ENABLED')), resolution.stored)
        await page.getByRole('button', {name: 'Close'}).click()
        await command(page, 'Settings')
        assert.equal(await mode.getAttribute('value'), resolution.previous)
    })
}

for (const {x, y} of cartesian({x: [370, 364], y: [220, 240]})) {
    test(`releasing a lower layer over another keeps the dragged layer selected [x=${x}, y=${y}]`, async t => {
        const page = await editor(t)
        await overlapImages(page)
        await dragOnCanvas(page, [332, 220], [x, y])
        assert.deepEqual(await overlapPixel(page), [0, 128, 0, 255])
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'blue.png')
        const [, dragged] = (await boardPanel(page)).layers
        assert.deepEqual([dragged.x, dragged.y], [x - 12, y - 50])
        await page.keyboard.press('Delete')
        await page.getByRole('button', {name: 'blue.png'}).waitFor({state: 'detached'})
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['green.png'])
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: [{from: 400, to: 560, left: 500}, {from: 500, to: 340, left: 340}],
    vertical: [{from: 250, to: 360, top: 310}, {from: 310, to: 200, top: 200}],
})) {
    test(`a rectangle handle keeps its original anchor across both axes [x=${horizontal.from}, y=${vertical.from}]`, async t => {
        const page = await editor(t)
        await drawShape(page, 'Rectangle', [400, 250], [500, 310])
        await dragOnCanvas(page, [horizontal.from, vertical.from], [horizontal.to, vertical.to])
        const [{x, y, w, h}] = (await boardPanel(page)).layers
        assert.deepEqual([x, y, w, h], [horizontal.left, vertical.top, 60, 50])
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })
}

for (const {gap, direction} of cartesian({gap: [80, 16], direction: ['horizontal', 'vertical']})) {
    test(`single clicks and two-point pen strokes leave separate marks [${gap}px, ${direction}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await page.getByTitle('Pen', {exact: true}).click()
        await setWidth(page, 4)
        await canvas.click({position: {x: 360, y: 230}})
        const start = 360 + gap
        const end = direction === 'horizontal' ? [start + 40, 230] : [start, 270]
        await dragOnCanvas(page, [start, 230], end, 1)
        const midpoint = [(start + end[0]) / 2, (230 + end[1]) / 2]
        const alpha = await canvas.evaluate(async (element, points) => {
            await new Promise(requestAnimationFrame)
            const context = element.getContext('2d')
            return points.map(([x, y]) => context.getImageData(x, y, 1, 1).data[3])
        }, [[360, 230], [360 + gap / 2, 230], midpoint])

        assert.deepEqual(alpha, [255, 0, 255])
    })
}

for (const {tool, endpointX} of cartesian({tool: ['Line', 'Arrow'], endpointX: [760, 360]})) {
    test(`long strokes have precise hit targets and independent endpoints [${tool}, x=${endpointX}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await drawShape(page, tool, [360, 250], [760, 250])
        await dragOnCanvas(page, [endpointX, 250], [endpointX, 350])
        await page.getByTitle('Select', {exact: true}).click()
        await canvas.click({position: {x: 560, y: 308}})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
        await canvas.click({position: {x: 560, y: 300}})
        await page.getByRole('button', {name: tool, exact: true, pressed: true}).waitFor()
        await command(page, 'Clear')
    })
}

for (const {marquee, move} of cartesian({
    marquee: [
        {from: [620, 300], to: [360, 195]},
        {from: [360, 195], to: [620, 300]},
    ],
    move: [{dx: 40, dy: 30}, {dx: 100, dy: 90}],
})) {
    test(`marquee selection groups layers, moves them together and restores the group [from ${marquee.from}, move ${move.dx},${move.dy}]`, async t => {
        const page = await editor(t)
        await drawShape(page, 'Rectangle', [380, 220], [460, 270])
        await drawShape(page, 'Ellipse', [510, 220], [590, 270])
        await drawShape(page, 'Line', [670, 240], [750, 250])
        await page.getByRole('button', {name: 'Select', exact: true}).click()
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const canvas = page.locator('#id-canvas')
        await dragOnCanvas(page, marquee.from, marquee.to)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await page.keyboard.press('Control+g')
        const ungroup = page.getByRole('button', {name: 'Ungroup', exact: true})
        assert.ok(await ungroup.isEnabled())
        const {dx, dy} = move
        const position = {x: 380 + dx, y: 235 + dy}
        await dragOnCanvas(page, [400, 235], [400 + dx, 235 + dy])
        await page.reload()
        await page.locator('.canvas-objects button').first().waitFor()
        await canvas.click({position})
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await ungroup.click()
        await canvas.click({position: {x: 770, y: 370}})
        const row = name => page.locator('.canvas-objects').getByRole('button', {name, exact: true})
        const [, ellipse, rectangle] = (await boardPanel(page)).layers
        assert.deepEqual([ellipse.x, ellipse.y], [510 + dx, 220 + dy])
        assert.deepEqual([rectangle.x, rectangle.y], [380 + dx, 220 + dy])
        await row('Rectangle').press('Space')
        await row('Ellipse').press('Shift+Space')
        assert.equal(await selected.count(), 2)
        await page.getByRole('button', {name: 'Group', exact: true}).click()
        await page.keyboard.press('Control+Shift+g')
        await canvas.click({position, modifiers: ['Shift']})
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
        await canvas.click({position, modifiers: ['Shift']})
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Line'])
    })
}

for (const {display, fixed, pan} of cartesian({
    display: [{from: 1, to: 2}, {from: 2, to: 1.25}],
    fixed: [false, true],
    pan: [false, true],
})) {
    test(`changing display density without resizing updates the bitmap and PNG [${display.from}→${display.to}, fixed=${fixed}, pan=${pan}]`, async t => {
        const viewport = {width: 1280, height: 720}
        const useFixed = () => localStorage.setItem('HIDPI_CANVAS_ENABLED', JSON.stringify({value: 'false'}))
        const page = await editor(t, fixed ? useFixed : null, {viewport, deviceScaleFactor: display.from})
        await drawShape(page, 'Rectangle', [360, 200], [470, 275])
        const client = await page.context().newCDPSession(page)
        await client.send('Emulation.setDeviceMetricsOverride', {...viewport, deviceScaleFactor: display.to, mobile: false})
        const scale = fixed ? 1 : display.to
        const canvas = page.locator('#id-canvas')
        const dimensions = () => canvas.evaluate(node => [node.clientWidth, node.clientHeight, node.width, node.height])
        const expected = [viewport.width, viewport.height, viewport.width * scale, viewport.height * scale]
        if (pan) {
            await canvas.dispatchEvent('wheel', {deltaX: 8})
            await page.evaluate(() => new Promise(requestAnimationFrame))
            assert.deepEqual(await dimensions(), expected)
        }

        const png = await exportPanel(page)
        assert.deepEqual(await dimensions(), expected)
        assert.equal(png.readUInt32BE(16), Math.ceil(150 * scale))
        assert.equal(png.readUInt32BE(20), Math.ceil(115 * scale))
    })
}

for (const {ratio, frame} of cartesian({
    ratio: [1.5625, 1.5626],
    frame: [
        {zoom: 100, end: [480, 272], width: 160, height: 112},
        {zoom: 5, end: [614, 454], width: 5120, height: 5120},
    ],
})) {
    test(`fractional display scale preserves the PNG size and pixel limit [${ratio}×, ${frame.width}px]`, async t => {
        const page = await editor(t, null, {deviceScaleFactor: ratio})
        await setZoom(page, frame.zoom)
        await drawShape(page, 'Rectangle', [360, 200], frame.end)
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const width = Math.ceil(frame.width * ratio)
        const height = Math.ceil(frame.height * ratio)
        assert.equal(await dialog.getByRole('status').textContent(), `${width} × ${height} px`)
        assert.equal(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled(), width * height <= 64000000)
        assert.ok(await dialog.getByRole('button', {name: ratio + '×', pressed: true, exact: true}).isVisible())
    })
}

for (const {deviceScaleFactor, zoom} of cartesian({deviceScaleFactor: [2, 3], zoom: [80, 125]})) {
    test(`saving resolution updates the current canvas and the PNG preview scale without a reload [${deviceScaleFactor}×, ${zoom}%]`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor})
        t.after(() => page.close())
        await page.goto('file://' + path.resolve('dist/index.html'))
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await drawShape(page, 'Rectangle', [360, 200], [470, 275])
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await setZoom(page, zoom)
        let navigations = 0
        page.on('framenavigated', () => navigations++)
        for (const [value, scale] of [['false', 1], ['true', deviceScaleFactor]]) {
            await command(page, 'Settings')
            await choose(page, 'Resolution', value)
            assert.doesNotMatch(await page.getByRole('dialog').innerText(), /reload/i)
            await page.getByRole('button', {name: 'Save', exact: true}).click()
            assert.equal(await page.locator('#id-canvas').evaluate(el => el.width / el.clientWidth), scale)
            const png = await exportPanel(page)
            assert.equal(png.readUInt32BE(16), 150 * scale)
            assert.equal(png.readUInt32BE(20), 115 * scale)
            assert.equal(await zoomPercent(page), String(zoom))
            assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 1)
        }

        assert.equal(navigations, 0)
    })
}

for (const {invalid, order} of cartesian({invalid: ['broken', 'oversized'], order: ['invalid first', 'valid first']})) {
    test(`a bad drop leaves the editor usable and keeps the valid image [${invalid}, ${order}]`, async t => {
        const page = await editor(t)
        await page.evaluate(async ({invalid, order}) => {
            const dataTransfer = new DataTransfer()
            const canvas = document.createElement('canvas')
            const blob = await new Promise(resolve => canvas.toBlob(resolve))
            const contents = invalid === 'broken' ? 'broken' : new Uint8Array(3 * 1024 * 1024 + 1)
            const bad = new File([contents], invalid + '.png', {type: 'image/png'})
            const good = new File([blob], 'photo.png', {type: 'image/png'})
            const files = order === 'invalid first' ? [bad, good] : [good, bad]
            for (const file of files) {
                dataTransfer.items.add(file)
            }

            document.querySelector('#id-canvas').dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 320, clientY: 170}))
        }, {invalid, order})

        await page.locator('#app[aria-busy=true]').waitFor({state: 'hidden'})
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['photo.png'])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {deviceScaleFactor, layout} of cartesian({
    deviceScaleFactor: [2, 3],
    layout: [{width: 1280, mapWidth: 200}, {width: 930, mapWidth: 188}],
})) {
    test(`a high-resolution minimap keeps its size across frames without a second overview [${deviceScaleFactor}×, ${layout.width}px]`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor, viewport: {width: layout.width, height: 720}})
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

        assert.deepEqual(size, [layout.mapWidth * deviceScaleFactor, 140 * deviceScaleFactor])
    })
}

for (const {imageType, textType} of cartesian({imageType: ['image/png', 'image/jpeg'], textType: ['text/plain', 'text/html']})) {
    test(`clipboard import accepts an image followed by a text item [${imageType}, ${textType}]`, async t => {
        const page = await editor(t)
        await page.evaluate(({imageType, textType}) => {
            navigator.clipboard.read = async () => [
                {types: [imageType], getType: () => new Promise(resolve => document.createElement('canvas').toBlob(resolve, imageType))},
                {types: [textType]},
            ]
        }, {imageType, textType})

        await command(page, 'Paste image')
        await page.locator('.canvas-objects button').waitFor()
        assert.match(await page.locator('.canvas-objects button').innerText(), /^clipboard_.+\.png$/)
        assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
    })
}

for (const {failure, scale} of cartesian({failure: ['Error', 'NotAllowedError'], scale: ['default', '2×']})) {
    test(`copy reports a rejected clipboard write and releases the editor [${failure}, ${scale}]`, async t => {
        const page = await editor(t)
        await drawShape(page, 'Rectangle', [360, 200], [470, 275])
        await page.evaluate(failure => {
            navigator.clipboard.write = () => {
                if (failure === 'NotAllowedError') {
                    throw new DOMException('Access denied', failure)
                }

                return Promise.reject(new Error('Access denied'))
            }
        }, failure)

        await page.getByRole('button', {name: 'Export', exact: true}).click()
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        if (scale !== 'default') {
            await dialog.getByRole('button', {name: scale, exact: true}).click()
        }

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
}

for (const {tile, width} of cartesian({
    tile: [
        {color: '#0088ff', rgba: [0, 136, 255, 255]},
        {color: '#ff8800', rgba: [255, 136, 0, 255]},
    ],
    width: [80, 20],
})) {
    test(`a canvas drop and a drawn rectangle survive PNG export [${tile.color}, ${width}px]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await canvas.evaluate(async (target, color) => {
            const tile = document.createElement('canvas')
            tile.width = tile.height = 48
            const context = tile.getContext('2d')
            context.fillStyle = color
            context.fillRect(0, 0, 48, 48)
            const file = new File([await new Promise(resolve => tile.toBlob(resolve))], 'tile.png', {type: 'image/png'})
            const dataTransfer = new DataTransfer()
            dataTransfer.items.add(file)
            const box = target.getBoundingClientRect()
            target.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 320, clientY: box.top + 170}))
        }, tile.color)

        await page.getByText('Image imported').waitFor()
        await page.click('[data-shape=rect]')
        await dragOnCanvas(page, [400, 210], [400 + width, 270], 8)
        const download = await saveCanvasPng(page)
        assert.equal(download.suggestedFilename(), 'Whiteboard.png')
        const png = await readFile(await download.path())
        assert.equal(png.readUInt32BE(16), 80 + width + 40)
        const pixels = await readPixels(page, png, [[40, 40], [100 + width / 2, 60]])
        assert.deepEqual(pixels, [tile.rgba, [30, 30, 30, 255]])
    })
}
