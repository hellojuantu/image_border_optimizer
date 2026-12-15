const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

async function style(locator) {
    return locator.evaluate(element => {
        const {outlineStyle, borderColor, boxShadow, backgroundColor, color} = getComputedStyle(element)
        return {outlineStyle, borderColor, boxShadow, backgroundColor, color}
    })
}

for (const colorScheme of ['light', 'dark']) {
    test(colorScheme + ' keeps the board clear until a tool or selection needs the right inspector', async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        const inspector = page.locator('.attr-container')
        assert.ok(await inspector.isHidden())
        await page.keyboard.press('r')
        await drag(page, [330, 210], [450, 320])
        const box = await inspector.boundingBox()
        assert.equal(box.x + box.width, page.viewportSize().width - 16)
        assert.equal(await page.locator('[data-panel=canvases], .canvas-panel').count(), 0)
        await page.keyboard.press('Escape')
        assert.ok(await inspector.isHidden())
    })

    test(colorScheme + ' returns focus after Escape without outlining zoom, history, menus or fields', async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        await page.keyboard.press('r')
        await drag(page, [330, 210], [450, 320])
        await page.getByTitle('Minimap').click()
        const zoom = page.locator('[data-zoom-menu]')
        const idle = await style(zoom)
        await zoom.press('ArrowDown')
        await page.keyboard.press('Escape')
        assert.ok(await zoom.evaluate(button => button === document.activeElement))
        assert.deepEqual(await style(zoom), idle)
        await page.keyboard.press('Tab')
        assert.ok(await page.locator('[data-minimap]:focus').isVisible())
        await page.keyboard.press('Shift+Tab')
        assert.notEqual((await style(zoom)).backgroundColor, idle.backgroundColor)
        for (const control of ['[data-minimap]', '[data-history=undo]', '.menu-trigger', '.tools [data-icon=select]']) {
            const button = page.locator(control)
            await button.focus()
            assert.equal((await style(button)).outlineStyle, 'none')
        }

        await page.keyboard.press('t')
        const size = page.getByLabel('Font size', {exact: true})
        const before = await style(size)
        await size.click()
        const focused = await style(size)
        assert.equal(focused.outlineStyle, 'none')
        assert.equal(focused.borderColor, before.borderColor)
        assert.equal(focused.boxShadow, before.boxShadow)
    })
}
