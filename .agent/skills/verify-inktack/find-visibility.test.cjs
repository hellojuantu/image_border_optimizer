const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor} = require('../../../test-support/editor.cjs')

async function textBoard(t) {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(400, 400)
    await page.locator('#id-text').fill('hello')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    return page
}

async function visibleInk(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const {width, height} = canvas
        const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
        const view = visualViewport
        let ink = 0
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] <= 100 || pixels[i + 2] >= 100) {
                continue
            }

            const x = i / 4 % width
            const y = Math.floor(i / 4 / width)
            if (x < view.offsetLeft || x >= view.offsetLeft + view.width
                || y < view.offsetTop || y >= view.offsetTop + view.height
                || document.elementFromPoint(x, y) !== canvas) {
                throw new Error(`Text obscured or outside the visible viewport at ${x}, ${y}`)
            }

            ink++
        }

        return ink
    })
}

for (const {viewport, pageScaleFactor} of cartesian({
    viewport: [{width: 720, height: 390}, {width: 1280, height: 720}],
    pageScaleFactor: [3, 2],
})) {
    const size = `${viewport.width} × ${viewport.height}`
    test(`Escape after a failed and successful Find keeps all of hello visible at ${size} and ${pageScaleFactor}×`, async t => {
        const page = await textBoard(t)
        const ink = await visibleInk(page)
        assert.ok(ink > 0)
        await page.setViewportSize(viewport)
        const session = await page.context().newCDPSession(page)
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor})
        await page.keyboard.press('Control+f')
        const input = page.getByRole('searchbox', {name: 'Find on canvas'})
        const search = page.getByRole('search')
        await input.fill('missing')
        await search.getByText('No results').waitFor()
        await input.fill('hello')
        await search.getByText('1 of 1').waitFor()
        await input.press('Escape')
        await input.waitFor({state: 'hidden'})
        assert.equal(await page.evaluate(() => visualViewport.scale), pageScaleFactor)
        assert.equal(await visibleInk(page), ink)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).waitFor()
    })
}
