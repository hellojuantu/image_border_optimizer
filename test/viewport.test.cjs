const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, zoomAction, drag, showPanels} = require('../test-support/editor.cjs')

async function exportPng(page) {
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('.image-active').getByTitle('Export PNG').click(),
    ])

    return readFile(await download.path())
}

test('an image fits on import and keeps independent zoom and PNG bounds after navigation', async t => {
    const page = await editor(t)
    const zoom = page.getByLabel('Zoom percentage')
    const canvas = page.locator('#id-canvas')
    await zoomAction(page, 'Zoom in')
    const pixels = await page.evaluate(async () => {
        const tile = document.createElement('canvas')
        tile.width = 1600
        tile.height = 800
        const context = tile.getContext('2d')
        context.fillStyle = '#2080c0'
        context.fillRect(0, 0, tile.width, tile.height)
        return tile.toDataURL().split(',')[1]
    })

    await page.locator('#image-upload-input').setInputFiles({
        name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(pixels, 'base64'),
    })

    await page.locator('.image-block').nth(1).waitFor()
    const fit = Number(await zoom.inputValue())
    assert.ok(fit > 0 && fit < 100)
    const [x, y] = await page.evaluate(() => {
        const area = document.querySelector('.center').getBoundingClientRect()
        const bottom = document.querySelector('footer').getBoundingClientRect().top
        return [area.x + area.width / 2, (area.y + bottom) / 2]
    })

    await page.keyboard.press('r')
    await drag(page, [x, y], [x + 50, y + 50])
    assert.ok(Math.abs(Number(await page.getByLabel('X', {exact: true}).inputValue()) - 800) < 2)
    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 1600)
    assert.equal(png.readUInt32BE(20), 800)
    await page.keyboard.press('h')
    await drag(page, [x, y], [x + 80, y + 40])
    await zoomAction(page, 'Zoom in')
    const after = await zoom.inputValue()
    await page.locator('.image-name').first().click()
    assert.equal(await zoom.inputValue(), '125')
    await page.locator('.image-name').last().click()
    await page.reload()
    await page.locator('.image-block').nth(1).waitFor()
    assert.equal(await zoom.inputValue(), after)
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
        const request = indexedDB.open('image-border-optimizer', 3)
        request.onupgradeneeded = () => {
            const workspace = request.result.createObjectStore('workspace')
            const panel = {
                source: {name: 'legacy.png'}, width: 256, height: 128, frame: {}, fixed: true,
                layers: [{type: 'rect', x: 30, y: 20, w: 80, h: 40, color: '#123456', border: 2}],
            }

            workspace.put({panels: [panel], index: 0}, 'current')
            workspace.put('legacy data', 'example-release')
        }

        request.onsuccess = () => request.result.close()
    })

    await showPanels(page)
    const layers = page.locator('.layer-label')
    assert.equal(await layers.count(), 0)
    assert.equal(await page.locator('.image-name').innerText(), 'Whiteboard.png')
    assert.ok(await page.getByLabel('Canvas width').isHidden())
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.ok(await page.getByRole('combobox', {name: 'Grid'}).isVisible())
    await page.keyboard.press('Escape')
    await page.waitForFunction(() =>
        getComputedStyle(document.querySelector('#id-canvas-wrapper')).backgroundColor === 'rgb(255, 255, 255)')

    const result = await page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('image-border-optimizer')
        request.onsuccess = () => {
            const db = request.result
            const previous = db.transaction('workspace').objectStore('workspace').get('example-release')
            previous.onsuccess = () => resolve({version: db.version, removed: previous.result === undefined})
            db.close()
        }
    }))

    assert.deepEqual(result, {version: 4, removed: true})
    await page.keyboard.press('r')
    await drag(page, [350, 220], [450, 280])
    await layers.waitFor()
    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 140)
    assert.equal(png.readUInt32BE(20), 100)
    await page.reload()
    await layers.waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    assert.deepEqual(await exportPng(page), png)
})

test('the image size fields accept pointer input and resize the exported frame', async t => {
    const page = await editor(t)
    await page.locator('#image-upload-input').setInputFiles('test/fixtures/tile.png')
    for (const [name, value] of [['Canvas width', '340'], ['Canvas height', '180']]) {
        const field = page.getByLabel(name)
        await field.click()
        assert.ok(await field.evaluate(input => input === document.activeElement))
        await field.selectText()
        await page.keyboard.type(value)
    }

    const png = await exportPng(page)
    assert.equal(png.readUInt32BE(16), 340)
    assert.equal(png.readUInt32BE(20), 180)
})

test('resizing a fitted desktop board keeps the drawing visible without overriding manual zoom', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 1440, height: 900})
    await page.goto('https://editor.test/?demo=release')
    await page.getByRole('button', {name: 'Transform', exact: true}).waitFor()
    const zoom = page.getByLabel('Zoom percentage')
    assert.equal(await zoom.inputValue(), '100')
    await page.setViewportSize({width: 701, height: 610})
    const settled = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await settled()
    const fit = Number(await zoom.inputValue())
    assert.ok(fit > 0 && fit < 100)
    await page.keyboard.press('Shift+1')
    assert.equal(Number(await zoom.inputValue()), fit)
    await page.setViewportSize({width: 1440, height: 900})
    await settled()
    assert.equal(await zoom.inputValue(), '100')
    await zoomAction(page, 'Zoom in')
    await page.setViewportSize({width: 800, height: 610})
    await settled()
    assert.equal(await zoom.inputValue(), '125')
})
