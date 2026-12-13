const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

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
