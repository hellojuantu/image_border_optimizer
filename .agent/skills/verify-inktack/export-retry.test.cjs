const {test} = require('node:test')
const assert = require('node:assert/strict')
const JSZip = require('jszip')
const {editor, command, drag} = require('../../../test-support/editor.cjs')

test('an inactive canvas survives a denied SVG copy and a cancelled ZIP save in the same preview', async t => {
    const page = await editor(t, () => {
        navigator.clipboard.writeText = async source => {
            window.attempted = source
            throw new DOMException('Copy denied', 'NotAllowedError')
        }

        window.chunks = []
        window.picks = 0
        window.showSaveFilePicker = async () => {
            if (++window.picks === 1) {
                throw new DOMException('Cancelled', 'AbortError')
            }

            return {createWritable: () => new WritableStream({write: chunk => window.chunks.push(chunk)})}
        }
    })

    const downloads = []
    page.on('download', file => downloads.push(file.suggestedFilename()))
    await page.keyboard.press('r')
    await drag(page, [350, 200], [510, 300])
    await command(page, 'New canvas')
    await page.keyboard.press('o')
    await drag(page, [350, 200], [510, 300])
    await page.getByRole('button', {name: 'Export canvas'}).first().click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('SVG').click()
    await button('Transparent').click()
    await button('Copy SVG code').click()
    await dialog.getByText('Copy denied').waitFor()
    await button('All').click()
    await button('Save ZIP').click()
    await page.locator('#app[aria-busy=false]').waitFor()
    assert.deepEqual(await page.evaluate(() => [window.picks, window.chunks.length]), [1, 0])
    assert.ok(await dialog.getByRole('alert').isHidden())
    assert.ok(await page.getByText('Export complete').isHidden())
    assert.equal(await button('All').getAttribute('aria-pressed'), 'true')
    const preview = await dialog.getByAltText('SVG preview').evaluate(async image => (await fetch(image.src)).text())
    assert.equal(preview, await page.evaluate(() => window.attempted))
    await button('Save ZIP').click()
    await dialog.waitFor({state: 'hidden'})
    const bytes = await page.evaluate(async () => [...new Uint8Array(await new Blob(window.chunks).arrayBuffer())])
    const zip = await JSZip.loadAsync(bytes, {checkCRC32: true})
    const svg = await zip.file('Whiteboard.svg').async('string')
    assert.equal(svg, await page.evaluate(() => window.attempted))
    assert.match(svg, /<rect /)
    assert.doesNotMatch(svg, /<ellipse |fill="#ffffff"/i)
    assert.match(await zip.file('Canvas 2.svg').async('string'), /<ellipse /)
    assert.deepEqual(downloads, [])
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Ellipse'])
})
