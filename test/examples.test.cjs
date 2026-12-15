const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, command, editor, drag, setGrid, zoomAction, zoomPercent} = require('../test-support/editor.cjs')

for (const {width, action} of cartesian({
    width: [1280, 920],
    action: ['Zoom in', 'Zoom out'],
})) {
    test(`clearing an example allows undo and reloading the empty canvas restores the example [${width}, ${action}]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 720}})
        await page.goto('https://editor.test/?demo=release')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await selected.waitFor()
        const layers = page.locator('.canvas-objects button')
        const original = await layers.allInnerTexts()
        const zoom = await zoomPercent(page)
        await setGrid(page, 'None')
        await zoomAction(page, action)
        assert.notEqual(await zoomPercent(page), zoom)
        await command(page, 'Clear')
        assert.equal(await layers.count(), 0)
        await page.getByTitle('Undo').click()
        assert.deepEqual(await layers.allInnerTexts(), original)
        await page.getByTitle('Redo').click()
        assert.equal(await layers.count(), 0)

        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        assert.deepEqual(await layers.allInnerTexts(), original)
        assert.ok(await selected.isVisible())
        assert.ok(await page.locator('#id-canvas-wrapper.grid').isVisible())
        assert.equal(await zoomPercent(page), zoom)
        assert.ok(await page.getByTitle('Undo').isDisabled())
        await page.keyboard.press('Delete')
        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        assert.equal(await layers.count(), original.length - 1)
    })
}

for (const {section, dismiss} of cartesian({
    section: ['All', 'Design'],
    dismiss: ['Escape', 'Close'],
})) {
    test(`closing the ${section} examples with ${dismiss} preserves the active demo and undo`, async t => {
        const page = await editor(t)
        await page.goto('https://editor.test/?demo=release')
        await page.locator('.canvas-objects button[aria-pressed=true]').waitFor()
        await page.keyboard.press('Delete')
        const layers = page.locator('.canvas-objects button')
        await layers.nth(7).waitFor({state: 'detached'})
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.getByRole('link', {name: 'Examples', exact: true}).click()
        const gallery = page.getByRole('dialog', {name: 'Examples'})
        await gallery.waitFor()
        if (section !== 'All') {
            await gallery.getByRole('button', {name: section}).click()
        }

        const release = gallery.getByRole('link', {name: 'Release flow'})
        assert.equal(await release.isVisible(), section === 'All')
        if (dismiss === 'Escape') {
            await page.keyboard.press('Escape')
        } else {
            await gallery.getByRole('button', {name: 'Close'}).click()
        }

        await gallery.waitFor({state: 'detached'})
        assert.equal(page.url(), 'https://editor.test/?demo=release')
        assert.equal(await layers.count(), 7)
        await page.getByRole('button', {name: 'Undo'}).click()
        assert.equal(await layers.count(), 8)
    })
}

for (const {width, filterKey} of cartesian({
    width: [320, 441],
    filterKey: ['Enter', 'Space'],
})) {
    test(`gallery previews fit on a phone, survive filtering and disconnect on close [${width}, ${filterKey}]`, async t => {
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

        await page.setViewportSize({width, height: 568})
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
            await gallery.getByRole('button', {name}).press(filterKey)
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
}

for (const {edited, other} of cartesian({
    edited: ['carbon-12', 'rail-ticket'],
    other: ['meeting-format', 'release'],
})) {
    test(`switching examples preserves edits separately and My board returns to the primary draft [${edited}, ${other}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 160], [540, 260])
        const menu = page.getByRole('button', {name: 'Main menu'})
        const rows = page.locator('.canvas-objects button')
        const open = async slug => {
            await menu.click()
            await page.getByRole('link', {name: 'Examples', exact: true}).click()
            await page.locator('a[href="?demo=' + slug + '"]').click()
            await page.waitForURL('https://editor.test/?demo=' + slug)
            await rows.first().waitFor()
        }

        await open(edited)
        assert.ok(await rows.count() > 1)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Delete')
        await page.keyboard.press('o')
        await drag(page, [340, 160], [540, 260])
        await open(other)
        assert.ok(await rows.count() > 1)
        await open(edited)
        assert.deepEqual(await rows.allInnerTexts(), ['Ellipse'])
        await menu.click()
        await page.getByRole('link', {name: 'My board'}).click()
        await rows.first().waitFor()
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
    })
}

for (const {entry, example} of cartesian({
    entry: ['welcome', 'url'],
    example: [
        {name: 'Release flow', slug: 'release', layers: 8},
        {name: 'Meeting decision tree', slug: 'meeting-format', layers: 14},
    ],
})) {
    test(`example links still open when the browser cannot start preview observation [${entry}, ${example.slug}]`, async t => {
        const page = await editor(t, () => {
            window.IntersectionObserver = undefined
        })

        if (entry === 'welcome') {
            await page.getByRole('link', {name: 'Browse examples'}).click()
        } else {
            await page.goto('https://editor.test/?examples')
        }

        const dialog = page.getByRole('dialog', {name: 'Examples'})
        await dialog.waitFor()
        await dialog.locator('canvas').first().waitFor({state: 'detached'})
        await dialog.getByRole('link', {name: example.name}).click()
        await page.waitForURL('https://editor.test/?demo=' + example.slug)
        const layers = page.locator('.canvas-objects button')
        await layers.nth(example.layers - 1).waitFor()
        assert.equal(await layers.count(), example.layers)
    })
}

for (const {width, key} of cartesian({
    width: [1440, 1280],
    key: ['Space', 'Enter'],
})) {
    test(`selecting Yes in Release flow keeps both node labels free of focus guides [${width}, ${key}]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 800}, colorScheme: 'dark'})
        await page.goto('https://editor.test/?demo=release')
        const row = page.locator('.canvas-objects button', {hasText: /^Yes$/})
        await row.waitFor()
        const area = await page.locator('.center').boundingBox()
        const center = area.x + area.width / 2
        await page.keyboard.press('Escape')
        const interiors = () => page.locator('#id-canvas').evaluate(async (canvas, x) => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const {data, width} = canvas.getContext('2d').getImageData(x - 62, 389, 409, 28)
            return [0, 285].map(x => Array.from({length: 28}, (_, y) => {
                const start = (width * y + x) * 4
                return [...data.subarray(start, start + 124 * 4)]
            }).flat())
        }, center)

        const before = await interiors()
        await row.press(key)
        assert.equal(await row.getAttribute('aria-pressed'), 'true')
        const selected = await interiors()
        for (const [i, name] of ['Ready?', 'Publish'].entries()) {
            assert.ok(before[i].some((v, j) => j % 4 === 0 && v > 160), name)
            assert.ok(selected[i].every((v, j) => Math.abs(v - before[i][j]) <= 5), name)
        }

        const {layers} = await boardPanel(page)
        const arrow = layers.find(layer => layer.label?.text === 'Yes')
        assert.deepEqual(arrow.fromBinding, {nodeId: 'ready', mode: 'orbit', x: 1, y: 0.5})
        assert.deepEqual(arrow.toBinding, {nodeId: 'publish', mode: 'orbit', x: 0, y: 0.5})
    })
}
