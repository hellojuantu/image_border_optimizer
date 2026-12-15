const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, boardPanel, editor, drag} = require('../test-support/editor.cjs')

async function draw(page, key = 'r') {
    await page.keyboard.press(key)
    await drag(page, [340, 200], [560, 340])
}

async function exported(page) {
    const download = await saveCanvasPng(page)
    return readFile(await download.path())
}

for (const {shape, entry} of cartesian({
    shape: Object.entries({r: 'Rectangle', d: 'Diamond', o: 'Ellipse', a: 'Arrow'}),
    entry: ['double-click', 'Enter'],
})) {
    const [key, name] = shape
    test(`${entry} creates a single editable label on ${name}`, async t => {
        const page = await editor(t)
        const input = page.locator('#id-text')
        const row = page.locator('.canvas-objects button')
        await draw(page, key)
        if (entry === 'Enter') {
            await page.keyboard.press('Enter')
        } else {
            await page.mouse.dblclick(450, 270)
        }

        await input.fill('Plan')
        await input.press('Escape')
        assert.deepEqual(await row.allInnerTexts(), ['Plan'])
        assert.equal(await row.getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Enter')
        assert.equal(await input.innerText(), 'Plan')
        await input.fill('Review')
        await input.press('Control+Enter')
        assert.deepEqual(await row.allInnerTexts(), ['Review'])
        await page.mouse.dblclick(450, 270)
        assert.equal(await input.innerText(), 'Review')
        await input.fill('')
        await input.press('Escape')
        assert.deepEqual(await row.allInnerTexts(), [name])
        await page.keyboard.press('Delete')
        await row.waitFor({state: 'detached'})
    })
}

test('a label survives reload while editing, moves with its shape and renders in PNG', async t => {
    const page = await editor(t)
    const input = page.locator('#id-text')
    const row = page.locator('.canvas-objects button')
    await draw(page)
    const blank = await exported(page)
    await page.keyboard.press('Enter')
    await input.fill('Review')
    await page.getByTitle('Red', {exact: true}).click()
    await page.reload()
    await row.waitFor()
    assert.deepEqual(await row.allInnerTexts(), ['Review'])
    await row.press('Space')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#1e1e1e')
    const labeled = await exported(page)
    assert.notDeepEqual(labeled, blank)
    const red = await page.evaluate(async data => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)]))
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        context.drawImage(bitmap, 0, 0)
        const pixels = context.getImageData(80, 65, 100, 50).data
        return pixels.some((r, i) => i % 4 === 0 && r > 150 && pixels[i + 1] < 110)
    }, [...labeled])

    assert.ok(red)
    await drag(page, [450, 270], [550, 350])
    assert.equal((await boardPanel(page)).layers[0].x, 440)
    assert.deepEqual(await exported(page), labeled)
    await drag(page, [660, 420], [580, 420])
    await page.keyboard.press('Enter')
    const box = await input.boundingBox()
    assert.ok(Math.abs(box.x + box.width / 2 - 510) < 2)
    assert.ok(Math.abs(box.y + box.height / 2 - 350) < 2)
})

test('editing a duplicate label leaves the original independent through undo and redo', async t => {
    const page = await editor(t)
    const input = page.locator('#id-text')
    const rows = page.locator('.canvas-objects button')
    await draw(page)
    await page.keyboard.press('Enter')
    await input.fill('First')
    await input.press('Escape')
    await page.keyboard.press('Control+d')
    await page.keyboard.press('Enter')
    await input.fill('Second')
    await input.press('Escape')
    assert.deepEqual(await rows.allInnerTexts(), ['Second', 'First'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rows.allInnerTexts(), ['First', 'First'])
    await page.keyboard.press('Control+Shift+z')
    assert.deepEqual(await rows.allInnerTexts(), ['Second', 'First'])
    await page.reload()
    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Second', 'First'])
})
