const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {pathToFileURL} = require('node:url')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, command, drag, getBrowser, savePngPreview, setZoom} = require('../test-support/editor.cjs')

for (const {ratio, frame} of cartesian({
    ratio: [1.5, 1.25],
    frame: [
        {width: 200, height: 170, end: [510, 320]},
        {width: 180, height: 200, end: [490, 350]},
    ],
})) {
    test(`PNG export defaults to fractional display resolution and accepts manual scales [${ratio}×, ${frame.width}×${frame.height}]`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor: ratio})
        t.after(() => page.close())
        await page.goto(pathToFileURL('dist/index.html').href)
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await page.keyboard.press('r')
        await drag(page, [350, 190], frame.end)
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        for (const scale of [ratio, 1, 2]) {
            await page.keyboard.press('Control+Shift+e')
            if (scale !== ratio) {
                await button(scale + '×').click()
            }

            const width = Math.ceil(frame.width * scale)
            const height = Math.ceil(frame.height * scale)
            const size = await dialog.getByRole('status').innerText()
            const file = await savePngPreview(page, dialog)
            const png = await readFile(await file.path())
            assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height])
            assert.equal(size, `${width} × ${height} px`)
        }
    })
}

for (const {end, scale} of cartesian({
    end: [[540, 360], [500, 320]],
    scale: [1, 2],
})) {
    test(`a large canvas can be exported again after reducing scale [${end}, ${scale}×]`, async t => {
        const page = await editor(t)
        await setZoom(page, 5)
        await page.keyboard.press('r')
        await drag(page, [340, 200], end)
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        await button('Canvas').click()
        assert.equal(await button('All').count(), 0)
        await button('3×').click()
        assert.ok(await button('Save PNG').isDisabled())
        assert.ok(await button('Copy PNG').isDisabled())
        assert.match(await dialog.getByRole('alert').innerText(), /too large/i)
        await button(scale + '×').click()
        assert.ok(await button('Save PNG').isEnabled())
        assert.ok(await dialog.getByRole('alert').isHidden())
    })
}

for (const {width, scale} of cartesian({
    width: [120, 160],
    scale: [2, 3],
})) {
    test(`Export image previews the selection and downloads its transparent PNG at the chosen scale [${width}px, ${scale}×]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [410, 300])
        await page.keyboard.press('r')
        await drag(page, [650, 240], [650 + width, 320])

        await command(page, 'Export image')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        const size = dialog.getByRole('status')
        assert.equal(await button('Selection').getAttribute('aria-pressed'), 'true')
        assert.equal(await size.textContent(), `${width + 40} × 120 px`)
        await button('Canvas').click()
        assert.equal(await size.textContent(), `${width + 360} × 120 px`)
        await button('Selection').click()
        await button(scale + '×').click()
        await button('Transparent').click()
        const dimensions = [(width + 40) * scale, 120 * scale]
        assert.equal(await size.textContent(), dimensions.join(' × ') + ' px')
        const preview = await dialog.locator('canvas').evaluate(canvas => canvas.toDataURL())
        const download = await savePngPreview(page, dialog)
        const bytes = await readFile(await download.path())
        assert.equal(download.suggestedFilename(), 'Whiteboard.png')
        assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions)
        const samples = await page.evaluate(async ({data, preview, scale}) => {
            async function pixels(src) {
                const image = new Image()
                image.src = src
                await image.decode()
                const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
                ctx.drawImage(image, 0, 0)
                return [0, 20 * scale + 1, 50 * scale].map(x => [...ctx.getImageData(x, 40 * scale, 1, 1).data])
            }

            return [await pixels(data), await pixels(preview)]
        }, {data: 'data:image/png;base64,' + bytes.toString('base64'), preview, scale})

        assert.deepEqual(samples[0], [[0, 0, 0, 0], [30, 30, 30, 255], [0, 0, 0, 0]])
        assert.deepEqual(samples[1], samples[0])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
    })
}

for (const {modifier, width} of cartesian({
    modifier: ['Meta', 'Control'],
    width: [120, 180],
})) {
    test(`Export shortcut uses the canvas without selection and Escape returns to drawing [${modifier}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [330 + width, 320])
        await page.mouse.click(560, 360)
        await page.keyboard.press(modifier + '+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        assert.equal(await dialog.getByRole('button', {name: 'Selection'}).isEnabled(), false)
        assert.equal(await dialog.getByRole('status').textContent(), `${width + 40} × 120 px`)
        await page.keyboard.press('Escape')
        await dialog.waitFor({state: 'hidden'})
        await page.keyboard.press('r')
        await drag(page, [550, 240], [670, 320])
        assert.equal(await page.locator('.canvas-objects button').count(), 2)
    })
}

for (const {area, scale} of cartesian({
    area: [{name: 'Selection', width: 160}, {name: 'Canvas', width: 480}],
    scale: [3, 2],
})) {
    test(`copy failures retain the selected options and allow saving the same PNG [${area.name}, ${scale}×]`, async t => {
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
        if (area.name === 'Canvas') {
            await button(area.name).click()
        }

        await button('Transparent').click()
        await button(scale + '×').click()
        await button('Copy PNG').click()
        await dialog.getByRole('alert').waitFor()
        assert.equal(await button('Transparent').getAttribute('aria-pressed'), 'true')
        assert.equal(await button(area.name).getAttribute('aria-pressed'), 'true')
        assert.equal(await button(scale + '×').getAttribute('aria-pressed'), 'true')
        const file = await savePngPreview(page, dialog)
        const png = await readFile(await file.path())
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [area.width * scale, 120 * scale])
        assert.deepEqual(png, Buffer.from(await page.evaluate(() => window.attemptedCopy)))
    })
}

for (const {viewport, end} of cartesian({
    viewport: [{width: 750, height: 375}, {width: 320, height: 568}],
    end: [[500, 260], [580, 115]],
})) {
    test(`oversized drawings explain disabled PNG actions even on a short screen [${viewport.width}×${viewport.height}, ${end}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width: 750, height: 375})
        await page.locator('#id-canvas').dispatchEvent('wheel', {ctrlKey: true, deltaY: 2000, clientX: 400, clientY: 200})
        await page.keyboard.press('r')
        await drag(page, [240, 100], end)
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('alert').waitFor()
        await page.setViewportSize(viewport)
        assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isDisabled())
        assert.ok(await dialog.getByRole('alert').evaluate(node => {
            const box = node.getBoundingClientRect()
            return [box.top + 1, box.bottom - 1].every(y => node.contains(document.elementFromPoint(box.left + 5, y)))
        }))
    })
}

for (const {action, scale} of cartesian({
    action: ['Copy PNG', 'Save PNG'],
    scale: [1, 2],
})) {
    test(`PNG encoding failure keeps the dialog open and identifies the failed step [${action}, ${scale}×]`, async t => {
        const page = await editor(t)
        await page.evaluate(() => {
            HTMLCanvasElement.prototype.toBlob = callback => callback(null)
            navigator.clipboard.write = async ([item]) => item.getType('image/png')
        })

        await command(page, 'Export image')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        if (scale !== 1) {
            await dialog.getByRole('button', {name: scale + '×', exact: true}).click()
        }

        await dialog.getByRole('button', {name: action}).click()
        await dialog.getByText('Could not create a PNG.').waitFor()
        assert.ok(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled())
    })
}

for (const {format, key} of cartesian({
    format: [{name: 'PNG', copy: 'Copy PNG'}, {name: 'SVG', copy: 'Copy SVG code'}],
    key: ['Delete', 'Backspace'],
})) {
    test(`pending and failed clipboard writes keep Delete inside the dialog [${format.name}, ${key}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [450, 320])
        await page.evaluate(() => {
            navigator.clipboard.write = () => new Promise((_resolve, reject) => {
                window.denyWrite = () => reject(new DOMException('Denied', 'NotAllowedError'))
            })

            navigator.clipboard.writeText = navigator.clipboard.write
        })

        await command(page, 'Export image')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        if (format.name === 'SVG') {
            await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        }

        await dialog.getByRole('button', {name: format.copy, exact: true}).click()
        for (const state of ['pending', 'failed']) {
            if (state === 'failed') {
                await page.evaluate(() => window.denyWrite())
                await dialog.getByRole('alert').waitFor()
            }

            await page.keyboard.press(key)
            assert.equal(await page.locator('.canvas-objects button').count(), 1, state)
            assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), state)
        }
    })
}

const compactScreens = [[844, 390], [750, 375], [320, 568]]
for (const {screens, scale} of cartesian({
    screens: [compactScreens, [...compactScreens].reverse()],
    scale: [3, 2],
})) {
    const sequence = screens.map(size => size.join('×')).join('→')
    test(`switching export formats on short and narrow screens keeps every choice visible and restores PNG scale [${sequence}, ${scale}×]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [450, 320])
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        await button(scale + '×').click()
        for (const [width, height] of screens) {
            await page.setViewportSize({width, height})
            for (const format of ['SVG', 'PNG']) {
                await button(format).click()
                assert.ok(await dialog.locator('.fields').evaluate(fields =>
                    fields.scrollHeight <= fields.clientHeight && fields.scrollWidth <= fields.clientWidth
                ), format + ' controls clipped at ' + width)

                const expected = format === 'SVG' ? '160 × 120 px' : `${160 * scale} × ${120 * scale} px`
                assert.equal(await dialog.getByRole('status').innerText(), expected)
            }

            assert.equal(await button(scale + '×').getAttribute('aria-pressed'), 'true')
        }
    })
}

for (const {background, width} of cartesian({
    background: ['Paper', 'Transparent'],
    width: [120, 200],
})) {
    test(`Copy SVG code retries with the preview source after a denied clipboard write [${background}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [330 + width, 320])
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
        if (background === 'Transparent') {
            await dialog.getByRole('button', {name: background}).click()
        }

        const source = await dialog.getByAltText('SVG preview').evaluate(async image => (await fetch(image.src)).text())
        const copy = dialog.getByRole('button', {name: 'Copy SVG code'})
        await copy.click()
        await dialog.getByRole('alert').waitFor()
        await copy.click()
        await dialog.waitFor({state: 'hidden'})
        assert.deepEqual(await page.evaluate(() => [window.attempt, window.copied]), [source, source])
    })
}

for (const {menu, modifier} of cartesian({
    menu: ['file', 'zoom'],
    modifier: ['Control', 'Meta'],
})) {
    test(`file and zoom menus pass the export shortcut through to the same preview [${menu}, ${modifier}]`, async t => {
        const page = await editor(t)
        const file = page.getByRole('button', {name: 'Main menu'})
        const trigger = menu === 'file' ? file : page.locator('[data-zoom-menu]')
        await trigger.press('ArrowDown')
        await page.keyboard.press(modifier + '+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
        await page.keyboard.press('Escape')
        await dialog.waitFor({state: 'hidden'})
    })
}

for (const {text, scale} of cartesian({
    text: ['Later', 'One\nTwo'],
    scale: [1, 2],
})) {
    test(`a paste that finishes behind the preview cannot change the downloaded drawing [${JSON.stringify(text)}, ${scale}×]`, async t => {
        const page = await editor(t)
        await page.evaluate(text => {
            navigator.clipboard.read = () => new Promise(resolve => {
                window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob([text])}])
            })
        }, text)

        await page.mouse.click(460, 250, {button: 'right'})
        await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        if (scale !== 1) {
            await dialog.getByRole('button', {name: scale + '×', exact: true}).click()
        }

        await page.evaluate(() => window.finishPaste())
        await page.locator('.canvas-objects button').waitFor()
        const size = await dialog.getByRole('status').innerText()
        assert.equal(size, `${1000 * scale} × ${800 * scale} px`)
        const file = await savePngPreview(page, dialog)
        const png = await readFile(await file.path())
        assert.equal(png.readUInt32BE(16) + ' × ' + png.readUInt32BE(20) + ' px', size)
        const blank = await page.evaluate(async src => {
            const image = new Image()
            image.src = src
            await image.decode()
            const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
            context.drawImage(image, 0, 0)
            const pixels = context.getImageData(0, 0, image.width, image.height)
            return pixels.data.every(channel => channel === 255)
        }, 'data:image/png;base64,' + png.toString('base64'))

        assert.ok(blank, 'The exported preview should contain only white paper')
    })
}

for (const {ratio, frame} of cartesian({
    ratio: [1.6, 2.001],
    frame: [
        {width: 5000, height: 5000, zoom: 5, end: [598, 438]},
        {width: 200, height: 170, zoom: 100, end: [510, 320]},
    ],
})) {
    test(`display resolution uses the exact ${ratio}× scale for a ${frame.width} × ${frame.height} frame`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor: ratio})
        t.after(() => page.close())
        await page.goto(pathToFileURL('dist/index.html').href)
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        if (frame.zoom !== 100) {
            await setZoom(page, frame.zoom)
        }

        await page.keyboard.press('r')
        await drag(page, [350, 190], frame.end)
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const selected = dialog.getByRole('button', {name: ratio + '×', pressed: true, exact: true})
        assert.ok(await selected.isVisible())
        const width = Math.ceil(frame.width * ratio)
        const height = Math.ceil(frame.height * ratio)
        assert.equal(await dialog.getByRole('button', {name: 'Save PNG'}).isEnabled(), width * height <= 64000000)
        assert.equal(await dialog.getByRole('status').textContent(), `${width} × ${height} px`)
        assert.equal(await dialog.getByRole('button', {name: '2×', exact: true}).count(), 1)
    })
}

for (const {close, failure} of cartesian({
    close: ['Escape', 'Close'],
    failure: [{message: 'Permission denied', alert: 'Permission denied'}, {message: '', alert: 'Export failed.'}],
})) {
    test(`a failed clipboard write reports an error after the preview closes [${close}, ${failure.alert}]`, async t => {
        const page = await editor(t, () => {
            navigator.clipboard.writeText = () => new Promise((_resolve, reject) => {
                window.denyWrite = message => reject(new Error(message))
            })
        })

        await command(page, 'Export image')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        await dialog.getByRole('button', {name: 'Copy SVG code'}).click()
        if (close === 'Escape') {
            await page.keyboard.press('Escape')
        } else {
            await dialog.getByRole('button', {name: 'Close'}).click()
        }

        await dialog.waitFor({state: 'detached'})
        await page.evaluate(message => window.denyWrite(message), failure.message)
        assert.equal(await page.getByRole('alert').innerText(), failure.alert)
    })
}

for (const {count, background} of cartesian({
    count: [1, 2],
    background: ['Paper', 'Transparent'],
})) {
    test(`switching SVG background keeps the same embedded image encoding [${count} images, ${background}]`, async t => {
        const page = await editor(t)
        const buffer = await readFile('test/fixtures/tile.png')
        const files = ['tile.png', 'second.png'].slice(0, count).map(name => ({name, mimeType: 'image/png', buffer}))
        await page.locator('#layer-upload').setInputFiles(files)
        await page.locator('.canvas-objects button').nth(count - 1).waitFor()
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
        const paper = background === 'Paper'
        if (!paper) {
            await dialog.getByRole('button', {name: background}).click()
        }

        for (const name of ['SVG', paper ? 'Transparent' : 'Paper', background]) {
            await dialog.getByRole('button', {name, exact: true}).click()
            await dialog.getByAltText('SVG preview').evaluate(image => image.decode())
            assert.equal(await page.evaluate(() => window.encodes), count)
        }
    })
}

for (const {ratio, width} of cartesian({
    ratio: [1.1, 1.12],
    width: [100, 200],
})) {
    test(`a decimal scale with an integral pixel count does not add a row or column [${ratio}×, ${width}px]`, async t => {
        const page = await editor(t, null, {deviceScaleFactor: ratio})
        await page.keyboard.press('r')
        await drag(page, [300, 220], [300 + width - 40, 280])
        await page.keyboard.press('Control+Shift+e')
        const expected = `${Math.round(width * ratio)} × ${Math.round(100 * ratio)} px`
        assert.equal(await page.locator('dialog output').innerText(), expected)
    })
}

for (const {axis, distance, method} of cartesian({
    axis: ['deltaX', 'deltaY'],
    distance: [200000, -200000],
    method: ['opacity', 'clear stroke'],
})) {
    test(`transparent distant objects cannot enlarge the visible canvas or block PNG export [${axis}, ${distance}, ${method}]`, async t => {
        const page = await editor(t)
        for (const delta of [0, distance]) {
            await page.locator('#id-canvas').dispatchEvent('wheel', {[axis]: delta})
            await page.keyboard.press('r')
            await drag(page, [400, 200], [520, 300])
        }

        if (method === 'opacity') {
            await page.getByLabel('Opacity').fill('0')
        } else {
            await page.getByLabel('Stroke color').click()
            await page.keyboard.press('q')
            await page.keyboard.press('Escape')
        }

        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
        assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
        assert.ok(await dialog.getByText('Save PNG').isEnabled())
        await dialog.getByText('SVG', {exact: true}).click()
        assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
    })
}

async function uploadLayers(page, layers) {
    const paper = {color: '#ffffff', grid: false}
    const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, name: 'Box', layers, paper}))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'box.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([size, header]),
    })

    await page.locator('.canvas-objects button').nth(layers.length - 1).waitFor()
}

for (const {origin, scale} of cartesian({
    origin: [999999800, -1000000000],
    scale: [1, 3],
})) {
    test(`PNG retains the same pixels near the board coordinate limits [${origin}, ${scale}×]`, async t => {
        async function exportAt(x) {
            const page = await editor(t)
            const style = {color: '#1e1e1e', border: 2, opacity: 100, pattern: 'Solid', groupIds: []}
            const layers = [
                {...style, type: 'rect', nodeId: 'box', x, y: x, w: 120, h: 100, fill: 'none'},
                {...style, type: 'arrow', route: 'Elbow', fromX: x + 10, fromY: x + 10, toX: x + 98, toY: x + 85},
            ]

            await uploadLayers(page, layers)
            await page.keyboard.press('Control+Shift+e')
            const dialog = page.getByRole('dialog', {name: 'Export image'})
            await dialog.getByRole('button', {name: 'Transparent'}).click()
            await dialog.getByRole('button', {name: scale + '×', exact: true}).click()
            const download = await savePngPreview(page, dialog)
            return readFile(await download.path())
        }

        const reference = await exportAt(0)
        assert.equal(reference.readUInt32BE(16), 160 * scale)
        assert.ok(reference.equals(await exportAt(origin)))
    })
}

for (const {tool, content} of cartesian({
    tool: ['r', 'o'],
    content: ['label', 'fill'],
})) {
    test(`clearing a stroke keeps visible ${content} in the exported bounds [${tool}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await drag(page, [400, 200], [520, 300])
        if (content === 'label') {
            await page.keyboard.press('Enter')
            await page.locator('#id-text').fill('Keep')
            await page.keyboard.press('Escape')
        } else {
            await page.getByRole('button', {name: 'Fill Sky'}).click()
        }

        await page.getByLabel('Stroke color').click()
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
        assert.ok(await dialog.locator('canvas').evaluate(canvas =>
            canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)))
    })
}

for (const {axis, size} of cartesian({
    axis: ['w', 'h'],
    size: [32727, 32727.01],
})) {
    test(`PNG limits account for fractional world coordinates [${axis}, ${size}]`, async t => {
        const page = await editor(t)
        const style = {color: '#1e1e1e', fill: 'none', border: 2, opacity: 100, pattern: 'Solid', groupIds: []}
        const rect = {type: 'rect', nodeId: 'box', x: 128072.004, y: 128072.004, w: 100, h: 100, [axis]: size}
        await uploadLayers(page, [{...rect, ...style}])

        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const pixels = Math.ceil(size + 40)
        const dimensions = axis === 'w' ? [pixels, 140] : [140, pixels]
        assert.equal(await dialog.locator('output').innerText(), dimensions.join(' × ') + ' px')
        for (const name of ['Save PNG', 'Copy PNG']) {
            assert.equal(await dialog.getByRole('button', {name}).isEnabled(), pixels <= 32767)
        }
    })
}

for (const {type, scale} of cartesian({
    type: ['arrow', 'rect'],
    scale: [2, 3],
})) {
    test(`PNG reuses the measured label layout at every scale [${type}, ${scale}×]`, async t => {
        const page = await editor(t)
        const arrow = type === 'arrow'
        const text = arrow ? 'ok' : 'This diagram label wraps to multiple lines'
        const label = {text, font: '20px system-ui', color: '#ff0000'}
        const style = {type, label, color: '#1e1e1e', border: 2, opacity: 100, pattern: 'Solid', groupIds: []}
        const arrowAtLabelThreshold = {...style, route: 'Straight', fromX: -584, fromY: 0, toX: -482.3123875858736, toY: 0}
        const box = {...style, nodeId: 'box', x: 100, y: 100, w: 132, h: 100, fill: 'none'}
        await uploadLayers(page, [arrow ? arrowAtLabelThreshold : box])
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        await page.evaluate(() => {
            const measure = CanvasRenderingContext2D.prototype.measureText
            window.labelMeasurements = 0
            CanvasRenderingContext2D.prototype.measureText = function (line) {
                window.labelMeasurements++
                return measure.call(this, line)
            }
        })

        await dialog.getByRole('button', {name: scale + '×', exact: true}).click()
        const firstRow = await dialog.locator('canvas').evaluate(canvas => {
            const {width, height} = canvas
            const {data} = canvas.getContext('2d').getImageData(0, 0, width, height)
            const red = data.findIndex((channel, i) => i % 4 === 0 && channel > 200 && data[i + 3] > 0)
            return Math.floor(red / (4 * width))
        })

        assert.ok(firstRow >= 20 * scale, 'label must stay inside the PNG padding')
        assert.equal(await page.evaluate(() => window.labelMeasurements), 0)
    })
}
