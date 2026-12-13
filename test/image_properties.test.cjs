const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor} = require('../test-support/editor.cjs')

async function insert(page, names) {
    const buffer = await readFile('test/fixtures/tile.png')
    for (const name of names) {
        await page.locator('#layer-upload').setInputFiles({name, mimeType: 'image/png', buffer})
        await page.locator('.layer-label').getByText(name, {exact: true}).waitFor()
    }

    await page.locator('.image-actions').waitFor()
    const inspector = page.locator('.attr-container')
    return name => inspector.getByRole('button', {name, exact: true})
}

test('image actions use the same stacking order as the layer list', async t => {
    const page = await editor(t)
    const action = await insert(page, ['a.png', 'b.png', 'c.png'])
    const order = () => page.locator('.layer-label span').allTextContents()
    assert.deepEqual(await order(), ['c.png', 'b.png', 'a.png'])
    assert.ok(await action('Bring to front').isDisabled())
    await action('Send to back').click()
    assert.deepEqual(await order(), ['b.png', 'a.png', 'c.png'])
    assert.ok(await action('Send backward').isDisabled())
    await action('Bring forward').click()
    assert.deepEqual(await order(), ['b.png', 'c.png', 'a.png'])
    await action('Send backward').click()
    assert.deepEqual(await order(), ['b.png', 'a.png', 'c.png'])
    await action('Bring to front').click()
    assert.deepEqual(await order(), ['c.png', 'b.png', 'a.png'])
    await page.locator('.layer-row').first().getByTitle('Move down').click()
    assert.ok(await action('Bring to front').isEnabled())
})

test('rounded edges, opacity and a web link follow a duplicated image', async t => {
    const page = await editor(t)
    const action = await insert(page, ['tile.png'])
    await action('Round').click()
    const slider = page.getByRole('slider', {name: 'Opacity'})
    await slider.focus()
    assert.equal(await slider.evaluate(input => getComputedStyle(input).backgroundColor), 'rgba(0, 0, 0, 0)')
    await slider.fill('50')
    await action('Add link').click()
    const url = page.getByRole('textbox', {name: 'URL'})
    await url.fill('https://example.org/notes')
    await page.getByRole('dialog').getByRole('button', {name: 'Save'}).click()
    await action('Duplicate').click()
    const href = page.getByRole('link', {name: 'Open link'})
    assert.equal(await href.getAttribute('href'), 'https://example.org/notes')
    assert.equal(await action('Round').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByRole('slider', {name: 'Opacity'}).inputValue(), '50')
    await action('Remove link').click()
    await action('Sharp').click()
    await action('Delete').click()
    await page.locator('.layer-label').click()
    assert.equal(await href.getAttribute('href'), 'https://example.org/notes')
    assert.equal(await action('Round').getAttribute('aria-pressed'), 'true')
})

test('a large inserted screenshot fits between the panels without downsampling the source', async t => {
    const page = await editor(t)
    const buffer = Buffer.from(await page.evaluate(async () => {
        const canvas = new OffscreenCanvas(2000, 1200)
        canvas.getContext('2d').fillRect(0, 0, 2000, 1200)
        return Array.from(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
    }))

    await page.locator('#layer-upload').setInputFiles({name: 'large.png', mimeType: 'image/png', buffer})
    await page.locator('.image-actions').waitFor()
    const area = await page.locator('.center').boundingBox()
    const zoom = parseFloat(await page.locator('[data-zoom-menu]').textContent()) / 100
    assert.ok(zoom > 0 && 2000 * zoom < area.width && 1200 * zoom < area.height)
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await file.path())
    const [image] = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).panels[0].layers
    assert.deepEqual([image.w, image.h], [2000, 1200])
})
