const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, command} = require('../test-support/editor.cjs')

test('welcome actions stay clear of zoom and drawing tools in short windows', async t => {
    const page = await editor(t)
    const actions = page.locator('.welcome-actions')
    for (const width of [320, 390, 549, 550, 700, 701]) {
        for (const height of [460, 461, 480, 540, 541]) {
            await page.setViewportSize({width, height})
            const box = await actions.boundingBox()
            const zoom = await page.locator('.view-controls').boundingBox()
            const tools = await page.locator('.tools').boundingBox()
            for (const control of [zoom, tools]) {
                assert.ok(box.y >= control.y + control.height || box.y + box.height <= control.y,
                    `welcome actions overlap controls at ${width}×${height}`)
            }
        }
    }
})

test('only a single empty canvas shows a centered guide, even after deleting another canvas', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 701, height: 390})
    const guide = page.locator('.welcome')
    await command(page, 'New canvas')
    const panel = page.getByRole('button', {name: 'Canvases and layers'})
    assert.ok(await guide.isHidden())
    await panel.click()
    assert.ok(await guide.isHidden())
    await page.reload()
    await panel.waitFor()
    assert.ok(await guide.isHidden())
    await page.getByRole('button', {name: 'Delete canvas'}).first().click()
    await page.getByRole('button', {name: 'Delete', exact: true}).click()
    await guide.waitFor()
    const logo = await guide.locator('.ink-logo').boundingBox()
    assert.ok(Math.abs(logo.x + logo.width / 2 - 701 / 2) < 1)
    await page.keyboard.press('Control+z')
    await panel.waitFor()
    assert.ok(await guide.isHidden())
    const names = page.locator('.image-name')
    assert.deepEqual(await names.allInnerTexts(), ['Whiteboard.png', 'Canvas 2.png'])
    assert.equal(await names.last().getAttribute('aria-current'), 'true')
    await page.keyboard.press('Control+Shift+z')
    await guide.waitFor()
    assert.ok(await panel.isHidden())
    await page.reload()
    await guide.waitFor()
    assert.deepEqual(await names.allInnerTexts(), ['Canvas 2.png'])
})

test('empty board guidance stays centered and clear of the toolbar', async t => {
    const page = await editor(t)
    for (const width of [1011, 1080, 1081, 1440]) {
        await page.setViewportSize({width, height: 800})
        const logo = await page.locator('.welcome .ink-logo').boundingBox()
        const tools = await page.locator('.tools').boundingBox()
        assert.equal(await page.locator('.welcome > :not(.welcome-content)').count(), 0)
        assert.ok(Math.abs(logo.x + logo.width / 2 - width / 2) < 1)
        assert.ok(logo.y > tools.y + tools.height)
    }
})
