const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {boardPanel, command, drag, editor} = require('../test-support/editor.cjs')

for (const key of ['i', '9']) {
    test(`image shortcut ${key} opens the multi-file picker and one undo removes the batch`, async t => {
        const page = await editor(t)
        const opened = page.waitForEvent('filechooser')
        await page.keyboard.press('r')
        await drag(page, [300, 180], [460, 240])
        const rows = page.locator('.layer-label')
        const buffer = await readFile('test/fixtures/tile.png')
        const files = ['first.png', 'second.png'].map(name => ({name, mimeType: 'image/png', buffer}))
        assert.equal(await page.locator('input[type=file][accept="image/*"]').count(), 1)
        await page.locator('#id-canvas').press(key)
        const picker = await opened
        assert.ok(picker.isMultiple())
        await picker.setFiles(files)
        await rows.nth(2).waitFor()
        assert.deepEqual(await rows.allInnerTexts(), ['second.png', 'first.png', 'Rectangle'])
        assert.equal(await page.locator('.layer-label[aria-pressed=true]').innerText(), 'second.png')
        assert.equal(await page.locator('.image-block').count(), 1)
        await page.keyboard.press('Control+z')
        await rows.nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
        const input = picker.element()
        assert.equal(await input.evaluate(node => node.files.length), 0)
        await input.evaluate(node => node.addEventListener('click', event => {
            event.preventDefault()
            node.dataset.reopened = 'true'
        }, {once: true}))

        await page.keyboard.press(key === '9' ? 'i' : '9')
        assert.equal(await input.getAttribute('data-reopened'), 'true')
    })
}

test('dropping onto an inactive canvas row inserts at the active canvas center without switching', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    const canvases = page.locator('.image-block')
    await canvases.first().evaluate(async target => {
        const tile = new OffscreenCanvas(100, 80)
        tile.getContext('2d').fillRect(0, 0, 100, 80)
        const blob = await tile.convertToBlob()
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([blob], 'sidebar.png', {type: 'image/png'}))
        const {left, top} = target.getBoundingClientRect()
        target.dispatchEvent(new DragEvent('drop', {bubbles: true, dataTransfer, clientX: left + 5, clientY: top + 5}))
    })

    await page.getByText('Image imported', {exact: true}).waitFor()
    assert.equal(await canvases.count(), 2)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').innerText(), 'sidebar.png')
    const area = await page.locator('.center').boundingBox()
    const {x, y} = (await boardPanel(page)).layers[0]
    assert.ok(Math.abs(x + 50 - area.x - area.width / 2) <= 1)
    assert.ok(Math.abs(y + 40 - area.y - area.height / 2) <= 1)
    await canvases.first().click()
    assert.equal(await page.locator('.layer-label').count(), 0)
    await canvases.last().click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['sidebar.png'])
})
