const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel, setZoom, mouseInput} = require('../test-support/editor.cjs')

async function editingText(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [350, 180], [550, 300])
    await page.keyboard.press('t')
    await page.mouse.click(430, 450)
    await page.keyboard.type('ABC')
    return page
}

test('the first drag outside text moves the pressed shape as a separate undo step', async t => {
    const page = await editingText(t)
    await drag(page, [450, 240], [550, 340])
    assert.equal(await page.locator('#id-text').count(), 0)
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.deepEqual([rect.x, rect.y], [450, 280])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, [text, {...rect, x: 350, y: 180}])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('a click outside only submits text and a fast drag from label editing uses the release', async t => {
    const page = await editingText(t)
    await page.mouse.click(450, 240)
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    await page.mouse.dblclick(450, 240)
    await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
    const send = await mouseInput(page)
    await send('mousePressed', 435, 450)
    await send('mouseReleased', 535, 450)
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(rect.label.text, 'Label')
    assert.equal(text.x, 530)
})

test('a browser double-click needs nearby canvas clicks in screen pixels', async t => {
    const page = await editor(t)
    await setZoom(page, 200)
    const canvas = page.locator('#id-canvas')
    const input = page.locator('#id-text')
    await page.mouse.click(400, 270)
    await page.mouse.click(430, 290)
    await canvas.dispatchEvent('dblclick', {clientX: 430, clientY: 290})
    assert.equal(await input.count(), 0)
    await page.mouse.click(465, 290)
    await canvas.dispatchEvent('dblclick', {clientX: 465, clientY: 290})
    assert.ok(await input.isVisible())
})

test('keyboard submission during a held click cancels the pending text drag', async t => {
    const page = await editingText(t)
    await page.mouse.move(450, 240)
    await page.mouse.down()
    await page.locator('#id-text').press('Escape')
    await page.mouse.move(550, 340)
    await page.mouse.up()
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.deepEqual([rect.x, rect.y], [350, 180])
})
