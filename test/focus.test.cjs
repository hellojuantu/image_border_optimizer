const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openTransform, editor, drag} = require('../test-support/editor.cjs')

async function style(locator) {
    return locator.evaluate(element => {
        const {outlineStyle, borderColor, boxShadow, backgroundColor, color} = getComputedStyle(element)
        return {outlineStyle, borderColor, boxShadow, backgroundColor, color}
    })
}

for (const colorScheme of ['light', 'dark']) {
    test(colorScheme + ' keeps the panel button selected while hovered and after a toolbar update', async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        await page.keyboard.press('r')
        await drag(page, [330, 210], [450, 320])
        const button = page.getByTitle('Focus mode')
        await button.hover()
        const hover = await style(button)
        await button.click()
        assert.equal(await button.getAttribute('aria-pressed'), 'true')
        const pressed = await style(button)
        await page.mouse.move(550, 330)
        assert.deepEqual(await style(button), pressed)
        assert.notEqual(hover.backgroundColor, pressed.backgroundColor)
        await page.keyboard.press('r')
        assert.equal(await button.getAttribute('aria-pressed'), 'true')
        await button.hover()
        assert.deepEqual(await style(button), pressed)
        await button.click()
        assert.equal(await button.getAttribute('aria-pressed'), 'false')
        assert.deepEqual(await style(button), hover)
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

        await openTransform(page)
        const width = page.getByLabel('Shape width')
        const before = await style(width)
        await width.click()
        const focused = await style(width)
        assert.equal(focused.outlineStyle, 'none')
        assert.equal(focused.borderColor, before.borderColor)
        assert.equal(focused.boxShadow, before.boxShadow)
    })
}
