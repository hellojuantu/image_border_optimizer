const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const JSZip = require('jszip')
const {editor, drag, command, saveAllCanvases} = require('../test-support/editor.cjs')

async function openBatch(t) {
    const page = await editor(t, () => {
        window.showSaveFilePicker = undefined
    })

    await page.keyboard.press('r')
    await drag(page, [340, 200], [440, 270])
    await command(page, 'New canvas')
    await page.locator('.image-active .image-name').press('F2')
    await page.getByRole('textbox', {name: 'File name'}).fill('Whiteboard')
    await page.keyboard.press('Enter')
    await page.keyboard.press('o')
    await drag(page, [370, 220], [490, 320])
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('All').click()
    await button('Transparent').click()
    assert.ok(await button('Copy PNG').isHidden())
    const save = async () => {
        const [file] = await Promise.all([page.waitForEvent('download'), button('Save ZIP').click()])
        await dialog.waitFor({state: 'hidden'})
        assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
        return JSZip.loadAsync(await readFile(await file.path()), {checkCRC32: true})
    }

    return {page, dialog, button, save}
}

test('all canvases use the preview scale and transparent background, including inactive ones', async t => {
    const {page, button, save} = await openBatch(t)
    await button('2×').click()
    const zip = await save()
    assert.deepEqual(Object.keys(zip.files), ['Whiteboard.png', 'Whiteboard (2).png'])
    const sizes = []
    for (const file of Object.values(zip.files)) {
        const bytes = await file.async('uint8array')
        sizes.push(await page.evaluate(async data => {
            const image = await createImageBitmap(new Blob([data]))
            const ctx = new OffscreenCanvas(1, 1).getContext('2d')
            ctx.drawImage(image, 0, 0)
            return [image.width, image.height, ctx.getImageData(0, 0, 1, 1).data[3]]
        }, bytes))
    }

    assert.deepEqual(sizes, [[280, 220, 0], [320, 280, 0]])
})

test('an SVG batch preserves extensions, uses the preview and keeps the area switch usable at 320px', async t => {
    const {page, dialog, button, save} = await openBatch(t)
    await button('SVG').click()
    await page.setViewportSize({width: 320, height: 640})
    assert.ok(await button('Copy SVG code').isHidden())
    const area = dialog.getByRole('group', {name: 'Area'})
    assert.ok(await area.evaluate(row => row.scrollWidth <= row.clientWidth))
    await button('Canvas').click()
    await button('Copy SVG code').waitFor()
    await button('All').click()
    const preview = await dialog.getByAltText('SVG preview').evaluate(async img => (await fetch(img.src)).text())
    const zip = await save()
    assert.deepEqual(Object.keys(zip.files), ['Whiteboard.svg', 'Whiteboard (2).svg'])
    assert.equal(await zip.file('Whiteboard (2).svg').async('string'), preview)
    const first = await zip.file('Whiteboard.svg').async('string')
    assert.match(first, /width="140" height="110"/)
    assert.doesNotMatch(first, /fill="#ffffff"/i)
})

test('a failed ZIP does not leave a stale error on the current canvas', async t => {
    const {page, dialog, button} = await openBatch(t)
    await page.evaluate(() => {
        window.showSaveFilePicker = async () => {
            throw new Error('ZIP failed')
        }
    })

    await button('Save ZIP').click()
    await dialog.getByText('ZIP failed').waitFor()
    await button('Canvas').click()
    assert.ok(await dialog.getByRole('alert').isHidden())
    assert.ok(await button('Save PNG').isEnabled())
})

test('a pending batch keeps the previewed pixels after closing and deleting the selection', async t => {
    const {page, dialog, button} = await openBatch(t)
    const preview = await dialog.locator('canvas').evaluate(canvas => canvas.toDataURL())
    await page.evaluate(() => {
        const encode = HTMLCanvasElement.prototype.toBlob
        HTMLCanvasElement.prototype.toBlob = function(callback, ...args) {
            HTMLCanvasElement.prototype.toBlob = encode
            encode.call(this, blob => {
                window.finishFirst = () => callback(blob)
            }, ...args)
        }
    })

    await button('Save ZIP').click()
    await page.waitForFunction(() => !!window.finishFirst)
    await page.keyboard.press('Escape')
    await dialog.waitFor({state: 'detached'})
    await page.keyboard.press('Delete')
    const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.finishFirst())])
    const zip = await JSZip.loadAsync(await readFile(await file.path()), {checkCRC32: true})
    const png = await zip.file('Whiteboard (2).png').async('base64')
    assert.equal('data:image/png;base64,' + png, preview)
})

for (const save of ['Save ZIP', 'Save files']) {
    test(save + ' reports a failed write after the preview closes', async t => {
        function saveSeparately() {
            localStorage.setItem('EXPORT_MODE', JSON.stringify({value: 'separate'}))
        }

        const page = await editor(t, save === 'Save files' ? saveSeparately : undefined)

        await page.evaluate(() => {
            const file = {
                createWritable: () => new WritableStream({
                    close: () => new Promise((_resolve, reject) => {
                        window.failWrite = () => reject(new Error('Disk full'))
                    }),
                }),
            }

            window.showSaveFilePicker = async () => file
            window.showDirectoryPicker = async () => ({
                async getFileHandle(name, options) {
                    if (!options?.create) {
                        throw new DOMException(name, 'NotFoundError')
                    }

                    return file
                },
            })
        })

        await command(page, 'New canvas')
        await saveAllCanvases(page, save)
        await page.waitForFunction(() => !!window.failWrite)
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Close'}).click()
        await dialog.waitFor({state: 'detached'})
        await page.evaluate(() => window.failWrite())
        assert.equal(await page.getByRole('alert').innerText(), 'Disk full')
        await page.locator('#app[aria-busy=false]').waitFor()
        assert.ok(await page.getByText('Export complete').isHidden())
    })
}

test('the preview and other canvases use the same relative font size in downloaded PNGs', async t => {
    const page = await editor(t, () => {
        window.showSaveFilePicker = undefined
    })

    const label = {text: 'ABC', font: '3em Arial', color: '#000000'}
    const layers = [
        {
            type: 'rect',
            x: 0,
            y: 0,
            w: 350,
            h: 160,
            color: '#000000',
            fill: 'none',
            pattern: 'Solid',
            opacity: 100,
            nodeId: 'box',
            border: 2,
            groupIds: [],
            label,
        },
        {type: 'text', x: 30, y: 175, groupIds: [], ...label},
    ]

    const panels = ['First', 'Second'].map(name => ({name, layers, paper: {grid: false, color: '#ffffff'}}))
    const header = Buffer.from(JSON.stringify({format: 'inktack', version: 4, index: 0, panels}))
    const length = Buffer.alloc(4)
    length.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'labels.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([length, header]),
    })

    await page.getByLabel('Export canvas').first().click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'All', exact: true}).click()
    const expected = await dialog.locator('canvas').evaluate(canvas => canvas.toDataURL().split(',')[1])
    const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByText('Save ZIP').click()])
    const zip = await JSZip.loadAsync(await readFile(await file.path()))
    assert.equal(Object.keys(zip.files).length, 2)
    for (const entry of Object.values(zip.files)) {
        assert.ok((await entry.async('nodebuffer')).equals(Buffer.from(expected, 'base64')), entry.name)
    }
})
