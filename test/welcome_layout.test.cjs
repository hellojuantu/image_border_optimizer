const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor} = require('../test-support/editor.cjs')

for (const {width, height} of cartesian({
    width: [320, 390, 549, 550, 700, 701],
    height: [460, 461, 480, 540, 541],
})) {
    test(`welcome actions stay clear of zoom and drawing tools at ${width}×${height}`, async t => {
        const page = await editor(t)
        const actions = page.locator('.welcome-actions')
        await page.setViewportSize({width, height})
        const box = await actions.boundingBox()
        const zoom = await page.locator('.view-controls').boundingBox()
        const tools = await page.locator('.tools').boundingBox()
        for (const control of [zoom, tools]) {
            assert.ok(box.y >= control.y + control.height || box.y + box.height <= control.y,
                `welcome actions overlap controls at ${width}×${height}`)
        }
    })
}

const desktopWidths = [1011, 1080, 1081, 1440]
for (const {widths, height} of cartesian({
    widths: [desktopWidths, [...desktopWidths].reverse()],
    height: [460, 800],
})) {
    test(`empty board guidance stays centered and clear of the toolbar [${widths.join('→')}, height=${height}]`, async t => {
        const page = await editor(t)
        for (const width of widths) {
            await page.setViewportSize({width, height})
            const logo = await page.locator('.welcome .ink-logo').boundingBox()
            const tools = await page.locator('.tools').boundingBox()
            assert.equal(await page.locator('.welcome > :not(.welcome-content)').count(), 0)
            assert.ok(Math.abs(logo.x + logo.width / 2 - width / 2) < 1)
            assert.ok(logo.y > tools.y + tools.height)
        }
    })
}
