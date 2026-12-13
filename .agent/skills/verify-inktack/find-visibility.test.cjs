const {test} = require('node:test')
const assert = require('node:assert/strict')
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
            // Ignore transparent pixels and the blue selection outline.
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

test('Escape after a failed and successful Find keeps all of hello visible at 720 × 390 and 3×', async t => {
    const page = await textBoard(t)
    const ink = await visibleInk(page)
    assert.ok(ink > 0)
    await page.setViewportSize({width: 720, height: 390})
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 3})
    await page.keyboard.press('Control+f')
    const input = page.getByRole('searchbox', {name: 'Find on canvas'})
    const search = page.getByRole('search')
    await input.fill('missing')
    await search.getByText('No results').waitFor()
    await page.locator('.canvas-panel').waitFor()
    await input.fill('hello')
    await search.getByText('1 of 1').waitFor()
    await input.press('Escape')
    await input.waitFor({state: 'hidden'})
    assert.equal(await page.evaluate(() => visualViewport.scale), 3)
    assert.equal(await visibleInk(page), ink)
})

test('clicking Export canvas with Find open at 701 × 600 opens the canvas preview', async t => {
    const page = await textBoard(t)
    await page.setViewportSize({width: 701, height: 600})
    await page.keyboard.press('Control+f')
    await page.getByRole('searchbox', {name: 'Find on canvas'}).waitFor()
    await page.getByRole('group', {name: 'Canvases', exact: true})
        .getByRole('button', {name: 'Export canvas'}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const preview = dialog.getByLabel('PNG preview')
    await preview.waitFor()
    assert.ok(await preview.evaluate(canvas => {
        const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
        return data.some((value, i) => i % 4 === 3 && value > 100 && data[i - 1] < 100)
    }))
    assert.equal(await dialog.getByRole('button', {name: 'Canvas', exact: true}).getAttribute('aria-pressed'), 'true')
})
