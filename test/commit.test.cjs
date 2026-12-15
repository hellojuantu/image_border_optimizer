const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, saveCanvasPng, drag, setWidth, boardPanel} = require('../test-support/editor.cjs')

async function addText(page) {
    await page.getByTitle('Text', {exact: true}).click()
    await page.mouse.click(440, 260)
    await page.locator('#id-text').fill('Title')
}

async function exportPng(page) {
    const file = await saveCanvasPng(page)
    return readFile(await file.path())
}

test('exporting a canvas includes the current text edit', async t => {
    const page = await editor(t)
    await addText(page)
    const title = await exportPng(page)
    assert.ok(title.readUInt32BE(16) > 40)
    await page.locator('.canvas-objects button').press('Space')
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('A much longer title')
    const revised = await exportPng(page)
    assert.ok(revised.readUInt32BE(16) > title.readUInt32BE(16) + 50)
})

test('export leaves the selected shape connected to its inspector', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [410, 220], [570, 350])
    await exportPng(page)
    const opacity = page.getByLabel('Opacity')
    await opacity.fill('42')
    await page.locator('.canvas-objects button').press('Space')
    assert.equal(await opacity.inputValue(), '42')
})

test('Enter edits the selected text layer but respects focus on the menu button', async t => {
    const page = await editor(t)
    await addText(page)
    await page.keyboard.press('Control+Enter')
    await page.locator('.canvas-objects button').press('Space')
    await page.keyboard.press('Enter')
    const input = page.locator('#id-text')
    assert.equal(await input.innerText(), 'Title')
    await input.fill('Updated')
    await input.press('Control+Enter')
    await page.getByRole('button', {name: 'Main menu'}).press('Enter')
    await page.locator('#file-menu').waitFor()
    assert.equal(await input.count(), 0)
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Updated'])
})

for (const {tool, width} of cartesian({
    tool: [{key: 'r', name: 'Rectangle'}, {key: 'l', name: 'Line'}],
    width: [4, 1],
})) {
    test(`the saved ${tool.name} records the ${width} px preset until undo`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool.key)
        await drag(page, [330, 240], [450, 320])
        await setWidth(page, width)
        assert.equal((await boardPanel(page)).layers[0].border, width)
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers[0].border, 2)
    })
}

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
