const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { zoomPercent, editor, openTransform, zoomAction, setZoom, command, choose, setGrid, drag: dragOnCanvas, getBrowser } = require('../test-support/editor.cjs')
const JSZip = require('jszip')

async function importTile(page) {
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label[aria-pressed=true]').getByText('tile.png', {exact: true}).waitFor()
}

async function addTileCanvas(page, name) {
    await command(page, 'New canvas')
    await importTile(page)
    await page.locator('.image-active .image-name').press('F2')
    const input = page.getByRole('textbox', {name: 'File name'})
    await input.fill(name)
    await input.press('Enter')
    await page.getByRole('dialog').waitFor({state: 'hidden'})
}

async function exportPanel(page, index = 0) {
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export PNG', exact: true}).nth(index).click(),
    ])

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
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 320, clientY: box.top + 170}))
    })

    await page.getByText('2 images imported').waitFor()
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
    const selected = page.locator('.layer-list [aria-pressed=true]')
    assert.equal(await selected.innerText(), 'blue.png')
    await canvas.click({position: {x: 370, y: 220}})
    await page.getByRole('button', {name: 'green.png', pressed: true}).waitFor()
})

test('layer controls change the exported order and keep it on its own canvas', async t => {
    const page = await editor(t)
    await overlapImages(page)
    const layers = page.locator('.layer-label')
    assert.deepEqual(await layers.allInnerTexts(), ['green.png', 'blue.png'])
    await layers.last().click()
    await page.locator('.layer-row').last().getByTitle('Move up').click()
    assert.deepEqual(await layers.allInnerTexts(), ['blue.png', 'green.png'])
    assert.equal(await page.locator('.layer-row').first().getByTitle('Move up').isDisabled(), true)
    await command(page, 'New canvas')
    assert.equal(await layers.count(), 0)
    await page.locator('.image-name').first().click()
    assert.deepEqual(await layers.allInnerTexts(), ['blue.png', 'green.png'])
    const [pixel] = await readPixels(page, await exportPanel(page), [[70, 70]])
    assert.deepEqual(pixel, [0, 0, 255, 255])
    await page.locator('.layer-row').first().getByTitle('Move down').click()
    assert.deepEqual(await layers.allInnerTexts(), ['green.png', 'blue.png'])
    await command(page, 'Clear')
    assert.equal(await page.locator('.layers').isVisible(), false)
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
    const layers = page.locator('.layer-label')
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
    await page.locator('.layer-label[aria-pressed=true]').waitFor()
}

test('reverse drags and property edits agree for rectangles and ellipses', async t => {
    const page = await editor(t)
    const field = key => page.locator('input[data-value="config.shape' + key + '"]')
    for (const [tool, dimension, size] of [['Rectangle', 'Width', '120'], ['Ellipse', 'RadiusX', '60']]) {
        await drawShape(page, tool, [530, 330], [410, 250])
        await page.locator('.layer-label').first().click()
        await openTransform(page)
        assert.equal(await field('X').inputValue(), '410')
        assert.equal(await field(dimension).inputValue(), size)
        await field('X').fill('50')
        await field(dimension).fill('40')
        await page.locator('.layer-label').first().click()
        assert.equal(await field('X').inputValue(), '50')
        assert.equal(await field(dimension).inputValue(), '40')
        await command(page, 'Clear')
    }
})

test('a resized image layer survives switching canvases and deletion of a neighbor', async t => {
    const page = await editor(t)
    await importTile(page)
    await openTransform(page)
    await page.getByLabel('Shape width').fill('360')
    await page.getByLabel('Shape height').fill('240')
    await zoomAction(page, 'Zoom to fit')
    await drawShape(page, 'Rectangle', [560, 290], [670, 340])
    await command(page, 'New canvas')
    await page.locator('.image-name').first().click()
    await page.locator('.layer-label').getByText('tile.png').click()
    assert.equal(await page.getByLabel('Shape width').inputValue(), '360')
    assert.equal(await page.getByLabel('Shape height').inputValue(), '240')
    await page.locator('.image-block').last().hover()
    await page.getByRole('button', {name: 'Delete canvas', exact: true}).last().click()
    await page.locator('.gen-pop-tips [data-value="action.confirm"]').click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle', 'tile.png'])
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

test('image properties align in two columns and Fit keeps the image in view', async t => {
    const page = await editor(t)
    await importTile(page)
    await openTransform(page)
    await page.getByLabel('Shape width').fill('1000')
    await page.getByLabel('Shape height').fill('800')
    for (const width of [1440, 1201, 1024, 931, 840, 701]) {
        await page.setViewportSize({width, height: 760})
        await zoomAction(page, 'Zoom to fit')
        const rows = await page.locator('.gen-attribute > .property-row').evaluateAll(items => items.map(item => {
            const label = item.children[0].getBoundingClientRect()
            const field = item.children[1].getBoundingClientRect()
            return [label.x, field.x, label.y + label.height / 2 - field.y - field.height / 2, field.right]
        }))

        assert.equal(rows.length, 4)
        for (const [x, field, delta, right] of rows) {
            assert.equal(x, rows[0][0])
            assert.ok(field > x && right < width)
            assert.ok(Math.abs(delta) < 1, 'misaligned property at ' + width)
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
    await page.locator('.layer-label').getByText('tile.png').click()
    assert.equal(await page.getByLabel('Opacity').inputValue(), '42')
    assert.equal(await page.locator('.tools [aria-pressed=true]').count(), 1)
})

test('HiDPI exports use the display scale exactly once and respect the saved setting', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    for (const scale of [2, 1]) {
        if (scale === 1) {
            await page.evaluate(() => localStorage.setItem('HIDPI_CANVAS_ENABLED', JSON.stringify({value: 'false'})))
            await page.reload()
            await page.locator('.image-block').waitFor()
            await command(page, 'Clear')
        }

        await drawShape(page, 'Rectangle', [350, 190], [510, 320])
        const png = await exportPanel(page)
        assert.equal(png.readUInt32BE(16), 200 * scale)
        assert.equal(png.readUInt32BE(20), 170 * scale)
        const [pixel] = await readPixels(page, png, [[50 * scale, 20 * scale]])
        assert.deepEqual(pixel, [32, 33, 36, 255])
    }
})

test('a drop over the empty sidebar and the picker produce independently styled image layers', async t => {
    const page = await editor(t)
    await importTile(page)
    const buffer = await readFile('test/fixtures/tile.png')
    const width = buffer.readUInt32BE(16)
    const original = await exportPanel(page)
    assert.equal(original.readUInt32BE(16), width + 40)
    await page.locator('.left').evaluate((sidebar, data) => {
        const bytes = Uint8Array.from(atob(data), value => value.charCodeAt(0))
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([bytes], 'dropped.png', {type: 'image/png'}))
        const box = sidebar.getBoundingClientRect()
        const target = document.elementFromPoint(box.x + 10, box.bottom - 30)
        target.dispatchEvent(new DragEvent('drop', {dataTransfer, bubbles: true, clientX: box.x + 10, clientY: box.bottom - 30}))
    }, buffer.toString('base64'))

    const rows = page.locator('.layer-label')
    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['dropped.png', 'tile.png'])
    assert.equal(await page.locator('.image-block').count(), 1)
    assert.equal(await page.getByLabel('Stroke width').inputValue(), '0')
    assert.equal((await exportPanel(page)).readUInt32BE(16), width + 40)
    await page.getByLabel('Stroke width').fill('3')
    await rows.last().click()
    assert.equal(await page.getByLabel('Stroke width').inputValue(), '0')
    await rows.first().click()
    assert.equal(await page.getByLabel('Stroke width').inputValue(), '3')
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
    await page.locator('.layer-row').last().getByTitle('Move up').click()
    await drawShape(page, 'Rectangle', [560, 230], [645, 300])
    await page.getByTitle('Pen', {exact: true}).click()
    await dragOnCanvas(page, [480, 335], [535, 335], 10)
    await addTileCanvas(page, 'Reference')
    await page.locator('.image-name').first().click()
    await page.getByTitle('Text', {exact: true}).click()
    await page.locator('#id-canvas').click({position: {x: 455, y: 385}})
    await page.locator('#id-text').fill('Draft')
    await page.reload()
    await page.locator('.image-block').first().waitFor()
    assert.deepEqual(dialogs, [])
    assert.equal(await page.locator('.image-block').count(), 2)
    assert.equal(await page.locator('.image-name').last().innerText(), 'Reference.png')
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'true')
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Draft', 'Pen stroke', 'Rectangle', 'blue.png', 'green.png'])
    assert.deepEqual(await overlapPixel(page), [0, 0, 255, 255])
    const ink = await page.locator('#id-canvas').evaluate(canvas => canvas.getContext('2d').getImageData(512, 335, 1, 1).data[3])
    assert.ok(ink > 0)
    await page.getByRole('button', {name: 'Rectangle', exact: true}).last().click()
    assert.equal(await page.getByLabel('Shape width').inputValue(), '85')
    await command(page, 'Clear')
    await page.reload()
    await page.locator('.image-block').first().waitFor()
    assert.equal(await page.locator('.layer-label').count(), 0)
    await page.locator('.image-name').last().click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['tile.png'])
})

test('renaming preserves the extension and deletion starts on Cancel', async t => {
    const page = await editor(t)
    const name = page.locator('.image-name').last()
    await command(page, 'New canvas')
    await name.click()
    await page.keyboard.press('F2')
    const field = page.getByRole('textbox', {name: 'File name'})
    assert.equal(await field.evaluate(input => input.value.slice(input.selectionEnd)), '.png')
    await field.fill('   ')
    assert.equal(await page.getByRole('button', {name: 'Rename', exact: true}).isDisabled(), true)
    await field.fill('Review')
    await field.press('Enter')
    assert.equal(await name.textContent(), 'Review.png')
    await page.getByRole('button', {name: 'Delete canvas'}).last().click()
    const confirm = page.getByRole('dialog', {name: 'Delete this canvas?'})
    assert.equal(await confirm.getByText('Review.png').isVisible(), true)
    assert.equal(await confirm.getByRole('button', {name: 'Cancel'}).evaluate(el => document.activeElement === el), true)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.image-block').count(), 2)
})

test('settings keep actions visible and only offer local export preferences', async t => {
    const page = await editor(t)
    await command(page, 'Settings')
    const dialog = page.getByRole('dialog', {name: 'Settings'})
    assert.deepEqual(await dialog.locator('.setting-row label').allTextContents(), ['Export mode', 'File names', 'Resolution'])
    for (const [width, height] of [[760, 280], [320, 570]]) {
        await page.setViewportSize({width, height})
        const box = await dialog.getByRole('button', {name: 'Save'}).boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)
    }

    await dialog.getByRole('button', {name: 'Save'}).click()
    await dialog.waitFor({state: 'detached'})
})

test('a failed settings save rolls back earlier changes and leaves the dialog open', async t => {
    const page = await editor(t)
    await command(page, 'Settings')
    const mode = page.getByRole('combobox', {name: 'Export mode'})
    await choose(page, 'Export mode', 'separate')
    await choose(page, 'File names', 'number')
    await page.evaluate(() => {
        const set = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
            if (key === 'EXPORT_IMAGE_RULE') {
                throw new DOMException('Quota reached', 'QuotaExceededError')
            }

            return set.call(this, key, value)
        }
    })

    await page.getByRole('button', {name: 'Save'}).click()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('EXPORT_MODE')), null)
    await page.getByRole('button', {name: 'Close'}).click()
    await command(page, 'Settings')
    assert.equal(await mode.getAttribute('value'), 'zip')
})


test('releasing a lower layer over another keeps the dragged layer selected', async t => {
    const page = await editor(t)
    await overlapImages(page)
    await dragOnCanvas(page, [332, 220], [370, 220])
    assert.deepEqual(await overlapPixel(page), [0, 128, 0, 255])
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').innerText(), 'blue.png')
    assert.equal(await page.getByLabel('X', {exact: true}).inputValue(), '358')
    await page.keyboard.press('Delete')
    await page.getByRole('button', {name: 'blue.png'}).waitFor({state: 'detached'})
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['green.png'])
})

test('a rectangle handle keeps its original anchor across both axes', async t => {
    const page = await editor(t)
    await drawShape(page, 'Rectangle', [400, 250], [500, 310])
    await dragOnCanvas(page, [400, 250], [560, 360])
    assert.equal(await page.getByLabel('X', {exact: true}).inputValue(), '500')
    assert.equal(await page.getByLabel('Y', {exact: true}).inputValue(), '310')
    assert.equal(await page.getByLabel('Shape width').inputValue(), '60')
    assert.equal(await page.getByLabel('Shape height').inputValue(), '50')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('single clicks and two-point pen strokes leave separate marks', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await page.getByTitle('Pen', {exact: true}).click()
    await page.getByLabel('Pen width').fill('8')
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
        assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 0)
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
    const selected = page.locator('.layer-label[aria-pressed=true]')
    const canvas = page.locator('#id-canvas')
    await dragOnCanvas(page, [620, 300], [360, 195])
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await page.keyboard.press('Control+g')
    const ungroup = page.getByRole('button', {name: 'Ungroup', exact: true})
    assert.ok(await ungroup.isEnabled())
    await dragOnCanvas(page, [400, 235], [440, 265])
    await page.reload()
    await page.locator('.layer-label').first().waitFor()
    await canvas.click({position: {x: 440, y: 265}})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await ungroup.click()
    await canvas.click({position: {x: 770, y: 370}})
    const row = name => page.locator('.layer-list').getByRole('button', {name, exact: true})
    await row('Ellipse').click()
    assert.equal(await page.getByLabel('X', {exact: true}).inputValue(), '550')
    await row('Rectangle').click()
    assert.equal(await page.getByLabel('Y', {exact: true}).inputValue(), '250')
    await row('Ellipse').click({modifiers: ['Shift']})
    assert.equal(await selected.count(), 2)
    await page.getByRole('button', {name: 'Group', exact: true}).click()
    await page.keyboard.press('Control+Shift+g')
    await canvas.click({position: {x: 440, y: 265}, modifiers: ['Shift']})
    assert.deepEqual(await selected.allInnerTexts(), ['Ellipse'])
    await canvas.click({position: {x: 440, y: 265}, modifiers: ['Shift']})
    await page.keyboard.press('Delete')
    await page.locator('.layer-label').nth(1).waitFor({state: 'detached'})
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Line'])
})

test('saving resolution updates the current canvas and exported PNG without a reload', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await drawShape(page, 'Rectangle', [360, 200], [470, 275])
    await page.locator('.image-block').waitFor()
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
        assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 1)
    }

    assert.equal(navigations, 0)
})

test('English settings retain a saved export rule', async t => {
    const page = await editor(t)
    await page.evaluate(() => localStorage.setItem('EXPORT_IMAGE_RULE', JSON.stringify({value: 'number'})))
    await page.reload()
    await command(page, 'Settings')
    assert.equal(await page.getByRole('combobox', {name: 'File names'}).getAttribute('value'), 'number')
    assert.doesNotMatch(await page.locator('body').innerText(), /\p{Script=Han}/u)
})

test('a ZIP preserves canvas order and keeps both copies of a repeated canvas name', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        window.showSaveFilePicker = undefined
    })

    for (const name of ['map', 'A & B', 'map']) {
        await addTileCanvas(page, name)
    }

    const names = await page.locator('.image-name').allTextContents()
    assert.deepEqual(names.slice(1), ['map.png', 'A & B.png', 'map.png'])
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-value="action.downloadImagesButton"]').click(),
    ])

    const zip = await JSZip.loadAsync(await readFile(await download.path()))
    assert.deepEqual(Object.keys(zip.files), [...names.slice(0, 3), 'map (2).png'])
    for (const file of Object.values(zip.files)) {
        const png = await file.async('nodebuffer')
        assert.equal(png.toString('ascii', 1, 4), 'PNG')
    }

    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '3')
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
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['photo.png'])
    assert.equal(await page.locator('.image-block').count(), 1)
    await command(page, 'New canvas')
    assert.equal(await page.locator('.image-block').count(), 2)
})

test('a high-resolution minimap keeps its size across frames without a second overview', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await drawShape(page, 'Rectangle', [360, 200], [470, 275])
    assert.equal(await page.locator('.left canvas').count(), 0)
    const panel = await page.locator('.canvas-panel').boundingBox()
    const layers = await page.locator('.layers').boundingBox()
    assert.ok(layers.y - panel.y <= 52)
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
    await page.locator('.layer-label').waitFor()
    assert.equal(await page.locator('.image-block').count(), 1)
    assert.match(await page.locator('.layer-label').innerText(), /^clipboard_.+\.png$/)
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

    await page.locator('.image-block').hover()
    await page.getByRole('button', {name: 'Copy image', exact: true}).click()
    await page.getByText(/Could not copy the image/).waitFor()
    assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
    assert.equal(await page.getByText('Image copied').count(), 0)
})

test('PNG and ZIP exports stay local and contain the same image', async t => {
    const page = await editor(t)
    await addTileCanvas(page, 'Review')
    await page.evaluate(() => {
        window.showSaveFilePicker = undefined
    })

    const requests = []
    page.on('request', request => {
        if (request.url().startsWith('http')) {
            requests.push(request.url())
        }
    })

    const png = await exportPanel(page, 1)
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export all'}).click(),
    ])

    const zip = await JSZip.loadAsync(await readFile(await download.path()))
    assert.deepEqual(await zip.file('Review.png').async('nodebuffer'), png)
    assert.deepEqual(requests, [])
})

test('failed PNG encoding restores the selected canvas', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    await page.evaluate(() => {
        window.showSaveFilePicker = undefined
        HTMLCanvasElement.prototype.toBlob = callback => callback(null)
    })

    await page.getByRole('button', {name: 'Export all'}).click()
    await page.getByText('Could not create a PNG.').waitFor()
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
})

test('a canvas drop and a drawn rectangle survive renaming and PNG export', async t => {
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
    assert.equal(await page.locator('.image-block').count(), 1)
    await page.click('[data-shape=rect]')
    await dragOnCanvas(page, [400, 210], [480, 270], 8)
    await page.locator('.image-name').dblclick()
    await page.locator('#pop-tips-input').fill('Review')
    await page.locator('[data-value="action.updateConfig"]').click()
    await page.locator('.image-block').hover()
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export PNG', exact: true}).click(),
    ])

    assert.equal(download.suggestedFilename(), 'Review.png')
    const pixels = await readPixels(page, await readFile(await download.path()), [[40, 40], [140, 60]])
    assert.deepEqual(pixels, [[0, 136, 255, 255], [32, 33, 36, 255]])
})

test('the export mode changes only on Save and survives a reload', async t => {
    const page = await editor(t)
    const mode = page.getByRole('combobox', {name: 'Export mode'})
    await command(page, 'Settings')
    assert.equal(await mode.getAttribute('value'), 'zip')
    await choose(page, 'Export mode', 'separate')
    await page.getByRole('button', {name: 'Cancel'}).click()
    await page.locator('.dialog').waitFor({state: 'detached'})
    await command(page, 'Settings')
    assert.equal(await mode.getAttribute('value'), 'zip')
    await choose(page, 'Export mode', 'separate')
    await page.getByRole('button', {name: 'Save'}).click()
    await page.reload()
    await command(page, 'Settings')
    assert.equal(await mode.getAttribute('value'), 'separate')
})

test('folder export preserves existing files and writes duplicate PNGs in order', async t => {
    const page = await editor(t)
    await page.evaluate(() => localStorage.setItem('EXPORT_MODE', JSON.stringify({value: 'separate'})))
    await page.reload()
    await page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const existing = await dir.getFileHandle('map.png', {create: true})
        const stream = await existing.createWritable()
        await stream.write('original')
        await stream.close()
        window.showDirectoryPicker = async options => {
            window.pickerMode = options.mode
            return dir
        }
    })

    await addTileCanvas(page, 'map')
    await addTileCanvas(page, 'map')
    await page.getByRole('button', {name: 'Export all'}).click()
    await page.getByText('Export complete').waitFor()
    const saved = await page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const read = async name => (await dir.getFileHandle(name)).getFile()
        return [
            window.pickerMode,
            await (await read('map.png')).text(),
            await (await read('map (2).png')).slice(1, 4).text(),
            await (await read('map (3).png')).slice(1, 4).text(),
        ]
    })

    assert.deepEqual(saved, ['readwrite', 'original', 'PNG', 'PNG'])
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '2')
})

test('ZIP export opens the picker before rendering and saves a readable archive', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        window.showSaveFilePicker = async options => {
            window.suggestedName = options.suggestedName
            window.activeAtPicker = document.querySelector('.image-active').dataset.index
            const dir = await navigator.storage.getDirectory()
            return dir.getFileHandle('export.zip', {create: true})
        }
    })

    await command(page, 'New canvas')
    const names = await page.locator('.image-name').allTextContents()
    await page.getByRole('button', {name: 'Export all'}).click()
    await page.getByText('Export complete').waitFor()
    const result = await page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const file = await (await dir.getFileHandle('export.zip')).getFile()
        return [window.suggestedName, window.activeAtPicker, Array.from(new Uint8Array(await file.arrayBuffer()))]
    })

    assert.match(result[0], /\.zip$/)
    assert.equal(result[1], '1')
    const archive = Buffer.from(result[2])
    const zip = await JSZip.loadAsync(archive, {checkCRC32: true})
    assert.deepEqual(Object.keys(zip.files), names)
    assert.equal(archive.readUInt16LE(6) & 8, 0, 'streaming readers need the size in each stored entry header')
    assert.equal(archive.readUInt32LE(18), (await zip.file(names[0]).async('nodebuffer')).length)
})

test('cancelling the picker does not start a download or change the canvas', async t => {
    const page = await editor(t)
    const downloads = []
    page.on('download', file => downloads.push(file.suggestedFilename()))
    await page.evaluate(() => {
        window.showSaveFilePicker = async () => {
            window.pickerOpened = true
            throw new DOMException('Cancelled', 'AbortError')
        }
    })

    await command(page, 'New canvas')
    await page.getByRole('button', {name: 'Export all'}).click()
    await page.locator('#app[aria-busy=true]').waitFor({state: 'hidden'})
    assert.equal(await page.evaluate(() => window.pickerOpened), true)
    assert.deepEqual(downloads, [])
    assert.equal(await page.locator('.ui-message-error').count(), 0)
    assert.equal(await page.getByText('Export complete').count(), 0)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
})

test('a failed write restores the editor and does not report success', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        window.showSaveFilePicker = async () => ({
            createWritable: async () => new WritableStream({
                close() {
                    throw new Error('Disk full')
                },
            }),
        })
    })

    await command(page, 'New canvas')
    await page.getByRole('button', {name: 'Export all'}).click()
    await page.getByText(/Disk full/).waitFor()
    assert.equal(await page.getByText('Export complete').count(), 0)
    assert.equal(await page.locator('#app[aria-busy=true]').isVisible(), false)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
})

test('browsers without folder access fall back to a ZIP download', async t => {
    const page = await editor(t)
    await page.evaluate(() => localStorage.setItem('EXPORT_MODE', JSON.stringify({value: 'separate'})))
    await page.reload()
    await page.evaluate(() => {
        window.showDirectoryPicker = undefined
        window.showSaveFilePicker = undefined
    })

    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export all'}).click(),
    ])

    assert.match(download.suggestedFilename(), /\.zip$/)
    await page.getByText(/Folder access is unavailable/).waitFor()
})
