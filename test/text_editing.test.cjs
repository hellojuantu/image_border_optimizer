const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, setZoom, drag} = require('../test-support/editor.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')

for (const {zoom, size} of cartesian({
    zoom: [150, 75],
    size: ['L', 'S'],
})) {
    test(`new ${size} text at ${zoom}% centers its first line on the pointer and keeps its position on re-entry`, async t => {
        const page = await editor(t)
        const text = page.getByRole('textbox', {name: 'Text', exact: true})
        await setZoom(page, zoom)
        await page.mouse.dblclick(430, 250)
        const centered = async lines => {
            const box = await text.boundingBox()
            assert.ok(Math.abs(box.y + box.height / (2 * lines) - 250) <= 1, JSON.stringify(box))
        }

        await centered(1)
        await page.getByRole('button', {name: size, exact: true}).click()
        await text.fill('First\nSecond')
        await centered(2)
        await text.press('Escape')
        await page.keyboard.press('Enter')
        assert.equal(await text.innerText(), 'First\nSecond')
        await centered(2)
    })
}

test('the editing hint describes the active text field and leaves with it', async t => {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(640, 80)
    const input = page.getByRole('textbox', {name: 'Text', exact: true})
    const hint = page.getByText(/to finish editing/)
    assert.ok(await hint.isVisible())
    const box = await input.boundingBox()
    assert.ok((await hint.boundingBox()).y >= box.y + box.height)
    const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform))
    assert.match(await hint.textContent(), mac ? /Esc or ⌘Enter/ : /Esc or Ctrl\+Enter/)
    assert.equal(await input.getAttribute('aria-describedby'), await hint.getAttribute('id'))
    await input.press(mac ? 'Meta+Enter' : 'Control+Enter')
    assert.ok(await hint.isHidden())
    assert.ok(await input.isHidden())
})

test('double-click replaces all text, preserves blank lines and commits a single undo step', async t => {
    const page = await editor(t)
    const text = page.getByRole('textbox', {name: 'Text', exact: true})
    const row = page.locator('.canvas-objects button')
    await page.mouse.dblclick(440, 210)
    await text.fill('Initial text')
    await text.press('Escape')
    await page.mouse.dblclick(458, 210)
    assert.equal(await page.evaluate(() => window.getSelection().toString()), 'Initial text')
    await page.keyboard.type('First')
    await text.press('Enter')
    await text.press('Shift+Enter')
    await page.keyboard.type('Last')
    await text.press('Enter')
    await text.press('Control+Enter')
    assert.equal(await row.getAttribute('aria-pressed'), 'true')
    assert.equal(await row.textContent(), 'First\n\nLast\n')
    await page.keyboard.press('Control+z')
    assert.equal(await row.textContent(), 'Initial text')
    await page.keyboard.press('Control+Shift+z')
    await page.keyboard.press('t')
    await page.mouse.click(452, 210)
    await text.press('Escape')
    assert.equal(await row.textContent(), 'First\n\nLast\n')
})

test('editing a multiline label updates the keyboard target', async t => {
    const page = await editor(t)
    const text = page.getByRole('textbox', {name: 'Text', exact: true})
    const row = page.locator('.canvas-objects button')
    await page.mouse.dblclick(440, 210)
    await text.fill('Old\nName')
    await text.press('Escape')
    assert.equal(await row.textContent(), 'Old\nName')
    await page.keyboard.press('Enter')
    await text.fill('New\nName')
    await text.press('Escape')
    assert.equal(await row.textContent(), 'New\nName')
})

test('the text tool edits a bound label while Alt-click creates separate text', async t => {
    const page = await editor(t)
    const rows = page.locator('.canvas-objects button')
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
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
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
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['かな'])
})

test('zoomed multiline ink stays in place on commit and re-entry without selection chrome', async t => {
    const page = await editor(t)
    const input = page.locator('#id-text')
    await setZoom(page, 150)
    await page.mouse.dblclick(420, 200)
    await input.fill('Native\nCanvas')
    await input.press('ArrowRight')
    const clip = {x: 405, y: 172, width: 180, height: 125}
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
    await setZoom(page, 150)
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
