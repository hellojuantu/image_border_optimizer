const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, setZoom, drag, boardPanel} = require('../test-support/editor.cjs')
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

for (const {platform, escape} of cartesian({
    platform: ['MacIntel', 'Win32'],
    escape: [false, true],
})) {
    test(`the editing hint describes the active text field and leaves with it [${platform}, escape=${escape}]`, async t => {
        const page = await editor(t, null, {platform})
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
        const shortcut = mac ? 'Meta+Enter' : 'Control+Enter'
        await input.press(escape ? 'Escape' : shortcut)
        assert.ok(await hint.isHidden())
        assert.ok(await input.isHidden())
    })
}

for (const {initial, blanks} of cartesian({
    initial: ['Initial text', 'Initial text\nSecond line'],
    blanks: [1, 2],
})) {
    test(`double-click replaces all text, preserves blank lines and commits a single undo step [${JSON.stringify(initial)}, blanks=${blanks}]`, async t => {
        const page = await editor(t)
        const text = page.getByRole('textbox', {name: 'Text', exact: true})
        const row = page.locator('.canvas-objects button')
        await page.mouse.dblclick(440, 210)
        await text.fill(initial)
        await text.press('Escape')
        await page.mouse.dblclick(458, 210)
        assert.equal(await page.evaluate(() => window.getSelection().toString()), initial)
        await page.keyboard.type('First')
        await text.press('Enter')
        for (let i = 0; i < blanks; i++) {
            await text.press('Shift+Enter')
        }

        await page.keyboard.type('Last')
        await text.press('Enter')
        await text.press('Control+Enter')
        assert.equal(await row.getAttribute('aria-pressed'), 'true')
        const expected = `First\n${'\n'.repeat(blanks)}Last\n`
        assert.equal(await row.textContent(), expected)
        await page.keyboard.press('Control+z')
        assert.equal(await row.textContent(), initial)
        await page.keyboard.press('Control+Shift+z')
        await page.keyboard.press('t')
        await page.mouse.click(452, 210)
        await text.press('Escape')
        assert.equal(await row.textContent(), expected)
    })
}

for (const {original, edit, target, input} of cartesian({
    original: ['Old\nName', 'Old\nFull\nName'],
    edit: [
        {typed: 'New\n', pasted: 'Name'},
        {typed: 'New\n', pasted: '\nName'},
        {typed: '\nNew\n', pasted: '\nName\n\n'},
    ],
    target: ['Text', 'Shape label'],
    input: ['replace', 'type then paste'],
})) {
    const replacement = edit.typed + edit.pasted
    test(`editing a multiline label updates the keyboard target [${target}, ${input}, ${JSON.stringify(original)} → ${JSON.stringify(replacement)}]`, async t => {
        const page = await editor(t)
        const text = page.getByRole('textbox', {name: target, exact: true})
        const row = page.locator('.canvas-objects button')
        if (target === 'Text') {
            await page.mouse.dblclick(440, 210)
        } else {
            await page.keyboard.press('r')
            await drag(page, [320, 160], [560, 410])
            await page.keyboard.press('Enter')
        }

        await text.fill(original)
        await text.press('Escape')
        assert.equal(await row.textContent(), original)
        await page.keyboard.press('Enter')
        if (input === 'replace') {
            await text.fill(replacement)
        } else {
            await page.keyboard.type(edit.typed)
            await page.keyboard.insertText(edit.pasted)
        }

        await text.press('Escape')
        assert.equal(await row.textContent(), replacement)
        const [layer] = (await boardPanel(page)).layers
        assert.equal(target === 'Text' ? layer.text : layer.label.text, replacement)
        await page.reload()
        await row.press('Enter')
        await page.keyboard.press('Enter')
        assert.equal(await text.getAttribute('data-value'), replacement)
    })
}

for (const {shape, position} of cartesian({
    shape: ['r', 'o'],
    position: [{x: 380, y: 285}, {x: 460, y: 250}],
})) {
    test(`the text tool edits a bound label while Alt-click creates separate text [${shape}, Alt at ${position.x},${position.y}]`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        const label = page.getByRole('textbox', {name: 'Shape label'})
        await page.keyboard.press(shape)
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
        await page.locator('#id-canvas').click({position, modifiers: ['Alt']})
        const text = page.getByRole('textbox', {name: 'Text', exact: true})
        await text.fill('Separate')
        await page.mouse.click(670, 290)
        assert.deepEqual(await rows.allInnerTexts(), ['Separate', 'Done'])
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    })
}

for (const {target, modifier} of cartesian({
    target: ['Text', 'Shape label'],
    modifier: ['Control', 'Meta'],
})) {
    test(`held Enter never reopens or overwrites ${target} after ${modifier}+Enter`, async t => {
        const page = await editor(t)
        const input = page.getByRole('textbox', {name: target, exact: true})
        const {keyboard} = page
        if (target === 'Text') {
            await page.mouse.dblclick(440, 210)
        } else {
            await keyboard.press('r')
            await drag(page, [320, 160], [560, 410])
            await keyboard.press('Enter')
        }

        await input.fill('Original')
        await keyboard.down(modifier)
        await keyboard.down('Enter')
        await keyboard.down('Enter')
        assert.ok(await input.isHidden())
        await keyboard.up(modifier)
        await keyboard.down('Enter')
        await keyboard.up('Enter')
        assert.ok(await input.isHidden())
        await keyboard.down('Enter')
        await keyboard.down('Enter')
        await keyboard.up('Enter')
        assert.equal(await input.innerText(), 'Original')
        await keyboard.press('ArrowRight')
        await keyboard.down('Enter')
        await keyboard.down('Enter')
        await keyboard.up('Enter')
        await keyboard.type('Last')
        await keyboard.press('Escape')
        assert.deepEqual(await page.locator('.canvas-objects button').allTextContents(), ['Original\n\nLast'])
    })
}

for (const {composition, submit} of cartesian({
    composition: [{text: 'ka', result: 'かな'}, {text: 'kanji', result: '漢字'}],
    submit: ['Control+Enter', 'Meta+Enter'],
})) {
    test(`composition keys leave the editor open until the user submits [${composition.text} → ${composition.result}, ${submit}]`, async t => {
        const page = await editor(t)
        const field = page.locator('#id-text')
        await page.mouse.dblclick(445, 215)
        const client = await page.context().newCDPSession(page)
        const {text, result} = composition
        await client.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length})
        for (const event of [
            {key: 'Enter', ctrlKey: true, isComposing: true},
            {key: 'Escape', isComposing: true},
            {key: 'Enter', metaKey: true, keyCode: 229},
        ]) {
            await field.dispatchEvent('keydown', event)
            assert.ok(await field.isVisible())
        }

        await client.send('Input.insertText', {text: result})
        await field.press(submit)
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [result])
    })
}

for (const {zoom, content} of cartesian({
    zoom: [150, 125],
    content: ['Native\nCanvas', 'Native\nCanvas\nInk'],
})) {
    test(`zoomed multiline ink stays in place on commit and re-entry without selection chrome [${zoom}%, ${JSON.stringify(content)}]`, async t => {
        const page = await editor(t)
        const input = page.locator('#id-text')
        await setZoom(page, zoom)
        await page.mouse.dblclick(420, 200)
        await input.fill(content)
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
}

for (const {width, height} of cartesian({
    width: [260, 330],
    height: [200, 160],
})) {
    test(`a wrapped label keeps its ink centered when committed at 150% zoom [${width}×${height}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 150)
        await page.getByTitle('Rectangle', {exact: true}).click()
        await drag(page, [360, 165], [360 + width, 165 + height])
        await page.keyboard.press('Enter')
        const input = page.locator('#id-text')
        await input.fill('Awaiting review and approval')
        await input.press('End')
        const clip = {x: 366, y: 171, width: width - 12, height: height - 12}
        const editing = await inkBounds(page, clip)
        assert.ok(editing[3] - editing[1] > 40)
        await page.mouse.click(720, 380)
        const drawn = await inkBounds(page, clip)
        assert.ok(drawn.every((value, index) => Math.abs(value - editing[index]) <= 2), JSON.stringify({editing, drawn}))
    })
}

for (const {content, rotated} of cartesian({
    content: [
        'TODO 明天记得把需求文档发给设计同事',
        '请确认所有待办事项后，再把文件发给负责人',
        'ABCDE one-two-three-four-five-six',
        'Design\tSend reminders',
        '待审核\u3000\u3000',
        'Hello     \nWorld',
    ],
    rotated: [false, true],
})) {
    test(`a label keeps its soft line breaks and alignment after editing [${JSON.stringify(content)}, rotated=${rotated}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [380, 200], [600, 360])
        if (rotated) {
            await drag(page, [490, 176], [594, 280])
        }

        await page.keyboard.press('Enter')
        const field = page.locator('#id-text')
        await field.fill(content)
        await field.press('End')
        const upright = {x: 385, y: 205, width: 210, height: 150}
        const clip = rotated ? {x: 415, y: 175, width: 150, height: 210} : upright
        const editing = await inkBounds(page, clip)
        await page.mouse.click(900, 500)
        const drawn = await inkBounds(page, clip)
        assert.ok(drawn.every((value, i) => Math.abs(value - editing[i]) <= 2), JSON.stringify({editing, drawn}))
        assert.equal((await boardPanel(page)).layers[0].label.text, content)
    })
}

for (const {content, bound} of cartesian({
    content: ['A\tB\tC\tD', 'שלום\t12!'],
    bound: [false, true],
})) {
    test(`text keeps tab spacing and source on commit [${content}, bound=${bound}]`, async t => {
        const page = await editor(t)
        if (bound) {
            await page.keyboard.press('r')
            await drag(page, [380, 200], [600, 360])
            await page.keyboard.press('Enter')
        } else {
            await page.mouse.dblclick(400, 280)
        }

        await page.keyboard.insertText(content)
        await page.locator('#id-text').press('End')
        const clip = {x: 385, y: 205, width: 210, height: 150}
        const editing = await inkBounds(page, clip)
        await page.mouse.click(900, 500)
        const drawn = await inkBounds(page, clip)
        assert.ok(drawn.every((value, i) => Math.abs(value - editing[i]) <= 2), JSON.stringify({editing, drawn}))
        const [layer] = (await boardPanel(page)).layers
        assert.equal((layer.label ?? layer).text, content)
    })
}
