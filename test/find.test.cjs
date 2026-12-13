const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag, command} = require('../test-support/editor.cjs')

async function label(page, tool, text) {
    await page.keyboard.press(tool)
    if (tool === 't') {
        await page.mouse.click(400, 400)
    } else {
        await drag(page, [360, 180], [560, 260])
        await page.keyboard.press('Enter')
    }

    await page.locator('#id-text').fill(text)
    await page.keyboard.press('Escape')
}

test('find cycles through matching layers, including shape and arrow labels, without changing text', async t => {
    const page = await editor(t)
    await label(page, 't', 'CAFÉ café')
    await label(page, 'r', 'Café review')
    await label(page, 'a', 'café 完成')
    const input = page.getByRole('searchbox', {name: 'Find on canvas'})
    const selected = page.locator('.layer-label[aria-pressed=true]')
    const count = page.getByRole('search').getByRole('status')
    await page.keyboard.press('Control+f')
    await input.waitFor()
    assert.ok(await input.evaluate(node => node === document.activeElement))
    await input.fill('afe\u0301')
    assert.equal(await count.innerText(), '1 of 3')
    assert.deepEqual(await selected.allInnerTexts(), ['café 完成'])
    await input.press('Shift+Enter')
    assert.equal(await count.innerText(), '3 of 3')
    assert.deepEqual(await selected.allInnerTexts(), ['CAFÉ café'])
    await input.press('Enter')
    await page.getByRole('button', {name: 'Next match'}).click()
    assert.deepEqual(await selected.allInnerTexts(), ['Café review'])
    await page.getByRole('button', {name: 'Previous match'}).click()
    assert.equal(await count.innerText(), '1 of 3')
    assert.ok(await input.evaluate(node => node === document.activeElement))
    await input.fill('完成')
    assert.equal(await count.innerText(), '1 of 1')
    await input.fill('Rectangle')
    assert.equal(await count.innerText(), 'No results')
    assert.ok(await page.getByRole('button', {name: 'Next match'}).isDisabled())
    await input.press('Escape')
    assert.ok(await input.isHidden())
    assert.ok(await page.locator('#id-canvas:focus').isVisible())
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['café 完成', 'Café review', 'CAFÉ café'])
})

test('find reveals an offscreen result, respects locked groups and searches only the current canvas', async t => {
    const page = await editor(t)
    await label(page, 't', '目标')
    await label(page, 'r', 'Other')
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Control+Shift+l')
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 5000})
    await page.keyboard.press('Meta+f')
    const input = page.getByRole('searchbox')
    await input.fill('目标')
    await page.getByRole('button', {name: 'Unlock selection'}).waitFor()
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 2)
    await input.press('Escape')
    await page.keyboard.press('Delete')
    assert.equal(await page.getByTitle('Unlock layer').count(), 2)
    await command(page, 'New canvas')
    await page.setViewportSize({width: 320, height: 600})
    await command(page, 'Find on canvas')
    await input.fill('目标')
    const bar = page.getByRole('search')
    assert.equal(await bar.getByRole('status').innerText(), 'No results')
    const box = await bar.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 320)
    await bar.getByRole('button', {name: 'Close search'}).click()
    assert.ok(await input.isHidden())
})

test('dropping an empty board dismisses matches from the previous canvas', async t => {
    const page = await editor(t)
    const [empty] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    await label(page, 't', 'Review one')
    await label(page, 'r', 'Review two')
    await page.keyboard.press('Control+f')
    const search = page.getByRole('searchbox')
    const count = page.getByRole('search').getByRole('status')
    await search.fill('Review')
    assert.equal(await count.innerText(), '1 of 2')

    const file = {
        name: empty.suggestedFilename(),
        mimeType: 'application/octet-stream',
        buffer: await readFile(await empty.path()),
    }

    await page.locator('#id-canvas').drop({files: file})
    await page.locator('.image-block').nth(1).and(page.locator('.image-active')).waitFor()
    assert.equal(await page.locator('.layer-label').count(), 0)
    assert.ok(await search.isHidden())
    await page.keyboard.press('Control+f')
    await search.fill('Review')
    assert.equal(await count.innerText(), 'No results')
    assert.ok(await page.getByRole('button', {name: 'Next match'}).isDisabled())
})

test('find leaves text editing alone and keeps canvas keys out of the search box', async t => {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(400, 400)
    const text = page.locator('#id-text')
    await text.fill('Draft')
    await text.press('Control+f')
    assert.ok(await page.getByRole('searchbox').isHidden())
    assert.equal(await text.innerText(), 'Draft')
    await text.press('Escape')
    await page.keyboard.press('Control+f')
    await page.keyboard.type('draft')
    await page.keyboard.press('Control+f')
    await page.keyboard.press('Delete')
    assert.equal(await page.getByRole('searchbox').inputValue(), '')
    assert.equal(await page.locator('.layer-label').innerText(), 'Draft')
    assert.equal(await page.getByTitle('Select', {exact: true}).getAttribute('aria-pressed'), 'true')
})

test('tabbing to search buttons keeps cut, copy and paste off the canvas', async t => {
    const page = await editor(t)
    await label(page, 't', 'Orange')
    await page.keyboard.press('Control+f')
    const input = page.getByRole('searchbox')
    await input.fill('Orange')
    await input.press('Tab')
    const previous = page.getByRole('button', {name: 'Previous match'})
    assert.ok(await previous.evaluate(node => node === document.activeElement))
    const handled = await previous.evaluate(button => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', 'Pear')
        return ['copy', 'cut', 'paste'].filter(type =>
            !button.dispatchEvent(new ClipboardEvent(type, {clipboardData, bubbles: true, cancelable: true})))
    })

    assert.deepEqual(handled, [])
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Orange'])
})

test('opening find on a phone closes the canvas panel before navigating to a match', async t => {
    const page = await editor(t)
    await label(page, 't', 'Orange')
    await page.setViewportSize({width: 390, height: 720})
    const panels = page.getByRole('button', {name: 'Canvases and layers'})
    await panels.click()
    assert.ok(await page.locator('.canvas-panel').isVisible())
    await page.keyboard.press('Control+f')
    await page.getByRole('searchbox').fill('Orange')
    assert.equal(await panels.getAttribute('aria-expanded'), 'false')
    assert.ok(await page.locator('.canvas-panel').isHidden())
    assert.equal(await page.getByRole('search').getByRole('status').innerText(), '1 of 1')
})

test('find matches Greek sigma at word and query boundaries in text and labels', async t => {
    const page = await editor(t)
    await label(page, 't', 'ΚΟΣΜΟΣ')
    await label(page, 'r', 'κοσμος')
    await page.keyboard.press('Control+f')
    const input = page.getByRole('searchbox')
    const count = page.getByRole('search').getByRole('status')
    for (const query of ['ΚΟΣ', 'κος', 'κοσ', 'οσ', 'ΚΟΣΜΟΣ']) {
        await input.fill(query)
        assert.equal(await count.innerText(), '1 of 2', query)
    }
})

test('find matches sharp s and its uppercase spellings in text and labels', async t => {
    const page = await editor(t)
    await label(page, 't', 'Straße')
    await label(page, 'r', 'STRASSE')
    await page.keyboard.press('Meta+f')
    for (const query of ['STRASSE', 'Straße', 'STRAẞE']) {
        await page.getByRole('searchbox').fill(query)
        assert.equal(await page.getByRole('search').getByRole('status').innerText(), '1 of 2', query)
    }
})

test('the find shortcut leaves the main, zoom and context menus and focuses search', async t => {
    const page = await editor(t)
    const input = page.getByRole('searchbox')
    const main = page.getByRole('button', {name: 'Main menu'})
    for (const trigger of [main, page.locator('[data-zoom-menu]')]) {
        await trigger.press('ArrowDown')
        assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
        await page.keyboard.press('Meta+f')
        assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
        assert.ok(await input.evaluate(node => node === document.activeElement))
        await input.press('Escape')
    }

    await page.locator('#id-canvas').click({button: 'right', position: {x: 360, y: 200}})
    await page.getByRole('menu').waitFor()
    await page.keyboard.press('Control+f')
    assert.ok(await page.getByRole('menu').isHidden())
    assert.ok(await input.evaluate(node => node === document.activeElement))
})

test('board shortcuts save and export while navigating search results', async t => {
    const page = await editor(t)
    await label(page, 't', 'Sample')
    await page.keyboard.press('Control+f')
    const input = page.getByRole('searchbox')
    await input.fill('Sample')
    const [file] = await Promise.all([page.waitForEvent('download'), input.press('Control+s')])
    assert.equal(file.suggestedFilename(), 'Whiteboard.board')
    assert.equal(await input.inputValue(), 'Sample')
    await input.press('Tab')
    const previous = page.getByRole('button', {name: 'Previous match'})
    assert.ok(await previous.evaluate(node => node === document.activeElement))
    await page.keyboard.press('Meta+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('button', {name: 'Selection'}).getAttribute('aria-pressed'), 'true')
    assert.ok(await input.isHidden())
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas:focus').waitFor()
    await page.keyboard.press('Control+f')
    assert.ok(await input.evaluate(node => node === document.activeElement))
})

test('find keeps the input, count and navigation inside the magnified viewport', async t => {
    const page = await editor(t)
    await label(page, 't', 'hello')
    const session = await page.context().newCDPSession(page)
    for (const [width, height, pageScaleFactor] of [[1280, 720, 2], [390, 720, 3]]) {
        await page.setViewportSize({width, height})
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor})
        await page.keyboard.press('Control+f')
        await page.getByRole('searchbox').fill('hello')
        assert.equal(await page.getByRole('search').getByRole('status').innerText(), '1 of 1')
        await page.waitForFunction(() => {
            const {offsetLeft, offsetTop, width, height} = visualViewport
            return [...document.querySelector('#canvas-find').children].every(control => {
                const box = control.getBoundingClientRect()
                return box.width > 0 && box.left >= offsetLeft && box.right <= offsetLeft + width
                    && box.top >= offsetTop && box.bottom <= offsetTop + height
                    && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === control
            })
        })

        await page.keyboard.press('Escape')
    }
})

async function waitForVisibleText(page) {
    await page.waitForFunction(() => {
        const canvas = document.querySelector('#id-canvas')
        const {width, height} = canvas
        if (width !== innerWidth || height !== innerHeight) {
            return false
        }

        const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
        const view = visualViewport
        let ink = false
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i]) {
                const x = Math.floor(i / 4) % width
                const y = Math.floor(i / 4 / width)
                if (x < view.offsetLeft || x >= view.offsetLeft + view.width) {
                    return false
                }

                if (pixels[i] > 100 && pixels[i - 1] < 100) {
                    if (y < view.offsetTop || y >= view.offsetTop + view.height || document.elementFromPoint(x, y) !== canvas) {
                        return false
                    }

                    ink = true
                }
            }
        }

        return ink
    })
}

test('find keeps matching text visible through magnification and rotation', async t => {
    const page = await editor(t)
    await label(page, 't', 'hello')
    await page.setViewportSize({width: 320, height: 540})
    await page.keyboard.press('Control+f')
    await page.getByRole('searchbox').fill('hello')
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 3})
    await waitForVisibleText(page)
    await page.setViewportSize({width: 540, height: 320})
    await waitForVisibleText(page)
    await page.setViewportSize({width: 720, height: 390})
    await waitForVisibleText(page)
    await page.getByRole('searchbox').fill('missing')
    await page.locator('.canvas-panel').waitFor()
    await page.getByRole('searchbox').fill('hello')
    await waitForVisibleText(page)
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 1})
    await page.locator('.canvas-panel').waitFor()
    await waitForVisibleText(page)
})

test('find folds ligatures and equivalent Greek forms and keeps the match after cancelled composition', async t => {
    const page = await editor(t)
    await label(page, 't', 'abc1 oﬃce 5µm ΐ')
    await label(page, 'r', 'abc2 OFFICE 5ΜM Ϊ́')
    await page.keyboard.press('Control+f')
    const search = page.getByRole('searchbox')
    const count = page.getByRole('search').getByRole('status')
    for (const query of ['OFFICE', '5ΜM', 'ΐ'.toUpperCase(), 'abc']) {
        await search.fill(query)
        assert.equal(await count.innerText(), '1 of 2', query)
    }

    await search.press('Enter')
    const session = await page.context().newCDPSession(page)
    for (const text of ['ni', '']) {
        await session.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length})
        assert.equal(await count.innerText(), '2 of 2')
        assert.match(await page.locator('.layer-label[aria-pressed=true]').innerText(), /^abc1/)
    }

    assert.equal(await search.inputValue(), 'abc')
})

test('find leaves canvas export accessible and its result visible after closing at high magnification', async t => {
    const page = await editor(t)
    await label(page, 't', 'hello')
    await page.keyboard.press('Escape')
    await page.setViewportSize({width: 701, height: 600})
    await page.keyboard.press('Control+f')
    await page.getByRole('searchbox').waitFor()
    await page.getByRole('button', {name: 'Export canvas'}).first().click({trial: true})
    await page.keyboard.press('Escape')
    await page.setViewportSize({width: 720, height: 390})
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 3})
    await page.keyboard.press('Control+f')
    await page.getByRole('searchbox').fill('hello')
    await waitForVisibleText(page)
    for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab')
    }

    await page.getByRole('searchbox').waitFor({state: 'hidden'})
    await waitForVisibleText(page)
})
