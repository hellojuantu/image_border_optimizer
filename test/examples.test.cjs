const {test} = require('node:test')
const assert = require('node:assert/strict')
const {command, editor, drag, setGrid, zoomAction, zoomPercent} = require('../test-support/editor.cjs')

test('clearing an example allows undo and reloading the empty canvas restores the example', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=release')
    const transform = page.getByRole('button', {name: 'Transform', exact: true})
    await transform.waitFor()
    const layers = page.locator('.layer-label')
    const original = await layers.allInnerTexts()
    const zoom = await zoomPercent(page)
    await setGrid(page, 'None')
    await zoomAction(page, 'Zoom in')
    await command(page, 'Clear')
    assert.equal(await layers.count(), 0)
    await page.getByTitle('Undo').click()
    assert.deepEqual(await layers.allInnerTexts(), original)
    await page.getByTitle('Redo').click()
    assert.equal(await layers.count(), 0)

    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.deepEqual(await layers.allInnerTexts(), original)
    assert.ok(await transform.isVisible())
    assert.ok(await page.locator('#id-canvas-wrapper.grid').isVisible())
    assert.equal(await zoomPercent(page), zoom)
    assert.ok(await page.getByTitle('Undo').isDisabled())
    await page.keyboard.press('Delete')
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.equal(await layers.count(), original.length - 1)
})

test('reopening an example keeps multiple empty canvases', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=release')
    await page.getByRole('button', {name: 'Transform', exact: true}).waitFor()
    await command(page, 'Clear')
    await command(page, 'New canvas')
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    const canvases = page.locator('.image-name')
    assert.deepEqual(await canvases.allInnerTexts(), ['Release flow.png', 'Canvas 2.png'])
    assert.equal(await page.locator('.layer-label').count(), 0)
    await canvases.first().click()
    assert.equal(await page.locator('.layer-label').count(), 0)
})

test('browsing examples and closing with Escape preserves the active demo and undo', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=release')
    await page.getByRole('button', {name: 'Transform', exact: true}).waitFor()
    await page.keyboard.press('Delete')
    const layers = page.locator('.layer-label')
    await layers.nth(7).waitFor({state: 'detached'})
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('link', {name: 'Examples', exact: true}).click()
    const gallery = page.getByRole('dialog', {name: 'Examples'})
    await gallery.waitFor()
    await page.keyboard.press('Escape')
    await gallery.waitFor({state: 'detached'})
    assert.equal(page.url(), 'https://editor.test/?demo=release')
    assert.equal(await layers.count(), 7)
    await page.getByRole('button', {name: 'Undo'}).click()
    assert.equal(await layers.count(), 8)
})

test('gallery previews fit on a phone, survive filtering and disconnect on close', async t => {
    const page = await editor(t, () => {
        window.previewCleanups = []
        window.IntersectionObserver = class extends IntersectionObserver {
            disconnect() {
                if (this.root?.classList?.contains('example-grid')) {
                    window.previewCleanups.push(this.root.isConnected)
                }

                super.disconnect()
            }
        }
    })

    await page.setViewportSize({width: 320, height: 568})
    await page.goto('https://editor.test/?examples')
    const gallery = page.getByRole('dialog', {name: 'Examples'})
    await gallery.waitFor()
    const links = gallery.getByRole('link')
    const hrefs = await links.evaluateAll(items => items.map(item => item.getAttribute('href')))
    assert.equal(hrefs.length, 33)
    assert.equal(new Set(hrefs).size, hrefs.length)
    assert.ok(hrefs.every(href => /^\?demo=[a-z0-9-]+$/.test(href)))
    assert.ok(await gallery.evaluate(el => el.scrollWidth <= el.clientWidth))
    const title = await gallery.getByRole('heading', {name: 'Examples'}).boundingBox()
    const filter = await gallery.getByRole('button', {name: 'All', exact: true}).boundingBox()
    const card = await links.first().boundingBox()
    assert.equal(title.x, card.x)
    assert.equal(filter.x, card.x)
    const preview = await links.first().locator('canvas').elementHandle()
    for (const name of ['Planning', 'Design', 'Systems', 'Data']) {
        await gallery.getByRole('button', {name}).press('Enter')
        assert.ok(await gallery.getByRole('button', {name}).evaluate(node =>
            node === document.activeElement && node.getAttribute('aria-pressed') === 'true'))

        const count = await links.count()
        assert.equal(count, name === 'Planning' ? 9 : 8)
        for (const link of await links.all()) {
            await link.scrollIntoViewIfNeeded()
            const canvas = link.locator('canvas[width][height]')
            await canvas.waitFor()
            assert.ok(await canvas.evaluate(node => {
                const image = node.getContext('2d').getImageData(0, 0, node.width, node.height)
                const pixels = new Uint32Array(image.data.buffer)
                return pixels.some(pixel => pixel !== pixels[0])
            }), await link.innerText())
        }
    }

    await gallery.getByRole('button', {name: 'All', exact: true}).click()
    assert.ok(await links.first().locator('canvas').evaluate((node, original) => node === original, preview))
    assert.deepEqual(await page.evaluate(() => window.previewCleanups), [])
    await gallery.getByRole('button', {name: 'Close'}).click()
    await page.waitForURL('https://editor.test/')
    assert.deepEqual(await page.evaluate(() => window.previewCleanups), [true])
    await page.locator('.welcome').waitFor()
})

test('switching examples preserves edits separately and My board returns to the primary draft', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 160], [540, 260])
    const menu = page.getByRole('button', {name: 'Main menu'})
    const rows = page.locator('.layer-label')
    const open = async slug => {
        await menu.click()
        await page.getByRole('link', {name: 'Examples', exact: true}).click()
        await page.locator('a[href="?demo=' + slug + '"]').click()
        await page.waitForURL('https://editor.test/?demo=' + slug)
        await rows.first().waitFor()
    }

    await open('carbon-12')
    assert.ok(await rows.count() > 1)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Delete')
    await page.keyboard.press('o')
    await drag(page, [340, 160], [540, 260])
    await open('meeting-format')
    assert.ok(await rows.count() > 1)
    await open('carbon-12')
    assert.deepEqual(await rows.allInnerTexts(), ['Ellipse'])
    await menu.click()
    await page.getByRole('link', {name: 'My board'}).click()
    await rows.first().waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
})

test('example links still open when the browser cannot start preview observation', async t => {
    const page = await editor(t, () => {
        window.IntersectionObserver = undefined
    })

    await page.getByRole('link', {name: 'Browse examples'}).click()
    const dialog = page.getByRole('dialog', {name: 'Examples'})
    await dialog.locator('canvas').first().waitFor({state: 'detached'})
    await dialog.getByRole('link', {name: 'Release flow'}).click()
    await page.waitForURL('https://editor.test/?demo=release')
    await page.locator('.layer-label').nth(7).waitFor()
})
