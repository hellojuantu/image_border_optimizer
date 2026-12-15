const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, command, setZoom, zoomPercent} = require('../test-support/editor.cjs')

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

for (const {query, keys} of cartesian({
    query: ['afe\u0301', 'CAFÉ'],
    keys: [
        {previous: 'Shift+Enter', next: 'Enter'},
        {previous: 'ArrowUp', next: 'ArrowDown'},
    ],
})) {
    test(`find cycles through matching layers, including shape and arrow labels, without changing text [${query}, ${keys.previous}/${keys.next}]`, async t => {
        const page = await editor(t)
        await label(page, 't', 'CAFÉ café')
        await label(page, 'r', 'Café review')
        await label(page, 'a', 'café 完成')
        const input = page.getByRole('searchbox', {name: 'Find on canvas'})
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const count = page.getByRole('search').getByRole('status')
        await page.keyboard.press('Control+f')
        await input.waitFor()
        assert.ok(await input.evaluate(node => node === document.activeElement))
        await input.fill(query)
        assert.equal(await count.innerText(), '1 of 3')
        assert.deepEqual(await selected.allInnerTexts(), ['café 完成'])
        await input.press(keys.previous)
        assert.equal(await count.innerText(), '3 of 3')
        assert.deepEqual(await selected.allInnerTexts(), ['CAFÉ café'])
        await input.press(keys.next)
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
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['café 完成', 'Café review', 'CAFÉ café'])
    })
}

for (const {axis, target} of cartesian({
    axis: ['deltaX', 'deltaY'],
    target: ['目标', 'Other'],
})) {
    test(`find reveals an offscreen result, respects locked groups [${axis}, ${target}]`, async t => {
        const page = await editor(t)
        await label(page, 't', '目标')
        await label(page, 'r', 'Other')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: 5000})
        await page.keyboard.press('Meta+f')
        const input = page.getByRole('searchbox')
        await input.fill(target)
        await page.getByRole('button', {name: 'Unlock selection'}).waitFor()
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        await input.press('Escape')
        await page.keyboard.press('Delete')
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 2)
        await page.setViewportSize({width: 320, height: 600})
        await command(page, 'Find on canvas')
        await input.fill('missing')
        const bar = page.getByRole('search')
        assert.equal(await bar.getByRole('status').innerText(), 'No results')
        const box = await bar.boundingBox()
        assert.ok(box.x >= 0 && box.x + box.width <= 320)
        await bar.getByRole('button', {name: 'Close search'}).click()
        assert.ok(await input.isHidden())
    })
}

for (const {tool, match} of cartesian({
    tool: ['r', 'a'],
    match: [1, 2],
})) {
    test(`dropping an empty board dismisses matches from the previous canvas [${tool}, match ${match}]`, async t => {
        const page = await editor(t)
        const [empty] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        await label(page, 't', 'Review one')
        await label(page, tool, 'Review two')
        await page.keyboard.press('Control+f')
        const search = page.getByRole('searchbox')
        const count = page.getByRole('search').getByRole('status')
        await search.fill('Review')
        assert.equal(await count.innerText(), '1 of 2')

        if (match === 2) {
            await search.press('Enter')
            assert.equal(await count.innerText(), '2 of 2')
        }

        const file = {
            name: empty.suggestedFilename(),
            mimeType: 'application/octet-stream',
            buffer: await readFile(await empty.path()),
        }

        await page.locator('#id-canvas').drop({files: file})
        await page.locator('.canvas-objects button').first().waitFor({state: 'detached'})
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        assert.ok(await search.isHidden())
        await page.keyboard.press('Control+f')
        await search.fill('Review')
        assert.equal(await count.innerText(), 'No results')
        assert.ok(await page.getByRole('button', {name: 'Next match'}).isDisabled())
    })
}

for (const {shortcut, erase} of cartesian({
    shortcut: ['Control+f', 'Meta+f'],
    erase: ['Delete', 'Backspace'],
})) {
    test(`find leaves text editing alone and keeps canvas keys out of the search box [${shortcut}, ${erase}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('t')
        await page.mouse.click(400, 400)
        const text = page.locator('#id-text')
        await text.fill('Draft')
        await text.press(shortcut)
        assert.ok(await page.getByRole('searchbox').isHidden())
        assert.equal(await text.innerText(), 'Draft')
        await text.press('Escape')
        await page.keyboard.press(shortcut)
        await page.keyboard.type('draft')
        await page.keyboard.press(shortcut)
        await page.keyboard.press(erase)
        assert.equal(await page.getByRole('searchbox').inputValue(), '')
        assert.equal(await page.locator('.canvas-objects button').innerText(), 'Draft')
        assert.equal(await page.getByTitle('Select', {exact: true}).getAttribute('aria-pressed'), 'true')
    })
}

for (const {tool, button} of cartesian({
    tool: ['t', 'r'],
    button: ['Previous match', 'Next match'],
})) {
    test(`tabbing to search buttons keeps cut, copy and paste off the canvas [${tool}, ${button}]`, async t => {
        const page = await editor(t)
        await label(page, tool, 'Orange')
        await page.keyboard.press('Control+f')
        const input = page.getByRole('searchbox')
        await input.fill('Orange')
        await input.press('Tab')
        if (button === 'Next match') {
            await page.keyboard.press('Tab')
        }

        const navigation = page.getByRole('button', {name: button})
        assert.ok(await navigation.evaluate(node => node === document.activeElement))
        const handled = await navigation.evaluate(button => {
            const clipboardData = new DataTransfer()
            clipboardData.setData('text/plain', 'Pear')
            return ['copy', 'cut', 'paste'].filter(type =>
                !button.dispatchEvent(new ClipboardEvent(type, {clipboardData, bubbles: true, cancelable: true})))
        })

        assert.deepEqual(handled, [])
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Orange'])
    })
}

async function checkQueries(page, queries) {
    const input = page.getByRole('searchbox')
    const count = page.getByRole('search').getByRole('status')
    for (const query of queries) {
        await input.fill(query)
        assert.equal(await count.innerText(), '1 of 2', query)
    }
}

for (const {text, tool} of cartesian({
    text: ['ΚΟΣΜΟΣ', 'κοσμοσ'],
    tool: ['r', 'a'],
})) {
    test(`find matches Greek sigma at word and query boundaries in text and labels [${text}, ${tool}]`, async t => {
        const page = await editor(t)
        await label(page, 't', text)
        await label(page, tool, 'κοσμος')
        await page.keyboard.press('Control+f')
        await checkQueries(page, ['ΚΟΣ', 'κος', 'κοσ', 'οσ', 'ΚΟΣΜΟΣ'])
    })
}

for (const {text, tool} of cartesian({
    text: ['Straße', 'STRAẞE'],
    tool: ['r', 'a'],
})) {
    test(`find matches sharp s and its uppercase spellings in text and labels [${text}, ${tool}]`, async t => {
        const page = await editor(t)
        await label(page, 't', text)
        await label(page, tool, 'STRASSE')
        await page.keyboard.press('Meta+f')
        await checkQueries(page, ['STRASSE', 'Straße', 'STRAẞE'])
    })
}

for (const {menu, shortcut} of cartesian({
    menu: ['main', 'zoom', 'context'],
    shortcut: ['Meta+f', 'Control+f'],
})) {
    test(`the find shortcut leaves the main, zoom and context menus and focuses search [${menu}, ${shortcut}]`, async t => {
        const page = await editor(t)
        const input = page.getByRole('searchbox')
        if (menu === 'context') {
            await page.locator('#id-canvas').click({button: 'right', position: {x: 360, y: 200}})
            await page.getByRole('menu').waitFor()
            await page.keyboard.press(shortcut)
            assert.ok(await page.getByRole('menu').isHidden())
        } else {
            const main = page.getByRole('button', {name: 'Main menu'})
            const trigger = menu === 'main' ? main : page.locator('[data-zoom-menu]')
            await trigger.press('ArrowDown')
            assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
            await page.keyboard.press(shortcut)
            assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
        }

        assert.ok(await input.evaluate(node => node === document.activeElement))
        await input.press('Escape')
    })
}

for (const {save, exportImage} of cartesian({
    save: ['Control+s', 'Meta+s'],
    exportImage: ['Meta+Shift+e', 'Control+Shift+e'],
})) {
    test(`board shortcuts save and export while navigating search results [${save}, ${exportImage}]`, async t => {
        const page = await editor(t)
        await label(page, 't', 'Sample')
        await page.keyboard.press('Control+f')
        const input = page.getByRole('searchbox')
        await input.fill('Sample')
        const [file] = await Promise.all([page.waitForEvent('download'), input.press(save)])
        assert.equal(file.suggestedFilename(), 'Whiteboard.board')
        assert.equal(await input.inputValue(), 'Sample')
        await input.press('Tab')
        const previous = page.getByRole('button', {name: 'Previous match'})
        assert.ok(await previous.evaluate(node => node === document.activeElement))
        await page.keyboard.press(exportImage)
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        assert.equal(await dialog.getByRole('button', {name: 'Selection'}).getAttribute('aria-pressed'), 'true')
        assert.ok(await input.isHidden())
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas:focus').waitFor()
        await page.keyboard.press('Control+f')
        assert.ok(await input.evaluate(node => node === document.activeElement))
    })
}

for (const {width, pageScaleFactor} of cartesian({
    width: [1280, 390],
    pageScaleFactor: [2, 3],
})) {
    test(`find keeps the input, count and navigation inside a ${width}px viewport at ${pageScaleFactor}×`, async t => {
        const page = await editor(t)
        await label(page, 't', 'hello')
        const session = await page.context().newCDPSession(page)
        await page.setViewportSize({width, height: 720})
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
    })
}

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

for (const {width, pageScaleFactor} of cartesian({
    width: [320, 390],
    pageScaleFactor: [3, 2],
})) {
    test(`find keeps matching text visible through magnification and rotation [${width}px, ${pageScaleFactor}×]`, async t => {
        const page = await editor(t)
        await label(page, 't', 'hello')
        await page.setViewportSize({width, height: 540})
        await page.keyboard.press('Control+f')
        await page.getByRole('searchbox').fill('hello')
        const session = await page.context().newCDPSession(page)
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor})
        await waitForVisibleText(page)
        await page.setViewportSize({width: 540, height: width})
        await waitForVisibleText(page)
        await page.setViewportSize({width: 720, height: 390})
        await waitForVisibleText(page)
        await page.getByRole('searchbox').fill('missing')
        await page.getByText('No results').waitFor()
        await page.getByRole('searchbox').fill('hello')
        await waitForVisibleText(page)
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 1})
        await page.locator('.attr-container').waitFor()
        await waitForVisibleText(page)
    })
}

for (const {tool, composition} of cartesian({
    tool: ['r', 'a'],
    composition: ['ni', '🖌️'],
})) {
    test(`find folds ligatures and equivalent Greek forms and keeps the match after cancelled composition [${tool}, ${composition}]`, async t => {
        const page = await editor(t)
        await label(page, 't', 'abc1 oﬃce 5µm ΐ')
        await label(page, tool, 'abc2 OFFICE 5ΜM Ϊ́')
        await page.keyboard.press('Control+f')
        const search = page.getByRole('searchbox')
        const count = page.getByRole('search').getByRole('status')
        await checkQueries(page, ['OFFICE', '5ΜM', 'ΐ'.toUpperCase(), 'abc'])

        await search.press('Enter')
        const session = await page.context().newCDPSession(page)
        for (const text of [composition, '']) {
            await session.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length})
            assert.equal(await count.innerText(), '2 of 2')
            assert.match(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), /^abc1/)
        }

        assert.equal(await search.inputValue(), 'abc')
    })
}

for (const {tool, align} of cartesian({
    tool: ['r', 'o', 'd'],
    align: ['left', 'center'],
})) {
    test(`find keeps oversized shape labels readable [${tool}, ${align}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 1)
        await page.keyboard.press(tool)
        await drag(page, [300, 110], [1210, 630])
        await setZoom(page, 100)
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('Review')
        await page.getByRole('button', {name: 'Align text ' + align, exact: true}).click()
        await page.locator('#id-text').press('Escape')
        await page.keyboard.press('Control+f')
        await page.getByRole('searchbox').fill('Review')
        assert.equal(await zoomPercent(page), '100')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Review')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Enter')
        const box = await page.locator('#id-text').evaluate(input => {
            const range = document.createRange()
            range.selectNodeContents(input)
            return range.getBoundingClientRect().toJSON()
        })

        assert.ok(box.left > 0 && box.right < 1280 && box.top > 0 && box.bottom < 720, JSON.stringify(box))
    })
}

for (const {width, tool} of cartesian({
    width: [701, 760],
    tool: ['r', 'o'],
})) {
    test(`find keeps the last line of a label clear of the minimap [${width}px, ${tool}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 1)
        await page.keyboard.press(tool)
        await drag(page, [320, 120], [1150, 580])
        await setZoom(page, 100)
        await page.keyboard.press('Enter')
        const input = page.locator('#id-text')
        await input.fill('Long label words 0123456789 abcdefghijklmnop\nSecond\nThird\nFourth\nFifth\nReview')
        await page.getByRole('button', {name: 'Align text left', exact: true}).click()
        await input.press('Escape')
        await page.getByLabel('Stroke color').click()
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.getByRole('button', {name: 'Minimap', exact: true}).click()
        await page.setViewportSize({width, height: 500})
        await page.keyboard.press('Control+f')
        await page.getByRole('searchbox').fill('Review')
        assert.equal(await page.getByRole('search').getByRole('status').innerText(), '1 of 1')
        assert.ok(await page.locator('.minimap').isVisible())
        await waitForVisibleText(page)
    })
}
