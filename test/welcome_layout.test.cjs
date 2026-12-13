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

test('the canvas list leaves Open images fully visible on a short desktop', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 701, height: 390})
    await command(page, 'New canvas')
    await command(page, 'New canvas')
    const list = await page.locator('.canvas-panel').boundingBox()
    const open = await page.locator('.welcome').getByRole('button', {name: 'Open images'}).boundingBox()
    assert.ok(open.x >= list.x + list.width)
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
