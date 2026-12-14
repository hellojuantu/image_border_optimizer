const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, boardPanel} = require('../test-support/editor.cjs')

test('slow startup shows the loading line and defers file and clipboard controls until restoration finishes', async t => {
    const page = await editor(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.canvas-objects button').waitFor()

    await page.addInitScript(() => {
        const decode = Image.prototype.decode
        Image.prototype.decode = async function() {
            Image.prototype.decode = decode
            await new Promise(resolve => window.resumeImages = resolve)
            return decode.call(this)
        }
    })

    const scripts = Promise.withResolvers()
    await page.route('**/*.js', async route => {
        await scripts.promise
        await route.fallback()
    })

    await page.reload({waitUntil: 'commit'})
    function lineVisible() {
        const workspace = document.getElementById('workspace')
        if (!workspace) {
            return false
        }

        const line = getComputedStyle(workspace, '::before')
        return line.content !== 'none' && line.opacity === '1' && parseFloat(line.height) > 0
    }

    try {
        await page.waitForFunction(lineVisible)
    } finally {
        scripts.resolve()
    }

    async function pasteImage(name) {
        const canvas = document.createElement('canvas')
        const image = await new Promise(resolve => canvas.toBlob(resolve))
        const clipboardData = new DataTransfer()
        clipboardData.items.add(new File([image], name, {type: 'image/png'}))
        const event = new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true})
        document.body.dispatchEvent(event)
        return event.defaultPrevented
    }

    await page.waitForFunction(() => !!window.resumeImages)
    const progress = page.getByRole('progressbar', {name: 'Opening InkTack'})
    await progress.waitFor({state: 'attached'})
    assert.ok(await page.evaluate(lineVisible))
    assert.equal(await page.getByRole('button', {name: 'Main menu'}).count(), 0)

    const layers = page.locator('.canvas-objects button')
    const downloads = []
    let pickerCount = 0
    page.on('download', download => downloads.push(download.suggestedFilename()))
    page.on('filechooser', () => pickerCount++)
    await page.keyboard.press('Control+o')
    await page.keyboard.press('Control+s')
    await page.keyboard.press('Control+Shift+e')
    assert.equal(await page.getByRole('dialog').count(), 0)
    const earlyPaste = await page.evaluate(pasteImage, 'early.png')
    await progress.waitFor({state: 'attached'})
    const duringRestore = await layers.allTextContents()

    await page.evaluate(() => window.resumeImages())
    await page.getByRole('button', {name: 'Main menu'}).waitFor()
    assert.equal(await page.evaluate(lineVisible), false)
    assert.equal(await progress.count(), 0)
    assert.deepEqual(await layers.allInnerTexts(), ['tile.png'])
    assert.equal(pickerCount, 0)
    assert.deepEqual(downloads, [])
    const saved = await boardPanel(page)
    assert.deepEqual(saved.layers.map(layer => layer.source.name), ['tile.png'])
    assert.equal(await page.evaluate(pasteImage, 'ready.png'), true)
    await layers.nth(1).waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['ready.png', 'tile.png'])
    assert.deepEqual(duringRestore, [])
    assert.equal(earlyPaste, false)
})
