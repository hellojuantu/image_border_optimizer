const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag} = require('../test-support/editor.cjs')

for (const {cached, modifier} of cartesian({
    cached: ['empty', 'editing'],
    modifier: ['ctrlKey', 'metaKey'],
})) {
    test(`a cached page keeps its editor while final teardown releases shortcuts, paste and pending work [${cached}, ${modifier}]`, async t => {
        const page = await editor(t)
        const hide = persisted => page.evaluate(persisted => {
            window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted}))
        }, persisted)

        if (cached === 'empty') {
            await hide(true)
        }

        await page.keyboard.press('r')
        await drag(page, [340, 160], [460, 270])
        await page.keyboard.press('Enter')
        if (cached === 'editing') {
            await hide(true)
        }

        await page.locator('#id-text').fill('Keep this edit')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await hide(false)
        assert.equal(await page.locator('.messages, #id-text, .canvas-objects button, [data-history]').count(), 0)
        const handled = await page.evaluate(modifier => {
            const data = new DataTransfer()
            data.setData('text/plain', 'Old listener')
            const paste = new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data})
            const undo = new KeyboardEvent('keydown', {bubbles: true, cancelable: true, [modifier]: true, key: 'z'})
            document.body.dispatchEvent(paste)
            document.body.dispatchEvent(undo)
            return [paste.defaultPrevented, undo.defaultPrevented]
        }, modifier)

        assert.deepEqual(handled, [false, false])
        await page.reload()
        await page.getByText('Keep this edit', {exact: true}).waitFor()
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
    })
}

for (const {shape, gesture} of cartesian({
    shape: ['rectangle', 'ellipse'],
    gesture: ['resize', 'move'],
})) {
    test(`leaving mid-${gesture} releases the pointer and restores the last completed ${shape} geometry`, async t => {
        const page = await editor(t)
        const rectangle = shape === 'rectangle'
        await page.keyboard.press(rectangle ? 'r' : 'o')
        await drag(page, [340, 160], [460, 270])
        const canvas = page.locator('#id-canvas')
        await canvas.evaluate(element => element.addEventListener('pointerdown', event => {
            element.dataset.pointer = event.pointerId
        }))

        const resizing = gesture === 'resize'
        const [startX, startY] = resizing ? [340, 160] : [400, 215]
        await page.mouse.move(startX, startY)
        await page.mouse.down()
        await page.mouse.move(280, 110)
        const captured = () => canvas.evaluate(element => element.hasPointerCapture(Number(element.dataset.pointer)))
        assert.ok(await captured())
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
        assert.ok(!await captured())
        await page.mouse.up()
        await page.reload()
        await page.locator('.canvas-objects button').waitFor()
        const [{type, x, y, w, h}] = (await boardPanel(page)).layers
        assert.equal(type, rectangle ? 'rect' : 'circle')
        assert.deepEqual([x, y, w, h], [340, 160, 120, 110])
    })
}
