const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openTransform, editor, command, drag} = require('../test-support/editor.cjs')

async function clipboard(page, type, text) {
    return page.evaluate(({type, text}) => {
        if (type !== 'paste' || text) {
            window.transfer = new DataTransfer()
        }

        if (text) {
            window.transfer.setData('text/plain', text)
        }

        const event = new ClipboardEvent(type, {bubbles: true, cancelable: true, clipboardData: window.transfer})
        document.activeElement.dispatchEvent(event)
        return event.defaultPrevented
    }, {type, text})
}

test('cut and paste a group across boards without flattening labels or mixing history', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [300, 180], [460, 240])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('Node')
    await page.keyboard.press('Escape')
    await page.keyboard.press('o')
    await drag(page, [660, 180], [820, 240])
    await page.keyboard.press('a')
    await drag(page, [380, 210], [740, 210])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const rows = page.locator('.layer-label')
    assert.ok(await clipboard(page, 'cut'))
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    await rows.nth(2).waitFor()
    await command(page, 'New canvas')
    assert.ok(await clipboard(page, 'paste'))
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
    await rows.last().click()
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 3)
    await page.keyboard.press('Control+z')
    await rows.first().waitFor({state: 'detached'})
    await page.locator('.image-name').first().click()
    assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Ellipse', 'Node'])
})

test('plain text paste creates an editable layer while inputs retain native clipboard handling', async t => {
    const page = await editor(t)
    assert.ok(await clipboard(page, 'paste', 'Roadmap'))
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Roadmap'])
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').innerText(), 'Roadmap')
    await page.keyboard.press('Escape')
    await page.getByLabel('Font size', {exact: true}).focus()
    assert.equal(await clipboard(page, 'paste', '24px Arial'), false)
    assert.equal(await clipboard(page, 'cut'), false)
    assert.equal(await page.locator('.layer-label').count(), 1)
})

test('Insert image and an image paste add editable layers to the current canvas', async t => {
    const page = await editor(t)
    const [picker] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', {name: 'Insert image'}).click(),
    ])

    assert.ok(picker.isMultiple())
    await picker.setFiles('test/fixtures/tile.png')
    const rows = page.locator('.layer-label')
    await rows.first().waitFor()
    await openTransform(page)
    const x = page.getByLabel('X', {exact: true})
    await x.fill('305')
    await page.locator('#id-canvas').focus()
    await page.evaluate(async () => {
        const canvas = document.createElement('canvas')
        const image = await new Promise(resolve => canvas.toBlob(resolve))
        const data = new DataTransfer()
        data.setData('text/plain', 'Text alternative')
        data.items.add(new File([image], 'pasted.png', {type: 'image/png'}))
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, clipboardData: data}))
    })

    await rows.nth(1).waitFor()
    assert.equal(await page.locator('.image-block').count(), 1)
    assert.deepEqual(await rows.allInnerTexts(), ['pasted.png', 'tile.png'])
    await page.keyboard.press('Control+z')
    await rows.nth(1).waitFor({state: 'detached'})
    await rows.first().click()
    assert.equal(await x.inputValue(), '305')
})
