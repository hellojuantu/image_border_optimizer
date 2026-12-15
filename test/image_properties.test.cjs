const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor} = require('../test-support/editor.cjs')

async function insert(page, names) {
    const buffer = await readFile('test/fixtures/tile.png')
    for (const name of names) {
        await page.locator('#layer-upload').setInputFiles({name, mimeType: 'image/png', buffer})
        await page.locator('.canvas-objects button').getByText(name, {exact: true}).waitFor()
    }

    await page.locator('.image-actions').waitFor()
    const inspector = page.locator('.attr-container')
    return name => inspector.getByRole('button', {name, exact: true})
}

test('image actions use the same stacking order as the layer list', async t => {
    const page = await editor(t)
    const action = await insert(page, ['a.png', 'b.png', 'c.png'])
    const order = () => page.locator('.canvas-objects button').allTextContents()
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
    await page.getByRole('button', {name: 'Send backward'}).click()
    assert.ok(await action('Bring to front').isEnabled())
})

for (const {edges, opacity} of cartesian({
    edges: ['Round', 'Sharp'],
    opacity: ['50', '0'],
})) {
    test(`${edges} edges, ${opacity}% opacity and a web link follow a duplicated image`, async t => {
        const page = await editor(t)
        const action = await insert(page, ['tile.png'])
        await action(edges).click()
        const slider = page.getByRole('slider', {name: 'Opacity'})
        await slider.focus()
        assert.equal(await slider.evaluate(input => getComputedStyle(input).backgroundColor), 'rgba(0, 0, 0, 0)')
        await slider.fill(opacity)
        await action('Add link').click()
        const url = page.getByRole('textbox', {name: 'URL'})
        await url.fill('https://example.org/notes')
        await page.getByRole('dialog').getByRole('button', {name: 'Save'}).click()
        await action('Duplicate').click()
        const href = page.getByRole('link', {name: 'Open link'})
        assert.equal(await href.getAttribute('href'), 'https://example.org/notes')
        assert.equal(await action(edges).getAttribute('aria-pressed'), 'true')
        assert.equal(await slider.inputValue(), opacity)
        await action('Remove link').click()
        const rounded = edges === 'Round'
        await action(rounded ? 'Sharp' : 'Round').click()
        await action('Delete').click()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await href.getAttribute('href'), 'https://example.org/notes')
        assert.equal(await action(edges).getAttribute('aria-pressed'), 'true')
    })
}

async function insertScreenshot(page, width, height) {
    const buffer = Buffer.from(await page.evaluate(async ([w, h]) => {
        const canvas = new OffscreenCanvas(w, h)
        canvas.getContext('2d').fillRect(0, 0, w, h)
        return Array.from(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
    }, [width, height]))

    await page.locator('#layer-upload').setInputFiles({name: 'shot.png', mimeType: 'image/png', buffer})
    await page.locator('.image-actions').waitFor()
    const area = await page.locator('.center').boundingBox()
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await file.path())
    const [image] = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers
    return {image, area}
}

test('a large inserted screenshot fits between the panels without downsampling the source', async t => {
    const page = await editor(t)
    const {image, area} = await insertScreenshot(page, 2000, 1200)
    const zoom = parseFloat(await page.locator('[data-zoom-menu]').textContent()) / 100
    assert.ok(zoom > 0 && 2000 * zoom < area.width && 1200 * zoom < area.height)
    assert.deepEqual([image.w, image.h], [2000, 1200])
})

test('the first centered image uses the available width after both panels appear', async t => {
    const page = await editor(t)
    const {image, area} = await insertScreenshot(page, 700, 200)
    assert.ok(Math.abs(image.x + 350 - area.x - area.width / 2) <= 1)
})
