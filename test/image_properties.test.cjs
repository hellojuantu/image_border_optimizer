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

for (const {count, source} of cartesian({
    count: [3, 4],
    source: ['newest', 'oldest'],
})) {
    test(`image actions use the same stacking order as the layer list [${count} layers, ${source}]`, async t => {
        const page = await editor(t)
        const names = ['a.png', 'b.png', 'c.png', 'd.png'].slice(0, count)
        const action = await insert(page, names)
        const stack = names.reverse()
        if (source === 'oldest') {
            await page.locator('.canvas-objects button').last().press('Space')
            await action('Bring to front').click()
            stack.unshift(stack.pop())
        }

        const [active, ...behind] = stack
        const order = () => page.locator('.canvas-objects button').allTextContents()
        assert.deepEqual(await order(), stack)
        await action('Bring to front').click()
        assert.deepEqual(await order(), stack)
        await action('Send to back').click()
        assert.deepEqual(await order(), [...behind, active])
        await action('Send backward').click()
        assert.deepEqual(await order(), [...behind, active])
        await action('Bring forward').click()
        assert.deepEqual(await order(), [...behind.slice(0, -1), active, behind.at(-1)])
        await action('Send backward').click()
        assert.deepEqual(await order(), [...behind, active])
        await action('Bring to front').click()
        assert.deepEqual(await order(), stack)
        await page.getByRole('button', {name: 'Send backward'}).click()
        assert.ok(await action('Bring to front').isEnabled())
    })
}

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

for (const {width, height} of cartesian({
    width: [2000, 1100],
    height: [1200, 800],
})) {
    test(`a large inserted screenshot fits between the panels without downsampling the source [${width}×${height}]`, async t => {
        const page = await editor(t)
        const {image, area} = await insertScreenshot(page, width, height)
        const zoom = parseFloat(await page.locator('[data-zoom-menu]').textContent()) / 100
        assert.ok(zoom > 0 && width * zoom < area.width && height * zoom < area.height)
        assert.deepEqual([image.w, image.h], [width, height])
    })
}

for (const {width, viewportWidth} of cartesian({
    width: [700, 301],
    viewportWidth: [1280, 1441],
})) {
    test(`the first centered image uses the available width after both panels appear [${width}px, viewport ${viewportWidth}px]`, async t => {
        const page = await editor(t, undefined, {viewport: {width: viewportWidth, height: 720}})
        const {image, area} = await insertScreenshot(page, width, 200)
        assert.ok(Math.abs(image.x + width / 2 - area.x - area.width / 2) <= 1)
    })
}
