const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, saveCanvasPng, drag, setWidth, boardPanel} = require('../test-support/editor.cjs')

async function addText(page, text) {
    await page.getByTitle('Text', {exact: true}).click()
    await page.mouse.click(440, 260)
    await page.locator('#id-text').fill(text)
}

async function exportPng(page) {
    const file = await saveCanvasPng(page)
    return readFile(await file.path())
}

for (const {initial, revision} of cartesian({
    initial: ['Title', 'I'],
    revision: [
        {name: 'single line', text: 'A much longer title'},
        {name: 'two lines', text: 'Title\nA much longer title'},
    ],
})) {
    test(`exporting a canvas includes the current text edit [${initial}, ${revision.name}]`, async t => {
        const page = await editor(t)
        await addText(page, initial)
        const title = await exportPng(page)
        assert.ok(title.readUInt32BE(16) > 40)
        await page.locator('.canvas-objects button').press('Space')
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill(revision.text)
        const revised = await exportPng(page)
        assert.ok(revised.readUInt32BE(16) > title.readUInt32BE(16) + 50)
        assert.equal(revised.readUInt32BE(20) > title.readUInt32BE(20), revision.text.includes('\n'))
    })
}

const tools = [{key: 'r', name: 'Rectangle'}, {key: 'l', name: 'Line'}]
for (const {tool, value} of cartesian({
    tool: tools,
    value: ['42', '0'],
})) {
    test(`export leaves the selected shape connected to its inspector [${tool.name}, ${value}%]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool.key)
        await drag(page, [410, 220], [570, 350])
        await exportPng(page)
        const opacity = page.getByLabel('Opacity')
        await opacity.fill(value)
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await opacity.inputValue(), value)
    })
}

for (const {createKey, updateKey} of cartesian({
    createKey: ['Control+Enter', 'Meta+Enter'],
    updateKey: ['Control+Enter', 'Meta+Enter'],
})) {
    test(`Enter edits the selected text layer but respects focus on the menu button [${createKey}, ${updateKey}]`, async t => {
        const page = await editor(t)
        await addText(page, 'Title')
        await page.keyboard.press(createKey)
        await page.locator('.canvas-objects button').press('Space')
        await page.keyboard.press('Enter')
        const input = page.locator('#id-text')
        assert.equal(await input.innerText(), 'Title')
        await input.fill('Updated')
        await input.press(updateKey)
        await page.getByRole('button', {name: 'Main menu'}).press('Enter')
        await page.locator('#file-menu').waitFor()
        assert.equal(await input.count(), 0)
        await page.keyboard.press('Escape')
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Updated'])
    })
}

for (const {tool, width} of cartesian({
    tool: tools,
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

for (const {line, width} of cartesian({
    line: [
        {name: 'horizontal', end: [450, 240], size: width => [160 + width, 40 + width]},
        {name: 'vertical', end: [330, 360], size: width => [40 + width, 160 + width]},
    ],
    width: [4, 1],
})) {
    test(`the export shortcut uses the chosen width for previewing and saving the line [${line.name}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await drag(page, [330, 240], line.end)
        await setWidth(page, width)
        await page.keyboard.press('Meta+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        const size = await dialog.locator('canvas').evaluate(canvas => [canvas.width, canvas.height])
        const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', {name: 'Save PNG'}).click()])
        const png = await readFile(await file.path())
        assert.deepEqual(size, [png.readUInt32BE(16), png.readUInt32BE(20)])
        assert.deepEqual(size, line.size(width))
        const coverage = await page.evaluate(async source => {
            const image = new Image()
            image.src = source
            await image.decode()
            const {width, height} = image
            const ctx = new OffscreenCanvas(width, height).getContext('2d')
            ctx.drawImage(image, 0, 0)
            const middle = Math.floor(Math.min(width, height) / 2)
            const length = Math.max(width, height)
            return [19, 20, length - 21, length - 20].map(offset => {
                const [x, y] = width > height ? [offset, middle] : [middle, offset]
                return ctx.getImageData(x, y, 1, 1).data[3] > 0
            })
        }, 'data:image/png;base64,' + png.toString('base64'))

        assert.deepEqual(coverage, [false, true, true, false])
    })
}
