const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, command, drag, setWidth, boardPanel} = require('../test-support/editor.cjs')

async function addText(page) {
    await page.getByTitle('Text', {exact: true}).click()
    await page.mouse.click(440, 260)
    await page.locator('#id-text').fill('Title')
}

async function exportFirst(page) {
    await page.getByRole('button', {name: 'Export canvas'}).first().click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save PNG'}).click(),
    ])

    await dialog.waitFor({state: 'hidden'})

    return readFile(await file.path())
}

test('exporting an inactive canvas includes text entered just before switching canvases', async t => {
    const page = await editor(t)
    await addText(page)
    await command(page, 'New canvas')
    const title = await exportFirst(page)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.ok(title.readUInt32BE(16) > 40)
    const boards = page.locator('.image-name')
    await boards.first().click()
    await page.locator('.layer-label').click()
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('A much longer title')
    await boards.last().click()
    const revised = await exportFirst(page)
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.ok(revised.readUInt32BE(16) > title.readUInt32BE(16) + 50)
})

test('export leaves the selected shape connected to its inspector', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [410, 220], [570, 350])
    await exportFirst(page)
    const opacity = page.getByLabel('Opacity')
    await opacity.fill('42')
    await page.locator('.layer-label').click()
    assert.equal(await opacity.inputValue(), '42')
})

test('copying either canvas through the preview keeps the active canvas and its selection', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        navigator.clipboard.write = async ([item]) => {
            const png = await item.getType('image/png')
            window.copiedWidth = (await createImageBitmap(png)).width
        }
    })

    await page.keyboard.press('r')
    await drag(page, [410, 220], [570, 350])
    await command(page, 'New canvas')
    await page.keyboard.press('d')
    await drag(page, [470, 240], [620, 390])
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    for (const [entry, width] of [['Export', 190], ['Export canvas', 200]]) {
        await page.getByRole('button', {name: entry, exact: true}).first().click()
        await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
        await dialog.getByRole('button', {name: 'Copy PNG'}).click()
        await dialog.waitFor({state: 'hidden'})
        await page.getByText('Image copied').last().waitFor()
        assert.equal(await page.evaluate(() => window.copiedWidth), width)
        assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
        assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Diamond'])
    }
})

test('Enter edits the selected text layer but respects focus on the canvas name', async t => {
    const page = await editor(t)
    await addText(page)
    await page.keyboard.press('Control+Enter')
    await page.locator('.layer-label').click()
    await page.keyboard.press('Enter')
    const input = page.locator('#id-text')
    assert.equal(await input.innerText(), 'Title')
    await input.fill('Updated')
    await input.press('Control+Enter')
    await page.locator('.image-name').press('Enter')
    await page.getByRole('dialog', {name: 'Rename canvas'}).waitFor()
    assert.equal(await input.count(), 0)
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Updated'])
})

test('saving a board records the chosen width preset', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await setWidth(page, 4)
    assert.equal((await boardPanel(page)).layers[0].border, 4)
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers[0].border, 2)
})

test('the export shortcut uses the chosen width for previewing and saving the line', async t => {
    const page = await editor(t)
    await page.keyboard.press('l')
    await drag(page, [330, 240], [450, 240])
    await setWidth(page, 4)
    await page.keyboard.press('Meta+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const size = await dialog.locator('canvas').evaluate(canvas => [canvas.width, canvas.height])
    const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', {name: 'Save PNG'}).click()])
    const png = await readFile(await file.path())
    assert.deepEqual(size, [png.readUInt32BE(16), png.readUInt32BE(20)])
    assert.deepEqual(size, [160, 44])
})
