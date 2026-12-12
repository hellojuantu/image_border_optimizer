const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

test('double-click replaces all text, preserves blank lines and commits a single undo step', async t => {
    const page = await editor(t)
    const text = page.getByRole('textbox', {name: 'Text', exact: true})
    const row = page.locator('.layer-label')
    await page.mouse.dblclick(440, 210)
    await text.fill('Initial text')
    await text.press('Escape')
    await page.mouse.dblclick(458, 222)
    assert.equal(await page.evaluate(() => window.getSelection().toString()), 'Initial text')
    await page.keyboard.type('First')
    await text.press('Enter')
    await text.press('Shift+Enter')
    await page.keyboard.type('Last')
    await text.press('Enter')
    await text.press('Control+Enter')
    assert.equal(await row.getAttribute('aria-pressed'), 'true')
    assert.equal(await row.getAttribute('title'), 'First\n\nLast\n')
    await page.keyboard.press('Control+z')
    assert.equal(await row.getAttribute('title'), 'Initial text')
    await page.keyboard.press('Control+Shift+z')
    await page.keyboard.press('t')
    await page.mouse.click(452, 222)
    await text.press('Escape')
    assert.equal(await row.getAttribute('title'), 'First\n\nLast\n')
})

test('the text tool edits a bound label while Alt-click creates separate text', async t => {
    const page = await editor(t)
    const rows = page.locator('.layer-label')
    const label = page.getByRole('textbox', {name: 'Shape label'})
    await page.keyboard.press('r')
    await drag(page, [350, 180], [570, 320])
    await page.keyboard.press('t')
    await page.mouse.click(460, 250)
    await label.fill('In progress')
    await label.press('Escape')
    assert.deepEqual(await rows.allInnerTexts(), ['In progress'])
    await page.mouse.dblclick(460, 250)
    await page.keyboard.type('Done')
    await label.press('Meta+Enter')
    assert.deepEqual(await rows.allInnerTexts(), ['Done'])
    await page.keyboard.press('t')
    await page.locator('#id-canvas').click({position: {x: 380, y: 285}, modifiers: ['Alt']})
    const text = page.getByRole('textbox', {name: 'Text', exact: true})
    await text.fill('Separate')
    await page.mouse.click(670, 290)
    assert.deepEqual(await rows.allInnerTexts(), ['Separate', 'Done'])
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 0)
})

test('composition keys leave the editor open until the user submits', async t => {
    const page = await editor(t)
    const field = page.locator('#id-text')
    await page.mouse.dblclick(445, 215)
    const client = await page.context().newCDPSession(page)
    await client.send('Input.imeSetComposition', {text: 'ka', selectionStart: 2, selectionEnd: 2})
    for (const event of [
        {key: 'Enter', ctrlKey: true, isComposing: true},
        {key: 'Escape', isComposing: true},
        {key: 'Enter', metaKey: true, keyCode: 229},
    ]) {
        await field.dispatchEvent('keydown', event)
        assert.ok(await field.isVisible())
    }
    await client.send('Input.insertText', {text: 'かな'})
    await field.press('Control+Enter')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['かな'])
})

async function inkBounds(page, clip) {
    const png = await page.screenshot({clip, caret: 'hide'})
    return page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const {width, height} = image
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.drawImage(image, 0, 0)
        const {data} = context.getImageData(0, 0, width, height)
        let left = width, right = 0, top = height, bottom = 0
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (data[(y * width + x) * 4] < 140) {
                    left = Math.min(x, left)
                    right = Math.max(x, right)
                    top = Math.min(y, top)
                    bottom = Math.max(y, bottom)
                }
            }
        }
        return [left, top, right, bottom]
    }, [...png])
}

test('zoomed multiline ink stays in place on commit and re-entry without selection chrome', async t => {
    const page = await editor(t)
    const input = page.locator('#id-text')
    await page.getByLabel('Zoom percentage').fill('150')
    await page.mouse.dblclick(420, 200)
    await input.fill('Native\nCanvas')
    await input.press('ArrowRight')
    const clip = {x: 405, y: 185, width: 180, height: 125}
    const editing = await inkBounds(page, clip)
    assert.ok(editing[2] > editing[0] && editing[3] > editing[1])
    await page.mouse.click(700, 390)
    const drawn = await inkBounds(page, clip)
    assert.ok(drawn.every((value, index) => Math.abs(value - editing[index]) <= 2), JSON.stringify({editing, drawn}))
    await page.mouse.dblclick(440, 220)
    await input.press('ArrowRight')
    assert.deepEqual(await inkBounds(page, clip), editing)
})

test('a wrapped label keeps its ink centered when committed at 150% zoom', async t => {
    const page = await editor(t)
    await page.getByLabel('Zoom percentage').fill('150')
    await page.getByTitle('Rectangle', {exact: true}).click()
    await drag(page, [360, 165], [620, 365])
    await page.keyboard.press('Enter')
    const input = page.locator('#id-text')
    await input.fill('Awaiting review and approval')
    await input.press('End')
    const clip = {x: 366, y: 171, width: 248, height: 188}
    const editing = await inkBounds(page, clip)
    assert.ok(editing[3] - editing[1] > 40)
    await page.mouse.click(720, 380)
    const drawn = await inkBounds(page, clip)
    assert.ok(drawn.every((value, index) => Math.abs(value - editing[index]) <= 2), JSON.stringify({editing, drawn}))
})
