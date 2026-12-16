const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor} = require('../../../test-support/editor.cjs')
const {cartesian} = require('../../../test-support/cartesian.cjs')

for (const {color, width} of cartesian({
    color: [{name: 'Red', hex: '#e03131'}, {name: 'Blue', hex: '#1971c2'}],
    width: [4, 1],
})) {
    test(`after phone rotation, Undo reverts the tapped ${width} px preset and keeps the rectangle ${color.name}`, async t => {
        const page = await editor(t, null, {isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
        const button = name => page.getByRole('button', {name, exact: true})
        const client = await page.context().newCDPSession(page)
        await button('Rectangle').tap()
        await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: 100, y: 340}]})
        await client.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: 260, y: 460}]})
        await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})

        await button('Properties').tap()
        await button(color.name).tap()
        await button(width + ' px').tap()
        assert.equal(await button(width + ' px').getAttribute('aria-pressed'), 'true')
        assert.equal(await button('Properties').getAttribute('aria-expanded'), 'true')

        await page.setViewportSize({width: 844, height: 390})
        await page.waitForFunction(() => document.getElementById('id-canvas').width === 844)
        assert.equal(await button('Properties').getAttribute('aria-expanded'), 'false')
        await button('Undo').tap()
        await page.reload()
        await page.locator('.canvas-objects button').waitFor({state: 'attached'})
        await button('Export').tap()
        await button('SVG').tap()
        const [file] = await Promise.all([page.waitForEvent('download'), button('Save SVG').tap()])
        const strokes = await page.evaluate(source => {
            const svg = new DOMParser().parseFromString(source, 'image/svg+xml')
            return [...svg.querySelectorAll('rect[stroke]')].map(rect => [rect.getAttribute('stroke'), rect.getAttribute('stroke-width')])
        }, await readFile(await file.path(), 'utf8'))

        assert.deepEqual(strokes, [[color.hex, '2']])
    })
}
