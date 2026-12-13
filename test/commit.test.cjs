const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {openTransform, editor, command, drag} = require('../test-support/editor.cjs')

async function addText(page) {
    await page.getByTitle('Text', {exact: true}).click()
    await page.mouse.click(440, 260)
    await page.locator('#id-text').fill('Title')
}

async function exportFirst(page) {
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTitle('Export PNG', {exact: true}).first().click(),
    ])

    return readFile(await file.path())
}

test('exporting an inactive board uses text entered just before switching boards', async t => {
    const page = await editor(t)
    await addText(page)
    await command(page, 'New canvas')
    const title = await exportFirst(page)
    assert.ok(title.readUInt32BE(16) > 40)
    const boards = page.locator('.image-name')
    await boards.first().click()
    await page.locator('.layer-label').click()
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('A much longer title')
    await boards.last().click()
    const revised = await exportFirst(page)
    assert.ok(revised.readUInt32BE(16) > title.readUInt32BE(16) + 50)
})

test('export leaves the selected shape connected to its inspector', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [410, 220], [570, 350])
    await exportFirst(page)
    await openTransform(page)
    const x = page.getByLabel('X', {exact: true})
    await x.fill('800')
    await page.locator('.layer-label').click()
    assert.equal(await x.inputValue(), '800')
})

test('copying an inactive board keeps the current shape selected and copies the requested PNG', async t => {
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
    await page.getByTitle('Copy image', {exact: true}).first().click()
    await page.getByText('Image copied').waitFor()
    assert.equal(await page.evaluate(() => window.copiedWidth), 200)
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Diamond'])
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
