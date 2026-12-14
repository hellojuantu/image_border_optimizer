const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {pathToFileURL} = require('node:url')
const {editor, command, drag, getBrowser, setZoom} = require('../test-support/editor.cjs')

test('PNG export defaults to fractional display resolution and accepts manual scales', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 1.5})
    t.after(() => page.close())
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.locator('.image-block').waitFor({state: 'attached'})
    await page.keyboard.press('r')
    await drag(page, [350, 190], [510, 320])
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    for (const scale of [1.5, 1, 2]) {
        await page.keyboard.press('Control+Shift+e')
        if (scale !== 1.5) {
            await button(scale + '×').click()
        }

        const size = await dialog.getByRole('status').innerText()
        const [file] = await Promise.all([page.waitForEvent('download'), button('Save PNG').click()])
        const png = await readFile(await file.path())
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [200 * scale, 170 * scale])
        assert.equal(size, 200 * scale + ' × ' + 170 * scale + ' px')
        await dialog.waitFor({state: 'hidden'})
    }
})

test('a pending PNG keeps its canvas name when the source is deleted during encoding', async t => {
    const page = await editor(t, () => {
        const encode = HTMLCanvasElement.prototype.toBlob
        HTMLCanvasElement.prototype.toBlob = function(callback, ...args) {
            encode.call(this, blob => {
                window.finishEncoding = () => callback(blob)
            }, ...args)
        }
    })

    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await command(page, 'New canvas')
    await page.getByRole('button', {name: 'Export canvas'}).first().click()
    await page.getByRole('button', {name: 'Save PNG'}).click()
    await page.waitForFunction(() => !!window.finishEncoding)
    await page.keyboard.press('Escape')
    await page.getByRole('button', {name: 'Delete canvas'}).first().click()
    await page.getByRole('button', {name: 'Delete', exact: true}).click()
    assert.equal(await page.locator('.image-block').count(), 1)
    const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.finishEncoding())])
    const png = await readFile(await file.path())
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [160, 120])
    assert.equal(file.suggestedFilename(), 'Whiteboard.png')
})

for (const save of ['Save ZIP', 'Save files']) {
    test(save + ' checks all canvas sizes from either row and recovers after changing scale or area', async t => {
        function saveSeparately() {
            localStorage.setItem('EXPORT_MODE', JSON.stringify({value: 'separate'}))
            window.showDirectoryPicker = async () => navigator.storage.getDirectory()
        }

        const page = await editor(t, save === 'Save files' ? saveSeparately : undefined)

        await command(page, 'New canvas')
        await setZoom(page, 5)
        await page.keyboard.press('r')
        await drag(page, [340, 200], [540, 360])
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        const alert = dialog.getByRole('alert')
        for (const row of await page.getByRole('button', {name: 'Export canvas'}).all()) {
            await row.click()
            await button('All').click()
            await button('3×').click()
            assert.ok(await button(save).isDisabled())
            assert.match(await alert.innerText(), /too large/i)
            await button('1×').click()
            assert.ok(await button(save).isEnabled())
            assert.ok(await alert.isHidden())
            await page.keyboard.press('Escape')
        }

        await page.getByRole('button', {name: 'Export canvas'}).first().click()
        await button('3×').click()
        await button('All').click()
        assert.ok(await button(save).isDisabled())
        await button('Canvas').click()
        assert.ok(await button('Save PNG').isEnabled())
        assert.ok(await alert.isHidden())
    })
}

test('Export image previews the selection and downloads its transparent PNG at the chosen scale', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [410, 300])
    await page.keyboard.press('r')
    await drag(page, [650, 240], [770, 320])

    await command(page, 'Export image')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    const size = dialog.getByRole('status')
    assert.equal(await button('Selection').getAttribute('aria-pressed'), 'true')
    assert.equal(await size.textContent(), '160 × 120 px')
    await button('Canvas').click()
    assert.equal(await size.textContent(), '480 × 120 px')
    await button('Selection').click()
    await button('2×').click()
    await button('Transparent').click()
    assert.equal(await size.textContent(), '320 × 240 px')
    const preview = await dialog.locator('canvas').evaluate(canvas => canvas.toDataURL())
    const [download] = await Promise.all([page.waitForEvent('download'), button('Save PNG').click()])
    const bytes = await readFile(await download.path())
    assert.equal(download.suggestedFilename(), 'Whiteboard.png')
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [320, 240])
    const samples = await page.evaluate(async ({data, preview}) => {
        async function pixels(src) {
            const image = new Image()
            image.src = src
            await image.decode()
            const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
            ctx.drawImage(image, 0, 0)
            return [0, 41, 100].map(x => [...ctx.getImageData(x, 80, 1, 1).data])
        }

        return [await pixels(data), await pixels(preview)]
    }, {data: 'data:image/png;base64,' + bytes.toString('base64'), preview})

    assert.deepEqual(samples[0], [[0, 0, 0, 0], [30, 30, 30, 255], [0, 0, 0, 0]])
    assert.deepEqual(samples[1], samples[0])
    await dialog.waitFor({state: 'hidden'})
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.layer-label').count(), 1)
})

test('Export shortcut uses the canvas without selection and Escape returns to drawing', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.mouse.click(560, 360)
    await page.keyboard.press('Meta+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('button', {name: 'Selection'}).isEnabled(), false)
    assert.equal(await dialog.getByRole('status').textContent(), '160 × 120 px')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state: 'hidden'})
    await page.keyboard.press('r')
    await drag(page, [550, 240], [670, 320])
    assert.equal(await page.locator('.layer-label').count(), 2)
})

test('copy failures retain the selected options and allow saving the same PNG', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.keyboard.press('r')
    await drag(page, [650, 240], [770, 320])
    await page.evaluate(() => {
        navigator.clipboard.write = async ([item]) => {
            const png = await item.getType('image/png')
            window.attemptedCopy = [...new Uint8Array(await png.arrayBuffer())]
            throw new DOMException('Denied', 'NotAllowedError')
        }
    })

    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('Transparent').click()
    await button('3×').click()
    await button('Copy PNG').click()
    await dialog.getByRole('alert').waitFor()
    assert.equal(await button('Transparent').getAttribute('aria-pressed'), 'true')
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save PNG').click()])
    const png = await readFile(await file.path())
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [480, 360])
    assert.deepEqual(png, Buffer.from(await page.evaluate(() => window.attemptedCopy)))
    await dialog.waitFor({state: 'hidden'})
})

test('oversized drawings explain disabled PNG actions even on a short screen', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 750, height: 375})
    await page.locator('#id-canvas').dispatchEvent('wheel', {ctrlKey: true, deltaY: 2000, clientX: 400, clientY: 200})
    await page.keyboard.press('r')
    await drag(page, [240, 100], [500, 260])
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('alert').waitFor()
    for (const [width, height] of [[750, 375], [320, 568]]) {
        await page.setViewportSize({width, height})
        assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isDisabled())
        assert.ok(await dialog.getByRole('alert').evaluate(node => {
            const box = node.getBoundingClientRect()
            return [box.top + 1, box.bottom - 1].every(y => node.contains(document.elementFromPoint(box.left + 5, y)))
        }))
    }
})

test('PNG encoding failure keeps the dialog open and identifies the failed step', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        HTMLCanvasElement.prototype.toBlob = callback => callback(null)
        navigator.clipboard.write = async ([item]) => item.getType('image/png')
    })

    await command(page, 'Export image')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Copy PNG'}).click()
    await dialog.getByText('Could not create a PNG.').waitFor()
    assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled())
})

test('pending and failed clipboard writes keep Delete inside the dialog', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.evaluate(() => {
        navigator.clipboard.write = () => new Promise((_resolve, reject) => {
            window.denyWrite = () => reject(new DOMException('Denied', 'NotAllowedError'))
        })
    })

    await command(page, 'Export image')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Copy PNG'}).click()
    for (const state of ['pending', 'failed']) {
        if (state === 'failed') {
            await page.evaluate(() => window.denyWrite())
            await dialog.getByRole('alert').waitFor()
        }

        await page.keyboard.press('Delete')
        assert.equal(await page.locator('.layer-label').count(), 1, state)
        assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), state)
    }
})

test('switching export formats on short and narrow screens keeps every choice visible and restores PNG scale', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('3×').click()
    for (const [width, height] of [[844, 390], [750, 375], [320, 568]]) {
        await page.setViewportSize({width, height})
        for (const format of ['SVG', 'PNG']) {
            await button(format).click()
            assert.ok(await dialog.locator('.fields').evaluate(fields =>
                fields.scrollHeight <= fields.clientHeight && fields.scrollWidth <= fields.clientWidth
            ), format + ' controls clipped at ' + width)

            assert.equal(await dialog.getByRole('status').innerText(), format === 'SVG' ? '160 × 120 px' : '480 × 360 px')
        }
    }
})

test('Copy SVG code retries with the preview source after a denied clipboard write', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.evaluate(() => {
        navigator.clipboard.writeText = async source => {
            if (!window.attempt) {
                window.attempt = source
                throw new DOMException('Denied', 'NotAllowedError')
            }

            window.copied = source
        }
    })

    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    const source = await dialog.getByAltText('SVG preview').evaluate(async image => (await fetch(image.src)).text())
    const copy = dialog.getByRole('button', {name: 'Copy SVG code'})
    await copy.click()
    await dialog.getByRole('alert').waitFor()
    await copy.click()
    await dialog.waitFor({state: 'hidden'})
    assert.deepEqual(await page.evaluate(() => [window.attempt, window.copied]), [source, source])
})

test('canvas rows open the shared preview for the whole named canvas without switching selection', async t => {
    const page = await editor(t)
    const rows = page.locator('.image-block')
    const preview = page.getByRole('dialog', {name: 'Export image'})
    const action = name => preview.getByRole('button', {name, exact: true})
    const exportRow = index => rows.nth(index).getByRole('button', {name: 'Export canvas'}).click()
    await page.keyboard.press('r')
    await drag(page, [350, 200], [530, 310])
    await exportRow(0)
    assert.equal(await action('Canvas').getAttribute('aria-pressed'), 'true')
    assert.ok(await action('Selection').isEnabled())
    assert.ok(await action('All').isHidden())
    await page.keyboard.press('Escape')
    await command(page, 'New canvas')
    await page.keyboard.press('d')
    await drag(page, [340, 220], [420, 300])
    for (const row of await rows.all()) {
        assert.ok(await row.getByRole('button', {name: 'Delete canvas'}).isVisible())
        assert.ok(await row.getByRole('button', {name: /Export PNG|Copy image/}).isHidden())
    }

    await exportRow(0)
    assert.ok(await action('Selection').isDisabled())
    assert.equal(await preview.getByRole('status').textContent(), 'Whiteboard · 220 × 150 px')
    await action('SVG').click()
    const [file] = await Promise.all([page.waitForEvent('download'), action('Save SVG').click()])
    assert.equal(file.suggestedFilename(), 'Whiteboard.svg')
    assert.match(await readFile(await file.path(), 'utf8'), /width="220" height="150"/)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Diamond'])
    await page.getByRole('button', {name: 'Export', exact: true}).click()
    assert.equal(await action('Selection').getAttribute('aria-pressed'), 'true')
})

test('file and zoom menus pass the export shortcut through to the same preview', async t => {
    const page = await editor(t)
    for (const trigger of [page.getByRole('button', {name: 'Main menu'}), page.locator('[data-zoom-menu]')]) {
        await trigger.press('ArrowDown')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
        await page.keyboard.press('Escape')
        await dialog.waitFor({state: 'hidden'})
    }
})

test('a paste that finishes behind the preview cannot change the downloaded drawing', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        navigator.clipboard.read = () => new Promise(resolve => {
            window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Later'])}])
        })
    })

    await page.mouse.click(460, 250, {button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.waitFor()
    await page.evaluate(() => window.finishPaste())
    await page.locator('.layer-label').waitFor()
    const size = await dialog.getByRole('status').innerText()
    const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', {name: 'Save PNG'}).click()])
    const png = await readFile(await file.path())
    assert.equal(png.readUInt32BE(16) + ' × ' + png.readUInt32BE(20) + ' px', size)
})

test('a long canvas name leaves the dimensions visible at phone width', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    await page.locator('.image-name').last().press('F2')
    await page.getByLabel('File name').fill('Customer onboarding plan - archived marketing designs')
    await page.keyboard.press('Enter')
    await page.setViewportSize({width: 320, height: 568})
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const output = dialog.getByRole('status')
    for (const scale of [1, 2]) {
        await dialog.getByRole('button', {name: scale + '×'}).click()
        const size = 1000 * scale + ' × ' + 800 * scale + ' px'
        assert.ok((await output.textContent()).endsWith(size))
        assert.ok(await output.evaluate(node => {
            const bounds = node.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(node.lastChild)
            const dimensions = range.getBoundingClientRect()
            return dimensions.width > 0 && dimensions.left >= bounds.left && dimensions.right <= bounds.right
        }))
    }
})

test('display resolution uses the exact multiplier shown in the scale list', async t => {
    for (const ratio of [1.6, 2.001]) {
        const page = await getBrowser().newPage({deviceScaleFactor: ratio})
        t.after(() => page.close())
        await page.goto(pathToFileURL('dist/index.html').href)
        await page.locator('.image-block').waitFor({state: 'attached'})
        if (ratio === 1.6) {
            await setZoom(page, 5)
        }

        await page.keyboard.press('r')
        await drag(page, [350, 190], ratio === 1.6 ? [598, 438] : [510, 320])
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const selected = dialog.getByRole('button', {name: ratio + '×', pressed: true, exact: true})
        assert.ok(await selected.isVisible())
        assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled())
        assert.equal(await dialog.getByRole('status').textContent(), ratio === 1.6 ? '8000 × 8000 px' : '401 × 341 px')
        assert.equal(await dialog.getByRole('button', {name: '2×', exact: true}).count(), 1)
    }
})

test('a failed clipboard write reports an error after the preview closes', async t => {
    const page = await editor(t, () => {
        navigator.clipboard.writeText = () => new Promise((_resolve, reject) => {
            window.denyWrite = () => reject(new Error('Permission denied'))
        })
    })

    await command(page, 'Export image')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    await dialog.getByRole('button', {name: 'Copy SVG code'}).click()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state: 'detached'})
    await page.evaluate(() => window.denyWrite())
    assert.equal(await page.getByRole('alert').innerText(), 'Permission denied')
})

test('switching SVG background keeps the same embedded image encoding', async t => {
    const page = await editor(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor()
    await page.keyboard.press('Control+Shift+e')
    await page.evaluate(() => {
        window.encodes = 0
        const encode = HTMLCanvasElement.prototype.toDataURL
        HTMLCanvasElement.prototype.toDataURL = function(...args) {
            window.encodes++
            return encode.apply(this, args)
        }
    })

    const dialog = page.getByRole('dialog', {name: 'Export image'})
    for (const name of ['SVG', 'Transparent', 'Paper']) {
        await dialog.getByRole('button', {name, exact: true}).click()
        await dialog.getByAltText('SVG preview').evaluate(image => image.decode())
        assert.equal(await page.evaluate(() => window.encodes), 1)
    }
})

test('a decimal scale with an integral pixel count does not add a row or column', async t => {
    const page = await editor(t, null, {deviceScaleFactor: 1.1})
    await page.keyboard.press('r')
    await drag(page, [300, 220], [360, 280])
    await page.keyboard.press('Control+Shift+e')
    assert.equal(await page.locator('dialog output').innerText(), '110 × 110 px')
})

test('transparent distant objects cannot enlarge the visible canvas or block PNG export', async t => {
    const page = await editor(t)
    for (const deltaX of [0, 200000]) {
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX})
        await page.keyboard.press('r')
        await drag(page, [400, 200], [520, 300])
    }

    await page.getByLabel('Opacity').fill('0')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
    assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
    assert.ok(await dialog.getByText('Save PNG').isEnabled())
    await dialog.getByText('SVG', {exact: true}).click()
    assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
})
